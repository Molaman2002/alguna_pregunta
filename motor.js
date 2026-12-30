/* MOTOR. Mueve la película. No hace falta tocarlo para cambiar textos, dibujos ni música. */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var D = [];
ESCENAS.forEach(function (e, n) { e.diapositivas.forEach(function (d, k) { D.push(Object.assign({ esc: n, primera: k === 0 }, d)); }); });

var actual = -1, jugando = false, auto = false, sonido = true, editar = false;
var completo = true, relojTexto = 0, relojAuto = 0, ultimoPaso = 0;
var faltan = {};
var espera = function (ms, f) { return setTimeout(f, ms); };
function guarda(k, v) { try { localStorage.setItem('alguna-' + k, v); } catch (e) {} }
function lee(k) { try { return localStorage.getItem('alguna-' + k); } catch (e) { return null; } }

/* ---------- Imágenes. Prueba varias extensiones y avisa si no está ---------- */
var EXT = { fondos: ['png', 'jpg', 'jpeg', 'webp'], personajes: ['png', 'webp', 'gif'], objetos: ['png', 'webp', 'gif', 'jpg'] };
if (window.EXTENSIONES) EXT = window.EXTENSIONES;
var memoria = {};
function imagen(carpeta, nombre) {
  var clave = carpeta + '/' + nombre;
  if (memoria[clave]) return memoria[clave];
  return memoria[clave] = new Promise(function (ok) {
    var lista = EXT[carpeta].slice();
    (function prueba() {
      var x = lista.shift();
      if (!x) { faltan[clave] = true; pintaEdicion(); return ok(null); }
      var i = new Image();
      i.onload = function () { ok(i.src); };
      i.onerror = prueba;
      i.src = clave + '.' + x;
    })();
  });
}
/* Si falta una expresión usa la normal de ese personaje */
function retrato(nombre) {
  return imagen('personajes', nombre).then(function (u) { return u || imagen('personajes', nombre.split('-')[0] + '-normal'); });
}
function cartel(ruta) { var c = document.createElement('div'); c.className = 'falta'; c.textContent = 'Falta ' + ruta; return c; }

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
var fondoAhora = null;
function ponFondo(def, corte) {
  if (def === fondoAhora) return;
  var p = def.split(' '), antes = fondoAhora && fondoAhora.split(' ')[0], caja = $('fondos');
  fondoAhora = def;
  if (p[0] === antes && caja.lastChild) { caja.lastChild.classList.toggle('gris', p[1] === 'gris'); return; }
  var f = document.createElement('div');
  f.className = 'fondo' + (p[1] === 'gris' ? ' gris' : '');
  if (corte) f.style.transition = 'none';
  caja.appendChild(f);
  var entra = function () {
    void f.offsetWidth; f.classList.add('on');
    espera(corte ? 0 : 900, function () { while (caja.firstChild && caja.firstChild !== f && f.parentNode) caja.removeChild(caja.firstChild); });
  };
  if (p[0] === 'negro') return entra();
  imagen('fondos', p[0]).then(function (u) { if (u) f.style.backgroundImage = 'url("' + u + '")'; else f.appendChild(cartel('fondos/' + p[0])); entra(); });
}

