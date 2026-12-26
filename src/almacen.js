// Guarda los datos del usuario en un JSON dentro de su carpeta de perfil.
const fs = require('fs'), path = require('path');
const { app, safeStorage } = require('electron');

const BASE = {
  ajustes: { buscador: 'duckduckgo', bloqueador: true, antidetect: true, killSwitch: true, vpnAlIniciar: false, hora: true, aprender: true, limpiar: true, cookiesTerceros: true, guardarClaves: true, restaurar: false, animar: true, ia: true, iaPrivada: false, sistemaOn: false, sistemaId: 'windows' },
  favoritos: [], historial: [], vpn: null, aprendidos: {}, observados: {}, noAprender: [], sitiosPermitidos: [], iaBloqueados: {}, iaVistos: {}, iaPermitidos: [], claves: null, noGuardar: [], sesion: [], restaurarUnaVez: false, licencia: null, relojLicencia: 0, idEquipo: '',
};
let datos = structuredClone(BASE), reloj;
const archivo = () => path.join(app.getPath('userData'), 'fenix.json');

function cargar() {
  let txt;
  try { txt = fs.readFileSync(archivo(), 'utf8'); } catch { return; }
  try {
    const d = JSON.parse(txt);
    datos = { ...structuredClone(BASE), ...d, ajustes: { ...BASE.ajustes, ...d.ajustes } };
    delete datos.ia; // notas de cuando la IA solo avisaba
  } catch { fs.renameSync(archivo(), archivo() + '.danado'); } // no se pierde: queda copia
}
function guardarYa() {
  clearTimeout(reloj); reloj = null;
  const tmp = archivo() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(datos), { mode: 0o600 });
  fs.renameSync(tmp, archivo());
}
function guardar() { if (!reloj) reloj = setTimeout(guardarYa, 800); }

// Las claves de la VPN se cifran con el llavero del sistema. Si no hay llavero
// seguro, solo viven en memoria y hay que volver a ponerlas al reiniciar.
// Formato: { elegido: id, lista: [{ id, tipo, nombre, host, puerto, usuario, clave, pais, texto }] }
let vpnMemoria = null;
const cifrable = () => safeStorage.isEncryptionAvailable() &&
  (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
function ponerVpn(c) {
  vpnMemoria = c;
  datos.vpn = c.lista.length && cifrable() ? safeStorage.encryptString(JSON.stringify(c)).toString('base64') : null;
  guardar();
}
function leerVpn() {
  if (!vpnMemoria && datos.vpn) {
    try { vpnMemoria = JSON.parse(safeStorage.decryptString(Buffer.from(datos.vpn, 'base64'))); } catch { datos.vpn = null; }
  }
  if (vpnMemoria && !vpnMemoria.lista) vpnMemoria = { elegido: 1, lista: [{ ...vpnMemoria, id: 1 }] }; // formato de la 0.1
  return vpnMemoria || { elegido: null, lista: [] };
}
let clavesMemoria = null;
function ponerClaves(l) {
  clavesMemoria = l;
  datos.claves = l.length && cifrable() ? safeStorage.encryptString(JSON.stringify(l)).toString('base64') : null;
  guardar();
}
function leerClaves() {
  if (!clavesMemoria && datos.claves) { try { clavesMemoria = JSON.parse(safeStorage.decryptString(Buffer.from(datos.claves, 'base64'))); } catch { clavesMemoria = []; } }
  return clavesMemoria || [];
}
module.exports = { ponerClaves, leerClaves, cargar, guardar, guardarYa, ponerVpn, leerVpn, cifrable, get datos() { return datos; } };
