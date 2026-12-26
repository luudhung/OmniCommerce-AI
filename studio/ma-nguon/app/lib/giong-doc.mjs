/* 🎙 Giọng đọc AI ở trang chủ: công cụ MIỄN PHÍ, không cần bản quyền (chủ shop 19/11/2026: "tạo giọng đọc từ văn bản, có đầy đủ các tính năng
   hay xịn như các web khác vẫn bán tính phí, giả lập giọng"; "phần giọng đọc đã có trong phần mềm rồi mà lôi ra ngoài thôi").
   Bộ đọc vẫn là speak() của tao-video.mjs (VieNeu-TTS 25 giọng Bắc / Trung / Nam, Piper nhẹ, giọng của tôi đã học). Module này thêm:
   - tốc độ 0.5–2x, cao độ ±6 nửa cung (cộng vào kiểu đọc đang chọn), âm lượng giọng
   - ngắt nghỉ đúng chỗ: [nghỉ 1s] / [ngắt 0.5] / [dừng 2 giây] trong văn bản (cả bài vẫn chỉ nạp bộ đọc 1 lần)
   - đọc số, giá tiền, phần trăm, giờ, ngày, số điện thoại thành chữ (199k, 1tr2, 1.200.000đ, 50%, 8h30, 0900.000.000) để giọng không vấp
   - câu quá dài tự tách ở dấu phẩy (giọng AI đọc câu dài dễ hụt hơi; phụ đề cũng dễ đọc hơn)
   - nhạc nền từ kho nhạc của Studio (tự lặp, vào nhẹ, nhỏ dần ở cuối), xuất MP3 / WAV + phụ đề SRT theo từng câu
   File ra nằm trong app\media (kho của Studio: mở trình dựng là thấy). Không import tao-video.mjs: lệnh `giong-doc` của nó nạp module này lúc chạy
   (nạp vòng kèm top-level await sẽ treo), nên speak / ffmpeg / probe được truyền vào. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { docSo } = require('./noi-dung.js');

export const GIOI_HAN = 12000;   // ký tự mỗi phần đọc (≈ 2.000 từ ≈ 10 phút): văn bản dài hơn tự chia nhiều phần rồi ghép lại (tối đa 120.000 ký tự mỗi lần tạo)

/* 🌍 Giọng nước ngoài (chủ shop 19/11: "nút chọn ngôn ngữ… xuất bản giọng và nội dung quốc gia khác"): giọng Piper chạy trên máy, tải 1 lần
   từ HuggingFace rhasspy/piper-voices (kiểm SHA-256) vào tools\piper\voices. CHỈ giọng được dùng thương mại (CC0 / public domain / CC BY /
   CC BY-SA), kiểm MODEL_CARD 19/11/2026. Tiếng Trung / Thái / Nhật / Hàn / Indonesia trên Piper hiện chỉ có giọng cấm thương mại (NC) hoặc
   không rõ giấy phép (hoặc cần Piper 1.5 mới hơn bản trên máy khách): chưa đưa vào, kịch bản các tiếng đó vẫn viết được bằng Claude / ChatGPT. */
