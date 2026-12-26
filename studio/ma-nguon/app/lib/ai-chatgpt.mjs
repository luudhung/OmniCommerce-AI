/* ✦ AI ChatGPT edit (chủ shop 18/11: "nhân bản thằng claude này ra cho họ kết nối với chatgpt"; chốt "Làm vậy đi": chạy bằng API key OpenAI của khách).
   Cùng bộ não với 🔥 AI Claude edit (ai-edit.mjs: chay, suaTheoYeuCau, che), chỉ thay hàm hỏi: hoiChatGPT gửi lời nhắc + khung hình sang OpenAI
   (Responses API, POST /v1/responses) và nhận kết quả đúng mẫu JSON (Structured Outputs, strict).
   - Key + mô hình lưu trong app/cai-dat.json: openai_key, openai_model (trống = MAC_DINH). Key chỉ gửi tới OpenAI, không ghi vào câu lỗi / nhật ký.
   - Tìm trên mạng: 1 lượt riêng có công cụ web_search, trả chữ ngắn rồi ghép vào lời nhắc (tài liệu OpenAI chưa nói web_search dùng chung được
     với json_schema trong 1 lượt). Lượt tìm hỏng vì mạng / quá tải thì bỏ qua, vẫn lên kế hoạch.
   - Mẫu JSON đổi sang dạng strict của OpenAI (mauStrict): khoá không bắt buộc thêm null rồi bỏ lại sau khi nhận, oneOf → anyOf, bỏ từ khoá OpenAI
     không nhận (minLength / maxLength…: độ dài ghi vào mô tả, nhận về thì cắt bằng mã). OpenAI vẫn chê mẫu thì gửi lại với strict: false.
   - Gọi bằng http/https của Node (không dùng fetch: fetch tự ngắt khi máy chủ chưa trả lời sau 5 phút, ChatGPT nghĩ lâu có thể quá mức đó).
   - Gói ChatGPT Plus / Go / Free KHÔNG kèm tiền API: khách nạp credit ở platform.openai.com; ChatGPT Pro / Business được OpenAI tặng credit API hằng tháng.
   Tài liệu đọc 18/11/2026: developers.openai.com/api/docs/guides/structured-outputs, …/guides/tools-web-search, …/guides/images-vision,
   …/guides/error-codes, …/models, …/pricing, …/guides/chatgpt-api-credits
   Chỉ cho bài thử: ATD_OPENAI_URL (máy chủ OpenAI giả trên máy), ATD_THU_OPENAI_KEY / ATD_THU_OPENAI_MODEL / ATD_THU_OPENAI_CHE_DO (không đọc cai-dat.json thật),
   ATD_THU_CODEX (Codex giả: JSON ["node.exe", "codex-gia.mjs"])

   2 cách nối (cai-dat.json openai_che_do; trống = 'api' nếu đã có key, không thì 'goi'):
   - 'goi' (chủ shop 18/11: "chatgpt cứ kết nối theo gói truyền thống đi, cứ như là mình giao lệnh cho nó qua thôi"): dùng gói ChatGPT khách mua
     theo tháng qua Codex CLI chính hãng của OpenAI. Khách tự cài Codex (trình cài của OpenAI) và tự đăng nhập tài khoản ChatGPT trên trang của
     OpenAI (`codex login`); app chỉ chạy `codex exec` ngay trên máy khách như cách AI Claude edit chạy `claude -p`. App không đọc, không giữ mã
     đăng nhập. Lượt dùng tính vào gói của khách (giới hạn theo 5 giờ / tuần của OpenAI). Tài liệu OpenAI (learn.chatgpt.com/docs/auth, 18/11/2026)
     khuyên dùng API key cho việc tự động, và mời app trả phí muốn dùng gói ChatGPT của khách điền form đăng ký: chủ shop biết và vẫn chọn cách này.
   - 'api': API key OpenAI của khách (Responses API), như trên. */
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import https from 'https';
import { spawnSync } from 'child_process';
import { loadSettings } from './ket-noi.mjs';

