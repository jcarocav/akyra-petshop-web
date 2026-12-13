// Pestaña "Imágenes pendientes": quitar de la web, pegar un pantallazo y pegar el link de la imagen
// (la herramienta busca la foto dentro de la página, le quita el fondo y la deja lista).
import { expect, test } from '@playwright/test'
import { createServer } from 'node:http'
import AxeBuilder from '@axe-core/playwright'
import sharp from 'sharp'
import { iniciarHerramienta, leerRevision } from './ayuda.mjs'

test.describe.configure({ mode: 'serial' })

const FOTO = () => sharp({ create: { width: 700, height: 700, channels: 3, background: '#ffffff' } })
  .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="460"><rect width="300" height="460" rx="20" fill="#1e7a46"/></svg>'), left: 200, top: 120 }])
  .jpeg({ quality: 88 }).toBuffer()

// Una "tienda" de prueba en este mismo PC (el servidor de la herramienta la acepta solo con AKYRA_ENLACES_LOCALES=1)
let tienda, h
test.beforeAll(async () => {
  const foto = await FOTO()
  const chica = await sharp({ create: { width: 60, height: 60, channels: 3, background: '#c00' } }).png().toBuffer()
  tienda = createServer((req, res) => {
    if (req.url === '/producto') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<html><head><meta property="og:image" content="/fotos/saco.jpg"></head><body><img src="/logo.png" width="200"></body></html>')
    } else if (req.url === '/sin-foto') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end('<html><body><img src="/icono-chico.png"></body></html>')
    } else if (req.url === '/fotos/saco.jpg') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); res.end(foto) }
    else if (req.url === '/icono-chico.png') { res.writeHead(200, { 'Content-Type': 'image/png' }); res.end(chica) }
    else { res.writeHead(404); res.end() }
  })
  await new Promise(r => tienda.listen(0, '127.0.0.1', r))
  h = await iniciarHerramienta({ entorno: { AKYRA_ENLACES_LOCALES: '1' } })
})
test.afterAll(async () => { await h?.detener(); tienda?.close() })

const urlTienda = ruta => `http://127.0.0.1:${tienda.address().port}${ruta}`
async function abrirPendientes(page) {
  await page.goto(h.url())
  await expect(page.locator('#cargando')).toBeHidden()
  await page.locator('#pestana-pendientes').click()
  await expect(page.locator('#vista-pendientes')).toBeVisible()
}
const fila = (page, sku) => page.locator(`#pendientes-listas li[data-sku="${sku}"]`)

test('cada producto pendiente tiene Subir foto, Buscar en Google, Pegar pantallazo, Pegar link y Quitar de la web', async ({ page }) => {
  await abrirPendientes(page)
  const f = fila(page, 'PER-OTRA-904')
  for (const nombre of ['Pegar pantallazo', 'Pegar link de la imagen', 'Quitar de la web', 'Buscar en Google']) {
    await expect(f.getByText(nombre, { exact: true })).toBeVisible()
  }
  await expect(f.locator('input[type="file"]:not([capture])')).toHaveCount(1) // "Subir foto" sigue
  const axe = await new AxeBuilder({ page }).include('#vista-pendientes').analyze()
  expect(axe.violations).toEqual([])
})

test('pegar el link de la página de una tienda: encuentra la foto del producto, la procesa y sale de la lista', async ({ page }) => {
  await abrirPendientes(page)
  const f = fila(page, 'PER-OTRA-904')
  await f.getByRole('button', { name: /Pegar link de la imagen/ }).click()
  const dialogo = page.locator('#dialogo')
  await expect(dialogo).toBeVisible()
  // Un link sin foto de producto: avisa y deja corregir
  await dialogo.getByLabel('Link de la imagen').fill(urlTienda('/sin-foto'))
  await dialogo.getByRole('button', { name: 'Buscar la imagen' }).click()
  await expect(dialogo.locator('.rev-pegar__estado')).toContainText('No encontré una imagen de producto')
  const axe = await new AxeBuilder({ page }).include('#dialogo').analyze()
  expect(axe.violations).toEqual([])
  // El link bueno
  await dialogo.getByLabel('Link de la imagen').fill(urlTienda('/producto'))
  await dialogo.getByRole('button', { name: 'Buscar la imagen' }).click()
  await expect(page.locator('#dialogo-titulo')).toHaveText('Foto nueva', { timeout: 30_000 }) // procesada: elegir "Usar esta"
  await expect(f).toHaveCount(0)
  const foto = leerRevision(h).cambios['PER-OTRA-904'].foto.valor
  expect(foto.tipo).toBe('enlace')
  expect(foto.fuente).toBe(urlTienda('/fotos/saco.jpg'))
})

test('pegar un pantallazo con Ctrl+V lo sube como foto del producto', async ({ page }) => {
  await abrirPendientes(page)
  const f = fila(page, 'SAL-PRUE-909')
  await f.getByRole('button', { name: /Pegar pantallazo/ }).click()
  await expect(page.locator('#dialogo')).toBeVisible()
  await expect(page.locator('#dialogo .rev-pegar')).toBeFocused()
  const png = (await sharp({ create: { width: 500, height: 400, channels: 3, background: '#335599' } }).png().toBuffer()).toString('base64')
  await page.evaluate(async b64 => {
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    const datos = new DataTransfer()
    datos.items.add(new File([bytes], 'pantallazo.png', { type: 'image/png' }))
    document.querySelector('#dialogo .rev-pegar').dispatchEvent(new ClipboardEvent('paste', { clipboardData: datos, bubbles: true, cancelable: true }))
  }, png)
  await expect(f).toHaveCount(0)
  await expect.poll(() => leerRevision(h).cambios['SAL-PRUE-909']?.foto?.valor?.tipo).toBe('propia')
})

test('"Quitar de la web" pide confirmar y saca el producto de la lista (se puede deshacer)', async ({ page }) => {
  await abrirPendientes(page)
  const f = fila(page, 'GRA-PRUE-908')
  await f.getByRole('button', { name: /Quitar de la web/ }).click()
  await expect(page.locator('#dialogo-titulo')).toContainText('Eliminar de la web')
  await page.locator('#dialogo').getByRole('button', { name: 'Eliminar de la web' }).click()
  await expect(f).toHaveCount(0)
  expect(leerRevision(h).cambios['GRA-PRUE-908'].eliminar.valor).toBeTruthy()
})
