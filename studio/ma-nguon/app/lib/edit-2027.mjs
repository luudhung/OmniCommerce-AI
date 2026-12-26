/* ⚡ EDIT 2027 (chủ shop 18/11/2026): "giống y chức năng của mục AI Claude edit nhưng hoàn toàn sài free, trên máy tính; cũng cho xem video,
   chọn ngành, lên mạng chọn, xem clip đối thủ… không tốn token". Dùng lại nguyên luồng AI Claude edit (ai-edit.mjs chay: nghe clip, chốt lời thoại,
   chọn giọng, lệnh trong ô ghi chú, thứ tự clip…), chỉ thay "bộ não": AI chạy trên máy (ai-may.mjs) + luật dựng của ATD.
   Các bước của bộ não: 🎞 xem tấm ghép khung hình → 🔎 soi video đối thủ (doi-thu.mjs: tự tìm trên YouTube + video TikTok / Facebook / Instagram… khách dán link
   hoặc lưu về máy; tải thử 15 giây đầu, đếm nhịp cắt, nghe câu mở đầu)
   → 📝 đọc lệnh trong ô ghi chú (luật bắt các câu hay gặp + AI đọc phần còn lại) → ✍ rút ý thật rồi viết kịch bản (lọc bỏ câu bịa số liệu; hỏng thì dùng khung kịch bản viết sẵn)
   → 🎨 chọn phong cách theo luật. Bước nào AI làm hỏng thì dùng phương án dự phòng, không dừng cả lượt edit (trừ khi hết RAM / chưa có bộ AI).
   Chưa làm được so với AI Claude edit: che / làm mờ thông tin (báo khách dùng AI Claude edit), tự xếp lại thứ tự clip theo kịch bản (giữ thứ tự khách chọn). */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import * as AiMay from './ai-may.mjs';
import * as AiEdit from './ai-edit.mjs';
import * as SoTay from './so-tay.mjs';

const require = createRequire(import.meta.url);
const NoiDung = require('./noi-dung.js');
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STYLE = (() => { try { return JSON.parse(fs.readFileSync(path.join(APP, 'phong-cach.json'), 'utf8')); } catch { return { nganh_hang: [], kieu_video: [], tong_cam_xuc: [] }; } })();
export const TEN_AI = 'AI ATD';

const S = props => ({ type: 'object', additionalProperties: false, required: Object.keys(props), properties: props });
const STR = { type: 'string' }, ds = (n1, n2, items = STR) => ({ type: 'array', items, minItems: n1, maxItems: n2 });
// chuỗi có trần độ dài (máy ép ngay lúc sinh chữ): đo 18/11, AI nhỏ đôi khi viết 1 ô lan man tới hết trần chữ → câu trả lời bị cắt, hỏng cả lượt
const CH = n => ({ type: 'string', maxLength: n });
const enumHoac = (arr, mac) => (arr && arr.length ? { type: 'string', enum: arr } : { type: 'string', enum: [mac] });
// ví dụ điền ô kịch bản cho AI nhỏ, mỗi ví dụ 1 ngành: lấy ví dụ KHÁC ngành sản phẩm đang làm để AI chỉ học giọng, không chép chủ đề
const VI_DU = [
  { nganh: 'cong-nghe', ten: 'pin dự phòng', o: 'hook: Điện thoại sập nguồn giữa đường?\nmo_dau: Đang gọi xe thì điện thoại tắt ngúm, đứng giữa đường không biết làm sao.\ngioi_thieu: Nhìn cục pin này nè, nhỏ gọn bằng bàn tay.\n' +
    'loi_ich: Cắm vào là sạc nhanh, nửa tiếng đã gần đầy. | Bỏ túi quần vẫn gọn, đi đâu cũng mang theo. | Sạc được hai máy cùng lúc.\ngo_bang_khoan: Có đèn báo dung lượng, biết lúc nào cần sạc lại.' },
  { nganh: 'thoi-trang', ten: 'áo sơ mi linen', o: 'hook: Áo sơ mi mặc tới trưa là nhăn nhúm?\nmo_dau: Sáng ủi phẳng phiu, tới trưa áo đã nhăn như vừa ngủ dậy.\ngioi_thieu: Nhìn chất vải linen này nè, mặt vải mịn mà thoáng.\n' +
    'loi_ich: Ngồi cả ngày đứng dậy áo vẫn phẳng. | Trời nóng mặc vẫn mát, không bết lưng. | Giặt máy xong phơi là mặc được luôn.\ngo_bang_khoan: Form suông nhẹ, người hơi mập mặc vẫn gọn.' },
  { nganh: 'my-pham', ten: 'kem chống nắng', o: 'hook: Bôi kem chống nắng mà mặt bóng dầu?\nmo_dau: Trưa nào ra đường về cũng thấy mặt bóng loáng, bết khó chịu.\ngioi_thieu: Nhìn chất kem này nè, mỏng nhẹ như sữa.\n' +
    'loi_ich: Thoa lên là thấm liền, không để lại vệt trắng. | Đi nắng cả buổi mặt vẫn khô ráo. | Lớp trang điểm bên trên vẫn mịn.\ngo_bang_khoan: Da nhạy cảm dùng vẫn êm, không cay mắt.' },
  { nganh: 'xe', ten: 'mũ bảo hiểm', o: 'hook: Đội mũ bảo hiểm cả ngày mà nóng đầu?\nmo_dau: Chạy xe giữa trưa, tháo mũ ra là tóc ướt đẫm mồ hôi.\ngioi_thieu: Nhìn chiếc mũ này nè, có khe thoáng khí phía trên.\n' +
    'loi_ich: Gió lùa vào đều, đội lâu vẫn mát. | Lớp lót tháo ra giặt được, luôn thơm sạch. | Kính chắn che bụi, chạy đường dài đỡ cay mắt.\ngo_bang_khoan: Mũ nhẹ, đội cả ngày không mỏi cổ.' }
];
const HE = 'Bạn là người bán hàng TikTok giỏi ở Việt Nam kiêm editor video ngắn. Viết tiếng Việt tự nhiên, gần gũi, có cảm xúc, câu ngắn.';
const LUAT = 'LUẬT BẮT BUỘC: chỉ nói điều thấy trong hình, nghe trong lời nói, hoặc shop ghi; lợi ích hiển nhiên của loại sản phẩm thì được nói chung chung. ' +
  'TUYỆT ĐỐI KHÔNG bịa con số (phút, ngày, tuần, năm, %, số người, số đơn, số sao), quà tặng, giảm giá, khuyến mãi, freeship, bảo hành, cam kết, lời khen của khách, công dụng chữa bệnh, "số 1". ' +
  'Có giá shop ghi thì nói đúng giá đó. Không lặp ý, không sáo rỗng, không tả lại cảnh quay kiểu "2 người ngồi ghế".';
const say0 = (say, pct, s) => { say(`@hf-progress ${JSON.stringify({ code: 'claude', pct })}`); if (s) say(s); };

/* q, deps: như AiEdit.chay ({ffmpeg, python, cheScript, mediaDir, buildDir, log, giong, nghe}); deps.doiThu = false: không tự tìm video đối thủ trên YouTube.
   Soi đối thủ (vao.json của /api/job/edit-2027, đọc ở lapKeHoach): doi_thu_nen ['youtube'…] nền tảng tự tìm (chỉ YouTube tìm được, nền tảng khác báo lý do),
   doi_thu_link link video / kênh YouTube khách dán (mảng hoặc chuỗi nhiều dòng), doi_thu_tep "thư mục/tên" do /api/hoc-link/gui trả (xem xong xoá),
   doi_thu_file tên file trong thư viện media. Link / file khách đưa vẫn xem khi doi_thu = false. */
export async function chay(q, deps) {
  let may = null;
  const say = deps.log || console.log;
  // 🧠 Trợ Lý AI Edit: học lệnh lượt này + lấy những điều đã nhớ về shop (tro-ly.mjs); hồ sơ thiếu / hỏng thì edit như thường
  const tl = await napTroLy(q, say);
  const hoi = async args => {
    if (!may) may = await AiMay.bat({ say });
    return lapKeHoach(may, args, Object.assign({}, deps, { log: say, troLy: tl.ap }));
  };
  try { return await AiEdit.chay(tl.q, Object.assign({}, deps, { hoi, tenAi: TEN_AI })); }
  finally { if (may) may.tat(); }
}
/* 🧠 hồ sơ shop cho lượt edit này. Khoá shop = shop của sổ tay (phong_cach), không có thì tên shop, không có nữa thì 'chung'.
   Lệnh shop hay ghi / đã dạy mà lượt này khách không nhắc tới mục đó thì chèn vào ô ghi chú, làm như khách tự ghi (ghi chú lượt này luôn thắng). */
async function napTroLy(q, say) {
  const o = q.opts || {}, info = q.info || {}, shop = q.phong_cach || info.shop || '';
  try {
    const TL = await import('./tro-ly.mjs');
    const ghiChu = String(o.yeu_cau || o.ghi_chu || '').trim(), lenhNay = TL.tachLenh(docGhiChu(ghiChu)), nganhId = info.nganhGoc || info.nganhId || '';
    TL.hocChay(shop, { lenh: lenhNay, nganh: nganhId ? { id: nganhId, ten: (STYLE.nganh_hang.find(x => x.id === nganhId) || {}).ten } : null })
      .forEach(s => say(`🧠 Trợ lý vừa nhớ: shop hay "${s}", từ lần sau tự làm (tắt được trong "Trợ lý đã nhớ")`));
    const ap = TL.apDung(shop, { nganh: nganhId }), muc = new Set(lenhNay.map(l => l.khoa.split('=')[0]));
    // mỗi mục lấy 1 lệnh (đã xếp: khách dạy trước, nhiều lần trước); mục khách ghi lượt này thì bỏ
    const lay = ap.lenh.filter(l => { const k = l.khoa.split('=')[0]; if (muc.has(k)) return false; muc.add(k); return true; });
    const ke = [ap.xungHo ? `xưng "${ap.xungHo.xung || '…'}", gọi khách "${ap.xungHo.goi || '…'}"` : '', ap.cauChot ? `câu chốt "${ap.cauChot.slice(0, 40)}"` : '',
      ap.baiMau.length ? `${ap.baiMau.length} bài mẫu đã duyệt` : '', ap.loiDan.length ? `${ap.loiDan.length} lời dặn` : '', lay.length ? 'lệnh hay ghi: ' + lay.map(l => l.cau).join(', ') : ''].filter(Boolean);
    if (ke.length) say('🧠 Trợ lý nhớ shop: ' + ke.join(' · '));
    return { ap, q: lay.length ? Object.assign({}, q, { opts: Object.assign({}, o, { yeu_cau: [ghiChu, ...lay.map(l => l.cau)].filter(Boolean).join(', ') }) }) : q };
  } catch (e) { say('⚠ Chưa đọc được hồ sơ shop của Trợ lý (' + e.message + '), edit như thường'); return { ap: null, q }; }
}

// ---- 🎞 tấm ghép: mỗi HÀNG là 1 clip gồm 3 khung theo thời gian (ô 256 px), 3 clip / tấm, tối đa 4 tấm (12 clip đầu) ----
// (đo 18/11: 1 khung / clip thì AI nhỏ đoán bừa; 3 khung / clip xếp hàng thì nhận đúng sản phẩm)
function tamGhep(imgs, ffmpeg, dir) {
  const theoClip = new Map();
  (imgs || []).forEach(x => { const a = theoClip.get(x.clip) || []; a.push(x); theoClip.set(x.clip, a); });
  const clips = [...theoClip.entries()].sort((a, b) => a[0] - b[0]).slice(0, 12).map(([clip, a]) => ({ clip, khung: [0, 1, 2].map(k => a[Math.min(a.length - 1, Math.floor(k * a.length / 3))].file) }));
  const tam = [];
  for (let i = 0; i < clips.length; i += 3) {
    const nhom = clips.slice(i, i + 3), d = path.join(dir, 'ghep' + tam.length); fs.mkdirSync(d, { recursive: true });
    let k = 0;
    nhom.forEach(x => x.khung.forEach(f => spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', f, '-vf', 'scale=256:256:force_original_aspect_ratio=decrease,pad=256:256:(ow-iw)/2:(oh-ih)/2:color=black',
      path.join(d, `k${String(++k).padStart(2, '0')}.jpg`)], { windowsHide: true })));
    const ra = path.join(dir, `ghep${tam.length}.jpg`);
    spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(d, 'k%02d.jpg'), '-vf', `tile=3x${nhom.length}`, '-frames:v', '1', '-q:v', '3', ra], { windowsHide: true });
    if (fs.existsSync(ra)) tam.push({ file: ra, clip: nhom.map(x => x.clip) });
  }
  return tam;
}

// ---- 🔎 soi video đối thủ: doi-thu.mjs (YouTube tự tìm + link / file khách đưa; nạp khi cần, file đó hỏng thì lượt edit vẫn chạy, chỉ bỏ bước này) ----
// o: {tim, nen, link, tep, file, python, ffmpeg, nghe, dir, mediaDir, nhapDir, ramTrong, say} → {tu_khoa, nen_tim, co_view, top, mau, bo_qua} | null
export async function soiDoiThu(tuKhoa, o) { return (await import('./doi-thu.mjs')).soi(Object.assign({ tuKhoa }, o)); }

