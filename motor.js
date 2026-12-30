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
/* ---------- Elegir el trozo de una canción. La canción entera y un bloque que se arrastra ----------
   o.k nombre, o.m sus datos, o.cambia() al tocar algo, o.suena(desde), o.para(), o.pista() la que suena */
var ondas = {}, reloj = function (s) { s = Math.max(0, s || 0); var q = Math.floor(s / 60), r = (s - q * 60).toFixed(1); return q + ':' + (r < 10 ? '0' : '') + r; };
var red = function (v) { return Math.round(v * 10) / 10; };
var CSS_TROZO = '.tz{display:grid;gap:12px}.tz-onda{position:relative;height:96px;margin:24px 0 2px;background:#0a1211;border-radius:4px;touch-action:none;cursor:pointer;user-select:none;-webkit-user-select:none}.tz-alta .tz-onda{height:180px}.tz-onda canvas{position:absolute;inset:0;width:100%;height:100%}' +
  '.tz-bloque{position:absolute;top:0;bottom:0;border:2px solid #ffd071;border-radius:4px;background:rgba(255,208,113,.16);cursor:grab}.tz-bloque.agarrado{cursor:grabbing;background:rgba(255,208,113,.28)}.tz-asa{position:absolute;top:0;bottom:0;width:22px;cursor:ew-resize}.tz-asa::before{content:"";position:absolute;top:0;bottom:0;width:7px;background:#ffd071}' +
  '.tz-asa.i{left:-11px}.tz-asa.i::before{left:8px}.tz-asa.d{right:-11px}.tz-asa.d::before{right:8px}.tz-et{position:absolute;top:-24px;font-size:13px;color:#ffd071;white-space:nowrap;font-variant-numeric:tabular-nums;pointer-events:none}.tz-aguja{position:absolute;top:0;bottom:0;width:2px;background:#fff;pointer-events:none}.tz-prim{position:absolute;top:0;bottom:0;border-left:3px dashed #6fd8cb;pointer-events:none}' +
  '.tz-fila{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.tz-fila label{display:flex;align-items:center;gap:7px}.tz input[type=number]{width:84px;min-height:36px}.tz input[type=checkbox]{width:19px;height:19px;min-height:0;accent-color:#ffd071}.tz button[aria-pressed=true]{background:#ffd071;color:#1b1406;border-color:#ffd071}.tz-nota{font-size:14px;color:#b9c7bf}.tz-falta{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:8px;padding:10px;text-align:center;font-size:14px;color:#b9c7bf;background:#0a1211}.tz-dice{font-variant-numeric:tabular-nums}';
