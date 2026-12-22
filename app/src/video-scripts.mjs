// Viết kịch bản video ngắn bằng AI. Chạy được với AI miễn phí (Gemini, Groq, OpenRouter...) nên khách chưa có tài khoản trả phí vẫn dùng.
import path from 'node:path';
import crypto from 'node:crypto';
import { DU_LIEU, caiDat, docJson, ghiJson } from './config.mjs';
import * as HS from './profiles.mjs';
import * as AI from './ai.mjs';

export const KIEU = [
  { id: 'tu-do', ten: 'AI tự chọn kiểu hợp nhất', suon: '' },
  // Không cần cảnh quay: chỉ lấy phần chữ để đăng (video đã quay xong, hoặc đăng tay)
  {
    id: 'bai-dang',
    ten: 'Chỉ viết bài đăng: tiêu đề, hook, mô tả, hashtag',
    suon: '',
  },
  {
    id: 'ban-hang',
    ten: 'Bán hàng trực diện',
    suon: 'Nỗi đau của khách → sản phẩm giải quyết thế nào → bằng chứng nhìn thấy được → ưu đãi (chỉ khi có trong thông tin) → kêu gọi mua',
  },
  {
    id: 'review',
    ten: 'Review trải nghiệm thật',
    suon: 'Vì sao mua → mở hộp hoặc dùng thử → điểm thích và điểm chưa thích (trung thực) → hợp với ai → kết luận',
  },
  {
    id: 'affiliate',
    ten: 'Tiếp thị liên kết (gắn giỏ hàng)',
    suon: 'Hook tò mò → demo nhanh công dụng chính → 2-3 lợi ích → nhắc bấm giỏ hàng',
  },
  {
    id: 'huong-dan',
    ten: 'Hướng dẫn / mẹo hay',
    suon: 'Nêu kết quả đạt được → từng bước ngắn, mỗi bước 1 cảnh → lỗi hay gặp → kết quả cuối',
  },
  {
    id: 'top',
    ten: 'Top / danh sách',
    suon: 'Hook nêu con số → từng mục 1 cảnh, mục hay nhất để cuối → hỏi người xem chọn mục nào',
  },
  {
    id: 'truoc-sau',
    ten: 'Trước và sau',
    suon: 'Cảnh "trước" gây khó chịu → quá trình thay đổi tua nhanh → cảnh "sau" → cách làm được như vậy',
  },
  {
    id: 'ke-chuyen',
    ten: 'Kể chuyện / POV',
    suon: 'Mở bằng tình huống éo le → diễn biến → nút thắt → kết bất ngờ gắn nhẹ vào sản phẩm hoặc thông điệp',
  },
  {
    id: 'chuyen-gia',
    ten: 'Chuyên gia chia sẻ',
    suon: 'Nêu 1 hiểu lầm phổ biến → giải thích đúng, dễ hiểu → ví dụ thực tế → lời khuyên làm được ngay',
  },
  {
    id: 'vlog',
    ten: 'Vlog đời thường',
    suon: 'Một ngày hoặc một buổi làm việc: mở đầu gần gũi → 3-4 khoảnh khắc → cảm nghĩ cuối',
  },
  {
    id: 'hau-truong',
    ten: 'Hậu trường / đóng hàng',
    suon: 'Cho xem phía sau: nhận đơn → chuẩn bị, đóng gói kỹ → gửi đi → lời cảm ơn khách',
  },
  {
    id: 'feedback',
    ten: 'Khách hàng phản hồi',
    suon: 'Vấn đề của khách → khách dùng thế nào → lời khách nói (chỉ dùng lời có thật do chủ kênh ghi) → mời người xem thử',
  },
  {
    id: 'uu-dai',
    ten: 'Thông báo ưu đãi / flash sale',
    suon: 'Nêu ngay ưu đãi (đúng như thông tin được cho) → sản phẩm → thời hạn → cách mua',
  },
  {
    id: 'hoi-dap',
    ten: 'Hỏi đáp / trả lời bình luận',
    suon: 'Đọc câu hỏi của khách → trả lời thẳng → minh họa → mời hỏi tiếp',
  },
];
export const THOI_LUONG = [15, 30, 45, 60, 90, 180];
export const MUC_TIEU = {
  'ra-don': 'Ra đơn hàng',
  'theo-doi': 'Tăng người theo dõi',
  'tuong-tac': 'Tăng bình luận, chia sẻ',
  'thuong-hieu': 'Giới thiệu thương hiệu',
};
const TEN_NT = {
  tiktok: 'TikTok',
  facebook: 'Facebook Reels',
  youtube: 'YouTube Shorts',
  'ca-ba': 'TikTok, Facebook Reels và YouTube Shorts',
};

