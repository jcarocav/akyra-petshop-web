// Inicio: fotos de mascotas en las categorías y portada (hero) más baja con los controles adentro.
import { expect, test } from './ayuda.mjs'

const CATEGORIAS = ['perros', 'gatos', 'otras-mascotas', 'granel', 'arena', 'salud-higiene']

test.describe('cards de categorías con foto', () => {
  test('cada card tiene su foto decorativa (alt vacío), cargada, y sigue siendo un solo enlace con su nombre', async ({ page }) => {
    await page.goto('/index.html?tema=ninguno')
    await page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach(i => { i.loading = 'eager' }))
    await page.waitForLoadState('networkidle')
    const tarjetas = page.locator('#categorias a.categoria')
    await expect(tarjetas).toHaveCount(6) // Accesorios y Ropa ocultas por pedido de la dueña
    for (const id of CATEGORIAS) {
      const card = page.locator(`#categorias a.categoria[href="catalogo.html?categoria=${id}"]`)
      await expect(card).toHaveCount(1)
      const img = card.locator('img')
      await expect(img).toHaveCount(1)
      await expect(img).toHaveAttribute('alt', '')
      await expect(img).toHaveAttribute('src', `assets/img/categorias/${id}.webp`)
      expect(await img.evaluate(i => i.complete && i.naturalWidth > 0), id).toBe(true)
      // decorativa: oculta a lectores de pantalla; el nombre accesible es solo el texto de la card
      await expect(card.locator('.categoria__icono')).toHaveAttribute('aria-hidden', 'true')
      await expect(card.locator('.categoria__nombre')).toBeVisible()
    }
    expect(await page.locator('#categorias a.categoria a').count()).toBe(0)
  })

  test('el texto, el "desde…" y los enlaces siguen igual', async ({ page }) => {
    await page.goto('/index.html?tema=ninguno')
    const nombres = await page.locator('#categorias .categoria__nombre').allTextContents()
    expect(nombres).toEqual(['Perros', 'Gatos', 'Otras mascotas', 'Granel', 'Arena', 'Salud/Higiene'])
    await expect(page.locator('a.categoria[href$="categoria=granel"] .categoria__detalle')).toContainText('desde 0,1 kg')
  })

  test('la foto no tapa el texto de la card y la card no se desborda (320, 390 y 640 px)', async ({ page, browserName }) => {
    // WebKit no deja bajar de ~346 px de ancho (también pasa en la versión anterior): ahí no se prueba el desborde
    for (const ancho of [320, 390, 640, 1366]) {
      await page.setViewportSize({ width: ancho, height: 900 })
      await page.goto('/index.html?tema=ninguno')
      await page.locator('#categorias').scrollIntoViewIfNeeded()
      if (browserName !== 'webkit') expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `desborde a ${ancho}px`).toBeLessThanOrEqual(1)
      const choques = await page.evaluate(() => {
        const malos = []
        for (const c of document.querySelectorAll('#categorias .categoria')) {
          const foto = c.querySelector('img').getBoundingClientRect()
          const caja = c.getBoundingClientRect()
          for (const t of c.querySelectorAll('.categoria__nombre, .categoria__detalle')) {
            const r = document.createRange(); r.selectNodeContents(t)
            for (const l of r.getClientRects()) {
              const se_cruzan = l.left < foto.right - 1 && l.right > foto.left + 1 && l.top < foto.bottom - 1 && l.bottom > foto.top + 1
              if (se_cruzan) malos.push(`${c.getAttribute('href')} · ${t.className}`)
            }
          }
          if (foto.left < caja.left - 1 || foto.right > caja.right + 1) malos.push(`${c.getAttribute('href')}: la foto se sale de los lados`)
        }
        return malos
      })
      expect(choques, `a ${ancho}px`).toEqual([])
    }
  })

  test('en escritorio las cards de cada fila miden lo mismo (3 por fila)', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Medidas de escritorio')
    await page.setViewportSize({ width: 1366, height: 900 })
    await page.goto('/index.html?tema=ninguno')
    await page.locator('#categorias').scrollIntoViewIfNeeded()
    await page.evaluate(() => document.fonts.ready)
    await page.waitForLoadState('networkidle')
    const cajas = await page.locator('#categorias a.categoria').evaluateAll(cs => cs.map(c => { const r = c.getBoundingClientRect(); return { top: Math.round(r.top), alto: Math.round(r.height) } }))
    const filas = [...new Set(cajas.map(c => c.top))]
    expect(filas.length, JSON.stringify(cajas)).toBe(2) // 6 cards en 2 filas de 3
    for (const f of filas) { const altos = cajas.filter(c => c.top === f).map(c => c.alto); expect(Math.max(...altos) - Math.min(...altos), JSON.stringify(cajas)).toBeLessThanOrEqual(1) }
  })

  test('con movimiento reducido la foto no se mueve al pasar el mouse', async ({ browser }) => {
    const contexto = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1366, height: 900 } })
    const page = await contexto.newPage()
    await page.addInitScript(() => localStorage.setItem('akyra_privacidad_aceptada', 'true'))
    await page.goto('http://localhost:4173/index.html?tema=ninguno')
    const card = page.locator('a.categoria').first()
    await card.scrollIntoViewIfNeeded()
    await card.hover()
    await page.waitForTimeout(200)
    // en reposo y con el mouse encima la foto está en el mismo lugar (sin subir 3 px)
    const y = () => card.locator('img').evaluate(i => Math.round(i.getBoundingClientRect().top * 10) / 10)
    const conMouse = await y()
    await page.mouse.move(0, 0)
    await page.waitForTimeout(200)
    expect(await y()).toBe(conMouse)
    await contexto.close()
  })
})