function Trozo(z, o) {
  if (!document.getElementById('tz-css')) { var st = document.createElement('style'); st.id = 'tz-css'; st.textContent = CSS_TROZO; document.head.appendChild(st); }
  var m = o.m, T = 0, picos = null, vivo = true, cab = 0;
  var n = function (t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x) e.textContent = x; return e; };
  var bot = function (t, f) { var b = n('button', '', t); b.type = 'button'; b.onclick = f; return b; };
  var num = function (t, f) { var i = n('input'), l = n('label'); i.type = 'number'; i.min = 0; i.step = .1; i.onchange = function () { f(Math.max(0, +i.value || 0)); pinta(); i.value = i.dataset.v; }; l.append(t, i, 's'); l.i = i; return l; };
  var caja = n('div', 'tz' + (o.alta ? ' tz-alta' : '')), onda = n('div', 'tz-onda'), lienzo = n('canvas'), blo = n('div', 'tz-bloque'), izq = n('div', 'tz-asa i'), der = n('div', 'tz-asa d'), e1 = n('span', 'tz-et'), e2 = n('span', 'tz-et'), aguja = n('div', 'tz-aguja'), prim = n('div', 'tz-prim'), falta = n('div', 'tz-falta', 'Cargando la canción…');
  blo.append(izq, der); onda.append(lienzo, prim, blo, e1, e2, aguja, falta);
  var D = function () { return Math.min(m.bucleDesde || 0, T || 1e9); }, F = function () { return m.bucleHasta > 0 && (!T || m.bucleHasta < T) ? m.bucleHasta : T; };
  var directo = Math.abs((m.empieza || 0) - (m.bucleDesde || 0)) < .06;
  /* pone el trozo entre a y b sin salirse de la canción */
  function pon(a, b) {
    a = Math.max(0, a); b = T ? Math.min(T, b) : b; if (b - a < 2) { if (T && a + 2 > T) a = Math.max(0, T - 2); b = a + 2; }
    m.bucleDesde = red(a); m.bucleHasta = T && b >= T - .06 ? 0 : red(b);
    if (directo) m.empieza = m.bucleDesde; else if (F()) m.empieza = red(Math.min(m.empieza, F() - .5));
    o.cambia(); pinta();
  }
  function largo(l) { l = Math.max(2, Math.min(l, T || l)); var a = Math.min(D(), T ? T - l : D()); pon(a, a + l); suelta(); }
  /* al soltar, si suena, sigue dentro del trozo nuevo */
  function suelta() { var p = o.pista(); if (!p) return; var t = p.tiempo(); if (t < D() - .1 || t > F()) o.suena(D()); else p.cambia(m); }
  var toda = function () { return D() < .06 && (!T || F() >= T - .06); };
  var fDur = n('div', 'tz-fila'), cDur = num('Dura', largo), chips = [[15, '15 s'], [30, '30 s'], [60, '1 min'], [0, 'Entera']].map(function (c) { var b = bot(c[1], function () { if (c[0]) largo(c[0]); else { pon(0, T || 1e9); if (!T) m.bucleHasta = 0; suelta(); } }); b.s = c[0]; return b; });
  fDur.append(cDur); chips.forEach(function (b) { fDur.append(b); });
  var fPos = n('div', 'tz-fila'), cDes = num('Desde', function (v) { var l = F() - D(); if (T) v = Math.min(v, T - 2); pon(v, Math.max(F(), v + 2)); suelta(); }), cHas = num('Hasta', function (v) { pon(D(), Math.max(v, D() + 2)); suelta(); }); fPos.append(cDes, cHas);
  var fDir = n('div', 'tz-fila'), chk = n('input'), lDir = n('label'), cEmp = num('Arranca en', function (v) { m.empieza = red(Math.min(v, F() - .5)); o.cambia(); });
  chk.type = 'checkbox'; chk.checked = directo; chk.onchange = function () { directo = chk.checked; if (directo) m.empieza = m.bucleDesde; else m.empieza = 0; o.cambia(); pinta(); }; lDir.append(chk, 'Arranca directamente en el trozo'); fDir.append(lDir, cEmp);
  var fOir = n('div', 'tz-fila'), dice = n('span', 'tz-nota tz-dice'), bPara = bot('Parar', function () { o.para(); });
  fOir.append(bot('Oír el trozo', function () { o.suena(); }), bot('Oír la vuelta', function () { o.suena(Math.max(D(), F() - 4 - (+m.cruce || 0))); }), bPara, dice);
  caja.append(n('p', 'tz-nota', 'Elige cuánto dura el trozo y arrastra el bloque amarillo por la canción. Ese trozo es el que se repite.'), fDur, onda, fOir, fPos, fDir); z.append(caja);
  function pinta() {
    if (!vivo) return; var w = onda.clientWidth, h = onda.clientHeight, a = D(), b = F(), pc = function (s) { return T ? s / T * 100 + '%' : '0%'; };
    var pon1 = function (l, v) { l.i.dataset.v = red(v); if (document.activeElement !== l.i) l.i.value = red(v); }; pon1(cDur, b - a); pon1(cDes, a); pon1(cHas, b); pon1(cEmp, m.empieza || 0);
    chips.forEach(function (c) { c.setAttribute('aria-pressed', c.s ? !toda() && Math.abs(b - a - c.s) < .15 : toda()); });
    cEmp.hidden = directo; cEmp.style.display = directo ? 'none' : ''; prim.hidden = directo || !T; prim.style.left = pc(m.empieza || 0);
    blo.style.left = pc(a); blo.style.right = T ? 100 - b / T * 100 + '%' : '0%';
    e1.textContent = reloj(a); e2.textContent = reloj(b); var x1 = T ? a / T * w : 0, x2 = T ? b / T * w : w;
    x1 = Math.min(x1, w - 100); x2 = Math.max(x2 - 44, x1 + 54); e1.style.left = x1 + 'px'; e2.style.left = Math.min(x2, w - 44) + 'px';
    izq.setAttribute('aria-valuenow', a); der.setAttribute('aria-valuenow', red(b)); blo.setAttribute('aria-valuenow', a);
    if (!w) return; var r = window.devicePixelRatio || 1, g = lienzo.getContext('2d'); lienzo.width = w * r; lienzo.height = h * r; g.scale(r, r);
    for (var x = 0; x < w; x += 3) { var v = picos ? picos[Math.floor(x / w * picos.length)] || 0 : .12, y = Math.max(2, v * h * .8), s = x / w * T; g.fillStyle = s >= a && s <= b ? '#f5f1e4' : '#4c625b'; g.fillRect(x, (h - y) / 2, 2, y); }
  }
  /* arrastrar. Los bordes alargan o acortan, el centro mueve, un toque escucha desde ahí */
  var seg = function (ev) { var c = onda.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - c.left) / c.width)) * T; };
  onda.onpointerdown = function (ev) {
    if (!T || ev.button || falta.contains(ev.target)) return; ev.preventDefault();
    var que = ev.target === izq ? 'i' : ev.target === der ? 'd' : ev.target === blo ? 'b' : '', x0 = ev.clientX, s0 = seg(ev), a0 = D(), b0 = F(), mov = false;
    onda.setPointerCapture(ev.pointerId); if (que === 'b') blo.classList.add('agarrado');
    onda.onpointermove = function (e2) {
      if (!mov && Math.abs(e2.clientX - x0) < 4) return; mov = true; var s = seg(e2) - s0;
      if (que === 'i') pon(Math.min(a0 + s, b0 - 2), b0); else if (que === 'd') pon(a0, Math.max(b0 + s, a0 + 2));
      else if (que === 'b') { var l = b0 - a0, a = Math.max(0, Math.min(T - l, a0 + s)); pon(a, a + l); }
    };
    onda.onpointerup = onda.onpointercancel = function (e3) { onda.onpointermove = onda.onpointerup = onda.onpointercancel = null; blo.classList.remove('agarrado'); if (mov) suelta(); else if (e3.type === 'pointerup' && que !== 'i' && que !== 'd') o.suena(s0); };
  };
  [[izq, 'Principio del trozo', 'i'], [der, 'Final del trozo', 'd'], [blo, 'Mover el trozo', 'b']].forEach(function (q) {
    q[0].tabIndex = 0; q[0].setAttribute('role', 'slider'); q[0].setAttribute('aria-label', q[1]);
    q[0].onkeydown = function (ev) { var s = (ev.shiftKey ? 1 : .1) * (ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0); if (!s || !T) return; ev.preventDefault(); ev.stopPropagation(); var a = D(), b = F(), l = b - a; if (q[2] === 'i') pon(Math.min(a + s, b - 2), b); else if (q[2] === 'd') pon(a, b + s); else { a = Math.max(0, Math.min(T - l, a + s)); pon(a, a + l); } };
  });
  var tic = setInterval(function () {
    if (!caja.isConnected) { vivo = false; clearInterval(tic); return; }
    var p = o.pista(); bPara.disabled = !p; aguja.hidden = !p || !T; if (p && T) { cab = p.tiempo(); aguja.style.left = cab / T * 100 + '%'; }
    dice.textContent = T ? (p ? reloj(cab) + ' de ' : 'La canción dura ') + reloj(T) : '';
    if (lienzo.width !== Math.round(onda.clientWidth * (window.devicePixelRatio || 1))) pinta();
  }, 60);
  /* primero la duración, luego el dibujo de la onda */
  function carga() {
    var u = ruta('musica', m.archivo), a = new Audio(); picos = null; T = 0;
    if (ondas[u]) { picos = ondas[u].p; T = ondas[u].t; falta.hidden = true; return pinta(); }
    falta.hidden = false; falta.textContent = 'Cargando la canción…'; a.preload = 'metadata';
    a.onloadedmetadata = function () { if (!vivo || T) return; T = a.duration; falta.hidden = true; pinta(); };
    a.onerror = function () {
      if (T) return; var i = n('input'); i.type = 'file'; i.accept = 'audio/*'; i.hidden = true;
      i.onchange = function () { if (i.files[0]) { locales[m.archivo] = URL.createObjectURL(i.files[0]); carga(); } };
      falta.replaceChildren(n('span', '', 'No encuentro musica/' + m.archivo + '. Súbelo a GitHub, o elígelo aquí para probar.'), bot('Elegir el mp3', function () { i.click(); }), i);
    };
    a.src = u;
    fetch(u).then(function (x) { if (!x.ok) throw 0; return x.arrayBuffer(); }).then(function (b) { return new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 22050).decodeAudioData(b); }).then(function (b) {
      var c = b.getChannelData(0), N = 1200, paso = Math.max(1, Math.floor(c.length / N)), p = [], mayor = .01;
      for (var i = 0; i < N; i++) { var s = 0, k = 0; for (var j = i * paso; j < (i + 1) * paso; j += 8) { s += c[j] * c[j]; k++; } s = Math.sqrt(s / (k || 1)); p.push(s); if (s > mayor) mayor = s; }
      p = p.map(function (v) { return v / mayor; }); ondas[u] = { p: p, t: b.duration }; if (vivo && ruta('musica', m.archivo) === u) { picos = p; T = b.duration; falta.hidden = true; pinta(); }
    }).catch(function () {});
  }
  pinta(); carga();
}
/* para escuchar una parte que queda fuera del trozo, sigue hasta el final de la canción */
function libre(q, desde) { return desde !== undefined && q.bucleHasta > 0 && desde >= q.bucleHasta - (+q.cruce || 0) - .05 ? Object.assign({}, q, { bucleHasta: 0 }) : q; }
return { libre: libre, Pista: Pista, Trozo: Trozo, abre: abre, ruta: ruta, locales: locales, enciende: function (s) { encendido = s; vivas.forEach(function (p) { p.aplica(); }); } };
})();

