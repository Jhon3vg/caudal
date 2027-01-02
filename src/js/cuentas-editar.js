/* ---------- Editar cuentas: dónde guardas la plata ----------
   Solo desde Ajustes › Cuentas y personas (pedido de Yeferson, 2 ene): crear, cambiar el nombre, subcuentas, orden y eliminar.
   Crear y editar van en la misma hoja: nombre, si es tarjeta de crédito (de qué cuenta se paga, día de corte y día de pago) y sus subcuentas.
   El orden se cambia únicamente con las flechas de la lista, nunca dentro de una cuenta. Las cuentas no se agrupan en pantalla: el grupo se
   asigna solo por dentro (grupoAuto), porque la IA y algunos cálculos reconocen el efectivo y el ahorro por él.
   Dividir una cuenta se hace con subcuentas (parentAcc): un solo nivel, y nunca una tarjeta. Ya no se apartan cuentas del disponible ni se mete
   una dentro de otra; las que ya estaban apartadas siguen igual y pueden volver a contar.
   Eliminar una cuenta con historial no pasa sus movimientos a otra: queda inactiva (hidden), sin salir en totales, listas ni registros, y se puede
   volver a activar. Si nada la usa, se borra. Las deudas se manejan en Personas. */
let AE = null;
const usoCuenta = id => S.transactions.filter(t => t.accountId === id || t.toAccountId === id || t.fund === id).length;
/* lo que impide borrar: movimientos, recibos, pagos fijos o una tarjeta que se paga desde ella */
function cuentaEnUso(id){
  const n = usoCuenta(id); if (n) return plural(n, 'movimiento', 'movimientos');
  if ((S.bills || []).some(b => b.accountId === id)) return 'un pago o ingreso fijo';
  if ((S.recurring || []).some(r => r.accountId === id)) return 'un pago fijo';
  if (S.accounts.some(a => a.card && a.card.pocket === id)) return 'una tarjeta que se paga desde ella';
  return '';
}
/* lo que se iría con una cuenta: ella y sus subcuentas */
const cuentaYSubs = id => [accById(id), ...subsDe(id)].filter(Boolean);
/* una tarjeta que se paga desde ella sí la detiene: sin esa cuenta no se sabría de dónde pagarla */
const cuentaTarjeta = id => { const ids = cuentaYSubs(id).map(x => x.id); return S.accounts.find(c => !c.hidden && c.card && ids.includes(c.card.pocket) && !ids.includes(c.id)) || null; };
/* solo se elimina en $ 0 (pedido de Yeferson, 2 ene), ella y cada subcuenta: así nunca desaparece plata, propia o de otros, ni una deuda. Devuelve la primera que no lo está */
const cuentaConPlata = id => { const b = balances(); return cuentaYSubs(id).find(x => redondo(b[x.id] || 0)) || null; };
const mayus1 = t => t[0].toUpperCase() + t.slice(1);
function cuentaPlataTxt(x, id){ const v = balances()[x.id] || 0, que = x.id === id ? '' : 'Su subcuenta ' + esc(x.name) + ': ';
  return que + (v > 0 ? 'tiene <b>' + money(v) + '</b>. Para eliminarla debe quedar en $ 0: pasa esa plata a otra cuenta.' : isCard(x) ? 'debes <b>' + money(-v) + '</b> en ella. Para eliminarla debe quedar en $ 0: págala primero.' : 'está en <b>' + signo(v) + '</b>. Para eliminarla debe quedar en $ 0: pásale plata o cuádrala.'); }
/* pagos e ingresos fijos activos que usan esas cuentas */
function cuentaFijos(id){ const ids = cuentaYSubs(id).map(x => x.id), ya = new Set((S.bills || []).map(b => b.id));
  return (S.bills || []).filter(b => ids.includes(b.accountId) && (esIngFijo(b) ? b.on !== false : b.active !== false)).concat((S.recurring || []).filter(r => ids.includes(r.accountId) && r.active !== false && !ya.has(r.id))); }
/* la elimina: con historial queda inactiva y conserva todo; si nada la usa, se borra. Lo fijo nunca sigue entrando a una cuenta inactiva:
   un pago o ingreso que se registraba solo pasa a avisar, y el rendimiento de la cuenta queda en pausa. Devuelve true si quedó inactiva */
