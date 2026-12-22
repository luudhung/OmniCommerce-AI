// Hồ sơ: mỗi shop / thương hiệu là 1 hồ sơ. Mỗi hồ sơ có BỘ KÊNH RIÊNG (TikTok, Facebook, YouTube, thêm bao nhiêu kênh
// cũng được) và THÔNG TIN SHOP RIÊNG để AI viết đúng giọng của shop đó.
//   - Kênh là 1 "ô" trong hồ sơ: tạo ô trước, bấm Kết nối sau.
//   - Mã kênh = "<nền tảng>" (3 kênh có từ bản cũ, nằm trong hồ sơ đầu tiên) hoặc "<nền tảng>-<mã ngẫu nhiên>".
//     Nhờ vậy video, lịch hẹn, số liệu kênh của bản cũ dùng tiếp được nguyên vẹn.
//   - Token của kênh nằm trong bi-mat.json (config.mjs › biMatKenh).
import path from 'node:path';
import crypto from 'node:crypto';
import { enabled as nativeDesktop } from './desktop-browser.mjs';
import { DU_LIEU, caiDat, docJson, ghiJson, biMat, biMatKenh } from './config.mjs';

export const NEN_TANG = ['tiktok', 'facebook', 'youtube', 'shopee'];
// Hồ sơ mới có sẵn ô kênh của các nền tảng này (Shopee thêm bằng nút ＋ Shopee)
const NT_SAN = ['tiktok', 'facebook', 'youtube', 'shopee']; // hồ sơ mới có sẵn 4 ô kênh (Shopee thêm 13/12/2026)
export const TEN_NT = {
  tiktok: 'TikTok',
  facebook: 'Facebook',
  youtube: 'YouTube',
  shopee: 'Shopee',
};
export const ntCua = (kid) => String(kid || '').split('-')[0];

const FILE = path.join(DU_LIEU, 'ho-so.json');
const TEN_MAC_DINH = 'Shop của tôi';
const TRUONG_CHU = ['ten_kenh', 'nganh_hang', 'giong_van', 'thong_tin_shop', 'dieu_cam'];
const TOI_DA_HO_SO = 50;
const TOI_DA_KENH = 30;
let DL = null; // { chon: '<mã hồ sơ đang chọn trên máy tính>', ds: [{ id, ten, ai: {...}, kenh: [{ id, nt }], tao_luc }] }

const maNgau = () => crypto.randomBytes(4).toString('hex');
const chuoi = (x, n) =>
  String(x ?? '')
    .trim()
    .slice(0, n);

// Thông tin shop của hồ sơ (AI đọc khi viết): chỉ nhận đúng các trường này
function aiSach(moi = {}, cu = {}) {
  const out = {};
  for (const k of TRUONG_CHU) out[k] = moi?.[k] !== undefined ? chuoi(moi[k], 2000) : cu[k] || '';
  const tag = moi?.hashtag_co_dinh !== undefined ? moi.hashtag_co_dinh : cu.hashtag_co_dinh;
  out.hashtag_co_dinh = (Array.isArray(tag) ? tag : [])
    .map((h) => chuoi(h, 60))
    .filter(Boolean)
    .slice(0, 15);
  return out;
}

// Đọc file hồ sơ, bỏ những dòng hỏng (mã kênh trùng, nền tảng lạ...)
function chuan(d) {
  const ds = [];
  const kenhDaCo = new Set();
  for (const h of Array.isArray(d?.ds) ? d.ds : []) {
    if (!h || typeof h !== 'object' || !h.id || ds.some((x) => x.id === String(h.id))) continue;
    const kenh = [];
    for (const k of Array.isArray(h.kenh) ? h.kenh : []) {
      const id = String(k?.id || '');
      if (!id || kenhDaCo.has(id) || !NEN_TANG.includes(ntCua(id))) continue;
      kenhDaCo.add(id);
      kenh.push({ id, nt: ntCua(id) });
    }
    ds.push({
      id: String(h.id),
      ten: chuoi(h.ten, 60) || TEN_MAC_DINH,
      ai: aiSach(h.ai),
      kenh,
      tao_luc: Number(h.tao_luc) || Date.now(),
      ...(h.co_o_shopee ? { co_o_shopee: true } : {}),
      ...(h.nen_tang_md && typeof h.nen_tang_md === 'object'
        ? {
            nen_tang_md: Object.fromEntries(kenh.map((k) => [k.id, Boolean(h.nen_tang_md[k.id])])),
          }
        : {}),
    });
  }
  return ds.length ? { chon: ds.some((h) => h.id === d.chon) ? d.chon : ds[0].id, ds } : null;
}

