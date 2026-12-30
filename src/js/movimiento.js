/* Movimiento al soltar con el dedo, traído del Caudal original: lo que se suelta sigue con la velocidad que traía y frena solo, sin
   rebotar. Solo se mueve transform, que no pide recalcular la página, y con "reducir movimiento" no hay animación. */
const SIN_MOV = matchMedia('(prefers-reduced-motion: reduce)');
const puedeMover = el => !SIN_MOV.matches && !!el.animate;
/* mueve el de de a a (px), con velocidad inicial v (px por ms). o: eje, queda (no vuelve a su sitio al terminar, hasta que se cancele) */
function resorte(el, de, a, v = 0, o = {}){
  if (!puedeMover(el)) return null;
  const w = 2 * Math.PI / 380, c = de - a, d = v + w * c, K = [], pone = x => ({ transform:'translate' + (o.eje || 'Y') + '(' + x.toFixed(2) + 'px)' });
  let t = 0; for (let x = de; t < 900; t += 1000 / 60) { x = a + (c + d * t) * Math.exp(-w * t); K.push(pone(x)); if (t > 60 && Math.abs(x - a) < .4) break; }
  K.push(pone(a)); return el.animate(K, { duration:t, easing:'linear', fill:o.queda ? 'both' : 'backwards' });
}
/* velocidad al soltar, con los últimos puntos [[ms, px]]; si se quedó quieto, ninguna */
const velocidad = (pista, ahora) => { const a = pista[0], z = pista[pista.length - 1]; return a && z[0] > a[0] && ahora - z[0] < 90 ? (z[1] - a[1]) / (z[0] - a[0]) : 0; };
