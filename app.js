/* EuroTrip 2027 · gastos compartidos entre Rodrigo, Mariana y Matías (Firebase), checklist compartido y "¿quién sos?".
   Las cuentas se llevan POR MONEDA (€, £, US$, $): lo pagado en euros se compensa en euros, etc. Sin tipos de cambio. */
const VERSION = '1.1.0';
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
const DATOS = { gastos: [], pases: [], checklist: [], extras: [], vuelos: [], hospedajes: [], documentos: [], partes: [] };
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
  pintarChecklist(); pintarVuelos(); pintarHosp(); pintarDocs(); pintarFaltan();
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
      <div class="campo"><label>Moneda</label><div class="opciones" id="fMon">${ordenMon.map(m => `<button type="button" class="opc ${m === mon ? 'act' : ''}" data-m="${m}">${MON[m]}</button>`).join('')}</div></div></div>
    <div class="campo"><label>¿Qué fue?</label><input id="fConc" maxlength="80" placeholder="Ej. cena en Trastevere" value="${esc(v.concepto || '')}"></div>
    <div class="campo"><label>Categoría</label><div class="opciones" id="fCat">${CATS.map(c => `<button type="button" class="opc ${c[0] === cat ? 'act' : ''}" data-c="${c[0]}">${c[1]} ${c[2]}</button>`).join('')}</div></div>
    <div class="campo"><label>¿Quién pagó?</label><div class="opciones" id="fPago">${VIAJEROS.map(n => `<button type="button" class="opc ${n === pago ? 'act' : ''}" data-p="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>
    <div class="campo"><label>¿Entre quiénes se divide?</label><div class="opciones" id="fEntre">${VIAJEROS.map(n => `<button type="button" class="opc ${entre.includes(n) ? 'act' : ''}" data-e="${esc(n)}">${esc(n)}</button>`).join('')}</div>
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
  $$('#fMon [data-m]').forEach(b => b.onclick = () => { mon = b.dataset.m; $$('#fMon .opc').forEach(x => x.classList.toggle('act', x === b)); parte(); });
  $$('#fCat [data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; $$('#fCat .opc').forEach(x => x.classList.toggle('act', x === b)); });
  $$('#fPago [data-p]').forEach(b => b.onclick = () => { pago = b.dataset.p; $$('#fPago .opc').forEach(x => x.classList.toggle('act', x === b)); });
  $$('#fEntre [data-e]').forEach(b => b.onclick = () => { const n = b.dataset.e; entre = entre.includes(n) ? entre.filter(x => x !== n) : [...entre, n]; b.classList.toggle('act', entre.includes(n)); parte(); });
  $('#fMonto').oninput = parte; parte();
  $('#fFecha').onchange = e => { if (!g && e.target.value) { mon = monedaDe(e.target.value); $$('#fMon .opc').forEach(x => x.classList.toggle('act', x.dataset.m === mon)); parte(); } };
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
  $$('#tab-mas .check-item input[type=checkbox]').forEach(cb => { if (!cb.dataset.extra && cb.id in est) cb.checked = !!est[cb.id]; });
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
    $$('#tab-mas .check-item input[type=checkbox]').forEach(cb => { if (!cb.dataset.extra) cb.addEventListener('change', () => cambiar('checklist', 'estado', { [cb.id]: cb.checked })); });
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

/* ================= VUELOS, HOSPEDAJES Y DOCUMENTOS (1.1.0) =================
   Se guardan en Firebase (protegido con la cuenta del viaje) y se pueden editar. La primera vez se cargan solos. */
const SEM_VUELOS = [
  ['v01', { tipo: 'avion', empresa: 'Aerolíneas Argentinas AR1741', codigo: 'FQSIAC', desde: 'RES', desde_nom: 'Resistencia', hasta: 'AEP', hasta_nom: 'Aeroparque', fecha: '2027-01-24', sale: '15:25', llega: '16:55', detalles: 'Avión: Embraer E90\nCabina: Turista', nota: '' }],
  ['v02', { tipo: 'avion', empresa: 'LEVEL', codigo: 'J379Y', desde: 'EZE', desde_nom: 'Buenos Aires', hasta: 'BCN', hasta_nom: 'Barcelona', fecha: '2027-01-25', sale: '11:55', llega: '04:25', llega_fecha: '2027-01-26', detalles: '', nota: 'Vuelo de noche: llegan el martes 26 muy temprano a Barcelona.' }],
  ['v03', { tipo: 'avion', empresa: 'Vueling VY6000', codigo: 'PGWTKV', desde: 'BCN', desde_nom: 'Barcelona', hasta: 'FCO', hasta_nom: 'Roma Fiumicino', fecha: '2027-01-29', sale: '07:15', llega: '09:05', detalles: 'Tarifa: Fly Light\nTipo: Directo', nota: 'Vueling cambió el horario original (07:10 → 09:00) por este.' }],
  ['v04', { tipo: 'tren', empresa: 'Italo · Treno 8924', codigo: 'VKRIFX', desde: 'ROM', desde_nom: 'Roma Termini', hasta: 'VCE', hasta_nom: 'Venezia S. Lucia', fecha: '2027-02-01', sale: '06:50', llega: '10:55', detalles: 'Coche / asientos: Coche 7 · asientos 1, 2, 3\nAmbiente: Smart', nota: 'Ambiente Smart: el equipaje tiene que entrar en 75×53×30 cm. Embarque hasta 2 min antes. Pagado: 104,28 €.' }],
  ['v05', { tipo: 'avion', empresa: 'easyJet EJU4950', codigo: 'KCZ426P', desde: 'VCE', desde_nom: 'Venecia Marco Polo', hasta: 'ORY', hasta_nom: 'París Orly', fecha: '2027-02-02', sale: '20:00', llega: '21:50', detalles: 'Equipaje abre: 18:00\nEquipaje cierra: 19:20', nota: 'Salir hacia el aeropuerto ~17:30. Pagado: 133,47 € (Visa).' }],
  ['v06', { tipo: 'tren', empresa: 'Eurostar', codigo: 'CJ23C4', desde: 'PAR', desde_nom: 'Gare du Nord', hasta: 'LON', hasta_nom: 'St Pancras Intl', fecha: '2027-02-06', sale: '07:12', llega: '08:30', detalles: 'Duración: 2h 18m (Londres tiene 1 hora menos)', nota: 'Llegar 45–60 min antes por el control de pasaportes.' }],
  ['v07', { tipo: 'avion', empresa: 'Vueling VY7601', codigo: 'NM5YMT', desde: 'LGW', desde_nom: 'Londres Gatwick', hasta: 'BCN', hasta_nom: 'Barcelona', fecha: '2027-02-08', sale: '09:00', llega: '12:10', detalles: 'Tarifa: Fly Light\nTipo: Directo', nota: '' }],
  ['v08', { tipo: 'avion', empresa: 'LEVEL', codigo: 'J379Y', desde: 'BCN', desde_nom: 'Barcelona', hasta: 'EZE', hasta_nom: 'Buenos Aires', fecha: '2027-02-10', sale: '00:30', llega: '10:10', detalles: '', nota: 'Sale pasada la medianoche del lunes 9: estar en el aeropuerto el 9 antes de las 22:00.' }],
  ['v09', { tipo: 'avion', empresa: 'Aerolíneas Argentinas AR1744', codigo: 'FQSIAC', desde: 'AEP', desde_nom: 'Aeroparque', hasta: 'RES', hasta_nom: 'Resistencia', fecha: '2027-02-10', sale: '18:15', llega: '19:50', detalles: 'Avión: Embraer E90\nCabina: Turista', nota: '' }],
];
const SEM_HOSP = [
  ['h01', { nombre: '', ciudad: 'Buenos Aires', direccion: '', entrada: '2027-01-24', entrada_hora: '', salida: '2027-01-25', salida_hora: '', habitacion: '', precio: '', codigo: '', nota: 'Pendiente: noche del domingo 24 antes del vuelo a Barcelona.', pendiente: true }],
  ['h02', { nombre: '', ciudad: 'Barcelona (llegada)', direccion: '', entrada: '2027-01-26', entrada_hora: '', salida: '2027-01-29', salida_hora: '', habitacion: '', precio: '', codigo: '', nota: 'Pendiente de reservar. Salida el viernes 29 temprano (vuelo 07:15).', pendiente: true }],
  ['h03', { nombre: 'Monti First', ciudad: 'Roma', direccion: 'Via della Consulta, 1b, Roma', entrada: '2027-01-29', entrada_hora: '14:00', salida: '2027-02-01', salida_hora: '11:00', habitacion: 'Habitación triple', precio: 'US$ 384,90 (total)', codigo: '', nota: 'El lunes 1/02 salen 06:50 en el Italo desde Roma Termini.' }],
  ['h04', { nombre: 'Locanda Casa Querini', ciudad: 'Venecia', direccion: 'Campo San Giovanni Novo 4388, Castello, 30122 Venecia', entrada: '2027-02-01', entrada_hora: '13:00–14:00', salida: '2027-02-02', salida_hora: '08:00–10:30', habitacion: 'Doble Familiar, 3 adultos', precio: 'US$ 162,89 (total)', codigo: '', nota: '' }],
  ['h05', { nombre: 'Hotel Riviera Opera Cadet', ciudad: 'París', direccion: '6 Rue de Turgot, 75009 París', telefono: '+33 1 48 78 57 24', entrada: '2027-02-02', entrada_hora: '15:00–00:00', salida: '2027-02-06', salida_hora: 'hasta 12:00', habitacion: 'Habitación triple', precio: '€ 463,60 (Booking)', codigo: '', nota: 'WiFi gratis, sin parking. Llegan 21:50 a Orly.' }],
  ['h06', { nombre: 'Morgan Hotel', ciudad: 'Londres', direccion: '24 Bloomsbury Street, Londres', entrada: '2027-02-06', entrada_hora: '14:00', salida: '2027-02-08', salida_hora: '11:00', habitacion: 'Habitación triple', precio: 'US$ 427,68 (total)', codigo: '', nota: 'El lunes 8 vuelan desde Gatwick 09:00.' }],
  ['h07', { nombre: 'Sercotel Amister Art Hotel', ciudad: 'Barcelona (cierre)', direccion: 'Avinguda de Roma, 93, Eixample, 08029 Barcelona', entrada: '2027-02-08', entrada_hora: 'desde 14:00', salida: '2027-02-09', salida_hora: 'hasta 12:00', habitacion: 'Doble clásica con cama supletoria, 3 adultos', precio: 'US$ 174,36 (total)', codigo: '', nota: 'El vuelo de vuelta sale 00:30 del 10: estar en el aeropuerto antes de las 22:00 del 9.' }],
];
async function sembrar() {
  try {
    if (MODO === 'local') { if (localStorage.getItem('et_sembrado')) return; }
    else { const s = await FB.fs.getDocFromServer(FB.fs.doc(FB.db, 'config', 'semilla')); if (s.exists()) return; }
    for (const [id, d] of SEM_VUELOS) await cambiar('vuelos', id, { ...d, creado: new Date().toISOString() });
    for (const [id, d] of SEM_HOSP) await cambiar('hospedajes', id, { ...d, creado: new Date().toISOString() });
    if (MODO === 'local') localStorage.setItem('et_sembrado', '1'); else await cambiar('config', 'semilla', { fecha: new Date().toISOString(), por: quien() || '' });
  } catch (e) { /* sin señal: se intenta la próxima vez */ }
}
const ordenV = (a, b) => (a.fecha || '').localeCompare(b.fecha || '') || (a.sale || '').localeCompare(b.sale || '');
const ahoraTxt = () => { const d = new Date(); return `${iso(d)} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const fechaLarga = f => { const d = new Date(f + 'T12:00:00'); return `${['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`; };
function pintarFaltan() {
  const el = $('#faltan'); if (!el) return;
  const d = Math.round((new Date(INICIO + 'T12:00:00') - new Date(hoy() + 'T12:00:00')) / 86400000);
  el.textContent = d > 1 ? `· faltan ${d} días ✈` : d === 1 ? '· ¡mañana viajan! ✈' : d === 0 ? '· ¡hoy viajan! ✈' : '';
}
function pintarVuelos() {
  const box = $('#vuelosApp'); if (!box || !LISTO) return;
  const vs = DATOS.vuelos.slice().sort(ordenV), ya = ahoraTxt();
  const prox = vs.find(v => `${v.llega_fecha || v.fecha} ${v.llega || '23:59'}` >= ya);
  box.innerHTML = vs.map(v => {
    const pasado = `${v.llega_fecha || v.fecha} ${v.llega || '23:59'}` < ya, esProx = prox && v.id === prox.id;
    const det = String(v.detalles || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf(':'); return i > 0 ? [l.slice(0, i), l.slice(i + 1).trim()] : ['', l]; });
    const nEmb = DATOS.documentos.filter(d => d.vuelo_id === v.id).length;
    return `<div class="bpass ${pasado ? 'pasado' : ''}">
      <div class="bpass-head"><span class="op">${esc(v.empresa || '')}</span><span>${v.codigo ? `<span class="bpass-code">${esc(v.codigo)}</span>` : ''}<button class="lapiz" data-ev="${v.id}" title="Modificar">✏️</button></span></div>
      ${esProx ? '<div class="prox">PRÓXIMO</div>' : ''}
      <div class="bpass-body">
        <div class="bpass-route"><div class="bpass-city"><div class="code">${esc(v.desde || '')}</div><div class="name">${esc(v.desde_nom || '')}</div></div>
          <div class="bpass-plane">${v.tipo === 'tren' ? '🚆' : '✈'}</div>
          <div class="bpass-city right"><div class="code">${esc(v.hasta || '')}</div><div class="name">${esc(v.hasta_nom || '')}</div></div></div>
        <div class="bpass-perf"></div>
        <div class="bpass-detail">
          <div><span class="lbl">Fecha</span><span class="val">${v.fecha ? fechaLarga(v.fecha) : '—'}</span></div>
          <div><span class="lbl">Horario</span><span class="val">${esc(v.sale || '')} → ${esc(v.llega || '')}${v.llega_fecha && v.llega_fecha !== v.fecha ? ` <small>(${fechaTxt(v.llega_fecha)})</small>` : ''}</span></div>
          ${det.map(([k, x]) => `<div><span class="lbl">${esc(k || 'Dato')}</span><span class="val">${esc(x)}</span></div>`).join('')}
        </div>
        ${nEmb ? `<button class="btn chico" data-embarques="${v.id}" style="margin:0 0 12px">🎫 Tarjetas de embarque (${nEmb})</button>` : ''}
      </div>
      ${v.nota ? `<p class="bpass-note">${esc(v.nota)}</p>` : ''}</div>`;
  }).join('') + '<button class="btn" id="vAgregar" style="width:100%">＋ Agregar vuelo o tren</button>';
  $$('[data-ev]', box).forEach(b => b.onclick = () => formVuelo(DATOS.vuelos.find(v => v.id === b.dataset.ev)));
  $$('[data-embarques]', box).forEach(b => b.onclick = () => { FILTRO_DOC = { persona: 'Todos', vuelo: b.dataset.embarques }; irTab('docs'); });
  $('#vAgregar').onclick = () => formVuelo();
}
function campoH(id, lab, val, tipo = 'text', extra = '') { return `<div class="campo"><label for="${id}">${lab}</label><input id="${id}" type="${tipo}" value="${esc(val ?? '')}" ${extra}></div>`; }
function formVuelo(v = null) {
  const x = v || { tipo: 'avion', fecha: '', detalles: '' };
  abrirModal(v ? 'Modificar ' + (x.tipo === 'tren' ? 'tren' : 'vuelo') : 'Agregar vuelo o tren', `
    <div class="campo"><label>Tipo</label><div class="opciones" id="vTipo">${[['avion', '✈ Avión'], ['tren', '🚆 Tren']].map(([k, t]) => `<button type="button" class="opc ${x.tipo === k ? 'act' : ''}" data-t="${k}">${t}</button>`).join('')}</div></div>
    <div class="dos">${campoH('vEmp', 'Empresa y número', x.empresa, 'text', 'placeholder="Ej. Vueling VY6000"')}${campoH('vCod', 'Código de reserva', x.codigo)}</div>
    <div class="dos">${campoH('vDes', 'Sale de (código)', x.desde, 'text', 'placeholder="BCN" maxlength="5"')}${campoH('vDesN', 'Nombre', x.desde_nom)}</div>
    <div class="dos">${campoH('vHas', 'Llega a (código)', x.hasta, 'text', 'placeholder="FCO" maxlength="5"')}${campoH('vHasN', 'Nombre', x.hasta_nom)}</div>
    <div class="dos">${campoH('vFecha', 'Día de salida', x.fecha, 'date')}${campoH('vSale', 'Sale', x.sale, 'time')}</div>
    <div class="dos">${campoH('vLlega', 'Llega', x.llega, 'time')}${campoH('vLlegaF', 'Día de llegada (si es otro)', x.llega_fecha, 'date')}</div>
    <div class="campo"><label for="vDet">Otros datos (uno por renglón, "Dato: valor")</label><textarea id="vDet" rows="3" placeholder="Tarifa: Fly Light&#10;Asientos: 12A, 12B, 12C">${esc(x.detalles || '')}</textarea></div>
    <div class="campo"><label for="vNota">Nota</label><textarea id="vNota" rows="2">${esc(x.nota || '')}</textarea></div>
    <div class="err" id="mErr"></div>`,
  [...(v ? [{ t: 'Borrar', c: 'rojo', izq: true, f: async () => { if (!confirm('¿Borrar este ' + (x.tipo === 'tren' ? 'tren' : 'vuelo') + '?')) return; await borrar('vuelos', v.id); cerrarModal(); toast('Borrado'); } }] : []),
   { t: 'Cancelar', f: () => cerrarModal() },
   { t: 'Guardar', c: 'oro', f: async () => {
     const d = { tipo: $('#vTipo .opc.act').dataset.t, empresa: $('#vEmp').value.trim(), codigo: $('#vCod').value.trim().toUpperCase(), desde: $('#vDes').value.trim().toUpperCase(), desde_nom: $('#vDesN').value.trim(),
       hasta: $('#vHas').value.trim().toUpperCase(), hasta_nom: $('#vHasN').value.trim(), fecha: $('#vFecha').value, sale: $('#vSale').value, llega: $('#vLlega').value,
       llega_fecha: $('#vLlegaF').value && $('#vLlegaF').value !== $('#vFecha').value ? $('#vLlegaF').value : '', detalles: $('#vDet').value.trim(), nota: $('#vNota').value.trim(),
       actualizado: new Date().toISOString(), actualizado_por: quien() };
     if (!d.empresa) { $('#mErr').textContent = 'Poné la empresa (ej. Vueling VY6000).'; return; }
     if (!d.fecha) { $('#mErr').textContent = 'Poné el día de salida.'; return; }
     if (v) await cambiar('vuelos', v.id, d); else await alta('vuelos', { ...d, creado: new Date().toISOString() });
     cerrarModal(); toast(v ? 'Guardado: lo ven los tres' : 'Agregado');
   } }]);
  $$('#vTipo .opc').forEach(b => b.onclick = () => $$('#vTipo .opc').forEach(z => z.classList.toggle('act', z === b)));
}
const noches = h => h.entrada && h.salida ? Math.round((new Date(h.salida + 'T12:00:00') - new Date(h.entrada + 'T12:00:00')) / 86400000) : 0;
function pintarHosp() {
  const box = $('#hospApp'); if (!box || !LISTO) return;
  const hs = DATOS.hospedajes.slice().sort((a, b) => (a.entrada || '').localeCompare(b.entrada || '')), h0 = hoy();
  box.innerHTML = hs.map(h => {
    const n = noches(h), ahora = h.entrada <= h0 && h0 < h.salida;
    const maps = h.direccion ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((h.nombre ? h.nombre + ', ' : '') + h.direccion)}` : '';
    return `<div class="stay-card hosp ${h.pendiente ? 'pend' : ''}">
      <button class="lapiz" data-eh="${h.id}" title="Modificar" style="position:absolute;right:10px;top:10px">✏️</button>
      <p class="stay-eyebrow">${esc(h.ciudad || '')}${n ? ` · ${n} ${n === 1 ? 'noche' : 'noches'}` : ''}${ahora ? ' · <b style="color:#fff">ESTÁN ACÁ</b>' : ''}</p>
      <p class="stay-name">${h.pendiente && !h.nombre ? 'Falta reservar' : esc(h.nombre || '—')}</p>
      ${h.direccion ? `<p class="stay-addr">📍 ${esc(h.direccion)}${h.habitacion ? ' — ' + esc(h.habitacion) : ''}</p>` : (h.habitacion ? `<p class="stay-addr">${esc(h.habitacion)}</p>` : '')}
      <div class="stay-inout">
        <div><span class="k">Entrada</span><span class="v">${h.entrada ? fechaTxt(h.entrada) : '—'}${h.entrada_hora ? ' · ' + esc(h.entrada_hora) : ''}</span></div>
        <div><span class="k">Salida</span><span class="v">${h.salida ? fechaTxt(h.salida) : '—'}${h.salida_hora ? ' · ' + esc(h.salida_hora) : ''}</span></div>
      </div>
      ${h.precio || h.codigo || h.telefono ? `<p class="stay-extra">${[h.precio, h.codigo ? 'Reserva ' + h.codigo : '', h.telefono ? '☎ ' + h.telefono : ''].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
      ${h.nota ? `<p class="stay-extra">${esc(h.nota)}</p>` : ''}
      <div class="hosp-acc">${maps ? `<a class="btn chico" href="${maps}" target="_blank" rel="noopener">🗺 Cómo llegar</a>` : ''}${h.telefono ? `<a class="btn chico" href="tel:${esc(h.telefono.replace(/\s/g, ''))}">☎ Llamar</a>` : ''}</div>
    </div>`;
  }).join('') + '<button class="btn" id="hAgregar" style="width:100%">＋ Agregar hospedaje</button>';
  $$('[data-eh]', box).forEach(b => b.onclick = () => formHosp(DATOS.hospedajes.find(h => h.id === b.dataset.eh)));
  $('#hAgregar').onclick = () => formHosp();
}
function formHosp(h = null) {
  const x = h || {};
  abrirModal(h ? 'Modificar hospedaje' : 'Agregar hospedaje', `
    <div class="dos">${campoH('hNom', 'Nombre del hotel', x.nombre)}${campoH('hCiu', 'Ciudad', x.ciudad)}</div>
    ${campoH('hDir', 'Dirección', x.direccion)}
    <div class="dos">${campoH('hEnt', 'Entrada (día)', x.entrada, 'date')}${campoH('hEntH', 'Hora de entrada', x.entrada_hora, 'text', 'placeholder="14:00"')}</div>
    <div class="dos">${campoH('hSal', 'Salida (día)', x.salida, 'date')}${campoH('hSalH', 'Hora de salida', x.salida_hora, 'text', 'placeholder="11:00"')}</div>
    <div class="dos">${campoH('hHab', 'Habitación', x.habitacion)}${campoH('hPre', 'Precio', x.precio, 'text', 'placeholder="€ 300 (total)"')}</div>
    <div class="dos">${campoH('hCod', 'Código de reserva', x.codigo)}${campoH('hTel', 'Teléfono', x.telefono, 'tel')}</div>
    <div class="campo"><label for="hNota">Nota</label><textarea id="hNota" rows="2">${esc(x.nota || '')}</textarea></div>
    <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" id="hPend" ${x.pendiente ? 'checked' : ''}> Todavía falta reservar</label>
    <div class="err" id="mErr"></div>`,
  [...(h ? [{ t: 'Borrar', c: 'rojo', izq: true, f: async () => { if (!confirm('¿Borrar este hospedaje?')) return; await borrar('hospedajes', h.id); cerrarModal(); toast('Borrado'); } }] : []),
   { t: 'Cancelar', f: () => cerrarModal() },
   { t: 'Guardar', c: 'oro', f: async () => {
     const d = { nombre: $('#hNom').value.trim(), ciudad: $('#hCiu').value.trim(), direccion: $('#hDir').value.trim(), entrada: $('#hEnt').value, entrada_hora: $('#hEntH').value.trim(),
       salida: $('#hSal').value, salida_hora: $('#hSalH').value.trim(), habitacion: $('#hHab').value.trim(), precio: $('#hPre').value.trim(), codigo: $('#hCod').value.trim(),
       telefono: $('#hTel').value.trim(), nota: $('#hNota').value.trim(), pendiente: $('#hPend').checked, actualizado: new Date().toISOString(), actualizado_por: quien() };
     if (!d.ciudad && !d.nombre) { $('#mErr').textContent = 'Poné al menos la ciudad.'; return; }
     if (!d.entrada || !d.salida) { $('#mErr').textContent = 'Poné el día de entrada y de salida.'; return; }
     if (d.salida <= d.entrada) { $('#mErr').textContent = 'La salida tiene que ser después de la entrada.'; return; }
     if (h) await cambiar('hospedajes', h.id, d); else await alta('hospedajes', { ...d, creado: new Date().toISOString() });
     cerrarModal(); toast('Guardado: lo ven los tres');
   } }]);
  $('#hNom').oninput = () => { if ($('#hNom').value.trim()) $('#hPend').checked = false; };
}

/* --- documentos: pasaportes, tarjetas de embarque, seguros… (foto o PDF, en partes de 700 KB porque Firestore acepta hasta 1 MB por documento) --- */
const TIPOS_DOC = [['pasaporte', '🛂', 'Pasaporte'], ['embarque', '🎫', 'Tarjeta de embarque'], ['seguro', '🩺', 'Seguro de viaje'], ['eta', '🇬🇧', 'UK ETA'], ['reserva', '📄', 'Reserva / voucher'], ['otro', '📎', 'Otro']];
const tipoDoc = k => TIPOS_DOC.find(t => t[0] === k) || TIPOS_DOC[TIPOS_DOC.length - 1];
let FILTRO_DOC = { persona: 'Todos', vuelo: '' };
const PARTE = 700000;
function pintarDocs() {
  const box = $('#docsApp'); if (!box || !LISTO) return;
  const f = FILTRO_DOC, vs = DATOS.vuelos.slice().sort(ordenV);
  let ds = DATOS.documentos.filter(d => f.persona === 'Todos' || d.persona === f.persona || d.persona === 'Los tres');
  if (f.vuelo) ds = ds.filter(d => d.vuelo_id === f.vuelo);
  const vNom = id => { const v = DATOS.vuelos.find(x => x.id === id); return v ? `${v.desde}→${v.hasta} · ${fechaTxt(v.fecha)}` : ''; };
  const completo = d => DATOS.partes.filter(p => p.doc_id === d.id).length >= (d.partes || 1);
  box.innerHTML = `<div class="vista-chips">${['Todos', ...VIAJEROS].map(n => `<button class="vchip ${f.persona === n ? 'act' : ''}" data-dp="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    ${f.vuelo ? `<div class="ok-box">Tarjetas de embarque de <b>${esc(vNom(f.vuelo))}</b> · <a href="#" id="dVerTodo">ver todo</a></div>` : ''}
    ${TIPOS_DOC.map(t => { const g = ds.filter(d => (d.tipo || 'otro') === t[0]); if (!g.length) return ''; return `<div class="card"><h3 class="ct">${t[1]} ${t[2]}</h3>
      ${g.sort((a, b) => (a.persona || '').localeCompare(b.persona || '') || (a.creado || '').localeCompare(b.creado || '')).map(d => `<div class="gasto" data-doc="${d.id}"><div class="cat">${d.mime === 'application/pdf' ? '📄' : '🖼️'}</div>
        <div class="m"><b>${esc(d.titulo || t[2])}</b><small>${esc(d.persona || '')}${d.vuelo_id ? ' · ' + esc(vNom(d.vuelo_id)) : ''}${d.vence ? ' · vence ' + esc(fecha2(d.vence)) : ''}${completo(d) ? '' : ' · ⏳ bajando…'}</small></div><span class="monto">Ver ›</span></div>`).join('')}</div>`; }).join('')
      || '<div class="card"><div class="vacio">Todavía no hay documentos cargados. Tocá "＋ Documento" y sacale una foto o elegí el PDF.</div></div>'}
    <p class="mini">Se guardan en la base del viaje (sólo entra la cuenta de Google del viaje) y quedan en el celular para verlos sin señal.</p>
    <button class="fab" id="dNuevo">＋ Documento</button>`;
  $$('[data-dp]', box).forEach(b => b.onclick = () => { FILTRO_DOC = { persona: b.dataset.dp, vuelo: '' }; pintarDocs(); });
  if ($('#dVerTodo')) $('#dVerTodo').onclick = e => { e.preventDefault(); FILTRO_DOC = { persona: 'Todos', vuelo: '' }; pintarDocs(); };
  $$('[data-doc]', box).forEach(r => r.onclick = () => verDoc(DATOS.documentos.find(d => d.id === r.dataset.doc)));
  $('#dNuevo').onclick = () => formDoc();
}
const fecha2 = f => f ? f.split('-').reverse().join('/') : '';
function datosDoc(d) { const ps = DATOS.partes.filter(p => p.doc_id === d.id).sort((a, b) => a.n - b.n); return ps.length >= (d.partes || 1) ? ps.map(p => p.data).join('') : ''; }
function verDoc(d) {
  if (!d) return;
  const data = datosDoc(d), t = tipoDoc(d.tipo);
  abrirModal(d.titulo || t[2], `<p class="mini" style="margin-top:0">${t[1]} ${t[2]} · ${esc(d.persona || '')}${d.vence ? ' · vence ' + esc(fecha2(d.vence)) : ''}${d.nota ? '<br>' + esc(d.nota) : ''}</p>
    ${!data ? '<div class="vacio">Todavía se está bajando (necesita señal la primera vez). Probá en un ratito.</div>'
      : d.mime === 'application/pdf' ? '<div class="acciones"><button class="btn pri" id="dAbrirPdf">📄 Abrir el PDF</button></div>'
      : `<img class="foto-comp" src="${data}" alt="${esc(d.titulo || '')}" style="width:100%">`}`,
  [{ t: 'Borrar', c: 'rojo', izq: true, f: async () => { if (!confirm('¿Borrar este documento?')) return; for (const p of DATOS.partes.filter(p => p.doc_id === d.id)) await borrar('partes', p.id); await borrar('documentos', d.id); cerrarModal(); toast('Borrado'); } },
   { t: 'Modificar', f: () => formDoc(d) }, { t: 'Cerrar', c: 'pri', f: () => cerrarModal() }]);
  if ($('#dAbrirPdf')) $('#dAbrirPdf').onclick = async () => { const b = await (await fetch(data)).blob(); window.open(URL.createObjectURL(b), '_blank'); };
}
async function leerArchivo(file) {
  if (file.type === 'application/pdf') {
    if (file.size > 4500000) throw new Error('El PDF es muy grande (más de 4,5 MB). Sacale una captura de pantalla y subí la foto.');
    return { mime: 'application/pdf', data: await new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => mal(new Error('No se pudo leer el archivo')); r.readAsDataURL(file); }) };
  }
  const url = URL.createObjectURL(file);
  try {   // fotos: se achican pero con buena calidad (para que se lea el código QR de la tarjeta de embarque)
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error('Esa imagen no se puede abrir')); i.src = url; });
    let max = 2000, q = 0.86, data = '';
    for (let k = 0; k < 6; k++) {
      const e = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas');
      cv.width = Math.round(img.width * e); cv.height = Math.round(img.height * e);
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(img, 0, 0, cv.width, cv.height);
      data = cv.toDataURL('image/jpeg', q); if (data.length < 2000000) break; max = Math.round(max * 0.85); q = Math.max(0.6, q - 0.06);
    }
    return { mime: 'image/jpeg', data };
  } finally { URL.revokeObjectURL(url); }
}
function formDoc(d = null) {
  const x = d || { tipo: 'pasaporte', persona: quien() || 'Los tres' };
  const vs = DATOS.vuelos.slice().sort(ordenV);
  abrirModal(d ? 'Modificar documento' : 'Nuevo documento', `
    <div class="campo"><label>¿Qué es?</label><div class="opciones" id="dTipo">${TIPOS_DOC.map(t => `<button type="button" class="opc ${x.tipo === t[0] ? 'act' : ''}" data-t="${t[0]}">${t[1]} ${t[2]}</button>`).join('')}</div></div>
    <div class="campo"><label>¿De quién?</label><div class="opciones" id="dPer">${[...VIAJEROS, 'Los tres'].map(n => `<button type="button" class="opc ${x.persona === n ? 'act' : ''}" data-p="${esc(n)}">${esc(n)}</button>`).join('')}</div></div>
    <div class="campo" id="dVueloBox"><label for="dVuelo">Vuelo o tren</label><select id="dVuelo"><option value="">—</option>${vs.map(v => `<option value="${v.id}" ${x.vuelo_id === v.id ? 'selected' : ''}>${esc(fechaTxt(v.fecha))} · ${esc(v.desde)}→${esc(v.hasta)} · ${esc(v.empresa)}</option>`).join('')}</select></div>
    ${campoH('dTit', 'Nombre (opcional)', x.titulo, 'text', 'placeholder="Ej. Pasaporte Rodrigo, Seguro Assist Card…"')}
    <div class="dos">${campoH('dVence', 'Vence (opcional)', x.vence, 'date')}<div></div></div>
    <div class="campo"><label for="dArch">${d ? 'Cambiar el archivo (opcional)' : 'Foto o PDF'}</label><input type="file" id="dArch" accept="image/*,application/pdf"></div>
    ${campoH('dNota', 'Nota (opcional)', x.nota)}
    <div class="err" id="mErr"></div>`,
  [{ t: 'Cancelar', f: () => cerrarModal() }, { t: 'Guardar', c: 'oro', f: async () => {
    const tipo = $('#dTipo .opc.act').dataset.t, persona = $('#dPer .opc.act').dataset.p, file = $('#dArch').files[0];
    if (!d && !file) { $('#mErr').textContent = 'Sacale una foto o elegí el PDF.'; return; }
    const meta = { tipo, persona, vuelo_id: tipo === 'embarque' ? $('#dVuelo').value : '', titulo: $('#dTit').value.trim() || `${tipoDoc(tipo)[2]} ${persona}`, vence: $('#dVence').value, nota: $('#dNota').value.trim(),
      actualizado: new Date().toISOString(), actualizado_por: quien() };
    let arch = null;
    if (file) { $('#mErr').textContent = 'Preparando el archivo…'; try { arch = await leerArchivo(file); } catch (e) { $('#mErr').textContent = e.message; return; } }
    let id = d && d.id;
    if (arch) { meta.mime = arch.mime; meta.partes = Math.ceil(arch.data.length / PARTE); meta.tam = arch.data.length; }
    if (d) await cambiar('documentos', d.id, meta); else id = await alta('documentos', { ...meta, creado: new Date().toISOString(), creado_por: quien() });
    if (arch) {
      for (const p of DATOS.partes.filter(p => p.doc_id === id)) await borrar('partes', p.id);
      for (let i = 0; i < meta.partes; i++) await cambiar('partes', `${id}_${i}`, { doc_id: id, n: i, data: arch.data.slice(i * PARTE, (i + 1) * PARTE) });
    }
    cerrarModal(); toast('Guardado ✔');
  } }]);
  const vis = () => { $('#dVueloBox').hidden = $('#dTipo .opc.act').dataset.t !== 'embarque'; };
  $$('#dTipo .opc').forEach(b => b.onclick = () => { $$('#dTipo .opc').forEach(z => z.classList.toggle('act', z === b)); vis(); });
  $$('#dPer .opc').forEach(b => b.onclick = () => $$('#dPer .opc').forEach(z => z.classList.toggle('act', z === b)));
  vis();
}
function irTab(t) { const b = $(`nav.tabbar button[data-tab="${t}"]`); if (b) b.click(); pintar(); }

/* ---------------- arranque ---------------- */
function pantallaLogin(msg = '') {
  ['#vuelosApp', '#hospApp', '#gastosApp', '#docsApp'].forEach(sel => { const b = $(sel); if (b) b.innerHTML = `<div class="card login"><p class="eyebrow" style="color:var(--gold)">Datos del viaje</p>
    <p>Entrá con la cuenta de Google del viaje (la misma para los tres).</p><button class="btn pri gLogin">Entrar con Google</button><div class="err">${esc(msg)}</div></div>`; });
  $$('.gLogin').forEach(b => b.onclick = () => entrarGoogle());
}
async function entrarGoogle() {
  {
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
  }
}
let SUSCRITO = false;
function arrancar() {
  LISTO = true;
  if (!SUSCRITO) { SUSCRITO = true; ['gastos', 'pases', 'checklist', 'extras', 'vuelos', 'hospedajes', 'documentos', 'partes'].forEach(suscribir); sembrar(); }
  pintarQuien(); pintar();
}
(async () => {
  if (!nubeConfigurada()) { MODO = 'local'; arrancar(); return; }
  MODO = 'nube';
  try { await iniciarNube(); } catch (e) { ['#vuelosApp', '#hospApp', '#gastosApp', '#docsApp'].forEach(x => { if ($(x)) $(x).innerHTML = `<div class="card">Sin conexión para entrar por primera vez. Probá de nuevo con internet.</div>`; }); return; }
  FB.fs.getRedirectResult(FB.auth).catch(e => pantallaLogin('No se pudo entrar: ' + (e.code || e.message)));
  FB.fs.onAuthStateChanged(FB.auth, async u => {
    if (!u) { LISTO = false; pantallaLogin(); return; }
    const ok = (CONFIG.emails || []).map(x => x.toLowerCase());
    if (ok.length && !ok.includes((u.email || '').toLowerCase())) { await FB.fs.signOut(FB.auth); pantallaLogin('Esa cuenta no es la del viaje (' + u.email + ').'); return; }
    arrancar();
  });
})();
window.addEventListener('online', () => toast('Volvió la conexión: se sube lo que cargaron'));
