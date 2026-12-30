/* MOTOR. Mueve la película y la música.
   No hace falta tocarlo. Los textos, dibujos y músicas se cambian en admin.html */

/* ============ SONIDO. Lo usan la película y el administrador ============ */
var SONIDO = (function () {
'use strict';
var SILENCIO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
var ctx = null, libres = [], encendido = true, vivas = [], locales = {};
function hueco() {
  var h = { a: new Audio(), g: null, v: 0 };
  h.a.preload = 'auto';
  if (ctx) try { h.g = ctx.createGain(); h.g.gain.value = 0; ctx.createMediaElementSource(h.a).connect(h.g); h.g.connect(ctx.destination); } catch (e) { h.g = null; }
  return h;
}
/* se llama con el primer toque, porque los navegadores no dejan sonar nada antes */
function abre() {
  if (libres.abierto) { if (ctx && ctx.state === 'suspended') ctx.resume(); return; }
  libres.abierto = true;
  if (location.protocol !== 'file:') try { ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; }
  for (var i = 0; i < 6; i++) { var h = hueco(); h.a.src = SILENCIO; var r = h.a.play(); if (r) r.catch(function () {}); libres.push(h); }
}
function coge() { return libres.shift() || hueco(); }
function suelta(h) { h.a.onerror = h.a.onended = h.a.onloadedmetadata = null; try { h.a.pause(); } catch (e) {} pon(h, 0); if (libres.length < 8) libres.push(h); }
function pon(h, v) { h.v = v; var r = encendido ? v : 0; if (h.g) { h.g.gain.value = r; h.a.volume = 1; } else h.a.volume = Math.max(0, Math.min(1, r)); }
function ruta(carpeta, archivo) { return locales[archivo] || carpeta + '/' + encodeURIComponent(archivo); }

/* Una pista con sus puntos.
   empieza      segundo en el que arranca la primera vez
   bucleDesde   segundo al que vuelve
   bucleHasta   segundo en el que da la vuelta (0 = al final)
   cruce        segundos en los que se mezcla el final con el principio */
function Pista(carpeta, def, alFallar) {
  var d = Object.assign({ volumen: 100, empieza: 0, bucleDesde: 0, bucleHasta: 0, cruce: 0, entrada: 0, salida: 0, repite: true }, def);
  var yo = this, uno = null, viejo = null, sig = null, nivel = 0, meta = 0, rampa = null, t0 = 0, reloj = 0, viva = true, turno = null;
  function arranca(desde, quieta) {
    var h = coge(); h.x = 1; h.desde = desde;
    h.a.onerror = function () { if (alFallar) alFallar(); };
    h.a.src = ruta(carpeta, d.archivo); h.a.loop = false;
    var salta = function () { if (desde > 0) try { h.a.currentTime = desde; } catch (e) {} };
    if (h.a.readyState > 0) salta(); else h.a.onloadedmetadata = salta;
    if (!quieta) echa(h);
    return h;
  }
  function echa(h) { var r = h.a.play(); if (r) r.catch(function () {}); return h; }
  /* la vuelta se carga unos segundos antes para que no haya hueco */
  function vuelta() { var h = sig; sig = null; if (h && h.desde === (+d.bucleDesde || 0)) return echa(h); if (h) suelta(h); return arranca(+d.bucleDesde || 0); }
  function fin(h) { var l = h.a.duration || 0; return d.bucleHasta > 0 && (!l || d.bucleHasta < l) ? d.bucleHasta : l; }
  function aplica() { var v = nivel * d.volumen / 100; if (uno) pon(uno, v * uno.x); if (viejo) pon(viejo, v * viejo.x); }
  function paso() {
    var ya = performance.now();
    if (rampa) { var k = Math.min(1, (ya - rampa.t) / rampa.ms); nivel = rampa.de + (rampa.a - rampa.de) * k; if (k === 1) { var f = rampa.luego; rampa = null; if (f) { f(); return; } } }
    if (uno && !uno.a.paused && uno.a.duration) {
      var hasta = fin(uno), t = uno.a.currentTime;
      if (d.repite) {
        var c = Math.max(0, Math.min(+d.cruce || 0, (hasta - d.bucleDesde) / 2)), antes = Math.max(c, .05);
        if (!viejo && !sig && t >= hasta - antes - 5) sig = arranca(+d.bucleDesde || 0, true);
        if (!viejo && hasta - d.bucleDesde > .3 && t >= hasta - antes) {
          viejo = uno; uno = vuelta(); uno.x = c ? 0 : 1; turno = { t: ya, ms: antes * 1000 };
        }
      } else if (d.salida > 0 && t >= hasta - d.salida && !rampa && meta > 0) yo.para(Math.max(50, (hasta - t) * 1000));
      else if (d.repite === false && t >= hasta) return yo.para(30);
    }
    if (viejo && turno) {
      var q = Math.min(1, (ya - turno.t) / turno.ms);
      if (d.cruce > 0) { uno.x = Math.sin(q * Math.PI / 2); viejo.x = Math.cos(q * Math.PI / 2); }
      if (q === 1) { suelta(viejo); viejo = null; turno = null; uno.x = 1; }
    }
    /* por si la canción se acaba antes de dar la vuelta */
    if (uno && uno.a.ended && d.repite && !viejo) { suelta(uno); uno = vuelta(); }
    aplica();
  }
  yo.def = d;
  yo.toca = function (v, desde) {
    meta = v; uno = arranca(desde === undefined ? +d.empieza || 0 : desde);
    var e = desde === undefined ? (+d.entrada || 0) * 1000 : 0;
    if (e) { nivel = 0; rampa = { de: 0, a: v, t: performance.now(), ms: e }; } else nivel = v;
    reloj = setInterval(paso, 30); vivas.push(yo); aplica(); return yo;
  };
  yo.volumen = function (v, ms) { meta = v; if (!ms) { rampa = null; nivel = v; return aplica(); } rampa = { de: nivel, a: v, t: performance.now(), ms: ms }; };
  yo.para = function (ms) {
    if (!viva) return; meta = 0;
    var acaba = function () { viva = false; clearInterval(reloj); if (uno) suelta(uno); if (viejo) suelta(viejo); if (sig) suelta(sig); uno = viejo = sig = null; vivas = vivas.filter(function (p) { return p !== yo; }); if (yo.alParar) yo.alParar(); };
    if (ms === undefined) ms = (+d.salida || 0) * 1000;
    if (!ms) return acaba();
    rampa = { de: nivel, a: 0, t: performance.now(), ms: ms, luego: acaba };
  };
  yo.tiempo = function () { return uno ? uno.a.currentTime : 0; };
  yo.dura = function () { return uno ? uno.a.duration || 0 : 0; };
  yo.va = function () { return viva; };
  yo.aplica = aplica;
  yo.cambia = function (nuevo) { Object.assign(d, nuevo); aplica(); };
}
return { Pista: Pista, abre: abre, ruta: ruta, locales: locales, enciende: function (s) { encendido = s; vivas.forEach(function (p) { p.aplica(); }); } };
})();

