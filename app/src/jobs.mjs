// Danh sách file nhận được + hàng đợi xử lý (AI) + hàng đợi đăng (mỗi nền tảng 1 luồng) + lịch hẹn giờ đăng.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import { DU_LIEU, caiDat, luuCaiDat, docJson, ghiJson } from './config.mjs';
import { tuyChonCua, lamSachTuyChon, dsPhat } from './publish-options.mjs';
import { thongBaoMay } from './desktop-notifications.mjs';
export { tuyChonCua };
import * as XL from './media.mjs';
import * as TVB from './cover-library.mjs';
import * as AI from './ai.mjs';
import { editAndExport, studioProject } from './studio-integration.mjs';
import * as DANG from './publisher.mjs';
import * as CB from './browser-automation.mjs';
import * as LICH from './schedule.mjs';
import * as KENH from './channels.mjs';

import { LoiKetNoi } from './connections.mjs';
import * as HS from './profiles.mjs';
import * as SOAT from './content-policy.mjs';

const FILE = path.join(DU_LIEU, 'viec.json');
const THU_MUC_VIEC = path.join(DU_LIEU, 'viec');
// Nội dung (tiêu đề, hook, mô tả, hashtag) viết theo NỀN TẢNG; còn đăng / hẹn giờ tính theo KÊNH của hồ sơ
// (job.nen_tang và job.dang lấy mã kênh làm khóa; 3 kênh có từ bản cũ có mã trùng tên nền tảng).
export const NEN_TANG = HS.NEN_TANG;
const TEN_NT = HS.TEN_NT;
const ntCua = HS.ntCua;
const kenhCuaViec = (job) => HS.cua(job.ho_so).kenh;
// Kênh được tick sẵn cho 1 video: theo lựa chọn gửi kèm (theo mã kênh, hoặc theo nền tảng từ trang bản cũ),
// không gửi kèm thì theo Cài đặt › Đăng bài. tat = true: không tick kênh nào.
function nenTangMoi(hs, chon, tat = false) {
  const md = caiDat().nen_tang_mac_dinh || {};
  const mdShop = hs.nen_tang_md || null; // mặc định riêng của shop (lưu khi chủ shop đổi tích ở thẻ video)
  const co = chon && typeof chon === 'object';
  // Kênh chưa kết nối (vd Shopee) không bao giờ bật sẵn: ô tích bị khóa nên khách không bỏ tích được, video lại báo thiếu kênh
  return Object.fromEntries(
    hs.kenh.map((k) => [
      k.id,
      !tat &&
        Boolean(
          co ? (chon[k.id] ?? chon[k.nt]) : mdShop && k.id in mdShop ? mdShop[k.id] : md[k.nt],
        ) &&
        (co || HS.daKetNoi(k.id)),
    ]),
  );
}
// Kênh hồ sơ đang dùng (tick sẵn khi có video mới): thẻ Máy này chưa đăng nhập + cờ kênh gửi máy chủ chỉ xét các kênh này
export const kenhTichSan = (hs) => nenTangMoi(hs);
const SAU_AI = ['cho-duyet', 'dang-ngay', 'len-lich'];
const PHUT = 60000;
let DS = docJson(FILE, []);
let henLuu = null;

function luu() {
  if (henLuu) return;
  henLuu = setTimeout(() => {
    henLuu = null;
    ghiJson(FILE, DS.slice(0, 2000));
  }, 300);
}
// Video gần nhất (đã có file + nội dung AI) của hồ sơ chứa kênh này: dùng để chạy thử chuột bay
export function videoMauChoKenh(kid) {
  const hs = HS.tatCaKenh().find((k) => k.id === kid)?.ho_so;
  return (
    [...DS]
      .reverse()
      .find(
        (j) =>
          j.loai === 'video' &&
          j.file &&
          fs.existsSync(j.file) &&
          j.noi_dung &&
          (j.ho_so || HS.hoSoCu().id) === hs,
      ) || null
  );
}

// Sản phẩm kênh này từng ghim vào video (mới nhất trước): để chọn nhanh khi ghim lại (TikTok không có cổng đọc giỏ hàng)
export function sanPhamDaGhim(kid, tuKhoa = '') {
  const tk = String(tuKhoa || '')
    .trim()
    .toLowerCase();
  const out = [];
  for (let i = DS.length - 1; i >= 0 && out.length < 50; i--) {
    for (const sp of DS[i].tuy_chon?.[kid]?.san_pham || []) {
      if (out.some((x) => x.id === sp.id)) continue;
      if (tk && !`${sp.id} ${sp.ten}`.toLowerCase().includes(tk)) continue;
      out.push(sp);
    }
  }
  return out;
}

// Thanh % lúc xử lý: mỗi bước chiếm 1 khoảng; trong bước, % tăng dần theo thời gian (chậm dần, không bao giờ tự đầy)
// vì không biết trước nghe lời nói / AI viết mất bao lâu. t = số giây thường mất của bước đó.
const KHOANG_BUOC = [
  [/^Đưa clip/, 2, 7, 12],
  [/^AI (ChatGPT|Claude) đang phân tích clip/, 7, 32, 60],
  [/^Đang dựng timeline/, 32, 46, 40],
  [/^Đang xuất MP4/, 46, 62, 75],
  [/^Đưa MP4 về thư viện đăng/, 62, 65, 10],
  [/^Đọc video/, 0, 5, 3],
  [/^Tạo ảnh bìa/, 5, 10, 3],
  [/^Cắt khung/, 10, 20, 6],
  [/^Tách tiếng/, 20, 26, 6],
  [/^Nghe lời nói/, 26, 55, 40],
  [/^AI /, 55, 98, 45],
];
export function tienDo(job) {
  if (job.trang_thai !== 'dang-xu-ly') return 0;
  const k = KHOANG_BUOC.find(([re]) => re.test(job.buoc || ''));
  if (!k) return 2;
  const [, tu, den, t] = k;
  let giay = t;
  if (/^Nghe lời nói/.test(job.buoc))
    giay = Math.max(15, Math.min(240, (job.thong_tin?.giay || 60) * 0.6));
  const qua = Math.max(0, (Date.now() - (job.buoc_luc || Date.now())) / 1000);
  const pct = tu + (den - tu) * (1 - Math.exp(-qua / giay));
  return Math.round(job.studio?.xong ? 65 + pct * 0.35 : pct);
}

// Đang có việc không nên cắt ngang (nhận file, AI xử lý, đăng bài): tự nâng cấp chờ xong mới làm
// File gửi dở mà 3 phút không nhận thêm byte nào (điện thoại đã tắt trang, gửi hỏng...) thì không tính là đang bận,
// kẻo 1 file bỏ dở chặn tự nâng cấp mãi
// Lúc nhận byte gần nhất của file đang gửi (giờ sửa file tạm + các phần đang ghi), chưa nhận gì thì lúc tạo
// Tiến độ đăng từng kênh (lấy từ Trung tâm chỉ huy): { kid: { chu: bước đang làm, pt: % theo 7 chặng, cho: còn xếp hàng } }
const CHANG_DANG = [
  /mở trang/i,
  /chọn video|tải video|tải xong/i,
  /viết|tiêu đề|mô tả|chú thích/i,
  /ảnh bìa|hình thu nhỏ/i,
  /tùy chọn|chế độ|trẻ em|bước/i,
  /bấm đăng|xuất bản/i,
  /lấy link|đã đăng xong|chạy thử xong/i,
];
function dangTien(job) {
  const ra = {};
  let ds = [];
  try {
    ds = CB.chiHuy().viec || [];
  } catch {
    return ra;
  }
  for (const v of ds) {
    if (v.job_id !== job.id || !['cho', 'dang'].includes(v.trang_thai)) continue;
    let chang = -1;
    for (const b of v.buoc || [])
      CHANG_DANG.forEach((re, i) => {
        if (i > chang && re.test(b.chu || '')) chang = i;
      });
    const cuoi = (v.buoc || []).slice(-1)[0];
    ra[v.kid] = {
      chu: v.trang_thai === 'cho' ? 'Chờ tới lượt' : cuoi?.chu || 'Đang mở trang đăng',
      pt: v.trang_thai === 'cho' ? 0 : Math.round(((chang + 1) / CHANG_DANG.length) * 95),
      cho: v.trang_thai === 'cho',
    };
  }
  return ra;
}
export function lanCuoiNhan(j) {
  let moiNhat = j.tao_luc || 0;
  if (!j.file_tam) return moiNhat;
  try {
    moiNhat = Math.max(moiNhat, fs.statSync(j.file_tam).mtimeMs);
  } catch {
    /* chưa có */
  }
  try {
    const goc = path.basename(j.file_tam) + '.p';
    for (const x of fs.readdirSync(path.dirname(j.file_tam)))
      if (x.startsWith(goc))
        moiNhat = Math.max(moiNhat, fs.statSync(path.join(path.dirname(j.file_tam), x)).mtimeMs);
  } catch {
    /* thư mục không còn */
  }
  return Math.round(moiNhat);
}
export function dangNhanThat(j) {
  if (j.trang_thai !== 'dang-tai' || j.tam_dung) return false;
  return Date.now() - lanCuoiNhan(j) < 3 * 60e3;
}
function dangXuLyViec(job) {
  return (
    job.trang_thai === 'dang-xu-ly' ||
    (job.trang_thai === 'cho-xu-ly' && (!job.studio || job.studio.xong || studioReady(job, false)))
  );
}

export function dangBan() {
  return DS.some((j) => dangNhanThat(j) || j.trang_thai === 'dang-dang' || dangXuLyViec(j));
}
// Đang bận việc gì (để giao diện ghi "sẽ nâng cấp khi xong việc")
export function viecDangBan() {
  if (DS.some((j) => j.trang_thai === 'dang-dang')) return 'đang đăng video';
  if (DS.some((j) => dangNhanThat(j))) return 'đang nhận video';
  if (DS.some(dangXuLyViec)) return 'AI đang xử lý video';
  return '';
}

export function luuNgay() {
  clearTimeout(henLuu);
  henLuu = null;
  ghiJson(FILE, DS.slice(0, 2000));
}

const DUOI_VIDEO = /\.(mp4|mov|m4v|3gp|mkv|webm|avi|mts|m2ts|wmv|flv|hevc)$/i;
const DUOI_ANH = /\.(jpe?g|png|heic|heif|webp|gif|bmp)$/i;
function phanLoai(ten, mime) {
  if (/^video\//.test(mime || '') || DUOI_VIDEO.test(ten)) return 'video';
  if (/^image\//.test(mime || '') || DUOI_ANH.test(ten)) return 'anh';
  return 'khac';
}

function tenAnToan(ten) {
  let t = String(ten || 'file')
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/^[.\s]+/, '')
    .trim();
  if (!t) t = 'file';
  const duoi = path.extname(t).slice(0, 12);
  let goc = path.basename(t, path.extname(t)).slice(0, 120).trim() || 'file';
  if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(goc)) goc = '_' + goc;
  return goc + duoi;
}

function ngayHomNay() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function tenKhongTrung(thuMuc, ten) {
  const duoi = path.extname(ten);
  const goc = path.basename(ten, duoi);
  let t = ten;
  for (
    let i = 1;
    fs.existsSync(path.join(thuMuc, t)) || fs.existsSync(path.join(thuMuc, t + '.dang-tai'));
    i++
  )
    t = `${goc} (${i})${duoi}`;
  return t;
}

