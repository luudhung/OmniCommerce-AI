// AI ngoài Claude, đều có gói MIỄN PHÍ: Google Gemini, Groq, OpenRouter, Ollama (chạy ngay trên máy),
// và mọi dịch vụ nói chuyện kiểu OpenAI (tự điền địa chỉ + khóa + tên model).
// Gọi thẳng API của từng hãng bằng fetch. Kết quả luôn phải là JSON đúng lược đồ:
// ghi lược đồ vào lời nhắc + bật chế độ JSON của hãng, rồi tự đọc và kiểm lại (model miễn phí hay trả lệch).
// Tên model KHÔNG ghi cứng: hỏi danh sách model của hãng rồi tự chọn (hãng đổi model liên tục).
import fs from 'node:fs';
import crypto from 'node:crypto';

export class LoiAi extends Error {
  // nghi: số mili giây nên nghỉ trước khi dùng lại AI này (hết lượt, sai khóa...)
  // doi_model: model này không được thì thử model kế của cùng hãng
  constructor(thongBao, them = {}) {
    super(thongBao);
    Object.assign(this, them);
  }
}

const b64 = (f) => fs.readFileSync(f).toString('base64');
const PHUT = 60 * 1000;
const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

async function goiJson(url, { method = 'POST', headers = {}, body, han = 150000 } = {}) {
  let r;
  try {
    r = await fetch(url, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(han),
    });
  } catch (e) {
    throw new LoiAi(
      e.name === 'TimeoutError'
        ? 'quá lâu không trả lời'
        : `không kết nối được (${e.cause?.code || e.message})`,
      { nghi: 2 * PHUT, doi_model: e.name === 'TimeoutError' },
    );
  }
  const tho = await r.text();
  let j = null;
  try {
    j = JSON.parse(tho);
  } catch {
    /* không phải JSON */
  }
  return { r, j, tho };
}

// Đọc JSON trong câu trả lời: bỏ phần suy nghĩ <think>, bỏ rào ```json, lấy từ dấu { đầu tới dấu } cuối
export function tachJson(chu) {
  let s = String(chu || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();
  s = s
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/, '')
    .trim();
  try {
    return JSON.parse(s);
  } catch {
    /* thử cắt */
  }
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a >= 0 && b > a) {
    try {
      return JSON.parse(s.slice(a, b + 1));
    } catch {
      /* hỏng */
    }
  }
  throw new LoiAi('AI trả lời không đúng dạng (không phải JSON)', {
    doi_model: true,
  });
}

export function moTaLuocDo(luocDo) {
  return (
    'CÁCH TRẢ LỜI: chỉ trả về đúng 1 đối tượng JSON hợp lệ, không giải thích, không markdown, không chữ nào ngoài JSON. ' +
    'JSON phải theo đúng lược đồ (JSON Schema) sau và có đủ mọi trường bắt buộc:\n' +
    JSON.stringify(luocDo)
  );
}

function kiemDu(kq, luocDo) {
  if (!kq || typeof kq !== 'object' || Array.isArray(kq))
    throw new LoiAi('AI trả lời không đúng dạng', { doi_model: true });
  const thieu = (luocDo?.required || []).filter((k) => kq[k] === undefined || kq[k] === null);
  if (thieu.length > Math.floor((luocDo?.required || []).length / 2))
    throw new LoiAi('AI trả lời thiếu nhiều phần: ' + thieu.join(', '), {
      doi_model: true,
    });
  return kq;
}

// Lấy n khung hình rải đều trong các khung đã cắt (không chỉ lấy mấy khung đầu video)
function chonAnh(anh, n) {
  if (n >= anh.length) return anh;
  return Array.from(
    { length: n },
    (_, i) => anh[Math.min(anh.length - 1, Math.floor(((i + 0.5) * anh.length) / n))],
  );
}

// ---------- Danh sách model của từng hãng (nhớ 6 tiếng) ----------
const nhoModel = new Map();
async function nhoDs(khoaNho, lay) {
  const k = crypto.createHash('sha1').update(khoaNho).digest('hex');
  const c = nhoModel.get(k);
  if (c && Date.now() - c.luc < 6 * 60 * PHUT) return c.ds;
  const ds = await lay();
  nhoModel.set(k, { luc: Date.now(), ds });
  return ds;
}
export function xoaNhoModel() {
  nhoModel.clear();
}
const xepTheo = (ds, uuTien, lay = (x) => x) => {
  const diem = (x) => {
    const i = uuTien.findIndex((re) => re.test(lay(x)));
    return i < 0 ? uuTien.length : i;
  };
  return [...ds].sort((a, b) => diem(a) - diem(b));
};

// ---------- Google Gemini (khóa miễn phí ở aistudio.google.com/apikey) ----------
// (Các biến LDH_THU_* chỉ để chạy thử với máy chủ giả, bản bán không đặt)
const GEMINI = process.env.LDH_THU_GEMINI || 'https://generativelanguage.googleapis.com/v1beta';

