/* Tự viết nội dung (không cần mạng): hook, kịch bản lời đọc, lợi ích, caption, hashtag.
   Dùng chung cho Studio và lệnh tao-video. Bản AI (Claude) nằm trong tao-video.mjs. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NoiDung = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // ---- đọc số tiếng Việt ----
  const SO = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  function ba(n, full) { // 0..999
    const tr = Math.floor(n / 100), ch = Math.floor(n % 100 / 10), dv = n % 10, out = [];
    if (tr || full) out.push(SO[tr] + ' trăm');
    if (ch > 1) out.push(SO[ch] + ' mươi');
    else if (ch === 1) out.push('mười');
    else if (dv && (tr || full)) out.push('lẻ');
    if (dv) out.push(dv === 1 && ch > 1 ? 'mốt' : dv === 5 && ch ? 'lăm' : dv === 4 && ch > 1 ? 'tư' : SO[dv]);
    return out.join(' ');
  }
  function docSo(n) {
    n = Math.round(n);
    if (!n) return 'không';
    const groups = [], units = ['', ' nghìn', ' triệu', ' tỷ'], out = [];
    while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
    // lower groups read in full ("một triệu không trăm năm mươi nghìn")
    for (let i = groups.length - 1; i >= 0; i--) if (groups[i]) out.push(ba(groups[i], i < groups.length - 1) + units[i]);
    return out.join(' ');
  }
  function giaSo(s) {
    const t = String(s || '').toLowerCase().replace(/\s/g, '');
    const m = t.match(/([\d.,]+)(k|nghìn|ngàn|tr|triệu|m)?/); if (!m) return 0;
    let num = m[2] ? parseFloat(m[1].replace(',', '.')) : parseInt(m[1].replace(/[.,]/g, ''));
    if (m[2] === 'k' || m[2] === 'nghìn' || m[2] === 'ngàn') num *= 1000;
    if (m[2] === 'tr' || m[2] === 'triệu' || m[2] === 'm') num *= 1e6;
    return Math.round(num);
  }
  const giaChu = s => { const n = giaSo(s); return n ? docSo(n) + ' đồng' : ''; };
  // số lẻ trong câu ("40 phút", "8 tiếng") -> chữ, để giọng AI đọc đúng
  // only standalone numbers: model names like "X1" stay as written
  const soThanhChu = txt => String(txt).replace(/(^|[\s(])(\d+(?:[.,]\d+)?)(?=[\s,.!?)%]|$)/g, (_, pre, x) => pre + docSo(parseFloat(x.replace(',', '.'))));

  const bo = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const tag = s => '#' + bo(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  const pick = (arr, seed, k = 0) => arr[Math.abs(seed + k * 7) % arr.length];

  // ---- dữ liệu theo ngành ----
  const NGANH = {
    'my-pham': { dau: ['da xỉn màu, lỗ chân lông to', 'son nhanh trôi, lem màu', 'da khô bong tróc mỗi sáng'], loiIch: ['Thấm nhanh, không bết dính', 'Lên màu chuẩn, giữ lâu', 'Thành phần lành tính'], tag: ['#lamdep', '#skincare', '#myphamchinhhang', '#reviewmypham'] },
    'thoi-trang': { dau: ['mặc gì cũng thấy lùn và mập', 'tủ đồ đầy mà vẫn không có gì mặc', 'đồ mua online mặc lên khác ảnh'], loiIch: ['Chất vải mát, không nhăn', 'Form chuẩn, tôn dáng', 'Phối được nhiều kiểu'], tag: ['#thoitrang', '#outfit', '#phoido', '#ootd'] },
    'do-an': { dau: ['đói bụng mà lười nấu', 'tìm món ngon gần đây', 'chán cơm nhà'], loiIch: ['Nóng hổi, đậm vị', 'Nguyên liệu tươi mỗi ngày', 'Giá sinh viên'], tag: ['#monngon', '#anngon', '#reviewdoan', '#foodtiktok'] },
    'gia-dung': { dau: ['nhà cửa bụi bặm mà lười dọn', 'bếp chật, đồ đạc lộn xộn', 'làm việc nhà mất cả buổi'], loiIch: ['Dùng siêu dễ, một tay là xong', 'Tiết kiệm thời gian', 'Bền, bảo hành rõ ràng'], tag: ['#giadung', '#nhacua', '#meodangnha', '#dogiadungthongminh'] },
    'cong-nghe': { dau: ['điện thoại hết pin giữa đường', 'tai nghe đắt mà nghe chán', 'bàn làm việc rối dây'], loiIch: ['Pin trâu, sạc nhanh', 'Âm thanh rõ, chống ồn', 'Thiết kế gọn, sang'], tag: ['#congnghe', '#phukien', '#review', '#techtok'] },
    'me-be': { dau: ['bé quấy khóc không chịu ngủ', 'mẹ bỉm bận rộn cả ngày', 'chọn đồ cho bé sợ không an toàn'], loiIch: ['Chất liệu an toàn cho bé', 'Mẹ dùng nhàn hơn hẳn', 'Mềm mại, dễ vệ sinh'], tag: ['#mebe', '#mebim', '#dochobe', '#nuoicon'] },
    'suc-khoe': { dau: ['hay mệt mỏi, thiếu năng lượng', 'ngủ không sâu giấc', 'ăn uống thất thường'], loiIch: ['Thành phần rõ nguồn gốc', 'Dễ dùng mỗi ngày', 'Hỗ trợ cơ thể khỏe hơn'], tag: ['#suckhoe', '#songkhoe', '#healthy'] },
    'bat-dong-san': { dau: ['tìm nhà mãi chưa ưng', 'muốn an cư gần trung tâm', 'sợ mua nhà pháp lý không rõ'], loiIch: ['Pháp lý rõ ràng', 'Vị trí thuận tiện', 'Tiện ích đầy đủ'], tag: ['#batdongsan', '#nhadep', '#canho', '#muanha'] },
    'du-lich': { dau: ['muốn đi chơi mà ngại lên lịch trình', 'cuối tuần không biết đi đâu', 'sợ đi du lịch bị chặt chém'], loiIch: ['View đẹp, chill hết nấc', 'Giá hợp lý', 'Gần, đi cuối tuần được'], tag: ['#dulich', '#travel', '#checkin', '#reviewdulich'] },
    'giao-duc': { dau: ['học mãi không vào', 'tiếng Anh mất gốc', 'không biết bắt đầu từ đâu'], loiIch: ['Lộ trình rõ ràng', 'Học mỗi ngày mười lăm phút', 'Có người kèm sát'], tag: ['#hoctap', '#hoctienganh', '#kienthuc', '#learnontiktok'] },
    'xe': { dau: ['xe cũ trông xuống cấp', 'đi xe tốn xăng', 'muốn độ xe mà sợ tốn kém'], loiIch: ['Lên đời xe nhanh gọn', 'Tiết kiệm chi phí', 'Bảo hành uy tín'], tag: ['#xe', '#doxe', '#otoxemay', '#carlover'] },
    'rieng-xe-dap': { dau: ['đang chọn xe cho nhu cầu của mình', 'muốn xem kỹ các bộ phận của xe'], loiIch: ['Xem tổng thể và cận cảnh', 'Nhận biết từng bộ phận'], tag: ['#xedap', '#reviewxedap', '#phutungxedap'] },
    'noi-that': { dau: ['phòng nhỏ mà bừa bộn', 'nhà trông thiếu sức sống', 'muốn decor mà ngại tốn tiền'], loiIch: ['Gọn gàng, tiết kiệm diện tích', 'Đẹp như ảnh mẫu', 'Lắp đặt dễ dàng'], tag: ['#noithat', '#decor', '#nhadep', '#trangtrinha'] },
    'spa': { dau: ['căng thẳng sau giờ làm', 'tóc khô xơ, móng xấu', 'da mặt mệt mỏi'], loiIch: ['Thư giãn tuyệt đối', 'Kỹ thuật viên tay nghề cao', 'Không gian sạch, riêng tư'], tag: ['#spa', '#lamdep', '#nail', '#thugian'] },
    'cafe': { dau: ['tìm quán cà phê để làm việc', 'cuối tuần muốn chill', 'thèm một ly ngon đúng gu'], loiIch: ['Đồ uống ngon, giá mềm', 'Góc sống ảo cực xinh', 'Yên tĩnh, wifi mạnh'], tag: ['#cafe', '#quancafe', '#chill', '#checkin'] },
    'trang-suc': { dau: ['không biết tặng quà gì', 'trang sức đeo mau đen', 'muốn một món thật đặc biệt'], loiIch: ['Sáng bóng, không xỉn màu', 'Thiết kế tinh tế', 'Có giấy kiểm định'], tag: ['#trangsuc', '#quatang', '#phukien', '#bac925'] },
    'thu-cung': { dau: ['boss kén ăn', 'lông rụng khắp nhà', 'thú cưng buồn chán khi ở nhà'], loiIch: ['Boss mê ngay lần đầu', 'An toàn cho thú cưng', 'Sen nhàn hơn hẳn'], tag: ['#thucung', '#meow', '#cuncon', '#petlover'] },
    // chưa rõ ngành: câu chung, không nhắc bếp / nhà cửa (trước đây rơi về gia dụng)
    'chung': { dau: ['mua online về không giống ảnh', 'tốn tiền mà dùng không ưng', 'tìm mãi chưa được món ưng ý'], loiIch: ['Chất lượng đúng như mô tả', 'Giá hợp lý, đáng tiền', 'Shop tư vấn nhiệt tình, giao nhanh'], tag: ['#review', '#sanphamhot', '#muasam', '#dealhot'] }
  };
  const KIEU_TAG = { 'review-san-pham': ['#review', '#unbox'], 'affiliate': ['#tiktokshop', '#muataitiktok', '#dealhot'], 'vlog': ['#vlog', '#dailyvlog'], 'chuyen-gia': ['#kienthuc', '#chiase'], 'top-n': ['#top', '#meohay'], 'truoc-sau': ['#truocsau', '#bienhinh'], 'live-cut': ['#livestream', '#deal'], 'pov-ke-chuyen': ['#pov', '#story'], 'slideshow-anh': ['#sanphammoi'], 'tvc-15s': ['#thuonghieu'], 'hau-truong': ['#hautruong', '#behindthescenes'], 'feedback-khach': ['#feedback', '#khachhang'], 'khuyen-mai': ['#sale', '#khuyenmai', '#flashsale'] };

  // Hook theo kiểu video. {sp} sản phẩm, {dau} nỗi đau, {li} lợi ích 1, {gia} giá, {so} số lợi ích
  const HOOK = {
    'affiliate': ['Ai còn khổ vì {dau} thì xem ngay', 'Món này cứu mình khỏi {dau}', 'Đừng mua {sp} trước khi xem video này'],
    'review-san-pham': ['Thử {sp} xem có đáng tiền không', 'Review thật {sp}: không quảng cáo', '{sp} giá {gia} mà làm được vậy sao'],
    'vlog': ['Một ngày của mình cùng {sp}', 'Theo mình một ngày nhé', 'Cuối tuần chill cùng {sp}'],
    'chuyen-gia': ['Sai lầm khiến bạn {dau}', 'Bí quyết ít ai nói về {sp}', 'Ba điều cần biết trước khi chọn {sp}'],
    'top-n': ['{so} lý do nên có {sp}', 'Top {so} điều ở {sp} khiến mình mê', '{so} mẹo hay với {sp}, số cuối bất ngờ'],
    'truoc-sau': ['Trước và sau khi dùng {sp}', 'Khác biệt không tưởng sau một lần dùng', 'Chờ đến cuối để thấy kết quả'],
    'live-cut': ['Live hôm qua chốt đơn không kịp', 'Deal sốc trên live: {sp} chỉ {gia}', 'Lỡ live hôm qua thì xem lại nè'],
    'pov-ke-chuyen': ['POV: bạn {dau}', 'POV: lần đầu dùng {sp}', 'Câu chuyện thật về {sp}'],
    'slideshow-anh': ['Bộ sưu tập mới: {sp}', '{sp} về hàng rồi nè', 'Mẫu mới đẹp xỉu: {sp}'],
    'tvc-15s': ['{sp}. Khác biệt từ cái chạm đầu tiên', 'Đẳng cấp mới: {sp}', '{sp}. Dành cho người tinh tế'],
    'hau-truong': ['Để làm ra {sp} mất bao lâu?', 'Hậu trường làm ra {sp}', 'Quy trình làm {sp} từ A đến Z'],
    'feedback-khach': ['Khách nói gì về {sp}?', 'Hàng trăm khách đã quay lại vì {sp}', 'Feedback thật của khách về {sp}'],
    'khuyen-mai': ['Sale sốc: {sp} chỉ còn {gia}', 'Chỉ hôm nay: {sp} giá {gia}', 'Giảm sâu chưa từng có cho {sp}']
  };
  const CTA = {
    cart: ['Bấm giỏ hàng góc trái để đặt ngay nhé.', 'Link ở giỏ hàng, số lượng có hạn nha.', 'Đặt ngay ở giỏ hàng bên dưới.'],
    booking: ['Inbox ngay để đặt lịch nhé.', 'Nhắn tin cho shop để được tư vấn nha.'],
    follow: ['Follow để xem thêm video hay nhé.', 'Lưu lại và follow để không bỏ lỡ nha.']
  };
  const CART = ['affiliate', 'review-san-pham', 'khuyen-mai', 'slideshow-anh', 'truoc-sau', 'feedback-khach', 'live-cut'];
  const BOOK = ['spa', 'cafe', 'du-lich', 'giao-duc', 'bat-dong-san'];

  // more CTA wording so 🎲 rarely repeats
  CTA.cart.push('Giỏ hàng ngay góc trái, bấm vào xem nha.', 'Bấm giỏ hàng chốt liền kẻo hết.', 'Còn hàng ở giỏ hàng, nhanh tay nhé.', 'Ưng thì bấm giỏ hàng, shop gửi liền.', 'Đặt ở giỏ hàng, có hàng giao ngay.');
  CTA.booking.push('Đặt lịch sớm để có chỗ đẹp nhé.', 'Inbox shop để giữ chỗ nha.', 'Nhắn tin ngay, shop tư vấn tận tình.', 'Gọi hoặc nhắn tin để đặt trước nhé.');
  CTA.follow.push('Thấy hay thì follow mình nha.', 'Lưu video lại để dùng khi cần nhé.', 'Chia sẻ cho người cần nhé.', 'Follow để nhận thêm mẹo hay mỗi ngày.', 'Thả tim nếu thấy hữu ích nha.');

  // ---- kho hook 100 câu/ngành + kịch bản (kho-hook-1..4.js) ----
  const NHOM = { 'bi-mat': 'Bí mật', 'canh-bao': 'Cảnh báo', 'cau-hoi': 'Câu hỏi', 'con-so': 'Con số', 'ke-chuyen': 'Kể chuyện' };
  const HOOK_XE_DAP = {
    'cau-hoi': ['Bạn muốn xem kỹ chi tiết nào trên chiếc xe này?', 'Chiếc xe này có những bộ phận gì?'],
    'ke-chuyen': ['Cùng xem chiếc xe này từ tổng thể đến cận cảnh.', 'Mình quay gần từng chi tiết để bạn dễ xem.'],
  };
  let KHO_CACHE = null;
  function kho() {
    if (KHO_CACHE) return KHO_CACHE;
    if (typeof module === 'object' && module.exports) KHO_CACHE = Object.assign({}, require('./kho-hook-1.js'), require('./kho-hook-2.js'), require('./kho-hook-3.js'), require('./kho-hook-4.js'));
    else KHO_CACHE = (typeof self !== 'undefined' && self.KHO_HOOK) || {};
    const kbXeDap = {
      'cau-hoi': [['Đây là {sp}.', 'Hãy xem tổng thể, rồi nhìn gần từng bộ phận.']],
      'ke-chuyen': [['Đây là {sp}.', 'Mình lần lượt quay tổng thể và các góc cận của xe.']],
    };
    KHO_CACHE = { ...KHO_CACHE, 'rieng-xe-dap': { hook: HOOK_XE_DAP, kb: kbXeDap } };
    return KHO_CACHE;
  }
  // thân bài chung cho từng nhóm hook, trộn với kịch bản riêng của ngành
  const THAN = {
    'bi-mat': [['Mình cũng mới biết gần đây thôi.', 'Câu trả lời là {sp}.', '{li1}.', '{li2}.'], ['Nói nhỏ nè, bí quyết nằm ở {sp}.', '{li1}, {li2}.', 'Biết sớm thì đỡ tốn bao nhiêu tiền.'], ['Không cầu kỳ đâu, chỉ cần {sp}.', 'Điểm mình thích nhất là {li1}.', 'Chưa hết, {li2}.']],
    'canh-bao': [['Nếu bạn đang {dau} thì nghe kỹ nhé.', 'Đổi sang {sp} là khác liền.', '{li1}.', '{li2}.'], ['Mình đã trả giá cho sai lầm này rồi.', 'Giờ mình chỉ tin {sp}.', '{li1}, {li2}.'], ['Đừng để {dau} thêm ngày nào nữa.', 'Thử {sp} đi.', '{li1}.', 'Đặc biệt, {li2}.']],
    'cau-hoi': [['Để mình trả lời luôn: {sp}.', '{li1}.', '{li2}.'], ['Xem đến cuối nha.', 'Mình thử {sp} và bất ngờ thật sự.', '{li1}, {li2}.'], ['Comment đáp án của bạn trước nhé.', 'Còn của mình là {sp}.', 'Vì {li1}, lại còn {li2}.']],
    'con-so': [['Nghe thì khó tin nhưng {sp} làm được.', '{li1}.', '{li2}.'], ['Mình đã kiểm chứng với {sp}.', 'Thứ nhất, {li1}.', 'Thứ hai, {li2}.'], ['Con số này đến từ {sp}.', '{li1}, {li2}.', 'Tính ra quá hời.']],
    'ke-chuyen': [['Chuyện là mình từng {dau}.', 'Một người bạn giới thiệu {sp}.', '{li1}.', 'Bất ngờ hơn, {li2}.'], ['Kể nhanh cho bạn nghe nè.', 'Từ ngày có {sp}, mọi thứ khác hẳn.', '{li1}, {li2}.'], ['Lúc đầu mình cũng nghi ngờ lắm.', 'Nhưng dùng {sp} rồi mới thấy.', '{li1}.', 'Mà {li2} nữa.']]
  };
  const NOI = ['Ngoài ra, {li}.', 'Chưa hết, {li}.', 'Thêm điểm cộng: {li}.', 'Mình cũng thích ở chỗ {li}.', 'Một điều nữa là {li}.', 'Bonus thêm: {li}.'];
  const GIA = ['{cu}nay chỉ còn {moi}.', '{cu}hôm nay chỉ {moi} thôi.', 'Giá {moi}, quá hợp lý luôn.', '{cu}giờ còn có {moi}.', 'Chỉ {moi}, rẻ hơn bạn nghĩ.'];
  const CAP = ['{hook} {ben}{gia}. {cta}', '{hook} ✨ {ben}{gia}. {cta}', '🔥 {hook} {ben}{gia}. {cta}', '{hook} 👉 {ben}{gia}. {cta}', '{hook} 💯 {ben}{gia}. {cta}'];

  // seeded random: same seed → same text, next seed → really different
  function rng(seed) { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const any = (r, arr) => arr[Math.floor(r() * arr.length)];

  /* Danh sách 100 hook của một ngành: [{nhom, text}]. Ngành trống / ngành riêng của shop → kho chung (không rơi về gia dụng) */
  function dsHook(nganh) {
    const K = kho()[nganh] || kho()['chung']; if (!K) return [];
    return Object.keys(K.hook).flatMap(n => K.hook[n].map(text => ({ nhom: n, text })));
  }
  /* ngành dùng để viết: ngành khách chọn; trống / lạ → đoán từ tên sản phẩm, không ra thì 'chung'.
     'gia-dung' nhiều chỗ gọi đặt làm mặc định: tên sản phẩm rõ ngành khác thì theo sản phẩm (quần tây không ra hook bếp) */
  function nganhViet(nganh, text) {
    const d = text ? doanNganh(text) : '';
    if (NGANH[nganh] && nganh !== 'chung' && !(nganh === 'gia-dung' && d && d !== nganh)) return nganh;
    return d || 'chung';
  }
  function nhomCua(nganh, text) { const h = dsHook(nganh).find(x => x.text === text); return h && h.nhom; }

  function fill(t, v) { return t.replace(/\{(\w+)\}/g, (_, k) => v[k] || ''); }
  const cap1 = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const low1 = s => s ? s.charAt(0).toLowerCase() + s.slice(1) : s;

  /* inp: {kieu, nganh, info:{shop, sanPham, giaCu, giaMoi, loiIch[]}, seed, hook?} -> nội dung
     hook: câu chọn sẵn từ kho (giữ nguyên, viết kịch bản khớp nhóm của nó) */
  function viet(inp) {
    const seed = inp.seed == null ? Math.floor(Math.random() * 100000) : inp.seed;
    const r = rng(seed + 1);
    const info = inp.info || {};
    const nganh = nganhViet(inp.nganh, info.sanPham || '');
    const N = NGANH[nganh];
    const K = kho()[nganh];
    const sp = info.sanPham || 'sản phẩm này';
    const loiIch = (info.loiIch && info.loiIch.filter(Boolean).length ? info.loiIch.filter(Boolean) : N.loiIch).slice(0, 4);
    const dau = any(r, N.dau);
    const v = { sp, dau, li: low1(loiIch[0]), gia: info.giaMoi || '', so: String(loiIch.length), li1: low1(loiIch[0] || ''), li2: low1(loiIch[1] || loiIch[0] || ''), li3: low1(loiIch[2] || '') };

    // hook: kho ngành (100 câu) là chính, đôi khi lấy câu theo kiểu video
    let hookT = inp.hook, nhom = inp.hook ? nhomCua(nganh, inp.hook) : null;
    if (!hookT) {
      const byKieu = (HOOK[inp.kieu] || HOOK.affiliate).filter(h => !/\{gia\}/.test(h) || info.giaMoi);
      if (K && (nganh === 'rieng-xe-dap' || r() < 0.8)) { const h = any(r, dsHook(nganh)); hookT = h.text; nhom = h.nhom; }
      else hookT = any(r, byKieu);
    }
    if (!nhom) nhom = inp.kieu === 'pov-ke-chuyen' ? 'ke-chuyen' : inp.kieu === 'top-n' ? 'con-so' : inp.kieu === 'chuyen-gia' ? 'canh-bao' : any(r, Object.keys(NHOM));
    const hook = cap1(fill(hookT, v));

    const ctaKind = CART.includes(inp.kieu) ? 'cart' : BOOK.includes(nganh) ? 'booking' : 'follow';
    const cta = any(r, CTA[ctaKind]);

    // thân bài: kịch bản riêng của ngành hoặc mẫu chung của nhóm
    const mauNganh = K?.kb?.[nhom] || [];
    const pool = nganh === 'rieng-xe-dap' && mauNganh.length ? mauNganh : [...mauNganh, ...(THAN[nhom] || [])];
    const body = any(r, pool);
    const s = [hook + (/[?!.…]$/.test(hook) ? '' : '.')];
    body.forEach(l => s.push(fill(l, v)));
    const used = body.join(' ');
    const lead = ['Thứ ba', 'Thứ tư'];
    loiIch.slice(2).forEach((b, i) => { if (!used.includes('{li' + (i + 3) + '}')) s.push(inp.kieu === 'top-n' ? `${lead[i]}, ${low1(b)}.` : fill(any(r, NOI), { li: low1(b) })); });
    if (info.giaMoi) s.push(fill(any(r, GIA), { cu: info.giaCu ? `Giá gốc ${giaChu(info.giaCu)}, ` : '', moi: giaChu(info.giaMoi) }));
    s.push(cta);
    const loiDoc = s.map(x => cap1(soThanhChu(x.trim()))).filter(Boolean).join('\n');

    const extra = [...N.tag.slice(3), ...(KIEU_TAG[inp.kieu] || []).slice(2), '#viral', '#trending', '#review', '#xuhuong2026'].filter(() => r() < 0.5);
    const hashtags = [...new Set([tag(sp), ...N.tag.slice(0, 3), ...(KIEU_TAG[inp.kieu] || []).slice(0, 2), ...extra.slice(0, 2), '#xuhuong', '#fyp'])];
    const benefits = loiIch.slice(0, 2).map((b, i) => i ? low1(b) : cap1(b)).join(', ');
    const caption = fill(any(r, CAP), { hook: hook + (/[?!.…]$/.test(hook) ? '' : '!'), ben: benefits, gia: info.giaMoi ? ', giá chỉ ' + info.giaMoi : '', cta }).trim();
    return { hook, nhom, nganh, loiIch, loiDoc, cta: ctaKind === 'cart' ? 'Bấm giỏ hàng 🛒' : ctaKind === 'booking' ? 'Inbox đặt lịch ngay' : 'Follow để xem thêm', caption, hashtags, tieuDe: `${sp}${info.shop ? ' | ' + info.shop : ''}`, seed, nguon: 'mau' };
  }

  /* 🤖 đoán ngành từ tên sản phẩm + điểm nổi bật (📝 Kịch bản AI ở trang chủ, chủ shop 19/11: "chỉ cần ghi sản phẩm vào, tự chọn ngành hàng cho đỡ rối").
     Từ khoá viết thường có dấu, khớp nguyên tiếng; từ khoá nhiều tiếng nặng hơn, ":n" = điểm riêng. Gõ không dấu chỉ khớp từ khoá từ 2 tiếng
     (1 tiếng bỏ dấu dễ nhầm: bàn / bán, tủ / từ, sơn / son). Không nhận ra → '' (AI tự nhận, mẫu ATD dùng ngành chung) */
  const DOAN = {
    'my-pham': 'mỹ phẩm:3|son môi:3|son kem|son|kem dưỡng|kem chống nắng|chống nắng|serum:3|toner:3|sữa rửa mặt:3|tẩy trang|mặt nạ|nước hoa:3|phấn phủ|phấn nước|cushion:3|mascara:3|kẻ mắt|trang điểm|dưỡng da|dưỡng ẩm|skincare:3|makeup:3|trị mụn|mụn|nám|tàn nhang|dầu gội|dầu xả|sữa tắm|dưỡng tóc|tinh chất|làm đẹp:2',
    'thoi-trang': 'thời trang:3|áo|quần|váy|đầm|giày|dép|sandal|túi xách|balo|ví da|thắt lưng|áo khoác|sơ mi|áo thun|quần jean|đồ bộ|đồ ngủ|vest|bikini|tất|vớ|khăn choàng|mũ lưỡi trai',
    'do-an': 'đồ ăn:3|ăn vặt:3|món ăn|bánh|kẹo|mứt|hạt điều|khô gà|khô bò|chả|nem|mì|bún|phở|cơm|cháo|lẩu|nước mắm|gia vị|tương ớt|trái cây|hoa quả|thịt|hải sản|tôm|cua|mực|cá|sữa chua|kem que|trà|đặc sản|bánh tráng|snack',
    'gia-dung': 'gia dụng:3|đồ gia dụng:3|nhà bếp|nồi|chảo|nồi chiên|nồi cơm|máy xay|máy ép|máy lọc|bếp từ|bếp ga|ấm đun|bình giữ nhiệt|hộp đựng|kệ|giá treo|móc treo|chổi|cây lau nhà|lau nhà|quạt|máy hút bụi|robot hút bụi|máy rửa bát|cốc|ly|chén|bát|dao|thớt|khăn lau|đồ dùng nhà',
    'cong-nghe': 'công nghệ:3|điện thoại|iphone:3|samsung|xiaomi|oppo|tai nghe|airpods|sạc|cáp sạc|củ sạc|pin dự phòng|loa bluetooth|loa|laptop|máy tính|chuột|bàn phím|màn hình|camera|webcam|đồng hồ thông minh|smartwatch|ốp lưng|cường lực|router|wifi|usb|thẻ nhớ|máy chiếu|flycam|tivi|phụ kiện điện thoại',
    'me-be': 'mẹ và bé:3|mẹ bé|bỉm|tã|sữa bột|bình sữa|núm ti|đồ chơi|xe đẩy|xe tập đi|em bé|trẻ sơ sinh|sơ sinh|mẹ bầu|bà bầu|cho bé|trẻ em|ăn dặm',
    'suc-khoe': 'sức khỏe:2|sức khoẻ:2|thực phẩm chức năng:4|tpcn:3|vitamin|collagen|canxi|omega|sâm|nhân sâm|yến|yến sào|đông trùng|men vi sinh|giảm cân|tăng cân|xương khớp|bổ gan|mật ong|tinh bột nghệ|máy đo huyết áp|máy massage|đai lưng|thảo dược',
    'bat-dong-san': 'bất động sản:4|nhà phố:3|bán nhà:3|nhà đất|lô đất:3|đất nền:3|căn hộ:3|chung cư:3|biệt thự:3|phòng trọ|mặt bằng|shophouse|sổ đỏ|sổ hồng|dự án nhà',
    'du-lich': 'du lịch:3|tour:3|khách sạn:3|homestay:3|resort:3|vé máy bay|villa|cắm trại|glamping|nghỉ dưỡng',
    'giao-duc': 'khóa học:3|khoá học:3|giáo dục|tiếng anh|ielts:3|toeic:3|lớp học|gia sư|sách|giáo trình|luyện thi|kỹ năng|đào tạo|coaching|học online',
    'xe': 'ô tô:3|oto:3|xe hơi|xe máy:3|xe điện|phụ tùng|lốp xe|lốp|nhớt|dầu nhớt|mũ bảo hiểm|dán phim|độ xe|camera hành trình|rửa xe|bảo dưỡng xe|vỏ xe|phụ kiện xe',
    'rieng-xe-dap': 'xe đạp:12|bicycle:12|xe đua đường trường:9|xe đạp địa hình:10|xe đạp trợ lực:10|xe gravel:10|xe mtb:10|cọc yên:7|yên xe đạp:10|phuộc xe đạp:10|tay đề xe đạp:10|củ đề:6|líp xe đạp:9|giò đĩa:6|ghi đông:6',
    'noi-that': 'nội thất:3|decor:3|trang trí|sofa:3|bàn ăn|bàn làm việc|bàn trà|ghế sofa|ghế ăn|tủ quần áo|tủ bếp|tủ giày|giường|nệm|rèm|thảm|gương:2|gương led:3|đèn trang trí|đèn led|đèn chùm|kệ tivi|sen tắm:3|vòi sen|vòi|lavabo|bồn cầu|bồn tắm|thiết bị vệ sinh:3|nhà tắm|gạch|sơn tường|giấy dán tường|tranh treo tường|tranh',
    'spa': 'spa:3|nail:3|làm móng|gội đầu|massage|salon|phun xăm|phun mày|triệt lông|nối mi|chăm sóc da|cắt tóc|uốn tóc|nhuộm tóc|làm tóc|thẩm mỹ viện|liệu trình',
    'cafe': 'quán cà phê:4|quán cafe:4|cafe:2|cà phê:2|coffee|trà sữa:3|nhà hàng:3|buffet:3|quán ăn:3|quán nhậu|đồ uống|quán',
    'trang-suc': 'trang sức:3|nhẫn|dây chuyền|bông tai|khuyên tai|vòng tay|lắc tay|lắc chân|bạc|vàng|kim cương|đá quý|ngọc|mặt dây chuyền|charm',
    'thu-cung': 'thú cưng:3|chó|mèo|cún|pet|boss|hạt cho mèo|hạt cho chó|pate|cát vệ sinh|chuồng|vòng cổ|đồ cho chó|đồ cho mèo'
  };
  let DOAN_DS = null;
  function doanNganh(text) {
    if (!DOAN_DS) DOAN_DS = Object.entries(DOAN).map(([id, s]) => [id, s.split('|').map(x => { const [kw, d] = x.split(':'), so = kw.split(' ').length; return { kw, bo: bo(kw).toLowerCase(), so, diem: +d || so }; })]);
    const t = ' ' + String(text || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ', tb = bo(t).toLowerCase();
    let tot = '', max = 0;
    for (const [id, ds] of DOAN_DS) {
      let diem = 0;
      for (const k of ds) if (t.includes(' ' + k.kw + ' ') || (k.so >= 2 && tb.includes(' ' + k.bo + ' '))) diem += k.diem;
      if (diem > max) { max = diem; tot = id; }
    }
    return tot;
  }

  return { viet, dsHook, NHOM, docSo, giaChu, giaSo, soThanhChu, NGANH, doanNganh, nganhViet };
});
