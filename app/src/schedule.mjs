// Lịch đăng: tìm GIỜ VÀNG của từng kênh và xếp khung giờ kế tiếp (có khoảng cách giữa các bài, giới hạn số bài mỗi ngày).
import { caiDat } from './config.mjs';
import * as KENH from './channels.mjs';
import { ntCua } from './profiles.mjs';

const NGAY = 86400000;
const PHUT = 60000;

// Khung giờ phổ biến ở Việt Nam (kinh nghiệm chung: trưa nghỉ ăn, chiều tan làm, tối trước khi ngủ).
// Chỉ dùng làm điểm xuất phát khi kênh chưa đủ video để tự rút ra giờ vàng riêng. Điểm 0..1 theo giờ trong ngày.
export const PHO_BIEN = {
  tiktok: {
    6: 0.4,
    7: 0.55,
    8: 0.4,
    11: 0.6,
    12: 0.78,
    13: 0.5,
    17: 0.55,
    18: 0.72,
    19: 0.9,
    20: 1,
    21: 0.95,
    22: 0.65,
    23: 0.35,
  },
  facebook: {
    6: 0.35,
    7: 0.52,
    8: 0.5,
    11: 0.65,
    12: 0.8,
    13: 0.55,
    17: 0.5,
    18: 0.62,
    19: 0.85,
    20: 1,
    21: 0.9,
    22: 0.5,
  },
  // Shopee: người mua lướt sàn nhiều nhất giờ nghỉ trưa và tối 20-22h (giờ chốt đơn, săn mã)
  shopee: {
    8: 0.4,
    9: 0.5,
    10: 0.5,
    11: 0.7,
    12: 0.85,
    13: 0.6,
    17: 0.45,
    18: 0.55,
    19: 0.75,
    20: 0.95,
    21: 1,
    22: 0.85,
    23: 0.45,
  },
  youtube: {
    9: 0.35,
    10: 0.4,
    11: 0.55,
    12: 0.66,
    14: 0.4,
    15: 0.45,
    16: 0.56,
    17: 0.7,
    18: 0.86,
    19: 0.95,
    20: 1,
    21: 0.85,
    22: 0.5,
  },
};

const tb = (m) => (m.length ? m.reduce((a, b) => a + b, 0) / m.length : 0);
const lech = (m) => {
  const t = tb(m);
  return Math.sqrt(tb(m.map((x) => (x - t) ** 2)));
};

// "11:30, 19h, 21:00" -> [690, 1140, 1260] (phút trong ngày)
export function docGio(chu) {
  const out = [];
  for (const m of String(chu || '').matchAll(/(\d{1,2})\s*(?:[:hg.]\s*(\d{1,2}))?/gi)) {
    const g = Number(m[1]);
    const p = Number(m[2] || 0);
    if (g <= 23 && p <= 59 && !out.includes(g * 60 + p)) out.push(g * 60 + p);
  }
  return out.sort((a, b) => a - b);
}
export const gioChu = (phut) =>
  `${String(Math.floor(phut / 60)).padStart(2, '0')}:${String(phut % 60).padStart(2, '0')}`;

