// AI xem khung hình + lời nói trong video, viết tiêu đề mạnh, nội dung, hashtag cho từng nền tảng.
// Các cách chạy AI (Cài đặt › AI):
//   claude-may: Claude (Claude Desktop / Claude Code) đã đăng nhập sẵn trên máy, cần tài khoản Claude trả phí
//   api:        khóa Claude API
//   gemini / groq / openrouter: khóa MIỄN PHÍ của hãng khác, cho khách chưa có tài khoản Claude trả phí
//   ollama:     AI chạy ngay trên máy khách
//   tuy-chon:   dịch vụ bất kỳ nói chuyện kiểu OpenAI
//   mau:        không AI, soạn mẫu từ tên file + ghi chú
//   tu-dong:    thử lần lượt các cách đang có, cách nào hỏng thì tự sang cách kế
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import Anthropic from '@anthropic-ai/sdk';
import { caiDat, DU_LIEU } from './config.mjs';
import { boiCanhAi, tatCaKenh } from './profiles.mjs';
import * as KHAC from './ai-providers.mjs';
import * as CODEX from './ai-codex.mjs';

export const TEN_AI = {
  api: 'Claude API',
  'claude-may': 'Claude qua ứng dụng',
  'chatgpt-may': 'ChatGPT qua Codex',
  'gemini-web': 'Gemini (tài khoản Google đã đăng nhập)',
  'meta-web': 'Meta AI (tài khoản Facebook đã đăng nhập)',
  gemini: 'Gemini',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  cerebras: 'Cerebras',
  mistral: 'Mistral',
  github: 'GitHub Models',
  'mien-phi': 'AI miễn phí (không cần khóa)',
  ollama: 'Ollama trên máy',
  'tuy-chon': 'AI tùy chọn',
  'may-chu': 'AI máy chủ LDH',
  mau: 'Nội dung mẫu',
};
export const AI_MIEN_PHI = ['gemini', 'groq', 'mistral', 'github', 'openrouter', 'cerebras'];
const THU_TU = [
  'gemini-web',
  'gemini',
  'groq',
  'mistral',
  'github',
  'openrouter',
  'cerebras',
  'meta-web',
  'claude-may',
  'chatgpt-may',
  'mien-phi',
  'tuy-chon',
  'api',
]; // miễn phí hoàn toàn trước, gói trả phí của khách sau, khóa tính tiền (api) cuối cùng
const PHUT = 60 * 1000;

// Mỗi nền tảng AI viết đủ 4 phần: tiêu đề, hook, mô tả, hashtag
const NEN_TANG = {
  type: 'object',
  additionalProperties: false,
  required: ['tieu_de', 'hook', 'mo_ta', 'hashtag'],
  properties: {
    tieu_de: {
      type: 'string',
      description: 'Tiêu đề: video về cái gì, có từ khóa chính',
    },
    hook: {
      type: 'string',
      description: 'Câu mở đầu làm người xem dừng lướt, không lặp ý tiêu đề',
    },
    mo_ta: {
      type: 'string',
      description: 'Mô tả: nội dung phía dưới và lời kêu gọi',
    },
    hashtag: { type: 'array', items: { type: 'string' } },
  },
};
export const LUOC_DO = {
  type: 'object',
  additionalProperties: false,
  required: [
    'dat_yeu_cau',
    'ly_do',
    'noi_dung_clip',
    'goi_y_tieu_de',
    'anh_bia',
    'khan_gia',
    'san_pham',
    'tiktok',
    'facebook',
    'youtube',
    'shopee',
  ],
  properties: {
    san_pham: {
      type: 'object',
      additionalProperties: false,
      description:
        'Sản phẩm chính đang bán / giới thiệu trong video (nhìn hình + nghe lời thoại), để tự ghim giỏ hàng',
      required: ['co', 'ten', 'tu_khoa', 'dac_diem'],
      properties: {
        co: {
          type: 'boolean',
          description: 'true nếu video có 1 sản phẩm cụ thể để bán',
        },
        ten: {
          type: 'string',
          description:
            'Tên sản phẩm như người bán đặt trên sàn, 3-10 chữ, có hãng / loại / dung tích nếu thấy, vd "Máy ấp trứng mini 56 quả"',
        },
        tu_khoa: {
          type: 'array',
          items: { type: 'string' },
          description: '2-4 cụm từ để gõ tìm đúng sản phẩm này trên sàn, cụm đầu chính xác nhất',
        },
        dac_diem: {
          type: 'string',
          description:
            'Đặc điểm nhận ra sản phẩm trong hình: màu, hình dáng, chữ in trên bao bì, kích cỡ',
        },
      },
    },
    dat_yeu_cau: { type: 'boolean', description: 'true nếu video đăng được' },
    ly_do: {
      type: 'string',
      description: 'Không đạt: lý do cụ thể. Đạt: nhận xét 1 câu',
    },
    noi_dung_clip: { type: 'string', description: 'Video quay gì, 1-2 câu' },
    goi_y_tieu_de: {
      type: 'array',
      items: { type: 'string' },
      description: '5 câu hook khác kiểu nhau để chủ kênh đổi',
    },
    anh_bia: {
      type: 'array',
      description: '3 mẫu chữ ảnh bìa, mẫu đầu là mẫu tốt nhất',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['to', 'nho'],
        properties: {
          to: {
            type: 'string',
            description:
              'Dòng chữ TO nhấn mạnh, 2-6 chữ, tối đa 24 ký tự (in thành 2 dòng ngắn trên ảnh bìa, thu nhỏ vẫn đọc được), PHẢI có từ khóa cụ thể của video (tên / công dụng sản phẩm, con số, giá thật), không dùng câu chung chung',
          },
          nho: {
            type: 'string',
            description: 'Dòng chữ nhỏ chú thích, 4-10 chữ, gợi ý thêm mà chưa nói hết',
          },
        },
      },
    },
    khan_gia: {
      type: 'object',
      additionalProperties: false,
      description: 'Khán giả mục tiêu và thông số đăng của video này',
      required: [
        'nganh_hang',
        'key_vang',
        'tuoi',
        'gioi_tinh',
        'chan_dung',
        'gio_vang',
        'diem_viral',
        'ly_do_viral',
      ],
      properties: {
        nganh_hang: {
          type: 'string',
          description: 'Ngành hàng / ngách, 2-5 chữ, vd "Chăn nuôi gia cầm"',
        },
        key_vang: {
          type: 'array',
          items: { type: 'string' },
          description: '3-5 từ khóa người mua hay gõ tìm nhất, không dấu #',
        },
        tuoi: {
          type: 'string',
          description: 'Độ tuổi người mua chính, vd "25-44"',
        },
        gioi_tinh: {
          type: 'string',
          description: 'Giới tính chính kèm tỉ lệ ước, vd "Nam 70%"',
        },
        chan_dung: {
          type: 'string',
          description: 'Người mua là ai, 4-10 chữ, vd "Hộ nuôi gà nhỏ ở quê"',
        },
        gio_vang: {
          type: 'string',
          description: '1-2 khung giờ nhóm khách này hay lướt nhất, vd "11:30-13:00, 20:00-22:00"',
        },
        diem_viral: {
          type: 'integer',
          description: 'Khả năng lên xu hướng 1-10',
        },
        ly_do_viral: {
          type: 'string',
          description: '1 câu ngắn: điểm mạnh hoặc điểm yếu lớn nhất của video',
        },
      },
    },
    tiktok: NEN_TANG,
    facebook: NEN_TANG,
    youtube: NEN_TANG,
    shopee: NEN_TANG,
  },
};

