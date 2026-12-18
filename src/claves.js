// Contraseñas guardadas. Se cifran con el llavero del sistema (almacen.js) y solo
// se ofrecen en el mismo origen exacto donde se guardaron.
const almacen = require('./almacen');
const lista = () => almacen.leerClaves();
const origenValido = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.hostname === 'localhost' || x.hostname === '127.0.0.1' || (process.env.FENIX_PRUEBA && x.protocol === 'http:') ? x.origin : null; } catch { return null; } };
const de = (url) => { const o = origenValido(url); return o ? lista().filter((c) => c.origen === o) : []; };
function poner(origen, usuario, clave) {
  const l = lista(), i = l.findIndex((c) => c.origen === origen && c.usuario === usuario);
  if (i >= 0) l[i].clave = clave; else l.push({ id: Math.max(0, ...l.map((c) => c.id)) + 1, origen, usuario, clave });
  almacen.ponerClaves(l);
}
const quitar = (id) => almacen.ponerClaves(lista().filter((c) => c.id !== id));

function leerCsv(t) {
  const filas = [[]]; let c = '', dentro = false;
  t = t.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (dentro) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else dentro = false; } else c += x; }
    else if (x === '"') dentro = true;
    else if (x === ',') { filas.at(-1).push(c); c = ''; }
    else if (x === '\n') { filas.at(-1).push(c.replace(/\r$/, '')); c = ''; filas.push([]); }
    else c += x;
  }
  filas.at(-1).push(c); return filas;
}
function importar(texto) {
  const [cab, ...f] = leerCsv(texto), col = (n) => cab.findIndex((x) => x.trim().toLowerCase() === n), u = col('url'), n = col('username'), p = col('password');
  if (u < 0 || n < 0 || p < 0) throw new Error('Ese archivo no es una exportación de contraseñas de Chrome.');
  let total = 0; const l = lista();
  let id = Math.max(0, ...l.map((c) => c.id));
  for (const r of f) {
    const o = origenValido(r[u]); if (!o || !r[p]) continue;
    const ya = l.find((c) => c.origen === o && c.usuario === r[n]);
    if (ya) ya.clave = r[p]; else l.push({ id: ++id, origen: o, usuario: r[n] || '', clave: r[p] });
    total++;
  }
  almacen.ponerClaves(l); return total;
}
function favoritosDeHtml(t) {
  const ent = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }, d = (s) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ent[e]);
  return [...t.matchAll(/<A\s[^>]*?HREF="(https?:[^"]+)"[^>]*>([^<]*)<\/A>/gi)].map((m) => ({ url: d(m[1]), titulo: d(m[2]).trim() || d(m[1]) }));
}
module.exports = { lista, de, poner, quitar, importar, favoritosDeHtml, origenValido };
