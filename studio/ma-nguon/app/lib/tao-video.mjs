#!/usr/bin/env node
/* Lệnh tự dựng video (không cần giao diện).
   node tao-video.mjs transcribe <file> <out.json>          nhận dạng lời nói tiếng Việt (Whisper)
   node tao-video.mjs auto <phieu.json> [--render]           tự tạo dự án từ phiếu (+ xuất MP4)
   node tao-video.mjs render <model.json> <out.mp4>          xuất dự án ra MP4 bằng HyperFrames
   node tao-video.mjs ai-dung <vao.json> <ke-hoach.json> <ra.json> [--render]   dựng theo kế hoạch AI edit như nút 🔥 AI Claude edit (skill Dinh Hung Luu)
   Phiếu: { kieu_video, nganh_hang, tong_cam_xuc, shop, san_pham, gia_cu, gia, diem_noi_bat[], hook, cta,
            media: ["ten-file.mp4", ...] (trong app/media; bỏ trống = dùng tất cả), nhac, phu_de, do_dai } */
import { createRequire } from 'module';
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..');
const ROOT = path.resolve(APP, '..');
const TOOLS = path.join(ROOT, 'tools');
const DungVideo = require('./dung-video.js');
const TuDong = require('./tu-dong.js');
const NoiDung = require('./noi-dung.js');
const TuEdit = require('./tu-edit.js');
const TranhMat = require('./tranh-mat.js');
const Live = require('./live.js');
const LenhKhach = require('./lenh-khach.js');   // 📝 ghi chú của khách = lệnh số 1 (29/11/2026): ép + kiểm từng ý trên video highlight
import * as KetNoi from './ket-noi.mjs';
import * as AiEdit from './ai-edit.mjs';
// ⚡ EDIT 2027 + bộ AI trên máy: chỉ nạp khi chạy đúng lệnh của nó (18/11: edit-2027.mjs hỏng cú pháp ~1 phút thì mọi lệnh tao-video
// đều hỏng theo vì nạp sẵn ở đây, đúng lúc chủ shop đang thử app)
const napEdit2027 = () => import('./edit-2027.mjs'), napAiMay = () => import('./ai-may.mjs');
const napChatGPT = () => import('./ai-chatgpt.mjs');   // ✦ AI ChatGPT edit (API key OpenAI của khách): cũng chỉ nạp khi chạy đúng lệnh của nó
const napAiDung = () => import('./ai-dung.mjs');   // 🔥 skill Dinh Hung Luu: dựng theo kế hoạch Claude trong khung chat viết, không cần giao diện
const napSkill = () => import('./skill-studio.mjs');   // 🎬 skill Dinh Hung Luu (Claude trong khung chat làm bộ não của AI Claude edit)
// 🎁 công cụ MIỄN PHÍ ở trang chủ (chủ shop 19/11): 🎙 Giọng đọc AI, 📝 Kịch bản AI, 🌐 dịch lời đọc: cũng chỉ nạp khi chạy đúng lệnh của nó
const napGiongDoc = () => import('./giong-doc.mjs'), napKichBan = () => import('./kich-ban.mjs');
import * as Che from './che.mjs';
import * as TaiLink from './tai-link.mjs';
import { damBaoVC, laLoiThieuDll, loiThieuDll } from './vc-runtime.mjs';

// Windows: máy chưa có bộ Visual C++ của Microsoft thì chép bộ đi kèm vào cạnh whisper / piper / python (xem vc-runtime.mjs)
damBaoVC();

const exe = n => process.platform === 'win32' ? n + '.exe' : n;
function findFfmpegDir() {
  if (fs.existsSync(TOOLS)) for (const d of fs.readdirSync(TOOLS)) {
    const p = path.join(TOOLS, d, 'bin', exe('ffmpeg'));
    if (fs.existsSync(p)) return path.dirname(p);
  }
  return '';
}
const FFDIR = findFfmpegDir();
const FFMPEG = FFDIR ? path.join(FFDIR, exe('ffmpeg')) : 'ffmpeg';
const FFPROBE = FFDIR ? path.join(FFDIR, exe('ffprobe')) : 'ffprobe';
const WHISPER_DIR = path.join(TOOLS, 'whisper', 'whisper.cpp');
const MEDIA = path.join(APP, 'media');
const log = (...a) => console.log('[tao-video]', ...a);

