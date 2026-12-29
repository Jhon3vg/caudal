/* Empezar de cero (Ajustes › Cuenta y respaldo, zona delicada; pedido de Yeferson, 29 dic): nunca con un solo toque.
   Una ventana dice qué se borra y qué no, hay que marcar que se entendió y confirmar con la contraseña de la cuenta.
   Sin cuenta en este dispositivo se pide la clave de 4 dígitos y, si tampoco hay, primero se crea.
   Antes de borrar queda una copia en el dispositivo (copias.js). Lo guardado en la nube no se toca. */
let CERO = null;
const ceroModo = () => sb && session ? 'cuenta' : S.settings.pin ? 'clave' : '';
function ceroSheet(){
  CERO = { ocupado:false };
  const m = ceroModo(), n = plural(S.transactions.length, 'movimiento', 'movimientos'), c = plural(S.accounts.filter(a => !a.hidden && !esDeuda(a)).length, 'cuenta', 'cuentas'), li = t => '<li>' + t + '</li>';
  const h = '<div class="sheet-h"><b id="sheet-title">Empezar de cero</b><button class="x" data-close aria-label="Cerrar">✕</button></div><form class="form" id="cerof" novalidate>' +
    '<section class="card cero"><b>Vas a borrar los datos de este dispositivo</b><ul>' + li(n + ', ' + c + ', categorías, plan, recibos, personas y ajustes.') + li('Caudal queda con datos de ejemplo.') +
    (m === 'cuenta' ? li('Lo que está en tu nube no se borra: vuelve al sincronizar o al abrir Caudal otra vez.') + (leerPend() ? li('<b>Tienes cambios sin subir a la nube.</b> Esos sí se perderían: sincroniza primero.') : '') : li('<b>No hay nube en este dispositivo.</b> Descarga un respaldo antes de seguir.')) +
    li('Antes de borrar se guarda una copia en este dispositivo.') + '</ul></section>' +
    (!m ? '<p class="insight">Para poder borrar, primero crea una clave de acceso. Así nadie más puede hacerlo.</p><button class="btn block" type="button" data-cerocrear>Crear clave</button>'
      : '<label class="cero-ok"><input type="checkbox" id="cero-ok"><span>Entiendo que se borran los datos de este dispositivo.</span></label>' +
        (m === 'cuenta' ? '<div class="field"><label class="label" for="cero-pass">Contraseña de tu cuenta</label><input class="inp" id="cero-pass" type="password" autocomplete="current-password"></div>' : '') +
        '<div class="err" id="cero-err" role="alert"></div><button class="btn danger block" type="submit" id="cero-go" disabled>' + (m === 'cuenta' ? 'Borrar los datos' : 'Seguir con mi clave') + '</button>') +
    '<button class="btn ghost block" type="button" data-close>Cancelar</button></form>';
  openSheet(h, 'ajustes');
}
/* el botón solo se enciende con la advertencia aceptada y la contraseña escrita */
function ceroListo(){ const g = $('#cero-go'), p = $('#cero-pass'); if (g) g.disabled = !CERO || CERO.ocupado || !$('#cero-ok').checked || !!(p && !p.value); }
async function ceroBorrar(){
  await copiaPrevia();
  try { localStorage.removeItem(KEY); } catch (_) {}
  CERO = null; closeSheet(); S = makeDemo(); ui = { ...ui, offset:0, accFilter:null }; go('inicio'); toast('Datos borrados');
}
async function ceroConfirmar(){
  if (!CERO || CERO.ocupado || !$('#cero-ok').checked) return;
  const modo = ceroModo(), err = t => { const e = $('#cero-err'); if (e) e.textContent = t; };
  if (modo === 'clave') return pinMostrar('actual', 'cero'); /* la comprueba pinTecla y sigue en ceroBorrar */
  if (modo !== 'cuenta') return ceroSheet();
  const pass = $('#cero-pass').value; if (!pass) return err('Escribe tu contraseña.');
  if (navigator.onLine === false) return err('Necesitas internet para comprobar tu contraseña.');
  const este = CERO; este.ocupado = true; ceroListo(); err('Comprobando…');
  let r; try { r = await sb.auth.signInWithPassword({ email:session.user.email, password:pass }); } catch (e) { r = { error:e }; }
  if (CERO !== este || !$('#cerof') || $('#sheet').hidden) return; /* cerró la ventana mientras se comprobaba: no se borra nada */
  este.ocupado = false; ceroListo();
  if (r.error) { $('#cero-pass').value = ''; ceroListo(); return err(/invalid/i.test(r.error.message || '') ? 'Esa contraseña no es la de tu cuenta.' : 'No se pudo comprobar la contraseña. Intenta de nuevo.'); }
  return ceroBorrar();
}
document.addEventListener('click', e => {
  if (e.target.closest('#reset')) return ceroSheet();
  if (e.target.closest('[data-cerocrear]')) { closeSheet(); pinMostrar('nueva'); }
});
document.addEventListener('input', e => { if (e.target.id === 'cero-ok' || e.target.id === 'cero-pass') ceroListo(); });
document.addEventListener('submit', e => { if (e.target.id === 'cerof') { e.preventDefault(); e.stopImmediatePropagation(); ceroConfirmar(); } }, true);
