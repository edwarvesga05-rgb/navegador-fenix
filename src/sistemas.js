// Emulador de sistema (Antideteck Fénix, solo PC): hace que el navegador se presente
// ante las webs como otro sistema/dispositivo, de forma COHERENTE (user-agent, client
// hints, navigator, pantalla, táctil, WebGL). No es un sistema real; es un disfraz de
// huella. Todos usan el mismo motor Chrome que trae Fénix, para que las marcas cuadren.
const MARCA = '156';            // versión mayor de Chrome del motor (debe ir acorde al real)
const COMPLETA = MARCA + '.0.0.0';

// Marcas (Sec-CH-UA) de un Chrome normal, en un orden fijo y plausible.
const marcas = [{ brand: 'Not;A=Brand', version: '24' }, { brand: 'Chromium', version: MARCA }, { brand: 'Google Chrome', version: MARCA }];
const marcasTxt = marcas.map((m) => `"${m.brand}";v="${m.version}"`).join(', ');
const listaCompleta = marcas.map((m) => ({ brand: m.brand, version: m.brand === 'Not;A=Brand' ? '24.0.0.0' : COMPLETA }));

// Cabeceras de client hints a partir de los datos (null = borrar esa cabecera).
function cabeceras(d) {
  if (!d.uaData) return { 'sec-ch-ua': null, 'sec-ch-ua-mobile': null, 'sec-ch-ua-platform': null, 'sec-ch-ua-platform-version': null, 'sec-ch-ua-arch': null, 'sec-ch-ua-bitness': null, 'sec-ch-ua-model': null, 'sec-ch-ua-full-version-list': null, 'sec-ch-ua-wow64': null, 'sec-ch-ua-full-version': null };
  const u = d.uaData;
  return {
    'sec-ch-ua': marcasTxt, 'sec-ch-ua-mobile': u.mobile ? '?1' : '?0', 'sec-ch-ua-platform': `"${u.platform}"`,
    'sec-ch-ua-platform-version': `"${u.platformVersion}"`, 'sec-ch-ua-arch': `"${u.architecture}"`, 'sec-ch-ua-bitness': `"${u.bitness}"`,
    'sec-ch-ua-model': `"${u.model}"`, 'sec-ch-ua-full-version-list': listaCompleta.map((m) => `"${m.brand}";v="${m.version}"`).join(', '), 'sec-ch-ua-wow64': '?0',
  };
}

const uaData = (platform, platformVersion, architecture, bitness, model, mobile) => ({ platform, platformVersion, architecture, bitness, model, mobile, brands: marcas, fullVersionList: listaCompleta, uaFullVersion: COMPLETA });

const SISTEMAS = [
  {
    id: 'windows', nombre: 'Windows 11', vendor: 'Google Inc.', tactil: 0, nucleos: 12, memoria: 8,
    ua: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${COMPLETA} Safari/537.36`,
    plataforma: 'Win32', pantalla: { w: 1920, h: 1080, dispoW: 1920, dispoH: 1032, dpr: 1, prof: 24 },
    webgl: { vendor: 'Google Inc. (NVIDIA)', renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)' },
    uaData: uaData('Windows', '15.0.0', 'x86', '64', '', false),
  },
  {
    id: 'mac', nombre: 'Mac (Apple Silicon)', vendor: 'Google Inc.', tactil: 0, nucleos: 10, memoria: 8,
    ua: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${COMPLETA} Safari/537.36`,
    plataforma: 'MacIntel', pantalla: { w: 1512, h: 982, dispoW: 1512, dispoH: 944, dpr: 2, prof: 30 },
    webgl: { vendor: 'Google Inc. (Apple)', renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)' },
    uaData: uaData('macOS', '14.6.1', 'arm', '64', '', false),
  },
  {
    id: 'linux', nombre: 'Linux', vendor: 'Google Inc.', tactil: 0, nucleos: 8, memoria: 8,
    ua: `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${COMPLETA} Safari/537.36`,
    plataforma: 'Linux x86_64', pantalla: { w: 1920, h: 1080, dispoW: 1920, dispoH: 1053, dpr: 1, prof: 24 },
    webgl: { vendor: 'Google Inc. (Intel)', renderer: 'ANGLE (Intel, Mesa Intel(R) UHD Graphics 620 (KBL GT2), OpenGL 4.6)' },
    uaData: uaData('Linux', '', '', '', '', false),
  },
  {
    id: 'android', nombre: 'Android (Pixel 8)', vendor: 'Google Inc.', tactil: 5, nucleos: 8, memoria: 8, movil: true,
    ua: `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${COMPLETA} Mobile Safari/537.36`,
    plataforma: 'Linux armv81', pantalla: { w: 412, h: 915, dispoW: 412, dispoH: 915, dpr: 2.625, prof: 24 },
    webgl: { vendor: 'Google Inc. (Qualcomm)', renderer: 'ANGLE (Qualcomm, Adreno (TM) 735, OpenGL ES 3.2)' },
    uaData: uaData('Android', '14.0.0', '', '', 'Pixel 8', true),
  },
  {
    id: 'ios', nombre: 'iPhone (iOS)', vendor: 'Apple Computer, Inc.', tactil: 5, nucleos: 4, memoria: 4, movil: true,
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
    plataforma: 'iPhone', pantalla: { w: 393, h: 852, dispoW: 393, dispoH: 852, dpr: 3, prof: 24 },
    webgl: { vendor: 'Apple Inc.', renderer: 'Apple GPU' },
    uaData: null, // Safari de iOS no tiene client hints: la ausencia es parte de la coherencia.
  },
  {
    id: 'harmony', nombre: 'HarmonyOS (Huawei)', vendor: 'Google Inc.', tactil: 5, nucleos: 8, memoria: 8, movil: true, aprox: true,
    ua: `Mozilla/5.0 (Linux; Android 12; ALN-AL00; HarmonyOS 4.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${COMPLETA} Mobile Safari/537.36`,
    plataforma: 'Linux armv81', pantalla: { w: 428, h: 920, dispoW: 428, dispoH: 920, dpr: 3, prof: 24 },
    webgl: { vendor: 'Google Inc. (Qualcomm)', renderer: 'ANGLE (Qualcomm, Adreno (TM) 660, OpenGL ES 3.2)' },
    uaData: uaData('Android', '12.0.0', '', '', 'ALN-AL00', true),
  },
];
for (const s of SISTEMAS) s.ch = cabeceras(s);

const buscar = (id) => SISTEMAS.find((s) => s.id === id) || null;
const lista = () => SISTEMAS.map(({ id, nombre, movil, aprox }) => ({ id, nombre, movil: !!movil, aprox: !!aprox }));
// Lo que va a la página dentro de la huella (sin las cabeceras HTTP).
const paraPagina = (s) => s && { plataforma: s.plataforma, ua: s.ua, vendor: s.vendor, tactil: s.tactil, nucleos: s.nucleos, memoria: s.memoria, pantalla: s.pantalla, webgl: s.webgl, uaData: s.uaData, movil: !!s.movil };
module.exports = { SISTEMAS, buscar, lista, paraPagina };
