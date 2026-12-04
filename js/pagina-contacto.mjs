// ============================================================
// FORMULARIO DE CONTACTO — valida, protege contra spam (campo trampa
// y límite de envíos), abre WhatsApp de la tienda con el mensaje listo
// y manda una copia al correo de la tienda con Web3Forms (config.js,
// copiaCorreoClave). El correo de la tienda no aparece en el sitio.
// ============================================================
import { CONFIG } from './datos.mjs'
import { $, $$, anunciar, h, permitirEnvio, textoSeguro } from './utilidades.mjs'

const form = $('#form-contacto')

const REGLAS = [
  { id: 'contacto-nombre', validar: v => v.length >= 2, mensaje: 'Escribe tu nombre.' },
  { id: 'contacto-email', validar: v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v), mensaje: 'Escribe un correo válido, por ejemplo nombre@correo.cl.' },
  { id: 'contacto-telefono', validar: v => !v || (/^\+?[\d\s-]{8,16}$/.test(v) && v.replace(/\D/g, '').length >= 8), mensaje: 'El teléfono no es válido (puedes dejarlo vacío).' },
  { id: 'contacto-mensaje', validar: v => v.length >= 10, mensaje: 'Cuéntanos qué necesitas (al menos 10 caracteres).' }
]

function valor(id, max, multilinea = false) {
  return textoSeguro($(`#${id}`).value, max, { multilinea })
}

function limpiar() {
  $$('[aria-invalid="true"]', form).forEach(el => el.removeAttribute('aria-invalid'))
  $$('.campo__error', form).forEach(el => { el.hidden = true; el.textContent = '' })
  $('#contacto-errores').hidden = true
}

function mostrarErrores(errores) {
  for (const r of errores) {
    $(`#${r.id}`).setAttribute('aria-invalid', 'true')
    const msg = $(`#${r.id}-error`)
    msg.textContent = r.mensaje
    msg.hidden = false
  }
  const resumen = $('#contacto-errores')
  resumen.replaceChildren(
    h('p', { text: errores.length === 1 ? 'Revisa 1 campo:' : `Revisa ${errores.length} campos:` }),
    h('ul', {}, errores.map(r => h('li', {}, h('a', { href: `#${r.id}`, text: r.mensaje }))))
  )
  resumen.hidden = false
  anunciar(`No se pudo enviar. ${errores.map(r => r.mensaje).join(' ')}`, { urgente: true })
  $(`#${errores[0].id}`).focus()
}

form?.addEventListener('submit', e => {
  e.preventDefault()
  limpiar()
  if ($('#contacto-sitio-web').value) return // trampa para robots
  const datos = {
    asunto: valor('contacto-asunto', 40),
    nombre: valor('contacto-nombre', 80),
    email: valor('contacto-email', 120),
    telefono: valor('contacto-telefono', 20),
    mensaje: valor('contacto-mensaje', 1000, true)
  }
  const errores = REGLAS.filter(r => !r.validar(datos[r.id.replace('contacto-', '')]))
  if (errores.length) return mostrarErrores(errores)

  const permiso = permitirEnvio('akyra_envios_contacto', { maximo: 3, separacionMs: 15000 })
  if (!permiso.ok) {
    const resumen = $('#contacto-errores')
    resumen.replaceChildren(h('p', { text: permiso.motivo }))
    resumen.hidden = false
    anunciar(permiso.motivo, { urgente: true })
    return
  }
  const enlace = `https://wa.me/${CONFIG.whatsappTienda}?text=${encodeURIComponent(mensajeContacto(datos))}`
  $('#contacto-listo-enlace').href = enlace
  $('#contacto-listo').hidden = false
  $('#contacto-listo').focus()
  window.open(enlace, '_blank', 'noopener') // primero WhatsApp, dentro del clic (si no, el navegador lo bloquea)
  enviarCopiaCorreo(datos)
})

export function mensajeContacto(d) {
  return [
    `Hola, les escribo desde el formulario de contacto de la web (${d.asunto}):`,
    d.mensaje,
    '',
    `Nombre: ${d.nombre}`,
    `Correo: ${d.email}`,
    d.telefono ? `Teléfono: ${d.telefono}` : null
  ].filter(v => v !== null).join('\n')
}

