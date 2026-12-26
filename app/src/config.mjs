// Cấu hình, nơi lưu dữ liệu, bí mật (token đăng bài).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

export const GOC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DU_LIEU = process.env.LDH_DATA_DIR || path.resolve(GOC, '..', 'data');
fs.mkdirSync(DU_LIEU, { recursive: true });

export function docJson(file, macDinh) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
  } catch {
    return macDinh;
  }
}

// Ghi qua file tạm rồi đổi tên: tắt máy giữa chừng không làm hỏng file
export function ghiJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tam = `${file}.${process.pid}.tam`;
  fs.writeFileSync(tam, JSON.stringify(obj, null, 2));
  fs.renameSync(tam, file);
}

function laObj(x) {
  return x && typeof x === 'object' && !Array.isArray(x);
}

export function tronSau(goc, them) {
  const out = { ...goc };
  for (const [k, v] of Object.entries(them || {}))
    out[k] = laObj(v) && laObj(goc[k]) ? tronSau(goc[k], v) : v;
  return out;
}

// ---------- Public platform configuration with ignored local overrides ----------
const FILE_BAN = path.join(GOC, 'config.json');
const BAN_MAC_DINH = {
  ten_san_pham: 'LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO',
  trang_chuyen_tiep: '',
  google: { client_id: '', client_secret: '' },
  facebook: {
    app_id: '',
    app_secret: '',
    phien_ban: 'v27.0',
    quyen: 'pages_show_list,pages_read_engagement,pages_manage_posts',
  },
  // Quyền xin khi bấm Kết nối TikTok. Quyền video.list (xem video đã đăng để tìm giờ vàng) xin riêng bằng nút
  // "Cấp quyền xem kênh" vì app TikTok chưa được cấp quyền này mà xin chung thì TikTok từ chối cả lượt kết nối.
  tiktok: {
    client_key: '',
    client_secret: '',
    quyen: 'user.info.basic,video.publish,video.upload',
  },
  // Shopee Open Platform (app của LDH): Partner ID + Partner Key. sandbox: dùng máy thử của Shopee.
  // chuyen_tiep: trang trung chuyển nhận ủy quyền (khi Shopee không cho redirect về localhost), trang đó chuyển tiếp
  //   nguyên tham số về http://localhost:<cổng>/oauth/shopee?state=...
  shopee: { partner_id: '', partner_key: '', sandbox: false, chuyen_tiep: '' },
};
export function banCfg() {
  return tronSau(
    tronSau(BAN_MAC_DINH, docJson(FILE_BAN, {})),
    docJson(path.join(GOC, 'config.local.json'), {}),
  );
}

// ---------- Cài đặt của người dùng ----------
const FILE_CAI_DAT = path.join(DU_LIEU, 'cai-dat.json');
const CAI_DAT_MAC_DINH = {
  cong: 7899,
  studio_provider: 'chatgpt',
  ip_lan: '',
  ten_may: os.hostname(),
  // Bản cài (có LDH_DATA_DIR) lưu video ngoài thư mục chương trình, để cập nhật / gỡ cài không mất video
  thu_muc_luu:
    process.env.LDH_VIDEO_DIR ||
    (process.env.LDH_DATA_DIR
      ? path.join(os.homedir(), 'Videos', 'LuuDinhHungVideo')
      : path.resolve(GOC, '..', 'videos')),
  tu_nang_cap: false,
  chuot_bay: { hien: true, ai_cuu: true, kieu: 'ai' }, // kieu: 'ai' nhanh dứt khoát, gõ theo cụm | 'nguoi' chậm như người thật // ai_cuu: kẹt thì chụp màn hình nhờ AI xem hình chỉ chỗ bấm // đăng bằng chuột bay: hiện cửa sổ cho xem lúc đăng (tắt = chạy ngầm) // có bản mới thì tự tải, tự thay khi rảnh, tự chạy lại
  tu_dang: false, // cài đặt bản cũ, nay thay bằng sau_ai
  sau_ai: '', // sau khi AI viết xong: cho-duyet | dang-ngay | len-lich (trống = suy từ tu_dang)
  nen_tang_mac_dinh: {
    tiktok: true,
    facebook: true,
    youtube: true,
    shopee: true,
  },
  ai: {
    che_do: 'tu-dong', // tu-dong | claude-may | api | gemini | groq | openrouter | ollama | tuy-chon | mau
    khoa_api: '', // khóa Claude API
    duong_dan_claude: '',
    model: 'claude-opus-5-5', // model khi dùng khóa Claude API
    model_may: '', // model khi dùng Claude trên máy (trống = model mặc định của gói tài khoản)
    khoa: {
      gemini: '',
      groq: '',
      openrouter: '',
      cerebras: '',
      mistral: '',
      github: '',
      tuy_chon: '',
    }, // khóa AI miễn phí / AI khác
    model_rieng: {
      gemini: '',
      groq: '',
      openrouter: '',
      cerebras: '',
      mistral: '',
      github: '',
      ollama: '',
      tuy_chon: '',
    }, // trống = phần mềm tự chọn model hợp nhất
    tuy_chon_goc: '', // địa chỉ dịch vụ kiểu OpenAI, vd https://api.openai.com/v1
    ollama_goc: 'http://127.0.0.1:11434',
    ten_kenh: '',
    nganh_hang: '',
    giong_van: '',
    thong_tin_shop: '',
    hashtag_co_dinh: [],
    dieu_cam: '',
  },
  nghe_giong: { bat: true, whisper: '', mo_hinh: '' },
  cong_cu: { ffmpeg: '', ffprobe: '' },
  tiktok: {
    che_do: 'dang-thang',
    quyen_rieng_tu: 'PUBLIC_TO_EVERYONE',
    cho_binh_luan: true,
    cho_duet: true,
    cho_stitch: true,
  },
  youtube: { quyen_rieng_tu: 'public', danh_muc: '22' },
  facebook: { kieu: 'tu-dong' }, // tu-dong (Reels nếu hợp lệ, còn lại video thường) | reels | video
  lich: {
    kieu: 'gio-vang', // gio-vang (theo giờ vàng của từng kênh) | cach-deu (cách đều trong khoảng giờ)
    cach_phut: 120, // khoảng cách tối thiểu giữa 2 bài trên cùng 1 nền tảng
    toi_da_ngay: 3, // tối đa bao nhiêu bài mỗi ngày trên 1 nền tảng
    gio_tu: '07:00', // kiểu cách đều: chỉ đăng trong khoảng giờ này
    gio_den: '22:00',
    rieng_tung_nt: true, // mỗi nền tảng đăng đúng giờ vàng riêng (tắt = cả 3 nền tảng đăng cùng lúc)
    tu_chon: { tiktok: '', facebook: '', youtube: '', shopee: '' }, // tự nhập giờ, vd "11:30, 19:30, 21:00" (trống = tự xem kênh)
    hen_tren_nt: true, // YouTube + Facebook: tải lên ngay rồi hẹn giờ trên chính nền tảng (tắt máy vẫn lên bài)
    lo_hen: 'doi', // lỡ giờ hẹn vì phần mềm không chạy: doi (dời sang khung kế tiếp) | dang-ngay
    tre_phut: 45, // trễ dưới bấy nhiêu phút thì vẫn đăng luôn
  },
};

