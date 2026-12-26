// LUU DINH HUNG: máy chủ chạy trên máy tính.
//   - Giao diện máy tính:  http://localhost:7799   (chỉ mở được trên chính máy này)
//   - Điện thoại quét QR:  http://<IP mạng LAN>:7799/dt  (cần mã ghép trong QR)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import QRCode from 'qrcode';
import {
  GOC,
  DU_LIEU,
  caiDat,
  luuCaiDat,
  banCfg,
  docJson,
  ghiJson,
  biMatKenh,
} from './src/config.mjs';

import * as V from './src/jobs.mjs';
import { datCongStudio, openStudio, stopStudio } from './src/studio-integration.mjs';
import * as TVB from './src/cover-library.mjs';
import * as BD from './src/cover-design.mjs';
import * as DT from './src/competitors.mjs';
import * as KN from './src/connections.mjs';
import * as AI from './src/ai.mjs';
import * as XL from './src/media.mjs';
import * as KB from './src/video-scripts.mjs';
import * as LX from './src/views.mjs';
import * as KK from './src/channel-health.mjs';
import * as KS from './src/channel-audit.mjs';
import * as SOAT from './src/content-policy.mjs';
import * as GTD from './src/gemini-setup.mjs';

import * as LICH from './src/schedule.mjs';
import * as KENH from './src/channels.mjs';
import * as HS from './src/profiles.mjs';

import * as CB from './src/browser-automation.mjs';
import * as BDT from './src/notifications.mjs';
import * as DANG from './src/publisher.mjs';
import * as TC from './src/publish-options.mjs';
import * as TX from './src/remote-access.mjs';
import * as SP from './src/shopee.mjs';
import * as KHO from './src/products.mjs';
import * as LSP from './src/product-links.mjs';
import * as INBOX from './src/inbox.mjs';
import * as DESKTOP from './src/desktop-browser.mjs';

const WEB = path.join(GOC, 'web');
const KHONG_MO = process.argv.includes('--no-open');
const TEN_NT = {
  youtube: 'YouTube',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  shopee: 'Shopee',
};
let CONG = 0;

// ---------- Điện thoại đã ghép ----------
const FILE_TB = path.join(DU_LIEU, 'thiet-bi.json');
const THIET_BI = docJson(FILE_TB, []);
const luuTB = () => ghiJson(FILE_TB, THIET_BI);
const bam = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
// Mã ghép trong QR: 15 phút đổi 1 lần, mã vừa đổi vẫn dùng được thêm 15 phút
// (mã đang hiện trên màn hình luôn còn ít nhất 15 phút). Bấm "Đổi mã" thì mọi mã cũ mất hiệu lực ngay.
const DOI_MA_SAU = 15 * 60 * 1000;
let maGhep = { ma: '', het: 0, doi_luc: 0 };
let maGhepCu = { ma: '', het: 0 };
function maGhepHienTai(moi = false) {
  if (moi || !maGhep.ma || maGhep.doi_luc < Date.now()) {
    maGhepCu = moi ? { ma: '', het: 0 } : { ma: maGhep.ma, het: maGhep.het };
    maGhep = {
      ma: crypto.randomBytes(9).toString('base64url'),
      doi_luc: Date.now() + DOI_MA_SAU,
      het: Date.now() + 2 * DOI_MA_SAU,
    };
  }
  return maGhep;
}
function dungMaGhep(ma) {
  const a = Buffer.from(String(ma || ''));
  return [maGhep, maGhepCu].some((m) => {
    const b = Buffer.from(m.ma);
    return m.ma && m.het > Date.now() && a.length === b.length && crypto.timingSafeEqual(a, b);
  });
}

// ---------- Mạng LAN ----------
function dsIpLan() {
  const out = [];
  for (const [ten, ds] of Object.entries(os.networkInterfaces())) {
    for (const a of ds || []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      const ao =
        /vEthernet|VirtualBox|VMware|Hyper-V|WSL|Loopback|Bluetooth|Tailscale|ZeroTier|Radmin|Hamachi|TAP|Npcap/i.test(
          ten,
        );
      const loai = /^192\.168\./.test(a.address)
        ? 0
        : /^10\./.test(a.address)
          ? 1
          : /^172\.(1[6-9]|2\d|3[01])\./.test(a.address)
            ? 2
            : 3;
      out.push({ ten, ip: a.address, uu_tien: loai + (ao ? 10 : 0) });
    }
  }
  return out.sort((x, y) => x.uu_tien - y.uu_tien);
}
function ipLan() {
  const ds = dsIpLan();
  const chon = caiDat().ip_lan;
  if (chon && ds.some((x) => x.ip === chon)) return chon;
  return ds[0]?.ip || '127.0.0.1';
}
const urlDt = () => `http://${ipLan()}:${CONG}/dt`;
let qrCache = { u: '', data: '' };
async function anhQr(u) {
  if (qrCache.u !== u)
    qrCache = {
      u,
      data: await QRCode.toDataURL(u, {
        margin: 1,
        width: 380,
        errorCorrectionLevel: 'M',
        color: { dark: '#1b1f3b', light: '#ffffff' },
      }),
    };
  return qrCache.data;
}