function nap() {
  if (DL) return DL;
  DL = chuan(docJson(FILE, null));
  if (!DL) {
    // Lần đầu chạy bản có hồ sơ: 3 kênh cũ + thông tin shop đang ghi trong Cài đặt gom thành hồ sơ đầu tiên
    const ai = caiDat().ai;
    DL = {
      chon: 'mac-dinh',
      ds: [
        {
          id: 'mac-dinh',
          ten: chuoi(ai.ten_kenh, 60) || TEN_MAC_DINH,
          ai: aiSach(ai),
          kenh: NT_SAN.map((nt) => ({ id: nt, nt })),
          tao_luc: Date.now(),
        },
      ],
    };
    ghiJson(FILE, DL);
  }
  // Hồ sơ cũ (trước khi có Shopee) chưa có ô Shopee: thêm 1 lần, chủ shop xóa đi thì không thêm lại
  let them = false;
  for (const hs of DL.ds)
    if (!hs.co_o_shopee) {
      hs.co_o_shopee = true;
      them = true;
      if (!hs.kenh.some((k) => k.nt === 'shopee'))
        hs.kenh.push({ id: maKenhMoi('shopee'), nt: 'shopee' });
    }
  if (them) ghiJson(FILE, DL);
  return DL;
}
const luu = () => ghiJson(FILE, DL);

export const ds = () => nap().ds;
export const lay = (id) => nap().ds.find((h) => h.id === id);
export function dangChon() {
  const d = nap();
  return d.ds.find((h) => h.id === d.chon) || d.ds[0];
}
// Hồ sơ của 1 video / kịch bản; hồ sơ không còn thì dùng hồ sơ đang chọn
export const cua = (id) => lay(id) || dangChon();
// Hồ sơ đầu tiên (nơi giữ 3 kênh của bản cũ): video cũ chưa ghi hồ sơ thuộc về hồ sơ này
export const hoSoCu = () => lay('mac-dinh') || dangChon();

export function chon(id) {
  if (!lay(id)) throw new Error('Không thấy hồ sơ này');
  nap().chon = id;
  luu();
  return dangChon();
}

export function tatCaKenh() {
  return nap().ds.flatMap((h) => h.kenh.map((k) => ({ ...k, ho_so: h.id })));
}
export function kenh(kid) {
  return tatCaKenh().find((k) => k.id === kid) || null;
}

function kiemTen(tenVao, truId = '') {
  const ten = chuoi(tenVao, 60);
  if (!ten) throw new Error('Hãy đặt tên hồ sơ, vd Shop cơ khí');
  if (nap().ds.some((h) => h.id !== truId && h.ten.toLowerCase() === ten.toLowerCase()))
    throw new Error(`Đã có hồ sơ tên "${ten}"`);
  return ten;
}

function maKenhMoi(nt) {
  const daCo = new Set(tatCaKenh().map((k) => k.id));
  let id;
  do id = `${nt}-${maNgau()}`;
  while (daCo.has(id));
  return id;
}

