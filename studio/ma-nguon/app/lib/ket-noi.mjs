/* Kết nối bên ngoài: AI viết nội dung (Claude, API key của khách) và đăng video (YouTube, Facebook, TikTok).
   Cài đặt + token chỉ lưu trên máy khách: app/cai-dat.json và app/ket-noi/*.json. */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import os from 'os';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..');
const SETTINGS = path.join(APP, 'cai-dat.json');
const TOKENS = path.join(APP, 'ket-noi');
const REDIRECT = p => `http://localhost:${process.env.ATD_STUDIO_PORT || 8765}/oauth/${p}`;
const NoiDung = require('./noi-dung.js');
import * as SoTay from './so-tay.mjs';

const readJson = (p, d) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); } catch { return d; } };
const writeJson = (p, o) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(o, null, 1)); };
export const loadSettings = () => readJson(SETTINGS, {});
export const saveSettings = s => writeJson(SETTINGS, s);
const loadToken = p => readJson(path.join(TOKENS, p + '.json'), null);
const saveToken = (p, t) => writeJson(path.join(TOKENS, p + '.json'), Object.assign({ saved_at: Date.now() }, t));

// ======================= AI viết nội dung (Claude) =======================
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['hook', 'loi_ich', 'loi_doc', 'cta', 'caption', 'hashtags', 'tieu_de'],
  properties: {
    hook: { type: 'string', description: 'Câu mở đầu ≤ 12 chữ hiện to trên màn hình: mạnh, cụ thể, gây tò mò hoặc chạm nỗi đau' },
    loi_ich: { type: 'array', items: { type: 'string' }, description: '3-4 nhãn kết quả khách nhận được, mỗi nhãn ≤ 6 chữ, hiện thành nhãn đánh số' },
    loi_doc: { type: 'string', description: 'Kịch bản lời đọc đủ dài theo yêu cầu, giọng người thật bán hàng; mỗi câu một dòng; số và giá viết bằng chữ' },
    cta: { type: 'string', description: 'Chữ trên nút kêu gọi, ≤ 22 ký tự' },
    caption: { type: 'string', description: 'Caption đăng bài 2-3 câu cuốn hút, ≤ 220 ký tự, không gồm hashtag' },
    hashtags: { type: 'array', items: { type: 'string' }, description: '6-8 hashtag viết thường không dấu, bắt đầu bằng #' },
    tieu_de: { type: 'string', description: 'Tiêu đề video ≤ 70 ký tự (YouTube)' }
  }
};

// ---- Claude Code CLI: lets "AI viết" run on the customer's own Claude Pro/Max subscription ----
export function findClaude() {
  const s = loadSettings(), home = os.homedir(), cands = [];
  if (s.claude_path) cands.push(s.claude_path);
  const win = process.platform === 'win32', ten = win ? 'claude.exe' : 'claude';
  cands.push(path.join(home, '.local', 'bin', 'claude.exe'), path.join(home, '.local', 'bin', 'claude'));
  // Mac: bộ cài chính thức (~/.local/bin), Homebrew, bản cài cũ trong ~/.claude/local (app mở từ Finder có PATH rất ngắn)
  if (!win) cands.push('/opt/homebrew/bin/claude', '/usr/local/bin/claude', path.join(home, '.claude', 'local', 'claude'));
  for (const d of (process.env.PATH || '').split(path.delimiter)) if (d) cands.push(path.join(d, ten));
  // Claude desktop app ships its own copy: newest one under %LOCALAPPDATA%\Claude-Data\*\claude-code\<ver>\*\claude.exe
  const base = path.join(process.env.LOCALAPPDATA || '', 'Claude-Data');
  if (win) try {
    for (const acc of fs.readdirSync(base)) {
      const cc = path.join(base, acc, 'claude-code');
      if (!fs.existsSync(cc)) continue;
      for (const v of fs.readdirSync(cc).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })))
        for (const h of fs.readdirSync(path.join(cc, v))) cands.push(path.join(cc, v, h, 'claude.exe'));
    }
  } catch {}
  return cands.find(p => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
}
export function claudeStatus() {
  const cli = findClaude();
  if (!cli) return { cli: null, loggedIn: false };
  const r = spawnSync(cli, ['auth', 'status', '--json'], { encoding: 'utf8', timeout: 20000, windowsHide: true });
  const j = (() => { try { return JSON.parse(r.stdout); } catch { return {}; } })();
  return { cli, loggedIn: !!j.loggedIn, method: j.authMethod || '', account: j.email || j.account || '', plan: j.subscriptionType || '' };
}
/* Lỗi Claude Code báo (tiếng Anh) → loại lỗi + câu tiếng Việt khách làm theo được.
   Giao diện nhận ra từng loại qua cụm chữ đầu câu ("điều khoản mới", "chưa đăng nhập") để mở đúng bảng hướng dẫn: đừng đổi các cụm đó.
   dieu-khoan: Anthropic đổi điều khoản, tài khoản của khách chưa bấm đồng ý nên `claude -p` dừng ngay (chỉ khách tự đồng ý được, mở `claude` 1 lần) */