const TEN_CONG_CU = { 'whisper-cli.exe': 'Bộ nghe giọng nói (Whisper)', 'piper.exe': 'Giọng đọc (Piper)', 'python.exe': 'Bộ Python của Dinh Hung Luu' };
const DLL_WHISPER = ['whisper.dll', 'ggml.dll', 'ggml-base.dll', 'ggml-cpu.dll'];
function run(cmd, args, opts = {}) {
  const chay = () => spawnSync(cmd, args, Object.assign({ encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: false }, opts));
  // file .exe thiếu DLL thì thoát mã 0xC0000135; gói Python thiếu DLL thì in "DLL load failed"
  const thieuDll = r => laLoiThieuDll(r.status) || (r.status !== 0 && /DLL load failed/i.test(String(r.stderr || '')));
  let r = chay();
  // máy chưa có bộ Visual C++ của Microsoft: chép bộ đi kèm vào cạnh công cụ rồi chạy lại 1 lần
  if (thieuDll(r) && damBaoVC({ epBuoc: true }).length) r = chay();
  if (thieuDll(r)) throw loiThieuDll(TEN_CONG_CU[path.basename(cmd).toLowerCase()] || path.basename(cmd), cmd);
  if (r.status == null && r.error) throw loiKhongChay(cmd, r.error);
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} lỗi (${r.status}): ${(r.stderr || r.stdout || '').slice(-800)}`);
  return r.stdout;
}
/* Máy không khởi động nổi công cụ (spawnSync trả status null kèm error): nói rõ lý do và việc khách làm được, thay cho câu "ffmpeg lỗi (null):"
   (chủ shop gửi ảnh 17/11/2026: bảng AI ATD edit báo "Lỗi: ffmpeg lỗi (null):", clip trong danh sách đều hiện 00:00.0). */
function loiKhongChay(cmd, e) {
  const ten = path.basename(cmd), code = String((e && e.code) || ''), ff = /^ff(mpeg|probe)/i.test(ten);
  const cau = code === 'ENOENT' ? (ff
      ? 'Máy này chưa có FFmpeg (công cụ xử lý video của Dinh Hung Luu), có thể lúc cài bị đứt mạng. Chạy lại file Setup Dinh Hung Luu khi máy có mạng: bộ cài chỉ tải phần còn thiếu, dự án giữ nguyên'
      : `Máy này chưa có ${ten}. Chạy lại file Setup Dinh Hung Luu khi máy có mạng để cài phần còn thiếu`)
    : code === 'ETIMEDOUT' ? `${ten} chạy quá lâu nên đã dừng. Thử lại; clip quá dài thì cắt ngắn bớt`
    : code === 'ENOBUFS' ? `${ten} trả về quá nhiều dữ liệu. Thử lại với clip ngắn hơn`
    : /^(EACCES|EPERM|UNKNOWN)$/.test(code) ? `Windows hoặc phần mềm diệt virus đang chặn không cho chạy ${ten} (${code}). Mở phần mềm diệt virus / Windows Security, cho phép file này rồi thử lại`
    : `Không khởi động được ${ten} (${code || 'không rõ lý do'}): ${String((e && e.message) || '').slice(0, 200)}`;
  return Object.assign(new Error(cau), { loai: 'khong-chay-duoc', ma: code });
}

/* Câu lỗi cho khách đọc (27/11/2026, khách báo "xuất video lỗi", "chọn file ghi âm lỗi" mà màn hình chỉ hiện "node.exe lỗi (1): …" / "ffmpeg.exe lỗi (…)"):
   nói chuyện gì xảy ra + khách làm gì tiếp, câu lỗi gốc của máy để trong ngoặc cuối câu cho kỹ thuật ATD đọc khi khách gửi ảnh. */
const CAI_LAI = process.platform === 'darwin' ? 'bộ cài Dinh Hung Luu cho Mac (lệnh trong HUONG-DAN-MAC.txt)' : 'file Setup Dinh Hung Luu';
const dongCuoi = (s, n = 220) => String(s || '').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/).map(x => x.trim()).filter(x => x && !/^at /.test(x)).slice(-2).join(' · ').slice(-n);
// file ghi âm / video không đọc được tiếng (ffmpeg báo lỗi khi tách tiếng)
function loiDocTieng(file, e) {
  const ten = path.basename(file), goc = String((e && e.message) || '');
  const cau = !fs.existsSync(file) ? `Không thấy file "${ten}" trong dự án (đã bị xóa hoặc đổi tên). Thêm lại file rồi thử lại`
    : fs.statSync(file).size < 200 ? `File "${ten}" trống (0 giây), có thể chép chưa xong. Chọn lại file gốc`
    : /does not contain any stream|matches no streams|Output file.*does not contain|no audio/i.test(goc) ? `File "${ten}" không có tiếng. Chọn file ghi âm / video có giọng nói`
    : /Invalid data found|moov atom not found|could not find codec|Unknown format|Invalid argument|Error opening input/i.test(goc) ? `Máy không đọc được file "${ten}" (file hỏng, tải chưa xong hoặc định dạng lạ). Mở thử file bằng trình phát nhạc của máy; nghe được thì lưu lại thành mp3 / m4a / wav rồi chọn lại`
    : /Permission denied|EACCES|EPERM|EBUSY/i.test(goc) ? `File "${ten}" đang bị chương trình khác giữ hoặc bị chặn. Đóng chương trình đang mở file đó rồi thử lại`
    : `Chưa đọc được tiếng trong file "${ten}". Thử lại; vẫn lỗi thì lưu file thành mp3 / m4a / wav rồi chọn lại`;
  return Object.assign(new Error(`${cau} (${dongCuoi(goc) || 'không rõ'})`), { loai: 'doc-tieng' });
}
// bộ nghe (whisper) chạy lỗi
function loiNghe(code, errTail, duongDanCoDau) {
  const goc = String(errTail || '');
  const cau = /failed to (load|open|init)|not found|no input files|failed to open/i.test(goc) ? (duongDanCoDau
      ? 'Bộ nghe giọng nói không mở được file vì thư mục cài Dinh Hung Luu có chữ có dấu. Cài lại Dinh Hung Luu vào thư mục tên không dấu (vd C:\\ATD-STUDIO) rồi thử lại'
      : `Bộ nghe giọng nói không mở được file bộ nghe hoặc file tiếng (bộ nghe tải chưa trọn?). Chạy lại ${CAI_LAI} khi máy có mạng rồi thử lại`)
    : /alloc|out of memory|not enough memory|bad_alloc/i.test(goc) || code === 3221225477 || code === -1073741819 || code === 3221226505 ? 'Máy không đủ bộ nhớ (RAM) để nghe giọng nói. Đóng bớt ứng dụng / tab trình duyệt rồi thử lại; clip dài thì cắt ngắn bớt'
    : code === 3221225501 || code === -1073741795 ? 'Chip (CPU) của máy này quá cũ, bộ nghe giọng nói không chạy được. Gõ phụ đề bằng tay hoặc dùng máy đời mới hơn'
    : code == null ? 'Bộ nghe giọng nói bị dừng giữa chừng (bị tắt hoặc phần mềm diệt virus chặn). Thử lại'
    : 'Bộ nghe giọng nói bị lỗi giữa chừng. Bấm thử lại; vẫn lỗi thì chụp màn hình gửi kỹ thuật ATD';
  return Object.assign(new Error(`${cau} (whisper mã ${code}: ${dongCuoi(goc, 160) || 'không có dòng lỗi'})`), { loai: 'nghe' });
}
// lỗi ghi / đọc file của hệ điều hành (ENOENT, EPERM, ENOSPC…) đổi sang câu tiếng Việt; lỗi khác giữ nguyên
function loiDeHieu(e) {
  const m = String((e && e.message) || e || 'Lỗi'), code = String((e && e.code) || ''), f = e && (e.dest || e.path) ? ` "${path.basename(String(e.dest || e.path))}"` : '';
  if (e && e.loai) return m;
  if (code === 'ENOSPC' || /ENOSPC|no space left|not enough space|There is not enough space/i.test(m)) return `Ổ đĩa đầy, không đủ chỗ để làm tiếp. Xóa bớt file (video đã xuất cũ, thùng rác) cho trống vài GB rồi thử lại (${m.slice(0, 160)})`;
  if (code === 'ENOENT') return `Không thấy file${f}: file đã bị xóa, đổi tên hoặc phần mềm diệt virus cách ly. Thêm lại file rồi thử lại (${m.slice(0, 200)})`;
  if (/^(EPERM|EACCES|EBUSY)$/.test(code)) return `Không ghi / đọc được file${f}: file đang mở ở chương trình khác (trình phát video, CapCut, Zalo…) hoặc thư mục bị chặn ghi. Đóng chương trình đó, hoặc chọn thư mục lưu khác trong ⚙ Cài đặt, rồi thử lại (${m.slice(0, 200)})`;
  if (/^(EMFILE|ENOMEM)$/.test(code)) return `Máy đang quá tải (${code}). Đóng bớt ứng dụng rồi thử lại`;
  return m;
}
/* HyperFrames (bộ dựng video) thoát lỗi khi xuất: e.message = "node.exe lỗi (mã): <800 ký tự cuối stderr>" */
function loiXuat(e, outFile) {
  if (e && e.loai) return e;
  const goc = String((e && e.message) || e || ''), cuoi = dongCuoi(goc, 260);
  const cau = /ENOSPC|no space left|not enough space|Low disk space|GB free at|Free disk space/i.test(goc) ? 'Ổ đĩa đầy nên không xuất được video. Xóa bớt file cho trống vài GB (video 1 phút cần khoảng 1–2 GB chỗ tạm) rồi xuất lại'
    : /Could not find (Chrome|browser)|Failed to launch the browser|browser (was )?not found|chrome-headless-shell|No usable browser|browser ensure/i.test(goc) ? `Máy chưa có (hoặc không mở được) trình duyệt dựng hình của Dinh Hung Luu, thường do lúc cài bị đứt mạng hoặc phần mềm diệt virus chặn. Chạy lại ${CAI_LAI} khi máy có mạng rồi xuất lại`
    : /ffmpeg.*(not found|ENOENT)|spawn ffmpeg|Cannot find ffmpeg|ffmpeg is not installed/i.test(goc) ? `Máy chưa có FFmpeg (công cụ xử lý video). Chạy lại ${CAI_LAI} khi máy có mạng rồi xuất lại`
    : /EPERM|EACCES|EBUSY|Permission denied|being used by another process/i.test(goc) ? `Không ghi được file video vào thư mục "${path.dirname(outFile)}": thư mục bị chặn ghi, hoặc file cùng tên đang mở ở chương trình khác. Đóng trình phát video / CapCut đang mở file, hoặc chọn thư mục lưu khác trong ⚙ Cài đặt, rồi xuất lại`
    : /out of memory|heap out of memory|bad_alloc|Target closed|Page crashed|Protocol error|Session closed|Navigation timeout|TimeoutError/i.test(goc) ? 'Máy bị quá tải lúc dựng hình (thiếu RAM hoặc trình duyệt dựng hình bị tắt giữa chừng). Đóng bớt ứng dụng / tab trình duyệt, cắm sạc, rồi bấm xuất lại; video dài thì xuất 720p'
    : /ENOENT|no such file|Failed to load|404/i.test(goc) ? 'Bộ dựng không thấy 1 file của dự án (clip, nhạc, phông chữ bị xóa / đổi tên, hoặc bị phần mềm diệt virus cách ly). Kiểm lại các clip trong dự án rồi xuất lại'
    : 'Xuất video chưa xong vì bộ dựng báo lỗi. Bấm xuất lại 1 lần; vẫn lỗi thì chụp màn hình này gửi kỹ thuật ATD';
  return Object.assign(new Error(`${cau} (${cuoi || 'không có dòng lỗi'})`), { loai: 'xuat' });
}

export function probe(file) {
  const out = run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height:stream_tags=rotate:stream_side_data=rotation', '-of', 'json', file]);
  const j = JSON.parse(out), v = (j.streams || []).find(s => s.codec_type === 'video') || {};
  // video quay dọc trên điện thoại hay lưu khung ngang + cờ xoay 90°: rộng / cao theo hình thật khi xem
  const xoay = Math.abs(+((v.tags || {}).rotate || ((v.side_data_list || []).find(d => d.rotation != null) || {}).rotation || 0)) % 180 === 90;
  return { duration: parseFloat(j.format && j.format.duration) || 0, hasAudio: (j.streams || []).some(s => s.codec_type === 'audio'),
    w: (xoay ? v.height : v.width) || 0, h: (xoay ? v.width : v.height) || 0 };
}

export function kindOf(name) {
  if (/\.(mp4|mov|webm|mkv|m4v)$/i.test(name)) return 'video';
  if (/\.(png|jpe?g|webp)$/i.test(name)) return 'image';
  if (/\.(mp3|m4a|wav|aac|ogg)$/i.test(name)) return 'audio';
  return '';
}

// Seconds whisper needs per 30 s window on this machine (learned after each run).
const SPEED_FILE = path.join(APP, 'build', 'toc-do-nghe.json');
function windowSecs() { try { return JSON.parse(fs.readFileSync(SPEED_FILE, 'utf8')).giay_moi_doan || 25; } catch { return 25; } }

/* 🎙 Nhớ kết quả nghe (17/11/2026): mỗi clip đã nghe xong ghi 1 file nhỏ ở app/build/nghe, lần sau cùng clip đó (cùng đường dẫn, kích thước,
   giờ sửa, kiểu nghe, bộ nghe) thì dùng lại ngay, khỏi nghe lại 10-20 giây ("Edit lại kiểu khác", tạo lại phụ đề, mở lại dự án).
   Clip bị thay bằng file khác thì kích thước / giờ sửa đổi theo nên tự nghe lại. */
const NGHE_DIR = path.join(APP, 'build', 'nghe');
const NGHE_PHIEN = 1;   // đổi cách nghe / cách lọc làm kết quả khác đi thì tăng số này để bỏ kết quả cũ
function tepNho(file, model, verbatim) {
  try {
    const st = fs.statSync(file), f = path.resolve(file);
    const k = [process.platform === 'win32' ? f.toLowerCase() : f, st.size, Math.round(st.mtimeMs), verbatim ? 1 : 0, model, NGHE_PHIEN].join('|');
    return path.join(NGHE_DIR, crypto.createHash('sha1').update(k).digest('hex') + '.json');
  } catch { return ''; }
}
function docNho(f) { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return j && Array.isArray(j.words) ? j.words : null; } catch { return null; } }
function ghiNho(f, file, words) {
  try {
    fs.mkdirSync(NGHE_DIR, { recursive: true });
    const tam = `${f}.${process.pid}.tam`;
    fs.writeFileSync(tam, JSON.stringify({ v: NGHE_PHIEN, file: path.basename(file), luc: new Date().toISOString(), words }));
    fs.renameSync(tam, f);
    // giữ khoảng 300-400 kết quả gần nhất, cũ hơn thì bỏ
    const ds = fs.readdirSync(NGHE_DIR).filter(x => x.endsWith('.json'));
    if (ds.length > 400) ds.map(x => ({ x, t: fs.statSync(path.join(NGHE_DIR, x)).mtimeMs })).sort((a, b) => a.t - b.t).slice(0, ds.length - 300)
      .forEach(o => fs.rmSync(path.join(NGHE_DIR, o.x), { force: true }));
  } catch {}
}

/* onProg({pct, buoc, chu, con}) is called about twice a second while listening.
   opt.verbatim: nghe nguyên văn cho ✂ tự edit; opt.khongNho: không đọc / ghi kết quả đã nhớ (file tạm chỉ nghe 1 lần).
   opt.ngonNgu: mã ngôn ngữ nói trong clip ('zh', 'en', 'ko'… hoặc 'auto' = máy tự nhận), mặc định 'vi'. Khách ghi "dịch tiếng Trung sang tiếng Việt"
   (chủ shop 29/11/2026) thì nghe đúng tiếng Trung: ép 'vi' với clip tiếng Trung ra chữ Việt sai hết. Bộ nghe large-v3-turbo nghe được nhiều thứ tiếng */
export function transcribe(file, onProg, opt = {}) {
  const say = p => { try { onProg && onProg(p); } catch {} };
  const nn = /^(?:[a-z]{2}|auto)$/.test(opt.ngonNgu || '') ? opt.ngonNgu : 'vi';
  const model = fs.existsSync(WHISPER_DIR) ? fs.readdirSync(WHISPER_DIR).find(f => /^ggml-.*\.bin$/.test(f)) : null;
  const cli = [path.join(WHISPER_DIR, exe('whisper-cli')), path.join(WHISPER_DIR, 'Release', exe('whisper-cli'))].find(fs.existsSync) || '';
  // Mac chip Apple: whisper.cpp qua gói pywhispercpp; tools/scripts/nghe-mac.py nhận đúng tham số + in đúng dạng whisper-cli
  const ngheMac = !cli && process.platform === 'darwin' && fs.existsSync(PYTHON) && fs.existsSync(NGHE_MAC) && coGoiPy('pywhispercpp');
  // giữ nguyên cụm "Chưa cài Whisper" ở đầu câu: lib/ai-edit.mjs dò cụm này để bỏ qua bước nghe
  if (!model || (!cli && !ngheMac)) return Promise.reject(new Error(`Chưa cài Whisper (bộ nghe giọng nói tiếng Việt${model ? '' : ', thiếu file bộ nghe ggml-*.bin'}). Chạy lại ${CAI_LAI} khi máy có mạng: bộ cài chỉ tải phần còn thiếu, dự án giữ nguyên`));
  const nho = opt.khongNho ? '' : tepNho(file, nn === 'vi' ? model : `${model}|${nn}`, !!opt.verbatim);   // nghe tiếng khác: nhớ riêng, không lẫn kết quả tiếng Việt
  const daNghe = nho ? docNho(nho) : null;
  if (daNghe) { say({ pct: 100, buoc: 'Clip này đã nghe rồi, dùng lại kết quả', chu: daNghe.map(w => w.text).join(' ').slice(-140), con: 0 }); return Promise.resolve(daNghe); }
  say({ pct: 1, buoc: 'Tách âm thanh từ clip' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-'));
  const wav = path.join(tmp, 'a.wav');
  try { if (!fs.existsSync(file)) throw new Error('không thấy file'); run(FFMPEG, ['-y', '-v', 'error', '-i', file, '-vn', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav]); }
  catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); return Promise.reject(e.loai ? e : loiDocTieng(file, e)); }
  const dur = probe(wav).duration || 1;
  let quiet = []; try { quiet = doanImLang(wav); } catch {}
  // Clip gần như không có tiếng (cả clip chưa tới 0,5 giây âm thanh trên -40 dB: cảnh quay không lời, đã tắt tiếng): không thể có lời nói,
  // khỏi chạy Whisper. Trước đây vẫn nghe 10-20 giây rồi ra câu bịa "Hãy subscribe cho kênh…" và bị lọc bỏ.
  const coTieng = dur - quiet.reduce((s, [x, y]) => s + Math.max(0, Math.min(dur, y) - Math.max(0, x)), 0);
  if (coTieng < 0.5) {
    fs.rmSync(tmp, { recursive: true, force: true });
    if (nho) ghiNho(nho, file, []);
    say({ pct: 100, buoc: 'Clip không có tiếng nói', con: 0 });
    return Promise.resolve([]);
  }
  const nWin = Math.max(1, Math.ceil(dur / 30)), perWin = windowSecs();
  const threads = String(Math.max(2, Math.min(16, os.cpus().length - 2)));
  // -sns: bỏ ký hiệu không phải lời nói (bớt "bịa chữ" trên đoạn nhạc / im lặng)
  /* Windows: whisper-cli.exe không mở được đường dẫn có chữ có dấu ("error: input file not found", in cả bảng hướng dẫn rồi thoát mã 2).
     Thư mục tạm nằm trong C:\Users\<tên tài khoản>: máy đặt tên tài khoản tiếng Việt (vd "Nguyễn Châu") thì nghe giọng lỗi mọi file (khách báo 27/11/2026).
     Nên chạy whisper-cli ngay trong thư mục tạm, chỉ đưa tên ngắn a.wav / out; bộ nghe (model) đưa đường dẫn tính từ thư mục tạm khi nhờ vậy hết chữ có dấu. */
  const coDau = s => /[^\x00-\x7f]/.test(s);
  let mPath = path.join(WHISPER_DIR, model);
  if (process.platform === 'win32' && coDau(mPath)) { const rel = path.relative(tmp, mPath); if (!coDau(rel)) mPath = rel; }
  const tenNgan = process.platform === 'win32';   // Mac (nghe-mac.py) giữ đường dẫn đầy đủ như trước
  const args = ['-m', mPath, '-f', tenNgan ? 'a.wav' : wav, '-l', nn, '-ml', '1', '-sow', '-oj', '-of', tenNgan ? 'out' : path.join(tmp, 'out'), '-t', threads, '-fa', '-pp', '-sns'];
  // KHÔNG thêm "-ac" (thu hẹp cửa sổ âm thanh) cho clip ngắn nữa (17/11/2026). Trước đây clip < 19 giây chạy "-ac" cho nhanh hơn:
  // chữ nghe vẫn đúng nhưng mốc thời gian từng từ hỏng (dồn về cuối clip, độ dài 0, có từ kéo dài quá cả clip), các từ đó bị bỏ
  // -> phụ đề clip ngắn rơi chữ. Đo trên 4 clip thật 7-13 giây: có -ac rơi 3-9 chữ mỗi clip, không -ac rơi 0. Đổi lại mỗi clip ngắn nghe lâu hơn 6-12 giây.
  // Auto-edit: ask for "ừm, à, ờ" verbatim and precise word times (DTW) so cuts land between words.
  if (opt.verbatim) {
    args.push('--prompt', 'Ừm, à, ờ... thì, ừ.');
    if (/large-v3-turbo/.test(model)) args.push('-dtw', 'large.v3.turbo');
  }
  const t0 = Date.now();
  let loadedAt = 0, heardTo = 0, winPct = 0, text = '', errTail = '';
  return new Promise((resolve, reject) => { const chay = lai => {
    let p;
    try { p = ngheMac ? spawn(PYTHON, ['-I', NGHE_MAC, ...args], { cwd: tmp }) : spawn(cli, args, { windowsHide: true, cwd: tmp }); }
    catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); return reject(loiKhongChay(ngheMac ? PYTHON : cli, e)); }   // Windows từ chối chạy file (hỏng / bị chặn): spawn ném lỗi ngay
    const lines = (stream, fn) => { let buf = ''; stream.setEncoding('utf8'); stream.on('data', d => { buf += d; const a = buf.split(/\r?\n/); buf = a.pop(); a.forEach(fn); }); };
    lines(p.stdout, l => {
      const m = l.match(/^\[(\d+):(\d+):([\d.]+) --> (\d+):(\d+):([\d.]+)\]\s*(.*)$/);
      if (!m) return;
      heardTo = (+m[4]) * 3600 + (+m[5]) * 60 + parseFloat(m[6]);
      const w = m[7].trim();
      if (w && !/^\[.*\]$/.test(w)) text = (text + ' ' + w).trim();
    });
    lines(p.stderr, l => {
      if (!loadedAt && /system_info|processing/.test(l)) loadedAt = Date.now();
      const m = l.match(/progress =\s*(\d+)%/); if (m) winPct = +m[1];
      errTail = (errTail + '\n' + l).slice(-800);
    });
    const tick = () => {
      if (!loadedAt) { say({ pct: Math.round(Math.min(9, 2 + (Date.now() - t0) / 800)), buoc: nn === 'vi' ? 'Đang nạp bộ nghe tiếng Việt' : 'Đang nạp bộ nghe' }); return; }
      // x = share of the expected time used; past 80% the bar slows down instead of stopping.
      const x = (Date.now() - loadedAt) / 1000 / (nWin * perWin);
      const est = x < 0.8 ? x : 0.8 + 0.17 * (1 - Math.exp(-(x - 0.8) * 3));
      const frac = Math.min(0.97, Math.max(est, winPct / 100, heardTo / dur));
      const late = x >= 0.95;
      say({ pct: Math.round(10 + frac * 88), buoc: late ? 'Sắp xong, đang hoàn tất' : text ? 'Đang nghe và ghi lại lời nói' : 'Đang nghe lời nói',
        chu: chuSach(text).slice(-140), con: late ? 0 : Math.max(2, Math.round((1 - x) * nWin * perWin)) });
    };
    const iv = setInterval(tick, 500);
    p.on('error', e => { clearInterval(iv); fs.rmSync(tmp, { recursive: true, force: true }); reject(loiKhongChay(ngheMac ? PYTHON : cli, e)); });   // không khởi động nổi bộ nghe (bị chặn, file hỏng): báo rõ thay cho "spawn UNKNOWN"
    p.on('close', code => {
      clearInterval(iv);
      if (code !== 0) {
        // Windows báo thiếu DLL (máy chưa có bộ Visual C++ của Microsoft): chép bộ đi kèm vào cạnh whisper-cli rồi nghe lại 1 lần
        const thieuDll = !ngheMac && laLoiThieuDll(code);
        if (thieuDll && !lai && damBaoVC({ epBuoc: true }).length) { errTail = ''; return chay(true); }
        fs.rmSync(tmp, { recursive: true, force: true });
        return reject(thieuDll ? loiThieuDll(TEN_CONG_CU['whisper-cli.exe'], cli, DLL_WHISPER) : loiNghe(code, errTail, coDau(mPath)));
      }
      if (loadedAt) try { fs.mkdirSync(path.dirname(SPEED_FILE), { recursive: true }); fs.writeFileSync(SPEED_FILE, JSON.stringify({ giay_moi_doan: +(((Date.now() - loadedAt) / 1000 / nWin) * 0.5 + perWin * 0.5).toFixed(1) })); } catch {}
      let j; try { j = JSON.parse(fs.readFileSync(path.join(tmp, 'out.json'), 'utf8')); }
      catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); return reject(new Error('Whisper không ghi được kết quả nghe: ' + e.message)); }
      fs.rmSync(tmp, { recursive: true, force: true });
      const words = suaMocTu((j.transcription || []).map(s => ({ t0: s.offsets.from / 1000, t1: s.offsets.to / 1000, text: String(s.text || '').trim() }))
        .filter(w => w.text && !/^\[.*\]$/.test(w.text)), dur);
      const out = dropHallucinations(words, quiet);
      if (nho) ghiNho(nho, file, out);
      say({ pct: 100, buoc: 'Nghe xong', chu: out.map(w => w.text).join(' ').slice(-140), con: 0 });
      resolve(out);
    });
  }; chay(false); });
}
/* Whisper đôi lúc cho 1 hay vài từ liền nhau mốc thời gian độ dài 0 (trùng mốc với từ bên cạnh) hoặc mốc vượt quá độ dài clip.
   Trước đây các từ đó bị bỏ -> phụ đề rơi chữ. Giờ giữ đủ chữ: gộp cụm từ độ dài 0 với từ có độ dài đứng ngay trước
   (đầu clip thì từ đứng ngay sau) rồi chia khoảng thời gian của từ đó cho cả cụm theo độ dài chữ. dur: độ dài clip (giây). */
export function suaMocTu(words, dur) {
  const kep = x => Math.max(0, Math.min(x, dur > 0 ? dur : x));
  const ws = words.map(w => ({ t0: kep(w.t0), t1: kep(w.t1), text: w.text }));
  const co = w => w.t1 - w.t0 > 0.001;
  const out = [];
  const chia = (cum, a, b) => {
    const tong = cum.reduce((s, w) => s + w.text.length + 1, 0); let c = a;
    cum.forEach(w => { const d = (b - a) * (w.text.length + 1) / tong; out.push({ t0: c, t1: c + d, text: w.text }); c += d; });
  };
  for (let i = 0; i < ws.length;) {
    if (co(ws[i])) { out.push(ws[i++]); continue; }
    let j = i; while (j < ws.length && !co(ws[j])) j++;   // cụm [i, j) độ dài 0
    const cum = ws.slice(i, j);
    if (out.length) { const truoc = out.pop(); chia([truoc, ...cum], truoc.t0, truoc.t1); }
    else if (j < ws.length) { chia([...cum, ws[j]], ws[j].t0, ws[j].t1); j++; }
    // cả clip không có từ nào có độ dài: không có mốc nào tin được, bỏ
    i = j;
  }
  return out.filter(w => w.t1 > w.t0);
}
const progLine = p => console.log('@@TIEN_DO ' + JSON.stringify(p));

/* 🗣 Lồng tiếng Việt (ghi chú "dịch tiếng Trung sang tiếng Việt + giọng đọc AI", chủ shop 29/11/2026): đọc từng câu đã dịch bằng giọng AI,
   đặt đúng giây câu gốc trên video thành phẩm. Câu đọc dài hơn chỗ trống thì đọc nhanh lên (tối đa 1,3 lần), vẫn dài thì báo "tràn".
   q = {cau: [{i, vi, t0, t1, gioi: 'nam' | 'nu' | ''}] (giây trên video), voice (khách chọn: cả video 1 giọng), giong_nam, giong_nu (theo giới nhân vật), style}
   → {ok, file (app/media), duration, cau: [{i, t0, nhanh, tran}], giong: [id…]} */
export async function longTieng(q, onProg) {
  const say = p => { try { onProg && onProg(p); } catch {} };
  const ds = (q.cau || []).map(x => ({ i: x.i, vi: String(x.vi || '').trim(), t0: Math.max(0, +x.t0 || 0), t1: Math.max(0, +x.t1 || 0), gioi: x.gioi }))
    .filter(x => x.vi && x.t1 > x.t0).sort((a, b) => a.t0 - b.t0);
  if (!ds.length) throw new Error('Chưa có câu nào để lồng tiếng');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'long-tieng-'));
  try {
    // giọng: khách chọn 1 giọng thì cả video giọng đó; không thì theo giới nhân vật từng câu (AI dịch đoán), chưa rõ = giọng nữ
    const nhom = new Map();
    ds.forEach(x => { const v = q.voice || (x.gioi === 'nam' ? q.giong_nam : q.giong_nu) || q.giong_nu || q.giong_nam || ''; if (!nhom.has(v)) nhom.set(v, []); nhom.get(v).push(x); });
    let k = 0;
    for (const [v, cs] of nhom) {
      say({ pct: 8 + Math.round(k / nhom.size * 70), buoc: `🗣 Giọng AI đọc ${cs.length} câu tiếng Việt${nhom.size > 1 ? ` (giọng ${k + 1}/${nhom.size})` : ''}` });
      const f = path.join(tmp, `g${k}.wav`), r = speak(cs.map(x => x.vi).join('\n'), v, q.style, f, { cau: cs.map(x => x.vi) });
      cs.forEach((x, j) => { const s = (r.segments || [])[j]; if (s && s.t1 > s.t0) Object.assign(x, { f, a: s.t0, b: s.t1 }); });
      k++;
    }
    // chỗ trống của câu = tới đầu câu sau, tối đa 0,8 giây sau câu gốc; đọc dài hơn thì nhanh lên tối đa 1,3 lần, còn dư thì ghi "tràn"
    ds.forEach((x, j) => {
      const sau = ds[j + 1] ? ds[j + 1].t0 : x.t1 + 0.8, cho = Math.max(0.3, Math.min(sau, x.t1 + 0.8) - x.t0), d = x.f ? x.b - x.a : 0;
      x.nhanh = d > cho ? Math.min(1.3, d / cho) : 1; x.tran = +Math.max(0, d / x.nhanh - cho).toFixed(2);
    });
    const co = ds.filter(x => x.f), vao = [...new Set(co.map(x => x.f))];
    if (!co.length) throw new Error('Giọng AI chưa đọc được câu nào');
    say({ pct: 82, buoc: `Ghép ${co.length} câu đúng giây câu gốc` });
    // mỗi câu 1 nhánh: cắt đúng câu, đọc nhanh nếu cần, lùi tới giây câu gốc; rồi trộn thành 1 file (bộ lọc dài: ghi ra file, ffmpeg đọc bằng -/filter_complex)
    const chia = vao.map((f, n) => { const cs = co.filter(x => x.f === f); return `[${n}:a]asplit=${cs.length}${cs.map(x => `[s${co.indexOf(x)}]`).join('')}`; });
    const nhanh = co.map((x, j) => `[s${j}]atrim=start=${x.a.toFixed(3)}:end=${x.b.toFixed(3)},asetpts=PTS-STARTPTS${x.nhanh > 1.001 ? `,atempo=${x.nhanh.toFixed(3)}` : ''},adelay=${Math.round(x.t0 * 1000)}:all=1[c${j}]`);
    const fc = [...chia.map(s => s.replace(/asplit=1(\[s\d+\])$/, 'anull$1')), ...nhanh, co.map((x, j) => `[c${j}]`).join('') + `amix=inputs=${co.length}:normalize=0:dropout_transition=0,alimiter=limit=0.95[o]`].join(';\n');
    const fcFile = path.join(tmp, 'fc.txt'); fs.writeFileSync(fcFile, fc);
    const d = new Date(), p2 = n => String(n).padStart(2, '0');
    const ra = path.join(MEDIA, `long-tieng-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.wav`);
    let dauAi = []; try { dauAi = require('./nhan-ai.js').thamSo(['giong'], { hoanToan: true, dang: 'wav' }); } catch {}   // 🏷 file giọng AI mang dấu nội dung AI
    const g = spawnSync(FFMPEG, ['-y', '-v', 'error', ...vao.flatMap(f => ['-i', f]), '-/filter_complex', fcFile, '-map', '[o]', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', ...dauAi, ra],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    if (g.status !== 0 || !fs.existsSync(ra)) throw new Error('Ghép giọng lồng tiếng lỗi: ' + String(g.stderr || g.error || '').slice(-300));
    say({ pct: 100, buoc: `Xong: lồng tiếng ${co.length} câu`, con: 0 });
    return { ok: true, file: path.basename(ra), duration: +(probe(ra).duration || 0).toFixed(2), giong: [...nhom.keys()],
      cau: ds.map(x => ({ i: x.i, t0: x.t0, nhanh: +(x.nhanh || 1).toFixed(2), tran: x.tran || 0, doc: !!x.f })) };
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
}

/* 🈶 Dải chữ in sẵn trong hình (phụ đề gốc tiếng Trung, chữ quảng cáo "关注看全集"…), để đặt phụ đề Việt đè đúng chỗ đó + che dải (chủ shop: "chữ không đè chữ",
   chữ Trung in sẵn thì tránh ra hoặc che / làm mờ dải đó). Không cần AI: lấy ~12 khung, đo số nét đổi sáng mạnh trên từng hàng điểm ảnh; hàng "rậm nét" ở ≥ 35% số khung,
   gom thành dải cao 2,5–18% khung, nằm ở 45% dưới hoặc 30% trên → [{y0, y1}] (% chiều cao khung gốc, đã nới 1,5%); không thấy → [] */
export function doChuSan(file) {
  const pr = probe(file);
  if (!pr.w || !pr.h || !(pr.duration > 0.5)) return [];
  const W = 160, H = Math.max(40, Math.round(W * pr.h / pr.w / 2) * 2), n = Math.min(12, Math.max(4, Math.round(pr.duration)));
  const r = spawnSync(FFMPEG, ['-v', 'error', '-i', file, '-vf', `fps=${(n / pr.duration).toFixed(4)},scale=${W}:${H},format=gray`, '-frames:v', String(n), '-f', 'rawvideo', '-'],
    { maxBuffer: 64 * 1024 * 1024 });
  const buf = r.stdout || Buffer.alloc(0), soKhung = Math.floor(buf.length / (W * H));
  if (!soKhung) return [];
  const dem = new Array(H).fill(0);
  for (let k = 0; k < soKhung; k++) {
    const o = k * W * H, e = [];
    for (let y = 0; y < H; y++) { let c = 0; for (let x = 0; x < W - 1; x++) if (Math.abs(buf[o + y * W + x + 1] - buf[o + y * W + x]) > 40) c++; e.push(c / W); }
    const giua = [...e].sort((a, b) => a - b)[Math.floor(H / 2)];
    e.forEach((v, y) => { if (v > Math.max(0.16, giua * 3)) dem[y]++; });
  }
  const dai = [];
  for (let y = 0; y < H;) {
    if (dem[y] < soKhung * 0.35) { y++; continue; }
    let z = y; while (z + 1 < H && (dem[z + 1] >= soKhung * 0.35 || (z + 2 < H && dem[z + 2] >= soKhung * 0.35))) z++;
    const y0 = y / H * 100, y1 = (z + 1) / H * 100;
    if (y1 - y0 >= 2.5 && y1 - y0 <= 18 && (y0 >= 55 || y1 <= 30)) dai.push({ y0: +Math.max(0, y0 - 1.5).toFixed(1), y1: +Math.min(100, y1 + 1.5).toFixed(1) });
    y = z + 1;
  }
  return dai;
}

// ---- ✂ Tự edit video nói ----
function silences(file) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-i', file, '-vn', '-af', 'silencedetect=noise=-32dB:d=0.25', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const out = [], st = [];
  for (const l of (r.stderr || '').split(/\r?\n/)) {
    let m = l.match(/silence_start: ([\d.]+)/); if (m) st.push(parseFloat(m[1]));
    m = l.match(/silence_end: ([\d.]+)/); if (m && st.length) out.push([st.pop(), parseFloat(m[1])]);
  }
  return out;
}
// Keep only the planned parts, as one clean H.264 file (plays in every browser, iPhone HEVC too): 1080x1920 for portrait
// footage; landscape footage keeps its whole frame (the project shows it whole on a blurred background, never cropped).
// tua: {tu, dai} = chỉ đọc đoạn [tu, tu+dai] của file gốc (video live dài vài tiếng: không giải mã cả file cho mỗi đoạn)
function cutVideo(src, keep, outFile, total, say, ngang, tua) {
  if (tua) keep = keep.map(([a, b]) => [+(a - tua.tu).toFixed(3), +(b - tua.tu).toFixed(3)]);
  const sel = keep.map(([a, b]) => `between(t,${a},${b})`).join('+');
  const vf = `select='${sel}',setpts=N/FRAME_RATE/TB,${ngang ? "scale='min(1920,iw)':-2" : 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920'},fps=30`;
  const af = `aselect='${sel}',asetpts=N/SR/TB,loudnorm=I=-14:TP=-1.5:LRA=11`;
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-y', '-v', 'error', ...(tua ? ['-ss', String(tua.tu), '-t', String(tua.dai + 1)] : []), '-i', src, '-vf', vf, '-af', af, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-progress', 'pipe:1', outFile], { windowsHide: true });
    let err = '', buf = '';
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', d => { buf += d; const m = buf.match(/out_time_us=(\d+)(?![\s\S]*out_time_us=)/); if (m) say(Math.min(1, parseInt(m[1]) / 1e6 / total)); buf = buf.slice(-300); });
    p.stderr.on('data', d => { err = (err + d).slice(-800); });
    p.on('close', c => c === 0 ? resolve() : reject(new Error('ffmpeg cắt video lỗi: ' + err)));
  });
}
/* q = {file (trong media), tong, info, music, captions}. Trả về {model, stats}. */
export async function tuEdit(q, onProg) {
  const say = p => { try { onProg && onProg(p); } catch {} };
  const src = path.join(MEDIA, q.file);
  const pr = probe(src), dur = pr.duration, ngang = pr.w > pr.h * 1.1;   // video ngang: giữ trọn khung, dựng trên nền mờ
  // 0-55%: listening, 55-60%: silences, 60-97%: cutting, 97-100%: effects
  const words = await transcribe(src, p => say(Object.assign({}, p, { pct: Math.round(p.pct * 0.55), buoc: 'Bước 1/3 · ' + p.buoc })), { verbatim: true });
  say({ pct: 56, buoc: 'Bước 2/3 · Tìm khoảng lặng, à/ờ/ừ, câu nói lại' });
  const pl = TuEdit.plan(words, silences(src), dur);
  const st = pl.stats;
  const summary = `Cắt ${st.cuts} chỗ: ${st.silence} khoảng lặng, ${st.filler} tiếng à/ờ/ừ, ${st.restart} câu nói lại, ${st.repeat} chữ lặp · ${dur.toFixed(1)}s → ${pl.total.toFixed(1)}s`;
  const outName = q.file.replace(/\.[^.]+$/, '') + '-edit.mp4';
  const t0 = Date.now();
  await cutVideo(src, pl.keep, path.join(MEDIA, outName), pl.total, f => {
    const el = (Date.now() - t0) / 1000, left = f > 0.05 ? Math.round(el / f - el) : 0;
    say({ pct: Math.round(60 + f * 37), buoc: 'Bước 3/3 · Cắt ghép và xuất bản sạch', chu: summary, con: left });
  }, ngang);
  // Nhạc nền: file khách chọn, hoặc bài trong kho nhạc miễn phí bản quyền theo tông.
  let music = q.music || '', credit = '';
  if (q.music === undefined || q.music === 'auto') ({ file: music, credit } = chonNhacKho(q.tong));
  const model = TuEdit.build({ file: outName, total: pl.total, words: pl.words, joins: pl.joins, data: styleData(), tong: q.tong, info: q.info || {}, music, captions: q.captions !== false });
  if (ngang) model.clips.forEach(c => { if (c.type === 'video') c.fit = 'mo-nen'; });
  ghiCongNhac(model, credit);
  say({ pct: 98, buoc: 'Dò khuôn mặt, đặt chữ không đè mặt', chu: summary });
  TranhMat.apply(model, coVaMat([outName]));
  say({ pct: 100, buoc: 'Xong', chu: summary, con: 0 });
  return { model, stats: Object.assign({}, st, { before: dur, after: pl.total, summary }) };
}

