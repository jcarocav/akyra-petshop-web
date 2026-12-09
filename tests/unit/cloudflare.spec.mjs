// Publicación en Cloudflare Pages (dominio maskoteriaakyra.cl): _headers, direcciones y carpeta "publicar".
import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const RAIZ = resolve(import.meta.dirname, '..', '..')
const DOMINIO = 'https://maskoteriaakyra.cl/'
const leer = archivo => readFileSync(join(RAIZ, archivo), 'utf8')
const paginas = readdirSync(RAIZ).filter(f => f.endsWith('.html'))

// _headers → { ruta: { cabecera: [valores] } }
function reglas() {
  const resultado = {}
  let actual = null
  for (const linea of leer('_headers').split('\n')) {
    if (!linea.trim() || linea.startsWith('#')) continue
    if (!linea.startsWith(' ')) { actual = resultado[linea.trim()] ??= {}; continue }
    const [nombre, ...valor] = linea.trim().split(': ')
    ;(actual[nombre] ??= []).push(valor.join(': '))
  }
  return resultado
}

test('cada página lleva en _headers la misma CSP de su <meta>, una sola vez, más frame-ancestors', () => {
  const r = reglas()
  for (const pagina of paginas.filter(p => p !== '404.html')) {
    const meta = leer(pagina).match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)[1]
    const rutas = pagina === 'index.html' ? ['/', '/index.html'] : [`/${pagina.replace(/\.html$/, '')}`, `/${pagina}`]
    for (const ruta of rutas) {
      expect(r[ruta]?.['Content-Security-Policy'], ruta).toHaveLength(1)
      expect(r[ruta]['Content-Security-Policy'][0], ruta).toBe(`${meta}; frame-ancestors 'none'; upgrade-insecure-requests`)
    }
  }
  // Ninguna regla general (/*) pone CSP: se juntaría con la de cada página
  for (const [ruta, cab] of Object.entries(r)) if (ruta.includes('*')) expect(cab['Content-Security-Policy'], ruta).toBeUndefined()
  // Las excepciones quedan solo donde corresponden
  for (const [ruta, cab] of Object.entries(r)) {
    const csp = (cab['Content-Security-Policy'] || []).join('')
    if (csp.includes('elfsight')) expect(['/', '/index.html']).toContain(ruta)
    if (csp.includes('web3forms')) expect(['/contactenos', '/contactenos.html']).toContain(ruta)
  }
})

test('cabeceras de seguridad para todo el sitio', () => {
  const todo = reglas()['/*']
  expect(todo['X-Content-Type-Options']).toEqual(['nosniff'])
  expect(todo['Referrer-Policy']).toEqual(['strict-origin-when-cross-origin'])
  expect(todo['Strict-Transport-Security'][0]).toMatch(/^max-age=31536000/)
  expect(todo['Permissions-Policy'][0]).toContain('camera=()')
  expect(todo['X-Frame-Options']).toEqual(['DENY'])
})

test('canonical, og:url, og:image, sitemap y textos apuntan al dominio propio', () => {
  for (const pagina of paginas.filter(p => p !== '404.html')) {
    const html = leer(pagina)
    const esperado = pagina === 'index.html' ? DOMINIO : DOMINIO + pagina.replace(/\.html$/, '')
    expect(html, pagina).toContain(`<link rel="canonical" href="${esperado}">`)
    expect(html, pagina).toContain(`<meta property="og:url" content="${esperado}">`)
    expect(html, pagina).toContain(`<meta property="og:image" content="${DOMINIO}assets/og/og-image.jpg">`)
  }
  expect(leer('404.html')).toContain('<base href="/">')
  for (const archivo of [...paginas, 'sitemap.xml', 'robots.txt', 'llms.txt', '.well-known/security.txt', 'js/pagina-producto.mjs']) {
    expect(leer(archivo), archivo).not.toContain('github.io')
  }
  const sitemap = leer('sitemap.xml')
  expect(sitemap).toContain(`<loc>${DOMINIO}</loc>`)
  expect(sitemap).not.toMatch(/\.html/)
  expect(leer('robots.txt')).toContain(`Sitemap: ${DOMINIO}sitemap.xml`)
})

test('la carpeta "publicar" lleva solo el sitio', () => {
  const destino = mkdtempSync(join(tmpdir(), 'akyra-publicar-'))
  try {
    execFileSync(process.execPath, [join(RAIZ, 'tools', 'publicar-cloudflare.mjs'), destino])
    const raiz = readdirSync(destino)
    for (const necesario of ['index.html', '404.html', '_headers', 'productos.json', 'stock.json', 'styles.css', 'config.js', 'js', 'assets', '.well-known', 'sitemap.xml', 'robots.txt']) {
      expect(raiz, necesario).toContain(necesario)
    }
    for (const privado of ['tools', 'tests', 'docs', 'apps-script', 'vendor', 'node_modules', 'CLAUDE.md', 'README.md', 'package.json', 'package-lock.json', '.claude', '.github', '.tmp']) {
      expect(raiz, privado).not.toContain(privado)
    }
    expect(existsSync(join(destino, 'assets', 'originales'))).toBe(false)
    expect(raiz.some(f => /\.(xlsx|xls|csv)$/i.test(f))).toBe(false)
  } finally {
    rmSync(destino, { recursive: true, force: true })
  }
})