/* ---------- Personajes ---------- */
var enEscena = {};
function ponPersonajes(lista, d, corte) {
  var quedan = {};
  lista.forEach(function (def, n) {
    var p = def.trim().split(/\s+/), nombre = p[0], quien = nombre.split('-')[0], extra = p.slice(2).join(' ');
    quedan[quien] = true;
    var c = enEscena[quien], nuevo = !c;
    if (nuevo) {
      c = enEscena[quien] = document.createElement('div');
      c.innerHTML = '<div class="aire"></div>';
      c.firstChild.style.animationDelay = (-n * 1.3) + 's';
      $('personajes').appendChild(c);
    }
    var visible = !nuevo && c.classList.contains('on');
    c.style.left = p[1] + '%';
    var habla = d.habla && lista.some(function (x) { return x.split('-')[0] === d.habla; });
    c.className = 'pj ' + extra + (visible ? ' on' : '') + (habla && d.habla !== quien ? ' calla' : '');
    c.style.zIndex = d.habla === quien ? 2 : 1;
    if (c.dataset.cara !== nombre) {
      c.dataset.cara = nombre;
      retrato(nombre).then(function (u) {
        if (c.dataset.cara !== nombre) return;
        var aire = c.firstChild, viejas = [].slice.call(aire.children), i;
        if (u) { i = document.createElement('img'); i.alt = ''; i.src = u; } else i = cartel('personajes/' + nombre + '.png');
        aire.appendChild(i); void i.offsetWidth; i.classList.add('on');
        /* la cara vieja se va un poco después para que no se transparente */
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
function ponObjetos(lista, d) {
  var quedan = {};
  lista.forEach(function (def) {
    var p = def.trim().split(/\s+/), n = p[0]; quedan[n] = true;
    var c = cosas[n], nuevo = !c;
    if (nuevo) {
      c = cosas[n] = document.createElement('div'); c.className = 'obj'; $('objetos').appendChild(c);
      imagen('objetos', n).then(function (u) {
        if (u) { var i = document.createElement('img'); i.alt = ''; i.src = u; c.appendChild(i); } else c.appendChild(cartel('objetos/' + n + '.png'));
        espera(d.efecto === 'mural' ? 0 : 60, function () { c.classList.add('on'); });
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
    var fin = cosas['mural-3'], pasos = ['mural-1', 'mural-2'];
    Promise.all(pasos.concat('mural-3').map(function (x) { return imagen('objetos', x); })).then(function (u) {
      if (!u[0] || !u[1] || !u[2]) return;
      u.forEach(function (src, k) { espera(k * 1300, function () { var i = fin.querySelector('img'); if (i) i.src = src; }); });
    });
  }
}

/* ---------- Sonido ---------- */
var ctx = null, pista = null, nombrePista = 'no', bucle = null;
function abreAudio() {
  if (ctx || location.protocol === 'file:') return;
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
}
function nuevaPista(ruta, repite) {
  var a = new Audio(ruta), p = { a: a, v: 0, meta: 0 };
  a.loop = !!repite; a.preload = 'auto';
  a.addEventListener('error', function () { faltan[ruta] = true; pintaEdicion(); });
  a.volume = 0;
  if (ctx) try { p.g = ctx.createGain(); p.g.gain.value = 0; ctx.createMediaElementSource(a).connect(p.g); p.g.connect(ctx.destination); a.volume = 1; } catch (e) { p.g = null; }
  return p;
}
function nivel(p, v) { p.v = v; var r = sonido ? v : 0; if (p.g) p.g.gain.value = r; else p.a.volume = Math.max(0, Math.min(1, r)); }
function sube(p, meta, ms, luego) {
  clearInterval(p.t); var de = p.v, t0 = Date.now();
  if (!ms) { nivel(p, meta); if (luego) luego(); return; }
  p.t = setInterval(function () {
    var k = Math.min(1, (Date.now() - t0) / ms); nivel(p, de + (meta - de) * k);
    if (k === 1) { clearInterval(p.t); if (luego) luego(); }
  }, 40);
}
function toca(p) { if (ctx && ctx.state === 'suspended') ctx.resume(); var r = p.a.play(); if (r) r.catch(function () {}); }
function para(p, ms) { sube(p, 0, ms, function () { p.a.pause(); }); }
function ponMusica(nombre, volumen, corte) {
  var v = volumen / 100 * .75;
  if (nombre !== nombrePista) {
    if (pista) para(pista, corte ? 0 : 1600);
    nombrePista = nombre; pista = null;
    if (nombre !== 'no') { pista = nuevaPista('musica/' + nombre + '.mp3', true); toca(pista); sube(pista, v, 1800); }
  } else if (pista) { if (pista.a.paused) toca(pista); sube(pista, v, 1200); }
}
function ponAmbiente(n) {
  if (bucle && bucle.n === n) return;
  if (bucle) { para(bucle, 500); bucle = null; }
  if (n) { bucle = nuevaPista('sonidos/' + n + '.mp3', true); bucle.n = n; toca(bucle); sube(bucle, .5, 800); }
}
var suelto = null;
function suena(n) { if (suelto) para(suelto, 250); suelto = null; if (!n) return; suelto = nuevaPista('sonidos/' + n + '.mp3'); nivel(suelto, .7); toca(suelto); }

/* ---------- Texto ---------- */
function escribe(t, rapido) {
  clearInterval(relojTexto); var p = $('texto'), n = 0; completo = false; $('caja').classList.remove('lista');
  /* el texto entero ocupa ya su sitio, así las palabras no saltan de línea */
  var a = document.createTextNode(''), b = document.createElement('i'); b.textContent = t; p.replaceChildren(a, b);
  if (rapido) return termina();
  relojTexto = setInterval(function () {
    n++; a.data = t.slice(0, n); b.textContent = t.slice(n);
    if (n >= t.length) termina();
  }, 26);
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
function ve(n) {
  clearTimeout(relojAuto);
  if (n >= D.length) return portada();
  if (n < 0) return;
  var atras = n < actual, d = D[n], e = estado(n), corte = d.efecto === 'corte';
  /* entre escenas la imagen pasa por negro */
  var salto = d.primera && n > 0 && actual >= 0 && !corte;
  actual = n; ultimoPaso = Date.now(); guarda('voy', d.id);

  ponFondo(e.fondo, corte || salto); ponPersonajes(e.personajes, d, corte || salto); ponObjetos(e.objetos, d);
  ponMusica(e.musica, e.volumen, corte); ponAmbiente(e.ambiente); suena(atras ? '' : d.sonido);
  if (d.efecto === 'corte-breve' && pista && !atras) { clearInterval(pista.t); nivel(pista, 0); var esta = pista; espera(1500, function () { if (pista === esta && actual === n) sube(esta, e.volumen / 100 * .75, 1500); }); }

  var velo = $('velo'); velo.className = ''; void velo.offsetWidth;
  if (d.efecto === 'flash') velo.className = 'flash';
  else if (d.efecto === 'parpadeo-negro' || salto) velo.className = 'negro';

  var cam = $('camara');
  if (d.efecto === 'primer-plano') { cam.style.transformOrigin = '50% 30%'; cam.style.transform = 'scale(1.32)'; }
  else if (d.efecto === 'respirar') { cam.style.transformOrigin = '70% 40%'; cam.style.transform = 'scale(1.1)'; }
  else cam.style.transform = '';

  $('rotulo').textContent = d.rotulo || $('rotulo').textContent; $('rotulo').classList.toggle('on', !!d.rotulo);
  $('fantasma').textContent = d.fantasma || ''; $('fantasma').className = ''; if (d.fantasma) espera(900, function () { if (actual === n) $('fantasma').className = 'on'; });

  var g = $('grande'), centro = d.grande || d.creditos;
  g.className = '';
  if (centro) {
    g.replaceChildren();
    if (d.creditos) { var b = document.createElement('b'); b.textContent = TITULO; g.appendChild(b); }
    String(d.texto).split('\n').forEach(function (l) { var s = document.createElement('span'); s.textContent = l; g.appendChild(s); });
    void g.offsetWidth; g.className = 'on ' + (d.creditos ? 'creditos' : d.grande);
  }

  var c = $('caja'), hay = d.texto && !centro;
  c.className = (hay ? '' : 'fuera') + (d.piensa ? ' piensa' : '') + (d.susurro ? ' susurro' : '');
  if (hay) {
    var q = NOMBRES[d.habla] || { nombre: d.habla || '', color: '#fff' };
    $('quien').hidden = !q.nombre;
    var s = document.createElement('span'); s.textContent = q.nombre; s.style.setProperty('--c', q.color); $('quien').replaceChildren(s);
    escribe(d.texto, atras);
  } else { clearInterval(relojTexto); completo = true; programaAuto(); }
  $('b-atras').style.visibility = n ? '' : 'hidden';
  pintaEdicion(); adelanta(n);
}
function sigue() {
  if (!jugando || !$('menu').hidden) return;
  if (!completo) return termina();
  /* las diapositivas sin texto se dejan ver un momento */
  if (!D[actual].texto && Date.now() - ultimoPaso < 650) return;
  ve(actual + 1);
}
/* carga por delante los dibujos de las siguientes */
function adelanta(n) {
  D.slice(n + 1, n + 14).forEach(function (d) {
    if (d.fondo && d.fondo.split(' ')[0] !== 'negro') imagen('fondos', d.fondo.split(' ')[0]);
    (d.personajes || []).forEach(function (p) { retrato(p.split(' ')[0]); });
    (d.objetos || []).forEach(function (o) { imagen('objetos', o.split(' ')[0]); });
    if (d.efecto === 'mural') ['mural-1', 'mural-2'].forEach(function (o) { imagen('objetos', o); });
  });
}

/* ---------- Portada y menú ---------- */
function portada() {
  jugando = false; clearTimeout(relojAuto); clearInterval(relojTexto); suena(''); ponAmbiente(''); ponMusica('portada', 90);
  var v = lee('voy'), hay = D.some(function (d, i) { return i > 0 && d.id === v; }) && v !== D[D.length - 1].id;
  $('b-seguir').hidden = !hay; $('portada').classList.remove('fuera'); $('menu').hidden = true;
}
function entra(n) { jugando = true; $('portada').classList.add('fuera'); cierraMenu(); ve(n); }
function busca(id) { for (var i = 0; i < D.length; i++) if (D[i].id === id) return i; return -1; }
function abreMenu() { $('menu').hidden = false; clearTimeout(relojAuto); $('m-volver').focus(); }
function cierraMenu() { $('menu').hidden = true; if (jugando && completo) programaAuto(); }

function pintaEdicion() {
  var z = $('edicion'); z.hidden = !(editar && jugando); if (z.hidden) return;
  var d = D[actual], e = estado(actual), l = [];
  var pon = function (r) { l.push(r); };
  if (e.fondo !== 'negro') pon('fondos/' + e.fondo.split(' ')[0]);
  e.personajes.forEach(function (p) { pon('personajes/' + p.split(' ')[0]); });
  e.objetos.forEach(function (o) { pon('objetos/' + o.split(' ')[0]); });
  if (e.musica !== 'no') pon('musica/' + e.musica + '.mp3');
  if (d.sonido) pon('sonidos/' + d.sonido + '.mp3');
  if (e.ambiente) pon('sonidos/' + e.ambiente + '.mp3');
  z.innerHTML = '<form><label for="ir">Diapositiva</label><input id="ir" autocomplete="off"><button>Ir</button></form><ul></ul><em></em>';
  $('ir').value = d.id;
  z.querySelector('form').onsubmit = function (ev) { ev.preventDefault(); var i = busca($('ir').value.trim()); if (i >= 0) ve(i); };
  l.forEach(function (r) { var li = document.createElement('li'); li.textContent = r + (faltan[r] ? '  (falta)' : ''); if (faltan[r]) li.className = 'no'; z.querySelector('ul').appendChild(li); });
  z.querySelector('em').textContent = d.nota || '';
}

$('p-titulo').textContent = TITULO;
imagen('fondos', 'portada').then(function (u) { if (u) $('p-fondo').style.backgroundImage = 'url("' + u + '")'; });
adelanta(-1);
var abierta = false;
$('portada').addEventListener('click', function () {
  if (abierta) return; abierta = true; abreAudio();
  $('p-toca').hidden = true; $('p-botones').hidden = false; portada();
});
$('b-empezar').onclick = function (ev) { ev.stopPropagation(); entra(0); };
$('b-seguir').onclick = function (ev) { ev.stopPropagation(); entra(Math.max(0, busca(lee('voy')))); };
$('b-escenas').onclick = function (ev) { ev.stopPropagation(); abreMenu(); };
$('toque').onclick = sigue; $('caja').onclick = sigue;
$('b-atras').onclick = function () { ve(actual - 1); };
$('b-menu').onclick = abreMenu; $('m-volver').onclick = cierraMenu;
$('m-auto').onclick = function () { auto = !auto; this.setAttribute('aria-pressed', auto); };
$('m-sonido').onclick = function () { sonido = !sonido; this.setAttribute('aria-pressed', sonido); [pista, bucle, suelto].forEach(function (p) { if (p) nivel(p, p.v); }); };
$('m-editar').onclick = function () { editar = !editar; this.setAttribute('aria-pressed', editar); pintaEdicion(); };
$('m-portada').onclick = portada;
$('m-pantalla').onclick = function () {
  var r = document.fullscreenElement ? document.exitFullscreen() : (document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen() : null);
  if (r) r.catch(function () {});
};
ESCENAS.forEach(function (e, n) {
  var li = document.createElement('li'), b = document.createElement('button'), num = document.createElement('b');
  b.type = 'button'; num.textContent = n + 1; b.append(num, e.titulo);
  b.onclick = function () { entra(busca(e.diapositivas[0].id)); };
  li.appendChild(b); $('m-escenas').appendChild(li);
});
document.addEventListener('keydown', function (ev) {
  if (ev.target.tagName === 'INPUT') return;
  if (ev.key === 'Escape') { if (!$('menu').hidden) cierraMenu(); else if (jugando) abreMenu(); return; }
  if (!jugando || !$('menu').hidden) return;
  if (ev.key === 'ArrowRight' || ((ev.key === ' ' || ev.key === 'Enter') && ev.target.tagName !== 'BUTTON')) { ev.preventDefault(); if (!ev.repeat) sigue(); }
  if (ev.key === 'ArrowLeft') ve(actual - 1);
});
window.PELICULA = { ve: ve, total: D.length, D: D, estado: estado, faltan: faltan, actual: function () { return actual; } };
})();
