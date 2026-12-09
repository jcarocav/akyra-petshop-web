// Pestaña "Confirmar fotos" de la herramienta de revisión: el dueño decide si cada foto encontrada en tiendas
// (revision-catalogo/fotos-pendientes/, lo arma tools/imagenes/pendientes-visibles.mjs) va a la web o no calza.
import { expect, test } from '@playwright/test'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import sharp from 'sharp'
import { iniciarHerramienta } from './ayuda.mjs'

let h, carpetaFotos
test.beforeAll(async () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'akyra-confirmar-'))
  carpetaFotos = join(carpeta, 'revision-catalogo', 'fotos-pendientes')
  mkdirSync(carpetaFotos, { recursive: true })
  const foto = await sharp({ create: { width: 800, height: 800, channels: 3, background: '#ffffff' } }).webp().toBuffer()
  writeFileSync(join(carpetaFotos, 'PER-OTRA-904-procesada.webp'), foto)
  writeFileSync(join(carpetaFotos, 'lista.json'), JSON.stringify([
    { sku: 'PER-OTRA-904', nombre: 'Producto con foto encontrada', marca: 'Marca', categoria: 'perros' },
    { sku: 'PER-SINF-999', nombre: 'Producto sin foto', marca: 'Otra', categoria: 'perros' }
  ]))
  writeFileSync(join(carpetaFotos, 'candidatos.json'), JSON.stringify({
    'PER-OTRA-904': { fuente: 'tienda.cl', titulo: 'Producto en la tienda 1 Kg', enlace: 'https://tienda.cl/producto', archivo: 'PER-OTRA-904-procesada.webp' },
    'PER-SINF-999': { sinFoto: true }
  }))
  writeFileSync(join(carpetaFotos, 'dudas.json'), JSON.stringify({ 'PER-OTRA-904': 'Revisa el tamaño.' }))
  h = await iniciarHerramienta({ carpeta })
})
test.afterAll(async () => { await h?.detener() })

test('muestra solo las fotos encontradas, con nombre, SKU, tienda y duda; guarda "usar" y "no calza"', async ({ page }) => {
  await page.goto(h.url())
  await expect(page.locator('#cargando')).toBeHidden()
  await expect(page.locator('#pestana-confirmar-n')).toHaveText('(1)')
  await page.locator('#pestana-confirmar').click()
  await expect(page.locator('#pestana-confirmar')).toHaveAttribute('aria-pressed', 'true')
  const item = page.locator('#confirmar-lista li[data-sku="PER-OTRA-904"]')
  await expect(item).toContainText('Producto con foto encontrada')
  await expect(item).toContainText('PER-OTRA-904')
  await expect(item).toContainText('Revisa el tamaño.')
  await expect(item.getByRole('link', { name: 'Producto en la tienda 1 Kg' })).toHaveAttribute('href', 'https://tienda.cl/producto')
  await expect(page.locator('#confirmar-lista li')).toHaveCount(1) // sin foto: no aparece
  expect(await item.locator('img').evaluate(i => i.complete && i.naturalWidth)).toBe(800)

  await item.getByRole('button', { name: 'Sí, usar en la web' }).click()
  await expect(item.getByRole('button', { name: 'Sí, usar en la web' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#pestana-confirmar-n')).toHaveText('(0)')
  expect(JSON.parse(readFileSync(join(carpetaFotos, 'confirmadas.json'), 'utf8'))['PER-OTRA-904'].decision).toBe('usar')

  await item.getByRole('button', { name: 'No calza, la busco yo' }).click()
  await expect(item.getByRole('button', { name: 'No calza, la busco yo' })).toHaveAttribute('aria-pressed', 'true')
  await expect(item.getByRole('button', { name: 'Sí, usar en la web' })).toHaveAttribute('aria-pressed', 'false')
  expect(JSON.parse(readFileSync(join(carpetaFotos, 'confirmadas.json'), 'utf8'))['PER-OTRA-904'].decision).toBe('no-calza')

  // Queda guardado al volver a abrir
  await page.reload()
  await expect(page.locator('#cargando')).toBeHidden()
  await page.locator('#pestana-confirmar').click()
  await expect(page.locator('#confirmar-lista li[data-sku="PER-OTRA-904"]').getByRole('button', { name: 'No calza, la busco yo' })).toHaveAttribute('aria-pressed', 'true')

  const axe = await new AxeBuilder({ page }).include('#vista-confirmar').analyze()
  expect(axe.violations).toEqual([])
})

test('la API rechaza decisiones raras, SKUs ajenos y archivos fuera de la carpeta', async ({ request }) => {
  const enviar = datos => request.post(`${h.origen}/api/confirmar-fotos?clave=${h.clave}`, { data: datos })
  expect((await enviar({ sku: 'PER-OTRA-904', decision: 'borrar-todo' })).status()).toBe(400)
  expect((await enviar({ sku: 'PER-SINF-999', decision: 'usar' })).status()).toBe(404)
  expect((await request.get(`${h.origen}/confirmar/..%2Flista.json?clave=${h.clave}`)).status()).toBe(404)
  expect((await request.get(`${h.origen}/confirmar/PER-OTRA-904-procesada.webp`)).status()).toBe(403)
})
