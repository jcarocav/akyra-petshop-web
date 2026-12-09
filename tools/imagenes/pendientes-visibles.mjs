#!/usr/bin/env node
// ============================================================
// FOTOS DE LOS PRODUCTOS VISIBLES SIN IMAGEN (pestaña "Imágenes pendientes" de la herramienta de revisión)
//
// Trabaja en una carpeta de revisión FUERA del repositorio y no publica nada hasta "aplicar":
//   akyra-petshop/revision-catalogo/fotos-pendientes/
//     lista.json         productos visibles sin foto (los mismos de la pestaña), sin accesorios ni ropa
//     candidatos.json    de dónde salió cada foto (tienda, título, enlace, si calzó el código de barras)
//     <SKU>-procesada.webp / <SKU>-simple.webp / originales/<SKU>.*
//     hoja-contacto.html (y hoja-N.png) para revisar a ojo
//
// Uso:
//   node tools/imagenes/pendientes-visibles.mjs lista
//   node tools/imagenes/pendientes-visibles.mjs cruzar         (catálogos de .tmp/catalogos + fotos ya procesadas en fotos-google)
//   node tools/imagenes/pendientes-visibles.mjs web [--motor bing|brave] [--max 15] [--pausa 12000]   (al final, de a pocos)
//   node tools/imagenes/pendientes-visibles.mjs hoja
//   node tools/imagenes/pendientes-visibles.mjs rechazar SKU1 SKU2 ... [--motivo "texto"]
//   node tools/imagenes/pendientes-visibles.mjs aplicar [--simple SKU1,SKU2]   (copia a assets/productos y anota el avance)
//
// Regla de siempre (coincidencia.mjs): marca, línea, sabor, variante y tamaño iguales, o el código de barras.
// Granel: vale la foto del saco cerrado de la misma comida (se compara sin tamaño).
// Las fotos se pulen como en la herramienta (tools/revision/fotos.mjs): sin fondo (rembg), fondo blanco,
// centradas, 800×800 y < 60 KB.
// ============================================================
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { publicarCatalogo } from '../catalogo/publicar.mjs'
import { asignarSkusAgregados, leerAjustes, leerBase } from '../catalogo/proceso.mjs'
import { cerrarTrabajadores, procesarFoto } from '../revision/fotos.mjs'
import { buscarBrave } from './buscar-brave.mjs'
import { bajar, buscarBing, buscarItem, imagenUsable } from './buscar-web.mjs'
import { esCodigoDeFabrica } from './buscar.mjs'
import { evaluarCoincidencia } from './coincidencia.mjs'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CARPETA = resolve(process.env.AKYRA_FOTOS_PENDIENTES || join(RAIZ, '..', 'revision-catalogo', 'fotos-pendientes'))
const CATALOGOS = join(RAIZ, '.tmp', 'catalogos')
const GOOGLE = join(RAIZ, '..', 'revision-catalogo', 'fotos-google')
const PROGRESO = join(RAIZ, 'tools', 'catalogo', 'fotos-progreso.json')
const leerJson = (ruta, d) => (existsSync(ruta) ? JSON.parse(readFileSync(ruta, 'utf8')) : d)
const guardarJson = (ruta, v) => writeFileSync(ruta, JSON.stringify(v, null, 1) + '\n')
const args = process.argv.slice(3)
const opcion = n => (args.includes(n) ? args[args.indexOf(n) + 1] : null)
// Productos visibles que no interesan aunque estén sin foto (accesorios en otra categoría)
const FUERA = new Set(['PER-TOPK-002']) // arnés Top K9 (accesorio publicado en Perros)

