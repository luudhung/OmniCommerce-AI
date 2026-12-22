// 🩺 Khám kênh: chấm sức khỏe từng kênh shop đang vận hành + "Lời khuyên hôm nay" (AI viết mỗi ngày 3-5 việc cụ thể).
// Dữ liệu: các video đã đăng qua LUU DINH HUNG và lượt xem phần mềm đọc ngầm (src/views.mjs). Không mở thêm trình duyệt nào.
import path from 'node:path';
import { DU_LIEU, docJson, ghiJson } from './config.mjs';
import * as HS from './profiles.mjs';
import * as AI from './ai.mjs';
import * as LICH from './schedule.mjs';
import * as V from './jobs.mjs';
import * as KB from './video-scripts.mjs';
import * as BDT from './notifications.mjs';

const NGAY = 864e5;
const TEN_NT = {
  tiktok: 'TikTok',
  facebook: 'Facebook',
  youtube: 'YouTube',
  shopee: 'Shopee',
};
const FILE = path.join(DU_LIEU, 'kham-kenh.json');
const DL = docJson(FILE, {}); // { [hoSoId]: { ngay, luc, loi_khuyen: [...], tu_ai, da_bao } , _bao: { bat } }
const ngayNay = (t = Date.now()) =>
  new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const gioChu = (h) => String(h).padStart(2, '0') + ':00';
const chuoi = (s, n = 300) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);

// lượt xem tăng trong ms gần nhất, từ các điểm đã đọc
function tang(x, ms) {
  const l = x?.lich || [];
  if (!l.length || x.luot == null) return null;
  const moc = Date.now() - ms;
  let goc = l[0];
  for (const p of l) if (p[0] <= moc) goc = p;
  return Math.max(0, x.luot - goc[1]);
}
const tb = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);

// Video đã đăng của 1 kênh
function videoKenh(hsId, kid, nt) {
  const ra = [];
  for (const j of V.dsViec()) {
    if (j.ho_so !== hsId) continue;
    const d = j.dang?.[kid];
    if (!d || d.trang_thai !== 'xong') continue;
    const nd = j.noi_dung?.[nt] || j.noi_dung || {};
    ra.push({
      id: j.id,
      luc: d.luc || j.tao_luc || 0,
      luot: d.xem?.luot ?? null,
      tim: d.xem?.tim ?? null,
      tang24: tang(d.xem, NGAY),
      link: d.link || '',
      tieu_de: chuoi(nd.tieu_de || j.noi_dung?.tieu_de || j.ten || j.ten_goc, 140),
      hook: chuoi(nd.hook || j.noi_dung?.hook, 160),
    });
  }
  return ra.sort((a, b) => b.luc - a.luc);
}

