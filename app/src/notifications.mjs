// Báo về điện thoại chủ shop qua Telegram (bot riêng của chủ shop): đăng xong cả đợt thì gửi link + ảnh bằng chứng.
// Mã bot lưu trong bi-mat.json (không lộ ra giao diện).
import fs from 'node:fs';
import path from 'node:path';
import { biMat, ghiBiMat } from './config.mjs';

const tg = () => biMat().telegram || {};
export const coTelegram = () => Boolean(tg().token && tg().chat_id && tg().bat !== false);

// ---------- Báo khi đăng xong: chọn 1 kiểu Email / Telegram / Tắt (13/12/2026) ----------

const bao = () => biMat().bao || {};
export function kieuBao() {
  const k = bao().kieu;
  if (['email', 'telegram', 'tat'].includes(k)) return k;
  return tg().token && tg().chat_id && tg().bat !== false ? 'telegram' : 'tat';
}
export async function emailBao() {
  return String(bao().email || '').trim();
}
export async function trangThaiBao() {
  return {
    kieu: kieuBao(),
    email: await emailBao(),
    webhook: bao().webhook || '',
    co_token: Boolean(bao().webhook_token),
    telegram: trangThai(),
  };
}
export async function luuBao({ kieu, email, webhook, webhook_token }) {
  const moi = {};
  if (kieu !== undefined) {
    if (!['email', 'telegram', 'tat'].includes(kieu)) throw new Error('Kiểu báo không đúng');
    moi.kieu = kieu;
  }
  if (email !== undefined) {
    const e = String(email || '').trim();
    if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Error('Email không đúng');
    moi.email = e;
  }
  if (webhook !== undefined) {
    const url = String(webhook || '').trim();
    if (url && !/^https?:\/\//i.test(url))
      throw new Error('Webhook phải là địa chỉ HTTP hoặc HTTPS');
    moi.webhook = url;
  }
  if (webhook_token !== undefined && String(webhook_token).trim())
    moi.webhook_token = String(webhook_token).trim();
  ghiBiMat('bao', moi);
  return trangThaiBao();
}
export async function guiEmail(noiDung) {
  const cfg = bao();
  if (!cfg.webhook) throw new Error('Cấu hình webhook gửi email trong Cài đặt → Thông báo');
  const email = await emailBao();
  if (!email) throw new Error('Chưa nhập email nhận thông báo');
  const response = await fetch(cfg.webhook, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.webhook_token ? { Authorization: `Bearer ${cfg.webhook_token}` } : {}),
    },
    body: JSON.stringify({ email, ...noiDung }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Không gửi được email (${response.status})`);
  return { ok: true };
}
async function guiEmailDot(ds, { thu = false } = {}) {
  return guiEmail({
    subject: thu ? 'Kiểm tra thông báo' : 'Kết quả đăng video',
    thu,
    ds: ds.map(({ nt, ten, trang_thai, link, loi }) => ({ nt, ten, trang_thai, link, loi })),
  });
}
export async function guiThuBao() {
  const k = kieuBao();
  if (k === 'telegram') return guiThu();
  if (k === 'tat') throw new Error('Đang tắt báo: chọn Email hoặc Telegram trước');
  await guiEmailDot([], { thu: true });
}
// Xong cả đợt: báo theo kiểu đã chọn. Trả tên kênh đã báo ('' = không báo)
export async function baoXongDot(ds) {
  const k = kieuBao();
  if (!ds.length || k === 'tat') return '';
  if (k === 'telegram') {
    if (!coTelegram()) return '';
    await baoDot(ds);
    return 'Telegram';
  }
  await guiEmailDot(ds);
  return 'email ' + (await emailBao());
}

// Sáng kiểm kênh: kênh cần đăng nhập lại thì báo trước, để video hẹn giờ không bị lỗi
export async function baoSucKhoe(ds) {
  const k = kieuBao();
  if (!ds.length || k === 'tat') return '';
  const dong = ds.map(
    (x) =>
      `• ${x.ten}${x.tai_khoan ? ' (' + x.tai_khoan + ')' : ''} · shop ${x.ten_ho_so}: ${x.ly_do}`,
  );
  if (k === 'telegram') {
    if (!coTelegram()) return '';
    await guiChu(
      `⚠️ LUU DINH HUNG: ${ds.length} kênh cần đăng nhập lại\n${dong.join('\n')}\n\nMở LUU DINH HUNG trên máy tính › Cài đặt › bấm Đăng nhập ở kênh đó.`,
    );
    return 'Telegram';
  }
  await guiEmailDot(
    ds.map((x) => ({
      nt: x.nt,
      ten: `Kênh ${x.ten}${x.tai_khoan ? ' (' + x.tai_khoan + ')' : ''} cần đăng nhập lại`,
      trang_thai: 'loi',
      link: '',
      loi: `${x.ly_do}. Mở LUU DINH HUNG trên máy tính › Cài đặt › bấm Đăng nhập ở kênh này để video hẹn giờ không bị lỗi.`,
    })),
  );
  return 'email';
}

async function goi(token, phuongThuc, than) {
  const r = await fetch(`https://api.telegram.org/bot${token}/${phuongThuc}`, {
    method: 'POST',
    ...(than instanceof FormData
      ? { body: than }
      : {
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(than || {}),
        }),
    signal: AbortSignal.timeout(30000),
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) {
    if (j.error_code === 401) throw new Error('Mã bot sai hoặc đã bị đổi: lấy lại mã ở @BotFather');
    if (/chat not found/i.test(j.description || ''))
      throw new Error('Không thấy Chat ID: để trống ô Chat ID, bấm Start với bot rồi Lưu lại');
    if (/blocked/i.test(j.description || ''))
      throw new Error('Anh đã chặn bot trên Telegram: mở bot, bấm Bỏ chặn / Start');
    throw new Error(
      j.description ? 'Telegram: ' + j.description : 'Không gửi được Telegram (kiểm tra mạng)',
    );
  }
  return j.result;
}

