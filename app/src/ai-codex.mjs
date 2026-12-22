// ChatGPT trên máy khách qua Codex (gói ChatGPT khách đã đăng nhập sẵn, không tốn thêm tiền, không cần khóa).
// Làm giống LDH STUDIO (lib/ai-chatgpt.mjs): `codex exec` chạy ngay trên máy, lời nhắc qua stdin, ảnh bằng -i, mẫu kết quả bằng --output-schema.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { caiDat } from './config.mjs';
import { LoiAi } from './ai-providers.mjs';

const PHUT = 60 * 1000;
const thuMucCodex = () => process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
const tepDangNhap = () => path.join(thuMucCodex(), 'auth.json');

export function timCodex() {
  const home = os.homedir();
  const win = process.platform === 'win32';
  const ds = [];
  const tay = caiDat().ai?.duong_dan_codex;
  if (tay) ds.push(String(tay));
  if (win)
    ds.push(
      path.join(
        process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'),
        'Programs',
        'OpenAI',
        'Codex',
        'bin',
        'codex.exe',
      ),
    );
  else
    ds.push(
      path.join(home, '.local', 'bin', 'codex'),
      path.join(home, '.codex', 'bin', 'codex'),
      '/opt/homebrew/bin/codex',
      '/usr/local/bin/codex',
    );
  for (const d of (process.env.PATH || '').split(path.delimiter))
    if (d)
      ds.push(
        ...(win ? [path.join(d, 'codex.exe'), path.join(d, 'codex.cmd')] : [path.join(d, 'codex')]),
      );
  if (win)
    ds.push(
      path.join(process.env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'npm', 'codex.cmd'),
    );
  return (
    ds.find((p) => {
      try {
        return fs.statSync(p).isFile();
      } catch {
        return false;
      }
    }) || null
  );
}

function chay(cli, args, { input = '', timeout = 30000, cwd } = {}) {
  const vo = /\.(cmd|bat)$/i.test(cli);
  const boc = (a) => (/[\s&()^|<>]/.test(a) ? `"${a}"` : a);
  const r = spawnSync(vo ? boc(cli) : cli, vo ? args.map(boc) : args, {
    input,
    encoding: 'utf8',
    timeout,
    cwd,
    windowsHide: true,
    shell: vo,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: '1' },
  });
  return {
    code: r.status,
    out: r.stdout || '',
    err: r.stderr || '',
    loi: r.error || null,
  };
}

// Dấu "đăng nhập hết hạn": `codex login status` chỉ đọc file trên máy nên vẫn báo đã đăng nhập khi mã làm mới đã chết, tới `codex exec` mới báo 401
const dauHetHan = (cli) =>
  path.join(
    os.tmpdir(),
    `ldhup-codex-het-han-${crypto.createHash('md5').update(String(cli)).digest('hex').slice(0, 12)}.json`,
  );
function hetHan(cli) {
  let d;
  try {
    d = JSON.parse(fs.readFileSync(dauHetHan(cli), 'utf8'));
  } catch {
    return false;
  }
  let m = 0;
  try {
    m = fs.statSync(tepDangNhap()).mtimeMs;
  } catch {
    /* chưa có file */
  }
  return !(m > (+d.luc || 0));
}
function ghiHetHan(cli, co) {
  try {
    if (co) fs.writeFileSync(dauHetHan(cli), JSON.stringify({ luc: Date.now() }));
    else if (fs.existsSync(dauHetHan(cli))) fs.unlinkSync(dauHetHan(cli));
  } catch {
    /* bỏ qua */
  }
}

// Chỉ email + tên gói từ phần công khai của file đăng nhập, không trả mã nào ra ngoài
export function taiKhoan() {
  try {
    const a = JSON.parse(fs.readFileSync(tepDangNhap(), 'utf8'));
    const t = a?.tokens?.id_token;
    if (!t) return {};
    const c = JSON.parse(Buffer.from(String(t).split('.')[1] || '', 'base64url').toString('utf8'));
    return {
      email: String(c.email || '').slice(0, 120),
      goi: String(c['https://api.openai.com/auth']?.chatgpt_plan_type || '').slice(0, 30),
    };
  } catch {
    return {};
  }
}

// Đã cài chưa, đã đăng nhập chưa (kiểm nhanh bằng file, không chạy lệnh: gọi được nhiều lần)
export function trangThai() {
  const cli = timCodex();
  if (!cli) return { co: false, dang_nhap: false };
  let coFile = false;
  try {
    coFile = fs.statSync(tepDangNhap()).size > 20;
  } catch {
    /* chưa đăng nhập */
  }
  const hh = coFile && hetHan(cli);
  return {
    co: true,
    cli,
    dang_nhap: coFile && !hh,
    het_han: hh,
    ...(coFile ? taiKhoan() : {}),
  };
}
export const sanCo = () => trangThai().dang_nhap;