export function khamMot(hs, k) {
  const nt = k.nt || String(k.id).split('-')[0];
  const ds = videoKenh(hs.id, k.id, nt);
  const bay = Date.now();
  const d7 = ds.filter((v) => bay - v.luc < 7 * NGAY);
  const d28 = ds.filter((v) => bay - v.luc < 28 * NGAY);
  const coXem = d28.filter((v) => v.luot != null);
  const xemTb = tb(coXem.map((v) => v.luot));
  const sx = [...coXem].sort((a, b) => b.luot - a.luot);
  // xu hướng: view trung bình video 7 ngày gần đây so với video 8-28 ngày
  const moi = tb(coXem.filter((v) => bay - v.luc < 7 * NGAY).map((v) => v.luot));
  const cu = tb(coXem.filter((v) => bay - v.luc >= 7 * NGAY).map((v) => v.luot));
  const xuHuong = moi != null && cu ? Math.round(((moi - cu) / cu) * 100) : null;
  // nhịp đăng 14 ngày: ngày nào có đăng
  const ngayCo = new Set(ds.filter((v) => bay - v.luc < 14 * NGAY).map((v) => ngayNay(v.luc)));
  const lich14 = Array.from({ length: 14 }, (_, i) => {
    const n = ngayNay(bay - (13 - i) * NGAY);
    return { ngay: n, co: ngayCo.has(n) };
  });
  const ngay7 = lich14.slice(7).filter((x) => x.co).length;
  const chuaDang = ds.length ? Math.floor((bay - ds[0].luc) / NGAY) : null;
  // giờ đăng hiệu quả: trung bình view theo giờ đăng
  const theoGio = {};
  for (const v of coXem) {
    const h = new Date(v.luc).getHours();
    (theoGio[h] ||= []).push(v.luot);
  }
  const gioTot = Object.entries(theoGio)
    .filter(([, a]) => a.length >= 1)
    .map(([h, a]) => ({
      gio: gioChu(h),
      xem_tb: Math.round(tb(a)),
      so: a.length,
    }))
    .sort((a, b) => b.xem_tb - a.xem_tb)
    .slice(0, 3);
  let gv = [];
  try {
    gv = (LICH.gioVang(k.id).gio || []).slice(0, 3).map((g) => g.gio);
  } catch {
    /* chưa có */
  }
  const ketNoi = HS.daKetNoi(k.id);
  // điểm 0-100: nhịp 35 + số video 15 + view 30 + mới đăng 20
  let diem = null;
  if (ds.length) {
    const dNhip = Math.min(1, ngay7 / 5) * 35;
    const dSo = Math.min(1, d7.length / 5) * 15;
    const dXem = xuHuong == null ? 15 : 15 + Math.max(-15, Math.min(15, xuHuong / 2));
    const dMoi = chuaDang <= 1 ? 20 : chuaDang === 2 ? 14 : chuaDang === 3 ? 8 : 0;
    diem = Math.round(dNhip + dSo + dXem + dMoi);
    if (!ketNoi) diem = Math.min(diem, 39);
  }
  const mau = diem == null ? 'xam' : diem >= 70 ? 'xanh' : diem >= 40 ? 'vang' : 'do';
  const ngan = (v) =>
    v && {
      id: v.id,
      tieu_de: v.tieu_de,
      luot: v.luot,
      link: v.link,
      luc: v.luc,
    };
  return {
    id: k.id,
    nt,
    ten: TEN_NT[nt] || nt,
    ket_noi: ketNoi,
    video_7: d7.length,
    video_28: d28.length,
    tong: ds.length,
    xem_tb: xemTb == null ? null : Math.round(xemTb),
    co_xem: coXem.length,
    tot: ngan(sx[0]),
    kem: sx.length > 1 ? ngan(sx[sx.length - 1]) : null,
    xu_huong: xuHuong,
    tang_24: coXem.reduce((s, v) => s + (v.tang24 || 0), 0),
    nhip: lich14,
    ngay_dang_7: ngay7,
    chua_dang: chuaDang,
    gio_tot: gioTot,
    gio_vang: gv,
    diem,
    mau,
  };
}

export function kham(hsId) {
  const hs = HS.lay(hsId) || HS.dangChon();
  return { ho_so: hs.id, kenh: (hs.kenh || []).map((k) => khamMot(hs, k)) };
}

