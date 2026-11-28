/**
 * Recibe los contactos del formulario "Cotizar por WhatsApp" del sitio y los agrega
 * a la pestaña "Contactos" de la hoja "BG – Contactos web".
 *
 * Protecciones (sin fricción para la persona: nada visible, sin captcha):
 *  - Clave compartida (Propiedades de la secuencia de comandos: CLAVE).
 *  - Campo trampa "website" (los bots lo llenan; se descarta en silencio).
 *  - Tiempo mínimo entre abrir el formulario y enviarlo (bots responden de inmediato).
 *  - Validación estricta de nombre, teléfono (9 dígitos, empieza en 9) e interés.
 *  - Límite de tamaño del cuerpo y largo máximo por campo.
 *  - Anti-duplicado por teléfono (10 min) y límite global de envíos (10 min).
 *  - Protección contra fórmulas en la hoja (celdas que empiezan con = + - @).
 *  - Bloqueo de escritura concurrente (LockService).
 *
 * Instalación:
 *  1. Extensiones > Apps Script. Pega este código.
 *  2. Configuración del proyecto > Propiedades de la secuencia de comandos:
 *     agrega CLAVE con el valor que está en el sitio.
 *  3. Implementar > Administrar implementaciones > editar > Nueva versión > Implementar.
 *     La URL /exec no cambia.
 */

var ID_HOJA = '1BJD_qniwQq88cuB3ivsNq4n-vD_mIYg5D4IMyIetIrY';
var NOMBRE_PESTANA = 'Contactos';

var MAX_CUERPO = 4000;          // caracteres máximos del envío
var MIN_SEGUNDOS = 3;           // tiempo mínimo entre abrir el formulario y enviarlo
var MAX_ANTIGUEDAD_HORAS = 24;  // un envío con más de 24 h de antigüedad se rechaza
var LIMITE_10_MIN = 15;         // envíos totales permitidos en 10 minutos
var INTERESES = ['Administración de mi condominio', 'Venta de mi propiedad', 'Otra consulta'];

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
  var respuesta = function (ok) {
    return ContentService.createTextOutput(JSON.stringify({ ok: ok }))
      .setMimeType(ContentService.MimeType.JSON);
  };
  try {
    var crudo = (e && e.postData && e.postData.contents) || '';
    if (!crudo || crudo.length > MAX_CUERPO) return respuesta(false);
    var d = JSON.parse(crudo);

    // 1) Campo trampa: los bots lo completan
    if (d.website) return respuesta(true);

    // 2) Clave compartida
    var clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
    if (!clave || String(d.clave || '') !== clave) return respuesta(false);

    // 3) Tiempo mínimo y antigüedad máxima del formulario
    var ts = Number(d.ts || 0);
    var edad = Date.now() - ts;
    if (!ts || edad < MIN_SEGUNDOS * 1000 || edad > MAX_ANTIGUEDAD_HORAS * 3600 * 1000) return respuesta(false);

    // 4) Validación de campos
    var nombre = limpiar(d.nombre, 60);
    var telefono = soloDigitos(d.telefono);
    if (telefono.length === 11 && telefono.indexOf('56') === 0) telefono = telefono.slice(2);
    var interes = String(d.interes || '');
    if (!/^[A-Za-zÁÉÍÓÚÑÜáéíóúñü .'-]{2,60}$/.test(nombre)) return respuesta(false);
    if (!/^9[0-9]{8}$/.test(telefono)) return respuesta(false);
    if (INTERESES.indexOf(interes) < 0) return respuesta(false);

    // 5) Anti-duplicado y límite global
    var cache = CacheService.getScriptCache();
    var claveTel = 'tel_' + telefono;
    if (cache.get(claveTel)) return respuesta(true); // duplicado reciente: no se vuelve a escribir
    var contador = Number(cache.get('contador') || 0);
    if (contador >= LIMITE_10_MIN) return respuesta(false);
    cache.put('contador', String(contador + 1), 600);
    cache.put(claveTel, '1', 600);

    // 6) Escritura en la hoja
    var datos = {
      origen: 'WhatsApp',
      nombre: nombre,
      telefono: telefono,
      interes: interes,
      mensaje: limpiar(d.mensaje, 400),
      pagina: limpiar(d.pagina, 300),
      fuente: limpiar(d.fuente, 100),
      medio: limpiar(d.medio, 60),
      campana: limpiar(d.campana, 100),
      pagina_entrada: limpiar(d.pagina_entrada, 200),
      gclid: limpiar(d.gclid, 200),
      estado: 'Nuevo'
    };
    escribirFila(datos);
    return respuesta(true);
  } catch (err) {
    return respuesta(false);
  }
}

function escribirFila(datos) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var hoja = SpreadsheetApp.openById(ID_HOJA).getSheetByName(NOMBRE_PESTANA);
    var encabezados = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
    var fila = encabezados.map(function (titulo) {
      if (titulo === 'Fecha') {
        return Utilities.formatDate(new Date(), 'America/Santiago', 'dd/MM/yyyy HH:mm:ss');
      }
      for (var campo in MAPA_CAMPOS) {
        if (MAPA_CAMPOS[campo] === titulo) return seguro(datos[campo]);
      }
      return '';
    });
    hoja.appendRow(fila);
  } finally {
    lock.releaseLock();
  }
}

// Quita caracteres de control, recorta y limita el largo.
function limpiar(texto, max) {
  var s = String(texto || '');
  var limpio = '';
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    limpio += (c < 32 || c === 127) ? ' ' : s.charAt(i);
  }
  return limpio.trim().slice(0, max);
}

// Deja solo dígitos.
function soloDigitos(texto) {
  var s = String(texto || '');
  var out = '';
  for (var i = 0; i < s.length; i++) {
    if (s.charAt(i) >= '0' && s.charAt(i) <= '9') out += s.charAt(i);
  }
  return out;
}

// Evita que Sheets interprete una celda como fórmula (=, +, -, @, tab, retorno).
function seguro(texto) {
  var t = String(texto || '');
  var c = t.charCodeAt(0);
  var peligroso = t.charAt(0) === '=' || t.charAt(0) === '+' || t.charAt(0) === '-' || t.charAt(0) === '@' || c === 9 || c === 13;
  return peligroso ? "'" + t : t;
}

// Prueba manual desde el editor. Escribe una fila de prueba: bórrala después.
function pruebaManual() {
  var simulado = { postData: { contents: JSON.stringify({
    clave: PropertiesService.getScriptProperties().getProperty('CLAVE'),
    ts: Date.now() - 10000, website: '', nombre: 'Prueba interna',
    telefono: '912345678', interes: 'Otra consulta', mensaje: 'Prueba interna, borrar',
    pagina: 'https://www.bgadministradora.cl/', fuente: 'directo', medio: 'directo',
    campana: '', pagina_entrada: '/', gclid: ''
  }) } };
  Logger.log(doPost(simulado).getContent());
}
