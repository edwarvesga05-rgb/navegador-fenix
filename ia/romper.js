// Abre webs reales con el bloqueo apagado y encendido y compara lo que se ve. No publica nada.
const { app, BrowserWindow, session } = require('electron'), B = require('../src/bloqueador'), IA = require('../src/ia');
const EMP = require('../src/datos/empresas.json');
const S = 'homecenter.com.co falabella.com.co sodimac.cl falabella.com exito.com jumbocolombia.com olimpica.com alkosto.com ktronix.com dafiti.com.co avianca.com latamairlines.com adidas.co zara.com eltiempo.com infobae.com fincaraiz.com.co metrocuadrado.com claro.com.co tigo.com.co easy.cl paris.cl liverpool.com.mx coppel.com elektra.mx plazavea.com.pe fravega.com carulla.com makro.com.co d1.com.co panamericana.com.co tiendasjumbo.co arturocalle.com totto.com studiof.com.co offcorss.com velez.com.co decathlon.com.co ikea.com.co pepeganga.com cruzverde.com.co larebajavirtual.com farmatodo.com.co cinecolombia.com tuboleta.com wingo.com jetsmart.com copaair.com haceb.com leonisa.com agaval.com flamingo.com.co mercadoni.com.co locatelcolombia.com tennis.com.co gef.com.co puntoblanco.com spring.com.co seven-seven.com americanino.com chevignon.com.co bata.com.co bosi.com.co nafnaf.com.co cromantic.com blushbar.com tugo.co jamar.com homesentry.co mattelsa.net stradivarius.com mango.com bershka.com lacoste.com puma.com'.split(' ');
const espera = (ms) => new Promise((r) => setTimeout(r, ms)), limite = (p, ms) => Promise.race([p.catch(() => null), espera(ms).then(() => null)]);
app.userAgentFallback = app.userAgentFallback.replace(/ (?:navegador-fenix|Electron)\/\S+/gi, '').replace(/Chrome\/(\d+)\.\S+/, 'Chrome/$1.0.0.0');
let n = 0;
async function mirar(sitio, bloquear) {
  const ses = session.fromPartition('r' + ++n), w = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: ses, sandbox: true } }); let cortadas = 0, errores = new Set(), doc = 0; const q = new Set();
  w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); ses.setPermissionRequestHandler((_a, _b, ok) => ok(false));
  ses.webRequest.onBeforeRequest((d, ok) => { let s = ''; try { s = new URL(w.webContents.getURL()).hostname; } catch {} let e = bloquear && d.resourceType !== 'mainFrame' && B.rastreador(d.url, s, {}); const vieja = Object.values(EMP).includes(e); if ((bloquear === 'vieja' && !vieja) || (bloquear === 'nueva' && vieja) || (bloquear === 'sinAdobe' && e === 'Adobe') || (bloquear === 'sinGTM' && /googletagmanager/.test(d.url))) e = null;  if (e) { cortadas++; q.add(e); } ok({ cancel: !!e }); });
  ses.webRequest.onCompleted((d) => { if (d.resourceType === 'mainFrame') doc = d.statusCode; });
  w.webContents.on('console-message', (e) => { const m = String(e.message || ''); if (/Uncaught/.test(m)) errores.add(m.slice(0, 110)); });
  await limite(w.loadURL('https://www.' + sitio + '/').catch(() => w.loadURL('https://' + sitio + '/')), 20000); await espera(5000);
  const r = await limite(w.webContents.executeJavaScript(`(()=>{const v=e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1};return{t:(document.body?.innerText||'').length,i:[...document.images].filter(e=>v(e)&&e.naturalWidth>1).length,a:document.links.length,b:[...document.querySelectorAll('button,input')].filter(v).length,h:document.documentElement.scrollHeight}})()`), 4000);
  w.destroy(); return { ...(r || { t: -1, i: 0, a: 0, b: 0, h: 0 }), doc, cortadas, errores: [...errores], q: [...q] };
}
process.on('uncaughtException', () => {}); app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const cola = [...S];
  await Promise.all([0, 1, 2].map(async () => { while (cola.length) { const s = cola.shift(); for (let k = 0; k < 1; k++) for (const v of [false, 'vieja', 'toda', false]) { const r = await mirar(s, v); console.log('R:' + JSON.stringify({ s, v, t: r.t, i: r.i, a: r.a, b: r.b, q: r.q })); } } })); app.exit();
});