// ---------- Mỗi shop (hồ sơ) 1 thư mục riêng, trong có: Chờ đăng / Đã đăng / Lỗi (anh Huy 12/12: "để không lẫn video các hồ sơ") ----------
export const MUC_TT = { cho: 'Chờ đăng', xong: 'Đã đăng', loi: 'Lỗi' };
export function thuMucShop(hs) {
  const ten = tenAnToan(hs?.ten || 'Shop').replace(/\.+$/, '') || 'Shop';
  return path.join(caiDat().thu_muc_luu, ten);
}
export function damBaoThuMucShop(hs) {
  const goc = thuMucShop(hs);
  for (const m of Object.values(MUC_TT)) fs.mkdirSync(path.join(goc, m), { recursive: true });
  return goc;
}
// Video đang ở đâu thì chuyển về đúng mục theo trạng thái. Bỏ qua lúc đang nhận / AI đang làm / đang đăng (file đang dùng).
function mucCua(job) {
  if (['dang-tai', 'cho-xu-ly', 'dang-xu-ly', 'dang-dang'].includes(job.trang_thai)) return '';
  const d = Object.entries(job.dang || {})
    .filter(([kid]) => job.nen_tang?.[kid] || job.dang[kid]?.trang_thai === 'xong')
    .map(([, x]) => x);
  if (d.some((x) => ['dang', 'cho'].includes(x?.trang_thai))) return '';
  if (job.trang_thai === 'loi' || d.some((x) => x?.trang_thai === 'loi')) return 'loi';
  const tick = Object.entries(job.nen_tang || {})
    .filter(([, v]) => v)
    .map(([k]) => k);
  if (
    job.trang_thai === 'xong' ||
    (tick.length && tick.every((k) => job.dang?.[k]?.trang_thai === 'xong'))
  )
    return 'xong';
  return 'cho';
}
function chuyenFile(tu, den) {
  try {
    fs.renameSync(tu, den);
  } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    fs.copyFileSync(tu, den);
    fs.rmSync(tu, { force: true });
  }
}
const MUC_NHAN = 'Đã nhận';
const ngayKhoa = (ms) => {
  const d = new Date(ms || Date.now());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export function thuMucNhan(hs, luc) {
  const t = path.join(thuMucShop(hs), MUC_NHAN, ngayKhoa(luc));
  fs.mkdirSync(t, { recursive: true });
  return t;
}
let downloadDir;
function thuMucDownloads() {
  if (downloadDir) return downloadDir;
  let folder = process.env.LDH_DOWNLOADS_DIR;
  if (!folder && process.platform === 'win32') {
    try {
      const output = execFileSync(
        'reg.exe',
        [
          'query',
          'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders',
          '/v',
          '{374DE290-123F-4565-9164-39C4925E467B}',
        ],
        { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
      );
      folder = output
        .match(/REG_(?:EXPAND_)?SZ\s+([^\r\n]+)/)?.[1]
        .trim()
        .replace(/%([^%]+)%/g, (whole, name) => process.env[name] || whole);
    } catch {
      // Windows uses the regular Downloads path if no override exists.
    }
  }
  const dir = path.resolve(folder || path.join(os.homedir(), 'Downloads'));
  fs.mkdirSync(dir, { recursive: true });
  return (downloadDir = dir);
}

export const KIEU_CHUYEN = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.3gp': 'video/3gpp',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
};

export function xepThuMuc() {
  let doi = false;
  const luuGoc = path.resolve(caiDat().thu_muc_luu).toLowerCase();
  for (const job of DS) {
    if (job.tai_xuong || job.gui_den || !job.file || !fs.existsSync(job.file)) continue;
    if (!path.resolve(job.file).toLowerCase().startsWith(luuGoc)) continue; // file khách để chỗ khác: không đụng
    const hs = HS.lay(job.ho_so) || HS.dangChon();
    let dich;
    if (job.chi_chuyen || (job.studio && !job.studio.xong)) {
      if (job.trang_thai === 'dang-tai') continue;
      dich = thuMucNhan(hs, job.tao_luc); // đổi tên shop: file đã nhận theo sang thư mục shop mới, không lạc
    } else {
      const muc = mucCua(job);
      if (!muc) continue;
      dich = path.join(damBaoThuMucShop(hs), MUC_TT[muc]);
    }
    if (path.resolve(path.dirname(job.file)).toLowerCase() === path.resolve(dich).toLowerCase())
      continue;
    try {
      const moi = path.join(dich, tenKhongTrung(dich, path.basename(job.file)));
      chuyenFile(job.file, moi);
      job.file = moi;
      doi = true;
    } catch {
      /* file đang mở (EBUSY...): lần quét sau chuyển */
    }
  }
  if (doi) luu();
}

export function ds() {
  return DS;
}
export function lay(id) {
  return DS.find((j) => j.id === id);
}

// Các phần gửi song song đã nhận đủ nhưng chưa tới lượt ghép: <file_tam>.p<vị trí>
export function phanCho(job) {
  if (!job.file_tam) return [];
  const goc = path.basename(job.file_tam) + '.p';
  try {
    return fs
      .readdirSync(path.dirname(job.file_tam))
      .filter((x) => x.startsWith(goc) && /^\d+$/.test(x.slice(goc.length)))
      .map((x) => ({
        tu: Number(x.slice(goc.length)),
        file: path.join(path.dirname(job.file_tam), x),
      }));
  } catch {
    return [];
  }
}
export function xoaPhanPhu(job) {
  if (!job.file_tam) return;
  const goc = path.basename(job.file_tam) + '.p';
  try {
    for (const x of fs.readdirSync(path.dirname(job.file_tam)))
      if (x.startsWith(goc)) fs.rmSync(path.join(path.dirname(job.file_tam), x), { force: true });
  } catch {
    /* thư mục không còn */
  }
}
// Tổng đã nhận (cả phần chờ ghép) để máy tính hiện % đúng
export function daNhanTong(job) {
  if (job.trang_thai !== 'dang-tai') return job.kich_thuoc;
  let n = daNhan(job);
  for (const p of phanCho(job)) {
    try {
      if (p.tu >= n) n += fs.statSync(p.file).size;
    } catch {
      /* vừa ghép xong */
    }
  }
  return Math.min(n, job.kich_thuoc);
}
export function daNhan(job) {
  if (job.trang_thai !== 'dang-tai') return job.kich_thuoc;
  try {
    return fs.statSync(job.file_tam).size;
  } catch {
    return 0;
  }
}

// Bắt đầu nhận 1 file, hoặc nhận tiếp file đang gửi dở từ cùng máy gửi:
//   - cùng cỡ + cùng dấu vân tay nội dung (iPhone hay đổi tên file tạm mỗi lần chọn lại), hoặc
//   - cùng tên + cỡ + thời điểm sửa (trình duyệt cũ không gửi dấu vân tay)
export function taoHoacTiepTuc(o) {
  const kichThuoc = Math.max(0, Math.floor(Number(o.kich_thuoc) || 0));
  if (kichThuoc > 20 * 1024 ** 3) throw new Error('File lớn hơn 20 GB');
  const dau = /^[0-9a-f]{16}$/.test(o.dau || '') ? o.dau : '';
  const guiDen = o.gui_den || '';
  const chiChuyen = Boolean(guiDen) || o.sau_ai === 'chi-chuyen';
  const taiXuong = chiChuyen && o.nguon === 'dien-thoai';
  const kieuChuyen = KIEU_CHUYEN[path.extname(String(o.ten)).toLowerCase()];
  if (guiDen && (!kieuChuyen || !kichThuoc)) throw new Error('Chọn ảnh hoặc video có dữ liệu');
  const loai = guiDen ? phanLoai(String(o.ten), kieuChuyen) : phanLoai(String(o.ten), o.loai);
  const studio = loai === 'video' && !chiChuyen ? studioUpload(o.studio) : null;
  const duyetDienThoai = Boolean(studio && o.nguon === 'dien-thoai' && studio.thu === 1);
  const cu = DS.find(
    (j) =>
      (j.trang_thai === 'dang-tai' || Boolean(studio)) &&
      (j.gui_den || '') === guiDen &&
      Boolean(j.chi_chuyen) === chiChuyen &&
      (studio ? j.studio && j.studio.id === studio.id && j.studio.thu === studio.thu : !j.studio) &&
      (j.kich_thuoc_goc || j.kich_thuoc) === kichThuoc &&
      j.thiet_bi === (o.thiet_bi || '') &&
      ((dau && j.dau === dau) ||
        (j.ten_goc === o.ten && j.sua_luc === (o.sua_luc || 0) && (!dau || !j.dau))),
  );
  if (cu) return cu;
  if (
    studio &&
    DS.some(
      (j) =>
        j.thiet_bi === o.thiet_bi &&
        j.studio?.id === studio.id &&
        (j.studio.thu === studio.thu || j.studio.tong !== studio.tong),
    )
  ) {
    throw new Error('Danh sách clip của lượt dựng đã thay đổi. Hãy tạo lượt gửi mới');
  }
  const hs = HS.lay(o.ho_so) || HS.dangChon();
  // Lượt gửi nhiều file 1 lần (điện thoại chọn 5 file): để máy tính hiện "Đang nhận file 2/5" + thanh tổng
  const l =
    o.lo && typeof o.lo === 'object' && /^[a-z0-9]{6,24}$/.test(String(o.lo.id || ''))
      ? o.lo
      : null;
  const lo = l
    ? {
        id: String(l.id),
        thu: Math.max(1, Math.floor(Number(l.thu) || 1)),
        tong: Math.min(500, Math.max(1, Math.floor(Number(l.tong) || 1))),
        byte: Math.max(0, Math.floor(Number(l.byte) || 0)),
        ds: (Array.isArray(l.ds) ? l.ds : []).slice(0, 60).map((s) => String(s).slice(0, 160)),
      }
    : null;
  if (chiChuyen && kichThuoc > 2 * 1024 ** 3)
    throw new Error('Chỉ chuyển file: mỗi file tối đa 2 GB');
  let thuMuc;
  if (guiDen) {
    thuMuc = path.join(DU_LIEU, 'gui-dien-thoai', guiDen);
    fs.mkdirSync(thuMuc, { recursive: true });
  } else if (taiXuong) thuMuc = thuMucDownloads();
  else if (chiChuyen || studio) thuMuc = thuMucNhan(hs);
  else thuMuc = path.join(damBaoThuMucShop(hs), MUC_TT.cho);
  const ten = tenKhongTrung(thuMuc, tenAnToan(o.ten));
  const file = path.join(thuMuc, ten);
  fs.writeFileSync(file + '.dang-tai', '');
  const md = caiDat();
  let sauAi = md.sau_ai;
  if (SAU_AI.includes(o.sau_ai)) sauAi = o.sau_ai;
  else if (typeof o.tu_dang === 'boolean') sauAi = o.tu_dang ? 'dang-ngay' : 'cho-duyet';
  if (chiChuyen || duyetDienThoai) sauAi = 'cho-duyet';
  const job = {
    id: Date.now().toString(36) + crypto.randomBytes(3).toString('hex'),
    ten_goc: String(o.ten || ten).slice(0, 200),
    file,
    file_tam: file + '.dang-tai',
    loai,
    kich_thuoc: kichThuoc,
    sua_luc: o.sua_luc || 0,
    dau,
    nguon: o.nguon || 'dien-thoai',
    thiet_bi: o.thiet_bi || '',
    ten_thiet_bi: o.ten_thiet_bi || '',
    tao_luc: Date.now(),
    trang_thai: 'dang-tai',
    buoc: '',
    ghi_chu: String(o.ghi_chu || '').slice(0, 2000),
    ho_so: hs.id,
    nen_tang: chiChuyen || (studio && studio.thu !== 1) ? {} : nenTangMoi(hs, o.nen_tang),
    sau_ai: sauAi,
    dang: {},
    ...(chiChuyen ? { chi_chuyen: true } : {}),
    ...(taiXuong ? { tai_xuong: true } : {}),
    ...(guiDen ? { gui_den: guiDen } : {}),
    ...(duyetDienThoai ? { dt_cho_duyet: true } : {}),
    ...(lo ? { lo } : {}),
    ...(studio ? { studio } : {}),
  };
  DS.unshift(job);
  luu();
  if (kichThuoc === 0) taiXong(job);
  return job;
}

function studioUpload(input) {
  if (!input) return null;
  const { id, thu, tong } = input;
  if (
    !/^[a-z0-9]{8,40}$/.test(id) ||
    !Number.isInteger(thu) ||
    !Number.isInteger(tong) ||
    thu < 1 ||
    thu > tong ||
    tong > 500
  )
    throw new Error('Thông tin lượt dựng không hợp lệ');
  return { id, thu, tong, provider: caiDat().studio_provider === 'claude' ? 'claude' : 'chatgpt' };
}

function studioBatch(job) {
  return DS.filter((j) => j.studio?.id === job.studio.id && j.thiet_bi === job.thiet_bi).sort(
    (a, b) => a.studio.thu - b.studio.thu,
  );
}

function studioReady(job, enqueue = true) {
  const batch = studioBatch(job);
  const lead = batch[0];
  if (lead.studio.thu !== 1 || lead.trang_thai !== 'cho-xu-ly') return false;
  const count = batch.filter((j) => j.nhan_xong_luc).length;
  if (count !== lead.studio.tong) {
    lead.buoc = `Chờ nhận clip nguồn (${count}/${lead.studio.tong})`;
    return false;
  }
  lead.buoc = 'Chờ AI dựng video';
  if (enqueue) themXuLy(lead.id);
  return true;
}

async function xuLyStudio(job, thuMuc, buoc) {
  const hs = HS.lay(job.ho_so) || HS.dangChon();
  const sources = studioBatch(job).map((j) => ({ id: j.id, file: j.file_goc || j.file }));
  if (sources.length !== job.studio.tong || sources.some((source) => !fs.existsSync(source.file)))
    throw new Error('Thiếu clip nguồn của lượt dựng');
  const output = path.join(damBaoThuMucShop(hs), MUC_TT.cho, `Video-dung-${job.id}.mp4`);
  const name = path.parse(job.ten_goc).name;
  const size = await editAndExport({
    id: job.id,
    sources,
    dir: thuMuc,
    output,
    provider: job.studio.provider,
    name,
    shop: hs.ten,
    industry: hs.ai?.nganh_hang,
    notes: job.ghi_chu,
    progress: buoc,
  });
  const info = await XL.thongTin(output);
  if (!info.giay || !info.rong) throw new Error('Không đọc được MP4 từ trình dựng');
  job.file_goc = job.file;
  job.kich_thuoc_goc = job.kich_thuoc;
  job.file = output;
  job.kich_thuoc = size;
  job.thong_tin = info;
  job.studio.xong = true;
  // Ghi nhận đường dẫn MP4 trước khi chuyển sang bước viết và đăng.
  luuNgay();
}

export function taiXong(job) {
  fs.renameSync(job.file_tam, job.file);
  delete job.file_tam;
  job.nhan_xong_luc = Date.now();
  job.trang_thai =
    job.loai === 'video' && !job.chi_chuyen && (!job.studio || job.studio.thu === 1)
      ? 'cho-xu-ly'
      : 'da-luu';
  if (job.studio) {
    luuNgay();
    studioReady(job);
  } else if (job.loai === 'video' && !job.chi_chuyen) themXuLy(job.id);
  luu();
}

// Video đã "chỉ chuyển" về máy: bấm "Đăng video này" thì cho AI xem, viết rồi chờ duyệt như video thường
export function dangFileDaNhan(id) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy file này');
  if (job.gui_den || !job.chi_chuyen || job.loai !== 'video' || job.trang_thai !== 'da-luu')
    throw new Error('File này không phải video chỉ chuyển về máy');
  if (!job.file || !fs.existsSync(job.file))
    throw new Error('Không thấy file trên máy (đã bị xóa / chuyển chỗ khác)');
  const hs = HS.lay(job.ho_so) || HS.dangChon();
  delete job.chi_chuyen;
  delete job.tai_xuong;
  job.nen_tang = nenTangMoi(hs);
  job.sau_ai = 'cho-duyet';
  job.trang_thai = 'cho-xu-ly';
  luu();
  themXuLy(job.id);
  return job;
}

export function xoa(id) {
  const i = DS.findIndex((j) => j.id === id);
  if (i < 0) return;
  const job = DS[i];
  if (
    ['dang-xu-ly', 'dang-dang'].includes(job.trang_thai) ||
    (job.studio && studioBatch(job)[0]?.trang_thai === 'dang-xu-ly')
  )
    throw new Error('Video đang xử lý / đang đăng, chờ xong rồi xóa');
  if (job.trang_thai === 'dang-tai' && job.file_tam) {
    fs.rmSync(job.file_tam, { force: true });
    xoaPhanPhu(job);
  }
  if (job.gui_den && job.file) fs.rmSync(job.file, { force: true });
  fs.rmSync(path.join(THU_MUC_VIEC, job.id), { recursive: true, force: true });
  const lead = job.studio && studioBatch(job)[0];
  DS.splice(i, 1);
  if (lead && lead !== job && lead.trang_thai === 'cho-xu-ly' && !lead.studio.xong) {
    lead.trang_thai = 'loi';
    lead.loi = 'Lượt dựng thiếu clip nguồn. Hãy gửi lại lượt clip.';
    lead.buoc = '';
  }
  luu();
}

// Tạm dừng / gửi tiếp 1 file đang nhận dở: bên gửi (điện thoại / máy tính) thấy cờ này thì đứng chờ, không mất phần đã gửi
export function tamDung(id, bat) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy file này');
  if (job.trang_thai !== 'dang-tai') throw new Error('File này đã nhận xong');
  job.tam_dung = Boolean(bat);
  luu();
  return job;
}

// Ảnh bìa có chữ: 3 mẫu, mẫu đang chọn
export function biaMau(job) {
  return (job?.bia_mau || []).filter((p) => p && fs.existsSync(p));
}
export function biaDangChon(job) {
  const ds = biaMau(job);
  return job?.bia_chon === -1 ? '' : ds[job?.bia_chon || 0] || '';
}

export function capNhat(id, b) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  if (b.noi_dung && typeof b.noi_dung === 'object') {
    job.noi_dung = job.noi_dung || {};
    for (const nt of NEN_TANG) {
      const n = b.noi_dung[nt];
      if (!n) continue;
      job.noi_dung[nt] = {
        tieu_de: String(n.tieu_de || '').slice(0, 300),
        hook: String(n.hook || '').slice(0, 300),
        mo_ta: String(n.mo_ta || '').slice(0, 5000),
        hashtag: AI.chuanHashtag(
          Array.isArray(n.hashtag) ? n.hashtag : String(n.hashtag || '').split(/\s+/),
        ),
      };
    }
    if (
      job.ai_loi &&
      NEN_TANG.some((nt) => String(job.noi_dung[nt]?.tieu_de || '').trim()) &&
      !AI.noiDungHong(job.noi_dung)
    ) {
      job.ai_loi = '';
      if (/^AI chưa viết được/.test(job.canh_bao || '')) job.canh_bao = '';
    }
  }
  // Chuyển video sang hồ sơ khác (gửi nhầm shop): chỉ khi không có kênh nào đang hẹn / đang đăng
  if (b.ho_so !== undefined && b.ho_so !== job.ho_so) {
    const hs = HS.lay(b.ho_so);
    if (!hs) throw new Error('Không thấy hồ sơ này');
    if (Object.values(job.dang || {}).some((d) => ['hen', 'cho', 'dang'].includes(d.trang_thai)))
      throw new Error('Video đang hẹn giờ / đang đăng: hủy hẹn trước rồi mới chuyển hồ sơ');
    if (['dang-tai', 'dang-xu-ly'].includes(job.trang_thai))
      throw new Error('Video đang gửi / AI đang làm: chờ xong rồi mới đổi hồ sơ');
    job.ho_so = hs.id;
    job.nen_tang = nenTangMoi(hs);
    // Bỏ lượt lỗi / đã hủy của kênh thuộc hồ sơ cũ: không còn nút vàng "Máy này chưa đăng nhập" của kênh cũ (lỗi 14/12/2026). Giữ lượt đã đăng / đã hẹn.
    for (const [kid, d] of Object.entries(job.dang || {})) {
      if (!hs.kenh.some((k) => k.id === kid) && !['xong', 'hen'].includes(d?.trang_thai))
        delete job.dang[kid];
    }
    capNhatTongThe(job);
    setTimeout(() => {
      try {
        xepThuMuc();
      } catch {
        /* lần quét sau */
      }
    }, 300); // file theo sang thư mục shop mới
  } else if (b.nen_tang && typeof b.nen_tang === 'object') {
    job.nen_tang = Object.fromEntries(
      kenhCuaViec(job).map((k) => [k.id, Boolean(b.nen_tang[k.id])]),
    );
    // Đổi tích ở thẻ video = lưu luôn làm mặc định của shop này cho video sau (máy tính + điện thoại)
    if (b.luu_md_shop)
      try {
        HS.sua(job.ho_so, { nen_tang_md: job.nen_tang });
      } catch {
        /* hồ sơ cũ */
      }
  }
  // Tùy chọn đăng từng kênh (quyền xem, bình luận, Duet, Stitch...): chỉ của RIÊNG video này.
  // Mặc định của kênh nằm ở bảng ⚙️ Cấu hình đăng (Cài đặt › Hồ sơ và kênh), ghi ngược bằng nút "Lưu làm mặc định" trên thẻ video ().
  if (b.tuy_chon && typeof b.tuy_chon === 'object') {
    job.tuy_chon = job.tuy_chon || {};
    for (const k of kenhCuaViec(job)) {
      if (!b.tuy_chon[k.id]) continue;
      const tc = lamSachTuyChon(ntCua(k.id), {
        ...tuyChonCua(job, k.id),
        ...b.tuy_chon[k.id],
      });
      if (!tc) continue;
      job.tuy_chon[k.id] = tc;
    }
  }
  if (Number.isInteger(b.bia_chon) && b.bia_chon >= -1 && b.bia_chon < 3) job.bia_chon = b.bia_chon;
  if (typeof b.ghi_chu === 'string') job.ghi_chu = b.ghi_chu.slice(0, 2000);
  if (!canDuyetDt(job) && SAU_AI.includes(b.sau_ai)) job.sau_ai = b.sau_ai;
  luu();
  return job;
}

// ---------- Xử lý: đọc video, ảnh bìa, khung hình, nghe lời nói, AI viết nội dung ----------
const hangXuLy = [];
let dangXuLy = false;

function themXuLy(id, yeuCauThem = '', chiPhanTich = false, phan = '') {
  if (!hangXuLy.some((x) => x.id === id)) hangXuLy.push({ id, yeuCauThem, chiPhanTich, phan });
  chayXuLy();
}

// AI phân tích bù cho video cũ: khán giả, giờ vàng, key vàng... (không đổi tiêu đề, mô tả, ảnh bìa)
export function phanTich(id) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  if (job.loai !== 'video' || !job.noi_dung) throw new Error('Video chưa có nội dung để phân tích');
  if (['dang-tai', 'cho-xu-ly', 'dang-xu-ly', 'dang-dang'].includes(job.trang_thai))
    throw new Error('Video đang xử lý hoặc đang đăng, chờ xong đã');
  job.trang_thai = 'cho-xu-ly';
  job.buoc = 'Chờ AI phân tích';
  luu();
  themXuLy(id, '', true);
}

