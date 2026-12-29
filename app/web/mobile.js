import {
  kenhCua,
  dangCoKiem,
  bieuKenh,
  NT,
  $,
  $$,
  esc,
  co,
  giay,
  luc,
  thongBao,
  nhanTrangThai,
  bangTienTrinh,
  chipNt,
  loiNt,
  cauMoDau,
  boSoan,
  taiLenFile,
  studioSelection,
  veSapDang,
  veGioVang,
  gianKichBan,
  ghiChuHuy,
  nhanHoSo,
  doiHoSoViec,
} from '/web/shared.js';
import { moCauHinhKenh } from '/web/channel-settings.js';

const API = '/api/dt/';
const KHOA_TOKEN = 'ldhqd_token';
const KHOA_CHON = 'ldhqd_chon';
let token = localStorage.getItem(KHOA_TOKEN) || '';
let TT = null;
const THE = new Map();

function tenDienThoai() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua)) return 'iPad';
  const m = ua.match(/Android[^;]*;\s*([^;)]+?)(?:\s+Build|\))/);
  if (m) return m[1].trim().slice(0, 40);
  return /Android/.test(ua) ? 'Điện thoại Android' : 'Điện thoại';
}

class LoiNoi extends Error {}
async function goi(duong, body) {
  const coThan = body !== undefined;
  const r = await fetch(API + duong, {
    method: coThan ? 'POST' : 'GET',
    headers: {
      'X-LDH-T': token,
      ...(coThan ? { 'Content-Type': 'application/json' } : {}),
    },
    body: coThan ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) {
    localStorage.removeItem(KHOA_TOKEN);
    token = '';
    hienChuaNoi(j.loi);
    throw new LoiNoi(j.loi || 'Chưa kết nối');
  }
  if (!r.ok) throw new Error(j.loi || 'Lỗi ' + r.status);
  return j;
}

function hienChuaNoi(loi) {
  $('#tab-dt').hidden = true;
  $('#da-noi').hidden = true;
  $('#chua-noi').hidden = false;
  $('#loi-noi').hidden = !loi;
  $('#loi-noi').textContent = loi || '';
}

async function ghep(ma) {
  const r = await fetch(API + 'ghep', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ma, ten: tenDienThoai() }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.loi || 'Không kết nối được');
  token = j.token;
  localStorage.setItem(KHOA_TOKEN, token);
}

// Preserve the native iOS file picker while making its label keyboard accessible.
document.addEventListener('keydown', (event) => {
  const picker = event.target.closest?.('[data-file-input]');
  if (picker && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    document.getElementById(picker.dataset.fileInput)?.click();
  }
});

// ---------- Lựa chọn gửi ----------
function docChon() {
  try {
    return JSON.parse(localStorage.getItem(KHOA_CHON)) || null;
  } catch {
    return null;
  }
}
// Sau khi AI viết xong: chờ duyệt | đăng ngay | tự xếp vào lịch giờ vàng
const SAU_AI_GHI = {
  'cho-duyet': 'AI viết xong thì dừng lại, bạn xem rồi bấm Đăng hoặc Hẹn giờ.',
  'dang-ngay':
    'Máy tính nhận xong, AI viết xong là đăng luôn lên các kênh đã tích. AI viết lỗi thì không đăng, báo về đây để bấm Viết lại.',
  'len-lich': 'Máy tính tự xếp vào giờ vàng kế tiếp của từng kênh, các bài cách nhau đều.',
  'chi-chuyen':
    'Giữ nguyên ảnh, video hoặc tài liệu và lưu vào Downloads trên máy tính. Mỗi file tối đa 2 GB.',
};
let sauAi = 'cho-duyet';
function veSauAi() {
  $$('#sau-ai button').forEach((b) => b.classList.toggle('dang-chon', b.dataset.v === sauAi));
  $('.khung-gui')?.classList.toggle('chi-chuyen', sauAi === 'chi-chuyen');
  // Trang chính không còn ô chọn hồ sơ / cách đăng: chọn file xong mới hiện hộp (đăng hoặc chỉ chuyển)
  $('#nut-gui-chu').textContent = 'Chọn video';
  $('#nut-gui-phu').textContent = 'Đăng lên kênh hoặc chỉ chuyển về máy tính';
  $('#sau-ai-ghi').textContent = SAU_AI_GHI[sauAi];
  veCanhMay();
}
// Đăng ngay / lên lịch mà máy này chưa đăng nhập kênh shop vẫn dùng: báo trước (chọn máy khác hoặc bỏ kênh đó)
const KHOA_BO_KENH = 'ldhBoKenhChuaDn';
function veCanhMay() {
  let d = $('#canh-may');
  const hs = hoSoNay();
  if (!hs || !TT || !['dang-ngay', 'len-lich'].includes(sauAi)) {
    if (d) d.hidden = true;
    return;
  }
  const c = docChon() || TT.mac_dinh || {};
  const tich = c.theo?.[hs.id];
  const macDinh = c.nen_tang || TT.mac_dinh?.nen_tang || {};
  const bo = JSON.parse(localStorage.getItem(KHOA_BO_KENH) || '{}');
  const thieu = (hs.kenh || []).filter(
    (k) =>
      !k.ket_noi &&
      !bo[hs.id + '|' + k.id] &&
      (tich && k.id in tich
        ? tich[k.id]
        : hs.nen_tang_md && k.id in hs.nen_tang_md
          ? hs.nen_tang_md[k.id]
          : hs.tich
            ? hs.tich[k.id]
            : macDinh[k.nt]),
  );
  if (!thieu.length) {
    if (d) d.hidden = true;
    return;
  }
  if (!d) {
    d = document.createElement('div');
    d.id = 'canh-may';
    d.className = 'hop-canh-bao canh-may';
    $('#sau-ai-ghi').after(d);
  }
  const ten = thieu.map((k) => k.ten || NT.find((n) => n.id === k.nt)?.ten || k.nt).join(', ');
  d.hidden = false;
  d.innerHTML =
    `<b>${esc(TT.ten_may || 'Máy này')}</b> chưa đăng nhập ${esc(ten)}: video sẽ không lên ${esc(ten)}. Chọn máy khác hoặc bỏ ${esc(ten)}.` +
    `<div class="hang-nut" style="margin-top:8px">${sessionStorage.getItem('ldhTuUp') ? `<a class="nut nho" href="${TRANG_CHON_MAY}">Chọn máy khác</a>` : ''}<button type="button" class="nut nho" data-bo-kenh="${esc(thieu.map((k) => k.id).join(','))}">Bỏ ${esc(ten)}</button></div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-bo-kenh]');
  if (!b) return;
  const hs = hoSoNay();
  const bo = JSON.parse(localStorage.getItem(KHOA_BO_KENH) || '{}');
  for (const kid of b.dataset.boKenh.split(',')) bo[hs.id + '|' + kid] = 1;
  localStorage.setItem(KHOA_BO_KENH, JSON.stringify(bo));
  veCanhMay();
  thongBao('Đã bỏ: video gửi máy này chỉ lên các kênh đã đăng nhập');
});
// Điện thoại nhớ hồ sơ + kênh đã tích riêng cho từng hồ sơ (không phụ thuộc hồ sơ đang mở trên máy tính)
let hoSoChon = '';
const nhieuHoSo = () => (TT?.ho_so?.length || 0) > 1;
const hoSoNay = () =>
  TT?.ho_so?.find((h) => h.id === hoSoChon) ||
  TT?.ho_so?.find((h) => h.id === TT.ho_so_chon) ||
  TT?.ho_so?.[0] ||
  null;
const kenhTich = () => Object.fromEntries($$('#nt input').map((c) => [c.dataset.nt, c.checked]));
function luuChon() {
  const cu = docChon() || {};
  localStorage.setItem(
    KHOA_CHON,
    JSON.stringify({
      ho_so: hoSoChon,
      hs_pc: cu.hs_pc,
      luc_chon: cu.luc_chon,
      theo: { ...(cu.theo || {}), [hoSoChon]: kenhTich() },
      sau_ai: sauAi,
    }),
  );
}
function veChon() {
  const c = docChon() || TT.mac_dinh;
  if (!hoSoChon) {
    // Hồ sơ gửi video = hồ sơ máy tính đang mặc định (khỏi lộn kênh). Chỉ giữ lựa chọn tay trên điện thoại nếu vừa chọn (≤30 phút)
    // và máy tính chưa đổi hồ sơ mặc định từ đó (anh Huy 15/12/2026: video vào ANH THỢ ĐỘ trong khi mặc định là ANH THỢ ĐỤNG)
    const giu = c.ho_so && c.hs_pc === TT.ho_so_chon && Date.now() - (c.luc_chon || 0) < 30 * 60000;
    hoSoChon = giu ? c.ho_so : TT.ho_so_chon || c.ho_so || '';
  }
  const hs = hoSoNay();
  hoSoChon = hs?.id || '';
  const o = $('#dt-ho-so');
  $('#khoi-ho-so').hidden = !(TT.ho_so || []).length;
  o.innerHTML = (TT.ho_so || [])
    .map((h) => `<option value="${esc(h.id)}">${esc(h.ten)}</option>`)
    .join('');
  o.value = hoSoChon;
  $('#dt-hs-chip').innerHTML = theHoSo(hoSoChon, 'data-hs-gui');
  // Chưa tích lần nào cho hồ sơ này: theo cài đặt mặc định từng nền tảng (bản cũ lưu theo nền tảng ở c.nen_tang)
  const tich = c.theo?.[hoSoChon];
  const macDinh = c.nen_tang || TT.mac_dinh.nen_tang || {};
  $('#nt').innerHTML =
    (hs?.kenh || [])
      .map((k) => {
        // Chưa tích trên điện thoại: theo mặc định của shop (đặt ở máy tính khi đổi tích trên thẻ video), rồi mới tới mặc định chung
        const mdShop = hs?.nen_tang_md;
        const bat = tich ? tich[k.id] : mdShop && k.id in mdShop ? mdShop[k.id] : macDinh[k.nt];
        if (!k.ket_noi)
          return `<label title="Phải đăng nhập để đăng video" onclick="event.preventDefault();this.querySelector('small').style.color='#ff5a36'"><input type="checkbox" disabled><span>${bieuKenh(k)}<small style="display:block;font-size:11px;color:#ff5a36">Phải đăng nhập ở máy tính để đăng</small></span></label>`;
        return `<label title="${esc(k.tai_khoan || '')}"><input type="checkbox" data-nt="${esc(k.id)}" ${bat ? 'checked' : ''}><span>${bieuKenh(k)}</span></label>`;
      })
      .join('') ||
    '<div class="goi-y-nho">Hồ sơ này chưa có kênh: thêm ở máy tính, tab Cài đặt.</div>';
  // Lựa chọn lưu từ bản cũ chỉ có "tu_dang" (bật / tắt)
  sauAi = SAU_AI_GHI[c.sau_ai] ? c.sau_ai : c.tu_dang ? 'dang-ngay' : 'cho-duyet';
  veSauAi();
}
// Thẻ hồ sơ shop: tên + số kênh đã nối
function theHoSo(chon, thuocTinh) {
  const laGui = thuocTinh === 'data-hs-gui';
  return (TT?.ho_so || [])
    .map((h) => {
      const noi = (h.kenh || []).filter((k) => k.ket_noi).length;
      const dc = h.id === chon;
      const md = h.ten === 'Shop của tôi';
      return `<div role="button" tabindex="0" class="dt-hs${dc ? ' dang-chon' : ''}" ${thuocTinh}="${esc(h.id)}"><b>${esc(h.ten)}${laGui && dc ? ' <i class="dt-hs-but"></i>' : ''}</b>${laGui && dc ? `<button type="button" class="dt-hs-cd" data-hs-cd-dt="${esc(h.id)}" aria-label="Cài đặt shop"></button>` : ''}${laGui && dc && md ? '<small class="dt-hs-nhac">Bấm để đặt tên shop</small>' : ''}<small>${noi}/${(h.kenh || []).length} kênh đã nối${(h.kenh || []).length ? ' · ' + [...new Set(h.kenh.map((k) => NT.find((n) => n.id === k.nt)?.ten || k.nt))].join(', ') : ''}</small></div>`;
    })
    .join('');
}
// Sửa tên shop ngay trên thẻ: Enter / chạm ra ngoài là lưu, máy tính đổi theo liền
function suaTenDt(id) {
  const the = $(`#dt-hs-chip [data-hs-gui="${CSS.escape(id)}"]`);
  const h = TT?.ho_so?.find((x) => x.id === id);
  if (!the || !h || $('#dt-ten-o')) return;
  const o = document.createElement('input');
  o.id = 'dt-ten-o';
  o.className = 'o-nhap dt-ten-o';
  o.maxLength = 60;
  o.value = h.ten === 'Shop của tôi' ? '' : h.ten;
  o.placeholder = 'Tên shop, vd: Máy ấp trứng 5 sao';
  the.replaceWith(o);
  o.focus();
  let xong = false;
  const ket = async (luu) => {
    if (xong) return;
    xong = true;
    const ten = o.value.trim();
    if (luu && ten && ten !== h.ten) {
      try {
        await goi(`ho-so/${encodeURIComponent(id)}/luu`, { ten });
        TT = await goi('trang-thai');
        thongBao('Đã đổi tên shop, máy tính đã cập nhật');
      } catch (er) {
        thongBao(er.message, true);
      }
    }
    veChon();
  };
  o.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      ket(true);
    }
    if (e.key === 'Escape') ket(false);
  });
  o.addEventListener('blur', () => ket(true));
}
function moCaiDatDtShop(id) {
  cdHs = id;
  moTab('cai-dat');
}
let giuHs = null;
let vuaGiuHs = false;
$('#dt-hs-chip').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-hs-gui]');
  if (!b || e.target.closest('.dt-hs-cd')) return;
  vuaGiuHs = false;
  giuHs = setTimeout(() => {
    vuaGiuHs = true;
    moCaiDatDtShop(b.dataset.hsGui);
  }, 650);
});
for (const ev of ['pointerup', 'pointerleave', 'pointercancel'])
  $('#dt-hs-chip').addEventListener(ev, () => clearTimeout(giuHs));
