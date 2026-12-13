// ============================================================
// Imagen desde un enlace (herramienta de revisión, "Pegar link de la imagen").
// Acepta: el enlace directo a una imagen, la página de una tienda (busca la foto principal del producto: el "image" del
// JSON-LD del producto, og:image, twitter:image y, si no hay, la imagen más probable de la página) o un enlace de
// Google Imágenes (imgres?imgurl=… → la imagen original; si no, la página de origen).
// Devuelve { buffer, extension, url } con la primera imagen de al menos 200 px por lado. La foto después pasa por la
// misma cola de siempre (quitar fondo, fondo blanco, cuadrada de 800 px, < 60 KB).
// ============================================================
import sharp from 'sharp'

const MAX_IMAGEN = 30 * 1024 * 1024
const MAX_HTML = 3 * 1024 * 1024
const MIN_LADO = 200
const CABECERAS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,image/avif,image/webp,image/*,*/*;q=0.8',
  'Accept-Language': 'es-CL,es;q=0.9'
}
const TIPOS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/heic': 'heic', 'image/heif': 'heic' }

export class ErrorEnlace extends Error {}

const tipoDe = cabecera => String(cabecera || '').split(';')[0].trim().toLowerCase()

// Direcciones de la propia red (el servidor no debe ir a buscar cosas dentro de la casa o de la tienda)
export function esDireccionInterna(host) {
  const h = String(host).replace(/^\[|\]$/g, '').toLowerCase()
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h === '0.0.0.0' || h === '::' || h === '::1') return true
  const m = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/)
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])]
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
  }
  return /^f[cd][0-9a-f]{2}:/.test(h) || h.startsWith('fe80:')
}

// Enlace de Google Imágenes → imagen original y página de origen
export function desdeGoogle(url) {
  if (!/(^|\.)google\.[a-z.]+$/i.test(url.hostname)) return null
  const imagen = url.searchParams.get('imgurl')
  const pagina = url.searchParams.get('imgrefurl') || url.searchParams.get('url') || url.searchParams.get('q')
  const valida = v => { try { const u = new URL(v); return /^https?:$/.test(u.protocol) ? u.href : null } catch { return null } }
  return { imagen: imagen && valida(imagen), pagina: pagina && valida(pagina) }
}

