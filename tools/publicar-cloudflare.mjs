#!/usr/bin/env node
// ============================================================
// PUBLICAR EN CLOUDFLARE PAGES — arma la carpeta "publicar/" solo con
// los archivos del sitio (páginas, JS, CSS, imágenes, datos públicos y
// _headers). Deja fuera lo que es del repositorio y no del sitio:
// tools/, tests/, docs/, apps-script/, vendor/, CLAUDE.md, package.json…
//
// Lo corre Cloudflare Pages en cada publicación:
//   Comando de compilación:  node tools/publicar-cloudflare.mjs
//   Directorio de salida:    publicar
//   Variable de entorno:     SKIP_DEPENDENCY_INSTALL = 1 (no hace falta npm install)
// No usa dependencias: solo Node.
// ============================================================
import { cpSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DESTINO = resolve(process.argv[2] || join(RAIZ, 'publicar'))

// Archivos sueltos de la raíz que son parte del sitio
const ARCHIVOS = /\.(html|css|js)$|^(productos|stock)\.json$|^(sitemap\.xml|robots\.txt|llms\.txt|_headers)$/
const CARPETAS = ['js', 'assets', '.well-known']
// Dentro de esas carpetas, lo que no se publica (fuentes de imágenes en tamaño original)
const EXCLUIDAS = new Set([join('assets', 'originales')])

if (!existsSync(join(RAIZ, '_headers'))) {
  console.error('Falta _headers: corre "npm run paginas" y súbelo al repositorio.')
  process.exit(1)
}

rmSync(DESTINO, { recursive: true, force: true })
let total = 0
for (const nombre of readdirSync(RAIZ)) {
  const ruta = join(RAIZ, nombre)
  if (statSync(ruta).isFile() && ARCHIVOS.test(nombre) && nombre !== 'package.json') {
    cpSync(ruta, join(DESTINO, nombre))
    total++
  }
}
for (const carpeta of CARPETAS) {
  if (!existsSync(join(RAIZ, carpeta))) continue
  cpSync(join(RAIZ, carpeta), join(DESTINO, carpeta), {
    recursive: true,
    filter: origen => {
      const relativa = origen.slice(RAIZ.length + 1)
      if (EXCLUIDAS.has(relativa)) return false
      if (statSync(origen).isFile()) total++
      return true
    }
  })
}
console.log(`Sitio listo en ${DESTINO}: ${total} archivos`)