function loiGemini(r, j, model = '') {
  const e = j?.error || {};
  const m = String(e.message || r.status);
  const chiTiet = JSON.stringify(e.details || '');
  if (/API_KEY_INVALID|API key not valid|API key expired/i.test(m + chiTiet))
    return new LoiAi('khóa Gemini không đúng hoặc đã bị xóa', {
      nghi: 30 * PHUT,
      sai_khoa: true,
    });
  if (r.status === 429 || e.status === 'RESOURCE_EXHAUSTED')
    return new LoiAi(
      `hết lượt miễn phí${model ? ' của ' + model : ''} (chờ ít phút hoặc sang ngày mai)`,
      { nghi: 3 * PHUT, het_luot: true, doi_model: true },
    );
  if (
    e.status === 'FAILED_PRECONDITION' ||
    /location is not supported|free tier is not available/i.test(m)
  )
    return new LoiAi('Google chưa cho dùng Gemini miễn phí ở khu vực mạng này', {
      nghi: 60 * PHUT,
    });
  if (r.status === 404 || /is not found|not supported for generateContent/i.test(m))
    return new LoiAi(`không có model ${model}`, { doi_model: true });
  if (r.status === 403)
    return new LoiAi('khóa Gemini bị khóa hoặc chưa có quyền dùng: ' + m.slice(0, 160), {
      nghi: 30 * PHUT,
      sai_khoa: true,
    });
  if (r.status >= 500)
    return new LoiAi('máy chủ Gemini đang bận', {
      doi_model: true,
      nghi: PHUT,
    });
  return new LoiAi('Gemini báo lỗi: ' + m.slice(0, 200));
}

// Hết lượt THEO PHÚT thì Google báo kèm số giây nên chờ: chờ rồi gọi lại. Hết lượt theo ngày thì không chờ.
function giayChoGemini(j) {
  const ct = Array.isArray(j?.error?.details) ? j.error.details : [];
  const theoNgay = ct.some((d) =>
    (d.violations || []).some((v) =>
      /PerDay|per_day|daily/i.test(`${v.quotaId || ''} ${v.quotaMetric || ''}`),
    ),
  );
  const giay = parseFloat(ct.find((d) => d.retryDelay)?.retryDelay || '0') || 0;
  return !theoNgay && giay > 0 && giay <= 65 ? giay : 0;
}

async function dsGemini(khoa) {
  return nhoDs('gemini' + khoa, async () => {
    const { r, j } = await goiJson(`${GEMINI}/models?pageSize=1000`, {
      method: 'GET',
      headers: { 'x-goog-api-key': khoa },
      han: 25000,
    });
    if (!r.ok) throw loiGemini(r, j);
    const ds = (j.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter(
        (n) =>
          /^gemini-/.test(n) &&
          !/(embedding|aqa|imagen|veo|tts|audio|live|image|computer|robotics|learnlm)/i.test(n),
      );

    // Tên "latest" là bí danh hãng tự đổi model phía sau nên xếp sau tên có số đời rõ ràng.
    const diem = (n) => {
      let d = Number(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] || 0) * 10;
      if (/flash/.test(n)) d += 1000;
      if (/lite/.test(n)) d -= 300;
      if (/latest/.test(n)) d -= 60;
      if (/preview|exp/.test(n)) d -= 500;
      if (/-\d{3}$|\d{2}-\d{2}$|\d{2}-\d{4}$/.test(n)) d -= 3;
      return d;
    };
    // Mỗi dòng model chỉ giữ 1 tên (các bản đánh số -001, -preview-... dùng chung hạn mức với tên chính)
    const dong = (n) => n.replace(/-(?:preview|exp)(?:-.*)?$/, '').replace(/-\d{3}$/, '');
    const out = [];
    for (const n of ds.sort((a, b) => diem(b) - diem(a)))
      if (!out.some((x) => dong(x) === dong(n))) out.push(n);
    return out;
  });
}

async function geminiMot({ khoa, m, body }) {
  // Gemini đời 3 trở lên luôn "suy nghĩ" trước khi viết: để mức thấp cho nhanh (việc viết tiêu đề không cần nghĩ lâu)
  let suyNghi = /^gemini-(?:[3-9]|\d\d)|^gemini-flash/.test(m);
  let cheDoJson = true;
  let daCho = false;
  for (let lan = 0; lan < 5; lan++) {
    const generationConfig = {};
    if (cheDoJson) generationConfig.responseMimeType = 'application/json';
    if (suyNghi) generationConfig.thinkingConfig = { thinkingLevel: 'low' };
    const { r, j } = await goiJson(`${GEMINI}/models/${encodeURIComponent(m)}:generateContent`, {
      headers: { 'x-goog-api-key': khoa },
      body: { ...body, generationConfig },
    });
    if (!r.ok) {
      const tb = String(j?.error?.message || '');
      if (r.status === 400 && suyNghi && /thinking/i.test(tb)) {
        suyNghi = false;
        continue;
      }
      if (
        r.status === 400 &&
        cheDoJson &&
        /mime|json mode|response.?format|response.?schema/i.test(tb)
      ) {
        cheDoJson = false;
        continue;
      }
      const cho = r.status === 429 && !daCho ? giayChoGemini(j) : 0;
      if (cho) {
        daCho = true;
        await ngu(cho * 1000 + 800);
        continue;
      }
      throw loiGemini(r, j, m);
    }
    if (j?.promptFeedback?.blockReason)
      throw new LoiAi(`Gemini không nhận nội dung này (${j.promptFeedback.blockReason})`, {
        tu_choi: true,
      });
    const c = j?.candidates?.[0];
    const text = (c?.content?.parts || [])
      .filter((p) => !p.thought)
      .map((p) => p.text || '')
      .join('');
    if (!text.trim()) {
      if (/SAFETY|PROHIBITED|BLOCK/i.test(c?.finishReason || ''))
        throw new LoiAi(`Gemini không viết cho nội dung này (${c.finishReason})`, {
          tu_choi: true,
        });
      throw new LoiAi(`Gemini trả lời rỗng (${c?.finishReason || 'không rõ'})`, {
        doi_model: true,
      });
    }
    return text;
  }
  throw new LoiAi('Gemini không nhận yêu cầu', { doi_model: true });
}

