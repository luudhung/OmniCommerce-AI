// "Xem kênh": lấy các video gần đây của CHÍNH kênh đã kết nối (giờ đăng + lượt xem) qua API chính thức,
// để tìm giờ vàng riêng của kênh và lấy vài tiêu đề từng chạy tốt cho AI tham khảo giọng.
// (Cả YouTube lẫn Facebook đều không còn cho lấy số liệu "người theo dõi online lúc mấy giờ" qua API,
//  nên giờ vàng được rút từ chính kết quả các video đã đăng của kênh.)
// Mọi thứ ở đây tính theo MÃ KÊNH (mỗi hồ sơ có bộ kênh riêng, xem profiles.mjs).
import path from 'node:path';
import { DU_LIEU, banCfg, biMatKenh, docJson, ghiJson } from './config.mjs';
import { tokenGoogle, goiTikTok, tiktokXemDuocKenh, LoiKetNoi } from './connections.mjs';
import * as HS from './profiles.mjs';

const FILE = path.join(DU_LIEU, 'kenh.json');
// { "<mã kênh>": { luc, ds: [{ id, luc, xem, thich, binh_luan, tieu_de }], loi, can_quyen }, gio_that: { "<mã kênh>": { <id>: <mili giây> } } }
const KENH = docJson(FILE, {});
const GIO = 3600 * 1000;
const so = (x) => Number(x) || 0;

async function layJson(url, headers = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error)
    throw new Error(String(j.error?.message || j.error_description || r.status).slice(0, 200));
  return j;
}

async function layYouTube(kid) {
  const H = { Authorization: `Bearer ${await tokenGoogle(kid)}` };
  const goc = 'https://www.googleapis.com/youtube/v3';
  const k = await layJson(`${goc}/channels?part=contentDetails&mine=true`, H);
  const ds = k.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!ds) return [];
  const ids = [];
  let trang = '';
  for (let i = 0; i < 2; i++) {
    const p = await layJson(
      `${goc}/playlistItems?part=contentDetails&maxResults=50&playlistId=${encodeURIComponent(ds)}${trang ? '&pageToken=' + encodeURIComponent(trang) : ''}`,
      H,
    );
    for (const it of p.items || [])
      if (it.contentDetails?.videoId) ids.push(it.contentDetails.videoId);
    trang = p.nextPageToken;
    if (!trang) break;
  }
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const v = await layJson(
      `${goc}/videos?part=snippet,statistics,status&id=${ids.slice(i, i + 50).join(',')}`,
      H,
    );
    for (const x of v.items || []) {
      if (x.status?.privacyStatus && x.status.privacyStatus !== 'public') continue; // video riêng tư / đang hẹn giờ không nói lên gì về giờ vàng
      // publishedAt của YouTube là lúc video được công khai (video hẹn giờ thì là giờ hẹn), đúng thứ cần
      out.push({
        id: x.id,
        luc: Date.parse(x.snippet?.publishedAt),
        xem: so(x.statistics?.viewCount),
        thich: so(x.statistics?.likeCount),
        binh_luan: so(x.statistics?.commentCount),
        tieu_de: x.snippet?.title || '',
      });
    }
  }
  return out;
}