function cuentaRetirar(id){
  const l = cuentaYSubs(id), ids = new Set(l.map(x => x.id)), fijos = cuentaFijos(id); S.accounts.forEach(x => { if (ids.has(x.id)) x.hidden = true; });
  if (ids.has(S.lastAccount)) delete S.lastAccount; const otra = lastAccount();
  for (const b of fijos) { if ((S.recurring || []).includes(b)) b.active = false; else if (esIngFijo(b) && b.clase === 'rend') b.on = false; else { b.auto = false; b.accountId = otra; } }
  const m = mesPlan(), a = Object.fromEntries(Object.entries(m.a).filter(([k]) => !ids.has(k))); if (Object.keys(a).length < Object.keys(m.a).length || ids.has(m.e)) mesGuarda({ a, ...(ids.has(m.e) ? { e:'' } : {}) });
  /* primero las subcuentas: la principal solo se borra si no le queda ninguna */
  for (const x of l.slice().reverse()) if (!cuentaEnUso(x.id) && !S.accounts.some(y => y.parentAcc === x.id)) S.accounts = S.accounts.filter(y => y !== x);
  return S.accounts.some(x => x.id === id);
}
/* grupo interno según el nombre y el tipo */
const grupoAuto = (nombre, tarjeta) => tarjeta ? 'Tarjetas' : /efectivo|billete/i.test(nombre) ? 'Efectivo' : /ahorro|cdt|bolsillo/i.test(nombre) ? 'Ahorro' : 'Cuentas';