// Rút giờ vàng từ các video đã đăng của kênh: [{ luc, xem, thich, binh_luan }]
// Cách tính: so mỗi video với mặt bằng chung của kênh, gom theo giờ đăng (có làm mượt sang giờ kề),
// giờ nào ít video thì kéo về khung giờ phổ biến để khỏi kết luận vội.
export function tinhGioVang(nt, dsVao = [], bayGio = Date.now()) {
  const nen = Array.from({ length: 24 }, (_, h) => PHO_BIEN[nt]?.[h] ?? 0.12);
  // Bỏ video mới đăng dưới 2 ngày (chưa chạy hết lượt xem) và video quá cũ
  const ds = dsVao
    .filter((v) => v.luc && bayGio - v.luc > 2 * NGAY && bayGio - v.luc < 270 * NGAY)
    .sort((a, b) => b.luc - a.luc)
    .slice(0, 80);
  let diem = nen;
  let nguon = 'pho-bien';
  const dem = Array(24).fill(0);
  if (ds.length >= 6) {
    const coXem = ds.some((v) => v.xem > 0);
    const p = ds.map((v) =>
      Math.log10(1 + (coXem ? v.xem : (v.thich || 0) + 2 * (v.binh_luan || 0))),
    );
    const tbKenh = tb(p);
    const lechKenh = lech(p);
    if (lechKenh > 0.02) {
      const tong = Array(24).fill(0);
      const nang = Array(24).fill(0);
      ds.forEach((v, i) => {
        const h = new Date(v.luc).getHours();
        dem[h]++;
        const z = (p[i] - tbKenh) / lechKenh;
        // Giờ kề nhau thường giống nhau: kết quả của 1 giờ lan sang 3 giờ hai bên (càng xa càng nhẹ).
        // Nhờ vậy giờ chưa từng đăng nằm sát giờ đang kém sẽ không được xếp trên giờ đã đăng và chạy ổn.
        for (const [dh, w] of [
          [0, 1],
          [-1, 0.6],
          [1, 0.6],
          [-2, 0.3],
          [2, 0.3],
          [-3, 0.1],
          [3, 0.1],
        ]) {
          const k = (h + dh + 24) % 24;
          tong[k] += w * z;
          nang[k] += w;
        }
      });
      const tbNen = tb(nen);
      const lechNen = lech(nen) || 1;
      const K = 2.5; // sức kéo về khung giờ phổ biến: giờ có dưới ~3 video thì chưa tin hẳn số liệu kênh
      diem = nen.map((n, h) => (tong[h] + K * 0.8 * ((n - tbNen) / lechNen)) / (nang[h] + K));
      nguon = 'kenh';
    }
  }
  // Đêm khuya (0-4 giờ) chỉ tính khi kênh thật sự có đăng giờ đó
  const xet = diem.map((d, h) => ({ h, d })).filter((x) => x.h >= 5 || dem[x.h] >= 3);
  const lon = Math.max(...xet.map((x) => x.d));
  const nho = Math.min(...xet.map((x) => x.d));
  const chuan = (d) => (lon > nho ? (d - nho) / (lon - nho) : 0.5);
  const gio = [];
  for (const x of [...xet].sort((a, b) => b.d - a.d)) {
    // Các giờ vàng cách nhau ít nhất 2 tiếng
    if (gio.some((g) => Math.min(Math.abs(g.h - x.h), 24 - Math.abs(g.h - x.h)) < 2)) continue;
    // Đã có 3 giờ rồi thì giờ nào điểm quá thấp không gọi là giờ vàng nữa
    if (gio.length >= 3 && chuan(x.d) < 0.2) break;
    gio.push({
      h: x.h,
      phut: x.h * 60,
      diem: Number(chuan(x.d).toFixed(2)),
      so: dem[x.h],
    });
    if (gio.length >= 6) break;
  }
  return {
    nguon,
    so_video: ds.length,
    gio: gio.map(({ phut, diem: d, so: s }) => ({
      phut,
      gio: gioChu(phut),
      diem: d,
      so: s,
    })),
    bang: diem.map((d, h) =>
      h >= 5 || dem[h] >= 3 ? Number(Math.max(0, Math.min(1, chuan(d))).toFixed(2)) : 0,
    ),
  };
}

// Giờ vàng đang dùng của 1 KÊNH (mã kênh): giờ tự nhập trong Cài đặt (theo nền tảng) > số liệu của chính kênh > khung giờ phổ biến
export function gioVang(kid) {
  const nt = ntCua(kid);
  const cd = caiDat().lich;
  const tuChon = docGio(cd.tu_chon?.[nt]);
  const k = KENH.duLieu(kid);
  const tinh = tinhGioVang(nt, k?.ds || []);
  const chung = {
    ket_noi: KENH.daKetNoi(kid),
    xem_luc: k?.luc || 0,
    loi_kenh: k?.loi || '',
    can_quyen: Boolean(k?.can_quyen),
  };
  if (tuChon.length)
    return {
      ...tinh,
      ...chung,
      nguon: 'tu-chon',
      gio: tuChon.map((phut) => ({ phut, gio: gioChu(phut), diem: 1, so: 0 })),
    };
  return { ...tinh, ...chung };
}

