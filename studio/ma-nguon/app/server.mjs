#!/usr/bin/env node
/* Dinh Hung Luu - máy chủ trên máy (Node). Thay server.ps1 cũ (PowerShell làm từng việc một nên hay đứng hình).
   - Mọi việc nặng (ffprobe, whisper, render, Claude...) chạy nền, không chặn trang.
   - Thông tin media (độ dài, có tiếng) lưu sẵn ở build/media-cache.json: mở danh sách media tức thì.
   - Bản xem trước nhẹ (proxy 540p, như CapCut): build/proxy/<tên>.mp4, tự tạo khi thêm clip. /xem/<tên> trả bản nhẹ nếu có
     (/xem/<tên>?goc=1: luôn bản gốc), xuất video vẫn dùng clip gốc trong media/.
   node server.mjs [--port 8765] [--open] [--restart] */
import http from 'http';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import os from 'os';
import { spawn, spawnSync, execFile } from 'child_process';
import { fileURLToPath } from 'url';
import * as SoTay from './lib/so-tay.mjs';
import * as Shotcraft from './lib/shotcraft.mjs';
import { veThungRac } from './lib/thung-rac.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MEDIA = path.join(ROOT, 'media'), OUT = path.join(ROOT, 'xuat'), BUILD = path.join(ROOT, 'build');
const PROJ = path.join(ROOT, 'du-an'), TRASH = path.join(BUILD, 'du-an-da-xoa'), PROXY = path.join(BUILD, 'proxy');
const TOOLS = path.resolve(ROOT, '..', 'tools');
const NODE = process.execPath, CLI = path.join(ROOT, 'lib', 'tao-video.mjs');
for (const d of [MEDIA, OUT, BUILD, PROJ, PROXY]) fs.mkdirSync(d, { recursive: true });
/* 📁 Thư mục xuất mặc định (⚙ Cài đặt, chủ shop 18/11): cai-dat.json xuat_thu_muc; trống = app\xuat như trước.
   Thư mục đã chọn không còn / không ghi được thì video vẫn ra app\xuat và báo (quay_ve). Đọc lại mỗi lần, không cần khởi động lại. */
const ghiDuoc = d => { try { if (!fs.statSync(d).isDirectory()) return false; const f = path.join(d, `.atd-thu-ghi-${process.pid}`); fs.writeFileSync(f, ''); fs.rmSync(f, { force: true }); return true; } catch { return false; } };
function thuMucXuat() {
  const chon = String(readJson(path.join(ROOT, 'cai-dat.json'), {}).xuat_thu_muc || '').trim();
  if (!chon) return { dir: OUT, chon: '' };
  return ghiDuoc(chon) ? { dir: chon, chon } : { dir: OUT, chon, quay_ve: true };
}
const THIET_BI = ['tu_dong', 'gpu', 'cpu'];   // ⚙ Chạy trên: cai-dat.json ai_may_thiet_bi (lib\ai-may.mjs đọc)
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
let PORT = +arg('--port', 8765);
const HOST_TOKEN = process.env.LDH_STUDIO_TOKEN;
const PARENT_PORT = Number(process.env.LDH_STUDIO_PARENT_PORT);
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];
process.env.ATD_STUDIO_PORT = String(PORT);

function findTool(name) {
  const stack = [TOOLS];
  while (stack.length) {
    const d = stack.pop(); let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) { const p = path.join(d, e.name); if (e.isFile() && e.name.toLowerCase() === name) return p; if (e.isDirectory() && !/node_modules|python|whisper\.cpp\\models/i.test(p)) stack.push(p); }
  }
  return name.replace('.exe', '');
}
const WIN = process.platform === 'win32', exe = n => WIN ? n + '.exe' : n;   // Mac: công cụ không có đuôi .exe
const FFMPEG = findTool(exe('ffmpeg')), FFPROBE = path.join(path.dirname(FFMPEG), exe('ffprobe'));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.flac': 'audio/flac' };
const mime = p => MIME[path.extname(p).toLowerCase()] || 'application/octet-stream';
const kindOf = n => /\.(mp4|mov|webm|mkv|m4v)$/i.test(n) ? 'video' : /\.(png|jpe?g|webp)$/i.test(n) ? 'image' : /\.(mp3|m4a|wav|aac|ogg)$/i.test(n) ? 'audio' : '';
function safeName(n) {
  n = path.basename(String(n || '')).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  if (!n || n === '.' || n === '..') throw new Error('Ten file khong hop le');
  return n;
}
const projId = id => String(id || '').replace(/[^\w-]/g, '');
const projPath = id => { const i = projId(id); return i ? path.join(PROJ, i + '.json') : null; };
const stamp = () => { const d = new Date(), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
const newProjId = () => `da-${stamp()}-${Math.floor(Math.random() * 1000)}`;
const rid = (n = 8) => crypto.randomBytes(8).toString('hex').slice(0, n);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return d; } };