function comandoLista() {
  const base = leerBase()
  const ajustes = asignarSkusAgregados(base, leerAjustes())
  const { todos } = publicarCatalogo(base, ajustes, { existeImagen: ruta => existsSync(join(RAIZ, ruta)) })
  const { internos } = leerJson(join(RAIZ, '.tmp', 'catalogo-interno.json'), { internos: [] })
  const interno = new Map(internos.map(i => [i.sku, i]))
  const lista = todos.filter(p => p.publicado && !p.imagen && !FUERA.has(p.sku)).map(p => {
    const skuInterno = p.tallas ? p.tallas.find(t => interno.has(t.sku))?.sku : p.sku
    const i = interno.get(skuInterno)
    return {
      sku: p.sku, nombre: p.nombre, marca: p.marca, categoria: p.categoria, granel: !!p.granel,
      nombreExcel: i?.nombreExcel || p.nombre, codigo: i?.codigo || p.codigo || null
    }
  })
  mkdirSync(CARPETA, { recursive: true })
  guardarJson(join(CARPETA, 'lista.json'), lista)
  const porCategoria = {}
  for (const p of lista) porCategoria[p.categoria] = (porCategoria[p.categoria] || 0) + 1
  console.log(`Productos visibles sin foto: ${lista.length}`, porCategoria)
}

// Para comparar granel: sin "a granel" y sin el tamaño (sirve el saco de cualquier tamaño)
const paraComparar = item => (item.granel
  ? { ...item, nombreExcel: item.nombre.replace(/\b(a )?granel\b/gi, ' ').replace(/\(.*?\)/g, ' ') }
  : item)

async function comandoCruzar() {
  const lista = leerJson(join(CARPETA, 'lista.json'), null)
  if (!lista) throw new Error('Primero: node tools/imagenes/pendientes-visibles.mjs lista')
  const candidatos = leerJson(join(CARPETA, 'candidatos.json'), {})
  const rechazadas = leerJson(join(CARPETA, 'rechazadas.json'), {})
  const manual = leerJson(join(CARPETA, 'manual.json'), {})
  const tiendas = existsSync(CATALOGOS) ? readdirSync(CATALOGOS).filter(f => f.endsWith('.json')).map(f => ({
    id: f.replace(/\.json$/, ''), filas: JSON.parse(readFileSync(join(CATALOGOS, f), 'utf8')).filter(x => x.imagen)
  })) : []
  console.log('Catálogos:', tiendas.map(t => `${t.id} ${t.filas.length}`).join(' · '))
  mkdirSync(join(CARPETA, 'originales'), { recursive: true })
  let nuevas = 0
  for (const item of lista) {
    if (candidatos[item.sku]?.archivo && existsSync(join(CARPETA, candidatos[item.sku].archivo))) continue
    const malas = new Set(rechazadas[item.sku] || [])
    const comparable = paraComparar(item)
    const opciones = []
    // Elección manual (revisada a mano: mismo producto con el título escrito distinto): manual.json { SKU: { tienda, titulo, nota } }
    const elegida = manual[item.sku]
    if (elegida) {
      const fila = tiendas.find(t => t.id === elegida.tienda)?.filas.find(x => x.nombre === elegida.titulo)
      if (fila && !malas.has(fila.imagen)) opciones.push({ fuente: elegida.tienda, titulo: fila.nombre, enlace: fila.enlace, imagen: fila.imagen, confirmaCodigo: false, manual: elegida.nota || true, puntaje: 99 })
      else console.log(`  ${item.sku}: no encontré la elección manual en ${elegida.tienda}`)
    }
    for (const t of tiendas) {
      for (const f of t.filas) {
        if (malas.has(f.imagen)) continue
        const porCodigo = esCodigoDeFabrica(item.codigo) && `${f.sku} ${f.enlace} ${f.imagen}`.includes(item.codigo)
        const r = evaluarCoincidencia(comparable, f.nombre)
        if (!r.acepta && !porCodigo) continue
        opciones.push({ fuente: t.id, titulo: f.nombre, enlace: f.enlace, imagen: f.imagen, confirmaCodigo: porCodigo, puntaje: (r.acepta ? r.puntaje : 0) + (porCodigo ? 2 : 0) })
      }
    }
    // Foto ya procesada en una búsqueda anterior (revision-catalogo/fotos-google), si no hay algo confirmado por código
    const google = join(GOOGLE, `${item.sku}-procesada.webp`)
    if (existsSync(google) && !malas.has('fotos-google') && !opciones.some(o => o.confirmaCodigo)) {
      opciones.unshift({ fuente: 'fotos-google', titulo: '(búsqueda anterior, ya procesada)', enlace: '', imagen: 'fotos-google', local: google, confirmaCodigo: false, puntaje: 9 })
    }
    opciones.sort((a, b) => b.puntaje - a.puntaje)
    let hecho = false
    for (const o of opciones.slice(0, 5)) {
      try {
        if (o.local) {
          copyFileSync(o.local, join(CARPETA, `${item.sku}-procesada.webp`))
          const simple = o.local.replace('-procesada.webp', '-simple.webp')
          if (existsSync(simple)) copyFileSync(simple, join(CARPETA, `${item.sku}-simple.webp`))
        } else {
          const buf = await bajar(o.imagen)
          const malo = await imagenUsable(buf)
          if (malo) continue
          const ext = extname(new URL(o.imagen).pathname).toLowerCase() || '.img'
          writeFileSync(join(CARPETA, 'originales', `${item.sku}${ext}`), buf)
          await procesarFoto(buf, join(CARPETA, item.sku))
        }
        candidatos[item.sku] = { ...o, archivo: `${item.sku}-procesada.webp`, otras: opciones.filter(x => x !== o).slice(0, 4).map(x => ({ fuente: x.fuente, titulo: x.titulo, imagen: x.imagen })) }
        nuevas++
        hecho = true
        console.log(`✓ ${item.sku} · ${o.fuente}${o.confirmaCodigo ? ' (código de barras)' : ''} · ${o.titulo}`)
        break
      } catch (e) { console.log(`  ${item.sku}: falló ${o.fuente} (${e.message})`) }
    }
    if (!hecho) candidatos[item.sku] = { sinFoto: true, revisadas: opciones.length }
    guardarJson(join(CARPETA, 'candidatos.json'), candidatos)
  }
  cerrarTrabajadores()
  const conFoto = lista.filter(p => candidatos[p.sku]?.archivo).length
  console.log(`Listo. Nuevas en esta pasada: ${nuevas}. Con foto: ${conFoto} de ${lista.length}.`)
}