// ---------- Tiện ích HTTP ----------
function json(res, code, obj) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': b.length,
    'Cache-Control': 'no-store',
  });
  res.end(b);
}
function loi(trang, thongBao) {
  return Object.assign(new Error(thongBao), { trang });
}
async function docThan(req, max = 2 * 1024 * 1024) {
  const phan = [];
  let n = 0;
  for await (const c of req) {
    n += c.length;
    if (n > max) throw loi(413, 'Dữ liệu quá lớn');
    phan.push(c);
  }
  const s = Buffer.concat(phan).toString('utf8');
  if (!s) return {};
  try {
    return JSON.parse(s);
  } catch {
    throw loi(400, 'Dữ liệu gửi lên không đúng');
  }
}
const KIEU = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};
function guiTinh(res, ten) {
  const f = path.resolve(WEB, ten);
  if (!f.startsWith(WEB + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile())
    return json(res, 404, { loi: 'Không có trang này' });
  const b = fs.readFileSync(f);
  // Trang tiếng Việt: báo rõ ngôn ngữ để trình duyệt không hiện bảng "Dịch trang này"
  const html = path.extname(f).toLowerCase() === '.html' ? { 'Content-Language': 'vi' } : {};
  res.writeHead(200, {
    'Content-Type': KIEU[path.extname(f).toLowerCase()] || 'application/octet-stream',
    'Content-Length': b.length,
    'Cache-Control': 'no-cache',
    ...html,
  });
  res.end(b);
}
function guiFile(req, res, file, { ten, riengTu } = {}) {
  const st = file && fs.statSync(file, { throwIfNoEntry: false });
  if (!st?.isFile()) return json(res, 404, { loi: 'Không thấy file' });
  const ext = path.extname(file).toLowerCase();
  const kieu = KIEU[ext] || V.KIEU_CHUYEN[ext] || 'application/octet-stream';
  const headers = {
    'Content-Type': kieu,
    'Cache-Control': riengTu ? 'private, no-store' : 'private, max-age=60',
    ...(ten
      ? {
          'Content-Disposition':
            "attachment; filename*=UTF-8''" +
            encodeURIComponent(ten.toWellFormed()).replace(
              /['()*]/g,
              (c) => '%' + c.charCodeAt(0).toString(16),
            ),
        }
      : {}),
  };
  const stream = (options) => {
    const input = fs.createReadStream(file, options);
    res.once('close', () => input.destroy());
    input.once('error', (error) => res.destroy(error));
    return input.pipe(res);
  };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] || m[2])) {
    let dau = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]));
    let cuoi = m[1] && m[2] ? Number(m[2]) : st.size - 1;
    cuoi = Math.min(cuoi, st.size - 1);
    if (dau >= st.size || dau > cuoi) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
      return res.end();
    }
    res.writeHead(206, {
      ...headers,
      'Content-Length': cuoi - dau + 1,
      'Content-Range': `bytes ${dau}-${cuoi}/${st.size}`,
      'Accept-Ranges': 'bytes',
    });
    return stream({ start: dau, end: cuoi });
  }
  res.writeHead(200, {
    ...headers,
    'Content-Length': st.size,
    'Accept-Ranges': 'bytes',
  });
  stream();
}
function trangThongBao(res, ok, thongBao) {
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        })[c],
    );
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LUU DINH HUNG</title>
<style>body{font-family:"Segoe UI",Roboto,Arial,sans-serif;background:#f5f6fb;color:#1b1f3b;display:grid;place-items:center;min-height:100vh;margin:0}
.h{background:#fff;border-radius:18px;padding:32px 36px;max-width:460px;box-shadow:0 10px 40px rgba(27,31,59,.12);text-align:center}
.i{font-size:46px}.t{font-size:19px;font-weight:600;margin:10px 0 6px}.p{color:#6b7190;font-size:14px}a{color:#ff5a36}</style></head>
<body><div class="h"><div class="i">${ok ? '✅' : '⚠️'}</div><div class="t">${esc(thongBao)}</div>
<div class="p">${ok ? 'Đóng tab này và quay lại phần mềm.' : 'Quay lại phần mềm và bấm Kết nối lại.'}</div>
<p><a href="http://localhost:${CONG}/">Mở LUU DINH HUNG</a></p></div><script>setTimeout(()=>{try{window.close()}catch(e){}},${ok ? 2500 : 60000})</script></body></html>`;
  res.writeHead(ok ? 200 : 400, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(html);
}

function laLoopback(req) {
  const a = req.socket.remoteAddress || '';
  // đi qua đường hầm gửi từ xa (Cloudflare) thì tuy tới từ 127.0.0.1 nhưng là người ngoài
  return (a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1') && !TX.quaDuongHam(req);
}
// Chặn trang web lạ đọc dữ liệu qua tên miền trỏ về máy (DNS rebinding): Host phải là localhost
function laMayNay(req) {
  const h = String(req.headers.host || '').toLowerCase();
  return laLoopback(req) && [`localhost:${CONG}`, `127.0.0.1:${CONG}`, `[::1]:${CONG}`].includes(h);
}
function thietBiTu(req, url) {
  const t = req.headers['x-ldh-t'] || url.searchParams.get('t');
  if (!t) return null;
  const h = bam(t);
  const tb = THIET_BI.find((x) => x.bam === h);
  if (tb && Date.now() - (tb.lan_cuoi || 0) > 60000) {
    tb.lan_cuoi = Date.now();
    luuTB();
  }
  return tb || null;
}
function moTrinhDuyet(u) {
  if (process.platform === 'win32')
    spawn('cmd', ['/c', 'start', '""', u], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      windowsVerbatimArguments: true,
    }).unref();
}
function moThuMuc(file, chon = true) {
  if (process.platform !== 'win32') return;
  const lenh = chon ? `/select,"${file}"` : `"${file}"`;
  spawn('explorer.exe', [lenh], {
    detached: true,
    stdio: 'ignore',
    windowsVerbatimArguments: true,
  }).unref();
}

// ---------- Nhận file (điện thoại + kéo thả trên máy tính) ----------
const dangGhi = new Set();
// Lượt gửi (điện thoại chọn nhiều file 1 lần) đã bị hủy ở máy tính: file nào của lượt đó bắt đầu gửi sau đó đều bị từ chối
const LO_HUY = new Set();
const LO_HUY_LUC = new Map();
async function batDauTaiLen(req, res, nguon, tb) {
  const b = await docThan(req);
  if (!b.ten) throw loi(400, 'Thiếu tên file');
  if (b.lo?.id && LO_HUY.has(String(b.lo.id)))
    return json(res, 409, {
      loi: 'Máy tính đã hủy cả lượt gửi này',
      huy: true,
      huy_lo: true,
    });
  const guiDen = nguon === 'may-tinh' ? String(b.gui_den || '') : '';
  if (guiDen && !THIET_BI.some((x) => x.id === guiDen))
    throw loi(404, 'Điện thoại nhận chưa kết nối');
  const job = thu(() =>
    V.taoHoacTiepTuc({
      ten: String(b.ten),
      kich_thuoc: b.kich_thuoc,
      loai: String(b.loai || ''),
      sua_luc: Number(b.sua_luc) || 0,
      dau: String(b.dau || ''),
      ghi_chu: b.ghi_chu,
      ho_so: b.ho_so,
      nen_tang: b.nen_tang,
      sau_ai: b.sau_ai,
      tu_dang: b.tu_dang,
      nguon,
      thiet_bi: tb?.id || 'may-tinh',
      ten_thiet_bi: tb?.ten || 'Máy tính',
      lo: b.lo,
      studio: b.studio,
      gui_den: guiDen,
    }),
  );
  // Đường gửi: qua đường hầm Internet hay gửi thẳng trong Wi-Fi nhà (hiện ở khung Đang nhận để biết vì sao nhanh / chậm)
  job.duong = TX.quaDuongHam(req) ? 'internet' : laLoopback(req) ? 'may-nay' : 'lan';
  json(res, 200, {
    id: job.id,
    da_nhan: V.daNhan(job),
    xong: job.trang_thai !== 'dang-tai',
    song_song: 4,
  });
}

// Gửi song song: mỗi phần ghi ra file phụ, đủ phần nào liền mạch thì ghép nối vào file chính (lần lượt, không chen nhau)
const HANG_GHEP = new Map();
async function ghepPhan(job) {
  const lam = async () => {
    if (job.trang_thai !== 'dang-tai') return;
    for (;;) {
      const n = V.daNhan(job);
      const p = V.phanCho(job).find((x) => x.tu === n);
      if (!p) {
        // phần đã nằm gọn trong file chính (gửi lại trùng): bỏ
        for (const c of V.phanCho(job)) if (c.tu < n) fs.rmSync(c.file, { force: true });
        break;
      }
      await new Promise((ok, hong) => {
        const r = fs.createReadStream(p.file);
        const w = fs.createWriteStream(job.file_tam, { flags: 'a' });
        r.on('error', hong);
        w.on('error', hong);
        w.on('close', ok);
        r.pipe(w);
      });
      fs.rmSync(p.file, { force: true });
    }
    if (V.daNhan(job) >= job.kich_thuoc && job.trang_thai === 'dang-tai') {
      V.xoaPhanPhu(job);
      V.taiXong(job);
    }
  };
  const truoc = HANG_GHEP.get(job.id) || Promise.resolve();
  const nay = truoc.then(lam, lam);
  HANG_GHEP.set(job.id, nay);
  try {
    await nay;
  } finally {
    if (HANG_GHEP.get(job.id) === nay) HANG_GHEP.delete(job.id);
  }
}
// Điện thoại hỏi máy tính đã nhận được bao nhiêu byte (kể cả khúc đang ghi dở): để biết khúc đang "bay" có thật sự tới không
function tienDoNhan(res, id) {
  const job = V.lay(id);
  if (!job) return json(res, 200, { huy: true });
  let nhan = V.daNhan(job);
  if (job.trang_thai === 'dang-tai' && job.file_tam) {
    const goc = path.basename(job.file_tam) + '.p';
    try {
      for (const x of fs.readdirSync(path.dirname(job.file_tam)))
        if (x.startsWith(goc)) {
          try {
            nhan += fs.statSync(path.join(path.dirname(job.file_tam), x)).size;
          } catch {
            /* vừa ghép */
          }
        }
    } catch {
      /* chưa có thư mục */
    }
  }
  json(res, 200, {
    nhan,
    xong: job.trang_thai !== 'dang-tai',
    lan_cuoi: V.lanCuoiNhan(job),
  });
}
// Ghi nhật ký mọi khúc nhận (để lần ra điện thoại đứng ở đâu): nhat-ky.txt trong thư mục dữ liệu
function nkKhuc(job, kieu, tu, kq) {
  console.log(`[nhan khuc] ${job?.ten_goc || '?'} ${kieu} tu=${tu}: ${kq}`);
}
async function nhanPhan(req, res, id, tu) {
  const job = V.lay(id);
  const t0nk = Date.now();
  res.on('finish', () =>
    nkKhuc(
      job,
      'song-song',
      tu,
      `HTTP ${res.statusCode} sau ${((Date.now() - t0nk) / 1000).toFixed(1)}s, ${req.headers['content-length'] || '?'} byte`,
    ),
  );
  if (!job || job.trang_thai !== 'dang-tai') {
    req.resume();
    return json(res, 409, {
      loi: job ? 'File đã nhận xong' : 'Đã hủy gửi file này',
      da_nhan: job?.kich_thuoc || 0,
      xong: Boolean(job),
      huy: !job,
    });
  }
  if (job.tam_dung) {
    req.resume();
    return json(res, 423, { tam_dung: true, da_nhan: V.daNhan(job) });
  }
  if (!Number.isInteger(tu) || tu < 0 || tu >= job.kich_thuoc) {
    req.resume();
    return json(res, 400, { loi: 'Vị trí phần sai' });
  }
  if (tu < V.daNhan(job)) {
    req.resume(); // đã có rồi
    return json(res, 200, { da_nhan: V.daNhan(job), xong: false, trung: true });
  }
  const dich = `${job.file_tam}.p${tu}`;
  const tam = `${dich}.${crypto.randomBytes(4).toString('hex')}.ghi`;
  const dai = Number(req.headers['content-length']) || 0;
  await new Promise((ok, hong) => {
    const ws = fs.createWriteStream(tam);
    let n = 0;
    let loiGap = null;
    const hongRoi = (e) => {
      if (loiGap) return;
      loiGap = e;
      console.log(
        `[nhan file] ${job.ten_goc} phần tu=${tu}: ${e.message}, nhận ${n}/${dai} byte, từ ${job.ten_thiet_bi || '?'}`,
      );
      req.unpipe(ws);
      ws.destroy();
    };
    req.on('data', (d) => {
      n += d.length;
      if (n > 64 * 1024 * 1024 || tu + n > job.kich_thuoc) {
        hongRoi(loi(413, 'Phần gửi lên vượt kích thước file'));
        req.destroy();
      }
    });
    req.on('aborted', () => hongRoi(loi(400, 'Mất kết nối giữa chừng')));
    req.on('error', (e) => hongRoi(e));
    ws.on('error', (e) => hongRoi(e));
    ws.on('close', () => {
      if (!loiGap && dai && n !== dai) loiGap = loi(400, 'Phần gửi lên bị thiếu');
      if (loiGap) {
        fs.rmSync(tam, { force: true });
        return hong(loiGap);
      }
      ok();
    });
    req.pipe(ws);
  });
  if (V.lay(id) !== job || job.trang_thai !== 'dang-tai') {
    fs.rmSync(tam, { force: true });
    return json(res, 409, { loi: 'Đã hủy gửi file này', huy: true });
  }
  fs.renameSync(tam, dich);
  await ghepPhan(job);
  json(res, 200, {
    da_nhan: V.daNhan(job),
    xong: job.trang_thai !== 'dang-tai',
  });
}
async function nhanKhuc(req, res, id, tu) {
  const job = V.lay(id);
  const t0nk = Date.now();
  res.on('finish', () =>
    nkKhuc(
      job,
      'lan-luot',
      tu,
      `HTTP ${res.statusCode} sau ${((Date.now() - t0nk) / 1000).toFixed(1)}s, ${req.headers['content-length'] || '?'} byte`,
    ),
  );
  if (!job || job.trang_thai !== 'dang-tai') {
    req.resume();
    return json(res, 409, {
      loi: job ? 'File đã nhận xong' : 'Đã hủy gửi file này',
      da_nhan: job?.kich_thuoc || 0,
      xong: Boolean(job),
      huy: !job,
    });
  }
  if (job.tam_dung) {
    req.resume();
    return json(res, 423, { tam_dung: true, da_nhan: V.daNhan(job) });
  }
  if (dangGhi.has(id)) {
    req.resume();
    return json(res, 409, {
      loi: 'Đang ghi phần khác của file này',
      da_nhan: V.daNhan(job),
    });
  }
  // đang ghép phần gửi song song cũ vào file chính: chờ xong rồi mới ghi tiếp (không ghi chen nhau)
  await (HANG_GHEP.get(id) || Promise.resolve()).catch(() => {});
  const hienCo = V.daNhan(job);
  if (tu !== hienCo) {
    req.resume();
    return json(res, 409, { da_nhan: hienCo });
  }
  dangGhi.add(id);
  try {
    await new Promise((ok, hong) => {
      const ws = fs.createWriteStream(job.file_tam, { flags: 'a' });
      let n = 0;
      let loiGap = null;
      // Gặp lỗi (điện thoại rớt mạng, khóa màn hình...) thì đóng file trước, chờ file đóng HẲN rồi mới báo lỗi:
      // để lượt gửi tiếp theo đo đúng phần đã nhận, không bị phần đang ghi dở chen vào sau.
      const hongRoi = (e) => {
        if (loiGap) return;
        loiGap = e;
        console.log(
          `[nhan file] ${job.ten_goc} khúc tu=${hienCo}: ${e.message}, nhận ${n} byte, từ ${job.ten_thiet_bi || '?'}`,
        );
        req.unpipe(ws);
        ws.destroy();
      };
      req.on('data', (d) => {
        n += d.length;
        if (n > 64 * 1024 * 1024 || hienCo + n > job.kich_thuoc) {
          hongRoi(loi(413, 'Phần gửi lên vượt kích thước file'));
          req.destroy();
        }
      });
      req.on('aborted', () => hongRoi(loi(400, 'Mất kết nối giữa chừng')));
      req.on('error', (e) => hongRoi(e));
      ws.on('error', (e) => hongRoi(e));
      ws.on('close', () => (loiGap ? hong(loiGap) : ok()));
      req.pipe(ws);
    });
  } finally {
    dangGhi.delete(id);
  }
  // ghép luôn các phần gửi song song trước đó nằm ngay sau (nếu có), đủ thì xong
  await ghepPhan(job);
  json(res, 200, {
    da_nhan: V.daNhan(job),
    xong: job.trang_thai !== 'dang-tai',
  });
}

// Lỗi do người dùng (chưa chọn nền tảng, video đang xử lý...) trả mã 400 kèm câu báo, không phải lỗi máy chủ
function thu(lam) {
  try {
    return lam();
  } catch (e) {
    throw e.trang ? e : loi(400, e.message);
  }
}

// ---------- Việc trên từng video (dùng chung máy tính + điện thoại) ----------
async function apiViec(req, res, url, phan, choDt, tb) {
  const [, id, viec] = phan; // viec/<id>/<viec>
  const job = V.lay(id);
  if (!job || (choDt && job.gui_den)) throw loi(404, 'Không thấy file này');
  const xem = () => V.xem(job, choDt, tb?.id);
  if (req.method === 'GET' && viec === 'anh-bia') return guiFile(req, res, V.duongAnhBia(job));
  if (req.method === 'GET' && viec === 'bia-mau') {
    const i = Number(new URL(req.url, 'http://x').searchParams.get('i') || 0);
    return guiFile(req, res, V.biaMau(job)[i] || '');
  }
  if (req.method === 'GET' && viec === 'video') {
    if (
      choDt &&
      (job.loai !== 'video' ||
        job.chi_chuyen ||
        (job.studio && !job.studio.xong) ||
        !['cho-duyet', 'dang-dang', 'da-hen', 'xong', 'loi'].includes(job.trang_thai) ||
        !job.noi_dung ||
        !V.KIEU_CHUYEN[path.extname(job.file || '').toLowerCase()])
    )
      throw loi(404, 'Video xem trước chưa sẵn sàng');
    return guiFile(req, res, job.file, { riengTu: choDt });
  }
  // Ảnh chụp cửa sổ đăng lúc lỗi của 1 kênh
  if (req.method === 'GET' && viec === 'anh-loi' && !choDt) {
    const p =
      job.dang?.[new URL(req.url, 'http://x').searchParams.get('kenh') || '']?.anh_loi || '';
    if (!p || !CB.laAnhLoi(p)) throw loi(404, 'Không có ảnh lúc lỗi');
    return guiFile(req, res, p);
  }
  if (req.method !== 'POST') throw loi(405, 'Sai phương thức');
  const b = await docThan(req);
  // 👁 Mở trang đang đăng / trang lúc lỗi của 1 kênh (cửa sổ còn mở thì đưa lên trước, đã đóng thì mở lại đúng link)
  if (viec === 'xem-loi' && !choDt) {
    const kid = String(b.kenh || '');
    if (!HS.kenh(kid)) throw loi(404, 'Không thấy kênh này');
    try {
      return json(res, 200, {
        ok: true,
        ...(await CB.xemTrangLoi(kid, job.dang?.[kid]?.url_loi || '')),
      });
    } catch (e) {
      throw loi(400, e.message);
    }
  }
  const luuTruoc = () => {
    if (b.noi_dung || b.nen_tang || b.tuy_chon || b.bia_chon !== undefined)
      V.capNhat(id, {
        noi_dung: b.noi_dung,
        nen_tang: b.nen_tang,
        tuy_chon: b.tuy_chon,
        bia_chon: b.bia_chon,
      });
  };
  // Chuyển video sang hồ sơ khác (kênh tick lại theo hồ sơ mới)
  if (viec === 'tam-dung') {
    thu(() => V.tamDung(id, b.bat !== false));
    return json(res, 200, { ok: true, viec: xem() });
  }
  if (viec === 'chuyen-ho-so') {
    thu(() => V.capNhat(id, { ho_so: String(b.ho_so || '') }));
    return json(res, 200, { ok: true, viec: xem() });
  }
  if (viec === 'luu') {
    thu(() => V.capNhat(id, b));
    return json(res, 200, { ok: true, viec: xem() });
  }
  // 🎲 Làm 3 mẫu ảnh bìa khác (cùng chữ, mẫu mới từ thư viện, không gọi AI)
  if (viec === 'bia-khac') {
    try {
      await V.lamLaiBia(id);
    } catch (e) {
      throw e.trang ? e : loi(400, e.message);
    }
    return json(res, 200, { ok: true, viec: xem() });
  }
  if (viec === 'doi-thu') {
    const job = V.lay(id);
    if (!job) throw loi(404, 'Không thấy video');
    const kq = await DT.timViral(job, { lamMoi: Boolean(b.lam_moi) }).catch((e) => {
      throw loi(400, e.message);
    });
    return json(res, 200, { ok: true, ...kq });
  }
  if (viec === 'phan-tich') {
    thu(() => V.phanTich(id));
    return json(res, 200, { ok: true });
  }
  if (viec === 'ai-lai') {
    if (b.ghi_chu !== undefined) V.capNhat(id, { ghi_chu: String(b.ghi_chu) });
    thu(() =>
      V.aiVietLai(id, b.yeu_cau, ['tieu_de', 'mo_ta', 'hashtag'].includes(b.phan) ? b.phan : ''),
    );
    return json(res, 200, { ok: true });
  }
  // 🩺 Cổng kiểm từ cấm trước khi đăng: máy tính gửi kiem_vp, còn từ ĐỎ ở nền tảng sắp đăng thì trả 409 để hỏi lại
  if ((viec === 'dang' || viec === 'hen') && b.kiem_vp && !choDt) {
    const nd = b.noi_dung || job.noi_dung || {};
    const chon =
      Array.isArray(b.chon) && b.chon.length
        ? b.chon
        : Object.keys(job.nen_tang || {}).filter((k) => job.nen_tang[k]);
    const tim = [];
    for (const nt of new Set(chon.map((k) => HS.ntCua(k)))) {
      const r = SOAT.soatNoiDung(nd[nt] || {}, nt);
      for (const h of [...r.tieu_de, ...r.hook, ...r.mo_ta, ...r.hashtag])
        if (h.muc === 'do') tim.push(`${HS.TEN_NT[nt] || nt}: "${h.tu}" (${h.ten_nhom})`);
    }
    if (tim.length)
      return json(res, 409, {
        ok: false,
        ma: 'VI_PHAM',
        loi: `Còn ${tim.length} từ dễ bị gỡ`,
        vi_pham: [...new Set(tim)].slice(0, 8),
      });
  }
  if (viec === 'duyet-va-dang' && choDt) {
    const ban = V.banDuyetDt(job);
    if (!ban || ban !== b.ban_duyet)
      throw loi(409, 'Bản duyệt đã thay đổi. Hãy mở lại video, ảnh bìa và caption để kiểm tra');
    if (job.bia_chon === -1) throw loi(400, 'Chọn ảnh bìa cho bản duyệt');
    if (!['video', 'bia', 'caption'].every((muc) => b.duyet?.[muc] === true))
      throw loi(400, 'Xác nhận đủ video, ảnh bìa và caption trước khi đăng');
    const ds = thu(() => {
      luuTruoc();
      return V.dang(id, b.chon, true);
    });
    return json(res, 200, { ok: true, dang: ds, viec: xem() });
  }
  if (viec === 'dang') {
    const ds = thu(() => {
      luuTruoc();
      return V.dang(id, b.chon);
    });
    return json(res, 200, { ok: true, dang: ds, viec: xem() });
  }
  // Đăng tự động: phần mềm tự quyết đăng ngay hay hẹn giờ vàng cho từng kênh
  if (viec === 'tu-dong') {
    const kq = thu(() => {
      luuTruoc();
      return V.tuDong(id, b.chon);
    });
    return json(res, 200, { ok: true, ...kq, viec: xem() });
  }
  // Xem trước: bấm hẹn tự động thì từng nền tảng lên bài lúc nào + vài khung giờ vàng sắp tới
  if (viec === 'goi-y-hen')
    return json(res, 200, { ok: true, ...thu(() => V.goiYHen(id, b.chon)) });
  // Hẹn giờ: có "luc" (mili giây) là tự chọn giờ, không có là để phần mềm tự xếp theo giờ vàng
  if (viec === 'hen') {
    const gio = thu(() => {
      luuTruoc();
      return V.hen(id, { chon: b.chon, luc: b.luc });
    });
    return json(res, 200, { ok: true, hen: gio, viec: xem() });
  }
  if (viec === 'dang-lai') {
    thu(() => V.boDaDang(id, String(b.kenh || '')));
    return json(res, 200, { ok: true, viec: xem() });
  }
  // Viên "Đang đăng": ✕ hủy 1 kênh / hủy tất cả / đã đăng tay
  if (viec === 'huy-dang' && !choDt) {
    thu(() => V.huyDangNt(id, String(b.kenh || '')));
    return json(res, 200, { ok: true, viec: xem() });
  }
  if (viec === 'huy-tat-ca' && !choDt) {
    const ds = thu(() => V.huyTatCaDang(id));
    return json(res, 200, { ok: true, huy: ds, viec: xem() });
  }
  if (viec === 'da-chuc' && !choDt) {
    try {
      V.daChucMung(id, String(b.kenh || ''), b.moc);
    } catch (e) {
      throw loi(400, e.message);
    }
    return json(res, 200, { ok: true });
  }
  if (viec === 'tim-link' && !choDt) {
    let link;
    try {
      link = await V.timLinkNt(id, String(b.kenh || ''), {
        hien: Boolean(b.hien),
      });
    } catch (e) {
      throw loi(400, e.message);
    }
    return json(res, 200, { ok: true, link, viec: xem() });
  }
  if (viec === 'dang-ngay' && !choDt) {
    thu(() => V.dangNgay(id, String(b.kenh || '')));
    return json(res, 200, { ok: true, viec: xem() });
  }
  if (viec === 'da-dang-tay' && !choDt) {
    thu(() => V.daDangTay(id, String(b.kenh || ''), String(b.link || '')));
    return json(res, 200, { ok: true, viec: xem() });
  }
  if (viec === 'huy-hen') {
    const ds = thu(() => V.huyHen(id, b.chon));
    return json(res, 200, { ok: true, huy: ds, viec: xem() });
  }
  if (viec === 'xoa') {
    thu(() => V.xoa(id));
    return json(res, 200, { ok: true });
  }
  // Mở file bằng ứng dụng mặc định của Windows (video: trình phát, ảnh: trình xem ảnh, PDF...)
  if (viec === 'mo-file' && !choDt) {
    if (job.trang_thai === 'dang-tai' || !job.file || !fs.existsSync(job.file))
      throw loi(400, 'File chưa nhận xong hoặc không còn trên máy');
    moThuMuc(job.file, false);
    return json(res, 200, { ok: true });
  }
  if (viec === 'dang-video-nay') {
    thu(() => V.dangFileDaNhan(id));
    return json(res, 200, { ok: true, viec: xem() });
  }
  if (viec === 'mo-thu-muc' && !choDt) {
    moThuMuc(
      job.trang_thai === 'dang-tai' ? path.dirname(job.file) : job.file,
      job.trang_thai !== 'dang-tai',
    );
    return json(res, 200, { ok: true });
  }
  throw loi(404, 'Không có việc này');
}

// ---------- Lịch đăng + kịch bản (dùng chung máy tính + điện thoại) ----------
// Hồ sơ + kênh gửi cho giao diện. choDt: điện thoại không cần thông tin shop và danh sách Fanpage chờ chọn

// Hồ sơ mặc định "Shop của tôi" còn trống (chưa nối kênh nào, 0 video, chưa ghi thông tin shop) mà khách đã có hồ sơ khác đang dùng: tự bỏ cho gọn
let lucDonHs = 0;
function donHoSoTrong(bang) {
  if (Date.now() - lucDonHs < 30000) return;
  lucDonHs = Date.now();
  try {
    const ds = HS.ds();
    if (ds.length < 2) return;
    const dangDung = (h) => h.kenh.some((k) => bang.get(k.id)?.ket_noi) || V.demTheoHoSo(h.id) > 0;
    const md = ds.find((h) => h.id === 'mac-dinh' && h.ten === 'Shop của tôi');
    if (!md || dangDung(md) || !ds.some((h) => h !== md && dangDung(h))) return;
    const ai = md.ai || {};
    if (Object.values(ai).some((v) => (Array.isArray(v) ? v.length : String(v ?? '').trim())))
      return;
    HS.xoa(md.id);
    console.log('[ho so] Đã bỏ hồ sơ mặc định "Shop của tôi" còn trống');
  } catch (e) {
    console.log('[ho so] Không dọn được hồ sơ trống:', e.message);
  }
}
function hoSoGuiVe(choDt = false) {
  const bang = KN.bangTrangThai();
  donHoSoTrong(bang);
  return HS.ds().map((h) => ({
    id: h.id,
    ten: h.ten,
    nen_tang_md: h.nen_tang_md || null,
    tich: V.kenhTichSan(h),
    ...(choDt ? {} : { ai: h.ai, so_video: V.demTheoHoSo(h.id) }),
    kenh: h.kenh
      .map((k) => bang.get(k.id))
      .filter(Boolean)
      .map((k) =>
        choDt
          ? {
              id: k.id,
              nt: k.nt,
              ten: k.nhan,
              tai_khoan: k.ten,
              ket_noi: k.ket_noi,
              anh: k.anh,
            }
          : {
              id: k.id,
              nt: k.nt,
              ten: k.nhan,
              tai_khoan: k.ten,
              ket_noi: k.ket_noi,
              anh: k.anh,
              cach: k.cach,
              co_chuot_bay: k.co_chuot_bay,
              dang_nhap_web: k.dang_nhap_web,
              co_app: k.co_app,
              cho_chon: k.cho_chon,
              dich_ds: k.dich_ds,
              dich: k.dich,
              dich_loi: k.dich_loi,
              ten_dang_nhap: k.ten_dang_nhap,
              xem_kenh: k.xem_kenh,
              dang_ban: V.kenhDangBan(k.id),
            },
      ),
  }));
}

// hoSoId: giờ vàng của các kênh trong hồ sơ này (không ghi = hồ sơ đang chọn trên máy tính)
function lichGuiVe(hoSoId) {
  const dem = V.demChoXep();
  const hs = HS.cua(hoSoId);
  const bang = HS.bangKenh();
  const gioVang = Object.fromEntries(hs.kenh.map((k) => [k.id, LICH.gioVang(k.id)]));
  // Trang còn mở từ bản cũ hỏi theo tên nền tảng: trả kèm kênh đầu tiên của mỗi nền tảng
  for (const nt of V.NEN_TANG)
    if (!gioVang[nt])
      gioVang[nt] = gioVang[hs.kenh.find((k) => k.nt === nt)?.id] || LICH.gioVang(nt);
  return {
    ho_so: hs.id,
    kenh: hs.kenh
      .map((k) => bang.get(k.id))
      .filter(Boolean)
      .map((k) => ({
        id: k.id,
        nt: k.nt,
        ten: k.nhan,
        tai_khoan: k.ten,
        ket_noi: k.ket_noi,
        anh: k.anh,
      })),
    lich: caiDat().lich,
    sau_ai: caiDat().sau_ai,
    gio_vang: gioVang,
    sap_dang: V.sapDang(40),
    // cho_xep: số video phần mềm tự xếp được; cho_xem_lai: video AI báo cần xem lại hoặc nội dung mẫu, phải tự bấm hẹn
    cho_xep: dem.duoc,
    cho_xem_lai: dem.can_xem,
  };
}

async function apiKichBan(req, res, phan, nguon) {
  const [, id, viec] = phan; // kich-ban[/<id>/<viec>]
  if (req.method === 'GET' && !id) {
    return json(res, 200, {
      kich_ban: KB.ds().slice(0, 100).map(KB.xem),
      danh_muc: KB.danhMuc(),
      ai: AI.cheDoDung(),
      ten_ai: AI.TEN_AI[AI.cheDoDung()],
    });
  }
  if (req.method !== 'POST') throw loi(405, 'Sai phương thức');
  const b = await docThan(req);
  if (!id)
    return json(res, 200, {
      ok: true,
      kich_ban: KB.xem(thu(() => KB.tao(b, nguon))),
    });
  if (viec === 'viet-lai')
    return json(res, 200, {
      ok: true,
      kich_ban: KB.xem(thu(() => KB.vietLai(id, b.yeu_cau))),
    });
  if (viec === 'xoa') {
    KB.xoa(id);
    return json(res, 200, { ok: true });
  }
  throw loi(404, 'Không có việc này');
}

// Thông tin shop của hồ sơ (AI đọc khi viết)
function shopTuGiaoDien(a = {}) {
  const shop = {};
  for (const k of ['ten_kenh', 'nganh_hang', 'giong_van', 'thong_tin_shop', 'dieu_cam'])
    if (a[k] !== undefined) shop[k] = String(a[k] ?? '').slice(0, 2000);
  if (a.hashtag_co_dinh !== undefined)
    shop.hashtag_co_dinh = AI.chuanHashtag(
      Array.isArray(a.hashtag_co_dinh)
        ? a.hashtag_co_dinh
        : String(a.hashtag_co_dinh).split(/[\s,]+/),
    );
  return shop;
}

// Xóa 1 kênh khỏi hồ sơ: còn video đang hẹn / đang đăng thì không cho
async function xoaKenh(kid) {
  const n = V.kenhDangBan(kid);
  if (n)
    throw loi(
      400,
      `Kênh này còn ${n} video đang hẹn giờ / đang đăng: hủy hẹn (tab Lịch) rồi mới xóa`,
    );
  await KN.goKetNoi(kid);
  KENH.xoaDuLieu(kid);
  HS.xoaKenh(kid);
}

async function apiHoSo(req, res, phan) {
  const [, id, viec] = phan; // ho-so[/<id>/<viec>]
  const guiVe = (them = {}) =>
    json(res, 200, {
      ok: true,
      ho_so: hoSoGuiVe(),
      ho_so_chon: HS.dangChon().id,
      ...them,
    });
  if (req.method === 'GET' && !id) return guiVe();
  if (req.method !== 'POST') throw loi(405, 'Sai phương thức');
  const b = await docThan(req);
  if (!id) {
    const hs = thu(() => HS.tao({ ten: b.ten, ai: shopTuGiaoDien(b.ai) }));
    try {
      V.damBaoThuMucShop(hs);
    } catch {
      /* ổ đĩa lỗi: tạo khi nhận video */
    }
    HS.chon(hs.id);
    return guiVe({ moi: hs.id });
  }
  const hs = HS.lay(id);
  if (!hs) throw loi(404, 'Không thấy hồ sơ này');
  if (viec === 'luu') {
    thu(() =>
      HS.sua(id, {
        ten: b.ten,
        ai: b.ai ? shopTuGiaoDien(b.ai) : undefined,
        nen_tang_md: b.nen_tang_md,
      }),
    );
    return guiVe();
  }
  if (viec === 'chon') {
    HS.chon(id);
    return guiVe();
  }
  if (viec === 'kenh') {
    const k = thu(() => HS.themKenh(id, String(b.nt || '')));
    return guiVe({ kenh_moi: k.id });
  }
  if (viec === 'xoa') {
    if (HS.ds().length <= 1) throw loi(400, 'Phải còn ít nhất 1 hồ sơ');
    const ban = hs.kenh.reduce((t, k) => t + V.kenhDangBan(k.id), 0);
    if (ban)
      throw loi(
        400,
        `Hồ sơ này còn ${ban} lượt đăng đang hẹn giờ / đang đăng: hủy hẹn (tab Lịch) rồi mới xóa`,
      );
    for (const k of [...hs.kenh]) await xoaKenh(k.id);
    HS.xoa(id);
    const chuyen = V.chuyenHoSo(id, HS.dangChon().id);
    return guiVe({ chuyen, sang: HS.dangChon().ten });
  }
  throw loi(404, 'Không có việc này');
}

const CHE = (k) => (k ? `••••${String(k).slice(-4)}` : '');
function caiDatGuiVe() {
  const cd = JSON.parse(JSON.stringify(caiDat()));
  cd.ai.khoa_api = CHE(cd.ai.khoa_api);
  cd.ai.khoa = Object.fromEntries(Object.entries(cd.ai.khoa || {}).map(([k, v]) => [k, CHE(v)]));
  // Cho giao diện biết AI nào đang sẵn sàng và thứ tự sẽ thử
  cd.ai_san_co = AI.dsCheDo();
  cd.ten_ai = AI.TEN_AI;
  // 🏷 máy đã có tên khách tự đặt (bản cũ đổi tay ô Tên máy cũng tính): không hỏi đặt tên nữa
  cd.ten_may_dat = Boolean(cd.ten_may_dat || (cd.ten_may && cd.ten_may !== os.hostname()));
  return cd;
}

function luuCaiDatTuGiaoDien(b) {
  const moi = {};
  const chuoi = (x, n = 2000) => String(x ?? '').slice(0, n);
  if (b.ten_may !== undefined) {
    moi.ten_may = chuoi(b.ten_may, 60).trim() || os.hostname();

    if (moi.ten_may !== caiDat().ten_may) {
      moi.ten_may_dat = moi.ten_may !== os.hostname();
      const ten = moi.ten_may_dat ? moi.ten_may : '';
    }
  }
  if (b.ip_lan !== undefined) moi.ip_lan = chuoi(b.ip_lan, 40);
  if (b.thu_muc_luu !== undefined) {
    const t = chuoi(b.thu_muc_luu, 260).trim();
    if (!path.isAbsolute(t)) throw loi(400, 'Thư mục lưu phải là đường dẫn đầy đủ, vd D:\\Video');
    fs.mkdirSync(t, { recursive: true });
    moi.thu_muc_luu = t;
  }
  if (['cho-duyet', 'dang-ngay', 'len-lich'].includes(b.sau_ai)) {
    moi.sau_ai = b.sau_ai;
    moi.tu_dang = b.sau_ai === 'dang-ngay';
  } else if (typeof b.tu_dang === 'boolean') {
    moi.tu_dang = b.tu_dang;
    moi.sau_ai = b.tu_dang ? 'dang-ngay' : 'cho-duyet';
  }
  if (b.nen_tang_mac_dinh)
    moi.nen_tang_mac_dinh = Object.fromEntries(
      V.NEN_TANG.map((nt) => [nt, Boolean(b.nen_tang_mac_dinh[nt])]),
    );
  if (b.ai) {
    const a = b.ai;
    moi.ai = {};
    const chuaChe = (x) => x !== undefined && !String(x).startsWith('••••'); // ô khóa còn nguyên dấu che = không đổi
    if (a.che_do === 'tu-dong' || Object.hasOwn(AI.TEN_AI, String(a.che_do)))
      moi.ai.che_do = a.che_do;
    if (chuaChe(a.khoa_api)) moi.ai.khoa_api = chuoi(a.khoa_api, 300).trim();
    if (a.khoa && typeof a.khoa === 'object') {
      moi.ai.khoa = {};
      for (const k of ['gemini', 'groq', 'openrouter', 'cerebras', 'mistral', 'github', 'tuy_chon'])
        if (chuaChe(a.khoa[k])) moi.ai.khoa[k] = chuoi(a.khoa[k], 400).trim();
    }
    if (a.model_rieng && typeof a.model_rieng === 'object') {
      moi.ai.model_rieng = {};
      for (const k of [
        'gemini',
        'groq',
        'openrouter',
        'cerebras',
        'mistral',
        'github',
        'ollama',
        'tuy_chon',
      ])
        if (a.model_rieng[k] !== undefined)
          moi.ai.model_rieng[k] = chuoi(a.model_rieng[k], 120).trim();
    }
    for (const k of ['model', 'model_may'])
      if (a[k] !== undefined) moi.ai[k] = chuoi(a[k], 120).trim();
    for (const k of ['tuy_chon_goc', 'ollama_goc']) {
      if (a[k] === undefined) continue;
      const u = chuoi(a[k], 300).trim().replace(/\/+$/, '');
      if (u && !/^https?:\/\/[^\s]+$/i.test(u))
        throw loi(400, 'Địa chỉ AI phải bắt đầu bằng http:// hoặc https://');
      moi.ai[k] = u || (k === 'ollama_goc' ? 'http://127.0.0.1:11434' : '');
    }
    if (a.duong_dan_claude !== undefined) moi.ai.duong_dan_claude = chuoi(a.duong_dan_claude);
    // Thông tin shop nay nằm trong từng hồ sơ: trang bản cũ gửi lên thì ghi vào hồ sơ đang chọn
    const shop = shopTuGiaoDien(a);
    if (Object.keys(shop).length) HS.sua(HS.dangChon().id, { ai: shop });
  }
  if (b.lich && typeof b.lich === 'object') {
    const l = b.lich;
    const soTrong = (x, a, c, md) =>
      Number.isFinite(Number(x)) && x !== '' ? Math.max(a, Math.min(c, Math.round(Number(x)))) : md;
    moi.lich = {};
    if (['gio-vang', 'cach-deu'].includes(l.kieu)) moi.lich.kieu = l.kieu;
    if (l.cach_phut !== undefined) moi.lich.cach_phut = soTrong(l.cach_phut, 5, 24 * 60, 120);
    if (l.toi_da_ngay !== undefined) moi.lich.toi_da_ngay = soTrong(l.toi_da_ngay, 1, 24, 3);
    for (const k of ['gio_tu', 'gio_den']) {
      if (l[k] === undefined) continue;
      const g = LICH.docGio(l[k])[0];
      if (g === undefined) throw loi(400, 'Giờ không đúng, ghi dạng 07:00');
      moi.lich[k] = LICH.gioChu(g);
    }
    for (const k of ['rieng_tung_nt', 'hen_tren_nt'])
      if (typeof l[k] === 'boolean') moi.lich[k] = l[k];
    if (l.tu_chon && typeof l.tu_chon === 'object') {
      // Giờ tự nhập: ghi lại gọn dạng "11:30, 19:00" (để trống = phần mềm tự xem kênh tìm giờ vàng)
      moi.lich.tu_chon = Object.fromEntries(
        V.NEN_TANG.filter((nt) => l.tu_chon[nt] !== undefined).map((nt) => [
          nt,
          LICH.docGio(l.tu_chon[nt]).map(LICH.gioChu).join(', '),
        ]),
      );
    }
    if (['doi', 'dang-ngay'].includes(l.lo_hen)) moi.lich.lo_hen = l.lo_hen;
    if (l.tre_phut !== undefined) moi.lich.tre_phut = soTrong(l.tre_phut, 5, 720, 45);
  }
  if (b.nghe_giong) moi.nghe_giong = { bat: Boolean(b.nghe_giong.bat) };
  if (b.tiktok) {
    moi.tiktok = {};
    if (['dang-thang', 'hop-thu-nhap'].includes(b.tiktok.che_do))
      moi.tiktok.che_do = b.tiktok.che_do;
    if (
      ['PUBLIC_TO_EVERYONE', 'MUTUAL_FOLLOW_FRIENDS', 'FOLLOWER_OF_CREATOR', 'SELF_ONLY'].includes(
        b.tiktok.quyen_rieng_tu,
      )
    )
      moi.tiktok.quyen_rieng_tu = b.tiktok.quyen_rieng_tu;
    for (const k of ['cho_binh_luan', 'cho_duet', 'cho_stitch'])
      if (typeof b.tiktok[k] === 'boolean') moi.tiktok[k] = b.tiktok[k];
  }
  if (b.youtube && ['public', 'unlisted', 'private'].includes(b.youtube.quyen_rieng_tu))
    moi.youtube = { quyen_rieng_tu: b.youtube.quyen_rieng_tu };
  if (b.facebook && ['tu-dong', 'reels', 'video'].includes(b.facebook.kieu))
    moi.facebook = { kieu: b.facebook.kieu };
  luuCaiDat(moi);
  XL.xoaCacheCongCu();
  AI.xoaNghi(); // đổi khóa / đổi cách chạy AI thì thử lại từ đầu, không nhớ lỗi cũ
}

async function apiPc(req, res, url, duong) {
  const phan = duong.split('/').filter(Boolean);
  const G = req.method === 'GET';
  const P = req.method === 'POST';

  if (G && duong === 'studio/provider')
    return json(res, 200, { provider: caiDat().studio_provider });
  if (P && duong === 'studio/provider') {
    const body = await docThan(req);
    if (!['chatgpt', 'claude'].includes(body.provider)) throw loi(400, 'Chọn ChatGPT hoặc Claude');
    luuCaiDat({ studio_provider: body.provider });
    return json(res, 200, { provider: body.provider });
  }
  if (P && duong === 'studio/session') {
    const body = await docThan(req);
    const project = /^tich-hop-[a-z0-9]+$/.test(body.project) ? body.project : '';
    const { port, token } = await openStudio(CONG);
    const address = new URL('http://' + req.headers.host);
    address.port = port;
    address.pathname = '/phien-tich-hop';
    address.searchParams.set('ma', token);
    if (project) address.searchParams.set('du_an', project);
    return json(res, 200, { url: address.href });
  }

  if (G && duong === 'runtime')
    return json(res, 200, {
      inbox: true,
      native_chat: DESKTOP.enabled(),
      inline_chat: DESKTOP.inlineSupported(),
      desktop_connected: DESKTOP.connected(),
      data_dir: DU_LIEU,
    });

  if (phan[0] === 'inbox') {
    const id = url.searchParams.get('ho_so') || HS.dangChon().id;
    if (!HS.lay(id)) throw loi(404, 'Không thấy hồ sơ shop');
    const action = phan[1] || '';
    if (P && action === 'workspace') {
      const hs = HS.lay(id);
      const accounts = INBOX.inboxChannels(id).map((k) => ({
        kid: k.id,
        channel: k.channel,
        title: hs.ten + ' · ' + k.name,
        url: CB.inboxUrl(k.id),
      }));
      accounts.push({
        kid: INBOX.zaloSessionId(id),
        channel: 'zalo',
        title: hs.ten + ' · Zalo',
        url: CB.inboxUrl('zalo'),
      });
      await DESKTOP.workspace(accounts);
      return json(res, 200, { ok: true });
    }
    if (G && !action)
      return json(res, 200, {
        data: INBOX.store.load(id),
        folder: INBOX.store.folder,
        profile: HS.lay(id).ten,
        channels: INBOX.inboxChannels(id),
        zaloKid: INBOX.zaloSessionId(id),
      });
    if (P && action === 'save') {
      const body = await docThan(req, 32 * 1024 * 1024);
      return json(res, 200, INBOX.store.save(id, body.data, body.revision));
    }
    if (P && action === 'restore') {
      const body = await docThan(req, 32 * 1024 * 1024);
      return json(res, 200, INBOX.store.restore(id, body.data, body.revision, body.merge === true));
    }
    if (G && ['export', 'csv'].includes(action)) {
      const data = INBOX.store.load(id);
      const body = action === 'csv' ? INBOX.csvContacts(data) : JSON.stringify(data, null, 2);
      res.writeHead(200, {
        'Content-Type':
          action === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="inbox-${id}.${action === 'csv' ? 'csv' : 'json'}"`,
        'Cache-Control': 'no-store',
      });
      return res.end(body);
    }
    if (P && action === 'open-folder') {
      fs.mkdirSync(INBOX.store.folder, { recursive: true });
      moThuMuc(INBOX.store.folder, false);
      return json(res, 200, { ok: true });
    }
    if (P && action === 'open-channel') {
      const body = await docThan(req);
      if (body.channel === 'zalo') {
        await CB.moChoKhach(INBOX.zaloSessionId(id), { inbox: true, zalo: true });
      } else {
        const channel = INBOX.inboxChannels(id).find(
          (k) => k.id === body.kid && k.channel === body.channel,
        );
        if (!channel) throw loi(404, 'Không thấy kênh trong hồ sơ shop này');
        if (!channel.browserSession && !DESKTOP.enabled())
          throw loi(
            400,
            'Kết nối kênh bằng trình duyệt ở Cài đặt trước khi mở chat. Phiên API không phải phiên trình duyệt.',
          );
        const scope = body.scope || '';
        if (
          scope &&
          !(
            (channel.channel === 'tiktok' && scope === 'shop') ||
            (channel.channel === 'facebook' && scope === 'personal')
          )
        )
          throw loi(400, 'Loại hộp thư không hợp lệ');
        await CB.moChoKhach(channel.id, { inbox: true, scope });
      }
      return json(res, 200, { ok: true });
    }
    throw loi(404, 'Không có thao tác hộp thư này');
  }

  // Xem trực tiếp chuột bay ngay trong LUU DINH HUNG: danh sách kênh đang thao tác + ảnh màn hình trang đang làm
  if (G && duong === 'xem-truc-tiep') return json(res, 200, { ok: true, ds: CB.dsXemTrucTiep() });
  // 🔗 Ghim từ link: nhận link rút gọn / affiliate / đoạn chữ chia sẻ, tự mở chuyển hướng rồi tách mã sản phẩm
  if (P && duong === 'tach-link-sp') {
    const b = await docThan(req);
    return json(
      res,
      200,
      await LSP.tachLink(b?.chu, ['shopee', 'tiktok'].includes(b?.nt) ? b.nt : ''),
    );
  }
  // 🖼️ Thư viện mẫu ảnh bìa: danh sách, xem trước 1 mẫu (trang HTML cho iframe), ★ / ẩn
  if (G && duong === 'bia-thu-vien') {
    const tv = TVB.thuVien();
    const tt = TVB.trangThai();
    const hs = HS.dangChon();
    return json(res, 200, {
      ok: true,
      nganh: tv.nganh,
      bo_cuc: tv.bo_cuc,
      nganh_shop: V.nganhHoSo(hs.id),
      ten_shop: hs.ten,
      co_nen: Boolean(V.nenXemThuBia(hs.id)),
      phong: Object.keys(tv.phong).length,
      mau: tv.mau
        .filter((m) => !m.cu)
        .map((m) => ({
          id: m.id,
          ten: m.ten,
          nganh: m.nganh,
          bo_cuc: m.bo_cuc,
          phong: tv.phong[m.phong]?.ten || m.phong,
          yeu: tt.yeu.includes(m.id),
          an: tt.an.includes(m.id),
        })),
    });
  }
  if (G && duong === 'bia-thu-vien/nen') return guiFile(req, res, V.nenXemThuBia(HS.dangChon().id));
  if (G && duong === 'bia-thu-vien/xem') {
    const q = url.searchParams;
    const m = TVB.layMau(q.get('id') || '');
    if (!m) throw loi(404, 'Không có mẫu này');
    const tl = ['9:16', '16:9', '1:1'].includes(q.get('ti_le')) ? q.get('ti_le') : '9:16';
    const [w, h] = BD.coAnh(tl);
    const nen = q.get('nen') === '1' ? '/api/pc/bia-thu-vien/nen' : BD.nenVe(m);
    const html = BD.htmlMau(
      m,
      {
        to: String(q.get('to') || BD.chuMau(m).to).slice(0, 80),
        nho: String(q.get('nho') ?? BD.chuMau(m).nho).slice(0, 80),
      },
      { w, h, anh: nen, phong: '/web/phong-bia/' },
    );
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    return res.end(html);
  }
  if (P && phan[0] === 'bia-thu-vien' && phan[1]) {
    const b = await docThan(req);
    return json(res, 200, {
      ok: true,
      ...thu(() => TVB.danhDau(phan[1], { yeu: b.yeu, an: b.an })),
    });
  }
  // Ảnh đại diện kênh đã lưu trong thư mục dữ liệu (không dùng link nền tảng vì hết hạn)
  if (G && phan[0] === 'anh-kenh' && phan[1]) {
    const f = path.basename(String(phan[1]));
    const p = path.join(CB.THU_MUC_ANH_KENH, f);
    if (!/\.(jpg|png|webp|gif)$/i.test(f) || !fs.existsSync(p))
      return json(res, 404, { loi: 'Không có ảnh' });
    return guiFile(req, res, p);
  }
  if (G && phan[0] === 'xem-truc-tiep' && phan[1]) {
    const anh = await CB.anhXemTrucTiep(phan[1]);
    if (!anh) return json(res, 404, { loi: 'Không có' });
    res.writeHead(200, {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'no-store',
      'Content-Length': anh.length,
    });
    return res.end(anh);
  }
  if (G && duong === 'trang-thai') {
    const mg = maGhepHienTai();
    const u = urlDt();
    return json(res, 200, {
      dt_sua: DT_SUA.lan,
      dt_sua_ten: DT_SUA.ten,
      kenh_can_dn: kenhCanDangNhap(),

      ten_san_pham: banCfg().ten_san_pham,
      ten_may: caiDat().ten_may,
      url_dt: u,
      url_ghep: `${u}#m=${mg.ma}`,
      qr: await anhQr(`${u}#m=${mg.ma}`),
      ma_het: mg.doi_luc,
      ds_ip: dsIpLan(),
      ip: ipLan(),
      ket_noi: KN.trangThaiKetNoi(),
      ho_so: hoSoGuiVe(),
      ho_so_chon: HS.dangChon().id,
      ai_dang_dung: AI.cheDoDung(),
      ten_ai: AI.TEN_AI[AI.cheDoDung()],
      ai_tinh_trang: AI.tinhTrangAi(),
      sau_ai: caiDat().sau_ai,
      chuot_bay_hien: caiDat().chuot_bay?.hien !== false,
      chuot_bay_kieu: caiDat().chuot_bay?.kieu === 'nguoi' ? 'nguoi' : 'ai',
      chuot_bay_song_song: caiDat().chuot_bay?.song_song !== false,
      ram_gb: Math.round(os.totalmem() / 1073741824),
      telegram: BDT.trangThai(),
      so_thiet_bi: THIET_BI.length,
      thu_muc_luu: caiDat().thu_muc_luu,
      cong_cu: {
        ffmpeg: Boolean(XL.congCu('ffmpeg')),
        whisper: Boolean(XL.congCu('whisper') && XL.congCu('mo_hinh')),
      },
      tu_xa: {
        ...TX.trangThai(),
        ...(TX.urlTuXa()
          ? {
              url_ghep: `${TX.urlTuXa()}#m=${mg.ma}`,
              qr: await anhQr(`${TX.urlTuXa()}#m=${mg.ma}`),
            }
          : {}),
      },
    });
  }
  if (P && duong === 'tu-xa/bat') {
    const b = await docThan(req);
    return json(res, 200, TX.bat(b.bat));
  }
  if (P && duong === 'chi-huy/mo') {
    try {
      await CB.moTrungTamChiHuy();
    } catch (e) {
      throw loi(400, e.message);
    }
    return json(res, 200, { ok: true });
  }
  if (P && duong === 'qr-moi') {
    maGhepHienTai(true);
    return json(res, 200, { ok: true });
  }
  if (G && duong === 'viec') return json(res, 200, { viec: V.xemNhieu(V.ds()) });
  if (phan[0] === 'ho-so') return apiHoSo(req, res, phan);
  if (P && phan[0] === 'kenh' && phan[1]) {
    const kid = phan[1];
    if (!HS.kenh(kid)) throw loi(404, 'Không thấy kênh này');
    if (phan[2] === 'xoa') await xoaKenh(kid);
    else if (phan[2] === 'go') await KN.goKetNoi(kid);
    else if (phan[2] === 'hien-cua-so') CB.hienCuaSoDangNhap(kid);
    else if (phan[2] === 'huy-dang-nhap') await CB.huyDangNhap(kid);
    else if (phan[2] === 'dang-nhap-web') {
      try {
        await KN.dangNhapTrinhDuyet(kid, {
          doiTk: Boolean((await docThan(req).catch(() => ({})))?.doi_tk),
        });
      } catch (e) {
        throw loi(400, e.message);
      }
    } else if (phan[2] === 'xem-dang') {
      try {
        CB.xemDangDang(kid);
      } catch (e) {
        throw loi(400, e.message);
      }
      return json(res, 200, { ok: true });
    } else if (phan[2] === 'mo-trinh-duyet') {
      try {
        await CB.moChoKhach(kid);
      } catch (e) {
        throw loi(400, e.message);
      }
      return json(res, 200, { ok: true });
    } else if (phan[2] === 'cau-hinh') {
      // ⚙️ Bảng cấu hình mặc định của kênh (Cài đặt › Hồ sơ và kênh): đọc / lưu. Video mới lấy bảng này làm mặc định
      const b = await docThan(req);
      const nt = HS.ntCua(kid);
      if (b.tc && typeof b.tc === 'object') {
        const tc = TC.lamSachTuyChon(nt, { ...TC.macDinhKenh(kid), ...b.tc });
        if (!tc) throw loi(400, 'Nền tảng này chưa có bảng cấu hình');
        const { san_pham: _sp, ...md } = tc;
        luuCaiDat({ tuy_chon_kenh: { [kid]: md } });
      }
      return json(res, 200, {
        ok: true,
        nt,
        tc: TC.macDinhKenh(kid),
        ds_phat: TC.dsPhat(kid),
        danh_muc: TC.DANH_MUC_YT,
      });
    } else if (phan[2] === 'danh-sach-phat') {
      try {
        const kq = await CB.docDanhSachPhat(kid);
        return json(res, 200, { ok: true, ds_phat: kq });
      } catch (e) {
        throw loi(400, e.message);
      }
    } else if (phan[2] === 'mo-link') {
      // Mở video đã đăng trong trình duyệt riêng của kênh (đã đăng nhập sẵn), không mở trình duyệt khác
      try {
        await CB.moLink(kid, String((await docThan(req))?.url || ''));
      } catch (e) {
        throw loi(400, e.message);
      }
      return json(res, 200, { ok: true });
    } else if (phan[2] === 'thu-chuot-bay') {
      // Chạy thử trọn các bước với video gần nhất của hồ sơ, DỪNG trước nút Đăng (không đăng thật)
      const job = V.videoMauChoKenh(kid);
      if (!job) throw loi(400, 'Hồ sơ này chưa có video nào để chạy thử: gửi 1 video vào trước');
      const c = DANG.chuDang(job, HS.ntCua(kid), { kid });
      CB.dang(kid, {
        tieuDe: c.tieu_de || '',
        moTa: c.mo_ta || '',
        file: job.file,
        anhKhung: job.anh_bia || '',
        giay: job.thong_tin?.giay || 0,
        quyenRiengTu:
          HS.ntCua(kid) === 'youtube' ? DANG.tuyChonCua(job, kid).quyen || 'public' : 'public',
        thu: true,
        tuyChon: DANG.tuyChonCua(job, kid),
        sanPham: ['tiktok', 'shopee'].includes(HS.ntCua(kid)) ? DANG.sanPhamGhim(job, kid) : [],
        tuDong: ['tiktok', 'shopee'].includes(HS.ntCua(kid)) ? DANG.ghimTuDong(job, kid) : null,
      })
        .then(() => console.log('[chuot bay] Chay thu xong ' + kid))
        .catch((e) =>
          console.error(
            '[chuot bay] Chay thu loi ' +
              kid +
              ': ' +
              e.message +
              (e.anh ? ' (anh: ' + e.anh + ')' : ''),
          ),
        );
      return json(res, 200, {
        ok: true,
        thong_bao: 'Đang chạy thử: xem cửa sổ trình duyệt vừa mở (không đăng thật)',
      });
    } else if (phan[2] === 'san-pham') {
      // Sản phẩm để ghim vào video: Shopee lấy thẳng từ shop đã kết nối; TikTok (chuột bay) không có cổng đọc giỏ hàng
      // nên trả các sản phẩm kênh này từng ghim (nhớ lại) để chọn nhanh, sản phẩm mới thì gõ mã / tên.
      const b = await docThan(req);
      const nt = HS.ntCua(kid);
      // 🤖 Gợi ý sản phẩm hợp video: Shopee nối cổng chính thức thì chấm điểm trên sản phẩm của shop (đọc thẳng từ Shopee)
      if (b.goi_y && nt === 'shopee' && !CB.laKenhTrinhDuyet(kid)) {
        const spv = b.viec ? V.lay(String(b.viec))?.san_pham_video : null;
        if (!spv?.co)
          return json(res, 200, {
            ok: true,
            nguon: 'goi-y',
            ds: [],
            thong_bao: spv
              ? 'AI không thấy sản phẩm cụ thể trong video'
              : 'AI chưa nhận diện sản phẩm trong video: bấm ⚡ AI phân tích video trước',
          });
        try {
          const tu = { ten: spv.ten || '', tu_khoa: spv.tu_khoa || [] };
          const ds = (await SP.sanPham(kid, ''))
            .map((x) => ({
              ...x,
              diem: Math.round(DANG.diemKhop(x.ten, tu) * 100),
            }))
            .filter((x) => x.diem >= 34)
            .sort((a, c) => c.diem - a.diem)
            .slice(0, 8);
          return json(res, 200, {
            ok: true,
            nguon: 'goi-y',
            ds,
            sp_video: spv.ten || '',
            so_kho: 1,
          });
        } catch (e) {
          throw loi(400, e.message);
        }
      }
      if (nt === 'shopee' && !CB.laKenhTrinhDuyet(kid)) {
        try {
          return json(res, 200, {
            ok: true,
            nguon: 'shop',
            ds: await SP.sanPham(kid, String(b.tu_khoa || '').slice(0, 100)),
          });
        } catch (e) {
          throw loi(400, e.message);
        }
      }
      if (nt === 'tiktok' || nt === 'shopee') {
        // Kho sản phẩm của kênh (tự lưu mỗi lần chuột bay mở khung sản phẩm) + sản phẩm từng ghim
        const kho = KHO.doc(kid);
        const tk = String(b.tu_khoa || '').slice(0, 100);
        if (b.goi_y) {
          const job = b.viec ? V.lay(String(b.viec)) : null;
          const spv = job?.san_pham_video;
          if (!spv?.co)
            return json(res, 200, {
              ok: true,
              nguon: 'goi-y',
              ds: [],
              so_kho: kho.ds.length,
              cap_nhat: kho.cap_nhat,
              thong_bao: spv
                ? 'AI không thấy sản phẩm cụ thể trong video'
                : 'AI chưa nhận diện sản phẩm trong video: bấm ⚡ AI phân tích video trước',
            });
          return json(res, 200, {
            ok: true,
            nguon: 'goi-y',
            ds: KHO.goiY(kid, spv, DANG.diemKhop),
            so_kho: kho.ds.length,
            cap_nhat: kho.cap_nhat,
            sp_video: spv.ten || '',
          });
        }
        const daGhim = V.sanPhamDaGhim(kid, tk);
        const trongKho = KHO.tim(kid, tk);
        const ds = [...trongKho, ...daGhim.filter((x) => !trongKho.some((y) => y.id === x.id))];
        return json(res, 200, {
          ok: true,
          nguon: kho.ds.length ? 'kho' : 'nho',
          ds,
          so_kho: kho.ds.length,
          cap_nhat: kho.cap_nhat,
        });
      }
      throw loi(400, 'Nền tảng này không ghim được sản phẩm');
    } else if (phan[2] === 'dang-vao') {
      // Facebook / YouTube đăng nhập trình duyệt: chọn trang cá nhân / Fanpage / kênh sẽ đăng vào
      const b = await docThan(req);
      try {
        KN.chonDichDang(kid, String(b.dich || ''));
      } catch (e) {
        throw loi(400, e.message);
      }
    } else if (phan[2] === 'doc-dich') {
      try {
        await CB.docLaiDich(kid);
      } catch (e) {
        throw loi(400, e.message);
      }
    } else if (phan[2] === 'trang') {
      const b = await docThan(req);
      try {
        KN.chonTrang(kid, String(b.page_id || ''));
      } catch (e) {
        throw loi(400, e.message);
      }
    } else throw loi(404, 'Không có việc này');
    return json(res, 200, {
      ok: true,
      ho_so: hoSoGuiVe(),
      ho_so_chon: HS.dangChon().id,
    });
  }
  if (phan[0] === 'viec' && phan[1]) return apiViec(req, res, url, phan, false, null);
  if (phan[0] === 'kich-ban')
    return apiKichBan(req, res, phan, {
      nguon: 'may-tinh',
      ten_thiet_bi: 'Máy tính',
    });
  if (G && duong === 'lich') return json(res, 200, lichGuiVe(url.searchParams.get('ho_so')));
  if (P && duong === 'lich/xem-kenh') {
    // Lấy lại ngay số liệu các kênh đã kết nối (bình thường phần mềm tự lấy 12 tiếng 1 lần)
    await Promise.all(HS.tatCaKenh().map((k) => KENH.xemKenh(k.id, true).catch(() => null)));
    return json(res, 200, { ok: true, ...lichGuiVe() });
  }
  if (P && duong === 'lich/xep-het')
    return json(res, 200, {
      ok: true,
      ...thu(() => V.xepHet()),
      ...lichGuiVe(),
    });
  if (P && duong === 'tai-len/bat-dau') return batDauTaiLen(req, res, 'may-tinh', null);
  if (req.method === 'GET' && phan[0] === 'tai-len' && phan[1] && phan[2] === 'tien-do')
    return tienDoNhan(res, phan[1]);
  if (req.method === 'PUT' && phan[0] === 'tai-len' && phan[1] && phan[2] === 'phan')
    return nhanPhan(req, res, phan[1], Number(url.searchParams.get('tu')));
  if (req.method === 'PUT' && phan[0] === 'tai-len' && phan[1])
    return nhanKhuc(req, res, phan[1], Number(url.searchParams.get('tu')));
  if (G && duong === 'cai-dat')
    return json(res, 200, {
      cai_dat: caiDatGuiVe(),
    });
  if (P && duong === 'cai-dat') {
    luuCaiDatTuGiaoDien(await docThan(req));
    return json(res, 200, { ok: true, cai_dat: caiDatGuiVe() });
  }
  if (P && duong === 'ai/dang-nhap') {
    const g = AI.goiYDangNhapAi();
    if (!g)
      throw loi(
        400,
        'Chưa có kênh YouTube để đăng nhập Gemini (hoặc đã đăng nhập rồi). Kết nối kênh YouTube trước.',
      );
    try {
      await KN.dangNhapTrinhDuyet(g.kid, {});
    } catch (e) {
      throw loi(400, e.message);
    }
    return json(res, 200, { ok: true, ten: g.ten });
  }
  if (P && duong === 'kiem-tra-ai') {
    try {
      return json(res, 200, await AI.kiemTraAi());
    } catch (e) {
      return json(res, 200, {
        ok: false,
        che_do: AI.cheDoDung(),
        thong_bao: e.message,
      });
    }
  }
  if (P && duong === 'chuot-bay/song-song') {
    const b = await docThan(req);
    luuCaiDat({ chuot_bay: { song_song: Boolean(b.bat) } });
    return json(res, 200, { ok: true });
  }
  if (P && duong === 'gop-y') {
    const b = await docThan(req);
    const GY = await import('./src/feedback.mjs');
    // Tự gửi kèm 25 dòng nhật ký cửa sổ đăng nhập kênh (lần ra vì sao cửa sổ không hiện / không đăng nhập được)
    const nkDn = CB.docNhatKyDangNhap(25);
    // Chưa đính ảnh thì tự kèm ảnh chụp cửa sổ đăng lúc lỗi gần nhất (trong 24 giờ)
    if (!b.anh) {
      const p = CB.anhLoiMoiNhat();
      try {
        if (p && fs.statSync(p).size < 1_400_000)
          b.anh =
            `data:image/${/\.png$/i.test(p) ? 'png' : 'jpeg'};base64,` +
            fs.readFileSync(p).toString('base64');
      } catch {
        /* bỏ qua */
      }
    }
    const kq = await GY.gopY({
      ...b,
      kem: [b.kem, nkDn && '--- Nhật ký đăng nhập kênh ---\n' + nkDn].filter(Boolean).join('\n\n'),
    }).catch((e) => {
      throw loi(400, e.message);
    });
    return json(res, 200, kq);
  }
  if (P && duong === 'telegram/luu') {
    const b = await docThan(req);
    const BD = await import('./src/notifications.mjs');
    const kq = await BD.luu(b).catch((e) => {
      throw loi(400, e.message);
    });
    return json(res, 200, { ok: true, telegram: kq });
  }
  if (P && duong === 'telegram/thu') {
    const BD = await import('./src/notifications.mjs');
    await BD.guiThu().catch((e) => {
      throw loi(400, e.message);
    });
    return json(res, 200, { ok: true });
  }
  // 🔑 Nguồn AI + kết nối Gemini miễn phí bằng tài khoản Google khách đã đăng nhập (chỉ chạy khi khách bấm Đồng ý)
  if (duong === 'ai/nguon' && G)
    return json(res, 200, {
      ok: true,
      nguon: GTD.nguon(),
      hoi: GTD.nenHoi(),
      ho_so: GTD.hoSoSeDung(),
      ket_noi: GTD.trangThai(),
    });
  if (duong === 'ai/gemini-tu-dong' && P) {
    const b = await docThan(req);
    if (b.tra_loi === 'de-sau') {
      GTD.traLoi('de-sau');
      return json(res, 200, { ok: true });
    }
    if (b.dong_y !== true) throw loi(400, 'Cần bấm Đồng ý trước');
    return json(res, 200, { ok: true, ket_noi: GTD.batDau() });
  }
  // 🩺 Tab Khám kênh: quét từng bước, kết quả đầy đủ (bản miễn phí bị cắt bớt), sửa giúp
  if (
    duong.startsWith('kham-kenh/') &&
    ['kham-kenh/sau', 'kham-kenh/quet', 'kham-kenh/sua'].includes(duong)
  ) {
    const b = P ? await docThan(req) : {};
    const hsId = (HS.lay(b.ho_so || url.searchParams.get('ho_so')) || HS.dangChon()).id;
    if (P && duong === 'kham-kenh/quet') {
      KS.batDauQuet(hsId);
      return json(res, 200, { ok: true, quet: KS.trangThaiQuet(hsId) });
    }
    if (P && duong === 'kham-kenh/sua') {
      try {
        return json(res, 200, { ok: true, ...(await KS.suaGiup(b)) });
      } catch (e) {
        throw loi(400, e.message);
      }
    }
    if (G) {
      const quet = KS.trangThaiQuet(hsId);
      return json(res, 200, {
        ok: true,
        quet,
        kq: !quet || quet.xong ? KS.choXem(KS.ketQua(hsId)) : null,
        bao: KK.baoBat(),
        kieu_bao: BDT.kieuBao(),
      });
    }
  }
  // 🩺 Khám kênh: điểm sức khỏe từng kênh + lời khuyên hôm nay
  if (duong === 'kham-kenh' || duong === 'kham-kenh/bao' || duong === 'kham-kenh/gui-thu') {
    const b = P ? await docThan(req) : {};
    const hsId = (HS.lay(b.ho_so || url.searchParams.get('ho_so')) || HS.dangChon()).id;
    if (P && duong === 'kham-kenh/bao') return json(res, 200, { ok: true, bao: KK.datBao(b.bat) });
    if (P && duong === 'kham-kenh/gui-thu') {
      try {
        return json(res, 200, {
          ok: true,
          kieu: await KK.guiBao(hsId, { thu: true }),
        });
      } catch (e) {
        throw loi(400, e.message);
      }
    }
    // điểm trên trang chủ = điểm lần khám đầy đủ gần nhất (cùng số với tab Khám kênh)
    const theoSau = (kq) => {
      const s = KS.ketQua(hsId);
      if (!s) return kq;
      return {
        ...kq,
        kenh: kq.kenh.map((k) => {
          const x = s.kenh.find((y) => y.id === k.id);
          return x && x.diem != null ? { ...k, diem: x.diem, mau: x.mau } : k;
        }),
      };
    };
    if (G)
      return json(res, 200, {
        ok: true,
        ...theoSau(KK.kham(hsId)),
        loi_khuyen: KK.loiKhuyenCache(hsId),
        bao: KK.baoBat(),
        kieu_bao: BDT.kieuBao(),
      });
    if (P) {
      try {
        return json(res, 200, {
          ok: true,
          ...theoSau(KK.kham(hsId)),
          loi_khuyen: await KK.loiKhuyen(hsId, { moi: Boolean(b.moi) }),
          bao: KK.baoBat(),
          kieu_bao: BDT.kieuBao(),
        });
      } catch (e) {
        throw loi(400, e.message);
      }
    }
  } // 💡 Gợi ý kịch bản trang chủ: học từ video shop đã đăng (tiêu đề, mô tả, sản phẩm, lượt xem)
  if (duong === 'goi-y-kb') {
    const b = P ? await docThan(req) : {};
    const hsId = (HS.lay(b.ho_so || url.searchParams.get('ho_so')) || HS.dangChon()).id;
    if (G) return json(res, 200, { ok: true, goi_y: KB.goiYCache(hsId) });

    const mau = V.dsViec()
      .filter(
        (j) =>
          j.ho_so === hsId &&
          j.loai === 'video' &&
          Object.values(j.dang || {}).some((d) => d?.trang_thai === 'xong'),
      )
      .slice(0, 40)
      .map((j) => {
        const xs = Object.entries(j.dang).filter(([, d]) => d?.trang_thai === 'xong');
        const luot = Math.max(-1, ...xs.map(([, d]) => d.xem?.luot ?? -1));
        const nt = (xs[0]?.[0] || '').split('-')[0];
        const nd = j.noi_dung?.[nt] || j.noi_dung || {};
        return {
          nt,
          tieu_de: String(nd.tieu_de || j.noi_dung?.tieu_de || j.ten_goc || '').slice(0, 160),
          mo_ta: String(nd.mo_ta || '').slice(0, 300),
          san_pham: String(j.san_pham_video?.ten || j.san_pham_video?.[0]?.ten || ''),
          luot: luot >= 0 ? luot : null,
        };
      });
    try {
      return json(res, 200, {
        ok: true,
        goi_y: await KB.goiY(hsId, mau, { moi: Boolean(b.moi) }),
      });
    } catch (e) {
      throw loi(400, e.message);
    }
  }

  if (G && duong === 'bao') return json(res, 200, { ok: true, bao: await BDT.trangThaiBao() });
  if (P && duong === 'bao/luu') {
    const b = await docThan(req);
    const kq = await BDT.luuBao({ kieu: b.kieu, email: b.email }).catch((e) => {
      throw loi(400, e.message);
    });
    return json(res, 200, { ok: true, bao: kq });
  }
  if (P && duong === 'bao/thu') {
    await BDT.guiThuBao().catch((e) => {
      throw loi(400, e.message);
    });
    return json(res, 200, { ok: true, bao: await BDT.trangThaiBao() });
  }
  if (P && duong === 'chuot-bay/kieu') {
    const b = await docThan(req);
    luuCaiDat({ chuot_bay: { kieu: b.kieu === 'nguoi' ? 'nguoi' : 'ai' } });
    return json(res, 200, { ok: true });
  }
  if (P && duong === 'chuot-bay/hien') {
    const b = await docThan(req);
    luuCaiDat({ chuot_bay: { hien: Boolean(b.bat) } });
    return json(res, 200, { ok: true });
  }
  if (G && duong === 'thiet-bi')
    return json(res, 200, {
      thiet_bi: THIET_BI.map(({ id, ten, tao_luc: tao, lan_cuoi: cuoi }) => ({
        id,
        ten,
        tao_luc: tao,
        lan_cuoi: cuoi,
      })),
    });
  if (P && phan[0] === 'thiet-bi' && phan[2] === 'go') {
    const i = THIET_BI.findIndex((x) => x.id === phan[1]);
    if (i >= 0) THIET_BI.splice(i, 1);
    luuTB();
    return json(res, 200, { ok: true });
  }
  if (P && phan[0] === 'ket-noi') {
    const nt = phan[1];
    if (phan[2] === 'go') {
      await KN.goKetNoi(nt);
      return json(res, 200, { ok: true });
    }
    if (phan[2] === 'chon') {
      const b = await docThan(req);
      return json(res, 200, {
        ok: true,
        ten: KN.chonTrang(nt, String(b.page_id || '')),
      });
    }
    if (nt === 'dan-link') {
      const b = await docThan(req);
      let u;
      try {
        u = new URL(String(b.url || '').trim());
      } catch {
        throw loi(400, 'Link không đúng, hãy chép nguyên địa chỉ trên thanh địa chỉ');
      }
      const kq = await KN.nhanMa(new URLSearchParams(u.search || u.hash.slice(1)));
      return json(res, 200, { ok: true, ...kq });
    }
  }
  // Hủy tất cả file đang nhận: xóa các file dở và nhớ lượt gửi đã hủy để điện thoại không gửi tiếp các file còn lại trong hàng
  if (P && duong === 'huy-nhan-het') {
    let n = 0;
    for (const j of V.dsViec().filter((x) => x.trang_thai === 'dang-tai')) {
      if (j.lo?.id) LO_HUY.add(j.lo.id);
      thu(() => V.xoa(j.id));
      n++;
    }
    LO_HUY_LUC.set('moi', Date.now());
    return json(res, 200, { ok: true, huy: n });
  }
  if (P && duong === 'mo-thu-muc-luu') {
    // mở thư mục của shop đang chọn (có sẵn Chờ đăng / Đã đăng / Lỗi)
    moThuMuc(V.damBaoThuMucShop(HS.dangChon()), false);
    return json(res, 200, { ok: true });
  }
  throw loi(404, 'Không có chức năng này');
}

