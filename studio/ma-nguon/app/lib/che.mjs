/* 🙈 Che thông tin riêng tư theo yêu cầu khách: biển số xe, căn cước / giấy tờ, mã QR, số điện thoại, mặt người…
   1) che.py ghép khung hình (~1 giây / khung) thành tờ 8 ô có nhãn "#số  giây"
   2) Claude xem các tờ, khoanh từng thứ cần che (tọa độ trên tờ, mã vật giữ nguyên qua các ô)
   3) che.py bám theo vật giữa các khung đã khoanh (dòng quang học), tự dò thêm mã QR
   4) ffmpeg làm mờ / ô vuông / bôi đen đúng vùng suốt clip (vùng chạy theo vật bằng sendcmd)
   Ra file mới "<tên>-che<mã>.mp4|.jpg" trong media; file gốc giữ nguyên. */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawnSync } from 'child_process';

export const KIEU = { lam_mo: 'làm mờ', o_vuong: 'ô vuông', den: 'bôi đen' };
const ANH = /\.(jpe?g|png|webp|bmp)$/i;
const FPS = 15;              // bám vật 15 khung / giây
const TOI_DA_KHUNG = 120;    // tổng số khung gửi Claude (~15 tờ)

function chay(exe, args, opt = {}) {
  const r = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024, ...opt });
  if (r.status !== 0) {
    const e = (r.stderr || r.stdout || String(r.error || 'lỗi')).toString();
    if (/No module named '(cv2|numpy)'/.test(e)) throw new Error('Máy chưa có OpenCV để che: cài lại Dinh Hung Luu bản mới (CAI-DAT) rồi thử lại');
    throw new Error(e.trim().split('\n').slice(-3).join(' ').slice(0, 400));
  }
  return r.stdout;
}
const json = s => JSON.parse(String(s).trim().split('\n').pop());

const SYS = 'Bạn là người kiểm duyệt video của một studio dựng video bán hàng. Nhiệm vụ: tìm và khoanh chính xác vị trí những thông tin khách muốn che ' +
  '(biển số xe, căn cước / CMND / giấy tờ, thẻ ngân hàng, mã QR, số điện thoại, số tài khoản, địa chỉ, mặt người…) trên các tờ ảnh ghép khung hình. ' +
  'Tọa độ tính theo pixel của chính tờ ảnh đó. Khoanh ôm trọn vật: thà rộng hơn một chút còn hơn để lộ. Chỉ trả lời đúng mẫu JSON.';
const SCH = {
  type: 'object', additionalProperties: false, required: ['vung', 'khong_thay'],
  properties: {
    vung: {
      type: 'array', description: 'Mỗi phần tử = 1 vật cần che trên 1 ô',
      items: {
        type: 'object', additionalProperties: false, required: ['to', 'o', 'vat', 'muc', 'kieu', 'x1', 'y1', 'x2', 'y2'],
        properties: {
          to: { type: 'integer', description: 'Số tờ (1, 2, 3…)' },
          o: { type: 'integer', description: 'Số ô ghi trên nhãn (#…)' },
          vat: { type: 'string', description: 'Mã riêng của vật, giữ nguyên cho cùng 1 vật ở mọi ô (vd bien_so_1, cccd_1, qr_1)' },
          muc: { type: 'string', description: 'Thứ cần che, vd "biển số xe"' },
          kieu: { type: 'string', enum: Object.keys(KIEU), description: 'lam_mo = làm mờ (mặc định), o_vuong = ô vuông mosaic, den = bôi đen' },
          x1: { type: 'integer' }, y1: { type: 'integer' }, x2: { type: 'integer' }, y2: { type: 'integer' }
        }
      }
    },
    khong_thay: { type: 'string', description: 'Thứ khách muốn che nhưng không thấy trong khung hình nào (bỏ trống nếu thấy đủ)' }
  }
};