export const NGOAI = [
  { id: 'en-kristin', ngon_ngu: 'en', ten: 'Kristin', gioi: 'nữ', vung: 'Mỹ', duong: 'en/en_US/kristin/medium', model: 'en_US-kristin-medium', mb: 61, giay_phep: 'public domain' },
  { id: 'en-kathleen', ngon_ngu: 'en', ten: 'Kathleen', gioi: 'nữ', vung: 'Mỹ', duong: 'en/en_US/kathleen/medium', model: 'en_US-kathleen-medium', mb: 61, giay_phep: 'CC0' },
  { id: 'en-cori', ngon_ngu: 'en', ten: 'Cori', gioi: 'nữ', vung: 'Anh', duong: 'en/en_GB/cori/high', model: 'en_GB-cori-high', mb: 109, giay_phep: 'public domain' },
  { id: 'en-john', ngon_ngu: 'en', ten: 'John', gioi: 'nam', vung: 'Mỹ', duong: 'en/en_US/john/medium', model: 'en_US-john-medium', mb: 61, giay_phep: 'public domain' },
  { id: 'en-joe', ngon_ngu: 'en', ten: 'Joe', gioi: 'nam', vung: 'Mỹ', duong: 'en/en_US/joe/medium', model: 'en_US-joe-medium', mb: 61, giay_phep: 'CC0' },
  { id: 'es-daniela', ngon_ngu: 'es', ten: 'Daniela', gioi: 'nữ', vung: 'Argentina', duong: 'es/es_AR/daniela/high', model: 'es_AR-daniela-high', mb: 109, giay_phep: 'CC BY-SA 4.0' },
  { id: 'es-dave', ngon_ngu: 'es', ten: 'Dave', gioi: 'nam', vung: 'Tây Ban Nha', duong: 'es/es_ES/davefx/medium', model: 'es_ES-davefx-medium', mb: 61, giay_phep: 'CC0' },
  { id: 'fr-siwis', ngon_ngu: 'fr', ten: 'Siwis', gioi: 'nữ', vung: 'Pháp', duong: 'fr/fr_FR/siwis/medium', model: 'fr_FR-siwis-medium', mb: 61, giay_phep: 'CC BY 4.0' },
  { id: 'de-thorsten', ngon_ngu: 'de', ten: 'Thorsten', gioi: 'nam', vung: 'Đức', duong: 'de/de_DE/thorsten/high', model: 'de_DE-thorsten-high', mb: 109, giay_phep: 'CC0' },
  { id: 'pt-faber', ngon_ngu: 'pt', ten: 'Faber', gioi: 'nam', vung: 'Brazil', duong: 'pt/pt_BR/faber/medium', model: 'pt_BR-faber-medium', mb: 61, giay_phep: 'CC0' },
  { id: 'ru-dmitri', ngon_ngu: 'ru', ten: 'Dmitri', gioi: 'nam', vung: 'Nga', duong: 'ru/ru_RU/dmitri/medium', model: 'ru_RU-dmitri-medium', mb: 61, giay_phep: 'CC0' },
  { id: 'it-paola', ngon_ngu: 'it', ten: 'Paola', gioi: 'nữ', vung: 'Ý', duong: 'it/it_IT/paola/medium', model: 'it_IT-paola-medium', mb: 61, giay_phep: 'CC0' }
];
const coGiong = (dir, g) => fs.existsSync(path.join(dir, g.model + '.onnx')) && fs.existsSync(path.join(dir, g.model + '.onnx.json'));
// danh sách giọng nước ngoài + đã tải chưa (voicesDir = tools\piper\voices)
export const dsGiongNgoai = voicesDir => NGOAI.map(g => Object.assign({}, g, { co: coGiong(voicesDir, g) }));
/* ⬇ tải 1 giọng nước ngoài: .onnx (kiểm SHA-256 theo HuggingFace) + .onnx.json. taiVe(url, file, onPct) → {sha, size} của tao-video.mjs */
export async function caiGiongNgoai(id, { taiVe, piperDir, say = () => {} }) {
  const g = NGOAI.find(x => x.id === id); if (!g) throw new Error('Không có giọng này');
  const dir = path.join(piperDir, 'voices'); fs.mkdirSync(dir, { recursive: true });
  if (coGiong(dir, g)) return { ok: true, id, da_co: true };
  say({ pct: 2, buoc: `Lấy thông tin giọng ${g.ten}` });
  const r = await fetch(`https://huggingface.co/api/models/rhasspy/piper-voices/tree/main/${g.duong}`, { headers: { 'User-Agent': 'atd-studio' } });
  if (!r.ok) throw new Error(`Không đọc được thông tin giọng ${g.ten} (HTTP ${r.status}): kiểm tra mạng rồi bấm lại`);
  const ds = (await r.json()).filter(x => x.type === 'file' && (x.path.endsWith(g.model + '.onnx') || x.path.endsWith(g.model + '.onnx.json')))
    .sort((a, b) => (a.size || 0) - (b.size || 0));   // file .json nhỏ trước, .onnx sau: đứt giữa chừng thì chưa có .onnx → chưa tính là đã cài
  if (ds.length < 2) throw new Error(`Giọng ${g.ten} chưa có trên máy chủ giọng đọc, thử lại sau`);
  const tong = ds.reduce((s, x) => s + (x.size || 1), 0); let xong = 0;
  for (const x of ds) {
    const f = path.join(dir, path.basename(x.path));
    const k = await taiVe('https://huggingface.co/rhasspy/piper-voices/resolve/main/' + x.path, f, p => say({ pct: 4 + 94 * (xong + p * (x.size || 1)) / tong, buoc: `Tải giọng ${g.ten} (${g.mb} MB)` }));
    if (x.lfs && k.sha !== x.lfs.oid) { fs.rmSync(f, { force: true }); throw new Error(`Giọng ${g.ten} tải về không trọn vẹn, bấm lại`); }
    xong += x.size || 1;
  }
  say({ pct: 100, buoc: `Đã tải giọng ${g.ten}` });
  return { ok: true, id };
}
const CAU_DAI = 200;              // câu dài hơn: tách ở dấu phẩy / chấm phẩy, vẫn dài thì cắt theo từ
const kep = (x, a, b, md) => { x = +x; return isFinite(x) && x !== 0 ? Math.min(b, Math.max(a, x)) : md; };

