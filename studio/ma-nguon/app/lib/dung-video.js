/* Dựng video: biến dự án (JSON) thành 1 trang HyperFrames (HTML + GSAP).
   Dùng chung cho khung xem trong Studio (trình duyệt) và lệnh xuất video (Node). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DungVideo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const W = 1080, H = 1920;
  // Tỉ lệ khung hình của dự án (model.khung): [rộng, cao] px. Mặc định dọc 9:16 (TikTok, Reels, Shorts)
  const KHUNG = { '9:16': [1080, 1920], '4:5': [1080, 1350], '1:1': [1080, 1080], '16:9': [1920, 1080] };
  const khungOf = model => KHUNG[model && model.khung] || KHUNG['9:16'];

  // Hoạt ảnh chữ (vào / ra / lặp) - tên tiếng Việt hiện trong Studio.
  const ANIM_IN = {
    'none': 'Không', 'pop': 'Bật ra', 'bounce': 'Nảy rơi', 'slide-up': 'Trượt lên', 'slide-left': 'Trượt ngang',
    'fade': 'Hiện dần', 'zoom-out': 'Thu nhỏ vào', 'typewriter': 'Gõ chữ', 'wave': 'Sóng chữ', 'glitch': 'Nhiễu',
    'flip': 'Lật', 'blur': 'Mờ rõ', 'no': 'Nổ bung',
    'xoay-vao': 'Xoay vào', 'roi-chu': 'Chữ rơi', 'phong-chu': 'Bật từng chữ', 'keo-dan': 'Kéo dãn', 'nhap-nhay': 'Nhấp nháy neon', 'truot-xuong': 'Trượt xuống', 'dap-xuong': 'Đập xuống',
    'bung-no': 'Bùng nổ tia sáng', 'loe-sang': 'Lóe sáng', 'chay-sang': 'Ánh sáng chạy qua', 'quet-hien': 'Quét hiện', 'phong-dan': 'Phóng to dần',
    'bay-tung-chu': 'Bay từng chữ', 'xoay-3d-chu': 'Lật 3D từng chữ', 'mo-tung-chu': 'Hiện mờ từng chữ', 'roi-xoay': 'Rơi xoay từng chữ', 'nhay-tung-chu': 'Nảy từng chữ'
  };
  const ANIM_OUT = { 'none': 'Không', 'fade': 'Mờ dần', 'pop': 'Thu lại', 'slide-down': 'Trượt xuống', 'zoom': 'Phóng ra',
    'no-ra': 'Nổ tung ra', 'bay-len': 'Bay lên', 'xoay-ra': 'Xoay ra', 'mo-nhoe': 'Mờ nhòe' };
  const ANIM_LOOP = { 'none': 'Không', 'pulse': 'Nhịp tim', 'shake': 'Rung', 'float': 'Bồng bềnh',
    'chay-sang': 'Ánh sáng chạy (lặp)', 'phat-sang': 'Phát sáng neon', 'cau-vong': 'Cầu vồng chạy', 'nhun': 'Nhún nhảy', 'rung-giat': 'Rung giật' };
  // chữ chạy sáng / cầu vồng: 1 lớp chữ chồng đúng lên chữ gốc, tô dải màu chỉ trong nét chữ (không đụng viền, bóng của chữ gốc)
  const LOP_SANG = { 'chay-sang': 'linear-gradient(110deg,rgba(255,255,255,0) 40%,rgba(255,255,255,.75) 46%,#fff 50%,rgba(255,255,255,.75) 54%,rgba(255,255,255,0) 60%)',
    'cau-vong': 'linear-gradient(90deg,#ff3b5c,#ffb020,#FFE14D,#34d399,#22d3ee,#7b4fd6,#ff3b5c)' };
  const TRANSITIONS = {
    'none': 'Không', 'flash': 'Chớp trắng', 'fade': 'Tối rồi sáng', 'zoom': 'Phóng to', 'whip': 'Lia nhanh',
    'slide': 'Trượt lên', 'glitch': 'Nhiễu', 'spin': 'Xoáy',
    'blur': 'Mờ nét', 'flash-den': 'Chớp đen', 'slide-left': 'Trượt ngang', 'roi': 'Rơi xuống', 'lat-3d': 'Lật 3D',
    'wipe': 'Quét ngang', 'circle': 'Vòng tròn', 'zoom-out': 'Thu nhỏ', 'rung': 'Rung mạnh', 'chop-mau': 'Chớp màu',
    // bộ ATD thêm (tự làm): phóng / kéo / lia / mở cửa / hình khối / nhiễu màu / hòa trộn
    'zoom-xoay': 'Phóng xoay', 'keo-vao': 'Kéo vào', 'zoom-vut': 'Zoom vút', 'lia-doc': 'Lia dọc', 'tach-doi': 'Tách đôi', 'rem-doc': 'Mở rèm',
    'hinh-thoi': 'Hình thoi', 'quet-cheo': 'Quét chéo', 'nhieu-mau': 'Nhiễu màu', 'loe-zoom': 'Lóe trắng zoom', 'lat-doc': 'Lật dọc 3D', 'nhay-khung': 'Nhảy khung', 'hoa-tron': 'Hòa trộn'
  };
  const TRANSITION_SFX = { flash: 'chup-anh', zoom: 'woosh-nhanh', whip: 'woosh', slide: 'swoosh-len', glitch: 'glitch-dien', spin: 'woosh-dai',
    'blur': 'swish-mem', 'flash-den': 'bum-tram', 'slide-left': 'quet-nhanh', 'roi': 'dam-manh', 'lat-3d': 'woosh-dai', 'wipe': 'chuyen-trang', 'circle': 'lap-lanh', 'zoom-out': 'hut-nguoc', 'rung': 'bum-tram', 'chop-mau': 'glitch',
    'zoom-xoay': 'woosh', 'keo-vao': 'hut-nguoc', 'zoom-vut': 'woosh-nhanh', 'lia-doc': 'swoosh-len', 'tach-doi': 'chuyen-trang', 'rem-doc': 'chuyen-trang', 'hinh-thoi': 'lap-lanh',
    'quet-cheo': 'quet-nhanh', 'nhieu-mau': 'glitch-dien', 'loe-zoom': 'chup-anh', 'lat-doc': 'woosh-dai', 'nhay-khung': 'dam-manh', 'hoa-tron': 'swish-mem' };
  // Bộ âm thanh chuyển cảnh (model.sfxPack); từng chỗ nối có thể chọn riêng (clip.trSfx: tên âm / 'none')
  const SFX_PACKS = {
    '': ['Chuẩn TikTok', TRANSITION_SFX],
    'soi-dong': ['Sôi động', { flash: 'bum', zoom: 'woosh-nhanh', whip: 'woosh-nhanh', slide: 'swoosh-len', glitch: 'glitch-dien', spin: 'woosh', blur: 'woosh', 'flash-den': 'dam-manh', 'slide-left': 'quet-nhanh', roi: 'bum-tram', 'lat-3d': 'woosh', wipe: 'quet-nhanh', circle: 'tang-dan', 'zoom-out': 'hut-nguoc', rung: 'dam-manh', 'chop-mau': 'glitch-dien', fade: 'swish-mem' }],
    'dien-anh': ['Điện ảnh', { flash: 'bum-dien-anh', zoom: 'hut-nguoc', whip: 'woosh-dai', slide: 'woosh-dai', glitch: 'glitch', spin: 'woosh-dai', blur: 'hut-nguoc', 'flash-den': 'bum-dien-anh', 'slide-left': 'woosh-dai', roi: 'bum-dien-anh', 'lat-3d': 'woosh-dai', wipe: 'woosh-dai', circle: 'tang-dan', 'zoom-out': 'hut-nguoc', rung: 'bum-dien-anh', 'chop-mau': 'bum-tram', fade: 'woosh-dai' }],
    'vui-nhon': ['Vui nhộn', { flash: 'pop', zoom: 'bong-bong', whip: 'woosh-nhanh', slide: 'boing', glitch: 'laser', spin: 'boing', blur: 'bong-bong', 'flash-den': 'pop', 'slide-left': 'quet-nhanh', roi: 'boing', 'lat-3d': 'laser', wipe: 'click', circle: 'lap-lanh', 'zoom-out': 'bong-bong', rung: 'boing', 'chop-mau': 'laser', fade: 'pop' }],
    'nhe-nhang': ['Nhẹ nhàng', { flash: 'ding-tb', zoom: 'swish-mem', whip: 'swish-mem', slide: 'swish-mem', glitch: 'click', spin: 'swish-mem', blur: 'swish-mem', 'flash-den': 'ding-tb', 'slide-left': 'chuyen-trang', roi: 'swish-mem', 'lat-3d': 'chuyen-trang', wipe: 'chuyen-trang', circle: 'lap-lanh', 'zoom-out': 'swish-mem', rung: 'click', 'chop-mau': 'lap-lanh', fade: 'swish-mem' }],
    'ban-hang': ['Bán hàng', { flash: 'tieng-tien', zoom: 'woosh-nhanh', whip: 'woosh', slide: 'swoosh-len', glitch: 'glitch-dien', spin: 'woosh', blur: 'swish-mem', 'flash-den': 'bum', 'slide-left': 'quet-nhanh', roi: 'keng', 'lat-3d': 'woosh', wipe: 'chuyen-trang', circle: 'ting', 'zoom-out': 'hut-nguoc', rung: 'dam-manh', 'chop-mau': 'keng', fade: 'ding-tb' }]
  };
  // chuyển cảnh lộ dần cảnh mới: cảnh trước được giữ thêm một chút bên dưới cho khỏi lộ nền đen
  const OVERLAP = { 'wipe': 0.4, 'circle': 0.45, 'zoom-out': 0.4, 'lat-3d': 0.45, 'roi': 0.45, 'slide-left': 0.35,
    'tach-doi': 0.4, 'rem-doc': 0.4, 'hinh-thoi': 0.45, 'quet-cheo': 0.45, 'hoa-tron': 0.5, 'keo-vao': 0.4, 'lat-doc': 0.45, 'zoom-xoay': 0.4 };
  // Hiệu ứng cảnh (chạy suốt cảnh, có thể chọn nhiều)
  const EFFECTS = {
    'rung': ['Rung máy', '📳'], 'zoom-cham': ['Zoom chậm', '🔍'], 'zoom-lui': ['Zoom lùi', '🔭'], 'zoom-nhip': ['Zoom theo nhịp', '💥'],
    'nhay-sang': ['Nháy sáng theo nhịp', '⚡'], 'giat-khung': ['Giật khung theo nhịp', '▦'], 'lac-lu': ['Lắc lư', '〰'],
    'loe-sang': ['Lóe sáng', '🌅'], 'phat-sang': ['Phát sáng', '✨'], 'hat-phim': ['Hạt phim', '🎞'], 'soc-tv': ['Sọc TV', '📺'], 'tim-dap': ['Tim đập', '💓'],
    // bộ ATD thêm (tự làm): hạt bay / thời tiết / khung trang trí
    'tuyet-roi': ['Tuyết rơi', '❄'], 'tim-bay': ['Tim bay', '💕'], 'lap-lanh': ['Lấp lánh', '🌟'], 'bong-bong': ['Bong bóng', '🫧'], 'mua-roi': ['Mưa rơi', '🌧'],
    'phao-giay': ['Pháo giấy', '🎉'], 'vien-neon': ['Viền neon', '💡'], 'khung-quay': ['Khung quay phim', '🎥'], 'ruc-ro': ['Rực rỡ', '🌈']
  };
  // hạt bay của hiệu ứng cảnh: n hạt, cỡ [nhỏ, to] px, tốc độ [chậm, nhanh] px/giây, huong 1 = rơi xuống / -1 = bay lên, lac = lắc ngang (px), chu = ký tự của hạt
  const HAT = {
    'tuyet-roi': { n: 26, size: [7, 18], toc: [120, 240], huong: 1, lac: 26, css: sz => `width:${sz}px;height:${sz}px;border-radius:50%;background:#fff;opacity:.85;filter:blur(${sz > 13 ? 1 : 0}px)` },
    'tim-bay': { n: 12, size: [40, 84], toc: [140, 230], huong: -1, lac: 34, chu: '♥', css: sz => `font-style:normal;font-size:${sz}px;line-height:1;color:#ff4d7d;text-shadow:0 4px 12px rgba(255,77,125,.6)` },
    'bong-bong': { n: 14, size: [26, 70], toc: [110, 200], huong: -1, lac: 22, css: sz => `width:${sz}px;height:${sz}px;border-radius:50%;border:2px solid rgba(255,255,255,.75);background:radial-gradient(circle at 32% 30%,rgba(255,255,255,.85) 0 12%,rgba(255,255,255,.08) 40%,rgba(160,220,255,.12) 100%)` },
    'mua-roi': { n: 40, size: [50, 90], toc: [1000, 1400], huong: 1, lac: 0, nen: 'background:rgba(10,20,40,.18);', css: sz => `width:3px;height:${sz}px;background:linear-gradient(rgba(255,255,255,0),rgba(210,230,255,.75))` }
  };
  const NOISE = "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#n)"/></svg>');
  // Bộ lọc: [tên, css filter, {tint:[màu, blend, độ đậm], vig: viền tối 0..1}]
  const FILTERS = {
    'none': ['Gốc', ''], 'bright': ['Sáng rõ', 'brightness(1.08) contrast(1.08) saturate(1.15)'],
    'vivid': ['Rực màu', 'saturate(1.45) contrast(1.1)'], 'warm': ['Ấm áp', 'sepia(0.18) saturate(1.15)'],
    'cool': ['Lạnh', 'hue-rotate(-10deg) saturate(0.95) brightness(1.03)'], 'bw': ['Đen trắng', 'grayscale(1) contrast(1.1)'],
    'film': ['Phim cũ', 'sepia(0.35) contrast(1.05) brightness(0.95)', { vig: 0.35 }],
    'ngon': ['Ngon miệng', 'saturate(1.35) contrast(1.08) brightness(1.05)', { tint: ['#ff8a00', 'soft-light', 0.14] }],
    'tuoi': ['Tươi mát', 'saturate(1.25) brightness(1.06) hue-rotate(-5deg)'],
    'nuong': ['Đồ nướng', 'saturate(1.3) contrast(1.12)', { tint: ['#ff5a1f', 'soft-light', 0.2] }],
    'hong': ['Da hồng', 'brightness(1.06) saturate(1.1)', { tint: ['#ff8fb1', 'soft-light', 0.2] }],
    'sua': ['Trắng sữa', 'brightness(1.12) contrast(0.92) saturate(0.9)'],
    'mem': ['Mềm mịn', 'brightness(1.08) contrast(0.88) saturate(1.05)', { tint: ['#fff0e6', 'soft-light', 0.2] }],
    'han': ['Kiểu Hàn', 'brightness(1.1) contrast(0.9) saturate(0.85)', { tint: ['#cfe6ff', 'soft-light', 0.18] }],
    'cine': ['Điện ảnh', 'contrast(1.15) saturate(0.85)', { tint: ['#0b6e75', 'soft-light', 0.22], vig: 0.45 }],
    'cam-xanh': ['Cam xanh', 'contrast(1.1) saturate(1.2)', { tint: ['#00a6a6', 'overlay', 0.12] }],
    'hk': ['Hồng Kông', 'contrast(1.1) saturate(1.25) hue-rotate(-8deg)', { tint: ['#2aff9e', 'soft-light', 0.12], vig: 0.3 }],
    'retro': ['Retro 90', 'sepia(0.25) saturate(1.3) contrast(0.95)', { tint: ['#ff6a3d', 'soft-light', 0.16] }],
    'polaroid': ['Polaroid', 'contrast(0.9) brightness(1.1) sepia(0.15)', { tint: ['#fff3c4', 'multiply', 0.15] }],
    'noir': ['Noir', 'grayscale(1) contrast(1.4) brightness(0.9)', { vig: 0.6 }],
    'troi-xanh': ['Trời xanh', 'saturate(1.3) hue-rotate(-6deg) contrast(1.05)', { tint: ['#3fa9ff', 'soft-light', 0.14] }],
    'hoang-hon': ['Hoàng hôn', 'saturate(1.3) contrast(1.05)', { tint: ['#ff7a2f', 'soft-light', 0.26] }],
    'rung': ['Rừng xanh', 'saturate(1.25) hue-rotate(8deg)', { tint: ['#2f9e44', 'soft-light', 0.14] }],
    'bien': ['Biển', 'saturate(1.2) brightness(1.04)', { tint: ['#00c2d1', 'soft-light', 0.2] }],
    'mua-dong': ['Mùa đông', 'brightness(1.05) saturate(0.7)', { tint: ['#9fd3ff', 'soft-light', 0.22] }],
    'xam-sang': ['Xám sang', 'saturate(0.6) contrast(1.1) brightness(1.03)'],
    'ca-phe': ['Nâu cà phê', 'sepia(0.4) saturate(1.1) contrast(1.05)', { vig: 0.3 }],
    'vang-kim': ['Vàng kim', 'sepia(0.2) saturate(1.2)', { tint: ['#ffcf5a', 'soft-light', 0.22] }],
    'pastel': ['Pastel', 'brightness(1.1) contrast(0.85) saturate(0.85)', { tint: ['#ffd6f0', 'soft-light', 0.22] }],
    'kem': ['Kem vani', 'brightness(1.05)', { tint: ['#ffe9c4', 'soft-light', 0.28] }],
    'neon': ['Đêm neon', 'saturate(1.6) contrast(1.2)', { tint: ['#b44dff', 'soft-light', 0.22] }],
    'cyber': ['Cyberpunk', 'contrast(1.15) saturate(1.4) hue-rotate(-20deg)', { tint: ['#ff2bd6', 'soft-light', 0.2], vig: 0.3 }],
    'vhs': ['Băng VHS', 'saturate(1.35) contrast(1.15) brightness(1.02)', { tint: ['#ff004c', 'screen', 0.06], vig: 0.4 }],
    'mo-ao': ['Mơ màng', 'brightness(1.12) contrast(0.85) saturate(1.1)', { tint: ['#ffffff', 'soft-light', 0.3], vig: 0.25 }]
  };
  const FILTER_GROUPS = {
    'Cơ bản': ['none', 'bright', 'vivid', 'warm', 'cool', 'bw'],
    'Đồ ăn': ['ngon', 'tuoi', 'nuong', 'kem'],
    'Chân dung': ['hong', 'sua', 'mem', 'han', 'pastel'],
    'Điện ảnh': ['cine', 'cam-xanh', 'hk', 'noir', 'film'],
    'Cổ điển': ['retro', 'polaroid', 'ca-phe', 'vhs'],
    'Phong cảnh': ['troi-xanh', 'hoang-hon', 'rung', 'bien', 'mua-dong'],
    'Sang trọng': ['xam-sang', 'vang-kim', 'mo-ao'],
    'Hiệu ứng': ['neon', 'cyber']
  };
  // Điều chỉnh tay (−100..100): sáng, tương phản, bão hòa, nhiệt độ, tông màu, viền tối (0..100)
  const ADJUST = { sang: 'Độ sáng', tuong: 'Tương phản', bao: 'Bão hòa', nhiet: 'Nhiệt độ', tong: 'Tông màu', vig: 'Viền tối' };

  // giảm cường độ bộ lọc: kéo từng hàm về giá trị trung tính
  function scaleCss(css, a) {
    if (a >= 1) return css;
    return css.replace(/([a-z-]+)\(([-\d.]+)(deg|px)?\)/g, (m, fn, v, u) => {
      v = parseFloat(v);
      const neutral = ['brightness', 'contrast', 'saturate'].includes(fn) ? 1 : 0;
      return `${fn}(${n3(neutral + (v - neutral) * a)}${u || ''})`;
    });
  }
  /* -> {css, tint, vig} của 1 cảnh (bộ lọc × cường độ + điều chỉnh tay) */
  function look(c) {
    const f = FILTERS[c.filter] || FILTERS.none, ex = f[2] || {};
    const a = c.filterAmt == null ? 1 : Math.max(0, Math.min(1, c.filterAmt / 100));
    const j = c.adj || {};
    const parts = [scaleCss(f[1], a)];
    if (j.sang) parts.push(`brightness(${n3(1 + j.sang / 250)})`);
    if (j.tuong) parts.push(`contrast(${n3(1 + j.tuong / 200)})`);
    if (j.bao) parts.push(`saturate(${n3(1 + j.bao / 100)})`);
    if (j.tong) parts.push(`hue-rotate(${Math.round(j.tong * 0.6)}deg)`);
    const tints = [];
    if (ex.tint) tints.push([ex.tint[0], ex.tint[1], n3(ex.tint[2] * a)]);
    if (j.nhiet) tints.push([j.nhiet > 0 ? '#ff8a1f' : '#1f8bff', 'soft-light', n3(Math.abs(j.nhiet) / 300)]);
    const vig = Math.min(1, (ex.vig || 0) * a + (j.vig || 0) / 100);
    return { css: parts.filter(Boolean).join(' '), tints, vig };
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n3 = x => Math.round(x * 1000) / 1000;
  const J = o => JSON.stringify(o);

  function clipDur(c) { return c.type === 'video' ? Math.max(0.1, (c.out - c.in) / (c.speed || 1)) : Math.max(0.1, c.dur || 2); }

  // cảnh trên video chính (kéo trên khung xem như CapCut): dời tâm (x, y % khung) + xoay + phóng to (zoom) + lật; '' = để nguyên
  function tfCanh(c) {
    const x = c.x == null ? 50 : +c.x, y = c.y == null ? 50 : +c.y, z = +c.zoom || 1, g = +c.xoay || 0;
    if (x === 50 && y === 50 && z === 1 && !g && !c.latN && !c.latD) return '';
    return `translate(${n3(x - 50)}%,${n3(y - 50)}%) rotate(${g}deg) scale(${n3(z * (c.latN ? -1 : 1))},${n3(z * (c.latD ? -1 : 1))})`;
  }
  // ✂ cắt khung (crop) của video / ảnh: crop = {l, t, r, b} (% bỏ đi ở mỗi mép của hình gốc); phần còn lại vừa khung như hình bình thường
  const catKhung = c => { const k = c.crop; return k && (k.l || k.t || k.r || k.b) ? `;object-view-box:inset(${n3(k.t || 0)}% ${n3(k.r || 0)}% ${n3(k.b || 0)}% ${n3(k.l || 0)}%)` : ''; };
  // tỉ lệ rộng / cao của hình sau khi cắt khung
  const tiLeCat = (ar, k) => k ? ar * Math.max(1, 100 - (k.l || 0) - (k.r || 0)) / Math.max(1, 100 - (k.t || 0) - (k.b || 0)) : ar;
  // ◐ mặt nạ (như CapCut): m = {kieu: chia | dai | tron | chu-nhat | tim | sao, x, y (tâm, % khung hình), w, h (cỡ, % bề ngang / cao), xoay (độ), mem (viền mờ %), dao (đảo ngược)}
  //   vẽ thành ảnh SVG làm mask-image (xoay được, viền mờ, đảo ngược); ar = rộng / cao của phần tử mang mặt nạ
  const MAT_NA = { 'chia': 'Chia đôi', 'dai': 'Dải giữa', 'tron': 'Tròn', 'chu-nhat': 'Chữ nhật', 'tim': 'Trái tim', 'sao': 'Ngôi sao' };
  // hình mặt nạ có cỡ (chữ nhật, tròn, sao, tim) quanh tâm (0, 0) theo cỡ w × h: dùng cho ảnh mặt nạ và đường viền khi chỉnh trên khung xem
  function matNaHinh(kieu, w, h) {
    if (kieu === 'chu-nhat') return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
    if (kieu === 'tron') return Array.from({ length: 64 }, (_, i) => [Math.cos(i / 32 * Math.PI) * w / 2, Math.sin(i / 32 * Math.PI) * h / 2]);
    if (kieu === 'sao') return Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? 0.42 : 1; return [Math.cos(a) * w / 2 * k, Math.sin(a) * h / 2 * k]; });
    return Array.from({ length: 72 }, (_, i) => { const t = i / 72 * 2 * Math.PI, x = 16 * Math.sin(t) ** 3, y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)); return [x / 34 * w, (y - 2.5) / 30 * h]; });
  }
  function matNaCss(m, ar) {
    if (!m || !MAT_NA[m.kieu]) return '';
    const VW = 100, VH = n3(100 / (ar || 1)), cx = (m.x == null ? 50 : m.x) * VW / 100, cy = (m.y == null ? 50 : m.y) * VH / 100;
    const w = (m.w || 50) * VW / 100, h = (m.h == null ? (m.w || 50) : m.h) * VH / 100, r = (+m.xoay || 0) * Math.PI / 180, L = 4 * (VW + VH);
    // hình gốc quanh tâm (0, 0) theo cỡ w × h, rồi xoay + dời về tâm
    let pts;
    if (m.kieu === 'chia') pts = [[-L, 0], [L, 0], [L, L], [-L, L]];   // giữ nửa trên đường cắt
    else if (m.kieu === 'dai') pts = [[-L, -h / 2], [L, -h / 2], [L, h / 2], [-L, h / 2]];
    else pts = matNaHinh(m.kieu, w, h);
    if (m.kieu === 'chia') pts = pts.map(([x, y]) => [x, -y]).reverse();   // phần giữ lại ở trên đường cắt
    const d = 'M' + pts.map(([x, y]) => [cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)].map(v => v.toFixed(2)).join(' ')).join('L') + 'Z';
    const ngoai = `M${-L} ${-L}H${L}V${L}H${-L}Z`, mem = Math.max(0, +m.mem || 0) * Math.min(VW, VH) / 200;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="none">${mem ? `<filter id="f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${n3(mem)}"/></filter>` : ''}` +
      `<path d="${m.dao ? ngoai + d : d}" fill="#fff" fill-rule="evenodd"${mem ? ' filter="url(#f)"' : ''}/></svg>`;
    const u = `url('data:image/svg+xml,${encodeURIComponent(svg)}')`;
    return `-webkit-mask-image:${u};mask-image:${u};-webkit-mask-size:100% 100%;mask-size:100% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;`;
  }
  // 🟩 xóa phông xanh (chroma key): bộ lọc SVG làm trong suốt chỗ màu xanh lá / xanh dương; manh 1–4 (càng lớn càng xóa mạnh)
  function khoaMauSvg(id, k) {
    const s = Math.max(0.5, Math.min(5, +k.manh || 2)), xd = k.mau === 'xanh-duong';
    // alpha = alpha gốc + s·(2 kênh còn lại − 2·kênh phông): chỗ vốn trong suốt vẫn trong suốt (không hóa đen);
    // giảm lem màu phông trên viền (trộn kênh phông về trung bình 2 kênh kia). Vùng lọc đúng bằng phần tử, không lấn ra ngoài
    const a = xd ? `${s} ${s} ${-2 * s} 1 0` : `${s} ${-2 * s} ${s} 1 0`, lem = xd ? '1 0 0 0 0  0 1 0 0 0  0.3 0.3 0.4 0 0  0 0 0 1 0' : '1 0 0 0 0  0.3 0.4 0.3 0 0  0 0 1 0 0  0 0 0 1 0';
    return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  ${a}"/><feColorMatrix type="matrix" values="${lem}"/></filter></svg>`;
  }
  // tiếng to dần / nhỏ dần ở đầu / cuối clip (giây): HyperFrames tự làm khi xuất, khung xem trước làm trong SHIM
  const fadeAttr = (fi, fo) => `${fi > 0 ? ` data-fade-in="${n3(fi)}"` : ''}${fo > 0 ? ` data-fade-out="${n3(fo)}"` : ''}`;

  function layout(model) {
    let t = 0;
    const clips = (model.clips || []).map(c => { const o = Object.assign({}, c, { start: n3(t), len: n3(clipDur(c)) }); t += o.len; return o; });
    let end = t;
    (model.texts || []).forEach(x => { end = Math.max(end, x.start + x.dur); });
    (model.phu || []).forEach(p => { end = Math.max(end, p.start + clipDur(p)); });   // lớp phủ dài quá video chính thì video dài theo
    return { clips, total: n3(Math.max(0.5, end)) };
  }

  // Chữ có *từ khoá* thì tô màu nhấn.
  function richText(text, accent, splitChars) {
    const parts = String(text || '').split(/(\*[^*]+\*)/);
    let html = '';
    parts.forEach(p => {
      const hi = /^\*[^*]+\*$/.test(p);
      const s = hi ? p.slice(1, -1) : p;
      // hoạt ảnh từng chữ cái: mỗi chữ cái là 1 khối dời / xoay được (.ch), gói theo từng từ (.tu) để chỉ xuống dòng giữa các từ
      const inner = splitChars
        ? s.split(/(\n| )/).map(w => w === '\n' ? '<br>' : w === ' ' ? ' ' : w ? `<span class="tu">${Array.from(w).map(ch => `<span class="ch">${esc(ch)}</span>`).join('')}</span>` : '').join('')
        : esc(s).replace(/\n/g, '<br>');
      html += hi ? `<span class="hi" style="color:${esc(accent)}">${inner}</span>` : inner;
    });
    return html;
  }

  function fontFaces(model, fonts, base) {
    const used = new Set((model.texts || []).map(t => t.font));
    const out = [];
    const files = new Set();
    (fonts || []).forEach(f => {
      if (!used.has(f.name)) return;
      files.add(f.file);
      out.push(`@font-face{font-family:"${f.name}";src:url("${base}${f.file}");font-weight:${f.variable ? '100 900' : 'normal'};font-display:block}`);
    });
    return { css: out.join('\n'), files };
  }

  function build(model, opts) {
    opts = opts || {};
    const [W, H] = khungOf(model);   // cỡ khung của dự án này (che W, H mặc định cho mọi phần bên dưới)
    const base = Object.assign({ media: 'assets/media/', fonts: 'assets/fonts/', sfx: 'assets/sfx/' }, opts.base || {});
    // Khung xem trước của Studio (opts.nhe): video chỉ tải khi sắp tới lượt (SHIM bật dần), không tải cùng lúc vài chục video mỗi lần sửa.
    // opts.nguon(file): đường dẫn video riêng cho khung xem (chốt bản nhẹ / bản gốc). Xuất video không dùng 2 cái này.
    const vsrc = f => opts.nguon ? esc(opts.nguon(f)) : base.media + esc(f), nap = opts.nhe ? ' preload="none"' : '';
    const L = layout(model);
    const assets = { media: new Set(), fonts: new Set(), sfx: new Set() };
    const ff = fontFaces(model, opts.fonts, base.fonts);
    ff.files.forEach(f => assets.fonts.add(f));
    const body = [], tw = [];
    let z = 1;
    // ◆ khung hình chính (keyframe): kf = [{t (giây tính từ đầu khối), …giá trị}] → GSAP chạy thẳng từ khung này sang khung kia;
    //   trước khung đầu giữ giá trị khung đầu, sau khung cuối giữ khung cuối. gt(k) = thuộc tính GSAP của khung k (phần tử không có transform CSS riêng)
    const coKf = o => Array.isArray(o.kf) && o.kf.length > 0;
    const kfTw = (chon, dau, kf, gt) => {
      const ds = kf.slice().sort((a, b) => a.t - b.t);
      tw.push(`tl.set("${chon}",${J(gt(ds[0]))},0);`);
      for (let j = 1; j < ds.length; j++) {
        const a = ds[j - 1], b = ds[j];
        tw.push(`tl.fromTo("${chon}",${J(gt(a))},${J(Object.assign(gt(b), { duration: n3(Math.max(0.01, b.t - a.t)), ease: 'none', immediateRender: false }))},${n3(dau + a.t)});`);
      }
    };

    // Nền đen toàn khung.
    body.push(`<div id="bg" style="position:absolute;inset:0;background:${esc(model.bg || '#000')}"></div>`);

    // ---- Cảnh (video / ảnh / nền màu) ----
    L.clips.forEach((c0, i) => {
      const id = 'c' + i, wid = 'w' + i;
      const nx = L.clips[i + 1], ext = nx ? (OVERLAP[nx.transition] || 0) : 0;
      const c = ext ? Object.assign({}, c0, { len: n3(c0.len + ext) }) : c0; // phần thời gian hiện của cảnh (kể cả lúc cảnh sau lộ dần)
      const lk = look(c);
      // khung: cover = phóng to lấp đầy (cắt bớt mép); contain = trọn cảnh, nền đen; mo-nen = trọn cảnh, phía sau là chính cảnh đó phóng to làm mờ
      const fit = c.fit === 'contain' || c.fit === 'mo-nen' ? 'contain' : 'cover', moNen = c.fit === 'mo-nen';
      const cat = catKhung(c), NEN = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;object-fit:cover;filter:blur(42px) brightness(.62) saturate(1.15);transform:scale(1.18)${cat}`;
      let inner;
      // phóng to / dời / xoay / lật riêng cảnh: lớp bọc quanh video / ảnh, nền mờ phía sau đứng yên.
      // Khung xem trước luôn có lớp bọc (kéo được ngay); video xuất chỉ có khi cảnh đã chỉnh (dự án cũ xuất y như trước)
      const kfC = coKf(c) && c.type !== 'color', tfC = kfC ? '' : tfCanh(c);   // có khung hình chính: GSAP giữ transform của lớp bọc
      const moC = !kfC && c.opacity != null && c.opacity < 1 ? `;opacity:${n3(c.opacity)}` : '';   // độ hiện rõ của cảnh (lớp bọc không gắn giờ nên HyperFrames không ép về 1)
      // ◐ mặt nạ + 🟩 xóa phông xanh của cảnh: đặt trên lớp bọc (đi theo vị trí / cỡ / xoay của cảnh)
      const mnC = c.type !== 'color' ? matNaCss(c.matNa, W / H) : '', kmC = c.type !== 'color' && c.khoaMau ? `km-${id}` : '';
      if (kmC) body.push(khoaMauSvg(kmC, c.khoaMau));
      const them = `${moC}${mnC ? ';' + mnC : ''}${kmC ? `;filter:url(#${kmC})` : ''}`;
      const boc = s => tfC || kfC || them || opts.nhe ? `<div id="${id}k" style="position:absolute;inset:0${tfC ? `;transform:${tfC}` : ''}${them}">${s}</div>` : s;
      if (kfC) kfTw(`#${id}k`, c.start, c.kf, k => ({ xPercent: n3((k.x == null ? 50 : k.x) - 50), yPercent: n3((k.y == null ? 50 : k.y) - 50), rotation: +k.xoay || 0,
        scaleX: n3((k.zoom || 1) * (c.latN ? -1 : 1)), scaleY: n3((k.zoom || 1) * (c.latD ? -1 : 1)), opacity: k.opacity == null ? 1 : k.opacity }));
      if (c.type === 'video') {
        assets.media.add(c.file);
        const audio = c.mute ? 'muted' : `data-has-audio="true" data-volume="${n3(c.volume == null ? 1 : c.volume)}"${fadeAttr(c.fadeIn, c.fadeOut)}`;
        const nhip = `data-start="${c.start}" data-duration="${c.len}" data-media-start="${n3(c.in)}"${c.speed && c.speed !== 1 ? ` data-playback-rate="${c.speed}"` : ''}`;
        inner = (moNen ? `<video id="${id}n" class="clip" src="${vsrc(c.file)}"${nap} ${nhip} data-track-index="1" muted playsinline style="${NEN}"></video>` : '') +
          boc(`<video id="${id}" class="clip" src="${vsrc(c.file)}"${nap} ${nhip} data-track-index="1" ${audio} playsinline style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;object-fit:${fit}${cat}"></video>`);
      } else if (c.type === 'image') {
        assets.media.add(c.file);
        inner = `<div id="${id}" class="clip" data-start="${c.start}" data-duration="${c.len}" data-track-index="1" style="position:absolute;inset:0;overflow:hidden">` +
          (moNen ? `<img src="${base.media}${esc(c.file)}" style="${NEN}">` : '') +
          boc(`<img id="${id}i" src="${base.media}${esc(c.file)}" style="position:absolute;left:0;top:0;width:${W}px;height:${H}px;object-fit:${fit}${cat}">`) + '</div>';
        if (c.kenburns !== false) tw.push(`tl.fromTo("#${id}i",{scale:1},{scale:1.1,duration:${c.len},ease:"none"},${c.start});`);
      } else {
        inner = `<div id="${id}" class="clip" data-start="${c.start}" data-duration="${c.len}" data-track-index="1" style="position:absolute;inset:0;background:${esc(c.color || '#22313f')}"></div>`;
      }
      // màu nằm ở lớp trong, để chuyển cảnh (blur trên lớp ngoài) không xoá bộ lọc; lớp phủ màu / viền tối chỉ hiện trong thời gian của cảnh
      const timed = `class="clip" data-start="${c.start}" data-duration="${c.len}" data-track-index="2"`;
      const over = lk.tints.map((t, k) => `<div id="${id}t${k}" ${timed} style="position:absolute;inset:0;pointer-events:none;background:${esc(t[0])};mix-blend-mode:${t[1]};opacity:${t[2]}"></div>`).join('') +
        (lk.vig > 0 ? `<div id="${id}v" ${timed} style="position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 45%,rgba(0,0,0,${n3(0.85 * lk.vig)}) 100%)"></div>` : '');
      const fxo = effects(c0, i, c.len);
      body.push(`<div id="${wid}" style="position:absolute;inset:0;z-index:${z++}"><div id="${wid}f" style="position:absolute;inset:0;isolation:isolate;${lk.css ? `filter:${lk.css};` : ''}"><div id="${wid}z" style="position:absolute;inset:0">${inner}</div>${over}${fxo}</div></div>`);

      // Zoom giật (punch-in) trong cảnh.
      (c.punches || []).forEach((p, k) => {
        const at = n3(c.start + p);
        if (at < c.start + c.len) tw.push(`tl.set("#${wid}",{scale:${k % 2 ? 1 : 1.12}},${at});`);
      });

      // Chuyển cảnh vào.
      const tr = i === 0 ? 'none' : (c.transition || 'none');
      const s = c.start;
      if (tr === 'flash') {
        body.push(`<div id="fx${i}" class="clip" data-start="${n3(Math.max(0, s - 0.05))}" data-duration="0.3" style="position:absolute;inset:0;background:#fff;z-index:900"></div>`);
        tw.push(`tl.fromTo("#fx${i}",{opacity:1},{opacity:0,duration:0.28,ease:"power1.out"},${n3(Math.max(0, s - 0.05))});`);
      } else if (tr === 'fade') {
        body.push(`<div id="fx${i}" class="clip" data-start="${n3(Math.max(0, s - 0.25))}" data-duration="0.55" style="position:absolute;inset:0;background:#000;z-index:900"></div>`);
        tw.push(`tl.fromTo("#fx${i}",{opacity:0},{keyframes:[{opacity:1,duration:0.25},{opacity:0,duration:0.28}]},${n3(Math.max(0, s - 0.25))});`);
      } else if (tr === 'zoom') {
        tw.push(`tl.fromTo("#${wid}",{scale:1.35},{scale:1,duration:0.35,ease:"expo.out"},${s});`);
      } else if (tr === 'whip') {
        tw.push(`tl.fromTo("#${wid}",{x:${W},filter:"blur(24px)"},{x:0,filter:"blur(0px)",duration:0.3,ease:"power3.out"},${s});`);
      } else if (tr === 'slide') {
        tw.push(`tl.fromTo("#${wid}",{y:${H}},{y:0,duration:0.35,ease:"power3.out"},${s});`);
      } else if (tr === 'glitch') {
        tw.push(`tl.fromTo("#${wid}",{x:0,skewX:0},{keyframes:[{x:-40,skewX:12,duration:0.05},{x:30,skewX:-8,duration:0.05},{x:-15,skewX:4,duration:0.05},{x:0,skewX:0,duration:0.05}]},${s});`);
      } else if (tr === 'spin') {
        tw.push(`tl.fromTo("#${wid}",{rotation:200,scale:0.2},{rotation:0,scale:1,duration:0.45,ease:"power3.out"},${s});`);
      } else if (tr === 'blur') {
        tw.push(`tl.fromTo("#${wid}",{filter:"blur(40px)",scale:1.08},{filter:"blur(0px)",scale:1,duration:0.4,ease:"power2.out"},${s});`);
      } else if (tr === 'flash-den' || tr === 'chop-mau') {
        const bg = tr === 'flash-den' ? '#000' : 'linear-gradient(120deg,#ff2d55,#7b4fd6 50%,#22d3ee)';
        body.push(`<div id="fx${i}" class="clip" data-start="${n3(Math.max(0, s - 0.06))}" data-duration="0.32" style="position:absolute;inset:0;background:${bg};z-index:900${tr === 'chop-mau' ? ';mix-blend-mode:screen' : ''}"></div>`);
        tw.push(`tl.fromTo("#fx${i}",{opacity:1},{opacity:0,duration:0.3,ease:"power2.out"},${n3(Math.max(0, s - 0.06))});`);
      } else if (tr === 'slide-left') {
        tw.push(`tl.fromTo("#${wid}",{x:${-W}},{x:0,duration:0.35,ease:"power3.out"},${s});`);
      } else if (tr === 'roi') {
        tw.push(`tl.fromTo("#${wid}",{y:${-H}},{y:0,duration:0.45,ease:"bounce.out"},${s});`);
      } else if (tr === 'lat-3d') {
        tw.push(`tl.fromTo("#${wid}",{rotationY:-95,transformPerspective:1600,opacity:0},{rotationY:0,opacity:1,duration:0.45,ease:"power3.out"},${s});`);
      } else if (tr === 'wipe') {
        tw.push(`tl.fromTo("#${wid}",{clipPath:"inset(0% 100% 0% 0%)"},{clipPath:"inset(0% 0% 0% 0%)",duration:0.4,ease:"power2.inOut"},${s});`);
      } else if (tr === 'circle') {
        tw.push(`tl.fromTo("#${wid}",{clipPath:"circle(0% at 50% 50%)"},{clipPath:"circle(80% at 50% 50%)",duration:0.45,ease:"power2.out"},${s});`);
      } else if (tr === 'zoom-out') {
        tw.push(`tl.fromTo("#${wid}",{scale:0.35,opacity:0},{scale:1,opacity:1,duration:0.4,ease:"power3.out"},${s});`);
      } else if (tr === 'rung') {
        tw.push(`tl.fromTo("#${wid}",{x:0,y:0},{keyframes:[{x:-50,y:20,rotation:-3,duration:0.04},{x:40,y:-25,rotation:2,duration:0.04},{x:-30,y:15,rotation:-1,duration:0.04},{x:18,y:-8,rotation:1,duration:0.04},{x:0,y:0,rotation:0,duration:0.05}]},${s});`);
      } else if (tr === 'zoom-xoay') {
        tw.push(`tl.fromTo("#${wid}",{scale:1.7,rotation:28,opacity:0},{scale:1,rotation:0,opacity:1,duration:0.42,ease:"expo.out"},${s});`);
      } else if (tr === 'keo-vao') {
        tw.push(`tl.fromTo("#${wid}",{scale:0.55,filter:"blur(22px)",opacity:0},{scale:1,filter:"blur(0px)",opacity:1,duration:0.4,ease:"power3.out"},${s});`);
      } else if (tr === 'zoom-vut') {
        tw.push(`tl.fromTo("#${wid}",{scale:2.3,filter:"blur(30px)"},{scale:1,filter:"blur(0px)",duration:0.35,ease:"power4.out"},${s});`);
      } else if (tr === 'lia-doc') {
        tw.push(`tl.fromTo("#${wid}",{y:${Math.round(H * 0.9)},filter:"blur(26px)"},{y:0,filter:"blur(0px)",duration:0.3,ease:"power3.out"},${s});`);
      } else if (tr === 'tach-doi') {
        tw.push(`tl.fromTo("#${wid}",{clipPath:"inset(0% 50% 0% 50%)"},{clipPath:"inset(0% 0% 0% 0%)",duration:0.4,ease:"power2.inOut"},${s});`);
      } else if (tr === 'rem-doc') {
        tw.push(`tl.fromTo("#${wid}",{clipPath:"inset(50% 0% 50% 0%)"},{clipPath:"inset(0% 0% 0% 0%)",duration:0.4,ease:"power2.inOut"},${s});`);
      } else if (tr === 'hinh-thoi') {
        tw.push(`tl.fromTo("#${wid}",{clipPath:"polygon(50% 50%,50% 50%,50% 50%,50% 50%)"},{clipPath:"polygon(50% -60%,160% 50%,50% 160%,-60% 50%)",duration:0.45,ease:"power2.in"},${s});`);
      } else if (tr === 'quet-cheo') {
        tw.push(`tl.fromTo("#${wid}",{clipPath:"polygon(-40% 0%,-40% 0%,-80% 100%,-80% 100%)"},{clipPath:"polygon(-40% 0%,140% 0%,100% 100%,-80% 100%)",duration:0.45,ease:"power2.inOut"},${s});`);
      } else if (tr === 'nhieu-mau') {
        tw.push(`tl.fromTo("#${wid}",{filter:"hue-rotate(110deg) saturate(3) contrast(1.5)",x:-24},{keyframes:[{x:20,duration:0.05},{x:-12,filter:"hue-rotate(-70deg) saturate(2.2) contrast(1.3)",duration:0.06},{x:0,filter:"hue-rotate(0deg) saturate(1) contrast(1)",duration:0.14}]},${s});`);
      } else if (tr === 'loe-zoom') {
        body.push(`<div id="fx${i}" class="clip" data-start="${n3(Math.max(0, s - 0.05))}" data-duration="0.35" style="position:absolute;inset:0;background:#fff;z-index:900"></div>`);
        tw.push(`tl.fromTo("#fx${i}",{opacity:1},{opacity:0,duration:0.32,ease:"power1.out"},${n3(Math.max(0, s - 0.05))});`, `tl.fromTo("#${wid}",{scale:1.25},{scale:1,duration:0.4,ease:"expo.out"},${s});`);
      } else if (tr === 'lat-doc') {
        tw.push(`tl.fromTo("#${wid}",{rotationX:95,transformPerspective:1600,opacity:0},{rotationX:0,opacity:1,duration:0.45,ease:"power3.out"},${s});`);
      } else if (tr === 'nhay-khung') {
        tw.push(`tl.fromTo("#${wid}",{scale:1.28},{keyframes:[{scale:0.94,duration:0.1},{scale:1.05,duration:0.08},{scale:1,duration:0.08}],ease:"power2.out"},${s});`);
      } else if (tr === 'hoa-tron') {
        tw.push(`tl.fromTo("#${wid}",{opacity:0},{opacity:1,duration:0.5,ease:"sine.inOut"},${s});`);
      }
      const pack = (SFX_PACKS[model.sfxPack] || SFX_PACKS[''])[1];
      const tsfx = c0.trSfx === 'none' ? '' : (c0.trSfx || pack[tr] || TRANSITION_SFX[tr]);
      if (tr !== 'none' && tsfx && model.transitionSfx !== false) addSfx(tsfx, Math.max(0, s - 0.08), 0.6);   // vừa nghe, không lấn lời / nhạc
    });

    // ---- Lớp phủ video / ảnh (hàng LỚP PHỦ trên timeline, như CapCut): khung hình trong khung hình, đè lên video chính, dưới chữ / sticker.
    //      p = {type: video|image, file, in, out, speed, dur, start, hang (1 = hàng sát video chính), x, y (tâm, % khung), w (% bề ngang), ar (rộng/cao), mute, volume, bo (bo góc px),
    //           xoay (độ), latN / latD (lật ngang / dọc), opacity (0–1), blend (kiểu hòa trộn CSS), adj (độ sáng / tương phản / bão hòa / tông, như cảnh), fadeIn / fadeOut (giây)}
    //      Thời gian gắn trên chính thẻ <video> (luật HyperFrames), khung bọc ngoài chỉ để đặt chỗ + bo góc + xoay / lật (không có hoạt ảnh GSAP nào đụng tới)
    (model.phu || []).forEach((p, i) => {
      const id = 'p' + i, s = n3(p.start), d = n3(clipDur(p));
      const kfP = coKf(p);   // có khung hình chính: GSAP giữ chỗ / cỡ / xoay / độ hiện rõ của khung bọc
      const tf = kfP ? '' : `translate(-50%,-50%)${+p.xoay ? ` rotate(${+p.xoay}deg)` : ''}${p.latN || p.latD ? ` scale(${p.latN ? -1 : 1},${p.latD ? -1 : 1})` : ''}`;
      const arP = tiLeCat(p.ar || W / H, p.crop), km = p.khoaMau ? `km-${id}` : '';   // 🟩 xóa phông xanh: bộ lọc SVG riêng của lớp phủ này
      if (km) body.push(khoaMauSvg(km, p.khoaMau));
      const mau = [km ? `url(#${km})` : '', p.adj ? look({ adj: p.adj }).css : ''].filter(Boolean).join(' '), cat = catKhung(p);
      const box = `position:absolute;left:${p.x == null ? 50 : p.x}%;top:${p.y == null ? 50 : p.y}%;width:${p.w || 50}%;aspect-ratio:${n3(arP)};` +
        `${tf ? `transform:${tf};` : ''}${!kfP && p.opacity != null && p.opacity < 1 ? `opacity:${n3(p.opacity)};` : ''}${p.blend && p.blend !== 'normal' ? `mix-blend-mode:${esc(p.blend)};` : ''}${mau ? `filter:${mau};` : ''}` +
        `${matNaCss(p.matNa, arP)}overflow:hidden;border-radius:${p.bo || 0}px;z-index:${150 + (p.hang || 1) * 10 + i % 10}`;
      if (kfP) kfTw(`#${id}`, p.start, p.kf, k => ({ left: (k.x == null ? 50 : k.x) + '%', top: (k.y == null ? 50 : k.y) + '%', width: (k.w || 50) + '%', xPercent: -50, yPercent: -50,
        rotation: +k.xoay || 0, scaleX: p.latN ? -1 : 1, scaleY: p.latD ? -1 : 1, opacity: k.opacity == null ? 1 : k.opacity }));
      assets.media.add(p.file);
      if (p.type === 'video') {
        const audio = p.mute ? 'muted' : `data-has-audio="true" data-volume="${n3(p.volume == null ? 1 : p.volume)}"${fadeAttr(p.fadeIn, p.fadeOut)}`;
        body.push(`<div id="${id}" style="${box}"><video id="${id}v" class="clip" src="${vsrc(p.file)}"${nap} data-start="${s}" data-duration="${d}" data-media-start="${n3(p.in || 0)}"` +
          `${p.speed && p.speed !== 1 ? ` data-playback-rate="${p.speed}"` : ''} data-track-index="2" ${audio} playsinline style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover${cat}"></video></div>`);
      } else {
        // khung bọc không gắn giờ (HyperFrames ép opacity 1 cho phần tử gắn giờ): độ hiện rõ / khung hình chính đặt trên khung bọc mới ăn khi xuất
        body.push(`<div id="${id}" style="${box}"><div id="${id}v" class="clip" data-start="${s}" data-duration="${d}" data-track-index="2" style="position:absolute;inset:0"><img src="${base.media}${esc(p.file)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover${cat}"></div></div>`);
      }
    });

    // ---- Lớp phủ tối (làm nổi chữ ở cảnh kết) ----
    // o.y + o.h (% khung): chỉ phủ 1 dải ngang, vd che dải chữ Trung in sẵn để phụ đề Việt nằm lên (lồng tiếng, 29/11/2026); không có = phủ cả khung như cũ
    (model.overlays || []).forEach((o, i) => {
      const vung = o.h > 0 ? `left:0;right:0;top:${n3(+o.y || 0)}%;height:${n3(+o.h)}%` : 'inset:0';
      body.push(`<div id="ov${i}" class="clip" data-start="${n3(o.start)}" data-duration="${n3(o.dur)}" data-track-index="2" style="position:absolute;${vung};background:${esc(o.color || '#000')};z-index:${400 + i}"></div>`);
      tw.push(`tl.fromTo("#ov${i}",{opacity:0},{opacity:${o.opacity == null ? 0.55 : o.opacity},duration:0.3},${n3(o.start)});`);
    });

    // ---- Hiệu ứng phủ: vệt sáng (leak), thanh tiến trình ----
    (model.fx || []).forEach((f, i) => {
      const id = 'fx' + 'o' + i, s = n3(f.start), d = n3(f.dur);
      if (f.type === 'leak') {
        body.push(`<div id="${id}" class="clip" data-start="${s}" data-duration="${d}" data-track-index="2" style="position:absolute;inset:0;z-index:450;overflow:hidden;mix-blend-mode:screen">` +
          `<div id="${id}g" style="position:absolute;top:-20%;left:-60%;width:120%;height:140%;background:radial-gradient(ellipse at center,rgba(255,170,90,.85) 0%,rgba(255,80,140,.45) 35%,rgba(255,80,140,0) 70%)"></div></div>`);
        tw.push(`tl.fromTo("#${id}g",{x:-300,opacity:0},{keyframes:[{x:${Math.round(W * 0.45)},opacity:1,duration:${n3(d * 0.45)}},{x:${W},opacity:0,duration:${n3(d * 0.5)}}],ease:"sine.inOut"},${s});`);
      } else if (f.type === 'progress') {
        body.push(`<div id="${id}" class="clip" data-start="${s}" data-duration="${d}" data-track-index="2" style="position:absolute;left:0;right:0;bottom:0;height:12px;z-index:880;background:rgba(255,255,255,.18)">` +
          `<div id="${id}b" style="height:100%;width:100%;transform-origin:0 50%;background:${esc(f.color || '#FFE14D')}"></div></div>`);
        tw.push(`tl.fromTo("#${id}b",{scaleX:0},{scaleX:1,duration:${d},ease:"none"},${s});`);
      }
    });

    // ---- Sticker (emoji) theo từ khoá, có tia lấp lánh ----
    (model.stickers || []).forEach((k, i) => {
      const id = 'st' + i, s = n3(k.start), d = n3(k.dur || 1.4), size = k.size || 180;
      const sparks = k.burst ? Array.from({ length: 8 }, (_, j) => `<i id="${id}p${j}" style="position:absolute;left:50%;top:50%;width:${Math.round(size * 0.09)}px;height:${Math.round(size * 0.09)}px;margin:-${Math.round(size * 0.045)}px;border-radius:50%;background:${j % 2 ? '#FFE14D' : '#ffffff'}"></i>`).join('') : '';
      body.push(`<div id="${id}" class="clip" data-start="${s}" data-duration="${d}" data-track-index="3" data-layout-allow-overflow ` +
        `style="position:absolute;left:${k.x == null ? 50 : k.x}%;top:${k.y == null ? 45 : k.y}%;width:${size * 2}px;height:${size * 2}px;transform:translate(-50%,-50%);z-index:${700 + i}">` +
        `${sparks}<div id="${id}e" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:${size}px;line-height:1;font-family:'Segoe UI Emoji','Noto Color Emoji','Apple Color Emoji',sans-serif;filter:drop-shadow(0 10px 14px rgba(0,0,0,.45))">${esc(k.emoji)}</div></div>`);
      const e = `#${id}e`;
      if (k.anim === 'bounce') tw.push(`tl.fromTo("${e}",{y:-500,opacity:0},{y:0,opacity:1,duration:0.55,ease:"bounce.out"},${s});`);
      else if (k.anim === 'spin') tw.push(`tl.fromTo("${e}",{rotation:-200,scale:0},{rotation:0,scale:1,duration:0.5,ease:"back.out(1.8)"},${s});`);
      else tw.push(`tl.fromTo("${e}",{scale:0,rotation:-15},{scale:1,rotation:0,duration:0.4,ease:"back.out(2.6)"},${s});`);
      tw.push(`tl.to("${e}",{rotation:8,duration:0.25,yoyo:true,repeat:${Math.max(1, Math.floor((d - 0.8) / 0.25))},ease:"sine.inOut"},${n3(s + 0.45)});`);
      tw.push(`tl.to("${e}",{scale:0,opacity:0,duration:0.22,ease:"back.in(2)"},${n3(s + d - 0.25)});`);
      if (k.burst) for (let j = 0; j < 8; j++) {
        const a = j * Math.PI / 4, r = size * 0.95;
        tw.push(`tl.fromTo("#${id}p${j}",{x:0,y:0,opacity:1,scale:1},{x:${Math.round(Math.cos(a) * r)},y:${Math.round(Math.sin(a) * r)},opacity:0,scale:0.3,duration:0.55,ease:"power2.out"},${n3(s + 0.08)});`);
      }
    });

    // ---- Chữ ----
    (model.texts || []).forEach((t, i) => {
      const id = 't' + i;
      const split = ['typewriter', 'wave', 'roi-chu', 'phong-chu', 'bay-tung-chu', 'xoay-3d-chu', 'mo-tung-chu', 'roi-xoay', 'nhay-tung-chu'].includes(t.anim);   // hoạt ảnh từng chữ cái
      const size = t.size || 80;
      const stroke = t.stroke ? `-webkit-text-stroke:${t.stroke}px ${esc(t.strokeColor || '#000')};paint-order:stroke fill;` : '';
      const shadow = t.shadow ? 'text-shadow:0 8px 0 rgba(0,0,0,.35);' : '';
      const box = t.bg ? `background:${esc(t.bg)};padding:${Math.round(size * 0.22)}px ${Math.round(size * 0.45)}px;border-radius:${t.radius == null ? Math.round(size * 0.35) : t.radius}px;` : '';
      const deco = t.strike ? `text-decoration:line-through;text-decoration-color:${esc(t.strikeColor || '#ff3b5c')};text-decoration-thickness:${Math.max(4, Math.round(size / 10))}px;` : '';
      // Single quotes: this string lives inside a double-quoted style="" attribute.
      const style = `font-family:'${esc(t.font || 'Montserrat')}',sans-serif;font-weight:${t.weight || 800};font-size:${size}px;line-height:1.15;color:${esc(t.color || '#fff')};` +
        `${stroke}${shadow}${box}${deco}${t.upper ? 'text-transform:uppercase;' : ''}display:inline-block;text-align:center;white-space:pre-wrap;`;
      // lớp chữ sáng chồng lên (ánh sáng chạy / cầu vồng): cùng chữ, cùng cỡ, cùng chỗ xuống dòng, chỉ tô dải màu trong nét chữ
      const lop = LOP_SANG[t.loop] || (t.anim === 'chay-sang' ? LOP_SANG['chay-sang'] : '');
      const lopHtml = !lop ? '' : `<span id="${id}g" aria-hidden="true" style="position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;font-family:'${esc(t.font || 'Montserrat')}',sans-serif;` +
        `font-weight:${t.weight || 800};font-size:${size}px;line-height:1.15;${t.bg ? `padding:${Math.round(size * 0.22)}px ${Math.round(size * 0.45)}px;` : ''}${t.upper ? 'text-transform:uppercase;' : ''}` +
        `display:inline-block;text-align:center;white-space:pre-wrap;color:transparent;background:${lop};background-size:${t.loop === 'cau-vong' ? '200%' : '300%'} 100%;-webkit-background-clip:text;background-clip:text">` +
        `${richText(String(t.text || '').replace(/\*/g, ''), '', split)}</span>`;
      // 💥 bùng nổ: tia sáng bắn ra sau chữ
      const tia = t.anim !== 'bung-no' ? '' : `<div style="position:absolute;left:50%;top:50%;width:0;height:0;z-index:-1">` + Array.from({ length: 12 }, (_, j) =>
        `<i style="position:absolute;left:0;top:0;transform:rotate(${j * 30}deg)"><b id="${id}r${j}" style="position:absolute;left:${-Math.round(size * 0.06)}px;bottom:${Math.round(size * 0.55)}px;width:${Math.round(size * 0.12)}px;height:${Math.round(size * (j % 2 ? 0.9 : 1.4))}px;` +
        `border-radius:${size}px;background:linear-gradient(rgba(255,225,77,0),${j % 3 ? '#FFE14D' : '#ffffff'});transform-origin:50% 100%"></b></i>`).join('') + `</div>`;
      // ◆ chữ có khung hình chính: lớp bọc riêng #tNk chạy vị trí (dời so với chỗ gốc) / cỡ (phóng cả khối) / xoay / độ hiện rõ, không đụng các lớp có hoạt ảnh
      const kfT = coKf(t), boc = kfT || t.xoay;
      body.push(`<div id="${id}" class="clip" data-start="${n3(t.start)}" data-duration="${n3(t.dur)}" data-track-index="3" data-layout-allow-overflow data-layout-allow-overlap ` +
        `style="position:absolute;left:${t.x == null ? 50 : t.x}%;top:${t.y == null ? 50 : t.y}%;width:${t.w || 88}%;transform:translate(-50%,-50%);text-align:center;z-index:${500 + i}">${tia}` +
        // t.xoay: nghiêng cả khối chữ (nhãn dán SALE, HOT…); lớp nghiêng riêng, không đụng các lớp có hoạt ảnh
        `${kfT ? `<div id="${id}k" style="display:inline-block">` : t.xoay ? `<div style="display:inline-block;transform:rotate(${+t.xoay || 0}deg)">` : ''}<div id="${id}a" style="display:inline-block"><span id="${id}b" style="display:inline-block;position:relative"><span id="${id}t" style="${style}">${richText(t.text, t.accent || '#ffe14d', split)}</span>${lopHtml}</span></div>${boc ? '</div>' : ''}</div>`);
      if (kfT) kfTw(`#${id}k`, t.start, t.kf, k => ({ x: n3(((k.x == null ? 50 : k.x) - (t.x == null ? 50 : t.x)) * W / 100), y: n3(((k.y == null ? 50 : k.y) - (t.y == null ? 50 : t.y)) * H / 100),
        rotation: +k.xoay || 0, scale: n3((k.size || size) / size), opacity: k.opacity == null ? 1 : k.opacity }));
      animText(id, t);
      if (t.sfx) addSfx(t.sfx, t.start, t.sfxVolume == null ? 0.9 : t.sfxVolume);
    });

    // ---- Âm thanh (nhạc nền, hiệu ứng thêm tay) ----
    (model.audio || []).forEach(a => {
      if (a.kind === 'sfx') addSfx(a.file.replace(/\.mp3$/, ''), a.start, a.volume == null ? 0.9 : a.volume);
      else {
        assets.media.add(a.file);
        const dur = a.dur || (L.total - (a.start || 0));
        // kind 'tach' = tiếng tách ra từ 1 cảnh video (file là chính video đó, giữ tốc độ của cảnh)
        const src = a.kind === 'tach' ? vsrc(a.file) : base.media + esc(a.file), toc = a.speed && a.speed !== 1 ? ` data-playback-rate="${a.speed}"` : '';
        body.push(`<audio id="m${body.length}" class="clip" src="${src}" data-start="${n3(a.start || 0)}" data-duration="${n3(dur)}" data-media-start="${n3(a.in || 0)}"${toc} data-volume="${n3(a.volume == null ? 0.3 : a.volume)}"${fadeAttr(a.fadeIn, a.fadeOut == null ? (a.kind === 'music' ? 1.5 : 0) : a.fadeOut)} data-track-index="${a.kind === 'voice' || a.kind === 'tach' || a.kind === 'thu' ? 4 : 5}"></audio>`);   // 'thu' = 🎙 thu âm từ micro (file WAV trong media)
      }
    });

    /* Hiệu ứng cảnh -> HTML lớp phủ (trả về) + tween. #wN: khung ngoài, #wNf: lớp màu (rung/lắc), #wNz: lớp zoom */
    function effects(c, i, len) {
      const list = c.fx || [];
      if (!list.length) return '';
      const wid = 'w' + i, s = c.start, e = s + len, f = `#${wid}f`, zl = `#${wid}z`;
      const timed = `class="clip" data-start="${n3(s)}" data-duration="${n3(len)}" data-track-index="2"`;
      const rnd = k => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
      let beats = (model.beats || []).filter(b => b > s + 0.2 && b < e - 0.1);
      if (!beats.length) for (let b = s + 0.5; b < e - 0.1; b += 0.5) beats.push(n3(b));
      let html = '';
      const ov = (k, style) => { html += `<div id="${wid}x${k}" ${timed} style="position:absolute;inset:0;pointer-events:none;${style}"></div>`; return `#${wid}x${k}`; };
      list.forEach(k => {
        if (k === 'rung') {
          const n = Math.min(90, Math.floor(len / 0.07)), kf = [];
          for (let j = 0; j < n; j++) kf.push(`{x:${Math.round((rnd(j) - 0.5) * 24)},y:${Math.round((rnd(j + 99) - 0.5) * 24)},duration:0.07}`);
          tw.push(`tl.set("${f}",{scale:1.06},${n3(s)});`, `tl.to("${f}",{keyframes:[${kf.join(',')}],ease:"none"},${n3(s)});`);
        } else if (k === 'lac-lu') {
          tw.push(`tl.fromTo("${f}",{rotation:-1.6,scale:1.07},{rotation:1.6,duration:0.9,ease:"sine.inOut",yoyo:true,repeat:${Math.max(0, Math.floor(len / 0.9) - 1)}},${n3(s)});`);
        } else if (k === 'giat-khung') {
          beats.forEach((b, j) => tw.push(`tl.fromTo("${f}",{skewX:${j % 2 ? -10 : 10},x:${j % 2 ? 25 : -25}},{skewX:0,x:0,duration:0.14,ease:"power2.out"},${n3(b)});`));
        } else if (k === 'zoom-cham' || k === 'zoom-lui') {
          const a = k === 'zoom-cham' ? 1 : 1.18, b = k === 'zoom-cham' ? 1.18 : 1;
          tw.push(`tl.fromTo("${zl}",{scale:${a}},{scale:${b},duration:${n3(len)},ease:"none"},${n3(s)});`);
        } else if (k === 'zoom-nhip') {
          beats.forEach(b => tw.push(`tl.fromTo("#${wid}",{scale:1.09},{scale:1,duration:0.28,ease:"power2.out"},${n3(b)});`));
        } else if (k === 'tim-dap') {
          beats.forEach(b => tw.push(`tl.fromTo("#${wid}",{scale:1},{keyframes:[{scale:1.05,duration:0.08},{scale:1,duration:0.08},{scale:1.03,duration:0.08},{scale:1,duration:0.12}]},${n3(b)});`));
        } else if (k === 'nhay-sang') {
          const o = ov(k, 'background:#fff;opacity:0');
          beats.forEach(b => tw.push(`tl.fromTo("${o}",{opacity:0.55},{opacity:0,duration:0.2,ease:"power1.out"},${n3(b)});`));
        } else if (k === 'loe-sang') {
          html += `<div id="${wid}xl" ${timed} style="position:absolute;inset:0;pointer-events:none;overflow:hidden;mix-blend-mode:screen"><div id="${wid}xlg" style="position:absolute;top:-20%;left:-60%;width:120%;height:140%;background:radial-gradient(ellipse at center,rgba(255,170,90,.8) 0%,rgba(255,80,140,.4) 35%,rgba(255,80,140,0) 70%)"></div></div>`;
          tw.push(`tl.fromTo("#${wid}xlg",{x:-300,opacity:0},{keyframes:[{x:${Math.round(W * 0.45)},opacity:1,duration:${n3(len * 0.45)}},{x:${W},opacity:0,duration:${n3(len * 0.5)}}],ease:"sine.inOut"},${n3(s)});`);
        } else if (k === 'phat-sang') {
          const o = ov(k, 'background:radial-gradient(ellipse at center,#fff 0%,rgba(255,255,255,.4) 60%,rgba(255,255,255,0) 100%);mix-blend-mode:soft-light;opacity:0.15');
          tw.push(`tl.fromTo("${o}",{opacity:0.12},{opacity:0.45,duration:0.8,ease:"sine.inOut",yoyo:true,repeat:${Math.max(0, Math.floor(len / 0.8) - 1)}},${n3(s)});`);
        } else if (k === 'hat-phim') {
          const o = ov(k, `background:url("${NOISE}");background-size:256px 256px;mix-blend-mode:overlay;opacity:0.4`);
          const n = Math.min(120, Math.floor(len / 0.08));
          for (let j = 0; j < n; j++) tw.push(`tl.set("${o}",{backgroundPosition:"${Math.round(rnd(j) * 256)}px ${Math.round(rnd(j + 50) * 256)}px"},${n3(s + j * 0.08)});`);
        } else if (k === 'soc-tv') {
          const o = ov(k, 'background:repeating-linear-gradient(0deg,rgba(0,0,0,.28) 0 3px,rgba(0,0,0,0) 3px 7px);opacity:0.9');
          const n = Math.min(60, Math.floor(len / 0.15)), kf = [];
          for (let j = 0; j < n; j++) kf.push(`{opacity:${n3(0.65 + rnd(j) * 0.35)},y:${Math.round(rnd(j + 7) * 6)},duration:0.15}`);
          tw.push(`tl.to("${o}",{keyframes:[${kf.join(',')}],ease:"none"},${n3(s)});`);
        } else if (HAT[k]) {
          // hạt bay (tuyết, tim, bong bóng, mưa): vị trí dựng từ số ngẫu nhiên cố định, rơi / bay vòng lại bằng wrap -> khung nào cũng tính lại được
          const h = HAT[k], id = `${wid}x${k}`;
          let inner = '';
          for (let j = 0; j < h.n; j++) {
            const sz = Math.round(h.size[0] + rnd(j + 3) * (h.size[1] - h.size[0])), x0 = Math.round(rnd(j) * W), y0 = Math.round(rnd(j + 40) * H);
            inner += `<i id="${id}${j}" style="position:absolute;left:${x0}px;top:0;${h.css(sz, j)}">${h.chu || ''}</i>`;
            const di = Math.round((h.toc[0] + rnd(j + 9) * (h.toc[1] - h.toc[0])) * len) * h.huong;
            tw.push(`tl.fromTo("#${id}${j}",{y:${y0}},{y:${y0 + di},duration:${n3(len)},ease:"none",modifiers:{y:gsap.utils.unitize(gsap.utils.wrap(-120,${H + 120}))}},${n3(s)});`);
            if (h.lac) tw.push(`tl.fromTo("#${id}${j}",{x:${-h.lac}},{x:${h.lac},duration:${n3(1 + rnd(j + 5))},ease:"sine.inOut",yoyo:true,repeat:${Math.max(0, Math.floor(len / (1 + rnd(j + 5))) - 1)}},${n3(s)});`);
          }
          html += `<div id="${id}" ${timed} style="position:absolute;inset:0;pointer-events:none;overflow:hidden;${h.nen || ''}">${inner}</div>`;
        } else if (k === 'lap-lanh') {
          let inner = '';
          for (let j = 0; j < 14; j++) {
            const sz = Math.round(30 + rnd(j + 3) * 50), d0 = n3(0.35 + rnd(j + 6) * 0.35), at = n3(s + rnd(j + 8) * 0.9);
            inner += `<i id="${wid}xs${j}" style="position:absolute;left:${Math.round(rnd(j) * 94 + 3)}%;top:${Math.round(rnd(j + 20) * 80 + 5)}%;font-style:normal;font-size:${sz}px;line-height:1;color:${j % 3 ? '#fff' : '#FFE14D'};text-shadow:0 0 18px rgba(255,255,255,.9)">✦</i>`;
            tw.push(`tl.fromTo("#${wid}xs${j}",{scale:0,opacity:0,rotation:0},{scale:1,opacity:1,rotation:45,duration:${d0},ease:"sine.inOut",yoyo:true,repeat:${Math.max(1, Math.floor((s + len - at) / d0) - 1)}},${at});`);
          }
          html += `<div id="${wid}xs" ${timed} style="position:absolute;inset:0;pointer-events:none;overflow:hidden">${inner}</div>`;
        } else if (k === 'phao-giay') {
          // pháo giấy bung ra lúc vào cảnh rồi rơi xuống
          const MAU = ['#ff3b5c', '#FFE14D', '#22d3ee', '#7b4fd6', '#34d399', '#ff8a1f'];
          let inner = '';
          for (let j = 0; j < 36; j++) {
            const a = rnd(j) * Math.PI * 2, r = 250 + rnd(j + 2) * 380, bx = Math.round(Math.cos(a) * r), by = Math.round(Math.sin(a) * r * 0.7 - 260);
            inner += `<i id="${wid}xc${j}" style="position:absolute;left:50%;top:38%;width:${Math.round(12 + rnd(j + 4) * 10)}px;height:${Math.round(20 + rnd(j + 5) * 14)}px;background:${MAU[j % MAU.length]};border-radius:3px"></i>`;
            tw.push(`tl.fromTo("#${wid}xc${j}",{x:0,y:0,rotation:0,opacity:1},{keyframes:[{x:${bx},y:${by},rotation:${Math.round(rnd(j + 7) * 360)},duration:0.55,ease:"power3.out"},{y:${by + 900},x:${bx + Math.round((rnd(j + 8) - 0.5) * 200)},rotation:${Math.round(rnd(j + 9) * 720)},opacity:0,duration:${n3(Math.min(2.2, Math.max(0.6, len - 0.6)))},ease:"power1.in"}]},${n3(s)});`);
          }
          html += `<div id="${wid}xc" ${timed} style="position:absolute;inset:0;pointer-events:none;overflow:hidden">${inner}</div>`;
        } else if (k === 'vien-neon') {
          const o = ov(k, 'border:7px solid #ff3bd4;box-shadow:inset 0 0 70px 14px rgba(255,59,212,.75),0 0 40px rgba(34,211,238,.6);border-radius:28px');
          tw.push(`tl.fromTo("${o}",{opacity:0.45,borderColor:"#ff3bd4"},{opacity:1,borderColor:"#22d3ee",duration:0.6,ease:"sine.inOut",yoyo:true,repeat:${Math.max(0, Math.floor(len / 0.6) - 1)}},${n3(s)});`);
        } else if (k === 'khung-quay') {
          // khung máy quay: 4 góc + chấm đỏ REC nhấp nháy
          const g = (st) => `<i style="position:absolute;width:90px;height:90px;${st}"></i>`, b = '7px solid rgba(255,255,255,.92)';
          html += `<div id="${wid}xk" ${timed} style="position:absolute;inset:0;pointer-events:none">` +
            g(`left:6%;top:5%;border-left:${b};border-top:${b}`) + g(`right:6%;top:5%;border-right:${b};border-top:${b}`) +
            g(`left:6%;bottom:5%;border-left:${b};border-bottom:${b}`) + g(`right:6%;bottom:5%;border-right:${b};border-bottom:${b}`) +
            `<div style="position:absolute;left:10%;top:8.5%;display:flex;align-items:center;gap:16px;font:700 44px 'Montserrat',sans-serif;color:#fff;text-shadow:0 2px 8px rgba(0,0,0,.6)"><i id="${wid}xkd" style="width:30px;height:30px;border-radius:50%;background:#ff2d2d;display:inline-block"></i>REC</div></div>`;
          tw.push(`tl.fromTo("#${wid}xkd",{opacity:1},{opacity:0.15,duration:0.5,ease:"steps(1)",yoyo:true,repeat:${Math.max(0, Math.floor(len / 0.5) - 1)}},${n3(s)});`);
        } else if (k === 'ruc-ro') {
          const o = ov(k, 'background:linear-gradient(120deg,rgba(255,0,128,.6),rgba(255,200,0,.6),rgba(0,200,255,.6),rgba(255,0,128,.6));background-size:300% 300%;mix-blend-mode:soft-light;opacity:0.6');
          tw.push(`tl.fromTo("${o}",{backgroundPosition:"0% 50%"},{backgroundPosition:"100% 50%",duration:${n3(len)},ease:"none"},${n3(s)});`);
        }
      });
      return html;
    }

    function addSfx(name, at, vol) {
      const file = name + '.mp3';
      if (opts.sfxAvailable && !opts.sfxAvailable(file)) return;
      assets.sfx.add(file);
      body.push(`<audio id="s${body.length}" class="clip" src="${base.sfx}${esc(name)}.mp3" data-start="${n3(at)}" data-volume="${n3(vol)}" data-track-index="6"></audio>`);
    }

    function animText(id, t) {
      const a = `#${id}a`, b = `#${id}b`, s = n3(t.start), e = n3(t.start + t.dur);
      const ch = `#${id}t .ch`, cs = t.size || 80;
      switch (t.anim) {
        case 'pop': tw.push(`tl.fromTo("${a}",{scale:0.3,opacity:0},{scale:1,opacity:1,duration:0.35,ease:"back.out(2.2)"},${s});`); break;
        case 'bounce': tw.push(`tl.fromTo("${a}",{y:-420,opacity:0},{y:0,opacity:1,duration:0.6,ease:"bounce.out"},${s});`); break;
        case 'slide-up': tw.push(`tl.fromTo("${a}",{y:120,opacity:0},{y:0,opacity:1,duration:0.4,ease:"power3.out"},${s});`); break;
        case 'slide-left': tw.push(`tl.fromTo("${a}",{x:700,opacity:0},{x:0,opacity:1,duration:0.4,ease:"expo.out"},${s});`); break;
        case 'fade': tw.push(`tl.fromTo("${a}",{opacity:0},{opacity:1,duration:0.45},${s});`); break;
        case 'zoom-out': tw.push(`tl.fromTo("${a}",{scale:2.6,opacity:0},{scale:1,opacity:1,duration:0.4,ease:"power3.out"},${s});`); break;
        // 💥 nổ bung: từ nhỏ xíu bật vọt quá cỡ rồi rung nảy về đúng cỡ
        case 'no': tw.push(`tl.fromTo("${a}",{scale:0.1,opacity:0,rotation:-8},{keyframes:[{scale:1.24,opacity:1,rotation:4,duration:0.16,ease:"power4.out"},{scale:0.92,rotation:-3,duration:0.09},{scale:1.05,rotation:1.5,duration:0.08},{scale:1,rotation:0,duration:0.07}]},${s});`); break;
        case 'flip': tw.push(`tl.fromTo("${a}",{rotationX:90,opacity:0},{rotationX:0,opacity:1,duration:0.45,ease:"back.out(1.6)"},${s});`); break;
        case 'blur': tw.push(`tl.fromTo("${a}",{filter:"blur(30px)",opacity:0},{filter:"blur(0px)",opacity:1,duration:0.45},${s});`); break;
        case 'glitch': tw.push(`tl.fromTo("${a}",{x:0,skewX:0,opacity:0},{keyframes:[{opacity:1,x:-30,skewX:15,duration:0.05},{x:24,skewX:-10,duration:0.05},{x:-10,skewX:5,duration:0.05},{x:0,skewX:0,duration:0.05}]},${s});`); break;
        case 'typewriter': {
          const n = Math.max(1, Array.from(String(t.text || '').replace(/\*/g, '')).length);
          const each = Math.min(0.06, Math.max(0.02, (t.dur * 0.5) / n));
          tw.push(`tl.fromTo("${ch}",{opacity:0},{opacity:1,duration:0.01,stagger:${n3(each)}},${s});`);
          break;
        }
        case 'wave': tw.push(`tl.fromTo("${ch}",{y:60,opacity:0},{y:0,opacity:1,duration:0.35,ease:"back.out(2)",stagger:0.035},${s});`); break;
        case 'xoay-vao': tw.push(`tl.fromTo("${a}",{rotation:-200,scale:0,opacity:0},{rotation:0,scale:1,opacity:1,duration:0.5,ease:"back.out(1.7)"},${s});`); break;
        case 'roi-chu': tw.push(`tl.fromTo("${ch}",{y:-260,opacity:0},{y:0,opacity:1,duration:0.5,ease:"bounce.out",stagger:0.035},${s});`); break;
        case 'phong-chu': tw.push(`tl.fromTo("${ch}",{scale:0,opacity:0},{scale:1,opacity:1,duration:0.3,ease:"back.out(3)",stagger:0.04},${s});`); break;
        case 'keo-dan': tw.push(`tl.fromTo("${a}",{scaleX:0,opacity:0},{scaleX:1,opacity:1,duration:0.55,ease:"elastic.out(1,0.5)"},${s});`); break;
        case 'nhap-nhay': tw.push(`tl.fromTo("${a}",{opacity:0},{keyframes:[{opacity:1,duration:0.05},{opacity:0.2,duration:0.05},{opacity:1,duration:0.05},{opacity:0.35,duration:0.08},{opacity:1,duration:0.1}]},${s});`); break;
        case 'truot-xuong': tw.push(`tl.fromTo("${a}",{y:-140,opacity:0},{y:0,opacity:1,duration:0.4,ease:"power3.out"},${s});`); break;
        case 'dap-xuong': tw.push(`tl.fromTo("${a}",{scale:3.2,opacity:0},{keyframes:[{scale:1,opacity:1,duration:0.22,ease:"power4.in"},{x:-10,y:6,duration:0.04},{x:8,y:-4,duration:0.04},{x:0,y:0,duration:0.05}]},${s});`); break;
        case 'bung-no':   // chữ bật vọt + 12 tia sáng bắn ra sau chữ
          tw.push(`tl.fromTo("${a}",{scale:0.1,opacity:0},{keyframes:[{scale:1.3,opacity:1,duration:0.16,ease:"power4.out"},{scale:0.94,duration:0.09},{scale:1,duration:0.08}]},${s});`);
          for (let j = 0; j < 12; j++) tw.push(`tl.fromTo("#${id}r${j}",{scaleY:0,y:0,opacity:1},{keyframes:[{scaleY:1,duration:0.14,ease:"power3.out"},{y:${-Math.round(cs * 0.9)},scaleY:0.2,opacity:0,duration:0.4,ease:"power2.in"}]},${n3(t.start + 0.04)});`);
          break;
        case 'loe-sang': tw.push(`tl.fromTo("${a}",{opacity:0,scale:1.25,filter:"brightness(3) blur(10px)"},{opacity:1,scale:1,filter:"brightness(1) blur(0px)",duration:0.5,ease:"power2.out"},${s});`); break;
        case 'chay-sang': tw.push(`tl.fromTo("${a}",{opacity:0},{opacity:1,duration:0.25},${s});`, `tl.fromTo("#${id}g",{backgroundPosition:"100% 0"},{backgroundPosition:"0% 0",duration:0.9,ease:"power1.inOut"},${n3(t.start + 0.2)});`); break;
        case 'quet-hien': tw.push(`tl.fromTo("${a}",{clipPath:"inset(-30% 100% -30% -10%)"},{clipPath:"inset(-30% -10% -30% -10%)",duration:0.5,ease:"power2.inOut"},${s});`); break;
        case 'phong-dan': tw.push(`tl.fromTo("${a}",{scale:0.45,opacity:0},{scale:1,opacity:1,duration:0.9,ease:"power2.out"},${s});`); break;
        case 'bay-tung-chu': tw.push(`tl.fromTo("${ch}",{x:i=>(R(i,1)-0.5)*900,y:i=>(R(i,2)-0.5)*700,rotation:i=>(R(i,3)-0.5)*240,opacity:0},{x:0,y:0,rotation:0,opacity:1,duration:0.6,ease:"power3.out",stagger:0.03},${s});`); break;
        case 'xoay-3d-chu': tw.push(`tl.fromTo("${ch}",{rotationY:90,opacity:0,transformPerspective:600},{rotationY:0,opacity:1,duration:0.45,ease:"back.out(1.6)",stagger:0.04},${s});`); break;
        case 'mo-tung-chu': tw.push(`tl.fromTo("${ch}",{opacity:0,filter:"blur(14px)"},{opacity:1,filter:"blur(0px)",duration:0.4,stagger:0.04},${s});`); break;
        case 'roi-xoay': tw.push(`tl.fromTo("${ch}",{y:-320,rotation:-180,opacity:0},{y:0,rotation:0,opacity:1,duration:0.55,ease:"back.out(1.4)",stagger:0.04},${s});`); break;
        case 'nhay-tung-chu': tw.push(`tl.fromTo("${ch}",{y:-70,opacity:0},{y:0,opacity:1,duration:0.5,ease:"bounce.out",stagger:0.05},${s});`); break;
      }
      const outAt = n3(Math.max(t.start + 0.4, e - 0.3));
      switch (t.animOut) {
        case 'fade': tw.push(`tl.to("${b}",{opacity:0,duration:0.25},${outAt});`); break;
        case 'pop': tw.push(`tl.to("${b}",{scale:0,duration:0.25,ease:"back.in(2)"},${outAt});`); break;
        case 'slide-down': tw.push(`tl.to("${b}",{y:150,opacity:0,duration:0.25,ease:"power2.in"},${outAt});`); break;
        case 'zoom': tw.push(`tl.to("${b}",{scale:2.2,opacity:0,duration:0.25,ease:"power2.in"},${outAt});`); break;
        case 'no-ra': tw.push(`tl.to("${b}",{scale:1.6,opacity:0,filter:"blur(12px)",duration:0.28,ease:"power2.in"},${outAt});`); break;
        case 'bay-len': tw.push(`tl.to("${b}",{y:-220,opacity:0,duration:0.3,ease:"power2.in"},${outAt});`); break;
        case 'xoay-ra': tw.push(`tl.to("${b}",{rotation:200,scale:0,opacity:0,duration:0.3,ease:"back.in(1.6)"},${outAt});`); break;
        case 'mo-nhoe': tw.push(`tl.to("${b}",{filter:"blur(20px)",opacity:0,duration:0.3},${outAt});`); break;
      }
      const loopFrom = n3(t.start + 0.5), loopDur = Math.max(0, e - 0.35 - loopFrom);
      const reps = Math.max(0, Math.floor(loopDur / 0.6) * 2 - 1);
      if (reps > 0) {
        if (t.loop === 'pulse') tw.push(`tl.fromTo("${b}",{scale:1},{scale:1.07,duration:0.3,ease:"sine.inOut",yoyo:true,repeat:${reps}},${loopFrom});`);
        if (t.loop === 'shake') tw.push(`tl.fromTo("${b}",{rotation:0},{rotation:3,duration:0.3,ease:"sine.inOut",yoyo:true,repeat:${reps}},${loopFrom});`);
        if (t.loop === 'float') tw.push(`tl.fromTo("${b}",{y:0},{y:-18,duration:0.3,ease:"sine.inOut",yoyo:true,repeat:${reps}},${loopFrom});`);
        if (t.loop === 'nhun') tw.push(`tl.fromTo("${b}",{y:0},{y:-26,duration:0.3,ease:"power1.out",yoyo:true,repeat:${reps}},${loopFrom});`);
        if (t.loop === 'rung-giat') tw.push(`tl.fromTo("${b}",{x:-5},{x:5,duration:0.06,ease:"none",yoyo:true,repeat:${Math.max(1, Math.floor(loopDur / 0.06) - 1)}},${loopFrom});`);
        if (t.loop === 'phat-sang') tw.push(`tl.fromTo("${b}",{filter:"drop-shadow(0 0 0px ${esc(t.accent || '#ffe14d')})"},{filter:"drop-shadow(0 0 26px ${esc(t.accent || '#ffe14d')})",duration:0.5,ease:"sine.inOut",yoyo:true,repeat:${Math.max(1, Math.floor(loopDur / 0.5) - 1)}},${loopFrom});`);
        if (t.loop === 'chay-sang') tw.push(`tl.fromTo("#${id}g",{backgroundPosition:"100% 0"},{backgroundPosition:"0% 0",duration:0.8,ease:"power1.inOut",repeat:${Math.max(0, Math.floor(loopDur / 1.6) - 1)},repeatDelay:0.8},${loopFrom});`);
        if (t.loop === 'cau-vong') tw.push(`tl.fromTo("#${id}g",{backgroundPosition:"0% 0"},{backgroundPosition:"100% 0",duration:2,ease:"none",repeat:${Math.max(0, Math.floor(loopDur / 2) - 1)}},${loopFrom});`);
      }
      // lớp chữ sáng chỉ hiện từ lúc chữ đã vào xong (không lệch khi chữ còn đang bay vào)
      if (LOP_SANG[t.loop] || t.anim === 'chay-sang') tw.push(`tl.set("#${id}g",{opacity:0},${s});`, `tl.to("#${id}g",{opacity:1,duration:0.15},${t.anim === 'chay-sang' ? s : loopFrom});`);
    }

    const vars = (model.texts || []).filter(t => t.role === 'hook' || t.role === 'price' || t.role === 'cta').slice(0, 6);
    const html = `<!doctype html>
<html lang="vi" data-resolution="${W > H ? 'landscape' : W === H ? 'square' : 'portrait'}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=${W}, height=${H}">
<script src="${esc(opts.gsapSrc || 'assets/gsap.min.js')}"></script>
${opts.headExtra || ''}
<style>
${ff.css}
*{margin:0;padding:0;box-sizing:border-box}
html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#000}
#root{position:relative;width:100%;height:100%;overflow:hidden}
.tu{display:inline-block;white-space:nowrap}.ch{display:inline-block}
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${L.total}" data-width="${W}" data-height="${H}">
${body.join('\n')}
</div>
<script>
const tl = gsap.timeline({ paused: true });
const R = (i, k) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };   // số ngẫu nhiên cố định (chữ bay từng chữ)
${tw.join('\n')}
window.__timelines["main"] = tl;
</script>
${opts.bodyExtra || ''}
</body>
</html>`;
    return { html, total: L.total, layout: L, assets: { media: [...assets.media], fonts: [...assets.fonts], sfx: [...assets.sfx] }, vars };
  }

  return { build, layout, clipDur, look, tfCanh, tiLeCat, matNaCss, matNaHinh, MAT_NA, ANIM_IN, ANIM_OUT, ANIM_LOOP, TRANSITIONS, FILTERS, FILTER_GROUPS, ADJUST, EFFECTS, SFX_PACKS, TRANSITION_SFX, W, H, KHUNG, khungOf };
});
