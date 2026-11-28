/**
 * Recibe los contactos del formulario "Cotizar por WhatsApp" del sitio y los agrega
 * a la pestaña "Contactos" de la hoja "BG – Contactos web".
 *
 * Instalación (una vez, desde la cuenta dueña de la hoja):
 *  1. En la hoja: Extensiones > Apps Script. Pega este código y guarda.
 *  2. Implementar > Nueva implementación > Tipo: Aplicación web.
 *     Ejecutar como: Yo. Quién tiene acceso: Cualquier usuario.
 *  3. Copia la URL que termina en /exec y pégala en ENDPOINT del bloque
 *     "cotiza-flotante" del sitio (scripts/build o las páginas con id="cotiza-pie").
 *
 * Las columnas se leen por nombre desde la fila 1; si cambias un encabezado,
 * ajusta el mapa MAPA_CAMPOS.
 */

var ID_HOJA = '1BJD_qniwQq88cuB3ivsNq4n-vD_mIYg5D4IMyIetIrY';
var NOMBRE_PESTANA = 'Contactos';

// Campo que llega desde el sitio  ->  encabezado de la columna en la hoja
var MAPA_CAMPOS = {
  origen: 'Origen',
  nombre: 'Nombre',
  telefono: 'Teléfono',
  interes: 'Interés (propiedad o área)',
  mensaje: 'Mensaje',
  pagina: 'Página',
  fuente: 'Fuente',
  medio: 'Medio',
  campana: 'Campaña',
  pagina_entrada: 'Página de entrada',
  gclid: 'gclid',
  estado: 'Estado'
};

function doPost(e) {
  try {
    var datos = JSON.parse(e.postData.contents);
    var hoja = SpreadsheetApp.openById(ID_HOJA).getSheetByName(NOMBRE_PESTANA);
    var encabezados = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];

    var fila = encabezados.map(function (titulo) {
      if (titulo === 'Fecha') {
        return Utilities.formatDate(new Date(), 'America/Santiago', 'dd/MM/yyyy HH:mm:ss');
      }
      for (var campo in MAPA_CAMPOS) {
        if (MAPA_CAMPOS[campo] === titulo) {
          return datos[campo] !== undefined ? datos[campo] : '';
        }
      }
      return '';
    });

    hoja.appendRow(fila);
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// Prueba manual desde el editor: ejecuta esta función una vez para validar la hoja.
function pruebaManual() {
  var simulado = { postData: { contents: JSON.stringify({
    origen: 'WhatsApp', nombre: 'Prueba', telefono: '912345678', interes: 'Otra consulta',
    mensaje: 'Prueba de integración', pagina: 'https://www.bgadministradora.cl/', fuente: 'directo',
    medio: 'directo', campana: '', pagina_entrada: '/', gclid: '', estado: 'Nuevo'
  }) } };
  Logger.log(doPost(simulado).getContent());
}
