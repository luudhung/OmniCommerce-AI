/* 🔗 Lấy video / âm thanh từ link (TikTok, YouTube, Facebook, Instagram…) bằng yt-dlp
   (python -m yt_dlp trong tools\python, bộ cài tự pip install). Dùng cho:
   - 🎬 trích xuất âm thanh (khách chỉ dùng phần mình có quyền dùng)
   - 🔗 học phong cách từ link: Claude chỉ XEM để học cách edit, video tải về bị xóa ngay sau khi học. */
import fs from 'fs';
import path from 'path';
import { spawn, spawnSync } from 'child_process';

const WIN = process.platform === 'win32';
// Windows: tools\python\python.exe, gói ở Lib\site-packages; Mac: tools/python/bin/python3, gói ở lib/python3.x/site-packages
const pyOf = tools => WIN ? path.join(tools, 'python', 'python.exe') : path.join(tools, 'python', 'bin', 'python3');
const nodeOf = tools => WIN ? path.join(tools, 'node', 'node.exe') : path.join(tools, 'node', 'bin', 'node');
function coGoiPy(tools, ten) {
  const goc = path.join(tools, 'python');
  if (fs.existsSync(path.join(goc, 'Lib', 'site-packages', ten))) return true;
  try { return fs.readdirSync(path.join(goc, 'lib')).some(d => /^python3/.test(d) && fs.existsSync(path.join(goc, 'lib', d, 'site-packages', ten))); } catch { return false; }
}

export function coYtdlp(tools) {
  const py = pyOf(tools);
  return fs.existsSync(py) && coGoiPy(tools, 'yt_dlp') ? py : '';
}
// máy nâng cấp qua mạng (chưa chạy lại bộ cài): cài yt-dlp lần đầu dùng; trang web đổi cách tải thì cập nhật bản mới (tối đa 1 lần/ngày)
function caiYtdlp(tools, capNhat) {
  const py = pyOf(tools);
  if (!fs.existsSync(py)) throw new Error('Máy chưa có công cụ lấy video từ link: chạy lại bộ cài Dinh Hung Luu để cài thêm');
  console.log('[tao-video] ' + (capNhat ? '⬆ Đang cập nhật công cụ lấy video từ link…' : '⬇ Lần đầu dùng: đang cài công cụ lấy video từ link (khoảng 30 giây)…'));
  spawnSync(py, ['-m', 'pip', 'install', '-U', 'yt-dlp[default]', '-q', '--no-warn-script-location'], { windowsHide: true, timeout: 300000 });
  if (!coYtdlp(tools)) throw new Error('Chưa cài được công cụ lấy video từ link, kiểm tra mạng rồi thử lại');
}
const MOC_CAP_NHAT = tools => path.join(tools, 'python', 'yt-dlp-cap-nhat.txt');

async function chay(tools, ffdir, args, onLine) {
  if (!coYtdlp(tools)) caiYtdlp(tools, false);
  try { return await chay1(tools, ffdir, args, onLine); }
  catch (e) {
    // lỗi do trang web đổi cách tải (không phải mạng / riêng tư / link sai): cập nhật yt-dlp rồi thử lại 1 lần
    let lan = 0; try { lan = +fs.readFileSync(MOC_CAP_NHAT(tools), 'utf8') || 0; } catch {}
    if (e.thu_cap_nhat && Date.now() - lan > 864e5) {
      try { fs.writeFileSync(MOC_CAP_NHAT(tools), String(Date.now())); } catch {}
      caiYtdlp(tools, true);
      return chay1(tools, ffdir, args, onLine);
    }
    throw e;
  }
}

function chay1(tools, ffdir, args, onLine) {
  const py = coYtdlp(tools);
  const node = nodeOf(tools);
  const base = ['-m', 'yt_dlp', '--no-warnings', '--newline', '--no-mtime', '--socket-timeout', '30', '--retries', '3'];
  if (ffdir) base.push('--ffmpeg-location', ffdir);
  if (fs.existsSync(node)) base.push('--js-runtimes', 'node:' + node);   // YouTube cần chạy JavaScript để lấy link tải
  return new Promise((ok, no) => {
    const p = spawn(py, [...base, ...args], { windowsHide: true, env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }) });
    let out = '', err = '', buf = '';
    p.stdout.on('data', d => { const s = d.toString('utf8'); out += s; buf += s; const ls = buf.split(/\r?\n/); buf = ls.pop(); ls.forEach(l => onLine && onLine(l)); });
    p.stderr.on('data', d => { err += d.toString('utf8'); });
    p.on('error', no);
    p.on('exit', c => { if (c === 0) return ok(out); const e = loiDe(err || out); no(e); });
  });
}