// ---- 📺 Edit video LIVE: tách highlight ----
// Lời nói cả buổi live, lưu đệm theo file + đoạn quét (chạy lại với lựa chọn khác là có ngay)
async function ngheCoDem(src, tu, den, say) {
  const st = fs.statSync(src), f = path.join(APP, 'build', 'nghe-live', path.basename(src).replace(/[^\w.-]+/g, '_') + `-${st.size}-${Math.round(st.mtimeMs)}-${tu}-${den}.json`);
  try { return loadJson(f); } catch {}
  let file = src, tmp = null;
  if (tu || den) {   // chỉ quét 1 đoạn: tách tiếng đoạn đó ra trước
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'live-'));
    file = path.join(tmp, 'doan.m4a');
    run(FFMPEG, ['-y', '-v', 'error', ...(tu ? ['-ss', String(tu)] : []), ...(den ? ['-t', String(den - tu)] : []), '-i', src, '-vn', '-ac', '1', '-c:a', 'aac', '-b:a', '96k', file]);
  }
  try {
    const words = (await transcribe(file, say, { verbatim: true, khongNho: true })).map(w => tu ? { t0: +(w.t0 + tu).toFixed(3), t1: +(w.t1 + tu).toFixed(3), text: w.text } : w);
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(words));
    return words;
  } finally { if (tmp) fs.rmSync(tmp, { recursive: true, force: true }); }
}
// Độ to giọng từng giây (dB): lúc nào nói hào hứng hơn mức thường
function doTo(src) {
  const r = spawnSync(FFMPEG, ['-v', 'error', '-i', src, '-vn', '-ac', '1', '-ar', '4000', '-f', 's16le', '-'], { maxBuffer: 1024 * 1048576, windowsHide: true });
  const b = r.stdout || Buffer.alloc(0), n = Math.floor(b.length / 2), out = [];
  for (let s = 0; s * 4000 < n; s++) {
    const e = Math.min(n, (s + 1) * 4000); let sum = 0;
    for (let i = s * 4000; i < e; i++) { const v = b.readInt16LE(i * 2) / 32768; sum += v * v; }
    out.push(+(10 * Math.log10(sum / Math.max(1, e - s * 4000) + 1e-10)).toFixed(1));
  }
  return out;
}
const slugAscii = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/* q = {file (trong media), so_luong, do_dai (giây), loai[], cach: 'may' | 'claude', tu, den (phút), cat_thua, phu_de,
   nhac ('auto' | file | ''), tong, info: {shop, sanPham, cta, lich_live}, ghi_chu (📝 lệnh số 1 của khách, áp cho mọi video highlight)}.
   Trả về {ten, tong, highlights: [{a, b, loai, tieu_de, ly_do, diem, gia, mat_xem, file, dai, model}]} */
export async function liveHighlight(q, onProg) {
  const say = p => { try { onProg && onProg(p); } catch {} };
  const src = path.join(MEDIA, path.basename(q.file));
  if (!fs.existsSync(src)) throw new Error('Không thấy video live này trong máy');
  const pr = probe(src), ngang = pr.w > pr.h * 1.1;   // video ngang: giữ trọn khung, dựng trên nền mờ
  if (!pr.hasAudio) throw new Error('Video live không có tiếng: máy cần nghe lời nói để tìm đoạn hay');
  const tu = q.tu ? Math.max(0, Math.min(pr.duration, +q.tu * 60)) : 0, den = q.den ? Math.min(pr.duration, +q.den * 60) : 0;
  if (den && den - tu < 60) throw new Error('Đoạn quét quá ngắn: cần ít nhất 1 phút');
  // 1. nghe lời nói (lâu nhất; lần sau có sẵn)
  const words = await ngheCoDem(src, tu, den, p => say(Object.assign({}, p, { pct: Math.round(2 + p.pct * 0.6), buoc: 'Bước 1/4 · ' + p.buoc })));
  if (words.length < 20) throw new Error('Không nghe được lời nói rõ trong video live (tiếng nhỏ hoặc toàn nhạc)');
  say({ pct: 63, buoc: 'Bước 2/4 · Đo độ hào hứng của giọng, tìm khoảng lặng' });
  const db = doTo(src), sil = q.cat_thua === false ? [] : silences(src);
  say({ pct: 68, buoc: 'Bước 3/4 · Chấm điểm từng câu: giảm giá, chốt đơn, wow, test sản phẩm…' });
  const so = Math.max(1, Math.min(15, +q.so_luong || 5)), L = Math.max(10, Math.min(90, +q.do_dai || 30));
  let ds = Live.tim(words, db, { soLuong: so, doDai: L, loai: q.loai, tu: tu || null, den: den || null, ungVien: q.cach === 'claude' ? Math.min(30, so * 3) : 0 });
  if (!ds.length) throw new Error('Chưa thấy đoạn nào đủ hay: chọn thêm loại khoảnh khắc hoặc quét cả video');
  if (q.cach === 'claude') {
    say({ pct: 70, buoc: `Bước 3/4 · ✻ Claude xem ${ds.length} đoạn ứng viên, chọn ${so} đoạn hay nhất` });
    const r = await AiEdit.chonHighlight({ file: q.file, so_luong: so, do_dai: L, loai: q.loai, info: q.info || {}, ghi_chu: q.ghi_chu || '',
      ung_vien: ds.map((d, i) => ({ i, a: d.a, b: d.b, t: d.tNeo, loai: d.loai, gia: d.gia, text: d.text.slice(0, 700) })) },
      { ffmpeg: FFMPEG, mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log });
    const moi = [];
    (r.highlights || []).forEach(x => { const d = ds[x.ung_vien]; if (!d || moi.includes(d)) return;
      moi.push(Object.assign(d, { tieu_de: x.tieu_de || d.tieu_de, ly_do: x.ly_do || d.ly_do, loai: Live.LOAI[x.loai] ? x.loai : d.loai, mat_xem: x.so_mat_xem || '', claude: true })); });
    if (moi.length) ds = moi;
  }
  ds = ds.slice(0, so);
  // nhạc nền nhỏ dưới giọng live: bài khách chọn, hoặc kho nhạc miễn phí bản quyền theo tông
  let music = q.nhac || '', credit = '';
  if (q.nhac === undefined || q.nhac === 'auto') ({ file: music, credit } = chonNhacKho(q.tong || 'nang-dong'));
  const goc = slugAscii(path.basename(q.file).replace(/\.[^.]+$/, '')).slice(0, 30) || 'live', moc = Date.now().toString(36), out = [];
  // 4. từng đoạn: bỏ à/ờ, khoảng lặng; phụ đề, zoom giật, sticker, nhạc; tiêu đề + nhãn LIVE + giá nổ to + nút mua
  for (let k = 0; k < ds.length; k++) {
    const h = ds[k], len = +(h.b - h.a).toFixed(2), ten = h.tieu_de.replace(/\*/g, '');
    say({ pct: 74 + Math.round(k / ds.length * 25), buoc: `Bước 4/4 · Cắt + dựng video ${k + 1}/${ds.length}: ${ten}` });
    const W = words.filter(w => w.t0 >= h.a - 0.05 && w.t1 <= h.b + 0.05).map(w => ({ t0: +(w.t0 - h.a).toFixed(3), t1: +(w.t1 - h.a).toFixed(3), text: w.text }));
    const S = sil.filter(([x, y]) => y > h.a && x < h.b).map(([x, y]) => [Math.max(0, x - h.a), Math.min(len, y - h.a)]);
    const pl = q.cat_thua === false ? { keep: [[0, len]], words: W, joins: [], total: len } : TuEdit.plan(W, S, len);
    const name = `live-${goc}-${moc}-${k + 1}.mp4`;
    await cutVideo(src, pl.keep.map(([x, y]) => [+(x + h.a).toFixed(3), +(y + h.a).toFixed(3)]), path.join(MEDIA, name), pl.total, () => {}, ngang, { tu: h.a, dai: len });
    const info = Object.assign({}, q.info || {}, { cta: (q.info || {}).cta || 'Bấm giỏ hàng mua ngay 🛒' });
    const model = TuEdit.build({ file: name, total: pl.total, words: pl.words, joins: pl.joins, data: styleData(), tong: q.tong || 'nang-dong', info, music, captions: q.phu_de !== false });
    if (ngang) model.clips.forEach(c => { if (c.type === 'video') c.fit = 'mo-nen'; });
    Live.trangTri(model, h, { mapT: x => Live.mapKeep(pl.keep, x - h.a), lichLive: info.lich_live, cta: info.cta });
    ghiCongNhac(model, credit);
    // 📝 ghi chú của khách (lệnh số 1): ép + kiểm từng ý trên video này (màu chữ, nhạc nhỏ, chữ thêm, không zoom…); trước khi né mặt để chữ thêm cũng né mặt
    const baoGhiChu = q.ghi_chu ? LenhKhach.apVaKiem(model, q.ghi_chu, { files: [{ name, kind: 'video', duration: pl.total }], ten: 'Livestream',
      cheKhongCo: 'Edit video Livestream chưa tự che được: mở video highlight rồi dùng ô 📺 Sửa Edit Livestream' }) : [];
    if (baoGhiChu.length) model.baoGhiChu = { luc: Date.now(), yc: String(q.ghi_chu).slice(0, 2000), ds: baoGhiChu };
    TranhMat.apply(model, coVaMat([name]));
    model.name = `live-${k + 1}-${slugAscii(ten).slice(0, 40)}`;
    out.push({ a: h.a, b: h.b, loai: h.loai, tieu_de: h.tieu_de, ly_do: h.ly_do, diem: h.diem, gia: h.gia, mat_xem: h.mat_xem || '', claude: !!h.claude, file: name, dai: pl.total, model, bao_ghi_chu: baoGhiChu });
  }
  say({ pct: 100, buoc: `Xong ${out.length} video highlight`, con: 0 });
  return { ten: path.basename(q.file), tong: pr.duration, highlights: out };
}

