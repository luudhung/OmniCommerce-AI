/* 🏷 Đánh dấu "nội dung được tạo hoặc chỉnh sửa bằng AI" (checklist pháp lý 29/11/2026 mục 9, chủ shop duyệt "ok hết làm đi"):
   Luật Trí tuệ nhân tạo 134/2025/QH15 + Nghị định 142/2026/NĐ-CP Điều 17: nhà cung cấp gắn dấu MÁY ĐỌC ĐƯỢC vào âm thanh, hình ảnh, video
   do AI tạo / chỉnh sửa; người đăng ghi nhãn khi nội dung AI dễ bị tưởng là thật.
   Câu chữ và quy cách theo văn bản của phiên Luật: GHI NHO\luat\van-ban\08-thong-bao-trong-app.md (mục D, E).
   Dự án có giọng đọc AI, AI edit hoặc chữ AI viết → file xuất ra có siêu dữ liệu (metadata), khách không tắt được:
   - comment = "Nội dung được tạo hoặc chỉnh sửa bằng AI – Dinh Hung Luu" (MP4 / MOV / M4A, WebM, MP3 ID3 COMM, WAV LIST INFO ICMT, FLAC)
   - ai_generated = true, ai_system = "Dinh Hung Luu <phiên bản>", ai_provider, ai_source_type (mã IPTC Digital Source Type), creation_time
     (MP4 / MOV / M4A ghi dạng mdta: cần -movflags use_metadata_tags, xem movflags(); WebM / MP3 / FLAC ghi tên viết HOA; WAV chỉ giữ comment)
   - GIF: khối chú thích GIF89a (Comment Extension), chữ không dấu
   Dự án không dùng AI: không đụng file, xuất y như trước từng byte.
   Dùng chung: tao-video.mjs (renderModel), xuat-tuy-chon.mjs, giong-doc.mjs (🎙 Giọng đọc AI ở trang chủ: luôn là giọng AI),
   index.html (câu nhắc khách trong bảng ⬇ Xuất video). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NhanAI = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NHAN = 'Nội dung được tạo hoặc chỉnh sửa bằng AI – Dinh Hung Luu';
  const NHAN_ASCII = 'Noi dung duoc tao hoac chinh sua bang AI - Dinh Hung Luu (AI-generated content)';
  const NHA_CUNG_CAP = 'Dinh Hung Luu';
  // IPTC Digital Source Type: ghep = cảnh thật ghép phần AI tạo (giọng, chữ, cách dựng); ai = AI tạo hoàn toàn (giọng đọc không nhạc nền)
  const IPTC = 'http://cv.iptc.org/newscodes/digitalsourcetype/';
  const NGUON = { ghep: IPTC + 'compositeWithTrainedAlgorithmicMedia', ai: IPTC + 'trainedAlgorithmicMedia' };
  const LY_DO = { giong: 'giọng đọc AI', edit: 'AI edit', chu: 'chữ do AI viết' };

  // dự án (model của Studio) dùng AI ở đâu → ['giong', 'edit', 'chu'] (rỗng = không dùng AI)
  function lyDo(m) {
    m = m || {};
    const ra = [];
    // 🎙 giọng đọc AI trên dòng âm thanh: VieNeu / Piper / 🎤 giọng đã học (kind 'voice'; thu âm micro là 'thu', tiếng tách từ video là 'tach')
    if ((m.audio || []).some(a => a && a.kind === 'voice')) ra.push('giong');
    // 🔥 AI Claude edit / ✦ AI ChatGPT edit / 🧠 Trợ Lý AI Edit (nguonEdit), kế hoạch dựng của AI (aiPlan), bảng AI edit đã dùng (aiForm);
    // 👤 cảnh tách nền người bằng AI (file <tên>-tach-nen-<in>-<out>.webm của tao-video.mjs tachNen) cũng là hình do AI chỉnh sửa
    let tachNen = false; try { tachNen = /-tach-nen-\d+-\d+\.webm/i.test(JSON.stringify([m.clips, m.overlays, m.stickers])); } catch (e) {}   // chỉ cảnh / lớp phủ đang dùng, không tính file nằm trong kho
    if (m.nguonEdit || m.aiPlan || m.aiForm || m.aiPlanNoiDung || tachNen) ra.push('edit');
    const nd = m.aiPlanNoiDung || {};   // hook, lời đọc, nút kêu gọi, lợi ích, caption AI soạn
    if (['hook', 'loi_doc', 'cta', 'caption'].some(k => String(nd[k] || '').trim()) || (Array.isArray(nd.loi_ich) && nd.loi_ich.some(Boolean))) ra.push('chu');
    return ra;
  }
  // phiên bản Dinh Hung Luu (app\phien-ban.txt, chỉ đọc được khi chạy trong Node)
  function banApp() { try { return require('fs').readFileSync(require('path').join(__dirname, '..', 'phien-ban.txt'), 'utf8').trim(); } catch (e) { return ''; } }
  /* tham số FFmpeg ghi dấu cho 1 file (ds rỗng = không ghi gì). o.dang: đuôi file ra (mp4, mov, m4a, webm, mp3, wav, flac…);
     o.hoanToan: file chỉ có phần AI tạo (🎙 giọng đọc không nhạc nền). MP4 / MOV / M4A nhớ thêm -movflags movflags(ds) */
  function thamSo(ds, o) {
    if (!ds || !ds.length) return [];
    o = o || {};
    const dang = String(o.dang || '').replace(/^\./, '').toLowerCase(), hoa = /^(webm|mkv|mp3|flac|ogg|opus)$/.test(dang);
    const ban = o.phienBan || banApp(), cap = [
      ['comment', NHAN],
      ['ai_generated', 'true'],
      ['ai_system', 'Dinh Hung Luu' + (ban ? ' ' + ban : '')],
      ['ai_provider', NHA_CUNG_CAP],
      ['ai_source_type', o.hoanToan ? NGUON.ai : NGUON.ghep],
      ['creation_time', new Date().toISOString()]];
    // -map_metadata -1: bỏ siêu dữ liệu chung chép từ file vào (major_brand, encoder… sẽ thành khóa rác khi ghi dạng mdta), chỉ giữ dấu AI
    return ['-map_metadata', '-1', ...cap.flatMap(([k, v]) => ['-metadata', (hoa && k !== 'creation_time' ? k.toUpperCase() : k) + '=' + v])];
  }
  // -movflags cho MP4 / MOV / M4A: có dấu AI thì ghi metadata dạng mdta (giữ được các khóa ai_*); faststart như trước
  const movflags = ds => ds && ds.length ? '+faststart+use_metadata_tags' : '+faststart';
  // GIF89a: chèn khối chú thích (0x21 0xFE, khối con ≤ 255 byte, kết thúc 0x00) ngay trước byte kết thúc 0x3B. Không phải GIF89a thì trả null
  function ganGif(buf, ds) {
    if (!ds || !ds.length || !buf || buf.length < 14 || buf[buf.length - 1] !== 0x3B) return null;
    if (String.fromCharCode(buf[0], buf[1], buf[2], buf[3], buf[4], buf[5]) !== 'GIF89a') return null;
    const chu = NHAN_ASCII + ' | ai_generated=true | ' + NGUON.ghep, byte = [];
    for (let i = 0; i < chu.length; i++) { const c = chu.charCodeAt(i); byte.push(c < 128 ? c : 63); }
    const khoi = [0x21, 0xFE];
    for (let i = 0; i < byte.length; i += 255) { const p = byte.slice(i, i + 255); khoi.push(p.length, ...p); }
    khoi.push(0x00);
    const ra = new Uint8Array(buf.length + khoi.length);
    ra.set(buf.subarray(0, buf.length - 1), 0); ra.set(khoi, buf.length - 1); ra[ra.length - 1] = 0x3B;
    return ra;
  }
  // GIF đã có khối chú thích của ATD chưa (không gắn 2 lần)
  function gifCoNhan(buf) {
    if (!buf || buf.length < 20) return false;
    const ds = ['Dinh Hung Luu (AI-generated content)', 'ATD STUDIO (AI-generated content)'];
    return ds.some(tim => coChuKy(buf, tim));
  }
  function coChuKy(buf, tim) {
    for (let i = buf.length - 1 - tim.length; i > Math.max(0, buf.length - 700); i--) {
      let ok = true; for (let k = 0; k < tim.length && ok; k++) ok = buf[i + k] === tim.charCodeAt(k);
      if (ok) return true;
    }
    return false;
  }
  /* câu nhắc khách trong bảng Xuất (văn bản Luật mục D1, mỗi ý 1 dòng): chỉ khi có giọng đọc AI hoặc chữ / lời đọc AI viết;
     AI chỉ cắt ghép, lọc màu, chuyển cảnh trên cảnh thật thì không cần nhắc (file vẫn được gắn dấu) */
  function nhacDang(ds) {
    if (!ds || !(ds.includes('giong') || ds.includes('chu'))) return [];
    return ['🏷 Video này có nội dung tạo bằng AI. Dinh Hung Luu tự gắn dấu nhận biết AI vào tệp.',
      'Khi đăng: nếu video giả giọng nói, ngoại hình của người thật hoặc dựng lại sự việc có thật, bạn phải ghi rõ "Nội dung có sử dụng AI" trên video hoặc ở phần mô tả (Luật Trí tuệ nhân tạo 2025).'];
  }
  return { NHAN, NHAN_ASCII, NGUON, LY_DO, lyDo, thamSo, movflags, ganGif, gifCoNhan, nhacDang };
});