export async function gemini({ khoa, model, heThong, chu, anh = [], amThanh = '', luocDo }) {
  if (!khoa) throw new LoiAi('chưa nhập khóa Gemini', { nghi: 0 });
  let ung = model ? [model] : (await dsGemini(khoa)).slice(0, 5);
  if (!ung.length) ung = ['gemini-flash-latest', 'gemini-3.5-flash-lite'];
  const parts = anh.map((f) => ({
    inlineData: { mimeType: 'image/jpeg', data: b64(f) },
  }));
  if (amThanh) parts.push({ inlineData: { mimeType: 'audio/mp3', data: b64(amThanh) } });
  parts.push({ text: `${chu}\n\n${moTaLuocDo(luocDo)}` });
  const body = {
    systemInstruction: { parts: [{ text: heThong }] },
    contents: [{ role: 'user', parts }],
  };
  let loiCuoi;
  for (const m of ung) {
    try {
      const text = await geminiMot({ khoa, m, body });
      return {
        kq: kiemDu(tachJson(text), luocDo),
        model: m,
        da_nghe: Boolean(amThanh),
      };
    } catch (e) {
      loiCuoi = e;
      if (!(e instanceof LoiAi) || !e.doi_model || model) throw e;
    }
  }
  throw loiCuoi || new LoiAi('Gemini không trả lời');
}

// ---------- Dịch vụ kiểu OpenAI: Groq, OpenRouter, Ollama, tùy chọn ----------
function loiKieuOpenAi(ten, r, m, model) {
  if (r.status === 401)
    return new LoiAi(`khóa ${ten} không đúng`, {
      nghi: 30 * PHUT,
      sai_khoa: true,
    });
  if (r.status === 403) {
    // Model có trong danh sách nhưng tài khoản miễn phí không được dùng: thử model khác, không phải khóa sai
    if (model && /model|access|permission|tier|plan|terms|not allowed/i.test(m))
      return new LoiAi(`${ten}: tài khoản này không dùng được model ${model}`, {
        doi_model: true,
      });
    return new LoiAi(`khóa ${ten} không đúng hoặc không có quyền`, {
      nghi: 30 * PHUT,
      sai_khoa: true,
    });
  }
  if (r.status === 402)
    return new LoiAi(`${ten}: model ${model} cần nạp tiền (hoặc tài khoản đang âm tiền)`, {
      doi_model: true,
    });
  if (r.status === 429)
    return new LoiAi(
      `${ten} hết lượt miễn phí${model ? ' của ' + model : ''} (chờ ít phút hoặc sang ngày mai)`,
      { nghi: 3 * PHUT, het_luot: true, doi_model: true },
    );
  if (
    r.status === 404 ||
    /model.*(not found|does not exist|decommissioned|not available)|no endpoints/i.test(m)
  )
    return new LoiAi(`${ten} không có model ${model}`, { doi_model: true });
  if (r.status === 413 || /too large|context length|maximum context/i.test(m))
    return new LoiAi(`${ten}: dữ liệu gửi quá lớn với model ${model}`, {
      doi_model: true,
    });
  if (r.status >= 500)
    return new LoiAi(`máy chủ ${ten} đang bận`, {
      doi_model: true,
      nghi: PHUT,
    });
  return new LoiAi(`${ten} báo lỗi: ${m.slice(0, 200)}`);
}

// Hết lượt theo phút: hãng báo số giây nên chờ (đầu thư retry-after hoặc câu "try again in 7.6s")
function giayCho(r, m) {
  const dau = Number(r.headers?.get?.('retry-after'));
  if (dau > 0) return dau;
  const k = /(?:try again|retry) in\s+([\d.]+)\s*(ms|s|m)?/i.exec(m);
  if (!k) return 0;
  const so = parseFloat(k[1]) || 0;
  return k[2] === 'ms' ? so / 1000 : k[2] === 'm' ? so * 60 : so;
}

