#!/usr/bin/env node
// Aplica a tools/catalogo/ajustes-catalogo.json la lista de precios de ARENAS (foto de la dueña) y la lista de pendientes
// que entregó la dueña el 05-12-2026 (lo que no se alcanzó a hacer en la revisión). No toca revision.json: Joaquín sigue
// revisando con la herramienta y lo que haga ahí gana al cerrar la ronda. Se puede correr más de una vez.
// Uso: node tools/revision/cargar-lista-duena-2026-12-05.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { RUTA_AJUSTES } from '../catalogo/proceso.mjs'

const aj = JSON.parse(readFileSync(RUTA_AJUSTES, 'utf8'))
aj.modificados ||= {}
aj.excluidos ||= {}
aj.agregados ||= []
aj.excepcionesCodigoInventado ||= []
const mod = (sku, datos) => { aj.modificados[sku] = { ...aj.modificados[sku], ...datos } }
const ocultar = (sku, motivo) => { aj.excluidos[sku] = { motivo } }
const mostrar = sku => { delete aj.excluidos[sku] }
const agregar = p => {
  const i = aj.agregados.findIndex(a => a.nombre === p.nombre)
  if (i >= 0) aj.agregados[i] = { ...aj.agregados[i], ...p }
  else aj.agregados.push(p)
}

// ---------- Arenas (precios por saco, foto de la dueña) ----------
mod('ACC-AMER-002', { nombre: 'Arena Sanitaria Americalitter Clean Paw, 7 Kg', precio: 11900 })
mod('ACC-AMER-001', { nombre: 'Arena Sanitaria Americalitter Clean Paw, 15 Kg', precio: 22900 })
mod('ACC-AMLI-002', { precio: 14500 }) // Odor Seal Lavanda 7 kg
mod('ACC-AMER-003', { precio: 28000 }) // Odor Seal Lavanda 15 kg
mod('GAT-AMLI-001', { precio: 13900 }) // Ultra Odor Seal 7 kg
mod('ACC-AMLI-001', { precio: 26900 }) // Ultra Odor Seal 15 kg
mod('ACC-BENG-001', { precio: 5100 })
mod('ACC-BENG-002', { precio: 22500 })
for (const sku of ['ACC-CLEA-001', 'ACC-CLEA-002', 'ACC-CLEA-003', 'ACC-CLEA-004']) mod(sku, { precio: 4900 }) // Clean Cat bentonita 4 kg
mod('ACC-CRYS-002', { precio: 4900 }) // Cristal Marben 1,6 kg (3,8 L)
mod('ACC-CRYS-001', { precio: 9500 }) // Cristal Marben 3,2 kg (7,6 L)
mod('ACC-TOPK-006', { nombre: 'Arena Sanitaria Top-K9 Cristal Fresh 1,6 Kg', precio: 5400 })
for (const sku of ['ACC-EASY-001', 'ACC-EASY-002', 'ACC-EASY-004', 'ACC-EASY-006', 'ACC-EASY-007']) mod(sku, { precio: 6400 }) // Easy Clean 4 kg (5 L)
mod('ACC-FIT-001', { precio: 2950 }) // Fit aglutinante 2 kg
mod('ACC-FIT-002', { precio: 15000 }) // Fit aglutinante carbón 10 kg
mod('ACC-FITF-001', { precio: 13300 }) // Fit aglutinante lavanda 10 kg
mod('ACC-FITF-002', { precio: 12900 }) // Fit microcrystal 3,2 kg
mod('ACC-ULTR-001', { precio: 7500 }) // Fit cristal Ultra Fresh 1,6 kg
mod('ACC-NEOC-001', { precio: 22500 })
mod('ACC-TOPK-014', { precio: 2700 }) // Top-K9 aglutinante 2 kg
mod('ACC-TOPK-008', { precio: 2700 })
ocultar('ACC-TOPK-009', 'Repetido de «Arena Sanitaria Aglutinante Top-K9 Aroma Natural, 2 Kg» (sin precio)')
mod('ACC-TOPK-003', { precio: 3200 }) // Top-K9 ecológica 2 kg
mod('ACC-TOPK-002', { precio: 3200 })
mod('ACC-TOPK-010', { precio: 6100 }) // Top-K9 ecológica 4 kg
mod('ACC-TOPK-004', { precio: 3900 }) // Top-K9 mineral 2 kg
for (const sku of ['ACC-TURB-002', 'ACC-TURB-003', 'ACC-TURB-005']) mod(sku, { precio: 13400 }) // Turbo 10 kg
for (const sku of ['ACC-GEN-013', 'ACC-VIPC-002', 'ACC-VIPC-004', 'ACC-VIPC-006']) mod(sku, { precio: 4400 }) // VIP 3 kg
for (const sku of ['ACC-VIPC-001', 'ACC-VIPC-005']) mod(sku, { precio: 6700 }) // VIP 5 kg
mod('ACC-VIPC-003', { precio: 12500 }) // VIP 10 kg
mod('ACC-GEN-006', { nombre: 'Arena Sanitaria Vip Cat Aroma Lavanda 10 Kg', marca: 'Vip Cat', precio: 12500 })
agregar({ nombre: 'Arena Sanitaria Cool & Clean 17,2 Kg', marca: 'Cool & Clean', categoria: 'arena', subcategoria: 'Aglutinante', precio: 26000, disponibilidad: 'con-stock' })
agregar({ nombre: 'Arena Sanitaria Turkat 8,6 Kg', marca: 'Turkat', categoria: 'arena', subcategoria: 'Aglutinante', precio: 13900, disponibilidad: 'con-stock' })