$('#dt-hs-chip').addEventListener('click', (e) => {
  const cd = e.target.closest('[data-hs-cd-dt]');
  if (cd) return moCaiDatDtShop(cd.dataset.hsCdDt);
  const b = e.target.closest('[data-hs-gui]');
  if (!b) return;
  if (vuaGiuHs) {
    vuaGiuHs = false;
    return;
  }
  if (b.dataset.hsGui === hoSoChon) return suaTenDt(hoSoChon);
  $('#dt-ho-so').value = b.dataset.hsGui;
  $('#dt-ho-so').dispatchEvent(new Event('change'));
});
$('#nt').addEventListener('change', luuChon);
$('#dt-ho-so').addEventListener('change', (e) => {
  hoSoChon = e.target.value;
  const cu = docChon() || {};
  localStorage.setItem(
    KHOA_CHON,
    JSON.stringify({
      ...cu,
      ho_so: hoSoChon,
      sau_ai: sauAi,
      hs_pc: TT?.ho_so_chon,
      luc_chon: Date.now(),
    }),
  );
  veChon();
  if (tabDangMo === 'lich') napLich();
});
$('#sau-ai').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-v]');
  if (!b) return;
  sauAi = b.dataset.v;
  veSauAi();
  luuChon();
});

// ---------- Gửi file ----------
const hangGui = [];
let dangGui = false;
const idDangGui = new Set(); // các file trang này đang gửi (để phân biệt với file gửi dở từ lần trước)

// Giữ màn hình sáng trong lúc gửi. Trang chạy http trong mạng nhà nên trình duyệt không cho dùng Wake Lock,
// phải phát 1 video im lặng tí hon. Video phải được "mở khóa" bằng 1 lần chạm của người dùng (lúc bấm nút chọn file).
let videoThuc = null;
function moKhoaThuc() {
  try {
    if (!videoThuc) {
      videoThuc = document.createElement('video');
      videoThuc.setAttribute('playsinline', '');
      videoThuc.setAttribute('title', 'LUU DINH HUNG đang gửi video');
      videoThuc.loop = true;
      videoThuc.src = '/web/thuc.mp4';
      videoThuc.style.cssText =
        'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:.01;pointer-events:none';
      document.body.append(videoThuc);
    }
    const p = videoThuc.play();
    if (p?.then)
      p.then(() => {
        if (!dangGui) videoThuc.pause();
      }).catch(() => {});
  } catch {
    /* máy không cho phát */
  }
}
function thuc(bat) {
  try {
    if (bat) videoThuc?.play()?.catch(() => {});
    else videoThuc?.pause();
  } catch {
    /* bỏ qua */
  }
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dangGui) thuc(true);
});

function conLai(giayCon) {
  if (!Number.isFinite(giayCon) || giayCon <= 0) return '';
  if (giayCon < 60) return ` · còn ${Math.ceil(giayCon)} giây`;
  return ` · còn ${Math.ceil(giayCon / 60)} phút`;
}

function taoTheGui(file) {
  const el = document.createElement('div');
  el.className = 'the gui';
  el.innerHTML = `<div class="dong1"><span class="ten">${esc(file.name)}</span><span class="phan-tram">Chờ gửi</span><button type="button" class="bo-gui" aria-label="Bỏ file này"></button></div><div class="thanh"><i style="width:0%"></i></div><div class="chi-tiet">${co(file.size)}</div>`;
  $('#hang-gui').prepend(el);
  return el;
}

// Bảng "Đang gửi" cố định đáy màn hình: "Đang gửi 2/5" + thanh tổng cả lượt + thanh file đang chạy
const GUI_NAY = { pt: 0, phu: '', ten: '', da: 0 };
const LUOT = { tong: 0, xong: 0, loi: [], byteTong: 0, byteXong: 0, toc: 0 }; // đếm từ lúc bắt đầu gửi tới khi hết hàng
let ketHen = 0;
function veBaoGui() {
  if (!dangGui && !$('#bg-ket').hidden) return; // đang hiện kết quả lượt vừa xong
  $('#bao-gui').hidden = !dangGui;
  $('#bao-gui').classList.remove('bg-xong', 'bg-co-loi');
  document.body.classList.toggle('dang-gui-file', dangGui);
  if (!dangGui) return;
  const nhieu = LUOT.tong > 1;
  const da = LUOT.byteXong + GUI_NAY.da;
  const pt = nhieu ? (LUOT.byteTong ? Math.min(100, (da / LUOT.byteTong) * 100) : 0) : GUI_NAY.pt;
  $('#bao-gui-chu').textContent = nhieu
    ? `Đang gửi ${Math.min(LUOT.tong, LUOT.xong + LUOT.loi.length + 1)}/${LUOT.tong}`
    : 'Đang gửi lên máy tính';
  $('#bao-gui-pt').textContent = pt.toFixed(0) + '%';
  $('#bao-gui-thanh').style.width = pt.toFixed(1) + '%';
  $('#bao-gui-phu').textContent = nhieu
    ? `Tổng: ${co(da)} / ${co(LUOT.byteTong)} · ${pt.toFixed(0)}%${LUOT.toc > 0 ? conLai((LUOT.byteTong - da) / LUOT.toc).replace(' · còn ', ' · còn ~') : ''}`
    : GUI_NAY.phu;
  $('#bg-file').hidden = !nhieu;
  if (nhieu) {
    $('#bg-file-ten').textContent = GUI_NAY.ten;
    $('#bg-file-pt').textContent = GUI_NAY.pt.toFixed(0) + '%';
    $('#bg-file-thanh').style.width = GUI_NAY.pt.toFixed(1) + '%';
    $('#bg-file-phu').textContent = GUI_NAY.phu;
  }
}
// Hết hàng: "Đã gửi 5/5 file" 2 giây rồi ẩn; có file lỗi thì giữ bảng + nút Gửi lại
function ketLuot() {
  clearTimeout(ketHen);
  const tong = LUOT.tong;
  if (!tong) return;
  const loi = LUOT.loi.slice();
  $('#bao-gui').hidden = false;
  $('#bg-file').hidden = true;
  $('#bao-gui').classList.toggle('bg-xong', !loi.length);
  $('#bao-gui').classList.toggle('bg-co-loi', Boolean(loi.length));
  $('#bao-gui-chu').textContent = loi.length
    ? `${LUOT.xong}/${tong} xong · ${loi.length} lỗi`
    : `Đã gửi ${LUOT.xong}/${tong} file`;
  $('#bao-gui-pt').textContent = '';
  $('#bao-gui-thanh').style.width = '100%';
  $('#bao-gui-phu').textContent = loi.length
    ? loi.map((x) => '' + x.file.name).join(' · ')
    : 'Máy tính đã nhận hết.';
  $('#bg-ket').hidden = false;
  $('#bg-ket').innerHTML = loi.length
    ? '<button type="button" class="nut nho" data-gui-lai-het>⟳ Gửi lại file lỗi</button> <button type="button" class="nut nho" data-dong-ket>Đóng</button>'
    : '';
  Object.assign(LUOT, {
    tong: 0,
    xong: 0,
    loi: [],
    byteTong: 0,
    byteXong: 0,
    toc: 0,
  });
  if (!loi.length) ketHen = setTimeout(dongKet, 2000);
  else LUOT_LOI = loi;
}
let LUOT_LOI = [];
function dongKet() {
  $('#bg-ket').hidden = true;
  $('#bao-gui').hidden = !dangGui;
  $('#bao-gui').classList.remove('bg-xong', 'bg-co-loi');
  document.body.classList.toggle('dang-gui-file', dangGui);
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-dong-ket]')) {
    LUOT_LOI = [];
    dongKet();
  }
  if (e.target.closest('[data-gui-lai-het]')) {
    const ds = LUOT_LOI;
    LUOT_LOI = [];
    dongKet();
    guiLai(ds);
  }
  const g = e.target.closest('[data-gui-lai]');
  if (g) {
    const x = LOI_FILE.get(g.dataset.guiLai);
    if (x) {
      LOI_FILE.delete(g.dataset.guiLai);
      g.closest('.the')?.remove();
      guiLai([x]);
    }
  }
});
const LOI_FILE = new Map(); // mã thẻ -> { file, them } của file gửi lỗi (nút Gửi lại trên thẻ)
function guiLai(ds) {
  for (const x of ds) {
    DA_CHON.delete(`${x.file.name}|${x.file.size}|${x.file.lastModified}`);
  }
  for (const x of ds) themVaoHang(x.file, x.them);
  chayGui();
  veBaoGui();
}