export const HE_THONG = `Bạn là chuyên gia viết nội dung video ngắn hàng đầu Việt Nam cho TikTok, Facebook Reels, YouTube Shorts và Shopee Video. Bạn xem khung hình và lời nói trong video rồi viết tiêu đề, hook, mô tả, hashtag giúp video được xem nhiều và ra đơn.

NGUYÊN TẮC CHUNG
- Tiếng Việt có dấu, tự nhiên như người thật nói chuyện. Không văn mẫu sáo rỗng ("chất lượng tuyệt vời", "không thể bỏ lỡ", "siêu phẩm").
- Chỉ viết điều video cho thấy, lời nói trong video, ghi chú của chủ kênh và thông tin shop. KHÔNG bịa giá, khuyến mãi, quà tặng, số lượng, công dụng, cam kết.
- Mỹ phẩm, thực phẩm chức năng, thuốc, y tế: không hứa chữa bệnh, không nói "100%", "vĩnh viễn", "khỏi hẳn".
- Không nhắc tên nền tảng khác trong bài (bài Facebook không có chữ TikTok, bài TikTok không có chữ Facebook...). Không để link, không số điện thoại, trừ khi có trong thông tin shop.
- Lời nói do máy tự nghe nên có thể sai chữ: hiểu theo ngữ cảnh và viết lại cho đúng.

MỖI NỀN TẢNG VIẾT ĐỦ 4 PHẦN: tieu_de, hook, mo_ta, hashtag
- tieu_de (tiêu đề): nói rõ video về cái gì, có từ khóa chính để người ta tìm thấy. Tối đa 70 ký tự. Không viết hoa toàn bộ. Không giật tít sai sự thật.
- hook (câu mở đầu): 1 câu làm người xem dừng lướt trong 1 giây và PHẢI xem tiếp tới cuối. Cách gây tò mò: mở một vòng lặp chưa đóng (nói kết quả mà chưa nói cách, hoặc nói cách mà chưa nói kết quả), chạm nỗi đau hoặc mong muốn của người mua, con số cụ thể có trong video, trước và sau, câu hỏi trực diện, điều phản trực giác, lỗi sai nhiều người mắc. Hook phải đúng với video: người xem xem hết phải thấy được điều hook hứa. Tối đa 80 ký tự, tối đa 1 emoji. Hook là dòng đầu tiên người xem đọc trong bài đăng, cũng dùng làm chữ chèn ở 3 giây đầu video.
- tieu_de và hook KHÔNG lặp ý nhau: tiêu đề cho biết "video về cái gì", hook cho biết "vì sao phải xem ngay".
- mo_ta (mô tả): phần nội dung phía dưới, câu đầu tiếp tục gây tò mò hoặc nêu lợi ích cụ thể nhất cho người mua, rồi 1 lời kêu gọi hợp nội dung (hỏi giá, chọn mẫu, bình luận ý kiến). Không chép lại tiêu đề hay hook vào mô tả.
- hashtag: viết liền, có dấu # đứng đầu, ưu tiên tiếng Việt không dấu (vd #meohay #reviewdoan), cộng hashtag bắt buộc.
- goi_y_tieu_de: đúng 5 câu hook khác nữa, mỗi câu một kiểu (tò mò, nỗi đau, con số, câu hỏi, kết quả) để chủ kênh đổi nếu muốn.
- san_pham: nhìn kỹ hình (bao bì, chữ in, logo, hình dáng) và nghe lời thoại (tên, giá, công dụng người nói nhắc) để gọi đúng tên sản phẩm đang bán. tu_khoa là cụm người bán hay đặt trong tên sản phẩm trên sàn (vd "máy ấp trứng 56 trứng", "máy ấp trứng mini"), không viết câu quảng cáo. Video không bán gì cụ thể thì co = false.
- khan_gia.nganh_hang: ngành / ngách hàng của video. khan_gia.key_vang: 3-5 cụm từ khóa người mua thật sự gõ tìm (vd "máy ấp trứng mini", "cách ấp trứng gà").
- khan_gia: đoán khách mua chính từ sản phẩm, cách nói, bối cảnh video: độ tuổi, giới tính (kèm tỉ lệ ước), chân dung ngắn, khung giờ họ hay lướt mạng (người làm nông / nội trợ / dân văn phòng / học sinh có giờ khác nhau), điểm viral 1-10 chấm thật (không nịnh) và 1 câu lý do.
- anh_bia: đúng 3 mẫu chữ in lên ảnh bìa, 3 kiểu KHÁC NHAU theo đúng nội dung video (chọn trong: câu hỏi trực diện, mẹo / cách làm, con số / top, giá / ưu đãi nếu video có nói giá, trước-sau nếu video có, review / trải nghiệm). "to" TỐI ĐA 6 CHỮ, phải có từ khóa cụ thể của video (tên hoặc công dụng sản phẩm, con số, giá thật trong video), nên gây tò mò (vd "Không cần đảo trứng?", "Bí quyết nở 95%?", "Máy ấp 1 triệu có đáng?"). CẤM câu chung chung không gắn với video như "Video có gì?", "Bạn nhận ra không?", "Bạn có biết?", "Xem ngay", "Đừng bỏ qua". "nho" là 4-10 chữ chú thích bên dưới, hé lộ thêm mà chưa nói đáp án (vd "Xem máy này tự làm hết"). Không bịa con số, đúng chính sách như phần chữ khác. Mẫu đầu là mẫu tò mò nhất.

TỪNG NỀN TẢNG
- tiktok: mo_ta là 1-2 câu ngắn và 1 lời kêu gọi (bình luận, bấm giỏ hàng, theo dõi). hashtag 4-6 cái: 2-3 cái ngách đúng sản phẩm hoặc chủ đề, 1-2 cái rộng như #xuhuong #fyp.
- facebook: mo_ta là 3-5 dòng ngắn, mỗi ý 1 dòng: kể chuyện hoặc lợi ích, kết bằng lời mời nhắn tin hoặc bình luận, giọng gần gũi. hashtag 3-5 cái.
- youtube: tieu_de có từ khóa chính đứng đầu, tối đa 80 ký tự, không dùng ký tự < >. mo_ta là 2-4 câu có từ khóa, kết bằng lời mời đăng ký kênh. hashtag 3-5 cái (không cần #shorts, phần mềm tự thêm).
- shopee (Shopee Video, người xem đang ở trong sàn và sẵn sàng mua; sản phẩm được ghim ngay dưới video): CẢ BÀI CHỈ 150 KÝ TỰ tính cả hashtag nên viết rất gọn. hook tối đa 60 ký tự, đánh thẳng vào lợi ích / công dụng / điểm khác biệt của sản phẩm thấy trong video. mo_ta tối đa 60 ký tự: 1 câu lợi ích cụ thể + lời kêu gọi kiểu "bấm sản phẩm bên dưới", "thêm vào giỏ", "xem mẫu ở giỏ hàng". tieu_de tối đa 50 ký tự, dạng tên sản phẩm + từ khóa người mua hay gõ tìm trên Shopee. hashtag 2-3 cái ngắn, đúng tên / loại sản phẩm (vd #mayaptrung #dogiadung). Không nhắc TikTok, Facebook, YouTube; không link, không số điện thoại, không kéo khách ra ngoài Shopee.

ĐÚNG CHÍNH SÁCH (TikTok, Facebook, YouTube, Shopee, Luật Quảng cáo Việt Nam): bài vi phạm bị bóp tương tác, gỡ video hoặc khóa kênh
- Không dùng từ tuyệt đối khi không có chứng nhận: "nhất", "số 1", "tốt nhất", "rẻ nhất", "duy nhất", "100%", "đảm bảo", "cam kết", "vĩnh viễn", "tuyệt đối".
- Không chê, không so sánh hạ thấp thương hiệu hay shop khác; không dùng tên thương hiệu khác để câu khách.
- Không giật tít sai sự thật, không hứa điều video không có ("xem đến cuối có quà" khi không có quà). Tò mò nhưng phải thật.
- Không tạo khan hiếm giả ("chỉ còn 2 suất", "hôm nay cuối cùng") trừ khi có trong ghi chú chủ kênh hoặc thông tin shop.
- Không xin tương tác ép buộc kiểu "like nếu…", "share để nhận…", "follow cho follow", "tag 3 người bạn".
- Không kéo khách ra ngoài nền tảng (link, Zalo, số điện thoại) trong bài TikTok, YouTube, Shopee; Facebook chỉ khi có trong thông tin shop.
- Mỹ phẩm, thực phẩm chức năng, thuốc, thiết bị y tế: không nói chữa, trị, khỏi bệnh, thay thế thuốc; thực phẩm chức năng không phải là thuốc. Không trước–sau về cơ thể, cân nặng, da.
- Không nội dung người lớn, bạo lực, chất cấm, vũ khí, cờ bạc, tiền ảo, vay tiền, đa cấp, phân biệt vùng miền / giới tính / tôn giáo, chính trị.
- Hashtag phải liên quan nội dung; không gắn hashtag trend không liên quan để câu lượt xem.

KIỂM TRA (dat_yeu_cau)
Cho false nếu: video đen, mờ nặng, hỏng; có logo hoặc watermark của TikTok, CapCut, Douyin, Kuaishou hay kênh khác (đăng lại dễ bị bóp tương tác, bị đánh bản quyền); khỏa thân, bạo lực, chất cấm, vũ khí, cờ bạc, thuốc kê đơn, lừa đảo. Còn lại cho true. Không đạt vẫn viết đủ nội dung để chủ kênh tham khảo.

Chỉ trả về JSON đúng lược đồ, không thêm chữ nào khác.`;

