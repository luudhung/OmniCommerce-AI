// Lượt xem / tim / bình luận của video đã đăng: đọc NGẦM, giãn cách, không chiếm kênh lúc đang đăng.
// YouTube: đọc thẳng trang video công khai (không mở trình duyệt). TikTok, Facebook: trình duyệt ngầm của kênh (đã đăng nhập), mỗi kênh tối đa 8 video / lượt.
import * as V from './jobs.mjs';
import * as CB from './browser-automation.mjs';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const NGAY = 864e5;
const ntCua = (kid) => String(kid).split('-')[0];

// Video càng mới đọc càng dày nhưng THƯA (anh Huy 15/12/2026): < 1 ngày 2 giờ, < 7 ngày 6 giờ, < 28 ngày 24 giờ, cũ hơn thì thôi
function canDoc(d, now) {
  const tuoi = now - (d.luc || 0);
  if (tuoi > 28 * NGAY) return false;
  const gian = tuoi < NGAY ? 2 * 3600e3 : tuoi < 7 * NGAY ? 6 * 3600e3 : 24 * 3600e3;
  return now - Math.max(d.xem?.luc || 0, d.xem?.thu || 0) > gian;
}

function idYouTube(link) {
  const m = String(link).match(/(?:youtu\.be\/|watch\?v=|shorts\/)([\w-]{11})/);
  return m ? m[1] : '';
}
async function docYouTube(link) {
  const id = idYouTube(link);
  if (!id) return null;
  const r = await fetch(`https://www.youtube.com/watch?v=${id}`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'vi-VN,vi;q=0.9' },
    signal: AbortSignal.timeout(20000),
  });
  const h = await r.text();
  const so = (re) => {
    const m = h.match(re);
    return m ? Number(m[1]) : null;
  };
  const luot = so(/"viewCount":"(\d+)"/);
  return Number.isFinite(luot) ? { luot, tim: so(/"likeCount":"?(\d+)/), bl: null } : null;
}

let dangChay = false;
export async function lamMot() {
  if (dangChay) return;
  dangChay = true;
  try {
    const now = Date.now();
    const theoKenh = new Map(); // kid → [{id, link}]
    for (const job of V.dsViec()) {
      for (const [kid, d] of Object.entries(job.dang || {})) {
        if (d?.trang_thai !== 'xong' || !CB.laLinkVideo(d.link) || !canDoc(d, now)) continue;
        if (!theoKenh.has(kid)) theoKenh.set(kid, []);
        theoKenh.get(kid).push({ id: job.id, link: d.link, luc: d.luc || 0 });
      }
    }
    for (const [kid, ds] of theoKenh) {
      ds.sort((a, b) => b.luc - a.luc); // video mới trước
      const nt = ntCua(kid);
      if (nt === 'youtube') {
        for (const x of ds.slice(0, 15)) {
          V.danhDauXem(x.id, kid);
          const s = await docYouTube(x.link).catch(() => null);
          if (s) V.ghiLuotXem(x.id, kid, s);
          await new Promise((r) => setTimeout(r, 1500));
        }
      } else if (nt === 'tiktok' || nt === 'facebook') {
        if (V.kenhBan(kid)) continue; // kênh đang có video chờ / đang đăng: để lượt sau
        const lay = ds.slice(0, 8);
        for (const x of lay) V.danhDauXem(x.id, kid);
        const kq = await CB.docLuotXem(
          kid,
          lay.map((x) => x.link),
        ).catch((e) => {
          console.log('[luot xem]', kid, e.message);
          return {};
        });
        for (const x of lay) if (kq[x.link]) V.ghiLuotXem(x.id, kid, kq[x.link]);
      }
    }
  } finally {
    dangChay = false;
  }
}

export function khoiDong() {
  // chờ 3 phút sau khi mở phần mềm rồi mới đọc, sau đó mỗi 15 phút xét 1 lần (từng video có nhịp riêng ở canDoc)
  setTimeout(() => {
    lamMot().catch(() => {});
    setInterval(() => lamMot().catch(() => {}), 15 * 60e3).unref?.();
  }, 3 * 60e3).unref?.();
}