async function chatMot({
  ten,
  goc,
  khoa,
  model,
  heThong,
  chu,
  anh,
  luocDo,
  headers,
  soAnh,
  han,
  them,
}) {
  let nAnh = Math.min(anh.length, soAnh);
  let cheDoJson = true;
  let nhiet = true;
  const phu = { ...(typeof them === 'function' ? them(model) : them) };
  let daCho = false;
  for (let lan = 0; lan < 8; lan++) {
    const nd = `${chu}${anh.length && !nAnh ? '\n\n(Lần này không xem được khung hình: chỉ dựa vào lời nói, tên file và ghi chú, đừng tả hình ảnh.)' : ''}\n\n${moTaLuocDo(luocDo)}`;
    const body = {
      model,
      messages: [
        { role: 'system', content: heThong },
        {
          role: 'user',
          content: nAnh
            ? [
                ...chonAnh(anh, nAnh).map((f) => ({
                  type: 'image_url',
                  image_url: { url: 'data:image/jpeg;base64,' + b64(f) },
                })),
                { type: 'text', text: nd },
              ]
            : nd,
        },
      ],
      ...phu,
    };
    if (nhiet) body.temperature = 0.8;
    if (cheDoJson) body.response_format = { type: 'json_object' };
    const { r, j, tho } = await goiJson(`${goc}/chat/completions`, {
      headers: {
        ...(khoa ? { Authorization: `Bearer ${khoa}` } : {}),
        ...headers,
      },
      body,
      han,
    });
    if (r.ok && !j?.error) {
      const c = j?.choices?.[0]?.message?.content;
      const text = Array.isArray(c) ? c.map((p) => p.text || '').join('') : String(c || '');
      if (!text.trim()) throw new LoiAi(`${ten} trả lời rỗng`, { doi_model: true });
      return {
        kq: kiemDu(tachJson(text), luocDo),
        model: String(j.model || model),
        co_anh: nAnh > 0,
      };
    }
    const m = String(
      j?.error?.message ||
        j?.error?.metadata?.raw ||
        j?.message ||
        (typeof j?.error === 'string' ? j.error : '') ||
        tho.slice(0, 300) ||
        r.status,
    );

    if (
      nAnh &&
      (r.status === 413 ||
        /request too large|tokens per minute|\bTPM\b|context length|maximum context|too many tokens|reduce (?:your|the)/i.test(
          m,
        ))
    ) {
      nAnh = nAnh > 2 ? 2 : nAnh - 1;
      continue;
    }
    if (r.status === 429 && !daCho) {
      const giay = giayCho(r, m);
      if (giay > 0 && giay <= 65) {
        daCho = true;
        await ngu(giay * 1000 + 800);
        continue;
      }
    }
    if (r.status === 429) {
      // Hết lượt lâu (vd "retry in 3600 seconds"): nghỉ đúng chừng đó, không gọi lại vô ích
      const giay = giayCho(r, m);
      if (giay > 65) {
        const e = loiKieuOpenAi(ten, r, m, model);
        e.nghi = Math.min(giay, 3600) * 1000;
        throw e;
      }
    }
    if ([400, 404, 415, 422].includes(r.status) || (r.ok && j?.error)) {
      // Model / hãng không nhận tham số nào thì bỏ tham số đó rồi gọi lại
      const thua = Object.keys(phu).find((k) => m.includes(k));
      if (thua) {
        delete phu[thua];
        continue;
      }
      if (
        cheDoJson &&
        /response_format|json_object|json mode|json_validate|failed_generation|failed to generate json/i.test(
          m,
        )
      ) {
        cheDoJson = false;
        continue;
      }
      if (nhiet && /temperature/i.test(m)) {
        nhiet = false;
        continue;
      }
      if (
        nAnh &&
        /image|vision|multimodal|multi-modal|modalit|must be a string|expected string|content.*string/i.test(
          m,
        )
      ) {
        // "tối đa N ảnh" thì bớt ảnh; còn lại là model không xem được ảnh
        nAnh =
          nAnh > 1 && /too many|at most|maximum|max(?:imum)? (?:of )?\d|up to \d|limit/i.test(m)
            ? nAnh > 3
              ? 3
              : 1
            : 0;
        continue;
      }
    }
    throw loiKieuOpenAi(ten, r.ok ? { status: 400 } : r, m, model);
  }
  throw new LoiAi(`${ten} không nhận yêu cầu`, { doi_model: true });
}

async function chatNhieu(o, ungVao) {
  const ung = [...new Set(ungVao.filter(Boolean))];
  if (!ung.length) throw new LoiAi(`${o.ten} chưa có model nào dùng được`);
  let loiCuoi;
  for (const model of ung.slice(0, 5)) {
    try {
      return await chatMot({ ...o, model });
    } catch (e) {
      loiCuoi = e;
      if (!(e instanceof LoiAi) || !e.doi_model || o.model_co_dinh) throw e;
    }
  }
  throw loiCuoi;
}

async function dsKieuOpenAi(ten, goc, khoa, headers = {}) {
  const { r, j, tho } = await goiJson(`${goc}/models`, {
    method: 'GET',
    headers: {
      ...(khoa ? { Authorization: `Bearer ${khoa}` } : {}),
      ...headers,
    },
    han: 25000,
  });
  if (!r.ok) throw loiKieuOpenAi(ten, r, String(j?.error?.message || tho.slice(0, 200)), '');
  return Array.isArray(j?.data) ? j.data : Array.isArray(j) ? j : [];
}

// Groq (khóa miễn phí ở console.groq.com/keys): rất nhanh. Model xem được ảnh đứng trước, không có thì dùng model chữ.
// Danh sách model của Groq không ghi model nào xem được ảnh nên phải nhận theo tên.

