/* ✂ Tự edit video nói: từ 1 clip quay thô (người nói vào camera) -> tìm chỗ cắt (à/ờ/ừ, khoảng lặng, câu nói hỏng
   rồi nói lại) và dựng dự án có zoom giật, phụ đề, chữ nhấn, sticker theo từ khoá, hiệu ứng, âm thanh, nhạc nền.
   Dùng chung cho Studio (trình duyệt) và lệnh tao-video tu-edit. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./tu-dong.js'));
  else root.TuEdit = factory(root.TuDong);
})(typeof self !== 'undefined' ? self : this, function (TuDong) {
  const n2 = x => Math.round(x * 100) / 100;
  const clean = s => String(s || '').toLowerCase().normalize('NFC').replace(/[.,!?…:;"'“”()\-]/g, '').trim();

  // Tiếng ậm ừ: luôn cắt. "à/a" chỉ cắt khi đứng riêng (có ngắt hơi trước hoặc sau).
  const FILLER = /^(ờ+m*|ơ+m*|ừ+m*|ư+m*|ừa|ậm+|ầm+|ập|ậm ừ|hừm+|hmm+|uhm+|um+|ừ ừ|ờ ờ)$/;
  const FILLER_SOFT = /^(à+|a+|ạ+h|ơi ơi)$/;

  /* Từ khoá -> sticker + âm thanh (+ chữ to khi big). Thứ tự = ưu tiên. */
  const KEYWORDS = [
    [/kinh khủng|khủng khiếp|quá đỉnh|đỉnh|bá đạo|wow|ghê/, '🤯', 'boing', true],
    [/miễn phí|free|tặng|quà/, '🎁', 'ting', true],
    [/tiền|giá|rẻ|đồng|triệu|nghìn|ngàn|doanh thu|lãi|lời/, '💰', 'ting', false],
    [/tự động|\bai\b|robot|máy làm/, '🤖', 'magic', true],
    [/nhanh|tốc độ|liền|ngay lập tức|một phát/, '⚡', 'woosh', false],
    [/tăng|bùng nổ|x2|gấp đôi|gấp/, '📈', 'woosh', false],
    [/giảm|mất|lỗ/, '📉', 'bum', false],
    [/đơn hàng|chốt đơn|đơn|giao hàng|ship/, '📦', 'pop', false],
    [/khách|người dùng|mọi người/, '👥', 'pop', false],
    [/điện thoại|app|ứng dụng/, '📱', 'pop', false],
    [/web|trang web|website/, '🌐', 'pop', false],
    [/video|quay|clip/, '🎬', 'chup-anh', false],
    [/thời gian|giờ|phút|năm trời|cả ngày/, '⏰', 'tick', false],
    [/sai|không được|đừng|cấm|lỗi/, '❌', 'bum', false],
    [/đúng|chuẩn|được luôn|ok|xong/, '✅', 'ting', false],
    [/bí mật|bí quyết|mẹo/, '🤫', 'magic', true],
    [/chú ý|quan trọng|lưu ý/, '⚠️', 'bum', true],
    [/hot|cháy|xu hướng|trend/, '🔥', 'woosh', false],
    [/yêu|thích|tim/, '❤️', 'pop', false],
    [/cười|vui|hài/, '😂', 'boing', false],
    [/học|kiến thức|công nghệ/, '🧠', 'magic', false],
    [/chuột|máy tính|laptop/, '💻', 'pop', false]
  ];
  const STICKER_ANIMS = ['pop', 'bounce', 'spin', 'pop'];

  // ---------- 1. Tìm chỗ cắt ----------
  /* words: [{t0,t1,text}] (giây, theo file gốc); silences: [[a,b]]; dur: độ dài gốc */
  function plan(words, silences, dur, opts) {
    opts = Object.assign({ minSilence: 0.3, keepPad: 0.07, lead: 0.2, tail: 0.35 }, opts || {});
    const W = words.filter(w => w.text && w.t1 > w.t0);
    const cut = [], why = { filler: 0, silence: 0, restart: 0, repeat: 0 };
    const add = (a, b, k) => { a = Math.max(0, a); b = Math.min(dur, b); if (b - a > 0.04) { cut.push([a, b]); if (k) why[k]++; } };

    // à / ờ / ừ
    const drop = new Set();
    W.forEach((w, i) => {
      const c = clean(w.text);
      const gapB = i ? w.t0 - W[i - 1].t1 : 1, gapA = i < W.length - 1 ? W[i + 1].t0 - w.t1 : 1;
      if (FILLER.test(c) || (FILLER_SOFT.test(c) && (gapB > 0.1 || gapA > 0.1 || /[,.…]$/.test(w.text)))) drop.add(i);
    });
    // lặp từ: "mình mình", "cái cái"
    W.forEach((w, i) => { if (i && !drop.has(i - 1) && clean(w.text) && clean(w.text) === clean(W[i - 1].text) && w.t0 - W[i - 1].t1 < 0.6) { drop.add(i - 1); why.repeat++; } });
    // câu nói hỏng rồi nói lại: cụm trước có cùng 2-3 chữ đầu với cụm ngay sau -> bỏ cụm trước
    const phrases = [];
    let cur = [];
    W.forEach((w, i) => {
      if (cur.length && (w.t0 - W[cur[cur.length - 1]].t1 > 0.35)) { phrases.push(cur); cur = []; }
      cur.push(i);
      if (/[.!?…]$/.test(w.text)) { phrases.push(cur); cur = []; }
    });
    if (cur.length) phrases.push(cur);
    const head = (p, k) => p.filter(i => !drop.has(i)).slice(0, k).map(i => clean(W[i].text)).join(' ');
    for (let k = 0; k < phrases.length - 1; k++) {
      const a = phrases[k], b = phrases[k + 1];
      const n = Math.min(3, a.length, b.length);
      if (n >= 2 && head(a, n) === head(b, n) && a.length <= b.length + 2) {
        a.forEach(i => drop.add(i));
        add(W[a[0]].t0 - 0.05, W[a[a.length - 1]].t1 + 0.05, 'restart');
      }
    }
    drop.forEach(i => { if (!cut.some(([x, y]) => x <= W[i].t0 && y >= W[i].t1)) add(W[i].t0 - 0.02, W[i].t1 + 0.02, FILLER.test(clean(W[i].text)) || FILLER_SOFT.test(clean(W[i].text)) ? 'filler' : ''); });

    // khoảng lặng giữa câu: chừa lại một chút hơi thở
    (silences || []).forEach(([a, b]) => { if (b - a >= opts.minSilence) add(a + opts.keepPad, b - opts.keepPad, 'silence'); });
    // đầu / cuối clip
    const kept = W.filter((w, i) => !drop.has(i));
    if (kept.length) { add(0, kept[0].t0 - opts.lead); add(kept[kept.length - 1].t1 + opts.tail, dur); }

    // gộp các đoạn cắt -> các đoạn giữ lại
    cut.sort((x, y) => x[0] - y[0]);
    const merged = [];
    cut.forEach(c => { const m = merged[merged.length - 1]; if (m && c[0] <= m[1] + 0.05) m[1] = Math.max(m[1], c[1]); else merged.push(c.slice()); });
    const keep = [];
    let t = 0;
    merged.forEach(([a, b]) => { if (a - t > 0.15) keep.push([n2(t), n2(a)]); t = Math.max(t, b); });
    if (dur - t > 0.15) keep.push([n2(t), n2(dur)]);

    // chuyển giờ gốc -> giờ video mới
    const offs = [];
    let acc = 0;
    keep.forEach(([a, b]) => { offs.push([a, b, acc]); acc += b - a; });
    const map = x => { for (const [a, b, o] of offs) if (x >= a - 1e-3 && x <= b + 1e-3) return o + (Math.min(Math.max(x, a), b) - a); return null; };
    const outWords = [];
    W.forEach((w, i) => {
      if (drop.has(i)) return;
      const m = (w.t0 + w.t1) / 2;
      if (map(m) == null) return;
      const t0 = map(Math.max(w.t0, offs.find(o => m >= o[0] && m <= o[1])[0])), t1 = map(Math.min(w.t1, offs.find(o => m >= o[0] && m <= o[1])[1]));
      outWords.push({ t0: n2(t0), t1: n2(Math.max(t1, t0 + 0.05)), text: w.text });
    });
    const joins = offs.slice(1).map(o => n2(o[2]));
    return { keep, words: outWords, joins, total: n2(acc), before: n2(dur), stats: Object.assign(why, { cuts: merged.length }) };
  }

  // ---------- 2. Dựng hiệu ứng ----------
  /* inp = {file, total, words, joins, data, tong, nganh, info:{shop,sanPham,cta}, music, captions} */
  function build(inp) {
    const D = inp.data || { kieu_video: [{ id: 'vlog' }], nganh_hang: [{ id: 'x', mau: ['#111111', '#333333'] }], tong_cam_xuc: [{ id: 'nang-dong' }] };
    const tong = (D.tong_cam_xuc.find(x => x.id === inp.tong) || D.tong_cam_xuc[0]).id;
    const words = inp.words || [], T = inp.total, info = inp.info || {};
    const FONTS = { 'sang-trong': ['Playfair Display', 800], 'vui-nhon': ['Bangers', 400], 'nhe-nhang': ['Quicksand', 700], 'cam-xuc': ['Lora', 700] };
    const [font, fw] = FONTS[tong] || ['Montserrat', 900];
    const accent = '#FFE14D';
    const texts = [], stickers = [], fx = [], audio = [];

    // Zoom giật ở mỗi chỗ cắt: che vết nối, giữ nhịp nhanh (không quá dày).
    const punches = [];
    let last = -9;
    (inp.joins || []).forEach(j => { if (j - last >= 1.4 && j < T - 0.5) { punches.push(j); last = j; } });
    const clips = [{ type: 'video', file: inp.file, in: 0, out: T, mute: false, volume: 1, transition: 'none', punches }];

    // Câu đầu = hook to trên đầu video. Câu dài: lấy tới chỗ ngắt hơi/dấu phẩy đầu tiên (≥ 4 chữ), tối đa 8 chữ.
    const firstEnd = words.findIndex(w => /[.!?…]$/.test(w.text));
    let hn = firstEnd >= 0 ? firstEnd + 1 : Math.min(8, words.length);
    if (hn > 9) {
      hn = 8;
      for (let i = 3; i < 8 && i < words.length - 1; i++) if (/,$/.test(words[i].text) || words[i + 1].t0 - words[i].t1 > 0.18) { hn = i + 1; break; }
    }
    const hookWords = words.slice(0, hn);
    const hookEnd = hookWords.length ? Math.min(3.5, hookWords[hookWords.length - 1].t1 + 0.3) : 0;
    if (hookWords.length >= 3) {
      const h = hookWords.map(w => w.text).join(' ').replace(/[.,…]$/, '') + (hn < (firstEnd >= 0 ? firstEnd + 1 : hn) ? '…' : '');
      const size = h.length > 40 ? 64 : h.length > 26 ? 76 : 92;
      // highlight a number or keyword, else the longest word
      const kw = hookWords.find(w => /\d/.test(w.text)) || hookWords.find(w => KEYWORDS.some(([re]) => re.test(clean(w.text)))) ||
        [...hookWords].sort((a, b) => clean(b.text).length - clean(a.text).length)[0];
      const marked = hookWords.map(w => w === kw ? `*${w.text.replace(/[.,…]$/, '')}*` : w.text).join(' ').replace(/[.,…]$/, '') + (h.endsWith('…') ? '…' : '');
      texts.push({ role: 'hook', text: marked, font, weight: fw, size, color: '#ffffff', accent, stroke: 10, strokeColor: '#000000',
        upper: true, x: 50, y: 17, w: 90, start: 0.05, dur: n2(Math.max(1.5, hookEnd)), anim: 'zoom-out', animOut: 'fade', sfx: 'woosh', shadow: true });
      fx.push({ type: 'leak', start: 0, dur: 1.3 });
    }

    // Phụ đề từng cụm, tô màu từ khoá.
    if (inp.captions !== false) {
      const caps = TuDong.captionChunks(words, 0, [info.sanPham, info.shop].filter(Boolean));
      caps.forEach((c, i) => {
        if (c.end <= c.start || c.start < hookEnd - 0.2) return;
        texts.push({ role: 'caption', text: c.text, font, weight: fw, size: 76, color: '#ffffff', accent, stroke: 10, strokeColor: '#000000',
          x: 50, y: 70, w: 86, start: c.start, dur: n2(c.end - c.start), anim: i % 3 === 2 ? 'bounce' : 'pop', animOut: 'none', sfx: '' });
      });
    }

    // Sticker + âm thanh + chữ to theo từ khoá (cách nhau ≥ 2.4 giây, chữ to ≥ 6 giây).
    // A match must start at word i: one word ("ai") or two ("tự động", "miễn phí").
    let lastSt = -9, lastBig = -9, side = 0;
    const text = words.map(w => clean(w.text)), lastEmoji = {};
    words.forEach((w, i) => {
      if (w.t0 < hookEnd || w.t0 > T - 2.5 || w.t0 - lastSt < 2.4) return;
      let hit = null, span = 1;
      for (const k of KEYWORDS) {
        const one = text[i].match(k[0]), two = i + 1 < words.length && !/[.!?…,]$/.test(w.text) ? (text[i] + ' ' + text[i + 1]).match(k[0]) : null;
        if (one && one.index === 0 && one[0].length >= Math.min(2, text[i].length)) { hit = k; break; }
        if (two && two.index === 0 && two[0].length > text[i].length) { hit = k; span = 2; break; }
      }
      if (!hit) return;
      const [, emoji, sfx, big] = hit;
      if (w.t0 - (lastEmoji[emoji] == null ? -99 : lastEmoji[emoji]) < 15) return;  // same sticker at most every 15 s
      lastSt = w.t0; lastEmoji[emoji] = w.t0;
      // sides of the frame, clear of the face; left side preferred (TikTok buttons sit on the right)
      const left = side++ % 3 !== 2;
      stickers.push({ emoji, start: n2(Math.max(0, w.t0 - 0.05)), dur: 1.5, x: left ? 16 : 80, y: left ? 34 : 30, size: 150, anim: STICKER_ANIMS[side % STICKER_ANIMS.length], burst: true });
      audio.push({ kind: 'sfx', file: sfx + '.mp3', start: n2(Math.max(0, w.t0 - 0.05)), volume: 0.7 });
      if (big && w.t0 - lastBig >= 6) {
        lastBig = w.t0;
        const phrase = words.slice(i, i + span).map(x => x.text.replace(/[.,!?…]/g, '')).join(' ');
        texts.push({ role: 'emph', text: phrase, font, weight: fw, size: 130, color: accent, stroke: 12, strokeColor: '#000000', upper: true,
          x: 50, y: 22, w: 92, start: n2(w.t0), dur: 1.2, anim: 'glitch', animOut: 'zoom', sfx: '', shadow: true });
      }
    });

    // Cuối video: nút follow trên đầu khung (không che mặt); thanh tiến trình dưới đáy giữ người xem tới cuối.
    if (T > 8) texts.push({ role: 'cta', text: info.cta || 'Follow để xem thêm 👆', font: 'Be Vietnam Pro', weight: 900, size: 62, color: '#ffffff', stroke: 0, bg: '#FF3B5C',
      x: 50, y: 20, start: n2(T - 2.2), dur: 2.2, anim: 'pop', animOut: 'none', loop: 'pulse', sfx: 'pop' });
    fx.push({ type: 'progress', start: 0, dur: T, color: accent });
    (inp.joins || []).forEach((j, k) => { if (k % 6 === 5 && j > hookEnd && j < T - 2) fx.push({ type: 'leak', start: n2(Math.max(0, j - 0.15)), dur: 0.9 }); });

    if (inp.music) audio.push({ kind: 'music', file: inp.music, start: 0, volume: inp.musicVolume || 0.09 });
    const name = String(inp.file).replace(/(-edit)?\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video';
    return {
      name: name + '-edit', style: { kieu: 'vlog', tong }, bg: '#000000', clips, texts, overlays: [], stickers, fx, audio, transitionSfx: true,
      theme: { display: font, displayW: fw, body: 'Be Vietnam Pro', bodyW: 900, accent, dark: '#111111' }
    };
  }

  return { plan, build, KEYWORDS };
});
