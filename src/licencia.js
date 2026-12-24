// Licencias. Hay dos clases de clave:
//  - Clave de equipo: la firma el dueño con su clave privada para un equipo y una fecha. Se comprueba sin internet.
//  - Clave de tienda (Lemon Squeezy): se activa y se comprueba por internet. Apagada mientras "tienda" sea 0.
// Formato de la clave de equipo: base32 de [1][equipo: 12 letras][día de vencimiento: 2 bytes][0] + firma Ed25519 (64 bytes).
const crypto = require('crypto'), fs = require('fs'), { execFile } = require('child_process'), { EventEmitter } = require('events');
const { app, net: red } = require('electron');
const almacen = require('./almacen'), CONF = { ...require('./datos/licencia.json') };

const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', DIA = 86400e3, BASE = Date.UTC(2020, 0, 1), SIEMPRE = 0xffff, SIN_RED = 3 * DIA;
const lic = new EventEmitter();
let equipo = '', sesion = null, publica = CONF.publica;
lic.api = 'https://api.lemonsqueezy.com/v1/licenses/'; lic.conf = CONF;

const a32 = (b) => { let r = '', v = 0, n = 0; for (const x of b) { v = (v << 8) | x; n += 8; while (n >= 5) { n -= 5; r += ABC[(v >> n) & 31]; v &= (1 << n) - 1; } } return n ? r + ABC[(v << (5 - n)) & 31] : r; };
const de32 = (t) => { const o = []; let v = 0, n = 0; for (const x of t) { const i = ABC.indexOf(x); if (i < 0) return null; v = (v << 5) | i; n += 5; if (n >= 8) { n -= 8; o.push((v >> n) & 255); v &= (1 << n) - 1; } } return Buffer.from(o); };
const normal = (t) => String(t).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^FENIX/, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const finDelDia = (d) => BASE + (d + 1) * DIA + 5 * 3600e3; // medianoche en Colombia

// Devuelve { equipo, vence } si la firma es del dueño; null si no.
function leer(t) {
  const b = de32(normal(t)); if (!b || b.length !== 80 || b[0] !== 1) return null;
  const k = crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(publica, 'hex')]), format: 'der', type: 'spki' });
  if (!crypto.verify(null, b.subarray(0, 16), k, b.subarray(16))) return null;
  const d = b.readUInt16BE(13); return { equipo: b.toString('latin1', 1, 13), vence: d === SIEMPRE ? null : finDelDia(d) };
}

const correr = (c, a) => new Promise((ok) => execFile(c, a, { windowsHide: true, timeout: 8000 }, (e, s) => ok(e ? '' : s)));
async function idEquipo() {
  let id = '';
  if (process.platform === 'win32') id = ((await correr('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'])).match(/MachineGuid\s+REG_SZ\s+(\S+)/) || [])[1] || '';
  else if (process.platform === 'darwin') id = ((await correr('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'])).match(/"IOPlatformUUID" = "([^"]+)"/) || [])[1] || '';
  else try { id = fs.readFileSync('/etc/machine-id', 'utf8').trim(); } catch {}
  const d = almacen.datos;
  if (!id) { id = d.idEquipo ||= crypto.randomUUID(); almacen.guardar(); }
  // Solo se muestra un resumen: no revela el identificador real del equipo.
  return a32(crypto.createHash('sha256').update('navegador-fenix|' + id).digest()).slice(0, 12);
}

// Hora que no retrocede: atrasar el reloj del equipo no alarga la licencia. La hora de internet manda.
const ahora = () => Math.max(Date.now(), almacen.datos.relojLicencia || 0);
function estado() {
  const l = almacen.datos.licencia, e = { valida: false, fase: 'sin', vence: null, dias: null, tipo: l?.tipo || '', equipo: equipo.replace(/(.{4})(?=.)/g, '$1-'), whatsapp: CONF.whatsapp, comprar: CONF.comprar, tienda: !!CONF.tienda };
  if (!l) return e;
  if (l.tipo === 'equipo') {
    const c = leer(l.clave); if (!c || c.equipo !== equipo) return { ...e, fase: 'otra' };
    e.vence = c.vence;
  } else { if (ahora() - l.visto > SIN_RED) return { ...e, fase: 'comprobar' }; e.vence = l.vence; }
  if (e.vence && ahora() >= e.vence) return { ...e, fase: 'vencida' };
  return { ...e, valida: true, fase: 'activa', dias: e.vence ? Math.ceil((e.vence - ahora()) / DIA) : null };
}
let previa = null;
function revisar() {
  if (Date.now() > (almacen.datos.relojLicencia || 0)) { almacen.datos.relojLicencia = Date.now(); almacen.guardar(); }
  const v = estado(); actual = v.valida; if (previa !== v.valida) { const era = previa; previa = v.valida; if (era !== null) lic.emit('cambio', v); }
  return v;
}
let actual = false;

