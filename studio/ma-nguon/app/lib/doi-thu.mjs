/* 🔎 Soi video đối thủ cho 🧠 Trợ Lý AI Edit (edit-2027.mjs), nhiều nền tảng (chủ shop 18/11/2026: "thêm trên tiktok với facebook", "thêm vv..v..v...").
   Chỉ nội dung công khai: không đăng nhập, không dùng tài khoản / cookie của ai, không giả trình duyệt để lách chặn. Đo 18/11/2026 với yt-dlp 2026.10.26:
   - TỰ TÌM theo từ khoá: chỉ YouTube Shorts làm được (ytsearch). TikTok: trang tag hỏng sẵn trong yt-dlp, trang video / kênh trả trang chặn công cụ;
     Instagram: trang tag và trang kênh không đọc được; Facebook: không có tìm kiếm công khai; Shopee Video: yt-dlp không có bộ đọc.
   - LINK khách dán: YouTube (video, Shorts, kênh → Shorts nhiều view), Facebook (video, reel, mẫu quảng cáo trong Thư viện quảng cáo), Instagram (reel, bài video)
     và các trang khác yt-dlp đọc được khi chưa đăng nhập. TikTok chặn cả link 1 video (oEmbed của TikTok cũng không còn trả tiêu đề):
     bỏ qua, báo khách tự lưu video về máy (nút Lưu video của TikTok) rồi chọn file.
   - FILE video đối thủ khách đã lưu về máy: gửi lên qua /api/hoc-link/gui (như 🔗 học phong cách, nằm ở build\hoc-link-nhap, xem xong xoá luôn)
     hoặc chọn trong thư viện media (giữ nguyên); xem kỹ như video tải về.
   Xem kỹ mỗi video: 15 giây đầu ≤ 480p có tiếng, đếm nhịp cắt, nghe 8 giây đầu. Nguồn nào lỗi / bị chặn thì bỏ qua và ghi lý do vào bo_qua, không làm hỏng lượt edit. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn, spawnSync } from 'child_process';

export const NEN = {
  youtube: { ten: 'YouTube', host: /(^|\.)(youtube\.com|youtu\.be)$/i, tim: true },
  tiktok: { ten: 'TikTok', host: /(^|\.)tiktok\.com$/i, khongTim: 'TikTok chặn công cụ tìm video khi chưa đăng nhập' },
  facebook: { ten: 'Facebook', host: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/i, khongTim: 'Facebook không cho tìm video công khai khi chưa đăng nhập' },
  instagram: { ten: 'Instagram', host: /(^|\.)instagram\.com$/i, khongTim: 'Instagram chặn tìm theo hashtag khi chưa đăng nhập' },
  shopee: { ten: 'Shopee Video', host: /(^|\.)(shopee\.vn|shopee\.com|shp\.ee)$/i, khongTim: 'Shopee Video chưa có cách tìm công khai' },
  douyin: { ten: 'Douyin', host: /(^|\.)(douyin\.com|iesdouyin\.com)$/i, khongTim: 'Douyin chặn công cụ tìm khi chưa đăng nhập' }
};
// nền tảng chặn tải tự động bằng link (đo 18/11): báo khách tự lưu video về máy rồi chọn file
const CHAN_TAI = { tiktok: 'TikTok chặn tải tự động', douyin: 'Douyin chặn tải tự động', shopee: 'Shopee Video chưa tải được bằng link' };
const MAU_TOI_DA = 4, KHACH_TOI_DA = 4, TIM_XEM = 2, GIAY_XEM = 15;

export function nenCua(url) {
  let h = ''; try { h = new URL(url).hostname; } catch { return 'khac'; }
  return Object.keys(NEN).find(k => NEN[k].host.test(h)) || 'khac';
}
export function tenNen(id, url) {
  if (NEN[id]) return NEN[id].ten;
  if (id === 'file') return 'Video trong máy';
  try { return new URL(url).hostname.replace(/^(www|m)\./, ''); } catch { return 'Web'; }
}
// ô dán link: mảng hoặc chuỗi nhiều dòng; nhận cả link thiếu https:// (vt.tiktok.com/…); bỏ trùng
export function tachLink(v) {
  const ra = [];
  for (let s of (Array.isArray(v) ? v : [v]).flatMap(x => String(x || '').split(/\s+/))) {
    s = s.trim().replace(/^[(\[<"'“‘]+/, '').replace(/[)\]>"'”’,;]+$/, '');
    if (!s) continue;
    if (!/^https?:\/\//i.test(s)) { if (!/^([\w-]+\.)+[a-z]{2,}\//i.test(s)) continue; s = 'https://' + s; }
    try { const u = new URL(s); if (!/^https?:$/.test(u.protocol)) continue; s = u.href; } catch { continue; }
    if (!ra.includes(s)) ra.push(s);
  }
  return ra;
}
// link kênh / trang (không phải 1 video): chỉ kênh YouTube đọc được danh sách video khi chưa đăng nhập
const KENH_YT = /youtube\.com\/(@|c\/|channel\/|user\/)[^/?#]+(\/(videos|shorts|featured))?\/?([?#]|$)/i;
const KENH_KHAC = /tiktok\.com\/@[^/?#]+\/?([?#]|$)|instagram\.com\/(?!(reel|reels|p|tv|stories)\/)[^/?#]+\/?(reels\/?)?([?#]|$)|facebook\.com\/(?!(watch|reel|share|ads|plugins|permalink\.php|story\.php|video\.php)\b)[^/?#]+\/?((videos|reels)\/?)?([?#]|$)/i;
export const laKenh = u => KENH_YT.test(u) ? 'yt' : KENH_KHAC.test(u) ? 'khac' : '';
const DUOI_VIDEO = /\.(mp4|mov|m4v|webm|mkv|avi|3gp|flv|ts|mts|m2ts|mpg|mpeg|wmv|f4v)$/i;   // ô chọn file của giao diện nhận mọi video/*
// file khách chọn: tên trong thư viện media (có thể kèm thư mục con) hoặc "thư mục/tên" do /api/hoc-link/gui trả về; không cho ra ngoài thư mục gốc
function tachFile(v, goc, tam) {
  const ra = [];
  if (!goc) return ra;
  const g = path.resolve(goc);
  for (const x of (Array.isArray(v) ? v : v ? [v] : [])) {
    const ten = String((x && typeof x === 'object' ? x.name || x.ten || x.tep : x) || '').trim().replace(/\\/g, '/');
    if (!ten || (tam && !/^[\w-]+\/[^/]+$/.test(ten))) continue;
    const f = path.resolve(g, ten);
    if (!f.startsWith(g + path.sep) || !DUOI_VIDEO.test(f) || !fs.existsSync(f) || ra.some(r => r.file === f)) continue;
    ra.push({ file: f, ten: path.basename(f), tam: !!tam });
  }
  return ra;
}

function chay1(cmd, args, { giay = 60 } = {}) {
  return new Promise(ok => {
    let p; try { p = spawn(cmd, args, { windowsHide: true, env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }) }); }
    catch (e) { return ok({ code: -1, out: '', err: String(e.message) }); }
    let out = '', err = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err = (err + d).slice(-3000); });
    // quá giờ thì dừng hẳn (Windows: cả cây tiến trình; Mac: không có taskkill)
    const t = setTimeout(() => { err += '\n(QUÁ GIỜ)'; if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true }); else try { p.kill('SIGKILL'); } catch {} }, giay * 1000);
    p.on('error', e => { clearTimeout(t); ok({ code: -1, out, err: String(e.message) }); });
    p.on('close', code => { clearTimeout(t); ok({ code, out, err }); });
  });
}
// yt-dlp của app: không cookie, không đăng nhập; YouTube cần chạy JavaScript để lấy link tải (dùng chính node đang chạy app, như tai-link.mjs).
// yt-dlp cũ chưa biết --js-runtimes thì chạy lại không có cờ đó
async function yt(python, args, giay) {
  const r = await chay1(python, ['-m', 'yt_dlp', '--no-warnings', '--socket-timeout', '20', '--js-runtimes', 'node:' + process.execPath, ...args], { giay });
  return r.code !== 0 && /no such option: --js-runtimes/i.test(r.err) ? chay1(python, ['-m', 'yt_dlp', '--no-warnings', '--socket-timeout', '20', ...args], { giay }) : r;
}

// lỗi yt-dlp → lý do khách hiểu
export function lyDo(err, nen) {
  const s = String(err || '');
  if (CHAN_TAI[nen]) return `${CHAN_TAI[nen]} (Trợ lý không lách chặn). Muốn Trợ lý xem kỹ: lưu video đó về máy${nen === 'tiktok' ? ' (trên TikTok bấm Chia sẻ → Lưu video)' : ''} rồi chọn file ở ô video đối thủ`;
  if (/QUÁ GIỜ|timed out|getaddrinfo|ConnectionError|Network is unreachable|No route|Temporary failure|Connection reset/i.test(s)) return 'Mạng chập chờn, quá giờ chưa tải được';
  if (/Unsupported URL/i.test(s)) return 'Trang này chưa đọc được, dán link 1 video cụ thể';
  if (/private|log ?in|sign in|cookies|confirm your age|members only|requires? (an )?account/i.test(s)) return 'Video riêng tư hoặc phải đăng nhập mới xem được (Trợ lý không đăng nhập tài khoản nào)';
  if (/not available|removed|does not exist|unavailable|HTTP Error 404|Unable to extract ad data|no video formats/i.test(s)) return 'Video không còn hoặc không xem được ở Việt Nam';
  return 'Chưa tải được: ' + (s.split(/\r?\n/).filter(x => /ERROR/i.test(x)).pop() || s.split(/\r?\n/).filter(Boolean).pop() || '?').replace(/^ERROR:\s*(\[[^\]]+\]\s*)?/i, '').slice(0, 160);
}
const gonTieuDe = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 120);
// tiêu đề yt-dlp: Facebook gắn "9.9K views · 340 reactions | " trước caption (số view thật nằm ở đó, view_count chỉ ~431), Instagram không caption thì là "Video by <kênh>"
const BOI = { k: 1e3, m: 1e6, b: 1e9 };
export function thongTin(j, url, nen, nguon) {
  let td = String(j.title || j.fulltitle || ''), view = +j.view_count || 0;
  const fb = td.match(/^([\d.,]+)\s*([KMB]?)\s+(?:views?|lượt xem)\b[^|]*\|\s*/i);
  if (fb) { view = Math.max(view, fb[2] ? Math.round(parseFloat(fb[1].replace(',', '.')) * BOI[fb[2].toLowerCase()]) : +fb[1].replace(/[.,]/g, '') || 0); td = td.slice(fb[0].length); }
  if (/^Video by /i.test(td) && j.description) td = String(j.description).split(/\r?\n/).find(s => s.trim()) || td;
  // link: video khách dán giữ nguyên link khách đưa (yt-dlp đổi Facebook sang m.facebook.com/watch…)
  return { tieu_de: gonTieuDe(td) || 'Video ' + tenNen(nen, url), view, giay: Math.round(+j.duration || 0), kenh: gonTieuDe(j.uploader || j.channel || j.creator).slice(0, 60),
    nen, nen_ten: tenNen(nen, url), nguon, link: nguon === 'link' ? url : j.webpage_url || url };
}
const idYt = u => (String(u).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || [])[1] || '';

