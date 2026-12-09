// ============================================================
// APP — lo común a todas las páginas: menú, buscador, aviso de
// privacidad, carrito, botones de compra, carruseles (portada y cinta),
// mapas de las sucursales y enlaces de WhatsApp.
// ============================================================
import { iniciarCarrito, mostrarAviso } from './carrito-ui.mjs'
import { activarCompra, cuandoSeAgregue } from './componentes.mjs'
import { CONFIG } from './datos.mjs'
import { crearDialogo } from './dialogo.mjs'
import { iniciarInstagram } from './instagram.mjs'
import { iniciarSucursales } from './sucursales.mjs'
import { aplicarTemas } from './temas.mjs'
import { $, $$, almacen, h, reducirMovimiento } from './utilidades.mjs'

const MENSAJE_WHATSAPP = 'Hola, quería consultar por sus productos para mascotas 🐾'

export function enlaceConsulta(texto = MENSAJE_WHATSAPP) {
  return `https://wa.me/${CONFIG.whatsappTienda}?text=${encodeURIComponent(texto)}`
}

// ---------- Menú en celular ----------
function iniciarMenu() {
  const boton = $('#menu-boton')
  const menu = $('#menu-principal')
  if (!boton || !menu) return
  const cerrar = (devolverFoco = false) => {
    boton.setAttribute('aria-expanded', 'false')
    menu.classList.remove('abierto')
    if (devolverFoco) boton.focus()
  }
  boton.addEventListener('click', () => {
    const abrir = boton.getAttribute('aria-expanded') !== 'true'
    boton.setAttribute('aria-expanded', String(abrir))
    menu.classList.toggle('abierto', abrir)
  })
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(true) })
  boton.addEventListener('keydown', e => { if (e.key === 'Escape') cerrar() })
  menu.addEventListener('click', e => { if (e.target.closest('a')) cerrar() })
  window.matchMedia('(min-width: 1101px)').addEventListener('change', () => cerrar())
}

// ---------- Aviso de privacidad (primera visita) ----------
function iniciarPrivacidad() {
  const panel = $('#aviso-privacidad')
  if (!panel) return
  const CLAVE = 'akyra_privacidad_aceptada'
  if (almacen.leer(CLAVE, false) || almacen.leer(CLAVE, false, true)) return
  const dialogo = crearDialogo(panel, {
    fondo: $('#aviso-privacidad-fondo'),
    alCerrar: () => almacen.guardar(CLAVE, true, true) // cerrado con Esc: no se repite en esta visita
  })
  $('#aviso-privacidad-aceptar').addEventListener('click', () => {
    almacen.guardar(CLAVE, true)
    dialogo.cerrar({ devolverFoco: false })
    $('#contenido')?.focus({ preventScroll: true })
  })
  dialogo.abrir(null, { enfocar: $('#aviso-privacidad-aceptar') })
}