// ---- mẫu JSON dạng strict (Codex / OpenAI): mọi object additionalProperties false, required đủ mọi khóa; khóa không bắt buộc thì cho thêm null ----
const GIU = new Set([
  'type',
  'description',
  'const',
  'pattern',
  'format',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minItems',
  'maxItems',
]);
function coNull(s) {
  if (!s || typeof s !== 'object') return s;
  if (s.anyOf) return { ...s, anyOf: [...s.anyOf, { type: 'null' }] };
  if (s.$ref || !s.type) return { anyOf: [s, { type: 'null' }] };
  const o = {
    ...s,
    type: [...new Set([...(Array.isArray(s.type) ? s.type : [s.type]), 'null'])],
  };
  if (Array.isArray(o.enum) && !o.enum.includes(null)) o.enum = [...o.enum, null];
  return o;
}
export function mauStrict(n) {
  if (Array.isArray(n)) return n.map(mauStrict);
  if (!n || typeof n !== 'object') return n;
  const o = {};
  const map = (v) => Object.fromEntries(Object.entries(v || {}).map(([a, b]) => [a, mauStrict(b)]));
  for (const [k, v] of Object.entries(n)) {
    if (k === 'properties') o.properties = map(v);
    else if (k === 'items') o.items = mauStrict(Array.isArray(v) ? v[0] : v);
    else if (k === 'anyOf' || k === 'oneOf') o.anyOf = (Array.isArray(v) ? v : []).map(mauStrict);
    else if (k === '$defs' || k === 'definitions') o.$defs = map(v);
    else if (k === '$ref') o.$ref = String(v).replace('#/definitions/', '#/$defs/');
    else if (k === 'enum') {
      const e = [...new Set(Array.isArray(v) ? v : [])];
      if (e.length) o.enum = e;
    } else if (GIU.has(k)) o[k] = v;
  }
  const dai = [
    n.minLength ? `ít nhất ${n.minLength}` : '',
    n.maxLength ? `tối đa ${n.maxLength}` : '',
  ]
    .filter(Boolean)
    .join(', ');
  if (dai) o.description = `${o.description ? o.description + ' ' : ''}(${dai} ký tự)`;
  const t = Array.isArray(o.type) ? o.type : [o.type];
  if (o.properties || t.includes('object')) {
    const p = o.properties || {};
    const can = new Set(Array.isArray(n.required) ? n.required : []);
    for (const k of Object.keys(p)) if (!can.has(k)) p[k] = coNull(p[k]);
    Object.assign(o, {
      type: o.type || 'object',
      properties: p,
      required: Object.keys(p),
      additionalProperties: false,
    });
  }
  return o;
}
// Kết quả về → đúng mẫu gốc: bỏ null ở khóa không bắt buộc, cắt chữ dài quá maxLength
function donDep(v, n) {
  if (!n || typeof n !== 'object' || v == null) return v;
  if (Array.isArray(v)) {
    const it = Array.isArray(n.items) ? n.items[0] : n.items;
    return v.map((x) => donDep(x, it));
  }
  if (typeof v === 'string')
    return n.maxLength && v.length > n.maxLength ? v.slice(0, n.maxLength) : v;
  if (typeof v === 'object' && n.properties) {
    const can = new Set(Array.isArray(n.required) ? n.required : []);
    for (const k of Object.keys(v)) {
      if (v[k] === null && !can.has(k)) delete v[k];
      else if (n.properties[k]) v[k] = donDep(v[k], n.properties[k]);
    }
  }
  return v;
}

function loiCodex(chu, r) {
  const t = String(chu || '').slice(-3000);
  if (r?.loi && /ENOENT/.test(String(r.loi.code || r.loi.message)))
    return new LoiAi('ChatGPT (Codex) chưa cài trên máy này', {
      nghi: 30 * PHUT,
    });
  if (r?.loi && /ETIMEDOUT/.test(String(r.loi.code || r.loi.message)))
    return new LoiAi('ChatGPT trả lời quá lâu', { nghi: 2 * PHUT });
  if (
    /usage limit|limit (reached|exceeded)|hit your (usage )?limit|rate.?limit|too many requests|\b429\b|quota/i.test(
      t,
    )
  )
    return new LoiAi('Gói ChatGPT trên máy đã hết lượt dùng lúc này', {
      nghi: 30 * PHUT,
    });
  if (
    /not (logged|signed) in|please (log|sign) ?in|codex login|unauthori[sz]ed|\b401\b|token (has )?(expired|been revoked|revoked|invalid)|re-?authenticate|refresh token|could not be refreshed|(sign|log) ?in again/i.test(
      t,
    )
  )
    return new LoiAi('ChatGPT trên máy chưa đăng nhập hoặc đã hết hạn đăng nhập', {
      nghi: 60 * PHUT,
      dang_nhap: true,
    });
  if (/model[^\n]*(not (supported|available|found)|does not exist|unavailable)/i.test(t))
    return new LoiAi('Gói ChatGPT này chưa dùng được Codex trên máy tính', {
      nghi: 6 * 60 * PHUT,
    });
  if (
    /ENOTFOUND|ECONN|EAI_AGAIN|network|fetch failed|stream disconnected|timed? ?out|connection/i.test(
      t,
    )
  )
    return new LoiAi('Không kết nối được ChatGPT', { nghi: 2 * PHUT });
  return new LoiAi(
    'ChatGPT trên máy báo lỗi: ' +
      (t.split(/\r?\n/).filter(Boolean).slice(-2).join(' · ').slice(0, 200) || 'không rõ'),
  );
}
const docSuKien = (out) =>
  String(out || '')
    .split(/\r?\n/)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