/* ============ LA PELÍCULA ============ */
if (!window.SOLO_SONIDO) (function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var PREVIA = /[?&]previa/.test(location.search), BORRADOR = /[?&]borrador/.test(location.search);
var espera = function (ms, f) { return setTimeout(f, ms); };
function guarda(k, v) { try { localStorage.setItem('alguna-' + k, v); } catch (e) {} }
function lee(k) { try { return localStorage.getItem('alguna-' + k); } catch (e) { return null; } }

var H = { titulo: TITULO, portada: PORTADA, personajes: PERSONAJES, fondos: FONDOS, musica: MUSICA, sonidos: SONIDOS, objetos: OBJETOS, escenas: ESCENAS };
if (BORRADOR) { try { H = JSON.parse(lee('borrador')).datos || H; } catch (e) {} }
var D = [];
function ordena() { D = []; H.escenas.forEach(function (e, n) { e.diapositivas.forEach(function (d, k) { D.push(Object.assign({ esc: n, primera: k === 0 }, d)); }); }); }
ordena();

var actual = -1, jugando = false, auto = false, sonido = true, completo = true, relojTexto = 0, relojAuto = 0, ultimoPaso = 0;

/* ---------- Imágenes ---------- */
var memoria = {};
function imagen(ruta) {
  return memoria[ruta] || (memoria[ruta] = new Promise(function (ok) {
    var i = new Image(), u = ruta.split('/').map(encodeURIComponent).join('/');
    i.onload = function () { ok(u); }; i.onerror = function () { ok(null); }; i.src = u;
  }));
}
function fichaFondo(n) { var f = H.fondos[n]; return typeof f === 'string' ? { archivo: f } : f || { archivo: n + '.jpg' }; }
/* si falta una cara prueba con la normal y luego con cualquier otra de ese personaje */
function retrato(nombre) {
  var q = nombre.split('-')[0], caras = (H.personajes[q] && H.personajes[q].caras) || [], lista = [nombre, q + '-normal'].concat(caras.map(function (c) { return q + '-' + c; })), visto = {};
  lista = lista.filter(function (x) { return visto[x] ? false : visto[x] = true; });
  return (function prueba(k) { return k >= lista.length ? Promise.resolve(null) : imagen('personajes/' + lista[k] + '.png').then(function (u) { return u || prueba(k + 1); }); })(0);
}
var nombreDe = function (q) { return (H.personajes[q] && H.personajes[q].nombre) || q; };
function nodo(clase, texto, tipo) { var c = document.createElement(tipo || 'div'); c.className = clase; if (texto) c.textContent = texto; return c; }
/* hueco con mensaje para lo que todavía no está dibujado */
function huecoPersonaje(nombre) {
  var c = nodo('hueco'), q = nombre.split('-')[0];
  c.innerHTML = '<svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path d="M8 398V318c0-62 48-92 104-98 0 0 6-10 6-26-26-18-40-48-40-84 0-52 30-88 72-88s72 36 72 88c0 36-14 66-40 84 0 16 6 26 6 26 56 6 104 36 104 98v80"/></svg>';
  var t = nodo('hueco-t'); t.append(nodo('', 'Insertar personaje', 'small'), nodo('', nombreDe(q), 'b'), nodo('', nombre.split('-').slice(1).join(' '), 'i')); c.appendChild(t); return c;
}
function huecoCosa(que, nombre) { var c = nodo('hueco-o'); c.append(nodo('', 'Insertar ' + que, 'small'), nodo('', nombre, 'b')); return c; }

/* ---------- Estado. Suma los cambios desde el principio, así «Atrás» siempre acierta ---------- */
function estado(hasta) {
  var e = { fondo: 'negro', personajes: [], objetos: [], musica: 'no', volumen: 100, ambiente: '' };
  for (var i = 0; i <= hasta; i++) {
    var d = D[i];
    if (d.fondo) { e.fondo = d.fondo; e.personajes = []; e.objetos = []; e.ambiente = ''; }
    if (d.personajes) e.personajes = d.personajes;
    if (d.objetos) e.objetos = d.objetos;
    if (d.musica) { if (d.musica !== e.musica) e.volumen = 100; e.musica = d.musica; }
    if (d.volumen !== undefined) e.volumen = d.volumen;
    if (d.ambiente) e.ambiente = d.ambiente;
  }
  return e;
}

/* ---------- Fondo ---------- */
var fondoAhora = null, delanteAhora = '';
function clases(p) { return (p.indexOf('gris') > 0 ? ' gris' : '') + (p.indexOf('borroso') > 0 ? ' borroso' : ''); }
function ponFondo(def, corte) {
  if (def === fondoAhora) return;
  var p = def.split(' '), antes = fondoAhora && fondoAhora.split(' ')[0], caja = $('fondos'), ficha = p[0] === 'negro' ? {} : fichaFondo(p[0]);
  var dl = p.indexOf('borroso') > 0 ? '' : ficha.delante || '';
  if (dl !== delanteAhora) { delanteAhora = dl; var z = $('delante'); z.className = ''; if (dl) imagen('fondos/' + dl).then(function (u) { if (u && delanteAhora === dl) { z.style.backgroundImage = 'url("' + u + '")'; z.className = 'on'; } }); }
  fondoAhora = def;
  if (p[0] === antes && caja.lastChild) { caja.lastChild.className = 'fondo on' + clases(p); return; }
  var f = nodo('fondo' + clases(p));
  if (corte) f.style.transition = 'none';
  caja.appendChild(f);
  var entra = function () {
    void f.offsetWidth; f.classList.add('on');
    espera(corte ? 0 : 900, function () { while (caja.firstChild && caja.firstChild !== f && f.parentNode) caja.removeChild(caja.firstChild); });
  };
  if (p[0] === 'negro') return entra();
  imagen('fondos/' + ficha.archivo).then(function (u) { if (u) f.style.backgroundImage = 'url("' + u + '")'; else f.appendChild(huecoCosa('fondo', ficha.archivo)); entra(); });
}

/* ---------- Personajes ---------- */
var enEscena = {}, ATAJOS = { lejos: { tam: 72 }, cerca: { tam: 116 }, sentado: { sube: -13 } };
function lee1(def) {
  var p = def.trim().split(/\s+/), o = { nombre: p[0], quien: p[0].split('-')[0], x: +p[1] || 0, tam: 100, sube: 0, marcas: [] };
  p.slice(2).forEach(function (m) {
    var k = m.split(':');
    if (k.length === 2) o[k[0]] = +k[1]; else if (ATAJOS[m]) Object.assign(o, ATAJOS[m]); else o.marcas.push(m);
  });
  o.ancho = o.marcas.indexOf('ancho') >= 0; return o;
}
function ponPersonajes(lista, d, corte) {
  var quedan = {}; lista = lista.map(lee1);
  lista.forEach(function (p, n) {
    var quien = p.quien; quedan[quien] = true;
    var c = enEscena[quien], nuevo = !c;
    if (nuevo) { c = enEscena[quien] = nodo('pj'); c.appendChild(nodo('aire')); c.firstChild.style.animationDelay = (-n * 1.3) + 's'; $('personajes').appendChild(c); }
    var visible = !nuevo && c.classList.contains('on'), espejo = p.marcas.indexOf('espejo') >= 0;
    c.style.left = p.ancho ? '' : p.x + '%';
    c.style.transform = p.ancho ? (espejo ? 'scaleX(-1)' : 'none') : 'translateX(-50%) translateY(' + (-p.sube) + 'cqh) scale(' + (espejo ? -1 : 1) * p.tam / 100 + ',' + p.tam / 100 + ')';
    var habla = d.habla && lista.some(function (x) { return x.quien === d.habla; });
    c.className = 'pj ' + p.marcas.join(' ') + (espejo ? ' vuelto' : '') + (visible ? ' on' : '') + (habla && d.habla !== quien ? ' calla' : '');
    c.style.zIndex = p.ancho ? 0 : 1 + n;
    if (c.dataset.cara !== p.nombre) {
      c.dataset.cara = p.nombre;
      retrato(p.nombre).then(function (u) {
        if (c.dataset.cara !== p.nombre) return;
        var aire = c.firstChild, viejas = [].slice.call(aire.children), i;
        if (u && viejas.length && viejas[viejas.length - 1].dataset.u === u) return;
        if (u) { i = document.createElement('img'); i.alt = ''; i.src = u; i.dataset.u = u; } else i = huecoPersonaje(p.nombre);
        aire.appendChild(i); void i.offsetWidth; i.classList.add('on');
        espera(200, function () { viejas.forEach(function (v) { v.classList.remove('on'); }); });
        espera(560, function () { viejas.forEach(function (v) { v.remove(); }); });
      });
    }
    if (!visible) {
      var t = d.efecto === 'uno-a-uno' ? 250 + n * 950 : 30;
      if (corte) t = 0;
      espera(t, function () { if (enEscena[quien] === c) c.classList.add('on'); });
    }
  });
  Object.keys(enEscena).forEach(function (q) {
    if (quedan[q]) return;
    var c = enEscena[q]; delete enEscena[q];
    if (corte) return c.remove();
    c.classList.remove('on'); espera(600, function () { c.remove(); });
  });
}

/* ---------- Objetos ---------- */
var cosas = {};
function fichaObjeto(n) { var o = H.objetos[n]; return typeof o === 'string' ? { archivo: o } : o || { archivo: n + '.png' }; }
function ponObjetos(lista, d) {
  var quedan = {};
  lista.forEach(function (def) {
    var p = def.trim().split(/\s+/), n = p[0]; quedan[n] = true;
    var c = cosas[n], nuevo = !c, ficha = fichaObjeto(n);
    if (nuevo) {
      c = cosas[n] = nodo('obj'); $('objetos').appendChild(c);
      imagen('objetos/' + ficha.archivo).then(function (u) {
        if (u) { var i = document.createElement('img'); i.alt = ''; i.src = u; c.appendChild(i); } else c.appendChild(huecoCosa('objeto', ficha.que || n));
        espera(60, function () { c.classList.add('on'); });
      });
    }
    c.style.left = p[1] + '%'; c.style.top = (p[2] || 50) + '%'; c.style.width = (p[3] || 25) + '%';
    c.classList.toggle('temblor', d.efecto === 'temblor-objeto');
  });
  Object.keys(cosas).forEach(function (n) {
    if (quedan[n]) return;
    var c = cosas[n]; delete cosas[n]; c.classList.remove('on'); espera(500, function () { c.remove(); });
  });
  /* las líneas del mural salen una detrás de otra */
  if (d.efecto === 'mural' && cosas['mural-3']) {
    var fin = cosas['mural-3'];
    Promise.all(['mural-1', 'mural-2', 'mural-3'].map(function (x) { return imagen('objetos/' + fichaObjeto(x).archivo); })).then(function (u) {
      if (!u[0] || !u[1] || !u[2]) return;
      u.forEach(function (src, k) { espera(k * 1300, function () { var i = fin.querySelector('img'); if (i) i.src = src; }); });
    });
  }
}

/* ---------- Música y sonidos ---------- */
var pista = null, nombrePista = 'no', bucle = null, suelto = null, abierto = false;
function ponMusica(nombre, volumen, corte) {
  if (!abierto) return;
  var v = volumen / 100;
  if (nombre !== nombrePista) {
    if (pista) pista.para(corte ? 0 : undefined);
    nombrePista = nombre; pista = null;
    if (nombre !== 'no' && H.musica[nombre]) pista = new SONIDO.Pista('musica', H.musica[nombre]).toca(v);
  } else if (pista) pista.volumen(v, 1200);
}
function efectoSonido(n, extra) { return new SONIDO.Pista('sonidos', Object.assign({ archivo: (H.sonidos[n] || n + '.mp3') }, extra)); }
function ponAmbiente(n) {
  if (!abierto || (bucle && bucle.n === n)) return;
  if (bucle) { bucle.para(500); bucle = null; }
  if (n) { bucle = efectoSonido(n, { volumen: 50, entrada: .8 }).toca(1); bucle.n = n; }
}
function suena(n) { if (!abierto) return; if (suelto) suelto.para(250); suelto = n ? efectoSonido(n, { volumen: 75, repite: false }).toca(1) : null; }

/* ---------- Texto ---------- */
function escribe(t, rapido) {
  clearInterval(relojTexto); var p = $('texto'), n = 0; completo = false; $('caja').classList.remove('lista');
  var a = document.createTextNode(''), b = document.createElement('i'); b.textContent = t; p.replaceChildren(a, b);
  if (rapido) return termina();
  relojTexto = setInterval(function () { n++; a.data = t.slice(0, n); b.textContent = t.slice(n); if (n >= t.length) termina(); }, 26);
}
function termina() {
  clearInterval(relojTexto); completo = true;
  var d = D[actual]; if (d && d.texto && !d.grande && !d.creditos) $('texto').textContent = d.texto;
  $('caja').classList.add('lista'); programaAuto();
}
function programaAuto() {
  clearTimeout(relojAuto);
  if (!auto || !jugando || !$('menu').hidden) return;
  var d = D[actual]; relojAuto = espera(d.texto ? 1300 + d.texto.length * 42 : 3200, function () { ve(actual + 1); });
}

/* ---------- Pasar de diapositiva ---------- */
function ve(n, quieto) {
  clearTimeout(relojAuto);
  if (n >= D.length) return PREVIA ? null : portada();
  if (n < 0) return;
  var atras = n < actual || quieto, d = D[n], e = estado(n), corte = d.efecto === 'corte' || quieto;
  var salto = d.primera && n > 0 && actual >= 0 && !corte;
  actual = n; ultimoPaso = Date.now(); if (!PREVIA) guarda('voy', d.id);

  ponFondo(e.fondo, corte || salto); ponPersonajes(e.personajes, d, corte || salto); ponObjetos(e.objetos, d);
  ponMusica(e.musica, e.volumen, d.efecto === 'corte'); ponAmbiente(e.ambiente); suena(atras ? '' : d.sonido);
  if (d.efecto === 'corte-breve' && pista && !atras) { pista.volumen(0); var esta = pista; espera(1500, function () { if (pista === esta && actual === n) esta.volumen(e.volumen / 100, 1500); }); }

  var velo = $('velo'); velo.className = ''; void velo.offsetWidth;
  if (d.efecto === 'flash') velo.className = 'flash';
  else if (d.efecto === 'parpadeo-negro' || salto) velo.className = 'negro';

  var cam = $('camara');
  if (d.efecto === 'primer-plano') { cam.style.transformOrigin = '50% 30%'; cam.style.transform = 'scale(1.32)'; }
  else if (d.efecto === 'respirar') { cam.style.transformOrigin = '50% 40%'; cam.style.transform = 'scale(1.1)'; }
  else cam.style.transform = '';

  $('rotulo').textContent = d.rotulo || $('rotulo').textContent; $('rotulo').classList.toggle('on', !!d.rotulo);
  $('fantasma').textContent = d.fantasma || ''; $('fantasma').className = ''; if (d.fantasma) espera(900, function () { if (actual === n) $('fantasma').className = 'on'; });

  var g = $('grande'), centro = d.grande || d.creditos;
  g.className = '';
  if (centro) {
    g.replaceChildren();
    if (d.creditos) g.appendChild(nodo('', H.titulo, 'b'));
    String(d.texto || '').split('\n').forEach(function (l) { g.appendChild(nodo('', l, 'span')); });
    void g.offsetWidth; g.className = 'on ' + (d.creditos ? 'creditos' : d.grande);
  }

  var c = $('caja'), hay = d.texto && !centro;
  c.className = (hay ? '' : 'fuera') + (d.piensa ? ' piensa' : '') + (d.susurro ? ' susurro' : '');
  if (hay) {
    var q = H.personajes[d.habla] || { nombre: d.habla || '', color: '#fff' };
    $('quien').hidden = !q.nombre;
    var s = nodo('', q.nombre, 'span'); s.style.setProperty('--c', q.color); $('quien').replaceChildren(s);
    escribe(d.texto, atras);
  } else { clearInterval(relojTexto); completo = true; programaAuto(); }
  $('b-atras').style.visibility = n ? '' : 'hidden';
  adelanta(n);
  if (PREVIA && !quieto) parent.postMessage({ alguna: 'voy', id: d.id }, '*');
}
function sigue() {
  if (!jugando || !$('menu').hidden) return;
  if (!completo) return termina();
  if (!D[actual].texto && Date.now() - ultimoPaso < 650) return;
  ve(actual + 1);
}
/* carga por delante los dibujos de las siguientes */
function adelanta(n) {
  D.slice(n + 1, n + 14).forEach(function (d) {
    var f = d.fondo && d.fondo.split(' ')[0];
    if (f && f !== 'negro') { var x = fichaFondo(f); imagen('fondos/' + x.archivo); if (x.delante) imagen('fondos/' + x.delante); }
    (d.personajes || []).forEach(function (p) { retrato(p.split(' ')[0]); });
    (d.objetos || []).forEach(function (o) { imagen('objetos/' + fichaObjeto(o.split(' ')[0]).archivo); });
  });
}

/* ---------- Portada y menú ---------- */
function portada() {
  jugando = false; clearTimeout(relojAuto); clearInterval(relojTexto); suena(''); ponAmbiente(''); ponMusica(H.portada.musica || 'no', H.portada.volumen === undefined ? 90 : H.portada.volumen);
  var v = lee('voy'), hay = D.some(function (d, i) { return i > 0 && d.id === v; }) && v !== D[D.length - 1].id;
  $('b-seguir').hidden = !hay; $('portada').classList.remove('fuera'); $('menu').hidden = true;
}
function pintaPortada() {
  $('p-titulo').textContent = H.titulo;
  if (H.portada.fondo) imagen('fondos/' + fichaFondo(H.portada.fondo).archivo).then(function (u) { if (u) $('p-fondo').style.backgroundImage = 'url("' + u + '")'; });
}
function entra(n) { jugando = true; $('portada').classList.add('fuera'); cierraMenu(); ve(n); }
function busca(id) { for (var i = 0; i < D.length; i++) if (D[i].id === id) return i; return -1; }
function abreMenu() { $('menu').hidden = false; clearTimeout(relojAuto); $('m-volver').focus(); }
function cierraMenu() { $('menu').hidden = true; if (jugando && completo) programaAuto(); }
function pintaEscenas() {
  $('m-escenas').replaceChildren();
  H.escenas.forEach(function (e, n) {
    if (!e.diapositivas.length) return;
    var li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.append(nodo('', String(n + 1), 'b'), e.titulo);
    b.onclick = function () { entra(busca(e.diapositivas[0].id)); };
    li.appendChild(b); $('m-escenas').appendChild(li);
  });
}

pintaPortada(); pintaEscenas(); adelanta(-1);
var abierta = false;
$('portada').addEventListener('click', function () {
  if (abierta) return; abierta = abierto = true; SONIDO.abre();
  $('p-toca').hidden = true; $('p-botones').hidden = false; portada();
});
$('b-empezar').onclick = function (ev) { ev.stopPropagation(); entra(0); };
$('b-seguir').onclick = function (ev) { ev.stopPropagation(); entra(Math.max(0, busca(lee('voy')))); };
$('b-escenas').onclick = function (ev) { ev.stopPropagation(); abreMenu(); };
$('toque').onclick = sigue; $('caja').onclick = sigue;
$('b-atras').onclick = function () { ve(actual - 1); };
$('b-menu').onclick = abreMenu; $('m-volver').onclick = cierraMenu;
$('m-auto').onclick = function () { auto = !auto; this.setAttribute('aria-pressed', auto); };
$('m-sonido').onclick = function () { sonido = !sonido; this.setAttribute('aria-pressed', sonido); SONIDO.enciende(sonido); };
$('m-portada').onclick = portada;
$('m-pantalla').onclick = function () {
  var r = document.fullscreenElement ? document.exitFullscreen() : (document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen() : null);
  if (r) r.catch(function () {});
};
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape') { if (!$('menu').hidden) cierraMenu(); else if (jugando) abreMenu(); return; }
  if (!jugando || !$('menu').hidden) return;
  if (ev.key === 'ArrowRight' || ((ev.key === ' ' || ev.key === 'Enter') && ev.target.tagName !== 'BUTTON')) { ev.preventDefault(); if (!ev.repeat) sigue(); }
  if (ev.key === 'ArrowLeft') ve(actual - 1);
});
if (BORRADOR) { var av = nodo('', 'Borrador, solo lo ves tú'); av.id = 'aviso'; document.body.appendChild(av); }

