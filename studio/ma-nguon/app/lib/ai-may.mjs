/* 🧠 AI chạy ngay trên máy khách cho ⚡ EDIT 2027 (chủ shop 18/11/2026: "giống y chức năng AI Claude edit nhưng hoàn toàn sài free, trên máy tính").
   llama.cpp (llama-server, GitHub ggml-org) + Qwen3-VL-4B-Instruct (Hugging Face Qwen, giấy phép Apache-2.0): xem hình + viết tiếng Việt,
   không tốn token, không cần tài khoản, không cần mạng khi dựng. Bộ tải 1 lần (~2,9 GB) vào tools\ai-may (không nằm trong app\, không đóng gói).
   Máy có card đồ hoạ (Vulkan, trống ≥ 3,5 GB) thì chạy trên card, không thì chạy CPU. Đo 18/11 trên máy dựng (i5-14600KF, RTX 3050 6 GB):
   nạp 8-19 giây; xem 1 tấm ghép 9 khung ~20-24 giây; viết ~600 chữ (token) ~20 giây trên card, ~37 giây CPU.
   Mac chip Apple (chủ shop 18/11: "bản trợ lý ai, chưa sài được cho mac à, làm đi cho mac edit"): 1 bộ chạy llama.cpp macos-arm64 cho cả GPU (Metal)
   lẫn CPU, dùng chung bộ não + phần nhìn hình với Windows. GPU của Mac lấy bộ nhớ từ RAM nên chỉ xét RAM trống. Mac chip Intel chưa hỗ trợ. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import net from 'net';
import crypto from 'crypto';
import { spawn, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { damBaoVC } from './vc-runtime.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// ATD_THU_AI_DIR: chỉ cho bài thử (tải / giải nén vào thư mục tạm, không đụng bộ AI thật của máy)
export const AI_DIR = process.env.ATD_THU_AI_DIR || path.join(APP, '..', 'tools', 'ai-may');
// đổi bản llama.cpp / bộ não: sửa đúng các dòng này (cỡ + SHA-256 lấy từ GitHub / Hugging Face), app tự tải phần còn thiếu
export const BO = {
  // Mac chip Apple: gói .tar.gz; các thư viện .dylib phải nằm nguyên chỗ cạnh llama-server (cỡ + SHA-256 theo trang phát hành GitHub b12490)
  mac: { ten: 'llama-b12490-bin-macos-arm64.tar.gz', co: 17212603, sha: '841b0af8b3fd84e705ad1a78df95483860c38e2c7229ec514df6404f5d082afd', url: 'https://github.com/ggml-org/llama.cpp/releases/download/b12490/llama-b12490-bin-macos-arm64.tar.gz', giai: 'llama-mac' },
  model: { ten: 'Qwen3VL-4B-Instruct-Q4_K_M.gguf', co: 2497281664, sha: '66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a', url: 'https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/main/Qwen3VL-4B-Instruct-Q4_K_M.gguf' },
  mmproj: { ten: 'mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf', co: 453974304, sha: '30ba2c7dd3127a4561b6cba9d13d0f711c91bdb38742e2f56d73c8cb596bd06d', url: 'https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/main/mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf' },
  vulkan: { ten: 'llama-b12490-bin-win-vulkan-x64.zip', co: 38524485, sha: '51e27d9862b064ba283e19c6f8cfda7c2dcb249080ea4a9a39c19686a2d2e860', url: 'https://github.com/ggml-org/llama.cpp/releases/download/b12490/llama-b12490-bin-win-vulkan-x64.zip', giai: 'llama-vulkan' },
  cpu: { ten: 'llama-b12490-bin-win-cpu-x64.zip', co: 25444064, sha: 'f284c21e706bd116c00092a7b3fd02d37552779b9af60495dfac5afc84dbced4', url: 'https://github.com/ggml-org/llama.cpp/releases/download/b12490/llama-b12490-bin-win-cpu-x64.zip', giai: 'llama-cpu' }
};
const coDu = f => { try { return fs.statSync(path.join(AI_DIR, f.ten)).size === f.co; } catch { return false; } };
// loại máy chạy được bộ AI: 'win' (Windows 64-bit), 'mac' (Mac chip Apple), '' = chưa hỗ trợ. ATD_THU_NEN: chỉ cho bài thử (giả máy Mac trên Windows)
const NEN = () => ['win', 'mac'].includes(process.env.ATD_THU_NEN) ? process.env.ATD_THU_NEN : process.platform === 'win32' ? 'win' : process.platform === 'darwin' && process.arch === 'arm64' ? 'mac' : '';
const BO_CHAY = { win: ['cpu', 'vulkan'], mac: ['mac'] };   // bộ chạy cần tải theo loại máy
/* llama-server của 1 bộ chạy. Gói Windows giải nén ra ngay thư mục; gói Mac có thể có thư mục con (build/bin…):
   tìm 1 lần rồi nhớ, không dời file (các .dylib phải nằm đúng chỗ gói đặt) */