const chuSuKien = (ev) =>
  [
    ev.message,
    ev.error && (ev.error.message || ev.error),
    ev.item?.type === 'error' && ev.item.message,
  ]
    .filter((x) => typeof x === 'string')
    .join(' ');

// Hỏi ChatGPT trên máy 1 câu, nhận JSON đúng lược đồ. anh: danh sách đường dẫn ảnh (khung hình video)
export async function hoi({ heThong, chu, anh = [], luocDo, thoiGian = 7 * PHUT }) {
  const cli = timCodex();
  if (!cli)
    throw new LoiAi('ChatGPT (Codex) chưa cài trên máy này', {
      nghi: 30 * PHUT,
    });
  const thuMuc = fs.mkdtempSync(path.join(os.tmpdir(), 'ldhup-codex-'));
  const tepMau = path.join(thuMuc, 'mau.json');
  const tepRa = path.join(thuMuc, 'ket-qua.json');
  const dsAnh = anh.filter((f) => f && fs.existsSync(f));
  try {
    fs.writeFileSync(tepMau, JSON.stringify(mauStrict(luocDo)));
    const args = [
      'exec',
      '--json',
      '--skip-git-repo-check',
      '--sandbox',
      'read-only',
      '--ephemeral',
      '--output-schema',
      tepMau,
      '-o',
      tepRa,
      '-C',
      thuMuc,
    ];
    for (const f of dsAnh) args.push('-i', f);
    const mo = caiDat().ai?.model_codex;
    if (mo) args.push('-m', mo);
    args.push('-'); // lời nhắc qua stdin: dài, nhét dòng lệnh sẽ vượt giới hạn Windows
    const nhac = [
      'Đây là việc của phần mềm đăng video LUU DINH HUNG, KHÔNG phải việc lập trình: không sửa file, không chạy lệnh; đọc hướng dẫn, yêu cầu và ảnh đính kèm rồi trả lời đúng mẫu JSON.',
      '=== HƯỚNG DẪN ===',
      String(heThong || ''),
      dsAnh.length ? `=== ${dsAnh.length} ẢNH ĐÍNH KÈM (khung hình video, đúng thứ tự) ===` : '',
      '=== YÊU CẦU ===',
      String(chu || ''),
    ]
      .filter(Boolean)
      .join('\n\n');
    const r = chay(cli, args, {
      input: nhac,
      timeout: Math.max(120000, thoiGian),
      cwd: thuMuc,
    });
    const ev = docSuKien(r.out);
    const loiEv = ev
      .filter((e) => e.type === 'error' || e.type === 'turn.failed')
      .map(chuSuKien)
      .join(' ');
    let txt = '';
    try {
      txt = fs.readFileSync(tepRa, 'utf8');
    } catch {
      /* chưa có */
    }
    if (!txt) {
      const m = ev
        .filter((e) => e.type === 'item.completed' && e.item?.type === 'agent_message')
        .pop();
      txt = m ? String(m.item.text || '') : '';
    }
    if (r.loi || r.code !== 0 || !txt.trim()) {
      const e = loiCodex(`${loiEv}\n${r.err}\n${r.out.slice(-2000)}`, r);
      if (e.dang_nhap) ghiHetHan(cli, true);
      throw e;
    }
    ghiHetHan(cli, false);
    let kq = null;
    try {
      kq = JSON.parse(txt.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
    } catch {
      /* sai mẫu */
    }
    if (!kq || typeof kq !== 'object' || Array.isArray(kq))
      throw new LoiAi('ChatGPT trên máy không trả kết quả đúng mẫu');
    return donDep(kq, luocDo);
  } finally {
    fs.rmSync(thuMuc, { recursive: true, force: true });
  }
}