// ---------- Sức khỏe kênh: kênh cần đăng nhập lại ----------
// Dựa trên trạng thái đã biết: kênh từng đăng nhập (có tên tài khoản) mà nay chưa nối, cửa sổ đăng nhập báo lỗi,
// hoặc lượt đăng gần nhất của kênh lỗi vì hết đăng nhập (chưa có lượt đăng thành công nào sau đó).
const LOI_DN = /đăng nhập|dang nhap|log ?in|sign ?in|checkpoint|phiên.*hết|session/i;
function kenhCanDangNhap() {
  const bang = KN.bangTrangThai();
  const cuoi = new Map(); // kid -> lượt đăng mới nhất
  for (const j of V.ds()) {
    for (const [kid, d] of Object.entries(j.dang || {})) {
      if (!d || !['xong', 'loi'].includes(d.trang_thai)) continue;
      const luc = d.luc || j.tao_luc || 0;
      if (!cuoi.has(kid) || cuoi.get(kid).luc < luc) cuoi.set(kid, { luc, d });
    }
  }
  const ra = [];
  for (const hs of HS.ds()) {
    for (const k0 of hs.kenh) {
      const k = bang.get(k0.id);
      if (!k) continue;
      let ly = '';
      if (!k.ket_noi && k.ten) ly = 'Đã thoát đăng nhập';
      else if (k.dang_nhap_web?.loi) ly = 'Đăng nhập chưa xong';
      else {
        const c = cuoi.get(k.id);
        // Đã đăng nhập lại SAU lần lỗi đó, hoặc đang đăng nhập lại: thôi báo (không hiện thẻ đỏ mâu thuẫn)
        const dnLai = Number(biMatKenh(k.id)?.luc) || 0;
        if (
          c &&
          c.d.trang_thai === 'loi' &&
          LOI_DN.test(String(c.d.loi || '')) &&
          Date.now() - c.luc < 7 * 864e5 &&
          dnLai < c.luc &&
          !k.dang_nhap_web?.dang
        )
          ly = 'Lần đăng gần nhất báo hết đăng nhập';
      }
      if (ly)
        ra.push({
          id: k.id,
          nt: k.nt,
          ten: k.nhan || k.nt,
          tai_khoan: k.ten || '',
          ho_so: hs.id,
          ten_ho_so: hs.ten,
          ly_do: ly,
        });
    }
  }
  return ra;
}
// Mỗi sáng (từ 7 giờ) kiểm 1 lần: có kênh cần đăng nhập lại thì báo theo cài đặt Báo khi đăng xong (Email / Telegram)
setInterval(async () => {
  const bay = new Date();
  if (bay.getHours() < 7) return;
  const ngay = bay.toISOString().slice(0, 10);
  if (caiDat().suc_khoe_ngay === ngay) return;
  luuCaiDat({ suc_khoe_ngay: ngay });
  const ds = kenhCanDangNhap();
  if (!ds.length) return;
  await BDT.baoSucKhoe(ds).catch((e) => console.log('Báo sức khỏe kênh lỗi:', e.message));
}, 10 * 60000).unref();

