// Thư viện mẫu ảnh bìa: đọc src/cover-templates.json, đoán ngành của shop / video, chọn 3 mẫu khác nhau ngẫu nhiên
// theo ngành + loại chữ (câu hook / giá / mẹo / review / top / trước-sau), ưu tiên mẫu ★, bỏ mẫu bị ẩn,
// nhớ 20 mẫu gần nhất mỗi hồ sơ shop để không lặp liền.
import fs from 'node:fs';
import path from 'node:path';
import { GOC, DU_LIEU, docJson, ghiJson } from './config.mjs';

let TV = null;
// Bộ mẫu CHUẨN (, dựng ở cover-design.mjs htmlChuan): 3 bố cục × 2 màu nhấn. Tự chọn luôn lấy bộ này trước;
// mẫu cũ chỉ vào khi chủ shop đã ★ yêu thích.
const MAU_CHUAN = [];
// : 15 bố cục (trùng danh sách BO_CUC_CHUAN ở cover-design.mjs), mẫu cũ không còn tự chọn / không hiện trong thư viện
const BO_CHUAN = [
  ['chuan-tron', 'Tem tròn vàng'],
  ['chuan-nhan', 'Nhãn góc phải'],
  ['chuan-thanh', 'Thanh trên chữ'],
  ['chuan-sao', 'Sao nổ vàng'],
  ['chuan-trai', 'Chữ căn trái'],
  ['chuan-hop', 'Từ khóa hộp vàng'],
  ['chuan-goc', 'Dải chéo góc'],
  ['chuan-the', 'Thẻ tối viền vàng'],
  ['chuan-gach', 'Gạch dưới từ khóa'],
  ['chuan-bong', 'Bong bóng lời nói'],
  ['chuan-vien', 'Khung viền vàng'],
  ['chuan-dam', 'Chữ nổi khối'],
  ['chuan-vuong', 'Tem vuông con dấu'],
  ['chuan-duoi', 'Nhãn dưới chữ'],
  ['chuan-ke', 'Nhãn giữa 2 vạch'],
];
for (const [bo, ten] of BO_CHUAN) {
  for (const [ma, mau, tm] of [
    ['do', '#FF3B30', 'đỏ'],
    ['cam', '#ff5a36', 'cam'],
  ]) {
    MAU_CHUAN.push({
      id: `${bo}-${ma}`,
      ten: `Chuẩn · ${ten} · ${tm}`,
      nganh: [],
      loai: ['hook', 'meo', 'review', 'top', 'gia', 'truoc-sau'],
      bo_cuc: bo,
      phong: 'bevn',
      phong_phu: 'bevn',
      mau: { a: mau, b: '#FFD400', c: '#111111', d: '#000000' },
      hoa: true,
      vien: 'day',
      bong: 'cung',
      nen: 'toi',
      nghieng: 0,
      nhan: '',
      sticker: '',
      chuan: true,
      thu_nhan: ma === 'do' ? 0 : 1,
    });
  }
}
export function thuVien() {
  if (!TV) {
    TV = JSON.parse(fs.readFileSync(path.join(GOC, 'src', 'cover-templates.json'), 'utf8'));
    TV.mau = [...MAU_CHUAN, ...TV.mau.map((m) => ({ ...m, cu: true }))];
  }
  return TV;
}
const FILE_TT = () => path.join(DU_LIEU, 'thu-vien-bia.json');
export function trangThai() {
  const t = docJson(FILE_TT(), {});
  return {
    yeu: Array.isArray(t.yeu) ? t.yeu : [],
    an: Array.isArray(t.an) ? t.an : [],
    gan_day: t.gan_day && typeof t.gan_day === 'object' ? t.gan_day : {},
  };
}
function ghiTT(t) {
  ghiJson(FILE_TT(), t);
}

// ★ yêu thích / ẩn 1 mẫu
export function danhDau(id, o = {}) {
  if (!thuVien().mau.some((m) => m.id === id)) throw new Error('Không có mẫu này');
  const t = trangThai();
  const dat = (ds, bat) => {
    const s = new Set(ds);
    if (bat) s.add(id);
    else s.delete(id);
    return [...s];
  };
  if (typeof o.yeu === 'boolean') {
    t.yeu = dat(t.yeu, o.yeu);
    if (o.yeu) t.an = dat(t.an, false);
  }
  if (typeof o.an === 'boolean') {
    t.an = dat(t.an, o.an);
    if (o.an) t.yeu = dat(t.yeu, false);
  }
  ghiTT(t);
  return { yeu: t.yeu.includes(id), an: t.an.includes(id) };
}

