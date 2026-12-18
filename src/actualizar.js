// Actualizaciones automáticas: revisa las versiones publicadas en GitHub, descarga
// la nueva en segundo plano y la instala al cerrar o al pulsar Reiniciar.
const { app } = require('electron');
const fs = require('fs'), path = require('path'), { EventEmitter } = require('events');
const act = new EventEmitter();
act.estado = { fase: 'sin-canal', version: '', porcentaje: 0, revisado: 0, mensaje: '' };
const poner = (c) => { Object.assign(act.estado, c); act.emit('cambio', act.estado); };
let motor = null;

// Devuelve la sesión de red del actualizador, para que también pase por la VPN.
act.iniciar = (credenciales) => {
  if (!app.isPackaged || !fs.existsSync(path.join(process.resourcesPath, 'app-update.yml'))) return null;
  motor = require('electron-updater').autoUpdater;
  motor.logger = null; motor.autoDownload = true; motor.autoInstallOnAppQuit = true; motor.allowDowngrade = false;
  act.estado.fase = 'al-dia';
  motor.on('checking-for-update', () => { if (act.estado.fase !== 'lista') poner({ fase: 'buscando', mensaje: '' }); });
  motor.on('update-not-available', () => poner({ fase: 'al-dia', revisado: Date.now() }));
  motor.on('update-available', (i) => poner({ fase: 'descargando', version: i.version, porcentaje: 0, revisado: Date.now() }));
  motor.on('download-progress', (p) => poner({ fase: 'descargando', porcentaje: Math.round(p.percent) }));
  motor.on('update-downloaded', (i) => poner({ fase: 'lista', version: i.version }));
  motor.on('error', () => { if (act.estado.fase !== 'lista') poner({ fase: 'error', mensaje: 'No se pudo buscar o descargar la actualización. Se volverá a intentar.' }); });
  motor.on('login', (i, cb) => { const c = i.isProxy && credenciales('actualizador'); c ? cb(...c) : cb(); });
  return motor.netSession;
};
act.programar = () => { if (!motor) return; setTimeout(act.buscar, 10000); setInterval(act.buscar, 4 * 3600e3); };
act.buscar = () => { if (motor && !['lista', 'descargando', 'buscando'].includes(act.estado.fase)) motor.checkForUpdates().catch(() => {}); };
act.instalar = () => { if (motor && act.estado.fase === 'lista') motor.quitAndInstall(true, true); };
module.exports = act;
