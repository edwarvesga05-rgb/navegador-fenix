// Mira si hay un Electron (Chromium) estable más nuevo. Si lo hay, lo instala y sube
// la versión del navegador. Imprime cambio=si|no para GitHub Actions.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const npm = (...a) => execFileSync('npm', a, { encoding: 'utf8', shell: process.platform === 'win32' }).trim();
const num = (v) => v.split('.').map(Number), mayor = (a, b) => { const [x, y] = [num(a), num(b)]; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const actual = JSON.parse(fs.readFileSync('package-lock.json', 'utf8')).packages['node_modules/electron'].version, nuevo = npm('view', 'electron@latest', 'version');
let cambio = 'no';
if (/^\d+\.\d+\.\d+$/.test(nuevo) && mayor(nuevo, actual)) {
  npm('install', '--save-dev', '--save-exact', `electron@${nuevo}`);
  npm('version', 'patch', '--no-git-tag-version');
  cambio = 'si';
}
const version = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
console.error(`Motor ${actual} -> ${nuevo}; navegador ${version}`);
const sal = `cambio=${cambio}\nversion=${version}\nmotor=${nuevo}\n`;
process.env.GITHUB_OUTPUT ? fs.appendFileSync(process.env.GITHUB_OUTPUT, sal) : process.stdout.write(sal);