function accEditSheet(id, madre){
  const a = id ? accById(id) : null;
  AE = a ? { id, name:a.name, apart:!!a.apart, tarjeta:isCard(a), pocket:a.card && a.card.pocket || null, cut:a.card && a.card.cut || '', due:a.card && a.card.due || '', madre:a.parentAcc || null }
         : { id:null, name:'', apart:!!(madre && (accById(madre) || {}).apart), tarjeta:false, pocket:null, cut:'', due:'', bal:'', madre:madre && accById(madre) ? madre : null };
  accEditDraw();
}
const accHoja = h => { if ($('#sheet').hidden) openSheet(h, 'cuentas'); else hojaTono('cuentas').innerHTML = '<div class="grab"></div>' + h; };
function accEditDraw(){
  const nuevo = !AE.id, a = nuevo ? null : accById(AE.id); if (a && a.hidden) return accInactiva(a);
  const opts = S.accounts.filter(x => !x.hidden && !esDeuda(x) && !isCard(x) && x.id !== AE.id);
  const dia = (k, t) => '<div class="field"><label class="label" for="ae-' + k + '">' + t + '</label><input class="inp num" id="ae-' + k + '" inputmode="numeric" maxlength="2" value="' + esc(String(AE[k] || '')) + '" placeholder="1 a 31"></div>';
  const misSubs = AE.id ? subsDe(AE.id) : [];
  const saldo = !nuevo ? '' : '<div class="field"><label class="label" for="ae-bal">' + (AE.tarjeta ? 'Lo que debes hoy en la tarjeta' : 'Saldo actual') + '</label><input class="inp num" id="ae-bal" inputmode="numeric" value="' + esc(AE.bal || '') + '" placeholder="0"></div>';
  let h = '<div class="sheet-h"><b id="sheet-title">' + (nuevo ? (AE.madre ? 'Nueva subcuenta' : 'Nueva cuenta') : AE.madre ? 'Editar subcuenta' : 'Editar cuenta') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form aedit">' +
    '<div class="field"><label class="label" for="ae-name">Nombre</label><input class="inp" id="ae-name" value="' + esc(AE.name) + '" placeholder="' + (AE.madre ? 'Ej. Ahorro, Gastos del mes, Moto' : 'Ej. Nequi, Bancolombia, Efectivo') + '" autocomplete="off"></div>' +
    (AE.madre ? '' : '<div class="field"><span class="label">Tipo</span><div class="chips"><button type="button" class="chip" data-aetipo="0" aria-pressed="' + !AE.tarjeta + '">Cuenta o efectivo</button><button type="button" class="chip" data-aetipo="1" aria-pressed="' + AE.tarjeta + '">Tarjeta de crédito</button></div></div>');
  if (AE.tarjeta) h += '<div class="field"><span class="label">¿Desde qué cuenta la pagas?</span>' + (opts.length ? '<div class="cgrid">' + opts.map(x => '<button type="button" class="ctile sm" data-aepk="' + esc(x.id) + '" aria-pressed="' + (AE.pocket === x.id) + '"><span class="nm">' + esc(accShort(x.id)) + '</span></button>').join('') + '</div>' : '<p class="note" style="padding:0">Primero crea la cuenta desde la que pagas la tarjeta.</p>') + '</div>' +
    '<div class="two">' + dia('cut', 'Día de corte') + dia('due', 'Día de pago') + '</div>' +
    '<p class="note" style="padding:0;margin:0">Lo que compres con la tarjeta queda como deuda en ella, y la app te recuerda pasar la plata a la cuenta desde la que la pagas.</p>';
  else { h += saldo;
    if (AE.apart && AE.id) h += '<div class="set" style="border-top:0;padding:0"><div class="t"><b>Apartada</b><span>No cuenta en tu disponible.</span></div><button type="button" class="btn sm ghost" data-aeapart>Volver a contarla</button></div>';
    if (AE.id && !AE.madre) { const b = balances();
      h += '<div class="field"><span class="label">Subcuentas</span>' + (misSubs.length ? '<div>' + misSubs.map((x, k) => '<div class="set deuda"' + (k ? '' : ' style="border-top:0"') + '><button class="t" data-accedit="' + esc(x.id) + '"><b>' + esc(x.name) + '</b><span>' + (x.apart ? 'Apartada · ' : '') + money(b[x.id] || 0) + '</span></button></div>').join('') + '</div>' : '<p class="note" style="padding:0;margin:0">Divide esta cuenta en partes, como ahorro y gastos. El total de la cuenta es la suma de todas.</p>') +
        '<button class="btn block ghost" type="button" data-accedit="" data-madre="' + esc(AE.id) + '">+ Nueva subcuenta</button></div>'; } }
  if (AE.tarjeta) h += saldo;
  h += '<div class="err" id="ae-err"></div><button class="btn accent block" type="button" data-aego>' + (nuevo ? 'Crear cuenta' : 'Guardar cambios') + '</button>';
  if (!nuevo) { const tj = cuentaTarjeta(AE.id), con = cuentaConPlata(AE.id);
    h += '<div class="field"><span class="label">Eliminar</span>' + (tj ? '<p class="note" style="padding:0;margin:0">Desde aquí pagas la tarjeta ' + esc(tj.name) + '. Abre la tarjeta, elige otra cuenta para pagarla y vuelve.</p>'
      : con ? '<p class="note" style="padding:0;margin:0">' + mayus1(cuentaPlataTxt(con, AE.id)) + '</p>'
      : (AE.del ? accAviso(AE.id) : '') + '<button class="btn block ' + (AE.del ? 'danger' : 'ghost') + '" type="button" data-aedel>' + (AE.del ? '¿Seguro? Toca para eliminar' : 'Eliminar ' + (AE.madre ? 'subcuenta' : 'cuenta')) + '</button>') + '</div>'; }
  h += '</div>';
  accHoja(h);
}
/* qué pasa al eliminarla, antes de confirmar: el historial y lo fijo que la usa */
function accAviso(id){
  const l = cuentaYSubs(id), n = new Set(S.transactions.filter(t => l.some(x => [t.accountId, t.toAccountId, t.fund].includes(x.id))).map(t => t.id)).size, fijos = cuentaFijos(id), p = [];
  p.push(n ? 'Queda inactiva: sus ' + plural(n, 'movimiento se conserva', 'movimientos se conservan') + ' y deja de salir en tus listas' + (l.length > 1 ? ', con ' + (l.length === 2 ? 'su subcuenta' : 'sus ' + (l.length - 1) + ' subcuentas') : '') + '.' : 'No tiene movimientos, así que se borra del todo.');
  if (fijos.length) p.push(esc(fijos.map(f => f.name).join(', ')) + (fijos.length > 1 ? ' dejan' : ' deja') + ' de registrarse en esta cuenta. Revísalo en Plan.');
  return p.map(t => '<p class="note" style="padding:0;margin:0">' + t + '</p>').join('');
}
/* una cuenta inactiva: qué historial guarda y volver a activarla */
function accInactiva(a){
  const n = usoCuenta(a.id), v = balances()[a.id] || 0;
  accHoja('<div class="sheet-h"><b id="sheet-title">' + esc(a.name) + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form aedit"><div>' +
    dato('Estado', 'Inactiva') + dato('Movimientos', nf.format(n)) + dato('Saldo con que quedó', signo(v)) + '</div>' +
    (n ? '<button class="btn block ghost" type="button" data-buscar="cuenta:' + esc(a.id) + '">Ver sus movimientos</button>' : '') +
    '<button class="btn accent block" type="button" data-aevuelve>Volver a activarla</button><div class="err" id="ae-err"></div></div>');
}
/* lo escrito sobrevive a redibujar la hoja al tocar una opción */
const aeLeer = () => { const v = id => { const el = $('#ae-' + id); return el ? el.value.trim() : null; };
  const n = v('name'), c = v('cut'), d = v('due'), b = v('bal');
  if (n !== null) AE.name = n; if (c !== null) AE.cut = c; if (d !== null) AE.due = d; if (b !== null) AE.bal = b; };
