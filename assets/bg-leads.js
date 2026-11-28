/* BG Administradora — registro de contactos en Google Sheet (CRM)
 * 1) Clic en WhatsApp: ventana con nombre + teléfono (obligatorios) antes de abrir WhatsApp.
 * 2) Formularios del sitio: cada envío se copia también al Sheet.
 * Si ENDPOINT está vacío, este archivo no hace nada (el sitio funciona igual que antes).
 */
(function () {
  'use strict';
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbw3hf_orQjN8Nrap73itwnSsX5NGP0-KHv3Yx8KB3F8PG69WrKDPCA1RS3kvevf089Bwg/exec'; // URL de la app web de Apps Script (termina en /exec)
  if (!ENDPOINT) return;

  // Enlaces a #cotiza-pie: abren el mini formulario (nombre, WhatsApp, servicio) como ventana emergente.
  // Es el mismo formulario del pie (mismas protecciones y mismo registro en la hoja); solo cambia dónde se muestra.
  var cot = null, cotAnt = null;
  var cssCot = '.bgm-bg{position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px}'
    + '.bgm{background:#fff;border-radius:18px;max-width:400px;width:100%;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,.3);position:relative;color:#0f172a;max-height:92vh;overflow:auto}'
    + '.bgm h2{font-size:18px;font-weight:800;margin:0 0 4px}.bgm p.bgm-p{font-size:13px;color:#475569;margin:0 0 16px;line-height:1.45}'
    + '.bgm-x{position:absolute;top:10px;right:12px;background:none;border:0;font-size:22px;color:#94a3b8;cursor:pointer;line-height:1}'
    + '.bgm .bgm-box{margin:0!important;padding:0!important;border:0!important;box-shadow:none!important;background:transparent!important}'
    + '.bgm .bgm-box form{display:block!important}.bgm .bgm-box form>*{margin:0 0 12px!important}'
    + '.bgm .bgm-box form button[type=submit]{width:100%}';
  function cerrarCotiza() {
    if (!cot) return;
    var box = document.getElementById('cotiza-box'), btn = document.getElementById('cotiza-abrir');
    document.removeEventListener('keydown', escCot);
    if (box) {
      box.classList.remove('bgm-box'); box.classList.add('hidden');
      if (cotAnt && cotAnt.p) cotAnt.p.insertBefore(box, cotAnt.n);
    }
    if (btn) btn.setAttribute('aria-expanded', 'false');
    cot.remove(); cot = null;
  }
  function escCot(e) { if (e.key === 'Escape') cerrarCotiza(); }
  function abrirCotiza() {
    var pie = document.getElementById('cotiza-pie'), box = document.getElementById('cotiza-box'),
        btn = document.getElementById('cotiza-abrir'), form = document.getElementById('cotiza-form');
    if (!pie || !box || !btn || !form) return false;
    if (cot) return true;
    if (box.classList.contains('hidden')) btn.click(); // abre y marca la hora de apertura (tiempo mínimo anti-bots)
    if (!document.getElementById('bgm-css')) {
      var st = document.createElement('style'); st.id = 'bgm-css'; st.textContent = cssCot; document.head.appendChild(st);
      form.addEventListener('submit', function () { // si el envío fue válido, cierra la ventana
        setTimeout(function () {
          var err = document.getElementById('cotiza-error');
          if (cot && err && err.classList.contains('hidden')) cerrarCotiza();
        }, 60);
      });
    }
    cotAnt = { p: box.parentNode, n: box.nextSibling };
    cot = document.createElement('div');
    cot.className = 'bgm-bg';
    cot.innerHTML = '<div class="bgm" role="dialog" aria-modal="true" aria-labelledby="bgm-t">'
      + '<button type="button" class="bgm-x" aria-label="Cerrar">&times;</button>'
      + '<h2 id="bgm-t">Cotiza por WhatsApp</h2>'
      + '<p class="bgm-p">Déjanos tu nombre y WhatsApp. Bárbara te responde para conversar sobre tu caso.</p>'
      + '<div class="bgm-slot"></div></div>';
    cot.querySelector('.bgm-slot').appendChild(box);
    box.classList.add('bgm-box');
    document.body.appendChild(cot);
    cot.addEventListener('click', function (e) { if (e.target === cot) cerrarCotiza(); });
    cot.querySelector('.bgm-x').onclick = cerrarCotiza;
    document.addEventListener('keydown', escCot);
    setTimeout(function () { try { form.nombre.focus(); } catch (e) {} }, 60);
    return true;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="#cotiza-pie"]');
    if (!a || e.defaultPrevented) return;
    if (abrirCotiza()) e.preventDefault();
  });
  window.addEventListener('load', function () { if (location.hash === '#cotiza-pie') setTimeout(abrirCotiza, 300); });
  if (/^\/(admin|tarjeta)(\/|$)/.test(location.pathname)) return;

  var SS_ORIGEN = 'bgOrigen', SS_DATOS = 'bgDatosWA';
  var ss = {
    get: function (k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  // ---------- origen de la visita (primera página de la sesión) ----------
  (function () {
    if (ss.get(SS_ORIGEN)) return;
    var q = new URLSearchParams(location.search), ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    if (ref === location.hostname) ref = '';
    ss.set(SS_ORIGEN, {
      fuente: q.get('utm_source') || (q.get('gclid') ? 'google' : '') || ref || 'directo',
      medio: q.get('utm_medium') || (q.get('gclid') ? 'cpc' : (ref ? 'referral' : '')),
      campana: q.get('utm_campaign') || '',
      gclid: q.get('gclid') || '',
      entrada: location.pathname
    });
  })();

  // Teléfono chileno de 9 dígitos -> +569XXXXXXXX (mismo formato en la hoja y en el mensaje de WhatsApp).
  function normTel(v) {
    var t = String(v || '').trim(), d = t.replace(/\D/g, '');
    if (d.length === 11 && d.indexOf('56') === 0) d = d.slice(2);
    return (d.length === 9 && d.charAt(0) === '9') ? '+56' + d : t;
  }
  function enviar(datos) {
    var o = ss.get(SS_ORIGEN) || {};
    datos.pagina = location.href.split('#')[0];
    datos.fuente = o.fuente || ''; datos.medio = o.medio || ''; datos.campana = o.campana || '';
    datos.gclid = o.gclid || ''; datos.entrada = o.entrada || '';
    var body = JSON.stringify(datos);
    try { if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, body)) return; } catch (e) {}
    try { fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body }); } catch (e) {}
  }
  function track(n, p) { if (window.bgTrack) window.bgTrack(n, p); }
  function zona(el) {
    if (el.closest('header')) return 'header';
    if (el.closest('footer')) return 'footer';
    var s = el.closest('section[id]');
    return s ? s.id : 'otro';
  }
  function propiedadActual() {
    var f = document.querySelector('form[data-propiedad]');
    if (f && f.dataset.propiedad && f.dataset.propiedad.indexOf('Consulta general') !== 0) return f.dataset.propiedad;
    return '';
  }
  function txtSelect(el) {
    var o = el.options && el.options[el.selectedIndex];
    return o ? o.text.split(' (')[0].trim() : el.value;
  }

  // ---------- 1. formularios ----------
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || f.tagName !== 'FORM' || f.closest('.bgw') || f.id === 'cotiza-form') return;
    if (f._honey && f._honey.value) return;
    var d = {
      origen: f.id === 'venta-form' ? 'Formulario vender' : (f.dataset.propiedad ? 'Formulario propiedad' : 'Formulario contacto'),
      interes: f.dataset.propiedad || ''
    };
    ['nombre', 'telefono', 'email', 'comuna', 'mensaje', 'unidades'].forEach(function (k) {
      if (f.elements[k]) d[k] = f.elements[k].value;
    });
    if (d.telefono) d.telefono = normTel(d.telefono);
    if (!d.mensaje) d.mensaje = 'Solicitud de contacto desde el formulario web (sin mensaje).';
    if (f.elements.tipo) d.tipo = txtSelect(f.elements.tipo);
    if (f.elements.situacion) d.situacion = txtSelect(f.elements.situacion);
    if (f.elements.destino) d.interes = txtSelect(f.elements.destino);
    enviar(d);
  }, true);

  // ---------- 2. ventana antes de WhatsApp ----------
  var css = '.bgw-bg{position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px}'
    + '.bgw{background:#fff;border-radius:18px;max-width:380px;width:100%;padding:24px;box-shadow:0 20px 50px rgba(0,0,0,.3);font-family:inherit;position:relative;color:#0f172a}'
    + '.bgw h2{font-size:18px;font-weight:800;margin:0 0 4px}.bgw p{font-size:13px;color:#475569;margin:0 0 16px;line-height:1.45}'
    + '.bgw label{display:block;font-size:12px;font-weight:700;color:#334155;margin:0 0 4px}'
    + '.bgw input{width:100%;box-sizing:border-box;padding:10px 14px;border:1px solid #cbd5e1;border-radius:12px;font-size:14px;margin:0 0 12px;color:#0f172a;background:#fff}'
    + '.bgw input:focus{outline:2px solid #C81D25;border-color:transparent}'
    + '.bgw .bgw-ok{width:100%;border:0;border-radius:12px;background:#059669;color:#fff;font-weight:800;font-size:14px;padding:12px;cursor:pointer;display:flex;gap:8px;align-items:center;justify-content:center}'
    + '.bgw .bgw-ok:hover{background:#047857}'
    + '.bgw .bgw-x{position:absolute;top:10px;right:12px;background:none;border:0;font-size:22px;color:#94a3b8;cursor:pointer;line-height:1}'
    + '.bgw small{display:block;font-size:11px;color:#94a3b8;margin:-4px 0 14px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // Texto único: es el mismo que recibe Bárbara en WhatsApp y el que queda en la hoja (columna Mensaje).
  function textoCon(href, nombre, tel, mail) {
    var t = '';
    try { t = new URL(href, location.href).searchParams.get('text') || ''; } catch (e) {}
    var cap = function (x) { return x.charAt(0).toUpperCase() + x.slice(1); };
    if (/^Hola Bárbara,?/i.test(t)) t = 'Hola Bárbara, soy ' + nombre + '. ' + cap(t.replace(/^Hola Bárbara,?\s*/i, ''));
    else if (t) t = 'Soy ' + nombre + '. ' + t;
    else t = 'Hola Bárbara, soy ' + nombre + '.';
    t = t.trim();
    if (!/[.?!]$/.test(t)) t += '.';
    var datos = [];
    if (tel) datos.push('teléfono ' + tel);
    if (mail) datos.push('correo ' + mail);
    if (datos.length) t += ' Mis datos: ' + datos.join(', ') + '.';
    return t;
  }
  function conNombre(href, texto) {
    try {
      var u = new URL(href, location.href);
      u.searchParams.delete('text');
      var resto = u.searchParams.toString();
      return u.origin + u.pathname + '?' + (resto ? resto + '&' : '') + 'text=' + encodeURIComponent(texto);
    } catch (e) { return href; }
  }
  function abrir(a, href) {
    if (a.target === '_blank' || /wa\.me|whatsapp\.com/.test(href)) {
      var w = window.open(href, '_blank');
      if (w) { try { w.opener = null; } catch (e) {} } else { location.href = href; }
    } else { location.href = href; }
  }

  function modal(a) {
    var href = a.href, base = { link_location: zona(a), page_section: location.pathname };
    var bg = document.createElement('div');
    bg.className = 'bgw-bg';
    bg.innerHTML = '<div class="bgw" role="dialog" aria-modal="true" aria-labelledby="bgw-t">'
      + '<button type="button" class="bgw-x" aria-label="Cerrar">&times;</button>'
      + '<h2 id="bgw-t">Antes de abrir WhatsApp</h2>'
      + '<p>Déjanos tu nombre, teléfono y correo para responderte más rápido.</p>'
      + '<form novalidate>'
      + '<label for="bgw-n">Nombre</label><input id="bgw-n" name="nombre" autocomplete="name" required placeholder="Ej: Juan Pérez">'
      + '<label for="bgw-t2">Teléfono</label><input id="bgw-t2" name="telefono" type="tel" autocomplete="tel" required placeholder="+56 9 1234 5678">'
      + '<label for="bgw-e">Correo electrónico</label><input id="bgw-e" name="email" type="email" autocomplete="email" required placeholder="ejemplo@correo.cl">'
      + '<small>Usaremos tus datos solo para responder tu consulta.</small>'
      + '<button type="submit" class="bgw-ok"><i class="fa-brands fa-whatsapp"></i> Continuar a WhatsApp</button>'
      + '</form>'
      + '</div>';
    document.body.appendChild(bg);
    var form = bg.querySelector('form'), n = form.nombre, t = form.telefono, m = form.email;
    setTimeout(function () { n.focus(); }, 50);
    function cerrar() { document.removeEventListener('keydown', esc); bg.remove(); }
    function esc(e) { if (e.key === 'Escape') { cerrar(); track('whatsapp_form_close', base); } }
    document.addEventListener('keydown', esc);
    bg.addEventListener('click', function (e) { if (e.target === bg) { cerrar(); track('whatsapp_form_close', base); } });
    bg.querySelector('.bgw-x').onclick = function () { cerrar(); track('whatsapp_form_close', base); };
    form.onsubmit = function (e) {
      e.preventDefault();
      var nom = n.value.trim(), tel = t.value.trim(), digitos = tel.replace(/\D/g, ''), mail = m.value.trim(), mailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail);
      n.style.borderColor = nom.length < 2 ? '#C81D25' : '';
      t.style.borderColor = digitos.length < 8 ? '#C81D25' : '';
      m.style.borderColor = mailOk ? '' : '#C81D25';
      if (nom.length < 2) return n.focus();
      if (digitos.length < 8) return t.focus();
      if (!mailOk) return m.focus();
      tel = normTel(tel);
      ss.set(SS_DATOS, { nombre: nom, telefono: tel, email: mail });
      var texto = textoCon(href, nom, tel, mail);
      enviar({ origen: 'WhatsApp', nombre: nom, telefono: tel, email: mail, interes: propiedadActual(), mensaje: texto });
      base.con_datos = 'si'; track('contact_whatsapp', base);
      cerrar(); abrir(a, conNombre(href, texto));
    };
    track('whatsapp_form_view', { link_location: base.link_location, page_section: base.page_section });
  }

  // Se registra en window (fase de captura) para actuar antes que la medición del sitio:
  // contact_whatsapp se envía recién cuando la persona realmente sigue a WhatsApp.
  window.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (href.indexOf('wa.me') === -1 && href.indexOf('api.whatsapp.com') === -1) return;
    e.preventDefault(); e.stopPropagation();
    var previo = ss.get(SS_DATOS);
    if (previo && previo.nombre && previo.email) { // ya dejó sus datos en esta visita: directo
      var p = { link_location: zona(a), page_section: location.pathname, con_datos: 'previo' };
      var texto2 = textoCon(a.href, previo.nombre, previo.telefono, previo.email);
      enviar({ origen: 'WhatsApp', nombre: previo.nombre, telefono: previo.telefono, email: previo.email, interes: propiedadActual(), mensaje: texto2 });
      track('contact_whatsapp', p);
      abrir(a, conNombre(a.href, texto2));
      return;
    }
    modal(a);
  }, true);
})();