async function comandoHoja() {
  const lista = leerJson(join(CARPETA, 'lista.json'), [])
  const candidatos = leerJson(join(CARPETA, 'candidatos.json'), {})
  const con = lista.filter(p => candidatos[p.sku]?.archivo && existsSync(join(CARPETA, candidatos[p.sku].archivo)))
  const sin = lista.filter(p => !con.includes(p))
  const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
  const tarjetas = con.map((p, i) => {
    const c = candidatos[p.sku]
    return `<figure><img src="${esc(c.archivo)}" alt="" loading="lazy"><figcaption><b>${i + 1}. ${esc(p.sku)}</b><br>${esc(p.nombre)}<br><small>${esc(c.fuente)}${c.confirmaCodigo ? ' · <strong>código de barras ✓</strong>' : ''}${c.manual ? ' · <em>elegida a mano' + (typeof c.manual === 'string' ? ': ' + esc(c.manual) : '') + '</em>' : ''}<br>${esc(c.titulo)}</small></figcaption></figure>`
  }).join('\n')
  const html = `<!DOCTYPE html><html lang="es-CL"><meta charset="utf-8"><title>Fotos encontradas (${con.length})</title>
<style>body{font-family:system-ui,sans-serif;margin:20px;color:#222}h1{font-size:20px}.grilla{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px}
figure{margin:0;border:1px solid #ddd;border-radius:10px;padding:8px;background:#fff}img{width:100%;aspect-ratio:1;object-fit:contain;background:#fafafa}figcaption{font-size:12px;line-height:1.35}small{color:#666}</style>
<h1>Fotos encontradas: ${con.length} de ${lista.length}</h1><p>Revisa cada una: marca, sabor y tamaño deben ser los del nombre. Dime el número o el SKU de las que no sirven.</p>
<div class="grilla">${tarjetas}</div>
<h2>Sin foto (${sin.length})</h2><ul>${sin.map(p => `<li>${esc(p.sku)} · ${esc(p.nombre)}</li>`).join('')}</ul></html>`
  writeFileSync(join(CARPETA, 'hoja-contacto.html'), html)
  // También en imágenes (5 columnas, 25 por hoja) para verlas sin navegador
  const W = 240, H = 300, COLS = 5, POR_HOJA = 25
  for (const f of readdirSync(CARPETA).filter(f => /^hoja-\d+\.png$/.test(f))) rmSync(join(CARPETA, f))
  for (let h = 0; h * POR_HOJA < con.length; h++) {
    const grupo = con.slice(h * POR_HOJA, (h + 1) * POR_HOJA)
    const filas = Math.ceil(grupo.length / COLS)
    const piezas = []
    for (const [k, p] of grupo.entries()) {
      const n = h * POR_HOJA + k + 1
      const foto = await sharp(join(CARPETA, candidatos[p.sku].archivo)).resize(W - 20, W - 20, { fit: 'contain', background: '#fff' }).toBuffer()
      const corto = p.nombre.length > 64 ? p.nombre.slice(0, 62) + '…' : p.nombre
      const lineas = [`${n}. ${p.sku}${candidatos[p.sku].confirmaCodigo ? ' ✓' : ''}`, corto.slice(0, 32), corto.slice(32)]
      const texto = Buffer.from(`<svg width="${W}" height="${H - W + 10}" xmlns="http://www.w3.org/2000/svg">${lineas.map((l, j) => `<text x="10" y="${16 + j * 16}" font-family="Arial" font-size="${j ? 12 : 13}" font-weight="${j ? 400 : 700}" fill="#222">${esc(l)}</text>`).join('')}</svg>`)
      const x = (k % COLS) * W, y = Math.floor(k / COLS) * H
      piezas.push({ input: foto, left: x + 10, top: y + 6 }, { input: texto, left: x, top: y + W - 10 })
    }
    await sharp({ create: { width: COLS * W, height: filas * H, channels: 3, background: '#ffffff' } }).composite(piezas).png().toFile(join(CARPETA, `hoja-${h + 1}.png`))
  }
  console.log(`Hoja de contacto: ${join(CARPETA, 'hoja-contacto.html')} (${con.length} fotos; ${sin.length} sin foto)`)
}

