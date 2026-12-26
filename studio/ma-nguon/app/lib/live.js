/* 📺 Edit video LIVE: tìm khoảnh khắc hay trong video livestream bán hàng (giảm giá, chốt đơn, wow, test sản phẩm,
   quà tặng, hỏi đáp, đông người xem, báo giá) từ lời nói + độ hào hứng của giọng, chọn các đoạn không trùng nhau
   rồi trang trí từng video highlight (tiêu đề, nhãn LIVE, giá nổ to, sticker, nút mua, lịch live).
   Hàm thuần, dùng chung cho lệnh tao-video live và Studio. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Live = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const n2 = x => Math.round(x * 100) / 100;
  const sach = s => String(s || '').toLowerCase().normalize('NFC');

  // Loại khoảnh khắc: tên hiện cho khách, emoji + âm thanh khi xuất hiện, trọng số, từ khoá (chữ thường có dấu), mẫu tiêu đề
  const LOAI = {
    giam_gia: { ten: '🔥 Giảm giá, flash sale', emoji: '🔥', sfx: 'bum', w: 3,
      re: /giảm (giá|sốc|mạnh|sâu|\d)|sale|xả (kho|hàng|lỗ)|flash|giá (sốc|hủy diệt|rẻ|tốt|gốc|live)|rẻ (nhất|vô địch|quá|bất ngờ)|chỉ (còn|có|bán)|đồng giá|khuyến mãi|voucher|mã giảm|freeship|miễn phí (ship|vận chuyển)|mua \S+ tặng|tặng kèm|deal|siêu (rẻ|sale)|chỉ hôm nay|duy nhất|bán lỗ|thanh lý|giá xưởng/u,
      tieuDe: ['GIẢM SỐC chỉ có trên *live*', 'Giá rẻ *không tưởng*', 'Xả kho giá *hủy diệt*', 'Deal hời *chỉ hôm nay*'] },
    chot_don: { ten: '🛒 Chốt đơn, cháy hàng', emoji: '🛒', sfx: 'pop', w: 2.5,
      re: /chốt|lên đơn|đặt (hàng|đơn)|giỏ hàng|bấm (vô|vào) giỏ|ghim|link (ghim|sản phẩm)|còn (\d+|mấy|vài|ít) (suất|cái|bộ|hộp|sản phẩm|đơn)|hết hàng|cháy hàng|sắp hết|nhanh tay|số lượng có hạn|ai (lấy|mua|chốt)|lấy (liền|ngay)/u,
      tieuDe: ['Chốt đơn *liền tay*', 'Bấm giỏ hàng *kẻo lỡ*', 'Lên đơn *ngay trên live*'] },
    wow: { ten: '😮 Wow, bất ngờ', emoji: '🤯', sfx: 'boing', w: 2,
      re: /wow|trời (ơi|đất)|quá (đẹp|xịn|đỉnh|ngon|đã|trời|chất)|đỉnh|xịn|bất ngờ|không thể tin|ghê|khủng|siêu (đẹp|xịn|ngon|bền|chắc|êm)|tuyệt vời|đẹp quá|ngon quá|mê quá|ảo thật|chấn động/u,
      tieuDe: ['Ai xem cũng phải *WOW*', '*Bất ngờ* chưa cả nhà', 'Xem tới đây là *mê*'] },
    demo: { ten: '🧪 Test, dùng thử sản phẩm', emoji: '🧪', sfx: 'magic', w: 1.6,
      re: /test|thử (nè|nha|cho|xem|luôn|coi)|dùng thử|xem (nè|nha|kỹ)|nhìn (nè|kỹ|nha)|(các|mấy) (bạn|chị|anh|em|bác|cô|bà con|cả nhà) (nhìn|xem|thấy|coi)|soi|cận cảnh|mở (hộp|ra|lên)|unbox|so sánh|chất liệu|cầm (lên|thử)|bật (lên|thử)|đổ (nước|thử)|kéo (thử|mạnh)|chống (nước|thấm|trầy)|(đây|này|kia) nè|như (vầy|này|thế này)|bấm (vô|vào|nút|cái)|cái nút|nhấn (vô|vào|nút)/u,
      tieuDe: ['*Test thật* trên live', 'Thử *tận tay* cho cả nhà xem', 'Soi kỹ *từng chi tiết*'] },
    qua_tang: { ten: '🎁 Quà tặng, minigame', emoji: '🎁', sfx: 'ting', w: 2,
      re: /tặng|quà|minigame|mini game|bốc thăm|trúng (thưởng|quà)|lì xì|giveaway|miễn phí/u,
      tieuDe: ['*Quà tặng* trên live', 'Có *quà* cho cả nhà', 'Săn *quà* cùng shop'] },
    hoi_dap: { ten: '💬 Trả lời câu hỏi khách', emoji: '💬', sfx: 'pop', w: 1.3,
      re: /hỏi (là|rằng|nè|về)|trả lời|câu hỏi|comment|bình luận|có (ship|giao|bảo hành|đổi)|bảo hành|đổi trả|cách dùng|dùng (sao|như nào|thế nào)|kích (cỡ|thước)/u,
      tieuDe: ['Khách hỏi, *shop trả lời*', 'Giải đáp *thắc mắc* trên live', 'Câu hỏi *ai cũng hỏi*'] },
    dong_nguoi: { ten: '👀 Đông người xem', emoji: '👀', sfx: 'woosh', w: 1.8,
      re: /(nhiều|đông) (bạn|người|quá|lắm)|mới vào|chào (các |mấy |cả )?(bạn|chị|anh|em|nhà|bà con|mọi người)|thả tim|share (live|phiên)|mắt xem|người xem|đang xem|lên xu hướng|vào (xem|live)/u,
      tieuDe: ['Cả nhà vào live *đông vui*', 'Khoảnh khắc live *sôi động*', 'Chào cả nhà *vào live*'] },
    gia: { ten: '💰 Báo giá', emoji: '💰', sfx: 'ting', w: 1.5,
      re: /\d[\d.,]*\s*(k|nghìn|ngàn|triệu|tr|đồng|đ|củ)(?!\p{L})|bao nhiêu tiền|giá (bán|chỉ|có|là)/u,
      tieuDe: ['Giá *bao nhiêu* đây?', 'Báo giá *ngay trên live*', 'Hỏi giá *trả lời liền*'] }
  };
  const LOAI_MAC_DINH = Object.keys(LOAI);

  // Giá đầu tiên nghe được trong câu -> chữ hiện: "99K", "1,2 TRIỆU", "350.000Đ"
  const GIA_RE = /(\d[\d.,]*)\s*(k|nghìn|ngàn|triệu|tr|củ|đồng|đ)(?!\p{L})/u;
  function docGia(text) {
    const m = sach(text).match(GIA_RE); if (!m) return '';
    const so = m[1].replace(/[.,]$/, ''), dv = m[2];
    if (/^(k|nghìn|ngàn)$/.test(dv)) return so + 'K';
    if (/^(triệu|tr|củ)$/.test(dv)) return so + ' TRIỆU';
    return so + 'Đ';
  }

  // Gom lời nói thành câu: dấu câu, ngắt hơi > 0.7 giây, hoặc câu dài quá 12 giây
  function cau(words) {
    const out = []; let cur = [];
    const day = () => { if (cur.length) out.push({ t0: cur[0].t0, t1: cur[cur.length - 1].t1, text: cur.map(w => w.text).join(' '), n: cur.length, words: cur }); cur = []; };
    words.forEach(w => {
      if (cur.length && (w.t0 - cur[cur.length - 1].t1 > 0.7 || w.t0 - cur[0].t0 > 12)) day();
      cur.push(w);
      if (/[.!?…]$/.test(w.text)) day();
    });
    day();
    return out;
  }

  // Độ hào hứng: giọng to hơn mức thường của buổi live (z theo trung vị), nói nhanh
  function thangDo(db) {
    const v = (db || []).filter(x => x > -70).slice().sort((a, b) => a - b);
    if (!v.length) return { med: -30, mad: 3 };
    const med = v[Math.floor(v.length / 2)], dev = v.map(x => Math.abs(x - med)).sort((a, b) => a - b);
    return { med, mad: Math.max(1, dev[Math.floor(dev.length / 2)] * 1.4826) };
  }
  function chamCau(c, loai, db, td) {
    const t = sach(c.text), hits = {};
    let s = 0;
    for (const [k, L] of Object.entries(LOAI)) {
      const n = (t.match(new RegExp(L.re.source, 'gu')) || []).length;
      if (!n) continue;
      hits[k] = n; s += Math.min(n, 3) * L.w * (loai.includes(k) ? 1 : 0.35);
    }
    let sum = 0, dem = 0;
    for (let i = Math.floor(c.t0); i <= Math.floor(c.t1); i++) if (db && db[i] != null) { sum += db[i]; dem++; }
    const z = dem ? (sum / dem - td.med) / td.mad : 0;
    s += Math.max(0, Math.min(3, z)) * 0.7;
    if (c.n / Math.max(0.5, c.t1 - c.t0) > 4.2) s += 0.4;
    return { s, hits, z };
  }

  /* words: lời nói cả buổi live [{t0,t1,text}]; db: độ to giọng từng giây;
     o = {soLuong, doDai (giây), loai: [mã loại khách ưu tiên], tu, den (giây), ungVien: lấy thêm bao nhiêu đoạn cho Claude chọn}.
     Trả về [{a, b, diem, loai, hits, gia, tGia, tNeo, tieu_de, ly_do, text}] theo điểm giảm dần. */
  function tim(words, db, o) {
    o = Object.assign({ soLuong: 5, doDai: 30, loai: LOAI_MAC_DINH }, o || {});
    const loai = o.loai && o.loai.length ? o.loai : LOAI_MAC_DINH, L = Math.max(10, +o.doDai || 30), td = thangDo(db);
    const C = cau(words.filter(w => (o.tu == null || w.t0 >= o.tu) && (o.den == null || w.t1 <= o.den)));
    C.forEach(c => Object.assign(c, chamCau(c, loai, db, td)));
    // câu đủ hay để làm "mỏ neo": điểm từ 1,5; live ít từ khoá (giọng đều, toàn giới thiệu) thì lấy các câu điểm cao nhất
    // để vẫn ra đủ số video khách cần
    const can = Math.max(o.soLuong, o.ungVien || 0), xep = C.map(c => c.s).sort((a, b) => b - a);
    const nguong = Math.min(1.5, xep[Math.min(xep.length - 1, can * 3)] || 0);
    const ds = [];
    C.forEach((c, i) => {
      if (c.s < nguong) return;
      // mở đầu bằng 1-2 câu dẫn trước câu hay (tối đa 30% độ dài), rồi kéo tới khi đủ độ dài; live ngắt lâu thì dừng
      let st = i;
      while (st > 0 && c.t0 - C[st - 1].t0 <= L * 0.3 && C[st].t0 - C[st - 1].t1 < 1.5) st--;
      let en = i;
      while (en + 1 < C.length && C[en + 1].t1 - C[st].t0 <= L + 3 && C[en + 1].t0 - C[en].t1 < 3) en++;
      const a = C[st].t0, b = C[en].t1;
      if (b - a < Math.min(10, L * 0.5)) return;
      const cs = C.slice(st, en + 1), hits = {};
      cs.forEach(x => Object.entries(x.hits).forEach(([k, n]) => { hits[k] = (hits[k] || 0) + n; }));
      const diem = c.s + cs.reduce((x, y) => x + y.s, 0) / Math.sqrt(cs.length) + Math.min(2, Object.keys(hits).length * 0.4);
      const cg = cs.find(x => docGia(x.text));
      ds.push({ a: n2(Math.max(0, a - 0.25)), b: n2(b + 0.35), diem: n2(diem), hits, tNeo: c.t0, z: c.z,
        gia: cg ? docGia(cg.text) : '', tGia: cg ? (cg.words.find(w => GIA_RE.test(sach(w.text)) || /\d/.test(w.text)) || cg).t0 : null,
        text: cs.map(x => x.text).join(' ') });
    });
    ds.sort((x, y) => y.diem - x.diem);
    const chon = [];
    for (const d of ds) {
      if (chon.length >= can) break;
      if (chon.some(x => d.a < x.b + 3 && x.a < d.b + 3)) continue;
      chon.push(d);
    }
    const daDung = {};
    chon.forEach(d => {
      d.loai = loaiChinh(d.hits, loai);
      d.tieu_de = tieuDe(d, daDung);
      d.ly_do = lyDo(d);
    });
    return chon;
  }
  function loaiChinh(hits, loai) {
    let best = 'gia', bv = -1;
    Object.entries(hits).forEach(([k, n]) => {
      const v = Math.min(n, 4) * LOAI[k].w * (loai.includes(k) ? 1 : 0.35) - (k === 'gia' && hits.giam_gia ? 9 : 0);
      if (v > bv) { bv = v; best = k; }
    });
    return best;
  }
  // tiêu đề theo loại (đổi mẫu giữa các video), có giá thì đưa giá lên tiêu đề
  function tieuDe(d, daDung) {
    if (d.gia && (d.loai === 'giam_gia' || d.loai === 'gia' || d.loai === 'chot_don')) return { giam_gia: `Giá sốc chỉ *${d.gia}*`, gia: `Giá chỉ *${d.gia}*`, chot_don: `Chốt đơn giá *${d.gia}*` }[d.loai];
    const m = LOAI[d.loai].tieuDe, i = daDung[d.loai] = (daDung[d.loai] == null ? 0 : daDung[d.loai] + 1);
    return m[i % m.length];
  }
  function lyDo(d) {
    const ds = Object.entries(d.hits).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, n]) => `${LOAI[k].ten.replace(/^\S+\s/, '').toLowerCase()} (${n} lần)`);
    return (ds.length ? 'Nói về ' + ds.join(', ') : 'Đoạn nói hào hứng') + (d.z > 1.2 ? ', giọng hào hứng hơn hẳn lúc thường' : '') + (d.gia ? `, có báo giá ${d.gia}` : '');
  }

  /* Trang trí model (đã dựng bởi TuEdit.build) thành video highlight live:
     h = {tieu_de, loai, gia, tGia, tNeo}, o = {mapT: giờ gốc -> giờ video mới (null nếu đoạn bị cắt), lichLive, cta} */
  function trangTri(model, h, o) {
    o = o || {};
    const T = model.clips.reduce((a, c) => a + (c.out - c.in) / (c.speed || 1), 0), L = LOAI[h.loai] || LOAI.gia;
    const accent = (model.theme && model.theme.accent) || '#FFE14D', font = (model.theme && model.theme.display) || 'Montserrat';
    // tiêu đề highlight thay câu hook nghe được (giữ kiểu chữ hook to trên đầu)
    const hook = model.texts.find(t => t.role === 'hook'), size = h.tieu_de.length > 28 ? 80 : 96;
    if (hook) Object.assign(hook, { text: h.tieu_de, size, dur: Math.max(hook.dur, 2.6) });
    else model.texts.push({ role: 'hook', text: h.tieu_de, font, weight: 900, size, color: '#ffffff', accent, stroke: 10, strokeColor: '#000000',
      upper: true, x: 50, y: 17, w: 90, start: 0.05, dur: 2.6, anim: 'zoom-out', animOut: 'fade', sfx: 'woosh', shadow: true });
    // nhãn ● LIVE đỏ góc trên suốt video
    model.texts.push({ role: 'label', text: '● LIVE', font: 'Montserrat', weight: 900, size: 40, color: '#ffffff', bg: '#FF2D55', radius: 12, stroke: 0,
      x: 13, y: 6.5, w: 26, start: 0, dur: n2(T), anim: 'pop', animOut: 'none', loop: 'pulse', sfx: '' });
    const map = x => (o.mapT && x != null ? o.mapT(x) : null);
    // sticker loại khoảnh khắc đúng lúc câu hay
    const tn = map(h.tNeo);
    if (tn != null && tn > 2.8 && tn < T - 2.5) {
      model.stickers = model.stickers || [];
      model.stickers.push({ emoji: L.emoji, start: n2(tn), dur: 1.6, x: 82, y: 30, size: 160, anim: 'pop', burst: true });
      model.audio.push({ kind: 'sfx', file: L.sfx + '.mp3', start: n2(tn), volume: 0.7 });
    }
    // giá nổ thật to ở dải trên khung đúng lúc nói giá (không để giữa khung đè người + sản phẩm, chủ shop 15/11); dưới nhãn ● LIVE
    const tg = map(h.tGia);
    if (h.gia && tg != null && tg < T - 1.5) {
      model.texts.push({ role: 'price', text: h.gia, font, weight: 900, size: 170, color: accent, stroke: 14, strokeColor: '#000000', upper: true,
        x: 50, y: 16.5, w: 92, start: n2(Math.max(0.2, tg)), dur: 2.6, anim: 'no', animOut: 'zoom', loop: 'chay-sang', sfx: 'ting', shadow: true });
    }
    // cuối video: nút mua + lịch live
    const cta = model.texts.find(t => t.role === 'cta');
    if (cta) cta.text = o.cta || 'Bấm giỏ hàng mua ngay 🛒';
    if (o.lichLive && T > 6) model.texts.push({ role: 'label', text: '📅 ' + o.lichLive, font: 'Be Vietnam Pro', weight: 800, size: 50, color: '#ffffff', bg: 'rgba(0,0,0,0.6)', radius: 14, stroke: 0,
      x: 50, y: 28, w: 90, start: n2(Math.max(0, T - 2.2)), dur: 2.2, anim: 'fade', animOut: 'none', sfx: '' });
    model.style = Object.assign({}, model.style, { kieu: 'live-cut' });
    return model;
  }

  // giờ gốc (trong đoạn) -> giờ video mới sau khi bỏ à/ờ, khoảng lặng; null nếu rơi vào chỗ bị cắt
  function mapKeep(keep, x) {
    let acc = 0;
    for (const [a, b] of keep) { if (x >= a - 0.05 && x <= b + 0.05) return n2(acc + Math.min(Math.max(x, a), b) - a); acc += b - a; }
    return null;
  }

  return { LOAI, LOAI_MAC_DINH, cau, tim, trangTri, mapKeep, docGia };
});
