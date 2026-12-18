// Abre el navegador con un perfil temporal y ejecuta test/dentro.js en él.
const { spawnSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'fenix-')), env = { ...process.env, FENIX_PRUEBA: '1', FENIX_PERFIL: perfil };
for (const k of Object.keys(env)) if (/_proxy$/i.test(k) || k === 'NODE_OPTIONS') delete env[k];
const r = spawnSync(require('electron'), ['.', '--host-resolver-rules=MAP *.prueba 127.0.0.1', ...(process.getuid?.() === 0 || process.env.CI ? ['--no-sandbox'] : [])], { cwd: path.join(__dirname, '..'), env, stdio: 'inherit', timeout: 150000 });
fs.rmSync(perfil, { recursive: true, force: true }); process.exit(r.status ?? 1);