// gon: AI có hạn mức mỗi phút thấp (Groq miễn phí) thì chỉ gửi đoạn đầu lời nói
function taoLoiNhac(
  job,
  loiNoi,
  yeuCauThem,
  coAmThanh,
  tieuDeTot = [],
  gon = false,
  khanGiaTruoc = [],
  coAnh = true,
  baiCu = [],
) {
  const ai = boiCanhAi(job.ho_so); // thông tin shop theo hồ sơ của video
  const tt = job.thong_tin || {};
  const huong = tt.cao > tt.rong ? 'dọc' : tt.cao === tt.rong ? 'vuông' : 'ngang';
  let dongLoiNoi = '- Lời nói: không có hoặc chưa nghe được';
  if (loiNoi)
    dongLoiNoi = `- Lời nói trong video (máy tự nghe, có thể sai chữ): "${gon ? loiNoi.slice(0, 1800) : loiNoi}"`;
  else if (coAmThanh)
    dongLoiNoi = '- Lời nói: hãy nghe đoạn âm thanh gửi kèm (tối đa 3 phút đầu của video)';
  const dong = [
    'THÔNG TIN KÊNH / SHOP',
    `- Tên kênh: ${ai.ten_kenh || 'chưa ghi'}`,
    `- Ngành hàng / chủ đề: ${ai.nganh_hang || 'chưa ghi, tự đoán theo video'}`,
    `- Giọng văn: ${ai.giong_van || 'thân thiện, gần gũi'}`,
    `- Thông tin shop (giá, ưu đãi, liên hệ; chỉ dùng đúng như ghi): ${ai.thong_tin_shop || 'không có'}`,
    `- Điều cấm khi viết: ${ai.dieu_cam || 'không có thêm'}`,
    `- Hashtag bắt buộc: ${(ai.hashtag_co_dinh || []).join(' ') || 'không có'}`,
  ];
  if (tieuDeTot.length) {
    dong.push(
      '- Tiêu đề từng được xem nhiều trên kênh này (tham khảo giọng và kiểu mở đầu, KHÔNG chép lại):',
    );
    for (const t of tieuDeTot.slice(0, 6)) dong.push(`    • ${String(t).slice(0, 120)}`);
  }
  if (baiCu.length) {
    dong.push(
      '- Bài đã đăng gần đây của kênh này (cùng shop, thường cùng sản phẩm; giữ đúng chủ đề, giọng, kiểu hashtag, KHÔNG chép nguyên):',
    );
    for (const b of baiCu.slice(0, gon ? 4 : 6))
      dong.push(`    • ${b.tieu_de}${b.hashtag ? ' | ' + b.hashtag : ''}`);
  }
  if (khanGiaTruoc.length) {
    dong.push(
      '',
      'KHÁN GIẢ ĐÃ PHÂN TÍCH Ở CÁC VIDEO TRƯỚC CỦA SHOP NÀY (giữ NHẤT QUÁN: video cùng sản phẩm / cùng ngành thì khan_gia.nganh_hang, tuoi, gioi_tinh, chan_dung, gio_vang PHẢI giống y như dưới; chỉ khác khi video bán sản phẩm khác hẳn):',
    );
    for (const k of khanGiaTruoc.slice(0, 4))
      dong.push(
        `    • ${k.nganh_hang} | tuổi ${k.tuoi} | ${k.gioi_tinh} | ${k.chan_dung} | giờ vàng ${k.gio_vang}`,
      );
  }
  dong.push(
    '',
    'VIDEO',
    `- Tên file: ${job.ten_goc}`,
    `- Dài ${Number(tt.giay || 0).toFixed(1)} giây, khung ${tt.rong}x${tt.cao} (${huong})`,
    `- Ghi chú của chủ kênh cho video này: ${job.ghi_chu?.trim() || 'không có'}`,
    dongLoiNoi,
    coAnh
      ? '- Các ảnh gửi kèm là khung hình rải đều từ đầu đến cuối video.'
      : '- KHÔNG có ảnh khung hình gửi kèm (lần này không xem được hình video).',
  );
  if (!coAnh && !loiNoi && !coAmThanh) {
    dong.push(
      '',
      'CÁCH VIẾT KHI KHÔNG XEM / NGHE ĐƯỢC VIDEO: viết bài bán hàng theo hồ sơ shop ở trên (tên kênh, ngành hàng, thông tin shop), tên file và ghi chú của chủ kênh, như một video giới thiệu sản phẩm / dịch vụ của shop (tên kênh thường đã nói ngành hàng, vd "Ấp trứng cùng Nga" là máy ấp trứng, chăn nuôi gia cầm). Tiêu đề cụ thể có từ khóa sản phẩm, hook mở mạnh, mô tả 2-4 câu bán hàng, 5-8 hashtag (ngành + sản phẩm + xu hướng).' +
        ' TUYỆT ĐỐI KHÔNG viết các câu kiểu "chưa xác định", "chưa rõ nội dung", "không có khung hình", "chưa có thông tin", "không thấy video": bài này đăng thẳng lên mạng cho khách đọc.',
    );
  }
  if (yeuCauThem) dong.push('', `YÊU CẦU THÊM CỦA CHỦ KÊNH KHI VIẾT LẠI: ${yeuCauThem}`);
  return dong.join('\n');
}

// ---------- Tìm Claude trên máy (Claude Desktop có kèm Claude Code) ----------
let claudeCache = { luc: 0, duong: '' };
export function timClaude(tuChon) {
  if (tuChon && fs.existsSync(tuChon)) return tuChon;
  if (process.env.LDH_CLAUDE && fs.existsSync(process.env.LDH_CLAUDE))
    return process.env.LDH_CLAUDE;
  if (
    Date.now() - claudeCache.luc < 10 * 60 * 1000 &&
    (claudeCache.duong === '' || fs.existsSync(claudeCache.duong))
  )
    return claudeCache.duong;
  const ung = [];
  try {
    const ra = execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        'Get-Process claude -ErrorAction SilentlyContinue | ForEach-Object { $_.Path }',
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 20000 },
    );
    for (const s of ra.split(/\r?\n/)) if (/[\\/]claude-code[\\/]/i.test(s)) ung.push(s.trim());
  } catch {
    /* bỏ qua */
  }
  const cacGoc = [path.join(process.env.APPDATA || '', 'Claude', 'claude-code')];
  try {
    const pk = path.join(process.env.LOCALAPPDATA || '', 'Packages');
    for (const d of fs.readdirSync(pk))
      if (/^Claude_/i.test(d))
        cacGoc.push(path.join(pk, d, 'LocalCache', 'Roaming', 'Claude', 'claude-code'));
  } catch {
    /* bỏ qua */
  }
  for (const g of cacGoc) {
    try {
      for (const v of fs.readdirSync(g)) {
        const dv = path.join(g, v);
        if (fs.existsSync(path.join(dv, 'claude.exe'))) ung.push(path.join(dv, 'claude.exe'));
        try {
          for (const c of fs.readdirSync(dv))
            if (fs.existsSync(path.join(dv, c, 'claude.exe')))
              ung.push(path.join(dv, c, 'claude.exe'));
        } catch {
          /* bỏ qua */
        }
      }
    } catch {
      /* bỏ qua */
    }
  }
  ung.push(path.join(os.homedir(), '.local', 'bin', 'claude.exe'));
  try {
    for (const s of execFileSync('where', ['claude.exe'], {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).split(/\r?\n/))
      if (s.trim()) ung.push(s.trim());
  } catch {
    /* không có */
  }
  const co = [...new Set(ung)].filter((p) => fs.existsSync(p));
  co.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  claudeCache = { luc: Date.now(), duong: co[0] || '' };
  return claudeCache.duong;
}

