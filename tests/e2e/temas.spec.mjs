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
  // No tapa nada: los clics llegan al contenido
  await page.locator('#boton-carrito').click()
  await expect(page.locator('#carrito')).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(nieve).toBeHidden()
  // Otros temas no traen nieve
  await abrirEn(page, '2026-10-15T12:00:00-03:00')
  await expect(page.locator('.tema-nieve')).toHaveCount(0)
})

test('Navidad: la portada 2 es el cupón, con la ilustración de fondo y el texto sin tapar a los animales', async ({ page }) => {
  await abrirEn(page, '2026-12-09T12:00:00-03:00')
  await expect(page.locator('#hero-contador')).toHaveText('1 de 3')
  await page.locator('#hero-siguiente').click()
  const arte = page.locator('[data-portada="navidad-cupon"]')
  await expect(arte).toBeVisible()
  await expect(page.locator('#hero-contador')).toHaveText('2 de 3')
  await expect(arte.locator('.hero__titulo')).toHaveText('¡Visítanos y obtén tu cupón para ganar grandes premios para esta Navidad!')
  await expect(arte.getByRole('link', { name: 'Ver nuestras sucursales' })).toHaveAttribute('href', '#sucursales')
  const r = await page.evaluate(() => {
    const hero = document.querySelector('.hero')
    const caja = hero.getBoundingClientRect()
    const estilo = getComputedStyle(hero)
    // La ilustración (1344×756) se dibuja completa abajo a la derecha; los animales están en su 35 % derecho
    const escala = Math.min(caja.width / 1344, caja.height / 756)
    const animalesIzq = caja.right - 1344 * escala * 0.35
    const animalesArriba = caja.bottom - 756 * escala * 0.65
    const cajas = [...hero.querySelectorAll('.hero__diapositiva.activa .hero__titulo, .hero__diapositiva.activa .boton')].map(e => e.getBoundingClientRect())
    return {
      fondo: estilo.backgroundImage, color: getComputedStyle(document.querySelector('.hero__titulo--magenta')).color,
      tapa: cajas.some(c => c.right > animalesIzq && c.bottom > animalesArriba)
    }
  })
  expect(r.fondo).toContain('portada-navidad-')
  expect(r.color).toBe('rgb(217, 26, 91)') // magenta de la marca
  expect(r.tapa).toBe(false)
  // Al pasar a la portada siguiente vuelve el fondo magenta normal
  await page.locator('#hero-siguiente').click()
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('.hero')).backgroundImage)).toBe('none')
  // Después de Navidad ya no está
  await abrirEn(page, '2026-12-26T12:00:00-03:00')
  await expect(page.locator('[data-portada="navidad-cupon"]')).toHaveCount(0)
})
