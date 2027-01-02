/* Núcleo: utilidades de formato y fechas, estado (S y ui), guardado local y datos de ejemplo. */
const KEY = 'plata.v1';
/* mientras render() arma la página nada cambia: los cálculos de deudas se revisan una sola vez (1 por revisar, 2 revisados; deudas.js) */
let CALMA = 0;
const $ = s => document.querySelector(s);
/* diseño de computador desde 860 px de ancho (igual que en styles.css) */
const DESK_MQ = window.matchMedia('(min-width:860px)');
const isDesk = () => DESK_MQ.matches;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf = new Intl.NumberFormat('es-CO', {maximumFractionDigits:0});
/* toda la plata va en miles cerrados, al mostrarla y al anotarla (pedido de Yeferson, 1 ene): sube al mil siguiente solo desde 800; con menos, baja.
   1.800 es 2.000 y 1.750 es 1.000. Lo ya guardado no se toca: conserva su valor exacto por dentro y solo se ve redondo */
const redondo = n => { const a = Math.round(Math.abs(n || 0)), v = (Math.floor(a / 1000) + (a % 1000 >= 800 ? 1 : 0)) * 1000; return v ? (n < 0 ? -v : v) : 0; };
/* lo escrito contra un tope que por dentro puede tener pesos sueltos: si es el total que se ve, vale el total exacto, para que no quede un resto */
const justo = (v, tope) => v && v === redondo(tope) ? tope : v;
const money = (x, sign) => { const n = redondo(x); return (sign && n > 0 ? '+' : n < 0 ? '−' : '') + '$\u00a0' + nf.format(Math.abs(n)); }; /* espacio duro: el signo nunca queda solo en otra línea */
/* valores calculados (promedios, ideales, proyecciones, por día): la misma regla, pero uno muy pequeño se dice en vez de salir en cero */
const aprox = (n, sign) => n && !redondo(n) ? 'menos de ' + money(1000) : money(n, sign);
/* valores en pesos: se leen sin puntos y se muestran con separador de miles mientras se escriben */
const soloCifras = v => parseInt(String(v || '').replace(/\D/g, ''), 10) || 0, cifra = v => redondo(v) ? nf.format(Math.abs(redondo(v))) : '';
/* lee un campo (o un texto) en miles cerrados. Un campo que salió lleno con un valor viejo de pesos sueltos (pesosVal) lo conserva si no se cambió */
const leerPesos = x => { const el = x && x.nodeType === 1 ? x : null, n = soloCifras(el ? el.value : x), ex = el ? +el.dataset.exacto || 0 : 0; return ex && n === redondo(ex) ? ex : redondo(n); };
const pesosVal = v => 'value="' + cifra(v) + '"' + (v && v !== redondo(v) ? ' data-exacto="' + Math.abs(Math.round(v)) + '"' : '');
const pesosCampo = el => { const n = soloCifras(el.value); el.value = n ? nf.format(n) : ''; el.dataset.pesos = ''; return leerPesos(el); };
/* al salir del campo, o con Enter, lo escrito queda en miles cerrados y se avisa. Si se iba a guardar, ese toque no guarda: primero se ve cómo quedó */
let PESOS_T = 0;
function pesosCierra(el){
  const n = soloCifras(el.value), v = redondo(n); if (n === v) return false;
  el.value = cifra(v); el.dispatchEvent(new Event('input', { bubbles:true })); PESOS_T = Date.now();
  toast(v ? 'Quedó en ' + money(v) + '. Solo se usan valores cerrados de ' + money(1000) : 'El valor más pequeño es ' + money(1000), 3400); return true;
}
document.addEventListener('focusout', e => { if (e.target.dataset && e.target.dataset.pesos !== undefined) pesosCierra(e.target); });
window.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset && e.target.dataset.pesos !== undefined && pesosCierra(e.target)) { e.preventDefault(); e.stopPropagation(); } }, true);
window.addEventListener('click', e => { if (Date.now() - PESOS_T < 500 && e.target.closest && e.target.closest('#sheet .btn.block,#sheet .btn.accent,#sheet [type=submit]')) { PESOS_T = 0; e.preventDefault(); e.stopPropagation(); } }, true);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now() + Math.random().toString(36).slice(2));
/* los meses, siempre con mayúscula inicial (pedido de Yeferson, 29 dic) */
const MES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const diaMes = d => d.getDate() + ' ' + MES[d.getMonth()];
const DIAL = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const MESL = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
/* los planes creados antes guardan el mes en minúscula: se muestra con mayúscula sin cambiar lo guardado */

/* preferencias pequeñas de este dispositivo (avisos vistos, conversación del chat) */
const lsGet = k => { try { return localStorage.getItem('caudal.' + k) || ''; } catch (_) { return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem('caudal.' + k, v); } catch (_) {} };
let storageOk = true;
let S = load();
let ui = { view:'inicio', offset:0, statsType:'gasto', open:new Set(), accFilter:null, delArm:false };

function load(){
  try { const raw = localStorage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && s.transactions) return s; } }
  catch(e){ storageOk = false; }
  return makeDemo();
}
function save(){
  PCACHE = null;
  billsAutoMatch();
  try { localStorage.setItem(KEY, JSON.stringify(S)); storageOk = true; }
  catch(e){ storageOk = false; }
  afterSave();
}

