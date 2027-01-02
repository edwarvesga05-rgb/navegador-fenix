const m = document.getElementById('m'), pag = location.hostname;
document.body.className = pag;
// el(etiqueta, atributos, hijos…): crea nodos sin interpretar HTML de terceros.
function el(t, a = {}, ...h) {
  const n = document.createElement(t);
  for (const [k, v] of Object.entries(a)) k.startsWith('on') ? n.addEventListener(k.slice(2), v) : k in n && k !== 'list' ? (n[k] = v) : n.setAttribute(k, v);
  n.append(...h.flat(9).filter((x) => x != null && x !== false)); return n;
}
async function pedir(a, d) { const r = await fenix.pedir(a, d); if (r.error) throw new Error(r.error); return r.ok; }
const pintar = (...n) => m.replaceChildren(...n.flat(9).filter(Boolean));
const titulo = (t, s) => { document.title = t; return [el('h1', {}, t), s && el('p', { className: 'suave' }, s)]; };
const interruptor = (clave, d, nombre, ayuda, luego) => { const c = el('input', { type: 'checkbox', id: clave, checked: d.ajustes[clave], onchange: async () => { await pedir('ajuste', { clave, valor: c.checked }); luego?.(); } }); return el('div', { className: 'fila' }, el('div', { className: 'c' }, el('label', { htmlFor: clave }, nombre), el('small', {}, ayuda)), c); };
// Botón que pide una segunda pulsación antes de borrar.
const confirmar = (txt, seguro, hecho, fn) => { let listo = false, r; const b = el('button', { onclick: async () => { if (!listo) { listo = true; b.textContent = seguro; r = setTimeout(() => { listo = false; b.textContent = txt; }, 4000); return; } clearTimeout(r); listo = false; b.disabled = true; await fn(); b.textContent = hecho; setTimeout(() => { b.disabled = false; b.textContent = txt; }, 2500); } }, txt); return b; };

// Países disponibles (de tu FENIX VPN). Los nombres en español los da el propio navegador.
const ZONAS = [['Latinoamérica', 'ar bo br cl co cr cu do ec sv gt ht hn mx ni pa py pe pr uy ve'], ['Caribe y resto de América', 'ai ag aw bs bb bz bm bq vg ky cw dm gd gp gy jm mq ms kn lc mf bl vc sx sr tt tc vi fk gf pm gl'], ['Norteamérica', 'ca us'],
  ['Europa', 'al ad at by be ba bg hr cy cz dk ee fo fi fr de gi gr gg hu is ie im it je xk lv li lt lu mt md mc me nl mk no pl pt ro ru sm rs sk si es sj se ch ua gb va ax'], ['Medio Oriente', 'sa bh qa ae iq ir il jo kw lb om ps sy tr ye'],
  ['Asia', 'af am az bd bt bn kh cn kp kr ge hk in id jp kz kg la mo my mv mn mm np pk ph sg lk tw tj th tl tm uz vn'], ['África', 'dz ao bj bw bf bi cv cm cf td km cg cd ci dj eg gq er sz et ga gm gh gn gw ke ls lr ly mg mw ml mr mu yt ma mz na ne ng re rw sh st sn sc sl so za ss sd tz tg tn ug eh zm zw'], ['Oceanía', 'as au ck fj pf gu ki mh fm nr nc nz nu nf mp pw pg pn ws sb tk to tv vu wf']];
const nombres = new Intl.DisplayNames(['es'], { type: 'region' }), pais = (c) => { try { return c ? nombres.of(c.toUpperCase()) : 'cualquier país'; } catch { return c; } };
const sinTildes = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function menuPaises(elegido, alElegir) {
  const s = el('select', { 'aria-label': 'País de salida', onchange: () => { if (s.value && s.value !== '-') alElegir(s.value); } }), q = el('input', { placeholder: 'Buscar país', 'aria-label': 'Buscar país' });
  const llenar = (aplicar) => {
    const f = sinTildes(q.value.trim()).replace(/^\./, ''), exacto = !!f && ZONAS.some(([, l]) => l.split(' ').includes(f)), grupos = ZONAS.map(([g, l]) => [g, l.split(' ').map((c) => [c, pais(c)]).filter(([c, n]) => !f || (exacto ? c === f : c.startsWith(f) || sinTildes(n).includes(f))).sort((a, b) => a[1].localeCompare(b[1], 'es'))]).filter((g) => g[1].length);
    s.replaceChildren(...(f ? [el('option', { value: '-', disabled: true }, grupos.length ? 'Elige un resultado' : 'Sin resultados')] : [el('option', { value: '' }, 'Cualquier país')]), ...grupos.map(([g, l]) => el('optgroup', { label: g }, l.map(([c, n]) => el('option', { value: c }, `${n} .${c}`)))));
    if (!f) { s.value = elegido; return; }
    const todos = grupos.flatMap((g) => g[1]);
    if (todos.length === 1) { s.value = todos[0][0]; if (aplicar && todos[0][0] !== elegido) alElegir(todos[0][0]); }
    else s.value = '-';
  };
  q.addEventListener('input', () => llenar(true));
  const f = el('form', { className: 'pais', onsubmit: (e) => { e.preventDefault(); if (s.value && s.value !== '-' && s.value !== elegido) alElegir(s.value); } }, q, s); llenar(false); return f;
}
let editando = null;