// Whisper hay "bịa" lời kết video YouTube khi đoạn clip không có người nói (im lặng, nhạc, tiếng ồn):
// "Hãy subscribe cho kênh Ghiền Mì Gõ để không bỏ lỡ những video hấp dẫn"... Bỏ đúng câu bịa, giữ lời thật trước/sau.
// Chắc chắn bịa: bỏ luôn. Có thể là lời thật (shop cũng hay nói "đăng ký kênh"): chỉ bỏ khi câu đó rơi vào đoạn gần như im lặng.
const FAKE_CHAC = /subscribe|ghiền\s*mì\s*gõ|mì\s*gõ|không\s+bỏ\s+lỡ\s+những\s+video\s+hấp\s+dẫn|vietsub|phụ\s*đề\s+(bởi|được\s+thực\s+hiện)|la\s*la\s*school|amara\.org/i;
const FAKE_NGHI = /đăng\s+k[ýí]\s+(cho\s+)?kênh|like\s+(và\s+)?share|bấm\s+chuông|cảm\s+ơn\s+các\s+bạn\s+đã\s+(xem|theo\s+dõi|lắng\s+nghe)|hẹn\s+gặp\s+lại\s+các\s+bạn/i;
export const laCauBia = s => FAKE_CHAC.test(String(s || ''));
// Bỏ câu bịa khỏi chữ đang hiện ở thanh tiến độ (kể cả câu đang nghe dở)
const chuSach = t => String(t || '').split(/(?<=[.!?…])\s+/).filter(s => !laCauBia(s)).join(' ');
function dropHallucinations(words, quiet = []) {
  // gom thành câu: dấu chấm/hỏi/than hoặc ngắt quãng > 0.8 giây
  const sents = []; let cur = [];
  words.forEach(w => {
    if (cur.length && w.t0 - cur[cur.length - 1].t1 > 0.8) { sents.push(cur); cur = []; }
    cur.push(w);
    if (/[.!?…]$/.test(w.text)) { sents.push(cur); cur = []; }
  });
  if (cur.length) sents.push(cur);
  // tỉ lệ thời gian câu nằm trong đoạn im lặng
  const imLang = s => {
    const a = s[0].t0, b = s[s.length - 1].t1, len = Math.max(0.05, b - a); let q = 0;
    quiet.forEach(([x, y]) => { q += Math.max(0, Math.min(b, y) - Math.max(a, x)); });
    return q / len;
  };
  return sents.filter(s => {
    const t = s.map(w => w.text).join(' '), q = imLang(s);
    if (FAKE_CHAC.test(t)) return false;
    if (FAKE_NGHI.test(t) && q > 0.4) return false;
    return q < 0.85;                       // gần như im lặng hoàn toàn mà vẫn ra chữ = bịa
  }).flat();
}
// Các đoạn gần như im lặng trong file wav (dưới -40 dB, dài từ 0.4 giây)
function doanImLang(wav) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-i', wav, '-af', 'silencedetect=noise=-40dB:d=0.4', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const out = []; let st = null;
  for (const l of (r.stderr || '').split(/\r?\n/)) {
    let m = l.match(/silence_start: ([\d.]+)/); if (m) st = parseFloat(m[1]);
    m = l.match(/silence_end: ([\d.]+)/); if (m && st != null) { out.push([st, parseFloat(m[1])]); st = null; }
  }
  if (st != null) out.push([st, 1e9]);
  return out;
}

// ---- Giọng đọc AI (Piper, chạy trên máy) ----
const PIPER_DIR = process.env.ATD_THU_PIPER || path.join(TOOLS, 'piper');   // ATD_THU_PIPER: thư mục Piper riêng cho bài thử (GHI NHO\phap-ly-app), không đụng tools\piper
// Windows: tools\python\python.exe, gói ở Lib\site-packages; Mac: tools/python/bin/python3, gói ở lib/python3.x/site-packages
const PYTHON = process.platform === 'win32' ? path.join(TOOLS, 'python', 'python.exe') : path.join(TOOLS, 'python', 'bin', 'python3');
const NGHE_MAC = path.join(TOOLS, 'scripts', 'nghe-mac.py');
function coGoiPy(ten) {
  const goc = path.join(TOOLS, 'python');
  if (fs.existsSync(path.join(goc, 'Lib', 'site-packages', ten))) return true;
  try { return fs.readdirSync(path.join(goc, 'lib')).some(d => /^python3/.test(d) && fs.existsSync(path.join(goc, 'lib', d, 'site-packages', ten))); } catch { return false; }
}
const VIENEU_OK = () => fs.existsSync(PYTHON) && coGoiPy('vieneu');
const RIENG = path.join(APP, 'giong-rieng');
const riengList = () => { try { return loadJson(path.join(RIENG, 'danh-sach.json')); } catch { return []; } };
/* 🎙 Giọng Piper tiếng Việt (checklist pháp lý 29/11/2026 mục 5): chỉ còn vi_VN-vais1000-medium, dữ liệu VAIS-1000 (CC BY 4.0, ghi nguồn "VAIS-1000"),
   bản HuggingFace huấn luyện lại 20/11/2026 từ mô hình gốc hifi_tts_92 (Hi-Fi TTS, CC BY 4.0). Bản vais1000 cũ (máy cài trước 20/11) học tiếp từ giọng
   lessac (dữ liệu Blizzard 2013, giấy phép riêng của Edinburgh) nên coi như chưa cài: bấm "⬇ Cài giọng nhẹ" là máy tải bản mới.
   vivos (CC BY-NC-SA: cấm thương mại) và 25hours_single (không rõ giấy phép): không tải nữa, máy đã có thì ẩn; dự án cũ đổi sang giọng được phép cùng giới.
   Tải đúng bản đã kiểm (commit + SHA-256), cùng bản với bộ cài (dong-goi\cai-dat-gui\BoCai.cs, dong-goi\mac\cai-dat.sh) */
const PIPER_VI = { rev: 'e929968c3761f1c281875787685a745863db838d', duong: 'vi/vi_VN/vais1000/medium/', model: 'vi_VN-vais1000-medium',
  tep: { '.onnx.json': ['19240ab1eb13e5eb9c7dd00f9d1de5db08ff88d591c5008cbd24f1a25f51e13a', 6197], '.onnx': ['0567643f67b8329a46b3f0b549befc58e1e7e21ef558677768068d23a41d8471', 63221984] } };
const PIPER_BO = ['vi_VN-vivos-x_low', 'vi_VN-25hours_single-low'];
const GIONG_DOI = { 'nu-am': ['vn-ngoc-huyen', 'vn-truc-ly', 'nu-trong'], 'nam-am': ['vn-hai-dang', 'vn-thien-minh', 'nu-trong'], 'nam-tram': ['vn-thien-minh', 'vn-hai-dang', 'nu-trong'] };
// giọng Piper tiếng Việt đúng bản đã kiểm: cỡ file mô hình + SHA-256 file cấu hình (6 KB, đọc nhanh)
function piperViDung(model) {
  if (path.basename(model, '.onnx') !== PIPER_VI.model) return true;
  try { return fs.statSync(model).size === PIPER_VI.tep['.onnx'][1] && sha256Tep(model + '.json') === PIPER_VI.tep['.onnx.json'][0]; } catch { return false; }
}
/* piper.exe 2023.11.14-2 (Windows) văng khi cấu hình giọng có "cụm nguyên âm" của Piper 1.5 (vowel_clusters: khóa phoneme_id_map nhiều ký tự như "aɪ",
   lỗi "is not a single codepoint"): giọng HuggingFace huấn luyện lại từ 11/2026 (vais1000 mới, kathleen…). Đưa nó bản cấu hình bỏ các khóa đó
   (vais1000: các cụm này không có trong dữ liệu học, đếm = 0, nên đọc y như Piper 1.5). Bản vá ở app\build\piper-cau-hinh, theo cỡ + giờ sửa của file gốc */
function cauHinhPiper(model) {
  const goc = model + '.json';
  let j, st; try { j = loadJson(goc); st = fs.statSync(goc); } catch { return ''; }
  const map = j.phoneme_id_map || {}, bo = Object.keys(map).filter(k => [...k].length !== 1);
  if (!bo.length) return '';
  const ra = path.join(APP, 'build', 'piper-cau-hinh', `${path.basename(model)}-${st.size}-${Math.round(st.mtimeMs)}.json`);
  if (!fs.existsSync(ra)) {
    for (const k of bo) delete map[k];
    delete j.vowel_clusters;
    fs.mkdirSync(path.dirname(ra), { recursive: true }); fs.writeFileSync(ra + '.tam', JSON.stringify(j)); fs.renameSync(ra + '.tam', ra);
  }
  return ra;
}
export function voices() {
  const V = loadJson(path.join(HERE, 'giong.json'));
  const ok = VIENEU_OK();
  V.giong = [...riengList(), ...V.giong.filter(v => (v.engine !== 'vieneu' || ok) && !(v.engine === 'piper' && PIPER_BO.includes(v.model)))];
  V.mac_dinh = ok ? 'vn-truc-ly' : 'nu-trong';
  return V;
}
function runVieneu(args) {
  const env = Object.assign({}, process.env, { HF_HOME: path.join(TOOLS, 'hf-cache'), HF_HUB_DISABLE_TELEMETRY: '1' });
  return JSON.parse(run(PYTHON, ['-I', path.join(TOOLS, 'scripts', 'giong-rieng.py'), ...args], { env }).trim().split('\n').pop());
}
/* Học giọng chính chủ: chỉ khi người dùng xác nhận có quyền dùng giọng này. */
export function hocGiong(q) {
  if (q.dong_y !== true) throw new Error('Chưa xác nhận quyền dùng giọng: không học giọng');
  if (!VIENEU_OK()) throw new Error(`Chưa cài VieNeu-TTS (bộ học giọng riêng) nên máy này chưa học giọng được. Chạy lại ${CAI_LAI} khi máy có mạng để cài phần còn thiếu; trong lúc chờ, chọn 1 giọng AI có sẵn`);
  const src = path.join(MEDIA, path.basename(q.file || ''));
  if (!q.file || !fs.existsSync(src)) throw loiDocTieng(src, new Error('không thấy file'));
  const slug = String(q.ten || 'giong').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'giong';
  fs.mkdirSync(RIENG, { recursive: true });
  const wav = path.join(RIENG, slug + '.wav'), npz = path.join(RIENG, slug + '.npz');
  // tiến độ cho thanh 🎤 (@@TIEN_DO): bước học (hoc:true) không báo được %, giao diện cho thanh chạy theo thời gian ước lượng
  progLine({ pct: 12, buoc: 'Tách tiếng nói từ file' });
  // mono 24 kHz, at most 30 s, leading silence trimmed
  try { run(FFMPEG, ['-y', '-v', 'error', '-i', src, '-vn', '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,atrim=0:30', '-ac', '1', '-ar', '24000', wav]); }
  catch (e) { throw e.loai ? e : loiDocTieng(src, e); }
  let giay = 0; try { giay = probe(wav).duration; } catch {}
  if (giay < 4) throw new Error(`Đoạn ghi âm quá ngắn hoặc quá nhỏ tiếng (máy chỉ nghe được ${giay.toFixed(1)} giây có tiếng): cần ít nhất 5 giây nói rõ, nơi yên tĩnh`);
  progLine({ pct: 15, buoc: `Máy đang học chất giọng từ ${Math.round(giay)} giây tiếng nói`, hoc: true });
  runVieneu(['enroll', wav, npz]);
  progLine({ pct: 98, buoc: 'Lưu giọng' });
  const list = riengList().filter(v => v.id !== 'rieng-' + slug);
  const item = { id: 'rieng-' + slug, ten: '🎤 ' + (q.ten || slug), gioi: 'riêng', engine: 'rieng', npz: slug + '.npz', ngay: new Date().toISOString().slice(0, 10), dong_y: true, nguoi_xac_nhan: q.nguoi_xac_nhan || '' };
  list.unshift(item);
  fs.writeFileSync(path.join(RIENG, 'danh-sach.json'), JSON.stringify(list, null, 1));
  return item;
}
function splitSentences(text) {
  return String(text).replace(/\r/g, '').split(/(?<=[.!?…])\s+|\n+/).map(s => s.trim()).filter(Boolean);
}
/* Đọc kịch bản: mỗi câu 1 file rồi ghép, trả về file wav + mốc thời gian từng câu và từng từ.
   chinh (🎙 Giọng đọc AI ở trang chủ, lib/giong-doc.mjs; bỏ trống = như cũ): {cau: [câu đã tách sẵn], nghi: [giây nghỉ thêm sau từng câu],
   toc_do: 0.5–2 (nhân tốc độ của kiểu đọc), cao_do: ±6 nửa cung (cộng vào kiểu đọc), giong: giọng ngoài danh sách (giọng nước ngoài Piper đã tải)} */