function makeDemo(){
  const s = JSON.parse(JSON.stringify(SEED));
  s.demo = true; s.transactions = []; s.budgets = {};
  const byName = n => s.categories.find(c => c.name.toLowerCase() === n.toLowerCase());
  const acc = n => (s.accounts.find(a => a.name.includes(n)) || s.accounts[0] || {}).id;
  const cash = acc('Efectivo'), bank = acc('Cuenta principal'), save1 = acc('Ahorro');
  let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const pick = a => a[Math.floor(rnd() * a.length)];
  const plan = [
    ['Comida', ['Almuerzo oficina','Almuerzo','Desayuno','Corrientazo'], 12000, 32000, 0.7, cash],
    ['Snacks', ['Café','Paletas oficina','Empanada'], 3000, 9000, 0.35, cash],
    ['Carne', ['Carnicería','Pollo y carne'], 35000, 70000, 0.08, bank],
    ['Marcando', ['Mercado D1','Mercado Ara','Plaza'], 60000, 180000, 0.12, bank],
    ['Gasolina', ['Tanqueo moto','Bomba Terpel'], 22000, 32000, 0.14, bank],
    ['SITP', ['Recarga TuLlave'], 10000, 20000, 0.06, cash],
    ['Uber, taxi etc', ['Uber','DiDi'], 9000, 26000, 0.05, bank],
    ['Bebida', ['Cervezas','Gaseosa'], 8000, 40000, 0.07, cash],
    ['Fundamental', ['Concentrado','Veterinaria'], 40000, 95000, 0.03, bank]
  ];
  const today = new Date(); today.setHours(12);
  const sd = s.settings.startDay || 1;
  for (let back = 0; back < 150; back++) {
    const d = new Date(today); d.setDate(d.getDate() - back);
    const ds = iso(d);
    if (d.getDate() === sd) {
      const sal = byName('Salario'); if (sal) s.transactions.push({id:uid(), type:'ingreso', amount:4000000, date:ds, ts:+d, accountId:bank, categoryId:sal.id, note:'Nómina (ejemplo)'});
      if (save1) s.transactions.push({id:uid(), type:'transferencia', amount:600000, date:ds, ts:+d+1, accountId:bank, toAccountId:save1, note:'Ahorro del mes'});
    }
    if (d.getDate() === (sd + 3) % 28 + 1) {
      [['Luz',95000],['Agua',62000],['Internet',50000],['Gas',21000]].forEach(([n,v]) => { const c = byName(n); if (c) s.transactions.push({id:uid(), type:'gasto', amount:v + Math.round(rnd()*8)*1000, date:ds, ts:+d+2, accountId:bank, categoryId:c.id, note:'Pago ' + n.toLowerCase()}); });
      const sub = byName('Suscripciones'); if (sub) s.transactions.push({id:uid(), type:'gasto', amount:16900, date:ds, ts:+d+3, accountId:bank, categoryId:sub.id, note:'Spotify'});
    }
    for (const [n, notes, lo, hi, p, a] of plan) {
      if (rnd() < p) { const c = byName(n); if (!c) continue;
        s.transactions.push({id:uid(), type:'gasto', amount:Math.round((lo + rnd()*(hi-lo))/100)*100, date:ds, ts:+d + Math.round(rnd()*36e6), accountId:a, categoryId:c.id, note:pick(notes)}); }
    }
  }
  const setB = (n, v) => { const c = byName(n); if (c) s.budgets[c.id] = v; };
  setB('Mercado y casa', 900000); setB('Ocio', 700000); setB('Transporte', 150000); setB('Servicios', 300000); setB('Jhon', 150000); setB('Salario', 4000000);
  if (cash) s.transactions.push({id:uid(), type:'ajuste', amount:350000, date:iso(new Date(today.getTime() - 150*864e5)), ts:0, accountId:cash, note:'Saldo inicial'});
  if (save1) s.transactions.push({id:uid(), type:'ajuste', amount:2500000, date:iso(new Date(today.getTime() - 150*864e5)), ts:0, accountId:save1, note:'Saldo inicial'});
  const bill = (n, due, lead, est) => { const c = byName(n); if (c) (s.bills = s.bills || []).push({ id:uid(), name:n, categoryId:c.id, accountId:bank, dueDay:due, lead, estimate:est, cycles:{}, active:true }); };
  bill('Luz', 20, 2, 98000); bill('Agua', 16, 3, 64000); bill('Internet', 5, 2, 50000); bill('Gas', 22, 2, 23000);
  const sp = byName('Suscripciones'); if (sp) s.bills.push({ id:uid(), name:'Spotify', categoryId:sp.id, accountId:bank, dueDay:14, lead:0, estimate:16900, cycles:{}, active:true, auto:true, desde:(() => { const x = new Date(); const d = new Date(x.getFullYear(), x.getMonth(), 14); if (d < x) d.setMonth(d.getMonth() + 1); return iso(d); })() });
  sortTx(s);
  return s;
}
/* listas que versiones antiguas o respaldos pueden no traer */
function completarEstado(s){ s.budgets = s.budgets || {}; s.inbox = s.inbox || []; s.bills = s.bills || []; s.recurring = s.recurring || []; s.cardMap = s.cardMap || {}; s.categories = s.categories || []; if (sinSubGasto(s)) s.sinSub = true;
  /* la base guarda la posición de cuentas y categorías como número entero: si alguna quedó con decimales, se renumera sin cambiar el orden */
  for (const l of [s.accounts || [], s.categories]) if (l.some(x => (x.order || 0) % 1)) l.slice().sort((a, b) => (a.order || 0) - (b.order || 0)).forEach((x, k) => { x.order = k + 1; });
  return s; }
function sortTx(s){ s.transactions.sort((a, b) => b.date.localeCompare(a.date) || (b.ts||0) - (a.ts||0)); }