// Việc gửi dở lưu trên máy (iPhone có thể xóa hẳn trang khi tắt màn hình lâu): mở lại thì hỏi gửi tiếp
const KHOA_DO = 'ldhGuiDo';
const docDo = () => {
  try {
    return JSON.parse(localStorage.getItem(KHOA_DO)) || {};
  } catch {
    return {};
  }
};
let ghiDoLuc = 0;
function ghiDo(file, pt, epGhi = false, options) {
  if (!epGhi && Date.now() - ghiDoLuc < 2000) return;
  ghiDoLuc = Date.now();
  const d = docDo();
  const key = `${file.name}|${file.size}`;
  d[key] = {
    them: options || d[key]?.them,
    ten: file.name,
    co: file.size,
    sua: file.lastModified,
    pt: Math.round(pt),
    luc: Date.now(),
    video: /^video\//.test(file.type) || /\.(mp4|mov|m4v|3gp|webm|mkv)$/i.test(file.name),
  };
  try {
    localStorage.setItem(KHOA_DO, JSON.stringify(d));
  } catch {
    /* đầy bộ nhớ */
  }
}
function boDo(file) {
  const d = docDo();
  delete d[`${file.name}|${file.size}`];
  try {
    localStorage.setItem(KHOA_DO, JSON.stringify(d));
  } catch {
    /* bỏ qua */
  }
  veGuiDo();
}
function veGuiDo() {
  const o = $('#gui-do');
  if (!o) return;
  const d = docDo();
  const ds = Object.entries(d).filter(([, x]) => Date.now() - x.luc < 12 * 3600000);
  if (ds.length !== Object.keys(d).length) {
    try {
      localStorage.setItem(KHOA_DO, JSON.stringify(Object.fromEntries(ds)));
    } catch {
      /* bỏ qua */
    }
  }
  const chua = ds.filter(
    ([, x]) =>
      !idDangGui.size ||
      !hangGui
        .concat(dangGuiFile ? [dangGuiFile] : [])
        .some((h) => h.file.name === x.ten && h.file.size === x.co),
  );
  o.hidden = !chua.length || dangGui;
  if (o.hidden) return;
  const dau = chua[0][1];
  o.innerHTML = `<div class="gd-chu"><b>⏸ Gửi tiếp ${esc(dau.ten)} (đã ${dau.pt}%)?</b><span>${chua.length > 1 ? `Còn ${chua.length} file gửi dở. ` : ''}Trình duyệt bắt chọn lại file: bấm nút dưới, chọn ĐÚNG file đó, app chỉ gửi phần còn thiếu.</span></div><div class="gd-nut"><button type="button" class="nut chinh" data-gd-chon="${dau.video ? 'video' : 'file'}">Chọn lại file để gửi tiếp</button><button type="button" class="nut" data-gd-bo>Bỏ</button></div>`;
}
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-gd-chon]');
  if (c) {
    moKhoaThuc();
    $(c.dataset.gdChon === 'video' ? '#chon-video' : '#chon-file').click();
  }
  if (e.target.closest('[data-gd-bo]')) {
    try {
      localStorage.removeItem(KHOA_DO);
    } catch {
      /* bỏ qua */
    }
    veGuiDo();
  }
});
let dangGuiFile = null;
let huyDangGui = false; // đã bấm Hủy khi file đang gửi chưa có mã bên máy tính

// Bỏ các file đang chờ trong hàng (chưa gửi): thẻ báo Đã hủy, cho chọn lại được. Trả số file đã bỏ.
function boHangGui(loc, lyDo = 'Đã hủy, chưa gửi') {
  let n = 0;
  for (let i = hangGui.length - 1; i >= 0; i--) {
    const m = hangGui[i];
    if (!loc(m)) continue;
    hangGui.splice(i, 1);
    n++;
    $('.phan-tram', m.el).textContent = 'Đã hủy';
    $('.chi-tiet', m.el).textContent = lyDo;
    m.el.classList.add('loi');
    setTimeout(() => m.el.remove(), 6000);
    boDo(m.file);
    DA_CHON.delete(`${m.file.name}|${m.file.size}|${m.file.lastModified}`);
    LUOT.tong = Math.max(0, LUOT.tong - 1);
    LUOT.byteTong = Math.max(0, LUOT.byteTong - m.file.size);
  }
  veBaoGui();
  return n;
}
// Hủy gửi: file đang gửi bị xóa bên máy tính (lần gửi khúc kế tiếp nhận 409 và dừng), file chờ thì bỏ khỏi hàng
function huyGuiTatCa() {
  const n = boHangGui(() => true);
  if (dangGuiFile) huyDangGui = true;
  for (const id of idDangGui) goi(`viec/${id}/xoa`, {}).catch(() => {});
  thongBao('Đã hủy gửi');
  return n;
}
$('#bg-huy')?.addEventListener('click', () => {
  const con = hangGui.length + (dangGuiFile ? 1 : 0);
  if (
    !con ||
    !confirm(
      con > 1
        ? `Hủy gửi cả ${con} file? Phần file đang gửi sẽ bị xóa bên máy tính.`
        : 'Hủy gửi file này?',
    )
  )
    return;
  huyGuiTatCa();
});
$('#hang-gui').addEventListener('click', (e) => {
  const b = e.target.closest('.bo-gui');
  if (!b) return;
  const el = b.closest('.the.gui');
  if (dangGuiFile?.el === el) {
    if (!confirm('Hủy gửi file đang gửi? Phần đã gửi sẽ bị xóa.')) return;
    if (GUI_NAY.id) goi(`viec/${GUI_NAY.id}/xoa`, {}).catch((er) => thongBao(er.message, true));
    else huyDangGui = true;
    return;
  }
  boHangGui((m) => m.el === el, 'Đã bỏ file này, chưa gửi');
});

// Giữ màn hình sáng bằng Wake Lock (chỉ có khi trang chạy https, vd gửi từ xa); http trong mạng nhà dùng video im lặng
let khoaSang = null;
async function giuSang(bat) {
  try {
    if (bat && !khoaSang && 'wakeLock' in navigator && !document.hidden) {
      khoaSang = await navigator.wakeLock.request('screen');
      khoaSang.addEventListener('release', () => {
        khoaSang = null;
      });
    } else if (!bat && khoaSang) {
      await khoaSang.release();
      khoaSang = null;
    }
  } catch {
    khoaSang = null;
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !dangGui) return;
  giuSang(true);
  thongBao('Đã quay lại, đang gửi tiếp từ chỗ dở');
  veGuiDo();
});

async function chayGui() {
  if (dangGui) return;
  dangGui = true;
  thuc(true);
  giuSang(true);
  clearTimeout(ketHen);
  $('#bg-ket').hidden = true;
  while (hangGui.length) {
    const muc = hangGui.shift();
    const { file, el, them } = muc;
    dangGuiFile = muc;
    GUI_NAY.pt = 0;
    GUI_NAY.da = 0;
    GUI_NAY.id = '';
    huyDangGui = false;
    GUI_NAY.ten = file.name;
    GUI_NAY.phu = 'Đang bắt đầu…';
    el.classList.remove('xong', 'loi');
    veBaoGui();
    const t0 = performance.now();
    let idNay = '';
    try {
      await taiLenFile(file, {
        api: API,
        hdr: { 'X-LDH-T': token },
        them,
        tienDo(da, tong, tocDo, id, ghiChu) {
          if (id && id !== idNay) {
            idNay = id;
            GUI_NAY.id = id;
            idDangGui.add(id);
            // Bấm Hủy lúc máy tính chưa kịp trả mã file: có mã rồi thì xóa ngay, không để file chạy tiếp
            if (huyDangGui) goi(`viec/${id}/xoa`, {}).catch(() => {});
          }
          const pt = tong ? (da / tong) * 100 : 100;
          ghiDo(file, pt);
          GUI_NAY.da = da;
          if (tocDo > 0) LUOT.toc = tocDo;
          $('.phan-tram', el).textContent = `${pt.toFixed(0)}%`;
          $('.thanh i', el).style.width = pt.toFixed(1) + '%';
          $('.chi-tiet', el).textContent =
            ghiChu ||
            `${co(da)} / ${co(tong)}${tocDo > 0 ? ` · ${(tocDo / 1048576).toFixed(1)} MB/giây${conLai((tong - da) / tocDo)}` : ''}`;
          GUI_NAY.pt = pt;
          GUI_NAY.phu = $('.chi-tiet', el).textContent;
          veBaoGui();
        },
      });
      $('.phan-tram', el).textContent = 'Đã gửi';
      el.classList.add('xong');
      boDo(file);
      LUOT.xong++;
      LUOT.byteXong += file.size;
      if (!LUOT.toc) LUOT.toc = file.size / Math.max(0.5, (performance.now() - t0) / 1000);
      $('.chi-tiet', el).textContent =
        them.sau_ai === 'chi-chuyen'
          ? 'Máy tính đã nhận và lưu file gốc vào Downloads.'
          : them.studio
            ? 'Máy tính đã nhận clip nguồn cho lượt dựng.'
            : /^video\//.test(file.type) || /\.(mp4|mov|m4v|3gp|webm|mkv)$/i.test(file.name)
              ? 'Máy tính đã nhận. AI đang xem video và viết nội dung...'
              : 'Máy tính đã nhận và lưu file.';
      setTimeout(() => el.remove(), 8000);
    } catch (e) {
      if (e instanceof LoiNoi) break;
      if (e.huy) {
        // Bấm Hủy nhận ở máy tính (hoặc Hủy gửi ở điện thoại): báo rõ rồi mới bỏ thẻ
        $('.phan-tram', el).textContent = 'Đã hủy';
        $('.chi-tiet', el).textContent =
          'Máy tính đã hủy nhận file này. Muốn gửi lại thì chọn lại video.';
        el.classList.add('loi');
        setTimeout(() => el.remove(), 10000);
        idDangGui.delete(idNay);
        boDo(file);
        LUOT.tong = Math.max(0, LUOT.tong - 1);
        LUOT.byteTong = Math.max(0, LUOT.byteTong - file.size);
        if (e.huyLo)
          boHangGui((m) => m.them?.lo?.id === them?.lo?.id, 'Máy tính đã hủy cả lượt gửi');
        continue;
      }
      $('.phan-tram', el).textContent = 'Lỗi';
      $('.chi-tiet', el).textContent = e.message;
      el.classList.add('loi');
      // Nút Gửi lại ngay trên thẻ file lỗi
      const ma = Math.random().toString(36).slice(2, 10);
      LOI_FILE.set(ma, { file, them });
      $('.chi-tiet', el).insertAdjacentHTML(
        'afterend',
        `<button type="button" class="nut nho" data-gui-lai="${ma}" style="margin-top:6px">⟳ Gửi lại file này</button>`,
      );
      LUOT.loi.push({ file, them });
      LUOT.byteXong += file.size; // không tính phần còn thiếu vào thanh tổng nữa
    }
    idDangGui.delete(idNay);
    napViec();
  }
  dangGui = false;
  dangGuiFile = null;
  thuc(false);
  giuSang(false);
  ketLuot();
  veGuiDo();
}

