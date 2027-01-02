// Complementos (extensiones de Chrome) — SOLO Windows.
// Electron solo carga extensiones "desempaquetadas" (no .crx directo) y apoya
// una parte del sistema de extensiones de Chrome. Por eso: descargamos el .crx
// desde la Chrome Web Store, le quitamos la cabecera, lo descomprimimos en una
// carpeta y lo cargamos. Se recargan al iniciar. Algunas extensiones (p.ej. las
// de VPN que usan chrome.proxy) no funcionarán aunque se instalen.
const { app, session, net, dialog } = require('electron');
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const EventEmitter = require('events');

const WIN = process.platform === 'win32';
const comp = new EventEmitter();
let ses = null; // sesión de navegación donde viven las extensiones
const rutas = {}; // id de la extensión -> carpeta en disco

const carpeta = () => path.join(app.getPath('userData'), 'complementos');
const api = () => ses.extensions || ses; // Electron nuevo expone ses.extensions; el viejo, en la sesión

// --- .crx: cabecera "Cr24" (v2 o v3) + un ZIP normal a continuación ---
function quitarCabecera(buf) {
  if (buf.length > 16 && buf.toString('latin1', 0, 4) === 'Cr24') {
    const v = buf.readUInt32LE(4);
    if (v === 2) return buf.subarray(16 + buf.readUInt32LE(8) + buf.readUInt32LE(12));
    if (v === 3) return buf.subarray(12 + buf.readUInt32LE(8));
  }
  return buf;
}

// --- Lector ZIP mínimo (directorio central + inflate con zlib) ---
function descomprimir(buf, destino) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 22 - 65536; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('El archivo no es un complemento válido (.crx o .zip).');
  let off = buf.readUInt32LE(eocd + 16), total = buf.readUInt16LE(eocd + 10);
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('El complemento está dañado.');
    const metodo = buf.readUInt16LE(off + 10), tam = buf.readUInt32LE(off + 20);
    const nlen = buf.readUInt16LE(off + 28), elen = buf.readUInt16LE(off + 30), clen = buf.readUInt16LE(off + 32);
    const lho = buf.readUInt32LE(off + 42), nombre = buf.toString('utf8', off + 46, off + 46 + nlen);
    off += 46 + nlen + elen + clen;
    if (nombre.includes('..') || path.isAbsolute(nombre)) continue; // rutas peligrosas
    const ruta = path.join(destino, nombre);
    if (nombre.endsWith('/')) { fs.mkdirSync(ruta, { recursive: true }); continue; }
    if (buf.readUInt32LE(lho) !== 0x04034b50) continue;
    const dinicio = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const datos = buf.subarray(dinicio, dinicio + tam);
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    fs.writeFileSync(ruta, metodo === 0 ? datos : zlib.inflateRawSync(datos));
  }
}

// --- Descargar el .crx de la Chrome Web Store por su id ---
function descargar(id) {
  return new Promise((ok, mal) => {
    const url = `https://clients2.google.com/service/update2/crx?response=redirect&acceptformat=crx2,crx3&prodversion=${process.versions.chrome}&x=id%3D${id}%26installsource%3Dondemand%26uc`;
    const r = net.request(url), trozos = []; // net sigue las redirecciones por defecto
    const t = setTimeout(() => { r.abort(); mal(new Error('La descarga tardó demasiado.')); }, 60000);
    r.on('response', (res) => {
      if (res.statusCode !== 200) { clearTimeout(t); r.abort(); return mal(new Error('No se pudo descargar el complemento (código ' + res.statusCode + ').')); }
      res.on('data', (d) => { trozos.push(d); if (trozos.reduce((a, b) => a + b.length, 0) > 60e6) { clearTimeout(t); r.abort(); mal(new Error('El complemento es demasiado grande.')); } });
      res.on('end', () => { clearTimeout(t); ok(Buffer.concat(trozos)); });
      res.on('error', (e) => { clearTimeout(t); mal(e); });
    });
    r.on('error', (e) => { clearTimeout(t); mal(e); });
    r.end();
  });
}

async function instalarBuffer(buf) {
  if (!WIN) throw new Error('Los complementos solo están disponibles en la versión de Windows.');
  if (!ses) throw new Error('El navegador aún se está iniciando, intenta de nuevo.');
  const dest = path.join(carpeta(), 'x' + crypto.randomBytes(6).toString('hex'));
  fs.mkdirSync(dest, { recursive: true });
  try {
    descomprimir(quitarCabecera(buf), dest);
    if (!fs.existsSync(path.join(dest, 'manifest.json'))) throw new Error('Ese archivo no es una extensión de Chrome (no tiene manifest.json).');
    const ext = await api().loadExtension(dest, { allowFileAccess: true });
    rutas[ext.id] = dest;
    cacheBarra = null; comp.emit('cambio');
    return { id: ext.id, nombre: ext.name };
  } catch (e) { fs.rmSync(dest, { recursive: true, force: true }); throw e; }
}

