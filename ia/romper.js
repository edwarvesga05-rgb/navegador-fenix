// Abre webs reales con el bloqueo apagado y encendido y compara lo que se ve. No publica nada.
const { app, BrowserWindow, session } = require('electron'), B = require('../src/bloqueador'), IA = require('../src/ia');
const S = 'google.com youtube.com facebook.com instagram.com wikipedia.org x.com tiktok.com whatsapp.com netflix.com amazon.com mercadolibre.com.co mercadolibre.com.mx eltiempo.com elespectador.com semana.com caracoltv.com noticiascaracol.com noticiasrcn.com bluradio.com wradio.com.co larepublica.co portafolio.co elcolombiano.com elpais.com.co elheraldo.co pulzo.com futbolred.com winsports.co exito.com falabella.com.co homecenter.com.co alkosto.com ktronix.com olimpica.com jumbocolombia.com linio.com.co dafiti.com.co rappi.com.co bancolombia.com davivienda.com bbva.com.co bancodebogota.com nequi.com.co pse.com.co dian.gov.co gov.co avianca.com latamairlines.com despegar.com.co booking.com airbnb.com.co claro.com.co movistar.com.co tigo.com.co etb.com unal.edu.co sena.edu.co elpais.com marca.com as.com infobae.com clarin.com lanacion.com.ar eluniversal.com.mx milenio.com cnnespanol.cnn.com bbc.com espn.com.co computrabajo.com.co elempleo.com fincaraiz.com.co metrocuadrado.com tucarro.com.co olx.com.co linkedin.com reddit.com pinterest.com twitch.tv spotify.com microsoft.com apple.com samsung.com nike.com adidas.co zara.com hm.com shein.com aliexpress.com temu.com ebay.com paypal.com canva.com github.com stackoverflow.com'.split(' ');
const espera = (ms) => new Promise((r) => setTimeout(r, ms)), limite = (p, ms) => Promise.race([p.catch(() => null), espera(ms).then(() => null)]);
app.userAgentFallback = app.userAgentFallback.replace(/ (?:navegador-fenix|Electron)\/\S+/gi, '').replace(/Chrome\/(\d+)\.\S+/, 'Chrome/$1.0.0.0');
let n = 0;
async function mirar(sitio, bloquear) {
  const ses = session.fromPartition('r' + ++n), w = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: ses, sandbox: true } }); let cortadas = 0, errores = new Set(), doc = 0; const q = new Set();
  w.webContents.setAudioMuted(true); w.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); ses.setPermissionRequestHandler((_a, _b, ok) => ok(false));
  ses.webRequest.onBeforeRequest((d, ok) => { let s = ''; try { s = new URL(w.webContents.getURL()).hostname; } catch {} const e = bloquear && d.resourceType !== 'mainFrame' && B.rastreador(d.url, s, {}); if (e) { cortadas++; q.add(e); } ok({ cancel: !!e }); });
  ses.webRequest.onCompleted((d) => { if (d.resourceType === 'mainFrame') doc = d.statusCode; });
  w.webContents.on('console-message', (e) => { const m = String(e.message || ''); if (/Uncaught/.test(m)) errores.add(m.slice(0, 110)); });
  await limite(w.loadURL('https://www.' + sitio + '/').catch(() => w.loadURL('https://' + sitio + '/')), 20000); await espera(5000);
  const r = await limite(w.webContents.executeJavaScript(`(()=>{const v=e=>{const r=e.getBoundingClientRect();return r.width>1&&r.height>1};return{t:(document.body?.innerText||'').length,i:[...document.images].filter(e=>v(e)&&e.naturalWidth>1).length,a:document.links.length,b:[...document.querySelectorAll('button,input')].filter(v).length,h:document.documentElement.scrollHeight}})()`), 4000);
  w.destroy(); return { ...(r || { t: -1, i: 0, a: 0, b: 0, h: 0 }), doc, cortadas, errores: [...errores], q: [...q] };
}
process.on('uncaughtException', () => {}); app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const cola = [...S];
  await Promise.all([0, 1, 2].map(async () => { while (cola.length) { const s = cola.shift(), off = await mirar(s, false), on = await mirar(s, true), off2 = await mirar(s, false); console.log('R:' + JSON.stringify({ s, off, on, off2 })); } })); app.exit();
});
