// Tùy chọn đăng theo từng kênh (quyền xem, bình luận, Duet, Stitch, quảng cáo, nội dung AI, dành cho trẻ em)
// + sản phẩm ghim vào video (TikTok, Shopee): san_pham = [{ id, ten, gia, anh }]
import fs from 'node:fs';
import path from 'node:path';
import { caiDat, DU_LIEU } from './config.mjs';

const ntCua = (kid) => String(kid || '').split('-')[0];

export const TUY_CHON_MAC_DINH = {
  // tu_dong_sp: tự ghim sản phẩm (AI nhìn hình + nghe lời thoại đoán sản phẩm, chuột bay tìm trong giỏ hàng / cửa hàng,
  // không có thì tìm trên sàn rồi thêm). Nhớ làm mặc định của kênh.
  // thuong_hieu / doi_tac: "Khai báo nội dung bài đăng" của TikTok (Thương hiệu của bạn / Nội dung đối tác thương hiệu); tai_ve: cho tải video về
  tiktok: {
    quyen: 'moi-nguoi',
    binh_luan: true,
    duet: true,
    stitch: true,
    quang_cao: false,
    thuong_hieu: false,
    doi_tac: false,
    tai_ve: true,
    ai: false,
    tu_dong_sp: false,
  },
  // binh_luan: cho bình luận; nhung: cho nhúng video; thong_bao_sub: báo cho người đăng ký; ai: nội dung chỉnh sửa / tổng hợp (nhãn AI)
  youtube: { quyen: 'public', tre_em: false, binh_luan: true, ai: false },
  facebook: { quyen: 'moi-nguoi', binh_luan: true, chia_se: true },
  shopee: { duet: true, stitch: true, ai: false, tu_dong_sp: false },
};
// Ô tích tùy chọn thêm (): chỉ đặt khi chủ shop chọn, không thì giữ như trang đăng của nền tảng
export const TUY_CHON_THEM = {
  youtube: [
    'tra_phi',
    'tuoi_18',
    'phan_canh',
    'dia_diem_tu_dong',
    'khai_niem',
    'nhung',
    'thong_bao_sub',
    'hien_thich',
  ],
  tiktok: ['tuoi_18', 'hd', 'kiem_nhac'],
};
// Danh mục YouTube Studio (mã test-id trên trang tải lên, soi thật 17/12/2026)
export const DANH_MUC_YT = [
  ['CREATOR_VIDEO_CATEGORY_PEOPLE', 'Mọi người và blog'],
  ['CREATOR_VIDEO_CATEGORY_HOWTO', 'Hướng dẫn và phong cách'],
  ['CREATOR_VIDEO_CATEGORY_ENTERTAINMENT', 'Giải trí'],
  ['CREATOR_VIDEO_CATEGORY_EDUCATION', 'Giáo dục'],
  ['CREATOR_VIDEO_CATEGORY_SCIENCE', 'Khoa học và công nghệ'],
  ['CREATOR_VIDEO_CATEGORY_AUTOS', 'Ô tô và xe cộ'],
  ['CREATOR_VIDEO_CATEGORY_TRAVEL', 'Du lịch và sự kiện'],
  ['CREATOR_VIDEO_CATEGORY_COMEDY', 'Hài kịch'],
  ['CREATOR_VIDEO_CATEGORY_MUSIC', 'Nhạc'],
  ['CREATOR_VIDEO_CATEGORY_FILM', 'Phim và hoạt hình'],
  ['CREATOR_VIDEO_CATEGORY_SPORTS', 'Thể thao'],
  ['CREATOR_VIDEO_CATEGORY_PETS', 'Thú cưng và động vật'],
  ['CREATOR_VIDEO_CATEGORY_NEWS', 'Tin tức và chính trị'],
  ['CREATOR_VIDEO_CATEGORY_GOVERNMENT', 'Tổ chức phi lợi nhuận và hoạt động xã hội'],
  ['CREATOR_VIDEO_CATEGORY_GADGETS', 'Trò chơi'],
];
// Nền tảng ghim được sản phẩm vào video, tối đa bao nhiêu cái
// (Shopee Video: 6 sản phẩm của shop; TikTok: giỏ hàng tối đa 6 sản phẩm trong 1 video, tùy tài khoản có thể chỉ 1)
export const GHIM_TOI_DA = { tiktok: 6, shopee: 6 };

function lamSachSanPham(nt, ds) {
  if (!GHIM_TOI_DA[nt] || !Array.isArray(ds)) return null;
  const out = [];
  for (const x of ds) {
    const id = String(x?.id ?? '')
      .trim()
      .slice(0, 300);
    if (!id || out.some((y) => y.id === id)) continue;
    // Mã sản phẩm (số) hoặc tên để chuột bay tìm trong khung "Thêm sản phẩm" (cổng chính thức Shopee chỉ dùng mã số)
    out.push({
      id,
      ten: String(x?.ten ?? '')
        .trim()
        .slice(0, 200),
      gia: Number(x?.gia) || 0,
      anh: /^https:\/\//.test(String(x?.anh || '')) ? String(x.anh).slice(0, 500) : '',
    });
    if (out.length >= GHIM_TOI_DA[nt]) break;
  }
  return out;
}