let cacheCaiDat = null;
export function caiDat() {
  if (!cacheCaiDat) {
    cacheCaiDat = tronSau(CAI_DAT_MAC_DINH, docJson(FILE_CAI_DAT, {}));
    if (!['cho-duyet', 'dang-ngay', 'len-lich'].includes(cacheCaiDat.sau_ai))
      cacheCaiDat.sau_ai = cacheCaiDat.tu_dang ? 'dang-ngay' : 'cho-duyet';
  }
  return cacheCaiDat;
}
export function luuCaiDat(moi) {
  const hienTai = docJson(FILE_CAI_DAT, {});
  const gop = tronSau(hienTai, moi);
  ghiJson(FILE_CAI_DAT, gop);
  cacheCaiDat = null;
  return caiDat();
}

// ---------- Bí mật: token đăng bài (chỉ nằm trên máy người dùng) ----------
const FILE_BI_MAT = path.join(DU_LIEU, 'bi-mat.json');
export function biMat() {
  return docJson(FILE_BI_MAT, {});
}
export function ghiBiMat(nhom, giaTri) {
  const bm = biMat();
  if (giaTri === null) delete bm[nhom];
  else bm[nhom] = { ...(bm[nhom] || {}), ...giaTri };
  ghiJson(FILE_BI_MAT, bm);
  return bm[nhom];
}

// Token theo MÃ KÊNH (mỗi hồ sơ có bộ kênh riêng, xem profiles.mjs).
// 3 kênh có từ bản cũ (mã kênh trùng tên nền tảng) vẫn nằm ở chỗ cũ: google / facebook / tiktok, nên dữ liệu bản cũ
// dùng tiếp được mà không phải chuyển đổi gì. Kênh thêm sau nằm trong nhánh "kenh": { "<mã kênh>": { ... } }.
const KHOA_CU = { youtube: 'google', facebook: 'facebook', tiktok: 'tiktok' };
// bm: truyền sẵn nội dung bi-mat.json khi phải xem nhiều kênh một lượt (khỏi đọc file nhiều lần)
export function biMatKenh(kid, bm = biMat()) {
  return (KHOA_CU[kid] ? bm[KHOA_CU[kid]] : bm.kenh?.[kid]) || null;
}
export function ghiBiMatKenh(kid, giaTri) {
  if (KHOA_CU[kid]) return ghiBiMat(KHOA_CU[kid], giaTri);
  const bm = biMat();
  const kenh = { ...(bm.kenh || {}) };
  if (giaTri === null) delete kenh[kid];
  else kenh[kid] = { ...(kenh[kid] || {}), ...giaTri };
  bm.kenh = kenh;
  ghiJson(FILE_BI_MAT, bm);
  return kenh[kid];
}

export const ngu = (ms) => new Promise((r) => setTimeout(r, ms));