const DA_CHON = new Map(); // chữ ký file -> lúc chọn
function themVaoHang(file, them) {
  if (!dangGui && !hangGui.length)
    Object.assign(LUOT, {
      tong: 0,
      xong: 0,
      loi: [],
      byteTong: 0,
      byteXong: 0,
      toc: 0,
    });
  LUOT.tong++;
  LUOT.byteTong += file.size || 0;
  hangGui.push({ file, el: taoTheGui(file), them });
  ghiDo(file, 0, true, them);
}
function themFile(files) {
  const bay = Date.now();
  const truoc = files.length;
  files = files.filter((f) => {
    const ky = `${f.name}|${f.size}|${f.lastModified}`;
    if (bay - (DA_CHON.get(ky) || 0) < 10 * 60000) return false;
    DA_CHON.set(ky, bay);
    return true;
  });
  if (truoc && !files.length)
    return thongBao('Video này vừa chọn rồi, đang gửi: không cần chọn lại');
  if (!files.length) return;
  const stored = docDo();
  const remaining = [];
  for (const file of files) {
    const saved = stored[`${file.name}|${file.size}`];
    if (saved?.them?.studio && Date.now() - saved.luc < 12 * 3600000) {
      themVaoHang(file, saved.them);
    } else {
      remaining.push(file);
    }
  }
  if (remaining.length < files.length) {
    chayGui();
    veBaoGui();
  }
  files = remaining;
  if (!files.length) return;
  // Chọn file xong luôn hiện hộp: 2 tab "Đăng video" (hồ sơ, kênh, cách đăng) | "Chỉ chuyển file sang máy tính". Trang chính không còn ô chọn hồ sơ / cách đăng.
  hoiGui(files.length).then((kq) => {
    if (!kq) {
      for (const f of files) DA_CHON.delete(`${f.name}|${f.size}|${f.lastModified}`);
      return thongBao('Chưa gửi file. Chọn lại khi sẵn sàng.');
    }
    if (kq.chi)
      return guiFiles(files, {
        ho_so: hoSoChon,
        nen_tang: {},
        sau_ai: 'chi-chuyen',
      });
    if (kq.ho_so !== hoSoChon) {
      $('#dt-ho-so').value = kq.ho_so;
      $('#dt-ho-so').dispatchEvent(new Event('change'));
    }
    $$('#nt input[data-nt]').forEach((c) => {
      c.checked = Boolean(kq.nen_tang[c.dataset.nt]);
    });
    $('#nt').dispatchEvent(new Event('change'));
    sauAi = kq.sau_ai;
    veSauAi();
    luuChon();
    guiFiles(files, { cachDung: kq.cachDung });
  });
}
// Kênh tích sẵn của 1 hồ sơ (giống veChon): lựa chọn đã nhớ trên điện thoại, rồi mặc định của shop, rồi mặc định chung. Kênh chưa nối thì không tích.
function tichSanCua(h) {
  const c = docChon() || TT.mac_dinh || {};
  const tich = c.theo?.[h.id];
  const macDinh = c.nen_tang || TT.mac_dinh?.nen_tang || {};
  return Object.fromEntries(
    (h.kenh || []).map((k) => [
      k.id,
      Boolean(
        k.ket_noi &&
          (tich
            ? tich[k.id]
            : h.nen_tang_md && k.id in h.nen_tang_md
              ? h.nen_tang_md[k.id]
              : macDinh[k.nt]),
      ),
    ]),
  );
}
// Hộp sau khi chọn file: tab Đăng video (hồ sơ + kênh + cách đăng) | Chỉ chuyển file. Trả { chi:true } | { ho_so, nen_tang, sau_ai } | null (hủy)
function hoiGui(soFile) {
  return new Promise((xong) => {
    chuanBi(false);
    const ds = TT?.ho_so || [];
    let tab = 'dang';
    let cachDung = 'ghep';
    let moHs = false;
    let hsId = hoSoNay()?.id || ds[0]?.id || '';
    let cach = ['cho-duyet', 'dang-ngay', 'len-lich'].includes(sauAi) ? sauAi : 'cho-duyet';
    let tich = ds.length ? tichSanCua(ds.find((h) => h.id === hsId) || ds[0]) : {};
    const tenNt = (id) => NT.find((n) => n.id === id)?.ten || id;
    const hop = document.createElement('div');
    hop.className = 'hop-hs';
    const dong = (kq) => {
      hop.remove();
      xong(kq);
    };
    const ve = () => {
      const h = ds.find((x) => x.id === hsId);
      const thanDang = !ds.length
        ? '<div class="hop-hs-y phu">Chưa có hồ sơ shop: tạo ở máy tính.</div>'
        : `
        <div class="hop-hs-y hg-hs-hoi">ĐĂNG CHO HỒ SƠ NÀO?</div>
        <div class="hg-hs-ds">${(() => {
          const dem = (x) =>
            `${(x.kenh || []).filter((k) => k.ket_noi).length}/${(x.kenh || []).length} kênh đã nối`;
          const cur = ds.find((x) => x.id === hsId) || ds[0];
          return `<button type="button" class="hg-hs-the dang-chon hg-hs-hien" data-hg-mo><b>${esc(cur?.ten || '')}</b><small>${dem(cur || {})}</small><em>${moHs ? '▲' : '▼'}</em></button>${moHs ? `<div class="hg-hs-sx">${ds.map((x) => `<button type="button" class="hg-hs-dong${x.id === hsId ? ' dang-chon' : ''}" data-hg-hs="${esc(x.id)}"><b>${esc(x.ten)}</b><small>${dem(x)}</small>${x.id === hsId ? '<i>✓</i>' : ''}</button>`).join('')}</div>` : ''}`;
        })()}</div>
        <label class="nhan" for="hg-dung">Cách xử lý clip nguồn</label>
        <select class="o-nhap" id="hg-dung">
          <option value="ghep" ${cachDung === 'ghep' ? 'selected' : ''}>AI dựng chung thành một video</option>
          <option value="rieng" ${cachDung === 'rieng' ? 'selected' : ''}>AI dựng từng video riêng</option>
          <option value="dang" ${cachDung === 'dang' ? 'selected' : ''}>Video đã dựng · chuyển thẳng sang viết bài</option>
        </select>
        <div class="hop-hs-y"><b>Đăng lên kênh</b></div>
        ${(h?.kenh || []).map((k) => `<label class="hop-hs-kenh ${k.ket_noi ? '' : 'khoa'}"><input type="checkbox" data-hg-k="${esc(k.id)}" ${tich[k.id] ? 'checked' : ''} ${k.ket_noi ? '' : 'disabled'}><span>${esc(tenNt(k.nt))} <small>${esc(k.tai_khoan || (k.ket_noi ? '' : 'phải đăng nhập ở máy tính'))}</small></span></label>`).join('') || '<div class="hop-hs-y phu">Hồ sơ này chưa có kênh.</div>'}
        ${
          cachDung !== 'dang'
            ? '<p class="hop-hs-y phu">Dựng xong, điện thoại sẽ nhận bản xem trước để bạn duyệt video, ảnh bìa và caption.</p>'
            : '<div class="hop-hs-y"><b>Sau khi AI viết xong</b></div>' +
              [
                ['cho-duyet', 'Chờ tôi duyệt', 'AI viết xong thì dừng, bạn xem rồi mới đăng'],
                ['dang-ngay', 'Đăng ngay', 'AI tự duyệt, viết xong đăng luôn'],
                ['len-lich', 'Đăng giờ vàng', 'AI tự duyệt, tự xếp vào giờ vàng của từng kênh'],
              ]
                .map(
                  ([v, c, g]) =>
                    `<label class="hop-hs-kenh"><input type="radio" name="hg-cach" value="${v}" ${cach === v ? 'checked' : ''}><span>${c}<small>${g}</small></span></label>`,
                )
                .join('')
        }
        <button type="button" class="hop-hs-nut chinh hg-nut-cuoi" data-hg-ok>${cachDung !== 'dang' ? 'Gửi để AI dựng' : cach === 'dang-ngay' ? 'Đăng ngay' : cach === 'len-lich' ? 'Đăng giờ vàng' : 'Lưu, chờ duyệt'} cho ${esc(h?.ten || '')}</button>`;
      const thanChi = `<div class="hop-hs-y phu">Lưu file gốc vào Downloads trên máy tính. Chọn ảnh, video hoặc tài liệu, tối đa 2 GB mỗi file.</div>
        <button type="button" class="hop-hs-nut chinh hg-nut-cuoi" data-hg-chi>Gửi qua máy tính</button>`;
      hop.innerHTML = `<div class="hop-hs-the" role="dialog" aria-modal="true">
        <div class="hop-hs-td">${soFile > 1 ? soFile + ' video' : 'Video'} vừa chọn</div>
        <div class="hop-hs-tab"><button type="button" data-hg-tab="dang" class="${tab === 'dang' ? 'dang-chon' : ''}">Đăng video</button><button type="button" data-hg-tab="chi" class="${tab === 'chi' ? 'dang-chon' : ''}">Chỉ chuyển sang máy</button></div>
        ${tab === 'dang' ? thanDang : thanChi}
        <button type="button" class="hop-hs-nut" data-hg-bo style="text-align:center">Hủy</button></div>`;
    };
    hop.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'hg-hs') {
        hsId = t.value;
        tich = tichSanCua(ds.find((x) => x.id === hsId));
        ve();
      } else if (t.id === 'hg-dung') {
        cachDung = t.value;
        ve();
      } else if (t.name === 'hg-cach') {
        cach = t.value;
        ve();
      } else if (t.dataset?.hgK) tich[t.dataset.hgK] = t.checked;
    });
    hop.addEventListener('click', (e) => {
      const tb = e.target.closest('[data-hg-tab]');
      if (tb) {
        tab = tb.dataset.hgTab;
        ve();
        return;
      }
      const hsb = e.target.closest('[data-hg-hs]');
      if (e.target.closest('[data-hg-mo]')) {
        moHs = !moHs;
        ve();
        return;
      }
      if (hsb) {
        hsId = hsb.dataset.hgHs;
        moHs = false;
        tich = tichSanCua(ds.find((x) => x.id === hsId));
        ve();
        return;
      }
      if (e.target.closest('[data-hg-bo]')) return dong(null);
      if (e.target.closest('[data-hg-chi]')) return dong({ chi: true });
      if (e.target.closest('[data-hg-ok]')) {
        if (cachDung === 'dang' && cach !== 'cho-duyet' && !Object.values(tich).some(Boolean))
          return thongBao('Tích ít nhất 1 kênh để đăng, hoặc chọn Chờ tôi duyệt', true);
        dong({
          ho_so: hsId,
          nen_tang: { ...tich },
          sau_ai: cachDung !== 'dang' ? 'cho-duyet' : cach,
          cachDung,
        });
      }
    });
    ve();
    document.body.appendChild(hop);
  });
}
// Hộp hỏi hồ sơ: chữ to, mỗi ý 1 dòng. Trả id hồ sơ được chọn, hoặc '' nếu không gửi
function hoiHoSo(soFile) {
  return new Promise((xong) => {
    chuanBi(false);
    const ds = TT?.ho_so || [];
    const md = ds.find((h) => h.id === TT.ho_so_chon);
    const dang = hoSoNay();
    const kenhNoi = (h) => {
      const noi = (h.kenh || []).filter((k) => k.ket_noi);
      return noi.length
        ? `${noi.length} kênh: ` +
            [...new Set(noi.map((k) => NT.find((n) => n.id === k.nt)?.ten || k.nt))].join(', ')
        : 'chưa nối kênh nào';
    };
    const hop = document.createElement('div');
    hop.className = 'hop-hs';
    hop.innerHTML = `<div class="hop-hs-the" role="dialog" aria-modal="true" aria-labelledby="hop-hs-td">
      <div class="hop-hs-td" id="hop-hs-td">Đăng cho hồ sơ nào?</div>
      <div class="hop-hs-y">${soFile > 1 ? soFile + ' video' : '1 video'} vừa chọn</div>
      <div class="hop-hs-y">Đang chọn: <b>${esc(dang?.ten || '')}</b></div>
      ${md && md.id !== dang?.id ? `<div class="hop-hs-y phu">(Mặc định là: ${esc(md.ten)})</div>` : ''}
      <div class="hop-hs-y phu">${esc(kenhNoi(dang || {}))}</div>
      <button type="button" class="hop-hs-nut chinh" data-hs-ok="${esc(dang?.id || '')}">Đăng cho ${esc(dang?.ten || '')}</button>
      <button type="button" class="hop-hs-nut" data-hs-khac>Chọn hồ sơ khác</button>
      <div class="hop-hs-ds" hidden>
        <div class="hop-hs-y phu">Bấm vào hồ sơ để đăng luôn:</div>
        ${ds
          .filter((h) => h.id !== dang?.id)
          .map(
            (h) =>
              `<button type="button" class="hop-hs-nut hs" data-hs-ok="${esc(h.id)}"><b>Đăng cho ${esc(h.ten)}</b>${h.id === md?.id ? '<i>mặc định</i>' : ''}<small>${esc(kenhNoi(h))}</small></button>`,
          )
          .join('')}
      </div>
      <button type="button" class="hop-hs-bo" data-hs-bo>Không gửi video này</button>
    </div>`;
    document.body.appendChild(hop);
    const dong = (id) => {
      hop.remove();
      xong(id);
    };
    hop.addEventListener('click', (e) => {
      const ok = e.target.closest('[data-hs-ok]');
      if (ok) return dong(ok.dataset.hsOk);
      if (e.target.closest('[data-hs-khac]')) {
        const d = $('.hop-hs-ds', hop);
        d.hidden = !d.hidden;
        if (!d.hidden) d.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
      }
      if (e.target.closest('[data-hs-bo]')) dong('');
    });
  });
}
function guiFiles(files, rieng = null) {
  const { cachDung, ...options } = rieng || {};
  const them = {
    ho_so: hoSoChon,
    nen_tang: kenhTich(),
    sau_ai: sauAi,
    ghi_chu: $('#ghi-chu').value.trim(),
    ...options,
  };
  let studio;
  try {
    studio = studioSelection(files, them.sau_ai === 'chi-chuyen' ? 'dang' : cachDung || 'ghep');
  } catch (error) {
    return thongBao(error.message, true);
  }
  if (rieng?.sau_ai === 'chi-chuyen') them.ghi_chu = '';
  const lo = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    tong: files.length,
    byte: files.reduce((s, f) => s + (f.size || 0), 0),
    ds: files.slice(0, 60).map((f) => f.name),
  };
  files.forEach((file, i) =>
    themVaoHang(file, {
      ...them,
      studio: studio.get(file),
      ...(files.length > 1 ? { lo: { ...lo, thu: i + 1 } } : {}),
    }),
  );
  thongBao(`Đang gửi ${files.length} file lên máy tính`);
  // Thẻ vừa chọn nằm trên cùng khu "đang gửi": cuộn tới cho thấy ngay, không phải tự kéo xuống
  requestAnimationFrame(() =>
    $('#hang-gui').firstElementChild?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    }),
  );
  chayGui();
  veBaoGui();
}
// Bảng "Đang chuẩn bị video": từ lúc bấm chọn tới khi bảng ảnh trả file về (iPhone tải từ iCloud có thể lâu,
// vòng xoay của iOS rất nhỏ). Bảng iOS đè lên thì không thấy, bảng iOS đóng mà file chưa về thì thấy rõ.
// Thanh chạy + số giây; iPhone ghi "đang lấy video từ iCloud"; mẹo "Tải về và giữ lại bản gốc" chỉ hiện chữ nhỏ sau 20 giây
let hcbHen = 0;
function chuanBi(bat) {
  clearInterval(hcbHen);
  $('#hop-chuan-bi').hidden = !bat;
  if (!bat) return;
  const t0 = Date.now();
  $('#hcb-tieu-de').textContent = 'Đang chuẩn bị video…';
  $('#hcb-i').className = 'chay';
  $('#hcb-i').style.width = '';
  $('#hcb-giay').textContent = '0 giây';
  $('#hcb-chu').textContent = laIphone()
    ? 'iPhone đang lấy video từ iCloud'
    : 'Đang lấy video từ thư viện ảnh';
  $('#hcb-meo').hidden = true;
  hcbHen = setInterval(() => {
    const s = Math.round((Date.now() - t0) / 1000);
    $('#hcb-giay').textContent =
      s >= 60 ? `${Math.floor(s / 60)} phút ${s % 60} giây` : `${s} giây`;
    if (s >= 20 && laIphone()) $('#hcb-meo').hidden = false;
    if (s > 600) chuanBi(false);
  }, 1000);
}
// Bảng ảnh đã trả file: báo đã có video bao nhiêu MB rồi tự đóng, chuyển sang thẻ đang gửi (có %)
function daCoFile(files) {
  if (!files.length || $('#hop-chuan-bi').hidden) return chuanBi(false);
  clearInterval(hcbHen);
  const mb = files.reduce((a, f) => a + (f.size || 0), 0) / 1048576;
  $('#hcb-tieu-de').textContent =
    `Đã có ${files.length > 1 ? files.length + ' video' : 'video'} · ${mb >= 1 ? mb.toFixed(mb >= 100 ? 0 : 1) + ' MB' : Math.max(1, Math.round(mb * 1024)) + ' KB'}`;
  $('#hcb-i').className = '';
  $('#hcb-i').style.width = '100%';
  $('#hcb-chu').textContent = 'Đang gửi lên máy tính…';
  $('#hcb-meo').hidden = true;
  setTimeout(() => {
    $('#hop-chuan-bi').hidden = true;
  }, 1200);
}
$('#hcb-dong').addEventListener('click', () => chuanBi(false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden || $('#hop-chuan-bi').hidden) return;
  setTimeout(() => {
    if (!$('#hop-chuan-bi').hidden && /Đang chuẩn bị/.test($('#hcb-tieu-de').textContent))
      $('#hcb-chu').textContent =
        'Vẫn đang chờ iPhone chuẩn bị video. Bạn đã bấm Hủy thì bấm Đóng.';
  }, 6000);
});
// Trước khi mở bảng chọn ảnh của iPhone: bảng to giải thích vòng tròn nhỏ xoay = đang tải từ iCloud (bảng của iOS
// trang web không vẽ đè được). Bấm "Đã hiểu, chọn video" mới mở bảng chọn. "Không nhắc lại" lưu trên máy.
function laIphone() {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) || localStorage.getItem('ldh_thu_iphone') === '1'
  );
}
for (const o of ['#chon-video', '#chon-file']) {
  $(o).addEventListener('click', () => chuanBi(true));
  $(o).addEventListener('cancel', () => chuanBi(false)); // Safari 16.4+ / Chrome: bấm Hủy trong bảng chọn
}
$('#chon-video').addEventListener('change', (e) => {
  daCoFile([...e.target.files]);
  themFile([...e.target.files]);
  e.target.value = '';
});
$('#chon-file').addEventListener('change', (e) => {
  daCoFile([...e.target.files]);
  themFile([...e.target.files]);
  e.target.value = '';
});
$('#chon-quay').addEventListener('change', (e) => {
  themFile([...e.target.files]);
  e.target.value = '';
});
$('#chon-quay').addEventListener('click', moKhoaThuc);
// Lần chạm vào nút chọn file dùng luôn để "mở khóa" video giữ màn hình sáng
for (const o of ['#chon-video', '#chon-file']) $(o).addEventListener('click', moKhoaThuc);
window.addEventListener('beforeunload', (e) => {
  if (dangGui) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// ---------- Danh sách video ----------
// Kênh đã tích, chưa đăng / hẹn / đang đăng: cho 2 nút "Đăng ngay" / "AI hẹn giờ" ngay trên thẻ (anh Huy 15/12/2026)
function kenhConDangDt(job) {
  if (
    job.loai !== 'video' ||
    !job.noi_dung ||
    job.ai_loi ||
    ['dang-tai', 'cho-xu-ly', 'dang-xu-ly', 'loi'].includes(job.trang_thai)
  )
    return [];
  return kenhCua(job).filter(
    (k) =>
      !k.ngoai &&
      job.nen_tang?.[k.id] &&
      !['xong', 'hen', 'cho', 'dang'].includes(job.dang?.[k.id]?.trang_thai),
  );
}
// Việc đang làm (đang gửi, AI đang xem) nổi lên đầu danh sách cho dễ thấy
const DANG_LAM_DT = ['dang-tai', 'dang-xu-ly', 'cho-xu-ly'];
function veThe(t, job) {
  const tt = job.thong_tin;
  const meta = [co(job.kich_thuoc), tt?.giay ? giay(tt.giay) : '', luc(job.tao_luc)]
    .filter(Boolean)
    .join(' · ');
  // Ảnh thu nhỏ thống nhất (): ưu tiên ảnh bìa đã chọn, chưa có thì khung hình rõ nhất; luôn kèm thời lượng
  const bia =
    (job.bia_mau && job.bia_chon >= 0
      ? `<img src="${API}viec/${job.id}/bia-mau?i=${job.bia_chon}&t=${encodeURIComponent(token)}&v=${job.bia_v}" alt="">`
      : job.co_anh_bia
        ? `<img src="${API}viec/${job.id}/anh-bia?t=${encodeURIComponent(token)}&v=${job.tao_luc}" alt="">`
        : { anh: '', video: '' }[job.loai] || '') +
    (tt?.giay ? `<span class="thoi-luong">${giay(tt.giay)}</span>` : '');
  // AI đang làm: bảng não nằm DƯỚI ảnh, rộng hết thẻ (không chen vào cột chữ hẹp, không lòi ra mép)
  const aiLam =
    job.trang_thai === 'dang-xu-ly' || (job.trang_thai === 'cho-xu-ly' && job.buoc === 'Chờ AI');
  let html = `<div class="tren"><div class="bia">${bia}</div><div><div class="ten">${esc(job.ten)}</div><div class="meta">${esc(meta)}</div>${aiLam ? '<span class="huy-hieu lam"><span class="cham-quay"></span> AI đang làm</span>' : nhanTrangThai(job)}${job.ten_ho_so ? nhanHoSo(job, nhieuHoSo()) : ''}`;
  // File gửi dở chỉ nhắc ở đúng điện thoại đã gửi nó (máy khác đang gửi thì không hiện "chọn lại để gửi tiếp")
  const guiDo = job.trang_thai === 'dang-tai' && !idDangGui.has(job.id) && job.cua_toi !== false;
  if (job.trang_thai === 'dang-tai') {
    const pt = ((job.da_nhan / Math.max(1, job.kich_thuoc)) * 100).toFixed(0);
    html += `<div class="thanh"><i style="width:${pt}%"></i></div>`;
    if (guiDo)
      html += `<div class="goi-y-nho" style="margin-top:6px">Gửi dở ${pt}% (${co(job.da_nhan)}). Bấm <b>Chọn video</b> rồi chọn lại đúng video này, máy gửi tiếp phần còn lại.</div>`;
  }
  const hook = cauMoDau(job);
  if (hook && !t.soan) html += `<div class="hook">“${esc(hook)}”</div>`;
  html += '</div></div>';
  if (aiLam) html += nhanTrangThai(job);
  if (job.trang_thai === 'dang-dang') html += bangTienTrinh(job);
  const chips = chipNt(job);
  if (chips) html += `<div class="chips">${chips}</div>`;
  html += ghiChuHuy(job);
  let hop = '';
  if (job.loi) hop += `<div class="hop-loi">${esc(job.loi)}</div>`;
  if (job.ai_loi)
    hop += `<div class="hop-loi">AI chưa viết được nên chưa đăng: ${esc(job.ai_loi)} <button class="nut nho chinh" data-v="ai-lai" style="margin-left:6px">Viết lại</button></div>`;
  else if (job.canh_bao) hop += `<div class="hop-canh-bao">${esc(job.canh_bao)}</div>`;
  if (!job.ai_loi && job.ghi_chu_ai)
    hop += `<div class="ghi-huy" style="color:#a16207">${esc(job.ghi_chu_ai)} <button class="nut nho" data-v="ai-lai" style="margin-left:4px">Viết lại</button></div>`;
  if (job.kiem_tra && job.kiem_tra.dat_yeu_cau === false)
    hop += `<div class="hop-canh-bao">AI lưu ý: ${esc(job.kiem_tra.ly_do)}</div>`;
  hop += loiNt(job);
  if (hop) html += `<div class="hop">${hop}</div>`;
  if (
    job.loai === 'video' &&
    job.noi_dung &&
    !['dang-tai', 'cho-xu-ly', 'dang-xu-ly'].includes(job.trang_thai)
  ) {
    const conDang = kenhConDangDt(job);
    if (conDang.length && !job.dt_cho_duyet)
      html += `<div class="hang-nut"><button class="nut nho chinh" data-v="dang-nhanh" style="flex:1">Đăng ngay</button><button class="nut nho" data-v="hen-nhanh" style="flex:1">AI hẹn giờ</button></div>`;
    if (job.trang_thai !== 'dang-dang')
      html += `<div class="hang-nut" style="gap:4px;align-items:center"><span style="font-size:11px">AI viết lại:</span><button class="nut nho" data-v="ai-lai" data-phan="tieu_de">Tiêu đề</button><button class="nut nho" data-v="ai-lai" data-phan="mo_ta">Mô tả</button><button class="nut nho" data-v="ai-lai" data-phan="hashtag">Hashtag</button></div>`;
    if (!job.dt_cho_duyet || t.soan)
      html += `<div class="hang-nut"><button class="nut nho ${t.soan || conDang.length ? '' : 'chinh'}" data-v="soan" style="flex:1">${t.soan ? 'Thu gọn' : conDang.length ? 'Xem nội dung, sửa' : 'Xem nội dung, đăng, hẹn giờ'}</button></div>`;
  }
  if (job.trang_thai === 'dang-tai' && job.cua_toi !== false) {
    html += `<div class="hang-nut">${job.tam_dung ? '<button class="nut nho chinh" data-v="tiep">▶ Gửi tiếp</button>' : guiDo ? '' : '<button class="nut nho" data-v="dung">⏸ Tạm dừng</button>'}<button class="nut nho nguy" data-v="bo">Hủy gửi</button></div>`;
  }
  if (job.dt_cho_duyet && job.ban_duyet && !t.soan)
    html +=
      '<div class="hang-nut"><button class="nut nho chinh" data-v="soan">Xem video và duyệt bài</button></div>';
  t.tomTat.innerHTML = html;
}

function veDanhSach(ds) {
  const khung = $('#ds');
  for (const [id, t] of THE) {
    if (!ds.some((j) => j.id === id)) {
      t.goc.remove();
      THE.delete(id);
    }
  }
  ds.forEach((job, i) => {
    let t = THE.get(job.id);
    if (!t) {
      const goc = document.createElement('article');
      goc.className = 'the viec';
      goc.dataset.id = job.id;
      goc.innerHTML = '<div class="tom-tat"></div><div class="vung-soan"></div>';
      t = {
        goc,
        tomTat: $('.tom-tat', goc),
        vungSoan: $('.vung-soan', goc),
        soan: null,
        sig: '',
        job,
      };
      THE.set(job.id, t);
    }
    t.job = job;
    const sig = JSON.stringify([
      job.ai_loi,
      job.ghi_chu_ai,
      job.trang_thai,
      job.tam_dung,
      job.buoc,
      job.tien_do,
      job.da_nhan,
      job.loi,
      job.canh_bao,
      job.dang,
      job.dang_tien,
      job.nen_tang,
      job.co_anh_bia,
      job.noi_dung,
      job.goi_y_tieu_de,
      job.kiem_tra,
      job.bia_chon,
      job.bia_v,
      job.ban_duyet,
      job.dt_cho_duyet,
      kenhConDangDt(job).length,
      Boolean(t.soan),
      idDangGui.has(job.id),
    ]);
    if (sig !== t.sig) {
      t.sig = sig;
      veThe(t, job);
      if (t.soan) t.soan.capNhat(job);
    }
    if (khung.children[i] !== t.goc) khung.insertBefore(t.goc, khung.children[i] || null);
  });
  $('#trong').hidden = ds.length > 0;
}

$('#ds').addEventListener('click', async (e) => {
  const doiHs = e.target.closest('[data-doi-hs]');
  if (doiHs) {
    const job = DS_DT.find((j) => j.id === doiHs.dataset.doiHs);
    if (job)
      doiHoSoViec(job, TT.ho_so || [], goi)
        .then((ok) => ok && napViec())
        .catch((er) => thongBao(er.message, true));
    return;
  }
  const dung = e.target.closest('button[data-v="dung"], button[data-v="tiep"]');
  if (dung) {
    try {
      await goi(`viec/${dung.closest('.viec').dataset.id}/tam-dung`, {
        bat: dung.dataset.v === 'dung',
      });
      napViec();
    } catch (er) {
      thongBao(er.message, true);
    }
    return;
  }
  const dangNh = e.target.closest('button[data-v="dang-nhanh"], button[data-v="hen-nhanh"]');
  if (dangNh) {
    const job = DS_DT.find((j) => j.id === dangNh.closest('.viec').dataset.id);
    if (!job) return;
    const hen = dangNh.dataset.v === 'hen-nhanh';
    const ds = kenhConDangDt(job);
    dangNh.disabled = true;
    try {
      const chua = ds.filter((k) => k.ket_noi === false);
      const san = ds.filter((k) => k.ket_noi !== false);
      for (const k of chua) {
        try {
          await goi(`kenh/${k.id}/dang-nhap-web`, {});
        } catch {
          /* máy tính báo sau */
        }
      }
      if (chua.length)
        thongBao(
          `Máy tính ở nhà đã mở cửa sổ đăng nhập ${chua.map((k) => k.ten).join(', ')}: đăng nhập 1 lần, sau này tự lưu`,
          true,
        );
      if (!san.length) return;
      if (hen) {
        await dangCoKiem(goi, `viec/${job.id}/hen`, {
          chon: san.map((k) => k.id),
        });
        thongBao('AI đã hẹn vào giờ vàng của từng kênh');
      } else {
        await dangCoKiem(goi, `viec/${job.id}/dang`, {
          chon: san.map((k) => k.id),
        });
        thongBao(`Đang đăng lên ${san.map((k) => k.ten).join(', ')}`);
      }
      napViec();
    } catch (er) {
      thongBao(er.message, true);
    } finally {
      dangNh.disabled = false;
    }
    return;
  }
  const aiLai = e.target.closest('button[data-v="ai-lai"]');
  if (aiLai) {
    aiLai.disabled = true;
    try {
      await goi(
        `viec/${aiLai.closest('.viec').dataset.id}/ai-lai`,
        aiLai.dataset.phan ? { phan: aiLai.dataset.phan } : {},
      );
      thongBao(
        aiLai.dataset.phan
          ? 'AI đang viết lại 1 phần, các phần khác giữ nguyên'
          : 'AI đang viết lại',
      );
      napViec();
    } catch (er) {
      thongBao(er.message, true);
      aiLai.disabled = false;
    }
    return;
  }
  const bo = e.target.closest('button[data-v="bo"]');
  if (bo) {
    if (!confirm('Hủy gửi file này? Phần đã gửi sẽ bị xóa.')) return;
    try {
      await goi(`viec/${bo.closest('.viec').dataset.id}/xoa`, {});
      napViec();
    } catch (er) {
      thongBao(er.message, true);
    }
    return;
  }
  const nut = e.target.closest('button[data-v="soan"]');
  if (!nut) return;
  const t = THE.get(nut.closest('.viec').dataset.id);
  if (!t) return;
  if (t.soan) {
    t.soan.el.remove();
    t.soan = null;
  } else {
    t.soan = boSoan(
      t.job,
      goi,
      (j, i) => `${API}viec/${j.id}/bia-mau?i=${i}&t=${encodeURIComponent(token)}&v=${j.bia_v}`,
      {
        xemVideo: (j) => `${API}viec/${j.id}/video?t=${encodeURIComponent(token)}&v=${j.xl_luc}`,
        xemBia: (j) => `${API}viec/${j.id}/anh-bia?t=${encodeURIComponent(token)}&v=${j.xl_luc}`,
      },
    );
    t.vungSoan.append(t.soan.el);
    t.soan.capNhat(t.job);
  }
  t.sig = '';
  veThe(t, t.job);
});

let DS_DT = []; // danh sách video vừa nạp (để bấm đổi hồ sơ)
async function napViec() {
  if (!token) return;
  try {
    DS_DT = (await goi('viec')).viec;
    DS_DT = [
      ...DS_DT.filter((j) => DANG_LAM_DT.includes(j.trang_thai)),
      ...DS_DT.filter((j) => !DANG_LAM_DT.includes(j.trang_thai) && j.ban_duyet),
      ...DS_DT.filter((j) => !DANG_LAM_DT.includes(j.trang_thai) && !j.ban_duyet),
    ];
    veDanhSach(DS_DT.slice(0, 30));
  } catch {
    /* thử lại vòng sau */
  }
}

function veTrangThaiAi() {
  const chuaAi = TT.ai_dang_dung === 'mau';
  $('#bao-ai').hidden = !chuaAi;
  $('#bao-ai').textContent = chuaAi
    ? 'Máy tính đang dùng nội dung mẫu. Để AI viết bài, kết nối nhà cung cấp AI trong Cài đặt trên máy tính.'
    : '';
}

// ---------- Tab: Gửi video | Lịch | Kịch bản ----------
const KB = gianKichBan($('#khung-kb'), goi, () => ({ ho_so: hoSoChon }));
let tabDangMo = 'gui';
function moTab(ten) {
  tabDangMo = ten;
  $$('#tab-dt button').forEach((b) => {
    const selected = b.dataset.tab === ten;
    b.classList.toggle('dang-chon', selected);
    if (selected) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  for (const t of ['gui', 'nhan', 'lich', 'kich-ban', 'cai-dat']) $('#p-' + t).hidden = t !== ten;
  if (ten === 'nhan') napFileNhan();
  if (ten === 'lich') napLich();
  if (ten === 'kich-ban') KB.nap();
  if (ten === 'cai-dat') napCaiDatDt();
  window.scrollTo({ top: 0 });
}
$('#tab-dt').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (b) moTab(b.dataset.tab);
});

let filesNhanSig = '';
async function napFileNhan() {
  if (!token) return;
  try {
    const { files } = await goi('file-da-gui');
    const sig = JSON.stringify([token, files]);
    if (sig === filesNhanSig) return;
    filesNhanSig = sig;
    $('#nhan-file-trong').hidden = files.length > 0;
    const chiaSe =
      typeof navigator.canShare === 'function' && typeof navigator.share === 'function';
    $('#nhan-file-list').innerHTML = files
      .map((file) => {
        const url = API + 'file-da-gui/' + file.id + '?t=' + encodeURIComponent(token);
        const preview =
          file.loai === 'anh'
            ? '<img loading="lazy" src="' + url + '" alt="">'
            : '<video controls playsinline preload="none" src="' +
              url +
              '" aria-label="Xem video"></video>';
        return (
          '<article class="file-nhan">' +
          preview +
          '<div><b>' +
          esc(file.ten) +
          '</b>' +
          '<p class="goi-y-nho">' +
          co(file.byte) +
          ' · ' +
          luc(file.luc) +
          '</p>' +
          '<div class="hang-nut"><a class="nut nho" href="' +
          url +
          '&tai=1" download>Tải xuống</a>' +
          (chiaSe && file.byte <= 150 * 1024 ** 2
            ? '<button type="button" class="nut nho" data-chia-se="' +
              url +
              '" data-ten="' +
              esc(file.ten) +
              '">Lưu vào ảnh / video</button>'
            : '') +
          '</div></div></article>'
        );
      })
      .join('');
  } catch {
    // Poll again while the phone is connected.
  }
}
const fileChiaSe = new WeakMap();
$('#nhan-file-list').addEventListener('click', async (e) => {
  const nut = e.target.closest('[data-chia-se]');
  if (!nut) return;
  try {
    if (fileChiaSe.has(nut)) {
      await navigator.share(fileChiaSe.get(nut));
      return;
    }
    nut.disabled = true;
    nut.textContent = 'Đang chuẩn bị…';
    const res = await fetch(nut.dataset.chiaSe);
    if (!res.ok) throw new Error('Chưa đọc được file từ máy tính');
    const blob = await res.blob();
    const data = { files: [new File([blob], nut.dataset.ten, { type: blob.type })] };
    if (!navigator.canShare(data)) {
      nut.hidden = true;
      throw new Error('Hãy tải xuống rồi dùng mục Chia sẻ trong ứng dụng Tệp để lưu vào thư viện');
    }
    fileChiaSe.set(nut, data);
    nut.textContent = 'Mở menu lưu vào thư viện';
  } catch (error) {
    if (error.name !== 'AbortError') thongBao(error.message, true);
    if (!fileChiaSe.has(nut)) nut.textContent = 'Lưu vào ảnh / video';
  } finally {
    nut.disabled = false;
  }
});

// ---------- Lịch sắp đăng + giờ vàng ----------
async function napLich() {
  if (!token) return;
  try {
    const l = await goi('lich' + (hoSoChon ? `?ho_so=${encodeURIComponent(hoSoChon)}` : ''));
    const canXem = l.cho_xem_lai
      ? `<div class="hop-canh-bao" style="margin-top:10px">${l.cho_xem_lai} video không tự xếp lịch được (AI báo cần xem lại, hoặc nội dung chỉ là mẫu): mở video đó ở tab Gửi video rồi tự bấm "Hẹn giờ".</div>`
      : '';
    $('#dt-sap-dang').innerHTML =
      (l.sap_dang.length
        ? veSapDang(l.sap_dang, {
            hoSo: nhieuHoSo(),
            urlAnh: (x) =>
              x.bia_chon >= 0
                ? `${API}viec/${x.id}/bia-mau?i=${x.bia_chon}&t=${encodeURIComponent(token)}&v=${x.bia_v}`
                : x.co_anh_bia
                  ? `${API}viec/${x.id}/anh-bia?t=${encodeURIComponent(token)}&v=${x.tao_luc}`
                  : '',
          })
        : '<div class="goi-y-nho">Chưa có bài nào được hẹn. Mở 1 video ở tab Gửi video rồi bấm "Hẹn giờ".</div>') +
      canXem;
    $('#n-xep-het').textContent = `Xếp lịch tất cả (${l.cho_xep})`;
    $('#n-xep-het').disabled = !l.cho_xep;
    $('#dt-gio-vang').innerHTML =
      (nhieuHoSo()
        ? `<div class="goi-y-nho">Kênh của hồ sơ <b>${esc(hoSoNay()?.ten || '')}</b></div>`
        : '') +
      ((l.kenh || [])
        .map((k) =>
          l.gio_vang[k.id]
            ? `<div class="gv-nt">${veGioVang(k.nt, l.gio_vang[k.id], { ten: k.tai_khoan && k.tai_khoan !== k.ten ? `${k.ten} · ${k.tai_khoan}` : k.ten })}</div>`
            : '',
        )
        .join('') || '<div class="goi-y-nho">Hồ sơ này chưa có kênh nào.</div>');
  } catch {
    /* thử lại vòng sau */
  }
}
$('#n-xep-het').addEventListener('click', async (e) => {
  const nut = e.currentTarget;
  nut.disabled = true;
  try {
    const kq = await goi('lich/xep-het', {});
    thongBao(
      kq.xep
        ? `Đã xếp lịch ${kq.xep} video`
        : 'Không có video nào xếp được: video cần xem lại thì phải tự bấm hẹn',
      !kq.xep,
    );
  } catch (er) {
    thongBao(er.message, true);
  }
  napLich();
  napViec();
});
$('#dt-sap-dang').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-huy-hen]');
  if (!b || !confirm('Hủy giờ hẹn của bài này?')) return;
  b.disabled = true;
  try {
    await goi(`viec/${b.dataset.huyHen}/huy-hen`, { chon: [b.dataset.nt] });
    thongBao('Đã hủy hẹn');
  } catch (er) {
    thongBao(er.message, true);
  }
  napLich();
  napViec();
});