// ---------- Đoán ngành từ chữ (ngành hàng hồ sơ shop, ngành AI phân tích, tên sản phẩm) ----------
const boDau = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');
const TU_NGANH = {
  'nong-nghiep':
    'nong nghiep|chan nuoi|ap trung|may ap|trung ga|trung vit|ga ta|ga con|vit|heo|lon|bo sua|ca giong|nuoi ca|nuoi tom|tom giong|phan bon|hat giong|cay giong|vuon|trang trai|gia cam|thuc an chan nuoi|thu y',
  'my-pham':
    'my pham|skincare|son moi|son li|son duong|duong moi|son kem|mat na|kem nen|tay trang|kem duong|kem chong nang|serum|duong da|trang diem|nuoc hoa|sua rua mat|toner|tri mun',
  'thoi-trang':
    'thoi trang|quan ao|vay|dam|ao thun|ao so mi|quan jean|giay|dep|tui xach|local brand|do bo|outfit',
  'do-an':
    'do an|mon an|an vat|thuc pham|nau an|cong thuc|com|bun|pho|lau|nuong|hai san|trai cay|dac san|banh trang|kho ga|cha|nem',
  'gia-dung':
    'gia dung|do dung|nha bep|noi chien|noi com|chao|may xay|may loc|ve sinh|lau nha|do nha|tien ich',
  'dien-tu':
    'dien tu|cong nghe|dien thoai|laptop|may tinh|tai nghe|loa|sac du phong|cap sac|camera|smartwatch|dong ho thong minh|phu kien dien thoai|game',
  'me-be': 'me be|em be|tre em|tre so sinh|so sinh|bim|ta dan|sua bot|do choi|me bim|ban cho be',
  tpcn: 'thuc pham chuc nang|tpcn|vitamin|suc khoe|collagen|giam can|dinh duong|thao duoc|yen sao|dong y|tang can|xuong khop',
  'noi-that': 'noi that|sofa|ban ghe|giuong|tu quan ao|ke|decor|trang tri nha|den trang tri|rem',
  xe: 'xe may|o to|oto|xe hoi|phu tung|do xe|nhot|lop xe|mu bao hiem|xe dien',
  spa: 'spa|tham my|lam dep|massage|goi dau|nail|noi mi|phun xam|triet long|cham soc da',
  cafe: 'cafe|ca phe|tra sua|do uong|quan nuoc|tra chanh|sinh to|nuoc ep|banh ngot|tiem banh',
  'trang-suc':
    'trang suc|nhan|day chuyen|bong tai|vong tay|lac|bac|vang|kim cuong|dong ho|phu kien|kinh mat',
  'thu-cung': 'thu cung|cho meo|cho con|meo con|pet|boss|thuc an cho|cat ve sinh|sen',
  'giao-duc':
    'giao duc|khoa hoc|hoc online|tieng anh|ngoai ngu|luyen thi|ky nang|gia su|day hoc|sach',
  bds: 'bat dong san|nha dat|can ho|chung cu|dat nen|nha pho|cho thue nha|ban nha|mua nha',
  'du-lich': 'du lich|tour|khach san|homestay|resort|ve may bay|check in|phuot|lich trinh',
};
const RE_NGANH = Object.fromEntries(
  Object.entries(TU_NGANH).map(([k, v]) => [k, new RegExp(`(^|[^a-z])(${v})(?=$|[^a-z])`, 'g')]),
);
export function nganhCua(...chu) {
  const s = boDau(chu.filter(Boolean).join(' . '));
  if (!s.trim()) return '';
  let tot = '';
  let diem = 0;
  for (const [k, re] of Object.entries(RE_NGANH)) {
    const n = (s.match(re) || []).length;
    if (n > diem) {
      diem = n;
      tot = k;
    }
  }
  return tot;
}

// ---------- Loại chữ ảnh bìa ----------
export function loaiCua(c) {
  const s = boDau(`${c?.to || ''} ${c?.nho || ''}`);
  if (
    /\d[\d.,]*\s?(k|d|nghin|ngan|tr|trieu)\b|\d+\s?%|\bgia\b|\bsale\b|giam gia|khuyen mai|\bre\b|mua 1 tang 1|freeship/.test(
      s,
    )
  )
    return 'gia';
  if (/truoc\b.*\bsau\b|truoc va sau|truoc - sau|sau khi dung|bien hoa/.test(s)) return 'truoc-sau';
  if (/\btop\s?\d|\b\d+\s(cach|meo|ly do|buoc|dieu|mon|loai|kieu|sai lam)/.test(s)) return 'top';
  if (/review|danh gia|trai nghiem|dung thu|test|co dang|dang tien|that khong|so sanh/.test(s))
    return 'review';
  if (/meo|cach|bi quyet|huong dan|kinh nghiem|luu y|dung quen/.test(s)) return 'meo';
  return 'hook';
}
// Bố cục chỉ hợp khi chữ đúng loại (tem giá cần có giá, "Top" cần có số, trước-sau cần ý trước/sau)
const CHI_KHI = {
  'gia-sale': ['gia'],
  'truoc-sau': ['truoc-sau'],
  'top-so': ['top'],
};