export const loaiLoiClaude = t => /\[ACTION REQUIRED\]|consumer terms|updated terms/i.test(t) ? 'dieu-khoan'
  : /can.?t use your Claude subscription|payment is past due|claude\.ai\/settings\/billing|subscription (?:is )?(?:inactive|expired|cancel+ed|past due)/i.test(t) ? 'thanh-toan'
  : /not logged in|\/login|authentication required|sign in again|oauth token (?:has )?(?:expired|revoked)/i.test(t) ? 'dang-nhap'
  : /hit your [^.\n]*limit|usage limit|out of (?:extra )?usage|credit balance is too low/i.test(t) ? 'het-luot'
  : /overloaded|rate.?limit/i.test(t) ? 'qua-tai'
  : /ENOTFOUND|ECONNRE|EAI_AGAIN|fetch failed|connection error|unable to connect|socket hang up|getaddrinfo/i.test(t) ? 'mang' : '';
const CAU_LOI_CLAUDE = {
  'dieu-khoan': () => 'Claude cần bạn đồng ý điều khoản mới của Anthropic rồi mới chạy tiếp. Mở cửa sổ lệnh (Terminal / PowerShell), gõ claude rồi bấm Enter; các bước đầu cứ bấm Enter để qua; ' +
    'tới bảng "Updates to Consumer Terms and Policies" thì đọc, chọn 1 dòng "Accept terms" rồi bấm Enter. Xong quay lại đây bấm làm lại.',
  // thanh-toan: gói Pro/Max của tài khoản bị Anthropic tạm ngưng cho Claude Code, thường do trả tiền gói trễ / thẻ lỗi (khách Mac 19/11).
  // Bảng "Đang kết nối Claude … gói Max" vẫn hiện Max vì `claude auth status` đọc gói lưu lúc đăng nhập. Câu này không được chứa "chưa đăng nhập" (giao diện sẽ mở bảng đăng nhập)
  'thanh-toan': () => 'Gói Claude của tài khoản đang kết nối bị tạm ngưng, thường do thanh toán gói bị trễ hoặc thẻ lỗi. Mở claude.ai › Settings › Billing bằng đúng tài khoản đó để thanh toán / gia hạn; ' +
    'vừa trả xong thì chờ vài phút rồi bấm làm lại. Billing không báo gì mà vẫn lỗi: vào ⚙ Cài đặt, đăng xuất Claude rồi đăng nhập lại. Trong lúc chờ vẫn edit được bằng ✦ AI ChatGPT edit hoặc 🧠 Trợ Lý AI Edit.',
  'dang-nhap': () => 'Claude chưa đăng nhập: vào ⚙ Cài đặt › "Đăng nhập Claude" bằng tài khoản Pro/Max của bạn',
  'het-luot': t => 'Gói Claude của bạn đã dùng hết lượt lúc này. Chờ tới giờ Claude làm mới rồi thử lại, hoặc nâng gói. (Claude báo: ' + t.slice(0, 160) + ')',
  'qua-tai': () => 'Claude đang quá tải, chờ 1-2 phút rồi thử lại',
  'mang': () => 'Không kết nối được tới Claude. Kiểm tra mạng rồi thử lại'
};
export function loiClaude(text, dau = 'Claude: ') {
  const t = String(text || '').trim(), loai = loaiLoiClaude(t);
  return Object.assign(new Error(loai ? CAU_LOI_CLAUDE[loai](t) : dau + (t || 'lỗi').slice(0, 300)), { loai });
}
/* Đọc kết quả `claude -p --output-format json` (r của spawnSync): trả về JSON, có lỗi thì ném lỗi tiếng Việt (e.loai). phut: thời hạn đã đặt, để báo khi quá giờ */
export function docClaude(r, { phut = 0 } = {}) {
  if (r.error && r.error.code === 'ETIMEDOUT') throw new Error('Claude làm quá lâu' + (phut ? ' (quá ' + phut + ' phút)' : '') + ', thử lại');
  // Windows: dòng lệnh quá 32.767 ký tự (ai-edit.mjs đã chuyển system prompt dài sang file; còn vượt là do sổ tay / mẫu quá lớn)
  if (r.error && r.error.code === 'ENAMETOOLONG') throw new Error('Nội dung gửi cho Claude quá dài. Mở 📒 Sổ tay, bỏ bớt hoặc rút gọn vài bài rồi thử lại');
  let j = null;
  try { j = JSON.parse(r.stdout); } catch {
    // có bản Claude in thêm dòng nhắc trước JSON: lấy dòng JSON cuối
    const d = String(r.stdout || '').split(/\r?\n/).filter(l => l.trim().startsWith('{')).pop();
    try { j = d ? JSON.parse(d) : null; } catch {}
  }
  if (!j || typeof j !== 'object') throw loiClaude((r.stderr || r.stdout || r.error || '').toString(), 'Claude Code lỗi: ');
  if (j.is_error) throw loiClaude(j.result || j.terminal_reason, 'Claude: ');
  return j;
}
/* Thử gói Claude của khách bằng 1 câu ngắn nhất (model nhỏ, không công cụ): {ok: true} hoặc {ok: false, loai, loi}.
   Chưa đồng ý điều khoản / chưa đăng nhập thì Claude dừng ngay, không tốn lượt nào. */
