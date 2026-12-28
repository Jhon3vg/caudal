/* Volver a la ventana anterior (pedido de Yeferson, 28 dic): si desde una ventana de consulta (una persona, una cuenta, una
   categoría, un día, una búsqueda…) se abre un movimiento o un pago, al cerrarlo, guardarlo o borrarlo se vuelve a esa misma
   ventana, ya actualizada, en el punto donde estaba y con lo que estaba desplegado. Nunca se cierra lo que se estaba revisando.
   HOJA es la ventana de consulta que se ve; PILA, las que esperan debajo. Al cambiar de sección se olvidan todas. */
let HOJA = null, PILA = [], HOJA_N = 0;
const VUELVE = '[data-tx],[data-dver],[data-dpay],[data-accsheet],[data-accedit],[data-persona],[data-perspagar],[data-ppagar],[data-pnueva],[data-dnueva],[data-acomodar],[data-buscar],[data-cid],[data-cs],[data-cated],[data-dayadd]';
const hojaDet = () => [...$('#sheet').querySelectorAll('details')].map(d => d.open);
function hojaComo(v){ const sh = $('#sheet'); [...sh.querySelectorAll('details')].forEach((d, i) => { if (v.det[i]) d.open = true; }); sh.scrollTop = v.y; }
/* una ventana de consulta sabe volver a abrirse: clave la identifica y estado() guarda lo que se estaba viendo */
function hojaVuelve(clave, abre, estado){
  const i = PILA.findIndex(x => x.clave === clave); let v = null; if (i >= 0) { v = PILA[i]; PILA.length = i; } /* se volvió a ella por otro camino (p. ej. al pagar) */
  HOJA = { clave, abre, estado }; if (v) hojaComo(v);
}
const conVuelta = (nombre, f, clave, estado) => { const abre = (...a) => { const r = f(...a); if (!$('#sheet').hidden) hojaVuelve(nombre + ':' + (clave ? clave(a) : a.join('|')), x => abre(...(x || a)), estado); return r; }; return abre; };
personaSheet = conVuelta('persona', personaSheet); personasVerSheet = conVuelta('personas', personasVerSheet); deudaVerSheet = conVuelta('deuda', deudaVerSheet);
catSheet = conVuelta('cat', catSheet); daySheet = conVuelta('dia', daySheet); catsSheet = conVuelta('cats', catsSheet); mesSheet = conVuelta('mes', mesSheet); cuentasVerSheet = conVuelta('cuentas', cuentasVerSheet);
accSheet = conVuelta('cuenta', accSheet, a => a[0], () => [CQ && CQ.id, CQ ? CQ.real : null]);
buscarSheet = conVuelta('buscar', buscarSheet, () => '', () => [{ ...BQ }]);
window.addEventListener('click', e => {
  const el = HOJA && e.target.closest && e.target.closest(VUELVE); if (!el || !el.closest('#sheet')) return;
  const h = HOJA, n = HOJA_N, v = { clave:h.clave, abre:h.abre, e:h.estado && h.estado(), y:$('#sheet').scrollTop, det:hojaDet() }; PILA.push(v); HOJA = null;
  /* si el botón no abrió nada, todo sigue como estaba */
  setTimeout(() => { if (HOJA_N === n && !$('#sheet').hidden && PILA[PILA.length - 1] === v) { PILA.pop(); HOJA = h; } }, 0);
}, true);
/* la llama closeSheet: espera a que termine lo que la cerró (guardar, borrar) y, si no se abrió otra, vuelve */
function hojaVolver(){
  HOJA = null; if (!PILA.length) return;
  queueMicrotask(() => { const sh = $('#sheet'), sc = $('#scrim'); if (!sh.hidden || !PILA.length) return; const v = PILA.pop(); v.abre(v.e); if (sh.hidden) return;
    /* aparece de una vez debajo de la que baja, sin animación */
    sh.style.transform = ''; sh.style.transition = sc.style.transition = 'none'; sh.classList.add('on'); sc.classList.add('on'); hojaComo(v); void sh.offsetWidth; sh.style.transition = sc.style.transition = ''; });
}