// Facebook: bộ trường đầy đủ trước, bị từ chối trường nào thì lùi dần về bộ tối thiểu
const TRUONG_FB = [
  'id,created_time,title,description,views,likes.limit(0).summary(true),comments.limit(0).summary(true)',
  'id,created_time,title,description,likes.limit(0).summary(true),comments.limit(0).summary(true)',
  'id,created_time,description',
];
async function layFacebook(kid) {
  const fb = biMatKenh(kid);
  if (!fb?.page_token) throw new LoiKetNoi('Chưa kết nối Facebook');
  const V = banCfg().facebook.phien_ban || 'v27.0';
  const out = new Map();
  let loi;
  // Video thường và Reels nằm ở 2 nhánh khác nhau của Fanpage
  for (const [nhanh, them] of [
    ['videos', { type: 'uploaded' }],
    ['video_reels', {}],
  ]) {
    for (const truong of TRUONG_FB) {
      try {
        const j = await layJson(
          `https://graph.facebook.com/${V}/${fb.page_id}/${nhanh}?` +
            new URLSearchParams({
              ...them,
              fields: truong,
              limit: '50',
              access_token: fb.page_token,
            }),
        );
        for (const x of j.data || []) {
          const cu = out.get(x.id);
          out.set(x.id, {
            id: x.id,
            luc: Date.parse(x.created_time),
            xem: so(x.views) || cu?.xem || 0,
            thich: so(x.likes?.summary?.total_count),
            binh_luan: so(x.comments?.summary?.total_count),
            tieu_de: String(x.title || x.description || '').split('\n')[0],
            reel: nhanh === 'video_reels',
          });
        }
        break; // lấy được rồi, khỏi thử bộ trường rút gọn
      } catch (e) {
        loi = e;
      }
    }
  }
  if (!out.size && loi) throw loi;
  const ds = [...out.values()];
  // Lượt xem: Facebook để ở số liệu chi tiết của từng video (cần app có thêm quyền read_insights).
  // Không lấy được thì thôi, giờ vàng tính theo lượt thích + bình luận.
  if (ds.length && !ds.some((v) => v.xem > 0)) {
    for (let i = 0; i < ds.length; i += 50) {
      const nhom = ds.slice(i, i + 50);
      try {
        const j = await layJson(
          `https://graph.facebook.com/${V}/?` +
            new URLSearchParams({
              ids: nhom.map((v) => v.id).join(','),
              fields:
                'video_insights.metric(total_video_views,fb_reels_total_plays,blue_reels_play_count)',
              access_token: fb.page_token,
            }),
        );
        for (const v of nhom) {
          const sl = j[v.id]?.video_insights?.data || [];
          v.xem = Math.max(0, ...sl.map((m) => so(m.values?.[0]?.value)));
        }
      } catch {
        break;
      }
    }
  }
  return ds.map(({ reel, ...v }) => v);
}

async function layTikTok(kid) {
  if (!tiktokXemDuocKenh(kid))
    throw Object.assign(
      new Error('TikTok chưa cấp quyền xem video đã đăng: bấm "Cấp quyền xem kênh TikTok"'),
      { can_quyen: true },
    );
  const out = [];
  let cursor;
  for (let i = 0; i < 3; i++) {
    let d;
    try {
      d = await goiTikTok(
        '/video/list/?fields=id,create_time,title,video_description,view_count,like_count,comment_count,share_count',
        { max_count: 20, ...(cursor ? { cursor } : {}) },
        kid,
      );
    } catch (e) {
      if (/scope|permission|access_token_invalid/i.test(e.message)) {
        throw Object.assign(
          new Error(
            'TikTok chưa cấp quyền xem video đã đăng (video.list): bấm "Cấp quyền xem kênh TikTok". Nếu TikTok báo lỗi thì người bán cần thêm quyền video.list cho app TikTok.',
          ),
          { can_quyen: true },
        );
      }
      throw e;
    }
    for (const v of d.videos || []) {
      out.push({
        id: String(v.id),
        luc: so(v.create_time) * 1000,
        xem: so(v.view_count),
        thich: so(v.like_count),
        binh_luan: so(v.comment_count),
        tieu_de: String(v.title || v.video_description || ''),
      });
    }
    if (!d.has_more || !d.cursor) break;
    cursor = d.cursor;
  }
  return out;
}

const LAY = { youtube: layYouTube, facebook: layFacebook, tiktok: layTikTok };
const dangLay = {};

export const daKetNoi = (kid) => HS.daKetNoi(kid);

