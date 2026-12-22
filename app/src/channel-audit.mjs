// 🩺 Khám kênh chuyên sâu (tab Khám kênh): quét từng bước THẬT (đọc video kênh, soát từ cấm, hashtag, giờ vàng,
// trùng nội dung, nhịp đăng), điểm 0-100 chia 5 nhóm, nguy cơ, từ khóa, biểu đồ, đề xuất hôm nay, lịch sử điểm.
// Mọi con số lấy từ dữ liệu thật: video đăng qua LUU DINH HUNG + video kênh đọc qua cổng chính thức. Chưa có thì báo "đang thu thập".
import path from 'node:path';
import { DU_LIEU, docJson, ghiJson } from './config.mjs';
import * as HS from './profiles.mjs';
import * as V from './jobs.mjs';
import * as KN from './channels.mjs';
import * as DG from './publisher.mjs';
import * as AI from './ai.mjs';
import * as S from './content-policy.mjs';
import * as KK from './channel-health.mjs';

const NGAY = 864e5;
const FILE = path.join(DU_LIEU, 'kham-sau.json');
const DL = docJson(FILE, {}); // { lich: { hsId: [{ ngay, tong, kenh: { kid: diem }, vp }] }, vp_bao: { hsId: [khóa vi phạm đã báo] }, kq: { hsId: kết quả gần nhất } }
DL.lich ||= {};
DL.vp_bao ||= {};
DL.kq ||= {};
const luu = () => ghiJson(FILE, DL);
const ngayNay = (t = Date.now()) =>
  new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const chuoi = (s, n = 300) =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);
const kep = (x, a, b) => Math.max(a, Math.min(b, x));
const tb = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const LOI_VP =
  /vi phạm|bị gỡ|bị xóa|bị xoá|hạn chế|gỡ bỏ|removed|violat|restricted|community guideline|tiêu chuẩn cộng đồng|spam/i;
const LOI_DK = /điều kiện|chưa đủ|không đủ|not eligible|chưa được mở|chưa mở tính năng/i;

let nguonDN = () => [];
export function datNguonDN(fn) {
  nguonDN = fn;
}