const exeNho = {};
function exeCua(loai) {
  const goc = path.join(AI_DIR, BO[loai].giai), ten = loai === 'mac' ? 'llama-server' : 'llama-server.exe', thang = path.join(goc, ten);
  if (loai !== 'mac' || fs.existsSync(thang)) return thang;
  if (exeNho[loai] && fs.existsSync(exeNho[loai])) return exeNho[loai];
  const tim = (d, sau) => {
    let ds = []; try { ds = fs.readdirSync(d, { withFileTypes: true }); } catch { return ''; }
    const f = ds.find(e => e.isFile() && e.name === ten); if (f) return path.join(d, ten);
    for (const e of ds) if (sau > 0 && e.isDirectory()) { const r = tim(path.join(d, e.name), sau - 1); if (r) return r; }
    return '';
  };
  const r = tim(goc, 4);
  if (r) exeNho[loai] = r;
  return r || thang;
}
const lyDoKhong = () => process.platform === 'darwin' ? 'Trợ Lý AI Edit chạy trên Mac chip Apple (M1 trở lên); máy Mac chip Intel chưa chạy được' : 'Trợ Lý AI Edit hiện chạy trên Windows và Mac chip Apple';

/* Bộ AI trên máy đã sẵn sàng chưa: {ho_tro, nen, san_sang, thieu: [tên file], can_tai_mb} (chỉ xét cỡ file; SHA kiểm lúc tải) */
export function trangThai() {
  const nen = NEN();
  if (!nen) return { ho_tro: false, san_sang: false, thieu: [], can_tai_mb: 0, ly_do: lyDoKhong() };
  // bộ chạy tính là có khi đã giải nén ra llama-server; bộ não + phần nhìn hình tính là có khi đúng cỡ
  const thieu = [...BO_CHAY[nen], 'mmproj', 'model'].map(k => [k, BO[k]]).filter(([k, f]) => f.giai ? !fs.existsSync(exeCua(k)) : !coDu(f)).map(([, f]) => f);
  const coMay = BO_CHAY[nen].some(k => fs.existsSync(exeCua(k)));
  return { ho_tro: true, nen, san_sang: coDu(BO.model) && coDu(BO.mmproj) && coMay, thieu: thieu.map(f => f.ten), can_tai_mb: Math.round(thieu.reduce((s, f) => s + f.co, 0) / 1048576) };
}

/* tải 1 file: tải tiếp được khi đứt (Range), kiểm cỡ + SHA-256, ghi .tai rồi mới đổi tên.
   27/11/2026 (nhóm Fix Studio ATD, 5 máy khách cả Mac): .tai THỪA cỡ (2 lượt tải cùng ghi nối 1 file) làm kẹt "tải về chưa đủ, bấm lại" mãi,
   phải xoá tay. Nay: .tai lớn hơn chuẩn / máy chủ trả sai đoạn (Content-Range lệch) / ghi lố cỡ → xoá, tải lại từ đầu, không bắt khách bấm.
   Đứt mạng giữa chừng mà vẫn tải thêm được thì tải tiếp mãi; chỉ báo lỗi khi 4 lượt liền không thêm được byte nào. Treo 60 giây không có dữ liệu = đứt. */
