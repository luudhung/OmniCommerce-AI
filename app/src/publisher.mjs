// Đăng video qua API CHÍNH THỨC của từng nền tảng (không giả lập trình duyệt, không giữ mật khẩu).
import fs from 'node:fs';

import path from 'node:path';
import { caiDat, banCfg, biMatKenh, ngu } from './config.mjs';
import { tokenGoogle, goiTikTok as goiTikTokGoc, LoiKetNoi } from './connections.mjs';
import { ntCua, tenDayDu, cachDang } from './profiles.mjs';
import * as CB from './browser-automation.mjs';
import { tuyChonCua } from './publish-options.mjs';
export { tuyChonCua };
import { biaDangChon } from './covers.mjs';
import * as SP from './shopee.mjs';

const catKyTu = (s, n) =>
  Array.from(String(s || ''))
    .slice(0, n)
    .join('');
function catByte(s, n) {
  let out = String(s || '');
  while (Buffer.byteLength(out) > n) out = Array.from(out).slice(0, -20).join('');
  return out;
}

export function laVideoNgan(job) {
  const tt = job.thong_tin || {};
  return tt.giay > 0 && tt.giay <= 180 && tt.cao >= tt.rong;
}

// Chữ đăng thật sự của từng nền tảng: ghép hook + tiêu đề + mô tả + hashtag, cắt đúng giới hạn.
//   - YouTube có ô tiêu đề riêng: tiêu đề vào ô tiêu đề; phần mô tả = hook + mô tả + hashtag.
//   - TikTok, Facebook Reels chỉ có 1 ô chữ: hook đứng đầu (dòng người xem thấy trước), rồi tiêu đề, mô tả, hashtag.
//   - boTieuDe: video thường của Facebook có ô tiêu đề riêng nên phần mô tả không lặp lại tiêu đề.
export function chuDang(job, nt, { boTieuDe = false, kid = '' } = {}) {
  const c = chuDangGoc(job, nt, { boTieuDe });
  // 🛒 YouTube / Facebook: bật "Gắn sản phẩm / link" ở thẻ video thì đặt link mua ở dòng đầu mô tả
  const link = kid && (nt === 'youtube' || nt === 'facebook') ? linkSanPham(job, kid) : '';
  if (link && !c.mo_ta.includes(link))
    c.mo_ta = catKyTu(`🛒 Mua tại: ${link}\n\n${c.mo_ta}`, nt === 'youtube' ? 4900 : 5000);
  if (kid) themCuoi(c, nt, tuyChonCua(job, kid));
  return c;
}
// Bảng cấu hình kênh: câu chèn cuối (link, số điện thoại) + hashtag cố định thêm cuối mô tả của RIÊNG kênh này
function themCuoi(c, nt, tc) {
  const cau = String(tc.cau_cuoi || '').trim();
  const thuong = c.mo_ta.toLowerCase();
  const daCo = (h) => c.mo_ta.toLowerCase().split(/\s+/).includes(h.toLowerCase());
  const tag = String(tc.tag_cuoi || '')
    .split(/\s+/)
    .filter((h) => h && !daCo(h));
  if (nt === 'shopee') {
    // Shopee 150 ký tự: thêm câu cuối nếu còn chỗ, rồi từng hashtag còn vừa
    let chu = c.mo_ta;
    if (
      cau &&
      !thuong.includes(cau.toLowerCase()) &&
      Array.from(`${chu} ${cau}`).length <= SHOPEE_TOI_DA
    )
      chu = `${chu} ${cau}`.trim();
    for (const h of tag)
      if (Array.from(`${chu} ${h}`).length <= SHOPEE_TOI_DA) chu = `${chu} ${h}`.trim();
    c.mo_ta = chu;
    return;
  }
  const gh = nt === 'youtube' ? 4900 : nt === 'tiktok' ? 2200 : 5000;
  const them = [cau && !thuong.includes(cau.toLowerCase()) ? cau : '', tag.join(' ')]
    .filter(Boolean)
    .join('\n');
  if (!them) return;
  const goc = Array.from(c.mo_ta);
  const cho = gh - Array.from(them).length - 2;
  c.mo_ta = catKyTu(
    (cho > 0 ? goc.slice(0, cho).join('') : '').trimEnd() + (goc.length ? '\n\n' : '') + them,
    gh,
  );
}
// Công tắc "Gắn sản phẩm / link" của kênh (chưa gạt bao giờ: bản cũ đã tick tự ghim / đã ghim tay thì coi như bật)
export function coGhim(tc) {
  return tc.ghim_bat === undefined
    ? Boolean(tc.tu_dong_sp || tc.san_pham?.length)
    : Boolean(tc.ghim_bat);
}
export function linkSanPham(job, kid) {
  const tc = tuyChonCua(job, kid);
  return coGhim(tc) && /^https:\/\/\S+$/.test(String(tc.link_sp || '')) ? String(tc.link_sp) : '';
}
function chuDangGoc(job, nt, { boTieuDe = false } = {}) {
  // Video AI viết từ bản cũ (chưa có phần Shopee): mượn nội dung TikTok rồi rút gọn
  const n = job.noi_dung?.[nt] || (nt === 'shopee' ? job.noi_dung?.tiktok : null) || {};
  const tag = (n.hashtag || []).join(' ');
  const gon = (s) => String(s || '').trim();
  const hook = gon(n.hook);
  if (nt === 'youtube') {
    const ngan = laVideoNgan(job);
    let tieuDe = (gon(n.tieu_de) || hook || path.parse(job.ten_goc || 'video').name)
      .replace(/[<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (ngan && !/#shorts/i.test(tieuDe) && Array.from(tieuDe).length <= 91) tieuDe += ' #Shorts';
    tieuDe = catKyTu(tieuDe, 100);
    const tagMoTa = tag + (ngan && !/#shorts/i.test(tag) ? ' #Shorts' : '');
    const moTa = catByte(
      [gon(n.tieu_de) ? hook : '', gon(n.mo_ta), tagMoTa.trim()]
        .filter(Boolean)
        .join('\n\n')
        .replace(/[<>]/g, ''),
      4900,
    );
    const the = [];
    let tong = 0;
    for (const h of n.hashtag || []) {
      const s = h.replace(/^#/, '');
      if (tong + s.length + 3 > 450) break;
      the.push(s);
      tong += s.length + 3;
    }
    return { tieu_de: tieuDe, mo_ta: moTa, the };
  }
  if (nt === 'shopee') return { mo_ta: chuShopee(n) };
  const dong = [];
  for (const s of [hook, boTieuDe ? '' : gon(n.tieu_de), gon(n.mo_ta)])
    if (s && !dong.some((x) => x.toLowerCase() === s.toLowerCase())) dong.push(s);
  const chu = dong.join('\n') + (tag ? `\n\n${tag}` : '');
  return { mo_ta: catKyTu(chu.trim(), nt === 'tiktok' ? 2200 : 5000) };
}

// Shopee Video: chú thích tối đa 150 ký tự (tính cả hashtag). Ưu tiên hook, rồi mô tả, rồi tiêu đề; hashtag thêm
// từng cái khi còn chỗ. Không đủ chỗ thì cắt câu ở dấu cách gần nhất.
export const SHOPEE_TOI_DA = 150;
export function chuShopee(n = {}) {
  const gon = (s) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  const dai = (s) => Array.from(s).length;
  let chu = '';
  for (const s of [gon(n.hook), gon(n.mo_ta), gon(n.tieu_de)]) {
    if (!s || chu.toLowerCase().includes(s.toLowerCase())) continue;
    const moi = chu ? `${chu} ${s}` : s;
    if (dai(moi) <= SHOPEE_TOI_DA - 12)
      chu = moi; // chừa chỗ cho ít nhất 1 hashtag
    else if (!chu)
      chu =
        Array.from(s)
          .slice(0, SHOPEE_TOI_DA - 12)
          .join('')
          .replace(/\s+\S*$/, '') + '…';
  }
  for (const h of n.hashtag || []) {
    const moi = `${chu} ${h}`.trim();
    if (dai(moi) <= SHOPEE_TOI_DA) chu = moi;
  }
  return Array.from(chu).slice(0, SHOPEE_TOI_DA).join('');
}

// Sản phẩm ghim vào video của kênh này (TikTok: giỏ hàng / liên kết sản phẩm; Shopee: tối đa 6 sản phẩm của shop)
export function sanPhamGhim(job, kid) {
  const tc = tuyChonCua(job, kid);
  if (!coGhim(tc)) return []; // công tắc tắt: không ghim
  const ds = tc.san_pham;
  return Array.isArray(ds) ? ds.filter((x) => x && x.id) : [];
}
// Tự ghim: chưa chọn tay sản phẩm nào + bật "Tự động" + AI đã nhận ra sản phẩm trong video -> { ten, tu_khoa, dac_diem }
export function ghimTuDong(job, kid) {
  if (sanPhamGhim(job, kid).length) return null;
  if (!coGhim(tuyChonCua(job, kid)) || !tuyChonCua(job, kid).tu_dong_sp) return null;
  const s = job.san_pham_video;
  if (!s?.co || !(s.ten || s.tu_khoa?.length)) return null;
  return {
    ten: s.ten || s.tu_khoa[0],
    tu_khoa: (s.tu_khoa?.length ? s.tu_khoa : [s.ten]).slice(0, 4),
    dac_diem: s.dac_diem || '',
  };
}
// Điểm khớp giữa tên sản phẩm trên sàn và sản phẩm AI thấy trong video (0..1), theo số chữ trùng (bỏ dấu)
export function diemKhop(tenSan, tu) {
  const tach = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1);
  const a = new Set(tach(tenSan));
  let tot = 0;
  for (const cum of [tu.ten, ...(tu.tu_khoa || [])]) {
    const b = tach(cum);
    if (!b.length) continue;
    tot = Math.max(tot, b.filter((w) => a.has(w)).length / b.length);
  }
  return tot;
}

// Nền tảng nào cho hẹn giờ ngay trên nền tảng (tải lên trước, tới giờ tự lên bài dù máy đã tắt).
// TikTok không có hẹn giờ trong API nên phần mềm phải tự đăng đúng giờ (máy phải đang bật).
export function henDuoc(kid) {
  const nt = ntCua(kid);
  // : chuột bay TikTok + Facebook tải lên ngay rồi chọn Lên lịch ngay trên nền tảng (tới giờ tự công khai, máy tắt vẫn lên).
  // Chưa làm cho YouTube / Shopee chuột bay: các kênh đó vẫn do phần mềm tự đăng đúng giờ.
  if (cachDang(kid) === 'trinh-duyet') return nt === 'tiktok' || nt === 'facebook';
  if (nt === 'youtube') return (caiDat().youtube.quyen_rieng_tu || 'public') === 'public';
  return nt === 'facebook' || nt === 'shopee';
}
// Nền tảng cho hẹn trước xa nhất bao lâu (mili giây). Facebook Reels: trong 29 ngày (video thường 6 tháng) nên lấy 28 ngày cho chắc.
// Shopee Video: trong 30 ngày, lấy 29. Hẹn xa hơn thì phần mềm giữ lịch, khi vào khoảng cho phép mới tải lên và hẹn trên nền tảng.
export function henToiDa(kid) {
  const nt = ntCua(kid);
  return (nt === 'facebook' ? 28 : nt === 'shopee' ? 29 : nt === 'tiktok' ? 10 : 180) * 86400000;
}
// Hẹn trên nền tảng phải trước giờ lên bài ít nhất bao lâu (Facebook 10 phút, Shopee 15 phút) + chừa thời gian tải lên
export function henToiThieu(kid) {
  return (ntCua(kid) === 'shopee' ? 18 : ntCua(kid) === 'tiktok' ? 22 : 13) * 60000;
}
const gioVn = (ms) =>
  new Date(ms).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });

// henLuc (mili giây): nếu có và nền tảng cho hẹn thì tải lên ngay + hẹn giờ lên bài, kết quả có da_hen = true
export async function dangLen(kid, job, file, { henLuc = 0 } = {}) {
  const nt = ntCua(kid);
  const hen = henLuc && henDuoc(kid) ? henLuc : 0;
  const tuDong = ghimTuDong(job, kid);
  if (cachDang(kid) === 'trinh-duyet') {
    const c = chuDang(job, nt, { kid });
    const tc = tuyChonCua(job, kid);
    const coGhim = nt === 'tiktok' || nt === 'shopee';
    return CB.dang(kid, {
      nhapYt: nt === 'youtube' ? String(job.dang?.[kid]?.yt_nhap || '') : '',
      jobId: job.id,
      tenVideo: c.tieu_de || job.ten_goc || '',
      tieuDe: c.tieu_de || '',
      moTa: c.mo_ta || '',
      file,
      quyenRiengTu: nt === 'youtube' ? tc.quyen : caiDat().youtube.quyen_rieng_tu || 'public',
      tuyChon: tc,
      anhBia: biaDangChon(job),
      anhKhung: job.anh_bia || '',
      giay: job.thong_tin?.giay || 0,
      henLuc: hen,
      sanPham: coGhim ? sanPhamGhim(job, kid) : [],
      tuDong: coGhim ? tuDong : null,
    });
  }
  if (nt === 'shopee') {
    let sp = sanPhamGhim(job, kid).filter((x) => /^\d{3,20}$/.test(x.id)); // cổng chính thức: chỉ mã số sản phẩm
    let ghiChu = '';
    if (tuDong) {
      // Cổng chính thức chỉ ghim được sản phẩm của chính shop: tìm theo từ khóa AI đoán, lấy sản phẩm khớp nhất
      let tot = null;
      for (const kw of tuDong.tu_khoa) {
        const ds = await SP.sanPham(kid, kw).catch(() => []);
        for (const x of ds || []) {
          const d = diemKhop(x.ten, tuDong);
          if (d >= 0.5 && (!tot || d > tot.d)) tot = { d, x };
        }
        if (tot?.d >= 0.8) break;
      }
      if (tot) {
        sp = [tot.x];
        ghiChu = `Tự ghim: ${tot.x.ten}`;
      } else ghiChu = `Tự ghim: shop không có sản phẩm khớp "${tuDong.ten}" (đăng không ghim)`;
    }
    const kq = await SP.dang(kid, file, {
      chuThich: chuDang(job, 'shopee', { kid }).mo_ta,
      sanPham: sp,
      henLuc: hen,
      tuyChon: tuyChonCua(job, kid),
    });
    return ghiChu ? { ...kq, ghi_chu: [kq.ghi_chu, ghiChu].filter(Boolean).join(' · ') } : kq;
  }
  if (nt === 'youtube') return dangYouTube(job, file, hen, kid);
  if (nt === 'facebook') return dangFacebook(job, file, hen, kid);
  if (nt === 'tiktok') {
    // Content Posting API của TikTok không có chỗ gắn sản phẩm: video có sản phẩm ghim phải đăng bằng chuột bay
    if (sanPhamGhim(job, kid).length)
      throw new Error(
        'TikTok: cổng chính thức không cho ghim sản phẩm. Muốn ghim giỏ hàng: ở Cài đặt › Hồ sơ bấm "Đăng nhập (chuột bay)" cho kênh này, hoặc bỏ ghim sản phẩm',
      );
    return dangTikTok(job, file, kid);
  }
  throw new Error('Nền tảng lạ: ' + nt);
}

// ---------- YouTube (Data API v3, tải lên kiểu resumable) ----------
async function loiGoogle(r) {
  const j = await r.json().catch(() => null);
  const m = j?.error?.errors?.[0]?.reason || j?.error?.message || r.status;
  if (/quotaExceeded/i.test(String(m)))
    return 'Hết hạn mức đăng YouTube hôm nay (Google giới hạn), mai đăng tiếp';
  if (/uploadLimitExceeded/i.test(String(m)))
    return 'Kênh đã đăng quá số video cho phép trong ngày';
  if (/youtubeSignupRequired/i.test(String(m))) return 'Tài khoản chưa tạo kênh YouTube';
  if (/invalidPublishAt/i.test(String(m))) return 'YouTube không nhận giờ hẹn này, chọn giờ khác';
  return String(j?.error?.message || m);
}

async function dangYouTube(job, file, henLuc = 0, kid = 'youtube') {
  const token = await tokenGoogle(kid);
  const cd = caiDat().youtube;
  const c = chuDang(job, 'youtube', { kid });
  const kichThuoc = fs.statSync(file).size;
  const meta = {
    snippet: {
      title: c.tieu_de,
      description: c.mo_ta,
      tags: c.the,
      categoryId: cd.danh_muc || '22',
      defaultLanguage: 'vi',
      defaultAudioLanguage: 'vi',
    },
    // Hẹn giờ của YouTube: tải lên ở chế độ riêng tư kèm publishAt, tới giờ YouTube tự chuyển sang công khai
    status: henLuc
      ? {
          privacyStatus: 'private',
          publishAt: new Date(henLuc).toISOString(),
          selfDeclaredMadeForKids: false,
        }
      : {
          privacyStatus: cd.quyen_rieng_tu || 'public',
          selfDeclaredMadeForKids: false,
        },
  };
  const r1 = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(kichThuoc),
        'X-Upload-Content-Type': 'video/*',
      },
      body: JSON.stringify(meta),
    },
  );
  if (!r1.ok) throw new Error('YouTube: ' + (await loiGoogle(r1)));
  const url = r1.headers.get('location');
  const r2 = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/*' },
    body: await fs.openAsBlob(file),
  });
  if (!r2.ok) throw new Error('YouTube tải lên lỗi: ' + (await loiGoogle(r2)));
  const v = await r2.json();
  const link = laVideoNgan(job)
    ? `https://www.youtube.com/shorts/${v.id}`
    : `https://youtu.be/${v.id}`;
  if (henLuc) {
    if (v.status?.publishAt)
      return {
        link,
        id: v.id,
        da_hen: true,
        ghi_chu: `Đã tải lên YouTube, YouTube tự công khai lúc ${gioVn(henLuc)}`,
      };
    return {
      link,
      id: v.id,
      da_hen: true,
      ghi_chu: `Đã tải lên YouTube ở chế độ riêng tư nhưng YouTube không ghi nhận giờ hẹn ${gioVn(henLuc)}: mở YouTube Studio đặt lại lịch`,
    };
  }
  const muon = cd.quyen_rieng_tu || 'public';
  const ghiChu =
    v.status?.privacyStatus && v.status.privacyStatus !== muon
      ? `YouTube để chế độ ${v.status.privacyStatus}`
      : '';
  return { link, id: v.id, ghi_chu: ghiChu };
}

// ---------- Facebook Fanpage (Graph API): Reels nếu hợp lệ, còn lại đăng video thường ----------
async function docFb(r) {
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const m = j.error?.error_user_msg || j.error?.message || r.status;
    if (j.error?.code === 190)
      throw new LoiKetNoi('Facebook hết hạn kết nối: vào Cài đặt bấm Kết nối lại Facebook');
    throw new Error(`Facebook: ${m}`);
  }
  return j;
}

async function dangFacebook(job, file, henLuc = 0, kid = 'facebook') {
  const fb = biMatKenh(kid);
  if (!fb?.page_token)
    throw new LoiKetNoi(`Chưa kết nối ${tenDayDu(kid)} (Cài đặt › Hồ sơ và kênh)`);
  const tt = job.thong_tin || {};
  const kieu = caiDat().facebook.kieu || 'tu-dong';
  const hopReels = tt.giay >= 3 && tt.giay <= 90 && tt.rong > 0 && tt.cao / tt.rong >= 1.6;
  if (kieu === 'reels' && !hopReels) throw new Error('Reels chỉ nhận video dọc 9:16 dài 3-90 giây');
  return kieu === 'video' || !hopReels
    ? videoThuong(job, file, { ...fb, kid }, henLuc)
    : reels(job, file, { ...fb, kid }, henLuc);
}

async function reels(job, file, fb, henLuc = 0) {
  const V = banCfg().facebook.phien_ban || 'v27.0';
  const { page_id: pageId, page_token: token } = fb;
  const api = `https://graph.facebook.com/${V}/${pageId}/video_reels`;
  const gui = (body) =>
    fetch(api, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, access_token: token }),
    }).then(docFb);
  const batDau = await gui({ upload_phase: 'start' });
  const videoId = batDau.video_id;
  const kichThuoc = fs.statSync(file).size;
  await fetch(`https://rupload.facebook.com/video-upload/${V}/${videoId}`, {
    method: 'POST',
    headers: {
      Authorization: `OAuth ${token}`,
      offset: '0',
      file_size: String(kichThuoc),
    },
    body: await fs.openAsBlob(file),
  }).then(docFb);
  const ket = {
    upload_phase: 'finish',
    video_id: videoId,
    description: chuDang(job, 'facebook', { kid: fb.kid }).mo_ta,
  };
  // Hẹn giờ của Facebook: video_state SCHEDULED + giờ lên bài (giây, phải sau lúc này ít nhất 10 phút)
  if (henLuc)
    Object.assign(ket, {
      video_state: 'SCHEDULED',
      scheduled_publish_time: Math.floor(henLuc / 1000),
    });
  else ket.video_state = 'PUBLISHED';
  await gui(ket);

  let link = `https://www.facebook.com/reel/${videoId}`;
  const ghiHen = `Đã tải lên Facebook, Facebook tự đăng Reels lúc ${gioVn(henLuc)}`;
  for (let i = 0; i < 60; i++) {
    await ngu(10000);
    const s = await fetch(
      `https://graph.facebook.com/${V}/${videoId}?` +
        new URLSearchParams({
          fields: 'status,permalink_url',
          access_token: token,
        }),
    ).then(docFb);
    if (s.permalink_url)
      link = s.permalink_url.startsWith('http')
        ? s.permalink_url
        : `https://www.facebook.com${s.permalink_url}`;
    const st = s.status || {};
    if (st.video_status === 'error' || st.processing_phase?.status === 'error') {
      throw new Error(
        'Facebook xử lý video lỗi: ' +
          (st.processing_phase?.errors?.[0]?.message || JSON.stringify(st).slice(0, 200)),
      );
    }
    // Bài hẹn giờ: xử lý xong là đủ (chưa tới giờ nên chưa "publish")
    if (
      henLuc &&
      (st.processing_phase?.status === 'complete' ||
        st.video_status === 'ready' ||
        st.publishing_phase?.publish_status === 'scheduled')
    ) {
      return {
        link: `https://business.facebook.com/latest/posts/scheduled_posts?asset_id=${pageId}`,
        id: videoId,
        da_hen: true,
        ghi_chu: ghiHen,
      };
    }
    if (!henLuc && (st.publishing_phase?.status === 'complete' || st.video_status === 'ready'))
      return { link, id: videoId };
  }
  if (henLuc)
    return {
      link: `https://business.facebook.com/latest/posts/scheduled_posts?asset_id=${pageId}`,
      id: videoId,
      da_hen: true,
      ghi_chu: ghiHen + ' (Facebook còn đang xử lý video)',
    };
  return {
    link,
    id: videoId,
    ghi_chu: 'Facebook đang xử lý video, vài phút nữa mới hiện',
  };
}

async function videoThuong(job, file, fb, henLuc = 0) {
  const V = banCfg().facebook.phien_ban || 'v27.0';
  const taoDon = async () => {
    const fd = new FormData();
    const tieuDe = catKyTu(String(job.noi_dung?.facebook?.tieu_de || '').trim(), 250);
    fd.append('access_token', fb.page_token);
    fd.append(
      'description',
      chuDang(job, 'facebook', { boTieuDe: Boolean(tieuDe), kid: fb.kid }).mo_ta,
    );
    if (tieuDe) fd.append('title', tieuDe);
    if (henLuc) {
      // Hẹn giờ: chưa công khai + giờ lên bài (giây), Facebook nhận từ 10 phút tới 6 tháng
      fd.append('published', 'false');
      fd.append('unpublished_content_type', 'SCHEDULED');
      fd.append('scheduled_publish_time', String(Math.floor(henLuc / 1000)));
    }
    fd.append('source', await fs.openAsBlob(file), path.basename(file));
    return fd;
  };
  // Facebook đang chuyển việc tải video từ máy chủ graph-video sang graph: thử máy chủ mới trước,
  // máy chủ mới trả lời rõ ràng là không nhận (không phải mất mạng giữa chừng) thì mới thử máy chủ cũ.
  let j;
  let loiDau;
  for (const may of ['graph.facebook.com', 'graph-video.facebook.com']) {
    const r = await fetch(`https://${may}/${V}/${fb.page_id}/videos`, {
      method: 'POST',
      body: await taoDon(),
    });
    if ([404, 405, 413, 500, 502, 503].includes(r.status) && !loiDau) {
      loiDau = await docFb(r).then(
        () => null,
        (e) => e,
      );
      if (loiDau instanceof LoiKetNoi) throw loiDau;
      continue;
    }
    j = await docFb(r);
    break;
  }
  if (!j) throw loiDau || new Error('Facebook không nhận video');
  const ghiChu = 'Đăng dạng video thường (không đủ điều kiện Reels: dọc 9:16, 3-90 giây)';
  if (henLuc) {
    return {
      link: `https://business.facebook.com/latest/posts/scheduled_posts?asset_id=${fb.page_id}`,
      id: j.id,
      da_hen: true,
      ghi_chu: `Đã tải lên Facebook, Facebook tự đăng lúc ${gioVn(henLuc)} (video thường)`,
    };
  }
  return {
    link: `https://www.facebook.com/${fb.page_id}/videos/${j.id}`,
    id: j.id,
    ghi_chu: ghiChu,
  };
}

// ---------- TikTok (Content Posting API) ----------
async function dangTikTok(job, file, kid = 'tiktok') {
  const goiTikTok = (duong, body) => goiTikTokGoc(duong, body, kid);
  const cfg = caiDat().tiktok;
  const kichThuoc = fs.statSync(file).size;
  const MB = 1024 * 1024;
  const motKhuc = kichThuoc <= 64 * MB;
  const khuc = motKhuc ? kichThuoc : 10 * MB;
  const soKhuc = motKhuc ? 1 : Math.floor(kichThuoc / khuc);
  const nguon = {
    source: 'FILE_UPLOAD',
    video_size: kichThuoc,
    chunk_size: khuc,
    total_chunk_count: soKhuc,
  };

  const hopThu = cfg.che_do === 'hop-thu-nhap';
  let tenKenh = biMatKenh(kid)?.username || '';
  let ghiChu = '';
  let init;
  if (hopThu) {
    init = await goiTikTok('/post/publish/inbox/video/init/', {
      source_info: nguon,
    });
  } else {
    const ci = await goiTikTok('/post/publish/creator_info/query/');
    tenKenh = ci.creator_username || tenKenh;
    if (ci.max_video_post_duration_sec && job.thong_tin?.giay > ci.max_video_post_duration_sec) {
      throw new Error(
        `TikTok chỉ cho kênh này đăng video tối đa ${ci.max_video_post_duration_sec} giây`,
      );
    }
    let quyen = cfg.quyen_rieng_tu || 'PUBLIC_TO_EVERYONE';
    if (ci.privacy_level_options && !ci.privacy_level_options.includes(quyen)) {
      ghiChu = `TikTok chưa cho đăng công khai (app đang chờ TikTok duyệt), đã đăng chế độ ${ci.privacy_level_options[0]}`;
      quyen = ci.privacy_level_options[0];
    }
    init = await goiTikTok('/post/publish/video/init/', {
      post_info: {
        title: chuDang(job, 'tiktok', { kid }).mo_ta,
        privacy_level: quyen,
        disable_comment: cfg.cho_binh_luan === false || Boolean(ci.comment_disabled),
        disable_duet: cfg.cho_duet === false || Boolean(ci.duet_disabled),
        disable_stitch: cfg.cho_stitch === false || Boolean(ci.stitch_disabled),
        video_cover_timestamp_ms: 1000,
      },
      source_info: nguon,
    });
  }

  const fd = fs.openSync(file, 'r');
  try {
    for (let i = 0; i < soKhuc; i++) {
      const dau = i * khuc;
      const cuoi = i === soKhuc - 1 ? kichThuoc - 1 : dau + khuc - 1;
      const buf = Buffer.alloc(cuoi - dau + 1);
      fs.readSync(fd, buf, 0, buf.length, dau);
      const r = await fetch(init.upload_url, {
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Range': `bytes ${dau}-${cuoi}/${kichThuoc}`,
        },
        body: buf,
      });
      if (!r.ok) throw new Error(`TikTok tải khúc ${i + 1}/${soKhuc} lỗi: ${r.status}`);
    }
  } finally {
    fs.closeSync(fd);
  }

  for (let i = 0; i < 60; i++) {
    await ngu(10000);
    const s = await goiTikTok('/post/publish/status/fetch/', {
      publish_id: init.publish_id,
    });
    if (s.status === 'FAILED')
      throw new Error('TikTok từ chối: ' + (s.fail_reason || 'không rõ lý do'));
    if (s.status === 'SEND_TO_USER_INBOX') {
      return {
        link: 'https://www.tiktok.com/',
        id: init.publish_id,
        ghi_chu: 'Đã gửi vào hộp thư TikTok: mở app TikTok › Hộp thư, bấm Đăng',
      };
    }
    if (s.status === 'PUBLISH_COMPLETE') {
      const idBai = s.publicaly_available_post_id?.[0];
      const link =
        idBai && tenKenh
          ? `https://www.tiktok.com/@${tenKenh}/video/${idBai}`
          : tenKenh
            ? `https://www.tiktok.com/@${tenKenh}`
            : 'https://www.tiktok.com/';
      return {
        link,
        id: String(idBai || init.publish_id),
        ghi_chu: ghiChu || (idBai ? '' : 'TikTok đang duyệt video, link trỏ về trang kênh'),
      };
    }
  }
  return {
    link: tenKenh ? `https://www.tiktok.com/@${tenKenh}` : 'https://www.tiktok.com/',
    id: init.publish_id,
    ghi_chu: 'TikTok xử lý lâu, xem lại trên app',
  };
}