const API = () => String(process.env.ATD_OPENAI_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
// giá USD / 1 triệu token (vào, ra) theo bảng giá OpenAI ngày 18/11/2026: chỉ để ước tiền cho khách xem, OpenAI tính tiền thật
export const MO_HINH = [
  { id: 'gpt-6.2-sol', ten: 'Cân bằng', mo_ta: 'GPT-6.2 Sol: viết hay, giá vừa', vao: 2, ra: 10 },
  { id: 'gpt-6.2-astra', ten: 'Mạnh nhất', mo_ta: 'GPT-6.2 Astra: thông minh nhất, đắt nhất', vao: 8, ra: 40 },
  { id: 'gpt-6-luna', ten: 'Tiết kiệm', mo_ta: 'GPT-6 Luna: rẻ nhất, viết đơn giản hơn', vao: 0.1, ra: 0.5 }
];
export const MAC_DINH = 'gpt-6.2-sol';
const GIA_TIM = 0.01;   // công cụ web search: 10 USD / 1.000 lượt tìm (nội dung tìm được tính thêm theo giá token của mô hình)

function caiDat() {
  // bài thử đặt ATD_THU_OPENAI_KEY (kể cả rỗng) thì không đọc cai-dat.json thật của máy
  const thu = 'ATD_THU_OPENAI_KEY' in process.env, s = thu ? {} : loadSettings();
  const key = String((thu ? process.env.ATD_THU_OPENAI_KEY : s.openai_key) || '').trim();
  const model = String((thu ? process.env.ATD_THU_OPENAI_MODEL : s.openai_model) || '').trim() || MAC_DINH;
  const chon = String((thu ? process.env.ATD_THU_OPENAI_CHE_DO : s.openai_che_do) || '');
  const cheDo = ['goi', 'api'].includes(chon) ? chon : (key || thu ? 'api' : 'goi');
  return { key, model, cheDo, codexModel: thu ? '' : String(s.codex_model || '').trim() };
}
/* ⚙ Cài đặt › ChatGPT: cách nối đang chọn, đã có key chưa, mô hình (API key), các mô hình cho khách chọn, Codex đã cài / đã đăng nhập chưa
   (codex login status chạy trên máy, không gọi mô hình) */
export function trangThai() {
  const { key, model, cheDo } = caiDat();
  return { ok: true, che_do: cheDo, co_key: !!key, mo_hinh: model, mac_dinh: MAC_DINH, ds: MO_HINH, codex: codexTrangThai() };
}

// ---- lỗi OpenAI → câu tiếng Việt khách làm theo được. e.loai: key | het-tien | han-muc | qua-tai | khu-vuc | mo-hinh | mau | tham-so | may-chu | mang | lau | khac ----
const anKey = s => String(s || '').replace(/sk-[\w*.\-]{3,}/g, 'sk-…');
const loi = (cau, loai, them = {}) => Object.assign(new Error(cau), { loai }, them);
function loiOpenAI(status, j, model) {
  const e = (j && j.error) || {}, code = String(e.code || ''), type = String(e.type || ''), msg = anKey(e.message || ''), param = String(e.param || '');
  let loai = 'khac', cau = 'OpenAI báo lỗi.';
  if (status === 401) { loai = 'key'; cau = 'API key OpenAI không đúng hoặc đã bị xoá. Vào ⚙ Cài đặt › ChatGPT dán lại key (tạo ở platform.openai.com/api-keys).'; }
  else if (status === 429 && /credit_balance_exhausted|insufficient_quota/.test(code + ' ' + type)) {
    loai = 'het-tien'; cau = 'Tài khoản OpenAI đã hết tiền (credit API). Nạp thêm ở platform.openai.com › Billing rồi bấm làm lại. Gói ChatGPT Plus không kèm tiền API.';
  } else if (status === 429 && /spend_limit|usage_limit/.test(code)) { loai = 'han-muc'; cau = 'Tài khoản OpenAI đã chạm hạn mức chi tiêu đã đặt. Nâng hạn mức ở platform.openai.com › Limits rồi bấm làm lại.'; }
  else if (status === 429) { loai = 'qua-tai'; cau = 'OpenAI đang giới hạn tốc độ của tài khoản này. Đợi 1-2 phút rồi bấm làm lại.'; }
  else if (status === 403 && /country|region|territory/i.test(msg)) { loai = 'khu-vuc'; cau = 'OpenAI chưa phục vụ khu vực mạng đang dùng.'; }
  else if (code === 'model_not_found' || /model\b[^.]*\b(does not exist|not found)|(do|does) not have access to (the )?model/i.test(msg)) {
    loai = 'mo-hinh'; cau = `Tài khoản OpenAI này chưa dùng được mô hình ${model || ''}. Vào ⚙ Cài đặt › ChatGPT chọn mô hình khác.`;
  } else if (status === 400 && /schema/i.test(code + ' ' + param + ' ' + msg)) { loai = 'mau'; cau = 'OpenAI không nhận mẫu kết quả.'; }
  else if (status === 400 && /unsupported_(parameter|value)|unknown_parameter/.test(code)) { loai = 'tham-so'; cau = 'OpenAI không nhận 1 tham số của lượt gọi.'; }
  else if (status >= 500) { loai = 'may-chu'; cau = 'Máy chủ OpenAI đang lỗi. Đợi ít phút rồi bấm làm lại.'; }
  return loi(cau + (loai === 'key' || !msg ? '' : ` (OpenAI: ${msg.slice(0, 200)})`), loai, { status, code, param });
}

function guiHttp(url, method, headers, body, giay) {
  return new Promise((ok, no) => {
    const u = new URL(url), mod = u.protocol === 'http:' ? http : https;
    const req = mod.request(u, { method, headers, agent: false }, res => {
      const a = []; res.on('data', c => a.push(c)); res.on('error', no);
      res.on('end', () => ok({ status: res.statusCode, headers: res.headers, text: Buffer.concat(a).toString('utf8') }));
    });
    // chờ ChatGPT nghĩ vài phút không có byte nào: bật TCP keepalive để modem / mạng không cắt kết nối im lặng
    req.on('socket', s => { try { s.setKeepAlive(true, 30000); } catch {} });
    const t = setTimeout(() => req.destroy(Object.assign(new Error('het gio'), { code: 'HET_GIO' })), giay * 1000);
    req.on('error', e => { clearTimeout(t); no(e); });
    req.on('close', () => clearTimeout(t));
    if (body) req.write(body);
    req.end();
  });
}

// gọi 1 đường của API OpenAI (body null = GET). Quá tải / máy chủ lỗi thì đợi rồi thử lại tối đa 2 lần (theo Retry-After nếu có)
async function goi(duong, body, key, { giay = 600 } = {}) {
  const chu = body ? JSON.stringify(body) : null;
  const headers = Object.assign({ Authorization: 'Bearer ' + key, Accept: 'application/json' }, chu ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(chu) } : {});
  for (let lan = 0; ; lan++) {
    let r;
    try { r = await guiHttp(API() + duong, chu ? 'POST' : 'GET', headers, chu, giay); }
    catch (e) {
      if (e.code === 'HET_GIO') throw loi(`OpenAI chưa trả lời sau ${Math.round(giay / 60)} phút. Bấm làm lại, hoặc chọn mô hình nhanh hơn ở ⚙ Cài đặt › ChatGPT.`, 'lau');
      throw loi('Không kết nối được OpenAI: kiểm tra mạng rồi bấm làm lại.', 'mang', { code: e.code });
    }
    let j = null; try { j = JSON.parse(r.text); } catch {}
    if (r.status >= 200 && r.status < 300) { if (j) return j; throw loi('OpenAI trả về dữ liệu lạ, bấm làm lại.', 'khac'); }
    const e = loiOpenAI(r.status, j, body && body.model);
    if ((e.loai === 'qua-tai' || e.loai === 'may-chu') && lan < 2) {
      const cho = Math.min(30, Math.max(2, +r.headers['retry-after'] || (lan + 1) * 5));
      await new Promise(ok => setTimeout(ok, cho * 1000));
      continue;
    }
    throw e;
  }
}