const CHO_TREO = +process.env.ATD_THU_CHO_TREO || 60000;   // ATD_THU_CHO_TREO: chỉ cho bài thử
async function tai1(f, onPct) {
  const dich = path.join(AI_DIR, f.ten), tam = dich + '.tai', coTam = () => { try { return fs.statSync(tam).size; } catch { return 0; } };
  const xoaLai = () => fs.rmSync(tam, { force: true });
  for (let lan = 1, hong = 0, xoa = 0; lan <= 60; lan++) {
    let co = coTam();
    if (co > f.co) { xoaLai(); co = 0; if (++xoa > 3) throw new Error(f.ten + ' tải về bị thừa nhiều lần, kiểm tra mạng rồi bấm lại'); }
    if (co < f.co) {
      const truoc = co, ac = new AbortController(); let treo;
      const henTreo = () => { clearTimeout(treo); treo = setTimeout(() => ac.abort(new Error('mạng đứng 60 giây')), CHO_TREO); };
      try {
        henTreo();
        const r = await fetch(f.url, { signal: ac.signal, headers: Object.assign({ 'User-Agent': 'atd-studio' }, co ? { Range: `bytes=${co}-` } : {}) });
        if (r.status === 416) { r.body?.cancel().catch(() => {}); xoaLai(); continue; }   // đoạn xin tải tiếp không có trên máy chủ: tải lại từ đầu
        if (!r.ok) throw new Error('HTTP ' + r.status);
        let noi = false;
        if (co && r.status === 206) {
          // tải tiếp: máy chủ phải trả đúng đoạn từ byte co của đúng file f.co byte, lệch thì bỏ phần cũ tải lại từ đầu
          const m = /bytes\s+(\d+)-\d+\/(\d+)/.exec(r.headers.get('content-range') || '');
          if (!m || +m[1] !== co || +m[2] !== f.co) { r.body?.cancel().catch(() => {}); xoaLai(); continue; }
          noi = true;
        }
        const out = fs.createWriteStream(tam, { flags: noi ? 'a' : 'w' });
        let da = noi ? co : 0;
        try {
          for await (const c of r.body) {
            henTreo();
            if (da + c.length > f.co) throw Object.assign(new Error('máy chủ gửi lố cỡ'), { lo: true });
            da += c.length; if (!out.write(c)) await new Promise(ok => out.once('drain', ok)); onPct && onPct(da / f.co);
          }
        } finally { clearTimeout(treo); await new Promise(ok => out.end(ok)); }
      } catch (e) {
        clearTimeout(treo);
        if (e.lo) { xoaLai(); if (++xoa > 3) throw new Error(f.ten + ' tải về bị thừa nhiều lần, kiểm tra mạng rồi bấm lại'); continue; }
        hong = coTam() > truoc ? 0 : hong + 1;   // có tải thêm được thì không tính là lượt hỏng
        if (hong >= 4) throw new Error(`Không tải được ${f.ten} (${(ac.signal.aborted && ac.signal.reason?.message) || e.message}): kiểm tra mạng rồi bấm lại`);
        await new Promise(ok => setTimeout(ok, 3000 * Math.max(1, hong)));
        continue;
      }
    }
    const coXong = coTam();
    if (coXong !== f.co) { if (coXong > f.co) continue; hong = coXong > co ? 0 : hong + 1; if (hong >= 4) throw new Error(f.ten + ' tải về chưa đủ, kiểm tra mạng rồi bấm lại'); continue; }
    const h = crypto.createHash('sha256'); for await (const c of fs.createReadStream(tam)) h.update(c);
    if (h.digest('hex') !== f.sha) { xoaLai(); if (++xoa > 3) throw new Error(f.ten + ' tải về bị hỏng nhiều lần, bấm lại'); continue; }
    fs.renameSync(tam, dich); return;
  }
  throw new Error(f.ten + ' tải về chưa đủ, kiểm tra mạng rồi bấm lại');
}

/* 🔒 Mỗi máy chỉ 1 lượt tải bộ AI (27/11/2026: khách đóng bảng rồi mở lại bấm tải → 2 tiến trình cùng ghi nối 1 file .tai → file thừa).
   Mỗi lần tải là 1 tiến trình node riêng (job ai-may-cai) nên khoá bằng file AI_DIR/.dang-tai.json {pid, t, pct, buoc}: lượt đang tải cứ 3 giây
   ghi lại tiến độ; lượt bấm sau thấy khoá còn sống thì chỉ bám theo tiến độ đó, lượt kia xong thì kiểm lại (thiếu gì tải nốt).
   Khoá chết (tiến trình đã tắt / ✕ Hủy / quá 45 giây không ghi) thì lấy lại. */