// ---- đọc số thành chữ ----
// "1.200.000" / "1,200" (nhóm 3 chữ số) = phân cách nghìn; "1,5" / "1.5" = số thập phân
function soThuc(s) {
  s = String(s).trim();
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return parseInt(s.replace(/[.,]/g, ''), 10);
  return parseFloat(s.replace(',', '.'));
}
const tungSo = s => String(s).replace(/\D/g, '').split('').map(d => docSo(+d)).join(' ');
function docSoThuc(x) {   // 1.5 → "một phẩy năm"; số nguyên → docSo
  if (!isFinite(x)) return '';
  if (Number.isInteger(x)) return docSo(x);
  const [a, b] = String(+x.toFixed(3)).split('.');
  return docSo(+a) + ' phẩy ' + (/^0/.test(b) ? tungSo(b) : docSo(+b));
}
const DON_VI = { k: 1e3, 'nghìn': 1e3, 'ngàn': 1e3, tr: 1e6, 'triệu': 1e6, 'tỷ': 1e9, 'tỉ': 1e9 };
const SAU = '(?![\\p{L}\\d])';   // không dính liền chữ / số phía sau (5km, 2 trận… giữ nguyên)
export function docThanhChu(t) {
  t = String(t);
  // số điện thoại (0 + 9-11 chữ số, có thể chấm / cách / gạch): đọc từng số, ngắt theo nhóm
  t = t.replace(/(?<![\p{L}\d.,])0\d{2,4}(?:[.\s-]?\d{2,4}){1,3}(?![\p{L}\d])/gu, m => {
    const so = m.replace(/\D/g, ''); if (so.length < 9 || so.length > 12) return m;
    const nhom = m.split(/[.\s-]+/).filter(Boolean);   // viết liền: tách 4-3-3 (4-3-4) như người Việt đọc số điện thoại
    return (nhom.length > 1 ? nhom : [so.slice(0, 4), so.slice(4, 7), so.slice(7)]).map(tungSo).join(', ');
  });
  t = t.replace(/\b24\s?\/\s?7\b/g, 'hai bốn trên bảy');
  // 1tr2, 2 triệu 5 → một triệu hai trăm nghìn
  t = t.replace(new RegExp('(\\d+)\\s?(?:tr|triệu)\\s?(\\d)' + SAU, 'giu'), (_, a, b) => docSo(+a * 1e6 + +b * 1e5));
  // 199k, 50 nghìn, 1,5 triệu, 2 tỷ
  t = t.replace(new RegExp('(\\d+(?:[.,]\\d+)*)\\s?(k|nghìn|ngàn|tr|triệu|tỷ|tỉ)' + SAU, 'giu'), (m, s, dv) => {
    const x = soThuc(s) * DON_VI[dv.toLowerCase()]; return isFinite(x) ? docSo(Math.round(x)) : m;
  });
  // tiền có đơn vị đồng: 1.200.000đ, 350.000 VNĐ, 99,000 đồng
  t = t.replace(new RegExp('(\\d+(?:[.,]\\d+)*)\\s?(?:đ|đồng|vnđ|vnd)' + SAU, 'giu'), (m, s) => docSoThuc(soThuc(s)) + ' đồng');
  t = t.replace(/(\d+(?:[.,]\d+)?)\s?%/g, (m, s) => docSoThuc(soThuc(s)) + ' phần trăm');
  // giờ: 8h30, 20:30, 8h
  t = t.replace(/(?<![\p{L}\d])(\d{1,2})\s?(?:h|g|:)\s?(\d{2})(?![\p{L}\d])/gu, (m, h, p) => +h < 25 && +p < 60 ? `${docSo(+h)} giờ${+p ? ' ' + docSo(+p) : ''}` : m);
  t = t.replace(/(?<![\p{L}\d])(\d{1,2})\s?h(?![\p{L}\d])/gu, (m, h) => +h < 25 ? docSo(+h) + ' giờ' : m);
  // ngày: 19/11, 19/11/2026
  t = t.replace(/(?<![\p{L}\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?![\p{L}\d/])/gu, (m, d, mo, y, o, s) =>
    +d >= 1 && +d <= 31 && +mo >= 1 && +mo <= 12 ? `${/ngày\s*$/i.test(s.slice(Math.max(0, o - 6), o)) ? '' : 'ngày '}${docSo(+d)} tháng ${docSo(+mo)}${y ? ' năm ' + docSo(+y) : ''}` : m);
  // số còn lại đứng riêng: 1.200.000, 1,5, 15 (tên mẫu như X1, A54 giữ nguyên)
  t = t.replace(/(?<![\p{L}\d])(\d+(?:[.,]\d+)*)(?![\p{L}\d])/gu, (m, s) => { const x = soThuc(s); return isFinite(x) ? docSoThuc(x) : m; });
  return t;
}

// bỏ thứ giọng đọc không đọc được: emoji, link, ký hiệu định dạng (#, *, _, ~, |, <>)
const lamSach = s => String(s).replace(/https?:\/\/\S+|www\.\S+/gi, ' ').replace(/\p{Extended_Pictographic}|[\u{FE0F}\u{200D}]/gu, ' ')
  .replace(/[#*_~|<>^=\\]+/g, ' ').replace(/&/g, ' và ').replace(/\s+/g, ' ').trim();
const coChu = s => /[\p{L}\d]/u.test(s);

// 1 dòng → các câu (như speak, thêm dấu câu Trung / Nhật 。！？), câu dài tách ở , ; : rồi gom lại ≤ CAU_DAI; không có dấu phẩy thì cắt theo ~35 từ
function tachCau(dong) {
  const out = [];
  for (const c of String(dong).split(/(?<=[.!?…])\s+|(?<=[。！？])/).map(s => s.trim()).filter(Boolean)) {
    if (c.length <= CAU_DAI) { out.push(c); continue; }
    let cur = '';
    const day = p => { if (cur && (cur + ' ' + p).length > CAU_DAI) { out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p; };
    for (const p of c.split(/(?<=[,;:])\s+/)) {
      if (p.length <= CAU_DAI * 1.5) { day(p); continue; }
      const tu = p.split(/\s+/);
      for (let i = 0; i < tu.length; i += 35) day(tu.slice(i, i + 35).join(' '));
    }
    if (cur) out.push(cur);
  }
  return out;
}

// [nghỉ 1s] [ngắt 0,5] [dừng 2 giây] [pause 1] → giây nghỉ (trống = 1 giây)
const RE_NGHI = /\[\s*(?:nghỉ|nghi|ngắt|ngat|dừng|dung|pause)\s*(\d+(?:[.,]\d+)?)?\s*(?:s|giây|giay|sec)?\s*\]/giu;
/* Văn bản khách gõ → {cau: câu đưa bộ đọc (đã làm sạch, đã đọc số), goc: câu gốc (cho phụ đề), nghi: giây nghỉ thêm sau mỗi câu, dau: giây nghỉ trước câu đầu} */
export function phanTich(text, docSoOn = true) {
  const DAU = '\u0001';
  const t = String(text || '').replace(/\r/g, '').replace(RE_NGHI, (m, s) => `\n${DAU}${s ? soThuc(s) : 1}\n`);
  const cau = [], goc = [], nghi = []; let dau = 0;
  for (const dong of t.split('\n')) {
    if (dong.startsWith(DAU)) { const g = kep(dong.slice(1), 0.1, 10, 1); if (cau.length) nghi[cau.length - 1] += g; else dau += g; continue; }
    for (const c of tachCau(dong)) {
      const doc = lamSach(docSoOn ? docThanhChu(c) : c);
      if (!coChu(doc)) continue;   // câu chỉ có ký hiệu / emoji: bỏ
      cau.push(doc); goc.push(String(c).replace(/\s+/g, ' ').trim()); nghi.push(0);
    }
  }
  return { cau, goc, nghi, dau: Math.min(10, dau) };
}

// giây → "00:01:02,345" (phụ đề SRT)
const tgSrt = s => { const ms = Math.max(0, Math.round(s * 1000)), p = (n, k = 2) => String(n).padStart(k, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
export const taoSrt = ds => ds.map((c, i) => `${i + 1}\n${tgSrt(c.t0)} --> ${tgSrt(c.t1)}\n${c.text}\n`).join('\n');

const tenTep = () => { const d = new Date(), p = n => String(n).padStart(2, '0');
  return `giong-doc-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

/* q: {text, voice, style, toc_do (0.5–2), cao_do (−6…6), am_giong (0.5–2), doc_so (mặc định true, chỉ tiếng Việt), nhac (tên file trong kho nhạc, '' = không),
       am_nhac (0–1, mặc định 0.18), dang ('mp3' | 'wav')}. voice là id giọng nước ngoài (NGOAI) thì đọc bằng giọng Piper đó (phải tải trước)
   ham: {speak, ffmpeg, probe, mediaDir, nhacDir, piperDir, log, prog}
   → {ok, file (trong app/media), duration, cau: [{text, t0, t1}], srt, voice, style, so_cau, ky_tu, ngon_ngu, nhac: {ten, tac_gia, giay_phep, ghi_cong} | null} */
export async function taoGiongDoc(q, { speak, ffmpeg, probe, mediaDir, nhacDir, piperDir, log = () => {}, prog = () => {} }) {
  const text = String(q.text || '').trim();
  if (!text) throw new Error('Chưa có văn bản để đọc');
  if (text.length > GIOI_HAN * 10) throw new Error(`Văn bản dài ${text.length.toLocaleString('vi-VN')} ký tự, quá ${(GIOI_HAN * 10).toLocaleString('vi-VN')} ký tự mỗi lần (khoảng 100 phút đọc): chia thành vài lần tạo nhé`);
  const ngoai = NGOAI.find(g => g.id === q.voice) || null;
  if (ngoai && !(piperDir && coGiong(path.join(piperDir, 'voices'), ngoai))) throw new Error(`Chưa tải giọng ${ngoai.ten}: bấm ⬇ Tải giọng trước`);
  prog({ pct: 3, buoc: 'Chuẩn bị văn bản' });
  const { cau, goc, nghi, dau } = phanTich(text, !ngoai && q.doc_so !== false);   // đọc số thành chữ: chỉ cho tiếng Việt (giọng nước ngoài tự đọc số)
  if (!cau.length) throw new Error('Văn bản chưa có chữ nào đọc được');
  // nhạc nền: chỉ nhận file trong kho nhạc của Studio
  let nhac = null, nhacFile = '';
  if (q.nhac) {
    nhacFile = path.join(nhacDir, path.basename(String(q.nhac)));
    if (!fs.existsSync(nhacFile)) throw new Error('Không thấy bài nhạc nền đã chọn trong kho nhạc');
    try { const x = JSON.parse(fs.readFileSync(path.join(nhacDir, 'danh-sach.json'), 'utf8')).find(m => m.file === path.basename(nhacFile)) || {};
      nhac = { ten: x.ten || path.parse(nhacFile).name, tac_gia: x.tac_gia || '', giay_phep: x.giay_phep || '', ghi_cong: x.ghi_cong || '' }; }
    catch { nhac = { ten: path.parse(nhacFile).name, tac_gia: '', giay_phep: '', ghi_cong: '' }; }
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'giong-doc-'));
  try {
    // @@TIEN_DO doc:true = bước đọc (lâu nhất, bộ đọc không báo %): giao diện cho thanh chạy theo thời gian ước lượng
    /* văn bản dài (quá GIOI_HAN ký tự hoặc quá 300 câu): tự chia nhiều phần, đọc từng phần rồi ghép lại thành 1 file, đủ cả kịch bản (chủ shop 20/11:
       "nếu ký tự không đủ thì tự thêm nhiều khung, hoặc tách từng đoạn âm thanh, sao cho đủ kịch bản"). Mỗi phần speak nạp bộ đọc 1 lần
       (dòng lệnh ghép câu của Windows có giới hạn độ dài nên không gom 1 lần); giữa 2 phần chèn khe nghỉ như giữa 2 câu */
    const phan = []; let a = 0;
    while (a < cau.length) { let b = a, n = 0; while (b < cau.length && b - a < 300 && (b === a || n + cau[b].length + 1 <= GIOI_HAN)) { n += cau[b].length + 1; b++; } phan.push([a, b]); a = b; }
    prog({ pct: 8, buoc: `Đang đọc ${cau.length} câu${phan.length > 1 ? ` (${phan.length} phần)` : ''}`, doc: true, so_cau: cau.length, ky_tu: cau.join(' ').length });
    log(`🎙 Đọc ${cau.length} câu${phan.length > 1 ? `, chia ${phan.length} phần` : ''}, giọng ${q.voice || 'mặc định'}`);
    const wav = path.join(tmp, 'giong.wav'), them = ngoai ? { giong: { id: ngoai.id, ten: ngoai.ten, engine: 'piper', model: ngoai.model, speaker: null } } : {};
    const doc1 = (x, y, f) => speak(cau.slice(x, y).join('\n'), q.voice, q.style, f, Object.assign({ cau: cau.slice(x, y), nghi: nghi.slice(x, y), toc_do: kep(q.toc_do, 0.5, 2, 1), cao_do: kep(q.cao_do, -6, 6, 0) }, them));
    let r;
    if (phan.length === 1) r = doc1(0, cau.length, wav);
    else {
      const KHE = 0.35, xong = [], seg = []; let t = 0;
      phan.forEach(([x, y], k) => {
        const f = path.join(tmp, `phan-${k}.wav`); log(`🎙 Phần ${k + 1}/${phan.length}: câu ${x + 1}–${y}`);
        const rk = doc1(x, y, f), dk = +rk.duration || +(probe(f).duration) || 0;
        for (const s of rk.segments || []) seg.push(Object.assign({}, s, { t0: s.t0 + t, t1: s.t1 + t }));
        xong.push({ f, rk }); t += dk + (k < phan.length - 1 ? KHE : 0);
      });
      const fc = xong.map((x, k) => `[${k}:a]${k < xong.length - 1 ? `apad=pad_dur=${KHE},` : ''}aresample=48000[p${k}]`).join(';') + ';' + xong.map((x, k) => `[p${k}]`).join('') + `concat=n=${xong.length}:v=0:a=1[o]`;
      const g = spawnSync(ffmpeg, ['-y', '-v', 'error', ...xong.flatMap(x => ['-i', x.f]), '-filter_complex', fc, '-map', '[o]', '-c:a', 'pcm_s16le', wav], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
      if (g.status !== 0 || !fs.existsSync(wav)) throw new Error('Ghép các phần giọng đọc lỗi: ' + String(g.stderr || g.error || '').slice(-300));
      r = { duration: +(probe(wav).duration) || t, segments: seg, voice: xong[0].rk.voice, style: xong[0].rk.style };
    }
    prog({ pct: 90, buoc: nhac ? 'Ghép nhạc nền' : 'Xuất file' });
    // ▶ nghe thử 1 giọng (nghe_thu): mỗi giọng 1 file cố định, ghi đè, không làm đầy kho
    const dangWav = q.dang === 'wav', ra = path.join(mediaDir, (q.nghe_thu ? 'giong-nghe-' + (String(q.voice || 'mac-dinh').replace(/[^\w-]/g, '').slice(0, 40) || 'mac-dinh') : tenTep()) + (dangWav ? '.wav' : '.mp3'));
    const amGiong = kep(q.am_giong, 0.5, 2, 1), D = r.duration + dau, duoi = nhac ? 1.5 : 0, T = D + duoi;
    let fc = `[0:a]${dau ? `adelay=${Math.round(dau * 1000)}:all=1,` : ''}volume=${amGiong.toFixed(2)}[g]`;
    const vao = ['-i', wav];
    if (nhac) {
      const amNhac = Math.min(1, Math.max(0.02, isFinite(+q.am_nhac) && q.am_nhac !== '' ? +q.am_nhac : 0.18));
      vao.push('-stream_loop', '-1', '-i', nhacFile);
      fc += `;[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=${amNhac.toFixed(3)},atrim=0:${T.toFixed(2)},afade=t=in:d=0.8,afade=t=out:st=${Math.max(0, T - 2.5).toFixed(2)}:d=2.5[n]` +
        `;[g]apad=pad_dur=${duoi}[g2];[g2][n]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[o]`;
    } else fc += ';[g]alimiter=limit=0.95[o]';
    // 🏷 giọng đọc AI: file luôn mang dấu "nội dung được tạo hoặc chỉnh sửa bằng AI" (metadata máy đọc được, lib/nhan-ai.js, Luật Trí tuệ nhân tạo); có nhạc nền = ghép
    let dauAi = []; try { dauAi = require('./nhan-ai.js').thamSo(['giong'], { hoanToan: !nhac, dang: dangWav ? 'wav' : 'mp3' }); } catch {}
    const kq = spawnSync(ffmpeg, ['-y', '-v', 'error', ...vao, '-filter_complex', fc, '-map', '[o]', '-ar', '48000', '-ac', '2',
      ...(dangWav ? ['-c:a', 'pcm_s16le'] : ['-c:a', 'libmp3lame', '-b:a', '192k']), ...dauAi, ra], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    if (kq.status !== 0 || !fs.existsSync(ra)) throw new Error('Xuất file giọng đọc lỗi: ' + String(kq.stderr || kq.error || '').slice(-300));
    // mốc từng câu (speak trả theo đúng thứ tự câu đưa vào) + phụ đề bằng câu gốc khách gõ
    const ds = (r.segments || []).map((s, i) => ({ text: goc[i] || s.text, t0: +(s.t0 + dau).toFixed(3), t1: +(s.t1 + dau).toFixed(3) }));
    prog({ pct: 100, buoc: 'Xong' });
    return { ok: true, file: path.basename(ra), duration: +(probe(ra).duration || T).toFixed(2), cau: ds, srt: taoSrt(ds), voice: r.voice, style: r.style,
      so_cau: cau.length, ky_tu: text.length, ngon_ngu: ngoai ? ngoai.ngon_ngu : 'vi', nhac };
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
}
