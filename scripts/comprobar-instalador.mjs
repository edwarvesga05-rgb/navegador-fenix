// Abre el app.asar ya fabricado y comprueba que su bloqueador funciona. Sin esto no se publica.
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fenix-')); 
const b = fs.readFileSync(process.argv[2]), base = 8 + b.readUInt32LE(4), cab = JSON.parse(b.subarray(16, 16 + b.readUInt32LE(12)).toString());
(function sacar(n, d) { fs.mkdirSync(d, { recursive: true }); for (const [k, x] of Object.entries(n.files)) if (x.files) sacar(x, path.join(d, k)); else if (x.offset !== undefined) fs.writeFileSync(path.join(d, k), b.subarray(base + +x.offset, base + +x.offset + x.size)); })(cab.files.src, path.join(dir, 'src'));
const r = createRequire(import.meta.url), B = r(path.join(dir, 'src', 'bloqueador.js')), IA = r(path.join(dir, 'src', 'ia.js'));
const corta = (u) => !!B.rastreador(u, 'www.spotify.com', {}), mal = [];
for (const u of ['https://o22381.ingest.us.sentry.io/api/1/', 'https://cdn.adnxs.com/a', 'https://conductrics.com/a', 'https://www.google-analytics.com/a']) if (!corta(u)) mal.push('no bloquea ' + u);
for (const u of ['https://www.google.com/a', 'https://js.stripe.com/v3', 'https://www.bancolombia.com/a']) if (corta(u)) mal.push('bloquea ' + u);
if (!(IA.probabilidad('https://cm.empresa-nueva.com/cookie_sync?partner=x&uid=a1b2c3d4e5f6a7b8c9&gdpr=0&redir=https%3A%2F%2Fa.b', 'cm.empresa-nueva.com', 'image', 'GET', false, 0) > 0.9)) mal.push('la IA no responde bien');
if (mal.length) { console.error(mal.join('\n')); process.exit(1); }
console.log('Instalador comprobado: ' + B.totalDominios + ' dominios');
