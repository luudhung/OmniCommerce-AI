/* 🧠 Trợ Lý AI Edit: hồ sơ riêng của từng shop (chủ shop 18/11/2026: "AI này sẽ do bạn đào tạo, bạn nuôi… mục tiêu nó sẽ ghi nhận shop muốn gì,
   để xây dựng 1 con AI làm theo phong cách cho shop… nó tự nạp thông tin khách muốn gì cho những lần sau"; duyệt đợt 1 cùng ngày).
   Mỗi shop 1 file app\tro-ly\<khoá shop>.json, chỉ nằm trên máy khách: không gửi đi đâu, không đóng gói, không gọi AI (không tốn token).
   Học từ: lời dặn khách dạy (day), lệnh khách hay ghi trong ô ghi chú (hocChay, bộ não gọi mỗi lượt edit), lời đọc khách duyệt + lựa chọn khách
   tự đổi (hoc 'da_duyet'), chỗ khách sửa chữ AI viết (hoc 'sua_noi_dung'). Bộ não lấy những điều đang dùng qua apDung(shop).
   Điều tự học chỉ được dùng khi đủ số lần (NGUONG); điều khách dạy / khách sửa dùng ngay. Khách xem, sửa, tắt, xoá từng điều (ds, sua, xoa). */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// ATD_THU_TRO_LY: chỉ cho bài thử (ghi hồ sơ vào thư mục tạm, không đụng hồ sơ thật của chủ shop)
