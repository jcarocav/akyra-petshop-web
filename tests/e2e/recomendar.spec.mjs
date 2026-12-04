// Contacto: formulario para recomendar un producto que el cliente no encontró (abre WhatsApp con el mensaje listo).
import AxeBuilder from '@axe-core/playwright'
import { expect, NUMERO_TIENDA, test } from './ayuda.mjs'

test('recomendar un producto: valida, y abre WhatsApp de la tienda con el mensaje listo', async ({ page, context }) => {
  await page.goto('/contactenos.html#recomendar')
  const form = page.locator('#form-recomendar')
  await expect(page.getByRole('heading', { name: /Recomiéndanos traerlo/ })).toBeVisible()
  await form.getByRole('button', { name: 'Enviar recomendación por WhatsApp' }).click()
  await expect(page.locator('#recomendar-errores')).toContainText('Revisa 2 campos')
  await expect(page.locator('#recomendar-producto')).toHaveAttribute('aria-invalid', 'true')
  await page.getByLabel('Producto que buscas *').fill('Alimento Acana gato adulto 1,8 kg')
  await page.getByLabel('Marca (opcional)').fill('Acana')
  await page.getByLabel('Para qué mascota').selectOption('Gato')
  await page.getByLabel('Tu nombre *').fill('Ana')
  const nueva = context.waitForEvent('page')
  await form.getByRole('button', { name: 'Enviar recomendación por WhatsApp' }).click()
  const url = new URL((await nueva).url())
  expect(url.hostname).toBe('wa.me')
  expect(url.pathname).toBe(`/${NUMERO_TIENDA}`)
  const texto = url.searchParams.get('text')
  expect(texto).toContain('Producto: Alimento Acana gato adulto 1,8 kg')
  expect(texto).toContain('Marca: Acana')
  expect(texto).toContain('Mascota: Gato')
  await expect(page.locator('#recomendar-listo')).toBeVisible()
})

test('la sección de recomendación es accesible y se llega desde el catálogo y el pie', async ({ page }) => {
  await page.goto('/contactenos.html')
  const r = await new AxeBuilder({ page }).include('#recomendar').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(r.violations).toEqual([])
  await expect(page.locator('.pie a[href="contactenos.html#recomendar"]')).toHaveCount(1)
  await page.goto('/catalogo.html?buscar=productoquenoexiste')
  await expect(page.locator('#catalogo-vacio a[href="contactenos.html#recomendar"]')).toBeVisible()
})