// Chọn n mẫu khác nhau (khác bố cục + khác phông). cau: [{to, nho}] (mẫu thứ i hợp với câu thứ i); boQua: id đang dùng (bấm "Làm mẫu khác")
export function chonMau({
  hoSo = '',
  nganh = '',
  cau = [],
  n = 3,
  boQua = [],
  ngauNhien = Math.random,
} = {}) {
  const tv = thuVien();
  const tt = trangThai();
  const an = new Set(tt.an);
  const yeu = new Set(tt.yeu);
  const ganDay = (tt.gan_day[hoSo] || []).slice(-20);
  const tranh = new Set([...ganDay, ...boQua]);
  // Kho mẫu: đúng ngành + mẫu chung; chưa rõ ngành thì lấy hết
  const kho = tv.mau.filter(
    (m) => !an.has(m.id) && (!nganh || !m.nganh.length || m.nganh.includes(nganh)),
  );
  // : mẫu Đề xuất và 2 mẫu sau luôn là bộ CHUẨN (mỗi mẫu 1 bố cục khác nhau, đổi màu khi bấm làm mẫu khác).
  // Chủ shop có ★ mẫu cũ thì mẫu thứ 3 lấy 1 mẫu ★ đó.
  // : chỉ dùng bộ CHUẨN (15 bố cục × 2 màu). Bốc ngẫu nhiên n bố cục khác nhau, tránh bố cục shop vừa dùng
  // ở các video gần đây (và mẫu đang hiện khi bấm "Làm mẫu khác") để video liền nhau không trùng kiểu.
  const chuan = tv.mau.filter((m) => m.chuan && !an.has(m.id));
  if (chuan.length) {
    const boCua = (id) => (tv.mau.find((m) => m.id === id) || {}).bo_cuc;
    const boTranh = new Set([...ganDay.slice(-12), ...boQua].map(boCua).filter(Boolean));
    const tatCaBo = [...new Set(chuan.map((m) => m.bo_cuc))];
    // Xáo: bố cục chưa dùng gần đây trước, rồi tới bố cục dùng lâu nhất
    const xao = (ds) =>
      ds
        .map((x) => [ngauNhien(), x])
        .sort((a, b) => a[0] - b[0])
        .map((x) => x[1]);
    const cuNhat = (bo) => {
      let k = -1;
      ganDay.forEach((id, i) => {
        if (boCua(id) === bo) k = i;
      });
      return k;
    };
    const thuTu = [
      ...xao(tatCaBo.filter((b) => !boTranh.has(b))),
      ...xao(tatCaBo.filter((b) => boTranh.has(b))).sort((a, b) => cuNhat(a) - cuNhat(b)),
    ];
    const ra = thuTu.slice(0, n).map((bo) => {
      const ds = chuan.filter((m) => m.bo_cuc === bo);
      return ds[Math.floor(ngauNhien() * ds.length)];
    });
    if (ra.length) return ra;
  }
  const chon = [];
  for (let i = 0; i < n; i++) {
    const loai = loaiCua(cau[i] || cau[0] || {});
    const ung = (boTranh) =>
      kho.filter(
        (m) =>
          !chon.some((x) => x.id === m.id || x.bo_cuc === m.bo_cuc || x.phong === m.phong) &&
          (!boTranh || !tranh.has(m.id)) &&
          (!CHI_KHI[m.bo_cuc] || CHI_KHI[m.bo_cuc].includes(loai)),
      );
    let ds = ung(true);
    // Hết mẫu chưa dùng gần đây: lấy mẫu dùng lâu nhất trước
    if (!ds.length) {
      ds = ung(false);
      const cu = (id) => {
        const k = ganDay.indexOf(id);
        return k < 0 ? -1 : k;
      };
      const it = Math.min(...ds.map((m) => cu(m.id)));
      ds = ds.filter((m) => cu(m.id) === it);
    }
    if (!ds.length) break;
    const can = ds.map(
      (m) =>
        (yeu.has(m.id) ? 3 : 1) *
        (m.loai.includes(loai) ? 2.5 : 1) *
        (nganh && m.nganh[0] === nganh ? 1.6 : m.nganh.length ? 1.2 : 1),
    );
    let r = ngauNhien() * can.reduce((a, b) => a + b, 0);
    let k = 0;
    while (k < ds.length - 1 && (r -= can[k]) > 0) k++;
    chon.push(ds[k]);
  }
  return chon;
}
// Ghi nhớ mẫu vừa dùng cho hồ sơ (giữ 20 mẫu gần nhất)
export function nhoDaDung(hoSo, ids) {
  const t = trangThai();
  const ds = (t.gan_day[hoSo] || []).filter((x) => !ids.includes(x));
  t.gan_day[hoSo] = [...ds, ...ids].slice(-20);
  ghiTT(t);
}
export const layMau = (id) => thuVien().mau.find((m) => m.id === id) || null;