const GROQ = process.env.LDH_THU_GROQ || 'https://api.groq.com/openai/v1';
const GROQ_ANH = [
  /qwen3\.[5-9]|qwen[4-9]/i,
  /llama-4.*maverick/i,
  /llama-4.*scout/i,
  /vision/i,
  /llava/i,
  /pixtral/i,
  /qwen.*vl/i,
  /muse/i,
];
const GROQ_CHU = [
  /gpt-oss-120b/i,
  /kimi/i,
  /llama-3\.3-70b/i,
  /qwen/i,
  /llama.*70b/i,
  /gpt-oss/i,
  /gemma/i,
  /llama/i,
];
// Tắt / giảm phần "suy nghĩ" cho nhanh và đỡ tốn hạn mức (model không nhận tham số này thì chatMot tự bỏ)
const themGroq = (model) =>
  /qwen/i.test(model)
    ? { reasoning_effort: 'none' }
    : /gpt-oss/i.test(model)
      ? { reasoning_effort: 'low' }
      : {};
async function dsGroq(khoa) {
  return nhoDs('groq' + khoa, async () => {
    const tat = (await dsKieuOpenAi('Groq', GROQ, khoa))
      .filter((m) => m.active !== false)
      .map((m) => String(m.id))
      .filter((id) => !/whisper|tts|guard|embed|playai|orpheus|compound|safeguard|allam/i.test(id));
    const anh = xepTheo(
      tat.filter((id) => GROQ_ANH.some((re) => re.test(id))),
      GROQ_ANH,
    );
    const chu = xepTheo(
      tat.filter((id) => !anh.includes(id)),
      GROQ_CHU,
    );
    return { anh, chu };
  });
}
export async function groq({ khoa, model, heThong, chu, anh = [], luocDo }) {
  if (!khoa) throw new LoiAi('chưa nhập khóa Groq');
  const o = {
    ten: 'Groq',
    goc: GROQ,
    khoa,
    heThong,
    chu,
    anh,
    luocDo,
    headers: {},
    soAnh: 2,
    them: themGroq,
    model_co_dinh: Boolean(model),
  };
  if (model) return chatNhieu(o, [model]);
  const ds = await dsGroq(khoa);
  return chatNhieu(
    o,
    anh.length
      ? [...ds.anh.slice(0, 2), ...ds.chu.slice(0, 2)]
      : [...ds.chu.slice(0, 3), ...ds.anh.slice(0, 1)],
  );
}

// Groq cũng nghe được tiếng Việt miễn phí (whisper): dùng khi máy khách không cài bộ nghe
export async function ngheGroq(khoa, fileMp3) {
  let loiCuoi;
  for (const model of ['whisper-large-v3-turbo', 'whisper-large-v3']) {
    const fd = new FormData();
    fd.append('file', await fs.openAsBlob(fileMp3, { type: 'audio/mpeg' }), 'am.mp3');
    fd.append('model', model);
    fd.append('language', 'vi');
    fd.append('response_format', 'json');
    fd.append('temperature', '0');
    let r;
    try {
      r = await fetch(`${GROQ}/audio/transcriptions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${khoa}` },
        body: fd,
        signal: AbortSignal.timeout(150000),
      });
    } catch {
      throw new LoiAi('không kết nối được Groq để nghe lời nói');
    }
    const j = await r.json().catch(() => ({}));
    if (r.ok)
      return String(j.text || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 6000);
    loiCuoi = loiKieuOpenAi('Groq', r, String(j?.error?.message || r.status), model);
    if (r.status !== 404) break;
  }
  throw loiCuoi;
}

// OpenRouter (khóa miễn phí ở openrouter.ai/keys): gom nhiều model, có nhóm model miễn phí (giá 0).
// Tự chọn model miễn phí xem được ảnh; "openrouter/free" là bộ tự chọn của chính OpenRouter (lấy 1 model miễn phí hợp yêu cầu).
const OPENROUTER = process.env.LDH_THU_OPENROUTER || 'https://openrouter.ai/api/v1';
const OR_TU_CHON = 'openrouter/free';
const OR_UU_TIEN = [
  /gemma-4/i,
  /gemini/i,
  /gemma-3-27b/i,
  /qwen3/i,
  /nemotron.*vl/i,
  /llama-4/i,
  /mistral-small/i,
  /gemma/i,
  /gpt-oss/i,
  /qwen/i,
  /deepseek/i,
  /llama/i,
];
async function dsOpenRouter(khoa) {
  return nhoDs('openrouter' + khoa, async () => {
    const tat = (await dsKieuOpenAi('OpenRouter', OPENROUTER, khoa)).filter((m) => {
      const g = m.pricing || {};
      const ra = m.architecture?.output_modalities;
      return (
        String(m.id) !== OR_TU_CHON &&
        (String(m.id).endsWith(':free') ||
          (Number(g.prompt) === 0 && Number(g.completion) === 0)) &&
        (!ra || ra.includes('text')) &&
        !/guard|embed/i.test(m.id)
      );
    });
    const coAnh = (m) =>
      (m.architecture?.input_modalities || []).includes('image') ||
      /image/i.test(m.architecture?.modality || '');
    const theoDai = (a, b) => (b.context_length || 0) - (a.context_length || 0);
    const xep = (ds) =>
      xepTheo([...ds].sort(theoDai), OR_UU_TIEN, (m) => m.id).map((m) => String(m.id));
    return { anh: xep(tat.filter(coAnh)), chu: xep(tat) };
  });
}
export async function openrouter({ khoa, model, heThong, chu, anh = [], luocDo }) {
  if (!khoa) throw new LoiAi('chưa nhập khóa OpenRouter');
  const o = {
    ten: 'OpenRouter',
    goc: OPENROUTER,
    khoa,
    heThong,
    chu,
    anh,
    luocDo,
    soAnh: 4,
    model_co_dinh: Boolean(model),
    headers: { 'X-Title': 'LUU DINH HUNG' },
  };
  if (model) return chatNhieu(o, [model]);
  let ds = { anh: [], chu: [] };
  try {
    ds = await dsOpenRouter(khoa);
  } catch (e) {
    if (e.sai_khoa) throw e;
  }
  const ung = anh.length ? ds.anh : ds.chu;
  return chatNhieu(o, [
    ung[0],
    OR_TU_CHON,
    ung[1],
    ung[2],
    anh.length ? ds.chu.find((x) => !ds.anh.includes(x)) : '',
  ]);
}

