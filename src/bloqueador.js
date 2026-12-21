// Bloqueo de rastreadores, limpieza de enlaces y aprendizaje (de tu Antideteck 2.0).
// La lista está en datos/empresas.json: "dominio": "empresa". Agrega ahí los que quieras.
// datos/lista.txt amplía la lista con EasyList y EasyPrivacy (ver su encabezado).
const LISTA = new Set(require('fs').readFileSync(require('path').join(__dirname, 'datos', 'lista.txt'), 'utf8').split(/\r?\n/).filter((l) => l && l[0] !== '#'));
const EMPRESAS = require('./datos/empresas.json'), D = require('./datos/antideteck.json');
const SEGUNDO = new Set(D.segundoNivel), PERMITIDOS = new Set(D.permitidos), PARAMETROS = new Set(D.parametros);

const host = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
// Dominio principal: ads.ejemplo.com.co -> ejemplo.com.co
function principal(h) {
  if (!h || /^[\d.]+$/.test(h) || h.includes(':')) return h;
  const p = h.split('.');
  return p.length <= 2 ? h : p.slice(SEGUNDO.has(p.slice(-2).join('.')) ? -3 : -2).join('.');
}
const MEDICION_PAGOS = /^(r\.stripe\.com\/b|q\.stripe\.com\/|melidata\.mercadolibre\.[a-z.]+\/|melidata\.mercadopago\.[a-z.]+\/|api\.mercadolibre\.com\/melidata\/tracks|api\.mercadopago\.com\/(ppcore\/prod|v1\/plugins)|placements\.mercadolibre\.[a-z.]+\/metrics|http2\.mlstatic\.com\/cdn\/ping\.gif|www\.paypal\.com\/xoplatform\/logger|t\.paypal\.com\/|www\.paypalobjects\.com\/[a-z0-9/_-]*\/(pixel|tracking)|[a-z0-9.-]*\.?(wompi\.co|payulatam\.com|payu\.com|epayco\.(co|com)|placetopay\.(com|dev))\/[^?]*(track|analytics|metrics|beacon|telemetry|log(ger)?\b|pixel|collect|events?\b))/i;
// Webs que salen incompletas sin el gestor de etiquetas de Google.
const SIN_GTM = new Set(['computrabajo.com']);
// Devuelve la empresa que rastrea, o null si la petición es legítima.
function rastreador(url, sitio, aprendidos) {
  const h = host(url);
  if (!h || !sitio || principal(h) === principal(sitio)) return null;
  // Medición de las pasarelas de pago (no el pago ni su antifraude): pedido de Edwar.
  if (MEDICION_PAGOS.test(h + new URL(url).pathname)) return 'Medición de pagos';
  if ((h === 'www.facebook.com' || h === 'facebook.com') && /^https?:\/\/[^/]+\/tr(?:[/?#]|$)/i.test(url)) return 'Meta (Facebook)'; // solo el píxel, no el acceso ni los comentarios
  if (h === 'browser.events.data.microsoft.com' && !/(^|\.)(microsoft|office|office365|live|outlook|sharepoint|microsoftonline|msn|bing|xbox|windows|azure|skype|visualstudio|onedrive)\.com$|(^|\.)cloud\.microsoft$/.test(sitio)) return 'Microsoft';
  if (h === 'www.googletagmanager.com' && SIN_GTM.has(principal(sitio))) return null;
  for (let d = h; d.includes('.'); d = d.slice(d.indexOf('.') + 1)) { if (Object.hasOwn(EMPRESAS, d)) return EMPRESAS[d]; if (LISTA.has(d)) return d; }
  const p = principal(h);
  return Object.hasOwn(aprendidos, p) ? 'Aprendido: ' + p : null;
}
// Quita códigos de seguimiento (utm_source, fbclid...) sin tocar el resto del enlace.
function limpiar(url) {
  const i = url.indexOf('?'); if (i < 0) return null;
  const j = url.indexOf('#', i), fin = j < 0 ? url.length : j, partes = url.slice(i + 1, fin).split('&');
  const quedan = partes.filter((x) => !PARAMETROS.has(x.split('=')[0]));
  return quedan.length === partes.length ? null : url.slice(0, i) + (quedan.length ? '?' + quedan.join('&') : '') + url.slice(fin);
}
function tieneIdentificador(url) {
  try { for (const v of new URL(url).searchParams.values()) if (v.length >= 16 && v.length <= 200 && /^[\w\-.%=]+$/.test(v) && /\d/.test(v) && /[A-Za-z]/.test(v)) return true; } catch {}
  return false;
}
// Un dominio ajeno visto en 3 sitios distintos con un identificador único pasa a bloquearse.
function aprender(url, sitio, datos) {
  const d = principal(host(url)), s = principal(sitio);
  if (!d || !s || d === s || PERMITIDOS.has(d) || datos.aprendidos[d] || datos.noAprender.includes(d) || !tieneIdentificador(url)) return false;
  const v = datos.observados[d] = Object.hasOwn(datos.observados, d) ? datos.observados[d] : [];
  if (v.includes(s)) return false;
  v.push(s);
  if (v.length >= 3) { datos.aprendidos[d] = Date.now(); delete datos.observados[d]; }
  else { const k = Object.keys(datos.observados); if (k.length > 3000) delete datos.observados[k[0]]; }
  return true;
}
module.exports = { rastreador, limpiar, aprender, principal, idiomaDe: (pais) => D.idiomas[pais] || 'en-US', totalDominios: Object.keys(EMPRESAS).length + LISTA.size };
