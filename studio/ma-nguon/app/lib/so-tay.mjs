/* 📚 Sổ tay edit của Claude: mỗi bài là 1 file app/so-tay/NN-<tên>.md, đầu file có phần ghi chú:
   ---
   tieu_de: ...      ngay: dd/mm/yyyy HH:MM     shop: <tên shop, trống = dùng chung mọi shop>
   nganh: <id ngành, nhiều ngành thì cách nhau dấu phẩy, trống = mọi ngành>     nguon: <file / lời dặn / video đã xuất>     tom_tat: <1-2 câu>
   ---
   Dùng chung cho AI Claude edit (ai-edit.mjs) và AI viết (ket-noi.mjs). */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

export const SO_TAY = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'so-tay');
/* Bài lọt vào bộ cài do nhầm: bản 2.3.65 và 2.3.66 gói luôn 1 bài máy dựng tự học lúc thử ("không nhạc nền, không chuyển cảnh, không bộ lọc"),
   thành sổ tay chung của mọi khách và làm AI Claude edit dựng nhạt đi. Nếu đúng tên và nội dung (SHA-256)
   thì coi như không có; khách đã sửa bài đó (nội dung khác) thì vẫn dùng. Không xoá file. Bộ cài từ 2.3.68 chỉ gói bài gốc. */
