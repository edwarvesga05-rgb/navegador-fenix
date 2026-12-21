// IA contra rastreadores: un clasificador pequeño (8 KB) que funciona dentro de Fénix y no envía nada fuera.
// Aprendió de peticiones reales de cientos de webs a distinguir rastreo por la forma de cada petición.
const fs = require('fs'), path = require('path');
const { b: SESGO, d: DENSOS, esc: ESCALA } = require('./datos/ia.json'), bin = fs.readFileSync(path.join(__dirname, 'datos', 'ia.bin')), PESOS = new Int8Array(bin.buffer, bin.byteOffset, bin.length);
const TIPOS = new Set(['subFrame', 'script', 'image', 'xhr', 'ping', 'other']), EXT = new Set('js css png jpg jpeg gif svg webp woff woff2 ttf mp4 m3u8 ts json html php aspx ico mp3 avif'.split(' '));
// Verificación de tarjetas (3D Secure): no es rastreo, la IA no la toca.
// Cosas que la IA nunca bloquea: accesos, verificación humana, avisos de cookies, chat, mapas, video, pagos.
// secureacs: verificación de tarjetas (3D Secure). Edwar decidió no bloquearla.
const PROTEGIDO = /(3ds|threeds|3-?d-?secure|tdsecure|secureacs|securesuite|[/.]acs\d*[/.]|arcot|outseer|modirum|netcetera|tokenex|cardinalcommerce|redsys|secureacs|recaptcha|captcha|consent|cookie-?(script|law|bot|yes|first|info|hub)|onetrust|cookielaw|truste|trustarc|didomi|usercentrics|cmp\.|privacy-mgmt|sourcepoint|osano|termly|iubenda|tarteaucitron|civiccomputing|liveperson|lpsnmedia|intercom|zendesk|zdassets|tawk\.to|crisp\.chat|livechat|drift|freshchat|freshworks|helpscout|qualified\.com|callbell|cariai|s1gateway|\.my\.site\.com|force\.com|placeholder|maps\.|\/maps\/|login|signin|accounts?\.|auth|sso\.|oauth|identity|checkout|payment|pay\.|bank|challenges\.cloudflare|youtube\.com\/(embed|youtubei)|vimeo|player|playlist|manifest|\.m3u8|\.mpd|avatar|translate|subscribe|swg\/|incapsula|stream|paypal|stripe|mercadopago|mlstatic|wompi|payu|epayco|placetopay|fingerprint|fpjs|iovation|maxmind|datadome|perimeterx|forter|riskified|signifyd|arkoselabs|seon)/i;
// Antifraude, pagos y accesos: bloquearlos rompe compras e inicios de sesión.
const ESENCIAL = /(^|\.)(fingerprint(js)?\.(com|io)|fpjs\.(io|sh|pro)|openfpcdn\.io|fpcdn\.io|iovation\.com|iesnare\.com|maxmind\.com|mmapiws\.com|siftscience\.com|sift\.com|forter\.com|riskified\.com|kount\.(com|net)|kaptcha\.com|perimeterx\.net|px-c(loud|dn|lient)\.net|datadome\.co|captcha-delivery\.com|online-metrix\.net|threatmetrix\.com|signifyd\.com|seon\.io|seondf\.com|arkoselabs\.com|funcaptcha\.(com|co)|hcaptcha\.com|recaptcha\.net|ravelin\.(com|net)|clearsale\.com\.br|konduto\.com|nsure\.ai|accertify\.(net|com)|castle\.io|biocatch\.com|humansecurity\.com|deviceinfresolver\.com|paypal(objects)?\.com|stripe\.(com|network)|mercadopago\.com|mlstatic\.com|payu\.(com|in)|payulatam\.com|epayco\.co|wompi\.co|placetopay\.com|braintree(gateway|-api)?\.com|adyen\.com|klarna(cdn)?\.(com|net)|gstatic\.com|googleapis\.com|auth0\.com|okta\.com)$|(^|\.)(perfdrive\.com|shieldsquare\.(com|net)|radware\.com|radwarecloud\.(com|net)|kasada\.io|queue-it\.net|human\.com|humansecurity\.com|hcaptcha\.com|geetest\.com|awswaf\.com|imperva\.com)$/;
// En bancos y gobierno la IA no actúa. En las pasarelas de pago sí, pero nunca contra sus propios servidores ni el antifraude.
const DELICADO = /(banc|bank|bbva|davivienda|nequi|daviplata|colpatria|itau|caja|(^|\.)(bci\.cl|macro\.com\.ar|galicia\.ar|santander\.|scotia|hsbc|nubank|nu\.com|bold\.co|addi\.com)|credit|(^|\.)pse\.|(^|\.)(gov|gob|gub|mil)(\.[a-z]{2})?$)/;
// Ni las webs principales (www.) ni los servicios que arman contenido visible de tiendas.
// Pasarelas de pago: la IA solo puede cortar sus avisos de medición (ping e imágenes), nunca el pago ni el antifraude.
const PASARELA = /(^|\.)(paypal|paypalobjects|stripe|stripecdn|mercadopago|mercadolibre|mlstatic|wompi|payulatam|payu|epayco|placetopay)\.[a-z.]+$/;
const LOGICA = /^www\.|(^|\.)(assets\.adobedtm\.com|vtex(commercestable)?\.com(\.br)?|myvtex\.com|vtexassets\.com|vnforapps\.com|niubiz\.com\.pe|pusher\.com|pusherapp\.com|zoom\.us|bitmovin\.com|graph\.facebook\.com|syndication\.twimg\.com|dash\.cloudflare\.com|rebuyengine\.com)$|(^|\.)((apis|cse|play|translate|news|scholar|firebase|myaccount|drive|docs|meet|www)\.google\.[a-z.]+|gstatic\.com|googleapis\.com|googleusercontent\.com|gravatar\.com|wp\.com|parastorage\.com|wixstatic\.com|shopify(cdn)?\.com|cloudinary\.com|imgix\.net|scene7\.com|jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|bootstrapcdn\.com|jquery\.com|fontawesome\.com|typekit\.net|github(usercontent|assets)\.com)$|(^|\.)(duckduckgo|adobedc|adobeioruntime|cnstrc|constructor|pandect|ketchcdn|ketchjs|scarabresearch|sail-personalize|indigitall|attn|reelevant|optimonk|bitespeed|getresponse|bbcl|useinsider|optimizely|visualwebsiteoptimizer|vwo|dynamicyield|abtasty|kameleoon|monetate|richrelevance|nosto|emarsys|bloomreach|exponea|connectif|curalate|croct|algolia|bazaarvoice|yotpo|trustpilot|salesmanago|retailrocket)\.[a-z.]{2,8}$/;
const IMAGEN = /\.(jpe?g|png|webp|avif|svg|ico)$/i;
const azar = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ (s.charCodeAt(i) & 255), 16777619); x >>>= 0; return (x ^ (x >>> 15)) & 8191; };
const entropia = (s) => { if (!s) return 0; const c = new Map(); for (const k of s) c.set(k, (c.get(k) || 0) + 1); let e = 0; for (const v of c.values()) e -= v / s.length * Math.log2(v / s.length); return e; };
const digitos = (s) => { let n = 0; for (const c of s) if (c >= '0' && c <= '9') n++; return n / Math.max(1, s.length); };