// Copia al correo de la tienda. Si falla, el mensaje igual va por WhatsApp.
function enviarCopiaCorreo(d) {
  if (!CONFIG.copiaCorreoClave) return
  fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      access_key: CONFIG.copiaCorreoClave,
      subject: `[Sitio web] ${d.asunto} — ${d.nombre}`,
      from_name: 'Formulario web Maskotería Akyra',
      replyto: d.email,
      Asunto: d.asunto,
      Nombre: d.nombre,
      Correo: d.email,
      Teléfono: d.telefono || '(no indicado)',
      Mensaje: d.mensaje
    })
  }).catch(() => {})
}

$('#contacto-errores')?.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]')
  if (!a) return
  e.preventDefault()
  $(a.getAttribute('href'))?.focus()
})

// ============================================================
// RECOMENDAR UN PRODUCTO — el cliente cuenta qué producto quiere que la tienda traiga.
// Abre WhatsApp de la tienda con el mensaje listo (mismo resguardo contra spam que el formulario de contacto).
// ============================================================
const formRecomendar = $('#form-recomendar')
const REGLAS_RECOMENDAR = [
  { id: 'recomendar-producto', validar: v => v.length >= 3, mensaje: 'Escribe qué producto buscas.' },
  { id: 'recomendar-nombre', validar: v => v.length >= 2, mensaje: 'Escribe tu nombre.' },
  { id: 'recomendar-telefono', validar: v => !v || (/^\+?[\d\s-]{8,16}$/.test(v) && v.replace(/\D/g, '').length >= 8), mensaje: 'El teléfono no es válido (puedes dejarlo vacío).' }
]

export function mensajeRecomendacion(d) {
  return [
    'Hola, quiero recomendar un producto para que lo traigan a la tienda:',
    `Producto: ${d.producto}`,
    d.marca ? `Marca: ${d.marca}` : null,
    `Mascota: ${d.mascota}`,
    d.detalle ? `Detalle: ${d.detalle}` : null,
    `Nombre: ${d.nombre}`,
    d.telefono ? `Teléfono: ${d.telefono}` : null
  ].filter(Boolean).join('\n')
}

formRecomendar?.addEventListener('submit', e => {
  e.preventDefault()
  $$('[aria-invalid="true"]', formRecomendar).forEach(el => el.removeAttribute('aria-invalid'))
  $$('.campo__error', formRecomendar).forEach(el => { el.hidden = true; el.textContent = '' })
  const resumen = $('#recomendar-errores')
  resumen.hidden = true
  if ($('#recomendar-sitio-web').value) return // trampa para robots
  const datos = {
    producto: valor('recomendar-producto', 120),
    marca: valor('recomendar-marca', 60),
    mascota: valor('recomendar-mascota', 20),
    detalle: valor('recomendar-detalle', 400, true),
    nombre: valor('recomendar-nombre', 80),
    telefono: valor('recomendar-telefono', 20)
  }
  const errores = REGLAS_RECOMENDAR.filter(r => !r.validar(datos[r.id.replace('recomendar-', '')]))
  if (errores.length) {
    for (const r of errores) {
      $(`#${r.id}`).setAttribute('aria-invalid', 'true')
      const msg = $(`#${r.id}-error`)
      msg.textContent = r.mensaje
      msg.hidden = false
    }
    resumen.replaceChildren(
      h('p', { text: errores.length === 1 ? 'Revisa 1 campo:' : `Revisa ${errores.length} campos:` }),
      h('ul', {}, errores.map(r => h('li', {}, h('a', { href: `#${r.id}`, text: r.mensaje }))))
    )
    resumen.hidden = false
    anunciar(`No se pudo enviar. ${errores.map(r => r.mensaje).join(' ')}`, { urgente: true })
    $(`#${errores[0].id}`).focus()
    return
  }
  const permiso = permitirEnvio('akyra_envios_recomendar', { maximo: 3, separacionMs: 15000 })
  if (!permiso.ok) {
    resumen.replaceChildren(h('p', { text: permiso.motivo }))
    resumen.hidden = false
    anunciar(permiso.motivo, { urgente: true })
    return
  }
  const enlace = `https://wa.me/${CONFIG.whatsappTienda}?text=${encodeURIComponent(mensajeRecomendacion(datos))}`
  $('#recomendar-listo-enlace').href = enlace
  $('#recomendar-listo').hidden = false
  $('#recomendar-listo').focus()
  window.open(enlace, '_blank', 'noopener')
})

$('#recomendar-errores')?.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]')
  if (!a) return
  e.preventDefault()
  $(a.getAttribute('href'))?.focus()
})