export function claudeThu() {
  const cli = findClaude();
  if (!cli) return { ok: false, loai: 'chua-co', loi: 'Chưa có Claude Code trên máy' };
  const r = spawnSync(cli, ['-p', '--output-format', 'json', '--system-prompt', 'Chỉ trả lời đúng 1 chữ: ok', '--tools', '', '--no-session-persistence', '--model', 'haiku'],
    { input: 'ok', encoding: 'utf8', cwd: os.tmpdir(), timeout: 90000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 });
  try { docClaude(r); return { ok: true }; } catch (e) { return { ok: false, loai: e.loai || '', loi: e.message }; }
}
function askClaudeCli(system, user) {
  const cli = findClaude();
  if (!cli) throw new Error('Chưa có Claude Code trên máy (chạy lại bộ cài Dinh Hung Luu hoặc mở app Claude)');
  const r = spawnSync(cli, ['-p', '--output-format', 'json', '--json-schema', JSON.stringify(SCHEMA), '--system-prompt', system,
    '--tools', '', '--no-session-persistence', '--model', 'opus'],
    { input: user, encoding: 'utf8', cwd: os.tmpdir(), timeout: 240000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
  const j = docClaude(r, { phut: 4 });
  const o = j.structured_output || (() => { try { return JSON.parse(j.result); } catch { return null; } })();
  if (!o) throw new Error('Claude không trả về nội dung đúng mẫu, thử lại');
  return o;
}

export async function vietAI(inp, style) {
  const s = loadSettings();
  const mode = s.ai_che_do || (s.anthropic_key ? 'api' : 'thue-bao');
  const kieu = style.kieu_video.find(x => x.id === inp.kieu) || {};
  const nganh = style.nganh_hang.find(x => x.id === inp.nganh) || {};
  const tong = style.tong_cam_xuc.find(x => x.id === inp.tong) || {};
  const info = inp.info || {};
  // độ dài lời đọc: giọng Việt đọc khoảng 3,2 chữ/giây; mặc định 35-45 giây (kịch bản đủ ý, không cụt lủn)
  const giay = +inp.doDai || 40, chu = Math.round(giay * 3.2);
  const system = [
    'Bạn là copywriter kiêm người bán hàng TikTok Shop / livestream giỏi nhất Việt Nam: viết kịch bản video ngắn khiến người xem dừng lướt, tin, và bấm mua.',
    'GIỌNG VĂN: nói như người thật đang trò chuyện với khách (xưng "mình" hoặc "em", gọi "mọi người", "các bạn", "chị em", "các mẹ"… cho hợp ngành), có cảm xúc, có nhịp lên xuống; câu ngắn xen câu vừa; từ ngữ đời thường, cụ thể, có hình ảnh và cảm giác (chạm, nhìn, nghe, mùi, vị), so sánh dễ hình dung, chêm khẩu ngữ tự nhiên ("thật sự luôn", "nói thật nha", "ai dùng rồi mới hiểu") nhưng không lố.',
    'TUYỆT ĐỐI TRÁNH: liệt kê khô khan kiểu "Thấm nhanh. Không bết dính."; câu sáo rỗng ("sản phẩm tuyệt vời", "chất lượng cao", "giá cả hợp lý"); lặp ý; câu cụt một mình; giọng quảng cáo đọc rao; nói như máy.',
    'BIẾN TÍNH NĂNG THÀNH KẾT QUẢ: mỗi điểm nổi bật phải trả lời "thì sao? khách được gì, đỡ khổ gì, cảm giác thế nào" và gắn với 1 tình huống dùng thật (sáng vội đi làm, con quấy, khách tới nhà, mùa mưa…).',
    'TRUNG THỰC: chỉ dùng thông tin shop đưa và điều hiển nhiên của loại sản phẩm; KHÔNG bịa số đã bán, số đánh giá, giải thưởng, cam kết, công dụng chữa bệnh, khuyến mãi hay hạn chót không có; KHÔNG tự khẳng định cách lắp đặt, kích thước, chất liệu cụ thể, bảo hành, đổi trả, giao hàng khi shop không ghi. Tuân thủ lưu ý chính sách của ngành.',
    // ⚖ Luật Quảng cáo (phiên Luật 01/12/2026; cùng ý LUAT_QC trong ai-edit.mjs)
    'LUẬT QUẢNG CÁO: không tự viết so sánh tuyệt đối như "tốt nhất", "số 1", "rẻ nhất", "duy nhất", "nhất thị trường", "hàng đầu" khi shop không đưa căn cứ; không hứa công dụng chữa, trị, ngừa bệnh cho thực phẩm chức năng, mỹ phẩm, đồ dùng thường (không phải thuốc); lời mời mua hàng vẫn viết bình thường.'
  ].join('\n');
  const user = [
    `Kiểu video: ${kieu.ten} (${kieu.do_dai}). Khung kịch bản của kiểu này: ${(kieu.kich_ban || []).join(' | ')}. Gợi ý kêu gọi: ${kieu.cta}.`,
    `Ngành: ${nganh.ten}. Không khí: ${nganh.khong_khi}. Hook mẫu ngành: ${(nganh.hook_mau || []).join(' / ')}. LƯU Ý CHÍNH SÁCH: ${nganh.luu_y}`,
    `Ví dụ hook gây tò mò trong kho ngành (học giọng, không chép nguyên): ${NoiDung.dsHook(inp.nganh).sort(() => Math.random() - 0.5).slice(0, 8).map(h => h.text).join(' / ')}.`,
    `Tông: ${tong.ten}. Nhạc: ${tong.nhac}.`,
    `Shop: ${info.shop || '(không ghi)'}. Sản phẩm: ${info.sanPham || '(không ghi)'}. Giá gốc: ${info.giaCu || '-'}. Giá bán: ${info.giaMoi || '-'}.`,
    `Điểm nổi bật shop cung cấp: ${(info.loiIch || []).join('; ') || '(không có — nêu lợi ích hiển nhiên, hợp lý của loại sản phẩm này, không bịa con số)'}.`,
    info.hook ? `Khách đã có câu mở đầu, giữ đúng ý câu này (được làm cho mạnh hơn): "${info.hook}"` : '',
    info.ghiChu ? `Khách dặn thêm: ${info.ghiChu}` : '',
    (() => { const st = SoTay.chonBai({ shop: info.shop, nganh: inp.nganh, chiShop: true, toiDa: 6000 });
      return st.soRieng ? `PHONG CÁCH RIÊNG CỦA SHOP (đã dạy — giữ đúng giọng văn, cách xưng hô, câu chốt, điều shop không thích):${st.text}` : ''; })(),
    '',
    `VIẾT KỊCH BẢN LỜI ĐỌC dài khoảng ${giay} giây ≈ ${chu} chữ (được lệch ±15%), ${Math.round(chu / 11)}–${Math.round(chu / 8)} câu, MỖI CÂU MỘT DÒNG (≤ 20 chữ/câu), đi theo mạch:`,
    '1. MỞ (0–3 giây): 1 câu móc cực mạnh — chạm đúng nỗi đau / tò mò / phản trực giác / cảnh báo sai lầm / câu hỏi khiến người xem gật đầu. Không chào hỏi, không giới thiệu shop ở câu đầu.',
    '2. KHƠI NỖI ĐAU: 1–2 câu vẽ cảnh đời thường khó chịu mà người xem từng gặp, để họ thấy "đúng mình rồi".',
    '3. GIẢI PHÁP: giới thiệu sản phẩm như lối thoát, kèm 1 chi tiết cụ thể đáng nhớ (chất liệu, cảm giác cầm, cách dùng, khác biệt).',
    '4. LỢI ÍCH: 3–4 ý, mỗi ý 1–2 câu theo công thức tính năng → khách được gì → tình huống thật. Nối ý mượt ("Chưa hết", "Điều mình mê nhất là", "Mà quan trọng nè").',
    '5. GỠ BĂN KHOĂN: 1 câu trả lời trước nỗi lo phổ biến nhất (giá, độ bền, khó dùng, có hợp mình không).',
    `6. ƯU ĐÃI${info.giaMoi ? ' (giá gốc → giá bán, nói bằng chữ, làm khách thấy hời)' : ''}: lý do nên mua ngay — chỉ dùng hạn chót / số lượng khi shop đưa; không có thì dùng lý do mềm ("giá này không phải lúc nào cũng có", "đặt sớm nhận sớm dùng sớm").`,
    '7. CHỐT: 1–2 câu kêu gọi hành động rõ ràng, dễ làm ("bấm giỏ hàng góc trái, chọn màu là xong"), kèm lợi ích khi bấm ngay.',
    'Theo kiểu video: review → trải nghiệm thật, có cả 1 điểm "chưa hoàn hảo" nhỏ cho đáng tin; kể chuyện/POV → có nhân vật, tình huống, bước ngoặt; chuyên gia → sai lầm + mẹo + giải pháp; top N → đánh số rõ; khuyến mãi → gấp gáp, nhấn giá; vlog → đời thường, gần gũi.',
    'Trong lời đọc viết MỌI con số và giá bằng chữ (ví dụ "ba trăm chín mươi nghìn") để giọng AI đọc đúng. Không dùng emoji trong lời đọc.',
    'HOOK trên màn hình: ≤ 12 chữ, mạnh, cụ thể, không chung chung. LOI_ICH: 3–4 nhãn ≤ 6 chữ, mỗi nhãn là kết quả khách nhận được. CAPTION: 2–3 câu cuốn hút giống người thật viết, có 1–2 emoji vừa phải, kết bằng lời mời mua (≤ 220 ký tự, không gồm hashtag). HASHTAG: tên sản phẩm, ngành, nhu cầu khách, #xuhuong.'
  ].filter(s => s !== null && s !== undefined).join('\n');
  if (mode === 'thue-bao') return shape(askClaudeCli(system, user));
  const key = s.anthropic_key;
  if (!key) throw new Error('Chưa nhập API key Claude (⚙ Cài đặt)');
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: key });
  const req = {
    model: 'claude-opus-5-5', max_tokens: 16000, system,
    messages: [{ role: 'user', content: user }],
    output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } }
  };
  let res;
  try {
    // server-side fallback: if the model declines, the API retries on a fallback model in the same call
    res = await client.beta.messages.create(Object.assign({ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, req));
  } catch (e) {
    if (e && e.status === 400) res = await client.messages.create(req); else throw e;
  }
  if (res.stop_reason === 'refusal') throw new Error('Claude từ chối viết nội dung này' + (res.stop_details && res.stop_details.explanation ? ': ' + res.stop_details.explanation : ''));
  if (res.stop_reason === 'max_tokens') throw new Error('Nội dung bị cắt ngang, thử lại');
  const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  return shape(JSON.parse(text));
}
function shape(o) {
  return {
    hook: o.hook, loiIch: o.loi_ich.slice(0, 4), cta: o.cta, caption: o.caption, tieuDe: o.tieu_de,
    loiDoc: o.loi_doc.split(/\n+/).map(s => NoiDung.soThanhChu(s.trim())).filter(Boolean).join('\n'),
    hashtags: o.hashtags.map(h => '#' + h.replace(/^#/, '').toLowerCase()).slice(0, 10), nguon: 'ai'
  };
}

// ======================= OAuth =======================
export function authUrl(p) {
  const s = loadSettings(), state = crypto.randomBytes(12).toString('hex');
  writeJson(path.join(TOKENS, `_state-${p}.json`), { state, at: Date.now() });
  if (p === 'youtube') {
    if (!s.youtube || !s.youtube.client_id) throw new Error('Chưa nhập YouTube Client ID');
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: s.youtube.client_id, redirect_uri: REDIRECT('youtube'), response_type: 'code', scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly', access_type: 'offline', prompt: 'consent', state });
  }
  if (p === 'tiktok') {
    if (!s.tiktok || !s.tiktok.client_key) throw new Error('Chưa nhập TikTok Client Key');
    return 'https://www.tiktok.com/v2/auth/authorize/?' + new URLSearchParams({ client_key: s.tiktok.client_key, scope: 'user.info.basic,video.upload,video.publish', response_type: 'code', redirect_uri: REDIRECT('tiktok'), state });
  }
  throw new Error('Nền tảng không hỗ trợ đăng nhập: ' + p);
}

async function form(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(`${url.split('/')[2]}: ${j.error_description || j.error || r.status}`);
  return j;
}

export async function finishAuth(p, code, state) {
  const st = readJson(path.join(TOKENS, `_state-${p}.json`), {});
  if (!st.state || st.state !== state) throw new Error('Phiên đăng nhập không khớp, bấm Kết nối lại');
  const s = loadSettings();
  if (p === 'youtube') {
    const t = await form('https://oauth2.googleapis.com/token', { code, client_id: s.youtube.client_id, client_secret: s.youtube.client_secret, redirect_uri: REDIRECT('youtube'), grant_type: 'authorization_code' });
    const ch = await (await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: 'Bearer ' + t.access_token } })).json();
    saveToken('youtube', { refresh_token: t.refresh_token, access_token: t.access_token, expires_at: Date.now() + t.expires_in * 1000, account: ch.items && ch.items[0] ? ch.items[0].snippet.title : '' });
  } else if (p === 'tiktok') {
    const t = await form('https://open.tiktokapis.com/v2/oauth/token/', { client_key: s.tiktok.client_key, client_secret: s.tiktok.client_secret, code, grant_type: 'authorization_code', redirect_uri: REDIRECT('tiktok') });
    saveToken('tiktok', { refresh_token: t.refresh_token, access_token: t.access_token, expires_at: Date.now() + t.expires_in * 1000, open_id: t.open_id });
  }
  fs.rmSync(path.join(TOKENS, `_state-${p}.json`), { force: true });
}