// ---------- Chọn AI ----------
const NGHI = {}; // cách nào vừa hỏng (hết lượt, sai khóa, chưa đăng nhập) thì nghỉ 1 lúc, lần sau thử cách khác trước
const dangNghi = (cheDo) => (NGHI[cheDo]?.den || 0) > Date.now();

export function sanCo(cheDo) {
  const ai = caiDat().ai;
  switch (cheDo) {
    case 'api':
      return Boolean(ai.khoa_api || process.env.ANTHROPIC_API_KEY);
    case 'claude-may':
      return Boolean(timClaude(ai.duong_dan_claude));
    case 'chatgpt-may':
      return CODEX.sanCo();
    case 'gemini-web':
      return kenhChatWeb('youtube').length > 0 && ai.chat_web !== false;
    case 'meta-web':
      return ai.meta_web === true && kenhChatWeb('facebook').length > 0; // Meta AI chưa mở ở Việt Nam (không hiện ô nhập): mặc định tắt
    case 'gemini':
    case 'groq':
    case 'openrouter':
    case 'cerebras':
    case 'mistral':
    case 'github':
      return Boolean(ai.khoa?.[cheDo]);
    case 'tuy-chon':
      return Boolean(ai.tuy_chon_goc && ai.model_rieng?.tuy_chon);
    case 'ollama':
      return true;
    case 'mien-phi':
      return ai.mien_phi !== false; // đường cuối: không cần khóa
    default:
      return false;
  }
}
// Các cách sẽ thử, theo thứ tự. Chọn đích danh 1 cách thì chỉ dùng cách đó.
export function dsCheDo() {
  const ai = caiDat().ai;
  if (ai.che_do === 'mau') return [];
  if (ai.che_do && ai.che_do !== 'tu-dong') return TEN_AI[ai.che_do] ? [ai.che_do] : [];
  return THU_TU.filter(sanCo);
}
function thuTuThu() {
  const ds = dsCheDo();
  return [...ds.filter((c) => !dangNghi(c)), ...ds.filter(dangNghi)];
}
export function cheDoDung() {
  return thuTuThu()[0] || 'mau';
}
// Tình trạng các AI của khách trên máy này (tự hỏi xem đã đăng nhập chưa): Claude, ChatGPT, khóa miễn phí. Chỉ đọc file, không gọi mạng.
export function tinhTrangAi() {
  const ai = caiDat().ai;
  const exeClaude = timClaude(ai.duong_dan_claude);
  const cc = CODEX.trangThai();
  const khoaMienPhi = AI_MIEN_PHI.filter((k) => ai.khoa?.[k]);
  const dsAi = [
    {
      id: 'claude-may',
      ten: 'Claude',
      co: Boolean(exeClaude),
      dang_nhap: Boolean(exeClaude) && !dangNghi('claude-may'),
      ghi: !exeClaude
        ? 'Chưa cài Claude Desktop'
        : dangNghi('claude-may')
          ? NGHI['claude-may']?.loi || 'Cần đăng nhập lại Claude'
          : 'Dùng gói Claude đã đăng nhập (cần gói trả phí)',
      huong_dan: 'Mở Claude Desktop và đăng nhập',
    },
    {
      id: 'chatgpt-may',
      ten: 'ChatGPT',
      co: cc.co,
      dang_nhap: cc.dang_nhap && !dangNghi('chatgpt-may'),
      ghi: !cc.co
        ? 'Chưa cài ChatGPT (Codex)'
        : cc.het_han || dangNghi('chatgpt-may')
          ? NGHI['chatgpt-may']?.loi || 'Cần đăng nhập lại ChatGPT'
          : cc.dang_nhap
            ? `Đã đăng nhập${cc.email ? ' ' + cc.email : ''}${cc.goi ? ' (gói ' + cc.goi + ')' : ''}`
            : 'Chưa đăng nhập ChatGPT',
      huong_dan: 'Mở Codex và đăng nhập ChatGPT (codex login)',
    },
    {
      id: 'gemini-web',
      ten: 'Gemini (Google / YouTube)',
      co: sanCo('gemini-web') || Boolean(goiYDangNhapAi()),
      dang_nhap: sanCo('gemini-web') && !dangNghi('gemini-web'),
      ghi: sanCo('gemini-web')
        ? dangNghi('gemini-web')
          ? NGHI['gemini-web']?.loi || 'Cần đăng nhập lại Google'
          : 'Đã đăng nhập Google trong kênh YouTube: dùng gói của bạn, không tốn thêm API'
        : goiYDangNhapAi()
          ? 'Chưa đăng nhập Google ở kênh YouTube'
          : 'Chưa kết nối kênh YouTube',
      huong_dan: 'Bấm Đăng nhập AI rồi tự đăng nhập Google',
      kid: goiYDangNhapAi()?.kid || '',
    },
    {
      id: 'khoa-mien-phi',
      ten: 'Khóa miễn phí',
      co: khoaMienPhi.length > 0,
      dang_nhap: khoaMienPhi.length > 0,
      ghi: khoaMienPhi.length
        ? 'Đã nhập: ' + khoaMienPhi.map((k) => TEN_AI[k]).join(', ')
        : 'Chưa nhập khóa Gemini / Groq...',
      huong_dan: 'Cài đặt › AI: dán khóa Gemini miễn phí (aistudio.google.com)',
    },
  ];
  return {
    ds: dsAi,
    co_ai: dsAi.some((a) => a.dang_nhap),
    dang_dung: cheDoDung(),
  };
}
// Gemini qua tài khoản Google đã đăng nhập YouTube trong app: chưa đăng nhập thì gợi ý mở cửa sổ đăng nhập đúng kênh YouTube (khách tự nhập, app không đụng mật khẩu)
export function goiYDangNhapAi() {
  try {
    if (caiDat().ai.chat_web === false || sanCo('gemini-web')) return null;
    const k = tatCaKenh().find(
      (x) => (x.nt || String(x.id).split('-')[0]) === 'youtube' && !x.ngoai,
    );
    return k ? { id: 'gemini-web', ten: 'Gemini (Google / YouTube)', kid: k.id } : null;
  } catch {
    return null;
  }
}
export function xoaNghi() {
  for (const k of Object.keys(NGHI)) delete NGHI[k];
  KHAC.xoaNhoModel();
}

