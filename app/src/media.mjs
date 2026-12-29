// Xử lý video bằng ffmpeg: đọc thông tin, ảnh bìa, khung hình cho AI xem, nghe lời nói (whisper).
import fs from 'node:fs';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { GOC, caiDat } from './config.mjs';

const chay = promisify(execFile);

// Tìm công cụ: cài đặt -> thư mục tools của phần mềm -> PATH -> máy phát triển
const NOI_TIM = {
  ffmpeg: [
    path.join(GOC, 'tools', 'ffmpeg', 'ffmpeg.exe'),
    'D:\\CLAUDE 2026\\STUDIO EDITOR\\tools\\ffmpeg-9.0.2-essentials_build\\bin\\ffmpeg.exe',
  ],
  ffprobe: [
    path.join(GOC, 'tools', 'ffmpeg', 'ffprobe.exe'),
    'D:\\CLAUDE 2026\\STUDIO EDITOR\\tools\\ffmpeg-9.0.2-essentials_build\\bin\\ffprobe.exe',
  ],
  whisper: [
    path.join(GOC, 'tools', 'whisper', 'whisper-cli.exe'),
    'D:\\CLAUDE 2026\\STUDIO EDITOR\\tools\\whisper\\whisper.cpp\\Release\\whisper-cli.exe',
  ],
  mo_hinh: [
    path.join(GOC, 'tools', 'whisper', 'ggml-small.bin'),
    path.join(GOC, 'tools', 'whisper', 'ggml-base.bin'),
    path.join(GOC, 'tools', 'whisper', 'ggml-large-v3-turbo.bin'),
    'D:\\CLAUDE 2026\\STUDIO EDITOR\\tools\\whisper\\whisper.cpp\\ggml-large-v3-turbo.bin',
  ],
};
const cache = {};
export function congCu(ten) {
  if (cache[ten] !== undefined) return cache[ten];
  const cd = caiDat();
  const tuChon =
    ten === 'whisper'
      ? cd.nghe_giong.whisper
      : ten === 'mo_hinh'
        ? cd.nghe_giong.mo_hinh
        : cd.cong_cu[ten];
  let thay =
    tuChon && fs.existsSync(tuChon) ? tuChon : NOI_TIM[ten].find((p) => fs.existsSync(p)) || '';
  if (!thay && (ten === 'ffmpeg' || ten === 'ffprobe')) {
    try {
      thay = execFileSync('where', [ten], {
        encoding: 'utf8',
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .split(/\r?\n/)[0]
        .trim();
    } catch {
      /* không có */
    }
  }
  cache[ten] = thay;
  return thay;
}
export function xoaCacheCongCu() {
  for (const k of Object.keys(cache)) delete cache[k];
}

function canCongCu(ten) {
  const p = congCu(ten);
  if (!p) throw new Error(`Thiếu ${ten}: cài lại phần mềm hoặc chọn đường dẫn trong Cài đặt`);
  return p;
}

export async function thongTin(file) {
  const { stdout } = await chay(
    canCongCu('ffprobe'),
    [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,codec_name,width,height:stream_tags=rotate:stream_side_data=rotation:format=duration,format_name',
      '-of',
      'json',
      file,
    ],
    { windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
  );
  const j = JSON.parse(stdout);
  const v = (j.streams || []).find((s) => s.codec_type === 'video') || {};
  const coTieng = (j.streams || []).some((s) => s.codec_type === 'audio');
  let rong = v.width || 0;
  let cao = v.height || 0;
  const xoay = Math.abs(
    Number(
      v.tags?.rotate || v.side_data_list?.find((d) => d.rotation !== undefined)?.rotation || 0,
    ),
  );
  if (xoay === 90 || xoay === 270) [rong, cao] = [cao, rong];
  return {
    giay: Number(j.format?.duration || 0),
    rong,
    cao,
    ma_hoa: v.codec_name || '',
    vo: j.format?.format_name || '',
    co_tieng: coTieng,
  };
}

async function ffmpeg(args, thoiGian = 300000) {
  await chay(canCongCu('ffmpeg'), ['-y', '-v', 'error', ...args], {
    windowsHide: true,
    timeout: thoiGian,
    maxBuffer: 8 * 1024 * 1024,
  });
}

export async function anhBia(file, info, thuMuc) {
  const ra = path.join(thuMuc, 'anh-bia.jpg');
  const t = Math.min(1, info.giay / 3);
  await ffmpeg([
    '-ss',
    t.toFixed(2),
    '-i',
    file,
    '-frames:v',
    '1',
    '-vf',
    'scale=360:-2',
    '-q:v',
    '5',
    ra,
  ]);
  return fs.existsSync(ra) ? ra : '';
}

// ---------- Ảnh bìa có chữ: 3 mẫu từ 3 khung hình đẹp nhất + câu hook AI viết ----------
// Phông chữ có dấu tiếng Việt (Windows có sẵn): đậm đen để nhấn, thường để chú thích
function phong(ds) {
  return ds.map((p) => 'C:\\Windows\\Fonts\\' + p).find((p) => fs.existsSync(p)) || '';
}
const PHONG = {
  nhan: () => phong(['seguibl.ttf', 'segoeuib.ttf', 'arialbd.ttf']), // Segoe UI Black: rất đậm, đủ dấu tiếng Việt
  dam: () => phong(['segoeuib.ttf', 'arialbd.ttf']),
  nho: () => phong(['segoeui.ttf', 'arial.ttf']),
  nghieng: () => phong(['segoeuiz.ttf', 'segoeuii.ttf', 'ariali.ttf', 'arial.ttf']),
};
// Ngắt chữ thành nhiều dòng, mỗi dòng tối đa ~rong ký tự
function ngatDong(chu, rong = 14, toiDa = 3, hoa = true) {
  const tu = String(chu || '')
    .replace(/[#\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  const dong = [];
  let cur = '';
  for (const w of tu) {
    if ((cur + ' ' + w).trim().length > rong && cur) {
      dong.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) dong.push(cur);
  if (dong.length > toiDa) {
    dong.length = toiDa;
    dong[toiDa - 1] = dong[toiDa - 1].replace(/[\s.,!?]*$/, '') + '…';
  }
  const s = dong.join('\n');
  return hoa ? s.toUpperCase() : s;
}
const thoatDuong = (p) => p.replace(/\\/g, '/').replace(/:/g, '\\:');
// Chấm khung hình: ảnh JPEG nặng hơn = nhiều chi tiết, rõ nét hơn (mờ / tối / trống thì nhẹ)
export function xepKhungDep(khung) {
  return [...khung].sort((a, b) => fs.statSync(b).size - fs.statSync(a).size);
}
// cau: [{to, nho}] x3 (chuỗi cũng được). mau: 3 mẫu từ thư viện (src/cover-templates.json). Trả về đường dẫn các ảnh (giữ tỉ lệ video).
// Khung hình nét được giữ lại thành bia-nen-1..3.jpg để bấm "Làm mẫu khác" không phải cắt lại video.
export async function lamAnhBia(khung, cau, thuMuc, info, fileGoc = '', mau = [], lech = 0) {
  // Dựng bằng Chrome theo mẫu thư viện. Lỗi thì quay về kiểu cũ (ffmpeg).
  try {
    const ds = cau
      .map((c) => (typeof c === 'string' ? { to: c, nho: '' } : c))
      .filter((c) => c?.to);
    // lech > 0 (viết lại lần thứ N): xoay danh sách khung đẹp để mỗi lần ra bìa từ khung hình khác lần trước
    const xep = xepKhungDep(khung);
    const quay = xep.length ? lech % xep.length : 0;
    let dep = [...xep.slice(quay), ...xep.slice(0, quay)].slice(0, 3);
    const daCoNen = dep.length && dep.every((k) => /bia-nen-\d/.test(path.basename(k)));
    // Lấy lại khung hình nét (khung cho AI chỉ cao 768)
    if (!daCoNen && fileGoc && info?.giay) {
      const soKhung = khung.length;
      const doc = (info.cao || 1) >= (info.rong || 0);
      dep = await Promise.all(
        dep.map(async (k, i) => {
          const n = Number((path.basename(k).match(/khung-(\d+)/) || [])[1] || 0);
          if (!n) return k;
          const ra = path.join(thuMuc, `bia-nen-${i + 1}.jpg`);
          try {
            await ffmpeg([
              '-ss',
              ((info.giay * (n - 0.5)) / soKhung).toFixed(2),
              '-i',
              fileGoc,
              '-frames:v',
              '1',
              '-vf',
              doc ? 'scale=-2:1280' : 'scale=1280:-2',
              '-q:v',
              '2',
              ra,
            ]);
            return fs.existsSync(ra) ? ra : k;
          } catch {
            return k;
          }
        }),
      );
    }
    // Giữ ảnh nền cho lần "Làm mẫu khác" (khung cho AI bị xóa sau khi xử lý)
    dep = dep.map((k, i) => {
      if (/bia-nen-\d/.test(path.basename(k))) return k;
      const giu = path.join(thuMuc, `bia-nen-${i + 1}.jpg`);
      try {
        fs.copyFileSync(k, giu);
        return giu;
      } catch {
        return k;
      }
    });
    const { lamBiaDep } = await import('./cover-design.mjs');
    const png = await lamBiaDep(dep, ds, thuMuc, info, mau);
    const ra = [];
    for (let i = 0; i < png.length; i++) {
      const anh = path.join(thuMuc, `bia-mau-${i + 1}.jpg`);
      await ffmpeg(['-i', png[i], '-frames:v', '1', '-q:v', '2', anh], 60000).catch(() => {});
      fs.rmSync(png[i], { force: true });
      if (fs.existsSync(anh)) ra.push(anh);
    }
    if (ra.length) return ra;
  } catch {
    /* quay về kiểu cũ */
  }
  const F = {
    nhan: PHONG.nhan(),
    dam: PHONG.dam(),
    nho: PHONG.nho(),
    nghieng: PHONG.nghieng(),
  };
  if (!F.nhan || !khung.length) return [];
  for (const k of Object.keys(F)) F[k] = thoatDuong(F[k] || F.nhan);
  const dep = xepKhungDep(khung);
  const doc = (info?.cao || 1) >= (info?.rong || 0);
  const co = doc ? 'scale=720:-2' : 'scale=1280:-2';
  const dt = (font, tf, them) =>
    `drawtext=fontfile='${font}':textfile='${tf}':text_align=C:${them}`;
  const MAU = [
    // 1. Viral: nhãn nhỏ vàng "BẠN CÓ BIẾT?" + chữ TO trắng viền đen (Impact) + chú thích nhỏ trên nền đen mờ
    (to, nho, nhan) => [
      co,
      'drawbox=x=0:y=0:w=iw:h=ih*0.55:color=black@0.25:t=fill',
      dt(
        F.dam,
        nhan,
        'fontcolor=black:fontsize=w/24:box=1:boxcolor=0xFFD400:boxborderw=12:x=(w-text_w)/2:y=h*0.08',
      ),
      dt(
        F.nhan,
        to,
        'fontcolor=white:fontsize=w/9:borderw=7:bordercolor=black:line_spacing=6:x=(w-text_w)/2:y=h*0.15',
      ),
      nho &&
        dt(
          F.nho,
          nho,
          'fontcolor=white:fontsize=w/22:box=1:boxcolor=black@0.6:boxborderw=12:line_spacing=6:x=(w-text_w)/2:y=h*0.42',
        ),
    ],
    // 2. Dải vàng: chữ TO đen trên nền vàng + chú thích nghiêng trắng phía dưới
    (to, nho) => [
      co,
      'drawbox=x=0:y=ih*0.10:w=iw:h=ih*0.24:color=0xFFD400@0.95:t=fill',
      dt(
        F.nhan,
        to,
        'fontcolor=black:fontsize=w/10:line_spacing=4:x=(w-text_w)/2:y=h*0.22-text_h/2',
      ),
      nho &&
        dt(
          F.nghieng,
          nho,
          'fontcolor=white:fontsize=w/20:borderw=4:bordercolor=black:line_spacing=6:x=(w-text_w)/2:y=h*0.36',
        ),
    ],
    // 3. Câu hỏi đỏ: dấu "?" khổng lồ mờ phía sau, chữ TO trắng trên khối đỏ, chú thích nhỏ vàng
    (to, nho) => [
      co,
      'drawbox=x=0:y=ih*0.58:w=iw:h=ih*0.42:color=black@0.35:t=fill',
      `drawtext=fontfile='${F.nhan}':text='?':fontcolor=white@0.22:fontsize=w/1.6:x=w-text_w-w*0.04:y=h*0.48`,
      dt(
        F.nhan,
        to,
        'fontcolor=white:fontsize=w/10:box=1:boxcolor=0xFF2D55@0.95:boxborderw=20:line_spacing=6:x=(w-text_w)/2:y=h*0.64',
      ),
      nho &&
        dt(
          F.dam,
          nho,
          'fontcolor=0xFFD400:fontsize=w/22:borderw=3:bordercolor=black:line_spacing=6:x=(w-text_w)/2:y=h*0.86',
        ),
    ],
  ];
  const ds = cau.map((c) => (typeof c === 'string' ? { to: c, nho: '' } : c)).filter((c) => c?.to);
  const ra = [];
  for (let i = 0; i < 3 && ds.length; i++) {
    const c = ds[i] || ds[0];
    const tep = (ten, chu) => {
      const p = path.join(thuMuc, `${ten}-${i + 1}.txt`);
      fs.writeFileSync(p, chu, 'utf8');
      return p;
    };
    const tfTo = tep('bia-to', ngatDong(c.to, 13, 3, true));
    const tfNho = c.nho ? tep('bia-nho', ngatDong(c.nho, 30, 2, false)) : '';
    const tfNhan = tep('bia-nhan', ' BẠN CÓ BIẾT? ');
    const anh = path.join(thuMuc, `bia-mau-${i + 1}.jpg`);
    try {
      const vf = MAU[i](thoatDuong(tfTo), tfNho && thoatDuong(tfNho), thoatDuong(tfNhan))
        .filter(Boolean)
        .join(',');
      await ffmpeg(
        ['-i', dep[i % dep.length], '-frames:v', '1', '-vf', vf, '-q:v', '3', anh],
        60000,
      );
      if (fs.existsSync(anh)) ra.push(anh);
    } catch {
      /* mẫu này lỗi thì bỏ */
    } finally {
      for (const p of [tfTo, tfNho, tfNhan]) if (p) fs.rmSync(p, { force: true });
    }
  }
  return ra;
}

// Video iPhone (.mov HEVC 10-bit, HDR, xoay dọc) có máy cắt hỏng: mỗi khung thử 3 cách, vẫn không được thì chuyển tạm sang H.264 rồi cắt lại.
// Lỗi ghi vào ds.loi để nhật ký / AI biết (lỗi 14/12/2026: AI viết "chưa có khung hình").
export async function catKhung(file, info, thuMuc, soKhung = 6) {
  const ds = [];
  const loi = [];
  const doc = (info.cao || 0) >= (info.rong || 0);
  const co = doc ? 'scale=-2:768' : 'scale=768:-2';
  const giay = info.giay > 0 ? info.giay : 10;
  const tot = (p) => {
    try {
      return fs.statSync(p).size > 500;
    } catch {
      return false;
    }
  };
  const cat = async (nguon, tuGiay, cachThu) => {
    for (let i = 0; i < soKhung; i++) {
      const t = Math.max(0, (tuGiay * (i + 0.5)) / soKhung).toFixed(2);
      const ra = path.join(thuMuc, `khung-${i + 1}.jpg`);
      try {
        fs.rmSync(ra, { force: true });
      } catch {
        /* bỏ qua */
      }
      for (const a of cachThu(t, ra)) {
        try {
          await ffmpeg(a, 90000);
        } catch (e) {
          loi.push(
            String(e.message || e)
              .split('\n')
              .slice(-3)
              .join(' ')
              .slice(0, 300),
          );
        }
        if (tot(ra)) {
          ds.push(ra);
          break;
        }
      }
    }
  };
  await cat(file, giay, (t, ra) => [
    ['-ss', t, '-i', file, '-frames:v', '1', '-vf', co, '-q:v', '4', ra],
    [
      '-ss',
      t,
      '-i',
      file,
      '-frames:v',
      '1',
      '-vf',
      `${co},format=yuvj420p`,
      '-pix_fmt',
      'yuvj420p',
      '-q:v',
      '4',
      ra,
    ],
    [
      '-i',
      file,
      '-ss',
      t,
      '-frames:v',
      '1',
      '-vf',
      `${co},format=yuvj420p`,
      '-pix_fmt',
      'yuvj420p',
      '-q:v',
      '4',
      ra,
    ],
  ]);
  if (!ds.length) {
    console.log(
      '[xu ly] cắt khung hỏng, chuyển tạm sang H.264 rồi cắt lại:',
      loi.slice(-1)[0] || '',
    );
    const tam = path.join(thuMuc, 'tam-h264.mp4');
    try {
      await ffmpeg(
        [
          '-i',
          file,
          '-t',
          String(Math.min(giay, 180)),
          '-an',
          '-vf',
          `${co},format=yuv420p`,
          '-c:v',
          'libx264',
          '-preset',
          'ultrafast',
          '-crf',
          '30',
          tam,
        ],
        600000,
      );
      await cat(tam, Math.min(giay, 180), (t, ra) => [
        ['-ss', t, '-i', tam, '-frames:v', '1', '-q:v', '4', ra],
      ]);
    } catch (e) {
      loi.push('H.264 tạm: ' + String(e.message || e).slice(0, 300));
    }
    try {
      fs.rmSync(tam, { force: true });
    } catch {
      /* bỏ qua */
    }
  }
  if (!ds.length) console.log('[xu ly] KHÔNG cắt được khung hình nào:', loi.slice(-2).join(' | '));
  ds.loi = loi.slice(-3).join(' | ');
  return ds;
}

// Nghe lời nói tiếng Việt (tối đa 3 phút đầu, đủ để AI hiểu nội dung)
export async function ngheGiong(file, info, thuMuc) {
  const cd = caiDat();
  if (!cd.nghe_giong.bat || !info.co_tieng) return '';
  const whisper = congCu('whisper');
  const moHinh = congCu('mo_hinh');
  if (!whisper || !moHinh) return '';
  const wav = path.join(thuMuc, 'am.wav');
  await ffmpeg(['-i', file, '-t', '180', '-vn', '-ac', '1', '-ar', '16000', wav]);
  const raTen = path.join(thuMuc, 'loi-noi');
  try {
    await chay(
      whisper,
      [
        '-m',
        moHinh,
        '-l',
        'vi',
        '-f',
        wav,
        '-otxt',
        '-of',
        raTen,
        '-np',
        '-t',
        String(Math.max(2, Math.min(8, (await import('node:os')).cpus().length - 1))),
      ],
      {
        windowsHide: true,
        timeout: 15 * 60 * 1000,
        maxBuffer: 16 * 1024 * 1024,
      },
    );
  } finally {
    fs.rmSync(wav, { force: true });
  }
  const txt = raTen + '.txt';
  return fs.existsSync(txt) ? locLoiNghe(fs.readFileSync(txt, 'utf8')) : '';
}

// Whisper hay tự chèn câu quảng cáo kênh YouTube (học từ video phụ đề) vào đoạn nhỏ tiếng / ồn, và lặp lại 1 câu: bỏ các dòng đó
const CAU_BIA =
  /ghiền mì gõ|(hãy|nhớ|đừng quên).{0,25}(subscribe|đăng ký kênh|theo dõi kênh)|ủng hộ kênh của chúng mình|để không bỏ lỡ những video hấp dẫn|cảm ơn các bạn đã (xem|theo dõi)|hẹn gặp lại các bạn/i;
export function locLoiNghe(chu) {
  const dong = String(chu || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const giu = [];
  const thay = new Set();
  for (const l of dong) {
    if (CAU_BIA.test(l)) continue;
    const khoa = l
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
    if (khoa.length > 12 && thay.has(khoa)) continue; // câu y hệt đã nghe rồi
    thay.add(khoa);
    giu.push(l);
  }
  return giu.join(' ').replace(/\s+/g, ' ').trim().slice(0, 6000);
}

export function coWhisper() {
  return Boolean(congCu('whisper') && congCu('mo_hinh'));
}

// Tách tiếng 3 phút đầu thành mp3 nhỏ (dưới 1 MB) để AI trên mạng nghe khi máy không cài bộ nghe
export async function tachTieng(file, info, thuMuc) {
  if (!info.co_tieng) return '';
  const ra = path.join(thuMuc, 'am.mp3');
  await ffmpeg([
    '-i',
    file,
    '-t',
    '180',
    '-vn',
    '-ac',
    '1',
    '-ar',
    '16000',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '32k',
    ra,
  ]);
  return fs.existsSync(ra) && fs.statSync(ra).size > 2000 ? ra : '';
}

// Nền tảng nhận tốt mp4/mov H.264/H.265; định dạng lạ thì đổi sang mp4 H.264
export async function fileDeDang(file, info, thuMuc) {
  const ext = path.extname(file).toLowerCase();
  const hopLe = ['.mp4', '.mov', '.m4v'].includes(ext) && ['h264', 'hevc'].includes(info.ma_hoa);
  if (hopLe) return file;
  const ra = path.join(thuMuc, 'dang.mp4');
  if (fs.existsSync(ra)) return ra;
  await ffmpeg(
    [
      '-i',
      file,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '21',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      '-movflags',
      '+faststart',
      ra,
    ],
    60 * 60 * 1000,
  );
  return ra;
}

export async function fileDeDangFacebook(file, thuMuc) {
  const ra = path.join(thuMuc, 'facebook-reel.mp4');
  await ffmpeg(
    [
      '-i',
      file,
      '-map',
      '0:V:0',
      '-map',
      '0:a:0?',
      '-vf',
      "scale=w='min(iw,if(gte(iw,ih),1920,1080))':h='min(ih,if(gte(iw,ih),1080,1920))':force_original_aspect_ratio=decrease:force_divisible_by=2:out_range=tv,setsar=1,fps=30",
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-profile:v',
      'high',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '21',
      '-maxrate',
      '8M',
      '-bufsize',
      '16M',
      '-g',
      '60',
      '-color_range',
      'tv',
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-ar',
      '48000',
      '-b:a',
      '160k',
      '-movflags',
      '+faststart',
      '-use_editlist',
      '0',
      ra,
    ],
    30 * 60e3,
  );
  return ra;
}