// ---------- Cài đặt trên điện thoại (đồng bộ 2 chiều với máy tính) ----------
// Điện thoại sửa: tăng DT_SUA.lan, máy tính thấy số đổi thì tự nạp lại. Máy tính sửa: điện thoại tự nạp lại khi mở tab Cài đặt / 15 giây 1 lần.
const DT_SUA = { lan: 0, ten: '' };
async function caiDatDt() {
  const cd = caiDat();
  const l = cd.lich || {};
  const bao = await BDT.trangThaiBao().catch(() => ({
    kieu: 'email',
    email: '',
  }));
  return {
    ho_so: HS.ds().map((h) => ({
      id: h.id,
      ten: h.ten,
      ai: {
        ten_kenh: h.ai?.ten_kenh || '',
        nganh_hang: h.ai?.nganh_hang || '',
        giong_van: h.ai?.giong_van || '',
        thong_tin_shop: h.ai?.thong_tin_shop || '',
        hashtag_co_dinh: h.ai?.hashtag_co_dinh || [],
        dieu_cam: h.ai?.dieu_cam || '',
      },
      nen_tang_md: h.nen_tang_md || null,
    })),
    ho_so_chon: HS.dangChon().id,
    sau_ai: cd.sau_ai,
    nen_tang_mac_dinh: cd.nen_tang_mac_dinh,
    lich: {
      kieu: l.kieu,
      gio_tu: l.gio_tu,
      gio_den: l.gio_den,
      toi_da_ngay: l.toi_da_ngay,
      cach_phut: l.cach_phut,
    },
    bao: {
      kieu: bao.kieu,
      email: bao.email || '',
      telegram: Boolean(bao.telegram?.co && bao.telegram?.bat !== false),
    },
  };
}
async function luuCaiDatDt(b, tb) {
  const moi = {};
  if (['cho-duyet', 'dang-ngay', 'len-lich'].includes(b.sau_ai)) {
    moi.sau_ai = b.sau_ai;
    moi.tu_dang = b.sau_ai === 'dang-ngay';
  }
  if (b.nen_tang_mac_dinh && typeof b.nen_tang_mac_dinh === 'object')
    moi.nen_tang_mac_dinh = Object.fromEntries(
      V.NEN_TANG.map((nt) => [nt, Boolean(b.nen_tang_mac_dinh[nt])]),
    );
  if (b.lich && typeof b.lich === 'object') {
    const l = {};
    const gio = (x) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x || '')) ? String(x) : null);
    if (['gio-vang', 'cach-deu'].includes(b.lich.kieu)) l.kieu = b.lich.kieu;
    if (gio(b.lich.gio_tu)) l.gio_tu = gio(b.lich.gio_tu);
    if (gio(b.lich.gio_den)) l.gio_den = gio(b.lich.gio_den);
    const so = (x, a, z) => {
      const n = Math.round(Number(x));
      return Number.isFinite(n) ? Math.min(z, Math.max(a, n)) : undefined;
    };
    if (so(b.lich.toi_da_ngay, 1, 20) !== undefined) l.toi_da_ngay = so(b.lich.toi_da_ngay, 1, 20);
    if (so(b.lich.cach_phut, 15, 1440) !== undefined) l.cach_phut = so(b.lich.cach_phut, 15, 1440);
    if (Object.keys(l).length) moi.lich = l;
  }
  if (Object.keys(moi).length) luuCaiDat(moi);
  if (b.bao && typeof b.bao === 'object') {
    const kieu = ['email', 'telegram', 'tat'].includes(b.bao.kieu) ? b.bao.kieu : undefined;
    if (kieu === 'telegram' && !BDT.coTelegram())
      throw loi(
        400,
        'Telegram chưa cài: nối Telegram ở máy tính (Cài đặt › Báo khi đăng xong) trước',
      );
    await BDT.luuBao({
      kieu,
      email: b.bao.email !== undefined ? String(b.bao.email).slice(0, 120).trim() : undefined,
    }).catch((e) => {
      throw loi(400, e.message);
    });
  }
  DT_SUA.lan++;
  DT_SUA.ten = tb.ten;
}

