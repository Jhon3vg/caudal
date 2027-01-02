/* Ajustes › Cuentas y personas: la parte de las personas (pedido de Yeferson, 2 ene). Es el único lugar donde se crea una persona, se le cambia
   el nombre o se elimina. Lo que se debe, se paga o se cobra sigue en Personas. La ficha de cada una está en personas.js (personaFichaPon).
   Eliminar: sin movimientos se borra; con historial queda inactiva (no sale en Personas ni al registrar) y se puede volver a activar; con algo
   pendiente no se puede, para no esconder una deuda. */
let PE = null;
function personasAdminCard(){
  const l = personasLista().filter(p => p.key !== '_'), act = l.filter(p => !p.off || personaAbierta(p)), fuera = l.filter(p => p.off && !personaAbierta(p));
  const fila = (p, k) => '<div class="set deuda"' + (k ? '' : ' style="border-top:0"') + '><button class="t" data-perad="' + esc(p.key) + '"><b>' + esc(p.nombre) + '</b><span>' + (p.off && !personaAbierta(p) ? 'Inactiva' : mayus(personaResumen(p))) + '</span></button>' + CHEV + '</div>';
  return '<section class="card"><div class="card-h"><h2>Personas</h2><button class="pill" data-perad="">+ Nueva</button></div>' +
    (act.length ? '<p class="insight">Toca una para cambiarle el nombre o eliminarla.</p><div>' + act.map(fila).join('') + '</div>' : '<p class="insight">Agrega con quién compartes, prestas o debes plata. Después, en Personas, anotas lo de cada una.</p>') +
    (fuera.length ? '<details class="fold"' + (ui.perInac ? ' open' : '') + ' data-inac="per"><summary>Inactivas<span>' + fuera.length + '</span></summary><div>' + fuera.map(fila).join('') + '</div></details>' : '') + '</section>';
}
function personaEditSheet(key){ const p = key && personasLista().find(x => x.key === key); if (key && !p) return; PE = { key:key || '', nombre:p ? p.nombre : '', del:false }; personaEditDraw(); }
function personaEditDraw(){
  const p = PE.key ? personasLista().find(x => x.key === PE.key) : null, ab = p && personaAbierta(p), fuera = p && p.off && !ab, n = p ? p.items.length : 0;
  const h = '<div class="sheet-h"><b id="sheet-title">' + (p ? (fuera ? esc(p.nombre) : 'Editar persona') : 'Nueva persona') + '</b><button class="x" data-close aria-label="Cerrar">✕</button></div><div class="form peredit">' +
    (fuera ? '<p class="note" style="padding:0;margin:0">Está inactiva: no sale en Personas ni al registrar. Su historial se conserva.</p><button class="btn accent block" type="button" data-pervuelve>Volver a activarla</button>'
      : '<div class="field"><label class="label" for="pe-n">Nombre</label><input class="inp" id="pe-n" value="' + esc(PE.nombre) + '" placeholder="Ej. Laura" maxlength="60" autocomplete="off" autocapitalize="words"></div>' +
        '<div class="err" id="pe-err"></div><button class="btn accent block" type="button" data-pergo>' + (p ? 'Guardar cambios' : 'Crear persona') + '</button>' +
        (!p ? '' : '<div class="field"><span class="label">Eliminar</span>' + (ab ? '<p class="note" style="padding:0;margin:0">Tienen algo pendiente (' + personaResumen(p) + '). Ciérralo en Personas y vuelve.</p>'
          : (PE.del ? '<p class="note" style="padding:0;margin:0">' + (n ? 'Queda inactiva: su historial se conserva y deja de salir en Personas y al registrar.' : 'No tiene movimientos, así que se borra del todo.') + '</p>' : '') +
            '<button class="btn block ' + (PE.del ? 'danger' : 'ghost') + '" type="button" data-perdel>' + (PE.del ? '¿Seguro? Toca para eliminar' : 'Eliminar persona') + '</button>') + '</div>')) + '</div>';
  if ($('#sheet').hidden) openSheet(h, 'personas'); else hojaTono('personas').innerHTML = '<div class="grab"></div>' + h;
}
/* cambia el nombre en todo lo suyo: movimientos, plata suya prestada y temporales. Los comentarios no se tocan: son de quien los escribió */
function personaRenombrar(key, nombre){
  for (const t of S.transactions) { if (t.persona && normP(t.persona) === key) t.persona = nombre; if (t.de && normP(t.de) === key) t.de = nombre; }
  for (const x of apuntes()) if (x.src.quien && normP(x.src.quien) === key) x.src = { ...x.src, quien:nombre };
  personaFichaQuita(key); personaFichaPon(nombre); DCACHE = null;
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-perad],[data-pergo],[data-perdel],[data-pervuelve]'); if (!el) return; const d = el.dataset; e.stopPropagation();
  if (d.perad !== undefined) return personaEditSheet(d.perad);
  if (!PE) return; const fin = m => { PE = null; save(); closeSheet(); render(); toast(m, 0, 'personas'); }, p = PE.key && personasLista().find(x => x.key === PE.key);
  if (d.pervuelve !== undefined) { personaFichaPon(p.nombre); return fin(p.nombre + ' está activa otra vez'); }
  if (d.perdel !== undefined) { PE.nombre = $('#pe-n').value; if (personaAbierta(p)) return; if (!PE.del) { PE.del = true; return personaEditDraw(); }
    if (p.items.length) personaFichaPon(p.nombre, true); else personaFichaQuita(p.key); return fin(p.items.length ? p.nombre + ' quedó inactiva, con su historial' : 'Persona eliminada'); }
  const n = $('#pe-n').value.trim().replace(/\s+/g, ' '), k = normP(n), err = m => { $('#pe-err').textContent = m; }; if (!k) return err('Escribe el nombre.');
  const otra = k !== PE.key && personasLista().find(x => x.key === k);
  if (otra) return err(otra.off && !personaAbierta(otra) ? otra.nombre + ' está entre las inactivas. Actívala desde ahí.' : 'Ya tienes a ' + otra.nombre + '.');
  if (!p) { personaFichaPon(n); return fin(n + ' ya está en tus personas'); }
  if (n !== p.nombre) personaRenombrar(PE.key, n); fin('Cambios guardados');
}, true);
document.addEventListener('keydown', e => { if (e.target.id === 'pe-n' && e.key === 'Enter') { e.preventDefault(); const b = document.querySelector('[data-pergo]'); if (b) b.click(); } });