const CANH = {
  type: 'object',
  additionalProperties: false,
  required: ['thoi_gian', 'hinh', 'loi', 'chu'],
  properties: {
    thoi_gian: {
      type: 'string',
      description: 'Từ giây nào tới giây nào, vd 0-3s',
    },
    hinh: { type: 'string', description: 'Quay gì, góc máy, hành động' },
    loi: {
      type: 'string',
      description: 'Lời nói hoặc lồng tiếng, để trống nếu cảnh không lời',
    },
    chu: {
      type: 'string',
      description: 'Chữ hiện trên màn hình, tối đa 8 chữ, để trống nếu không cần',
    },
  },
};
export const LUOC_DO = {
  type: 'object',
  additionalProperties: false,
  required: [
    'ten',
    'y_tuong',
    'hook',
    'canh',
    'loi_ket',
    'tieu_de',
    'caption',
    'hashtag',
    'meo_quay',
  ],
  properties: {
    ten: { type: 'string', description: 'Tên ngắn của kịch bản' },
    y_tuong: { type: 'string', description: 'Ý tưởng chính, 1-2 câu' },
    hook: {
      type: 'array',
      items: { type: 'string' },
      description: '3 câu mở đầu khác kiểu để chọn',
    },
    canh: { type: 'array', items: CANH, description: 'Các cảnh theo thứ tự' },
    loi_ket: { type: 'string', description: 'Lời kêu gọi cuối video' },
    tieu_de: {
      type: 'string',
      description: 'Tiêu đề đăng bài, tối đa 70 ký tự',
    },
    caption: { type: 'string', description: 'Mô tả đăng kèm bài' },
    hashtag: { type: 'array', items: { type: 'string' } },
    meo_quay: {
      type: 'array',
      items: { type: 'string' },
      description: '2-4 mẹo quay hoặc dựng cho kịch bản này',
    },
  },
};

const HE_THONG = `Bạn là biên kịch video ngắn (TikTok, Reels, Shorts) giỏi nhất Việt Nam, chuyên viết kịch bản để người bán hàng và người làm nội dung tự quay bằng điện thoại.

NGUYÊN TẮC
- Tiếng Việt có dấu. Lời thoại như người thật nói: câu ngắn, đọc 1 hơi là hết, không văn viết, không sáo rỗng ("chất lượng tuyệt vời", "không thể bỏ lỡ").
- 3 giây đầu quyết định: cảnh 1 phải có hook (cả hình lẫn lời) làm người xem dừng lướt.
- Mỗi cảnh 1 ý, dài 2-5 giây. Cứ 3-5 giây đổi hình (đổi góc, cận cảnh, chữ, hành động) để giữ người xem.
- Tổng lời thoại phải vừa thời lượng: khoảng 3 tiếng (âm tiết) mỗi giây. Video 30 giây là khoảng 90 tiếng.
- Cảnh phải quay được bằng điện thoại, 1 người làm được, không cần thiết bị đắt tiền, trừ khi chủ kênh ghi khác.
- CHỈ dùng thông tin chủ kênh đưa (sản phẩm, giá, ưu đãi, cam kết). KHÔNG bịa giá, khuyến mãi, số liệu, lời khách hàng, công dụng. Chỗ nào cần mà chưa có thì ghi [điền giá], [điền ưu đãi] để chủ kênh tự điền.
- Mỹ phẩm, thực phẩm chức năng, y tế: không hứa chữa bệnh, không nói "100%", "vĩnh viễn", "khỏi hẳn".
- Không bảo dùng nhạc, hình, clip có bản quyền của người khác.

TRẢ VỀ
- ten: tên ngắn của kịch bản.
- y_tuong: ý tưởng chính trong 1-2 câu.
- hook: đúng 3 câu mở đầu khác kiểu nhau (tò mò, nỗi đau, kết quả hoặc con số có thật) để chủ kênh chọn.
- canh: các cảnh theo thứ tự. thoi_gian dạng "0-3s". hinh: quay gì, góc máy, hành động. loi: lời nói hoặc lồng tiếng (để "" nếu cảnh không lời). chu: chữ hiện trên màn hình, tối đa 8 chữ (để "" nếu không cần). Cảnh 1 dùng câu hook hay nhất.
- loi_ket: lời kêu gọi cuối video hợp mục tiêu.
- tieu_de: tiêu đề đăng bài, nói rõ video về cái gì, có từ khóa chính, tối đa 70 ký tự, không lặp ý với hook.
- caption: phần MÔ TẢ đăng kèm bài, 1-3 câu, có lời kêu gọi. hashtag: 4-6 cái, viết liền, có dấu #.
- meo_quay: 2-4 mẹo quay hoặc dựng cụ thể cho chính kịch bản này.
- Riêng khi được yêu cầu "chỉ viết bài đăng": không viết cảnh quay (canh = [], meo_quay = [], loi_ket = ""), dồn sức cho hook (5 câu khác kiểu), tieu_de, caption (mô tả đầy đủ 3-6 dòng, mỗi ý 1 dòng, có lời kêu gọi) và hashtag (5-8 cái).

ĐÚNG CHÍNH SÁCH TikTok, Facebook, YouTube và Luật Quảng cáo Việt Nam: không từ tuyệt đối (nhất, số 1, 100%, cam kết, đảm bảo) khi không có chứng nhận; không chê thương hiệu khác; không hứa chữa bệnh; không khan hiếm giả; không ép like / share / tag; không kéo khách ra ngoài nền tảng. Gây tò mò nhưng phải thật: xem hết phải thấy điều câu mở đầu hứa.

Chỉ trả về JSON đúng lược đồ, không thêm chữ nào khác.`;

