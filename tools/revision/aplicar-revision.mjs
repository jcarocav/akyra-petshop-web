#!/usr/bin/env node
// ============================================================
// APLICAR UNA RONDA DE REVISIÓN AL SITIO (se corre cuando Joaquín dice "terminamos").
//
// 1. Junta revision-catalogo/revision.json con tools/catalogo/ajustes-catalogo.json (la revisión gana).
//    "Eliminar de la web" solo OCULTA: el producto sigue en el Excel, en la base y en la herramienta.
// 2. Copia las fotos nuevas a assets/productos/<SKU>.webp (y las anota como exactas en fotos-progreso.json).
//    Si se encontró la imagen OFICIAL del producto (--oficiales carpeta), se usa esa en vez de la del celular.
// 3. Guarda la ronda en revision-catalogo/rondas/<fecha>/ (revision.json + historial) y deja revision.json
//    vacío para la ronda siguiente: la herramienta parte del catálogo ya revisado.
// Después: `node tools/catalogo/aplicar-fotos.mjs` (o `npm run catalogo`) y `npm run paginas`.
//
// Uso: node tools/revision/aplicar-revision.mjs [--oficiales carpeta] [--sin-archivar]
// ============================================================
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cambiosAAjustes, juntarAjustes } from './convertir.mjs'
import { RUTA_AJUSTES, leerAjustes } from '../catalogo/proceso.mjs'
import { optimizar } from '../imagenes/procesar.mjs'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const DATOS = resolve(process.env.AKYRA_REVISION_DIR || join(RAIZ, '..', 'revision-catalogo'))
const arg = nombre => { const i = process.argv.indexOf(nombre); return i >= 0 ? process.argv[i + 1] : null }
const OFICIALES = arg('--oficiales') // carpeta con <SKU>.(webp|png|jpg|avif) de imágenes oficiales ya revisadas
const PROGRESO = join(RAIZ, 'tools', 'catalogo', 'fotos-progreso.json')

const revision = JSON.parse(readFileSync(join(DATOS, 'revision.json'), 'utf8'))
const cambios = revision.cambios || {}
const valor = (c, k) => c?.[k]?.valor ?? null

// ---- 1. Ajustes ----
const ajustesRevision = cambiosAAjustes(cambios)
// Si la ronda ya se había aplicado, sus productos nuevos (guardados con skuRevision) se reemplazan, no se duplican
const previos = leerAjustes()
const nuevosRevision = new Set(ajustesRevision.agregados.map(a => a.sku))
previos.agregados = (previos.agregados || []).filter(a => !nuevosRevision.has(a.skuRevision))
const ajustes = juntarAjustes(previos, ajustesRevision)
// Notas de la revisión (para Joaquín): se guardan aparte, no van al sitio
const notas = Object.fromEntries(Object.entries(cambios).filter(([, c]) => valor(c, 'nota')).map(([sku, c]) => [sku, valor(c, 'nota')]))

