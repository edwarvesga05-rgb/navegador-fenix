const { app, BaseWindow, BrowserWindow, WebContentsView, Menu, session, protocol, ipcMain, dialog, shell, clipboard, systemPreferences } = require('electron');
const path = require('path'), fs = require('fs/promises'), crypto = require('crypto');
const sistemas = require('./sistemas');
const almacen = require('./almacen'), vpn = require('./vpn'), antid = require('./bloqueador'), claves = require('./claves'), act = require('./actualizar'), licencia = require('./licencia'), ia = require('./ia'), complementos = require('./complementos');

app.setName('Navegador Fenix');
if (process.env.FENIX_PERFIL) app.setPath('userData', process.env.FENIX_PERFIL);
if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([{ scheme: 'fenix', privileges: { standard: true, secure: true } }]);
// Se presenta como Chromium corriente, sin delatar la app ni la versión exacta.
app.userAgentFallback = app.userAgentFallback.replace(/ (?:navegador-fenix|NavegadorFenix|Navegador Fenix|Electron)\/\S+/gi, '').replace(/Chrome\/(\d+)\.\S+/, 'Chrome/$1.0.0.0');

const BUSCADORES = {
  duckduckgo: ['DuckDuckGo', 'https://duckduckgo.com/?q='], google: ['Google', 'https://www.google.com/search?q='],
  brave: ['Brave Search', 'https://search.brave.com/search?q='], bing: ['Bing', 'https://www.bing.com/search?q='],
};
const tituloDe = (p) => { const u = p.wc.getURL(), n = interna(u) ? PAGINAS[sitio(u)] : p.titulo || urlVisible(p) || PAGINAS.inicio; return p.privada && n === PAGINAS.inicio ? 'Nueva Pestaña Privada' : n; };
const PAGINAS = { inicio: 'Nueva pestaña', favoritos: 'Favoritos', historial: 'Historial', descargas: 'Descargas', vpn: 'VPN Fénix', antideteck: 'Antideteck Fénix', ajustes: 'Ajustes', claves: 'Contraseñas', licencia: 'Licencia', ...(complementos.soportado ? { complementos: 'Complementos' } : {}), error: 'No se pudo abrir' };
const MAC = process.platform === 'darwin';
const ALTO = 88, ALTO_BUSCAR = 44, ALTO_AVISO = 48;

let win, ui, normal, privada, pestanas = [], activa = null, ultimaWeb = null, buscando = false, completa = false, sec = 0;
let secreto = crypto.randomBytes(32), bloqueados = 0;
const descargas = [], cerradas = [], permisos = new Map();
const aj = () => almacen.datos.ajustes;
const sitio = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
const interna = (u) => /^fenix:/i.test(u || '');