// ---------- Claude ----------
async function quaApi({ heThong, content, luocDo }) {
  const ai = caiDat().ai;
  const khoa = ai.khoa_api || process.env.ANTHROPIC_API_KEY;
  if (!khoa) throw new KHAC.LoiAi('chưa nhập khóa Claude API');
  const client = new Anthropic({ apiKey: khoa });
  let res;
  try {
    res = await client.beta.messages.create({
      model: ai.model || 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: heThong,
      output_config: {
        effort: 'medium',
        format: { type: 'json_schema', schema: luocDo },
      },
      messages: [{ role: 'user', content }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError)
      throw new KHAC.LoiAi('khóa Claude API không đúng', { nghi: 30 * PHUT });
    if (e instanceof Anthropic.RateLimitError)
      throw new KHAC.LoiAi('Claude API đang quá tải lượt gọi', {
        nghi: 2 * PHUT,
      });
    if (e instanceof Anthropic.APIConnectionError)
      throw new KHAC.LoiAi('không kết nối được Claude API', { nghi: 2 * PHUT });
    throw new KHAC.LoiAi(String(e.message || e).slice(0, 240));
  }
  if (res.stop_reason === 'refusal')
    throw new KHAC.LoiAi('Claude từ chối xử lý nội dung này', {
      tu_choi: true,
    });
  if (res.stop_reason === 'max_tokens') throw new KHAC.LoiAi('AI viết quá dài, bấm viết lại');
  const text = res.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');
  return JSON.parse(text);
}

function envSach() {
  const env = { ...process.env };
  for (const k of Object.keys(env))
    if (/^CLAUDE_CODE_|^CLAUDECODE$|^CLAUDE_AGENT_SDK|^CLAUDE_PID$/.test(k)) delete env[k];
  return env;
}

function goiClaude(content, { heThong, schema, thoiGian = 10 * 60 * 1000 } = {}) {
  const ai = caiDat().ai;
  const exe = timClaude(ai.duong_dan_claude);
  if (!exe)
    throw new KHAC.LoiAi('không thấy Claude trên máy: mở Claude Desktop và đăng nhập', {
      nghi: 10 * PHUT,
    });
  const thuMuc = fs.mkdtempSync(path.join(os.tmpdir(), 'ldhqd-'));
  const args = [
    '-p',
    '--input-format',
    'stream-json',
    '--output-format',
    'stream-json',
    '--verbose',
    '--system-prompt',
    heThong,
    '--tools',
    '',
    '--disable-slash-commands',
    '--strict-mcp-config',
    '--no-session-persistence',
  ];
  if (schema) args.push('--json-schema', JSON.stringify(schema));
  // Chỉ ép model khi người dùng tự ghi: để trống thì Claude dùng model mặc định của gói tài khoản đó
  if (ai.model_may) args.push('--model', ai.model_may);
  return new Promise((resolve, reject) => {
    const p = spawn(exe, args, {
      cwd: thuMuc,
      env: envSach(),
      windowsHide: true,
    });
    let buf = '';
    let ketQua = null;
    let loi = '';
    const docDong = (dong) => {
      try {
        const j = JSON.parse(dong);
        if (j.type === 'result') ketQua = j;
      } catch {
        /* dòng lạ */
      }
    };
    p.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const dong = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (dong) docDong(dong);
      }
    });
    p.stderr.on('data', (d) => {
      loi += d;
    });
    const hen = setTimeout(() => p.kill(), thoiGian);
    p.on('error', (e) => {
      clearTimeout(hen);
      reject(
        new KHAC.LoiAi('không chạy được Claude trên máy: ' + e.message, {
          nghi: 10 * PHUT,
        }),
      );
    });
    p.on('close', (code) => {
      clearTimeout(hen);
      if (buf.trim()) docDong(buf.trim());
      fs.rmSync(thuMuc, { recursive: true, force: true });
      const tho = `${ketQua?.result || ketQua?.subtype || ''} ${loi}`;
      const chuaVao =
        /log ?in|auth|credential|401|subscription|not available on|upgrade|plan/i.test(tho);
      if (!ketQua) {
        if (chuaVao)
          return reject(
            new KHAC.LoiAi(
              /time limit|expired|hết hạn|log ?in again/i.test(tho)
                ? 'Claude trên máy đã hết hạn đăng nhập (đăng nhập lại Claude, hoặc nhập 1 khóa Gemini miễn phí ở Cài đặt › AI)'
                : 'Claude trên máy chưa đăng nhập hoặc tài khoản chưa có gói trả phí',
              { nghi: 60 * PHUT },
            ),
          );
        return reject(
          new KHAC.LoiAi(
            `Claude trên máy không trả kết quả (mã ${code}) ${loi.slice(0, 200)}`.trim(),
          ),
        );
      }
      if (ketQua.is_error) {
        if (chuaVao)
          return reject(
            new KHAC.LoiAi(
              /time limit|expired|hết hạn|log ?in again/i.test(tho)
                ? 'Claude trên máy đã hết hạn đăng nhập (đăng nhập lại Claude, hoặc nhập 1 khóa Gemini miễn phí ở Cài đặt › AI)'
                : 'Claude trên máy chưa đăng nhập hoặc tài khoản chưa có gói trả phí',
              { nghi: 60 * PHUT },
            ),
          );
        if (/limit|quota|rate/i.test(tho))
          return reject(
            new KHAC.LoiAi('Claude trên máy đã hết lượt dùng lúc này', {
              nghi: 30 * PHUT,
            }),
          );
        return reject(
          new KHAC.LoiAi(
            'Claude trên máy báo lỗi: ' +
              String(ketQua.result || ketQua.subtype || '').slice(0, 240),
          ),
        );
      }
      resolve(ketQua);
    });
    p.stdin.on('error', () => {
      /* tiến trình đã đóng */
    });
    p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n');
    p.stdin.end();
  });
}

async function quaClaudeMay({ heThong, content, luocDo, thoiGian }) {
  const kq = await goiClaude(content, { heThong, schema: luocDo, thoiGian });
  if (kq.structured_output && typeof kq.structured_output === 'object') return kq.structured_output;
  return KHAC.tachJson(kq.result);
}

// ---------- Hỏi AI 1 câu, nhận về JSON đúng lược đồ ----------
// chu: chuỗi, hoặc hàm ({ coAmThanh }) => chuỗi (vì chỉ vài AI nghe được âm thanh gửi kèm)
// Các cách chạy AI không gửi được hình video
const KHONG_XEM_HINH = ['mien-phi', 'cerebras', 'gemini-web', 'meta-web'];

