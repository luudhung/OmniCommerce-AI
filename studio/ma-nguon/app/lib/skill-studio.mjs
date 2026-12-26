/* 🎬 Skill "Dinh Hung Luu" trong bộ skill ATD 2026 (chủ shop 19/11: "tách phần edit 1 chạm… khách đưa video vào, quy tắc y như trong gói Studio
   nhưng làm trực tiếp tại Claude", "dùng bộ máy Studio", "làm sao cho 2 bên tự kết nối với nhau", "tạo task và tên là Dinh Hung Luu").
   Claude trong khung chat làm bộ não của 🔥 AI Claude edit 1 chạm (thay cho `claude -p`), Dinh Hung Luu trên máy khách làm bộ máy dựng.
   Các lệnh tao-video.mjs mà skill gọi:
     ai-nhap      chép video / ảnh khách đưa vào app\media của Studio (nhận cả thư mục)
     ai-doi-thu   soi video đối thủ thật (doi-thu.mjs): tìm YouTube Shorts, link khách dán, file khách lưu về; đếm nhịp cắt, nghe câu mở đầu
     ai-chuan-bi  chạy đúng phần đầu của AiEdit.chay (nghe clip, chụp khung, bốc bộ phong cách, soạn system prompt + yêu cầu + mẫu JSON) rồi DỪNG
                  trước bước hỏi AI: Claude trong chat đọc đúng những gì AI Claude edit của Studio đọc
     ai-chot      đưa kế hoạch Claude trong chat viết qua đúng bước chuẩn hoá của AiEdit.chay (lời thoại, giọng, thứ tự clip, bộ phong cách,
                  lệnh của khách, Sọc TV, che…) → kế hoạch chuẩn như /api/job/ai-edit trả về
     ai-sua-chu   sửa chữ máy nghe sai (Claude ghi cặp sai → đúng) trong lời đã nghe, ai-dung dựng phụ đề bằng lời đã sửa
     ai-dung      (lib\ai-dung.mjs) dựng dự án như giao diện + xuất video; dự án nằm trong danh sách Studio để khách mở sửa tiếp
     ai-soat      chụp 6 khung hình video vừa xuất + 1 ảnh ghép để Claude soát (chữ đủ dấu, không đè mặt / đè nhau, phụ đề khớp) trước khi giao
*/
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import * as AiEdit from './ai-edit.mjs';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '..'), MEDIA = path.join(APP, 'media');
const DungVideo = require('./dung-video.js');
const docJson = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); } catch { return d; } };