// ---------- Sesiones ----------
// Sitio de la pestaña que hace la petición.
// Una pestaña recién abierta puede pedir rastreadores antes de que Electron diga en qué web está: se usa la web que iba a abrir.
const destinos = new Map();
const marcoDe = (d) => { try { return sitio(d.frame?.top?.url || ''); } catch { return ''; } };
const sitioDe = (d, p = pestanas.find((x) => x.wc.id === d.webContentsId)) => (p && sitio(p.wc.getURL())) || marcoDe(d) || sitio(destinos.get(d.webContentsId) || '') || sitio(d.referrer || '');
const ajena = (d) => { if (!aj().cookiesTerceros || d.resourceType === 'mainFrame') return false; const s = sitioDe(d); return !!s && !interna(d.url) && antid.principal(s) !== antid.principal(sitio(d.url)); };
// Sitios donde el usuario apagó el bloqueo. Los de pestañas privadas solo viven en memoria.
const permitidosPrivados = new Set();
const permitido = (s, esPrivada) => { const d = antid.principal(s); return almacen.datos.sitiosPermitidos.includes(d) || (esPrivada && permitidosPrivados.has(d)); };
function permitirSitio(p, si) {
  const d = antid.principal(sitio(p.wc.getURL())); if (!d || !/^https?:/.test(p.wc.getURL())) return;
  if (!si) return bloquearSitio(d);
  if (p.privada) permitidosPrivados.add(d); else if (!almacen.datos.sitiosPermitidos.includes(d)) { almacen.datos.sitiosPermitidos.push(d); almacen.guardar(); }
  p.wc.reload(); avisar();
}
function bloquearSitio(d) {
  permitidosPrivados.delete(d); almacen.datos.sitiosPermitidos = almacen.datos.sitiosPermitidos.filter((x) => x !== d); almacen.guardar();
  for (const p of pestanas) if (/^https?:/.test(p.wc.getURL()) && antid.principal(sitio(p.wc.getURL())) === d) p.wc.reload();
  avisar();
}
// La IA bloquea lo que reconoce como rastreo y no está en la lista. Los envíos de datos e imágenes, al momento;
// los programas y marcos, que pueden dañar una página, solo cuando ya sospechó del mismo servidor en 3 sitios distintos.
const avisadosIA = new Set();
function bloqueaIA(d, s, p, esPrivada) {
  const host = sitio(d.url), datos = almacen.datos; if (!s || !host || !/^(https?|wss?):/.test(d.url) || interna(d.url) || datos.iaPermitidos.includes(host)) return false;
  let f = false; try { f = !!d.frame?.parent; } catch {}
  const ds = antid.principal(s);
  if (!ia.rastrea({ url: d.url, host, dominio: antid.principal(host), dominioSitio: ds, tipo: d.resourceType, metodo: d.method, enMarco: f, subida: 0 })) return false;
  const guarda = !esPrivada || aj().iaPrivada, v = Object.hasOwn(datos.iaVistos, host) ? datos.iaVistos[host] : [];
  if (guarda && v.length < 3 && !v.includes(ds)) { datos.iaVistos[host] = [...v, ds]; const k = Object.keys(datos.iaVistos); if (k.length > 2000) delete datos.iaVistos[k[0]]; almacen.guardar(); }
  if ((d.resourceType === 'script' || d.resourceType === 'subFrame') && (Object.hasOwn(datos.iaVistos, host) ? datos.iaVistos[host] : v).length < 3) return false;
  if (p) p.ia[host] = (p.ia[host] || 0) + 1;
  const l = datos.iaBloqueados, nuevo = !Object.hasOwn(l, host);
  if (guarda && (!nuevo || Object.keys(l).length < 500)) { l[host] = (nuevo ? 0 : l[host]) + 1; almacen.guardar(); }
  if (p && nuevo && !avisadosIA.has(host)) { avisadosIA.add(host); avisarIA(p, host); }
  return true;
}
// Un aviso por servidor, la primera vez. Se cierra solo y nunca tapa el de guardar contraseña.
function avisarIA(p, host) {
  const a = p.aviso; if (a && !a.ia) return;
  const hosts = [...(a?.ia || []), host], texto = `Sitio de rastreo bloqueado por la IA de Fénix: ${hosts[0]}${hosts.length > 1 ? ` y ${hosts.length - 1} más` : ''}`;
  clearTimeout(a?.reloj);
  ponerAviso(p, { ia: hosts, texto, botonSi: 'Entendido', botonNunca: 'Permitir', si: () => {}, nunca: () => { for (const h of hosts) permitirIA(h); if (!p.wc.isDestroyed()) p.wc.reload(); } });
  const mio = p.aviso; mio.reloj = setTimeout(() => { if (p.aviso === mio) ponerAviso(p, null); }, 8000); mio.cerrar = () => clearTimeout(mio.reloj);
}
function permitirIA(h) { const x = almacen.datos; if (!x.iaPermitidos.includes(h)) x.iaPermitidos.push(h); delete x.iaBloqueados[h]; delete x.iaVistos[h]; almacen.guardar(); }
// Hora e idioma del país de la VPN, si está conectada y la opción encendida.
// Emulador de sistema (solo si el antidetect está encendido). Devuelve el preset o null.
const sistemaActivo = () => (aj().antidetect && aj().sistemaOn ? sistemas.buscar(aj().sistemaId) : null);
// Pone/borra una cabecera sin repetir variantes de mayúsculas.
const ponerCab = (h, nombre, valor) => { for (const k of Object.keys(h)) if (k.toLowerCase() === nombre.toLowerCase()) delete h[k]; if (valor !== null) h[nombre] = valor; };
const disfraz = () => (aj().antidetect && aj().hora && vpn.estado.fase === 'conectada' && vpn.estado.zona ? { zona: vpn.estado.zona, idioma: vpn.estado.idioma } : null);
function prepararSesion(ses, esPrivada) {
  ses.setUserAgent(app.userAgentFallback);
  ses.protocol.handle('fenix', servir);
  ses.webRequest.onBeforeRequest((d, ok) => {
    if (!/^(https?|wss?):/.test(d.url)) return ok({});
    if (!licencia.valida()) return ok({ cancel: true }); // sin licencia no se navega
    if (aj().limpiar && d.method === 'GET' && /^(main|sub)Frame$/.test(d.resourceType)) { const u = antid.limpiar(d.url); if (u) return ok({ redirectURL: u }); }
    if (d.resourceType === 'mainFrame' && d.webContentsId) destinos.set(d.webContentsId, d.url);
    if (aj().bloqueador && d.resourceType !== 'mainFrame') {
      const p = pestanas.find((x) => x.wc.id === d.webContentsId), s = sitioDe(d, p), libre = permitido(s, esPrivada);
      const e = !libre && (antid.rastreador(d.url, s, aj().aprender ? almacen.datos.aprendidos : {}) || (aj().ia && bloqueaIA(d, s, p, esPrivada) && `IA: ${sitio(d.url)}`));
      if (e) { bloqueados++; if (p) { p.bloqueados++; p.empresas[e] = (p.empresas[e] || 0) + 1; avisar(); } return ok({ cancel: true }); }
      if (aj().aprender && !esPrivada && s && antid.aprender(d.url, s, almacen.datos)) almacen.guardar();
    }
    ok({});
  });
  ses.webRequest.onBeforeSendHeaders((d, ok) => {
    const h = d.requestHeaders;
    if (aj().antidetect) { h['Sec-GPC'] = '1'; h.DNT = '1'; }
    const z = disfraz(); if (z) { const b = z.idioma.split('-')[0]; h['Accept-Language'] = b === 'en' ? `${z.idioma},en;q=0.9` : `${z.idioma},${b};q=0.9,en;q=0.7`; }
    const sis = sistemaActivo();
    if (sis) {
      ponerCab(h, 'User-Agent', sis.ua);
      const bajas = ['sec-ch-ua', 'sec-ch-ua-mobile', 'sec-ch-ua-platform'];
      for (const [k, v] of Object.entries(sis.ch)) {
        if (v === null || bajas.includes(k)) ponerCab(h, k, v);                 // bajas: siempre; null: borrar
        else if (Object.keys(h).some((x) => x.toLowerCase() === k)) ponerCab(h, k, v); // altas: solo si el sitio las pidió
      }
    }
    if (ajena(d)) for (const k of Object.keys(h)) if (k.toLowerCase() === 'cookie') delete h[k];
    ok({ requestHeaders: h });
  });
  ses.webRequest.onHeadersReceived((d, ok) => {
    if (!ajena(d)) return ok({});
    const h = d.responseHeaders || {}; for (const k of Object.keys(h)) if (k.toLowerCase() === 'set-cookie') delete h[k];
    ok({ responseHeaders: h });
  });
  const libres = new Set(['fullscreen', 'pointerLock', 'clipboard-sanitized-write', 'keyboardLock']);
  const nombres = { media: 'usar tu cámara o micrófono', notifications: 'enviarte notificaciones', 'clipboard-read': 'leer tu portapapeles', openExternal: 'abrir otra aplicación' };
  ses.setPermissionCheckHandler((_wc, permiso, origen) => libres.has(permiso) || permisos.get(`${esPrivada}|${permiso}|${sitio(origen)}`) === true);
  ses.setPermissionRequestHandler(async (wc, permiso, ok, det) => {
    if (libres.has(permiso)) return ok(true);
    if (!nombres[permiso]) return ok(false);
    const origen = sitio(det.requestingUrl || wc.getURL()), k = `${esPrivada}|${permiso}|${origen}`;
    if (permiso !== 'openExternal' && permisos.has(k)) return ok(permisos.get(k));
    const r = await dialog.showMessageBox(win, { type: 'question', message: `${origen} quiere ${nombres[permiso]}`, detail: det.externalURL ? String(det.externalURL).slice(0, 200) : '', buttons: ['No permitir', 'Permitir'], defaultId: 0, cancelId: 0, noLink: true });
    let si = r.response === 1;
    if (si && MAC && permiso === 'media') for (const t of det.mediaTypes || []) si = await systemPreferences.askForMediaAccess(t === 'audio' ? 'microphone' : 'camera') && si;
    permisos.set(k, si); ok(si);
  });
  ses.on('will-download', (_e, item) => {
    const d = { id: ++sec, nombre: item.getFilename(), url: item.getURL(), estado: 'progreso', recibido: 0, total: item.getTotalBytes(), ruta: '', privada: esPrivada, item };
    descargas.unshift(d);
    const act = () => { d.recibido = item.getReceivedBytes(); d.total = item.getTotalBytes(); d.ruta = item.getSavePath(); avisar(); avisarPaginas('descargas'); };
    item.on('updated', act);
    item.once('done', (_x, s) => { act(); d.estado = s === 'completed' ? 'lista' : s === 'cancelled' ? 'cancelada' : 'fallida'; d.item = null; act(); });
    act();
  });
}

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
async function servir(req) {
  const u = new URL(req.url);
  if (!PAGINAS[u.hostname]) return new Response('No existe', { status: 404 });
  const f = u.pathname === '/' ? 'pagina.html' : path.basename(u.pathname);
  try {
    return new Response(await fs.readFile(path.join(__dirname, 'paginas', f)), { headers: { 'content-type': TIPOS[path.extname(f)] + '; charset=utf-8', 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'" } });
  } catch { return new Response('No existe', { status: 404 }); }
}

// ---------- Pestañas ----------
const politicaRTC = () => (vpn.activa() ? 'disable_non_proxied_udp' : aj().antidetect ? 'default_public_interface_only' : 'default');
const PREF = (esPrivada) => ({ session: esPrivada ? privada : normal, preload: path.join(__dirname, 'preload-pagina.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInSubFrames: true, spellcheck: false, plugins: true });

function abrir(url = 'fenix://inicio/', { esPrivada = false, segundoPlano = false, wcExistente = null, despuesDe = null } = {}) {
  const vista = new WebContentsView({ webPreferences: PREF(esPrivada), ...(wcExistente && { webContents: wcExistente }) });
  const wc = vista.webContents;
  const p = { id: ++sec, vista, wc, privada: esPrivada, titulo: '', icono: '', cargando: false, bloqueados: 0, empresas: {}, ia: {}, aviso: null, fallo: '' };
  const i = despuesDe ? pestanas.indexOf(despuesDe) : -1;
  i >= 0 ? pestanas.splice(i + 1, 0, p) : pestanas.push(p);
  vista.setBackgroundColor('#ffffff'); vista.setVisible(false);
  win.contentView.addChildView(vista);
  wc.setWebRTCIPHandlingPolicy(politicaRTC());

  wc.setWindowOpenHandler(({ url: u, disposition }) => {
    if (u && !/^(https?:|about:blank|blob:|data:)/i.test(u)) return { action: 'deny' };
    return { action: 'allow', outlivesOpener: true, overrideBrowserWindowOptions: { webPreferences: PREF(esPrivada) }, createWindow: (o) => abrir(null, { esPrivada, segundoPlano: disposition === 'background-tab', wcExistente: o.webContents, despuesDe: p }).wc };
  });
  const vigilar = (e) => { // una web no puede abrir páginas internas ni archivos locales
    const marco = e.frame?.url || wc.getURL();
    if ((interna(e.url) || /^file:/i.test(e.url)) && !interna(marco)) e.preventDefault();
  };
  wc.on('will-frame-navigate', vigilar);
  wc.on('will-redirect', (e) => { if (interna(e.url) || /^file:/i.test(e.url)) e.preventDefault(); });
  wc.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) { p.bloqueados = 0; p.empresas = {}; p.ia = {}; p.icono = ''; if (!e.url.startsWith('fenix://error')) p.fallo = ''; avisar(); } });
  wc.on('did-start-loading', () => { p.cargando = true; avisar(); });
  wc.on('did-stop-loading', () => { p.cargando = false; avisar(); });
  wc.on('page-title-updated', (_e, t) => { p.titulo = t; anotar(p, true); avisar(); });
  wc.on('page-favicon-updated', async (_e, l) => {
    const u = wc.getURL();
    p.icono = await traerIcono(wc.session, l[0]); if (wc.isDestroyed() || wc.getURL() !== u) return; avisar();
  });
  wc.on('did-navigate', () => { if (p === activa && /^http/.test(wc.getURL())) ultimaWeb = p; anotar(p); avisar(); });
  wc.on('did-navigate-in-page', (_e, _u, principal) => { if (principal) avisar(); });
  wc.on('did-fail-load', (_e, cod, desc, u, principal) => {
    if (!principal || cod === -3 || interna(u)) return;
    if (!licencia.valida()) return void wc.loadURL('fenix://licencia/').catch(() => {});
    p.fallo = u;
    wc.loadURL('fenix://error/?' + new URLSearchParams({ u, c: desc })).catch(() => {});
  });
  wc.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') { p.fallo = wc.getURL(); wc.loadURL('fenix://error/?' + new URLSearchParams({ u: p.fallo, c: 'CRASH' })).catch(() => {}); } });
  wc.on('enter-html-full-screen', () => { completa = true; acomodar(); });
  wc.on('leave-html-full-screen', () => { completa = false; acomodar(); });
  wc.on('found-in-page', (_e, r) => enviar('encontrado', { n: r.activeMatchOrdinal, total: r.matches }));
  wc.on('zoom-changed', (_e, dir) => zoom(dir === 'in' ? 0.5 : -0.5));
  wc.on('context-menu', (_e, m) => menuContexto(p, m));
  const idWc = wc.id; wc.on('destroyed', () => { destinos.delete(idWc); quitar(p); });
  if (url) wc.loadURL(url).catch(() => {});
  if (!segundoPlano || !activa) activar(p); else avisar();
  return p;
}
async function traerIcono(ses, u) { // sin cookies: un icono no debe identificar ni dejar rastro
  if (!u) return ''; if (u.startsWith('data:image/')) return u;
  try {
    const r = await ses.fetch(u, { credentials: 'omit', signal: AbortSignal.timeout(8000) }), t = r.headers.get('content-type') || '';
    const b = Buffer.from(await r.arrayBuffer());
    return r.ok && b.length < 200000 && /^image\//.test(t) ? `data:${t.split(';')[0]};base64,${b.toString('base64')}` : '';
  } catch { return ''; }
}
function activar(p) {
  if (!p) return;
  if (buscando) cerrarBuscar();
  const antes = activa; activa = p; if (/^http/.test(p.wc.getURL())) ultimaWeb = p; acomodar(); p.vista.setVisible(true);
  if (antes && antes !== p && pestanas.includes(antes)) antes.vista.setVisible(false);
  avisar();
  if (p.wc.getURL().startsWith('fenix://inicio') || !p.wc.getURL()) enfocarBarra(); else p.wc.focus();
}
function cerrar(p) {
  if (!p) return;
  if (!p.privada && !interna(p.wc.getURL())) cerradas.push(p.wc.getURL());
  quitar(p); if (!p.wc.isDestroyed()) p.wc.close();
}
function quitar(p) {
  const i = pestanas.indexOf(p); if (i < 0) return;
  pestanas.splice(i, 1); if (ultimaWeb === p) ultimaWeb = null;
  if (!win || win.isDestroyed()) return;
  p.aviso?.cerrar?.(); p.aviso = null;
  win.contentView.removeChildView(p.vista);
  if (p.privada && !pestanas.some((x) => x.privada)) p.wc.isDestroyed() ? limpiarPrivada() : p.wc.once('destroyed', limpiarPrivada);
  if (activa === p) { activa = null; completa = false; pestanas.length ? activar(pestanas[Math.min(i, pestanas.length - 1)]) : win.close(); } else avisar();
}
async function limpiarPrivada() {
  await privada.closeAllConnections(); // una respuesta en camino no debe dejar cookies después de borrar
  for (const k of permisos.keys()) if (k.startsWith('true|')) permisos.delete(k);
  for (let i = descargas.length; i--;) if (descargas[i].privada && !descargas[i].item) descargas.splice(i, 1);
  await privada.clearStorageData(); await privada.clearCache(); await privada.clearAuthCache();
}
function acomodar() {
  if (!win || win.isDestroyed()) return;
  const { width, height } = win.getContentBounds(), y = completa ? 0 : ALTO + (buscando ? ALTO_BUSCAR : 0) + (avisoActual() ? ALTO_AVISO : 0);
  ui.setBounds({ x: 0, y: 0, width, height: completa ? 0 : y });
  if (activa) activa.vista.setBounds({ x: 0, y, width, height: Math.max(0, height - y) });
}

function resolver(t) {
  t = String(t).trim();
  if (!t) return null;
  if (/^(https?|file|fenix|about|view-source):/i.test(t)) return t;
  if (/^(localhost|\d{1,3}(\.\d{1,3}){3}|\[[\da-f:]+\])(:\d+)?([/?#].*)?$/i.test(t)) return 'http://' + t;
  if (!/\s/.test(t) && /^[^/?#@]+\.[a-z\u00a1-\uffff]{2,}(:\d+)?([/?#].*)?$/i.test(t)) return 'https://' + t;
  return (BUSCADORES[aj().buscador] || BUSCADORES.duckduckgo)[1] + encodeURIComponent(t);
}
function ir(t) { let u = resolver(t); if (u && !interna(u) && !licencia.valida()) u = 'fenix://licencia/'; if (u && activa) { activa.wc.loadURL(u).catch(() => {}); activa.wc.focus(); } }
function irInterna(n) {
  const u = `fenix://${n}/`, p = pestanas.find((x) => x.wc.getURL() === u);
  if (p) return activar(p);
  if (activa && activa.wc.getURL().startsWith('fenix://inicio')) { activa.wc.loadURL(u).catch(() => {}); activa.wc.focus(); } else abrir(u, { despuesDe: activa });
}
function anotar(p, soloTitulo) {
  const url = p.wc.getURL(), h = almacen.datos.historial;
  if (p.privada || !/^https?:/.test(url)) return;
  if (h[0] && h[0].url === url) h[0].titulo = p.wc.getTitle() || url;
  else if (!soloTitulo) { h.unshift({ url, titulo: p.wc.getTitle() || url, fecha: Date.now() }); h.length = Math.min(h.length, 5000); }
  almacen.guardar();
}

// ---------- Avisos bajo la barra (guardar clave, acceso, actualización) ----------
let avisoActualizacion = null;
const avisoActual = () => activa?.aviso || avisoActualizacion;
function ponerAviso(p, a) { if (p.aviso && p.aviso !== a) p.aviso.cerrar?.(); p.aviso = a && { id: ++sec, ...a }; acomodar(); avisar(); }
function responderAviso(r) {
  const a = avisoActual(); if (!a || a.id !== r.id) return;
  if (a === avisoActualizacion) { avisoActualizacion = null; acomodar(); avisar(); if (r.ok) a.licencia ? irInterna('licencia') : reiniciarYActualizar(); return; }
  activa.aviso = null; acomodar(); avisar(); r.ok ? a.si(r) : r.nunca ? a.nunca?.() : a.cerrar?.();
}
function reiniciarYActualizar() { guardarSesion(); almacen.datos.restaurarUnaVez = true; almacen.guardarYa(); act.instalar(); }
function guardarSesion() { almacen.datos.sesion = pestanas.filter((p) => !p.privada).map((p) => p.fallo || p.wc.getURL()).filter((u) => /^https?:/.test(u)).slice(0, 50); }
act.on('cambio', (e) => { if (e.fase === 'lista') avisoActualizacion = { id: ++sec, texto: `La versión ${e.version} está lista.`, botonSi: 'Reiniciar y actualizar', botonNo: 'Al cerrar' }; acomodar(); avisar(); avisarPaginas('ajustes'); });

ipcMain.on('clave-escrita', (e, d) => {
  const p = pestanas.find((x) => x.wc === e.sender);
  if (!p || p.privada || !aj().guardarClaves || !almacen.cifrable() && !process.env.FENIX_PRUEBA || e.senderFrame !== e.sender.mainFrame) return;
  const origen = claves.origenValido(e.senderFrame.url), usuario = String(d?.usuario ?? '').slice(0, 300), clave = String(d?.clave ?? '').slice(0, 1000);
  if (!origen || !clave || almacen.datos.noGuardar.includes(origen)) return;
  const ya = claves.de(origen).find((c) => c.usuario === usuario); if (ya && ya.clave === clave) return;
  ponerAviso(p, { texto: `${ya ? '¿Actualizar' : '¿Guardar'} la contraseña${usuario ? ' de ' + usuario : ''} para ${sitio(origen)}?`, botonSi: ya ? 'Actualizar' : 'Guardar', botonNo: 'Ahora no', botonNunca: ya ? '' : 'Nunca aquí',
    si: () => { claves.poner(origen, usuario, clave); avisar(); avisarPaginas('claves'); }, nunca: () => { almacen.datos.noGuardar.push(origen); almacen.guardar(); } });
});
function rellenar(p, c) { if (claves.origenValido(p.wc.mainFrame.url) === c.origen) { p.wc.focus(); p.wc.send('rellenar', { origen: c.origen, usuario: c.usuario, clave: c.clave }); } }

// ---------- Estado hacia la interfaz ----------
let pend = false;
const enviar = (n, d) => { if (ui && !ui.webContents.isDestroyed()) ui.webContents.send('evento', n, d); };
function urlVisible(p) { const u = p.fallo || p.wc.getURL(); return u.startsWith('fenix://inicio') ? '' : u; }
function avisar() {
  if (pend) return; pend = true;
  setTimeout(() => {
    pend = false; if (win && !win.isDestroyed() && aj().restaurar) guardarSesion(); if (!win || win.isDestroyed() || ui.webContents.isDestroyed()) return;
    const url = activa ? urlVisible(activa) : '';
    ui.webContents.send('estado', {
      pestanas: pestanas.map((p) => ({ id: p.id, titulo: tituloDe(p), icono: p.icono, interna: interna(p.wc.getURL()) || !p.wc.getURL(), cargando: p.cargando, privada: p.privada })),
      activa: activa?.id, url, cargando: !!activa?.cargando, privada: !!activa?.privada,
      atras: !!activa?.wc.navigationHistory.canGoBack(), adelante: !!activa?.wc.navigationHistory.canGoForward(),
      favorita: almacen.datos.favoritos.some((f) => f.url === url), marcable: /^https?:/.test(url), bloqueados: activa?.bloqueados || 0, permitido: !!activa && /^https?:/.test(url) && aj().bloqueador && permitido(sitio(url), activa.privada),
      vpn: vpn.estado, antidetect: aj().antidetect, sistema: ((s) => s && { id: s.id, nombre: s.nombre, movil: !!s.movil })(sistemaActivo()), aviso: ((a) => a && { id: a.id, ia: !!a.ia, texto: a.texto, campos: !!a.campos, botonSi: a.botonSi, botonNo: a.botonNo, botonNunca: a.botonNunca })(avisoActual()), claves: activa ? claves.de(url).length : 0, actualizar: act.estado.fase === 'lista',
      bajando: descargas.filter((d) => d.item).length, complementos: complementos.barra(),
    });
    win.setTitle(`${activa ? tituloDe(activa) : 'Nueva pestaña'} - Navegador Fénix`);
  }, 30);
}
function avisarPaginas(que) { for (const p of pestanas) if (interna(p.wc.getURL())) p.wc.send('pagina-cambio', que); }
vpn.on('cambio', () => { for (const p of pestanas) p.wc.setWebRTCIPHandlingPolicy(politicaRTC()); avisar(); avisarPaginas('vpn'); });

// ---------- Acciones ----------
const enfocarBarra = () => { ui.webContents.focus(); enviar('enfocar'); };
function zoom(d) { if (activa) activa.wc.setZoomLevel(d === 0 ? 0 : Math.max(-4, Math.min(6, activa.wc.getZoomLevel() + d))); }
function abrirBuscar() { buscando = true; acomodar(); ui.webContents.focus(); enviar('buscar', true); }
function cerrarBuscar() { buscando = false; activa?.wc.stopFindInPage('keepSelection'); acomodar(); enviar('buscar', false); }
function marcar() {
  if (!activa) return; const url = urlVisible(activa), f = almacen.datos.favoritos, i = f.findIndex((x) => x.url === url);
  if (!/^https?:/.test(url)) return;
  i >= 0 ? f.splice(i, 1) : f.push({ url, titulo: activa.titulo || url });
  almacen.guardar(); avisar(); avisarPaginas('favoritos');
}
const saltar = (n) => { const i = pestanas.indexOf(activa); activar(pestanas[(i + n + pestanas.length) % pestanas.length]); };
const recargar = (sinCache) => { if (!activa) return; if (activa.fallo) return activa.wc.loadURL(activa.fallo).catch(() => {}); sinCache ? activa.wc.reloadIgnoringCache() : activa.wc.reload(); };
const ORDENES = {
  nueva: () => abrir(undefined, { esPrivada: !!activa?.privada }), privada: () => abrir(undefined, { esPrivada: true }),
  activar: (id) => activar(pestanas.find((p) => p.id === id)), cerrar: (id) => cerrar(pestanas.find((p) => p.id === id)),
  mover: ({ id, antes }) => { const p = pestanas.find((x) => x.id === id); if (!p || id === antes) return; pestanas.splice(pestanas.indexOf(p), 1); const j = pestanas.findIndex((x) => x.id === antes); pestanas.splice(j < 0 ? pestanas.length : j, 0, p); avisar(); },
  atras: () => activa?.wc.navigationHistory.goBack(), adelante: () => activa?.wc.navigationHistory.goForward(),
  recargar: () => recargar(), detener: () => activa?.wc.stop(), inicio: () => ir('fenix://inicio/'), ir, marcar,
  interna: (n) => PAGINAS[n] && irInterna(n), foco: () => activa?.wc.focus(),
  buscar: ({ texto, atras, sigue }) => texto ? activa?.wc.findInPage(texto, { forward: !atras, findNext: !sigue }) : activa?.wc.stopFindInPage('clearSelection'),
  cerrarBuscar: () => { cerrarBuscar(); activa?.wc.focus(); },
  aviso: responderAviso,
  claves: ({ x, y }) => {
    const p = activa, l = p ? claves.de(p.wc.getURL()) : []; if (!l.length) return;
    if (l.length === 1) return rellenar(p, l[0]);
    Menu.buildFromTemplate(l.map((c) => ({ label: c.usuario || '(sin usuario)', click: () => rellenar(p, c) }))).popup({ window: win, x: Math.round(x), y: Math.round(y) });
  },
  rastreadores: ({ x, y }) => {
    const l = Object.entries(activa?.empresas || {}).sort((a, b) => b[1] - a[1]), p = activa, si = !!p && permitido(sitio(p.wc.getURL()), p.privada); if (!l.length && !si) return;
    Menu.buildFromTemplate([{ label: si ? 'El bloqueo está apagado en este sitio' : 'Intentaron rastrearte aquí', enabled: false }, ...l.slice(0, 20).map(([n, c]) => ({ label: `${n} (${c})`, enabled: false })), { type: 'separator' }, { label: si ? 'Volver a bloquear en este sitio' : 'Permitir en este sitio', click: () => permitirSitio(p, !si) }, { label: 'Abrir Antideteck Fénix', click: () => irInterna('antideteck') }]).popup({ window: win, x: Math.round(x), y: Math.round(y) });
  },
  menu: ({ x, y }) => Menu.buildFromTemplate(menuPrincipal()).popup({ window: win, x: Math.round(x), y: Math.round(y) }),
  complementoAbrir: (d) => abrirPopupComplemento(d.id, d),
};
let popupExt = null;
function cerrarPopupExt() { if (popupExt && !popupExt.isDestroyed()) popupExt.close(); popupExt = null; }
function posicionarPopup(ancla) {
  if (!popupExt || popupExt.isDestroyed() || !win || win.isDestroyed()) return;
  const cb = win.getContentBounds(), sz = popupExt.getContentBounds();
  let x = Math.round(cb.x + (ancla?.x ?? cb.width) - sz.width), y = Math.round(cb.y + (ancla?.y ?? 48) + 2);
  x = Math.max(cb.x + 4, Math.min(x, cb.x + cb.width - sz.width - 4)); y = Math.max(cb.y + 4, y);
  popupExt.setPosition(x, y);
}
function abrirPopupComplemento(id, ancla) {
  const a = complementos.accion(id); if (!a) return;
  const url = a.popup || a.opciones; if (!url) return; // no hay ventana que mostrar
  cerrarPopupExt();
  popupExt = new BrowserWindow({ frame: false, resizable: false, show: false, width: 360, height: 500, backgroundColor: '#ffffff', webPreferences: { session: normal } });
  popupExt.setMenuBarVisibility?.(false);
  popupExt.loadURL(url).catch(() => {});
  popupExt.webContents.on('did-finish-load', async () => {
    try {
      const [w, h] = await popupExt.webContents.executeJavaScript('[Math.ceil(Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0, 220)), Math.ceil(Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0, 120))]');
      if (popupExt && !popupExt.isDestroyed()) { popupExt.setContentSize(Math.min(800, w), Math.min(600, h)); posicionarPopup(ancla); }
    } catch {}
  });
  popupExt.once('ready-to-show', () => { posicionarPopup(ancla); popupExt.show(); });
  popupExt.on('blur', cerrarPopupExt);
  popupExt.on('closed', () => { popupExt = null; });
}
const traducir = () => { const u = activa && urlVisible(activa); if (/^https?:/.test(u || '')) abrir('https://translate.google.com/translate?sl=auto&tl=es&u=' + encodeURIComponent(u), { esPrivada: activa.privada, despuesDe: activa }); };
const reabrir = () => { const u = cerradas.pop(); if (u) abrir(u); };
function menuPrincipal() {
  const i = (label, accelerator, click) => ({ label, accelerator, click, registerAccelerator: false }), s = { type: 'separator' };
  return [...(act.estado.fase === 'lista' ? [i('Reiniciar y actualizar', undefined, reiniciarYActualizar), s] : []), i('Nueva pestaña', 'CmdOrCtrl+T', ORDENES.nueva), i('Nueva pestaña privada', 'CmdOrCtrl+Shift+N', ORDENES.privada), i('Reabrir pestaña cerrada', 'CmdOrCtrl+Shift+T', reabrir), s,
    i('Favoritos', 'CmdOrCtrl+Shift+O', () => irInterna('favoritos')), i('Historial', MAC ? 'Cmd+Y' : 'CmdOrCtrl+H', () => irInterna('historial')), i('Descargas', 'CmdOrCtrl+J', () => irInterna('descargas')), i('Contraseñas', undefined, () => irInterna('claves')), s,
    i('VPN Fénix', undefined, () => irInterna('vpn')), i('Antideteck Fénix', undefined, () => irInterna('antideteck')), ...(complementos.soportado ? [i('Complementos', undefined, () => irInterna('complementos'))] : []), s,
    i('Buscar en la página', 'CmdOrCtrl+F', abrirBuscar), i('Traducir al español', undefined, traducir), i('Imprimir…', 'CmdOrCtrl+P', () => activa?.wc.print()), i('Acercar', 'CmdOrCtrl+Plus', () => zoom(0.5)), i('Alejar', 'CmdOrCtrl+-', () => zoom(-0.5)), i('Tamaño normal', 'CmdOrCtrl+0', () => zoom(0)), s,
    i('Herramientas de desarrollo', MAC ? 'Alt+Cmd+I' : 'F12', () => activa?.wc.toggleDevTools()), i('Licencia', undefined, () => irInterna('licencia')), i('Ajustes', 'CmdOrCtrl+,', () => irInterna('ajustes')), i('Salir', 'CmdOrCtrl+Q', () => app.quit())];
}
function atajos() {
  const oculto = (accelerator, click) => ({ label: accelerator, accelerator, click, visible: false, acceleratorWorksWhenHidden: true });
  const fijo = menuPrincipal().map((m) => ({ ...m, registerAccelerator: true }));
  fijo.push(oculto('CmdOrCtrl+W', () => cerrar(activa)), oculto('CmdOrCtrl+L', enfocarBarra), oculto('F6', enfocarBarra), oculto('CmdOrCtrl+D', marcar), oculto('CmdOrCtrl+R', () => recargar()), oculto('F5', () => recargar()), oculto('CmdOrCtrl+Shift+R', () => recargar(true)),
    oculto(MAC ? 'Cmd+[' : 'Alt+Left', ORDENES.atras), oculto(MAC ? 'Cmd+]' : 'Alt+Right', ORDENES.adelante), oculto('Ctrl+Tab', () => saltar(1)), oculto('Ctrl+Shift+Tab', () => saltar(-1)), oculto('CmdOrCtrl+=', () => zoom(0.5)), oculto('F11', () => win.setFullScreen(!win.isFullScreen())));
  for (let n = 1; n <= 9; n++) fijo.push(oculto(`CmdOrCtrl+${n}`, () => activar(n === 9 ? pestanas.at(-1) : pestanas[n - 1])));
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Fénix', submenu: fijo }, { role: 'editMenu', label: 'Editar' }, ...(MAC ? [{ role: 'windowMenu', label: 'Ventana' }] : [])]));
}
function menuContexto(p, m) {
  const t = [], s = { type: 'separator' }, wc = p.wc, hist = wc.navigationHistory;
  if (/^https?:/.test(m.linkURL)) t.push({ label: 'Abrir enlace en pestaña nueva', click: () => abrir(m.linkURL, { esPrivada: p.privada, segundoPlano: true, despuesDe: p }) }, { label: 'Abrir enlace en pestaña privada', click: () => abrir(m.linkURL, { esPrivada: true, despuesDe: p }) }, { label: 'Copiar enlace', click: () => clipboard.writeText(m.linkURL) }, s);
  if (m.mediaType === 'image') t.push({ label: 'Guardar imagen', click: () => wc.downloadURL(m.srcURL) }, { label: 'Copiar imagen', click: () => wc.copyImageAt(m.x, m.y) }, s);
  if (m.isEditable) t.push({ label: 'Deshacer', role: 'undo' }, { label: 'Cortar', role: 'cut' }, { label: 'Copiar', role: 'copy' }, { label: 'Pegar', role: 'paste' }, { label: 'Seleccionar todo', role: 'selectAll' }, s);
  else if (m.selectionText.trim()) { const q = m.selectionText.trim(); t.push({ label: 'Copiar', role: 'copy' }, { label: `Buscar “${q.slice(0, 30)}”`, click: () => abrir((BUSCADORES[aj().buscador] || BUSCADORES.duckduckgo)[1] + encodeURIComponent(q), { esPrivada: p.privada, despuesDe: p }) }, s); }
  t.push({ label: 'Atrás', enabled: hist.canGoBack(), click: () => hist.goBack() }, { label: 'Adelante', enabled: hist.canGoForward(), click: () => hist.goForward() }, { label: 'Recargar', click: () => recargar() }, s, { label: 'Inspeccionar', click: () => wc.inspectElement(m.x, m.y) });
  Menu.buildFromTemplate(t).popup({ window: win });
}

// ---------- Mensajes ----------
ipcMain.on('ui', (e, n, d) => { if (e.sender === ui?.webContents && Object.hasOwn(ORDENES, n)) ORDENES[n](d); });
ipcMain.handle('ui-sugerir', (e, t) => {
  if (e.sender !== ui?.webContents) return [];
  t = String(t).toLowerCase(); const vistos = new Set(), r = [];
  for (const x of [...almacen.datos.favoritos, ...almacen.datos.historial]) {
    if (r.length >= 6) break;
    if (!vistos.has(x.url) && (x.url.toLowerCase().includes(t) || x.titulo.toLowerCase().includes(t))) { vistos.add(x.url); r.push({ url: x.url, titulo: x.titulo }); }
  }
  return r;
});
ipcMain.on('huella', (e, host) => {
  if (!aj().antidetect) { e.returnValue = null; return; }
  let h = host; if (h === null) { try { h = sitio(e.senderFrame.top.url); } catch { h = ''; } }
  const p = pestanas.find((x) => x.wc === e.sender);
  const z = disfraz();
  e.returnValue = { zona: z?.zona, idioma: z?.idioma, disp: sistemas.paraPagina(sistemaActivo()), semilla: crypto.createHmac('sha256', secreto).update((p?.privada ? 'p|' : 'n|') + h).digest().readInt32LE(0) };
});
const elegido = () => { const v = almacen.leerVpn(); return v.lista.find((x) => x.id === v.elegido) || v.lista[0] || null; };
function guardarServidor(c, id) {
  const v = almacen.leerVpn(), viejo = v.lista.find((x) => x.id === id);
  if (viejo) { if (!c.clave && viejo.host === c.host) c.clave = viejo.clave; v.lista[v.lista.indexOf(viejo)] = { ...c, id }; }
  else v.lista.push({ ...c, id: id = Math.max(0, ...v.lista.map((x) => x.id)) + 1 });
  if (!vpn.activa() || !v.elegido) v.elegido = id;
  almacen.ponerVpn(v);
  if (viejo && vpn.activa() && v.elegido === id) vpn.conectar(elegido());
  return id;
}
async function elegirArchivo(nombre, extensions) {
  const r = await dialog.showOpenDialog(win, { title: nombre, filters: [{ name: nombre, extensions }], properties: ['openFile'] }); if (r.canceled) return null;
  if ((await fs.stat(r.filePaths[0])).size > 30e6) throw new Error('El archivo es demasiado grande.');
  return fs.readFile(r.filePaths[0], 'utf8');
}
const ACC = {
  datos: () => ({
    ajustes: aj(), buscadores: Object.entries(BUSCADORES).map(([id, [n]]) => ({ id, nombre: n })), sistemas: sistemas.lista(), favoritos: almacen.datos.favoritos, vpn: vpn.estado, bloqueados,
    ...((v) => ({ elegido: v.elegido, servidores: v.lista.map(({ clave, texto, ...c }) => ({ ...c, tieneClave: !!clave })) }))(almacen.leerVpn()),
    aprendidos: Object.keys(almacen.datos.aprendidos), dominios: antid.totalDominios, pagina: ultimaWeb && { sitio: sitio(ultimaWeb.wc.getURL()), empresas: Object.entries(ultimaWeb.empresas).sort((a, b) => b[1] - a[1]), ia: Object.keys(ultimaWeb.ia), permitido: permitido(sitio(ultimaWeb.wc.getURL()), ultimaWeb.privada) },
    permitidos: almacen.datos.sitiosPermitidos, ia: Object.entries(almacen.datos.iaBloqueados).sort((a, b) => b[1] - a[1]), iaPermitidos: almacen.datos.iaPermitidos,
    cifrable: almacen.cifrable(), actualizacion: act.estado,
    version: app.getVersion(), mac: MAC, chromium: process.versions.chrome, electron: process.versions.electron,
    complementosOn: complementos.soportado, complementos: complementos.lista(),
  }),
  historial: (q) => { const t = String(q || '').toLowerCase(); return almacen.datos.historial.filter((h) => !t || (h.url + h.titulo).toLowerCase().includes(t)).slice(0, 300); },
  borrarHistorial: (d) => { const h = almacen.datos.historial; almacen.datos.historial = d ? h.filter((x) => !(x.url === d.url && x.fecha === d.fecha)) : []; if (!d) { almacen.datos.observados = {}; almacen.datos.iaBloqueados = {}; almacen.datos.iaVistos = {}; } almacen.guardar(); },
  borrarFavorito: (url) => { almacen.datos.favoritos = almacen.datos.favoritos.filter((f) => f.url !== url); almacen.guardar(); avisar(); },
  ajuste: async ({ clave, valor }) => {
    if (clave === 'buscador' ? !BUSCADORES[valor] : !['bloqueador', 'antidetect', 'killSwitch', 'vpnAlIniciar', 'hora', 'aprender', 'limpiar', 'cookiesTerceros', 'guardarClaves', 'restaurar', 'animar', 'ia', 'iaPrivada'].includes(clave) || typeof valor !== 'boolean') return;
    aj()[clave] = valor; almacen.guardar();
    for (const p of pestanas) p.wc.setWebRTCIPHandlingPolicy(politicaRTC());
    if (clave === 'killSwitch' && !valor && vpn.estado.fase === 'error') await vpn.desconectar();
    avisar();
  },
  buscar: (t) => ir(t),
  licencia: () => licencia.estado(), licenciaActivar: (t) => licencia.activar(t), licenciaQuitar: () => licencia.quitar(), licenciaComprobar: () => licencia.comprobar(),
  licenciaCopiar: () => clipboard.writeText(licencia.estado().equipo),
  licenciaPedir: (que) => { const e = licencia.estado(); // se abre en el navegador del sistema: Fénix aún no puede navegar
    if (que === 'tarjeta' && /^https:/.test(e.comprar)) shell.openExternal(e.comprar);
    if (que === 'whatsapp' && e.whatsapp) shell.openExternal(`https://wa.me/${e.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent('Hola, quiero activar Navegador Fénix. Mi código de equipo es ' + e.equipo)}`); },
  buscarActualizacion: () => act.buscar(), instalarActualizacion: () => reiniciarYActualizar(),
  claves: () => ({ lista: claves.lista().map(({ clave, ...c }) => c), nunca: almacen.datos.noGuardar }),
  claveVer: (id) => claves.lista().find((c) => c.id === id)?.clave,
  claveCopiar: (id) => { const c = claves.lista().find((x) => x.id === id); if (!c) return; clipboard.writeText(c.clave); setTimeout(() => { if (clipboard.readText() === c.clave) clipboard.clear(); }, 45000); },
  claveQuitar: (id) => claves.quitar(id),
  importarClaves: async () => { const t = await elegirArchivo('Contraseñas exportadas de Chrome', ['csv']); return t === null ? null : claves.importar(t); },
  importarFavoritos: async () => {
    const t = await elegirArchivo('Favoritos exportados de Chrome', ['html', 'htm']); if (t === null) return null;
    const f = almacen.datos.favoritos, ya = new Set(f.map((x) => x.url)), n = claves.favoritosDeHtml(t).filter((x) => !ya.has(x.url) && ya.add(x.url)); f.push(...n); almacen.guardar(); avisar(); return n.length;
  },
  descargas: () => descargas.map(({ item, ...d }) => d),
  descarga: ({ id, que }) => { const d = descargas.find((x) => x.id === id); if (!d) return; if (que === 'cancelar') d.item?.cancel(); if (que === 'carpeta' && d.ruta) shell.showItemInFolder(d.ruta); if (que === 'quitar' && !d.item) descargas.splice(descargas.indexOf(d), 1); avisarPaginas('descargas'); },
  vpnArchivo: async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Elige tu archivo de WireGuard', filters: [{ name: 'WireGuard', extensions: ['conf'] }], properties: ['openFile'] });
    if (r.canceled) return null;
    if ((await fs.stat(r.filePaths[0])).size > 65536) throw new Error('Ese archivo es demasiado grande para ser de WireGuard.');
    guardarServidor(vpn.validar({ tipo: 'wireguard', texto: await fs.readFile(r.filePaths[0], 'utf8'), nombre: path.basename(r.filePaths[0], '.conf') })); return true;
  },
  vpnGuardar: (c) => guardarServidor(vpn.validar(c), c.id),
  vpnPais: (pais) => { const c = elegido(); if (c?.tipo === 'pais') guardarServidor(vpn.validar({ ...c, pais }), c.id); },
  vpnOlvidar: async (id) => { const v = almacen.leerVpn(); if (v.elegido === id && vpn.activa()) await vpn.desconectar(); v.lista = v.lista.filter((x) => x.id !== id); if (v.elegido === id) v.elegido = v.lista[0]?.id ?? null; almacen.ponerVpn(v); },
  vpnConectar: (id) => { if (!licencia.valida()) throw new Error('Activa tu licencia para usar la VPN.'); const v = almacen.leerVpn(); if (id) { v.elegido = id; almacen.ponerVpn(v); } const c = elegido(); if (!c) throw new Error('Primero agrega un servidor.'); vpn.conectar(c); },
  olvidarRastreador: (d) => { delete almacen.datos.aprendidos[d]; if (!almacen.datos.noAprender.includes(d)) almacen.datos.noAprender.push(d); almacen.guardar(); },
  permitirSitio: (si) => { if (ultimaWeb) permitirSitio(ultimaWeb, si === true); },
  bloquearSitio: (d) => bloquearSitio(String(d)),
  iaCopiar: () => clipboard.writeText('IA de Fénix ' + app.getVersion() + ', servidores bloqueados:\n' + Object.entries(almacen.datos.iaBloqueados).sort((a, b) => b[1] - a[1]).map(([h, n]) => h + ' ' + n).join('\n')),
  iaBorrar: () => { almacen.datos.iaBloqueados = {}; almacen.datos.iaVistos = {}; avisadosIA.clear(); almacen.guardar(); },
  iaPermitir: (h) => permitirIA(String(h)),
  iaQuitar: (h) => { almacen.datos.iaPermitidos = almacen.datos.iaPermitidos.filter((x) => x !== h); almacen.guardar(); },
  vpnDesconectar: () => vpn.desconectar(),
  proxyEquipo: () => licencia.proxyEquipo(),
  proxyEquipoCopiar: () => clipboard.writeText(licencia.proxyEquipo()),
  proxyActivar: (codigo) => {
    const c = licencia.leerProxy(codigo);
    const prev = almacen.leerVpn().lista.find((x) => x.host === c.host && x.tipo === c.tipo && (c.tipo === 'pais' ? x.pais === c.pais : x.usuario === c.usuario));
    const id = guardarServidor(vpn.validar(c), prev?.id);
    const v = almacen.leerVpn(); v.elegido = id; almacen.ponerVpn(v);
    if (licencia.valida()) vpn.conectar(elegido());
    return { nombre: c.nombre || 'Proxy', vence: c.vence, conecta: licencia.valida() };
  },
  borrarDatos: async () => { almacen.datos.historial = []; almacen.datos.observados = {}; almacen.datos.iaBloqueados = {}; almacen.datos.iaVistos = {}; almacen.guardar(); await normal.clearCache(); await normal.clearStorageData(); await normal.clearAuthCache(); permisos.clear(); },
  nuevaIdentidad: async () => {
    secreto = crypto.randomBytes(32); permisos.clear();
    for (const s of [normal, privada]) { await s.clearStorageData(); await s.clearCache(); await s.clearAuthCache(); await s.closeAllConnections(); }
    for (const p of pestanas) if (!interna(p.wc.getURL())) p.wc.reload();
  },
  complementoInstalar: (enlace) => complementos.instalarEnlace(enlace),
  complementoArchivo: () => complementos.instalarArchivo(),
  complementoQuitar: (id) => complementos.quitar(String(id)),
  sistema: ({ on, id }) => {
    if (typeof on === 'boolean') aj().sistemaOn = on;
    if (id && sistemas.buscar(id)) aj().sistemaId = id;
    almacen.guardar();
    const sis = sistemaActivo();
    for (const s of [normal, privada]) s.setUserAgent(sis ? sis.ua : app.userAgentFallback);
    for (const p of pestanas) if (!interna(p.wc.getURL())) p.wc.reload();
    avisar();
  },
};
ipcMain.handle('pagina', async (e, accion, d) => {
  if (!e.senderFrame || e.senderFrame.parent || !interna(e.senderFrame.url) || !Object.hasOwn(ACC, accion)) throw new Error('No permitido');
  try { return { ok: await ACC[accion](d) }; } catch (x) { return { error: x.message }; }
});

app.on('login', (e, _wc, _d, info, ok) => { const c = info.isProxy && vpn.credenciales(`${_wc?.id}|${_d.url}`); if (c) { e.preventDefault(); return ok(...c); }
  const p = !info.isProxy && pestanas.find((x) => x.wc === _wc); if (!p) return; // sitio que pide usuario y clave (HTTP)
  e.preventDefault(); let hecho = false; const fin = (...a) => { if (!hecho) { hecho = true; ok(...a); } };
  ponerAviso(p, { texto: `${info.host} pide usuario y contraseña.`, campos: true, botonSi: 'Entrar', botonNo: 'Cancelar', si: (r) => fin(String(r.usuario || ''), String(r.clave || '')), cerrar: () => fin() });
});

// ---------- Arranque ----------
const urlDeArgs = (a) => a.slice(1).find((x) => /^https?:\/\//i.test(x));
// macOS: enlaces abiertos desde otras apps
app.on('open-url', (e, u) => { e.preventDefault(); if (/^https?:\/\//i.test(u)) app.whenReady().then(() => setTimeout(() => { if (win && !win.isDestroyed()) { win.show(); abrir(u); } }, 300)); });
app.on('second-instance', (_e, args) => { if (!win) return; if (win.isMinimized()) win.restore(); win.focus(); const u = urlDeArgs(args); if (u) abrir(u); });
app.whenReady().then(async () => {
  almacen.cargar();
  normal = session.fromPartition('persist:fenix'); privada = session.fromPartition('privada');
  prepararSesion(normal, false); prepararSesion(privada, true);
  const red = act.iniciar(vpn.credenciales); // el actualizador también respeta la VPN y el kill switch
  const sesLic = session.fromPartition('licencia'); licencia.credenciales = vpn.credenciales;
  vpn.iniciar([normal, privada, sesLic, ...(red ? [red] : [])], { killSwitch: () => aj().killSwitch });
  await complementos.iniciar(normal); complementos.on('cambio', () => { avisar(); avisarPaginas('complementos'); });
  await licencia.iniciar(sesLic); licencia.on('cambio', cambioLicencia);
  const c = aj().vpnAlIniciar && licencia.valida() && elegido();
  if (c) { await vpn.bloquear(); vpn.conectar(c, { automatica: true }); } // nada sale directo mientras conecta
  crearVentana(); act.programar(); licencia.programar(); setTimeout(avisarVencimiento, 6000); setInterval(avisarVencimiento, 12 * 3600e3);
});
function cambioLicencia(e) {
  avisarPaginas('licencia'); if (!win || win.isDestroyed()) return;
  if (e.valida) { const p = pestanas.find((x) => x.wc.getURL().startsWith('fenix://licencia')); if (p) p.wc.loadURL('fenix://inicio/').catch(() => {}); if (avisoActualizacion?.licencia) { avisoActualizacion = null; acomodar(); } avisar(); }
  else { if (vpn.activa()) vpn.desconectar(); irInterna('licencia'); }
}
function avisarVencimiento() {
  const e = licencia.estado(); if (!e.valida || e.dias === null || e.dias > 3 || avisoActualizacion || !win || win.isDestroyed()) return;
  avisoActualizacion = { id: ++sec, licencia: true, texto: e.dias <= 1 ? 'Tu licencia vence en menos de 24 horas.' : `Tu licencia vence en ${e.dias} días.`, botonSi: 'Renovar', botonNo: 'Después' }; acomodar(); avisar();
}
function crearVentana() {
  win = new BaseWindow({ width: 1280, height: 820, minWidth: 620, minHeight: 420, title: 'Navegador Fénix', backgroundColor: '#14261a', icon: path.join(__dirname, 'ui', 'icono.png'),
    titleBarStyle: 'hidden', ...(MAC ? { trafficLightPosition: { x: 14, y: 13 } } : { titleBarOverlay: { color: '#14261a', symbolColor: '#f1ead2', height: 40 } }) });
  ui = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'ui', 'preload.js'), sandbox: true, contextIsolation: true } });
  ui.setBackgroundColor('#14261a'); win.contentView.addChildView(ui);
  ui.webContents.loadFile(path.join(__dirname, 'ui', 'index.html'), { query: { so: process.platform } });
  ui.webContents.on('will-navigate', (e) => e.preventDefault());
  ui.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ui.webContents.on('did-finish-load', () => { avisar(); if (activa?.wc.getURL().startsWith('fenix://inicio')) enfocarBarra(); });
  win.on('resize', acomodar);
  win.on('close', () => { if (aj().restaurar) guardarSesion(); });
  win.on('closed', () => { vpn.cerrar(); almacen.guardarYa(); for (const p of pestanas.splice(0)) if (!p.wc.isDestroyed()) p.wc.close(); app.quit(); });
  atajos();
  const previas = aj().restaurar || almacen.datos.restaurarUnaVez ? almacen.datos.sesion : []; almacen.datos.restaurarUnaVez = false; almacen.guardar();
  const u = urlDeArgs(process.argv); if (licencia.valida()) for (const x of previas) abrir(x, { segundoPlano: true });
  if (!licencia.valida()) abrir('fenix://licencia/'); else if (u || !previas.length) abrir(u || undefined);
}
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { vpn.cerrar(); almacen.guardarYa(); });
if (process.env.FENIX_PRUEBA && !app.isPackaged) require('../test/dentro.js')({ get pestanas() { return pestanas; }, get activa() { return activa; }, get ui() { return ui; }, get win() { return win; }, abrir, ir, resolver, vpn, almacen, ORDENES, ACC, antid, licencia, cambioLicencia, avisarVencimiento, claves, act, responderAviso, avisoActual, guardarServidor, elegido, sesiones: () => [normal, privada] });