// Cerebras (cloud.cerebras.ai, khóa miễn phí không cần thẻ): rất nhanh, hạn mức theo ngày rộng; chỉ đọc chữ (không xem hình)
// nên dựa vào lời nói, tên file, ghi chú.
const CEREBRAS = process.env.LDH_THU_CEREBRAS || 'https://api.cerebras.ai/v1';
const CB_UU_TIEN = [
  /gpt-oss-120b/i,
  /qwen-3-235b/i,
  /qwen/i,
  /llama-4/i,
  /llama-3\.3-70b/i,
  /gpt-oss/i,
  /llama/i,
];
export async function cerebras({ khoa, model, heThong, chu, anh = [], luocDo }) {
  if (!khoa) throw new LoiAi('chưa nhập khóa Cerebras');
  const o = {
    ten: 'Cerebras',
    goc: CEREBRAS,
    khoa,
    heThong,
    chu,
    anh,
    luocDo,
    headers: {},
    soAnh: 0,
    model_co_dinh: Boolean(model),
    them: (m) => (/gpt-oss/i.test(m) ? { reasoning_effort: 'low' } : {}),
  };
  if (model) return chatNhieu(o, [model]);
  const ds = await nhoDs('cerebras' + khoa, async () =>
    xepTheo(
      (await dsKieuOpenAi('Cerebras', CEREBRAS, khoa)).map((m) => String(m.id)),
      CB_UU_TIEN,
    ),
  );
  return chatNhieu(o, ds.slice(0, 3));
}

// Mistral (console.mistral.ai, gói Experiment miễn phí, cần xác minh số điện thoại): viết tiếng Việt khá, model small / medium xem được hình
const MISTRAL = process.env.LDH_THU_MISTRAL || 'https://api.mistral.ai/v1';
const MI_UU_TIEN = [
  /^mistral-medium-latest$/i,
  /^mistral-small-latest$/i,
  /mistral-medium/i,
  /mistral-small/i,
  /pixtral-large/i,
  /mistral-large/i,
  /pixtral/i,
];
async function dsMistral(khoa) {
  return nhoDs('mistral' + khoa, async () => {
    const tat = (await dsKieuOpenAi('Mistral', MISTRAL, khoa)).filter(
      (m) =>
        m.capabilities?.completion_chat !== false &&
        !/embed|moderation|ocr|codestral|devstral|voxtral|transcribe/i.test(m.id),
    );
    const xep = (ds) =>
      xepTheo(
        ds.map((m) => String(m.id)),
        MI_UU_TIEN,
      );
    return {
      anh: xep(tat.filter((m) => m.capabilities?.vision)),
      chu: xep(tat),
    };
  });
}
export async function mistral({ khoa, model, heThong, chu, anh = [], luocDo }) {
  if (!khoa) throw new LoiAi('chưa nhập khóa Mistral');
  const o = {
    ten: 'Mistral',
    goc: MISTRAL,
    khoa,
    heThong,
    chu,
    anh,
    luocDo,
    headers: {},
    soAnh: 4,
    model_co_dinh: Boolean(model),
  };
  if (model) return chatNhieu(o, [model]);
  let ds = { anh: [], chu: [] };
  try {
    ds = await dsMistral(khoa);
  } catch (e) {
    if (e.sai_khoa) throw e;
  }
  const ung = anh.length ? ds.anh : ds.chu;
  return chatNhieu(o, [...ung.slice(0, 2), 'mistral-small-latest', 'mistral-medium-latest']);
}

// GitHub Models (github.com/marketplace/models, dùng mã truy cập GitHub có quyền models:read, miễn phí có giới hạn mỗi ngày)
const GITHUB = process.env.LDH_THU_GITHUB || 'https://models.github.ai/inference';
const GH_MODEL = [
  'openai/gpt-4.1-mini',
  'openai/gpt-4o-mini',
  'meta/llama-4-scout-17b-16e-instruct',
  'openai/gpt-4.1',
];
export async function github({ khoa, model, heThong, chu, anh = [], luocDo }) {
  if (!khoa) throw new LoiAi('chưa nhập mã GitHub');
  const o = {
    ten: 'GitHub Models',
    goc: GITHUB,
    khoa,
    heThong,
    chu,
    anh,
    luocDo,
    headers: { 'X-GitHub-Api-Version': '2022-11-28' },
    soAnh: 2,
    model_co_dinh: Boolean(model),
  };
  return chatNhieu(o, model ? [model] : GH_MODEL);
}