// ---------- Lista de la dueña ----------
mod('GAT-AMIT-005', { precio: 19200 }) // Amity esterilizado 2 kg (la lista de la dueña dice $19.200)
for (const sku of ['PER-MAST-005', 'PER-MAST-006']) mod(sku, { precio: 700 }) // sobres Master Dog a $700
for (const sku of ['PER-BEST-003', 'PER-BEST-004']) mod(sku, { precio: 1950 }) // latas Bestpet a $1.950
// Wanpy: los "sobres" de sabores son los snacks Wanpy (ya a $5.100 con imagen oficial). El "Sobre Wanpy Perro Carne"
// era el mismo Beef Jerky Slices: queda oculto como repetido.
ocultar('PER-WANP-001', 'Repetido de «Snack Wanpy, Beef Jerky Slices» (la foto sacada era ese producto)')
// Sobres Fit Formula Todas las Edades a $870: las cards con código real pasan a llamarse así (incluye la de carne)
mod('PER-FITF-021', { nombre: 'Sobre Fit Formula Todas las Edades, Sabor Carne 85 Gr', precio: 870 })
mod('PER-FITF-022', { nombre: 'Sobre Fit Formula Todas las Edades, Sabor Pollo 85 Gr', precio: 870 })
mod('PER-FITF-023', { nombre: 'Sobre Fit Formula Todas las Edades, Sabor Cordero 85 Gr', precio: 870 })
ocultar('PER-FITF-025', 'Repetido de «Sobre Fit Formula Todas las Edades, Sabor Cordero 85 Gr» (código inventado)')
ocultar('PER-FITF-026', 'Repetido de «Sobre Fit Formula Todas las Edades, Sabor Pollo 85 Gr» (código inventado)')
agregar({ nombre: 'Alimento Bravery Perro Adulto Raza Pequeña Sabor Salmón 2 Kg', marca: 'Bravery', categoria: 'perros', subcategoria: 'Alimento seco', precio: null, disponibilidad: 'consultar', nota: 'Monto a confirmar por la dueña' })
agregar({ nombre: 'Snack Fit Formula Tiritas de Pollo 100 Gr', marca: 'Fit Formula', categoria: 'perros', subcategoria: 'Snacks y premios', precio: 2400, disponibilidad: 'consultar' })
agregar({ nombre: 'Snack Fit Formula Trutro de Pollo 100 Gr', marca: 'Fit Formula', categoria: 'perros', subcategoria: 'Snacks y premios', precio: 2400, disponibilidad: 'consultar' })
// Fancy Feast: nombres según el envase (las fotos se intercambian aparte)
mod('GAT-PURI-016', { nombre: 'Sobre Fancy Feast Goulash con Atún 85 Gr' })
mod('GAT-PURI-014', { nombre: 'Sobre Fancy Feast Demi Glace con Carne 85 Gr' })
mod('GAT-PURI-015', { nombre: 'Sobre Fancy Feast Casserole con Pollo y Pavo 85 Gr' })
mod('GAT-PURI-013', { nombre: 'Sobre Fancy Feast Goulash con Pavo 85 Gr' })
mod('GAT-PURI-004', { nombre: 'Sobre Fancy Feast Casserole con Atún y Salmón 85 Gr' })
agregar({ nombre: 'Sobre Felix Megamix Gatitos 85 Gr', marca: 'Felix', categoria: 'gatos', subcategoria: 'Alimento húmedo', precio: null, disponibilidad: 'consultar' })
agregar({ nombre: 'Sobre Felix Megamix Adulto 85 Gr', marca: 'Felix', categoria: 'gatos', subcategoria: 'Alimento húmedo', precio: null, disponibilidad: 'consultar' })
mod('GAT-FELI-011', { nombre: 'Snack Felix Travesuras Bocaditos de Salmón 40 Gr', precio: 890 })
mod('GAT-FELI-010', { nombre: 'Snack Felix Travesuras Bocaditos de Pollo 40 Gr', precio: 890 })
agregar({ nombre: 'Sobre Fit Formula Gato Sabor Pollo 85 Gr', marca: 'Fit Formula', categoria: 'gatos', subcategoria: 'Alimento húmedo', precio: 870, disponibilidad: 'consultar' })
mod('GAT-MAST-004', { precio: 700 }) // sobre Master Cat gatitos
// Sobres Cat Chow: adulto carne, esterilizado carne, adulto pescado y esterilizado pescado (este último estaba oculto)
mostrar('GAT-CATC-008')
mod('GAT-CATC-008', { nombre: 'Sobre Cat Chow Esterilizados Sabor Pescado 85 Gr' })
agregar({ nombre: 'Sobre Churu Stew, Receta Pollo y Atún 40 Gr', marca: 'Inaba', categoria: 'gatos', subcategoria: 'Snacks y premios', precio: 1300, disponibilidad: 'consultar' })
// Leonardo: se retiran los sobres (bolsitas); las latas se mantienen
for (const sku of ['GAT-LEON-006', 'GAT-LEON-007', 'GAT-LEON-008', 'GAT-LEON-010', 'GAT-LEON-011']) ocultar(sku, 'Lista de la dueña: retirar los alimentos Leonardo en bolsitas')

// Excepciones de código inventado: fuera los que quedaron repetidos, adentro el sobre Cat Chow esterilizado pescado
aj.excepcionesCodigoInventado = [...new Set([...aj.excepcionesCodigoInventado.filter(s => !['PER-WANP-001', 'PER-FITF-025'].includes(s)), 'GAT-CATC-008'])]

aj.modificados = Object.fromEntries(Object.entries(aj.modificados).sort(([a], [b]) => a.localeCompare(b)))
aj.excluidos = Object.fromEntries(Object.entries(aj.excluidos).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(RUTA_AJUSTES, JSON.stringify(aj, null, 1) + '\n')
console.log(`Ajustes: ${Object.keys(aj.excluidos).length} ocultos, ${Object.keys(aj.modificados).length} modificados, ${aj.agregados.length} agregados`)