// phan: '' = viết lại cả bài; 'tieu_de' | 'mo_ta' | 'hashtag' = chỉ thay phần đó, giữ nguyên phần còn lại + ảnh bìa
const PHAN_VIET = { tieu_de: 'tiêu đề', mo_ta: 'mô tả', hashtag: 'hashtag' };
export function aiVietLai(id, yeuCauThem = '', phan = '') {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  if (job.loai !== 'video') throw new Error('Chỉ video mới có AI viết nội dung');
  if (['dang-tai', 'cho-xu-ly', 'dang-xu-ly', 'dang-dang'].includes(job.trang_thai))
    throw new Error('Video đang xử lý hoặc đang đăng, chờ xong đã');
  if (job.studio && !job.studio.xong) {
    if (job.studio.thu !== 1) throw new Error('Chọn video chính của lượt dựng');
    if (studioBatch(job).filter((j) => j.nhan_xong_luc).length !== job.studio.tong)
      throw new Error('Lượt dựng vẫn thiếu clip nguồn');
    job.studio.provider = caiDat().studio_provider === 'claude' ? 'claude' : 'chatgpt';
    job.trang_thai = 'cho-xu-ly';
    luuNgay();
    studioReady(job);
    return;
  }
  if (!PHAN_VIET[phan] || !job.noi_dung) phan = '';
  job.trang_thai = 'cho-xu-ly';
  job.buoc = phan ? `Chờ AI viết lại ${PHAN_VIET[phan]}` : 'Chờ AI';
  luu();
  const them = phan
    ? ` Chủ shop chỉ muốn viết LẠI ${PHAN_VIET[phan].toUpperCase()}: viết bản KHÁC hẳn, hay hơn bản đang có.`
    : '';
  themXuLy(id, (String(yeuCauThem || '') + them).slice(0, 1000), false, phan);
}

async function chayXuLy() {
  if (dangXuLy) return;
  dangXuLy = true;
  try {
    while (hangXuLy.length) {
      const { id, yeuCauThem, chiPhanTich, phan } = hangXuLy.shift();
      const job = lay(id);
      if (!job) continue;
      if (job.studio && !job.studio.xong && !studioReady(job, false)) continue;
      try {
        await xuLy(job, yeuCauThem, chiPhanTich, phan || '');
      } catch (e) {
        job.trang_thai = 'loi';
        job.loi = e.message;
        job.buoc = '';
        luu();
      }
    }
  } finally {
    dangXuLy = false;
  }
}

// Chưa đăng nhập Gemini (Google / YouTube): tự mở cửa sổ đăng nhập đúng kênh YouTube, chỉ 1 lần mỗi lần chạy app (khách đóng thì không mở lại liên tục).
// Khách đăng nhập xong (app thấy phiên Google) thì tự viết lại các video đang chờ bằng AI.
let daMoDangNhapAi = false;
function goiYDangNhapAi(job) {
  const g = AI.goiYDangNhapAi();
  if (!g) return;
  job.cho_ai_dang_nhap = true;
  if (daMoDangNhapAi) return;
  daMoDangNhapAi = true;
  import('./connections.mjs')
    .then((KN) => KN.dangNhapTrinhDuyet(g.kid, {}))
    .then(() => console.log('[ai] đã mở cửa sổ đăng nhập Google để AI viết hay hơn'))
    .catch((e) => console.log('[ai] chưa mở được cửa sổ đăng nhập Google:', e.message));
}
setInterval(() => {
  try {
    const cho = ds().filter(
      (j) => j.cho_ai_dang_nhap && j.loai === 'video' && j.trang_thai === 'cho-duyet',
    );
    if (!cho.length || !AI.sanCo('gemini-web')) return;
    for (const j of cho) {
      j.cho_ai_dang_nhap = false;
      try {
        aiVietLai(j.id);
      } catch {
        /* lần sau */
      }
    }
    luu();
  } catch {
    /* bỏ qua */
  }
}, 30000).unref?.();

// Ô trống để khách tự gõ hoặc bấm Viết lại (không bao giờ để chữ lỗi / chữ tạm của AI trong ô)
const O_TRONG = () => ({ tieu_de: '', hook: '', mo_ta: '', hashtag: [] });
function aiChuaViet(job, lyDo) {
  // Nội dung cũ còn tốt (chủ shop đã sửa tay / AI viết đúng lần trước) thì giữ; chữ lỗi thì xóa sạch
  const cuTot =
    job.noi_dung &&
    job.nguon_ai !== 'mau' &&
    NEN_TANG.some((nt) => String(job.noi_dung[nt]?.tieu_de || '').trim()) &&
    !AI.noiDungHong(job.noi_dung); // bản cũ do mẫu viết thì viết lại bản mẫu khác
  const lyDoAi = String(lyDo || 'không rõ lý do').slice(0, 400);
  job.ai_loi = ''; // không chặn đăng, không thẻ đỏ
  job.ai_ly_do = lyDoAi; // chỉ để gỡ lỗi / nhật ký
  if (cuTot) {
    job.canh_bao = '';
    return;
  }
  // Tầng cuối, không cần mạng AI: viết nhanh theo mẫu từ lời nói đã nghe + ghi chú + tên shop + hashtag của shop.
  // Không bao giờ để thẻ trống kèm lỗi đỏ (anh Huy 15/12/2026). Lỗi kỹ thuật chỉ ghi nhật ký, khách thấy 1 dòng nhỏ.
  const { bia: biaMau0, ...nd } = vietTheoMau(job);
  job.noi_dung = Object.fromEntries(
    NEN_TANG.map((nt) => [
      nt,
      {
        ...nd,
        tieu_de: nt === 'youtube' ? nd.tieu_de.slice(0, 100) : nd.tieu_de,
      },
    ]),
  );
  job.goi_y_tieu_de = [];
  job.chu_bia = biaMau0 || [];
  job.nguon_ai = 'mau';
  goiYDangNhapAi(job);
  console.log(
    `[ai] ${job.ten_goc || job.id}: mọi đường AI đều chưa viết được (${lyDoAi}) → viết nhanh theo mẫu`,
  );
  job.canh_bao = '';
  job.ghi_chu_ai =
    /claude trên máy/i.test(lyDoAi) && /hết hạn|chưa đăng nhập/i.test(lyDoAi)
      ? '✍ Viết nhanh theo lời nói trong video. Claude cần đăng nhập lại để AI viết hay hơn: bấm ✨ Viết lại sau khi đăng nhập'
      : '✍ Viết nhanh theo lời nói trong video, bấm ✨ Viết lại để AI viết hay hơn';
}
// ---------- Viết theo mẫu (tầng cuối khi mọi đường AI đều chưa viết được) ----------
// Dựa vào: lời nói đã nghe, ghi chú, tên file, tên shop, ngành hàng, thông tin shop, hashtag cố định + hashtag ngành đoán theo chữ.
// Nhiều mẫu hook khác nhau; mỗi lần "Viết lại" ra 1 bản khác (job.mau_lan tăng dần).
const boDau = (x) =>
  String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const U = (src) => new RegExp('(?<!\\p{L})(?:' + src + ')(?!\\p{L})', 'iu');
// [chữ có dấu đúng, hashtag]: tên file thường không dấu nên mỗi mẫu có thêm bản bỏ dấu, chỉ dùng cho tên file
const TAG_NGANH = [
  [
    'kem chống nắng|dưỡng da|serum|son|mỹ phẩm|skincare|mặt nạ|sữa rửa mặt|trang điểm|làm đẹp|spa|dầu gội|tóc',
    ['skincare', 'lamdep', 'mypham', 'reviewlamdep'],
  ],
  [
    'áo|quần|váy|đầm|thời trang|giày|dép|túi xách|outfit|phối đồ',
    ['thoitrang', 'outfit', 'phoido', 'fashion'],
  ],
  [
    'ăn|món|bánh|thịt|cá|rau|nấu|nướng|bếp|đồ ăn|đặc sản|trà sữa|cà phê|cafe|cơm',
    ['doan', 'monngon', 'amthuc', 'review'],
  ],
  [
    'nồi|chảo|máy xay|bình|gia dụng|đồ dùng|dọn nhà|chổi|khăn|hộp|kệ|tủ|đồ bếp|chiên không dầu',
    ['giadung', 'dodung', 'meohay', 'nhacua'],
  ],
  [
    'điện thoại|laptop|tai nghe|sạc|cáp|loa|công nghệ|phụ kiện|camera|đồng hồ thông minh|pin',
    ['congnghe', 'phukien', 'review', 'dochoicongnghe'],
  ],
  ['bé|trẻ em|sơ sinh|mẹ và bé|tã|sữa bột|đồ chơi|bỉm', ['mevabe', 'dochobe', 'embe', 'muasambe']],
  [
    'thực phẩm chức năng|vitamin|collagen|sức khỏe|viên uống|thảo dược|yến sào',
    ['suckhoe', 'thucphamchucnang', 'songkhoe', 'chamsocsuckhoe'],
  ],
  [
    'nội thất|sofa|ghế|bàn|giường|rèm|đèn|trang trí|decor|gối|chăn|nệm',
    ['noithat', 'trangtrinhacua', 'decor', 'nhadep'],
  ],
  ['xe|ô tô|xe máy|mũ bảo hiểm|phụ tùng|dầu nhớt|lốp', ['xe', 'phukienxe', 'xemay', 'cacdo']],
  ['chó|mèo|thú cưng|thức ăn cho', ['thucung', 'pet', 'cho', 'meo']],
  [
    'tạp hóa|siêu thị|nhu yếu phẩm|tiện lợi|bán lẻ|hàng tạp',
    ['taphoa', 'muasam', 'hangtieudung', 'giatot'],
  ],
  [
    'trang sức|vòng|nhẫn|dây chuyền|bông tai|bạc|vàng',
    ['trangsuc', 'phukien', 'quatang', 'lamdep'],
  ],
  ['du lịch|khách sạn|tour|homestay|nghỉ dưỡng', ['dulich', 'review', 'khampha', 'trainghiem']],
].map(([src, d]) => [U(src), U(boDau(src)), d]);
const TAG_CHUNG = [
  'xuhuong',
  'fyp',
  'reviewsanpham',
  'muasamonline',
  'tiktokshop',
  'giatot',
  'hangmoi',
];
const HOOK_CO_DE = [
  (t) => `${t}: xem là muốn thử`,
  (t) => `Mới về: ${t}`,
  (t) => `${t} - đáng thử không?`,
  (t) => `Đừng bỏ qua ${t}`,
  (t) => `Review nhanh ${t}`,
  (t) => `${t} giá tốt đây rồi`,
  (t) => `Ai cũng nên biết về ${t}`,
  (t) => `${t}: dùng một lần là nhớ`,
];
const HOOK_KHONG_DE = [
  (s, ng) => `${ng ? ng.charAt(0).toUpperCase() + ng.slice(1) : 'Hàng'} mới về tại ${s}, xem ngay`,
  (s) => `Hôm nay ${s} có gì mới?`,
  (s, ng) => `${s}: ${ng || 'sản phẩm'} đáng mua tuần này`,
  (s) => `Ghé ${s} xem món mới nhé`,
  (s, ng) => `Bạn đang tìm ${ng || 'món hay'}? Có ở ${s}`,
  (s) => `Video mới từ ${s}, xem là mê`,
];
const CTA = [
  'Thích thì nhắn shop để được tư vấn nhé!',
  'Bấm xem sản phẩm bên dưới hoặc nhắn shop để được báo giá nhé!',
  'Để lại bình luận, shop trả lời ngay!',
  'Lưu video lại để mua khi cần, đừng quên theo dõi kênh nhé!',
  'Cần tư vấn thêm cứ nhắn tin, shop hỗ trợ tận tình!',
];
// Tên file video của khách thường KHÔNG DẤU ("Hong-say-deo-sieu-mat..."): không đưa nguyên văn lên tiêu đề / ảnh bìa.
// Khôi phục dấu bằng từ điển từ ngành hàng phổ biến; không chắc (có từ lạ) thì bỏ cụm đó, dùng câu hook chung có dấu đúng.
const TU_DIEN_DAU = new Map(
  `kem=kem|chong nang=chống nắng|sua rua mat=sữa rửa mặt|mat na=mặt nạ|duong da=dưỡng da|trang diem=trang điểm|son=son|nuoc hoa=nước hoa|dau goi=dầu gội|dau xa=dầu xả|sua tam=sữa tắm|tay trang=tẩy trang|
hong=hồng|say=sấy|deo=dẻo|sieu=siêu|mat=mát|ket tinh=kết tinh|trai cay=trái cây|banh=bánh|banh mi=bánh mì|mi=mì|ga=gà|ca=cá|thit=thịt|rau=rau|cu=củ|nuong=nướng|chien=chiên|khong dau=không dầu|dau=dầu|noi=nồi|chao=chảo|binh=bình|giu nhiet=giữ nhiệt|
ao=áo|quan=quần|vay=váy|dam=đầm|giay=giày|dep=dép|tui xach=túi xách|tui=túi|non=nón|mu=mũ|kinh=kính|dong ho=đồng hồ|dien thoai=điện thoại|tai nghe=tai nghe|sac=sạc|cap=cáp|ban phim=bàn phím|chuot=chuột|
ghe=ghế|ban=bàn|giuong=giường|ke=kệ|tu=tủ|den=đèn|tham=thảm|goi=gối|chan=chăn|nem=nệm|be=bé|tre em=trẻ em|do choi=đồ chơi|ta=tã|sua bot=sữa bột|sua=sữa|
tra=trà|ca phe=cà phê|tra sua=trà sữa|gao=gạo|duong=đường|muoi=muối|nuoc mam=nước mắm|nuoc=nước|tieu=tiêu|ot=ớt|toi=tỏi|hanh=hành|mut=mứt|keo=kẹo|hat=hạt|dieu=điều|chuoi=chuối|xoai=xoài|cam=cam|buoi=bưởi|dua=dừa|dau tay=dâu tây|nho=nho|tao=táo|
moi=mới|ve=về|gia=giá|re=rẻ|tot=tốt|ngon=ngon|hang=hàng|chinh hang=chính hãng|cao cap=cao cấp|tien loi=tiện lợi|gia dinh=gia đình|nha=nhà|bep=bếp|giat=giặt|bot=bột|gia dung=gia dụng|do dung=đồ dùng|do an=đồ ăn|an vat=ăn vặt|
hop=hộp|cai=cái|bo=bộ|tap hoa=tạp hóa|thuc pham=thực phẩm|san pham=sản phẩm|khuyen mai=khuyến mãi|giam gia=giảm giá|nong=nóng|lanh=lạnh|thong minh=thông minh|dien=điện|may=máy|xay=xay|loc=lọc|quat=quạt|dieu hoa=điều hòa|
xe=xe|may tinh=máy tính|man hinh=màn hình|loa=loa|pin=pin|vo=vỏ|op lung=ốp lưng|cuong luc=cường lực|ban chai=bàn chải|khan=khăn|day=dây|chuyen=chuyền|nhan=nhẫn|vong=vòng|bong tai=bông tai|nuoc rua chen=nước rửa chén|rua chen=rửa chén|lau nha=lau nhà|giay ve sinh=giấy vệ sinh`
    .replace(/\n/g, '|')
    .split('|')
    .filter(Boolean)
    .map((p) => p.split('=')),
);
const GIU_NGUYEN =
  /^(spf\d*|pa\+*|\d+[a-z]{0,3}|combo|set|led|usb|ml|kg|gr|g|l|size|xl|xxl|freeship|vitamin|collagen|serum)$/i;
function khoiPhucDau(tenKhongDau) {
  const tu = String(tenKhongDau).toLowerCase().split(/\s+/).filter(Boolean);
  if (!tu.length) return '';
  const ra = [];
  let la = 0;
  for (let i = 0; i < tu.length; ) {
    let khop = null;
    for (const n of [4, 3, 2, 1]) {
      const cum = tu.slice(i, i + n).join(' ');
      if (tu.length - i >= n && TU_DIEN_DAU.has(cum)) {
        khop = [n, TU_DIEN_DAU.get(cum)];
        break;
      }
    }
    if (khop) {
      ra.push(khop[1]);
      i += khop[0];
      continue;
    }
    if (GIU_NGUYEN.test(tu[i])) ra.push(/^spf|^pa/.test(tu[i]) ? tu[i].toUpperCase() : tu[i]);
    else {
      la++;
      ra.push(tu[i]);
    }
    i++;
  }
  return la === 0 ? ra.join(' ') : '';
}
const bo = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\w]/g, '')
    .toLowerCase();
