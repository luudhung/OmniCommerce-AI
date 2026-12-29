// Đăng bằng CHUỘT BAY: phần mềm tự mở trình duyệt riêng của từng kênh (Chrome / Edge có sẵn trên máy, hồ sơ riêng
// nằm trong data\trinh-duyet\<mã kênh>), chủ kênh đăng nhập 1 lần, tới giờ phần mềm tự di chuột, tự gõ tiêu đề,
// mô tả, hashtag rồi bấm Đăng như người thật.
//   - Không cần app nền tảng (dùng khi chưa có app Google / Meta / TikTok được duyệt).
//   - Không giữ mật khẩu: đăng nhập nằm trong hồ sơ trình duyệt trên máy khách, như Chrome bình thường.
//   - "Cho xem lúc đăng" (mặc định bật): cửa sổ hiện ra, có con trỏ LDH bay + dải chữ báo từng bước. Tắt = chạy ngầm
//     (cửa sổ nằm ngoài màn hình, vẫn chạy đủ).
//   - Gặp màn xác minh (captcha, mã 2 lớp, đăng nhập lại): dừng, báo chủ kênh tự làm, không tự vượt.
// Điều khiển qua Chrome DevTools Protocol bằng WebSocket có sẵn của Node, không cần thư viện ngoài.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile, execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { DU_LIEU, caiDat, biMatKenh, ghiBiMatKenh, ngu } from './config.mjs';
import { hoiAi } from './ai.mjs';
import { AUTOMATION_OVERLAY } from './automation-overlay.mjs';
import * as HS from './profiles.mjs';
import * as KHO from './products.mjs';
import { ghiDsPhat } from './publish-options.mjs';
import * as NATIVE from './desktop-browser.mjs';
import { fileDeDangFacebook } from './media.mjs';

// Nhãn hồ sơ của 1 kênh: tên hồ sơ + màu riêng (chỉ hiện khi máy có từ 2 hồ sơ trở lên) để khách đăng nhập / xem đúng tài khoản
const MAU_HO_SO = [
  '#2563eb',
  '#be185d',
  '#047857',
  '#b45309',
  '#6d28d9',
  '#0e7490',
  '#b91c1c',
  '#4d7c0f',
];
function nhanHoSoKenh(kid) {
  try {
    const ds = HS.ds();
    const hid = HS.kenh(kid)?.ho_so;
    const i = ds.findIndex((h) => h.id === hid);
    if (i < 0 || ds.length < 2) return { ten: '', mau: '' };
    return { ten: ds[i].ten, mau: MAU_HO_SO[i % MAU_HO_SO.length] };
  } catch {
    return { ten: '', mau: '' };
  }
}
function tenHoSoKenh(kid) {
  return HS.lay(HS.kenh(kid)?.ho_so)?.ten || 'Shop';
}

const THU_MUC = path.join(DU_LIEU, 'trinh-duyet');
const TEN_NT = {
  tiktok: 'TikTok',
  facebook: 'Facebook',
  youtube: 'YouTube',
  shopee: 'Shopee',
  zalo: 'Zalo',
};

let ptg = null;
let ptgLuc = 0;
async function popupTuGo() {
  if (ptg && Date.now() - ptgLuc < 30 * 60e3) return ptg;
  ptgLuc = Date.now();
  ptg = { nut: [] };
  try {
    const goc = (process.env.LDH_RULES_URL || '').replace(/\/+$/, '');
    if (!goc) return ptg;
    const r = await fetch(`${goc}/bo-chon.json?t=${Date.now()}`, {
      signal: AbortSignal.timeout(6000),
    });
    const j = r.ok ? await r.json() : {};
    const n = j?.popup_tu_go?.nut;
    if (Array.isArray(n))
      ptg.nut = n
        .map((s) => String(s).trim().toLowerCase())
        .filter((s) => s && s.length <= 40 && !/whatsapp|thêm|bật|đồng ý|allow|turn on/i.test(s))
        .slice(0, 30);
  } catch {
    /* không có mạng: dùng danh sách sẵn */
  }
  return ptg;
}
const ntCua = (kid) => String(kid || '').split('-')[0];
const ngau = (a, b) => a + Math.random() * (b - a);

export class LoiChuotBay extends Error {
  constructor(thongBao, them = {}) {
    super(thongBao);
    Object.assign(this, them);
  }
}

// ---------- Tìm trình duyệt trên máy ----------
export function timTrinhDuyet() {
  const pf = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    process.env.LOCALAPPDATA,
  ].filter(Boolean);
  const ds = [
    ...pf.map((p) => path.join(p, 'Google', 'Chrome', 'Application', 'chrome.exe')),
    ...pf.map((p) => path.join(p, 'Microsoft', 'Edge', 'Application', 'msedge.exe')),
  ];
  if (process.env.LDH_TRINH_DUYET) ds.unshift(process.env.LDH_TRINH_DUYET);
  return ds.find((f) => fs.existsSync(f)) || '';
}
export const coTrinhDuyet = () => NATIVE.enabled() || Boolean(timTrinhDuyet());

// ---------- Nói chuyện với trình duyệt (CDP) ----------
class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.cho = new Map();
    ws.addEventListener('message', (e) => {
      let m;
      try {
        m = JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString());
      } catch {
        return;
      }
      // Hộp "Rời khỏi trang web?" (beforeunload) chặn mọi lệnh chuyển trang: phần mềm chủ động chuyển trang nên tự bấm Rời khỏi
      if (m.method === 'Page.javascriptDialogOpening' && m.params?.type === 'beforeunload') {
        this.gui('Page.handleJavaScriptDialog', { accept: true }, 5000).catch(() => {});
        return;
      }
      const c = m.id && this.cho.get(m.id);
      if (!c) return;
      this.cho.delete(m.id);
      if (m.error) c.hong(new Error(m.error.message));
      else c.ok(m.result);
    });
    ws.addEventListener('close', () => {
      for (const c of this.cho.values())
        c.hong(new LoiChuotBay('Cửa sổ trình duyệt đã bị đóng giữa chừng'));
      this.cho.clear();
    });
  }
  static mo(url) {
    return new Promise((ok, hong) => {
      const ws = new WebSocket(url);
      const t = setTimeout(() => hong(new Error('Không nối được trình duyệt')), 15000);
      ws.addEventListener('open', () => (clearTimeout(t), ok(new Cdp(ws))));
      ws.addEventListener(
        'error',
        () => (clearTimeout(t), hong(new Error('Không nối được trình duyệt'))),
      );
    });
  }
  gui(method, params = {}, cho = 60000) {
    const id = ++this.id;
    if (this.ws.readyState !== 1)
      return Promise.reject(new LoiChuotBay('Cửa sổ trình duyệt đã bị đóng'));
    return new Promise((ok, hong) => {
      const t = setTimeout(
        () => (this.cho.delete(id), hong(new Error('Trình duyệt không trả lời: ' + method))),
        cho,
      );
      this.cho.set(id, {
        ok: (r) => (clearTimeout(t), ok(r)),
        hong: (e) => (clearTimeout(t), hong(e)),
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  dong() {
    try {
      this.ws.close();
    } catch {}
  }
}

const DANG_MO = new Map(); // mã kênh -> { tien_trinh, cong }
// A chat tab belongs to the user. Publishing gets a separate tab in the same session.
const INBOX_TABS = new Map();

function thuMucKenh(kid) {
  if (!/^[a-z]+(-[0-9a-f]{8})?$/.test(kid)) throw new Error('Mã kênh lạ');
  return path.join(THU_MUC, kid);
}

// Cửa sổ đăng luôn phóng to hết màn hình (chủ shop có kéo nhỏ thì lần sau vẫn to lại): nút to, khó bấm hụt
async function phongTo(cdp, targetId) {
  try {
    const { windowId } = await cdp.gui('Browser.getWindowForTarget', { targetId }, 5000);
    const { bounds } = await cdp.gui('Browser.getWindowBounds', { windowId }, 5000);
    if (bounds.windowState === 'maximized') return;
    if (bounds.windowState !== 'normal')
      await cdp.gui(
        'Browser.setWindowBounds',
        { windowId, bounds: { windowState: 'normal' } },
        5000,
      );
    await cdp.gui(
      'Browser.setWindowBounds',
      { windowId, bounds: { windowState: 'maximized' } },
      5000,
    );
    await ngu(400);
  } catch {
    /* trình duyệt cũ không hỗ trợ thì thôi */
  }
}

// ---------- Xếp cửa sổ: nửa trên 3 ô (TikTok | Facebook | YouTube), nửa dưới Trung tâm chỉ huy ----------
const O_NT = { tiktok: 0, facebook: 1, youtube: 2 };
const TI_LE_TREN = 0.58;
const RONG_TRANG = 1280; // trang đăng vẫn dàn như màn hình rộng 1280, thu nhỏ vừa ô (nút không bị đổi chỗ)
async function manHinh(cdp) {
  const r = await cdp.gui(
    'Runtime.evaluate',
    {
      expression:
        '({x:screen.availLeft||0,y:screen.availTop||0,w:screen.availWidth,h:screen.availHeight})',
      returnByValue: true,
    },
    5000,
  );
  return r.result.value;
}
async function datBien(cdp, targetId, bien, { epHien = false } = {}) {
  const { windowId } = await cdp.gui('Browser.getWindowForTarget', { targetId }, 5000);
  const { bounds } = await cdp.gui('Browser.getWindowBounds', { windowId }, 5000);
  if (bounds.windowState === 'minimized' && !epHien) return false; // chủ shop đã thu nhỏ: để yên
  if (bounds.windowState !== 'normal')
    await cdp.gui('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } }, 5000);
  await cdp.gui('Browser.setWindowBounds', { windowId, bounds: bien }, 5000);
  return true;
}
// Màn hình nhỏ: mỗi kênh 1 cửa sổ to ~90% vùng làm việc (tối thiểu 1100 ngang nếu màn hình đủ), lệch nhau 36px để thấy mép từng cửa sổ
async function xepChong(cdp, targetId, nt) {
  try {
    const m = await manHinh(cdp);
    const i = O_NT[nt] ?? 0;
    const w = Math.min(m.w, Math.max(Math.round(m.w * 0.9), 1100));
    const h = Math.min(m.h, Math.max(Math.round(m.h * 0.9), 700));
    const lech = Math.min(36 * i, Math.max(0, m.w - w), Math.max(0, m.h - h));
    await datBien(cdp, targetId, {
      left: m.x + Math.max(0, Math.round((m.w - w) / 2) - 36) + lech,
      top: m.y + lech,
      width: w,
      height: h,
    });
    await ngu(300);
  } catch {
    /* trình duyệt cũ: thôi */
  }
}
async function xepO(cdp, targetId, nt) {
  try {
    const m = await manHinh(cdp);
    const i = O_NT[nt] ?? 0;
    const w = Math.floor(m.w / 3);
    const h = Math.floor(m.h * TI_LE_TREN);
    const ok = await datBien(cdp, targetId, {
      left: m.x + i * w,
      top: m.y,
      width: i === 2 ? m.w - 2 * w : w,
      height: h,
    });
    if (!ok) return;
    await ngu(300);
  } catch {
    /* trình duyệt cũ: thôi */
  }
}
// Tỉ lệ hiển thị cho cửa sổ đăng: ô rộng 1/3 màn hình nhưng trang vẫn dàn như màn hình rộng 1280 (nút không đổi chỗ, chỉ nhỏ lại)
let tiLeO = 0;
function tiLeCuaSoO() {
  if (tiLeO) return tiLeO;
  tiLeO = 1;
  if (process.platform !== 'win32') return tiLeO;
  try {
    const ps =
      'Add-Type -AssemblyName System.Windows.Forms; Add-Type -MemberDefinition \'[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();\' -Name D -Namespace W; [W.D]::SetProcessDPIAware() | Out-Null; [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea.Width';
    const rong =
      Number(
        execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
          windowsHide: true,
          timeout: 15000,
        })
          .toString()
          .trim(),
      ) || 0;
    // Màn hình nhỏ (dưới ~1920 điểm thật): chia 3 ô thì trang bị ép quá nhỏ, chữ khó đọc, ô bị ẩn → không chia ô (-1), mở cửa sổ to xếp chồng lệch
    // (anh Huy 16/12/2026, máy khách ~1366: cửa sổ TikTok Studio chỉ còn 570×520, trang bị cắt lề trái)
    if (rong) {
      const tl = rong / 3 / RONG_TRANG;
      tiLeO = tl < 0.5 ? -1 : Math.min(1, Math.round(tl * 100) / 100);
    }
  } catch {
    /* để 1 */
  }
  return tiLeO;
}

// Trung tâm chỉ huy: 1 cửa sổ app (không thanh địa chỉ) ở nửa dưới, nhận tình hình qua CDP mỗi nhịp
const CHI_HUY = { phien: 0, bat_dau: 0, viec: [], nhat_ky: [] };
let chiHuyMo = null; // { tien_trinh, cdp }
let chiHuyNhip = null;
function ghiNhatKy(nt, chu, kieu = '') {
  CHI_HUY.nhat_ky.push({ luc: Date.now(), nt, chu, kieu });
  if (CHI_HUY.nhat_ky.length > 200) CHI_HUY.nhat_ky.splice(0, CHI_HUY.nhat_ky.length - 200);
}
export function chiHuy() {
  return CHI_HUY;
}
function anhUrl(p) {
  try {
    return p && fs.existsSync(p) ? pathToFileURL(p).href : '';
  } catch {
    return '';
  }
}
export const urlTep = anhUrl;
async function guiChiHuy() {
  if (!chiHuyMo?.cdp) return;
  let lichSu = [];
  if (!CHI_HUY.viec.length && lichSuFn)
    try {
      lichSu = lichSuFn().slice(0, 12);
    } catch {
      /* bỏ qua */
    }
  const s = JSON.stringify({
    ...CHI_HUY,
    lich_su: lichSu,
    bay_gio: Date.now(),
  });
  const r = await chiHuyMo.cdp
    .gui(
      'Runtime.evaluate',
      {
        expression: `(() => { window.capNhat && capNhat(${s}); const l = window.__lenh; window.__lenh = null; return l; })()`,
        returnByValue: true,
      },
      5000,
    )
    .catch(() => null);
  if (r?.result?.value === 'dung') dungKhanCap();
  if (r?.result?.value === 'tiep') tiepTuc();
  if (r?.result?.value === 'huy') huyDong();
  if (r?.result?.value === 'dong-cua-so') dongCuaSoDang();
  if (r?.result?.value === 'dong-ca-bang') dongCaBang();
  const l = String(r?.result?.value || '');
  if (l.startsWith('dang-lai:')) dangLaiTuChiHuy(l.slice(9));
  if (l === 'huy-dang') huyDangDaDung();
  if (l.startsWith('huy-1:')) huyMotChiHuy(l.slice(6));
  if (l.startsWith('dang-nhap:')) dangNhapChiHuy(l.slice(10));
  if (l.startsWith('noi-len:')) noiLenCuaSo(l.slice(8)).catch(() => {});
  if (l.startsWith('phong-to:')) phongToO(l.slice(9)).catch(() => {});
}

// 🔑 Đăng nhập ngay trong ô lỗi: mở cửa sổ đăng nhập của kênh (TikTok: QR bằng Chrome thường), xong thì tự chạy lại lượt đó
async function dangNhapChiHuy(vid) {
  const v = CHI_HUY.viec.find((x) => x.id === vid);
  if (!v || v.trang_thai !== 'loi' || v.dang_dn) return;
  v.dang_dn = true;
  ghiNhatKy(v.nt, '🔑 Mở đăng nhập ' + (TEN_NT[v.nt] || v.nt) + ': đăng nhập xong app tự chạy lại');
  guiChiHuy();
  try {
    await dongTrinhDuyet(v.kid).catch(() => {});
    const tt = await moDangNhap(v.kid);
    for (let i = 0; i < 1800 && tt?.dang; i++) await ngu(500); // chờ tối đa 15 phút
    v.dang_dn = false;
    if (!tt?.xong) throw new LoiChuotBay(tt?.loi || 'chưa đăng nhập xong');
    dangLaiTuChiHuy(vid);
  } catch (e) {
    v.dang_dn = false;
    ghiNhatKy(v.nt, 'Chưa đăng nhập xong: ' + e.message, 'loi');
    guiChiHuy();
  }
}
// Bấm vào chỗ trống của 1 ô trên Trung tâm chỉ huy: đưa đúng cửa sổ đăng của ô đó lên trước, nháy viền màu kênh + nhãn trong trang
const MAU_NHAY = {
  tiktok: '#fe2c55',
  facebook: '#1877f2',
  youtube: '#ff0000',
  shopee: '#ee4d2d',
};
// ⤢ Phóng to 1 ô trên Trung tâm chỉ huy: cửa sổ đăng của kênh đó phóng hết màn hình, lên trước mặt (bấm lần nữa: trả về ô / chồng như cũ)
async function phongToO(nt) {
  const ds = CHI_HUY.viec.filter((x) => x.nt === nt);
  const v = ds.find((x) => x.trang_thai === 'dang') || [...ds].reverse()[0];
  const kid = v?.kid || [...DANG_MO.keys()].find((k) => ntCua(k) === nt);
  const dm = kid && DANG_MO.get(kid);
  if (!dm) return ghiNhatKy(nt, 'Cửa sổ đăng ' + (TEN_NT[nt] || nt) + ' đang đóng');
  const ds2 = await fetch(`http://127.0.0.1:${dm.cong}/json/list`)
    .then((r) => r.json())
    .catch(() => []);
  const tab = ds2.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
  if (!tab) return;
  const cdp = await Cdp.mo(tab.webSocketDebuggerUrl);
  try {
    const { windowId } = await cdp.gui('Browser.getWindowForTarget', { targetId: tab.id }, 5000);
    const { bounds } = await cdp.gui('Browser.getWindowBounds', { windowId }, 5000);
    if (bounds.windowState === 'maximized') {
      await cdp.gui(
        'Browser.setWindowBounds',
        { windowId, bounds: { windowState: 'normal' } },
        5000,
      );
      await (tiLeCuaSoO() < 0 ? xepChong : xepO)(cdp, tab.id, nt);
    } else {
      if (bounds.windowState !== 'normal')
        await cdp.gui(
          'Browser.setWindowBounds',
          { windowId, bounds: { windowState: 'normal' } },
          5000,
        );
      await cdp.gui(
        'Browser.setWindowBounds',
        { windowId, bounds: { windowState: 'maximized' } },
        5000,
      );
    }
    await cdp.gui('Page.bringToFront', {}, 5000).catch(() => {});
    nhayLenTruoc(dm.tien_trinh.pid);
  } finally {
    cdp.dong();
  }
}
async function noiLenCuaSo(nt) {
  const ds = CHI_HUY.viec.filter((x) => x.nt === nt);
  const v = ds.find((x) => x.trang_thai === 'dang') || [...ds].reverse()[0];
  const kid = v?.kid || [...DANG_MO.keys()].find((k) => ntCua(k) === nt);
  const dm = kid && DANG_MO.get(kid);
  if (!dm) return ghiNhatKy(nt, 'Cửa sổ đăng ' + (TEN_NT[nt] || nt) + ' đang đóng');
  const ds2 = await fetch(`http://127.0.0.1:${dm.cong}/json/list`)
    .then((r) => r.json())
    .catch(() => []);
  const tab = ds2.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
  if (!tab) return;
  const so = ['tiktok', 'facebook', 'youtube', 'shopee'].indexOf(nt) + 1;
  const nhan = `🎯 ${TEN_NT[nt] || nt}${v?.ten ? ' · ' + String(v.ten).slice(0, 28) : ''} · ô số ${so}`;
  const cdp = await Cdp.mo(tab.webSocketDebuggerUrl);
  try {
    await cdp.gui('Page.bringToFront', {}, 4000).catch(() => {});
    await cdp
      .gui(
        'Runtime.evaluate',
        {
          expression: `(() => { const mau = ${JSON.stringify(MAU_NHAY[nt] || '#22c55e')};
      document.getElementById('__ldh_nhay')?.remove(); const d = document.createElement('div'); d.id = '__ldh_nhay';
      d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none;border:10px solid ' + mau + ';box-sizing:border-box;animation:__ldhNhay .5s ease-in-out 6 alternate';
      const n = document.createElement('div'); n.textContent = ${JSON.stringify(nhan)};
      n.style.cssText = 'position:absolute;top:18px;left:50%;transform:translateX(-50%);background:' + mau + ';color:#fff;font:800 22px system-ui,sans-serif;padding:12px 22px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.35)';
      d.append(n); const s = document.createElement('style'); s.textContent = '@keyframes __ldhNhay{from{opacity:1}to{opacity:.15}}'; d.append(s);
      document.documentElement.append(d); setTimeout(() => d.remove(), 4000);
      const tien = ${JSON.stringify(`[LUU DINH HUNG · ${TEN_NT[nt] || nt}] `)}; clearInterval(window.__ldhTieuDe);
      const dat = () => { if (!document.title.startsWith(tien)) document.title = tien + document.title.replace(/^\\[LUU DINH HUNG · [^\\]]+\\] /, ''); };
      dat(); window.__ldhTieuDe = setInterval(dat, 1500); })()`,
        },
        4000,
      )
      .catch(() => {});
  } finally {
    cdp.dong();
  }
  nhayLenTruoc(dm.tien_trinh.pid);
  if (v) {
    v.nhay_luc = Date.now();
    guiChiHuy();
  }
}

let dangLaiFn = null;
export function datDangLai(fn) {
  dangLaiFn = fn;
}
function dangLaiTuChiHuy(vid) {
  // Ô nào cũng đăng lại được (lỗi, đã dừng, đang kẹt, đã xong: ô đã xong thì bảng đã hỏi lại trước khi gửi lệnh)
  const v = CHI_HUY.viec.find((x) => x.id === vid);
  if (!v || v.dang_lai) return;
  if (!v.job_id || !dangLaiFn)
    return ghiNhatKy(v.nt, 'Không đăng lại được tại đây: vào danh sách video bấm Đăng lại', 'loi');
  dungLuc = 0;
  v.dang_lai = true;
  const dangChayDo = v.trang_thai === 'dang' || v.trang_thai === 'cho';
  ghiNhatKy(
    v.nt,
    `↻ Đăng lại từ đầu${dangChayDo ? ' (dừng lượt đang chạy trước)' : v.trang_thai === 'xong' ? ' (đã đăng rồi, chủ shop xác nhận đăng thêm)' : ''}: ` +
      v.ten,
  );
  guiChiHuy();
  Promise.resolve()
    .then(() => dangLaiFn(v.job_id, v.kid))
    .then(() => {
      CHI_HUY.viec = CHI_HUY.viec.filter((x) => x !== v);
    })
    .catch((e) => {
      v.dang_lai = false;
      ghiNhatKy(v.nt, 'Không đăng lại được: ' + e.message, 'loi');
    })
    .finally(() => guiChiHuy());
}

// Hủy & đóng: dừng hết, bỏ luôn các lượt đã dừng (không tiếp tục được), đóng cả Trung tâm chỉ huy
let huyFn = null;
export function datHuy(fn) {
  huyFn = fn;
}
// Hủy hẳn 1 lượt đã dừng (nút ✕ Hủy ở ô kênh): video về Chờ đăng ở kênh đó, đóng cửa sổ đăng của kênh
let huyMotFn = null;
export function datHuyMot(fn) {
  huyMotFn = fn;
}
function nhacNhapYT(v) {
  if (v.nt === 'youtube' && v.yt_nhap)
    ghiNhatKy(
      'youtube',
      `YouTube: bản nháp ${v.yt_nhap} đã tải lên ở chế độ riêng tư, chưa xóa: vào https://studio.youtube.com/video/${v.yt_nhap}/edit xóa tay nếu không dùng`,
      'loi',
    );
}
function huyMotChiHuy(vid) {
  const v = CHI_HUY.viec.find((x) => x.id === vid);
  if (!v || !['huy', 'loi'].includes(v.trang_thai)) return;
  try {
    huyMotFn?.(v.job_id, v.kid, v.yt_nhap || '');
  } catch {}
  nhacNhapYT(v);
  dongTrinhDuyet(v.kid).catch(() => {});
  CHI_HUY.viec = CHI_HUY.viec.filter((x) => x !== v);
  ghiNhatKy(v.nt, '✕ Đã hủy đăng: ' + v.ten);
  guiChiHuy();
}
// 🗑 Hủy đăng (bảng đã tạm dừng): hủy mọi lượt đang dừng, đóng cửa sổ đăng, video về Chờ đăng; giữ bảng để xem lượt đã xong
function huyDangDaDung() {
  for (const v of CHI_HUY.viec.filter((x) => x.trang_thai === 'huy')) {
    try {
      huyMotFn?.(v.job_id, v.kid, v.yt_nhap || '');
    } catch {}
    nhacNhapYT(v);
    dongTrinhDuyet(v.kid).catch(() => {});
  }
  const con = CHI_HUY.viec.filter((x) => x.trang_thai !== 'huy');
  ghiNhatKy('', `🗑 Đã hủy ${CHI_HUY.viec.length - con.length} lượt đăng: video về Chờ đăng`);
  CHI_HUY.viec = con;
  guiChiHuy();
}
export function huyDong() {
  dungKhanCap();
  try {
    huyFn?.();
  } catch {}
  CHI_HUY.viec = [];
  CHI_HUY.nhat_ky = [];
  clearInterval(chiHuyNhip);
  const ch = chiHuyMo;
  chiHuyMo = null;
  try {
    ch?.cdp.dong();
    ch?.tien_trinh.kill();
  } catch {}
}

// Hủy đăng 1 kênh (bấm ✕ ở viên "Đang đăng", hoặc tự chống kẹt): lượt đó thành "đã hủy", đóng cửa sổ đăng của kênh
export async function huyKenh(kid, ly = 'Đã hủy đăng') {
  const ds = CHI_HUY.viec.filter((v) => v.kid === kid && v.trang_thai === 'dang');
  for (const v of ds) Object.assign(v, { trang_thai: 'huy', loi: ly, xong_luc: Date.now() });
  ghiNhatKy(ntCua(kid), '✕ ' + ly, 'loi');
  // Đóng cửa sổ cũ trước (tối đa 8 giây) rồi mới nhả hàng, để lượt sau mở cửa sổ mới sạch sẽ
  await Promise.race([dongTrinhDuyet(kid).catch(() => {}), ngu(8000)]);
  for (const v of ds) v.huyNgay?.();
  guiChiHuy();
}
// Thao tác cuối của lượt đang đăng ở kênh này (để chống kẹt): null = không có lượt chuột bay đang chạy
export function hoatDong(kid) {
  const v = CHI_HUY.viec.find((x) => x.kid === kid && x.trang_thai === 'dang');
  if (!v) return null;
  const b = v.buoc[v.buoc.length - 1];
  return {
    luc: b ? b.luc : v.bat_dau || Date.now(),
    buoc: b ? b.chu : 'Đang mở trang',
  };
}
// Lịch sử đăng gần nhất (từ danh sách video) cho Trung tâm chỉ huy lúc không có việc
let lichSuFn = null;
export function datLichSu(fn) {
  lichSuFn = fn;
}
// Nút "🎛 Trung tâm chỉ huy": mở lại, hoặc đưa lên trước nếu đang mở
export async function moTrungTamChiHuy() {
  if (NATIVE.enabled()) return NATIVE.command('show-app', { tab: 'video' });
  if (chiHuyMo && chiHuyMo.tien_trinh.exitCode === null) {
    await chiHuyMo.cdp.gui('Page.bringToFront', {}, 5000).catch(() => {});
    nhayLenTruoc(chiHuyMo.tien_trinh.pid);
    return;
  }
  await moChiHuy();
  if (!chiHuyMo)
    throw new LoiChuotBay('Không mở được Trung tâm chỉ huy (máy chưa có Chrome / Edge?)');
}

// Đăng xong tất cả: đóng các cửa sổ đăng đang đứng ở video vừa đăng (giữ Trung tâm chỉ huy). Không đụng khi còn lượt đang đăng.
export function dongCuaSoDang() {
  if (CHI_HUY.viec.some((v) => v.trang_thai === 'cho' || v.trang_thai === 'dang')) return;
  const ds = [...DANG_MO.keys()].filter((kid) => !DANG_DANG_NHAP.get(kid)?.dang);
  for (const kid of ds) dongTrinhDuyet(kid).catch(() => {});
  if (ds.length) ghiNhatKy('', `Đã đóng ${ds.length} cửa sổ đăng`, 'xong');
  guiChiHuy();
}

// Đăng xong hết, không kênh lỗi: hết 10 giây đếm ngược thì đóng mọi cửa sổ đăng VÀ cửa sổ Trung tâm chỉ huy (anh Huy 17/12/2026)
export function dongCaBang() {
  if (CHI_HUY.viec.some((v) => ['cho', 'dang', 'loi', 'huy'].includes(v.trang_thai)))
    return dongCuaSoDang();
  const ds = [...DANG_MO.keys()].filter((kid) => !DANG_DANG_NHAP.get(kid)?.dang);
  for (const kid of ds) dongTrinhDuyet(kid).catch(() => {});
  CHI_HUY.viec = [];
  CHI_HUY.nhat_ky = [];
  clearInterval(chiHuyNhip);
  const ch = chiHuyMo;
  chiHuyMo = null;
  try {
    ch?.cdp.dong();
    ch?.tien_trinh.kill();
  } catch {}
}

let tiepTucFn = null;
export function datTiepTuc(fn) {
  tiepTucFn = fn;
}
export function tiepTuc() {
  dungLuc = 0;
  ghiNhatKy('', '▶ TIẾP TỤC: xếp lại các video đã dừng', 'xong');
  try {
    tiepTucFn?.();
  } catch (e) {
    ghiNhatKy('', 'Không tiếp tục được: ' + e.message, 'loi');
  }
  guiChiHuy();
}

// ---------- Dừng khẩn cấp: hủy cả hàng chờ, đóng ngay mọi cửa sổ đang đăng ----------
let dungLuc = 0;
export function dungKhanCap() {
  dungLuc = Date.now();
  for (const v of CHI_HUY.viec) {
    if (v.trang_thai === 'cho' || v.trang_thai === 'dang')
      Object.assign(v, {
        trang_thai: 'huy',
        loi: 'Đã dừng',
        xong_luc: Date.now(),
      });
  }
  ghiNhatKy('', '⏸ ĐÃ DỪNG: đóng các cửa sổ đăng, bấm Tiếp tục để đăng tiếp', 'loi');
  for (const kid of [...DANG_MO.keys()]) dongTrinhDuyet(kid).catch(() => {});
  guiChiHuy();
}
export const vuaDung = () => Date.now() - dungLuc < 20000;
let chiHuyDangMo = null;
function moChiHuy() {
  if (!chiHuyDangMo)
    chiHuyDangMo = moChiHuyThat().finally(() => {
      chiHuyDangMo = null;
    });
  return chiHuyDangMo;
}
async function moChiHuyThat() {
  if (NATIVE.enabled()) return; // Publishing status is already part of the main app.
  if (process.env.LDH_KHONG_CHI_HUY) return;
  if (chiHuyMo && chiHuyMo.tien_trinh.exitCode === null) return;
  const exe = timTrinhDuyet();
  const trang = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    'web',
    'control.html',
  );
  if (!exe || !fs.existsSync(trang)) return;
  const dir = path.join(THU_MUC, 'chi-huy');
  fs.mkdirSync(dir, { recursive: true });
  const fileCong = path.join(dir, 'DevToolsActivePort');
  fs.rmSync(fileCong, { force: true });
  const tt = spawn(
    exe,
    [
      `--user-data-dir=${dir}`,
      '--remote-debugging-port=0',
      '--remote-allow-origins=http://127.0.0.1',
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-crash-restore-bubble',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--allow-file-access-from-files',
      '--disable-features=Translate',
      '--lang=vi-VN',
      '--window-size=1200,400',
      '--autoplay-policy=no-user-gesture-required',
      `--app=${pathToFileURL(trang).href}`,
    ],
    { stdio: 'ignore', windowsHide: false },
  );
  tt.on('error', () => {});
  let cong = 0;
  for (let i = 0; i < 60 && !cong; i++) {
    await ngu(250);
    try {
      cong = Number(fs.readFileSync(fileCong, 'utf8').split(/\r?\n/)[0]) || 0;
    } catch {}
  }
  if (!cong) return;
  let tab;
  for (let i = 0; i < 20 && !tab; i++) {
    const ds = await fetch(`http://127.0.0.1:${cong}/json/list`)
      .then((r) => r.json())
      .catch(() => []);
    tab = ds.find((x) => x.type === 'page');
    if (!tab) await ngu(300);
  }
  if (!tab) return;
  const cdp = await Cdp.mo(tab.webSocketDebuggerUrl).catch(() => null);
  if (!cdp) return;
  chiHuyMo = { tien_trinh: tt, cdp };
  for (let i = 0; i < 20; i++) {
    const r = await cdp
      .gui('Runtime.evaluate', { expression: 'typeof window.capNhat', returnByValue: true }, 3000)
      .catch(() => null);
    if (r?.result?.value === 'function') break;
    await ngu(250);
  }
  tt.on('exit', () => {
    if (chiHuyMo?.tien_trinh === tt) chiHuyMo = null;
  });
  try {
    const m = await manHinh(cdp);
    const top = Math.floor(m.h * TI_LE_TREN);
    await datBien(
      cdp,
      tab.id,
      { left: m.x, top: m.y + top, width: m.w, height: m.h - top },
      { epHien: true },
    );
  } catch {}
  await cdp.gui('Page.bringToFront', {}, 5000).catch(() => {});
  nhayLenTruoc(tt.pid);
  await guiChiHuy();
  clearInterval(chiHuyNhip);
  chiHuyNhip = setInterval(() => {
    if (!chiHuyMo) return clearInterval(chiHuyNhip);
    guiChiHuy();
  }, 700);
}

// Cửa sổ đang dùng (để trả lại sau khi mở cửa sổ đăng: chủ shop vẫn làm việc khác, không bị giành bàn phím)
const PS_W = `Add-Type @"
using System; using System.Runtime.InteropServices;
public static class W {
 [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
 [DllImport("user32.dll")] public static extern int GetWindowThreadProcessId(IntPtr h, out int p);
}
"@`;
function cuaSoDangDung() {
  if (process.platform !== 'win32') return 0;
  try {
    return (
      Number(
        execFileSync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            `${PS_W}\n[W]::GetForegroundWindow().ToInt64()`,
          ],
          { encoding: 'utf8', windowsHide: true, timeout: 8000 },
        ).trim(),
      ) || 0
    );
  } catch {
    return 0;
  }
}
// Chỉ trả lại khi cửa sổ đăng (tiến trình pid) đang đứng trước; chủ shop đã tự chuyển sang cửa sổ khác thì thôi
function traCuaSo(h, pid = 0) {
  if (!h || process.platform !== 'win32') return;
  try {
    const p = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `${PS_W}
$h = [IntPtr]${h}
$p = 0; [W]::GetWindowThreadProcessId([W]::GetForegroundWindow(), [ref]$p) | Out-Null
$laChrome = (${pid} -eq 0) -or ($p -eq ${pid}) -or ((Get-Process -Id $p -ErrorAction SilentlyContinue).ProcessName -match '^(chrome|msedge)$' -and (Get-CimInstance Win32_Process -Filter "ProcessId=$p").CommandLine -match 'trinh-duyet')
if ($laChrome -and [W]::IsWindow($h) -and [W]::GetForegroundWindow() -ne $h) { [W]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero); [W]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero); [W]::SetForegroundWindow($h) | Out-Null }`,
      ],
      { stdio: 'ignore', windowsHide: true },
    );
    p.on('error', () => {});
    p.unref();
  } catch {
    /* bỏ qua */
  }
}

async function moTrinhDuyet(kid, url, { hien = true, truoc = true, o: oXin = false } = {}) {
  if (NATIVE.enabled()) {
    const cdp = await NATIVE.open(kid, url, {
      show: hien,
      title: `${tenHoSoKenh(kid)} · ${TEN_NT[ntCua(kid)] || kid}`,
    });
    const tr = new Trang(cdp, kid, hien);
    tr.targetId = cdp.target;
    return tr;
  }
  const chong = Boolean(oXin) && hien && tiLeCuaSoO() < 0; // màn hình nhỏ: cửa sổ to xếp chồng thay cho 3 ô
  const o = Boolean(oXin) && !chong;
  const exe = timTrinhDuyet();
  if (!exe) throw new LoiChuotBay('Máy chưa có Chrome hoặc Edge để đăng bằng chuột bay');
  const dir = thuMucKenh(kid);
  fs.mkdirSync(dir, { recursive: true });
  let dm = DANG_MO.get(kid);
  let cuaSoCu = 0;
  let moiMo = false;
  if (!dm || dm.tien_trinh.exitCode !== null) {
    moiMo = true;
    if ((hien && !truoc) || !hien) cuaSoCu = cuaSoDangDung(); // chạy ngầm cũng nhớ cửa sổ khách đang dùng để trả focus lại
    const fileCong = path.join(dir, 'DevToolsActivePort');
    fs.rmSync(fileCong, { force: true });
    const ts = [
      `--user-data-dir=${dir}`,
      '--remote-debugging-port=0',
      '--remote-allow-origins=http://127.0.0.1',
      ...CO_KHONG_MOI,
      '--hide-crash-restore-bubble',
      '--disable-session-crashed-bubble',
      `--disable-features=${TAT_TINH_NANG},CalculateNativeWinOcclusion`,
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--lang=vi-VN',
      ...(hien
        ? o
          ? ['--window-size=640,480', `--force-device-scale-factor=${tiLeCuaSoO()}`]
          : chong
            ? ['--window-size=1280,860']
            : ['--start-maximized']
        : ['--window-size=1280,860', '--window-position=-3000,-3000']),
      url,
    ];
    // Lần trước cửa sổ bị tắt ngang thì Chrome hỏi "Khôi phục trang?": ghi lại là đã tắt đúng cách (+ tắt mời đăng nhập Chrome, bỏ vị trí cửa sổ ngoài màn hình)
    chuanBiHoSo(dir, { hien });
    const tt = spawn(exe, ts, { stdio: 'ignore', windowsHide: false });
    tt.on('error', () => {});
    let cong = 0;
    for (let i = 0; i < 80 && !cong; i++) {
      await ngu(250);
      try {
        cong = Number(fs.readFileSync(fileCong, 'utf8').split(/\r?\n/)[0]) || 0;
      } catch {}
    }
    if (!cong) {
      try {
        tt.kill();
      } catch {}
      throw new LoiChuotBay(
        'Không mở được trình duyệt (có thể cửa sổ đăng nhập của kênh này đang mở ở chỗ khác: đóng nó rồi thử lại)',
      );
    }
    dm = { tien_trinh: tt, cong, hien };
    DANG_MO.set(kid, dm);
    tt.on('exit', () => {
      if (DANG_MO.get(kid) === dm) {
        DANG_MO.delete(kid);
        INBOX_TABS.delete(kid);
      }
    });
  }
  let tab;
  for (let i = 0; i < 20 && !tab; i++) {
    const ds = await fetch(`http://127.0.0.1:${dm.cong}/json/list`)
      .then((r) => r.json())
      .catch(() => []);
    tab = ds.find(
      (t) =>
        t.type === 'page' && !t.url.startsWith('devtools://') && !INBOX_TABS.get(kid)?.has(t.id),
    );
    if (!tab && ds.some((t) => t.type === 'page' && INBOX_TABS.get(kid)?.has(t.id))) {
      tab = await fetch(`http://127.0.0.1:${dm.cong}/json/new?${encodeURI('about:blank')}`, {
        method: 'PUT',
      })
        .then((r) => r.json())
        .catch(() => null);
    }
    if (!tab) await ngu(300);
  }
  if (!tab) throw new LoiChuotBay('Trình duyệt không có tab nào');
  const cdp = await Cdp.mo(tab.webSocketDebuggerUrl);
  const tr = new Trang(cdp, kid, hien);
  tr.targetId = tab.id;
  if (url && !tab.url.startsWith(url.split('?')[0])) await tr.den(url);
  // Trang luôn nghĩ mình đang được chọn (gõ chữ, bấm vẫn chạy dù cửa sổ nằm phía sau)
  await cdp.gui('Emulation.setFocusEmulationEnabled', { enabled: true }, 5000).catch(() => {});
  if (hien && !truoc) {
    await phongTo(cdp, tab.id);
    // Trả lại cửa sổ chủ shop đang dùng (Chrome có thể giành lại lúc trang tải xong: trả thêm vài nhịp)
    const pid = dm.tien_trinh.pid;
    traCuaSo(cuaSoCu, pid);
    for (const ms of [1500, 4000, 8000]) setTimeout(() => traCuaSo(cuaSoCu, pid), ms);
  } else if (hien && (o || chong)) {
    await (chong ? xepChong : xepO)(cdp, tab.id, ntCua(kid));
    if (moiMo) {
      await cdp.gui('Page.bringToFront', {}, 5000).catch(() => {});
      nhayLenTruoc(dm.tien_trinh.pid);
    }
  } else if (hien) {
    await phongTo(cdp, tab.id);
    await cdp.gui('Page.bringToFront', {}, 5000).catch(() => {});
    nhayLenTruoc(dm.tien_trinh.pid);
  }
  if (!hien && moiMo && cuaSoCu) {
    // chạy ngầm: Chrome vừa mở có thể giành focus, trả lại cửa sổ khách đang dùng vài nhịp
    const pid = dm.tien_trinh.pid;
    traCuaSo(cuaSoCu, pid);
    for (const ms of [800, 2500, 6000]) setTimeout(() => traCuaSo(cuaSoCu, pid), ms);
  }
  return tr;
}

// Mở 1 trang trong trình duyệt riêng của 1 hồ sơ (vd Google AI Studio để khách tạo khóa Gemini), hiện trước mặt
export function moTrang(kid, url) {
  return moTrinhDuyet(kid, url, { hien: true });
}

// Cỡ ảnh JPEG (đọc khung SOF)
function coJpeg(b) {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m))
      return { cao: b.readUInt16BE(i + 5), rong: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return { rong: 1280, cao: 800 };
}

// Windows không cho tiến trình chạy ngầm tự đưa cửa sổ lên trước (chỉ nháy ở thanh Taskbar):
// giả bấm phím Alt rồi đặt cửa sổ lên trên cùng 1 nhịp, khách thấy ngay cửa sổ trước mặt.
function nhayLenTruoc(pid, { giua = false, lau = 20 } = {}) {
  if (process.platform !== 'win32' || !pid) return;
  const ps = `
$ErrorActionPreference='SilentlyContinue'
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class W {
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
 [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
}
"@
for ($i = 0; $i -lt ${lau}; $i++) {
  $h = (Get-Process -Id ${pid}).MainWindowHandle
  if ($h -ne 0) { break }
  Start-Sleep -Milliseconds 300
}
if ($h -eq 0) { exit }
if ([W]::IsIconic($h)) { [W]::ShowWindow($h, 9) | Out-Null }
${giua ? '[W]::ShowWindow($h, 9) | Out-Null; [W]::SetWindowPos($h, [IntPtr]::Zero, 60, 40, 1280, 860, 0x0014) | Out-Null; [W]::ShowWindow($h, 3) | Out-Null' : ''}
[W]::keybd_event(0x12, 0, 0, [UIntPtr]::Zero); [W]::keybd_event(0x12, 0, 2, [UIntPtr]::Zero)
[W]::SetWindowPos($h, [IntPtr](-1), 0, 0, 0, 0, 3) | Out-Null
[W]::SetWindowPos($h, [IntPtr](-2), 0, 0, 0, 0, 3) | Out-Null
[W]::SetForegroundWindow($h) | Out-Null
`;
  try {
    const p = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps],
      { stdio: 'ignore', windowsHide: true },
    );
    p.on('error', () => {});
    p.unref();
  } catch {
    /* bỏ qua */
  }
}

// Hồ sơ trình duyệt của kênh trước khi mở:
// - ghi "đã tắt đúng cách" (khỏi hỏi Khôi phục trang)
// - tắt mời đăng nhập vào Chrome ("Bạn muốn đăng nhập vào Chrome?"): signin.allowed = false, đăng nhập Google / YouTube trong trang vẫn bình thường
// - cửa sổ hiện cho khách: xóa vị trí cửa sổ đã nhớ (lần chạy ngầm trước để ở -3000,-3000 ngoài màn hình nên lần sau mở ra không thấy)
function chuanBiHoSo(dir, { hien = true } = {}) {
  const pf = path.join(dir, 'Default', 'Preferences');
  try {
    fs.mkdirSync(path.dirname(pf), { recursive: true });
    let p = {};
    try {
      p = JSON.parse(fs.readFileSync(pf, 'utf8'));
    } catch {
      /* hồ sơ mới */
    }
    p.profile = {
      ...(p.profile || {}),
      exit_type: 'Normal',
      exited_cleanly: true,
    };
    p.signin = {
      ...(p.signin || {}),
      allowed: false,
      allowed_on_next_startup: false,
    };
    p.browser = { ...(p.browser || {}), has_seen_welcome_page: true };
    if (hien && p.browser.window_placement) delete p.browser.window_placement;
    fs.writeFileSync(pf, JSON.stringify(p));
  } catch (e) {
    nkDN('', 'Không ghi được Preferences: ' + e.message);
  }
}
// Cờ chung: không mời đăng nhập / đồng bộ Chrome, không bong bóng chặn đăng nhập Google
const CO_KHONG_MOI = ['--disable-sync', '--no-first-run', '--no-default-browser-check'];
const TAT_TINH_NANG =
  'Translate,msEdgeSidebarV2,DiceWebSigninInterception,SigninInterceptBubbleV2,ExplicitBrowserSigninUIOnDesktop,ChromeSigninPromo';
// Trình duyệt mồ côi (LUU DINH HUNG tắt ngang / khởi động lại) còn giữ hồ sơ kênh: mở thêm sẽ chỉ "nhập" vào cửa sổ cũ (thường nằm ngoài màn hình)
function dietMoCoi(dir) {
  if (process.platform !== 'win32') return Promise.resolve(0);
  const ps =
    "$d=$env:LDH_DIR; $n=0; Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' or Name='msedge.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($d) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $n++ }; $n";
  return new Promise((res) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps],
      {
        env: { ...process.env, LDH_DIR: '--user-data-dir=' + dir },
        windowsHide: true,
        timeout: 15000,
      },
      (e, out) =>
        res(
          Number(
            String(out || '')
              .trim()
              .split(/\s+/)
              .pop(),
          ) || 0,
        ),
    );
  });
}
// Tiến trình trình duyệt chính (không phải tiến trình con --type=) đang giữ hồ sơ kênh: Chrome tự khởi động lại thì pid đổi
function timPidHoSo(dir) {
  if (process.platform !== 'win32') return Promise.resolve(0);
  const ps =
    "$d=$env:LDH_DIR; $p = Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' or Name='msedge.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($d) -and -not $_.CommandLine.Contains('--type=') } | Select-Object -First 1; if ($p) { $p.ProcessId } else { 0 }";
  return new Promise((res) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps],
      {
        env: { ...process.env, LDH_DIR: '--user-data-dir=' + dir },
        windowsHide: true,
        timeout: 15000,
      },
      (e, out) => res(Number(String(out || '').trim()) || 0),
    );
  });
}
const conSong = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
// Tiến trình có cửa sổ thật trên màn hình không (vị trí, có nằm trong màn hình không)
function xemCuaSo(pid) {
  if (process.platform !== 'win32' || !pid) return Promise.resolve(null);
  const ps = `$ErrorActionPreference='SilentlyContinue'
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class W2 { [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, Ri, B; }
 [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); }
"@
$h = (Get-Process -Id ${pid}).MainWindowHandle
if (-not $h -or $h -eq 0) { 'KHONG'; exit }
$r = New-Object W2+R; [W2]::GetWindowRect($h, [ref]$r) | Out-Null
"CO $($r.L) $($r.T) $($r.Ri) $($r.B) hien=$([W2]::IsWindowVisible($h)) nho=$([W2]::IsIconic($h))"`;
  return new Promise((res) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps],
      { windowsHide: true, timeout: 15000 },
      (e, out) => res(String(out || '').trim() || null),
    );
  });
}
// Nhật ký cửa sổ đăng nhập kênh: nhat-ky-dang-nhap.txt trong thư mục dữ liệu, tự gửi kèm khi khách bấm Báo lỗi
const NK_DN = path.join(DU_LIEU, 'nhat-ky-dang-nhap.txt');
function nkDN(kid, chu) {
  const dong = `${new Date().toLocaleString('vi-VN')} ${kid || '-'}: ${chu}`;
  console.log('[dang nhap] ' + dong);
  try {
    if (fs.existsSync(NK_DN) && fs.statSync(NK_DN).size > 200_000)
      fs.writeFileSync(NK_DN, fs.readFileSync(NK_DN, 'utf8').slice(-100_000));
    fs.appendFileSync(NK_DN, dong + '\n');
  } catch {
    /* bỏ qua */
  }
}
export function docNhatKyDangNhap(soDong = 60) {
  try {
    return fs.readFileSync(NK_DN, 'utf8').trim().split('\n').slice(-soDong).join('\n');
  } catch {
    return '';
  }
}

export async function dongTrinhDuyet(kid) {
  if (NATIVE.enabled()) return NATIVE.closeAutomation(kid);
  const dm = DANG_MO.get(kid);
  if (!dm) return;
  try {
    const v = await fetch(`http://127.0.0.1:${dm.cong}/json/version`).then((r) => r.json());
    const c = await Cdp.mo(v.webSocketDebuggerUrl);
    await c.gui('Browser.close', {}, 5000).catch(() => {});
    c.dong();
  } catch {}
  await ngu(800);
  if (dm.tien_trinh.exitCode === null) {
    try {
      dm.tien_trinh.kill();
    } catch {}
  }
  DANG_MO.delete(kid);
}

// ---------- Visual status for browser automation ----------
const LOP_PHU = AUTOMATION_OVERLAY;
// Kiểu chuột: 'ai' (mặc định: nhanh, dứt khoát, gõ theo cụm) hoặc 'nguoi' (chậm như người thật)
const kieuAi = () => caiDat().chuot_bay?.kieu !== 'nguoi';

// ---------- Xem trực tiếp trong cửa sổ LUU DINH HUNG ----------
// Mỗi lúc chuột bay thao tác (đăng, đăng nhập, đọc Fanpage / kênh, ghim sản phẩm), kể cả cửa sổ chạy ngầm: giao diện hỏi
// danh sách + ảnh màn hình trang đang làm (chụp khi có người xem, không chụp khi không ai xem cho nhẹ máy)
const XEM = new Map(); // mã kênh -> { tr, bat_dau, anh, anh_luc, dang_chup, nen }
// Việc NỀN do app tự chạy (đọc lượt xem, bổ sung ảnh đại diện, AI viết qua trình duyệt): không hiện khung "AI đang thao tác" trong giao diện
const NEN = new Set();
// Kênh mà KHÁCH đang tự mở cửa sổ (nút "Mở trình duyệt"): việc nền không được đóng / giành cửa sổ này
const KHACH = new Set();
const KHACH_TG = new Map(); // kênh -> bộ đếm theo dõi cửa sổ khách mở
const dongNen = (kid) => (KHACH.has(kid) ? Promise.resolve() : dongTrinhDuyet(kid));
let xemLuc = 0;
const dangXem = () => Date.now() - xemLuc < 5000;
export function dsXemTrucTiep() {
  xemLuc = Date.now();
  return [...XEM]
    .filter(([, x]) => x.tr.cdp.ws.readyState === 1 && !x.nen)
    .map(([kid, x]) => ({
      kid,
      nt: ntCua(kid),
      ten: TEN_NT[ntCua(kid)] || kid,
      ai_ho_tro: Boolean(x.tr.aiHoTro),
      buoc: x.tr.buoc || 'Đang mở trang',
      bat_dau: x.bat_dau,
    }));
}
export async function anhXemTrucTiep(kid) {
  xemLuc = Date.now();
  const x = XEM.get(kid);
  if (!x || x.tr.cdp.ws.readyState !== 1) return null;
  if (Date.now() - (x.anh_luc || 0) > 600 && !x.dang_chup) {
    x.dang_chup = true;
    try {
      const r = await x.tr.cdp.gui(
        'Page.captureScreenshot',
        { format: 'jpeg', quality: 55, optimizeForSpeed: true },
        4000,
      );
      x.anh = Buffer.from(r.data, 'base64');
      x.anh_luc = Date.now();
    } catch {
      /* cửa sổ thu nhỏ / đang chuyển trang: giữ ảnh cũ */
    } finally {
      x.dang_chup = false;
    }
  }
  return x.anh || null;
}

class Trang {
  constructor(cdp, kid, hien) {
    this.cdp = cdp;
    this.kid = kid;
    this.hien = hien;
    this.x = ngau(300, 700);
    this.y = ngau(200, 400);
    this.chu = '';
    this.buoc = '';
    // Tab mở thêm (đọc danh sách trong cửa sổ đang mở) đóng thì trả khung xem về tab chính
    cdp.gui('Page.enable', {}, 5000).catch(() => {}); // để nhận sự kiện hộp thoại trang
    if (cdp.native && cdp.target.includes(':chat')) return;
    const truoc = XEM.get(kid);
    XEM.set(kid, { tr: this, bat_dau: Date.now(), nen: NEN.has(kid) });
    cdp.ws.addEventListener('close', () => {
      if (XEM.get(kid)?.tr !== this) return;
      if (truoc && truoc.tr.cdp.ws.readyState === 1) XEM.set(kid, truoc);
      else XEM.delete(kid);
    });
  }
  async js(bieuThuc, { doi = true } = {}) {
    const r = await this.cdp.gui('Runtime.evaluate', {
      expression: bieuThuc,
      awaitPromise: doi,
      returnByValue: true,
    });
    if (r.exceptionDetails)
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  }
  async den(url) {
    await this.cdp.gui('Page.navigate', { url });
    await ngu(1200);
    await this.cho(() => 'document.readyState === "complete"', 45000, 'Trang tải quá lâu').catch(
      () => {},
    );
    await this.phu();
  }
  url() {
    return this.js('location.href');
  }
  get ve() {
    return this.hien || dangXem();
  }
  async phu() {
    if (!this.ve) return; // cửa sổ ngầm: vẫn vẽ con trỏ + dòng bước khi khách đang xem trực tiếp trong LUU DINH HUNG
    const coLopPhu = await this.js('window.__ldhCB?.appearance === "workspace"').catch(() => false);
    if (!coLopPhu) await this.js(LOP_PHU).catch(() => {});
    if (this.chu)
      await this.js(`window.__ldhCB && __ldhCB.bao(${JSON.stringify(this.chu)})`).catch(() => {});
    if (this.mauHs)
      await this.js(`window.__ldhCB && __ldhCB.mau(${JSON.stringify(this.mauHs)})`).catch(() => {});
  }
  async bao(chu) {
    const { ten: tenHs, mau } = nhanHoSoKenh(this.kid);
    this.mauHs = tenHs ? mau : '';
    this.chu = `LUU DINH HUNG · ${tenHs ? tenHs + ' · ' : ''}${TEN_NT[ntCua(this.kid)] || ''} · ${chu}`;
    this.buoc = chu;
    if (this.viec) {
      if (/^Bấm (Đăng|Xuất bản)/.test(chu)) this.viec.da_bam = true;
      this.viec.buoc.push({ luc: Date.now(), chu });
      ghiNhatKy(ntCua(this.kid), chu);
    }
    await this.phu();
    await ngu(kieuAi() ? ngau(150, 350) : ngau(600, 1300));
    if (process.env.LDH_CB_CHUP)
      await ngu(400)
        .then(() =>
          this.cdp.gui('Page.captureScreenshot', {
            format: 'jpeg',
            quality: 60,
          }),
        )
        .then((r) =>
          fs.writeFileSync(
            path.join(process.env.LDH_CB_CHUP, `${Date.now()}.jpg`),
            Buffer.from(r.data, 'base64'),
          ),
        )
        .catch(() => {});
  }
  // Chờ biểu thức JS (chuỗi trả về) đúng
  async cho(bieu, ms, loi, { muc = '', choDang = false } = {}) {
    let het = Date.now() + ms;
    let cuu = 0;
    const dau = Date.now();
    let soiLuc = dau + 20000;
    for (;;) {
      while (Date.now() < het) {
        if (this.cdp.ws.readyState !== 1) throw new LoiChuotBay('Cửa sổ đăng đã bị đóng');
        try {
          const v = await this.js(bieu());
          if (v) return v;
        } catch {}
        // Đứng quá 20 giây: soi popup lạ (WhatsApp, bật thông báo...) đè trang, gỡ bằng nút Lúc khác / X
        if (Date.now() > soiLuc) {
          soiLuc = Date.now() + 5000;
          await this.goPopupLa(muc || loi).catch(() => false);
        }
        await ngu(500);
      }
      // Hết giờ: nhờ AI nhìn màn hình xem có gì chặn (tối đa 2 lần)
      if (cuu++ >= 2 || !(await this.aiCuu(muc || loi, { choDang }))) throw new LoiChuotBay(loi);
      het = Date.now() + 20000;
    }
  }
  // tim: thân hàm JS trả về phần tử. Trả về tâm của phần tử (đã cuộn vào giữa màn hình).
  async viTri(tim, ms = 20000, ten = 'nút cần bấm') {
    const bt = `(() => { const el = (() => { ${tim} })(); if (!el) return null; el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null; return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`;
    let het = Date.now() + ms;
    let cuu = ms >= 10000 ? 0 : 99;
    let soiLuc = Date.now() + 20000;
    for (;;) {
      while (Date.now() < het) {
        if (this.cdp.ws.readyState !== 1) throw new LoiChuotBay('Cửa sổ đăng đã bị đóng');
        if (Date.now() > soiLuc) {
          soiLuc = Date.now() + 5000;
          await this.goPopupLa(ten).catch(() => false);
        }
        const v = await this.js(bt).catch(() => null);
        if (v) {
          // Chờ phần tử đứng yên (trang còn cuộn / còn nhảy bố cục thì đo lại)
          let cu = v;
          for (let i = 0; i < 8; i++) {
            await ngu(120);
            const moi = await this.js(bt).catch(() => null);
            if (!moi) break;
            const yen = Math.abs(moi.x - cu.x) < 1.5 && Math.abs(moi.y - cu.y) < 1.5;
            cu = moi;
            if (yen) break;
          }
          return cu;
        }
        await ngu(500);
      }
      if (cuu++ >= 2 || !(await this.aiCuu(`tìm và dùng được ${ten}`))) break;
      het = Date.now() + 15000;
    }
    throw new LoiChuotBay(
      `Không thấy ${ten} trên trang ${TEN_NT[ntCua(this.kid)]} (nền tảng có thể vừa đổi giao diện)`,
    );
  }

  // ---------- AI cứu: chụp màn hình, nhờ AI xem hình chỉ chỗ bấm để gỡ cái đang chặn (hộp thoại lạ, bóng hướng dẫn...) ----------
  // Trả về true nếu đã làm 1 việc (nên thử lại bước đang kẹt), false nếu AI không giúp được / không có AI xem hình.
  // choDang: đang ở bước đăng nên được bấm nút Đăng / Đăng ngay. Không bao giờ bấm xóa, đăng xuất, thanh toán, báo cáo.
  async aiCuu(muc, { choDang = false } = {}) {
    if (caiDat().chuot_bay?.ai_cuu === false || this.cdp.ws.readyState !== 1) return false;
    this.soCuu = (this.soCuu || 0) + 1;
    if (this.soCuu > 6) return false;
    const chuCu = this.chu;
    let anh = '';
    this.aiHoTro = true;
    try {
      if (this.ve)
        await this.js(
          `window.__ldhCB && __ldhCB.bao('LUU DINH HUNG · Đang xem màn hình để xử lý bước bị kẹt', true)`,
        ).catch(() => {});
      await this.js(
        `document.getElementById('__ldh_cb') && (document.getElementById('__ldh_cb').style.display = 'none')`,
      ).catch(() => {});
      const m = await this.cdp.gui('Page.getLayoutMetrics', {}, 10000);
      const r = await this.cdp.gui(
        'Page.captureScreenshot',
        { format: 'jpeg', quality: 85 },
        15000,
      );
      await this.js(
        `document.getElementById('__ldh_cb') && (document.getElementById('__ldh_cb').style.display = '')`,
      ).catch(() => {});
      const buf = Buffer.from(r.data, 'base64');
      const { rong, cao } = coJpeg(buf);
      const tiLe =
        (m.cssVisualViewport?.clientWidth || m.layoutViewport?.clientWidth || rong) / rong;
      fs.mkdirSync(path.join(THU_MUC, 'ai-cuu'), { recursive: true });
      anh = path.join(THU_MUC, 'ai-cuu', `${this.kid}-${Date.now()}.jpg`);
      fs.writeFileSync(anh, buf);
      const nt = TEN_NT[ntCua(this.kid)] || '';
      const {
        kq,
        co_anh: coAnh,
        nguon,
      } = await hoiAi({
        heThong: `Bạn điều khiển trình duyệt để đăng video lên ${nt} cho chủ shop. Phần mềm đang bị kẹt. Nhìn ảnh chụp màn hình, tìm thứ đang chặn (hộp thoại, bóng hướng dẫn, thông báo, lớp phủ) và chỉ ĐÚNG 1 chỗ cần bấm để gỡ, giữ nguyên nội dung bài đăng.
Luật: không bấm xóa, đăng xuất, thanh toán, mua, báo cáo, đổi tài khoản, liên kết ra ngoài. ${choDang ? 'Đang ở bước đăng: được bấm nút Đăng / Đăng ngay / Vẫn đăng nếu đó là cách để video được đăng.' : 'KHÔNG bấm nút Đăng / Post / Xuất bản.'} Với hộp hỏi bật tính năng / khảo sát / mẹo: chọn Hủy, Để sau, Đã hiểu hoặc dấu X. Nếu đang ở trình sửa ảnh bìa (Nhãn dán, Văn bản, sticker) thì bấm Hủy (không có Hủy thì Lưu) để về trang đăng. Không bao giờ gõ hay chọn Vị trí / địa điểm; danh sách vị trí đang xổ ra thì bấm ra ngoài hoặc dấu X của ô vị trí.
Nếu không thấy gì chặn mà trang đang tải thì trả hanh_dong "cho". Không chắc chắn thì trả "bo_cuoc". Tọa độ x, y tính theo điểm ảnh của ảnh (rộng ${rong}, cao ${cao}), là tâm của nút.`,
        chu: `Bước đang kẹt: ${muc}. Trả JSON.`,
        anh: [anh],
        luocDo: {
          type: 'object',
          additionalProperties: false,
          required: ['hanh_dong', 'x', 'y', 'ten_nut', 'ly_do'],
          properties: {
            hanh_dong: { type: 'string', enum: ['bam', 'cho', 'bo_cuoc'] },
            x: { type: 'number' },
            y: { type: 'number' },
            ten_nut: { type: 'string' },
            ly_do: { type: 'string' },
          },
        },
        thoiGian: 90000,
      });
      if (coAnh === false || (!['api', 'claude-may'].includes(nguon) && coAnh !== true))
        return false; // AI không xem được hình
      console.log(`[ai cuu] ${this.kid}: ${kq.hanh_dong} "${kq.ten_nut}" (${kq.ly_do})`);
      if (kq.hanh_dong === 'cho') {
        await ngu(8000);
        return true;
      }
      if (kq.hanh_dong !== 'bam') return false;
      const x = Number(kq.x) * tiLe;
      const y = Number(kq.y) * tiLe;
      if (!(x > 0 && y > 0)) return false;
      // Kiểm tra chỗ AI chỉ: chữ trên nút đó không được là việc cấm
      const chu = String(
        await this.js(
          `(() => { const e = document.elementFromPoint(${x}, ${y}); const b = e && (e.closest('button, a, [role="button"], [role="menuitem"], label') || e); return b ? (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 80) : ''; })()`,
        ).catch(() => ''),
      );
      if (
        /xóa|xoá|delete|remove|đăng xuất|log ?out|sign ?out|thanh toán|payment|mua|buy|báo cáo|report|chuyển tài khoản|switch account/i.test(
          chu,
        )
      )
        return false;
      if (!choDang && /^(đăng|post|xuất bản|publish|đăng ngay|post now|chia sẻ|share)$/i.test(chu))
        return false;
      if (this.ve)
        await this.js(
          `window.__ldhCB && __ldhCB.bao(${JSON.stringify(`LUU DINH HUNG · Bấm "${String(kq.ten_nut || chu).slice(0, 40)}"`)}, true)`,
        ).catch(() => {});
      await this.diChuot(x, y);
      await ngu(ngau(300, 600));
      await this.cdp.gui('Input.dispatchMouseEvent', {
        type: 'mousePressed',
        x,
        y,
        button: 'left',
        clickCount: 1,
      });
      if (this.ve) await this.js(`window.__ldhCB && __ldhCB.bam(${x},${y})`).catch(() => {});
      await ngu(ngau(60, 120));
      await this.cdp.gui('Input.dispatchMouseEvent', {
        type: 'mouseReleased',
        x,
        y,
        button: 'left',
        clickCount: 1,
      });
      await ngu(1500);
      return true;
    } catch (e) {
      console.log(
        `[ai cuu] ${this.kid}: không giúp được (${String(e.message || e).slice(0, 160)})`,
      );
      return false;
    } finally {
      this.aiHoTro = false;
      this.chu = chuCu;
      await this.phu().catch(() => {});
      if (anh) fs.rm(anh, { force: true }, () => {});
    }
  }
  async diChuot(x, y) {
    const sx = this.x;
    const sy = this.y;
    const kc = Math.hypot(x - sx, y - sy);
    const ai = kieuAi();
    const buoc = ai
      ? Math.max(8, Math.min(16, Math.round(kc / 45)))
      : Math.max(18, Math.min(70, Math.round(kc / 12)));
    const cx = (sx + x) / 2 + (ai ? ngau(-40, 40) : ngau(-120, 120));
    const cy = (sy + y) / 2 + (ai ? ngau(-30, 30) : ngau(-90, 90));
    for (let i = 1; i <= buoc; i++) {
      const t = i / buoc;
      const e = ai ? 1 - (1 - t) ** 3 : t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; // AI: lao nhanh rồi hãm chính xác; người: nhanh dần rồi chậm dần
      const px = (1 - e) ** 2 * sx + 2 * (1 - e) * e * cx + e * e * x;
      const py = (1 - e) ** 2 * sy + 2 * (1 - e) * e * cy + e * e * y;
      await this.cdp.gui('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: px,
        y: py,
      });
      if (this.ve) await this.js(`window.__ldhCB && __ldhCB.di(${px},${py})`).catch(() => {});
      await ngu(ai ? ngau(5, 9) : ngau(10, 22));
    }
    this.x = x;
    this.y = y;
  }
  // Đo chính xác bằng trình duyệt: lấy hình hộp thật của phần tử (DOM.getContentQuads) rồi thử "bấm thử" (elementFromPoint)
  // xem điểm đó có trúng đúng phần tử không. Trả về {x, y, trung} hoặc null nếu không đo được.
  async doChuan(tim) {
    const r = await this.cdp
      .gui('Runtime.evaluate', {
        expression: `(() => { ${tim} })()`,
        returnByValue: false,
      })
      .catch(() => null);
    const objectId = r?.result?.objectId;
    if (!objectId) return null;
    try {
      let x;
      let y;
      let w = 0;
      let h = 0;
      const q = await this.cdp.gui('DOM.getContentQuads', { objectId }).catch(() => null);
      const quad = q?.quads?.find((qq) => qq && qq.length === 8);
      if (quad) {
        const xs = [quad[0], quad[2], quad[4], quad[6]];
        const ys = [quad[1], quad[3], quad[5], quad[7]];
        x = xs.reduce((a, b) => a + b) / 4;
        y = ys.reduce((a, b) => a + b) / 4;
        w = Math.max(...xs) - Math.min(...xs);
        h = Math.max(...ys) - Math.min(...ys);
      }
      // Bấm thử: điểm (x, y) rơi vào phần tử nào? Trúng chính nó / con / cha gần (label bọc ô tick) là được
      const kt = await this.cdp.gui('Runtime.callFunctionOn', {
        objectId,
        returnByValue: true,
        functionDeclaration: `function (x, y) {
          const r = this.getBoundingClientRect();
          if (x === undefined) { x = r.left + r.width / 2; y = r.top + r.height / 2; }
          const phu = document.getElementById('__ldh_cb'); if (phu) phu.style.display = 'none';
          const e = document.elementFromPoint(x, y);
          if (phu) phu.style.display = '';
          const cha = this.parentElement;
          // Công tắc / ô tick tự vẽ: ô thật ẩn, lớp vẽ nằm cạnh (cùng cha) hoặc bọc ngoài là label
          const trung = !!e && (e === this || this.contains(e) || (e.contains(this) && e.closest('label, button, a, [role="button"], [role="switch"], [role="checkbox"], [role="option"]') === e)
            || (cha && cha.contains(e) && cha.getBoundingClientRect().width < 200) || (!!this.closest('label') && this.closest('label').contains(e)));
          return { x, y, w: r.width, h: r.height, trung, che: e && !trung ? (e.innerText || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 40) : '' };
        }`,
        arguments: [{ value: x }, { value: y }],
      });
      const v = kt?.result?.value;
      if (!v) return null;
      return {
        x: v.x,
        y: v.y,
        w: w || v.w,
        h: h || v.h,
        trung: v.trung,
        che: v.che,
      };
    } finally {
      this.cdp.gui('Runtime.releaseObject', { objectId }).catch(() => {});
    }
  }
  // Gỡ popup quảng cáo / mời dùng tính năng (Thêm nút WhatsApp, Bật thông báo, Thử tính năng mới...) đang đè trang.
  // Chỉ bấm nút TỪ CHỐI (Lúc khác / Để sau / Not now / Đóng / X). Không bao giờ bấm nút đồng ý (Thêm nút WhatsApp, Bật...).
  // Không đụng hộp đang soạn bài (có ô gõ chữ, ô chọn file, hay nút Đăng / Chia sẻ / Tiếp) để không mất video đang tải.
  // Danh sách chữ thêm được từ máy chủ (bo-chon.json › popup_tu_go: { nut: [...], hop: [...] }), khỏi ra bản mới.
  async goPopupLa(ly = '') {
    if (this.cdp.ws.readyState !== 1 || this.dangGoPopup) return false;
    this.dangGoPopup = true;
    try {
      const them = await popupTuGo();
      const nutRe = `^(${['lúc khác', 'để sau', 'not now', 'later', 'maybe later', 'không, cảm ơn', 'không phải bây giờ', 'no thanks', 'no, thanks', 'bỏ qua', 'skip', 'đóng', 'close', 'dismiss', ...them.nut].map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`;
      const tim = `const hien = (el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden' && r.bottom > 0 && r.top < innerHeight; };
        const chu = (el) => (el.innerText || el.textContent || '').trim();
        const NUT = new RegExp(${JSON.stringify(nutRe)}, 'i');
        const DONG_Y = /whatsapp|thêm nút|bật|turn on|thử ngay|try (it|now)|đồng ý|cho phép|allow|tiếp tục|continue|đăng ký|subscribe|nâng cấp|mua/i;
        const SOAN = /^(đăng|chia sẻ|tiếp|next|publish|share|post|xuất bản|lưu|save|tải lên|upload)$/i;
        const hop = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"]')].filter(hien)
          .filter((d) => { const r = d.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 40)); return e && (d === e || d.contains(e)); })
          .sort((a, b) => (a.innerText || '').length - (b.innerText || '').length);
        for (const d of hop) {
          if (d.querySelector('[contenteditable="true"], input[type="file"], textarea')) continue;
          const nut = [...d.querySelectorAll('button, [role="button"], a[role="link"], [aria-label]')].filter(hien);
          if (nut.some((b) => SOAN.test(chu(b)))) continue;
          const b = nut.find((n) => NUT.test(chu(n)) && !DONG_Y.test(chu(n)))
            || nut.find((n) => /^(đóng|close|dismiss)$/i.test((n.getAttribute('aria-label') || '').trim()) && (!chu(n) || /^[×✕✖xX]$/.test(chu(n))));
          if (b) return b;
        }
        return null;`;
      const coPop = await this.js(
        `(() => { const b = (() => { ${tim} })(); if (!b) return ''; const d = b.closest('[role="dialog"], [role="alertdialog"], [aria-modal="true"]'); return ((d && d.innerText) || '').replace(/\\s+/g, ' ').trim().slice(0, 80) + ' › ' + ((b.innerText || b.getAttribute('aria-label') || '').trim() || 'X'); })()`,
      ).catch(() => '');
      if (!coPop) return false;
      console.log(
        `[chuot bay] ${TEN_NT[ntCua(this.kid)] || ''}: gỡ popup lạ${ly ? ' (' + ly + ')' : ''}: ${coPop}`,
      );
      await this.bam(tim, 'nút Lúc khác của popup');
      await ngu(600);
      return true;
    } finally {
      this.dangGoPopup = false;
    }
  }
  // Chỗ bấm bị che: tìm lớp đang che (hộp nổi, bóng hướng dẫn) và nút đóng nằm TRONG lớp đó (Lúc khác, Để sau, Đã hiểu, X...)
  async goChe(x, y) {
    const tim = `const phu = document.getElementById('__ldh_cb'); if (phu) phu.style.display = 'none';
      let e = document.elementFromPoint(${x}, ${y}); if (phu) phu.style.display = '';
      const hien = (el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
      const chu = (el) => (el.innerText || el.textContent || el.getAttribute('aria-label') || '').trim();
      const DONG = /^(lúc khác|để sau|đã hiểu|ok, đã hiểu|không, cảm ơn|không phải bây giờ|bỏ qua|hủy|đóng|got it|not now|later|maybe later|skip|cancel|close|dismiss|×|✕|x)$/i;
      for (let p = e, i = 0; p && p !== document.body && i < 12; p = p.parentElement, i++) {
        const ds = [...p.querySelectorAll('button, [role="button"], a, span, div, svg')].filter((n) => hien(n) && n.children.length <= 2);
        const b = ds.find((n) => DONG.test(chu(n))) || ds.find((n) => /close|dong|dismiss/i.test(n.getAttribute('aria-label') || n.getAttribute('data-e2e') || ''));
        if (b) return b.closest('button, [role="button"], a') || b;
        const st = getComputedStyle(p);
        if ((st.position === 'fixed' || +st.zIndex > 100) && p.getBoundingClientRect().width > innerWidth * 0.6) break; // tới lớp phủ ngoài cùng
      }
      return null;`;
    if (!(await this.js(`!!(() => { ${tim} })()`).catch(() => false))) return false;
    await this.bam(tim, 'nút đóng hộp đang che');
    return true;
  }
  async bam(tim, ten) {
    let v = await this.viTri(tim, 25000, ten);
    await this.phu();
    // Lệch nhẹ như người thật nhưng luôn nằm trong lõi nút (1/5 kích thước), không bao giờ ra mép
    const lech = (d) => ngau(-Math.min(6, d / 5), Math.min(6, d / 5));
    let dx = lech(v.w);
    let dy = lech(v.h);
    let x = v.x + dx;
    let y = v.y + dy;
    if (this.ve)
      await this.js(
        `window.__ldhCB && __ldhCB.khung(${v.x},${v.y},${v.w},${v.h},${JSON.stringify(String(ten || '').slice(0, 30))})`,
      ).catch(() => {});
    await this.diChuot(x, y);
    await ngu(kieuAi() ? ngau(90, 180) : ngau(300, 750)); // nhìn rồi mới bấm
    // Đo lại NGAY TRƯỚC khi nhấn: trang có thể đã nhảy trong lúc chuột đang bay; bị che thì gỡ rồi đo lại
    for (let lan = 0; lan < 4; lan++) {
      const c = await this.doChuan(tim).catch(() => null);
      if (!c) break;
      const kx = c.x + Math.max(-c.w / 5, Math.min(c.w / 5, dx));
      const ky = c.y + Math.max(-c.h / 5, Math.min(c.h / 5, dy));
      if (c.trung && Math.hypot(kx - x, ky - y) < 2) break;
      if (!c.trung) {
        console.log(`[chuot bay] ${ten}: điểm bấm bị che bởi "${c.che}", gỡ rồi đo lại`);
        if (lan === 0 && !this.dangGoChe) {
          this.dangGoChe = true;
          try {
            await this.goChe(x, y);
          } catch {
            /* không gỡ được thì đi bước sau */
          } finally {
            this.dangGoChe = false;
          }
        }
        if (lan === 1) await this.dongHop().catch(() => {});
        if (lan === 2) await this.aiCuu(`bấm ${ten} (đang bị "${c.che}" che)`).catch(() => {});
        await ngu(400);
        v = (await this.viTri(tim, 5000, ten).catch(() => null)) || v;
        dx = lech(v.w);
        dy = lech(v.h);
        x = v.x + dx;
        y = v.y + dy;
      } else {
        x = kx;
        y = ky;
      }
      await this.diChuot(x, y);
      await ngu(kieuAi() ? ngau(40, 90) : ngau(120, 250));
    }
    await this.cdp.gui('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      clickCount: 1,
    });
    if (this.ve) await this.js(`window.__ldhCB && __ldhCB.bam(${x},${y})`).catch(() => {});
    await ngu(ngau(50, 110));
    await this.cdp.gui('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      clickCount: 1,
    });
    await ngu(kieuAi() ? ngau(250, 500) : ngau(700, 1500));
  }
  // Bấm nếu nút hiện ra trong ms (hộp hỏi lại, bảng gợi ý...), không có thì thôi
  async bamNeuCo(tim, ms = 5000) {
    try {
      await this.viTri(tim, ms);
    } catch {
      return false;
    }
    await this.bam(tim, 'nút');
    return true;
  }
  async phim(key, code, ma, them = {}) {
    await this.cdp.gui('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key,
      code,
      windowsVirtualKeyCode: ma,
      ...(key === 'Enter' ? { text: '\r' } : {}),
      ...them,
    });
    await this.cdp.gui('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode: ma,
      modifiers: them.modifiers || 0,
    });
  }
  // Đóng hộp thoại / bóng hướng dẫn nền tảng tự bật lên che chỗ cần bấm (không đụng hộp xác nhận Đăng)
  async dongHop() {
    for (let lan = 0; lan < 4; lan++) {
      // Chỉ bấm nút NẰM TRÊN CÙNG (bấm tới được). Nút của hộp nằm dưới nền mờ của hộp khác (vd hộp tải lên YouTube)
      // thì bỏ qua: trước đây app gỡ nền mờ rồi bấm/Esc, làm đóng luôn hộp tải lên, mất ô tiêu đề (lỗi 14/12/2026 20:42)
      const tim = `const hien = (el) => { const r = el.getBoundingClientRect(); if (!(r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden')) return false;
          const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!e) return false;
          if (e === el || el.contains(e) || e.contains(el)) return true; const h = e.getRootNode && e.getRootNode().host; return Boolean(h && (h === el || el.contains(h))); };
        const chu = (el) => (el.innerText || el.textContent || '').trim();
        const nut = [...document.querySelectorAll('button, div[role="button"]')].filter(hien);
        const hop = [...document.querySelectorAll('[role="dialog"], .TUXModal, [class*="Modal"], [class*="modal"]')].filter(hien);
        for (const h of hop) {
          if (/kiểm tra nội dung tự động|automatic content check|turn on automatic|kiểm tra bản quyền/i.test(chu(h))) {
            const b = [...h.querySelectorAll('button, div[role="button"]')].find((x) => /^(hủy|cancel|không|not now)$/i.test(chu(x)));
            if (b) return b;
          }
        }
        return nut.find((x) => /^(đã hiểu|got it|ok, đã hiểu|để sau|lúc khác|not now|later|maybe later|bỏ qua|skip)$/i.test(chu(x))) || null;`;
      if (!(await this.bamNeuCo(tim, 600))) return;
      await ngu(500);
    }
  }
  // Ô đang được chọn có đúng là ô cần gõ không (tránh Ctrl+A chọn cả trang khi hộp thoại che mất)
  async dangOTrong(tim) {
    // YouTube Studio (Polymer/ShadyDOM) đổi document.activeElement thành thẻ cha bọc ngoài: hỏi thêm :focus / :focus-within và chỗ con trỏ
    return Boolean(
      await this.js(
        `(() => { const o = (() => { ${tim} })(); if (!o) return false; const a = document.activeElement;
      if (a && a !== document.body && (o === a || o.contains(a))) return true;
      try { if (o.matches(':focus, :focus-within')) return true; } catch {}
      const s = getSelection(); const n = s && s.rangeCount ? s.anchorNode : null;
      return !!(n && o.contains(n) && a && a !== document.body && a.contains(o)); })()`,
      ).catch(() => false),
    );
  }
  async bamVaoO(tim, ten) {
    for (let lan = 0; lan < 3; lan++) {
      await this.dongHop();
      await this.bam(tim, ten);
      if (await this.dangOTrong(tim)) return;
      if (lan === 1) await this.aiCuu(`bấm vào ${ten} để gõ chữ (đang có thứ che)`);
      await ngu(800);
    }
    throw new LoiChuotBay(`Không bấm vào được ${ten} (có hộp thoại che): chụp màn hình gửi hỗ trợ`);
  }
  // Đứng trong ô rồi mới xóa và gõ; đang gõ mà bị hộp thoại cướp mất ô thì gỡ hộp, bấm lại vào ô, đưa con trỏ về cuối chữ
  async goVaoO(tim, ten, chu, { xuongDong = true } = {}) {
    const tk = (this.tkGo = (this.tkGo || 0) + 1);
    const conGo = () => {
      if (this.tkGo !== tk) throw new LoiChuotBay('đã dừng gõ');
    };
    await this.bamVaoO(tim, ten);
    conGo();
    if (!(await this.dangOTrong(tim))) await this.bamVaoO(tim, ten);
    await this.xoaHet();
    const dong = String(chu || '').split(/(?<=\n)/);
    for (const phan of dong) {
      const ky = Array.from(phan);
      for (let i = 0; i < ky.length; i += 24) {
        conGo();
        if (!(await this.dangOTrong(tim))) {
          await this.bamVaoO(tim, ten);
          conGo();
          await this.js(
            `(() => { const o = (() => { ${tim} })(); if (!o) return; o.focus(); const r = document.createRange(); r.selectNodeContents(o); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); })()`,
          ).catch(() => {});
        }
        await this.go(ky.slice(i, i + 24).join(''), { xuongDong });
      }
    }
  }
  // ---------- Tùy chọn trên trang đăng: công tắc (bật/tắt) và ô chọn theo chữ nhãn ----------
  // Tìm công tắc / ô tick nằm gần chữ nhãn. Trả về true = đã đúng, false = bấm mà không đổi được, null = không thấy trên trang.
  async datCongTac(nhan, bat) {
    const tim = `const re = ${nhan}; const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
      const nhanEl = [...document.querySelectorAll('span, div, label, p, h3, h4')].filter((e) => hien(e) && e.children.length < 4 && (e.innerText || '').length < 80 && re.test((e.innerText || '').trim()));
      for (const n of nhanEl) { let p = n; for (let i = 0; i < 5 && p; i++, p = p.parentElement) {
        const c = p.querySelector('[role="switch"], input[type="checkbox"]');
        if (c) return hien(c) ? c : (c.closest('label') || c.parentElement); } }
      return null;`;
    const trangThai = `(() => { const c = (() => { ${tim} })(); if (!c) return null; const i = c.matches('input') ? c : c.querySelector('input[type="checkbox"]') || c;
      const a = i.getAttribute('aria-checked') ?? c.getAttribute('aria-checked'); return a !== null ? a === 'true' : Boolean(i.checked); })()`;
    const dang = await this.js(trangThai).catch(() => null);
    if (dang === null) return null;
    if (dang === bat) return true;
    await this.bam(tim, 'công tắc');
    await ngu(600);
    return (await this.js(trangThai).catch(() => null)) === bat;
  }
  // Ô chọn (dropdown) gần chữ nhãn: bấm mở rồi chọn dòng có chữ khớp. null = không thấy ô.
  async chonO(nhan, luaChon) {
    const o = `const re = ${nhan}; const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
      const nhanEl = [...document.querySelectorAll('span, div, label, p, h3, h4')].filter((e) => hien(e) && e.children.length < 4 && (e.innerText || '').length < 80 && re.test((e.innerText || '').trim()));
      for (const n of nhanEl) { let p = n; for (let i = 0; i < 5 && p; i++, p = p.parentElement) {
        const c = p.querySelector('[role="combobox"], [aria-haspopup], select, button[class*="elect"], div[class*="elect"]'); if (c && hien(c)) return c; } }
      return null;`;
    if (!(await this.js(`!!(() => { ${o} })()`).catch(() => false))) return null;
    const hienTai = String(
      await this.js(
        `(() => { const c = (() => { ${o} })(); return (c.innerText || c.value || '').trim().split('\\n')[0]; })()`,
      ).catch(() => ''),
    );
    if (new Function(`return ${luaChon}`)().test(hienTai)) return true;
    await this.bam(o, 'ô chọn');
    await ngu(900);
    await doTrang(this, 'o-chon');
    const dong = `const re = ${luaChon}; return [...document.querySelectorAll('[role="option"], [role="menuitem"], li, [class*="ption"]')].find((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && e.children.length < 6 && re.test((e.innerText || '').trim().split('\\n')[0].trim()); }) || null;`;
    if (!(await this.bamNeuCo(dong, 4000))) {
      await this.phim('Escape', 'Escape', 27);
      return false;
    }
    return true;
  }
  async xoaHet() {
    await this.phim('a', 'KeyA', 65, { modifiers: 2, commands: ['selectAll'] });
    await ngu(120);
    await this.phim('Backspace', 'Backspace', 8);
    await ngu(200);
  }
  // Gõ như người: từng chữ, nghỉ ở dấu câu. Chạy ngầm thì gõ nhanh theo cụm.
  async go(chu, { xuongDong = true } = {}) {
    const tk = this.tkGo;
    const conGo = () => {
      if (this.tkGo !== tk) throw new LoiChuotBay('đã dừng gõ');
    };
    if (kieuAi()) {
      // Kiểu AI: chữ chạy ra theo cụm 2-5 ký tự, rất nhanh (như AI đang viết), xuống dòng bằng phím Enter thật
      const ky = Array.from(String(chu || ''));
      let i = 0;
      while (i < ky.length) {
        conGo();
        if (ky[i] === '\n') {
          if (xuongDong) await this.phim('Enter', 'Enter', 13);
          i++;
          await ngu(ngau(40, 90));
          continue;
        }
        let n = Math.round(ngau(2, 5));
        let cum = '';
        while (n-- > 0 && i < ky.length && ky[i] !== '\n') cum += ky[i++];
        await this.cdp.gui('Input.insertText', { text: cum });
        if (this.ve && i % 3 === 0) this.js('window.__ldhCB && __ldhCB.go()').catch(() => {});
        await ngu(ngau(14, 32));
      }
      return;
    }
    // Gõ đúng tốc độ người (cả lúc chạy ngầm): ~5 chữ/giây, nghỉ ở dấu câu, xuống dòng, thỉnh thoảng dừng nghĩ
    const ky = Array.from(String(chu || ''));
    let toiNghi = Math.round(ngau(25, 45));
    for (let i = 0; i < ky.length; i++) {
      conGo();
      const c = ky[i];
      if (c === '\n') {
        if (xuongDong) await this.phim('Enter', 'Enter', 13);
      } else await this.cdp.gui('Input.insertText', { text: c });
      let cho =
        c === '\n'
          ? ngau(225, 475)
          : /[.,!?…:;]/.test(c)
            ? ngau(150, 350)
            : c === ' '
              ? ngau(60, 130)
              : ngau(42, 105);
      if (--toiNghi <= 0) {
        cho += ngau(300, 750);
        toiNghi = Math.round(ngau(25, 45));
      }
      await ngu(cho);
    }
  }
  async chonFile(tim, file) {
    const r = await this.cdp.gui('Runtime.evaluate', {
      expression: `(() => { ${tim} })()`,
      returnByValue: false,
    });
    const objectId = r.result?.objectId;
    if (!objectId)
      throw new LoiChuotBay(
        `Không thấy chỗ chọn video trên trang ${TEN_NT[ntCua(this.kid)]} (nền tảng có thể vừa đổi giao diện)`,
      );
    await this.cdp.gui('DOM.setFileInputFiles', {
      files: [path.resolve(file)],
      objectId,
    });
  }
  async chupLoi(ten) {
    try {
      const r = await this.cdp.gui(
        'Page.captureScreenshot',
        { format: 'jpeg', quality: 70 },
        15000,
      );
      const d = path.join(THU_MUC, 'loi');
      fs.mkdirSync(d, { recursive: true });
      try {
        for (const x of fs.readdirSync(d)) {
          const p = path.join(d, x);
          if (Date.now() - fs.statSync(p).mtimeMs > 14 * 864e5) fs.rmSync(p, { force: true });
        }
      } catch {
        /* bỏ qua */
      }
      const f = path.join(d, `${new Date().toISOString().replace(/[:.]/g, '-')}-${ten}.jpg`);
      fs.writeFileSync(f, Buffer.from(r.data, 'base64'));
      return f;
    } catch {
      return '';
    }
  }
  async cookie(urls) {
    const r = await this.cdp.gui('Network.getCookies', { urls }).catch(() => ({ cookies: [] }));
    return r.cookies || [];
  }
}

// JS tìm phần tử theo chữ hiện trên nút (tiếng Việt + tiếng Anh)
const theoChu = (chon, ds) => `const ds = ${JSON.stringify(ds.map((s) => s.toLowerCase()))};
  return [...document.querySelectorAll(${JSON.stringify(chon)})].find((el) => { const t = (el.innerText || el.getAttribute('aria-label') || '').trim().toLowerCase();
    return ds.includes(t) && !el.closest('[aria-hidden="true"]') && el.getAttribute('aria-disabled') !== 'true' && !el.disabled; });`;

// ---------- Đăng nhập (chủ kênh tự đăng nhập trong cửa sổ phần mềm mở) ----------
const DANG_NHAP = {
  tiktok: {
    url: 'https://www.tiktok.com/login/qrcode',
    cookie: ['https://www.tiktok.com'],
    ten_cookie: 'sessionid',
  },
  facebook: {
    url: 'https://www.facebook.com/login',
    cookie: ['https://www.facebook.com'],
    ten_cookie: 'c_user',
  },
  youtube: {
    url: 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fstudio.youtube.com%2F',
    cookie: ['https://www.youtube.com', 'https://studio.youtube.com'],
    ten_cookie: 'SAPISID',
  },
  // Kênh Người Bán Shopee: cookie phiên người bán SPC_SC_SESSION / SC_SSO (SC_SSO_U, SPC_U = mã người dùng). Phải vào được
  // banhang.shopee.vn (không còn ở trang đăng nhập / xác minh email) mới tính là xong. Sau đăng nhập Shopee về "/?is_from_login=true".
  shopee: {
    url: 'https://accounts.shopee.vn/seller/login?next=https%3A%2F%2Fbanhang.shopee.vn%2F',
    cookie: ['https://banhang.shopee.vn', 'https://shopee.vn'],
    ten_cookie: ['SPC_SC_SESSION', 'SC_SSO', 'SPC_SC_TK'],
    trang: /^https:\/\/banhang\.shopee\.vn\/(?!(account\/)?(signin|login))/,
  },
};
// Đã đăng nhập: có cookie phiên (và với Shopee: đã vào tới Kênh Người Bán, không còn ở trang đăng nhập / xác minh)
const coPhien = (dn, cks) =>
  [].concat(dn.ten_cookie).some((t) => cks.some((c) => c.name === t && c.value));

async function docTaiKhoan(tr, nt, cks) {
  if (nt === 'tiktok') {
    if (!/tiktok\.com/.test(await tr.url())) await tr.den('https://www.tiktok.com/');
    const j = await tr
      .js(
        `fetch('/passport/web/account/info/?aid=1459', { credentials: 'include' }).then((r) => r.json()).catch(() => null)`,
      )
      .catch(() => null);
    const u = j?.data?.username || j?.data?.unique_id;
    return {
      ten: u ? '@' + u : j?.data?.screen_name || 'TikTok',
      ma: String(j?.data?.user_id_str || j?.data?.user_id || u || ''),
      anh: j?.data?.avatar_url || j?.data?.avatar_larger || '',
    };
  }
  if (nt === 'facebook') {
    const id = cks.find((c) => c.name === 'c_user')?.value || '';
    if (!/facebook\.com/.test(await tr.url())) await tr.den('https://www.facebook.com/');
    const ten = await tr
      .js(
        `(() => { const a = document.querySelector('[role="banner"] [aria-label][role="link"] image, svg[aria-label] image');
      const t = document.querySelector('[aria-label="Trang cá nhân của bạn"], [aria-label="Your profile"]'); return (t && t.getAttribute('aria-label') !== 'Your profile' && t.innerText) || ''; })()`,
      )
      .catch(() => '');
    const anh = await tr.js(JS_ANH_FB).catch(() => '');
    return { ten: ten || `Facebook ${id}`, ma: id, anh: anh || '' };
  }
  if (nt === 'shopee') {
    const ma =
      ['SC_SSO_U', 'SPC_SC_UD', 'SPC_U']
        .map((t) => cks.find((c) => c.name === t)?.value)
        .find((v) => v && v !== '-') || '';
    if (!/banhang\.shopee\.vn/.test(await tr.url())) await tr.den('https://banhang.shopee.vn/');
    await ngu(2500);
    // Tên shop: thử API thông tin shop của Kênh Người Bán, không được thì đọc ở góc trên trang
    const j = await tr
      .js(
        `fetch('/api/selleraccount/shop_info/', { credentials: 'include' }).then((r) => r.json()).catch(() => null)`,
      )
      .catch(() => null);
    const tenApi = j?.data?.name || j?.data?.shop_name || j?.name || '';
    const tenTrang = tenApi
      ? ''
      : await tr
          .js(
            `(() => { const e = document.querySelector('[class*="account-name"], [class*="shop-name"], [class*="username"], [class*="user-name"]'); return e ? e.innerText.trim().slice(0, 60) : ''; })()`,
          )
          .catch(() => '');
    const logo = String(
      j?.data?.portrait || j?.data?.logo || j?.data?.avatar || j?.data?.shop_logo || '',
    );
    return {
      ten: tenApi || tenTrang || `Shop ${ma}`.trim(),
      ma: String(j?.data?.shop_id || ma || ''),
      anh: /^https?:/.test(logo) ? logo : logo ? 'https://cf.shopee.vn/file/' + logo : '',
    };
  }
  if (!/studio\.youtube\.com/.test(await tr.url())) await tr.den('https://studio.youtube.com/');
  const v = await tr
    .cho(
      () => `(() => { const c = window.ytcfg && ytcfg.get && ytcfg.get('CHANNEL_ID'); const t = document.querySelector('#entity-name, ytcp-entity-name, .entity-name');
    return c ? { ma: c, ten: (t && t.innerText.trim()) || '' } : null; })()`,
      25000,
      '',
    )
    .catch(() => null);
  const anh = await tr
    .js(
      `(() => { const i = document.querySelector('#avatar-btn img, ytcp-entity-image img, #entity-page-header img, #channel-image img'); return i && /^https?:/.test(i.src) ? i.src : ''; })()`,
    )
    .catch(() => '');
  return { ten: v?.ten || 'Kênh YouTube', ma: v?.ma || '', anh: anh || '' };
}

// ---------- Ảnh đại diện kênh (logo): tải về lưu trong thư mục dữ liệu, không dùng link nền tảng (hết hạn) ----------
export const THU_MUC_ANH_KENH = path.join(DU_LIEU, 'anh-kenh');
const JS_ANH_FB = `(() => { const e = document.querySelector('[aria-label="Trang cá nhân của bạn"] image, [aria-label="Your profile"] image, [role="banner"] image'); const u = (e && (e.getAttribute('xlink:href') || e.getAttribute('href'))) || ''; return /^https?:/.test(u) ? u : ''; })()`;
async function luuAnhKenh(goc, url) {
  if (!/^https?:\/\//.test(String(url || ''))) return '';
  const r = await fetch(url, {
    headers: {
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      accept: 'image/*',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) return '';
  const ct = r.headers.get('content-type') || '';
  if (!/^image\/(jpeg|png|webp|gif)/.test(ct)) return '';
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 400 || buf.length > 2_000_000) return '';
  fs.mkdirSync(THU_MUC_ANH_KENH, { recursive: true });
  const co = String(goc)
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .slice(0, 70);
  const ten = `${co}~${Date.now().toString(36)}.${ct.includes('png') ? 'png' : ct.includes('webp') ? 'webp' : ct.includes('gif') ? 'gif' : 'jpg'}`;
  fs.writeFileSync(path.join(THU_MUC_ANH_KENH, ten), buf);
  for (const f of fs.readdirSync(THU_MUC_ANH_KENH))
    if (f.startsWith(co + '~') && f !== ten)
      fs.rmSync(path.join(THU_MUC_ANH_KENH, f), { force: true });
  return ten;
}

// ---------- Đăng vào đâu: trang cá nhân / Fanpage (Facebook), kênh (YouTube) ----------
// 1 tài khoản Facebook quản lý nhiều Trang, 1 tài khoản Google có nhiều kênh: đọc danh sách sau khi đăng nhập,
// chủ shop chọn "Đăng vào" trên thẻ kênh; lúc đăng chuột bay chuyển sang đúng trang / kênh đó rồi mới đăng.
const xoaIUser = (tr) =>
  tr.cdp.gui('Network.deleteCookies', { name: 'i_user', domain: '.facebook.com' }).catch(() => {});
const iUser = async (tr) =>
  (await tr.cookie(['https://www.facebook.com'])).find((c) => c.name === 'i_user')?.value || '';
// Trang "Trang của bạn": mỗi thẻ Trang có link trang (tên) rồi tới link Quảng cáo chứa page_id=
const JS_DS_TRANG = `(() => { const out = []; let ten = '', url = '';
  const sach = (h) => h.replace(/([?&])__tn__=[^&]*&?/, '$1').replace(/[?&]$/, '');
  for (const a of document.querySelectorAll('[role="main"] a[href]')) {
    const h = sach(a.href); const t = (a.innerText || '').trim().replace(/\\s+/g, ' ');
    const m = h.match(/[?&]page_id=(\\d+)/);
    if (m) { if (ten && !out.some((x) => x.url === url)) { const so = url.match(/profile\\.php\\?id=(\\d+)/) || url.match(/facebook\\.com\\/(\\d+)\\/?$/); out.push({ id: so ? so[1] : 'p' + m[1], ten, url, page_id: m[1], loai: 'trang' }); } ten = ''; continue; }
    if (t && !/^(ảnh đại diện|profile picture)/i.test(t) && /^https:\\/\\/www\\.facebook\\.com\\/(profile\\.php\\?id=\\d+|[A-Za-z0-9.\\-]+\\/?)$/.test(h)) { ten = t.slice(0, 80); url = h; }
  }
  return out; })()`;
// YouTube: danh sách kênh của tài khoản Google ở trang chuyển kênh (dữ liệu ytInitialData)
// Tìm ĐÚNG thẻ kênh trong danh sách chuyển kênh: theo ID kênh (UC…) rồi @handle. Nhiều kênh tên gần trùng (ANH THỢ ĐỤNG / Anh Thợ Đụng / Anh Thợ Đó)
// nên KHÔNG khớp theo tên kiểu không phân biệt hoa thường; chỉ khi kênh cũ không có ID lẫn @handle mới khớp tên ĐÚNG Y HỆT và phải duy nhất.
const JS_THE_KENH_YT = (
  d,
) => `const ma = ${JSON.stringify(d.ucid || '')}, the = ${JSON.stringify(String(d.the || '').startsWith('@') ? d.the.toLowerCase() : '')}, ten = ${JSON.stringify(
  String(d.ten || '')
    .normalize('NFC')
    .trim(),
)};
  const ds = [...document.querySelectorAll('ytd-account-item-renderer')];
  const du = (e) => { try { return JSON.stringify(e.data || (e.__data && e.__data.data) || (e.polymerController && e.polymerController.data) || {}); } catch { return ''; } };
  const dong = (e) => (e.innerText || '').split('\\n').map((s) => s.normalize('NFC').trim());
  if (ma) { const x = ds.find((e) => du(e).includes(ma)); if (x) return x; }
  if (the) { const x = ds.find((e) => dong(e).some((s) => s.toLowerCase() === the) || du(e).toLowerCase().includes('"' + the + '"')); if (x) return x; }
  if (ma || the) return null;
  const c = ds.filter((e) => dong(e).includes(ten)); return c.length === 1 ? c[0] : null;`;
const JS_DS_KENH_YT = `(() => { const out = []; const chu = (x) => !x ? '' : x.simpleText || (x.runs || []).map((r) => r.text).join('') || (typeof x === 'string' ? x : '');
  const tim = (o, f, d = 0) => { if (!o || typeof o !== 'object' || d > 12) return undefined; for (const [k, v] of Object.entries(o)) { const r = f(k, v); if (r !== undefined) return r; const s = tim(v, f, d + 1); if (s !== undefined) return s; } return undefined; };
  const di = (o, d = 0) => { if (!o || typeof o !== 'object' || d > 30) return; if (o.accountName && !Array.isArray(o)) {
      const ten = chu(o.accountName).trim(); const tay = chu(o.channelHandle).trim(), bl = chu(o.accountByline).trim();
      if (ten) out.push({ ten, the: tay || (bl.startsWith('@') ? bl : ''), nguoi_dk: bl && !bl.startsWith('@') ? bl.slice(0, 60) : '', page_id: tim(o, (k, v) => (k === 'pageId' && typeof v === 'string' ? v : undefined)) || '',
        ucid: tim(o, (k, v) => (typeof v === 'string' && /^UC[\\w-]{22}$/.test(v) ? v : undefined)) || '', khoa: tim(o, (k, v) => (k === 'clientCacheKey' && typeof v === 'string' ? v : undefined)) || '', chon: Boolean(o.isSelected),
        anh: tim(o, (k, v) => (k === 'accountPhoto' && v && v.thumbnails && v.thumbnails.length ? v.thumbnails[v.thumbnails.length - 1].url : undefined)) || '' }); return; }
    for (const v of Object.values(o)) di(v, d + 1); };
  di(window.ytInitialData);
  for (const e of document.querySelectorAll('ytd-account-item-renderer')) di(e.data || (e.__data && e.__data.data) || (e.polymerController && e.polymerController.data));
  return out; })()`;
// Danh sách kênh lấy thẳng từ YouTube (cùng nguồn trang "Tất cả các kênh" dùng): đủ mọi kênh, kể cả kênh "Bạn là người quản lý"
const JS_API_KENH_YT = `(async () => { try {
  const ck = document.cookie.split('; ').map((x) => x.split('=')); const sap = (ck.find((x) => x[0] === 'SAPISID') || ck.find((x) => x[0] === '__Secure-3PAPISID') || [])[1];
  const cf = (k) => (window.ytcfg && ytcfg.get && ytcfg.get(k)); if (!sap || !cf('INNERTUBE_CONTEXT')) return null;
  const ts = Math.floor(Date.now() / 1000); const o = location.origin;
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(ts + ' ' + sap + ' ' + o)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const r = await fetch('/youtubei/v1/account/accounts_list?prettyPrint=false' + (cf('INNERTUBE_API_KEY') ? '&key=' + cf('INNERTUBE_API_KEY') : ''), { method: 'POST', credentials: 'include',
    headers: { 'content-type': 'application/json', authorization: 'SAPISIDHASH ' + ts + '_' + h, 'x-origin': o, 'x-goog-authuser': String(cf('SESSION_INDEX') || 0) },
    body: JSON.stringify({ context: cf('INNERTUBE_CONTEXT'), requestType: 'ACCOUNTS_LIST_REQUEST_TYPE_CHANNEL_SWITCHER', callCircumstance: 'SWITCHING_USERS_FULL' }) });
  return r.ok ? await r.json() : null; } catch { return null; } })()`;
// Gộp kết quả, bỏ trùng (2 kênh cùng tên khác @handle vẫn giữ cả 2)
function gopKenhYT(...dss) {
  const out = [];
  for (const x of dss.flat()) {
    if (!x?.ten) continue;
    const ucid = x.ucid || (x.khoa && /^[\w-]{22}$/.test(x.khoa) ? 'UC' + x.khoa : '');
    const cu = out.find(
      (y) =>
        y.ten === x.ten &&
        (!y.the || !x.the || y.the === x.the) &&
        (!y.page_id || !x.page_id || y.page_id === x.page_id),
    );
    if (cu) {
      cu.the ||= x.the;
      cu.page_id ||= x.page_id;
      cu.ucid ||= ucid;
      cu.chon ||= x.chon;
      cu.nguoi_dk ||= x.nguoi_dk || '';
      cu.anh ||= x.anh || '';
      continue;
    }
    out.push({
      ten: x.ten,
      the: x.the || '',
      page_id: x.page_id || '',
      ucid,
      chon: Boolean(x.chon),
      nguoi_dk: x.nguoi_dk || '',
      anh: x.anh || '',
    });
  }
  return out.map((x) => ({
    id: x.ucid || (x.page_id ? 'pg' + x.page_id : 'ten:' + x.ten),
    ten: x.ten,
    the: x.the,
    page_id: x.page_id,
    ucid: x.ucid,
    nguoi_dk: x.nguoi_dk,
    loai: 'kenh',
    chon: x.chon,
    anh_url: x.anh || '',
  }));
}
const JS_PHAN_TICH_YT = (bien) =>
  JS_DS_KENH_YT.replace('di(window.ytInitialData);', `di(${bien});`).replace(
    /\n  for \(const e of document[^\n]*/,
    '',
  );

// Trả về { ds, dang } : danh sách nơi đăng + nơi đang bật lúc đọc
async function docDich(tr, nt, cks = []) {
  if (nt === 'facebook') {
    const cu =
      cks.find((c) => c.name === 'c_user')?.value ||
      (await tr.cookie(['https://www.facebook.com'])).find((c) => c.name === 'c_user')?.value ||
      '';
    const dang = await iUser(tr);
    await xoaIUser(tr);
    await tr.bao('Mở danh sách Trang (Fanpage) của tài khoản');
    let trang = [];
    for (let lan = 0; lan < 2 && !trang.length; lan++) {
      await tr.den('https://www.facebook.com/pages/?category=your_pages');
      // Chờ khung trang vẽ xong: có thẻ Trang, hoặc đã hết vòng chờ (tài khoản không có Trang)
      for (let i = 0; i < 20; i++) {
        await ngu(1000);
        const co = await tr
          .js(`document.querySelectorAll('[role="main"] a[href*="page_id="]').length`)
          .catch(() => 0);
        if (
          co ||
          (i >= 7 &&
            (await tr
              .js(`!!document.querySelector('[role="main"]') && document.readyState === 'complete'`)
              .catch(() => false)) &&
            i >= 12)
        )
          break;
      }
      let n = -1;
      for (let i = 0; i < 12; i++) {
        const m = await tr
          .js(
            `(window.scrollTo(0, document.body.scrollHeight), document.querySelectorAll('[role="main"] a[href*="page_id="]').length)`,
          )
          .catch(() => 0);
        if (m === n && i > 1) break;
        n = m;
        await ngu(1800);
      }
      trang = (await tr.js(JS_DS_TRANG).catch(() => [])) || [];
      if (!trang.length && lan === 0)
        await tr.bao('Chưa thấy Fanpage, đang tải lại danh sách Trang');
    }
    await tr.bao(`Đọc được ${trang.length} Fanpage, đang đọc tên trang cá nhân`);
    // Tên trang cá nhân: link đầu tiên ở cột trái trang chủ (ngay dưới nút tài khoản) là trang cá nhân của mình
    await tr.den('https://www.facebook.com/');
    await ngu(3000);
    const tenCN = await tr
      .js(
        `(() => { const bo = /^\\/(reel|reels|marketplace|friends|groups|saved|onthisday|gaming|watch|professional_dashboard|events|pages|memories|messages|ads|business|feeds|bookmarks)?\\/?$/;
      for (const a of document.querySelectorAll('[role="navigation"] a[href]')) { let u; try { u = new URL(a.href); } catch { continue; }
        if (u.hostname !== 'www.facebook.com' || bo.test(u.pathname) || /^\\/(groups|gaming|reel|watch)\\//.test(u.pathname)) continue;
        if (u.pathname === '/profile.php' && u.searchParams.get('id') !== ${JSON.stringify(cu)}) continue;
        const t = (a.innerText || '').trim(); if (t) return t.slice(0, 80); }
      return ''; })()`,
      )
      .catch(() => '');
    let tenCN2 = tenCN;
    if ((!tenCN2 || /^facebook$/i.test(tenCN2)) && cu) {
      await tr.den(`https://www.facebook.com/profile.php?id=${cu}`);
      tenCN2 =
        (await tr
          .cho(
            () => `(() => { const h = [...document.querySelectorAll('[role="main"] h1')].map((x) => x.innerText.trim()).find((x) => x && !/^(facebook|thông báo|notifications)$/i.test(x));
        const tt = document.title.replace(/^\\(\\d+\\)\\s*/, '').replace(/\\s*[|·-]\\s*Facebook\\s*$/i, '').trim(); return h || (tt && !/^facebook$/i.test(tt) ? tt : ''); })()`,
            12000,
            '',
          )
          .catch(() => '')) || '';
      tenCN2 = String(tenCN2).slice(0, 80);
    }
    // Trả lại đúng hồ sơ đang bật như trước khi đọc
    if (dang)
      await tr.cdp
        .gui('Network.setCookie', {
          name: 'i_user',
          value: dang,
          domain: '.facebook.com',
          path: '/',
          secure: true,
        })
        .catch(() => {});
    const anhCN = await tr.js(JS_ANH_FB).catch(() => '');
    const ds = [
      {
        id: 'ca-nhan',
        ten: tenCN2 && !/^facebook$/i.test(tenCN2) ? tenCN2 : 'Trang cá nhân',
        loai: 'ca-nhan',
        anh_url: anhCN || '',
      },
      ...trang.map((t) => ({
        ...t,
        anh_url: t.page_id ? `https://graph.facebook.com/${t.page_id}/picture?type=large` : '',
      })),
    ];
    return {
      ds,
      dang: dang ? ds.find((x) => x.id === dang)?.id || '' : 'ca-nhan',
      ten_ca_nhan: tenCN2,
    };
  }
  if (nt === 'youtube') {
    await tr.bao('Mở danh sách kênh YouTube của tài khoản');
    await tr.cdp.gui('Page.bringToFront', {}, 3000).catch(() => {});
    await tr.den('https://www.youtube.com/channel_switcher');
    const doiDN = async () =>
      /accounts\.google\.com|\/signin|ServiceLogin/i.test(await tr.url().catch(() => ''));
    // Chờ trang vẽ xong các thẻ kênh (hoặc bị đưa sang trang đăng nhập Google)
    for (let i = 0; i < 24; i++) {
      await ngu(750);
      if (await doiDN()) break;
      if (
        i >= 3 &&
        (await tr
          .js(`document.querySelectorAll('ytd-account-item-renderer').length`)
          .catch(() => 0))
      )
        break;
    }
    if (await doiDN())
      throw new LoiChuotBay(
        'Google đòi đăng nhập lại / xác minh danh tính cho tài khoản YouTube này: bấm "Đăng nhập lại" ở kênh YouTube, đăng nhập xong rồi chọn kênh',
      );
    // Cuộn hết danh sách
    let n = -1;
    for (let i = 0; i < 10; i++) {
      const m = await tr
        .js(
          `(window.scrollTo(0, document.documentElement.scrollHeight), document.querySelectorAll('ytd-account-item-renderer').length)`,
        )
        .catch(() => 0);
      if (m === n && i > 1) break;
      n = m;
      await ngu(900);
    }
    await tr.bao(`Đang đọc tên các kênh${n > 0 ? ` (thấy ${n} kênh)` : ''}`);
    const trenTrang = (await tr.js(JS_DS_KENH_YT).catch(() => [])) || [];
    const api = await tr
      .js(
        `(async () => { const j = await ${JS_API_KENH_YT}; window.__ldhYT = j; return Boolean(j); })()`,
      )
      .catch(() => false);
    const quaApi = api
      ? (await tr.js(JS_PHAN_TICH_YT('window.__ldhYT')).catch(() => [])) || []
      : [];
    let ds = gopKenhYT(trenTrang, quaApi);
    console.log(
      `[chuot bay] YouTube: ${trenTrang.length} kênh trên trang, ${quaApi.length} kênh qua API, gộp ${ds.length}`,
    );
    if (!ds.length) {
      // Trang chuyển kênh không có danh sách (tài khoản 1 kênh, giao diện đổi...): lấy kênh đang dùng ở YouTube Studio
      await tr.den('https://studio.youtube.com/');
      if (await doiDN())
        throw new LoiChuotBay(
          'Google đòi đăng nhập lại / xác minh danh tính cho tài khoản YouTube này: bấm "Đăng nhập lại" ở kênh YouTube, đăng nhập xong rồi chọn kênh',
        );
      const v = await tr
        .cho(
          () => `(() => { const c = window.ytcfg && ytcfg.get && ytcfg.get('CHANNEL_ID'); const t = document.querySelector('#entity-name, ytcp-entity-name, .entity-name');
        return c ? { ma: c, ten: (t && t.innerText.trim()) || '' } : null; })()`,
          25000,
          '',
        )
        .catch(() => null);
      if (v?.ma)
        ds = [
          {
            id: v.ma,
            ten: v.ten || 'Kênh YouTube',
            the: '',
            page_id: '',
            ucid: v.ma,
            loai: 'kenh',
            chon: true,
          },
        ];
    }
    return { ds, dang: ds.find((x) => x.chon)?.id || '' };
  }
  return { ds: [], dang: '' };
}

// Đọc danh sách rồi lưu vào kênh; nơi đã chọn trước đó vẫn giữ nếu còn trong danh sách
async function luuDich(kid, nt, kq) {
  const bm = biMatKenh(kid) || {};
  // Ảnh đại diện từng trang / kênh: tải về lưu cục bộ; tải không được thì giữ ảnh đã có
  const anhCu = new Map((bm.ds_dich || []).map((x) => [x.id, x.anh || '']));
  const ds = [];
  for (const { chon, anh_url, ...x } of kq.ds) {
    let anh = anhCu.get(x.id) || '';
    if (anh_url) {
      const f = await luuAnhKenh(`${kid}__${x.id}`, anh_url).catch(() => '');
      if (f) anh = f;
    }
    ds.push(anh ? { ...x, anh } : x);
  }
  const giu = ds.some((x) => x.id === bm.dich) ? bm.dich : kq.dang || ds[0]?.id || '';
  const anhChinh = ds.find((x) => x.id === giu)?.anh || '';
  ghiBiMatKenh(kid, {
    ds_dich: ds,
    dich: giu,
    anh_thu: Date.now(),
    ...(anhChinh ? { anh: anhChinh } : {}),
    ...(nt === 'facebook' && kq.ten_ca_nhan ? { ten: kq.ten_ca_nhan } : {}),
  });
  return { ds, dich: giu };
}

// Bấm "Đọc lại danh sách" trên thẻ kênh (kênh đã đăng nhập từ bản cũ chưa có danh sách)
// Lỗi đọc danh sách lưu lại trên thẻ kênh (không chỉ hiện thoáng qua), đọc được thì xóa
export async function docLaiDich(kid) {
  if (dangMoDangNhap(kid))
    throw new LoiChuotBay('Cửa sổ đăng nhập của kênh này đang mở: đăng nhập xong rồi đọc lại');
  try {
    const kq = await docLaiDichThat(kid);
    ghiBiMatKenh(kid, { loi_dich: '' });
    return kq;
  } catch (e) {
    if (laKenhTrinhDuyet(kid) && !/đang mở|đang đăng/i.test(e.message))
      ghiBiMatKenh(kid, { loi_dich: e.message });
    throw e;
  }
}
async function docLaiDichThat(kid) {
  const nt = ntCua(kid);
  if (nt !== 'facebook' && nt !== 'youtube')
    throw new LoiChuotBay('Kênh này không có trang / kênh con để chọn');
  if (!laKenhTrinhDuyet(kid)) throw new LoiChuotBay('Kênh chưa đăng nhập bằng trình duyệt');
  if (DANG_DANG_NHAP.get(kid)?.dang)
    throw new LoiChuotBay('Cửa sổ đăng nhập của kênh này đang mở: đăng nhập xong rồi bấm lại');
  if (
    CHI_HUY.viec.some((v) => v.kid === kid && (v.trang_thai === 'cho' || v.trang_thai === 'dang'))
  )
    throw new LoiChuotBay('Kênh này đang đăng video: đăng xong rồi bấm lại');
  const dauTrang = nt === 'facebook' ? 'https://www.facebook.com/' : 'https://www.youtube.com/';
  // Cửa sổ của kênh còn mở (vừa đăng xong, đang xem link...): đọc trong 1 tab mới của chính cửa sổ đó rồi đóng tab, không bắt chủ shop tắt
  const dm = DANG_MO.get(kid);
  if (dm && dm.tien_trinh.exitCode === null) {
    const t = await fetch(`http://127.0.0.1:${dm.cong}/json/new?${dauTrang}`, {
      method: 'PUT',
    })
      .then((r) => r.json())
      .catch(() => null);
    if (!t?.webSocketDebuggerUrl)
      throw new LoiChuotBay(
        'Cửa sổ của kênh này đang mở mà không mở thêm tab được: tắt cửa sổ đó rồi bấm lại',
      );
    const cdp = await Cdp.mo(t.webSocketDebuggerUrl);
    try {
      const tr = new Trang(cdp, kid, false);
      // Tab nền không được Chrome vẽ (khung xem trực tiếp trắng, YouTube không hiện danh sách kênh): đưa tab lên trước
      await cdp.gui('Page.bringToFront', {}, 5000).catch(() => {});
      await cdp.gui('Emulation.setFocusEmulationEnabled', { enabled: true }, 5000).catch(() => {});
      await ngu(2500);
      return await docVaLuuDich(kid, nt, tr);
    } finally {
      cdp.dong();
      await fetch(`http://127.0.0.1:${dm.cong}/json/close/${t.id}`).catch(() => {});
    }
  }
  const tr = await moTrinhDuyet(kid, dauTrang, { hien: false });
  try {
    await ngu(2500);
    return await docVaLuuDich(kid, nt, tr);
  } finally {
    tr.cdp.dong();
    await dongNen(kid);
  }
}

async function docVaLuuDich(kid, nt, tr) {
  {
    const u = await tr.url().catch(() => '');
    if (/\/login|accounts\.google\.com|checkpoint/i.test(u))
      throw new LoiChuotBay(`${TEN_NT[nt]} đòi đăng nhập lại: bấm "Đăng nhập lại" ở kênh này`);
    const kq = await docDich(tr, nt, await tr.cookie(DANG_NHAP[nt].cookie));
    if (!kq.ds.length)
      throw new LoiChuotBay(
        nt === 'youtube'
          ? 'Không đọc được danh sách kênh YouTube của tài khoản này'
          : 'Không đọc được danh sách Trang',
      );
    return luuDich(kid, nt, kq);
  }
}

// Kênh đã có phiên đăng nhập sẵn mà thiếu ảnh đại diện (bản cũ chưa lưu): lặng lẽ bổ sung, từng kênh một, mỗi kênh thử 1 lần / 7 ngày
// (gọi lúc mở app, chỉ khi kênh đang rảnh; chạy ngầm, không hiện cửa sổ)
export async function boSungAnhKenh(kids, { ep = false } = {}) {
  for (const kid of kids) {
    const bm = biMatKenh(kid) || {};
    if (bm.cach !== 'trinh-duyet' || !bm.ten) continue;
    const nt = ntCua(kid);
    const thieu =
      !bm.anh ||
      ((nt === 'facebook' || nt === 'youtube') && (bm.ds_dich || []).some((x) => !x.anh));
    if (!thieu || (!ep && Date.now() - (bm.anh_thu || 0) < 7 * 86400000)) continue;
    if (!kenhRanh(kid)) continue;
    ghiBiMatKenh(kid, { anh_thu: Date.now() });
    NEN.add(kid);
    try {
      if (nt === 'facebook' || nt === 'youtube') await docLaiDichThat(kid);
      else {
        const tr = await moTrinhDuyet(
          kid,
          nt === 'tiktok' ? 'https://www.tiktok.com/' : 'https://banhang.shopee.vn/',
          { hien: false },
        );
        try {
          await ngu(2500);
          const tk = await docTaiKhoan(tr, nt, await tr.cookie(DANG_NHAP[nt].cookie));
          const f = await luuAnhKenh(kid, tk.anh);
          if (f) ghiBiMatKenh(kid, { anh: f });
        } finally {
          tr.cdp.dong();
          await dongNen(kid);
        }
      }
      console.log(`[chuot bay] ${kid}: đã bổ sung ảnh đại diện`);
    } catch (e) {
      console.log(
        `[chuot bay] ${kid}: chưa lấy được ảnh đại diện (${String(e.message).slice(0, 120)})`,
      );
    } finally {
      NEN.delete(kid);
    }
    await ngu(4000);
  }
}

// Chọn nơi đăng (lưu theo kênh)
export function chonDich(kid, id, { trung = () => null } = {}) {
  const bm = biMatKenh(kid);
  const d = (bm?.ds_dich || []).find((x) => x.id === id);
  if (!d) throw new LoiChuotBay('Không thấy trang / kênh này: bấm ↻ đọc lại danh sách');
  const giu = trung(kid, `web:${bm.ma_tk}:${d.id}`);
  if (giu)
    throw new LoiChuotBay(
      `"${d.ten}" đang là nơi đăng của kênh ở ${giu}: mỗi trang / kênh chỉ chọn ở 1 ô để không đăng trùng`,
    );
  ghiBiMatKenh(kid, { dich: d.id });
  return d;
}

// Lúc đăng: chuyển sang đúng trang / kênh đã chọn, không chuyển được thì DỪNG (không đăng nhầm chỗ)
async function chuyenDich(tr, nt, d) {
  if (nt === 'facebook') {
    if (d.loai === 'ca-nhan') {
      await xoaIUser(tr);
      if (await iUser(tr)) throw new LoiChuotBay('Không chuyển về được trang cá nhân');
      return;
    }
    const so = /^\d+$/.test(d.id) ? d.id : '';
    if (so && (await iUser(tr)) === so) return;
    await xoaIUser(tr);
    await tr.den(d.url);
    await ngu(2500);
    const nut = theoChu('[role="button"], button', [
      'Chuyển ngay',
      'Switch now',
      'Chuyển',
      'Switch',
    ]);
    await tr.viTri(
      nut,
      25000,
      `nút "Chuyển ngay" trên Trang ${d.ten} (tài khoản còn quyền quản lý Trang này không?)`,
    );
    await tr.bam(nut, 'nút Chuyển ngay');
    await ngu(2000);
    await tr.bamNeuCo(nutTrongHop('/^(chuyển|chuyển ngay|switch|switch now)$/i'), 3000);
    for (let i = 0; i < 40; i++) {
      const v = await iUser(tr);
      if (v && (!so || v === so)) {
        // Facebook tự tải lại trang ngay sau khi chuyển: chờ tải lại xong rồi mới mở trang tạo thước phim (không thì mất bước chọn video)
        await ngu(2500);
        for (
          let k = 0;
          k < 30 && (await tr.js(`document.readyState`).catch(() => '')) !== 'complete';
          k++
        )
          await ngu(500);
        return;
      }
      await ngu(500);
    }
    throw new LoiChuotBay(
      `Không chuyển được sang Trang ${d.ten}: vào Facebook bấm Chuyển sang Trang thử, rồi đăng lại`,
    );
  }
  if (nt === 'youtube') {
    // 1 tài khoản Google nhiều kênh (tài khoản thương hiệu): Studio nhớ kênh dùng gần nhất và hay tự quay về kênh đó.
    // Luôn mở thẳng Studio của ĐÚNG ID kênh đã chọn, đọc ID kênh đang bật (URL + ytcfg), lệch thì chuyển kênh, thử tối đa 2 lần,
    // vẫn lệch thì DỪNG, không đăng (lech_kenh: video về thẻ vàng "Chọn lại kênh").
    // Không có ID (kênh lưu từ bản cũ): so tên ĐÚNG Y HỆT (phân biệt hoa thường, Đó / Đụng)
    const chuan = (s) =>
      String(s || '')
        .normalize('NFC')
        .replace(/\s+/g, ' ')
        .trim();
    const dung = (v) =>
      v &&
      (d.ucid
        ? v.ma === d.ucid && (!v.url_ma || v.url_ma === d.ucid)
        : chuan(v.ten) === chuan(d.ten));
    // Kênh lưu từ bản cũ chưa có ID: khớp tên lần đầu thì ghi luôn ID kênh (UC…) để các lần sau kiểm theo ID
    const hocId = (v) => {
      if (d.ucid || !v?.ma || !tr.kid) return;
      const bm = biMatKenh(tr.kid) || {};
      const ds = (bm.ds_dich || []).map((x) => (x.id === d.id ? { ...x, ucid: v.ma } : x));
      ghiBiMatKenh(tr.kid, { ds_dich: ds });
      d.ucid = v.ma;
      nkDN(tr.kid, `ghi ID kênh ${v.ma} cho ${d.ten}`);
    };
    let v = await docStudioYT(tr, d.ucid, 15);
    if (dung(v)) {
      hocId(v);
      await tr.bao(`✓ Đang ở đúng kênh ${d.ten}`);
      return;
    }
    for (let lan = 1; lan <= 2; lan++) {
      nkDN(
        tr.kid || '',
        `YouTube đang ở kênh "${v?.ten || '?'}" (${v?.ma || '?'}), cần "${d.ten}" (${d.ucid || 'chưa có ID'}): chuyển kênh lần ${lan}`,
      );
      await chuyenKenhYT(tr, d);
      v = await docStudioYT(tr, d.ucid, 30);
      if (dung(v)) {
        hocId(v);
        await tr.bao(`✓ Đã chuyển sang kênh ${d.ten}`);
        return;
      }
    }
    throw new LoiChuotBay(
      `YouTube đang ở kênh ${v?.ten || 'khác'}, không phải ${d.ten}: phần mềm KHÔNG đăng để tránh đăng nhầm kênh. Bấm Chọn lại kênh`,
      { lech_kenh: true, kenh_dang: v?.ten || '', kenh_chon: d.ten },
    );
  }
}
// Đọc kênh đang bật trên YouTube Studio: mở thẳng studio.youtube.com/channel/<ID> (có ID), chờ trang nạp xong tên kênh.
// Trả { ma: ID theo ytcfg, url_ma: ID trên đường dẫn, ten }
async function docStudioYT(tr, ucid, lau = 15) {
  await tr.den(ucid ? `https://studio.youtube.com/channel/${ucid}` : 'https://studio.youtube.com/');
  let v = null;
  for (let i = 0; i < lau; i++) {
    await ngu(1000);
    v = await tr
      .js(
        `(() => { const c = window.ytcfg && ytcfg.get && ytcfg.get('CHANNEL_ID'); const m = location.pathname.match(/\\/channel\\/(UC[\\w-]{22})/);
      const t = document.querySelector('#entity-name, ytcp-entity-name, .entity-name'); return c ? { ma: c, url_ma: m ? m[1] : '', ten: (t && t.innerText.trim()) || '' } : null; })()`,
      )
      .catch(() => null);
    if (v?.ten) break;
  }
  if (/accounts\.google\.com|\/signin|ServiceLogin/i.test(await tr.url().catch(() => '')))
    throw new LoiChuotBay(
      'Google đòi đăng nhập lại / xác minh danh tính cho tài khoản YouTube này: bấm "Đăng nhập lại" ở kênh YouTube rồi đăng lại',
      { can_dang_nhap: true },
    );
  return v;
}
export const _thuKenhYT = {
  docStudioYT: (...a) => docStudioYT(...a),
  kiemKenhTruocTaiLen: (...a) => kiemKenhTruocTaiLen(...a),
  chuyenDich: (...a) => chuyenDich(...a),
  JS_THE_KENH_YT,
}; // chỉ để chạy thử
// Kiểm lại kênh NGAY TRƯỚC khi chọn video tải lên (trang tải lên có thể đã tự nhảy kênh): lệch thì dừng, không đăng
async function kiemKenhTruocTaiLen(tr) {
  const d = tr.kenhYT;
  if (!d?.ucid) return;
  const v = await tr
    .js(
      `(() => { const c = window.ytcfg && ytcfg.get && ytcfg.get('CHANNEL_ID'); const m = location.pathname.match(/\\/channel\\/(UC[\\w-]{22})/); return { ma: c || '', url_ma: m ? m[1] : '' }; })()`,
    )
    .catch(() => null);
  const ma = v?.url_ma || v?.ma || '';
  if (ma && ma !== d.ucid) {
    nkDN(
      tr.kid || '',
      `trước khi tải lên: Studio ở kênh ${ma}, không phải ${d.ucid} (${d.ten}): DỪNG`,
    );
    throw new LoiChuotBay(
      `YouTube tự nhảy sang kênh khác ngay trước khi tải lên, không phải ${d.ten}: phần mềm KHÔNG đăng. Bấm Chọn lại kênh rồi đăng lại`,
      { lech_kenh: true, kenh_chon: d.ten },
    );
  }
  if (!ma) nkDN(tr.kid || '', 'trước khi tải lên: chưa đọc được ID kênh trên trang tải lên');
}
// Cách 2: menu ảnh đại diện trong YouTube Studio (góc phải) → Chuyển đổi tài khoản → dòng đúng ID / @handle. Không thấy thì trả false
async function chuyenQuaMenuStudio(tr, d) {
  try {
    await tr.bao(`Thử chuyển kênh qua menu ảnh đại diện của YouTube Studio`);
    await tr.den('https://studio.youtube.com/');
    await ngu(3000);
    const anh = `return document.querySelector('#avatar-btn, ytcp-topbar-menu-button-renderer button, button[aria-label*="tài khoản" i], button[aria-label*="account" i]');`;
    if (
      !(await tr
        .viTri(anh, 15000, 'ảnh đại diện')
        .then(() => true)
        .catch(() => false))
    )
      return false;
    await tr.bam(anh, 'ảnh đại diện');
    await ngu(1500);
    const muc = `const ds = [...document.querySelectorAll('tp-yt-paper-item, ytd-compact-link-renderer, [role="menuitem"], ytcp-text-menu-item, yt-multi-page-menu-section-renderer a')];
      return ds.find((e) => /chuyển đổi tài khoản|chuyển tài khoản|switch account/i.test(e.innerText || '')) || null;`;
    if (
      await tr
        .viTri(muc, 6000, 'mục Chuyển đổi tài khoản')
        .then(() => true)
        .catch(() => false)
    ) {
      await tr.bam(muc, 'Chuyển đổi tài khoản');
      await ngu(2000);
    }
    const the = JS_THE_KENH_YT(d);
    if (
      !(await tr
        .viTri(the, 8000, `kênh ${d.ten}`)
        .then(() => true)
        .catch(() => false))
    )
      return false;
    await tr.bam(the, `kênh ${d.ten}`);
    return true;
  } catch (e) {
    console.log('[chuot bay] YouTube: chuyển qua menu Studio không được:', e.message);
    return false;
  }
}
// Chuyển kênh bằng trình chuyển kênh của YouTube (thẻ kênh đúng tên / @handle), không thấy thì dùng link chuyển kênh theo mã trang
async function chuyenKenhYT(tr, d) {
  {
    await tr.bao(`Mở danh sách kênh để chuyển sang ${d.ten}`);
    await tr.cdp.gui('Page.bringToFront', {}, 3000).catch(() => {});
    await tr.den('https://www.youtube.com/channel_switcher');
    if (/accounts\.google\.com|\/signin|ServiceLogin/i.test(await tr.url().catch(() => '')))
      throw new LoiChuotBay(
        'Google đòi đăng nhập lại / xác minh danh tính cho tài khoản YouTube này: bấm "Đăng nhập lại" ở kênh YouTube rồi đăng lại',
        { can_dang_nhap: true },
      );
    // Đúng thẻ kênh: trùng tên, có @handle thì trùng cả @handle (2 kênh cùng tên vẫn chọn đúng)
    const muc = JS_THE_KENH_YT(d);
    for (let i = 0; i < 20; i++) {
      await ngu(750);
      if (
        await tr.js(`document.querySelectorAll('ytd-account-item-renderer').length`).catch(() => 0)
      )
        break;
    }
    const thay = await tr
      .viTri(muc, 8000, `kênh "${d.ten}" trong danh sách kênh YouTube`)
      .then(() => true)
      .catch(() => false);
    if (thay) {
      await tr.bam(muc, `kênh ${d.ten}`);
      await ngu(4000);
    } else if (await chuyenQuaMenuStudio(tr, d)) {
      await ngu(4000);
    } else if (d.page_id) {
      // Không thấy thẻ kênh trên trang: chuyển bằng link chuyển kênh của YouTube
      await tr.den(
        `https://www.youtube.com/signin?action_handle_signin=true&pageid=${encodeURIComponent(d.page_id)}&next=${encodeURIComponent('https://studio.youtube.com/')}`,
      );
      await ngu(4000);
    } else
      throw new LoiChuotBay(
        `Không thấy kênh "${d.ten}" trong danh sách kênh YouTube: bấm Chọn lại kênh (↻ Tải lại danh sách kênh)`,
        { lech_kenh: true, kenh_chon: d.ten },
      );
    await tr.bao(`Kiểm tra trên YouTube Studio đã sang kênh ${d.ten}`);
  }
}

const DANG_DANG_NHAP = new Map();
// Cửa sổ Chrome thường (không cổng điều khiển) đang mở để đăng nhập Google, theo kênh
const DN_THUONG = new Map();
// xong: tiêu đề cửa sổ lúc đã đăng nhập xong (YouTube Studio / TikTok Studio); ten: tên nền tảng hiện cho khách
async function moTrinhDuyetThuong(
  kid,
  url,
  tt,
  { xong = /YouTube Studio/i, ten = 'Google', trangXong = 'YouTube Studio' } = {},
) {
  const exe = timTrinhDuyet();
  if (!exe) throw new LoiChuotBay('Máy chưa có Chrome hoặc Edge để đăng nhập');
  const dir = thuMucKenh(kid);
  fs.mkdirSync(dir, { recursive: true });
  const coi = await dietMoCoi(dir);
  if (coi) {
    nkDN(kid, `đã tắt ${coi} trình duyệt cũ còn giữ hồ sơ kênh`);
    await ngu(1500);
  }
  chuanBiHoSo(dir, { hien: true });
  const bd = Date.now();
  const p = spawn(
    exe,
    [
      `--user-data-dir=${dir}`,
      ...CO_KHONG_MOI,
      '--hide-crash-restore-bubble',
      `--disable-features=${TAT_TINH_NANG}`,
      '--lang=vi-VN',
      '--window-position=60,40',
      '--window-size=1280,860',
      '--start-maximized',
      url,
    ],
    { stdio: 'ignore', windowsHide: false },
  );
  let loiMo = '';
  p.on('error', (e) => {
    loiMo = e.message;
  });
  nkDN(kid, `mở Chrome thường: ${exe} pid=${p.pid || '?'} hồ sơ=${dir}`);
  DN_THUONG.set(kid, p);
  nhayLenTruoc(p.pid, { giua: true, lau: 60 });
  tt.buoc = 0;
  const hsDn = nhanHoSoKenh(kid).ten;
  tt.thong_bao = `Đang mở cửa sổ đăng nhập ${ten}${hsDn ? ' cho hồ sơ ' + hsDn : ''}`;
  // 20 giây sau: cửa sổ có thật trên màn hình không. Không thấy thì báo rõ + bấm "Mở lại" sẽ mở lại từ đầu
  const soat = setTimeout(async () => {
    if (p.exitCode !== null || tt.bo) return;
    const cs = await xemCuaSo(p.pid);
    nkDN(kid, 'soát cửa sổ sau 20 giây: ' + (cs || 'không đọc được'));
    if ((!cs || cs.startsWith('KHONG')) && tt.buoc < 1) {
      tt.khong_cua_so = true;
      tt.thong_bao =
        `⚠ Không mở được cửa sổ đăng nhập ${ten} (20 giây chưa thấy cửa sổ). ` +
        'Bấm Thử lại. Vẫn bị thì bấm Báo lỗi, phần mềm tự gửi nhật ký cho LDH';
    } else nhayLenTruoc(pidDN(kid) || p.pid, { giua: true });
  }, 20000);
  // Không bắt khách TẮT cửa sổ: đọc tiêu đề cửa sổ mỗi 2,5 giây, thấy "YouTube Studio" (vừa đăng nhập xong, hoặc đã đăng nhập sẵn)
  // thì chờ 3 giây cho Chrome ghi cookie rồi tự đóng ĐÚNG CÁCH (như bấm X), sang bước Kiểm tra. Khách tự tắt cửa sổ vẫn được như cũ.
  const hetGio = bd + 15 * 60e3;
  let pid = p.pid;
  let thayStudio = 0;
  let tuDong = false;
  while (Date.now() < hetGio && !tt.bo) {
    await ngu(2500);
    if (tt.bo || loiMo) break;
    if (!conSong(pid)) {
      // Chrome tự khởi động lại (lần đầu mở hồ sơ, đổi cài đặt): tiến trình đầu thoát nhưng cửa sổ mở ở tiến trình mới
      const pid2 = await timPidHoSo(dir);
      if (pid2 && pid2 !== pid) {
        nkDN(kid, `Chrome tự khởi động lại (pid mới ${pid2}): chờ tiếp cửa sổ đó`);
        pid = pid2;
        DN_THUONG.set(kid, {
          pid: pid2,
          kill: () => {
            try {
              process.kill(pid2);
            } catch {}
          },
        });
        nhayLenTruoc(pid2, { giua: true, lau: 30 });
        continue;
      }
      break; // khách tự tắt cửa sổ
    }
    const td = await tieuDeCuaSo(pid);
    if (td && tt.buoc < 1) {
      tt.buoc = 1;
      tt.khong_cua_so = false;
      tt.thong_bao =
        ten === 'TikTok'
          ? 'Chờ anh/chị quét mã QR bằng app TikTok trên điện thoại (Hồ sơ › biểu tượng quét). Không cần mã xác minh. Quét xong phần mềm tự nhận'
          : `Chờ anh/chị đăng nhập ${ten} trong cửa sổ vừa mở. Đăng nhập xong phần mềm tự nhận`;
    }
    if (xong.test(td)) {
      if (!thayStudio) {
        thayStudio = Date.now();
        tt.buoc = 2;
        tt.thong_bao = `Đã thấy ${trangXong}: đang kiểm tra, lưu đăng nhập`;
        nkDN(kid, `thấy ${trangXong} trên cửa sổ đăng nhập: tự lưu và đóng`);
      } else if (Date.now() - thayStudio >= 3000) {
        tuDong = true;
        await dongEmChrome(pid);
        for (let i = 0; i < 12 && conSong(pid); i++) await ngu(800);
        if (conSong(pid)) {
          nkDN(kid, 'Chrome không tự đóng sau 10 giây: buộc tắt');
          try {
            process.kill(pid);
          } catch {}
          await ngu(1500);
        }
        break;
      }
    } else if (thayStudio) {
      thayStudio = 0;
      tt.buoc = 1;
    } // lại sang trang xác minh / đăng nhập: chờ tiếp
    if (!tt.goi_y_lau && Date.now() - bd > 180000) {
      tt.goi_y_lau = true;
      nkDN(kid, 'quá 3 phút chưa đăng nhập xong: hiện gợi ý xác minh');
    }
  }
  clearTimeout(soat);
  DN_THUONG.delete(kid);
  const conMo = conSong(pid);
  nkDN(
    kid,
    `Chrome đăng nhập ${conMo ? 'còn mở' : 'đóng'} sau ${Math.round((Date.now() - bd) / 1000)} giây${tuDong ? ' (phần mềm tự đóng)' : ''}${loiMo ? ', lỗi ' + loiMo : ''}`,
  );
  if (tt.bo) return;
  if (conMo) {
    try {
      process.kill(pid);
    } catch {}
    try {
      p.kill();
    } catch {}
    throw new LoiChuotBay('Quá 15 phút chưa đăng nhập xong: bấm Thử lại để mở lại');
  }
  if (!tuDong && (loiMo || Date.now() - bd < 4000))
    throw new LoiChuotBay(
      `Cửa sổ Chrome tắt ngay khi vừa mở${loiMo ? ' (' + loiMo + ')' : ''}: bấm Thử lại. Vẫn bị thì bấm Báo lỗi, phần mềm tự gửi nhật ký cho LDH`,
    );
  tt.buoc = 2;
  await ngu(1500); // Chrome ghi xong cookie ra đĩa
}
const pidDN = (kid) => DN_THUONG.get(kid)?.pid || 0;
// Tiêu đề cửa sổ chính của tiến trình trình duyệt ('' = chưa có cửa sổ). Dùng tasklist (nhanh hơn mở PowerShell mỗi nhịp)
function tieuDeCuaSo(pid) {
  if (process.platform !== 'win32' || !pid) return Promise.resolve('');
  return new Promise((res) => {
    execFile(
      'tasklist',
      ['/FI', `PID eq ${pid}`, '/V', '/FO', 'CSV', '/NH'],
      { windowsHide: true, timeout: 10000 },
      (e, out) => {
        const cot =
          (
            String(out || '')
              .trim()
              .split(/\r?\n/)[0] || ''
          ).match(/"([^"]*)"/g) || [];
        const td = (cot[cot.length - 1] || '').replace(/"/g, '');
        res(cot.length >= 9 && td && td !== 'N/A' ? td : '');
      },
    );
  });
}
// Đóng trình duyệt ĐÚNG CÁCH như bấm X (gửi lệnh đóng cửa sổ, không buộc tắt) để Chrome kịp ghi cookie đăng nhập
function dongEmChrome(pid) {
  if (process.platform !== 'win32') {
    try {
      process.kill(pid, 'SIGTERM');
    } catch {}
    return Promise.resolve();
  }
  return new Promise((res) =>
    execFile('taskkill', ['/PID', String(pid)], { windowsHide: true, timeout: 10000 }, () => res()),
  );
}
// 📍 Đưa cửa sổ đăng nhập đang mở của kênh lên trước mặt (bị che / thu nhỏ)
export function hienCuaSoDangNhap(kid) {
  if (NATIVE.enabled()) {
    NATIVE.showChannel(kid).catch(() => {});
    return true;
  }
  const pid = pidDN(kid) || DANG_MO.get(kid)?.tien_trinh.pid;
  if (!pid) return false;
  nhayLenTruoc(pid, { giua: true });
  return true;
}
// Hủy đăng nhập đang chờ: đóng cửa sổ, thôi chờ
export async function huyDangNhap(kid, { ghi = true } = {}) {
  const tt = DANG_DANG_NHAP.get(kid);
  if (tt) {
    tt.bo = true;
    tt.dang = false;
  }
  try {
    DN_THUONG.get(kid)?.kill();
  } catch {}
  DN_THUONG.delete(kid);
  await dongTrinhDuyet(kid);
  if (NATIVE.enabled()) {
    await NATIVE.closeTarget(`${kid}:login`);
    DANG_DANG_NHAP.delete(kid);
    return;
  }
  await dietMoCoi(thuMucKenh(kid));
  DANG_DANG_NHAP.delete(kid);
  if (ghi) nkDN(kid, 'khách bấm Hủy đăng nhập');
}
// 🔄 Đổi tài khoản / Gỡ: xóa phiên đăng nhập (cookie, bộ nhớ) của RIÊNG kênh này trên máy này: đóng cửa sổ của kênh rồi xóa hồ sơ
// trình duyệt của kênh (thư mục trinh-duyet\<mã kênh>). Không đụng kênh / shop khác. Lần đăng nhập sau mở form TRỐNG.
export async function xoaPhienKenh(kid) {
  await huyDangNhap(kid, { ghi: false }).catch(() => {});
  if (NATIVE.enabled()) {
    await NATIVE.clearChannel(kid);
    return true;
  }
  const dir = thuMucKenh(kid);
  if (!fs.existsSync(dir)) return false;
  const coi = await dietMoCoi(dir);
  if (coi) await ngu(1500);
  try {
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 6,
      retryDelay: 500,
    });
  } catch (e) {
    // Còn tệp bị giữ: đổi tên để lần sau mở hồ sơ mới trống
    try {
      fs.renameSync(dir, dir + '.xoa-' + Date.now());
    } catch {
      throw new LoiChuotBay(
        'Chưa xóa được đăng nhập cũ của kênh (trình duyệt còn giữ): tắt cửa sổ kênh rồi bấm lại. ' +
          e.message,
      );
    }
  }
  nkDN(kid, 'đã xóa phiên đăng nhập của kênh trên máy này (Đổi tài khoản / Gỡ)');
  return true;
}
export function dangDangNhap(kid) {
  return DANG_DANG_NHAP.get(kid) || null;
}
// Cửa sổ đăng nhập của kênh đang mở: mọi việc ngầm (đọc view, tìm link, đọc danh sách) KHÔNG được đụng trình duyệt của kênh.
// (Dùng chung 1 tab: việc ngầm chuyển trang / đóng trình duyệt làm mất trang đăng nhập, khách phải xin mã lại, TikTok chặn "Đã đạt số lần thử tối đa")
const dangMoDangNhap = (kid) => Boolean(DANG_DANG_NHAP.get(kid)?.dang);

// Native chat and publishing controls use the same WebView2 profile for this kid.
// Only watch for a session created by the user; never submit credentials or verification.
async function moDangNhapTichHop(kid, { trung, doiTk, quiet }) {
  if (ntCua(kid) === 'youtube')
    throw new LoiChuotBay(
      'Google không hỗ trợ đăng nhập trong cửa sổ nhúng. Kết nối YouTube bằng API ở Cài đặt.',
    );
  const nt = ntCua(kid),
    dn = DANG_NHAP[nt];
  if (!dn) throw new LoiChuotBay('Nền tảng chưa hỗ trợ đăng video.');
  if (CHI_HUY.viec.some((v) => v.kid === kid && ['dang', 'cho'].includes(v.trang_thai))) {
    if (quiet) return null;
    throw new LoiChuotBay('Chờ kênh đăng xong video trước khi đổi đăng nhập.');
  }
  if (doiTk) {
    await xoaPhienKenh(kid);
    ghiBiMatKenh(kid, null);
  }
  const old = DANG_DANG_NHAP.get(kid);
  if (old?.dang) {
    if (!quiet) await NATIVE.showChannel(kid);
    return old;
  }
  if (quiet && biMatKenh(kid)?.engine === 'webview2') return null;
  const tt = {
    dang: true,
    buoc: 1,
    bat_dau: Date.now(),
    doi_tk: doiTk,
    thong_bao: 'Đăng nhập ngay trong tab của ứng dụng. Phiên này dùng chung với đăng video.',
  };
  DANG_DANG_NHAP.set(kid, tt);
  (async () => {
    let tr;
    try {
      const c = await NATIVE.open(kid, quiet ? inboxUrl(kid) : dn.url, {
        purpose: quiet ? 'chat' : 'login',
        show: !quiet,
        title: `${tenHoSoKenh(kid)} · ${TEN_NT[nt]}`,
      });
      tr = new Trang(c, kid, false);
      let cookies = [],
        found = false;
      const until = Date.now() + 15 * 60e3;
      while (!tt.bo && Date.now() < until) {
        cookies = await tr.cookie(dn.cookie);
        const url = await tr.url().catch(() => '');
        if (coPhien(dn, cookies) && (!dn.trang || dn.trang.test(url))) {
          found = true;
          break;
        }
        await ngu(2500);
      }
      if (tt.bo) return;
      if (!found)
        throw new LoiChuotBay('Chưa hoàn tất đăng nhập. Bạn có thể mở lại kênh để tiếp tục.');
      tt.buoc = 2;
      tt.thong_bao = 'Đang nhận tài khoản dùng chung cho chat và video';
      if (quiet) {
        tr.cdp.dong();
        tr = new Trang(
          await NATIVE.open(kid, trangChuKenh(kid), {
            purpose: 'login',
            show: false,
            title: TEN_NT[nt],
          }),
          kid,
          false,
        );
      }
      await ngu(2000);
      const tk = await docTaiKhoan(tr, nt, cookies);
      const duplicate = tk.ma ? trung(kid, tk.ma) : null;
      if (duplicate)
        throw new LoiChuotBay(
          `Tài khoản này đã ở kênh ${duplicate}. Kiểm tra đúng shop trước khi đăng video.`,
        );
      const previous = biMatKenh(kid) || {};
      if (previous.ma_tk && tk.ma && previous.ma_tk !== tk.ma) ghiBiMatKenh(kid, null);
      ghiBiMatKenh(kid, {
        cach: 'trinh-duyet',
        engine: 'webview2',
        ten: tk.ten,
        ma_tk: tk.ma,
        luc: Date.now(),
      });
      const image = await luuAnhKenh(kid, tk.anh).catch(() => '');
      if (image) ghiBiMatKenh(kid, { anh: image });
      if (['facebook', 'youtube'].includes(nt)) {
        tt.buoc = 3;
        tt.thong_bao = 'Đang đọc danh sách kênh đăng video';
        try {
          const destinations = await docDich(tr, nt, cookies);
          if (destinations.ds.length) await luuDich(kid, nt, destinations);
          ghiBiMatKenh(kid, {
            loi_dich: destinations.ds.length ? '' : 'Bấm Tải lại danh sách để đọc các kênh.',
          });
        } catch (e) {
          ghiBiMatKenh(kid, { loi_dich: e.message });
        }
      }
      tt.xong = true;
      tt.buoc = 4;
      tt.ten_tk = tk.ten;
      tt.thong_bao = `Đã kết nối ${tk.ten}. Chat và đăng video dùng chung phiên.`;
    } catch (e) {
      if (!tt.bo) {
        tt.loi = e.message;
        tt.thong_bao = e.message;
      }
    } finally {
      tt.dang = false;
      tr?.cdp.dong();
      if (!tt.bo) await NATIVE.closeTarget(`${kid}:login`).catch(() => {});
      setTimeout(() => {
        if (DANG_DANG_NHAP.get(kid) === tt) DANG_DANG_NHAP.delete(kid);
      }, 120000).unref();
    }
  })();
  return tt;
}

// Mở cửa sổ đăng nhập, chờ tối đa 15 phút, thấy đăng nhập xong thì lưu tên tài khoản rồi tự đóng
export async function moDangNhap(kid, { trung = () => null, doiTk = false, quiet = false } = {}) {
  if (NATIVE.enabled()) return moDangNhapTichHop(kid, { trung, doiTk, quiet });
  const nt = ntCua(kid);
  const dn = DANG_NHAP[nt];
  if (!dn) throw new LoiChuotBay('Nền tảng lạ');
  const tenHsDn = nhanHoSoKenh(kid).ten;
  // 🔄 Đổi tài khoản: xóa phiên cũ của riêng kênh này trước, cửa sổ mở ra là form đăng nhập TRỐNG
  if (doiTk) {
    if (CHI_HUY.viec.some((v) => v.kid === kid && v.trang_thai === 'dang'))
      throw new LoiChuotBay('Kênh này đang đăng video: chờ đăng xong rồi bấm Đổi tài khoản');
    await xoaPhienKenh(kid);
    ghiBiMatKenh(kid, null); // tài khoản cũ đã đăng xuất trên máy này: app thôi hiện tên cũ, chờ đăng nhập tài khoản mới
  }
  // Đang chờ mà cửa sổ đã bị tắt (bấm lại nút) thì mở lại cửa sổ mới, không bắt chờ
  const cu = DANG_DANG_NHAP.get(kid);
  if (cu?.dang && (DANG_MO.has(kid) || DN_THUONG.has(kid)) && !cu.khong_cua_so) {
    if (DN_THUONG.has(kid)) nhayLenTruoc(DN_THUONG.get(kid).pid, { giua: true });
    else nhayLenTruoc(DANG_MO.get(kid)?.tien_trinh.pid, { giua: true });
    return cu;
  }
  if (cu?.dang && cu.khong_cua_so) {
    nkDN(kid, 'khách bấm Mở lại khi chưa thấy cửa sổ: tắt trình duyệt cũ, mở lại từ đầu');
    try {
      DN_THUONG.get(kid)?.kill();
    } catch {}
    DN_THUONG.delete(kid);
  }
  if (cu?.dang) cu.bo = true;
  const tt = {
    dang: true,
    buoc: 0,
    bat_dau: Date.now(),
    doi_tk: doiTk,
    thong_bao: 'Đang mở cửa sổ đăng nhập',
  };
  nkDN(kid, `bấm ${doiTk ? 'Đổi tài khoản' : 'Đăng nhập'} ${nt}`);
  DANG_DANG_NHAP.set(kid, tt);
  (async () => {
    let tr;
    try {
      let cks = [];
      if (nt === 'youtube') {
        // Google chặn đăng nhập ("Không thể đăng nhập cho bạn") khi trình duyệt đang bật cổng điều khiển:
        // mở Chrome THƯỜNG (không cổng điều khiển) cho chủ kênh đăng nhập, tắt cửa sổ xong mới mở lại ngầm để đọc tài khoản
        await dongTrinhDuyet(kid);
        await moTrinhDuyetThuong(kid, dn.url, tt);
        if (tt.bo) return;
        tt.thong_bao = 'Đang kiểm tra đăng nhập Google';
        tt.buoc = 2;
        tr = await moTrinhDuyet(kid, 'https://studio.youtube.com/', {
          hien: false,
        });
        await ngu(3000);
        cks = await tr.cookie(dn.cookie);
        if (!cks.some((c) => c.name === dn.ten_cookie && c.value))
          throw new LoiChuotBay(
            'Chưa thấy đăng nhập Google: bấm Đăng nhập, đăng nhập xong rồi mới tắt cửa sổ',
          );
      } else if (nt === 'tiktok') {
        // TikTok: Chrome THƯỜNG (không cổng điều khiển) mở trang quét QR, đăng nhập xong TikTok chuyển sang TikTok Studio thì tự nhận.
        // Trình duyệt có cổng điều khiển hay bị TikTok coi là máy lạ, bắt mã xác minh rồi chặn "Đã đạt số lần thử tối đa"
        if (CHI_HUY.viec.some((v) => v.kid === kid && v.trang_thai === 'dang'))
          throw new LoiChuotBay('Kênh này đang đăng video: chờ đăng xong rồi bấm Đăng nhập');
        await dongTrinhDuyet(kid);
        await moTrinhDuyetThuong(
          kid,
          'https://www.tiktok.com/login/qrcode?redirect_url=' +
            encodeURIComponent('https://www.tiktok.com/tiktokstudio'),
          tt,
          { xong: /TikTok Studio/i, ten: 'TikTok', trangXong: 'TikTok Studio' },
        );
        if (tt.bo) return;
        tt.thong_bao = 'Đang kiểm tra đăng nhập TikTok';
        tt.buoc = 2;
        tr = await moTrinhDuyet(kid, 'https://www.tiktok.com/tiktokstudio', {
          hien: false,
        });
        await ngu(3000);
        cks = await tr.cookie(dn.cookie);
        if (!coPhien(dn, cks))
          throw new LoiChuotBay(
            'Chưa thấy đăng nhập TikTok: bấm Đăng nhập, quét mã QR bằng app TikTok trên điện thoại',
          );
      } else {
        if (CHI_HUY.viec.some((v) => v.kid === kid && v.trang_thai === 'dang'))
          throw new LoiChuotBay('Kênh này đang đăng video: chờ đăng xong rồi bấm Đăng nhập');
        // Trình duyệt ngầm của kênh đang mở (đọc view / tìm link...): đóng hẳn rồi mở cửa sổ đăng nhập RIÊNG, hiện rõ trên màn hình
        if (DANG_MO.get(kid)?.tien_trinh.exitCode === null) {
          nkDN(kid, 'đóng trình duyệt ngầm của kênh trước khi mở cửa sổ đăng nhập');
          await dongTrinhDuyet(kid);
          await ngu(1500);
        }
        if (!DANG_MO.has(kid)) {
          const coi = await dietMoCoi(thuMucKenh(kid));
          if (coi) {
            nkDN(kid, `đã tắt ${coi} trình duyệt cũ còn giữ hồ sơ kênh`);
            await ngu(1500);
          }
        }
        tr = await moTrinhDuyet(kid, dn.url, { hien: true });
        nkDN(kid, `mở cửa sổ đăng nhập ${nt} pid=${DANG_MO.get(kid)?.tien_trinh.pid || '?'}`);
        nhayLenTruoc(DANG_MO.get(kid)?.tien_trinh.pid, { giua: true, lau: 40 });
        // Cửa sổ đăng nhập chỉ do khách thao tác: phần mềm KHÔNG tải lại, KHÔNG bấm, KHÔNG gõ gì; chỉ đọc cookie xem đã đăng nhập chưa
        await tr.bao(
          nt === 'tiktok'
            ? 'Mở app TikTok trên điện thoại (đúng tài khoản của kênh) › Hồ sơ › biểu tượng quét ở góc › quét mã QR này. Không cần mã xác minh, không bị chặn số lần thử'
            : `🔑 Đăng nhập ${TEN_NT[nt] || nt}${tenHsDn ? ' cho hồ sơ ' + tenHsDn : ''}${biMatKenh(kid)?.ten ? ' (đã lưu: ' + biMatKenh(kid).ten + ')' : ''}: đăng nhập ĐÚNG tài khoản của hồ sơ này`,
        );
        // Tiêu đề cửa sổ: [LUU DINH HUNG · hồ sơ · kênh] Đăng nhập
        await tr
          .js(
            `(() => { const tien = ${JSON.stringify(`[LUU DINH HUNG · ${tenHsDn ? tenHsDn + ' · ' : ''}${TEN_NT[nt] || nt}] `)}; clearInterval(window.__ldhTieuDe); const dat = () => { if (!document.title.startsWith(tien)) document.title = tien + document.title.replace(/^\\[LUU DINH HUNG · [^\\]]+\\] /, ''); }; dat(); window.__ldhTieuDe = setInterval(dat, 1500); })()`,
          )
          .catch(() => {});
        tt.thong_bao =
          nt === 'tiktok'
            ? 'Quét mã QR trong cửa sổ vừa mở bằng app TikTok trên điện thoại (nên dùng: không cần mã, không bị chặn số lần thử). Nếu đăng nhập bằng số điện thoại / email: chỉ bấm Gửi lại mã 1 lần; bị báo Đã đạt số lần thử tối đa thì chờ 1–2 giờ'
            : 'Chờ anh/chị đăng nhập trong cửa sổ vừa mở';
        tt.buoc = 1;
        const het = Date.now() + 15 * 60e3;
        let urlCu = '';
        while (Date.now() < het) {
          cks = await tr.cookie(dn.cookie);
          const u = await tr.url().catch(() => '');
          if (coPhien(dn, cks) && (!dn.trang || dn.trang.test(u))) break;
          if (!tt.goi_y_lau && Date.now() - tt.bat_dau > 180000) {
            tt.goi_y_lau = true;
            nkDN(kid, 'quá 3 phút chưa đăng nhập xong: hiện gợi ý xác minh');
          }
          await ngu(2500);
          // Chỉ vẽ lại dòng hướng dẫn khi trang vừa đổi (trang mới mất lớp phủ), không chạm trang mỗi nhịp
          if (u !== urlCu) {
            urlCu = u;
            await tr.phu().catch(() => {});
          }
          if (tt.bo) return;
          if (!DANG_MO.has(kid))
            throw new LoiChuotBay('Cửa sổ đăng nhập đã bị tắt: bấm Đăng nhập để mở lại');
        }
      }
      if (!coPhien(dn, cks)) throw new LoiChuotBay('Quá 15 phút chưa đăng nhập xong');
      tt.buoc = 2;
      tt.thong_bao = 'Đang kiểm tra đăng nhập';
      await ngu(2500);
      const tk = await docTaiKhoan(tr, nt, cks);
      const giu = tk.ma ? trung(kid, tk.ma) : null;
      if (giu)
        throw new LoiChuotBay(
          `Tài khoản ${tk.ten} đang nằm ở kênh khác (${giu}): mỗi tài khoản chỉ ở 1 kênh để không đăng nhầm shop`,
        );
      // Hồ sơ này đã có tài khoản khác trước đó (không bấm Đổi tài khoản): vẫn nhận tài khoản mới nhưng báo rõ để khỏi đăng nhầm shop
      const cuTk = biMatKenh(kid);
      if (cuTk?.ma_tk && tk.ma && cuTk.ma_tk !== tk.ma) {
        tt.khac_cu = cuTk.ten || cuTk.ma_tk;
        nkDN(kid, `tài khoản mới ${tk.ten} khác tài khoản cũ ${tt.khac_cu}`);
      }
      ghiBiMatKenh(kid, null);
      ghiBiMatKenh(kid, {
        cach: 'trinh-duyet',
        ten: tk.ten,
        ma_tk: tk.ma,
        luc: Date.now(),
      });
      try {
        const f = await luuAnhKenh(kid, tk.anh);
        if (f) ghiBiMatKenh(kid, { anh: f });
      } catch {
        /* chưa lấy được ảnh: giữ chữ cái / biểu tượng */
      }
      if (nt === 'facebook' || nt === 'youtube') {
        // Đọc các Trang / kênh của tài khoản để chủ shop chọn "Đăng vào" (lỗi thì vẫn giữ đăng nhập, bấm ↻ đọc lại sau)
        tt.buoc = 3;
        tt.thong_bao =
          nt === 'facebook'
            ? 'Đang đọc trang cá nhân + các Fanpage của tài khoản'
            : 'Đang đọc các kênh YouTube của tài khoản';
        await tr.bao(tt.thong_bao);
        try {
          const kq = await docDich(tr, nt, cks);
          if (kq.ds.length) await luuDich(kid, nt, kq);
          ghiBiMatKenh(kid, {
            loi_dich: kq.ds.length ? '' : 'Chưa đọc được danh sách: bấm ↻ Tải lại danh sách',
          });
        } catch (e) {
          console.log('[chuot bay] Không đọc được danh sách trang / kênh:', e.message);
          ghiBiMatKenh(kid, { loi_dich: e.message });
        }
        tk.ten = biMatKenh(kid)?.ten || tk.ten;
      }
      await tr.bao(
        `✓ Đã đăng nhập ${tk.ten}${tenHsDn ? ' cho hồ sơ ' + tenHsDn : ''}. Cửa sổ tự đóng sau 3 giây`,
      );
      tt.thong_bao = `✓ Đã đăng nhập: ${tk.ten}${tenHsDn ? ' cho hồ sơ ' + tenHsDn : ''}${tt.khac_cu ? ` (khác tài khoản cũ ${tt.khac_cu}: sai shop thì bấm Đổi tài khoản)` : ''}`;
      tt.ten_tk = tk.ten;
      tt.buoc = 4;
      tt.xong = true;
      await ngu(3000);
    } catch (e) {
      tt.loi = e.message;
      tt.thong_bao = e.message;
      nkDN(kid, 'LỖI: ' + e.message);
    } finally {
      if (tt.xong) nkDN(kid, tt.thong_bao);
      if (tt.bo) return;
      tt.dang = false;
      if (tr) tr.cdp.dong();
      await dongTrinhDuyet(kid);
      setTimeout(
        () => DANG_DANG_NHAP.get(kid) === tt && DANG_DANG_NHAP.delete(kid),
        120000,
      ).unref();
    }
  })();
  return tt;
}

export function laKenhTrinhDuyet(kid, bm) {
  const session = biMatKenh(kid, bm);
  return session?.cach === 'trinh-duyet' && (!NATIVE.enabled() || session.engine === 'webview2');
}

// ---------- Đăng ----------
// Mỗi kênh 1 hàng riêng: TikTok, Facebook, YouTube chạy song song ở 3 ô; cùng kênh thì đăng lần lượt từng video
const HANG = new Map();
export function dang(kid, o) {
  // Phiên mới: lúc trước đã xong hết (quá 3 phút) thì xóa bảng cũ; vừa xong thì nối tiếp vào bảng đang xem
  const cuoi = Math.max(0, ...CHI_HUY.viec.map((x) => x.xong_luc || 0));
  if (
    !CHI_HUY.viec.some((v) => v.trang_thai === 'cho' || v.trang_thai === 'dang') &&
    Date.now() - cuoi > 3 * 60e3
  ) {
    CHI_HUY.phien = Date.now();
    CHI_HUY.bat_dau = Date.now();
    CHI_HUY.viec = [];
    CHI_HUY.nhat_ky = [];
  }
  const v = {
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    kid,
    nt: ntCua(kid),
    ten: String(o.tenVideo || o.tieuDe || path.basename(o.file || '')).slice(0, 90),
    anh: anhUrl(o.anhBia) || anhUrl(o.anhKhung),
    giay: Number(o.giay) || 0,
    trang_thai: 'cho',
    buoc: [],
    them_luc: Date.now(),
    thu: Boolean(o.thu),
    job_id: o.jobId || '',
  };
  const songSong = caiDat().chuot_bay?.song_song !== false;
  CHI_HUY.song_song = songSong;
  CHI_HUY.viec.push(v);
  ghiNhatKy(v.nt, 'Xếp hàng: ' + v.ten);
  if (caiDat().chuot_bay?.hien !== false) moChiHuy().catch(() => {});
  if (vuaDung()) {
    Object.assign(v, {
      trang_thai: 'huy',
      loi: 'Đã dừng khẩn cấp',
      xong_luc: Date.now(),
    });
    return Promise.reject(new LoiChuotBay('Đã dừng khẩn cấp'));
  }
  const khoa = songSong ? kid : '*'; // lần lượt: mọi kênh chung 1 hàng
  const truoc = HANG.get(khoa) || Promise.resolve();
  // Hủy 1 lượt (✕ / chống kẹt): nhả hàng ngay dù trang đang treo
  const huyP = new Promise((_, rej) => {
    v.huyNgay = () => rej(new LoiChuotBay(v.loi || 'Đã hủy đăng'));
  });
  huyP.catch(() => {});
  const viec = Promise.race([huyP, truoc]).then(async () => {
    if (v.trang_thai === 'huy') throw new LoiChuotBay('Đã dừng khẩn cấp');
    v.trang_thai = 'dang';
    v.bat_dau = Date.now();
    try {
      let kq;
      try {
        kq = await Promise.race([huyP, dangMot(kid, o, v)]);
      } catch (e) {
        // Lỗi mạng / trang tải hỏng mà CHƯA bấm Đăng: tự thử lại 1 lần (đã bấm Đăng thì không, tránh đăng trùng)
        if (v.trang_thai === 'huy' || v.da_bam || v.thu_lai || !laLoiMang(e)) throw e;
        v.thu_lai = true;
        v.buoc.push({
          luc: Date.now(),
          chu: '⚠ Lỗi mạng: tự thử lại sau 10 giây',
        });
        ghiNhatKy(v.nt, '⚠ Lỗi mạng (' + String(e.message).slice(0, 60) + '): tự thử lại lần 2');
        guiChiHuy();
        await dongTrinhDuyet(kid).catch(() => {});
        await ngu(10000);
        if (v.trang_thai === 'huy') throw e;
        kq = await Promise.race([huyP, dangMot(kid, o, v)]);
      }
      Object.assign(v, {
        trang_thai: 'xong',
        link: kq.link || '',
        xong_luc: Date.now(),
        bang_chung: anhUrl(kq.bang_chung),
        bang_chung_file: kq.bang_chung || '',
      });
      ghiNhatKy(v.nt, '✓ Đã đăng xong: ' + v.ten, 'xong');
      return kq;
    } catch (e) {
      if (v.trang_thai === 'huy') throw new LoiChuotBay('Đã dừng khẩn cấp');
      Object.assign(v, {
        trang_thai: 'loi',
        loi: e.message,
        xong_luc: Date.now(),
        can_dn: Boolean(e.can_dang_nhap),
      });
      ghiNhatKy(v.nt, '✗ Lỗi: ' + e.message, 'loi');
      throw e;
    } finally {
      guiChiHuy();
      baoKhiXongDot();
    }
  });
  HANG.set(
    khoa,
    viec.catch(() => {}),
  );
  return viec;
}

function laLoiMang(e) {
  return /net::ERR|ERR_[A-Z_]+|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|fetch failed|socket|mất mạng|Trang tải quá lâu|không trả lời|Không nối được trình duyệt|không có tab nào/i.test(
    String(e?.message || e),
  );
}

// Xong cả đợt (không còn lượt chờ / đang đăng): báo về điện thoại 1 lần
let daBaoDot = '';
function baoKhiXongDot() {
  if (CHI_HUY.viec.some((v) => v.trang_thai === 'cho' || v.trang_thai === 'dang')) return;
  const ds = CHI_HUY.viec.filter((v) => !v.thu && v.trang_thai !== 'huy' && !v.da_bao);
  if (!ds.length) return;
  const ky = ds.map((v) => v.id).join(',');
  if (ky === daBaoDot) return;
  daBaoDot = ky;
  for (const v of ds) v.da_bao = true;
  // Báo theo kiểu đã chọn ở Cài đặt › Báo khi đăng xong (Email mặc định / Telegram / Tắt)
  import('./notifications.mjs')
    .then((B) => B.baoXongDot(ds))
    .then((kenh) => {
      if (kenh) ghiNhatKy('', '📱 Đã báo về ' + kenh, 'xong');
      guiChiHuy();
    })
    .catch((e) => {
      ghiNhatKy('', 'Không gửi được báo đăng xong: ' + e.message, 'loi');
      guiChiHuy();
    });
}

// Đăng xong: cửa sổ đứng yên ở video vừa đăng. Dừng phát mọi video (và chặn tự phát / tự lướt sang video khác)
// cho tới khi chủ shop tự bấm hay gõ phím trên trang.
const DUNG_PHAT = `(() => {
  if (window.__ldhDungPhat) return true;
  window.__ldhDungPhat = true;
  let nguoi = false;
  const dung = () => { if (!nguoi) for (const v of document.querySelectorAll('video')) { try { v.pause(); v.autoplay = false; } catch {} } };
  for (const k of ['pointerdown', 'keydown', 'touchstart']) addEventListener(k, (e) => { if (e.isTrusted) nguoi = true; }, true);
  document.addEventListener('play', (e) => { if (!nguoi && e.target && e.target.pause) e.target.pause(); }, true);
  document.addEventListener('playing', (e) => { if (!nguoi && e.target && e.target.pause) e.target.pause(); }, true);
  dung();
  const t = setInterval(dung, 500);
  setTimeout(() => clearInterval(t), 20000);
  return true;
})()`;

const LUOT_DANG = new Set();
async function dangMot(kid, o, viecCH = null) {
  LUOT_DANG.add(kid);
  let tam;
  try {
    if (ntCua(kid) === 'facebook' && laKenhTrinhDuyet(kid) && fs.existsSync(o.file)) {
      const chu = 'Chuẩn bị MP4 tương thích với Facebook';
      viecCH?.buoc.push({ luc: Date.now(), chu });
      ghiNhatKy('facebook', chu);
      guiChiHuy();
      fs.mkdirSync(THU_MUC, { recursive: true });
      tam = fs.mkdtempSync(path.join(THU_MUC, 'fb-reel-'));
      const file = await fileDeDangFacebook(o.file, tam).catch((error) => {
        console.warn(
          '[chuot bay] Facebook: FFmpeg không xử lý được video:',
          error.stderr || error.message,
        );
        throw new LoiChuotBay(
          'Không tạo được bản MP4 cho Facebook. Kiểm tra video nguồn và FFmpeg ở Cài đặt',
        );
      });
      if (viecCH?.trang_thai === 'huy') throw new LoiChuotBay('Đã hủy đăng');
      o = { ...o, file };
      console.log('[chuot bay] Facebook: đã chuẩn hóa MP4 (%d byte)', fs.statSync(file).size);
    }
    return await dangMot1(kid, o, viecCH);
  } finally {
    LUOT_DANG.delete(kid);
    if (tam) {
      await fs.promises
        .rm(tam, { recursive: true, force: true, maxRetries: 4, retryDelay: 300 })
        .catch((error) =>
          console.warn('[chuot bay] Facebook: không dọn được video tạm:', error.code),
        );
    }
  }
}
// ---------- Hẹn giờ ngay trên nền tảng (): tải video lên luôn, chọn Lên lịch, tới giờ nền tảng tự công khai (máy tắt vẫn lên bài) ----------
// Giờ Việt Nam; TikTok và Facebook chỉ nhận phút chẵn 5 nên làm tròn LÊN 5 phút.
function gioHenVn(ms) {
  const t = Math.ceil(ms / 300000) * 300000;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    })
      .formatToParts(new Date(t))
      .map((x) => [x.type, x.value]),
  );
  const g = {
    ms: t,
    y: +p.year,
    m: +p.month,
    d: +p.day,
    h: +p.hour % 24,
    mi: +p.minute,
  };
  g.hh = String(g.h).padStart(2, '0');
  g.mm = String(g.mi).padStart(2, '0');
  g.chu = `${g.hh}:${g.mm} ngày ${g.d}/${g.m}/${g.y}`;
  return g;
}
// TikTok Studio: ô "Thời điểm đăng" › Lên lịch › chọn ngày (lịch), giờ (2 cột giờ / phút), nút cuối đổi thành "Lên lịch"
async function henGioTikTok(tr, henLuc) {
  const g = gioHenVn(henLuc);
  await tr.bao(`Hẹn giờ trên TikTok: ${g.chu}`);
  await tr.dongHop().catch(() => {});
  const bamLich = await tr
    .js(
      `(() => { const r = document.querySelector('input[type=radio][value=schedule]'); if (!r) return false; (r.closest('label') || r).click(); return true; })()`,
    )
    .catch(() => false);
  if (!bamLich)
    throw new LoiChuotBay(
      'TikTok không có ô Lên lịch (nền tảng có thể vừa đổi giao diện): chưa đăng, bấm Đăng lại',
    );
  await ngu(1500);
  await tr.dongHop().catch(() => {});
  const chonNgay = await tr
    .js(
      `(async () => {
    const cho = (ms) => new Promise((r) => setTimeout(r, ms));
    const o = [...document.querySelectorAll('.scheduled-container .Picker__trigger')];
    if (o.length < 2) return 'khong-thay-o';
    o[0].click(); await cho(800);
    const re = new RegExp('ngày ${g.d} tháng ${g.m} năm ${g.y}');
    for (let i = 0; i < 6; i++) {
      const p = document.querySelector('.DatePicker__panel'); if (!p) return 'khong-mo-lich';
      const b = [...p.querySelectorAll('button.DatePicker__day')].find((x) => re.test(x.getAttribute('aria-label') || '') && x.getAttribute('data-outside') !== 'true');
      if (b) { if (b.disabled) return 'ngay-khong-chon-duoc'; b.click(); await cho(800); break; }
      const n = [...p.querySelectorAll('.DatePicker__nav')].find((x) => /next|sau/i.test(x.getAttribute('aria-label') || '')); if (!n) return 'khong-co-thang-sau';
      n.click(); await cho(500);
      if (i === 5) return 'khong-thay-ngay';
    }
    o[1].click(); await cho(900);
    const cot = [...document.querySelectorAll('.TimePicker__column')]; if (cot.length < 2) return 'khong-mo-gio';
    const mon = (c, t) => [...c.children].find((e) => (e.innerText || '').trim() === t);
    const gio = mon(cot[0], '${g.hh}'), phut = mon(cot[1], '${g.mm}'); if (!gio || !phut) return 'khong-thay-gio';
    gio.click(); await cho(700); phut.click(); await cho(700);
    document.body.click(); await cho(500);
    return [...document.querySelectorAll('.scheduled-container .Picker__value')].map((e) => e.innerText.trim()).join('|');
  })()`,
    )
    .catch((e) => 'loi: ' + e.message);
  const gioDoc = String(chonNgay);
  if (!gioDoc.includes(`${g.d} tháng ${g.m}, ${g.y}`) || !gioDoc.includes(`${g.hh}:${g.mm}`))
    throw new LoiChuotBay(
      `Không chọn được giờ hẹn ${g.chu} trên TikTok (${gioDoc.slice(0, 80)}): chưa đăng, bấm Đăng lại`,
    );
  return g;
}
// Facebook Reels: nút "Lên lịch" cạnh nút Đăng › hộp "Lựa chọn lịch đăng" › Lên lịch đăng sau › ngày, giờ › Xong; nút cuối thành "Lên lịch đăng bài"
async function henGioFacebook(tr, henLuc) {
  const g = gioHenVn(henLuc);
  await tr.bao(`Hẹn giờ trên Facebook: ${g.chu}`);
  await tr.bam(theoChu('div[role="button"], button', ['Lên lịch', 'Schedule']), 'nút Lên lịch');
  await ngu(1800);
  // Các ô ngày / giờ là ô nhập (input combobox) nằm NGOÀI khung role=dialog nên tìm trên cả trang, chỉ lấy phần tử đang hiện
  const hienJs = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };`;
  const oNhap = (re) =>
    `${hienJs} return [...document.querySelectorAll('input[role="combobox"], input[type="text"]')].find((e) => hien(e) && ${re}.test(String(e.value || '').trim())) || null;`;
  // đã chọn sẵn "Lên lịch đăng sau"; bấm lại cho chắc nếu đang ở "Đăng ngay"
  await tr
    .bamNeuCo(
      `${hienJs} const l = [...document.querySelectorAll('span,div')].find((e) => hien(e) && e.children.length === 0 && /^lên lịch đăng sau$/i.test((e.innerText || '').trim())); return l ? l.closest('[role="radio"], [role="button"], label') || l : null;`,
      1500,
    )
    .catch(() => false);
  await ngu(600);
  await tr.bam(oNhap('/^\\d{1,2} Tháng \\d{1,2}, \\d{4}$/'), 'ô Ngày');
  await ngu(900);
  const kqNgay = await tr
    .js(
      `(async () => {
    const cho = (ms) => new Promise((r) => setTimeout(r, ms));
    ${hienJs}
    const re = /(^|, )${g.d} Tháng ${g.m}, ${g.y}/;
    for (let i = 0; i < 6; i++) {
      const c = [...document.querySelectorAll('[role="gridcell"]')].find((x) => hien(x) && re.test((x.textContent || '').trim()) && x.getAttribute('aria-disabled') !== 'true');
      if (c) { c.click(); await cho(900); return 'ok'; }
      const n = [...document.querySelectorAll('[role="button"]')].find((x) => hien(x) && /tháng sau|next month/i.test(x.getAttribute('aria-label') || ''));
      if (!n) return 'khong-co-thang-sau';
      n.click(); await cho(600);
    }
    return 'khong-thay-ngay';
  })()`,
    )
    .catch((e) => 'loi: ' + e.message);
  if (kqNgay !== 'ok')
    throw new LoiChuotBay(
      `Không chọn được ngày hẹn ${g.d}/${g.m}/${g.y} trên Facebook (${kqNgay}): chưa đăng, bấm Đăng lại`,
    );
  await tr.bam(oNhap('/^\\d\\d:\\d\\d$/'), 'ô Thời gian');
  await ngu(900);
  const kqGio = await tr
    .js(
      `(async () => {
    const cho = (ms) => new Promise((r) => setTimeout(r, ms));
    const ds = [...document.querySelectorAll('span')].filter((e) => e.children.length === 0 && (e.innerText || '').trim() === '${g.hh}:${g.mm}' && e.getBoundingClientRect().width > 2);
    const m = ds[ds.length - 1]; if (!m) return 'khong-thay-gio';
    m.scrollIntoView({ block: 'center' }); await cho(300); (m.closest('[role="option"], [role="menuitem"], [role="button"]') || m).click(); await cho(900); return 'ok';
  })()`,
    )
    .catch((e) => 'loi: ' + e.message);
  if (kqGio !== 'ok')
    throw new LoiChuotBay(
      `Không chọn được giờ hẹn ${g.hh}:${g.mm} trên Facebook (${kqGio}): chưa đăng, bấm Đăng lại`,
    );
  await tr.bam(theoChu('div[role="button"], button', ['Xong', 'Done']), 'nút Xong');
  await ngu(1500);
  // Kiểm lại giờ đã nhận: nút bên cạnh ghi "25 Tháng 12 lúc 19:20"
  const doc = await tr
    .js(
      `(document.body.innerText.match(/\\d{1,2} Tháng \\d{1,2}(, \\d{4})? lúc \\d\\d:\\d\\d/) || [''])[0]`,
    )
    .catch(() => '');
  if (!new RegExp(`^${g.d} Tháng ${g.m}.* lúc ${g.hh}:${g.mm}$`).test(doc))
    throw new LoiChuotBay(
      `Facebook không ghi nhận giờ hẹn ${g.chu} (đọc được "${doc}"): chưa đăng, bấm Đăng lại`,
    );
  return g;
}

async function dangMot1(
  kid,
  {
    nhapYt = '',
    tieuDe = '',
    moTa = '',
    file,
    quyenRiengTu = 'public',
    thu = false,
    tuyChon = {},
    anhBia = '',
    sanPham = [],
    tuDong = null,
    henLuc = 0,
  },
  viecCH = null,
) {
  const nt = ntCua(kid);
  if (!laKenhTrinhDuyet(kid))
    throw new LoiChuotBay(
      `Kênh chưa đăng nhập để đăng bằng chuột bay: vào Cài đặt › Hồ sơ bấm "Đăng nhập (chuột bay)"`,
    );
  if (!fs.existsSync(file)) throw new LoiChuotBay('Không thấy file video');
  if (DANG_DANG_NHAP.get(kid)?.dang)
    throw new LoiChuotBay('Cửa sổ đăng nhập của kênh này đang mở: đăng nhập xong rồi đăng lại');
  const hien = caiDat().chuot_bay?.hien !== false;
  // Nơi đăng đã chọn (Trang Facebook / kênh YouTube). Tài khoản có nhiều nơi mà chưa chọn thì DỪNG, không đoán
  const bmDich = nt === 'facebook' || nt === 'youtube' ? biMatKenh(kid) || {} : {};
  const dich = (bmDich.ds_dich || []).find((x) => x.id === bmDich.dich) || null;
  if (!dich && (bmDich.ds_dich || []).length > 1)
    throw new LoiChuotBay(
      `Tài khoản có ${bmDich.ds_dich.length} ${nt === 'youtube' ? 'kênh' : 'Trang'}, chưa chọn đăng vào đâu: bấm Chọn lại kênh`,
      { lech_kenh: true },
    );
  // YouTube: mở thẳng hộp tải lên của ĐÚNG kênh (youtube.com/upload tự nhảy về kênh dùng gần nhất → đăng nhầm kênh)
  const upYT =
    nt === 'youtube' && dich?.ucid
      ? `https://studio.youtube.com/channel/${dich.ucid}/videos/upload?d=ud`
      : 'https://www.youtube.com/upload';
  const dau =
    process.env.LDH_CB_THU_URL ||
    {
      tiktok: 'https://www.tiktok.com/tiktokstudio/upload?from=webapp&lang=vi-VN',
      youtube: upYT,
      facebook: 'https://www.facebook.com/reels/create/',
      shopee: 'https://banhang.shopee.vn/',
    }[nt];
  // Bắt đầu đăng: cửa sổ hiện lên 1 lần cho chủ shop xem; sau đó thu nhỏ hay chuyển việc khác tùy chủ shop, phần mềm không kéo lên lại
  const tr = await moTrinhDuyet(kid, dau, { hien, o: true });
  tr.viec = viecCH;
  const dmDang = DANG_MO.get(kid);
  if (dmDang) {
    dmDang.xem = false;
    dmDang.giu_loi = 0;
  }

  let giuMo = false;
  try {
    await tr.bao('Đang mở trang đăng bài');
    await ngu(2000);
    const u = await tr.url();
    if (
      /\/login|accounts\.google\.com|accounts\.shopee|\/verify\/|checkpoint|two_step|captcha/i.test(
        u,
      )
    ) {
      throw new LoiChuotBay(
        nt === 'tiktok'
          ? 'TikTok cần đăng nhập lại: bấm 🔑 Đăng nhập (quét QR)'
          : `${TEN_NT[nt]} cần đăng nhập lại: bấm 🔑 Đăng nhập`,
        { can_dang_nhap: true },
      );
    }
    if (tr.cdp.native) {
      const login = DANG_NHAP[nt];
      const cookies = await tr.cookie(login.cookie);
      if (!coPhien(login, cookies))
        throw new LoiChuotBay(
          'Phiên đăng nhập đã hết. Đăng nhập lại kênh trong ứng dụng trước khi đăng video.',
          { can_dang_nhap: true },
        );
      const account = await docTaiKhoan(tr, nt, cookies);
      const expected = biMatKenh(kid)?.ma_tk;
      if (expected && account.ma && expected !== account.ma)
        throw new LoiChuotBay(
          'Tài khoản trong tab chat đã thay đổi. Kết nối lại kênh để xác nhận đúng tài khoản đăng video.',
          { lech_kenh: true },
        );
    }
    if (dich) {
      const d = dich;
      await tr.bao(
        `Chuyển sang ${d.loai === 'ca-nhan' ? 'trang cá nhân' : d.loai === 'trang' ? 'Trang' : 'kênh'} ${d.ten}`,
      );
      await chuyenDich(tr, nt, d);
      if (nt === 'youtube') tr.kenhYT = d;
      await tr.den(
        nt === 'youtube' && d.ucid && !process.env.LDH_CB_THU_URL
          ? `https://studio.youtube.com/channel/${d.ucid}/videos/upload?d=ud`
          : dau,
      );
      await ngu(2000);
    }
    let kq;
    if (nt === 'tiktok')
      kq = await dangTikTok(tr, {
        moTa,
        file,
        thu,
        tuyChon,
        anhBia,
        sanPham,
        tuDong,
        henLuc,
      });
    else if (nt === 'shopee')
      kq = await dangShopee(tr, { moTa, file, thu, sanPham, tuDong, tuyChon });
    else if (nt === 'youtube')
      kq = await dangYouTube(tr, {
        tieuDe,
        moTa,
        file,
        quyenRiengTu,
        thu,
        tuyChon,
        anhBia,
        nhapYt,
      });
    else kq = await dangFacebook(tr, { moTa, file, thu, henLuc });
    // YouTube: đăng xong đọc lại video vừa lên thuộc kênh nào. Khác kênh đã chọn thì báo đỏ rõ ràng (không tự xóa), ghi nhật ký
    if (nt === 'youtube' && !thu && dich?.ucid) {
      const ma = String(
        kq.id ||
          (String(kq.link || '').match(/(?:youtu\.be\/|shorts\/|[?&]v=)([\w-]{11})(?![\w-])/) ||
            [])[1] ||
          '',
      );
      if (/^[\w-]{11}$/.test(ma)) {
        try {
          await tr.den(`https://www.youtube.com/watch?v=${ma}`);
          const kenhVideo = await tr
            .cho(
              () =>
                `(() => { const c = window.ytInitialPlayerResponse?.videoDetails?.channelId; return c || ''; })()`,
              15000,
              '',
            )
            .catch(() => '');
          if (kenhVideo && kenhVideo !== dich.ucid) {
            kq.sai_kenh = `Video đã lên kênh khác (${kenhVideo}), không phải ${dich.ten}: vào YouTube Studio kiểm tra, xóa hoặc chuyển video nếu cần`;
            nkDN(
              kid,
              `SAI KÊNH sau khi đăng: video ${ma} thuộc ${kenhVideo}, kênh đã chọn ${dich.ucid} (${dich.ten})`,
            );
          } else if (kenhVideo) nkDN(kid, `đăng xong: video ${ma} đúng kênh ${dich.ten}`);
        } catch (e) {
          console.log('[chuot bay] YouTube: không kiểm được kênh của video vừa đăng:', e.message);
        }
      }
    }
    await tr.bao(
      thu ? '✓ Chạy thử xong (chưa bấm Đăng)' : kq.sai_kenh ? '✗ ' + kq.sai_kenh : '✓ Đã đăng xong',
    );
    await ngu(hien ? 2500 : 300);
    if (!thu && hien && kq.link) {
      try {
        await tr.den(kq.link);
        await tr.js(DUNG_PHAT).catch(() => {});
        await tr.bao('✓ Đã đăng xong: đây là video vừa đăng');
        giuMo = true;
        try {
          await ngu(2500);
          const r = await tr.cdp.gui(
            'Page.captureScreenshot',
            { format: 'jpeg', quality: 72 },
            15000,
          );
          const thu = path.join(THU_MUC, 'bang-chung');
          fs.mkdirSync(thu, { recursive: true });
          for (const x of fs.readdirSync(thu)) {
            const p = path.join(thu, x);
            if (Date.now() - fs.statSync(p).mtimeMs > 14 * 864e5) fs.rmSync(p, { force: true });
          }
          kq.bang_chung = path.join(thu, `${kid}-${Date.now()}.jpg`);
          fs.writeFileSync(kq.bang_chung, Buffer.from(r.data, 'base64'));
        } catch {
          /* không chụp được thì thôi */
        }
      } catch {
        /* bỏ qua */
      }
    }
    return {
      ...kq,
      ghi_chu:
        kq.ghi_chu || 'Đăng bằng chuột bay' + (viecCH?.thu_lai ? ' (tự thử lại sau lỗi mạng)' : ''),
    };
  } catch (e) {
    const anh = await tr.chupLoi(kid);
    const urlLoi = await tr.url().catch(() => '');
    if (
      !thu &&
      hien &&
      !vuaDung() &&
      tr.cdp.ws.readyState === 1 &&
      !/Đã hủy|dừng khẩn cấp/i.test(String(e.message))
    ) {
      giuMo = true;
      const dm = DANG_MO.get(kid);
      if (dm) {
        const tk = Date.now();
        dm.giu_loi = tk;
        setTimeout(() => {
          if (DANG_MO.get(kid)?.giu_loi === tk && !LUOT_DANG.has(kid))
            dongTrinhDuyet(kid).catch(() => {});
        }, 30 * 60e3).unref?.();
      }
      await tr.bao('✗ Lỗi: cửa sổ được giữ nguyên để xem (tự đóng sau 30 phút)').catch(() => {});
    }
    if (e instanceof LoiChuotBay) {
      if (anh) e.anh = anh;
      if (urlLoi) e.url_loi = urlLoi;
      if (tr.ytNhap) e.yt_nhap = tr.ytNhap;
      throw e;
    }
    throw new LoiChuotBay('Chuột bay lỗi: ' + e.message, {
      anh,
      url_loi: urlLoi,
      ...(tr.ytNhap ? { yt_nhap: tr.ytNhap } : {}),
    });
  } finally {
    // (không ép cửa sổ lên / xuống sau khi đăng)
    tr.cdp.dong();
    if (!giuMo) await dongNen(kid);
  }
}

// Mở 1 link (video đã đăng...) ngay trong trình duyệt riêng của kênh, nơi đã đăng nhập sẵn, đưa lên trước mặt
// Đưa cửa sổ đang đăng của kênh lên trước mặt (bấm "Đang đăng" trên giao diện)
export function xemDangDang(kid) {
  const dm = DANG_MO.get(kid);
  if (!dm || dm.tien_trinh.exitCode !== null)
    throw new LoiChuotBay('Cửa sổ đăng của kênh này đã đóng (có thể vừa đăng xong)');
  if (caiDat().chuot_bay?.hien === false)
    throw new LoiChuotBay(
      'Đang chạy ngầm: bật "Hiện cửa sổ cho xem lúc phần mềm tự đăng video" ở Cài đặt để xem lần sau',
    );
  dm.xem = true; // chủ shop muốn xem: không trả cửa sổ về nữa
  nhayLenTruoc(dm.tien_trinh.pid);
}

const TRANG_DANG = {
  tiktok: 'https://www.tiktok.com/tiktokstudio/upload?from=webapp&lang=vi-VN',
  youtube: 'https://studio.youtube.com/',
  facebook: 'https://www.facebook.com/reels/create/',
  shopee: 'https://banhang.shopee.vn/',
};
export async function xemTrangLoi(kid, urlLoi = '') {
  if (dangMoDangNhap(kid))
    throw new LoiChuotBay('Cửa sổ đăng nhập của kênh này đang mở: đóng nó rồi xem lại');
  const dm = DANG_MO.get(kid);
  if (dm && dm.tien_trinh.exitCode === null) {
    dm.xem = true;
    dm.giu_loi = 0; // chủ shop đang xem: không tự đóng
    // Cửa sổ chạy ngầm nằm ngoài màn hình: kéo vào giữa màn hình rồi đưa lên trước
    await Promise.resolve(nhayLenTruoc(dm.tien_trinh.pid, { giua: true })).catch(() => {});
    return { da_mo: true };
  }
  const nt = ntCua(kid);
  const u = /^https:\/\/([\w-]+\.)*(tiktok\.com|facebook\.com|youtube\.com|shopee\.vn)\//i.test(
    urlLoi,
  )
    ? urlLoi
    : TRANG_DANG[nt];
  if (!u) throw new LoiChuotBay('Không biết trang đăng của kênh này');
  const tr = await moTrinhDuyet(kid, u, { hien: true });
  tr.cdp.dong();
  return { mo_lai: true, url: u };
}
// Ảnh chụp lúc lỗi gần nhất (gửi kèm Báo lỗi)
export function anhLoiMoiNhat(trongMs = 24 * 3600e3) {
  try {
    const d = path.join(THU_MUC, 'loi');
    const ds = fs
      .readdirSync(d)
      .filter((x) => /\.(jpe?g|png)$/i.test(x))
      .map((x) => ({
        p: path.join(d, x),
        m: fs.statSync(path.join(d, x)).mtimeMs,
      }))
      .sort((a, b) => b.m - a.m);
    return ds[0] && Date.now() - ds[0].m < trongMs ? ds[0].p : '';
  } catch {
    return '';
  }
}
export function laAnhLoi(p) {
  try {
    return path.dirname(path.resolve(p)) === path.resolve(THU_MUC, 'loi') && fs.existsSync(p);
  } catch {
    return false;
  }
}

export async function moLink(kid, url) {
  if (!/^https:\/\/([\w-]+\.)*(tiktok|facebook|youtube|youtu)\.(com|be)\//i.test(url))
    throw new LoiChuotBay('Link lạ');
  if (NATIVE.enabled()) {
    const c = await NATIVE.open(kid, url, {
      purpose: 'manual',
      show: true,
      title: TEN_NT[ntCua(kid)] || kid,
    });
    c.dong();
    return;
  }
  if (dangMoDangNhap(kid))
    throw new LoiChuotBay('Cửa sổ đăng nhập của kênh này đang mở: đăng nhập xong rồi mở video');
  const dm = DANG_MO.get(kid);
  if (dm && dm.tien_trinh.exitCode === null) {
    // Trình duyệt đang mở (có thể đang đăng bài): mở tab mới, không đụng tab đang làm
    const t = await fetch(`http://127.0.0.1:${dm.cong}/json/new?${url}`, {
      method: 'PUT',
    })
      .then((r) => r.json())
      .catch(() => null);
    if (t?.id) await fetch(`http://127.0.0.1:${dm.cong}/json/activate/${t.id}`).catch(() => {});
    nhayLenTruoc(dm.tien_trinh.pid);
    return;
  }
  const tr = await moTrinhDuyet(kid, url, { hien: true });
  tr.cdp.dong();
}

// 🌐 Nút "Mở trình duyệt" của kênh: cửa sổ RIÊNG của kênh (đã đăng nhập sẵn) lên trước mặt khách, ở trang chủ phù hợp, GIỮ MỞ tới khi khách tự đóng.
// Trong lúc khách đang mở, việc nền (đọc lượt xem, bổ sung ảnh, AI hỏi qua trình duyệt) không đụng kênh này và không đóng cửa sổ.
export function trangChuKenh(kid) {
  const nt = ntCua(kid);
  if (nt === 'tiktok') return 'https://www.tiktok.com/tiktokstudio';
  if (nt === 'youtube') return 'https://studio.youtube.com/';
  if (nt === 'shopee') return 'https://banhang.shopee.vn/';
  const bm = biMatKenh(kid) || {};
  const d = (bm.ds_dich || []).find((x) => x.id === bm.dich && x.loai === 'trang');
  return d?.url && /^https:\/\/([\w-]+\.)*facebook\.com\//i.test(d.url)
    ? d.url
    : 'https://www.facebook.com/';
}
export function khachDangMo(kid) {
  return KHACH.has(kid);
}
export function inboxUrl(kid, scope = '') {
  if (ntCua(kid) === 'tiktok' && scope === 'shop') return 'https://seller-vn.tiktok.com/chat';
  if (ntCua(kid) === 'facebook' && scope === 'personal')
    return 'https://www.facebook.com/messages/';
  return (
    {
      facebook: 'https://business.facebook.com/latest/inbox/all',
      shopee: 'https://banhang.shopee.vn/webchat/conversations',
      tiktok: 'https://www.tiktok.com/messages',
      zalo: 'https://chat.zalo.me/',
    }[ntCua(kid)] || ''
  );
}
export async function moChoKhach(kid, { inbox = false, zalo = false, scope = '' } = {}) {
  if (zalo && !/^zalo-[0-9a-f]{8}$/.test(kid)) throw new LoiChuotBay('Hồ sơ Zalo không hợp lệ');
  if (NATIVE.enabled()) {
    const c = await NATIVE.open(kid, inbox ? inboxUrl(kid, scope) : trangChuKenh(kid), {
      purpose: inbox ? 'chat' : 'manual',
      slot: inbox ? scope : '',
      show: true,
      title: `${tenHoSoKenh(kid)} · ${TEN_NT[ntCua(kid)] || 'Zalo'}${scope === 'shop' ? ' Shop' : scope === 'personal' ? ' Messenger' : ''}`,
    });
    c.dong();
    if (!zalo && inbox) moDangNhap(kid, { quiet: true }).catch(() => {});
    return;
  }
  if (inbox)
    throw new LoiChuotBay('Mở bằng ứng dụng Windows để xem và trả lời chat ngay trong phần mềm.');
  if (!zalo && !laKenhTrinhDuyet(kid))
    throw new LoiChuotBay('Kênh chưa đăng nhập bằng trình duyệt: bấm Đăng nhập trước');
  if (dangMoDangNhap(kid))
    throw new LoiChuotBay(
      'Cửa sổ đăng nhập của kênh này đang mở: đăng nhập xong rồi mở trình duyệt',
    );
  const inboxUrls = {
    facebook: 'https://business.facebook.com/latest/inbox/all',
    shopee: 'https://banhang.shopee.vn/webchat/conversations',
    tiktok: 'https://seller-vn.tiktok.com/chat',
    zalo: 'https://chat.zalo.me/',
  };
  const url = inbox ? inboxUrls[ntCua(kid)] : trangChuKenh(kid);
  if (!url) throw new LoiChuotBay('Nền tảng này chưa có hộp thư');
  let dm = DANG_MO.get(kid);
  const dangDang = () =>
    CHI_HUY.viec.some((v) => v.kid === kid && ['dang', 'cho'].includes(v.trang_thai));
  if (dm && dm.tien_trinh.exitCode === null && dm.hien === false && !dangDang()) {
    // Cửa sổ NGẦM của việc nền (nằm ngoài màn hình): chờ việc đó xong (tối đa 25 giây) rồi đóng, mở lại cửa sổ hiện hẳn cho khách
    for (let i = 0; i < 25 && NEN.has(kid); i++) await ngu(1000);
    await dongTrinhDuyet(kid).catch(() => {});
    await ngu(800);
    dm = null;
  }
  KHACH.add(kid);
  try {
    if (dm && dm.tien_trinh.exitCode === null) {
      // Trình duyệt đang mở (có thể đang đăng bài): mở tab mới, không đụng tab đang làm
      const t = await fetch(`http://127.0.0.1:${dm.cong}/json/new?${url}`, {
        method: 'PUT',
      })
        .then((r) => r.json())
        .catch(() => null);
      if (t?.id) {
        if (inbox) {
          if (!INBOX_TABS.has(kid)) INBOX_TABS.set(kid, new Set());
          INBOX_TABS.get(kid).add(t.id);
        }
        await fetch(`http://127.0.0.1:${dm.cong}/json/activate/${t.id}`).catch(() => {});
      }
      nhayLenTruoc(dm.tien_trinh.pid, { giua: true });
    } else {
      const tr = await moTrinhDuyet(kid, url, { hien: true });
      if (inbox) {
        if (!INBOX_TABS.has(kid)) INBOX_TABS.set(kid, new Set());
        INBOX_TABS.get(kid).add(tr.targetId);
      }
      await tr.js('window.__ldhCB?.destroy?.()').catch(() => {});
      tr.cdp.dong();
    }
  } catch (e) {
    KHACH.delete(kid);
    throw e;
  }
  nkDN(kid, `khách bấm Mở trình duyệt: ${url}`);
  // Theo dõi: khách đóng cửa sổ (không còn tiến trình giữ hồ sơ kênh, 2 lần liền) thì nhả kênh cho việc nền
  const dir = thuMucKenh(kid);
  const bd = Date.now();
  let vang = 0;
  clearInterval(KHACH_TG.get(kid));
  const dong = setInterval(async () => {
    const song =
      DANG_MO.get(kid)?.tien_trinh.exitCode === null || (await timPidHoSo(dir).catch(() => 1));
    vang = song ? 0 : vang + 1;
    if (vang >= 2) {
      clearInterval(dong);
      KHACH.delete(kid);
      nkDN(kid, `cửa sổ Mở trình duyệt đã đóng sau ${Math.round((Date.now() - bd) / 1000)} giây`);
    }
  }, 5000);
  KHACH_TG.set(kid, dong);
  dong.unref?.();
}
// ---------- Link ĐÚNG video vừa đăng (không phải trang kênh / Studio) ----------
// Link các video đã đăng trước của kênh (jobs.mjs đưa vào): video mới = link đầu tiên trên trang KHÔNG nằm trong danh sách này
let linkCuFn = null;
export function datLinkCu(fn) {
  linkCuFn = fn;
}
const chuanLink = (u) => {
  const s = String(u || '').trim();
  const yt = s.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/video\/)([\w-]{11})(?![\w-])/);
  if (/youtu/i.test(s) && yt) return 'https://youtu.be/' + yt[1];
  const fbw = s.match(/facebook\.com\/watch\/?\?v=(\d+)/);
  if (fbw) return 'https://www.facebook.com/watch/?v=' + fbw[1];
  return s.split('?')[0].split('#')[0].replace(/\/$/, '');
};
export function laLinkVideo(u) {
  return /tiktok\.com\/@[^/]+\/(video|photo)\/\d+|facebook\.com\/(reel\/\d+|[^?]*\/videos\/\d+|watch\/?\?v=\d+)|youtu\.be\/[\w-]{11}|youtube\.com\/(watch\?v=|shorts\/)[\w-]{11}/i.test(
    String(u || ''),
  );
}
const linkCu = (kid) => {
  try {
    return new Set((linkCuFn?.(kid) || []).filter(Boolean).map(chuanLink));
  } catch {
    return new Set();
  }
};
const doanChu = (s) =>
  String(s || '')
    .replace(/#\S+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 28);
// Mở thử 1 link video, xem chữ trên trang có chứa đoạn đầu chú thích của bài vừa đăng không (chống lấy nhầm video cũ / video đăng chỗ khác)
async function linkDungChu(tr, link, doan) {
  if (!doan || doan.length < 8) return true;
  try {
    await tr.den(link);
    for (let i = 0; i < 4; i++) {
      await ngu(1500);
      const t = await tr
        .js(
          `(document.querySelector('meta[property="og:description"]')?.content || '') + ' ' + (document.querySelector('meta[property="og:title"]')?.content || '') + ' ' + document.body.innerText`,
        )
        .catch(() => '');
      const chuan = String(t || '')
        .replace(/#\S+/g, ' ')
        .replace(/\s+/g, ' ')
        .toLowerCase();
      if (chuan.includes(doan.slice(0, 18))) return true;
    }
  } catch {
    /* coi như không khớp */
  }
  return false;
}
const TRANG_LINK = {
  tiktok: {
    url: () => 'https://www.tiktok.com/tiktokstudio/content',
    ds: `[...document.querySelectorAll('a[href*="/video/"], a[href*="/photo/"]')].map((a) => { let r = a; for (let i = 0; i < 6 && r.parentElement && (r.innerText || '').length < 40; i++) r = r.parentElement; return { h: a.href, t: (r.innerText || '').slice(0, 400) }; })`,
  },
  facebook: {
    url: async (tr) => {
      const bmk = biMatKenh(tr.kid) || {};
      const d = (bmk.ds_dich || []).find((x) => x.id === bmk.dich && x.loai === 'trang');
      // KHÔNG dùng facebook.com/reels/ (bảng "Dành cho bạn"): link đầu tiên ở đó là thước phim của người lạ (lỗi 13/12/2026)
      const cUser = d
        ? ''
        : (await tr.cookie(['https://www.facebook.com'])).find((c) => c.name === 'c_user')?.value ||
          '';
      const ma = d ? (/^\d+$/.test(d.id) ? d.id : '') : String(bmk.ma_tk || cUser || '');
      return d && !ma
        ? d.url.replace(/\/$/, '') + '/reels/'
        : ma
          ? `https://www.facebook.com/profile.php?id=${ma}&sk=reels_tab`
          : '';
    },
    ds: `(() => { const a = [...document.querySelectorAll('[role="main"] a[href*="/reel/"], [role="main"] a[href*="/videos/"]')]; return a.length ? a : [...document.querySelectorAll('a[href*="/reel/"]')]; })().map((a) => ({ h: a.href, t: (a.getAttribute('aria-label') || a.innerText || '').slice(0, 300) }))`,
  },
  youtube: {
    url: () => 'https://studio.youtube.com/',
    ds: `[...document.querySelectorAll('a#thumbnail-anchor[href*="/video/"], a[href*="/video/"][href*="/edit"], ytcp-video-row a[href*="/video/"]')].map((a) => { const r = a.closest('ytcp-video-row') || a; return { h: a.href, t: (r.innerText || '').slice(0, 400) }; })`,
  },
};
// Mở trang danh sách video của kênh, lấy link video mới nhất KHÔNG trùng video cũ; khớp chữ tiêu đề / chú thích nếu có
async function quetLinkMoi(tr, nt, { chu = '', ms = 60000 } = {}) {
  const tl = TRANG_LINK[nt];
  if (!tl) return '';
  const url = await tl.url(tr);
  if (!url) return '';
  const cu = linkCu(tr.kid);
  const doan = doanChu(chu);
  if (nt === 'youtube') {
    // Studio: vào mục Nội dung của kênh
    await tr.den(url);
    await ngu(3000);
    const nd = await tr
      .js(
        `(() => { const a = document.querySelector('a[href*="/videos/upload"], a[href*="/videos"]'); return a ? a.href : ''; })()`,
      )
      .catch(() => '');
    if (nd) await tr.den(nd);
  } else await tr.den(url);
  const bd = Date.now();
  const daThu = new Set();
  const het = bd + ms;
  let taiLai = bd + 20000;
  while (Date.now() < het) {
    if (tr.cdp.ws.readyState !== 1) return '';
    const ds = ((await tr.js(`(() => (${tl.ds}))()`).catch(() => [])) || [])
      .map((x) => ({ h: chuanLink(x.h), t: doanChu(x.t) }))
      .filter((x) => laLinkVideo(x.h) || /\/reel\/\d+|\/video\/\d+/.test(x.h));
    const moi = ds.filter((x) => !cu.has(x.h));
    const khop = doan.length >= 8 ? moi.find((x) => x.t.includes(doan.slice(0, 20))) : null;
    if (khop) return khop.h;
    // Kênh đã có video cũ ghi nhận: video đầu tiên chưa từng thấy là video mới. Kênh mới: chờ khớp chữ, nửa thời gian sau mới lấy video đầu
    // Facebook: danh sách không có chữ chú thích, link chưa thấy có thể là video đăng từ nơi khác: mở từng link kiểm chữ rồi mới nhận
    if (nt === 'facebook' && doan.length >= 8) {
      for (const x of moi.filter((x) => !daThu.has(x.h)).slice(0, 3)) {
        daThu.add(x.h);
        if (await linkDungChu(tr, x.h, doan)) return x.h;
      }
      await tr.den(url).catch(() => {});
      await ngu(2500);
      continue;
    }
    if (moi.length && (cu.size || !doan || Date.now() - bd > ms / 2)) return moi[0].h;
    if (Date.now() > taiLai) {
      taiLai = Date.now() + 20000;
      await tr.js('location.reload()').catch(() => {});
      await ngu(3000);
    }
    await ngu(2500);
  }
  return '';
}
// Đọc lượt xem / tim / bình luận của các video đã đăng (TikTok, Facebook) bằng trình duyệt NGẦM của kênh (đã đăng nhập).
// Nhẹ: chỉ chạy khi kênh rảnh và cửa sổ kênh đang đóng (không đụng cửa sổ khách đang xem / đang đăng), mỗi lượt tối đa 8 video.
const DOC_SO = `(() => {
  const h = document.documentElement.innerHTML;
  const so = (re) => { const m = h.match(re); return m ? Number(m[1]) : null; };
  const chu = (re) => { const m = (document.body.innerText || '').match(re); if (!m) return null; let n = parseFloat(m[1].replace(/\\./g, '').replace(',', '.')); const d = (m[2] || '').toLowerCase(); if (/k|n/.test(d)) n *= 1e3; if (/m|tr/.test(d)) n *= 1e6; if (/b|t[iỷ]/.test(d)) n *= 1e9; return Math.round(n); };
  return {
    luot: so(/"playCount":"?(\\d+)/) ?? so(/"play_count":(\\d+)/) ?? so(/"video_view_count":(\\d+)/) ?? so(/"viewCount":"?(\\d+)/) ?? chu(/([\\d.,]+)\\s*(K|N|M|Tr|triệu|nghìn)?\\s*(lượt xem|views|plays)/i),
    tim: so(/"diggCount":"?(\\d+)/) ?? so(/"reaction_count":\\{"count":(\\d+)/) ?? so(/"likeCount":"?(\\d+)/),
    bl: so(/"commentCount":"?(\\d+)/) ?? so(/"comment_count":\\{"total_count":(\\d+)/) ?? so(/"total_comment_count":(\\d+)/),
  };
})()`;
export async function docLuotXem(kid, links = []) {
  if (!links.length) return {};
  if (CHI_HUY.viec.some((v) => v.kid === kid && ['dang', 'cho'].includes(v.trang_thai))) return {};
  if (DANG_MO.get(kid)?.tien_trinh.exitCode === null || dangMoDangNhap(kid)) return {}; // cửa sổ kênh / cửa sổ đăng nhập đang mở: để lượt sau
  NEN.add(kid);
  const tr = await moTrinhDuyet(kid, 'about:blank', { hien: false }).catch((e) => {
    NEN.delete(kid);
    throw e;
  });
  const kq = {};
  try {
    for (const link of links.slice(0, 8)) {
      if (tr.cdp.ws.readyState !== 1) break;
      if (CHI_HUY.viec.some((v) => v.kid === kid && v.trang_thai === 'dang') || dangMoDangNhap(kid))
        break; // vừa có việc đăng / khách bấm Đăng nhập: nhường ngay
      await tr.den(link).catch(() => {});
      await ngu(4500);
      await tr.js(DUNG_PHAT).catch(() => {});
      const s = await tr.js(DOC_SO).catch(() => null);
      if (s && Number.isFinite(s.luot)) kq[link] = s;
      await ngu(1500);
    }
  } finally {
    NEN.delete(kid);
    tr.cdp.dong();
    await dongNen(kid).catch(() => {});
  }
  return kq;
}

// Bảng cấu hình kênh: đọc danh sách phát THẬT trên kênh YouTube (Studio › Nội dung › Danh sách phát) bằng trình duyệt ngầm của kênh.
// TikTok không có trang liệt kê: danh sách được ghi lại mỗi lần đăng / chạy thử (ô "Thêm vào Danh sách phát").
export async function docDanhSachPhat(kid) {
  const nt = ntCua(kid);
  if (nt !== 'youtube')
    throw new LoiChuotBay(
      'TikTok chỉ đọc được danh sách phát lúc đăng: bấm ▶ Chạy thử 1 lần, phần mềm tự ghi lại danh sách',
    );
  if (!laKenhTrinhDuyet(kid)) throw new LoiChuotBay('Kênh chưa đăng nhập: bấm Đăng nhập trước');
  if (CHI_HUY.viec.some((v) => v.kid === kid && ['dang', 'cho'].includes(v.trang_thai)))
    throw new LoiChuotBay('Kênh đang đăng video: chờ đăng xong rồi bấm lại');
  if (DANG_MO.get(kid)?.tien_trinh.exitCode === null || dangMoDangNhap(kid))
    throw new LoiChuotBay('Cửa sổ của kênh đang mở: đóng cửa sổ đó rồi bấm lại');
  const bm = biMatKenh(kid) || {};
  const dich = (bm.ds_dich || []).find((x) => x.id === bm.dich) || null;
  NEN.add(kid);
  const tr = await moTrinhDuyet(kid, 'about:blank', { hien: false }).catch((e) => {
    NEN.delete(kid);
    throw e;
  });
  try {
    if (dich && !dich.ucid) await chuyenDich(tr, nt, dich); // kênh chọn theo tên (chưa có mã kênh): chuyển sang đúng kênh trước
    await tr.den(
      dich?.ucid
        ? `https://studio.youtube.com/channel/${dich.ucid}/content/playlists`
        : 'https://studio.youtube.com/',
    );
    await ngu(4000);
    const u = await tr.url();
    if (/accounts\.google\.com|\/login/i.test(u))
      throw new LoiChuotBay('YouTube cần đăng nhập lại: bấm Đăng nhập lại');
    if (!dich?.ucid) {
      const m = String(u).match(/\/channel\/(UC[\w-]{20,})/);
      if (!m) throw new LoiChuotBay('Không mở được YouTube Studio của kênh');
      await tr.den(`https://studio.youtube.com/channel/${m[1]}/content/playlists`);
      await ngu(4000);
    }
    const doc = `(() => { const out = []; for (const a of document.querySelectorAll('a[href*="/playlist/"][href$="/edit"]')) { const t = (a.innerText || '').replace(/\\s+/g, ' ').trim(); if (t && !/^\\d+$/.test(t)) out.push(t); } return [...new Set(out)]; })()`;
    const ds = new Set();
    for (let trang = 0; trang < 10; trang++) {
      let moi = [];
      for (let i = 0; i < 16 && !moi.length; i++) {
        moi = (await tr.js(doc).catch(() => [])) || [];
        if (!moi.length) await ngu(700);
      }
      moi.forEach((t) => ds.add(t));
      const tiep = await tr
        .js(
          `(() => { const b = document.querySelector('ytcp-icon-button#navigate-after'); if (!b || b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true') return false; b.click(); return true; })()`,
        )
        .catch(() => false);
      if (!tiep) break;
      await ngu(2500);
    }
    return ghiDsPhat(kid, [...ds]);
  } finally {
    NEN.delete(kid);
    tr.cdp.dong();
    await dongNen(kid).catch(() => {});
  }
}

// Nút "Tìm link" trên viên "Đã đăng" chưa có link: mở trình duyệt của kênh, tìm video vừa đăng
// hien = true (khách bấm viên "Đã đăng" chưa có link): mở HIỆN trang video / thước phim của kênh, tìm ngay trên trang đó, thấy thì mở video; không thấy vẫn để trang mở cho khách xem
export async function timLink(kid, chu = '', { hien = false } = {}) {
  if (CHI_HUY.viec.some((v) => v.kid === kid && v.trang_thai === 'dang'))
    throw new LoiChuotBay('Kênh này đang đăng video khác: chờ đăng xong rồi bấm lại');
  if (dangMoDangNhap(kid))
    throw new LoiChuotBay('Cửa sổ đăng nhập của kênh này đang mở: đăng nhập xong rồi bấm lại');
  const nt = ntCua(kid);
  if (!TRANG_LINK[nt]) throw new LoiChuotBay('Nền tảng này chưa tìm link tự động được');
  const daMo = DANG_MO.get(kid)?.tien_trinh.exitCode === null;
  const tr = await moTrinhDuyet(kid, 'about:blank', { hien });
  try {
    const link = await quetLinkMoi(tr, nt, { chu, ms: hien ? 30000 : 45000 });
    if (link)
      await tr
        .den(link)
        .then(() => tr.js(DUNG_PHAT))
        .catch(() => {});
    return link;
  } finally {
    tr.cdp.dong();
    if (!daMo && !hien) await dongNen(kid).catch(() => {});
  }
}

// TikTok Studio: chọn video, gõ chú thích (TikTok có 1 ô chữ), chờ tải xong, bấm Đăng
async function dangTikTok(
  tr,
  { moTa, file, thu, tuyChon = {}, anhBia = '', sanPham = [], tuDong = null, henLuc = 0 },
) {
  await tr.bao('Chọn video');
  await tr.cho(
    () =>
      `!!document.querySelector('input[type=file][accept*="video"], input[type=file][accept*=".mp4"], input[type=file][accept*=".mov"]')`,
    40000,
    'Không thấy chỗ tải video của TikTok Studio (nền tảng có thể vừa đổi giao diện)',
  );
  await tr.chonFile(
    `return document.querySelector('input[type=file][accept*="video"], input[type=file][accept*=".mp4"], input[type=file][accept*=".mov"]')`,
    file,
  );
  await tr.bao('Đang tải video lên');
  const o = `return document.querySelector('.caption-editor [contenteditable="true"], .public-DraftEditor-content[contenteditable="true"], [data-e2e="caption-input"] [contenteditable="true"]')`;
  await tr.viTri(o, 120000, 'ô chú thích');
  await ngu(1500);
  await tr.bao('Viết chú thích, hashtag');
  // hashtag gõ kèm khoảng trắng để TikTok đóng bảng gợi ý
  await tr.goVaoO(o, 'ô chú thích', moTa.trimEnd().replace(/(#[^\s#]+)(?=\n|$)/g, '$1 '));
  await tr.phim('Escape', 'Escape', 27);
  await tr.bao('Chờ TikTok tải xong video');
  const nutDang = `const b = document.querySelector('button[data-e2e="post_video_button"]') || [...document.querySelectorAll('button')].find((x) => /^(đăng|post|lên lịch|schedule)$/i.test((x.innerText || '').trim()));
    return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && b.getAttribute('data-disabled') !== 'true' ? b : null;`;
  if (!(await tr.js(`!!(() => { ${nutDang} })()`).catch(() => false)))
    await tr.bao('Chờ video tải lên xong');
  await tr.viTri(nutDang, 15 * 60e3, 'nút Đăng (video tải lâu quá)');
  await tr.dongHop();
  if (sanPham.length || tuDong) await ghimSanPhamTikTok(tr, sanPham, tuDong);
  await apTuyChonTikTok(tr, tuyChon);
  if (anhBia)
    await biaTikTok(tr, anhBia).catch((e) =>
      console.log('[chuot bay] TikTok: không đặt được ảnh bìa:', e.message),
    );
  await thoatSuaBiaTikTok(tr);
  await boViTriTikTok(tr);
  if (thu) return { link: '', id: '' };
  const gioHen = henLuc ? await henGioTikTok(tr, henLuc) : null;
  await tr.bao(gioHen ? 'Bấm Lên lịch' : 'Bấm Đăng');
  await tr.bam(nutDang, gioHen ? 'nút Lên lịch' : 'nút Đăng');
  // Sau khi bấm Đăng, TikTok có thể bật hộp hỏi ("Đăng ngay?", "Bật kiểm tra nội dung tự động?"...): xử lý từng hộp,
  // hộp đóng mà vẫn còn ở trang tải lên với nút Đăng sáng thì bấm Đăng lại (tối đa 2 lần)
  const hoiLai = theoChu(
    '[role="dialog"] button, .TUXModal button, div[role="dialog"] div[role="button"], button',
    ['Đăng ngay', 'Post now', 'Vẫn đăng', 'Post anyway', 'Tiếp tục đăng', 'Continue posting'],
  );
  const xong = `/tiktokstudio\\/(content|post)|\\/manage/.test(location.href) || /video (của bạn )?đã được đăng|đã đăng video|your video has been (posted|published)|video published/i.test(document.body.innerText)`;
  const het = Date.now() + 180000;
  let bamLai = 0;
  let daXong = false;
  let lanCuu = Date.now() + 30000;
  while (Date.now() < het) {
    // 30 giây chưa thấy đăng xong: nhờ AI nhìn màn hình (được bấm Đăng ngay / Vẫn đăng)
    if (Date.now() > lanCuu) {
      lanCuu = Date.now() + 40000;
      await tr.aiCuu('đã bấm Đăng video nhưng chưa thấy TikTok báo đăng xong', {
        choDang: true,
      });
    }
    if (await tr.js(`!!(${xong})`).catch(() => false)) {
      daXong = true;
      break;
    }
    await tr.bamNeuCo(hoiLai, 1500);
    await tr.dongHop();
    await ngu(2500);
    if (await tr.js(`!!(${xong})`).catch(() => false)) {
      daXong = true;
      break;
    }
    const conNut = await tr
      .js(
        `(() => { const b = (() => { ${nutDang} })(); return !!b && !document.querySelector('[role="dialog"]'); })()`,
      )
      .catch(() => false);
    if (conNut && bamLai < 2 && /tiktokstudio\/upload/.test(await tr.url())) {
      bamLai++;
      await tr.bao('Bấm Đăng lại sau khi đóng hộp thoại');
      await tr.bam(nutDang, 'nút Đăng');
    }
  }
  if (!daXong)
    throw new LoiChuotBay(
      'Đã bấm Đăng nhưng không thấy TikTok báo đăng xong: vào TikTok Studio kiểm tra',
    );
  // : đăng xong là xong, KHÔNG chờ lấy link (phần mềm tự tìm link sau, lúc rảnh)
  return gioHen
    ? {
        link: '',
        id: '',
        da_hen: true,
        ghi_chu: `Đã tải lên TikTok, TikTok tự công khai lúc ${gioHen.chu}`,
      }
    : { link: '', id: '' };
}

// Ghim sản phẩm (giỏ hàng) vào video TikTok: "Thêm liên kết" > "Sản phẩm" > tìm từng sản phẩm (mã hoặc tên) trong
// Showcase / cửa hàng của tài khoản > tick > Tiếp / Thêm. Chỉ tài khoản đã mở TikTok Shop (người bán) hoặc Showcase
// (tiếp thị liên kết) mới có mục này. Không ghim được thì DỪNG, không đăng (tránh lên video thiếu giỏ hàng).
const KHUNG_HOP = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden'; };
  const chu = (e) => (e.innerText || e.getAttribute('aria-label') || e.placeholder || '').trim();
  // Khung NGOÀI CÙNG đang hiện (bỏ lớp nền mờ; các phần con header / body / footer cũng có chữ "modal" nên lấy khung bao ngoài)
  const ungVien = [...document.querySelectorAll('[role="dialog"], .TUXModal, [class*="odal"], [class*="Drawer"], [class*="drawer"]')].filter((e) => hien(e) && !/mask|overlay|backdrop/i.test(String(e.className)) && e.querySelector('button, input, [role="button"]'));
  const hop = ungVien.filter((e) => !ungVien.some((x) => x !== e && x.contains(e))).pop() || null;`;
const nutTrongHop = (re) =>
  `${KHUNG_HOP} if (!hop) return null; return [...hop.querySelectorAll('button, [role="button"], [role="tab"], [role="radio"], label, div, span')].filter((e) => hien(e) && e.children.length < 4 && ${re}.test(chu(e))).pop() || null;`;
// Dòng sản phẩm khớp mã / tên trong khung đang mở (đã tìm thì lấy dòng đầu); trả về ô tick / nút Thêm của dòng đó
function jsDongSanPham(tuKhoa, ten, coO) {
  return `${KHUNG_HOP} if (!hop) return null; const ma = ${JSON.stringify(String(tuKhoa).toLowerCase())}; const ten = ${JSON.stringify(String(ten).toLowerCase().slice(0, 25))}; const daTim = ${coO ? 'true' : 'false'};
      // Mỗi dòng sản phẩm = khung bao quanh 1 ô tick (hoặc 1 nút Thêm / Chọn) có chữ tên / mã sản phẩm
      const oChon = [...hop.querySelectorAll('input[type="checkbox"], [role="checkbox"], [class*="heckbox"], input[type="radio"], [role="radio"], button, [role="button"]')]
        .filter((e) => (e.matches('input') || hien(e)) && (!e.matches('button, [role="button"]') || /^(thêm|add|chọn|select|\\+)$/i.test(chu(e))));
      const hang = [];
      for (const o of oChon) { let p = o.parentElement; for (let i = 0; i < 6 && p && p !== hop; i++, p = p.parentElement) {
        const t = chu(p); if (t.length > 4 && t.length < 400 && /\\d/.test(t)) { if (!hang.some((h) => h.p === p)) hang.push({ p, o }); break; } } }
      const khop = hang.find(({ p }) => { const t = chu(p).toLowerCase(); return (ma && t.includes(ma)) || (ten && t.includes(ten)); }) || (daTim && hang.length ? hang[0] : null);
      if (!khop) return null;
      const o = khop.o;
      if (o.matches('input') && o.checked) return null; // đã tick rồi
      if (o.getAttribute('aria-checked') === 'true') return null;
      return o.matches('input') && !hien(o) ? (o.closest('label') || o.parentElement) : o;`;
}

// ---------- Tự ghim: AI đã đoán sản phẩm trong video (tu = { ten, tu_khoa, dac_diem }) ----------
// Trong khung chọn sản phẩm đang mở: gõ từng từ khóa, chấm điểm từng dòng theo chữ trùng với tên AI đoán, bấm dòng khớp nhất.
// Giỏ hàng / cửa hàng của mình không có thì chuyển sang tab tìm trên sàn (tiếp thị liên kết / khám phá) rồi tìm lại.
const tachChu = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1);
function diemKhopSP(tenSan, tu) {
  const a = new Set(tachChu(tenSan));
  let tot = 0;
  for (const cum of [tu.ten, ...(tu.tu_khoa || [])]) {
    const b = tachChu(cum);
    if (b.length) tot = Math.max(tot, b.filter((w) => a.has(w)).length / b.length);
  }
  return tot;
}
// Khung sản phẩm chưa mở thì KHÔNG quét cả trang (16/12/2026: từng lấy nhầm nút Bây giờ / Lên lịch của trang đăng làm "5 dòng sản phẩm")
const JS_HANG = `${KHUNG_HOP} const goc = hop;
  const oChon = !goc ? [] : [...goc.querySelectorAll('input[type="checkbox"], [role="checkbox"], [class*="heckbox"], input[type="radio"], [role="radio"], button, [role="button"]')]
    .filter((e) => (e.matches('input') || hien(e)) && (!e.matches('button, [role="button"]') || /^(thêm|add|chọn|select|\\+|thêm vào|add to)$/i.test(chu(e))));
  const hang = [];
  for (const o of oChon) { let p = o.parentElement; for (let i = 0; i < 6 && p && p !== goc; i++, p = p.parentElement) {
    const t = chu(p); if (t.length > 8 && t.length < 500 && /\\d/.test(t)) { if (!hang.some((h) => h.p === p)) hang.push({ p, o }); break; } } }
  window.__ldhHang = hang;`;
// Đọc các dòng sản phẩm đang hiện trong khung chọn sản phẩm (tên, mã, giá, tồn kho, trạng thái) rồi lưu vào kho sản phẩm của kênh
const JS_DOC_SP = `${JS_HANG}
  // Bảng (TikTok: Tên sản phẩm | ID | Giá | Lượng hàng trong kho | Trạng thái): đọc theo từng dòng bảng, mỗi ô 1 cột
  const dongBang = hop ? [...hop.querySelectorAll('tr, [role="row"]')].filter((r) => /\\d{8,22}/.test(r.innerText || '') && r.querySelectorAll('td, [role="cell"], [role="gridcell"]').length >= 3) : [];
  if (dongBang.length) return dongBang.map((r) => { const o = [...r.querySelectorAll('td, [role="cell"], [role="gridcell"]')].map((c) => (c.innerText || '').trim());
    const iId = o.findIndex((s) => /^\\d{8,22}$/.test(s)); const id = iId >= 0 ? o[iId] : ((r.innerText || '').match(/\\d{8,22}/) || [])[0];
    const ten = (o.find((s) => s.length > 6 && !/^\\d+$/.test(s) && !/[₫đ]\\s*$/.test(s)) || '').split(/\\n+/)[0].trim();
    const iGia = o.findIndex((s) => /\\d[\\d.,]*\\s*(₫|đ(?![a-zà-ỹ]))/i.test(s)); const gia = iGia >= 0 ? Number((o[iGia].match(/(\\d[\\d.,]*)\\s*(?:₫|đ(?![a-zà-ỹ]))/i) || [])[1].replace(/[.,]/g, '')) || 0 : 0;
    const ton = iGia >= 0 && /^\\d+$/.test(o[iGia + 1] || '') ? Number(o[iGia + 1]) : null;
    const trang_thai = o.find((s) => /^(đang hoạt động|không khả dụng|hết hàng|active|inactive|unavailable|out of stock)$/i.test(s)) || '';
    return { id, ten, gia, ton, trang_thai, anh: r.querySelector('img')?.src || '' }; }).filter((x) => x.id && x.ten);
  return hang.map((h) => { const t = (h.p.innerText || '').trim(); const dong = t.split(/\\n+/).map((s) => s.trim()).filter(Boolean);
    const id = (t.match(/(?:^|\\D)(\\d{8,22})(?:\\D|$)/) || [])[1] || '';
    const ten = dong.find((s) => s.length > 6 && !/^[\\d.,\\s₫đ%]+$/.test(s) && !/^(cửa hàng của bạn|your shop|đang hoạt động|không khả dụng|active|inactive)$/i.test(s) && !s.includes(id)) || '';
    const gia = Number(((t.match(/(\\d[\\d.,]*)\\s*(?:₫|đ(?![a-zà-ỹ]))/i) || [])[1] || '').replace(/[.,]/g, '')) || 0;
    const iGia = dong.findIndex((s) => /\\d[\\d.,]*\\s*(₫|đ(?![a-zà-ỹ]))/i.test(s));
    const ton = iGia >= 0 && /^\\d+$/.test(dong[iGia + 1] || '') ? Number(dong[iGia + 1]) : null;
    const trang_thai = dong.find((s) => /^(đang hoạt động|không khả dụng|hết hàng|active|inactive|unavailable|out of stock)$/i.test(s)) || '';
    const anh = h.p.querySelector('img')?.src || '';
    return { id, ten, gia, ton, trang_thai, anh }; }).filter((x) => x.id && x.ten);`;
async function luuSpKhung(tr) {
  if (!tr.kid) return;
  try {
    const ds = await tr.js(`(() => { ${JS_DOC_SP} })()`);
    if (process.env.LDH_CB_DO || !ds?.length)
      fs.writeFileSync(
        path.join(THU_MUC, 'do-san-pham-khung.txt'),
        String(
          await tr
            .js(
              `(() => { ${KHUNG_HOP} return hop ? hop.outerHTML.replace(/src="[^"]*"/g, '').replace(/<svg[\\s\\S]*?<\\/svg>/g, '').slice(0, 12000) : 'KHONG CO HOP'; })()`,
            )
            .catch((e) => String(e)),
        ),
      );
    const n = KHO.gop(tr.kid, ds);
    if (n) console.log(`[chuot bay] lưu ${n} sản phẩm vào kho của kênh ${tr.kid}`);
  } catch {
    /* không đọc được thì thôi, không ảnh hưởng việc đăng */
  }
} // Từ khóa gõ vào ô tìm: NGẮN trước (anh Huy 16/12/2026: "tìm từ khóa càng ít càng dễ ra"). Cụm 2 chữ gặp nhiều nhất
// trong tên + các từ khóa AI đưa (vd "xe rùa", "động cơ") rồi mới tới từ khóa dài. Tối đa 5 lượt gõ.
function tuTimNgan(tu) {
  const ds = [tu.ten, ...(tu.tu_khoa || [])]
    .map((s) =>
      String(s || '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
  const BO = new Set([
    'cho',
    'của',
    'và',
    'loại',
    'bộ',
    'cái',
    'chiếc',
    'các',
    'những',
    'dùng',
    'có',
    'với',
    'chạy',
    'mới',
    'giá',
    'rẻ',
    'tốt',
  ]);
  const dem = new Map();
  for (const s of ds) {
    const w = s.split(' ');
    const cum = new Set();
    for (let i = 0; i + 1 < w.length; i++)
      if (!BO.has(w[i]) && !BO.has(w[i + 1])) cum.add(w[i] + ' ' + w[i + 1]);
    for (const c of cum) dem.set(c, (dem.get(c) || 0) + 1);
  }
  const ngan = [...dem.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([c]) => c)
    .slice(0, 3);
  const dai = [...(tu.tu_khoa || [])]
    .map((s) => String(s).trim())
    .filter(Boolean)
    .sort((a, b) => a.length - b.length);
  return [...new Set([...ngan, ...dai])].slice(0, 5);
}
async function chonTuDongTrongKhung(tr, tu, tenNT) {
  // Chỉ ô tìm TRONG khung chọn sản phẩm (16/12/2026: khung chưa mở thì từng lấy nhầm ô "Tìm kiếm vị trí" của trang đăng và gõ tên sản phẩm vào đó)
  const oTim = `${KHUNG_HOP} if (!hop) return null; return [...hop.querySelectorAll('input[type="search"], input[placeholder*="ìm"], input[placeholder*="earch"], input[placeholder*="ID"], input[placeholder*="sản phẩm"], input[placeholder*="tên"]')].filter((e) => !/vị trí|vi tri|location|địa điểm|place/i.test((e.placeholder || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.closest('[class*=\"ocation\"], [data-e2e*=\"location\"], [class*=\"poi\"]') ? 'location' : '')))[0] || null;`;
  const timMotLuot = async () => {
    for (const kw of tuTimNgan(tu)) {
      const coO = await tr.js(`!!(() => { ${oTim} })()`).catch(() => false);
      if (coO) {
        await tr.bao(`Tự tìm sản phẩm: ${kw}`);
        await tr.goVaoO(oTim, 'ô tìm sản phẩm', kw, { xuongDong: false });
        await tr.phim('Enter', 'Enter', 13);
        await ngu(1200);
        await tr.bamNeuCo(nutTrongHop('/^(áp dụng|tìm|tìm kiếm|search|apply)$/i'), 1500); // Shopee: gõ xong phải bấm "Áp dụng"
        await ngu(2000);
        await luuSpKhung(tr);
      }
      const ds = await tr
        .js(
          `(() => { ${JS_HANG} return hang.map((h) => (h.p.innerText || '').trim().slice(0, 300)); })()`,
        )
        .catch(() => []);
      let tot = null;
      ds.forEach((t, i) => {
        const d = diemKhopSP(t, tu);
        if (d >= 0.5 && (!tot || d > tot.d)) tot = { d, i, t };
      });
      if (!ds.length && process.env.LDH_CB_DO) {
        const soi = await tr
          .js(
            `(() => { ${KHUNG_HOP} const ung = [...document.querySelectorAll('[role="dialog"], .TUXModal, [class*="odal"], [class*="Drawer"], [class*="drawer"]')].map((e) => (hien(e) ? 'HIEN ' : 'an ') + String(e.className).slice(0, 90));
          return 'UNG VIEN:\\n' + ung.join('\\n') + '\\n\\nHOP:\\n' + (hop ? hop.outerHTML.replace(/src="[^"]*"/g, '').replace(/<svg[\\s\\S]*?<\\/svg>/g, '').slice(0, 9000) : 'KHÔNG CÓ'); })()`,
          )
          .catch((e) => String(e));
        fs.writeFileSync(path.join(THU_MUC, `do-${tenNT.toLowerCase()}-hop.txt`), String(soi));
      }
      console.log(
        `[chuot bay] ${tenNT} tự ghim "${kw}": ${ds.length} dòng, khớp nhất ${tot ? Math.round(tot.d * 100) + '% ' + tot.t.split('\n')[0].slice(0, 50) : 'không có'}`,
      );
      if (tot) {
        const bam = `${JS_HANG} const h = hang[${tot.i}]; if (!h) return null; const o = h.o; if ((o.matches('input') && o.checked) || o.getAttribute('aria-checked') === 'true') return null;
          return o.matches('input') && !hien(o) ? (o.closest('label') || o.parentElement) : o;`;
        await tr.bam(bam, 'sản phẩm khớp nhất');
        await ngu(900);
        return tot.t.split('\n')[0].slice(0, 80);
      }
      if (!coO) break; // không có ô tìm: đã xem hết danh sách đang hiện
    }
    return '';
  };
  let ten = await timMotLuot();
  if (ten) return ten;
  // Không có trong giỏ hàng / cửa hàng của mình: sang tab tìm trên sàn
  const tabSan = nutTrongHop(
    '/^(tìm sản phẩm|khám phá|thị trường|marketplace|tiếp thị liên kết|affiliate|sản phẩm liên kết|sản phẩm tiếp thị|tất cả sản phẩm|explore|find products?|sàn)$/i',
  );
  if (await tr.bamNeuCo(tabSan, 4000)) {
    await tr.bao(`${tenNT}: giỏ hàng chưa có, tìm trên sàn`);
    await ngu(2000);
    await doTrang(tr, `${tenNT.toLowerCase()}-tim-tren-san`);
    ten = await timMotLuot();
    if (ten) return ten + ' (lấy trên sàn)';
  }
  return '';
}

// Đóng hết các khung "Thêm liên kết / sản phẩm" còn mở (TikTok: Esc không đóng TUXModal, phải bấm Hủy từng lớp)
async function dongHopSanPham(tr) {
  for (let i = 0; i < 4; i++) {
    if (!(await tr.js(`!!(() => { ${KHUNG_HOP} return hop; })()`).catch(() => false))) return;
    if (!(await tr.bamNeuCo(nutTrongHop('/^(hủy|hủy bỏ|cancel|đóng|close)$/i'), 1500)))
      await tr.phim('Escape', 'Escape', 27);
    await ngu(800);
  }
}
async function ghimSanPhamTikTok(tr, ds, tu = null) {
  // Tự ghim không được thì đăng không ghim (chỉ báo), chọn tay mà không ghim được thì DỪNG
  const tuDong = !ds.length && tu ? tu : null;
  await tr.bao(
    tuDong
      ? `Tự ghim sản phẩm AI thấy trong video: ${tuDong.ten}`
      : `Ghim ${ds.length} sản phẩm vào video`,
  );
  await doTrang(tr, 'tiktok-lien-ket');
  // Nút mở khung thêm liên kết / sản phẩm (nằm dưới ô chú thích)
  const moKhung = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
    const chu = (e) => (e.innerText || e.getAttribute('aria-label') || '').trim();
    const nut = [...document.querySelectorAll('button, [role="button"], div[class*="utton"], span, div')].filter((e) => hien(e) && e.children.length < 4);
    // 16/12/2026 giao diện mới: tiêu đề "Thêm liên kết" + nút "+ Thêm" bên dưới. Tìm NÚT dưới tiêu đề trước;
    // trước đây khớp chữ tiêu đề rồi bấm giữa dải tiêu đề (không phải nút) nên khung sản phẩm không mở
    const nhan = [...document.querySelectorAll('span, div, p, h3, h4, label')].filter((e) => hien(e) && e.children.length < 3 && /^(liên kết|thêm liên kết|link|add link|sản phẩm|products?)$/i.test(chu(e)));
    for (const n of nhan) { let p = n; for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
      const b = [...p.querySelectorAll('button, [role="button"]')].find((x) => hien(x) && /^(\\+|\\+?\\s*thêm|\\+?\\s*add)$/i.test(chu(x)));
      if (b) return b; } }
    const thang = nut.filter((e) => e.matches('button, [role="button"]') || e.closest('button, [role="button"]')).find((e) => /^\\+?\\s*(thêm liên kết|add link|thêm sản phẩm|add products?|liên kết sản phẩm|product link)$/i.test(chu(e)));
    return thang ? (thang.closest('button, [role="button"]') || thang) : null;`;
  try {
    await tr.viTri(moKhung, 15000, 'mục "Thêm liên kết" (sản phẩm)');
  } catch {
    if (tuDong) {
      await tr.bao('⚠ Tài khoản chưa có mục Sản phẩm (TikTok Shop / Showcase): đăng không ghim');
      return;
    }
    throw new LoiChuotBay(
      'TikTok: không thấy mục "Thêm liên kết / Sản phẩm" ở trang đăng. Tài khoản này cần mở TikTok Shop (người bán) hoặc Showcase (tiếp thị liên kết) mới ghim được sản phẩm. Video CHƯA đăng: bỏ ghim sản phẩm rồi đăng lại, hoặc mở TikTok Shop trước',
    );
  }
  await tr.bam(moKhung, 'nút Thêm liên kết');
  await ngu(1500);
  // Hộp "Loại liên kết": ô chọn đã để sẵn "Sản phẩm" thì bấm Tiếp luôn (16/12/2026: bấm vào ô chọn làm xổ menu rồi kẹt, phải nhờ AI gỡ);
  // loại khác thì mới mở ô chọn, chọn Sản phẩm rồi Tiếp
  const daLaSp = await tr
    .js(
      `(() => { ${KHUNG_HOP} return !!hop && /loại liên kết|link type/i.test(hop.innerText || '') && /(^|\n)\s*(sản phẩm|products?)\s*(\n|$)/i.test(hop.innerText || ''); })()`,
    )
    .catch(() => false);
  if (daLaSp) {
    await tr.bamNeuCo(nutTrongHop('/^(tiếp|tiếp theo|next)$/i'), 4000);
    await ngu(1500);
  } else if (
    await tr.bamNeuCo(nutTrongHop('/^(sản phẩm|products?|tiktok shop|giỏ hàng)$/i'), 4000)
  ) {
    await ngu(700);
    await tr.bamNeuCo(
      `return [...document.querySelectorAll('[class*="menuContainer"] [role="option"], [class*="menuContainer"] li, [role="listbox"] [role="option"]')].find((e) => /^(sản phẩm|products?)$/i.test((e.innerText || '').trim())) || null`,
      1500,
    );
    await ngu(500);
    await tr.bamNeuCo(nutTrongHop('/^(tiếp|tiếp theo|next)$/i'), 4000);
    await ngu(1500);
  }
  await doTrang(tr, 'tiktok-chon-san-pham');
  await luuSpKhung(tr); // danh sách đầu (trang 1 của Showcase / cửa hàng)
  const daChon = [];
  if (tuDong) {
    const ten = await chonTuDongTrongKhung(tr, tuDong, 'TikTok');
    if (!ten) {
      await dongHopSanPham(tr);
      await tr.bao(`⚠ Không tìm thấy sản phẩm khớp "${tuDong.ten}": đăng không ghim`);
      return;
    }
    daChon.push(ten);
  }
  for (const sp of ds) {
    const tuKhoa = String(sp.id || '').trim();
    const ten = String(sp.ten || '').trim();
    await tr.bao(`Tìm sản phẩm: ${ten || tuKhoa}`);
    const oTim = `${KHUNG_HOP} if (!hop) return null; return [...hop.querySelectorAll('input[type="search"], input[placeholder*="ìm"], input[placeholder*="earch"], input[placeholder*="ID"], input[placeholder*="sản phẩm"]')].filter((e) => !/vị trí|vi tri|location|địa điểm|place/i.test((e.placeholder || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.closest('[class*=\"ocation\"], [data-e2e*=\"location\"], [class*=\"poi\"]') ? 'location' : '')))[0] || null;`;
    const coO = await tr.js(`!!(() => { ${oTim} })()`).catch(() => false);
    if (coO) {
      await tr.goVaoO(oTim, 'ô tìm sản phẩm', tuKhoa, { xuongDong: false });
      await tr.phim('Enter', 'Enter', 13);
      await ngu(2500);
      await luuSpKhung(tr);
    }
    const dong = jsDongSanPham(tuKhoa, ten, coO);
    try {
      await tr.viTri(dong, 12000, `sản phẩm "${ten || tuKhoa}" trong danh sách`);
      await tr.bam(dong, `sản phẩm ${ten || tuKhoa}`);
      daChon.push(ten || tuKhoa);
      await ngu(800);
    } catch {
      throw new LoiChuotBay(
        `TikTok: không tìm thấy sản phẩm "${ten || tuKhoa}" trong Showcase / cửa hàng của tài khoản. Kiểm tra mã sản phẩm (hoặc thêm sản phẩm vào Showcase) rồi đăng lại. Video CHƯA đăng`,
      );
    }
  }
  // Tiếp / Thêm / Xác nhận cho tới khi khung đóng (TikTok có thể hỏi thêm tên hiển thị của sản phẩm)
  for (let i = 0; i < 4; i++) {
    const conHop = await tr.js(`!!(() => { ${KHUNG_HOP} return hop; })()`).catch(() => false);
    if (!conHop) break;
    if (
      !(await tr.bamNeuCo(
        nutTrongHop('/^(tiếp|tiếp theo|next|thêm|add|xác nhận|confirm|lưu|save|xong|done)$/i'),
        5000,
      ))
    )
      break;
    await ngu(1500);
  }
  const conMo = await tr.js(`!!(() => { ${KHUNG_HOP} return hop; })()`).catch(() => false);
  if (conMo) {
    await dongHopSanPham(tr);
    if (tuDong) {
      await tr.bao('⚠ Chưa gắn xong sản phẩm tự chọn: đăng không ghim');
      return;
    }
    throw new LoiChuotBay(
      'TikTok: chưa gắn xong sản phẩm (khung chọn sản phẩm không đóng). Video CHƯA đăng: thử lại hoặc bỏ ghim sản phẩm',
    );
  }
  const thay = await tr
    .js(
      `(() => { const t = document.body.innerText.toLowerCase(); return ${JSON.stringify(
        ds.map((x) => [
          String(x.id).toLowerCase(),
          String(x.ten || '')
            .toLowerCase()
            .slice(0, 20),
        ]),
      )}.filter(([a, b]) => (a && t.includes(a)) || (b && t.includes(b))).length; })()`,
    )
    .catch(() => -1);
  console.log(
    `[chuot bay] TikTok: đã ghim ${daChon.join(', ')} (thấy trên trang ${thay}/${ds.length})`,
  );
  await tr.bao(`✓ Đã ghim ${daChon.length} sản phẩm`);
}

// 📍 Không bao giờ gắn vị trí (anh Huy 16/12/2026: "bỏ vị trí"): ô Vị trí có chữ / đang xổ danh sách thì đóng và xóa trống
async function boViTriTikTok(tr) {
  const oVt = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
    return [...document.querySelectorAll('input')].filter(hien).find((e) => /vị trí|location|địa điểm/i.test((e.placeholder || '') + ' ' + (e.getAttribute('aria-label') || '')) || e.closest('[class*="ocation"], [data-e2e*="location"]')) || null;`;
  const coChu = await tr
    .js(`(() => { const e = (() => { ${oVt} })(); return e ? e.value || '' : ''; })()`)
    .catch(() => '');
  if (!coChu) return;
  console.log(
    '[chuot bay] TikTok: ô Vị trí đang có chữ "' +
      String(coChu).slice(0, 40) +
      '": xóa trống, không gắn vị trí',
  );
  await tr.phim('Escape', 'Escape', 27);
  await tr
    .js(
      `(() => { const e = (() => { ${oVt} })(); if (!e) return; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); e.blur(); })()`,
    )
    .catch(() => {});
  await ngu(500);
  await tr.phim('Escape', 'Escape', 27);
}
// Lỡ vào trình sửa ảnh bìa (Nhãn dán / Văn bản / sticker): bấm Hủy (hoặc Lưu nếu không có Hủy), cuối cùng Esc, để về trang đăng
const JS_SUA_BIA = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  const k = [...document.querySelectorAll('[role="dialog"], .TUXModal, [class*="odal"], [class*="Dialog"]')].filter(hien).find((e) => /ảnh bìa|edit cover|select cover|nhãn dán|sticker/i.test(e.innerText || ''));`;
async function thoatSuaBiaTikTok(tr) {
  for (let i = 0; i < 3; i++) {
    if (!(await tr.js(`!!(() => { ${JS_SUA_BIA} return k; })()`).catch(() => false))) return;
    console.log('[chuot bay] TikTok: còn mở trình sửa ảnh bìa: thoát ra trang đăng');
    const nut = (re) =>
      `${JS_SUA_BIA} if (!k) return null; return [...k.querySelectorAll('button, [role="button"]')].filter(hien).find((e) => ${re}.test((e.innerText || e.getAttribute('aria-label') || '').trim())) || null;`;
    if (!(await tr.bamNeuCo(nut('/^(hủy|hủy bỏ|cancel|đóng|close)$/i'), 1500)))
      if (!(await tr.bamNeuCo(nut('/^(lưu|save|xác nhận|confirm|xong|done)$/i'), 1500)))
        await tr.phim('Escape', 'Escape', 27);
    await ngu(1200);
  }
}
// Ảnh bìa TikTok: "Sửa ảnh bìa" > khung "Chỉnh sửa ảnh bìa" > tab "Tải lên" > ô ảnh > "Lưu".
// Chỉ tìm nút TRONG khung ảnh bìa (thanh bên trái TikTok cũng có nút "Tải lên"). Lỗi thì giữ ảnh bìa TikTok tự chọn.
async function biaTikTok(tr, anh) {
  await tr.bao('Đặt ảnh bìa');
  if (
    !(await tr.bamNeuCo(
      theoChu('div[role="button"], button, span, div', [
        'Sửa ảnh bìa',
        'Chỉnh sửa ảnh bìa',
        'Edit cover',
        'Select cover',
      ]),
      4000,
    ))
  )
    throw new Error('không thấy nút Sửa ảnh bìa');
  await ngu(1500);
  await doTrang(tr, 'tiktok-bia');
  const khung = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
    const k = [...document.querySelectorAll('[role="dialog"], [class*="odal"], [class*="Dialog"]')].filter(hien).find((e) => /chỉnh sửa ảnh bìa|edit cover|ảnh bìa/i.test(e.innerText || ''));`;
  const trongKhung = (chu) =>
    `${khung} if (!k) return null; return [...k.querySelectorAll('button, [role="tab"], [role="button"], div, span')].filter(hien).find((e) => e.children.length < 3 && /^(${chu})$/i.test((e.innerText || '').trim())) || null;`;
  if (!(await tr.js(`!!(() => { ${khung} return k; })()`).catch(() => false)))
    throw new Error('không mở được khung ảnh bìa');
  await tr.bamNeuCo(trongKhung('tải lên|upload'), 3000);
  await ngu(800);
  await tr.chonFile(
    `${khung} return (k || document).querySelector('input[type="file"][accept*="image"]')`,
    anh,
  );
  await ngu(3500);
  if (!(await tr.bamNeuCo(trongKhung('lưu|xác nhận|save|confirm|xong|done'), 8000))) {
    await tr.bamNeuCo(trongKhung('hủy|cancel'), 2000);
    throw new Error('không bấm được Lưu ảnh bìa');
  }
  await ngu(1500);
}

// Tùy chọn TikTok: ai được xem, bình luận, Duet, Stitch, tiết lộ quảng cáo, nhãn nội dung AI
async function doTrang(tr, ten) {
  if (!process.env.LDH_CB_DO) return;
  const ds = await tr
    .js(
      `(() => { const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
    const chu = (e) => (e.innerText || e.getAttribute('aria-label') || e.value || '').trim().replace(/\\s+/g, ' ').slice(0, 80);
    const nhan = (e) => { for (let p = e.parentElement, i = 0; p && i < 7; p = p.parentElement, i++) { const s = chu(p); if (s && s.length < 160) return s; } return ''; };
    return [...document.querySelectorAll('[role="switch"], input[type="checkbox"], input[type="radio"], [role="combobox"], [aria-haspopup], select, button, [role="button"], [role="tab"], input[type="file"]')]
      .map((e) => ({ the: e.tagName.toLowerCase(), role: e.getAttribute('role') || e.type || '', lop: String(e.className || '').slice(0, 60), hien: hien(e), chu: chu(e), nhan: nhan(e), check: e.getAttribute('aria-checked') ?? (e.checked ?? null), accept: e.accept || '' })); })()`,
    )
    .catch((e) => String(e));
  const chuTrang = await tr.js(`document.body.innerText.slice(0, 6000)`).catch(() => '');
  fs.writeFileSync(path.join(THU_MUC, `do-${ten}.txt`), String(chuTrang));
  fs.writeFileSync(path.join(THU_MUC, `do-${ten}.json`), JSON.stringify(ds, null, 1));
  console.log('[do trang] ghi', path.join(THU_MUC, `do-${ten}.json`));
}

async function apTuyChonTikTok(tr, tc) {
  await doTrang(tr, 'tiktok-truoc');
  if (!tc || !Object.keys(tc).length) return;
  await tr.bao('Đặt tùy chọn đăng');
  // Một số tùy chọn nằm trong "Hiển thị thêm / Cài đặt nâng cao"
  await tr.bamNeuCo(
    theoChu('div[role="button"], button, span, div, p, a', [
      'Hiển thị thêm',
      'Show more',
      'Cài đặt nâng cao',
      'Advanced settings',
    ]),
    2500,
  );
  await ngu(800);
  await doTrang(tr, 'tiktok-mo-rong');
  const quyen =
    {
      'moi-nguoi': '/^(mọi người|everyone|công khai|public)$/i',
      'ban-be': '/^(bạn bè|friends)$/i',
      'chi-minh-toi': '/^(chỉ mình tôi|chỉ bạn|chỉ mình bạn|only (me|you)|riêng tư|private)$/i',
    }[tc.quyen] || '';
  const ghi = [];
  if (quyen) {
    const kq = await tr
      .chonO(
        '/^(người có thể nhìn thấy bài đăng này|ai có thể xem video này|who can (watch|view) this (video|post)|quyền riêng tư)/i',
        quyen,
      )
      .catch(() => null);
    if (!kq && tc.quyen !== 'moi-nguoi')
      throw new LoiChuotBay(
        'Không đặt được "Ai có thể xem video này" trên TikTok (nền tảng có thể vừa đổi giao diện): video chưa đăng để tránh lộ video',
      );
    if (kq === null) ghi.push('quyền xem');
  }
  // TikTok Studio (bản Việt 2026): Duet và Stitch gộp thành 1 ô "Sử dụng lại nội dung"
  const cong = [
    ['binh_luan', '/^(bình luận|cho phép bình luận|comments?|allow comments?)$/i', tc.binh_luan],
    [
      'tai_su_dung',
      '/^(sử dụng lại nội dung|duet|stitch|ghép nối|reuse of content|allow reuse)/i',
      typeof tc.duet === 'boolean' || typeof tc.stitch === 'boolean'
        ? Boolean(tc.duet || tc.stitch)
        : undefined,
    ],
    ['tai_ve', '/^(cho phép tải (video )?(xuống|về)|allow (video )?downloads?)/i', tc.tai_ve],
    [
      'quang_cao',
      '/^(khai báo nội dung bài đăng|tiết lộ nội dung bài đăng|công khai nội dung quảng cáo|content disclosure|disclose (post )?content)/i',
      tc.quang_cao || tc.thuong_hieu || tc.doi_tac ? true : tc.quang_cao,
    ],
    // Hai ô con chỉ hiện sau khi bật "Khai báo nội dung bài đăng"
    ['thuong_hieu', '/^(thương hiệu của bạn|your brand)/i', tc.thuong_hieu],
    ['doi_tac', '/^(nội dung đối tác thương hiệu|branded content)/i', tc.doi_tac],
    [
      'ai',
      '/(nội dung (do|được tạo bằng|tạo bởi) ai|ai-generated content|nhãn nội dung ai)/i',
      tc.ai,
    ],
    //  (soi TikTok Studio 11/12/2026): "Kiểm soát khán giả" (chỉ 18+), "Nội dung tải lên chất lượng cao", "Kiểm tra bản quyền nhạc"
    ['tuoi_18', '/^(kiểm soát khán giả|audience controls?)/i', tc.tuoi_18],
    ['hd', '/^(nội dung tải lên chất lượng cao|high[- ]quality uploads?)/i', tc.hd],
    ['kiem_nhac', '/^(kiểm tra bản quyền nhạc|music copyright check)/i', tc.kiem_nhac],
  ];
  for (const [k, nhan, muon] of cong) {
    if (typeof muon !== 'boolean') continue;
    const kq = await tr.datCongTac(nhan, muon).catch(() => null);
    if (kq !== true) ghi.push(k);
  }
  if (ghi.length)
    console.log(`[chuot bay] TikTok: không đặt được ${ghi.join(', ')} (giữ mặc định của TikTok)`);
  // Danh sách phát (TikTok Studio: "Thêm vào Danh sách phát", chỉ tài khoản đủ điều kiện mới có; soi thật 17/12/2026)
  const hop = `[data-e2e="video_playlist_container"]`;
  const coHop = await tr
    .js(`!!document.querySelector('${hop} button[role="combobox"]')`)
    .catch(() => false);
  if (coHop) {
    await tr.bam(
      `return document.querySelector('${hop} button[role="combobox"]')`,
      'ô "Thêm vào Danh sách phát"',
    );
    await ngu(1000);
    const ds =
      (await tr
        .js(
          `[...document.querySelectorAll('li.playlist .playlist-text, li.playlist')].map((e) => (e.innerText || '').replace(/\\s+/g, ' ').trim()).filter(Boolean)`,
        )
        .catch(() => [])) || [];
    if (ds.length) ghiDsPhat(tr.kid, ds);
    const muon = chuanTen(tc.danh_sach);
    const li = `const muon = ${JSON.stringify(muon)}; const ch = (s) => String(s || '').normalize('NFC').replace(/\\s+/g, ' ').trim().toLowerCase();
      const ds = [...document.querySelectorAll('li.playlist')]; return ds.find((x) => ch(x.innerText) === muon) || ds.find((x) => muon && ch(x.innerText).startsWith(muon)) || null;`;
    if (tc.danh_sach && (await tr.js(`!!(() => { ${li} })()`).catch(() => false))) {
      await tr.bao(`Thêm vào danh sách phát: ${tc.danh_sach}`);
      await tr.bam(li, `danh sách phát "${tc.danh_sach}"`);
      await ngu(800);
      const chon = String(
        await tr
          .js(`(document.querySelector('${hop} button[role="combobox"]')?.innerText || '').trim()`)
          .catch(() => ''),
      );
      console.log('[chuot bay] TikTok: danh sách phát đang chọn:', chon);
      if (!chon || /^chọn$/i.test(chon))
        await tr.bao(`⚠ Không chọn được danh sách phát "${tc.danh_sach}": bỏ qua`);
    } else {
      // Đóng bảng chọn (bấm lại ô), không chọn gì
      if (
        await tr
          .js(
            `document.querySelector('${hop} button[role="combobox"]')?.getAttribute('aria-expanded') === 'true'`,
          )
          .catch(() => false)
      ) {
        await tr.bam(
          `return document.querySelector('${hop} button[role="combobox"]')`,
          'ô "Thêm vào Danh sách phát"',
        );
        await ngu(500);
      }
      if (tc.danh_sach) {
        console.log(
          `[chuot bay] TikTok: không có danh sách phát "${tc.danh_sach}" (có: ${ds.join(', ')})`,
        );
        await tr.bao(`⚠ Kênh không có danh sách phát "${tc.danh_sach}": bỏ qua`);
      }
    }
  } else if (tc.danh_sach) {
    console.log('[chuot bay] TikTok: tài khoản chưa có ô "Thêm vào Danh sách phát"');
    await tr.bao('⚠ Tài khoản TikTok này chưa có Danh sách phát: bỏ qua');
  }
}

// Bảng gợi ý hashtag / @ của YouTube Studio đang mở (thấy được)
const YT_CO_GOI_Y = `(() => { const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 20; };
  return [...document.querySelectorAll('ytcp-social-suggestions-textbox tp-yt-iron-dropdown, ytcp-social-suggestion-input tp-yt-iron-dropdown, #suggestions-dropdown, ytcp-text-menu')].some((e) => e.getAttribute('aria-hidden') !== 'true' && getComputedStyle(e).display !== 'none' && hien(e)); })()`;
// Nút mở lại video đang nháp (hộp tải lên lỡ bị đóng)
const YT_SUA_NHAP = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  return [...document.querySelectorAll('ytcp-button, button, a, tp-yt-paper-button')].find((e) => hien(e) && /^(chỉnh sửa bản nháp|edit draft)$/i.test((e.innerText || '').trim())) || null;`;
// Gõ vào ô của YouTube Studio: xóa chữ cũ (tên tệp / "Dùng lại thông tin") rồi gõ, xong đọc lại kiểm tra.
// Không được thì cách 2: đặt con trỏ bằng JS rồi gõ. Vẫn không được thì báo lỗi rõ ràng, không đứng im (lỗi 13/12/2026).
async function oYouTube(tr, tim, ten, chu, { xuongDong = true } = {}) {
  const chuan = (s) =>
    String(s || '')
      .replace(/\s+/g, ' ')
      .trim();
  const muon = chuan(chu);
  const doc = () =>
    tr
      .js(`(() => { const o = (() => { ${tim} })(); return o ? o.innerText : null; })()`)
      .catch(() => null);
  const dung = async () => {
    const c = chuan(await doc());
    return !muon
      ? !c
      : c === muon ||
          (c.length >= muon.length * 0.9 &&
            c.length <= muon.length + 5 &&
            c.startsWith(muon.slice(0, 30)));
  };
  // Mỗi lần thử có giới hạn: 20 giây + thời gian gõ (anh Huy 13/12/2026: hết giờ thử lại 1 lần, vẫn hỏng thì báo lỗi)
  const gioiHan = 20000 + Array.from(String(chu || '')).length * (kieuAi() ? 40 : 260);
  const thu = async (viec) => {
    let hen;
    try {
      await Promise.race([
        viec(),
        new Promise((_, hong) => {
          hen = setTimeout(
            () => hong(new Error(`quá ${Math.round(gioiHan / 1000)} giây`)),
            gioiHan,
          );
        }),
      ]);
      return '';
    } catch (e) {
      return e.message;
    } finally {
      clearTimeout(hen);
      tr.tkGo = (tr.tkGo || 0) + 1; /* việc còn chạy ngầm thì dừng gõ */
    }
  };
  // Lần 0 (14/12/2026): đặt con trỏ bằng JS rồi gõ luôn, không bấm chuột. Hộp tải lên YouTube có dải "Chi tiết · Dùng lại thông tin"
  // dính trên đầu nên phép thử "điểm bấm bị che" báo sai liên tục, mỗi ô mất 20–30 giây rồi mới sang cách JS (vẫn được).
  const chonHet0 = `(() => { const o = (() => { ${tim} })(); if (!o) return false; o.scrollIntoView({ block: 'center' }); o.focus();
    const r = document.createRange(); r.selectNodeContents(o); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return document.activeElement !== document.body; })()`;
  const loi0 = await thu(async () => {
    if (!(await tr.js(chonHet0).catch(() => false))) throw new Error('không thấy ô');
    await ngu(200);
    await tr.phim('Backspace', 'Backspace', 8);
    await ngu(250);
    if (chuan(await doc()))
      await tr
        .js(
          `(() => { const o = (() => { ${tim} })(); o.focus(); document.execCommand('selectAll'); document.execCommand('delete'); })()`,
        )
        .catch(() => {});
    if (chuan(await doc())) throw new Error('không xóa được chữ cũ');
    if (!xuongDong || !String(chu || '').includes('\n'))
      await tr.cdp.gui('Input.insertText', { text: String(chu || '') });
    else for (const phan of String(chu || '').split(/(?<=\n)/)) await tr.go(phan, { xuongDong });
    await ngu(400);
    if (await tr.js(YT_CO_GOI_Y).catch(() => false))
      await tr.phim('Escape', 'Escape', 27).catch(() => {});
  });
  await ngu(500);
  if (await dung()) return;
  console.log(
    `[chuot bay] YouTube: ${ten} gõ bằng JS chưa được (${loi0 || 'chữ lệch'}), thử bấm chuột`,
  );
  // Lần 1: bấm vào ô như người, xóa chữ cũ, gõ
  const loi1 = await thu(() => tr.goVaoO(tim, ten, chu, { xuongDong }));
  await ngu(600);
  if (await dung()) return;
  console.log(
    `[chuot bay] YouTube: ${ten} lần 1 chưa được (${loi1 || 'chữ lệch'}; trong ô "${chuan(await doc()).slice(0, 60)}"), thử lại`,
  );
  await tr.bao(`Gõ lại ${ten}`);
  // Ô biến mất sau lần 1 (hộp tải lên bị đóng / vẽ lại): chờ ô hiện lại; hộp tải lên đã đóng thì mở lại bản nháp ("Chỉnh sửa bản nháp")
  if (!(await tr.js(`!!(() => { ${tim} })()`).catch(() => false))) {
    console.log(`[chuot bay] YouTube: sau lần 1 không thấy ${ten}, chờ ô hiện lại`);
    let thay = false;
    for (let i = 0; i < 16 && !thay; i++) {
      await ngu(500);
      thay = await tr.js(`!!(() => { ${tim} })()`).catch(() => false);
    }
    if (!thay && (await tr.bamNeuCo(YT_SUA_NHAP, 4000))) {
      await tr.bao('Mở lại bản nháp YouTube để viết tiếp');
      await tr.viTri(tim, 30000, ten).catch(() => {});
    }
  }
  // Lần 2: JS đặt con trỏ vào ô, chọn hết chữ trong ô, xóa, gõ (không cần bấm chuột trúng ô)
  const chonHet = `(() => { const o = (() => { ${tim} })(); if (!o) return false; o.scrollIntoView({ block: 'center' }); o.click(); o.focus();
    const r = document.createRange(); r.selectNodeContents(o); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; })()`;
  const loi2 = await thu(async () => {
    if (await tr.js(YT_CO_GOI_Y).catch(() => false))
      await tr.phim('Escape', 'Escape', 27).catch(() => {});
    if (!(await tr.js(chonHet).catch(() => false))) throw new Error('không thấy ô');
    await ngu(200);
    await tr.phim('Backspace', 'Backspace', 8);
    await ngu(300);
    if (chuan(await doc()))
      await tr
        .js(
          `(() => { const o = (() => { ${tim} })(); o.focus(); document.execCommand('selectAll'); document.execCommand('delete'); })()`,
        )
        .catch(() => {});
    if (chuan(await doc())) throw new Error('không xóa được chữ cũ');
    if (!xuongDong || !String(chu || '').includes('\n'))
      await tr.cdp.gui('Input.insertText', { text: String(chu || '') });
    else for (const phan of String(chu || '').split(/(?<=\n)/)) await tr.go(phan, { xuongDong });
    await ngu(400);
    if (await tr.js(YT_CO_GOI_Y).catch(() => false))
      await tr.phim('Escape', 'Escape', 27).catch(() => {});
  });
  await ngu(600);
  if (await dung()) return;
  const c2 = chuan(await doc());
  console.log(
    `[chuot bay] YouTube: ${ten} lần 2 cũng hỏng (${loi2 || 'chữ lệch'}; trong ô "${c2.slice(0, 60)}")`,
  );
  throw new LoiChuotBay(
    `YouTube: không gõ được ${ten} (${loi2 || 'chữ gõ vào bị lệch'}; trong ô đang là "${c2.slice(0, 50)}"). Video đã lưu riêng tư trong YouTube Studio, CHƯA đăng: bấm Đăng lại hoặc chụp màn hình gửi hỗ trợ`,
  );
}

// Các bước sau "Chi tiết" của hộp tải lên YouTube: đi theo bước tới khi thấy ô Chế độ hiển thị (tối đa 8 lượt).
// Kênh đã bật kiếm tiền có thêm bước "Mức độ phù hợp với quảng cáo": nút Tiếp khóa tới khi trả lời bảng câu hỏi
// và bấm "Gửi xếp hạng". Video bán hàng bình thường: tích "Không có nội dung nào ở trên" rồi gửi (lỗi 13/12/2026).
const YT_HIEN =
  'const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };';
const YT_TIEP = `const b = document.querySelector('#next-button'); return b && b.getAttribute('aria-disabled') !== 'true' && !b.hasAttribute('disabled') ? b : null;`;
const YT_CHE_DO = `(() => { ${YT_HIEN} return [...document.querySelectorAll('tp-yt-paper-radio-button[name="PUBLIC"], tp-yt-paper-radio-button[name="PRIVATE"], tp-yt-paper-radio-button[name="UNLISTED"]')].some(hien); })()`;
const YT_TEN_BUOC = `(() => { const s = document.querySelector('ytcp-uploads-dialog ytcp-stepper, ytcp-stepper'); if (!s) return '';
  const a = s.querySelector('[state="active"], [aria-selected="true"], .active, [active]'); return a ? (a.innerText || a.getAttribute('aria-label') || '').trim().split('\\n')[0].replace(/\\s*\\d+$/, '').slice(0, 60) : ''; })()`;
// 17/12/2026 YouTube đổi chữ: "Không CHỨA nội dung nào ở trên" (ô all-none-checkbox) và nút "Gửi thông tin đánh giá" → bản cũ kẹt bước này
const YT_O_KHONG_CO = `${YT_HIEN} const re = /không (có|chứa) (nội dung|mục) nào ở trên|none of the above/i;
  const moi = document.querySelector('ytpp-self-certification-questionnaire ytcp-checkbox-lit.all-none-checkbox #checkbox, ytpp-self-certification-questionnaire ytcp-checkbox-lit[label*="nào ở trên"] #checkbox');
  if (moi && hien(moi)) return moi;
  return [...document.querySelectorAll('ytcp-checkbox-lit, tp-yt-paper-checkbox, [role="checkbox"], input[type="checkbox"]')].find((e) => {
    if (!hien(e)) return false; const t = (e.innerText || e.getAttribute('aria-label') || '').trim();
    if (re.test(t)) return true; for (let p = e.parentElement, i = 0; p && i < 3; p = p.parentElement, i++) { const s = (p.innerText || '').trim(); if (s.length < 140 && re.test(s)) return true; } return false; }) || null;`;
const YT_GUI_XH = `${YT_HIEN} return [...document.querySelectorAll('ytcp-button#submit-questionnaire-button, ytcp-button, button, tp-yt-paper-button')].find((e) => hien(e) && (e.id === 'submit-questionnaire-button' || /^(gửi xếp hạng|gửi mức xếp hạng|gửi thông tin đánh giá|gửi đánh giá|submit rating)$/i.test((e.innerText || '').trim())) && e.getAttribute('aria-disabled') !== 'true' && !e.hasAttribute('disabled')) || null;`;
// ---------- Bảng cấu hình kênh YouTube: danh sách phát, nhãn AI, thẻ, danh mục, bình luận (soi trang thật 17/12/2026) ----------
// Mục nào không làm được thì ghi nhật ký + báo trên Trung tâm chỉ huy rồi đi tiếp (không chặn đăng).
const ytThay = (
  chon,
) => `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  return [...document.querySelectorAll(${JSON.stringify(chon)})].find(hien) || null;`;
const chuanTen = (s) =>
  String(s || '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
async function chonDanhSachPhatYT(tr, ten) {
  const muon = chuanTen(ten);
  await tr.bam(ytThay('ytcp-video-metadata-playlists ytcp-dropdown-trigger'), 'ô "Danh sách phát"');
  if (
    !(await tr
      .cho(() => `!!(() => { ${ytThay('ytcp-playlist-dialog tp-yt-paper-dialog')} })()`, 8000, '')
      .then(() => true)
      .catch(() => false))
  )
    throw new Error('không mở được bảng chọn danh sách phát');
  await ngu(800);
  const docTen = `[...document.querySelectorAll('ytcp-playlist-dialog span[id^="checkbox-label-"]')].map((e) => (e.innerText || '').replace(/\\s+/g, ' ').trim()).filter(Boolean)`;
  const thay = new Set();
  let id = '';
  for (let lan = 0; lan < 12 && !id; lan++) {
    for (const t of (await tr.js(docTen).catch(() => [])) || []) thay.add(t);
    id = String(
      (await tr
        .js(
          `(() => { const muon = ${JSON.stringify(muon)}; const ch = (s) => String(s || '').normalize('NFC').replace(/\\s+/g, ' ').trim().toLowerCase();
      const ds = [...document.querySelectorAll('ytcp-playlist-dialog span[id^="checkbox-label-"]')];
      const e = ds.find((x) => ch(x.innerText) === muon) || ds.find((x) => ch(x.innerText).startsWith(muon)); return e ? e.id : ''; })()`,
        )
        .catch(() => '')) || '',
    );
    if (!id) {
      // danh sách dài: cuộn xuống đọc tiếp (iron-list chỉ vẽ dòng đang thấy)
      const het = await tr
        .js(
          `(() => { const l = document.querySelector('ytcp-playlist-dialog tp-yt-iron-list'); if (!l) return true; const t = l.scrollTop; l.scrollTop += 240; return l.scrollTop === t; })()`,
        )
        .catch(() => true);
      await ngu(500);
      if (het) {
        for (const t of (await tr.js(docTen).catch(() => [])) || []) thay.add(t);
        break;
      }
    }
  }
  if (thay.size) ghiDsPhat(tr.kid, [...thay]);
  const dong = ytThay('ytcp-playlist-dialog ytcp-button.done-button');
  if (!id) {
    await tr.bamNeuCo(dong, 3000);
    throw new Error(
      `kênh không có danh sách phát "${ten}" (có: ${[...thay].slice(0, 8).join(', ') || 'chưa có danh sách nào'})`,
    );
  }
  const o = `const l = document.getElementById(${JSON.stringify(id)}); const c = l && l.closest('label')?.querySelector('ytcp-checkbox-lit #checkbox'); return c || null;`;
  const daTick = () =>
    tr
      .js(
        `(() => { const c = (() => { ${o} })(); return c ? c.getAttribute('aria-checked') === 'true' : null; })()`,
      )
      .catch(() => null);
  if ((await daTick()) !== true) {
    await tr.bam(o, `danh sách phát "${ten}"`);
    await ngu(600);
  }
  const ok = (await daTick()) === true;
  await tr.bam(dong, 'nút Xong (danh sách phát)');
  await ngu(800);
  if (!ok) throw new Error(`không tick được danh sách phát "${ten}"`);
}
async function chonMenuYT(tr, trigger, testId, ten) {
  await tr.bam(ytThay(trigger), `ô ${ten}`);
  await ngu(900);
  const item = ytThay(`tp-yt-paper-item[test-id="${testId}"]`);
  if (!(await tr.bamNeuCo(item, 4000))) {
    await tr.phim('Escape', 'Escape', 27);
    throw new Error(`không thấy lựa chọn ${ten}`);
  }
  await ngu(600);
}
async function apTuyChonYouTube(tr, tc = {}) {
  const loi = [];
  const lam = async (ten, fn) => {
    try {
      await fn();
    } catch (e) {
      loi.push(ten);
      console.log(`[chuot bay] YouTube: ${ten}: ${e.message}`);
      await tr.bao(`⚠ ${ten}: ${e.message}`).catch(() => {});
    }
  };
  if (tc.danh_sach)
    await lam('danh sách phát', async () => {
      await tr.bao(`Chọn danh sách phát: ${tc.danh_sach}`);
      await chonDanhSachPhatYT(tr, tc.danh_sach);
    });
  const MO_RONG = [
    'tra_phi',
    'tuoi_18',
    'phan_canh',
    'dia_diem_tu_dong',
    'khai_niem',
    'nhung',
    'thong_bao_sub',
    'hien_thich',
  ];
  const canThem =
    typeof tc.ai === 'boolean' ||
    tc.the ||
    tc.danh_muc ||
    tc.binh_luan === false ||
    tc.remix ||
    MO_RONG.some((k) => typeof tc[k] === 'boolean');
  if (!canThem) return loi;
  // "Hiện thêm": nhãn AI, thẻ, danh mục, bình luận nằm ở phần mở rộng
  if (
    !(await tr
      .js(`!!(() => { ${ytThay('ytcp-free-text-chip-bar input#text-input')} })()`)
      .catch(() => false))
  ) {
    await tr.bamNeuCo(
      `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; }; return [...document.querySelectorAll('ytcp-button#toggle-button')].find((e) => hien(e) && /hiện thêm|show more/i.test(e.innerText || '')) || null;`,
      4000,
    );
    await ngu(1200);
  }
  if (typeof tc.ai === 'boolean')
    await lam('nhãn nội dung AI', async () => {
      const o = ytThay(
        `tp-yt-paper-radio-button[name="${tc.ai ? 'VIDEO_HAS_ALTERED_CONTENT_YES' : 'VIDEO_HAS_ALTERED_CONTENT_NO'}"]`,
      );
      if (!(await tr.js(`!!(() => { ${o} })()`).catch(() => false))) return; // kênh / giao diện không có câu hỏi này
      if (
        (await tr
          .js(`(() => (() => { ${o} })().getAttribute('aria-checked'))()`)
          .catch(() => '')) !== 'true'
      )
        await tr.bam(o, tc.ai ? 'ô "Có" (nội dung AI)' : 'ô "Không" (nội dung AI)');
    });
  if (tc.the)
    await lam('thẻ', async () => {
      await tr.bao('Gõ thẻ (từ khóa)');
      const o = ytThay('ytcp-free-text-chip-bar input#text-input');
      await tr.bam(o, 'ô Thẻ');
      await tr.go(String(tc.the).split(/,\s*/).filter(Boolean).join(',') + ',', {
        xuongDong: false,
      });
      await tr.phim('Enter', 'Enter', 13);
      await ngu(500);
    });
  if (tc.danh_muc)
    await lam('danh mục', async () => {
      await tr.bao('Chọn danh mục');
      await chonMenuYT(
        tr,
        'ytcp-form-select#category ytcp-dropdown-trigger',
        tc.danh_muc,
        'Danh mục',
      );
    });
  if (typeof tc.binh_luan === 'boolean')
    await lam('bình luận', async () => {
      const hienTai = String(
        (await tr
          .js(
            `(() => { const s = document.querySelector('ytcp-select#enablement-state-select'); return s ? (s.querySelector('ytcp-text-dropdown-trigger span')?.innerText || '').trim() : null; })()`,
          )
          .catch(() => null)) ?? '',
      );
      if (!hienTai) return; // video dành cho trẻ em: YouTube tự tắt bình luận, không có ô
      if (tc.binh_luan === /^(bật|on)$/i.test(hienTai)) return;
      await tr.bao(tc.binh_luan ? 'Bật bình luận' : 'Tắt bình luận');
      await chonMenuYT(
        tr,
        'ytcp-select#enablement-state-select div[role="button"]',
        tc.binh_luan ? 'COMMENTS_ENABLEMENT_STATE_ON' : 'COMMENTS_ENABLEMENT_STATE_OFF',
        'Bình luận',
      );
    });
  // : các ô tích / chọn khác trong "Hiện thêm" (soi trang thật 17/12/2026, tên giống trên trang)
  const datRadio = async (ten, ten1, ten2, muon, moRa) =>
    lam(ten, async () => {
      const o = ytThay(`tp-yt-paper-radio-button[name="${muon ? ten1 : ten2}"]`);
      if (!(await tr.js(`!!(() => { ${o} })()`).catch(() => false)) && moRa) {
        await tr.bamNeuCo(moRa, 2500);
        await ngu(800);
      }
      if (!(await tr.js(`!!(() => { ${o} })()`).catch(() => false))) return false;
      if (
        (await tr
          .js(`(() => (() => { ${o} })().getAttribute('aria-checked'))()`)
          .catch(() => '')) !== 'true'
      ) {
        await tr.bam(o, `ô "${ten}"`);
        await ngu(500);
      }
      return true;
    });
  const oTick = (
    re,
  ) => `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; }; const re = ${re};
    const c = [...document.querySelectorAll('ytcp-checkbox-lit')].find((e) => hien(e) && re.test((e.getAttribute('label') || e.innerText || '').normalize('NFC').replace(/\\s+/g, ' ').trim()));
    return c ? (c.querySelector('#checkbox') || c) : null;`;
  const datTick = (ten, re, muon) =>
    lam(ten, async () => {
      const o = oTick(re);
      const dang = await tr
        .js(
          `(() => { const c = (() => { ${o} })(); return c ? c.getAttribute('aria-checked') === 'true' : null; })()`,
        )
        .catch(() => null);
      if (dang === null) throw new Error('không thấy ô trên trang');
      if (dang !== muon) {
        await tr.bam(o, `ô "${ten}"`);
        await ngu(500);
      }
    });
  if (typeof tc.tra_phi === 'boolean')
    await lam('quảng cáo trả phí', async () => {
      const r = ytThay(
        `tp-yt-paper-radio-button[name="${tc.tra_phi ? 'VIDEO_PAID_PRODUCT_PLACEMENT_NOTIFY' : 'VIDEO_PAID_PRODUCT_PLACEMENT_NO'}"]`,
      );
      if (await tr.js(`!!(() => { ${r} })()`).catch(() => false)) {
        if (
          (await tr
            .js(`(() => (() => { ${r} })().getAttribute('aria-checked'))()`)
            .catch(() => '')) !== 'true'
        )
          await tr.bam(r, 'ô quảng cáo trả phí');
        return;
      }
      const o = oTick('/quảng cáo (có )?trả phí|trả tiền để quảng cáo|paid promotion/i');
      const dang = await tr
        .js(
          `(() => { const c = (() => { ${o} })(); return c ? c.getAttribute('aria-checked') === 'true' : null; })()`,
        )
        .catch(() => null);
      if (dang === null) {
        if (tc.tra_phi) throw new Error('không thấy ô "Quảng cáo trả phí"');
        return;
      }
      if (dang !== tc.tra_phi) await tr.bam(o, 'ô quảng cáo trả phí');
    });
  if (typeof tc.tuoi_18 === 'boolean') {
    const moTuoi = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
      return [...document.querySelectorAll('button, [role="button"], ytcp-button, #toggle-button, .expand-button, h3, div')].find((e) => hien(e) && e.children.length < 4 && /^giới hạn độ tuổi|^age restriction/i.test((e.innerText || '').normalize('NFC').trim())) || null;`;
    const ok = await datRadio(
      'giới hạn độ tuổi',
      'VIDEO_AGE_RESTRICTION_SELF',
      'VIDEO_AGE_RESTRICTION_NONE',
      tc.tuoi_18,
      moTuoi,
    );
    if (ok === false && tc.tuoi_18) {
      loi.push('giới hạn độ tuổi');
      await tr.bao('⚠ Không thấy ô Giới hạn độ tuổi').catch(() => {});
    }
  }
  const TICK_YT = [
    ['phan_canh', 'phân cảnh tự động', '/phân cảnh tự động|automatic chapters/i'],
    ['dia_diem_tu_dong', 'chèn địa điểm tự động', '/địa điểm tự động|featured places/i'],
    ['khai_niem', 'tự động thêm khái niệm', '/khái niệm|automatic concepts/i'],
    ['nhung', 'cho phép nhúng', '/cho phép nhúng|allow embedding/i'],
    [
      'thong_bao_sub',
      'thông báo người đăng ký',
      '/kênh đăng ký và thông báo|publish to subscriptions feed|notify subscribers/i',
    ],
    ['hien_thich', 'hiện số lượt thích', '/hiện số người xem thích|show how many viewers like/i'],
  ];
  for (const [k, ten, re] of TICK_YT) if (typeof tc[k] === 'boolean') await datTick(ten, re, tc[k]);
  if (tc.remix === 'ca' || tc.remix === 'am_thanh')
    await datRadio(
      'phối lại cho Shorts',
      'REMIX_SOURCE_OPTION_OPT_IN',
      'REMIX_SOURCE_OPTION_VISUAL_OPT_OUT_AND_PERFORM_ACTIONS',
      tc.remix === 'ca',
    );
  return loi;
}

async function cacBuocYouTube(tr) {
  const choTiep = async (ms) => {
    const het = Date.now() + ms;
    while (Date.now() < het) {
      if (tr.cdp.ws.readyState !== 1) throw new LoiChuotBay('Cửa sổ đăng đã bị đóng');
      if (await tr.js(`!!(() => { ${YT_TIEP} })()`).catch(() => false)) return true;
      await ngu(500);
    }
    return false;
  };
  for (let luot = 1; luot <= 8; luot++) {
    if (await tr.js(YT_CHE_DO).catch(() => false)) return;
    const ten = String((await tr.js(YT_TEN_BUOC).catch(() => '')) || '') || `bước ${luot}`;
    await tr.bao(`Bước: ${ten}`);
    // Bước "Mức độ phù hợp với quảng cáo" (chỉ kênh bật kiếm tiền)
    const oKhong = await tr.js(`!!(() => { ${YT_O_KHONG_CO} })()`).catch(() => false);
    if (
      oKhong ||
      ((await tr.js(`!!(() => { ${YT_GUI_XH} })()`).catch(() => false)) && !(await choTiep(1500)))
    ) {
      const daTick = await tr
        .js(
          `(() => { const e = (() => { ${YT_O_KHONG_CO} })(); if (!e) return null; const c = e.matches('input') ? e : e.querySelector('input[type="checkbox"]');
        return e.getAttribute('aria-checked') === 'true' || e.hasAttribute('checked') || Boolean(c && c.checked); })()`,
        )
        .catch(() => null);
      if (daTick === false) {
        await tr.bam(YT_O_KHONG_CO, 'ô "Không có nội dung nào ở trên"');
        await ngu(700);
      }
      if (await tr.bamNeuCo(YT_GUI_XH, 6000)) {
        await ngu(1500);
        await tr.bao(`Bước: ${ten} → đã gửi xếp hạng`);
      } else if (!(await choTiep(1000))) {
        throw new LoiChuotBay(
          `YouTube: ở bước "${ten}" không thấy nút "Gửi xếp hạng" (nút Tiếp vẫn khóa). Video đã lưu riêng tư trong YouTube Studio, CHƯA đăng: vào Studio trả lời bảng câu hỏi rồi bấm Đăng lại`,
        );
      }
    }
    // Các bước khác (Thành phần video, Kiểm tra bản quyền đang chạy...) chỉ cần bấm Tiếp
    if (!(await choTiep(30000))) {
      throw new LoiChuotBay(
        `YouTube: kẹt ở bước "${ten}" quá 30 giây (nút Tiếp vẫn khóa). Video đã lưu riêng tư trong YouTube Studio, CHƯA đăng: chụp màn hình gửi hỗ trợ hoặc bấm Đăng lại`,
      );
    }
    await tr.bam(YT_TIEP, 'nút Tiếp');
    await ngu(1200);
  }
  if (!(await tr.js(YT_CHE_DO).catch(() => false)))
    throw new LoiChuotBay(
      'YouTube: bấm Tiếp 8 lần vẫn chưa tới bước Chế độ hiển thị. Video đã lưu riêng tư trong YouTube Studio, CHƯA đăng',
    );
}

// YouTube Studio: chọn video, gõ tiêu đề + mô tả, "không dành cho trẻ em", 3 lần Tiếp, chọn chế độ hiển thị, Xuất bản
async function dangYouTube(
  tr,
  { tieuDe, moTa, file, quyenRiengTu, thu, tuyChon = {}, anhBia = '', nhapYt = '' },
) {
  // Đăng lại sau lỗi: video đã nằm trong Studio (bản nháp riêng tư) thì mở lại bản nháp đó viết tiếp, KHÔNG tải video lên lần nữa (yêu cầu 14/12/2026).
  // Không mở được bản nháp (đã xóa / Studio đổi giao diện) thì tải lên như thường.
  let tiepNhap = false;
  if (/^[\w-]{11}$/.test(nhapYt) && !thu) {
    await tr.bao('Mở lại bản nháp YouTube đã tải lên');
    const coO = `!!(() => { const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 8; }; return [...document.querySelectorAll('ytcp-uploads-dialog #title-textarea #textbox, ytcp-uploads-dialog [contenteditable]')].some((e) => hien(e) && e.isContentEditable); })()`;
    // Cách 1: danh sách Nội dung (tab Shorts rồi Video) → dòng đúng mã video → "Chỉnh sửa bản nháp": mở đúng hộp tải lên của nháp đó
    // (trang /video/<mã>/edit chỉ là trang Chi tiết, không có hộp tải lên nên trước đây luôn rơi về tải lại)
    const nutNhapDung = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
      for (const a of document.querySelectorAll('a[href*="/video/${nhapYt}/"]')) { let d = a; for (let i = 0; i < 12 && d && !/VIDEO-ROW/i.test(d.tagName) && d.getAttribute?.('role') !== 'row'; i++) d = d.parentElement; if (!d) continue;
        const b = [...d.querySelectorAll('ytcp-button, button, a, tp-yt-paper-button')].find((e) => hien(e) && /^(chỉnh sửa bản nháp|edit draft)$/i.test((e.innerText || '').trim())); if (b) return b; }
      return null;`;
    if (tr.kenhYT?.ucid) {
      for (const tab of ['short', 'upload']) {
        if (tiepNhap) break;
        await tr
          .den(`https://studio.youtube.com/channel/${tr.kenhYT.ucid}/videos/${tab}`)
          .catch(() => {});
        if (await tr.bamNeuCo(nutNhapDung, 15000).catch(() => false)) {
          for (let i = 0; i < 30 && !tiepNhap; i++) {
            await ngu(500);
            if (await tr.js(coO).catch(() => false)) tiepNhap = true;
          }
        }
      }
    }
    if (!tiepNhap) await tr.den(`https://studio.youtube.com/video/${nhapYt}/edit`).catch(() => {});
    for (let i = 0; i < 40 && !tiepNhap; i++) {
      await ngu(500);
      if (await tr.js(coO).catch(() => false)) tiepNhap = true;
      else if (i % 4 === 3) await tr.bamNeuCo(YT_SUA_NHAP, 800).catch(() => false);
    }
    if (tiepNhap) {
      tr.ytNhap = nhapYt;
      console.log('[chuot bay] YouTube: viết tiếp bản nháp', nhapYt);
    } else {
      console.log('[chuot bay] YouTube: không mở được bản nháp', nhapYt, '→ tải lên lại');
      await tr.bao('Không mở được bản nháp cũ: tải video lên lại');
      await tr
        .den(
          tr.kenhYT?.ucid
            ? `https://studio.youtube.com/channel/${tr.kenhYT.ucid}/videos/upload?d=ud`
            : 'https://www.youtube.com/upload',
        )
        .catch(() => {});
      await ngu(2000);
    }
  }
  if (!tiepNhap) {
    await tr.bao('Chọn video');
    await tr.cho(
      () => `!!document.querySelector('input[type=file]')`,
      40000,
      'Không thấy chỗ tải video của YouTube Studio (tài khoản đã có kênh YouTube chưa?)',
    );
    await kiemKenhTruocTaiLen(tr); // trùng ID kênh đã chọn mới chọn file
    await tr.chonFile(`return document.querySelector('input[type=file]')`, file);
  }
  // Ô chữ thật (contenteditable) đang hiện trong hộp tải lên; nhiều bản giao diện nên dò nhiều kiểu, lấy ô đang thấy được
  const oYt = (
    loai,
    nhan,
  ) => `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 8; };
    const ds = [...document.querySelectorAll('#${loai}-textarea #textbox, ytcp-social-suggestions-textbox#${loai}-textarea [contenteditable], #${loai}-textarea [contenteditable], ytcp-video-${loai} [contenteditable]')];
    const theoNhan = [...document.querySelectorAll('[contenteditable][aria-label]')].filter((e) => ${nhan}.test(e.getAttribute('aria-label')) && !e.closest('#${loai === 'title' ? 'description' : 'title'}-textarea'));
    return [...ds, ...theoNhan].find((e) => hien(e) && e.isContentEditable) || null;`;
  const oTieuDe = oYt('title', '/tiêu đề|title/i');
  const oMoTa = oYt('description', '/giới thiệu về video|tell viewers|description/i');
  await tr.viTri(oTieuDe, 90000, 'ô tiêu đề');
  await ngu(1200);
  if (!tr.ytNhap) {
    for (let i = 0; i < 6 && !tr.ytNhap; i++) {
      const u = String(
        (await tr
          .js(
            `(() => { const a = [...document.querySelectorAll('ytcp-uploads-dialog a[href*="youtu.be/"], ytcp-uploads-dialog a[href*="/shorts/"], ytcp-uploads-dialog a[href*="watch?v="], ytcp-video-info a')].map((x) => x.href).find(Boolean); return a || ''; })()`,
          )
          .catch(() => '')) || '',
      );
      tr.ytNhap = (u.match(/(?:youtu\.be\/|shorts\/|[?&]v=)([\w-]{11})(?![\w-])/) || [])[1] || '';
      if (!tr.ytNhap) await ngu(1000);
    }
    if (tr.ytNhap) {
      console.log('[chuot bay] YouTube: mã bản nháp', tr.ytNhap);
      if (tr.viec) tr.viec.yt_nhap = tr.ytNhap;
    }
  }
  await tr.bao('Viết tiêu đề');
  // YouTube: tiêu đề tối đa 100 ký tự, không có < >
  const td = Array.from(
    String(tieuDe || '')
      .replace(/[<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, 100)
    .join('');
  await oYouTube(tr, oTieuDe, 'ô tiêu đề', td, { xuongDong: false });
  await tr.bao('Viết mô tả, hashtag');
  await oYouTube(
    tr,
    oMoTa,
    'ô mô tả',
    Array.from(String(moTa || '').replace(/[<>]/g, ''))
      .slice(0, 4900)
      .join(''),
  );
  // Hình thu nhỏ: kênh đã xác minh số điện thoại mới tải được; không được thì giữ hình YouTube tự chọn
  if (anhBia) {
    try {
      await tr.bao('Tải hình thu nhỏ');
      await tr.chonFile(
        `return document.querySelector('ytcp-thumbnail-uploader input[type="file"], input#file-loader[accept*="image"], ytcp-thumbnails-compact-editor-uploader input[type="file"]')`,
        anhBia,
      );
      await ngu(2500);
    } catch (e) {
      console.log('[chuot bay] YouTube: không tải được hình thu nhỏ:', e.message);
    }
  }
  await tr.bao(
    tuyChon.tre_em ? 'Chọn: video dành cho trẻ em' : 'Chọn: video không dành cho trẻ em',
  );
  {
    const oTre = `return document.querySelector('${tuyChon.tre_em ? 'tp-yt-paper-radio-button[name="VIDEO_MADE_FOR_KIDS_MFK"], tp-yt-paper-radio-button[name="MADE_FOR_KIDS"]' : 'tp-yt-paper-radio-button[name="VIDEO_MADE_FOR_KIDS_NOT_MFK"], tp-yt-paper-radio-button[name="NOT_MADE_FOR_KIDS"]'}')`;
    const daChon = `(() => { const e = (() => { ${oTre} })(); return !!e && (e.getAttribute('aria-checked') === 'true' || e.hasAttribute('checked') || e.checked === true); })()`;
    // Chọn thẳng bằng JS (nút radio Polymer nhận click()), đọc lại; không được mới bấm chuột (tránh báo "bị che" sai, lỗi 14/12/2026)
    await tr
      .js(
        `(() => { const e = (() => { ${oTre} })(); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.click(); return true; })()`,
      )
      .catch(() => false);
    await ngu(500);
    if (!(await tr.js(daChon).catch(() => false)))
      await tr.bam(oTre, tuyChon.tre_em ? 'ô "Dành cho trẻ em"' : 'ô "Không dành cho trẻ em"');
  }
  const loiTc = await apTuyChonYouTube(tr, tuyChon);
  await cacBuocYouTube(tr);
  const ten =
    { public: 'PUBLIC', unlisted: 'UNLISTED', private: 'PRIVATE' }[quyenRiengTu] || 'PUBLIC';
  await tr.bao('Chọn chế độ hiển thị');
  await tr.bam(
    `return document.querySelector('tp-yt-paper-radio-button[name="${ten}"]')`,
    'ô chế độ hiển thị',
  );
  const docLinkYt = `(() => { const a = [...document.querySelectorAll('.video-url-fadeable a, ytcp-video-info a.ytcp-video-info, ytcp-video-info a, ytcp-video-share-dialog a, #share-url, a[href*="youtu.be/"], a[href*="/shorts/"]')].map((x) => x.href || x.value || x.innerText || '').find((h) => /youtu\\.be\\/|\\/shorts\\/|watch\\?v=/.test(h)); return a || ''; })()`;
  let link = chuanLink(await tr.js(docLinkYt).catch(() => ''));
  await kiemKenhTruocTaiLen(tr); // kiểm lại kênh 1 lần nữa trước nút Xuất bản
  const ghiChu = loiTc.length
    ? `Chưa đặt được: ${loiTc.join(', ')} (giữ mặc định của YouTube)`
    : '';
  if (thu) return { link, id: '', ghi_chu: ghiChu };
  await tr.bao('Bấm Xuất bản');
  await tr.bam(
    `const b = document.querySelector('#done-button'); return b && b.getAttribute('aria-disabled') !== 'true' ? b : null;`,
    'nút Xuất bản',
  );
  // Chỉ coi là xong khi hiện hộp chia sẻ / hộp đang xử lý của YouTube (chữ "Đã lưu" có sẵn trên hộp tải lên nên không dùng)
  await tr.cho(
    () =>
      `!!document.querySelector('ytcp-video-share-dialog[opened], ytcp-video-share-dialog #close-button, ytcp-uploads-still-processing-dialog') || /đã xuất bản|video published/i.test(document.body.innerText)`,
    90000,
    'Đã bấm Xuất bản nhưng không thấy YouTube báo xong: vào YouTube Studio kiểm tra',
    { muc: 'đã bấm Xuất bản, chờ YouTube báo xong', choDang: true },
  );
  // Link youtu.be ở bước cuối; chưa có thì đọc ở hộp chia sẻ sau khi xuất bản, rồi mới tới danh sách Nội dung của Studio
  if (!laLinkVideo(link)) link = chuanLink(await tr.js(docLinkYt).catch(() => ''));
  if (!laLinkVideo(link)) {
    // : không quét danh sách lấy link, phần mềm tự tìm sau
  }
  if (!laLinkVideo(link)) link = '';
  // Đóng hộp chia sẻ trước khi rời trang (không để YouTube hỏi Rời khỏi trang web?)
  await tr
    .bamNeuCo(
      `return document.querySelector('ytcp-video-share-dialog #close-button, ytcp-uploads-still-processing-dialog #close-button, ytcp-button#close-button')`,
      3000,
    )
    .catch(() => {});
  await ngu(1500);
  const id = (String(link).match(/(?:youtu\.be\/|v=|shorts\/)([\w-]{6,})/) || [])[1] || '';
  return { link, id, ghi_chu: ghiChu };
}

// Facebook Reels (đăng dưới tên đang chọn trong cửa sổ: trang cá nhân, hoặc Trang nếu đã chuyển sang Trang)
// ---------- Shopee Video (Kênh Người Bán trên máy tính: Live & Video › Video › Tải video lên) ----------
// Giao diện Shopee hay đổi nên tìm theo chữ trên nút; bật LDH_CB_DO=1 để ghi lại trang (do-shopee-*.json) khi cần soát.
const nhoTheoRe = (
  chon,
  re,
) => `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden'; };
  return [...document.querySelectorAll(${JSON.stringify(chon)})].filter((e) => hien(e) && e.children.length < 4 && !e.disabled && e.getAttribute('aria-disabled') !== 'true'
    && ${re}.test((e.innerText || e.getAttribute('aria-label') || '').trim())).pop() || null;`;
// Bấm 1 mục; mục là đường link thì đi thẳng tới link trong tab đang đăng (Shopee hay mở tab mới, chuột bay chỉ giữ 1 tab)
async function bamHoacDen(tr, tim, ten, ms = 8000) {
  const href = await tr
    .js(
      `(() => { const e = (() => { ${tim} })(); const a = e && e.closest('a[href]'); return a && /^https?:/.test(a.href) ? a.href : (e ? '' : null); })()`,
    )
    .catch(() => null);
  if (href === null) {
    if (!(await tr.bamNeuCo(tim, ms))) return false;
  } else if (href) await tr.den(href);
  else await tr.bam(tim, ten);
  await ngu(2500);
  return true;
}
// Công tắc của Shopee (eds-switch, không có role="switch"): tìm gần chữ nhãn, trạng thái đọc ở class (checked / open / on)
async function congTacShopee(tr, re, bat, ten) {
  const tim = `const re = ${re}; const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
    const nhan = [...document.querySelectorAll('span, div, label, p')].filter((e) => hien(e) && e.children.length < 3 && (e.innerText || '').length < 80 && re.test((e.innerText || '').trim()));
    for (const n of nhan) { let p = n; for (let i = 0; i < 5 && p; i++, p = p.parentElement) {
      const c = [...p.querySelectorAll('[role="switch"], [class*="switch"], input[type="checkbox"]')].find((x) => hien(x) && !/switch__/.test(String(x.className)));
      if (c) return c; } }
    return null;`;
  const doc = `(() => { const c = (() => { ${tim} })(); if (!c) return null; const i = c.matches('input') ? c : c.querySelector('input[type="checkbox"]');
    return { bat: c.getAttribute('aria-checked') === 'true' || Boolean(i && i.checked) || /(checked|open|active|--on)(\\s|$)/i.test(String(c.className)), lop: String(c.className).slice(0, 80) }; })()`;
  const v = await tr.js(doc).catch(() => null);
  if (!v) {
    console.log(`[chuot bay] Shopee: không thấy công tắc ${ten}`);
    return;
  }
  if (v.bat !== bat) {
    await tr.bam(tim, `công tắc ${ten}`);
    await ngu(600);
  }
  const sau = await tr.js(doc).catch(() => null);
  console.log(`[chuot bay] Shopee: ${ten} = ${sau?.bat} (muốn ${bat}; lớp "${sau?.lop}")`);
}

async function dangShopee(tr, { moTa, file, thu, sanPham = [], tuDong = null, tuyChon = {} }) {
  const oFile = `return document.querySelector('input[type=file][accept*="video"], input[type=file][accept*="mp4"], input[type=file][accept*=".mov"]')`;
  const coFile = () => tr.js(`!!(() => { ${oFile} })()`).catch(() => false);
  await tr.bao('Mở mục Shopee Video');
  await doTrang(tr, 'shopee-trang-chu');
  if (!(await coFile())) {
    // Menu bên trái: "Shopee Video" / "Video" (nằm trong nhóm Live & Video / Kênh Marketing)
    const menu = nhoTheoRe(
      'a, li, span, div',
      '/^(shopee video|video|quản lý video|video của tôi)$/i',
    );
    if (!(await bamHoacDen(tr, menu, 'mục Shopee Video', 8000))) {
      await bamHoacDen(
        tr,
        nhoTheoRe('a, li, span, div', '/^(live & video|live và video|live & videos)$/i'),
        'nhóm Live & Video',
        5000,
      );
      await bamHoacDen(tr, menu, 'mục Shopee Video', 8000);
    }
    await doTrang(tr, 'shopee-video');
  }
  const nutTai = nhoTheoRe(
    'button, [role="button"], a, span, div',
    '/^\\+?\\s*(tải video lên|tải lên video|đăng video|đăng video mới|đăng tải video|tạo video|thêm video|upload video|upload|tải lên)$/i',
  );
  if (!(await coFile())) {
    if (await bamHoacDen(tr, nutTai, 'nút Tải video lên', 10000))
      await doTrang(tr, 'shopee-tai-len');
  }
  // Menu đổi tên / ẩn (lỗi 14/12/2026 máy khách): đi thẳng tới trang tải video của Kênh Người Bán (đã đăng thật được 13/12)
  for (const u of [
    'https://banhang.shopee.vn/creator-center/video-upload',
    'https://banhang.shopee.vn/creator-center/video-upload/manage/posted',
  ]) {
    if (await coFile()) break;
    console.log('[chuot bay] Shopee: không thấy chỗ tải video qua menu, đi thẳng', u);
    await tr.den(u).catch(() => {});
    await ngu(3500);
    const uu = await tr.url().catch(() => '');
    if (/accounts\.shopee|\/login|\/verify/i.test(uu))
      throw new LoiChuotBay(
        'Shopee đòi đăng nhập / xác minh lại Kênh Người Bán: vào Cài đặt › Hồ sơ bấm "Đăng nhập (chuột bay)" ở kênh Shopee',
        { can_dang_nhap: true },
      );
    if (!(await coFile())) await bamHoacDen(tr, nutTai, 'nút Tải video lên', 6000);
    await doTrang(tr, 'shopee-di-thang');
  }
  if (!(await coFile())) {
    const chu = String(
      (await tr.js('document.body.innerText.slice(0, 3000)').catch(() => '')) || '',
    );
    if (
      /không đủ điều kiện|chưa đủ điều kiện|chưa được (mở|cấp)|not eligible|không có quyền|no permission/i.test(
        chu,
      )
    ) {
      throw new LoiChuotBay(
        'Shop này chưa được Shopee mở Shopee Video trên Kênh Người Bán (Shopee báo không đủ điều kiện / chưa có quyền). Mở app Shopee › Tôi › Shopee Video đăng thử 1 video, hoặc liên hệ Shopee để mở',
      );
    }
  }
  await tr.cho(
    () => `!!(() => { ${oFile} })()`,
    30000,
    'Không thấy chỗ tải video của Shopee Video (Kênh Người Bán › Live & Video › Video). Shop có thể chưa được mở Shopee Video trên máy tính, hoặc Shopee vừa đổi giao diện',
    { muc: 'mở trang tải video Shopee Video' },
  );
  await tr.bao('Chọn video');
  await tr.chonFile(oFile, file);
  await tr.bao('Đang tải video lên');
  // Ô chú thích (Shopee Video tối đa 150 ký tự: chữ đã được rút gọn sẵn)
  const o = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 60 && r.height > 15; };
    return [...document.querySelectorAll('textarea, [contenteditable="true"]')].filter(hien).find((e) => !/tìm|search/i.test(e.placeholder || e.getAttribute('aria-label') || '')) || null;`;
  await tr.viTri(o, 180000, 'ô chú thích video Shopee');
  await doTrang(tr, 'shopee-soan');
  if (process.env.LDH_CB_DO) {
    // Ghi mã HTML quanh các mục "Sản phẩm", công tắc để soát khi Shopee đổi giao diện
    const html = await tr
      .js(
        `(() => [...document.querySelectorAll('.eds-react-form-item, form > div, [class*="form-item"]')].map((e) => e.outerHTML.replace(/src="[^"]*"/g, 'src=""').replace(/data:[^"')]+/g, '')).filter((s, i, a) => a.indexOf(s) === i).map((s) => s.slice(0, 2500)).join('\\n\\n=====\\n'))()`,
      )
      .catch((e) => String(e));
    fs.writeFileSync(path.join(THU_MUC, 'do-shopee-html.txt'), String(html));
  }
  await tr.bao('Viết chú thích, hashtag');
  await tr.goVaoO(o, 'ô chú thích', moTa, { xuongDong: false });
  if (sanPham.length || tuDong) await ghimSanPhamShopee(tr, sanPham, tuDong);
  await congTacShopee(
    tr,
    '/^cho phép dùng lại nội dung/i',
    tuyChon.duet !== false || tuyChon.stitch !== false,
    '"Cho phép dùng lại nội dung"',
  );
  await congTacShopee(tr, '/^nội dung tạo bởi ai$/i', Boolean(tuyChon.ai), '"Nội dung tạo bởi AI"');
  // Chờ video tải lên xong (trang hiện "Tải thành công") rồi mới bấm Đăng
  await tr.bao('Chờ video tải lên xong');
  await tr.cho(
    () =>
      `/tải thành công|upload(ed)? success/i.test(document.body.innerText) && !/đang tải\\s*\\(/i.test(document.body.innerText)`,
    15 * 60e3,
    'Video tải lên Shopee lâu quá (quá 15 phút)',
    { muc: 'chờ video tải lên Shopee xong' },
  );
  const nutDang = nhoTheoRe(
    'button, [role="button"]',
    '/^(đăng|đăng video|đăng ngay|đăng tải|xác nhận đăng|post|publish|submit)$/i',
  );
  await tr.viTri(nutDang, 60000, 'nút Đăng');
  // Shopee bắt tick "Khi đăng bài, bạn chấp nhận với Điều khoản dịch vụ Shopee Video" mới cho đăng
  // (anh Huy cho phép tự tick 13/12/2026: đăng Shopee Video qua LUU DINH HUNG = đồng ý điều khoản này)
  // Chữ điều khoản có thể nằm ngoài label (cạnh ô tick): dò ngược lên tối đa 6 tầng cha
  const oDieuKhoan = `const coChu = (x) => { for (let p = x.parentElement, k = 0; p && k < 6; p = p.parentElement, k++) { const s = p.innerText || ''; if (s.length > 400) return false; if (/điều khoản dịch vụ shopee video|shopee video terms/i.test(s)) return true; } return false; };
    const i = [...document.querySelectorAll('input[type=checkbox]')].find(coChu);`;
  const daTick = () =>
    tr
      .js(
        `(() => { ${oDieuKhoan} return i ? (i.checked || i.closest('[class*="checked"]') !== null) : null; })()`,
      )
      .catch((e) => 'lỗi ' + e.message);
  const truoc = await daTick();
  console.log('[chuot bay] Shopee: ô Điều khoản Shopee Video =', truoc);
  if (truoc !== true) {
    await tr.bao('Tick chấp nhận Điều khoản Shopee Video');
    await tr.bam(
      `${oDieuKhoan} if (!i) return null;
      const to = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
      return [i.closest('label'), i.closest('.eds-react-checkbox'), i.nextElementSibling, i.parentElement].find(to) || null;`,
      'ô chấp nhận Điều khoản Shopee Video',
    );
    await ngu(800);
    const sau = await daTick();
    if (sau !== true)
      throw new Error(
        `Không tick được ô "chấp nhận Điều khoản dịch vụ Shopee Video" (${sau}; nền tảng có thể vừa đổi giao diện)`,
      );
    console.log('[chuot bay] Shopee: đã tick chấp nhận Điều khoản dịch vụ Shopee Video');
  }
  await doTrang(tr, 'shopee-truoc-dang');
  if (thu) return { link: '', id: '' };
  await tr.bao('Bấm Đăng');
  await tr.bam(nutDang, 'nút Đăng');
  await ngu(3000);
  await doTrang(tr, 'shopee-sau-dang');
  // Shopee có thể hỏi xác nhận lần nữa: bấm nút xác nhận / đăng trong hộp thoại (không bấm Hủy)
  if (await tr.js(`!!(() => { ${KHUNG_HOP} return hop; })()`).catch(() => false)) {
    await tr.bamNeuCo(
      nutTrongHop('/^(xác nhận|đăng|đăng ngay|tiếp tục|đồng ý|ok|confirm|post)$/i'),
      3000,
    );
    await ngu(3000);
    await doTrang(tr, 'shopee-sau-xac-nhan');
  }
  // Xong = Shopee chuyển sang trang "Video đã đăng" (manage/posted) hoặc báo đăng thành công.
  // KHÔNG dựa vào chữ "thành công" chung chung: trang soạn luôn có "Tải thành công" của video vừa tải lên.
  await tr.cho(
    () =>
      `/video-upload\\/manage|manage\\/posted/.test(location.href) || /đăng (video )?thành công|video (của bạn )?đã được đăng|đã đăng video|đang (được )?xét duyệt|posted successfully|under review/i.test(document.body.innerText)`,
    180000,
    'Đã bấm Đăng nhưng không thấy Shopee báo xong: vào Kênh Người Bán › Live & Video › Quản lý video kiểm tra',
    { muc: 'đã bấm Đăng video Shopee, chờ Shopee báo xong', choDang: true },
  );
  await ngu(2500);
  return {
    link: 'https://banhang.shopee.vn/creator-center/video-upload/manage/posted',
    id: '',
  };
}

async function ghimSanPhamShopee(tr, ds, tu = null) {
  const tuDong = !ds.length && tu ? tu : null;
  await tr.bao(
    tuDong
      ? `Tự gắn sản phẩm AI thấy trong video: ${tuDong.ten}`
      : `Gắn ${ds.length} sản phẩm vào video`,
  );
  // Nút "+ Thêm sản phẩm (0/6)" trong khung soạn (KHÔNG phải mục "Thêm Sản Phẩm" ở menu trái: bấm nhầm là rời trang)
  const moKhung = `const hien = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
    const o = document.querySelector('#product [class*="addProduct"], [class*="productContainer"] [class*="addProduct"]'); if (o && hien(o)) return o;
    return [...document.querySelectorAll('button, [role="button"], span, div')].filter((e) => hien(e) && e.children.length < 4
      && !e.closest('a[href], nav, aside') && e.getBoundingClientRect().left > 260
      && /^\\+?\\s*(thêm sản phẩm|gắn sản phẩm|chọn sản phẩm|gắn giỏ hàng|add products?|tag products?)(\\s*\\(\\d+\\s*\\/\\s*\\d+\\))?$/i.test((e.innerText || '').trim())).pop() || null;`;
  if (!(await tr.bamNeuCo(moKhung, 15000))) {
    if (tuDong) {
      await tr.bao('⚠ Không thấy nút Thêm sản phẩm: đăng không gắn');
      return;
    }
    throw new LoiChuotBay(
      'Shopee: không thấy nút "Thêm sản phẩm" ở trang đăng video. Video CHƯA đăng: bỏ gắn sản phẩm rồi đăng lại',
    );
  }
  await ngu(2000);
  await doTrang(tr, 'shopee-chon-san-pham');
  await luuSpKhung(tr); // sản phẩm của shop đang hiện trong khung: lưu vào kho sản phẩm của kênh
  const daChon = [];
  const thoat = async (chu) => {
    if (!(await tr.bamNeuCo(nutTrongHop('/^(hủy|huỷ|đóng|cancel)$/i'), 2000)))
      await tr.phim('Escape', 'Escape', 27);
    await ngu(800);
    if (tuDong) {
      await tr.bao('⚠ ' + chu + ': đăng không gắn');
      return true;
    }
    throw new LoiChuotBay('Shopee: ' + chu + '. Video CHƯA đăng');
  };
  if (tuDong) {
    const ten = await chonTuDongTrongKhung(tr, tuDong, 'Shopee');
    if (!ten) return thoat(`không tìm thấy sản phẩm khớp "${tuDong.ten}"`);
    daChon.push(ten);
  }
  for (const sp of ds) {
    const tuKhoa = String(sp.id || '').trim();
    const ten = String(sp.ten || '').trim();
    await tr.bao(`Tìm sản phẩm: ${ten || tuKhoa}`);
    // Chỉ ô tìm TRONG khung chọn sản phẩm (16/12/2026: khung chưa mở thì từng lấy nhầm ô "Tìm kiếm vị trí" của trang đăng và gõ tên sản phẩm vào đó)
    const oTim = `${KHUNG_HOP} if (!hop) return null; return [...hop.querySelectorAll('input[type="search"], input[placeholder*="ìm"], input[placeholder*="earch"], input[placeholder*="ID"], input[placeholder*="sản phẩm"], input[placeholder*="tên"]')].filter((e) => !/vị trí|vi tri|location|địa điểm|place/i.test((e.placeholder || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.closest('[class*=\"ocation\"], [data-e2e*=\"location\"], [class*=\"poi\"]') ? 'location' : '')))[0] || null;`;
    const coO = await tr.js(`!!(() => { ${oTim} })()`).catch(() => false);
    if (coO) {
      await tr.goVaoO(oTim, 'ô tìm sản phẩm', ten || tuKhoa, {
        xuongDong: false,
      });
      await tr.phim('Enter', 'Enter', 13);
      await ngu(1200);
      await tr.bamNeuCo(nutTrongHop('/^(áp dụng|tìm|tìm kiếm|search|apply)$/i'), 1500);
      await ngu(2000);
      await luuSpKhung(tr);
    }
    const dong = jsDongSanPham(tuKhoa, ten, coO);
    try {
      await tr.viTri(dong, 12000, `sản phẩm "${ten || tuKhoa}" trong danh sách`);
      await tr.bam(dong, `sản phẩm ${ten || tuKhoa}`);
      daChon.push(ten || tuKhoa);
      await ngu(800);
    } catch {
      return thoat(`không tìm thấy sản phẩm "${ten || tuKhoa}" trong shop`);
    }
  }
  for (let i = 0; i < 4; i++) {
    const conHop = await tr.js(`!!(() => { ${KHUNG_HOP} return hop; })()`).catch(() => false);
    if (!conHop) break;
    if (
      !(await tr.bamNeuCo(
        nutTrongHop('/^(xác nhận|confirm|thêm|add|lưu|save|xong|done|chọn|gắn|tiếp|next)$/i'),
        5000,
      ))
    )
      break;
    await ngu(1500);
  }
  if (await tr.js(`!!(() => { ${KHUNG_HOP} return hop; })()`).catch(() => false))
    return thoat('chưa gắn xong sản phẩm (khung chọn sản phẩm không đóng)');
  console.log(`[chuot bay] Shopee: đã gắn ${daChon.join(', ')}`);
  await tr.bao(`✓ Đã gắn ${daChon.length} sản phẩm`);
}

// Chạy trong trang Facebook bằng CDP. Chỉ dùng thông báo hiển thị và URL thước phim cụ thể.
export function docTrangThaiFacebook(hen, truocKhiBam) {
  const thongBao = [
    ...document.querySelectorAll(
      '[role="dialog"], [role="alertdialog"], [role="alert"], [role="status"], [aria-live]',
    ),
  ].filter((el) => {
    const r = el.getBoundingClientRect();
    return (
      r.width > 2 &&
      r.height > 2 &&
      r.bottom > 0 &&
      r.top < innerHeight &&
      getComputedStyle(el).visibility !== 'hidden' &&
      !el.closest('[aria-hidden="true"], #__ldh_cb')
    );
  });
  const chu = (s) =>
    String(s || '')
      .normalize('NFC')
      .trim()
      .replace(/\s+/g, ' ');
  const thongTin = thongBao.map((el) => chu(el.innerText)).filter(Boolean);
  const loi =
    /không thể (tải (ảnh|video) lên|(đăng|chia sẻ|lên lịch)( tải)? (thước phim|video|bài viết))|chưa tải lên ảnh mới nào|no new photos were uploaded|(?:couldn.t|can.t|cannot|unable to) (?:upload (?:the |your )?(?:photo|image|video)|(?:publish|post|share|schedule) (?:the |your )?(?:reel|video|post))|(?:an error occurred|something went wrong|đã xảy ra lỗi)(?:[.!]|$)/i;
  const baoLoi = thongTin.find((s) => s.length <= 500 && loi.test(s));
  if (baoLoi) return { trangThai: 'loi', chu: baoLoi.slice(0, 180) };

  // Một số giao diện hiển thị màn hình "Đang đăng" bằng một div không có role.
  const dong = (document.body?.innerText || '').split('\n').map(chu).filter(Boolean);
  if (
    dong.some((s) =>
      /^(đang (đăng|chia sẻ|xử lý)( (thước phim|video)( của bạn)?)?|(?:posting|publishing|sharing|processing)( (?:your )?(?:reel|video))?)[.…]*$/i.test(
        s,
      ),
    )
  )
    return { trangThai: 'dang' };

  const thanhCong = hen
    ? /(?:thước phim|bài viết)(?: của bạn)? đã được lên lịch|đã lên lịch (?:đăng )?(?:thước phim|bài viết)|(?:your )?(?:reel|post) (?:is|was|has been) scheduled/i
    : /(?:thước phim|bài viết)(?: của bạn)? đã(?: được)? (?:đăng|chia sẻ)(?! lên lịch)|đã (?:đăng|chia sẻ) (?:thước phim|bài viết)|(?:your )?(?:reel|post) (?:is|was|has been) (?:published|posted|shared)/i;
  const link =
    !hen &&
    location.href !== truocKhiBam &&
    /^(?:[\w-]+\.)?facebook\.com$/i.test(location.hostname) &&
    (/^\/reel\/\d+\/?$/.test(location.pathname) ||
      /\/videos\/\d+\/?$/.test(location.pathname) ||
      (/^\/watch\/?$/.test(location.pathname) &&
        /^\d+$/.test(new URLSearchParams(location.search).get('v') || '')))
      ? /^\/watch\/?$/.test(location.pathname)
        ? location.href
        : location.origin + location.pathname
      : '';
  if (link || thongTin.some((s) => s.length <= 500 && thanhCong.test(s)))
    return { trangThai: 'xong', link };
  return { trangThai: 'cho' };
}

async function dangFacebook(tr, { moTa, file, thu, henLuc = 0 }) {
  const tiep = theoChu('div[role="button"], button', ['Tiếp', 'Next']);
  // Chọn video rồi KIỂM TRA Facebook đã nhận file (có nút Tiếp / khung xem video / chữ đang tải). Lỗi 17/12/2026 09:54:
  // vừa chuyển sang Trang thì Facebook tự tải lại trang, ô chọn file cũ bị thay, video chọn vào mất, khung "Thêm video" đứng trống 3 phút.
  // Không thấy nhận trong 25 giây: mở lại trang tạo thước phim rồi chọn lại (tối đa 3 lần).
  const oFile = `return document.querySelector('input[type=file][accept*="video"], input[type=file][accept*=".mp4"], input[type=file][accept*=".mov"]')`;
  const daNhan = `!!((() => { ${tiep} })() || [...document.querySelectorAll('video')].some((v) => { const r = v.getBoundingClientRect(); return r.width > 60 && r.height > 60 && /^blob:|^https?:/.test(v.currentSrc || v.src || ''); })
    || /đang tải lên|uploading|đang xử lý video|processing video|\\d{1,3}\\s?%/i.test((document.querySelector('[role="main"], [role="dialog"], form') || document.body).innerText.slice(0, 4000))
    || !/thêm video|add video|kéo và thả|drag and drop/i.test(document.body.innerText.slice(0, 6000)))`;
  for (let lan = 1; ; lan++) {
    await tr.bao(lan === 1 ? 'Chọn video' : `Chọn lại video (lần ${lan})`);
    await tr.cho(
      () => `!!(() => { ${oFile} })()`,
      40000,
      'Không thấy chỗ tải thước phim của Facebook (nền tảng có thể vừa đổi giao diện)',
    );
    await ngu(1200); // trang còn đang dựng lại (sau khi chuyển Trang) thì ô chọn file có thể bị thay ngay
    await tr.chonFile(oFile, file);
    let nhan = false;
    for (let i = 0; i < 25 && !nhan; i++) {
      await ngu(1000);
      nhan = Boolean(await tr.js(daNhan).catch(() => false));
    }
    if (nhan) break;
    console.log(
      `[chuot bay] Facebook: chọn video lần ${lan} mà Facebook chưa nhận (khung Thêm video vẫn trống)`,
    );
    if (lan >= 3)
      throw new LoiChuotBay(
        'Facebook không nhận video sau 3 lần chọn (khung Thêm video vẫn trống): bấm ↻ Đăng lại ô Facebook',
      );
    await tr.goPopupLa('chọn video').catch(() => false);
    await tr.den('https://www.facebook.com/reels/create/');
    await ngu(3000);
  }
  await tr.bao('Đang tải video lên');
  const chonNut = (nhan) => `const hien = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight &&
      getComputedStyle(el).visibility !== 'hidden' && !el.closest('[aria-hidden="true"], #__ldh_cb');
  };
  const nhan = ${JSON.stringify(nhan)};
  return [...document.querySelectorAll('button, [role="button"]')].reverse().find((el) =>
    hien(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
    [el.innerText, el.getAttribute('aria-label')].some((s) => nhan.includes((s || '').trim().toLowerCase()))
  ) || null;`;
  const nutDang = chonNut(['đăng', 'chia sẻ', 'publish', 'share', 'post']);
  const nutHen = chonNut(['lên lịch đăng bài', 'schedule post', 'schedule reel']);
  // Ô mô tả đang thấy được (không bị bước khác che). Trang cá nhân: ô mô tả ở bước cuối (2 lần Tiếp);
  // Fanpage: ô mô tả "... ơi, bạn đang nghĩ gì thế?" ở ngay bước đầu, chỉ 1 lần Tiếp.
  const o = `return [...document.querySelectorAll('form [contenteditable="true"][role="textbox"], div[contenteditable="true"][role="textbox"]')].find((x) => {
      const r = x.getBoundingClientRect(); if (r.width < 40 || r.height < 15 || r.bottom < 0 || r.top > innerHeight) return false; /* hộp Cài đặt thước phim mới: ô mô tả chỉ rộng ~100px (lỗi 14/12/2026) */
      const p = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 18)); return p && (x === p || x.contains(p) || p.contains(x)); }) || null;`;
  const coO = () => tr.js(`!!(() => { ${o} })()`).catch(() => false);
  // Chờ video tải xong (nút Tiếp sáng lên)
  await tr.viTri(tiep, 120000, 'nút Tiếp');
  for (let i = 0; i < 2 && !(await coO()); i++) {
    if (!(await tr.bamNeuCo(tiep, i ? 20000 : 5000))) break;
    await ngu(1500);
  }
  // Chờ ô mô tả hiện tới 60 giây (máy chậm / video nặng: ô hiện muộn, lỗi 14/12/2026 20:43); vẫn chưa có thì bấm Tiếp thêm 1 lần rồi chờ tiếp
  if (!(await coO())) {
    await tr.bao('Chờ ô mô tả của Facebook hiện ra');
    let thay = false;
    for (let i = 0; i < 60 && !thay; i++) {
      await ngu(1000);
      thay = await coO();
      if (!thay && i === 20) {
        await tr.dongHop().catch(() => {});
        await tr.bamNeuCo(tiep, 3000).catch(() => false);
      }
    }
  }
  await tr.bao('Viết mô tả, hashtag');
  await tr.goVaoO(o, 'ô mô tả thước phim', moTa);
  const daGo = await tr
    .js(`(() => { const e = (() => { ${o} })(); return e ? e.innerText.trim().length : -1; })()`)
    .catch(() => -1);
  console.log(
    `[chuot bay] Facebook: ô mô tả có ${daGo} ký tự (cần ${String(moTa || '').trim().length})`,
  );
  if (moTa && daGo === 0)
    throw new LoiChuotBay('Không gõ được mô tả thước phim (Facebook có thể vừa đổi giao diện)');
  // Còn bước sau (Fanpage: Chỉnh sửa → Cài đặt) thì bấm Tiếp tới khi thấy nút Đăng
  for (let i = 0; i < 2; i++) {
    if (await tr.js(`!!(() => { ${nutDang} })()`).catch(() => false)) break;
    if (!(await tr.bamNeuCo(tiep, 5000))) break;
    await ngu(1500);
  }
  if (!(await tr.js(`!!(() => { ${nutDang} })()`).catch(() => false)))
    await tr.bao('Chờ video tải lên xong');
  await tr.viTri(nutDang, 15 * 60e3, 'nút Đăng (video tải lâu quá)');
  await tr.dongHop();
  if (thu) return { link: '', id: '' };
  const gioHen = henLuc ? await henGioFacebook(tr, henLuc) : null;
  const truocKhiBam = await tr.url();
  await tr.bao(gioHen ? 'Bấm Lên lịch đăng bài' : 'Bấm Đăng');
  // Sau lệnh bấm, kết quả có thể tới muộn. Không gửi lại lệnh dù trình duyệt ngắt kết nối.
  if (tr.viec) tr.viec.da_bam = true;
  await tr.bam(gioHen ? nutHen : nutDang, gioHen ? 'nút Lên lịch đăng bài' : 'nút Đăng');
  const trangThai = `(${docTrangThaiFacebook.toString()})(${Boolean(gioHen)}, ${JSON.stringify(truocKhiBam)})`;
  const batDau = Date.now();
  let coiLaDang = false;
  let soiPopup = batDau + 5000;
  for (;;) {
    if (tr.cdp.ws.readyState !== 1)
      throw new LoiChuotBay(
        'Cửa sổ Facebook đã đóng sau khi gửi. Kiểm tra Thước phim trước khi đăng lại',
      );
    const kq = await tr.js(trangThai).catch(() => null);
    if (kq?.trangThai === 'loi') throw new LoiChuotBay('Facebook báo: ' + kq.chu);
    if (kq?.trangThai === 'xong') {
      if (gioHen)
        return {
          link: '',
          id: '',
          da_hen: true,
          ghi_chu: `Facebook đã xác nhận lịch đăng lúc ${gioHen.chu}`,
        };
      return { link: kq.link, id: '' };
    }
    if (kq?.trangThai === 'dang' && !coiLaDang) {
      coiLaDang = true;
      await tr.bao('Facebook đang xử lý thước phim');
    }
    const bayGio = Date.now();
    if (bayGio - batDau >= (coiLaDang ? 8 : 3) * 60e3)
      throw new LoiChuotBay(
        coiLaDang
          ? 'Facebook vẫn báo Đang đăng sau 8 phút. Kiểm tra Thước phim của kênh trước khi đăng lại'
          : 'Facebook chưa xác nhận sau khi gửi. Kiểm tra Thước phim của kênh trước khi đăng lại',
      );
    if (bayGio >= soiPopup && kq?.trangThai === 'cho') {
      soiPopup = bayGio + 5000;
      await tr.goPopupLa('sau khi gửi thước phim').catch(() => false);
    }
    await ngu(1000);
  }
}

// ---------- Hỏi AI chat miễn phí bằng đăng nhập sẵn của kênh (Gemini cho YouTube / Google, Meta AI cho Facebook) ----------
// Chỉ viết tiêu đề / mô tả. Chạy trong trình duyệt ngầm của chính kênh đó, CHỈ khi kênh đang rảnh (không đang đăng, không mở cửa sổ đăng nhập).
const CHAT_WEB = {
  youtube: {
    ten: 'Gemini',
    url: 'https://gemini.google.com/app',
    chuaDn: /accounts\.google\.com|\/signin|ServiceLogin/i,
    o: 'rich-textarea .ql-editor, div.ql-editor[contenteditable="true"], div[contenteditable="true"][role="textbox"]',
    gui: 'button.send-button, button[aria-label*="Gửi"], button[aria-label*="Send"]',
    dung: 'button[aria-label*="Dừng"], button[aria-label*="Stop"], .stop-icon',
    tra: 'model-response message-content, model-response .markdown, .model-response-text',
  },
  facebook: {
    ten: 'Meta AI',
    url: 'https://www.meta.ai/',
    chuaDn: /facebook\.com\/(login|checkpoint)|\/login/i,
    o: 'div[role="textbox"][contenteditable="true"], div[contenteditable="true"][aria-label], textarea',
    gui: 'div[aria-label*="Gửi"][role="button"], div[aria-label*="Send"][role="button"], button[aria-label*="Gửi"], button[aria-label*="Send"]',
    dung: 'div[aria-label*="Dừng"], div[aria-label*="Stop"], button[aria-label*="Stop"]',
    tra: '',
  },
};
export const coChatWeb = (nt) => Boolean(CHAT_WEB[nt]);
// Kênh rảnh: không có việc đăng đang chạy, không mở cửa sổ đăng nhập, trình duyệt của kênh không đang mở
export function kenhRanh(kid) {
  if (CHI_HUY.viec.some((v) => v.kid === kid && ['dang', 'cho'].includes(v.trang_thai)))
    return false;
  if (dangMoDangNhap(kid) || KHACH.has(kid)) return false;
  const dm = DANG_MO.get(kid);
  return !(dm && dm.tien_trinh.exitCode === null);
}
export async function hoiChatWeb(kid, loiNhac, { thoiGian = 150000, ten = '' } = {}) {
  const nt = ntCua(kid);
  const c = CHAT_WEB[nt];
  if (!c) throw new LoiChuotBay('Nền tảng này chưa có AI chat');
  if (!kenhRanh(kid)) throw new LoiChuotBay('Kênh đang bận đăng, chờ lượt sau');
  // Ô chat gửi đi ngay khi gặp xuống dòng: gộp cả lời nhắc thành 1 dòng (⏎ = xuống dòng)
  loiNhac = String(loiNhac).replace(/\s*\r?\n\s*/g, ' ⏎ ');
  const het = Date.now() + thoiGian;
  let tr;
  try {
    // Chạy NGẦM (anh Huy 15/12/2026): cửa sổ đặt ngoài màn hình, không nhảy lên trước mặt khách. Chỉ lần đăng nhập AI đầu tiên mới hiện cửa sổ (đường khác)
    NEN.add(kid);
    tr = await moTrinhDuyet(kid, c.url, { hien: false });
    const chuDong = [
      `🔥 AI đang săn tiêu đề GÂY VIRAL${ten ? ` cho "${String(ten).slice(0, 34)}"` : ''}`,
      '🕵️ Đang soi tiêu đề của ĐỐI THỦ cùng ngành, xem ai kéo view mạnh nhất',
      '⚔️ Đang so tiêu đề của bạn với đối thủ để chọn câu thắng',
      '✍️ Đang chốt tiêu đề + mô tả đánh trúng người xem, sắp xong',
    ];
    await tr.bao(chuDong[0]).catch(() => {});
    // 1) chờ ô nhập (hoặc biết là chưa đăng nhập)
    const tim = `(() => { if (${c.chuaDn}.test(location.href)) return 'DANG_NHAP'; return document.querySelector(${JSON.stringify(c.o)}) ? 'OK' : ''; })()`;
    let s = '';
    while (Date.now() < het && !s) {
      s = await tr.js(tim).catch(() => '');
      if (!s) await ngu(1000);
    }
    if (s === 'DANG_NHAP')
      throw new LoiChuotBay(
        `${c.ten} cần đăng nhập lại ${nt === 'youtube' ? 'Google' : 'Facebook'}`,
      );
    if (s !== 'OK')
      throw new LoiChuotBay(
        `${c.ten} không hiện ô nhập (có thể cần đồng ý điều khoản lần đầu hoặc chưa mở ở khu vực này)`,
      );
    // 2) gõ lời nhắc (insertText: gõ 1 lần cả đoạn dài)
    const truoc = await tr.js('document.body.innerText.length');
    await tr.js(
      `(() => { const e = document.querySelector(${JSON.stringify(c.o)}); e.focus(); if (e.isContentEditable) { document.execCommand('selectAll'); document.execCommand('delete'); document.execCommand('insertText', false, ${JSON.stringify(loiNhac)}); } else { e.value = ${JSON.stringify(loiNhac)}; e.dispatchEvent(new Event('input', { bubbles: true })); } return true; })()`,
    );
    await ngu(800);
    // 3) gửi: bấm nút Gửi, không thấy thì nhấn Enter
    const bam = await tr
      .js(
        `(() => { const b = [...document.querySelectorAll(${JSON.stringify(c.gui)})].find((x) => !x.disabled && x.getAttribute('aria-disabled') !== 'true'); if (!b) return false; b.click(); return true; })()`,
      )
      .catch(() => false);
    if (!bam) {
      for (const type of ['keyDown', 'keyUp'])
        await tr.cdp
          .gui(
            'Input.dispatchKeyEvent',
            {
              type,
              key: 'Enter',
              code: 'Enter',
              windowsVirtualKeyCode: 13,
              ...(type === 'keyDown' ? { text: '\r' } : {}),
            },
            5000,
          )
          .catch(() => {});
    }
    // 4) chờ câu trả lời đứng yên
    const doc = `(() => {
      const dung = ${c.dung ? `!!document.querySelector(${JSON.stringify(c.dung)})` : 'false'};
      let chu = '';
      ${c.tra ? `const ds = [...document.querySelectorAll(${JSON.stringify(c.tra)})]; chu = ds.length ? ds[ds.length - 1].innerText : '';` : `const b = document.body.innerText; const m = ${JSON.stringify(loiNhac.slice(-40))}; const i = b.lastIndexOf(m); chu = i >= 0 ? b.slice(i + m.length) : (b.length > ${truoc} ? b.slice(${truoc}) : '');`}
      return { dung, chu: String(chu || '').trim() };
    })()`;
    let cu = '';
    let yen = 0;
    await ngu(3000);
    let nhip = 0;
    while (Date.now() < het) {
      if (nhip % 3 === 0)
        await tr
          .bao(chuDong[Math.min(chuDong.length - 1, 1 + Math.floor(nhip / 3))])
          .catch(() => {});
      nhip++;
      const r = await tr.js(doc).catch(() => null);
      if (r && r.chu && !r.dung && r.chu === cu) {
        if (++yen >= 3) {
          await tr.bao('✓ Đã chốt tiêu đề mạnh nhất').catch(() => {});
          await ngu(1200);
          return r.chu;
        }
      } else {
        yen = 0;
        cu = r?.chu || cu;
      }
      await ngu(2000);
    }
    if (cu && cu.length > 40) return cu;
    throw new LoiChuotBay(`${c.ten} trả lời quá lâu`);
  } finally {
    NEN.delete(kid);
    try {
      tr?.cdp.dong();
    } catch {
      /* đã đóng */
    }
    await dongNen(kid).catch(() => {});
  }
}
