// Kết nối tài khoản YouTube / Facebook Fanpage / TikTok bằng OAuth chính thức.
// Chủ kênh tự đăng nhập và bấm "Cho phép" trên trang của nền tảng; phần mềm chỉ giữ mã truy cập trên máy.
// Mỗi KÊNH (1 ô trong hồ sơ, xem profiles.mjs) kết nối riêng và giữ token riêng theo mã kênh.
import crypto from 'node:crypto';
import { banCfg, biMat, biMatKenh, ghiBiMatKenh } from './config.mjs';
import * as HS from './profiles.mjs';
import * as CB from './browser-automation.mjs';
import * as SP from './shopee.mjs';

const cho = new Map(); // state -> { nt (google | facebook | tiktok), kid, verifier, redirect, luc }
const TT = 'https://open.tiktokapis.com/v2';
const NOI_KET_NOI = 'Cài đặt › Hồ sơ và kênh';
const ntOauth = (kid) => (HS.ntCua(kid) === 'youtube' ? 'google' : HS.ntCua(kid));

export class LoiKetNoi extends Error {}

function redirectUri(nt, cong) {
  const ban = banCfg();
  if (nt !== 'google' && ban.trang_chuyen_tiep) return ban.trang_chuyen_tiep;
  return nt === 'google'
    ? `http://127.0.0.1:${cong}/oauth/google`
    : `http://localhost:${cong}/oauth/${nt}`;
}

export function coApp(nt) {
  const b = banCfg();
  if (nt === 'google' || nt === 'youtube')
    return Boolean(b.google.client_id && b.google.client_secret);
  if (nt === 'facebook') return Boolean(b.facebook.app_id && b.facebook.app_secret);
  if (nt === 'tiktok') return Boolean(b.tiktok.client_key && b.tiktok.client_secret);
  if (nt === 'shopee') return SP.coApp();
  return false;
}

// Quyền TikTok để xem danh sách video đã đăng (tìm giờ vàng theo kênh)
const QUYEN_XEM_TIKTOK = 'video.list';
export function tiktokXemDuocKenh(kid = 'tiktok', bm) {
  const t = biMatKenh(kid, bm);
  // Bản kết nối cũ chưa ghi lại quyền: cứ để thử, TikTok từ chối thì báo sau
  return (
    Boolean(t?.refresh_token) &&
    (t.quyen === undefined ||
      String(t.quyen)
        .split(/[,\s]+/)
        .includes(QUYEN_XEM_TIKTOK))
  );
}