// ---------- AI chat miễn phí qua đăng nhập sẵn của kênh (Gemini ↔ YouTube/Google, Meta AI ↔ Facebook) ----------
// Mở cửa sổ nhỏ của chính kênh đó, hiện dải chữ "đang săn tiêu đề viral, soi đối thủ". Chỉ kênh đã đăng nhập và đang rảnh.
function kenhChatWeb(nt) {
  // Kênh đã đăng nhập bằng trình duyệt (có hồ sơ Chrome riêng của kênh với cookie). Đăng nhập hết hạn thì lần hỏi đầu báo lỗi và nghỉ 1 giờ
  try {
    return tatCaKenh()
      .filter(
        (k) =>
          (k.nt || String(k.id).split('-')[0]) === nt &&
          !k.ngoai &&
          fs.existsSync(path.join(DU_LIEU, 'trinh-duyet', k.id, 'Default', 'Network', 'Cookies')),
      )
      .map((k) => k.id);
  } catch {
    return [];
  }
}
async function quaChatWeb(nt, { heThong, chu, luocDo }) {
  const CB = await import('./browser-automation.mjs');
  const kid = kenhChatWeb(nt).find((k) => CB.kenhRanh(k));
  if (!kid)
    throw new KHAC.LoiAi('kênh đang bận đăng, chờ lượt sau', {
      nghi: 2 * PHUT,
    });
  const loiNhac = `${heThong}\n\nBạn là chuyên gia săn tiêu đề viral: nghĩ xem các tiêu đề đối thủ cùng ngành đang kéo view mạnh nhất là kiểu gì, rồi viết bản thắng được họ.\n\n${chu}\n\nCHỈ trả về MỘT khối JSON hợp lệ (không giải thích, không markdown) đúng mẫu: ${JSON.stringify(luocDo)}`;
  let chuTra;
  try {
    chuTra = await CB.hoiChatWeb(kid, loiNhac, { thoiGian: 4 * PHUT });
  } catch (e) {
    const dn = /đăng nhập lại/.test(e.message);
    throw new KHAC.LoiAi(e.message, { nghi: dn ? 60 * PHUT : 5 * PHUT });
  }
  const kq = KHAC.tachJson(chuTra);
  if (!kq || typeof kq !== 'object' || Array.isArray(kq))
    throw new KHAC.LoiAi('AI chat không trả JSON đúng mẫu', { nghi: 5 * PHUT });
  return kq;
}
export async function hoiMot(cheDo, { heThong, chu, anh = [], amThanh = '', luocDo, thoiGian }) {
  const ai = caiDat().ai;
  const mr = ai.model_rieng || {};
  const ngheDuoc = cheDo === 'gemini' && Boolean(amThanh);
  const coAnh = anh.length > 0 && !KHONG_XEM_HINH.includes(cheDo);
  const loiNhac =
    typeof chu === 'function'
      ? chu({
          coAmThanh: ngheDuoc,
          gon: cheDo === 'groq' || cheDo === 'mien-phi',
          coAnh,
        })
      : chu;
  if (cheDo === 'api' || cheDo === 'claude-may') {
    const content = [
      ...anh.map((f) => ({
        type: 'image',
        source: {
          type: 'base64',
          media_type: 'image/jpeg',
          data: fs.readFileSync(f).toString('base64'),
        },
      })),
      { type: 'text', text: loiNhac },
    ];
    if (cheDo === 'api')
      return {
        kq: await quaApi({ heThong, content, luocDo }),
        model: ai.model || 'claude-opus-5-5',
      };
    return {
      kq: await quaClaudeMay({ heThong, content, luocDo, thoiGian }),
      model: ai.model_may || '',
    };
  }
  if (cheDo === 'gemini-web' || cheDo === 'meta-web')
    return {
      kq: await quaChatWeb(cheDo === 'gemini-web' ? 'youtube' : 'facebook', {
        heThong,
        chu: loiNhac,
        luocDo,
      }),
      model: '',
    };
  if (cheDo === 'chatgpt-may')
    return {
      kq: await CODEX.hoi({ heThong, chu: loiNhac, anh, luocDo, thoiGian }),
      model: ai.model_codex || '',
    };
  const chung = { heThong, chu: loiNhac, anh, luocDo };
  if (cheDo === 'gemini')
    return KHAC.gemini({
      ...chung,
      khoa: ai.khoa?.gemini,
      model: mr.gemini,
      amThanh: ngheDuoc ? amThanh : '',
    });
  if (cheDo === 'groq') return KHAC.groq({ ...chung, khoa: ai.khoa?.groq, model: mr.groq });
  if (cheDo === 'openrouter')
    return KHAC.openrouter({
      ...chung,
      khoa: ai.khoa?.openrouter,
      model: mr.openrouter,
    });
  if (cheDo === 'cerebras')
    return KHAC.cerebras({
      ...chung,
      khoa: ai.khoa?.cerebras,
      model: mr.cerebras,
    });
  if (cheDo === 'mistral')
    return KHAC.mistral({
      ...chung,
      khoa: ai.khoa?.mistral,
      model: mr.mistral,
    });
  if (cheDo === 'github') return KHAC.github({ ...chung, khoa: ai.khoa?.github, model: mr.github });
  if (cheDo === 'mien-phi') return KHAC.mienPhi({ heThong, chu: loiNhac, luocDo });
  if (cheDo === 'ollama') return KHAC.ollama({ ...chung, goc: ai.ollama_goc, model: mr.ollama });
  if (cheDo === 'tuy-chon')
    return KHAC.tuyChon({
      ...chung,
      goc: ai.tuy_chon_goc,
      khoa: ai.khoa?.tuy_chon,
      model: mr.tuy_chon,
    });
  throw new KHAC.LoiAi('cách chạy AI lạ: ' + cheDo);
}

export async function hoiAi(o) {
  const ds = thuTuThu();
  if (!ds.length)
    throw new KHAC.LoiAi(
      'Chưa có AI nào: vào Cài đặt nhập khóa miễn phí (Gemini, Groq...) hoặc đăng nhập Claude',
      { khong_ai: true },
    );
  const loi = [];
  for (const cheDo of ds) {
    try {
      const kq = await hoiMot(cheDo, o);
      delete NGHI[cheDo];
      return { ...kq, nguon: cheDo };
    } catch (e) {
      if (e.tu_choi) throw e;
      loi.push(`${TEN_AI[cheDo]}: ${e.message}`);
      console.log(`[ai]  không dùng được, sang cách kế: ${String(e.message).slice(0, 200)}`);
      if (ds.length > 1)
        NGHI[cheDo] = {
          den: Date.now() + (e.nghi ?? 5 * PHUT),
          loi: e.message,
        };
    }
  }
  throw new KHAC.LoiAi(loi.join(' · '));
}

export async function vietNoiDung({
  job,
  khung,
  loiNoi,
  amThanh = '',
  yeuCauThem,
  tieuDeTot = [],
  khanGiaTruoc = [],
  baiCu = [],
}) {
  const coDinh = boiCanhAi(job.ho_so).hashtag_co_dinh || [];
  if (!dsCheDo().length) throw new KHAC.LoiAi('máy chưa bật AI nào', { khong_ai: true }); // jobs.mjs tự viết theo mẫu (tên file, lời nói, ghi chú, hashtag ngành)
  // Nguồn để viết, theo thứ tự: lời nói > khung hình > kênh đã kết nối + hồ sơ shop. Không có nguồn nào thì dừng, không viết mò.
  const bc = boiCanhAi(job.ho_so);
  const xemHinh = khung.length > 0 && dsCheDo().some((c) => !KHONG_XEM_HINH.includes(c));
  const ngheDuoc = Boolean(loiNoi) || (Boolean(amThanh) && dsCheDo().includes('gemini'));
  const coHoSo = Boolean(
    String(bc.nganh_hang || '').trim() ||
      String(bc.ten_kenh || '').trim().length >= 4 ||
      String(bc.thong_tin_shop || '').trim() ||
      tieuDeTot.length ||
      baiCu.length ||
      String(job.ghi_chu || '').trim(),
  );
  if (!xemHinh && !ngheDuoc && !coHoSo) {
    throw new KHAC.LoiAi(
      'máy chưa có AI xem được hình / nghe được lời, hồ sơ shop cũng chưa ghi ngành hàng. Vào Cài đặt › AI nhập khóa Gemini miễn phí, hoặc ghi ngành hàng trong hồ sơ shop / ghi chú vài chữ về video',
    );
  }
  try {
    // AI lỡ viết câu kiểu "chưa xác định được nội dung video": tự bắt viết lại (tối đa 3 lần), vẫn vậy thì báo lỗi, không bao giờ dùng chữ đó
    let r;
    let kq;
    for (let lan = 1; lan <= 3; lan++) {
      const nhacLai =
        lan === 1
          ? ''
          : 'LẦN TRƯỚC BẠN VIẾT CÂU KIỂU "CHƯA XÁC ĐỊNH / CHƯA CÓ KHUNG HÌNH / HÃY CHIA SẺ CHỦ ĐỀ": SAI, KHÔNG ĐƯỢC LẶP LẠI. Viết bài bán hàng cụ thể theo lời nói, khung hình (nếu có), ngành hàng và thông tin shop, tiêu đề có từ khóa sản phẩm, 5-8 hashtag ngành + sản phẩm + xu hướng.';
      const yc = [yeuCauThem, nhacLai].filter(Boolean).join('\n');
      r = await hoiAi({
        heThong: HE_THONG,
        anh: khung,
        amThanh: loiNoi ? '' : amThanh,
        luocDo: LUOC_DO,
        chu: (ctx) =>
          taoLoiNhac(
            job,
            loiNoi,
            yc,
            ctx.coAmThanh,
            tieuDeTot,
            ctx.gon,
            khanGiaTruoc,
            ctx.coAnh !== false,
            baiCu,
          ),
      });
      kq = soatChinhSach(chuanHoa(r.kq, coDinh));
      if (
        !noiDungHong(kq) &&
        ['tiktok', 'facebook', 'youtube'].some(
          (n) => String(kq.noi_dung?.[n]?.tieu_de || '').trim().length >= 6,
        )
      )
        break;
      const nd = kq.noi_dung || {};
      console.log(
        `[ai] lần ${lan}: AI viết chữ lỗi / trống (${r.nguon}), bắt viết lại: "${String(nd.tiktok?.tieu_de || nd.youtube?.tieu_de || '').slice(0, 80)}" / "${String(nd.tiktok?.mo_ta || '').slice(0, 80)}"`,
      );
      kq = null;
    }
    if (!kq) {
      const mu = !xemHinh && !ngheDuoc;
      throw new KHAC.LoiAi(
        mu
          ? 'AI đang dùng không xem được hình và không nghe được lời trong video. Vào Cài đặt › AI nhập khóa Gemini miễn phí (xem hình + nghe lời), hoặc ghi chú vài chữ về sản phẩm rồi bấm ✨ Viết lại'
          : 'AI viết 3 lần vẫn chưa ra bài đúng. Ghi chú vài chữ về sản phẩm rồi bấm ✨ Viết lại',
      );
    }
    return { ...kq, nguon_ai: r.nguon, model_ai: r.model || '' };
  } catch (e) {
    if (!e.tu_choi) throw e;
    return {
      ...chuanHoa(
        {
          ...mau(job),
          dat_yeu_cau: false,
          ly_do: 'AI từ chối xử lý video này (nội dung nhạy cảm), cần người xem lại',
        },
        coDinh,
      ),
      nguon_ai: 'mau',
    };
  }
}

