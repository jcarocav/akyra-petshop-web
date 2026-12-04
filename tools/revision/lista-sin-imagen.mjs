#!/usr/bin/env node
// Lista de productos SIN imagen para sacarles foto con REVISAR-CATALOGO.bat:
// revision-catalogo/productos-sin-imagen.xlsx. Incluye los que se ven en la web con la imagen de relleno y los que
// no se ven solo por falta de foto (Mondo, Marben, Leon Pet y accesorios de esas marcas sin foto oficial).
// No incluye los ocultos (eliminados, categorías ocultas ni códigos inventados).
// Uso: node tools/revision/lista-sin-imagen.mjs
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'
import { publicarCatalogo } from '../catalogo/publicar.mjs'
import { asignarSkusAgregados, leerAjustes, leerBase } from '../catalogo/proceso.mjs'
import { CATEGORIAS } from '../catalogo/reglas.mjs'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const DATOS = resolve(process.env.AKYRA_REVISION_DIR || join(RAIZ, '..', 'revision-catalogo'))
const base = leerBase()
const r = publicarCatalogo(base, asignarSkusAgregados(base, leerAjustes()), { existeImagen: ruta => existsSync(join(RAIZ, ruta)) })
const orden = new Map(CATEGORIAS.map((c, i) => [c.id, i]))
const nombreCat = new Map(CATEGORIAS.map(c => [c.id, c.nombre]))
const MOTIVO = {
  'falta-foto': p => `NO se ve: falta foto (${p.marcaFotoObligatoria})`,
  'accesorio-sin-foto-oficial': () => 'NO se ve: accesorio de marca sin foto oficial'
}
const lista = r.todos.filter(p => !p.imagen && (p.publicado || MOTIVO[p.motivo]))
  .sort((a, b) => (a.publicado ? 1 : 0) - (b.publicado ? 1 : 0) || orden.get(a.categoria) - orden.get(b.categoria) ||
    a.marca.localeCompare(b.marca, 'es') || a.nombre.localeCompare(b.nombre, 'es'))
const precio = p => (p.tallas
  ? p.tallas.map(t => `${t.talla}: ${t.precio ? '$' + t.precio.toLocaleString('es-CL') : 'consultar'}`).join(' · ')
  : (p.precio ? '$' + p.precio.toLocaleString('es-CL') + (p.granel ? ' por kg' : '') : 'Consultar precio'))

const libro = new ExcelJS.Workbook()
const hoja = libro.addWorksheet('Sin imagen', { views: [{ state: 'frozen', ySplit: 1 }] })
hoja.columns = [['Estado en la web', 'estado', 44], ['Categoría', 'cat', 16], ['Marca', 'marca', 18], ['Producto', 'nombre', 52],
  ['Código de barras', 'codigo', 18], ['Precio', 'precio', 18], ['SKU (interno)', 'sku', 16]].map(([header, key, width]) => ({ header, key, width }))
hoja.getRow(1).font = { bold: true }
hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF6DC' } }
for (const p of lista) {
  hoja.addRow({ estado: p.publicado ? 'Se ve en la web con la imagen de relleno' : MOTIVO[p.motivo](p), cat: nombreCat.get(p.categoria), marca: p.marca,
    nombre: p.nombre, codigo: p.codigo || '(producto nuevo, sin código)', precio: precio(p), sku: p.sku })
}
hoja.autoFilter = { from: 'A1', to: 'G1' }
await libro.xlsx.writeFile(join(DATOS, 'productos-sin-imagen.xlsx'))
const porCat = {}
for (const p of lista) porCat[nombreCat.get(p.categoria)] = (porCat[nombreCat.get(p.categoria)] || 0) + 1
console.log(`productos-sin-imagen.xlsx: ${lista.length} (se ven con relleno ${lista.filter(p => p.publicado).length}, no se ven ${lista.filter(p => !p.publicado).length})`, porCat)