test.describe('portada (hero) más baja', () => {
  test('en 1366×768 y 1920×1080 la franja de ayuda se ve completa sin hacer scroll', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Pantallas de escritorio')
    for (const [w, h] of [[1366, 768], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/index.html?tema=ninguno')
      await page.waitForLoadState('networkidle')
      const fin = await page.locator('.atajos').evaluate(e => Math.round(e.getBoundingClientRect().bottom))
      expect(fin, `${w}×${h}`).toBeLessThanOrEqual(h)
      await expect(page.getByText('¿Necesitas ayuda?')).toBeInViewport({ ratio: 1 })
    }
  })

  test('los puntos están dentro del hero, al centro del borde de abajo; sin flechas, pausa ni título visible', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Escritorio')
    await page.setViewportSize({ width: 1366, height: 768 })
    await page.goto('/index.html?tema=ninguno')
    const hero = await page.locator('.hero').boundingBox()
    const puntos = await page.locator('.hero__puntos').boundingBox()
    expect(puntos.y).toBeGreaterThanOrEqual(hero.y)
    expect(puntos.y + puntos.height).toBeLessThanOrEqual(hero.y + hero.height + 1)
    expect(hero.y + hero.height - (puntos.y + puntos.height)).toBeLessThanOrEqual(16) // pegados abajo
    expect(Math.abs(puntos.x + puntos.width / 2 - (hero.x + hero.width / 2))).toBeLessThanOrEqual(2) // al centro
    const botonCta = await page.locator('.hero__diapositiva.activa .boton').boundingBox()
    expect(puntos.y).toBeGreaterThanOrEqual(botonCta.y + botonCta.height) // no tapan el botón del hero
    await expect(page.locator('#hero-anterior, #hero-siguiente, #hero-pausa, .hero__controles')).toHaveCount(0)
    // "Maskotería Akyra" ya no se ve en la portada (el h1 queda para buscadores y lectores de pantalla)
    const h1 = page.locator('h1#hero-marca')
    await expect(h1).toHaveClass(/visualmente-oculto/)
    expect((await h1.boundingBox()).width).toBeLessThanOrEqual(1)
  })

  test('las fotos del hero no tapan el texto ni el botón en ninguna portada, y no se pixelan', async ({ page, isMobile }) => {
    test.setTimeout(60_000)
    for (const [w, h] of isMobile ? [[390, 844]] : [[1366, 768], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/index.html?tema=ninguno')
      await page.waitForLoadState('networkidle')
      for (let i = 0; i < 2; i++) {
        const r = await page.evaluate(async () => {
          const d = document.querySelector('.hero__diapositiva.activa')
          const im = d.querySelector('.hero__imagen').getBoundingClientRect()
          const cajas = [...d.querySelectorAll('.hero__titulo, .hero__bajada, .boton')].map(e => e.getBoundingClientRect())
          const cruza = cajas.some(c => c.left < im.right - 4 && c.right > im.left + 4 && c.top < im.bottom - 4 && c.bottom > im.top + 4)
          const el = d.querySelector('.hero__imagen')
          // Píxeles reales del archivo elegido (sin la corrección de densidad del srcset, que WebKit calcula distinto)
          const archivo = new Image()
          archivo.src = el.currentSrc
          await archivo.decode()
          // Ancho realmente dibujado (la van usa object-fit: contain dentro de una caja más ancha), en píxeles de
          // pantalla hasta 2x (más que eso no se nota)
          const dibujado = Math.min(im.width, im.height * archivo.naturalWidth / archivo.naturalHeight) * Math.min(devicePixelRatio, 2)
          return { cruza, escala: archivo.naturalWidth / dibujado }
        })
        expect(r.cruza, `portada ${i + 1} a ${w}px`).toBe(false)
        expect(r.escala, 'foto con resolución suficiente').toBeGreaterThanOrEqual(0.99)
        await page.locator('.hero__punto').nth((i + 1) % 2).click()
        await page.waitForTimeout(700)
      }
    }
  })

  test('la van de granel llega al borde derecho del hero sin tocar el borde de arriba', async ({ page, isMobile }) => {
    for (const [w, h] of isMobile ? [[390, 844]] : [[1366, 768], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto('/index.html?tema=ninguno')
      await page.locator('.hero__punto').nth(1).click()
      const van = page.locator('.hero__imagen--van')
      await expect(van).toBeVisible()
      await expect.poll(() => van.evaluate(i => i.complete && i.naturalWidth > 0)).toBe(true)
      const r = await van.evaluate(el => {
        const im = el.getBoundingClientRect()
        const hero = el.closest('.hero').getBoundingClientRect()
        const alto = Math.min(im.height, im.width * el.naturalHeight / el.naturalWidth)
        return { derecha: im.right - hero.right, arriba: im.bottom - alto - hero.top }
      })
      expect(r.derecha, `borde derecho a ${w}px`).toBeGreaterThanOrEqual(-1)
      expect(r.arriba, `espacio arriba a ${w}px`).toBeGreaterThanOrEqual(40)
    }
  })

  test('en celular el hero es compacto y la franja de ayuda aparece antes', async ({ page, isMobile, browserName }) => {
    const sinDesborde = async () => browserName === 'webkit' || expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
    test.skip(!isMobile, 'Celular')
    await page.goto('/index.html?tema=ninguno')
    await page.waitForLoadState('networkidle')
    const hero = await page.locator('.hero').boundingBox()
    expect(hero.height).toBeLessThanOrEqual(460)
    const puntos = await page.locator('.hero__puntos').boundingBox()
    expect(puntos.y + puntos.height).toBeLessThanOrEqual(hero.y + hero.height + 1)
    await sinDesborde()
  })

  test('los puntos son accesibles: uno por portada, con nombre, marcan la actual y elegir uno detiene el avance', async ({ page }) => {
    await page.clock.install()
    await page.goto('/index.html?tema=ninguno')
    const puntos = page.locator('.hero__punto')
    await expect(puntos).toHaveCount(2)
    await expect(puntos.nth(0)).toHaveAccessibleName('Portada 1 de 2: Inauguramos nuestro sitio web')
    await expect(puntos.nth(0)).toHaveAttribute('aria-current', 'true')
    for (const caja of [await puntos.nth(0).boundingBox(), await puntos.nth(1).boundingBox()]) {
      expect(caja.width).toBeGreaterThanOrEqual(24)
      expect(caja.height).toBeGreaterThanOrEqual(24)
    }
    // Avanza sola cada 7 s
    await page.mouse.move(0, 700)
    await page.clock.runFor(7_500)
    await expect(puntos.nth(1)).toHaveAttribute('aria-current', 'true')
    await expect(page.locator('.hero__diapositiva.activa')).toHaveAttribute('aria-label', 'Alimento a granel')
    // Elegir un punto muestra esa portada y la deja quieta
    await puntos.nth(0).click()
    await expect(puntos.nth(0)).toHaveAttribute('aria-current', 'true')
    await expect(puntos.nth(1)).not.toHaveAttribute('aria-current', 'true')
    await page.mouse.move(0, 700)
    await page.clock.runFor(20_000)
    await expect(puntos.nth(0)).toHaveAttribute('aria-current', 'true')
  })
})