// ---- ✍ lọc câu bịa: bỏ câu có con số / lời hứa không có trong nguồn (hình, lời nói, thông tin shop, ghi chú) ----
// ("chữa" đứng riêng không cấm: "sửa chữa" là ngành DIY; "một lần" không cấm: câu tự nhiên kiểu "thử một lần là mê")
// ⚖ Luật Quảng cáo (phiên Luật 01/12/2026): so sánh tuyệt đối (tốt nhất, rẻ nhất, duy nhất, nhất thị trường) và chữa / trị / ngừa bệnh cũng chỉ giữ khi nguồn của khách có
const CAM = /quà|tặng kèm|giảm giá|giảm\s+\d|khuyến mãi|\bsale\b|freeship|miễn phí|bảo hành|cam kết|hoàn tiền|số 1|top 1|hàng đầu|tốt nhất|rẻ nhất|duy nhất|nhất thị trường|5 sao|năm sao|triệu người|nghìn người|ngàn người|hàng nghìn|hàng ngàn|hàng trăm|chữa (bệnh|khỏi|trị)|điều trị|khỏi bệnh|trị dứt|trị bệnh|ngừa bệnh|phòng bệnh|không bao giờ hỏng|mãi không|dùng mãi|vĩnh viễn|100%|tuyệt đối/iu;
const SO_LUONG = /(\d+[.,]?\d*|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|vài|mấy)\s*(phút|giờ|tiếng|ngày|tuần|tháng|năm|người|khách|đơn|%|phần trăm|sao)(?![\p{L}])/iu;
// tên người ("anh Minh", "em Trinh" khen sản phẩm) chỉ được nói khi có trong nguồn. Xét trên chữ gốc vì tên viết hoa
// (bản đầu xét chữ thường với cờ i nên "chị em", "anh em" cũng bị coi là tên người); câu viết hoa mọi chữ (tiêu đề) thì không xét
const TEN = /(?:^|[^\p{L}])(?:[Aa]nh|[Cc]hị|[Cc]ô|[Cc]hú|[Bb]ác|[Ee]m|[Bb]é)\s+(\p{Lu}\p{Ll}+)/u;
const KHONG_TEN = new Set(['em', 'anh', 'chị', 'cô', 'chú', 'bác', 'bé', 'bạn', 'mình', 'nhà', 'ơi', 'ấy', 'ta', 'tôi', 'gái', 'trai', 'yêu']);
const hoaHet = s => { const w = s.split(/\s+/).filter(x => /^\p{L}/u.test(x)); return w.length > 2 && w.filter(x => /^\p{Lu}/u.test(x)).length / w.length > 0.6; };
// chữ nước ngoài (Hán / Nhật / Hàn / Nga / Thái…): Qwen đôi khi lẫn sang tiếng khác giữa câu (đo 18/11: "vòi sen cao cấp với设计…", "…với диз"), câu đó bỏ hẳn
const CJK = /[\u0370-\u03ff\u0400-\u04ff\u0590-\u06ff\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uff00-\uffef]/u, CJK_G = new RegExp(CJK.source, 'gu');
// câu tiếng Việt mất hết dấu (đo 18/11: nhãn "Thong thoang", "Gia tri cao" in lên video trông như lỗi) cũng bỏ
const khongDau = s => { const w = s.match(/\p{L}+/gu) || []; return w.length >= 2 && w.every(x => /^[a-z]+$/i.test(x)); };
export function locCau(cau, nguon) {
  const goc = String(nguon || '').toLowerCase();
  const soTrongNguon = new Set((goc.match(/\d+/g) || []));
  return (cau || []).map(s => String(s || '').trim()).filter(Boolean).filter(s => {
    if (CJK.test(s) || khongDau(s)) return false;
    const t = s.toLowerCase();
    const cam = t.match(CAM); if (cam && !goc.includes(cam[0])) return false;
    const sl = t.match(SO_LUONG); if (sl && !goc.includes(sl[0])) return false;
    const ten = hoaHet(s) ? null : s.match(TEN); if (ten && !KHONG_TEN.has(ten[1].toLowerCase()) && !goc.includes(ten[1].toLowerCase())) return false;
    return (t.match(/\d+/g) || []).every(n => soTrongNguon.has(n));
  });
}
// ô chạm trần độ dài = AI viết lan man bị máy cắt ngang giữa câu: bỏ ô đó; ô dài (caption, nội dung bài đăng) thì giữ tới hết câu trọn vẹn cuối cùng
function gonO(s, n, giuCau) {
  s = String(s || '').trim();
  if (s.length < n - 1) return s;
  if (!giuCau) return '';
  const k = Math.max(...['. ', '! ', '? ', '… '].map(d => s.lastIndexOf(d)));
  return k > n / 3 ? s.slice(0, k + 1) : '';
}
function soatO(o, tran) {
  for (const [k, n, giuCau] of tran) o[k] = Array.isArray(o[k]) ? o[k].map(s => gonO(s, n, giuCau)).filter(Boolean) : gonO(o[k], n, giuCau);
  return o;
}
// câu lặp ý (đo 18/11, video 1 phút: AI nhỏ nói đi nói lại "chống gỉ", "dễ lắp", "ẩm mốc"): bỏ câu có ≥ 60% từ đã nói ở 1 câu trước
// (không tính từ đệm và chữ trong tên sản phẩm, kẻo "Vòi sen tắm gọn gàng" / "Vòi sen tắm bền đẹp" bị coi là trùng; 60% thì còn sót
// "Không còn bám bẩn, dễ vệ sinh sau mỗi lần dùng" / "Thiết kế tinh tế, dễ dàng vệ sinh sau mỗi lần dùng" nên hạ còn 50%)
const TU_DEM = new Set('không có là và thì mà cho với của được rất lại cũng này nha nhé luôn hơn các những một đã sẽ để khi lo cần bị vẫn thật quá ngay bạn mình em chị anh nữa'.split(' '));
const tuY = (s, bo) => new Set((String(s || '').toLowerCase().match(/[\p{L}\d]+/gu) || []).filter(w => !TU_DEM.has(w) && !(bo && bo.has(w))));
export function boLap(cau, sanPham) {
  const bo = tuY(sanPham), ra = [];
  for (const s of cau) {
    const a = tuY(s, bo);
    if (a.size && ra.some(r => { const b = tuY(r, bo); let chung = 0; a.forEach(w => { if (b.has(w)) chung++; }); return chung / a.size >= 0.5; })) continue;
    ra.push(s);
  }
  return ra;
}
// câu có nói giá thật ("giá chỉ…", "1.290.000đ", "199k"); "bấm giỏ hàng để xem giá" không tính
const NOI_GIA = /\d{1,3}(?:[.,]\d{3})+|\d+\s*(?:k|nghìn|ngàn|triệu|tr|đ|đồng|vnđ)(?![\p{L}])|nghìn|ngàn|triệu|giá\s+(?:chỉ|bán|gốc|có|là|ưu đãi|nay|rẻ|\d)/iu;
// tông hợp ngành (đo 18/11: AI nhỏ chọn "vui nhộn" cho nhà đất → font Coiny, hiệu ứng lắc lư); ngành không ghi ở đây thì tông nào cũng được
const TONG_NGANH = { 'bat-dong-san': ['sang-trong', 'chuyen-nghiep', 'nhe-nhang'], 'trang-suc': ['sang-trong', 'nhe-nhang', 'cam-xuc'], spa: ['nhe-nhang', 'sang-trong', 'cam-xuc'],
  'noi-that': ['sang-trong', 'nhe-nhang', 'chuyen-nghiep'], 'suc-khoe': ['chuyen-nghiep', 'nhe-nhang', 'cam-xuc'], 'giao-duc': ['chuyen-nghiep', 'cam-xuc', 'nang-dong'],
  xe: ['nang-dong', 'chuyen-nghiep', 'sang-trong'], 'cong-nghe': ['chuyen-nghiep', 'nang-dong', 'vui-nhon'] };
const boDau = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const theTag = s => { const t = boDau(s).toLowerCase().replace(/[^a-z0-9]/g, ''); return t.length > 1 ? '#' + t : ''; };
const cap1 = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

// ---- 📝 lệnh dựng trong ô ghi chú: luật bắt các câu hay gặp (chắc chắn, không phụ thuộc AI nhỏ); AI chỉ đọc thêm phần luật không bắt được ----
// (đo 18/11: ghi chú "video ngang đăng youtube, không chèn chữ, dài 1 phút" thì AI nhỏ viết lan man tới hết trần chữ, mất hết lệnh của khách)
const R = s => new RegExp(s, 'iu'), B = '(?<![\\p{L}\\d])', E = '(?![\\p{L}\\d])';
const BO = `${B}(?:không|đừng|khỏi|bỏ|tắt|ko|k)\\s+(?:(?:cần|có|dùng|được|chèn|thêm|để|hiện|ghép|lồng|in|ghi|muốn|hết|luôn|cho)\\s+){0,3}`;
const SO = '(\\d+(?:[.,]\\d+)?|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|nửa)';
const soCua = s => /^\d/.test(s) ? parseFloat(s.replace(',', '.')) : { một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10, nửa: 0.5 }[s] || 0;
// "dài 1 phút", "video 45s", "tầm 1 phút rưỡi", "1 phút 30 giây"; không bắt "video 3 giây đầu" (chỉ 1 đoạn, không phải độ dài cả video)
const DO_DAI = R(`${B}(?:dài|độ dài|thời lượng|tổng|tầm|khoảng|chừng|tối đa|video)\\s*(?:là|khoảng|tầm|chừng|tối đa|:)?\\s*${SO}\\s*(phút|p|giây|s)${E}(?:\\s*(rưỡi)|\\s*${SO}\\s*(?:giây|s)${E})?(?!\\s*(?:đầu|cuối|thứ|tiếp))`);
// khung nói rõ ("video ngang", "16:9") thắng khung suy từ nơi đăng ("đăng youtube" = ngang, "tiktok / reels / shorts" = dọc)
const KHUNG_RO = [[R(`${B}(?:video|khung|quay|màn hình|xoay|bản|định dạng|kiểu|làm|hình)\\s+(?:hình\\s+)?ngang${E}|16\\s*[:/x]\\s*9`), '16:9'],
  [R(`${B}(?:video|khung|quay|màn hình|xoay|bản|định dạng|kiểu|làm|hình)\\s+(?:hình\\s+)?dọc${E}|9\\s*[:/x]\\s*16`), '9:16'],
  [R(`${B}(?:video|khung|hình|bản|định dạng|kiểu|làm)\\s+(?:hình\\s+)?vuông${E}|${B}1\\s*[:/x]\\s*1${E}`), '1:1'], [R(`${B}4\\s*[:/x]\\s*5${E}`), '4:5']];
const KHUNG_NEN = [[R(`tik\\s*tok|${B}reels?${E}|${B}shorts?${E}`), '9:16'], [R(`you\\s*tube|${B}ti\\s*vi${E}|máy tính`), '16:9']];
export function docGhiChu(text) {
  const t = String(text || '').toLowerCase().replace(/\s+/g, ' ').trim(), L = {}, x = {}, bc = [];
  const da = (yeu_cau, ghi_chu) => bc.push({ yeu_cau, trang_thai: 'da_lam', ghi_chu });
  if (!t) return { lenh: L, x, bao_cao: bc };
  const k = (KHUNG_RO.find(([re]) => re.test(t)) || KHUNG_NEN.find(([re]) => re.test(t)) || [])[1];
  if (k) { L.khung = k; da({ '16:9': 'Video ngang', '9:16': 'Video dọc', '1:1': 'Video vuông', '4:5': 'Video 4:5' }[k], `Dựng khung ${k}`); }
  const m = DO_DAI.exec(t);
  if (m) {
    const giay = Math.round(/^p|phút/.test(m[2]) ? soCua(m[1]) * 60 + (m[3] ? 30 : 0) + (m[4] ? soCua(m[4]) : 0) : soCua(m[1]));
    if (giay >= 5 && giay <= 3600) { L.do_dai = giay; da('Độ dài video', `Dựng dài khoảng ${giay >= 60 ? `${Math.floor(giay / 60)} phút${giay % 60 ? ' ' + (giay % 60) + ' giây' : ''}` : giay + ' giây'}`); }
  }
  if (R(`${BO}(?:chữ|text|tiêu đề)`).test(t)) {
    const giuPd = R('(?:giữ|vẫn|có)\\s+(?:lại\\s+|để\\s+|giữ\\s+)?phụ đề').test(t);
    L.chu = false; if (!giuPd) x.phu_de = false;
    da('Không chèn chữ', 'Bỏ hook, ý chính, giá, nút kêu gọi' + (giuPd ? ', vẫn giữ phụ đề' : ' và phụ đề'));
  } else if (R(`${BO}(?:phụ đề|sub|caption)`).test(t)) { x.phu_de = false; da('Không phụ đề', 'Bỏ phụ đề lời nói'); }
  if (R(`${BO}(?:zoom|phóng to|thu nhỏ|phóng)`).test(t)) { L.zoom = false; da('Không zoom', 'Bỏ hiệu ứng, chuyển cảnh phóng to / thu nhỏ'); }
  if (R(`${BO}(?:(?:tiếng|âm thanh)\\s+(?:hiệu ứng|động|bùm|pop)|hiệu ứng\\s+(?:âm thanh|tiếng)|sfx)`).test(t)) { L.tieng_hieu_ung = false; da('Không tiếng hiệu ứng', 'Bỏ tiếng chuyển cảnh, tiếng "pop" khi chữ hiện'); }
  if (R(`${BO}hiệu ứng(?!\\s+(?:âm thanh|tiếng))`).test(t)) { L.hieu_ung = false; da('Không hiệu ứng', 'Bỏ hiệu ứng cảnh'); }
  if (R(`${BO}nhạc`).test(t)) { L.nhac = false; da('Không nhạc nền', 'Bỏ nhạc nền'); }
  else if (R(`nhạc\\s+(?:nền\\s+)?(?:nhỏ|nhẹ|bé|êm)${E}`).test(t)) { x.am_luong_nhac = 0.06; da('Nhạc nhỏ', 'Nhạc nền nhỏ'); }
  else if (R(`nhạc\\s+(?:nền\\s+)?(?:to|lớn|mạnh)${E}`).test(t)) { x.am_luong_nhac = 0.4; da('Nhạc to', 'Nhạc nền to'); }
  if (R(`${B}(?:video|clip|tốc độ|chạy|phát)\\s+(?:nhanh|chậm)|tua\\s+(?:nhanh|chậm)|tăng tốc|giảm tốc|slow\\s*motion|quay chậm|[x×]\\s*1[.,]5|1[.,]5\\s*[x×]`).test(t)) {
    const nhanh = /nhanh|tăng tốc|1[.,]5/.test(t); x.toc_do = nhanh ? 1.3 : 0.75; da(nhanh ? 'Video nhanh' : 'Video chậm', nhanh ? 'Tăng tốc cả video' : 'Làm chậm cả video');
  }
  if (R(`giữ\\s+(?:nguyên\\s+|lại\\s+)?(?:tiếng|giọng|âm thanh|lời)\\s+(?:gốc|thật|trong clip|của clip)|${BO}(?:giọng\\s+(?:ai|đọc|máy)|lồng tiếng|thuyết minh)`).test(t)) { L.loi_thoai = 'goc'; da('Giữ tiếng gốc', 'Không dùng giọng đọc AI'); }
  else if (R(`chỉ\\s+(?:(?:có|để|dùng|cần|ghép)\\s+)?nhạc|${BO}(?:lời thoại|lời nói|lời đọc|thoại)`).test(t)) { L.loi_thoai = 'khong'; da('Không lời thoại', 'Chỉ chữ + nhạc'); }
  else if (R(`lồng tiếng|giọng\\s+(?:ai|đọc|máy)|thuyết minh|${B}(?:ai|máy)\\s+đọc`).test(t)) { L.loi_thoai = 'co'; da('Giọng AI đọc', 'Dùng giọng đọc AI'); }
  // "giọng nam bộ" / "giọng miền nam" là giọng vùng miền, không phải giọng nam
  const gioi = R(`giọng\\s+(?:đọc\\s+)?(?:ai\\s+)?(?:là\\s+)?(?:nam|con trai|đàn ông)(?!\\s*bộ)${E}`).test(t) ? 'nam' : R(`giọng\\s+(?:đọc\\s+)?(?:ai\\s+)?(?:là\\s+)?(?:nữ|con gái|phụ nữ)${E}`).test(t) ? 'nu' : '';
  if (gioi) { L.gioi_giong = gioi; da(gioi === 'nam' ? 'Giọng nam' : 'Giọng nữ', `Giọng đọc AI ${gioi === 'nam' ? 'nam' : 'nữ'}`); }
  if (R(`(?:theo|xếp)\\s+(?:thứ tự\\s+)?(?:của\\s+)?tên`).test(t)) {
    L.thu_tu = R(`(?:lớn|cao|z)\\s*(?:đến|tới|->|→|-|xuống)\\s*(?:nhỏ|thấp|a)${E}|giảm dần|ngược`).test(t) ? 'ten_giam' : 'ten_tang';
    da('Xếp theo tên file', L.thu_tu === 'ten_giam' ? 'Xếp clip theo tên file từ lớn đến nhỏ' : 'Xếp clip theo tên file từ nhỏ đến lớn');
  } else if (R(`(?:giữ|đúng|theo)\\s+(?:nguyên\\s+|đúng\\s+)?thứ tự|không\\s+(?:đổi|xáo|đảo)\\s+thứ tự`).test(t)) { L.thu_tu = 'goc'; da('Giữ thứ tự clip', 'Ghép đúng thứ tự khách đã chọn'); }
  if (R(`(?:nối|ghép)\\s+(?:(?:các|hết|tất cả|những|toàn bộ)\\s+)?(?:(?:video|clip)\\s+)?(?:lại|nguyên|với nhau)|không\\s+cắt|giữ\\s+nguyên\\s+(?:video|clip)`).test(t)) { L.ghep = 'noi_nguyen'; da('Nối trọn các clip', 'Nối trọn vẹn từng clip, không cắt nhỏ'); }
  if (R(`${B}(?:che|làm mờ|bôi đen|làm nhoè|làm nhòe)${E}`).test(t)) x.che = true;
  return { lenh: L, x, bao_cao: bc };
}
// gộp lệnh luật bắt được với lệnh AI đọc ra: luật thắng; mục AI đọc chỉ nhận khi ghi chú có nhắc chữ liên quan (AI nhỏ hay tự ra lệnh thay khách)
const LENH_MAC = { thu_tu: 'kich_ban', ghep: 'tu_dong', do_dai: 0, khung: '', zoom: true, chu: true, nhac: true, tieng_hieu_ung: true, loi_thoai: '', gioi_giong: '' };
const GAN = { thu_tu: /thứ tự|xếp|tên/, ghep: /nối|ghép|cắt|nguyên/, do_dai: /phút|giây|\ds|dài/, khung: /ngang|dọc|vuông|you ?tube|tik ?tok|reel|short|facebook|insta|khung|tỉ lệ|\d\s*[:/x]\s*\d/,
  zoom: /zoom|phóng|thu nhỏ/, chu: /chữ|text|tiêu đề/, nhac: /nhạc/, tieng_hieu_ung: /tiếng|âm thanh|sfx/, loi_thoai: /tiếng|giọng|lời|thoại|thuyết minh|lồng|nhạc/, gioi_giong: /nam|nữ|trai|gái/ };