// ---------- Cài đặt (hồ sơ shop + chung), đồng bộ với máy tính ----------
let CDT = null;
let cdHs = '';
let cdSauAi = 'cho-duyet';
let cdLich = 'gio-vang';
let cdBao = 'email';
const chonDoan = (khung, v) =>
  $$(khung + ' button').forEach((b) => b.classList.toggle('dang-chon', b.dataset.v === v));
async function napCaiDatDt(giuHs = true) {
  try {
    CDT = await goi('cai-dat');
  } catch (er) {
    return thongBao(er.message, true);
  }
  if (!giuHs || !CDT.ho_so.some((h) => h.id === cdHs)) cdHs = hoSoChon || CDT.ho_so_chon;
  veCaiDatDt();
}
function veCaiDatDt() {
  if (!CDT) return;
  $('#cd-hs-chip').innerHTML = theHoSo(cdHs, 'data-hs-cd');
  const h = CDT.ho_so.find((x) => x.id === cdHs) || CDT.ho_so[0];
  if (!h) return;
  cdHs = h.id;
  $('#cd-ten').value = h.ten || '';
  $('#cd-nganh').value = h.ai.nganh_hang || '';
  $('#cd-ten-kenh').value = h.ai.ten_kenh || '';
  $('#cd-giong').value = h.ai.giong_van || '';
  $('#cd-shop').value = h.ai.thong_tin_shop || '';
  $('#cd-tag').value = (h.ai.hashtag_co_dinh || []).join(' ');
  $('#cd-cam').value = h.ai.dieu_cam || '';
  const kenh = (TT?.ho_so || []).find((x) => x.id === h.id)?.kenh || [];
  $('#cd-kenh').innerHTML =
    kenh
      .map((k) => {
        const bat =
          h.nen_tang_md && k.id in h.nen_tang_md
            ? h.nen_tang_md[k.id]
            : (CDT.nen_tang_mac_dinh || {})[k.nt] !== false;
        return `<label><input type="checkbox" data-kid="${esc(k.id)}" ${bat ? 'checked' : ''}><span>${bieuKenh(k)}${k.ket_noi ? '' : '<small style="display:block;font-size:11px;color:#ff5a36">Chưa đăng nhập (làm ở máy tính)</small>'}</span></label>`;
      })
      .join('') ||
    '<div class="goi-y-nho">Hồ sơ này chưa có kênh: thêm và đăng nhập kênh ở máy tính.</div>';
  // : mở bảng cài đặt đầy đủ của từng kênh ngay trên điện thoại (chưa có video vẫn cài được)
  $('#cd-day-du').innerHTML = kenh
    .map(
      (k) =>
        `<button type="button" class="nut nho" data-cd-kenh-dt="${esc(k.id)}">${bieuKenh(k)} Cài đặt đầy đủ</button>`,
    )
    .join('');
  $('#cd-day-du-nhan').hidden = !kenh.length;
  cdSauAi = CDT.sau_ai || 'cho-duyet';
  cdLich = CDT.lich?.kieu || 'gio-vang';
  cdBao = CDT.bao?.kieu || 'email';
  chonDoan('#cd-sau-ai', cdSauAi);
  chonDoan('#cd-lich-kieu', cdLich);
  chonDoan('#cd-bao', cdBao);
  $('#cd-gio-tu').value = CDT.lich?.gio_tu || '07:00';
  $('#cd-gio-den').value = CDT.lich?.gio_den || '22:00';
  $('#cd-toi-da').value = CDT.lich?.toi_da_ngay || 3;
  $('#cd-email').value = CDT.bao?.email || '';
  $('#cd-email').hidden = cdBao !== 'email';
  $('#cd-dong-bo').textContent = 'đồng bộ với máy tính';
}
const moCdDt = (hsId, kid) => {
  const k = ((TT?.ho_so || []).find((x) => x.id === hsId)?.kenh || []).find((x) => x.id === kid);
  if (k) moCauHinhKenh(k, goi).catch((er) => thongBao(er.message, true));
};
$('#cd-day-du').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cd-kenh-dt]');
  if (b) moCdDt(cdHs, b.dataset.cdKenhDt);
});
window.addEventListener('ldh-sua-md', (e) => {
  const { ho_so: hs, kid } = e.detail || {};
  if (hs && kid) moCdDt(hs, kid);
});
$('#cd-hs-chip').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hs-cd]');
  if (!b) return;
  cdHs = b.dataset.hsCd;
  veCaiDatDt();
});
for (const [khung, dat] of [
  [
    '#cd-sau-ai',
    (v) => {
      cdSauAi = v;
    },
  ],
  [
    '#cd-lich-kieu',
    (v) => {
      cdLich = v;
    },
  ],
  [
    '#cd-bao',
    (v) => {
      cdBao = v;
      $('#cd-email').hidden = v !== 'email';
    },
  ],
]) {
  $(khung).addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]');
    if (!b) return;
    dat(b.dataset.v);
    chonDoan(khung, b.dataset.v);
  });
}
async function luuNut(nut, viec) {
  nut.disabled = true;
  const chu = nut.textContent;
  nut.textContent = 'Đang lưu…';
  try {
    CDT = await viec();
    thongBao('Đã lưu, máy tính đã cập nhật');
    TT = await goi('trang-thai').catch(() => TT);
    veChon();
    veCaiDatDt();
  } catch (er) {
    thongBao(er.message, true);
  } finally {
    nut.disabled = false;
    nut.textContent = chu;
  }
}
$('#cd-luu-hs').addEventListener('click', (e) =>
  luuNut(e.currentTarget, () =>
    goi(`ho-so/${encodeURIComponent(cdHs)}/luu`, {
      ten: $('#cd-ten').value.trim(),
      ai: {
        nganh_hang: $('#cd-nganh').value,
        ten_kenh: $('#cd-ten-kenh').value,
        giong_van: $('#cd-giong').value,
        thong_tin_shop: $('#cd-shop').value,
        hashtag_co_dinh: $('#cd-tag').value,
        dieu_cam: $('#cd-cam').value,
      },
      nen_tang_md: Object.fromEntries(
        $$('#cd-kenh input[data-kid]').map((c) => [c.dataset.kid, c.checked]),
      ),
    }),
  ),
);
$('#cd-luu-chung').addEventListener('click', (e) =>
  luuNut(e.currentTarget, () =>
    goi('cai-dat', {
      sau_ai: cdSauAi,
      lich: {
        kieu: cdLich,
        gio_tu: $('#cd-gio-tu').value,
        gio_den: $('#cd-gio-den').value,
        toi_da_ngay: Number($('#cd-toi-da').value),
      },
      bao: {
        kieu: cdBao,
        ...(cdBao === 'email' ? { email: $('#cd-email').value.trim() } : {}),
      },
    }),
  ),
);