async function apiDt(req, res, url, duong) {
  const phan = duong.split('/').filter(Boolean);
  if (req.method === 'POST' && duong === 'ghep') {
    const b = await docThan(req);
    if (!dungMaGhep(b.ma))
      throw loi(403, 'Mã QR đã hết hạn: trên máy tính bấm "Đổi mã" rồi quét lại');
    const token = crypto.randomBytes(24).toString('base64url');
    const tb = {
      id: crypto.randomBytes(6).toString('hex'),
      ten: String(b.ten || 'Điện thoại').slice(0, 60),
      bam: bam(token),
      tao_luc: Date.now(),
      lan_cuoi: Date.now(),
    };
    THIET_BI.push(tb);
    luuTB();
    return json(res, 200, { token, ten_may: caiDat().ten_may });
  }
  const tb = thietBiTu(req, url);
  if (!tb) throw loi(401, 'Điện thoại chưa kết nối hoặc đã bị gỡ: quét lại mã QR trên máy tính');
  const G = req.method === 'GET';
  if (G && duong === 'trang-thai') {
    const kn = KN.trangThaiKetNoi();
    return json(res, 200, {
      ten_may: caiDat().ten_may,
      ten_dt: tb.ten,

      ket_noi: Object.fromEntries(
        Object.entries(kn).map(([k, v]) => [k, { ket_noi: v.ket_noi, ten: v.ten }]),
      ),
      ho_so: hoSoGuiVe(true),
      ho_so_chon: HS.dangChon().id,
      mac_dinh: {
        nen_tang: caiDat().nen_tang_mac_dinh,
        sau_ai: caiDat().sau_ai,
        tu_dang: caiDat().sau_ai === 'dang-ngay',
      },
      ai_dang_dung: AI.cheDoDung(),
      ten_ai: AI.TEN_AI[AI.cheDoDung()],
      ai_tinh_trang: AI.tinhTrangAi(),
      // vào qua đường hầm nhưng đang ở cùng mạng nhà: đưa link gửi thẳng qua Wi-Fi (kèm mã ghép để trang LAN tự nối)
      lan: TX.quaDuongHam(req) && TX.cungMangNha(req) ? `${urlDt()}#m=${maGhepHienTai().ma}` : '',
    });
  }
  if (G && duong === 'cai-dat') return json(res, 200, await caiDatDt());
  if (req.method === 'POST' && duong === 'cai-dat') {
    await luuCaiDatDt(await docThan(req), tb);
    return json(res, 200, { ok: true, ...(await caiDatDt()) });
  }
  // ⚙ Cài đặt đăng đầy đủ của kênh từ điện thoại (): đọc / lưu như trên máy tính (đọc danh sách phát YouTube thì làm ở máy tính)
  if (req.method === 'POST' && phan[0] === 'kenh' && phan[1] && phan[2] === 'cau-hinh') {
    const kid = phan[1];
    const nt = HS.ntCua(kid);
    if (!HS.kenh(kid)) throw loi(404, 'Không thấy kênh này');
    const b = await docThan(req);
    if (b.tc && typeof b.tc === 'object') {
      const tc = TC.lamSachTuyChon(nt, { ...TC.macDinhKenh(kid), ...b.tc });
      if (!tc) throw loi(400, 'Nền tảng này chưa có bảng cấu hình');
      const { san_pham: _sp, ...md } = tc;
      luuCaiDat({ tuy_chon_kenh: { [kid]: md } });
      DT_SUA.lan++;
    }
    return json(res, 200, {
      ok: true,
      nt,
      tc: TC.macDinhKenh(kid),
      ds_phat: TC.dsPhat(kid),
      danh_muc: TC.DANH_MUC_YT,
    });
  }
  if (req.method === 'POST' && phan[0] === 'kenh' && phan[2] === 'danh-sach-phat')
    throw loi(
      400,
      'Đọc danh sách phát từ kênh: bấm ở máy tính (Cài đặt › 🚀 Đăng bài). Ở đây gõ đúng tên danh sách phát là được',
    );
  // Sửa hồ sơ shop từ điện thoại: tên, thông tin cho AI, kênh tích sẵn
  if (req.method === 'POST' && phan[0] === 'ho-so' && phan[1] && phan[2] === 'luu') {
    const b = await docThan(req);
    if (!HS.lay(phan[1])) throw loi(404, 'Không thấy hồ sơ này');
    thu(() =>
      HS.sua(phan[1], {
        ten: b.ten,
        ai: b.ai ? shopTuGiaoDien(b.ai) : undefined,
        nen_tang_md: b.nen_tang_md,
      }),
    );
    DT_SUA.lan++;
    DT_SUA.ten = tb.ten;
    return json(res, 200, { ok: true, ...(await caiDatDt()) });
  }
  if (G && duong === 'viec')
    return json(res, 200, {
      viec: V.xemNhieu(
        V.ds()
          .filter((job) => !job.gui_den)
          .slice(0, 100),
        true,
        tb.id,
      ),
    });
  if (G && duong === 'file-da-gui')
    return json(res, 200, {
      files: V.ds()
        .filter((j) => j.gui_den === tb.id && j.trang_thai === 'da-luu')
        .slice(0, 100)
        .map((j) => ({
          id: j.id,
          ten: j.ten_goc,
          loai: j.loai,
          byte: j.kich_thuoc,
          luc: j.nhan_xong_luc,
        })),
    });
  if (G && phan[0] === 'file-da-gui' && phan[1]) {
    const job = V.lay(phan[1]);
    if (job?.gui_den !== tb.id || job.trang_thai !== 'da-luu')
      throw loi(404, 'Không thấy file này');
    return guiFile(req, res, job.file, {
      riengTu: true,
      ...(url.searchParams.has('tai') ? { ten: job.ten_goc } : {}),
    });
  }
  if (phan[0] === 'tai-len' && phan[1] && phan[1] !== 'bat-dau') {
    const job = V.lay(phan[1]);
    if (job && (job.gui_den || job.thiet_bi !== tb.id)) throw loi(404, 'Không thấy lượt gửi này');
  }
  if (phan[0] === 'viec' && phan[1]) return apiViec(req, res, url, phan, true, tb);
  if (phan[0] === 'kich-ban')
    return apiKichBan(req, res, phan, {
      nguon: 'dien-thoai',
      ten_thiet_bi: tb.ten,
    });
  if (G && duong === 'lich') {
    const l = lichGuiVe(url.searchParams.get('ho_so'));
    return json(res, 200, {
      ho_so: l.ho_so,
      kenh: l.kenh,
      gio_vang: l.gio_vang,
      sap_dang: l.sap_dang,
      cho_xep: l.cho_xep,
      cho_xem_lai: l.cho_xem_lai,
    });
  }
  if (req.method === 'POST' && duong === 'lich/xep-het')
    return json(res, 200, { ok: true, ...thu(() => V.xepHet()) });
  if (req.method === 'POST' && duong === 'tai-len/bat-dau')
    return batDauTaiLen(req, res, 'dien-thoai', tb);
  if (req.method === 'GET' && phan[0] === 'tai-len' && phan[1] && phan[2] === 'tien-do')
    return tienDoNhan(res, phan[1]);
  if (req.method === 'PUT' && phan[0] === 'tai-len' && phan[1] && phan[2] === 'phan')
    return nhanPhan(req, res, phan[1], Number(url.searchParams.get('tu')));
  if (req.method === 'PUT' && phan[0] === 'tai-len' && phan[1])
    return nhanKhuc(req, res, phan[1], Number(url.searchParams.get('tu')));
  throw loi(404, 'Không có chức năng này');
}