export function speak(text, voiceId, styleId, outWav, chinh = {}) {
  const V = voices();
  // giọng Piper đã gỡ (dự án / Trợ Lý / phiếu cũ còn lưu nu-am, nam-am, nam-tram): đổi sang giọng được phép cùng giới
  const id = V.giong.some(x => x.id === voiceId) ? voiceId : (GIONG_DOI[voiceId] || []).find(k => V.giong.some(x => x.id === k)) || voiceId;
  const v = chinh.giong || V.giong.find(x => x.id === id) || V.giong.find(x => x.id === V.mac_dinh) || V.giong[0];
  if (!chinh.giong && GIONG_DOI[voiceId] && v.id !== voiceId)   // task 🎬 / nhật ký thấy rõ giọng đã đổi (máy chỉ có Piper thì không còn giọng nam)
    log(`Giọng "${voiceId}" đã gỡ vì giấy phép, dùng giọng "${v.id}"${/^nam/.test(voiceId) && v.gioi !== 'nam' ? ' (máy chưa có giọng nam VieNeu)' : ''}`);
  const st0 = V.kieu_doc.find(x => x.id === styleId) || V.kieu_doc[0];
  const nhan = Math.min(2, Math.max(0.5, +chinh.toc_do || 1)), them = Math.min(6, Math.max(-6, +chinh.cao_do || 0));
  const st = Object.assign({}, st0, { toc_do: +(st0.toc_do / nhan).toFixed(4), cao_do: (st0.cao_do || 0) + them });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tts-'));
  const sentences = Array.isArray(chinh.cau) && chinh.cau.length ? chinh.cau.map(s => String(s).trim()).filter(Boolean) : splitSentences(text);
  const parts = [], segs = [];
  let t = 0;
  const gap = 0.18, nghi = i => gap + Math.max(0, Math.min(10, +((chinh.nghi || [])[i]) || 0));
  // raw[i] = un-processed wav of sentence i, sr = its sample rate
  let raw = [], sr = 24000;
  if (v.engine === 'vieneu' || v.engine === 'rieng') {
    const q = path.join(tmp, 'q.json');
    fs.writeFileSync(q, JSON.stringify({ sentences, voice: v.engine === 'rieng' ? path.join(RIENG, v.npz) : v.preset, speed: +(1 / st.toc_do).toFixed(3) }));
    raw = runVieneu(['saymany', q, tmp]).files;
    sr = 0; // read from file
  } else {
    const exePiper = path.join(PIPER_DIR, 'piper', exe('piper'));
    // Mac: gói piper-tts (python -m piper nhận cùng tham số, đọc chữ từ stdin) thay cho piper.exe
    const pyPiper = process.platform === 'darwin' && !fs.existsSync(exePiper) && fs.existsSync(PYTHON) && coGoiPy('piper');
    const model = path.join(PIPER_DIR, 'voices', v.model + '.onnx');
    // giữ nguyên chữ "Chưa cài giọng đọc (Piper)": giao diện thấy chữ này là gắn nút ⬇ Cài giọng nhẹ cạnh dòng lỗi
    if ((!pyPiper && !fs.existsSync(exePiper)) || !fs.existsSync(model)) throw new Error('Chưa cài giọng đọc (Piper): bấm "⬇ Cài giọng nhẹ" để máy tự cài, hoặc chọn giọng không có chữ (nhẹ)');
    if (!piperViDung(model)) throw new Error('Chưa cài giọng đọc (Piper) bản mới: bấm "⬇ Cài giọng nhẹ" để máy tải giọng Nữ trong trẻo bản mới (63 MB), hoặc chọn giọng không có chữ (nhẹ)');
    sr = loadJson(model + '.json').audio.sample_rate;
    const cfg = pyPiper ? '' : cauHinhPiper(model);   // piper.exe cũ + giọng Piper 1.5: cấu hình đã vá (Mac dùng piper-tts mới, đọc thẳng file gốc)
    sentences.forEach((s, i) => {
      const r = path.join(tmp, `r${i}.wav`);
      const args = ['-m', model, ...(cfg ? ['-c', cfg] : []), '-f', r, '--length_scale', String(st.toc_do), '--sentence_silence', '0'];
      if (v.speaker != null) args.push('-s', String(v.speaker));
      if (pyPiper) run(PYTHON, ['-I', '-m', 'piper', ...args], { input: s }); else run(exePiper, args, { input: s });
      raw.push(r);
    });
  }
  sentences.forEach((s, i) => {
    const fx = path.join(tmp, `p${i}.wav`);
    const rawI = raw[i];
    const srI = sr || +run(FFPROBE, ['-v', 'error', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', rawI]).trim();
    // pitch shift without changing speed; normalise to 48 kHz stereo
    const f = Math.pow(2, (st.cao_do || 0) / 12);
    const af = (st.cao_do ? `asetrate=${Math.round(srI * f)},aresample=${srI},atempo=${(1 / f).toFixed(4)},` : '') + 'aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=11';
    run(FFMPEG, ['-y', '-v', 'error', '-i', rawI, '-af', af, '-ac', '2', fx]);
    const d = probe(fx).duration;
    segs.push({ text: s, t0: +t.toFixed(3), t1: +(t + d).toFixed(3) });
    parts.push(fx);
    t += d + nghi(i);
  });
  // concat filter with explicit padding (the concat demuxer's `duration` clipped the last sentence)
  const inputs = parts.flatMap(p => ['-i', p]);
  const fc = parts.map((_, i) => `[${i}]apad=pad_dur=${nghi(i)}[a${i}]`).join(';') + ';' + parts.map((_, i) => `[a${i}]`).join('') + `concat=n=${parts.length}:v=0:a=1[o]`;
  run(FFMPEG, ['-y', '-v', 'error', ...inputs, '-filter_complex', fc, '-map', '[o]', '-c:a', 'pcm_s16le', outWav]);
  fs.rmSync(tmp, { recursive: true, force: true });
  // từ: chia thời lượng câu theo độ dài chữ
  const words = [];
  segs.forEach(sg => {
    const ws = sg.text.split(/\s+/).filter(Boolean), total = ws.reduce((a, w) => a + w.length + 1, 0);
    let c = sg.t0;
    ws.forEach(w => { const d = (sg.t1 - sg.t0) * (w.length + 1) / total; words.push({ t0: +c.toFixed(3), t1: +(c + d).toFixed(3), text: w }); c += d; });
  });
  return { file: path.basename(outWav), duration: probe(outWav).duration, segments: segs, words, voice: v.id, style: st.id };
}

// ---- ⬇ Cài giọng nhẹ (Piper) ngay trong app, cho máy mà bước Piper của bộ cài từng đứt mạng (lỗi "Chưa cài giọng đọc (Piper)") ----
// Windows: piper.exe (GitHub rhasspy/piper 2023.11.14-2, như CAI-DAT.ps1); Mac: gói piper-tts (pip).
// Giọng tiếng Việt: chỉ vais1000 đúng bản PIPER_VI (HuggingFace rhasspy/piper-voices, kiểm SHA-256), chỉ tải file còn thiếu / sai bản;
// giọng đã gỡ (vivos, 25hours_single) còn trên máy thì xóa.
const PIPER_ZIP = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip';
const sha256Tep = f => { try { return crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); } catch { return ''; } };
async function taiVe(url, dich, onPct) {
  const r = await fetch(url, { headers: { 'User-Agent': 'atd-studio' } });
  if (!r.ok) throw new Error(`Không tải được ${path.basename(dich)} (HTTP ${r.status}): kiểm tra mạng rồi bấm lại`);
  const tong = +r.headers.get('content-length') || 0, tam = dich + '.tai', out = fs.createWriteStream(tam), hash = crypto.createHash('sha256');
  let co = 0;
  try {
    for await (const c of r.body) { hash.update(c); co += c.length; if (!out.write(c)) await new Promise(ok => out.once('drain', ok)); if (tong && onPct) onPct(co / tong); }
    await new Promise((ok, no) => out.end(e => (e ? no(e) : ok())));
  } catch (e) { out.destroy(); fs.rmSync(tam, { force: true }); throw new Error('Mạng chập chờn khi tải ' + path.basename(dich) + ', bấm lại'); }
  if (tong && co !== tong) { fs.rmSync(tam, { force: true }); throw new Error(path.basename(dich) + ' tải về không trọn vẹn, bấm lại'); }
  fs.renameSync(tam, dich);
  return { sha: hash.digest('hex'), size: co };
}
export async function caiPiper(say) {
  const thuMuc = path.join(PIPER_DIR, 'voices'), exePiper = path.join(PIPER_DIR, 'piper', exe('piper'));
  fs.mkdirSync(thuMuc, { recursive: true });
  if (process.platform === 'win32') {
    if (!fs.existsSync(exePiper)) {
      const z = path.join(PIPER_DIR, 'piper.zip');
      await taiVe(PIPER_ZIP, z, p => say({ pct: 2 + p * 23, buoc: 'Tải bộ đọc Piper (21 MB)' }));
      say({ pct: 26, buoc: 'Giải nén bộ đọc Piper' });
      run('tar', ['-xf', z, '-C', PIPER_DIR]); fs.rmSync(z, { force: true });
      if (!fs.existsSync(exePiper)) throw new Error('Giải nén bộ đọc Piper lỗi, bấm lại');
    }
  } else if (!coGoiPy('piper')) {
    if (!fs.existsSync(PYTHON)) throw new Error('Máy chưa có Python: chạy lại bộ cài Dinh Hung Luu');
    say({ pct: 5, buoc: 'Cài bộ đọc Piper (piper-tts)' });
    run(PYTHON, ['-m', 'pip', 'install', '-q', '--disable-pip-version-check', '--no-warn-script-location', 'piper-tts'], { timeout: 900000 });
    if (!coGoiPy('piper')) throw new Error('Chưa cài được piper-tts, kiểm tra mạng rồi bấm lại');
  }
  say({ pct: 28, buoc: 'Kiểm giọng tiếng Việt' });
  for (const m of PIPER_BO) for (const d of ['.onnx', '.onnx.json']) fs.rmSync(path.join(thuMuc, m + d), { force: true });   // vivos (cấm thương mại), 25hours_single (không rõ giấy phép)
  const thieu = Object.entries(PIPER_VI.tep).map(([d, [sha, co]]) => ({ f: path.join(thuMuc, PIPER_VI.model + d), d, sha, co })).filter(x => sha256Tep(x.f) !== x.sha);
  const tong = thieu.reduce((s, x) => s + x.co, 0) || 1;
  let xong = 0;
  for (const x of thieu) {   // file cấu hình (6 KB) trước, mô hình sau: đứt giữa chừng thì giọng vẫn tính là chưa cài, bấm lại tải tiếp
    const k = await taiVe(`https://huggingface.co/rhasspy/piper-voices/resolve/${PIPER_VI.rev}/${PIPER_VI.duong}${PIPER_VI.model}${x.d}`, x.f, p => say({ pct: 30 + 68 * (xong + p * x.co) / tong, buoc: 'Tải giọng Nữ trong trẻo (VAIS-1000, 63 MB)' }));
    if (k.sha !== x.sha) { fs.rmSync(x.f, { force: true }); throw new Error('Giọng Nữ trong trẻo tải về không trọn vẹn, bấm lại'); }
    xong += x.co;
  }
  say({ pct: 100, buoc: 'Đã cài giọng nhẹ' });
  return { ok: true, tai_them: thieu.length };
}

// ---- Kho nhạc nền miễn phí bản quyền (app/nhac/kho, tải bằng tools/scripts/kho-nhac.mjs: CC0 / CC BY) ----
/* Chọn 1 bài theo tông, chép vào media. Kho trống thì dùng nhạc tự tạo cũ (app/nhac). Trả về {file, credit}. */
export function chonNhacKho(tong) {
  const kho = path.join(APP, 'nhac', 'kho');
  let list = []; try { list = loadJson(path.join(kho, 'danh-sach.json')).filter(x => fs.existsSync(path.join(kho, x.file))); } catch {}
  const pool = list.filter(x => x.tong === tong).length ? list.filter(x => x.tong === tong) : list;
  if (pool.length) {
    const b = pool[Math.floor(Math.random() * pool.length)];
    const dst = path.join(MEDIA, 'nhac-' + b.file);
    if (!fs.existsSync(dst)) fs.copyFileSync(path.join(kho, b.file), dst);
    return { file: 'nhac-' + b.file, credit: b.ghi_cong || '' };
  }
  const lib = path.join(APP, 'nhac'), pickTone = { 'sang-trong': 'chill', 'nhe-nhang': 'chill', 'cam-xuc': 'chill', 'vui-nhon': 'vui', 'chuyen-nghiep': 'chill' }[tong] || 'soi-dong';
  const f = fs.existsSync(lib) ? fs.readdirSync(lib).find(n => n.startsWith(pickTone) && /\.mp3$/.test(n)) : null;
  if (!f) return { file: '', credit: '' };
  fs.copyFileSync(path.join(lib, f), path.join(MEDIA, 'nhac-' + f));
  return { file: 'nhac-' + f, credit: '' };
}
// CC BY: ghi tên tác giả vào caption đăng bài
function ghiCongNhac(model, credit) {
  if (!credit) return;
  model.nhacGhiCong = credit;
  model.post = model.post || {};
  if (!String(model.post.caption || '').includes(credit)) model.post.caption = ((model.post.caption || '').trim() + '\n' + credit).trim();
}

// ---- Dò khuôn mặt (YuNet trên Python của máy), để chữ không đè lên mặt ----
const FACE_FPS = 2;
/* Trả về {w, h, samples:[{t, box:[x,y,w,h] tỉ lệ 0..1 | null}]} theo thời gian gốc của file; lưu đệm theo ngày sửa file. */
export function khuonMat(name) {
  const src = path.join(MEDIA, path.basename(name));
  const k = kindOf(name);
  if (!fs.existsSync(src) || (k !== 'video' && k !== 'image') || !fs.existsSync(PYTHON)) return null;
  const st = fs.statSync(src);
  // v5 (24/11): khuon-mat.py trả thêm boxes = mọi mặt trong khung (video 2 người) + bỏ "mặt" nhận nhầm ở cận cảnh sản phẩm: đệm cũ dò lại
  const cache = path.join(APP, 'build', 'khuon-mat', path.basename(name).replace(/[^\w.-]+/g, '_') + `-${st.size}-${Math.round(st.mtimeMs)}-v5.json`);
  try { return loadJson(cache); } catch {}
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'km-'));
  try {
    const args = k === 'image' ? ['-i', src, '-frames:v', '1'] : ['-i', src, '-vf', `fps=${FACE_FPS},scale=480:-2`];
    if (k === 'image') args.push('-vf', 'scale=480:-2');
    run(FFMPEG, ['-y', '-v', 'error', ...args, '-q:v', '4', path.join(tmp, 'f%04d.jpg')]);
    // bản dò mặt trong app\lib (nâng cấp trong app chỉ chép thư mục app) trước, bản của bộ cài (tools\scripts) khi chưa có; bộ dò YuNet ở tools\models
    const py = [path.join(HERE, 'khuon-mat.py'), path.join(TOOLS, 'scripts', 'khuon-mat.py')].find(f => fs.existsSync(f));
    const r = JSON.parse(run(PYTHON, ['-I', py, tmp, String(FACE_FPS), path.join(TOOLS, 'models', 'face_detection_yunet_2023mar.onnx')]).trim().split('\n').pop());
    if (k === 'image') r.image = true;
    fs.mkdirSync(path.dirname(cache), { recursive: true });
    fs.writeFileSync(cache, JSON.stringify(r));
    return r;
  } catch (e) { log('Không dò được mặt:', name, e.message); return null; }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
// cỡ gốc + khuôn mặt từng file cho TranhMat: né mặt, và video ngang trọn khung thì chữ nằm ở dải nền mờ trên / dưới
// (file không dò được mặt vẫn có cỡ để biết video nằm đâu trong khung)
export function coVaMat(names) {
  const out = {};
  [...new Set(names)].forEach(n => {
    const k = kindOf(n); if (k !== 'video' && k !== 'image') return;
    try { const p = probe(path.join(MEDIA, path.basename(n))); if (p.w && p.h) out[n] = { w: p.w, h: p.h, samples: [], image: k === 'image' || undefined }; } catch {}
  });
  return Object.assign(out, khuonMatNhieu(names));
}
export function khuonMatNhieu(names) {
  const out = {};
  [...new Set(names)].forEach(n => { const r = khuonMat(n); if (r) out[n] = r; });
  return out;
}

function loadJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); }
function styleData() {
  const p = path.join(os.homedir(), '.claude', 'skills', 'video-phong-cach', 'phong-cach.json');
  const local = path.join(APP, 'phong-cach.json');
  return loadJson(fs.existsSync(p) ? p : local);
}
function fontList() { return loadJson(path.join(APP, 'fonts', 'fonts.json')); }

/* Viết nội dung: AI (Claude, nếu khách có key và che_do != 'mau') hoặc mẫu có sẵn. */
export async function vietNoiDung(q) {
  const inp = { kieu: q.kieu_video, nganh: q.nganh_hang, tong: q.tong_cam_xuc, seed: q.seed, doDai: q.do_dai,
    info: { shop: q.shop, sanPham: q.san_pham, giaCu: q.gia_cu, giaMoi: q.gia, loiIch: q.diem_noi_bat || [], ghiChu: q.ghi_chu, hook: q.hook } };
  if (q.che_do !== 'mau' && KetNoi.status().ai.ready) {
    try { return await KetNoi.vietAI(inp, styleData()); }
    catch (e) { if (q.che_do === 'ai') throw e; log('AI viết lỗi, dùng mẫu:', e.message); }
  }
  return NoiDung.viet(inp);
}

export async function autoModel(phieu) {
  // Thiếu nội dung thì tự viết (hook, lợi ích, lời đọc, kêu gọi, caption, hashtag)
  let post = null;
  if (phieu.tu_viet !== false && !phieu.hook && !phieu.loi_doc) {
    log('Tự viết nội dung…');
    const c = await vietNoiDung(phieu);
    phieu = Object.assign({}, phieu, { hook: c.hook, cta: phieu.cta || c.cta, diem_noi_bat: phieu.diem_noi_bat && phieu.diem_noi_bat.length ? phieu.diem_noi_bat : c.loiIch, loi_doc: phieu.giong ? c.loiDoc : '' });
    post = { tieuDe: c.tieuDe, caption: c.caption, hashtags: c.hashtags, nguon: c.nguon };
  }
  const names = (phieu.media && phieu.media.length ? phieu.media : fs.readdirSync(MEDIA)).filter(n => kindOf(n) === 'video' || kindOf(n) === 'image');
  const media = names.map(n => {
    const k = kindOf(n);
    const pr = k === 'video' || k === 'image' ? probe(path.join(MEDIA, n)) : { duration: 0, hasAudio: false };
    return { name: n, kind: k, duration: k === 'video' ? pr.duration : 0, hasAudio: k === 'video' && pr.hasAudio, w: pr.w || 0, h: pr.h || 0 };   // w, h: video ngang thì dựng trọn cảnh + nền mờ
  });
  const transcripts = {};
  if (phieu.phu_de !== false) for (const m of media) if (m.kind === 'video' && m.hasAudio) {
    log('Nhận dạng lời nói:', m.name);
    try { transcripts[m.name] = await transcribe(path.join(MEDIA, m.name), progLine); } catch (e) { log('Bỏ qua phụ đề:', e.message); }
  }
  // phiếu không ghi nhạc (hoặc "auto"): lấy kho nhạc miễn phí bản quyền theo tông
  let nhac = { file: phieu.nhac || '', credit: '' };
  if (!phieu.nhac || phieu.nhac === 'auto') nhac = chonNhacKho(phieu.tong_cam_xuc);
  let voiceover = null;
  if (phieu.loi_doc && String(phieu.loi_doc).trim()) {
    log('Đọc kịch bản bằng giọng AI:', phieu.giong || 'mặc định');
    voiceover = speak(phieu.loi_doc, phieu.giong, phieu.kieu_doc, path.join(MEDIA, `giong-${Date.now()}.wav`));
  }
  const model = TuDong.build({
    data: styleData(), kieu: phieu.kieu_video, nganh: phieu.nganh_hang, tong: phieu.tong_cam_xuc, media, transcripts, voiceover, khung: phieu.khung,
    captions: phieu.phu_de !== false, duration: phieu.do_dai ? parseFloat(phieu.do_dai) : 0, music: nhac.file,
    info: { shop: phieu.shop, sanPham: phieu.san_pham, giaCu: phieu.gia_cu, giaMoi: phieu.gia, loiIch: phieu.diem_noi_bat || [], hook: phieu.hook, cta: phieu.cta }
  });
  if (post) model.post = post;
  ghiCongNhac(model, nhac.credit);
  log('Dò khuôn mặt, dời chữ không đè mặt:', TranhMat.apply(model, coVaMat(media.map(m => m.name))), 'chữ');
  return model;
}

/* 💽 Chỗ trống lúc xuất (27/11/2026, khách báo "chạy xong 1 video thì báo lỗi"): HyperFrames không chịu xuất khi thư mục tạm của máy (ổ C) còn dưới 1 GB
   ("Low disk space: 0.9 GB free at …\Temp"), mà mỗi lần xuất nó để lại file tạm trong đó (hyperframes-extract-cache-*, vài trăm MB mỗi video) nên máy ổ C nhỏ
   xuất được 1-2 video là lỗi. Giờ trước khi xuất: dọn file tạm HyperFrames cũ quá 2 giờ khi ổ tạm còn dưới 3 GB; vẫn chật mà ổ cài Dinh Hung Luu rộng hơn thì cho
   HyperFrames dùng app\build\tam làm thư mục tạm (trả về biến môi trường TEMP / TMP / TMPDIR cho lệnh xuất); cả 2 ổ đều hết chỗ thì báo rõ cần xóa bớt bao nhiêu. */
const choTrong = d => { try { const s = fs.statfsSync(d); return Number(s.bavail) * Number(s.bsize); } catch { return null; } };
function choTamXuat(outFile, say) {
  const GB = 1024 ** 3, tam = os.tmpdir(), gb = b => (b / GB).toFixed(1);
  let t = choTrong(tam);
  if (t == null) return {};
  if (t < 3 * GB) {
    try {
      for (const n of fs.readdirSync(tam)) if (/^hyperframes-/i.test(n)) {
        const goc = path.join(tam, n);
        let con = []; try { con = fs.readdirSync(goc).map(x => path.join(goc, x)); } catch { con = [goc]; }
        for (const p of con) try { if (Date.now() - fs.statSync(p).mtimeMs > 2 * 3600e3) fs.rmSync(p, { recursive: true, force: true }); } catch {}
      }
    } catch {}
    t = choTrong(tam) ?? t;
  }
  const ra = choTrong(path.dirname(outFile));
  if (ra != null && ra < 0.3 * GB) throw Object.assign(new Error(`Ổ đĩa chứa thư mục lưu video ("${path.dirname(outFile)}") chỉ còn ${gb(ra)} GB trống, không đủ để xuất. Xóa bớt file cho trống ít nhất 2 GB, hoặc chọn thư mục lưu ở ổ khác trong ⚙ Cài đặt, rồi xuất lại`), { loai: 'het-cho' });
  if (t >= 2 * GB) return {};
  const rieng = path.join(APP, 'build', 'tam'); let r = null;
  try { fs.mkdirSync(rieng, { recursive: true }); r = choTrong(rieng); } catch {}
  if (r != null && r > t && r >= 1.5 * GB) { say(`Ổ chứa thư mục tạm chỉ còn ${gb(t)} GB: dùng tạm ${rieng}`); return { TEMP: rieng, TMP: rieng, TMPDIR: rieng }; }
  if (t < 1.1 * GB) throw Object.assign(new Error(`Ổ đĩa của máy gần đầy (thư mục tạm "${tam}" chỉ còn ${gb(t)} GB trống) nên không xuất được video. Xóa bớt file trên ổ đó cho trống ít nhất 3 GB (dọn Thùng rác, thư mục Tải về, video đã xuất cũ) rồi xuất lại`), { loai: 'het-cho' });
  return {};
}

/* 🏷 Dự án có giọng đọc AI / AI edit / chữ AI viết: ghi dấu "có nội dung tạo bằng AI" (metadata máy đọc được, lib/nhan-ai.js, Luật Trí tuệ nhân tạo)
   vào file vừa xuất. Chỉ đóng gói lại (-c copy, không nén lại hình / tiếng); dự án không dùng AI thì không đụng file.
   Ghi dấu lỗi thì ghi nhật ký và giữ nguyên video (không làm hỏng lần xuất). Trả về các lý do đã ghi ([] = không ghi) */