function accEditGuardar(){
  const err = m => { $('#ae-err').textContent = m; };
  if (!AE.name) return err('Escribe el nombre de la cuenta.');
  if (AE.tarjeta) AE.madre = null;
  if (S.accounts.some(x => x.id !== AE.id && !x.hidden && (x.parentAcc || null) === (AE.madre || null) && x.name.trim().toLowerCase() === AE.name.toLowerCase())) return err(AE.madre ? 'Esa cuenta ya tiene una subcuenta con ese nombre.' : 'Ya tienes una cuenta con ese nombre.');
  const dia = s => { const n = parseInt(s, 10); return n >= 1 && n <= 31 ? n : null; };
  if (AE.tarjeta) { if (!accById(AE.pocket)) return err('Elige desde qué cuenta pagas la tarjeta.');
    if (AE.cut && !dia(AE.cut)) return err('El día de corte va de 1 a 31.'); if (AE.due && !dia(AE.due)) return err('El día de pago va de 1 a 31.'); }
  let a = AE.id ? accById(AE.id) : null;
  if (!a) { a = { id:uid(), name:'', group:'', order:S.accounts.length + 1, hidden:false }; S.accounts.push(a); }
  /* el grupo interno solo se recalcula al crear o al cambiar el tipo: así no se pierde lo que ya traía */
  if (!AE.id || isCard(a) !== AE.tarjeta || !a.group) a.group = grupoAuto(AE.name, AE.tarjeta);
  a.name = AE.name;
  if (AE.tarjeta) { a.card = { ...(a.card || {}), pocket:AE.pocket, cut:dia(AE.cut), due:dia(AE.due) }; delete a.apart; }
  else { delete a.card; if (AE.apart) a.apart = true; else delete a.apart; }
  if (AE.madre && !AE.tarjeta) { if (a.parentAcc !== AE.madre) { const her = subsDe(AE.madre).filter(x => x.id !== a.id); a.order = her.length ? Math.max(...her.map(x => x.order || 0)) + 1 : (accById(AE.madre).order || 0) + .5; } a.parentAcc = AE.madre; } else delete a.parentAcc;
  if (!AE.id) { const v = leerPesos(AE.bal || ''); /* en una tarjeta, lo que debes queda como saldo negativo */
    if (v) S.transactions.push({ id:uid(), type:'ajuste', amount:AE.tarjeta ? -v : v, date:iso(new Date()), ts:Date.now(), accountId:a.id, note:'Saldo inicial' }); }
  /* posiciones siempre enteras (la base las guarda así): la subcuenta queda justo después de su cuenta */
  if (a.parentAcc) cuentasOrden().forEach((x, k) => { x.order = k + 1; });
  const nuevo = !AE.id, madre = AE.madre; sortTx(S); save(); AE = null;
  if (nuevo && madre) { accEditSheet(madre); render(); return toast('Subcuenta creada', 0, 'cuentas'); }
  closeSheet(); render(); toast(nuevo ? 'Cuenta creada' : 'Cuenta actualizada', 0, 'cuentas');
}
document.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return; const d = el.dataset;
  if (d.accedit !== undefined) { e.stopPropagation(); if (AE && el.closest('.aedit')) aeLeer(); return accEditSheet(d.accedit || null, d.madre); }
  if (d.accmove) { e.stopPropagation(); return moverCuenta(d.accmove, +d.dir); }
  if (!AE || !el.closest('.aedit')) return;
  e.stopPropagation(); aeLeer();
  if (d.aetipo) { AE.tarjeta = d.aetipo === '1'; return accEditDraw(); }
  if (d.aepk) { AE.pocket = d.aepk; return accEditDraw(); }
  if (d.aeapart !== undefined) { const a = accById(AE.id); delete a.apart; AE.apart = false; save(); render(); accEditDraw(); return toast(a.name + ' vuelve a contar en tu disponible', 0, 'cuentas'); }
  if (d.aego !== undefined) return accEditGuardar();
  if (d.aevuelve !== undefined) { const a = accById(AE.id), igual = S.accounts.some(x => x !== a && !x.hidden && !esDeuda(x) && (x.parentAcc || null) === (a.parentAcc || null) && normP(x.name) === normP(a.name));
    if (igual) { $('#ae-err').textContent = 'Ya tienes una cuenta activa con ese nombre. Cámbiale el nombre a esa primero.'; return; }
    a.hidden = false; save(); AE = null; closeSheet(); render(); return toast(a.name + ' está activa otra vez', 0, 'cuentas'); }
  if (d.aedel !== undefined) { if (cuentaTarjeta(AE.id) || cuentaConPlata(AE.id)) return accEditDraw(); if (!AE.del) { AE.del = true; return accEditDraw(); }
    const n = accById(AE.id).name, queda = cuentaRetirar(AE.id); save(); AE = null; closeSheet(); render(); return toast(queda ? n + ' quedó inactiva, con su historial' : 'Cuenta eliminada', 0, 'cuentas'); }
}, true);
document.addEventListener('input', e => { if (e.target.id === 'ae-bal') pesosCampo(e.target); });

