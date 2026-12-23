// ⚙ Cài đặt đăng ĐẦY ĐỦ của từng kênh ( → ). Nằm trong thẻ "🚀 Đăng bài" ở Cài đặt (nút "⚙ Cài đặt đầy đủ ▸"),
// mở được cả khi chưa có video; nút ⚙ trên thẻ shop và bấm vào kênh ở "Hồ sơ và kênh" cũng mở đây.
// Video mới lấy bảng này làm mặc định; thẻ video vẫn sửa riêng được, nút "💾 Lưu làm mặc định" ở thẻ ghi ngược vào đây.
// Tên mục giống trên trang đăng thật (soi 17/12/2026). Mục đã nối vào bước đăng thì chỉnh được; mục chưa nối hiện mờ "sắp có".
import { $, esc, thongBao } from '/web/shared.js';

export const TEN_NT = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  shopee: 'Shopee',
};
const QUYEN = {
  youtube: [
    ['public', 'Công khai'],
    ['unlisted', 'Không công khai'],
    ['private', 'Riêng tư'],
  ],
  tiktok: [
    ['moi-nguoi', 'Mọi người'],
    ['ban-be', 'Bạn bè'],
    ['chi-minh-toi', 'Chỉ mình bạn'],
  ],
};
// Mục "sắp có" của từng nền tảng (có trên trang đăng thật, phần mềm chưa tự đặt được)
export const SAP_CO = {
  youtube: [
    ['Ngôn ngữ video', ''],
    ['Chứng nhận phụ đề', ''],
    ['Ngôn ngữ của tiêu đề và nội dung mô tả', ''],
    ['Ngày quay', ''],
    ['Vị trí video', ''],
    ['Giấy phép', 'Giấy phép chuẩn của YouTube / Creative Commons'],
    ['Phạm vi phân phối', ''],
    ['Kiểm duyệt bình luận', 'Không / Cơ bản / Nghiêm ngặt'],
    ['Người có thể bình luận', ''],
    ['Sắp xếp bình luận theo', 'Hàng đầu / Mới nhất'],
    ['Video có liên quan', ''],
    ['Phụ đề (tải tệp)', ''],
  ],
  tiktok: [
    ['Vị trí', ''],
    ['Nhắc đến (@)', ''],
  ],
  facebook: [
    ['Ai có thể xem', 'chưa soi trang đăng thật'],
    ['Bình luận', ''],
    ['Chia sẻ', ''],
    ['Gắn thẻ sản phẩm', ''],
  ],
  shopee: [],
};
const CONG = {
  tiktok: [
    ['binh_luan', 'Bình luận'],
    ['duet', 'Duet'],
    ['stitch', 'Stitch'],
    ['tai_ve', 'Cho tải video về'],
    ['ai', 'Nội dung do AI tạo'],
  ],
  tiktok_kb: [
    ['quang_cao', 'Khai báo nội dung bài đăng'],
    ['thuong_hieu', 'Thương hiệu của bạn'],
    ['doi_tac', 'Nội dung có thương hiệu (đối tác)'],
  ],
  shopee: [
    ['duet', 'Duet'],
    ['stitch', 'Stitch'],
    ['ai', 'Nội dung do AI tạo'],
  ],
};

