/* 📝 Ghi chú của khách = LỆNH SỐ 1 (chủ shop 29/11/2026: "phần ghi chú và yêu cầu này ưu tiên hàng đầu, phải hiểu và làm theo mệnh lệnh
   của chủ khi yêu cầu gì làm nấy"). Dùng chung cho Studio (index.html: AI Claude / ChatGPT / Trợ Lý edit, mọi nút Sửa) và máy chủ
   (tao-video.mjs: 📺 Livestream). Không gọi AI: luật đọc từng ý, ép lên kế hoạch / video, rồi KIỂM lại trên chính video đã dựng.
   - tach(ghiChu) → các ý (mỗi dòng, mỗi vế "a, b", "a và b"; chữ trong ngoặc kép giữ nguyên)
   - hieu(y) → [luật máy làm + kiểm được] (rỗng = ý AI tự làm, máy chỉ báo lại lời AI)
   - vaoKeHoach(c) TRƯỚC khi dựng: ý máy hiểu đứng trên lựa chọn của AI và các ô chọn sẵn trên bảng (thứ tự clip, giọng, nhạc, độ dài…)
   - vaoSua(r, ghiChu, c) trước khi áp bản sửa của AI (nút Sửa …): ý máy hiểu thay phần AI đọc cho ý đó (vd "3 giây đầu clip 2" = đúng cảnh 2)
   - apVaKiem(model, ghiChu, c) SAU khi dựng: ép các ý làm được trên video (màu, cỡ chữ, âm lượng nhạc, thêm chữ), rồi kiểm từng ý
     → [{y, trang_thai: 'da_lam' | 'chua_lam_duoc' | 'ai_lam', ghi_chu}]
   Ý máy không hiểu: báo theo lời AI (bao_cao) nếu có, không thì nói thật máy chưa tự kiểm được để khách xem lại. Không bao giờ im lặng bỏ qua. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./dung-video.js'));
  else root.LenhKhach = factory(root.DungVideo);
})(typeof self !== 'undefined' ? self : this, function (DungVideo) {
  'use strict';
  const R = s => new RegExp(s, 'iu'), B = '(?<![\\p{L}\\d])', E = '(?![\\p{L}\\d])';
  const SO = '(\\d+(?:[.,]\\d+)?|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|nửa)';
  const soCua = s => /^\d/.test(s) ? parseFloat(String(s).replace(',', '.')) : ({một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10, nửa: 0.5})[s] || 0;
  const BO = `${B}(?:không|đừng|khỏi|bỏ|tắt|xóa|xoá|gỡ|ko|k)\\s+(?:(?:cần|có|dùng|được|chèn|thêm|để|hiện|ghép|lồng|in|ghi|muốn|hết|luôn|cho|đi)\\s+){0,3}`;
  // bảng màu như Trợ Lý AI Edit (edit-2027.mjs MAU): "xanh lá" trước "xanh"
  const MAU = [['xanh lá', '#2ECC71'], ['xanh dương', '#2F80ED'], ['xanh', '#2EC4B6'], ['đỏ', '#FF3B30'], ['vàng', '#FFE14D'], ['trắng', '#FFFFFF'], ['đen', '#111111'], ['hồng', '#FF5FA2'], ['cam', '#FF8A00'], ['tím', '#8E44AD']];
  const mauTu = s => MAU.find(([m]) => R(`${B}${m}${E}`).test(s)) || null;
  const boDau = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const chuan = s => ' ' + boDau(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const tg = x => (Math.round(x * 10) / 10).toString().replace('.', ',') + ' giây';
  const CHU_MAY = ['hook', 'label', 'benefit', 'price', 'cta', 'emph'];
  const ZOOM_FX = ['zoom-cham', 'zoom-lui', 'zoom-nhip', 'tim-dap'], ZOOM_TR = ['zoom', 'zoom-out', 'zoom-xoay', 'zoom-vut', 'loe-zoom', 'keo-vao'];
  const NGON_NGU = [['trung', 'zh', 'tiếng Trung'], ['hoa', 'zh', 'tiếng Trung'], ['quan thoại', 'zh', 'tiếng Trung'], ['anh', 'en', 'tiếng Anh'], ['hàn', 'ko', 'tiếng Hàn'],
    ['nhật', 'ja', 'tiếng Nhật'], ['thái', 'th', 'tiếng Thái'], ['pháp', 'fr', 'tiếng Pháp'], ['đức', 'de', 'tiếng Đức'], ['nga', 'ru', 'tiếng Nga'], ['tây ban nha', 'es', 'tiếng Tây Ban Nha']];

  // ---- 1. tách ý ----
  const NGOAC = /["“”„‟«»]([^"“”„‟«»\n]{1,80})["“”„‟«»]|‘([^’\n]{1,80})’/g;
  // → [[mảnh của dòng 1], [mảnh của dòng 2], …] (dòng = xuống dòng / dấu chấm, mảnh = vế ", " / " và ")
  function tachDong(ghiChu) {
    const giu = [];
    const t = String(ghiChu || '').replace(NGOAC, (m, a, b) => { giu.push(a || b); return `§${giu.length - 1}§`; });
    const tra = s => s.replace(/§(\d+)§/g, (m, i) => `"${giu[+i]}"`).replace(/^\s*(?:[-–•*·+]|\d+[.)])\s*/, '').trim();
    return t.split(/\n+|[;!?]+(?=\s|$)|\.(?=\s|$)/).map(d => d.split(/,(?=\s)|\s+(?:và|rồi|xong|nhưng|với lại|kèm theo|kèm)\s+(?=\S)/i).map(tra).filter(s => s.length > 2))
      .filter(d => d.length).slice(0, 24);
  }
  const tach = ghiChu => tachDong(ghiChu).flat();
  const trongNgoac = y => { const m = /"([^"]{1,80})"/.exec(y); return m ? m[1].trim() : ''; };

  // ---- 2. hiểu từng ý: luật máy làm + kiểm được ----
  const DO_DAI = R(`${B}(?:dài|độ dài|thời lượng|tổng|tầm|khoảng|chừng|tối đa|video)\\s*(?:là|khoảng|tầm|chừng|tối đa|:)?\\s*${SO}\\s*(phút|p|giây|s)${E}(?:\\s*(rưỡi)|\\s*${SO}\\s*(?:giây|s)${E})?(?!\\s*(?:đầu|cuối|thứ|tiếp))`);
  const KHUNG = [[R(`${B}(?:video|khung|quay|màn hình|xoay|bản|định dạng|kiểu|làm|hình)\\s+(?:hình\\s+)?ngang${E}|16\\s*[:/x]\\s*9`), '16:9'],
    [R(`${B}(?:video|khung|quay|màn hình|xoay|bản|định dạng|kiểu|làm|hình)\\s+(?:hình\\s+)?dọc${E}|9\\s*[:/x]\\s*16`), '9:16'],
    [R(`${B}(?:video|khung|hình|bản|định dạng|kiểu|làm)\\s+(?:hình\\s+)?vuông${E}|${B}1\\s*[:/x]\\s*1${E}`), '1:1'], [R(`${B}4\\s*[:/x]\\s*5${E}`), '4:5']];
  const CANH = `(?:clip|cảnh|video|đoạn|phân cảnh)\\s*(?:số\\s+|thứ\\s+)?(\\d+)`;
  function hieu(y) {
    // s = câu đã bỏ phần trong ngoặc kép: chữ khách muốn in lên video ("Không zoom", "Dịch vụ tận nơi"…) không bị hiểu thành lệnh
    const s = String(y || '').toLowerCase().replace(/\s+/g, ' ').replace(/"[^"]*"/g, ' " ').trim(), L = [];
    if (!s) return L;
    // 🙈 che: AI tìm vật, máy bám + làm mờ (che.mjs); máy kiểm theo kết quả che
    if (R(`${B}(?:che|làm mờ|bôi đen|làm nhoè|làm nhòe|mosaic)${E}`).test(s) && !/chữ.*(?:che|đè)|đè.*chữ/.test(s)) { L.push({loai: 'che'}); return L; }
    // 🌐 dịch tiếng nước ngoài sang tiếng Việt (+ lồng giọng AI): "dịch vụ" không phải lệnh dịch
    if (R(`${B}(?:dịch|chuyển ngữ)${E}(?!\\s+vụ)`).test(s) && (/tiếng|sang|ra\s+việt|thuyết minh|lồng/.test(s))) {
      const ng = NGON_NGU.find(([k]) => R(`${B}(?:tiếng\\s+)?${k}${E}`).test(s.replace(/(?:sang|ra|thành)\s+(?:tiếng\s+)?việt.*$/, '')));
      L.push({loai: 'dich', tu: ng ? ng[1] : '', ten: ng ? ng[2] : '', giong: /giọng|lồng|thuyết minh|đọc/.test(s)}); return L;
    }
    // ✂ bỏ đoạn đầu / cuối của 1 clip, bỏ cả clip, bỏ đoạn theo giây
    let m = R(`(?:bỏ|cắt|xóa|xoá|bớt)\\s+(?:đi\\s+)?(?:đoạn\\s+|phần\\s+|khúc\\s+)?${SO}\\s*(?:giây|s)${E}\\s+(đầu|cuối)\\s+(?:của\\s+)?${CANH}`).exec(s)
      || R(`(?:bỏ|cắt|xóa|xoá|bớt)\\s+(?:đi\\s+)?(?:đoạn\\s+|phần\\s+|khúc\\s+)?(đầu|cuối)\\s+(?:của\\s+)?${CANH}\\s+(?:khoảng\\s+|tầm\\s+)?${SO}\\s*(?:giây|s)${E}`).exec(s);
    if (m) {
      const [giay, dau, clip] = /^(đầu|cuối)$/.test(m[1]) ? [soCua(m[3]), m[1], +m[2]] : [soCua(m[1]), m[2], +m[3]];
      if (giay > 0 && clip >= 1) { L.push({loai: dau === 'đầu' ? 'bo_dau_clip' : 'bo_cuoi_clip', clip, giay}); return L; }
    }
    m = R(`(?:bỏ|cắt|xóa|xoá)\\s+(?:hẳn\\s+|luôn\\s+)?${CANH}${E}(?!\\s*(?:giây|s)${E})`).exec(s);
    if (m && !/giây|thừa|lặng/.test(s)) { L.push({loai: 'bo_clip', clip: +m[1]}); return L; }
    m = R(`(?:bỏ|cắt|xóa|xoá)\\s+(?:đi\\s+)?(?:đoạn\\s+|phần\\s+)?${SO}\\s*(?:giây|s)${E}\\s+(đầu|cuối)(?!\\s+(?:của\\s+)?(?:clip|cảnh|đoạn))`).exec(s);
    if (m) { L.push({loai: 'bo_doan', dau: m[2], giay: soCua(m[1])}); return L; }
    // ✂ cắt đoạn thừa, à ờ, nói lặp (Studio nghe từng chữ rồi cắt: catThuaDuAn)
    if (/(?:cắt|bỏ|xóa|xoá)\s+(?:đoạn\s+|chỗ\s+|phần\s+|hết\s+)?(?:thừa|lặng|khoảng lặng|ngập ngừng|vấp|à ờ|ậm ừ|ập ờ|lặp)|tiếng\s+(?:à|ờ|ừ)|nói lặp|nói vấp/.test(s)) { L.push({loai: 'cat_thua'}); return L; }
    // ✍ thêm chữ (đúng chữ khách viết, trong ngoặc kép hoặc sau "thêm chữ")
    const them = /(?:^|\s)(?:thêm|chèn|ghi|in|hiện|để)\s/.test(' ' + s) && !R(BO + '(?:chèn|thêm)').test(s) && /chữ|dòng|câu|text|"|chèn|ghi/.test(s);
    if (them) {
      const goc = String(y).replace(/\s+/g, ' ').trim();
      const noi = trongNgoac(goc) || ((goc.match(R('(?:thêm|chèn|ghi|in|hiện)\\s+(?:dòng\\s+|câu\\s+)?(?:chữ\\s+)?(?:là\\s+)?(.+?)(?=\\s+(?:ở|tại|từ|lúc|vào|màu|vị trí|phía|trên|dưới|giữa|suốt|cả|trong|cuối|đầu)(?![\\p{L}])|$)')) || [])[1] || '').trim();
      if (noi && noi.length <= 60 && !/^(?:chữ|dòng|câu|dòng chữ|text)$/i.test(noi)) {
        const n = R(`${SO}\\s*(?:giây|s)${E}\\s+(đầu|cuối)`).exec(s), tu = R(`từ\\s+(?:giây\\s+(?:thứ\\s+)?)?${SO}\\s*(?:s|giây)?\\s*(?:đến|tới|-)\\s*(?:giây\\s+)?${SO}`).exec(s);
        const [a, b] = n ? (n[2] === 'đầu' ? [0, soCua(n[1])] : [-soCua(n[1]), 0]) : tu ? [soCua(tu[1]), soCua(tu[2])]
          : /(?:ở|lúc|phần|đoạn)\s+đầu|đầu video|mở đầu/.test(s) ? [0, 3] : /(?:ở|lúc|phần|đoạn)\s+cuối|cuối video|kết thúc|cảnh cuối/.test(s) ? [-3, 0] : [0, 0];
        const mau = mauTu(s.replace(/"[^"]*"/g, ' '));
        L.push({loai: 'them_chu', noi_dung: noi.slice(0, 60), bat_dau: a, ket_thuc: b, vi_tri: /dưới|phía dưới/.test(s) ? 'duoi' : /giữa/.test(s) ? 'giua' : 'tren', mau: mau ? mau[1] : ''});
        return L;
      }
    }
    // 🎨 màu chữ / cỡ chữ
    const mau = mauTu(s.replace(/"[^"]*"/g, ' '));
    if (mau && /chữ|phụ đề|sub|tiêu đề|text|hook|caption/.test(s) && (/màu/.test(s) || R(`(?:chữ|phụ đề)\\s+(?:${MAU.map(x => x[0]).join('|')})${E}`).test(s))) {
      const pd = /phụ đề|sub|caption/.test(s), chu = /chữ|tiêu đề|text|hook/.test(s.replace(/phụ đề/g, ''));
      L.push({loai: 'mau_chu', mau: mau[1], ten: mau[0], pham_vi: pd && !chu ? 'phu_de' : 'tat_ca'});
    }
    const quaTo = /(?:to|lớn)\s+quá|quá\s+(?:to|lớn)/.test(s), quaNho = /(?:nhỏ|bé)\s+quá|quá\s+(?:nhỏ|bé)/.test(s);
    if (/phụ đề|sub/.test(s) && R(`(?:to|lớn|nhỏ|bé)${E}|tăng|giảm`).test(s) && !R(BO + '(?:phụ đề|sub)').test(s)) L.push({loai: 'co_chu', pham_vi: 'phu_de', k: quaTo || (!quaNho && /nhỏ|bé|giảm/.test(s)) ? 0.85 : 1.2});
    else if (/chữ/.test(s) && R(`chữ\\s+(?:\\p{L}+\\s+){0,2}(?:to|lớn|nhỏ|bé)${E}|(?:tăng|giảm)\\s+cỡ\\s+chữ`).test(s)) L.push({loai: 'co_chu', pham_vi: 'chu', k: quaTo || (!quaNho && /nhỏ|bé|giảm/.test(s)) ? 0.8 : /hẳn|thật to|rất to/.test(s) ? 1.5 : 1.25});
    // 🎵 nhạc
    if (R(`${BO}nhạc(?!\\s*(?:nền\\s+)?(?:to|nhỏ|nhẹ|lớn|bé))`).test(s) || /chỉ\s+(?:giữ\s+)?tiếng\s+gốc/.test(s)) L.push({loai: 'nhac', muc: 'tat'});
    else if (/nhạc/.test(s) && (quaTo || R(`nhạc\\s+(?:nền\\s+)?(?:nhỏ|nhẹ|bé|êm)${E}|giảm\\s+(?:âm lượng\\s+|tiếng\\s+)?nhạc|nhạc\\s+(?:nền\\s+)?(?:\\p{L}+\\s+)?nhỏ\\s+lại`).test(s))) L.push({loai: 'nhac', muc: 'nho'});
    else if (/nhạc/.test(s) && (quaNho || R(`nhạc\\s+(?:nền\\s+)?(?:to|lớn|mạnh)${E}|tăng\\s+(?:âm lượng\\s+|tiếng\\s+)?nhạc`).test(s))) L.push({loai: 'nhac', muc: 'to'});
    else if (/nhạc/.test(s) && R(`nhạc\\s+(?:nền\\s+)?vừa${E}`).test(s)) L.push({loai: 'nhac', muc: 'vua'});
    else if (R(`(?:thêm|có|chèn|ghép|lồng)\\s+(?:cả\\s+)?nhạc`).test(s)) L.push({loai: 'nhac', muc: 'co'});
    // 📐 độ dài, khung, tốc độ
    m = DO_DAI.exec(s);
    if (m) { const giay = Math.round(/^p|phút/.test(m[2]) ? soCua(m[1]) * 60 + (m[3] ? 30 : 0) + (m[4] ? soCua(m[4]) : 0) : soCua(m[1])); if (giay >= 3 && giay <= 7200) L.push({loai: 'do_dai', giay}); }
    const k = (KHUNG.find(([re]) => re.test(s)) || [])[1] || (R(`tik\\s*tok|${B}reels?${E}|${B}shorts?${E}`).test(s) && /đăng|cho|làm|kiểu/.test(s) ? '9:16' : R(`you\\s*tube`).test(s) && /đăng|cho|làm|kiểu/.test(s) ? '16:9' : '');
    if (k) L.push({loai: 'khung', khung: k});
    if (R(`${B}(?:video|clip|tốc độ|chạy|phát|hình)\\s+(?:\\p{L}+\\s+){0,2}(?:nhanh|chậm)|tua\\s+(?:nhanh|chậm)|tăng tốc|giảm tốc|slow\\s*motion|quay chậm`).test(s)) L.push({loai: 'toc_do', x: /nhanh|tăng tốc/.test(s) ? 1.2 : 0.8});
    // 🚫 bỏ zoom / chữ / phụ đề / hiệu ứng / tiếng hiệu ứng
    if (R(`${BO}(?:zoom|phóng to|thu nhỏ|phóng)`).test(s)) L.push({loai: 'zoom'});
    if (R(`${BO}(?:(?:tiếng|âm thanh)\\s+(?:hiệu ứng|động|bùm|pop)|hiệu ứng\\s+(?:âm thanh|tiếng)|sfx)`).test(s)) L.push({loai: 'tieng_hieu_ung'});
    else if (R(`${BO}hiệu ứng(?!\\s+(?:âm thanh|tiếng|chuyển))`).test(s)) L.push({loai: 'hieu_ung'});
    if (R(`${BO}(?:chữ|text|tiêu đề)`).test(s)) L.push({loai: 'chu', giuPhuDe: R('(?:giữ|vẫn|có)\\s+(?:lại\\s+|để\\s+|giữ\\s+)?phụ đề').test(s)});
    else if (R(`${BO}(?:phụ đề|sub|caption)`).test(s)) L.push({loai: 'phu_de', bat: false});
    else if (R(`(?:thêm|có|bật|làm)\\s+phụ đề`).test(s)) L.push({loai: 'phu_de', bat: true});
    // 🗣 lời thoại, giọng nam / nữ
    if (R(`giữ\\s+(?:nguyên\\s+|lại\\s+)?(?:tiếng|giọng|âm thanh|lời)\\s+(?:gốc|thật|trong clip|của clip)|${BO}(?:giọng\\s+(?:ai|đọc|máy)|lồng tiếng|thuyết minh)`).test(s)) L.push({loai: 'loi_thoai', v: 'goc'});
    else if (R(`chỉ\\s+(?:(?:có|để|dùng|cần|ghép)\\s+)?nhạc|${BO}(?:lời thoại|lời nói|lời đọc|thoại)`).test(s)) L.push({loai: 'loi_thoai', v: 'khong'});
    else if (R(`lồng tiếng|giọng\\s+(?:ai|đọc|máy)|thuyết minh|${B}(?:ai|máy)\\s+đọc`).test(s)) L.push({loai: 'loi_thoai', v: 'co'});
    const gioi = R(`giọng\\s+(?:đọc\\s+)?(?:ai\\s+)?(?:là\\s+)?(?:nam|con trai|đàn ông)(?!\\s*bộ)${E}`).test(s) ? 'nam' : R(`giọng\\s+(?:đọc\\s+)?(?:ai\\s+)?(?:là\\s+)?(?:nữ|con gái|phụ nữ)${E}`).test(s) ? 'nu' : '';
    if (gioi) L.push({loai: 'gioi_giong', v: gioi});
    // 🔢 thứ tự clip, nối nguyên
    if (R(`(?:theo|xếp)\\s+(?:thứ tự\\s+)?(?:của\\s+)?tên`).test(s)) L.push({loai: 'thu_tu', v: R(`(?:lớn|cao|z)\\s*(?:đến|tới|->|→|-|xuống)\\s*(?:nhỏ|thấp|a)${E}|giảm dần|ngược`).test(s) ? 'ten_giam' : 'ten_tang'});
    else if (R(`(?:giữ|đúng|theo)\\s+(?:nguyên\\s+|đúng\\s+)?thứ tự|không\\s+(?:đổi|xáo|đảo)\\s+thứ tự`).test(s)) L.push({loai: 'thu_tu', v: 'goc'});
    if (R(`(?:nối|ghép)\\s+(?:(?:các|hết|tất cả|những|toàn bộ)\\s+)?(?:(?:video|clip)\\s+)?(?:lại|nguyên|với nhau)|không\\s+cắt\\s+(?:clip|video|nhỏ)|giữ\\s+nguyên\\s+(?:video|clip)`).test(s)) L.push({loai: 'ghep'});
    return L;
  }
  /* → [{y, luat}]. Trong cùng 1 dòng, mảnh không có lệnh nào và không mở đầu bằng động từ ("khoảng lặng không nói gì"), hoặc cùng loại lệnh
     với mảnh trước ("Che biển số xe, che mã QR", "Bỏ tiếng à, ờ, nói vấp") gộp vào ý trước: báo khách theo ý, không theo từng mảnh.
     Mảnh mở đầu bằng động từ mà máy chưa hiểu ("cắt đoạn nói về giá") là 1 ý riêng của khách: không gộp, để báo riêng */
  const DONG_TU = /^(?:cắt|bỏ|xóa|xoá|thêm|chèn|đổi|thay|che|làm|cho|giảm|tăng|để|ghi|in|dịch|lồng|chuyển|xếp|nối|ghép|tắt|bật|giữ|không|đừng|hiện|dùng|chỉnh|sửa|lấy|chọn|đặt|viết)(?=\s|$)/i;
  function docGhiChu(ghiChu) {
    const out = [];
    tachDong(ghiChu).forEach(dong => {
      let truoc = null;
      dong.forEach(y => {
        const luat = hieu(y), loai = luat.map(l => l.loai).sort().join();
        if (truoc && ((!luat.length && !DONG_TU.test(y.trim())) || (luat.length && loai === truoc.loai))) { truoc.y += ', ' + y; return; }
        truoc = {y, luat, loai}; out.push(truoc);
      });
    });
    return out.map(({y, luat}) => ({y, luat}));
  }
  const gioiCua = (voices, id) => { const v = ((voices || {}).giong || []).find(x => x.id === id); if (!v) return ''; const g = boDau(v.gioi || '').toLowerCase().trim(); return /^nam/.test(g) ? 'nam' : /^nu/.test(g) ? 'nu' : ''; };

  // ---- 3a. TRƯỚC khi gửi AI: ghi chú chỉnh các ô chọn trên bảng cho khớp (AI viết kịch bản, lời đọc đúng mạch ngay từ đầu) ----
  /* opts = lựa chọn gửi lõi (thu_tu, giong, do_dai, phu_de, giong_chon), f = lựa chọn đọc từ bảng (nhac, voice). Sửa tại chỗ */
  function vaoBang(c) {
    const opts = c.opts || {}, f = c.f || {};
    docGhiChu(c.ghiChu).forEach(({luat}) => luat.forEach(l => {
      if (l.loai === 'thu_tu') { if (l.v === 'goc') opts.thu_tu = 'chon'; else if (l.v === 'ten_tang') opts.thu_tu = 'ten'; else delete opts.thu_tu; }   // lớn → nhỏ: lõi xếp theo lệnh AI đọc
      else if (l.loai === 'loi_thoai') opts.giong = l.v;
      else if (l.loai === 'do_dai') opts.do_dai = l.giay;
      else if (l.loai === 'nhac') { if (l.muc === 'tat') f.nhac = ''; else if (!f.nhac) f.nhac = 'auto'; }
      else if (l.loai === 'gioi_giong') { const g = gioiCua(c.voices, f.voice); if (f.voice && g && g !== l.v) { f.voice = ''; delete opts.giong_chon; } }
      else if (l.loai === 'phu_de' && !l.bat) opts.phu_de = false;
      else if (l.loai === 'chu' && !l.giuPhuDe) opts.phu_de = false;
    }));
  }

  // ---- 3c. 📺 Edit video Livestream: ghi chú chỉnh các ô của bảng tách highlight (q gửi /api/job/live) ----
  function vaoLive(q) {
    docGhiChu(q.ghi_chu).forEach(({luat}) => luat.forEach(l => {
      if (l.loai === 'phu_de') q.phu_de = !!l.bat;
      else if (l.loai === 'chu' && !l.giuPhuDe) q.phu_de = false;
      else if (l.loai === 'nhac') { if (l.muc === 'tat') q.nhac = ''; else if (!q.nhac) q.nhac = 'auto'; }
      else if (l.loai === 'cat_thua') q.cat_thua = true;
      else if (l.loai === 'do_dai') q.do_dai = Math.max(10, Math.min(90, l.giay));   // mỗi video highlight 10–90 giây
    }));
    return q;
  }

  // ---- 3b. TRƯỚC khi dựng: ý máy hiểu đứng trên lựa chọn của AI và các ô chọn sẵn trên bảng ----
  /* c = {plan, opts, voice, nhacChon, files (clip theo thứ tự gửi AI: {name, kind, duration}), voices: {giong: [{id, gioi}]}, ghiChu, xepTenFile}
     Sửa plan / opts tại chỗ; trả {voice, nhacChon} (đổi khi ghi chú bảo giọng nam / nữ, có nhạc…) */
  function vaoKeHoach(c) {
    const plan = c.plan || {}, opts = c.opts || {}, files = c.files || [], ra = {voice: c.voice, nhacChon: c.nhacChon};
    const lenh = plan.lenh = Object.assign({}, plan.lenh || {}), gioi = id => gioiCua(c.voices, id);
    docGhiChu(c.ghiChu).forEach(({luat}) => luat.forEach(l => {
      switch (l.loai) {
        case 'do_dai': lenh.do_dai = l.giay; opts.do_dai = 0; break;   // độ dài theo ghi chú, bỏ ô Độ dài trên bảng
        case 'khung': lenh.khung = l.khung; break;
        case 'zoom': lenh.zoom = false; break;
        case 'hieu_ung': lenh.hieu_ung = false; plan.hieu_ung = []; break;
        case 'tieng_hieu_ung': lenh.tieng_hieu_ung = false; break;
        case 'chu': lenh.chu = false; if (!l.giuPhuDe) plan.phu_de = false; break;
        case 'phu_de': plan.phu_de = l.bat; break;
        case 'nhac':
          if (l.muc === 'tat') lenh.nhac = false;
          else { lenh.nhac = true; if (!ra.nhacChon || ra.nhacChon === 'khong') ra.nhacChon = 'auto'; }   // ghi chú bảo có nhạc: thắng ô "không nhạc" trên bảng
          if (l.muc === 'nho') plan.am_luong_nhac = 0.06; else if (l.muc === 'to') plan.am_luong_nhac = 0.4; else if (l.muc === 'vua') plan.am_luong_nhac = 0.15;
          break;
        case 'toc_do': plan.toc_do = l.x; break;
        case 'loi_thoai': plan.loi_thoai = l.v; opts.giong = l.v; break;   // lời thoại theo ghi chú, thắng ô Lời thoại trên bảng
        case 'gioi_giong': {
          lenh.gioi_giong = l.v;
          if (ra.voice && gioi(ra.voice) && gioi(ra.voice) !== l.v) ra.voice = '';   // giọng chọn sẵn khác giới ghi chú dặn: bỏ, để chọn đúng giới
          if (!ra.voice) { const ds = ((c.voices || {}).giong || []).filter(x => gioi(x.id) === l.v); ra.voice = gioi(plan.giong_doc) === l.v ? plan.giong_doc : (ds[0] || {}).id || ''; }
          break;
        }
        case 'thu_tu': {
          lenh.thu_tu = l.v;
          if (l.v === 'goc') opts.thu_tu = 'chon';
          else if (l.v === 'ten_tang') opts.thu_tu = 'ten';
          else { opts.thu_tu = ''; const x = c.xepTenFile ? c.xepTenFile(files) : files.map((f, i) => i + 1); plan.thu_tu_clip = x.slice().reverse(); }
          break;
        }
        case 'ghep': lenh.ghep = 'noi_nguyen'; break;
        case 'bo_dau_clip': case 'bo_cuoi_clip': {
          const f = files[l.clip - 1]; if (!f || f.kind !== 'video') break;
          const d = +f.duration || 0, a = l.loai === 'bo_dau_clip' ? 0 : Math.max(0, d - l.giay), b = l.loai === 'bo_dau_clip' ? l.giay : d;
          if (b > a) { plan.bo_doan = (plan.bo_doan || []).filter(x => x.clip !== l.clip || x.tu > b || x.den < a); plan.bo_doan.push({clip: l.clip, tu: +a.toFixed(2), den: +b.toFixed(2)}); }
          break;
        }
        case 'bo_clip': { const f = files[l.clip - 1]; if (f && f.kind === 'video' && f.duration) { plan.bo_doan = (plan.bo_doan || []).filter(x => x.clip !== l.clip); plan.bo_doan.push({clip: l.clip, tu: 0, den: +f.duration}); } break; }
        case 'them_chu': {
          const co = (plan.chu_them || []).some(x => chuan(x.noi_dung).includes(chuan(l.noi_dung)));
          if (!co) (plan.chu_them = plan.chu_them || []).push({noi_dung: l.noi_dung, bat_dau: l.bat_dau, ket_thuc: l.ket_thuc, vi_tri: l.vi_tri, mau: l.mau || ''});
          break;
        }
        case 'mau_chu': plan.mau_chu = l.mau; break;
      }
    }));
    return ra;
  }

  // ---- 4. trước khi áp bản sửa của AI (nút Sửa …): ý máy hiểu thay phần AI đọc cho đúng ý đó ----
  /* r = bản sửa AI trả (cat_doan [{tu, den}] giây trên video, chu_them, am_luong_nhac, khung, bo_*…), c = {layout: DungVideo.layout(model)}
     "bỏ 3 giây đầu clip 2" = 3 giây đầu của CẢNH 2 trên timeline (không phải 3 giây đầu cả video) */
  function vaoSua(r, ghiChu, c) {
    r = r || {}; c = c || {}; const lay = (c && c.layout) || {clips: [], total: 0}, cl = lay.clips || [], T = +lay.total || 0;
    const ds = docGhiChu(ghiChu), cat = [], them = [], lenh = r.lenh = Object.assign({}, r.lenh || {});   // Studio áp lệnh qua r.lenh (TuDong.apLenh)
    ds.forEach(({luat}) => luat.forEach(l => {
      if ((l.loai === 'bo_dau_clip' || l.loai === 'bo_cuoi_clip') && cl[l.clip - 1]) {
        const k = cl[l.clip - 1], a = l.loai === 'bo_dau_clip' ? k.start : Math.max(k.start, k.start + k.len - l.giay), b = l.loai === 'bo_dau_clip' ? Math.min(k.start + k.len, k.start + l.giay) : k.start + k.len;
        if (b > a) cat.push({tu: +a.toFixed(2), den: +b.toFixed(2)});
      } else if (l.loai === 'bo_clip' && cl[l.clip - 1]) { const k = cl[l.clip - 1]; cat.push({tu: +k.start.toFixed(2), den: +(k.start + k.len).toFixed(2)}); }
      else if (l.loai === 'bo_doan' && T) cat.push(l.dau === 'đầu' ? {tu: 0, den: +Math.min(T, l.giay).toFixed(2)} : {tu: +Math.max(0, T - l.giay).toFixed(2), den: +T.toFixed(2)});
      else if (l.loai === 'them_chu') them.push(l);
      else if (l.loai === 'nhac') {
        if (l.muc === 'tat') { r.bo_nhac = true; lenh.nhac = false; }
        else if (l.muc === 'co') { if (!c.coNhac && (!r.doi_nhac || r.doi_nhac === 'giu')) r.doi_nhac = 'nang-dong'; }   // chưa có nhạc: lấy 1 bài trong kho
        else r.am_luong_nhac = {nho: 0.06, to: 0.4, vua: 0.15}[l.muc];
      }
      else if (l.loai === 'khung') { r.khung = l.khung; lenh.khung = l.khung; }
      else if (l.loai === 'zoom') { r.bo_zoom = true; lenh.zoom = false; }
      else if (l.loai === 'hieu_ung') { r.bo_hieu_ung = true; lenh.hieu_ung = false; }
      else if (l.loai === 'tieng_hieu_ung') { r.bo_tieng_hieu_ung = true; lenh.tieng_hieu_ung = false; }
      else if (l.loai === 'chu') { r.bo_het_chu = true; lenh.chu = false; if (!l.giuPhuDe) r.phu_de = 'bo'; }
      else if (l.loai === 'phu_de' && !l.bat) r.phu_de = 'bo';
      else if (l.loai === 'toc_do') r.toc_do = l.x;
      else if (l.loai === 'cat_thua') r.cat_thua = true;
      else if (l.loai === 'co_chu') { if (l.pham_vi === 'phu_de') r.co_phu_de = 1; else r.co_chu = 1; }   // cỡ chữ máy tự đổi sau (apVaKiem), AI khỏi đổi kẻo to 2 lần
    }));
    // đoạn cắt theo cảnh / theo giây máy tự tính thắng đoạn AI đọc (AI hay đọc "3 giây đầu clip 2" thành 3 giây đầu cả video);
    // chỉ giữ đoạn AI cắt khi ghi chú còn ý cắt khác máy chưa hiểu ("cắt đoạn nói về giá"), và không chồng lên đoạn máy tính
    const coCat = ds.some(({luat}) => luat.some(l => /^bo_(?:dau_clip|cuoi_clip|clip|doan)$/.test(l.loai)));
    const catLa = y => /(?:cắt|bỏ|xóa|xoá|bớt)/i.test(y) && /(?:giây|đoạn|phần|khúc|clip|cảnh)/i.test(y);
    const conYCat = ds.some(({y, luat}) => catLa(y) && !luat.some(l => /^bo_|^cat_thua$/.test(l.loai)));
    if (coCat) r.cat_doan = conYCat ? [...(r.cat_doan || []).filter(x => !cat.some(k => +x.tu < k.den && +x.den > k.tu)), ...cat] : cat;
    if (them.length) {
      r.chu_them = (r.chu_them || []).filter(x => !them.some(l => chuan(x.noi_dung).includes(chuan(l.noi_dung)) || chuan(l.noi_dung).includes(chuan(x.noi_dung))));
      them.forEach(l => r.chu_them.push({noi_dung: l.noi_dung, bat_dau: l.bat_dau, ket_thuc: l.ket_thuc, vi_tri: l.vi_tri, mau: l.mau || ''}));
    }
    return r;
  }

  // ---- 5. SAU khi dựng: ép các ý làm được trên video, rồi kiểm từng ý ----
  const laMau = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
  const layout = m => { try { return DungVideo && DungVideo.layout ? DungVideo.layout(m) : null; } catch (e) { return null; } };
  function themChuVao(model, l, fonts) {
    const lay = layout(model), T = lay ? lay.total : 0, th = model.theme || {};
    let a = +l.bat_dau || 0, b = +l.ket_thuc;
    if (a < 0) a = Math.max(0, T + a);
    a = Math.min(a, Math.max(0, T - 1)); if (!(b > a) || b > T) b = T;
    if (b - a < 0.5) return false;
    const fnt = th.body || 'Be Vietnam Pro', fo = (fonts || []).find(f => f.name === fnt);
    (model.texts = model.texts || []).push({role: 'text', text: l.noi_dung, font: fnt, weight: fo && !fo.variable ? 400 : 900, size: l.noi_dung.length > 24 ? 60 : 78, color: l.mau || '#FFFFFF',
      stroke: 10, strokeColor: '#000000', accent: th.accent || '#FFE14D', x: 50, y: {tren: 30, giua: 46, duoi: 62}[l.vi_tri] || 30, w: 90,
      start: +a.toFixed(2), dur: +(b - a).toFixed(2), anim: 'pop', animOut: 'fade', sfx: 'pop', shadow: true});
    return true;
  }
  // khoảng giây [a, b] của ý thêm chữ trên video dài T
  const khoangChu = (l, T) => { let a = +l.bat_dau || 0, b = +l.ket_thuc; if (a < 0) a = Math.max(0, T + a); if (!(b > a) || b > T) b = T; return [a, b]; };
  const coChu = (model, l, T) => { const [a, b] = khoangChu(l, T), w = chuan(l.noi_dung);
    return (model.texts || []).find(t => chuan(String(t.text || '').replace(/\*/g, '')).includes(w) && t.start < b - 0.05 && t.start + t.dur > a + 0.05); };
  /* c = {plan (bao_cao, che, che_file, che_loi, che_khong_thay), files (clip theo thứ tự gửi AI), doi (tên file gốc → file đã che), giongDung, voices, fonts,
         catThua (câu báo cắt đoạn thừa, '' = chưa cắt), sua (true: đang ở nút Sửa — "clip 2" là cảnh 2 trên timeline), truoc (bản trước khi sửa, để so)} */
  function apVaKiem(model, ghiChu, c) {
    c = c || {};
    const ds = docGhiChu(ghiChu), out = [], plan = c.plan || {}, bcAi = Array.isArray(plan.bao_cao) ? plan.bao_cao : [];
    if (!model || !ds.length) return out;
    const lay0 = layout(model), T = lay0 ? lay0.total : 0, texts = () => model.texts || [], mus = () => (model.audio || []).find(a => a.kind === 'music');
    const tenCua = i => { const f = (c.files || [])[i - 1]; if (!f) return ''; return (c.doi || {})[f.name] || f.name; };
    for (const {y, luat} of ds) {
      if (!luat.length) {   // ý máy chưa tự hiểu: lấy lời AI báo cho đúng ý đó (nhiều chữ trùng nhất), không thì nói thật
        const w = chuan(y).trim().split(' ').filter(x => x.length > 1);
        let tot = null, diem = 0;
        bcAi.forEach(b => { const v = chuan(b.yeu_cau + ' ' + (b.ghi_chu || '')); const d = w.filter(x => v.includes(' ' + x + ' ')).length / (w.length || 1); if (d > diem) { diem = d; tot = b; } });
        out.push(tot && diem >= 0.4
          ? {y, trang_thai: tot.trang_thai === 'chua_lam_duoc' ? 'chua_lam_duoc' : 'ai_lam', ghi_chu: (tot.trang_thai === 'chua_lam_duoc' ? '' : 'AI báo đã làm: ') + String(tot.ghi_chu || tot.yeu_cau || '').slice(0, 160)}
          : {y, trang_thai: 'ai_lam', ghi_chu: 'AI làm theo ý này; máy chưa tự kiểm được, bạn xem lại video giúp'});
        continue;
      }
      const loi = [], lam = [];
      for (const l of luat) {
        // nút Sửa chỉ sửa trên video đang có: đổi thứ tự cảnh, nối nguyên clip, đổi giọng / lời thoại phải dựng lại cả video
        if (c.sua && ['thu_tu', 'ghep', 'gioi_giong', 'loi_thoai', 'dich'].includes(l.loai)) {
          loi.push('nút Sửa chưa làm được việc này trên video đang có: ghi ý này vào ô ④ Yêu cầu / ghi chú rồi bấm Edit lại để dựng lại cả video'); continue;
        }
        switch (l.loai) {
          case 'mau_chu': {
            const ds2 = texts().filter(t => l.pham_vi === 'phu_de' ? t.role === 'caption' : true);
            if (!ds2.length) { loi.push('video không có chữ nào để đổi màu'); break; }
            ds2.forEach(t => {
              if (!laMau(t.color, l.mau)) t.color = l.mau;
              if (t.role === 'caption' && laMau(t.accent, l.mau)) t.accent = '#FFFFFF';   // chữ đang đọc vẫn nổi trên phụ đề cùng màu
              if (t.bg && /^#(?:f|e|d)|white|rgba?\(\s*2[0-5]\d/i.test(t.bg) && !/^#(?:1|0|2)/.test(l.mau)) t.bg = 'rgba(0,0,0,.6)';   // hộp nền sáng: chữ màu sáng đọc không được
            });
            const sai = ds2.filter(t => !laMau(t.color, l.mau)).length;
            if (sai) loi.push(`còn ${sai} chữ chưa đổi màu`); else lam.push(`${ds2.length} chữ màu ${l.ten}${l.pham_vi === 'phu_de' ? ' (phụ đề)' : ''}`);
            break;
          }
          case 'co_chu': {
            const ds2 = texts().filter(t => l.pham_vi === 'phu_de' ? t.role === 'caption' : t.role !== 'caption');
            if (!ds2.length) { loi.push(l.pham_vi === 'phu_de' ? 'video không có phụ đề' : 'video không có chữ nào'); break; }
            ds2.forEach(t => { t.size = Math.round((+t.size || 70) * l.k); });
            lam.push(`${l.k > 1 ? 'tăng' : 'giảm'} cỡ ${ds2.length} ${l.pham_vi === 'phu_de' ? 'dòng phụ đề' : 'chữ'}`);
            break;
          }
          case 'nhac': {
            const m = mus();
            if (l.muc === 'tat') { if (m) { model.audio = model.audio.filter(a => a.kind !== 'music'); delete model.beats; delete model.bpm; } lam.push('không nhạc nền'); break; }
            if (!m) { loi.push(l.muc === 'co' ? 'chưa lấy được bài nhạc (kho nhạc trống?), bạn chọn nhạc ở mục Âm thanh' : 'video không có nhạc nền'); break; }
            const v = {nho: 0.06, to: 0.4, vua: 0.15}[l.muc];
            if (v != null && ((l.muc === 'nho' && !(m.volume <= 0.08)) || (l.muc === 'to' && !(m.volume >= 0.35)) || l.muc === 'vua')) m.volume = v;
            lam.push(l.muc === 'co' ? 'có nhạc nền' : `nhạc nền âm lượng ${Math.round(m.volume * 100)}%`);
            break;
          }
          case 'them_chu': {
            const L2 = layout(model), T2 = L2 ? L2.total : T;
            if (!coChu(model, l, T2)) themChuVao(model, l, c.fonts);
            const t = coChu(model, l, T2);
            if (t && l.mau && !laMau(t.color, l.mau)) t.color = l.mau;
            if (t) lam.push(`có chữ "${l.noi_dung}" ${tg(t.start)}–${tg(t.start + t.dur)}`); else loi.push('video quá ngắn để thêm chữ');
            break;
          }
          case 'bo_dau_clip': case 'bo_cuoi_clip': case 'bo_clip': {
            if (c.sua) {   // nút Sửa: đã cắt theo cảnh trên timeline lúc bấm (vaoSua → catDoan); cảnh không có thì báo
              const n = ((c.layoutTruoc || {}).clips || []).length;
              const k = c.layoutTruoc && c.layoutTruoc.clips[l.clip - 1];
              if (c.layoutTruoc && !k) loi.push(`video đang có ${n} cảnh, không có cảnh ${l.clip}`);
              else if (l.loai !== 'bo_clip' && k && k.len <= l.giay + 0.05) lam.push(`cảnh ${l.clip} chỉ dài ${tg(k.len)} nên bỏ cả cảnh`);
              else lam.push(l.loai === 'bo_clip' ? `bỏ cảnh ${l.clip}` : `bỏ ${tg(l.giay)} ${l.loai === 'bo_dau_clip' ? 'đầu' : 'cuối'} cảnh ${l.clip}`);
              break;
            }
            const ten = tenCua(l.clip), f = (c.files || [])[l.clip - 1];
            if (!ten || !f) { loi.push(`không có clip ${l.clip} trong ${(c.files || []).length} clip đã chọn`); break; }
            if (f.kind !== 'video') { loi.push(`clip ${l.clip} là ảnh, không có giây để cắt`); break; }
            const cl = (model.clips || []).filter(x => x.file === ten), d = +f.duration || 0;
            const sai = l.loai === 'bo_dau_clip' ? cl.filter(x => (+x.in || 0) < l.giay - 0.05) : l.loai === 'bo_cuoi_clip' ? cl.filter(x => (+x.out || d) > d - l.giay + 0.05) : cl;
            if (sai.length) loi.push(l.loai === 'bo_clip' ? `clip ${l.clip} vẫn còn trên video` : `clip ${l.clip} vẫn còn đoạn ${l.loai === 'bo_dau_clip' ? 'đầu' : 'cuối'}`);
            else lam.push(l.loai === 'bo_clip' ? `đã bỏ clip ${l.clip}` : `clip ${l.clip} bỏ ${tg(l.giay)} ${l.loai === 'bo_dau_clip' ? 'đầu' : 'cuối'}`);
            break;
          }
          case 'bo_doan': lam.push(`bỏ ${tg(l.giay)} ${l.dau}`); break;
          case 'do_dai': {
            const L2 = layout(model), dai = L2 ? L2.total : 0;
            if (dai && Math.abs(dai - l.giay) > l.giay * 0.05) loi.push(`video dài ${tg(dai)}, lệnh là ${tg(l.giay)}${dai < l.giay ? ' (clip gốc không đủ dài, máy không lặp cảnh cho đủ)' : ''}`);
            else lam.push(`dài ${tg(dai || l.giay)}`);
            break;
          }
          case 'khung': if ((model.khung || '9:16') === l.khung) lam.push('khung ' + l.khung); else loi.push('khung vẫn là ' + (model.khung || '9:16')); break;
          case 'zoom': {
            const cl = model.clips || [];
            cl.forEach((x, i) => { if (x.punches && x.punches.length) x.punches = []; if (x.type === 'image' && x.kenburns !== false) x.kenburns = false;
              if (Array.isArray(x.fx)) x.fx = x.fx.filter(f => !ZOOM_FX.includes(f)); if (i && ZOOM_TR.includes(x.transition)) x.transition = 'none'; });
            lam.push('không zoom'); break;
          }
          case 'hieu_ung': (model.clips || []).forEach(x => { if (Array.isArray(x.fx)) x.fx = []; }); lam.push('không hiệu ứng cảnh'); break;
          case 'tieng_hieu_ung': model.transitionSfx = false; texts().forEach(t => { if (t.sfx) t.sfx = ''; }); lam.push('không tiếng hiệu ứng'); break;
          case 'chu': {
            const bo = t => CHU_MAY.includes(t.role) || (!l.giuPhuDe && t.role === 'caption');
            const n = texts().filter(bo).length; if (n) model.texts = texts().filter(t => !bo(t));
            lam.push(l.giuPhuDe ? 'không chèn chữ (giữ phụ đề)' : 'không chèn chữ'); break;
          }
          case 'phu_de': {
            const n = texts().filter(t => t.role === 'caption').length;
            if (!l.bat) { if (n) model.texts = texts().filter(t => t.role !== 'caption'); lam.push('không phụ đề'); }
            else if (n) lam.push(`có phụ đề (${n} dòng)`); else loi.push('video không có lời nói để làm phụ đề');
            break;
          }
          case 'toc_do': if (+plan.toc_do > 0 && Math.abs(+plan.toc_do - 1) > 0.04) lam.push(plan.toc_do > 1 ? 'hình chạy nhanh hơn' : 'hình chạy chậm hơn'); else loi.push('chưa đổi được tốc độ hình'); break;
          case 'loi_thoai': {
            const coGiong = (model.audio || []).some(a => a.kind === 'voice');
            if (l.v === 'co' && !coGiong) loi.push('chưa có giọng đọc AI (AI chưa viết lời đọc)');
            else if (l.v !== 'co' && coGiong) loi.push('vẫn còn giọng đọc AI');
            else lam.push({goc: 'giữ tiếng gốc', co: 'có giọng đọc AI', khong: 'không lời thoại, chỉ chữ + nhạc'}[l.v]);
            break;
          }
          case 'gioi_giong': {
            const coGiong = (model.audio || []).some(a => a.kind === 'voice'), v = ((c.voices || {}).giong || []).find(x => x.id === c.giongDung), gioi = gioiCua(c.voices, c.giongDung);
            if (!coGiong) loi.push('video không có giọng đọc AI');
            else if (gioi && gioi !== l.v) loi.push(`giọng đang dùng là giọng ${gioi === 'nam' ? 'nam' : 'nữ'}`);
            else lam.push(`giọng ${l.v === 'nam' ? 'nam' : 'nữ'}${v && v.ten ? ' (' + v.ten + ')' : ''}`);
            break;
          }
          case 'thu_tu': lam.push({goc: 'giữ đúng thứ tự clip bạn chọn', ten_tang: 'xếp clip theo tên file từ nhỏ đến lớn', ten_giam: 'xếp clip theo tên file từ lớn đến nhỏ'}[l.v]); break;
          case 'ghep': lam.push('nối trọn từng clip'); break;
          case 'cat_thua': if (c.catThua) lam.push(String(c.catThua).slice(0, 120)); else loi.push('chưa cắt được đoạn thừa (clip không có lời nói?)'); break;
          case 'che': {
            const da = Object.keys(plan.che_file || {}).length;
            if (da) lam.push(`đã che trong ${da} clip`); else loi.push(c.cheKhongCo ? c.cheKhongCo : plan.che_loi ? 'chưa che được: ' + plan.che_loi : plan.che_khong_thay ? 'không thấy: ' + plan.che_khong_thay : c.ten === 'Trợ lý AI' ? 'Trợ Lý AI Edit chưa che được, dùng 🔥 AI Claude edit' : 'không thấy thứ cần che trong các clip');
            break;
          }
          case 'dich': {   // c.dich = kết quả bước dịch + lồng tiếng của Studio: {so, tu, giong, khongRo: [...], tran: [...], che, loi, loiGiong}
            const d = c.dich;
            if (!d) { loi.push(`chưa dịch được ${l.ten || 'tiếng nước ngoài'} sang tiếng Việt ở chế độ này`); break; }
            if (d.loi) { loi.push('chưa dịch được: ' + d.loi); break; }
            const coGiong = (model.audio || []).some(a => a.kind === 'voice' && /^long-tieng-/.test(a.file || '')), coPd = texts().some(t => t.role === 'caption' && t.dich);
            if (!d.so) { loi.push('không nghe được câu nói nào rõ để dịch'); break; }
            lam.push(`dịch ${d.so} câu ${d.tuTen || l.ten || ''}`.trim() + ' sang tiếng Việt' + (coPd ? ', có phụ đề tiếng Việt' : '') + (coGiong ? ', giọng AI đọc khớp giờ từng câu, tiếng gốc vặn nhỏ' : '') +
              (d.che ? `, che ${d.che} dải chữ in sẵn` : ''));
            if (d.giong && !coGiong) loi.push('chưa lồng được giọng AI' + (d.loiGiong ? ': ' + d.loiGiong : ''));
            if ((d.khongRo || []).length) (d.khongRo.length > d.so * 0.3 ? loi : lam).push(`${d.khongRo.length} câu nghe không rõ nên chưa dịch: ${d.khongRo.slice(0, 3).join(' · ')}`);
            if ((d.tran || []).length) lam.push(`${d.tran.length} câu tiếng Việt dài hơn câu gốc (đã đọc nhanh tối đa 1,3 lần): ${d.tran.slice(0, 3).join(' · ')}`);
            break;
          }
        }
      }
      out.push(loi.length ? {y, trang_thai: lam.length ? 'mot_phan' : 'chua_lam_duoc', ghi_chu: [...lam, ...loi.map(x => '⚠ ' + x)].join(' · ')} : {y, trang_thai: 'da_lam', ghi_chu: lam.join(' · ')});
    }
    return out;
  }

  // ---- 5b. 🌐🗣 dịch + lồng tiếng (ghi chú "dịch tiếng Trung sang tiếng Việt + giọng đọc AI", chủ shop 29/11/2026) ----
  /* lời nói nghe được (từng từ {t0, t1, text}) → câu để dịch + lồng tiếng: ngắt ở dấu hết câu, chỗ lặng ≥ 0,6 giây hoặc câu dài quá 7 giây;
     chữ Trung / Nhật / Hàn không có dấu cách giữa chữ nên nối liền */
  const CJK = /[぀-ヿ㐀-鿿가-힯]/;
  function gomCau(words) {
    const ra = []; let cur = null;
    (words || []).forEach(w => {
      const t = String(w.text || '').trim(); if (!t) return;
      if (cur && (w.t0 - cur.t1 >= 0.6 || w.t1 - cur.t0 > 7)) { ra.push(cur); cur = null; }
      if (!cur) cur = {t0: +w.t0, t1: +w.t1, text: t};
      else { cur.text += (CJK.test(t[0]) && CJK.test(cur.text.slice(-1)) ? '' : ' ') + t; cur.t1 = +w.t1; }
      if (/[。！？!?…]$|[^.]\.$/.test(t)) { ra.push(cur); cur = null; }
    });
    if (cur) ra.push(cur);
    return ra.filter(c => c.t1 - c.t0 >= 0.25 && c.text.replace(/[\s.,!?。！？，、…]/g, '')).map(c => ({t0: +c.t0.toFixed(2), t1: +c.t1.toFixed(2), text: c.text.trim()}));
  }
  /* câu theo giây clip gốc [{i, file, t0, t1, vi, gioi}] → giây trên video đã dựng (clip có thể bị cắt, đổi chỗ, lặp, đổi tốc độ):
     đoạn clip nào trên timeline chứa giây gốc của câu thì đặt câu vào đó (cảnh lặp thì câu đọc lại) */
  function cauTrenVideo(model, cau) {
    const L = layout(model); if (!L) return [];
    const ra = [];
    L.clips.forEach((k, ci) => {
      if (k.type !== 'video') return;
      const sp = +k.speed || 1, a = +k.in || 0, b = k.out != null ? +k.out : a + k.len * sp;
      (cau || []).filter(x => x.file === k.file && x.t1 > a + 0.05 && x.t0 < b - 0.05).forEach(x => {
        const t0 = k.start + (Math.max(x.t0, a) - a) / sp, t1 = k.start + (Math.min(x.t1, b) - a) / sp;
        if (t1 - t0 >= 0.25) ra.push({i: x.i, vi: x.vi, gioi: x.gioi || '', t0: +t0.toFixed(2), t1: +t1.toFixed(2), canh: ci});
      });
    });
    return ra.sort((p, q) => p.t0 - q.t0);
  }

  // ---- 6. báo khách (Studio): từng ý + trạng thái ----
  const ICON = {da_lam: '✅', mot_phan: '◐', chua_lam_duoc: '⚠', ai_lam: '🤖'};
  function baoHtml(ds, esc) {
    if (!ds || !ds.length) return '';
    esc = esc || (s => String(s).replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[ch]));
    const n = ds.filter(x => x.trang_thai === 'da_lam').length, thieu = ds.filter(x => x.trang_thai === 'chua_lam_duoc' || x.trang_thai === 'mot_phan').length;
    return `<div class="field gc-bao"><label>📝 Ghi chú của bạn <span class="yc-uu">Lệnh số 1</span> <small>${n}/${ds.length} ý máy đã kiểm là làm xong${thieu ? ` · ${thieu} ý chưa làm đủ` : ''}</small></label><div class="chlog">` +
      ds.map(x => `<div class="yc-dong gc-${x.trang_thai}">${ICON[x.trang_thai] || '•'} <b>${esc(cap1(x.y))}</b>${x.ghi_chu ? ' — ' + esc(x.ghi_chu) : ''}</div>`).join('') + '</div></div>';
  }

  return {tach, hieu, docGhiChu, vaoBang, vaoLive, vaoKeHoach, vaoSua, apVaKiem, baoHtml, gomCau, cauTrenVideo, MAU};
});