/* ---------- Vista previa dentro del administrador ---------- */
if (PREVIA) {
  document.documentElement.classList.add('previa'); $('portada').classList.add('fuera'); jugando = true;
  window.addEventListener('message', function (ev) {
    if (ev.source !== parent || !ev.data || !ev.data.alguna) return;
    var m = ev.data;
    if (m.datos) { if (JSON.stringify([H.fondos, H.objetos]) !== JSON.stringify([m.datos.fondos, m.datos.objetos])) { fondoAhora = null; ponObjetos([], {}); } H = m.datos; ordena(); pintaPortada(); }
    if (m.alguna === 'sonido') { if (m.si) { SONIDO.abre(); abierto = true; } SONIDO.enciende(m.si); if (!m.si) { if (pista) pista.para(0); pista = null; nombrePista = 'no'; ponAmbiente(''); suena(''); abierto = false; } else if (actual >= 0) { var e = estado(actual); ponMusica(e.musica, e.volumen); } return; }
    if (m.alguna === 'portada') { $('portada').classList.remove('fuera'); return; }
    $('portada').classList.add('fuera');
    var i = busca(m.id); if (i >= 0) ve(i, !m.anima);
  });
  parent.postMessage({ alguna: 'lista' }, '*');
}
window.PELICULA = { ve: ve, D: function () { return D; }, estado: estado, actual: function () { return actual; } };
})();