// chữ ChatGPT viết trong 1 kết quả Responses (output[] → message → output_text / refusal)
function chuRa(j) {
  let chu = '', tuChoi = '';
  for (const it of Array.isArray(j && j.output) ? j.output : []) if (it && it.type === 'message')
    for (const c of Array.isArray(it.content) ? it.content : []) {
      if (c && c.type === 'output_text') chu += c.text || '';
      else if (c && c.type === 'refusal') tuChoi += c.refusal || '';
    }
  if (!chu && j && typeof j.output_text === 'string') chu = j.output_text;
  return { chu, tuChoi };
}

const MIME = { '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
function phanAnh(imgs) {
  const ds = [];
  for (const x of imgs || []) {
    let b; try { b = fs.readFileSync(x.file); } catch { continue; }
    if (x.label) ds.push({ type: 'input_text', text: String(x.label) });
    ds.push({ type: 'input_image', image_url: `data:${MIME[path.extname(x.file).toLowerCase()] || 'image/jpeg'};base64,${b.toString('base64')}`, detail: 'auto' });
  }
  return ds;
}

// ---- mẫu JSON dạng strict của OpenAI: mọi object additionalProperties false + required đủ mọi khoá; khoá không bắt buộc → kiểu thêm null ----
const GIU = new Set(['type', 'description', 'const', 'pattern', 'format', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minItems', 'maxItems']);
function coNull(s) {
  if (!s || typeof s !== 'object') return s;
  if (s.anyOf) return Object.assign({}, s, { anyOf: [...s.anyOf, { type: 'null' }] });
  if (s.$ref || !s.type) return { anyOf: [s, { type: 'null' }] };
  const o = Object.assign({}, s, { type: [...new Set([...(Array.isArray(s.type) ? s.type : [s.type]), 'null'])] });
  if (Array.isArray(o.enum) && !o.enum.includes(null)) o.enum = [...o.enum, null];
  return o;
}
export function mauStrict(n) {
  if (Array.isArray(n)) return n.map(mauStrict);
  if (!n || typeof n !== 'object') return n;
  const o = {}, map = v => Object.fromEntries(Object.entries(v || {}).map(([a, b]) => [a, mauStrict(b)]));
  for (const [k, v] of Object.entries(n)) {
    if (k === 'properties') o.properties = map(v);
    else if (k === 'items') o.items = mauStrict(Array.isArray(v) ? v[0] : v);
    else if (k === 'anyOf' || k === 'oneOf') o.anyOf = (Array.isArray(v) ? v : []).map(mauStrict);
    else if (k === '$defs' || k === 'definitions') o.$defs = map(v);
    else if (k === '$ref') o.$ref = String(v).replace('#/definitions/', '#/$defs/');
    else if (k === 'enum') { const e = [...new Set(Array.isArray(v) ? v : [])]; if (e.length) o.enum = e; }
    else if (GIU.has(k)) o[k] = v;
  }
  const dai = [n.minLength ? `ít nhất ${n.minLength}` : '', n.maxLength ? `tối đa ${n.maxLength}` : ''].filter(Boolean).join(', ');
  if (dai) o.description = `${o.description ? o.description + ' ' : ''}(${dai} ký tự)`;
  const t = Array.isArray(o.type) ? o.type : [o.type];
  if (o.properties || t.includes('object')) {
    const p = o.properties || {}, can = new Set(Array.isArray(n.required) ? n.required : []);
    for (const k of Object.keys(p)) if (!can.has(k)) p[k] = coNull(p[k]);
    Object.assign(o, { type: o.type || 'object', properties: p, required: Object.keys(p), additionalProperties: false });
  }
  return o;
}
// kết quả nhận về → đúng như mẫu gốc: bỏ null ở khoá không bắt buộc, cắt chữ dài quá maxLength
function donDep(v, n) {
  if (!n || typeof n !== 'object' || v == null) return v;
  if (Array.isArray(v)) { const it = Array.isArray(n.items) ? n.items[0] : n.items; return v.map(x => donDep(x, it)); }
  if (typeof v === 'string') return n.maxLength && v.length > n.maxLength ? v.slice(0, n.maxLength) : v;
  if (typeof v === 'object' && n.properties) {
    const can = new Set(Array.isArray(n.required) ? n.required : []);
    for (const k of Object.keys(v)) {
      if (v[k] === null && !can.has(k)) delete v[k];
      else if (n.properties[k]) v[k] = donDep(v[k], n.properties[k]);
    }
  }
  return v;
}
/* mục ChatGPT bỏ sót ở gốc kết quả (chỉ xảy ra khi phải gửi lại với strict: false) = KHÁCH / AI KHÔNG RA LỆNH gì cho mục đó (29/11/2026): không bịa giá trị làm đổi video.
   Trước đây sót "lenh" thì thành {zoom: false, chu: false, nhac: false…} = bỏ hết zoom, chữ, nhạc; sót am_luong_nhac thì thành 0 = tắt nhạc.
   Giờ: object → {} (lõi tự lấy mặc định), mảng → [], chữ → '' / enum, đúng-sai và số → để trống (undefined) */
function macDinhThieu(n) {
  const t = n && (Array.isArray(n.type) ? n.type[0] : n.type);
  if (n && Array.isArray(n.enum)) return n.enum.includes('') ? '' : n.enum[0];
  if (t === 'array') return [];
  if (t === 'object' || (n && n.properties)) return {};
  if (t === 'string') return '';
  return undefined;
}
const dienThieu = (kq, sch, thieu) => { for (const k of thieu) { const v = macDinhThieu((sch.properties || {})[k]); if (v !== undefined) kq[k] = v; } };

// 🔎 lượt tìm trên mạng (thay cho web search của Claude): lấy dòng "Hãy tìm trên mạng…" của lời nhắc, ChatGPT tìm rồi tóm tắt ngắn
const DONG_TIM = /^Hãy tìm trên mạng[^\n]*$/m;
async function timTrenMang(nhac, key, model) {
  const m = String(nhac).match(DONG_TIM);
  if (!m) return { chu: '', lan: 0, dung: null };
  const j = await goi('/responses', {
    model, store: false, max_output_tokens: 8000, reasoning: { effort: 'low' }, tools: [{ type: 'web_search' }],
    instructions: 'Bạn là trợ lý tìm xu hướng video ngắn bán hàng (TikTok, Reels, Shorts) ở Việt Nam. Tìm trên mạng tối đa 3 lần rồi tóm tắt bằng tiếng Việt, ' +
      'gạch đầu dòng, tối đa 12 ý ngắn: kiểu hook, nhịp cắt, kiểu chữ / font, màu, nhạc, hiệu ứng, chuyển cảnh đang hiệu quả. Chỉ ghi điều tìm thấy, không bịa số liệu, không chép nguyên văn nội dung người khác.',
    input: m[0]
  }, key, { giay: 240 });
  return { chu: chuRa(j).chu.trim().slice(0, 3000), lan: (j.output || []).filter(x => x && x.type === 'web_search_call').length, dung: j.usage || null };
}

// ======================= ✦ Gói ChatGPT qua Codex CLI (openai_che_do 'goi') =======================
// Codex trên máy khách: cai-dat.json codex_path > chỗ trình cài chính hãng đặt (Windows %LOCALAPPDATA%\Programs\OpenAI\Codex\bin) > bản npm Studio tự cài
// vào Node đi kèm (tools\node\codex.cmd, từ 24/11/2026 thay trình cài PowerShell) > PATH > bản npm của khách
export function timCodex() {
  if (process.env.ATD_THU_CODEX) return process.env.ATD_THU_CODEX;
  const s = loadSettings(), home = os.homedir(), win = process.platform === 'win32', ds = [];
  if (s.codex_path) ds.push(String(s.codex_path));
  if (win) ds.push(path.join(process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe'),
    path.join(path.dirname(process.execPath), 'codex.cmd'));
  // Mac: app mở từ Finder có PATH rất ngắn nên dò thêm các chỗ hay cài
  else ds.push(path.join(home, '.local', 'bin', 'codex'), path.join(home, '.codex', 'bin', 'codex'), '/opt/homebrew/bin/codex', '/usr/local/bin/codex');
  for (const d of (process.env.PATH || '').split(path.delimiter)) if (d) ds.push(...(win ? [path.join(d, 'codex.exe'), path.join(d, 'codex.cmd')] : [path.join(d, 'codex')]));
  if (win) ds.push(path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'npm', 'codex.cmd'));
  return ds.find(p => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}
// chạy codex: bản npm là codex.cmd (Windows chỉ chạy .cmd qua cmd.exe, tham số có dấu cách phải bọc nháy); bài thử truyền ["node", "codex-gia.mjs"]
function chayCodex(cli, args, { input = '', timeout = 30000, cwd } = {}) {
  let exe = cli, dau = [], vo = false;
  if (cli.startsWith('[')) { const a = JSON.parse(cli); exe = a[0]; dau = a.slice(1); }
  else if (/\.(cmd|bat)$/i.test(cli)) vo = true;
  const boc = a => /[\s&()^|<>]/.test(a) ? `"${a}"` : a;
  const r = spawnSync(vo ? boc(exe) : exe, vo ? [...dau, ...args].map(boc) : [...dau, ...args],
    { input, encoding: 'utf8', timeout, cwd, windowsHide: true, shell: vo, maxBuffer: 64 * 1024 * 1024, env: Object.assign({}, process.env, { NO_COLOR: '1' }) });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '', loi: r.error || null };
}
// đã cài chưa, đã đăng nhập chưa, đăng nhập bằng gì (ChatGPT / API key). `codex login status` thoát 0 khi đã đăng nhập (learn.chatgpt.com/docs/developer-commands)
export function codexTrangThai() {
  const cli = timCodex();
  if (!cli) return { co: false, dang_nhap: false, cach: '' };
  const r = chayCodex(cli, ['login', 'status'], { timeout: 20000 });
  const chu = anKey(`${r.out}\n${r.err}`).trim();
  if (r.loi) return { co: false, dang_nhap: false, cach: '', loi: String(r.loi.code || r.loi.message || r.loi) };
  return { co: true, cli, dang_nhap: r.code === 0 && !/not (logged|signed) in/i.test(chu), cach: /api key/i.test(chu) ? 'API key' : /chatgpt/i.test(chu) ? 'ChatGPT' : '',
    chu: chu.split(/\r?\n/).filter(Boolean)[0] || '' };
}
// lỗi Codex → câu tiếng Việt (giao diện nhận ra theo cụm chữ đầu câu, đừng đổi: "Máy chưa cài ChatGPT", "ChatGPT chưa đăng nhập", "Gói ChatGPT của bạn đã hết lượt")
function loiCodex(chu, r) {
  const t = anKey(chu || '');
  if (r && r.loi && /ENOENT/.test(String(r.loi.code || r.loi.message))) return loi('Máy chưa cài ChatGPT (Codex): vào ⚙ Cài đặt › ChatGPT bấm "Cài ChatGPT" rồi đăng nhập tài khoản ChatGPT.', 'chua-cai');
  if (r && r.loi && /ETIMEDOUT/.test(String(r.loi.code || r.loi.message))) return loi('ChatGPT trả lời quá lâu, bấm làm lại.', 'lau');
  if (/usage limit|limit (reached|exceeded)|hit your (usage )?limit|rate.?limit|too many requests|\b429\b|quota|try again (in|at|later)/i.test(t))
    return loi('Gói ChatGPT của bạn đã hết lượt dùng trong lúc này (OpenAI giới hạn theo 5 giờ / tuần). Đợi tới giờ mở lại rồi bấm làm lại, hoặc chuyển sang dùng API key ở ⚙ Cài đặt › ChatGPT.', 'het-luot');
  if (/not (logged|signed) in|please (log|sign) ?in|codex login|unauthori[sz]ed|\b401\b|token (expired|revoked|invalid)|re-?authenticate/i.test(t))
    return loi('ChatGPT chưa đăng nhập hoặc đã hết hạn đăng nhập: vào ⚙ Cài đặt › ChatGPT bấm "Đăng nhập ChatGPT".', 'dang-nhap');
  if (/model[^\n]*(not (supported|available|found)|does not exist|unavailable)/i.test(t))
    return loi('Gói ChatGPT này chưa dùng được mô hình đang chọn cho Codex. Gói Free / Go có thể không dùng được Codex trên máy tính.', 'mo-hinh');
  if (/ENOTFOUND|ECONN|EAI_AGAIN|network|fetch failed|stream disconnected|timed? ?out|connection/i.test(t)) return loi('Không kết nối được ChatGPT: kiểm tra mạng rồi bấm làm lại.', 'mang');
  return loi('ChatGPT (Codex) báo lỗi: ' + (t.split(/\r?\n/).filter(Boolean).slice(-2).join(' · ').slice(0, 240) || 'không rõ'), 'khac');
}
// các sự kiện JSONL của `codex exec --json` (thread.started, turn.completed, turn.failed, item.completed, error…)
const docSuKien = out => String(out || '').split(/\r?\n/).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const chuSuKien = ev => [ev.message, ev.error && (ev.error.message || ev.error), ev.item && ev.item.type === 'error' && ev.item.message].filter(x => typeof x === 'string').join(' ');

/* Cùng cách gọi với hoiClaude, chạy bằng gói ChatGPT của khách: `codex exec` ngay trên máy (thư mục việc chỉ đọc, không cần git), lời nhắc
   (hướng dẫn + yêu cầu) đưa qua stdin vì dài, ảnh đính kèm bằng -i theo đúng thứ tự, mẫu kết quả bằng --output-schema, câu trả lời cuối ghi ra -o.
   Tìm trên mạng: Codex tự dùng công cụ tìm của nó (mặc định của Codex). Kết quả có _ai {nha, goi: true, token_vao, token_ra} (không tính tiền thêm) */
async function hoiCodex({ sys, user, userApi, sch, dir, imgs = [], timeout = 420000 }) {
  const cli = timCodex();
  if (!cli) throw loi('Máy chưa cài ChatGPT (Codex): vào ⚙ Cài đặt › ChatGPT bấm "Cài ChatGPT" rồi đăng nhập tài khoản ChatGPT.', 'chua-cai');
  const thuMuc = dir && fs.existsSync(dir) ? dir : fs.mkdtempSync(path.join(os.tmpdir(), 'atd-codex-')), dau = `${process.pid}-${Date.now()}`;
  const tepMau = path.join(thuMuc, `mau-${dau}.json`), tepRa = path.join(thuMuc, `ket-qua-${dau}.json`);
  fs.writeFileSync(tepMau, JSON.stringify(mauStrict(sch)));
  const anh = (imgs || []).filter(x => x && x.file && fs.existsSync(x.file));
  const args = ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'read-only', '--ephemeral', '--output-schema', tepMau, '-o', tepRa, '-C', thuMuc];
  anh.forEach(x => args.push('-i', x.file));
  const { codexModel } = caiDat(); if (codexModel) args.push('-m', codexModel);
  args.push('-');   // lời nhắc đọc từ stdin: hướng dẫn có cả sổ tay (tới ~28.000 ký tự), nhét vào dòng lệnh là vượt giới hạn 32.767 ký tự của Windows
  const nhac = ['Đây là việc của phần mềm dựng video Dinh Hung Luu, KHÔNG phải việc lập trình: không sửa file, không chạy lệnh; đọc hướng dẫn, yêu cầu và ảnh đính kèm rồi trả lời đúng mẫu JSON.',
    '=== HƯỚNG DẪN ===', String(sys || ''),
    anh.length ? '=== ẢNH ĐÍNH KÈM (đúng thứ tự) ===\n' + anh.map((x, i) => `Ảnh ${i + 1}: ${x.label || path.basename(x.file)}`).join('\n') : '',
    '=== YÊU CẦU ===', String(userApi || user || '')].filter(Boolean).join('\n\n');
  try {
    const r = chayCodex(cli, args, { input: nhac, timeout: Math.max(300000, +timeout || 420000), cwd: thuMuc });
    const ev = docSuKien(r.out), loiEv = ev.filter(e => e.type === 'error' || e.type === 'turn.failed').map(chuSuKien).join(' ');
    let chu = ''; try { chu = fs.readFileSync(tepRa, 'utf8'); } catch {}
    if (!chu) { const m = ev.filter(e => e.type === 'item.completed' && e.item && e.item.type === 'agent_message').pop(); chu = m ? String(m.item.text || '') : ''; }
    if (r.loi || r.code !== 0 || !chu.trim()) throw loiCodex(`${loiEv}\n${r.err}\n${r.out.slice(-2000)}`, r);
    let kq = null; try { kq = JSON.parse(chu.trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch {}
    if (!kq || typeof kq !== 'object' || Array.isArray(kq)) throw loi('ChatGPT không trả về kết quả đúng mẫu, bấm làm lại.', 'mau');
    donDep(kq, sch);
    const can = Array.isArray(sch && sch.required) ? sch.required : [], thieu = can.filter(k => !(k in kq));
    if (thieu.length > Math.max(2, can.length / 3)) throw loi(`ChatGPT trả kết quả thiếu ${thieu.length} mục, bấm làm lại.`, 'mau');
    dienThieu(kq, sch, thieu);
    const u = (ev.filter(e => e.type === 'turn.completed' && e.usage).pop() || {}).usage || {};
    kq._ai = { nha: 'ChatGPT (gói)', goi: true, mo_hinh: codexModel || '', token_vao: +u.input_tokens || 0, token_ra: +u.output_tokens || 0, lan_tim: 0, usd: null };
    return kq;
  } finally { for (const f of [tepMau, tepRa]) try { fs.unlinkSync(f); } catch {} }
}

/* Cùng cách gọi với hoiClaude của ai-edit.mjs ({sys, user, userApi, sch, imgs:[{label, file}], web, effort, timeout}) → kết quả đúng mẫu sch.
   Kết quả có thêm _ai {nha, mo_hinh, token_vao, token_ra, lan_tim, usd} để giao diện báo khách lượt này tốn bao nhiêu (ước theo bảng giá MO_HINH) */
export async function hoiChatGPT(o) {
  return caiDat().cheDo === 'goi' ? hoiCodex(o) : hoiApi(o);
}
async function hoiApi({ sys, user, userApi, sch, imgs = [], web = false, effort = 'medium', timeout = 420000 }) {
  const { key, model } = caiDat();
  if (!key) throw loi('Chưa có API key OpenAI: vào ⚙ Cài đặt › ChatGPT dán key (tạo ở platform.openai.com/api-keys).', 'key');
  let nhac = String(userApi || user || ''), tim = { chu: '', lan: 0, dung: null };
  if (web && DONG_TIM.test(nhac)) {
    try { tim = await timTrenMang(nhac, key, model); }
    catch (e) { if (['key', 'het-tien', 'han-muc', 'mo-hinh', 'khu-vuc'].includes(e.loai)) throw e; }   // lỗi tài khoản: báo ngay; lỗi tạm thời: bỏ qua bước tìm
    nhac = nhac.replace(DONG_TIM, tim.chu ? `Kết quả tìm trên mạng về video cùng ngành đang hiệu quả (đã tìm sẵn, dùng để chọn phong cách và viết xu_huong):\n${tim.chu}`
      : 'Lượt này chưa tìm được trên mạng: chọn phong cách theo kinh nghiệm và sổ tay, xu_huong ghi theo hiểu biết chung về video cùng ngành.');
  }
  const noiDung = [...phanAnh(imgs), { type: 'input_text', text: nhac }];
  const mau = mauStrict(sch), giay = Math.max(300, Math.round((+timeout || 420000) / 1000));
  let strict = true, suyNghi = true, j;
  for (let lan = 0; ; lan++) {
    const than = { model, store: false, instructions: String(sys || ''), input: [{ role: 'user', content: noiDung }], max_output_tokens: 32000,
      text: { format: { type: 'json_schema', name: 'ket_qua', schema: mau, strict } } };
    if (suyNghi) than.reasoning = { effort: ['low', 'medium', 'high'].includes(effort) ? effort : 'medium' };
    try { j = await goi('/responses', than, key, { giay }); break; }
    catch (e) {
      if (lan < 3 && e.loai === 'mau' && strict) { strict = false; continue; }   // OpenAI chê mẫu strict: gửi lại không strict, kiểm lại bằng mã bên dưới
      if (lan < 3 && suyNghi && (e.loai === 'tham-so' || e.loai === 'khac') && /reasoning/.test(String(e.param) + ' ' + e.message)) { suyNghi = false; continue; }   // mô hình không có chế độ suy nghĩ
      throw e;
    }
  }
  if (j.status === 'incomplete') {
    const ly = String((j.incomplete_details || {}).reason || '');
    throw loi(ly === 'max_output_tokens' ? 'ChatGPT viết quá dài nên bị cắt ngang, bấm làm lại.'
      : ly === 'content_filter' ? 'OpenAI chặn lượt này vì bộ lọc an toàn. Đổi clip hoặc ghi chú rồi làm lại.' : 'ChatGPT trả lời chưa xong, bấm làm lại.', 'cat');
  }
  if (j.status === 'failed') throw loiOpenAI(500, { error: j.error || {} }, model);
  const { chu, tuChoi } = chuRa(j);
  if (!chu && tuChoi) throw loi('ChatGPT từ chối làm lượt này: ' + tuChoi.slice(0, 200), 'tu-choi');
  let kq = null; try { kq = JSON.parse(chu); } catch {}
  if (!kq || typeof kq !== 'object' || Array.isArray(kq)) throw loi('ChatGPT không trả về kết quả đúng mẫu, bấm làm lại.', 'mau');
  donDep(kq, sch);
  const can = Array.isArray(sch && sch.required) ? sch.required : [], thieu = can.filter(k => !(k in kq));
  if (thieu.length > Math.max(2, can.length / 3)) throw loi(`ChatGPT trả kết quả thiếu ${thieu.length} mục, bấm làm lại.`, 'mau');
  dienThieu(kq, sch, thieu);
  const u = j.usage || {}, ut = tim.dung || {}, g = MO_HINH.find(m => m.id === model);
  const vao = (+u.input_tokens || 0) + (+ut.input_tokens || 0), ra = (+u.output_tokens || 0) + (+ut.output_tokens || 0);
  kq._ai = { nha: 'OpenAI', mo_hinh: model, token_vao: vao, token_ra: ra, lan_tim: tim.lan,
    usd: g ? Math.round((vao / 1e6 * g.vao + ra / 1e6 * g.ra + tim.lan * GIA_TIM) * 10000) / 10000 : null };
  return kq;
}

/* 🔑 nút "Kiểm tra" ở ⚙ Cài đặt › ChatGPT: key đang lưu có dùng được không. Đọc danh sách mô hình (không tốn tiền) rồi hỏi thử 1 câu rất ngắn
   bằng mô hình đang chọn (tốn chưa tới 0,001 USD) để biết tài khoản còn tiền và được dùng mô hình đó */
export async function kiemKey() {
  const { key, model, cheDo } = caiDat();
  // gói ChatGPT: chỉ xem Codex đã cài + đã đăng nhập (không hỏi thử, để khỏi tốn lượt trong gói của khách)
  if (cheDo === 'goi') {
    const c = codexTrangThai();
    return !c.co ? { ok: false, che_do: 'goi', loai: 'chua-cai', error: 'Máy chưa cài ChatGPT (Codex).' }
      : !c.dang_nhap ? { ok: false, che_do: 'goi', loai: 'dang-nhap', error: 'ChatGPT chưa đăng nhập.' }
        : { ok: true, che_do: 'goi', cach: c.cach, chu: c.chu };
  }
  if (!key) return { ok: false, loai: 'key', error: 'Chưa có API key OpenAI.' };
  try {
    const ds = await goi('/models', null, key, { giay: 30 });
    const co = new Set((Array.isArray(ds.data) ? ds.data : []).map(m => m && m.id));
    const dung = MO_HINH.filter(m => co.has(m.id)).map(m => m.id);
    await goi('/responses', { model, store: false, input: 'Trả lời đúng 1 chữ: OK', max_output_tokens: 64 }, key, { giay: 60 });
    return { ok: true, mo_hinh: model, co: dung };
  } catch (e) { return { ok: false, loai: e.loai || 'khac', error: e.message, mo_hinh: model }; }
}