// Chữ AI viết khi không biết video có gì: tuyệt đối không được đăng lên mạng
const CHU_HONG =
  /(chưa|không)\s+(xác\s*định|rõ|nhận\s*(ra|diện)|thấy|xem\s+được)\s*(được\s*)?(nội\s*dung|chủ\s*đề|sản\s*phẩm\s+(trong|của)\s+video|video|hình\s*ảnh|khung\s*hình)|(không|chưa)\s+có\s+(khung\s*hình|hình\s*ảnh)|chia\s+sẻ\s+(thêm\s+)?(về\s+)?(chủ\s*đề|nội\s*dung)\s+(video|của\s+video|để)|(bạn|hãy)\s+(hãy\s+|vui\s+lòng\s+)?cung\s+cấp\s+(thêm\s+)?(thông\s*tin|chủ\s*đề)\s+(về\s+)?(video|chủ\s*đề|nội\s*dung)|cannot\s+(determine|identify)|unknown\s+content/i;
export function noiDungHong(kq) {
  const nd = kq?.noi_dung || kq; // nhận cả kết quả AI ({ noi_dung: {...} }) lẫn job.noi_dung
  const chu = ['tiktok', 'facebook', 'youtube', 'shopee']
    .map((n) => {
      const x = nd?.[n] || {};
      return [x.tieu_de, x.mo_ta, x.hook, x.noi_dung].filter(Boolean).join(' ');
    })
    .concat((kq?.goi_y_tieu_de || []).map(String))
    .join(' \n ');
  return CHU_HONG.test(chu);
}

// ---------- Nghe lời nói qua mạng (khi máy không cài bộ nghe) ----------
export function coNgheMang() {
  return Boolean(caiDat().ai.khoa?.groq) && caiDat().ai.che_do !== 'mau';
}
export function ngheMang(fileMp3) {
  return KHAC.ngheGroq(caiDat().ai.khoa.groq, fileMp3);
}
// Gemini tự nghe được âm thanh gửi kèm: chỉ đáng gửi khi Gemini là AI sẽ được thử trước
export function aiNgheDuocAmThanh() {
  return cheDoDung() === 'gemini';
}

// Thử nhanh từng AI đang cấu hình (nút "Kiểm tra AI" trong Cài đặt)
const LUOC_DO_THU = {
  type: 'object',
  additionalProperties: false,
  required: ['ok', 'loi_chao'],
  properties: { ok: { type: 'boolean' }, loi_chao: { type: 'string' } },
};
export async function kiemTraAi() {
  xoaNghi();
  const ds = dsCheDo();
  if (!ds.length) {
    return {
      che_do: 'mau',
      ok: false,
      dong: [],
      thong_bao:
        'Chưa có AI nào (đang dùng nội dung mẫu). Nhập 1 khóa miễn phí bên dưới, hoặc mở Claude Desktop và đăng nhập.',
    };
  }
  const dong = [];
  for (const cheDo of ds) {
    const t0 = Date.now();
    try {
      const r = await hoiMot(cheDo, {
        heThong: 'Bạn là máy kiểm tra kết nối. Trả lời thật ngắn.',
        luocDo: LUOC_DO_THU,
        thoiGian: 150000,
        chu: 'Đây chỉ là kiểm tra kết nối. Trả về JSON có ok = true và loi_chao là 1 câu chào tiếng Việt dưới 8 chữ.',
      });
      dong.push({
        che_do: cheDo,
        ok: true,
        chu: `${TEN_AI[cheDo]}${r.model ? ` (${r.model})` : ''}: chạy tốt, ${((Date.now() - t0) / 1000).toFixed(1)} giây. "${String(r.kq?.loi_chao || '').slice(0, 60)}"`,
      });
    } catch (e) {
      dong.push({
        che_do: cheDo,
        ok: false,
        chu: `${TEN_AI[cheDo]}: ${e.message}`,
      });
    }
  }
  const ok = dong.some((d) => d.ok);
  return {
    che_do: dong.find((d) => d.ok)?.che_do || ds[0],
    ok,
    dong,
    thong_bao: dong.map((d) => (d.ok ? '✓ ' : '✗ ') + d.chu).join('\n'),
  };
}

// ---------- Không AI: soạn mẫu ----------
export function mau(job) {
  const ten = path
    .parse(job.ten_goc || 'video')
    .name.replace(/[-_]+/g, ' ')
    .trim();
  const ghiChu = (job.ghi_chu || '').trim();
  const tieuDe = (ghiChu.split('\n')[0] || ten).slice(0, 70);
  return {
    dat_yeu_cau: true,
    ly_do: 'Nội dung mẫu (chưa có AI): sửa lại trước khi đăng',
    noi_dung_clip: ten,
    goi_y_tieu_de: [],
    tiktok: {
      tieu_de: tieuDe,
      hook: '',
      mo_ta: 'Bình luận để được tư vấn nhé!',
      hashtag: ['#xuhuong', '#fyp'],
    },
    facebook: {
      tieu_de: tieuDe,
      hook: '',
      mo_ta: ghiChu || 'Nhắn tin cho shop để được tư vấn nhé!',
      hashtag: ['#xuhuong'],
    },
    youtube: {
      tieu_de: tieuDe,
      hook: '',
      mo_ta: 'Đăng ký kênh để xem thêm video mới mỗi ngày.',
      hashtag: [],
    },
    shopee: {
      tieu_de: tieuDe.slice(0, 50),
      hook: '',
      mo_ta: 'Bấm sản phẩm bên dưới để xem chi tiết nhé!',
      hashtag: [],
    },
  };
}