function vietTheoMau(job) {
  const hs = HS.lay(job.ho_so) || HS.dangChon();
  let bc = {};
  try {
    bc = HS.boiCanhAi(job.ho_so) || {};
  } catch {
    bc = hs?.ai || {};
  }
  const sach = (s) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  const hoa = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const loi = sach(job.loi_noi);
  const ghi = sach(job.ghi_chu);
  const shop = sach(bc.ten_kenh || hs?.ten || '') || 'shop';
  const nganhDay = sach(bc.nganh_hang).slice(0, 60).toLowerCase();
  const nganh0 = nganhDay.split(/\s*[,/;&]\s*|\s+và\s+/)[0] || '';
  const nganh = bo(shop).includes(bo(nganh0)) ? '' : nganh0; // tên shop đã chứa ngành (Tạp hóa em Fin) thì khỏi nhắc lại
  const tenFile = sach(
    path
      .basename(String(job.ten_goc || ''), path.extname(String(job.ten_goc || '')))
      .replace(
        /^(copy|img|vid|video|mov|dsc|pxl|screen ?recording|zalo|tiktok|tải xuống)[_\s-]*/i,
        '',
      )
      .replace(/[_.-]+/g, ' ')
      .replace(/\b\d{6,}\b/g, ''),
  ).slice(0, 80);
  const rutGon = (s, n) => {
    const a = Array.from(s);
    if (a.length <= n) return s;
    const c = a.slice(0, n).join('');
    const k = c.lastIndexOf(' ');
    return (k > n * 0.6 ? c.slice(0, k) : c).replace(/[,;:\s]+$/, '') + '…';
  };
  // Số lần viết theo mẫu của video này: mỗi lần "Viết lại" ra mẫu khác
  job.mau_lan = (job.mau_lan || 0) + 1;
  const hat = Array.from(String(job.id || 'x') + job.mau_lan).reduce(
    (a, c) => (a * 31 + c.codePointAt(0)) >>> 0,
    7,
  );
  const chon = (ds, lech = 0) => ds[(hat + lech) % ds.length];
  // Câu trong lời nói: bỏ lời chào mở đầu, bỏ câu quá ngắn
  const chao =
    /^(xin chào|chào|hello|hi|alo|các bạn ơi|mọi người ơi|hôm nay|ngày hôm nay|nay)(\s+(các bạn|mọi người|cả nhà|nhà mình|anh chị em|em|mình|chúng ta|tôi))*[\s,!.]*/i;
  const gioiThieu =
    /^(mình|em|shop|tôi|mình sẽ|em sẽ)?\s*(xin\s+)?(giới thiệu|review|chia sẻ|đánh giá|bán|có)\s+(với\s+|cho\s+)?(các bạn|mọi người|cả nhà)?[\s,]*(về\s+)?(cái|món|chiếc|em|sản phẩm|bộ|mẫu)?\s*/i;
  const boMo = (c) => {
    let x = sach(c);
    for (let i = 0; i < 3; i++)
      x = x
        .replace(chao, '')
        .replace(
          /^(là|thì|à|ừ|ờ|dạ|đó|rồi|vậy|nên|và|nhưng|ví dụ( như)?( là)?|kiểu|thế)[,\s]+/i,
          '',
        )
        .replace(gioiThieu, '');
    return x;
  };
  const cau = loi
    .split(/(?<=[.!?…])\s+|\n+/)
    .map(boMo)
    .filter((c) => c.length >= 8);
  const tenDung = /[^\x00-\x7F]/.test(tenFile) ? tenFile : khoiPhucDau(tenFile); // tên file không dấu: khôi phục dấu bằng từ điển, không chắc thì bỏ
  const laMaFile = /^[0-9a-f\s]{10,}$/i.test(tenFile) || tenFile.replace(/[\d\s]/g, '').length < 4;
  // Chủ đề ngắn gọn: ghi chú > câu đầu của lời nói > tên file có nghĩa
  const chuDeTho = ghi.split(/[.!?\n]/)[0] || cau[0] || (laMaFile ? '' : tenDung);
  const catChu = (s, n) => {
    const a = Array.from(s);
    if (a.length <= n) return s;
    const c = a.slice(0, n).join('');
    const k = c.lastIndexOf(' ');
    return (k > n * 0.5 ? c.slice(0, k) : c).replace(/[,;:\s]+$/, '');
  };
  let chuDe = sach(chuDeTho).replace(/^[-–•\s]+/, '');
  const ph = chuDe.search(/[,;:]/);
  if (ph >= 14) chuDe = chuDe.slice(0, ph); // cắt ở dấu phẩy đầu tiên (cụm ý chính)
  const dai = Array.from(chuDe).length > 52;
  chuDe =
    catChu(chuDe, 52)
      .replace(
        /(\s+(mà|nó|và|thì|là|của|cho|với|này|nha|nhé|nhỉ|ạ|để|nên|rất|như|các|những|một))+$/i,
        '',
      )
      .replace(/[.!?…,;:\s]+$/, '') + (dai ? '…' : '');
  // Tiêu đề
  let tieuDe;
  if (chuDe && Array.from(chuDe).length <= 36 && !chuDe.endsWith('…'))
    tieuDe = chon(HOOK_CO_DE)(chuDe);
  else if (chuDe) tieuDe = chuDe;
  else tieuDe = chon(HOOK_KHONG_DE)(shop, nganh);
  tieuDe = rutGon(hoa(tieuDe), 70);
  const hook = hoa(
    chuDe
      ? rutGon(chon(HOOK_CO_DE, 3)(catChu(chuDe, 30)), 60)
      : rutGon(chon(HOOK_KHONG_DE, 2)(shop, nganh), 60),
  );
  // Mô tả: móc câu + ý chính (ghi chú / lời nói) + thông tin shop + lời kêu gọi + tên shop
  const y = [];
  if (ghi && sach(ghi) !== chuDe) y.push(rutGon(ghi, 400));
  const lanLoi = cau
    .slice(ghi ? 0 : 1, ghi ? 3 : 4)
    .map((c) => hoa(c.replace(/\s+(này|nha|nhé)(?=[\s,.!?]|$)/gi, '').replace(/[,\s]+$/, '')))
    .map((c) => (/[.!?…]$/.test(c) ? c : c + '.'))
    .join(' ')
    .slice(0, 280);
  if (lanLoi) y.push(lanLoi);
  else if (!ghi && cau[0]) y.push(rutGon(hoa(cau[0]), 300));
  const thongTin = sach(bc.thong_tin_shop);
  if (thongTin) y.push(rutGon(thongTin, 240));
  if (!y.length)
    y.push(
      nganh
        ? `${hoa(nganh)} từ ${shop}: xem video để biết chi tiết nhé.`
        : `Xem video để biết thêm chi tiết nhé, mọi thắc mắc cứ nhắn ${shop}.`,
    );
  // Hashtag: bắt buộc của shop → tên kênh → ngành (theo hồ sơ + chữ trong video) → xu hướng chung, đủ 6
  const tagVid = [];
  const tagHs = [];

  const chuVid = [loi, ghi, tenFile].join(' ');
  for (const [re, reKhong, ds] of TAG_NGANH) {
    if (re.test(chuVid) || (!/[^\x00-\x7F]/.test(tenFile) && reKhong.test(boDau(tenFile))))
      tagVid.push(...ds);
    else if (re.test([nganhDay, thongTin].join(' '))) tagHs.push(...ds);
  }
  const tuNganh = nganhDay
    ? nganhDay
        .split(/\s*[,/;&]\s*|\s+và\s+/)
        .map(bo)
        .filter((t) => t.length > 2)
        .slice(0, 2)
    : [];
  const coDinh = (bc.hashtag_co_dinh || []).map(bo);
  const tuKhoa = chuDe && chuDe.split(' ').length <= 3 ? [bo(chuDe).slice(0, 20)] : [];
  const gop = [
    ...coDinh,
    bo(shop),
    ...tagVid.slice(0, 3),
    ...tuNganh,
    ...tagHs.slice(0, 2),
    ...tuKhoa,
    ...TAG_CHUNG.slice(hat % 3),
  ];
  const tag = [
    ...new Set(gop.filter((t) => t && t.length > 2 && t.length <= 24 && t !== 'shop')),
  ].map((t) => '#' + t);
  const hashtag = tag.slice(0, Math.max(6, coDinh.filter((t) => t.length > 2).length));
  const moTa = [...y, chon(CTA, 1), shop && shop !== 'shop' ? shop : '']
    .filter(Boolean)
    .join('\n\n'); // hook, tiêu đề, hashtag đã được publisher.mjs ghép riêng: không lặp lại ở đây
  // Chữ cho ảnh bìa khi không có AI: NGẮN (tối đa 5 chữ) để đè lên khung hình vẫn rõ, không dài như tiêu đề
  const tu = chuDe.replace(/…$/, '').split(' ').filter(Boolean);
  const ngan = tu.length ? tu.slice(0, 5).join(' ') : '';
  const goiY = ['MỚI VỀ', 'XEM LÀ MÊ', 'GIÁ TỐT', 'ĐÁNG THỬ', 'CHỐT ĐƠN NGAY', 'HÀNG HAY'];
  const bia = [];
  if (ngan) bia.push({ to: ngan.toUpperCase(), nho: shop !== 'shop' ? shop : '' });
  bia.push({ to: chon(goiY, 2), nho: ngan || (shop !== 'shop' ? shop : '') });
  bia.push({ to: chon(goiY, 4), nho: shop !== 'shop' ? shop : ngan || '' });
  return {
    tieu_de: tieuDe,
    hook,
    mo_ta: moTa.slice(0, 2500),
    hashtag,
    bia: bia.slice(0, 3),
  };
}
// Cổng kiểm cuối trước MỌI lần đăng (bấm tay, tự đăng, hẹn giờ, gửi từ xa): chữ phải có nghĩa, không chứa câu lỗi của AI
export function kiemChu(job, kid) {
  const nen = ntCua(kid);
  const n = job.noi_dung?.[nen] || {};
  const td = String(n.tieu_de || '').trim();
  const mt = String(n.mo_ta || '').trim();
  const tenNt = TEN_NT[nen] || nen;
  if (AI.noiDungHong({ [nen]: n }))
    throw new Error(
      `${tenNt}: chữ đang có câu kiểu "chưa xác định được nội dung video" (AI chưa xem được video). Bấm ✨ Viết lại hoặc tự sửa chữ rồi đăng`,
    );
  if (Array.from(td).length < 6 && !mt)
    throw new Error(
      `${tenNt}: chưa có tiêu đề / mô tả${job.ai_loi ? ' (AI chưa viết được: ' + job.ai_loi + ')' : ''}. Bấm ✨ Viết lại hoặc tự gõ rồi đăng`,
    );
}

// Bài đã đăng gần đây của cùng hồ sơ shop (tiêu đề + hashtag): AI viết đúng chủ đề, giọng kênh khi không xem / nghe được video
function baiCuCua(job) {
  const out = [];
  for (const j of ds()) {
    if (
      j.id === job.id ||
      j.loai !== 'video' ||
      (j.ho_so || '') !== (job.ho_so || '') ||
      !j.noi_dung ||
      AI.noiDungHong(j.noi_dung)
    )
      continue;
    if (!Object.values(j.dang || {}).some((d) => d?.trang_thai === 'xong')) continue;
    const n = j.noi_dung.tiktok?.tieu_de
      ? j.noi_dung.tiktok
      : j.noi_dung.youtube?.tieu_de
        ? j.noi_dung.youtube
        : j.noi_dung.facebook || {};
    const td = String(n.tieu_de || '')
      .replace(/\s+/g, ' ')
      .trim();
    if (td.length < 6) continue;
    out.push({
      tieu_de: td.slice(0, 120),
      hashtag: (n.hashtag || []).slice(0, 8).join(' '),
      luc: j.tao_luc || 0,
    });
  }
  return out.sort((a, b) => b.luc - a.luc).slice(0, 6);
}

function apDung(job, kq) {
  job.noi_dung = kq.noi_dung;
  job.goi_y_tieu_de = kq.goi_y_tieu_de;
  job.chu_bia = kq.anh_bia || [];
  job.khan_gia = kq.khan_gia || null;
  if (kq.san_pham) job.san_pham_video = kq.san_pham;
  job.kiem_tra = {
    dat_yeu_cau: kq.dat_yeu_cau,
    ly_do: kq.ly_do,
    noi_dung_clip: kq.noi_dung_clip,
  };
  job.nguon_ai = kq.nguon_ai;
  job.model_ai = kq.model_ai || '';
  if (kq.chinh_sach?.length)
    job.canh_bao = `Nội dung có chỗ dễ vi phạm chính sách nền tảng (${kq.chinh_sach.join(', ')}): xem lại, sửa rồi bấm Đăng`;
}

// Chỉ thay 1 phần (tiêu đề + hook / mô tả / hashtag) bằng bản AI vừa viết; phần khác, ảnh bìa, thông số giữ nguyên
function apPhan(job, kq, phan) {
  const cu = job.noi_dung || {};
  const moi = kq.noi_dung || {};
  const truong = phan === 'tieu_de' ? ['tieu_de', 'hook'] : [phan];
  job.noi_dung = { ...cu };
  for (const nt of Object.keys(moi)) {
    const chep = {};
    for (const k of truong) if (moi[nt]?.[k] !== undefined) chep[k] = moi[nt][k];
    job.noi_dung[nt] = { ...(cu[nt] || {}), ...chep };
  }
  if (phan === 'tieu_de' && kq.goi_y_tieu_de) job.goi_y_tieu_de = kq.goi_y_tieu_de;
  job.nguon_ai = kq.nguon_ai;
  job.model_ai = kq.model_ai || '';
}

async function xuLy(job, yeuCauThem, chiPhanTich = false, phan = '') {
  const thuMuc = path.join(THU_MUC_VIEC, job.id);
  fs.mkdirSync(thuMuc, { recursive: true });
  job.trang_thai = 'dang-xu-ly';
  job.xl_luc = Date.now();
  job.loi = '';
  job.canh_bao = '';
  const buoc = (b) => {
    job.buoc = b;
    job.buoc_luc = Date.now();
    luu();
  };
  if (!fs.existsSync(job.file))
    throw new Error('File không còn trong thư mục lưu (đã bị xóa hoặc chuyển đi)');
  if (job.studio && !job.studio.xong) await xuLyStudio(job, thuMuc, buoc);
  if (!job.thong_tin?.giay) {
    buoc('Đọc video');
    job.thong_tin = await XL.thongTin(job.file);
    if (!job.thong_tin.giay || !job.thong_tin.rong)
      throw new Error('Không đọc được video (file hỏng hoặc không phải video)');
  }
  if (!job.anh_bia || !fs.existsSync(job.anh_bia)) {
    buoc('Tạo ảnh bìa');
    job.anh_bia = await XL.anhBia(job.file, job.thong_tin, thuMuc);
  }
  buoc('Cắt khung hình cho AI xem');
  const khung = await XL.catKhung(job.file, job.thong_tin, thuMuc);
  job.so_khung = khung.length;
  job.khung_loi = khung.length ? '' : khung.loi || 'không rõ';

  // Nghe lời nói: bộ nghe trên máy (nếu có) -> nghe qua mạng bằng khóa Groq miễn phí -> gửi thẳng âm thanh cho Gemini
  const coAi = AI.dsCheDo().length > 0;
  const daNghe = new Set(
    String(job.da_nghe || (typeof job.loi_noi === 'string' ? 'may' : ''))
      .split(',')
      .filter(Boolean),
  );
  let amThanh = '';
  if (!job.loi_noi && job.thong_tin.co_tieng && caiDat().nghe_giong.bat) {
    if (XL.coWhisper() && !daNghe.has('may')) {
      buoc('Nghe lời nói trong video');
      daNghe.add('may');
      try {
        job.loi_noi = await XL.ngheGiong(job.file, job.thong_tin, thuMuc);
      } catch {
        job.loi_noi = '';
      }
    }
    if (
      !job.loi_noi &&
      coAi &&
      ((AI.coNgheMang() && !daNghe.has('mang')) || AI.aiNgheDuocAmThanh())
    ) {
      buoc('Tách tiếng để AI nghe');
      try {
        amThanh = await XL.tachTieng(job.file, job.thong_tin, thuMuc);
      } catch {
        amThanh = '';
      }
      if (amThanh && AI.coNgheMang() && !daNghe.has('mang')) {
        buoc('Nghe lời nói trong video');
        daNghe.add('mang');
        try {
          job.loi_noi = await AI.ngheMang(amThanh);
        } catch {
          /* để AI viết theo hình */
        }
      }
    }
  }
  if (typeof job.loi_noi !== 'string') job.loi_noi = '';
  job.da_nghe = [...daNghe].join(',');

  const dungMau = (canhBao) => {
    const m = AI.mau(job);
    if (!job.noi_dung) {
      job.noi_dung = {
        tiktok: m.tiktok,
        facebook: m.facebook,
        youtube: m.youtube,
        shopee: m.shopee,
      };
      job.goi_y_tieu_de = m.goi_y_tieu_de;
      job.nguon_ai = 'mau';
    }
    job.canh_bao = canhBao;
  };
  {
    buoc('AI đang xem video và viết nội dung');
    try {
      const kgCu = job.khan_gia; // AI viết lại cùng video: thông số khán giả giữ nguyên
      const kqAi = await AI.vietNoiDung({
        job,
        khung,
        loiNoi: job.loi_noi,
        amThanh,
        yeuCauThem,
        tieuDeTot: KENH.tieuDeTot(
          6,
          kenhCuaViec(job).map((k) => k.id),
        ),
        khanGiaTruoc: khanGiaTruocCua(job),
        baiCu: baiCuCua(job),
      });
      if (chiPhanTich) {
        job.khan_gia = kqAi.khan_gia || null;
        if (kqAi.san_pham) job.san_pham_video = kqAi.san_pham;
      } // chỉ phân tích: giữ nguyên nội dung chủ shop đã có
      else if (phan) apPhan(job, kqAi, phan);
      else apDung(job, kqAi);
      if (kgCu) job.khan_gia = kgCu;
      else {
        if (!job.khan_gia && kqAi.khan_gia) job.khan_gia = kqAi.khan_gia;
        giuNhatQuan(job);
      } // cùng 1 lần gọi AI trả luôn khán giả, điểm viral, key vàng
      job.ai_loi = '';
    } catch (e) {
      if (chiPhanTich) job.canh_bao = `AI chưa phân tích được (${e.message}). Bấm ⚡ để thử lại.`;
      else if (phan) {
        // Không thẻ đỏ / vàng: viết lại phần đó theo mẫu (mỗi lần ra bản khác), lý do kỹ thuật chỉ ghi nhật ký
        console.log(
          `[ai] ${job.ten_goc || job.id}: AI chưa viết lại được ${PHAN_VIET[phan]} (${String(e.message).slice(0, 300)}) → viết theo mẫu`,
        );
        job.ai_ly_do = String(e.message).slice(0, 400);
        goiYDangNhapAi(job);
        const { bia: biaMau0, ...nd } = vietTheoMau(job);
        apPhan(
          job,
          {
            noi_dung: Object.fromEntries(
              NEN_TANG.map((nt) => [
                nt,
                {
                  ...nd,
                  tieu_de: nt === 'youtube' ? nd.tieu_de.slice(0, 100) : nd.tieu_de,
                },
              ]),
            ),
            nguon_ai: 'mau',
          },
          phan,
        );
        job.ghi_chu_ai = `✍ Viết nhanh ${PHAN_VIET[phan]} theo mẫu, bấm ✨ Viết lại để AI viết hay hơn`;
      } else aiChuaViet(job, e.message);
    }
  }
  if (!chiPhanTich && (!phan || phan === 'tieu_de'))
    try {
      // viết lại cả bài hoặc chỉ Tiêu đề: làm lại ảnh bìa (chữ hook nằm trên bìa)
      buoc('Làm ảnh bìa 3 mẫu');
      const n = job.noi_dung?.tiktok || job.noi_dung?.youtube || job.noi_dung?.facebook || {};
      const goi = (job.goi_y_tieu_de || []).map(String);
      // Chữ AI viết riêng cho ảnh bìa; thiếu thì lấy hook / gợi ý (dòng nhỏ để trống)
      const cau = [...(job.chu_bia || [])];
      const dsChu = [n.hook, goi[0], goi[1], goi[2], n.tieu_de]
        .map((x) => String(x || '').trim())
        .filter(Boolean);
      // Chữ đè lên ảnh phải NGẮN: ưu tiên câu <= 7 chữ, câu dài thì lấy 6 chữ đầu
      const ngan = dsChu
        .filter((x) => x.split(/\s+/).length <= 7)
        .concat(
          dsChu
            .filter((x) => x.split(/\s+/).length > 7)
            .map((x) =>
              x
                .split(/\s+/)
                .slice(0, 6)
                .join(' ')
                .replace(/[,;:\s]+$/, ''),
            ),
        );
      for (const s of ngan)
        if (cau.length < 3 && !cau.some((c) => c.to === s)) cau.push({ to: s, nho: '' });
      if (cau.length && khung.length) {
        const mau = chonMauBia(job, cau);
        job.bia_lan = (job.bia_lan || 0) + 1;
        job.bia_mau = await XL.lamAnhBia(
          khung,
          cau,
          thuMuc,
          job.thong_tin,
          job.file,
          mau,
          job.bia_lan - 1,
        );
        job.bia_mau_id = mau.map((m) => m.id).slice(0, job.bia_mau.length);
        job.bia_chon = 0;
        if (job.bia_mau_id.length) TVB.nhoDaDung(job.ho_so, job.bia_mau_id);
      }
    } catch {
      /* không làm được ảnh bìa thì vẫn đăng bình thường */
    }
  for (const f of khung) fs.rmSync(f, { force: true });
  if (amThanh) fs.rmSync(amThanh, { force: true });
  job.trang_thai = 'cho-duyet';
  job.buoc = '';
  job.xu_ly_xong_luc = Date.now();
  capNhatTongThe(job);
  luu();
  if (chiPhanTich || phan) return;

  // Việc tự làm sau khi AI viết xong (chỉ làm 1 lần cho mỗi video): tự đăng ngay hoặc tự xếp vào lịch
  const sauAi = job.sau_ai || 'cho-duyet';
  if (sauAi !== 'cho-duyet' && !job.da_tu_dong && !job.canh_bao) {
    const viec = sauAi === 'len-lich' ? 'lên lịch' : 'đăng';
    if (job.kiem_tra?.dat_yeu_cau === false)
      job.canh_bao = `AI thấy video có vấn đề nên chưa tự ${viec}: ${job.kiem_tra.ly_do}`;
    else if (job.nguon_ai === 'mau')
      job.canh_bao = `Đây là nội dung mẫu (chưa có AI) nên chưa tự ${viec}: sửa nội dung rồi bấm Đăng`;
    else {
      try {
        if (sauAi === 'len-lich') hen(job.id);
        else dang(job.id);
        job.da_tu_dong = true;
      } catch (e) {
        job.canh_bao = `Chưa tự ${viec} được: ${e.message}`;
      }
    }
    luu();
  }
}

