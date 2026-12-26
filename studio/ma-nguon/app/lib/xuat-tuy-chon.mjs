/* ⬇ Tùy chọn xuất video như CapCut (chủ shop 24/11/2026: "thêm phần xuất video: tên xuất, định dạng, độ phân giải, fps 25, 30, 50, 60…",
   "có chọn thư mục xuất", "các mục cần thiết khi xuất giống capcut"):
   ☑ Video (độ phân giải, tốc độ bit, bộ mã hoá, định dạng, tốc độ khung hình) · ☐ Âm thanh riêng · ☐ GIF · ☐ Phụ đề (.srt / .txt).
   Tên file + thư mục lưu: server.mjs. Dùng chung: server.mjs (/api/job/render, /api/xuat/tuy-chon) và
   `tao-video.mjs render <model.json> <ra> --tuy-chon <tuy-chon.json>`.
   - Không đổi gì (☑ Video MP4 · H.264 · 1080p · 30 fps · bit đề xuất, không tích thêm mục nào): không dùng file này, HyperFrames xuất thẳng như trước.
   - Có đổi: HyperFrames dựng bản gốc MP4 H.264 SDR đúng fps (4K của khung 9:16 / 1:1 / 16:9 dựng nét thật bằng --resolution),
     rồi FFmpeg đi kèm đổi cỡ (lanczos) / nén theo bộ mã hoá + định dạng + tốc độ bit đã chọn; MOV H.264 đúng cỡ thì chỉ đóng gói lại.
     Âm thanh / GIF lấy từ bản gốc; phụ đề lấy từ chữ phụ đề của dự án (chỉ xuất phụ đề thì không cần dựng).
   - Bản gốc tạm nằm cạnh file xuất: .<tên>.goc.mp4 (✕ Hủy xuất thì máy chủ xoá cùng các file dở).
   - Xong soát lại video bằng ffprobe: sai mã hoá / cỡ / fps thì báo lỗi, không im lặng. Dòng cuối "@xuat-xong {files, bo}" cho trang biết file nào đã ra.
   - 🏷 Dự án có giọng đọc AI / AI edit / chữ AI viết (lib/nhan-ai.js): bản gốc đã có dấu từ renderModel; video đổi định dạng, âm thanh, GIF
     cũng ghi dấu "có nội dung tạo bằng AI" (metadata / khối chú thích GIF). Dự án không dùng AI: lệnh FFmpeg y như trước. */
import fs from 'fs';
import path from 'path';
import { spawn, spawnSync, execFile } from 'child_process';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

export const DINH_DANG = { mp4: { ten: 'MP4', duoi: '.mp4' }, mov: { ten: 'MOV', duoi: '.mov' }, webm: { ten: 'WebM', duoi: '.webm' } };
// bộ mã hoá: tên ffprobe báo ra + bộ mã hoá FFmpeg phải có (WebM luôn VP9)
export const MA_HOA = { h264: { ten: 'H.264', ma: 'h264', can: ['libx264'] }, h265: { ten: 'H.265', ma: 'hevc', can: ['libx265'] }, vp9: { ten: 'VP9', ma: 'vp9', can: ['libvpx-vp9', 'libopus'] } };
export const PHAN_GIAI = { '480p': 480, '720p': 720, '1080p': 1080, '2k': 1440, '4k': 2160 };   // cạnh ngắn của video (px)
export const FPS = [24, 25, 30, 50, 60];
export const BIT = ['thap', 'de_xuat', 'cao'];   // tốc độ bit như CapCut: thấp hơn / đề xuất / cao hơn (đổi mức CRF)
export const AM_THANH = { mp3: { ten: 'MP3', duoi: '.mp3', can: ['libmp3lame'], args: ['-c:a', 'libmp3lame', '-b:a', '192k'] }, wav: { ten: 'WAV', duoi: '.wav', can: ['pcm_s16le'], args: ['-c:a', 'pcm_s16le'] },
  aac: { ten: 'AAC', duoi: '.m4a', can: ['aac'], args: ['-c:a', 'aac', '-b:a', '192k'] }, flac: { ten: 'FLAC', duoi: '.flac', can: ['flac'], args: ['-c:a', 'flac'] } };