function comandoRechazar() {
  const i = args.indexOf('--motivo')
  const motivo = i >= 0 ? args.splice(i, 2)[1] : 'descartada en la revisión'
  const candidatos = leerJson(join(CARPETA, 'candidatos.json'), {})
  const rechazadas = leerJson(join(CARPETA, 'rechazadas.json'), {})
  for (const sku of args) {
    const c = candidatos[sku]
    if (!c?.archivo) { console.log(`(sin foto: ${sku})`); continue }
    ;(rechazadas[sku] ||= []).push(c.imagen)
    for (const f of [`${sku}-procesada.webp`, `${sku}-simple.webp`]) rmSync(join(CARPETA, f), { force: true })
    candidatos[sku] = { sinFoto: true, rechazada: motivo }
    console.log(`✗ ${sku}`)
  }
  guardarJson(join(CARPETA, 'candidatos.json'), candidatos)
  guardarJson(join(CARPETA, 'rechazadas.json'), rechazadas)
}

function comandoAplicar() {
  const lista = leerJson(join(CARPETA, 'lista.json'), [])
  const candidatos = leerJson(join(CARPETA, 'candidatos.json'), {})
  const progreso = leerJson(PROGRESO, {})
  const simples = new Set((opcion('--simple') || '').split(',').filter(Boolean))
  // Solo las que el dueño marcó "Sí, usar en la web" en la pestaña "Confirmar fotos" de REVISAR-CATALOGO.bat
  const confirmadas = leerJson(join(CARPETA, 'confirmadas.json'), {})
  let n = 0
  for (const p of lista) {
    const c = candidatos[p.sku]
    if (!c?.archivo || confirmadas[p.sku]?.decision !== 'usar') continue
    const origen = join(CARPETA, simples.has(p.sku) ? `${p.sku}-simple.webp` : c.archivo)
    if (!existsSync(origen)) continue
    copyFileSync(origen, join(RAIZ, 'assets', 'productos', `${p.sku}.webp`))
    progreso[p.sku] = {
      grupo: 'A', metodo: c.fuente === 'fotos-google' ? 'búsqueda de imágenes (revisada)' : `catálogo de ${c.fuente}`,
      confirmaCodigo: !!c.confirmaCodigo, titulo: c.titulo, pagina: c.enlace || undefined,
      origen: c.imagen === 'fotos-google' ? undefined : c.imagen, archivo: `assets/productos/${p.sku}.webp`,
      sinFondo: !simples.has(p.sku), revisadaPor: 'Joaquín', fecha: new Date().toISOString().slice(0, 10)
    }
    n++
  }
  guardarJson(PROGRESO, progreso)
  console.log(`Fotos copiadas a assets/productos: ${n}. Ahora: node tools/catalogo/aplicar-fotos.mjs`)
}