async function accessToken(p) {
  const t = loadToken(p), s = loadSettings();
  if (!t) throw new Error(`Chưa kết nối ${p}`);
  if (t.access_token && t.expires_at > Date.now() + 60000) return t.access_token;
  let n;
  if (p === 'youtube') n = await form('https://oauth2.googleapis.com/token', { client_id: s.youtube.client_id, client_secret: s.youtube.client_secret, refresh_token: t.refresh_token, grant_type: 'refresh_token' });
  else n = await form('https://open.tiktokapis.com/v2/oauth/token/', { client_key: s.tiktok.client_key, client_secret: s.tiktok.client_secret, refresh_token: t.refresh_token, grant_type: 'refresh_token' });
  saveToken(p, Object.assign(t, { access_token: n.access_token, expires_at: Date.now() + n.expires_in * 1000, refresh_token: n.refresh_token || t.refresh_token }));
  return n.access_token;
}

export function status() {
  const s = loadSettings(), out = {};
  const mode = s.ai_che_do || (s.anthropic_key ? 'api' : 'thue-bao');
  out.ai = { che_do: mode, ready: mode === 'api' ? !!s.anthropic_key : !!findClaude() };
  out.youtube = { configured: !!(s.youtube && s.youtube.client_id && s.youtube.client_secret), connected: !!loadToken('youtube'), account: (loadToken('youtube') || {}).account || '' };
  out.facebook = { configured: !!(s.facebook && s.facebook.page_id && s.facebook.page_token), connected: !!(s.facebook && s.facebook.page_token), account: (s.facebook || {}).page_name || '' };
  out.tiktok = { configured: !!(s.tiktok && s.tiktok.client_key && s.tiktok.client_secret), connected: !!loadToken('tiktok') };
  return out;
}