function meoCaiDat() {
  if (
    localStorage.getItem('ldhqd_meo') ||
    window.matchMedia('(display-mode: standalone)').matches ||
    navigator.standalone
  )
    return;
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  $('#meo-chi-tiet').textContent = ios
    ? 'Safari: bấm nút Chia sẻ › "Thêm vào MH chính".'
    : 'Chrome: bấm dấu ⋮ › "Thêm vào màn hình chính".';
  $('#meo-cai').hidden = false;
}
$('#tat-meo').addEventListener('click', () => {
  localStorage.setItem('ldhqd_meo', '1');
  $('#meo-cai').hidden = true;
});

// ---------- Khởi động ----------
// Quét lại mã khi trang đang mở sẵn: trình duyệt chỉ đổi phần sau dấu #, phải tự nạp lại để ghép
window.addEventListener('hashchange', () => {
  if (new URLSearchParams(location.hash.slice(1)).get('m')) location.reload();
});

function thuChuyenLan() {
  if (!TT?.lan || location.protocol !== 'https:') return false;
  if (dangGui) return false;
  const lan = Number(localStorage.getItem('ldhThuLan') || 0);
  if (Date.now() - lan < 10 * 60000) return false;
  localStorage.setItem('ldhThuLan', String(Date.now()));
  thongBao('Điện thoại đang cùng Wi-Fi với máy tính: chuyển sang gửi qua Wi-Fi cho nhanh…');
  setTimeout(() => location.replace(TT.lan), 900);
  return true;
}