const FILE = path.join(DU_LIEU, 'kich-ban.json');
const DS = docJson(FILE, []);
let henLuu = null;
function luu() {
  if (henLuu) return;
  henLuu = setTimeout(() => {
    henLuu = null;
    ghiJson(FILE, DS.slice(0, 300));
  }, 200);
}
export function luuNgay() {
  clearTimeout(henLuu);
  henLuu = null;
  ghiJson(FILE, DS.slice(0, 300));
}

const chuoi = (x, n) =>
  String(x ?? '')
    .trim()
    .slice(0, n);

function loiNhac(kb) {
  const d = kb.dau_vao;
  const ai = HS.boiCanhAi(d.ho_so); // thông tin shop theo hồ sơ của kịch bản
  const kieu = KIEU.find((k) => k.id === d.kieu) || KIEU[0];
  const chiBai = kieu.id === 'bai-dang';
  const dong = [
    'YÊU CẦU',
    `- Chủ đề / sản phẩm / nội dung video: ${d.chu_de}`,
    chiBai
      ? '- CHỈ VIẾT BÀI ĐĂNG (video đã có sẵn, không cần cảnh quay): viết 5 hook khác kiểu, tiêu đề, mô tả đầy đủ, hashtag. Để canh = [], meo_quay = [], loi_ket = "".'
      : `- Kiểu video: ${kieu.id === 'tu-do' ? 'bạn tự chọn kiểu hợp nhất với chủ đề' : kieu.ten}`,
  ];
  if (kieu.suon) dong.push(`- Sườn gợi ý của kiểu này: ${kieu.suon}`);
  if (!chiBai)
    dong.push(
      `- Thời lượng: khoảng ${d.thoi_luong} giây (lời thoại khoảng ${d.thoi_luong * 3} tiếng)`,
    );
  dong.push(
    `- Đăng trên: ${TEN_NT[d.nen_tang] || TEN_NT['ca-ba']}, video dọc 9:16`,
    `- Mục tiêu: ${MUC_TIEU[d.muc_tieu] || MUC_TIEU['ra-don']}`,
    `- Ghi chú thêm của chủ kênh: ${d.ghi_chu || 'không có'}`,
    '',
    'THÔNG TIN KÊNH / SHOP',
    `- Tên kênh: ${ai.ten_kenh || 'chưa ghi'}`,
    `- Ngành hàng / chủ đề kênh: ${ai.nganh_hang || 'chưa ghi'}`,
    `- Giọng văn: ${d.giong_van || ai.giong_van || 'thân thiện, gần gũi'}`,
    `- Thông tin shop (giá, ưu đãi, liên hệ; chỉ dùng đúng như ghi): ${ai.thong_tin_shop || 'không có'}`,
    `- Điều cấm khi viết: ${ai.dieu_cam || 'không có thêm'}`,
    `- Hashtag bắt buộc: ${(ai.hashtag_co_dinh || []).join(' ') || 'không có'}`,
  );
  if (d.tham_khao)
    dong.push(
      '',
      `VIDEO THAM KHẢO (đã quay, viết kịch bản mới cùng chủ đề nhưng hay hơn, không chép lại): ${d.tham_khao}`,
    );
  if (kb.yeu_cau) dong.push('', `YÊU CẦU KHI VIẾT LẠI: ${kb.yeu_cau}`);
  if (kb.kq?.ten && kb.yeu_cau)
    dong.push(
      `(Bản trước có tên "${kb.kq.ten}", hook "${(kb.kq.hook || [])[0] || ''}". Hãy viết khác đi theo yêu cầu trên.)`,
    );
  return dong.join('\n');
}

