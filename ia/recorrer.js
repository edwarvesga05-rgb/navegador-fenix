// Recorre la portada y una página interior de sitios populares y anota qué peticiones hacen.
// Solo para entrenar la IA contra rastreadores: no inicia sesión ni guarda el contenido de las páginas.
const { app, BrowserWindow, session } = require('electron'), fs = require('fs'), zlib = require('zlib');
const N = Number(process.env.PARTE || 0), DE = Number(process.env.PARTES || 1), sitios = fs.readFileSync('ia/sitios.txt', 'utf8').trim().split('\n').filter((_, i) => i % DE === N);
app.userAgentFallback = app.userAgentFallback.replace(/ (?:navegador-fenix|Navegador Fenix|Electron)\/\S+/gi, '').replace(/Chrome\/(\d+)\.\S+/, 'Chrome/$1.0.0.0');
const espera = (ms) => new Promise((r) => setTimeout(r, ms)), conLimite = (p, ms) => Promise.race([p, espera(ms)]).catch(() => {});
const salida = [], host = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
let hechos = 0, buenos = 0;
async function visitar(sitio, k) {
  const ses = session.fromPartition('p' + k), w = new BrowserWindow({ show: false, width: 1280, height: 800, webPreferences: { session: ses, sandbox: true, offscreen: false } }), m = new Map(); let total = 0;
  w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); w.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  ses.setPermissionRequestHandler((_w, _p, ok) => ok(false)); ses.on('will-download', (e) => e.preventDefault());
  ses.webRequest.onSendHeaders((d) => {
    if (!/^(https?|wss?):/.test(d.url) || m.size > 900) return;
    const h = d.requestHeaders, g = (n) => h[Object.keys(h).find((x) => x.toLowerCase() === n)] || '';
    m.set(d.id, { s: sitio, u: d.url.slice(0, 1800), l: d.url.length, t: d.resourceType, m: d.method, r: host(d.referrer), f: d.frame && d.frame.parent ? host(d.frame.url) : '', b: (d.uploadData || []).reduce((a, x) => a + (x.bytes ? x.bytes.length : 0), 0), c: g('cookie').length });
  });
  ses.webRequest.onCompleted((d) => { const x = m.get(d.id); if (!x) return; const h = d.responseHeaders || {}, g = (n) => [h[Object.keys(h).find((y) => y.toLowerCase() === n)]].flat()[0] || ''; x.st = d.statusCode; x.ct = g('content-type').split(';')[0]; x.cl = Number(g('content-length')) || 0; x.sc = Object.keys(h).some((y) => y.toLowerCase() === 'set-cookie') ? 1 : 0; });
  try {
    for (const v of [1, 2]) {
      const url = v === 1 ? 'https://' + sitio + '/' : await conLimite(w.webContents.executeJavaScript(`(()=>{const l=[...document.links].map(a=>a.href).filter(h=>{try{const u=new URL(h);return u.hostname===location.hostname&&u.pathname.length>12&&!/log|sign|cuenta|account|cart|\\.(pdf|zip|exe)/i.test(h)}catch{return 0}});return l[Math.floor(l.length/2)]||''})()`), 3000);
      if (!url) break;
      await conLimite(w.loadURL(url), 15000); await espera(3500);
      await conLimite(w.webContents.executeJavaScript('(async()=>{for(let i=1;i<6;i++){scrollTo(0,i*900);await new Promise(r=>setTimeout(r,350))}})()'), 4000); await espera(2000);
    }
  } catch {}
  ses.webRequest.onSendHeaders(null); ses.webRequest.onCompleted(null); if (!w.isDestroyed()) w.destroy(); await conLimite(ses.clearStorageData(), 5000); await conLimite(ses.clearCache(), 5000);
  hechos++; if (m.size > 3) { buenos++; for (const x of m.values()) salida.push(JSON.stringify(x)); } total = m.size; console.error(`${hechos}/${sitios.length} ${sitio} ${total}`);
}
process.on('uncaughtException', () => {});
app.on('window-all-closed', () => {});
app.on('certificate-error', (e, _w, _u, _er, _c, ok) => { e.preventDefault(); ok(false); });
app.whenReady().then(async () => {
  const cola = [...sitios], fin = Date.now() + 38 * 60e3;
  await Promise.all([0, 1, 2, 3].map(async (k) => { while (cola.length && Date.now() < fin) await conLimite(visitar(cola.shift(), k), 70000); }));
  fs.writeFileSync('ia/datos.txt', zlib.brotliCompressSync(salida.join('\n')).toString('base64').replace(/(.{4000})/g, '$1\n') + '\n');
  console.error(`sitios ${hechos}, con datos ${buenos}, peticiones ${salida.length}`); app.exit();
});