// Último recurso: buscadores de imágenes, de a uno, con pausas largas. Si el buscador bloquea, se corta y se anota.
async function comandoWeb() {
  const lista = leerJson(join(CARPETA, 'lista.json'), [])
  const candidatos = leerJson(join(CARPETA, 'candidatos.json'), {})
  const rechazadas = leerJson(join(CARPETA, 'rechazadas.json'), {})
  const motorNombre = opcion('--motor') || 'bing'
  const motor = motorNombre === 'brave' ? buscarBrave : buscarBing
  const pausa = Number(opcion('--pausa') || 12000)
  const pendientes = lista.filter(p => !candidatos[p.sku]?.archivo && !candidatos[p.sku]?.[`web-${motorNombre}`]).slice(0, Number(opcion('--max') || 15))
  console.log(`Buscando en ${motorNombre} ${pendientes.length} productos (pausa ${pausa / 1000} s)…`)
  mkdirSync(join(CARPETA, 'originales'), { recursive: true })
  let ok = 0, bloqueos = 0
  for (const item of pendientes) {
    let r = null
    try { r = await buscarItem(paraComparar(item), motor); bloqueos = 0 } catch (e) {
      console.log(`  ${item.sku}: ${motorNombre} no respondió (${e.message})`)
      if (++bloqueos >= 2) { console.log(`${motorNombre} está bloqueando: se corta aquí.`); break }
      await new Promise(res => setTimeout(res, pausa * 2))
      continue
    }
    if (r && !(rechazadas[item.sku] || []).includes(r.imagen)) {
      writeFileSync(join(CARPETA, 'originales', `${item.sku}-web`), r.buf)
      await procesarFoto(r.buf, join(CARPETA, item.sku))
      candidatos[item.sku] = { fuente: `${motorNombre} (${new URL(r.pagina || r.imagen).host})`, titulo: r.titulo, enlace: r.pagina, imagen: r.imagen, confirmaCodigo: r.confirmaCodigo, archivo: `${item.sku}-procesada.webp` }
      ok++
      console.log(`✓ ${item.sku} · ${r.titulo}`)
    } else candidatos[item.sku] = { ...candidatos[item.sku], [`web-${motorNombre}`]: 'sin coincidencia segura' }
    guardarJson(join(CARPETA, 'candidatos.json'), candidatos)
    await new Promise(res => setTimeout(res, pausa))
  }
  cerrarTrabajadores()
  console.log(`Listo. Nuevas: ${ok}.`)
}

const comandos = { web: comandoWeb, lista: comandoLista, cruzar: comandoCruzar, hoja: comandoHoja, rechazar: comandoRechazar, aplicar: comandoAplicar }
const c = comandos[process.argv[2]]
if (!c) { console.error('Uso: lista | cruzar | web | hoja | rechazar SKU... | aplicar [--simple SKU,...]'); process.exit(1) }
Promise.resolve(c()).catch(e => { console.error('ERROR: ' + e.message); cerrarTrabajadores(); process.exit(1) })
