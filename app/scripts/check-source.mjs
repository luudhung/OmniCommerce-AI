// Static checks: no server startup, no access to user data or external services.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const app = fileURLToPath(new URL('../', import.meta.url));
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(m?js|json|webmanifest)$/.test(file)) files.push(file);
  }
}
for (const dir of ['src', 'web', 'scripts']) walk(path.join(app, dir));
for (const name of ['server.mjs', 'package.json', 'package-lock.json', 'config.json'])
  files.push(path.join(app, name));
let count = 0;
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  if (/\.(json|webmanifest)$/.test(file)) JSON.parse(text);
  else {
    const result = spawnSync(process.execPath, ['--check', file], {
      encoding: 'utf8',
      windowsHide: true,
    });
    if (result.status !== 0) throw new Error(result.stderr || `Cannot check ${file}`);
    count++;
  }
}
const pkg = JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(app, 'package-lock.json'), 'utf8'));
if (pkg.version !== lock.version || pkg.version !== lock.packages[''].version)
  throw new Error('Package/lock version mismatch');
for (const [name, version] of Object.entries(pkg.dependencies)) {
  if (
    version !== lock.packages[''].dependencies[name] ||
    version !== lock.packages[`node_modules/${name}`].version
  )
    throw new Error(`Dependency mismatch: ${name}`);
}
console.log(`OK: ${count} JavaScript files; JSON and package lock consistent.`);