async function xuLyYeuCau(req, res) {
  const url = new URL(req.url, 'http://x');
  let p;
  try {
    p = decodeURIComponent(url.pathname);
  } catch {
    return json(res, 400, { loi: 'Địa chỉ sai' });
  }
  // Xem trước mẫu ảnh bìa nằm trong iframe của chính trang LUU DINH HUNG: chỉ cho khung cùng nguồn
  res.setHeader(
    'X-Frame-Options',
    ['/api/pc/bia-thu-vien/xem', '/web/inbox.html'].includes(p) ? 'SAMEORIGIN' : 'DENY',
  );
  if (p === '/web/inbox.html')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
    );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const mayNay = laMayNay(req);
  if (p.startsWith('/api/desktop/')) {
    if (!mayNay || !DESKTOP.authorized(req.headers['x-ldh-desktop']))
      return json(res, 403, { loi: 'Không được phép' });
    if (req.method === 'POST' && p === '/api/desktop/shutdown') {
      // This endpoint is only used by our owning native launcher during exit.
      V.luuNgay();
      KB.luuNgay();
      json(res, 200, { ok: true });
      setTimeout(tat, 100);
      return;
    }
    if (req.method === 'GET' && p === '/api/desktop/next')
      return json(res, 200, {
        command: await DESKTOP.nextCommand({ inline: req.headers['x-ldh-inline'] === '1' }),
      });
    if (req.method === 'POST' && p === '/api/desktop/result') {
      DESKTOP.complete(await docThan(req, 32 * 1024 * 1024));
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { loi: 'Không có thao tác này' });
  }

  if (p === '/api/ping') return json(res, 200, { ung_dung: 'luu-dinh-hung-video', tich_hop: true });
  if (req.method === 'GET' && p === '/')
    return guiTinh(res, mayNay ? 'desktop.html' : 'mobile.html');
  if (req.method === 'GET' && (p === '/dt' || p === '/dt/')) return guiTinh(res, 'mobile.html');
  if (req.method === 'GET' && p.startsWith('/web/')) return guiTinh(res, p.slice(5));
  if (req.method === 'GET' && p === '/manifest.webmanifest')
    return guiTinh(res, 'manifest.webmanifest');
  // Icon "Thêm vào màn hình chính": iPhone (Safari / Chrome) tự tìm ở gốc trang, không cần đăng nhập
  if (req.method === 'GET' && /^\/apple-touch-icon(-precomposed)?(-180x180)?\.png$/.test(p))
    return guiTinh(res, 'apple-touch-icon.png');
  if (req.method === 'GET' && p === '/favicon.ico') return guiTinh(res, 'favicon.ico');
  if (p.startsWith('/oauth/')) {
    if (!laLoopback(req)) return json(res, 403, { loi: 'Chỉ nhận trên máy tính chạy phần mềm' });
    try {
      const kq = await KN.nhanMa(url.searchParams);
      return trangThongBao(
        res,
        true,
        kq.can_chon
          ? 'Đã kết nối Facebook: quay lại phần mềm để chọn Fanpage'
          : `Đã kết nối ${TEN_NT[kq.nt]}${kq.ten ? ': ' + kq.ten : ''}`,
      );
    } catch (e) {
      return trangThongBao(res, false, e.message);
    }
  }
  if (p.startsWith('/ket-noi/')) {
    if (!mayNay) return json(res, 403, { loi: 'Chỉ dùng trên máy tính chạy phần mềm' });
    try {
      // ?xem=1: xin thêm quyền xem video đã đăng (TikTok), để tìm giờ vàng theo kênh
      res.writeHead(302, {
        Location: KN.linkKetNoi(p.split('/')[2], CONG, {
          xemKenh: url.searchParams.get('xem') === '1',
        }),
      });
      return res.end();
    } catch (e) {
      return trangThongBao(res, false, e.message);
    }
  }
  if (p.startsWith('/api/pc/')) {
    if (!mayNay) return json(res, 403, { loi: 'Chỉ dùng trên máy tính chạy phần mềm' });
    if (req.method !== 'GET' && req.headers['x-ldh'] !== '1')
      return json(res, 403, { loi: 'Thiếu xác nhận' });
    return apiPc(req, res, url, p.slice(8));
  }
  if (p.startsWith('/api/dt/')) return apiDt(req, res, url, p.slice(8));
  json(res, 404, { loi: 'Không có trang này' });
}