// ---------- Đăng: mỗi kênh 1 hàng đợi chạy song song ----------
const hangDang = {};
const hangCua = (kid) => (hangDang[kid] = hangDang[kid] || []);
const dangChay = {};
const dangChuyenFile = new Map();
const DANG_BAN = ['xong', 'dang', 'cho']; // nền tảng đã đăng / đang đăng thì không đụng tới nữa

const canDuyetDt = (job) => Boolean(job.dt_cho_duyet && !job.dt_duyet_luc);

export function banDuyetDt(job) {
  if (
    !canDuyetDt(job) ||
    job.trang_thai !== 'cho-duyet' ||
    !job.studio?.xong ||
    !job.noi_dung ||
    !job.file ||
    !fs.existsSync(job.file) ||
    !duongAnhBia(job) ||
    !fs.existsSync(duongAnhBia(job))
  )
    return '';
  const video = fs.statSync(job.file);
  const bia = fs.statSync(biaDangChon(job) || duongAnhBia(job));
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        job.noi_dung,
        job.tuy_chon,
        job.nen_tang,
        job.xl_luc,
        job.bia_chon,
        video.size,
        video.mtimeMs,
        bia.size,
        bia.mtimeMs,
      ]),
    )
    .digest('hex');
}

function kiemTruocKhiDang(job, duyetDt = false) {
  if (!job) throw new Error('Không thấy video');
  if (job.loai !== 'video') throw new Error('Chỉ đăng được video');
  if (job.chi_chuyen || (job.studio && job.studio.thu !== 1))
    throw new Error('Đây là file chuyển riêng hoặc clip nguồn');
  if (canDuyetDt(job) && !duyetDt)
    throw new Error('Mở bản dựng trên điện thoại và duyệt video, ảnh bìa, caption trước khi đăng');
  if (job.studio && !job.studio.xong) throw new Error('Lượt dựng chưa có MP4 hoàn chỉnh để đăng');
  if (['dang-tai', 'cho-xu-ly', 'dang-xu-ly'].includes(job.trang_thai))
    throw new Error('Video chưa xử lý xong');
  // Nội dung kiểu "Chưa xác định được nội dung video" (AI không xem được video): không đăng lên mạng
  if (job.noi_dung && AI.noiDungHong(job.noi_dung))
    throw new Error(
      'Nội dung đang có câu kiểu "chưa xác định được nội dung video": bấm AI viết lại (hoặc sửa tay tiêu đề, mô tả) rồi đăng',
    );
}
// Các kênh (mã kênh) cần đăng / hẹn: theo danh sách gửi kèm, không có thì theo các kênh đang tick của video
// danhDau: kênh đã tick mà MÁY NÀY chưa đăng nhập thì ghi rõ trên thẻ video (vàng, có nút Đăng nhập), không lẳng lặng bỏ qua
function ntCanLam(job, chon, danhDau = false) {
  const hopLe = kenhCuaViec(job).map((k) => k.id);
  let muon = (
    Array.isArray(chon) && chon.length ? chon : hopLe.filter((k) => job.nen_tang?.[k])
  ).filter((k) => hopLe.includes(k));
  if (!muon.length) throw new Error('Chưa chọn kênh nào để đăng');
  const daNoi = muon.filter((k) => KENH.daKetNoi(k));
  const chuaNoi = muon.filter((k) => !daNoi.includes(k));
  if (danhDau && chuaNoi.length) danhDauChuaDn(job, chuaNoi);
  if (!daNoi.length)
    throw new Error(
      `Máy này chưa đăng nhập ${chuaNoi.map((k) => HS.tenDayDu(k)).join(', ')}: bấm Đăng nhập (thẻ video hoặc Cài đặt › Hồ sơ và kênh), xong bấm Đăng lại`,
    );
  muon = daNoi;
  const can = muon.filter((nt) => !DANG_BAN.includes(job.dang?.[nt]?.trang_thai));
  if (!can.length) throw new Error('Các kênh đã chọn đều đã đăng hoặc đang đăng');
  return can;
}

// 🔑 Kênh chưa đăng nhập trên máy này: không phải lỗi đỏ, ghi chua_dn để giao diện hiện Máy này chưa đăng nhập X + nút Đăng nhập
const tenKenhDn = (kid) => {
  try {
    return HS.tenDayDu(kid);
  } catch {
    return kid;
  }
};
const cauChuaDn = (kid) => `Máy này chưa đăng nhập ${tenKenhDn(kid)}`;
function danhDauChuaDn(job, ds) {
  job.dang = job.dang || {};
  for (const kid of ds) {
    if (DANG_BAN.includes(job.dang[kid]?.trang_thai) || job.dang[kid]?.trang_thai === 'hen')
      continue;
    job.dang[kid] = {
      trang_thai: 'loi',
      chua_dn: true,
      loi: cauChuaDn(kid),
      luc: Date.now(),
    };
  }
  capNhatTongThe(job);
  luu();
}

// Tiếp tục sau Dừng khẩn cấp: mọi lượt bị dừng trở lại hàng chờ, giữ nguyên giờ hẹn / kiểu đăng cũ
export function tiepTucSauDung() {
  const nts = new Set();
  for (const job of DS) {
    for (const [nt, d] of Object.entries(job.dang || {})) {
      if (!d?.dung_kc) continue;
      job.dang[nt] = { ...(d.truoc || {}), trang_thai: 'cho', luc: Date.now() };
      hangCua(nt).push(job.id);
      nts.add(nt);
    }
    capNhatTongThe(job);
  }
  luu();
  for (const nt of nts) chayDang(nt);
  return nts.size;
}
CB.datTiepTuc(tiepTucSauDung);
// ↻ Đăng lại ở ô kênh của Trung tâm chỉ huy: chạy lại từ đầu quy trình của riêng kênh đó.
// Ô đang chạy / kẹt: hủy lượt đang chạy (đóng cửa sổ) rồi mới chạy lại.
// Ô đã đăng xong: chủ shop đã xác nhận trên bảng (tránh đăng trùng), link cũ giữ ở dang_cu.
CB.datDangLai(async (id, kid) => {
  const job = lay(id);
  if (!job) throw new Error('Video không còn trong danh sách');
  const d = job.dang?.[kid];
  if (d && ['dang', 'cho'].includes(d.trang_thai)) {
    d.loi_huy = 'Đăng lại từ đầu (bấm ↻ ở Trung tâm chỉ huy)';
    boLuot(job, kid);
    for (let i = 0; i < 24 && LUOT[kid]?.id === job.id; i++)
      await new Promise((r) => setTimeout(r, 500));
    await new Promise((r) => setTimeout(r, 1500));
  }
  const d2 = job.dang?.[kid];
  if (d2?.trang_thai === 'xong') {
    job.dang_cu = {
      ...(job.dang_cu || {}),
      [kid]: [
        ...((job.dang_cu || {})[kid] || []),
        { link: d2.link || '', id_nt: d2.id_nt || '', luc: d2.luc || 0 },
      ].slice(-5),
    };
    delete job.dang[kid];
  } else if (d2 && ['dang', 'cho', 'huy'].includes(d2.trang_thai)) delete job.dang[kid];
  else if (d2) delete d2.dung_kc;
  return dang(id, [kid]);
});
// 🗑 Hủy đăng / ✕ Hủy ở Trung tâm chỉ huy: 1 kênh của 1 video về "Chưa đăng" (xám), ghi giờ hủy; YouTube nhớ mã bản nháp để nhắc xóa tay
CB.datHuyMot((id, kid, ytNhap = '') => {
  const job = lay(id);
  if (!job) return;
  const d = job.dang?.[kid];
  if (d && ['cho', 'dang'].includes(d.trang_thai)) boLuot(job, kid);
  if (d && d.trang_thai !== 'xong' && d.trang_thai !== 'hen') delete job.dang[kid];
  job.huy_luc = { ...(job.huy_luc || {}), [kid]: Date.now() };
  if (ytNhap) job.yt_nhap_bo = { ...(job.yt_nhap_bo || {}), [kid]: ytNhap };
  capNhatTongThe(job);
  luu();
});
// Hủy & đóng: các lượt đã dừng thành "đã hủy" (muốn đăng thì bấm Đăng lại ở video)
CB.datHuy(() => {
  for (const job of DS) {
    for (const [nt, d] of Object.entries(job.dang || {})) {
      // Khách chủ động hủy: không phải lỗi. Kênh về "Chưa đăng" (xám), chỉ ghi giờ hủy để hiện 1 dòng nhỏ
      if (d?.dung_kc) {
        delete job.dang[nt];
        job.huy_luc = { ...(job.huy_luc || {}), [nt]: Date.now() };
      }
    }
    capNhatTongThe(job);
  }
  luu();
});

// ---------- Hủy đăng / đã đăng tay (bấm ở viên "Đang đăng") + tự chống kẹt ----------
const HUY_TAY = new Set(); // `${id}|${kênh}`: lượt đang chạy đã bị hủy / đánh dấu tay, kết quả về sau không ghi đè
const LUOT = {}; // kênh → { id video đang chạy, huy(): nhả hàng ngay }
function boLuot(job, kid) {
  const d = job.dang?.[kid];
  if (d?.trang_thai === 'cho') {
    const h = hangCua(kid);
    for (let i = h.indexOf(job.id); i >= 0; i = h.indexOf(job.id)) h.splice(i, 1);
  } else if (d?.trang_thai === 'dang') {
    CB.huyKenh(kid, d.loi_huy || 'Đã hủy đăng').catch(() => {});
    if (LUOT[kid]?.id === job.id) {
      HUY_TAY.add(`${job.id}|${kid}`);
      LUOT[kid].huy(); // vòng chayDang đi tiếp ngay, lượt "Chờ lượt" phía sau chạy liền
    }
    setTimeout(() => chayDang(kid), 0); // lượt mồ côi (không có vòng nào chạy): vẫn khởi động hàng
  }
}
// "Đăng ngay" ở viên Chờ lượt: hủy lượt đang chiếm kênh (thường là lượt kẹt), đưa video này lên đầu hàng
export function dangNgay(id, kid) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  if (job.dang?.[kid]?.trang_thai !== 'cho')
    throw new Error('Video này không còn chờ lượt ở kênh này');
  const h = hangCua(kid);
  for (let i = h.indexOf(id); i >= 0; i = h.indexOf(id)) h.splice(i, 1);
  h.unshift(id);
  const dangId = LUOT[kid]?.id || DS.find((j) => j.dang?.[kid]?.trang_thai === 'dang')?.id;
  if (dangId && dangId !== id) huyDangNt(dangId, kid, 'Đã hủy để đăng video khác trước');
  luu();
  chayDang(kid);
  return true;
}
export function huyDangNt(id, kid, ly = 'Đã hủy đăng', them = {}) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  const d = job.dang?.[kid];
  if (!d || !['cho', 'dang'].includes(d.trang_thai))
    throw new Error('Kênh này không còn đang đăng');
  d.loi_huy = ly;
  boLuot(job, kid);
  if (ly === 'Đã hủy đăng' && !Object.keys(them).length) {
    // Khách bấm Hủy: không phải lỗi, kênh về "Chưa đăng" (xám), không vào bộ lọc Lỗi
    delete job.dang[kid];
    job.huy_luc = { ...(job.huy_luc || {}), [kid]: Date.now() };
  } else
    job.dang[kid] = {
      trang_thai: 'loi',
      loi: `${ly}: bấm ⟳ để đăng lại`,
      da_huy: true,
      luc: Date.now(),
      ...them,
    };
  capNhatTongThe(job);
  luu();
  return true;
}
export function huyTatCaDang(id) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  const ds = Object.entries(job.dang || {})
    .filter(([, d]) => ['cho', 'dang'].includes(d?.trang_thai))
    .map(([k]) => k);
  if (!ds.length) throw new Error('Video này không còn kênh nào đang đăng');
  for (const k of ds) huyDangNt(id, k);
  return ds;
}
// Chủ shop đã tự đăng trên nền tảng: đánh dấu đã đăng (xanh), link không bắt buộc, đóng cửa sổ đăng của kênh
export function daDangTay(id, kid, link = '') {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  if (!kenhCuaViec(job).some((k) => k.id === kid)) throw new Error('Không thấy kênh này');
  link = String(link || '').trim();
  if (link && !/^https?:\/\/\S+$/i.test(link))
    throw new Error('Link video không đúng (phải bắt đầu bằng https://)');
  if (job.dang?.[kid]) boLuot(job, kid);
  job.dang = job.dang || {};
  job.dang[kid] = {
    trang_thai: 'xong',
    link,
    ghi_chu: 'Chủ shop đánh dấu đã đăng tay',
    tay: true,
    luc: Date.now(),
  };
  capNhatTongThe(job);
  luu();
  return true;
}
// Chống kẹt: lượt chuột bay không có thao tác mới quá 5 phút (bước chờ video tải lên: 20 phút) thì tự chuyển lỗi
function kiemKet() {
  for (const job of DS) {
    for (const [kid, d] of Object.entries(job.dang || {})) {
      if (d?.trang_thai !== 'dang') continue;
      // Lượt mồ côi: ghi "đang đăng" mà không có vòng đăng nào chạy cho nó (kẹt từ bản cũ) → gỡ ngay, nhả hàng
      if (LUOT[kid]?.id !== job.id) {
        if (Date.now() - (d.luc || 0) > 20000) {
          try {
            huyDangNt(
              job.id,
              kid,
              'Bị gián đoạn: lượt đăng không còn chạy. Xem trên nền tảng đã có bài chưa rồi mới',
              { gian_doan: true },
            );
          } catch {
            /* bỏ qua */
          }
        }
        continue;
      }
      const h = CB.hoatDong(kid);
      // Không qua chuột bay (đăng bằng API / đang chuyển định dạng): cho 30 phút
      const moc = h ? h.luc : d.luc || Date.now();
      const buoc = h ? h.buoc : 'tải video lên';
      const han = !h
        ? 30 * PHUT
        : /chờ|tải video lên|đang tải|đăng nhập/i.test(buoc)
          ? 20 * PHUT
          : 5 * PHUT;
      if (Date.now() - moc > han && /lấy link/i.test(buoc)) {
        // Video đã đăng xong trên nền tảng, chỉ kẹt lúc lấy link: ghi ĐÃ ĐĂNG (không phải lỗi), link tự tìm sau
        try {
          boLuot(job, kid);
          job.dang[kid] = {
            trang_thai: 'xong',
            link: '',
            ghi_chu: 'Đã đăng; chưa lấy được link, phần mềm tự tìm lại',
            luc: Date.now(),
          };
          capNhatTongThe(job);
          luu();
          henTimLink(job.id, kid);
        } catch {
          /* bỏ qua */
        }
      } else if (Date.now() - moc > han) {
        try {
          huyDangNt(
            job.id,
            kid,
            `Lỗi: đứng quá lâu ở bước "${buoc}" (${Math.round(han / PHUT)} phút không có thao tác mới). Video CÓ THỂ ĐÃ ĐĂNG, xem trên kênh trước khi đăng lại`,
            { dung_lau: true },
          );
        } catch {
          /* bỏ qua */
        }
      }
    }
  }
}
CB.datLichSu(() =>
  DS.flatMap((j) =>
    Object.entries(j.dang || {})
      .filter(([, d]) => ['xong', 'loi'].includes(d?.trang_thai))
      .map(([kid, d]) => ({
        id: j.id + kid,
        kid,
        nt: ntCua(kid),
        ten: String(j.noi_dung?.tieu_de || j.ten || j.ten_goc || '').slice(0, 90),
        trang_thai: d.trang_thai,
        link: d.link || '',
        loi: d.loi || '',
        xong_luc: d.luc || 0,
        // : ảnh thu nhỏ thống nhất: ảnh bìa đã chọn, chưa có thì khung hình rõ nhất; kèm thời lượng
        anh: CB.urlTep(biaDangChon(j) || j.anh_bia),
        giay: j.thong_tin?.giay || 0,
      })),
  ).sort((a, b) => b.xong_luc - a.xong_luc),
);