// Lấy lại dữ liệu kênh (nhớ 12 tiếng; epBuoc = lấy ngay)
export async function xemKenh(kid, epBuoc = false) {
  const lay = LAY[HS.ntCua(kid)];
  if (!lay) return null;
  if (!daKetNoi(kid)) {
    if (KENH[kid]) {
      delete KENH[kid];
      ghiJson(FILE, KENH);
    }
    return null;
  }
  const cu = KENH[kid];
  if (HS.cachDang(kid) === 'trinh-duyet') return cu || null; // kênh chuột bay không đọc được số liệu qua cổng chính thức: dùng giờ vàng chung
  if (!epBuoc && cu && Date.now() - cu.luc < 12 * GIO) return cu;
  if (!dangLay[kid]) {
    dangLay[kid] = (async () => {
      try {
        const ds = (await lay(kid))
          .filter((v) => v.luc > 0)
          .sort((a, b) => b.luc - a.luc)
          .slice(0, 120);
        KENH[kid] = { luc: Date.now(), ds, loi: '' };
      } catch (e) {
        KENH[kid] = {
          luc: Date.now(),
          ds: cu?.ds || [],
          loi: e.message,
          can_quyen: Boolean(e.can_quyen),
        };
      }
      ghiJson(FILE, KENH);
      return KENH[kid];
    })().finally(() => {
      delete dangLay[kid];
    });
  }
  return dangLay[kid];
}

// Video phần mềm tải lên trước rồi HẸN GIỜ ngay trên nền tảng: Facebook ghi "ngày tạo" là lúc tải lên chứ không phải
// lúc lên bài. Nhớ lại giờ lên bài thật để giờ vàng không bị tính lệch sang giờ tải lên.
export function ghiGioThat(kid, id, luc) {
  if (!id || !luc || HS.ntCua(kid) === 'youtube') return;
  KENH.gio_that = KENH.gio_that || {};
  const m = { ...(KENH.gio_that[kid] || {}), [String(id)]: Math.floor(luc) };
  const giu = Object.entries(m)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 400);
  KENH.gio_that[kid] = Object.fromEntries(giu);
  ghiJson(FILE, KENH);
}

export function duLieu(kid) {
  if (!daKetNoi(kid) || !KENH[kid]) return null;
  const that = KENH.gio_that?.[kid];
  if (!that) return KENH[kid];
  return {
    ...KENH[kid],
    ds: (KENH[kid].ds || []).map((v) => (that[v.id] ? { ...v, luc: that[v.id] } : v)),
  };
}

// Kênh bị xóa khỏi hồ sơ: bỏ luôn số liệu đã lưu
export function xoaDuLieu(kid) {
  if (kid === 'gio_that') return;
  delete KENH[kid];
  if (KENH.gio_that) delete KENH.gio_that[kid];
  ghiJson(FILE, KENH);
}

// Vài tiêu đề được xem nhiều nhất trên các kênh (AI tham khảo giọng, không chép).
// cacKid: chỉ lấy trong các kênh này (kênh của đúng hồ sơ đang viết, để shop này không lẫn giọng shop kia)
export function tieuDeTot(soLuong = 6, cacKid = null) {
  const tat = [];
  for (const kid of cacKid || HS.tatCaKenh().map((k) => k.id))
    for (const v of duLieu(kid)?.ds || []) if (v.tieu_de && (v.xem > 0 || v.thich > 0)) tat.push(v);
  const out = [];
  for (const v of tat.sort((a, b) => (b.xem || b.thich * 20) - (a.xem || a.thich * 20))) {
    const t = v.tieu_de.replace(/\s+/g, ' ').trim();
    if (t.length >= 8 && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    if (out.length >= soLuong) break;
  }
  if (out.length < soLuong) {
    for (const kid of cacKid || HS.tatCaKenh().map((k) => k.id))
      for (const v of duLieu(kid)?.ds || []) {
        const t = String(v.tieu_de || '')
          .replace(/\s+/g, ' ')
          .trim();
        if (t.length >= 8 && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
        if (out.length >= soLuong) return out;
      }
  }
  return out;
}