function capCss() {
  if ($('#chk-css')) return;
  const s = document.createElement('style');
  s.id = 'chk-css';
  s.textContent = `
.chk { width: min(660px, 100%); max-height: calc(100vh - 40px); display: flex; flex-direction: column; background: #fff; color: #1f2937; border-radius: 16px; box-shadow: 0 24px 60px rgba(0,0,0,.35); font-size: 14px; line-height: 1.45; overflow: hidden; }
.chk-dau { padding: 18px 22px 12px; border-bottom: 1px solid #eef0f4; }
.chk-dau b { font-size: 17px; display: block; }
.chk-dau small { color: #667085; display: block; margin-top: 2px; }
.chk-than { padding: 6px 22px 10px; overflow: auto; }
.chk-trong { border: 1.5px solid #e4e7ec; border-radius: 14px; padding: 4px 16px 14px; margin-top: 10px; background: #fcfcfd; font-size: 14px; line-height: 1.45; }
.chk-nhom { margin: 14px 0 4px; font-size: 12px; font-weight: 700; color: #667085; text-transform: uppercase; letter-spacing: .04em; }
.chk-dong { display: grid; grid-template-columns: 200px 1fr; gap: 10px; align-items: start; padding: 8px 0; border-bottom: 1px dashed #eef0f4; }
.chk-dong > span:first-child { font-weight: 600; padding-top: 6px; }
.chk-dong .goi-y-nho { font-size: 12px; margin-top: 3px; }
.chk-dong.sap-co { opacity: .5; }
.chk-dong.sap-co > span:first-child { font-weight: 500; }
.chk-sap { display: inline-block; margin-top: 5px; font-size: 11px; font-weight: 700; padding: 1px 8px; border-radius: 99px; background: #eef0f4; color: #475467; }
.chk select, .chk input[type=text], .chk textarea, .chk-trong select, .chk-trong input[type=text], .chk-trong textarea { width: 100%; box-sizing: border-box; padding: 7px 10px; border: 1.5px solid #d0d5dd; border-radius: 9px; font: inherit; font-size: 14px; background: #fff; }
.chk textarea, .chk-trong textarea { min-height: 54px; resize: vertical; }
.chk-chon { display: flex; flex-wrap: wrap; gap: 6px 14px; padding-top: 5px; }
.chk-chon label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
.chk-hang { display: flex; gap: 6px; align-items: center; }
.chk-hang > input { flex: 1; }
.chk-cuoi { display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding: 12px 22px 16px; border-top: 1px solid #eef0f4; }
.chk-trong .chk-cuoi { padding: 14px 0 0; border-top: 0; }
.chk-tt { margin-right: auto; align-self: center; font-size: 13px; color: #667085; }
.chk-luu-to { font-size: 16px !important; padding: 11px 22px !important; font-weight: 800 !important; }
@media (max-width: 560px) { .chk-dong { grid-template-columns: 1fr; gap: 4px; } }`;
  document.head.append(s);
}

const dong = (nhan, noi, goiY = '') =>
  `<div class="chk-dong"><span>${nhan}</span><div>${noi}${goiY ? `<div class="goi-y-nho">${goiY}</div>` : ''}</div></div>`;
const sapCo = (ds) =>
  ds
    .map(
      ([t, g]) =>
        `<div class="chk-dong sap-co"><span>${esc(t)}</span><div><span class="chk-sap">sắp có</span>${g ? ` <span class="goi-y-nho">${esc(g)}</span>` : ''}</div></div>`,
    )
    .join('');
const chonQuyen = (nt, v) =>
  `<select data-k="quyen">${QUYEN[nt].map(([g, c]) => `<option value="${g}" ${v === g ? 'selected' : ''}>${c}</option>`).join('')}</select>`;
const coKhong = (id, k, v, co = 'Có', khong = 'Không') =>
  `<div class="chk-chon"><label><input type="radio" name="chk-${id}-${k}" data-k="${k}" value="1" ${v ? 'checked' : ''}>${co}</label><label><input type="radio" name="chk-${id}-${k}" data-k="${k}" value="0" ${!v ? 'checked' : ''}>${khong}</label></div>`;
const tick = (ds, tc) =>
  `<div class="chk-chon">${ds.map(([k, chu]) => `<label><input type="checkbox" data-k="${k}" ${tc[k] ? 'checked' : ''}>${chu}</label>`).join('')}</div>`;