function actualizacion(d) {
  const a = d.actualizacion, [t, x] = { 'sin-canal': ['Sin canal de actualizaciones', d.mac ? 'En Mac, las versiones nuevas se instalan a mano.' : 'Esta copia no se actualiza sola. Instala la versión publicada en tu repositorio de GitHub.'], 'al-dia': ['Navegador Fénix está al día', a.revisado ? 'Última revisión: ' + new Date(a.revisado).toLocaleString('es') : 'Se revisa al abrir y cada 4 horas.'], buscando: ['Buscando actualizaciones…', ''], descargando: [`Descargando la versión ${a.version}`, `${a.porcentaje} %`], lista: [`La versión ${a.version} está lista`, 'Se instala al cerrar el navegador.'], error: ['No se pudo actualizar', a.mensaje] }[a.fase];
  return el('div', { className: 'fila' }, el('div', { className: 'c' }, t, el('small', {}, x)), a.fase === 'lista' ? el('button', { className: 'pri', onclick: () => pedir('instalarActualizacion') }, 'Reiniciar y actualizar') : ['al-dia', 'error'].includes(a.fase) ? el('button', { onclick: () => pedir('buscarActualizacion') }, 'Buscar ahora') : null);
}
const P = {
  async inicio() {
    const d = await pedir('datos'), q = el('input', { placeholder: 'Busca en la web', 'aria-label': 'Busca en la web', autocomplete: 'off' });
    document.title = 'Nueva pestaña';
    const ave = el('img', { className: 'ave', src: '/logo.webp', alt: '' }), marco = el('div', { className: 'marco' }, ave);
    pintar(marco, el('h1', {}, 'Navegador Fénix'), el('p', { className: 'lema' }, 'Soluciones Fenix · Con Antideteck, VPN e IA'),
      el('form', { onsubmit: (e) => { e.preventDefault(); if (q.value.trim()) pedir('buscar', q.value); } }, q, el('button', { className: 'pri' }, 'Buscar')),
      d.favoritos.length ? el('div', { className: 'sitios' }, d.favoritos.slice(0, 10).map((f) => el('a', { href: f.url, title: f.url }, f.titulo))) : null,
      el('p', { className: 'pie' }, { conectada: `VPN conectada${d.vpn.pais ? ' en ' + ((d.vpn.ciudad || d.vpn.region) ? (d.vpn.ciudad || d.vpn.region) + ', ' : '') + pais(d.vpn.pais) : ''}`, conectando: 'VPN conectando…', error: 'VPN caída: navegación bloqueada' }[d.vpn.fase] || 'VPN apagada', ' · ', d.ajustes.antidetect ? 'Antideteck activado' : 'Antideteck desactivado', ' · ', `${d.bloqueados} rastreadores bloqueados en esta sesión`));
    if (d.ajustes.animar) fuego.encender(ave, marco);
  },
  async favoritos() {
    const { favoritos: f } = await pedir('datos');
    pintar(titulo('Favoritos', f.length ? '' : 'Aún no hay favoritos. Guarda una página con la estrella de la barra o con ' + (/Mac/.test(navigator.userAgent) ? 'Cmd' : 'Ctrl') + '+D.'),
      f.map((x) => el('div', { className: 'fila' }, el('div', { className: 'c una' }, el('a', { href: x.url }, x.titulo), el('small', {}, x.url)), el('button', { className: 'txt', onclick: async () => { await pedir('borrarFavorito', x.url); P.favoritos(); } }, 'Quitar'))));
  },
  async historial() {
    const lista = el('div'), q = el('input', { placeholder: 'Buscar en el historial', 'aria-label': 'Buscar en el historial', oninput: () => cargar() });
    const cargar = async () => {
      const t = q.value, h = await pedir('historial', t); if (t !== q.value) return; let dia = '';
      lista.replaceChildren(...(h.length ? h.flatMap((x) => {
        const f = new Date(x.fecha), d = f.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' }), r = d !== dia ? [el('h2', {}, dia = d)] : [];
        return [...r, el('div', { className: 'fila' }, el('small', {}, f.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })), el('div', { className: 'c una' }, el('a', { href: x.url }, x.titulo), el('small', {}, x.url)), el('button', { className: 'txt', onclick: async () => { await pedir('borrarHistorial', { url: x.url, fecha: x.fecha }); cargar(); } }, 'Quitar'))];
      }) : [el('p', { className: 'suave' }, t ? 'No hay páginas que coincidan.' : 'Las páginas que visites aparecerán aquí. Las pestañas privadas no se guardan.')]));
    };
    pintar(titulo('Historial'), el('div', { className: 'acc' }, q, confirmar('Borrar todo', '¿Borrar todo el historial?', 'Borrado', async () => { await pedir('borrarHistorial'); cargar(); })), lista); cargar();
  },
  async descargas() {
    const l = await pedir('descargas'), mb = (b) => b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.ceil(b / 1e3) + ' kB', act = (id, que) => () => pedir('descarga', { id, que });
    pintar(titulo('Descargas', l.length ? '' : 'Lo que descargues en esta sesión aparecerá aquí.'), l.map((d) => el('div', { className: 'fila' }, el('div', { className: 'c una' }, el('span', {}, d.nombre),
      d.estado === 'progreso' && d.total ? el('progress', { max: d.total, value: d.recibido }) : null, el('small', {}, { progreso: `${mb(d.recibido)}${d.total ? ' de ' + mb(d.total) : ''}`, lista: `${mb(d.recibido)} · Lista`, cancelada: 'Cancelada', fallida: 'Falló la descarga' }[d.estado])),
      d.estado === 'progreso' ? el('button', { onclick: act(d.id, 'cancelar') }, 'Cancelar') : [d.estado === 'lista' && el('button', { onclick: act(d.id, 'carpeta') }, 'Ver en carpeta'), el('button', { className: 'txt', onclick: act(d.id, 'quitar') }, 'Quitar')])));
  },
  async complementos() {
    const d = await pedir('datos'), err = el('p', { className: 'mal', role: 'alert' });
    if (!d.complementosOn) { pintar(titulo('Complementos'), el('p', { className: 'suave' }, 'Los complementos solo están disponibles en la versión de Windows.')); return; }
    const enlace = el('input', { placeholder: 'Pega aquí el enlace de la Chrome Web Store', 'aria-label': 'Enlace del complemento', autocomplete: 'off' });
    const correr = (boton, fn) => async (e) => {
      e?.preventDefault?.(); err.textContent = ''; const t = boton.textContent; boton.textContent = 'Instalando…';
      for (const b of m.querySelectorAll('button, input')) b.disabled = true;
      try { if (await fn()) return P.complementos(); } catch (x) { err.textContent = x.message; }
      for (const b of m.querySelectorAll('button, input')) b.disabled = false; boton.textContent = t;
    };
    const bIns = el('button', { className: 'pri' }, 'Instalar'), bArch = el('button', { className: 'txt' }, 'Instalar desde un archivo .crx');
    bArch.addEventListener('click', correr(bArch, () => pedir('complementoArchivo')));
    pintar(titulo('Complementos', 'Instala extensiones de Chrome en Navegador Fénix. Esta base soporta solo una parte del sistema de extensiones de Chrome, así que algunas —sobre todo las de VPN— pueden instalarse pero no llegar a funcionar.'),
      el('form', { className: 'acc', onsubmit: correr(bIns, () => pedir('complementoInstalar', enlace.value)) }, enlace, bIns),
      el('p', { className: 'suave' }, 'Abre la extensión en chromewebstore.google.com, copia el enlace de su página y pégalo aquí. También puedes instalar un archivo .crx que ya tengas.'),
      el('p', {}, bArch), err,
      el('h2', {}, 'Instalados'),
      d.complementos.length ? d.complementos.map((c) => el('div', { className: 'fila' }, el('div', { className: 'c una' }, el('span', {}, c.nombre), el('small', {}, 'Versión ' + (c.version || '—'))), confirmar('Quitar', '¿Quitar este complemento?', 'Quitado', async () => { await pedir('complementoQuitar', c.id); P.complementos(); }))) : el('p', { className: 'suave' }, 'Todavía no has instalado ningún complemento.'));
  },
  async vpn() {
    const d = await pedir('datos'), v = d.vpn, g = d.servidores.find((x) => x.id === d.elegido), err = el('p', { className: 'mal', role: 'alert' });
    const intentar = (fn) => async (e) => { e?.preventDefault?.(); err.textContent = ''; try { await fn(); P.vpn(); } catch (x) { err.textContent = x.message; err.scrollIntoView({ block: 'nearest' }); } };
    const t = { apagada: ['VPN apagada', g ? `Lista para conectar con ${g.nombre}.` : 'Agrega tu cuenta o un servidor para empezar.'], conectando: ['Conectando…', v.mensaje || 'Comprobando que el tráfico salga por el servidor.'], conectada: [`Conectada${v.pais ? ' en ' + ((v.ciudad || v.region) ? (v.ciudad || v.region) + ', ' : '') + pais(v.pais) : ''}`, `Las páginas ven la IP ${v.ip}${v.antes && v.antes !== v.ip ? ', no la tuya (' + v.antes + ')' : ''}.`], error: ['Navegación bloqueada', v.mensaje + ' El kill switch impide que salga tu IP real.'] }[v.fase];
    const apagada = v.fase === 'apagada', ed = d.servidores.find((x) => x.id === editando), campo = (n, i) => el('label', {}, n, i);
    const formulario = (tipos, ini, boton) => {
      const tipo = tipos && el('select', {}, tipos.map(([a, b]) => el('option', { value: a }, b))), host = el('input', { required: true, value: ini.host || '' }), puerto = el('input', { inputMode: 'numeric', required: true, value: ini.puerto || '' }), usuario = el('input', { autocomplete: 'off', value: ini.usuario || '' }), clave = el('input', { type: 'password', autocomplete: 'off', placeholder: ini.tieneClave ? 'Guardada' : '' });
      if (tipo && ini.tipo) tipo.value = ini.tipo;
      return el('form', { className: 'campos', onsubmit: intentar(async () => { await pedir('vpnGuardar', { id: ini.id, pais: ini.pais, tipo: tipo ? tipo.value : 'pais', host: host.value, puerto: puerto.value, usuario: usuario.value, clave: clave.value }); editando = null; document.activeElement?.blur(); }) },
        tipo ? campo('Tipo', tipo) : el('span', { className: 'suave' }, 'Servidor HTTP'), campo('Servidor', host), campo('Puerto', puerto), el('span'), campo(tipo ? 'Usuario (opcional)' : 'Usuario', usuario), campo('Contraseña', clave), el('button', {}, boton));
    };
    const PROXY = [['socks5', 'SOCKS5'], ['http', 'HTTP'], ['https', 'HTTPS']];
    pintar(titulo('VPN Fénix', 'Lleva por tu servidor todo el tráfico de este navegador. Las demás aplicaciones del computador no pasan por aquí.'),
      (() => {
        const accion = (v.fase === 'conectada' || v.fase === 'conectando') ? 'vpnDesconectar' : (g ? 'vpnConectar' : null);
        return el('div', { className: 'vpnpanel ' + v.fase, role: 'status' },
          el('button', { className: 'medalla' + (v.fase === 'conectada' ? ' on' : '') + (v.fase === 'conectando' ? ' cargando' : ''), title: accion === 'vpnDesconectar' ? 'Desconectar' : accion ? 'Conectar' : 'Agrega un servidor abajo', disabled: !accion, onclick: accion ? intentar(() => pedir(accion)) : undefined },
            el('img', { className: 'logovpn', src: 'fenix.png', alt: '' })),
          el('b', { className: 'vpntitulo' }, t[0]),
          el('p', { className: 'vpnsub' }, t[1]),
          v.fase === 'conectada' && v.mensaje ? el('p', { className: 'vpnsub' }, v.mensaje) : null,
          apagada && v.mensaje ? el('p', { className: 'vpnsub mal' }, v.mensaje) : null);
      })(),
      err,
      g?.tipo === 'pais' ? [el('h2', {}, 'País de salida'), menuPaises(g.pais, (c) => intentar(() => pedir('vpnPais', c))())] : null,
      el('h2', {}, 'Servidores'),
      d.servidores.map((s) => el('div', { className: 'fila' }, el('div', { className: 'c' }, s.nombre, el('small', {}, s.tipo === 'wireguard' ? 'WireGuard, cifrado' : s.tipo === 'pais' ? `Cuenta por países: ${pais(s.pais)}` : `Proxy ${s.tipo.toUpperCase()}`)),
        s.id === d.elegido && !apagada ? null : el('button', { onclick: intentar(() => pedir('vpnConectar', s.id)) }, 'Conectar'), s.tipo === 'wireguard' ? null : el('button', { className: 'txt', onclick: () => { editando = editando === s.id ? null : s.id; P.vpn(); } }, 'Editar'), el('button', { className: 'txt', onclick: intentar(() => pedir('vpnOlvidar', s.id)) }, 'Quitar'))),
      ed ? [el('h2', {}, 'Editar ' + ed.nombre), formulario(ed.tipo === 'pais' ? null : PROXY, ed, 'Guardar cambios')] : null,
      d.cifrable ? null : el('p', { className: 'suave' }, 'Este equipo no tiene un llavero seguro, así que los servidores se olvidan al cerrar el navegador.'),
      el('details', { open: !d.servidores.length }, el('summary', {}, 'Agregar cuenta por países'), el('p', { className: 'suave' }, 'Para DataImpulse u otro proveedor que elija el país con __cr. en el usuario.'), formulario(null, { host: 'gw.dataimpulse.com', puerto: 823 }, 'Guardar cuenta')),
      el('details', {}, el('summary', {}, 'Agregar un proxy'), formulario(PROXY, {}, 'Guardar proxy')),
      el('details', {}, el('summary', {}, 'Agregar WireGuard'), el('p', { className: 'suave' }, 'Usa el archivo .conf de tu proveedor de VPN o de tu propio servidor. Es la opción que cifra todo el camino hasta el servidor; con un proxy, tu operador puede ver qué sitios visitas.'), el('button', { onclick: intentar(() => pedir('vpnArchivo')) }, 'Importar archivo')),
      el('h2', {}, 'Protección'), interruptor('killSwitch', d, 'Kill switch', 'Si la VPN se cae, bloquea la navegación en vez de mostrar tu IP real.', P.vpn), interruptor('vpnAlIniciar', d, 'Conectar al abrir el navegador', 'Nada sale a internet hasta que la VPN esté lista.'));
  },
  async antideteck() {
    const d = await pedir('datos'), on = d.ajustes.antidetect, p = d.pagina, v = d.vpn;
    pintar(titulo('Antideteck Fénix', 'Bloquea a las empresas que te siguen de una web a otra y altera los rasgos de tu equipo con los que podrían reconocerte.'),
      el('h2', {}, 'Quién te rastrea'), p ? (p.permitido ? el('p', { className: 'suave' }, `El bloqueo está apagado en ${p.sitio}.`) : p.empresas.length ? [el('p', { className: 'suave' }, `Bloqueados en ${p.sitio}:`), el('table', {}, el('tbody', {}, p.empresas.slice(0, 15).map(([n, c]) => el('tr', {}, el('td', {}, n), el('td', {}, c === 1 ? '1 bloqueado' : `${c} bloqueados`)))))] : el('p', { className: 'suave' }, `Nadie de la lista intentó rastrearte en ${p.sitio}.`)) : el('p', { className: 'suave' }, 'Abre una web y vuelve aquí para ver qué empresas intentaron rastrearte.'),
      p && d.ajustes.bloqueador ? el('div', { className: 'fila' }, el('div', { className: 'c' }, p.permitido ? 'Permitido en este sitio' : '¿Algo no funciona en esta página?', el('small', {}, p.permitido ? 'Aquí no se bloquea ningún rastreador ni anuncio.' : `Apaga el bloqueo solo en ${p.sitio}. La página se recarga.`)), el('button', { onclick: async () => { await pedir('permitirSitio', !p.permitido); P.antideteck(); } }, p.permitido ? 'Volver a bloquear' : 'Permitir en este sitio')) : null,
      el('h2', {}, 'Protección'), el('p', { className: 'suave' }, 'Los cambios se aplican al recargar cada página.'),
      interruptor('bloqueador', d, 'Bloquear rastreadores y anuncios', `Lista de ${d.dominios.toLocaleString('es-CO')} dominios.`, P.antideteck), interruptor('aprender', d, 'Aprender rastreadores nuevos', 'Bloquea los dominios que te identifican en 3 sitios distintos.', P.antideteck), interruptor('limpiar', d, 'Limpiar enlaces', 'Quita códigos de seguimiento como utm_source, fbclid o gclid.'), interruptor('cookiesTerceros', d, 'Bloquear cookies de terceros', 'Desactívalo si una web no te deja iniciar sesión con otra cuenta.'),
      interruptor('antidetect', d, 'Alterar la huella digital', 'Ruido distinto en cada sitio y en cada sesión, en canvas, WebGL y audio.', P.antideteck), interruptor('hora', d, 'Hora e idioma según la VPN', !on ? 'Necesita la huella digital alterada.' : v.fase === 'conectada' ? (v.zona ? `Ahora las páginas ven ${v.zona} y ${v.idioma}.` : 'No se pudo averiguar la zona horaria de esta conexión.') : 'Se aplica al conectar la VPN.'),
      (() => {
        const activo = d.ajustes.sistemaOn, cur = d.sistemas.find((s) => s.id === d.ajustes.sistemaId);
        const chk = el('input', { type: 'checkbox', id: 'sistemaOn', checked: activo, disabled: !on, onchange: () => pedir('sistema', { on: chk.checked }).then(P.antideteck) });
        const sel = el('select', { 'aria-label': 'Sistema a mostrar', onchange: () => pedir('sistema', { id: sel.value }).then(P.antideteck) }, d.sistemas.map((s) => el('option', { value: s.id, selected: s.id === d.ajustes.sistemaId }, s.nombre)));
        return el('div', {}, el('h2', {}, 'Sistema del navegador'),
          el('p', { className: 'suave' }, on ? 'Hace que las páginas vean tu equipo como otro sistema, para que coincida con el tipo de IP de tu proxy. No cambia la IP: es un disfraz, no un sistema real.' : 'Necesita la huella digital alterada (enciéndela arriba).'),
          el('div', { className: 'fila' }, el('div', { className: 'c' }, el('label', { htmlFor: 'sistemaOn' }, 'Emular otro sistema'), el('small', {}, activo && cur ? `Las páginas te ven como ${cur.nombre}.` : 'Apagado: te ven como este equipo.')), chk),
          on && activo ? el('div', { className: 'fila' }, el('div', { className: 'c' }, el('label', {}, 'Sistema a mostrar'), cur && cur.movil ? el('small', {}, 'Sistema de celular: algunas webs se verán en versión móvil.') : cur && cur.aprox ? el('small', {}, 'Aproximado: se detecta más fácil que Windows o Mac.') : el('small', {}, 'Lo más convincente para un proxy residencial o de datacenter.')), sel) : null);
      })(),
      el('h2', {}, 'IA contra rastreadores'), el('p', { className: 'suave' }, 'Busca rastreadores nuevos que no están en la lista y los bloquea. Funciona dentro de tu equipo y no envía nada. Puede equivocarse: si algo falla, pulsa Permitir.'), interruptor('ia', d, 'Bloquear lo que detecte la IA', 'Si sospecha del mismo servidor en 3 sitios distintos, también bloquea sus programas. No actúa en bancos, pagos ni gobierno que reconozca.', P.antideteck), d.ajustes.ia ? interruptor('iaPrivada', d, 'Recordar también lo de pestañas privadas', 'En las privadas siempre bloquea. Encendido, además guarda lo que aprende en ellas: servidores y sitios donde los vio.', P.antideteck) : null,
      d.ajustes.ia && p?.ia.length && !p.permitido ? el('p', { className: 'suave' }, `En ${p.sitio} la IA bloqueó: ${p.ia.slice(0, 8).join(', ')}${p.ia.length > 8 ? ` y ${p.ia.length - 8} más` : ''}.`) : null,
      d.ia.length ? el('details', {}, el('summary', {}, d.ia.length === 1 ? 'Ver 1 servidor bloqueado por la IA' : `Ver ${d.ia.length} servidores bloqueados por la IA`), d.ia.slice(0, 100).map(([h, n]) => el('div', { className: 'fila' }, el('div', { className: 'c una' }, h, el('small', {}, n === 1 ? '1 vez' : `${n} veces`)), el('button', { className: 'txt', onclick: async () => { await pedir('iaPermitir', h); P.antideteck(); } }, 'Permitir'))), el('div', { className: 'acc' }, (() => { const b = el('button', { onclick: async () => { await pedir('iaCopiar'); b.textContent = 'Copiada'; setTimeout(() => { b.textContent = 'Copiar la lista'; }, 2500); } }, 'Copiar la lista'); return b; })(), el('button', { className: 'txt', onclick: async () => { await pedir('iaBorrar'); P.antideteck(); } }, 'Borrar'))) : d.ajustes.ia ? el('p', { className: 'suave' }, 'Todavía no ha bloqueado nada. Cuando lo haga, aquí podrás copiar la lista.') : null,
      d.iaPermitidos.length ? [el('h2', {}, 'Permitidos a pesar de la IA'), d.iaPermitidos.map((x) => el('div', { className: 'fila' }, el('div', { className: 'c una' }, x), el('button', { className: 'txt', onclick: async () => { await pedir('iaQuitar', x); P.antideteck(); } }, 'Volver a vigilar')))] : null,
      d.permitidos.length ? [el('h2', {}, 'Sitios sin bloqueo'), d.permitidos.map((x) => el('div', { className: 'fila' }, el('div', { className: 'c una' }, x), el('button', { className: 'txt', onclick: async () => { await pedir('bloquearSitio', x); P.antideteck(); } }, 'Volver a bloquear')))] : null,
      d.aprendidos.length ? [el('h2', {}, 'Rastreadores aprendidos'), d.aprendidos.map((x) => el('div', { className: 'fila' }, el('div', { className: 'c una' }, x), el('button', { className: 'txt', onclick: async () => { await pedir('olvidarRastreador', x); P.antideteck(); } }, 'Permitir')))] : null,
      el('h2', {}, 'Nueva identidad'), el('p', { className: 'suave' }, 'Cambia tu huella, borra cookies y caché, y recarga las pestañas. Se cerrarán tus sesiones en todas las webs.'), el('div', { className: 'acc' }, confirmar('Crear nueva identidad', '¿Cerrar todas las sesiones?', 'Identidad nueva lista', () => pedir('nuevaIdentidad'))),
      el('h2', {}, 'Lo que no oculta'), el('p', { className: 'suave' }, 'Tu tamaño de pantalla y tus fuentes siguen visibles, y un análisis avanzado puede notar que hay protección. Si inicias sesión en una web, esa web sabe quién eres.'));
  },
  async claves() {
    const [d, c] = [await pedir('datos'), await pedir('claves')], msg = el('p', { role: 'status', className: 'suave' }), lista = el('div'), q = el('input', { placeholder: 'Buscar', 'aria-label': 'Buscar contraseña', oninput: () => pintarLista() });
    const pintarLista = () => { const t = q.value.toLowerCase(); lista.replaceChildren(...c.lista.filter((x) => (x.origen + x.usuario).toLowerCase().includes(t)).sort((a, b) => a.origen.localeCompare(b.origen)).map((x) => {
      const ver = el('small', {}, x.usuario || '(sin usuario)'); let abierta = false;
      const b = el('button', { className: 'txt', onclick: async () => { abierta = !abierta; ver.textContent = (x.usuario || '(sin usuario)') + (abierta ? ' · ' + await pedir('claveVer', x.id) : ''); b.textContent = abierta ? 'Ocultar' : 'Ver'; } }, 'Ver');
      return el('div', { className: 'fila' }, el('div', { className: 'c una' }, el('a', { href: x.origen }, x.origen.replace(/^https?:\/\//, '')), ver), b, el('button', { className: 'txt', onclick: async () => { await pedir('claveCopiar', x.id); msg.textContent = 'Copiada. Se borra del portapapeles en 45 segundos.'; } }, 'Copiar'), confirmar('Quitar', '¿Quitar?', 'Quitada', async () => { await pedir('claveQuitar', x.id); P.claves(); }));
    })); };
    const importar = async () => { try { const n = await pedir('importarClaves'); if (n === null) return; await P.claves(); document.querySelector('[role=status]').textContent = `${n} contraseñas importadas. Borra ahora el archivo CSV: las contiene sin cifrar.`; } catch (x) { msg.textContent = x.message; } };
    pintar(titulo('Contraseñas', 'Se guardan cifradas en este equipo. Para rellenar, pulsa la llave en la barra de direcciones.'), d.cifrable ? null : el('p', { className: 'mal' }, 'Este equipo no tiene un llavero seguro, así que no se guardarán.'), interruptor('guardarClaves', d, 'Ofrecer guardar contraseñas', 'Nunca en pestañas privadas ni en sitios sin HTTPS.'), el('div', { className: 'acc' }, c.lista.length > 5 ? q : null, el('button', { onclick: importar }, 'Importar desde Chrome')), msg, lista, el('p', { className: 'suave' }, el('small', {}, 'Quien use tu sesión de este equipo también puede verlas aquí. Bloquea el equipo cuando no estés.')));
    pintarLista();
  },
  async licencia() {
    const e = await pedir('licencia'), fecha = e.vence && new Date(e.vence - 6 * 3600e3).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }), msg = el('p', { className: 'mal', role: 'alert' });
    const t = { activa: ['Licencia activa', e.vence ? `Vence el ${fecha}${e.dias <= 7 ? (e.dias <= 1 ? ', en menos de 24 horas' : `, en ${e.dias} días`) : ''}.` : 'Sin fecha de vencimiento.'], vencida: ['Tu licencia venció', `Venció el ${fecha}. Renueva para seguir navegando: tus favoritos, historial y contraseñas siguen aquí.`], comprobar: ['Hay que comprobar tu licencia', 'Llevas varios días sin conexión con la tienda. Conéctate a internet y comprueba de nuevo.'], otra: ['Esta licencia es de otro equipo', 'Pide una clave para el código que ves abajo.'], sin: ['Activa Navegador Fénix', 'Necesitas una licencia para navegar.'] }[e.fase];
    const clave = el('textarea', { rows: 4, placeholder: 'FENIX…', 'aria-label': 'Clave de licencia', spellcheck: false, autocomplete: 'off' }), copiar = el('button', { type: 'button', onclick: async () => { await pedir('licenciaCopiar'); copiar.textContent = 'Copiado'; setTimeout(() => { copiar.textContent = 'Copiar código'; }, 2500); } }, 'Copiar código'), activar = el('button', { className: 'pri' }, e.valida ? 'Renovar con esta clave' : 'Activar');
    pintar(titulo('Licencia'), el('div', { className: 'estado ' + (e.valida ? 'conectada' : e.fase === 'sin' ? '' : 'error'), role: 'status' }, el('div', { className: 'c' }, el('b', {}, t[0]), el('p', {}, t[1])), e.fase === 'comprobar' ? el('button', { onclick: async () => { await pedir('licenciaComprobar'); P.licencia(); } }, 'Comprobar') : null),
      el('h2', {}, e.valida ? 'Renovar' : '1. Consigue tu clave'), el('p', { className: 'suave' }, e.whatsapp ? 'Escríbenos por WhatsApp con el código de este equipo y te enviamos tu clave.' : 'Envía el código de este equipo a quien te vendió Fénix y te dará tu clave.'),
      el('div', { className: 'equipo' }, el('code', {}, e.equipo), copiar),
      el('div', { className: 'acc' }, e.whatsapp ? el('button', { onclick: () => pedir('licenciaPedir', 'whatsapp') }, 'Pedir por WhatsApp') : null, e.comprar ? el('button', { onclick: () => pedir('licenciaPedir', 'tarjeta') }, 'Pagar con tarjeta') : null),
      el('h2', {}, e.valida ? 'Clave nueva' : '2. Pégala aquí'), el('form', { className: 'licencia', onsubmit: async (x) => { x.preventDefault(); msg.textContent = ''; activar.disabled = true; try { const r = await pedir('licenciaActivar', clave.value); if (r && e.valida) { await P.licencia(); } } catch (y) { msg.textContent = y.message; } activar.disabled = false; } }, clave, msg, activar),
      el('p', { className: 'suave' }, 'La clave solo sirve en este equipo.'),
      e.valida && e.tipo === 'tienda' ? confirmar('Quitar de este equipo', '¿Liberar la clave para otro equipo?', 'Liberada', async () => { try { await pedir('licenciaQuitar'); } catch (y) { msg.textContent = y.message; } }) : null);
  },
  async ajustes() {
    const d = await pedir('datos'), s = el('select', { id: 'bus', onchange: () => pedir('ajuste', { clave: 'buscador', valor: s.value }) }, d.buscadores.map((b) => el('option', { value: b.id }, b.nombre))); s.value = d.ajustes.buscador; const msgImp = el('p', { role: 'status' });
    pintar(titulo('Ajustes'), el('div', { className: 'fila' }, el('label', { className: 'c', htmlFor: 'bus' }, 'Buscador'), s), 
      el('div', { className: 'fila' }, el('div', { className: 'c' }, 'VPN Fénix y Antideteck Fénix', el('small', {}, 'Cada uno tiene su propia página.')), el('a', { href: 'fenix://vpn/' }, 'VPN'), el('a', { href: 'fenix://antideteck/' }, 'Antideteck')),
      interruptor('animar', d, 'Animar la página de inicio', 'Fuego en el logo, brasas y humo. Desactívalo para ahorrar batería.'), interruptor('restaurar', d, 'Continuar donde lo dejaste', 'Abre las pestañas de la última vez. Las privadas no se guardan.'),
      el('div', { className: 'fila' }, el('div', { className: 'c' }, 'Contraseñas', el('small', {}, 'Guardadas en este equipo.')), el('a', { href: 'fenix://claves/' }, 'Administrar')),
      el('div', { className: 'fila' }, el('div', { className: 'c' }, 'Licencia', el('small', {}, 'Estado, vencimiento y renovación.')), el('a', { href: 'fenix://licencia/' }, 'Ver')),
      el('h2', {}, 'Actualizaciones'), actualizacion(d),
      el('h2', {}, 'Traer datos de Chrome'), el('p', { className: 'suave' }, 'En Chrome, exporta los favoritos desde su administrador (archivo HTML) y las contraseñas desde su gestor (archivo CSV).'), msgImp, el('div', { className: 'acc' }, el('button', { onclick: async () => { try { const n = await pedir('importarFavoritos'); if (n !== null) msgImp.textContent = n ? `${n} favoritos importados.` : 'No había favoritos nuevos.'; } catch (x) { msgImp.textContent = x.message; } } }, 'Importar favoritos'), el('a', { href: 'fenix://claves/' }, 'Importar contraseñas')),
      el('h2', {}, 'Datos de navegación'), el('p', { className: 'suave' }, 'Borra historial, cookies, caché y permisos. Conserva tus favoritos.'), el('div', { className: 'acc' }, confirmar('Borrar datos', '¿Borrar y cerrar sesiones?', 'Borrados', () => pedir('borrarDatos'))),
      el('h2', {}, 'Versión'), el('p', { className: 'suave' }, `Navegador Fénix ${d.version}, con Chromium ${d.chromium} y Electron ${d.electron}.`));
  },
  async error() {
    const q = new URLSearchParams(location.search), u = q.get('u') || '', c = q.get('c') || '', d = await pedir('datos');
    const [t, x] = c === 'CRASH' ? ['Esta página se cerró', 'La página dejó de funcionar.'] : d.vpn.bloqueando || /PROXY|SOCKS|TUNNEL/.test(c) ? ['La VPN no está dejando pasar esta página', 'La conexión por el servidor falló y no se usó tu IP real.'] : /NAME_NOT/.test(c) ? ['No se encontró el sitio', 'Revisa que la dirección esté bien escrita.'] : /DISCONNECTED/.test(c) ? ['No hay internet', 'Revisa tu conexión e inténtalo de nuevo.'] : /CERT|SSL/.test(c) ? ['La conexión no es segura', 'El certificado del sitio no es válido. Se bloqueó para proteger tus datos.'] : /TIMED_OUT/.test(c) ? ['El sitio tardó demasiado', 'Puede estar caído o muy ocupado.'] : ['No se pudo abrir la página', 'El sitio rechazó o cortó la conexión.'];
    pintar(titulo(t, x), el('p', { className: 'suave' }, u.slice(0, 300)), el('div', { className: 'acc' }, /^https?:/.test(u) ? el('button', { className: 'pri', onclick: () => location.replace(u) }, 'Reintentar') : null, d.vpn.bloqueando ? el('button', { onclick: () => { location.href = 'fenix://vpn/'; } }, 'Abrir VPN Fénix') : null), el('p', { className: 'suave' }, el('small', {}, c)));
  },
};
P[pag]?.();
fenix.alCambiar((que) => { if (que === pag || (que === 'vpn' && pag === 'inicio' && !document.querySelector('form input')?.value)) { const a = document.activeElement; if (pag === 'vpn' && a?.closest('form')) return; P[pag](); } });
