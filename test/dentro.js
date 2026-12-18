const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process'), { app } = require('electron');
module.exports = (F) => app.whenReady().then(async () => {
  const espera = (ms) => new Promise((r) => setTimeout(r, ms)); let mal = 0;
  const ver = (n, c, x = '') => { console.log(c ? 'BIEN ' : 'MAL  ', n, c ? '' : x); if (!c) mal++; };
  const hasta = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms; await espera(60)) { try { const r = await f(); if (r) return r; } catch {} } return false; };
  const js = (c, p = F.activa) => p.wc.executeJavaScript(c, true);
  const cap = async (n) => { if (!process.env.FENIX_CAPTURAS) return; await espera(400); const d = process.env.FENIX_CAPTURAS; fs.writeFileSync(path.join(d, n + '-ui.png'), (await F.ui.webContents.capturePage()).toPNG()); fs.writeFileSync(path.join(d, n + '-pag.png'), (await F.activa.wc.capturePage()).toPNG()); };
  const visitas = [], cab = {};
  const srv = http.createServer((q, r) => {
    visitas.push(q.headers.host + q.url); cab[q.url] = q.headers;
    if (q.url === '/archivo') { r.setHeader('content-disposition', 'attachment; filename="hola.txt"'); return r.end('hola'); }
    if (q.url === '/doc.pdf') { r.setHeader('content-type', 'application/pdf'); return r.end(fs.readFileSync(path.join(__dirname, 'prueba.pdf'))); }
    if (q.url === '/basica') { const a = q.headers.authorization; if (a !== 'Basic ' + Buffer.from('ana:si').toString('base64')) { r.writeHead(401, { 'www-authenticate': 'Basic realm="r"' }); return r.end('no'); } return r.end('dentro'); }
    if (q.url.startsWith('/acceso')) { r.setHeader('content-type', 'text/html'); return r.end('<title>Acceso</title><form action="/entro" method="post"><input type="text" name="u"><input type="password" name="p"><button id="b">Entrar</button></form>'); }
    if (q.url === '/trace') return r.end('ip=200.1.2.3\nloc=CO\n');
    if (q.url === '/favicon.ico') return setTimeout(() => { r.setHeader('set-cookie', 'tardia=1; max-age=9999'); r.end('x'); }, 900); // respuesta lenta a propósito
    r.setHeader('content-type', 'text/html; charset=utf-8'); r.setHeader('set-cookie', 'a=1; max-age=9999');
    if (q.url === '/marco') return r.end('<script>parent.postMessage(navigator.hardwareConcurrency,"*")</script>');
    r.end(`<title>Página ${q.url}</title><h1>gato gato</h1><a id=n target=_blank href=/nueva>x</a><img src="http://doubleclick.net/x.gif"><script>window.temprano=navigator.hardwareConcurrency;onmessage=e=>window.marco=e.data</script><iframe src="http://otro.prueba:8099/marco"></iframe>`);
  }).listen(8099);
  const ir = async (u) => { F.ir(u); return hasta(() => F.activa.wc.getURL().startsWith(u) && !F.activa.wc.isLoading()); };
  const HUELLA = `(()=>{const c=document.createElement('canvas');c.width=200;c.height=60;const g=c.getContext('2d');g.fillStyle='#c41';g.fillRect(0,0,200,60);g.fillStyle='#fff';g.font='20px sans-serif';g.fillText('Fenix',5,30);return c.toDataURL()})()`;
  try {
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

    // Antideteck 2.0
    const B = F.antid; ver('reconoce la empresa', B.rastreador('https://static.hotjar.com/x.js', 'ejemplo.com', {}) === 'Hotjar'); ver('no bloquea al propio sitio', !B.rastreador('https://cdn.taboola.com/x', 'www.taboola.com', {}));
    ver('limpia enlaces', B.limpiar('https://a.co/x?id=5&utm_source=f&b=%20z&fbclid=9#s') === 'https://a.co/x?id=5&b=%20z#s' && B.limpiar('https://a.co/?gclid=1') === 'https://a.co/' && B.limpiar('https://a.co/?id=1') === null);
    const dd = { aprendidos: {}, observados: {}, noAprender: [] }; for (const s of ['a.com', 'a.com', 'b.com.co', 'x.b.com.co']) B.aprender('https://t.raro.net/p?u=abc123def456ghi789', s, dd); ver('aún no aprende con 2 sitios', !dd.aprendidos['raro.net']); B.aprender('https://t.raro.net/p?u=abc123def456ghi789', 'c.com', dd); ver('aprende con 3 sitios', !!dd.aprendidos['raro.net'] && B.rastreador('https://z.raro.net/', 'd.com', dd.aprendidos) === 'Aprendido: raro.net');
    for (const i of 'x'.repeat(8)) B.aprender('https://pay.paypal.com/p?u=abc123def456ghi789', 's' + Math.random().toString(36).slice(2) + '.com', dd); ver('no aprende servicios esenciales', !dd.aprendidos['paypal.com']);
    await F.sesiones()[0].cookies.set({ url: 'http://otro.prueba:8099/', name: 'ajena', value: '1' }); delete cab['/marco']; F.ir('http://uno.prueba:8099/limpio?utm_source=z&id=7'); await hasta(() => F.activa.wc.getURL() === 'http://uno.prueba:8099/limpio?id=7' && cab['/marco']); ver('enlace limpio al navegar', F.activa.wc.getURL() === 'http://uno.prueba:8099/limpio?id=7', F.activa.wc.getURL());
    await hasta(() => cab['/marco']); ver('quita cookies de terceros en marcos', cab['/marco'] && (!cab['/marco'].cookie), JSON.stringify(cab['/marco']?.cookie)); ver('cuenta por empresa', await hasta(() => F.activa.empresas.Google === 1, 8000), JSON.stringify(F.activa.empresas));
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
    let vistos = []; const zonas = { jp: ['JP', 'Asia/Tokyo'], co: ['CO', 'America/Bogota'] };
    const px = http.createServer((q, r) => {
      const a = Buffer.from((q.headers['proxy-authorization'] || '').replace('Basic ', ''), 'base64').toString(), m = a.match(/^ana__cr\.(\w\w):buena$/); vistos.push(a);
      if (!m) { r.writeHead(407, { 'proxy-authenticate': 'Basic realm="x"' }); return r.end(); }
      const [c, tz] = zonas[m[1]]; cab['px' + new URL(q.url).pathname] = q.headers;
      if (q.url.includes('/zona')) { r.setHeader('content-type', 'application/json'); return r.end(JSON.stringify({ success: true, country_code: c, timezone: { id: tz } })); }
      if (q.url.includes('/trace')) return r.end(`ip=9.9.9.${m[1].charCodeAt(0)}\nloc=${c}\n`);
      r.setHeader('content-type', 'text/html'); r.end('<script>T=[new Date(2026,0,1,12).getTimezoneOffset(),Intl.DateTimeFormat().resolvedOptions().timeZone,navigator.language]</script>por ' + c);
    }).listen(8098);
    F.vpn.urlPrueba = 'http://ip.inventada/trace'; F.vpn.urlZona = 'http://zona.inventada/zona';
    const idm = await F.ACC.vpnGuardar({ tipo: 'pais', host: 'http://127.0.0.1/', puerto: 8098, usuario: 'ana__cr.us', clave: 'mala', pais: 'jp' }); const t0 = Date.now(); await F.vpn.conectar(F.elegido());
    ver('clave mala: avisa y bloquea', F.vpn.estado.fase === 'error' && /contraseña/.test(F.vpn.estado.mensaje), JSON.stringify(F.vpn.estado)); ver('no insiste con clave mala', vistos.length < 8, vistos.length); await F.vpn.desconectar();
    await F.ACC.vpnGuardar({ id: idm, tipo: 'pais', host: '127.0.0.1', puerto: 8098, usuario: 'ana', clave: 'buena', pais: 'jp' }); await F.vpn.conectar(F.elegido());
    ver('conecta por país', F.vpn.estado.fase === 'conectada' && F.vpn.estado.pais === 'JP', JSON.stringify(F.vpn.estado));
    F.ir('http://tienda.inventada/h'); await hasta(() => js('typeof T === "object" && document.body.innerText.includes("por JP")')); const T = await js('T'); ver('hora e idioma del país', T[0] === -540 && T[1] === 'Asia/Tokyo' && T[2] === 'ja-JP', JSON.stringify(T)); ver('cabecera de idioma', /^ja-JP/.test(cab['px/h']['accept-language']), cab['px/h']['accept-language']);
    const D = await js('[new Date("2026-06-01T00:00:00Z").getHours(), String(new Date(0)), new Date() instanceof Date, Date.toString().includes("native"), (()=>{const f=document.createElement("iframe");document.body.append(f);return new f.contentWindow.Date(0).getHours()})()]'); ver('fechas coherentes, también en marcos vacíos', D[0] === 9 && D[1].includes('GMT+0900') && D[2] && D[3] && D[4] === 9, JSON.stringify(D));
    F.ORDENES.interna('vpn'); await hasta(() => js('!!document.querySelector(".pais")')); await cap('paises');
    await F.ACC.vpnPais('co'); await hasta(() => F.vpn.estado.fase === 'conectada' && F.vpn.estado.pais === 'CO'); ver('cambia de país al vuelo', F.vpn.estado.pais === 'CO', JSON.stringify(F.vpn.estado));
    await F.vpn.desconectar(); await ir('http://uno.prueba:8099/tz'); ver('al desconectar vuelve tu hora', (await js('Intl.DateTimeFormat().resolvedOptions().timeZone')) === Intl.DateTimeFormat().resolvedOptions().timeZone); F.ORDENES.interna('antideteck'); await hasta(() => js('document.querySelectorAll("table tr").length > 0')); await cap('quien'); await F.ACC.vpnOlvidar(idm); ver('quitar servidor', !F.almacen.leerVpn().lista.length);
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
