const { contextBridge, ipcRenderer } = require('electron');

// Antideteck Fénix. Esta función se ejecuta dentro de cada página, antes que sus
// scripts. Añade un ruido mínimo, distinto por sitio y por sesión, a las señales
// con las que se calcula la huella digital, y da valores comunes en otras.
function huella(semilla, zona, idioma, disp) {
// Hora e idioma según el país de la VPN (de tu Antideteck 2.0). self es la ventana que se protege.
function hora(self, TZ, LANG) {
  const { Date, Intl, Function, Navigator, Object, Reflect, WeakMap, Map } = self;

  // ---------- Las funciones cambiadas se muestran como nativas ----------
  const nativos = new WeakMap();
  const toStringPrevio = Function.prototype.toString;
  const toStringNuevo = { toString() {
    return toStringPrevio.call(nativos.has(this) ? nativos.get(this) : this);
  } }.toString;
  nativos.set(toStringNuevo, toStringPrevio);
  Object.defineProperty(Function.prototype, "toString", { value: toStringNuevo, writable: true, configurable: true });

  function parchear(obj, nombre, impl) {
    const d = obj && Object.getOwnPropertyDescriptor(obj, nombre);
    if (!d || typeof d.value !== "function") return;
    const orig = d.value;
    const nuevo = { [nombre](...a) { return impl.call(this, orig, a); } }[nombre];
    try { Object.defineProperty(nuevo, "length", { value: orig.length }); } catch (e) {}
    nativos.set(nuevo, orig);
    Object.defineProperty(obj, nombre, { ...d, value: nuevo });
  }
  function parchearGetter(obj, nombre, valor) {
    const d = obj && Object.getOwnPropertyDescriptor(obj, nombre);
    if (!d || !d.get) return;
    const nuevo = Object.getOwnPropertyDescriptor({ get [nombre]() { return valor(); } }, nombre).get;
    nativos.set(nuevo, d.get);
    Object.defineProperty(obj, nombre, { ...d, get: nuevo });
  }

  // ---------- Cálculo de la hora en la zona elegida ----------
  const OD = Date, ODP = Date.prototype;
  const orig = {};
  for (const k of Object.getOwnPropertyNames(ODP)) if (typeof ODP[k] === "function") orig[k] = ODP[k];
  const ahoraT = d => orig.getTime.call(d);
  const ODTF = Intl.DateTimeFormat;
  const partes = new ODTF("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const memo = new Map();
  function desfase(t) {                       // minutos que se suman a UTC para obtener la hora local
    if (!isFinite(t)) return NaN;
    const k = Math.floor(t / 900000);
    if (memo.has(k)) return memo.get(k);
    const p = {};
    for (const x of partes.formatToParts(new OD(t))) p[x.type] = x.value;
    const pared = OD.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    const off = Math.round((pared - Math.floor(t / 1000) * 1000) / 60000);
    if (memo.size > 5000) memo.clear();
    memo.set(k, off);
    return off;
  }
  const local = t => new OD(t + desfase(t) * 60000);       // fecha cuyo "UTC" es la hora local simulada
  function desdeLocal(pared) {                             // hora de pared -> tiempo real
    let t = pared - desfase(pared) * 60000;
    t = pared - desfase(t) * 60000;
    return t;
  }

  // Lectores (getHours, getDate…)
  const lectores = { getFullYear: "getUTCFullYear", getMonth: "getUTCMonth", getDate: "getUTCDate", getDay: "getUTCDay",
                     getHours: "getUTCHours", getMinutes: "getUTCMinutes", getSeconds: "getUTCSeconds" };
  for (const [k, u] of Object.entries(lectores)) {
    parchear(ODP, k, function () { const t = ahoraT(this); return isNaN(t) ? NaN : orig[u].call(local(t)); });
  }
  parchear(ODP, "getYear", function () { const t = ahoraT(this); return isNaN(t) ? NaN : orig.getUTCFullYear.call(local(t)) - 1900; });
  parchear(ODP, "getTimezoneOffset", function () { const t = ahoraT(this); return isNaN(t) ? NaN : -desfase(t); });

  // Modificadores (setHours, setDate…)
  const escritores = { setFullYear: "setUTCFullYear", setMonth: "setUTCMonth", setDate: "setUTCDate", setHours: "setUTCHours",
                       setMinutes: "setUTCMinutes", setSeconds: "setUTCSeconds", setMilliseconds: "setUTCMilliseconds" };
  for (const [k, u] of Object.entries(escritores)) {
    parchear(ODP, k, function (_o, a) {
      let t = ahoraT(this);
      if (isNaN(t)) { if (k !== "setFullYear") return NaN; t = 0; }
      const d = local(t);
      orig[u].apply(d, a);
      return orig.setTime.call(this, desdeLocal(ahoraT(d)));
    });
  }

  // Textos de fecha
  const DIAS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MESES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dos = n => String(n).padStart(2, "0");
  let nombreZona;
  try { nombreZona = new ODTF(LANG, { timeZone: TZ, timeZoneName: "long" }); } catch (e) { nombreZona = new ODTF("en-US", { timeZone: TZ, timeZoneName: "long" }); }
  function textoFecha(t) {
    const d = local(t), y = orig.getUTCFullYear.call(d);
    const anio = y < 0 ? "-" + String(-y).padStart(6, "0") : String(y).padStart(4, "0");
    return `${DIAS[orig.getUTCDay.call(d)]} ${MESES[orig.getUTCMonth.call(d)]} ${dos(orig.getUTCDate.call(d))} ${anio}`;
  }
  function textoHora(t) {
    const d = local(t), off = desfase(t), s = off >= 0 ? "+" : "-", a = Math.abs(off);
    const z = (nombreZona.formatToParts(new OD(t)).find(x => x.type === "timeZoneName") || {}).value || TZ;
    return `${dos(orig.getUTCHours.call(d))}:${dos(orig.getUTCMinutes.call(d))}:${dos(orig.getUTCSeconds.call(d))} GMT${s}${dos(Math.floor(a / 60))}${dos(a % 60)} (${z})`;
  }
  parchear(ODP, "toString", function () { const t = ahoraT(this); return isNaN(t) ? "Invalid Date" : textoFecha(t) + " " + textoHora(t); });
  parchear(ODP, "toDateString", function () { const t = ahoraT(this); return isNaN(t) ? "Invalid Date" : textoFecha(t); });
  parchear(ODP, "toTimeString", function () { const t = ahoraT(this); return isNaN(t) ? "Invalid Date" : textoHora(t); });
  for (const k of ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]) {
    parchear(ODP, k, function (o, a) { return o.call(this, a[0] === undefined ? LANG : a[0], Object.assign({ timeZone: TZ }, a[1])); });
  }

  // ---------- Constructor de fechas ----------
  function parsear(s) {
    const t = OD.parse(s);
    if (isNaN(t)) return NaN;
    const x = String(s).trim();
    const conZona = /(Z|[+-]\d{2}:?\d{2}|GMT|UTC)(\s*\(.*\))?$/i.test(x);
    const soloFechaISO = /^[+-]?\d{4,6}-\d{2}-\d{2}$/.test(x) || /^\d{4}(-\d{2})?$/.test(x);
    if (conZona || soloFechaISO) return t;
    const pared = t - orig.getTimezoneOffset.call(new OD(t)) * 60000;   // hora escrita, según el reloj real
    return desdeLocal(pared);
  }
  // Constructor: se usa una función normal para que funcione "new Date()"
  function DateFalso(...a) {
    if (!new.target) return ODP.toString.call(new OD());
    let r;
    if (a.length === 0) r = new OD();
    else if (a.length === 1) r = typeof a[0] === "string" ? new OD(parsear(a[0])) : new OD(a[0]);
    else { const n = a.map(Number); r = new OD(n.some(v => isNaN(v)) ? NaN : desdeLocal(OD.UTC(...n))); }
    if (new.target !== DateFalso) Object.setPrototypeOf(r, new.target.prototype);
    return r;
  }
  Object.defineProperty(DateFalso, "name", { value: "Date" });
  Object.defineProperty(DateFalso, "length", { value: 7 });
  Object.defineProperty(DateFalso, "prototype", { value: ODP, writable: false, enumerable: false, configurable: false });
  DateFalso.now = OD.now;
  DateFalso.UTC = OD.UTC;
  const parse = { parse(s) { return parsear(String(s)); } }.parse;
  nativos.set(parse, OD.parse);
  DateFalso.parse = parse;
  for (const k of ["now", "UTC", "parse"]) {
    const d = Object.getOwnPropertyDescriptor(OD, k);
    Object.defineProperty(DateFalso, k, { ...d, value: DateFalso[k] });
  }
  Object.defineProperty(ODP, "constructor", { value: DateFalso, writable: true, configurable: true, enumerable: false });
  nativos.set(DateFalso, OD);
  Object.defineProperty(self, "Date", { value: DateFalso, writable: true, configurable: true, enumerable: false });

  // ---------- Intl: zona e idioma por defecto ----------
  function envolverIntl(nombre, conZona) {
    const O = Intl[nombre];
    if (!O) return;
    const G = function (loc, opt) {
      const l = loc === undefined ? LANG : loc;
      const o = conZona ? Object.assign({ timeZone: TZ }, opt) : opt;
      return new.target ? Reflect.construct(O, [l, o], new.target === G ? O : new.target) : O(l, o);
    };
    Object.defineProperty(G, "name", { value: nombre });
    Object.defineProperty(G, "length", { value: 0 });
    Object.defineProperty(G, "prototype", { value: O.prototype, writable: false });
    G.supportedLocalesOf = O.supportedLocalesOf;
    Object.defineProperty(O.prototype, "constructor", { value: G, writable: true, configurable: true, enumerable: false });
    nativos.set(G, O);
    Object.defineProperty(Intl, nombre, { value: G, writable: true, configurable: true, enumerable: false });
  }
  envolverIntl("DateTimeFormat", true);
  envolverIntl("NumberFormat", false);

  // Temporal (si el navegador lo tiene)
  try { if (self.Temporal && self.Temporal.Now && self.Temporal.Now.timeZoneId) parchear(self.Temporal.Now, "timeZoneId", () => TZ); } catch (e) {}

  // ---------- Idioma del navegador ----------
  if (LANG && self.Navigator) {
    const lista = Object.freeze([LANG, LANG.split("-")[0]].filter((v, i, a) => a.indexOf(v) === i));
    parchearGetter(Navigator.prototype, "language", () => LANG);
    parchearGetter(Navigator.prototype, "languages", () => lista);
  }
}

 // w es la ventana que se protege: la propia o la de un marco vacío que crea la página.
 const proteger = (w) => {
  const { document, Navigator, Document, HTMLIFrameElement } = w;
  const azar = (i) => { let x = (semilla ^ Math.imul(i + 1, 0x9E3779B1)) >>> 0; x ^= x >>> 16; x = Math.imul(x, 0x45D9F3B) >>> 0; x ^= x >>> 15; return x >>> 0; };
  // Proxy conserva nombre, longitud y toString nativo de la función original.
  const envolver = (obj, nombre, fn) => {
    const d = obj && Object.getOwnPropertyDescriptor(obj, nombre);
    if (d && typeof d.value === 'function') Object.defineProperty(obj, nombre, { ...d, value: new Proxy(d.value, { apply: fn }) });
  };
  const valor = (obj, nombre, v) => {
    const d = obj && Object.getOwnPropertyDescriptor(obj, nombre);
    if (d && d.get) Object.defineProperty(obj, nombre, { ...d, get: new Proxy(d.get, { apply: (f, yo, a) => { Reflect.apply(f, yo, a); return v; } }) });
  };
  const ruido = (px) => {
    // Cambia en 1 el valor de algunos canales de color que no sean transparentes.
    for (let i = 0; i + 3 < px.length; i += 4) if (px[i + 3] && azar(i) % 23 === 0) px[i + azar(i + 1) % 3] ^= 1;
  };

  const C2D = w.CanvasRenderingContext2D, HC = w.HTMLCanvasElement;
  if (C2D && HC) {
    const leer = C2D.prototype.getImageData, poner = C2D.prototype.putImageData, pintar = C2D.prototype.drawImage, ctx = HC.prototype.getContext;
    const doc = document, crear = Document.prototype.createElement;
    const copia = (c) => {
      if (!c.width || !c.height || c.width * c.height > 16e6) return c;
      try {
        const n = Reflect.apply(crear, doc, ['canvas']); n.width = c.width; n.height = c.height;
        const g = Reflect.apply(ctx, n, ['2d']); Reflect.apply(pintar, g, [c, 0, 0]);
        const im = Reflect.apply(leer, g, [0, 0, n.width, n.height]); ruido(im.data); Reflect.apply(poner, g, [im, 0, 0]);
        return n;
      } catch { return c; } // lienzo con contenido de otro sitio: que falle como siempre
    };
    envolver(C2D.prototype, 'getImageData', (f, yo, a) => { const im = Reflect.apply(f, yo, a); ruido(im.data); return im; });
    envolver(HC.prototype, 'toDataURL', (f, yo, a) => Reflect.apply(f, yo instanceof HC ? copia(yo) : yo, a));
    envolver(HC.prototype, 'toBlob', (f, yo, a) => Reflect.apply(f, yo instanceof HC ? copia(yo) : yo, a));
  }
  for (const G of [w.WebGLRenderingContext, w.WebGL2RenderingContext]) {
    if (!G) continue;
    envolver(G.prototype, 'getParameter', (f, yo, a) => {
      const r = Reflect.apply(f, yo, a);
      if (r === null) return r;
      const GLV = disp && disp.webgl && disp.webgl.vendor, GLR = disp && disp.webgl && disp.webgl.renderer;
      return a[0] === 37445 ? (GLV || 'WebKit') : a[0] === 37446 ? (GLR || 'WebKit WebGL') : r;
    });
    envolver(G.prototype, 'readPixels', (f, yo, a) => { const r = Reflect.apply(f, yo, a); if (a[6] instanceof Uint8Array) ruido(a[6]); return r; });
  }
  if (w.AudioBuffer) {
    const hechos = new WeakMap();
    envolver(w.AudioBuffer.prototype, 'getChannelData', (f, yo, a) => {
      const d = Reflect.apply(f, yo, a), canal = a[0] | 0;
      let s = hechos.get(yo); if (!s) hechos.set(yo, s = new Set());
      if (!s.has(canal)) { s.add(canal); for (let i = 0; i < d.length; i += 97) if (d[i]) d[i] += (azar(i) % 200 - 100) * 1e-9 * 10; }
      return d;
    });
    if (w.AnalyserNode) envolver(w.AnalyserNode.prototype, 'getFloatFrequencyData', (f, yo, a) => {
      const r = Reflect.apply(f, yo, a), d = a[0]; for (let i = 0; d && i < d.length; i += 7) d[i] += (azar(i) % 200 - 100) * 1e-4; return r;
    });
  }
  valor(Navigator.prototype, 'hardwareConcurrency', disp ? disp.nucleos : 8);
  valor(Navigator.prototype, 'deviceMemory', disp ? disp.memoria : 8);
  valor(Navigator.prototype, 'doNotTrack', '1');
  // ---------- Emulador de sistema: presenta otro dispositivo de forma coherente ----------
  if (disp) {
    valor(Navigator.prototype, 'platform', disp.plataforma);
    valor(Navigator.prototype, 'userAgent', disp.ua);
    valor(Navigator.prototype, 'appVersion', disp.ua.replace(/^Mozilla\//, ''));
    valor(Navigator.prototype, 'vendor', disp.vendor);
    valor(Navigator.prototype, 'maxTouchPoints', disp.tactil);
    const du = Object.getOwnPropertyDescriptor(Navigator.prototype, 'userAgentData');
    if (du && du.get) {
      if (!disp.uaData) { try { delete Navigator.prototype.userAgentData; } catch (e) {} valor(Navigator.prototype, 'userAgentData', undefined); }
      else {
        const u = disp.uaData, baja = { brands: u.brands.map((b) => ({ ...b })), mobile: u.mobile, platform: u.platform };
        const uad = Object.create(w.NavigatorUAData ? w.NavigatorUAData.prototype : Object.prototype);
        Object.assign(uad, baja);
        uad.toJSON = () => ({ ...baja });
        uad.getHighEntropyValues = (hints) => {
          const todo = { ...baja, architecture: u.architecture, bitness: u.bitness, model: u.model, platformVersion: u.platformVersion, uaFullVersion: u.uaFullVersion, fullVersionList: u.fullVersionList.map((b) => ({ ...b })), wow64: false };
          const r = { ...baja }; for (const k of (hints || [])) if (k in todo) r[k] = todo[k];
          return Promise.resolve(r);
        };
        valor(Navigator.prototype, 'userAgentData', uad);
      }
    }
    const S = w.Screen && w.Screen.prototype, pa = disp.pantalla;
    if (S && pa) { valor(S, 'width', pa.w); valor(S, 'height', pa.h); valor(S, 'availWidth', pa.dispoW); valor(S, 'availHeight', pa.dispoH); valor(S, 'colorDepth', pa.prof); valor(S, 'pixelDepth', pa.prof); }
    try { const dd = Object.getOwnPropertyDescriptor(w, 'devicePixelRatio') || Object.getOwnPropertyDescriptor(Object.getPrototypeOf(w), 'devicePixelRatio'); if (dd && dd.get && pa) Object.defineProperty(w, 'devicePixelRatio', { ...dd, get: new Proxy(dd.get, { apply: () => pa.dpr }) }); } catch (e) {}
  }
  if (!('globalPrivacyControl' in Navigator.prototype)) Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true, configurable: true, enumerable: true });
  if (w.OffscreenCanvasRenderingContext2D) envolver(w.OffscreenCanvasRenderingContext2D.prototype, 'getImageData', (f, yo, a) => { const im = Reflect.apply(f, yo, a); ruido(im.data); return im; });
  if (w.AudioBuffer) envolver(w.AudioBuffer.prototype, 'copyFromChannel', (f, yo, a) => { const r = Reflect.apply(f, yo, a), d = a[0]; for (let i = 0; i < d.length; i += 97) if (d[i]) d[i] += (azar(i) % 200 - 100) * 1e-8; return r; });
  if (zona) hora(w, zona, idioma);
  delete Navigator.prototype.getBattery;
  // Un marco vacío daría acceso a las funciones sin proteger: se cubre al pedirlo.
  for (const nombre of ['contentWindow', 'contentDocument']) {
    const d = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, nombre);
    Object.defineProperty(HTMLIFrameElement.prototype, nombre, { ...d, get: new Proxy(d.get, { apply: (f, yo, a) => {
      const r = Reflect.apply(f, yo, a);
      try {
        const v = nombre === 'contentWindow' ? r : r && r.defaultView;
        if (v && v.location.href === 'about:blank' && !hechas.has(v.document)) { hechas.add(v.document); proteger(v); }
      } catch {} // marco de otro sitio: ya lleva su propia protección
      return r;
    } }) });
  }
 };
 const hechas = new WeakSet();
 proteger(window);
}