// Link các video đã đăng trước của kênh: để chuột bay nhận ra đâu là video MỚI trên trang danh sách
CB.datLinkCu((kid) => DS.map((j) => j.dang?.[kid]?.link).filter(Boolean));
// Viên "Đã đăng" chưa có link đúng video: tìm lại (bấm nút, hoặc tự chạy 2 phút sau khi đăng)
const DANG_TIM = new Set();
export async function timLinkNt(id, kid, { hien = false } = {}) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  const d = job.dang?.[kid];
  if (d?.trang_thai !== 'xong') throw new Error('Kênh này chưa đăng xong');
  if (CB.laLinkVideo(d.link)) return d.link;
  if (DANG_TIM.has(kid)) throw new Error('Đang tìm link ở kênh này, chờ chút');
  DANG_TIM.add(kid);
  try {
    const link = await CB.timLink(kid, job.noi_dung?.tieu_de || '', { hien });
    if (!link) {
      if (hien) henTimLink(id, kid); // khách đang xem trang kênh: phần mềm vẫn tự tìm tiếp ngầm
      throw new Error(
        hien
          ? 'Đã mở trang video của kênh. Nền tảng còn đang xử lý video, có link phần mềm sẽ tự gắn'
          : 'Chưa thấy video trên trang của kênh (nền tảng có thể còn đang xử lý)',
      );
    }
    if (job.dang?.[kid]?.trang_thai === 'xong') {
      job.dang[kid].link = link;
      luu();
    }
    return link;
  } finally {
    DANG_TIM.delete(kid);
  }
}
// ---------- Lượt xem (views.mjs đọc ngầm, ghi vào đây) ----------
export const dsViec = () => DS;
export const kenhBan = (kid) => Boolean(hangCua(kid).length || LUOT[kid]);
export function ghiLuotXem(id, kid, s) {
  const d = lay(id)?.dang?.[kid];
  if (!d || d.trang_thai !== 'xong') return;
  const x = d.xem || { lich: [] };
  const luc = Date.now();
  x.luot = Math.max(0, Math.round(s.luot));
  if (Number.isFinite(s.tim)) x.tim = s.tim;
  if (Number.isFinite(s.bl)) x.bl = s.bl;
  x.luc = luc;
  // giữ 1 điểm mỗi 6 giờ, tối đa 40 điểm (đủ tính mức tăng 24h / 7 ngày)
  const cuoi = x.lich[x.lich.length - 1];
  if (!cuoi || luc - cuoi[0] > 6 * 3600e3) x.lich.push([luc, x.luot]);
  else cuoi[1] = x.luot;
  x.lich = x.lich.slice(-40);
  d.xem = x;
  luu();
}
export function daChucMung(id, kid, moc) {
  const d = lay(id)?.dang?.[kid];
  if (!d) throw new Error('Không thấy video');
  d.moc_da_chuc = Math.max(d.moc_da_chuc || 0, Number(moc) || 0);
  luu();
}
export function danhDauXem(id, kid) {
  const d = lay(id)?.dang?.[kid];
  if (d) {
    d.xem = d.xem || { lich: [] };
    d.xem.thu = Date.now();
  }
}

// Nền tảng (nhất là Facebook) xử lý thước phim vài phút mới hiện trên trang: thử lại sau 2, 5, 10, 20 phút; kênh đang bận đăng video khác thì chờ mốc sau
function henTimLink(id, kid, lan = 0) {
  const MOC = [1, 3, 6, 10, 20];
  if (lan >= MOC.length) return;
  setTimeout(
    async () => {
      const d = lay(id)?.dang?.[kid];
      if (d?.trang_thai !== 'xong' || CB.laLinkVideo(d.link)) return;
      if (hangCua(kid).length || LUOT[kid]) return henTimLink(id, kid, lan + 1);
      const link = await timLinkNt(id, kid).catch(() => '');
      if (!link) henTimLink(id, kid, lan + 1);
    },
    (MOC[lan] - (lan ? MOC[lan - 1] : 0)) * PHUT,
  ).unref?.();
}

export function dang(id, chon, duyetDt = false) {
  const job = lay(id);
  kiemTruocKhiDang(job, duyetDt);
  const can = ntCanLam(job, chon, true);

  for (const nt of can) kiemChu(job, nt);
  if (duyetDt) job.dt_duyet_luc = Date.now();
  job.dang = job.dang || {};
  for (const nt of can) {
    const nhap = job.dang[nt]?.trang_thai === 'loi' ? job.dang[nt].yt_nhap : '';
    job.dang[nt] = {
      trang_thai: 'cho',
      luc: Date.now(),
      ...(nhap ? { yt_nhap: nhap } : {}),
    };
    hangCua(nt).push(id);
  }
  capNhatTongThe(job);
  luu();
  for (const nt of can) chayDang(nt);
  return can;
}

function fileDeDang(job) {
  if (job.file_dang && fs.existsSync(job.file_dang)) return Promise.resolve(job.file_dang);
  if (!dangChuyenFile.has(job.id)) {
    const p = XL.fileDeDang(job.file, job.thong_tin, path.join(THU_MUC_VIEC, job.id))
      .then((f) => {
        job.file_dang = f;
        return f;
      })
      .finally(() => dangChuyenFile.delete(job.id));
    dangChuyenFile.set(job.id, p);
  }
  return dangChuyenFile.get(job.id);
}

async function chayDang(nt) {
  if (dangChay[nt]) return;
  dangChay[nt] = true;
  try {
    while (hangCua(nt).length) {
      const id = hangCua(nt).shift();
      const job = lay(id);
      const cu = job?.dang?.[nt];
      if (!job || cu?.trang_thai !== 'cho') continue;
      // Hẹn ngay trên nền tảng (YouTube, Facebook): tải lên bây giờ, nền tảng tự cho lên bài đúng giờ dù máy đã tắt.
      // Nếu tới lượt mà sát giờ quá (nền tảng đòi hẹn trước ít nhất 10 phút) thì để phần mềm tự đăng đúng giờ.
      let henLuc = cu.day_nt ? cu.hen_luc : 0;
      if (henLuc && henLuc - Date.now() < DANG.henToiThieu(nt)) {
        job.dang[nt] = {
          trang_thai: 'hen',
          hen_luc: henLuc,
          kieu: cu.kieu || 'auto',
          luc: Date.now(),
        };
        capNhatTongThe(job);
        luu();
        continue;
      }
      job.dang[nt] = { ...cu, trang_thai: 'dang', luc: Date.now() };
      luu();
      // Hủy / chống kẹt nhả hàng đợi NGAY, kể cả khi lượt cũ treo cứng không bao giờ trả lời
      const huyP = new Promise((_, rej) => {
        LUOT[nt] = { id, huy: () => rej(new Error('Đã hủy đăng')) };
      });
      huyP.catch(() => {});
      try {
        const kq = await Promise.race([
          huyP,
          (async () => {
            if (!fs.existsSync(job.file)) throw new Error('File không còn trong thư mục lưu');
            kiemChu(job, nt);
            const file = await fileDeDang(job);
            if (henLuc && henLuc - Date.now() < DANG.henToiThieu(nt) - 2 * PHUT) henLuc = 0; // chuyển định dạng lâu quá, sát giờ rồi: đăng luôn
            return DANG.dangLen(nt, job, file, { henLuc });
          })(),
        ]);
        if (HUY_TAY.delete(`${id}|${nt}`) && job.dang[nt]?.tay) {
          capNhatTongThe(job);
          luu();
          continue;
        } // đã đánh dấu đăng tay: giữ
        job.dang[nt] = {
          trang_thai: 'xong',
          link: kq.link,
          id_nt: String(kq.id || ''),
          ghi_chu: kq.ghi_chu || '',
          luc: Date.now(),
          ...(kq.bang_chung ? { bang_chung: kq.bang_chung } : {}),
          ...(kq.sai_kenh ? { sai_kenh: kq.sai_kenh } : {}),
        };

        if (
          !CB.laLinkVideo(kq.link) &&
          !kq.da_hen &&
          (() => {
            try {
              return CB.laKenhTrinhDuyet(nt);
            } catch {
              return false;
            }
          })()
        )
          henTimLink(id, nt);
        thongBaoMay(
          '✅ Đã đăng xong thưa ngài!',
          `${TEN_NT[ntCua(nt)] || nt}: ${String(job.ten_goc || '').slice(0, 60)}${kq.link ? '\n' + kq.link : ''}`,
        );
        // : video hẹn giờ trên nền tảng (chuột bay) chưa có link công khai: tới giờ lên bài + 3 phút mới đi tìm link
        if (
          henLuc &&
          kq.da_hen &&
          !CB.laLinkVideo(kq.link) &&
          (() => {
            try {
              return CB.laKenhTrinhDuyet(nt);
            } catch {
              return false;
            }
          })()
        ) {
          setTimeout(
            () => henTimLink(id, nt),
            Math.max(0, henLuc - Date.now()) + 3 * PHUT,
          ).unref?.();
        }
        if (henLuc && kq.da_hen) {
          Object.assign(job.dang[nt], { hen_luc: henLuc, hen_tren_nt: true });
          KENH.ghiGioThat(nt, kq.id, henLuc);
        } else if (cu.hen_luc) job.dang[nt].hen_luc = cu.hen_luc;
      } catch (e) {
        if (HUY_TAY.delete(`${id}|${nt}`)) {
          capNhatTongThe(job);
          luu();
          continue;
        } // đã hủy / đánh dấu tay: giữ trạng thái chủ shop chọn
        if (e.message === 'Đã dừng khẩn cấp')
          job.dang[nt] = {
            trang_thai: 'loi',
            loi: 'Đã dừng khẩn cấp: bấm Tiếp tục ở Trung tâm chỉ huy hoặc nút Đăng lại',
            dung_kc: true,
            truoc: { ...cu, trang_thai: 'cho' },
            luc: Date.now(),
          };
        else if (e.lech_kenh)
          job.dang[nt] = {
            trang_thai: 'loi',
            lech_kenh: true,
            loi: e.message,
            luc: Date.now(),
            ...(e.anh ? { anh_loi: e.anh } : {}),
          };
        else if (
          e.can_ket_noi ||
          e.can_dang_nhap ||
          (e instanceof LoiKetNoi && /chưa kết nối|hết hạn kết nối/i.test(String(e.message))) ||
          /^Kênh chưa đăng nhập|đòi đăng nhập/i.test(String(e.message))
        )
          job.dang[nt] = {
            trang_thai: 'loi',
            chua_dn: true,
            loi: cauChuaDn(nt) + ' (hoặc đã bị đăng xuất): bấm Đăng nhập, xong bấm Đăng lại',
            loi_goc: String(e.message || '').slice(0, 300),
            can_ket_noi: true,
            luc: Date.now(),
          };
        else
          job.dang[nt] = {
            trang_thai: 'loi',
            loi: e.message,
            can_ket_noi: e instanceof LoiKetNoi || Boolean(e.can_ket_noi),
            luc: Date.now(),
            ...(e.anh ? { anh_loi: e.anh } : {}),
            ...(e.url_loi ? { url_loi: String(e.url_loi).slice(0, 500) } : {}),
            ...(e.yt_nhap || cu.yt_nhap ? { yt_nhap: e.yt_nhap || cu.yt_nhap } : {}),
          };
      } finally {
        if (LUOT[nt]?.id === id) delete LUOT[nt];
      }
      capNhatTongThe(job);
      luu();
    }
  } finally {
    dangChay[nt] = false;
  }
}

function capNhatTongThe(job) {
  if (
    ['dang-tai', 'cho-xu-ly', 'dang-xu-ly', 'loi'].includes(job.trang_thai) &&
    !Object.keys(job.dang || {}).length
  )
    return;
  const cacNt = Object.values(job.dang || {});
  if (cacNt.some((d) => ['cho', 'dang'].includes(d.trang_thai))) job.trang_thai = 'dang-dang';
  else if (cacNt.some((d) => d.trang_thai === 'hen')) job.trang_thai = 'da-hen';
  else if (
    cacNt.some((d) => d.trang_thai === 'xong') &&
    kenhCuaViec(job)
      .filter((k) => job.nen_tang?.[k.id])
      .every((k) => job.dang?.[k.id]?.trang_thai === 'xong')
  )
    job.trang_thai = 'xong';
  else job.trang_thai = 'cho-duyet';
}

// ---------- Lịch: hẹn giờ đăng (tự chọn giờ vàng hoặc người dùng chọn giờ) ----------
// Các mốc nền tảng này đã có bài / đã hẹn (để giữ khoảng cách và giới hạn số bài mỗi ngày)
const nhoGioVang = new Map();
function gioVangKenh(job) {
  const k =
    kenhCuaViec(job).find((x) => job.nen_tang?.[x.id] && KENH.daKetNoi(x.id)) ||
    kenhCuaViec(job).find((x) => KENH.daKetNoi(x.id));
  if (!k) return null;
  const c = nhoGioVang.get(k.id);
  if (c && Date.now() - c.luc < 60000) return c.v;
  let v = null;
  try {
    const g = LICH.gioVang(k.id);
    v = {
      kenh: k.id,
      nguon: g.nguon,
      gio: (g.gio || []).slice(0, 3).map((x) => x.gio),
    };
  } catch {
    /* bỏ qua */
  }
  nhoGioVang.set(k.id, { luc: Date.now(), v });
  return v;
}

// Giữ thông số AI nhất quán (khách gửi 2 video giống nhau mà ra 2 bộ số khác là mất tin AI)
const chuanNganh = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
function cungVideo(a, b) {
  if (a.id === b.id || a.loai !== 'video' || b.loai !== 'video') return false;
  if (a.dau && b.dau) return a.dau === b.dau && a.kich_thuoc === b.kich_thuoc;
  return (
    a.kich_thuoc === b.kich_thuoc &&
    Math.abs((a.thong_tin?.giay || 0) - (b.thong_tin?.giay || 0)) < 0.05
  );
}
function khanGiaTruocCua(job) {
  return DS.filter((j) => j.id !== job.id && j.khan_gia && (j.ho_so || '') === (job.ho_so || ''))
    .sort((a, b) => b.tao_luc - a.tao_luc)
    .map((j) => j.khan_gia)
    .slice(0, 4);
}
function giuNhatQuan(job) {
  const trung = DS.find((j) => j.khan_gia && cungVideo(j, job));
  if (trung) {
    job.khan_gia = JSON.parse(JSON.stringify(trung.khan_gia));
    return;
  } // cùng 1 video: y hệt
  const k = job.khan_gia;
  if (!k) return;
  const cung = DS.filter(
    (j) =>
      j.id !== job.id &&
      j.khan_gia &&
      (j.ho_so || '') === (job.ho_so || '') &&
      chuanNganh(j.khan_gia.nganh_hang) === chuanNganh(k.nganh_hang),
  ).sort((a, b) => a.tao_luc - b.tao_luc)[0];
  if (cung)
    for (const x of ['nganh_hang', 'tuoi', 'gioi_tinh', 'chan_dung', 'gio_vang'])
      k[x] = cung.khan_gia[x]; // cùng ngành: khán giả như nhau
}

