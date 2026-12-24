/* ---------- paleta para lo que se dibuja desde JavaScript ----------
   Las gráficas SVG y las leyendas no pueden leer las variables de styles.css
   en sus atributos, así que los colores viven aquí con los mismos valores.
   Si cambias un color, cámbialo en los dos lugares. */
const PAL = {
  lima:'#A8F568',      // la marca: el mismo verde de los ingresos (el nombre se conserva)
  verde:'#A8F568',     // ingresos y lo que va bien
  rosa:'#FF6B62',      // rojo suave: gastos y lo que se pasa del límite (el nombre se conserva)
  rojo:'#FF4763',      // inicio de la curva del gasto
  lavanda:'#62B0FF',   // azul: transferencias y ahorro (el nombre se conserva)
  lila:'#B9A6FF',      // lo que queda y lo neutro
  ambar:'#FFC65C',     // avisos y ajustes
  agua:'#62B0FF',
  coral:'#FF6B62',
  gris:'#9A9A9A',
  tinta:'#FFFFFF',
  superficie:'#141414', // fondo de tarjeta (borde de puntos en las gráficas)
  velo: a => 'rgba(255,255,255,' + a + ')' // líneas de rejilla y referencias tenues
};
/* orden fijo para series, cuentas y categorías */
const SERIE = [PAL.verde, PAL.agua, PAL.lila, PAL.ambar, '#38C9BE', PAL.coral, PAL.gris];
const serieColor = i => SERIE[i % SERIE.length];

/* el logo dentro de la app (acceso y clave): la carpeta sola, sin fondo. Va dibujado aquí para que nunca falte */
const LOGO = '<svg class="mark" viewBox="14 18 72 66" aria-hidden="true"><path d="M16 30a10 10 0 0 1 10-10h18c7 0 9 4 12 8s5 6 10 6h8a10 10 0 0 1 10 10v26a12 12 0 0 1-12 12H28a12 12 0 0 1-12-12z" fill="' + PAL.verde + '"/><g fill="none" stroke="#0B0B0B" stroke-width="6" stroke-linecap="round"><path d="M30 50c5-5.5 10-5.5 15 0s10 5.5 15 0 7-4 10-2"/><path d="M30 65c5-5.5 10-5.5 15 0s10 5.5 15 0 7-4 10-2"/></g></svg>';

/* tipos de movimiento: nombre, títulos del registro y flecha (como Retirar, Recargar e Intercambiar) */
const TIPOS = {
  gasto:{ nombre:'Gasto', corto:'Gasto', nuevo:'Nuevo gasto', editar:'Editar gasto', signo:'−', icono:'<path d="M12 19V5M6 11l6-6 6 6"/>' },
  ingreso:{ nombre:'Ingreso', corto:'Ingreso', nuevo:'Nuevo ingreso', editar:'Editar ingreso', signo:'+', icono:'<path d="M12 5v14M6 13l6 6 6-6"/>' },
  transferencia:{ nombre:'Transferencia', corto:'Transferir', nuevo:'Nueva transferencia', editar:'Editar transferencia', signo:'', icono:'<path d="M4 8h14l-4-4M20 16H6l4 4"/>' },
  ajuste:{ nombre:'Ajuste', corto:'Ajuste', nuevo:'Nuevo ajuste', editar:'Editar ajuste', signo:'±', icono:'<path d="M5 12h14M12 5v14"/>' }
};
const tipoIcono = (k, s) => '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TIPOS[k].icono + '</svg>';
