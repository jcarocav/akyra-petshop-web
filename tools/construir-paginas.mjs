#!/usr/bin/env node
// ============================================================
// CONSTRUIR PÁGINAS — copia las partes comunes (cabecera, carrito,
// pie, aviso de privacidad, seguridad y scripts) dentro de cada
// página HTML, entre las marcas <!-- parcial:nombre --> y
// <!-- /parcial:nombre -->. Así todas quedan iguales y se editan en
// un solo lugar: tools/parciales/.
//
// También genera sitemap.xml (con todas las fichas de producto) y
// _headers (cabeceras de seguridad y caché de Cloudflare Pages, con la
// misma CSP de cada página).
//
// Uso: npm run paginas
// Si el sitio cambia de dominio: npm run paginas -- --sitio https://otro.cl/
// (y después cambiar SITIO_ACTUAL abajo).
// ============================================================
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SITIO_ACTUAL = 'https://maskoteriaakyra.cl/'
// Direcciones anteriores del sitio: se reemplazan por la actual al construir
const SITIOS_ANTERIORES = ['https://jcarocav.github.io/akyra-petshop-web/']

const PAGINAS = {
  'index.html': { id: 'inicio', modulo: 'pagina-inicio', prioridad: '1.0' },
  'catalogo.html': { id: 'catalogo', modulo: 'pagina-catalogo', prioridad: '0.9' },
  'producto.html': { id: 'producto', modulo: 'pagina-producto', sinSitemap: true },
  'contactenos.html': { id: 'contacto', modulo: 'pagina-contacto', prioridad: '0.5' },
  'politica-privacidad.html': { id: 'privacidad', prioridad: '0.3' },
  'politica-despacho-retiro.html': { id: 'despacho', prioridad: '0.4' },
  'politica-cambios-devoluciones.html': { id: 'cambios', prioridad: '0.3' },
  'accesibilidad.html': { id: 'accesibilidad', prioridad: '0.3' },
  '404.html': { id: '404', sinSitemap: true }
}

function argumento(nombre) {
  const i = process.argv.indexOf(nombre)
  return i >= 0 ? process.argv[i + 1] : null
}

const sitioNuevo = argumento('--sitio')
const SITIO = (sitioNuevo || SITIO_ACTUAL).replace(/\/?$/, '/')
const REEMPLAZAR = [...SITIOS_ANTERIORES, SITIO_ACTUAL].filter(s => s !== SITIO)
const cambiarSitio = t => REEMPLAZAR.reduce((acc, viejo) => acc.split(viejo).join(SITIO), t)

// Dirección pública de cada página. Cloudflare Pages sirve "catalogo.html" como "/catalogo"
// (redirige la versión con .html), así que canonical, og:url y sitemap usan la forma sin ".html".
function urlPublica(archivo) {
  return archivo === 'index.html' ? SITIO : SITIO + archivo.replace(/\.html$/, '')
}

function parcial(nombre, pagina) {
  if (nombre === 'scripts') {
    const lineas = [
      '<script src="config.js" defer></script>',
      '<script type="module" src="js/app.mjs"></script>'
    ]
    if (pagina.modulo) lineas.push(`<script type="module" src="js/${pagina.modulo}.mjs"></script>`)
    return lineas.join('\n')
  }
  // El inicio tiene su propia política: permite el feed de Instagram (Elfsight), que es de un tercero.
  // Contacto también: permite mandar la copia del formulario al correo (Web3Forms).
  const propia = { inicio: 'seguridad-inicio', contacto: 'seguridad-contacto' }
  const archivo = nombre === 'seguridad' && propia[pagina.id] ? propia[pagina.id] : nombre
  let html = readFileSync(join(RAIZ, 'tools', 'parciales', `${archivo}.html`), 'utf8').trimEnd()
  html = html.replace(/\{\{actual:([a-z0-9-]+)\}\}/g, (_, id) => (id === pagina.id ? ' aria-current="page"' : ''))
  return html
}

let cambiadas = 0
for (const [archivo, pagina] of Object.entries(PAGINAS)) {
  const ruta = join(RAIZ, archivo)
  const original = readFileSync(ruta, 'utf8')
  let html = original.replace(/<!-- parcial:([a-z-]+) -->[\s\S]*?<!-- \/parcial:\1 -->/g,
    (_, nombre) => `<!-- parcial:${nombre} -->\n${parcial(nombre, pagina)}\n<!-- /parcial:${nombre} -->`)
  html = cambiarSitio(html)
  if (archivo !== '404.html') {
    html = html.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${urlPublica(archivo)}">`)
      .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${urlPublica(archivo)}">`)
  }
  // La página 404 se muestra en cualquier ruta: sus enlaces deben partir de la raíz del sitio.
  if (archivo === '404.html') {
    const base = new URL(SITIO).pathname
    html = html.replace(/<base href="[^"]*">\n?/, '').replace('<meta charset="UTF-8">', `<meta charset="UTF-8">\n<base href="${base}">`)
  }
  if (html !== original) { writeFileSync(ruta, html); cambiadas++ }
}