// ======================= Đăng video =======================
async function postYouTube(file, p) {
  const token = await accessToken('youtube');
  const size = fs.statSync(file).size;
  const title = (p.tieuDe || p.caption || 'Video').slice(0, 95) + (/#shorts/i.test(p.tieuDe || '') ? '' : ' #Shorts');
  const meta = {
    snippet: { title: title.slice(0, 100), description: `${p.caption || ''}\n\n${(p.hashtags || []).join(' ')}`.trim(), tags: (p.hashtags || []).map(h => h.replace(/^#/, '')).slice(0, 15), categoryId: '22' },
    status: { privacyStatus: p.youtube || 'private', selfDeclaredMadeForKids: false }
  };
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', body: JSON.stringify(meta),
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(size) }
  });
  if (!init.ok) throw new Error('YouTube: ' + (await init.text()).slice(0, 300));
  const up = await fetch(init.headers.get('location'), { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(size) }, body: fs.readFileSync(file) });
  const j = await up.json();
  if (!up.ok) throw new Error('YouTube: ' + JSON.stringify(j).slice(0, 300));
  return { ok: true, url: `https://youtube.com/shorts/${j.id}`, note: j.status && j.status.privacyStatus !== (p.youtube || 'private') ? `YouTube đặt chế độ "${j.status.privacyStatus}" (dự án API chưa được Google duyệt chỉ đăng được riêng tư)` : '' };
}

