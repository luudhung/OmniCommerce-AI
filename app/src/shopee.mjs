// SHOPEE VIDEO qua Shopee Open Platform v2 (cổng chính thức, không giả lập trình duyệt, không giữ mật khẩu).
//   - Kết nối: chủ shop bấm Kết nối > đăng nhập Kênh Người Bán Shopee > Xác nhận ủy quyền. Shopee trả code + shop_id
//     về http://localhost:<cổng>/oauth/shopee (hoặc qua trang chuyển tiếp shopee.chuyen_tiep), đổi lấy access_token (4 giờ)
//     + refresh_token (30 ngày, mỗi lần làm mới lại được 30 ngày). Ủy quyền của shop hết sau 365 ngày thì bấm Kết nối lại.
//   - Đăng: tải video lên (media: init > upload part > complete > chờ xử lý) > lấy ảnh bìa > edit_video_info
//     (chú thích tối đa 150 ký tự, GHIM tối đa 6 sản phẩm của shop, Duet / Stitch, nhãn AI, hẹn giờ 15 phút tới 30 ngày)
//     > post_video. Hẹn giờ do Shopee giữ: tắt máy vẫn lên bài.
//   - Sản phẩm để ghim: lấy từ chính shop đã kết nối (product.search_item / get_item_list + get_item_base_info).
//   - Khóa app của LDH (Partner ID + Partner Key) điền ở config.json > shopee. Chưa có thì nút Kết nối mờ.
//   - Chạy thử không cần Shopee: đặt biến môi trường LDH_SHOPEE_GIA=1 (ủy quyền giả, sản phẩm mẫu, đăng giả).
// Tên API theo tài liệu Shopee Open Platform v2 (module media / media_space, video, product). Shopee đổi tên module thì sửa ở MOD_TAI.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { banCfg, biMatKenh, ghiBiMatKenh, ngu } from './config.mjs';

const GOC = '/api/v2/';
export const GIA = process.env.LDH_SHOPEE_GIA === '1';
export class LoiShopee extends Error {}

const cfg = () => banCfg().shopee || {};
const pid = () => Number(cfg().partner_id) || 0;
const pkey = () => String(cfg().partner_key || '');
const may = () =>
  cfg().sandbox
    ? 'https://partner.test-stable.shopeemobile.com'
    : 'https://partner.shopeemobile.com';
const ky = (duong, ts, at = '', shop = '') =>
  crypto.createHmac('sha256', pkey()).update(`${pid()}${duong}${ts}${at}${shop}`).digest('hex');
export const coApp = () => GIA || (pid() > 0 && pkey().length >= 16);

const LOI_DE_HIEU = {
  error_auth: 'Ủy quyền Shopee đã hết hạn hoặc bị gỡ: vào Cài đặt › Hồ sơ bấm Kết nối lại Shopee',
  invalid_access_token: 'Ủy quyền Shopee đã hết hạn: bấm Kết nối lại Shopee',
  invalid_acceess_token: 'Ủy quyền Shopee đã hết hạn: bấm Kết nối lại Shopee',
  error_permission:
    'App Shopee của LDH chưa được cấp quyền Video / Sản phẩm (LDH cần xin thêm quyền trên Shopee Open Platform)',
  user_no_linked:
    'Shop chưa bật Shopee Video (mở app Shopee › Tôi › Shopee Video để kích hoạt trước)',
  user_banned: 'Tài khoản Shopee Video của shop đang bị hạn chế đăng',
  copyright_not_agree:
    'Shop chưa đồng ý điều khoản bản quyền của Shopee Video: mở app Shopee › Shopee Video, đăng thử 1 video để đồng ý rồi đăng lại',
  error_rate_limit: 'Shopee đang giới hạn số lần gọi, thử lại sau ít phút',
  error_limit: 'Shopee đang giới hạn số lần gọi, thử lại sau ít phút',
};
function loiShopee(j, ten = 'Shopee') {
  const ma = String(j?.error || '');
  const e = new LoiShopee(LOI_DE_HIEU[ma] || `${ten}: ${ma}${j?.message ? ' - ' + j.message : ''}`);
  e.ma = ma;
  e.can_ket_noi = /auth|access_token|acceess_token|refresh_token/.test(ma);
  return e;
}