export function gopLenh(luat, ai, text) {
  const t = String(text || '').toLowerCase(), a = (ai && ai.lenh) || {}, x = luat.x, bc = [...luat.bao_cao];
  const lenh = Object.assign({}, LENH_MAC);
  for (const k of Object.keys(LENH_MAC)) {
    if (k in luat.lenh || a[k] === undefined || a[k] === LENH_MAC[k] || !GAN[k].test(t)) continue;
    lenh[k] = a[k];
    const ta = k === 'loi_thoai' ? { goc: 'giữ tiếng gốc', co: 'giọng AI đọc', khong: 'không lời thoại' }[a[k]] : k === 'gioi_giong' ? 'giọng ' + ({ nam: 'nam', nu: 'nữ' }[a[k]] || a[k]) : AiEdit.taLenh(Object.assign({}, LENH_MAC, { [k]: a[k] }));
    if (ta) bc.push({ yeu_cau: cap1(ta), trang_thai: 'da_lam', ghi_chu: '' });
  }
  Object.assign(lenh, luat.lenh);
  const tu = s => String(s || '').toLowerCase().match(/[\p{L}\d]+/gu) || [];
  // chữ khách bảo thêm: chỉ nhận khi đúng chữ có trong ghi chú (≥ 60% số từ), kẻo AI tự bịa chữ
  const chuThem = ((ai && ai.chu_them) || []).filter(c => { const w = tu(c && c.noi_dung); return w.length && w.filter(y => t.includes(y)).length / w.length >= 0.6; }).slice(0, 4)
    .map(c => ({ noi_dung: String(c.noi_dung).trim().slice(0, 40), bat_dau: +c.bat_dau || 0, ket_thuc: +c.ket_thuc || 0, vi_tri: ['tren', 'giua', 'duoi'].includes(c.vi_tri) ? c.vi_tri : 'giua', mau: /^#[0-9a-f]{6}$/i.test(c.mau) ? c.mau : '#FFFFFF' }));
  chuThem.forEach(c => bc.push({ yeu_cau: `Thêm chữ "${c.noi_dung}"`, trang_thai: 'da_lam', ghi_chu: '' }));
  const che = !!x.che || !!(ai && ai.che && /che|mờ|bôi/.test(t));
  if (che) bc.push({ yeu_cau: 'Che / làm mờ thông tin', trang_thai: 'chua_lam_duoc', ghi_chu: 'Trợ Lý AI Edit chưa che được, dùng 🔥 AI Claude edit để che biển số, mã QR, căn cước…' });
  return {
    lenh, chu_them: chuThem, bao_cao: bc.slice(0, 12),
    phu_de: x.phu_de === false ? false : !(ai && ai.phu_de === false && /phụ đề|sub|chữ/.test(t)),
    am_luong_nhac: typeof x.am_luong_nhac === 'number' ? x.am_luong_nhac : ai && ai.am_luong_nhac >= 0 && ai.am_luong_nhac <= 1 && /nhạc/.test(t) ? ai.am_luong_nhac : -1,
    toc_do: x.toc_do || (ai && +ai.toc_do >= 0.5 && +ai.toc_do <= 2 && /nhanh|chậm|tốc|tua/.test(t) ? +ai.toc_do : 1)
  };
}

// ---- 🎨 phong cách theo luật (tông cảm xúc + ngành + mục tiêu), chỉ chọn trong danh sách Studio đang có ----
const PC = {
  'sang-trong': { loc: ['xam-sang', 'cine', 'vang-kim', 'kem'], cc: ['fade', 'hoa-tron', 'blur'], fx: ['hat-phim'], pack: 'dien-anh', anim: ['fade', 'quet-hien', 'mo-tung-chu'], doc: 'tram-am' },
  'nang-dong': { loc: ['vivid', 'bright', 'tuoi'], cc: ['whip', 'slide', 'flash-den'], fx: ['giat-khung'], pack: 'soi-dong', anim: ['pop', 'bung-no', 'dap-xuong'], doc: 'ban-hang' },
  'vui-nhon': { loc: ['vivid', 'pastel', 'bright'], cc: ['roi', 'slide-left', 'whip'], fx: ['lac-lu'], pack: 'vui-nhon', anim: ['bounce', 'nhay-tung-chu', 'pop'], doc: 'tre-trung' },
  'nhe-nhang': { loc: ['mem', 'kem', 'pastel', 'han'], cc: ['fade', 'hoa-tron'], fx: [], pack: 'nhe-nhang', anim: ['fade', 'slide-up', 'truot-xuong'], doc: 'binh-thuong' },
  'chuyen-nghiep': { loc: ['bright', 'cool', 'cine'], cc: ['slide', 'wipe', 'fade'], fx: [], pack: '', anim: ['slide-up', 'quet-hien', 'fade'], doc: 'tram-am' },
  'cam-xuc': { loc: ['film', 'hoang-hon', 'warm', 'cine'], cc: ['fade', 'blur', 'hoa-tron'], fx: ['hat-phim'], pack: 'dien-anh', anim: ['fade', 'mo-tung-chu', 'chay-sang'], doc: 'ke-chuyen' }
};
const LOC_NGANH = { 'do-an': ['ngon', 'nuong'], cafe: ['ca-phe', 'warm'], 'my-pham': ['hong', 'sua', 'mem'], spa: ['mem', 'hong'], 'thoi-trang': ['han', 'bright'], 'trang-suc': ['vang-kim', 'xam-sang'], 'du-lich': ['troi-xanh', 'bien'], 'me-be': ['pastel', 'kem'], 'thu-cung': ['bright', 'pastel'] };
const FONT_SANG = ['Playfair Display', 'Lora', 'Cormorant Garamond', 'Noto Serif', 'Be Vietnam Pro'];
function chonPhongCach(c, tong, nganh, o, hat) {
  const P = PC[tong] || PC['nang-dong'], co = (ds, list) => (ds || []).filter(x => (list || []).includes(x));
  const pick = (arr, k = 0) => arr.length ? arr[(hat + k) % arr.length] : undefined;
  const locs = [...co(LOC_NGANH[nganh] || [], c.filters), ...co(P.loc, c.filters)];
  const bung = o.muc_hieu_ung === 'bung_no', cc = co(P.cc, c.trans);
  const fontsHook = c.fontsManh && c.fontsManh.length ? c.fontsManh : (tong === 'sang-trong' || o.muc_tieu === 'thuong_hieu') ? [...co(FONT_SANG, c.fonts), ...(c.fonts || [])] : (c.fonts || []);
  const caps = c.capsManh && c.capsManh.length ? c.capsManh : (c.caps || []);
  const nganhObj = STYLE.nganh_hang.find(x => x.id === nganh) || {}, sat = h => { const n = parseInt(String(h).slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; };
  const nhan = ['nang-dong', 'vui-nhon'].includes(tong) ? '#FFE14D' : ([...(nganhObj.mau || [])].sort((a, b) => sat(b) - sat(a))[0] || '#FFE14D');
  return {
    font_tieu_de: pick(fontsHook) || (c.fonts || [''])[0], font_chu: (c.fonts || []).includes('Be Vietnam Pro') ? 'Be Vietnam Pro' : (c.fonts || [''])[0],
    mau_chu: '#FFFFFF', mau_nhan: sat(nhan) > 0.35 ? nhan : '#FFE14D',
    hieu_ung_chu: pick(co(P.anim, c.anims)) || (c.anims || ['pop'])[0], kieu_phu_de: pick(caps) || (c.caps || [''])[0],
    bo_loc: locs[0] || (c.filters || ['none'])[0], cuong_do_loc: bung ? 80 : 65,
    chuyen_canh: cc.length ? cc.slice(0, bung ? 3 : 2) : ['none'], bo_am_thanh: (c.packs || []).includes(P.pack) ? P.pack : (c.packs || [''])[0],
    hieu_ung: co(P.fx, c.fx).slice(0, bung ? 2 : 1), nhac: '', kieu_doc_goi_y: P.doc
  };
}

// ---- 🗣 giọng đọc AI (AI Claude edit để Claude chọn, ở đây máy chọn): giới theo ngành, kiểu giọng theo tông, ưu tiên giọng hay ----
// (đo 18/11: để AiEdit tự chọn thì ra "Adam bựa" (giọng vui) cho video bất động sản tông nhẹ nhàng)
const NGANH_NAM = ['cong-nghe', 'xe', 'noi-that', 'bat-dong-san'];   // khớp NGANH_GIONG_NAM của ai-edit.mjs
const GIONG_TONG = { 'vui-nhon': ['vui', 'tự nhiên'], 'nang-dong': ['tự nhiên', 'vui'], 'sang-trong': ['tin tức', 'tự nhiên'], 'chuyen-nghiep': ['tin tức', 'tự nhiên'], 'nhe-nhang': ['kể chuyện', 'tự nhiên'], 'cam-xuc': ['kể chuyện', 'tự nhiên'] };
// ✍ giọng văn theo tông khách chọn ở ⚙ tùy chỉnh (phong-cach.json chỉ tả nhạc / nhịp cắt / chữ của tông, chưa tả cách viết lời đọc)
const VAN_TONG = { 'sang-trong': 'câu chậm, chữ chọn lọc, tinh tế, ít dấu cảm thán', 'nang-dong': 'câu ngắn, nhịp nhanh, hào hứng', 'vui-nhon': 'dí dỏm, gần gũi, có chút hài hước',
  'nhe-nhang': 'nhẹ nhàng, ấm áp, chậm rãi', 'chuyen-nghiep': 'rõ ràng, chắc chắn, đáng tin, không cảm thán', 'cam-xuc': 'kể chuyện, chạm cảm xúc, câu có hình ảnh' };
function chonGiong(ds, nganh, tong, gioiLenh, hat) {
  const gioi = gioiLenh || (NGANH_NAM.includes(nganh) ? 'nam' : 'nữ'), kieu = GIONG_TONG[tong] || ['tự nhiên'], vui = ['vui-nhon', 'nang-dong'].includes(tong);
  const diem = v => { const pc = String(v.phong_cach || '').split(/,\s*/);
    return (v.gioi === gioi ? 100 : 0) + (v.hay ? 20 : 0) + Math.max(0, ...kieu.map((k, i) => pc.includes(k) ? 30 - 10 * i : 0)) - (pc.includes('vui') && !vui ? 60 : 0) - (pc.includes('đọc truyện') ? 40 : 0) - (v.engine === 'piper' ? 30 : 0); };
  const xep = [...(ds || [])].filter(v => v && v.id).sort((a, b) => diem(b) - diem(a)), top = xep.filter(v => diem(v) >= diem(xep[0]) - 5);
  return top.length ? top[hat % top.length] : null;
}

// ---- 📦 khoanh sản phẩm chính trên từng khung hình (chủ shop 24/11/2026: "chỉnh lại phần trợ lý ai edit không để chữ đè lên mặt và sản phẩm") ----
// Qwen3-VL trả hộp toạ độ 0-1000 (đo 24/11: ôm sát quần tây trên tay người bán / trên bàn; clip người nói không có sản phẩm thì trả co = false),
// ~1,2 giây / khung trên card đồ hoạ. Thứ tự hỏi (≤ 35 giây, ≤ 12 khung): khung đầu clip mở video (hook hiện ở đây) → khung giữa từng clip →
// khung đầu các clip khác → các khung còn lại. Khung đầu clip (giây ~0,5) chụp thêm ở đây vì khung 20 / 55 / 85% của ai-edit.mjs không có
// (đo 24/11: hook giây 0-2,8 lúc người bán còn cầm gói quần ngang ngực, khung 20% thì quần đã giơ kín khung, chữ không có chỗ né).
// Trả {tên file: [{t: giây trên file gốc, box: [x, y, w, h] 0..1 | null}]} cho plan.vung_san_pham (Studio né như né mặt: tranh-mat.js),
// hoặc null khi không khung nào thấy sản phẩm. Hộp vô lý (quá nhỏ, kín cả khung) ghi box null; lỗi lạ thì thôi khoanh, lượt edit vẫn chạy.
const HE_KHOANH = 'You are a precise visual grounding assistant for a video editor. Coordinates are relative to the image: 0-1000 on each axis, origin top-left.';
const HOP = { type: 'array', items: { type: 'integer', minimum: 0, maximum: 1000 }, minItems: 4, maxItems: 4 };
// m = {ffmpeg, mediaDir, files (q.files theo thứ tự trên video), dir (thư mục tạm của lượt edit)}: để chụp khung đầu clip
async function khoanhSanPham(may, imgs, ten, say, m = {}) {
  // khung của ai-edit.mjs frames(): {clip, file, name, t} (t = giây trên file gốc)
  const ds = (imgs || []).filter(x => x && x.file && x.name && isFinite(x.t) && fs.existsSync(x.file));
  if (!ds.length) return null;
  const dau = [];
  if (m.ffmpeg && m.mediaDir && m.dir) (m.files || []).forEach((f, i) => {
    const src = path.join(m.mediaDir, path.basename(String(f.name || ''))), a = +f.in || 0, b = +f.out || +f.duration || 0;
    // clip ngắn (< 4 giây): khung 20% đã sát đầu clip; ảnh: 1 khung là đủ
    if (f.kind !== 'video' || b - a < 4 || !ds.some(x => x.name === f.name) || !fs.existsSync(src)) return;
    // clip mở video dài từ 8 giây: thêm khung giây ~3,5 (tên sản phẩm, ý chính đầu tiên hiện lúc này; đo 24/11: giây 4 người bán đã giơ quần kín khung)
    [a + Math.min(0.5, (b - a) * 0.05), ...(i === 0 && b - a >= 8 ? [a + 3.5] : [])].forEach((t0, k) => {
      const t = +t0.toFixed(2), o = path.join(m.dir, `san-pham-dau-${i + 1}-${k + 1}.jpg`);
      spawnSync(m.ffmpeg, ['-y', '-loglevel', 'error', '-ss', String(t), '-i', src, '-frames:v', '1', '-vf', 'scale=360:-2', o], { windowsHide: true });
      if (fs.existsSync(o)) dau.push({ file: o, name: f.name, t });
    });
  });
  const theoTen = new Map(); ds.forEach(x => { const a = theoTen.get(x.name) || []; a.push(x); theoTen.set(x.name, a); });
  const giua = [...theoTen.values()].map(a => a[Math.floor(a.length / 2)]);
  const thuTu = [...dau.slice(0, 1), ...giua, ...dau.slice(1), ...ds.filter(x => !giua.includes(x))].slice(0, 12);
  const nguoi = `Locate the MAIN PRODUCT being sold in this image${ten ? ` (the shop calls it "${String(ten).slice(0, 60)}")` : ''}. ` +
    'Box only the product itself (not the person, not the face, not hands, not the background). If no product is clearly visible, set co to false. Output bbox_2d as [x1, y1, x2, y2].';
  const t0 = Date.now(), ra = {};
  let n = 0;
  for (const x of thuTu) {
    if (n && Date.now() - t0 > 35000) break;
    let r;
    try { r = (await AiMay.hoi(may, { he: HE_KHOANH, nguoi, anh: [x.file], nhiet: 0.1, toiDa: 80, giayToiDa: 90, schema: S({ co: { type: 'boolean' }, bbox_2d: HOP }) })).o; }
    catch (e) { if (e.loai) throw e; say(`⚠ Khoanh sản phẩm chưa được (${e.message}), chữ chỉ né mặt`); break; }
    n++;
    const b = r && r.co && Array.isArray(r.bbox_2d) && r.bbox_2d.length === 4 ? r.bbox_2d.map(Number) : null, w = b ? b[2] - b[0] : 0, h = b ? b[3] - b[1] : 0;
    // hộp hợp lý: mỗi chiều ≥ 3% khung, không kín gần hết khung (AI khoanh cả ảnh = không chỉ ra được chỗ sản phẩm)
    const box = b && w >= 30 && h >= 30 && w * h <= 880000 ? [b[0], b[1], w, h].map(v => +(v / 1000).toFixed(4)) : null;
    (ra[x.name] = ra[x.name] || []).push({ t: x.t, box });
  }
  const co = Object.values(ra).reduce((s, a) => s + a.filter(m => m.box).length, 0);
  if (!co) { if (n) say(`📦 Không thấy sản phẩm rõ trong ${n} khung hình, chữ chỉ né mặt`); return null; }
  Object.values(ra).forEach(a => a.sort((p, q) => p.t - q.t));
  say(`📦 Khoanh được sản phẩm ở ${co}/${n} khung hình (${Math.round((Date.now() - t0) / 1000)} giây): chữ sẽ né vùng sản phẩm`);
  return ra;
}

// ---- bộ não của EDIT 2027: trả kế hoạch đúng mẫu của AI Claude edit ----
async function lapKeHoach(may, { imgs = [], ctx = {}, dir }, deps) {
  const say = deps.log || console.log, q = ctx.q || {}, o = q.opts || {}, info = q.info || {}, c = ctx.c || {}, td = ctx.td;
  const tenClip = (q.files || []).map((f, i) => `${i + 1}. ${path.basename(String(f.name || ''))}`);
  const loiNoi = String(q.loi_noi || '').slice(0, 1800), lenhKhach = String(o.yeu_cau || o.ghi_chu || '').trim();
  const hat = Math.floor(Math.random() * 1000);
  // lượt AI hỏng (trả sai mẫu, quá giờ) thì dùng phương án dự phòng thay vì dừng cả lượt edit; hết RAM / chưa có bộ AI (e.loai) thì vẫn dừng hẳn
  const thu = async (viec, f, duPhong) => { try { return await f(); } catch (e) { if (e.loai) throw e; say(`⚠ ${viec} chưa được (${e.message}), dùng phương án dự phòng`); return duPhong; } };

  // 1) 🎞 xem hình
  say0(say, 25, `🎞 ${TEN_AI} xem khung hình ${new Set(imgs.map(x => x.clip)).size} clip…`);
  const tam = tamGhep(imgs, deps.ffmpeg, dir);
  let xem = { mo_ta: '', san_pham: info.sanPham || '', tu_khoa: '', boi_canh: '', chu_tren_hinh: '', nguoi_mua: '', nganh: '', clip: [] };
  const nganhKhach = c.nganh && c.nganh.includes(info.nganhGoc) ? info.nganhGoc : c.nganh && c.nganh.includes(info.nganhId) ? info.nganhId : '';
  if (tam.length) {
    const soClip = tam.reduce((s, t) => s + t.clip.length, 0), thuTu = tam.map((t, k) => `ảnh ${k + 1}: ${t.clip.map((n, i) => `hàng ${i + 1} là clip ${n}`).join(', ')}`).join('; ');
    const r = await thu('Xem hình', () => AiMay.hoi(may, { he: 'Bạn là trợ lý xem hình cho người dựng video bán hàng. Trả lời bằng tiếng Việt, ngắn gọn, chỉ nói điều thấy rõ trong hình.', anh: tam.map(t => t.file), nhiet: 0.2, toiDa: 1000,
      nguoi: `${tam.length > 1 ? tam.length + ' tấm ảnh' : 'Tấm ảnh'} ghép khung hình từ ${soClip} clip của 1 shop: mỗi HÀNG là 1 clip, 3 khung theo thời gian (${thuTu}). ` +
        `Cho biết: clip quay gì; sản phẩm / dịch vụ chính cụ thể là gì (vd "bộ vòi sen tắm", "căn nhà phố 2 mặt tiền", "gội đầu dưỡng sinh"; KHÔNG ghi tên ngành)${info.sanPham ? ` - shop ghi là "${info.sanPham}"` : ''}; ` +
        `tu_khoa: 2-5 chữ để tìm video cùng loại trên YouTube (vd "vòi sen tắm", "nhà phố mặt tiền"); bối cảnh; chữ đọc được trên hình; người mua chính là ai; ` +
        `ngành hàng gần nhất trong danh sách: ${STYLE.nganh_hang.filter(x => (c.nganh || []).includes(x.id)).map(x => x.id + ' (' + x.ten + ')').join(', ') || (c.nganh || []).join(', ')}; và mỗi clip 1 dòng ≤ 12 chữ.`,
      schema: S({ mo_ta: CH(220), san_pham: CH(60), tu_khoa: CH(50), boi_canh: CH(140), chu_tren_hinh: CH(140), nguoi_mua: CH(90), nganh: enumHoac(c.nganh, 'chung'), clip: ds(soClip, soClip, CH(80)) }) }), null);
    if (r) {
      // bỏ chữ Hán lẫn vào; ô chạm trần (viết lan man) thì cắt về hết chữ trọn cuối cùng
      const sach = (s, n) => { s = String(s || '').replace(CJK_G, '').replace(/\s+/g, ' ').trim(); return s.length >= n - 1 && s.lastIndexOf(' ') > 0 ? s.slice(0, s.lastIndexOf(' ')) : s; };
      Object.assign(xem, r.o, { clip: [] });
      for (const [k, n] of [['mo_ta', 220], ['san_pham', 60], ['tu_khoa', 50], ['boi_canh', 140], ['chu_tren_hinh', 140], ['nguoi_mua', 90]]) xem[k] = sach(xem[k], n);
      tam.flatMap(t => t.clip).forEach((n, i) => { xem.clip[n - 1] = sach((r.o.clip || [])[i], 80); });
      // AI nhỏ đôi khi chép tên ngành vào ô sản phẩm: coi như chưa biết sản phẩm
      const laNganh = s => STYLE.nganh_hang.some(x => x.ten === s || x.id === s);
      if (laNganh(xem.san_pham)) xem.san_pham = '';
      if (laNganh(xem.tu_khoa)) xem.tu_khoa = '';
      say(`🎞 Xem xong ${soClip} clip (${Math.round(r.giay)} giây): ${String(xem.san_pham || xem.tu_khoa || xem.mo_ta).slice(0, 70)}`);
    }
  }
  // 1b) 📦 khoanh sản phẩm chính trên từng khung hình: Studio đặt chữ né vùng này như né mặt (ctx.imgs = khung gốc có tên file + giây)
  say0(say, 30, `📦 ${TEN_AI} khoanh vùng sản phẩm trên khung hình…`);
  const vungSp = await thu('Khoanh sản phẩm', () => khoanhSanPham(may, ctx.imgs, info.sanPham || xem.san_pham || xem.tu_khoa, say,
    { ffmpeg: deps.ffmpeg, mediaDir: deps.mediaDir, files: q.files, dir }), null);
  // ngành bán bằng đặt lịch / tư vấn suy từ tên sản phẩm (đo 18/11: AI nhỏ lúc gọi "căn nhà phố 2 mặt tiền" là ngành nội thất vì clip quay nội thất → chốt "bấm giỏ hàng")
  const NGANH_CHU = [[/nhà phố|căn hộ|chung cư|biệt thự|đất nền|mặt tiền|lô góc|nhà đất|bán nhà|sổ hồng|shophouse/i, 'bat-dong-san'], [/spa|massage|gội đầu|liệu trình|nối mi|phun xăm/i, 'spa'],
    [/tour|khách sạn|homestay|resort/i, 'du-lich'], [/khoá học|khóa học|lớp học|luyện thi/i, 'giao-duc'], [/quán (?:cà phê|cafe|café)/i, 'cafe']];
  const nganhChu = (NGANH_CHU.find(([re, id]) => re.test([info.sanPham, xem.san_pham, xem.tu_khoa].join(' ')) && (c.nganh || []).includes(id)) || [])[1];
  // 🧠 ngành shop hay bán (Trợ lý nhớ ≥ 3 lần, chiếm ≥ 60%): dùng khi AI nhìn ra 1 ngành shop chưa từng bán
  const ap = deps.troLy || null, nganhNho = ap && ap.nganh && (c.nganh || []).includes(ap.nganh) && !(ap.nganhDa || []).includes(xem.nganh) ? ap.nganh : '';
  // 2 ngành (khách AI-1123 báo 27/11 "hook cứ về bếp": trước đây chưa rõ ngành thì rơi về gia dụng): nganhViet = ngành để VIẾT hook / lời
  // (chưa rõ → đoán theo sản phẩm, không ra thì mẫu 'chung'; AI xem hình chọn gia dụng mà tên sản phẩm rõ ngành khác thì theo sản phẩm);
  // nganh = id có trong nganh_hang cho phần dựng (màu, bộ lọc, giọng, tông), không rõ thì '' (dựng theo mặc định), không đoán bừa
  const nganh0 = nganhKhach || nganhChu || nganhNho || (xem.nganh !== 'chung' && xem.nganh) || '';
  const nganhViet = NoiDung.nganhViet(nganh0, [info.sanPham, xem.san_pham, xem.tu_khoa].filter(Boolean).join(' '));
  const nganh = (c.nganh || []).includes(nganhViet) && nganhViet !== nganh0 && !nganhKhach ? nganhViet : nganh0;
  const nganhTen = nganhViet === 'chung' ? 'chưa rõ, tự nhận từ hình + tên sản phẩm' : (STYLE.nganh_hang.find(x => x.id === nganhViet) || {}).ten || nganhViet;
  // chưa rõ sản phẩm thì gọi theo từ khoá AI thấy; tìm đối thủ cũng vậy, chưa có gì thì tìm theo tên ngành (đo 18/11: tìm "sản phẩm này" ra video không liên quan)
  const sanPham = info.sanPham || xem.san_pham || xem.tu_khoa || 'sản phẩm này', tuKhoa = info.sanPham || xem.san_pham || xem.tu_khoa || nganhTen;

  // 2) 🔎 soi đối thủ: tự tìm trên YouTube (ô Soi video đối thủ) + video TikTok / Facebook / Instagram… khách dán link hoặc lưu về máy
  //    (chủ shop 18/11: "thêm trên tiktok với facebook"). Nguồn nào lỗi / bị chặn thì doi-thu.mjs bỏ qua, ghi lý do vào bo_qua; lượt edit vẫn chạy
  let doiThu = null;
  const coDtKhach = [q.doi_thu_link, q.doi_thu_tep, q.doi_thu_file].some(v => Array.isArray(v) ? v.length : String(v || '').trim());
  if (deps.doiThu !== false || coDtKhach) {
    say0(say, 35, `🔎 ${TEN_AI} soi video đối thủ…`);
    try {
      doiThu = await soiDoiThu(tuKhoa, { tim: deps.doiThu !== false, nen: q.doi_thu_nen, link: q.doi_thu_link, tep: q.doi_thu_tep, file: q.doi_thu_file, python: deps.python, ffmpeg: deps.ffmpeg,
        nghe: deps.nghe, dir, mediaDir: deps.mediaDir, nhapDir: path.join(deps.buildDir || os.tmpdir(), 'hoc-link-nhap'), ramTrong: AiMay.ramTrong, say });
    } catch (e) { say('⚠ Chưa soi được video đối thủ: ' + e.message); }
    if (!doiThu || !doiThu.top.length) say(`🔎 Chưa xem được video đối thủ nào${coDtKhach ? '' : ' (máy không có mạng?)'}, bỏ qua bước này`);
  }

  // 3) 📝 ô ghi chú → lệnh: luật bắt các câu hay gặp; AI chỉ đọc thêm khi ghi chú có ý luật chưa bắt được (chữ thêm, cách nói lạ)
  let lenh = null;
  if (lenhKhach) {
    say0(say, 45, `📝 ${TEN_AI} đọc yêu cầu của khách…`);
    const luat = docGhiChu(lenhKhach);
    let ai = null;
    if (!luat.bao_cao.length || /["“”']|thêm|ghi|hiện|đoạn|giây thứ|màu|font|logo/i.test(lenhKhach)) {
      ai = await thu('Đọc yêu cầu', async () => (await AiMay.hoi(may, { he: 'Bạn đổi yêu cầu của khách (tiếng Việt) thành lệnh dựng video. Chỉ ghi lệnh khách THỰC SỰ nói tới; mục nào khách không nhắc thì để mặc định.', nhiet: 0.1, toiDa: 700,
        nguoi: `Yêu cầu của khách: """${lenhKhach.slice(0, 1500)}"""\nClip (theo thứ tự chọn): ${tenClip.join('; ')}.\n` +
          'Mặc định: thu_tu kich_ban, ghep tu_dong, do_dai 0, khung "", zoom true, chu true, nhac true, tieng_hieu_ung true, loi_thoai "", gioi_giong "", phu_de true, am_luong_nhac -1, toc_do 1, chu_them rỗng, che false.\n' +
          'Quy đổi: xếp theo tên file nhỏ→lớn = ten_tang, lớn→nhỏ = ten_giam; "nối / ghép các video lại", "không cắt", video dài nhiều phút = ghep noi_nguyen; độ dài tính GIÂY (9 phút = 540); video ngang / YouTube = 16:9, dọc / TikTok = 9:16; ' +
          'không zoom = zoom false; không chèn chữ = chu false và phu_de false; không nhạc = nhac false; nhạc nhỏ = am_luong_nhac 0.06, to = 0.4; nhanh = toc_do 1.3, chậm = 0.75; giữ tiếng gốc = loi_thoai goc, lồng tiếng / giọng AI = co, chỉ nhạc = khong; giọng nam / nữ = gioi_giong; che / làm mờ = che true; ' +
          'thêm chữ = chu_them (đúng chữ khách ghi, giây bắt đầu / tắt trên video, số âm = tính từ cuối).',
        schema: S({ lenh: AiEdit.LENH, phu_de: { type: 'boolean' }, am_luong_nhac: { type: 'number' }, toc_do: { type: 'number' }, che: { type: 'boolean' },
          chu_them: { type: 'array', maxItems: 4, items: S({ noi_dung: CH(40), bat_dau: { type: 'number' }, ket_thuc: { type: 'number' }, vi_tri: { type: 'string', enum: ['tren', 'giua', 'duoi'] }, mau: CH(7) }) } }) })).o, null);
    }
    lenh = gopLenh(luat, ai, lenhKhach);
  }

  // 4) ✍ rút ý thật → viết kịch bản
  say0(say, 55, `✍ ${TEN_AI} rút ý từ clip và viết kịch bản…`);
  const tongNguon = Math.round((q.files || []).filter(f => f.kind === 'video').reduce((s, f) => s + Math.max(0, (f.out || f.duration || 0) - (f.in || 0)), 0));
  const dd = +o.do_dai || (lenh && +lenh.lenh.do_dai) || (td && !td.co && tongNguon > 0 ? Math.max(12, Math.min(45, Math.round(tongNguon * 0.9))) : 35);
  const soCau = Math.max(5, Math.min(40, Math.round(dd * 3.2 / 11)));
  const giaChu = info.giaMoi ? ` Giá gốc ${info.giaCu || '-'}, giá bán ${info.giaMoi}.` : ' Shop không ghi giá.';
  const st = (() => { try { return SoTay.chonBai({ shop: q.phong_cach || '', nganh: [info.nganhId, info.nganhGoc, nganh].filter(Boolean), chiShop: true, toiDa: 1200 }); } catch { return { text: '' }; } })();
  // nguồn để soát câu bịa: bỏ mốc giờ "[12.3s]" và nhãn "Clip 3:" của lời nói, kẻo con số trong mốc lọt thành "số có thật"
  const nguon = [sanPham, xem.mo_ta, xem.tu_khoa, xem.boi_canh, xem.chu_tren_hinh, loiNoi.replace(/\[\d+(?:\.\d+)?s\]|Clip \d+:/g, ' '), info.shop, info.giaCu, info.giaMoi, (info.loiIch || []).join(' '), lenhKhach].join(' ');
  // 🧠 những điều Trợ lý nhớ về shop, đưa vào mọi lượt viết: xưng hô, câu chốt, lời dặn, câu shop không thích
  const nhoShop = ap ? [ap.xungHo ? `xưng "${ap.xungHo.xung || 'em'}"${ap.xungHo.goi ? `, gọi khách là "${ap.xungHo.goi}"` : ''}` : '', ap.cauChot ? `câu chốt quen dùng: "${ap.cauChot.slice(0, 120)}"` : '',
    ap.loiDan.length ? `lời dặn của shop: ${ap.loiDan.slice(0, 5).map(s => `"${s.slice(0, 120)}"`).join('; ')}` : '', ap.tranh.length ? `KHÔNG viết câu kiểu: ${ap.tranh.slice(0, 4).map(s => `"${s.slice(0, 80)}"`).join('; ')}` : ''].filter(Boolean) : [];
  // ⚙ tùy chỉnh của khách (chủ shop 23/11: "bỏ mục atd ai edit đi… bổ sung từ atd edit qua"): opts.kieu_video, opts.tong_cam_xuc ('' = Trợ lý tự chọn).
  // Khách chọn thì làm đúng lựa chọn đó: AI chỉ được trả đúng id khách chọn, lời đọc theo thứ tự ý của kiểu video + giọng văn của tông (bỏ qua TONG_NGANH)
  const kieuKhach = (c.kieu || []).includes(o.kieu_video) ? o.kieu_video : '', tongKhach = (c.tong || []).includes(o.tong_cam_xuc) ? o.tong_cam_xuc : '';
  const kvKhach = STYLE.kieu_video.find(x => x.id === kieuKhach), tkKhach = STYLE.tong_cam_xuc.find(x => x.id === tongKhach);
  // thứ tự ý rút gọn từ kich_ban của kiểu video (bỏ mốc giây, ví dụ trong ngoặc, chỉ dẫn dựng sau dấu phẩy): "HOOK: cận sản phẩm + câu gây tò mò → mở hộp nhanh → …"
  const chonKhach = (kvKhach ? `\nKIỂU VIDEO KHÁCH CHỌN (viết lời đọc đúng kiểu này): ${kvKhach.ten}. ${kvKhach.mo_ta || ''}` + ((kvKhach.kich_ban || []).length
      ? ` Thứ tự ý: ${kvKhach.kich_ban.map(s => String(s).replace(/^[\d\s.,-]+s\s*:?\s*/i, '').replace(/\s*\([^)]*\)/g, '').split(/[,;]/)[0].trim().slice(0, 60)).filter(Boolean).join(' → ')}.` : '') : '') +
    (tkKhach ? `\nTÔNG KHÁCH CHỌN: ${tkKhach.ten}${VAN_TONG[tongKhach] ? ', giọng văn ' + VAN_TONG[tongKhach] : ''}.` : '');
  const thongTin = (nhoShop.length ? `TRỢ LÝ NHỚ VỀ SHOP NÀY (làm đúng): ${nhoShop.join('; ')}.\n` : '') + `Sản phẩm: ${sanPham}. Ngành: ${nganhTen}. Thấy trong clip: ${xem.mo_ta} Bối cảnh: ${xem.boi_canh}.${xem.chu_tren_hinh ? ' Chữ trên hình: ' + xem.chu_tren_hinh + '.' : ''}` +
    (loiNoi ? ` Lời người nói trong clip: """${loiNoi}"""` : ' Clip không có lời nói.') + (info.shop ? ` Shop: ${info.shop}.` : '') + giaChu +
    (info.loiIch && info.loiIch.length ? ` Điểm nổi bật shop ghi: ${info.loiIch.join('; ')}.` : '') +
    // ô ghi chú: phần dặn về nội dung thì làm theo khi viết; phần lệnh dựng (khung, độ dài, chữ, nhạc) máy đã làm ở bước 📝
    (lenhKhach ? ` Khách dặn (chỉ làm theo phần nói về nội dung lời đọc; khung hình, độ dài, chữ, nhạc máy tự làm, không nhắc trong lời đọc): """${lenhKhach.slice(0, 300)}"""` : '') + chonKhach;
  const muc = { ban_hang: 'bán hàng, chốt đơn', viral: 'viral nhiều view, gây tò mò', thuong_hieu: 'xây thương hiệu, sang và tin cậy' }[o.muc_tieu] || 'bán hàng';
  const BOOK = ['spa', 'cafe', 'du-lich', 'giao-duc', 'bat-dong-san'], datLich = BOOK.includes(nganh);
  // ✏ khách đã duyệt / tự sửa lời đọc lần trước (opts.kich_ban; ai-edit.mjs chốt đè nguyên văn sau bước này): khỏi lập dàn ý + viết lại lời đọc
  // (đỡ 30-90 giây mỗi lần Edit lại), chỉ viết phần bài đăng; mục khách để trống (hook, nút, caption…) vẫn do máy điền như thường
  const kbKhach = AiEdit.kichBanKhach(o), coLoiKhach = !!kbKhach.loi_doc;
  const dy = coLoiKhach ? { o: { nguoi_mua: xem.nguoi_mua || '', noi_dau: '', diem_that: [], ket_qua: [], nhan: kbKhach.loi_ich || (info.loiIch || []).slice(0, 4) }, giay: 0 }
    : await thu('Lập dàn ý', () => AiMay.hoi(may, { he: HE, nhiet: 0.3, toiDa: 900, nguoi: `${thongTin}\n${LUAT}\nLập dàn ý THẬT cho video ${muc}: người mua là ai; 1 nỗi khổ đời thường của họ mà sản phẩm giải quyết; 3 điểm có thật thấy / nghe được trong clip; 3 kết quả người mua nhận được (suy từ 3 điểm đó); 3-4 nhãn lợi ích ≤ 6 chữ để in lên video.`,
    schema: S({ nguoi_mua: CH(80), noi_dau: CH(120), diem_that: ds(3, 3, CH(100)), ket_qua: ds(3, 3, CH(100)), nhan: ds(3, 4, CH(40)) }) }),
    { o: { nguoi_mua: xem.nguoi_mua || '', noi_dau: '', diem_that: [], ket_qua: [], nhan: (info.loiIch || []).slice(0, 4) }, giay: 0 });
  soatO(dy.o, [['nguoi_mua', 80], ['noi_dau', 120], ['diem_that', 100], ['ket_qua', 100], ['nhan', 40]]);
  // video đối thủ đưa cho AI: tiêu đề + nền tảng (file khách lưu về máy thì tên file vô nghĩa, bỏ) + câu mở đầu + nhịp cắt
  const coDt = !!(doiThu && doiThu.top.length), tdDt = coDt ? doiThu.top.filter(v => v.nguon !== 'file').slice(0, 5) : [];
  const doiThuChu = coDt ? `\nVideo đối thủ cùng loại${doiThu.co_view ? ' đang nhiều view' : ''} (chỉ học cách mở đầu, nhịp, góc khai thác; KHÔNG chép)` +
    (tdDt.length ? `: ${tdDt.map(v => `"${v.tieu_de}" (${[v.nen_ten, v.view ? v.view + ' view' : ''].filter(Boolean).join(', ')})`).join('; ')}.` : '.') +
    (doiThu.mau.length ? ` Câu mở đầu của họ: ${doiThu.mau.map(m => `"${m.mo_dau || '(không lời)'}" (${m.nen_ten}, ${m.giay_moi_canh ? m.giay_moi_canh + ' giây / cảnh' : 'quay liền, ít đổi cảnh'})`).join('; ')}.` : '') : '';
  const mauHook = NoiDung.dsHook(nganhViet).sort(() => Math.random() - 0.5).slice(0, 6).map(h => h.text).join(' / ');
  // AI nhỏ viết tốt hơn khi mỗi lượt chỉ 1 việc và mỗi câu có 1 vai rõ (đo 18/11: viết tự do 1 danh sách câu thì lạc ý, kiểu "rửa tay như rửa bát"
  // cho vòi sen): lượt 1 điền từng ô của kịch bản (mở đầu, giới thiệu, lợi ích, gỡ băn khoăn, chốt), máy ghép lại; lượt 2 bài đăng + xu hướng
  const soLi = Math.max(2, Math.min(30, soCau - 3));
  // tông AI được chọn: Edit tự động có bộ phong cách (ctx.bo, ai-edit.mjs áp bộ sau khi có kế hoạch) thì theo bộ; không thì chỉ các tông hợp ngành
  const tongHop = (TONG_NGANH[nganh] || c.tong || []).filter(t => (c.tong || []).includes(t)), tongBo = ctx.bo && (c.tong || []).includes(ctx.bo.tong) ? ctx.bo.tong : '';
  const chotMau = datLich ? 'Inbox ngay để đặt lịch nha.' : 'Bấm giỏ hàng góc trái để xem giá hôm nay nha.';
  // ví dụ điền ô: trước đây luôn là chảo chống dính, AI nhỏ chép theo nên hook cứ về bếp (khách AI-1123 báo 27/11) → lấy 1 ví dụ khác ngành sản phẩm đang làm
  const vds = VI_DU.filter(v => v.nganh !== nganhViet), viDu = vds[Math.floor(Math.random() * vds.length)];
  const kb = coLoiKhach ? { o: { hook: kbKhach.hook || '', mo_dau: '', gioi_thieu: '', loi_ich: [], go_bang_khoan: '', chot: '', cta: kbKhach.cta || '', caption: kbKhach.caption || '', kieu_video: '', tong_cam_xuc: '' }, giay: 0 }
    : await thu('Viết kịch bản', () => AiMay.hoi(may, { he: HE, nhiet: 0.5, toiDa: 700 + 60 * soLi,
    nguoi: `Dàn ý: ${JSON.stringify(dy.o)}\n${thongTin}${doiThuChu}\nHook mẫu của ngành (học giọng, không chép): ${mauHook}.` +
      (st.text ? `\nPHONG CÁCH RIÊNG CỦA SHOP (giữ đúng giọng văn, xưng hô, câu chốt): ${st.text.slice(0, 1200)}` : '') +
      // 🧠 shop có bài mẫu đã duyệt thì học theo bài của shop (AI nhỏ bắt giọng theo mẫu rất tốt), không thì theo ví dụ chung
      (ap && ap.baiMau.length ? '\nBÀI MẪU CỦA SHOP (khách đã duyệt; viết đúng giọng văn, xưng hô, cách chốt này cho sản phẩm lần này, KHÔNG chép nguyên câu):\n' +
        ap.baiMau.map((b, i) => `Mẫu ${i + 1}${b.san_pham ? ` (${b.san_pham})` : ''}:\n${String(b.loi_doc).slice(0, 500)}`).join('\n') + '\n'
        : `\nVÍ DỤ ĐIỀN Ô (sản phẩm KHÁC hẳn: ${viDu.ten}; chỉ học giọng văn, KHÔNG nhắc gì tới ${viDu.ten} hay ngành của nó):\n${viDu.o}\nchot: ${chotMau}\n`) +
      `${LUAT}\nTheo dàn ý, điền từng ô cho video ${muc} khoảng ${dd} giây về đúng "${sanPham}" (người mua: ${dy.o.nguoi_mua}):\n` +
      `- hook ≤ 12 chữ chạm đúng nỗi khổ hoặc gây tò mò\n- mo_dau: 1 câu ≤ 16 chữ vẽ đúng nỗi khổ đời thường "${dy.o.noi_dau}" của người dùng ${sanPham}\n` +
      `- gioi_thieu: 1 câu ≤ 16 chữ giới thiệu ${sanPham}, nói 1 điểm thấy rõ trong hình\n- loi_ich: ${soLi} câu, mỗi câu ≤ 16 chữ, mỗi câu 1 kết quả người mua nhận được gắn với lúc dùng ${sanPham}, không lặp ý\n` +
      `- go_bang_khoan: 1 câu trả lời nỗi lo hay gặp khi mua ${sanPham} (không hứa hẹn, không số liệu), hoặc "" nếu không chắc\n- chot: 1 câu kêu gọi ${datLich ? 'inbox / đặt lịch' : 'xem / mua'} ngay\n` +
      '- cta ≤ 22 ký tự; caption 2 câu có 1-2 emoji; chọn kiểu video và tông cảm xúc hợp nhất.',
    schema: S({ hook: CH(70), mo_dau: CH(110), gioi_thieu: CH(110), loi_ich: ds(soLi, soLi, CH(110)), go_bang_khoan: CH(120), chot: CH(100), cta: CH(30), caption: CH(160),
      kieu_video: enumHoac(kieuKhach ? [kieuKhach] : c.kieu, 'affiliate'), tong_cam_xuc: enumHoac(tongKhach ? [tongKhach] : tongBo ? [tongBo] : tongHop.length ? tongHop : c.tong, 'nang-dong') }) }),
    { o: { hook: '', mo_dau: '', gioi_thieu: '', loi_ich: [], go_bang_khoan: '', chot: '', cta: '', caption: '', kieu_video: '', tong_cam_xuc: '' }, giay: 0 });
  soatO(kb.o, [['hook', 70], ['mo_dau', 110], ['gioi_thieu', 110], ['loi_ich', 110], ['go_bang_khoan', 120], ['chot', 100], ['cta', 30], ['caption', 160, true]]);
  kb.o.loi_doc =(coLoiKhach ? kbKhach.loi_doc.split(/\n+/) : [kb.o.mo_dau, kb.o.gioi_thieu, ...(kb.o.loi_ich || []), kb.o.go_bang_khoan, kb.o.chot]).map(s => String(s || '').trim()).filter(Boolean);
  const db = await thu('Viết gợi ý đăng bài', () => AiMay.hoi(may, { he: HE, nhiet: 0.6, toiDa: 1500,
    nguoi: `${thongTin}\nNỗi khổ người mua: ${dy.o.noi_dau}. Kết quả: ${(dy.o.ket_qua || []).join('; ')}. Hook video: ${kb.o.hook}.${doiThuChu}\n${LUAT}\n` +
      `Viết 6 phương án đăng bài cho video "${sanPham}", mỗi cái 1 góc khác nhau (tò mò, nỗi đau, kể chuyện, câu hỏi, mẹo, so sánh trước-sau): tiêu đề ≤ 60 ký tự gây tò mò, đúng sản phẩm + nội dung 2 câu; 6 hashtag; ` +
      `xu_huong: 3 ý ngắn video cùng loại đang làm gì để nhiều view${coDt ? ' (dựa vào video đối thủ ở trên)' : ' (theo hiểu biết chung về video TikTok ngành này)'}.`,
    schema: S({ goi_y_dang: ds(6, 6, S({ goc: CH(30), tieu_de: CH(80), noi_dung: CH(220) })), hashtags: ds(6, 6, CH(30)), xu_huong: ds(3, 3, CH(140)) }) }),
    { o: { goi_y_dang: [], hashtags: [], xu_huong: [] }, giay: 0 });
  soatO(db.o, [['hashtags', 30], ['xu_huong', 140]]);
  db.o.goi_y_dang = (db.o.goi_y_dang || []).map(g => soatO(Object.assign({}, g), [['goc', 30], ['tieu_de', 80], ['noi_dung', 220, true]]));
  say(coLoiKhach ? `✍ Giữ nguyên lời đọc khách đã duyệt, chỉ viết gợi ý đăng bài (${Math.round(db.giay)} giây)` : `✍ Viết xong (${Math.round(dy.giay + kb.giay + db.giay)} giây)`);
  const K = Object.assign({}, kb.o, db.o);
  // lọc câu bịa; còn quá ít câu thì dùng khung kịch bản viết sẵn với đúng ý AI rút ra
  let hook = locCau([K.hook], nguon)[0] || '', cau = coLoiKhach ? K.loi_doc : boLap(locCau(K.loi_doc, nguon), sanPham), mauSan = false;
  // video dài mà lọc xong còn thiếu nhiều câu (lặp ý / bịa): hỏi thêm 1 lượt các câu ý mới, chèn trước câu chốt
  if (kb.giay && dd >= 40 && cau.length >= Math.min(4, soCau) && cau.length < soCau - 2) {
    const thieu = Math.min(12, soCau - cau.length);
    say(`✍ ${TEN_AI} viết thêm ${thieu} câu cho đủ ${dd} giây…`);
    const them = await thu('Viết thêm câu', () => AiMay.hoi(may, { he: HE, nhiet: 0.6, toiDa: 300 + 60 * thieu,
      nguoi: `${thongTin}\n${LUAT}\nLời đọc đang có (KHÔNG lặp lại ý nào trong này): ${cau.join(' / ')}\n` +
        `Viết thêm ${thieu} câu lời đọc MỚI cho video về "${sanPham}", mỗi câu ≤ 16 chữ, mỗi câu 1 ý khác hẳn: cách dùng, ai hợp dùng, cảm giác khi dùng, lúc nào cần tới, so sánh trước - sau, mẹo nhỏ khi dùng.`,
      schema: S({ cau: ds(thieu, thieu, CH(110)) }) }), { o: { cau: [] }, giay: 0 });
    const moi = locCau(soatO(them.o, [['cau', 110]]).cau, nguon);
    if (moi.length) cau = boLap([...cau.slice(0, -1), ...moi, cau[cau.length - 1]], sanPham);
  }
  if (!coLoiKhach && cau.length < Math.min(4, soCau)) {
    const t = NoiDung.viet({ kieu: kieuKhach || K.kieu_video || (c.kieu || ['affiliate'])[0], nganh: nganhViet, info: { sanPham, loiIch: dy.o.nhan, giaCu: info.giaCu, giaMoi: info.giaMoi, shop: info.shop }, hook: hook || undefined });
    cau = t.loiDoc.split('\n'); hook = hook || t.hook; mauSan = true;
    say(kb.giay ? '✍ Lời AI viết có câu bịa số liệu, dùng khung kịch bản viết sẵn của ATD' : '✍ Dùng khung kịch bản viết sẵn của ATD');
  }
  if (!hook) hook = cap1(String((coLoiKhach && K.loi_doc[0]) || dy.o.noi_dau || sanPham).slice(0, 60));
  if (!mauSan && info.giaMoi && !cau.some(s => NOI_GIA.test(s))) cau.splice(Math.max(0, cau.length - 1), 0, `Giá ${info.giaCu ? 'gốc ' + NoiDung.giaChu(info.giaCu) + ', ' : ''}nay chỉ ${NoiDung.giaChu(info.giaMoi)} thôi.`);
  // ngành đặt lịch (spa, BĐS, du lịch…) không có giỏ hàng: câu "bấm giỏ hàng" (AI nhỏ hay chép từ ví dụ) đổi thành inbox
  if (datLich) cau = cau.map(s => /giỏ hàng/i.test(s) ? 'Inbox ngay để được tư vấn nha.' : s).filter((s, i, a) => s !== a[i - 1]);
  // 🧠 Trợ lý: bỏ câu giống câu shop không thích; câu chốt quen dùng của shop thay câu chốt AI viết
  let chotShop = false;
  if (ap && !coLoiKhach) {
    if (ap.tranh.length) { const bo = tuY(sanPham), giong = (a, b) => { const A = tuY(a, bo), Bs = tuY(b, bo); let n = 0; A.forEach(w => { if (Bs.has(w)) n++; }); return A.size ? n / A.size : 0; };
      cau = cau.filter((s, i) => i === cau.length - 1 || !ap.tranh.some(t => giong(s, t) >= 0.5)); }
    if (ap.cauChot) { const cuoi = cau[cau.length - 1] || ''; if (/bấm|giỏ hàng|inbox|nhắn|đặt (ngay|hàng|lịch|mua)|mua ngay|chốt|liên hệ|gọi ngay|ghé/i.test(cuoi)) cau[cau.length - 1] = ap.cauChot; else cau.push(ap.cauChot); chotShop = true; }
  }
  if (!chotShop && !/bấm|giỏ hàng|inbox|nhắn tin|đặt (ngay|hàng|lịch|mua)|mua ngay|chốt|follow|liên hệ|gọi ngay|ghé/i.test(cau[cau.length - 1] || '')) cau.push(datLich ? 'Inbox ngay để được tư vấn nha.' : 'Bấm giỏ hàng góc trái để xem ngay nha.');
  const tags = [...new Set([theTag(sanPham), ...(K.hashtags || []).map(theTag), ...((NoiDung.NGANH[nganhViet] || {}).tag || []).slice(0, 2), '#xuhuong'].filter(Boolean))].slice(0, 8);
  // 6 góc đăng bài theo đúng thứ tự đã dặn (AI nhỏ hay ghi nhãn góc dài, lẫn chữ Hán); tiêu đề trùng nhau chỉ giữ 1
  // (đo 18/11: AI chép hook làm tiêu đề cho cả 6 phương án, có cái sai chính tả "chật chỏi")
  const GOC = ['Tò mò', 'Nỗi đau', 'Kể chuyện', 'Câu hỏi', 'Mẹo', 'So sánh trước - sau'], chuan = s => boDau(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const goiY = [];
  (K.goi_y_dang || []).forEach((g, i) => {
    const tieu_de = locCau([g.tieu_de], nguon)[0] || '';
    if (tieu_de && !goiY.some(x => chuan(x.tieu_de) === chuan(tieu_de))) goiY.push({ goc: GOC[i] || 'Khác', tieu_de, noi_dung: locCau(String(g.noi_dung || '').split(/(?<=[.!?…])\s+/), nguon).join(' '), hashtags: tags.slice(0, 5) });
  });
  // thiếu phương án (bị lọc vì bịa) thì bù bằng câu ghép từ ý đã soát
  const nhanSach = locCau(dy.o.nhan || [], nguon), kqSach = locCau(dy.o.ket_qua || [], nguon), dauSach = locCau([dy.o.noi_dau], nguon)[0] || '';
  const bu = [['Tò mò', `${cap1(sanPham)} này có gì đặc biệt?`], ['Nỗi đau', dauSach ? `${cap1(dauSach).replace(/[.!?]+$/, '')}?` : ''], ['Mẹo', `Mẹo chọn ${sanPham} cho đúng`], ['Câu hỏi', `Bạn đã thử ${sanPham} này chưa?`], ['Lợi ích', nhanSach[0] ? `${cap1(sanPham)}: ${nhanSach[0]}` : ''], ['Kêu gọi', `Xem ngay ${sanPham} này`]];
  for (const [goc, tieu_de] of bu) { if (goiY.length >= 6) break; if (tieu_de && !goiY.some(g => chuan(g.tieu_de) === chuan(tieu_de))) goiY.push({ goc, tieu_de: tieu_de.slice(0, 70), noi_dung: kqSach.slice(0, 2).join('. ') + (kqSach.length ? '.' : ''), hashtags: tags.slice(0, 5) }); }

  // 5) 🎨 phong cách theo luật
  // tông: khách chọn ở ⚙ tùy chỉnh > bộ phong cách của Edit tự động > AI chọn trong các tông hợp ngành
  const tong = tongKhach || tongBo || (tongHop.includes(K.tong_cam_xuc) ? K.tong_cam_xuc : tongHop[0] || (c.tong || ['nang-dong'])[0]);
  const pc = chonPhongCach(c, tong, nganh, o, hat);
  // 🧠 lựa chọn shop hay tự đổi (font, màu, lọc, chuyển cảnh, phụ đề, hiệu ứng chữ): dùng luôn (Edit tự động thì bộ phong cách của lượt đó vẫn đè lên sau)
  const tq = (ap && ap.thoiQuen) || {}, coTrong = (v, ds) => v && (ds || []).includes(v);
  if (coTrong(tq.font_tieu_de, c.fonts)) pc.font_tieu_de = tq.font_tieu_de;
  if (coTrong(tq.font_chu, c.fonts)) pc.font_chu = tq.font_chu;
  if (/^#[0-9a-f]{6}$/i.test(tq.mau_nhan || '')) pc.mau_nhan = tq.mau_nhan;
  if (coTrong(tq.bo_loc, c.filters)) pc.bo_loc = tq.bo_loc;
  if (Array.isArray(tq.chuyen_canh) && tq.chuyen_canh.length && tq.chuyen_canh.every(k => (c.trans || []).includes(k))) pc.chuyen_canh = tq.chuyen_canh.slice(0, 3);
  if (coTrong(tq.kieu_phu_de, [...(c.caps || []), ...(c.capsManh || [])])) pc.kieu_phu_de = tq.kieu_phu_de;
  if (coTrong(tq.hieu_ung_chu, c.anims)) pc.hieu_ung_chu = tq.hieu_ung_chu;
  const tenTong = (STYLE.tong_cam_xuc.find(x => x.id === tong) || {}).ten || tong;
  const dsKieu = (ctx.dsKieu || []).map(k => k.id);
  // Edit tự động: ai-edit.mjs đã báo "Phong cách lần này" và sẽ áp bộ đó đè lên lựa chọn ở đây, nên không báo thêm kẻo khách đọc 2 phong cách khác nhau
  say0(say, 66, ctx.bo ? '' : `🎨 Phong cách: ${tenTong} · lọc ${pc.bo_loc} · chuyển cảnh ${pc.chuyen_canh.join(', ')}`);

  const L = lenh || {};
  // 🗣 giọng: giọng shop hay tự chọn (Trợ lý nhớ) nếu đúng giới khách ra lệnh, không thì máy chọn theo ngành + tông
  const gioiLenh = { nam: 'nam', nu: 'nữ' }[L.lenh && L.lenh.gioi_giong] || '';
  // 🧠 shop quen chốt bằng inbox / nhắn tin (Trợ lý nhớ câu chốt) thì nút kêu gọi cũng là inbox (chạy thử 18/11: lời chốt inbox mà nút vẫn "Bấm giỏ hàng")
  const chotInbox = !!(ap && /inbox|nhắn/i.test(ap.cauChot || ''));
  const gNho = tq.giong_doc && (ctx.dsGiong || []).find(v => v.id === tq.giong_doc && (!gioiLenh || v.gioi === gioiLenh));
  const gv = gNho || chonGiong(ctx.dsGiong, nganh, tong, gioiLenh, hat);
  return Object.assign({
    phan_tich: [xem.mo_ta && !/[.!?…]$/.test(xem.mo_ta) ? xem.mo_ta + '.' : xem.mo_ta, xem.clip.filter(Boolean).length > 1 ? 'Từng clip: ' + xem.clip.map((s, i) => s ? `${i + 1}) ${s}` : '').filter(Boolean).join('; ') + '.' : ''].filter(Boolean).join(' '),
    nganh_hang: nganh, san_pham: sanPham, loi_thoai: td ? (td.co ? 'goc' : 'co') : (['goc', 'co', 'khong'].includes(o.giong) ? o.giong : 'co'),
    // AI nhỏ đôi khi chép lại luật viết vào ý xu hướng ("không bịa số liệu"): bỏ các ý đó
    xu_huong: (K.xu_huong || []).filter(s => !/bịa|chỉ nói điều|luật/i.test(s) && !CJK.test(s)).map(s => '• ' + s).join('\n') + (doiThu && doiThu.mau.length ? '\n' + doiThu.mau.map(m => `• Đối thủ ${m.nguon === 'file' ? '(video khách lưu về máy)' : `${m.nen_ten} "${m.tieu_de.slice(0, 50)}"`}${m.view ? ` (${m.view} view)` : ''}: ` +
      `${m.giay_moi_canh ? `đổi cảnh khoảng ${m.giay_moi_canh} giây một lần` : `${m.giay && m.giay < 15 ? 'cả video' : '15 giây đầu'} không đổi cảnh`}${m.mo_dau ? `, mở đầu: "${m.mo_dau.slice(0, 90)}"` : ''}.`).join('\n') : ''),
    kieu_video: kieuKhach || ((c.kieu || []).includes(K.kieu_video) ? K.kieu_video : (c.kieu || ['affiliate'])[0]), tong_cam_xuc: tong,
    // nút kêu gọi in lên video: dài quá 24 ký tự (AI nhỏ hay viết cả câu) thì dùng câu ngắn chuẩn, không cắt giữa chừng
    hook, loi_doc: cau.join('\n'), loi_ich: locCau(dy.o.nhan || [], nguon).slice(0, 4),
    // nút phải là lời kêu gọi (đo 18/11: AI nhỏ lúc ghi "Giá: 1.290.000đ" vào ô nút)
    cta: (s => s && s.length <= 24 && /mua|bấm|đặt|inbox|nhắn|xem|chốt|liên hệ|gọi|follow|ghé|săn|lấy|order/i.test(s) && !((datLich || chotInbox) && /giỏ hàng/i.test(s)) ? s : datLich ? 'Inbox đặt lịch ngay' : chotInbox ? 'Inbox ngay 💬' : 'Bấm giỏ hàng 🛒')(locCau([String(K.cta || '').trim()], nguon)[0]),
    // hashtag đi riêng ở mục hashtags (AI nhỏ hay chèn "#nghỉdưỡng" có dấu vào giữa caption); dòng chỉ có hashtag bỏ luôn, không để dòng trống
    caption: locCau(String(K.caption || '').replace(/#[^\s#]+/g, ' ').split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean).join('\n').split(/(?<=[.!?…])\s+/), nguon).join(' ') || hook,
    hashtags: tags,
    ly_do: `${tongKhach ? `${TEN_AI} dựng theo tông ${tenTong} bạn chọn` : `${TEN_AI} chọn tông ${tenTong} hợp ngành ${nganhTen}`}${kvKhach ? `, kiểu ${kvKhach.ten}` : ''}${doiThu && doiThu.mau.length ? `, học nhịp cắt từ ${doiThu.mau.length} video đối thủ (${[...new Set(doiThu.mau.map(m => m.nen_ten))].join(', ')})` : ''}.` + (mauSan ? ' Lời đọc dùng khung kịch bản viết sẵn của ATD.' : ''),
    // phụ đề: khách tắt ở ⚙ tùy chỉnh (opts.phu_de = false) hoặc ghi chú "không phụ đề / không chèn chữ" thì không có
    che: [], chu_them: L.chu_them || [], phu_de: o.phu_de !== false && L.phu_de !== false, am_luong_nhac: typeof L.am_luong_nhac === 'number' ? L.am_luong_nhac : -1, toc_do: +L.toc_do > 0 ? +L.toc_do : 1,
    bo_doan: [], thu_tu_clip: (q.files || []).map((f, i) => i + 1), lenh: L.lenh || null,
    giong_doc: gv ? gv.id : '', kieu_doc: dsKieu.includes(pc.kieu_doc_goi_y) ? pc.kieu_doc_goi_y : '',
    giong_ly_do: gNho ? `Trợ lý nhớ shop hay dùng giọng ${gv.ten}.` : gv ? `${TEN_AI} chọn giọng ${gv.ten} (${[gv.gioi, gv.phong_cach].filter(Boolean).join(', ')}) hợp ngành ${nganhTen}, tông ${tenTong}.` : '',
    bao_cao: L.bao_cao || [], goi_y_dang: goiY.slice(0, 6),
    // 📦 vùng sản phẩm chính trên từng clip (khoanhSanPham): dung-ke-hoach.js lưu vào dự án (model.vungSanPham), tranh-mat.js đặt chữ né
    vung_san_pham: vungSp || null,
    // doi_thu: {tu_khoa, nen_tim, co_view, top[], mau[], bo_qua[]} (doi-thu.mjs); mỗi video có nen / nen_ten / nguon / link để bảng kết quả ghi rõ nguồn
    ai_may: { kieu: may.kieu, doi_thu: doiThu || null, mau_san: mauSan }
  }, (({ kieu_doc_goi_y, ...x }) => x)(pc), {
    // có ghi chú mà để rỗng hiệu ứng thì AiEdit.chay hiểu là khách bảo "không hiệu ứng" (đúng ý với Claude, sai với tông không có hiệu ứng riêng):
    // chỉ để rỗng khi khách thật sự bảo bỏ hiệu ứng, không thì gắn 1 hiệu ứng nhẹ không zoom
    hieu_ung: L.lenh && L.lenh.hieu_ung === false ? [] : pc.hieu_ung.length || !lenhKhach ? pc.hieu_ung : (c.fx || []).filter(k => ['loe-sang', 'phat-sang', 'lap-lanh'].includes(k)).slice(0, 1)
  });
}

// chỉ cho bài thử: chạy bộ não với 1 AI giả trả lời đúng mẫu JSON (GHI NHO\edit-2027\thu-tuy-chinh.mjs), không cần bộ AI thật
export const lapKeHoachThu = lapKeHoach;

// ================= 🤖 AI sửa lại cho dự án làm bằng ⚡ EDIT 2027 =================
/* Chủ shop 18/11/2026: "đang sài edit 2027, thì nút sửa này có tốn token không? nếu không tốn thì vẫn để nhưng cho nó đồng bộ với dự án đang làm".
   Dùng lại AiEdit.suaTheoYeuCau (cùng thân {yeu_cau, files, du_an, catalog}, cùng mẫu trả về), chỉ thay bộ não: luật bắt các câu sửa hay gặp (docSua);
   AI trên máy chỉ đọc những ý luật chưa hiểu, ý nào cũng hiểu thì không bật AI (xong ngay, máy chưa tải bộ AI vẫn sửa được).
   Che / làm mờ chưa làm được: báo khách dùng 🔥 AI Claude edit, không trả mục che nào (để suaTheoYeuCau không gọi bộ che chạy bằng Claude). */
export async function sua(q, deps) {
  let may = null;
  const say = deps.log || console.log;
  const layMay = async () => may || (may = await AiMay.bat({ say }));
  try { return await AiEdit.suaTheoYeuCau(q, Object.assign({}, deps, { hoi: args => lapSua(layMay, args, q, say), tenAi: TEN_AI })); }
  finally { if (may) may.tat(); }
}
const SUA_MAC = () => ({ che: [], chu_them: [], xoa_chu: [], sua_chu: [], phu_de: 'giu', am_luong_nhac: -1, bo_loc: 'giu', chuyen_canh: 'giu', co_chu: 1, co_phu_de: 1, doi_nhac: 'giu',
  toc_do: 1, cat_doan: [], cat_thua: false, khung: 'giu', bo_zoom: false, bo_het_chu: false, bo_hieu_ung: false, bo_nhac: false, bo_tieng_hieu_ung: false, bao_cao: [] });
const XOA = `${B}(?:bỏ|xóa|xoá|gỡ|tắt|ẩn|không|đừng|khỏi|ko)\\s+(?:(?:cần|có|dùng|được|chèn|thêm|để|hiện|hết|luôn|tất cả|toàn bộ|các|những|cái|phần|dòng|đi)\\s+){0,3}`;
// chữ máy tự thêm theo vai (TuDong): "bỏ giá", "xóa nút mua", "đổi màu hook"…
const VAI = [[/giá/, ['price']], [/nút|kêu gọi|cta|mua ngay/, ['cta']], [/hook|mở đầu|tiêu đề/, ['hook']], [/ý chính|lợi ích|nhãn/, ['benefit', 'label', 'emph']]];
const MAU = [['xanh lá', '#2ECC71'], ['xanh dương', '#2F80ED'], ['xanh', '#2EC4B6'], ['đỏ', '#FF3B30'], ['vàng', '#FFE14D'], ['trắng', '#FFFFFF'], ['đen', '#111111'], ['hồng', '#FF5FA2'], ['cam', '#FF8A00'], ['tím', '#8E44AD']];
const mauTu = s => (MAU.find(([m]) => R(`${B}${m}${E}`).test(s)) || [])[1] || '';
const TONG_NHAC = [[/vui|nhộn|hài/, 'vui-nhon'], [/sôi động|bốc|mạnh|năng động|sôi nổi/, 'nang-dong'], [/nhẹ nhàng|chill|êm|du dương/, 'nhe-nhang'], [/sang|điện ảnh/, 'sang-trong'], [/cảm xúc|buồn|sâu lắng|cảm động/, 'cam-xuc'], [/chuyên nghiệp|nghiêm túc/, 'chuyen-nghiep']];
// tên bộ lọc / chuyển cảnh khách gọi ("màu ấm", "đen trắng", "chuyển cảnh trượt") → mã trong danh mục Studio ("id=Tên, id2=Tên2")
const KHONG_DAU = s => ' ' + boDau(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
const LOC_GOI = [[/vintage|cổ điển|hoài cổ/, 'film'], [/tươi/, 'tuoi'], [/sáng/, 'bright'], [/rực|đậm màu/, 'vivid']];
function timTen(s, dsTen, goi) {
  const t0 = KHONG_DAU(s), ds = String(dsTen || '').split(/,\s*/).map(x => x.split('=')).filter(x => x[0] && x[1]).map(([id, ten]) => [id.trim(), KHONG_DAU(ten).trim()]);
  const f = ds.find(([, ten]) => t0.includes(' ' + ten + ' ')) || ds.find(([id]) => t0.includes(' ' + id.replace(/-/g, ' ') + ' '))
    || ds.find(([, ten]) => { const w = ten.split(' ')[0]; return w.length >= 2 && w !== 'mau' && t0.includes(' ' + w + ' '); });
  const g = !f && (goi || []).find(([re, id]) => re.test(s) && ds.some(x => x[0] === id));
  return f ? f[0] : g ? g[1] : '';
}
// 1 ý sửa → các mục của mẫu sửa; trả true khi luật hiểu được ý này. goc = câu khách viết (giữ hoa / thường cho chữ cần thêm, sửa)
function motYSua(goc, d, c, r, bc) {
  const g = String(goc).replace(/\s+/g, ' ').trim(), s = g.toLowerCase();
  const da = (yeu_cau, ghi_chu) => { bc.push({ yeu_cau, trang_thai: 'da_lam', ghi_chu }); return true; };
  const tong = +d.tong || 0, chu = (d.chu || []).filter(x => x.vai !== 'caption'), q1 = (g.match(/["“”']([^"“”']{1,60})["“”']/) || [])[1];
  // "nhạc to quá", "chữ nhỏ quá" = khách muốn ngược lại
  const quaTo = /(?:to|lớn|ồn)\s+quá|quá\s+(?:to|lớn|ồn)/.test(s), quaNho = /(?:nhỏ|bé)\s+quá|quá\s+(?:nhỏ|bé)/.test(s);
  const theoVai = vs => chu.filter(x => vs.includes(x.vai)).map(x => x.i);
  const theoChu = x => chu.filter(y => boDau(y.chu).toLowerCase().includes(boDau(x).toLowerCase().trim())).map(y => y.i);
  const vai = (VAI.find(([re]) => re.test(s)) || [])[1];
  if (R(`${B}(?:che|làm mờ|bôi đen|làm nhoè|làm nhòe)${E}`).test(s)) { bc.push({ yeu_cau: cap1(s).slice(0, 60), trang_thai: 'chua_lam_duoc', ghi_chu: 'Trợ Lý AI Edit chưa che được, dùng 🔥 AI Claude edit để che biển số, mã QR, căn cước…' }); return true; }
  if (/đổi thứ tự|xếp lại|nối thêm|thêm clip|kéo dài|đổi giọng|giọng khác|viết lại kịch bản|dựng lại|làm lại từ đầu/.test(s)) {
    bc.push({ yeu_cau: cap1(s).slice(0, 60), trang_thai: 'chua_lam_duoc', ghi_chu: 'Sửa nhanh chưa làm được việc này: bấm 🧠 Trợ Lý AI Edit, ghi yêu cầu vào ô ghi chú rồi Edit lại để dựng lại đúng ý' }); return true;
  }
  let hieu = false;
  const k = (KHUNG_RO.find(([re]) => re.test(s)) || KHUNG_NEN.find(([re]) => re.test(s)) || [])[1];
  if (k) { r.khung = k; hieu = da({ '16:9': 'Video ngang', '9:16': 'Video dọc', '1:1': 'Video vuông', '4:5': 'Video 4:5' }[k], `Đổi khung ${k}`); }
  if (R(`${XOA}(?:zoom|phóng to|thu nhỏ|phóng)`).test(s)) { r.bo_zoom = true; hieu = da('Bỏ zoom', 'Bỏ phóng to / thu nhỏ cả video'); }
  if (R(`${XOA}(?:(?:tiếng|âm thanh)\\s+(?:hiệu ứng|động|bùm|pop)|hiệu ứng\\s+(?:âm thanh|tiếng)|sfx)`).test(s)) { r.bo_tieng_hieu_ung = true; hieu = da('Bỏ tiếng hiệu ứng', 'Bỏ tiếng chuyển cảnh, tiếng "pop" khi chữ hiện'); }
  else if (R(`${XOA}(?:hiệu ứng\\s+)?chuyển cảnh`).test(s)) { r.chuyen_canh = 'none'; hieu = da('Bỏ chuyển cảnh', 'Nối cảnh thẳng, không hiệu ứng chuyển'); }
  else if (R(`${XOA}hiệu ứng(?!\\s+(?:âm thanh|tiếng|chuyển))`).test(s)) { r.bo_hieu_ung = true; hieu = da('Bỏ hiệu ứng', 'Bỏ hết hiệu ứng cảnh'); }
  if (R(`${XOA}(?:phụ đề|sub)`).test(s)) { r.phu_de = 'bo'; hieu = da('Bỏ phụ đề', 'Bỏ phụ đề lời nói'); }
  // ---- chữ ----
  const them = /(?:^|\s)(?:thêm|chèn|ghi|in)\s/.test(' ' + s) && !R(XOA + '(?:chèn|thêm)').test(s);
  if (them) {
    const noi = q1 || ((g.match(R('(?:thêm|chèn|ghi|in)\\s+(?:dòng\\s+|câu\\s+)?(?:chữ\\s+)?(?:là\\s+)?(.+?)(?=\\s+(?:ở|tại|từ|lúc|vào|màu|vị trí|phía|trên|dưới|giữa|suốt|cả|trong)(?![\\p{L}])|$)')) || [])[1] || '');
    if (noi.trim() && noi.trim().length <= 40 && !/^(?:chữ|dòng|câu|dòng chữ)$/i.test(noi.trim())) {
      const n = R(`${SO}\\s*(?:giây|s)\\s+(đầu|cuối)`).exec(s), tu = R(`từ\\s+(?:giây\\s+(?:thứ\\s+)?)?${SO}\\s*(?:s|giây)?\\s*(?:đến|tới|-)\\s*(?:giây\\s+)?${SO}`).exec(s), luc = R(`(?:ở|tại|lúc)\\s+giây\\s+(?:thứ\\s+)?${SO}`).exec(s);
      const [bd, kt] = n ? (n[2] === 'đầu' ? [0, soCua(n[1])] : [-soCua(n[1]), 0]) : tu ? [soCua(tu[1]), soCua(tu[2])] : luc ? [soCua(luc[1]), soCua(luc[1]) + 3]
        : /đầu video|ở đầu|lúc đầu|mở đầu/.test(s) ? [0, 3] : /cuối video|ở cuối|lúc cuối|kết thúc/.test(s) ? [-3, 0] : [0, 0];
      const vt = /dưới|phía dưới/.test(s) ? 'duoi' : /giữa/.test(s) ? 'giua' : 'tren';
      r.chu_them.push({ noi_dung: cap1(noi.trim()), bat_dau: bd, ket_thuc: kt, vi_tri: vt, mau: mauTu(s) || '#FFFFFF' });
      return da(`Thêm chữ "${cap1(noi.trim())}"`, kt ? `Hiện từ giây ${bd < 0 ? `${-bd} cuối` : bd}${kt > 0 ? ' đến giây ' + kt : ''}` : bd < 0 ? `Hiện ${-bd} giây cuối` : 'Hiện suốt video');
    }
  }
  const sua2 = g.match(R('(?:sửa|đổi|thay)\\s+(?:(?:chữ|dòng chữ|dòng|câu)\\s+)?["“\']?(.+?)["”\']?\\s+(?:thành|sang|bằng)\\s+["“\']?(.+?)["”\']?$'));
  if (/màu/.test(s) && mauTu(s) && /chữ|giá|nút|hook|tiêu đề|ý chính/.test(s)) {
    const ids = q1 ? theoChu(q1) : vai ? theoVai(vai) : /chữ/.test(s) ? chu.map(x => x.i) : [];
    if (ids.length) { ids.forEach(i => r.sua_chu.push({ i, noi_dung: '', mau: mauTu(s) })); return da('Đổi màu chữ', `Đổi màu ${ids.length} chữ`); }
  } else if (sua2 && !/màu/.test(sua2[1])) {
    const ids = vai && !q1 ? theoVai(vai) : theoChu(q1 || sua2[1]);
    if (ids.length && sua2[2].trim()) { ids.forEach(i => r.sua_chu.push({ i, noi_dung: sua2[2].trim().slice(0, 40), mau: '' })); return da('Sửa chữ', `Đổi thành "${sua2[2].trim().slice(0, 40)}"`); }
  }
  if (R(`${XOA}(?:dòng\\s+)?(?:chữ|text|giá|nút|hook|tiêu đề|ý chính|lợi ích|nhãn)`).test(s)) {
    const cuThe = q1 || vai;
    if (!cuThe) { r.bo_het_chu = true; hieu = da('Bỏ hết chữ', 'Bỏ hook, ý chính, giá, nút kêu gọi, chữ đã thêm'); }
    else { const ids = q1 ? theoChu(q1) : theoVai(vai); if (ids.length) { r.xoa_chu.push(...ids.filter(i => !r.xoa_chu.includes(i))); hieu = da('Xóa chữ', `Xóa ${ids.length} chữ`); } }
  }
  const pdTo = /phụ đề|sub/.test(s) && (quaNho || !quaTo && R(`(?:to|lớn)${E}|tăng`).test(s)), pdNho = /phụ đề|sub/.test(s) && (quaTo || !quaNho && /nhỏ|giảm/.test(s));
  const chuTo = /chữ/.test(s) && R(`chữ\\s+(?:\\p{L}+\\s+){0,2}(?:to|lớn|nhỏ|bé)${E}|(?:tăng|giảm)\\s+cỡ\\s+chữ`).test(s);
  if (pdTo) { r.co_phu_de = 1.2; hieu = da('Phụ đề to hơn', 'Tăng cỡ phụ đề'); }
  else if (pdNho) { r.co_phu_de = 0.85; hieu = da('Phụ đề nhỏ hơn', 'Giảm cỡ phụ đề'); }
  else if (chuTo && (quaNho || !quaTo && /to|lớn|tăng/.test(s))) { r.co_chu = /hẳn|thật to|rất to|to nữa/.test(s) ? 1.5 : 1.25; hieu = da('Chữ to hơn', 'Tăng cỡ chữ'); }
  else if (chuTo) { r.co_chu = 0.8; hieu = da('Chữ nhỏ hơn', 'Giảm cỡ chữ'); }
  // ---- nhạc ----
  if (R(`${XOA}nhạc(?!\\s*(?:nền\\s+)?(?:to|nhỏ|nhẹ|lớn|bé))`).test(s)) { r.bo_nhac = true; hieu = da('Bỏ nhạc nền', 'Bỏ hẳn nhạc nền'); }
  else if (/nhạc/.test(s) && /(?:đổi|thay)\s+(?:bài|nhạc)|nhạc khác|bài khác/.test(s)) {
    const ids = (c.tongNhac || []).map(t => t[0]), tg = (TONG_NHAC.find(([re]) => re.test(s.replace(/đổi|thay|nhạc|bài/g, ''))) || [])[1];
    const chon = ids.includes(tg) ? tg : ids[0];
    if (chon) { r.doi_nhac = chon; hieu = da('Đổi nhạc', `Đổi sang nhạc tông ${((c.tongNhac || []).find(t => t[0] === chon) || [])[1] || chon}`); }
  } else if (/nhạc/.test(s) && (quaTo || !quaNho && R(`nhạc\\s+(?:nền\\s+)?(?:nhỏ|nhẹ|bé)${E}|giảm\\s+(?:âm lượng\\s+|tiếng\\s+)?nhạc`).test(s))) { r.am_luong_nhac = 0.06; hieu = da('Nhạc nhỏ', 'Nhạc nền nhỏ lại'); }
  else if (/nhạc/.test(s) && (quaNho || R(`nhạc\\s+(?:nền\\s+)?(?:to|lớn)${E}|tăng\\s+(?:âm lượng\\s+|tiếng\\s+)?nhạc`).test(s))) { r.am_luong_nhac = 0.4; hieu = da('Nhạc to', 'Nhạc nền to lên'); }
  else if (/nhạc/.test(s) && R(`nhạc\\s+(?:nền\\s+)?vừa${E}`).test(s)) { r.am_luong_nhac = 0.15; hieu = da('Nhạc vừa', 'Nhạc nền vừa phải'); }
  // ---- tốc độ, màu, chuyển cảnh, cắt ----
  if (R(`${B}(?:video|clip|tốc độ|chạy|phát)\\s+(?:nhanh|chậm)|tua\\s+(?:nhanh|chậm)|tăng tốc|giảm tốc|slow\\s*motion|quay chậm`).test(s)) {
    const nhanh = /nhanh|tăng tốc/.test(s); r.toc_do = nhanh ? 1.2 : 0.85; hieu = da(nhanh ? 'Video nhanh hơn' : 'Video chậm hơn', nhanh ? 'Tăng tốc cả video' : 'Làm chậm cả video');
  }
  if (/màu gốc|(?:bỏ|không|tắt)\s+(?:cần\s+)?(?:bộ\s+)?(?:lọc|filter)/.test(s)) { r.bo_loc = 'none'; hieu = da('Giữ màu gốc', 'Bỏ bộ lọc màu'); }
  else if (/lọc|filter|tông màu|chỉnh màu|màu\s+(?:ấm|lạnh|sáng|tối|cổ điển|vintage|tươi|phim|hàn|điện ảnh|đen trắng)/.test(s)) {
    const f = timTen(s.replace(/lọc|filter|tông màu|chỉnh màu|màu/g, ' '), c.filterNames, LOC_GOI);
    if (f) { r.bo_loc = f; hieu = da('Đổi bộ lọc màu', `Lọc màu ${f}`); }
  }
  if (/chuyển cảnh/.test(s) && r.chuyen_canh === 'giu') {
    const f = timTen(s.replace(/chuyển cảnh|kiểu|hiệu ứng/g, ' '), c.transNames);
    if (f) { r.chuyen_canh = f; hieu = da('Đổi chuyển cảnh', `Chuyển cảnh ${f}`); }
  }
  if (/(?:cắt|bỏ|xóa|xoá)\s+(?:đoạn\s+|chỗ\s+|phần\s+|hết\s+)?(?:thừa|lặng|khoảng lặng|ngập ngừng|vấp|à ờ|ậm ừ|lặp)|tiếng\s+(?:à|ờ|ừ)|^(?:các\s+)?(?:khoảng lặng|ậm ừ|à ờ|nói vấp|chỗ vấp)/.test(s)) { r.cat_thua = true; hieu = da('Cắt đoạn thừa', 'Nghe từng chữ, cắt khoảng lặng, tiếng à ờ, nói vấp'); }
  else if (/cắt|bỏ|xóa|xoá/.test(s)) {
    // "3 giây đầu clip 2", "2 giây cuối cảnh 3": đúng cảnh đó trên timeline (d.canh), không phải 3 giây đầu cả video
    // (lỗi trước 29/11/2026: cắt 0–3 giây cả video mà vẫn báo ✅; ghi chú của khách là lệnh số 1, cắt sai chỗ là sai lệnh)
    const kc = R(`${SO}\\s*(?:giây|s)${E}\\s+(đầu|cuối)\\s+(?:của\\s+)?(?:clip|cảnh|video|đoạn|phân cảnh)\\s*(?:số\\s+|thứ\\s+)?(\\d+)`).exec(s);
    const canh = kc && (d.canh || [])[+kc[3] - 1];
    if (kc && !canh) { bc.push({ yeu_cau: cap1(s).slice(0, 60), trang_thai: 'chua_lam_duoc', ghi_chu: `Video đang có ${(d.canh || []).length} cảnh, không có cảnh ${kc[3]}: ghi lại số cảnh cho đúng` }); return true; }
    const n = !canh && R(`${SO}\\s*(?:giây|s)\\s+(đầu|cuối)`).exec(s), tu = !canh && R(`(?:từ\\s+)?(?:giây\\s+(?:thứ\\s+)?)?${SO}\\s*(?:s|giây)?\\s*(?:đến|tới|-)\\s*(?:giây\\s+)?${SO}\\s*(?:s|giây)`).exec(s);
    const doan = canh ? (kc[2] === 'đầu' ? [+canh.tu, Math.min(+canh.den, +canh.tu + soCua(kc[1]))] : [Math.max(+canh.tu, +canh.den - soCua(kc[1])), +canh.den])
      : n ? (n[2] === 'đầu' ? [0, soCua(n[1])] : tong ? [Math.max(0, tong - soCua(n[1])), tong] : null) : tu ? [soCua(tu[1]), soCua(tu[2])]
      : /đoạn đầu|phần đầu/.test(s) ? [0, 3] : /đoạn cuối|phần cuối/.test(s) && tong ? [Math.max(0, tong - 3), tong] : null;
    if (doan && doan[1] > doan[0]) { r.cat_doan.push({ tu: +doan[0].toFixed(1), den: +doan[1].toFixed(1) }); hieu = da('Cắt đoạn', `Cắt giây ${+doan[0].toFixed(1)} đến ${+doan[1].toFixed(1)}`); }
  }
  // "giữ phụ đề", "vẫn để nhạc": không phải thao tác, chỉ dặn giữ nguyên ("giữ màu gốc" đã là bỏ lọc ở trên)
  if (!hieu && /^(?:nhưng\s+)?(?:giữ|vẫn để|vẫn giữ|vẫn có)\s/.test(s)) hieu = da(cap1(g).slice(0, 60), 'Giữ nguyên');
  return hieu;
}
/* Đọc ô yêu cầu sửa bằng luật: {r: mẫu sửa (mục chưa đụng tới = giữ nguyên), chua: [ý luật chưa hiểu]} */
export function docSua(text, du_an, catalog) {
  const r = SUA_MAC(), bc = [], chua = [], goc = String(text || '').trim();
  const y = goc.split(/\n+|[;!?]+(?=\s|$)|\.(?=\s|$)|,(?=\s)|\s+(?:và|rồi|xong|nhưng|với lại)\s+/i).map(s => s.trim()).filter(s => s.length > 2);
  for (const s of y) if (!motYSua(s, du_an || {}, catalog || {}, r, bc)) chua.push(s);
  // "bỏ hết chữ" mà không dặn giữ phụ đề thì bỏ cả phụ đề (như AI Claude edit)
  if (r.bo_het_chu && r.phu_de === 'giu' && !/giữ\s+(?:lại\s+)?phụ đề|vẫn\s+(?:để\s+|có\s+|giữ\s+)?phụ đề/i.test(goc)) { r.phu_de = 'bo'; const b = bc.find(x => x.yeu_cau === 'Bỏ hết chữ'); if (b) b.ghi_chu += ' và phụ đề'; }
  r.bao_cao = bc;
  return { r, chua };
}
// mẫu JSON của bước sửa (ai-edit.mjs) thêm trần độ dài chữ + trần số mục, để AI nhỏ không viết lan man
function tranChu(s, n) {
  if (Array.isArray(s)) return s.map(x => tranChu(x, n));
  if (!s || typeof s !== 'object') return s;
  const o = {};
  for (const [k, v] of Object.entries(s)) o[k] = k === 'description' ? v : tranChu(v, n);
  if (o.type === 'string' && !o.enum && !o.maxLength) o.maxLength = n;
  if (o.type === 'array' && o.maxItems == null) o.maxItems = 10;
  return o;
}
async function lapSua(layMay, { sch }, q, say) {
  const d = q.du_an || {}, c = q.catalog || {}, { r, chua } = docSua(q.yeu_cau, d, c);
  if (!chua.length) { say(`📝 ${TEN_AI} hiểu hết yêu cầu, không cần bật AI`); return r; }
  const chu = (d.chu || []).filter(x => x.vai !== 'caption'), ids = new Set(chu.map(x => x.i)), tA = chua.join(' ').toLowerCase(), dung = [];
  let ai = null, loi = '';
  try {
    const may = await layMay();
    say(`🧠 ${TEN_AI} đọc ${chua.length} ý máy chưa tự hiểu…`);
    ai = (await AiMay.hoi(may, { he: 'Bạn đổi yêu cầu sửa video của khách (tiếng Việt) thành thao tác Studio. Chỉ làm đúng ý khách nói, không tự thêm thao tác khác.', nhiet: 0.1, toiDa: 900,
      nguoi: [`Khách muốn sửa video đang có. Các ý cần làm: ${chua.map((s, k) => `${k + 1}) "${s}"`).join('; ')}.`, `Video dài ${d.tong || '?'} giây.`,
        `Chữ trên video ([i] vai "nội dung" giây): ${chu.slice(0, 30).map(x => `[${x.i}] ${x.vai} "${x.chu}" ${x.tu}–${x.den}s`).join('; ') || 'không có'}.`,
        'Chỉ điền mục đúng với các ý trên, mục khác để mặc định: che, chu_them, xoa_chu, sua_chu, cat_doan rỗng; phu_de, bo_loc, chuyen_canh, doi_nhac, khung = "giu"; am_luong_nhac -1; co_chu, co_phu_de, toc_do 1; cat_thua và các mục bo_… false.',
        'Thêm chữ = chu_them (giây trên video, số âm = tính từ cuối, ket_thuc 0 = tới hết); xóa chữ = xoa_chu (số [i]); sửa chữ / đổi màu chữ = sua_chu (số [i], chữ mới hoặc "", màu #RRGGBB hoặc ""); cắt đoạn theo giây = cat_doan. ' +
        'bao_cao: trả lời từng ý (da_lam / chua_lam_duoc + 1 câu).',
        `Bộ lọc = ${String(c.filterNames || '').slice(0, 600)}. Chuyển cảnh = ${String(c.transNames || '').slice(0, 400)}. Tông nhạc = ${(c.tongNhac || []).map(t => t.join('=')).join(', ') || 'không có'}.`].join('\n'),
      schema: tranChu(sch, 120) })).o;
  } catch (e) { loi = e.message; say(`⚠ ${TEN_AI} chưa đọc được các ý còn lại: ${e.message}`); }
  if (ai) {
    // mục AI đọc ra chỉ nhận khi các ý chưa hiểu có nhắc chữ liên quan (AI nhỏ hay tự thêm thao tác); "bỏ hết chữ / nhạc / hiệu ứng" chỉ theo luật, không theo AI
    const nhan = (k, re, ok) => { if (ai[k] !== undefined && re.test(tA) && ok(ai[k])) { r[k] = ai[k]; dung.push(k); } };
    nhan('khung', /ngang|dọc|vuông|khung|you ?tube|tik ?tok|reel|short|tỉ lệ/, v => v !== 'giu' && r.khung === 'giu');
    nhan('phu_de', /phụ đề|sub/, v => v === 'bo');
    nhan('am_luong_nhac', /nhạc|âm lượng/, v => v >= 0 && v <= 1 && r.am_luong_nhac < 0);
    nhan('bo_loc', /lọc|filter|màu/, v => v !== 'giu' && r.bo_loc === 'giu');
    nhan('chuyen_canh', /chuyển/, v => v !== 'giu' && r.chuyen_canh === 'giu');
    nhan('co_chu', /chữ|cỡ/, v => v > 0.5 && v < 2 && v !== 1 && r.co_chu === 1);
    nhan('co_phu_de', /phụ đề|sub/, v => v > 0.5 && v < 2 && v !== 1 && r.co_phu_de === 1);
    nhan('doi_nhac', /nhạc|bài/, v => v !== 'giu' && r.doi_nhac === 'giu');
    nhan('toc_do', /nhanh|chậm|tốc|tua/, v => v >= 0.5 && v <= 2 && v !== 1 && r.toc_do === 1);
    nhan('cat_thua', /thừa|lặng|vấp|à|ờ|ừ|lặp|ngập/, v => v === true);
    const tong = +d.tong || 0, tu = s => String(s || '').toLowerCase().match(/[\p{L}\d]+/gu) || [];
    const cd = /cắt|bỏ|xóa|xoá/.test(tA) ? (ai.cat_doan || []).filter(x => x && +x.den > +x.tu && +x.tu >= 0 && (!tong || +x.den <= tong + 0.5)) : [];
    const xc = /xóa|xoá|bỏ|gỡ|ẩn/.test(tA) ? (ai.xoa_chu || []).filter(i => ids.has(i) && !r.xoa_chu.includes(i)) : [];
    const sc = /sửa|đổi|thay|màu/.test(tA) ? (ai.sua_chu || []).filter(x => x && ids.has(x.i) && (String(x.noi_dung || '').trim() || /^#[0-9a-f]{6}$/i.test(x.mau)))
      .map(x => ({ i: x.i, noi_dung: String(x.noi_dung || '').trim().slice(0, 40), mau: /^#[0-9a-f]{6}$/i.test(x.mau) ? x.mau : '' })) : [];
    const ct = /thêm|chèn|ghi|in|hiện/.test(tA) ? (ai.chu_them || []).filter(x => { const w = tu(x && x.noi_dung); return w.length && w.filter(z => tA.includes(z)).length / w.length >= 0.6; }) : [];
    if (cd.length) { r.cat_doan.push(...cd.map(x => ({ tu: +x.tu, den: +x.den }))); dung.push('cat_doan'); }
    if (xc.length) { r.xoa_chu.push(...xc); dung.push('xoa_chu'); }
    if (sc.length) { r.sua_chu.push(...sc); dung.push('sua_chu'); }
    if (ct.length) { r.chu_them.push(...ct.slice(0, 4).map(x => ({ noi_dung: String(x.noi_dung).trim().slice(0, 40), bat_dau: +x.bat_dau || 0, ket_thuc: +x.ket_thuc || 0, vi_tri: ['tren', 'giua', 'duoi'].includes(x.vi_tri) ? x.vi_tri : 'tren', mau: /^#[0-9a-f]{6}$/i.test(x.mau) ? x.mau : '#FFFFFF' }))); dung.push('chu_them'); }
  }
  // báo từng ý luật chưa hiểu: AI có làm được gì thì lấy lời báo của AI (đã soát), không thì nói thật là chưa làm được
  const bcAi = dung.length ? (ai.bao_cao || []).filter(b => b && b.yeu_cau && !CJK.test(b.yeu_cau + b.ghi_chu)).slice(0, chua.length) : [];
  r.bao_cao.push(...(bcAi.length ? bcAi.map(b => ({ yeu_cau: String(b.yeu_cau).slice(0, 80), trang_thai: ['da_lam', 'mot_phan', 'chua_lam_duoc'].includes(b.trang_thai) ? b.trang_thai : 'mot_phan', ghi_chu: String(b.ghi_chu || '').slice(0, 160) }))
    : chua.map(s => ({ yeu_cau: cap1(s).slice(0, 80), trang_thai: 'chua_lam_duoc', ghi_chu: loi ? `Máy chưa bật được AI (${loi.slice(0, 80)}) nên chưa làm ý này` : `${TEN_AI} chưa hiểu ý này: ghi rõ hơn (vd "bỏ chữ giá", "thêm chữ "Sale" ở 3 giây đầu") hoặc dùng 🔥 AI Claude edit` }))));
  return r;
}