const KHOA = () => path.join(AI_DIR, '.dang-tai.json');
const KHOA_CHET = +process.env.ATD_THU_KHOA_CHET || 45000;   // ATD_THU_KHOA_CHET: chỉ cho bài thử
const songPid = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function docKhoa() {
  try { const k = JSON.parse(fs.readFileSync(KHOA(), 'utf8')); return Object.assign(k, { tuoi: Date.now() - fs.statSync(KHOA()).mtimeMs }); } catch { return null; }
}
function layKhoa() {
  for (let thu = 0; thu < 3; thu++) {
    try { const fd = fs.openSync(KHOA(), 'wx'); fs.writeSync(fd, JSON.stringify({ pid: process.pid, t: Date.now(), pct: 0, buoc: 'Bắt đầu tải' })); fs.closeSync(fd); return true; }
    catch (e) { if (e.code !== 'EEXIST') throw e; }
    const k = docKhoa();
    if (k && songPid(k.pid) && k.tuoi < KHOA_CHET) return false;
    if (!k) { let tuoi = Infinity; try { tuoi = Date.now() - fs.statSync(KHOA()).mtimeMs; } catch {} if (tuoi < 5000) return false; }   // lượt kia vừa tạo khoá, chưa kịp ghi

    try { fs.rmSync(KHOA(), { force: true }); } catch {}   // khoá chết hoặc file khoá hỏng
  }
  return false;
}
let dangCai = null;   // cùng tiến trình gọi cai() lần 2: dùng chung lượt đang chạy
export function cai(say = () => {}) {
  if (dangCai) { dangCai.nghe.push(say); return dangCai; }
  const p = dangCai = caiKhoa(say);
  p.then(() => { dangCai = null; }, () => { dangCai = null; });
  return p;
}
function caiKhoa(say) {
  const nghe = [say], baoHet = x => nghe.forEach(s => { try { s(x); } catch {} });
  const p = (async () => {
    const nen = NEN();
    if (!nen) throw new Error(lyDoKhong());
    fs.mkdirSync(AI_DIR, { recursive: true });
    for (;;) {
      if (layKhoa()) break;
      // máy đang có lượt tải khác: bám theo tiến độ lượt đó tới khi khoá nhả (xong / lỗi / bị tắt)
      baoHet({ pct: null, buoc: 'Đang có lượt tải bộ AI khác chạy, theo dõi tiến độ lượt đó' });
      let cu = '';
      for (;;) {
        await new Promise(ok => setTimeout(ok, 1000));
        const k = docKhoa();
        if (!k || !songPid(k.pid) || k.tuoi >= KHOA_CHET) break;
        const moi = k.pct + '|' + k.buoc; if (moi !== cu) { cu = moi; baoHet({ pct: k.pct, buoc: k.buoc }); }
      }
      if (trangThai().san_sang) { baoHet({ pct: 100, buoc: 'Đã có bộ AI trên máy' }); return trangThai(); }
    }
    let vua = { pct: 0, buoc: 'Bắt đầu tải' };
    const ghi = () => { try { fs.writeFileSync(KHOA(), JSON.stringify({ pid: process.pid, t: Date.now(), ...vua })); } catch {} };
    const nhip = setInterval(ghi, 3000), nha = () => { try { if ((docKhoa() || {}).pid === process.pid) fs.rmSync(KHOA(), { force: true }); } catch {} };
    process.once('exit', nha);
    try { return await caiThat(x => { vua = x; baoHet(x); }); }
    finally { clearInterval(nhip); nha(); process.removeListener('exit', nha); }
  })();
  p.nghe = nghe;
  return p;
}
/* ⬇ Tải bộ AI trên máy (phần còn thiếu). say({pct, buoc}) báo tiến độ. Trả trangThai() */
async function caiThat(say) {
  const nen = NEN();
  const ds = [...(nen === 'mac' ? [['mac', 'Bộ chạy AI (Mac)']] : [['cpu', 'Bộ chạy AI (CPU)'], ['vulkan', 'Bộ chạy AI (card đồ hoạ)']]), ['mmproj', 'Phần nhìn hình'], ['model', 'Bộ não AI']];
  const tong = ds.reduce((s, [k]) => s + BO[k].co, 0); let xong = 0;
  for (const [k, ten] of ds) {
    const f = BO[k];
    const daCo = f.giai ? fs.existsSync(exeCua(k)) : coDu(f);
    if (!daCo) {
      if (!coDu(f)) await tai1(f, p => say({ pct: Math.round(100 * (xong + p * f.co) / tong), buoc: `Tải ${ten} (${Math.round(f.co / 1048576)} MB)` }));
      if (f.giai) {
        say({ pct: Math.round(100 * (xong + f.co) / tong), buoc: 'Giải nén ' + ten });
        const g = path.join(AI_DIR, f.giai); fs.rmSync(g, { recursive: true, force: true }); fs.mkdirSync(g, { recursive: true });
        // tar (bsdtar có sẵn trên Windows 10+ và macOS) đọc được cả .zip lẫn .tar.gz
        const r = spawnSync('tar', ['-xf', path.join(AI_DIR, f.ten), '-C', g], { windowsHide: true }), exe = exeCua(k);
        // Mac: bật quyền chạy cho llama-server (gói tar thường giữ sẵn, bật lại cho chắc). File app tự tải không bị Gatekeeper gắn cờ "tải từ mạng"
        if (k === 'mac' && fs.existsSync(exe)) try { fs.chmodSync(exe, 0o755); } catch {}
        if (r.status !== 0 || !fs.existsSync(exe)) throw new Error('Giải nén ' + ten + ' lỗi, bấm lại');
        fs.rmSync(path.join(AI_DIR, f.ten), { force: true });
      }
    }
    xong += f.co;
  }
  say({ pct: 100, buoc: 'Đã có bộ AI trên máy' });
  return trangThai();
}

