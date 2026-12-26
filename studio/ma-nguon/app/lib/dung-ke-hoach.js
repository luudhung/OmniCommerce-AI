/* 🔥 Dựng video theo kế hoạch AI edit (kế hoạch của /api/job/ai-edit, edit-2027, edit-chatgpt, hay ai-chot của skill Dinh Hung Luu).
   Dùng chung cho Studio (runAiEdit trong index.html) và lệnh node `tao-video ai-dung` (ai-dung.mjs): 1 bản duy nhất, 2 bên dựng ra giống nhau.
   Phần đụng tới máy (nghe lời, chấm điểm khung hình, giọng đọc, lấy nhạc, dò nhịp, dò mặt) do bên gọi đưa vào qua io. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./dung-video.js'), require('./tu-dong.js'));
  else root.DungKeHoach = factory(root.DungVideo, root.TuDong);
})(typeof self !== 'undefined' ? self : this, function (DungVideo, TuDong) {
  const clone = o => JSON.parse(JSON.stringify(o));
  const r2 = x => Math.round(x * 100) / 100;

  const CAPTION_STYLES = [
    {name: 'TikTok trắng', p: {font: 'Be Vietnam Pro', weight: 900, color: '#ffffff', stroke: 9, bg: '', accent: '#FFE14D', size: 74}},
    {name: 'Nền đen', p: {font: 'Be Vietnam Pro', weight: 800, color: '#ffffff', stroke: 0, bg: 'rgba(0,0,0,.6)', accent: '#25F4EE', size: 66}},
    {name: 'Khối vàng', p: {font: 'Montserrat', weight: 900, color: '#FFE14D', stroke: 10, bg: '', accent: '#ffffff', size: 80}},
    {name: 'Vui nhộn', p: {font: 'Baloo 2', weight: 800, color: '#ffffff', stroke: 8, bg: '', accent: '#FF3B5C', size: 80}},
    {name: 'Cao gầy', p: {font: 'Anton', weight: 400, color: '#ffffff', stroke: 8, bg: '', accent: '#FFE14D', size: 86}},
    {name: 'Hồng neon', p: {font: 'Kanit', weight: 800, color: '#ffffff', stroke: 7, bg: '', accent: '#FF4FD8', size: 76}},
    {name: 'Xanh lá', p: {font: 'Lexend', weight: 800, color: '#ffffff', stroke: 0, bg: 'rgba(0,0,0,.6)', accent: '#39FF88', size: 66}},
    {name: 'Hộp trắng', p: {font: 'Plus Jakarta Sans', weight: 800, color: '#111111', stroke: 0, bg: '#ffffff', accent: '#FF3B5C', size: 64}},
    {name: 'Game', p: {font: 'Bungee', weight: 400, color: '#ffffff', stroke: 8, bg: '', accent: '#25F4EE', size: 68}},
    {name: 'Dễ thương', p: {font: 'Grandstander', weight: 900, color: '#ffffff', stroke: 8, bg: '', accent: '#ff8fc7', size: 76}},
    {name: 'Thể thao', p: {font: 'Saira', weight: 900, color: '#ffffff', stroke: 7, bg: '', accent: '#FF6A00', size: 76}},
    {name: 'Sang', p: {font: 'Cormorant Garamond', weight: 700, color: '#ffffff', stroke: 0, bg: 'rgba(0,0,0,.45)', accent: '#F2C46D', size: 76}}
  ];

  // ✍ chữ khách yêu cầu thêm (giây tính trên video thành phẩm). fonts = danh sách font của Studio (fonts.json)
  function themChu(model, list, font, fonts) {
    const T = DungVideo.layout(model).total, th = model.theme || {}, hex = s => /^#[0-9a-f]{6}$/i.test(s || '') ? s : null;
    const fnt = fonts.some(f => f.name === font) ? font : (th.body || 'Be Vietnam Pro'), fo = fonts.find(f => f.name === fnt);
    (list || []).forEach(c => {
      const text = String(c.noi_dung || '').trim().slice(0, 60); if (!text) return;
      let a = +c.bat_dau || 0, b = +c.ket_thuc;
      if (a < 0) a = Math.max(0, T + a);          // số âm = tính từ cuối video
      a = Math.min(a, Math.max(0, T - 1));
      if (!(b > a) || b > T) b = T;
      if (b - a < 0.5) return;
      model.texts.push({role: 'text', text, font: fnt, weight: fo && !fo.variable ? 400 : 900, size: text.length > 24 ? 60 : 78, color: hex(c.mau) || '#FFFFFF',
        stroke: 10, strokeColor: '#000000', accent: th.accent || '#FFE14D', x: 50, y: {tren: 30, giua: 46, duoi: 62}[c.vi_tri] || 46, w: 90,
        start: +a.toFixed(2), dur: +(b - a).toFixed(2), anim: 'pop', animOut: 'fade', sfx: 'pop', shadow: true});
    });
  }

  // ⏩ tốc độ hình theo yêu cầu. Có lời nói: nhanh / chậm cả tiếng, dời chữ theo. Không lời: giữ độ dài từng cảnh, lấy đoạn gốc dài / ngắn hơn.
  // thongTin(tên file) → {duration, …} của file trong media
  function tocDoVideo(model, s, talking, thongTin) {
    s = Math.min(3, Math.max(0.3, +s || 1)); if (Math.abs(s - 1) < 0.05) return;
    const k = x => +(x / s).toFixed(2);
    if (talking) {
      model.clips.forEach(c => { if (c.type === 'video') { c.speed = +((c.speed || 1) * s).toFixed(3); if (c.punches) c.punches = c.punches.map(k); } else if (c.dur) c.dur = k(c.dur); });
      model.texts.forEach(t => { t.start = k(t.start); t.dur = k(t.dur); });
      (model.overlays || []).forEach(o => { o.start = k(o.start); o.dur = k(o.dur); });
      (model.phu || []).forEach(p => { p.start = k(p.start); });
      return;
    }
    model.clips.forEach(c => {
      if (c.type !== 'video') return;
      const dur = (thongTin(c.file) || {}).duration || c.out, len = (c.out - c.in) / (c.speed || 1), need = len * s;
      if (c.in + need <= dur) c.out = +(c.in + need).toFixed(3);
      else if (need <= dur) { c.in = +(dur - need).toFixed(3); c.out = +dur.toFixed(3); }
      else { c.in = 0; c.out = +dur.toFixed(3); }
      c.speed = +((c.out - c.in) / len).toFixed(3);
    });
  }

  /* 🎵 Dò nhịp nhạc nền từ mẫu âm thanh: độ mạnh âm thanh tăng đột ngột -> tìm tempo (70–180 BPM) -> lưới nhịp. Trả giờ trên timeline.
     chs = các kênh (Float32Array, cùng độ dài), sr = tần số mẫu, mus = mục nhạc trong model.audio ({in, start, dur}) */
  function nhipTuMau(chs, sr, mus) {
    const len = chs[0] ? chs[0].length : 0, hop = 512, n = Math.floor(len / hop), env = new Float32Array(n);
    let prevE = 0;
    for (let i = 0; i < n; i++) {
      let e = 0;
      for (let j = i * hop; j < (i + 1) * hop; j++) { let x = 0; for (const ch of chs) x += ch[j]; e += x * x; }
      e = Math.sqrt(e / hop); env[i] = Math.max(0, e - prevE); prevE = e;
    }
    const fps = sr / hop, at = x => { const a = Math.floor(x); return a + 1 < n ? env[a] + (env[a + 1] - env[a]) * (x - a) : 0; };
    let best = 0, lag = fps / 2, bpm = 120;
    for (let b = 70; b <= 180; b += 0.5) {
      const L = fps * 60 / b; let s = 0;
      for (let i = Math.ceil(L); i < n; i += 2) s += env[i] * at(i - L);
      if (b >= 85 && b <= 160) s *= 1.08; // ưu tiên tempo phổ biến
      if (s > best) { best = s; lag = L; bpm = b; }
    }
    let ph = 0, bp = -1;
    for (let o = 0; o < lag; o++) { let s = 0; for (let x = o; x < n; x += lag) s += at(x); if (s > bp) { bp = s; ph = o; } }
    const from = mus.in || 0, start = mus.start || 0, end = mus.dur ? start + mus.dur : Infinity, beats = [];
    for (let x = ph; x < n; x += lag) { const t = start + x / fps - from; if (t >= 0 && t <= end) beats.push(r2(t)); }
    return {beats, bpm: Math.round(bpm)};
  }

  /* Cắt cảnh khớp nhịp: mỗi chỗ nối rơi đúng 1 nhịp. every = số nhịp mỗi cảnh (0 = gần độ dài cũ). Giữ tổng thời lượng. */
  function beatSync(model, beats, every, thongTin) {
    if (!beats || beats.length < 2) return;
    const dai = f => (thongTin(f) || {}).duration;
    const total0 = DungVideo.layout(model).clips.reduce((s, c) => s + c.len, 0);
    let t = 0;
    model.clips.forEach((c, i) => {
      const cur = DungVideo.clipDur(c), sp = c.speed || 1;
      const maxLen = c.type === 'video' ? Math.max(0.3, ((dai(c.file) || c.out) - c.in) / sp) : 60;
      const cand = beats.filter(b => b > t + 0.3 && b <= t + maxLen + 1e-3);
      if (!cand.length || i === model.clips.length - 1) { t += cur; return; }
      let target;
      if (every) target = cand[Math.min(cand.length - 1, every - 1)];
      else target = cand.reduce((a, b) => Math.abs(b - (t + cur)) < Math.abs(a - (t + cur)) ? b : a);
      const len = target - t;
      if (c.type === 'video') c.out = r2(c.in + len * sp); else c.dur = r2(len);
      t = target;
    });
    // cảnh cuối kéo cho đủ tổng cũ (chữ kết, giá, nút mua vẫn khớp)
    const last = model.clips[model.clips.length - 1], rest = total0 - t;
    if (last && rest > 0.3) { if (last.type === 'video') last.out = r2(Math.min(dai(last.file) || 1e9, last.in + rest * (last.speed || 1))); else last.dur = r2(rest); }
  }

  /* 🔎 Chấm điểm clip theo từng khúc: nét + có chuyển động + tương phản + đủ sáng.
     thongSoKhung: 1 khung xám W×H (độ sáng 0..255) + khung trước → {mean, std, sharp, mot}; diemTuThongSo: cả clip → điểm 0..1 từng khúc */
  function thongSoKhung(g, prev, W, H) {
    let sum = 0;
    for (let i = 0; i < g.length; i++) sum += g[i];
    const mean = sum / g.length;
    let vr = 0, sharp = 0, mot = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; vr += (g[i] - mean) ** 2;
      if (x < W - 1) sharp += Math.abs(g[i] - g[i + 1]);
      if (y < H - 1) sharp += Math.abs(g[i] - g[i + W]);
      if (prev) mot += Math.abs(g[i] - prev[i]);
    }
    return {mean, std: Math.sqrt(vr / g.length), sharp: sharp / g.length, mot: prev ? mot / g.length : 0};
  }
  function diemTuThongSo(raw) {
    const mx = k => Math.max(1e-6, ...raw.map(r => r[k]));
    const sMax = mx('sharp'), mMax = mx('mot');
    return raw.map(r => {
      const b = r.mean / 255;
      if (b < 0.08 || b > 0.95) return 0; // đen thui / cháy sáng
      const expo = 1 - Math.min(1, Math.abs(b - 0.5) * 2);
      const m = r.mot / mMax;
      return +(0.35 * (r.sharp / sMax) + 0.25 * (m * (1 - 0.4 * m * m)) + 0.2 * Math.min(1, r.std / 64) + 0.2 * expo).toFixed(3);
    });
  }
  const DIEM_W = 48, DIEM_H = 86, diemBuoc = dur => Math.max(0.5, (dur || 1) / 120);

  // 🔢 thứ tự clip theo tên file, cùng cách xếp với xepTheoTen của ai-edit.mjs (số trong tên so theo giá trị: clip 2 trước clip 10), trả [số clip 1..n]
  function xepTenFile(files) {
    const ten = f => String((f && f.name) || '').replace(/^.*[\\/]/, '').replace(/\.[a-z0-9]+$/i, '');
    return (files || []).map((f, i) => i + 1).sort((a, b) => ten(files[a - 1]).localeCompare(ten(files[b - 1]), 'vi', {numeric: true, sensitivity: 'base'}) || a - b);
  }

  // CC BY: ghi tên tác giả vào caption đăng bài
  function ghiCongNhac(model, credit) {
    if (!credit) return;
    model.nhacGhiCong = credit;
    model.post = model.post || {};
    if (!String(model.post.caption || '').includes(credit)) model.post.caption = ((model.post.caption || '').trim() + '\n' + credit).trim();
  }
  // lựa chọn AI đã áp lúc dựng (M.aiChon): lúc xuất so với video đang có để biết khách tự đổi gì (🧠 Trợ lý chỉ học phần khách đổi)
  function chonHienTai(m) {
    const hook = (m.texts || []).find(t => t.role === 'hook'), chu = (m.texts || []).find(t => ['label', 'cta', 'text'].includes(t.role)), canh = (m.clips || []).filter(c => c.type !== 'color');
    return {font_tieu_de: hook && hook.font || '', font_chu: chu && chu.font || '', mau_nhan: ((m.texts || []).find(t => t.accent) || {}).accent || '',
      bo_loc: (canh.find(c => c.filter && c.filter !== 'none') || {}).filter || (canh.length ? 'none' : ''),
      chuyen_canh: ((m.clips || []).find((c, i) => i && c.transition && c.transition !== 'none') || {}).transition || (canh.length > 1 ? 'none' : ''),
      hieu_ung_chu: hook && hook.anim || ''};
  }

  /* Dựng lại theo kế hoạch (ngành, sản phẩm theo khách, không thì theo AI). Lời thoại: máy chủ đã chốt plan.loi_thoai
     (lệnh trong ghi chú > khách bấm trên bảng > luật tự động: clip có thoại thật thì giữ tiếng gốc, không thì giọng AI đọc).
     c = {plan, files (clip đã gửi AI, theo thứ tự gửi: {name, kind, duration, hasAudio, w, h, in, out}), info {sanPham, shop, giaMoi},
          opts (opts gửi AI: giong, do_dai, muc_tieu, muc_hieu_ung, yeu_cau; opts.giong được chốt lại tại chỗ), nganhChon, voice, style (khách chọn hẳn, '' = để AI chọn),
          nhacChon ('auto' | 'kho:…' | tên file | ''), tuDong, transcripts (lời đã nghe: tên file → từ; được bổ sung tại chỗ), khung, giuImDau (true = giữ khoảng im đầu clip; mặc định cắt), nhacDangCo,
          data (phong-cach.json), fonts, voices ({giong, kieu_doc, mac_dinh}), soGoiY, thongTin(tên file) → {duration, w, h, hasAudio},
          io: {nghe(m, onPct), chamDiem(m, onPct), coDiem(m), giong(text, voice, style), nhac(val, tong), nhip(mus), tranhMat(model), napLaiMedia()},
          td: tiến độ của Studio (tuỳ chọn), say(title, p) (tuỳ chọn)}
     Trả {model, nhac, voiceover, giongDung, kieuDung, theoGiong, mucHu, boPc, talking, nganh, doi} */
  async function dung(c) {
    const {plan, info, opts, io} = c, data = c.data, fonts = c.fonts || [], V = c.voices || {giong: [], kieu_doc: []}, thongTin = c.thongTin || (() => ({}));
    const transcripts = c.transcripts || {};
    const approved = c.approvedVoice;
    if (approved) {
      if (!approved.file || !(approved.duration > 0) || !approved.text) throw new Error('Bản giọng đọc đã duyệt không hợp lệ');
      opts.giong = plan.loi_thoai = 'co'; plan.loi_doc = approved.text;
      plan.giong_doc = approved.voice; plan.kieu_doc = approved.style;
      opts.do_dai = approved.duration + 0.6;
      plan.lenh = Object.assign({}, plan.lenh || {}, {loi_thoai: 'co', do_dai: opts.do_dai});
      // Assemble enough footage for the entire approved recording.
      delete plan.lenh.ghep;
    }
    const td = new Proxy({}, {get: (o, k) => (...a) => c.td && typeof c.td[k] === 'function' ? c.td[k](...a) : undefined});
    const F = DungVideo.FILTERS, TR = DungVideo.TRANSITIONS, E = DungVideo.EFFECTS, PK = DungVideo.SFX_PACKS;
    const nganhGoc = id => { const x = data.nganh_hang.find(n => n.id === id); return x && x.goc ? x.goc : id; };
    // ngành dựng: khách chọn > AI nhận ra > đoán theo tên sản phẩm > '' (TuDong dùng mặc định). Trước đây rơi về gia dụng, kế hoạch thiếu hook thì
    // TuDong lấy hook_mau gia dụng ("Bếp chật? Thử cái này"): khách AI-1123 báo 27/11 "hook cứ về bếp"
    if (!info.sanPham && plan.san_pham) info.sanPham = plan.san_pham;
    const ND = (typeof self !== 'undefined' && self.NoiDung) || (typeof module === 'object' && module.exports ? require('./noi-dung.js') : null);
    const coId = id => !!id && data.nganh_hang.some(x => x.id === id), pn = coId(plan.nganh_hang) ? plan.nganh_hang : '';
    const nganhViet = ND && ND.nganhViet ? ND.nganhViet(nganhGoc(pn), info.sanPham || '') : nganhGoc(pn);   // ngành để viết hook
    const nganh = c.nganhChon || (pn && nganhGoc(pn) !== 'gia-dung' ? pn : coId(nganhViet) ? nganhViet : pn);
    const hookDu = plan.hook || (ND ? ND.viet({kieu: plan.kieu_video, nganh: c.nganhChon ? nganhGoc(c.nganhChon) : nganhViet, info: {sanPham: info.sanPham, loiIch: plan.loi_ich || []}}).hook : '');
    opts.giong = (plan.tu_dong && plan.loi_thoai) || opts.giong || plan.loi_thoai || 'co';
    const media = c.files.map(f => Object.assign({}, f));
    // ✂ đoạn khách yêu cầu bỏ (giây trên clip gốc, đánh số clip theo thứ tự gửi AI)
    (plan.bo_doan || []).forEach(b => { const m = media[b.clip - 1]; if (m && m.kind === 'video' && b.den > b.tu) (m.bo = m.bo || []).push([Math.max(0, +b.tu), +b.den]); });
    // 🔀 thứ tự dựng AI xếp theo kịch bản (số clip gốc: đoạn bỏ ở trên gắn theo số gốc rồi mới đổi chỗ)
    // 🔢 khách chốt thứ tự ở bảng ⚙ (opts.thu_tu): 'chon' = đúng thứ tự clip gửi AI, 'ten' = theo tên file. Máy chủ đã xếp sẵn plan.thu_tu_clip;
    // ở đây máy xếp lại lần nữa để kế hoạch nào (AI trả sai, bản lõi cũ) cũng không đổi được thứ tự khách chốt
    const ttBang = opts.thu_tu === 'chon' ? media.map((m, i) => i + 1) : opts.thu_tu === 'ten' ? xepTenFile(media) : null;
    const tt = [];
    (ttBang || (Array.isArray(plan.thu_tu_clip) ? plan.thu_tu_clip : [])).forEach(x => { x = Math.round(+x); if (x >= 1 && x <= media.length && !tt.includes(x)) tt.push(x); });
    const giuThuTu = tt.length > 0;
    for (let x = 1; x <= media.length; x++) if (!tt.includes(x)) tt.push(x);
    media.splice(0, media.length, ...tt.map(x => media[x - 1]));
    td.tatCa(null); if (giuThuTu) td.thuTu(media.map(m => m.name));
    const talking = opts.giong === 'goc' && media.some(m => m.kind === 'video' && m.hasAudio);
    // 📝 lệnh dựng khách ghi ở ô Yêu cầu / ghi chú (AI đổi thành plan.lenh; máy chủ chưa có thì coi như không ra lệnh)
    const lenh = plan.lenh || {}, noiNguyen = lenh.ghep === 'noi_nguyen';
    // từng clip theo thứ tự mới: giữ tiếng gốc thì nghe lời nói, không thì chấm điểm tìm đoạn hay (lệnh nối nguyên clip: khỏi tìm đoạn hay)
    const theoCau = opts.giong === 'co' && !ttBang && (!lenh.thu_tu || lenh.thu_tu === 'kich_ban') &&
      !noiNguyen && Array.isArray(plan.canh_loi) && plan.canh_loi.length > 0;
    const lam = media.filter(m => m.kind === 'video' && (talking ? m.hasAudio && !transcripts[m.name] : !noiNguyen && !theoCau));
    td.viec('sau', talking ? lam.length : lam.filter(m => !(io.coDiem && io.coDiem(m))).length, talking ? 'nghe' : 'diem');
    td.viec('giong', opts.giong === 'co' && plan.loi_doc ? plan.loi_doc.length / 100 : 0);
    td.buoc('sau', talking ? '🎙 Nghe lời nói từng clip' : '🔎 Tìm đoạn hay từng clip');
    for (const [i, m] of lam.entries()) {
      const nhan = `Clip ${i + 1}/${lam.length}: ${m.name}`;
      td.dang(m.name); td.clip(i, lam.length, 0, nhan);
      if (talking) transcripts[m.name] = await io.nghe(m, (x, buoc) => td.clip(i, lam.length, x, nhan + (buoc ? ' · ' + buoc : '')));
      else m.diem = await io.chamDiem(m, x => td.clip(i, lam.length, x, nhan));
      td.xong(m.name);
    }
    // 🙈 clip đã che thông tin (biển số, căn cước, QR…): dựng bằng file mới, cùng thời lượng và mốc giây với file gốc
    const doi = plan.che_file || {};
    if (Object.keys(doi).length) {
      if (io.napLaiMedia) await io.napLaiMedia();
      media.forEach(m => { const n = doi[m.name]; if (!n) return; if (transcripts[m.name]) transcripts[n] = transcripts[m.name]; m.name = n; });
    }
    let voiceover = null, giongDung = '', kieuDung = '';
    if (approved) {
      voiceover = approved; giongDung = approved.voice; kieuDung = approved.style;
      td.buoc('giong', '✓ Dùng giọng đọc đã duyệt', {chu: approved.text.slice(0, 140)});
    } else if (opts.giong === 'co' && plan.loi_doc) {
      // giọng: khách chọn hẳn thì theo khách; để AI chọn (⚡ Edit tự động luôn vậy) thì theo giọng AI chọn hợp ngành, mã lạ thì giọng mặc định
      giongDung = c.voice || (V.giong.some(x => x.id === plan.giong_doc) ? plan.giong_doc : V.mac_dinh);
      kieuDung = c.style || (V.kieu_doc.some(x => x.id === plan.kieu_doc) ? plan.kieu_doc : (V.kieu_doc[0] || {}).id || '');
      td.buoc('giong', '🗣 Tạo giọng đọc AI', {chu: plan.loi_doc.slice(0, 140)}); voiceover = await io.giong(plan.loi_doc, giongDung, kieuDung);
    }
    // giọng do ai chọn (máy chủ mới ghi plan.tu_dong.giong_theo): khach / claude / lenh (ghi chú bảo giọng nam / nữ) / mac_dinh (máy chọn theo ngành)
    const theoGiong = c.voice ? 'khach' : (plan.tu_dong || {}).giong_theo || (V.giong.some(x => x.id === plan.giong_doc) ? 'claude' : 'mac_dinh');
    td.buoc('dung', '🎬 Dựng video theo kế hoạch', {buoc: 'Ghép cảnh, chữ động, phụ đề, nhạc'});
    // nhạc: khách chọn bài thì theo khách; tự chọn = bài kho miễn phí bản quyền theo tông AI chọn (kho trống thì nhạc AI chọn / nhạc đang có)
    // khách ra lệnh không nhạc nền: khỏi lấy bài
    let nhac = lenh.nhac === false ? {file: '', credit: ''} : await io.nhac(c.nhacChon, plan.tong_cam_xuc);
    if (c.nhacChon === 'auto' && !nhac.file && lenh.nhac !== false) nhac = {file: plan.nhac || c.nhacDangCo || '', credit: ''};
    // lenh: thứ tự / nối nguyên / độ dài / khung / bỏ zoom, chữ, nhạc… theo lệnh khách; giuTieng: khách chọn Giữ tiếng gốc thì clip không bị tắt tiếng dù AI chọn kiểu video nào
    const canhTheoLoi = theoCau && voiceover ? plan.canh_loi.map(cue => {
        const name = c.files[cue.clip - 1]?.name;
        return { ...cue, media: name && media.find(m => m.name === (doi[name] || name)) };
      }) : null;
    const canhTongQuan = (plan.canh_tong_quan || []).map(i => {
      const name = c.files[i - 1]?.name;
      return name && media.find(m => m.name === (doi[name] || name));
    }).filter(Boolean);
    const model = TuDong.build({data, canhTheoLoi, canhTongQuan, tocDoCanh: plan.toc_do, kieu: plan.kieu_video, nganh: nganhGoc(nganh), tong: plan.tong_cam_xuc, media, giuThuTu, transcripts: talking ? transcripts : {}, voiceover, khung: c.khung, giuImDau: !!c.giuImDau,
      captions: plan.phu_de !== false, duration: opts.do_dai || 0, music: nhac.file, lenh: plan.lenh, giuTieng: talking,
      info: {shop: info.shop, sanPham: info.sanPham, giaMoi: info.giaMoi, loiIch: plan.loi_ich || [], hook: hookDu, cta: plan.cta}});
    const tr = (plan.chuyen_canh || []).filter(k => TR[k]), fx = (plan.hieu_ung || []).filter(k => E[k]);
    // 🎨 bộ phong cách lần này (⚡ Edit tự động): mức hiệu ứng theo bộ (vừa / bùng nổ) thay cho lựa chọn mặc định
    const boPc = plan.bo_phong_cach && plan.bo_phong_cach.ten ? plan.bo_phong_cach : null;
    const mucHu = c.tuDong && boPc && ['vua', 'bung_no'].includes(boPc.muc_hieu_ung) ? boPc.muc_hieu_ung : opts.muc_hieu_ung;
    model.clips.forEach((cl, i) => {
      if (cl.type !== 'color') { if (F[plan.bo_loc]) { cl.filter = plan.bo_loc; cl.filterAmt = Math.max(30, Math.min(100, plan.cuong_do_loc || 70)); }
        if (fx.length && !talking) cl.fx = mucHu === 'bung_no' ? [fx[i % fx.length], fx[(i + 1) % fx.length]].filter((x, j, a) => a.indexOf(x) === j) : [fx[i % fx.length]]; }
      if (i && tr.length && !model.canhTheoLoi) cl.transition = tr[i % tr.length];
    });
    if (PK[plan.bo_am_thanh]) model.sfxPack = plan.bo_am_thanh;
    const fw = n => { const f = fonts.find(x => x.name === n); return f && !f.variable ? 400 : 900; };
    const cap = CAPTION_STYLES.find(x => x.name === plan.kieu_phu_de);
    const hex = s => /^#[0-9a-f]{6}$/i.test(s || '') ? s : null;
    model.texts.forEach(t => {
      if (t.role === 'hook') { if (fonts.some(f => f.name === plan.font_tieu_de)) { t.font = plan.font_tieu_de; t.weight = fw(plan.font_tieu_de); }
        if (t.upper && hex(plan.mau_nhan)) t.color = plan.mau_nhan; else if (hex(plan.mau_chu)) t.color = plan.mau_chu;
        if (t.upper && DungVideo.ANIM_IN[plan.hieu_ung_chu]) t.anim = plan.hieu_ung_chu; }
      else if (t.role === 'caption') { if (cap) Object.assign(t, clone(cap.p)); if (hex(plan.mau_nhan)) t.accent = plan.mau_nhan; }
      else if (['label', 'cta', 'text'].includes(t.role) && fonts.some(f => f.name === plan.font_chu)) { t.font = plan.font_chu; t.weight = fw(plan.font_chu); }
      if (hex(plan.mau_nhan)) t.accent = t.accent && t.role !== 'caption' ? plan.mau_nhan : t.accent;
      // chữ gắt hơn khi bán hàng / viral: viền dày, đổ bóng, đậm hết cỡ
      if (opts.muc_tieu !== 'thuong_hieu' && ['hook', 'caption', 'emph', 'benefit'].includes(t.role)) {
        if (!t.bg) { t.stroke = Math.max(t.stroke || 0, t.role === 'caption' ? 10 : 13); t.strokeColor = t.strokeColor || '#000000'; }
        if (t.role !== 'caption') t.shadow = true;
        const f = fonts.find(x => x.name === t.font); if (f && f.variable) t.weight = 900;
      }
    });
    const mus = model.audio.find(a => a.kind === 'music');
    // nối nguyên clip theo lệnh: không cắt lại đuôi clip theo nhịp
    if (mus) { try { const r = await io.nhip(mus); model.beats = r.beats; model.bpm = r.bpm; if (!talking && !noiNguyen && !model.canhTheoLoi) beatSync(model, r.beats, 0, thongTin); } catch (e) {} }
    // 📝 làm theo ô Yêu cầu / ghi chú: bỏ hiệu ứng, âm lượng nhạc, tốc độ, chữ thêm
    if (opts.yeu_cau && Array.isArray(plan.hieu_ung) && !plan.hieu_ung.length) model.clips.forEach(x => { x.fx = []; });
    if (mus && plan.am_luong_nhac >= 0 && plan.am_luong_nhac <= 1) mus.volume = +(+plan.am_luong_nhac).toFixed(2);
    if (plan.toc_do && !model.canhTheoLoi) tocDoVideo(model, plan.toc_do, talking, thongTin);
    themChu(model, plan.chu_them, plan.font_chu, fonts);
    // chuyển cảnh + tiếng chuyển cảnh thưa: phần lớn chỗ nối cắt thẳng (bùng nổ thì dày hơn một chút)
    TuDong.thuaChuyenCanh(model, mucHu === 'bung_no' ? {cach: 3, cachAm: 6} : {});
    TuDong.botLoeSang(model);   // sáng lóe cả video ≤ 2 lần (chuyển cảnh + hiệu ứng cảnh + chữ AI vừa gắn)
    // 📝 sau mọi bước tự gắn ở trên (hiệu ứng, chuyển cảnh, chữ, tiếng): bỏ đúng những thứ khách ra lệnh bỏ, khung theo lệnh
    TuDong.apLenh(model, plan.lenh, {thongTin});
    // 📦 vùng sản phẩm chính AI khoanh trên khung hình (🧠 Trợ Lý AI Edit: plan.vung_san_pham = {tên file: [{t, box}]}): lưu vào dự án để
    // tranh-mat.js né sản phẩm như né mặt (cả lúc dàn lại chữ trước khi xuất); clip đã che thông tin thì theo tên file mới
    if (plan.vung_san_pham && typeof plan.vung_san_pham === 'object') {
      const v = {}; Object.entries(plan.vung_san_pham).forEach(([k, ds]) => { if (Array.isArray(ds) && ds.length) v[doi[k] || k] = ds; });
      if (Object.keys(v).length) model.vungSanPham = v;
    }
    await io.tranhMat(model);
    model.post = {tieuDe: info.sanPham || model.name, caption: plan.caption, hashtags: plan.hashtags, goiY: (plan.goi_y_dang || []).slice(0, c.soGoiY || 6)};
    ghiCongNhac(model, nhac.credit);
    model.aiPlan = {phan_tich: plan.phan_tich, xu_huong: plan.xu_huong, ly_do: plan.ly_do};
    return {model, nhac, voiceover, giongDung, kieuDung, theoGiong, mucHu, boPc, talking, nganh, doi};
  }

  return {CAPTION_STYLES, themChu, tocDoVideo, nhipTuMau, beatSync, thongSoKhung, diemTuThongSo, DIEM_W, DIEM_H, diemBuoc, ghiCongNhac, chonHienTai, xepTenFile, dung};
});