// 3 trạng thái: giữ như nền tảng (không đụng tới) / bật / tắt
const ba = (k, v, nt, bat = 'Bật', tat = 'Tắt') =>
  `<select data-k="${k}" data-ba><option value="" ${typeof v !== 'boolean' ? 'selected' : ''}>Giữ như ${TEN_NT[nt]} đang đặt</option><option value="1" ${v === true ? 'selected' : ''}>${bat}</option><option value="0" ${v === false ? 'selected' : ''}>${tat}</option></select>`;

function veThan(k, d, id) {
  const nt = k.nt;
  const tc = d.tc || {};
  const ds = d.ds_phat?.ds || [];
  const dl = `chk-dl-${id}`;
  const dsGoiY = ds.length
    ? `Đã đọc trên kênh ${ds.length} danh sách${d.ds_phat?.luc ? ' · ' + new Date(d.ds_phat.luc).toLocaleString('vi-VN') : ''}`
    : '';
  const oDs = (nutDoc) =>
    `<div class="chk-hang"><input type="text" data-k="danh_sach" list="${dl}" value="${esc(tc.danh_sach || '')}" maxlength="150" placeholder="Để trống = không thêm vào danh sách phát">${nutDoc ? '<button type="button" class="nut nho" data-chk-doc>↻ Lấy từ kênh</button>' : ''}</div><datalist id="${dl}">${ds.map((t) => `<option value="${esc(t)}">`).join('')}</datalist>`;
  let h = '';
  if (nt === 'youtube') {
    h += '<div class="chk-nhom">Chi tiết</div>';
    h += dong(
      'Chế độ hiển thị',
      chonQuyen(nt, tc.quyen),
      'Lên lịch: dùng nút ⏰ Hẹn giờ trên thẻ video hoặc Giờ vàng (phần mềm tự đăng đúng giờ).',
    );
    h += dong(
      '📑 Danh sách phát',
      oDs(true),
      dsGoiY || 'Bấm "Lấy từ kênh" để đọc danh sách phát thật trên kênh, hoặc gõ đúng tên.',
    );
    h += dong(
      'Người xem: dành cho trẻ em',
      coKhong(
        id,
        'tre_em',
        tc.tre_em,
        'Có, nội dung này dành cho trẻ em',
        'Không, không dành cho trẻ em',
      ),
    );
    h += dong(
      'Giới hạn độ tuổi',
      ba('tuoi_18', tc.tuoi_18, nt, 'Có, chỉ người xem trên 18 tuổi', 'Không giới hạn'),
    );
    h += '<div class="chk-nhom">Hiện thêm</div>';
    h += dong(
      'Quảng cáo trả phí',
      ba('tra_phi', tc.tra_phi, nt, 'Có, video có nội dung được trả tiền để quảng cáo', 'Không'),
    );
    h += dong(
      'Nội dung có thay đổi / AI',
      coKhong(id, 'ai', tc.ai, 'Có (thêm nhãn)', 'Không'),
      'Người thật nói điều họ không nói, cảnh giả như thật…',
    );
    h += dong(
      'Cho phép dùng phân cảnh tự động',
      ba('phan_canh', tc.phan_canh, nt, 'Cho phép', 'Không'),
    );
    h += dong(
      'Cho phép chèn địa điểm tự động',
      ba('dia_diem_tu_dong', tc.dia_diem_tu_dong, nt, 'Cho phép', 'Không'),
    );
    h += dong(
      'Bật tính năng tự động thêm khái niệm',
      ba('khai_niem', tc.khai_niem, nt, 'Bật', 'Tắt'),
    );
    h += dong(
      'Thẻ',
      `<textarea data-k="the" maxlength="480" placeholder="Cách nhau bằng dấu phẩy, vd: máy ấp trứng, ấp trứng gà">${esc(tc.the || '')}</textarea>`,
    );
    h += dong('Cho phép nhúng', ba('nhung', tc.nhung, nt, 'Cho phép', 'Không'));
    h += dong(
      'Xuất bản lên trang Kênh đăng ký và thông báo đến người đăng ký',
      ba('thong_bao_sub', tc.thong_bao_sub, nt, 'Có', 'Không'),
    );
    h += dong(
      'Phối lại cho Shorts',
      `<select data-k="remix"><option value="" ${!tc.remix ? 'selected' : ''}>Giữ như YouTube đang đặt</option><option value="ca" ${tc.remix === 'ca' ? 'selected' : ''}>Cho phép phối lại video và âm thanh</option><option value="am_thanh" ${tc.remix === 'am_thanh' ? 'selected' : ''}>Chỉ cho phép phối lại âm thanh</option></select>`,
    );
    h += dong(
      'Danh mục',
      `<select data-k="danh_muc"><option value="">Giữ như YouTube đang đặt</option>${(d.danh_muc || []).map(([g, c]) => `<option value="${g}" ${tc.danh_muc === g ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`,
    );
    h += dong(
      'Bình luận',
      coKhong(id, 'binh_luan', tc.binh_luan !== false, 'Bật', 'Tắt'),
      'Video dành cho trẻ em thì YouTube tự tắt bình luận.',
    );
    h += dong(
      'Hiện số người xem thích video này',
      ba('hien_thich', tc.hien_thich, nt, 'Hiện', 'Ẩn'),
    );
    h += dong(
      'Mức độ phù hợp để chạy quảng cáo',
      '<div class="goi-y-nho" style="margin:6px 0 0">Tự làm: kênh bật kiếm tiền thì phần mềm tick "Không chứa nội dung nào ở trên" rồi bấm "Gửi thông tin đánh giá".</div>',
    );
    h += sapCo(SAP_CO.youtube);
  } else if (nt === 'tiktok') {
    h += '<div class="chk-nhom">Cài đặt</div>';
    h += dong('Người có thể nhìn thấy bài đăng này', chonQuyen(nt, tc.quyen));
    h += dong(
      'Cho phép người dùng',
      tick(CONG.tiktok, tc),
      'TikTok Studio gộp Duet và Stitch thành 1 ô "Sử dụng lại nội dung": tick 1 trong 2 là bật.',
    );
    h += dong(
      'Khai báo nội dung bài đăng',
      tick(CONG.tiktok_kb, tc),
      'Cho người khác biết bài đăng này quảng bá thương hiệu, sản phẩm hay dịch vụ.',
    );
    h += dong(
      'Kiểm soát khán giả',
      ba('tuoi_18', tc.tuoi_18, nt, 'Chỉ cho người từ 18 tuổi trở lên', 'Tắt'),
    );
    h += dong('Nội dung tải lên chất lượng cao', ba('hd', tc.hd, nt, 'Bật', 'Tắt'));
    h += dong('Kiểm tra bản quyền nhạc', ba('kiem_nhac', tc.kiem_nhac, nt, 'Bật', 'Tắt'));
    h += dong(
      '📑 Danh sách phát',
      oDs(false),
      (dsGoiY ? dsGoiY + '. ' : '') +
        'Chỉ tài khoản đủ điều kiện mới có ô "Thêm vào Danh sách phát". Danh sách được đọc lại mỗi lần đăng / ▶ Chạy thử.',
    );
    h += dong(
      'Ảnh bìa',
      '<div class="goi-y-nho" style="margin:6px 0 0">Tự làm: phần mềm đặt ảnh bìa bạn chọn trên thẻ video.</div>',
    );
    h += dong(
      'Thời điểm đăng',
      '<div class="goi-y-nho" style="margin:6px 0 0">Dùng nút ⏰ Hẹn giờ trên thẻ video hoặc Giờ vàng.</div>',
    );
    h += sapCo(SAP_CO.tiktok);
  } else if (nt === 'facebook') {
    h += '<div class="chk-nhom">Facebook</div>';
    const dich = (k.dich_ds || []).find((p) => p.id === k.dich);
    h += dong(
      'Đăng vào',
      `<div style="padding-top:6px"><b>${esc(dich ? dich.ten : k.ten_dang_nhap || k.tai_khoan || 'Chưa chọn')}</b></div>`,
      'Đổi Trang ở ô "Đăng vào" trên dòng kênh (Cài đặt › Hồ sơ và kênh).',
    );
    h += sapCo(SAP_CO.facebook);
  } else if (nt === 'shopee') {
    h += '<div class="chk-nhom">Shopee Video</div>';
    h += dong('Cho phép', tick(CONG.shopee, tc));
    h += sapCo(SAP_CO.shopee);
  }
  h += '<div class="chk-nhom">Chung</div>';
  const ghim = nt === 'tiktok' || nt === 'shopee';
  h += dong(
    '🛒 Gắn sản phẩm',
    `<div class="chk-chon"><label><input type="checkbox" data-k="ghim_bat" ${(tc.ghim_bat ?? (tc.tu_dong_sp || false)) ? 'checked' : ''}>${ghim ? 'Bật gắn sản phẩm' : 'Bật gắn link mua'}</label>${ghim ? `<label><input type="checkbox" data-k="tu_dong_sp" ${tc.tu_dong_sp ? 'checked' : ''}>🤖 Tự động ghim sản phẩm AI thấy trong video</label>` : ''}</div>${ghim ? '' : `<input type="text" data-k="link_sp" value="${esc(tc.link_sp || '')}" placeholder="https://… link mua mặc định (đặt ở dòng đầu mô tả)" style="margin-top:6px">`}`,
    'Gắn sản phẩm hoặc link mua vào video khi nền tảng hỗ trợ.',
  );
  h += dong(
    'Hashtag cố định cuối',
    `<input type="text" data-k="tag_cuoi" value="${esc(tc.tag_cuoi || '')}" maxlength="300" placeholder="#yourshop #yourbrand">`,
    nt === 'shopee'
      ? 'Shopee chỉ nhận 150 ký tự: hashtag nào không vừa thì bỏ.'
      : 'Thêm vào cuối mô tả của mọi video đăng lên kênh này.',
  );
  h += dong(
    'Câu chèn cuối',
    `<textarea data-k="cau_cuoi" maxlength="500" placeholder="vd: Liên hệ shop · Mua tại: https://…">${esc(tc.cau_cuoi || '')}</textarea>`,
    nt === 'shopee' ? 'Chỉ thêm khi còn đủ chỗ trong 150 ký tự.' : '',
  );
  return h;
}

function docBang(nen, tc) {
  const out = { ...tc };
  for (const o of nen.querySelectorAll('[data-k]')) {
    const k = o.dataset.k;
    if (o.type === 'radio') {
      if (o.checked) out[k] = o.value === '1';
    } else if (o.type === 'checkbox') out[k] = o.checked;
    else if (o.hasAttribute('data-ba')) out[k] = o.value === '' ? '' : o.value === '1';
    else out[k] = o.value.trim();
  }
  return out;
}
const tenKenh = (k) =>
  `${TEN_NT[k.nt] || k.nt}${k.ten_dang_nhap || k.tai_khoan ? ' · ' + (k.ten_dang_nhap || k.tai_khoan) : ''}`;

// Gắn xử lý nút Lưu / Lấy từ kênh cho 1 bảng (trong hộp nổi hoặc trong thẻ Cài đặt)
function ganXuLy(nen, k, d, goi, xong) {
  const tt = nen.querySelector('.chk-tt');
  nen.addEventListener('click', async (e) => {
    const luu = e.target.closest('[data-chk="luu"]');
    const doc = e.target.closest('[data-chk-doc]');
    if (luu) {
      luu.disabled = true;
      try {
        const kq = await goi(`kenh/${k.id}/cau-hinh`, {
          tc: docBang(nen, d.tc),
        });
        d.tc = kq.tc || d.tc;
        tt.style.color = 'var(--xanh)';
        tt.textContent = `✓ Đã lưu, video sau tự dùng (${new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })})`;
        thongBao(`Đã lưu, video sau tự dùng · ${tenKenh(k)}`);
        xong?.();
      } catch (er) {
        tt.textContent = er.message;
        tt.style.color = 'var(--do)';
      } finally {
        luu.disabled = false;
      }
    } else if (doc) {
      doc.disabled = true;
      tt.style.color = '';
      tt.innerHTML =
        '<span class="cham-quay"></span> Đang đọc danh sách phát trên kênh (chạy ngầm, ~15 giây)…';
      try {
        const kq = await goi(`kenh/${k.id}/danh-sach-phat`, {});
        const ds = kq.ds_phat?.ds || [];
        nen.querySelector('datalist').innerHTML = ds
          .map((t) => `<option value="${esc(t)}">`)
          .join('');
        tt.textContent = ds.length
          ? `Kênh có ${ds.length} danh sách phát: ${ds.slice(0, 6).join(', ')}${ds.length > 6 ? '…' : ''} (bấm vào ô để chọn)`
          : 'Kênh chưa có danh sách phát nào: tạo trong YouTube Studio trước';
        const o = nen.querySelector('[data-k="danh_sach"]');
        if (ds.length && !o.value) {
          o.focus();
          o.showPicker?.();
        }
      } catch (er) {
        tt.textContent = er.message;
        tt.style.color = 'var(--do)';
      } finally {
        doc.disabled = false;
      }
    }
  });
}

// Vẽ bảng ngay trong 1 khung (thẻ "🚀 Đăng bài" ở Cài đặt)
let soBang = 0;
export async function veCauHinhTrong(hop, k, goi) {
  capCss();
  hop.innerHTML =
    '<div class="chk-trong"><div class="goi-y-nho" style="padding:12px 0"><span class="cham-quay"></span> Đang mở…</div></div>';
  const d = await goi(`kenh/${k.id}/cau-hinh`, {});
  const id = `b${++soBang}`;
  hop.innerHTML = `<div class="chk-trong">${veThan(k, d, id)}<div class="chk-cuoi"><span class="chk-tt"></span><button type="button" class="nut chinh chk-luu-to" data-chk="luu">💾 Lưu mặc định</button></div></div>`;
  ganXuLy(hop.firstElementChild, k, d, goi);
}

// Hộp nổi (bấm vào kênh ở "Hồ sơ và kênh")
export async function moCauHinhKenh(k, goi) {
  capCss();
  const d = await goi(`kenh/${k.id}/cau-hinh`, {});
  const id = `h${++soBang}`;
  const nen = document.createElement('div');
  nen.className = 'hop-hoi-nen';
  nen.innerHTML = `<div class="chk" role="dialog" aria-label="Cài đặt đăng đầy đủ"><div class="chk-dau"><b>⚙ Cài đặt đăng đầy đủ · ${esc(tenKenh(k))}</b><small>Video mới gửi lên sẽ tự dùng các cài đặt này. Sửa riêng từng video ở thẻ video.</small></div>
    <div class="chk-than">${veThan(k, d, id)}</div>
    <div class="chk-cuoi"><span class="chk-tt"></span><button type="button" class="nut" data-chk="huy">Đóng</button><button type="button" class="nut chinh chk-luu-to" data-chk="luu">💾 Lưu mặc định</button></div></div>`;
  document.body.append(nen);
  const dongHop = () => {
    nen.remove();
    document.removeEventListener('keydown', phim, true);
  };
  const phim = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      dongHop();
    }
  };
  document.addEventListener('keydown', phim, true);
  nen.addEventListener('click', (e) => {
    if (e.target === nen || e.target.closest('[data-chk="huy"]')) dongHop();
  });
  ganXuLy(nen, k, d, goi, () => setTimeout(dongHop, 700));
}
