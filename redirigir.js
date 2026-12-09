// El sitio se mudó a https://maskoteriaakyra.cl: lleva cada dirección antigua a la misma página en el dominio nuevo.
(function () {
  var ruta = location.pathname.replace(/^\/akyra-petshop-web/, '') || '/'
  location.replace('https://maskoteriaakyra.cl' + ruta + location.search + location.hash)
})()