/* ============ ESCRIBE historia.js. Lo usan los dos administradores ============ */
var CABECERA = [
'/* ============================================================',
'   HISTORIA. Todo lo que pasa en ¿Alguna pregunta?',
'   Lo normal es cambiarlo desde admin.html, que escribe este archivo solo.',
'   También se puede tocar a mano. Cada diapositiva va entre llaves { } y acaba en coma.',
'   Solo se escribe lo que CAMBIA. Si cambia el fondo se van los personajes',
'   y objetos, salvo los que se escriban en esa misma diapositiva.',
'',
'   personajes  "nayra-mano 47 gris"   dibujo, posición de 0 a 100 y detalles',
'               detalles   gris  medio  silueta  espejo  ancho  tam:70  sube:10',
'   objetos     "cafetera 68 50 24"    objeto, horizontal, vertical y tamaño',
'   fondo       "aula"   "aula gris"   "sala-profesores borroso"   "negro"',
'   musica      un nombre de la lista MUSICA. "no" la apaga',
'   efecto      flash  corte  corte-breve  parpadeo-negro  primer-plano',
'               uno-a-uno  temblor-objeto  respirar  mural',
'   nota        no se ve en la película, es la indicación del guion',
'   ============================================================ */'].join('\n');
function escribeHistoria(H) {
  var s = JSON.stringify, clave = function (k) { return /^[a-z_$][\w$]*$/i.test(k) ? k : s(k); };
  var valor = function (v) { if (Array.isArray(v)) return '[' + v.map(valor).join(', ') + ']'; if (v && typeof v === 'object') return '{ ' + Object.keys(v).map(function (k) { return clave(k) + ': ' + valor(v[k]); }).join(', ') + ' }'; return s(v); };
  var tabla = function (nombre, o, nota) { return '/* ' + nota + ' */\nconst ' + nombre + ' = {\n' + Object.keys(o).map(function (k) { return '  ' + clave(k) + ': ' + valor(o[k]) + ',\n'; }).join('') + '};\n\n'; };
  var t = CABECERA + '\n\nconst TITULO = ' + s(H.titulo) + ';\nconst PORTADA = ' + valor(H.portada) + ';\n\n';
  t += tabla('PERSONAJES', H.personajes, 'Nombre que sale en la caja, color y dibujos que hay en la carpeta personajes');
  t += tabla('FONDOS', H.fondos, 'Nombre que usa la historia y archivo de la carpeta fondos. La que pone delante se pinta por encima de los personajes');
  t += tabla('MUSICA', H.musica, 'Carpeta musica. Todo en segundos. bucleHasta 0 es el final de la canción');
  t += tabla('OBJETOS', H.objetos, 'Carpeta objetos');
  t += tabla('SONIDOS', H.sonidos, 'Carpeta sonidos');
  t += 'const ESCENAS = [\n';
  var A = ['id', 'habla', 'piensa', 'susurro', 'texto'], B = ['fondo', 'personajes', 'objetos', 'musica', 'volumen', 'sonido', 'ambiente', 'rotulo', 'fantasma', 'grande', 'creditos', 'efecto', 'nota'];
  H.escenas.forEach(function (e, n) {
    t += '\n/* ---------- ESCENA ' + (n + 1) + '. ' + e.titulo.replace(/\*\//g, '') + ' ---------- */\n{ titulo: ' + s(e.titulo) + ', diapositivas: [\n';
    e.diapositivas.forEach(function (d) {
      var f = function (l) { return l.filter(function (k) { return d[k] !== undefined && d[k] !== '' && d[k] !== false; }).map(function (k) { return k + ': ' + valor(d[k]); }).join(', '); };
      var a = f(A), b = f(B); t += '  { ' + a + (b ? ',\n    ' + b : '') + ' },\n';
    });
    t += ']},\n';
  });
  return t + '];\n';
}

/* Lo recién guardado tarda un poco en publicarse. Mientras tanto, este navegador usa lo guardado */
function ultimaGuardada(H) {
  try { var u = JSON.parse(localStorage.getItem('alguna-guardado')); if (u) { if (u.base === escribeHistoria(H)) return u.datos; localStorage.removeItem('alguna-guardado'); } } catch (e) {}
  return H;
}

/* Junta un borrador de este navegador con la historia publicada. Si la publicada ha cambiado
   desde que se empezó, pone encima solo lo que se había tocado en el borrador */
function juntaBorrador(b, H) {
  if (!b || !b.datos) return null;
  if (b.base === escribeHistoria(H)) return b.datos;
  try {
    var s = JSON.stringify, A = new Function(b.base + ';return{titulo:TITULO,portada:PORTADA,personajes:PERSONAJES,fondos:FONDOS,musica:MUSICA,objetos:OBJETOS,sonidos:SONIDOS,escenas:ESCENAS}')(), N = JSON.parse(s(H)), M = b.datos;
    if (M.titulo !== A.titulo) N.titulo = M.titulo;
    var campos = function (n, m, a) { Object.keys(m).forEach(function (k) { if (s(m[k]) !== s((a || {})[k])) n[k] = m[k]; }); };
    campos(N.portada, M.portada, A.portada);
    ['personajes', 'fondos', 'musica', 'objetos', 'sonidos'].forEach(function (g) { Object.keys(M[g]).forEach(function (k) { var m = M[g][k], a = A[g][k]; if (s(m) === s(a)) return; if (N[g][k] && a && typeof m === 'object' && typeof a === 'object' && typeof N[g][k] === 'object') campos(N[g][k], m, a); else N[g][k] = m; }); });
    var ids = function (e) { return s(e.diapositivas.map(function (d) { return d.id; })); };
    M.escenas.forEach(function (e, n) {
      var a = A.escenas[n], x = N.escenas[n]; if (s(e) === s(a)) return;
      if (!a || !x || ids(e) !== ids(a)) { N.escenas[n] = e; return; }
      e.diapositivas.forEach(function (d, k) { if (s(d) !== s(a.diapositivas[k])) x.diapositivas = x.diapositivas.map(function (y) { return y.id === d.id ? d : y; }); });
    });
    return N;
  } catch (e) { return null; }
}

/* ============ LA PELÍCULA ============ */
if (!window.SOLO_SONIDO) (function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var PREVIA = /[?&]previa/.test(location.search), BORRADOR = /[?&]borrador/.test(location.search);
var espera = function (ms, f) { return setTimeout(f, ms); };
function guarda(k, v) { try { localStorage.setItem('alguna-' + k, v); } catch (e) {} }
function lee(k) { try { return localStorage.getItem('alguna-' + k); } catch (e) { return null; } }

var H = { titulo: TITULO, portada: PORTADA, personajes: PERSONAJES, fondos: FONDOS, musica: MUSICA, sonidos: SONIDOS, objetos: OBJETOS, escenas: ESCENAS };
if (!PREVIA) H = ultimaGuardada(H);
var publicado = JSON.stringify(H), PASE = 110054325, pase = false;
H = JSON.parse(publicado);
try { pase = !PREVIA && +sessionStorage.getItem('alguna-pase') === PASE; } catch (e) {}
if (BORRADOR || pase) { try { H = juntaBorrador(JSON.parse(lee('borrador')), H) || H; } catch (e) {} }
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

/* ---------- Estado. Suma los cambios desde el principio, así Atrás siempre acierta ---------- */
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
  if (!auto || !jugando || actual < 0 || !$('menu').hidden) return;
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
    String(d.texto || '').split('\n').forEach(function (l) { g.appendChild(nodo(d.creditos && /^fin$/i.test(l.trim()) ? 'fin' : '', l, 'span')); });
    void g.offsetWidth; g.className = 'on ' + (d.creditos ? 'creditos' : d.grande);
  }

  /* el bocadillo sale siempre. Si nadie habla va vacío, solo con la flecha.
     En la pregunta final y en los créditos queda la flecha sola, sin bocadillo */
  var c = $('caja'), hay = d.texto && !centro;
  c.className = (hay ? '' : d.creditos || d.grande === 'nitido' ? 'sola' : 'vacia') + (d.piensa ? ' piensa' : '') + (d.susurro ? ' susurro' : '');
  if (hay) {
    var q = H.personajes[d.habla] || { nombre: d.habla || '', color: '#fff' };
    $('quien').hidden = !q.nombre;
    var s = nodo('', q.nombre, 'span'); s.style.setProperty('--c', q.color); $('quien').replaceChildren(s);
    escribe(d.texto, atras);
  } else {
    clearInterval(relojTexto); completo = true; $('quien').hidden = true; $('texto').textContent = ''; programaAuto();
    espera(atras ? 0 : 650, function () { if (actual === n) c.classList.add('lista'); });
  }
  $('b-atras').style.visibility = n ? '' : 'hidden';
  adelanta(n); pintaMando();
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
  cierraMando(); $('b-seguir').hidden = !hay; $('portada').classList.remove('fuera'); $('menu').hidden = true;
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
  if (!$('codigo').hidden || !$('todo').hidden || ev.target.tagName === 'INPUT' || ev.target.tagName === 'SELECT') { if (ev.key === 'Escape') $('codigo').hidden = true; return; }
  if (ev.key === 'Escape') { if (!$('menu').hidden) cierraMenu(); else if (jugando) abreMenu(); return; }
  if (!jugando || !$('menu').hidden) return;
  if (ev.key === 'ArrowRight' || ((ev.key === ' ' || ev.key === 'Enter') && ev.target.tagName !== 'BUTTON')) { ev.preventDefault(); if (!ev.repeat) sigue(); }
  if (ev.key === 'ArrowLeft') ve(actual - 1);
});
function cambiada() { return escribeHistoria(H) !== escribeHistoria(JSON.parse(publicado)); }
function pintaAviso() {
  var av = $('aviso'), si = (BORRADOR || pase) && !PREVIA && cambiada();
  if (!av) { av = nodo(''); av.id = 'aviso'; document.body.appendChild(av); }
  av.textContent = 'Cambios sin guardar, solo los ves tú'; av.hidden = !si;
}

