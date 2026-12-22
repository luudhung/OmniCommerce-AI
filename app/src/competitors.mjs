// Video viral cùng ngành của đối thủ: tìm theo key vàng của video trên YouTube (Shorts) và TikTok, xếp theo lượt xem

const NHO = new Map(); // từ khóa -> { luc, kq } (nhớ 6 giờ)

function soXem(s) {
  const t = String(s || '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
  const m = t.match(/([\d.,]+)\s*(n|k|tr|m|tỷ|b)?/);
  if (!m) return 0;
  let n = m[1];
  if (m[2]) n = parseFloat(n.replace(',', '.'));
  else n = Number(n.replace(/[.,]/g, ''));
  return Math.round(n * ({ n: 1e3, k: 1e3, tr: 1e6, m: 1e6, tỷ: 1e9, b: 1e9 }[m[2]] || 1));
}

async function timYouTube(tuKhoa) {
  const r = await fetch(
    'https://www.youtube.com/results?hl=vi&gl=VN&sp=EgIYAQ%253D%253D&search_query=' +
      encodeURIComponent(tuKhoa),
    {
      headers: {
        'accept-language': 'vi-VN,vi;q=0.9',
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(20000),
    },
  );
  const h = await r.text();
  const m = h.match(/var ytInitialData = (\{.+?\});<\/script>/s);
  if (!m) return [];
  const goc = JSON.parse(m[1]);
  const out = [];
  const di = (o) => {
    if (!o || typeof o !== 'object') return;
    if (o.videoRenderer?.videoId) {
      const v = o.videoRenderer;
      const xemChu =
        v.viewCountText?.simpleText || v.viewCountText?.runs?.map((x) => x.text).join('') || '';
      out.push({
        nt: 'youtube',
        link: 'https://www.youtube.com/watch?v=' + v.videoId,
        tieu_de: v.title?.runs?.map((x) => x.text).join('') || '',
        xem: soXem(xemChu),
        xem_chu: xemChu.replace(/lượt xem/i, '').trim(),
        anh: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        kenh: v.ownerText?.runs?.[0]?.text || '',
        luc: v.publishedTimeText?.simpleText || '',
      });
      return;
    }
    for (const k in o) di(o[k]);
  };
  di(goc);
  return out;
}

export async function timViral(job, { lamMoi = false } = {}) {
  const kg = job.khan_gia || {};
  const nd = job.noi_dung?.tiktok || job.noi_dung?.youtube || job.noi_dung?.facebook || {};
  const tuKhoa = (
    kg.key_vang?.[0] ||
    (nd.hashtag || []).find((x) => !/xuhuong|fyp|viral|trend/i.test(x)) ||
    nd.tieu_de ||
    job.ten_goc ||
    ''
  )
    .replace(/^#/, '')
    .trim();
  if (!tuKhoa) throw new Error('Video chưa có từ khóa: bấm AI phân tích trước');
  const c = NHO.get(tuKhoa);
  if (!lamMoi && c && Date.now() - c.luc < 6 * 3600e3) return c.kq;
  const loi = {};
  // TikTok / Facebook chặn máy tự đọc (hiện hộp kiểm tra chống máy): không tự quét để giữ an toàn tài khoản đăng bài,
  // chỉ đưa link tìm sẵn để chủ shop tự xem. YouTube đọc được công khai, xếp theo lượt xem thật.
  const yt = await timYouTube(tuKhoa).catch((e) => {
    loi.youtube = e.message;
    return [];
  });
  const ds = yt
    .filter((x) => x.link)
    .sort((a, b) => b.xem - a.xem)
    .slice(0, 10);
  const q = encodeURIComponent(tuKhoa);
  const link = {
    tiktok: 'https://www.tiktok.com/search/video?q=' + q,
    facebook: 'https://www.facebook.com/search/videos/?q=' + q,
    youtube: 'https://www.youtube.com/results?sp=EgIYAQ%253D%253D&search_query=' + q,
  };
  const kq = { tu_khoa: tuKhoa, luc: Date.now(), ds, loi, link };
  if (ds.length) NHO.set(tuKhoa, { luc: Date.now(), kq });
  return kq;
}