const BAI_LOT = { '03-phong-cach-video-video-1611-1717.md': '5c4660de2ac2768ff0d0d6ff8fda63feb9d07c24e9b185aeef4f59e34925ee11' };
const laBaiLot = (f, buf) => !!BAI_LOT[f] && crypto.createHash('sha256').update(buf).digest('hex') === BAI_LOT[f];
const KEYS = ['tieu_de', 'ngay', 'shop', 'nganh', 'nguon', 'tom_tat', 'sua'];   // sua = lúc khách sửa bài lần cuối
const mot = s => String(s == null ? '' : s).replace(/\s*\n+\s*/g, ' ').trim();
const khoa = s => mot(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
export const cungShop = (a, b) => !!a && !!b && khoa(a) === khoa(b);
// 1 bài gắn được cho nhiều ngành (chủ shop 17/11/2026: "1 sổ tay có thể gắn cho nhiều ngành, hoặc chọn chung, bấm + để gắn thêm ngành khác"):
// trong file ghi các mã ngành cách nhau dấu phẩy. Nhận chuỗi hoặc mảng, trả mảng mã đã bỏ trùng; rỗng = mọi ngành
export const tachNganh = s => [...new Set((Array.isArray(s) ? s : String(s == null ? '' : s).split(',')).map(mot).filter(x => x && x.length <= 80))].slice(0, 30);
const ghepNganh = s => tachNganh(s).join(', ');

function tach(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  const meta = {};
  if (m) m[1].split(/\r?\n/).forEach(l => { const k = /^(\w+):\s*(.*)$/.exec(l); if (k) meta[k[1]] = k[2].trim(); });
  if (meta.sua === 'undefined') meta.sua = '';   // bài ghi bởi bản ≤ 2.3.67 có dòng "sua: undefined" (chưa sửa lần nào)
  const noi_dung = m ? text.slice(m[0].length) : text;
  if (!meta.tieu_de) meta.tieu_de = ((noi_dung.match(/^#\s*(.+)$/m) || [])[1] || '').replace(/^Sổ tay edit\s*\d*\s*[—-]\s*/i, '');
  if (!meta.tom_tat) meta.tom_tat = ((noi_dung.match(/^>\s*(?:Tóm tắt:\s*)?(.+)$/m) || noi_dung.match(/^-\s+(.+)$/m) || [])[1] || '').slice(0, 220);
  return { meta, noi_dung };
}

/* Danh sách bài (mới nhất lên đầu) */
export function dsBai() {
  let fs_ = [];
  try { fs_ = fs.readdirSync(SO_TAY).filter(f => /\.md$/i.test(f)); } catch { return []; }
  return fs_.map(f => {
    const buf = fs.readFileSync(path.join(SO_TAY, f));
    if (laBaiLot(f, buf)) return null;
    const { meta, noi_dung } = tach(buf.toString('utf8'));
    return Object.assign({ file: f, chu: noi_dung.split(/\s+/).filter(Boolean).length }, Object.fromEntries(KEYS.map(k => [k, meta[k] || ''])), { cac_nganh: tachNganh(meta.nganh), noi_dung });
  }).filter(Boolean).sort((a, b) => b.file.localeCompare(a.file, undefined, { numeric: true }));
}
export function docBai(file) {
  const f = path.join(SO_TAY, path.basename(String(file)));
  if (!fs.existsSync(f)) return null;
  const { meta, noi_dung } = tach(fs.readFileSync(f, 'utf8'));
  return Object.assign({ file: path.basename(f) }, meta, { cac_nganh: tachNganh(meta.nganh), noi_dung });
}
const ngayGio = () => { const d = new Date(), p = x => String(x).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const slug = s => String(s || 'bai').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'bai';

/* Ghi 1 bài mới, trả về tên file */
export function ghiBai({ tieu_de, noi_dung, shop = '', nganh = '', nguon = '', tom_tat = '' }) {
  fs.mkdirSync(SO_TAY, { recursive: true });
  const so = Math.max(0, ...fs.readdirSync(SO_TAY).map(f => parseInt(f, 10) || 0)) + 1;
  const file = `${String(so).padStart(2, '0')}-${slug(shop ? shop + '-' + tieu_de : tieu_de)}.md`;
  let body = String(noi_dung || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim();
  const t = tach(body);
  const meta = { tieu_de: mot(tieu_de || t.meta.tieu_de || 'Bài dạy thêm'), ngay: ngayGio(), shop: mot(shop), nganh: ghepNganh(nganh), nguon: mot(nguon), tom_tat: mot(tom_tat || t.meta.tom_tat).slice(0, 300) };
  const head = '---\n' + KEYS.map(k => `${k}: ${meta[k] || ''}`).join('\n') + '\n---\n';   // sua trống: bài mới chưa sửa lần nào
  fs.writeFileSync(path.join(SO_TAY, file), head + body + '\n');
  return { file, ...meta };
}

/* Sửa 1 bài (khách bấm ✏ Sửa): giữ tên file, ngày học và nguồn; ghi thêm lúc sửa */
export function suaBai(file, { tieu_de, noi_dung, shop = '', nganh = '', tom_tat = '' }) {
  const f = path.join(SO_TAY, path.basename(String(file)));
  if (!fs.existsSync(f)) throw new Error('Không có bài này');
  const cu = tach(fs.readFileSync(f, 'utf8'));
  const body = String(noi_dung == null ? cu.noi_dung : noi_dung).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim();
  if (body.length < 10) throw new Error('Nội dung bài còn trống');
  const meta = { tieu_de: mot(tieu_de || cu.meta.tieu_de || 'Bài dạy thêm'), ngay: cu.meta.ngay || ngayGio(), shop: mot(shop), nganh: ghepNganh(nganh), nguon: mot(cu.meta.nguon), tom_tat: mot(tom_tat).slice(0, 300), sua: ngayGio() };
  fs.writeFileSync(f, '---\n' + KEYS.map(k => `${k}: ${meta[k]}`).join('\n') + '\n---\n' + body + '\n');
  return { file: path.basename(f), ...meta, cac_nganh: tachNganh(meta.nganh) };
}

/* Chuyển 1 bài sang sổ tay khác / gắn ngành khác (khách bấm trên thẻ bài): chỉ đổi shop và nganh, giữ nguyên nội dung, tiêu đề,
   tóm tắt, ngày học, nguồn và lúc sửa. shop: '' = sổ tay chung, tên = sổ tay riêng đó (tên mới = sổ tay mới).
   nganh: chuỗi hoặc mảng mã ngành, '' / [] = mọi ngành. Tham số nào bỏ trống (undefined) thì phần đó giữ nguyên. */
export function chuyenBai(file, { shop, nganh } = {}) {
  const f = path.join(SO_TAY, path.basename(String(file)));
  if (!fs.existsSync(f)) throw new Error('Không có bài này');
  const cu = tach(fs.readFileSync(f, 'utf8'));
  const meta = Object.fromEntries(KEYS.map(k => [k, mot(cu.meta[k])]));
  if (shop !== undefined) meta.shop = mot(shop).slice(0, 60);
  meta.nganh = ghepNganh(nganh !== undefined ? nganh : meta.nganh);
  fs.writeFileSync(f, '---\n' + KEYS.map(k => `${k}: ${meta[k]}`).join('\n') + '\n---\n' + cu.noi_dung.trim() + '\n');
  return { file: path.basename(f), ...meta, cac_nganh: tachNganh(meta.nganh) };
}

/* Chọn bài đưa cho Claude: phong cách riêng của shop trước (ưu tiên cao nhất), rồi bài chung (đúng ngành / mọi ngành).
   nganh: 1 mã hoặc mảng mã (ngành khách tự tạo + ngành gốc nó mượn: lấy bài của cả hai) */
export function chonBai({ shop = '', nganh = '', toiDa = 26000, chiShop = false } = {}) {
  const ds = dsBai().reverse();               // cũ → mới: bài mới sau, đè ý bài cũ khi trái nhau
  const cacNganh = (Array.isArray(nganh) ? nganh : [nganh]).filter(Boolean);
  const rieng = shop ? ds.filter(b => cungShop(b.shop, shop)) : [];
  // bài chung: không gắn ngành = mọi video; gắn nhiều ngành thì trúng 1 ngành của video là dùng
  const chung = chiShop ? [] : ds.filter(b => !b.shop && (!b.cac_nganh.length || !cacNganh.length || b.cac_nganh.some(x => cacNganh.includes(x))));
  let out = '', con = toiDa;
  const them = (b, nhan) => { if (con <= 200) return; const t = b.noi_dung.slice(0, con); out += `\n\n--- ${nhan}: ${b.tieu_de} (${b.ngay}${b.nganh ? ', ngành ' + b.nganh : ''}) ---\n${t}`; con -= t.length; };
  // Bài nhận diện xe đạp cần có chỗ khi đã xác định đúng ngành.
  const xeDap = cacNganh.includes('rieng-xe-dap') && chung.find(b => b.file === 'xe-dap-nhan-dien-va-dung.md');
  if (xeDap) them(xeDap, 'Sổ tay ngành Xe đạp');
  rieng.forEach(b => them(b, `PHONG CÁCH RIÊNG CỦA SHOP ${b.shop}`));
  chung.filter(b => b !== xeDap).forEach(b => them(b, 'Sổ tay chung'));
  return { text: out, soRieng: rieng.length, soChung: chung.length };
}