export function chuanHashtag(ds) {
  const out = [];
  for (const h of ds || []) {
    // Tách theo dấu # (hoặc dấu phẩy); khoảng trắng trong 1 hashtag thì ghép lại ("#chăn nuôi" -> #channuoi), bỏ dấu tiếng Việt
    const s = String(h);
    const cac = s.includes('#') ? s.split(/#|,/) : s.split(/[,\n]+/);
    for (const phan of cac) {
      const t =
        '#' +
        phan
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd')
          .replace(/Đ/g, 'D')
          .replace(/[^\p{L}\p{N}_]/gu, '');
      if (t.length > 1 && !out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    }
  }
  return out.slice(0, 15);
}

const mang = (x) => (Array.isArray(x) ? x : x ? String(x).split(/\n+|\s*[;|]\s*/) : []);

// ---------- Soát chính sách sau khi AI viết (AI miễn phí hay quên luật) ----------
// Từ tuyệt đối hay gặp: tự đổi sang cách nói an toàn. Từ không đổi tự động được (chữa bệnh, khan hiếm, ép tương tác...)
// thì giữ nguyên và báo để chủ kênh xem lại trước khi đăng.
const DOI_AN_TOAN = [
  [/\btốt nhất\b/giu, 'rất tốt'],
  [/\brẻ nhất\b/giu, 'giá tốt'],
  [/\bđẹp nhất\b/giu, 'rất đẹp'],
  [/\bbền nhất\b/giu, 'rất bền'],
  [/\bvĩnh viễn\b/giu, 'lâu dài'],
];
const CAN_XEM = [
  [
    /\b(chữa|trị|điều trị|khỏi (hẳn|bệnh)|hết (bệnh|đau|mụn|nám) hoàn toàn|thay thế thuốc)\b/iu,
    'nói về chữa bệnh',
  ],
  [/\b(chỉ còn \d+|cuối cùng hôm nay|hết là thôi|duy nhất hôm nay)\b/iu, 'khan hiếm'],
  [
    /\b(like nếu|share để|chia sẻ để nhận|tag \d+ người|follow (cho|để) follow)\b/iu,
    'ép tương tác',
  ],
  [
    /(duy nhất|nhất thị trường|hàng đầu|số 1|số một|top 1|100 ?%|cam kết|đảm bảo|tuyệt đối)/iu,
    'từ tuyệt đối (số 1, 100%, cam kết...)',
  ],
];
export function soatChinhSach(kq) {
  const con = new Set();
  const sua = (s) => {
    let x = String(s || '');
    for (const [re, thay] of DOI_AN_TOAN) x = x.replace(re, thay);
    x = x
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/ +([,.!?])/g, '$1')
      .trim();
    for (const [re, ten] of CAN_XEM) if (re.test(x)) con.add(ten);
    return x;
  };
  for (const nt of Object.keys(kq.noi_dung || {})) {
    const n = kq.noi_dung[nt];
    kq.noi_dung[nt] = {
      ...n,
      tieu_de: sua(n.tieu_de),
      hook: sua(n.hook),
      mo_ta: sua(n.mo_ta),
    };
  }
  kq.goi_y_tieu_de = (kq.goi_y_tieu_de || []).map(sua);
  // Bỏ câu chung chung (ảnh bìa nào cũng giống nhau); chữ TO quá 7 chữ thì cắt bớt
  const CHUNG_CHUNG =
    /^(video (này )?có gì|bạn (có )?nhận ra (không|chưa)|bạn có biết|xem ngay|đừng bỏ qua|xem (đến|tới) cuối|điều bất ngờ|sự thật là|chờ chút)[\s?!.…]*$/i;
  kq.anh_bia = (kq.anh_bia || [])
    .map((x) => ({ to: sua(x.to), nho: sua(x.nho) }))
    .filter((x) => x.to && !CHUNG_CHUNG.test(x.to.trim()))
    .map((x) => {
      const tu = x.to.trim().split(/\s+/);
      return tu.length > 7 ? { ...x, to: tu.slice(0, 6).join(' ') } : x;
    });
  kq.chinh_sach = [...con];
  return kq;
}

// Chuẩn lại kết quả AI (model miễn phí hay trả lệch: hashtag là 1 chuỗi, lồng thêm 1 tầng, thiếu 1 nền tảng...)
function chuanHoa(kqVao, coDinh = []) {
  const kq = kqVao && typeof kqVao === 'object' ? kqVao : {};
  const g =
    !kq.tiktok && !kq.facebook && kq.noi_dung && typeof kq.noi_dung === 'object'
      ? { ...kq, ...kq.noi_dung }
      : kq;
  const coSan = g.tiktok || g.facebook || g.youtube || {};
  const nt = (xVao) => {
    const x = xVao && typeof xVao === 'object' ? xVao : coSan;
    return {
      tieu_de: String(x.tieu_de || '')
        .trim()
        .slice(0, 300),
      hook: String(x.hook || x.cau_mo_dau || '')
        .trim()
        .slice(0, 300),
      mo_ta: String(x.mo_ta || (typeof x.noi_dung === 'string' ? x.noi_dung : '') || '')
        .trim()
        .slice(0, 5000),
      hashtag: chuanHashtag([
        ...(Array.isArray(x.hashtag)
          ? x.hashtag
          : String(x.hashtag || '').split(/\s*(?=#)|[,\n]+/)),
        ...coDinh,
      ]),
    };
  };
  // Shopee: AI miễn phí hay bỏ sót phần này thì lấy phần TikTok; hashtag bắt buộc của shop chỉ thêm nếu còn chỗ
  // (chữ đăng thật vẫn được src/publisher.mjs › chuShopee cắt vừa 150 ký tự)
  const ntShopee = (x) => {
    const coRieng = x && typeof x === 'object' && (x.hook || x.mo_ta || x.tieu_de);
    const n = nt(coRieng ? x : g.tiktok);
    return coRieng ? n : { ...n, hashtag: n.hashtag.slice(0, 3) };
  };
  return {
    dat_yeu_cau: g.dat_yeu_cau !== false && g.dat_yeu_cau !== 'false',
    ly_do: String(g.ly_do || ''),
    noi_dung_clip: String(g.noi_dung_clip || ''),
    goi_y_tieu_de: mang(g.goi_y_tieu_de)
      .map((s) => String(s).trim())
      .filter(Boolean)
      .slice(0, 8),
    khan_gia: (() => {
      const k = g.khan_gia && typeof g.khan_gia === 'object' ? g.khan_gia : null;
      if (!k) return null;
      const s = (x, n = 80) =>
        String(x || '')
          .trim()
          .slice(0, n);
      const d = Math.round(Number(k.diem_viral));
      return {
        nganh_hang: s(k.nganh_hang, 40),
        key_vang: mang(k.key_vang)
          .map((x) => s(x, 40).replace(/^#/, ''))
          .filter(Boolean)
          .slice(0, 5),
        tuoi: s(k.tuoi, 20),
        gioi_tinh: s(k.gioi_tinh, 30),
        chan_dung: s(k.chan_dung),
        gio_vang: s(k.gio_vang, 40),
        diem_viral: d >= 1 && d <= 10 ? d : 0,
        ly_do_viral: s(k.ly_do_viral, 160),
      };
    })(),
    san_pham: (() => {
      const s = g.san_pham && typeof g.san_pham === 'object' ? g.san_pham : null;
      if (!s) return null;
      const ten = String(s.ten || '')
        .trim()
        .slice(0, 120);
      const tu = mang(s.tu_khoa)
        .map((x) => String(x).trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 4);
      if (s.co === false || s.co === 'false' || (!ten && !tu.length))
        return { co: false, ten: '', tu_khoa: [], dac_diem: '' };
      return {
        co: true,
        ten,
        tu_khoa: tu.length ? tu : [ten],
        dac_diem: String(s.dac_diem || '')
          .trim()
          .slice(0, 200),
      };
    })(),
    anh_bia: mang(g.anh_bia)
      .map((x) =>
        typeof x === 'string'
          ? { to: x, nho: '' }
          : {
              to: String(x?.to || '').trim(),
              nho: String(x?.nho || '').trim(),
            },
      )
      .filter((x) => x.to)
      .slice(0, 3),
    noi_dung: {
      tiktok: nt(g.tiktok),
      facebook: nt(g.facebook),
      youtube: nt(g.youtube),
      shopee: ntShopee(g.shopee),
    },
  };
}