export function danNhanAI(model, file, say = log) {
  let N, ds;
  try { N = require('./nhan-ai.js'); ds = N.lyDo(model); } catch (e) { say('⚠ Chưa ghi được dấu nội dung AI:', e.message); return []; }
  if (!ds.length) return [];
  const duoi = path.extname(file).toLowerCase(), tam = path.join(path.dirname(file), `.${path.basename(file)}.nhan-ai${duoi}`);
  try {
    run(FFMPEG, ['-y', '-v', 'error', '-i', file, '-map', '0:v?', '-map', '0:a?', '-c', 'copy', ...N.thamSo(ds, { dang: duoi }),
      ...(/^\.(mp4|mov|m4v|m4a)$/.test(duoi) ? ['-movflags', N.movflags(ds)] : []), tam]);
    if (!fs.existsSync(tam) || fs.statSync(tam).size < 1000) throw new Error('file đóng gói lại trống');
    fs.renameSync(tam, file);
    say('🏷 Đã gắn dấu "có nội dung tạo bằng AI":', ds.map(k => N.LY_DO[k] || k).join(', '));
    return ds;
  } catch (e) { fs.rmSync(tam, { force: true }); say('⚠ Chưa ghi được dấu nội dung AI:', String(e.message || e).slice(0, 300)); return []; }
}

export function renderModel(model, outFile, onLog, them = [], thuMucLam) {   // them: cờ thêm cho HyperFrames (⬇ tùy chọn xuất: --fps, --resolution, --sdr, --crf)
  const say = onLog || log;
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  // tên dự án có ? : * " < > | (VD "Vì sao da khô?", "Sale 11:11") thì Windows không tạo được thư mục dựng: đổi các ký tự đó thành _
  const dir = thuMucLam || path.join(ROOT, 'du-an', `${String(model.name || 'video').replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_')}-${stamp}`);
  const built = DungVideo.build(model, {
    fonts: fontList(),
    sfxAvailable: file => fs.existsSync(path.join(APP, 'sfx', file)),
  });
  for (const sub of ['assets/media', 'assets/fonts', 'assets/sfx']) fs.mkdirSync(path.join(dir, sub), { recursive: true });
  // clip / nhạc của dự án không còn trong media (bị xóa, đổi tên, diệt virus cách ly): báo tên file ngay, trước đây ra "ENOENT: no such file or directory, copyfile …"
  const mat = built.assets.media.filter(f => !fs.existsSync(path.join(MEDIA, f)));
  if (mat.length) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw Object.assign(new Error(`Dự án đang dùng ${mat.length} file không còn trong máy: ${mat.slice(0, 4).map(f => `"${f}"`).join(', ')}${mat.length > 4 ? '…' : ''}. Thêm lại đúng file đó vào dự án (hoặc xóa cảnh / âm thanh dùng file đó) rồi xuất lại`), { loai: 'thieu-file' });
  }
  built.assets.media.forEach(f => fs.copyFileSync(path.join(MEDIA, f), path.join(dir, 'assets/media', f)));
  built.assets.fonts.forEach(f => fs.copyFileSync(path.join(APP, 'fonts', f), path.join(dir, 'assets/fonts', f)));
  built.assets.sfx.forEach(f => fs.copyFileSync(path.join(APP, 'sfx', f), path.join(dir, 'assets/sfx', f)));
  fs.copyFileSync(path.join(HERE, 'gsap.min.js'), path.join(dir, 'assets', 'gsap.min.js'));
  fs.writeFileSync(path.join(dir, 'index.html'), built.html);
  fs.writeFileSync(path.join(dir, 'du-an.json'), JSON.stringify(model, null, 1));
  fs.writeFileSync(path.join(dir, 'hyperframes.json'), JSON.stringify({ paths: { blocks: 'compositions', assets: 'assets' }, media: { autoProxy: true } }, null, 2));
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id: path.basename(dir), name: model.name || 'video', createdAt: new Date().toISOString() }, null, 2));
  say('Dự án:', dir, `(${built.total}s)`);
  const node = process.execPath;
  // Windows: npm -g cài vào tools\node\node_modules; Mac: tools/node/lib/node_modules
  const hfBin = [path.join(TOOLS, 'node', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs'), path.join(TOOLS, 'node', 'lib', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs')].find(fs.existsSync);
  if (!hfBin) throw Object.assign(new Error(`Chưa cài HyperFrames (bộ dựng và xuất video), có thể lúc cài bị đứt mạng. Chạy lại ${CAI_LAI} khi máy có mạng: bộ cài chỉ tải phần còn thiếu, dự án giữ nguyên`), { loai: 'chua-cai' });
  const env = Object.assign({}, process.env, { PATH: [FFDIR, path.dirname(node), process.env.PATH].filter(Boolean).join(path.delimiter), HYPERFRAMES_SKIP_SKILLS: '1' });
  Object.assign(env, choTamXuat(outFile, say));
  say('Đang xuất video (HyperFrames)…');
  // stdout straight through: its "@hf-progress {...}" lines drive the Studio's live render progress.
  try { run(node, [hfBin, 'render', dir, '--quality', 'looks', '-o', outFile, ...them], { env, cwd: dir, stdio: ['ignore', 'inherit', 'pipe'] }); }
  catch (e) { throw loiXuat(e, outFile); }
  if (!fs.existsSync(outFile) || fs.statSync(outFile).size < 1000) throw Object.assign(new Error(`Dựng xong nhưng không thấy file video trong "${path.dirname(outFile)}": có thể phần mềm diệt virus vừa xóa / cách ly file, hoặc thư mục lưu bị chặn ghi. Chọn thư mục lưu khác trong ⚙ Cài đặt (vd Desktop) rồi xuất lại`), { loai: 'xuat' });
  const nhanAi = danNhanAI(model, outFile, say);
  return { dir, file: outFile, seconds: built.total, nhan_ai: nhanAi };
}

/* ⏪ Đảo ngược đoạn in–out của 1 video (phát ngược, cả tiếng) → app/media/<tên>-dao-<in>-<out>.mp4 (đã có thì dùng lại).
   Bộ lọc reverse của ffmpeg giữ cả khúc trong RAM: đảo từng khúc ngắn (video nét thì khúc ngắn hơn) rồi ghép ngược thứ tự. */