// Lời khuyên theo luật (luôn có, kể cả khi chưa có AI / chưa có gói); AI viết lại cho cụ thể hơn
function luat(kq) {
  const ra = [];
  for (const k of kq.kenh) {
    const gio = k.gio_tot[0]?.gio || k.gio_vang[0] || '19:00';
    if (!k.ket_noi)
      ra.push({
        nt: k.nt,
        muc: 'cao',
        viec: `Kênh ${k.ten} chưa đăng nhập: vào Cài đặt › Kênh đăng nhập lại để video lên được kênh này`,
      });
    else if (!k.tong)
      ra.push({
        nt: k.nt,
        muc: 'vua',
        viec: `${k.ten} chưa có video nào đăng qua LUU DINH HUNG: hôm nay đăng video đầu tiên lúc ${gio}`,
      });
    else if (k.chua_dang >= 2)
      ra.push({
        nt: k.nt,
        muc: 'cao',
        viec: `${k.ten} ${k.chua_dang} ngày chưa đăng: hôm nay đăng 1 video lúc ${gio}`,
      });
    if (k.xu_huong != null && k.xu_huong <= -25)
      ra.push({
        nt: k.nt,
        muc: 'cao',
        viec: `${k.ten} view giảm ${-k.xu_huong}% so với tuần trước: đổi ảnh bìa và tiêu đề, mở đầu bằng câu hỏi gây tò mò`,
      });
    if (k.xu_huong != null && k.xu_huong >= 30)
      ra.push({
        nt: k.nt,
        muc: 'vua',
        viec: `${k.ten} view tăng ${k.xu_huong}%: giữ nhịp, làm thêm video cùng kiểu "${k.tot?.tieu_de || ''}"`,
      });
    if (k.ket_noi && k.tong && k.ngay_dang_7 < 4)
      ra.push({
        nt: k.nt,
        muc: 'vua',
        viec: `${k.ten} tuần này mới đăng ${k.ngay_dang_7}/7 ngày: đặt lịch tự động mỗi ngày 1 video để không bỏ ngày`,
      });
  }
  return ra.slice(0, 5);
}

const LUOC_DO = {
  type: 'object',
  additionalProperties: false,
  required: ['loi_khuyen', 'tu_khoa'],
  properties: {
    tu_khoa: {
      type: 'array',
      items: { type: 'string' },
      description:
        '6-10 hashtag / từ khóa nên thêm hợp ngành hàng của shop, viết liền không dấu, có # (vd #mayaptrung), ưu tiên từ người mua hay tìm',
    },
    loi_khuyen: {
      type: 'array',
      description: '3-5 việc cụ thể shop nên làm HÔM NAY, việc quan trọng nhất trước',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['viec', 'ly_do', 'nt', 'muc'],
        properties: {
          viec: {
            type: 'string',
            description:
              'Việc cụ thể, ngắn, có số / giờ / nền tảng. Vd "YouTube 3 ngày chưa đăng, hôm nay đăng 1 video lúc 19:00"',
          },
          ly_do: { type: 'string', description: 'Lý do ngắn dựa trên số liệu' },
          nt: {
            type: 'string',
            description: 'tiktok | facebook | youtube | shopee | chung',
          },
          muc: { type: 'string', description: 'cao | vua' },
        },
      },
    },
  },
};

