/* ---------- paleta para lo que se dibuja desde JavaScript ----------
   Las gráficas SVG y las leyendas no pueden leer las variables de styles.css
   en sus atributos, así que los colores viven aquí con los mismos valores.
   Si cambias un color, cámbialo en los dos lugares. */
const PAL = {
  rojo:'#FC3A2D',      // gastos y donde hay que mirar
  blanco:'#F6F3F3',    // lo que entra y lo principal
  gris:'#A5A0A0',      // lo que se mueve, lo de otros y lo de referencia
  queda:'#7A7474',     // lo que queda: gris más bajo, para que al lado del rojo se separe
  falta:'#9E1F16',     // lo que faltó: el rojo apagado, para no confundirlo con lo gastado
  tinta:'#FFFFFF',
  superficie:'#1B1A1A', // fondo de tarjeta (borde de puntos en las gráficas)
  velo: a => 'rgba(255,255,255,' + a + ')' // líneas de rejilla y referencias tenues
};
/* calendario: cinco tonos fijos, los mismos de su leyenda (sin gasto, menos de lo normal, normal, desde 1,5 y desde 3 veces lo normal). Se comparan con un día normal y no con
   el más caro: así un solo pago grande no deja los demás días del mismo color. Van ya mezclados para que se vean igual en cualquier navegador */
const CAL_TONOS = ['#292727', '#682D29', '#9D312A', '#D2362C', PAL.rojo];
const calNivel = (v, normal) => !(v > 0) ? 0 : v < normal * .75 ? 1 : v < normal * 1.5 ? 2 : v < normal * 3 ? 3 : 4;
/* orden fijo para series, cuentas y categorías (siempre con leyenda): de lo que más pesa a lo que menos, alternando claro y oscuro */
const SERIE = [PAL.rojo, PAL.blanco, '#918B8B', '#CBC6C6', '#686262', PAL.falta, '#4B4646'];
const serieColor = i => SERIE[i % SERIE.length];

/* de qué trata cada pantalla (data-tono en styles.css): casi todas se llaman igual */
const TONO_VISTA = { inicio:'marca' };

/* el logo dentro de la app (acceso y clave): el mismo dibujo del ícono (src/marca/logo.svg), sin recuadro.
   Va dibujado aquí para que nunca falte; la corriente se pinta del color del fondo, sin recortes con id que se puedan cruzar */
const LOGO = '<svg class="mark" viewBox="18 22 64 56" aria-hidden="true"><path d="M18.5 35.5a13 13 0 0 1 13-13H41c5 0 7.5 2.2 10 5.5s5 5.5 10 5.5h7.5a13 13 0 0 1 13 13v18a13 13 0 0 1-13 13h-37a13 13 0 0 1-13-13z" fill="' + PAL.rojo + '"/><path d="M10 55.5C24 43 34 43 50 55.5S76 68 90 55.5" fill="none" stroke="var(--bg)" stroke-width="6.5"/></svg>';

/* tipos de movimiento: nombre, títulos del registro y flecha (como Retirar, Recargar e Intercambiar) */
const TIPOS = {
  gasto:{ nombre:'Gasto', corto:'Gasto', nuevo:'Nuevo gasto', editar:'Editar gasto', signo:'−', icono:'<path d="M12 19V5M6 11l6-6 6 6"/>' },
  ingreso:{ nombre:'Ingreso', corto:'Ingreso', nuevo:'Nuevo ingreso', editar:'Editar ingreso', signo:'+', icono:'<path d="M12 5v14M6 13l6 6 6-6"/>' },
  transferencia:{ nombre:'Transferencia', corto:'Transferir', nuevo:'Nueva transferencia', editar:'Editar transferencia', signo:'', icono:'<path d="M4 8h14l-4-4M20 16H6l4 4"/>' },
  ajuste:{ nombre:'Ajuste', corto:'Ajuste', nuevo:'Nuevo ajuste', editar:'Editar ajuste', signo:'±', icono:'<path d="M5 12h14M12 5v14"/>' }
};
const tipoIcono = (k, s) => '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TIPOS[k].icono + '</svg>';
