// 🩺 Soát vi phạm: dò từ cấm / nhạy cảm theo nền tảng trong tiêu đề, hook, mô tả, hashtag.
// Từ điển ở src/policy-terms.json (đi theo bản), máy có thể thêm riêng ở <dữ liệu>/tu-cam-them.json.
import fs from 'node:fs';
import path from 'node:path';
import { DU_LIEU } from './config.mjs';

const GOC = new URL('./policy-terms.json', import.meta.url);
const THEM = path.join(DU_LIEU, 'tu-cam-them.json');
let BO = null;
let DAU = '';

const thoat = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function docTep(f) {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return null;
  }
}

function nap() {
  let mThem = 0;
  try {
    mThem = fs.statSync(THEM).mtimeMs;
  } catch {
    /* không có tệp thêm */
  }
  const dau = String(mThem);
  if (BO && dau === DAU) return BO;
  const goc = docTep(GOC) || { nhom: [] };
  const them = mThem ? docTep(THEM) : null;
  const nhom = (goc.nhom || []).map((n) => ({ ...n, tu: [...(n.tu || [])] }));
  for (const n of them?.nhom || []) {
    const cu = nhom.find((x) => x.id === n.id);
    if (cu) {
      Object.assign(cu, { ...n, tu: [...cu.tu, ...(n.tu || [])] });
    } else nhom.push({ ...n, tu: [...(n.tu || [])] });
  }
  const dsMau = [];
  for (const n of nhom) {
    for (const [m, thay] of n.tu || []) {
      const nguon = String(m).startsWith('re:')
        ? String(m).slice(3)
        : thoat(String(m).normalize('NFC')).replace(/\s+/g, '\\s+');
      try {
        dsMau.push({
          re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${nguon})(?![\\p{L}\\p{N}])`, 'giu'),
          nhom: n.id,
          ten_nhom: n.ten,
          muc: n.muc === 'do' ? 'do' : 'vang',
          ly_do: n.ly_do || '',
          thay: thay || '',
          nt: n.nen_tang || null,
        });
      } catch {
        /* mẫu sai: bỏ qua */
      }
    }
  }
  BO = {
    mau: dsMau,
    nhom: nhom.map((n) => ({ id: n.id, ten: n.ten, muc: n.muc })),
    hashtag: { ...(goc.hashtag || {}), ...(them?.hashtag || {}) },
    so_tu: dsMau.length,
  };
  DAU = dau;
  return BO;
}

export const tuDien = () => {
  const b = nap();
  return { nhom: b.nhom, so_tu: b.so_tu };
};

// Trả về các chỗ vi phạm trong 1 đoạn chữ: [{ i, j, tu, nhom, ten_nhom, muc, ly_do, thay }]
export function soatChu(chu, nt) {
  const s = String(chu || '').normalize('NFC');
  if (!s.trim()) return [];
  const ra = [];
  for (const m of nap().mau) {
    if (nt && m.nt && !m.nt.includes(nt)) continue;
    m.re.lastIndex = 0;
    for (const x of s.matchAll(m.re)) {
      if (!x[0].trim()) continue;
      ra.push({
        i: x.index,
        j: x.index + x[0].length,
        tu: x[0],
        nhom: m.nhom,
        ten_nhom: m.ten_nhom,
        muc: m.muc,
        ly_do: m.ly_do,
        thay: m.thay,
      });
    }
  }
  // chồng nhau: giữ chỗ đỏ hơn, rồi dài hơn
  ra.sort(
    (a, b) => a.i - b.i || (a.muc === b.muc ? b.j - b.i - (a.j - a.i) : a.muc === 'do' ? -1 : 1),
  );
  const giu = [];
  for (const h of ra) {
    const de = giu.find((g) => h.i < g.j && g.i < h.j);
    if (!de) {
      giu.push(h);
      continue;
    }
    // gộp 2 chỗ chồng nhau thành 1 đoạn, giữ thông tin của chỗ đỏ hơn / dài hơn
    const hon =
      (h.muc === 'do' && de.muc !== 'do') || (h.muc === de.muc && h.j - h.i > de.j - de.i) ? h : de;
    const i = Math.min(h.i, de.i),
      j = Math.max(h.j, de.j);
    giu.splice(giu.indexOf(de), 1, { ...hon, i, j, tu: s.slice(i, j) });
  }
  return giu.sort((a, b) => a.i - b.i);
}

// Soát cả bộ chữ của 1 nền tảng: { tieu_de, hook, mo_ta, hashtag: [...], ht: [...cảnh báo hashtag], so_do, so_vang, so_tu }
export function soatNoiDung(n, nt) {
  const b = nap();
  const ht = Array.isArray(n?.hashtag)
    ? n.hashtag
    : String(n?.hashtag || '')
        .split(/\s+/)
        .filter(Boolean);
  const kq = {
    tieu_de: soatChu(n?.tieu_de, nt),
    hook: soatChu(n?.hook, nt),
    mo_ta: soatChu(n?.mo_ta, nt),
    hashtag: soatChu(ht.join(' '), nt),
    ht: [],
  };
  const toiDa = b.hashtag?.toi_da?.[nt] || 10;
  if (ht.length > toiDa)
    kq.ht.push({
      muc: 'vang',
      chu: `${ht.length} hashtag (nên ≤ ${toiDa})`,
      ly_do: b.hashtag.ly_do_nhieu || '',
    });
  else if (ht.length < (b.hashtag?.it_nhat || 3) && (n?.tieu_de || n?.mo_ta))
    kq.ht.push({
      muc: 'vang',
      chu: `${ht.length} hashtag (nên ≥ ${b.hashtag?.it_nhat || 3})`,
      ly_do: b.hashtag?.ly_do_it || '',
    });
  const tat = [...kq.tieu_de, ...kq.hook, ...kq.mo_ta, ...kq.hashtag];
  kq.so_do = tat.filter((h) => h.muc === 'do').length;
  kq.so_vang = tat.filter((h) => h.muc === 'vang').length + kq.ht.length;
  kq.so_tu =
    ['tieu_de', 'hook', 'mo_ta'].reduce(
      (s, k) => s + (String(n?.[k] || '').match(/[\p{L}\p{N}]+/gu) || []).length,
      0,
    ) + ht.length;
  return kq;
}

// Sửa nhanh không cần AI: thay từ vi phạm bằng từ gợi ý (trống thì bỏ), dọn khoảng trắng
export function suaNhanh(chu, nt) {
  const s = String(chu || '').normalize('NFC');
  const hs = soatChu(s, nt);
  if (!hs.length) return s;
  let ra = '';
  let i = 0;
  let truoc = '';
  for (const h of hs) {
    const giua = s.slice(i, h.i);
    // 2 chỗ liền nhau cùng từ thay (vd 'zalo 0912…'): chỉ thay 1 lần
    ra += h.thay && h.thay === truoc && !/[\p{L}\p{N}]/u.test(giua) ? '' : giua + (h.thay || '');
    truoc = h.thay || '';
    i = h.j;
  }
  ra += s.slice(i);
  return ra
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.!?])/g, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/,\s*([.!?])/g, '$1')
    .trim()
    .replace(/(^|[.!?]\s+)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase()); // đầu câu viết hoa
}
export function suaNhanhNoiDung(n, nt) {
  const ht = (Array.isArray(n?.hashtag) ? n.hashtag : []).filter((h) => !soatChu(h, nt).length);
  return {
    ...n,
    tieu_de: suaNhanh(n?.tieu_de, nt),
    hook: suaNhanh(n?.hook, nt),
    mo_ta: suaNhanh(n?.mo_ta, nt),
    hashtag: ht,
  };
}