// ---------- trả lời ----------
function sendJson(res, obj, status = 200) {
  const b = Buffer.from(JSON.stringify(obj ?? []));
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store' }); res.end(b);
}
function sendText(res, text, type = 'application/json; charset=utf-8', status = 200) {
  const b = Buffer.from(String(text)); res.writeHead(status, { 'Content-Type': type, 'Content-Length': b.length, 'Cache-Control': 'no-store' }); res.end(b);
}
// File có hỗ trợ Range (tua video)
function sendFile(req, res, p, { cache = 'no-cache' } = {}) {
  let st; try { st = fs.statSync(p); if (!st.isFile()) throw 0; } catch { return sendJson(res, { ok: false, error: 'Khong co file' }, 404); }
  const len = st.size, h = { 'Content-Type': mime(p), 'Accept-Ranges': 'bytes', 'Cache-Control': cache };
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  let start = 0, end = len - 1, code = 200;
  if (m) {
    if (m[1]) { start = +m[1]; end = m[2] ? +m[2] : Math.min(len - 1, start + 8 * 1048576 - 1); } else if (m[2]) start = Math.max(0, len - +m[2]);
    if (end >= len) end = len - 1;
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${len}` }); return res.end(); }
    code = 206; h['Content-Range'] = `bytes ${start}-${end}/${len}`;
  }
  h['Content-Length'] = end - start + 1;
  res.writeHead(code, h);
  const s = fs.createReadStream(p, { start, end }); s.pipe(res);
  s.on('error', () => res.destroy()); res.on('close', () => s.destroy());
}
function serveFrom(req, res, dir, name) { let n; try { n = safeName(decodeURIComponent(name)); } catch { return sendJson(res, { ok: false, error: 'Ten file khong hop le' }, 400); } sendFile(req, res, path.join(dir, n)); }
const readBody = req => new Promise((ok, no) => { const a = []; req.on('data', c => a.push(c)); req.on('end', () => ok(Buffer.concat(a).toString('utf8').replace(/^﻿/, ''))); req.on('error', no); });

// ---------- chạy lệnh ----------
const run = (exe, args, opt = {}) => new Promise(ok => execFile(exe, args, Object.assign({ cwd: ROOT, windowsHide: true, maxBuffer: 64 * 1048576, encoding: 'utf8' }, opt), (err, out, errOut) => ok({ code: err ? (err.code ?? 1) : 0, out: out || '', err: errOut || '' })));
// 🛠 việc hệ thống Windows (ứng dụng trong Start, chụp cửa sổ, chọn thư mục, mở / đóng cửa sổ lệnh) qua app\bin\LDH-he-thong.exe (C#, dong-goi\he-thong),
// thay cho PowerShell từ 24/11/2026 (chủ shop: phần mềm diệt virus chặn / báo PowerShell chạy ẩn, nhất là lệnh mã hoá)
const HE_THONG = path.join(ROOT, 'bin', 'LDH-he-thong.exe');
// 📂 file vừa chọn trong hộp chọn video / ảnh (/api/chon-clip): mã lượt chọn → đường dẫn, để chỉ chép đúng file khách vừa chọn (giữ 1 giờ)
const CHON_CLIP = new Map();
// npm của bộ Node đi kèm Studio (tools\node): cài gói -g vào chính thư mục đó; PATH có thư mục node để script của gói tìm thấy node
const NPM_CLI = path.join(path.dirname(NODE), 'node_modules', 'npm', 'bin', 'npm-cli.js');
const coPathNode = env => { const k = Object.keys(env).find(x => x.toUpperCase() === 'PATH') || 'PATH'; return Object.assign({}, env, { [k]: path.dirname(NODE) + path.delimiter + (env[k] || '') }); };
// mở file .bat trong cửa sổ lệnh riêng, biết pid + lúc bắt đầu để sau đóng đúng cửa sổ; không mở được thì mở như cũ bằng start (không biết pid, khách tự đóng)
async function moCuaSoLenh(bat) {
  const r = await run(HE_THONG, ['mo-cua-so', bat]);
  const [pid, moc] = r.out.trim().split(/\s+/), so = parseInt(pid, 10);
  if (so > 0 && moc) return { pid: so, moc };
  spawn('cmd.exe', ['/c', 'start', '""', bat], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  return null;
}
async function nodeJson(args) {
  const r = await run(NODE, [CLI, ...args]);
  const line = r.out.split(/\r?\n/).map(s => s.trim()).filter(s => s.startsWith('{') || s.startsWith('[')).pop();
  return line || JSON.stringify({ ok: false, error: (r.err || 'Lỗi gọi lệnh').slice(0, 300) });
}
// cửa sổ đăng nhập Claude đang mở (/api/claude/login): pid cmd chạy dang-nhap-claude.bat + tài khoản lúc bấm.
// /api/claude thấy đã đăng nhập (tài khoản mới) thì máy tự đóng cửa sổ đó, khách không phải tắt tay
let dnClaude = null;
const TIEU_DE_DN = 'Dang nhap Claude - Dinh Hung Luu';   // Mac: tiêu đề cửa sổ Terminal đăng nhập (để tìm đúng cửa sổ mà đóng)
// cửa sổ `claude` để khách tự đồng ý điều khoản mới (/api/claude/dieu-khoan): tiêu đề làm lời nhắc luôn hiện (claude không đổi tiêu đề nhờ
// CLAUDE_CODE_DISABLE_TERMINAL_TITLE); /api/claude/thu thấy chạy được thì máy tự đóng cửa sổ này
let dkClaude = null;
/* ✦ tải Codex (công cụ chính hãng của OpenAI cho cách nối Gói ChatGPT) chạy ngầm khi khách bấm thẻ ChatGPT mà máy chưa có. Windows: gói npm chính hãng
   @openai/codex cài bằng Node đi kèm Studio vào tools\node (lib\ai-chatgpt.mjs timCodex tìm codex.cmd ở đó), không qua PowerShell (24/11/2026: bỏ
   trình cài PowerShell tải từ mạng, phần mềm diệt virus chặn); Mac: trình cài của OpenAI (curl …/install.sh | sh). CODEX_NON_INTERACTIVE=1 để không hỏi gì.
   caiGpt: {dang, bat_dau, xong, ma (0 = xong), loi} của lượt tải gần nhất; GET /api/chatgpt trả kèm để giao diện hiện tiến độ */
let caiGpt = null;
function caiCodexNgam() {
  if (caiGpt && caiGpt.dang) return caiGpt;
  const st = caiGpt = { dang: true, bat_dau: Date.now(), xong: 0, ma: null, loi: '' };
  const env = Object.assign({}, process.env, { CODEX_NON_INTERACTIVE: '1' });
  let duoi = '';
  const xong = (ma, e) => {
    if (!st.dang) return;
    Object.assign(st, { dang: false, xong: Date.now(), ma, loi: ma === 0 ? '' : String(e ? (e.message || e) : duoi.trim().split(/\r?\n/).slice(-3).join(' · ')).slice(0, 300) || 'Tải Codex không thành công' });
  };
  let p;
  try {
    p = WIN ? spawn(NODE, [NPM_CLI, 'install', '-g', '@openai/codex', '--no-fund', '--no-audit'], { env: coPathNode(env), windowsHide: true })
      : spawn('/bin/sh', ['-c', 'curl -fsSL https://chatgpt.com/codex/install.sh | sh'], { env });
  } catch (e) { xong(-1, e); return st; }
  const ghi = d => { duoi = (duoi + d).slice(-2000); };
  p.stdout.on('data', ghi); p.stderr.on('data', ghi);
  p.on('error', e => xong(-1, e)); p.on('close', c => xong(c, null));
  setTimeout(() => { if (st.dang) { try { p.kill(); } catch {} xong(-2, new Error('Tải Codex quá 10 phút, kiểm tra mạng rồi bấm lại')); } }, 10 * 60e3).unref();
  return st;
}
/* 🔑 đăng nhập ChatGPT chạy ngầm (chủ shop 18/11: "để hiện đăng nhập ở chatgpt codex"): chạy `codex login` ẩn, Codex tự mở trình duyệt tới trang
   đăng nhập của OpenAI và chờ trang đó gọi về máy (localhost:1455). Khách tự đăng nhập trên trang của OpenAI; app không đọc gì của lượt đăng nhập
   ngoài đường link trang đăng nhập Codex in ra (để hiện nút "mở lại trang" khi trình duyệt không tự mở). Bấm lại thì bỏ lượt cũ, mở lượt mới */
let dnGpt = null, dnGptProc = null;
function dangNhapCodexNgam(cli) {
  if (dnGptProc) { try { dnGptProc.kill(); } catch {} dnGptProc = null; }
  const st = dnGpt = { dang: true, bat_dau: Date.now(), xong: 0, ma: null, loi: '', url: '' };
  let duoi = '', p;
  const xong = (ma, e) => {
    if (!st.dang) return;
    Object.assign(st, { dang: false, xong: Date.now(), ma, loi: ma === 0 ? '' : String(e ? (e.message || e) : duoi.replace(/https?:\/\/\S+/g, '').trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' · ')).slice(0, 300) || 'Chưa đăng nhập được' });
    if (dnGptProc === p) dnGptProc = null;
  };
  try {
    const vo = /\.(cmd|bat)$/i.test(cli);
    p = dnGptProc = spawn(vo ? `"${cli}"` : cli, ['login'], { windowsHide: true, shell: vo, env: Object.assign({}, process.env, { NO_COLOR: '1' }) });
  } catch (e) { xong(-1, e); return st; }
  const ghi = d => { duoi = (duoi + d).slice(-4000); const m = duoi.match(/https:\/\/auth\.openai\.com\/\S+/); if (m && !st.url) st.url = m[0]; };
  p.stdout.on('data', ghi); p.stderr.on('data', ghi);
  p.on('error', e => xong(-1, e)); p.on('close', c => xong(c, null));
  setTimeout(() => { if (st.dang) { try { p.kill(); } catch {} xong(-2, new Error('Quá 15 phút chưa đăng nhập xong, bấm đăng nhập lại')); } }, 15 * 60e3).unref();
  return st;
}
const TIEU_DE_DK = 'Bam ENTER de qua tung buoc - Den bang Accept terms: chon 1 dong roi ENTER - Dinh Hung Luu';
// chỉ đóng đúng cửa sổ của mình (pid có thể đã bị tiến trình khác dùng lại): LDH-he-thong.exe so lúc bắt đầu của pid rồi mới đóng cả cây.
// Mac: dừng tiến trình trong cửa sổ trước (claude đang chạy thì Terminal hỏi lại khi đóng), rồi đóng cửa sổ theo tiêu đề
const dongCuaSoDangNhap = dn => {
  if (dn.mac) {
    const dongMac = () => spawn('osascript', ['-e', `tell application "Terminal" to close (every window whose name contains "${dn.tieuDe || TIEU_DE_DN}")`], { stdio: 'ignore' }).unref();
    let pid = 0; try { pid = parseInt(fs.readFileSync(dn.pidFile, 'utf8'), 10); } catch {}
    if (dn.pidFile && pid > 0) { spawn('pkill', ['-TERM', '-P', String(pid)], { stdio: 'ignore' }).unref(); setTimeout(dongMac, 1500); return; }
    return dongMac();
  }
  const pid = dn.pid;
  if (Number.isInteger(pid) && pid > 0 && dn.moc) execFile(HE_THONG, ['dong-cua-so', String(pid), String(dn.moc)], { windowsHide: true }, () => {});
};

// ---------- việc chạy nền ----------
const JOBS = new Map();
const RAW = new Set(['transcribe', 'tts', 'viet', 'dang', 'tu-edit', 'live']);
function startJob(kind, args, result) {
  const id = rid(10), out = path.join(BUILD, `job-${id}.out.txt`), err = path.join(BUILD, `job-${id}.err.txt`);
  const fo = fs.openSync(out, 'w'), fe = fs.openSync(err, 'w');
  const p = spawn(NODE, [CLI, ...args], { cwd: ROOT, windowsHide: true, stdio: ['ignore', fo, fe] });
  fs.closeSync(fo); fs.closeSync(fe);
  const j = { p, out, err, kind, result, exit: null };
  p.on('exit', c => { j.exit = c ?? 1; }); p.on('error', e => { j.exit = 1; fs.appendFileSync(err, String(e)); });
  JOBS.set(id, j);
  return id;
}
const tail = (f, n) => { try { const t = fs.readFileSync(f, 'utf8').replace(/\s+$/, '').split(/\r?\n/); return t.slice(-n).join('\n'); } catch { return ''; } };
/* Câu lỗi của 1 việc nền cho khách đọc (27/11/2026: khách báo "xuất video lỗi" mà bảng chỉ hiện "Lỗi:" trống hoặc mấy dòng "at file:///…").
   Ưu tiên dòng "[tao-video] LỖI: …" lệnh tự in; không có (lệnh chết giữa chừng, không kịp in gì) thì nói theo mã thoát. */
function loiJob(j) {
  let t = ''; try { t = fs.readFileSync(j.err, 'utf8'); } catch {}
  const dong = t.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const i = dong.map(s => s.startsWith('[tao-video] LỖI:')).lastIndexOf(true);
  if (i >= 0) return dong.slice(i).filter(s => !/^at /.test(s)).slice(0, 4).join(' ');
  const viec = j.kind === 'render' ? 'Xuất video' : j.kind === 'transcribe' ? 'Nghe giọng nói' : 'Việc này';
  const goc = dong.filter(s => !/^at |^node:|^\^+$|^Node\.js v/.test(s)).slice(-2).join(' · ').slice(-240), ma = j.exit;
  if (/ENOSPC|no space left/i.test(t)) return `Ổ đĩa đầy, không đủ chỗ để làm tiếp. Xóa bớt file cho trống vài GB rồi thử lại (${goc})`;
  if (/out of memory|heap limit|Allocation failed/i.test(t) || ma === 134 || ma === 137) return `${viec} dừng vì máy thiếu bộ nhớ (RAM). Đóng bớt ứng dụng / tab trình duyệt rồi thử lại (mã ${ma})`;
  if (/Cannot find (module|package)|ERR_MODULE_NOT_FOUND|SyntaxError/.test(t)) return `Bản Dinh Hung Luu trên máy thiếu hoặc hỏng file (cập nhật chưa trọn?). Chạy lại ${WIN ? 'file Setup Dinh Hung Luu' : 'bộ cài Dinh Hung Luu cho Mac'} khi máy có mạng rồi thử lại (${goc})`;
  if (!goc) return `${viec} bị dừng đột ngột (mã ${ma}), không kịp ghi lỗi: thường do máy quá tải, hết bộ nhớ, hoặc phần mềm diệt virus tắt tiến trình. Đóng bớt ứng dụng rồi thử lại; vẫn lỗi thì chụp màn hình gửi người hỗ trợ`;
  return `${viec} bị lỗi (mã ${ma}): ${goc}. Thử lại 1 lần; vẫn lỗi thì chụp màn hình gửi người hỗ trợ`;
}
function jobStatus(id) {
  const j = JOBS.get(id);
  if (!j) return { ok: false, error: 'Khong co viec nay' };
  const log = tail(j.out, 3);
  if (j.huy) return { ok: true, state: 'cancelled', log };
  if (j.exit === null) return { ok: true, state: 'running', log };
  if (j.exit !== 0) return { ok: true, state: 'error', error: loiJob(j), log };
  let result = j.result;
  if (RAW.has(j.kind)) { try { result = fs.readFileSync(j.result, 'utf8'); } catch { result = null; } }
  return { ok: true, state: 'done', result, log };
}
const killTree = pid => new Promise(ok => {
  if (WIN) return execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => ok());
  // Mac: đóng cả cây tiến trình (con, cháu: ffmpeg, Chrome của HyperFrames…), cháu trước rồi tới cha
  execFile('ps', ['-A', '-o', 'pid=,ppid='], (e, out) => {
    const con = {}; String(out || '').split('\n').forEach(l => { const [a, b] = l.trim().split(/\s+/).map(Number); if (a && b) (con[b] = con[b] || []).push(a); });
    const ds = [], hang = [pid]; while (hang.length) { const x = hang.shift(); ds.push(x); (con[x] || []).forEach(c => hang.push(c)); }
    ds.reverse().forEach(x => { try { process.kill(x, 'SIGKILL'); } catch {} }); ok();
  });
});
function jobFiles(prefix) { const s = rid(8); return { inp: path.join(BUILD, `${prefix}-${s}.in.json`), res: path.join(BUILD, `${prefix}-${s}.json`) }; }

// ---------- thông tin media (lưu sẵn) + bản xem trước nhẹ ----------
const CACHE_F = path.join(BUILD, 'media-cache.json');
let CACHE = readJson(CACHE_F, {});
let saveT = null;
const saveCache = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(CACHE_F, JSON.stringify(CACHE), () => {}), 500); };
const probing = new Map();
/* Máy không khởi động nổi ffprobe (execFile trả mã lỗi dạng chữ: ENOENT = chưa có FFmpeg, EACCES / EPERM / UNKNOWN = bị chặn):
   trước đây clip im lặng hiện 00:00.0 (chủ shop báo 17/11, máy cài đứt bước FFmpeg). Giờ ghi lại mã để /api/ffmpeg báo rõ,
   và không lưu độ dài 0 vào cache (cài lại FFmpeg xong là tự đo lại). */
let ffLoi = '';
const ffKhongChay = r => typeof r.code === 'string' && /^E[A-Z]+$|^UNKNOWN$/.test(r.code);
async function kiemFfmpeg() {
  const r = await run(FFPROBE, ['-version']);
  ffLoi = ffKhongChay(r) ? r.code : r.code === 0 ? '' : 'LOI_' + r.code;
  return ffLoi;
}
function probe(f, key) {
  if (probing.has(key)) return probing.get(key);
  const pr = run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height:stream_tags=rotate:stream_side_data=rotation', '-of', 'json', f]).then(r => {
    probing.delete(key);
    if (ffKhongChay(r)) { ffLoi = r.code; return { duration: 0, hasAudio: false, w: 0, h: 0 }; }
    let j = {}; try { j = JSON.parse(r.out); } catch {}
    const v = (j.streams || []).find(s => s.codec_type === 'video') || {};
    // video quay dọc trên điện thoại hay lưu khung ngang + cờ xoay 90°: đổi lại rộng / cao theo hình thật khi xem
    const xoay = Math.abs(+((v.tags || {}).rotate || ((v.side_data_list || []).find(d => d.rotation != null) || {}).rotation || 0)) % 180 === 90;
    CACHE[key] = { duration: +((j.format || {}).duration) || 0, hasAudio: (j.streams || []).some(s => s.codec_type === 'audio'), w: (xoay ? v.height : v.width) || 0, h: (xoay ? v.width : v.height) || 0, v: 2 };
    saveCache(); return CACHE[key];
  });
  probing.set(key, pr); return pr;
}
async function listMedia() {
  const ents = await fsp.readdir(MEDIA, { withFileTypes: true });
  const files = [];
  for (const e of ents) {
    if (!e.isFile()) continue; const kind = kindOf(e.name); if (!kind) continue;
    const st = await fsp.stat(path.join(MEDIA, e.name));
    files.push({ name: e.name, size: st.size, mtime: st.mtimeMs, kind, key: `${e.name}|${st.size}|${Math.round(st.mtimeMs)}` });
  }
  files.sort((a, b) => b.mtime - a.mtime);
  // đọc thông tin file mới song song (4 file một lúc)
  // v: 2 = đã có rộng / cao thật (tính cả cờ xoay); ảnh cũng đo để biết ảnh ngang / dọc
  const need = files.filter(f => !(CACHE[f.key] && CACHE[f.key].v === 2));
  for (let i = 0; i < need.length; i += 4) await Promise.all(need.slice(i, i + 4).map(f => probe(path.join(MEDIA, f.name), f.key)));
  const out = files.map(f => {
    const c = CACHE[f.key] || { duration: 0, hasAudio: false };
    const o = { name: f.name, size: f.size, kind: f.kind, duration: f.kind === 'image' ? 0 : c.duration, hasAudio: f.kind === 'image' ? false : c.hasAudio, w: c.w || 0, h: c.h || 0 };
    if (f.kind === 'video') {
      const dang = () => PQ.includes(f.name) || proxyBusy === f.name ? 'dang' : '';
      o.proxy = proxyReady(f) ? 'ok' : dang();
      if (!o.proxy) { queueProxy(f.name, Math.min(o.w || 0, o.h || 0)); o.proxy = dang(); }
    }
    return o;
  });
  return out;
}
// proxy: cạnh ngắn 540, khung khóa 0.5 giây (tua nhanh), nhẹ ~10 lần
const proxyFile = n => path.join(PROXY, n.replace(/[^\w.\-]+/g, '_') + '.mp4');
function proxyReady(f) { try { const st = fs.statSync(proxyFile(f.name)); return st.mtimeMs >= f.mtime && st.size > 1000; } catch { return false; } }
const PQ = [], KHONG_PROXY = new Set(), XET_KHOA = new Set(); let proxyBusy = null, proxyProc = null;
// canhNgan: cạnh ngắn của clip (px, 0 = chưa biết)
function queueProxy(name, canhNgan) {
  if (proxyBusy === name || PQ.includes(name) || KHONG_PROXY.has(name)) return;
  if (/-tach-nen-\d+-\d+\.webm$/i.test(name)) return;   // 👤 video đã tách nền: nền trong suốt (VP9 alpha), bản nhẹ H.264 sẽ mất trong suốt
  let st; try { st = fs.statSync(path.join(MEDIA, name)); } catch { return; }
  // clip nhỏ mà đã nhẹ (cạnh ngắn ≤ 720, vd video Zalo / TikTok tải về): xem thẳng bản gốc, TRỪ KHI khung khóa thưa
  // (vd 5 giây 1 khung khóa: mỗi lần tua mất ~0,3 giây, kéo / phát bị khựng) thì vẫn làm bản nhẹ. Xét lúc tới lượt. Clip nhỏ mà nét (4K vài giây) luôn làm
  if (st.size < 6 * 1048576 && (!canhNgan || canhNgan <= 720)) XET_KHOA.add(name);
  PQ.push(name); pumpProxy();
}
// khoảng cách lớn nhất giữa 2 khung khóa trong 12 giây đầu (chỉ đọc khung khóa, nhanh) có quá 1,2 giây không
async function khungKhoaThua(src, dai) {
  const r = await run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-skip_frame', 'nokey', '-show_entries', 'frame=pts_time', '-read_intervals', '%+12', '-of', 'csv=p=0', src]);
  const k = r.out.split(/\r?\n/).map(s => parseFloat(s)).filter(Number.isFinite);
  if (!k.length) return false;
  k.push(Math.min(dai || 12, 12));
  let lon = 0; for (let i = 1; i < k.length; i++) lon = Math.max(lon, k[i] - k[i - 1]);
  return lon > 1.2;
}
async function pumpProxy() {
  if (proxyBusy || !PQ.length) return;
  const name = PQ.shift(); proxyBusy = name;
  const src = path.join(MEDIA, name), dst = proxyFile(name), tmp = dst + '.tmp.mp4';
  const boQua = () => { KHONG_PROXY.add(name); proxyBusy = null; pumpProxy(); };
  // video live dài (trên 20 phút) chỉ dùng để tách highlight, không đặt lên timeline: không tốn máy làm bản xem trước
  // (đọc bằng lệnh chạy nền: máy chủ không đứng lại, khung xem đang phát vẫn lấy được video)
  const dai = parseFloat((await run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src])).out) || 0;
  if (dai > 1200) return boQua();
  if (XET_KHOA.delete(name) && !(await khungKhoaThua(src, dai))) return boQua();
  // cạnh ngắn 540 (clip nhỏ hơn thì giữ nguyên cỡ, không phóng to cho nặng thêm)
  const p = spawn(FFMPEG, ['-y', '-v', 'error', '-i', src, '-vf', "scale='if(gt(iw,ih),-2,min(540,iw))':'if(gt(iw,ih),min(540,ih),-2)',fps=30", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
    '-g', '15', '-keyint_min', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', tmp], { windowsHide: true, stdio: 'ignore' });
  try { require_os().setPriority(p.pid, 10); } catch {}
  proxyProc = p;
  p.on('exit', c => { try { if (c === 0) fs.renameSync(tmp, dst); else fs.rmSync(tmp, { force: true }); } catch {} proxyBusy = proxyProc = null; pumpProxy(); });
  p.on('error', () => { proxyBusy = proxyProc = null; pumpProxy(); });
}
let _os = null; function require_os() { return _os; }
import('os').then(m => { _os = m.default || m; });

/* ⬇ Xuất video như CapCut (chủ shop 24/11): tên file, thư mục lưu, video (độ phân giải, tốc độ bit, bộ mã hoá, định dạng, fps), âm thanh / GIF / phụ đề riêng.
   lib/xuat-tuy-chon.mjs chỉ nạp khi khách chọn khác mặc định; mặc định (video MP4 · H.264 · 1080p · 30 fps) thì xuất y như trước.
   Lựa chọn lần xuất gần nhất nhớ ở cai-dat.json xuat_lua_chon (tên file không nhớ: mỗi video 1 tên; thư mục là xuat_thu_muc của ⚙ Cài đặt) */
const napXuat = () => import('./lib/xuat-tuy-chon.mjs');
const XUAT_MAC_DINH = { video: true, dinh_dang: 'mp4', ma_hoa: 'h264', phan_giai: '1080p', fps: 30, bit: 'de_xuat', am_thanh: false, am_dang: 'mp3', gif: false, gif_co: '320p', phu_de: false, phu_de_dang: 'srt' };
// tên file khách gõ: bỏ ký tự Windows cấm, đuôi gõ kèm, dấu chấm / cách ở 2 đầu, tên thiết bị của Windows (CON, NUL, COM1…);
// '%' đổi sang '％' (đường /xuat/ giải mã tên 2 lần, '%' làm hỏng link xem / tải)
function tenXuat(t) {
  let s = String(t || '').normalize('NFC').replace(/[<>:"/\\|?*\x00-\x1f\x7f]+/g, ' ').replace(/%/g, '％').replace(/\s+/g, ' ').trim()
    .replace(/\.(mp4|mov|webm|m4v|mkv|mp3|wav|m4a|flac|gif|srt|txt)$/i, '').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80).replace(/[. ]+$/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s += '_';
  return s;
}
// tên (không đuôi) chưa có file nào trùng với mọi đuôi sẽ xuất, kể cả việc xuất đang chạy (chưa ghi file): trùng thì thêm " (2)", " (3)"…, không ghi đè
function tenRanh(dir, goc, duoi) {
  const giu = new Set([...JOBS.values()].filter(j => j.kind === 'render' && j.exit === null && !j.huy && j.result && j.result.thu_muc === dir).map(j => path.parse(String(j.result.file)).name.toLowerCase()));
  let t = goc;
  for (let k = 2; giu.has(t.toLowerCase()) || duoi.some(d => fs.existsSync(path.join(dir, t + d))); k++) t = `${goc} (${k})`;
  return t;
}
function luuLuaChon(o) {
  const f = path.join(ROOT, 'cai-dat.json'), s = readJson(f, {});
  if (JSON.stringify(s.xuat_lua_chon) === JSON.stringify(o)) return;
  s.xuat_lua_chon = o; fs.writeFileSync(f, JSON.stringify(s, null, 1));
}

// 🖥 ứng dụng AI cài trên máy khách (chủ shop 19/11: "nếu có cài bản desktop rồi thì ưu tiên"): ✦ Viết bằng AI của bạn mở ứng dụng thay cho trang web.
// Windows: ứng dụng trong Start như Get-StartApps (LDH-he-thong.exe ung-dung, không qua PowerShell: tên + AppID: app Store, app cài thường, cả trang web
// đã cài thành ứng dụng), mở bằng explorer shell:AppsFolder\AppID; Mac: /Applications.
// Copilot chỉ nhận app Microsoft.Copilot (app "Copilot" của Microsoft 365 trùng tên nhưng không phải khung chat). Nhớ 5 phút: {id: AppID | đường dẫn .app}
const AI_MAY_TINH = { claude: [/^Claude$/i], chatgpt: [/^ChatGPT$/i], gemini: [/^(Google )?Gemini$/i], meta: [/^Meta AI$/i], grok: [/^Grok$/i],
  copilot: [/^(Microsoft )?Copilot$/i, /^Microsoft\.Copilot_/], deepseek: [/^DeepSeek$/i] };
const AI_MAC = { claude: ['Claude'], chatgpt: ['ChatGPT'], gemini: ['Gemini'], meta: ['Meta AI'], grok: ['Grok'], copilot: ['Copilot', 'Microsoft Copilot'], deepseek: ['DeepSeek'] };
let aiMtNho = null;
async function aiMayTinh() {
  if (aiMtNho && Date.now() - aiMtNho.t < 300e3) return aiMtNho.co;
  const co = {};
  if (WIN) {
    const r = await run(HE_THONG, ['ung-dung'], { timeout: 20000 });
    for (const dong of r.out.split(/\r?\n/)) {
      const [ten = '', id = ''] = dong.split('\t').map(x => x.trim()); if (!ten || !id) continue;
      for (const [k, [reTen, reId]] of Object.entries(AI_MAY_TINH)) if (!co[k] && reTen.test(ten) && (!reId || reId.test(id))) co[k] = id;
    }
  } else {
    for (const [k, ds] of Object.entries(AI_MAC)) for (const t of ds) for (const d of ['/Applications', path.join(process.env.HOME || '', 'Applications')]) {
      const f = path.join(d, t + '.app'); if (!co[k] && fs.existsSync(f)) co[k] = f;
    }
  }
  aiMtNho = { t: Date.now(), co };
  return co;
}

// ---------- phiên bản trang (cửa sổ cũ tự đề nghị tải lại) ----------
function pageVer() {
  let m = 0;
  try { m = fs.statSync(path.join(ROOT, 'index.html')).mtimeMs; for (const f of fs.readdirSync(path.join(ROOT, 'lib'))) if (f.endsWith('.js')) m = Math.max(m, fs.statSync(path.join(ROOT, 'lib', f)).mtimeMs); } catch {}
  return String(Math.round(m));
}

const LOG = path.join(BUILD, 'server-requests.log');
try { if (fs.statSync(LOG).size > 2 * 1048576) fs.rmSync(LOG); } catch {}
const logLine = s => fs.appendFile(LOG, s + '\r\n', () => {});
const hhmm = () => new Date().toTimeString().slice(0, 8) + '.' + String(Date.now() % 1000).padStart(3, '0');

// ---------- các đường dẫn ----------
async function handle(req, res, url) {
  const p = decodeURIComponent(url.pathname), q = Object.fromEntries(url.searchParams), get = req.method === 'GET', post = req.method === 'POST';
  if (await Shotcraft.route(req,res,url,{readBody,sendJson,sendFile,getOutDir:()=>thuMucXuat().dir,openFolder:f=>spawn(WIN?'explorer.exe':'open',WIN?['/select,',f]:['-R',f],{windowsHide:true,detached:true,stdio:'ignore'}).unref()})) return;
  if (req.method === 'HEAD') { res.writeHead(405); return res.end(); }
  if (get && (p === '/' || p === '/index.html')) return sendFile(req, res, path.join(ROOT, 'index.html'));
  if (get && p === '/studio-ui.css') return sendFile(req, res, path.join(ROOT, 'studio-ui.css'));
  if (get && p === '/phong-cach.html') return sendFile(req, res, path.join(ROOT, 'phong-cach.html'));
  if (get && p === '/cu') return sendFile(req, res, path.join(ROOT, 'index-cu.html'));
  if (get && p === '/phong-cach.json') {
    const sj = path.join(os.homedir(), '.claude', 'skills', 'video-phong-cach', 'phong-cach.json');
    return sendFile(req, res, fs.existsSync(sj) ? sj : path.join(ROOT, 'phong-cach.json'));
  }
  // /giay-phep/: 📜 Giấy phép bên thứ ba (app\giay-phep, checklist pháp lý mục 10), xem trong ⚙ Cài đặt
  for (const [pre, dir] of [['/lib/', 'lib'], ['/fonts/', 'fonts'], ['/sfx/', 'sfx'], ['/brand/', 'brand'], ['/nhac/kho/', path.join('nhac', 'kho')], ['/giay-phep/', 'giay-phep']])
    if (get && p.startsWith(pre)) return serveFrom(req, res, path.join(ROOT, dir), p.slice(pre.length));
  if (get && p.startsWith('/media/')) return serveFrom(req, res, MEDIA, p.slice(7));
  if (get && p.startsWith('/xuat/')) {   // file ở thư mục xuất đang chọn; không có thì tìm ở app\xuat (video xuất trước khi đổi thư mục)
    const x = thuMucXuat().dir; let ten = p.slice(6); try { ten = decodeURIComponent(ten); } catch {}
    return serveFrom(req, res, x !== OUT && !fs.existsSync(path.join(x, path.basename(ten))) ? OUT : x, p.slice(6));
  }
  if (get && p.startsWith('/xem/')) {                    // xem trước: bản nhẹ nếu có, không thì bản gốc
    let n; try { n = safeName(p.slice(5)); } catch { return sendJson(res, { ok: false }, 400); }
    const src = path.join(MEDIA, n); let st; try { st = fs.statSync(src); } catch { return sendJson(res, { ok: false, error: 'Khong co file' }, 404); }
    const px = proxyFile(n);
    if (kindOf(n) === 'video' && !q.goc && proxyReady({ name: n, mtime: st.mtimeMs })) return sendFile(req, res, px);
    return sendFile(req, res, src);
  }

  if (get && p === '/api/media') return sendJson(res, await listMedia());
  // máy có chạy được FFmpeg không (danh sách clip / bảng AI edit hiện cảnh báo "chạy lại Setup" thay vì clip 00:00.0 im lặng)
  if (get && p === '/api/ffmpeg') { const ma = await kiemFfmpeg(); return sendJson(res, { ok: !ma, ma, thieu: ma === 'ENOENT', bi_chan: /^(EACCES|EPERM|UNKNOWN)$/.test(ma) }); }
  // 🗂 kho: file nào đang nằm trong dự án nào (hỏi lại trước khi xoá) → { dung: { tên file: [tên dự án…] } }
  if (post && p === '/api/media/dang-dung') {
    const b = JSON.parse(await readBody(req) || '{}'), names = [...new Set((b.names || []).map(safeName))], dung = {};
    for (const f of fs.readdirSync(PROJ).filter(x => x.endsWith('.json'))) {
      let t = ''; try { t = fs.readFileSync(path.join(PROJ, f), 'utf8'); } catch { continue; }
      const co = names.filter(n => t.includes(JSON.stringify(n))); if (!co.length) continue;
      let ten = f.replace(/\.json$/, ''); try { ten = JSON.parse(t).name || ten; } catch {}
      co.forEach(n => (dung[n] = dung[n] || []).push(ten));
    }
    return sendJson(res, { ok: true, dung });
  }
  // 🗑 xoá file trong kho (chủ shop 17/11): vào Thùng rác của máy (lấy lại được, dọn thùng rác mới nhả dung lượng); bản xem nhẹ (proxy) xoá luôn vì tự tạo lại được
  if (post && p === '/api/media/xoa') {
    const b = JSON.parse(await readBody(req) || '{}'), names = [...new Set((b.names || []).map(safeName))].filter(n => fs.existsSync(path.join(MEDIA, n)));
    const kq = await veThungRac(names.map(n => path.join(MEDIA, n)), path.join(BUILD, 'thung-rac'));
    const xoa = names.filter((n, i) => kq[i]);
    for (const n of xoa) { const i = PQ.indexOf(n); if (i >= 0) PQ.splice(i, 1); if (proxyBusy !== n) fs.rm(proxyFile(n), { force: true }, () => {}); }
    return sendJson(res, { ok: true, xoa, loi: names.filter((n, i) => !kq[i]) });
  }
  if (get && p === '/api/sfx') {
    // tiếng động: file .mp3 trong app/sfx + tên Việt, nhóm, nguồn ở danh-sach.json (file chưa có trong danh sách thì nhóm "Khác")
    const d = path.join(ROOT, 'sfx'), ds = new Map(readJson(path.join(d, 'danh-sach.json'), []).map(x => [x.file, x]));
    const a = fs.readdirSync(d).filter(f => /\.mp3$/i.test(f) && fs.statSync(path.join(d, f)).isFile())
      .map(f => { const x = ds.get(f) || {}; return { name: f, size: fs.statSync(path.join(d, f)).size, ten: x.ten || f.replace(/\.mp3$/i, ''), nhom: x.nhom || 'Khác', nguon: x.nguon || '' }; })
      .sort((a, b) => a.nhom.localeCompare(b.nhom, 'vi') || a.ten.localeCompare(b.ten, 'vi', { numeric: true }));
    return sendJson(res, a);
  }
  if (get && p === '/api/outputs') { const X = thuMucXuat().dir, rieng = X !== OUT;   // thư mục khách chọn (vd Desktop): chỉ liệt kê video
    const a = fs.readdirSync(X).filter(f => { try { return fs.statSync(path.join(X, f)).isFile() && (!rieng || /\.(mp4|mov|webm|m4v)$/i.test(f)); } catch { return false; } }).map(f => { const s = fs.statSync(path.join(X, f)); return { name: f, size: s.size, t: s.mtimeMs }; }).sort((a, b) => b.t - a.t).map(({ name, size }) => ({ name, size })); return sendJson(res, a); }
  if (get && p === '/api/kho-nhac') { const kf = path.join(ROOT, 'nhac', 'kho', 'danh-sach.json'); return fs.existsSync(kf) ? sendFile(req, res, kf) : sendText(res, '[]'); }
  if (post && p === '/api/kho-nhac/dung') {
    const n = safeName(q.file), src = path.join(ROOT, 'nhac', 'kho', n);
    if (!fs.existsSync(src)) throw new Error('Khong co bai nhac nay trong kho');
    const dst = path.join(MEDIA, 'nhac-' + n); if (!fs.existsSync(dst)) fs.copyFileSync(src, dst);
    return sendJson(res, { ok: true, name: 'nhac-' + n });
  }
  if (post && p === '/api/phieu') {
    const dir = path.join(ROOT, 'phieu'); fs.mkdirSync(dir, { recursive: true }); const name = `phieu-${stamp()}.json`;
    fs.writeFileSync(path.join(dir, name), await readBody(req)); return sendJson(res, { ok: true, file: name });
  }
  if (get && p === '/api/phieu/latest') {
    const dir = path.join(ROOT, 'phieu'); let f = null;
    try { f = fs.readdirSync(dir).filter(x => /^phieu-.*\.json$/.test(x)).map(x => ({ x, t: fs.statSync(path.join(dir, x)).mtimeMs })).sort((a, b) => b.t - a.t)[0]; } catch {}
    return f ? sendFile(req, res, path.join(dir, f.x)) : sendJson(res, {});
  }

  // việc nền
  // ngon_ngu: tiếng nói trong clip (zh, en… / auto; mặc định vi): ghi chú "dịch tiếng Trung sang tiếng Việt" thì nghe đúng tiếng Trung (29/11/2026)
  if (post && p === '/api/job/transcribe') { const res2 = path.join(BUILD, `tx-${rid()}.json`), nn = /^(?:[a-z]{2}|auto)$/.test(q.ngon_ngu || '') ? [q.ngon_ngu] : [];
    return sendJson(res, { ok: true, id: startJob('transcribe', ['transcribe', path.join(MEDIA, safeName(q.name)), res2, ...nn], res2) }); }
  // 🈶 dải chữ in sẵn trong hình (phụ đề gốc tiếng Trung…) để phụ đề Việt đặt đè + che dải đó
  if (post && p === '/api/job/do-chu-san') { const res2 = path.join(BUILD, `chu-san-${rid()}.json`); return sendJson(res, { ok: true, id: startJob('viet', ['do-chu-san', path.join(MEDIA, safeName(q.name)), res2], res2) }); }
  const bodyJob = async (kind, cmd, prefix, check) => {
    const { inp, res: r } = jobFiles(prefix); let body = await readBody(req);
    if (check) body = check(body);
    fs.writeFileSync(inp, body); return sendJson(res, { ok: true, id: startJob(kind, [cmd, inp, r], r) });
  };
  if (post && p === '/api/job/tu-edit') return bodyJob('tu-edit', 'tu-edit', 'tu-edit');
  if (post && p === '/api/job/live') return bodyJob('live', 'live', 'live');   // 📺 tách highlight video live
  if (post && p === '/api/job/tts') return bodyJob('tts', 'doc', 'tts');
  if (post && p === '/api/job/shotcraft-setup') return bodyJob('viet', 'shotcraft-setup', 'shotcraft-setup');
  if (post && p === '/api/job/shotcraft-base') return bodyJob('viet', 'shotcraft-base', 'shotcraft-base');
  if (post && p === '/api/job/voice-script') return bodyJob('viet', 'voice-script', 'voice-script');
  // Công cụ giọng đọc và kịch bản trên trang chủ
  if (post && p === '/api/job/giong-doc') return bodyJob('viet', 'giong-doc', 'giong-doc');   // 🎙 Giọng đọc AI: mp3 / wav + phụ đề SRT
  if (post && p === '/api/job/cai-giong-ngoai') return bodyJob('viet', 'cai-giong-ngoai', 'cai-giong-ngoai');   // ⬇ tải 1 giọng nước ngoài (Piper)
  if (post && p === '/api/job/kich-ban') return bodyJob('viet', 'kich-ban', 'kich-ban');   // 📝 Kịch bản AI
  if (post && p === '/api/job/dich') return bodyJob('viet', 'dich', 'dich');   // 🌐 dịch lời đọc sang ngôn ngữ khác
  // 🌐🗣 ghi chú "dịch tiếng X sang tiếng Việt + giọng đọc AI" (chủ shop 29/11/2026): dịch từng câu, lồng giọng AI đúng giây câu gốc (thuộc AI edit: khóa như AI edit)
  if (post && p === '/api/job/dich-cau') return bodyJob('viet', 'dich-cau', 'dich-cau');
  if (post && p === '/api/job/long-tieng') return bodyJob('viet', 'long-tieng', 'long-tieng');
  if (post && p === '/api/job/khuon-mat') return bodyJob('viet', 'khuon-mat', 'khuon-mat');
  if (post && p === '/api/job/cat-thua') return bodyJob('viet', 'cat-thua', 'cat-thua');
  if (post && p === '/api/job/cat-thua-du-an') return bodyJob('viet', 'cat-thua-du-an', 'cat-thua-du-an');   // 🤖 AI sửa lại: bỏ à ờ, nói lặp trên video đang dựng
  if (post && p === '/api/job/dao-nguoc') return bodyJob('viet', 'dao-nguoc', 'dao-nguoc');   // ⏪ đảo ngược đúng đoạn video của 1 cảnh → file mới trong media
  if (post && p === '/api/job/toc-do-cong') return bodyJob('viet', 'toc-do-cong', 'toc-do-cong');   // 〰 tốc độ cong (mẫu CapCut) → file mới trong media
  if (post && p === '/api/job/tach-nen') return bodyJob('viet', 'tach-nen', 'tach-nen');   // 👤 tách nền người bằng AI → .webm nền trong suốt trong media
  // ❄ đóng băng khung hình: chụp đúng 1 khung của video tại giây t (giây trong file gốc) → ảnh trong media, dùng làm cảnh ảnh đứng yên
  if (post && p === '/api/dong-bang') {
    const b = JSON.parse((await readBody(req)) || '{}'), n = safeName(b.file), src = path.join(MEDIA, n), t = Math.max(0, +b.t || 0);
    if (kindOf(n) !== 'video' || !fs.existsSync(src)) return sendJson(res, { ok: false, error: 'Không thấy video' }, 404);
    const name = `${path.parse(n).name.replace(/[^\w.\-]+/g, '_').slice(0, 60)}-dung-${Math.round(t * 1000)}.jpg`, dst = path.join(MEDIA, name);
    if (!fs.existsSync(dst)) {
      const r = await run(FFMPEG, ['-y', '-v', 'error', '-ss', String(t), '-i', src, '-frames:v', '1', '-q:v', '2', dst]);
      if (r.code || !fs.existsSync(dst)) return sendJson(res, { ok: false, error: 'Không chụp được khung hình: ' + (r.err || '').slice(0, 200) });
    }
    return sendJson(res, { ok: true, name });
  }
  if (post && p === '/api/job/ai-edit') return bodyJob('viet', 'ai-edit', 'ai-edit');
  // ⚡ EDIT 2027 (chủ shop 18/11): như ai-edit nhưng AI chạy ngay trên máy (lib\edit-2027.mjs + ai-may.mjs), không tốn token, không cần tài khoản Claude
  if (post && p === '/api/job/edit-2027') return bodyJob('viet', 'edit-2027', 'edit-2027');
  // ✦ AI ChatGPT edit (chủ shop 18/11): như ai-edit nhưng hỏi ChatGPT bằng API key OpenAI của khách (lib\ai-chatgpt.mjs); cùng body / mẫu kế hoạch
  if (post && p === '/api/job/edit-chatgpt') return bodyJob('viet', 'edit-chatgpt', 'edit-chatgpt');
  // {che_do, co_key, mo_hinh, mac_dinh, ds[], codex {co, dang_nhap, cach}, cai_ngam {dang, ma, loi} | null}, không gọi mô hình
  if (get && p === '/api/chatgpt') { let j = {}; try { j = JSON.parse(await nodeJson(['chatgpt-trang-thai'])); } catch {} return sendJson(res, Object.assign(j, { cai_ngam: caiGpt, dang_nhap_ngam: dnGpt })); }
  // 🔑 mở đăng nhập ChatGPT của Codex chạy ngầm (không cửa sổ đen): {ok, dang, url?} | {ok:false, error} khi máy chưa có Codex
  if (post && p === '/api/chatgpt/dang-nhap-ngam') {
    let st = {}; try { st = JSON.parse(await nodeJson(['chatgpt-trang-thai'])); } catch {}
    const cx = st.codex || {};
    if (!cx.co || !cx.cli || cx.cli.startsWith('[')) return sendJson(res, { ok: false, error: 'Máy chưa cài ChatGPT (Codex)' });
    if (cx.dang_nhap) return sendJson(res, { ok: true, dang_nhap: true });
    return sendJson(res, Object.assign({ ok: true }, dangNhapCodexNgam(cx.cli)));
  }
  // ⬇ tải + cài Codex chạy ngầm, không mở cửa sổ (chủ shop 18/11: "khi bấm nút nếu chưa đăng nhập thì hiện bảng đăng nhập, đồng thời chưa có codex chatgpt thì tải về luôn")
  if (post && p === '/api/chatgpt/cai-ngam') {
    let st = {}; try { st = JSON.parse(await nodeJson(['chatgpt-trang-thai'])); } catch {}
    return sendJson(res, (st.codex || {}).co ? { ok: true, co: true } : Object.assign({ ok: true, co: false }, caiCodexNgam()));
  }
  if (post && p === '/api/chatgpt/kiem') return sendText(res, await nodeJson(['chatgpt-kiem']));   // {ok, mo_hinh, co[]} | {ok:false, loai, error}: thử key đang lưu
  /* ✦ gói ChatGPT qua Codex CLI chính hãng của OpenAI (chủ shop 18/11: "chatgpt cứ kết nối theo gói truyền thống đi"): mở cửa sổ lệnh có chữ để khách
     tự cài (trình cài của OpenAI) / tự đăng nhập tài khoản ChatGPT trên trang của OpenAI. App không gõ gì thay khách; giao diện hỏi /api/chatgpt
     vài giây 1 lần để biết đã cài / đã đăng nhập (codex.co, codex.dang_nhap) */
  // 🔑 Đăng nhập ChatGPT (chủ shop 18/11: "khi bấm đăng nhập nếu chưa có bản desktop thì tự tải và yêu cầu khách đăng nhập"): máy chưa có Codex thì
  // cùng cửa sổ đó cài Codex trước rồi mở đăng nhập ngay (Windows: gói npm @openai/codex vào tools\node bằng Node đi kèm, không PowerShell;
  // Mac: trình cài của OpenAI vào ~/.local/bin)
  if (post && (p === '/api/chatgpt/cai' || p === '/api/chatgpt/dang-nhap')) {
    const st = JSON.parse(await nodeJson(['chatgpt-trang-thai'])), cx = st.codex || {};
    const cai = p.endsWith('/cai') || !cx.co, dn = p.endsWith('/dang-nhap');
    const ten = dn ? 'Dang nhap ChatGPT - Dinh Hung Luu' : 'Cai ChatGPT (Codex) - Dinh Hung Luu';
    const dongCai = ['Dang cai Codex: cong cu chinh hang cua OpenAI de Dinh Hung Luu dung goi ChatGPT cua ban (khoang 1 phut).'];
    const dongDn = ['Trinh duyet se mo trang dang nhap cua OpenAI. Dang nhap bang tai khoan ChatGPT cua ban (Plus, Pro, Business...).', 'Dang nhap xong cua so nay tu dong, Dinh Hung Luu tu nhan.'];
    if (!WIN) {
      const q1 = s => "'" + String(s).replace(/'/g, "'\\''") + "'", cli = cx.co ? q1(cx.cli) : '"$HOME/.local/bin/codex"';
      const buoc = [cai ? `${dongCai.map(l => 'echo ' + q1(l)).join('; ')}; curl -fsSL https://chatgpt.com/codex/install.sh | CODEX_NON_INTERACTIVE=1 sh` : '',
        dn ? `echo; ${dongDn.map(l => 'echo ' + q1(l)).join('; ')}; ${cli} login` : ''].filter(Boolean).join(' && ');
      const lenh = `printf '\\033]0;${ten}\\007'; clear; ${buoc}; exit`;
      const r = await run('osascript', ['-e', `tell application "Terminal" to do script "${lenh.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`, '-e', 'tell application "Terminal" to activate']);
      return sendJson(res, r.code ? { ok: false, error: 'Chưa mở được Terminal: ' + (r.err || '').trim().slice(0, 200) } : { ok: true, cai });
    }
    const bat = path.join(BUILD, dn ? 'dang-nhap-chatgpt.bat' : 'cai-chatgpt.bat'), cli = cx.co ? cx.cli : path.join(path.dirname(NODE), 'codex.cmd');
    const dong = a => a.map(l => 'echo ' + l).join('\r\n');
    // ghi UTF-8 (không BOM): sau dòng chcp 65001 cmd đọc tiếp bằng UTF-8, đường dẫn có chữ Việt (tên máy / tài khoản) vẫn đúng
    fs.writeFileSync(bat, `@echo off\r\nchcp 65001 >nul\r\ntitle ${ten}\r\n` +
      (cai ? `${dong(dongCai)}\r\nset CODEX_NON_INTERACTIVE=1\r\nset "PATH=${path.dirname(NODE)};%PATH%"\r\n"${NODE}" "${NPM_CLI}" install -g @openai/codex --no-fund --no-audit\r\nif errorlevel 1 goto loi\r\necho.\r\n` : '') +
      (dn ? `${dong(dongDn)}\r\necho.\r\ncall "${cli}" login\r\nif errorlevel 1 goto loi\r\n` : '') +
      `echo.\r\necho Xong. Cua so nay tu dong sau 5 giay.\r\ntimeout /t 5 >nul\r\nexit\r\n:loi\r\necho.\r\necho Chua xong. Dong cua so nay, quay lai Dinh Hung Luu bam lai.\r\npause\r\n`, 'utf8');
    spawn('cmd.exe', ['/c', 'start', '""', bat], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
    return sendJson(res, { ok: true, cai });
  }
  if (get && p === '/api/ai-may') return sendText(res, await nodeJson(['ai-may-trang-thai']));   // {ho_tro, san_sang, thieu[], can_tai_mb, thiet_bi}
  // 🖥 ✦ Viết bằng AI của bạn: AI nào có ứng dụng trên máy (co: ['claude', …]) + mở ứng dụng đó (khách bấm, yêu cầu đã chép sẵn để khách tự dán)
  if (get && p === '/api/ai-may-tinh') return sendJson(res, { ok: true, co: Object.keys(await aiMayTinh()) });
  if (post && p === '/api/ai-may-tinh/mo') {
    const app = (await aiMayTinh())[q.id];
    if (!app) return sendJson(res, { ok: false, error: 'Máy chưa cài ứng dụng này' });
    spawn(WIN ? 'explorer.exe' : 'open', WIN ? ['shell:AppsFolder\\' + app] : ['-a', app], { detached: true, stdio: 'ignore' }).unref();
    return sendJson(res, { ok: true });
  }
  if (post && p === '/api/job/ai-may-cai') { const r = path.join(BUILD, `ai-may-cai-${rid()}.json`); return sendJson(res, { ok: true, id: startJob('viet', ['ai-may-cai', r], r) }); }
  if (post && p === '/api/job/sua-theo-y') return bodyJob('viet', 'sua', 'sua-theo-y');
  // 🧠 Trợ Lý AI Edit sửa theo yêu cầu trên máy (luật + AI trên máy, không tốn token): cùng body / mẫu kết quả với sua-theo-y
  if (post && p === '/api/job/sua-2027') return bodyJob('viet', 'sua-2027', 'sua-2027');   // ✍ chỉ sửa video đang có theo ô Yêu cầu
  if (post && p === '/api/job/sua-chatgpt') return bodyJob('viet', 'sua-chatgpt', 'sua-chatgpt');   // 🤖 AI sửa lại dự án ✦ AI ChatGPT edit: cùng body / kết quả với sua-theo-y
  if (post && p === '/api/job/hoc-giong') return bodyJob('viet', 'hoc-giong', 'hoc-giong', b => { if (JSON.parse(b).dong_y !== true) throw new Error('Chua xac nhan quyen dung giong'); return b; });
  if (post && p === '/api/job/viet') return bodyJob('viet', 'viet', 'viet');
  if (post && p === '/api/job/tieu-de') return bodyJob('viet', 'tieu-de', 'tieu-de');   // ✍ 10 tiêu đề + nội dung + 5 hashtag từ video
  // link TikTok rút gọn (vm.tiktok.com…): hỏi chỗ chuyển tới để trang xem trực tiếp bằng trình phát nhúng của TikTok
  if (get && p === '/api/link-mo') {
    const u = String(q.url || '').trim();
    if (!/^https:\/\/(vm|vt|www)\.tiktok\.com\/\S+$/i.test(u)) return sendJson(res, { ok: false, error: 'Link không hợp lệ' });
    try { const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(8000) }); return sendJson(res, { ok: true, url: r.headers.get('location') || u }); }
    catch { return sendJson(res, { ok: false, error: 'Không mở được link' }); }
  }
  // 📸 báo lỗi: chụp cửa sổ Studio (cửa sổ trên cùng lúc khách bấm 💬) → PNG; khách khoanh vùng trong Studio rồi mới gửi kèm góp ý
  if (post && p === '/api/chup-man-hinh') {
    const f = path.join(BUILD, `chup-${rid()}.png`);
    // Mac: cửa sổ Dinh Hung Luu (Electron) tự chụp được, đây chỉ là dự phòng: chụp cả màn hình (macOS hỏi quyền ghi màn hình lần đầu)
    const r = !WIN ? await run('screencapture', ['-x', '-t', 'png', f]) : await run(HE_THONG, ['chup', f]);   // Windows: chỉ khung cửa sổ trên cùng
    let png = null; try { png = fs.readFileSync(f); } catch {}
    fs.rm(f, { force: true }, () => {});
    if (r.code || !png) return sendJson(res, { ok: false, error: 'Không chụp được màn hình' + (r.err ? ': ' + r.err.trim().split('\n').pop() : '') }, 500);
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': png.length, 'Cache-Control': 'no-store' }); return res.end(png);
  }
  // 🔗 học phong cách từ link video / kênh: video mẫu trong máy gửi lên trước (/api/hoc-link/gui?name=) → tep, rồi job {links, tep, shop, nganh, catalog}
  if (post && p === '/api/hoc-link/gui') {
    const d = path.join(BUILD, 'hoc-link-nhap', `${stamp()}-${rid(4)}`); fs.mkdirSync(d, { recursive: true });
    const f = path.join(d, safeName(q.name));
    await new Promise((ok, no) => { const w = fs.createWriteStream(f); req.pipe(w); w.on('finish', ok); w.on('error', no); req.on('error', no); });
    return sendJson(res, { ok: true, tep: path.basename(d) + '/' + path.basename(f) });
  }
  if (post && p === '/api/job/hoc-link') return bodyJob('viet', 'hoc-link', 'hoc-link', b => {
    const j = JSON.parse(b), nhap = path.join(BUILD, 'hoc-link-nhap');
    if (j.ai && !['chatgpt', 'claude'].includes(j.ai)) throw new Error('Chọn ChatGPT / Codex hoặc Claude');
    j.links = (Array.isArray(j.links) ? j.links : []).map(x => String(x).trim()).filter(x => /^https?:\/\/\S+$/i.test(x)).slice(0, 5);
    j.files = (Array.isArray(j.tep) ? j.tep : []).map(t => { const [d, n] = String(t).split('/'); return path.join(nhap, projId(d), safeName(n)); }).filter(f => fs.existsSync(f));
    delete j.tep;
    if (!j.links.length && !j.files.length) throw new Error('Dán link video / kênh hoặc chọn video mẫu trong máy');
    return JSON.stringify(j);
  });
  if (post && p === '/api/job/dang') return bodyJob('dang', 'dang', 'dang', b => {
    // đăng bài là việc ra ngoài: chỉ khi khách đã xác nhận, và chỉ file trong xuat\
    const j = JSON.parse(b); if (j.xac_nhan !== true) throw new Error('Chua xac nhan dang');
    const X = thuMucXuat().dir; j.file = path.join(fs.existsSync(path.join(X, safeName(j.file))) ? X : OUT, safeName(j.file)); return JSON.stringify(j);
  });
  // ⬇ bảng Xuất video: lựa chọn lần trước + định dạng nào FFmpeg của máy xuất được + thư mục đang lưu
  if (get && p === '/api/xuat/tuy-chon') {
    const X = thuMucXuat(), lc = readJson(path.join(ROOT, 'cai-dat.json'), {}).xuat_lua_chon;
    const tm = { thu_muc: X.dir, chon: X.chon, mac_dinh: OUT, quay_ve: !!X.quay_ve };   // 📁 thư mục đang lưu / khách đã chọn ('' = mặc định app\xuat)
    try { const XT = await napXuat(); return sendJson(res, Object.assign({ ok: true, lua_chon: XT.chuan(lc), ho_tro: await XT.hoTro(FFMPEG) }, tm)); }
    catch (e) { return sendJson(res, Object.assign({ ok: true, lua_chon: XUAT_MAC_DINH, ho_tro: { h264: true }, loi: String(e.message || e).slice(0, 200) }, tm)); }
  }
  if (post && p === '/api/job/render') {
    const mf = path.join(BUILD, `model-${stamp()}-${rid(4)}.json`), body = await readBody(req); fs.writeFileSync(mf, body);
    let ten = 'video'; try { ten = String(JSON.parse(body).name || 'video'); } catch {}
    const nm = ten.replace(/[^\w-]/g, '_') || 'video';
    // ⬇ ?ten=&video=&dinh_dang=&ma_hoa=&phan_giai=&fps=&bit=&am_thanh=&am_dang=&gif=&gif_co=&phu_de=&phu_de_dang= (bảng Xuất video).
    // Khác mặc định: kiểm bộ mã hoá của máy trước khi xuất
    const khoa = Object.keys(XUAT_MAC_DINH), coLc = khoa.some(k => k in q);
    let lc = coLc ? Object.assign({}, XUAT_MAC_DINH) : null, XT = null;
    if (coLc && khoa.some(k => k in q && String(q[k]) !== String(XUAT_MAC_DINH[k]))) {
      try {
        XT = await napXuat(); lc = XT.chuan(q);
        if (XT.laMacDinh(lc)) XT = null;
        else {
          const ht = await XT.hoTro(FFMPEG), thieu = [lc.video && lc.ma_hoa, lc.am_thanh && lc.am_dang, lc.gif && 'gif'].filter(k => k && !ht[k]);
          if (thieu.length) throw new Error(`FFmpeg trên máy này chưa xuất được ${thieu.join(', ').toUpperCase()}. Chọn MP4 · H.264 hoặc bỏ mục đó.`);
        }
      } catch (e) { fs.rm(mf, () => {}); return sendJson(res, { ok: false, error: String(e.message || e).slice(0, 300) }, 400); }
    }
    const X = thuMucXuat(), duoi = XT ? XT.duoiTatCa(lc) : ['.mp4'], goc = tenRanh(X.dir, tenXuat(q.ten) || `${nm}-${stamp()}`, duoi), files = duoi.map(d => goc + d);
    if (lc) luuLuaChon(lc);
    const them = [];
    if (XT) { const tf = path.join(BUILD, `xuat-${stamp()}-${rid(4)}.json`); fs.writeFileSync(tf, JSON.stringify(lc)); them.push('--tuy-chon', tf); }
    return sendJson(res, { ok: true, id: startJob('render', ['render', mf, path.join(X.dir, files[0]), ...them], Object.assign({ file: files[0], files, thu_muc: X.dir, quay_ve: !!X.quay_ve, chon: X.chon }, lc ? { xuat: lc } : {})) });
  }
  // ⬇ cài giọng nhẹ (Piper) còn thiếu ngay trong app (nút cạnh lỗi "Chưa cài giọng đọc (Piper)")
  if (post && p === '/api/job/cai-piper') { const r = path.join(BUILD, `cai-piper-${rid()}.json`); return sendJson(res, { ok: true, id: startJob('viet', ['cai-piper', r], r) }); }
  if (get && p === '/api/job') return sendJson(res, jobStatus(q.id));
  if (post && p === '/api/job/huy') {
    const j = JOBS.get(q.id); if (!j) return sendJson(res, { ok: false, error: 'Khong co viec nay' });
    j.huy = true; if (j.exit === null) await killTree(j.p.pid);
    if (j.kind === 'render' && j.result && j.result.file) {
      const base = path.parse(j.result.file).name; await new Promise(r => setTimeout(r, 400));
      const X = j.result.thu_muc || OUT;
      // file dở (mọi đuôi của lần xuất) + thư mục tạm của HyperFrames (.<tên>.hf-transaction-…) + bản gốc tạm khi đổi định dạng (.<tên>.goc.mp4, ..<tên>.goc.hf-transaction-…)
      const ds = new Set(j.result.files || [j.result.file]);
      for (const f of fs.readdirSync(X)) if (ds.has(f) || f.startsWith('.' + base) || f.startsWith('..' + base)) fs.rmSync(path.join(X, f), { recursive: true, force: true });
    }
    return sendJson(res, { ok: true });
  }

  // Các tài nguyên đã lưu trên máy
  if (get && p === '/api/thu-vien') {
    const root = path.join(ROOT, 'thu-vien');
    const ds = Object.values(readJson(path.join(root, 'da-tai.json'), {}) || {}).filter(item => {
      if (!item || !/^[a-z0-9-]+$/.test(item.loai || '')) return false;
      const file = String(item.file || '').split('/').pop();
      return file && file !== '.' && file !== '..' && !/[\\:]/.test(file) &&
        fs.statSync(path.join(root, item.loai, file), { throwIfNoEntry: false })?.isFile();
    });
    return sendJson(res, { ok: true, ds });
  }
  if (post && p === '/api/thu-vien/dung') {
    const m = String(JSON.parse(await readBody(req) || '{}').file || '').match(/^thu-vien\/([a-z0-9-]+)\/([^/\\]+)$/);
    if (!m) return sendJson(res, { ok: false, error: 'Món này không hợp lệ' });
    const n = safeName(m[2]), src = path.join(ROOT, 'thu-vien', m[1], n), dst = path.join(MEDIA, 'kho-' + n);
    if (!fs.existsSync(src)) return sendJson(res, { ok: false, error: 'Món này chưa tải về máy' });
    if (!fs.existsSync(dst)) fs.copyFileSync(src, dst);
    return sendJson(res, { ok: true, name: 'kho-' + n });
  }
  if (get && p.startsWith('/thu-vien/')) {   // nghe thử món đã tải
    const [loai, f] = p.slice(10).split('/');
    if (!/^[a-z0-9-]+$/.test(loai || '') || !f) return sendJson(res, { ok: false, error: 'Khong co file' }, 404);
    return serveFrom(req, res, path.join(ROOT, 'thu-vien', loai), f);
  }
  if (get && p === '/api/giong') return sendText(res, await nodeJson(['giong']));
  // 🌍 giọng nước ngoài của 🎙 Giọng đọc AI: danh sách + đã tải chưa (lib/giong-doc.mjs, chỉ xem file trong tools\piper\voices)
  if (get && p === '/api/giong-ngoai') {
    try { const G = await import('./lib/giong-doc.mjs'); return sendJson(res, { ok: true, ds: G.dsGiongNgoai(path.join(TOOLS, 'piper', 'voices')) }); }
    catch (e) { return sendJson(res, { ok: false, error: String(e.message || e).slice(0, 200) }); }
  }
  // 🎤 giọng của tôi: đổi tên / xóa hẳn giọng đã học (app/giong-rieng, file giọng nằm trên máy khách)
  if (post && (p === '/api/giong/doi-ten' || p === '/api/giong/xoa')) {
    const d = path.join(ROOT, 'giong-rieng'), f = path.join(d, 'danh-sach.json'), b = JSON.parse(await readBody(req) || '{}');
    const ds = readJson(f, []), v = ds.find(x => x.id === b.id);
    if (!v) return sendJson(res, { ok: false, error: 'Không thấy giọng này' });
    if (p.endsWith('/xoa')) {
      ds.splice(ds.indexOf(v), 1);
      for (const x of [v.npz, String(v.npz || '').replace(/\.npz$/, '.wav')]) if (x) fs.rmSync(path.join(d, path.basename(x)), { force: true });
    } else {
      const ten = String(b.ten || '').replace(/^🎤\s*/, '').trim().slice(0, 40);
      if (!ten) return sendJson(res, { ok: false, error: 'Nhập tên giọng' });
      v.ten = '🎤 ' + ten;
    }
    fs.writeFileSync(f, JSON.stringify(ds, null, 1));
    return sendJson(res, { ok: true });
  }
  if (get && p === '/api/claude') {
    const t = await nodeJson(['claude-status']), dn = dnClaude;
    // cửa sổ đăng nhập đang mở mà đã đăng nhập xong: cho claude 3 giây tự xong (ghi nốt cấu hình) rồi đóng cửa sổ
    if (dn) { try { const j = JSON.parse(t); if (j.loggedIn && (j.account || '?') !== dn.truoc) { dnClaude = null; setTimeout(() => dongCuaSoDangNhap(dn), 3000); } } catch {} }
    return sendText(res, t);
  }
  if (get && p === '/api/ket-noi') return sendText(res, await nodeJson(['trang-thai']));
  // ✻ thử Claude chạy được chưa (1 câu ngắn, model nhỏ; chưa đồng ý điều khoản / chưa đăng nhập thì dừng ngay, không tốn lượt):
  // {ok} | {ok: false, loai, loi}. Chạy được mà cửa sổ đồng ý điều khoản còn mở thì đóng cửa sổ đó
  if (get && p === '/api/claude/thu') {
    const t = await nodeJson(['claude-thu']), dk = dkClaude;
    if (dk) { try { if (JSON.parse(t).ok) { dkClaude = null; setTimeout(() => dongCuaSoDangNhap(dk), 1000); } } catch {} }
    return sendText(res, t);
  }
  // ✻ Claude đòi đồng ý điều khoản mới: mở cửa sổ `claude` có giao diện để khách tự bấm đồng ý (app không bấm phím thay, không sửa cấu hình Claude).
  // Chạy trong 1 thư mục trống riêng nên bảng "trust this folder" vô hại; vài dòng hướng dẫn không dấu in trước
  if (post && p === '/api/claude/dieu-khoan') {
    const st = JSON.parse(await nodeJson(['claude-status']));
    if (!st.cli) return sendJson(res, { ok: false, error: 'Chua co Claude Code tren may' });
    if (dkClaude) { dongCuaSoDangNhap(dkClaude); dkClaude = null; }   // bấm mở lại: đóng cửa sổ cũ
    const thuMuc = path.join(BUILD, 'claude-dieu-khoan'); fs.mkdirSync(thuMuc, { recursive: true });
    const loi = ['Dinh Hung Luu: Anthropic vua doi dieu khoan, tai khoan Claude cua ban can bam dong y 1 lan.',
      '1. Bang dau "Choose the text style...": bam ENTER (khong can Ctrl+T).', '2. Cac bang sau hoi gi cung bam ENTER de qua.',
      '3. Den bang "Updates to Consumer Terms and Policies": doc, dung phim mui ten chon 1 dong "Accept terms" (ON = cho Anthropic dung noi dung de cai thien AI, OFF = khong cho) roi bam ENTER.',
      '4. Xong Dinh Hung Luu tu nhan va tu dong cua so nay.'];
    if (!WIN) {
      const q1 = s => "'" + String(s).replace(/'/g, "'\\''") + "'", pidFile = path.join(thuMuc, 'shell.pid');
      const lenh = `printf '\\033]0;${TIEU_DE_DK}\\007'; clear; echo $$ > ${q1(pidFile)}; ${loi.map(l => 'echo ' + q1(l)).join('; ')}; echo; cd ${q1(thuMuc)}; ` +
        `CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1 ${q1(st.cli)}; exit`;
      const r = await run('osascript', ['-e', `tell application "Terminal" to do script "${lenh.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`, '-e', 'tell application "Terminal" to activate']);
      if (r.code) return sendJson(res, { ok: false, error: 'Chưa mở được Terminal: ' + (r.err || '').trim().slice(0, 200) });
      dkClaude = { mac: true, tieuDe: TIEU_DE_DK, pidFile };
      return sendJson(res, { ok: true });
    }
    const bat = path.join(BUILD, 'dong-y-claude.bat');
    fs.writeFileSync(bat, `@echo off\r\nchcp 65001 >nul\r\ntitle ${TIEU_DE_DK}\r\nset CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1\r\ncd /d "${thuMuc}"\r\n${loi.map(l => 'echo ' + l).join('\r\n')}\r\necho.\r\n"${st.cli}"\r\n`, 'utf8');
    const cs = await moCuaSoLenh(bat);
    if (cs) dkClaude = cs;
    return sendJson(res, { ok: true });
  }
  if (post && p === '/api/claude/login') {
    const st = JSON.parse(await nodeJson(['claude-status']));
    if (!st.cli) return sendJson(res, { ok: false, error: 'Chua co Claude Code tren may' });
    if (dnClaude) { dongCuaSoDangNhap(dnClaude); dnClaude = null; }   // bấm mở lại: đóng cửa sổ cũ
    const truoc = st.loggedIn ? (st.account || '?') : '';
    if (!WIN) {
      // Mac: mở Terminal chạy claude auth login (tiêu đề riêng), đăng nhập xong máy tự đóng cửa sổ đó
      const q1 = s => "'" + String(s).replace(/'/g, "'\\''") + "'";   // chuỗi trong nháy đơn của shell
      const lenh = `printf '\\033]0;${TIEU_DE_DN}\\007'; clear; echo 'Trinh duyet se mo trang dang nhap Claude. Dang nhap bang tai khoan Pro/Max cua ban.'; ` +
        `echo 'Trang web hien ma thi chep ma, dan vao day roi bam Enter. Dang nhap xong cua so nay tu dong.'; echo; ${q1(st.cli)} auth login --claudeai; exit`;
      const r = await run('osascript', ['-e', `tell application "Terminal" to do script "${lenh.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`, '-e', 'tell application "Terminal" to activate']);
      if (r.code) return sendJson(res, { ok: false, error: 'Chưa mở được Terminal: ' + (r.err || '').trim().slice(0, 200) });
      dnClaude = { mac: true, truoc };
      return sendJson(res, { ok: true });
    }
    const bat = path.join(BUILD, 'dang-nhap-claude.bat');
    // đăng nhập xong: Studio tự nhận (hỏi /api/claude vài giây 1 lần) và tự đóng cửa sổ này; lỗi thì giữ lại cho khách đọc
    fs.writeFileSync(bat, `@echo off\r\nchcp 65001 >nul\r\ntitle Dang nhap Claude - Dinh Hung Luu\r\necho Trinh duyet se mo trang dang nhap Claude. Dang nhap bang tai khoan Pro/Max cua ban.\r\necho Trang web hien ma thi chep ma, dan vao day roi bam Enter.\r\necho Dang nhap xong cua so nay tu dong, Dinh Hung Luu tu nhan.\r\necho.\r\n"${st.cli}" auth login --claudeai\r\nif not errorlevel 1 (\r\n  echo.\r\n  echo Da dang nhap xong. Cua so nay tu dong sau 3 giay.\r\n  timeout /t 3 >nul\r\n  exit\r\n)\r\necho.\r\necho Chua dang nhap duoc. Dong cua so nay, quay lai Dinh Hung Luu bam dang nhap lai.\r\npause\r\n`, 'utf8');
    // mở cửa sổ riêng biết pid (start "" của cmd không trả pid) để đăng nhập xong máy tự đóng; không được thì mở như cũ
    const cs = await moCuaSoLenh(bat);
    if (cs) dnClaude = Object.assign(cs, { truoc });
    return sendJson(res, { ok: true });
  }
  if (get && p === '/oauth/start') {
    const r = await run(NODE, [CLI, 'oauth-url', safeName(q.p)]); const u = (r.out + r.err).trim();
    if (!/^https:\/\//.test(u)) return sendText(res, `<meta charset=utf-8><p>${u.replace(/</g, '&lt;')}</p>`, 'text/html; charset=utf-8');
    res.writeHead(302, { Location: u }); return res.end();
  }
  if (get && (p === '/oauth/youtube' || p === '/oauth/tiktok')) {
    const pl = p.slice(7); let okc = false, msg;
    if (q.code) { const r = await run(NODE, [CLI, 'oauth-xong', pl, q.code, q.state || '']); msg = (r.out + r.err).trim(); okc = r.code === 0; } else msg = 'Hủy kết nối: ' + (q.error || '');
    const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    return sendText(res, `<meta charset=utf-8><body style='font:16px Segoe UI;background:#121212;color:#eee;padding:40px'><h2>${okc ? '✓ Đã kết nối ' + pl : 'Kết nối chưa thành công'}</h2><p>${esc(msg)}</p><p>Bạn có thể đóng tab này và quay lại Studio.</p></body>`, 'text/html; charset=utf-8');
  }

  if (get && p === '/api/cai-dat') {
    // khóa bí mật không bao giờ ra khỏi máy; trang chỉ biết đã có hay chưa
    const s = readJson(path.join(ROOT, 'cai-dat.json'), {});
    const mask = v => v ? '••••' + String(v).slice(-4) : '';
    return sendJson(res, { anthropic_key: mask(s.anthropic_key), ai_che_do: String(s.ai_che_do || ''),
      openai_key: mask(s.openai_key), openai_model: String(s.openai_model || ''),   // ✦ AI ChatGPT edit: key OpenAI của khách (chỉ biết có hay chưa), mô hình đã chọn ('' = mặc định)
      openai_che_do: String(s.openai_che_do || ''),   // 'goi' = gói ChatGPT qua Codex, 'api' = API key, '' = tự chọn (có key thì api)
      // ✦ ChatGPT đang ẩn với khách (chủ shop 18/11: "bỏ ra luôn cho nhẹ, nhưng dự phòng để sau này gắn"); hien_chatgpt: true chỉ bật trên máy để thử
      hien_chatgpt: s.hien_chatgpt === true,
      youtube: { client_id: String((s.youtube || {}).client_id || ''), client_secret: mask((s.youtube || {}).client_secret) },
      facebook: { page_id: String((s.facebook || {}).page_id || ''), page_name: String((s.facebook || {}).page_name || ''), page_token: mask((s.facebook || {}).page_token), graph_version: String((s.facebook || {}).graph_version || '') },
      tiktok: { client_key: String((s.tiktok || {}).client_key || ''), client_secret: mask((s.tiktok || {}).client_secret) },
      xuat_thu_muc: String(s.xuat_thu_muc || ''), xuat_mac_dinh: OUT, xuat_hong: !!thuMucXuat().quay_ve,
      ai_may_thiet_bi: THIET_BI.includes(s.ai_may_thiet_bi) ? s.ai_may_thiet_bi : 'tu_dong' });
  }
  // 🏷 ngành của khách (＋ Tạo ngành mới…): [{id: rieng-…, ten, icon, goc (ngành có sẵn để mượn phong cách)}], lưu trong máy;
  // không đóng gói, nâng cấp không đụng (gói nâng cấp không có file này)
  if (get && p === '/api/nganh-rieng') return sendJson(res, readJson(path.join(ROOT, 'nganh-rieng.json'), []));
  if (post && p === '/api/nganh-rieng') {
    const ds = JSON.parse(await readBody(req));
    const sach = (Array.isArray(ds) ? ds : []).filter(x => x && /^rieng-[a-z0-9-]{1,60}$/.test(x.id) && String(x.ten || '').trim()).slice(0, 200)
      .map(x => ({ id: x.id, ten: String(x.ten).replace(/\s+/g, ' ').trim().slice(0, 60), icon: String(x.icon || '🏷️').slice(0, 8), goc: String(x.goc || '').replace(/[^a-z0-9-]/g, '').slice(0, 40) }));
    fs.writeFileSync(path.join(ROOT, 'nganh-rieng.json'), JSON.stringify(sach, null, 1));
    return sendJson(res, { ok: true, ds: sach });
  }
  if (post && p === '/api/cai-dat') {
    const f = path.join(ROOT, 'cai-dat.json'), n = JSON.parse(await readBody(req)); const o = readJson(f, {});
    // 📁 thư mục xuất: '' = về app\xuat (xoá khoá); có đường dẫn thì phải là thư mục ghi được
    if ('xuat_thu_muc' in n) {
      const d = String(n.xuat_thu_muc || '').trim(); delete n.xuat_thu_muc;
      if (!d || path.resolve(d) === OUT) delete o.xuat_thu_muc;
      else if (!path.isAbsolute(d) || !ghiDuoc(d)) return sendJson(res, { ok: false, error: `Không lưu video vào được thư mục "${d}" (không có hoặc không ghi được). Chọn thư mục khác.` });
      else o.xuat_thu_muc = path.resolve(d);
    }
    if ('ai_may_thiet_bi' in n) { const v = n.ai_may_thiet_bi; delete n.ai_may_thiet_bi; if (THIET_BI.includes(v)) o.ai_may_thiet_bi = v; }
    // ✦ ChatGPT: openai_key null = xoá key; openai_model '' = về mô hình mặc định (chỉ nhận tên mô hình dạng chữ-số . - _ :)
    if (n.openai_key === null) { delete o.openai_key; delete n.openai_key; }
    if ('openai_model' in n) { const v = String(n.openai_model || '').trim(); delete n.openai_model; if (!v) delete o.openai_model; else if (/^[\w.:-]{1,64}$/.test(v)) o.openai_model = v; }
    if ('openai_che_do' in n) { const v = n.openai_che_do; delete n.openai_che_do; if (v === 'goi' || v === 'api') o.openai_che_do = v; else if (!v) delete o.openai_che_do; }
    if ('hien_chatgpt' in n) { const v = n.hien_chatgpt === true; delete n.hien_chatgpt; if (v) o.hien_chatgpt = true; else delete o.hien_chatgpt; }
    // ô trống hoặc còn dạng ••••: giữ giá trị cũ
    const m = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object') a[k] = m(a[k] || {}, b[k]); else if (b[k] !== '' && !String(b[k]).startsWith('••••')) a[k] = b[k]; } return a; };
    fs.writeFileSync(f, JSON.stringify(m(o, n), null, 1)); return sendJson(res, { ok: true });
  }

  if (post && p === '/api/upload') {
    const n = safeName(q.name), dst = path.join(MEDIA, n);
    await new Promise((ok, no) => { const w = fs.createWriteStream(dst); req.pipe(w); w.on('finish', ok); w.on('error', no); req.on('error', no); });
    if (kindOf(n) === 'video') queueProxy(n);
    return sendJson(res, { ok: true, name: n });
  }
  // 🎬 trích xuất âm thanh → file nhạc trong media: ?name= (gửi video trong máy lên) | {media} (video có sẵn) | {link} (TikTok, YouTube, Facebook…)
  if (post && p === '/api/trich-am') {
    const dir = path.join(BUILD, 'trich-am', `${stamp()}-${rid(4)}`);
    let nguon;
    if (q.name) {
      fs.mkdirSync(dir, { recursive: true }); nguon = path.join(dir, safeName(q.name));
      await new Promise((ok, no) => { const w = fs.createWriteStream(nguon); req.pipe(w); w.on('finish', ok); w.on('error', no); req.on('error', no); });
    } else {
      const b = JSON.parse(await readBody(req) || '{}');
      if (b.media) { nguon = path.join(MEDIA, safeName(b.media)); if (!fs.existsSync(nguon)) return sendJson(res, { ok: false, error: 'Không thấy video này trong máy' }); }
      else if (/^https?:\/\/\S+$/i.test(String(b.link || '').trim())) nguon = String(b.link).trim();
      else return sendJson(res, { ok: false, error: 'Link phải bắt đầu bằng http:// hoặc https://' });
      fs.mkdirSync(dir, { recursive: true });
    }
    const out = path.join(BUILD, `trich-am-${rid()}.json`);
    return sendJson(res, { ok: true, id: startJob('viet', ['trich-am', nguon, out, dir], out) });
  }
  if (get && p === '/api/phien-ban') return sendJson(res, { v: pageVer() });
  if (get && p === '/api/proxy') return sendJson(res, { dang: proxyBusy, cho: PQ.length });

  // dự án
  if (get && p === '/api/du-an') { const r = await run(NODE, [path.join(ROOT, 'lib', 'du-an.js'), 'list', PROJ]); return sendText(res, r.out.trim() || '[]'); }
  if (get && p === '/api/du-an/mo') { const f = projPath(q.id); return f && fs.existsSync(f) ? sendFile(req, res, f) : sendJson(res, { ok: false, error: 'Không tìm thấy dự án' }, 404); }
  if (post && p === '/api/du-an/luu') { const id = projId(q.id) || newProjId(); fs.writeFileSync(projPath(id), await readBody(req)); return sendJson(res, { ok: true, id }); }
  if (post && p === '/api/du-an/nhan-ban') {
    const f = projPath(q.id); if (!(f && fs.existsSync(f))) return sendJson(res, { ok: false, error: 'Không tìm thấy dự án' });
    const id = newProjId(); let t = fs.readFileSync(f, 'utf8'); const nm = String(q.ten || '').trim().slice(0, 80);
    if (nm) t = t.replace(/"name"\s*:\s*"(?:[^"\\]|\\.)*"/, '"name":' + JSON.stringify(nm));
    fs.writeFileSync(projPath(id), t); return sendJson(res, { ok: true, id });
  }
  if (post && p === '/api/du-an/xoa') {
    // không xóa hẳn: chuyển vào build\du-an-da-xoa để lấy lại được
    const f = projPath(q.id); if (f && fs.existsSync(f)) { fs.mkdirSync(TRASH, { recursive: true }); fs.renameSync(f, path.join(TRASH, `${projId(q.id)}-${stamp()}.json`)); }
    return sendJson(res, { ok: true });
  }
  if (get && p === '/api/project') {
    const f = fs.readdirSync(PROJ).filter(x => x.endsWith('.json')).map(x => ({ x, t: fs.statSync(path.join(PROJ, x)).mtimeMs })).sort((a, b) => b.t - a.t)[0];
    return f ? sendFile(req, res, path.join(PROJ, f.x)) : sendJson(res, {});
  }
  if (post && p === '/api/project') { const id = q.moi ? newProjId() : 'du-an-cu'; fs.writeFileSync(projPath(id), await readBody(req)); return sendJson(res, { ok: true, id }); }
  if (post && p === '/api/export') return sendJson(res, { ok: false, error: 'Bản cũ: dùng nút ⬇ Xuất video' }, 410);
  /* 🎁 công cụ miễn phí ở trang chủ: 💾 lưu file giọng đọc (kèm phụ đề .srt) / kịch bản .txt vào thư mục xuất, mở thư mục chọn sẵn file.
     {file: tên file giong-… trong media, ten: tên muốn lưu, srt?, txt?, mo: false = không mở thư mục} */
  if (post && p === '/api/cong-cu/luu') {
    const b = JSON.parse(await readBody(req) || '{}'), X = thuMucXuat().dir;
    const goc = String(b.ten || '').replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 70) || 'atd-' + stamp();
    const trong = duoi => { let t = goc + duoi; for (let k = 2; fs.existsSync(path.join(X, t)); k++) t = `${goc} (${k})${duoi}`; return t; };
    const ds = [];
    if (b.file) {
      const n = safeName(b.file), src = path.join(MEDIA, n);
      if (!/^giong-/i.test(n) || !fs.existsSync(src)) return sendJson(res, { ok: false, error: 'Không thấy file giọng đọc (đã bị xóa khỏi kho?)' }, 404);
      const t = trong(path.extname(n)); fs.copyFileSync(src, path.join(X, t)); ds.push(t);
    }
    if (b.srt) { const t = ds.length ? ds[0].replace(/\.[^.]+$/, '.srt') : trong('.srt'); fs.writeFileSync(path.join(X, t), '\ufeff' + String(b.srt).replace(/\r?\n/g, '\r\n').slice(0, 2e6)); ds.push(t); }
    if (b.txt) { const t = trong('.txt'); fs.writeFileSync(path.join(X, t), '\ufeff' + String(b.txt).replace(/\r?\n/g, '\r\n').slice(0, 2e6)); ds.push(t); }
    if (!ds.length) return sendJson(res, { ok: false, error: 'Không có gì để lưu' }, 400);
    if (b.mo !== false) { const f = path.join(X, ds[0]);
      if (WIN) spawn('explorer.exe', [`/select,"${f}"`], { windowsVerbatimArguments: true, detached: true, stdio: 'ignore' }).unref(); else spawn('open', ['-R', f], { detached: true, stdio: 'ignore' }).unref(); }
    return sendJson(res, { ok: true, ds, dir: X });
  }
  if (post && p === '/api/open-output') { spawn(WIN ? 'explorer.exe' : 'open', [thuMucXuat().dir], { detached: true, stdio: 'ignore' }).unref(); return sendJson(res, { ok: true }); }
  /* 🧠 Trợ Lý AI Edit (đợt 1, chủ shop duyệt 18/11): hồ sơ "Trợ lý đã nhớ" của từng shop (app\tro-ly\<khoá shop>.json, lib\tro-ly.mjs của phiên EDIT 2027:
     chỉ đọc / ghi file + luật, không AI, không tốn token). Khoá shop = phong_cach (sổ tay) → shop → 'chung'. Lõi chưa có / lỗi: trả ok:false, không hỏng app */
  if (p.startsWith('/api/tro-ly')) {
    let TroLy; try { TroLy = await import('./lib/tro-ly.mjs'); } catch (e) { return sendJson(res, { ok: false, chua_co: true, error: 'Trợ lý đang hoàn thiện, chưa xem được những gì đã nhớ.' }); }
    try {
      const b = post ? JSON.parse(await readBody(req) || '{}') : {}, shop = String((post ? b.shop : q.shop) || '').trim();
      if (get && p === '/api/tro-ly') return sendJson(res, Object.assign({ ok: true }, await TroLy.ds(shop)));
      if (get && p === '/api/tro-ly/ho-so') return sendJson(res, Object.assign({ ok: true }, TroLy.hoSo ? TroLy.hoSo(shop) : {}));   // 🎁 công cụ miễn phí ở trang chủ điền sẵn hồ sơ shop
      if (post && p === '/api/tro-ly/sua') return sendJson(res, { ok: true, nho: await TroLy.sua(shop, b.id, Object.assign({}, 'noi_dung' in b ? { noi_dung: String(b.noi_dung) } : {}, 'tat' in b ? { tat: !!b.tat } : {})) });
      if (post && p === '/api/tro-ly/xoa') return sendJson(res, { ok: !!(await TroLy.xoa(shop, b.id)) });
      if (post && p === '/api/tro-ly/day') { const nd = String(b.noi_dung || '').trim(); if (nd.length < 3) return sendJson(res, { ok: false, error: 'Gõ lời dặn cho Trợ lý trước (VD: luôn xưng em, gọi khách là chị).' }); return sendJson(res, Object.assign({ ok: true }, await TroLy.day(shop, nd))); }
      if (post && p === '/api/tro-ly/hoc') return sendJson(res, Object.assign({ ok: true }, await TroLy.hoc(shop, String(b.su_kien || ''), b.du_lieu || {})));
    } catch (e) { return sendJson(res, { ok: false, error: String(e.message || e).slice(0, 300) }); }
  }
  // ⚙ Cài đặt › Chạy trên: thông tin card đồ hoạ / CPU / RAM (lib\ai-may.mjs của EDIT 2027; chưa có / lỗi thì báo không đọc được, không làm hỏng bảng)
  if (get && p === '/api/may-thiet-bi') {
    try { const AiMay = await import('./lib/ai-may.mjs'); return sendJson(res, Object.assign({ ok: true }, AiMay.thietBi())); }
    catch (e) { return sendJson(res, { ok: false, error: String(e.message || e).slice(0, 200) }); }
  }
  // 📁 hộp chọn thư mục của máy (⚙ Cài đặt › Thư mục xuất): trả đường dẫn đã chọn, bấm Hủy thì trống
  if (post && p === '/api/chon-thu-muc') {
    const dau = thuMucXuat().dir;
    if (WIN) {
      const r = await run(HE_THONG, ['chon-thu-muc', dau, 'Chọn thư mục lưu video xuất ra'], { timeout: 10 * 60e3 });
      return sendJson(res, { ok: true, dir: r.out.trim().split(/\r?\n/).pop() || '' });
    }
    const r = await run('osascript', ['-e', 'POSIX path of (choose folder with prompt "Chọn thư mục lưu video xuất ra")'], { timeout: 10 * 60e3 });
    return sendJson(res, { ok: true, dir: r.code === 0 ? r.out.trim().replace(/\/$/, '') : '' });
  }
  /* 📂 hộp chọn video / ảnh nhớ thứ tự bấm (chủ shop 27/11: "khi open bấm ctrl cái nào trước thì edit theo sắp xếp như vậy"): hộp chọn file của Windows
     trả file theo thứ tự hiển thị, nên dùng LDH-he-thong.exe chon-file (theo dõi từng lần chọn): ds đúng thứ tự bấm + lan_luot (chọn từng file một, từ 2 file).
     Trang chép từng file vào kho qua /api/chon-clip/chep?id=&i= (khỏi tải lên; chỉ chép file vừa chọn trong hộp, không nhận đường dẫn lạ).
     Mac / thiếu exe / exe lỗi: ok:false → trang dùng hộp chọn của trình duyệt như cũ */
  if (post && p === '/api/chon-clip') {
    if (!WIN || !fs.existsSync(HE_THONG)) return sendJson(res, { ok: false, khong_co: true, error: 'Máy này dùng hộp chọn file của trình duyệt' });
    const r = await run(HE_THONG, ['chon-file', 'Chọn video / ảnh  ·  giữ Ctrl, bấm lần lượt từng clip theo thứ tự muốn dựng'], { timeout: 60 * 60e3 });
    let d = null; try { d = JSON.parse(r.out.trim().split(/\r?\n/).pop()); } catch {}
    if (r.code || !d || !Array.isArray(d.ds)) return sendJson(res, { ok: false, khong_co: true, error: 'Hộp chọn file lỗi ' + String(r.err || r.code).trim().slice(0, 200) });
    const ds = d.ds.filter(f => typeof f === 'string' && (kindOf(f) === 'video' || kindOf(f) === 'image') && fs.existsSync(f));
    const id = rid(); CHON_CLIP.set(id, ds); setTimeout(() => CHON_CLIP.delete(id), 60 * 60e3).unref();
    return sendJson(res, { ok: true, id, lan_luot: !!d.lan_luot && ds.length > 1, ds: ds.map(f => ({ name: safeName(f), size: fs.statSync(f).size })) });
  }
  if (post && p === '/api/chon-clip/chep') {
    const src = (CHON_CLIP.get(String(q.id || '')) || [])[parseInt(q.i, 10)];
    if (!src) return sendJson(res, { ok: false, error: 'Lượt chọn đã quá 1 giờ, bấm chọn clip lại' });
    const n = safeName(src), dst = path.join(MEDIA, n);
    if (path.resolve(src).toLowerCase() !== path.resolve(dst).toLowerCase()) await fsp.copyFile(src, dst);   // file trong chính kho thì khỏi chép
    if (kindOf(n) === 'video') queueProxy(n);
    return sendJson(res, { ok: true, name: n });
  }

  if (get && p === '/api/thong-tin') {
    const phienBan = fs.readFileSync(path.join(ROOT, 'phien-ban.txt'), 'utf8').trim();
    return sendJson(res, { ok: true, phien_ban: phienBan, local: true });
  }
  if (post && p === '/api/gop-y') {
    const body = JSON.parse(await readBody(req) || '{}');
    const noiDung = String(body.noi_dung || '').trim();
    const anh = String(body.anh || '');
    if (noiDung.length < 3 || noiDung.length > 20000 || anh.length > 8000000)
      return sendJson(res, { ok: false, error: 'Nội dung hoặc ảnh đính kèm không hợp lệ.' }, 400);
    const dir = thuMucXuat().dir;
    fs.mkdirSync(dir, { recursive: true });
    const ten = ['bao-loi', stamp(), rid(4)].join('-') + '.json';
    const baoCao = { ngay: new Date().toISOString(), loai: String(body.loai || ''), noi_dung: noiDung, lien_he: String(body.lien_he || ''), anh };
    fs.writeFileSync(path.join(dir, ten), JSON.stringify(baoCao, null, 2), { flag: 'wx' });
    return sendJson(res, { ok: true, file: ten });
  }

  // 📚 sổ tay edit của Claude: xem danh sách, xem 1 bài, dạy thêm (lời dặn / phong cách video / tài liệu), sửa, xóa bài
  if (get && p === '/api/so-tay') return sendJson(res, SoTay.dsBai().map(({ noi_dung, ...b }) => b));
  if (get && p === '/api/so-tay/doc') { const b = SoTay.docBai(q.file); return b ? sendJson(res, b) : sendJson(res, { ok: false, error: 'Không có bài này' }, 404); }
  if (post && p === '/api/so-tay/ghi') {
    // lời dặn khách gõ tay / phong cách video đang mở: ghi thẳng thành bài, không tốn token
    const b = JSON.parse(await readBody(req));
    if (String(b.noi_dung || '').trim().length < 10) return sendJson(res, { ok: false, error: 'Nội dung quá ngắn' });
    return sendJson(res, Object.assign({ ok: true }, SoTay.ghiBai({ tieu_de: b.tieu_de, noi_dung: b.noi_dung, shop: b.shop, nganh: b.nganh, nguon: b.nguon, tom_tat: b.tom_tat })));
  }
  if (post && p === '/api/so-tay/them') {
    const ai = q.ai || 'claude';
    if (!['chatgpt', 'claude'].includes(ai)) return sendJson(res, {ok: false, error: 'Chọn ChatGPT / Codex hoặc Claude'}, 400);
    const n = safeName(q.name), dir = path.join(BUILD, 'so-tay-nhap', `${stamp()}-${rid(4)}`); fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, n);
    await new Promise((ok, no) => { const w = fs.createWriteStream(f); req.pipe(w); w.on('finish', ok); w.on('error', no); req.on('error', no); });
    if (/\.zip$/i.test(n)) {
      // chỉ lấy file chữ ra khỏi zip (bỏ video, nhạc, ảnh, file máy)
      const r = await run('tar', ['-xf', f, '-C', dir, '--exclude=*.mp4', '--exclude=*.mov', '--exclude=*.mp3', '--exclude=*.wav', '--exclude=*.jsonl', '--exclude=*.png', '--exclude=*.jpg', '--exclude=*.ttf', '--exclude=*.exe', '--exclude=*.dll']);
      fs.rmSync(f, { force: true });
      if (r.code !== 0) return sendJson(res, { ok: false, error: 'Không giải nén được file zip: ' + r.err.slice(0, 200) });
    }
    const out = path.join(BUILD, `hoc-so-tay-${rid()}.json`);
    return sendJson(res, { ok: true, id: startJob('viet', ['hoc-so-tay', dir, out, n, String(q.shop || ''), String(q.nganh || ''), ai], out) });
  }
  if (post && p === '/api/so-tay/sua') {
    // ✏ khách sửa bài: cất bản cũ vào build\so-tay-ban-cu rồi ghi đè
    const n = safeName(q.file), src = path.join(ROOT, 'so-tay', n), b = JSON.parse(await readBody(req));
    if (!fs.existsSync(src)) return sendJson(res, { ok: false, error: 'Không có bài này' }, 404);
    const d = path.join(BUILD, 'so-tay-ban-cu'); fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(src, path.join(d, `${stamp()}-${n}`));
    return sendJson(res, Object.assign({ ok: true }, SoTay.suaBai(n, { tieu_de: b.tieu_de, noi_dung: b.noi_dung, shop: b.shop, nganh: b.nganh, tom_tat: b.tom_tat })));
  }
  if (post && p === '/api/so-tay/chuyen') {
    // 📁 chuyển bài sang sổ tay khác / 🏷 gắn, gỡ ngành (thẻ bài): cất bản cũ như ✏ sửa, rồi chỉ đổi sổ và / hoặc ngành (khóa nào không gửi thì giữ nguyên)
    const n = safeName(q.file), src = path.join(ROOT, 'so-tay', n), b = JSON.parse(await readBody(req) || '{}');
    if (!fs.existsSync(src)) return sendJson(res, { ok: false, error: 'Không có bài này' }, 404);
    // mỗi lần đổi 1 bản cũ riêng (bấm gỡ / gắn liền tay trong cùng 1 giây không đè mất bản trước)
    const d = path.join(BUILD, 'so-tay-ban-cu'); fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(src, path.join(d, `${stamp()}-${rid(4)}-${n}`));
    return sendJson(res, Object.assign({ ok: true }, SoTay.chuyenBai(n, { shop: b.shop, nganh: b.nganh })));
  }
  if (post && p === '/api/so-tay/xoa') {
    const n = safeName(q.file), src = path.join(ROOT, 'so-tay', n);
    if (fs.existsSync(src)) { const d = path.join(BUILD, 'so-tay-da-xoa'); fs.mkdirSync(d, { recursive: true }); fs.renameSync(src, path.join(d, `${stamp()}-${n}`)); }
    return sendJson(res, { ok: true });
  }
  if (post && p === '/api/khoi-dong-lai') {
    if (HOST_TOKEN) return sendJson(res, { ok: true });
    sendJson(res, { ok: true });
    spawn(NODE, [path.join(ROOT, 'server.mjs'), '--port', String(PORT), '--restart'], { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true }).unref();
    setTimeout(() => process.exit(0), 300); return;
  }
  // phần mềm Dinh Hung Luu.exe: hỏi trước khi đóng (đang xuất video / AI đang edit…) rồi tắt hẳn server
  if (get && p === '/api/dang-lam') {
    const ds = [...JOBS.values()].filter(j => j.exit === null && !j.huy).map(j => j.kind).concat(Shotcraft.activeJobs().map(()=> 'render-shotcraft'));
    return sendJson(res, { ok: true, viec: ds.length, loai: ds });
  }
  if (post && p === '/api/tat') {
    if (HOST_TOKEN) return sendJson(res, { ok: false, error: 'Đóng ứng dụng từ cửa sổ chính.' }, 403);
    if (req.headers['x-atd-app'] !== '1') return sendJson(res, { ok: false, error: 'Chỉ phần mềm Studio được tắt' }, 403);
    sendJson(res, { ok: true });
    for (const j of JOBS.values()) if (j.exit === null) await killTree(j.p.pid);
    Shotcraft.cancelAll();
    if (proxyProc) try { proxyProc.kill(); } catch {}
    setTimeout(() => process.exit(0), 200); return;
  }
  sendJson(res, { ok: false, error: 'Not found' }, 404);
}