// Máy tính tắt / mất mạng khi trang đang mở: hiện dải đỏ rõ ràng, máy bật lại thì tự ẩn
function baoMayTat(tat) {
  let d = $('#bao-may-tat');
  if (!d && !tat) return;
  if (!d) {
    d = document.createElement('div');
    d.id = 'bao-may-tat';
    d.className = 'hop-loi';
    d.style.cssText =
      'position:sticky;top:0;z-index:30;margin:0;border-radius:0;text-align:center;font-weight:600';
    d.textContent =
      'Máy tính đang tắt hoặc mất mạng: video chưa gửi được. Bật máy tính ở nhà và mở LUU DINH HUNG.';
    document.body.prepend(d);
  }
  d.hidden = !tat;
}

async function batDau() {
  const ma = new URLSearchParams(location.hash.slice(1)).get('m');
  if (ma) history.replaceState(null, '', '/dt');
  if (token) {
    try {
      TT = await goi('trang-thai');
    } catch (e) {
      if (!(e instanceof LoiNoi)) {
        hienChuaNoi(
          location.protocol === 'https:'
            ? 'Máy tính đang tắt hoặc mất mạng: bật máy tính ở nhà và mở LUU DINH HUNG, trang này tự vào lại'
            : 'Không kết nối được máy tính: kiểm tra điện thoại cùng Wi-Fi và phần mềm đang mở',
        );
        return setTimeout(batDau, 5000);
      }
    }
  }
  if (!TT && ma) {
    try {
      await ghep(ma);
      TT = await goi('trang-thai');
      thongBao('Đã kết nối với máy tính ' + TT.ten_may);
    } catch (e) {
      return hienChuaNoi(e.message);
    }
  }
  if (!TT) return hienChuaNoi('');
  if (thuChuyenLan()) return;
  $('#chua-noi').hidden = true;
  $('#da-noi').hidden = false;
  $('#tab-dt').hidden = false;
  // Đường gửi + số bản của máy tính (trang này do máy tính phát: máy tính bản cũ thì trang cũng cũ)
  const duong = location.protocol === 'https:' ? 'Từ xa (Internet)' : 'Wi-Fi nhà (gửi thẳng)';
  $('#ten-may').textContent = `Đã kết nối: ${TT.ten_may} · ${duong}`;
  veChon();
  veTrangThaiAi();
  meoCaiDat();
  $('#goi-y-iphone').hidden = !laIphone();
  napViec();
  setInterval(async () => {
    if (document.hidden || !token) return;
    try {
      const cu = JSON.stringify(TT.ho_so);
      TT = await goi('trang-thai');
      veTrangThaiAi();
      thuChuyenLan();
      baoMayTat(false);
      if (JSON.stringify(TT.ho_so) !== cu) {
        veChon();
        if (tabDangMo === 'cai-dat' && !document.activeElement?.closest?.('#p-cai-dat'))
          napCaiDatDt();
      } // máy tính vừa thêm / nối / đổi kênh
    } catch (er) {
      if (!(er instanceof LoiNoi)) baoMayTat(true);
    }
  }, 15000);
  (function vong() {
    if (!document.hidden) {
      napViec();
      if (tabDangMo === 'lich') napLich();
      if (tabDangMo === 'nhan') napFileNhan();
    }
    setTimeout(vong, dangGui ? 5000 : 3000);
  })();
}
batDau();