export const GIF = { '240p': 240, '320p': 320, '480p': 480 };
export const PHU_DE = { srt: '.srt', txt: '.txt' };
export const MAC_DINH = Object.freeze({ video: true, dinh_dang: 'mp4', ma_hoa: 'h264', phan_giai: '1080p', fps: 30, bit: 'de_xuat',
  am_thanh: false, am_dang: 'mp3', gif: false, gif_co: '320p', phu_de: false, phu_de_dang: 'srt' });
const KHUNG = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080] };   // = lib/dung-video.js KHUNG
const HF_4K = { '9:16': 'portrait-4k', '1:1': 'square-4k', '16:9': 'landscape-4k' };   // 4:5 không có cỡ 4K của HyperFrames: phóng từ 1080p
const CRF = { h264: { thap: 23, de_xuat: 17, cao: 13 }, h265: { thap: 27, de_xuat: 21, cao: 17 } };
const CRF_HF = { thap: 23, cao: 13 };   // H.264 HyperFrames ra thẳng: đề xuất = mức "looks" (CRF 16) của HyperFrames, như trước
const CRF_VP9 = { '480p': 33, '720p': 32, '1080p': 31, '2k': 24, '4k': 15 }, BU_VP9 = { thap: 6, de_xuat: 0, cao: -6 };   // mức Google khuyên cho VP9

const tich = v => v === true || v === 'true' || v === '1' || v === 1 || v === 'on';
// lựa chọn hợp lệ; thiếu / sai thì lấy mặc định; không tích mục nào thì vẫn xuất video
export function chuan(o) {
  o = o || {};
  const s = k => String(o[k] ?? '').toLowerCase(), f = parseInt(o.fps, 10);
  let dd = s('dinh_dang'), mh = s('ma_hoa');
  if (dd === 'mp4-h265') { dd = 'mp4'; mh = mh || 'h265'; }   // tên cũ của bản thử đầu
  const r = { video: 'video' in o ? tich(o.video) : true, dinh_dang: DINH_DANG[dd] ? dd : MAC_DINH.dinh_dang, ma_hoa: MA_HOA[mh] ? mh : MAC_DINH.ma_hoa,
    phan_giai: PHAN_GIAI[s('phan_giai')] ? s('phan_giai') : MAC_DINH.phan_giai, fps: FPS.includes(f) ? f : MAC_DINH.fps, bit: BIT.includes(s('bit')) ? s('bit') : MAC_DINH.bit,
    am_thanh: tich(o.am_thanh), am_dang: AM_THANH[s('am_dang')] ? s('am_dang') : MAC_DINH.am_dang,
    gif: tich(o.gif), gif_co: GIF[s('gif_co')] ? s('gif_co') : MAC_DINH.gif_co,
    phu_de: tich(o.phu_de), phu_de_dang: PHU_DE[s('phu_de_dang')] ? s('phu_de_dang') : MAC_DINH.phu_de_dang };
  if (r.dinh_dang === 'webm') r.ma_hoa = 'vp9'; else if (r.ma_hoa === 'vp9') r.ma_hoa = 'h264';
  if (!r.video && !r.am_thanh && !r.gif && !r.phu_de) r.video = true;
  return r;
}
export function laMacDinh(o) {
  const bo = { am_dang: !o.am_thanh, gif_co: !o.gif, phu_de_dang: !o.phu_de };   // mục con của ô không tích: không tính
  return Object.keys(MAC_DINH).every(k => bo[k] || o[k] === MAC_DINH[k]);
}
// đuôi các file sẽ ra, file chính (video, không có thì âm thanh, GIF, phụ đề) đứng đầu
export const duoiTatCa = o => [o.video && DINH_DANG[o.dinh_dang].duoi, o.am_thanh && AM_THANH[o.am_dang].duoi, o.gif && '.gif', o.phu_de && PHU_DE[o.phu_de_dang]].filter(Boolean);
// chỉ xuất phụ đề: không dựng video (không tính lượt xuất video của key dùng thử)
export const chiPhuDe = o => !o.video && !o.am_thanh && !o.gif;
// [rộng, cao] theo khung dự án (cạnh ngắn 1080) + cạnh ngắn muốn có (số chẵn)
function coTheo(khung, canh) { const [w, h] = KHUNG[khung] || KHUNG['9:16'], k = canh / 1080; return [w, h].map(x => Math.round(x * k / 2) * 2); }
export const coVideo = (khung, phan_giai) => coTheo(khung, PHAN_GIAI[phan_giai] || 1080);