// Hồ sơ mới có sẵn 3 ô kênh (TikTok, Facebook, YouTube), chưa kết nối
export function tao(o = {}) {
  const d = nap();
  if (d.ds.length >= TOI_DA_HO_SO) throw new Error(`Tối đa ${TOI_DA_HO_SO} hồ sơ`);
  const hs = {
    id: 'hs-' + maNgau(),
    ten: kiemTen(o.ten),
    ai: aiSach(o.ai),
    kenh: [],
    co_o_shopee: true,
    tao_luc: Date.now(),
  };
  d.ds.push(hs);
  for (const nt of NT_SAN) hs.kenh.push({ id: maKenhMoi(nt), nt });
  luu();
  return hs;
}

export function sua(id, o = {}) {
  const hs = lay(id);
  if (!hs) throw new Error('Không thấy hồ sơ này');
  if (o.ten !== undefined) hs.ten = kiemTen(o.ten, id);
  if (o.ai && typeof o.ai === 'object') hs.ai = aiSach(o.ai, hs.ai);
  // Nền tảng mặc định của shop: video mới gửi vào shop này tự tích sẵn theo đây (máy tính + điện thoại)
  if (o.nen_tang_md && typeof o.nen_tang_md === 'object')
    hs.nen_tang_md = Object.fromEntries(hs.kenh.map((k) => [k.id, Boolean(o.nen_tang_md[k.id])]));
  luu();
  return hs;
}

export function xoa(id) {
  const d = nap();
  const i = d.ds.findIndex((h) => h.id === id);
  if (i < 0) throw new Error('Không thấy hồ sơ này');
  if (d.ds.length <= 1) throw new Error('Phải còn ít nhất 1 hồ sơ');
  d.ds.splice(i, 1);
  if (d.chon === id) d.chon = d.ds[0].id;
  luu();
}

// Thêm 1 ô kênh vào hồ sơ (đứng ngay sau các kênh cùng nền tảng)
export function themKenh(hoSoId, nt) {
  const hs = lay(hoSoId);
  if (!hs) throw new Error('Không thấy hồ sơ này');
  if (!NEN_TANG.includes(nt)) throw new Error('Nền tảng lạ: ' + nt);
  if (hs.kenh.length >= TOI_DA_KENH) throw new Error(`Mỗi hồ sơ tối đa ${TOI_DA_KENH} kênh`);
  const k = { id: maKenhMoi(nt), nt };
  const cuoi = hs.kenh.map((x) => x.nt).lastIndexOf(nt);
  hs.kenh.splice(cuoi >= 0 ? cuoi + 1 : hs.kenh.length, 0, k);
  luu();
  return k;
}

export function xoaKenh(kid) {
  for (const hs of nap().ds) {
    const i = hs.kenh.findIndex((k) => k.id === kid);
    if (i < 0) continue;
    hs.kenh.splice(i, 1);
    luu();
    return true;
  }
  return false;
}

// ---------- Trạng thái kết nối của kênh ----------
export function daKetNoi(kid, bm) {
  const b = biMatKenh(kid, bm);
  if (!b) return false;
  if (b.cach === 'trinh-duyet')
    return Boolean(b.ten) && (!nativeDesktop() || b.engine === 'webview2');
  return ntCua(kid) === 'facebook' ? Boolean(b.page_token) : Boolean(b.refresh_token);
}
// Kênh 3 nền tảng cũ có mã "tiktok" / "facebook" / "youtube"; Shopee luôn là "shopee-<mã>" (không có ô kênh bản cũ)
// Tên tài khoản đã kết nối (kênh YouTube, Fanpage, tên TikTok)
export function tenTaiKhoan(kid, bm) {
  const b = biMatKenh(kid, bm) || {};
  const nt = ntCua(kid);
  if (b.cach === 'trinh-duyet') {
    // Facebook / YouTube đã chọn "Đăng vào" thì hiện tên trang / kênh thật sẽ đăng
    const d = (b.ds_dich || []).find((x) => x.id === b.dich);
    return String(d?.ten || b.ten || '');
  }
  if (nt === 'youtube') return String(b.kenh || '');
  if (nt === 'facebook') return String(b.page_ten || '');
  return String(b.ten || b.username || '');
}
// Thứ để nhận ra "cùng 1 tài khoản" trên nền tảng (1 tài khoản chỉ được nằm trong 1 kênh, để không đăng nhầm shop)
const KHOA_NHAN = {
  youtube: 'kenh_id',
  facebook: 'page_id',
  tiktok: 'open_id',
  shopee: 'shop_id',
};
export function dinhDanh(kid, bm) {
  const b = biMatKenh(kid, bm);
  // Cùng 1 tài khoản Facebook / Google được nằm ở nhiều ô kênh nếu mỗi ô đăng vào 1 trang / kênh khác nhau
  if (b?.cach === 'trinh-duyet')
    return b.ma_tk ? 'web:' + b.ma_tk + (b.dich ? ':' + b.dich : '') : '';
  return String(b?.[KHOA_NHAN[ntCua(kid)]] || '');
}
// Cách đăng của kênh: 'api' (cổng chính thức) | 'trinh-duyet' (chuột bay)
export const cachDang = (kid, bm) =>
  biMatKenh(kid, bm)?.cach === 'trinh-duyet' ? 'trinh-duyet' : 'api';

