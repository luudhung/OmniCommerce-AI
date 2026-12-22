// Kho sản phẩm của từng kênh (TikTok Showcase / cửa hàng, Shopee đăng bằng chuột bay):
// mỗi lần chuột bay mở khung "Thêm sản phẩm" lúc đăng / chạy thử, các dòng sản phẩm thấy được tự lưu vào đây
// (16/12/2026, anh Huy: "danh sách sản phẩm tự update vào hồ sơ của kênh") để lần sau chọn trước ở giao diện,
// hoặc bấm "🤖 Tìm sản phẩm hợp video" (so với sản phẩm AI thấy trong video).
import fs from 'node:fs';
import path from 'node:path';
import { DU_LIEU } from './config.mjs';

const THU_MUC = path.join(DU_LIEU, 'san-pham-kenh');
const TOI_DA = 3000;
const tep = (kid) => path.join(THU_MUC, String(kid).replace(/[^a-zA-Z0-9_-]/g, '') + '.json');

export function doc(kid) {
  try {
    const j = JSON.parse(fs.readFileSync(tep(kid), 'utf8'));
    return { cap_nhat: j.cap_nhat || '', ds: Array.isArray(j.ds) ? j.ds : [] };
  } catch {
    return { cap_nhat: '', ds: [] };
  }
}

// Gộp các dòng mới thấy (theo id): dòng mới nhất lên đầu, giữ tên / giá / tồn kho / trạng thái mới nhất
export function gop(kid, moi) {
  const sach = (Array.isArray(moi) ? moi : [])
    .map((x) => ({
      id: String(x?.id || '')
        .trim()
        .slice(0, 40),
      ten: String(x?.ten || '')
        .trim()
        .slice(0, 200),
      gia: Number(x?.gia) || 0,
      ton: Number.isFinite(Number(x?.ton)) ? Number(x.ton) : null,
      trang_thai: String(x?.trang_thai || '')
        .trim()
        .slice(0, 40),
      anh: /^https:\/\//.test(String(x?.anh || '')) ? String(x.anh).slice(0, 500) : '',
    }))
    .filter((x) => /^\d{6,30}$/.test(x.id) && x.ten);
  if (!sach.length) return 0;
  const cu = doc(kid).ds;
  const ds = [...sach, ...cu.filter((x) => !sach.some((y) => y.id === x.id))].slice(0, TOI_DA);
  try {
    fs.mkdirSync(THU_MUC, { recursive: true });
    const tam = tep(kid) + '.tam';
    fs.writeFileSync(tam, JSON.stringify({ cap_nhat: new Date().toISOString(), ds }));
    fs.renameSync(tam, tep(kid));
  } catch (e) {
    console.error('[kho san pham] khong luu duoc ' + kid + ': ' + e.message);
  }
  return sach.length;
}

const boDau = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');
export function tim(kid, tuKhoa = '', gioiHan = 100) {
  const tk = boDau(tuKhoa).trim();
  const ds = doc(kid).ds;
  if (!tk) return ds.slice(0, gioiHan);
  const tu = tk.split(/\s+/).filter(Boolean);
  return ds
    .filter((x) => {
      const t = boDau(`${x.id} ${x.ten}`);
      return tu.every((w) => t.includes(w));
    })
    .slice(0, gioiHan);
}

// Gợi ý sản phẩm hợp video: chấm điểm tên sản phẩm theo sản phẩm AI thấy (diemKhop), sản phẩm hết hàng / không khả dụng xuống cuối
export function goiY(kid, spVideo, diemKhop, gioiHan = 8) {
  if (!spVideo || !(spVideo.ten || spVideo.tu_khoa?.length)) return [];
  const tu = { ten: spVideo.ten || '', tu_khoa: spVideo.tu_khoa || [] };
  return doc(kid)
    .ds.map((x) => ({ ...x, diem: Math.round(diemKhop(x.ten, tu) * 100) }))
    .filter((x) => x.diem >= 34)
    .sort((a, b) => b.diem - a.diem || Number(conHang(b)) - Number(conHang(a)))
    .slice(0, gioiHan);
}
const conHang = (x) =>
  !/không khả dụng|hết hàng|unavailable|inactive/i.test(x.trang_thai || '') && x.ton !== 0;