// ---- chép video khách đưa vào Studio (tên giữ nguyên, ký tự Windows cấm đổi thành _; trùng tên khác file thì thêm đuôi) ----
const DUOI_VIDEO = /\.(mp4|mov|m4v|webm|mkv|avi|3gp)$/i, DUOI_ANH = /\.(jpe?g|png|webp|gif|bmp)$/i;
const tenAnToan = n => path.basename(String(n)).normalize('NFC').replace(/[\\/:*?"<>|#%]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 150) || 'video.mp4';
// khách kéo cả thư mục: lấy mọi video / ảnh nằm ngay trong đó, xếp theo tên như người đọc (2 trước 10); đường dẫn kéo vào chat có thể kèm @ và dấu nháy
const xepTen = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' }).compare;
function moThuMuc(ds) {
  return ds.flatMap(p => {
    const src = path.resolve(String(p).trim().replace(/^@/, '').replace(/^["']|["']$/g, ''));
    if (!fs.existsSync(src) || !fs.statSync(src).isDirectory()) return [src];
    const con = fs.readdirSync(src).filter(n => !n.startsWith('.') && (DUOI_VIDEO.test(n) || DUOI_ANH.test(n))).sort(xepTen).map(n => path.join(src, n)).filter(f => fs.statSync(f).isFile());
    if (!con.length) throw new Error('Thư mục không có video / ảnh nào: ' + src);
    return con;
  });
}
export function nhap(ds, { log = () => {} } = {}) {
  fs.mkdirSync(MEDIA, { recursive: true });
  return [...new Set(moThuMuc(ds.filter(Boolean)).map(src => {
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) throw new Error('Không thấy file: ' + src);
    if (!DUOI_VIDEO.test(src) && !DUOI_ANH.test(src) && !/\.(mp3|wav|m4a|aac)$/i.test(src)) throw new Error('Studio chưa nhận loại file này: ' + path.basename(src));
    if (path.dirname(src).toLowerCase() === MEDIA.toLowerCase()) return path.basename(src);   // đã nằm trong Studio
    let ten = tenAnToan(src), dich = path.join(MEDIA, ten);
    if (fs.existsSync(dich) && fs.statSync(dich).size !== fs.statSync(src).size) {
      const e = path.extname(ten); ten = `${path.basename(ten, e)}-${Date.now().toString(36)}${e}`; dich = path.join(MEDIA, ten);
    }
    if (!fs.existsSync(dich)) fs.copyFileSync(src, dich);
    log('Đã đưa vào Studio:', ten);
    return ten;
  }))];
}

// ---- danh mục lựa chọn: y như runAiEdit trong index.html gửi lên /api/job/ai-edit ----
function kieuPhuDe() {
  try { const m = require('./kieu-phu-de.js'); const ds = Array.isArray(m) ? m : m.CAPTION_STYLES; if (Array.isArray(ds) && ds.length) return ds.map(c => c.name); } catch {}
  try {   // danh sách kiểu phụ đề hiện nằm trong index.html
    const t = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'), m = t.match(/const CAPTION_STYLES = \[([\s\S]*?)\n\];/);
    if (m) { const ds = [...m[1].matchAll(/name:\s*'([^']+)'/g)].map(x => x[1]); if (ds.length) return ds; }
  } catch {}
  return ['TikTok trắng', 'Nền đen', 'Khối vàng', 'Vui nhộn', 'Cao gầy', 'Hồng neon', 'Game', 'Thể thao'];
}
export function taoCatalog(opts = {}) {
  const F = DungVideo.FILTERS, TR = DungVideo.TRANSITIONS, E = DungVideo.EFFECTS, PK = DungVideo.SFX_PACKS;
  const FONTS = docJson(path.join(APP, 'fonts', 'fonts.json'), []);
  const sj = path.join(os.homedir(), '.claude', 'skills', 'video-phong-cach', 'phong-cach.json');
  const STYLE = docJson(fs.existsSync(sj) ? sj : path.join(APP, 'phong-cach.json'), { kieu_video: [], tong_cam_xuc: [], nganh_hang: [] });
  const manh = opts.muc_tieu !== 'thuong_hieu';
  let music = []; try { music = fs.readdirSync(MEDIA).filter(n => /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(n) && !/^giong-/.test(n)); } catch {}
  return {
    fonts: FONTS.map(f => f.name), filters: Object.keys(F), filterNames: Object.entries(F).map(([k, x]) => `${k}=${x[0]}`).join(', '),
    trans: Object.keys(TR).filter(k => k !== 'none'), transNames: Object.entries(TR).filter(([k]) => k !== 'none').map(([k, x]) => `${k}=${x}`).join(', '),
    fx: Object.keys(E), fxNames: Object.entries(E).map(([k, x]) => `${k}=${x[0]}`).join(', '),
    packs: Object.keys(PK), packNames: Object.entries(PK).map(([k, x]) => `${k || '""'}=${x[0]}`).join(', '),
    caps: kieuPhuDe(),
    fontsManh: manh ? FONTS.filter(f => /Khối đậm|Công nghệ/.test(f.group || '') || ['Bangers', 'Bungee', 'Coiny', 'Baloo 2', 'Lobster'].includes(f.name)).map(f => f.name).filter(n => !['Be Vietnam Pro', 'Lexend', 'Bai Jamjuree'].includes(n)) : [],
    capsManh: manh ? ['TikTok trắng', 'Khối vàng', 'Vui nhộn', 'Cao gầy', 'Hồng neon', 'Game', 'Thể thao'] : [],
    anims: Object.keys(DungVideo.ANIM_IN).filter(k => k !== 'none' && k !== 'typewriter'),
    kieu: STYLE.kieu_video.map(x => x.id), tong: STYLE.tong_cam_xuc.map(x => x.id), music,
    nganh: STYLE.nganh_hang.map(x => x.id), nganhNames: STYLE.nganh_hang.map(x => `${x.id}=${x.ten}`).join(', ')
  };
}
// danh sách clip như giao diện gửi (tên trong app\media hoặc {name, in, out}): loại, độ dài, có tiếng, cỡ khung
export function lamFiles(ds, probe) {
  return (ds || []).map(x => {
    const name = path.basename(String(typeof x === 'string' ? x : x.name)), kind = DUOI_VIDEO.test(name) ? 'video' : DUOI_ANH.test(name) ? 'image' : 'audio';
    if (!fs.existsSync(path.join(MEDIA, name))) throw new Error('Studio chưa có file: ' + name + ' (chạy ai-nhap trước)');
    let p = {}; if (kind !== 'audio') try { p = probe(path.join(MEDIA, name)) || {}; } catch {}
    const dur = kind === 'video' ? +(p.duration || 0) : 0;
    return Object.assign({ name, kind, in: 0, out: kind === 'video' ? +dur.toFixed(2) : 0, duration: dur, hasAudio: !!(kind === 'video' && p.hasAudio), w: p.w || 0, h: p.h || 0 },
      typeof x === 'object' ? { in: +x.in || 0, out: +x.out || +dur.toFixed(2) } : {});
  }).filter(f => f.kind !== 'audio');
}

// ---- kiểm kế hoạch Claude viết theo đúng mẫu JSON của AI Claude edit: trả danh sách chỗ sai (rỗng = đúng) ----
export function kiemMau(v, s, duong = '', loi = []) {
  if (!s || typeof s !== 'object') return loi;
  const ten = duong || 'kế hoạch';
  if (s.anyOf) { if (!s.anyOf.some(b => !kiemMau(v, b, duong, []).length)) loi.push(`${ten}: sai kiểu`); return loi; }
  const t = Array.isArray(s.type) ? s.type : s.type ? [s.type] : [];
  const kieu = v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'number' ? (Number.isInteger(v) ? 'integer' : 'number') : typeof v;
  if (t.length && !t.includes(kieu) && !(kieu === 'integer' && t.includes('number'))) { loi.push(`${ten}: cần ${t.join('/')} (đang là ${kieu})`); return loi; }
  if (Array.isArray(s.enum) && !s.enum.includes(v))
    loi.push(`${ten}: "${String(v).slice(0, 40)}" không có trong danh sách cho phép (${s.enum.slice(0, 15).map(x => JSON.stringify(x)).join(', ')}${s.enum.length > 15 ? ', …' : ''})`);
  const con = k => `${duong ? duong + '.' : ''}${k}`;
  if (kieu === 'object' && s.properties) {
    for (const k of s.required || []) if (!(k in v)) loi.push(`${con(k)}: thiếu`);
    for (const [k, sk] of Object.entries(s.properties)) if (k in v) kiemMau(v[k], sk, con(k), loi);
    if (s.additionalProperties === false) for (const k of Object.keys(v)) if (!(k in s.properties)) loi.push(`${con(k)}: mục lạ, bỏ đi`);
  }
  if (kieu === 'array' && s.items) v.forEach((x, i) => kiemMau(x, s.items, `${ten}[${i}]`, loi));
  return loi;
}

/* ai-chuan-bi: vao = {files:[tên trong media | {name, in, out}], info:{nganhId, nganhGoc, nganh, sanPham, shop, giaMoi}, opts:{muc_tieu, giong,
   muc_hieu_ung, do_dai, yeu_cau, tu_dong, giong_chon, kieu_chon, co_nhac}}. Chạy AiEdit.chay tới đúng lúc hỏi AI rồi dừng, ghi vào raDir:
   he-thong.txt (system prompt có sổ tay), yeu-cau.txt (lời nhắc, đường dẫn khung hình đã đổi sang raDir\khung), mau.json (mẫu JSON kế hoạch),
   khung\*.jpg, vao.json (đầu vào cho ai-chot / ai-dung, đã ghim bộ phong cách vừa bốc), boi-canh.json */
const DUNG = Symbol('dung');
// giữ tiếng gốc: lõi chỉ tự nghe khi lời thoại để tự động; giao diện thì nghe trước tối đa 4 clip có tiếng rồi gửi lời kèm mốc [giây] → làm y vậy
async function loiNoiNhuGiaoDien(files, d) {
  const say = d.log || (() => {}), dong = [];
  for (const [f, i] of files.map((f, i) => [f, i]).filter(([f]) => f.kind === 'video' && f.hasAudio).slice(0, 4)) {
    say(`🎙 Nghe lời nói clip ${i + 1}: ${f.name}`);
    let w = []; try { w = (await d.nghe(path.join(d.mediaDir || MEDIA, f.name), null)) || []; } catch (e) { say('⚠ Chưa nghe được clip này: ' + e.message); }
    if (!w.length) continue;
    let s = `Clip ${i + 1}:`, moc = -99;
    w.forEach(x => { if (x.t0 - moc >= 4) { s += ` [${x.t0.toFixed(1)}s]`; moc = x.t0; } s += ' ' + x.text; });
    dong.push(s);
  }
  return dong.join('\n').trim();
}
export async function chuanBi(vao, raDir, d) {
  const o = Object.assign({ muc_tieu: 'ban_hang', giong: '', muc_hieu_ung: 'vua_phai', do_dai: 0, yeu_cau: '', co_nhac: true }, vao.opts || {});
  const q = { files: lamFiles(vao.files, d.probe), info: Object.assign({}, vao.info || {}), opts: o, loi_noi: vao.loi_noi || '', chu_san: [],
    catalog: vao.catalog || taoCatalog(o), phong_cach: vao.phong_cach || '' };
  if (!q.files.length) throw new Error('Chưa có video / ảnh nào để edit');
  if (!q.loi_noi && o.giong === 'goc' && d.nghe) q.loi_noi = await loiNoiNhuGiaoDien(q.files, d);
  const khung = path.join(raDir, 'khung');
  fs.rmSync(khung, { recursive: true, force: true }); fs.mkdirSync(khung, { recursive: true });
  let boi = null;
  const hoi = async ({ sys, user, sch, imgs, ctx }) => {
    const doi = {};
    for (const x of imgs || []) { const dich = path.join(khung, path.basename(x.file)); fs.copyFileSync(x.file, dich); doi[x.file] = dich; }
    let u = String(user || ''); for (const [a, b] of Object.entries(doi)) u = u.split(a).join(b);
    fs.writeFileSync(path.join(raDir, 'he-thong.txt'), String(sys || ''));
    fs.writeFileSync(path.join(raDir, 'yeu-cau.txt'), u);
    fs.writeFileSync(path.join(raDir, 'mau.json'), JSON.stringify(sch, null, 1));
    const c = ctx || {}, bo = c.bo || null, td = c.td || null;
    boi = { bo_phong_cach: bo ? { id: bo.id, ten: bo.ten, mo_ta: bo.mo_ta } : null, so_clip: q.files.length,
      khung: (imgs || []).map(x => ({ clip: x.clip, file: doi[x.file] })),
      loi_thoai_tu_dong: td ? { co_loi_thoai: !!td.co, so_clip_thoai: td.so_clip_thoai, so_clip: td.so_clip, so_tu: td.so_tu } : null };
    // ai-chot / ai-dung dùng lại đúng bộ này; bo_tu_chon = máy tự bốc (khách không chọn bộ) nên ai-chot vẫn đổi bộ không hợp ngành Claude nhận ra
    if (bo) q.opts = Object.assign({}, q.opts, { bo_phong_cach: bo.id, bo_tu_chon: !o.bo_phong_cach || !!o.bo_tu_chon });
    throw DUNG;
  };
  try { await AiEdit.chay(q, Object.assign({}, d, { hoi })); }
  catch (e) { if (e !== DUNG) throw e; }
  if (!boi) throw new Error('Chưa soạn được lời nhắc cho Claude');
  fs.writeFileSync(path.join(raDir, 'vao.json'), JSON.stringify(q));
  fs.writeFileSync(path.join(raDir, 'boi-canh.json'), JSON.stringify(boi, null, 1));
  return Object.assign({ ok: true, thu_muc: raDir, he_thong: path.join(raDir, 'he-thong.txt'), yeu_cau: path.join(raDir, 'yeu-cau.txt'),
    mau: path.join(raDir, 'mau.json'), vao: path.join(raDir, 'vao.json') }, boi);
}

/* ai-doi-thu: soi video đối thủ thật bằng doi-thu.mjs (cùng bộ soi của 🧠 Trợ Lý AI Edit): tự tìm YouTube Shorts theo từ khoá, link khách dán
   (YouTube / Facebook / Instagram…; TikTok chặn tải tự động), file video đối thủ khách lưu về máy (chép tạm vào build\hoc-link-nhap, xem xong xoá).
   vao = {tu_khoa, link: [] | chuỗi nhiều dòng, file: [đường dẫn trên máy], tim: true}
   -> {tu_khoa, nen_tim, co_view, top[], mau[], bo_qua[]} | null (không có nguồn nào); mau = video đã xem kỹ: so_canh, giay_moi_canh, mo_dau (câu mở đầu nghe được) */
export async function doiThu(vao, d) {
  const DT = await import('./doi-thu.mjs'), build = d.buildDir || path.join(APP, 'build'), say = d.log || (() => {});
  const nhapDir = path.join(build, 'hoc-link-nhap'), tam = `skill-${Date.now().toString(36)}`, tep = [];
  for (const f of (Array.isArray(vao.file) ? vao.file : vao.file ? [vao.file] : []).filter(Boolean)) {
    const src = path.resolve(String(f).trim().replace(/^@/, '').replace(/^["']|["']$/g, ''));
    if (!fs.existsSync(src) || !fs.statSync(src).isFile()) { say('⚠ Không thấy file video đối thủ: ' + src); continue; }
    const ten = tenAnToan(src);
    fs.mkdirSync(path.join(nhapDir, tam), { recursive: true }); fs.copyFileSync(src, path.join(nhapDir, tam, ten)); tep.push(`${tam}/${ten}`);
  }
  fs.mkdirSync(build, { recursive: true });
  const dir = fs.mkdtempSync(path.join(build, 'doi-thu-'));
  try {
    return await DT.soi({ tuKhoa: String(vao.tu_khoa || ''), tim: vao.tim !== false, nen: vao.nen, link: vao.link, tep, python: d.python, ffmpeg: d.ffmpeg, nghe: d.nghe,
      dir, mediaDir: d.mediaDir || MEDIA, nhapDir, say });
  } finally {
    for (const x of [dir, path.join(nhapDir, tam)]) try { fs.rmSync(x, { recursive: true, force: true }); } catch {}
  }
}

/* ai-chot: kế hoạch Claude trong chat viết → qua đúng bước chuẩn hoá của AiEdit.chay (y như kế hoạch AI Claude edit trả về).
   Sai mẫu thì báo từng chỗ (Claude sửa rồi chạy lại); bước che / làm mờ (nếu khách yêu cầu) vẫn hỏi Claude Code trên máy như Studio */
export async function chot(q, keHoach, d) {
  const hoi = async ({ sch }) => {
    const loi = kiemMau(keHoach, sch);
    if (loi.length) throw Object.assign(new Error(`Kế hoạch chưa đúng mẫu (${loi.length} chỗ), sửa rồi chạy lại ai-chot:\n- ` + loi.slice(0, 25).join('\n- ')), { loai: 'mau' });
    return JSON.parse(JSON.stringify(keHoach));
  };
  return AiEdit.chay(q, Object.assign({}, d, { hoi }));
}

/* ai-sua-chu: sửa chữ máy nghe sai trước khi dựng phụ đề (sổ tay edit: "sửa chữ máy nghe sai trước khi dùng"; thử 19/11: phụ đề ra "full nửa thác"
   thay vì "full nội thất"). Claude trong chat đọc lời nói ở yeu-cau.txt, ghi sua = [{sai, dung}] (chỉ chỗ sai rõ theo hình + ngữ cảnh).
   Nghe các clip có tiếng (đã nhớ thì lấy ngay), thay cụm từ trong lời đã nghe: cụm mới chia đều khoảng thời gian của cụm cũ, giữ dấu câu cuối cụm,
   rồi gắn vào q.transcripts (ai-dung dựng phụ đề bằng lời này, không nghe lại). -> {ok, da_sua: [{sai, dung, so_lan}], khong_thay: [sai…]} */
const chuanTu = s => String(s || '').normalize('NFC').toLowerCase().replace(/[.,!?;:"“”'‘’…()\[\]]+/g, '').trim();
export function thayCum(words, sai, dung) {
  const a = String(sai || '').normalize('NFC').split(/\s+/).map(chuanTu).filter(Boolean), b = String(dung || '').normalize('NFC').trim().split(/\s+/).filter(Boolean);
  if (!a.length || !b.length) return 0;
  let n = 0;
  for (let i = 0; i + a.length <= words.length; i++) {
    if (!a.every((t, k) => chuanTu(words[i + k].text) === t)) continue;
    const dau = words[i], cuoi = words[i + a.length - 1], t0 = +dau.t0 || 0, t1 = Math.max(t0, +cuoi.t1 || t0), buoc = (t1 - t0) / b.length;
    const hoa = /^\p{Lu}/u.test(String(dau.text).trim()), duoi = (String(cuoi.text).match(/[.,!?;:…]+$/) || [''])[0];
    const moi = b.map((t, k) => ({ t0: +(t0 + buoc * k).toFixed(3), t1: +(t0 + buoc * (k + 1)).toFixed(3),
      text: (k === 0 && hoa ? t.charAt(0).toUpperCase() + t.slice(1) : t) + (k === b.length - 1 ? duoi : '') }));
    words.splice(i, a.length, ...moi); i += moi.length - 1; n++;
  }
  return n;
}
export async function suaChu(q, ds, d) {
  const sua = (Array.isArray(ds) ? ds : ds && Array.isArray(ds.sua) ? ds.sua : []).filter(x => x && String(x.sai || '').trim() && String(x.dung || '').trim());
  const tx = Object.assign({}, q.transcripts || {}), say = d.log || (() => {});
  for (const f of (q.files || []).filter(f => f && f.kind === 'video' && f.hasAudio)) {
    if (!Array.isArray(tx[f.name])) try { tx[f.name] = ((await d.nghe(path.join(d.mediaDir || MEDIA, path.basename(f.name)), null)) || []).map(w => ({ t0: w.t0, t1: w.t1, text: w.text })); }
      catch (e) { say('⚠ Chưa nghe được clip này: ' + e.message); }
  }
  const da_sua = [], khong_thay = [];
  for (const x of sua) {
    const so_lan = Object.values(tx).reduce((s, w) => s + (Array.isArray(w) ? thayCum(w, x.sai, x.dung) : 0), 0);
    if (so_lan) { da_sua.push({ sai: x.sai, dung: x.dung, so_lan }); say(`✏ Sửa phụ đề: "${x.sai}" → "${x.dung}" (${so_lan} chỗ)`); } else khong_thay.push(x.sai);
  }
  q.transcripts = tx;
  return { ok: true, da_sua, khong_thay };
}

/* ai-soat: 6 khung hình của video vừa xuất (giây 1,2 = hook, 4 mốc giữa, 1,2 giây cuối = nút kêu gọi) cỡ 360 px + ảnh ghép 3×2 soat.jpg,
   để Claude xem 1 lần trước khi giao: chữ đủ dấu, không đè mặt, không đè nhau, phụ đề khớp lời. -> {giay, luoi, khung: [{giay, file}]} */
export function soat(video, raDir, d) {
  const dai = +((d.probe(video) || {}).duration) || 0;
  if (!(dai > 0)) throw new Error('Không đọc được video: ' + video);
  fs.mkdirSync(raDir, { recursive: true });
  const dau = Math.min(1.2, dai / 4), cuoi = Math.max(dau, dai - 1.2), khung = [];
  for (let i = 0; i < 6; i++) {
    const giay = +(dau + (cuoi - dau) * i / 5).toFixed(2), file = path.join(raDir, `soat-${i + 1}.jpg`);
    fs.rmSync(file, { force: true });
    spawnSync(d.ffmpeg, ['-v', 'error', '-y', '-ss', String(giay), '-i', video, '-frames:v', '1', '-vf', 'scale=360:640:force_original_aspect_ratio=decrease,pad=360:640:-1:-1', file], { windowsHide: true });
    if (fs.existsSync(file)) khung.push({ giay, file });
  }
  const luoi = path.join(raDir, 'soat.jpg');
  fs.rmSync(luoi, { force: true });
  if (khung.length === 6) spawnSync(d.ffmpeg, ['-v', 'error', '-y', ...khung.flatMap(k => ['-i', k.file]), '-filter_complex',
    'xstack=inputs=6:layout=0_0|w0_0|w0+w1_0|0_h0|w0_h0|w0+w1_h0', luoi], { windowsHide: true });
  return { giay: +dai.toFixed(2), luoi: fs.existsSync(luoi) ? luoi : '', khung };
}