const dang = new Map();
export function loiKhuyenCache(hsId) {
  const c = DL[hsId];
  return c && c.ngay === ngayNay() ? c : null;
}
export async function loiKhuyen(hsId, { moi = false } = {}) {
  const hs = HS.lay(hsId) || HS.dangChon();
  const c = loiKhuyenCache(hs.id);
  if (c && !moi) return c;
  if (dang.has(hs.id)) return dang.get(hs.id);
  const kq = kham(hs.id);
  const coBan = luat(kq);
  const viec = (async () => {
    let ds = coBan,
      tuAi = false,
      tuKhoa = [];
    if (kq.kenh.some((k) => k.tong)) {
      try {
        const ai = HS.boiCanhAi(hs.id);
        const gy = KB.goiYCache(hs.id)?.kq;
        const dong = kq.kenh.map((k) => {
          const vd = videoKenh(hs.id, k.id, k.nt)
            .slice(0, 8)
            .map(
              (v) =>
                `    · ${v.tieu_de}${v.hook ? ` | hook: ${v.hook}` : ''}${v.luot != null ? ` | ${v.luot} view` : ''} | đăng ${new Date(v.luc).toLocaleString('vi-VN')}`,
            )
            .join('\n');
          return `- ${k.ten}${k.ket_noi ? '' : ' (CHƯA ĐĂNG NHẬP)'}: ${k.video_7} video / 7 ngày, ${k.video_28} / 28 ngày, view TB ${k.xem_tb ?? 'chưa đọc'}, xu hướng ${k.xu_huong == null ? 'chưa đủ số' : k.xu_huong + '%'}, ${k.chua_dang == null ? 'chưa đăng' : k.chua_dang + ' ngày chưa đăng'}, đăng ${k.ngay_dang_7}/7 ngày, giờ ăn view ${k.gio_tot.map((g) => g.gio).join(', ') || '?'}, giờ vàng ${k.gio_vang.join(', ') || '?'}, điểm ${k.diem ?? '?'}\n${vd}`;
        });
        const chu = [
          `Hôm nay ${new Date().toLocaleDateString('vi-VN')}. Shop: ${ai.ten_kenh || hs.ten} · ngành ${gy?.nganh || ai.nganh_hang || 'chưa ghi'}.`,
          'SỐ LIỆU TỪNG KÊNH (video đăng qua LUU DINH HUNG, lượt xem đọc tự động):',
          ...dong,
          gy?.kich_ban?.length
            ? `Kịch bản đang gợi ý cho shop: ${gy.kich_ban.map((x) => x.ten).join('; ')}`
            : '',
          '',
          'YÊU CẦU: viết 3-5 lời khuyên cụ thể shop làm được NGAY HÔM NAY, dựa đúng số liệu trên (không bịa số). Ưu tiên: kênh bỏ ngày, kênh tụt view, kiểu hook / tiêu đề đang ăn view (so sánh các video), giờ đăng tốt nhất. Có thể gợi ý quay theo 1 kịch bản đang gợi ý. Mỗi câu ngắn, có nền tảng + số / giờ.',
        ].join('\n');
        const r = await AI.hoiAi({
          heThong:
            'Bạn là chuyên gia vận hành kênh video ngắn (TikTok, Facebook Reels, YouTube Shorts, Shopee Video) cho shop bán hàng Việt Nam. Trả lời tiếng Việt có dấu, ngắn gọn, thực tế.',
          chu,
          luocDo: LUOC_DO,
        });
        const a = (Array.isArray(r.kq?.loi_khuyen) ? r.kq.loi_khuyen : [])
          .map((x) => ({
            viec: chuoi(x?.viec, 220),
            ly_do: chuoi(x?.ly_do, 220),
            nt: TEN_NT[x?.nt] ? x.nt : 'chung',
            muc: x?.muc === 'cao' ? 'cao' : 'vua',
          }))
          .filter((x) => x.viec)
          .slice(0, 5);
        if (a.length >= 2) {
          ds = a;
          tuAi = true;
        }
        tuKhoa = (Array.isArray(r.kq?.tu_khoa) ? r.kq.tu_khoa : [])
          .map((x) => '#' + String(x).replace(/^#+/, '').replace(/\s+/g, '').slice(0, 40))
          .filter((x) => x.length > 2)
          .slice(0, 10);
      } catch {
        /* giữ lời khuyên theo luật */
      }
    }
    DL[hs.id] = {
      ngay: ngayNay(),
      luc: Date.now(),
      loi_khuyen: ds,
      tu_ai: tuAi,
      tu_khoa: tuKhoa,
      da_bao: DL[hs.id]?.ngay === ngayNay() ? DL[hs.id].da_bao : false,
    };
    ghiJson(FILE, DL);
    return DL[hs.id];
  })();
  dang.set(hs.id, viec);
  try {
    return await viec;
  } finally {
    dang.delete(hs.id);
  }
}

// ---------- Gửi kèm báo hằng ngày (email / Telegram, theo kiểu báo đã chọn) ----------
export const baoBat = () => Boolean(DL._bao?.bat);
export function datBao(bat) {
  DL._bao = { bat: Boolean(bat) };
  ghiJson(FILE, DL);
  return baoBat();
}
const muiTen = (d) => (d == null || d === 0 ? '' : d > 0 ? ` (↑${d})` : ` (↓${-d})`);
// Dòng tóm tắt khám sáng: điểm chung đổi bao nhiêu + vi phạm mới
function dongSang(s) {
  if (!s) return [];
  return [
    `Điểm sức khỏe: ${s.tong ?? '–'}/100${muiTen(s.doi?.tong)} · ${s.kenh.map((k) => `${k.ten} ${k.diem ?? '–'}${muiTen(k.doi)}`).join(' · ')}`,
    ...(s.vp_moi ? [`⚠️ ${s.vp_moi} từ vi phạm mới: mở LUU DINH HUNG › 🩺 Khám kênh để sửa`] : []),
  ];
}
function chuBao(hs, kq, lk, sang) {
  const dau = { xanh: '🟢', vang: '🟡', do: '🔴', xam: '⚪' };
  return [
    `🩺 Khám kênh ${hs.ten || ''} · ${new Date().toLocaleDateString('vi-VN')}`,
    ...dongSang(sang),
    '',
    ...kq.kenh.map(
      (k) =>
        `${dau[k.mau]} ${k.ten}: ${k.diem ?? '–'}/100 · ${k.video_7} video/7 ngày · view TB ${k.xem_tb ?? '–'}${k.xu_huong != null ? ` · ${k.xu_huong >= 0 ? '▲' : '▼'}${Math.abs(k.xu_huong)}%` : ''}`,
    ),
    '',
    '💡 Lời khuyên hôm nay:',
    ...lk.loi_khuyen.map((x, i) => `${i + 1}. ${x.viec}`),
  ].join('\n');
}
export async function guiBao(hsId, { thu = false, sang = null } = {}) {
  const hs = HS.lay(hsId) || HS.dangChon();
  const kq = kham(hs.id);
  const lk = await loiKhuyen(hs.id);
  const kieu = BDT.kieuBao();
  if (kieu === 'tat')
    throw new Error('Đang tắt báo: chọn Email hoặc Telegram ở Cài đặt › Báo khi đăng xong');
  if (kieu === 'telegram') {
    if (!BDT.coTelegram()) throw new Error('Chưa nối Telegram');
    await BDT.guiChu(chuBao(hs, kq, lk, sang));
  } else {
    await BDT.guiEmail({
      subject: 'Khám kênh và lời khuyên',
      email: await BDT.emailBao(),
      ten: chuoi(hs.ten, 60),
      kenh: kq.kenh.map((k) => ({
        nt: k.nt,
        diem: k.diem,
        video_7: k.video_7,
        xem_tb: k.xem_tb,
        xu_huong: k.xu_huong,
      })),
      loi_khuyen: [...dongSang(sang), ...lk.loi_khuyen.map((x) => x.viec)].slice(0, 5),
    });
  }
  if (!thu) {
    DL[hs.id].da_bao = true;
    ghiJson(FILE, DL);
  }
  return kieu;
}

// Mỗi 30 phút: từ 8h sáng viết lời khuyên ngày mới cho hồ sơ đang chọn, bật báo thì gửi 1 lần / ngày
let sangNgay = '';
export function khoiDong() {
  const lam = async () => {
    try {
      if (new Date().getHours() < 8) return;
      const hs = HS.dangChon();
      if (!hs?.kenh?.length) return;
      const lk = await loiKhuyen(hs.id);
      let sang = null;
      if (!lk.da_bao && sangNgay !== ngayNay()) {
        sangNgay = ngayNay();
        try {
          sang = await (await import('./channel-audit.mjs')).khamSang(hs.id);
        } catch (e) {
          console.log('[kham-kenh] khám sáng:', e.message);
        }
      }
      if (baoBat() && !lk.da_bao)
        await guiBao(hs.id, { sang }).catch((e) => console.log('[kham-kenh] báo lỗi:', e.message));
    } catch (e) {
      console.log('[kham-kenh]', e.message);
    }
  };
  setTimeout(lam, 5 * 6e4);
  setInterval(lam, 30 * 6e4);
}
