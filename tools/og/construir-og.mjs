#!/usr/bin/env node
// ============================================================
// Imagen para compartir el link (Open Graph, 1200 x 630): assets/og/og-image.jpg
// Se arma con una página HTML (logo, textos con las fuentes del sitio y la foto de la portada 1) y se fotografía
// con el Chromium de Playwright. Volver a correr si cambia el logo, la cantidad de sucursales o la foto.
// Uso: node tools/og/construir-og.mjs
// ============================================================
import { writeFileSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'
import sharp from 'sharp'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
const url = ruta => pathToFileURL(join(RAIZ, ruta)).href

const html = `<!doctype html><html lang="es-CL"><head><meta charset="utf-8"><style>
@font-face { font-family: Fredoka; src: url("${url('assets/fuentes/fredoka.woff2')}") format("woff2"); font-weight: 300 700; }
@font-face { font-family: Nunito; src: url("${url('assets/fuentes/nunito-sans.woff2')}") format("woff2"); font-weight: 200 1000; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; overflow: hidden; background: #d91a5b; font-family: Fredoka, sans-serif; color: #fff; position: relative; }
.logo { position: absolute; left: 64px; top: 64px; width: 520px; padding: 26px 34px; background: #00b0a3; border-radius: 28px; }
.logo img { display: block; width: 100%; height: auto; }
h1 { position: absolute; left: 64px; top: 300px; width: 640px; font-size: 68px; line-height: 1.04; font-weight: 700; text-shadow: 0 6px 18px rgba(20,16,20,.25); }
p { position: absolute; left: 64px; top: 460px; font-family: Nunito, sans-serif; font-size: 34px; font-weight: 800; color: #ffd35c; }
.web { top: 512px; font-size: 26px; font-weight: 700; color: #fff; opacity: .92; }
.mascotas { position: absolute; right: 30px; bottom: 0; height: 580px; width: auto; filter: drop-shadow(0 14px 22px rgba(34,29,61,.3)); }
</style></head><body>
<div class="logo"><img src="${url('assets/logo/logo-akyra-2026.svg')}" alt=""></div>
<h1>Todo para tu perro<br>y tu gato</h1>
<p>2 sucursales en Punta Arenas</p>
<p class="web">maskoteriaakyra.cl · pedidos por WhatsApp</p>
<img class="mascotas" src="${url('assets/hero/portada-lanzamiento-1000.webp')}" alt="">
</body></html>`

const temporal = join(RAIZ, '.tmp', 'og.html')
writeFileSync(temporal, html)
const navegador = await chromium.launch()
const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 } })
await pagina.goto(pathToFileURL(temporal).href)
await pagina.evaluate(() => document.fonts.ready)
await pagina.waitForLoadState('networkidle')
const png = await pagina.screenshot({ type: 'png' })
await navegador.close()
rmSync(temporal, { force: true })
await sharp(png).jpeg({ quality: 86, mozjpeg: true }).toFile(join(RAIZ, 'assets', 'og', 'og-image.jpg'))
console.log('assets/og/og-image.jpg listo (1200 x 630)')
