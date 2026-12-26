import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFile, fork, spawn } from 'node:child_process';
import { GOC } from './config.mjs';

const studio = path.resolve(GOC, '..', 'studio', 'ma-nguon', 'app');
const nodeBundled = path.resolve(studio, '..', 'tools', 'node', 'node.exe');
const node = existsSync(nodeBundled) ? nodeBundled : process.execPath;
const processes = new Set();
let studioSession;
let portApp;

export function datCongStudio(port) {
  portApp = port;
}
let stopping = false;

function track(child) {
  processes.add(child);
  child.once('exit', () => processes.delete(child));
  child.once('error', () => processes.delete(child));
  return child;
}

export function openStudio(parentPort) {
  if (stopping) throw new Error('Ứng dụng đang thoát');
  if (studioSession) return studioSession;
  const token = randomBytes(32).toString('hex');
  studioSession = new Promise((resolve, reject) => {
    const worker = track(
      fork(path.join(studio, 'server.mjs'), ['--port', '0'], {
        cwd: studio,
        execPath: node,
        windowsHide: true,
        env: {
          ...process.env,
          LDH_STUDIO_TOKEN: token,
          LDH_STUDIO_PARENT_PORT: String(parentPort),
        },
      }),
    );
    const timer = setTimeout(() => {
      worker.kill();
      reject(new Error('Trình dựng khởi động quá lâu'));
    }, 20000);
    worker.on('message', (message) => {
      if (!Number.isInteger(message?.port)) return;
      clearTimeout(timer);
      resolve({ port: message.port, token });
    });
    worker.once('error', (error) => {
      clearTimeout(timer);
      studioSession = undefined;
      reject(error);
    });
    worker.once('exit', (code) => {
      clearTimeout(timer);
      studioSession = undefined;
      reject(new Error(`Trình dựng đã dừng (mã ${code})`));
    });
  });
  return studioSession;
}

function kill(child) {
  if (!child.pid) return Promise.resolve();
  if (process.platform === 'win32') {
    return new Promise((resolve) => {
      execFile(
        'taskkill.exe',
        ['/PID', String(child.pid), '/T', '/F'],
        { windowsHide: true, timeout: 10000 },
        () => resolve(),
      );
    });
  }
  child.kill();
  return Promise.resolve();
}

export async function stopStudio() {
  stopping = true;
  await Promise.all([...processes].map(kill));
}

function runEdit(input, progress) {
  return new Promise((resolve, reject) => {
    const child = track(
      spawn(node, [path.join(studio, 'lib', 'tao-video.mjs'), 'tich-hop', input], {
        cwd: studio,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    );
    let stderr = '';
    let pending = '';
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      kill(child);
    }, 90 * 60000);
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      const lines = (pending + chunk).split(/\r?\n/);
      pending = lines.pop().slice(-4096);
      for (const line of lines) {
        const step = /^\[tich-hop\] (.+)$/.exec(line)?.[1];
        if (step) progress(step);
      }
    });
    child.stderr.setEncoding('utf8').on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-16000);
    });
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('close', (code) => {
      clearTimeout(timeout);
      if (timedOut) return reject(new Error('Dựng hoặc xuất video quá thời gian chờ'));
      if (code === 0) return resolve();
      const message = stderr
        .split(/\r?\n/)
        .findLast((line) => line.includes('LỖI:'))
        ?.split('LỖI: ')[1];
      reject(new Error(message?.slice(0, 500) || `Trình dựng dừng (mã ${code})`));
    });
  });
}

export function studioProject(id) {
  const project = `tich-hop-${id}`;
  return existsSync(path.join(studio, 'du-an', project + '.json')) ? project : '';
}

async function copyFileAtomic(source, destination) {
  const partial = destination + '.part';
  try {
    await fs.copyFile(source, partial);
    await fs.rename(partial, destination);
  } finally {
    await fs.rm(partial, { force: true });
  }
}

async function ghiNhoBanDung(project, suKien) {
  const file = path.join(studio, 'du-an', project + '.json');
  if (!existsSync(file)) return;
  try {
    const model = JSON.parse(await fs.readFile(file, 'utf8'));
    const form = model.aiForm || {};
    const { chonHienTai } = (await import('../../studio/ma-nguon/app/lib/dung-ke-hoach.js'))
      .default;
    const { port, token } = await openStudio(portApp);
    const response = await fetch(`http://127.0.0.1:${port}/api/tro-ly/hoc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: `ldh_studio_${port}=${token}` },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        shop: form.phong_cach || form.shop || 'chung',
        su_kien: suKien,
        du_lieu: {
          du_an: project,
          nganh: form.nganh_hang,
          muc_tieu: form.muc_tieu,
          bo: model.aiBoPhongCach?.id,
          ten_bo: model.aiBoPhongCach?.ten,
          gu_dung: chonHienTai(model),
        },
      }),
    });
    if (!response.ok || !(await response.json()).ok) throw new Error('Không lưu được phong cách');
  } catch (error) {
    console.warn('[trình dựng] ' + error.message);
  }
}

export async function editAndExport({
  id,
  sources,
  dir,
  output,
  provider,
  name,
  shop,
  industry,
  notes,
  progress,
}) {
  if (stopping) throw new Error('Ứng dụng đang thoát');
  const media = path.join(studio, 'media');
  const exported = path.join(studio, 'xuat', `tich-hop-${id}.mp4`);
  const project = `tich-hop-${id}`;
  await fs.mkdir(media, { recursive: true });
  const files = [];
  for (const [index, source] of sources.entries()) {
    progress(`Đưa clip ${index + 1}/${sources.length} vào trình dựng`);
    const filename = `nguon-${source.id}${path.extname(source.file).toLowerCase()}`;
    const destination = path.join(media, filename);
    const stat = await fs.stat(source.file).catch(() => null);
    if (!stat?.isFile() || !stat.size) throw new Error(`Không đọc được clip nguồn ${index + 1}`);
    if ((await fs.stat(destination).catch(() => null))?.size !== stat.size)
      await copyFileAtomic(source.file, destination);
    files.push({ name: filename, kind: 'video' });
  }
  const input = path.join(dir, 'dung-tich-hop.json');
  await fs.writeFile(
    input,
    JSON.stringify({ files, name, shop, industry, notes, provider, exported, project }),
  );
  if (stopping) throw new Error('Ứng dụng đang thoát');
  try {
    await runEdit(input, progress);
  } catch (error) {
    if (!stopping) await ghiNhoBanDung(project, 'da_dung');
    throw error;
  }
  const stat = await fs.stat(exported);
  if (!stat.isFile() || !stat.size) throw new Error('Trình dựng chưa xuất được MP4');
  progress('Đưa MP4 về thư viện đăng');
  await copyFileAtomic(exported, output);
  await ghiNhoBanDung(project, 'da_xuat_tu_dong');
  return stat.size;
}