const cong = () => new Promise((ok, no) => { const s = net.createServer(); s.unref(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
// card đồ hoạ của máy: [{ten, tong_mb, trong_mb}] (rỗng = không có / không chạy được bản Vulkan).
// Mac chip Apple: GPU dùng chung RAM với máy (Metal được dùng tới khoảng 2/3 RAM), nên báo theo RAM, khỏi hỏi bộ chạy
function dsCard() {
  if (NEN() === 'mac') return [{ ten: 'GPU Apple (Metal, dùng chung RAM)', tong_mb: Math.round(os.totalmem() * 0.66 / 1048576), trong_mb: Math.round(ramTrong() / 1048576), chung_ram: true }];
  if (NEN() !== 'win' || !fs.existsSync(exeCua('vulkan'))) return [];
  const r = spawnSync(exeCua('vulkan'), ['--list-devices'], { encoding: 'utf8', timeout: 20000, windowsHide: true });
  return [...String((r.stdout || '') + (r.stderr || '')).matchAll(/Vulkan\d+:\s*(.*?)\s*\((\d+) MiB, (\d+) MiB free\)/g)].map(m => ({ ten: m[1].trim(), tong_mb: +m[2], trong_mb: +m[3] }));
}
const vramTrong = () => Math.max(0, ...dsCard().map(c => c.trong_mb));
// ⚙ Cài đặt › Chạy trên (chủ shop 18/11: "chạy trên CPU hay GPU"): cai-dat.json ai_may_thiet_bi = 'tu_dong' (mặc định) | 'gpu' | 'cpu'
// ATD_THU_THIET_BI: chỉ cho bài thử (chạy thử CPU mà không sửa cai-dat.json thật)
function thietBiChon() {
  if (['gpu', 'cpu', 'tu_dong'].includes(process.env.ATD_THU_THIET_BI)) return process.env.ATD_THU_THIET_BI;
  try { const s = JSON.parse(fs.readFileSync(path.join(APP, 'cai-dat.json'), 'utf8')); return ['gpu', 'cpu'].includes(s.ai_may_thiet_bi) ? s.ai_may_thiet_bi : 'tu_dong'; } catch { return 'tu_dong'; }
}
/* Thông tin máy cho ⚙ Cài đặt: {nen, card: [{ten, tong_mb, trong_mb, chung_ram?}], cpu, luong, ram_gb, ram_trong_gb, chon} */
export function thietBi() {
  const c = os.cpus();
  return { nen: NEN(), card: dsCard(), cpu: ((c[0] || {}).model || '').trim(), luong: c.length, ram_gb: +(os.totalmem() / 1073741824).toFixed(1), ram_trong_gb: +(ramTrong() / 1073741824).toFixed(1), chon: thietBiChon() };
}
/* Các cách chạy sẽ thử, theo thứ tự (Windows: 'vulkan' card đồ hoạ / 'cpu'; Mac: 'metal' GPU Apple / 'mac-cpu'). vram: MB trống của card (Windows) */
export function cacKieu(nen, chon, vram, coCpu = true) {
  if (nen === 'mac') return chon === 'cpu' ? ['mac-cpu'] : ['metal', 'mac-cpu'];
  const thu = [];
  if (chon === 'gpu' ? vram > 0 : chon === 'tu_dong' && vram >= 3500) thu.push('vulkan');
  if (coCpu) thu.push('cpu');
  if (!thu.length) thu.push('vulkan');
  return thu;
}
const EXE_KIEU = { vulkan: 'vulkan', cpu: 'cpu', metal: 'mac', 'mac-cpu': 'mac' };
const GPU_KIEU = ['vulkan', 'metal'];

/* 🧩 Thư viện Visual C++ cho llama-server (Windows). llama.cpp cần msvcp140.dll đời mới: máy có bộ cũ trong System32 (đi kèm phần mềm đời 2019-2021)
   thì llama-server văng ngay lúc mở, mã 3221225477 (0xC0000005), không kịp ghi dòng log nào (chủ shop gửi ảnh lỗi 24/11/2026 từ 1 máy khác);
   máy thiếu hẳn bộ này thì mã 0xC0000135. System32 cũ hơn bộ app mang theo (app\vc-runtime, xem vc-runtime.mjs) thì chép bộ đó vào cạnh llama-server:
   Windows tìm DLL cạnh file .exe trước System32. ATD_THU_VC_HE_THONG: chỉ cho bài thử (giả System32 có bộ cũ). */
const heThongVC = () => process.env.ATD_THU_VC_HE_THONG || path.join(process.env.SystemRoot || process.env.windir || 'C:\\Windows', 'System32');
// bản (FileVersion) của 1 file .dll: đọc khối VS_FIXEDFILEINFO (dấu 0xFEEF04BD) → [14, 44, 35211, 0]; không đọc được → null
function banDll(f) {
  try {
    const b = fs.readFileSync(f), i = b.indexOf(Buffer.from([0xbd, 0x04, 0xef, 0xfe]));
    if (i < 0 || i + 16 > b.length) return null;
    const ms = b.readUInt32LE(i + 8), ls = b.readUInt32LE(i + 12);
    return [ms >>> 16, ms & 0xffff, ls >>> 16, ls & 0xffff];
  } catch { return null; }
}
const cuHon = (a, b) => { for (let i = 0; i < 4; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
/* Chép bộ Visual C++ của app vào cạnh exe khi System32 thiếu / cũ hơn (epBuoc: chép luôn, dùng sau khi llama-server văng lúc mở).
   Trả danh sách file vừa chép (rỗng = không cần / không chép được); không ném lỗi */
export function vcChoLlama(exe, epBuoc = false) {
  if (process.platform !== 'win32') return [];
  const nguon = path.join(APP, 'vc-runtime'), mang = banDll(path.join(nguon, 'msvcp140.dll'));
  if (!mang) return [];
  const may = banDll(path.join(heThongVC(), 'msvcp140.dll'));
  if (!epBuoc && may && !cuHon(may, mang)) return [];   // bộ của máy đủ mới: để Windows dùng bộ đó
  try { return damBaoVC({ epBuoc: true, thuMuc: [path.dirname(exe)], nguon, heThong: heThongVC() }); } catch { return []; }
}
// mã thoát Windows khi llama-server văng lúc mở: 0xC0000005 truy cập bộ nhớ sai (thư viện Visual C++ cũ…), 0xC0000135 thiếu DLL, 0xC0000139 DLL quá cũ
const MA_VANG = [0xC0000005, 0xC0000135, 0xC0000139];
// máy của khách, ghi vào câu lỗi để ATD hỗ trợ: "Intel(R) Core(TM) i5-3470 CPU @ 3.20GHz, 4 luồng, RAM 8.0 GB (trống 3.1 GB), Windows_NT 10.0.19045"
const taMay = () => { const c = os.cpus(); return `${String((c[0] || {}).model || 'CPU ?').trim()}, ${c.length} luồng, RAM ${(os.totalmem() / 1073741824).toFixed(1)} GB (trống ${(ramTrong() / 1073741824).toFixed(1)} GB), ${os.type()} ${os.release()}`; };

/* 🛡 Chốt chặn RAM (18/11/2026: máy dựng treo cứng phải bấm nút nguồn khi bộ AI đang xem hình lúc máy chỉ còn ~2 GB RAM trống).
   Máy khách nhiều khi chỉ 8 GB RAM: thà báo khách đóng bớt ứng dụng còn hơn làm treo máy.
   - Trước khi bật: chạy CPU cần ≥ 4 GB trống (bộ não ~2,4 GB + nhìn hình + bộ nhớ ngữ cảnh), chạy card đồ hoạ cần ≥ 2 GB trống.
   - Đang chạy: cứ 2 giây xem RAM trống; dưới 0,8 GB (hoặc dưới 4% tổng) thì tắt ngay bộ AI, lượt hỏi đang chờ báo lỗi 'het-ram'.
   - Bộ AI chạy ưu tiên thấp (below normal) và chừa 2 luồng CPU để máy vẫn bấm được trong lúc AI làm. */
const GB = 1073741824;
// Mac: GPU lấy bộ nhớ từ RAM nên chạy GPU cũng cần đủ RAM cho cả bộ não (~4 GB) như chạy CPU
const CAN_RAM = { cpu: 4 * GB, vulkan: 2 * GB, metal: 4 * GB, 'mac-cpu': 4 * GB };
// RAM dùng được. Mac: os.freemem() chỉ đếm trang "free" mà macOS luôn dồn RAM rảnh vào bộ đệm (máy 16 GB thường chỉ còn 1-2 GB "free"),
// chốt chặn sẽ báo thiếu RAM dù máy còn dư: cộng thêm trang speculative + inactive theo vm_stat (phần máy lấy lại được ngay, như psutil "available")
function ramMac() {
  try {
    const s = String(spawnSync('vm_stat', [], { encoding: 'utf8', timeout: 3000 }).stdout || ''), trang = +((s.match(/page size of (\d+) bytes/) || [])[1]) || 16384;
    const so = k => +((s.match(new RegExp(`Pages ${k}:\\s+(\\d+)`)) || [])[1]) || 0;
    return (so('free') + so('speculative') + so('inactive')) * trang;
  } catch { return 0; }
}
// ATD_THU_RAM_TRONG: chỉ để bài thử giả lập máy ít RAM
export const ramTrong = () => +process.env.ATD_THU_RAM_TRONG || (process.platform === 'darwin' && ramMac()) || os.freemem();
const ramDay = () => Math.max(0.8 * GB, 0.04 * os.totalmem());
const loiRam = (loai, can) => Object.assign(new Error(loai === 'thieu-ram'
  ? `Máy chỉ còn ${(ramTrong() / GB).toFixed(1)} GB RAM trống, Trợ Lý AI Edit cần ít nhất ${(can / GB).toFixed(0)} GB để chạy mà không làm treo máy. Đóng bớt Chrome / ứng dụng khác rồi bấm làm lại`
  : 'Máy sắp hết RAM nên Dinh Hung Luu đã dừng bộ AI để máy không bị treo. Đóng bớt Chrome / ứng dụng khác rồi bấm làm lại'), { loai });

/* Bật bộ AI: theo ⚙ Cài đặt (tự động = card đồ hoạ khi trống ≥ 3,5 GB, không thì CPU), chờ sẵn sàng. Trả {url, kieu, tat(), loi}.
   Gọi tat() khi xong (job thoát thì cũng tự tắt). Card lỗi / không bật được thì tự chuyển sang CPU. */
export async function bat({ say = () => {} } = {}) {
  const tt = trangThai();
  if (!tt.ho_tro) throw Object.assign(new Error(tt.ly_do), { loai: 'khong-ho-tro' });
  if (!tt.san_sang) throw Object.assign(new Error('Máy chưa có bộ AI của Trợ Lý AI Edit (' + tt.can_tai_mb + ' MB). Bấm "⬇ Tải bộ AI" trong bảng Trợ Lý AI Edit rồi làm lại'), { loai: 'chua-co-ai' });
  const nen = tt.nen, chon = thietBiChon(), vram = nen === 'win' && chon !== 'cpu' ? vramTrong() : 0;
  if (nen === 'win' && chon === 'gpu' && !vram) say('⚠ Cài đặt chọn chạy trên card đồ hoạ nhưng máy không có card dùng được, chuyển sang CPU');
  const thu = cacKieu(nen, chon, vram, fs.existsSync(exeCua('cpu')));
  // bỏ các cách chạy mà RAM trống không đủ; không còn cách nào thì báo khách, không chạy liều
  const duRam = thu.filter(k => ramTrong() >= CAN_RAM[k]);
  if (!duRam.length) throw loiRam('thieu-ram', CAN_RAM[thu[thu.length - 1]]);
  const luong = Math.max(2, os.cpus().length - 2);
  // Windows: bộ Visual C++ của máy cũ / thiếu thì chép bộ của app cạnh bộ chạy trước khi mở (tránh văng 0xC0000005 / 0xC0000135)
  if (nen === 'win') [...new Set(duRam.map(k => EXE_KIEU[k]))].forEach(k => { const ds = vcChoLlama(exeCua(k)); if (ds.length) say(`🧩 Thư viện Visual C++ của máy đã cũ: chép ${ds.length} file của ATD cạnh bộ chạy AI (${k})`); });
  const loiDs = [];
  // hang: các lượt mở sẽ thử (thêm lượt thử lại khi văng lúc mở). nhe = chạy nhẹ: không ánh xạ file bộ não (--no-mmap), 4 luồng, ngữ cảnh 4096;
  // vc = đã chép thư viện Visual C++ cho lượt này
  const hang = duRam.map(kieu => ({ kieu }));
  for (let i = 0; i < hang.length; i++) {
    const { kieu, nhe } = hang[i], lu = nhe ? Math.min(4, luong) : luong;
    const port = await cong(), url = `http://127.0.0.1:${port}`, t0 = Date.now();
    say(kieu === 'vulkan' ? `🧠 Nạp bộ não AI lên card đồ hoạ (trống ${(vram / 1024).toFixed(1)} GB)…` : kieu === 'metal' ? '🧠 Nạp bộ não AI lên GPU của Mac (Metal)…' : '🧠 Nạp bộ não AI (chạy bằng CPU)…');
    const p = spawn(exeCua(EXE_KIEU[kieu]), ['-m', path.join(AI_DIR, BO.model.ten), '--mmproj', path.join(AI_DIR, BO.mmproj.ten), '-ngl', GPU_KIEU.includes(kieu) ? '99' : '0',
      '-c', nhe ? '4096' : '6144', '-np', '1', '-t', String(lu), '-tb', String(lu), ...(nhe ? ['--no-mmap'] : []), '--host', '127.0.0.1', '--port', String(port), '--no-webui'], { windowsHide: true });
    try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
    let nk = '', dong = false; p.stderr.on('data', d => { nk = (nk + d).slice(-3000); }); p.stdout.on('data', () => {}); p.on('close', () => { dong = true; });
    const may = { url, kieu, loi: null };
    const canh = setInterval(() => { if (p.exitCode == null && ramTrong() < ramDay()) { may.loi = loiRam('het-ram'); may.tat(); } }, 2000);
    may.tat = () => {
      clearInterval(canh);
      if (p.exitCode != null) return;
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true });
      else try { p.kill('SIGKILL'); } catch {}
    };
    process.once('exit', may.tat);
    for (;;) {
      if (may.loi) throw may.loi;
      // Mac: văng vì tín hiệu (SIGSEGV, SIGILL…) thì không có mã thoát, chỉ có signalCode
      if (p.exitCode != null || p.signalCode != null) {
        clearInterval(canh);
        // văng ngay lúc mở thì mấy dòng log cuối hay tới sau mã thoát: chờ stderr đóng hẳn (tối đa 1 giây) rồi mới ghép lỗi
        for (let k = 0; k < 10 && !dong; k++) await new Promise(r => setTimeout(r, 100));
        const ma = (p.exitCode || 0) >>> 0, maHex = '0x' + ma.toString(16).toUpperCase(), cuoi = nk.split(/\r?\n/).filter(Boolean).slice(-2).join(' ');
        loiDs.push(`bộ chạy ${kieu}${nhe ? ' (chạy nhẹ)' : ''} dừng (${p.exitCode != null ? p.exitCode : p.signalCode}${ma >= 0xC0000000 ? ' = ' + maHex : ''})${cuoi ? ': ' + cuoi : ''}`);
        if (process.platform === 'win32' && MA_VANG.includes(ma)) {
          // văng lúc mở: chép bộ Visual C++ của app cạnh bộ chạy rồi mở lại 1 lần; CPU vẫn văng 0xC0000005 thì mở lại 1 lần bản chạy nhẹ
          const ds = hang[i].vc ? [] : vcChoLlama(exeCua(EXE_KIEU[kieu]), true);
          if (ds.length) { say(`🧩 Bộ chạy AI văng lúc mở (${maHex}): chép ${ds.length} file thư viện Visual C++ của ATD cạnh bộ chạy rồi thử lại`); hang.splice(i + 1, 0, { kieu, nhe, vc: true }); }
          else if (kieu === 'cpu' && !nhe && ma === 0xC0000005) { say('🧠 Bộ chạy CPU văng lúc mở, thử lại kiểu chạy nhẹ (không ánh xạ file, 4 luồng)'); hang.splice(i + 1, 0, { kieu, nhe: true, vc: true }); }
        }
        break;
      }
      try { if ((await fetch(url + '/health')).ok) { say(`🧠 Bộ não AI sẵn sàng sau ${Math.round((Date.now() - t0) / 1000)} giây`); return may; } } catch {}
      if (Date.now() - t0 > 300000) { loiDs.push(`bộ chạy ${kieu} không lên sau 5 phút`); may.tat(); break; }
      await new Promise(r => setTimeout(r, 500));
    }
  }
  // ghi đủ các lượt đã thử + máy của khách để ATD hỗ trợ; văng kiểu thư viện thì chỉ thêm cách tự sửa
  const vang = loiDs.some(s => /= 0xC0000(005|135|139)\)/.test(s));
  throw new Error('Không bật được bộ AI trên máy: ' + loiDs.join(' · ') + ` · máy: ${taMay()}` +
    (vang ? '. Cài bộ Visual C++ mới nhất của Microsoft (miễn phí: https://aka.ms/vs/17/release/vc_redist.x64.exe) rồi mở lại Dinh Hung Luu; vẫn lỗi thì gửi ảnh này cho ATD' : ''));
}

/* Hỏi bộ AI: he = lời dặn, nguoi = câu hỏi, anh = [đường dẫn ảnh jpg], schema = mẫu JSON bắt buộc (máy ép đúng mẫu). Trả {o, giay, vao, ra, lan}.
   Câu trả lời bị cắt vì chạm trần toiDa (đo 18/11: AI nhỏ đôi khi viết 1 ô lan man tới hết trần) thì tự hỏi lại 1 lần, trần cao hơn và nhiệt thấp hơn. */
export async function hoi(may, { he, nguoi, anh = [], schema, nhiet = 0.4, toiDa = 1200, giayToiDa = 900 }) {
  const t0 = Date.now();
  const content = anh.length ? [{ type: 'text', text: nguoi }, ...anh.map(f => ({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64') } }))] : nguoi;
  for (let lan = 1; ; lan++) {
    if (may.loi) throw may.loi;   // chốt chặn RAM đã tắt bộ AI
    if (ramTrong() < ramDay()) { may.loi = loiRam('het-ram'); may.tat(); throw may.loi; }
    let r, j;
    try {
      r = await fetch(may.url + '/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(giayToiDa * 1000),
        body: JSON.stringify({ messages: [{ role: 'system', content: he }, { role: 'user', content }], temperature: lan === 1 ? nhiet : Math.max(0.1, nhiet - 0.2),
          max_tokens: lan === 1 ? toiDa : Math.round(toiDa * 1.6), repeat_penalty: 1.1, response_format: { type: 'json_schema', json_schema: { name: 'ket_qua', schema } } }) });
      j = await r.json();
    } catch (e) { if (may.loi) throw may.loi; throw new Error('Bộ AI trên máy không trả lời (' + (e.name === 'TimeoutError' ? 'quá ' + Math.round(giayToiDa / 60) + ' phút' : e.message) + ')'); }
    if (!r.ok) throw new Error('Bộ AI trên máy lỗi: ' + String((j.error && j.error.message) || r.status).slice(0, 200));
    const t = j.timings || {}, ch = (j.choices || [])[0] || {}, tho = String((ch.message || {}).content || '');
    try { return { o: JSON.parse(tho), giay: (Date.now() - t0) / 1000, vao: t.prompt_n || 0, ra: t.predicted_n || 0, lan }; }
    catch { if (lan >= 2) throw Object.assign(new Error('Bộ AI trên máy trả về sai mẫu, thử lại'), { cat: ch.finish_reason === 'length', tho: tho.slice(-300) }); }
  }
}