function mocDaCo(nt, truId = '') {
  const out = [];
  const tu = Date.now() - 2 * 86400000;
  for (const j of DS) {
    if (j.id === truId) continue;
    const d = j.dang?.[nt];
    if (!d) continue;
    const t = ['hen', 'cho', 'dang', 'xong'].includes(d.trang_thai) ? d.hen_luc || d.luc || 0 : 0;
    if (t && t > tu) out.push(t);
  }
  return out;
}

const henTrenNt = (nt) => caiDat().lich.hen_tren_nt !== false && DANG.henDuoc(nt);
const phutCho = (nt) => (henTrenNt(nt) ? 25 : 5);

function gioTuDong(job, can) {
  if (caiDat().lich.rieng_tung_nt !== false || can.length === 1) {
    return Object.fromEntries(
      can.map((nt) => [nt, LICH.khungKe(nt, { ban: mocDaCo(nt, job.id), cho: phutCho(nt) })]),
    );
  }
  const t = LICH.khungKeChung(can, {
    ban: can.flatMap((nt) => mocDaCo(nt, job.id)),
    cho: Math.max(...can.map(phutCho)),
  });
  return Object.fromEntries(can.map((nt) => [nt, t]));
}

// Xem trước: nếu bấm hẹn tự động thì từng nền tảng sẽ đăng lúc nào + vài khung giờ vàng sắp tới để chọn tay
export function goiYHen(id, chon) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  let muon;
  try {
    muon = ntCanLam(job, chon, false);
  } catch {
    muon = [];
  }
  const can = muon.filter((nt) => KENH.daKetNoi(nt));
  const tuDong = can.length ? gioTuDong(job, can) : {};
  // Khung giờ để bấm chọn nhanh: gộp giờ vàng sắp tới của mọi nền tảng đã chọn (các nền tảng cùng lên bài vào giờ đó)
  const choChung = can.length ? Math.max(...can.map(phutCho)) : 0;
  const khung = [
    ...new Set(
      can.flatMap((nt) =>
        LICH.goiYKhung(nt, {
          ban: mocDaCo(nt, job.id),
          soLuong: 4,
          cho: choChung,
        }),
      ),
    ),
  ]
    .sort((a, b) => a - b)
    .slice(0, 6);
  return {
    tu_dong: tuDong,
    khung,
    gio_vang: Object.fromEntries(can.map((nt) => [nt, LICH.gioVang(nt)])),
    chua_ket_noi: muon.filter((nt) => !can.includes(nt)),
    // nền tảng nào sẽ được tải lên trước và hẹn ngay trên nền tảng (tắt máy vẫn lên bài)
    tren_nt: Object.fromEntries(can.map((nt) => [nt, henTrenNt(nt)])),
    kieu: caiDat().lich.kieu,
    cach_phut: Number(caiDat().lich.cach_phut) || 120,
    dang_hen: Object.fromEntries(
      Object.entries(job.dang || {})
        .filter(([, d]) => d.trang_thai === 'hen')
        .map(([k, d]) => [k, d.hen_luc]),
    ),
  };
}

// Hẹn giờ đăng. o.luc (mili giây) = tự chọn giờ; không có = phần mềm tự xếp theo giờ vàng + khoảng cách.
// Nền tảng chưa kết nối thì bỏ qua (không hẹn) thay vì để tới giờ mới báo lỗi.
export function hen(id, o = {}) {
  const job = lay(id);
  kiemTruocKhiDang(job);

  const muon = ntCanLam(job, o.chon, true);
  const can = muon.filter((nt) => KENH.daKetNoi(nt));
  if (!can.length)
    throw new Error(
      `Chưa kết nối ${muon.map((k) => HS.tenDayDu(k)).join(', ')}: vào Cài đặt › Hồ sơ và kênh để kết nối trước khi hẹn giờ`,
    );
  let gio;
  if (o.luc) {
    const t = Math.floor(Number(o.luc));
    if (!(t > Date.now() + PHUT)) throw new Error('Giờ hẹn phải sau lúc này ít nhất 1 phút');
    if (t > Date.now() + 180 * 86400000) throw new Error('Chỉ hẹn được trong vòng 6 tháng tới');
    gio = Object.fromEntries(can.map((nt) => [nt, t]));
  } else
    gio = o.gioRieng
      ? Object.fromEntries(can.map((nt) => [nt, o.gioRieng[nt]]))
      : gioTuDong(job, can);
  job.dang = job.dang || {};
  const dayNgay = [];
  for (const nt of can) {
    const kieu = o.luc ? 'chon' : 'auto';
    // YouTube / Facebook: tải lên ngay và hẹn giờ trên chính nền tảng (cần hẹn trước ít nhất ~20 phút).
    // Hẹn xa hơn mức nền tảng cho phép thì phần mềm giữ lịch, khi vào khoảng cho phép sẽ tự tải lên (cho_day_nt).
    const con = gio[nt] - Date.now();
    if (henTrenNt(nt) && con >= 20 * PHUT && con <= DANG.henToiDa(nt)) {
      job.dang[nt] = {
        trang_thai: 'cho',
        hen_luc: gio[nt],
        kieu,
        day_nt: true,
        luc: Date.now(),
      };
      hangCua(nt).push(id);
      dayNgay.push(nt);
    } else
      job.dang[nt] = {
        trang_thai: 'hen',
        hen_luc: gio[nt],
        kieu,
        luc: Date.now(),
        ...(henTrenNt(nt) && con > DANG.henToiDa(nt) ? { cho_day_nt: true } : {}),
      };
  }
  capNhatTongThe(job);
  luu();
  for (const nt of dayNgay) chayDang(nt);
  return gio;
}

// Đăng tự động: phần mềm tự quyết từng kênh. Khung giờ tốt kế tiếp của kênh (đã tính giờ vàng, khoảng cách với bài
// trước, số bài mỗi ngày, lịch đã có) rơi trong 30 phút tới thì ĐĂNG NGAY; xa hơn thì HẸN đúng khung đó (nối tiếp /
// chèn vào chỗ trống của lịch). Trả về { ngay: [kênh], hen: { kênh: giờ }, ly_do: { kênh: câu giải thích } }.
export function tuDong(id, chon) {
  const job = lay(id);
  kiemTruocKhiDang(job);

  const muon = ntCanLam(job, chon, true);
  const can = muon.filter((nt) => KENH.daKetNoi(nt));
  if (!can.length)
    throw new Error(
      `Chưa kết nối ${muon.map((k) => HS.tenDayDu(k)).join(', ')}: bấm "Kết nối ngay" ở kênh đó trước`,
    );
  const gio = gioTuDong(job, can);
  const bayGio = Date.now();
  const ngay = [];
  const henGio = {};
  const lyDo = {};
  for (const nt of can) {
    const t = gio[nt];
    // Lúc này có nằm trong 1 giờ vàng của kênh không (giờ vàng tính theo phút trong ngày)
    const pNay = new Date().getHours() * 60 + new Date().getMinutes();
    const coVang = (LICH.gioVang(nt).gio || []).some((g) => Math.abs(g.phut - pNay) <= 45);
    if (!t || t - bayGio <= 30 * PHUT) {
      ngay.push(nt);
      lyDo[nt] = coVang
        ? 'Đang vào giờ vàng của kênh, khoảng cách với bài trước đã đủ: đăng ngay'
        : 'Kênh đang trống lịch, khoảng cách với bài trước đã đủ: đăng ngay';
    } else {
      henGio[nt] = t;
      const truoc = mocDaCo(nt, job.id).filter((x) => x > bayGio);
      lyDo[nt] = truoc.length
        ? `Kênh đã có ${truoc.length} bài trong lịch: xếp vào khung giờ tốt kế tiếp, giữ khoảng cách giữa các bài`
        : 'Chưa tới giờ vàng của kênh: hẹn đúng giờ vàng kế tiếp để nhiều người xem hơn';
    }
  }
  if (Object.keys(henGio).length) hen(id, { chon: Object.keys(henGio), luc: 0, gioRieng: henGio });
  if (ngay.length) dang(id, ngay);
  return { ngay, hen: henGio, ly_do: lyDo };
}

// Bài báo đã đăng nhưng thật ra chưa lên (anh/chị kiểm tra trên nền tảng không thấy): xóa trạng thái để đăng lại
export function boDaDang(id, kid) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  if (job.dang?.[kid]?.trang_thai !== 'xong')
    throw new Error('Kênh này chưa đăng nên không cần đăng lại');
  delete job.dang[kid];
  capNhatTongThe(job);
  luu();
  return kid;
}

export function huyHen(id, chon) {
  const job = lay(id);
  if (!job) throw new Error('Không thấy video');
  const tatCa = Object.keys(job.dang || {});
  const ds = (Array.isArray(chon) && chon.length ? chon : tatCa).filter(
    (nt) => job.dang?.[nt]?.trang_thai === 'hen',
  );
  const daLen = tatCa.filter((nt) => job.dang[nt].hen_tren_nt && job.dang[nt].hen_luc > Date.now());
  if (!ds.length) {
    if (daLen.length)
      throw new Error(
        `Video đã tải lên và hẹn giờ trên ${daLen.map((k) => HS.tenDayDu(k)).join(', ')}: muốn đổi hay hủy thì làm trong trang quản lý của nền tảng đó`,
      );
    throw new Error('Video này không có lịch hẹn nào');
  }
  for (const nt of ds) delete job.dang[nt];
  capNhatTongThe(job);
  luu();
  return ds;
}

// Video chờ đăng mà phần mềm được tự xếp lịch: nội dung do AI viết (không phải mẫu) và AI không báo cần xem lại
const tuXepDuoc = (j) =>
  j.loai === 'video' &&
  j.trang_thai === 'cho-duyet' &&
  Boolean(j.noi_dung) &&
  !canDuyetDt(j) &&
  j.nguon_ai !== 'mau' &&
  !j.canh_bao &&
  j.kiem_tra?.dat_yeu_cau !== false;
// Đếm cho nút "Xếp lịch tất cả": bao nhiêu video xếp được, bao nhiêu video phải tự xem rồi bấm hẹn
export function demChoXep() {
  const cho = DS.filter((j) => j.loai === 'video' && j.trang_thai === 'cho-duyet');
  const duoc = cho.filter(tuXepDuoc).length;
  return { duoc, can_xem: cho.length - duoc };
}

// Xếp lịch 1 lượt cho mọi video đang chờ đăng (cũ trước, mới sau), mỗi video vào khung giờ kế tiếp
export function xepHet() {
  if (![...HS.bangKenh().values()].some((k) => k.ket_noi))
    throw new Error('Chưa kết nối kênh nào: vào Cài đặt › Hồ sơ và kênh trước');
  const cho = DS.filter(tuXepDuoc).sort((a, b) => a.tao_luc - b.tao_luc);
  let xep = 0;
  for (const job of cho) {
    try {
      hen(job.id);
      xep++;
    } catch {
      /* video này không còn nền tảng nào cần đăng */
    }
  }
  return {
    xep,
    bo_qua: DS.filter((j) => j.loai === 'video' && j.trang_thai === 'cho-duyet').length,
  };
}

// Danh sách sắp đăng (gần nhất trước)
export function sapDang(soLuong = 30) {
  const out = [];
  const bayGio = Date.now();
  const bang = HS.bangKenh();
  for (const j of DS) {
    for (const [kid, d] of Object.entries(j.dang || {})) {
      const nt = ntCua(kid);
      if (!d?.hen_luc) continue;
      const choDang =
        d.trang_thai === 'hen' || (['cho', 'dang'].includes(d.trang_thai) && d.day_nt);
      const daLenNt = d.trang_thai === 'xong' && d.hen_tren_nt && d.hen_luc > bayGio;
      if (!choDang && !daLenNt) continue;
      out.push({
        id: j.id,
        nt,
        kenh: kid,
        ten_kenh: bang.get(kid)?.nhan || TEN_NT[nt] || kid,
        ho_so: j.ho_so || '',
        ten_ho_so: HS.lay(j.ho_so)?.ten || '',
        luc: d.hen_luc,
        kieu: d.kieu || '',
        tren_nt: daLenNt,
        dang_day: d.trang_thai !== 'hen' && !daLenNt,
        cho_day: Boolean(d.cho_day_nt),
        ten: j.noi_dung?.[nt]?.tieu_de || j.noi_dung?.[nt]?.hook || j.ten_goc,
        link: d.link || '',
        // ảnh thu nhỏ thống nhất (): ảnh bìa đã chọn / khung hình + thời lượng
        bia_chon: (j.bia_mau || []).length && j.bia_chon >= 0 ? j.bia_chon : -1,
        bia_v: j.bia_v || 0,
        co_anh_bia: Boolean(j.anh_bia),
        tao_luc: j.tao_luc || 0,
        giay: j.thong_tin?.giay || 0,
      });
    }
  }
  return out.sort((a, b) => a.luc - b.luc).slice(0, soLuong);
}

// Chạy mỗi 15 giây: tới giờ hẹn thì đưa vào hàng đăng
export function kiemLich() {
  const cd = caiDat().lich;
  const bayGio = Date.now();
  let doi = false;
  for (const job of DS) {
    for (const nt of Object.keys(job.dang || {})) {
      const d = job.dang[nt];
      if (d?.trang_thai !== 'hen') continue;
      if (d.hen_luc > bayGio) {
        // Bài hẹn xa nay đã vào khoảng nền tảng cho hẹn: tải lên và hẹn ngay trên nền tảng
        const con = d.hen_luc - bayGio;
        if (
          d.cho_day_nt &&
          henTrenNt(nt) &&
          con >= 20 * PHUT &&
          con <= DANG.henToiDa(nt) &&
          true &&
          fs.existsSync(job.file)
        ) {
          job.dang[nt] = {
            trang_thai: 'cho',
            hen_luc: d.hen_luc,
            kieu: d.kieu,
            day_nt: true,
            luc: bayGio,
          };
          hangCua(nt).push(job.id);
          capNhatTongThe(job);
          doi = true;
        }
        continue;
      }
      doi = true;
      if (!fs.existsSync(job.file)) {
        job.dang[nt] = {
          trang_thai: 'loi',
          loi: 'Tới giờ hẹn nhưng file không còn trong thư mục lưu',
          luc: bayGio,
        };
      } else if (
        bayGio - d.hen_luc > (Number(cd.tre_phut) || 45) * PHUT &&
        cd.lo_hen !== 'dang-ngay'
      ) {
        // Lỡ giờ vì phần mềm không chạy lúc đó: dời sang khung giờ kế tiếp thay vì đăng lệch giờ
        const moi = LICH.khungKe(nt, { ban: mocDaCo(nt, job.id), cho: 2 });
        job.dang[nt] = { ...d, hen_luc: moi, doi_tu: d.doi_tu || d.hen_luc };
      } else {
        job.dang[nt] = {
          trang_thai: 'cho',
          hen_luc: d.hen_luc,
          kieu: d.kieu,
          luc: bayGio,
        };
        hangCua(nt).push(job.id);
      }
      capNhatTongThe(job);
    }
  }
  if (doi) {
    luu();
    for (const nt of Object.keys(hangDang)) chayDang(nt);
  }
}