// Probabilidad de que una petición a otra empresa sea rastreo. host en minúsculas.
function probabilidad(u, host, tipo, metodo, enMarco, subida) {
  let r = u.slice(u.indexOf('://') + 3); const c = r.search(/[/?#]/); r = c < 0 ? '' : r.slice(c); r = r.split('#')[0];
  const i = r.indexOf('?'), ruta = (i < 0 ? r : r.slice(0, i)).toLowerCase(), q = i < 0 ? '' : r.slice(i + 1), seg = ruta.split('/').filter(Boolean);
  const pares = q ? q.split('&').filter(Boolean).map((p) => { const k = p.indexOf('='); return k < 0 ? [p, ''] : [p.slice(0, k), p.slice(k + 1)]; }) : [];
  const ult = seg.at(-1) || '', pt = ult.lastIndexOf('.'), ext = pt < 0 ? '' : ult.slice(pt + 1), et = host.split('.');
  let ids = 0, urls = 0, nums = 0, mayor = 0;
  for (const [, v] of pares) { if (v.length >= 16 && v.length <= 200 && /\d/.test(v) && /[a-z]/i.test(v)) ids++; if (/^http/i.test(v)) urls++; if (/^\d{10,13}$/.test(v)) nums++; if (v.length > mayor) mayor = v.length; }
  const d = [Math.min(u.length, 2000) / 500, Math.min(pares.length, 40) / 10, Math.min(ids, 8) / 4, Math.min(urls, 4) / 2, Math.min(nums, 4) / 2, Math.min(mayor, 1000) / 250, Math.min(seg.length, 10) / 5, Math.min(et.length, 7) / 4, Math.min(host.length, 60) / 30,
    digitos(host), entropia(ruta.slice(0, 120)) / 5, digitos(ruta), +!seg.length, +!ext, +(metodo !== 'GET'), +!!enMarco, Math.min(Math.log1p(subida || 0) / 8, 1.5), +/^[0-9a-f-]{16,}$/i.test(ult.split('.')[0]), seg.reduce((a, x) => Math.max(a, x.length), 0) / 100];
  const f = new Set(), pon = (s) => f.add(azar(s));
  pon('t:' + tipo); pon('e:' + (EXT.has(ext) ? ext : ext ? 'x' : '')); pon('t:' + tipo + '/' + (pares.length ? 'q' : '-') + (ext ? '.' : ''));
  for (const x of (et.length > 1 ? et.slice(0, -1).join('.') : host).match(/[a-z]+|[0-9]+/g) || []) { pon('h:' + x); if (x.length > 5) { const y = '^' + x + '$'; for (let k = 0; k < y.length - 3; k++) pon('g:' + y.slice(k, k + 4)); } }
  pon('z:' + et.at(-1)); if (et.length > 2) pon('s:' + et[0].replace(/[0-9]+/g, '0'));
  for (const s of seg.slice(0, 8)) for (const x of (s.match(/[a-z]+|[0-9]+/g) || []).slice(0, 8)) if (x.length > 1 && !/\d/.test(x[0]) && x.length < 20) pon('r:' + x);
  if (ult && ult.length < 24) pon('u:' + ult.replace(/[0-9]+/g, '0'));
  for (const [k] of pares.slice(0, 30)) if (k.length < 24) pon('q:' + k.toLowerCase().replace(/[0-9]+/g, '0'));
  let z = SESGO; for (let k = 0; k < d.length; k++) z += d[k] * DENSOS[k]; for (const k of f) z += PESOS[k] * ESCALA;
  return 1 / (1 + Math.exp(-z));
}
// slack-edge.com en slack.com: misma marca, no es un tercero.
const marca = (d) => d.split('.')[0].replace(/(cdn|static|img|images|assets|media|edge|content|-)+/g, '');
const mismaMarca = (a, b) => { const x = marca(a), y = marca(b); return (x.length > 3 && b.includes(x)) || (y.length > 3 && a.includes(y)); };

// true si la IA está lo bastante segura. Con scripts y marcos exige más, porque bloquearlos por error rompe páginas.
function rastrea({ url, host, dominio, dominioSitio, tipo, metodo, enMarco, subida }) {
  if (!TIPOS.has(tipo) || dominio === dominioSitio || mismaMarca(dominio, dominioSitio) || ESENCIAL.test(host) || LOGICA.test(host) || DELICADO.test(dominioSitio)) return false;
  const ruta = url.split('?')[0]; if (PROTEGIDO.test(ruta.slice(0, 160)) && !(PASARELA.test(host) && (tipo === 'ping' || tipo === 'image'))) return false; // de las pasarelas, sus avisos de medición sí puede cortarlos
  if (tipo === 'image' && IMAGEN.test(ruta) && url.length - ruta.length < 60) return false; // fotos normales
  return probabilidad(url, host, tipo, metodo, enMarco, subida) > (tipo === 'script' || tipo === 'subFrame' ? .97 : tipo === 'other' ? .95 : .9);
}
module.exports = { rastrea, probabilidad };
