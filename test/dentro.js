const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { app } = require('electron');
module.exports = (F) => app.whenReady().then(async () => {
  const espera = (ms) => new Promise((r) => setTimeout(r, ms)); let mal = 0;
  const ver = (n, c, x = '') => { console.log(c ? 'BIEN ' : 'MAL  ', n, c ? '' : x); if (!c) mal++; };
  const hasta = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await espera(60)) { try { const r = await f(); if (r) return r; } catch {} } return false; };
  const js = (c, p = F.activa) => p.wc.executeJavaScript(c, true);
  const cap = async (n) => { if (!process.env.FENIX_CAPTURAS) return; await espera(400); const d = process.env.FENIX_CAPTURAS; fs.writeFileSync(path.join(d, n + '-ui.png'), (await F.ui.webContents.capturePage()).toPNG()); fs.writeFileSync(path.join(d, n + '-pag.png'), (await F.activa.wc.capturePage()).toPNG()); };
  const visitas = [], cab = {}, tienda = { store: 77, valida: true, usada: false, liberada: false };
  const srv = http.createServer((q, r) => {
    visitas.push(q.headers.host + q.url); cab[q.url] = q.headers;
    if (q.url === '/archivo') { r.setHeader('content-disposition', 'attachment; filename="hola.txt"'); return r.end('hola'); }
    if (q.url === '/doc.pdf') { r.setHeader('content-type', 'application/pdf'); return r.end(fs.readFileSync(path.join(__dirname, 'prueba.pdf'))); }
    if (q.url === '/basica') { const a = q.headers.authorization; if (a !== 'Basic ' + Buffer.from('ana:si').toString('base64')) { r.writeHead(401, { 'www-authenticate': 'Basic realm="r"' }); return r.end('no'); } return r.end('dentro'); }
    if (q.url.startsWith('/acceso')) { r.setHeader('content-type', 'text/html'); return r.end('<title>Acceso</title><form action="/entro" method="post"><input type="text" name="u"><input type="password" name="p"><button id="b">Entrar</button></form>'); }
    if (q.url.startsWith('/licencias/')) { const que = q.url.split('/')[2], meta = { store_id: tienda.store, product_id: 5 }, license_key = { expires_at: new Date(Date.now() + 30 * 86400e3).toISOString() }; if (que === 'deactivate') tienda.liberada = true; r.setHeader('content-type', 'application/json');
      return r.end(JSON.stringify(que === 'activate' ? tienda.usada ? { activated: false, error: 'This license key has reached the activation limit.' } : { activated: true, error: null, license_key, instance: { id: 'i1' }, meta } : que === 'validate' ? { valid: tienda.valida, license_key, meta } : { deactivated: true })); }
    if (q.url === '/trace') return r.end('ip=200.1.2.3\nloc=CO\n');
    if (q.url === '/favicon.ico') return setTimeout(() => { r.setHeader('set-cookie', 'tardia=1; max-age=9999'); r.end('x'); }, 900); // respuesta lenta a propósito
    r.setHeader('content-type', 'text/html; charset=utf-8'); r.setHeader('set-cookie', 'a=1; max-age=9999');
    if (q.url === '/marco') return r.end('<script>parent.postMessage(navigator.hardwareConcurrency,"*")</script>');
    r.end(`<title>Página ${q.url}</title><h1>gato gato</h1><a id=n target=_blank href=/nueva>x</a><img src="http://doubleclick.net/x.gif"><script>window.temprano=navigator.hardwareConcurrency;onmessage=e=>window.marco=e.data</script><iframe src="http://otro.prueba:8099/marco"></iframe>${q.url.startsWith('/conia') ? '<img src="http://sync.adpixel.prueba:8099/cookie_sync?uid=a1b2c3d4e5f6a7b8c9&redir=http%3A%2F%2Fx.y&n=${Date.now()}">' : ''}`);
  }).listen(8099);
  const ir = async (u) => { F.ir(u); return hasta(() => F.activa.wc.getURL().startsWith(u) && !F.activa.wc.isLoading()); };
  const HUELLA = `(()=>{const c=document.createElement('canvas');c.width=200;c.height=60;const g=c.getContext('2d');g.fillStyle='#c41';g.fillRect(0,0,200,60);g.fillStyle='#fff';g.font='20px sans-serif';g.fillText('Fenix',5,30);return c.toDataURL()})()`;
  try {
    // Licencias: sin clave no se navega
    const L = F.licencia, c2 = require('crypto'), par = c2.generateKeyPairSync('ed25519'), DIA = 86400e3, hoyD = Math.floor((Date.now() - 5 * 3600e3 - Date.UTC(2020, 0, 1)) / DIA);
    L.prueba.publica(par.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex')); L.urlHora = 'http://hora.prueba:8099/hora';
    const firmar = (eq, d, k = par.privateKey) => { const b = Buffer.alloc(16); b[0] = 1; b.write(eq, 1, 'latin1'); b.writeUInt16BE(d, 13); return 'FENIX' + L.prueba.a32(Buffer.concat([b, c2.sign(null, b, k)])); };
    const falla = async (t) => { try { await L.activar(t); return ''; } catch (e) { return e.message; } };
    ver('sin licencia abre la página de activación', await hasta(() => F.activa && F.activa.wc.getTitle() === 'Licencia')); await cap('licencia');
    F.ir('http://uno.prueba:8099/gratis'); await espera(700); ver('sin licencia no navega', F.activa.wc.getURL().startsWith('fenix://licencia') && !visitas.some((v) => v.includes('gratis')), visitas);
    F.activa.wc.loadURL('http://uno.prueba:8099/gratis2').catch(() => {}); await espera(900); ver('ni cargando la dirección directamente', !visitas.some((v) => v.includes('gratis')) && F.activa.wc.getURL().startsWith('fenix://licencia'), F.activa.wc.getURL());
    const EQ = L.prueba.equipo, buena = firmar(EQ, hoyD + 30); ver('código de equipo estable', /^[0-9A-HJKMNP-TV-Z]{12}$/.test(EQ), EQ);
    ver('rechaza texto cualquiera', /no es válida/.test(await falla('hola'))); ver('rechaza clave de otro equipo', /otro equipo/.test(await falla(firmar('ABCDEFGH1234', hoyD + 30)))); ver('rechaza clave vencida', /venció/.test(await falla(firmar(EQ, hoyD - 1))));
    ver('rechaza clave falsificada', /no es válida/.test(await falla(firmar(EQ, hoyD + 999, c2.generateKeyPairSync('ed25519').privateKey)))); ver('rechaza clave modificada', /no es válida/.test(await falla(buena.slice(0, 30) + (buena[30] === '0' ? '1' : '0') + buena.slice(31)))); ver('sigue sin licencia', !L.valida());
    await F.ACC.licenciaActivar(' ' + buena.toLowerCase().replace(/(.{20})/g, '$1\n') + ' '); ver('activa una clave buena, aunque venga partida', L.valida() && L.estado().dias >= 30, JSON.stringify(L.estado()));
    await hasta(() => F.activa && F.activa.wc.getTitle() === 'Nueva pestaña'); await cap('inicio');
    ver('dirección con dominio', F.resolver('ejemplo.com/a') === 'https://ejemplo.com/a'); ver('texto va al buscador', F.resolver('qué es un fénix').startsWith('https://duckduckgo.com/?q=')); ver('localhost', F.resolver('localhost:3000') === 'http://localhost:3000');
    ver('carga una web', await ir('http://uno.prueba:8099/a')); await hasta(() => js('window.marco'));
    ver('la web no ve la API interna', await js('typeof fenix') === 'undefined'); ver('bloquea rastreadores', await hasta(() => F.activa.bloqueados === 1, 8000), F.activa.bloqueados);
    ver('antidetect actúa antes de los scripts', await js('temprano') === 8, await js('temprano')); ver('antidetect en marcos', await js('marco') === 8, await js('marco'));
    ver('funciones parecen nativas', /native code/.test(await js('HTMLCanvasElement.prototype.toDataURL.toString()')));
    ver('marco vacío también protegido', await js(`(()=>{const f=document.createElement('iframe');document.body.append(f);return f.contentWindow.navigator.hardwareConcurrency})()`) === 8);
    ver('sin batería', await js('typeof navigator.getBattery') === 'undefined');
    const ua = cab['/a']['user-agent']; ver('sin rastro de Electron', !/electron|fenix/i.test(ua) && /Chrome\/\d+\.0\.0\.0/.test(ua), ua); console.log('      ' + ua); ver('señal Sec-GPC', cab['/a']['sec-gpc'] === '1');
    const h1 = await js(HUELLA), h1b = await js(HUELLA); await ir('http://dos.prueba:8099/b'); const h2 = await js(HUELLA);
    ver('huella estable en un sitio', h1 === h1b); ver('huella distinta entre sitios', h1 !== h2);
    await F.ACC.nuevaIdentidad(); await hasta(() => !F.activa.wc.isLoading()); await espera(300); ver('nueva identidad cambia la huella', h2 !== await js(HUELLA)); ver('nueva identidad borra cookies de otros sitios', !(await F.sesiones()[0].cookies.get({ domain: 'uno.prueba' })).length);
    await F.ACC.ajuste({ clave: 'antidetect', valor: false }); await ir('http://uno.prueba:8099/c'); const r1 = await js(HUELLA); await ir('http://dos.prueba:8099/c'); ver('al desactivarlo no altera nada', r1 === await js(HUELLA)); await F.ACC.ajuste({ clave: 'antidetect', valor: true });

    // Emulador de sistema (PC): presentar otro sistema de forma coherente
    const gl = '(()=>{try{const g=document.createElement("canvas").getContext("webgl")||document.createElement("canvas").getContext("experimental-webgl");if(!g)return"sin-webgl";const e=g.getExtension("WEBGL_debug_renderer_info");return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):"sin-ext"}catch(x){return"err"}})()';
    F.ACC.sistema({ on: true, id: 'windows' }); await ir('http://uno.prueba:8099/win');
    ver('UA de Windows en la cabecera', /Windows NT 10\.0; Win64; x64/.test(cab['/win']['user-agent']), cab['/win']['user-agent']);
    ver('client hint de plataforma Windows', cab['/win']['sec-ch-ua-platform'] === '"Windows"' && /Google Chrome/.test(cab['/win']['sec-ch-ua']));
    ver('navigator dice Windows', await js('navigator.platform') === 'Win32' && /Windows NT/.test(await js('navigator.userAgent')));
    // userAgentData solo existe en HTTPS; si está, debe cuadrar. ('sin-uad' = este sitio es HTTP)
    ver('alta entropía coherente (si hay userAgentData)', await js("(navigator.userAgentData?navigator.userAgentData.getHighEntropyValues(['platformVersion']).then(r=>r.platformVersion):Promise.resolve('sin-uad'))").then((r) => r === '15.0.0' || r === 'sin-uad'));
    ver('pantalla de escritorio y sin táctil', await js('screen.width') === 1920 && await js('navigator.maxTouchPoints') === 0);
    await cap('barra-sistema');
    { const r = await js(gl); ver('WebGL de Windows (si hay)', r === 'sin-webgl' || /NVIDIA/.test(r), r); }
    F.ACC.sistema({ on: true, id: 'android' }); await ir('http://uno.prueba:8099/and');
    ver('UA de Android móvil', /Android 14; Pixel 8/.test(cab['/and']['user-agent']) && cab['/and']['sec-ch-ua-mobile'] === '?1');
    ver('Android: táctil en JS', await js('navigator.maxTouchPoints') === 5 && await js('navigator.platform') === 'Linux armv81');
    F.ACC.sistema({ on: true, id: 'ios' }); await ir('http://uno.prueba:8099/ios');
    ver('UA de iPhone (Safari)', /iPhone; CPU iPhone OS/.test(cab['/ios']['user-agent']) && /Safari\/604/.test(cab['/ios']['user-agent']));
    ver('iOS sin client hints', cab['/ios']['sec-ch-ua'] === undefined && cab['/ios']['sec-ch-ua-platform'] === undefined);
    ver('iOS sin userAgentData y plataforma iPhone', await js('navigator.userAgentData') === undefined && await js('navigator.platform') === 'iPhone');
    for (const sid of ['windows', 'mac', 'linux', 'android', 'ios', 'harmony']) { F.ACC.sistema({ on: true, id: sid }); await espera(260); await cap('sis-' + sid); }
    F.ACC.sistema({ on: false, id: 'windows' }); await ir('http://uno.prueba:8099/real');
    ver('apagado vuelve al equipo real', !/Win64; x64\) AppleWebKit.*Chrome|Pixel 8|iPhone; CPU/.test(cab['/real']['user-agent']) && cab['/real']['sec-ch-ua-platform'] !== '"Windows"', cab['/real']['user-agent']);
    ver('atrás', (F.ORDENES.atras(), await hasta(() => F.activa.wc.getURL().includes('uno.prueba')))); await hasta(() => !F.activa.wc.isLoading());
    const n = F.pestanas.length; await js('document.getElementById("n").click()'); ver('enlace en pestaña nueva', await hasta(() => F.pestanas.length === n + 1 && F.activa.wc.getURL().endsWith('/nueva')));
    await hasta(() => js('document.readyState==="complete"')); await espera(500); ver('pestaña nueva usa la sesión protegida por la VPN', F.activa.wc.session === F.sesiones()[0]); ver('pestaña nueva bloquea rastreadores', await hasta(() => F.activa.bloqueados === 1, 8000), F.activa.bloqueados); ver('antidetect en pestaña nueva', await js('temprano') === 8, JSON.stringify([await js('temprano'), await js('navigator.hardwareConcurrency'), F.activa.wc.getLastWebPreferences().preload, F.activa.wc.getLastWebPreferences().nodeIntegrationInSubFrames]));
    const antes = F.activa.wc.getURL(); await js('location.href="fenix://ajustes/"').catch(() => {}); await espera(400); ver('una web no abre páginas internas', F.activa.wc.getURL() === antes, F.activa.wc.getURL());
    F.ORDENES.marcar(); ver('favorito', F.almacen.datos.favoritos.length === 1); await cap('web');
    F.ORDENES.cerrar(F.activa.id); ver('cerrar pestaña', F.pestanas.length === n); ver('historial', F.almacen.datos.historial.length >= 4);
    const k = F.almacen.datos.historial.length; F.ORDENES.privada(); await espera(300); await ir('http://tres.prueba:8099/p'); ver('privada sin historial', F.almacen.datos.historial.length === k); ver('privada sin cookies ajenas', !cab['/p'].cookie); await cap('privada'); F.ORDENES.cerrar(F.activa.id); const vacia = async () => !(await F.sesiones()[1].cookies.get({})).length; await hasta(vacia, 5000); await espera(1500); ver('privada limpia al cerrar', await vacia(), JSON.stringify(await F.sesiones()[1].cookies.get({})));
    for (let i = 0; i < 12; i++) { F.ORDENES.privada(); F.ir('http://tres.prueba:8099/p' + i); await espera(40 + i * 12); F.ORDENES.cerrar(F.activa.id); await espera(60); } await hasta(vacia, 5000); await espera(1500); ver('privada limpia aunque se cierre cargando', await vacia(), JSON.stringify(await F.sesiones()[1].cookies.get({})));
    F.sesiones()[0].on('will-download', (_e, i) => i.setSavePath(path.join(app.getPath('userData'), 'hola.txt'))); F.activa.wc.downloadURL('http://uno.prueba:8099/archivo'); ver('descarga', await hasta(() => F.ACC.descargas()[0]?.estado === 'lista'));
    F.ir('http://uno.prueba:1/'); ver('página de error', await hasta(() => F.activa.wc.getURL().startsWith('fenix://error'))); await cap('error');

    // Vencimiento y trampas con el reloj
    const D = F.almacen.datos, guardada = D.licencia; D.licencia = { tipo: 'equipo', clave: firmar(EQ, hoyD + 1).slice(5) }; L.prueba.revisar(); F.avisarVencimiento(); ver('avisa antes de vencer', /vence en/.test(F.avisoActual()?.texto), F.avisoActual()?.texto); F.responderAviso({ id: F.avisoActual().id });
    D.relojLicencia = Date.now() + 5 * DIA; L.prueba.revisar(); ver('atrasar el reloj no alarga la licencia', !L.valida() && L.estado().fase === 'vencida'); await hasta(() => F.activa.wc.getTitle() === 'Licencia'); await cap('vencida'); F.ir('http://uno.prueba:8099/zeta'); await espera(500); ver('vencida no navega', !visitas.some((v) => v.includes('/zeta')));
    await L.comprobar(); ver('la hora de internet corrige el reloj', L.valida() && Math.abs(D.relojLicencia - Date.now()) < 10000, D.relojLicencia - Date.now());
    D.licencia = { tipo: 'equipo', clave: firmar(EQ, 65535).slice(5) }; L.prueba.revisar(); ver('clave sin vencimiento', L.valida() && L.estado().vence === null);
    // Tienda en línea simulada
    Object.assign(L.conf, { tienda: 77, producto: 5 }); L.api = 'http://tienda.prueba:8099/licencias/'; const KT = '38b1460a-5104-4067-a91d-77b872934d51';
    tienda.store = 78; ver('rechaza claves de otra tienda', /otro producto/.test(await falla(KT))); tienda.store = 77; tienda.usada = true; ver('rechaza clave usada en otro equipo', /otro equipo/.test(await falla(KT))); tienda.usada = false; D.licencia = null; L.prueba.revisar(); await L.activar(KT); ver('activa clave de la tienda', L.valida() && D.licencia.tipo === 'tienda');
    D.licencia.visto -= 4 * DIA; L.prueba.revisar(); ver('sin comprobar varios días se detiene', L.estado().fase === 'comprobar'); await L.comprobar(); ver('al comprobar vuelve', L.valida()); tienda.valida = false; await L.comprobar(); ver('suscripción cancelada deja de servir', !L.valida());
    tienda.valida = true; await L.comprobar(); await L.quitar(); ver('libera la clave', !D.licencia && tienda.liberada); Object.assign(L.conf, { tienda: 0, producto: 0 }); D.licencia = guardada; L.prueba.revisar(); ver('queda activa para seguir', L.valida()); await espera(300);

    // Antideteck 2.0
    const B = F.antid; ver('reconoce la empresa', B.rastreador('https://static.hotjar.com/x.js', 'ejemplo.com', {}) === 'Hotjar'); ver('no bloquea al propio sitio', !B.rastreador('https://cdn.taboola.com/x', 'www.taboola.com', {}));
    ver('limpia enlaces', B.limpiar('https://a.co/x?id=5&utm_source=f&b=%20z&fbclid=9#s') === 'https://a.co/x?id=5&b=%20z#s' && B.limpiar('https://a.co/?gclid=1') === 'https://a.co/' && B.limpiar('https://a.co/?id=1') === null);
    const dd = { aprendidos: {}, observados: {}, noAprender: [] }; for (const s of ['a.com', 'a.com', 'b.com.co', 'x.b.com.co']) B.aprender('https://t.raro.net/p?u=abc123def456ghi789', s, dd); ver('aún no aprende con 2 sitios', !dd.aprendidos['raro.net']); B.aprender('https://t.raro.net/p?u=abc123def456ghi789', 'c.com', dd); ver('aprende con 3 sitios', !!dd.aprendidos['raro.net'] && B.rastreador('https://z.raro.net/', 'd.com', dd.aprendidos) === 'Aprendido: raro.net');
    for (const i of 'x'.repeat(8)) B.aprender('https://pay.paypal.com/p?u=abc123def456ghi789', 's' + Math.random().toString(36).slice(2) + '.com', dd); ver('no aprende servicios esenciales', !dd.aprendidos['paypal.com']);
    await F.sesiones()[0].cookies.set({ url: 'http://otro.prueba:8099/', name: 'ajena', value: '1' }); delete cab['/marco']; F.ir('http://uno.prueba:8099/limpio?utm_source=z&id=7'); await hasta(() => F.activa.wc.getURL() === 'http://uno.prueba:8099/limpio?id=7' && cab['/marco']); ver('enlace limpio al navegar', F.activa.wc.getURL() === 'http://uno.prueba:8099/limpio?id=7', F.activa.wc.getURL());
    await hasta(() => cab['/marco']); ver('quita cookies de terceros en marcos', cab['/marco'] && (!cab['/marco'].cookie), JSON.stringify(cab['/marco']?.cookie)); ver('cuenta por empresa', await hasta(() => F.activa.empresas.Google === 1, 8000), JSON.stringify(F.activa.empresas));
    // Lista ampliada, sitios permitidos e IA en modo solo avisar
    ver('lista ampliada', B.totalDominios > 50000 && B.rastreador('https://cdn.adnxs.com/a', 'ejemplo.com', {}) && ['www.google.com', 'www.youtube.com', 'js.stripe.com', 'www.paypal.com', 'fpjs.io', 'accounts.google.com', 'cdn.jsdelivr.net', 'www.bancolombia.com'].every((h) => !B.rastreador(`https://${h}/a`, 'ejemplo.com', {})));
    const IA = require('../src/ia'), rs = { tipo: 'image', metodo: 'GET', enMarco: false, subida: 0 }, pide = (url, sit, o = {}) => { const h = new URL(url).hostname; return IA.rastrea({ ...rs, ...o, url, host: h, dominio: B.principal(h), dominioSitio: sit }); }; const PIX = 'https://cm.empresa-nueva.com/cookie_sync?partner=x&uid=a1b2c3d4e5f6a7b8c9&gdpr=0&redir=https%3A%2F%2Fa.b';
    ver('IA reconoce un rastreo desconocido', pide(PIX, 'ejemplo.com')); ver('IA no actúa en bancos ni gobierno', !pide(PIX, 'bancolombia.com') && !pide(PIX, 'dian.gov.co')); ver('IA respeta antifraude, verificación y fotos', !pide('https://collector-x.px-cloud.net/api/v2/collector', 'ejemplo.com', { tipo: 'xhr', metodo: 'POST' }) && !pide('https://www.google.com/recaptcha/api.js', 'ejemplo.com', { tipo: 'script' }) && !pide('https://fotos.otra.com/img/casa.jpg', 'ejemplo.com'));
    { const r = (u, s = 'tienda.com') => B.rastreador(u, s, {}); ver('píxel de Facebook sí, acceso y comentarios no', r('https://www.facebook.com/tr/?id=1') && r('https://www.facebook.com/tr?id=1') && !r('https://www.facebook.com/trabajos') && !r('https://www.facebook.com/x/oauth/status') && !r('https://www.facebook.com/plugins/comments.php') && !r('https://www.facebook.com/tr/', 'www.facebook.com'));
      ver('medición de Microsoft fuera de Microsoft', r('https://browser.events.data.microsoft.com/OneCollector/1.0/') && !r('https://browser.events.data.microsoft.com/OneCollector/1.0/', 'outlook.com')); }
    ver('IA bloquea Evergage', pide('https://comunicacioncelularsa.us-5.evergage.com/api2/event/claro?event=eyJhIjoxfQ&userId=a1b2c3d4e5f6a7b8', 'claro.com.co', { tipo: 'xhr', metodo: 'POST' }));
    ver('IA en pasarelas: rastreos sí, el pago no', pide(PIX, 'paypal.com') && pide(PIX, 'wompi.co') && !pide('https://www.paypal.com/xoplatform/logger/api/logger?uid=a1b2c3d4e5f6a7b8c9', 'tienda.com', { tipo: 'xhr', metodo: 'POST' }) && !pide('https://checkout.wompi.co/p/?public-key=a1b2c3d4e5f6a7b8c9', 'tienda.com', { tipo: 'subFrame' }) && !pide(PIX, 'pse.com.co'));
    { const r = (u) => B.rastreador(u, 'tienda.com', {}); ver('mide pagos: corta la medición, no el pago ni el antifraude', ['https://r.stripe.com/b', 'https://www.paypal.com/xoplatform/logger/api/logger', 'https://api.mercadolibre.com/melidata/tracks', 'https://melidata.mercadopago.com/pixel.gif?a=1', 'https://api.mercadopago.com/ppcore/prod/x'].every(r) && !['https://js.stripe.com/v3/', 'https://m.stripe.com/6', 'https://api.stripe.com/v1/payment_intents', 'https://www.paypal.com/sdk/js?client-id=x', 'https://www.mercadopago.com/v2/security.js', 'https://sdk.mercadopago.com/js/v2', 'https://checkout.wompi.co/widget.js', 'https://checkout.payulatam.com/ppp-web-gateway-payu/', 'https://secure.epayco.co/checkout.js', 'https://checkout.placetopay.com/session/1'].some(r)); }
    ver('IA no toca la verificación de tarjetas (secureacs)', ['xhr', 'ping', 'image', 'subFrame', 'script'].every((tipo) => !pide('https://emv3dsmethod.secureacs.com/3dsmethod?threeDSMethodData=eyJ0aHJlZURTU2VydmVyVHJhbnNJRCI6IjEyMyJ9&uid=a1b2c3d4e5f6a7b8c9', 'tienda.com', { tipo, metodo: 'POST' })));
    ver('IA respeta la verificación de tarjetas', ['emv3dsmethod.secureacs.com/3dsmethod', 'secure5.arcot.com/acspage/cap', '3ds-method.modirum.com/b', 'acs1.3dsecure.no/c', 'acs.redsys.es/m', 'natid.netcetera.com/acs', 'tokenex.com/a', 'centinelapi.cardinalcommerce.com/V1'].every((u) => ['xhr', 'ping', 'image', 'subFrame', 'script'].every((tipo) => !pide(`https://${u}?uid=a1b2c3d4e5f6a7b8c9&sessionId=a1b2c3d4e5f6a7b8c9`, 'tienda.com', { tipo, metodo: 'POST' }))));
    ver('IA respeta antibots y Google Play', !pide('https://cas.avalon.perfdrive.com/jsdata?uid=a1b2c3d4e5f6a7b8c9', 'ejemplo.com', { tipo: 'xhr', metodo: 'POST' }) && !pide('https://play.google.com/log?format=json&hasfast=true', 'youtube.com', { tipo: 'xhr', metodo: 'POST' }) && !pide('https://www.directvgo.com/pixel?uid=a1b2c3d4e5f6a7b8c9', 'ejemplo.com'));
    const cooki = (desde) => visitas.slice(desde).some((v) => v.includes('cookie_sync')), BI = () => F.almacen.datos.iaBloqueados, SV = 'sync.adpixel.prueba', html = (id) => F.ui.webContents.executeJavaScript(`document.getElementById("${id}").textContent`);
    let va = visitas.length; await ir('http://uno.prueba:8099/conia'); ver('la IA bloquea un rastreo nuevo', await hasta(() => BI()[SV] === 1, 8000) && (await espera(500), !cooki(va)), JSON.stringify([BI(), visitas.slice(va)]));
    const W = F.activa; ver('aviso de la IA', await hasta(async () => (await html('av-texto')) === 'Sitio de rastreo bloqueado por la IA de Fénix: ' + SV, 5000) && (await html('av-si')) === 'Entendido' && (await html('av-nunca')) === 'Permitir', await html('av-texto')); ver('el aviso lleva el logo', await F.ui.webContents.executeJavaScript('(()=>{const i=document.getElementById("av-logo");return !i.hidden&&i.naturalWidth>0&&i.getBoundingClientRect().width>20})()')); await cap('aviso-ia');
    ver('el aviso se cierra solo', await hasta(() => !W.aviso, 10000)); await ir('http://uno.prueba:8099/conia'); await hasta(() => BI()[SV] === 2, 8000); ver('no repite el aviso', !W.aviso && BI()[SV] === 2);
    { const u = `http://${SV}:8099/pixel.js?uid=a1b2c3d4e5f6a7b8c9&event=pageview&cid=1766000000000&gdpr=0&tid=77&ref=http%3A%2F%2Fx.y&ev=1&sr=1x1`, esc = `(()=>{const s=document.createElement('script');s.src='${u}';document.head.append(s)})()`; const prob = IA.rastrea({ url: u, host: SV, dominio: 'adpixel.prueba', dominioSitio: 'uno.prueba', tipo: 'script', metodo: 'GET', enMarco: false, subida: 0 }); va = visitas.length; await W.wc.executeJavaScript(esc); await espera(700); const antes = visitas.slice(va).some((v) => v.includes('pixel.js'));
      for (const s of ['dos', 'tres']) for (let k = 0; k < 3 && !F.almacen.datos.iaVistos[SV]?.includes(`${s}.prueba`); k++) { await ir(`http://${s}.prueba:8099/conia?v=${k}`); await hasta(() => F.almacen.datos.iaVistos[SV]?.includes(`${s}.prueba`), 8000); } va = visitas.length; await W.wc.executeJavaScript(esc); await espera(700); ver('aprende: programas solo tras 3 sitios', prob && antes && !visitas.slice(va).some((v) => v.includes('pixel.js')), JSON.stringify([prob, antes, F.almacen.datos.iaVistos])); }
    await ir('http://uno.prueba:8099/conia'); F.ORDENES.interna('antideteck'); ver('la página muestra lo que bloqueó la IA', await hasta(() => js('/la IA bloqueó: sync.adpixel/.test(document.body.innerText)&&/Ver 1 servidor bloqueado por la IA/.test(document.body.innerText)'))); await js('document.querySelector("details").open=true'); await cap('antideteck-ia');
    const pulsar = (t) => js(`[...document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(t)}).click()`);
    await pulsar('Permitir'); ver('permitir un servidor', await hasta(() => F.almacen.datos.iaPermitidos.includes(SV) && !BI()[SV], 5000)); va = visitas.length; W.wc.reload(); ver('lo permitido vuelve a cargar', await hasta(() => cooki(va), 8000)); await hasta(() => js('/Permitidos a pesar de la IA/.test(document.body.innerText)')); await pulsar('Volver a vigilar'); ver('volver a vigilar', await hasta(() => !F.almacen.datos.iaPermitidos.length, 5000)); await hasta(() => !W.wc.isLoading());
    const vd2 = visitas.filter((v) => v.endsWith('/conia')).length;
    await pulsar('Permitir en este sitio'); ver('permitir en este sitio', await hasta(() => F.almacen.datos.sitiosPermitidos.length === 1 && visitas.filter((v) => v.endsWith('/conia')).length > vd2 && !W.wc.isLoading(), 8000) && (await espera(600), W.bloqueados === 0), JSON.stringify([F.almacen.datos.sitiosPermitidos, W.bloqueados])); await hasta(() => js('/Sitios sin bloqueo/.test(document.body.innerText)')); await cap('antideteck-permitido'); ver('lista de sitios sin bloqueo', await js('[...document.querySelectorAll(".una")].some(x=>x.textContent==="uno.prueba")&&!/object HTML/.test(document.body.innerText)'));
    await hasta(() => !W.wc.isLoading()); await pulsar('Volver a bloquear'); ver('volver a bloquear', await hasta(() => !F.almacen.datos.sitiosPermitidos.length && W.bloqueados === 2, 8000), W.bloqueados); F.ACC.iaBorrar();
    F.ORDENES.privada(); const tits = () => F.ui.webContents.executeJavaScript('[...document.querySelectorAll(".p .t")].map(x=>x.textContent)'); ver('nombre de la pestaña privada', await hasta(async () => (await tits()).filter((t) => t === 'Nueva Pestaña Privada').length === 1, 5000), JSON.stringify(await tits())); await cap('privada'); await ir('http://tres.prueba:8099/conia'); await hasta(() => F.activa.ia['sync.adpixel.prueba']); F.ACC.permitirSitio(true); await espera(600); ver('privada: la IA bloquea sin recordar', !F.almacen.datos.ajustes.iaPrivada && !Object.keys(BI()).length && !Object.keys(F.almacen.datos.iaVistos).length); ver('en privada no deja rastro', !Object.keys(BI()).length && !F.almacen.datos.sitiosPermitidos.length && F.activa.bloqueados === 0); F.ACC.permitirSitio(false); await espera(500); F.almacen.datos.ajustes.iaPrivada = true; await ir('http://tres.prueba:8099/conia'); ver('privada: la IA recuerda si se enciende', await hasta(() => BI()[SV] >= 1, 8000), JSON.stringify(BI())); F.almacen.datos.ajustes.iaPrivada = false; F.ACC.iaBorrar(); F.ORDENES.cerrar(F.activa.id); F.ORDENES.ver?.(W.id); if (F.activa !== W) await ir('http://uno.prueba:8099/conia');
    ver('GPC visible en la página', await js('navigator.globalPrivacyControl === true && navigator.doNotTrack === "1"'));

    // Contraseñas
    const teclea = async (sel, t) => { await js(`document.querySelector('${sel}').focus()`); await F.activa.wc.insertText(t); };
    const enviarForm = async (u, c) => { await ir('http://uno.prueba:8099/acceso'); await hasta(() => js('!!document.forms[0]')); await teclea('[name=u]', u); await teclea('[name=p]', c); F.activa.wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' }); F.activa.wc.sendInputEvent({ type: 'char', keyCode: 'Return' }); F.activa.wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' }); };
    await enviarForm('ana', 'secreta1'); ver('ofrece guardar contraseña', await hasta(() => /Guardar.*ana/.test(F.avisoActual()?.texto), 5000)); await hasta(() => F.activa.wc.getURL().endsWith('/entro')); await cap('aviso');
    F.responderAviso({ id: F.avisoActual().id, ok: true }); ver('guarda', F.claves.lista().length === 1 && F.claves.lista()[0].clave === 'secreta1'); F.almacen.guardarYa(); ver('contraseña nunca en texto claro en disco', !fs.readFileSync(path.join(app.getPath('userData'), 'fenix.json'), 'utf8').includes('secreta1'));
    await ir('http://uno.prueba:8099/acceso'); F.ORDENES.claves({ x: 1, y: 1 }); ver('rellena al pulsar la llave', await hasta(() => js('document.forms[0].u.value === "ana" && document.forms[0].p.value === "secreta1"'), 4000));
    await ir('http://dos.prueba:8099/acceso'); ver('no se ofrece en otro sitio', !F.claves.de(F.activa.wc.getURL()).length); F.activa.wc.send('rellenar', { origen: 'http://uno.prueba:8099', usuario: 'ana', clave: 'secreta1' }); await espera(300); ver('no rellena si el origen cambió', await js('document.forms[0].p.value') === '');
    await js('document.forms[0].p.value="x"; document.querySelector("#b").dispatchEvent(new MouseEvent("click",{bubbles:true}))').catch(() => {}); await espera(500); ver('una página no puede guardar claves sin que aceptes', F.claves.lista().length === 1);
    ver('importa CSV de Chrome', F.claves.importar('name,url,username,password,note\r\na,https://a.com/login,eva,"c,o""m\na",\r\nb,android://x,z,z,\r\n') === 1 && F.claves.de('https://a.com/otra')[0].clave === 'c,o"m\na'); ver('importa favoritos', F.claves.favoritosDeHtml('<DT><A HREF="https://a.com/?x=1&amp;y=2" ADD_DATE="1">Uno &amp; dos</A><DT><A HREF="javascript:1">no</A>')[0].url === 'https://a.com/?x=1&y=2');
    if (F.avisoActual()) F.responderAviso({ id: F.avisoActual().id });
    F.ir('http://uno.prueba:8099/basica'); await hasta(() => F.avisoActual()?.campos, 5000); F.responderAviso({ id: F.avisoActual().id, ok: true, usuario: 'ana', clave: 'si' }); ver('acceso HTTP con usuario y clave', await hasta(async () => (await js('document.body.innerText')) === 'dentro', 5000));
    await ir('http://uno.prueba:8099/doc.pdf'); ver('abre PDF dentro del navegador', await hasta(() => F.activa.wc.mainFrame.framesInSubtree.some((f) => f.url.startsWith('chrome-extension://')), 6000), F.activa.wc.mainFrame.framesInSubtree.map((f) => f.url)); await espera(1500); await cap('pdf');
    F.ORDENES.interna('claves'); await hasta(() => js('document.querySelectorAll(".fila").length > 1')); await cap('claves'); ver('la página de claves no recibe las contraseñas en la lista', !('clave' in F.ACC.claves().lista[0]));
    await ir('http://uno.prueba:8099/a');

    // Cuenta por países: proxy falso que exige usuario__cr.xx
    let vistos = []; const zonas = { jp: ['JP', 'Asia/Tokyo', 'Tokyo', 'Tokyo'], co: ['CO', 'America/Bogota', 'Bogotá', 'Cundinamarca'] };
    const px = http.createServer((q, r) => {
      const a = Buffer.from((q.headers['proxy-authorization'] || '').replace('Basic ', ''), 'base64').toString(), m = a.match(/^ana__cr\.(\w\w):buena$/); vistos.push(a);
      if (!m) { r.writeHead(407, { 'proxy-authenticate': 'Basic realm="x"' }); return r.end(); }
      const [c, tz, ciudad, region] = zonas[m[1]] || [m[1].toUpperCase(), 'UTC', '', '']; cab['px' + new URL(q.url).pathname] = q.headers;
      if (q.url.includes('/zona')) { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ success: true, country_code: c, timezone: { id: tz }, city: ciudad, region })); }
      if (q.url.includes('/trace')) return r.end(`ip=9.9.9.${m[1].charCodeAt(0)}\nloc=${c}\n`);
      r.setHeader('content-type', 'text/html'); r.end('<script>T=[new Date(2026,0,1,12).getTimezoneOffset(),Intl.DateTimeFormat().resolvedOptions().timeZone,navigator.language]</script>por ' + c);
    }).listen(8098);
    F.vpn.urlPrueba = 'http://ip.inventada/trace'; F.vpn.urlZona = 'http://zona.inventada/zona';
    const idm = await F.ACC.vpnGuardar({ tipo: 'pais', host: 'http://127.0.0.1/', puerto: 8098, usuario: 'ana__cr.us', clave: 'mala', pais: 'jp' }); const t0 = Date.now(); await F.vpn.conectar(F.elegido());
    ver('clave mala: avisa y bloquea', F.vpn.estado.fase === 'error' && /contraseña/.test(F.vpn.estado.mensaje), JSON.stringify(F.vpn.estado)); ver('no insiste con clave mala', vistos.length < 8, vistos.length); await F.vpn.desconectar();
    await F.ACC.vpnGuardar({ id: idm, tipo: 'pais', host: '127.0.0.1', puerto: 8098, usuario: 'ana', clave: 'buena', pais: 'jp' }); await F.vpn.conectar(F.elegido());
    ver('conecta por país', F.vpn.estado.fase === 'conectada' && F.vpn.estado.pais === 'JP', JSON.stringify(F.vpn.estado));
    ver('informa la ciudad/región de salida', F.vpn.estado.ciudad === 'Tokyo' && F.vpn.estado.region === 'Tokyo', JSON.stringify(F.vpn.estado));
    ver('bandera del país de la VPN', await hasta(() => F.ui.webContents.executeJavaScript('(()=>{const i=document.getElementById("bandera");return !i.hidden&&i.naturalWidth>0&&i.src.endsWith("/JP.svg")})()'), 5000)); await cap('bandera');
    F.ir('http://tienda.inventada/h'); await hasta(() => js('typeof T === "object" && document.body.innerText.includes("por JP")')); const T = await js('T'); ver('hora e idioma del país', T[0] === -540 && T[1] === 'Asia/Tokyo' && T[2] === 'ja-JP', JSON.stringify(T)); ver('cabecera de idioma', /^ja-JP/.test(cab['px/h']['accept-language']), cab['px/h']['accept-language']);
    const FD = await js('[new Date("2026-06-01T00:00:00Z").getHours(), String(new Date(0)), new Date() instanceof Date, Date.toString().includes("native"), (()=>{const f=document.createElement("iframe");document.body.append(f);return new f.contentWindow.Date(0).getHours()})()]'); ver('fechas coherentes, también en marcos vacíos', FD[0] === 9 && FD[1].includes('GMT+0900') && FD[2] && FD[3] && FD[4] === 9, JSON.stringify(FD));
    F.ORDENES.interna('vpn'); await hasta(() => js('!!document.querySelector(".pais")')); await cap('paises');
    ver('la pantalla muestra la ciudad de salida', await hasta(() => js('document.querySelector(".vpntitulo")?.textContent.includes("Tokyo")'), 3000));
    const buscarPais = (t) => js(`(()=>{const q=document.querySelector('.pais input');q.value=${JSON.stringify(t)};q.dispatchEvent(new Event('input'));return 1})()`);
    const limpio = () => hasta(() => js("(()=>{const q=document.querySelector('.pais input');return q&&!q.value})()"), 4000);
    await buscarPais('mx'); ver('al buscar un país conecta a ese país, no al anterior', await hasta(() => F.vpn.estado.pais === 'MX', 4000), JSON.stringify(F.vpn.estado)); await limpio();
    await buscarPais('.st'); ver('.st conecta a São Tomé, no a Costa Rica', await hasta(() => F.vpn.estado.pais === 'ST', 4000), JSON.stringify(F.vpn.estado)); await limpio();
    await buscarPais('st'); ver('st sin punto también conecta a São Tomé', F.vpn.estado.pais === 'ST', JSON.stringify(F.vpn.estado));
    await buscarPais('colombia'); ver('buscar por nombre también conecta', await hasta(() => F.vpn.estado.pais === 'CO', 4000), JSON.stringify(F.vpn.estado)); await limpio();
    await buscarPais('c'); ver('con varios resultados no conecta solo', await hasta(() => js("document.querySelector('.pais select').value==='-'"), 2000) && F.vpn.estado.pais === 'CO', JSON.stringify(F.vpn.estado));
    await buscarPais('');
    ver('el logo del fénix se ve encendido con la VPN', await hasta(() => js('!!document.querySelector(".medalla.on")'), 3000));
    if (process.env.FENIX_CAPTURAS) { await espera(800); const im = await F.activa.wc.capturePage(); require('fs').writeFileSync(process.env.FENIX_CAPTURAS + '/vpn-on.png', im.toPNG()); }
    await F.ACC.vpnPais('co'); await hasta(() => F.vpn.estado.fase === 'conectada' && F.vpn.estado.pais === 'CO'); ver('cambia de país al vuelo', F.vpn.estado.pais === 'CO', JSON.stringify(F.vpn.estado));
    await F.vpn.desconectar(); await ir('http://uno.prueba:8099/tz'); ver('sin VPN no hay bandera', await F.ui.webContents.executeJavaScript('document.getElementById("bandera").hidden')); ver('al desconectar vuelve tu hora', (await js('Intl.DateTimeFormat().resolvedOptions().timeZone')) === Intl.DateTimeFormat().resolvedOptions().timeZone); F.ORDENES.interna('antideteck'); await hasta(() => js('document.querySelectorAll("table tr").length > 0')); await cap('quien'); await F.ACC.vpnOlvidar(idm); ver('quitar servidor', !F.almacen.leerVpn().lista.length);
    F.ORDENES.interna('vpn'); await hasta(() => js('!!document.querySelector(".vpnpanel.apagada .medalla")'), 3000); ver('el logo del fénix se ve gris sin VPN', await js('!!document.querySelector(".vpnpanel.apagada .medalla:not(.on)")'));
    if (process.env.FENIX_CAPTURAS) { await espera(800); const im = await F.activa.wc.capturePage(); require('fs').writeFileSync(process.env.FENIX_CAPTURAS + '/vpn-off.png', im.toPNG()); }

    // Código de proxy (solo clientes de confianza): el dueño mete sus credenciales en un código atado al equipo
    const PX = require('../src/proxycodigo');
    const fxd = F.ACC.proxyEquipo(); ver('código de equipo para proxy', fxd.startsWith('FXD.' + EQ + '.') && fxd.length > 30, fxd.slice(0, 20));
    const secP = fxd.split('.').slice(2).join('.');
    const codProxy = (opts = {}) => PX.crear(Object.assign({ equipo: EQ, secretoB64: secP, tipo: 'pais', host: '127.0.0.1', puerto: 8098, pais: 'co', nombre: 'Cliente VIP', usuario: 'ana', clave: 'buena', dia: PX.SIEMPRE }, opts), (m) => c2.sign(null, m, opts._k || par.privateKey));
    const fallaP = async (t) => { try { await F.ACC.proxyActivar(t); return ''; } catch (e) { return e.message; } };
    ver('rechaza código de proxy mal copiado', /código de proxy|incompleto/.test(await fallaP('FXP.hola')));
    ver('rechaza código de proxy de otro equipo', /otro equipo/.test(await fallaP(codProxy({ equipo: 'ABCDEFGH1234' }))));
    ver('rechaza código de proxy vencido', /venció/.test(await fallaP(codProxy({ dia: hoyD - 1 }))));
    ver('rechaza código de proxy falsificado', /no es válido/.test(await fallaP(codProxy({ _k: c2.generateKeyPairSync('ed25519').privateKey }))));
    ver('sin activar, la lista sigue vacía', !F.almacen.leerVpn().lista.length);
    F.ACC.proxyActivar(codProxy()); ver('activa el proxy por código y conecta', await hasta(() => F.vpn.estado.fase === 'conectada' && F.vpn.estado.pais === 'CO', 6000), JSON.stringify(F.vpn.estado));
    const sv = F.almacen.leerVpn().lista[0]; ver('guarda las credenciales del código', sv && sv.usuario === 'ana' && sv.clave === 'buena' && sv.pais === 'co' && sv.nombre === 'Cliente VIP', JSON.stringify({ ...sv, clave: !!sv.clave }));
    ver('la página de VPN no entrega la clave del proxy', !('clave' in F.ACC.datos().servidores[0]) && F.ACC.datos().servidores[0].tieneClave);
    F.ACC.proxyActivar(codProxy({ clave: 'renovada' })); await espera(200); ver('renovar no duplica el proxy', F.almacen.leerVpn().lista.length === 1 && F.almacen.leerVpn().lista[0].clave === 'renovada');
    await F.vpn.desconectar(); await F.ACC.vpnOlvidar(sv.id); ver('limpia el proxy de prueba', !F.almacen.leerVpn().lista.length);
    F.vpn.urlPrueba = 'http://ip.prueba:8099/trace';

    // VPN de verdad contra un servidor WireGuard local
    F.vpn.urlPrueba = 'http://ip.prueba:8099/trace'; F.vpn.urlZona = 'http://zona.inventada/zona';
    const wg = spawn(path.join(__dirname, 'servidor-wg')); let conf = ''; wg.stdout.on('data', (d) => conf += d); await hasta(() => conf.includes('#FIN'));
    for (const [t, c] of [['sin clave', '[Peer]\nPublicKey=a'], ['vacío', '']]) { let e; try { F.vpn.validar({ tipo: 'wireguard', texto: c }); } catch (x) { e = x; } ver('rechaza archivo ' + t, !!e); }
    F.guardarServidor(F.vpn.validar({ tipo: 'wireguard', texto: conf, nombre: 'mi-servidor' }));
    const real = F.vpn; let urlWG = 'http://ip.inventada/trace'; // por el túnel el puerto es 80
    const cambio = (e) => { if (e.bloqueando) real.urlPrueba = urlWG; }; real.on('cambio', cambio); await F.vpn.conectar(F.elegido()); real.off('cambio', cambio);
    ver('VPN conecta por WireGuard', real.estado.fase === 'conectada' && real.estado.ip === '10.9.0.2', JSON.stringify(real.estado)); ver('recuerda la IP anterior', real.estado.antes === '200.1.2.3', real.estado.antes);
    F.ir('http://sitio.inventado/'); ver('web y DNS van por el túnel', await hasta(async () => (await js('document.body.innerText')).includes('host=sitio.inventado')));
    F.ORDENES.interna('vpn'); await hasta(() => F.activa.wc.getTitle() === 'VPN Fénix'); await cap('vpn');
    // Tumbar el servidor y el cliente: nada debe salir directo
    wg.kill(); real.urlPrueba = 'http://ip.prueba:8099/trace'; const antesV = visitas.length;
    spawn('pkill', ['-x', 'fenix-vpn']); await espera(300);
    const fuga = await F.sesiones()[0].fetch('http://uno.prueba:8099/fuga', { signal: AbortSignal.timeout(3000) }).then(() => true, () => false);
    ver('kill switch: sin fuga al caerse', !fuga && visitas.length === antesV, visitas.slice(antesV));
    const pf = await F.sesiones()[1].fetch('http://uno.prueba:8099/fuga', { signal: AbortSignal.timeout(3000) }).then(() => true, () => false); ver('kill switch en privadas', !pf);
    ver('termina bloqueando y avisa', await hasta(() => real.estado.fase === 'error' && real.estado.bloqueando, 50000), JSON.stringify(real.estado)); ver('ninguna visita directa', visitas.length === antesV, visitas.slice(antesV)); await cap('bloqueada');
    await real.desconectar(); ver('al desconectar vuelve la conexión', (await F.sesiones()[0].fetch('http://uno.prueba:8099/x')).ok);
    for (const s of ['antideteck', 'historial', 'ajustes', 'descargas', 'favoritos']) { F.ORDENES.interna(s); ver('página ' + s, await hasta(() => js('document.querySelector("h1")?.textContent.length > 3'))); await cap(s); }
    ver('clave VPN nunca en texto claro', (F.almacen.guardarYa(), !fs.readFileSync(path.join(app.getPath('userData'), 'fenix.json'), 'utf8').includes('PrivateKey')));
  } catch (e) { console.log('MAL   excepción', e); mal++; }
  console.log(mal ? `${mal} fallos` : 'Todo bien'); app.exit(mal ? 1 : 0);
});