async function postFacebook(file, p) {
  const s = loadSettings().facebook || {};
  if (!s.page_id || !s.page_token) throw new Error('Chưa nhập Page ID + Page token Facebook');
  const v = s.graph_version || 'v23.0', g = `https://graph.facebook.com/${v}/${s.page_id}/video_reels`;
  const start = await (await fetch(`${g}?upload_phase=start&access_token=${encodeURIComponent(s.page_token)}`, { method: 'POST' })).json();
  if (!start.video_id) throw new Error('Facebook: ' + JSON.stringify(start.error || start).slice(0, 300));
  const size = fs.statSync(file).size;
  const up = await fetch(start.upload_url, { method: 'POST', headers: { Authorization: 'OAuth ' + s.page_token, offset: '0', file_size: String(size) }, body: fs.readFileSync(file) });
  const uj = await up.json().catch(() => ({}));
  if (!up.ok || uj.success === false) throw new Error('Facebook tải lên: ' + JSON.stringify(uj).slice(0, 300));
  const q = new URLSearchParams({ upload_phase: 'finish', video_id: start.video_id, video_state: p.facebook || 'PUBLISHED', description: `${p.caption || ''} ${(p.hashtags || []).join(' ')}`.trim(), access_token: s.page_token });
  const fin = await (await fetch(`${g}?${q}`, { method: 'POST' })).json();
  if (!fin.success) throw new Error('Facebook: ' + JSON.stringify(fin.error || fin).slice(0, 300));
  return { ok: true, url: `https://www.facebook.com/reel/${start.video_id}`, note: p.facebook === 'DRAFT' ? 'Đã lưu nháp trên Page' : 'Facebook đang xử lý video, vài phút sau mới xem được' };
}