const GUI_DO_TOI_DA = 12 * 3600000; // file gửi dở không nhận thêm byte nào quá 12 giờ: bỏ (điện thoại chọn lại thì gửi từ đầu)
function donGuiDo() {
  for (const job of [...DS]) {
    if (job.trang_thai !== 'dang-tai') continue;
    if (
      job.studio &&
      job.file_tam &&
      !fs.existsSync(job.file_tam) &&
      fs.existsSync(job.file) &&
      fs.statSync(job.file).size === job.kich_thuoc
    ) {
      delete job.file_tam;
      job.nhan_xong_luc = Date.now();
      job.trang_thai = job.studio.thu === 1 ? 'cho-xu-ly' : 'da-luu';
      continue;
    }
    let luc = job.tao_luc;
    try {
      luc = fs.statSync(job.file_tam).mtimeMs;
    } catch {
      /* file tạm không còn */
    }
    if (Date.now() - luc > GUI_DO_TOI_DA) {
      try {
        xoa(job.id);
      } catch {
        /* bỏ qua */
      }
    }
  }
}
setInterval(donGuiDo, 30 * 60000).unref();
// Mở lại phần mềm: xử lý tiếp việc dở, KHÔNG tự đăng lại nơi có thể đã lên bài
export function khoiDong() {
  // File gửi dở bỏ quên quá 3 ngày thì dọn (kèm phần đã nhận)
  for (const job of [...DS]) {
    if (job.trang_thai !== 'dang-tai') continue;
    let luc = job.tao_luc;
    try {
      luc = fs.statSync(job.file_tam).mtimeMs;
    } catch {
      /* file tạm không còn */
    }
    if (Date.now() - luc > GUI_DO_TOI_DA) {
      try {
        xoa(job.id);
      } catch {
        /* bỏ qua */
      }
    }
  }
  const hoSoCu = HS.hoSoCu().id;
  for (const job of DS) {
    if (!job.ho_so) job.ho_so = hoSoCu; // video từ bản chưa có hồ sơ
    if (!job.sau_ai) job.sau_ai = job.tu_dang ? 'dang-ngay' : 'cho-duyet';
    if (['dang-xu-ly', 'cho-xu-ly'].includes(job.trang_thai)) {
      job.trang_thai = 'cho-xu-ly';
      if (!job.studio || job.studio.xong || studioReady(job, false))
        hangXuLy.push({ id: job.id, yeuCauThem: '' });
    }
    for (const [nt, d] of Object.entries(job.dang || {})) {
      if (d.trang_thai === 'cho') {
        hangCua(nt).push(job.id);
      } else if (d.trang_thai === 'dang') {
        job.dang[nt] = {
          trang_thai: 'loi',
          loi: 'Bị gián đoạn: phần mềm tắt giữa lúc đăng. Xem trên nền tảng đã có bài chưa rồi mới bấm ⟳ Đăng lại',
          gian_doan: true,
          luc: Date.now(),
        };
      }
    }
    if (['dang-dang', 'da-hen'].includes(job.trang_thai)) capNhatTongThe(job);
  }
  luu();
  chayXuLy();
  for (const nt of Object.keys(hangDang)) chayDang(nt);
  setTimeout(kiemLich, 3000).unref();
  setInterval(kiemLich, 15000).unref();
  setInterval(kiemKet, 30000).unref();
  // thư mục shop: tạo đủ cho mọi hồ sơ, rồi cứ 20 giây xếp video về đúng mục Chờ đăng / Đã đăng / Lỗi
  for (const hs of HS.ds())
    try {
      damBaoThuMucShop(hs);
    } catch {
      /* ổ đĩa lỗi */
    }
  setTimeout(xepThuMuc, 5000).unref();
  setInterval(xepThuMuc, 20000).unref();
  // Xem lại kênh mỗi 3 giờ để giờ vàng luôn theo số liệu mới
  const xemKenh = () => {
    for (const k of HS.tatCaKenh()) KENH.xemKenh(k.id).catch(() => {});
  };
  setTimeout(xemKenh, 8000).unref();
  setInterval(xemKenh, 3 * 3600 * 1000).unref();
}

// Dữ liệu gửi cho giao diện
// bang: bảng kênh (HS.bangKenh()), truyền sẵn khi xem cả danh sách để khỏi đọc file nhiều lần
// Viên "Chờ lượt": kèm video đang chiếm lượt kênh đó + thứ tự trong hàng, để khách biết đang chờ gì
function themChoSau(job) {
  const d = job.dang || {};
  if (!Object.values(d).some((x) => x?.trang_thai === 'cho')) return d;
  const o = { ...d };
  for (const [kid, x] of Object.entries(d)) {
    if (x?.trang_thai !== 'cho') continue;
    const dangId = LUOT[kid]?.id || DS.find((j) => j.dang?.[kid]?.trang_thai === 'dang')?.id;
    const jd = dangId && lay(dangId);
    const h = hangCua(kid);
    o[kid] = {
      ...x,
      cho_sau: jd ? String(jd.noi_dung?.tieu_de || jd.ten_goc || 'video khác').slice(0, 50) : '',
      cho_sau_id: jd ? jd.id : '',
      thu_tu: h.indexOf(job.id) + 1,
    };
  }
  return o;
}

const VP_NHO = new Map();
function viPhamCho(job) {
  if (job.loai !== 'video' || !job.noi_dung || job.chi_chuyen) return null;
  const nts = [
    ...new Set(
      Object.entries(job.nen_tang || {})
        .filter(([kid, b]) => b && job.dang?.[kid]?.trang_thai !== 'xong')
        .map(([kid]) => ntCua(kid)),
    ),
  ];
  if (!nts.length) return null;
  const khoa = nts.join(',') + '|' + JSON.stringify(nts.map((nt) => job.noi_dung[nt]));
  const cu = VP_NHO.get(job.id);
  if (cu && cu.khoa === khoa) return cu.kq;
  const kq = {};
  for (const nt of nts) {
    const r = SOAT.soatNoiDung(job.noi_dung[nt] || {}, nt);
    const tat = [...r.tieu_de, ...r.hook, ...r.mo_ta, ...r.hashtag];
    if (tat.length)
      kq[nt] = {
        so_do: r.so_do,
        so_vang: tat.filter((h) => h.muc === 'vang').length,
        tu: tat.slice(0, 8).map((h) => ({
          tu: h.tu,
          muc: h.muc,
          ly_do: h.ten_nhom,
          thay: h.thay,
        })),
      };
  }
  const ra = Object.keys(kq).length ? kq : null;
  VP_NHO.set(job.id, { khoa, kq: ra });
  return ra;
}

export function xem(job, choDienThoai = false, thietBi = '', bang = HS.bangKenh()) {
  const hs = HS.cua(job.ho_so);
  // Kênh của hồ sơ + kênh cũ đã có bài (kênh đã xóa hoặc video chuyển hồ sơ) để vẫn thấy link bài đã đăng
  const kenh = hs.kenh
    .map((k) => bang.get(k.id))
    .filter(Boolean)
    .map((k) => ({
      id: k.id,
      nt: k.nt,
      ten: k.nhan,
      tai_khoan: k.ten,
      ket_noi: k.ket_noi,
      co_app: Boolean(k.co_app),
      cach: k.cach || '',
      ...(!choDienThoai && (k.nt === 'youtube' || k.nt === 'tiktok')
        ? { ds_phat: dsPhat(k.id)?.ds || [] }
        : {}),
    }));
  for (const kid of Object.keys(job.dang || {})) {
    if (!kenh.some((k) => k.id === kid))
      kenh.push({
        id: kid,
        nt: ntCua(kid),
        ten: bang.get(kid)?.nhan || TEN_NT[ntCua(kid)] || kid,
        tai_khoan: bang.get(kid)?.ten || '',
        ket_noi: false,
        ngoai: true,
      });
  }
  const o = {
    ho_so: hs.id,
    ten_ho_so: hs.ten,
    kenh,
    tuy_chon: Object.fromEntries(
      kenh.filter((k) => !k.ngoai).map((k) => [k.id, tuyChonCua(job, k.id)]),
    ),
    id: job.id,
    ten: job.ten_goc,
    loai: job.loai,
    kich_thuoc: job.kich_thuoc,
    da_nhan: daNhanTong(job),
    tam_dung: job.trang_thai === 'dang-tai' && Boolean(job.tam_dung),
    ...(job.trang_thai === 'dang-tai'
      ? { lan_cuoi_nhan: lanCuoiNhan(job), duong: job.duong || '' }
      : {}),
    nguon: job.nguon,
    ten_thiet_bi: job.ten_thiet_bi,
    tao_luc: job.tao_luc,
    trang_thai: job.trang_thai,
    nhan_xong_luc: job.nhan_xong_luc || 0,
    lo: job.lo
      ? {
          id: job.lo.id,
          thu: job.lo.thu,
          tong: job.lo.tong,
          byte: job.lo.byte,
          ...(job.trang_thai === 'dang-tai' ? { ds: job.lo.ds } : {}),
        }
      : null,
    buoc: job.buoc || '',
    ...(job.studio
      ? {
          studio: {
            nguon: job.studio.thu !== 1,
            tong: job.studio.tong,
            provider: job.studio.provider,
            xong: Boolean(job.studio.xong),
            ...(!choDienThoai && job.studio.thu === 1 ? { project: studioProject(job.id) } : {}),
          },
        }
      : {}),
    tien_do: tienDo(job),
    xl_luc: job.xl_luc || 0,
    huy_luc: job.huy_luc || {},
    yt_nhap_bo: job.yt_nhap_bo || {},
    dang_tien: dangTien(job),
    loi: job.loi || '',
    canh_bao: job.canh_bao || '',
    ai_loi: job.ai_loi || '',
    thong_tin: job.thong_tin || null,
    co_anh_bia: Boolean(job.anh_bia),
    bia_mau: biaMau(job).length,
    bia_chon: job.bia_chon || 0,
    bia_v: biaMau(job)[0] ? Math.round(fs.statSync(biaMau(job)[0]).mtimeMs) : 0,
    noi_dung: job.noi_dung || null,
    goi_y_tieu_de: job.goi_y_tieu_de || [],
    kiem_tra: job.kiem_tra || null,
    nguon_ai: job.nguon_ai || '',
    ghi_chu_ai: job.nguon_ai === 'mau' ? job.ghi_chu_ai || '' : '',
    dang_nhap_ai: job.nguon_ai === 'mau' ? AI.goiYDangNhapAi() : null,
    so_bo: job.nguon_ai === 'mau' && !job.khan_gia && job.loai === 'video' ? doanSoBo(job) : null,
    ten_ai: AI.TEN_AI[job.nguon_ai] || '',
    nen_tang: job.nen_tang,
    sau_ai: job.sau_ai || 'cho-duyet',
    tu_dang: job.sau_ai === 'dang-ngay',
    chi_chuyen: Boolean(job.chi_chuyen),
    ...(job.gui_den && !choDienThoai ? { gui_den: job.gui_den } : {}),
    dt_cho_duyet: canDuyetDt(job),
    ...(choDienThoai ? { ban_duyet: banDuyetDt(job) } : {}),
    vi_pham: viPhamCho(job),
    ghi_chu: job.ghi_chu || '',
    dang: themChoSau(job),
    co_loi_noi: Boolean(job.loi_noi),
    khan_gia: job.khan_gia || null,
    san_pham_video: job.san_pham_video || null,
    gio_vang_kenh: job.loai === 'video' ? gioVangKenh(job) : null,
  };
  if (choDienThoai) o.cua_toi = Boolean(thietBi) && job.thiet_bi === thietBi;
  else {
    o.file = job.file;
    o.loi_noi = job.loi_noi || '';
  }
  return o;
}

// Video viết theo mẫu (chưa có AI): đoán SƠ BỘ ngành + key từ chữ shop và hashtag. Không bịa điểm viral, khách, tuổi, giới tính.
const TEN_NGANH = {
  'nong-nghiep': 'Nông nghiệp / chăn nuôi',
  'my-pham': 'Mỹ phẩm',
  'thoi-trang': 'Thời trang',
  'do-an': 'Đồ ăn',
  'gia-dung': 'Gia dụng',
  'dien-tu': 'Công nghệ / điện tử',
  'me-be': 'Mẹ và bé',
  tpcn: 'Thực phẩm chức năng',
  'noi-that': 'Nội thất',
  xe: 'Xe cộ',
  spa: 'Spa / làm đẹp',
  cafe: 'Cafe / đồ uống',
  'trang-suc': 'Trang sức',
  'thu-cung': 'Thú cưng',
  'giao-duc': 'Giáo dục',
  bds: 'Bất động sản',
  'du-lich': 'Du lịch',
};
function doanSoBo(job) {
  const ai = HS.boiCanhAi(job.ho_so) || {};
  const n = job.noi_dung?.tiktok || job.noi_dung?.youtube || job.noi_dung?.facebook || {};
  const tag = (n.hashtag || [])
    .map((x) => String(x).replace(/^#/, ''))
    .filter((x) => x && !/^(fyp|xuhuong|viral|foryou|reels|shorts)$/i.test(x));
  const id = TVB.nganhCua(ai.nganh_hang, tag.join(' '));
  const nganh = String(ai.nganh_hang || '').trim() || TEN_NGANH[id] || '';
  return { nganh, key: tag.slice(0, 5), ten_shop: ai.ten_kenh || '' };
}

// ---------- Thư viện mẫu ảnh bìa ----------
function nganhViec(job) {
  const ai = HS.boiCanhAi(job.ho_so) || {};
  return (
    TVB.nganhCua(ai.nganh_hang) ||
    TVB.nganhCua(
      job.khan_gia?.nganh_hang,
      job.san_pham_video?.ten,
      (job.khan_gia?.key_vang || []).join(' '),
      ai.ten_kenh,
      ai.thong_tin_shop,
    )
  );
}
function chonMauBia(job, cau, boQua = []) {
  try {
    return TVB.chonMau({
      hoSo: job.ho_so,
      nganh: nganhViec(job),
      cau,
      n: 3,
      boQua,
    });
  } catch (e) {
    console.log('[bia] không đọc được thư viện mẫu:', e.message);
    return [];
  }
}
function cauBia(job) {
  const n = job.noi_dung?.tiktok || job.noi_dung?.youtube || job.noi_dung?.facebook || {};
  const goi = (job.goi_y_tieu_de || []).map(String);
  const cau = [...(job.chu_bia || [])];
  for (const s of [n.hook, goi[0], goi[1], n.tieu_de, job.ten_goc])
    if (cau.length < 3 && String(s || '').trim()) cau.push({ to: String(s).trim(), nho: '' });
  return cau;
}
// Bấm "🎲 Làm 3 mẫu khác": cùng chữ AI, 3 mẫu mới chưa dùng gần đây (không gọi AI, không tính lượt)
const DANG_LAM_BIA = new Set();
export async function lamLaiBia(id) {
  const job = DS.find((j) => j.id === id);
  if (!job) throw new Error('Không thấy video');
  if (job.loai !== 'video') throw new Error('Chỉ video mới có ảnh bìa');
  if (DANG_LAM_BIA.has(id)) throw new Error('Đang làm mẫu khác, chờ vài giây');
  const cau = cauBia(job);
  if (!cau.length) throw new Error('Chưa có chữ cho ảnh bìa: bấm AI viết trước');
  DANG_LAM_BIA.add(id);
  try {
    const thuMuc = path.join(THU_MUC_VIEC, job.id);
    fs.mkdirSync(thuMuc, { recursive: true });
    let nen = [1, 2, 3]
      .map((i) => path.join(thuMuc, `bia-nen-${i}.jpg`))
      .filter((p) => fs.existsSync(p));
    let tam = [];
    if (!nen.length) {
      // video làm từ bản cũ: cắt lại khung hình
      if (!fs.existsSync(job.file)) throw new Error('Không còn file video để làm ảnh bìa');
      tam = await XL.catKhung(job.file, job.thong_tin || {}, thuMuc, 6);
      nen = tam;
    }
    const mau = chonMauBia(job, cau, job.bia_mau_id || []);
    if (!mau.length) throw new Error('Thư viện không còn mẫu hợp (bỏ bớt mẫu đã ẩn)');
    const ra = await XL.lamAnhBia(nen, cau, thuMuc, job.thong_tin, job.file, mau);
    for (const f of tam) fs.rmSync(f, { force: true });
    if (!ra.length) throw new Error('Không dựng được ảnh bìa (máy cần Chrome hoặc Edge)');
    job.bia_mau = ra;
    job.bia_mau_id = mau.map((m) => m.id).slice(0, ra.length);
    job.bia_chon = 0;
    TVB.nhoDaDung(job.ho_so, job.bia_mau_id);
    luu();
    return job;
  } finally {
    DANG_LAM_BIA.delete(id);
  }
}

// Ảnh nền mẫu cho trang "Thư viện mẫu": khung hình video gần nhất của shop (chưa có thì trang dùng nền vẽ sẵn)
export function nenXemThuBia(hoSo = '') {
  for (const job of DS) {
    if (hoSo && job.ho_so !== hoSo) continue;
    const p = path.join(THU_MUC_VIEC, job.id, 'bia-nen-1.jpg');
    if (fs.existsSync(p)) return p;
  }
  return hoSo ? nenXemThuBia('') : '';
}
export function nganhHoSo(hoSo) {
  const ai = HS.boiCanhAi(hoSo) || {};
  return TVB.nganhCua(ai.nganh_hang) || TVB.nganhCua(ai.ten_kenh, ai.thong_tin_shop);
}

export function duongAnhBia(job) {
  return job?.anh_bia && fs.existsSync(job.anh_bia) ? job.anh_bia : '';
}

// ---------- Hồ sơ / kênh ----------
// Số video còn đang hẹn giờ / chờ đăng / đang đăng trên 1 kênh (còn thì chưa cho xóa kênh)
export function kenhDangBan(kid) {
  return DS.filter((j) => ['hen', 'cho', 'dang'].includes(j.dang?.[kid]?.trang_thai)).length;
}
export function demTheoHoSo(hoSoId) {
  return DS.filter((j) => j.ho_so === hoSoId).length;
}
// Xóa hồ sơ: video của hồ sơ đó chuyển sang hồ sơ khác và KHÔNG tick sẵn kênh nào (để không tự lên nhầm kênh shop khác)
export function chuyenHoSo(tu, sang) {
  const hs = HS.lay(sang);
  if (!hs) return 0;
  let n = 0;
  for (const job of DS) {
    if (job.ho_so !== tu) continue;
    job.ho_so = hs.id;
    job.nen_tang = nenTangMoi(hs, null, true);
    n++;
  }
  if (n) luu();
  return n;
}
// Xem cả danh sách (đọc trạng thái kênh 1 lần cho mọi video)
export function xemNhieu(ds, choDienThoai = false, thietBi = '') {
  const bang = HS.bangKenh();
  return ds.map((j) => xem(j, choDienThoai, thietBi, bang));
}