// kid: mã kênh cần kết nối. xemKenh: xin thêm quyền xem video đã đăng (TikTok)
export function linkKetNoi(kid, cong, { xemKenh = false } = {}) {
  if (!HS.kenh(kid))
    throw new LoiKetNoi(
      'Không thấy kênh này (có thể đã bị xóa khỏi hồ sơ): tải lại trang rồi bấm Kết nối',
    );
  const nt = ntOauth(kid);
  if (!coApp(nt))
    throw new LoiKetNoi('Bản cài chưa có app của nền tảng này (người bán cần điền config.json)');
  const b = banCfg();
  const state = `${nt}.${cong}.${crypto.randomBytes(12).toString('hex')}`;
  const verifier = crypto.randomBytes(32).toString('base64url');
  const redirect = redirectUri(nt, cong);
  for (const [k, v] of cho) if (Date.now() - v.luc > 30 * 60 * 1000) cho.delete(k);
  cho.set(state, { nt, kid, verifier, redirect, luc: Date.now() });
  if (nt === 'google') {
    return (
      'https://accounts.google.com/o/oauth2/v2/auth?' +
      new URLSearchParams({
        client_id: b.google.client_id,
        redirect_uri: redirect,
        response_type: 'code',
        scope:
          'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
        access_type: 'offline',
        prompt: 'consent select_account',
        include_granted_scopes: 'true',
        state,
        code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
      })
    );
  }
  if (nt === 'facebook') {
    return (
      `https://www.facebook.com/${b.facebook.phien_ban}/dialog/oauth?` +
      new URLSearchParams({
        client_id: b.facebook.app_id,
        redirect_uri: redirect,
        state,
        response_type: 'code',
        scope: b.facebook.quyen,
      })
    );
  }
  if (nt === 'tiktok') {
    const quyen = String(b.tiktok.quyen || 'user.info.basic,video.publish,video.upload')
      .split(/[,\s]+/)
      .filter(Boolean);
    if (xemKenh && !quyen.includes(QUYEN_XEM_TIKTOK)) quyen.push(QUYEN_XEM_TIKTOK);
    const q = {
      client_key: b.tiktok.client_key,
      response_type: 'code',
      redirect_uri: redirect,
      state,
      scope: quyen.join(','),
    };
    if (b.tiktok.pkce !== false)
      Object.assign(q, {
        code_challenge: crypto.createHash('sha256').update(verifier).digest('hex'),
        code_challenge_method: 'S256',
      });
    return 'https://www.tiktok.com/v2/auth/authorize/?' + new URLSearchParams(q);
  }
  if (nt === 'shopee') {
    // Shopee không gửi lại "state": gắn state vào chính link nhận (Shopee nối thêm code + shop_id)
    const tram = String(b.shopee?.chuyen_tiep || '');
    const nhan = tram
      ? `${tram}${tram.includes('?') ? '&' : '?'}state=${encodeURIComponent(state)}`
      : `http://localhost:${cong}/oauth/shopee?state=${encodeURIComponent(state)}`;
    cho.get(state).redirect = nhan;
    if (SP.GIA)
      return `http://localhost:${cong}/oauth/shopee?state=${encodeURIComponent(state)}&code=gia&shop_id=${100000 + Math.floor(Math.random() * 900000)}`;
    return SP.linkUyQuyen(nhan);
  }
  throw new LoiKetNoi('Nền tảng lạ: ' + kid);
}

async function docJsonTraVe(r, ten) {
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const m =
      j.error_description ||
      j.error?.message ||
      j.error?.description ||
      j.message ||
      (typeof j.error === 'string' ? j.error : '') ||
      r.status;
    throw new LoiKetNoi(`${ten}: ${m}`);
  }
  return j;
}

// ---------- 1 tài khoản chỉ nằm trong 1 kênh ----------
// Hay gặp: tạo hồ sơ shop thứ 2, bấm Kết nối TikTok nhưng trình duyệt vẫn đang đăng nhập TikTok của shop thứ nhất.
// Nếu nhận luôn thì video shop này sẽ lên nhầm kênh shop kia, nên phải báo rõ và không nhận.
const CACH_DOI = {
  tiktok:
    'Muốn nối TikTok khác: mở tiktok.com trên trình duyệt này, đổi sang tài khoản đó, rồi bấm Kết nối lại.',
  youtube:
    'Muốn nối kênh khác: bấm Kết nối lại, khi Google hỏi thì chọn đúng tài khoản / kênh YouTube đó.',
  facebook:
    'Muốn nối Fanpage khác: bấm Kết nối lại, khi Facebook hỏi quyền thì bấm "Chỉnh sửa quyền truy cập" và tick thêm Fanpage đó.',
  shopee:
    'Muốn nối shop khác: đăng xuất Kênh Người Bán Shopee trên trình duyệt, đăng nhập shop đó rồi bấm Kết nối lại.',
};
// Kênh khác đang giữ đúng tài khoản này (không có thì null)
function kenhDangGiu(kid, ma, bm = biMat()) {
  if (!ma) return null;
  const nt = HS.ntCua(kid);
  return (
    HS.tatCaKenh().find(
      (k) =>
        k.id !== kid &&
        k.nt === nt &&
        HS.daKetNoi(k.id, bm) &&
        HS.dinhDanh(k.id, bm) === String(ma),
    ) || null
  );
}
function tuChoiNeuTrung(kid, ma, ten) {
  const k = kenhDangGiu(kid, ma);
  if (!k) return;
  const nt = HS.ntCua(kid);
  throw new LoiKetNoi(
    `${HS.TEN_NT[nt]}${ten ? ` "${ten}"` : ''} đã kết nối ở hồ sơ "${HS.lay(k.ho_so)?.ten || ''}" rồi. ${CACH_DOI[nt]}`,
  );
}