// lỗi yt-dlp → câu khách hiểu (thu_cap_nhat: lỗi lạ, có thể do trang web đổi cách tải → nên cập nhật yt-dlp)
function loiDe(t) {
  const s = String(t || ''), loi = m => Object.assign(new Error(m), { thu_cap_nhat: false });
  // TikTok chặn tải tự động (chống bot): không lách, chỉ hướng dẫn khách lưu video về máy
  if (/tiktok/i.test(s)) return loi('TikTok đang chặn tải tự động từ link. Mở video trên TikTok, bấm Lưu video (hoặc dùng video của chính bạn) rồi chọn 📂 Video trong máy');
  if (/Unsupported URL/i.test(s)) return loi('Link này chưa hỗ trợ: dán link 1 video YouTube, Facebook… (video TikTok: lưu về máy rồi chọn 📂 Video trong máy)');
  if (/private|login|sign in|cookies|confirm your age/i.test(s)) return loi('Video này riêng tư hoặc cần đăng nhập mới xem được, chọn video công khai');
  if (/not available|removed|does not exist|unavailable/i.test(s)) return loi('Video không còn hoặc không xem được ở Việt Nam');
  if (/timed out|getaddrinfo|ConnectionError|Network is unreachable|No route/i.test(s)) return loi('Mạng chập chờn, không tải được video, thử lại');
  if (/File is larger than max-filesize/i.test(s)) return loi('Video quá nặng (trên 600 MB)');
  return Object.assign(new Error('Không lấy được video từ link: ' + (s.split(/\r?\n/).filter(x => /ERROR/i.test(x)).pop() || s).replace(/^ERROR:\s*/i, '').slice(0, 220)), { thu_cap_nhat: true });
}

/* Tải 1 video về `dir`. chi_am: chỉ cần âm thanh (lấy bản nhẹ nhất có tiếng).
   -> { file, info: {id, title, uploader, duration, track, artist, description, tags, url} } */
export async function taiVideo(url, dir, { tools, ffdir, chi_am = false, onPct } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const f = chi_am ? 'bestaudio/best' : 'bv*[height<=720]+ba/b[height<=720]/bv*+ba/b';
  // học phong cách chỉ cần 2,5 phút đầu: video dài không phải tải hết
  await chay(tools, ffdir, ['--no-playlist', '-f', f, '--merge-output-format', 'mp4', '--max-filesize', '600M', ...(chi_am ? [] : ['--download-sections', '*0-150']),
    '--write-info-json', '-o', path.join(dir, '%(id)s.%(ext)s'), url], l => {
    const m = /\[download\]\s+([\d.]+)%/.exec(l); if (m && onPct) onPct(+m[1]);
  });
  const ten = fs.readdirSync(dir);
  const j = ten.find(x => x.endsWith('.info.json'));
  const info = j ? JSON.parse(fs.readFileSync(path.join(dir, j), 'utf8')) : {};
  const file = ten.filter(x => !/\.(json|part|ytdl|tmp)$/i.test(x) && x.startsWith(String(info.id || '')))
    .map(x => path.join(dir, x)).sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0];
  if (!file) throw new Error('Không thấy file tải về');
  return { file, info: gonInfo(info, url) };
}

export function gonInfo(i, url) {
  return { id: i.id || '', title: i.title || i.fulltitle || '', uploader: i.uploader || i.channel || i.creator || '', duration: +i.duration || 0,
    track: i.track || '', artist: i.artist || i.creator || '', description: String(i.description || '').slice(0, 2000), tags: (i.tags || []).slice(0, 30),
    url: i.webpage_url || url, view: +i.view_count || 0, like: +i.like_count || 0 };
}

/* Link kênh / trang (tiktok.com/@shop, youtube.com/@kenh, …): danh sách n video mới nhất. Link 1 video: trả lại chính nó. */
export async function dsVideo(url, n, { tools, ffdir } = {}) {
  // kênh YouTube: ưu tiên tab Shorts (video dọc ngắn, đúng kiểu Studio dựng), kênh không có Shorts thì lấy video thường
  const goc = /youtube\.com\/(@|c\/|channel\/|user\/)[^/?#]+\/?(\?|#|$)/i.test(url) ? url.replace(/\/?([?#].*)?$/, '/shorts') : '';
  if (goc) try { const ds = await dsVideo(goc, n, { tools, ffdir }); if (ds.length && ds[0].url !== goc) return ds; } catch {}
  const out = await chay(tools, ffdir, ['--flat-playlist', '--playlist-end', String(n), '-J', url]);
  let j; try { j = JSON.parse(out.trim().split(/\r?\n/).pop()); } catch { throw new Error('Không đọc được danh sách video của link này'); }
  if (!j.entries) return [{ url: j.webpage_url || url, title: j.title || '' }];
  const ds = [];
  const gom = es => { for (const e of es || []) { if (ds.length >= n) return; if (e && e.entries) gom(e.entries); else if (e && (e.url || e.webpage_url)) ds.push({ url: e.webpage_url || e.url, title: e.title || '' }); } };
  gom(j.entries);
  if (!ds.length) throw new Error('Kênh này chưa có video công khai nào');
  return ds;
}

export const laLinkKenh = u => /tiktok\.com\/@[^/?#]+\/?(\?|#|$)|youtube\.com\/(@|c\/|channel\/|user\/)[^/?#]+(\/(videos|shorts|featured)?)?\/?(\?|#|$)|facebook\.com\/[^/?#]+\/(videos|reels)\/?(\?|#|$)|instagram\.com\/[^/?#]+\/?(reels\/?)?(\?|#|$)/i.test(u);