// Bảng mọi kênh của mọi hồ sơ, đọc bi-mat.json đúng 1 lần:
//   ten  = tên tài khoản đã kết nối ('' nếu chưa)
//   nhan = chữ hiện trên giao diện: hồ sơ chỉ có 1 kênh của nền tảng đó thì ghi tên nền tảng ("TikTok");
//          có từ 2 kênh trở lên thì ghi tên tài khoản, chưa kết nối thì "TikTok 2"
//   day_du = dùng trong câu báo: "TikTok", "Facebook Máy Ấp Trứng ABC", "TikTok 2"
// Ảnh đại diện kênh: tên file đã lưu cục bộ (thư mục anh-kenh) hoặc link; kênh trình duyệt đã chọn Trang / kênh con thì lấy ảnh của nơi đó
export function anhKenh(kid, bm) {
  const b = biMatKenh(kid, bm);
  if (!b) return '';
  const d = (b.ds_dich || []).find((x) => x.id === b.dich);
  return String(d?.anh || b.anh || '');
}
export function bangKenh() {
  const bm = biMat();
  const out = new Map();
  for (const hs of nap().ds) {
    const dem = {};
    const tong = {};
    for (const k of hs.kenh) tong[k.nt] = (tong[k.nt] || 0) + 1;
    for (const k of hs.kenh) {
      dem[k.nt] = (dem[k.nt] || 0) + 1;
      const ten = tenTaiKhoan(k.id, bm);
      const tenNt = TEN_NT[k.nt];
      const nhieu = tong[k.nt] > 1;
      out.set(k.id, {
        id: k.id,
        nt: k.nt,
        ho_so: hs.id,
        ten_ho_so: hs.ten,
        ket_noi: daKetNoi(k.id, bm),
        cach: cachDang(k.id, bm),
        ten,
        anh: anhKenh(k.id, bm),
        nhan: nhieu ? ten || `${tenNt} ${dem[k.nt]}` : tenNt,
        day_du: nhieu ? `${tenNt} ${ten || dem[k.nt]}` : tenNt,
      });
    }
  }
  return out;
}
// Tên kênh dùng trong câu báo (kênh đã bị xóa khỏi hồ sơ thì ghi tên nền tảng)
export function tenDayDu(kid, bang = bangKenh()) {
  return bang.get(kid)?.day_du || TEN_NT[ntCua(kid)] || String(kid);
}

// Thông tin đưa cho AI khi viết cho 1 hồ sơ: cách chạy AI (khóa, model) lấy ở Cài đặt chung,
// thông tin shop (ngành hàng, giọng văn, hashtag bắt buộc...) lấy theo hồ sơ.
export function boiCanhAi(hoSoId) {
  const hs = cua(hoSoId);
  return {
    ...caiDat().ai,
    ...hs.ai,
    ten_kenh: hs.ai.ten_kenh || (hs.ten !== TEN_MAC_DINH ? hs.ten : ''),
  };
}