// Giờ vàng chung cho nhiều nền tảng (khi chọn đăng cùng lúc)
export function gioVangChung(cacNt) {
  const cac = cacNt.map(gioVang);
  const bang = Array.from({ length: 24 }, (_, h) => tb(cac.map((c) => c.bang[h])));
  const gio = [];
  for (const x of bang.map((d, h) => ({ h, d })).sort((a, b) => b.d - a.d)) {
    if (x.d <= 0 || gio.some((g) => Math.min(Math.abs(g - x.h), 24 - Math.abs(g - x.h)) < 2))
      continue;
    gio.push(x.h);
    if (gio.length >= 6) break;
  }
  return gio.map((h) => h * 60);
}

function khungTrongNgay(nt, khungRieng) {
  const cd = caiDat().lich;
  const toiDa = Math.max(1, Math.min(24, Number(cd.toi_da_ngay) || 3));
  if (cd.kieu === 'cach-deu') {
    const a = docGio(cd.gio_tu)[0] ?? 420;
    const b = Math.max(a, docGio(cd.gio_den)[0] ?? 1320);
    const buoc = Math.max(5, Number(cd.cach_phut) || 120);
    const out = [];
    for (let m = a; m <= b; m += buoc) out.push(m);
    return out;
  }
  const ds = khungRieng || gioVang(nt).gio.map((g) => g.phut);
  return ds.slice(0, toiDa).sort((x, y) => x - y);
}

// Giờ đăng "lẻ" cho tự nhiên (12:07, 19:43... không tròn 12:00): lệch 3-47 phút vẫn nằm trong đúng giờ vàng đó,
// phút không chia hết cho 5. Cố định theo (kênh, ngày, khung) nên xem trước và lúc hẹn thật ra cùng 1 giờ.
function phutLe(nt, dauNgay, m) {
  let h = 2166136261;
  for (const c of `${nt}|${dauNgay}|${m}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 16;
  let p = 3 + ((h >>> 0) % 45);
  if (p % 5 === 0) p += (h >>> 8) % 2 ? 1 : -1;
  return p;
}

// Khung giờ kế tiếp cho 1 nền tảng.
//   ban: các mốc (mili giây) nền tảng này đã có bài hoặc đã hẹn
//   cho: phải sau lúc này ít nhất bấy nhiêu phút
export function khungKe(nt, { tu = Date.now(), ban = [], cho = 5, khungRieng = null } = {}) {
  const cd = caiDat().lich;
  const cach = Math.max(5, Number(cd.cach_phut) || 120) * PHUT;
  const toiDa = Math.max(1, Math.min(24, Number(cd.toi_da_ngay) || 3));
  const somNhat = tu + cho * PHUT;
  const khung = khungTrongNgay(nt, khungRieng);
  const d0 = new Date(tu);
  for (let i = 0; i < 120 && khung.length; i++) {
    const dauNgay = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i).getTime();
    if (ban.filter((t) => t >= dauNgay && t < dauNgay + NGAY).length >= toiDa) continue;
    for (const m of khung) {
      // Phút lẻ của khung; sát bài khác quá thì dời muộn hơn trong cùng giờ vàng đó (vẫn phút lẻ) chứ không bỏ khung
      const p0 = phutLe(nt, dauNgay, m);
      for (let p = p0; p <= 58; p++) {
        if (p % 5 === 0) continue;
        const t = dauNgay + (m + p) * PHUT;
        if (t < somNhat) continue;
        if (ban.some((x) => Math.abs(x - t) < cach)) continue;
        return t;
      }
    }
  }
  return somNhat;
}

export function khungKeChung(cacNt, o = {}) {
  return khungKe(cacNt[0], {
    ...o,
    khungRieng: caiDat().lich.kieu === 'cach-deu' ? null : gioVangChung(cacNt),
  });
}

// Vài khung giờ vàng sắp tới để người dùng bấm chọn nhanh
export function goiYKhung(nt, { ban = [], soLuong = 4, cho = 5 } = {}) {
  const out = [];
  const dung = [...ban];
  for (let i = 0; i < soLuong; i++) {
    const t = khungKe(nt, { ban: dung, cho });
    if (out.includes(t)) break;
    out.push(t);
    dung.push(t);
  }
  return out;
}