// Contraseñas: avisa al navegador cuando se envía un formulario de acceso y
// rellena solo cuando el usuario lo pide. Corre aislado de los scripts de la página.
function contrasenas() {
  const visible = (i) => i.offsetParent !== null && !i.disabled && !i.readOnly;
  const buscar = (raiz) => {
    const c = [...raiz.querySelectorAll('input[type=password]')].filter(visible); if (!c.length) return null;
    const clave = c.find((i) => i.value) || c[0], todos = [...(clave.form || document).querySelectorAll('input')];
    const usuario = todos.slice(0, todos.indexOf(clave)).reverse().find((i) => /^(text|email|tel|)$/.test(i.getAttribute('type') || '') && visible(i));
    return { clave, usuario };
  };
  let ultimo = '';
  const avisar = (e) => {
    if (!e.isTrusted) return;
    const f = buscar(e.target.form || (e.target.tagName === 'FORM' ? e.target : document)); if (!f || !f.clave.value) return;
    const d = { usuario: f.usuario ? f.usuario.value : '', clave: f.clave.value }, k = JSON.stringify(d);
    if (k !== ultimo) { ultimo = k; ipcRenderer.send('clave-escrita', d); }
  };
  addEventListener('submit', avisar, true);
  addEventListener('click', (e) => { const b = e.target.closest?.('button, input[type=submit], [role=button]'); if (b && b.type !== 'reset') avisar(e); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.type === 'password') avisar(e); }, true);
  ipcRenderer.on('rellenar', (_e, d) => {
    if (d.origen !== location.origin) return;
    const f = buscar(document), poner = (i, v) => { i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); for (const t of ['input', 'change']) i.dispatchEvent(new Event(t, { bubbles: true })); };
    if (f) { if (f.usuario && d.usuario) poner(f.usuario, d.usuario); poner(f.clave, d.clave); return; }
    const u = [...document.querySelectorAll('input[type=email],input[autocomplete~=username],input[type=text]')].find(visible); if (u) poner(u, d.usuario);
  });
}

if (location.protocol === 'fenix:' && window === window.top) {
  contextBridge.exposeInMainWorld('fenix', {
    pedir: (accion, datos) => ipcRenderer.invoke('pagina', accion, datos),
    alCambiar: (fn) => ipcRenderer.on('pagina-cambio', (_e, que) => fn(que)),
  });
} else if (window === window.top || location.href !== 'about:blank') {
  if (window === window.top && /^https?:$/.test(location.protocol)) contrasenas();
  const s = ipcRenderer.sendSync('huella', window === window.top ? location.hostname : null);
  if (s !== null) contextBridge.executeInMainWorld({ func: huella, args: [s.semilla, s.zona, s.idioma, s.disp] });
}