// Chuẩn lại kết quả (model miễn phí hay trả lệch kiểu dữ liệu)
// chiBai: kiểu "chỉ viết bài đăng" không cần cảnh quay, nhưng phải có tiêu đề / hook / mô tả
function chuan(kqVao, chiBai = false, coDinh = []) {
  const kq = kqVao && typeof kqVao === 'object' ? kqVao : {};
  const mang = (x) =>
    (Array.isArray(x) ? x : x ? String(x).split(/\n+/) : [])
      .map((s) => (typeof s === 'string' ? s : s?.cau || s?.noi_dung || JSON.stringify(s)))
      .map((s) => String(s).trim())
      .filter(Boolean);
  const canh = (Array.isArray(kq.canh) ? kq.canh : [])
    .map((c) => (c && typeof c === 'object' ? c : { hinh: String(c || '') }))
    .map((c) => ({
      thoi_gian: chuoi(c.thoi_gian ?? c.giay, 30),
      hinh: chuoi(c.hinh ?? c.canh_quay, 1200),
      loi: chuoi(c.loi ?? c.loi_thoai, 1500),
      chu: chuoi(c.chu ?? c.chu_man_hinh, 200),
    }))
    .filter((c) => c.hinh || c.loi)
    .slice(0, 40);
  const moTa = chuoi(kq.caption ?? kq.mo_ta, 3000);
  if (chiBai) {
    if (!chuoi(kq.tieu_de, 200) && !moTa && !mang(kq.hook).length)
      throw new Error('AI chưa viết được bài đăng, bấm Viết lại');
  } else if (!canh.length) throw new Error('AI chưa viết được cảnh nào, bấm Viết lại');
  return {
    ten: chuoi(kq.ten, 200),
    y_tuong: chuoi(kq.y_tuong, 800),
    hook: mang(kq.hook).slice(0, 6),
    canh: chiBai ? [] : canh,
    loi_ket: chuoi(kq.loi_ket, 500),
    tieu_de: chuoi(kq.tieu_de, 200),
    caption: moTa,
    hashtag: AI.chuanHashtag([...mang(kq.hashtag), ...coDinh]),
    meo_quay: mang(kq.meo_quay).slice(0, 8),
  };
}

const hang = [];
let dangViet = false;
async function chay() {
  if (dangViet) return;
  dangViet = true;
  try {
    while (hang.length) {
      const kb = DS.find((x) => x.id === hang.shift());
      if (!kb) continue;
      kb.trang_thai = 'dang-viet';
      kb.loi = '';
      luu();
      try {
        const r = await AI.hoiAi({
          heThong: HE_THONG,
          chu: loiNhac(kb),
          luocDo: LUOC_DO,
        });
        kb.kq = chuan(
          r.kq,
          kb.dau_vao.kieu === 'bai-dang',
          HS.boiCanhAi(kb.dau_vao.ho_so).hashtag_co_dinh || [],
        );
        kb.nguon_ai = r.nguon;
        kb.model_ai = r.model || '';
        kb.trang_thai = 'xong';
      } catch (e) {
        kb.trang_thai = 'loi';
        kb.loi = e.tu_choi ? 'AI từ chối viết chủ đề này' : e.message;
      }
      kb.xong_luc = Date.now();
      delete kb.yeu_cau;
      luu();
    }
  } finally {
    dangViet = false;
  }
}

export function ds() {
  return DS;
}