// ---------- Thu thập video của 1 kênh ----------
function thuThap(hs, kid, nt) {
  const da = [],
    cho = [],
    loi = [];
  for (const j of V.ds()) {
    if ((j.ho_so || '') !== hs.id || j.loai !== 'video' || j.chi_chuyen) continue;
    const d = j.dang?.[kid];
    const nd = j.noi_dung?.[nt] || {};
    const goc = {
      id: j.id,
      nguon: 'app',
      tieu_de: chuoi(nd.tieu_de || j.ten_goc, 200),
      hook: chuoi(nd.hook, 300),
      mo_ta: String(nd.mo_ta || '').slice(0, 3000),
      hashtag: Array.isArray(nd.hashtag) ? nd.hashtag : [],
      giay: j.thong_tin?.giay || null,
    };
    if (d?.trang_thai === 'xong') {
      let ghim = false;
      try {
        ghim = DG.sanPhamGhim(j, kid).length > 0 || Boolean(DG.ghimTuDong(j, kid));
      } catch {
        /* không đọc được */
      }
      da.push({
        ...goc,
        luc: d.luc || j.tao_luc || 0,
        luot: d.xem?.luot ?? null,
        tim: d.xem?.tim ?? null,
        link: d.link || '',
        ghim,
      });
    } else if (d?.trang_thai === 'loi')
      loi.push({
        id: j.id,
        luc: d.luc || j.tao_luc || 0,
        loi: String(d.loi || ''),
        tieu_de: goc.tieu_de,
      });
    if (
      d?.trang_thai !== 'xong' &&
      j.nen_tang?.[kid] &&
      j.noi_dung &&
      !['dang-tai'].includes(j.trang_thai)
    )
      cho.push({
        ...goc,
        luc: j.tao_luc || 0,
        trang_thai: d?.trang_thai || 'cho',
      });
  }
  // video kênh đọc qua cổng chính thức (cả video không đăng qua LUU DINH HUNG)
  const daCo = new Set(da.map((v) => v.tieu_de.toLowerCase()));
  for (const v of KN.duLieu(kid)?.ds || []) {
    const td = chuoi(v.tieu_de, 200);
    if (td && daCo.has(td.toLowerCase())) {
      const x = da.find((a) => a.tieu_de.toLowerCase() === td.toLowerCase());
      if (x && x.luot == null && v.xem != null) {
        x.luot = v.xem;
        x.tim = v.thich ?? x.tim;
      }
      continue;
    }
    da.push({
      id: 'k-' + v.id,
      nguon: 'kenh',
      tieu_de: td,
      hook: '',
      mo_ta: '',
      hashtag: td.match(/#[\p{L}\p{N}_]+/gu) || [],
      giay: null,
      luc: v.luc,
      luot: v.xem ?? null,
      tim: v.thich ?? null,
      link: '',
      ghim: null,
    });
  }
  da.sort((a, b) => b.luc - a.luc);
  return { da, cho, loi };
}

// ---------- Từ khóa ----------
const DUNG = new Set(
  'và của cho là có không này một các những với được để thì mà rất đã sẽ đang khi từ ra vào lên bạn mình tôi em anh chị shop nha nhé ạ ơi luôn cũng như nào gì thế vậy lại hay hơn quá nhiều ít mới cả chỉ còn đi về trong ngoài trên dưới bị nên theo cùng hết đâu ai sao rồi video xem ngay đây kia đó the a to of and in on for is it you with by at cái con người làm thử ngày hôm nay giờ phút lần mua bán giá biết vì hãy cách đừng phải muốn thấy nói cần sẽ ở tại thật siêu'.split(
    ' ',
  ),
);
function tachTu(s) {
  return (
    String(s || '')
      .normalize('NFC')
      .toLowerCase()
      .replace(/#[\p{L}\p{N}_]+/gu, ' ')
      .match(/[\p{L}\p{N}]+/gu) || []
  );
}
function tuKhoa(da) {
  const dem = new Map();
  for (const v of da) {
    const w = tachTu(v.tieu_de + ' ' + (v.hook || ''));
    const thay = new Set();
    for (let i = 0; i < w.length; i++) {
      if (w[i].length >= 2 && !DUNG.has(w[i]) && !/^\d+$/.test(w[i])) thay.add(w[i]);
      if (
        i + 1 < w.length &&
        !DUNG.has(w[i]) &&
        !DUNG.has(w[i + 1]) &&
        !/^\d+$/.test(w[i] + w[i + 1])
      )
        thay.add(w[i] + ' ' + w[i + 1]);
    }
    for (const t of thay) {
      const c = dem.get(t) || { tu: t, so: 0, tot: null };
      c.so++;
      if (v.luot != null && (!c.tot || v.luot > c.tot.luot))
        c.tot = { tieu_de: v.tieu_de, luot: v.luot, link: v.link || '' };
      dem.set(t, c);
    }
  }
  const ds = [...dem.values()].filter(
    (c) => c.so >= 2 || (c.tu.includes(' ') && c.so >= 1 && da.length <= 3),
  );
  // cụm 2 từ có cùng số lần thì bỏ từ đơn nằm trong nó
  const top = ds.sort(
    (a, b) =>
      b.so - a.so ||
      (b.tu.includes(' ') ? 1 : 0) - (a.tu.includes(' ') ? 1 : 0) ||
      (b.tot?.luot || 0) - (a.tot?.luot || 0),
  );
  const ra = [];
  for (const c of top) {
    if (
      !c.tu.includes(' ') &&
      ra.some((x) => x.tu.includes(' ') && x.so === c.so && x.tu.split(' ').includes(c.tu))
    )
      continue;
    ra.push(c);
    if (ra.length >= 15) break;
  }
  const ht = new Map();
  const coHt = da.filter((v) => v.hashtag?.length);
  for (const v of coHt)
    for (const h of new Set(v.hashtag.map((x) => String(x).toLowerCase())))
      ht.set(h, (ht.get(h) || 0) + 1);
  const dung = [...ht.entries()].map(([tu, so]) => ({ tu, so })).sort((a, b) => b.so - a.so);
  return {
    top: ra,
    hashtag: {
      dung: dung.slice(0, 20),
      qua_nhieu:
        coHt.length >= 5 ? dung.filter((x) => x.so / coHt.length >= 0.8).map((x) => x.tu) : [],
      qua_it:
        coHt.length >= 4
          ? dung
              .filter((x) => x.so === 1)
              .slice(0, 10)
              .map((x) => x.tu)
          : [],
      so_video: coHt.length,
    },
  };
}

// ---------- Phân tích 1 kênh ----------
function chuanTd(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/#[\p{L}\p{N}_]+/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
function phanTich(hs, k, canDN) {
  const co = KK.khamMot(hs, k);
  const nt = co.nt;
  const { da, cho, loi } = thuThap(hs, k.id, nt);
  const bay = Date.now();
  const v30 = da.slice(0, 30);
  // vi phạm: video chờ đăng + 30 video gần nhất
  const vp = [];
  let soTu = 0,
    soDo = 0,
    soVang = 0;
  for (const [v, tt] of [...cho.map((v) => [v, 'cho']), ...v30.map((v) => [v, 'da-dang'])]) {
    const r = S.soatNoiDung(v, nt);
    soTu += r.so_tu;
    if (tt === 'da-dang') {
      soDo += r.so_do;
      soVang += r.so_vang;
    }
    if (r.so_do || r.so_vang)
      vp.push({
        id: v.id,
        nguon: v.nguon,
        trang_thai: tt,
        luc: v.luc,
        tieu_de: v.tieu_de,
        hook: v.hook,
        mo_ta: v.mo_ta,
        hashtag: v.hashtag,
        link: v.link || '',
        luot: v.luot ?? null,
        kq: r,
      });
  }
  vp.sort(
    (a, b) =>
      (a.trang_thai === 'cho' ? 0 : 1) - (b.trang_thai === 'cho' ? 0 : 1) ||
      b.kq.so_do - a.kq.so_do ||
      b.luc - a.luc,
  );
  const vpCho = vp.filter((x) => x.trang_thai === 'cho');
  const loi30 = loi.filter((x) => bay - x.luc < 30 * NGAY);
  const biGo = loi30.filter((x) => LOI_VP.test(x.loi));
  // trùng nội dung
  const nhomTd = new Map();
  for (const v of v30) {
    const t = chuanTd(v.tieu_de);
    if (t.length >= 8) nhomTd.set(t, [...(nhomTd.get(t) || []), v]);
  }
  const trung = [...nhomTd.values()].filter((a) => a.length > 1);
  // đăng dày: nhiều bài nhất trong 1 cửa sổ 24 giờ (14 ngày qua)
  const luc14 = da
    .filter((v) => bay - v.luc < 14 * NGAY)
    .map((v) => v.luc)
    .sort((a, b) => a - b);
  let day24 = 0;
  for (let i = 0, j = 0; j < luc14.length; j++) {
    while (luc14[j] - luc14[i] > NGAY) i++;
    day24 = Math.max(day24, j - i + 1);
  }
  // giờ vàng: video đăng trong ±60 phút quanh 1 giờ vàng
  const gv = (co.gio_vang || []).map((g) => {
    const [h, m] = String(g).split(':').map(Number);
    return h * 60 + (m || 0);
  });
  const dungGv = gv.length
    ? v30.filter((v) => {
        const d = new Date(v.luc);
        const p = d.getHours() * 60 + d.getMinutes();
        return gv.some((g) => Math.abs(p - g) <= 60);
      }).length
    : null;
  const tk = tuKhoa(v30);
  const coXem = v30.filter((v) => v.luot != null);
  const coChu = v30.filter((v) => v.nguon === 'app');
  const toiDaHt = { tiktok: 8, facebook: 10, youtube: 15, shopee: 5 }[nt] || 10;
  const htDung = coChu.filter((v) => v.hashtag.length >= 3 && v.hashtag.length <= toiDaHt).length;

  // ----- 5 nhóm điểm -----
  const nhom = {};
  nhom.tuan_thu =
    !v30.length && !cho.length
      ? null
      : Math.round(
          kep(
            100 -
              20 *
                v30.filter((v) =>
                  vp.some((x) => x.id === v.id && x.trang_thai === 'da-dang' && x.kq.so_do),
                ).length -
              6 * Math.min(soVang, 6) -
              10 * Math.min(vpCho.filter((x) => x.kq.so_do).length, 3) -
              (biGo.length ? 30 : 0),
            0,
            100,
          ),
        );
  nhom.noi_dung = !coChu.length
    ? null
    : Math.round(
        kep(
          tb(
            coChu.map((v) => {
              const l = Array.from(v.tieu_de).length;
              return (
                (l >= 15 && l <= 100 ? 40 : l ? 15 : 0) +
                (String(v.mo_ta).trim().length >= 30 ? 30 : 0) +
                (v.hashtag.length >= 3 && v.hashtag.length <= toiDaHt
                  ? 30
                  : v.hashtag.length
                    ? 10
                    : 0)
              );
            }),
          ) -
            8 * trung.length,
          0,
          100,
        ),
      );
  nhom.deu_dan = !da.length
    ? null
    : Math.round(
        Math.min(1, co.ngay_dang_7 / 5) * 70 +
          (co.chua_dang <= 1 ? 30 : co.chua_dang === 2 ? 20 : co.chua_dang === 3 ? 10 : 0) -
          (day24 > 8 ? 20 : 0),
      );
  if (coXem.length >= 3) {
    const tim = coXem.filter((v) => v.tim != null && v.luot > 0).map((v) => v.tim / v.luot);
    const tl = tb(tim);
    nhom.tuong_tac = Math.round(
      kep(
        50 +
          (co.xu_huong != null ? kep(co.xu_huong / 2, -35, 35) : 0) +
          (tl == null ? 0 : tl >= 0.04 ? 15 : tl >= 0.02 ? 8 : -5),
        0,
        100,
      ),
    );
  } else nhom.tuong_tac = null;
  if (v30.length >= 3) {
    const chinh = tk.top.slice(0, 3).map((x) => x.tu);
    const coTk = chinh.length
      ? v30.filter((v) => {
          const t = chuanTd(v.tieu_de);
          return chinh.some((c) => t.includes(c));
        }).length / v30.length
      : 0;
    nhom.seo = Math.round(coTk * 60 + (coChu.length ? (htDung / coChu.length) * 40 : 20));
  } else nhom.seo = null;
  const cac = Object.values(nhom).filter((x) => x != null);
  let diem = cac.length && da.length ? Math.round(tb(cac)) : null; // chưa có video đã đăng: chưa chấm
  if (diem != null && !co.ket_noi) diem = Math.min(diem, 39);
  const mau = diem == null ? 'xam' : diem >= 70 ? 'xanh' : diem >= 40 ? 'vang' : 'do';

  // ----- nguy cơ -----
  const ng = [];
  const dn = canDN.find((x) => x.id === k.id);
  ng.push(
    !co.ket_noi
      ? {
          muc: 'do',
          ten: 'Đăng nhập',
          chi_tiet: 'Kênh chưa đăng nhập: video không lên được kênh này',
        }
      : dn
        ? {
            muc: 'do',
            ten: 'Đăng nhập',
            chi_tiet: `${dn.ly_do}: đăng nhập lại để không lỡ lịch đăng`,
          }
        : {
            muc: 'xanh',
            ten: 'Đăng nhập',
            chi_tiet: 'Đang đăng nhập bình thường',
          },
  );
  ng.push(
    biGo.length
      ? {
          muc: 'do',
          ten: 'Video bị gỡ / hạn chế',
          chi_tiet: `${biGo.length} lần đăng 30 ngày qua bị nền tảng báo vi phạm / hạn chế. Gần nhất: ${chuoi(biGo[0].loi, 140)}`,
        }
      : {
          muc: 'xanh',
          ten: 'Video bị gỡ / hạn chế',
          chi_tiet:
            'Không thấy báo gỡ / hạn chế trong các lần đăng 30 ngày qua (chỉ biết được lỗi lúc đăng qua LUU DINH HUNG)',
        },
  );
  ng.push(
    day24 > 8
      ? {
          muc: 'do',
          ten: 'Đăng quá dày',
          chi_tiet: `Có lúc ${day24} video trong 24 giờ: nền tảng dễ coi là spam, hạ đề xuất`,
        }
      : day24 > 5
        ? {
            muc: 'vang',
            ten: 'Đăng quá dày',
            chi_tiet: `Có lúc ${day24} video trong 24 giờ: nên giãn ra 2-4 video / ngày`,
          }
        : {
            muc: 'xanh',
            ten: 'Đăng quá dày',
            chi_tiet: `Nhiều nhất ${day24} video / 24 giờ: ổn`,
          },
  );
  ng.push(
    trung.length
      ? {
          muc: 'vang',
          ten: 'Trùng nội dung',
          chi_tiet: `${trung.length} nhóm video trùng tiêu đề (vd "${chuoi(trung[0][0].tieu_de, 60)}" × ${trung[0].length}): nền tảng hạ video trùng lặp`,
        }
      : {
          muc: 'xanh',
          ten: 'Trùng nội dung',
          chi_tiet: 'Không thấy video trùng tiêu đề',
        },
  );
  ng.push(
    co.chua_dang == null
      ? {
          muc: 'vang',
          ten: 'Lâu không đăng',
          chi_tiet: 'Kênh chưa có video nào',
        }
      : co.chua_dang >= 7
        ? {
            muc: 'do',
            ten: 'Lâu không đăng',
            chi_tiet: `${co.chua_dang} ngày chưa đăng: kênh bị giảm tiếp cận`,
          }
        : co.chua_dang >= 3
          ? {
              muc: 'vang',
              ten: 'Lâu không đăng',
              chi_tiet: `${co.chua_dang} ngày chưa đăng`,
            }
          : {
              muc: 'xanh',
              ten: 'Lâu không đăng',
              chi_tiet: co.chua_dang
                ? `Đăng gần nhất ${co.chua_dang} ngày trước`
                : 'Hôm nay đã đăng',
            },
  );
  if (nt === 'shopee') {
    const dk = loi30.find((x) => LOI_DK.test(x.loi));
    ng.push(
      dk
        ? {
            muc: 'do',
            ten: 'Điều kiện Shopee Video',
            chi_tiet: `Shopee báo: ${chuoi(dk.loi, 140)}`,
          }
        : da.length
          ? {
              muc: 'xanh',
              ten: 'Điều kiện Shopee Video',
              chi_tiet: 'Đã đăng được Shopee Video',
            }
          : {
              muc: 'vang',
              ten: 'Điều kiện Shopee Video',
              chi_tiet:
                'Chưa đăng được video nào: shop cần đủ điều kiện Shopee Video (điểm shop, số đơn)',
            },
    );
  }
  if (co.xu_huong != null && co.xu_huong <= -30)
    ng.push({
      muc: 'vang',
      ten: 'View giảm',
      chi_tiet: `View trung bình tuần này giảm ${-co.xu_huong}% so với trước`,
    });
  if (vpCho.some((x) => x.kq.so_do))
    ng.push({
      muc: 'do',
      ten: 'Video chờ đăng có từ cấm',
      chi_tiet: `${vpCho.filter((x) => x.kq.so_do).length} video chờ đăng có từ dễ bị gỡ: sửa trước khi đăng`,
    });
  const thuTu = { do: 0, vang: 1, xanh: 2 };
  ng.sort((a, b) => thuTu[a.muc] - thuTu[b.muc]);

  // ----- biểu đồ -----
  const ngay30 = Array.from({ length: 30 }, (_, i) => {
    const n = ngayNay(bay - (29 - i) * NGAY);
    const ds = da.filter((v) => ngayNay(v.luc) === n);
    const c = ds.filter((v) => v.luot != null);
    return {
      ngay: n,
      bai: ds.length,
      xem: c.length ? c.reduce((s, v) => s + v.luot, 0) : null,
    };
  });
  const nhiet = Array.from({ length: 7 }, () =>
    Array.from({ length: 24 }, () => ({ bai: 0, xem: 0, co: 0 })),
  );
  for (const v of da.filter((x) => bay - x.luc < 60 * NGAY)) {
    const d = new Date(v.luc);
    const o = nhiet[(d.getDay() + 6) % 7][d.getHours()];
    o.bai++;
    if (v.luot != null) {
      o.xem += v.luot;
      o.co++;
    }
  }
  const sx = [...coXem].sort((a, b) => b.luot - a.luot);
  const ngan = (v) => ({
    id: v.id,
    tieu_de: v.tieu_de,
    luot: v.luot,
    link: v.link,
    luc: v.luc,
    giay: v.giay,
  });
  const coGhim = coChu.filter((v) => v.ghim != null);
  const bieu_do = {
    ngay30,
    nhiet: nhiet.map((h) => h.map((o) => [o.bai, o.co ? Math.round(o.xem / o.co) : null])),
    top5: sx.slice(0, 5).map(ngan),
    kem5: sx.length > 5 ? sx.slice(-5).reverse().map(ngan) : [],
    do_dai: v30
      .filter((v) => v.giay && v.luot != null)
      .map((v) => ({
        giay: Math.round(v.giay),
        luot: v.luot,
        tieu_de: chuoi(v.tieu_de, 60),
      })),
    ghim: { co: coGhim.filter((v) => v.ghim).length, tong: coGhim.length },
    tan_suat: {
      d7: co.video_7,
      d28: co.video_28,
      tb_ngay: Math.round((co.video_28 / 28) * 10) / 10,
    },
    co_xem: coXem.length,
  };
  return {
    id: k.id,
    nt,
    ten: co.ten,
    ket_noi: co.ket_noi,
    diem,
    mau,
    nhom,
    so_video: da.length,
    so_app: coChu.length,
    so_cho: cho.length,
    video_7: co.video_7,
    video_28: co.video_28,
    xem_tb: co.xem_tb,
    xu_huong: co.xu_huong,
    chua_dang: co.chua_dang,
    gio_vang: co.gio_vang,
    gio_tot: co.gio_tot,
    nhip: co.nhip,
    dung_gio_vang: dungGv,
    so_v30: v30.length,
    vi_pham: vp.slice(0, 60),
    so_vp: {
      do: vp.reduce((s, x) => s + x.kq.so_do, 0),
      vang: vp.reduce((s, x) => s + x.kq.so_vang, 0),
      video: vp.length,
      cho: vpCho.length,
    },
    tu_khoa: tk,
    nguy_co: ng,
    bieu_do,
    _dem: {
      so_tu: soTu,
      so_do: soDo,
      so_vang: soVang,
      so_ht: v30.reduce((s, v) => s + v.hashtag.length, 0),
      ht_lech: coChu.length - htDung,
      trung: trung.length,
      day24,
      doc_kenh: (KN.duLieu(k.id)?.ds || []).length,
      loi_doc: KN.duLieu(k.id)?.loi || '',
    },
  };
}

// ---------- Đề xuất hôm nay (có nút làm ngay) ----------
function deXuat(kenh, lk) {
  const ra = [];
  const choDo = kenh.reduce(
    (s, k) => s + k.vi_pham.filter((x) => x.trang_thai === 'cho' && x.kq.so_do).length,
    0,
  );
  const choVang = kenh.reduce(
    (s, k) => s + k.vi_pham.filter((x) => x.trang_thai === 'cho' && !x.kq.so_do).length,
    0,
  );
  if (choDo)
    ra.push({
      muc: 'cao',
      viec: `Sửa ${choDo} mô tả vi phạm ở video chờ đăng (có từ dễ bị gỡ)`,
      nut: '🛠 Sửa ngay',
      hd: { loai: 'xem-vp' },
    });
  if (choVang)
    ra.push({
      muc: 'vua',
      viec: `Chỉnh ${choVang} video chờ đăng (từ tuyệt đối, số hashtag chưa hợp lý)`,
      nut: '🛠 Xem',
      hd: { loai: 'xem-vp' },
    });
  const daDo = kenh.reduce(
    (s, k) => s + k.vi_pham.filter((x) => x.trang_thai === 'da-dang' && x.kq.so_do).length,
    0,
  );
  if (daDo)
    ra.push({
      muc: 'cao',
      viec: `${daDo} video đã đăng có từ dễ bị gỡ: sửa mô tả trên kênh`,
      nut: 'Xem từ đỏ',
      hd: { loai: 'xem-vp' },
    });
  for (const k of kenh)
    if (!k.ket_noi || k.nguy_co.some((x) => x.ten === 'Đăng nhập' && x.muc === 'do'))
      ra.push({
        muc: 'cao',
        nt: k.nt,
        viec: `Đăng nhập lại ${k.ten}`,
        nut: 'Đăng nhập',
        hd: { loai: 'dang-nhap' },
      });
  for (const k of kenh.filter((x) => x.ket_noi && x.chua_dang !== 0).slice(0, 2)) {
    // giờ ăn view chỉ tin khi có từ 2 video và trong khung 6h-23h, không thì lấy giờ vàng
    const gio =
      k.gio_tot?.find((g) => g.so >= 2 && Number(g.gio.slice(0, 2)) >= 6)?.gio ||
      k.gio_vang?.[0] ||
      '20:00';
    ra.push({
      muc: 'vua',
      nt: k.nt,
      viec: `Đăng 1 video lên ${k.ten} lúc ${gio}`,
      nut: '🗓 Hẹn giờ vàng',
      hd: { loai: 'dang' },
    });
  }
  const dung = new Set(
    kenh.flatMap((k) => k.tu_khoa.hashtag.dung.map((x) => x.tu.replace(/^#/, ''))),
  );
  const nen = (lk?.tu_khoa || [])
    .map((x) => String(x).replace(/^#/, '').replace(/\s+/g, ''))
    .filter((x) => x && !dung.has(x.toLowerCase()));
  if (nen[0])
    ra.push({
      muc: 'vua',
      viec: `Thêm hashtag #${nen[0]} vào video tới`,
      nut: '📋 Chép',
      hd: { loai: 'chep', chu: '#' + nen[0] },
    });
  for (const k of kenh)
    if (k.nguy_co.some((x) => x.ten === 'Đăng quá dày' && x.muc !== 'xanh'))
      ra.push({
        muc: 'vua',
        nt: k.nt,
        viec: `Giãn lịch đăng ${k.ten}: 2-4 video / ngày vào giờ vàng`,
        nut: 'Mở lịch',
        hd: { loai: 'lich' },
      });
  return ra.slice(0, 5);
}

// ---------- Lịch sử điểm ----------
function ghiLich(hsId, kq) {
  const ds = (DL.lich[hsId] ||= []);
  const moc = {
    ngay: ngayNay(),
    tong: kq.tong,
    kenh: Object.fromEntries(kq.kenh.map((k) => [k.id, k.diem])),
    vp: kq.so_vp,
  };
  const i = ds.findIndex((x) => x.ngay === moc.ngay);
  if (i >= 0) ds[i] = moc;
  else ds.push(moc);
  DL.lich[hsId] = ds.slice(-90);
}
function doiDiem(hsId) {
  const ds = DL.lich[hsId] || [];
  const nay = ds.find((x) => x.ngay === ngayNay());
  const truoc = [...ds].reverse().find((x) => x.ngay < ngayNay());
  if (!nay || !truoc || nay.tong == null || truoc.tong == null) return null;
  return {
    tong: nay.tong - truoc.tong,
    ngay: truoc.ngay,
    kenh: Object.fromEntries(
      Object.entries(nay.kenh)
        .filter(([kid, d]) => d != null && truoc.kenh[kid] != null)
        .map(([kid, d]) => [kid, d - truoc.kenh[kid]]),
    ),
  };
}

function tongHop(hs, kenh) {
  const lk = KK.loiKhuyenCache(hs.id);
  const cac = kenh.map((k) => k.diem).filter((x) => x != null);
  const tong = cac.length ? Math.round(tb(cac)) : null;
  return {
    ho_so: hs.id,
    ten_shop: hs.ten || '',
    luc: Date.now(),
    tong,
    mau: tong == null ? 'xam' : tong >= 70 ? 'xanh' : tong >= 40 ? 'vang' : 'do',
    kenh,
    de_xuat: deXuat(kenh, lk),
    loi_khuyen: lk?.loi_khuyen || [],
    tu_khoa_nen_them: lk?.tu_khoa || [],
    so_vp: kenh.reduce((s, k) => s + k.so_vp.do + k.so_vp.vang, 0),
    tu_dien: S.tuDien().so_tu,
  };
}

// ---------- Quét từng bước (màn hình quét) ----------
const QUET = new Map();
export function trangThaiQuet(hsId) {
  const st = QUET.get(hsId);
  if (!st) return null;
  const { kq, cho, ...con } = st;
  return { ...con, co_kq: Boolean(kq) };
}
export function batDauQuet(hsId, { nhanh = false } = {}) {
  const hs = HS.lay(hsId) || HS.dangChon();
  const cu = QUET.get(hs.id);
  if (cu && !cu.xong) return cu.cho;
  const st = {
    ho_so: hs.id,
    bat_dau: Date.now(),
    buoc: [],
    nhat_ky: [],
    pt: 0,
    xong: false,
    loi: '',
  };
  QUET.set(hs.id, st);
  st.cho = chay(st, hs, nhanh)
    .catch((e) => {
      st.loi = e.message;
    })
    .finally(() => {
      st.xong = true;
      st.pt = 100;
    });
  return st.cho;
}
async function chay(st, hs, nhanh) {
  const nghi = (ms) => (nhanh ? null : new Promise((r) => setTimeout(r, ms)));
  const log = async (chu, muc = '') => {
    st.nhat_ky.push({ luc: Date.now(), chu, muc });
    await nghi(140 + Math.random() * 160);
  };
  const TONG = 7;
  const buoc = (ten) => {
    const b = { ten, tt: 'dang', chi_tiet: '' };
    st.buoc.push(b);
    st.pt = Math.round(((st.buoc.length - 1) / TONG) * 100);
    return b;
  };
  const kenhHs = hs.kenh || [];
  if (!kenhHs.length)
    throw new Error(
      'Shop chưa nối kênh nào: vào Cài đặt › Kênh để nối TikTok, Facebook, YouTube, Shopee',
    );
  const canDN = (() => {
    try {
      return nguonDN() || [];
    } catch {
      return [];
    }
  })();
  const tenK = (k) => HS.TEN_NT[k.nt || HS.ntCua(k.id)] || k.id;

  let b = buoc('Kiểm tra đăng nhập kênh');
  let thieu = 0;
  for (const k of kenhHs) {
    const ok = HS.daKetNoi(k.id) && !canDN.some((x) => x.id === k.id);
    if (!ok) thieu++;
    await log(
      `${tenK(k)}: ${ok ? 'đăng nhập bình thường ✓' : 'cần đăng nhập lại ⚠'}`,
      ok ? '' : 'vang',
    );
  }
  b.tt = thieu ? 'canh' : 'xong';
  b.chi_tiet = thieu
    ? `${thieu} kênh cần đăng nhập lại`
    : `${kenhHs.length} kênh đăng nhập bình thường`;
  await nghi(300);

  b = buoc('Đọc video gần nhất từng kênh');
  for (const k of kenhHs) {
    if (HS.daKetNoi(k.id) && HS.cachDang(k.id) !== 'trinh-duyet') {
      await log(`Đọc video gần nhất ${tenK(k)} qua cổng chính thức…`);
      try {
        await Promise.race([KN.xemKenh(k.id, !nhanh), new Promise((r) => setTimeout(r, 25000))]);
      } catch {
        /* ghi ở dưới */
      }
      const d = KN.duLieu(k.id);
      await log(
        d?.ds?.length
          ? `${tenK(k)}: đọc được ${d.ds.length} video trên kênh`
          : `${tenK(k)}: chưa đọc được video kênh${d?.loi ? ' (' + chuoi(d.loi, 80) + ')' : ''}`,
        d?.ds?.length ? '' : 'vang',
      );
    }
  }
  const kenh = [];
  for (const k of kenhHs) {
    const r = phanTich(hs, k, canDN);
    kenh.push(r);
    await log(
      `${r.ten}: ${r.so_video} video đã đăng · ${r.so_cho} video chờ đăng · ${r.bieu_do.co_xem} video đã có lượt xem`,
    );
  }
  b.tt = 'xong';
  b.chi_tiet = `${kenh.reduce((s, k) => s + k.so_video, 0)} video đã đăng, ${kenh.reduce((s, k) => s + k.so_cho, 0)} chờ đăng`;
  await nghi(250);

  b = buoc('Soát từ cấm trong tiêu đề, mô tả, hashtag');
  const soTu = kenh.reduce((s, k) => s + k._dem.so_tu, 0);
  await log(
    `Soát ${soTu.toLocaleString('vi-VN')} từ với bộ ${S.tuDien().so_tu} từ cấm / nhạy cảm theo nền tảng…`,
  );
  for (const k of kenh)
    await log(
      `${k.ten}: ${k.so_vp.do} từ đỏ, ${k.so_vp.vang} từ vàng trong ${k.so_vp.video} video`,
      k.so_vp.do ? 'do' : k.so_vp.vang ? 'vang' : '',
    );
  const tongDo = kenh.reduce((s, k) => s + k.so_vp.do, 0),
    tongVang = kenh.reduce((s, k) => s + k.so_vp.vang, 0);
  b.tt = tongDo ? 'canh' : 'xong';
  b.chi_tiet = tongDo + tongVang ? `${tongDo} từ đỏ, ${tongVang} từ vàng` : 'Không thấy từ vi phạm';
  await nghi(250);

  b = buoc('Kiểm tra hashtag');
  const soHt = kenh.reduce((s, k) => s + k._dem.so_ht, 0),
    lech = kenh.reduce((s, k) => s + k._dem.ht_lech, 0);
  await log(
    `Kiểm tra ${soHt} hashtag trong ${kenh.reduce((s, k) => s + k.so_v30, 0)} video gần nhất…`,
  );
  for (const k of kenh)
    if (k.tu_khoa.hashtag.qua_nhieu.length)
      await log(
        `${k.ten}: ${k.tu_khoa.hashtag.qua_nhieu.slice(0, 4).join(' ')} lặp lại ở hầu hết video`,
        'vang',
      );
  if (lech) await log(`${lech} video có số hashtag chưa hợp lý (quá ít hoặc quá nhiều)`, 'vang');
  b.tt = lech ? 'canh' : 'xong';
  b.chi_tiet = lech ? `${lech} video cần chỉnh hashtag` : `${soHt} hashtag ổn`;
  await nghi(250);

  b = buoc('So giờ đăng với giờ vàng');
  for (const k of kenh) {
    if (k.dung_gio_vang == null || !k.so_v30) await log(`${k.ten}: chưa đủ dữ liệu giờ vàng`);
    else
      await log(
        `${k.ten}: ${k.dung_gio_vang}/${k.so_v30} video đăng đúng giờ vàng (${k.gio_vang.join(', ')})`,
        k.dung_gio_vang / k.so_v30 < 0.4 ? 'vang' : '',
      );
  }
  const it = kenh.filter(
    (k) => k.so_v30 && k.dung_gio_vang != null && k.dung_gio_vang / k.so_v30 < 0.4,
  ).length;
  b.tt = it ? 'canh' : 'xong';
  b.chi_tiet = it ? `${it} kênh đăng lệch giờ vàng` : 'Giờ đăng ổn';
  await nghi(250);

  b = buoc('Dò nội dung trùng, nhịp đăng, nguy cơ');
  for (const k of kenh) {
    await log(
      `${k.ten}: ${k._dem.trung} nhóm trùng tiêu đề · nhiều nhất ${k._dem.day24} video / 24 giờ · ${k.video_7} video 7 ngày qua`,
      k._dem.trung || k._dem.day24 > 5 ? 'vang' : '',
    );
  }
  const soDo = kenh.reduce((s, k) => s + k.nguy_co.filter((x) => x.muc === 'do').length, 0);
  b.tt = soDo ? 'canh' : 'xong';
  b.chi_tiet = `${soDo} nguy cơ đỏ, ${kenh.reduce((s, k) => s + k.nguy_co.filter((x) => x.muc === 'vang').length, 0)} vàng`;
  await nghi(250);

  b = buoc('Chấm điểm sức khỏe kênh');
  const kq = tongHop(hs, kenh);
  for (const k of kenh)
    await log(
      `${k.ten}: ${k.diem ?? '–'}/100`,
      k.mau === 'do' ? 'do' : k.mau === 'vang' ? 'vang' : '',
    );
  ghiLich(hs.id, kq);
  kq.doi = doiDiem(hs.id);
  kq.lich_diem = (DL.lich[hs.id] || []).slice(-30);
  b.tt = 'xong';
  b.chi_tiet = `Điểm chung ${kq.tong ?? '–'}/100`;
  DL.kq[hs.id] = kq;
  luu();
  st.kq = kq;
  await log('Khám xong ✓');
  return kq;
}

export function ketQua(hsId) {
  const hs = HS.lay(hsId) || HS.dangChon();
  return DL.kq[hs.id] || null;
}

export function choXem(kq) {
  return kq;
}

// ---------- Sửa giúp tôi ----------
const LUOC_SUA = {
  type: 'object',
  additionalProperties: false,
  required: ['tieu_de', 'hook', 'mo_ta', 'hashtag'],
  properties: {
    tieu_de: { type: 'string' },
    hook: { type: 'string' },
    mo_ta: { type: 'string' },
    hashtag: { type: 'array', items: { type: 'string' } },
  },
};
export async function suaGiup({ id, nt, kid, noi_dung, ap_dung = false }) {
  const job = id && !String(id).startsWith('k-') ? V.lay(id) : null;
  const n = job?.noi_dung?.[nt] || noi_dung || {};
  const vp = S.soatNoiDung(n, nt);
  const tat = [...vp.tieu_de, ...vp.hook, ...vp.mo_ta, ...vp.hashtag];
  let moi = null,
    tuAi = false;
  if (tat.length) {
    try {
      const chu = [
        `Nền tảng: ${HS.TEN_NT[nt] || nt}.`,
        `Tiêu đề: ${n.tieu_de || ''}`,
        `Hook: ${n.hook || ''}`,
        `Mô tả: ${n.mo_ta || ''}`,
        `Hashtag: ${(n.hashtag || []).join(' ')}`,
        '',
        'Các chỗ vi phạm chính sách cần bỏ:',
        ...tat.map(
          (h) => `- "${h.tu}": ${h.ten_nhom}${h.thay ? ` (có thể thay bằng "${h.thay}")` : ''}`,
        ),
        '',
        'YÊU CẦU: viết lại 4 phần cho SẠCH vi phạm, giữ nguyên ý bán hàng, giọng văn và độ dài gần như cũ. Không nói tuyệt đối, không nói chữa bệnh, không để số điện thoại / Zalo / link ngoài, không từ fake / auth. Hashtag viết liền, có dấu #.',
      ].join('\n');
      const r = await AI.hoiAi({
        heThong:
          'Bạn là biên tập viên nội dung video bán hàng Việt Nam, rành chính sách TikTok, Facebook, YouTube, Shopee. Trả lời tiếng Việt có dấu.',
        chu,
        luocDo: LUOC_SUA,
      });
      const k = r.kq || {};
      if (k.tieu_de || k.mo_ta) {
        moi = {
          tieu_de: chuoi(k.tieu_de, 300),
          hook: chuoi(k.hook, 300),
          mo_ta: String(k.mo_ta || '').slice(0, 5000),
          hashtag: AI.chuanHashtag(Array.isArray(k.hashtag) ? k.hashtag : []),
        };
        tuAi = true;
      }
    } catch {
      /* dùng sửa nhanh */
    }
  }
  moi = S.suaNhanhNoiDung(moi || n, nt); // AI còn sót thì thay nốt bằng từ điển
  const con = S.soatNoiDung(moi, nt);
  let daApDung = false;
  if (ap_dung && job) {
    const d = kid ? job.dang?.[kid] : null;
    if (d?.trang_thai === 'xong')
      throw new Error('Video đã đăng: chép chữ mới rồi sửa mô tả ngay trên kênh');
    V.capNhat(job.id, { noi_dung: { [nt]: moi } });
    daApDung = true;
  }
  return {
    moi,
    cu: n,
    con: { so_do: con.so_do, so_vang: con.so_vang },
    tu_ai: tuAi,
    da_ap_dung: daApDung,
  };
}

// ---------- Khám tự động mỗi sáng: điểm thay đổi + vi phạm mới ----------
export async function khamSang(hsId) {
  await batDauQuet(hsId, { nhanh: true });
  const kq = DL.kq[hsId];
  if (!kq) return null;
  const khoa = kq.kenh.flatMap((k) =>
    k.vi_pham.flatMap((x) =>
      [...x.kq.tieu_de, ...x.kq.hook, ...x.kq.mo_ta, ...x.kq.hashtag].map(
        (h) => `${k.id}|${x.id}|${h.tu.toLowerCase()}`,
      ),
    ),
  );
  const cu = new Set(DL.vp_bao[hsId] || []);
  const moi = khoa.filter((x) => !cu.has(x));
  DL.vp_bao[hsId] = [...new Set(khoa)].slice(-2000);
  luu();
  return {
    tong: kq.tong,
    doi: kq.doi,
    vp_moi: moi.length,
    kenh: kq.kenh.map((k) => ({
      ten: k.ten,
      diem: k.diem,
      doi: kq.doi?.kenh?.[k.id] ?? null,
    })),
  };
}