/* ---------- Administrador dentro de la película ---------- */
var cancion = 'no', ajuste = '';
var AJUSTES = [['volumen', 'Volumen', 100, 1], ['cruce', 'Mezcla al dar la vuelta', 8, .1], ['entrada', 'Entrada suave', 8, .1], ['salida', 'Salida suave', 8, .1]];
/* suma de comprobación del código, para no dejarlo escrito aquí */
function cuenta(t) { var n = 5381; for (var i = 0; i < t.length; i++) n = (Math.imul(n, 33) ^ t.charCodeAt(i)) >>> 0; return n; }
function pideAdmin() {
  cierraMenu(); clearTimeout(relojAuto);
  if (pase) return abreMando();
  $('codigo').hidden = false; $('c-mal').textContent = ''; $('c-num').value = ''; $('c-num').focus();
}
$('codigo').querySelector('form').onsubmit = function (ev) {
  ev.preventDefault();
  if (cuenta($('c-num').value.trim()) !== PASE) { $('c-mal').textContent = 'Ese código no es. Prueba otra vez.'; $('c-num').select(); return; }
  pase = true; try { sessionStorage.setItem('alguna-pase', PASE); } catch (e) {}
  $('codigo').hidden = true; $('b-admin').hidden = false;
  try { var b = juntaBorrador(JSON.parse(lee('borrador')), JSON.parse(publicado)); if (b) { callaCancion(); pasaDatos(b); musicaAhora(); } } catch (e) {}
  abreMando();
};
$('c-no').onclick = function () { $('codigo').hidden = true; if (jugando && completo) programaAuto(); };
$('m-admin').onclick = $('b-admin').onclick = pideAdmin; $('b-admin').hidden = !pase;