// AI miễn phí KHÔNG cần khóa (Pollinations): đường cuối cùng để máy chưa nhập khóa nào vẫn có AI viết.
// Giới hạn của gói không khóa: 1 câu trả lời / 45 giây / IP, tối đa ~16.000 ký tự, không gửi được hình (chỉ đọc lời nói, tên file, ghi chú).
const MIEN_PHI = process.env.LDH_THU_MIEN_PHI || 'https://text.pollinations.ai/openai';
const LLM7 = process.env.LDH_THU_LLM7 || 'https://api.llm7.io/v1'; // llm7.io: không cần khóa, hạn mức token theo IP (hết thì báo retry_after)
const mpNha = {}; // trạng thái từng nhà cung cấp: { nghi, loi, luc, tot }
let mpHang = Promise.resolve();

// Nhà cung cấp đổi / gỡ model thì sửa tệp này trên máy chủ, mọi máy hết lỗi ngay. Đọc lại mỗi 30 phút.
let chMp = null;
let chMpLuc = 0;
async function cauHinhMienPhi() {
  if (chMp && Date.now() - chMpLuc < 30 * PHUT) return chMp;
  chMpLuc = Date.now();
  try {
    const goc = (process.env.LDH_RULES_URL || '').replace(/\/+$/, '');
    if (!goc) return (chMp = { goc: '', model: [] });
    const { r, j } = await goiJson(`${goc}/bo-chon.json?t=${Date.now()}`, {
      method: 'GET',
      han: 8000,
    });
    const c = r.ok && j?.ai_mien_phi ? j.ai_mien_phi : {};
    chMp = {
      goc: /^https:\/\//.test(c.goc || '') ? String(c.goc) : '',
      model: Array.isArray(c.model) ? c.model.map(String).slice(0, 8) : [],
    };
  } catch {
    chMp = { goc: '', model: [] };
  }
  return chMp;
}
// Model nhà cung cấp đang mở cho khách không khóa (gói "anonymous")
let dsMpLuc = 0;
let dsMp = [];
async function modelMienPhiDangCo() {
  if (dsMp.length && Date.now() - dsMpLuc < 30 * PHUT) return dsMp;
  dsMpLuc = Date.now();
  try {
    const { r, j } = await goiJson('https://text.pollinations.ai/models', {
      method: 'GET',
      han: 8000,
    });
    if (r.ok && Array.isArray(j))
      dsMp = j
        .filter((m) => !m.tier || /anonymous/i.test(m.tier))
        .map((m) => String(m.name || ''))
        .filter(Boolean)
        .slice(0, 4);
  } catch {
    /* giữ danh sách cũ */
  }
  return dsMp;
}
export function mienPhi({ heThong, chu, luocDo }) {
  // Xếp hàng: mỗi lần gọi cách nhau ít nhất 46 giây
  const lam = mpHang.then(async () => {
    const cauHinh = await cauHinhMienPhi();
    const chuCat = String(chu).slice(0, 7000);
    const goiNha = async (n, dsModel) => {
      const o = {
        ten: n.ten,
        goc: n.goc,
        khoa: '',
        heThong,
        chu: chuCat,
        anh: [],
        luocDo,
        headers: {},
        soAnh: 0,
        model_co_dinh: true,
      };
      let loiCuoi;
      for (const model of [...new Set(dsModel.filter(Boolean))].slice(0, 5)) {
        try {
          const kq = await chatMot({ ...o, model });
          n.tot = model;
          return kq;
        } catch (e) {
          loiCuoi = e;
          if (
            !(e instanceof LoiAi) ||
            !(
              e.doi_model ||
              e.het_luot ||
              /invalid model|alias|model.*not found|\b400\b|402|free limit/i.test(e.message)
            )
          )
            throw e;
          if (e.het_luot || /402|free limit/i.test(e.message)) break; // hết lượt: model khác của cùng nhà cũng vậy
        }
      }
      throw loiCuoi || new LoiAi(`${n.ten} không trả lời`);
    };
    // Nhiều nhà cung cấp không cần khóa, thử lần lượt; nhà nào hỏng / hết lượt thì cho nghỉ rồi sang nhà kế (không chờ vô ích).
    // 15/12/2026: Pollinations hỏng phía họ (model anonymous trỏ tới model đã gỡ, báo "Invalid model") nên không còn là đường duy nhất.

    const nha = [];
    if (cauHinh.goc)
      nha.push({
        ten: 'AI miễn phí (LDH)',
        goc: cauHinh.goc,
        model: cauHinh.model.length ? cauHinh.model : ['openai-fast'],
        gian: 0,
      });
    nha.push({
      ten: 'LLM7',
      goc: LLM7,
      model: ['gpt-oss:20b', 'gemma4:31b', 'mistral-Nemo-Instruct-2407', 'minimax-m2.7', 'default'],
      gian: 0,
    });
    nha.push({ ten: 'Pollinations', goc: MIEN_PHI, model: null, gian: 46000 });
    let loiCuoi;
    const loiNha = [];
    for (const n of nha) {
      const st = (mpNha[n.ten] ||= {});
      if (st.nghi > Date.now()) {
        loiNha.push(`${n.ten}: đang nghỉ (${st.loi})`);
        continue;
      }
      try {
        if (n.gian) {
          const cho = (st.luc || 0) + n.gian - Date.now();
          if (cho > 0) await ngu(cho);
        }
        const ds = n.model || [
          st.tot,
          ...cauHinh.model,
          ...(await modelMienPhiDangCo()),
          'openai-fast',
        ];
        try {
          const kq = await goiNha({ ...n, tot: '' }, [st.tot, ...ds]);
          st.nghi = 0;
          return kq;
        } finally {
          st.luc = Date.now();
        }
      } catch (e) {
        loiCuoi = e;
        const nghi =
          e.nghi || (/invalid model|alias|\b400\b|\b404\b/i.test(e.message) ? 30 * PHUT : 5 * PHUT);
        st.nghi = Date.now() + Math.min(nghi, 60 * PHUT);
        st.loi = String(e.message).slice(0, 120);
        loiNha.push(`${n.ten}: ${st.loi}`);
        console.log(`[ai] AI miễn phí ${n.ten} không dùng được: ${st.loi}`);
      }
    }
    const tong = new LoiAi(
      `AI miễn phí chưa dùng được (${loiNha.join(' · ') || loiCuoi?.message || 'không rõ'})`,
      { nghi: 10 * PHUT },
    );
    throw tong;
  });
  mpHang = lam.catch(() => {});
  return lam;
}

