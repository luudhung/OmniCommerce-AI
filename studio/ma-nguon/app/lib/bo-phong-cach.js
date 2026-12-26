/* 🎨 Bộ phong cách cho ⚡ Edit tự động (chủ shop 18/11/2026: "mỗi video 1 lần làm nếu khách chọn tự động thì cho một phong cách khác nhau,
   để khách cảm nhận, còn tùy chỉnh thì với theo phong cách, sổ tay của khách").
   Mỗi lần Edit tự động máy bốc 1 bộ CHƯA dùng gần đây (nhớ NHO lần gần nhất), AI dựng đúng bộ đó (hook, kịch bản vẫn tự viết theo clip),
   rồi apBo() chốt các lựa chọn của bộ vào kế hoạch bằng mã. ⚙ AI edit tùy chỉnh không dùng file này.
   Dùng chung cho AI Claude edit (ai-edit.mjs) và ⚡ EDIT 2027 (AI chạy trên máy). Mọi mã trong bộ đều có trong danh mục của Studio
   (dung-video.js: FILTERS, TRANSITIONS, EFFECTS, SFX_PACKS, ANIM_IN; index.html: CAPTION_STYLES; phong-cach.json: tong_cam_xuc).
   Font: liệt kê vài font theo thứ tự ưu tiên, lấy font đầu tiên có trên máy. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BoPhongCach = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NHO = 4;
  const DS = [
    { id: 'tiktok-bung-no', ten: '🔥 TikTok bùng nổ', mo_ta: 'Nhịp cắt nhanh, chữ khối to đập xuống, màu rực, zoom theo nhịp như video viral.',
      tong: 'nang-dong', muc_hieu_ung: 'bung_no', font_tieu_de: ['Anton', 'Bungee', 'Bangers'], font_chu: ['Be Vietnam Pro', 'Montserrat'], mau_chu: '#FFFFFF', mau_nhan: '#FFE14D',
      hieu_ung_chu: 'dap-xuong', kieu_phu_de: ['Khối vàng', 'TikTok trắng'], bo_loc: 'vivid', cuong_do_loc: 80, chuyen_canh: ['whip', 'glitch', 'zoom-vut'], hieu_ung: ['zoom-nhip', 'giat-khung'], bo_am_thanh: 'soi-dong' },
    { id: 'sang-trong-dien-anh', ten: '🎬 Sang trọng điện ảnh', mo_ta: 'Màu phim điện ảnh, chữ có chân thanh lịch, chuyển cảnh hòa trộn chậm, âm thanh trầm.',
      tong: 'sang-trong', muc_hieu_ung: 'vua', font_tieu_de: ['Playfair Display', 'Lora'], font_chu: ['Lora', 'Be Vietnam Pro'], mau_chu: '#FFFFFF', mau_nhan: '#E8C872',
      hieu_ung_chu: 'quet-hien', kieu_phu_de: ['Sang', 'Nền đen'], bo_loc: 'cine', cuong_do_loc: 75, chuyen_canh: ['fade', 'hoa-tron', 'blur'], hieu_ung: ['hat-phim', 'zoom-cham'], bo_am_thanh: 'dien-anh' },
    { id: 'vui-nhon-meme', ten: '😂 Vui nhộn meme', mo_ta: 'Chữ tròn nảy từng chữ, màu kẹo ngọt, chuyển cảnh xoáy rơi, tiếng boing pop vui tai.',
      tong: 'vui-nhon', muc_hieu_ung: 'bung_no', font_tieu_de: ['Bangers', 'Coiny', 'Baloo 2'], font_chu: ['Baloo 2', 'Be Vietnam Pro'], mau_chu: '#FFFFFF', mau_nhan: '#FF4FA3',
      hieu_ung_chu: 'nhay-tung-chu', kieu_phu_de: ['Vui nhộn', 'Dễ thương'], bo_loc: 'vivid', cuong_do_loc: 70, chuyen_canh: ['spin', 'roi', 'nhay-khung'], hieu_ung: ['tim-dap', 'bong-bong'], bo_am_thanh: 'vui-nhon',
      tranh: ['bat-dong-san', 'noi-that', 'trang-suc', 'spa', 'xe'] },
    { id: 'chill-han-quoc', ten: '🌸 Chill Hàn Quốc', mo_ta: 'Màu sáng trong kiểu Hàn, chữ mảnh hiện mờ từng chữ, nhịp chậm rãi nhẹ nhàng.',
      tong: 'nhe-nhang', muc_hieu_ung: 'vua', font_tieu_de: ['Quicksand', 'Lexend', 'Be Vietnam Pro'], font_chu: ['Quicksand', 'Lexend'], mau_chu: '#FFFFFF', mau_nhan: '#9FD3FF',
      hieu_ung_chu: 'mo-tung-chu', kieu_phu_de: ['Hộp trắng', 'Nền đen'], bo_loc: 'han', cuong_do_loc: 75, chuyen_canh: ['fade', 'slide-left', 'hoa-tron'], hieu_ung: ['phat-sang'], bo_am_thanh: 'nhe-nhang' },
    { id: 'chuyen-gia-review', ten: '🧑‍🔧 Chuyên gia review', mo_ta: 'Gọn, rõ, đáng tin: chữ sạch trượt lên, màu tự nhiên sáng rõ, chuyển cảnh trượt / tách đôi.',
      tong: 'chuyen-nghiep', muc_hieu_ung: 'vua', font_tieu_de: ['Montserrat', 'Be Vietnam Pro', 'Lexend'], font_chu: ['Inter', 'Be Vietnam Pro'], mau_chu: '#FFFFFF', mau_nhan: '#25F4EE',
      hieu_ung_chu: 'slide-up', kieu_phu_de: ['Nền đen', 'TikTok trắng'], bo_loc: 'bright', cuong_do_loc: 70, chuyen_canh: ['slide', 'wipe', 'tach-doi'], hieu_ung: ['zoom-cham'], bo_am_thanh: '' },
    { id: 'ke-chuyen-cam-xuc', ten: '💗 Kể chuyện cảm xúc', mo_ta: 'Màu ấm, hạt phim nhẹ, chữ có chân hiện dần, nhịp chậm để người xem thấm câu chuyện.',
      tong: 'cam-xuc', muc_hieu_ung: 'vua', font_tieu_de: ['Lora', 'Playfair Display'], font_chu: ['Lora', 'Be Vietnam Pro'], mau_chu: '#FFFFFF', mau_nhan: '#FFB4A2',
      hieu_ung_chu: 'mo-tung-chu', kieu_phu_de: ['Sang', 'Nền đen'], bo_loc: 'warm', cuong_do_loc: 70, chuyen_canh: ['fade', 'blur', 'lat-3d'], hieu_ung: ['hat-phim'], bo_am_thanh: 'dien-anh' },
    { id: 'flash-sale', ten: '💥 Flash sale', mo_ta: 'Giục mua: chữ đỏ vàng bùng nổ, rung mạnh, pháo giấy, tiếng tiền "ting" kiểu chốt đơn.',
      tong: 'nang-dong', muc_hieu_ung: 'bung_no', font_tieu_de: ['Bungee', 'Anton'], font_chu: ['Be Vietnam Pro', 'Montserrat'], mau_chu: '#FFFFFF', mau_nhan: '#FF3B5C',
      hieu_ung_chu: 'bung-no', kieu_phu_de: ['Khối vàng', 'TikTok trắng'], bo_loc: 'vivid', cuong_do_loc: 85, chuyen_canh: ['flash-den', 'rung', 'whip'], hieu_ung: ['giat-khung', 'phao-giay'], bo_am_thanh: 'ban-hang' },
    // 📺 bỏ Sọc TV (chủ shop 18/11 xem video nhà phố bốc trúng bộ này: "sao thấy video bị sọc"): sọc phủ cả khung trông như video lỗi
    { id: 'retro-90', ten: '📼 Retro 90', mo_ta: 'Màu phim cũ ấm, hạt phim, nhiễu màu, chữ kiểu game thùng, hoài niệm mà vui.',
      tong: 'vui-nhon', muc_hieu_ung: 'vua', font_tieu_de: ['Bungee', 'Bangers'], font_chu: ['Baloo 2', 'Be Vietnam Pro'], mau_chu: '#FFF3C4', mau_nhan: '#FF6A3D',
      hieu_ung_chu: 'xoay-vao', kieu_phu_de: ['Game', 'Cao gầy'], bo_loc: 'retro', cuong_do_loc: 80, chuyen_canh: ['glitch', 'nhieu-mau', 'slide'], hieu_ung: ['hat-phim'], bo_am_thanh: 'vui-nhon',
      tranh: ['bat-dong-san', 'noi-that', 'trang-suc', 'spa', 'my-pham', 'xe'] },
    { id: 'toi-gian', ten: '⬜ Tối giản', mo_ta: 'Ít mà chất: giữ màu gốc, chữ trắng sạch hiện dần, cắt thẳng không hiệu ứng, để sản phẩm tự nói.',
      tong: 'chuyen-nghiep', muc_hieu_ung: 'vua', font_tieu_de: ['Lexend', 'Be Vietnam Pro', 'Inter'], font_chu: ['Inter', 'Be Vietnam Pro'], mau_chu: '#FFFFFF', mau_nhan: '#D1D5DB',
      hieu_ung_chu: 'fade', kieu_phu_de: ['TikTok trắng', 'Hộp trắng'], bo_loc: 'none', cuong_do_loc: 40, chuyen_canh: ['none'], hieu_ung: [], bo_am_thanh: '' },
    { id: 'neon-dem', ten: '🌃 Neon đêm', mo_ta: 'Tông đêm neon tím hồng, chữ nhấp nháy như biển hiệu, viền neon, nhiễu màu công nghệ.',
      tong: 'nang-dong', muc_hieu_ung: 'bung_no', font_tieu_de: ['Chakra Petch', 'Bungee'], font_chu: ['Chakra Petch', 'Be Vietnam Pro'], mau_chu: '#FFFFFF', mau_nhan: '#FF2BD6',
      hieu_ung_chu: 'nhap-nhay', kieu_phu_de: ['Hồng neon', 'Game'], bo_loc: 'neon', cuong_do_loc: 80, chuyen_canh: ['nhieu-mau', 'glitch', 'zoom-xoay'], hieu_ung: ['vien-neon', 'lap-lanh'], bo_am_thanh: 'soi-dong',
      tranh: ['bat-dong-san', 'noi-that', 'trang-suc', 'spa'] }
  ];
  const layBo = id => DS.find(b => b.id === id) || null;
  // bộ có hợp ngành không: tranh = ngành không bốc bộ đó (vd nhà đất / nội thất / trang sức sang trọng thì không bốc Retro 90, meme, neon). Chưa rõ ngành thì hợp
  const hop = (bo, nganh) => !bo || !nganh || !(bo.tranh || []).includes(nganh);
  /* Bốc 1 bộ chưa nằm trong NHO lần gần nhất (lichSu: mã bộ, mới nhất ở cuối), hợp ngành nếu đã biết ngành.
     rnd: hàm ngẫu nhiên 0..1 (bài thử truyền hàm cố định) */
  function chonBo(lichSu, rnd, nganh) {
    const gan = (Array.isArray(lichSu) ? lichSu : []).slice(-NHO), hopNganh = DS.filter(b => hop(b, nganh));
    const con = hopNganh.filter(b => !gan.includes(b.id));
    const ds = con.length ? con : hopNganh.length ? hopNganh : DS;
    return ds[Math.min(ds.length - 1, Math.floor((typeof rnd === 'function' ? rnd() : Math.random()) * ds.length))];
  }
  const ghiLichSu = (lichSu, id) => [...(Array.isArray(lichSu) ? lichSu : []).filter(x => x !== id), id].slice(-10);
  /* Chốt lựa chọn của bộ vào kế hoạch. opt.fonts: font có trên máy (font của bộ không có thì giữ font AI chọn);
     opt.coLenh: khách có ghi chú → các chỗ AI để "bỏ" theo lệnh (chuyển cảnh none, hiệu ứng rỗng, bộ lọc gốc) giữ nguyên, không bị bộ thêm lại.
     Trả về danh sách mục đã đổi */
  function apBo(plan, bo, opt) {
    const o = opt || {}, doi = [];
    if (!plan || !bo) return doi;
    const dat = (k, v) => { if (v !== undefined && JSON.stringify(plan[k]) !== JSON.stringify(v)) { plan[k] = v; doi.push(k); } };
    const font = ds => (ds || []).find(f => !o.fonts || o.fonts.includes(f));
    dat('tong_cam_xuc', bo.tong);
    const ft = font(bo.font_tieu_de), fc = font(bo.font_chu);
    if (ft) dat('font_tieu_de', ft); if (fc) dat('font_chu', fc);
    dat('mau_chu', bo.mau_chu); dat('mau_nhan', bo.mau_nhan); dat('hieu_ung_chu', bo.hieu_ung_chu);
    dat('kieu_phu_de', bo.kieu_phu_de[0]);
    const boGoc = o.coLenh && plan.bo_loc === 'none', boCanh = o.coLenh && Array.isArray(plan.chuyen_canh) && plan.chuyen_canh.join() === 'none',
      boHu = o.coLenh && Array.isArray(plan.hieu_ung) && !plan.hieu_ung.length;
    if (!boGoc) { dat('bo_loc', bo.bo_loc); dat('cuong_do_loc', bo.cuong_do_loc); }
    if (!boCanh) dat('chuyen_canh', bo.chuyen_canh.slice());
    if (!boHu) dat('hieu_ung', bo.hieu_ung.slice());
    dat('bo_am_thanh', bo.bo_am_thanh);
    plan.bo_phong_cach = { id: bo.id, ten: bo.ten, mo_ta: bo.mo_ta, muc_hieu_ung: bo.muc_hieu_ung };
    return doi;
  }
  // 1 đoạn lời nhắc cho AI: dựng đúng bộ này
  const loiNhac = bo => `PHONG CÁCH LẦN NÀY: "${bo.ten.replace(/^\S+\s/, '')}" — ${bo.mo_ta} ` +
    `Dựng theo bộ này và các ưu tiên của shop đã lưu: tong_cam_xuc = ${bo.tong}; font_tieu_de = ${bo.font_tieu_de[0]}; font_chu = ${bo.font_chu[0]}; mau_chu = ${bo.mau_chu}; mau_nhan = ${bo.mau_nhan}; ` +
    `hieu_ung_chu = ${bo.hieu_ung_chu}; bo_loc = ${bo.bo_loc}; chuyen_canh = ${JSON.stringify(bo.chuyen_canh)}; hieu_ung = ${JSON.stringify(bo.hieu_ung)}; bo_am_thanh = "${bo.bo_am_thanh}". ` +
    'Hook, lời đọc, câu chữ, thứ tự clip vẫn do bạn tự viết theo clip nhưng giọng văn phải hợp phong cách này (vd sang trọng thì chậm, tinh tế; bùng nổ thì gắt, ngắn; vui nhộn thì dí dỏm). ' +
    'Lệnh trong ô ghi chú của khách (nếu có) vẫn cao hơn phong cách này.';
  return { NHO, DS, layBo, hop, chonBo, ghiLichSu, apBo, loiNhac };
});