function apunta() {
  if (cambiada()) guarda('borrador', JSON.stringify({ datos: H, base: escribeHistoria(JSON.parse(publicado)) }));
  else try { localStorage.removeItem('alguna-borrador'); } catch (e) {}
  pintaAviso();
}
/* cambia toda la historia y repinta la diapositiva en la que estamos */
function pasaDatos(datos) {
  var id = D[actual] && D[actual].id; H = datos; ordena(); pintaPortada(); pintaEscenas(); pintaAviso();
  if (actual < 0) return;
  fondoAhora = null; ponObjetos([], {});
  if (jugando) ve(Math.max(0, busca(id)), true); else actual = Math.max(0, busca(id));
}
function suenaCancion(desde) {
  if (!H.musica[cancion]) return;
  SONIDO.abre(); abierto = true; if (pista) pista.para(0);
  nombrePista = cancion; var esta = pista = new SONIDO.Pista('musica', SONIDO.libre(H.musica[cancion], desde), function () { if (pista === esta) callaCancion(); }).toca(1, desde);
}
function callaCancion() { if (pista) pista.para(0); pista = null; nombrePista = 'no'; }
var suenaAhora = function () { return pista && nombrePista === cancion && pista.va() ? pista : null; };
/* se llama en cada diapositiva para seguir a la canción que suena */
function pintaMando(fuerza) {
  if ($('mando').hidden) return;
  if (nombrePista !== 'no' && H.musica[nombrePista]) cancion = nombrePista;
  if (!H.musica[cancion]) cancion = Object.keys(H.musica)[0];
  if (!fuerza && ajuste === cancion) return; ajuste = cancion;
  var s = $('d-cancion'), z = $('d-ajustes'), q = H.musica[cancion]; s.replaceChildren(); z.replaceChildren(); $('d-trozo').replaceChildren();
  Object.keys(H.musica).forEach(function (k) { var o = nodo('', H.musica[k].archivo.replace(/\.\w+$/, ''), 'option'); o.value = k; s.appendChild(o); }); s.value = cancion;
  SONIDO.Trozo($('d-trozo'), { m: q, cambia: apunta, suena: suenaCancion, para: callaCancion, pista: suenaAhora });
  AJUSTES.forEach(function (a) {
    var l = nodo('', '', 'label'), o = nodo('', '', 'output'), r = document.createElement('input');
    r.type = 'range'; r.min = 0; r.max = a[2]; r.step = a[3]; r.value = q[a[0]] || 0; o.textContent = r.value + (a[0] === 'volumen' ? '' : ' s');
    r.oninput = function () { q[a[0]] = +r.value; o.textContent = r.value + (a[0] === 'volumen' ? '' : ' s'); var p = suenaAhora(); if (p) p.cambia(q); apunta(); };
    l.append(nodo('', a[1], 'span'), o, r); z.appendChild(l);
  });
}
function abreMando() { $('mando').hidden = false; pintaMando(true); }
/* vuelve a la música que toca en la película o en la portada */
function musicaAhora() { var e = jugando ? estado(actual) : { musica: H.portada.musica || 'no', volumen: H.portada.volumen === undefined ? 90 : H.portada.volumen }; ponMusica(e.musica, e.volumen, true); }
function cierraMando() { if ($('mando').hidden) return; $('mando').hidden = true; $('d-trozo').replaceChildren(); ajuste = ''; musicaAhora(); if (jugando && completo) programaAuto(); }
$('d-cancion').onchange = function () { cancion = this.value; suenaCancion(); pintaMando(true); };
$('d-cierra').onclick = cierraMando;

/* el administrador completo se abre encima, sin salir de la película */
function abreTodo(donde) {
  if (pista) pista.para(0); pista = null; nombrePista = 'no'; ponAmbiente(''); suena(''); clearTimeout(relojAuto);
  var f = document.createElement('iframe'); f.title = 'Administrador'; f.allow = 'autoplay'; f.src = 'admin.html?dentro#' + donde; $('todo').replaceChildren(f); $('todo').hidden = false; $('aviso').hidden = true;
}
$('d-guardar').onclick = function () { apunta(); abreTodo('guardar:' + cancion); };
$('d-todo').onclick = function () { apunta(); abreTodo('escenas:' + (D[actual] ? D[actual].id : '')); };
window.addEventListener('message', function (ev) {
  var f = $('todo').querySelector('iframe'); if (!f || ev.source !== f.contentWindow || !ev.data || ev.data.alguna !== 'vuelve') return;
  $('todo').hidden = true; $('todo').replaceChildren();
  if (ev.data.guardado) publicado = JSON.stringify(ev.data.datos);
  pasaDatos(ev.data.datos); musicaAhora(); pintaMando(true);
});
pintaAviso();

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
