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
  lila:'#B9A6FF',      // cuentas
  turquesa:'#3FD6C6',  // análisis y lo que te queda
  rosado:'#FFA3CF',    // personas
  amarillo:'#FFE45E',  // plan
  naranja:'#FFA347',   // avisos, servicios y lo que faltó
  fucsia:'#E56BFF',    // asistente
  plata:'#C9CDD6',     // ajustes
  agua:'#62B0FF',
  coral:'#FF6B62',
  gris:'#9A9A9A',
  tinta:'#FFFFFF',
  superficie:'#141414', // fondo de tarjeta (borde de puntos en las gráficas)
  velo: a => 'rgba(255,255,255,' + a + ')' // líneas de rejilla y referencias tenues
};
/* orden fijo para series, cuentas y categorías (siempre con leyenda). Sin verde, rojo ni azul: esos dicen entra, sale y se mueve */
const SERIE = [PAL.lila, PAL.turquesa, PAL.amarillo, PAL.rosado, PAL.naranja, PAL.fucsia, PAL.gris];
const serieColor = i => SERIE[i % SERIE.length];

/* el color de cada pantalla (data-tono en styles.css): casi todas se llaman igual que su color */
const TONO_VISTA = { inicio:'marca' };

/* el logo dentro de la app (acceso y clave): el mismo dibujo del ícono (src/marca/logo.svg), sin recuadro.
   Va dibujado aquí para que nunca falte; la corriente se pinta del color del fondo, sin recortes con id que se puedan cruzar */
const LOGO = '<svg class="mark" viewBox="18 22 64 56" aria-hidden="true"><path d="M18.5 35.5a13 13 0 0 1 13-13H41c5 0 7.5 2.2 10 5.5s5 5.5 10 5.5h7.5a13 13 0 0 1 13 13v18a13 13 0 0 1-13 13h-37a13 13 0 0 1-13-13z" fill="' + PAL.verde + '"/><path d="M10 55.5C24 43 34 43 50 55.5S76 68 90 55.5" fill="none" stroke="var(--bg)" stroke-width="6.5"/></svg>';

/* tipos de movimiento: nombre, títulos del registro y flecha (como Retirar, Recargar e Intercambiar) */
const TIPOS = {
  gasto:{ nombre:'Gasto', corto:'Gasto', nuevo:'Nuevo gasto', editar:'Editar gasto', signo:'−', icono:'<path d="M12 19V5M6 11l6-6 6 6"/>' },
  ingreso:{ nombre:'Ingreso', corto:'Ingreso', nuevo:'Nuevo ingreso', editar:'Editar ingreso', signo:'+', icono:'<path d="M12 5v14M6 13l6 6 6-6"/>' },
  transferencia:{ nombre:'Transferencia', corto:'Transferir', nuevo:'Nueva transferencia', editar:'Editar transferencia', signo:'', icono:'<path d="M4 8h14l-4-4M20 16H6l4 4"/>' },
  ajuste:{ nombre:'Ajuste', corto:'Ajuste', nuevo:'Nuevo ajuste', editar:'Editar ajuste', signo:'±', icono:'<path d="M5 12h14M12 5v14"/>' }
};
const tipoIcono = (k, s) => '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TIPOS[k].icono + '</svg>';
