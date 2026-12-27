// VPN Fénix: dirige todo el tráfico del navegador por WireGuard o por un proxy.
const { spawn } = require('child_process');
const path = require('path'), net = require('net');
const { app, net: red } = require('electron');
const { idiomaDe } = require('./bloqueador');
const { EventEmitter } = require('events');

const NEGRO = 'socks5://127.0.0.1:9'; // destino muerto: con kill switch nada sale directo
const vpn = new EventEmitter();
let sesiones = [], proceso = null, turno = 0, reintentos = 0, conf = null, opciones = {};
vpn.estado = { fase: 'apagada', ip: '', pais: '', antes: '', zona: '', idioma: '', ciudad: '', region: '', mensaje: '', bloqueando: false };
const intentos = new Map();

const poner = (c) => { Object.assign(vpn.estado, c); vpn.emit('cambio', vpn.estado); };

async function proxy(reglas) {
  const c = reglas ? { mode: 'fixed_servers', proxyRules: reglas, proxyBypassRules: '' } : { mode: 'system' };
  await Promise.all(sesiones.map(async (s) => { await s.setProxy(c); await s.clearAuthCache(); await s.closeAllConnections(); }));
}

function leerWireguard(texto) {
  const c = { Modo: 'wireguard', PrivateKey: '', Addresses: [], DNS: [], MTU: 0, Peers: [] };
  let zona = '', p = null;
  const lista = (v) => v.split(',').map((x) => x.trim()).filter(Boolean);
  for (let l of String(texto).split(/\r?\n/)) {
    l = l.replace(/[#;].*$/, '').trim();
    if (!l) continue;
    const s = l.match(/^\[(\w+)\]$/);
    if (s) { zona = s[1].toLowerCase(); if (zona === 'peer') c.Peers.push(p = { PublicKey: '', PresharedKey: '', Endpoint: '', AllowedIPs: [], Keepalive: 0 }); continue; }
    const i = l.indexOf('='); if (i < 0) continue;
    const k = l.slice(0, i).trim().toLowerCase(), v = l.slice(i + 1).trim();
    if (zona === 'interface') {
      if (k === 'privatekey') c.PrivateKey = v;
      if (k === 'address') c.Addresses.push(...lista(v));
      if (k === 'dns') c.DNS.push(...lista(v).filter((x) => net.isIP(x)));
      if (k === 'mtu') c.MTU = parseInt(v, 10) || 0;
    } else if (zona === 'peer') {
      if (k === 'publickey') p.PublicKey = v;
      if (k === 'presharedkey') p.PresharedKey = v;
      if (k === 'endpoint') p.Endpoint = v;
      if (k === 'allowedips') p.AllowedIPs.push(...lista(v));
      if (k === 'persistentkeepalive') p.Keepalive = parseInt(v, 10) || 0;
    }
  }
  if (!c.PrivateKey || !c.Addresses.length) throw new Error('Al archivo le falta PrivateKey o Address en [Interface].');
  if (!c.Peers.length || c.Peers.some((x) => !x.PublicKey || !x.Endpoint)) throw new Error('Al archivo le falta PublicKey o Endpoint en [Peer].');
  if (!c.DNS.length) c.DNS = ['1.1.1.1'];
  return c;
}

function validar(c) {
  if (c.tipo === 'wireguard') { leerWireguard(c.texto); return { tipo: 'wireguard', texto: String(c.texto), nombre: String(c.nombre || 'WireGuard').slice(0, 80) }; }
  if (!['pais', 'socks5', 'http', 'https'].includes(c.tipo)) throw new Error('Tipo de conexión no válido.');
  const host = String(c.host || '').trim().replace(/^[a-z0-9]+:\/\//i, '').replace(/\/.*$/, ''), puerto = Number(c.puerto);
  if (!/^[\w.-]+$/.test(host)) throw new Error('Escribe la dirección del servidor, sin http:// ni barras.');
  if (!(Number.isInteger(puerto) && puerto > 0 && puerto < 65536)) throw new Error('El puerto debe estar entre 1 y 65535.');
  const b = { tipo: c.tipo, host, puerto, usuario: String(c.usuario || '').trim(), clave: String(c.clave || '').trim(), nombre: String(c.nombre || '').trim().slice(0, 80) || `${host}:${puerto}` };
  if (c.tipo !== 'pais') return b;
  b.usuario = b.usuario.split('__')[0]; // por si lo pegaron con __cr.xx
  if (!b.usuario) throw new Error('Escribe el usuario de tu cuenta.');
  return { ...b, pais: /^[a-z]{2}$/.test(c.pais) ? c.pais : '' };
}

function ayudante(json, mio) {
  const sis = `${process.platform}-${process.arch}`;
  const exe = path.join(app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'bin'), sis, 'fenix-vpn' + (process.platform === 'win32' ? '.exe' : ''));
  return new Promise((ok, mal) => {
    const p = proceso = spawn(exe, [], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    let sal = '', listo = false;
    const t = setTimeout(() => mal(new Error('El cliente VPN no respondió.')), 15000);
    p.on('error', () => { clearTimeout(t); mal(new Error('No se pudo iniciar el cliente VPN. Revisa si el antivirus lo bloqueó.')); });
    p.stdin.on('error', () => {});
    p.stdout.on('data', (d) => {
      sal += d;
      const m = sal.match(/^LISTO (\d+)/m), e = sal.match(/^ERROR (.*)/m);
      if (m && !listo) { listo = true; clearTimeout(t); ok(`socks5://127.0.0.1:${m[1]}`); }
      if (e) { clearTimeout(t); mal(new Error(e[1])); }
    });
    p.on('exit', () => {
      clearTimeout(t); mal(new Error('El cliente VPN se cerró.'));
      if (listo && mio === turno) caida();
    });
    p.stdin.write(JSON.stringify(json) + '\n');
  });
}
function matar() { const p = proceso; proceso = null; if (p) { p.removeAllListeners('exit'); p.kill(); } }

// session.fetch no responde a la clave del proxy; net.request sí.
function pedir(s, url, ms) {
  return new Promise((ok, mal) => {
    const r = red.request({ url, session: s, cache: 'no-store' }), t = setTimeout(() => { r.abort(); mal(new Error('timeout')); }, ms), fin = (f, x) => { clearTimeout(t); f(x); };
    let veces = 0;
    r.on('login', (i, cb) => { const c = i.isProxy && ++veces < 2 && vpn.credenciales('interna' + Math.random()); if (!c && i.isProxy) rechazado = true; c ? cb(...c) : cb(); });
    r.on('error', (e) => fin(mal, e));
    r.on('response', (x) => { let b = ''; x.on('data', (d) => { b += d; if (b.length > 1e5) r.abort(); }); x.on('error', (e) => fin(mal, e)); x.on('end', () => x.statusCode === 200 ? fin(ok, b) : fin(mal, new Error('comprobación'))); });
    r.end();
  });
}
async function ipPublica(s) {
  const t = await pedir(s, vpn.urlPrueba || 'https://www.cloudflare.com/cdn-cgi/trace', 20000);
  return { ip: (t.match(/^ip=(.*)$/m) || [])[1] || '', pais: (t.match(/^loc=(.*)$/m) || [])[1] || '' };
}

vpn.iniciar = (ses, op) => { sesiones = ses; opciones = op; };
vpn.bloquear = () => proxy(NEGRO);
vpn.validar = validar;
vpn.leerWireguard = leerWireguard;
vpn.activa = () => vpn.estado.fase !== 'apagada';
// Usuario y clave para el proxy. El país va como sufijo del usuario: usuario__cr.co
vpn.credenciales = (clave) => {
  if (!vpn.activa() || !conf || !conf.usuario) return null;
  if (intentos.size > 500) intentos.clear();
  const a = intentos.get(clave), n = a && Date.now() - a.t < 8000 ? a.n + 1 : 1; intentos.set(clave, { n, t: Date.now() });
  if (n > 2) { rechazado = true; return null; } // clave mala: no insistir
  return [conf.usuario + (conf.tipo === 'pais' && conf.pais ? `__cr.${conf.pais}` : ''), conf.clave];
};
let rechazado = false;
const validarZona = (z) => { try { if (z) new Intl.DateTimeFormat('en', { timeZone: z }); return z || ''; } catch { return ''; } };
async function zonaHoraria(s) {
  const pedirJSON = async (url) => { try { return JSON.parse(await pedir(s, url, 8000)); } catch { return null; } };
  const a = await pedirJSON(vpn.urlZona || 'https://ipwho.is/?fields=success,country_code,timezone,city,region');
  const da = a && { zona: validarZona(a.timezone && a.timezone.id), pais: a.country_code || '', ciudad: a.city || '', region: a.region || '' };
  if (da && da.ciudad) return { ...da, idioma: idiomaDe(da.pais) };
  // Respaldo: si ipwho.is falla o no da ciudad, probar ipapi.co (muestra ciudad más seguido).
  const b = await pedirJSON(vpn.urlZona2 || 'https://ipapi.co/json/');
  const db = b && { zona: validarZona(b.timezone), pais: b.country_code || '', ciudad: b.city || '', region: b.region || '' };
  const r = (db && (db.ciudad || db.pais)) ? db : (da || { zona: '', pais: '', ciudad: '', region: '' });
  return { ...r, idioma: idiomaDe(r.pais) };
}

vpn.conectar = async (c, { automatica = false } = {}) => {
  const mio = ++turno;
  matar();
  if (!automatica) reintentos = 0;
  conf = c; rechazado = false; intentos.clear();
  let antes = '';
  if (!vpn.activa() && !automatica) {
    poner({ fase: 'conectando', mensaje: '', ip: '', pais: '', antes: '' });
    try { antes = (await ipPublica(sesiones[0])).ip; } catch {}
    if (mio !== turno) return;
  } else antes = vpn.estado.antes;
  poner({ fase: 'conectando', mensaje: '', ip: '', pais: '', zona: '', idioma: '', ciudad: '', region: '', antes, bloqueando: true });
  await proxy(NEGRO);
  try {
    let reglas;
    if (c.tipo === 'wireguard') reglas = await ayudante(leerWireguard(c.texto), mio);
    else if (c.tipo === 'socks5') reglas = await ayudante({ Modo: 'socks5', Servidor: `${c.host}:${c.puerto}`, Usuario: c.usuario, Clave: c.clave }, mio);
    else reglas = `${c.tipo === 'pais' ? 'http' : c.tipo}://${c.host}:${c.puerto}`;
    if (mio !== turno) return;
    await proxy(reglas);
    // Solo se marca "conectada" cuando hay tráfico real por el túnel.
    const r = await ipPublica(sesiones[0]);
    if (mio !== turno) return;
    const z = await zonaHoraria(sesiones[0]);
    if (mio !== turno) return;
    reintentos = 0;
    const pais = r.pais || z.pais || '', otro = c.tipo === 'pais' && c.pais && pais && pais.toLowerCase() !== c.pais;
    poner({ fase: 'conectada', ip: r.ip, pais, zona: z.zona, idioma: z.idioma, ciudad: z.ciudad || '', region: z.region || '', bloqueando: false,
      mensaje: antes && antes === r.ip ? 'El servidor responde, pero tu IP pública no cambió.' : otro ? 'El servidor te dio una IP de otro país. Vuelve a conectar o prueba con otro.' : '' });
  } catch (e) {
    if (mio !== turno) return;
    await fallo(rechazado ? 'El servidor rechazó el usuario o la contraseña.' : /TUNNEL/.test(e.message) ? 'El servidor rechazó la conexión. Puede faltar saldo o no haber IPs en ese país.' : e.message === 'comprobación' || /net::|timeout|aborted/i.test(e.message) ? 'El servidor no respondió. Revisa la configuración o prueba con otro.' : e.message);
  }
};
async function fallo(mensaje) {
  matar();
  const bloquear = opciones.killSwitch();
  await proxy(bloquear ? NEGRO : null);
  poner({ fase: bloquear ? 'error' : 'apagada', ip: '', pais: '', zona: '', idioma: '', ciudad: '', region: '', mensaje, bloqueando: bloquear });
}
async function caida() {
  if (reintentos++ < 3) { poner({ fase: 'conectando', mensaje: 'Se cayó la conexión. Reconectando…', bloqueando: true }); return vpn.conectar(conf, { automatica: true }); }
  return fallo('La VPN se desconectó.');
}
vpn.desconectar = async () => {
  ++turno; matar();
  await proxy(null);
  poner({ fase: 'apagada', ip: '', pais: '', zona: '', idioma: '', ciudad: '', region: '', antes: '', mensaje: '', bloqueando: false });
};
vpn.cerrar = () => { ++turno; matar(); };
module.exports = vpn;