function daoNguoc(q) {
  const src = path.join(MEDIA, path.basename(q.file)), pr = probe(src);
  const a = Math.max(0, +q.in || 0), b = Math.min(pr.duration || Infinity, q.out == null ? pr.duration : +q.out), dai = b - a;
  if (!(dai > 0.05)) throw new Error('Đoạn video quá ngắn để đảo ngược');
  const name = `${path.parse(q.file).name.replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_').slice(0, 60)}-dao-${Math.round(a * 1000)}-${Math.round(b * 1000)}.mp4`, dst = path.join(MEDIA, name);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 1000) return { name, duration: probe(dst).duration };
  const khuc = (pr.w || 0) * (pr.h || 0) > 4e6 ? 1 : 2, n = Math.max(1, Math.ceil(dai / khuc - 1e-6)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dao-'));
  try {
    const parts = [];
    for (let i = 0; i < n; i++) {
      const s = a + i * khuc, p = path.join(dir, `k${i}.mp4`);
      progLine({ pct: Math.round(94 * i / n), buoc: `Đảo ngược khúc ${i + 1}/${n}` });
      run(FFMPEG, ['-y', '-v', 'error', '-ss', String(s), '-t', String(Math.min(khuc, b - s)), '-i', src, '-vf', 'reverse', ...(pr.hasAudio ? ['-af', 'areverse', '-c:a', 'aac', '-b:a', '192k'] : ['-an']),
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', p]);
      parts.push(p);
    }
    const list = path.join(dir, 'ds.txt');
    fs.writeFileSync(list, parts.reverse().map(p => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
    progLine({ pct: 97, buoc: 'Ghép các khúc đã đảo' });
    run(FFMPEG, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', dst]);
    return { name, duration: probe(dst).duration };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/* 〰 Tốc độ cong (như CapCut): q = {file, in, out, ten, diem: [[vị trí 0–1 trong đoạn gốc, tốc độ], …]} → app/media/<tên>-cong-<ten>-<in>-<out>.mp4.
   Chia đoạn gốc thành nhiều khúc ngắn, mỗi khúc 1 tốc độ (lấy theo đường cong ở giữa khúc), tiếng giữ giọng (atempo), ghép lại. Đã có thì dùng lại. */
function tocDoCong(q) {
  const src = path.join(MEDIA, path.basename(q.file)), pr = probe(src);
  const a = Math.max(0, +q.in || 0), b = Math.min(pr.duration || Infinity, q.out == null ? pr.duration : +q.out), dai = b - a;
  if (!(dai > 0.2)) throw new Error('Đoạn video quá ngắn');
  const diem = (q.diem || []).map(([p, s]) => [Math.max(0, Math.min(1, +p)), Math.max(0.1, Math.min(10, +s))]).sort((x, y) => x[0] - y[0]);
  if (diem.length < 2) throw new Error('Thiếu đường cong tốc độ');
  const tocDo = p => { if (p <= diem[0][0]) return diem[0][1]; for (let i = 1; i < diem.length; i++) if (p <= diem[i][0]) { const [p0, s0] = diem[i - 1], [p1, s1] = diem[i]; return s0 + (s1 - s0) * (p - p0) / ((p1 - p0) || 1); } return diem[diem.length - 1][1]; };
  const ten = String(q.ten || 'cong').replace(/[^\w-]+/g, '').slice(0, 20) || 'cong';
  const name = `${path.parse(q.file).name.replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_').slice(0, 50)}-cong-${ten}-${Math.round(a * 1000)}-${Math.round(b * 1000)}.mp4`, dst = path.join(MEDIA, name);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 1000) return { name, duration: probe(dst).duration };
  // tiếng: atempo mỗi lần chỉ trong 0,5–2 nên nối nhiều lần cho tốc độ ngoài khoảng đó
  const atempo = s => { const ds = []; while (s < 0.5) { ds.push('atempo=0.5'); s /= 0.5; } while (s > 2) { ds.push('atempo=2'); s /= 2; } ds.push(`atempo=${s.toFixed(4)}`); return ds.join(','); };
  const n = Math.max(4, Math.min(40, Math.ceil(dai / 0.25))), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cong-'));
  try {
    const parts = [];
    for (let i = 0; i < n; i++) {
      const s0 = a + dai * i / n, len = dai / n, s = tocDo((i + 0.5) / n), p = path.join(dir, `k${i}.mp4`);
      progLine({ pct: Math.round(94 * i / n), buoc: `Đổi tốc độ khúc ${i + 1}/${n} (x${s.toFixed(2)})` });
      run(FFMPEG, ['-y', '-v', 'error', '-ss', s0.toFixed(4), '-t', len.toFixed(4), '-i', src, '-vf', `setpts=PTS/${s.toFixed(4)},fps=30`, ...(pr.hasAudio ? ['-af', atempo(s), '-c:a', 'aac', '-b:a', '192k', '-ar', '48000'] : ['-an']),
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', p]);
      parts.push(p);
    }
    const list = path.join(dir, 'ds.txt');
    fs.writeFileSync(list, parts.map(p => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
    progLine({ pct: 97, buoc: 'Ghép các khúc' });
    run(FFMPEG, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', dst]);
    return { name, duration: probe(dst).duration };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/* 👤 Tách nền người bằng AI (HyperFrames remove-background, mô hình u2net_human_seg; lần đầu HyperFrames tự tải mô hình về máy):
   đoạn in–out của video → app/media/<tên>-tach-nen-<in>-<out>.webm (VP9 nền trong suốt, không tiếng). Đã có thì dùng lại. */
function tachNen(q) {
  const src = path.join(MEDIA, path.basename(q.file)), pr = probe(src);
  const a = Math.max(0, +q.in || 0), b = Math.min(pr.duration || Infinity, q.out == null ? pr.duration : +q.out), dai = b - a;
  if (!(dai > 0.1)) throw new Error('Đoạn video quá ngắn');
  const name = `${path.parse(q.file).name.replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_').slice(0, 50)}-tach-nen-${Math.round(a * 1000)}-${Math.round(b * 1000)}.webm`, dst = path.join(MEDIA, name);
  if (fs.existsSync(dst) && fs.statSync(dst).size > 1000) return { name, duration: probe(dst).duration };
  const hfBin = [path.join(TOOLS, 'node', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs'), path.join(TOOLS, 'node', 'lib', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs')].find(fs.existsSync);
  if (!hfBin) throw new Error('Chưa cài HyperFrames');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tach-nen-')), doan = path.join(dir, 'doan.mp4');
  try {
    progLine({ pct: 3, buoc: 'Cắt đoạn cần tách nền' });
    run(FFMPEG, ['-y', '-v', 'error', '-ss', String(a), '-t', String(dai), '-i', src, '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', doan]);
    progLine({ pct: 8, buoc: 'AI đang tách người khỏi nền (lần đầu máy tải mô hình AI, chờ vài phút)' });
    const env = Object.assign({}, process.env, { PATH: [FFDIR, path.dirname(process.execPath), process.env.PATH].filter(Boolean).join(path.delimiter), HYPERFRAMES_SKIP_SKILLS: '1' });
    run(process.execPath, [hfBin, 'remove-background', doan, '-o', dst, '--quality', 'balanced'], { env, cwd: dir, stdio: ['ignore', 'inherit', 'pipe'] });
    if (!fs.existsSync(dst) || fs.statSync(dst).size < 1000) throw new Error('Không tách được nền');
    return { name, duration: probe(dst).duration };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/* 🎬 Trích xuất âm thanh: video (gửi lên / có sẵn trong media) hoặc link → app/media/am-<tên>.m4a.
   dir: thư mục tạm của lần này (video gửi lên, video tải từ link), xóa khi xong. */
async function trichAm(nguon, dir) {
  const hf = p => console.log('@hf-progress ' + JSON.stringify({ code: 'trich-am', pct: Math.round(p) }));
  let src = nguon, ten = path.parse(nguon).name, info = null;
  try {
    if (/^https?:\/\//i.test(nguon)) {
      hf(3); log('🔗 Đang mở link…');
      const r = await TaiLink.taiVideo(nguon, path.join(dir, 'tai'), { tools: TOOLS, ffdir: FFDIR, chi_am: true, onPct: p => hf(5 + p * 0.75) });
      src = r.file; info = r.info; ten = info.title || info.id || 'link';
      log('✓ Đã tải: ' + ten.slice(0, 60));
    }
    const pr = probe(src);
    if (!pr.hasAudio) throw new Error('Video này không có âm thanh');
    hf(85); log('🎬 Đang tách âm thanh…');
    const base = 'am-' + (String(ten).replace(/#\S+/g, ' ').replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50).trim() || Date.now());
    let name = base + '.m4a';
    for (let i = 2; fs.existsSync(path.join(MEDIA, name)); i++) name = `${base} (${i}).m4a`;
    run(FFMPEG, ['-y', '-v', 'error', '-i', src, '-vn', '-map', '0:a:0', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', path.join(MEDIA, name)]);
    hf(100); log('✓ Xong: ' + name);
    return { ok: true, name, ten: info ? info.title : '', tac_gia: info ? info.uploader : '', duration: pr.duration, link: info ? info.url : '' };
  } finally { if (dir && fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true }); }
}

/* 🔗 Học phong cách từ link video / kênh (hoặc video trong máy): tải về, lấy khung hình (mở đầu + ngay sau mỗi lần cắt cảnh), đo nhịp cắt,
   nghe lời nói, đọc tiêu đề / caption / hashtag / nhạc, rồi Claude viết thành 1 bài phong cách trong 📒 Sổ tay AI của shop.
   Video tải về và video gửi lên bị xóa ngay sau khi học. q: {links:[], files:[đường dẫn], shop, nganh, catalog} */
async function hocLink(q) {
  if (q.ai && !['chatgpt', 'claude'].includes(q.ai)) throw new Error('Chọn ChatGPT / Codex hoặc Claude để học sổ tay');
  const tenAi = q.ai === 'chatgpt' ? 'ChatGPT / Codex' : 'Claude';
  const hf = p => console.log('@hf-progress ' + JSON.stringify({ code: 'hoc-link', pct: Math.round(p) }));
  const dir = fs.mkdtempSync(path.join(APP, 'build', 'hoc-link-'));
  try {
    const ds = (q.files || []).map(f => ({ file: f, info: TaiLink.gonInfo({ title: path.parse(f).name }, '') }));
    for (const l of (q.links || []).slice(0, 5)) {
      if (ds.length >= 3) break;
      if (TaiLink.laLinkKenh(l)) { hf(3); log('📺 Đang đọc danh sách video của kênh…'); (await TaiLink.dsVideo(l, 3 - ds.length, { tools: TOOLS, ffdir: FFDIR })).forEach(v => ds.push({ url: v.url })); }
      else ds.push({ url: l });
    }
    if (!ds.length) throw new Error('Chưa có link hoặc video nào để học');
    const n = Math.min(ds.length, 3), mau = [];
    for (let i = 0; i < n; i++) {
      const v = ds[i], b0 = 5 + i * 60 / n, b1 = 5 + (i + 1) * 60 / n;
      try {
        if (v.url) {
          log(`⬇ Tải video ${i + 1}/${n}…`);
          const r = await TaiLink.taiVideo(v.url, path.join(dir, 'v' + i), { tools: TOOLS, ffdir: FFDIR, onPct: p => hf(b0 + (b1 - b0) * 0.5 * p / 100) });
          v.file = r.file; v.info = r.info;
        }
        log(`🎞 Xem video ${i + 1}/${n}: ${(v.info.title || '').slice(0, 50)}`);
        const m = Object.assign({ stt: mau.length + 1, info: v.info }, xemMau(v.file, path.join(dir, 'k' + i), mau.length + 1));
        hf(b0 + (b1 - b0) * 0.7);
        // lời nói (video ≤ 3 phút): cách mở đầu, giọng kể, câu chốt
        if (m.co_tieng && m.dai <= 180) { log(`🎙 Nghe lời nói video ${i + 1}/${n}…`); try { m.loi_noi = (await transcribe(v.file, () => {}, { khongNho: true })).map(x => x.text).join(' ').slice(0, 2500); } catch {} }
        mau.push(m); hf(b1);
      } catch (e) { log(`⚠ Bỏ qua video ${i + 1}: ${e.message}`); if (n === 1) throw e; }
    }
    if (!mau.length) throw new Error('Không xem được video nào từ link này');
    hf(68); log(`✻ ${tenAi} đang học phong cách từ ${mau.length} video (xem ${mau.reduce((s, m) => s + m.khung.length, 0)} khung hình)…`);
    const hoc = q.ai === 'chatgpt' ? {hoi: (await napChatGPT()).hoiChatGPT, tenAi} : {};
    const r = await AiEdit.hocPhongCach(mau, q, { dir, log, ...hoc });
    hf(100); log('✓ Đã học xong: ' + r.tieu_de);
    return r;
  } finally {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
    const nhap = path.join(APP, 'build', 'hoc-link-nhap');   // video khách gửi lên để học: xóa luôn
    for (const f of q.files || []) if (path.resolve(f).startsWith(nhap + path.sep)) try { fs.rmSync(path.dirname(f), { recursive: true, force: true }); } catch {}
  }
}
// khung hình mẫu + nhịp cắt cảnh của 1 video
function xemMau(file, kdir, stt) {
  fs.mkdirSync(kdir, { recursive: true });
  const pr = probe(file), dai = pr.duration || 0;
  const r = spawnSync(FFMPEG, ['-hide_banner', '-i', file, '-an', '-vf', "select='gt(scene,0.3)',showinfo", '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const cat = [...String(r.stderr || '').matchAll(/pts_time:([\d.]+)/g)].map(m => +m[1]).filter(t => t > 0.2);
  // 3 khung mở đầu (hook) + ngay sau tối đa 4 lần cắt + rải đều phần sau; tối đa 8 khung
  const moc = [0.4, 1.2, 2.5, ...cat.slice(0, 4).map(t => t + 0.35), ...[0.45, 0.7, 0.92].map(p => dai * p)]
    .filter(t => t < dai - 0.05).sort((a, b) => a - b).filter((t, i, a) => !i || t - a[i - 1] > 0.6).slice(0, 8);
  const khung = [];
  moc.forEach((t, k) => {
    const o = path.join(kdir, `video${stt}-${String(k + 1).padStart(2, '0')}-${t.toFixed(1)}s.jpg`);
    spawnSync(FFMPEG, ['-y', '-loglevel', 'error', '-ss', t.toFixed(2), '-i', file, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '3', o]);
    if (fs.existsSync(o)) khung.push({ t: +t.toFixed(1), file: o });
  });
  if (!khung.length) throw new Error('Không lấy được khung hình (file không phải video?)');
  return { dai: +dai.toFixed(1), co_tieng: pr.hasAudio, so_lan_cat: cat.length, canh_tb: +(dai / (cat.length + 1)).toFixed(1), khung };
}

// ---- dòng lệnh ----
const [cmd, a1, a2] = process.argv.slice(2);
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (cmd === 'transcribe') {
      // transcribe <file> <out.json> [ngôn ngữ nói trong clip: zh, en… / auto; mặc định vi]
      const words = await transcribe(a1, progLine, { ngonNgu: process.argv[5] || 'vi' });
      fs.writeFileSync(a2, JSON.stringify(words));
      log('Xong:', words.length, 'từ');
    } else if (cmd === 'viet') {
      // viet <phiếu.json> <ra.json>  (che_do: 'ai' | 'mau' | bỏ trống = AI nếu có key)
      const c = await vietNoiDung(loadJson(a1));
      fs.writeFileSync(a2, JSON.stringify(c));
      log('Nội dung (' + c.nguon + '):', c.hook);
    } else if (cmd === 'giong') {
      console.log(JSON.stringify(voices()));
    } else if (cmd === 'hoc-giong') {
      // hoc-giong <in.json {file, ten, dong_y:true}> <ra.json>
      const r = hocGiong(loadJson(a1));
      fs.writeFileSync(a2, JSON.stringify(r));
      log('Đã học giọng:', r.ten);
    } else if (cmd === 'oauth-url') {
      console.log(KetNoi.authUrl(a1));
    } else if (cmd === 'oauth-xong') {
      // oauth-xong <nen_tang> <code> <state>
      await KetNoi.finishAuth(a1, a2, process.argv[5]);
      log('Đã kết nối', a1);
    } else if (cmd === 'tu-edit') {
      // tu-edit <vao.json {file, tong, info, music}> <ra.json> [--render]
      const r = await tuEdit(loadJson(a1), progLine);
      fs.writeFileSync(a2, JSON.stringify(r));
      log(r.stats.summary);
      if (process.argv.includes('--render')) {
        const out = path.join(APP, 'xuat', `${r.model.name}-${Date.now()}.mp4`);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        log('VIDEO:', renderModel(r.model, out).file);
      }
    } else if (cmd === 'cat-thua') {
      // cat-thua <vao.json {file}> <ra.json>  -> {keep:[[a,b]...] (giây gốc), words (lời đã bỏ à/ờ), stats}
      const q = loadJson(a1), src = path.join(MEDIA, path.basename(q.file)), dur = probe(src).duration;
      const words = await transcribe(src, progLine, { verbatim: true });
      progLine({ pct: 97, buoc: 'Tìm khoảng lặng, à/ờ/ừ, câu nói lại' });
      const pl = TuEdit.plan(words, silences(src), dur);
      const inKeep = w => pl.keep.some(([a, b]) => (w.t0 + w.t1) / 2 >= a && (w.t0 + w.t1) / 2 <= b);
      const loc = words.filter(inKeep).filter(w => !/^(ờ+m*|ơ+m*|ừ+m*|ư+m*|à+|ậm+|ầm+|ập|hừm+|hmm+|uhm+|um+)[,.…]?$/i.test(w.text.trim()));
      fs.writeFileSync(a2, JSON.stringify({ keep: pl.keep, words: loc, stats: pl.stats, before: pl.before, total: pl.total }));
    } else if (cmd === 'cat-thua-du-an') {
      // cat-thua-du-an <vao.json {canh:[{file, in, out}]}> <ra.json>  -> {keep:[[a,b]...] (giây trên bản ghép), moc:[giây bắt đầu từng cảnh trên bản ghép], stats, before, total}
      // 🤖 AI sửa lại "bỏ à ờ, nói lặp" trên video đang dựng: ghép tiếng các cảnh (đúng đoạn đang dùng) thành 1 file rồi nghe 1 lần, không nạp Whisper lại cho từng clip
      const q = loadJson(a1), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-thua-'));
      try {
        const parts = [], moc = []; let t = 0;
        (q.canh || []).forEach((c, i) => {
          progLine({ pct: Math.round(3 * i / q.canh.length), buoc: `Lấy tiếng cảnh ${i + 1}/${q.canh.length}` });
          const p = path.join(dir, `p${i}.wav`);
          run(FFMPEG, ['-y', '-v', 'error', '-ss', String(+c.in || 0), '-t', String(Math.max(0.05, c.out - (c.in || 0))), '-i', path.join(MEDIA, path.basename(c.file)), '-vn', '-ac', '1', '-ar', '16000', p]);
          parts.push(p); moc.push(+t.toFixed(3)); t += probe(p).duration;
        });
        const list = path.join(dir, 'ds.txt'), all = path.join(dir, 'ghep.wav');
        fs.writeFileSync(list, parts.map(p => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
        run(FFMPEG, ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', all]);
        const dur = probe(all).duration, words = await transcribe(all, progLine, { verbatim: true, khongNho: true });
        progLine({ pct: 97, buoc: 'Tìm khoảng lặng, à/ờ/ừ, câu nói lại' });
        const pl = TuEdit.plan(words, silences(all), dur);
        fs.writeFileSync(a2, JSON.stringify({ keep: pl.keep, moc, stats: pl.stats, before: pl.before, total: pl.total }));
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    } else if (cmd === 'dao-nguoc') {
      // dao-nguoc <vao.json {file, in, out}> <ra.json>  -> {name: file video đã đảo ngược (đúng đoạn in–out) trong app/media, duration}
      fs.writeFileSync(a2, JSON.stringify(daoNguoc(loadJson(a1))));
    } else if (cmd === 'tach-nen') {
      // tach-nen <vao.json {file, in, out}> <ra.json>  -> {name: file .webm nền trong suốt trong app/media, duration}
      fs.writeFileSync(a2, JSON.stringify(tachNen(loadJson(a1))));
    } else if (cmd === 'toc-do-cong') {
      // toc-do-cong <vao.json {file, in, out, ten, diem}> <ra.json>  -> {name: file video đã đổi tốc độ theo đường cong, duration}
      fs.writeFileSync(a2, JSON.stringify(tocDoCong(loadJson(a1))));
    } else if (cmd === 'live') {
      // live <vao.json {file, so_luong, do_dai, loai[], cach, tu, den, cat_thua, phu_de, nhac, tong, info}> <ra.json>  -> {ten, tong, highlights: [{…, file, model}]}
      fs.writeFileSync(a2, JSON.stringify(await liveHighlight(loadJson(a1), progLine)));
    } else if (cmd === 'tieu-de') {
      // tieu-de <vao.json {files, info, loi_noi, chu_san, tong, muc_tieu, cu}> <ra.json>  -> {goi_y_dang: 10 × {goc, tieu_de, noi_dung, hashtags[5]}}
      fs.writeFileSync(a2, JSON.stringify(await AiEdit.soanTieuDe(loadJson(a1), { ffmpeg: FFMPEG, mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log })));
    } else if (cmd === 'hoc-link') {
      // hoc-link <vao.json {links, files, shop, nganh, catalog}> <ra.json>  -> bài phong cách mới trong app/so-tay
      fs.writeFileSync(a2, JSON.stringify(await hocLink(loadJson(a1))));
    } else if (cmd === 'trich-am') {
      // trich-am <file video | link> <ra.json> <thư mục tạm>  -> {name: file nhạc trong app/media, ten, tac_gia, duration}
      fs.writeFileSync(a2, JSON.stringify(await trichAm(a1, process.argv[5])));
    } else if (cmd === 'hoc-so-tay') {
      // hoc-so-tay <thư mục tài liệu> <ra.json> [tên] [shop] [ngành]  -> Claude đọc tài liệu, viết 1 bài sổ tay edit
      const ai = process.argv[8] || 'claude';
      if (!['chatgpt', 'claude'].includes(ai)) throw new Error('Chọn ChatGPT / Codex hoặc Claude để học sổ tay');
      const hoc = ai === 'chatgpt' ? {hoi: (await napChatGPT()).hoiChatGPT, tenAi: 'ChatGPT / Codex'} : {};
      const r = await AiEdit.hocTaiLieu(a1, process.argv[5] || path.basename(a1), { log, shop: process.argv[6] || '', nganh: process.argv[7] || '', ...hoc });
      fs.writeFileSync(a2, JSON.stringify(r));
    } else if (cmd === 'ai-edit') {
      // ai-edit <vao.json> <ra.json>  -> kế hoạch edit của Claude (+ clip đã che nếu khách yêu cầu che)
      // giong: danh sách giọng đọc AI đang dùng được trên máy này ({giong: [{id, ten, gioi, vung, phong_cach, engine}], kieu_doc, mac_dinh}),
      // để Claude chọn giọng nam / nữ hợp ngành hàng khi clip không có lời thoại (chủ shop 17/11/2026)
      let dsGiong = null; try { dsGiong = voices(); } catch {}
      // nghe: khách để lời thoại tự động thì lõi tự nghe mọi clip (kết quả đã nhớ thì trả ngay) để chốt giữ tiếng gốc hay giọng AI
      const plan = await AiEdit.chay(loadJson(a1), { ffmpeg: FFMPEG, python: PYTHON, cheScript: path.join(HERE, 'che.py'), mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log, giong: dsGiong, nghe: transcribe });
      fs.writeFileSync(a2, JSON.stringify(plan));
    } else if (cmd === 'edit-2027') {
      // edit-2027 <vao.json> <ra.json>  -> ⚡ EDIT 2027: cùng đầu vào + kế hoạch như ai-edit, bộ não là AI chạy trên máy (ai-may.mjs), không tốn token
      // vao.json có thể thêm doi_thu: false để bỏ bước soi video cùng loại trên YouTube
      let dsGiong = null; try { dsGiong = voices(); } catch {}
      const q = loadJson(a1);
      const plan = await (await napEdit2027()).chay(q, { ffmpeg: FFMPEG, python: PYTHON, cheScript: path.join(HERE, 'che.py'), mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log, giong: dsGiong, nghe: transcribe, doiThu: q.doi_thu !== false });
      fs.writeFileSync(a2, JSON.stringify(plan));
    } else if (cmd === 'edit-chatgpt') {
      // edit-chatgpt <vao.json> <ra.json>  -> ✦ AI ChatGPT edit: cùng đầu vào + kế hoạch như ai-edit, bộ não là ChatGPT qua API key OpenAI của khách
      // (ai-chatgpt.mjs; bước che / làm mờ cũng hỏi ChatGPT). Kế hoạch có thêm _ai {mo_hinh, token_vao, token_ra, lan_tim, usd}
      let dsGiong = null; try { dsGiong = voices(); } catch {}
      const G = await napChatGPT();
      const plan = await AiEdit.chay(loadJson(a1), { ffmpeg: FFMPEG, python: PYTHON, cheScript: path.join(HERE, 'che.py'), mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log,
        giong: dsGiong, nghe: transcribe, hoi: G.hoiChatGPT, hoiChe: G.hoiChatGPT, tenAi: 'ChatGPT' });
      fs.writeFileSync(a2, JSON.stringify(plan));
    } else if (cmd === 'ai-kiem') {
      // ai-kiem  -> 🎬 skill Dinh Hung Luu: máy đã đủ bộ máy dựng chưa {ok, phien_ban, ffmpeg, whisper, giong_ai, hyperframes, app, lenh}
      // lenh: các lệnh skill bản này có (skill thấy thiếu lệnh nào thì bảo khách ⬆ Nâng cấp Dinh Hung Luu)
      // dung_thu: 🧪 máy đang dùng key thử {con, tong, het, theo_ngay} (như bảng trạng thái, không gọi mạng), không thì null: task báo khách số lần xuất thử ngay từ lời chào.
      let soGiong = 0; try { soGiong = ((voices() || {}).giong || []).length; } catch {}
      const r = { phien_ban: (() => { try { return fs.readFileSync(path.join(APP, 'phien-ban.txt'), 'utf8').trim(); } catch { return ''; } })(), app: APP,
        ffmpeg: !!FFDIR, whisper: fs.existsSync(WHISPER_DIR) && fs.readdirSync(WHISPER_DIR).some(f => /^ggml-.*\.bin$/.test(f)), giong_ai: soGiong,
        hyperframes: [path.join(TOOLS, 'node', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs'), path.join(TOOLS, 'node', 'lib', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs')].some(f => fs.existsSync(f)),
        lenh: ['ai-kiem', 'ai-nhap', 'ai-doi-thu', 'ai-chuan-bi', 'ai-chot', 'ai-sua-chu', 'ai-dung', 'ai-soat'] };
      r.ok = r.ffmpeg && r.hyperframes;
      console.log(JSON.stringify(r));
    } else if (cmd === 'ai-nhap') {
      // ai-nhap <ra.json> <file video / ảnh…>  -> 🎬 skill Dinh Hung Luu: chép video khách đưa vào app\media, {ok, files:[tên trong Studio]}
      const S = await napSkill();
      fs.mkdirSync(path.dirname(path.resolve(a1)), { recursive: true });
      fs.writeFileSync(a1, JSON.stringify({ ok: true, files: S.nhap(process.argv.slice(4), { log }) }));
    } else if (cmd === 'ai-chuan-bi') {
      // ai-chuan-bi <vao.json> <thư mục ra>  -> nghe clip, chụp khung, soạn he-thong.txt + yeu-cau.txt + mau.json + khung\ + vao.json cho Claude trong khung chat
      const S = await napSkill();
      let dsGiong = null; try { dsGiong = voices(); } catch {}
      const r = await S.chuanBi(loadJson(a1), path.resolve(a2), { ffmpeg: FFMPEG, python: PYTHON, cheScript: path.join(HERE, 'che.py'), mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log, giong: dsGiong, nghe: transcribe, probe });
      console.log(JSON.stringify(r));
    } else if (cmd === 'ai-chot') {
      // ai-chot <vao.json của ai-chuan-bi> <kế hoạch Claude viết .json> <ra.json>  -> kế hoạch chuẩn như /api/job/ai-edit trả về (sai mẫu thì báo từng chỗ)
      const S = await napSkill();
      let dsGiong = null; try { dsGiong = voices(); } catch {}
      const plan = await S.chot(loadJson(a1), loadJson(a2), { ffmpeg: FFMPEG, python: PYTHON, cheScript: path.join(HERE, 'che.py'), mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log, giong: dsGiong, nghe: transcribe });
      fs.writeFileSync(process.argv[5], JSON.stringify(plan));
      log('Kế hoạch chuẩn:', process.argv[5]);
    } else if (cmd === 'ai-doi-thu') {
      // ai-doi-thu <vao.json {tu_khoa, link, file, tim}> <ra.json>  -> 🎬 skill Dinh Hung Luu: soi video đối thủ thật (doi-thu.mjs: YouTube Shorts, link khách dán,
      // file khách lưu về), ra.json = {tu_khoa, nen_tim, co_view, top[], mau[], bo_qua[]} | null
      const S = await napSkill();
      const r = await S.doiThu(loadJson(a1), { ffmpeg: FFMPEG, python: PYTHON, mediaDir: MEDIA, buildDir: path.join(APP, 'build'), nghe: transcribe, log });
      fs.writeFileSync(a2, JSON.stringify(r));
      console.log(JSON.stringify(r ? { ok: true, so_video: r.top.length, xem_ky: r.mau.length, bo_qua: r.bo_qua.length } : { ok: false, ly_do: 'Không có nguồn nào để soi' }));
    } else if (cmd === 'ai-sua-chu') {
      // ai-sua-chu <vao.json> <sua-chu.json [{sai, dung}]>  -> 🎬 skill Dinh Hung Luu: sửa chữ máy nghe sai trong lời đã nghe (giữ mốc thời gian),
      // ghi vào vao.json mục transcripts để ai-dung dựng phụ đề bằng lời đã sửa
      const S = await napSkill();
      const q = loadJson(a1), r = await S.suaChu(q, loadJson(a2), { mediaDir: MEDIA, nghe: transcribe, log });
      fs.writeFileSync(a1, JSON.stringify(q));
      console.log(JSON.stringify(r));
    } else if (cmd === 'ai-soat') {
      // ai-soat <video.mp4> <thư mục ra>  -> 🎬 skill Dinh Hung Luu: 6 khung hình (đầu, giữa, cuối) + ảnh ghép soat.jpg để Claude soát trước khi giao
      const S = await napSkill();
      console.log(JSON.stringify(S.soat(path.resolve(a1), path.resolve(a2), { ffmpeg: FFMPEG, probe })));
    } else if (cmd === 'chatgpt-trang-thai') {
      // chatgpt-trang-thai  -> {co_key, mo_hinh, mac_dinh, ds:[{id, ten, mo_ta, vao, ra}]} (không gọi ra mạng)
      console.log(JSON.stringify((await napChatGPT()).trangThai()));
    } else if (cmd === 'chatgpt-kiem') {
      // chatgpt-kiem  -> {ok, mo_hinh, co[]} | {ok: false, loai, error}: key đang lưu dùng được không (hỏi thử 1 câu rất ngắn)
      console.log(JSON.stringify(await (await napChatGPT()).kiemKey()));
    } else if (cmd === 'ai-may-trang-thai') {
      // ai-may-trang-thai  -> {ho_tro, san_sang, thieu[], can_tai_mb, thiet_bi: {card[], cpu, luong, ram_gb, ram_trong_gb, chon}}
      const AiMay = await napAiMay();
      console.log(JSON.stringify(Object.assign(AiMay.trangThai(), { thiet_bi: AiMay.thietBi() })));
    } else if (cmd === 'ai-may-cai') {
      // ai-may-cai <ra.json>  -> ⬇ tải bộ AI trên máy cho EDIT 2027 (phần còn thiếu, ~2,9 GB lần đầu), tiến độ @@TIEN_DO
      fs.writeFileSync(a1, JSON.stringify(await (await napAiMay()).cai(progLine)));
      log('Đã có bộ AI trên máy');
    } else if (cmd === 'sua') {
      // sua <vao.json {yeu_cau, files, du_an, catalog}> <ra.json>  -> thao tác sửa video đang có (+ clip đã che)
      const r = await AiEdit.suaTheoYeuCau(loadJson(a1), { ffmpeg: FFMPEG, python: PYTHON, cheScript: path.join(HERE, 'che.py'), mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log });
      fs.writeFileSync(a2, JSON.stringify(r));
    } else if (cmd === 'sua-2027') {
      // sua-2027 <vao.json> <ra.json>  -> 🤖 AI sửa lại cho dự án ⚡ EDIT 2027: cùng đầu vào + kết quả như sua, bộ não trên máy (luật + AI trên máy), không tốn token
      const r = await (await napEdit2027()).sua(loadJson(a1), { ffmpeg: FFMPEG, python: PYTHON, cheScript: path.join(HERE, 'che.py'), mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log });
      fs.writeFileSync(a2, JSON.stringify(r));
    } else if (cmd === 'sua-chatgpt') {
      // sua-chatgpt <vao.json> <ra.json>  -> 🤖 AI sửa lại cho dự án làm bằng ✦ AI ChatGPT edit: cùng đầu vào + kết quả như sua, hỏi ChatGPT (API key của khách)
      const G = await napChatGPT();
      const r = await AiEdit.suaTheoYeuCau(loadJson(a1), { ffmpeg: FFMPEG, python: PYTHON, cheScript: path.join(HERE, 'che.py'), mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log,
        hoi: G.hoiChatGPT, hoiChe: G.hoiChatGPT, tenAi: 'ChatGPT' });
      fs.writeFileSync(a2, JSON.stringify(r));
    } else if (cmd === 'che') {
      // che <vao.json {files:[{name,kind,in,out,duration}], yeu_cau, muc?}> <ra.json>  -> {thay:{gốc: đã che}, bao_cao, khong_thay}
      const r = await Che.lam(loadJson(a1), { ffmpeg: FFMPEG, python: PYTHON, script: path.join(HERE, 'che.py'), mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log, hoi: AiEdit.hoiClaude });
      fs.writeFileSync(a2, JSON.stringify(r));
    } else if (cmd === 'khuon-mat') {
      // khuon-mat <vao.json {files:[tên file trong media]}> <ra.json>  -> {tên file: {w,h,samples}}
      fs.writeFileSync(a2, JSON.stringify(khuonMatNhieu(loadJson(a1).files || [])));
    } else if (cmd === 'claude-status') {
      console.log(JSON.stringify(KetNoi.claudeStatus()));
    } else if (cmd === 'claude-thu') {
      // thử gói Claude của khách bằng 1 câu ngắn: {ok} hoặc {ok:false, loai, loi} (loai 'dieu-khoan' = chưa đồng ý điều khoản mới)
      console.log(JSON.stringify(KetNoi.claudeThu()));
    } else if (cmd === 'trang-thai') {
      console.log(JSON.stringify(KetNoi.status()));
    } else if (cmd === 'dang') {
      // dang <job.json> <ra.json> — job phải có "xac_nhan": true (người dùng đã đồng ý đăng)
      const r = await KetNoi.dang(loadJson(a1));
      fs.writeFileSync(a2, JSON.stringify(r));
      log('Kết quả đăng:', JSON.stringify(r));
    } else if (cmd === 'auto') {
      const phieu = loadJson(a1);
      const model = await autoModel(phieu);
      const mp = a1.replace(/\.json$/i, '') + '.du-an.json';
      fs.writeFileSync(mp, JSON.stringify(model, null, 1));
      log('Dự án tự động:', mp);
      if (process.argv.includes('--render')) {
        const out = path.join(APP, 'xuat', `${model.name}-${Date.now()}.mp4`);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        const r = renderModel(model, out);
        log('VIDEO:', r.file);
      }
    } else if (cmd === 'cai-piper') {
      // cai-piper <ra.json>  -> ⬇ cài giọng nhẹ (Piper) còn thiếu ngay trong app, tiến độ @@TIEN_DO
      fs.writeFileSync(a1, JSON.stringify(await caiPiper(progLine)));
      log('Đã cài giọng nhẹ (Piper)');
    } else if (cmd === 'doc') {
      // doc <vao.json {text, voice, style}> <ra.json>  -> wav trong app/media
      const q = loadJson(a1);
      const r = speak(q.text, q.voice, q.style, path.join(MEDIA, `giong-${Date.now()}.wav`));
      fs.writeFileSync(a2, JSON.stringify(r));
      log('Giọng đọc:', r.file, r.duration.toFixed(1) + 's');
    } else if (cmd === 'shotcraft-setup') {
      const r=(await import('./shotcraft-setup.mjs')).setup();fs.writeFileSync(a2,JSON.stringify(r));
    } else if (cmd === 'shotcraft-base') {
      const q=loadJson(a1), model=JSON.parse(JSON.stringify(q.model));model.audio=[];
      const file=path.join(MEDIA,'shotcraft-base-'+Date.now()+'.mp4');
      renderModel(model,file,line=>console.log(line));
      fs.writeFileSync(a2,JSON.stringify({file:path.basename(file),duration:probe(file).duration}));
    } else if (cmd === 'voice-script') {
      const q = loadJson(a1), W = await import('./voice-script.mjs');
      let may = null;
      try {
        let hoi;
        if (q.ai === 'local') {
          const A = await import('./ai-may.mjs'); may = await A.bat({say: log});
          hoi = async o => (await A.hoi(may, {he: o.sys, nguoi: o.user, schema: o.sch, toiDa: 4000})).o;
        } else hoi = q.ai === 'chatgpt' ? (await napChatGPT()).hoiChatGPT : AiEdit.hoiClaude;
        fs.writeFileSync(a2, JSON.stringify(await W.writeVoiceScript(q, {hoi, buildDir: path.join(APP, 'build')})));
      } finally { if (may) may.tat(); }
    } else if (cmd === 'giong-doc') {
      // giong-doc <vao.json {text, voice, style, toc_do, cao_do, am_giong, doc_so, nhac, am_nhac, dang}> <ra.json>  -> 🎙 Giọng đọc AI ở trang chủ (miễn phí): mp3 / wav trong app/media + phụ đề SRT
      const G = await napGiongDoc();
      const r = await G.taoGiongDoc(loadJson(a1), { speak, ffmpeg: FFMPEG, probe, mediaDir: MEDIA, nhacDir: path.join(APP, 'nhac', 'kho'), piperDir: PIPER_DIR, log, prog: progLine });
      fs.writeFileSync(a2, JSON.stringify(r));
      log('Giọng đọc AI:', r.file, r.duration + 's');
    } else if (cmd === 'cai-giong-ngoai') {
      // cai-giong-ngoai <vao.json {id}> <ra.json>  -> ⬇ tải 1 giọng nước ngoài (Piper, dùng thương mại được) cho 🎙 Giọng đọc AI
      const G = await napGiongDoc();
      fs.writeFileSync(a2, JSON.stringify(await G.caiGiongNgoai(loadJson(a1).id, { taiVe, piperDir: PIPER_DIR, say: progLine })));
    } else if (cmd === 'kich-ban' || cmd === 'dich') {
      // kich-ban <vao.json {ai, ngon_ngu, nganh, san_pham, gia…}> <ra.json>  -> 📝 Kịch bản AI (miễn phí): 3 hook, kịch bản từng cảnh, 2 tiêu đề, mô tả, hashtag
      // dich <vao.json {text, ngon_ngu, ai}> <ra.json>  -> 🌐 dịch lời đọc sang ngôn ngữ khác (🎙 Giọng đọc AI)
      const K = await napKichBan(), q = loadJson(a1);
      const hoi = q.ai === 'chatgpt' ? (await napChatGPT()).hoiChatGPT : q.ai === 'claude' ? AiEdit.hoiClaude : null;
      const ham = { hoi, NoiDung, phongCach: styleData(), buildDir: path.join(APP, 'build'), log, prog: progLine };
      fs.writeFileSync(a2, JSON.stringify(cmd === 'dich' ? await K.dichVanBan(q, ham) : await K.vietKichBan(q, ham)));
    } else if (cmd === 'dich-cau') {
      // dich-cau <vao.json {cau: [{i, text, giay}], tu, boi_canh, ai}> <ra.json>  -> 🌐 dịch từng câu lời nói sang tiếng Việt để lồng tiếng (ghi chú "dịch … sang tiếng Việt")
      const K = await napKichBan(), q = loadJson(a1);
      const hoi = q.ai === 'chatgpt' ? (await napChatGPT()).hoiChatGPT : AiEdit.hoiClaude;
      fs.writeFileSync(a2, JSON.stringify(await K.dichCau(q, { hoi, buildDir: path.join(APP, 'build'), prog: progLine })));
    } else if (cmd === 'long-tieng') {
      // long-tieng <vao.json {cau: [{i, vi, t0, t1, gioi}], voice, giong_nam, giong_nu, style}> <ra.json>  -> 🗣 1 file giọng AI tiếng Việt đúng giây từng câu gốc (app/media)
      fs.writeFileSync(a2, JSON.stringify(await longTieng(loadJson(a1), progLine)));
    } else if (cmd === 'do-chu-san') {
      // do-chu-san <file> <ra.json>  -> 🈶 dải chữ in sẵn trong hình {ok, dai: [{y0, y1}] (% chiều cao)}
      fs.writeFileSync(a2, JSON.stringify({ ok: true, dai: doChuSan(a1) }));
    } else if (cmd === 'tich-hop') {
      const job = loadJson(a1);
      fs.mkdirSync(path.join(APP, 'build'), { recursive: true });
      const projectFile = path.join(APP, 'du-an', job.project + '.json');
      const planFile = path.join(path.dirname(a1), 'ke-hoach-dung.json');
      const step = message => console.log('[tich-hop]', message);
      if (fs.existsSync(job.exported) && probe(job.exported).duration > 0) process.exit(0);
      let model;
      if (fs.existsSync(projectFile)) {
        model = loadJson(projectFile);
      } else {
        const S = await napSkill(), D = await napAiDung();
        const files = job.files.map(f => {
          const p = probe(path.join(MEDIA, f.name));
          if (!p.duration || !p.w || !p.h) throw new Error('Không đọc được clip nguồn: ' + f.name);
          return { ...f, ...p, in: 0, out: p.duration };
        });
        const opts = { tu_dong: true, giong: 'goc', co_nhac: false, shotcraft_mode: 'off',
          muc_tieu: 'ban_hang', khong_tim_mang: true, yeu_cau: job.notes || '' };
        const hint = [job.industry, job.name, job.notes, job.shop].filter(Boolean).join(' ');
        const bicycle = NoiDung.doanNganh(hint) === 'rieng-xe-dap';
        const info = { shop: job.shop, ...(bicycle ? { nganhId: 'rieng-xe-dap', nganhGoc: 'rieng-xe-dap', nganh: 'Xe đạp' } : {}) };
        const q = { files, opts, info, catalog: { ...S.taoCatalog(opts), music: [] }, nhac_chon: '' };
        let plan;
        if (fs.existsSync(planFile)) {
          plan = loadJson(planFile);
        } else {
          const gpt = job.provider === 'chatgpt';
          const hoi = gpt ? (await napChatGPT()).hoiChatGPT : AiEdit.hoiClaude;
          step('AI ' + (gpt ? 'ChatGPT' : 'Claude') + ' đang phân tích clip');
          plan = await AiEdit.chay(q, { ffmpeg: FFMPEG, python: PYTHON, cheScript: path.join(HERE, 'che.py'),
            mediaDir: MEDIA, buildDir: path.join(APP, 'build'), log, nghe: transcribe, giong: { giong: [], kieu_doc: [] },
            hoi, hoiChe: args => hoi({ ...args, web: false }), tenAi: gpt ? 'ChatGPT' : 'Claude' });
          const partial = planFile + '.tmp';
          fs.writeFileSync(partial, JSON.stringify(plan));
          fs.renameSync(partial, planFile);
        }
        step('Đang dựng timeline');
        plan.loi_thoai = 'goc';
        plan.nhac = '';
        plan.bo_am_thanh = '';
        plan.lenh = { ...plan.lenh, loi_thoai: 'goc', nhac: false, tieng_hieu_ung: false };
        ({ model } = await D.dungKeHoach({ plan, q }, { ffmpeg: FFMPEG, mediaDir: MEDIA, transcribe, speak, probe, coVaMat, voices, styleData, fonts: fontList, log }));
        model.name = job.name;
        model.nguonEdit = job.provider;
        model.aiForm.gpt = job.provider === 'chatgpt';
        if (plan.bo_phong_cach) model.aiBoPhongCach = { id: plan.bo_phong_cach.id, ten: plan.bo_phong_cach.ten };
        model.sfxPack = '';
        for (const title of model.texts) delete title.sfx;
        fs.mkdirSync(path.dirname(projectFile), { recursive: true });
        const partial = projectFile + '.tmp';
        fs.writeFileSync(partial, JSON.stringify(model));
        fs.renameSync(partial, projectFile);
      }
      step('Đang xuất MP4');
      fs.mkdirSync(path.dirname(job.exported), { recursive: true });
      const partial = job.exported.replace(/\.mp4$/, '.tmp.mp4');
      const scratch = path.join(path.dirname(a1), 'render-studio');
      try {
        renderModel(model, partial, undefined, [], scratch);
      } finally {
        await fs.promises.rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 })
          .catch(error => log('Thư mục tạm sẽ được giữ để dọn sau:', error.code));
      }
      const output = probe(partial);
      if (!output.duration || !output.w || !output.h) throw new Error('MP4 xuất ra không đọc được');
      fs.renameSync(partial, job.exported);
    } else if (cmd === 'ai-dung') {
      // ai-dung <vao.json> <ke-hoach.json> <ra.json> [--render]  -> 🔥 skill Dinh Hung Luu: Claude trong khung chat là bộ não, Dinh Hung Luu dựng.
      // vao.json = cùng body gửi /api/job/ai-edit (files, info, opts, phong_cach…), ke-hoach.json = kế hoạch đã chuẩn hoá (ai-chot).
      // Dựng y như Studio (lib/dung-ke-hoach.js), ghi dự án vào app\du-an (mở Studio là thấy, sửa tiếp được); --render xuất mp4 vào thư mục xuất đang chọn.
      // ra.json = {du_an_id, du_an, video, giay, caption, hashtags, goi_y_dang, bao_cao, ly_do, phan_tich}
      const D = await napAiDung();
      const q = loadJson(a1), plan = loadJson(a2), ra = process.argv[5];
      if (!ra) throw new Error('Thiếu đường dẫn ra.json: ai-dung <vao.json> <ke-hoach.json> <ra.json> [--render]');
      const { model } = await D.dungKeHoach({ plan, q }, { ffmpeg: FFMPEG, mediaDir: MEDIA, transcribe, speak, probe, coVaMat, voices, styleData, fonts: fontList, log });
      const id = D.maDuAnMoi(), duAn = path.join(APP, 'du-an');
      fs.mkdirSync(duAn, { recursive: true });
      fs.writeFileSync(path.join(duAn, id + '.json'), JSON.stringify(model));
      log('Dự án:', model.name, '(' + id + ')');
      const kq = { du_an_id: id, du_an: model.name, video: '', giay: +DungVideo.layout(model).total.toFixed(2), caption: (model.post || {}).caption || '', hashtags: (model.post || {}).hashtags || [],
        goi_y_dang: (model.post || {}).goiY || [], bao_cao: plan.bao_cao || [], ly_do: plan.ly_do || '', phan_tich: plan.phan_tich || '' };
      if (process.argv.includes('--render')) {
        const dir = D.thuMucXuat(APP), nm = D.tenTep(model.name);   // "Nồi chiên 5L" → Noi-chien-5L
        fs.mkdirSync(dir, { recursive: true });
        const r = renderModel(model, path.join(dir, `${nm}-${D.nhanGio()}.mp4`));
        kq.video = r.file; kq.giay = +(+r.seconds).toFixed(2);
        log('VIDEO:', r.file);
      }
      fs.writeFileSync(ra, JSON.stringify(kq));
    } else if (cmd === 'render') {
      // render <model.json> <ra> [--tuy-chon <tuy-chon.json>]  (⬇ bảng Xuất video: server.mjs gửi khi khách chọn khác mặc định)
      // có tùy chọn: lib/xuat-tuy-chon.mjs (chỉ nạp lúc này) dựng + đổi định dạng / cỡ / fps / tốc độ bit, xuất thêm âm thanh / GIF / phụ đề; không có thì xuất như cũ
      const i = process.argv.indexOf('--tuy-chon'), tf = i > 4 ? process.argv[i + 1] : '';
      let r;
      if (tf) {
        const lc = loadJson(tf); fs.rmSync(tf, { force: true });
        r = await (await import('./xuat-tuy-chon.mjs')).xuat(loadJson(a1), a2, lc, { renderModel, ffmpeg: FFMPEG, ffprobe: FFPROBE, node: process.execPath, tools: TOOLS, buildDir: path.join(APP, 'build'), log });
      } else r = renderModel(loadJson(a1), a2);
      log('VIDEO:', r.file);
    } else {
      console.log('Dùng: node tao-video.mjs transcribe|auto|render ...');
      process.exit(2);
    }
  } catch (e) { console.error('[tao-video] LỖI:', loiDeHieu(e)); process.exit(1); }
}
