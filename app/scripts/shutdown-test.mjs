// Only shuts down the disposable child spawned by this test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ldh-exit-test-'));
const probe = net.createServer().listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const token = 'isolated-shutdown-test-'.repeat(3);
fs.writeFileSync(
  path.join(folder, 'cai-dat.json'),
  JSON.stringify({
    ai: { che_do: 'mau' },
    tu_dang: false,
    tu_xa: { bat: false, tat_tay: true },
    thu_muc_luu: path.join(folder, 'videos'),
  }),
);
const child = spawn(process.execPath, ['server.mjs', '--no-open'], {
  cwd: fileURLToPath(new URL('../', import.meta.url)),
  windowsHide: true,
  stdio: 'ignore',
  env: {
    ...process.env,
    LDH_DATA_DIR: folder,
    LDH_VIDEO_DIR: path.join(folder, 'videos'),
    LDH_PORT: String(port),
    LDH_DESKTOP_TOKEN: token,
  },
});
const exited = once(child, 'exit');
const base = `http://127.0.0.1:${port}`;
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + '/api/ping')).ok) {
        ready = true;
        break;
      }
    } catch {}
    await delay(100);
  }
  assert(ready, 'Test server did not start');
  const url = base + '/api/desktop/shutdown';
  assert.equal((await fetch(url, { method: 'POST' })).status, 403);
  assert.equal(
    (await fetch(url, { method: 'POST', headers: { 'X-LDH-Desktop': 'wrong' } })).status,
    403,
  );
  assert.equal(
    (
      await fetch(url, {
        method: 'POST',
        headers: { 'X-LDH-Desktop': token, 'CF-Ray': 'test-untrusted-tunnel' },
      })
    ).status,
    403,
  );
  assert.equal((await fetch(url, { headers: { 'X-LDH-Desktop': token } })).status, 404);
  assert.equal(
    (await fetch(base + '/api/ping')).status,
    200,
    'Rejected requests must not stop the app',
  );
  const response = await fetch(url, { method: 'POST', headers: { 'X-LDH-Desktop': token } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  const [code] = await Promise.race([
    exited,
    delay(4000).then(() => {
      throw new Error('Shutdown did not complete');
    }),
  ]);
  assert.equal(code, 0);
  for (const name of ['viec.json', 'kich-ban.json'])
    assert(
      Array.isArray(JSON.parse(fs.readFileSync(path.join(folder, name), 'utf8'))),
      name + ' saved before exit',
    );
  await assert.rejects(fetch(base + '/api/ping'));
  console.log(
    'Shutdown OK: authenticated local POST only; data saved; process exited; port closed.',
  );
} finally {
  if (child.exitCode === null) {
    child.kill();
    await exited;
  }
  fs.rmSync(folder, { recursive: true, force: true });
}