const onReq = (req, res) => {
  const localHosts = LOOPBACK.map(host => host + ':' + PORT);
  const origin = req.headers.origin;
  if (!localHosts.includes(req.headers.host) || (origin && !localHosts.some(host => origin === 'http://' + host)) ||
      (req.headers['sec-fetch-site'] === 'cross-site' && (HOST_TOKEN || req.url.startsWith('/api/')))) {
    return sendJson(res, { ok: false, error: 'Studio chỉ nhận yêu cầu từ máy này.' }, 403);
  }
  const t0 = Date.now(), url = new URL(req.url, 'http://localhost');
  if (HOST_TOKEN) {
    const cookie = 'ldh_studio_' + PORT + '=';
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self' " + LOOPBACK.map(h => 'http://' + h + ':' + PARENT_PORT).join(' '));
    if (req.method === 'GET' && url.pathname === '/phien-tich-hop' && url.searchParams.get('ma') === HOST_TOKEN) {
      const id = projId(url.searchParams.get('du_an'));
      res.writeHead(303, { 'Set-Cookie': cookie + HOST_TOKEN + '; Path=/; HttpOnly; SameSite=Strict',
        Location: id ? '/?du_an=' + id : '/', 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (!(req.headers.cookie || '').split(';').some(value => value.trim() === cookie + HOST_TOKEN))
      return sendJson(res, { ok: false, error: 'Mở Trình dựng từ cửa sổ ứng dụng chính.' }, 403);
  }
  logLine(`${hhmm()} > ${req.method} ${req.url}`);
  res.on('finish', () => logLine(`${hhmm()} < ${Date.now() - t0}ms`));
  handle(req, res, url).catch(e => {
    console.log('Loi:', e.message);
    if (!res.headersSent) sendJson(res, { ok: false, error: e.message }, 500); else res.destroy();
  });
};
const server = http.createServer(onReq);
server.keepAliveTimeout = 5000;
// Windows hỏi "localhost" bằng IPv6 (::1) trước: không nghe cả ở đó thì mỗi lần nối chờ ~2 giây
// (lối tắt Desktop đợi tới 3 phút mới mở cửa sổ). Máy tắt IPv6 thì bỏ qua.
function ngheIPv6() {
  const s6 = http.createServer(onReq); s6.keepAliveTimeout = 5000;
  let t6 = 0;
  s6.on('error', e => {
    if (e.code === 'EADDRINUSE' && t6++ < 40) return setTimeout(() => s6.listen(PORT, '::1'), 250);
    console.log('Khong nghe duoc [::1]:' + PORT, e.code);
  });
  s6.listen(PORT, '::1');
}
let tries = 0;
server.on('error', e => {
  if (e.code === 'EADDRINUSE') {
    // Khởi động lại thì đợi cổng rảnh; nếu vẫn bận, báo lỗi cho cửa sổ Studio.
    if (process.argv.includes('--restart') && tries++ < 40) return setTimeout(() => server.listen(PORT, '127.0.0.1'), 250);
    console.error(`Khong mo duoc Studio: cong ${PORT} dang duoc chuong trinh khac su dung (EADDRINUSE).`);
    process.exit(1);
  }
  throw e;
});
server.listen(PORT, '127.0.0.1', () => {
  PORT = server.address().port;
  process.env.ATD_STUDIO_PORT = String(PORT);
  ngheIPv6();
  if (HOST_TOKEN) {
    process.send?.({ port: PORT });
    process.once('disconnect', async () => {
      await Promise.all([...JOBS.values()].filter(j => j.exit === null && j.p.pid).map(j => killTree(j.p.pid)));
      Shotcraft.cancelAll();
      if (proxyProc?.pid) await killTree(proxyProc.pid);
      process.exit(0);
    });
  }
  console.log(`Dinh Hung Luu dang chay: http://localhost:${PORT}/  (dong cua so nay de tat)`);
  if (process.argv.includes('--open')) spawn(WIN ? 'cmd.exe' : 'open', WIN ? ['/c', 'start', '', `http://localhost:${PORT}/`] : [`http://localhost:${PORT}/`], { detached: true, stdio: 'ignore' }).unref();
  listMedia().catch(() => {});   // làm nóng: đọc thông tin + xếp hàng tạo bản xem trước
});
