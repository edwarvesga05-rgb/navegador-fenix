// Abre webs reales con el bloqueo apagado y encendido y compara lo que se ve. No publica nada.
const { app, BrowserWindow, session } = require('electron'), B = require('../src/bloqueador'), IA = require('../src/ia');
const EMP = require('../src/datos/empresas.json');
const TODAS = 'yahoo.com tiendasjumbo.co elektra.mx elektra.com.mx lacoste.com exito.com carulla.com olimpica.com xataka.com genbeta.com offcorss.com velez.com.co cromantic.com alkosto.com ktronix.com eltiempo.com futbolred.com biobiochile.cl tucarro.com.co metrocuadrado.com fincaraiz.com.co imdb.com reddit.com temu.com shein.com wired.com puma.com avianca.com directvgo.com espn.com.co'.split(' '), PARTE = +process.env.PARTE || 0, S = TODAS.filter((_, i) => i % 8 === PARTE);
const espera = (ms) => new Promise((r) => setTimeout(r, ms)), limite = (p, ms) => Promise.race([p.catch(() => null), espera(ms).then(() => null)]);
app.userAgentFallback = app.userAgentFallback.replace(/ (?:navegador-fenix|Electron)\/\S+/gi, '').replace(/Chrome\/(\d+)\.\S+/, 'Chrome/$1.0.0.0');
let n = 0;
async function mirar(sitio, bloquear) {
  const ses = session.fromPartition('r' + ++n), w = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: ses, sandbox: true } }); let cortadas = 0, errores = new Set(), doc = 0; const q = new Set();
  w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); ses.setPermissionRequestHandler((_a, _b, ok) => ok(false));
  ses.webRequest.onBeforeRequest((d, ok) => { let s = ''; try { s = new URL(w.webContents.getURL()).hostname; } catch {} let e = bloquear && d.resourceType !== 'mainFrame' && B.rastreador(d.url, s, {});
    if (!e && s && /^ia/.test(bloquear) && d.resourceType !== 'mainFrame') try { const h = new URL(d.url).hostname; let f = false; try { f = !!d.frame?.parent; } catch {} const delicado = d.resourceType === 'script' || d.resourceType === 'subFrame'; if ((bloquear === 'iaTodo' || !delicado) && IA.rastrea({ url: d.url, host: h, dominio: B.principal(h), dominioSitio: B.principal(s), tipo: d.resourceType, metodo: d.method, enMarco: f, subida: 0 })) e = 'IA:' + h + ':' + d.resourceType; } catch {}
    if (e) { cortadas++; q.add(e); } ok({ cancel: !!e }); });
  ses.webRequest.onCompleted((d) => { if (d.resourceType === 'mainFrame') doc = d.statusCode; });
  w.webContents.on('console-message', (e) => { const m = String(e.message || ''); if (/Uncaught/.test(m)) errores.add(m.slice(0, 110)); });
  await limite(w.loadURL('https://www.' + sitio + '/').catch(() => w.loadURL('https://' + sitio + '/')), 20000); await espera(5000);
  const r = await limite(w.webContents.executeJavaScript(`(()=>{const v=e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1};return{t:(document.body?.innerText||'').length,i:[...document.images].filter(e=>v(e)&&e.naturalWidth>1).length,a:document.links.length,b:[...document.querySelectorAll('button,input')].filter(v).length,h:document.documentElement.scrollHeight}})()`), 4000);
  w.destroy(); return { ...(r || { t: -1, i: 0, a: 0, b: 0, h: 0 }), doc, cortadas, errores: [...errores], q: [...q] };
}
process.on('uncaughtException', () => {}); app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const cola = [...S];
  await Promise.all([0, 1, 2].map(async () => { while (cola.length) { const s = cola.shift(); for (let k = 0; k < 3; k++) for (const v of [false, 'toda', 'iaTodo']) { const r = await mirar(s, v); console.log('R:' + JSON.stringify({ s, v, t: r.t, i: r.i, a: r.a, b: r.b, e: r.errores, q: r.q.filter((x) => x.startsWith('IA:')) })); } } })); app.exit();
});