document.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-dt-dang-lai]');
  if (!b) return;
  e.preventDefault();
  if (!confirm(`Đăng lại video này lên ${b.dataset.ten}?`)) return;
  b.disabled = true;
  try {
    await goi(`viec/${b.dataset.dtDangLai}/dang`, { chon: [b.dataset.kenh] });
    thongBao(`Đang đăng lại lên ${b.dataset.ten}`);
    napViec();
  } catch (er) {
    thongBao(er.message, true);
    b.disabled = false;
  }
});

// "Chưa lên? Đăng lại": nền tảng không có video dù phần mềm báo đã đăng
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-dang-lai]');
  if (!b) return;
  e.preventDefault();
  if (
    !confirm(
      `Bỏ trạng thái "Đã đăng" của ${b.dataset.ten} để đăng lại video này?\n\nChỉ bấm khi đã kiểm tra trên ${b.dataset.ten} mà KHÔNG thấy video (tránh đăng trùng).`,
    )
  )
    return;
  try {
    await goi(`viec/${b.dataset.dangLai}/dang-lai`, { kenh: b.dataset.kenh });
    thongBao(`Đã bỏ trạng thái đã đăng: tick ${b.dataset.ten} rồi bấm Đăng ngay`);
    if (typeof napViec === 'function') napViec();
  } catch (er) {
    thongBao(er.message, true);
  }
});
setTimeout(veGuiDo, 1200); // còn file gửi dở từ lần trước (trang bị tải lại): hỏi gửi tiếp
// Keep native confirmation dialogs in the selected interface language.
const confirm = (message) => window.confirm(window.LDH_I18N?.t(message) ?? message);
