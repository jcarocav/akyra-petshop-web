// Temas de temporada en el navegador: se fija la fecha y se revisa la decoración.
import { expect, test } from './ayuda.mjs'

async function abrirEn(page, fecha, ruta = 'index.html') {
  await page.clock.setFixedTime(new Date(fecha))
  await page.goto(ruta)
  await expect(page.locator('html')).toHaveClass(/js/)
}

test('en octubre se ve Halloween: guirnalda, detalle en la portada y en el pie', async ({ page }) => {
  await abrirEn(page, '2026-10-15T12:00:00-03:00')
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'halloween')
  const guirnalda = page.locator('.tema-guirnalda')
  await expect(guirnalda).toHaveCount(1)
  await expect(guirnalda).toHaveAttribute('aria-hidden', 'true')
  await expect(page.locator('.hero .tema-adorno')).toHaveCount(1)
  await expect(page.locator('.tema-adorno-pie')).toHaveCount(1)
  // Solo decoración: no recibe clics ni tapa el carrito
  await expect(guirnalda).toHaveCSS('pointer-events', 'none')
  await page.locator('#boton-carrito').click()
  await expect(page.locator('#carrito')).toBeVisible()
})

test('fuera de fecha no hay ninguna decoración', async ({ page }) => {
  await abrirEn(page, '2026-11-15T12:00:00-03:00')
  await expect(page.locator('html')).not.toHaveAttribute('data-tema', /.+/)
  await expect(page.locator('.tema-guirnalda, .tema-adorno, .tema-adorno-pie')).toHaveCount(0)
})

test('Fiestas Patrias: guirnalda todo septiembre y portada solo hasta el 20', async ({ page }) => {
  await abrirEn(page, '2026-09-10T12:00:00-03:00')
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'fiestas-patrias')
  await expect(page.locator('[data-portada="fiestas-patrias"]')).toHaveCount(1)
  await abrirEn(page, '2026-09-25T12:00:00-03:00')
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'fiestas-patrias')
  await expect(page.locator('[data-portada="fiestas-patrias"]')).toHaveCount(0)
})

test('Día del Animal: suma su detalle sin tapar Halloween', async ({ page }) => {
  await abrirEn(page, '2026-10-04T12:00:00-03:00')
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'halloween')
  await expect(page.locator('.hero .tema-adorno')).toHaveCount(2)
})

test('vista previa con ?tema= sin esperar la fecha, también en otras páginas', async ({ page }) => {
  await abrirEn(page, '2026-03-10T12:00:00-03:00', 'index.html?tema=navidad')
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'navidad')
  await expect(page.locator('.tema-guirnalda')).toHaveCount(1)
  await abrirEn(page, '2026-10-15T12:00:00-03:00', 'catalogo.html?tema=ninguno')
  await expect(page.locator('.tema-guirnalda')).toHaveCount(0)
  await abrirEn(page, '2026-03-10T12:00:00-03:00', 'contactenos.html?tema=dia-perro')
  await expect(page.locator('.tema-guirnalda')).toHaveCount(1)
})

test('Navidad: guirnalda, adorno y nieve detrás del contenido (sin nieve con "reducir movimiento")', async ({ page }) => {
  await abrirEn(page, '2026-12-10T12:00:00-03:00')
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'navidad')
  await expect(page.locator('.tema-guirnalda')).toHaveCount(1)
  await expect(page.locator('.hero .tema-adorno')).toHaveCount(1)
  const nieve = page.locator('.tema-nieve')
  await expect(nieve).toHaveCount(1)
  await expect(nieve).toHaveAttribute('aria-hidden', 'true')
  await expect(nieve).toHaveCSS('pointer-events', 'none')
  await expect(nieve).toHaveCSS('z-index', '-1')
  // Luces de colores sobre la guirnalda: tres capas de brillo que titilan a ritmos distintos
  const luces = page.locator('.tema-guirnalda .tema-guirnalda__luces')
  await expect(luces).toHaveCount(3)
  const ritmos = await luces.evaluateAll(capas => capas.map(c => getComputedStyle(c).animationDuration))
  expect(new Set(ritmos).size).toBe(3)
  // Destellos amarillos dentro de la capa de nieve (detrás del contenido, sin clics)
  const destellos = nieve.locator('.tema-destello')
  expect(await destellos.count()).toBeGreaterThanOrEqual(5)
  await expect(destellos.first()).toHaveCSS('background-image', /destello\.svg/)
  // No tapa nada: los clics llegan al contenido
  await page.locator('#boton-carrito').click()
  await expect(page.locator('#carrito')).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(nieve).toBeHidden()
  // Con "reducir movimiento" las luces quedan encendidas y quietas
  await expect(luces.first()).toHaveCSS('animation-name', 'none')
  await expect(luces.first()).toHaveCSS('opacity', '0.85')
  // Otros temas no traen nieve
  await abrirEn(page, '2026-10-15T12:00:00-03:00')
  await expect(page.locator('.tema-nieve')).toHaveCount(0)
})

test('Navidad: la portada 2 es el cupón, sobre el magenta del hero y con su ilustración sin tapar el texto', async ({ page }) => {
  await abrirEn(page, '2026-12-09T12:00:00-03:00')
  const puntos = page.locator('.hero__punto')
  await expect(puntos).toHaveCount(3)
  await expect(puntos.nth(1)).toHaveAccessibleName('Portada 2 de 3: Cupón de Navidad')
  await puntos.nth(1).click()
  const cupon = page.locator('[data-portada="navidad-cupon"]')
  await expect(cupon).toBeVisible()
  await expect(cupon.locator('.hero__titulo')).toHaveText('¡Visítanos y obtén tu cupón para ganar grandes premios para esta Navidad!')
  await expect(cupon.locator('.hero__resalte')).toHaveText('Navidad!')
  await expect(cupon.getByRole('link', { name: 'Ver nuestras sucursales' })).toHaveAttribute('href', '#sucursales')
  const imagen = cupon.locator('img')
  await expect(imagen).toHaveAttribute('src', /portada-navidad-560\.webp$/)
  await expect.poll(() => imagen.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true)
  const r = await page.evaluate(() => {
    const d = document.querySelector('.hero__diapositiva.activa')
    const im = d.querySelector('.hero__imagen').getBoundingClientRect()
    const cajas = [...d.querySelectorAll('.hero__titulo, .boton')].map(e => e.getBoundingClientRect())
    return {
      fondo: getComputedStyle(document.querySelector('.hero')).backgroundColor,
      cruza: cajas.some(c => c.left < im.right - 4 && c.right > im.left + 4 && c.top < im.bottom - 4 && c.bottom > im.top + 4)
    }
  })
  expect(r.fondo).toBe('rgb(217, 26, 91)') // magenta de la marca
  expect(r.cruza).toBe(false)
  // Después de Navidad ya no está
  await abrirEn(page, '2026-12-26T12:00:00-03:00')
  await expect(page.locator('[data-portada="navidad-cupon"]')).toHaveCount(0)
})