function pedir(url, datos) {
  return new Promise((ok, mal) => {
    const r = red.request({ url, session: sesion, method: datos ? 'POST' : 'GET' }), t = setTimeout(() => { r.abort(); mal(new Error('tiempo')); }, 15000);
    r.setHeader('Accept', 'application/json'); if (datos) r.setHeader('Content-Type', 'application/x-www-form-urlencoded');
    r.on('login', (i, cb) => { const c = i.isProxy && lic.credenciales?.('licencia'); c ? cb(...c) : cb(); });
    r.on('error', (e) => { clearTimeout(t); mal(e); });
    r.on('response', (x) => { let b = ''; x.on('data', (d) => { b += d; }); x.on('end', () => { clearTimeout(t); const h = Date.parse([x.headers.date].flat()[0] || ''); if (h > BASE) { almacen.datos.relojLicencia = h; almacen.guardar(); } let j = null; try { j = JSON.parse(b); } catch {} ok({ estado: x.statusCode, j }); }); });
    r.end(datos ? new URLSearchParams(datos).toString() : undefined);
  });
}
const deLaTienda = (m) => m && Number(m.store_id) === Number(CONF.tienda) && (!CONF.producto || Number(m.product_id) === Number(CONF.producto));

lic.activar = async (texto) => {
  const t = String(texto).trim(); if (!t) throw new Error('Pega tu clave.');
  const c = leer(t);
  if (c) {
    if (c.equipo !== equipo) throw new Error('Esta clave es de otro equipo. Pide una para el código que ves aquí.');
    if (c.vence && ahora() >= c.vence) throw new Error('Esta clave ya venció. Pide una nueva para renovar.');
    almacen.datos.licencia = { tipo: 'equipo', clave: normal(t) }; almacen.guardarYa(); return revisar();
  }
  if (!CONF.tienda || !/^[0-9a-f-]{30,40}$/i.test(t)) throw new Error('La clave no es válida. Cópiala completa, desde FENIX hasta el final.');
  let r; try { r = await pedir(lic.api + 'activate', { license_key: t, instance_name: 'Fenix ' + equipo }); } catch { throw new Error('No hay conexión para comprobar la clave. Revisa tu internet.'); }
  if (!r.j?.activated) throw new Error(/limit/i.test(r.j?.error || '') ? 'Esta clave ya se está usando en otro equipo.' : /expired/i.test(r.j?.error || '') ? 'Esta clave ya venció. Renueva tu suscripción.' : 'La tienda no reconoce esta clave.');
  if (!deLaTienda(r.j.meta)) { pedir(lic.api + 'deactivate', { license_key: t, instance_id: r.j.instance.id }).catch(() => {}); throw new Error('Esa clave es de otro producto.'); }
  almacen.datos.licencia = { tipo: 'tienda', clave: t, instancia: r.j.instance.id, vence: Date.parse(r.j.license_key.expires_at || '') || null, visto: ahora() }; almacen.guardarYa(); return revisar();
};
// Libera la clave de tienda para pasarla a otro equipo.
lic.quitar = async () => {
  const l = almacen.datos.licencia; if (!l) return;
  if (l.tipo === 'tienda') { let r; try { r = await pedir(lic.api + 'deactivate', { license_key: l.clave, instance_id: l.instancia }); } catch {} if (!r?.j?.deactivated) throw new Error('No se pudo liberar la clave. Revisa tu internet.'); }
  almacen.datos.licencia = null; almacen.guardarYa(); revisar();
};
lic.comprobar = async () => {
  const l = almacen.datos.licencia;
  try {
    if (l?.tipo === 'tienda') {
      const { j } = await pedir(lic.api + 'validate', { license_key: l.clave, instance_id: l.instancia });
      if (j && typeof j.valid === 'boolean' && almacen.datos.licencia === l) {
        if (j.valid && deLaTienda(j.meta)) Object.assign(l, { visto: ahora(), vence: Date.parse(j.license_key.expires_at || '') || null });
        else l.vence = Math.min(l.vence || Infinity, ahora()); // vencida, cancelada o desactivada
        almacen.guardar();
      }
    } else await pedir(lic.urlHora || 'https://www.cloudflare.com/cdn-cgi/trace');
  } catch {}
  return revisar();
};
lic.valida = () => actual;
lic.estado = estado; lic.leer = leer;
// Código de proxy (solo para clientes de confianza): ver src/proxycodigo.js
const proxyc = require('./proxycodigo');
function secretoProxy() {
  let s = almacen.datos.secretoProxy;
  if (!s) { s = almacen.datos.secretoProxy = crypto.randomBytes(32).toString('base64url'); almacen.guardar(); }
  return s;
}
lic.proxyEquipo = () => proxyc.codigoEquipo(equipo, secretoProxy());
lic.leerProxy = (codigo) => proxyc.leer(codigo, { equipo, publica, secretoB64: secretoProxy(), ahora: ahora() });
lic.iniciar = async (ses) => { sesion = ses; equipo = await idEquipo(); revisar(); };
lic.programar = () => { setTimeout(lic.comprobar, 4000); setInterval(revisar, 60e3); setInterval(lic.comprobar, 6 * 3600e3); };
if (!app.isPackaged) lic.prueba = { publica: (h) => { publica = h; }, get equipo() { return equipo; }, a32, revisar };
module.exports = lic;
