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

