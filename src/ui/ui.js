document.documentElement.classList.add(new URLSearchParams(location.search).get('so'));
const $ = (id) => document.getElementById(id), { orden } = fenix;
let e = { pestanas: [] }, escribiendo = false, elementos = new Map();
const icono = (b, n) => b.querySelector('use').setAttribute('href', '#' + n);

fenix.alEstado((s) => {
  if (s.activa !== e.activa) escribiendo = false;
  e = s; document.body.classList.toggle('privado', s.privada);
  const vivos = new Set(s.pestanas.map((p) => p.id));
  for (const [id, n] of elementos) if (!vivos.has(id)) { n.remove(); elementos.delete(id); }
  s.pestanas.forEach((p, i) => {
    let n = elementos.get(p.id);
    if (!n) elementos.set(p.id, n = crearPestana(p.id));
    if ($('pestanas').children[i] !== n) $('pestanas').insertBefore(n, $('pestanas').children[i] || null);
    n.className = 'p' + (p.id === s.activa ? ' activa' : '') + (p.privada ? ' privada' : '') + (p.cargando ? ' cargando' : '');
    n.setAttribute('aria-selected', p.id === s.activa);
    n.title = (p.privada ? 'Privada: ' : '') + p.titulo; n.children[1].textContent = p.titulo;
    const src = p.icono || '../paginas/ave.png'; if (n.children[0].getAttribute('src') !== src) n.children[0].src = src;
  });
  if (!escribiendo) $('url').value = s.url;
  $('seguro').textContent = /^http:/.test(s.url) ? 'No seguro' : '';
  $('b-atras').disabled = !s.atras; $('b-adelante').disabled = !s.adelante;
  icono($('b-recargar'), s.cargando ? 'x' : 'recargar'); $('b-recargar').title = s.cargando ? 'Detener' : 'Recargar';
  $('b-marcar').classList.toggle('si', s.favorita); $('b-marcar').hidden = !s.marcable; $('b-marcar').style.display = s.marcable ? '' : 'none';
  $('b-marcar').title = s.favorita ? 'Quitar de favoritos' : 'Guardar en favoritos';
  $('bloqueados').textContent = s.permitido ? 'Sin bloqueo aquí' : s.bloqueados ? `${s.bloqueados} ${s.bloqueados === 1 ? "bloqueado" : "bloqueados"}` : '';
  const a = s.aviso; $('aviso').hidden = !a;
  if (a && a.id !== Number($('aviso').dataset.id)) {
    $('aviso').dataset.id = a.id; $('av-logo').hidden = !a.ia; $('aviso').classList.toggle('ia', a.ia); $('av-texto').textContent = $('av-texto').title = a.texto; $('av-si').textContent = a.botonSi; $('av-no').textContent = a.botonNo || ''; $('av-no').hidden = !a.botonNo; $('av-nunca').textContent = a.botonNunca || ''; $('av-nunca').hidden = !a.botonNunca;
    for (const i of ['av-usuario', 'av-clave']) { $(i).hidden = !a.campos; $(i).value = ''; } if (a.campos) $('av-usuario').focus();
  }
  $('b-clave').style.display = s.claves ? '' : 'none'; $('b-menu').classList.toggle('si', s.actualizar);
  $('b-bajar').classList.toggle('si', s.bajando > 0);
  $('b-huella').classList.toggle('si', s.antidetect);
  const si = $('b-sistema'), SIS = { windows: 'Windows', mac: 'Mac', linux: 'Linux', android: 'Android', ios: 'iPhone', harmony: 'HarmonyOS' };
  if (s.sistema) { si.querySelector('use').setAttribute('href', '#sis-' + s.sistema.id); $('b-sistema-txt').textContent = SIS[s.sistema.id] || s.sistema.nombre; si.hidden = false; $('b-huella').title = 'Antideteck Fénix activado · las páginas te ven como ' + s.sistema.nombre; }
  else { si.hidden = true; $('b-huella').title = 'Antideteck Fénix: ' + (s.antidetect ? 'activado' : 'desactivado'); }
  const v = s.vpn, b = $('b-vpn');
  b.className = 'con ' + ({ conectada: 'si', conectando: 'espera', error: 'mal' }[v.fase] || '');
  b.children[1].textContent = { conectada: 'VPN ' + (v.pais || 'activa'), conectando: 'Conectando…', error: 'VPN: bloqueado' }[v.fase] || 'VPN';
  const cod = v.fase === 'conectada' && /^[A-Z]{2}$/i.test(v.pais || '') ? v.pais.toUpperCase() : '', ban = $('bandera');
  if (ban.dataset.pais !== cod) { ban.dataset.pais = cod; ban.hidden = true; if (cod) ban.src = `banderas/${cod}.svg`; else ban.removeAttribute('src'); }
  b.title = { conectada: `VPN Fénix conectada${cod ? ' en ' + nombrePais(cod) : ''}: ` + v.ip, conectando: 'VPN Fénix conectando', error: 'VPN Fénix: ' + v.mensaje }[v.fase] || 'VPN Fénix apagada';
  const ex = $('exts'), comp = s.complementos || [], firma = comp.map((c) => c.id + (c.icono ? '1' : '0')).join(',');
  if (ex.dataset.firma !== firma) {
    ex.dataset.firma = firma;
    ex.replaceChildren(...comp.map((c) => {
      const btn = document.createElement('button'); btn.className = 'ext'; btn.title = c.nombre;
      if (c.icono) { const im = document.createElement('img'); im.src = c.icono; im.alt = ''; btn.append(im); }
      else { btn.classList.add('letra'); btn.textContent = (c.nombre || '?').trim().charAt(0).toUpperCase() || '?'; }
      btn.onclick = (evt) => { const r = evt.currentTarget.getBoundingClientRect(); orden('complementoAbrir', { id: c.id, x: r.right, y: r.bottom }); };
      return btn;
    }));
  }
});
$('bandera').onload = (ev) => { ev.target.hidden = false; }; $('bandera').onerror = (ev) => { ev.target.hidden = true; };
const paises = new Intl.DisplayNames(['es'], { type: 'region' }), nombrePais = (c) => { try { return paises.of(c) || c; } catch { return c; } };
function crearPestana(id) {
  const n = document.createElement('div'); n.setAttribute('role', 'tab'); n.draggable = true;
  const im = document.createElement('img'), t = document.createElement('span'), x = document.createElement('button');
  im.alt = ''; im.onerror = () => { im.src = '../paginas/ave.png'; }; t.className = 't'; x.innerHTML = '<svg><use href="#x"/></svg>'; x.title = 'Cerrar pestaña'; x.setAttribute('aria-label', 'Cerrar pestaña');
  n.append(im, t, x);
  n.onmousedown = (ev) => { if (ev.button === 0 && !x.contains(ev.target)) orden('activar', id); if (ev.button === 1) ev.preventDefault(); };
  n.onauxclick = (ev) => { if (ev.button === 1) orden('cerrar', id); };
  x.onclick = () => orden('cerrar', id);
  n.ondragstart = (ev) => ev.dataTransfer.setData('text/fenix', id);
  n.ondragover = (ev) => ev.preventDefault();
  n.ondrop = (ev) => { const d = Number(ev.dataTransfer.getData('text/fenix')); if (d) orden('mover', { id: d, antes: id }); };
  return n;
}
$('nueva').onclick = () => orden('nueva');
$('tira').ondblclick = (ev) => { if (ev.target.id === 'tira') orden('nueva'); };
$('b-atras').onclick = () => orden('atras'); $('b-adelante').onclick = () => orden('adelante');
$('b-recargar').onclick = () => orden(e.cargando ? 'detener' : 'recargar'); $('b-inicio').onclick = () => orden('inicio');
$('b-marcar').onclick = () => orden('marcar'); $('b-bajar').onclick = () => orden('interna', 'descargas');
$('b-huella').onclick = () => orden('interna', 'antideteck'); $('b-vpn').onclick = () => orden('interna', 'vpn');
$('bloqueados').onclick = (ev) => { const r = ev.currentTarget.getBoundingClientRect(); orden('rastreadores', { x: r.left, y: r.bottom + 4 }); };
$('b-menu').onclick = (ev) => { const r = ev.currentTarget.getBoundingClientRect(); orden('menu', { x: r.right - 240, y: r.bottom + 2 }); };
const responder = (d) => { orden('aviso', { id: e.aviso?.id, usuario: $('av-usuario').value, clave: $('av-clave').value, ...d }); $('av-clave').value = ''; };
$('aviso').onsubmit = (ev) => { ev.preventDefault(); responder({ ok: true }); }; $('av-no').onclick = () => responder({}); $('av-nunca').onclick = () => responder({ nunca: true });
$('b-clave').onclick = (ev) => { const r = ev.currentTarget.getBoundingClientRect(); orden('claves', { x: r.left, y: r.bottom + 4 }); };
const url = $('url');
$('caja').onsubmit = (ev) => { ev.preventDefault(); if (url.value.trim()) { escribiendo = false; orden('ir', url.value); } };
url.onfocus = () => setTimeout(() => url.select());
url.onblur = () => { if (!url.value) { escribiendo = false; url.value = e.url || ''; } };
url.onkeydown = (ev) => { if (ev.key === 'Escape') { escribiendo = false; url.value = e.url || ''; orden('foco'); } };
url.oninput = async () => {
  escribiendo = true; const t = url.value.trim(); if (t.length < 2) return $('sugerencias').replaceChildren();
  const r = await fenix.sugerir(t); if (t !== url.value.trim()) return;
  $('sugerencias').replaceChildren(...r.map((x) => { const o = document.createElement('option'); o.value = x.url; o.label = x.titulo; return o; }));
};
fenix.alEvento((n, d) => {
  if (n === 'enfocar') { url.focus(); url.select(); }
  if (n === 'buscar') { $('buscar').hidden = !d; if (d) { $('q').focus(); $('q').select(); } else { $('cuenta').textContent = ''; } }
  if (n === 'encontrado') $('cuenta').textContent = d.total ? `${d.n} de ${d.total}` : 'Nada';
});
const buscar = (atras, sigue) => { orden('buscar', { texto: $('q').value, atras, sigue }); if (!$('q').value) $('cuenta').textContent = ''; };
$('q').oninput = () => buscar(false, false); $('buscar').onsubmit = (ev) => { ev.preventDefault(); buscar(false, true); };
$('q-antes').onclick = () => buscar(true, true); $('q-cerrar').onclick = () => orden('cerrarBuscar');
$('q').onkeydown = (ev) => { if (ev.key === 'Escape') orden('cerrarBuscar'); };