// bộ mã hoá FFmpeg của máy này → {h264, h265, vp9, mp3, wav, aac, flac, gif: xuất được không}. Không đọc được danh sách thì không chặn gì (lỗi thật báo lúc xuất)
const NHO_MA = new Map();
export function hoTro(ffmpeg) {
  if (!NHO_MA.has(ffmpeg)) NHO_MA.set(ffmpeg, new Promise(ok => execFile(ffmpeg, ['-hide_banner', '-encoders'], { windowsHide: true, maxBuffer: 8 << 20 }, (e, out) => {
    const co = new Set();
    for (const l of String(out || '').split(/\r?\n/)) { const m = /^\s*[VAS][A-Z.]{5}\s+(\S+)/.exec(l); if (m) co.add(m[1]); }
    if (!co.has('libx264') && !co.has('aac')) NHO_MA.delete(ffmpeg);   // chạy hỏng: lần sau đọc lại
    ok(co);
  })));
  const can = Object.assign({}, ...Object.entries(MA_HOA).map(([k, v]) => ({ [k]: v.can })), ...Object.entries(AM_THANH).map(([k, v]) => ({ [k]: v.can })), { gif: ['gif'] });
  return NHO_MA.get(ffmpeg).then(co => Object.fromEntries(Object.entries(can).map(([k, ds]) => [k, co.size < 5 || ds.every(m => co.has(m))])));
}

// HyperFrames của máy khách cài theo bản mới nhất lúc cài (tools\ không theo gói nâng cấp): hỏi `render --help` xem có cờ nào, nhớ theo số phiên bản + bộ cờ hỏi
const HOI = ['--fps', '--resolution', '--sdr', '--crf'];
function hfCo(hfBin, node, buildDir) {
  let ver = ''; try { ver = JSON.parse(fs.readFileSync(path.join(path.dirname(hfBin), '..', 'package.json'), 'utf8')).version || ''; } catch {}
  const f = path.join(buildDir, 'hf-tuy-chon.json');
  try { const c = JSON.parse(fs.readFileSync(f, 'utf8')); if (c.ver === ver && c.hoi === HOI.join(' ') && Array.isArray(c.co)) return new Set(c.co); } catch {}
  const r = spawnSync(node, [hfBin, 'render', '--help'], { encoding: 'utf8', timeout: 60000, windowsHide: true, env: Object.assign({}, process.env, { HYPERFRAMES_SKIP_SKILLS: '1' }) });
  const t = String(r.stdout || '') + String(r.stderr || ''), co = HOI.filter(x => new RegExp(x + '[=\\s]').test(t));
  if (/usage/i.test(t)) try { fs.mkdirSync(buildDir, { recursive: true }); fs.writeFileSync(f, JSON.stringify({ ver, hoi: HOI.join(' '), co })); } catch {}
  return new Set(co);
}