export function tao(b, nguon = {}) {
  const chuDe = chuoi(b.chu_de, 3000);
  if (chuDe.length < 3) throw new Error('Hãy ghi chủ đề hoặc sản phẩm cần viết kịch bản');
  if (DS.filter((x) => ['cho', 'dang-viet'].includes(x.trang_thai)).length >= 5)
    throw new Error('Đang viết 5 kịch bản rồi, chờ xong bớt đã');
  const kb = {
    id: Date.now().toString(36) + crypto.randomBytes(3).toString('hex'),
    tao_luc: Date.now(),
    nguon: nguon.nguon || 'may-tinh',
    ten_thiet_bi: nguon.ten_thiet_bi || '',
    dau_vao: {
      ho_so: (HS.lay(b.ho_so) || HS.dangChon()).id,
      chu_de: chuDe,
      kieu: KIEU.some((k) => k.id === b.kieu) ? b.kieu : 'tu-do',
      thoi_luong: THOI_LUONG.includes(Number(b.thoi_luong)) ? Number(b.thoi_luong) : 30,
      nen_tang: TEN_NT[b.nen_tang] ? b.nen_tang : 'ca-ba',
      muc_tieu: MUC_TIEU[b.muc_tieu] ? b.muc_tieu : 'ra-don',
      giong_van: chuoi(b.giong_van, 300),
      ghi_chu: chuoi(b.ghi_chu, 2000),
      tham_khao: chuoi(b.tham_khao, 4000),
    },
    trang_thai: 'cho',
    loi: '',
    kq: null,
  };
  DS.unshift(kb);
  luu();
  hang.push(kb.id);
  chay();
  return kb;
}

export function vietLai(id, yeuCau = '') {
  const kb = DS.find((x) => x.id === id);
  if (!kb) throw new Error('Không thấy kịch bản');
  if (['cho', 'dang-viet'].includes(kb.trang_thai)) throw new Error('Kịch bản này đang được viết');
  kb.trang_thai = 'cho';
  kb.yeu_cau = chuoi(yeuCau, 1000) || 'Viết một bản khác hẳn: đổi hook, đổi cách dẫn dắt';
  luu();
  hang.push(id);
  chay();
  return kb;
}

export function xoa(id) {
  const i = DS.findIndex((x) => x.id === id);
  if (i >= 0) DS.splice(i, 1);
  luu();
}

export function khoiDong() {
  for (const kb of DS) {
    if (['cho', 'dang-viet'].includes(kb.trang_thai)) {
      kb.trang_thai = kb.kq ? 'xong' : 'loi';
      kb.loi = kb.kq ? '' : 'Phần mềm bị tắt giữa lúc viết, bấm Viết lại';
    }
  }
  luu();
}