// Ollama (ollama.com): AI chạy ngay trên máy khách, miễn phí hẳn, không cần mạng, máy phải đủ khỏe
const OLLAMA_ANH = [
  /gemma4/i,
  /qwen3\.[5-9]/i,
  /llama4/i,
  /gemma3/i,
  /qwen.*vl/i,
  /llama3\.2-vision/i,
  /minicpm/i,
  /llava/i,
  /vision/i,
  /moondream/i,
  /mistral-small3/i,
];
const OLLAMA_CHU = [
  /gemma4/i,
  /qwen3/i,
  /gpt-oss/i,
  /gemma3/i,
  /llama4/i,
  /llama3\.3/i,
  /mistral/i,
  /deepseek/i,
  /phi/i,
  /llama/i,
];
export async function dsOllama(goc) {
  const { r, j } = await goiJson(`${goc.replace(/\/+$/, '')}/api/tags`, {
    method: 'GET',
    han: 6000,
  });
  if (!r.ok) throw new LoiAi('Ollama không trả lời');
  return (j?.models || [])
    .map((m) => String(m.name || m.model))
    .filter((n) => n && !/embed|bge-|minilm|rerank/i.test(n));
}
// Model nào của Ollama xem được ảnh: hỏi từng model (capabilities có "vision"); hỏi không được thì đoán theo tên
async function ollamaXemAnh(g, ten) {
  try {
    const { r, j } = await goiJson(`${g}/api/show`, {
      body: { model: ten },
      han: 6000,
    });
    if (r.ok && Array.isArray(j?.capabilities)) return j.capabilities.includes('vision');
  } catch {
    /* đoán theo tên */
  }
  return OLLAMA_ANH.some((re) => re.test(ten));
}
export async function ollama({ goc, model, heThong, chu, anh = [], luocDo }) {
  const g = (goc || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  let ung = model ? [model] : [];
  if (!ung.length) {
    let tat;
    try {
      tat = await dsOllama(g);
    } catch {
      throw new LoiAi('không thấy Ollama đang chạy trên máy (cài ở ollama.com rồi mở lên)', {
        nghi: 2 * PHUT,
      });
    }
    if (!tat.length)
      throw new LoiAi('Ollama chưa tải model nào (mở Ollama, tải 1 model xem được ảnh, vd gemma)');
    if (anh.length) {
      const xet = xepTheo(tat, OLLAMA_ANH).slice(0, 8);
      const co = await Promise.all(xet.map((t) => ollamaXemAnh(g, t)));
      ung = [...xet.filter((_, i) => co[i]), ...xepTheo(tat, OLLAMA_CHU)];
    } else ung = xepTheo(tat, OLLAMA_CHU);
  }
  return chatNhieu(
    {
      ten: 'Ollama',
      goc: g + '/v1',
      khoa: '',
      heThong,
      chu,
      anh,
      luocDo,
      soAnh: 4,
      headers: {},
      model_co_dinh: Boolean(model),
      han: 10 * PHUT,
    },
    ung,
  );
}

// Dịch vụ bất kỳ nói chuyện kiểu OpenAI (OpenAI, DeepSeek, Mistral, Cerebras, Cloudflare, LM Studio...)
export async function tuyChon({ goc, khoa, model, heThong, chu, anh = [], luocDo }) {
  if (!goc || !model) throw new LoiAi('AI tùy chọn chưa điền đủ địa chỉ và tên model');
  return chatNhieu(
    {
      ten: 'AI tùy chọn',
      goc: goc.replace(/\/+$/, ''),
      khoa,
      heThong,
      chu,
      anh,
      luocDo,
      soAnh: 4,
      headers: {},
      model_co_dinh: true,
    },
    [model],
  );
}