function doc(ffprobe, f) {
  const r = spawnSync(ffprobe, ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt:format=duration', '-of', 'json', f], { encoding: 'utf8', windowsHide: true });
  let j = {}; try { j = JSON.parse(r.stdout || '{}'); } catch {}
  const ds = j.streams || [], v = ds.find(s => s.codec_type === 'video') || {}, a = ds.find(s => s.codec_type === 'audio'), [n, d] = String(v.r_frame_rate || '0/1').split('/').map(Number);
  return { ma: v.codec_name || '', w: v.width || 0, h: v.height || 0, fps: d ? n / d : 0, pix: v.pix_fmt || '', am: a ? a.codec_name : '', dai: parseFloat((j.format || {}).duration) || 0 };
}

// FFmpeg chạy nền, in tiến độ "@hf-progress" như HyperFrames (code xuat_doi, ten = việc đang làm) để thanh xuất video chạy tiếp
function chayFfmpeg(ffmpeg, args, { tong, fps, ten, pct }) {
  return new Promise((ok, no) => {
    const p = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-y', ...args], { windowsHide: true });
    let du = '', loi = '', cu = -1;
    p.stdout.on('data', b => {
      du += b; let i;
      while ((i = du.indexOf('\n')) >= 0) {
        const m = /^out_time_(?:us|ms)=(\d+)/.exec(du.slice(0, i).trim()); du = du.slice(i + 1);
        if (!m || !(tong > 0)) continue;
        const t = Math.min(tong, +m[1] / 1e6), phan = pct(t / tong);
        if (phan !== cu) { cu = phan; console.log('@hf-progress ' + JSON.stringify(Object.assign({ pct: phan, code: 'xuat_doi', ten }, fps ? { done: Math.round(t * fps), total: Math.round(tong * fps) } : {}))); }
      }
    });
    p.stderr.on('data', b => { loi = (loi + b).slice(-4000); });
    p.on('error', no);
    p.on('close', c => c === 0 ? ok() : no(new Error(`FFmpeg lỗi (${c}): ${loi.trim().split(/\r?\n/).slice(-3).join(' ')}`)));
  });
}

// bản gốc (g = thông tin ffprobe) → video đúng bộ mã hoá / định dạng / cỡ / fps / tốc độ bit
function lenhVideo(vao, ra, o, g, W, H, dau = []) {   // dau: tham số ghi dấu nội dung AI (rỗng = không dùng AI)
  const mh = o.ma_hoa, loc = [], doiCo = g.w !== W || g.h !== H;
  if (doiCo) loc.push(`scale=${W}:${H}:flags=lanczos`);
  if (Math.abs(g.fps - o.fps) > 0.01) loc.push(`fps=${o.fps}`);
  const chiGoi = mh === 'h264' && o.bit === 'de_xuat' && !loc.length && g.ma === 'h264' && g.pix === 'yuv420p';   // MOV đúng cỡ, đúng fps: đóng gói lại, không nén lại
  const mau = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
  const args = ['-i', vao, '-map', '0:v:0', '-map', '0:a:0?'];
  if (chiGoi) args.push('-c', 'copy');
  else {
    if (loc.length) args.push('-vf', loc.join(','));
    if (mh === 'h264') args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', String(CRF.h264[o.bit]), '-pix_fmt', 'yuv420p', ...mau);
    else if (mh === 'h265') args.push('-c:v', 'libx265', '-preset', 'medium', '-crf', String(CRF.h265[o.bit]), '-pix_fmt', 'yuv420p', '-tag:v', 'hvc1', '-x265-params', 'log-level=error', ...mau);
    else args.push('-c:v', 'libvpx-vp9', '-crf', String(Math.min(50, Math.max(4, CRF_VP9[o.phan_giai] + BU_VP9[o.bit]))), '-b:v', '0', '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1', '-pix_fmt', 'yuv420p', ...mau);
    args.push(...(mh === 'vp9' ? ['-c:a', 'libopus', '-b:a', '160k'] : ['-c:a', 'copy']));
  }
  args.push(...dau);
  if (o.dinh_dang !== 'webm') args.push('-movflags', dau.length ? '+faststart+use_metadata_tags' : '+faststart');   // có dấu AI: metadata dạng mdta (nhan-ai.js movflags)
  args.push('-f', o.dinh_dang, ra);
  const ten = chiGoi ? 'Đóng gói MOV' : mh === 'h265' ? 'Nén H.265' : mh === 'vp9' ? 'Nén WebM' : doiCo ? `Đổi cỡ ${W}×${H}` : loc.length ? `Đổi ${o.fps} fps` : 'Nén theo tốc độ bit';
  return { args, ten, nang: chiGoi ? 0.05 : mh === 'h264' ? 0.4 : 1 };
}

const doiTen = (a, b) => { try { fs.renameSync(a, b); } catch (e) { if (e.code !== 'EXDEV') throw e; fs.copyFileSync(a, b); fs.rmSync(a, { force: true }); } };
const gio = s => { const ms = Math.max(0, Math.round(s * 1000)), p = (x, n = 2) => String(x).padStart(n, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
// chữ phụ đề của dự án (role caption) → SRT / TXT; dấu * (chữ nhấn màu) bỏ đi
function phuDe(model, dang) {
  const cau = (model.texts || []).filter(t => t && t.role === 'caption' && String(t.text || '').replace(/\*/g, '').trim())
    .map(t => ({ a: +t.start || 0, b: (+t.start || 0) + Math.max(0.1, +t.dur || 0), text: String(t.text).replace(/\*/g, '').replace(/\s*\n\s*/g, '\n').trim() })).sort((x, y) => x.a - y.a);
  if (!cau.length) return '';
  return '﻿' + (dang === 'txt' ? cau.map(c => c.text).join('\r\n') : cau.map((c, i) => `${i + 1}\r\n${gio(c.a)} --> ${gio(c.b)}\r\n${c.text.replace(/\n/g, '\r\n')}\r\n`).join('\r\n')) + '\r\n';
}

/* Xuất dự án theo lựa chọn. ra = đường dẫn file chính (server.mjs đã chọn tên chưa trùng cho mọi đuôi); các file khác cùng tên, khác đuôi.
   h = {renderModel, ffmpeg, ffprobe, node, tools, buildDir, log} → {dir, file, files, bo, w, h, fps, ma, seconds} */
export async function xuat(model, ra, lc, h) {
  const o = chuan(lc), thuMuc = path.dirname(ra), ten = path.parse(ra).name, file = d => path.join(thuMuc, ten + d);
  const khung = KHUNG[model.khung] ? model.khung : '9:16', [W, H] = coVideo(khung, o.phan_giai);
  const TEN = { h264: 'video H.264', h265: 'video H.265', vp9: 'video WebM', mp3: 'âm thanh MP3', wav: 'âm thanh WAV', aac: 'âm thanh AAC', flac: 'âm thanh FLAC', gif: 'GIF' };
  const ht = await hoTro(h.ffmpeg), thieu = [o.video && o.ma_hoa, o.am_thanh && o.am_dang, o.gif && 'gif'].filter(k => k && !ht[k]);
  if (thieu.length) throw new Error(`FFmpeg trên máy này chưa xuất được ${thieu.map(k => TEN[k]).join(', ')}. Chọn MP4 · H.264 hoặc bỏ mục đó; muốn dùng thì chạy lại file Setup Dinh Hung Luu để cài lại FFmpeg.`);
  const tam = path.join(thuMuc, `.${ten}.goc.mp4`), files = [], bo = [];
  let kq = { dir: '', seconds: 0, w: 0, h: 0, fps: 0, ma: '' };
  let N = null, ai = []; try { N = require('./nhan-ai.js'); ai = N.lyDo(model); } catch { N = null; }   // 🏷 dự án có dùng AI không
  const dau = d => N ? N.thamSo(ai, { dang: d }) : [];   // theo đuôi file ra (MP4 / MOV / M4A: khóa mdta; WebM / MP3 / FLAC: tên viết HOA)
  const dauGif = f => { if (!N || !ai.length) return; try { const b = fs.readFileSync(f), m = !N.gifCoNhan(b) && N.ganGif(b, ai); if (m) fs.writeFileSync(f, m); } catch (e) { h.log('⚠ Chưa ghi được dấu nội dung AI vào GIF:', e.message); } };
  try {
    if (!chiPhuDe(o)) {
      const hfBin = [path.join(h.tools, 'node', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs'), path.join(h.tools, 'node', 'lib', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs')].find(f => fs.existsSync(f));
      const co = hfBin ? hfCo(hfBin, h.node, h.buildDir) : new Set(), them = [];
      if (co.has('--sdr')) them.push('--sdr');   // video HDR (iPhone) cũng ra 8-bit đúng bộ mã hoá đã chọn
      if (o.video && o.fps !== 30 && co.has('--fps')) them.push('--fps', String(o.fps));   // chỉ lấy âm thanh / GIF: dựng 30 fps như thường
      const net = o.video && o.phan_giai === '4k' && HF_4K[khung] && co.has('--resolution');
      if (net) them.push('--resolution', HF_4K[khung]);
      const [w0, h0] = KHUNG[khung].map(x => net ? x * 2 : x), raV = o.video ? file(DINH_DANG[o.dinh_dang].duoi) : '';
      // MP4 H.264 đúng cỡ: HyperFrames ra thẳng file xuất (tốc độ bit khác đề xuất thì đặt --crf luôn); còn lại ra bản gốc tạm rồi FFmpeg làm tiếp
      const thang = o.video && o.dinh_dang === 'mp4' && o.ma_hoa === 'h264' && w0 === W && h0 === H, crfHF = thang && o.bit !== 'de_xuat' && co.has('--crf');
      if (crfHF) them.push('--crf', String(CRF_HF[o.bit]));
      const r = h.renderModel(model, thang ? raV : tam, h.log, them), g = doc(h.ffprobe, r.file);
      kq = Object.assign(kq, { dir: r.dir, seconds: r.seconds });
      const doiV = o.video && (o.dinh_dang !== 'mp4' || o.ma_hoa !== 'h264' || g.w !== W || g.h !== H || Math.abs(g.fps - o.fps) > 0.01 || g.ma !== 'h264' || g.pix !== 'yuv420p' || (o.bit !== 'de_xuat' && !crfHF));
      if (doiV && r.file === raV) doiTen(raV, tam);
      else if (o.video && !doiV && r.file !== raV) doiTen(r.file, raV);
      // các bước FFmpeg sau khi dựng; thanh tiến độ chia theo độ nặng từng bước
      const nguon = () => fs.existsSync(tam) ? tam : raV;
      const buoc = [];
      if (doiV) { const L = lenhVideo(tam, raV, o, g, W, H, dau(o.dinh_dang)); buoc.push({ nang: L.nang, chay: pct => chayFfmpeg(h.ffmpeg, L.args, { tong: g.dai, fps: o.fps, ten: L.ten, pct }), xoa: raV }); }
      if (o.am_thanh && !g.am) bo.push('Video không có tiếng nên không có file âm thanh.');
      else if (o.am_thanh) {
        const a = AM_THANH[o.am_dang], raA = file(a.duoi);
        buoc.push({ nang: 0.05, xoa: raA, file: raA, chay: pct => chayFfmpeg(h.ffmpeg, ['-i', nguon(), '-vn', '-map', '0:a:0', ...(o.am_dang === 'aac' && g.am === 'aac' ? ['-c:a', 'copy'] : a.args), ...dau(a.duoi), ...(o.am_dang === 'aac' && ai.length ? ['-movflags', '+use_metadata_tags'] : []), raA], { tong: g.dai, ten: `Xuất âm thanh ${a.ten}`, pct }) });
      }
      if (o.gif) {
        const [gw, gh] = coTheo(khung, GIF[o.gif_co]), raG = file('.gif');
        buoc.push({ nang: 0.3, xoa: raG, file: raG, chay: pct => chayFfmpeg(h.ffmpeg, ['-i', nguon(), '-an', '-vf', `fps=12,scale=${gw}:${gh}:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, '-loop', '0', raG], { tong: g.dai, fps: 12, ten: `Tạo GIF ${gw}×${gh}`, pct }).then(() => dauGif(raG)) });
      }
      const tong = buoc.reduce((s, b) => s + b.nang, 0) || 1;
      let xong = 0;
      if (buoc.length) h.log(`Xuất tiếp: ${buoc.length} bước sau khi dựng…`);
      for (const b of buoc) {
        const truoc = xong;
        try { await b.chay(f => Math.min(99, Math.floor((truoc + f * b.nang) / tong * 100))); }
        catch (e) { fs.rmSync(b.xoa, { force: true }); throw e; }
        xong += b.nang;
        if (b.file) files.push(path.basename(b.file));
      }
      if (o.video) {
        const k = doc(h.ffprobe, raV), mh = MA_HOA[o.ma_hoa], sai = [];
        if (k.ma !== mh.ma) sai.push(`bộ mã hoá ${k.ma || '?'}`);
        if (k.w !== W || k.h !== H) sai.push(`cỡ ${k.w}×${k.h}`);
        if (Math.abs(k.fps - o.fps) > 0.01) sai.push(`${+k.fps.toFixed(2)} fps`);
        if (sai.length) throw new Error(`Video xuất ra chưa đúng lựa chọn (${sai.join(', ')}; cần ${DINH_DANG[o.dinh_dang].ten} · ${mh.ten} · ${W}×${H} · ${o.fps} fps). Bấm xuất lại; còn lỗi thì gửi 💬 Góp ý cho ATD.`);
        h.log(`✓ Đã soát: ${DINH_DANG[o.dinh_dang].ten} · ${mh.ten} · ${k.w}×${k.h} · ${o.fps} fps`);
        files.unshift(path.basename(raV));
        Object.assign(kq, { w: k.w, h: k.h, fps: o.fps, ma: k.ma });
      }
    }
    if (o.phu_de) {
      const nd = phuDe(model, o.phu_de_dang), raP = file(PHU_DE[o.phu_de_dang]);
      if (nd) { fs.writeFileSync(raP, nd); files.push(path.basename(raP)); } else bo.push('Video chưa có phụ đề nên không có file phụ đề.');
    }
    if (!files.length) throw new Error(bo.join(' ') || 'Không có file nào được xuất ra.');
    console.log('@xuat-xong ' + JSON.stringify({ files, bo }));
    return Object.assign(kq, { file: path.join(thuMuc, files[0]), files, bo });
  } finally { fs.rmSync(tam, { force: true }); }
}