// Nhận mã sau khi chủ kênh bấm Cho phép (trang chuyển về máy hoặc dán link)
export async function nhanMa(params) {
  const state = params.get('state') || '';
  const phien = cho.get(state);
  if (!phien) throw new LoiKetNoi('Phiên kết nối đã hết hạn, bấm Kết nối lại');
  if (params.get('error'))
    throw new LoiKetNoi(
      params.get('error_description') || params.get('error_reason') || params.get('error'),
    );
  const code = params.get('code');
  if (!code) throw new LoiKetNoi('Không nhận được mã từ nền tảng');
  cho.delete(state);
  const b = banCfg();
  const { kid } = phien;
  if (!HS.kenh(kid)) throw new LoiKetNoi('Kênh này đã bị xóa khỏi hồ sơ trong lúc kết nối');

  if (phien.nt === 'google') {
    const tk = await docJsonTraVe(
      await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: b.google.client_id,
          client_secret: b.google.client_secret,
          redirect_uri: phien.redirect,
          grant_type: 'authorization_code',
          code_verifier: phien.verifier,
        }),
      }),
      'Google',
    );
    if (!tk.refresh_token)
      throw new LoiKetNoi(
        'Google không trả mã làm mới: gỡ quyền app ở myaccount.google.com/permissions rồi kết nối lại',
      );
    const kenh = await docJsonTraVe(
      await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
        headers: { Authorization: `Bearer ${tk.access_token}` },
      }),
      'YouTube',
    );
    const k = kenh.items?.[0];
    if (!k)
      throw new LoiKetNoi('Tài khoản Google này chưa có kênh YouTube: tạo kênh rồi kết nối lại');
    tuChoiNeuTrung(kid, k.id, k.snippet.title);
    ghiBiMatKenh(kid, null);
    ghiBiMatKenh(kid, {
      access_token: tk.access_token,
      refresh_token: tk.refresh_token,
      het_han_luc: Date.now() + tk.expires_in * 1000,
      kenh: k.snippet.title,
      kenh_id: k.id,
      anh: k.snippet.thumbnails?.default?.url || '',
    });
    return { nt: 'youtube', kid, ten: k.snippet.title };
  }

  if (phien.nt === 'facebook') {
    const V = b.facebook.phien_ban;
    const ngan = await docJsonTraVe(
      await fetch(
        `https://graph.facebook.com/${V}/oauth/access_token?` +
          new URLSearchParams({
            client_id: b.facebook.app_id,
            client_secret: b.facebook.app_secret,
            redirect_uri: phien.redirect,
            code,
          }),
      ),
      'Facebook',
    );
    const dai = await docJsonTraVe(
      await fetch(
        `https://graph.facebook.com/${V}/oauth/access_token?` +
          new URLSearchParams({
            grant_type: 'fb_exchange_token',
            client_id: b.facebook.app_id,
            client_secret: b.facebook.app_secret,
            fb_exchange_token: ngan.access_token,
          }),
      ),
      'Facebook',
    );
    const ds = await docJsonTraVe(
      await fetch(
        `https://graph.facebook.com/${V}/me/accounts?` +
          new URLSearchParams({
            fields: 'id,name,access_token',
            limit: '100',
            access_token: dai.access_token,
          }),
      ),
      'Facebook',
    );
    const trang = (ds.data || []).filter((p) => p.access_token);
    if (!trang.length)
      throw new LoiKetNoi(
        'Tài khoản Facebook này không quản trị Fanpage nào (hoặc chưa tick chọn Fanpage khi cho phép)',
      );
    // Fanpage chưa nằm ở kênh nào khác: còn đúng 1 trang thì nhận luôn, nhiều trang thì để chủ kênh chọn
    const conTrong = trang.filter((p) => !kenhDangGiu(kid, p.id));
    if (!conTrong.length) tuChoiNeuTrung(kid, trang[0].id, trang.length === 1 ? trang[0].name : '');
    ghiBiMatKenh(kid, null);
    if (conTrong.length === 1) {
      ghiBiMatKenh(kid, {
        page_id: conTrong[0].id,
        page_ten: conTrong[0].name,
        page_token: conTrong[0].access_token,
      });
      return { nt: 'facebook', kid, ten: conTrong[0].name };
    }
    ghiBiMatKenh(kid, {
      cho_chon: trang.map((p) => ({
        id: p.id,
        name: p.name,
        access_token: p.access_token,
      })),
    });
    return { nt: 'facebook', kid, ten: '', can_chon: true };
  }

  if (phien.nt === 'tiktok') {
    const body = {
      client_key: b.tiktok.client_key,
      client_secret: b.tiktok.client_secret,
      code,
      grant_type: 'authorization_code',
      redirect_uri: phien.redirect,
    };
    if (b.tiktok.pkce !== false) body.code_verifier = phien.verifier;
    const j = await docJsonTraVe(
      await fetch(`${TT}/oauth/token/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(body),
      }),
      'TikTok',
    );
    if (!j.access_token) throw new LoiKetNoi('TikTok không trả mã truy cập');
    tuChoiNeuTrung(kid, j.open_id, '');
    ghiBiMatKenh(kid, null);
    ghiBiMatKenh(kid, {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      open_id: j.open_id,
      het_han_luc: Date.now() + j.expires_in * 1000,
      refresh_het_han_luc: Date.now() + (j.refresh_expires_in || 0) * 1000,
      ...(j.scope ? { quyen: String(j.scope) } : {}), // các quyền chủ kênh thật sự đã cho
    });
    let ten = '';
    try {
      const ci = await thongTinTikTok(kid);
      ten = ci.creator_nickname || ci.creator_username || '';
      ghiBiMatKenh(kid, {
        ten,
        username: ci.creator_username || '',
        anh: ci.creator_avatar_url || '',
      });
    } catch {
      /* lấy tên sau */
    }
    return { nt: 'tiktok', kid, ten };
  }

  if (phien.nt === 'shopee') {
    const shopId = String(params.get('shop_id') || '');
    if (!/^\d+$/.test(shopId))
      throw new LoiKetNoi(
        'Shopee không trả mã shop: đăng nhập bằng tài khoản CHỦ SHOP (không dùng tài khoản phụ) rồi kết nối lại',
      );
    tuChoiNeuTrung(kid, shopId, '');
    try {
      const ten = await SP.nhanUyQuyen(kid, code, shopId);
      return { nt: 'shopee', kid, ten };
    } catch (e) {
      throw new LoiKetNoi('Shopee: ' + e.message);
    }
  }
  throw new LoiKetNoi('Phiên kết nối lạ');
}

// Tài khoản Facebook quản trị nhiều Fanpage: chọn Fanpage cho kênh này
export function chonTrang(kid, pageId) {
  const fb = biMatKenh(kid) || {};
  const p = (fb.cho_chon || []).find((x) => x.id === pageId);
  if (!p) throw new LoiKetNoi('Không thấy Fanpage này, bấm Kết nối lại');
  tuChoiNeuTrung(kid, p.id, p.name);
  ghiBiMatKenh(kid, null);
  ghiBiMatKenh(kid, {
    page_id: p.id,
    page_ten: p.name,
    page_token: p.access_token,
  });
  return p.name;
}

// Đăng nhập kênh trong trình duyệt riêng của phần mềm (đăng bằng chuột bay)
export function dangNhapTrinhDuyet(kid, { doiTk = false } = {}) {
  return CB.moDangNhap(kid, {
    doiTk,
    trung: (k, ma) => {
      const giu = kenhDangGiu(k, 'web:' + ma);
      return giu ? `hồ sơ "${HS.lay(giu.ho_so)?.ten || ''}"` : null;
    },
  });
}

// Chọn trang / kênh "Đăng vào" (đăng nhập trình duyệt); không cho 2 ô kênh cùng đăng vào 1 trang / kênh
export function chonDichDang(kid, id) {
  return CB.chonDich(kid, id, {
    trung: (k, ma) => {
      const giu = kenhDangGiu(k, ma);
      return giu ? `hồ sơ "${HS.lay(giu.ho_so)?.ten || ''}"` : null;
    },
  });
}

export async function goKetNoi(kid) {
  if (HS.cachDang(kid) === 'trinh-duyet') await CB.dongTrinhDuyet(kid);
  // Gỡ = xóa luôn phiên đăng nhập (cookie, bộ nhớ) của riêng kênh này trên máy này: kết nối lại là form đăng nhập trống
  await CB.xoaPhienKenh(kid).catch((e) => console.log('[go kenh] chưa xóa được phiên:', e.message));
  const bm = biMatKenh(kid);
  if (HS.ntCua(kid) === 'youtube' && bm?.refresh_token) {
    await fetch(
      'https://oauth2.googleapis.com/revoke?' + new URLSearchParams({ token: bm.refresh_token }),
      { method: 'POST', signal: AbortSignal.timeout(15000) },
    ).catch(() => {});
  }
  ghiBiMatKenh(kid, null);
}

export async function tokenGoogle(kid = 'youtube') {
  const g = biMatKenh(kid);
  if (!g?.refresh_token) throw new LoiKetNoi(`Chưa kết nối ${HS.tenDayDu(kid)} (${NOI_KET_NOI})`);
  if (g.het_han_luc > Date.now() + 120000) return g.access_token;
  const b = banCfg();
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: b.google.client_id,
      client_secret: b.google.client_secret,
      refresh_token: g.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) {
    if (j.error === 'invalid_grant')
      throw new LoiKetNoi(
        `${HS.tenDayDu(kid)} hết hạn kết nối: vào ${NOI_KET_NOI} bấm Kết nối lại`,
      );
    throw new LoiKetNoi('YouTube làm mới mã lỗi: ' + (j.error_description || j.error || r.status));
  }
  ghiBiMatKenh(kid, {
    access_token: j.access_token,
    het_han_luc: Date.now() + j.expires_in * 1000,
  });
  return j.access_token;
}

export async function tokenTikTok(kid = 'tiktok') {
  const t = biMatKenh(kid);
  if (!t?.refresh_token) throw new LoiKetNoi(`Chưa kết nối ${HS.tenDayDu(kid)} (${NOI_KET_NOI})`);
  if (t.het_han_luc > Date.now() + 120000) return t.access_token;
  const b = banCfg();
  const r = await fetch(`${TT}/oauth/token/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_key: b.tiktok.client_key,
      client_secret: b.tiktok.client_secret,
      grant_type: 'refresh_token',
      refresh_token: t.refresh_token,
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token)
    throw new LoiKetNoi(`${HS.tenDayDu(kid)} hết hạn kết nối: vào ${NOI_KET_NOI} bấm Kết nối lại`);
  ghiBiMatKenh(kid, {
    access_token: j.access_token,
    refresh_token: j.refresh_token || t.refresh_token,
    het_han_luc: Date.now() + j.expires_in * 1000,
    ...(j.scope ? { quyen: String(j.scope) } : {}),
  });
  return j.access_token;
}

export async function goiTikTok(duongDan, body, kid = 'tiktok') {
  const token = await tokenTikTok(kid);
  const r = await fetch(TT + duongDan, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json().catch(() => ({}));
  if (j.error?.code && j.error.code !== 'ok')
    throw new LoiKetNoi(`TikTok: ${j.error.message || j.error.code}`);
  if (!r.ok) throw new LoiKetNoi(`TikTok: lỗi ${r.status}`);
  return j.data || {};
}

export function thongTinTikTok(kid = 'tiktok') {
  return goiTikTok('/post/publish/creator_info/query/', undefined, kid);
}

// Trạng thái từng kênh của mọi hồ sơ, cho giao diện: Map mã kênh -> { id, nt, ho_so, nhan, ten, ket_noi, co_app, ... }
export function bangTrangThai() {
  const bm = biMat();
  const bang = HS.bangKenh();
  for (const k of bang.values()) {
    k.co_app = coApp(k.nt);
    k.co_chuot_bay = CB.coTrinhDuyet();
    const dn = CB.dangDangNhap(k.id);
    if (dn)
      k.dang_nhap_web = {
        dang: dn.dang,
        thong_bao: dn.thong_bao,
        loi: Boolean(dn.loi),
        buoc: dn.buoc ?? null,
        bat_dau: dn.bat_dau || 0,
        goi_y_lau: Boolean(dn.goi_y_lau),
        khong_cua_so: Boolean(dn.khong_cua_so),
        doi_tk: Boolean(dn.doi_tk),
        xong: Boolean(dn.xong),
      };
    if (k.nt === 'tiktok') k.xem_kenh = tiktokXemDuocKenh(k.id, bm);
    const b = biMatKenh(k.id, bm);
    if (b?.cach === 'trinh-duyet' && (k.nt === 'facebook' || k.nt === 'youtube')) {
      // Đăng nhập trình duyệt: danh sách trang cá nhân / Fanpage / kênh YouTube để chọn "Đăng vào"
      k.ten_dang_nhap = String(b.ten || '');
      k.dich = b.dich || '';
      k.dich_loi = String(b.loi_dich || '');
      k.dich_ds = (b.ds_dich || []).map((x) => {
        const giu = x.id === b.dich ? null : kenhDangGiu(k.id, `web:${b.ma_tk}:${x.id}`, bm);
        return {
          id: x.id,
          ten: x.ten,
          loai: x.loai,
          ...(x.the ? { the: x.the } : {}),
          ...(x.nguoi_dk ? { nguoi_dk: x.nguoi_dk } : {}),
          ...(giu ? { da_dung: HS.lay(giu.ho_so)?.ten || '' } : {}),
        };
      });
    }
    if (k.nt === 'facebook') {
      // Fanpage đang nằm ở kênh khác thì ghi rõ để giao diện không cho chọn
      k.cho_chon = (biMatKenh(k.id, bm)?.cho_chon || []).map((p) => {
        const giu = kenhDangGiu(k.id, p.id, bm);
        return {
          id: p.id,
          name: p.name,
          ...(giu ? { da_dung: HS.lay(giu.ho_so)?.ten || '' } : {}),
        };
      });
    }
  }
  return bang;
}

// Kiểu cũ (theo nền tảng) cho trang còn mở từ bản trước: lấy kênh đầu tiên của mỗi nền tảng trong hồ sơ đang chọn
export function trangThaiKetNoi(bang = bangTrangThai()) {
  const out = {};
  for (const nt of HS.NEN_TANG) {
    const k = HS.dangChon().kenh.find((x) => x.nt === nt);
    const t = k ? bang.get(k.id) : null;
    out[nt] = {
      co_app: coApp(nt),
      ket_noi: Boolean(t?.ket_noi),
      ten: t?.ten || '',
      ...(nt === 'facebook' ? { cho_chon: t?.cho_chon || [] } : {}),
      ...(nt === 'tiktok' ? { xem_kenh: Boolean(t?.xem_kenh) } : {}),
    };
  }
  return out;
}
