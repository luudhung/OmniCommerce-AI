// Isolated HTTP smoke test. Does not use personal accounts, videos or settings.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

const app = fileURLToPath(new URL('../', import.meta.url));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ldh-video-smoke-'));
const data = path.join(temp, 'data');
fs.mkdirSync(data);
fs.writeFileSync(
  path.join(data, 'cai-dat.json'),
  JSON.stringify({
    tu_nang_cap: true, // Legacy setting must not reconnect to the commercial update channel.
    ai: { che_do: 'mau' },
    tu_dang: false,
    sau_ai: 'cho-duyet',
    tu_xa: { bat: false, tat_tay: true },
  }),
);
// Stale commercial data must have no effect on the free edition.
const staleLicense = '{"cho_phep":false,"loai":"het-han","tao_luc":1}';
fs.writeFileSync(path.join(data, 'ban-quyen.json'), staleLicense);
fs.writeFileSync(
  path.join(data, 'bi-mat.json'),
  JSON.stringify({ legacy_account: { token: 'smoke-old-token', khoa: true } }),
);
const probe = net.createServer();
probe.listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const child = spawn(process.execPath, ['server.mjs', '--no-open'], {
  cwd: app,
  windowsHide: true,
  env: {
    ...process.env,
    LDH_DATA_DIR: data,
    LDH_VIDEO_DIR: path.join(temp, 'videos'),
    LDH_PORT: String(port),
    LDH_UPDATE_URL: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child.stdout.on('data', (chunk) => {
  output += chunk;
});
child.stderr.on('data', (chunk) => {
  output += chunk;
});
const exited = new Promise((resolve, reject) => {
  child.once('error', reject);
  child.once('exit', resolve);
});
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw new Error(`Server stopped: ${output}`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/ping`, {
        signal: AbortSignal.timeout(500),
      });
      if ((await response.json()).ung_dung === 'luu-dinh-hung-video') {
        ready = true;
        break;
      }
    } catch {
      /* Wait for startup. */
    }
    await delay(250);
  }
  assert.ok(ready, `Server did not start: ${output}`);
  for (const url of ['/', '/dt', '/manifest.webmanifest', '/api/pc/viec']) {
    const response = await fetch(`http://127.0.0.1:${port}${url}`, {
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200, url);
    await response.arrayBuffer();
  }
  const denied = await fetch(`http://127.0.0.1:${port}/api/pc/khong-ton-tai`, {
    method: 'POST',
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(denied.status, 403);
  const request = async (url, body, token) => {
    const response = await fetch(`http://127.0.0.1:${port}${url}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-LDH': '1',
        ...(token ? { 'X-LDH-T': token } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    return { status: response.status, body: await response.json() };
  };
  const state = await request('/api/pc/trang-thai');
  assert.equal(state.status, 200);
  assert.equal('ban_quyen' in state.body, false);
  assert.equal('tai_khoan' in state.body, false);
  assert.equal('nang_cap' in state.body, false);
  assert.equal('phien_ban' in state.body, false);
  assert.equal('mien_phi' in state.body, false);
  const inbox = await request('/api/pc/inbox');
  const runtime = await request('/api/pc/runtime');
  assert.equal(runtime.body.native_chat, false);
  assert.equal(runtime.body.inline_chat, false);
  assert.equal((await request('/api/desktop/next')).status, 403);
  assert.equal((await request('/api/desktop/result', { id: 'untrusted' })).status, 403);
  assert.equal(runtime.body.inbox, true);
  assert.equal(path.resolve(runtime.body.data_dir), path.resolve(data));
  const inboxFrame = await fetch(`http://127.0.0.1:${port}/web/inbox.html`);
  assert.equal(inboxFrame.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(inboxFrame.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  const homeFrame = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(homeFrame.headers.get('x-frame-options'), 'DENY');
  assert.equal(inbox.status, 200);
  assert.equal(inbox.body.data.conversations.length, 0);
  assert.ok(Array.isArray(inbox.body.channels));
  const inboxData = { ...inbox.body.data, workspace: 'Smoke inbox' };
  assert.equal((await request('/api/pc/inbox/save', { data: inboxData, revision: 0 })).status, 200);
  assert.equal((await request('/api/pc/inbox/save', { data: inboxData, revision: 0 })).status, 409);
  assert.equal((await request('/api/pc/inbox?ho_so=not-a-shop')).status, 404);
  assert.equal(
    (await request('/api/pc/inbox/open-channel', { channel: 'facebook', kid: 'not-a-channel' }))
      .status,
    404,
  );
  assert.equal((await request('/api/pc/inbox/export')).status, 200);
  const blockedInbox = await fetch(`http://127.0.0.1:${port}/api/pc/inbox`, {
    headers: { 'CF-Ray': 'smoke' },
  });
  assert.equal(blockedInbox.status, 403);
  for (const url of [
    'tai-khoan',
    'tai-khoan/dang-nhap',
    'tai-khoan/dang-ky',
    'tai-khoan/dang-xuat',
    'tai-khoan/soat',
    'tai-khoan/bang-gia',
    'tai-khoan/mua',
    'tai-khoan/don',
    'tai-khoan/hoa-don',
    'tai-khoan/dang-xa',
    'ban-quyen',
  ]) {
    assert.equal((await request('/api/pc/' + url, {})).status, 404, url);
  }
  assert.equal((await request('/api/pc/tai-khoan')).status, 404);
  for (const action of ['dang', 'tu-dong', 'ai-lai', 'phan-tich']) {
    const result = await request('/api/pc/viec/khong-ton-tai/' + action, {});
    assert.equal(result.status, 404, action);
    assert.match(result.body.loi, /Không thấy file/, action);
  }
  const settings = await request('/api/pc/cai-dat', { ai: { che_do: 'mau' } });
  assert.equal(settings.status, 200);
  assert.equal(settings.body.cai_dat.ai.che_do, 'mau');
  // A synthetic local video exercises upload, content generation and AI retry without accounts.
  const video = path.join(temp, 'smoke-video.mp4');
  const generated = spawnSync(
    path.join(app, 'tools/ffmpeg/ffmpeg.exe'),
    [
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=blue:s=160x160:d=1',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-y',
      video,
    ],
    { windowsHide: true, encoding: 'utf8', timeout: 10000 },
  );
  assert.equal(generated.status, 0, generated.stderr);
  const bytes = fs.readFileSync(video);
  const upload = await request('/api/pc/tai-len/bat-dau', {
    ten: 'smoke-video.mp4',
    loai: 'video/mp4',
    kich_thuoc: bytes.length,
    sau_ai: 'cho-duyet',
  });
  assert.equal(upload.status, 200);
  const videoId = upload.body.id;
  const sent = await fetch(`http://127.0.0.1:${port}/api/pc/tai-len/${videoId}?tu=0`, {
    method: 'PUT',
    headers: { 'X-LDH': '1' },
    body: bytes,
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(sent.status, 200);
  const waitForVideo = async () => {
    for (let i = 0; i < 100; i++) {
      const jobs = await request('/api/pc/viec');
      const job = jobs.body.viec.find((item) => item.id === videoId);
      if (!['cho-xu-ly', 'dang-xu-ly'].includes(job.trang_thai)) {
        assert.ok(job.noi_dung, JSON.stringify(job));
        assert.doesNotMatch(job.canh_bao || '', /hết hạn|kích hoạt/i);
        return job;
      }
      await delay(200);
    }
    throw new Error('Synthetic video did not finish processing');
  };
  await waitForVideo();
  for (const action of ['ai-lai', 'phan-tich']) {
    assert.equal((await request(`/api/pc/viec/${videoId}/${action}`, {})).status, 200, action);
    await waitForVideo();
  }
  for (const action of ['dang', 'tu-dong', 'hen']) {
    const attempted = await request(`/api/pc/viec/${videoId}/${action}`, {});
    assert.equal(attempted.status, 400, action);
    assert.doesNotMatch(attempted.body.loi, /hết hạn|kích hoạt/i);
    assert.match(attempted.body.loi, /kênh|kết nối/i);
  }
  const desktopScript = await request('/api/pc/kich-ban', { chu_de: 'Kiểm thử bản miễn phí' });
  assert.equal(desktopScript.status, 200);
  assert.equal(desktopScript.body.ok, true);
  const invalidPair = await request('/api/dt/ghep', { ma: 'invalid-smoke-code' });
  assert.equal(invalidPair.status, 403);
  assert.equal((await request('/api/dt/trang-thai')).status, 401);
  const pairingCode = new URL(state.body.url_ghep).hash.slice(3);
  const paired = await request('/api/dt/ghep', { ma: pairingCode, ten: 'Smoke test' });
  assert.equal(paired.status, 200);
  assert.ok(paired.body.token);
  const mobileState = await request('/api/dt/trang-thai', undefined, paired.body.token);
  assert.equal(mobileState.status, 200);
  assert.equal('ban_quyen' in mobileState.body, false);
  const mobileScript = await request(
    '/api/dt/kich-ban',
    { chu_de: 'Kiểm thử kịch bản điện thoại' },
    paired.body.token,
  );
  assert.equal(mobileScript.status, 200);
  assert.equal(mobileScript.body.ok, true);
  const remotePc = await fetch(`http://127.0.0.1:${port}/api/pc/trang-thai`, {
    headers: { 'CF-Ray': 'smoke' },
  });
  assert.equal(remotePc.status, 403);
  assert.equal(fs.readFileSync(path.join(data, 'ban-quyen.json'), 'utf8'), staleLicense);
  console.log(
    'OK: free edition, removed commercial APIs, AI settings, desktop/mobile scripts, QR pairing and request guards.',
  );
} finally {
  child.kill();
  await exited;
  const resolvedTemp = path.resolve(temp);
  assert.equal(path.dirname(resolvedTemp), path.resolve(os.tmpdir()));
  assert.ok(path.basename(resolvedTemp).startsWith('ldh-video-smoke-'));
  fs.rmSync(resolvedTemp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