async function postTikTok(file, p) {
  const token = await accessToken('tiktok');
  const size = fs.statSync(file).size;
  const MB = 1024 * 1024;
  const chunk = size <= 64 * MB ? size : 10 * MB, count = size <= 64 * MB ? 1 : Math.floor(size / chunk);
  const direct = p.tiktok === 'dang-thang';
  const body = { source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunk, total_chunk_count: count } };
  if (direct) body.post_info = { title: `${p.caption || ''} ${(p.hashtags || []).join(' ')}`.trim().slice(0, 2200), privacy_level: p.tiktok_privacy || 'SELF_ONLY', disable_comment: false, disable_duet: false, disable_stitch: false };
  const url = direct ? 'https://open.tiktokapis.com/v2/post/publish/video/init/' : 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/';
  const init = await (await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify(body) })).json();
  if (!init.data || !init.data.upload_url) throw new Error('TikTok: ' + JSON.stringify(init.error || init).slice(0, 300));
  const buf = fs.readFileSync(file);
  for (let i = 0; i < count; i++) {
    const a = i * chunk, b = i === count - 1 ? size - 1 : a + chunk - 1;
    const r = await fetch(init.data.upload_url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(b - a + 1), 'Content-Range': `bytes ${a}-${b}/${size}` }, body: buf.subarray(a, b + 1) });
    if (!r.ok) throw new Error('TikTok tải lên: ' + r.status);
  }
  return { ok: true, url: '', note: direct ? 'Đã đăng lên TikTok (ứng dụng chưa được TikTok duyệt thì video ở chế độ riêng tư)' : 'Đã gửi vào hộp thư nháp TikTok: mở app TikTok > Hộp thư để sửa caption và bấm Đăng' };
}

/* job: {file, nen_tang:[...], tieuDe, caption, hashtags, youtube:'private|unlisted|public', facebook:'PUBLISHED|DRAFT', tiktok:'nhap|dang-thang', xac_nhan:true} */
export async function dang(job) {
  if (job.xac_nhan !== true) throw new Error('Chưa xác nhận đăng: không đăng gì cả');
  if (!fs.existsSync(job.file)) throw new Error('Không thấy file video');
  const out = {};
  for (const n of job.nen_tang || []) {
    try { out[n] = n === 'youtube' ? await postYouTube(job.file, job) : n === 'facebook' ? await postFacebook(job.file, job) : n === 'tiktok' ? await postTikTok(job.file, job) : { ok: false, error: 'Không hỗ trợ' }; }
    catch (e) { out[n] = { ok: false, error: e.message }; }
  }
  const log = path.join(TOKENS, 'lich-su-dang.json');
  const hist = readJson(log, []); hist.push({ at: new Date().toISOString(), file: path.basename(job.file), ket_qua: out }); writeJson(log, hist.slice(-200));
  return out;
}
