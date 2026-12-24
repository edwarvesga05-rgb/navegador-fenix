// Código de proxy: permite al dueño entregar sus credenciales de proxy a un cliente de confianza.
// - Firmado con Ed25519 (misma clave que las licencias): nadie puede inventarlo.
// - Atado al equipo del cliente (campo eq): no sirve en otro equipo.
// - Con vencimiento opcional.
// - Las credenciales van cifradas con AES-256-GCM, con una clave que sale del secreto del equipo
//   (que viaja en el "código de equipo" FXD, no en el código de proxy FXP), así un tercero que
//   intercepte solo el código FXP no puede leer el usuario ni la clave.
const crypto = require('crypto');
const DIA = 86400e3, BASE = Date.UTC(2020, 0, 1), SIEMPRE = -1;
const finDelDia = (d) => BASE + (d + 1) * DIA + 5 * 3600e3; // medianoche en Colombia
const b64 = (b) => Buffer.from(b).toString('base64url');
const deB64 = (t) => Buffer.from(String(t), 'base64url');
const spki = (hex) => crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(hex, 'hex')]), format: 'der', type: 'spki' });
const claveAES = (equipo, secretoB64) => crypto.createHash('sha256').update('fenix-proxy|' + equipo + '|' + secretoB64).digest();

// El cliente envía esto al dueño. Lleva su código de equipo y su secreto (para cifrar las credenciales).
const codigoEquipo = (equipo, secretoB64) => `FXD.${equipo}.${secretoB64}`;

function cifrar(equipo, secretoB64, usuario, clave) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', claveAES(equipo, secretoB64), iv);
  const ct = Buffer.concat([c.update(JSON.stringify({ u: usuario, c: clave }), 'utf8'), c.final()]);
  return { nc: b64(iv), ct: b64(Buffer.concat([ct, c.getAuthTag()])) };
}

// Construye el código de proxy (lo usa el generador; también sirve para pruebas). firmar(mensajeBytes)->Buffer de 64.
function crear({ equipo, secretoB64, tipo, host, puerto, pais = '', nombre = '', usuario, clave, dia = SIEMPRE }, firmar) {
  const { nc, ct } = cifrar(equipo, secretoB64, usuario, clave);
  const datos = { v: 2, eq: equipo, exp: dia, t: tipo, h: host, p: puerto, pa: pais, n: nombre, nc, ct };
  const msg = Buffer.from(JSON.stringify(datos), 'utf8');
  return 'FXP.' + b64(msg) + '.' + b64(firmar(msg));
}

// Lee y valida un código de proxy para ESTE equipo. Devuelve la config o lanza un error claro.
function leer(codigo, { equipo, publica, secretoB64, ahora = Date.now() }) {
  const p = String(codigo).trim().split('.');
  if (p.length !== 3 || p[0] !== 'FXP') throw new Error('Ese no es un código de proxy. Cópialo completo, desde FXP.');
  let msg, sig;
  try { msg = deB64(p[1]); sig = deB64(p[2]); } catch { throw new Error('El código está incompleto o mal copiado.'); }
  if (sig.length !== 64 || !crypto.verify(null, msg, spki(publica), sig)) throw new Error('El código no es válido. Pídele uno nuevo a quien te vendió Fénix.');
  let d; try { d = JSON.parse(msg.toString('utf8')); } catch { throw new Error('El código está dañado.'); }
  if (d.v !== 2) throw new Error('Ese código es de otra versión. Pide uno nuevo.');
  if (d.eq !== equipo) throw new Error('Este código es de otro equipo. Pide uno para el código de equipo que ves aquí.');
  if (d.exp >= 0 && ahora >= finDelDia(d.exp)) throw new Error('Este código ya venció. Pide uno nuevo para renovar.');
  let u, c;
  try {
    const raw = deB64(d.ct), tag = raw.subarray(raw.length - 16), dec = crypto.createDecipheriv('aes-256-gcm', claveAES(equipo, secretoB64), deB64(d.nc));
    dec.setAuthTag(tag);
    ({ u, c } = JSON.parse(Buffer.concat([dec.update(raw.subarray(0, raw.length - 16)), dec.final()]).toString('utf8')));
  } catch { throw new Error('No se pudieron leer las credenciales. Usa el código de equipo que te muestra ESTE equipo.'); }
  return { tipo: d.t, host: d.h, puerto: d.p, usuario: u, clave: c, pais: d.pa || '', nombre: d.n || '', vence: d.exp >= 0 ? finDelDia(d.exp) : null };
}
module.exports = { crear, leer, codigoEquipo, claveAES, SIEMPRE, finDelDia };