// ---------- Khởi động ----------
async function dangChayRoi(cong) {
  try {
    const r = await fetch(`http://127.0.0.1:${cong}/api/ping`, {
      signal: AbortSignal.timeout(1500),
    });
    const j = await r.json();
    return j.ung_dung === 'luu-dinh-hung-video' && j.tich_hop;
  } catch {
    return false;
  }
}

function lang(cong) {
  return new Promise((ok, hong) => {
    const sv = http.createServer((req, res) => {
      xuLyYeuCau(req, res).catch((e) => {
        if (res.headersSent) return res.destroy();
        json(res, e.trang || 500, {
          loi: e.message || 'Lỗi không rõ',
        });
      });
    });
    sv.requestTimeout = 0;
    sv.headersTimeout = 60000;
    sv.keepAliveTimeout = 65000;
    sv.once('error', hong);
    sv.listen(cong, '0.0.0.0', () => ok(sv));
  });
}

const congMuon = Number(process.env.LDH_PORT) || caiDat().cong || 7799;
if (await dangChayRoi(congMuon)) {
  console.log('LUU DINH HUNG đang chạy rồi, mở giao diện.');
  if (!KHONG_MO) moTrinhDuyet(`http://localhost:${congMuon}/`);
  process.exit(0);
}
for (let c = congMuon; c < congMuon + 10; c++) {
  try {
    await lang(c);
    CONG = c;
    break;
  } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
  }
}
if (!CONG) {
  console.error('Không mở được cổng mạng nào từ ' + congMuon);
  process.exit(1);
}
fs.mkdirSync(caiDat().thu_muc_luu, { recursive: true });
datCongStudio(CONG);
V.khoiDong();
KB.khoiDong();
LX.khoiDong();
KK.khoiDong();
KS.datNguonDN(kenhCanDangNhap);
TX.khoiDong(CONG);
// Kênh đã đăng nhập sẵn mà thiếu ảnh đại diện (logo): lặng lẽ bổ sung 1 lần sau khi mở app, từng kênh một, chạy ngầm
setTimeout(() => {
  try {
    CB.boSungAnhKenh([...HS.bangKenh().keys()]).catch(() => {});
  } catch {
    /* bỏ qua */
  }
}, 45000).unref?.();
console.log('LUU DINH HUNG TRANFER / AUTO UPLOAD VIDEO đang chạy');
console.log(`  Máy tính:   http://localhost:${CONG}/`);
console.log(`  Điện thoại: ${urlDt()}  (quét mã QR trên giao diện máy tính)`);
console.log(`  Lưu file:   ${caiDat().thu_muc_luu}`);
if (!KHONG_MO) moTrinhDuyet(`http://localhost:${CONG}/`);

let dangTat = false;
async function tat() {
  if (dangTat) return;
  dangTat = true;
  V.luuNgay();
  KB.luuNgay();
  await stopStudio();
  process.exit(0);
}
process.on('SIGINT', tat);
process.on('SIGTERM', tat);