/* Làm 1 file video mới: mỗi vệt vật được chia khúc ≤ 3 giây, mỗi khúc = 1 miếng che kích thước cố định chạy theo vật. */
function renderVideo(ffmpeg, src, out, tracks, W, H, dir) {
  const ev = v => Math.max(0, Math.round(v / 2) * 2);
  const EW = ev(W), EH = ev(H);
  const pieces = [];
  for (const tr of tracks) {
    let cur = [];
    const xong = () => { if (cur.length) pieces.push({ kieu: KIEU[tr.kieu] ? tr.kieu : 'lam_mo', s: cur }); cur = []; };
    for (const p of tr.s) { if (cur.length && (p[0] - cur[cur.length - 1][0] > 0.25 || p[0] - cur[0][0] > 3)) xong(); cur.push(p); }
    xong();
  }
  if (!pieces.length) return false;
  for (const pc of pieces) {
    const bx = pc.s.map(([t, x1, y1, x2, y2]) => {
      const bw = (x2 - x1) * W, bh = (y2 - y1) * H;
      // nới ra một chút cho chắc kín (Claude khoanh ôm ~98-100% vật, bám lệch ~10 px)
      return { t, cx: (x1 + x2) / 2 * W, cy: (y1 + y2) / 2 * H, w: bw + 2 * (10 + bw * 0.12), h: bh + 2 * (10 + bh * 0.15) };
    });
    pc.PW = Math.min(EW, Math.max(4, ev(Math.max(...bx.map(b => b.w)) + 1)));
    pc.PH = Math.min(EH, Math.max(4, ev(Math.max(...bx.map(b => b.h)) + 1)));
    pc.pos = bx.map(b => ({ t: b.t, x: Math.min(EW - pc.PW, ev(b.cx - pc.PW / 2)), y: Math.min(EH - pc.PH, ev(b.cy - pc.PH / 2)) }));
    pc.a = Math.max(0, bx[0].t - 0.6 / FPS); pc.b = bx[bx.length - 1].t + 0.6 / FPS;   // mỗi mẫu bám giữ ±nửa khung
  }
  const kieus = [...new Set(pieces.map(p => p.kieu))];
  const blk = Math.max(8, Math.round(Math.min(W, H) / 40));
  const lop = {
    lam_mo: `scale=${Math.max(2, ev(W / 16))}:${Math.max(2, ev(H / 16))}:flags=area,gblur=sigma=2,scale=${W}:${H}:flags=bilinear`,
    o_vuong: `scale=${Math.max(2, Math.round(W / blk))}:${Math.max(2, Math.round(H / blk))}:flags=area,scale=${W}:${H}:flags=neighbor`,
    den: 'drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill'
  };
  const g = [`[0:v]sendcmd=f=cmd.txt,split=${1 + kieus.length}[base]${kieus.map((_, i) => `[l${i}]`).join('')}`];
  kieus.forEach((k, i) => {
    const ids = pieces.map((p, j) => p.kieu === k ? j : -1).filter(j => j >= 0);
    g.push(`[l${i}]${lop[k]}${ids.length > 1 ? `,split=${ids.length}` : ''}${ids.map(j => `[c${j}]`).join('')}`);
  });
  pieces.forEach((p, j) => g.push(`[c${j}]crop@k${j}=w=${p.PW}:h=${p.PH}:x=${p.pos[0].x}:y=${p.pos[0].y}[p${j}]`));
  let last = 'base';
  pieces.forEach((p, j) => {
    const o = j === pieces.length - 1 ? 'vout' : `v${j}`;
    g.push(`[${last}][p${j}]overlay@o${j}=x=${p.pos[0].x}:y=${p.pos[0].y}:enable='between(t,${p.a.toFixed(3)},${p.b.toFixed(3)})'[${o}]`);
    last = o;
  });
  // lệnh dời miếng che theo thời gian: "giây crop@k0 x .., crop@k0 y .., overlay@o0 x .., overlay@o0 y ..;"
  const byT = new Map();
  pieces.forEach((p, j) => p.pos.forEach(({ t, x, y }) => {
    const k = t.toFixed(3);
    if (!byT.has(k)) byT.set(k, []);
    byT.get(k).push(`crop@k${j} x ${x}, crop@k${j} y ${y}, overlay@o${j} x ${x}, overlay@o${j} y ${y}`);
  }));
  fs.writeFileSync(path.join(dir, 'cmd.txt'), [...byT.entries()].sort((a, b) => a[0] - b[0]).map(([t, c]) => `${t} ${c.join(', ')};`).join('\n'));
  fs.writeFileSync(path.join(dir, 'fc.txt'), g.join(';\n'));
  const tmp = out.replace(/(\.\w+)$/, '.tmp$1');
  try {
    chay(ffmpeg, ['-hide_banner', '-v', 'error', '-y', '-i', src, '-/filter_complex', 'fc.txt', '-map', '[vout]', '-map', '0:a:0?',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p', '-fps_mode', 'passthrough',
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', tmp], { cwd: dir });
    fs.renameSync(tmp, out);
  } finally { fs.rmSync(tmp, { force: true }); }
  return pieces.length;
}

function tenMoi(src, data) {
  const h = crypto.createHash('md5').update(path.basename(src) + fs.statSync(src).size + JSON.stringify(data)).digest('hex').slice(0, 6);
  const base = path.basename(src, path.extname(src)).replace(/-che[0-9a-f]{6}$/, '');
  return path.join(path.dirname(src), `${base}-che${h}${ANH.test(src) ? '.jpg' : '.mp4'}`);
}

/* q: {files:[{name, kind, in, out, duration}], yeu_cau, muc:[{muc, kieu}]}
   dep: {ffmpeg, python, script, mediaDir, buildDir, log, hoi}
   -> {thay: {tên gốc: tên file đã che}, bao_cao: [{clip, file, ra, vung:[{muc, kieu, tu, den}]}], khong_thay} */
export async function lam(q, dep) {
  const say = dep.log || console.log;
  const prog = pct => say(`@hf-progress ${JSON.stringify({ code: 'che', pct })}`);
  if (!fs.existsSync(dep.python)) throw new Error('Máy chưa có Python để che thông tin: cài lại Dinh Hung Luu bản đầy đủ (CAI-DAT)');
  const dir = fs.mkdtempSync(path.join(dep.buildDir, 'che-'));
  try {
    prog(72); say('🙈 Lấy khung hình để tìm thứ cần che…');
    const clips = (q.files || []).filter(f => f.kind === 'video' || f.kind === 'image').slice(0, 8);
    const dai = f => f.kind === 'image' ? 1 : Math.max(1, ((f.out ?? f.duration) || 1) - (f.in || 0) + 1);
    const buocChung = Math.max(1, clips.reduce((s, f) => s + dai(f), 0) / TOI_DA_KHUNG);
    const ds = [];
    clips.forEach((f, i) => {
      const src = path.join(dep.mediaDir, path.basename(f.name));
      if (!fs.existsSync(src)) return;
      const anh = f.kind === 'image' || ANH.test(src);
      const dur = f.duration || f.out || 0;
      const a = anh ? 0 : Math.max(0, (f.in || 0) - 0.5), b = anh ? 0 : Math.min(dur || 1e9, (f.out ?? dur) + 0.5);
      const buoc = anh ? 1 : Math.max(buocChung, (b - a) / 48);
      const meta = json(chay(dep.python, ['-I', dep.script, 'to', dep.ffmpeg, src, String(a), String(b), String(buoc), path.join(dir, 'c' + (i + 1))]));
      ds.push({ i: i + 1, f, src, a, b, buoc, meta, anh });
    });
    const to = [];
    ds.forEach(c => c.meta.to.forEach(s => to.push(Object.assign({}, s, { c }))));
    if (!to.length) return { thay: {}, bao_cao: [], khong_thay: 'Không có clip / ảnh để che' };

    const muc = (q.muc || []).filter(m => m && m.muc);
    const moTa = to.map((s, k) => `Tờ ${k + 1}: ${s.c.anh ? 'ảnh' : 'clip'} ${s.c.i}, ô #${s.o[0].o}–#${s.o[s.o.length - 1].o}${s.c.anh ? '' : ` (${s.o[0].t.toFixed(1)}–${s.o[s.o.length - 1].t.toFixed(1)} giây)`}, tờ rộng ${s.w} × cao ${s.h} pixel`).join('\n');
    const dan = [
      `Khách yêu cầu: """${String(q.yeu_cau || '').slice(0, 1500)}"""`,
      muc.length ? `Cần che: ${muc.map(m => `${m.muc} (${KIEU[m.kieu] || 'làm mờ'})`).join('; ')}.` : 'Tự hiểu từ yêu cầu xem khách muốn che những gì.',
      'Mỗi tờ ảnh ghép các khung hình của 1 clip theo thứ tự thời gian (cách nhau khoảng 1 giây trở lên); trên mỗi ô có nhãn "#số  giây". Ảnh tĩnh thì 1 tờ 1 ô.',
      'Xem KỸ TẤT CẢ các tờ. Ô nào có thứ cần che thì khoanh từng vật: x1,y1 = góc trên trái, x2,y2 = góc dưới phải, tính theo pixel trên CHÍNH TỜ ẢNH đó; ghi số tờ, số ô.',
      'Khoanh ôm trọn cả vật: biển số = cả tấm biển; căn cước / giấy tờ / thẻ = cả tấm thẻ; mã QR = cả ô mã; số điện thoại / số tài khoản = cả dòng số; mặt người = cả khuôn mặt.',
      'Không bỏ sót ô nào: kể cả khi vật nhỏ, mờ, nghiêng, bị che một phần hay nằm ở mép ô. Cùng 1 vật ở nhiều ô thì giữ nguyên mã vật; vật khác thì mã khác.',
      'Không thấy thứ khách muốn che thì để vung rỗng và ghi vào khong_thay.',
      moTa
    ].join('\n');
    prog(76); say(`✻ Claude đang tìm thứ cần che trên ${to.length} tờ (${to.reduce((s, x) => s + x.o.length, 0)} khung hình)…`);
    const res = await dep.hoi({
      sys: SYS, sch: SCH, dir, effort: 'high', timeout: 600000,
      user: dan + '\n\nMở xem từng tờ bằng công cụ Read:\n' + to.map((s, k) => `Tờ ${k + 1}: ${s.file}`).join('\n'),
      userApi: dan + '\n\nCác tờ ảnh ở trên, theo thứ tự Tờ 1, Tờ 2…',
      imgs: to.map((s, k) => ({ label: `Tờ ${k + 1}:`, file: s.file }))
    });

    // tọa độ trên tờ -> tỉ lệ 0..1 trong khung gốc của đúng ô
    const keys = [];
    const kep = v => Math.min(1, Math.max(0, v));
    for (const v of res.vung || []) {
      const s = to[v.to - 1]; if (!s) continue;
      const x1 = Math.min(v.x1, v.x2), x2 = Math.max(v.x1, v.x2), y1 = Math.min(v.y1, v.y2), y2 = Math.max(v.y1, v.y2);
      const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, trong = o => cx >= o.x && cx <= o.x + o.w && cy >= o.y && cy <= o.y + o.h;
      let o = s.o.find(o => o.o === v.o);
      if (!o || !trong(o)) o = s.o.find(trong) || o;
      if (!o) continue;
      const box = [kep((x1 - o.x) / o.w), kep((y1 - o.y) / o.h), kep((x2 - o.x) / o.w), kep((y2 - o.y) / o.h)];
      if (box[2] - box[0] < 0.004 || box[3] - box[1] < 0.004) continue;
      keys.push({ clip: s.c.i, t: o.t, id: String(v.vat || 'vat'), muc: String(v.muc || ''), kieu: KIEU[v.kieu] ? v.kieu : 'lam_mo', box });
    }

    const loi = muc.map(m => m.muc).join(' ') + ' ' + (q.yeu_cau || '');
    const qr = /\bqr\b|mã qr/i.test(loi);
    const qrKieu = (muc.find(m => /qr/i.test(m.muc)) || keys.find(k => /qr/i.test(k.muc)) || {}).kieu || 'lam_mo';
    const thay = {}, bao_cao = [];
    let n = 0;
    for (const c of ds) {
      prog(80 + Math.round(15 * n++ / ds.length));
      const k = keys.filter(x => x.clip === c.i);
      if (!k.length && !qr) continue;
      if (c.anh) {
        const vung = k.map(x => ({ box: x.box, kieu: x.kieu })), vj = path.join(dir, `anh-${c.i}.json`);
        fs.writeFileSync(vj, JSON.stringify({ vung, qr, qr_kieu: qrKieu }));
        const out = tenMoi(c.src, { vung, qr });
        if (!fs.existsSync(out)) {
          say(`🙈 Che ảnh ${c.i}…`);
          const r = json(chay(dep.python, ['-I', dep.script, 'anh', c.src, out, vj]));
          if (!r.vung) { fs.rmSync(out, { force: true }); continue; }
        }
        thay[c.f.name] = path.basename(out);
        bao_cao.push({ clip: c.i, file: c.f.name, ra: path.basename(out), vung: [...new Map(k.map(x => [x.id, { muc: x.muc, kieu: x.kieu }])).values()] });
        continue;
      }
      say(`🙈 Bám theo vật cần che trong clip ${c.i}…`);
      const vao = path.join(dir, `theo-${c.i}.json`), ra = path.join(dir, `theo-${c.i}-ra.json`);
      fs.writeFileSync(vao, JSON.stringify({ file: c.src, a: c.a, b: c.b, buoc: c.buoc, fps: FPS, qr, qr_kieu: qrKieu, keys: k.map(({ t, id, muc, kieu, box }) => ({ t, id, muc, kieu, box })) }));
      chay(dep.python, ['-I', dep.script, 'theo', dep.ffmpeg, vao, ra]);
      const r = JSON.parse(fs.readFileSync(ra, 'utf8'));
      if (!r.tracks.length) continue;
      const out = tenMoi(c.src, r.tracks);
      say(`🙈 Làm mờ ${r.tracks.length} vật trong clip ${c.i}…`);
      if (!fs.existsSync(out) && !renderVideo(dep.ffmpeg, c.src, out, r.tracks, r.w, r.h, dir)) continue;
      thay[c.f.name] = path.basename(out);
      bao_cao.push({ clip: c.i, file: c.f.name, ra: path.basename(out),
        vung: r.tracks.map(t => ({ muc: t.muc, kieu: t.kieu, tu: t.s[0][0], den: t.s[t.s.length - 1][0] })) });
    }
    prog(96); say(Object.keys(thay).length ? `✓ Đã che xong ${Object.keys(thay).length} clip` : '🙈 Không thấy thứ cần che');
    return { thay, bao_cao, khong_thay: String(res.khong_thay || '').trim() };
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }
}