// ---------- sitemap.xml ----------
// productos.json ya trae solo los productos publicados (tools/catalogo/publicar.mjs): todos van al sitemap
const catalogo = JSON.parse(readFileSync(join(RAIZ, 'productos.json'), 'utf8'))
const productos = catalogo.productos
const hoy = new Date().toISOString().slice(0, 10)
const urls = []
for (const [archivo, pagina] of Object.entries(PAGINAS)) {
  if (pagina.sinSitemap) continue
  urls.push({ loc: urlPublica(archivo), prioridad: pagina.prioridad })
}
for (const c of catalogo.categorias || []) {
  urls.push({ loc: `${urlPublica('catalogo.html')}?categoria=${c.id}`, prioridad: '0.8' })
}
for (const p of productos) {
  urls.push({ loc: `${urlPublica('producto.html')}?id=${encodeURIComponent(p.id)}`, prioridad: '0.6' })
}
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${u.loc.replace(/&/g, '&amp;')}</loc><lastmod>${hoy}</lastmod><priority>${u.prioridad}</priority></url>`).join('\n')}
</urlset>
`
writeFileSync(join(RAIZ, 'sitemap.xml'), xml)

// robots.txt, llms.txt y security.txt apuntan al sitio actual
for (const archivo of ['robots.txt', 'llms.txt', '.well-known/security.txt']) {
  try {
    const ruta = join(RAIZ, archivo)
    const t = readFileSync(ruta, 'utf8')
    const nuevo = cambiarSitio(t)
    if (nuevo !== t) writeFileSync(ruta, nuevo)
  } catch { /* opcional */ }
}

// ---------- _headers (Cloudflare Pages) ----------
// Cabeceras reales de seguridad. La CSP de cada página es la misma de su <meta> (tools/parciales/seguridad*.html)
// más frame-ancestors, que solo funciona como cabecera. Cada dirección lleva UNA sola regla con CSP: si dos reglas
// la pusieran, Cloudflare las uniría con coma y el navegador aplicaría las dos. El <meta> se deja igual (misma
// política, no choca) para la página 404, el servidor local y el respaldo de GitHub Pages.
function cspDe(pagina) {
  const csp = parcial('seguridad', pagina).match(/content="([^"]+)"/)[1]
  return `${csp}; frame-ancestors 'none'; upgrade-insecure-requests`
}
const CACHE_IMAGENES = 'Cache-Control: public, max-age=86400, stale-while-revalidate=604800'
const cabeceras = [
  '# Generado por tools/construir-paginas.mjs (npm run paginas). No editar a mano.',
  '# Formato: https://developers.cloudflare.com/pages/configuration/headers/',
  '',
  '/*',
  '  X-Content-Type-Options: nosniff',
  '  X-Frame-Options: DENY',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
  '  Cross-Origin-Opener-Policy: same-origin',
  '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
  '',
  '# Las direcciones *.pages.dev no deben aparecer en Google (el sitio es el dominio propio)',
  'https://:proyecto.pages.dev/*',
  '  X-Robots-Tag: noindex',
  'https://:version.:proyecto.pages.dev/*',
  '  X-Robots-Tag: noindex',
  '',
  '# CSP de cada página (la 404 responde en cualquier dirección: usa la de su <meta>)'
]
for (const [archivo, pagina] of Object.entries(PAGINAS)) {
  if (archivo === '404.html') continue
  const rutas = archivo === 'index.html' ? ['/', '/index.html'] : [new URL(urlPublica(archivo)).pathname, `/${archivo}`]
  for (const ruta of rutas) cabeceras.push(ruta, `  Content-Security-Policy: ${cspDe(pagina)}`)
}
cabeceras.push('',
  '# Caché en el navegador: fotos, logos e íconos 1 día; fuentes 1 año; JS y CSS 10 minutos (como GitHub Pages).',
  '# Páginas, productos.json y stock.json se revisan siempre (Cloudflare igual los sirve desde su red).')
for (const carpeta of ['productos', 'marcas', 'img', 'hero', 'temas', 'logo', 'og', 'favicon']) {
  cabeceras.push(`/assets/${carpeta}/*`, `  ${CACHE_IMAGENES}`)
}
cabeceras.push('/assets/iconos.svg', `  ${CACHE_IMAGENES}`, '/assets/fuentes/*', '  Cache-Control: public, max-age=31536000, immutable')
for (const ruta of ['/js/*', '/styles.css', '/config.js']) cabeceras.push(ruta, '  Cache-Control: public, max-age=600')
writeFileSync(join(RAIZ, '_headers'), cabeceras.join('\n') + '\n')

console.log(`Páginas actualizadas: ${cambiadas} · sitemap.xml: ${urls.length} direcciones (${productos.length} productos)`)
if (sitioNuevo && SITIO !== SITIO_ACTUAL) console.log(`Recuerda cambiar SITIO_ACTUAL en tools/construir-paginas.mjs a ${SITIO}`)
// Listado para revisar que no quedó ninguna página fuera
const sueltas = readdirSync(RAIZ).filter(f => f.endsWith('.html') && !PAGINAS[f])
if (sueltas.length) console.log('Ojo: páginas sin registrar en PAGINAS:', sueltas.join(', '))
