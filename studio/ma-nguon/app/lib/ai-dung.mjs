/* 🔥 Dựng video theo kế hoạch AI edit, không cần giao diện (skill Dinh Hung Luu:Claude trong khung chat là bộ não, Dinh Hung Luu trên máy khách dựng).
   Cùng 1 bản dựng với nút 🔥 AI Claude edit của Studio (lib/dung-ke-hoach.js); ở đây chỉ làm phần đụng tới máy bằng node:
   nghe lời (Whisper), chấm điểm khung hình (ffmpeg → khung xám 48×86, cùng cách tính với Studio), giọng đọc AI, lấy nhạc kho, dò nhịp, dò mặt.
   Gọi từ lệnh `tao-video ai-dung` (tao-video.mjs đưa các hàm máy vào qua may, tránh nạp vòng). */
import { createRequire } from 'module';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const DungKeHoach = require('./dung-ke-hoach.js');
const TranhMat = require('./tranh-mat.js');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..');
const docJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return d; } };

/* 📁 thư mục xuất như nút ⬇ Xuất video: cai-dat.json xuat_thu_muc (không còn / không ghi được thì về app\xuat) */
export function thuMucXuat(app = APP) {
  const chon = String(docJson(path.join(app, 'cai-dat.json'), {}).xuat_thu_muc || '').trim(), mac = path.join(app, 'xuat');
  const ghiDuoc = d => { try { if (!fs.statSync(d).isDirectory()) return false; const f = path.join(d, `.atd-thu-ghi-${process.pid}`); fs.writeFileSync(f, ''); fs.rmSync(f, { force: true }); return true; } catch { return false; } };
  return chon && ghiDuoc(chon) ? chon : mac;
}
const p2 = x => String(x).padStart(2, '0');
export const nhanGio = (d = new Date()) => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
// tên file mp4 dễ đọc: bỏ dấu tiếng Việt (đ → d), khoảng trắng / ký tự lạ → '-'
export const tenTep = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .replace(/[^\w-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'video';
export const maDuAnMoi =() => `da-${nhanGio()}-${Math.floor(Math.random() * 1000)}`;   // cùng dạng newProjId() của server.mjs

/* q = vao.json (cùng body gửi /api/job/ai-edit: files, info, opts, phong_cach; thêm tuỳ chọn nhac_chon, transcripts, khung, giu_im_dau)
   plan = kế hoạch đã chuẩn hoá. may = {ffmpeg, mediaDir, transcribe, speak, probe, coVaMat, voices, styleData, fonts, log}
   Trả {model (dự án Studio, ghi được vào app\du-an), kq (kết quả DungKeHoach.dung)} */
export async function dungKeHoach({ plan, q }, may) {
  const log = may.log || (() => {}), MEDIA = may.mediaDir;
  const info0 = q.info || {}, opts = Object.assign({}, q.opts || {});
  const info = { shop: info0.shop || '', sanPham: info0.sanPham || '', giaMoi: info0.giaMoi || '' };
  // thông tin file trong media (thời lượng, cỡ, có tiếng): lấy theo vao.json, thiếu thì đo
  const TT = new Map();
  const thongTin = n => {
    if (!n) return {};
    if (!TT.has(n)) { let p = {}; try { p = may.probe(path.join(MEDIA, path.basename(n))); } catch {} TT.set(n, { duration: p.duration || 0, w: p.w || 0, h: p.h || 0, hasAudio: !!p.hasAudio }); }
    return TT.get(n);
  };
  const files = (q.files || []).map(f => {
    const o = Object.assign({}, f), k = o.kind || (/\.(jpe?g|png|webp|gif|bmp)$/i.test(o.name) ? 'image' : 'video');
    o.kind = k;
    if (k === 'video' && (!(o.duration > 0) || o.hasAudio == null || !o.w)) { const t = thongTin(o.name); if (!(o.duration > 0)) o.duration = t.duration; if (o.hasAudio == null) o.hasAudio = t.hasAudio; if (!o.w) { o.w = t.w; o.h = t.h; } }
    if (k === 'image' && !o.w) { const t = thongTin(o.name); o.w = t.w; o.h = t.h; }
    if (o.in == null) o.in = 0; if (!(o.out > 0)) o.out = o.duration || 0;
    TT.set(o.name, { duration: o.duration || 0, w: o.w || 0, h: o.h || 0, hasAudio: !!o.hasAudio });
    return o;
  });
  if (!files.length) throw new Error('Chưa có clip nào để dựng (vao.json files trống)');
  const thieu = files.filter(f => !fs.existsSync(path.join(MEDIA, path.basename(f.name))));
  if (thieu.length) throw new Error('Không thấy clip trong thư viện Dinh Hung Luu: ' + thieu.map(f => f.name).join(', '));

  // 🔎 chấm điểm đoạn hay: khung xám 48×86 giữa từng khúc (cùng mốc giây với Studio: t + bước/2), cùng công thức lib/dung-ke-hoach.js
  const DIEM = new Map(), W = DungKeHoach.DIEM_W, H = DungKeHoach.DIEM_H;
  const chamDiem = (m, cb) => {
    const key = m.name + '|' + m.duration; if (DIEM.has(key)) return DIEM.get(key);
    const dur = m.duration || 1, step = DungKeHoach.diemBuoc(dur), can = Math.ceil(dur / step - 1e-9);
    const r = spawnSync(may.ffmpeg, ['-v', 'error', '-ss', String(+(step / 2).toFixed(3)), '-i', path.join(MEDIA, path.basename(m.name)),
      '-vf', `fps=1/${step},scale=${W}:${H}:flags=bilinear,format=gray`, '-frames:v', String(can), '-f', 'rawvideo', 'pipe:1'], { maxBuffer: 256 * 1024 * 1024 });
    const buf = r.stdout || Buffer.alloc(0), n = Math.floor(buf.length / (W * H));
    if (!n) throw new Error('Không đọc được khung hình ' + m.name);
    const raw = []; let prev = null;
    for (let i = 0; i < can; i++) {
      const k = Math.min(i, n - 1), g = new Float32Array(W * H);
      for (let j = 0; j < g.length; j++) g[j] = buf[k * W * H + j];
      raw.push(DungKeHoach.thongSoKhung(g, prev, W, H)); prev = g;
      if (cb) cb(Math.min(1, (i * step) / dur));
    }
    const kq = { step: +step.toFixed(3), v: DungKeHoach.diemTuThongSo(raw) };
    DIEM.set(key, kq); return kq;
  };
  // 🎵 nhạc như dungNhac() của Studio: 'auto' = bài kho miễn phí bản quyền cùng tông (kho trống: không có), 'kho:<file>' = bài kho đó, khác = tên file trong media
  const nhac = async (val, tong) => {
    if (!val) return { file: '', credit: '' };
    const kho = path.join(APP, 'nhac', 'kho'), ds = docJson(path.join(kho, 'danh-sach.json'), []).filter(x => x && x.file && fs.existsSync(path.join(kho, x.file)));
    let bai = null;
    if (val === 'auto') { const cung = ds.filter(x => x.tong === tong), pool = cung.length ? cung : ds; if (!pool.length) return { file: '', credit: '' }; bai = pool[Math.floor(Math.random() * pool.length)]; }
    else if (val.startsWith('kho:')) bai = ds.find(x => x.file === val.slice(4));
    else return { file: val, credit: '' };
    if (!bai) return { file: '', credit: '' };
    const ten = 'nhac-' + path.basename(bai.file), dst = path.join(MEDIA, ten);
    if (!fs.existsSync(dst)) fs.copyFileSync(path.join(kho, bai.file), dst);
    return { file: ten, credit: bai.ghi_cong || '' };
  };
  // 🎵 dò nhịp: giải mã nhạc ra 44,1 kHz 1 kênh (Studio giải mã 44,1 kHz cộng các kênh: chỉ khác hệ số, nhịp như nhau)
  const nhip = async mus => {
    const r = spawnSync(may.ffmpeg, ['-v', 'error', '-i', path.join(MEDIA, path.basename(mus.file)), '-ac', '1', '-ar', '44100', '-f', 'f32le', 'pipe:1'], { maxBuffer: 1024 * 1024 * 1024 });
    const b = r.stdout || Buffer.alloc(0); if (b.length < 4 * 44100) throw new Error('Không đọc được nhạc');
    const a = new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4));
    return DungKeHoach.nhipTuMau([a], 44100, mus);
  };
  const tranhMat = async model => {
    const ds = [...new Set(model.clips.filter(c => c.file && c.type !== 'color').map(c => c.file))];
    if (!ds.length) return TranhMat.khongDe(model);
    log('🙂 Dò khuôn mặt, đặt chữ không đè mặt, không đè nhau');
    try { return TranhMat.apply(model, may.coVaMat(ds)); } catch (e) { log('Dò mặt lỗi:', e.message); return TranhMat.khongDe(model); }
  };
  const td = {
    buoc: (k, t, p) => log(t + (p && p.buoc ? ' · ' + p.buoc : '')),
    dang: n => log('  ' + n),
    tatCa() {}, thuTu() {}, viec() {}, clip() {}, xong() {},
  };
  let V = { giong: [], kieu_doc: [] }; try { V = may.voices(); } catch {}
  const voice = opts.giong_chon || '', style = opts.kieu_chon || '';
  const nhacChon = q.nhac_chon != null ? q.nhac_chon : opts.co_nhac === false ? '' : 'auto';
  const kq = await DungKeHoach.dung({ plan, files, info, opts, nganhChon: info0.nganhId || '', voice, style, nhacChon, tuDong: !!opts.tu_dong,
    transcripts: Object.assign({}, q.transcripts || {}), khung: q.khung, giuImDau: !!q.giu_im_dau, nhacDangCo: '', data: may.styleData(), fonts: may.fonts(), voices: V, soGoiY: 6,
    thongTin, td,
    io: { nghe: (m, cb) => {
      try { return may.transcribe(path.join(MEDIA, path.basename(m.name)), p => cb(((p && p.pct) || 0) / 100, p && p.buoc)); }
      catch (error) { log('Chưa chép được lời của ' + m.name + ':', error.message); return []; }
    }, chamDiem, coDiem: m => DIEM.has(m.name + '|' + m.duration),
      giong: async (text, v, s) => may.speak(text, v, s, path.join(MEDIA, `giong-${Date.now()}.wav`)), nhac, nhip, tranhMat } });
  const { model, voiceover, giongDung, kieuDung, mucHu, nganh, doi } = kq;
  // dự án như Studio ghi sau 🔥 AI Claude edit (commit 'ai edit'): media của dự án, lựa chọn để ✏️ Sửa lại thấy đủ, nội dung AI soạn, nguồn edit 'claude'
  if (info.sanPham) model.name = String(info.sanPham).slice(0, 80);
  model.media = [...new Set([...files.map(f => f.name), ...Object.values(doi || {})])];
  model.aiForm = Object.assign({}, opts, { giong: opts.giong, nganh_hang: nganh, san_pham: info.sanPham, shop: info.shop, gia: info.giaMoi,
    giong_doc: voiceover ? giongDung : '', giong_kieu: voiceover ? kieuDung : '', nhac_chon: nhacChon, clips: files.map(f => [f.name, true]), phong_cach: q.phong_cach || '',
    tu_dong: !!opts.tu_dong, nguon: files.map(f => ({ name: f.name, in: f.in || 0, out: f.out || f.duration || 0 })), doi_thu: true, e27: false, gpt: false,
    giong_khach: voice, kieu_khach: style, giong_ai: voiceover && !voice ? giongDung : '', kieu_ai: voiceover && !style ? kieuDung : '', muc_hieu_ung: opts.tu_dong ? mucHu : opts.muc_hieu_ung });
  model.aiPlanNoiDung = { hook: plan.hook || '', loi_doc: voiceover ? plan.loi_doc || '' : '', cta: plan.cta || '', loi_ich: (plan.loi_ich || []).filter(Boolean), caption: plan.caption || '',
    tong: plan.tong_cam_xuc || '', kieu_video: plan.kieu_video || '' };
  model.aiChon = DungKeHoach.chonHienTai(model);
  model.nguonEdit = 'claude';
  model.nguonSkill = 'atd-studio';   // dự án do skill Dinh Hung Luu (Claude trong khung chat) dựng
  return { model, kq };
}