// 🔎 tìm trên YouTube Shorts: 20 kết quả, giữ video ngắn, xếp theo view
async function timYoutube(python, tuKhoa) {
  const tim = await yt(python, ['--flat-playlist', '-J', `ytsearch20:${tuKhoa} #shorts`], 30);
  let ds = []; try { ds = (JSON.parse(tim.out).entries || []).filter(x => x && x.id && x.title); } catch {}
  if (!ds.length) return { ds: [], loi: tim.code === 0 ? 'Không thấy video nào' : lyDo(tim.err, 'youtube') };
  let ngan = ds.filter(x => +x.duration > 0 && +x.duration <= 90);
  if (ngan.length < 3) ngan = ds.filter(x => !(+x.duration > 300));
  ngan.sort((a, b) => (+b.view_count || 0) - (+a.view_count || 0));
  return { ds: ngan.slice(0, 6).map(x => thongTin(x, x.url || `https://www.youtube.com/watch?v=${x.id}`, 'youtube', 'tim')) };
}
// kênh YouTube khách dán: tab Shorts (không có thì video thường), lấy video nhiều view nhất
async function docKenhYt(python, url) {
  const shorts = /\/(shorts|videos|featured)\/?([?#].*)?$/i.test(url) ? url : url.replace(/\/?([?#].*)?$/, '/shorts');
  for (const u of [...new Set([shorts, url])]) {
    const r = await yt(python, ['--flat-playlist', '--playlist-end', '15', '-J', u], 30);
    let es = []; try { const j = JSON.parse(r.out); es = (j.entries || []).flatMap(e => e && e.entries ? e.entries : [e]).filter(e => e && e.id); } catch {}
    if (es.length) return es.sort((a, b) => (+b.view_count || 0) - (+a.view_count || 0))[0];
  }
  return null;
}
// tải 15 giây đầu: ưu tiên bản có cạnh ngắn ≤ 480 px, mp4 + m4a; Facebook có video không tách tiếng riêng thì lấy bản sd có sẵn tiếng
async function tai15(python, ffmpeg, url, dir, ten) {
  const tt = path.join(dir, ten + '.json');
  const r = await yt(python, ['-q', '--no-playlist', '-f', 'bv*+ba/b/w', '-S', 'res:480,ext:mp4:m4a', '--merge-output-format', 'mp4',
    '--download-sections', `*0-${GIAY_XEM}`, ...(path.isAbsolute(String(ffmpeg || '')) ? ['--ffmpeg-location', path.dirname(ffmpeg)] : []),
    '--print-to-file', '%(.{id,title,description,view_count,duration,uploader,channel,webpage_url})j', tt, '-o', path.join(dir, ten + '.%(ext)s'), url], 75);
  let j = {}; try { j = JSON.parse(fs.readFileSync(tt, 'utf8').trim().split(/\r?\n/).pop()); } catch {}
  try { fs.rmSync(tt, { force: true }); } catch {}
  const file = fs.readdirSync(dir).filter(x => x.startsWith(ten + '.') && !/\.(json|part|ytdl|tmp|temp)$/i.test(x)).map(x => path.join(dir, x)).sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)[0];
  return { ok: r.code === 0 && !!file, file, j, err: r.err };
}
// xem kỹ 1 video: đếm cảnh trong 15 giây đầu, nghe 8 giây đầu. ramTrong: cách đo RAM dùng được của ai-may.mjs (Mac đo theo vm_stat)
async function xemKy(file, { ffmpeg, nghe, dir, ten, ramTrong = os.freemem }) {
  const sc = spawnSync(ffmpeg, ['-hide_banner', '-t', String(GIAY_XEM), '-i', file, '-an', '-vf', "select='gt(scene,0.32)',showinfo", '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 16 * 1048576 });
  const e = String(sc.stderr || ''), cat = (e.match(/pts_time:/g) || []).length;
  const tong = +((e.match(/Duration: (\d+):(\d+):([\d.]+)/) || []).slice(1).reduce((s, x, k) => s + x * [3600, 60, 1][k], 0)) || 0, dai = Math.min(GIAY_XEM, tong || GIAY_XEM);
  // nghe câu mở đầu: chỉ khi video có tiếng và máy còn dư RAM vì bộ AI đang mở song song (bộ nghe Whisper ~2 GB RAM; chốt chặn RAM 18/11/2026)
  let moDau = '';
  if (nghe && /Stream #[^\n]*Audio:/.test(e) && ramTrong() >= 6 * 1073741824) {
    const dau = path.join(dir, ten + '-dau.wav');
    spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-t', '8', '-i', file, '-vn', '-ac', '1', '-ar', '16000', dau], { windowsHide: true, timeout: 30000 });
    if (fs.existsSync(dau)) try { moDau = gonTieuDe((await nghe(dau, null, { khongNho: true })).map(w => w.text).join(' ')).slice(0, 160); } catch {}
    try { fs.rmSync(dau, { force: true }); } catch {}
  }
  return { so_canh: cat + 1, giay_moi_canh: cat ? +(dai / (cat + 1)).toFixed(1) : 0, mo_dau: moDau, tong_giay: Math.round(tong) };
}

/* Soi đối thủ. tuKhoa: từ tìm; nen: nền tảng tự tìm (mặc định ['youtube']; tim = false thì không tự tìm);
   link: link khách dán (mảng / chuỗi nhiều dòng); file: video đối thủ trong thư viện media (tên file, mediaDir);
   tep: video đối thủ khách gửi lên ("thư mục/tên" của /api/hoc-link/gui, nằm trong nhapDir = build\hoc-link-nhap; xem xong xoá cả thư mục đó).
   -> { tu_khoa, nen_tim[], co_view, top[], mau[], bo_qua[] } | null (không có nguồn nào)
      top: mọi video đã thấy (của khách trước) {tieu_de, view, giay, kenh, nen, nen_ten, nguon: 'tim'|'link'|'file', link};
      mau: video đã xem kỹ (thêm so_canh, giay_moi_canh, mo_dau); bo_qua: nguồn khách chọn mà bỏ qua [{nen, nen_ten, link?, ly_do}] */
export async function soi({ tuKhoa = '', nen, tim = true, link, file, tep, python, ffmpeg, nghe, dir, mediaDir, nhapDir, ramTrong, say = () => {} } = {}) {
  const mang = v => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean), dsTep = mang(tep), dsFile = mang(file);
  const tamGui = tachFile(dsTep, nhapDir, true), thuVien = tachFile(dsFile, mediaDir);
  try { return await soi1({ tuKhoa, nen, tim, link, files: [...tamGui, ...thuVien], thieu: dsTep.length + dsFile.length - tamGui.length - thuVien.length, python, ffmpeg, nghe, dir, ramTrong, say }); }
  finally { tamGui.forEach(f => { try { fs.rmSync(path.dirname(f.file), { recursive: true, force: true }); } catch {} }); }   // video khách gửi lên chỉ để xem: xoá luôn
}
async function soi1({ tuKhoa, nen, tim, link, files, thieu, python, ffmpeg, nghe, dir, ramTrong, say }) {
  const coPy = !!python && fs.existsSync(python);
  const dsNen = (Array.isArray(nen) ? nen : String(nen || '').split(/[\s,;]+/)).map(x => String(x).trim().toLowerCase()).filter(Boolean);
  const nenTim = tim ? [...new Set(dsNen.length ? dsNen : ['youtube'])] : [];
  const links = tachLink(link);
  if (!nenTim.length && !links.length && !files.length && !(thieu > 0)) return null;
  const top = [], mau = [], boQua = [], bo = (nenId, ly_do, url) => boQua.push(Object.assign({ nen: nenId, nen_ten: tenNen(nenId, url) }, url ? { link: url } : {}, { ly_do }));
  if (thieu > 0) bo('file', `${thieu} file video đối thủ không còn trên máy hoặc không phải video, chọn lại file`);
  // nền tảng khách bật tự tìm mà chưa tìm được khi chưa đăng nhập: báo 1 lần (khách đã dán link của nền tảng đó thì thôi)
  for (const id of nenTim) if (!(NEN[id] || {}).tim && !links.some(u => nenCua(u) === id))
    bo(id, `Chưa tự tìm được: ${(NEN[id] || {}).khongTim || 'nền tảng này chưa có cách tìm công khai'}. Dán link video đối thủ trên ${tenNen(id)} để Trợ lý xem`);
  let khach = [...links.map(url => ({ url, nen: nenCua(url) })), ...files.map(f => ({ file: f.file, ten: f.ten, nen: 'file' }))];
  // link kênh / trang: kênh YouTube đọc được danh sách; TikTok / Facebook / Instagram thì cần link từng video
  khach = khach.filter(k => { if (k.url && KENH_KHAC.test(k.url) && !KENH_YT.test(k.url)) { bo(k.nen, `Link kênh ${tenNen(k.nen, k.url)} chưa đọc được khi chưa đăng nhập, dán link từng video`, k.url); return false; } return true; });
  if (!coPy) khach = khach.filter(k => { if (k.file) return true; bo(k.nen, 'Máy chưa có công cụ tải video từ link: chạy lại bộ cài Dinh Hung Luu', k.url); return false; });
  // khách đưa nhiều quá: chỉ xem KHACH_TOI_DA nguồn đầu (link trước, file sau)
  if (khach.length > KHACH_TOI_DA) { khach.slice(KHACH_TOI_DA).forEach(k => bo(k.nen, `Trợ lý xem tối đa ${KHACH_TOI_DA} video đối thủ mỗi lượt`, k.url)); khach = khach.slice(0, KHACH_TOI_DA); }
  const coYt = coPy && nenTim.includes('youtube') && !!String(tuKhoa).trim();
  if (khach.length || coYt) say(`🔎 ${[khach.length ? `Xem ${khach.length} video đối thủ khách đưa (${[...new Set(khach.map(k => tenNen(k.nen, k.url)))].join(', ')})` : '', coYt ? `tìm "${tuKhoa}" trên YouTube` : ''].filter(Boolean).join(' + ')}…`);

  // 1) tìm YouTube + đọc kênh YouTube khách dán: song song
  const [yt] = await Promise.all([coYt ? timYoutube(python, tuKhoa) : null,
    ...khach.filter(k => k.url && KENH_YT.test(k.url)).map(async k => { const e = await docKenhYt(python, k.url); if (e) { k.kenhUrl = k.url; k.url = e.url && /^https?:/.test(e.url) ? e.url : `https://www.youtube.com/watch?v=${e.id}`; } else k.loi = 'Kênh này chưa có video công khai nào đọc được'; })]);
  if (yt && !yt.ds.length) bo('youtube', `Tìm "${tuKhoa}": ${yt.loi}`);
  // video tìm được mà khách cũng dán link thì không xem 2 lần
  const daCo = new Set(khach.map(k => idYt(k.url)).filter(Boolean)), timDs = yt ? yt.ds.filter(v => !daCo.has(idYt(v.link))) : [];

  // 2) tải song song 15 giây đầu: video của khách + 2 video tìm được nhiều view nhất (YouTube có lúc không trả số view: giữ thứ tự YouTube xếp)
  const viec = [...khach.filter(k => k.url && !k.loi).map(k => ({ k })), ...timDs.slice(0, TIM_XEM).map(v => ({ v }))];
  viec.forEach((x, i) => { x.ten = 'doi-thu-' + i; });
  await Promise.all(viec.map(async x => { x.r = await tai15(python, ffmpeg, x.k ? x.k.url : x.v.link, dir, x.ten); }));

  // 3) xem kỹ: của khách trước, rồi video tìm được, tối đa MAU_TOI_DA video
  const xem = async (file, tt, ten) => { if (mau.length >= MAU_TOI_DA) return; try { mau.push(Object.assign(tt, await xemKy(file, { ffmpeg, nghe, dir, ten, ramTrong: typeof ramTrong === 'function' ? ramTrong : os.freemem }))); } catch (e) { bo(tt.nen, 'Chưa xem được video này: ' + e.message, tt.link); } };
  for (const k of khach) {
    if (k.loi) { bo(k.nen, k.loi, k.kenhUrl || k.url); continue; }
    if (k.file) { const tt = { tieu_de: gonTieuDe(k.ten.replace(/\.[^.]+$/, '')), view: 0, giay: 0, kenh: '', nen: 'file', nen_ten: tenNen('file'), nguon: 'file', link: '' };
      top.push(tt); await xem(k.file, tt, 'doi-thu-f' + top.length); if (tt.tong_giay) tt.giay = tt.tong_giay; delete tt.tong_giay; continue; }
    const x = viec.find(v => v.k === k);
    if (x && x.r.ok) { const tt = thongTin(x.r.j, k.url, k.nen === 'khac' ? nenCua(x.r.j.webpage_url || k.url) : k.nen, 'link'); top.push(tt); await xem(x.r.file, tt, x.ten); delete tt.tong_giay; continue; }
    // không tải được (TikTok chặn, video riêng tư…): bỏ qua, ghi lý do. oEmbed công khai của TikTok cũng không còn trả tiêu đề (đo 18/11: chỉ trả khung nhúng)
    bo(k.nen, lyDo(x && x.r.err, k.nen), k.url);
  }
  for (const v of timDs) {
    const x = viec.find(w => w.v === v);
    top.push(v);
    if (x && x.r.ok) { if (x.r.j.title) Object.assign(v, { view: v.view || +x.r.j.view_count || 0 }); await xem(x.r.file, v, x.ten); delete v.tong_giay; }
    // video máy tự tìm mà tải hỏng: chỉ ghi nhật ký (khách không chọn video này nên không đưa vào danh sách bỏ qua)
    else if (x) say(`⚠ Chưa tải được video YouTube "${v.tieu_de.slice(0, 40)}": ${lyDo(x.r.err, 'youtube')}`);
  }
  viec.forEach(x => { if (x.r && x.r.file) try { fs.rmSync(x.r.file, { force: true }); } catch {} });
  const coView = top.some(v => v.view > 0);
  const ok = mau.filter(m => m.nguon !== 'tim').length;
  if (top.length) say(`🔎 Đã xem kỹ ${mau.length} video đối thủ${ok ? ` (${ok} của khách)` : ''}${timDs.length ? `, thấy ${timDs.length} video cùng loại trên YouTube` : ''}`);
  boQua.forEach(b => say(`⚠ ${b.nen_ten}${b.link ? ' (' + b.link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 50) + ')' : ''}: ${b.ly_do}`));
  return { tu_khoa: coYt ? String(tuKhoa) : '', nen_tim: nenTim, co_view: coView, top, mau, bo_qua: boQua };
}