async function instalarEnlace(texto) {
  const m = String(texto || '').match(/[a-p]{32}/); // el id de una extensión son 32 letras a-p
  if (!m) throw new Error('No reconocí el enlace. Pega la dirección de la extensión en la Chrome Web Store.');
  return instalarBuffer(await descargar(m[0]));
}

async function instalarArchivo() {
  const r = await dialog.showOpenDialog({ title: 'Elige el complemento', filters: [{ name: 'Complemento de Chrome', extensions: ['crx', 'zip'] }], properties: ['openFile'] });
  if (r.canceled) return null;
  const buf = await fs.promises.readFile(r.filePaths[0]);
  if (buf.length > 60e6) throw new Error('El complemento es demasiado grande.');
  return instalarBuffer(buf);
}

function quitar(id) {
  if (!ses) return;
  try { api().removeExtension(id); } catch {}
  if (rutas[id]) { fs.rmSync(rutas[id], { recursive: true, force: true }); delete rutas[id]; }
  cacheBarra = null; comp.emit('cambio');
}

function lista() {
  if (!ses || !WIN) return [];
  try { return api().getAllExtensions().map((e) => ({ id: e.id, nombre: e.name, version: e.manifest?.version || e.version || '' })); } catch { return []; }
}

// --- Barra de iconos: el icono y si tiene ventana (popup) cada extensión ---
const tipoImg = (p) => /\.svg$/i.test(p) ? 'image/svg+xml' : /\.jpe?g$/i.test(p) ? 'image/jpeg' : /\.webp$/i.test(p) ? 'image/webp' : 'image/png';
function iconoRel(a, m) {
  let ic = (a && a.default_icon) || m.icons || null;
  if (!ic) return null;
  if (typeof ic === 'string') return ic;
  const tam = Object.keys(ic).map(Number).filter(Boolean).sort((x, y) => x - y);
  const s = tam.find((n) => n >= 32) ?? tam[tam.length - 1];
  return ic[s] || ic[String(s)] || null;
}
let cacheBarra = null;
function barra() {
  if (!ses || !WIN) return [];
  if (cacheBarra) return cacheBarra;
  try {
    return cacheBarra = api().getAllExtensions().map((ext) => {
      const m = ext.manifest || {}, a = m.action || m.browser_action || m.page_action || null, rel = iconoRel(a, m);
      let icono = null;
      if (rel && rutas[ext.id]) { try { icono = 'data:' + tipoImg(rel) + ';base64,' + fs.readFileSync(path.join(rutas[ext.id], rel.replace(/^\//, ''))).toString('base64'); } catch {} }
      return { id: ext.id, nombre: ext.name, icono, popup: !!(a && a.default_popup) };
    });
  } catch { return []; }
}
function accion(id) {
  const ext = api().getAllExtensions().find((e) => e.id === id);
  if (!ext) return null;
  const m = ext.manifest || {}, a = m.action || m.browser_action || m.page_action || {}, base = 'chrome-extension://' + id + '/';
  const op = m.options_page || (m.options_ui && m.options_ui.page);
  return { nombre: ext.name, popup: a.default_popup ? base + String(a.default_popup).replace(/^\//, '') : null, opciones: op ? base + String(op).replace(/^\//, '') : null };
}

async function iniciar(sesion) {
  ses = sesion;
  if (!WIN) return; // solo Windows carga extensiones al arrancar
  const dir = carpeta();
  if (!fs.existsSync(dir)) return;
  for (const nombre of fs.readdirSync(dir)) {
    const ruta = path.join(dir, nombre);
    try {
      if (!fs.statSync(ruta).isDirectory() || !fs.existsSync(path.join(ruta, 'manifest.json'))) continue;
      const ext = await api().loadExtension(ruta, { allowFileAccess: true });
      rutas[ext.id] = ruta;
    } catch (e) { console.error('No se pudo cargar el complemento', nombre, e.message); }
  }
}

module.exports = { iniciar, instalarEnlace, instalarArchivo, quitar, lista, barra, accion, on: (...a) => comp.on(...a), soportado: WIN, _quitarCabecera: quitarCabecera, _descomprimir: descomprimir };
