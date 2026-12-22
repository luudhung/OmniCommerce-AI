// Authenticated, loopback-only transport to WebView2 controls owned by the desktop app.
// The same channel profile is used for chat, sign-in and publishing controls.
import crypto from 'node:crypto';
const secret = process.env.LDH_DESKTOP_TOKEN || '';
const pending = new Map();
const queue = [];
let wake = null,
  seen = 0;
let supportsInline = false;
export const inlineSupported = () => connected() && supportsInline;
export const enabled = () => secret.length >= 32;
export const connected = () => enabled() && Date.now() - seen < 12000;
export function authorized(value) {
  if (!enabled() || typeof value !== 'string') return false;
  const a = Buffer.from(value),
    b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export function command(op, payload = {}, timeout = 60000) {
  if (!enabled())
    return Promise.reject(new Error('Mở bằng ứng dụng Windows để dùng chat tích hợp.'));
  if (pending.size >= 256) return Promise.reject(new Error('Ứng dụng đang bận; thử lại sau.'));
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pending.delete(id);
      const i = queue.findIndex((c) => c.id === id);
      if (i >= 0) queue.splice(i, 1);
      reject(new Error('Cửa sổ ứng dụng chưa trả lời. Mở lại LUU DINH HUNG để tiếp tục.'));
    }, timeout);
    timer.unref?.();
    pending.set(id, { resolve, reject, timer });
    queue.push({ id, op, ...payload });
    wake?.();
  });
}
export async function nextCommand({ inline = false } = {}) {
  supportsInline = inline;
  seen = Date.now();
  if (!queue.length)
    await new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        if (wake === finish) wake = null;
        resolve();
      };
      const timer = setTimeout(finish, 1000);
      wake?.();
      wake = finish;
    });
  seen = Date.now();
  return queue.shift() || null;
}
export function complete({ id, ok, result, error }) {
  const item = pending.get(id);
  if (!item) return false;
  clearTimeout(item.timer);
  pending.delete(id);
  ok
    ? item.resolve(result || {})
    : item.reject(new Error(error || 'Không thực hiện được trong ứng dụng.'));
  return true;
}
export function validChannelId(kid) {
  return /^(facebook|tiktok|youtube|shopee|zalo)(-[0-9a-f]{8})?$/.test(kid);
}
export async function open(
  kid,
  url,
  { purpose = 'automation', show = false, title = '', slot = '' } = {},
) {
  if (!validChannelId(kid)) throw new Error('Kênh không hợp lệ.');
  if (!['chat', 'automation', 'login', 'manual'].includes(purpose))
    throw new Error('Loại tab không hợp lệ.');
  const parsed = new URL(url);
  if (
    parsed.protocol !== 'https:' &&
    !(
      process.env.LDH_DESKTOP_TEST === '1' &&
      parsed.hostname === '127.0.0.1' &&
      parsed.protocol === 'http:'
    )
  )
    throw new Error('Địa chỉ kênh phải dùng HTTPS.');
  if (!['', 'shop', 'personal'].includes(slot) || (slot && purpose !== 'chat'))
    throw new Error('Tab chat không hợp lệ.');
  const target = `${kid}:${purpose}${slot ? '-' + slot : ''}`;
  await command('open', { kid, target, url, purpose, show, title }, 60000);
  return new DesktopCdp(kid, target);
}
class DesktopCdp {
  constructor(kid, target) {
    this.kid = kid;
    this.target = target;
    this.native = true;
    this.ws = new EventTarget();
    this.ws.readyState = 1;
  }
  gui(method, params = {}, timeout = 60000) {
    if (this.ws.readyState !== 1) return Promise.reject(new Error('Tab đã đóng.'));
    if (method === 'Page.bringToFront') return Promise.resolve({});
    return command('cdp', { target: this.target, method, params }, timeout);
  }
  dong() {
    if (this.ws.readyState !== 1) return;
    this.ws.readyState = 3;
    this.ws.dispatchEvent(new Event('close'));
  }
}
export function closeAutomation(kid) {
  return command('close-automation', { kid }, 10000);
}
export function closeTarget(target) {
  return command('close-target', { target }, 10000);
}
export function clearChannel(kid) {
  return command('clear-channel', { kid }, 30000);
}
export function showChannel(kid) {
  return command('show-channel', { kid }, 10000);
}
export function workspace(accounts) {
  return command('workspace', { accounts }, 30000);
}