/* ----- orden: subir o bajar una cuenta entre sus hermanas (las principales entre sí, las subcuentas dentro de su cuenta) ----- */
const hermanas = id => { const a = accById(id); return a && a.parentAcc ? subsDe(a.parentAcc) : cuentasOrden().filter(x => !madreDe(x)); };
function moverCuenta(id, dir){
  const l = hermanas(id), i = l.findIndex(x => x.id === id), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]]; const base = l.map(x => x.order || 0).sort((x, y) => x - y); l.forEach((x, k) => { x.order = base[k]; });
  if (!accById(id).parentAcc) cuentasOrden().forEach((x, k) => { x.order = k + 1; }); /* las principales y sus bolsillos quedan en orden seguido */
  save(); render();
}

/* ----- Ajustes › Cuentas y personas: la parte de las cuentas (la de personas está en personas-editar.js) ----- */
function cuentasAdminCard(){
  const b = balances(), vis = cuentasOrden().filter(a => !madreDe(a) || madreDe(a).hidden), fuera = S.accounts.filter(inactiva);
  const fila = (a, k, n, sub) => '<div class="set deuda' + (sub ? ' subacc' : '') + '"' + (k || sub ? '' : ' style="border-top:0"') + '><button class="t" data-accedit="' + esc(a.id) + '"><b>' + esc(sub ? a.name : accShort(a.id).replace(' (inactiva)', '')) + '</b><span>' +
    (a.hidden ? 'Inactiva · ' + plural(usoCuenta(a.id), 'movimiento', 'movimientos') : (isCard(a) ? 'Tarjeta · se paga desde ' + esc(accShort(a.card.pocket)) + ' · ' : a.apart ? 'Apartada · ' : '') + money(b[a.id] || 0)) + '</span></button>' + (a.hidden ? CHEV : ordenBtns('data-accmove', a.id, a.name, k, n)) + '</div>';
  return '<section class="card"><div class="card-h"><h2>Cuentas</h2><button class="pill" data-accedit="">+ Nueva</button></div>' +
    '<p class="insight">Toca una para editarla, dividirla en subcuentas o eliminarla. Con las flechas cambias el orden.</p>' +
    '<div>' + vis.map((a, k) => fila(a, k, vis.length) + subsDe(a.id).map((x, i, l) => fila(x, i, l.length, true)).join('')).join('') + '</div>' +
    (fuera.length ? '<details class="fold"' + (ui.ctaInac ? ' open' : '') + ' data-inac="cta"><summary>Inactivas<span>' + fuera.length + '</span></summary><div>' + fuera.map((a, k) => fila(a, k, 1)).join('') + '</div></details>' : '') + '</section>';
}
/* las listas de inactivas recuerdan si estaban abiertas al redibujar */
document.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.inac; if (k) ui[k + 'Inac'] = e.target.open; }, true);
