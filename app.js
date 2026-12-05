/* EuroTrip 2027 · gastos compartidos entre Rodrigo, Mariana y Matías (Firebase), checklist compartido y "¿quién sos?".
   Las cuentas se llevan POR MONEDA (€, £, US$, $): lo pagado en euros se compensa en euros, etc. Sin tipos de cambio. */
const VERSION = '1.0.1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const p2 = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const hoy = () => iso(new Date());
const sumarDias = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fechaTxt = f => { const d = new Date(f + 'T12:00:00'); return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`; };
const r2 = n => Math.round((+n || 0) * 100) / 100;
const parseMonto = s => { s = String(s ?? '').trim().replace(/[€£$\s]|US/g, ''); if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(',', '.'); const n = Number(s); return isFinite(n) ? n : NaN; };
const MON = { EUR: '€', GBP: '£', USD: 'US$', ARS: '$' };
const NOM_MON = { EUR: 'Euros', GBP: 'Libras', USD: 'Dólares', ARS: 'Pesos' };
const fmt = (n, m) => `${MON[m] || ''} ${(+n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const VIAJEROS = (window.CONFIG && CONFIG.viajeros) || ['Rodrigo', 'Mariana', 'Matías'];
const CATS = [['comida', '🍝', 'Comida'], ['transporte', '🚇', 'Transporte'], ['entradas', '🎟️', 'Entradas'], ['alojamiento', '🏨', 'Alojamiento'], ['compras', '🛍️', 'Compras'], ['super', '🛒', 'Súper'], ['otros', '✳️', 'Otros']];
const catDe = k => CATS.find(c => c[0] === k) || CATS[CATS.length - 1];

/* dónde están cada día (del itinerario) y qué moneda se usa */
const TRAMOS = [['2027-01-24', '2027-01-25', 'Buenos Aires', 'ARS'], ['2027-01-26', '2027-01-28', 'Barcelona', 'EUR'], ['2027-01-29', '2027-01-31', 'Roma', 'EUR'],
  ['2027-02-01', '2027-02-01', 'Venecia', 'EUR'], ['2027-02-02', '2027-02-02', 'Venecia → París', 'EUR'], ['2027-02-03', '2027-02-05', 'París', 'EUR'],
  ['2027-02-06', '2027-02-07', 'Londres', 'GBP'], ['2027-02-08', '2027-02-09', 'Barcelona', 'EUR'], ['2027-02-10', '2027-02-10', 'Vuelta a casa', 'ARS']];
const tramo = f => TRAMOS.find(t => f >= t[0] && f <= t[1]);
const ciudad = f => (tramo(f) || [])[2] || 'Antes del viaje';
const monedaDe = f => (tramo(f) || [])[3] || 'EUR';
const INICIO = '2027-01-24', FIN = '2027-02-10';

/* lo que ya se pagó antes del viaje, dividido entre los tres (sólo informativo: no entra en "quién le pasa a quién") */
const PREVIOS = [
  ['Aerolíneas Resistencia ↔ Aeroparque (cada uno)', 208739.90 * 3, 'ARS', 'transporte'],
  ['LEVEL Buenos Aires ↔ Barcelona', 3074.10, 'USD', 'transporte'],
  ['Vueling Barcelona → Roma', 137.97, 'EUR', 'transporte'],
  ['Italo Roma → Venecia', 104.28, 'EUR', 'transporte'],
  ['easyJet Venecia → París', 133.47, 'EUR', 'transporte'],
  ['Eurostar París → Londres', 189, 'EUR', 'transporte'],
  ['Vueling Londres → Barcelona', 102.09, 'GBP', 'transporte'],
  ['Hotel Monti First (Roma)', 384.90, 'USD', 'alojamiento'],
  ['Locanda Casa Querini (Venecia)', 162.89, 'USD', 'alojamiento'],
  ['Hotel Riviera Opera Cadet (París)', 463.60, 'EUR', 'alojamiento'],
  ['Morgan Hotel (Londres)', 427.68, 'USD', 'alojamiento'],
  ['Sercotel Amister (Barcelona, cierre)', 174.36, 'USD', 'alojamiento'],
];

/* ---------------- datos: nube (Firebase) o local (para probar) ---------------- */
const DATOS = { gastos: [], pases: [], checklist: [], extras: [] };
let FB = null, MODO = 'local', LISTO = false;
const nubeConfigurada = () => window.CONFIG && CONFIG.firebase && CONFIG.firebase.apiKey && CONFIG.firebase.apiKey !== 'PEGAR_AQUI';
const leerLocal = c => { try { return JSON.parse(localStorage.getItem('et_' + c) || '{}'); } catch (e) { return {}; } };
const guardarLocal = (c, o) => { localStorage.setItem('et_' + c, JSON.stringify(o)); if (c in DATOS) { DATOS[c] = Object.entries(o).map(([id, d]) => ({ id, ...d })); pintar(); } };
function suscribir(col) {
  if (MODO === 'local') { DATOS[col] = Object.entries(leerLocal(col)).map(([id, d]) => ({ id, ...d })); return; }
  FB.fs.onSnapshot(FB.fs.collection(FB.db, col), snap => { DATOS[col] = snap.docs.map(d => ({ id: d.id, ...d.data() })); pintar(); },
    e => toast('No se pudo leer la nube: ' + e.message));
}
async function alta(col, data) {
  if (MODO === 'local') { const o = leerLocal(col), id = 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); o[id] = data; guardarLocal(col, o); return id; }
  return (await FB.fs.addDoc(FB.fs.collection(FB.db, col), data)).id;
}
async function cambiar(col, id, data) {
  if (MODO === 'local') { const o = leerLocal(col); o[id] = { ...(o[id] || {}), ...data }; guardarLocal(col, o); return; }
  await FB.fs.setDoc(FB.fs.doc(FB.db, col, id), data, { merge: true });
}
async function borrar(col, id) {
  if (MODO === 'local') { const o = leerLocal(col); delete o[id]; guardarLocal(col, o); return; }
  await FB.fs.deleteDoc(FB.fs.doc(FB.db, col, id));
}
async function leerUno(col, id) {
  if (MODO === 'local') { const o = leerLocal(col); return o[id] ? { id, ...o[id] } : null; }
  const s = await FB.fs.getDoc(FB.fs.doc(FB.db, col, id)); return s.exists() ? { id: s.id, ...s.data() } : null;
}
async function iniciarNube() {
  const [app, auth, fs] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')]);
  const ap = app.initializeApp(CONFIG.firebase);
  const db = fs.initializeFirestore(ap, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });   // anda sin señal
  FB = { auth: auth.getAuth(ap), db, fs: { ...fs, ...auth } };
}

/* ---------------- ¿quién sos? ---------------- */
const quien = () => { const q = localStorage.getItem('et_quien'); return VIAJEROS.includes(q) ? q : ''; };
function pintarQuien() { const c = $('#quienChip'), q = quien(); c.hidden = !q; c.innerHTML = `Sos <b>${esc(q)}</b> ▾`; }
function elegirQuien(alElegir) {
  abrirModal('¿Quién sos?', `<div class="elegir" style="margin:0 auto"><p class="mini" style="margin-top:0">Se elige una sola vez en este celular (después se cambia tocando tu nombre arriba).</p>
    ${VIAJEROS.map(n => `<button class="socio" data-soy="${esc(n)}">${esc(n)}</button>`).join('')}</div>`, []);
  $$('[data-soy]').forEach(b => b.onclick = () => { localStorage.setItem('et_quien', b.dataset.soy); cerrarModal(); pintarQuien(); pintar(); toast('¡Hola, ' + b.dataset.soy + '! ✈'); alElegir && alElegir(); });
}
$('#quienChip').onclick = () => elegirQuien();

/* ---------------- cuentas ---------------- */
// saldo por persona y moneda: + le deben, − debe
function saldos(gastos, pases) {
  const s = {};
  const suma = (m, n, v) => { s[m] = s[m] || Object.fromEntries(VIAJEROS.map(x => [x, 0])); s[m][n] = r2((s[m][n] || 0) + v); };
  for (const g of gastos) {
    const entre = (g.entre || VIAJEROS).filter(x => VIAJEROS.includes(x)); if (!entre.length) continue;
    suma(g.moneda, g.pago, +g.monto);
    const parte = +g.monto / entre.length; entre.forEach(n => suma(g.moneda, n, -parte));
  }
  for (const p of pases || []) { suma(p.moneda, p.de, +p.monto); suma(p.moneda, p.a, -p.monto); }
  return s;
}
// quién le pasa a quién (la menor cantidad de pases)
function pasesSugeridos(s) {
  const out = [];
  for (const [m, por] of Object.entries(s)) {
    const deu = Object.entries(por).filter(([, v]) => v < -0.009).map(([n, v]) => ({ n, v: -v })).sort((a, b) => b.v - a.v);
    const acr = Object.entries(por).filter(([, v]) => v > 0.009).map(([n, v]) => ({ n, v })).sort((a, b) => b.v - a.v);
    let i = 0, j = 0;
    while (i < deu.length && j < acr.length) {
      const x = r2(Math.min(deu[i].v, acr[j].v));
      if (x >= 0.01) out.push({ de: deu[i].n, a: acr[j].n, monto: x, moneda: m });
      deu[i].v = r2(deu[i].v - x); acr[j].v = r2(acr[j].v - x);
      if (deu[i].v < 0.01) i++; if (acr[j].v < 0.01) j++;
    }
  }
  return out;
}
function totalesPorMoneda(gastos) { const t = {}; gastos.forEach(g => { t[g.moneda] = r2((t[g.moneda] || 0) + +g.monto); }); return t; }
const ordenMon = ['EUR', 'GBP', 'USD', 'ARS'];
const totHTML = t => { const ks = ordenMon.filter(m => t[m]); return ks.length ? `<div class="tot-row">${ks.map(m => `<div class="tot"><small>${NOM_MON[m]}</small><b>${fmt(t[m], m)}</b></div>`).join('')}</div>` : '<div class="vacio">Sin gastos.</div>'; };

/* ---------------- pantalla de gastos ---------------- */
let DIA = null, VISTA = 'dia';
function diaInicial() { const h = hoy(); return h < INICIO ? INICIO : h > FIN ? FIN : h; }
function pintar() {
  if (!LISTO) return;
  pintarChecklist();
  const box = $('#gastosApp'); if (!box) return;
  if (!quien()) { box.innerHTML = `<div class="card login"><p class="eyebrow" style="color:var(--gold)">Gastos compartidos</p><p>Antes de empezar, elegí quién sos.</p><button class="btn pri" id="gQuien">Elegir</button></div>`; $('#gQuien').onclick = () => elegirQuien(); return; }
  DIA = DIA || diaInicial();
  const aviso = MODO === 'local' ? '<div class="aviso-modo">Modo prueba: los gastos quedan sólo en este celular hasta configurar Firebase (ver LEEME).</div>' : '';
  const chips = `<div class="vista-chips">${[['dia', 'Cierre del día'], ['viaje', 'Todo el viaje'], ['previos', 'Pagado antes']].map(([k, t]) => `<button class="vchip ${VISTA === k ? 'act' : ''}" data-vista="${k}">${t}</button>`).join('')}</div>`;
  box.innerHTML = aviso + chips + (VISTA === 'dia' ? vistaDia() : VISTA === 'viaje' ? vistaViaje() : vistaPrevios()) + '<button class="fab" id="gNuevo">＋ Gasto</button>';
  $$('[data-vista]').forEach(b => b.onclick = () => { VISTA = b.dataset.vista; pintar(); });
  $('#gNuevo').onclick = () => formGasto();
  $$('[data-g]').forEach(r => r.onclick = () => formGasto(DATOS.gastos.find(g => g.id === r.dataset.g)));
  if ($('#dAnt')) { $('#dAnt').onclick = () => { DIA = sumarDias(DIA, -1); pintar(); }; $('#dSig').onclick = () => { DIA = sumarDias(DIA, 1); pintar(); }; $('#dHoy').onchange = e => { if (e.target.value) { DIA = e.target.value; pintar(); } }; }
  $$('[data-pase]').forEach(b => b.onclick = () => anotarPase(JSON.parse(b.dataset.pase)));
  $$('[data-pid]').forEach(r => r.onclick = () => borrarPase(DATOS.pases.find(p => p.id === r.dataset.pid)));
}
function filaGasto(g, conFecha) {
  const c = catDe(g.categoria), entre = g.entre || VIAJEROS;
  return `<div class="gasto" data-g="${g.id}"><div class="cat">${c[1]}</div><div class="m"><b>${esc(g.concepto || c[2])}</b>
    <small>${conFecha ? fechaTxt(g.fecha) + ' · ' : ''}pagó ${esc(g.pago)}${entre.length === VIAJEROS.length ? ' · entre los 3' : ' · entre ' + entre.map(esc).join(' y ')}${g.foto_id ? ' · 📷' : ''}</small></div>
    <span class="monto">${fmt(g.monto, g.moneda)}</span></div>`;
}
function tablaPersonas(gastos) {
  const mons = ordenMon.filter(m => gastos.some(g => g.moneda === m));
  if (!mons.length) return '';
  return mons.map(m => {
    const gm = gastos.filter(g => g.moneda === m);
    const pago = n => gm.filter(g => g.pago === n).reduce((s, g) => s + +g.monto, 0);
    const toca = n => gm.reduce((s, g) => { const e = g.entre || VIAJEROS; return s + (e.includes(n) ? +g.monto / e.length : 0); }, 0);
    return `<table class="persona-tab" style="margin-bottom:10px"><tr><th>${NOM_MON[m]}</th><th>Pagó</th><th>Le tocaba</th><th>Diferencia</th></tr>
      ${VIAJEROS.map(n => { const d = r2(pago(n) - toca(n)); return `<tr><td>${esc(n)}</td><td>${fmt(pago(n), m)}</td><td>${fmt(toca(n), m)}</td><td class="${d > 0.009 ? 'pos' : d < -0.009 ? 'neg' : ''}">${d > 0.009 ? '+' : d < -0.009 ? '−' : ''}${fmt(Math.abs(d), m)}</td></tr>`; }).join('')}</table>`;
  }).join('');
}
function barrasCat(gastos) {
  const m = ordenMon.find(x => gastos.some(g => g.moneda === x)); if (!m) return '';
  const gm = gastos.filter(g => g.moneda === m), tot = gm.reduce((s, g) => s + +g.monto, 0) || 1;
  const por = CATS.map(c => [c, gm.filter(g => (g.categoria || 'otros') === c[0]).reduce((s, g) => s + +g.monto, 0)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
  return por.map(([c, v]) => `<div class="barra-cat"><span class="n">${c[1]} ${c[2]}</span><span class="b"><i style="width:${Math.round(v / tot * 100)}%"></i></span><span class="v">${fmt(v, m)}</span></div>`).join('');
}
function vistaDia() {
  const gs = DATOS.gastos.filter(g => g.fecha === DIA).sort((a, b) => (a.creado || '').localeCompare(b.creado || ''));
  const sug = pasesSugeridos(saldos(gs, []));
  return `<div class="dia-nav"><button class="btn" id="dAnt">◀</button><div class="dia-txt"><b>${fechaTxt(DIA)}</b><span>${esc(ciudad(DIA).toUpperCase())}</span></div><button class="btn" id="dSig">▶</button></div>
    <div style="text-align:center;margin:-6px 0 12px"><input type="date" id="dHoy" value="${DIA}" style="border:1px solid var(--line);border-radius:10px;padding:5px 8px;background:var(--card);font:13px 'Inter'"></div>
    <div class="card"><h3 class="ct">Gastado este día</h3>${totHTML(totalesPorMoneda(gs))}${barrasCat(gs)}</div>
    ${gs.length ? `<div class="card"><h3 class="ct">Cada uno</h3>${tablaPersonas(gs)}
      ${sug.length ? `<p class="mini" style="margin:4px 0 0">Para quedar a mano sólo con lo de hoy:</p>${sug.map(p => `<div class="pase"><div class="t">${esc(p.de)} le pasa <b>${fmt(p.monto, p.moneda)}</b> a ${esc(p.a)}</div></div>`).join('')}
        <p class="mini">Lo de todos los días se suma en <b>Todo el viaje</b>, donde se anota cuando se pasan la plata.</p>` : '<div class="ok-box">✔ Hoy quedaron a mano.</div>'}</div>` : ''}
    <div class="card"><h3 class="ct">Gastos (${gs.length})</h3>${gs.map(g => filaGasto(g)).join('') || '<div class="vacio">Todavía no hay gastos este día. Tocá "＋ Gasto".</div>'}</div>`;
}
function vistaViaje() {
  const gs = DATOS.gastos, s = saldos(gs, DATOS.pases), sug = pasesSugeridos(s);
  const porDia = [...new Set(gs.map(g => g.fecha))].sort().reverse();
  return `<div class="card"><h3 class="ct">Cuentas del viaje</h3>
      ${sug.length ? sug.map(p => `<div class="pase"><div class="t">${esc(p.de)} le pasa <b>${fmt(p.monto, p.moneda)}</b> a ${esc(p.a)}</div><button class="btn chico" data-pase='${esc(JSON.stringify(p))}'>✔ Ya se lo pasó</button></div>`).join('')
        : '<div class="ok-box">✔ Están a mano: nadie le debe a nadie.</div>'}
      <p class="mini">Las cuentas se llevan por moneda: lo de euros se paga en euros, lo de libras en libras.</p></div>
    <div class="card"><h3 class="ct">Gastado en el viaje</h3>${totHTML(totalesPorMoneda(gs))}${tablaPersonas(gs)}</div>
    ${DATOS.pases.length ? `<div class="card"><h3 class="ct">Plata que se pasaron</h3>${DATOS.pases.slice().sort((a, b) => (b.creado || '').localeCompare(a.creado || '')).map(p => `<div class="gasto" data-pid="${p.id}"><div class="cat">💸</div><div class="m"><b>${esc(p.de)} → ${esc(p.a)}</b><small>${fechaTxt(p.fecha)} · anotó ${esc(p.creado_por || '')}</small></div><span class="monto">${fmt(p.monto, p.moneda)}</span></div>`).join('')}</div>` : ''}
    <div class="card"><h3 class="ct">Todos los gastos</h3>${porDia.map(f => `<div class="mini" style="margin-top:8px;font-weight:700;color:var(--teal)">${fechaTxt(f).toUpperCase()} · ${esc(ciudad(f))}</div>${gs.filter(g => g.fecha === f).map(g => filaGasto(g)).join('')}`).join('') || '<div class="vacio">Todavía no hay gastos.</div>'}</div>`;
}
function vistaPrevios() {
  const t = {}; PREVIOS.forEach(([, v, m]) => { t[m] = r2((t[m] || 0) + v); });
  return `<div class="card"><h3 class="ct">Pagado antes del viaje</h3><p class="mini" style="margin-top:0">Ya está dividido entre los tres: no entra en las cuentas de quién le pasa a quién.</p>
      ${totHTML(t)}
      <table class="persona-tab"><tr><th>Cada uno</th><th></th></tr>${ordenMon.filter(m => t[m]).map(m => `<tr><td>${NOM_MON[m]}</td><td>${fmt(t[m] / 3, m)}</td></tr>`).join('')}</table></div>
    <div class="card"><h3 class="ct">Detalle</h3>${PREVIOS.map(([c, v, m, cat]) => `<div class="gasto" style="cursor:default"><div class="cat">${catDe(cat)[1]}</div><div class="m"><b>${esc(c)}</b><small>c/u ${fmt(v / 3, m)}</small></div><span class="monto">${fmt(v, m)}</span></div>`).join('')}
      <p class="mini">Falta: hotel de Barcelona de la llegada y hotel del domingo 24/01 en Buenos Aires. Cuando los paguen, cárguenlos como gasto con la fecha de la estadía.</p></div>`;
}

/* ---------------- cargar / modificar un gasto ---------------- */
function formGasto(g = null) {
  const f0 = g ? g.fecha : (VISTA === 'dia' && DIA ? DIA : diaInicial());
  const v = g || { fecha: f0, moneda: monedaDe(f0), pago: quien(), entre: [...VIAJEROS], categoria: 'comida' };
  let mon = v.moneda, cat = v.categoria || 'otros', pago = v.pago, entre = [...(v.entre || VIAJEROS)];
  abrirModal(g ? 'Gasto' : 'Nuevo gasto', `
    <div class="dos"><div class="campo"><label>Monto</label><input id="fMonto" class="grande" inputmode="decimal" placeholder="0,00" value="${g ? String(g.monto).replace('.', ',') : ''}"></div>
      <div class="campo"><label>Moneda</label><div class="opciones" id="fMon">${ordenMon.map(m => `<button type="button" class="op ${m === mon ? 'act' : ''}" data-m="${m}">${MON[m]}</button>`).join('')}</div></div></div>
    <div class="campo"><label>¿Qué fue?</label><input id="fConc" maxlength="80" placeholder="Ej. cena en Trastevere" value="${esc(v.concepto || '')}"></div>
    <div class="campo"><label>Categoría</label><div class="opciones" id="fCat">${CATS.map(c => `<button type="button" class="op ${c[0] === cat ? 'act' : ''}" data-c="${c[0]}">${c[1]} ${c[2]}</button>`).join('')}</div></div>
    <div class="campo"><label>¿Quién pagó?</label><div class="opciones" id="fPago">${VIAJEROS.map(n => `<button type="button" class="op ${n === pago ? 'act' : ''}" data-p="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>
    <div class="campo"><label>¿Entre quiénes se divide?</label><div class="opciones" id="fEntre">${VIAJEROS.map(n => `<button type="button" class="op ${entre.includes(n) ? 'act' : ''}" data-e="${esc(n)}">${esc(n)}</button>`).join('')}</div>
      <div class="mini" id="fParte" style="margin-top:6px"></div></div>
    <div class="campo"><label>Día</label><input type="date" id="fFecha" value="${v.fecha}"></div>
    <div class="campo"><label>Foto del ticket (opcional)</label><input type="file" id="fFoto" accept="image/*"><div id="fFotoVer"></div></div>
    <div class="err" id="mErr"></div>`,
    [...(g ? [{ t: 'Borrar', c: 'rojo', izq: true, f: async () => { if (!confirm('¿Borrar este gasto?')) return; if (g.foto_id) await borrar('fotos', g.foto_id).catch(() => {}); await borrar('gastos', g.id); cerrarModal(); toast('Gasto borrado'); } }] : []),
     { t: 'Cancelar', f: () => cerrarModal() },
     { t: 'Guardar', c: 'oro', f: async () => {
       const monto = parseMonto($('#fMonto').value);
       if (!(monto > 0)) { $('#mErr').textContent = 'Poné el monto.'; $('#fMonto').focus(); return; }
       if (!entre.length) { $('#mErr').textContent = 'Elegí entre quiénes se divide.'; return; }
       const fecha = $('#fFecha').value || hoy();
       const data = { monto: r2(monto), moneda: mon, concepto: $('#fConc').value.trim(), categoria: cat, pago, entre: VIAJEROS.filter(n => entre.includes(n)), fecha, ciudad: ciudad(fecha),
         actualizado: new Date().toISOString(), actualizado_por: quien() };
       const file = $('#fFoto').files[0]; let foto = null;
       if (file) { try { foto = await achicarFoto(file); } catch (e) { $('#mErr').textContent = e.message; return; } }
       let id = g && g.id;
       if (g) await cambiar('gastos', g.id, data); else id = await alta('gastos', { ...data, creado: new Date().toISOString(), creado_por: quien() });
       if (foto) { const fid = await alta('fotos', { gasto_id: id, data: foto, creado: new Date().toISOString() }); await cambiar('gastos', id, { foto_id: fid }); if (g && g.foto_id) await borrar('fotos', g.foto_id).catch(() => {}); }
       cerrarModal(); DIA = fecha; if (VISTA === 'previos') VISTA = 'dia'; pintar(); toast(g ? 'Gasto guardado' : `Anotado: ${fmt(monto, mon)}`);
     } }]);
  const parte = () => { const m = parseMonto($('#fMonto').value); $('#fParte').textContent = m > 0 && entre.length ? `${fmt(m / entre.length, mon)} cada uno` : ''; };
  $$('#fMon [data-m]').forEach(b => b.onclick = () => { mon = b.dataset.m; $$('#fMon .op').forEach(x => x.classList.toggle('act', x === b)); parte(); });
  $$('#fCat [data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; $$('#fCat .op').forEach(x => x.classList.toggle('act', x === b)); });
  $$('#fPago [data-p]').forEach(b => b.onclick = () => { pago = b.dataset.p; $$('#fPago .op').forEach(x => x.classList.toggle('act', x === b)); });
  $$('#fEntre [data-e]').forEach(b => b.onclick = () => { const n = b.dataset.e; entre = entre.includes(n) ? entre.filter(x => x !== n) : [...entre, n]; b.classList.toggle('act', entre.includes(n)); parte(); });
  $('#fMonto').oninput = parte; parte();
  $('#fFecha').onchange = e => { if (!g && e.target.value) { mon = monedaDe(e.target.value); $$('#fMon .op').forEach(x => x.classList.toggle('act', x.dataset.m === mon)); parte(); } };
  if (g && g.foto_id) leerUno('fotos', g.foto_id).then(f => { if (f && $('#fFotoVer')) $('#fFotoVer').innerHTML = `<img class="foto-comp" src="${f.data}" alt="Ticket">`; }).catch(() => {});
  if (!g) setTimeout(() => $('#fMonto') && $('#fMonto').focus(), 80);
}
async function achicarFoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('Esa imagen no se puede abrir')); i.src = url; });
    let max = 1200, q = 0.7, data = '';
    for (let k = 0; k < 6; k++) {
      const e = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * e); cv.height = Math.round(img.height * e);
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
      data = cv.toDataURL('image/jpeg', q); if (data.length < 800000) break; max = Math.round(max * 0.8); q = Math.max(0.5, q - 0.06);
    }
    return data;
  } finally { URL.revokeObjectURL(url); }
}
function anotarPase(p) {
  abrirModal('Anotar que se pasaron la plata', `<div class="pase"><div class="t">${esc(p.de)} le pasa <b>${fmt(p.monto, p.moneda)}</b> a ${esc(p.a)}</div></div>
    <div class="campo"><label>Monto que se pasó</label><input id="pMonto" inputmode="decimal" value="${String(p.monto).replace('.', ',')}"></div><div class="err" id="mErr"></div>`,
  [{ t: 'Cancelar', f: () => cerrarModal() }, { t: '✔ Listo', c: 'oro', f: async () => {
    const m = parseMonto($('#pMonto').value); if (!(m > 0)) { $('#mErr').textContent = 'Poné el monto.'; return; }
    await alta('pases', { de: p.de, a: p.a, monto: r2(m), moneda: p.moneda, fecha: hoy(), creado: new Date().toISOString(), creado_por: quien() });
    cerrarModal(); toast('Anotado ✔');
  } }]);
}
function borrarPase(p) {
  if (!p) return;
  abrirModal('¿Borrar este pase?', `<p>${esc(p.de)} → ${esc(p.a)} · <b>${fmt(p.monto, p.moneda)}</b></p><p class="mini">Borralo sólo si se anotó por error.</p>`,
    [{ t: 'Cancelar', f: () => cerrarModal() }, { t: 'Borrar', c: 'rojo', f: async () => { await borrar('pases', p.id); cerrarModal(); toast('Borrado'); } }]);
}

/* ---------------- checklist compartido ---------------- */
let CHK_ENLAZADO = false;
function pintarChecklist() {
  const est = (DATOS.checklist.find(d => d.id === 'estado') || {});
  $$('#tab-checklist .check-item input[type=checkbox]').forEach(cb => { if (!cb.dataset.extra && cb.id in est) cb.checked = !!est[cb.id]; });
  const box = $('#checkExtras');
  if (box) {
    box.innerHTML = `<h3>Agregado por ustedes</h3>${DATOS.extras.slice().sort((a, b) => (a.creado || '').localeCompare(b.creado || '')).map(x =>
      `<div class="check-item"><input type="checkbox" id="x_${x.id}" data-extra="${x.id}" ${x.hecho ? 'checked' : ''}><label for="x_${x.id}">${esc(x.texto)} <span class="mini">· ${esc(x.creado_por || '')}</span></label><button class="btn chico" data-xdel="${x.id}" style="margin-left:auto">✕</button></div>`).join('')}
      <div class="check-add"><input id="xNuevo" maxlength="120" placeholder="Agregar algo a la lista…"><button class="btn pri chico" id="xAdd">Agregar</button></div>`;
    $$('[data-extra]', box).forEach(cb => cb.onchange = () => cambiar('extras', cb.dataset.extra, { hecho: cb.checked, por: quien() }));
    $$('[data-xdel]', box).forEach(b => b.onclick = () => { if (confirm('¿Sacar de la lista?')) borrar('extras', b.dataset.xdel); });
    const add = async () => { const t = $('#xNuevo').value.trim(); if (!t) return; await alta('extras', { texto: t, hecho: false, creado: new Date().toISOString(), creado_por: quien() }); };
    $('#xAdd').onclick = add; $('#xNuevo').onkeydown = e => { if (e.key === 'Enter') add(); };
  }
  if (!CHK_ENLAZADO) {
    CHK_ENLAZADO = true;
    $$('#tab-checklist .check-item input[type=checkbox]').forEach(cb => { if (!cb.dataset.extra) cb.addEventListener('change', () => cambiar('checklist', 'estado', { [cb.id]: cb.checked })); });
  }
}

/* ---------------- solapas, ventana y avisos ---------------- */
$$('nav.tabbar button').forEach(btn => btn.addEventListener('click', () => {
  $$('nav.tabbar button').forEach(b => b.classList.remove('active')); $$('.tab-panel').forEach(p => p.classList.remove('active'));
  btn.classList.add('active'); $('#tab-' + btn.dataset.tab).classList.add('active'); window.scrollTo(0, 0);
  if (btn.dataset.tab === 'gastos' && LISTO && !quien()) elegirQuien();
}));
function toast(m) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
function abrirModal(tit, cuerpo, botones) {
  $('#mTit').textContent = tit; $('#mCuerpo').innerHTML = cuerpo; const pie = $('#mPie'); pie.innerHTML = ''; pie.hidden = !botones.length;
  botones.forEach(b => { const el = document.createElement('button'); el.type = 'button'; el.className = 'btn ' + (b.c || ''); el.textContent = b.t; if (b.izq) el.style.marginRight = 'auto';
    el.onclick = async () => { el.disabled = true; try { await b.f(); } catch (e) { const er = $('#mErr'); if (er) er.textContent = 'No se pudo: ' + e.message; else toast(e.message); } finally { el.disabled = false; } }; pie.appendChild(el); });
  $('#modal').hidden = false;
}
function cerrarModal() { $('#modal').hidden = true; $('#mCuerpo').innerHTML = ''; }
$('#mX').onclick = cerrarModal;
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') cerrarModal(); });

/* ---------------- arranque ---------------- */
function pantallaLogin(msg = '') {
  $('#gastosApp').innerHTML = `<div class="card login"><p class="eyebrow" style="color:var(--gold)">Gastos compartidos</p>
    <p>Entrá con la cuenta de Google del viaje (la misma para los tres).</p><button class="btn pri" id="gLogin">Entrar con Google</button><div class="err">${esc(msg)}</div></div>`;
  $('#gLogin').onclick = async () => {
    // (1.0.1) siempre con la ventanita de Google: el "ir y volver" (redirect) no anda cuando la app está en github.io
    const prov = new FB.fs.GoogleAuthProvider(); prov.setCustomParameters({ prompt: 'select_account' });
    try { await FB.fs.signInWithPopup(FB.auth, prov); }
    catch (e) {
      const c = e.code || '';
      if (c === 'auth/popup-blocked') { pantallaLogin('El navegador bloqueó la ventanita de Google: permití las ventanas emergentes para esta página y tocá de nuevo.'); return; }
      if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') { pantallaLogin('Se cerró la ventanita antes de terminar. Tocá de nuevo.'); return; }
      if (c === 'auth/unauthorized-domain') { pantallaLogin('Falta agregar ' + location.hostname + ' en Firebase → Authentication → Settings → Dominios autorizados.'); return; }
      pantallaLogin('No se pudo entrar: ' + (c || e.message));
    }
  };
}
let SUSCRITO = false;
function arrancar() {
  LISTO = true;
  if (!SUSCRITO) { SUSCRITO = true; ['gastos', 'pases', 'checklist', 'extras'].forEach(suscribir); }
  pintarQuien(); pintar();
}
(async () => {
  if (!nubeConfigurada()) { MODO = 'local'; arrancar(); return; }
  MODO = 'nube';
  try { await iniciarNube(); } catch (e) { $('#gastosApp').innerHTML = `<div class="card">Sin conexión para entrar por primera vez. Probá de nuevo con internet.</div>`; return; }
  FB.fs.getRedirectResult(FB.auth).catch(e => pantallaLogin('No se pudo entrar: ' + (e.code || e.message)));
  FB.fs.onAuthStateChanged(FB.auth, async u => {
    if (!u) { LISTO = false; pantallaLogin(); return; }
    const ok = (CONFIG.emails || []).map(x => x.toLowerCase());
    if (ok.length && !ok.includes((u.email || '').toLowerCase())) { await FB.fs.signOut(FB.auth); pantallaLogin('Esa cuenta no es la del viaje (' + u.email + ').'); return; }
    arrancar();
  });
})();
window.addEventListener('online', () => toast('Volvió la conexión: se sube lo que cargaron'));