export function trangThai() {
  const t = tg();
  return {
    co: Boolean(t.token && t.chat_id),
    bat: t.bat !== false,
    ten_bot: t.ten_bot || '',
    chat: t.ten_chat || (t.chat_id ? String(t.chat_id) : ''),
  };
}

// Lưu mã bot: kiểm tra mã đúng, tự lấy Chat ID từ tin nhắn gần nhất chủ shop gửi cho bot
export async function luu({ token = '', chat_id: chatId = '', bat }) {
  if (bat !== undefined && !token) {
    ghiBiMat('telegram', { bat: Boolean(bat) });
    return trangThai();
  }
  token = String(token || tg().token || '').trim();
  if (!/^\d+:[\w-]{20,}$/.test(token))
    throw new Error('Mã bot không đúng dạng (vd 123456789:AAH...): lấy ở @BotFather trên Telegram');
  const toi = await goi(token, 'getMe');
  let id = String(chatId || '').trim();
  let tenChat = '';
  if (!id) {
    const ds = await goi(token, 'getUpdates', { limit: 50, timeout: 0 });
    const m = [...ds]
      .reverse()
      .map((u) => u.message || u.channel_post || u.my_chat_member)
      .find((x) => x?.chat?.id);
    if (!m)
      throw new Error(
        `Mở Telegram, tìm @${toi.username}, bấm Start (hoặc nhắn 1 tin bất kỳ) rồi bấm Lưu lại`,
      );
    id = String(m.chat.id);
    tenChat =
      m.chat.title ||
      [m.chat.first_name, m.chat.last_name].filter(Boolean).join(' ') ||
      m.chat.username ||
      '';
  }
  ghiBiMat('telegram', {
    token,
    chat_id: id,
    ten_bot: '@' + toi.username,
    ten_chat: tenChat,
    bat: true,
  });
  return trangThai();
}

export async function guiChu(chu) {
  const t = tg();
  return goi(t.token, 'sendMessage', {
    chat_id: t.chat_id,
    text: String(chu).slice(0, 4000),
    disable_web_page_preview: true,
  });
}

export async function guiAnh(file, chu = '') {
  const t = tg();
  const fd = new FormData();
  fd.append('chat_id', String(t.chat_id));
  if (chu) fd.append('caption', String(chu).slice(0, 1000));
  fd.append(
    'photo',
    new Blob([fs.readFileSync(file)], { type: 'image/jpeg' }),
    path.basename(file),
  );
  return goi(t.token, 'sendPhoto', fd);
}

export async function guiThu() {
  if (!coTelegram()) throw new Error('Chưa lưu mã bot Telegram');
  await guiChu(
    '✅ LUU DINH HUNG: đã nối Telegram. Đăng xong video em sẽ báo về đây kèm link và ảnh bằng chứng.',
  );
}

const TEN = {
  tiktok: 'TikTok',
  facebook: 'Facebook',
  youtube: 'YouTube',
  shopee: 'Shopee',
};
// Báo cả đợt đăng: 1 tin tóm tắt + ảnh bằng chứng từng lượt thành công
export async function baoDot(ds) {
  if (!coTelegram() || !ds.length) return;
  const ok = ds.filter((v) => v.trang_thai === 'xong');
  const hong = ds.filter((v) => v.trang_thai === 'loi');
  const dong = [
    `${hong.length ? '⚠️' : '✅'} LUU DINH HUNG: đã đăng xong ${ok.length}/${ds.length} lượt`,
  ];
  for (const v of ds) {
    dong.push('');
    dong.push(
      `${v.trang_thai === 'xong' ? '✅' : v.trang_thai === 'huy' ? '⏸' : '❌'} ${TEN[v.nt] || v.nt}: ${v.ten}`,
    );
    if (v.link) dong.push(v.link);
    if (v.trang_thai !== 'xong' && v.loi) dong.push('Lỗi: ' + String(v.loi).slice(0, 160));
  }
  await guiChu(dong.join('\n'));
  for (const v of ok.slice(0, 10)) {
    if (v.bang_chung_file && fs.existsSync(v.bang_chung_file))
      await guiAnh(
        v.bang_chung_file,
        `${TEN[v.nt] || v.nt}: ${v.ten}${v.link ? '\n' + v.link : ''}`,
      ).catch(() => {});
  }
}
