#!/usr/bin/env node
// ============================================================
// NIEVE DE NAVIDAD — dibuja los dos mosaicos de copos que caen detrás del contenido
// (assets/temas/nieve-cerca.svg y nieve-lejos.svg) y el destello amarillo (destello.svg). Se repiten en la pantalla y se mueven
// con CSS (.tema-nieve en styles.css), así que cada mosaico debe calzar consigo mismo:
// ningún copo toca el borde. Mismo resultado en cada corrida (semilla fija).
// Uso: node tools/temas/construir-nieve.mjs
// ============================================================
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const DESTINO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'temas')
const TAM = 320 // lado del mosaico en px (styles.css usa el mismo valor para el desplazamiento)

// Pseudoaleatorio con semilla (mulberry32)
function azar(semilla) {
  return () => {
    semilla |= 0; semilla = (semilla + 0x6d2b79f5) | 0
    let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Copo con 6 brazos (para algunos de los grandes)
function estrella(x, y, r, opacidad) {
  const brazos = []
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3
    const dx = (Math.cos(a) * r).toFixed(1), dy = (Math.sin(a) * r).toFixed(1)
    brazos.push(`M${(x - dx).toFixed(1)} ${(y - dy).toFixed(1)}L${(x + +dx).toFixed(1)} ${(y + +dy).toFixed(1)}`)
  }
  return `<path d="${brazos.join('')}" stroke="#9cc3d8" stroke-width="1.4" stroke-linecap="round" opacity="${opacidad}"/>`
}

function mosaico({ semilla, cantidad, rMin, rMax, estrellas }) {
  const r = azar(semilla)
  const copos = []
  for (let i = 0; i < cantidad; i++) {
    const radio = rMin + r() * (rMax - rMin)
    const margen = radio * 2 + 2
    const x = margen + r() * (TAM - margen * 2)
    const y = margen + r() * (TAM - margen * 2)
    const opacidad = (0.45 + r() * 0.4).toFixed(2)
    copos.push(i < estrellas
      ? estrella(x, y, radio * 1.8, opacidad)
      : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radio.toFixed(1)}" fill="#a9cfe2" opacity="${opacidad}"/>`)
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${TAM}" height="${TAM}" viewBox="0 0 ${TAM} ${TAM}">${copos.join('')}</svg>\n`
}

writeFileSync(join(DESTINO, 'nieve-cerca.svg'), mosaico({ semilla: 2512, cantidad: 9, rMin: 2.4, rMax: 3.8, estrellas: 3 }))
writeFileSync(join(DESTINO, 'nieve-lejos.svg'), mosaico({ semilla: 1225, cantidad: 16, rMin: 1.2, rMax: 2.2, estrellas: 0 }))
// Destello amarillo (estrella de 4 puntas con halo): aparece de vez en cuando entre la nieve (.tema-destello)
const DESTELLO = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="-20 -20 40 40">' +
  '<defs><radialGradient id="h"><stop offset="0" stop-color="#ffe680" stop-opacity=".9"/><stop offset=".35" stop-color="#ffc21a" stop-opacity=".4"/><stop offset="1" stop-color="#ffc21a" stop-opacity="0"/></radialGradient></defs>' +
  '<circle r="20" fill="url(#h)"/>' +
  '<path d="M0-17C1.2-4 4-1.2 17 0 4 1.2 1.2 4 0 17-1.2 4-4 1.2-17 0-4-1.2-1.2-4 0-17Z" fill="#ffd21f"/>' +
  '<path d="M0-8C.5-2 2-.5 8 0 2 .5.5 2 0 8-.5 2-2 .5-8 0-2-.5-.5-2 0-8Z" fill="#fffbe6"/></svg>\n'
writeFileSync(join(DESTINO, 'destello.svg'), DESTELLO)
console.log('nieve-cerca.svg, nieve-lejos.svg y destello.svg listos en assets/temas/')
