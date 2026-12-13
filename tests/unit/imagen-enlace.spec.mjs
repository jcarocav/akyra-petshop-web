// Buscar la foto del producto dentro de un link (herramienta de revisión, "Pegar link de la imagen")
import { expect, test } from '@playwright/test'
import { candidatosDeHtml, desdeGoogle, esDireccionInterna } from '../../tools/revision/imagen-enlace.mjs'

test('de una página de tienda saca primero la foto del producto (JSON-LD), luego og:image y después las fotos de producto, nunca el logo', () => {
  const html = `<html><head>
    <meta property="og:image" content="/wp-content/uploads/saco-15kg.jpg">
    <meta name="twitter:image" content="/wp-content/uploads/2023/03/logo_trans.png">
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","image":["https://cdn.tienda.cl/saco-grande.jpg"]}</script>
    </head><body>
    <img src="/logo-tienda.png" width="300"><img src="/img/banner-promo.jpg" width="1200">
    <img class="wp-post-image" src="/wp-content/uploads/saco-15kg-800x800.jpg" width="800">
    <img src="data:image/gif;base64,R0lGOD">
    </body></html>`
  expect(candidatosDeHtml(html, 'https://tienda.cl/producto/saco')).toEqual([
    'https://cdn.tienda.cl/saco-grande.jpg',
    'https://tienda.cl/wp-content/uploads/saco-15kg.jpg',
    'https://tienda.cl/wp-content/uploads/saco-15kg-800x800.jpg'
  ])
})

test('un enlace de Google Imágenes lleva a la imagen original y a la página de origen', () => {
  const g = desdeGoogle(new URL('https://www.google.com/imgres?imgurl=https%3A%2F%2Ftienda.cl%2Ffoto.jpg&imgrefurl=https%3A%2F%2Ftienda.cl%2Fproducto&h=800'))
  expect(g).toEqual({ imagen: 'https://tienda.cl/foto.jpg', pagina: 'https://tienda.cl/producto' })
  expect(desdeGoogle(new URL('https://tienda.cl/foto.jpg'))).toBeNull()
  expect(desdeGoogle(new URL('https://www.google.com/search?q=dog+chow&udm=2'))).toEqual({ imagen: null, pagina: null })
})

test('no va a buscar imágenes dentro de la red de la casa o la tienda', () => {
  for (const h of ['localhost', '127.0.0.1', '192.168.1.10', '10.0.0.5', '172.20.1.1', '169.254.1.1', '[::1]', 'impresora.local']) expect(esDireccionInterna(h), h).toBe(true)
  for (const h of ['tienda.cl', 'cdn.shopify.com', '8.8.8.8', '172.32.0.1']) expect(esDireccionInterna(h), h).toBe(false)
})