// ---------- Gọi API ----------
async function goiCong(api, body) {
  const duong = GOC + api;
  const ts = Math.floor(Date.now() / 1000);
  const q = new URLSearchParams({
    partner_id: pid(),
    timestamp: ts,
    sign: ky(duong, ts),
  });
  const r = await fetch(`${may()}${duong}?${q}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, partner_id: pid() }),
    signal: AbortSignal.timeout(30000),
  });
  const j = await r.json().catch(() => ({ error: 'http_' + r.status }));
  if (j.error) throw loiShopee(j);
  return j;
}

// Link ủy quyền shop (redirect phải nằm trong tên miền đã khai cho app trên Shopee Open Platform)
export function linkUyQuyen(redirect) {
  const duong = GOC + 'shop/auth_partner';
  const ts = Math.floor(Date.now() / 1000);
  return (
    `${may()}${duong}?` +
    new URLSearchParams({
      partner_id: pid(),
      timestamp: ts,
      sign: ky(duong, ts),
      redirect,
    })
  );
}

// Nhận code + shop_id sau khi chủ shop xác nhận: đổi lấy token, đọc tên shop
export async function nhanUyQuyen(kid, code, shopId) {
  let tk;
  if (GIA) tk = { access_token: 'gia', refresh_token: 'gia', expire_in: 14400 };
  else tk = await goiCong('auth/token/get', { code, shop_id: Number(shopId) });
  ghiBiMatKenh(kid, null);
  ghiBiMatKenh(kid, {
    shop_id: String(shopId),
    access_token: tk.access_token,
    refresh_token: tk.refresh_token,
    het_han_luc: Date.now() + (tk.expire_in || 14400) * 1000,
    uy_quyen_luc: Date.now(),
  });
  let ten = GIA ? `Shop thử ${shopId}` : '';
  if (!GIA) {
    try {
      const s = await goi(kid, 'shop/get_shop_info');
      ten = s.shop_name || '';
    } catch {
      /* lấy tên sau */
    }
  }
  ghiBiMatKenh(kid, { ten: ten || `Shop ${shopId}` });
  return ten || `Shop ${shopId}`;
}

const dangLamMoi = new Map();
async function token(kid) {
  const b = biMatKenh(kid);
  if (!b?.refresh_token)
    throw Object.assign(new LoiShopee('Chưa kết nối Shopee (Cài đặt › Hồ sơ và kênh)'), {
      can_ket_noi: true,
    });
  if (GIA) return 'gia';
  if (b.access_token && b.het_han_luc > Date.now() + 300000) return b.access_token;
  if (!dangLamMoi.has(kid)) {
    dangLamMoi.set(
      kid,
      (async () => {
        try {
          const j = await goiCong('auth/access_token/get', {
            refresh_token: b.refresh_token,
            shop_id: Number(b.shop_id),
          });
          ghiBiMatKenh(kid, {
            access_token: j.access_token,
            refresh_token: j.refresh_token || b.refresh_token,
            het_han_luc: Date.now() + (j.expire_in || 14400) * 1000,
          });
          return j.access_token;
        } catch (e) {
          e.can_ket_noi = true;
          if (!LOI_DE_HIEU[e.ma])
            e.message =
              'Shopee hết hạn kết nối: vào Cài đặt › Hồ sơ bấm Kết nối lại Shopee (' +
              e.message +
              ')';
          throw e;
        } finally {
          dangLamMoi.delete(kid);
        }
      })(),
    );
  }
  return dangLamMoi.get(kid);
}

// Gọi API của shop: q = tham số trên link (GET), body = JSON (POST), form = FormData (POST)
export async function goi(kid, api, { q = {}, body = null, form = null, cho = 60000 } = {}) {
  const at = await token(kid);
  const shop = String(biMatKenh(kid)?.shop_id || '');
  const duong = GOC + api;
  const ts = Math.floor(Date.now() / 1000);
  const qs = new URLSearchParams({
    ...q,
    partner_id: pid(),
    timestamp: ts,
    access_token: at,
    shop_id: shop,
    sign: ky(duong, ts, at, shop),
  });
  const opt = form
    ? { method: 'POST', body: form }
    : body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : { method: 'GET' };
  const r = await fetch(`${may()}${duong}?${qs}`, {
    ...opt,
    signal: AbortSignal.timeout(cho),
  });
  const j = await r.json().catch(() => ({ error: 'http_' + r.status }));
  if (j.error) throw loiShopee(j);
  return j.response || j;
}

// ---------- Sản phẩm của shop (để ghim vào video) ----------
const MAU = [
  { id: '100001', ten: 'Máy ấp trứng mini 56 trứng tự đảo', gia: 890000 },
  { id: '100002', ten: 'Khay ấp trứng gà vịt cút đa năng', gia: 120000 },
  { id: '100003', ten: 'Bóng đèn sưởi ấm gà con 100W', gia: 45000 },
  { id: '100004', ten: 'Máng ăn tự động cho gà 5kg', gia: 69000 },
];
const nhoSp = new Map(); // kid -> { luc, ds }
export async function sanPham(kid, tuKhoa = '') {
  const tk = String(tuKhoa || '')
    .trim()
    .toLowerCase();
  if (GIA) return MAU.filter((x) => !tk || x.ten.toLowerCase().includes(tk) || x.id === tk);
  let ids = [];
  if (/^\d{5,}$/.test(tk))
    ids = [tk]; // dán mã sản phẩm
  else if (tk) {
    const r = await goi(kid, 'product/search_item', {
      q: { item_name: tuKhoa.trim(), page_size: 50, offset: 0 },
    });
    ids = (r.item_id_list || []).map(String);
  } else {
    const c = nhoSp.get(kid);
    if (c && Date.now() - c.luc < 10 * 60000) return c.ds;
    for (let offset = 0, i = 0; i < 4; i++) {
      const r = await goi(kid, 'product/get_item_list', {
        q: { offset, page_size: 50, item_status: 'NORMAL' },
      });
      ids.push(...(r.item || []).map((x) => String(x.item_id)));
      if (!r.has_next_page) break;
      offset = r.next_offset;
    }
  }
  const ds = [];
  for (let i = 0; i < ids.length && i < 200; i += 50) {
    const r = await goi(kid, 'product/get_item_base_info', {
      q: { item_id_list: ids.slice(i, i + 50).join(',') },
    });
    for (const x of r.item_list || []) {
      ds.push({
        id: String(x.item_id),
        ten: String(x.item_name || ''),
        gia: Number(x.price_info?.[0]?.current_price) || 0,
        anh: x.image?.image_url_list?.[0] || '',
      });
    }
  }
  if (!tk) nhoSp.set(kid, { luc: Date.now(), ds });
  return ds;
}

// ---------- Tải video lên (media) ----------
// Shopee đang chuyển module tải video từ media_space sang media: thử module mới trước, báo "không có API" thì dùng module cũ
const MOD_TAI = ['media', 'media_space'];
const laKhongCoApi = (e) =>
  /api_not_found|not_found|http_404|error_not_found|invalid_path|error_api/i.test(
    e.ma || e.message,
  );
async function goiTai(kid, ten, opt) {
  let loi;
  for (const m of cfg().module_tai ? [cfg().module_tai] : MOD_TAI) {
    try {
      return await goi(kid, `${m}/${ten}`, opt);
    } catch (e) {
      loi = e;
      if (!laKhongCoApi(e)) throw e;
    }
  }
  throw loi;
}

const md5 = (buf) => crypto.createHash('md5').update(buf).digest('hex');
async function taiVideo(kid, file, bao) {
  const kich = fs.statSync(file).size;
  const KHUC = 4 * 1024 * 1024; // Shopee nhận từng khúc 4 MB (khúc cuối nhỏ hơn)
  const h = crypto.createHash('md5');
  await new Promise((ok, hong) =>
    fs
      .createReadStream(file)
      .on('data', (d) => h.update(d))
      .on('end', ok)
      .on('error', hong),
  );
  const init = await goiTai(kid, 'init_video_upload', {
    body: { file_md5: h.digest('hex'), file_size: kich },
  });
  const vid = init.video_upload_id;
  if (!vid) throw new LoiShopee('Shopee không trả mã tải video');
  const bd = Date.now();
  const so = Math.ceil(kich / KHUC);
  const fd = fs.openSync(file, 'r');
  try {
    for (let i = 0; i < so; i++) {
      const buf = Buffer.alloc(Math.min(KHUC, kich - i * KHUC));
      fs.readSync(fd, buf, 0, buf.length, i * KHUC);
      const form = new FormData();
      form.append('video_upload_id', vid);
      form.append('part_seq', String(i));
      form.append('content_md5', md5(buf));
      form.append('part_content', new Blob([buf], { type: 'video/mp4' }), 'video.mp4');
      bao?.(`Tải video lên Shopee ${Math.round(((i + 1) / so) * 100)}%`);
      await goiTai(kid, 'upload_video_part', { form, cho: 180000 });
    }
  } finally {
    fs.closeSync(fd);
  }
  await goiTai(kid, 'complete_video_upload', {
    body: {
      video_upload_id: vid,
      part_seq_list: [...Array(so).keys()],
      report_data: { upload_cost: Date.now() - bd },
    },
  });
  // Chờ Shopee xử lý video (thường dưới 1-2 phút)
  for (let i = 0; i < 60; i++) {
    await ngu(5000);
    const r = await goiTai(kid, 'get_video_upload_result', {
      q: { video_upload_id: vid },
    });
    const tt = String(r.status || '').toUpperCase();
    if (tt === 'SUCCEEDED') return vid;
    if (tt === 'FAILED' || tt === 'CANCELLED')
      throw new LoiShopee('Shopee xử lý video lỗi: ' + (r.message || r.fail_reason || tt));
  }
  throw new LoiShopee('Shopee xử lý video quá lâu, thử đăng lại sau');
}

// ---------- Đăng Shopee Video ----------
// o: { chuThich, sanPham: [{ id, ten }], henLuc, tuyChon: { duet, stitch, ai } }
export async function dang(kid, file, o = {}, bao = null) {
  const sp = (o.sanPham || []).filter((x) => x && /^\d+$/.test(String(x.id))).slice(0, 6);
  const hen = o.henLuc && o.henLuc - Date.now() >= 15 * 60000 ? o.henLuc : 0;
  const chu = Array.from(String(o.chuThich || ''))
    .slice(0, 150)
    .join('');
  const tc = o.tuyChon || {};
  if (GIA) {
    await ngu(800);
    const id = 'gia' + Date.now();
    console.log(
      `[shopee gia] dang ${kid}: "${chu}" | ghim ${sp.map((x) => x.id).join(',') || 'khong'} | hen ${hen ? new Date(hen).toISOString() : 'khong'}`,
    );
    return {
      link: 'https://shopee.vn/',
      id,
      ...(hen ? { da_hen: true } : {}),
      ghi_chu: `Chạy thử (không gửi Shopee)${sp.length ? `: ghim ${sp.length} sản phẩm` : ''}`,
    };
  }
  const vid = await taiVideo(kid, file, bao);
  bao?.('Lấy ảnh bìa');
  let bia = '';
  try {
    const r = await goi(kid, 'video/get_cover_list', {
      q: { video_upload_id: vid },
    });
    const ds = r.cover_list || r.cover_image_url_list || r.cover_url_list || r.list || [];
    bia =
      typeof ds[0] === 'string'
        ? ds[0]
        : ds[0]?.cover_image_url || ds[0]?.url || ds[0]?.image_url || '';
  } catch {
    /* để trống, Shopee báo lỗi thì thấy */
  }
  bao?.('Ghi chú thích, ghim sản phẩm');
  const ed = await goi(kid, 'video/edit_video_info', {
    body: {
      video_upload_list: [
        {
          video_upload_id: vid,
          caption: chu,
          cover_image_url: bia,
          ...(sp.length ? { item_info: sp.map((x) => ({ item_id: Number(x.id) })) } : {}),
          allow_info: {
            allow_duet: tc.duet !== false,
            allow_stitch: tc.stitch !== false,
          },
          scheduled_info: hen
            ? { scheduled_post: true, scheduled_post_time: Math.floor(hen) }
            : { scheduled_post: false },
        },
      ],
      aigc_label: Boolean(tc.ai),
    },
  });
  const hongSua = (ed.failure_list || [])[0];
  if (hongSua)
    throw new LoiShopee(
      'Shopee không nhận thông tin video: ' + (hongSua.failed_reason || 'không rõ lý do'),
    );
  bao?.(hen ? 'Hẹn giờ trên Shopee' : 'Đăng');
  const p = await goi(kid, 'video/post_video', {
    body: { video_upload_id_list: [vid] },
  });
  const hong = (p.failure_list || [])[0];
  if (hong)
    throw new LoiShopee(
      'Shopee từ chối đăng: ' +
        (LOI_DE_HIEU[hong.failed_reason] || hong.failed_reason || 'không rõ lý do'),
    );
  const postId = String(p.success_list?.[0]?.post_id || '');
  const gio = hen
    ? new Date(hen).toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      })
    : '';
  return {
    link: 'https://banhang.shopee.vn/',
    id: postId || vid,
    ...(hen ? { da_hen: true } : {}),
    ghi_chu: [
      hen
        ? `Đã tải lên Shopee, Shopee tự đăng lúc ${gio}`
        : 'Shopee Video đang duyệt, vài phút nữa mới hiện',
      sp.length ? `ghim ${sp.length} sản phẩm` : '',
    ]
      .filter(Boolean)
      .join(' · '),
  };
}