const THU_MUC = () => process.env.ATD_THU_TRO_LY || path.join(APP, 'tro-ly');
const boDau = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const gon = s => boDau(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const cap1 = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
/* khoá shop: tên shop của sổ tay (phong_cach) → không dấu, gạch nối; trống = 'chung' (máy chỉ 1 shop) */
export const khoaShop = ten => gon(ten).replace(/ /g, '-').slice(0, 60) || 'chung';
const tep = shop => path.join(THU_MUC(), khoaShop(shop) + '.json');
const bayGio = () => new Date().toISOString();
const bam = s => crypto.createHash('sha1').update(gon(s)).digest('hex').slice(0, 12);

export const TEN_LOAI = { loi_dan: 'Lời dặn', lenh: 'Lệnh dựng', bai_mau: 'Lời đọc mẫu đã duyệt', cau_chot: 'Câu chốt quen dùng', xung_ho: 'Cách xưng hô', tranh: 'Câu shop không thích',
  giong: 'Giọng đọc', font: 'Font chữ', mau: 'Màu nhấn', loc: 'Bộ lọc màu', chuyen_canh: 'Chuyển cảnh', phu_de: 'Kiểu phụ đề', hieu_ung_chu: 'Hiệu ứng chữ', nganh: 'Ngành hàng',
  shop: 'Hồ sơ shop', san_pham: 'Sản phẩm', khach_hang: 'Khách hàng mục tiêu', kenh_chot: 'Kênh chốt đơn', gu: 'Gu video', ban_dung: 'Phong cách đã lưu' };   // 5 loại sau: hồ sơ từ công cụ miễn phí ở trang chủ (hoc 'ho_so')
const SUA_DUOC = ['loi_dan', 'cau_chot', 'bai_mau', 'tranh'];
// số lần cần để bộ não bắt đầu dùng điều tự học (lệnh dựng cần 3 lần vì làm thay đổi cả video; khách dạy / khách sửa thì dùng ngay)
const NGUONG = { lenh: 3, tranh: 2, cau_chot: 1, xung_ho: 2, bai_mau: 1, giong: 2, font: 2, mau: 2, loc: 2, chuyen_canh: 2, phu_de: 2, hieu_ung_chu: 2, nganh: 3, loi_dan: 1, shop: 1, san_pham: 1, khach_hang: 1, kenh_chot: 1, gu: 2, ban_dung: 1 };
const TOI_DA = { bai_mau: 8, tranh: 20, cau_chot: 6, loi_dan: 40, lenh: 30, xung_ho: 6, shop: 4, san_pham: 30, khach_hang: 12, kenh_chot: 6, gu: 40, ban_dung: 30 };
const dangDung = x => !x.tat && (x.nguon === 'khach_day' || x.so_lan >= (NGUONG[x.loai] || 2));
const CTA = /bấm|giỏ hàng|inbox|nhắn tin|nhắn em|đặt (ngay|hàng|lịch|mua)|mua ngay|chốt|follow|liên hệ|gọi ngay|ghé|order|săn ngay/i;

function doc(shop) {
  try { const p = JSON.parse(fs.readFileSync(tep(shop), 'utf8')); if (p && Array.isArray(p.nho)) return Object.assign({ bo_qua: [] }, p); } catch {}
  return { shop: String(shop || ''), khoa: khoaShop(shop), phien_ban: 1, nho: [], bo_qua: [] };
}
// ghi ra bản tạm rồi đổi tên: máy tắt giữa chừng cũng không hỏng hồ sơ
function ghi(p) {
  fs.mkdirSync(THU_MUC(), { recursive: true });
  p.cap_nhat = bayGio();
  const f = tep(p.shop), t = f + '.tam';
  fs.writeFileSync(t, JSON.stringify(p, null, 1));
  fs.renameSync(t, f);
}
/* thêm / đếm 1 điều nhớ (cùng loại + cùng khoá thì tăng số lần). Trả {x, moiDung: vừa đủ ngưỡng để bộ não bắt đầu dùng}; null nếu khách đã xoá điều này */
function nho(p, { loai, khoa, noi_dung, gia_tri, nguon = 'tu_hoc' }) {
  if (nguon !== 'khach_day' && p.bo_qua.includes(loai + ':' + khoa)) return null;   // khách đã xoá điều tự học này: không tự học lại
  let x = p.nho.find(y => y.loai === loai && y.khoa === khoa);
  const truoc = !!x && dangDung(x);
  if (x) {
    x.so_lan++; x.lan_cuoi = bayGio();
    if (noi_dung) x.noi_dung = noi_dung;
    if (gia_tri !== undefined) x.gia_tri = gia_tri;
    if (nguon === 'khach_day') x.nguon = 'khach_day';
  } else {
    x = { id: 'n' + crypto.randomBytes(5).toString('hex'), loai, khoa, noi_dung, gia_tri, nguon, so_lan: 1, lan_dau: bayGio(), lan_cuoi: bayGio(), tat: false };
    p.nho.push(x);
  }
  // mỗi loại giữ trong giới hạn: bỏ điều tự học dùng lâu nhất chưa gặp lại (điều khách dạy không tự bỏ)
  const td = TOI_DA[loai];
  if (td) {
    const cung = p.nho.filter(y => y.loai === loai && y.nguon !== 'khach_day' && y !== x);
    const du = p.nho.filter(y => y.loai === loai).length - td;
    if (du > 0) cung.sort((a, b) => (a.lan_cuoi < b.lan_cuoi ? -1 : 1)).slice(0, du).forEach(y => p.nho.splice(p.nho.indexOf(y), 1));
  }
  return { x, moiDung: !truoc && dangDung(x) };
}

/* ---- cho giao diện: bảng "Trợ lý đã nhớ" ---- */
export function ds(shop) {
  const p = doc(shop);
  return { shop: p.shop, khoa: p.khoa,
    nho: p.nho.map(x => ({ id: x.id, loai: x.loai, ten_loai: TEN_LOAI[x.loai] || x.loai, noi_dung: x.noi_dung, nguon: x.nguon, so_lan: x.so_lan, lan_dau: x.lan_dau, lan_cuoi: x.lan_cuoi,
      tat: !!x.tat, dang_dung: dangDung(x), sua_duoc: SUA_DUOC.includes(x.loai) }))
      .sort((a, b) => (b.dang_dung - a.dang_dung) || (a.lan_cuoi < b.lan_cuoi ? 1 : -1)) };
}
export function sua(shop, id, { noi_dung, tat } = {}) {
  const p = doc(shop), x = p.nho.find(y => y.id === id);
  if (!x) throw new Error('Không thấy điều này trong Trợ lý (có thể đã xoá)');
  if (typeof tat === 'boolean') x.tat = tat;
  if (noi_dung != null && SUA_DUOC.includes(x.loai)) {
    const t = String(noi_dung).trim().slice(0, x.loai === 'bai_mau' ? 3000 : 300);
    if (!t) throw new Error('Nội dung trống: muốn bỏ thì bấm xoá');
    x.noi_dung = t; x.nguon = 'khach_day';
    x.gia_tri = x.loai === 'bai_mau' ? Object.assign({}, x.gia_tri, { loi_doc: t }) : t;
  }
  x.lan_cuoi = bayGio(); ghi(p);
  return ds(shop).nho.find(y => y.id === id);
}
export function xoa(shop, id) {
  const p = doc(shop), i = p.nho.findIndex(y => y.id === id);
  if (i < 0) return false;
  const x = p.nho[i];
  if (x.nguon === 'tu_hoc') p.bo_qua = [...p.bo_qua.filter(k => k !== x.loai + ':' + x.khoa), x.loai + ':' + x.khoa].slice(-200);
  p.nho.splice(i, 1); ghi(p);
  return true;
}

/* ---- lệnh dựng: kết quả docGhiChu (edit-2027.mjs) → từng điều nhớ {khoa: "mục=giá trị", cau: câu lệnh chuẩn chèn lại vào ô ghi chú lần sau} ---- */
export function tachLenh(luat) {
  const L = (luat && luat.lenh) || {}, x = (luat && luat.x) || {}, ra = [];
  const them = (khoa, cau) => { if (cau) ra.push({ khoa, cau, noi_dung: cap1(cau) }); };
  if (L.khung) them('khung=' + L.khung, { '16:9': 'video ngang', '9:16': 'video dọc', '1:1': 'video vuông', '4:5': 'khung 4:5' }[L.khung]);
  if (L.do_dai) them('do_dai=' + L.do_dai, `dài ${L.do_dai} giây`);
  if (L.chu === false) them('chu=false', x.phu_de === false ? 'không chèn chữ' : 'bỏ hết chữ nhưng giữ phụ đề');
  else if (x.phu_de === false) them('phu_de=false', 'không phụ đề');
  if (L.zoom === false) them('zoom=false', 'không zoom');
  if (L.tieng_hieu_ung === false) them('tieng_hieu_ung=false', 'không tiếng hiệu ứng');
  if (L.hieu_ung === false) them('hieu_ung=false', 'không hiệu ứng');
  if (L.nhac === false) them('nhac=false', 'không nhạc');
  else if (x.am_luong_nhac === 0.06) them('am_luong_nhac=nho', 'nhạc nhỏ');
  else if (x.am_luong_nhac === 0.4) them('am_luong_nhac=to', 'nhạc to');
  if (x.toc_do) them('toc_do=' + x.toc_do, x.toc_do > 1 ? 'video nhanh hơn' : 'video chậm hơn');
  if (L.loi_thoai) them('loi_thoai=' + L.loi_thoai, { goc: 'giữ tiếng gốc', khong: 'chỉ nhạc', co: 'giọng AI đọc' }[L.loi_thoai]);
  if (L.gioi_giong) them('gioi_giong=' + L.gioi_giong, L.gioi_giong === 'nam' ? 'giọng nam' : 'giọng nữ');
  if (L.thu_tu) them('thu_tu=' + L.thu_tu, { ten_tang: 'xếp theo tên file', ten_giam: 'xếp theo tên file từ lớn đến nhỏ', goc: 'giữ thứ tự clip' }[L.thu_tu]);
  if (L.ghep === 'noi_nguyen') them('ghep=noi_nguyen', 'nối các video lại');
  return ra;
}

/* ---- khách dạy: 1 lời dặn; có lệnh dựng ("video ngang", "không zoom"…) thì thêm luôn điều lệnh, dùng ngay ---- */
export async function day(shop, noiDung) {
  const t = String(noiDung || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!t) throw new Error('Lời dặn trống');
  const p = doc(shop), moi = [];
  const r = nho(p, { loai: 'loi_dan', khoa: bam(t), noi_dung: t, gia_tri: t, nguon: 'khach_day' });
  if (r) moi.push(r.x.noi_dung);
  try {
    const E = await import('./edit-2027.mjs');   // nạp khi cần: bộ đọc lệnh nằm ở bộ não EDIT 2027
    for (const l of tachLenh(E.docGhiChu(t))) { const k = nho(p, { loai: 'lenh', khoa: l.khoa, noi_dung: l.noi_dung, gia_tri: { cau: l.cau }, nguon: 'khach_day' }); if (k) moi.push('Lệnh: ' + l.cau); }
  } catch {}
  ghi(p);
  return { moi: moi.map(s => '🧠 ' + s) };
}

/* ---- bộ não gọi mỗi lượt edit: đếm lệnh trong ô ghi chú + ngành khách chọn. Trả các câu "vừa nhớ" (điều vừa đủ ngưỡng để tự làm từ lần sau) ---- */
export function hocChay(shop, { lenh = [], nganh = null } = {}) {
  const p = doc(shop), moi = [];
  for (const l of lenh) { const r = nho(p, { loai: 'lenh', khoa: l.khoa, noi_dung: l.noi_dung, gia_tri: { cau: l.cau } }); if (r && r.moiDung) moi.push(l.cau); }
  if (nganh && nganh.id) nho(p, { loai: 'nganh', khoa: nganh.id, noi_dung: 'Ngành ' + (nganh.ten || nganh.id), gia_tri: nganh.id });
  ghi(p);
  return moi;
}

// xưng hô trong 1 bài: shop tự xưng gì, gọi khách là gì (đếm số lần; "chị em", "em bé" không tính là shop xưng "em")
const XUNG = [['em', /(?:^|[^\p{L}])em(?![\p{L}])/giu], ['mình', /(?:^|[^\p{L}])mình(?![\p{L}])/giu], ['shop', /(?:^|[^\p{L}])shop(?![\p{L}])/giu], ['tôi', /(?:^|[^\p{L}])tôi(?![\p{L}])/giu]];
const GOI = [['anh chị', /anh chị/giu], ['chị', /(?:^|[^\p{L}])(?:các )?chị(?! em)(?![\p{L}])/giu], ['chị em', /chị em/giu], ['bạn', /(?:^|[^\p{L}])(?:các )?bạn(?![\p{L}])/giu],
  ['cả nhà', /cả nhà/giu], ['mọi người', /mọi người/giu], ['khách yêu', /khách yêu/giu], ['ba mẹ', /ba mẹ|bố mẹ|các mẹ/giu]];
function xungHo(text) {
  const t = String(text || '').toLowerCase(), t2 = t.replace(/chị em|em bé|anh em/g, ' ');
  const dem = (ds, s) => ds.map(([k, re]) => [k, (s.match(re) || []).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
  const x = dem(XUNG, t2)[0], g = dem(GOI.filter(([k]) => k !== 'chị' || !/anh chị/.test(t)), t)[0];
  return x || g ? { xung: x ? x[0] : '', goi: g ? g[0] : '' } : null;
}
const nhoXungHo = (p, text, nguon) => {
  const xh = xungHo(text);
  if (!xh) return null;
  const ta = [xh.xung ? `Xưng "${xh.xung}"` : '', xh.goi ? `gọi khách "${xh.goi}"` : ''].filter(Boolean).join(', ');
  return nho(p, { loai: 'xung_ho', khoa: `${xh.xung}|${xh.goi}`, noi_dung: ta, gia_tri: xh, nguon });
};
const dongCuoi = s => String(s || '').split(/\n+/).map(x => x.trim()).filter(Boolean).pop() || '';
const tuSet = s => new Set(gon(s).split(' ').filter(w => w.length > 1));
const tiLe = (a, b) => { const A = tuSet(a), B = tuSet(b); let c = 0; A.forEach(w => { if (B.has(w)) c++; }); return A.size ? c / A.size : 0; };
// chữ khách tự đổi trong bảng Chỉnh sửa: loai + câu ghi lại
const DOI = { font_tieu_de: ['font', 'Font tiêu đề'], font_chu: ['font', 'Font chữ'], mau_nhan: ['mau', 'Màu nhấn'], bo_loc: ['loc', 'Bộ lọc'], chuyen_canh: ['chuyen_canh', 'Chuyển cảnh'],
  kieu_phu_de: ['phu_de', 'Kiểu phụ đề'], hieu_ung_chu: ['hieu_ung_chu', 'Hiệu ứng chữ'], giong_doc: ['giong', 'Giọng đọc'] };

const GIA_TRI_GU = ['font_tieu_de', 'font_chu', 'mau_nhan', 'bo_loc', 'chuyen_canh', 'hieu_ung_chu'];
function luuBanDung(p, d, suKien) {
  if (!/^[\w-]{1,100}$/.test(d.du_an || '')) return false;
  const cat = (s, n = 80) => typeof s === 'string' ? s.trim().slice(0, n) : '';
  const gu = {};
  for (const k of GIA_TRI_GU) {
    const v = cat(d.gu_dung?.[k]);
    if (v) gu[k] = v;
  }
  const daDuyet = suKien === 'da_duyet', daXuatTuDong = suKien === 'da_xuat_tu_dong';
  const gia_tri = { da_duyet: daDuyet, ...(daXuatTuDong ? { da_xuat_tu_dong: true } : {}), nganh: cat(d.nganh), muc_tieu: cat(d.muc_tieu),
    bo: cat(d.bo), ten_bo: cat(d.ten_bo), gu,
    chu_duyet: daDuyet ? bam(JSON.stringify([d.loi_doc, d.hook, d.cta, d.caption, d.khach_doi])) : '' };
  if (!daDuyet && !gia_tri.bo && !Object.keys(gu).length) return false;
  const khoa = d.du_an + (daDuyet ? ':duyet' : ':dung');
  const cu = p.nho.find(x => x.loai === 'ban_dung' && x.khoa === khoa);
  if (cu && ((cu.gia_tri?.da_xuat_tu_dong && suKien === 'da_dung') ||
      JSON.stringify(cu.gia_tri) === JSON.stringify(gia_tri))) return false;
  const noi_dung = [daDuyet ? 'Đã xuất' : daXuatTuDong ? 'Đã xuất tự động' : 'Đã dựng', gia_tri.ten_bo || gia_tri.nganh, gu.font_tieu_de, gu.mau_nhan].filter(Boolean).join(' · ');
  return nho(p, { loai: 'ban_dung', khoa, noi_dung, gia_tri });
}

export function guDaDung(shop, { nganh = '', mucTieu = '' } = {}) {
  const ds = doc(shop).nho.filter(x => x.loai === 'ban_dung' && dangDung(x))
    .filter(x => (x.gia_tri.bo || Object.keys(x.gia_tri.gu || {}).length) && (!nganh || !x.gia_tri.nganh || x.gia_tri.nganh === nganh) &&
      (!mucTieu || !x.gia_tri.muc_tieu || x.gia_tri.muc_tieu === mucTieu))
    .sort((a, b) => {
      const aa = a.gia_tri, bb = b.gia_tri;
      return Number(bb.da_duyet) - Number(aa.da_duyet) ||
        Number(!!nganh && bb.nganh === nganh) - Number(!!nganh && aa.nganh === nganh) ||
        Number(!!bb.da_xuat_tu_dong) - Number(!!aa.da_xuat_tu_dong) ||
        b.lan_cuoi.localeCompare(a.lan_cuoi);
    });
  return ds[0]?.gia_tri || null;
}

/* ---- giao diện báo: 'da_duyet' (khách xuất / giữ video) hoặc 'sua_noi_dung' (khách sửa chữ AI viết rồi Edit lại). Trả {moi: ['🧠 …']} ---- */
export function hoc(shop, suKien, d = {}) {
  const p = doc(shop), moi = [], ghiMoi = (r, s) => { if (r && r.moiDung) moi.push(s || r.x.noi_dung); };
  if (['da_dung', 'da_xuat_tu_dong'].includes(suKien)) {
    if (luuBanDung(p, d, suKien)) ghi(p);
    return { moi: [] };
  }
  if (suKien === 'da_duyet') {
    if (d.du_an && !luuBanDung(p, d, suKien)) return { moi: [] };
    const loiDoc = String(d.loi_doc || '').trim();
    // lời đọc giọng AI khách để ra video = bài mẫu của shop (video giữ tiếng gốc thì lời đọc không được đọc, không lấy làm mẫu)
    if (loiDoc && d.loi_thoai !== 'goc' && d.loi_thoai !== 'khong') {
      ghiMoi(nho(p, { loai: 'bai_mau', khoa: bam(loiDoc), noi_dung: loiDoc.slice(0, 3000),
        gia_tri: { loi_doc: loiDoc.slice(0, 3000), hook: String(d.hook || '').slice(0, 120), cta: String(d.cta || '').slice(0, 40), nganh: d.nganh || '', san_pham: String(d.san_pham || '').slice(0, 80), tong: d.tong || '' } }),
      'Lời đọc mẫu: ' + loiDoc.split('\n')[0].slice(0, 60) + '…');
      const cuoi = dongCuoi(loiDoc);
      if (CTA.test(cuoi)) ghiMoi(nho(p, { loai: 'cau_chot', khoa: bam(cuoi), noi_dung: cuoi.slice(0, 200), gia_tri: cuoi.slice(0, 200) }), 'Câu chốt: ' + cuoi.slice(0, 80));
    }
    ghiMoi(nhoXungHo(p, [loiDoc, d.caption].join('\n')));
    for (const [k, v] of Object.entries(d.khach_doi || {})) {
      const loai = DOI[k]; if (!loai || v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
      const gt = Array.isArray(v) ? v.join(',') : String(v);
      ghiMoi(nho(p, { loai: loai[0], khoa: k + '=' + gt, noi_dung: `${loai[1]}: ${d.ten && d.ten[k] ? d.ten[k] : gt}`, gia_tri: { o: k, v } }));
    }
  } else if (suKien === 'sua_noi_dung') {
    const truoc = d.truoc || {}, sau = d.sau || {}, ldSau = String(sau.loi_doc || '').trim(), ldTruoc = String(truoc.loi_doc || '').trim();
    if (ldSau && gon(ldSau) !== gon(ldTruoc)) {
      // bản khách tự sửa là bài mẫu mạnh nhất: dùng ngay
      const r = nho(p, { loai: 'bai_mau', khoa: bam(ldSau), noi_dung: ldSau.slice(0, 3000), nguon: 'khach_day',
        gia_tri: { loi_doc: ldSau.slice(0, 3000), hook: String(sau.hook || '').slice(0, 120), cta: String(sau.cta || '').slice(0, 40), nganh: d.nganh || '', san_pham: String(d.san_pham || '').slice(0, 80) } });
      if (r) moi.push('Lời đọc mẫu khách sửa: ' + ldSau.split('\n')[0].slice(0, 60) + '…');
      const cuoiS = dongCuoi(ldSau), cuoiT = dongCuoi(ldTruoc);
      if (cuoiS && gon(cuoiS) !== gon(cuoiT) && CTA.test(cuoiS)) { const k = nho(p, { loai: 'cau_chot', khoa: bam(cuoiS), noi_dung: cuoiS.slice(0, 200), gia_tri: cuoiS.slice(0, 200), nguon: 'khach_day' }); if (k) moi.push('Câu chốt: ' + cuoiS.slice(0, 80)); }
      // câu AI viết mà khách xoá / viết lại hẳn: ghi là câu shop không thích (gặp lại lần 2 thì AI tránh)
      const dongSau = ldSau.split(/\n+/).filter(s => s.trim());
      for (const s of ldTruoc.split(/\n+/).map(x => x.trim()).filter(Boolean)) {
        if (dongSau.some(y => tiLe(s, y) >= 0.5)) continue;
        ghiMoi(nho(p, { loai: 'tranh', khoa: gon(s).split(' ').slice(0, 8).join(' '), noi_dung: s.slice(0, 200), gia_tri: s.slice(0, 200) }), 'Tránh câu kiểu: ' + s.slice(0, 60));
      }
      ghiMoi(nhoXungHo(p, ldSau, 'khach_day'));
    }
  } else if (suKien === 'ho_so') {
    /* 🎁 công cụ miễn phí ở trang chủ (📝 Kịch bản AI, 🎙 Giọng đọc AI; chủ shop 19/11/2026: "khi thao tác thì tự lưu ngành, hồ sơ, khách, gu khách dần dần vào
       phần trợ lý AI để sau này làm việc thì có thông tin sẵn"): điều khách tự gõ (shop, sản phẩm, khách hàng, kênh chốt) nhớ ngay, không báo lại;
       lựa chọn (kiểu video, tông, độ dài, giọng, xưng hô…) là gu: chọn lặp lại mới thành thói quen. d: {ten_shop, nganh {id, ten}, san_pham, gia, gia_goc, diem,
       khuyen_mai, doi_tuong, kenh, ten_kenh, lien_he, xung_ho {xung, goi}, gu {ô: {v, ten}}, giong {id, ten} (giọng tiếng Việt)} */
    const t = (v, n = 160) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
    if (t(d.ten_shop)) nho(p, { loai: 'shop', khoa: gon(d.ten_shop) || 'shop', noi_dung: 'Shop: ' + t(d.ten_shop, 80), gia_tri: { ten: t(d.ten_shop, 80) }, nguon: 'khach_day' });
    if (d.nganh && d.nganh.id) nho(p, { loai: 'nganh', khoa: d.nganh.id, noi_dung: 'Ngành ' + (d.nganh.ten || d.nganh.id), gia_tri: d.nganh.id });
    if (t(d.san_pham)) {
      const sp = { ten: t(d.san_pham, 120), gia: t(d.gia, 40), gia_goc: t(d.gia_goc, 40), diem: String(d.diem || '').trim().slice(0, 600), khuyen_mai: t(d.khuyen_mai), nganh: (d.nganh && d.nganh.id) || '' };
      nho(p, { loai: 'san_pham', khoa: gon(sp.ten).slice(0, 60) || 'san-pham', noi_dung: sp.ten + (sp.gia ? ' · ' + sp.gia : ''), gia_tri: sp, nguon: 'khach_day' });
    }
    if (t(d.doi_tuong)) nho(p, { loai: 'khach_hang', khoa: gon(d.doi_tuong).slice(0, 60) || 'khach', noi_dung: 'Khách: ' + t(d.doi_tuong), gia_tri: t(d.doi_tuong), nguon: 'khach_day' });
    if (t(d.kenh, 20)) nho(p, { loai: 'kenh_chot', khoa: t(d.kenh, 20) + '|' + gon(d.lien_he), noi_dung: 'Chốt đơn: ' + (t(d.ten_kenh, 60) || t(d.kenh, 20)) + (t(d.lien_he, 60) ? ' ' + t(d.lien_he, 60) : ''),
      gia_tri: { kenh: t(d.kenh, 20), lien_he: t(d.lien_he, 80) }, nguon: 'khach_day' });
    if (d.xung_ho && (d.xung_ho.xung || d.xung_ho.goi)) { const x = { xung: t(d.xung_ho.xung, 12), goi: t(d.xung_ho.goi, 20) };
      ghiMoi(nho(p, { loai: 'xung_ho', khoa: `${x.xung}|${x.goi}`, noi_dung: [x.xung ? `Xưng "${x.xung}"` : '', x.goi ? `gọi khách "${x.goi}"` : ''].filter(Boolean).join(', '), gia_tri: x })); }
    for (const [o, g] of Object.entries(d.gu || {})) {
      if (!g || g.v == null || g.v === '') continue;
      ghiMoi(nho(p, { loai: 'gu', khoa: o + '=' + g.v, noi_dung: t(g.ten || g.v, 80), gia_tri: { o, v: g.v } }));
    }
    if (d.giong && d.giong.id) ghiMoi(nho(p, { loai: 'giong', khoa: 'giong_doc=' + d.giong.id, noi_dung: 'Giọng đọc: ' + t(d.giong.ten || d.giong.id, 60), gia_tri: { o: 'giong_doc', v: d.giong.id } }));
  } else throw new Error('Sự kiện không rõ: ' + suKien);
  ghi(p);
  return { moi: moi.map(s => '🧠 ' + s) };
}

/* ---- bộ não lấy những điều đang dùng: {co, loiDan[], lenh[{khoa, cau}], baiMau[{loi_doc, hook, san_pham}], cauChot, xungHo, tranh[], thoiQuen{}, nganh, nganhDa[]} ---- */
export function apDung(shop, { nganh = '' } = {}) {
  const p = doc(shop), dung = p.nho.filter(dangDung);
  const xep = arr => arr.sort((a, b) => ((b.nguon === 'khach_day') - (a.nguon === 'khach_day')) || (b.so_lan - a.so_lan) || (a.lan_cuoi < b.lan_cuoi ? 1 : -1));
  const top = loai => xep(dung.filter(x => x.loai === loai));
  // thói quen mỗi ô (font tiêu đề, giọng…): lấy giá trị dùng nhiều nhất, phải hơn hẳn giá trị đứng sau (khách đổi qua lại thì chưa coi là thói quen)
  const thoiQuen = {};
  for (const k of Object.keys(DOI)) {
    const ung = xep(p.nho.filter(x => !x.tat && x.gia_tri && x.gia_tri.o === k));
    if (ung[0] && dangDung(ung[0]) && (!ung[1] || ung[0].so_lan > ung[1].so_lan)) thoiQuen[k] = ung[0].gia_tri.v;
  }
  const nganhAll = xep(p.nho.filter(x => x.loai === 'nganh' && !x.tat)), tongNganh = nganhAll.reduce((s, x) => s + x.so_lan, 0);
  const baiMau = top('bai_mau').map(x => Object.assign({}, x.gia_tri, { loi_doc: x.noi_dung }));
  return {
    co: dung.length > 0,
    loiDan: top('loi_dan').map(x => x.noi_dung).slice(0, 8),
    lenh: top('lenh').map(x => ({ khoa: x.khoa, cau: x.gia_tri && x.gia_tri.cau, noi_dung: x.noi_dung })).filter(x => x.cau),
    // bài mẫu: cùng ngành trước, khách sửa trước, mới trước; tối đa 2 bài (AI nhỏ ít chỗ trong lời nhắc)
    baiMau: [...baiMau.filter(b => nganh && b.nganh === nganh), ...baiMau.filter(b => !(nganh && b.nganh === nganh))].slice(0, 2),
    cauChot: (top('cau_chot')[0] || {}).noi_dung || '',
    xungHo: (top('xung_ho')[0] || {}).gia_tri || null,
    tranh: top('tranh').map(x => x.noi_dung).slice(0, 8),
    thoiQuen,
    nganh: nganhAll[0] && nganhAll[0].so_lan >= NGUONG.nganh && nganhAll[0].so_lan / tongNganh >= 0.6 ? nganhAll[0].gia_tri : '',
    nganhDa: nganhAll.map(x => x.gia_tri)
  };
}

/* ---- 🎁 công cụ miễn phí ở trang chủ lấy lại hồ sơ để điền sẵn (điều khách đã tắt thì không lấy):
   {ten_shop, nganh, san_pham: [{ten, gia, gia_goc, diem, khuyen_mai, nganh}] mới trước, khach_hang[], kenh_chot {kenh, lien_he}, xung_ho {xung, goi}, gu {ô: giá trị chọn nhiều nhất}, giong} ---- */
export function hoSo(shop) {
  const p = doc(shop), con = p.nho.filter(x => !x.tat);
  const moi = loai => con.filter(x => x.loai === loai).sort((a, b) => (a.lan_cuoi < b.lan_cuoi ? 1 : -1));
  const nhieu = loai => con.filter(x => x.loai === loai).sort((a, b) => (b.so_lan - a.so_lan) || (a.lan_cuoi < b.lan_cuoi ? 1 : -1));
  const gu = {};
  for (const x of nhieu('gu')) { const o = x.gia_tri && x.gia_tri.o; if (o && !(o in gu)) gu[o] = x.gia_tri.v; }
  const nganh = nhieu('nganh')[0], kenh = moi('kenh_chot')[0], xh = nhieu('xung_ho')[0], giong = nhieu('giong')[0], ten = moi('shop')[0];
  return { shop: p.shop, ten_shop: ten && ten.gia_tri ? ten.gia_tri.ten : '', nganh: nganh ? nganh.gia_tri : '', san_pham: moi('san_pham').slice(0, 20).map(x => x.gia_tri),
    khach_hang: moi('khach_hang').slice(0, 8).map(x => x.gia_tri), kenh_chot: kenh ? kenh.gia_tri : null, xung_ho: xh ? xh.gia_tri : null, gu,
    giong: giong && giong.gia_tri ? giong.gia_tri.v : '', so_dieu: con.length };
}