export function lamSachTuyChon(nt, x) {
  const md = TUY_CHON_MAC_DINH[nt];
  if (!md || !x || typeof x !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(md)) {
    if (k === 'quyen') {
      const hop =
        nt === 'youtube'
          ? ['public', 'unlisted', 'private']
          : nt === 'tiktok'
            ? ['moi-nguoi', 'ban-be', 'chi-minh-toi']
            : ['moi-nguoi', 'ban-be', 'chi-minh-toi'];
      out.quyen = hop.includes(x.quyen) ? x.quyen : v;
    } else out[k] = typeof x[k] === 'boolean' ? x[k] : v;
  }
  // Danh sách phát (YouTube) / Bộ sưu tập (TikTok) / danh sách phát (Facebook): gõ hoặc chọn tên; để trống = không thêm
  if (x.danh_sach !== undefined && (nt === 'youtube' || nt === 'tiktok'))
    out.danh_sach = String(x.danh_sach || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 150);
  // YouTube (mục "Hiện thêm" của hộp tải lên): thẻ (từ khóa), danh mục. Trống = để YouTube tự chọn
  if (nt === 'youtube') {
    if (x.the !== undefined)
      out.the = String(Array.isArray(x.the) ? x.the.join(', ') : x.the || '')
        .split(/[,\n]+/)
        .map((s) => s.replace(/^#/, '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join(', ')
        .slice(0, 480);
    if (x.danh_muc !== undefined)
      out.danh_muc = DANH_MUC_YT.some(([k]) => k === x.danh_muc) ? x.danh_muc : '';
  }
  // : ô tích "giữ như nền tảng" (bỏ trống = không đụng tới, chỉ bấm khi chủ shop chọn Bật / Tắt)
  for (const k of TUY_CHON_THEM[nt] || []) {
    if (typeof x[k] === 'boolean') out[k] = x[k];
    else if (x[k] === '' || x[k] === null) out[k] = '';
  }
  if (nt === 'youtube' && x.remix !== undefined)
    out.remix = ['ca', 'am_thanh'].includes(x.remix) ? x.remix : '';
  // Chung mọi nền tảng: hashtag cố định thêm cuối, câu chèn cuối (link, số điện thoại) của RIÊNG kênh này
  if (x.tag_cuoi !== undefined)
    out.tag_cuoi = String(x.tag_cuoi || '')
      .split(/[\s,]+/)
      .map((h) => h.replace(/^#+/, '').trim())
      .filter(Boolean)
      .slice(0, 15)
      .map((h) => '#' + h)
      .join(' ')
      .slice(0, 300);
  if (x.cau_cuoi !== undefined)
    out.cau_cuoi = String(x.cau_cuoi || '')
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, 500);
  const sp = lamSachSanPham(nt, x.san_pham);
  if (sp) out.san_pham = sp;
  // 🛒 Công tắc "Gắn sản phẩm / link" (cả 4 nền tảng) + link mua cho YouTube / Facebook (đặt ở dòng đầu mô tả). Nhớ làm mặc định của kênh.
  if (typeof x.ghim_bat === 'boolean') out.ghim_bat = x.ghim_bat;
  if ((nt === 'youtube' || nt === 'facebook') && x.link_sp !== undefined) {
    const l = String(x.link_sp || '')
      .trim()
      .slice(0, 500);
    out.link_sp = /^https:\/\/\S+$/.test(l) ? l : '';
  }
  return out;
}
// Tùy chọn sẽ dùng khi đăng video này lên kênh kid: của riêng video > mặc định đã lưu của kênh > mặc định chung.
// Sản phẩm ghim chỉ lấy của riêng video (không nhớ làm mặc định, để video sau không ghim nhầm sản phẩm cũ).
export function tuyChonCua(job, kid) {
  return { ...macDinhKenh(kid), ...(job?.tuy_chon?.[kid] || {}) };
}
// Bảng cấu hình mặc định của kênh (Cài đặt › Hồ sơ và kênh): mặc định chung < đã lưu của kênh
export function macDinhKenh(kid) {
  const nt = ntCua(kid);
  const md = TUY_CHON_MAC_DINH[nt] || {};
  const ytCu = nt === 'youtube' ? { quyen: caiDat().youtube?.quyen_rieng_tu || 'public' } : {};
  const { san_pham: _bo, ...kenhMd } = caiDat().tuy_chon_kenh?.[kid] || {};
  return { ...md, ...ytCu, ...kenhMd };
}

// Danh sách phát (YouTube) / Danh sách phát (TikTok) đọc thật trên kênh: lưu lại để chọn nhanh ở bảng cấu hình + thẻ video
const FILE_DS_PHAT = path.join(DU_LIEU, 'danh-sach-phat.json');
let dsPhatNho = null;
function docDsPhat() {
  if (!dsPhatNho) {
    try {
      dsPhatNho = JSON.parse(fs.readFileSync(FILE_DS_PHAT, 'utf8')) || {};
    } catch {
      dsPhatNho = {};
    }
  }
  return dsPhatNho;
}
export function dsPhat(kid) {
  return docDsPhat()[kid] || null;
}
export function ghiDsPhat(kid, ds) {
  const all = docDsPhat();
  const sach = [
    ...new Set(
      (ds || [])
        .map((s) =>
          String(s || '')
            .replace(/\s+/g, ' ')
            .trim(),
        )
        .filter(Boolean),
    ),
  ].slice(0, 200);
  all[kid] = { ds: sach, luc: Date.now() };
  try {
    fs.writeFileSync(FILE_DS_PHAT, JSON.stringify(all));
  } catch {
    /* bỏ qua */
  }
  return all[kid];
}
