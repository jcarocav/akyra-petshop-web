#!/usr/bin/env node
// Productos nuevos que pidió Joaquín el 09-12-2026 (llegaron a la tienda). Se agregan a los ajustes del catálogo
// (tools/catalogo/ajustes-catalogo.json → "agregados"), sin tocar revision.json. El SKU lo asigna
// asignarSkusAgregados (CATEGORIA-MARCA-NNN, recordado en skus-generados.json). Se puede correr más de una vez:
// no duplica (compara por nombre).
// Uso: node tools/revision/cargar-productos-nuevos-2026-12-09.mjs  y luego  node tools/catalogo/aplicar-fotos.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const RUTA = join(RAIZ, 'tools', 'catalogo', 'ajustes-catalogo.json')

const comun = { codigo: null, disponibilidad: 'con-stock', subcategoria: 'Snacks y premios' }
const NUEVOS = [
  { ...comun, nombre: 'Snack Bravery Creamy Gato Sabor Atún y Espinaca, 4 Unidades', marca: 'Bravery', categoria: 'gatos', precio: 3250 },
  { ...comun, nombre: 'Snack Bravery Creamy Gato Sabor Pollo y Zanahoria, 4 Unidades', marca: 'Bravery', categoria: 'gatos', precio: 3250 },
  { ...comun, nombre: 'Snack Fit Formula Dental Stick Cuidado Dental, 7 Unidades 115 Gr', marca: 'Fit Formula', categoria: 'perros', precio: 1900 },
  { ...comun, nombre: 'Snack Fit Formula Dental Mix Cuidado Dental con Menta 200 Gr', marca: 'Fit Formula', categoria: 'perros', precio: 5300 }
]

// Los Dentalight Omegas+ Crunchy ya estaban en el catálogo (GAT-OMEG-001/002/003, con foto, marca "Omegas+" y $1.600):
// no se duplican; se corrigen nombre, marca y precio.
const CORREGIDOS = {
  'GAT-OMEG-001': { nombre: 'Snack Dentalight Omegas+ Crunchy Gato Sabor Salmón 60 Gr', marca: 'Dentalight', precio: 1700 },
  'GAT-OMEG-002': { nombre: 'Snack Dentalight Omegas+ Crunchy Gato Sabor Atún 60 Gr', marca: 'Dentalight', precio: 1700 },
  'GAT-OMEG-003': { nombre: 'Snack Dentalight Omegas+ Crunchy Gato Sabor Pollo 60 Gr', marca: 'Dentalight', precio: 1700 }
}

const ajustes = JSON.parse(readFileSync(RUTA, 'utf8'))
ajustes.modificados ||= {}
for (const [sku, cambios] of Object.entries(CORREGIDOS)) ajustes.modificados[sku] = { ...ajustes.modificados[sku], ...cambios }
ajustes.agregados ||= []
const existentes = new Set(ajustes.agregados.map(a => a.nombre))
let agregados = 0
for (const n of NUEVOS) {
  if (existentes.has(n.nombre)) continue
  ajustes.agregados.push(n)
  agregados++
}
writeFileSync(RUTA, JSON.stringify(ajustes, null, 1) + '\n')
console.log(`Productos nuevos agregados a los ajustes: ${agregados} (ya estaban: ${NUEVOS.length - agregados}). Corregidos: ${Object.keys(CORREGIDOS).length}.`)
