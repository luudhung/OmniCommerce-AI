/* Tạo video tự động: từ phong cách khách chọn + clip/ảnh + thông tin sản phẩm (+ lời nói đã nhận dạng)
   sinh ra dự án hoàn chỉnh (cảnh, chữ, phụ đề, chuyển cảnh, âm thanh). Dùng chung cho Studio và lệnh tao-video. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TuDong = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FONT_BY_TONE = {
    'sang-trong': ['Playfair Display', 800, 'Dancing Script', 700],
    'nang-dong': ['Montserrat', 900, 'Be Vietnam Pro', 900],
    'vui-nhon': ['Bangers', 400, 'Baloo 2', 800],
    'nhe-nhang': ['Quicksand', 700, 'Dancing Script', 700],
    'chuyen-nghiep': ['Be Vietnam Pro', 900, 'Inter', 700],
    'cam-xuc': ['Lora', 700, 'Dancing Script', 700]
  };
  const FONT_BY_INDUSTRY = { 'cong-nghe': ['Chakra Petch', 700], 'me-be': ['Baloo 2', 800], 'thu-cung': ['Baloo 2', 800], 'trang-suc': ['Playfair Display', 800] };
  const TRANS_BY_TONE = {
    'sang-trong': ['fade', 'zoom', 'blur', 'circle', 'hoa-tron', 'keo-vao'], 'nang-dong': ['flash', 'whip', 'zoom', 'glitch', 'rung', 'flash-den', 'chop-mau', 'zoom-vut', 'nhieu-mau', 'loe-zoom'],
    'vui-nhon': ['spin', 'slide', 'flash', 'roi', 'zoom-out', 'zoom-xoay', 'nhay-khung'],
    'nhe-nhang': ['fade', 'blur', 'wipe', 'hoa-tron'], 'chuyen-nghiep': ['slide', 'slide-left', 'wipe', 'none', 'tach-doi', 'quet-cheo'], 'cam-xuc': ['fade', 'flash', 'blur', 'lat-3d', 'hoa-tron']
  };
  // hiệu ứng cảnh theo tông (video không có người nói); không tự gắn Nháy sáng / Lóe sáng cho mọi cảnh (sáng lóe ≤ 2 lần / video)
  const FX_BY_TONE = { 'sang-trong': ['zoom-cham', 'phat-sang', 'lap-lanh'], 'nang-dong': ['zoom-nhip', 'giat-khung', 'lac-lu'], 'vui-nhon': ['tim-dap', 'zoom-nhip', 'lap-lanh'],
    'nhe-nhang': ['phat-sang', 'zoom-cham'], 'chuyen-nghiep': ['zoom-cham', 'zoom-lui'], 'cam-xuc': ['hat-phim', 'zoom-cham'] };
  // Sáng lóe (chủ shop 16/11: "sáng lóe ít xuất hiện thôi, 1 clip khoảng 2 cái thôi nhiều quá"): cả video tối đa LOE_TOI_DA lần.
  // Chỗ thừa đổi sang kiểu không lóe: chuyển cảnh → zoom / lia, hiệu ứng cảnh → zoom, chữ → hiện mờ dần, bỏ vệt sáng chạy qua chữ
  const LOE_TOI_DA = 2;
  const LOE_TR = { flash: 'zoom', 'loe-zoom': 'zoom', 'chop-mau': 'whip' };
  const LOE_FX = { 'nhay-sang': 'zoom-nhip', 'loe-sang': 'zoom-cham' };
  const ANIM_BY_TONE = {
    'sang-trong': ['fade', 'slide-up', 'keo-dan', 'loe-sang', 'chay-sang'], 'nang-dong': ['pop', 'zoom-out', 'slide-left', 'dap-xuong', 'bung-no'],
    'vui-nhon': ['bounce', 'pop', 'wave', 'roi-chu', 'phong-chu', 'nhay-tung-chu', 'bay-tung-chu'],
    'nhe-nhang': ['fade', 'typewriter', 'mo-tung-chu'], 'chuyen-nghiep': ['slide-up', 'fade', 'truot-xuong', 'quet-hien'], 'cam-xuc': ['typewriter', 'fade', 'mo-tung-chu']
  };
  const SFX_BY_ANIM = { pop: 'pop', bounce: 'boing', 'slide-up': 'woosh', 'slide-left': 'woosh', 'zoom-out': 'woosh', typewriter: 'go-phim', wave: 'magic', glitch: 'glitch', fade: '', flip: 'woosh', blur: '', no: 'bum',
    'xoay-vao': 'woosh', 'roi-chu': 'boing', 'phong-chu': 'pop', 'keo-dan': 'boing', 'nhap-nhay': 'glitch-dien', 'truot-xuong': 'woosh', 'dap-xuong': 'bum',
    'bung-no': 'bum', 'loe-sang': 'lap-lanh', 'chay-sang': 'lap-lanh', 'quet-hien': 'swish-mem', 'phong-dan': 'tang-dan', 'bay-tung-chu': 'woosh', 'xoay-3d-chu': 'woosh',
    'mo-tung-chu': '', 'roi-xoay': 'boing', 'nhay-tung-chu': 'pop' };
  const TALKING = ['chuyen-gia', 'review-san-pham', 'live-cut', 'feedback-khach', 'pov-ke-chuyen', 'vlog'];
  const CART = ['affiliate', 'review-san-pham', 'khuyen-mai', 'slideshow-anh', 'truoc-sau', 'feedback-khach'];
  const BOOKING = ['spa', 'cafe', 'du-lich', 'giao-duc', 'bat-dong-san'];

  const n2 = x => Math.round(x * 100) / 100;
  const pick = (arr, i) => arr[i % arr.length];

  function pace(tone) {
    const m = String(tone && tone.nhip_cat || '').match(/([\d.]+)\s*-\s*([\d.]+)/);
    return m ? (parseFloat(m[1]) + parseFloat(m[2])) / 2 : 2;
  }
  function targetLen(kieu, wanted) {
    if (wanted) return wanted;
    const m = String(kieu && kieu.do_dai || '').match(/(\d+)\s*-\s*(\d+)/);
    const mid = m ? (parseInt(m[1]) + parseInt(m[2])) / 2 : 20;
    return Math.max(12, Math.min(30, mid));
  }
  // khung hình: cảnh lệch tỉ lệ nhiều so với khung (VD video ngang trong khung dọc 9:16) thì để trọn cảnh + nền mờ phía sau,
  // không phóng to cắt mất 2 bên; cảnh gần đúng tỉ lệ thì vẫn lấp đầy khung
  const KHUNG_PX = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080] };
  const khungPx = khung => KHUNG_PX[khung || '9:16'] || KHUNG_PX['9:16'];
  function vuaKhung(m, khung) {
    if (!m || !m.w || !m.h) return undefined;
    const [fw, fh] = khungPx(khung);
    const r = (m.w / m.h) / (fw / fh);
    return r > 1.4 || r < 1 / 1.4 ? 'mo-nen' : undefined;
  }

  /* 📝 LỆNH của khách trong ô "Yêu cầu / ghi chú" (chủ shop 17/11/2026: "khách sẽ ra lệnh, claude phải làm theo đúng ý").
     Claude đổi lời khách thành các mục dưới đây (ai-edit.mjs: plan.lenh); build() và apLenh() làm đúng từng mục và không tự thêm lại
     thứ khách bảo bỏ. Không có lệnh (mọi mục ở giá trị mặc định) thì video dựng ra y như trước.
       thu_tu          'kich_ban' (Claude xếp) | 'ten_tang' | 'ten_giam' | 'goc': đã áp vào thứ tự media trước khi gọi build
       ghep            'tu_dong' | 'noi_nguyen' = nối trọn vẹn từng clip theo thứ tự, không cắt theo nhịp, không lặp lại cảnh
       do_dai          giây khách ra lệnh (0 = không ra lệnh)          khung  '' | '9:16' | '16:9' | '1:1' | '4:5'
       zoom, chu, nhac, tieng_hieu_ung, hieu_ung: false = khách bảo bỏ */
  const ZOOM_FX = ['zoom-cham', 'zoom-lui', 'zoom-nhip', 'tim-dap'];                           // hiệu ứng cảnh phóng to / thu nhỏ hình
  const ZOOM_TR = ['zoom', 'zoom-out', 'zoom-xoay', 'zoom-vut', 'loe-zoom', 'keo-vao'];        // chuyển cảnh phóng to / thu nhỏ hình
  const CHU_MAY = ['hook', 'label', 'benefit', 'price', 'cta', 'emph'];   // chữ máy tự thêm ('caption' theo mục phụ đề, 'text' = chữ khách bảo thêm)
  function chuanLenh(l) {
    l = l && typeof l === 'object' ? l : {};
    const d = +l.do_dai;
    return {
      thu_tu: ['ten_tang', 'ten_giam', 'goc'].includes(l.thu_tu) ? l.thu_tu : 'kich_ban',
      ghep: l.ghep === 'noi_nguyen' ? 'noi_nguyen' : 'tu_dong',
      do_dai: d >= 3 && d <= 7200 ? Math.round(d) : 0,
      khung: KHUNG_PX[l.khung] ? l.khung : '',
      zoom: l.zoom !== false, chu: l.chu !== false, nhac: l.nhac !== false, tieng_hieu_ung: l.tieng_hieu_ung !== false, hieu_ung: l.hieu_ung !== false
    };
  }
  // true khi khách có ra ít nhất 1 lệnh (khác mặc định)
  const coLenh = l => { const L = chuanLenh(l); return L.thu_tu !== 'kich_ban' || L.ghep !== 'tu_dong' || !!L.do_dai || !!L.khung || !L.zoom || !L.chu || !L.nhac || !L.tieng_hieu_ung || !L.hieu_ung; };
  /* Áp các lệnh "bỏ" / đổi khung của khách lên dự án đã dựng xong, SAU mọi bước máy tự gắn hiệu ứng, chuyển cảnh, chữ (gọi nhiều lần cũng được).
     opt.thongTin(file) → {w, h}: xếp lại cảnh cho vừa khung mới; opt.caChuKhach: xoá luôn chữ khách tự thêm (🤖 AI sửa lại: "bỏ hết chữ").
     Trả về danh sách việc đã làm (để báo lại khách). */
  function apLenh(model, lenh, opt) {
    const L = chuanLenh(lenh), o = opt || {}, lam = [];
    if (!model) return lam;
    const cl = model.clips || [];
    if (L.khung && (model.khung || '9:16') !== L.khung) {
      if (L.khung === '9:16') delete model.khung; else model.khung = L.khung;
      if (o.thongTin) cl.forEach(c => { if (c.type === 'color' || c.fit === 'contain') return; const m = o.thongTin(c.file) || {}; if (m.w && m.h) c.fit = vuaKhung(m, L.khung); });
      lam.push('đổi khung hình sang ' + L.khung);
    }
    if (!L.zoom) {
      let n = 0;
      cl.forEach((c, i) => {
        if (c.punches && c.punches.length) { c.punches = []; n++; }
        if (c.type === 'image' && c.kenburns !== false) { c.kenburns = false; n++; }
        if (Array.isArray(c.fx) && c.fx.some(f => ZOOM_FX.includes(f))) { c.fx = c.fx.filter(f => !ZOOM_FX.includes(f)); n++; }
        if (i && ZOOM_TR.includes(c.transition)) { c.transition = 'none'; n++; }
      });
      if (n) lam.push(`bỏ zoom ở ${n} chỗ`);
    }
    if (!L.hieu_ung) {
      const n = cl.filter(c => Array.isArray(c.fx) && c.fx.length).length;
      cl.forEach(c => { if (Array.isArray(c.fx) && c.fx.length) c.fx = []; });
      if (n) lam.push(`bỏ hiệu ứng ở ${n} cảnh`);
    }
    if (!L.chu) {
      const bo = t => CHU_MAY.includes(t.role) || (o.caChuKhach && t.role !== 'caption');
      const n = (model.texts || []).filter(bo).length;
      model.texts = (model.texts || []).filter(t => !bo(t));
      if (model.overlays && model.overlays.length) model.overlays = [];   // lớp tối của cảnh kết (giá + nút mua) không còn chữ thì bỏ theo
      if (n) lam.push(`bỏ ${n} chữ`);
    }
    if (!L.nhac && (model.audio || []).some(a => a.kind === 'music')) {
      model.audio = model.audio.filter(a => a.kind !== 'music'); delete model.beats; delete model.bpm;
      lam.push('bỏ nhạc nền');
    }
    if (!L.tieng_hieu_ung) {
      const co = model.transitionSfx !== false || (model.texts || []).some(t => t.sfx);
      model.transitionSfx = false;   // tắt mọi tiếng chuyển cảnh (kể cả tiếng khách chọn riêng cho từng chỗ nối: trSfx giữ nguyên để bật lại được)
      (model.texts || []).forEach(t => { if (t.sfx) t.sfx = ''; });
      if (co) lam.push('bỏ tiếng hiệu ứng');
    }
    return lam;
  }
  // Khách ra lệnh độ dài mà các đoạn giữ lại dài hơn: mỗi đoạn rút ngắn theo cùng tỉ lệ, cắt ở phần đuôi; đoạn có lời nói thì cắt ngay
  // sau từ cuối cùng còn nằm trọn trong phần giữ lại (không cắt ngang chữ). doan: [{a, b, words}] trên clip gốc, sửa b tại chỗ.
  function catChoVua(doan, dich) {
    const tong = doan.reduce((s, d) => s + (d.b - d.a), 0);
    if (!(dich > 0) || tong <= dich * 1.03) return;
    const k = dich / tong;
    doan.forEach(d => {
      const moi = d.a + (d.b - d.a) * k;
      const w = (d.words || []).filter(x => x.t1 <= moi && x.t1 > d.a + (moi - d.a) * 0.6);
      d.b = n2(Math.max(d.a + Math.min(0.5, d.b - d.a), w.length ? Math.min(moi, w[w.length - 1].t1 + 0.3) : moi));
    });
  }
  // ô video (% chiều cao khung) của cảnh trọn khung lệch tỉ lệ: video ngang nằm giữa, 2 dải nền mờ trên dưới
  // (giống TranhMat); null khi cảnh lấp đầy khung hoặc dải quá mỏng
  function oVideo(m, fit, khung) {
    if ((fit !== 'mo-nen' && fit !== 'contain') || !m || !m.w || !m.h) return null;
    const [fw, fh] = khungPx(khung), vh = 100 * Math.min(1, (fw / fh) / (m.w / m.h));
    return vh > 80 ? null : { y0: 50 - vh / 2, y1: 50 + vh / 2 };
  }
  // Cảnh kết trên video ngang trọn khung: tên shop + giá xếp ở dải nền mờ trên, nút mua sát đáy dải nền mờ dưới
  // (chữ không đè video bên trong, quy tắc chủ shop). Dải trên chật thì thu nhỏ giá cho vừa.
  function ketVaoDaiMo(ket, clips, ctaAt, media, khung) {
    let t = 0;
    const c = clips.find(c => (t += c.type === 'video' ? (c.out - c.in) / (c.speed || 1) : c.dur) > ctaAt + 0.3);
    const z = c && c.type !== 'color' && oVideo(media.find(m => m.name === c.file), c.fit, khung);
    if (!z || !ket.length) return;
    // chiều cao 1 dòng (% khung) như TranhMat.textBox: phần theo cỡ chữ + viền (không đổi khi thu nhỏ)
    const fh = khungPx(khung)[1], GAP = 1.2, co = x => (x.size * 1.15 + (x.bg ? x.size * 0.44 : 0)) / fh * 100, vien = x => (x.stroke || 0) * 2 / fh * 100;
    const tren = ket.filter(x => x.role !== 'cta'), duoi = ket.filter(x => x.role === 'cta');
    // trên: tên shop, giá cũ, giá mới (theo thứ tự đang xếp từ trên xuống)
    tren.sort((a, b) => (a.role === 'label' ? -1 : 0) - (b.role === 'label' ? -1 : 0) || a.y - b.y);
    const cho = z.y0 - GAP - 7, khe = GAP * Math.max(0, tren.length - 1), coDinh = tren.reduce((a, x) => a + vien(x), 0) + khe;
    const s = Math.max(0.5, Math.min(1, (cho - coDinh) / Math.max(0.01, tren.reduce((a, x) => a + co(x), 0))));
    if (s < 1) tren.forEach(x => { x.size = Math.round(x.size * s); });
    let y = 7 + Math.max(0, (cho - tren.reduce((a, x) => a + co(x) + vien(x), 0) - khe) / 2);
    tren.forEach(x => { const h = co(x) + vien(x); x.y = n2(y + h / 2); y += h + GAP; });
    duoi.forEach(x => { const h = co(x) + vien(x); x.y = n2(Math.max(z.y1 + GAP + h / 2, 84 - 0.3 - h / 2)); });
  }
  function doSang(hex) {   // độ sáng 0..1 của màu #RRGGBB
    const v = parseInt(String(hex).slice(1), 16);
    return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255;
  }
  function saturation(hex) {
    const v = parseInt(String(hex).slice(1), 16), r = (v >> 16) & 255, g = (v >> 8) & 255, b = v & 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    return mx ? (mx - mn) / mx : 0;
  }
  function priceNum(s) { const d = String(s || '').replace(/[^\d]/g, ''); return d ? parseInt(d) * (/k\b/i.test(s) ? 1000 : 1) : 0; }

  // Tách hook thành 2 dòng: dòng nhỏ + 1-3 chữ cuối thật to.
  // Số dòng khi chữ tự xuống dòng trong khung rộng `w` px (ngắt ở dấu cách như trình duyệt)
  function soDong(text, size, em, w) {
    let lines = 0;
    String(text || '').replace(/\*/g, '').split('\n').forEach(para => {
      let cur = 0; lines++;
      para.split(/\s+/).filter(Boolean).forEach(word => {
        const ww = word.length * size * em, sp = size * em * 0.5;
        if (cur && cur + sp + ww > w) { lines++; cur = ww; } else cur += (cur ? sp : 0) + ww;
      });
    });
    return Math.max(1, lines);
  }
  function splitHook(h) {
    const words = String(h).trim().split(/\s+/);
    if (words.length <= 3) return ['', words.join(' ')];
    // short hook: last 1-3 words big; long hook: split in half so the big line still reads on its own
    const k = words.length > 6 ? Math.floor(words.length / 2) : Math.min(3, Math.max(1, Math.round(words.length / 3)));
    return [words.slice(0, -k).join(' '), words.slice(-k).join(' ')];
  }

  // Gom từ nhận dạng giọng nói thành câu phụ đề 2-4 chữ, tô *từ khoá* dài nhất.
  function captionChunks(words, offset, keywords) {
    const out = [];
    let cur = [];
    const flush = () => {
      if (!cur.length) return;
      const toks = cur.map(w => w.text);
      let hi = -1, best = 0;
      toks.forEach((t, i) => {
        const clean = t.replace(/[.,!?…]/g, '');
        const score = clean.length + (keywords.some(k => k && k.toLowerCase().includes(clean.toLowerCase()) && clean.length > 1) ? 10 : 0);
        if (clean.length >= 3 && score > best) { best = score; hi = i; }
      });
      const text = toks.map((t, i) => i === hi ? `*${t.replace(/\*/g, '')}*` : t).join(' ');
      out.push({ start: n2(cur[0].t0 + offset), end: n2(cur[cur.length - 1].t1 + offset), text });
      cur = [];
    };
    words.forEach(w => {
      if (cur.length && (cur.length >= 4 || cur.map(x => x.text).join(' ').length + w.text.length > 18 || w.t0 - cur[cur.length - 1].t1 > 0.6)) flush();
      cur.push(w);
      if (/[.!?…]$/.test(w.text)) flush();
    });
    flush();
    // nối liền các câu để chữ không nhấp nháy
    for (let i = 0; i < out.length - 1; i++) if (out[i + 1].start - out[i].end < 0.35) out[i].end = out[i + 1].start;
    return out;
  }

  /* inp = {
       data: phong-cach.json, kieu, nganh, tong (id),
       media: [{name, kind:'video'|'image'|'audio', duration, hasAudio}],
       info: {shop, sanPham, giaCu, giaMoi, loiIch:[], hook, cta},
       transcripts: {fileName: [{t0,t1,text}]},
       captions: true, duration: giây mong muốn, music: tên file nhạc
     } */
  const tuCuaCau = text => String(text || '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const khoaCau = text => tuCuaCau(text).join(' ');

  function doanNguon(m) {
    const duration = Number(m.duration);
    const from = Math.max(0, Number(m.in) || 0);
    const to = Math.min(duration, Number(m.out) || duration);
    if (!(to > from)) return [];
    return (m.bo || []).reduce((parts, [a, b]) =>
      b > a ? parts.flatMap(([x, y]) => a >= y || b <= x ? [[x, y]] :
        [[x, Math.min(a, y)], [Math.max(x, b), y]].filter(([u, v]) => v - u >= .1)) : parts, [[from, to]]);
  }

  function ghepCanhTheoLoi(voice, cues, total, khung, color, speed = 1, media = [], tongQuan = []) {
    const clips = [], actual = (voice.words || []).flatMap(word =>
      tuCuaCau(word.text).map(text => ({ text, t0: word.t0 })));
    const expected = cues.flatMap(cue => tuCuaCau(cue.cau));
    const exactWords = expected.length > 0 && expected.length === actual.length &&
      expected.every((word, i) => word === actual[i].text);
    let offset = 0;
    const times = exactWords ? cues.map(cue => {
      const t = actual[offset]?.t0;
      offset += tuCuaCau(cue.cau).length;
      return t;
    }) : [];
    if (!exactWords && voice.segments?.length === cues.length &&
        voice.segments.every((segment, i) => khoaCau(segment.text) === khoaCau(cues[i].cau)))
      times.push(...voice.segments.map(segment => segment.t0));
    const taoBroll = ({ media: m, from, to }, dur, rate = 1) => {
      if (m.kind === 'image') return { type: 'image', file: m.name, dur, kenburns: false, fit: vuaKhung(m, khung), transition: 'none' };
      const len = Math.min(to - from, dur * rate);
      return { type: 'video', file: m.name, in: from, out: from + len, speed: len / dur,
        mute: true, volume: 1, fit: vuaKhung(m, khung), transition: 'none' };
    };
    const coTheDung = m => m.kind === 'image' || (m.kind === 'video' && doanNguon(m).some(([a, b]) => b - a >= .1));
    const chung = tongQuan.filter(m => m && coTheDung(m));
    const ds = chung.length ? chung : media.filter(coTheDung);
    let vong = 0;
    const bu = dur => {
      const last = clips.at(-1);
      if (dur < .1 && last) {
        if (last.type === 'video') {
          const sourceDur = last.out - last.in;
          last.speed = sourceDur / (sourceDur / last.speed + dur);
        } else last.dur = n2(last.dur + dur);
        return;
      }
      if (dur < .1) return;
      if (!ds.length) { clips.push({ type: 'color', color, dur, transition: 'none' }); return; }
      let con = Math.round(dur * 100);
      while (con >= 10) {
        const m = ds[vong++ % ds.length];
        const doan = m.kind === 'video' ? doanNguon(m).reduce((x, y) => y[1] - y[0] > x[1] - x[0] ? y : x) : [0, 4];
        const [from, to] = doan;
        const co = Math.min(con, Math.max(10, Math.min(400, Math.floor((to - from) * 100))));
        const lay = con - co < 10 ? con : co;
        clips.push(taoBroll({ media: m, from, to }, lay / 100));
        con -= lay;
      }
    };
    if (times.length !== cues.length ||
        times.some((t, i) => !Number.isFinite(t) || t < 0 || t >= total || (i > 0 && t - times[i - 1] < .1))) {
      bu(total);
      return { clips, tong: cues.length, khop: 0, duPhong: cues.length, nen: ds.length ? 0 : cues.length };
    }
    let khop = 0, thieu = 0;
    const hetLoi = n2(Math.min(total, voice.duration + .3));
    for (const [i, cue] of cues.entries()) {
      const start = i === 0 ? 0 : n2(times[i]), end = times[i + 1] == null ? hetLoi : n2(times[i + 1]);
      const dur = n2(end - start), m = cue.media;
      let canh;
      if (m?.kind === 'image') {
        canh = { type: 'image', file: m.name, dur, kenburns: false, fit: vuaKhung(m, khung) };
      } else if (m?.kind === 'video' && Number.isFinite(cue.t)) {
        const bo = m.bo || [];
        const min = Math.max(+m.in || 0, cue.t - 1.4);
        const max = Math.min(+m.out || +m.duration, +m.duration, cue.t + 1.4);
        if (!bo.some(([a, b]) => cue.t >= a && cue.t <= b)) {
          const a = Math.max(min, ...bo.filter(([, b]) => b <= cue.t).map(([, b]) => b));
          const b = Math.min(max, ...bo.filter(([a]) => a >= cue.t).map(([a]) => a));
          const rate = Math.min(4, Math.max(.25, +speed || 1));
          const use = Math.min(dur, Math.floor((b - a) / Math.min(rate, .5) * 100) / 100);
          if (use >= .1 && a <= cue.t && b >= cue.t) {
            const len = Math.min(b - a, use * rate);
            const from = Math.max(a, Math.min(b - len, cue.t - len / 2));
            canh = { type: 'video', file: m.name, in: from, out: from + len,
              speed: len / use, mute: true, volume: 1, fit: vuaKhung(m, khung) };
          }
        }
      }
      if (!canh) { bu(dur); thieu++; continue; }
      const dai = canh.type === 'image' ? canh.dur : (canh.out - canh.in) / canh.speed;
      clips.push({ ...canh, transition: 'none' });
      khop++;
      if (n2(dur - dai) > 0) { bu(n2(dur - dai)); if (dur - dai >= .1) thieu++; }
    }
    if (n2(total - hetLoi) > 0) bu(n2(total - hetLoi));
    return { clips, tong: cues.length, khop, duPhong: thieu, nen: ds.length ? 0 : thieu };
  }

  function build(inp) {
    const D = inp.data;
    const kieu = D.kieu_video.find(x => x.id === inp.kieu) || D.kieu_video[0];
    const nganh = D.nganh_hang.find(x => x.id === inp.nganh) || D.nganh_hang[0];
    const tong = D.tong_cam_xuc.find(x => x.id === inp.tong) || D.tong_cam_xuc[0];
    const info = inp.info || {};
    const media = inp.media || [];
    const vids = media.filter(m => m.kind === 'video');
    const imgs = media.filter(m => m.kind === 'image');
    const transcripts = inp.transcripts || {};
    // 📝 lệnh của khách (ô Yêu cầu / ghi chú): khung và độ dài khách ra lệnh đứng trên lựa chọn của dự án / của bảng
    const L = chuanLenh(inp.lenh);
    const khung = L.khung || inp.khung;
    const duration = L.do_dai || inp.duration;

    const [dispFont, dispW, bodyFont, bodyW] = FONT_BY_TONE[tong.id] || FONT_BY_TONE['nang-dong'];
    const indFont = FONT_BY_INDUSTRY[nganh.id];
    const display = indFont ? indFont[0] : dispFont, displayW = indFont ? indFont[1] : dispW;
    const accentRaw = [...nganh.mau].sort((a, b) => saturation(b) - saturation(a))[0];
    const accent = ['nang-dong', 'vui-nhon'].includes(tong.id) ? '#FFE14D' : (saturation(accentRaw) > 0.35 ? accentRaw : '#FFE14D');
    const dark = [...nganh.mau].sort((a, b) => parseInt(a.slice(1), 16) - parseInt(b.slice(1), 16))[0];
    let transitions = TRANS_BY_TONE[tong.id] || ['flash'];
    if (!L.zoom) { transitions = transitions.filter(k => !ZOOM_TR.includes(k)); if (!transitions.length) transitions = ['none']; }   // khách không muốn zoom: không dùng chuyển cảnh phóng / thu
    const anims = ANIM_BY_TONE[tong.id] || ['pop'];
    const p = pace(tong);

    // ---- Cảnh ----
    const vo = inp.voiceover && inp.voiceover.file ? inp.voiceover : null;  // giọng đọc AI theo kịch bản
    const speechWords = vids.reduce((a, v) => a + (transcripts[v.name] || []).length, 0);
    // ✂ khách bật "cắt bỏ đoạn thừa" = clip là người nói: giữ tiếng gốc, dựng theo lời nói (kiểu video nào cũng vậy)
    // inp.giuTieng: khách chọn "Giữ tiếng gốc" trên bảng → dựng theo lời nói dù Claude chọn kiểu video nào (trước đây kiểu ngoài nhóm người nói thì clip bị tắt tiếng)
    const talking = !vo && (TALKING.includes(kieu.id) || inp.catThua || inp.giuTieng) && speechWords > 8;
    const nguyen = L.ghep === 'noi_nguyen';   // khách ra lệnh nối trọn vẹn từng clip theo thứ tự
    const clips = [];
    const captions = [];
    let khopCanh = null;
    let T = targetLen(kieu, duration);
    if (vo) {
      // The script drives the length unless the customer picked one.
      T = inp.canhTheoLoi?.length && !nguyen
        ? Math.max(duration || 0, n2(vo.duration + .3))
        : duration ? Math.max(duration, vo.duration + 0.6) : Math.max(10, vo.duration + 1.5);
      captions.push(...captionChunks(vo.words || [], 0, [info.sanPham, info.shop, ...(info.loiIch || [])]));
    }
    // đoạn khách yêu cầu bỏ (bo = [[giây từ, giây đến]] trên clip gốc): trừ ra khỏi đoạn giữ lại [a, b]
    const truBo = (bo, a, b) => (bo || []).reduce((parts, [x, y]) =>
      parts.flatMap(([p, q]) => y <= p || x >= q ? [[p, q]] : [[p, Math.max(p, x)], [Math.min(q, y), q]].filter(([u, w]) => w - u > 0.3)), [[a, b]]);

    if (vo && !nguyen && inp.canhTheoLoi?.length) {
      khopCanh = ghepCanhTheoLoi(vo, inp.canhTheoLoi, T, khung, dark, inp.tocDoCanh, media, inp.canhTongQuan);
      clips.push(...khopCanh.clips);
    } else if (talking) {
      // Giữ lời nói liền mạch: cắt khoảng lặng đầu/cuối, zoom giật ở mỗi câu.
      const doan = [];
      // phần không nói ở đầu / cuối từng clip: [giây chữ đầu tiên - 0,25, giây chữ cuối + 0,45]
      const noiTu = v => { const w = transcripts[v.name] || []; return w.length ? Math.max(0, w[0].t0 - 0.25) : 0; };
      const noiDen = v => { const w = transcripts[v.name] || []; return w.length ? Math.min(v.duration, w[w.length - 1].t1 + 0.45) : v.duration; };
      // 📝 khách ra lệnh nối nguyên clip: giữ cả phần không nói ấy (f = 0). Có ra lệnh độ dài mà tổng dài hơn thì bớt phần không nói trước,
      // đều các clip (f = tỉ lệ bớt), vẫn dài thì mới rút ngắn phần có lời ở bước catChoVua bên dưới
      let f = 0;
      if (nguyen && L.do_dai) {
        const thua = vids.reduce((s, v) => s + v.duration, 0) - L.do_dai, lang = vids.reduce((s, v) => s + noiTu(v) + v.duration - noiDen(v), 0);
        f = thua <= 0 ? 0 : lang > 0 ? Math.min(1, thua / lang) : 0;
      }
      vids.forEach((v, vi) => {
        const words = transcripts[v.name] || [];
        // ✂ khoảng im lặng đầu clip (mới bấm quay chưa nói): bắt đầu ở chữ đầu tiên, chừa 0,25 giây (⚙ Cài đặt tắt được: inp.giuImDau)
        const a0 = nguyen ? noiTu(v) * f : words.length && !inp.giuImDau ? Math.max(0, words[0].t0 - 0.25) : 0;
        const b0 = nguyen ? v.duration - (v.duration - noiDen(v)) * f : words.length ? Math.min(v.duration, words[words.length - 1].t1 + 0.45) : v.duration;
        // ✂ đã cắt đoạn thừa (à/ờ/ừ, khoảng lặng, câu nói lại): mỗi đoạn giữ lại thành 1 cảnh nối liền (jump cut),
        // cảnh lẻ phóng to nhẹ để che vết nối
        // khách yêu cầu bỏ đoạn (v.bo = [[giây từ, giây đến]] trên clip gốc): trừ ra khỏi các đoạn giữ lại
        const segs = (v.keep && v.keep.length ? v.keep : [[a0, b0]]).flatMap(([a, b]) => truBo(v.bo, a, b));
        segs.forEach(([a, b], si) => doan.push({ v, vi, si, a, b, words }));
      });
      // độ dài khách ra LỆNH trong ghi chú hoặc chọn trên bảng mà lời nói dài hơn: rút ngắn đều các đoạn, cắt sau chữ trọn vẹn
      // (chủ shop 19/11 "sai ngược": giữ tiếng gốc + chọn 30 giây trên video nguồn 53 giây phải ra 30 giây; trước đây máy bỏ qua số trên bảng)
      if (duration) catChoVua(doan, duration);
      let t = 0;
      doan.forEach(({ v, vi, si, a, b, words }) => {
        const local = words.filter(w => (w.t0 + w.t1) / 2 >= a && (w.t0 + w.t1) / 2 <= b)
          .map(w => ({ t0: Math.max(0, w.t0 - a), t1: Math.min(b - a, w.t1 - a), text: w.text }));
        const punches = si % 2 ? [0] : [];
        local.forEach((w, i) => { if (i > 0 && /[.!?…]$/.test(local[i - 1].text)) punches.push(n2(w.t0)); });
        clips.push({ type: 'video', file: v.name, in: n2(a), out: n2(b), mute: false, volume: 1, transition: si ? 'none' : vi ? pick(transitions, vi) : 'none', punches: L.zoom ? punches : [], fit: vuaKhung(v, khung) });
        captions.push(...captionChunks(local, t, [info.sanPham, info.shop, ...(info.loiIch || [])]));
        t += b - a;
      });
      T = t;
    } else if ((vids.length || imgs.length) && nguyen) {
      // 📝 khách ra lệnh nối nguyên: mỗi clip 1 cảnh trọn vẹn theo đúng thứ tự đưa vào (trừ đoạn khách bảo bỏ), không cắt theo nhịp, không lặp lại;
      // có ra lệnh độ dài mà tổng dài hơn thì rút ngắn đều các clip, tổng ngắn hơn thì giữ nguyên (không lặp cảnh cho đủ)
      const doan = [];
      media.filter(m => m.kind === 'video' || m.kind === 'image').forEach(s => {
        if (s.kind === 'image') doan.push({ s, a: 0, b: n2(Math.max(2.5, p * 1.5)) });
        else truBo(s.bo, 0, s.duration).forEach(([a, b]) => doan.push({ s, a, b }));
      });
      catChoVua(doan, duration);
      let t = 0;
      doan.forEach(({ s, a, b }, i) => {
        const transition = i ? pick(transitions, i) : 'none', fit = vuaKhung(s, khung);
        if (s.kind === 'video') clips.push({ type: 'video', file: s.name, in: n2(a), out: n2(b), mute: !!vo || !s.hasAudio || !(kieu.id === 'live-cut' || inp.giuTieng), volume: 1, transition, fit });
        else clips.push({ type: 'image', file: s.name, dur: n2(b - a), kenburns: L.zoom, transition, fit });
        t += b - a;
      });
      T = t;
    } else if (vids.length || imgs.length) {
      // 🔎 đoạn hay: clip có điểm (độ nét, chuyển động, sáng) thì clip đẹp nhất mở đầu, mỗi lần lấy đoạn điểm cao nhất chưa dùng
      const hasScore = vids.some(v => v.diem && v.diem.v && v.diem.v.length);
      const peak = v => v.diem && v.diem.v.length ? Math.max(...v.diem.v) : 0;
      // Claude đã xếp thứ tự clip theo kịch bản (inp.giuThuTu, plan.thu_tu_clip): giữ đúng thứ tự đó, ảnh nằm đúng chỗ Claude xếp
      const srcs = inp.giuThuTu ? media.filter(m => m.kind === 'video' || m.kind === 'image')
        : hasScore ? [...vids.slice().sort((a, b) => peak(b) - peak(a)), ...imgs] : [...vids, ...imgs];
      // đoạn khách yêu cầu bỏ (m.bo) coi như đã dùng: không bao giờ lấy vào video
      const ptr = {}, used = Object.fromEntries(vids.filter(v => v.bo && v.bo.length).map(v => [v.name, v.bo.map(r => r.slice())]));
      const bestFrom = (v, len) => {
        const d = v.diem, u = used[v.name] || [];
        let best = -1, at = null;
        for (let a = 0; a + len <= v.duration + 0.01; a += d.step) {
          if (u.some(([x, y]) => a < y && a + len > x)) continue;
          const vals = d.v.slice(Math.floor(a / d.step), Math.max(Math.floor(a / d.step) + 1, Math.ceil((a + len) / d.step)));
          const m = vals.reduce((s, x) => s + x, 0) / vals.length;
          if (m > best) { best = m; at = a; }
        }
        return at;
      };
      let t = 0, i = 0;
      const toiDa = Math.max(200, Math.ceil(T / Math.max(0.3, p * 0.5)));   // video dài vài phút (khách nhập / ra lệnh độ dài) cần hơn 200 cảnh mới đủ
      while (t < T - 0.3 && i < toiDa) {
        const s = srcs[i % srcs.length];
        const len = n2(Math.min(T - t, p * (0.85 + 0.3 * ((i * 7) % 5) / 4)));
        if (s.kind === 'video') {
          let from = ptr[s.name] == null ? Math.min(0.3, s.duration / 4) : ptr[s.name];
          if (from + len > s.duration) from = 0;
          if (s.diem && s.diem.v && s.diem.v.length) { const b = bestFrom(s, Math.min(len, s.duration)); if (b != null) from = b; }
          for (let k = 0; k < 5; k++) { const r = (s.bo || []).find(([x, y]) => from < y && from + len > x); if (!r) break; from = r[1]; }
          if (from > s.duration - 0.3) from = 0;
          const use = Math.min(len, s.duration - from);
          (used[s.name] = used[s.name] || []).push([from, from + use]);
          clips.push({ type: 'video', file: s.name, in: n2(from), out: n2(from + use), mute: !!vo || !s.hasAudio || !(kieu.id === 'live-cut' || inp.giuTieng), volume: 1, transition: i ? pick(transitions, i) : 'none', fit: vuaKhung(s, khung) });
          ptr[s.name] = from + use;
          t += use;
        } else {
          clips.push({ type: 'image', file: s.name, dur: n2(len * 1.15), kenburns: L.zoom, transition: i ? pick(transitions, i) : 'none', fit: vuaKhung(s, khung) });
          t += len * 1.15;
        }
        i++;
      }
      T = t;
    } else {
      // Không có clip: video chữ động trên nền màu ngành.
      const parts = 3;
      for (let i = 0; i < parts; i++) clips.push({ type: 'color', color: i % 2 ? nganh.mau[1] : dark, dur: n2(T / parts), transition: i ? pick(transitions, i) : 'none' });
    }

    // bộ lọc màu hợp ngành (70% cho tự nhiên; khách đổi trong ◐ Bộ lọc)
    const LOC = { 'my-pham': 'hong', 'thoi-trang': 'han', 'do-an': 'ngon', 'gia-dung': 'bright', 'cong-nghe': 'cool', 'me-be': 'mem', 'suc-khoe': 'tuoi', 'bat-dong-san': 'bright',
      'du-lich': 'troi-xanh', 'giao-duc': 'bright', 'xe': 'cine', 'rieng-xe-dap': 'none', 'noi-that': 'kem', 'spa': 'mem', 'cafe': 'ca-phe', 'trang-suc': 'vang-kim', 'thu-cung': 'vivid' };
    if (LOC[nganh.id]) clips.forEach(c => { if (c.type !== 'color') { c.filter = LOC[nganh.id]; c.filterAmt = 70; } });
    // khách không muốn zoom thì không tự gắn hiệu ứng phóng / thu; không muốn hiệu ứng thì không gắn gì
    if (!talking) { const fxs = L.hieu_ung ? (FX_BY_TONE[tong.id] || []).filter(k => L.zoom || !ZOOM_FX.includes(k)) : []; clips.forEach((c, i) => { if (c.type !== 'color' && fxs.length) c.fx = [pick(fxs, i)]; }); }

    // ---- Chữ ----
    const texts = [];
    const base = { font: display, weight: displayW, color: '#ffffff', stroke: 10, strokeColor: '#000000', accent, x: 50 };
    const ctaLen = Math.min(3.2, T * 0.25);
    const ctaAt = n2(T - ctaLen);
    const hookEnd = n2(Math.min(2.8, T * 0.25));

    // Hook
    let hook = info.hook || pick(nganh.hook_mau, 0);
    const oldP = priceNum(info.giaCu), newP = priceNum(info.giaMoi);
    if (kieu.id === 'khuyen-mai' && oldP && newP && newP < oldP) hook = `Giảm ${Math.round((1 - newP / oldP) * 100)}%`;
    const [h1, h2] = splitHook(hook);
    // small line shrinks to stay on one line (~950 px usable width, bold ≈ 0.64 em per char)
    const h1Size = Math.max(44, Math.min(70, Math.floor(950 / (Math.max(1, h1.length) * 0.64))));
    if (h1) texts.push(Object.assign({}, base, { role: 'hook', text: h1, font: bodyFont, weight: bodyW, size: h1Size, stroke: 8, y: 9.5, start: 0, dur: hookEnd, anim: 'slide-up', animOut: 'fade', sfx: '' }));
    // dòng chữ to nằm ngay dưới dòng nhỏ ở phía trên khung (không để giữa màn hình); tính theo số dòng để không đè nhau
    const h2Size = h2.length > 22 ? 96 : h2.length > 12 ? 120 : 150;
    // số dòng thật: ngắt theo từng chữ như trình duyệt, chữ IN HOA đậm rộng ~0.8 em (tính dư để không bao giờ đè dòng trên)
    const h2Lines = soDong(h2.toUpperCase(), h2Size, 0.8, 950 - 24), h1Lines = h1 ? soDong(h1, h1Size, 0.62, 950 - 16) : 0;
    const h2H = (h2Lines * h2Size * 1.15 + 24) / 19.2, h1H = (h1Lines * h1Size * 1.15 + 16) / 19.2;
    const h2Y = n2(h1 ? 9.5 + h1H / 2 + 1.2 + h2H / 2 : 7.5 + h2H / 2);
    texts.push(Object.assign({}, base, { role: 'hook', text: h2, size: h2Size, color: accent, stroke: 12, upper: true, y: h2Y, start: 0.15, dur: n2(hookEnd - 0.15), anim: pick(anims, 0), animOut: 'zoom', sfx: SFX_BY_ANIM[pick(anims, 0)] || 'pop', shadow: true }));

    // Lợi ích đánh số: 💥 nổ bung ở dải TRÊN khung, không để giữa khung đè người + sản phẩm (chủ shop 15/11):
    // mép trên ở 10% khung, cỡ chữ lớn nhất mà khối chữ ≤ 3 dòng và cao ≤ 18% khung, viền đen dày
    const ben = (info.loiIch || []).filter(Boolean).slice(0, 4), coLoiIch = ben.length > 0 && ctaAt - hookEnd > 1.5;
    // Tên sản phẩm (ô nền tối): hiện 4 giây sau hook; có lợi ích (chiếm dải trên) thì nằm dưới phụ đề, ngay trên vùng nút TikTok
    if (info.sanPham) texts.push(Object.assign({}, base, { role: 'label', text: info.sanPham, font: bodyFont, weight: bodyW, size: 58, stroke: 0, bg: 'rgba(0,0,0,0.55)', y: coLoiIch ? 81 : 9.5, start: hookEnd, dur: n2(Math.min(4, Math.max(1, ctaAt - hookEnd))), anim: 'fade', animOut: 'fade', sfx: '' }));
    if (coLoiIch) {
      const span = (ctaAt - hookEnd) / ben.length, fh = khungPx(khung)[1];
      ben.forEach((b, i) => {
        const text = `${i + 1}. ${b}`, dong = sz => soDong(text.toUpperCase(), sz, 0.8, 950 - 28);
        const cao = sz => (dong(sz) * sz * 1.15 + 28) / fh * 100;   // chiều cao khối chữ (% khung), như TranhMat.textBox
        const size = [150, 132, 118, 106, 96, 88, 80].find(sz => dong(sz) <= 3 && cao(sz) <= 18) || 72;
        texts.push(Object.assign({}, base, {
          role: 'benefit', text, size, upper: true, stroke: 14, strokeColor: '#000000', color: i % 2 ? '#ffffff' : (doSang(accent) > 0.55 ? accent : '#FFE14D'),   // màu nhấn tối (nâu, xanh đậm…) khó đọc: dùng vàng sáng
          y: n2(10 + cao(size) / 2), start: n2(hookEnd + i * span + 0.1), dur: n2(Math.min(3.5, span - 0.15)), anim: 'no', animOut: 'zoom', loop: 'chay-sang', sfx: 'bum', sfxVolume: 0.7, shadow: true   // nổ, ánh sáng chạy qua 1 lượt, 3,5 giây rồi tắt
        }));
      });
    }

    // Phụ đề theo lời nói
    if (inp.captions !== false && captions.length) {
      captions.forEach(c => {
        if (c.end <= c.start) return;
        texts.push({ role: 'caption', text: c.text, font: display, weight: displayW, size: 74, color: '#ffffff', accent, stroke: 9, strokeColor: '#000000', x: 50, y: 72, w: 84, start: c.start, dur: n2(c.end - c.start), anim: 'pop', animOut: 'none', sfx: '' });
      });
    }

    // Cảnh kết: giá + nút kêu gọi
    const overlays = [{ start: ctaAt, dur: n2(T - ctaAt), color: '#000000', opacity: clips.some(c => c.type !== 'color') ? 0.55 : 0 }];
    let ctaY = 52;
    if (info.giaMoi) {
      if (info.giaCu) texts.push(Object.assign({}, base, { role: 'price', text: info.giaCu, font: bodyFont, weight: bodyW, size: 76, stroke: 0, color: '#c9d1d9', strike: true, y: 33, start: ctaAt, dur: n2(T - ctaAt), anim: 'fade', animOut: 'none', sfx: '' }));
      texts.push(Object.assign({}, base, { role: 'price', text: info.giaMoi, size: 190, color: accent, stroke: 12, y: 43, start: n2(ctaAt + 0.3), dur: n2(T - ctaAt - 0.3), anim: 'zoom-out', animOut: 'none', loop: 'shake', sfx: 'ting', shadow: true }));
      ctaY = 56;
    }
    const cta = info.cta || (CART.includes(kieu.id) ? 'Bấm giỏ hàng 🛒' : BOOKING.includes(nganh.id) ? 'Inbox đặt lịch ngay' : kieu.id === 'tvc-15s' ? (info.shop || 'Theo dõi ngay') : 'Follow để xem thêm');
    texts.push(Object.assign({}, base, { role: 'cta', text: cta, font: bodyFont, weight: 900, size: 64, stroke: 0, bg: '#FF3B5C', color: '#ffffff', y: ctaY, start: n2(ctaAt + 0.8), dur: n2(T - ctaAt - 0.8), anim: 'pop', animOut: 'none', loop: 'pulse', sfx: 'pop' }));
    // Shop name sits above the price so it never collides with captions (y≈66%).
    if (info.shop && kieu.id !== 'tvc-15s') texts.push(Object.assign({}, base, { role: 'label', text: info.shop, font: bodyFont, weight: bodyW, size: 50, stroke: 0, color: '#ffffff', y: info.giaMoi ? 24 : 64, start: n2(ctaAt + 1.1), dur: n2(T - ctaAt - 1.1), anim: 'fade', animOut: 'none', sfx: '' }));
    ketVaoDaiMo(texts.filter(t => t.start >= ctaAt - 0.01 && ['price', 'cta', 'label'].includes(t.role)), clips, ctaAt, media, khung);

    const audio = [];
    if (vo) audio.push({ kind: 'voice', file: vo.file, start: 0, dur: n2(vo.duration), volume: 1 });
    if (inp.music) audio.push({ kind: 'music', file: inp.music, start: 0, volume: talking || vo ? 0.12 : 0.35 });

    const model = {
      ...(khopCanh ? { canhTheoLoi: { tong: khopCanh.tong, khop: khopCanh.khop, duPhong: khopCanh.duPhong, nen: khopCanh.nen } } : {}),
      name: (info.sanPham || info.shop || 'video').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video',
      style: { kieu: kieu.id, nganh: nganh.id, tong: tong.id }, khung: L.khung ? (L.khung === '9:16' ? undefined : L.khung) : (inp.khung || undefined),
      bg: '#000000', clips, texts, overlays, audio, transitionSfx: true,
      sfxPack: ['khuyen-mai', 'affiliate', 'live-cut'].includes(kieu.id) ? 'ban-hang' : ({ 'nang-dong': 'soi-dong', 'sang-trong': 'dien-anh', 'vui-nhon': 'vui-nhon', 'nhe-nhang': 'nhe-nhang', 'cam-xuc': 'dien-anh' }[tong.id] || ''),
      theme: { display, displayW, body: bodyFont, bodyW, accent, dark }
    };
    thuaChuyenCanh(model);
    botLoeSang(model);
    // 📝 khách có ra lệnh: bỏ đúng những thứ khách bảo bỏ (chữ máy tự thêm, zoom, nhạc, tiếng hiệu ứng…) và ghi lệnh vào dự án
    if (coLenh(L)) { apLenh(model, L); model.lenh = L; }
    return model;
  }

  /* Bớt chuyển cảnh: phần lớn chỗ nối là cắt thẳng (kiểu TikTok). Chỉ giữ hiệu ứng ở chỗ cách lần trước ≥ cach giây
     (sang clip khác) hoặc ≥ cach × 1.6 (cùng 1 clip), không ở cảnh quá ngắn; tiếng chuyển cảnh còn thưa hơn: ≥ cachAm giây
     mới có 1 tiếng, chỗ khác trSfx = 'none' (âm khách tự chọn cho 1 chỗ nối thì giữ).
     doi(i): chọn kiểu cho chỗ nối được giữ (gắn mới); bỏ trống = chỉ bớt các chuyển cảnh đang có. Trả về số chuyển cảnh còn lại. */
  function thuaChuyenCanh(model, { cach = 5, cachAm = 10, doi } = {}) {
    const cl = model.clips || [], dai = c => c.type === 'video' ? Math.max(0.1, (c.out - c.in) / (c.speed || 1)) : Math.max(0.1, c.dur || 2);
    let t = 0, truoc = 0, truocAm = -1e9, con = 0;
    cl.forEach((c, i) => {
      const s = t; t += dai(c);
      if (c.trSfxTu) { delete c.trSfx; delete c.trSfxTu; }   // chỗ máy tự tắt tiếng lần trước: xét lại
      const co = i > 0 && (doi || (c.transition && c.transition !== 'none'));
      if (!co || s - truoc < (c.file && c.file === cl[i - 1].file ? cach * 1.6 : cach) || t - s < 0.6) { c.transition = 'none'; if (c.trSfx !== 'none') delete c.trSfx; return; }
      if (doi) c.transition = doi(i);
      truoc = s; con++;
      if ((c.trSfx && c.trSfx !== 'none') || (c.trSfx !== 'none' && s - truocAm >= cachAm)) truocAm = s;
      else if (c.trSfx !== 'none') { c.trSfx = 'none'; c.trSfxTu = 1; }
    });
    let loe = 0;   // chuyển cảnh chớp trắng / lóe / chớp màu: chỉ giữ LOE_TOI_DA chỗ đầu
    cl.forEach((c, i) => { if (i > 0 && LOE_TR[c.transition] && ++loe > LOE_TOI_DA) c.transition = LOE_TR[c.transition]; });
    return con;
  }

  /* Sáng lóe cả video ≤ toiDa lần, tính chung chuyển cảnh lóe, hiệu ứng cảnh Nháy sáng / Lóe sáng, chữ hiện kiểu Lóe sáng và vệt sáng
     chạy qua chữ: giữ các lần đầu theo thời gian, chỗ sau đổi sang kiểu không lóe. Dùng sau khi máy / Claude dựng xong. Trả số lần còn lại. */
  function botLoeSang(model, { toiDa = LOE_TOI_DA } = {}) {
    const cl = model.clips || [], dai = c => c.type === 'video' ? Math.max(0.1, (c.out - c.in) / (c.speed || 1)) : Math.max(0.1, c.dur || 2);
    const ds = []; let t = 0;   // [giây, đổi sang kiểu không lóe]
    cl.forEach((c, i) => {
      if (i > 0 && LOE_TR[c.transition]) ds.push([t, () => { c.transition = LOE_TR[c.transition]; }]);
      (Array.isArray(c.fx) ? c.fx : []).forEach((f, k) => { if (LOE_FX[f]) ds.push([t + 0.01, () => { c.fx[k] = LOE_FX[f]; }]); });
      t += dai(c);
    });
    (model.texts || []).forEach(x => {
      if (x.anim === 'loe-sang') ds.push([x.start || 0, () => { x.anim = 'fade'; if (x.sfx === 'lap-lanh') x.sfx = ''; }]);
      if (x.loop === 'chay-sang') ds.push([(x.start || 0) + 0.2, () => { delete x.loop; }]);
    });
    ds.sort((a, b) => a[0] - b[0]).slice(toiDa).forEach(([, doi]) => doi());
    return Math.min(ds.length, toiDa);
  }

  return { build, ghepCanhTheoLoi, khoaCau, captionChunks, splitHook, thuaChuyenCanh, botLoeSang, vuaKhung, chuanLenh, coLenh, apLenh, ZOOM_FX, ZOOM_TR };
});