export function xem(kb) {
  return {
    id: kb.id,
    tao_luc: kb.tao_luc,
    nguon: kb.nguon,
    ten_thiet_bi: kb.ten_thiet_bi || '',
    dau_vao: kb.dau_vao,
    trang_thai: kb.trang_thai,
    loi: kb.loi || '',
    kq: kb.kq || null,
    nguon_ai: kb.nguon_ai || '',
    model_ai: kb.model_ai || '',
    ten_ai: AI.TEN_AI[kb.nguon_ai] || '',
    ho_so: kb.dau_vao?.ho_so || '',
    ten_ho_so: HS.lay(kb.dau_vao?.ho_so)?.ten || '',
  };
}
// ---------- Trang chủ: 💡 Gợi ý kịch bản cho shop ----------
// Học từ video shop ĐÃ ĐĂNG trên LUU DINH HUNG (tiêu đề, mô tả, sản phẩm ghim, lượt xem); shop chưa đăng video nào mới dùng hồ sơ shop.
const GOI_Y_LUOC_DO = {
  type: 'object',
  additionalProperties: false,
  required: ['nganh', 'kich_ban', 'hook_mau'],
  properties: {
    nganh: {
      type: 'string',
      description: 'Ngành hàng / sản phẩm chính của shop, rút ra từ dữ liệu',
    },
    kich_ban: {
      type: 'array',
      description: 'Đúng 3 kịch bản video ngắn khác kiểu nhau',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['ten', 'hook', 'canh', 'chot'],
        properties: {
          ten: { type: 'string', description: 'Tên ngắn' },
          hook: { type: 'string', description: 'Câu + hình mở đầu 3 giây' },
          canh: {
            type: 'array',
            items: { type: 'string' },
            description: '3-5 cảnh cần quay, mỗi cảnh 1 câu',
          },
          chot: {
            type: 'string',
            description: 'Câu chốt / kêu gọi mua cuối video',
          },
        },
      },
    },
    hook_mau: {
      type: 'array',
      items: { type: 'string' },
      description: '8 câu hook mở đầu mẫu theo sản phẩm của shop',
    },
  },
};
const FILE_GY = path.join(DU_LIEU, 'goi-y-kich-ban.json');
const GY = docJson(FILE_GY, {});
const dangGY = new Map();
// mau: [{ tieu_de, mo_ta, san_pham, luot, nt }] video đã đăng của hồ sơ (server gom từ viec)
export function goiYCache(hoSoId) {
  return GY[hoSoId] || null;
}
export async function goiY(hoSoId, mau = [], { moi = false } = {}) {
  const hs = HS.lay(hoSoId) || HS.dangChon();
  const cu = GY[hs.id];
  if (!moi && cu && Date.now() - cu.luc < 12 * 3600e3) return cu;
  if (dangGY.has(hs.id)) return dangGY.get(hs.id);
  const ai = HS.boiCanhAi(hs.id);
  const top = [...mau].sort((a, b) => (b.luot || 0) - (a.luot || 0));
  const dong = mau.length
    ? [
        'VIDEO SHOP ĐÃ ĐĂNG (học ngành hàng, sản phẩm, cách nói từ đây; video nhiều view làm mẫu):',
        ...top
          .slice(0, 15)
          .map(
            (v, i) =>
              `${i + 1}. [${v.nt}${v.luot != null ? ` · ${v.luot} lượt xem` : ''}] ${v.tieu_de}${v.mo_ta ? ' | ' + v.mo_ta.slice(0, 160) : ''}${v.san_pham ? ' | SP ghim: ' + v.san_pham : ''}`,
          ),
      ]
    : ['Shop chưa đăng video nào: dựa vào hồ sơ shop bên dưới.'];
  const chu = [
    ...dong,
    '',
    'HỒ SƠ SHOP',
    `- Tên: ${ai.ten_kenh || hs.ten || 'chưa ghi'}`,
    `- Ngành hàng / chủ đề: ${ai.nganh_hang || 'chưa ghi'}`,
    `- Giọng văn: ${ai.giong_van || 'thân thiện, gần gũi'}`,
    `- Thông tin shop (chỉ dùng đúng như ghi): ${ai.thong_tin_shop || 'không có'}`,
    `- Điều cấm: ${ai.dieu_cam || 'không có thêm'}`,
    '',
    'YÊU CẦU: gợi ý 3 kịch bản video ngắn (15-30 giây, 1 người quay bằng điện thoại) để shop quay TIẾP, cùng ngành hàng shop đã làm, đi theo hướng các video nhiều view. Mỗi kịch bản: hook 3 giây (cả hình và lời), 3-5 cảnh, câu chốt. Thêm 8 câu hook mẫu theo sản phẩm của shop, mỗi câu khác kiểu.',
    moi && cu
      ? `Lần trước đã gợi ý: ${(cu.kq?.kich_ban || []).map((k) => k.ten).join(', ')}. Lần này gợi ý khác hẳn.`
      : '',
  ].join('\n');
  const viec = (async () => {
    const r = await AI.hoiAi({
      heThong: HE_THONG.replace(/TRẢ VỀ[\s\S]*?ĐÚNG CHÍNH SÁCH/, 'ĐÚNG CHÍNH SÁCH'),
      chu,
      luocDo: GOI_Y_LUOC_DO,
    });
    const k = r.kq || {};
    const mang = (x) =>
      (Array.isArray(x) ? x : []).map((s) => String(s || '').trim()).filter(Boolean);
    const kq = {
      nganh: chuoi(k.nganh, 200),
      kich_ban: (Array.isArray(k.kich_ban) ? k.kich_ban : [])
        .slice(0, 4)
        .map((x) => ({
          ten: chuoi(x?.ten, 120),
          hook: chuoi(x?.hook, 400),
          canh: mang(x?.canh)
            .slice(0, 6)
            .map((s) => s.slice(0, 300)),
          chot: chuoi(x?.chot, 300),
        }))
        .filter((x) => x.hook || x.canh.length),
      hook_mau: mang(k.hook_mau)
        .slice(0, 10)
        .map((s) => s.slice(0, 200)),
    };
    if (!kq.kich_ban.length) throw new Error('AI chưa gợi ý được, bấm Gợi ý khác');
    GY[hs.id] = { luc: Date.now(), tu_video: mau.length, kq };
    ghiJson(FILE_GY, GY);
    return GY[hs.id];
  })();
  dangGY.set(hs.id, viec);
  try {
    return await viec;
  } finally {
    dangGY.delete(hs.id);
  }
}

export const danhMuc = () => ({
  kieu: KIEU.map(({ id, ten }) => ({ id, ten })),
  thoi_luong: THOI_LUONG,
  muc_tieu: MUC_TIEU,
});