const decodificar = t => t.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#x2F;/gi, '/').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const atributo = (etiqueta, nombre) => {
  const m = etiqueta.match(new RegExp(`\\s${nombre}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? decodificar(m[2] ?? m[3] ?? m[4] ?? '') : null
}

// Imágenes candidatas de una página, de la más confiable a la menos
const NO_ES_PRODUCTO = /logo|icon|favicon|sprite|placeholder|banner|avatar|pixel|loader|\.svg(\?|$)/i

export function candidatosDeHtml(html, base) {
  const salida = []
  const agregar = v => {
    if (!v || /^data:/i.test(v) || NO_ES_PRODUCTO.test(v)) return
    try { const u = new URL(v.trim(), base); if (/^https?:$/.test(u.protocol) && !salida.includes(u.href)) salida.push(u.href) } catch { /* enlace roto */ }
  }
  // 1. La foto que la tienda declara como foto del producto (JSON-LD)
  for (const bloque of html.match(/<script[^>]+application\/ld\+json[^>]*>[\s\S]*?<\/script>/gi) || []) {
    try {
      const datos = JSON.parse(bloque.replace(/^<script[^>]*>|<\/script>$/gi, ''))
      const nodos = [datos, ...(Array.isArray(datos) ? datos : []), ...(datos['@graph'] || [])].flat()
      for (const n of nodos) {
        if (!n || typeof n !== 'object' || !/product/i.test(String(n['@type']))) continue
        for (const img of [n.image].flat()) agregar(typeof img === 'string' ? img : img?.url || img?.contentUrl)
      }
    } catch { /* JSON-LD mal formado */ }
  }
  // 2. Metadatos para compartir (a veces traen el logo de la tienda: se descarta)
  for (const etiqueta of html.match(/<meta\b[^>]*>/gi) || []) {
    const clave = (atributo(etiqueta, 'property') || atributo(etiqueta, 'name') || atributo(etiqueta, 'itemprop') || '').toLowerCase()
    if (['og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src', 'image'].includes(clave)) agregar(atributo(etiqueta, 'content'))
  }
  agregar((html.match(/<link\b[^>]*rel=["']?image_src[^>]*>/i) || [])[0]?.match(/href=["']?([^"'\s>]+)/i)?.[1])
  // 3. Imágenes de la página que parecen fotos de producto (no logos, íconos ni banners)
  const imagenes = []
  for (const etiqueta of html.match(/<img\b[^>]*>/gi) || []) {
    const src = atributo(etiqueta, 'data-large_image') || atributo(etiqueta, 'data-zoom-image') || atributo(etiqueta, 'data-src') || atributo(etiqueta, 'src')
    if (!src || NO_ES_PRODUCTO.test(src)) continue
    const ancho = Number(atributo(etiqueta, 'width')) || 0
    const clase = `${atributo(etiqueta, 'class') || ''} ${src}`
    const puntaje = (/product|woocommerce|wp-post-image|gallery|zoom|uploads|cdn\.shopify|\/products?\//i.test(clase) ? 1000 : 0) + Math.min(ancho, 999)
    imagenes.push({ src, puntaje })
  }
  imagenes.sort((a, b) => b.puntaje - a.puntaje).slice(0, 8).forEach(i => agregar(i.src))
  return salida
}

async function traer(url, { permitirInternas }) {
  const u = new URL(url)
  if (!/^https?:$/.test(u.protocol)) throw new ErrorEnlace('El enlace debe empezar con http:// o https://')
  if (!permitirInternas && esDireccionInterna(u.hostname)) throw new ErrorEnlace('Ese enlace apunta a la red de la casa o la tienda: pega el enlace de la página de internet.')
  let r
  try { r = await fetch(u, { headers: CABECERAS, redirect: 'follow', signal: AbortSignal.timeout(20000) }) } catch { throw new ErrorEnlace('No se pudo abrir el enlace (¿hay internet?).') }
  if (!permitirInternas && esDireccionInterna(new URL(r.url).hostname)) throw new ErrorEnlace('Ese enlace termina en la red de la casa o la tienda.')
  return r
}

async function leerLimitado(respuesta, limite) {
  const largo = Number(respuesta.headers.get('content-length') || 0)
  if (largo > limite) throw new ErrorEnlace('El archivo es demasiado grande.')
  const buffer = Buffer.from(await respuesta.arrayBuffer())
  if (buffer.length > limite) throw new ErrorEnlace('El archivo es demasiado grande.')
  return buffer
}

async function imagenUtil(respuesta) {
  const extension = TIPOS[tipoDe(respuesta.headers.get('content-type'))]
  if (!respuesta.ok || !extension) return null
  const buffer = await leerLimitado(respuesta, MAX_IMAGEN)
  try {
    const m = await sharp(buffer, { animated: false }).metadata()
    if (!m.width || !m.height || Math.min(m.width, m.height) < MIN_LADO) return null
  } catch { return null }
  return { buffer, extension: extension === 'avif' ? 'png' : extension, url: respuesta.url }
}

export async function imagenDesdeEnlace(enlace, { permitirInternas = false } = {}) {
  let url
  try { url = new URL(String(enlace || '').trim()) } catch { throw new ErrorEnlace('El enlace no es válido: cópialo completo, empezando con https://') }
  const google = desdeGoogle(url)
  const intentos = google ? [google.imagen, google.pagina].filter(Boolean) : [url.href]
  if (google && !intentos.length) throw new ErrorEnlace('Ese es el enlace de la búsqueda de Google. Abre la imagen y copia el enlace de la página de la tienda (o haz clic derecho en la imagen → "Copiar dirección de imagen").')

  for (const intento of intentos) {
    let r
    try { r = await traer(intento, { permitirInternas }) } catch (e) { if (intentos.length === 1) throw e; continue }
    const tipo = tipoDe(r.headers.get('content-type'))
    if (tipo.startsWith('image/')) {
      const img = await imagenUtil(r)
      if (img) return img
      continue
    }
    if (!r.ok) continue
    if (!/html|xml/.test(tipo)) continue
    const html = (await leerLimitado(r, MAX_HTML)).toString('utf8')
    for (const candidato of candidatosDeHtml(html, r.url)) {
      try {
        const img = await imagenUtil(await traer(candidato, { permitirInternas }))
        if (img) return img
      } catch { /* probar la siguiente */ }
    }
  }
  throw new ErrorEnlace('No encontré una imagen de producto en ese enlace. Prueba con clic derecho en la foto → "Copiar dirección de imagen", o saca un pantallazo y pégalo.')
}