// ---- 2. Fotos ----
const progreso = existsSync(PROGRESO) ? JSON.parse(readFileSync(PROGRESO, 'utf8')) : {}
const fotos = []
for (const [sku, c] of Object.entries(cambios)) {
  const foto = valor(c, 'foto')
  if (!foto || foto.estado !== 'lista' || valor(c, 'eliminar')) continue
  const destino = join(RAIZ, 'assets', 'productos', `${sku}.webp`)
  const oficial = OFICIALES && readdirSync(OFICIALES).find(f => f.startsWith(`${sku}.`))
  if (oficial) {
    await optimizar(readFileSync(join(OFICIALES, oficial)), destino)
    progreso[sku] = { ...progreso[sku], grupo: 'A', archivo: `assets/productos/${sku}.webp`, fuente: 'imagen oficial (revisión con la dueña)', fecha: new Date().toISOString().slice(0, 10) }
    fotos.push({ sku, origen: 'oficial' })
  } else {
    copyFileSync(join(DATOS, foto.archivo), destino)
    const deEnlace = foto.tipo === 'enlace' && foto.fuente
    progreso[sku] = { ...progreso[sku], grupo: 'A', archivo: `assets/productos/${sku}.webp`, fuente: deEnlace ? 'imagen de la web elegida en la revisión (Pegar link)' : 'foto propia sacada en la tienda (revisión con la dueña)', ...(deEnlace ? { origen: foto.fuente } : {}), fecha: new Date().toISOString().slice(0, 10) }
    fotos.push({ sku, origen: deEnlace ? 'enlace' : 'celular' })
  }
  // la foto ya está en assets: el ajuste la apunta ahí como exacta
  const destinoAjuste = ajustes.agregados.find(a => a.sku === sku) || (ajustes.modificados[sku] ||= {})
  destinoAjuste.imagen = `assets/productos/${sku}.webp`
  destinoAjuste.imagenTipo = 'exacta'
}
writeFileSync(PROGRESO, JSON.stringify(Object.fromEntries(Object.entries(progreso).sort()), null, 1))

const ordenar = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)))
const salida = {
  version: 1,
  nota: 'Ajustes del catálogo (revisión con la dueña). Ganan sobre el Excel al regenerar. "excluidos" solo oculta: el producto sigue en el Excel y en la base. Ver CLAUDE.md.',
  categoriasOcultas: ajustes.categoriasOcultas || [],
  excepcionesCodigoInventado: ajustes.excepcionesCodigoInventado || [],
  excluidos: ordenar(ajustes.excluidos),
  modificados: ordenar(ajustes.modificados),
  // los productos nuevos reciben un SKU normal (CATEGORIA-MARCA-NNN) al generar el catálogo; se guarda el de la revisión
  agregados: ajustes.agregados.map(({ sku, ...resto }) => (sku && sku.startsWith('NUEVO-') ? { ...resto, skuRevision: sku } : { sku, ...resto }))
}
writeFileSync(RUTA_AJUSTES, JSON.stringify(salida, null, 1) + '\n')

// ---- 3. Archivar la ronda ----
const fecha = new Date().toISOString().slice(0, 10)
if (!process.argv.includes('--sin-archivar')) {
  // si ya se cerró otra ronda el mismo día, la carpeta lleva sufijo (-2, -3…): nunca se pisa una ronda archivada
  let nombreRonda = fecha
  for (let n = 2; existsSync(join(DATOS, 'rondas', nombreRonda)); n++) nombreRonda = `${fecha}-${n}`
  const ronda = join(DATOS, 'rondas', nombreRonda)
  mkdirSync(ronda, { recursive: true })
  for (const f of ['revision.json', 'historial.log', 'cambios-catalogo.xlsx', 'ajustes-catalogo.propuesto.json']) if (existsSync(join(DATOS, f))) copyFileSync(join(DATOS, f), join(ronda, f))
  writeFileSync(join(ronda, 'notas.json'), JSON.stringify(notas, null, 1))
  renameSync(join(DATOS, 'historial.log'), join(ronda, 'historial-completo.log'))
  writeFileSync(join(DATOS, 'revision.json'), JSON.stringify({ version: 0, creado: new Date().toISOString(), actualizado: new Date().toISOString(), cambios: {}, pila: {}, resumen: null, rondaAnterior: `rondas/${nombreRonda}` }, null, 1))
}
console.log(`Ajustes escritos: ${Object.keys(salida.excluidos).length} ocultos, ${Object.keys(salida.modificados).length} modificados, ${salida.agregados.length} agregados, categorías ocultas: ${salida.categoriasOcultas.join(', ') || 'ninguna'}`)
console.log(`Fotos: ${fotos.filter(f => f.origen === 'oficial').length} oficiales, ${fotos.filter(f => f.origen === 'enlace').length} de links, ${fotos.filter(f => f.origen === 'celular').length} del celular o pantallazos`)
