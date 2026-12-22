// Gửi video TỪ XA: điện thoại không cùng Wi-Fi (4G, ở kho, ở nhà) vẫn gửi được.
// Mở 1 đường hầm Cloudflare (cloudflared quick tunnel) tới cổng phần mềm: được 1 link https://<ngẫu nhiên>.trycloudflare.com.
// An toàn: lệnh máy tính (/api/pc, /oauth, /ket-noi) chỉ nhận từ chính máy (server.mjs chặn mọi yêu cầu đi qua Cloudflare);
// điện thoại vẫn phải có mã ghép trong QR (15 phút tự đổi) như khi dùng Wi-Fi.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { GOC, DU_LIEU, caiDat, luuCaiDat } from './config.mjs';

const TAI =
  'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
const NOI = [
  path.join(GOC, 'tools', 'cloudflared', 'cloudflared.exe'),
  path.join(DU_LIEU, 'cong-cu', 'cloudflared.exe'),
  'D:\\CLAUDE 2026\\ZALO CHUNG\\bin\\cloudflared.exe',
];
let cong = 7799;
let tt = { dang: '', url: '', loi: '', luc: 0 };
let tien = null;
let thuLai = null;
let soLanLoi = 0;
const timExe = () =>
  NOI.find((p) => {
    try {
      return fs.statSync(p).size > 1e6;
    } catch {
      return false;
    }
  });

async function taiExe() {
  const dich = NOI[1];
  fs.mkdirSync(path.dirname(dich), { recursive: true });
  tt.dang = 'Đang tải bộ kết nối từ xa (lần đầu, khoảng 30 MB)';
  const r = await fetch(TAI, { signal: AbortSignal.timeout(180000) });
  if (!r.ok) throw new Error('Không tải được bộ kết nối từ xa (' + r.status + ')');
  const tam = dich + '.tai';
  fs.writeFileSync(tam, Buffer.from(await r.arrayBuffer()));
  if (fs.statSync(tam).size < 1e6) throw new Error('Tải bộ kết nối từ xa bị lỗi');
  fs.renameSync(tam, dich);
  return dich;
}

async function chay() {
  if (tien) return;
  clearTimeout(thuLai);
  tt = { dang: 'Đang mở đường kết nối từ xa', url: '', loi: '', luc: Date.now() };
  let exe = timExe();
  try {
    if (!exe) exe = await taiExe();
  } catch (e) {
    tt = { dang: '', url: '', loi: e.message, luc: Date.now() };
    return;
  }
  if (!caiDat().tu_xa?.bat) return;
  tt.dang = 'Đang mở đường kết nối từ xa';
  const args = ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${cong}`];
  const p = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  tien = p;
  const doc = (b) => {
    const s = String(b);
    const m = s.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !tt.url) {
      tt = { dang: '', url: m[0], loi: '', luc: Date.now() };
      soLanLoi = 0;
    }
  };
  p.stdout.on('data', doc);
  p.stderr.on('data', doc);
  p.on('error', (e) => {
    tt = {
      dang: '',
      url: '',
      loi: 'Không chạy được bộ kết nối từ xa: ' + e.message,
      luc: Date.now(),
    };
  });
  p.on('exit', () => {
    if (tien === p) tien = null;
    if (!caiDat().tu_xa?.bat) return;
    // đứt (mất mạng, máy ngủ dậy): mở lại, chờ lâu dần
    soLanLoi++;
    tt = { dang: 'Mất kết nối từ xa, đang mở lại', url: '', loi: '', luc: Date.now() };
    thuLai = setTimeout(chay, Math.min(60000, 3000 * soLanLoi));
  });
  setTimeout(() => {
    if (tien === p && !tt.url)
      tt = {
        dang: '',
        url: '',
        loi: 'Chưa mở được đường từ xa (mạng chặn Cloudflare?). Phần mềm đang thử lại.',
        luc: Date.now(),
      };
  }, 45000).unref();
}

function dung() {
  clearTimeout(thuLai);
  const p = tien;
  tien = null;
  if (p)
    try {
      p.kill();
    } catch {}
  tt = { dang: '', url: '', loi: '', luc: Date.now() };
}

export function khoiDong(c) {
  cong = c;
  if (caiDat().tu_xa?.bat) chay();
}
export function bat(co) {
  luuCaiDat({ tu_xa: { ...(caiDat().tu_xa || {}), bat: Boolean(co) } });
  if (co) chay();
  else dung();
  return trangThai();
}
export function trangThai() {
  return {
    bat: Boolean(caiDat().tu_xa?.bat),
    url: tt.url,
    dang: tt.dang,
    loi: tt.loi,
  };
}
export const urlTuXa = () => (tt.url ? tt.url + '/dt' : '');
// Yêu cầu đi qua đường hầm Cloudflare (dù tới từ 127.0.0.1) KHÔNG phải người ngồi ở máy
export const quaDuongHam = (req) =>
  Boolean(req.headers['cf-ray'] || req.headers['cf-connecting-ip'] || req.headers['cdn-loop']);
process.on('exit', () => {
  try {
    tien?.kill();
  } catch {}
});

// ---------- Nhận biết điện thoại đang ở cùng mạng nhà ----------
// Điện thoại vào qua đường hầm mà IP công cộng trùng IP nhà (IPv4 trùng hẳn, IPv6 trùng 64 bit đầu)
// = đang dùng chung Wi-Fi / mạng nhà: chuyển sang gửi thẳng qua mạng LAN cho nhanh, không vòng Cloudflare.
const IP_NHA = { v4: '', v6: '', luc: 0 };
async function docIp(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    return ((await r.text()).match(/^ip=(.+)$/m) || [])[1]?.trim() || '';
  } catch {
    return '';
  }
}
async function napIpNha() {
  const [v4, v6] = await Promise.all([
    docIp('https://1.1.1.1/cdn-cgi/trace'),
    docIp('https://[2606:4700:4700::1111]/cdn-cgi/trace'),
  ]);
  if (v4) IP_NHA.v4 = v4;
  if (v6) IP_NHA.v6 = v6;
  IP_NHA.luc = Date.now();
}
setTimeout(napIpNha, 3000).unref?.();
setInterval(napIpNha, 10 * 60000).unref?.();
const dau64 = (ip) => {
  const p = String(ip).toLowerCase().split('::')[0].split(':');
  return p.length >= 4 ? p.slice(0, 4).join(':') : '';
};
export function cungMangNha(req) {
  const ip = String(req.headers['cf-connecting-ip'] || '').trim();
  if (!ip) return false;
  if (ip.includes(':')) return Boolean(IP_NHA.v6 && dau64(ip) && dau64(ip) === dau64(IP_NHA.v6));
  return Boolean(IP_NHA.v4 && ip === IP_NHA.v4);
}