// ---------- Carrusel del inicio ----------
// Las diapositivas con data-portada solo se muestran cuando su tema de temporada las activa
// (fechas en js/temas-config.mjs)
function iniciarHero(portada) {
  const hero = $('[data-carrusel]')
  if (!hero) return
  const diapositivas = $$('.hero__diapositiva', hero).filter(d => {
    const vigente = !d.dataset.portada || d.dataset.portada === portada
    if (!vigente) d.remove()
    return vigente
  })
  const puntos = $('#hero-puntos')
  if (diapositivas.length < 2) return
  let actual = 0
  // Avanza sola cada 7 s. Se detiene: con "reducir movimiento", mientras el mouse o el foco están en la
  // portada, y para siempre cuando la persona elige una portada con los puntos (así puede leerla tranquila).
  let detenido = reducirMovimiento()
  let temporizador = null
  const botones = diapositivas.map((d, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'hero__punto'
    b.setAttribute('aria-label', `Portada ${i + 1} de ${diapositivas.length}: ${d.getAttribute('aria-label') || ''}`.trim())
    b.addEventListener('click', () => { detenido = true; clearInterval(temporizador); actual = i; mostrar(i) })
    return b
  })
  puntos.replaceChildren(...botones)
  puntos.hidden = false
  const mostrar = i => {
    diapositivas.forEach((d, j) => {
      d.hidden = j !== i
      d.classList.toggle('activa', j === i)
    })
    botones.forEach((b, j) => { if (j === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current') })
  }
  const programar = () => {
    clearInterval(temporizador)
    if (!detenido) temporizador = setInterval(() => { actual = (actual + 1) % diapositivas.length; mostrar(actual) }, 7000)
  }
  hero.addEventListener('mouseenter', () => clearInterval(temporizador))
  hero.addEventListener('mouseleave', programar)
  hero.addEventListener('focusin', () => clearInterval(temporizador))
  hero.addEventListener('focusout', e => { if (!hero.contains(e.relatedTarget)) programar() })
  mostrar(0)
  programar()
}

// ---------- Cintas en movimiento (marcas) ----------
function iniciarCintas() {
  for (const cinta of $$('[data-cinta]')) {
    const pista = $('.cinta__pista', cinta)
    // Se duplica el contenido para que el giro continuo no tenga corte;
    // la copia queda oculta para lectores de pantalla y teclado.
    const copia = pista.cloneNode(true)
    copia.setAttribute('aria-hidden', 'true')
    copia.classList.add('cinta__pista--copia')
    $$('a, button', copia).forEach(el => el.setAttribute('tabindex', '-1'))
    pista.after(copia)
    const boton = $('.cinta__pausa', cinta)
    if (!boton) continue
    const nombre = boton.dataset.nombre || 'animación'
    const pintar = pausada => {
      cinta.classList.toggle('cinta--pausada', pausada)
      boton.setAttribute('aria-pressed', String(pausada))
      boton.setAttribute('aria-label', `${pausada ? 'Reanudar' : 'Pausar'} ${nombre}`)
      boton.querySelector('use').setAttribute('href', `assets/iconos.svg#${pausada ? 'play' : 'pause'}`)
    }
    pintar(reducirMovimiento())
    boton.addEventListener('click', () => pintar(!cinta.classList.contains('cinta--pausada')))
  }
}

// ---------- Flechas de las filas deslizables (destacados, reseñas) ----------
// <button data-desplazar="-1|1" aria-controls="id-de-la-lista">
function iniciarFlechas() {
  for (const boton of $$('[data-desplazar]')) {
    boton.addEventListener('click', () => {
      const lista = document.getElementById(boton.getAttribute('aria-controls'))
      if (!lista) return
      const item = lista.querySelector('.carrusel__item')
      const paso = item ? item.getBoundingClientRect().width + 16 : 280
      lista.scrollBy({ left: Number(boton.dataset.desplazar) * paso, behavior: reducirMovimiento() ? 'auto' : 'smooth' })
    })
  }
}

function iniciarEnlacesWhatsapp() {
  for (const a of $$('[data-whatsapp]')) {
    a.href = enlaceConsulta(a.dataset.whatsapp || MENSAJE_WHATSAPP)
  }
}

// ---------- Buscador de la cabecera ----------
function iniciarBuscador() {
  const form = $('#buscador')
  if (!form) return
  form.addEventListener('submit', e => {
    const campo = $('#buscador-campo')
    campo.value = campo.value.trim().slice(0, 80)
    if (!campo.value) { e.preventDefault(); campo.focus() }
  })
}

export function iniciarApp() {
  document.documentElement.classList.add('js')
  iniciarMenu()
  iniciarBuscador()
  iniciarEnlacesWhatsapp()
  iniciarCarrito()
  activarCompra()
  cuandoSeAgregue(mostrarAviso)
  const { portada } = aplicarTemas()
  iniciarHero(portada)
  iniciarCintas()
  iniciarFlechas()
  iniciarSucursales()
  iniciarInstagram()
  iniciarPrivacidad()
  const anio = $('#anio-actual')
  if (anio) anio.textContent = String(new Date().getFullYear())
}

iniciarApp()
