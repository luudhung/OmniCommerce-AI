/* Đặt chữ + sticker không đè lên khuôn mặt, lên sản phẩm chính: dùng vị trí mặt đã dò (tao-video khuonMat) theo thời gian
   + vùng sản phẩm AI khoanh trên khung hình (model.vungSanPham, 🧠 Trợ Lý AI Edit). Chữ nào trùng thì dời lên trên hoặc xuống dưới,
   vào chỗ trống gần vị trí cũ nhất; khối chữ xếp chồng (2 dòng hook) dời cùng nhau. Không còn chỗ thì thu nhỏ chữ.
   Mặt là vùng cấm tuyệt đối; sản phẩm né được thì né, sản phẩm chiếm gần hết khung thì để chữ chỗ đè ít nhất
   (không bao giờ dời chữ lên mặt để né sản phẩm). Dùng chung cho Studio (trình duyệt) và lệnh tao-video. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./dung-video.js'));
  else root.TranhMat = factory(root.DungVideo);
})(typeof self !== 'undefined' ? self : this, function (DungVideo) {
  // Vùng an toàn theo nền tảng của từng tỉ lệ khung (% khung): chỗ nút bấm, chữ mô tả, thanh điều khiển của app che mất
  // (tren/duoi: dải trên/dưới, trai/phai: cột 2 bên nằm giữa 2 dải; Studio vẽ gạch đỏ). Chữ chỉ xếp trong [chuTren, chuDuoi]:
  // 9:16 dưới 84% là vùng nút/mô tả của TikTok, Reels; 16:9 dưới 87% là thanh điều khiển YouTube.
  const VUNG_AN_TOAN = {
    '9:16': { ten: 'TikTok, Reels, Shorts', tren: 8.75, duoi: 30.7, phai: 12, chuTren: 7, chuDuoi: 84 },
    '4:5': { ten: 'Facebook, Instagram', tren: 5, duoi: 5, trai: 4, phai: 4, chuTren: 5, chuDuoi: 95 },
    '1:1': { ten: 'Facebook, Instagram', tren: 5, duoi: 5, trai: 4, phai: 4, chuTren: 5, chuDuoi: 95 },
    '16:9': { ten: 'YouTube', tren: 9, duoi: 13, trai: 5, phai: 5, chuTren: 9, chuDuoi: 87 }
  };
  const vungAnToan = model => VUNG_AN_TOAN[(model && model.khung) || '9:16'] || VUNG_AN_TOAN['9:16'];
  // cỡ khung + vùng xếp chữ của dự án đang xét (datKhung), mặc định dọc 9:16
  // chữ không bao giờ đè mặt (quy tắc chủ shop): hết chỗ thì thu nhỏ tới 40%, chữ nhỏ lại thì ít dòng hơn nên thấp hơn hẳn
  let W = 1080, H = 1920, SAFE_TOP = 7, SAFE_BOT = 84;
  const GAP = 1.2, MIN_SCALE = 0.4;
  const datKhung = model => { const k = DungVideo.khungOf ? DungVideo.khungOf(model) : [1080, 1920]; W = k[0]; H = k[1];
    const v = vungAnToan(model); SAFE_TOP = v.chuTren; SAFE_BOT = v.chuDuoi; };
  const n2 = x => Math.round(x * 100) / 100;

  // Ô chữ (theo % khung): ước lượng số dòng từ cỡ chữ và độ rộng.
  function textBox(t, scale) {
    const size = (t.size || 80) * (scale || 1);
    const avail = W * (t.w || 88) / 100, cw = size * (t.upper ? 0.8 : 0.62);
    // ngắt dòng theo từng chữ như trình duyệt (tính dư một chút để chữ không đè nhau)
    let lines = 0, longest = 0;
    String(t.text || '').replace(/\*/g, '').split('\n').forEach(l => {
      let cur = 0; lines++;
      l.split(/\s+/).filter(Boolean).forEach(word => {
        const ww = word.length * cw, sp = cw * 0.5;
        if (cur && cur + sp + ww > avail) { lines++; longest = Math.max(longest, cur); cur = ww; } else cur += (cur ? sp : 0) + ww;
      });
      longest = Math.max(longest, Math.min(avail, cur));
    });
    const pad = t.bg ? size * 0.44 : 0, stroke = (t.stroke || 0) * 2 * (scale || 1);
    const h = (lines * size * 1.15 + pad + stroke) / H * 100, w = (longest + (t.bg ? size * 0.9 : 0) + stroke) / W * 100;
    const x = t.x == null ? 50 : t.x, y = t.y == null ? 50 : t.y;
    return { x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2, h };
  }
  function stickerBox(k) {
    const s = (k.size || 180) / H * 100 * 1.1, sw = (k.size || 180) / W * 100 * 1.1;
    const x = k.x == null ? 50 : k.x, y = k.y == null ? 45 : k.y;
    return { x0: x - sw / 2, x1: x + sw / 2, y0: y - s / 2, y1: y + s / 2, h: s };
  }
  const oCua = it => it.kind === 'text' ? textBox(it.o) : stickerBox(it.o);

  // Mặt (tỉ lệ 0..1 trong file gốc) -> % khung 1080x1920 theo cách cảnh hiển thị (cover/contain, căn giữa).
  function toFrame(box, f, fit) {
    const sw = f.w || W, sh = f.h || H;
    const s = fit === 'contain' || fit === 'mo-nen' ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh);
    const ox = (sw * s - W) / 2, oy = (sh * s - H) / 2;
    const x0 = (box[0] * sw * s - ox) / W * 100, y0 = (box[1] * sh * s - oy) / H * 100;
    return { x0, y0, x1: x0 + box[2] * sw * s / W * 100, y1: y0 + box[3] * sh * s / H * 100 };
  }
  // Ô mặt của khuon-mat.py (YuNet, đã nới trán + cằm) chưa ôm tóc, tai: nới thêm để chữ không chạm đầu
  // (chủ shop 24/11 thấy chữ vẫn đè: phụ đề nằm sát lên tóc vẫn là "đè mặt"). Đo trên clip người nói cận mặt: đỉnh tóc cao hơn ô ~8% chiều cao ô
  const dau = b => [b[0] - b[2] * 0.04, b[1] - b[3] * 0.1, b[2] * 1.08, b[3] * 1.13];

  // Cảnh bị phóng to / dời trên video: zoom chậm, zoom lùi (1 → 1,18 cả cảnh), zoom giật (1,12), zoom theo nhịp, tim đập, rung, lắc lư,
  // ảnh Ken Burns (1 → 1,1), khách kéo phóng to / dời cảnh. Mặt, sản phẩm trên video to hơn, lệch hơn ô đã dò trên file gốc:
  // lấy mức phóng lớn nhất trong khoảng [a, b] (giây trên video). Có khung hình chính (kf) thì lấy mức phóng lớn nhất, bỏ phần dời.
  function phongCanh(c, a, b) {
    const p = t => Math.max(0, Math.min(1, (t - c.start) / (c.len || 1)));
    let z = 1, zn = 1;
    (c.fx || []).forEach(k => {
      if (k === 'zoom-cham') z = Math.max(z, 1 + 0.18 * p(b));
      else if (k === 'zoom-lui') z = Math.max(z, 1.18 - 0.18 * p(a));
      else zn = Math.max(zn, { rung: 1.06, 'lac-lu': 1.08, 'zoom-nhip': 1.09, 'tim-dap': 1.05 }[k] || 1);
    });
    // zoom giật: lần chẵn phóng 1,12, lần lẻ trả về 1 (dung-video.js); chỉ tính khi khoảng đang phóng trùng [a, b]
    // (đo 24/11: lần giật đầu ở giây 3,66, sau lúc hook tắt, mà tính cả cảnh thì ô mặt to thêm, hook hết chỗ)
    const pu = c.punches || [];
    pu.forEach((x, k) => { const s = c.start + x, e = k + 1 < pu.length ? c.start + pu[k + 1] : c.start + c.len; if (k % 2 === 0 && s < b && a < e) zn = Math.max(zn, 1.12); });
    if (c.type === 'image' && c.kenburns !== false) z = Math.max(z, 1 + 0.1 * p(b));
    const kf = Array.isArray(c.kf) && c.kf.length ? c.kf : null;
    return { z: z * zn, cz: kf ? Math.max(+c.zoom || 1, ...kf.map(k => +k.zoom || 1)) : +c.zoom || 1,
      dx: kf || c.x == null ? 0 : +c.x - 50, dy: kf || c.y == null ? 0 : +c.y - 50 };
  }
  // ô (% khung) sau khi cảnh phóng / dời: lớp cảnh (dời + phóng của khách) nằm trong các lớp hiệu ứng phóng quanh tâm khung
  const phongO = (o, k) => {
    if (k.z === 1 && k.cz === 1 && !k.dx && !k.dy) return o;
    const f = (v, d) => 50 + k.z * ((v - 50) * k.cz + d);
    return { x0: f(o.x0, k.dx), x1: f(o.x1, k.dx), y0: f(o.y0, k.dy), y1: f(o.y1, k.dy) };
  };
  // giây trên file gốc của cảnh c ứng với khoảng [a, b] trên video
  const nguonCua = (c, a, b) => { const sp = c.speed || 1, ta = Math.max(a, c.start), tb = Math.min(b, c.start + c.len); return [(c.in || 0) + (ta - c.start) * sp, (c.in || 0) + (tb - c.start) * sp]; };
  const gop = (u, r) => u ? { x0: Math.min(u.x0, r.x0), y0: Math.min(u.y0, r.y0), x1: Math.max(u.x1, r.x1), y1: Math.max(u.y1, r.y1) } : r;

  // Cảnh trọn khung (nền mờ / nền đen) mà video lệch tỉ lệ khung (VD video ngang trong khung dọc): video thật nằm giữa,
  // 2 dải trên dưới là nền. Chữ không đè lên video bên trong mà nằm ở dải trên / dưới (quy tắc chủ shop) -> cả ô video là vùng cấm.
  // Dải quá mỏng (video gần vừa khung) hay video dọc trong khung ngang (dải 2 bên) thì bỏ qua: chỉ né mặt như thường.
  function oVideo(c, f) {
    if ((c.fit !== 'mo-nen' && c.fit !== 'contain') || !f.w || !f.h) return null;
    const vh = f.h * Math.min(W / f.w, H / f.h) / H * 100;
    return vh > 80 ? null : { x0: 0, x1: 100, y0: 50 - vh / 2, y1: 50 + vh / 2 };
  }

  // Vùng cấm (gộp) trong khoảng thời gian [a, b] của video: mọi mặt người dò được (nới tóc, tính zoom của cảnh) + ô video ngang để trọn khung.
  function faceIn(L, faces, a, b) {
    let u = null;
    const add = r => { u = gop(u, r); };
    L.clips.forEach(c => {
      const f = c.file && faces[c.file];
      if (!f || c.type === 'color' || c.start >= b || c.start + c.len <= a) return;
      const k = phongCanh(c, a, b), z = oVideo(c, f); if (z) add(phongO(z, k));
      // khuon-mat.py bản mới trả mọi mặt (boxes, người to nhất đứng đầu); bản đệm cũ chỉ có mặt to nhất (box)
      const mat = s => (s.boxes && s.boxes.length ? s.boxes : s.box ? [s.box] : []).forEach(x => add(phongO(toFrame(dau(x), f, c.fit), k)));
      if (f.image) { const s = (f.samples || [])[0]; if (s) mat(s); return; }
      const [src0, src1] = nguonCua(c, a, b);
      (f.samples || []).forEach(s => { if (s.t >= src0 - 0.5 && s.t <= src1 + 0.5) mat(s); });
    });
    return u;
  }
  // 📦 Sản phẩm chính trong [a, b] (gộp, % khung): model.vungSanPham = {tên file: [{t: giây trên file gốc, box: [x,y,w,h] 0..1 | null}]}
  // do AI khoanh trên vài khung hình mỗi clip. Mỗi mốc dùng cho đoạn gần nó nhất (tới nửa đường sang mốc bên cạnh); box null = lúc đó không thấy sản phẩm.
  function spIn(L, model, faces, a, b) {
    const V = model && model.vungSanPham;
    if (!V || typeof V !== 'object') return null;
    let u = null;
    L.clips.forEach(c => {
      const ds = c.file && V[c.file];
      if (!Array.isArray(ds) || !ds.length || c.type === 'color' || c.start >= b || c.start + c.len <= a) return;
      const f = (faces && faces[c.file]) || {}, k = phongCanh(c, a, b), [s0, s1] = nguonCua(c, a, b);
      const m = ds.filter(x => x && isFinite(x.t)).sort((p, q) => p.t - q.t);
      m.forEach((x, i) => {
        const lo = i ? (m[i - 1].t + x.t) / 2 : -Infinity, hi = i < m.length - 1 ? (x.t + m[i + 1].t) / 2 : Infinity;
        if (Array.isArray(x.box) && x.box.length === 4 && lo <= s1 && hi >= s0) u = gop(u, phongO(toFrame(x.box, f, c.fit), k));
      });
    });
    return u;
  }

  const overlapX = (a, b) => a.x0 < b.x1 && b.x0 < a.x1;
  // cách nhau đúng GAP (đặt sát nhau có chủ ý, sai số làm tròn) thì không tính là đè
  const overlapY = (a, b) => a.y0 < b.y1 + GAP - 0.05 && b.y0 < a.y1 + GAP - 0.05;
  const overlapT = (a, b) => a.start < b.start + b.dur && b.start < a.start + a.dur;
  const de = (b, z) => !!z && overlapX(b, z) && b.y0 < z.y1 && z.y0 < b.y1;

  // Chỗ trống theo chiều dọc trong [SAFE_TOP, SAFE_BOT] (hoặc bien = [trên, dưới]) sau khi trừ các vùng bị chiếm.
  function freeSpans(blocks, bien) {
    let spans = [bien ? [bien[0], bien[1]] : [SAFE_TOP, SAFE_BOT]];
    blocks.forEach(b => {
      if (!b) return;
      const lo = b.y0 - GAP, hi = b.y1 + GAP, next = [];
      spans.forEach(([s, e]) => { if (hi <= s || lo >= e) next.push([s, e]); else { if (lo > s) next.push([s, lo]); if (hi < e) next.push([hi, e]); } });
      spans = next;
    });
    return spans;
  }
  // Tâm mới cho khối cao h gần y nhất, hoặc null.
  function place(spans, h, y) {
    let best = null;
    spans.forEach(([s, e]) => {
      if (e - s < h) return;
      const c = Math.min(e - h / 2, Math.max(s + h / 2, y));
      if (best == null || Math.abs(c - y) < Math.abs(best - y)) best = c;
    });
    return best;
  }
  // Không né được sản phẩm: tâm cho khối cao h trong các khoảng trống đè sản phẩm ít nhất (bằng nhau thì gần y nhất): {c, de} hoặc null
  function itDeNhat(spans, h, y, sp) {
    let best = null;
    spans.forEach(([s, e]) => {
      if (e - s < h) return;
      [y, s + h / 2, e - h / 2, sp.y0 - GAP - h / 2, sp.y1 + GAP + h / 2].forEach(c0 => {
        const c = Math.min(e - h / 2, Math.max(s + h / 2, c0)), d = Math.max(0, Math.min(c + h / 2, sp.y1) - Math.max(c - h / 2, sp.y0));
        if (!best || d < best.de - 0.05 || (d <= best.de + 0.05 && Math.abs(c - y) < Math.abs(best.c - y))) best = { c, de: d };
      });
    });
    return best;
  }

  /* Chữ không đè chữ: chữ / sticker hiện cùng lúc mà chồng lên nhau thì giữ chữ quan trọng (hook, giá, nút mua, phụ đề) đứng yên,
     dời chữ kia sang chỗ trống gần nhất theo chiều dọc (né cả mặt người nếu có faces, né được sản phẩm thì né), hết chỗ thì thu nhỏ.
     Trả về số chữ đã dời. demDe() chỉ đếm chỗ đè (chữ đè chữ, chữ đè mặt), không sửa. */
  const UU_TIEN = { hook: 0, price: 1, cta: 2, caption: 3, benefit: 4, emph: 4, label: 5, text: 6 };
  function choDe(model) {
    const items = [];
    (model.texts || []).forEach(t => { if (String(t.text || '').replace(/\*/g, '').trim() && t.dur > 0) items.push({ o: t, kind: 'text', start: t.start, dur: t.dur, p: UU_TIEN[t.role] == null ? 6 : UU_TIEN[t.role] }); });
    (model.stickers || []).forEach(k => items.push({ o: k, kind: 'sticker', start: k.start, dur: k.dur || 1.4, p: 7 }));
    items.forEach(it => { it.box = oCua(it); });
    return items.sort((a, b) => a.p - b.p || a.start - b.start);
  }
  // 2 dòng hook xếp sát nhau là 1 khối (tu-dong.js đặt sát, viền chữ thêm sau làm khe hẹp hơn GAP): chỉ tính đè khi chồng hẳn lên nhau,
  // kẻo dàn chữ đẩy dòng 2 đi chỗ khác (đo 24/11: dòng 1 y 9, dòng 2 bị đẩy xuống y 75)
  const dungNhau = (a, b) => overlapT(a, b) && overlapX(a.box, b.box) &&
    (a.o.role === 'hook' && b.o.role === 'hook' ? a.box.y0 < b.box.y1 && b.box.y0 < a.box.y1 : overlapY(a.box, b.box));
  // tỉ lệ thu nhỏ thấp nhất mà chữ vẫn đọc rõ (cỡ ≥ 42 trên khung 1080x1920); sticker thì tới MIN_SCALE
  const docDuoc = it => it.kind === 'text' ? Math.min(1, Math.max(MIN_SCALE, 42 / ((it.o || it).size || 80))) : MIN_SCALE;
  // chữ phụ (tên sản phẩm, chữ thêm, ý phụ) phải thu dưới cỡ 34 mới có chỗ: bỏ hẳn (vẫn hơn đè mặt / đè chữ);
  // hook, phụ đề, giá, nút mua thì luôn giữ
  const boNeuQuaNho = (it, s) => it.kind === 'text' && (it.o.size || 80) * s < 34 && !['hook', 'price', 'cta', 'caption'].includes(it.o.role);
  const donBo = model => { if ((model.texts || []).some(t => t.__bo)) model.texts = model.texts.filter(t => !t.__bo); };
  const coSp = model => !!(model.vungSanPham && typeof model.vungSanPham === 'object' && Object.keys(model.vungSanPham).length);
  function demDe(model, faces) {
    datKhung(model);
    const L = faces ? DungVideo.layout(model) : null, items = choDe(model);
    let n = 0;
    items.forEach((it, i) => {
      if (items.slice(0, i).some(o => dungNhau(o, it))) n++;
      else if (L && it.p !== 1 && it.p !== 2) { const f = faceIn(L, faces, it.start, it.start + it.dur); if (f && overlapX(it.box, f) && it.box.y0 < f.y1 && f.y0 < it.box.y1) n++; }   // giá + nút mua ở màn kết: giữ bố cục
    });
    return n;
  }
  function khongDe(model, faces) {
    if (!model) return 0;
    datKhung(model);
    faces = faces || {};
    const L = Object.keys(faces).length || coSp(model) ? DungVideo.layout(model) : null, items = choDe(model), dat = [];
    let moved = 0;
    items.forEach(it => {
      if (dat.some(o => dungNhau(o, it))) {
        const y = (it.box.y0 + it.box.y1) / 2;
        const f = L && faceIn(L, faces, it.start, it.start + it.dur), sp = L && spIn(L, model, faces, it.start, it.start + it.dur);
        const tim = (nho, neSp) => {
          const vat = dat.filter(o => overlapT(o, it) && overlapX(o.box, it.box)).map(o => o.box);
          if (f && overlapX(f, it.box)) vat.push(f);   // dời đi đâu cũng không được đè mặt
          if (neSp && sp && overlapX(sp, it.box)) vat.push(sp);   // né được sản phẩm thì né
          const spans = freeSpans(vat);
          for (let s = 1; s >= nho - 1e-6; s = n2(s - 0.05)) { const c = place(spans, it.kind === 'text' ? textBox(it.o, s).h : it.box.h * s, y); if (c != null) return { c, s }; }
          return null;
        };
        // không thu chữ dưới cỡ đọc được: thà cho hiện ngắn lại 4 giây; hết cách mới thu nhỏ thêm
        let r = (sp && tim(docDuoc(it), true)) || tim(docDuoc(it), false);
        if (!r && it.kind === 'text' && it.dur > 4) { it.dur = it.o.dur = 4; r = tim(docDuoc(it), false); }
        if (!r) r = tim(MIN_SCALE, false);
        if (r && boNeuQuaNho(it, r.s)) { it.o.__bo = true; moved++; return; }
        if (r) {
          const c = r.c, scale = r.s;
          it.o.y = n2(c);
          if (scale < 1) it.o.size = Math.round((it.o.size || (it.kind === 'text' ? 80 : 180)) * scale);
          it.box = oCua(it);
          moved++;
        }
      }
      dat.push(it);
    });
    donBo(model);
    return moved;
  }

  // 💬 Phụ đề đứng 1 hàng, không nhảy lên xuống từng câu (chủ shop 24/11: phụ đề lúc trên đầu lúc dưới cằm, có câu bị thu bé tí):
  // phụ đề mỗi cảnh chia đoạn ≤ 6 giây; đoạn có câu đè mặt / sản phẩm thì cả đoạn dời chung 1 hàng né mặt + sản phẩm của cả đoạn
  // (không được thì chỉ né mặt), gần hàng cũ nhất, cỡ chữ còn tối thiểu 85%. Đoạn không có hàng chung thì từng câu tự né như chữ khác.
  // vat: chữ quan trọng hơn đã đặt chỗ (hook, giá, nút mua) hàng phụ đề phải né; fixed: phụ đề đã xếp hàng thêm vào đây để chữ đặt sau né
  function hangPhuDe(L, model, faces, items, vat, fixed) {
    const pd = items.filter(it => it.kind === 'text' && it.o.role === 'caption').sort((a, b) => a.start - b.start), doan = [];
    pd.forEach(it => {
      const c = L.clips.find(x => it.start >= x.start && it.start < x.start + x.len), d = doan[doan.length - 1];
      if (d && d.c === c && it.start + it.dur - d.a <= 6) d.ds.push(it); else doan.push({ c, a: it.start, ds: [it] });
    });
    let n = 0;
    doan.forEach(d => {
      const a = d.a, b = Math.max(...d.ds.map(it => it.start + it.dur)), y = d.ds[0].o.y == null ? 50 : d.ds[0].o.y, win = { start: a, dur: b - a };
      const ngang = { x0: Math.min(...d.ds.map(it => it.box.x0)), x1: Math.max(...d.ds.map(it => it.box.x1)) };
      // hàng phụ đề né cả hook / giá / nút mua đang hiện trong đoạn (các chữ này đã chọn chỗ trước)
      const quanTrong = (vat || []).filter(o => !o.o.__bo && overlapT(o, win) && overlapX(o.box, ngang));
      // đoạn có câu đè mặt / sản phẩm, hoặc đè hook / giá / nút mua (khối đó vừa dời tới) thì cả đoạn tìm hàng mới
      if (!d.ds.some(it => de(it.box, it.face) || de(it.box, it.sp) || quanTrong.some(o => overlapT(o, it) && overlapY(o.box, it.box)))) return;
      const lay = z => z && overlapX(z, ngang) ? z : null, face = lay(faceIn(L, faces, a, b)), sp = lay(spIn(L, model, faces, a, b));
      const chu = quanTrong.map(o => o.box);
      const cao = s => Math.max(...d.ds.map(it => textBox(it.o, s).h));
      for (const neSp of sp ? [true, false] : [false]) {
        // khoảng trống gần hàng cũ nhất trước (thường dưới cằm), thu tới 85% ở đó rồi mới sang khoảng xa hơn (lên trên đầu)
        const xa = ([s0, e0]) => y < s0 ? s0 - y : y > e0 ? y - e0 : 0;
        const spans = freeSpans([face, neSp ? sp : null, ...chu]).sort((p, q) => xa(p) - xa(q));
        for (const kh of spans) for (let s = 1; s >= 0.85 - 1e-6; s = n2(s - 0.05)) {
          const c = place([kh], cao(s), y);
          if (c == null) continue;
          d.ds.forEach(it => {
            if (Math.abs((it.o.y == null ? 50 : it.o.y) - c) > 0.01 || s < 1) n++;
            it.o.y = n2(c); if (s < 1) it.o.size = Math.round((it.o.size || 80) * s);
            it.box = textBox(it.o); it.hang = true;
            if (fixed) fixed.push(it);
          });
          return;
        }
      }
    });
    return n;
  }

  /* faces: {tên file: {w,h,samples,image?}} (file không thấy mặt vẫn nên có {w,h,samples:[]} để biết video ngang nằm đâu).
     model.vungSanPham (tuỳ chọn): vùng sản phẩm chính AI khoanh (xem spIn).
     Sửa trực tiếp model: dời chữ/sticker khỏi mặt + khỏi ô video ngang trọn khung + khỏi sản phẩm (né được thì né), rồi dàn để chữ không đè chữ.
     Trả về số chữ/sticker đã dời. */
  function apply(model, faces) {
    if (!model) return 0;
    datKhung(model);
    faces = faces || {};
    if (!Object.keys(faces).length && !coSp(model)) return khongDe(model);
    const L = DungVideo.layout(model);
    // mọi chữ đều né mặt, kể cả giá + nút mua ở cảnh kết (quy tắc chủ shop: chữ không bao giờ đè mặt)
    const items = [];
    (model.texts || []).forEach(t => { if (t.dur > 0) items.push({ o: t, kind: 'text', start: t.start, dur: t.dur }); });
    (model.stickers || []).forEach(k => items.push({ o: k, kind: 'sticker', start: k.start, dur: k.dur || 1.4 }));
    items.forEach(it => { it.box = oCua(it); it.face = faceIn(L, faces, it.start, it.start + it.dur); it.sp = spIn(L, model, faces, it.start, it.start + it.dur); });
    const hits = items.filter(it => de(it.box, it.face) || de(it.box, it.sp));
    if (!hits.length) return khongDe(model, faces);
    // hook 2 dòng là 1 khối: 1 dòng đè thì dời cả 2 (đo 24/11: dòng 1 đứng yên trên đầu, dòng 2 bị đẩy xuống đáy khung)
    const cungKhoi = (o, it) => o.kind === 'text' && it.kind === 'text' && overlapT(o, it) && (overlapY(o.box, it.box) || (o.o.role === 'hook' && it.o.role === 'hook'));
    items.forEach(it => { if (!hits.includes(it) && hits.some(o => cungKhoi(o, it) && o.o.role === 'hook')) hits.push(it); });
    // khối: chữ cùng lúc, sát nhau theo chiều dọc (VD hook 2 dòng) -> dời cùng nhau
    const groups = [];
    hits.forEach(it => {
      const g = groups.find(g => g.some(o => cungKhoi(o, it)));
      if (g) g.push(it); else groups.push([it]);
    });
    const fixed = items.filter(it => !hits.includes(it)), QUAN_TRONG = ['hook', 'price', 'cta'];
    let moved = 0;
    // chiQT: khối hook / giá / nút mua chọn chỗ trước chỉ né các chữ quan trọng khác; phụ đề, ý chính… xếp sau và né lại khối này
    const datKhoi = (g, chiQT) => {
      const y0 = Math.min(...g.map(i => i.box.y0)), y1 = Math.max(...g.map(i => i.box.y1)), mid = (y0 + y1) / 2;
      // chiều cao khi thu nhỏ: tính lại số dòng từng chữ ở cỡ nhỏ (thấp hơn nhiều so với thu theo tỉ lệ: dòng hook to xuống còn 1 dòng),
      // khối nhiều chữ thì xếp chồng từ trên xuống, giữ khoảng hở cũ (thu theo cỡ) nhưng không hẹp hơn GAP: hẹp hơn thì bước dàn chữ không đè chữ
      // coi 2 dòng là đè nhau, đẩy dòng dưới đi chỗ khác (đo 24/11: hook dòng 1 y 9, dòng 2 bị đẩy xuống y 75)
      const xep = g.slice().sort((a, b) => a.box.y0 - b.box.y0), khe = xep.map((it, i) => i ? Math.max(0, it.box.y0 - xep[i - 1].box.y1) : 0);
      const caoMot = (it, s) => it.kind === 'text' ? textBox(it.o, s).h : it.box.h * s, kheLuc = (i, s) => i ? Math.max(GAP + 0.1, khe[i] * s) : 0;
      const cao = s => xep.reduce((t, it, i) => t + caoMot(it, s) + kheLuc(i, s), 0);
      const ngang = { x0: Math.min(...g.map(i => i.box.x0)), x1: Math.max(...g.map(i => i.box.x1)) }, lay = z => z && overlapX(z, ngang) ? z : null;
      // lúc chữ hiện + vùng mặt, sản phẩm trong lúc đó (tính lại khi chữ được cho hiện ngắn lại)
      const lucHien = () => { const start = Math.min(...g.map(i => i.start)), end = Math.max(...g.map(i => i.start + i.dur));
        return { win: { start, dur: end - start }, face: lay(faceIn(L, faces, start, end)), sp: lay(spIn(L, model, faces, start, end)) }; };
      let K = lucHien();
      const trungMat = de({ x0: ngang.x0, x1: ngang.x1, y0, y1 }, K.face);
      // chỗ muốn đặt: đè mặt thì lên trên / xuống dưới mặt (trên nửa khung thì ưu tiên lên trên mặt, dưới nửa thì xuống dưới);
      // chỉ đè sản phẩm thì lên trên / xuống dưới sản phẩm
      const moc = trungMat ? K.face : K.sp || K.face;
      const want = !moc ? mid : mid < (moc.y0 + moc.y1) / 2 ? moc.y0 - (y1 - y0) / 2 - GAP : moc.y1 + (y1 - y0) / 2 + GAP;
      const chu = () => fixed.filter(o => overlapT(o, K.win) && (!chiQT || (o.kind === 'text' && QUAN_TRONG.includes(o.o.role)))).map(o => o.box);
      // chỗ trống ngoài mặt (+ sản phẩm) + ngoài chữ khác trong lúc chữ hiện, gần chỗ muốn nhất; chật thì thu nhỏ dần
      const tim = (nho, neSp = true, bien = null, neChu = true) => {
        const spans = freeSpans([K.face, neSp ? K.sp : null, ...(neChu ? chu() : [])], bien);
        for (let s = 1; s >= nho - 1e-6; s = n2(s - 0.05)) { const c = place(spans, cao(s), want); if (c != null) return { c, scale: s }; }
        return null;
      };
      // không thu dưới cỡ đọc được; chữ đè mặt hiện quá lâu (mặt di chuyển nhiều, phụ đề chen chỗ) thì cho hiện ngắn lại 4 giây rồi tìm lại
      const doc = Math.max(...g.map(docDuoc));
      let r = tim(doc);
      if (!r && trungMat && g.length === 1 && g[0].dur > 4) { g[0].dur = g[0].o.dur = 4; K = lucHien(); r = tim(doc); }
      const sp = K.sp, face = K.face;
      if (!r && sp) {
        // không có chỗ né cả sản phẩm (sản phẩm chiếm gần hết khung): né mặt + chữ khác, chọn chỗ đè sản phẩm ít nhất, cỡ vẫn đọc rõ;
        // vẫn đè thì thu nhỏ để che ít hơn (quy tắc chủ shop: hết chỗ thì thu nhỏ hoặc dời, không che): phụ đề giữ cỡ, hook / giá / nút mua
        // thu tới 75%, ý chính tới 55%, chữ phụ tới 60%. Chỉ đè sản phẩm (không đè mặt) mà không che ít hơn hẳn thì để nguyên, khỏi dời lung tung
        const spans = freeSpans([face, ...chu()]);
        let b = null;
        for (let s = 1; s >= doc - 1e-6 && !b; s = n2(s - 0.05)) { const x = itDeNhat(spans, cao(s), want, sp); if (x) b = { c: x.c, scale: s, de: x.de }; }
        const THU = { hook: 0.75, price: 0.75, cta: 0.75, caption: 1, benefit: 0.55, emph: 0.55 };
        const sMin = Math.max(doc, ...g.map(it => it.kind === 'text' ? THU[it.o.role] || 0.6 : 0.6));
        if (b && b.de > 0.5 && sMin < b.scale) { const x = itDeNhat(spans, cao(sMin), want, sp); if (x && x.de <= b.de * 0.75) b = { c: x.c, scale: sMin, de: x.de }; }
        const dang = Math.max(0, Math.min(y1, sp.y1) - Math.max(y0, sp.y0));
        if (b && (trungMat || b.de < dang * 0.75)) r = b;
      }
      if (!r && !trungMat) return;
      if (!r) r = tim(MIN_SCALE, false);
      // chữ phụ (ý chính, tên sản phẩm, chữ thêm, sticker) không ra ngoài vùng an toàn (nút / chữ mô tả của app che mất): cho hiện ngắn lại
      // 2,5 giây rồi tìm lại, vẫn không có chỗ thì bỏ (thà bỏ chữ phụ còn hơn đè mặt). Hook, phụ đề, giá, nút mua phải giữ: xuống tiếp bên dưới
      const giu = g.some(it => it.kind === 'text' && ['hook', 'price', 'cta', 'caption'].includes(it.o.role));
      if (!r && !giu && g.length === 1 && g[0].dur > 2.5) { g[0].dur = g[0].o.dur = 2.5; K = lucHien(); r = tim(MIN_SCALE, false); }
      if (!r && !giu) { g.forEach(it => { if (it.kind === 'text') { it.o.__bo = true; it.dur = it.o.dur = 0; moved++; } }); return; }
      // mặt chiếm gần hết khung: ra cả ngoài vùng an toàn của nền tảng, cuối cùng chấp nhận đè chữ khác (dàn chữ sau dời chữ kia):
      // không bao giờ để chữ nằm trên mặt
      if (!r) r = tim(MIN_SCALE, false, [2, 95]);
      if (!r) r = tim(MIN_SCALE, false, [2, 95], false);
      if (!r) return;
      if (g.length === 1 && boNeuQuaNho(g[0], r.scale)) { g[0].o.__bo = true; g[0].dur = g[0].o.dur = 0; moved++; return; }
      const { c, scale } = r;
      // xếp chồng từ mép trên của khối, mỗi chữ theo chiều cao mới (đã tính lại số dòng), khoảng hở thu theo cỡ
      let y = c - cao(scale) / 2;
      xep.forEach((it, i) => {
        const o = it.o, h = caoMot(it, scale);
        y += kheLuc(i, scale); o.y = n2(y + h / 2); y += h;
        if (scale < 1) { if (it.kind === 'text') o.size = Math.round((o.size || 80) * scale); else o.size = Math.round((o.size || 180) * scale); }
        it.box = oCua(it);
        fixed.push(it); moved++;
      });
    };
    // thứ tự chọn chỗ: hook, giá, nút mua trước (chữ quan trọng nhất; đo 24/11: phụ đề chọn trước lấy mất khoảng trống trên đầu, hook bị đẩy
    // xuống đáy khung) → phụ đề đứng 1 hàng mỗi đoạn, né cả các chữ đó → các chữ còn lại + phụ đề không có hàng chung tự né từng câu
    const uuTien = g => g.some(it => it.kind === 'text' && QUAN_TRONG.includes(it.o.role));
    const theoGio = (a, b) => a[0].start - b[0].start;
    groups.filter(uuTien).sort(theoGio).forEach(g => datKhoi(g, true));
    moved += hangPhuDe(L, model, faces, items, items.filter(it => it.kind === 'text' && QUAN_TRONG.includes(it.o.role)), fixed);
    groups.filter(g => !uuTien(g)).map(g => g.filter(it => !it.hang)).filter(g => g.length).sort(theoGio).forEach(g => datKhoi(g, false));
    // cân đối: phụ đề đã dời xuống dưới mặt thì đứng chung 1 hàng (hàng thấp nhất cần thiết), không nhảy lên xuống từng câu
    // (hạ xuống mà đè mặt / sản phẩm lúc câu đó hiện thì giữ chỗ đã tìm)
    const low = items.filter(it => it.kind === 'text' && it.o.role === 'caption' && hits.includes(it) && !it.hang && !it.o.__bo && it.o.y > 50);
    if (low.length > 1) {
      const need = Math.max(...low.map(it => it.o.y)), room = Math.min(...low.map(it => SAFE_BOT - it.box.h / 2));
      const y = n2(Math.min(need, room));
      low.forEach(it => {
        if (y < it.o.y) return;
        const b = Object.assign({}, it.box, { y0: y - it.box.h / 2, y1: y + it.box.h / 2 });
        if (de(b, it.face) || (de(b, it.sp) && !de(it.box, it.sp))) return;
        it.o.y = y; it.box = b;
      });
    }
    model.tranhMat = true;
    return moved + khongDe(model, faces);
  }

  // ô video ngang của 1 cảnh (% khung) hoặc null: Studio đặt chữ mới vào dải nền mờ
  const vungVideo = (model, c, f) => { datKhung(model); return oVideo(c, f || {}); };
  // vùng sản phẩm (% khung, gộp) trong [a, b] của dự án hoặc null: cho Studio / bài thử xem
  const vungSp = (model, faces, a, b) => { datKhung(model); return spIn(DungVideo.layout(model), model, faces || {}, a, b); };

  return { apply, khongDe, demDe, textBox, faceIn, vungVideo, vungSp, VUNG_AN_TOAN, vungAnToan };
});
