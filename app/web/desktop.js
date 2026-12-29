import { setMarkup } from '/web/ui-render.js';
import {
  dangCoKiem,
  laLinkVideo,
  ntCua,
  kenhCua,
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
  chipNt,
  loiNt,
  nutDangNhapKenh,
  nutChonLaiKenh,
  cauMoDau,
  boSoan,
  taiLenFile,
  studioSelection,
  veSapDang,
  veGioVang,
  gianKichBan,
  hoiOk,
  hoiNhap,
  baoOk,
  hopHoi,
  bangTienTrinh,
  ghiChuHuy,
  nhanHoSo as nhanHoSoThe,
  doiHoSoViec,
} from '/web/shared.js';
import { gianKham } from '/web/channel-audit.js';
import { moCauHinhKenh, veCauHinhTrong } from '/web/channel-settings.js';

import { showInbox, flushInbox, inboxProfile } from '/web/inbox-host.js';
let exiting = false;
window.ldhRequestExit = async () => {
  if (exiting) return;
  exiting = true;
  const button = document.getElementById('app-exit');
  if (!window.chrome?.webview?.postMessage) {
    exiting = false;
    thongBao('Mở ứng dụng Windows bằng file start để dùng nút Thoát.', true);
    return;
  }
  if (button) {
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.querySelector('span').textContent = 'Đang thoát…';
  }
  try {
    await Promise.race([flushInbox(), new Promise((resolve) => setTimeout(resolve, 2500))]);
  } catch {}
  window.chrome.webview.postMessage({ type: 'ldh-exit-ready' });
};
document.getElementById('app-exit')?.addEventListener('click', () => window.ldhRequestExit());

const API = '/api/pc/';
async function goi(duong, body) {
  const coThan = body !== undefined;
  const r = await fetch(API + duong, {
    method: coThan ? 'POST' : 'GET',
    headers: coThan ? { 'Content-Type': 'application/json', 'X-LDH': '1' } : {},
    body: coThan ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(new Error(j.loi || 'Lỗi ' + r.status), {
      ma: j.ma || '',
      email_an: j.email_an || '',
      vi_pham: j.vi_pham || null,
    });
  return j;
}

let TT = null; // trạng thái chung
let DS = [];
let boLoc = 'tat-ca';
const THE = new Map();
const CHON = new Set(); // video đã tick để đăng tự động hàng loạt
const TEN_SAU_AI = {
  'cho-duyet': 'Chờ tôi duyệt',
  'dang-ngay': 'Tự đăng ngay',
  'len-lich': 'Đăng giờ vàng',
};
const CAC_TAB = [
  'trang-chu',
  'video',
  'lich',
  'kich-ban',
  'kham-kenh',
  'studio',
  'inbox',
  'cai-dat',
];
let tabDangMo = 'video';

let studioMo = false;
let moStudioLan = 0;
async function hienStudio(project = '') {
  const status = $('#studio-status');
  const provider = $('#studio-provider');
  const lan = ++moStudioLan;
  status.textContent = 'Đang mở trình dựng…';
  try {
    const [session, setting] = await Promise.all([
      goi('studio/session', { project }),
      goi('studio/provider'),
    ]);
    if (lan !== moStudioLan) return;
    provider.value = setting.provider;
    $('#studio-frame').src = session.url;
    studioMo = true;
    status.textContent = '';
  } catch (error) {
    if (lan === moStudioLan) status.textContent = error.message;
  }
}
$('#studio-provider').addEventListener('change', async (event) => {
  const select = event.target;
  select.disabled = true;
  try {
    await goi('studio/provider', { provider: select.value });
    $('#studio-status').textContent = 'Đã lưu cho lượt gửi mới';
  } catch (error) {
    $('#studio-status').textContent = error.message;
    select.value = (await goi('studio/provider').catch(() => ({}))).provider || 'chatgpt';
  } finally {
    select.disabled = false;
  }
});

// ---------- Tab ----------
const KB = gianKichBan($('#khung-kb'), goi, () => ({ ho_so: TT?.ho_so_chon }));
const KHAM = gianKham($('#khung-kham'), {
  goi,
  hoSo: () => TT?.ho_so_chon,
  moTab: (t) => {
    moTab(t);
    window.scrollTo({ top: 0 });
  },
  denMuc: (s) => denMuc(s),
});
function moTab(ten, project = '') {
  if (!CAC_TAB.includes(ten)) ten = 'trang-chu';
  tabDangMo = ten;
  document.body.classList.toggle('inbox-active', ten === 'inbox' || ten === 'studio');
  if (ten === 'studio' && (!studioMo || project)) hienStudio(project);
  if (ten === 'inbox' && TT?.ho_so_chon)
    showInbox(TT.ho_so_chon).catch((e) => thongBao(e.message, true));
  if ($('#page-title'))
    $('#page-title').textContent =
      {
        'trang-chu': 'Tổng quan',
        video: 'Thư viện video',
        lich: 'Lịch đăng',
        'kich-ban': 'Kịch bản',
        'kham-kenh': 'Khám kênh',
        studio: 'Dựng video',
        inbox: 'Hộp thư',
        'cai-dat': 'Cài đặt',
      }[ten] || 'Tổng quan';
  $$('.tab-chinh button').forEach((b) => {
    const selected = b.dataset.tab === ten;
    b.classList.toggle('dang-chon', selected);
    b.setAttribute('aria-selected', String(selected));
  });
  for (const t of CAC_TAB) $('#tab-' + t).hidden = t !== ten;
  if (location.hash.slice(1) !== ten)
    history.replaceState(null, '', ten === 'trang-chu' ? location.pathname : '#' + ten);
  if (ten === 'cai-dat') {
    napCaiDat();
    napNguonAi();
    napThuVienBia();
  }
  if (ten === 'lich') napLich(true).catch((e) => thongBao(e.message, true));
  if (ten === 'kich-ban') KB.nap();
  if (ten === 'kham-kenh') KHAM.nap();
  if (ten === 'trang-chu') veTrangChu(true);
}
$$('.tab-chinh button').forEach((b) =>
  b.addEventListener('click', () => {
    moTab(b.dataset.tab);
    window.scrollTo({ top: 0 });
  }),
);
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-mo-tab]');
  if (a) {
    e.preventDefault();
    moTab(a.dataset.moTab);
    window.scrollTo({ top: 0 });
  } else if (e.target.closest('[data-mo-cai-dat]')) {
    e.preventDefault();
    moTab('cai-dat');
    window.scrollTo({ top: 0 });
  }
});
// ---------- Trạng thái chung + QR ----------
const tenAi = (ten) => ten || 'AI';
function veTrangThai() {
  if (!TT) return;
  if (tabDangMo === 'inbox' && inboxProfile() !== TT.ho_so_chon)
    showInbox(TT.ho_so_chon).catch((e) => thongBao(e.message, true));
  $('#ten-sp').textContent = 'LUU DINH HUNG';
  if ($('#qr').getAttribute('src') !== TT.qr) $('#qr').src = TT.qr;
  $('#url-dt').textContent = TT.url_dt;
  const conPhut = Math.max(0, Math.round((TT.ma_het - Date.now()) / 60000));
  $('#ma-het').textContent = `Mã tự đổi sau ${conPhut} phút`;
  veChonHoSo();
  if (tabDangMo === 'cai-dat') veHoSo();
  const hs = hoSoDangChon();
  const dongKn =
    (hs?.kenh || [])
      .map((k) => {
        const ttKn = k.ket_noi
          ? `<span style="color:var(--xanh)">✓ ${esc(k.tai_khoan || 'Đã kết nối')}</span>`
          : '<a href="#cai-dat" data-mo-cai-dat>Chưa kết nối</a>';
        return `<div class="dong"><span>${bieuKenh(k, 16)}</span>${ttKn}</div>`;
      })
      .join('') ||
    '<div class="dong"><span>Kênh</span><a href="#cai-dat" data-mo-cai-dat>Chưa có kênh nào</a></div>';
  const ai =
    TT.ai_dang_dung === 'mau'
      ? '<a href="#cai-dat" data-mo-cai-dat>⚠️ Chưa có AI: nhập khóa miễn phí</a>'
      : `<b>✓ ${esc(tenAi(TT.ten_ai || TT.ai_dang_dung))}</b>`;
  $('#tong-quan').innerHTML = `
    <div class="dong"><span>Hồ sơ</span><b>🏪 ${esc(hs?.ten || '')}</b></div>
    <div class="dong"><span>AI viết nội dung</span>${ai}</div>
    <div class="dong"><span>Sau khi AI viết xong</span><a href="#lich" data-mo-tab="lich">${esc(TEN_SAU_AI[TT.sau_ai] || TT.sau_ai)}</a></div>
    <div class="dong"><span>Nghe lời nói</span><span>${TT.cong_cu.whisper ? '✓ Có' : 'Qua AI (Gemini, Groq)'}</span></div>
    ${dongKn}
    <div class="dong"><span>Điện thoại đã kết nối</span><span>${TT.so_thiet_bi}</span></div>`;
  $('#chan').textContent = `${TT.ten_san_pham} · Lưu tại ${TT.thu_muc_luu}`;
}
// ---------- Hồ sơ đang làm việc (mỗi shop 1 hồ sơ, có bộ kênh riêng) ----------
let locHoSo = 'nay'; // danh sách video: 'nay' = chỉ hồ sơ đang chọn, 'tat' = mọi hồ sơ
const hoSoDangChon = () => TT?.ho_so?.find((h) => h.id === TT.ho_so_chon) || TT?.ho_so?.[0] || null;
const nhieuHoSo = () => (TT?.ho_so?.length || 0) > 1;
function veChonHoSo() {
  const o = $('#ho-so-chon');
  const sig = JSON.stringify(TT.ho_so.map((h) => [h.id, h.ten]));
  if (o.dataset.sig !== sig) {
    o.dataset.sig = sig;
    o.innerHTML = TT.ho_so
      .map((h) => `<option value="${esc(h.id)}">${esc(h.ten)}</option>`)
      .join('');
  }
  if (document.activeElement !== o) o.value = TT.ho_so_chon;
  veMenuHoSo();
  $('#loc-hs').hidden = !nhieuHoSo();
}
function nhanHoSo(j) {
  TT.ho_so = j.ho_so;
  TT.ho_so_chon = j.ho_so_chon;
  veTrangThai();
  veDanhSach();
  if (tabDangMo === 'cai-dat') veHoSo(true);
  if (tabDangMo === 'lich') napLich(true).catch(() => {});
  if (inboxProfile()) showInbox(TT.ho_so_chon).catch((e) => thongBao(e.message, true));
}
// Menu chọn shop trên đầu: mỗi dòng = tên shop + số kênh đã nối, nút ⚙ mở Cài đặt riêng của shop đó
const BANH_RANG =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
// Ảnh đại diện kênh: tên file lưu cục bộ (server phục vụ) hoặc link
const urlAnhKenh = (a) =>
  !a ? '' : /^https?:/.test(a) ? a : `${API}anh-kenh/${encodeURIComponent(a)}`;
function veMenuHoSo() {
  const hs = hoSoDangChon();
  $('#hs-mo-ten').textContent = hs?.ten || 'Chọn shop';
  const html =
    (TT?.ho_so || [])
      .map((h) => {
        const noi = h.kenh.filter((k) => k.ket_noi).length;
        return `<div class="hs-dong${h.id === TT.ho_so_chon ? ' dang-chon' : ''}" role="option" aria-selected="${h.id === TT.ho_so_chon}" data-hs-chon="${esc(h.id)}" tabindex="0">${(() => {
          const av = h.kenh.find((k) => k.ket_noi && k.anh);
          return av
            ? `<span class="hs-dau co-anh"><img src="${esc(urlAnhKenh(av.anh))}" alt="" onerror="this.parentNode.classList.remove('co-anh');this.remove()"><b>${esc((h.ten || '?').trim().charAt(0).toUpperCase())}</b></span>`
            : `<span class="hs-dau">${esc((h.ten || '?').trim().charAt(0).toUpperCase())}</span>`;
        })()}<span class="hs-chu"><b>${esc(h.ten)}</b><small>${noi}/${h.kenh.length} kênh đã nối${h.so_video ? ' · ' + h.so_video + ' video' : ''}</small></span><button type="button" class="hs-cd" data-hs-cd="${esc(h.id)}" title="Cài đặt riêng shop ${esc(h.ten)}" aria-label="Cài đặt shop ${esc(h.ten)}">${BANH_RANG}</button></div>`;
      })
      .join('') +
    '<button type="button" class="hs-them" data-hs-them>＋ Tạo hồ sơ shop mới</button>';
  setMarkup($('#hs-menu'), html);
}
function moMenuHoSo(mo) {
  const m = $('#hs-menu');
  mo = mo ?? !m.classList.contains('mo');
  m.classList.toggle('mo', mo);
  $('#hs-mo').setAttribute('aria-expanded', String(mo));
  $('#hs-mo').classList.toggle('mo', mo);
}
$('#hs-mo').addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  moMenuHoSo();
});
$('#hs-menu').addEventListener('click', async (e) => {
  e.preventDefault();
  e.stopPropagation();
  const cd = e.target.closest('[data-hs-cd]');
  const dong = e.target.closest('[data-hs-chon]');
  const them = e.target.closest('[data-hs-them]');
  moMenuHoSo(false);
  try {
    if (them) return $('#n-tao-ho-so').click();
    if (cd) return await moTheDangBai(cd.dataset.hsCd);
    if (dong) await chonHoSo(dong.dataset.hsChon);
  } catch (er) {
    thongBao(er.message, true);
  }
});
$('#hs-menu').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.dataset.hsChon) e.target.click();
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.chon-ho-so')) moMenuHoSo(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') moMenuHoSo(false);
});
async function chonHoSo(id) {
  if (!id || id === TT.ho_so_chon) return;
  if (inboxProfile()) await flushInbox();
  nhanHoSo(await goi(`ho-so/${id}/chon`, {}));
}
async function taoHoSo() {
  // Máy mới chỉ có hồ sơ mặc định chưa sửa gì (tên mặc định, chưa nối kênh): lần đầu bấm KHÔNG tạo hồ sơ thứ 2,

  const ds = TT?.ho_so || [];
  const md = ds.length === 1 ? ds[0] : null;
  if (
    md &&
    md.ten === 'Shop của tôi' &&
    !md.kenh.some((k) => k.ket_noi) &&
    !localStorage.getItem('ldhHsDau')
  ) {
    localStorage.setItem('ldhHsDau', '1');
    if (TT.ho_so_chon !== md.id) await chonHoSo(md.id).catch(() => {});
    moTab('cai-dat');
    veHoSo(true);
    const tenDk = '';
    if (tenDk) $('#hs-ten').value = tenDk;
    setTimeout(() => {
      const m = $('#muc-ho-so');
      m.scrollIntoView({ behavior: 'smooth', block: 'start' });
      m.classList.add('nhay');
      setTimeout(() => m.classList.remove('nhay'), 1600);
      $('#hs-ten').focus({ preventScroll: true });
      $('#hs-ten').select();
    }, 60);
    thongBao(
      'Đây là hồ sơ đầu tiên của shop: đặt tên shop, nối kênh rồi bấm Lưu hồ sơ. Shop thứ 2 thì bấm Tạo hồ sơ lần nữa',
    );
    return;
  }
  const ten = await hopHoi('➕ Tạo hồ sơ mới\nMỗi shop / thương hiệu 1 hồ sơ, có bộ kênh riêng.', {
    nhap: true,
    goiY: 'Tên hồ sơ, vd: Shop máy ấp trứng',
    nutOk: 'Tạo hồ sơ',
  });
  if (!ten?.trim()) return;
  try {
    nhanHoSo(await goi('ho-so', { ten: ten.trim() }));
    moTab('cai-dat');
    $('#muc-ho-so').scrollIntoView({ behavior: 'smooth' });
    thongBao(
      `Đã tạo hồ sơ "${ten.trim()}" với 3 kênh: bấm Kết nối từng kênh, cần thêm kênh thì bấm ＋`,
    );
  } catch (e) {
    thongBao(e.message, true);
  }
}
$('#ho-so-chon').addEventListener('change', (e) =>
  chonHoSo(e.target.value).catch((er) => thongBao(er.message, true)),
);
$('#n-tao-ho-so').addEventListener('click', taoHoSo);
$('#n-tao-ho-so-2').addEventListener('click', taoHoSo);
$('#loc-hs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-hs]');
  if (!b) return;
  locHoSo = b.dataset.hs;
  $$('#loc-hs button').forEach((x) => x.classList.toggle('dang-chon', x === b));
  veDanhSach();
});

$('#tc-doi-ma')?.addEventListener('click', (e) => {
  e.preventDefault();
  e.stopPropagation();
  $('#doi-ma').click();
});
$('#doi-ma').addEventListener('click', async () => {
  await goi('qr-moi', {});
  await napTrangThai();
  thongBao('Đã đổi mã QR');
});
$('#chep-link').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(TT.url_ghep);
    thongBao('Đã chép link: dán gửi qua Zalo rồi mở trên điện thoại (dùng trong 15 phút)');
  } catch {
    await hoiNhap('Chép link này gửi sang điện thoại:', TT.url_ghep);
  }
});
$('#mo-thu-muc').addEventListener('click', () =>
  goi('mo-thu-muc-luu', {}).catch((e) => thongBao(e.message, true)),
);

// ---------- Danh sách video ----------
const DANG_XU_LY = ['dang-tai', 'cho-xu-ly', 'dang-xu-ly'];
const coHen = (job) => Object.values(job.dang || {}).some((d) => d.trang_thai === 'hen');
const choLenBai = (job) =>
  Object.values(job.dang || {}).some(
    (d) => d.hen_luc > Date.now() && (d.trang_thai === 'hen' || d.hen_tren_nt || d.day_nt),
  );
function hopLoc(job) {
  if (nhieuHoSo() && locHoSo === 'nay' && job.ho_so !== TT.ho_so_chon) return false;
  if (boLoc === 'tat-ca') return true;
  if (boLoc === 'hen') return job.trang_thai === 'da-hen' || choLenBai(job);
  if (boLoc === 'nhan-file') return Boolean(job.chi_chuyen);
  if (boLoc === 'xong')
    return ['xong', 'da-luu'].includes(job.trang_thai) && !choLenBai(job) && !job.chi_chuyen;
  if (boLoc === 'loi')
    return (
      job.trang_thai === 'loi' ||
      Boolean(job.canh_bao) ||
      Object.values(job.dang || {}).some(
        (d) => (d.trang_thai === 'loi' && !d.chua_dn && !d.lech_kenh) || d.sai_kenh,
      )
    );
  return [...DANG_XU_LY, 'cho-duyet', 'dang-dang'].includes(job.trang_thai);
}
$('#loc').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-loc]');
  if (!b) return;
  boLoc = b.dataset.loc;
  $$('#loc button').forEach((x) => x.classList.toggle('dang-chon', x === b));
  veDanhSach();
});

function taoThe(job) {
  const goc = document.createElement('article');
  goc.className = 'the viec';
  goc.dataset.id = job.id;
  goc.innerHTML =
    '<label class="o-chon" title="Chọn để đăng hàng loạt hoặc xóa"><input type="checkbox"></label><div class="bia" title="Xem video"></div><div class="noi"><div class="tom-tat"></div><div class="vung-soan"></div></div>';
  return {
    goc,
    oChon: $('.o-chon input', goc),
    bia: $('.bia', goc),
    tomTat: $('.tom-tat', goc),
    vungSoan: $('.vung-soan', goc),
    soan: null,
    sig: '',
    biaSig: '',
    job,
  };
}

// Kênh đã tích, đã nối, chưa đăng / hẹn / đang đăng: cho nút Đăng ngay / Theo lịch trên thẻ
function kenhConDang(job) {
  if (
    job.loai !== 'video' ||
    !job.noi_dung ||
    job.ai_loi ||
    DANG_XU_LY.includes(job.trang_thai) ||
    ['dang-tai', 'loi'].includes(job.trang_thai)
  )
    return [];
  return kenhCua(job).filter(
    (k) =>
      !k.ngoai &&
      k.ket_noi &&
      job.nen_tang?.[k.id] &&
      !['xong', 'hen', 'cho', 'dang'].includes(job.dang?.[k.id]?.trang_thai),
  );
}
function veThe(t, job) {
  const biaSig = `${job.co_anh_bia}|${job.loai}|${job.thong_tin?.giay || 0}|${job.bia_mau}|${job.bia_chon}|${job.bia_v}`;
  if (biaSig !== t.biaSig) {
    t.biaSig = biaSig;
    t.bia.innerHTML =
      (job.bia_mau && job.bia_chon >= 0
        ? `<img src="${API}viec/${job.id}/bia-mau?i=${job.bia_chon}&v=${job.bia_v}" alt="">`
        : job.co_anh_bia
          ? `<img src="${API}viec/${job.id}/anh-bia?v=${job.tao_luc}" alt="">`
          : { anh: '🖼️', video: '🎬' }[job.loai] || '📄') +
      (job.thong_tin?.giay ? `<span class="thoi-luong">${giay(job.thong_tin.giay)}</span>` : '');
  }
  t.goc.classList.toggle('gon', !t.soan);
  if (t.soan && t.ro) canBia(t); // mở thẻ: trả ảnh bìa về cỡ thường
  const coTheChon = !job.studio?.nguon && coTheChonViec(job);
  t.oChon.disabled = !coTheChon;
  if (!coTheChon && CHON.has(job.id)) CHON.delete(job.id);
  t.oChon.checked = CHON.has(job.id);
  if (!t.soan) {
    const tt0 = job.thong_tin;
    const ndNt = (() => {
      const n = job.noi_dung || {};
      const k = kenhCua(job).find((x) => job.nen_tang?.[x.id] && n[x.nt]);
      return (k && n[k.nt]) || n.tiktok || n.facebook || n.youtube || n;
    })();
    const tieuDe = ndNt.tieu_de || job.ten;
    const meta0 = [tt0?.giay ? giay(tt0.giay) : '', luc(job.tao_luc)].filter(Boolean).join(' · ');
    let h = `<div class="dong-tt"><div class="ten">${esc(tieuDe)}</div><span class="mui">▾ Bấm để xem, sửa</span>${coTheChonViec(job) ? '<button class="nut-xoa-nhanh" data-v="xoa" title="Xóa video này khỏi danh sách">🗑</button>' : ''}</div><div class="meta gon-meta"><span>${esc(meta0)}</span>${nhanHoSoThe(job, nhieuHoSo())}${['cho-xu-ly', 'dang-xu-ly'].includes(job.trang_thai) ? '<span class="huy-hieu lam"><span class="cham-quay"></span> AI đang làm</span>' : nhanTrangThai(job, true)}</div>${bangTienTrinh(job)}`;
    if (job.studio?.nguon) h += '<div class="goi-y-nho">Clip nguồn của lượt dựng</div>';
    else if (job.studio && !job.studio.xong && job.buoc)
      h += `<div class="goi-y-nho">${esc(job.buoc)}</div>`;
    if (job.studio?.project)
      h += '<button class="nut nho" data-v="mo-studio">Mở dự án dựng</button>';
    // thẻ gọn (lùn): trạng thái chung dòng giờ, mô tả + hashtag 1 dòng, lỗi 1 dòng chữ nhỏ (rê chuột xem đủ)
    const nd0 = ndNt;
    const moTa0 = [nd0.hook, nd0.mo_ta].filter(Boolean).join(' · ');
    const tag0 = (nd0.hashtag || [])
      .map((x) => (String(x).startsWith('#') ? x : '#' + x))
      .join(' ');
    if (moTa0) h += `<div class="mo-ta-gon" title="${esc(moTa0)}">${esc(moTa0)}</div>`;
    if (tag0) h += `<div class="tag-gon" title="${esc(tag0)}">${esc(tag0)}</div>`;
    if (job.trang_thai === 'dang-tai')
      h += `<div class="thanh dang-chay"><i style="width:${((job.da_nhan / Math.max(1, job.kich_thuoc)) * 100).toFixed(1)}%"></i></div>`;
    const chips0 = chipNt(job, true);
    if (chips0) h += `<div class="chips">${chips0}</div>`;
    h += ghiChuHuy(job);
    // 🩺 cổng kiểm từ cấm (thẻ gọn): rê chuột lên từ xem lý do, bấm Sửa giúp tôi
    if (job.vi_pham) {
      const vp0 = Object.values(job.vi_pham)
        .flatMap((x) => x.tu)
        .sort((a, b) => (a.muc === 'do' ? 0 : 1) - (b.muc === 'do' ? 0 : 1));
      const do0 = vp0.filter((x) => x.muc === 'do').length;
      h += `<div class="vp-gon ${do0 ? 'do' : 'vang'}">🩺 ${do0 ? do0 + ' từ dễ bị gỡ' : vp0.length + ' chỗ nên chỉnh'}: ${vp0
        .slice(0, 4)
        .map(
          (x) =>
            `<mark class="vp ${x.muc}" title="${esc(x.ly_do)}${x.thay ? ' · nên thay: ' + esc(x.thay) : ' · nên bỏ'}">${esc(x.tu)}</mark>`,
        )
        .join(
          ' ',
        )}${vp0.length > 4 ? ' …' : ''} <button class="nut nho chinh" data-v="sua-vp">🛠 Sửa giúp tôi</button></div>`;
    }
    if (job.chi_chuyen && job.trang_thai === 'da-luu')
      h += `<div class="hang-nut nut-dang-nhanh"><button class="nut nho chinh" data-v="mo-file">▶ Mở file</button><button class="nut nho" data-v="mo">📂 Mở thư mục</button>${job.loai === 'video' ? '<button class="nut nho" data-v="dang-video-nay" title="AI xem video, viết tiêu đề, mô tả, hashtag rồi chờ bạn duyệt đăng">🚀 Đăng video này</button>' : ''}</div>`;
    const conDang = kenhConDang(job);
    if (conDang.length && !job.ai_loi)
      h += `<div class="hang-nut nut-dang-nhanh"><button class="nut nho chinh" data-v="dang-nhanh" title="Đăng ngay lên: ${esc(conDang.map((k) => k.ten).join(', '))}">🚀 Đăng ngay</button><button class="nut nho" data-v="hen-nhanh" title="Xếp vào giờ vàng kế tiếp của từng kênh">🗓 Theo lịch</button></div>`;
    // ✨ Viết lại riêng từng phần (tiêu đề / mô tả / hashtag), giữ nguyên phần còn lại
    if (
      job.loai === 'video' &&
      job.noi_dung &&
      !['dang-tai', 'cho-xu-ly', 'dang-xu-ly', 'dang-dang'].includes(job.trang_thai)
    )
      h += `<div class="hang-nut nut-viet-phan" style="gap:4px;align-items:center"><span class="goi-y-nho" style="font-size:11px">Viết lại bằng AI:</span><button class="nut nho" data-v="ai-phan" data-phan="tieu_de" title="Chỉ viết lại tiêu đề">Tiêu đề</button><button class="nut nho" data-v="ai-phan" data-phan="mo_ta" title="Chỉ viết lại mô tả">Mô tả</button><button class="nut nho" data-v="ai-phan" data-phan="hashtag" title="Chỉ viết lại hashtag">Hashtag</button></div>`;
    if (!job.ai_loi && job.ghi_chu_ai && job.nguon_ai !== 'mau')
      h += `<div class="ghi-huy" style="color:#a16207">${esc(job.ghi_chu_ai)} <button class="nut nho" data-v="ai-lai" style="padding:1px 8px;margin-left:4px">✨ Viết lại</button>${job.dang_nhap_ai ? ` <button class="nut nho chinh" data-v="dang-nhap-ai" style="padding:1px 8px;margin-left:4px">Thiết lập AI</button>` : ''}</div>`;
    if (job.ai_loi)
      h += `<div class="loi-gon" title="${esc(job.ai_loi)}"><button class="nut nho chinh" data-v="ai-lai" style="margin-right:6px;padding:2px 10px">✨ Viết lại</button>AI chưa viết được: ${esc(String(job.ai_loi).slice(0, 160))}</div>`;
    const loi0 =
      job.loi ||
      Object.values(job.dang || {}).find(
        (d) => d.trang_thai === 'loi' && !d.chua_dn && !d.lech_kenh,
      )?.loi ||
      Object.values(job.dang || {}).find((d) => d.sai_kenh)?.sai_kenh ||
      '';
    const lechKenh = Object.entries(job.dang || {})
      .filter(([, d]) => d?.trang_thai === 'loi' && d.lech_kenh)
      .map(([kid]) => kenhCua(job).find((k) => k.id === kid))
      .filter(Boolean);
    if (lechKenh.length)
      h += `<div class="loi-gon chua-dn">⚠️ Chưa đăng ${lechKenh.map((k) => esc(k.ten)).join(', ')}: kênh đang bật khác kênh đã chọn ${lechKenh.map((k) => nutChonLaiKenh(k, 'nut nho chinh')).join(' ')}</div>`;
    const thieuDn = Object.entries(job.dang || {})
      .filter(([, d]) => d?.trang_thai === 'loi' && d.chua_dn)
      .map(([kid]) => kenhCua(job).find((k) => k.id === kid))
      .filter(Boolean);
    if (thieuDn.length)
      h += `<div class="loi-gon chua-dn">🔑 Máy này chưa đăng nhập ${thieuDn.map((k) => esc(k.ten)).join(', ')} ${thieuDn.map((k) => nutDangNhapKenh(k, 'nut nho chinh')).join(' ')}</div>`;
    if (loi0)
      h += `<div class="loi-gon" title="${esc(String(loi0))}">⚠️ ${esc(String(loi0).slice(0, 200))}</div>`;
    if (job.trang_thai === 'dang-tai')
      h += `<div class="hang-nut">${job.tam_dung ? '<button class="nut nho chinh" data-v="tiep">▶ Gửi tiếp</button>' : '<button class="nut nho" data-v="dung">⏸ Tạm dừng</button>'}<button class="nut nho nguy" data-v="huy-gui">✕ Hủy gửi</button></div>`;
    // Khung "AI phân tích" bên phải: viral, ngành, key vàng, giờ vàng video + kênh, tuổi, giới tính, khách
    if (job.loai === 'video' && job.noi_dung) {
      const kg = job.khan_gia || {};
      const gvk = job.gio_vang_kenh;
      const d = kg.diem_viral || 0;
      const mau = '#526a45';
      const key = (
        kg.key_vang && kg.key_vang.length
          ? kg.key_vang
          : (nd0.hashtag || []).map((x) => String(x).replace(/^#/, ''))
      ).slice(0, 9);
      const nam = (() => {
        const m = String(kg.gioi_tinh || '').match(/(nam|nữ)\D*(\d+)/i);
        if (!m) return null;
        const p = Number(m[2]);
        return /nam/i.test(m[1]) ? p : 100 - p;
      })();
      const o = (nhan, gt, them = '') =>
        gt ? `<div class="ts-o"><span>${nhan}</span><b>${gt}</b>${them}</div>` : '';
      let p =
        `<div class="ts-dau"><span class="ts-panel-title">Phân tích nội dung</span><span class="ts-panel-state">${job.khan_gia ? 'Đã phân tích' : 'Chưa phân tích'}</span>` +
        (d
          ? `<span class="ts-viral"><span>Điểm viral</span><b style="color:${mau}"><span class="ts-dem" data-den="${d}">${d}</span><small>/10</small></b><span class="ts-thanh"><i style="width:${d * 10}%;background:${mau}"></i></span></span>`
          : '') +
        '</div>';
      // Key vàng: hiện 3, bấm "+" xổ thêm 3 nữa
      if (key.length)
        p += `<div class="ts-key"><span>Từ khóa</span>${key.map((k, i) => `<em${i >= 3 ? ' class="ts-an"' : ''}>${esc(k)}</em>`).join('')}${key.length > 3 ? `<button type="button" class="ts-them-key" title="Xem thêm từ khóa">+${key.length - 3}</button>` : ''}</div>`;
      p +=
        '<div class="ts-luoi">' +
        o(
          'Ngành hàng',
          esc(kg.nganh_hang || (job.so_bo?.nganh ? job.so_bo.nganh + ' (đoán sơ bộ)' : '')),
        ) +
        o('Khách hàng', esc(kg.chan_dung || '')) +
        o('Độ tuổi', esc(kg.tuoi || '')) +
        o('Giờ đăng gợi ý', esc(kg.gio_vang || '')) +
        (gvk?.gio?.length
          ? o(
              `Giờ hoạt động của kênh${gvk.nguon === 'kenh' ? '' : ' (chung)'}`,
              esc(gvk.gio.join(' · ')),
            )
          : '') +
        (kg.gioi_tinh
          ? nam === null
            ? o('Giới tính', esc(kg.gioi_tinh))
            : o(
                'Giới tính',
                `Nam ${nam}% · Nữ ${100 - nam}%`,
                `<div class="ts-gt"><i style="width:${nam}%"></i></div>`,
              )
          : '') +
        '</div>';
      if (!job.khan_gia && job.nguon_ai === 'mau')
        p += `<p class="ts-panel-note">Nội dung đang dùng mẫu. Kết nối AI để nhận phân tích và gợi ý cho video.</p><button class="nut nho chinh ts-nut" data-v="${job.dang_nhap_ai ? 'dang-nhap-ai' : 'phan-tich'}">${job.dang_nhap_ai ? 'Thiết lập AI' : 'Phân tích video'}</button>`;
      else if (!job.khan_gia)
        p += `<button class="nut nho chinh ts-nut" data-v="phan-tich">Phân tích video</button>`;
      else p += `<button class="ts-doi-thu" data-v="doi-thu">Tham khảo video cùng ngành</button>`;
      h = `<div class="gon-2cot"><div class="gon-trai">${h}</div><aside class="thong-so content-insights" aria-label="Phân tích nội dung video" title="${esc(kg.ly_do_viral || '')}"><div class="ts-trong">${p}</div></aside></div>`;
    }
    t.tomTat.innerHTML = h;
    for (const s of t.tomTat.querySelectorAll('.ts-dem')) s.textContent = s.dataset.den;
    canBia(t);
    return;
  }
  const tt = job.thong_tin;
  const huong = tt?.rong
    ? `${tt.cao > tt.rong ? 'dọc' : tt.cao === tt.rong ? 'vuông' : 'ngang'} ${tt.rong}×${tt.cao}`
    : '';
  const meta = [
    co(job.kich_thuoc),
    tt?.giay ? giay(tt.giay) : '',
    huong,
    job.ten_thiet_bi ? 'từ ' + job.ten_thiet_bi : '',
    luc(job.tao_luc),
  ]
    .filter(Boolean)
    .join(' · ');
  const dangLam = DANG_XU_LY.includes(job.trang_thai);
  let html =
    `<div class="dong-tt"><div class="ten">${esc(job.noi_dung?.tieu_de || job.ten)}</div><span class="mui" style="cursor:pointer">▴ Thu gọn</span></div><div class="meta">${esc(meta)}</div><div class="dong-tt">${nhanTrangThai(job, true)}` +
    nhanHoSoThe(job, nhieuHoSo()) +
    (job.loai === 'video' && job.nguon_ai === 'mau' && job.noi_dung
      ? ' <span class="huy-hieu xam">Nội dung mẫu</span>'
      : '') +
    (job.loai === 'video' && job.noi_dung && job.ten_ai && job.nguon_ai !== 'mau'
      ? ` <span class="huy-hieu xam" title="AI đã viết nội dung này">${esc(tenAi(job.ten_ai))}</span>`
      : '') +
    (job.loai === 'video' && dangLam && job.sau_ai === 'dang-ngay'
      ? ' <span class="huy-hieu lam">Xong sẽ tự đăng</span>'
      : '') +
    (job.loai === 'video' && dangLam && job.sau_ai === 'len-lich'
      ? ' <span class="huy-hieu tim">Xong sẽ tự lên lịch</span>'
      : '') +
    '</div>';
  if (job.trang_thai === 'dang-dang') html += bangTienTrinh(job);
  if (job.trang_thai === 'dang-tai') {
    html += `<div class="thanh dang-chay"><i style="width:${((job.da_nhan / Math.max(1, job.kich_thuoc)) * 100).toFixed(1)}%"></i></div><div class="goi-y-nho">${co(job.da_nhan)} / ${co(job.kich_thuoc)}</div>`;
  }
  const hook = cauMoDau(job);
  if (hook && !t.soan) {
    html += `<div class="tom-tat-ai"><span class="hook">“${esc(hook)}”</span>${job.kiem_tra?.noi_dung_clip ? `<div class="goi-y-nho">${esc(job.kiem_tra.noi_dung_clip)}</div>` : ''}</div>`;
  }
  const chips = chipNt(job, true);
  if (chips) html += `<div class="chips">${chips}</div>`;
  let hop = '';
  if (job.loi) hop += `<div class="hop-loi">${esc(job.loi)}</div>`;
  if (job.ai_loi)
    hop += `<div class="hop-loi">⚠ ${esc(job.canh_bao || 'AI chưa viết được: ' + job.ai_loi)} <button class="nut nho chinh" data-v="ai-lai" style="margin-left:6px">✨ Viết lại</button></div>`;
  else if (job.canh_bao) hop += `<div class="hop-canh-bao">${esc(job.canh_bao)}</div>`;
  // 🩺 Cổng kiểm từ cấm: từ dễ vi phạm ở các nền tảng sắp đăng, rê chuột thấy lý do + từ thay
  if (job.vi_pham) {
    const cac = Object.entries(job.vi_pham);
    const soDo = cac.reduce((s, [, x]) => s + x.so_do, 0);
    hop += `<div class="${soDo ? 'hop-loi' : 'hop-canh-bao'} hop-vp">🩺 ${soDo ? 'Từ dễ bị gỡ' : 'Nên chỉnh'}: ${cac.map(([nt, x]) => `<span class="vp-nt">${TEN_NT_TC[nt] || nt}</span> ${x.tu.map((h) => `<mark class="vp ${h.muc}" title="${esc(h.ly_do)}${h.thay ? ' · nên thay: ' + esc(h.thay) : ' · nên bỏ'}">${esc(h.tu)}</mark>`).join(' ')}`).join(' ')} <button class="nut nho chinh" data-v="sua-vp">🛠 Sửa giúp tôi</button></div>`;
  }
  if (job.kiem_tra && job.kiem_tra.dat_yeu_cau === false)
    hop += `<div class="hop-canh-bao">AI lưu ý: ${esc(job.kiem_tra.ly_do)}</div>`;
  hop += loiNt(job, true);
  if (hop) html += `<div class="hop">${hop}</div>`;
  const nut = [];
  if (job.studio?.project)
    nut.push('<button class="nut nho" data-v="mo-studio">Mở dự án dựng</button>');
  if (job.loai === 'video' && job.noi_dung && !dangLam) {
    nut.push(
      `<button class="nut nho ${t.soan ? '' : 'chinh'}" data-v="soan">${t.soan ? 'Thu gọn' : '✏️ Xem, đăng, hẹn giờ'}</button>`,
    );
  }
  if (coHen(job)) nut.push('<button class="nut nho" data-v="huy-hen">Hủy hẹn</button>');
  if (
    nhieuHoSo() &&
    job.loai === 'video' &&
    !dangLam &&
    !Object.values(job.dang || {}).some((d) => ['hen', 'cho', 'dang'].includes(d.trang_thai))
  )
    nut.push(
      '<button class="nut nho" data-v="chuyen" title="Video gửi nhầm shop: chuyển sang hồ sơ khác">🏪 Chuyển hồ sơ</button>',
    );
  if (job.trang_thai === 'loi' && job.loai === 'video')
    nut.push('<button class="nut nho" data-v="ai-lai">↻ Xử lý lại</button>');
  if (job.trang_thai === 'dang-tai') {
    nut.push(
      job.tam_dung
        ? '<button class="nut nho chinh" data-v="tiep">▶ Gửi tiếp</button>'
        : '<button class="nut nho" data-v="dung">⏸ Tạm dừng</button>',
    );
    nut.push('<button class="nut nho nguy" data-v="huy-gui">✕ Hủy gửi</button>');
  } else {
    nut.push('<button class="nut nho" data-v="mo-file">▶ Mở file</button>');
    nut.push('<button class="nut nho" data-v="mo">📂 Mở thư mục</button>');
    if (!['dang-xu-ly', 'dang-dang'].includes(job.trang_thai))
      nut.push('<button class="nut nho nguy" data-v="xoa">Xóa khỏi danh sách</button>');
  }
  html += `<div class="hang-nut">${nut.join('')}</div>`;
  t.tomTat.innerHTML = html;
}

function veDanhSach() {
  const khung = $('#ds');
  for (const [id, t] of THE) {
    if (!DS.some((j) => j.id === id)) {
      t.goc.remove();
      THE.delete(id);
    }
  }
  DS.forEach((job, i) => {
    let t = THE.get(job.id);
    if (!t) {
      t = taoThe(job);
      THE.set(job.id, t);
    }
    t.job = job;
    const sig = JSON.stringify([
      job.vi_pham,
      job.trang_thai,
      job.tam_dung,
      job.buoc,
      job.studio,
      job.tien_do,
      job.da_nhan,
      job.loi,
      job.canh_bao,
      job.dang,
      job.dang_tien,
      job.nen_tang,
      job.co_anh_bia,
      job.thong_tin,
      job.kiem_tra,
      job.noi_dung,
      job.khan_gia,
      job.so_bo,
      job.dang_nhap_ai,
      job.nguon_ai,
      job.gio_vang_kenh,
      job.goi_y_tieu_de,
      job.bia_chon,
      job.bia_v,
      job.sau_ai,
      job.ten_ai,
      job.ho_so,
      job.ten_ho_so,
      job.kenh,
      nhieuHoSo(),
      Boolean(t.soan),
    ]);
    if (sig !== t.sig) {
      t.sig = sig;
      veThe(t, job);
      if (t.soan) t.soan.capNhat(job);
    }
    t.goc.classList.toggle('an', !hopLoc(job));
    if (khung.children[i] !== t.goc) khung.insertBefore(t.goc, khung.children[i] || null);
  });
  $('#trong').hidden = DS.length > 0;
  veThanhLoat();
}

// ---------- Đăng tự động hàng loạt: phần mềm tự quyết đăng ngay hay xếp lịch giờ vàng, các bài cách nhau đều
function laChoDangLoat(job) {
  if (
    job.loai !== 'video' ||
    !job.noi_dung ||
    DANG_XU_LY.includes(job.trang_thai) ||
    job.trang_thai === 'dang-tai'
  )
    return false;
  // chỉ tính kênh đã kết nối, đang tick, chưa đăng / chưa hẹn
  return kenhCua(job).some(
    (k) =>
      k.ket_noi &&
      !k.ngoai &&
      job.nen_tang?.[k.id] &&
      !['xong', 'hen', 'cho', 'dang'].includes(job.dang?.[k.id]?.trang_thai),
  );
}
function coTheChonViec(job) {
  if (job.studio && !job.studio.xong) return false;
  return (
    !DANG_XU_LY.includes(job.trang_thai) &&
    job.trang_thai !== 'dang-dang' &&
    job.trang_thai !== 'dang-tai'
  );
}
function veThanhLoat() {
  const dsHien = DS.filter((j) => coTheChonViec(j) && hopLoc(j));
  const ds = dsHien.filter(laChoDangLoat);
  const chon = DS.filter((j) => CHON.has(j.id));
  const n = chon.length;
  const nDang = chon.filter(laChoDangLoat).length;
  $('#thanh-loat').hidden = !dsHien.length && !n;
  $('#chon-het').checked = dsHien.length > 0 && dsHien.every((j) => CHON.has(j.id));
  $('#dem-chon').textContent = n
    ? `Đã chọn ${n} video`
    : `${ds.length} video chờ đăng: tick chọn rồi bấm Đăng hoặc Xóa`;
  $('#n-loat').disabled = !nDang;
  $('#n-loat').textContent = nDang ? `🤖 Đăng tự động ${nDang} video` : '🤖 Đăng tự động hàng loạt';
  $('#n-xoa-loat').hidden = !n;
  $('#n-xoa-loat').textContent = `🗑 Xóa ${n} video`;
  const nNgay = chon.filter((j) => kenhConDang(j).length).length;
  $('#n-dang-ngay-loat').hidden = !nNgay;
  $('#n-dang-ngay-loat').textContent = `🚀 Đăng ngay ${nNgay} video`;
}
// Đăng ngay hàng loạt: mỗi video đã chọn đăng liền lên mọi kênh đang tích (như nút 🚀 Đăng ngay trên thẻ)
$('#n-dang-ngay-loat').addEventListener('click', async (e) => {
  const nut = e.target;
  const ds = DS.filter((j) => CHON.has(j.id) && kenhConDang(j).length);
  if (!ds.length) return;
  if (
    !(await hoiOk(
      `Đăng ngay ${ds.length} video đã chọn lên các kênh đang tích?\nKhông chờ giờ vàng.`,
    ))
  )
    return;
  nut.disabled = true;
  let ok = 0;
  const loi = [];
  for (const j of [...ds].sort((a, b) => a.tao_luc - b.tao_luc)) {
    nut.textContent = `Đang gửi đăng ${ok + loi.length + 1}/${ds.length}…`;
    try {
      await dangCoKiem(goi, `viec/${j.id}/dang`, {
        chon: kenhConDang(j).map((k) => k.id),
      });
      CHON.delete(j.id);
      ok++;
    } catch (er) {
      loi.push(`${j.noi_dung?.tieu_de || j.ten}: ${er.message}`);
    }
  }
  nut.disabled = false;
  await napViec().catch(() => {});
  thongBao(
    `🚀 Đang đăng ngay ${ok} video${loi.length ? ` · ${loi.length} video lỗi` : ''}`,
    loi.length > 0 && !ok,
  );
  if (loi.length) baoOk('Một số video chưa đăng được:\n\n' + loi.join('\n'));
  if (ok) moChiHuy();
  veThanhLoat();
});
$('#n-xoa-loat').addEventListener('click', async (e) => {
  const ds = DS.filter((j) => CHON.has(j.id) && coTheChonViec(j));
  if (!ds.length) return;
  if (
    !(await hoiOk(
      `Xóa ${ds.length} video đã chọn khỏi danh sách?\nFile video vẫn giữ nguyên trong thư mục lưu.`,
    ))
  )
    return;
  const nut = e.target;
  nut.disabled = true;
  let ok = 0;
  const loi = [];
  for (const j of ds) {
    nut.textContent = `Đang xóa ${ok + loi.length + 1}/${ds.length}…`;
    try {
      await goi(`viec/${j.id}/xoa`, {});
      CHON.delete(j.id);
      ok++;
    } catch (er) {
      loi.push(`${j.noi_dung?.tieu_de || j.ten}: ${er.message}`);
    }
  }
  nut.disabled = false;
  await napViec().catch(() => {});
  thongBao(
    `🗑 Đã xóa ${ok} video khỏi danh sách${loi.length ? ` · ${loi.length} video lỗi` : ''}`,
    loi.length > 0 && !ok,
  );
  veThanhLoat();
});
$('#chon-het').addEventListener('change', (e) => {
  for (const j of DS)
    if (coTheChonViec(j) && hopLoc(j)) e.target.checked ? CHON.add(j.id) : CHON.delete(j.id);
  for (const [id, t] of THE) t.oChon.checked = CHON.has(id);
  veThanhLoat();
});
$('#n-loat').addEventListener('click', async (e) => {
  const nut = e.target;
  const ds = DS.filter((j) => CHON.has(j.id) && laChoDangLoat(j));
  if (!ds.length) return;
  nut.disabled = true;
  let ngay = 0;
  let hen = 0;
  const loi = [];
  // Lần lượt từng video (cũ trước): video sau tự xếp cách video trước theo giờ vàng và khoảng cách của kênh
  for (const j of [...ds].sort((a, b) => a.tao_luc - b.tao_luc)) {
    nut.textContent = `Đang xếp lịch ${ngay + hen + loi.length + 1}/${ds.length}…`;
    try {
      const kq = await goi(`viec/${j.id}/tu-dong`, {});
      if (kq.ngay?.length) ngay++;
      else hen++;
      CHON.delete(j.id);
    } catch (er) {
      loi.push(`${j.noi_dung?.tieu_de || j.ten}: ${er.message}`);
    }
  }
  await napViec().catch(() => {});
  thongBao(
    `🤖 Xong: ${ngay} video đăng ngay, ${hen} video đã xếp lịch giờ vàng${loi.length ? ` · ${loi.length} video lỗi` : ''}`,
    loi.length > 0 && !ngay && !hen,
  );
  if (loi.length) baoOk('Một số video chưa đăng được:\n\n' + loi.join('\n'));
  veThanhLoat();
});

// Mở / thu thẻ video: xổ ra mượt (~0,3 giây), đưa video ra giữa màn hình; thu lại thì cuộn về chỗ cũ
const MUOT = 'cubic-bezier(.2,.8,.2,1)';
// Bảng 10 video viral cùng ngành (tìm theo key vàng)
async function moDoiThu(job, lamMoi = false) {
  let hop = $('#hop-doi-thu');
  if (!hop) {
    hop = document.createElement('div');
    hop.id = 'hop-doi-thu';
    hop.addEventListener('click', (e) => {
      if (e.target === hop || e.target.closest('[data-dong]')) hop.hidden = true;
      if (e.target.closest('[data-lam-moi]')) moDoiThu(hop._job, true);
    });
    document.body.append(hop);
  }
  hop._job = job;
  hop.hidden = false;
  hop.innerHTML = `<div class="dt-khung"><div class="dt-dau"><b>🔥 Video viral cùng ngành</b><button data-dong title="Đóng">✕</button></div>
    <div class="dt-dang"><div class="dt-radar"></div><div>AI đang quét video viral theo từ khóa vàng…</div></div></div>`;
  try {
    const k = await goi(`viec/${job.id}/doi-thu`, { lam_moi: lamMoi });
    const so = (n) =>
      n >= 1e6
        ? (n / 1e6).toFixed(1).replace('.0', '') + ' Tr'
        : n >= 1e3
          ? Math.round(n / 1e3) + ' N'
          : String(n || '');
    const dong = k.ds
      .map(
        (x, i) => `<a class="dt-dong" href="${esc(x.link)}" target="_blank" rel="noopener">
        <span class="dt-hang">#${i + 1}</span><img src="${esc(x.anh)}" alt="" loading="lazy">
        <span class="dt-noi"><b>${esc(x.tieu_de)}</b><small>${x.nt === 'youtube' ? '▶ YouTube' : '♪ TikTok'} · ${esc(x.kenh || '')}${x.luc ? ' · ' + esc(x.luc) : ''}</small></span>
        <span class="dt-xem"><b>${so(x.xem)}</b><small>lượt xem</small></span></a>`,
      )
      .join('');
    hop.innerHTML = `<div class="dt-khung"><div class="dt-dau"><b>🔥 10 video viral cùng ngành</b><span class="dt-key">🔑 ${esc(k.tu_khoa)}</span><button data-lam-moi title="Quét lại">↻</button><button data-dong title="Đóng">✕</button></div>
      <div class="dt-ds">${dong || '<div class="goi-y-nho" style="padding:16px">Chưa tìm thấy video nào cho từ khóa này.</div>'}</div>
      <div class="dt-them"><span>Xem thêm trên:</span>
        <a href="${esc(k.link.tiktok)}" target="_blank" rel="noopener">♪ TikTok</a>
        <a href="${esc(k.link.facebook)}" target="_blank" rel="noopener">f Facebook</a>
        <a href="${esc(k.link.youtube)}" target="_blank" rel="noopener">▶ YouTube</a></div></div>`;
  } catch (e) {
    hop.innerHTML = `<div class="dt-khung"><div class="dt-dau"><b>🔥 Video viral cùng ngành</b><button data-dong>✕</button></div><div class="hop-loi" style="margin:14px">${esc(e.message)}</div></div>`;
  }
}
function moThe(t) {
  if (t.soan || t.dangChay) return;
  t.cuonCu = window.scrollY;
  t.soan = boSoan(t.job, goi, (j, i) => `${API}viec/${j.id}/bia-mau?i=${i}&v=${j.bia_v}`);
  t.vungSoan.append(t.soan.el);
  t.soan.capNhat(t.job);
  t.sig = '';
  veDanhSach();
  const v = t.vungSoan;
  const cao = v.scrollHeight;
  v.style.cssText = 'overflow:hidden;height:0;opacity:0';
  v.getBoundingClientRect();
  v.style.transition = `height .32s ${MUOT}, opacity .25s ease`;
  v.style.height = cao + 'px';
  v.style.opacity = '1';
  t.dangChay = true;
  setTimeout(() => {
    v.style.cssText = '';
    t.dangChay = false;
  }, 340);
  // đưa thẻ ra giữa màn hình (thẻ cao hơn màn hình thì để đầu thẻ ngay dưới thanh trên cùng)
  requestAnimationFrame(() => {
    const r = t.goc.getBoundingClientRect();
    const caoThe = r.height + cao;
    const dich =
      caoThe < innerHeight - 40
        ? r.top + scrollY - (innerHeight - caoThe) / 2
        : r.top + scrollY - 80;
    window.scrollTo({ top: Math.max(0, dich), behavior: 'smooth' });
  });
}
function dongThe(t) {
  if (!t.soan || t.dangChay) return;
  const v = t.vungSoan;
  v.style.cssText = `overflow:hidden;height:${v.scrollHeight}px;opacity:1`;
  v.getBoundingClientRect();
  v.style.transition = `height .28s ${MUOT}, opacity .2s ease`;
  v.style.height = '0px';
  v.style.opacity = '0';
  t.dangChay = true;
  if (t.cuonCu !== undefined) window.scrollTo({ top: t.cuonCu, behavior: 'smooth' });
  setTimeout(() => {
    t.soan?.el.remove();
    t.soan = null;
    v.style.cssText = '';
    t.dangChay = false;
    t.sig = '';
    veDanhSach();
  }, 300);
}

$('#ds').addEventListener('click', async (e) => {
  const goc = e.target.closest('.viec');
  if (!goc) return;
  const doiHs = e.target.closest('[data-doi-hs]');
  if (doiHs) {
    e.stopPropagation();
    const job = DS.find((j) => j.id === doiHs.dataset.doiHs);
    if (job)
      doiHoSoViec(job, TT.ho_so || [], goi)
        .then((ok) => ok && napViec())
        .catch((er) => thongBao(er.message, true));
    return;
  }
  if (
    e.target.closest(
      '[data-menu-nt], [data-huy-nt], [data-dang-nt], [data-huy-tat-ca], [data-dang-lai], [data-xem-cb], [data-tim-link]',
    )
  )
    return; // viên nền tảng: menu riêng
  const t = THE.get(goc.dataset.id);
  if (!t) return;
  const job = t.job;
  if (e.target.closest('.o-chon')) {
    if (e.target.matches('input')) {
      if (e.target.checked) CHON.add(job.id);
      else CHON.delete(job.id);
      veThanhLoat();
    }
    return;
  }
  if (
    goc.classList.contains('gon') &&
    !e.target.closest('button[data-v]') &&
    !e.target.closest('a')
  ) {
    if (job.loai === 'video' && job.noi_dung && !DANG_XU_LY.includes(job.trang_thai)) {
      moThe(t);
    } else if (e.target.closest('.bia') && job.loai === 'video' && job.trang_thai !== 'dang-tai')
      xemVideo(job);
    else
      thongBao(
        DANG_XU_LY.includes(job.trang_thai)
          ? 'AI đang viết nội dung, chờ chút là mở được'
          : 'Video này chưa có nội dung để sửa',
      );
    return;
  }
  if (
    !goc.classList.contains('gon') &&
    t.soan &&
    !e.target.closest('.vung-soan') &&
    !e.target.closest('.bia') &&
    !e.target.closest('button, a, input, select, textarea, label')
  ) {
    dongThe(t);
    return;
  }
  if (e.target.closest('.bia')) {
    if (job.loai === 'video' && job.trang_thai !== 'dang-tai') xemVideo(job);
    return;
  }
  const nut = e.target.closest('button[data-v]');
  if (!nut) return;
  const v = nut.dataset.v;
  try {
    if (v === 'mo-studio' && job.studio?.project) {
      moTab('studio', job.studio.project);
    } else if (v === 'soan') {
      if (t.soan) dongThe(t);
      else moThe(t);
    } else if (v === 'huy-hen') {
      if (!(await hoiOk('Hủy giờ hẹn của video này?'))) return;
      await goi(`viec/${job.id}/huy-hen`, {});
      thongBao('Đã hủy hẹn');
      await napViec();
    } else if (v === 'chuyen') {
      const khac = TT.ho_so.filter((h) => h.id !== job.ho_so);
      const so = await hoiNhap(
        `Chuyển video sang hồ sơ nào? Gõ số:\n${khac.map((h, i) => `${i + 1}. ${h.ten}`).join('\n')}\n\n(Nội dung AI đã viết giữ nguyên; muốn viết theo shop mới thì bấm "AI viết lại")`,
        '1',
      );
      const dich = khac[Number(so) - 1];
      if (!dich) return;
      await goi(`viec/${job.id}/chuyen-ho-so`, { ho_so: dich.id });
      thongBao(`Đã chuyển sang hồ sơ "${dich.ten}"`);
      await napViec();
    } else if (v === 'doi-thu') {
      moDoiThu(job);
    } else if (v === 'phan-tich') {
      await goi(`viec/${job.id}/phan-tich`, {});
      thongBao('🧠 AI đang phân tích video, xong sẽ tự hiện');
    } else if (v === 'dang-nhanh' || v === 'hen-nhanh') {
      const ds = kenhConDang(job);
      // Kênh đã chọn của CHÍNH hồ sơ video này mà máy chưa đăng nhập: mở cửa sổ đăng nhập ngay lúc bấm Đăng
      // (chỉ lúc khách bấm, không tự bật cửa sổ khi đang xem hồ sơ khác — anh Huy 15/12/2026)
      const chuaDn =
        v === 'dang-nhanh' && job.loai === 'video' && job.noi_dung && !job.ai_loi
          ? kenhCua(job).filter(
              (k) =>
                !k.ngoai &&
                !k.ket_noi &&
                job.nen_tang?.[k.id] &&
                !['xong', 'hen', 'cho', 'dang'].includes(job.dang?.[k.id]?.trang_thai),
            )
          : [];
      if (chuaDn.length) {
        for (const k of chuaDn) {
          try {
            if (k.co_app && k.nt !== 'shopee' && k.cach !== 'trinh-duyet')
              window.open(`/ket-noi/${k.id}`, '_blank');
            else nhanHoSo(await goi(`kenh/${k.id}/dang-nhap-web`, {}));
          } catch (er) {
            thongBao(er.message, true);
          }
        }
        const ten = chuaDn.map((k) => k.ten || TEN_NT_TC[k.nt] || k.nt).join(', ');
        baoOk(
          `🔑 Đăng nhập ${ten} lần đầu trên máy này\n\nĐã mở cửa sổ đăng nhập. Chỉ cần đăng nhập 1 lần: máy tự lưu, lần sau AI tự đăng video, không hỏi lại.\n\nĐăng nhập ĐÚNG tài khoản của kênh, xong cửa sổ tự đóng rồi bấm 🚀 Đăng lại.${ds.length ? `\n\nCác kênh đã đăng nhập (${ds.map((k) => k.ten).join(', ')}) vẫn đăng ngay bây giờ.` : ''}`,
        );
      }
      if (!ds.length)
        return chuaDn.length ? undefined : thongBao('Video này không còn kênh nào để đăng', true);
      nut.disabled = true;
      if (v === 'dang-nhanh') {
        await dangCoKiem(goi, `viec/${job.id}/dang`, {
          chon: ds.map((k) => k.id),
        });
        thongBao(`🚀 Đang đăng lên ${ds.map((k) => k.ten).join(', ')}`);
        moChiHuy();
      } else {
        const kq = await dangCoKiem(goi, `viec/${job.id}/hen`, {
          chon: ds.map((k) => k.id),
        });
        const gio = Object.values(kq.hen || {})
          .map((x) => Number(x?.luc || x))
          .filter(Boolean)
          .sort((a, b) => a - b)[0];
        thongBao(
          `🗓 Đã hẹn vào giờ vàng${gio ? ': ' + new Date(gio).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : ''}`,
        );
      }
      await napViec();
    } else if (v === 'sua-vp') {
      nut.disabled = true;
      nut.textContent = '🛠 Đang sửa…';
      let tuAi = false;
      for (const nt of Object.keys(job.vi_pham || {})) {
        const r = await goi('kham-kenh/sua', { id: job.id, nt, ap_dung: true });
        tuAi = tuAi || r.tu_ai;
      }
      thongBao(
        tuAi
          ? '🛠 AI đã viết lại sạch từ vi phạm, xem lại rồi đăng'
          : '🛠 Đã thay từ vi phạm bằng từ an toàn, xem lại rồi đăng',
      );
      await napViec();
    } else if (v === 'ai-phan') {
      const phan = nut.dataset.phan;
      await goi(`viec/${job.id}/ai-lai`, { phan });
      thongBao(
        `✨ AI đang viết lại ${{ tieu_de: 'tiêu đề', mo_ta: 'mô tả', hashtag: 'hashtag' }[phan] || ''}, các phần khác giữ nguyên`,
      );
      await napViec();
    } else if (v === 'dang-nhap-ai') {
      await goi('ai/dang-nhap', {});
      thongBao('🔑 Đã mở cửa sổ đăng nhập Google. Đăng nhập xong, app tự viết lại bằng AI');
    } else if (v === 'ai-lai') {
      await goi(`viec/${job.id}/ai-lai`, {});
      thongBao('Đang xử lý lại');
    } else if (v === 'mo-file') {
      await goi(`viec/${job.id}/mo-file`, {});
    } else if (v === 'dang-video-nay') {
      await goi(`viec/${job.id}/dang-video-nay`, {});
      thongBao('🧠 AI đang xem video và viết nội dung, xong bạn duyệt rồi đăng');
      await napViec();
    } else if (v === 'mo') {
      await goi(`viec/${job.id}/mo-thu-muc`, {});
    } else if (v === 'dung' || v === 'tiep') {
      await goi(`viec/${job.id}/tam-dung`, { bat: v === 'dung' });
      thongBao(v === 'dung' ? 'Đã tạm dừng, phần đã nhận vẫn giữ' : 'Đang gửi tiếp');
      await napViec();
    } else if (v === 'huy-gui') {
      if (!(await hoiOk('Hủy gửi file này?\nPhần đã nhận sẽ bị xóa.'))) return;
      await goi(`viec/${job.id}/xoa`, {});
      thongBao('Đã hủy gửi');
      await napViec();
    } else if (v === 'xoa') {
      if (!(await hoiOk('Xóa video này khỏi danh sách?\nFile vẫn giữ nguyên trong thư mục lưu.')))
        return;
      await goi(`viec/${job.id}/xoa`, {});
      CHON.delete(job.id);
      await napViec();
    }
  } catch (er) {
    thongBao(er.message, true);
  }
});

function xemVideo(job) {
  const lop = document.createElement('div');
  lop.className = 'xem-video';
  lop.innerHTML = `<video src="${API}viec/${job.id}/video" controls autoplay playsinline></video><button class="nut">✕ Đóng</button>`;
  const dong = () => lop.remove();
  lop.addEventListener('click', (e) => {
    if (e.target === lop || e.target.closest('button')) dong();
  });
  document.addEventListener('keydown', function esc1(e) {
    if (e.key === 'Escape') {
      dong();
      document.removeEventListener('keydown', esc1);
    }
  });
  document.body.append(lop);
}

// ---------- Kéo thả file từ máy tính ----------
const hangTai = [];
let dangTai = false;
async function chayTai() {
  if (dangTai) return;
  dangTai = true;
  while (hangTai.length) {
    const { f, them } = hangTai.shift();
    try {
      await taiLenFile(f, { api: API, hdr: { 'X-LDH': '1' }, them });
      thongBao('Đã nhận: ' + f.name);
    } catch (e) {
      thongBao(`${f.name}: ${e.message}`, true);
    }
    napViec();
  }
  dangTai = false;
}
// Hộp thoại sau khi chọn file: chọn hồ sơ, kênh, cách đăng cho cả lượt file rồi bấm OK mới tải (khách đỡ đăng nhầm hồ sơ)
const KHOA_HOI_THEM = 'ldh.hoi_khi_them_video';
const hoiKhiThem = () => localStorage.getItem(KHOA_HOI_THEM) !== '0';
const tenNt = (id) => NT.find((x) => x.id === id)?.ten || id;
function hoiCauHinhTai(ds) {
  return new Promise((xong) => {
    const dsHs = TT?.ho_so || [];
    if (!dsHs.length) return xong({ ho_so: TT?.ho_so_chon });
    let hsId = TT.ho_so_chon;
    let kieu = 'mac-dinh';
    let cachDung = 'ghep';
    let sauAi = TT.sau_ai || 'cho-duyet';
    const layHs = () => dsHs.find((h) => h.id === hsId) || dsHs[0];
    let tich = { ...(layHs().tich || {}) };
    const lop = document.createElement('div');
    lop.className = 'hoi-tai-lop';
    lop.style.cssText =
      'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.55);display:grid;place-items:center;padding:16px';
    // Ảnh thu nhỏ thống nhất (): khung hình đầu của từng file (tối đa 6) + thời lượng đọc từ file
    const xemTruoc = ds
      .filter((f) => /^video\//.test(f.type))
      .slice(0, 6)
      .map((f) => ({ url: URL.createObjectURL(f), giay: 0 }));
    const dong = (kq) => {
      lop.remove();
      document.removeEventListener('keydown', esc1);
      for (const x of xemTruoc) URL.revokeObjectURL(x.url);
      xong(kq);
    };
    const esc1 = (e) => {
      if (e.key === 'Escape') dong(null);
    };
    document.addEventListener('keydown', esc1);
    const tong = ds.reduce((a, f) => a + f.size, 0);
    lop.addEventListener(
      'loadedmetadata',
      (e) => {
        const v = e.target;
        if (v.tagName !== 'VIDEO') return;
        const x = xemTruoc[Number(v.dataset.i)];
        if (x) x.giay = v.duration || 0;
        const tl = v.parentNode.querySelector('.tl');
        if (tl && v.duration) tl.textContent = giay(v.duration);
        try {
          v.currentTime = Math.min(1, (v.duration || 2) / 3);
        } catch {
          /* bỏ qua */
        }
      },
      true,
    );
    const ve = () => {
      const h = layHs();
      const hienDs =
        (xemTruoc.length
          ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:6px 0 4px">${xemTruoc.map((x, i) => `<span class="anh-nho" style="width:58px"><video src="${x.url}" data-i="${i}" muted preload="metadata" playsinline></video><i class="tl">${x.giay ? giay(x.giay) : '…'}</i></span>`).join('')}</div>`
          : '') +
        ds
          .slice(0, 4)
          .map((f) => esc(f.name))
          .join(', ') +
        (ds.length > 4 ? ` và ${ds.length - 4} file nữa` : '');
      const kenh = h.kenh
        .map((k) => {
          const duocTich = kieu === 'tu-chon' ? Boolean(tich[k.id]) : Boolean(h.tich?.[k.id]);
          return `<label style="display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:8px;background:#f6f7fb;${k.ket_noi ? '' : 'opacity:.5;'}">
          <input type="checkbox" data-kenh="${esc(k.id)}" ${duocTich ? 'checked' : ''} ${kieu === 'tu-chon' && k.ket_noi ? '' : 'disabled'}>
          <span style="flex:1;min-width:0"><b>${esc(tenNt(k.nt) || k.nt)}</b> ${k.ten && k.ten !== (tenNt(k.nt) || k.nt) ? esc(k.ten) : ''} <small style="color:#666">${esc(k.tai_khoan || (k.ket_noi ? '' : 'chưa đăng nhập'))}</small></span></label>`;
        })
        .join('');
      const tuyChonSau = Object.entries(TEN_SAU_AI)
        .map(
          ([v, c]) =>
            `<label style="display:flex;align-items:center;gap:6px"><input type="radio" name="hoi-sau" value="${v}" ${sauAi === v ? 'checked' : ''}> ${c}</label>`,
        )
        .join('');
      lop.innerHTML = `<div style="background:#fff;border-radius:16px;max-width:520px;width:100%;max-height:92vh;overflow:auto;padding:20px;box-shadow:0 20px 60px rgba(0,0,0,.35);font-size:14px">
        <h3 style="margin:0 0 4px">Thêm ${ds.length} video</h3>
        <div class="goi-y-nho" style="margin-bottom:12px">${hienDs} · ${co(tong)}</div>
        <div style="font-weight:700;margin-bottom:4px">1. Hồ sơ</div>
        <select id="hoi-hs" style="width:100%;padding:8px;border-radius:10px;border:2px solid #3b82f6;font:inherit;font-weight:700">${dsHs.map((x) => `<option value="${esc(x.id)}" ${x.id === hsId ? 'selected' : ''}>${esc(x.ten)}</option>`).join('')}</select>
        <label class="nhan" for="hoi-dung">Cách xử lý clip nguồn</label>
        <select class="o-nhap" id="hoi-dung">
          <option value="ghep" ${cachDung === 'ghep' ? 'selected' : ''}>AI dựng chung thành một video</option>
          <option value="rieng" ${cachDung === 'rieng' ? 'selected' : ''}>AI dựng từng video riêng</option>
          <option value="dang" ${cachDung === 'dang' ? 'selected' : ''}>Video đã dựng · chuyển thẳng sang viết bài</option>
        </select>
        <div style="font-weight:700;margin:14px 0 4px">2. Đăng lên kênh nào</div>
        <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="hoi-kieu" value="mac-dinh" ${kieu === 'mac-dinh' ? 'checked' : ''}> Theo cài đặt mặc định của hồ sơ này</label>
        <label style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><input type="radio" name="hoi-kieu" value="tu-chon" ${kieu === 'tu-chon' ? 'checked' : ''}> Tự tích chọn kênh</label>
        <div style="display:grid;gap:4px">${kenh || '<div class="goi-y-nho">Hồ sơ này chưa có kênh nào.</div>'}</div>
        <div style="font-weight:700;margin:14px 0 4px">3. Sau khi AI viết xong</div>
        <div style="display:grid;gap:4px">${tuyChonSau}</div>
        <label style="display:flex;gap:6px;align-items:center;margin-top:14px;font-size:12px;color:#555"><input type="checkbox" id="hoi-luon" checked> Luôn hỏi khi thêm video</label>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button type="button" class="nut" data-hoi="huy">Hủy</button><button type="button" class="nut chinh" data-hoi="ok">OK, tải lên</button></div></div>`;
    };
    lop.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'hoi-hs') {
        hsId = t.value;
        tich = { ...(layHs().tich || {}) };
        ve();
      } else if (t.name === 'hoi-kieu') {
        kieu = t.value;
        if (kieu === 'tu-chon') tich = { ...(layHs().tich || {}) };
        ve();
      } else if (t.id === 'hoi-dung') cachDung = t.value;
      else if (t.name === 'hoi-sau') sauAi = t.value;
      else if (t.dataset?.kenh) tich[t.dataset.kenh] = t.checked;
    });
    lop.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hoi]');
      if (e.target === lop) return dong(null);
      if (!b) return;
      if (b.dataset.hoi === 'huy') return dong(null);
      if (kieu === 'tu-chon' && !Object.values(tich).some(Boolean))
        return thongBao('Tích ít nhất 1 kênh, hoặc chọn "Theo cài đặt mặc định"', true);
      if (!$('#hoi-luon', lop).checked) localStorage.setItem(KHOA_HOI_THEM, '0');
      dong({
        ho_so: hsId,
        sau_ai: sauAi,
        cachDung,
        ...(kieu === 'tu-chon' ? { nen_tang: tich } : {}),
      });
    });
    ve();
    document.body.append(lop);
  });
}
const oHoiThem = $('#hoi-them-video');
if (oHoiThem) {
  oHoiThem.checked = hoiKhiThem();
  oHoiThem.addEventListener('change', () =>
    localStorage.setItem(KHOA_HOI_THEM, oHoiThem.checked ? '1' : '0'),
  );
}
async function themFile(ds) {
  if (!ds.length) return;
  let them = { ho_so: TT?.ho_so_chon };
  if (hoiKhiThem()) {
    const kq = await hoiCauHinhTai(ds);
    if (!kq) return thongBao('Đã hủy, chưa tải video nào');
    them = kq;
    if (them.ho_so && them.ho_so !== TT.ho_so_chon)
      thongBao('Đã thêm vào hồ sơ: ' + (TT.ho_so.find((h) => h.id === them.ho_so)?.ten || ''));
  }
  const { cachDung, ...options } = them;
  let studio;
  try {
    studio = studioSelection(ds, cachDung || 'ghep');
  } catch (error) {
    return thongBao(error.message, true);
  }
  for (const f of ds) hangTai.push({ f, them: { ...options, studio: studio.get(f) } });
  thongBao(`Đang nhận ${ds.length} file...`);
  chayTai();
}
$('#chon-file').addEventListener('change', (e) => {
  themFile([...e.target.files]);
  e.target.value = '';
});
$('#them-video')?.addEventListener('click', () => $('#chon-file').click()); // tab Video: không còn ô kéo thả riêng
const vung = $('#tha-file');
['dragenter', 'dragover'].forEach((ev) =>
  document.addEventListener(ev, (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    vung.classList.add('keo');
    $('#tc-tha')?.classList.add('keo');
  }),
);
['dragleave', 'drop'].forEach((ev) =>
  document.addEventListener(ev, (e) => {
    if (ev === 'dragleave' && e.relatedTarget) return;
    vung.classList.remove('keo');
    $('#tc-tha')?.classList.remove('keo');
  }),
);
document.addEventListener('drop', (e) => {
  if (!e.dataTransfer?.files?.length) return;
  e.preventDefault();
  if ($('#tab-video').hidden && tabDangMo !== 'trang-chu') moTab('video');
  themFile([...e.dataTransfer.files]);
});

// ---------- Lịch đăng ----------
let LICH = null;
function veSapDangTab() {
  const l = LICH;
  const canXem = l.cho_xem_lai
    ? `<div class="hop-canh-bao" style="margin-top:10px">${l.cho_xem_lai} video chờ đăng không tự xếp lịch được (AI báo cần xem lại, hoặc nội dung chỉ là mẫu): mở video ở tab Video, xem rồi tự bấm "📅 Hẹn giờ".</div>`
    : '';
  $('#sap-dang').innerHTML =
    (l.sap_dang.length
      ? veSapDang(l.sap_dang, {
          hoSo: nhieuHoSo(),
          urlAnh: (x) =>
            x.bia_chon >= 0
              ? `${API}viec/${x.id}/bia-mau?i=${x.bia_chon}&v=${x.bia_v}`
              : x.co_anh_bia
                ? `${API}viec/${x.id}/anh-bia?v=${x.tao_luc}`
                : '',
        })
      : '<div class="goi-y-nho">Chưa có bài nào được hẹn.</div>') + canXem;
  $('#n-xep-het').textContent = `Xếp lịch tất cả video chờ đăng (${l.cho_xep})`;
  $('#n-xep-het').disabled = !l.cho_xep;
}
function veGioVangTab() {
  const l = LICH;
  const hs = hoSoDangChon();
  const dau = nhieuHoSo()
    ? `<div class="goi-y-nho" style="margin-bottom:8px">Đang xem các kênh của hồ sơ <b>🏪 ${esc(hs?.ten || '')}</b> (đổi hồ sơ ở góc trên bên phải).</div>`
    : '';
  const cacKenh =
    (l.kenh || [])
      .map((k) => {
        const gv = l.gio_vang[k.id];
        if (!gv) return '';
        let them = '';
        if (!gv.ket_noi)
          them = `<div class="goi-y-nho"><a href="#cai-dat" data-mo-cai-dat>Kết nối ${esc(k.ten)}</a> để phần mềm xem kênh và tìm giờ vàng riêng.</div>`;
        else if (k.nt === 'tiktok' && gv.can_quyen) {
          them =
            '<div class="hop-canh-bao" style="margin:8px 0">TikTok chưa cho phần mềm xem danh sách video của kênh nên chưa rút được giờ vàng riêng. ' +
            `<a href="/ket-noi/${esc(k.id)}?xem=1" target="_blank" rel="noopener"><b>Cấp quyền xem kênh</b></a> ` +
            '<span class="goi-y-nho">(chỉ được khi app TikTok của người bán đã được duyệt quyền video.list)</span></div>';
        }
        return `<div class="gv-nt">${veGioVang(k.nt, gv, { ten: k.tai_khoan ? `${k.ten === k.tai_khoan ? NT.find((x) => x.id === k.nt).ten + ' · ' : k.ten + ' · '}${k.tai_khoan}` : k.ten })}${them}</div>`;
      })
      .join('') ||
    '<div class="goi-y-nho">Hồ sơ này chưa có kênh nào: thêm ở tab Cài đặt › Hồ sơ và kênh.</div>';
  // Giờ tự nhập tính theo nền tảng, dùng chung cho mọi kênh của nền tảng đó
  const tuNhap = NT.map(
    (x) => `<div><label class="nhan" for="tc-${x.id}">Tự nhập giờ cho ${x.ten}</label>
      <input class="o-nhap" id="tc-${x.id}" data-tu-chon="${x.id}" value="${esc(l.lich.tu_chon?.[x.id] || '')}" placeholder="vd: 11:30, 19:00, 21:00"></div>`,
  ).join('');
  $('#gio-vang').innerHTML =
    `${dau}${cacKenh}<div class="ba-cot">${tuNhap}</div><div class="goi-y-nho">Để trống = phần mềm tự tìm giờ vàng theo từng kênh. Giờ tự nhập áp dụng cho mọi kênh của nền tảng đó.</div>`;
}
function veCachXep() {
  const l = LICH.lich;
  $('#l-sau-ai').value = LICH.sau_ai;
  $('#l-kieu').value = l.kieu;
  $('#l-cach').value = l.cach_phut;
  $('#l-toi-da').value = l.toi_da_ngay;
  $('#l-tu').value = l.gio_tu;
  $('#l-den').value = l.gio_den;
  $('#l-rieng').checked = l.rieng_tung_nt !== false;
  $('#l-tren-nt').checked = l.hen_tren_nt !== false;
  $('#l-lo-hen').value = l.lo_hen;
  $('#l-tre').value = l.tre_phut;
  doiKieuLich();
}
function doiKieuLich() {
  const cachDeu = $('#l-kieu').value === 'cach-deu';
  $('#l-khoang').hidden = !cachDeu;
  $('#l-rieng').closest('label').hidden = cachDeu;
}
$('#l-kieu').addEventListener('change', doiKieuLich);
async function napLich(veHet) {
  LICH = await goi('lich');
  veSapDangTab();
  if (veHet) {
    veGioVangTab();
    veCachXep();
  }
}
async function luuLich(nut) {
  nut.disabled = true;
  try {
    const lich = {
      kieu: $('#l-kieu').value,
      cach_phut: $('#l-cach').value,
      toi_da_ngay: $('#l-toi-da').value,
      rieng_tung_nt: $('#l-rieng').checked,
      hen_tren_nt: $('#l-tren-nt').checked,
      lo_hen: $('#l-lo-hen').value,
      tre_phut: $('#l-tre').value,
      tu_chon: Object.fromEntries($$('[data-tu-chon]').map((o) => [o.dataset.tuChon, o.value])),
    };
    if ($('#l-tu').value) lich.gio_tu = $('#l-tu').value;
    if ($('#l-den').value) lich.gio_den = $('#l-den').value;
    await goi('cai-dat', { sau_ai: $('#l-sau-ai').value, lich });
    thongBao('Đã lưu cách xếp lịch');
    $('#tt-luu-lich').textContent = 'Đã lưu lúc ' + luc(Date.now());
    await Promise.all([napLich(true), napTrangThai()]);
  } catch (e) {
    thongBao(e.message, true);
  } finally {
    nut.disabled = false;
  }
}
$('#n-luu-lich').addEventListener('click', (e) => luuLich(e.currentTarget));
$('#n-luu-gio').addEventListener('click', (e) => luuLich(e.currentTarget));
$('#n-xem-kenh').addEventListener('click', async (e) => {
  const nut = e.currentTarget;
  nut.disabled = true;
  nut.innerHTML = '<span class="cham-quay"></span> Đang xem kênh...';
  try {
    LICH = await goi('lich/xem-kenh', {});
    veSapDangTab();
    veGioVangTab();
    thongBao(
      Object.values(LICH.gio_vang).some((g) => g.ket_noi)
        ? 'Đã xem lại kênh'
        : 'Chưa kết nối kênh nào nên vẫn dùng khung giờ phổ biến',
    );
  } catch (er) {
    thongBao(er.message, true);
  } finally {
    nut.disabled = false;
    nut.textContent = '↻ Xem lại kênh';
  }
});
$('#n-xep-het').addEventListener('click', async (e) => {
  const nut = e.currentTarget;
  nut.disabled = true;
  try {
    const kq = await goi('lich/xep-het', {});
    thongBao(
      kq.xep
        ? `Đã xếp lịch ${kq.xep} video`
        : 'Không có video nào xếp được: video cần xem lại hoặc nội dung mẫu thì phải tự bấm hẹn',
      !kq.xep,
    );
  } catch (er) {
    thongBao(er.message, true);
  }
  // Nạp lại để nút và danh sách sắp đăng khớp với lịch vừa xếp
  try {
    await Promise.all([napLich(false), napViec()]);
  } catch {
    /* vòng nạp sau sẽ vẽ lại */
  }
});
$('#sap-dang').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-huy-hen]');
  if (!b) return;
  b.disabled = true;
  try {
    await goi(`viec/${b.dataset.huyHen}/huy-hen`, { chon: [b.dataset.nt] });
    thongBao('Đã hủy hẹn');
    await Promise.all([napLich(false), napViec()]);
  } catch (er) {
    thongBao(er.message, true);
    b.disabled = false;
  }
});

// ---------- Cài đặt ----------
let CD = null;
const AI_KHOA = {
  gemini: '#k-gemini',
  groq: '#k-groq',
  openrouter: '#k-openrouter',
  cerebras: '#k-cerebras',
  mistral: '#k-mistral',
  github: '#k-github',
  tuy_chon: '#k-tuy-chon',
};
const AI_MODEL = {
  gemini: '#m-gemini',
  groq: '#m-groq',
  openrouter: '#m-openrouter',
  cerebras: '#m-cerebras',
  mistral: '#m-mistral',
  github: '#m-github',
  ollama: '#m-ollama',
  tuy_chon: '#m-tuy-chon',
};
function veNtMacDinh(chon) {
  $('#nt-mac-dinh').innerHTML = NT.map(
    (x) =>
      `<label><input type="checkbox" data-nt="${x.id}" ${chon[x.id] ? 'checked' : ''}><span><span class="bt ${x.id}" style="width:18px;height:18px;border-radius:50%;display:inline-grid;place-items:center;color:#fff;font-size:10px">${x.chu}</span>${x.ten}</span></label>`,
  ).join('');
}
// Thẻ "Hồ sơ và kênh": luôn sửa hồ sơ đang chọn. dien = điền lại các ô (chỉ khi đổi hồ sơ, để không đè chữ đang gõ)
let hoSoDangSua = null;
// Thẻ "🚀 Đăng bài" › "⚙ Cài đặt đầy đủ ▸" (): mỗi nền tảng 1 nút, mở bảng ngay trong thẻ (chưa có video vẫn cài được).
// Hồ sơ có nhiều kênh cùng nền tảng thì mỗi kênh 1 nút. Chỉ vẽ lại khi đổi hồ sơ / bộ kênh để không mất bảng đang mở.
let cdSig = '';
let cdMo = '';
const THU_TU_NT = ['youtube', 'tiktok', 'facebook', 'shopee'];
function veCdDayDu(hs) {
  const o = $('#cd-day-du');
  if (!o || !hs) return;
  const sig =
    hs.id + '|' + hs.kenh.map((k) => k.id + ':' + (k.ten_dang_nhap || k.tai_khoan || '')).join(',');
  if (sig === cdSig) return;
  cdSig = sig;
  cdMo = '';
  const ds = [...hs.kenh].sort((a, b) => THU_TU_NT.indexOf(a.nt) - THU_TU_NT.indexOf(b.nt));
  const dem = ds.reduce((m, k) => ({ ...m, [k.nt]: (m[k.nt] || 0) + 1 }), {});
  const ten = {
    youtube: 'YouTube',
    tiktok: 'TikTok',
    facebook: 'Facebook',
    shopee: 'Shopee',
  };
  o.innerHTML = ds.length
    ? `<label class="nhan">⚙ Cài đặt đầy đủ (đủ các ô như trang đăng thật của từng nền tảng) · hồ sơ ${esc(hs.ten)}</label>
    <div class="hang-nut" style="flex-wrap:wrap;gap:8px">${ds.map((k) => `<button type="button" class="nut nho" data-cd-kenh="${esc(k.id)}">⚙ Cài đặt đầy đủ ${ten[k.nt] || k.nt}${dem[k.nt] > 1 ? ' · ' + esc(k.ten_dang_nhap || k.tai_khoan || k.id) : ''} <span data-mui>▸</span></button>`).join('')}</div>
    <div id="cd-bang"></div>`
    : '<p class="goi-y-nho">Hồ sơ chưa có kênh: thêm kênh ở Hồ sơ và kênh rồi cài ở đây.</p>';
}
async function moCdKenh(kid) {
  const hs = hoSoDangChon();
  const k = hs?.kenh.find((x) => x.id === kid);
  if (!k) return;
  for (const b of $$('#cd-day-du [data-cd-kenh]')) {
    const mo = b.dataset.cdKenh === kid && cdMo !== kid;
    b.classList.toggle('chinh', mo);
    b.querySelector('[data-mui]').textContent = mo ? '▾' : '▸';
  }
  if (cdMo === kid) {
    cdMo = '';
    $('#cd-bang').innerHTML = '';
    return;
  }
  cdMo = kid;
  await veCauHinhTrong($('#cd-bang'), k, goi);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-cd-kenh]');
  if (b) moCdKenh(b.dataset.cdKenh).catch((er) => thongBao(er.message, true));
});
// Nút ⚙ trên thẻ shop: mở thẳng thẻ "🚀 Đăng bài" và bảng đầy đủ của kênh đầu tiên
async function moTheDangBai(id, kid = '') {
  await moCaiDatShop(id, '#the-dang-bai');
  veCdDayDu(hoSoDangChon());
  const nut =
    (kid && $(`#cd-day-du [data-cd-kenh="${CSS.escape(kid)}"]`)) || $('#cd-day-du [data-cd-kenh]');
  if (nut && cdMo !== nut.dataset.cdKenh) await moCdKenh(nut.dataset.cdKenh);
}
window.addEventListener('ldh-sua-md', (e) => {
  const { ho_so: hs, kid } = e.detail || {};
  if (hs) moTheDangBai(hs, kid).catch((er) => thongBao(er.message, true));
});
function veHoSo(dien = false) {
  if (!TT?.ho_so) return;
  const hs = hoSoDangChon();
  if (!hs) return;
  veCdDayDu(hs);
  $('#ds-ho-so').innerHTML = TT.ho_so
    .map((h) => {
      const noi = h.kenh.filter((k) => k.ket_noi).length;
      return `<button class="hs-chip${h.id === hs.id ? ' dang-chon' : ''}" data-hs-id="${esc(h.id)}">🏪 <b>${esc(h.ten)}</b><span>${noi}/${h.kenh.length} kênh đã nối · ${h.so_video || 0} video</span></button>`;
    })
    .join('');
  if (dien || hoSoDangSua !== hs.id) {
    hoSoDangSua = hs.id;
    const a = hs.ai || {};
    $('#hs-ten').value = hs.ten;
    $('#ai-ten-kenh').value = a.ten_kenh || '';
    $('#ai-nganh').value = a.nganh_hang || '';
    $('#ai-giong').value = a.giong_van || '';
    $('#ai-shop').value = a.thong_tin_shop || '';
    $('#ai-tag').value = (a.hashtag_co_dinh || []).join(' ');
    $('#ai-cam').value = a.dieu_cam || '';
    $('#tt-ho-so').textContent = '';
  }
  $('#n-xoa-ho-so').hidden = TT.ho_so.length < 2;
  $('#cb-hien').checked = TT.chuot_bay_hien !== false;
  if ($('#cb-kieu')) $('#cb-kieu').value = TT.chuot_bay_kieu || 'ai';
  if ($('#cb-song-song')) {
    $('#cb-song-song').checked = TT.chuot_bay_song_song !== false;
    $('#cb-song-song-goi-y').textContent =
      (TT.ram_gb ? `Máy này có ${TT.ram_gb} GB RAM. ` : '') +
      (TT.ram_gb && TT.ram_gb < 8
        ? 'Máy hơi yếu: nên tắt để đăng lần lượt từng cửa sổ cho mượt.'
        : 'Tắt nếu máy chậm: phần mềm đăng lần lượt từng cửa sổ.');
  }
  napBao();
  if ($('#tg-tt') && TT.telegram)
    $('#tg-tt').innerHTML = TT.telegram.co
      ? `✓ Đã nối ${esc(TT.telegram.ten_bot)} → ${esc(TT.telegram.chat)}`
      : 'Chưa nối Telegram';
  if (document.activeElement?.closest?.('#ds-ket-noi select')) return;
  $('#ds-ket-noi').innerHTML =
    hs.kenh
      .map((k) => {
        const x = NT.find((n) => n.id === k.nt);
        let tt;
        const web = k.cach === 'trinh-duyet';
        const coDich = k.ket_noi && web && (k.nt === 'facebook' || k.nt === 'youtube');
        const dangDn = Boolean(k.dang_nhap_web?.dang);
        if (dangDn && k.ket_noi)
          tt = `<span class="goi-y-nho">⟳ Đang đăng nhập lại / kiểm tra lại${k.dang_nhap_web?.doi_tk ? ' (đổi tài khoản)' : ''}…</span>`;
        else if (coDich)
          tt = `<span style="color:var(--xanh)">✓ Đã đăng nhập: <b style="display:inline">${esc(k.ten_dang_nhap || k.tai_khoan || '')}</b></span>`;
        else if (k.ket_noi && web)
          tt = `<span style="color:var(--xanh)">✓ Đã đăng nhập: <b style="display:inline">${esc(k.tai_khoan || '')}</b></span>`;
        else if (k.ket_noi)
          tt = `<span style="color:var(--xanh)">✓ Đã kết nối: <b style="display:inline">${esc(k.tai_khoan || '')}</b></span>`;
        else if (!k.co_app && k.nt === 'shopee')
          tt =
            '<span class="goi-y-nho">Bấm "Đăng nhập Kênh Người Bán": phần mềm mở cửa sổ riêng, anh/chị đăng nhập shop (nhập mật khẩu, mã OTP như bình thường), chuột bay sẽ tự đăng Shopee Video như người</span>';
        else if (!k.co_app)
          tt =
            '<span class="goi-y-nho">Chưa có cổng chính thức: bấm "Đăng nhập" để đăng nhập tài khoản</span>';
        else tt = '<span class="goi-y-nho">Chưa kết nối</span>';
        // Đang kết nối (đăng nhập / đọc danh sách): bảng chữ + thanh chạy + các bước cho khách biết đang tới đâu; xong rồi thì thôi hiện
        if (k.dang_nhap_web?.dang || DANG_DOC.has(k.id)) tt += hopKetNoi(k, x);
        else if (k.dang_nhap_web?.loi)
          tt += `<span class="chu-loi" style="display:block;color:var(--do)">${esc(k.dang_nhap_web.thong_bao || '')}</span>`;
        let chon = '';
        if (coDich) {
          // 1 tài khoản nhiều trang / kênh: chọn nơi đăng, lúc đăng phần mềm tự chuyển sang đúng chỗ này
          const loaiChu = (p) =>
            p.loai === 'ca-nhan' ? 'Trang cá nhân: ' : p.loai === 'trang' ? 'Fanpage: ' : '';
          const docLai = `<button class="nut nho" data-doc-dich="${esc(k.id)}" title="Tải lại danh sách ${k.nt === 'facebook' ? 'Trang' : 'kênh'} của tài khoản">↻ Tải lại</button>`;
          chon = k.dich_ds?.length
            ? `<div class="hang-nut" style="margin-top:6px;align-items:center"><span class="goi-y-nho">Đăng vào:</span><select class="o-nhap" data-dang-vao="${esc(k.id)}" style="max-width:300px">${k.dich_ds.map((p) => `<option value="${esc(p.id)}" ${p.id === k.dich ? 'selected' : ''} ${p.da_dung ? 'disabled' : ''}>${esc(loaiChu(p) + p.ten + (p.the ? ' · ' + p.the : '') + (p.nguoi_dk ? ' · ' + p.nguoi_dk : ''))}${p.da_dung ? ` (đang dùng ở ${esc(p.da_dung)})` : ''}</option>`).join('')}</select>${docLai}</div>`
            : `<div class="hang-nut" style="margin-top:6px"><button class="nut nho" data-doc-dich="${esc(k.id)}">${k.nt === 'facebook' ? 'Chọn trang cá nhân / Fanpage để đăng' : 'Chọn kênh YouTube để đăng'}</button></div>`;
          // Đọc danh sách lỗi (Google đòi xác minh, mất đăng nhập...): ghi rõ ngay trên thẻ, kèm nút làm gì tiếp
          if (k.dich_loi && !DANG_DOC.has(k.id) && !dangDn)
            chon += `<div class="hop-loi-dich">⚠ ${esc(k.dich_loi)}<div class="hang-nut" style="margin-top:6px"><button class="nut chinh nho" data-dn-web="${esc(k.id)}">Đăng nhập lại</button><button class="nut nho" data-doc-dich="${esc(k.id)}">↻ Tải lại danh sách ${k.nt === 'facebook' ? 'Trang' : 'kênh'}</button></div></div>`;
        }
        if (k.nt === 'facebook' && k.cho_chon?.length) {
          chon = `<div class="hang-nut" style="margin-top:6px"><select class="o-nhap" data-chon-trang="${esc(k.id)}" style="max-width:320px">${k.cho_chon.map((p) => `<option value="${esc(p.id)}" ${p.da_dung ? 'disabled' : ''}>${esc(p.name)}${p.da_dung ? ' (đã dùng ở kênh khác)' : ''}</option>`).join('')}</select><button class="nut chinh nho" data-trang="${esc(k.id)}">Chọn Fanpage này</button></div>`;
        }
        const nutWeb = (chu, lop = 'nut nho') =>
          `<button class="${lop}" data-dn-web="${esc(k.id)}" ${k.co_chuot_bay ? '' : 'disabled'} title="${k.co_chuot_bay ? 'Mở cửa sổ đăng nhập tài khoản của kênh (lỡ tắt thì bấm lại để mở lại)' : 'Máy chưa có Chrome hoặc Edge'}">${k.dang_nhap_web?.dang ? 'Mở lại cửa sổ đăng nhập' : chu}</button>`;
        const nut =
          (k.ket_noi && web
            ? `<button class="nut nho" data-thu-cb="${esc(k.id)}" title="Chạy đủ các bước với video gần nhất, dừng trước nút Đăng">▶ Chạy thử</button><button class="nut nho" data-mo-tc="${esc(k.id)}" ${k.co_chuot_bay ? '' : 'disabled'} title="Mở cửa sổ trình duyệt riêng của kênh (đã đăng nhập sẵn) để anh/chị tự kiểm tra, thao tác. Đóng cửa sổ khi xong">🌐 Mở trình duyệt</button>${nutWeb('Đăng nhập lại')}<button class="nut nho" data-doi-tk="${esc(k.id)}" data-ten-tk="${esc(k.ten_dang_nhap || k.tai_khoan || '')}" ${k.co_chuot_bay ? '' : 'disabled'} title="Đăng xuất tài khoản này trên máy này rồi mở form đăng nhập trống để đăng nhập tài khoản khác">🔄 Đổi tài khoản</button><button class="nut nho nguy" data-go="${esc(k.id)}">Gỡ</button>`
            : k.ket_noi
              ? `<button class="nut nho" data-kn="${esc(k.id)}">Kết nối lại</button><button class="nut nho nguy" data-go="${esc(k.id)}">Gỡ</button>`
              : k.nt === 'shopee'
                ? `${nutWeb('Đăng nhập Kênh Người Bán', 'nut chinh nho')}${k.co_app ? `<button class="nut nho" data-kn="${esc(k.id)}" title="Cổng chính thức Shopee Open Platform">Kết nối qua app Shopee</button>` : ''}`
                : `${k.co_app ? `<button class="nut chinh nho" data-kn="${esc(k.id)}">Kết nối</button>` : ''}${nutWeb('Đăng nhập', k.co_app ? 'nut nho' : 'nut chinh nho')}`) +
          `<button class="nut nho" data-xoa-kenh="${esc(k.id)}" title="Bỏ ô kênh này khỏi hồ sơ">✕</button>`;
        const nutCh = `<button class="nut nho" data-cau-hinh="${esc(k.id)}" title="Bảng cấu hình đăng mặc định của kênh này: quyền xem, danh sách phát, hashtag cuối… Video mới tự dùng">⚙️ Cấu hình đăng</button>`;
        return `<div class="ket-noi">${k.anh ? `<span class="kenh-av"><img src="${esc(urlAnhKenh(k.anh))}" alt="" onerror="this.parentNode.replaceWith(Object.assign(document.createElement('span'),{className:'bt ${k.nt}',textContent:${JSON.stringify(x.chu)}}))"><i class="bt ${k.nt}">${x.chu}</i></span>` : `<span class="bt ${k.nt}">${x.chu}</span>`}<div class="thong-tin"><b data-cau-hinh="${esc(k.id)}" title="Bấm để mở bảng cấu hình đăng mặc định của kênh" style="cursor:pointer">${esc(k.ten !== x.ten ? `${x.ten} · ${k.ten}` : k.ten)}${k.nt === 'facebook' && !k.ket_noi ? ' Fanpage' : ''}</b>${tt}${chon}</div><div class="hang-nut">${nutCh}${nut}</div></div>`;
      })
      .join('') ||
    '<div class="goi-y-nho">Hồ sơ này chưa có kênh nào: bấm ＋ bên dưới để thêm.</div>';
  $('#ds-ket-noi').insertAdjacentHTML('afterbegin', theMayChuaDn(hs));
  veMacDinhNt(hs);
}
$('#ds-ho-so').addEventListener('click', (e) => {
  const b = e.target.closest('[data-hs-id]');
  if (b) chonHoSo(b.dataset.hsId).catch((er) => thongBao(er.message, true));
});
$('#ds-ket-noi').addEventListener('click', async (e) => {
  const kn = e.target.closest('[data-kn]');
  const go = e.target.closest('[data-go]');
  const xoa = e.target.closest('[data-xoa-kenh]');
  const trang = e.target.closest('[data-trang]');
  const dnWeb = e.target.closest('[data-dn-web]');
  const moTc = e.target.closest('[data-mo-tc]');
  const thuCb = e.target.closest('[data-thu-cb]');
  const docDich = e.target.closest('[data-doc-dich]');
  const cauHinh = e.target.closest('[data-cau-hinh]');
  try {
    if (cauHinh) {
      const k = hoSoDangChon()?.kenh.find((x) => x.id === cauHinh.dataset.cauHinh);
      if (k) await moCauHinhKenh(k, goi);
      return;
    }
    if (moTc) {
      moTc.disabled = true;
      try {
        await goi(`kenh/${moTc.dataset.moTc}/mo-trinh-duyet`, {});
        thongBao('Đã mở cửa sổ trình duyệt của kênh. Xong việc thì đóng cửa sổ lại.');
      } finally {
        setTimeout(() => {
          moTc.disabled = false;
        }, 2500);
      }
      return;
    }
    if (docDich) {
      const kid = docDich.dataset.docDich;
      if (DANG_DOC.has(kid)) return;
      DANG_DOC.set(kid, Date.now());
      veHoSo(false);
      try {
        nhanHoSo(await goi(`kenh/${kid}/doc-dich`, {}));
        thongBao('Đã đọc xong: chọn ở ô "Đăng vào"');
      } finally {
        DANG_DOC.delete(kid);
        veHoSo(false);
      }
    } else if (e.target.closest('[data-doi-tk]')) {
      const b = e.target.closest('[data-doi-tk]');
      const ten = b.dataset.tenTk;
      if (
        !(await hoiOk(
          `Đăng xuất ${ten || 'tài khoản này'} khỏi app trên máy này?\n\nPhần mềm xóa đăng nhập cũ của RIÊNG kênh này (không đụng kênh / shop khác) rồi mở form đăng nhập TRỐNG để anh/chị đăng nhập tài khoản khác.`,
        ))
      )
        return;
      nhanHoSo(await goi(`kenh/${b.dataset.doiTk}/dang-nhap-web`, { doi_tk: true }));
      thongBao(
        'Đã đăng xuất tài khoản cũ. Đăng nhập tài khoản mới trong cửa sổ vừa mở, xong cửa sổ tự đóng',
      );
    } else if (e.target.closest('[data-hien-cs]')) {
      await goi(`kenh/${e.target.closest('[data-hien-cs]').dataset.hienCs}/hien-cua-so`, {});
    } else if (e.target.closest('[data-thu-lai-dn]')) {
      const kid = e.target.closest('[data-thu-lai-dn]').dataset.thuLaiDn;
      await goi(`kenh/${kid}/huy-dang-nhap`, {});
      nhanHoSo(await goi(`kenh/${kid}/dang-nhap-web`, {}));
      thongBao('Đã mở lại cửa sổ đăng nhập');
    } else if (e.target.closest('[data-huy-dn]')) {
      nhanHoSo(
        await goi(`kenh/${e.target.closest('[data-huy-dn]').dataset.huyDn}/huy-dang-nhap`, {}),
      );
      thongBao('Đã hủy đăng nhập');
    } else if (dnWeb) {
      nhanHoSo(await goi(`kenh/${dnWeb.dataset.dnWeb}/dang-nhap-web`, {}));
      thongBao(
        'Đã mở cửa sổ trình duyệt riêng của kênh: đăng nhập ĐÚNG tài khoản của kênh này, xong cửa sổ tự đóng',
      );
    } else if (thuCb) {
      const kq = await goi(`kenh/${thuCb.dataset.thuCb}/thu-chuot-bay`, {});
      thongBao(kq.thong_bao || 'Đang chạy thử');
    } else if (kn) {
      window.open(`/ket-noi/${kn.dataset.kn}`, '_blank');
      thongBao('Đăng nhập ĐÚNG tài khoản của kênh này và bấm Cho phép ở tab mới mở');
    } else if (go) {
      if (
        !(await hoiOk(
          'Gỡ kết nối tài khoản này? Phần mềm xóa luôn đăng nhập của kênh này trên máy này (không đụng kênh khác). Video sẽ không đăng lên đây nữa cho tới khi kết nối lại.',
        ))
      )
        return;
      nhanHoSo(await goi(`kenh/${go.dataset.go}/go`, {}));
    } else if (xoa) {
      if (!(await hoiOk('Bỏ kênh này khỏi hồ sơ? Kết nối (nếu có) cũng được gỡ.'))) return;
      nhanHoSo(await goi(`kenh/${xoa.dataset.xoaKenh}/xoa`, {}));
    } else if (trang) {
      const id = trang.dataset.trang;
      nhanHoSo(
        await goi(`kenh/${id}/trang`, {
          page_id: $(`[data-chon-trang="${id}"]`).value,
        }),
      );
      thongBao('Đã chọn Fanpage');
    }
  } catch (er) {
    thongBao(er.message, true);
  }
});
$('#ds-ket-noi').addEventListener('change', async (e) => {
  const s = e.target.closest('[data-dang-vao]');
  if (!s) return;
  try {
    nhanHoSo(await goi(`kenh/${s.dataset.dangVao}/dang-vao`, { dich: s.value }));
    thongBao(
      'Đã chọn nơi đăng: lúc đăng phần mềm tự chuyển sang ' + s.selectedOptions[0].textContent,
    );
  } catch (er) {
    thongBao(er.message, true);
  }
});
$('#cb-song-song')?.addEventListener('change', (e) =>
  goi('chuot-bay/song-song', { bat: e.target.checked })
    .then(() =>
      thongBao(e.target.checked ? 'Sẽ đăng 3 nền tảng cùng lúc' : 'Sẽ đăng lần lượt từng cửa sổ'),
    )
    .catch((er) => thongBao(er.message, true)),
);
$('#tg-luu')?.addEventListener('click', async (e) => {
  e.target.disabled = true;
  try {
    const k = await goi('telegram/luu', {
      token: $('#tg-ma').value.trim(),
      chat_id: $('#tg-chat').value.trim(),
    });
    $('#tg-ma').value = '';
    $('#tg-tt').innerHTML = `✓ Đã nối ${esc(k.telegram.ten_bot)} → ${esc(k.telegram.chat)}`;
    thongBao('Đã nối Telegram');
  } catch (er) {
    thongBao(er.message, true);
    $('#tg-tt').textContent = er.message;
  } finally {
    e.target.disabled = false;
  }
});
$('#tg-thu')?.addEventListener('click', () =>
  goi('telegram/thu', {})
    .then(() => thongBao('Đã gửi tin thử về Telegram'))
    .catch((er) => thongBao(er.message, true)),
);
// ---------- Báo khi đăng xong: 1 khung, chọn Email / Telegram / Tắt, chỉ hiện ô của kiểu đang chọn ----------
function veBao(b) {
  if (!b || !$('#bao-kieu')) return;
  $('#bao-kieu').value = b.kieu;
  $('#bao-email-khung').hidden = b.kieu !== 'email';
  $('#bao-tg-khung').hidden = b.kieu !== 'telegram';
  $('#bao-tat-tt').hidden = b.kieu !== 'tat';
  if (document.activeElement !== $('#bao-email')) $('#bao-email').value = b.email || '';
  if (document.activeElement !== $('#bao-webhook')) $('#bao-webhook').value = b.webhook || '';
  $('#bao-webhook-token').placeholder = b.co_token ? 'Đã lưu mã truy cập' : 'Mã truy cập (nếu cần)';
  $('#bao-email-tt').textContent = b.webhook
    ? 'Thông báo được gửi qua dịch vụ email bạn cấu hình.'
    : 'Nhập webhook gửi email của bạn, hoặc chọn Telegram.';
}
function napBao() {
  return goi('bao')
    .then((r) => veBao(r.bao))
    .catch(() => {});
}
$('#bao-kieu')?.addEventListener('change', (e) =>
  goi('bao/luu', { kieu: e.target.value })
    .then((r) => {
      veBao(r.bao);
      thongBao(
        e.target.value === 'tat'
          ? 'Đã tắt báo khi đăng xong'
          : 'Đăng xong sẽ báo qua ' + e.target.selectedOptions[0].textContent.replace(/^\S+\s/, ''),
      );
    })
    .catch((er) => thongBao(er.message, true)),
);
$('#bao-email-luu')?.addEventListener('click', () =>
  goi('bao/luu', {
    kieu: 'email',
    email: $('#bao-email').value.trim(),
    webhook: $('#bao-webhook').value.trim(),
    webhook_token: $('#bao-webhook-token').value,
  })
    .then((r) => {
      veBao(r.bao);
      thongBao('Đã lưu email nhận báo');
    })
    .catch((er) => thongBao(er.message, true)),
);
$('#bao-email-thu')?.addEventListener('click', async (e) => {
  e.target.disabled = true;
  try {
    const em = $('#bao-email').value.trim();
    await goi('bao/luu', {
      kieu: 'email',
      email: em,
      webhook: $('#bao-webhook').value.trim(),
      webhook_token: $('#bao-webhook-token').value,
    });
    const r = await goi('bao/thu', {});
    veBao(r.bao);
    thongBao(
      'Đã gửi email thử tới ' + (r.bao.email || em) + ': mở hộp thư (xem cả mục Spam / Quảng cáo)',
    );
  } catch (er) {
    thongBao(er.message, true);
  } finally {
    e.target.disabled = false;
  }
});
$('#cb-kieu')?.addEventListener('change', (e) =>
  goi('chuot-bay/kieu', { kieu: e.target.value })
    .then(() => thongBao('Đã đổi kiểu chuột'))
    .catch((er) => thongBao(er.message, true)),
);
$('#cb-hien')?.addEventListener('change', (e) =>
  goi('chuot-bay/hien', { bat: e.target.checked })
    .then(() =>
      thongBao(e.target.checked ? 'Lúc đăng sẽ hiện cửa sổ cho xem' : 'Lúc đăng sẽ chạy ngầm'),
    )
    .catch((er) => thongBao(er.message, true)),
);
$('.them-kenh').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-them-kenh]');
  if (!b) return;
  try {
    nhanHoSo(await goi(`ho-so/${TT.ho_so_chon}/kenh`, { nt: b.dataset.themKenh }));
    thongBao('Đã thêm 1 ô kênh: bấm Kết nối và đăng nhập đúng tài khoản của kênh đó');
  } catch (er) {
    thongBao(er.message, true);
  }
});
// Mục "Mặc định đăng lên" của hồ sơ: lưu vào nen_tang_md, video mới của hồ sơ tích sẵn theo đây
function veMacDinhNt(hs) {
  const o = $('#hs-md-nt');
  if (!o) return;
  const md = hs.nen_tang_md || {};
  o.innerHTML =
    (hs.kenh || [])
      .map((k) => {
        const bat = k.ket_noi && (k.id in md ? md[k.id] : hs.tich ? hs.tich[k.id] : false);
        return `<label style="display:flex;gap:6px;align-items:center" title="${k.ket_noi ? '' : 'Chưa kết nối'}"><input type="checkbox" data-md-kid="${esc(k.id)}" ${bat ? 'checked' : ''} ${k.ket_noi ? '' : 'disabled'}> ${esc(k.ten || k.nt)}${k.ket_noi ? '' : ' <small>(chưa kết nối)</small>'}</label>`;
      })
      .join('') || '<span class="goi-y-nho">Hồ sơ chưa có kênh</span>';
}
document.addEventListener('change', async (e) => {
  const c = e.target.closest?.('input[data-md-kid]');
  if (!c || !hoSoDangSua) return;
  const hs = TT.ho_so.find((h) => h.id === hoSoDangSua);
  const md = Object.fromEntries(
    (hs?.kenh || []).map((k) => [
      k.id,
      k.ket_noi &&
        (k.id in (hs.nen_tang_md || {}) ? hs.nen_tang_md[k.id] : hs.tich?.[k.id]) === true,
    ]),
  );
  for (const x of $$('#hs-md-nt input[data-md-kid]'))
    md[x.dataset.mdKid] = x.checked && !x.disabled;
  try {
    const j = await goi(`ho-so/${hoSoDangSua}/luu`, { nen_tang_md: md });
    TT.ho_so = j.ho_so;
    $('#tt-ho-so').textContent = 'Đã lưu mặc định đăng lên lúc ' + luc(Date.now());
  } catch (er) {
    thongBao(er.message, true);
  }
});
async function luuHoSo() {
  if (!hoSoDangSua) return;
  const j = await goi(`ho-so/${hoSoDangSua}/luu`, {
    ten: $('#hs-ten').value,
    ai: {
      ten_kenh: $('#ai-ten-kenh').value,
      nganh_hang: $('#ai-nganh').value,
      giong_van: $('#ai-giong').value,
      thong_tin_shop: $('#ai-shop').value,
      hashtag_co_dinh: $('#ai-tag').value,
      dieu_cam: $('#ai-cam').value,
    },
  });
  TT.ho_so = j.ho_so;
  TT.ho_so_chon = j.ho_so_chon;
  veTrangThai();
  veHoSo(true);
  $('#tt-ho-so').textContent = 'Đã lưu lúc ' + luc(Date.now());
}
let henLuuTen = null;
$('#hs-ten').addEventListener('input', () => {
  const ten = $('#hs-ten').value.trim();
  const hs = (TT?.ho_so || []).find((h) => h.id === hoSoDangSua);
  if (!hs || !ten) return;
  hs.ten = ten;
  veTrangThai();
  veHoSo(false);
  clearTimeout(henLuuTen);
  henLuuTen = setTimeout(async () => {
    try {
      const j = await goi(`ho-so/${hoSoDangSua}/luu`, {
        ten: $('#hs-ten').value,
      });
      TT.ho_so = j.ho_so;
      TT.ho_so_chon = j.ho_so_chon;
      veTrangThai();
      veHoSo(false);
      $('#tt-ho-so').textContent = 'Đã lưu tên lúc ' + luc(Date.now());
    } catch (e) {
      thongBao(e.message, true);
    }
  }, 1000);
});
$('#n-luu-ho-so').addEventListener('click', () =>
  luuHoSo()
    .then(() => thongBao('Đã lưu hồ sơ'))
    .catch((e) => thongBao(e.message, true)),
);
$('#n-xoa-ho-so').addEventListener('click', async () => {
  const hs = hoSoDangChon();
  if (
    !hs ||
    !(await hoiOk(
      `Xóa hồ sơ "${hs.ten}"?\nCác kênh của hồ sơ bị gỡ kết nối. ${hs.so_video ? `${hs.so_video} video của hồ sơ được chuyển sang hồ sơ còn lại (không tích sẵn kênh nào).` : ''}`,
    ))
  )
    return;
  try {
    const j = await goi(`ho-so/${hs.id}/xoa`, {});
    hoSoDangSua = null;
    nhanHoSo(j);
    await napViec();
    thongBao('Đã xóa hồ sơ' + (j.chuyen ? `, chuyển ${j.chuyen} video sang hồ sơ khác` : ''));
  } catch (e) {
    thongBao(e.message, true);
  }
});
$('#n-dan-link').addEventListener('click', async () => {
  try {
    const kq = await goi('ket-noi/dan-link', { url: $('#o-dan-link').value });
    thongBao('Đã kết nối ' + (kq.ten || kq.nt));
    $('#o-dan-link').value = '';
    await napTrangThai();
    veHoSo();
  } catch (e) {
    thongBao(e.message, true);
  }
});
// 🔑 Nguồn AI + Kết nối Gemini miễn phí (khóa của khách, tạo bằng tài khoản Google khách đã đăng nhập; chỉ làm khi khách bấm Đồng ý)
let GTD = null;
let gtdHen = 0;
async function napNguonAi() {
  try {
    GTD = await goi('ai/nguon');
  } catch {
    return;
  }
  const n = GTD.nguon;
  if ($('#ai-nguon-chu')) {
    $('#ai-nguon-chu').textContent = n.chu;
    $('#ai-nguon').className = 'ai-nguon ' + n.loai;
    const k = GTD.ket_noi;
    $('#ai-nguon-tt').textContent = k && k.tt !== 'nghi' ? k.chu : '';
    $('#n-gemini-tu-dong').hidden = n.loai === 'gemini-cua-ban' || n.loai === 'khoa-cua-ban';
    $('#n-gemini-tu-dong').disabled = ['dang', 'cho-khach'].includes(k?.tt);
  }

  if (['dang', 'cho-khach'].includes(GTD.ket_noi?.tt)) {
    clearTimeout(gtdHen);
    gtdHen = setTimeout(napNguonAi, 2000);
  } else if (GTD.ket_noi?.tt === 'xong' && !GTD.daBao) {
    GTD.daBao = true;
    thongBao(GTD.ket_noi.chu);
    if (tabDangMo === 'cai-dat') napCaiDat();
  }
}
async function hoiGemini() {
  const ten = GTD?.ho_so?.co_san
    ? `tài khoản Google của ${GTD.ho_so.ten}`
    : 'tài khoản Google của bạn';
  return await hoiOk(
    `🔑 Cho phép LUU DINH HUNG tạo khóa AI Gemini miễn phí bằng ${ten}?\n\n• Khóa là của bạn, dùng hạn mức miễn phí của bạn, LDH không thu tiền.\n• App mở trang Google AI Studio, bấm Tạo khóa rồi lưu vào app. AI sẽ xem được hình và nghe được lời nói trong video.\n• Nếu Google bắt đăng nhập, đồng ý điều khoản hay chọn quốc gia: bạn tự bấm trong cửa sổ đó.\n\nBấm OK = Đồng ý · Hủy = Để sau`,
  );
}
async function ketNoiGemini() {
  if (!(await hoiGemini())) {
    await goi('ai/gemini-tu-dong', { tra_loi: 'de-sau' }).catch(() => {});
    $('#hoi-gemini')?.remove();
    return;
  }
  try {
    await goi('ai/gemini-tu-dong', { dong_y: true });
    thongBao('🔑 Đang mở Google AI Studio để tạo khóa Gemini miễn phí…');
    $('#hoi-gemini')?.remove();
    napNguonAi();
  } catch (e) {
    thongBao(e.message, true);
  }
}
// Lúc mở app: chưa có khóa AI nào thì hỏi 1 lần trên trang chủ (bấm Để sau thì 7 ngày sau mới hỏi lại)
function veHoiGemini() {
  const co = $('#hoi-gemini');
  if (!GTD?.hoi || ['dang', 'cho-khach', 'xong'].includes(GTD.ket_noi?.tt)) {
    co?.remove();
    return;
  }
  if (co) return;
  const d = document.createElement('div');
  d.id = 'hoi-gemini';
  d.className = 'hoi-gemini';
  d.innerHTML = `<div><b>🔑 Bật AI xem và nghe video miễn phí</b><small>Máy này chưa có khóa AI. LUU DINH HUNG có thể tạo khóa Gemini miễn phí bằng ${GTD.ho_so?.co_san ? 'tài khoản Google của ' + esc(GTD.ho_so.ten) : 'tài khoản Google của bạn'}: khóa của bạn, LDH không thu tiền.</small></div><button type="button" class="nut chinh nho" data-gtd="ok">Đồng ý</button><button type="button" class="nut nho" data-gtd="sau">Để sau</button>`;
  $('#tab-trang-chu')?.prepend(d);
  d.addEventListener('click', async (e) => {
    const v = e.target.closest('[data-gtd]')?.dataset.gtd;
    if (v === 'sau') {
      await goi('ai/gemini-tu-dong', { tra_loi: 'de-sau' }).catch(() => {});
      d.remove();
    }
    if (v === 'ok') {
      try {
        await goi('ai/gemini-tu-dong', { dong_y: true });
        thongBao('🔑 Đang mở Google AI Studio để tạo khóa Gemini miễn phí…');
        d.remove();
        napNguonAi();
      } catch (er) {
        thongBao(er.message, true);
      }
    }
  });
}
$('#n-gemini-tu-dong')?.addEventListener('click', ketNoiGemini);
setTimeout(napNguonAi, 1500);

function veAiSanCo(c) {
  const ds = c.ai_san_co || [];
  $('#ai-san-co').innerHTML =
    c.ai.che_do === 'mau'
      ? 'Đang tắt AI: nội dung chỉ là mẫu từ tên file và ghi chú.'
      : ds.length
        ? `Sẽ dùng${ds.length > 1 ? ' theo thứ tự' : ''}: <b>${ds.map((x) => esc(c.ten_ai[x] || x)).join(' → ')}</b>`
        : '<span style="color:var(--do)">Chưa có AI nào: nhập 1 khóa miễn phí bên dưới, hoặc mở Claude Desktop và đăng nhập.</span>';
}
async function napCaiDat() {
  try {
    const [{ cai_dat: c }, tb] = await Promise.all([goi('cai-dat'), goi('thiet-bi')]);
    CD = c;
    $('#ai-che-do').value = c.ai.che_do;
    $('#ai-khoa').value = c.ai.khoa_api;
    $('#ai-model').value = c.ai.model || '';
    for (const [k, o] of Object.entries(AI_KHOA)) $(o).value = c.ai.khoa?.[k] || '';
    for (const [k, o] of Object.entries(AI_MODEL)) $(o).value = c.ai.model_rieng?.[k] || '';
    $('#ai-ollama-goc').value = c.ai.ollama_goc || '';
    $('#ai-tc-goc').value = c.ai.tuy_chon_goc || '';
    veAiSanCo(c);
    $('#nghe-giong').checked = c.nghe_giong.bat;
    veNtMacDinh(c.nen_tang_mac_dinh);
    $('#sau-ai').value = c.sau_ai;
    $('#tt-che-do').value = c.tiktok.che_do;
    $('#tt-quyen').value = c.tiktok.quyen_rieng_tu;
    $('#fb-kieu').value = c.facebook.kieu;
    $('#yt-quyen').value = c.youtube.quyen_rieng_tu;
    $('#thu-muc').value = c.thu_muc_luu;
    $('#ten-may').value = c.ten_may;
    veGoiYTenMay($('#ten-may-goi-y'), $('#ten-may'));
    const ds = TT?.ds_ip || [];
    $('#ip-lan').innerHTML =
      `<option value="">Tự động (${esc(TT?.ip || '')})</option>` +
      ds.map((x) => `<option value="${esc(x.ip)}">${esc(x.ip)} · ${esc(x.ten)}</option>`).join('');
    $('#ip-lan').value = c.ip_lan || '';
    const thietBiNhan = $('#gui-den-dt');
    const daChon = thietBiNhan.value;
    thietBiNhan.replaceChildren(...tb.thiet_bi.map((x) => new Option(x.ten, x.id)));
    if (tb.thiet_bi.some((x) => x.id === daChon)) thietBiNhan.value = daChon;
    $('#gui-file-dt').disabled = !tb.thiet_bi.length;
    $('#ds-thiet-bi').innerHTML = tb.thiet_bi.length
      ? tb.thiet_bi
          .map(
            (x) =>
              `<div class="thiet-bi"><span>📱 <b>${esc(x.ten)}</b> <span class="goi-y-nho">· kết nối ${luc(x.tao_luc)} · dùng gần nhất ${luc(x.lan_cuoi)}</span></span><button class="nut nho nguy" data-go-tb="${esc(x.id)}">Gỡ</button></div>`,
          )
          .join('')
      : 'Chưa có điện thoại nào. Quét mã QR ở tab Video để kết nối.';
    veHoSo();
  } catch (e) {
    thongBao(e.message, true);
  }
}
$('#gui-file-dt').addEventListener('click', () => $('#chon-file-dt').click());
$('#chon-file-dt').addEventListener('change', async (e) => {
  const guiDen = $('#gui-den-dt').value;
  const files = [...e.target.files];
  e.target.value = '';
  if (!guiDen || !files.length) return;
  const nut = $('#gui-file-dt');
  const thietBiNhan = $('#gui-den-dt');
  const status = $('#gui-file-dt-trang-thai');
  const errors = [];
  nut.disabled = thietBiNhan.disabled = true;
  try {
    for (const [index, file] of files.entries()) {
      const label = `${index + 1}/${files.length} · ${file.name}`;
      status.textContent = label;
      try {
        await taiLenFile(file, {
          api: API,
          hdr: { 'X-LDH': '1' },
          them: { gui_den: guiDen },
          tienDo: (bytes, total) => {
            status.textContent = `${label} · ${Math.round((bytes / Math.max(1, total)) * 100)}%`;
          },
        });
      } catch (error) {
        errors.push(file.name + ' · ' + error.message);
      }
    }
    status.textContent =
      `Đã gửi ${files.length - errors.length}/${files.length} file. ` +
      (errors.length ? errors.join(' / ') : 'Mở tab Nhận file trên điện thoại.');
  } finally {
    thietBiNhan.disabled = false;
    nut.disabled = !thietBiNhan.value;
  }
});
$('#ds-thiet-bi').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-go-tb]');
  if (!b || !(await hoiOk('Gỡ điện thoại này? Muốn dùng lại phải quét mã QR lại.'))) return;
  await goi(`thiet-bi/${b.dataset.goTb}/go`, {});
  napCaiDat();
});
async function luuCaiDat() {
  const ntChon = Object.fromEntries($$('#nt-mac-dinh input').map((c) => [c.dataset.nt, c.checked]));
  await goi('cai-dat', {
    ai: {
      che_do: $('#ai-che-do').value,
      khoa_api: $('#ai-khoa').value,
      model: $('#ai-model').value.trim() || 'claude-opus-5-5',
      khoa: Object.fromEntries(Object.entries(AI_KHOA).map(([k, o]) => [k, $(o).value])),
      model_rieng: Object.fromEntries(Object.entries(AI_MODEL).map(([k, o]) => [k, $(o).value])),
      ollama_goc: $('#ai-ollama-goc').value,
      tuy_chon_goc: $('#ai-tc-goc').value,
    },
    nghe_giong: { bat: $('#nghe-giong').checked },
    nen_tang_mac_dinh: ntChon,
    sau_ai: $('#sau-ai').value,
    tiktok: {
      che_do: $('#tt-che-do').value,
      quyen_rieng_tu: $('#tt-quyen').value,
    },
    facebook: { kieu: $('#fb-kieu').value },
    youtube: { quyen_rieng_tu: $('#yt-quyen').value },
    thu_muc_luu: $('#thu-muc').value,
    ten_may: $('#ten-may').value,
    ip_lan: $('#ip-lan').value,
  });
  $('#tt-luu').textContent = 'Đã lưu lúc ' + luc(Date.now());
  await napTrangThai();
  await napCaiDat();
}
$('#n-luu-cai-dat').addEventListener('click', async (e) => {
  const nut = e.currentTarget;
  nut.disabled = true;
  try {
    await luuCaiDat();
    if (hoSoDangSua) {
      clearTimeout(henLuuTen);
      await luuHoSo();
    }
    thongBao('Đã lưu cài đặt');
  } catch (er) {
    thongBao(er.message, true);
  } finally {
    nut.disabled = false;
  }
});
$('#n-kiem-ai').addEventListener('click', async (e) => {
  const nut = e.currentTarget;
  nut.disabled = true;
  $('#kq-kiem-ai').innerHTML =
    '<div><span class="cham-quay"></span> Đang lưu và thử từng AI, mỗi AI mất vài giây...</div>';
  try {
    await luuCaiDat();
    const kq = await goi('kiem-tra-ai', {});
    const dong = kq.dong?.length ? kq.dong : [{ ok: kq.ok, chu: kq.thong_bao }];
    $('#kq-kiem-ai').innerHTML = dong
      .map(
        (d) =>
          `<div style="color:${d.ok ? '#067647' : '#b42318'}">${d.ok ? '✓' : '✗'} ${esc(d.chu)}</div>`,
      )
      .join('');
    napTrangThai();
  } catch (er) {
    $('#kq-kiem-ai').innerHTML = `<div style="color:#b42318">${esc(er.message)}</div>`;
  } finally {
    nut.disabled = false;
  }
});
$('#n-mo-thu-muc').addEventListener('click', () =>
  goi('mo-thu-muc-luu', {}).catch((e) => thongBao(e.message, true)),
);
// ---------- Nạp định kỳ ----------
let kyKenh = '';
let dtSuaCu = null;
async function napTrangThai() {
  TT = await goi('trang-thai');
  if (henLuuTen && hoSoDangSua && document.activeElement === $('#hs-ten')) {
    const hs = (TT?.ho_so || []).find((h) => h.id === hoSoDangSua);
    if (hs && $('#hs-ten').value.trim()) hs.ten = $('#hs-ten').value.trim();
  }
  veTrangThai();
  // Điện thoại vừa sửa cài đặt / hồ sơ shop: nạp lại ngay (đang gõ dở trong Cài đặt thì chờ gõ xong)
  if (
    dtSuaCu !== null &&
    TT.dt_sua !== dtSuaCu &&
    !document.activeElement?.closest?.('#tab-cai-dat')
  ) {
    napCaiDat();
    if (tabDangMo === 'cai-dat') veHoSo(true);
    thongBao(`📱 ${TT.dt_sua_ten || 'Điện thoại'} vừa sửa cài đặt: máy tính đã cập nhật`);
    dtSuaCu = TT.dt_sua;
  } else if (dtSuaCu === null) dtSuaCu = TT.dt_sua;
  soatDangNhapMoi();
  // Kênh vừa đăng nhập / kết nối / đổi trạng thái: vẽ lại danh sách kênh + thẻ video ngay, không cần F5
  const ky = JSON.stringify(
    (TT?.ho_so || []).map((h) =>
      (h.kenh || []).map((k) => [
        k.id,
        k.ket_noi,
        k.ten_tk,
        k.cach,
        k.dang_nhap_web?.dang,
        k.dang_nhap_web?.loi,
        k.dang_nhap_web?.thong_bao,
        k.dang_nhap_web?.buoc,
        k.dang_nhap_web?.goi_y_lau,
        k.dang_nhap_web?.khong_cua_so,
        k.dich_loi,
        (k.dich_ds || []).length,
        k.tai_khoan,
        k.ten_dang_nhap,
      ]),
    ),
  );
  if (kyKenh && ky !== kyKenh) {
    if (tabDangMo === 'cai-dat') veHoSo(false);
    veDanhSach();
  }
  kyKenh = ky;
}
// Kênh vừa chuyển từ chưa nối sang đã đăng nhập / đã kết nối: hiện bảng "Đăng nhập thành công" giữa màn hình vài giây (lần tải đầu chỉ ghi nhận)
const KN_CU = new Map();
let knLanDau = true;
function soatDangNhapMoi() {
  for (const h of TT?.ho_so || []) {
    for (const k of h.kenh || []) {
      const cu = KN_CU.get(k.id);
      KN_CU.set(k.id, !!k.ket_noi);
      if (!knLanDau && k.ket_noi && cu === false) bangDangNhapOk(k, h);
    }
  }
  knLanDau = false;
}
function bangDangNhapOk(k, h) {
  const x = NT.find((n) => n.id === k.nt) || { ten: k.nt, chu: '' };
  if (!document.getElementById('dn-ok-css')) {
    const s = document.createElement('style');
    s.id = 'dn-ok-css';
    s.textContent = `.dn-ok-nen{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(15,23,42,.35);animation:dnOkHien .2s ease-out}
.dn-ok{background:#fff;border-radius:18px;padding:26px 34px;min-width:300px;max-width:min(460px,90vw);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.25);animation:dnOkNay .35s cubic-bezier(.2,1.4,.4,1)}
.dn-ok .dn-ok-dau{width:64px;height:64px;margin:0 auto 12px;border-radius:50%;background:#16a34a;color:#fff;font-size:36px;line-height:64px;font-weight:800}
.dn-ok h3{margin:0 0 6px;font-size:20px;color:#0f172a}
.dn-ok p{margin:4px 0 0;color:#475569;font-size:14px;overflow-wrap:anywhere}
.dn-ok p b{color:#0f172a}
.dn-ok-nen.tat{opacity:0;transition:opacity .3s}
@keyframes dnOkHien{from{opacity:0}to{opacity:1}}
@keyframes dnOkNay{from{transform:scale(.7);opacity:0}to{transform:scale(1);opacity:1}}`;
    document.head.appendChild(s);
  }
  document.querySelector('.dn-ok-nen')?.remove();
  const nen = document.createElement('div');
  nen.className = 'dn-ok-nen';
  nen.innerHTML = `<div class="dn-ok" role="alert"><div class="dn-ok-dau">✓</div><h3>Đăng nhập thành công</h3><p><span class="bt ${esc(k.nt)}" style="width:18px;height:18px;border-radius:50%;display:inline-grid;place-items:center;color:#fff;font-size:10px;vertical-align:-3px">${x.chu}</span> <b>${esc(x.ten)}</b>${k.tai_khoan ? `: ${esc(k.tai_khoan)}` : ''}</p><p>Hồ sơ "${esc(h.ten)}": kênh đã sẵn sàng để đăng video</p></div>`;
  const tat = () => {
    nen.classList.add('tat');
    setTimeout(() => nen.remove(), 300);
  };
  nen.addEventListener('click', tat);
  document.body.appendChild(nen);
  setTimeout(tat, 3500);
}
// Kênh vừa chuyển sang "Đã đăng" thì báo "Đã đăng xong thưa ngài!" (lần tải đầu chỉ ghi nhận, không báo)
const DA_BAO = new Set();
let daNapLanDau = false;
const ID_DA_THAY = new Set();
const DA_BAO_CHUYEN = new Set();
let henBaoNhan = null;
const gomNhan = [];
// Gộp các file vừa nhận xong trong 4 giây thành 1 thông báo "📥 Đã nhận N file · Mở thư mục"
function baoNhanFile(ds) {
  gomNhan.push(...ds);
  clearTimeout(henBaoNhan);
  henBaoNhan = setTimeout(() => {
    const n = gomNhan.length;
    const dau = gomNhan[0];
    gomNhan.length = 0;
    let el = $('#bao-nhan-file');
    if (!el) {
      el = document.createElement('div');
      el.id = 'bao-nhan-file';
      el.className = 'bao-nhan-file';
      document.body.append(el);
    }
    el.innerHTML = `<span>✅ Máy tính đã nhận xong ${n} file từ ${esc(dau.ten_thiet_bi || 'điện thoại')}</span><button type="button" class="nut nho chinh" data-bnf-mo>📂 Mở thư mục vừa nhận</button><button type="button" class="nut nho" data-bnf-xem>Xem</button><button type="button" class="bnf-dong" data-bnf-dong aria-label="Đóng">✕</button>`;
    el.dataset.id = dau.id;
    el.classList.add('hien');
    clearTimeout(el.hen);
    el.hen = setTimeout(() => el.classList.remove('hien'), 90000);
  }, 1500);
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('#bao-nhan-file');
  if (!el) return;
  if (e.target.closest('[data-bnf-mo]'))
    goi(`viec/${el.dataset.id}/mo-thu-muc`, {}).catch((er) => thongBao(er.message, true));
  if (e.target.closest('[data-bnf-xem]')) {
    moTab('video');
    $('#loc button[data-loc="nhan-file"]')?.click();
  }
  el.classList.remove('hien');
});
async function napViec() {
  DS = (await goi('viec')).viec;
  const moi = DS.filter((j) => !ID_DA_THAY.has(j.id));
  for (const j of DS) ID_DA_THAY.add(j.id);
  // Video mới từ mọi nguồn (điện thoại, kéo thả, Chọn video): tự sang tab Video xem AI đọc. Nhiều file 1 lượt: chuyển 1 lần, theo file đầu
  const tuDt = daNapLanDau
    ? moi.filter((j) => (j.loai || 'video') === 'video' && !j.chi_chuyen)
    : [];
  if (tuDt.length) setTimeout(() => nhanTuDt(tuDt), 0);
  const xongChuyen = DS.filter(
    (j) => j.chi_chuyen && !j.gui_den && j.trang_thai === 'da-luu' && !DA_BAO_CHUYEN.has(j.id),
  );
  for (const j of xongChuyen) DA_BAO_CHUYEN.add(j.id);
  if (daNapLanDau && xongChuyen.length) baoNhanFile(xongChuyen);
  for (const j of DS) {
    for (const [kid, d] of Object.entries(j.dang || {})) {
      const khoa = `${j.id}|${kid}|${d.luc || ''}`;
      if (d.trang_thai !== 'xong' || DA_BAO.has(khoa)) continue;
      DA_BAO.add(khoa);
      if (daNapLanDau) {
        thongBao(
          `✅ Đã đăng xong thưa ngài! ${{ tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook', shopee: 'Shopee' }[ntCua(kid)] || ''}: ${j.ten || ''}`,
        );
      }
    }
  }
  daNapLanDau = true;
  veDanhSach();
  veNhanFile();
}
function nhanTuDt(ds) {
  const a = document.activeElement;
  const dangGo =
    a &&
    (a.matches?.(
      'input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable="true"]',
    ) ||
      a.closest?.('.vung-soan, .hop-thoai, dialog'));
  const dau = ds[0];
  const chu =
    dau.nguon === 'dien-thoai'
      ? `📲 Đã nhận ${ds.length > 1 ? ds.length + ' video' : dau.ten} từ ${dau.ten_thiet_bi || 'điện thoại'}`
      : `📥 Đã nhận ${ds.length > 1 ? ds.length + ' video' : dau.ten}`;
  const xem = () => {
    // Video ở hồ sơ khác hồ sơ đang lọc: bật Mọi hồ sơ để thấy thẻ
    if (locHoSo === 'nay' && dau.ho_so && dau.ho_so !== TT?.ho_so_chon)
      $('#loc-hs button[data-hs="tat"]')?.click();
    moViec(dau.id);
  };
  // Đang gõ dở / đang mở hộp thoại / đang ở tab Video rồi: không giật tab, chỉ báo nhỏ (bấm báo để xem)
  if (dangGo || document.querySelector('dialog[open], .lop-phu:not([hidden]), .hop-hoi-nen')) {
    thongBao(chu + ' · Xem AI đọc →');
    const el = $('.thong-bao-noi');
    if (el) {
      el.style.cursor = 'pointer';
      el.onclick = () => {
        el.onclick = null;
        el.style.cursor = '';
        xem();
      };
    }
    return;
  }
  thongBao(chu + ' · AI đang đọc video');
  xem();
}
let demLoi = 0;
async function vong() {
  try {
    await Promise.all([
      napTrangThai(),
      napViec(),
      tabDangMo === 'lich' && LICH ? napLich(false) : null,
    ]);
    if (tabDangMo === 'trang-chu') veTrangChu(false);
    demLoi = 0;
  } catch {
    demLoi++;
    if (demLoi === 3)
      thongBao('Mất kết nối với phần mềm: kiểm tra LUU DINH HUNG còn chạy không', true);
  }
  setTimeout(
    vong,
    document.hidden ? 6000 : (DS || []).some((j) => j.trang_thai === 'dang-tai') ? 1000 : 2000,
  );
}
let daKetNoi = TT?.so_thiet_bi;
setInterval(() => {
  if (TT && daKetNoi !== undefined && TT.so_thiet_bi > daKetNoi)
    thongBao('📱 Điện thoại mới đã kết nối');
  if (TT) daKetNoi = TT.so_thiet_bi;
}, 2000);
vong().then(() => moTab(location.hash.slice(1) || 'trang-chu'));
window.addEventListener('hashchange', () => moTab(location.hash.slice(1) || 'trang-chu'));

// Link video đã đăng của kênh đăng qua trình duyệt riêng: mở ngay trong trình duyệt đó (đã đăng nhập sẵn), không mở trình duyệt khác
document.addEventListener('click', async (e) => {
  const xem = e.target.closest('[data-xem-cb]');
  if (xem) {
    try {
      await goi(`kenh/${xem.dataset.xemCb}/xem-dang`, {});
    } catch (er) {
      thongBao(er.message, true);
    }
    return;
  }
  const a = e.target.closest('a[data-mo-cb]');
  if (!a) return;
  e.preventDefault();
  try {
    await goi(`kenh/${a.dataset.moCb}/mo-link`, { url: a.href });
    thongBao('Đã mở video trong cửa sổ đã đăng nhập của kênh');
  } catch (er) {
    thongBao(er.message, true);
  }
});
// ---------- Viên nền tảng đang đăng / lỗi: menu + ✕ hủy + ⟳ đăng lại + ✕ Hủy tất cả + 🎛 Trung tâm chỉ huy ----------
const moChiHuy = () => goi('chi-huy/mo', {}).catch((er) => thongBao(er.message, true));
async function huyNt(id, kid, ten) {
  if (
    !(await hoiOk(
      `Hủy đăng video này lên ${ten}?\n\nPhần mềm dừng ngay và đóng cửa sổ đăng của ${ten}. Muốn đăng lại thì bấm ⟳ cạnh viên.`,
    ))
  )
    return;
  try {
    await goi(`viec/${id}/huy-dang`, { kenh: kid });
    thongBao(`Đã hủy đăng ${ten}`);
    napViec();
  } catch (er) {
    thongBao(er.message, true);
  }
}
async function dangTayNt(id, kid, ten) {
  const link = await hoiNhap(
    `Đánh dấu đã đăng tay lên ${ten}.\n\nDán link video vừa đăng (không bắt buộc, để trống cũng được):`,
    '',
  );
  if (link === null) return;
  try {
    await goi(`viec/${id}/da-dang-tay`, { kenh: kid, link: link.trim() });
    thongBao(`Đã đánh dấu ${ten}: đã đăng`);
    napViec();
  } catch (er) {
    thongBao(er.message, true);
  }
}
async function dangLaiNt(id, kid, ten) {
  try {
    await dangCoKiem(goi, `viec/${id}/dang`, { chon: [kid] });
    thongBao(`Đã xếp đăng lại lên ${ten}`);
    napViec();
  } catch (er) {
    thongBao(er.message, true);
  }
}
// Tìm link đúng video vừa đăng trên trang của kênh rồi mở
function timLinkNt(id, kid, ten, nut) {
  thongBao(`Đang mở trang video của ${ten}…`);
  return goi(`viec/${id}/tim-link`, { kenh: kid, hien: true })
    .then(() => thongBao(`Đã thấy video trên ${ten}, đã gắn link vào viên Đã đăng`)) // cửa sổ kênh đã tự mở đúng video
    .catch((er) => thongBao(er.message))
    .finally(() => napViec());
}
// Ảnh chụp cửa sổ đăng lúc lỗi: hiện to giữa màn hình, bấm ra ngoài / Esc để đóng
function xemAnhLoi(id, kid, ten) {
  $('#anh-loi-hop')?.remove();
  const h = document.createElement('div');
  h.id = 'anh-loi-hop';
  h.style.cssText =
    'position:fixed;inset:0;z-index:200;background:rgba(8,10,20,.82);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;cursor:zoom-out';
  h.innerHTML = `<div style="color:#fff;font-weight:600">${esc(ten)}: ảnh chụp cửa sổ đăng lúc lỗi</div><img src="${API}viec/${encodeURIComponent(id)}/anh-loi?kenh=${encodeURIComponent(kid)}&v=${Date.now()}" alt="" style="max-width:96vw;max-height:84vh;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.5);background:#fff" onerror="this.replaceWith(Object.assign(document.createElement('div'),{textContent:'Không còn ảnh lúc lỗi',style:'color:#fff'}))"><div style="color:#cbd5e1;font-size:13px">Bấm ra ngoài hoặc Esc để đóng</div>`;
  const dong = () => {
    h.remove();
    removeEventListener('keydown', phim);
  };
  const phim = (e) => {
    if (e.key === 'Escape') dong();
  };
  h.addEventListener('click', dong);
  addEventListener('keydown', phim);
  document.body.append(h);
}
function dongMenuNt() {
  $('#menu-nt')?.remove();
}
function moMenuNt(vien) {
  const { menuNt: id, kenh: kid, ten, tt, cach, link, anh } = vien.dataset;
  const khoa = id + '|' + kid;
  const cu = $('#menu-nt');
  dongMenuNt();
  if (cu?.dataset.khoa === khoa) return; // bấm lại viên đang mở menu: đóng
  const dangChay = tt === 'dang' || tt === 'cho';
  const m = document.createElement('div');
  m.id = 'menu-nt';
  m.className = 'menu-nt';
  m.dataset.khoa = khoa;
  if (tt === 'xong')
    m.innerHTML =
      `<div class="menu-nt-dau">${esc(ten)} · Đã đăng</div>` +
      (link ? '<button type="button" data-m="mo">↗ Mở video đã đăng</button>' : '') +
      (link ? '' : '<button type="button" data-m="tim">📺 Mở trang video của kênh</button>') +
      '<button type="button" data-m="lai-xong" class="nguy">⟳ Đăng lại (chỉ khi trên nền tảng không thấy video)</button>';
  else
    m.innerHTML =
      `<div class="menu-nt-dau">${esc(ten)}</div>` +
      (tt === 'dang' || tt === 'loi'
        ? `<button type="button" data-m="xem-loi">👁 ${tt === 'loi' ? 'Mở trang lúc lỗi (xem tận mắt)' : 'Mở trang đang đăng'}</button>`
        : '') +
      (tt === 'loi' && anh
        ? '<button type="button" data-m="anh-loi">🖼 Xem ảnh chụp lúc lỗi</button>'
        : '') +
      (tt === 'cho'
        ? '<button type="button" data-m="ngay">▶ Đăng ngay (hủy lượt đang kẹt, chạy video này)</button>'
        : '') +
      '<button type="button" data-m="chi-huy">🎛 Mở Trung tâm chỉ huy</button>' +
      '<button type="button" data-m="tay" class="xanh">✓ Đã hoàn thành (tôi đã đăng tay)</button>' +
      (dangChay
        ? '<button type="button" data-m="huy" class="nguy">✕ Hủy đăng</button>'
        : '<button type="button" data-m="lai">⟳ Đăng lại</button>');
  document.body.append(m);
  const r = vien.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px';
  m.style.top =
    (r.bottom + m.offsetHeight + 8 > innerHeight
      ? Math.max(8, r.top - m.offsetHeight - 6)
      : r.bottom + 6) + 'px';
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-m]');
    if (!b) return;
    dongMenuNt();
    if (b.dataset.m === 'cua-so')
      goi(`kenh/${kid}/xem-dang`, {}).catch((er) => thongBao(er.message, true));
    else if (b.dataset.m === 'xem-loi')
      goi(`viec/${id}/xem-loi`, { kenh: kid })
        .then((r) =>
          thongBao(
            r.mo_lai
              ? `Cửa sổ cũ đã đóng: đã mở lại trang đăng ${ten}${anh ? ' (bấm "Xem ảnh chụp lúc lỗi" để xem lúc lỗi)' : ''}`
              : `Đã đưa cửa sổ ${ten} lên trước`,
          ),
        )
        .catch((er) => thongBao(er.message, true));
    else if (b.dataset.m === 'anh-loi') xemAnhLoi(id, kid, ten);
    else if (b.dataset.m === 'ngay') {
      if (
        !(await hoiOk(
          `Đăng ngay video này lên ${ten}?\n\nLượt đang chiếm ${ten} (thường là lượt bị kẹt) sẽ bị hủy, video này chạy liền.`,
        ))
      )
        return;
      goi(`viec/${id}/dang-ngay`, { kenh: kid })
        .then(() => {
          thongBao(`Đang đăng lên ${ten}`);
          napViec();
        })
        .catch((er) => thongBao(er.message, true));
    } else if (b.dataset.m === 'chi-huy') moChiHuy();
    else if (b.dataset.m === 'tay') dangTayNt(id, kid, ten);
    else if (b.dataset.m === 'huy') huyNt(id, kid, ten);
    else if (b.dataset.m === 'lai') dangLaiNt(id, kid, ten);
    else if (b.dataset.m === 'mo')
      goi(`kenh/${kid}/mo-link`, { url: link }).catch(() => window.open(link, '_blank'));
    else if (b.dataset.m === 'tim') timLinkNt(id, kid, ten);
    else if (b.dataset.m === 'lai-xong') {
      if (
        !(await hoiOk(
          `Đăng lại video này lên ${ten}?\n\nPhần mềm đang ghi là ĐÃ ĐĂNG. Chỉ đăng lại khi đã mở ${ten} kiểm tra mà KHÔNG thấy video (tránh đăng trùng).`,
        ))
      )
        return;
      goi(`viec/${id}/dang-lai`, { kenh: kid })
        .then(() => dangLaiNt(id, kid, ten))
        .catch((er) => thongBao(er.message, true));
    }
  });
}
document.addEventListener(
  'click',
  async (e) => {
    if (!e.target.closest('#menu-nt') && !e.target.closest('[data-menu-nt]')) dongMenuNt();
    const vien = e.target.closest('[data-menu-nt]');
    if (vien) {
      e.preventDefault();
      e.stopPropagation();
      moMenuNt(vien);
      return;
    }
    const h = e.target.closest('[data-huy-nt]');
    if (h) {
      e.preventDefault();
      e.stopPropagation();
      huyNt(h.dataset.huyNt, h.dataset.kenh, h.dataset.ten);
      return;
    }
    const l = e.target.closest('[data-dang-nt]');
    if (l) {
      e.preventDefault();
      e.stopPropagation();
      dangLaiNt(l.dataset.dangNt, l.dataset.kenh, l.dataset.ten);
      return;
    }
    const a = e.target.closest('[data-huy-tat-ca]');
    if (a) {
      e.preventDefault();
      e.stopPropagation();
      if (
        !(await hoiOk(
          'Hủy mọi kênh còn đang đăng của video này?\n\nPhần mềm dừng ngay và đóng các cửa sổ đăng. Kênh đã đăng xong giữ nguyên.',
        ))
      )
        return;
      goi(`viec/${a.dataset.huyTatCa}/huy-tat-ca`, {})
        .then(() => {
          thongBao('Đã hủy các kênh đang đăng');
          napViec();
        })
        .catch((er) => thongBao(er.message, true));
      return;
    }
    if (e.target.closest('[data-chi-huy]')) {
      e.preventDefault();
      e.stopPropagation();
      moChiHuy();
      return;
    }
    // "Đã đăng · tìm link": tìm link đúng video vừa đăng trên trang của kênh rồi mở luôn
    const tl = e.target.closest('[data-tim-link]');
    if (tl) {
      e.preventDefault();
      e.stopPropagation();
      if (tl.dataset.dang) return;
      tl.dataset.dang = '1';
      timLinkNt(tl.dataset.timLink, tl.dataset.kenh, tl.dataset.ten).finally(() => {
        delete tl.dataset.dang;
      });
    }
  },
  true,
);
window.addEventListener('scroll', dongMenuNt, { passive: true, capture: true });

// "Chưa lên? Đăng lại": nền tảng không có video dù phần mềm báo đã đăng
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-dang-lai]');
  if (!b) return;
  e.preventDefault();
  if (
    !(await hoiOk(
      `Bỏ trạng thái "Đã đăng" của ${b.dataset.ten} để đăng lại video này?\n\nChỉ bấm khi đã kiểm tra trên ${b.dataset.ten} mà KHÔNG thấy video (tránh đăng trùng).`,
    ))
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
// Bấm logo: về trang chủ (tab Video, lên đầu trang)
$('#ve-trang-chu')?.addEventListener('click', () => {
  moTab('trang-chu');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// ---------- Báo lỗi / Góp ý (gửi về LDH, dùng chung trang quản trị với LDH STUDIO, LDH INBOX) ----------
function moGopY(loaiDau = 'loi', chuDau = '') {
  let hop = $('#hop-gop-y');
  if (!hop) {
    hop = document.createElement('div');
    hop.id = 'hop-gop-y';
    document.body.append(hop);
  }
  hop.innerHTML = `<div class="gy-khung" role="dialog" aria-label="Báo lỗi / Góp ý">
    <div class="gy-dau"><b>💬 Báo lỗi / Góp ý cho LDH</b><button data-gy-dong title="Đóng">✕</button></div>
    <p class="goi-y-nho">Báo lỗi, xin thêm tính năng hay khen chê đều được. LDH đọc hết và trả lời qua số liên hệ của anh/chị.</p>
    <div class="gy-loai">${[
      ['loi', '🐞 Báo lỗi'],
      ['y_tuong', '💡 Ý tưởng'],
      ['khen', '❤ Khen'],
      ['khac', '💬 Khác'],
    ]
      .map(
        ([v, c]) =>
          `<label><input type="radio" name="gy-loai" value="${v}" ${v === loaiDau ? 'checked' : ''}><span>${c}</span></label>`,
      )
      .join('')}</div>
    <textarea class="o-nhap" id="gy-nd" rows="5" placeholder="Mô tả lỗi: đang làm gì, bấm nút nào, thấy báo gì… (hoặc ý tưởng của anh/chị)">${esc(chuDau)}</textarea>
    <div class="gy-hang">
      <input class="o-nhap" id="gy-lh" placeholder="Số điện thoại / Zalo để LDH liên hệ" value="">
      <label class="nut nho gy-anh"><input type="file" id="gy-file" accept="image/*" hidden>📷 Đính kèm ảnh</label>
    </div>
    <div class="gy-xem" id="gy-xem" hidden></div>
    <label class="gy-kem"><input type="checkbox" id="gy-kem" checked> Tự gửi kèm thông tin máy + 5 lỗi đăng gần nhất (giúp LDH sửa nhanh)</label>
    <div class="gy-nut"><button class="nut" data-gy-dong>Hủy</button><button class="nut chinh" id="gy-gui">Gửi cho LDH</button></div>
  </div>`;
  hop.hidden = false;
  let anh = '';
  const datAnh = async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    anh = await nenAnh(file);
    $('#gy-xem').hidden = false;
    $('#gy-xem').innerHTML =
      `<img src="${anh}" alt=""><button class="nut nho" id="gy-bo-anh">Bỏ ảnh</button>`;
    $('#gy-bo-anh').onclick = () => {
      anh = '';
      $('#gy-xem').hidden = true;
    };
  };
  $('#gy-file').onchange = (e) => datAnh(e.target.files[0]);
  hop.onpaste = (e) => {
    const f = [...(e.clipboardData?.files || [])][0];
    if (f) datAnh(f);
  };
  hop.onclick = (e) => {
    if (e.target === hop || e.target.closest('[data-gy-dong]')) hop.hidden = true;
  };
  $('#gy-nd').focus();
  $('#gy-gui').onclick = async () => {
    const b = $('#gy-gui');
    b.disabled = true;
    b.textContent = 'Đang gửi…';
    try {
      const kem = $('#gy-kem').checked ? loiGanDay() : '';
      const kq = await goi('gop-y', {
        loai: hop.querySelector('[name=gy-loai]:checked')?.value || 'khac',
        noi_dung: $('#gy-nd').value,
        lien_he: $('#gy-lh').value,
        anh,
        kem,
      });
      hop.hidden = true;
      thongBao(
        kq.local
          ? 'Đã lưu góp ý trên máy'
          : kq.cho
            ? 'Góp ý đã được lưu để gửi sau'
            : 'Đã gửi góp ý',
      );
    } catch (er) {
      thongBao(er.message, true);
      b.disabled = false;
      b.textContent = 'Gửi cho LDH';
    }
  };
}
// Ảnh dán / chọn: thu về JPEG rộng tối đa 1600 cho nhẹ (dưới ~1,5 MB)
function nenAnh(file) {
  return new Promise((ok, hong) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let q = 0.85;
      let d = c.toDataURL('image/jpeg', q);
      while (d.length > 1_500_000 && q > 0.3) d = c.toDataURL('image/jpeg', (q -= 0.15));
      URL.revokeObjectURL(img.src);
      ok(d);
    };
    img.onerror = hong;
    img.src = URL.createObjectURL(file);
  });
}
function loiGanDay() {
  const ds = [];
  for (const j of DS || []) {
    for (const [kid, d] of Object.entries(j.dang || {}))
      if (d?.trang_thai === 'loi' && !d.chua_dn)
        ds.push({
          luc: d.luc || 0,
          chu: `${kid}: ${d.loi || ''} (video: ${j.ten || j.ten_goc || j.id})`,
        });
    if (j.trang_thai === 'loi' && j.loi) ds.push({ luc: j.luc || 0, chu: 'Xử lý video: ' + j.loi });
  }
  const s = ds
    .sort((a, b) => b.luc - a.luc)
    .slice(0, 5)
    .map((x) => (x.luc ? new Date(x.luc).toLocaleString('vi-VN') + ' · ' : '') + x.chu);
  return [
    `Màn hình ${screen.width}x${screen.height}, cửa sổ ${innerWidth}x${innerHeight}`,
    `Hồ sơ: ${TT?.ho_so_chon || ''}`,
    ...s,
  ].join('\n');
}
window.__coGopY = true;
$('#n-gop-y')?.addEventListener('click', () => moGopY());
// Thông báo lỗi đỏ: kèm nút "Báo lỗi này cho LDH" (điền sẵn nội dung lỗi)
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-bao-loi]');
  if (b) moGopY('loi', 'Lỗi gặp phải: ' + b.dataset.baoLoi + '\n\nLúc đó tôi đang: ');
});

// ================= TRANG CHỦ: kéo thả để bắt đầu + số liệu shop, kênh + AI đề xuất =================
const TEN_NT_TC = {
  tiktok: 'TikTok',
  facebook: 'Facebook',
  youtube: 'YouTube',
  shopee: 'Shopee',
};
let lichTcLuc = 0;
let meoSo = Math.floor(Math.random() * 100);
const MEO = [
  [
    '3 giây đầu quyết định tất cả',
    'Mở video bằng câu hỏi, con số hoặc kết quả trước. AI đã viết sẵn hook: đọc nó ngay giây đầu.',
  ],
  [
    'Đăng đều mỗi ngày',
    '1 đến 2 video mỗi ngày, cùng khung giờ vàng. Thuật toán thích kênh đều đặn hơn kênh đăng dồn.',
  ],
  [
    'Video 15 đến 45 giây dễ lên xu hướng',
    'Video ngắn được xem hết nhiều hơn. Tỉ lệ xem hết cao thì nền tảng đẩy tiếp.',
  ],
  [
    'Ảnh bìa chữ to, 3 đến 5 chữ',
    'Người xem lướt rất nhanh. Chữ to, màu nổi, có con số: LUU DINH HUNG đã làm sẵn 3 mẫu bìa để anh/chị chọn.',
  ],
  [
    'Hashtag: 3 đến 5 cái là đủ',
    '1 tag ngành rộng, 2 tag sản phẩm, 1 đến 2 tag ngách. Quá nhiều tag dễ bị coi là spam.',
  ],
  [
    'Trả lời bình luận trong giờ đầu',
    'Bình luận được trả lời sớm kéo người xem quay lại, video được đẩy thêm lượt mới.',
  ],
  [
    'Xem đối thủ trước khi quay',
    'Bấm "Xem 10 video viral cùng ngành": học góc quay, câu mở đầu của video đang lên xu hướng.',
  ],
  [
    'Một video, ba nền tảng',
    'Cùng 1 video đăng TikTok, Facebook Reels, YouTube Shorts: gấp 3 cơ hội ra đơn mà không tốn thêm công.',
  ],
  [
    'Kêu gọi hành động rõ ràng',
    'Cuối video nói 1 câu: "Bấm giỏ hàng", "Nhắn tin để được tư vấn". Không nói thì khách không làm.',
  ],
  [
    'Âm thanh đang hot',
    'Dùng nhạc nền đang thịnh hành trên nền tảng giúp video dễ được đề xuất hơn.',
  ],
];
const ngayKhoa = (ms) => {
  const d = new Date(ms);
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
};
function jobCuaHs(hs) {
  const goc = TT?.ho_so?.[0]?.id;
  return (DS || []).filter((j) => (j.ho_so || goc) === hs?.id);
}
function soLieuTc(hs) {
  const ds = jobCuaHs(hs);
  const dang = [];
  let cho = 0,
    hen = 0,
    loi = 0,
    xuLy = 0;
  for (const j of ds) {
    if (DANG_XU_LY.includes(j.trang_thai) && j.trang_thai !== 'dang-tai') xuLy++;
    if (j.trang_thai === 'loi') loi++;
    if (laChoDangLoat(j)) cho++;
    for (const [kid, d] of Object.entries(j.dang || {})) {
      if (
        d?.trang_thai === 'hen' ||
        (d?.trang_thai === 'xong' && d.hen_tren_nt && d.hen_luc > Date.now())
      )
        hen++;
      else if (d?.trang_thai === 'xong')
        dang.push({ j, kid, nt: ntCua(kid), d, luc: d.luc || j.tao_luc });
      else if (d?.trang_thai === 'loi' && !d.chua_dn && !d.lech_kenh) loi++;
    }
  }
  dang.sort((a, b) => b.luc - a.luc);
  const homNay = ngayKhoa(Date.now());
  const hn = dang.filter((x) => ngayKhoa(x.luc) === homNay).length;
  const tuan = dang.filter((x) => x.luc > Date.now() - 7 * 864e5).length;
  // chuỗi ngày liên tục có đăng bài (tính tới hôm nay hoặc hôm qua)
  const coNgay = new Set(dang.map((x) => ngayKhoa(x.luc)));
  let chuoi = 0;
  const d0 = new Date();
  if (!coNgay.has(ngayKhoa(d0))) d0.setDate(d0.getDate() - 1);
  while (coNgay.has(ngayKhoa(d0))) {
    chuoi++;
    d0.setDate(d0.getDate() - 1);
  }
  return { ds, dang, cho, hen, loi, xuLy, hn, tuan, chuoi };
}
function gioVangTiep() {
  const gv = LICH?.gio_vang || {};
  const kenh = hoSoDangChon()?.kenh || [];
  const now = new Date();
  const phutNay = now.getHours() * 60 + now.getMinutes();
  let tot = null;
  for (const k of kenh) {
    for (const g of gv[k.id]?.gio || []) {
      const p = g.phut ?? Number(g.gio.split(':')[0]) * 60 + Number(g.gio.split(':')[1] || 0);
      const cach = p > phutNay ? p - phutNay : p + 1440 - phutNay;
      if (!tot || cach < tot.cach) tot = { cach, gio: g.gio, nt: k.nt, ten: k.ten };
    }
  }
  return tot;
}
function deXuat(hs, s) {
  const out = [];
  const kenh = hs?.kenh || [];
  const DOI = {
    '📡': 'kenh',
    '🔌': 'kenh',
    '🧠': 'nao',
    '⚠️': 'canh',
    '🚀': 'phong',
    '🔥': 'lua',
    '🎯': 'dich',
    '📲': 'tin',
    '📱': 'dt',
    '📉': 'xuong',
    '📅': 'lich',
    '🏆': 'cup',
    '👀': 'mat',
    '✨': 'sao',
  };
  const them = (muc, icon, chu, nut, hanh) =>
    out.push({ muc, icon: ICTC[DOI[icon]] || icon, chu, nut, hanh });
  if (!kenh.length)
    them(
      0,
      '📡',
      'Shop chưa có kênh nào. Thêm TikTok, Facebook, YouTube để AI đăng giúp.',
      'Thêm kênh',
      'cai-dat',
    );
  for (const k of (TT?.kenh_can_dn || []).filter(
    (x) => x.ho_so === hs?.id && kenh.some((y) => y.id === x.id && y.ket_noi),
  ))
    them(
      0,
      '🔌',
      `Kênh <b>${esc(k.ten)}</b>${k.tai_khoan ? ' (' + esc(k.tai_khoan) + ')' : ''}: ${esc(k.ly_do.toLowerCase())}. Đăng nhập lại để video không bị lỗi.`,
      'Đăng nhập lại',
      'cai-dat',
    );
  for (const k of kenh.filter((x) => !x.ket_noi && !hs?.tich?.[x.id]))
    them(
      0,
      '🔌',
      `Kênh <b>${esc(k.ten || TEN_NT_TC[k.nt])}</b> chưa đăng nhập: video sẽ không lên kênh này.`,
      'Đăng nhập',
      'cai-dat',
    );
  if (TT?.ai_dang_dung === 'mau') {
    them(
      0,
      '🧠',
      'Chưa bật AI: nội dung chỉ là mẫu. Nhập khóa AI để AI viết tiêu đề, hook, hashtag.',
      'Bật AI',
      'cai-dat',
    );
  }
  if (s.loi)
    them(
      1,
      '⚠️',
      `Có <b>${s.loi}</b> lượt đăng bị lỗi. Xem lại và bấm Đăng lại.`,
      'Xem lỗi',
      'loc:loi',
    );
  if (s.cho)
    them(
      1,
      '🚀',
      `<b>${s.cho}</b> video đã có nội dung đang chờ đăng. Đăng tự động để AI xếp vào giờ vàng.`,
      'Đăng ngay',
      'loc:cho',
    );
  const gv = gioVangTiep();
  if (!s.hn)
    them(
      2,
      '🔥',
      `Hôm nay shop chưa đăng video nào.${gv ? ` Giờ vàng tiếp theo <b>${gv.gio}</b> (${TEN_NT_TC[gv.nt] || ''}), còn ${gv.cach >= 60 ? Math.floor(gv.cach / 60) + ' giờ ' : ''}${gv.cach % 60} phút.` : ''}`,
      'Gửi video',
      'chon-file',
    );
  if (!hs?.ai?.nganh_hang)
    them(
      2,
      '🎯',
      'Chưa điền ngành hàng, giọng văn của shop. Điền 1 lần để AI viết đúng chất shop hơn.',
      'Điền ngay',
      'cai-dat',
    );

  if (!TT?.so_thiet_bi)
    them(
      3,
      '📱',
      'Quét QR 1 lần là gửi video thẳng từ điện thoại lên máy, không cần cáp.',
      'Mở QR',
      'tab:video',
    );
  const tuanKenh = new Map();
  for (const x of s.dang)
    if (x.luc > Date.now() - 7 * 864e5) tuanKenh.set(x.kid, (tuanKenh.get(x.kid) || 0) + 1);
  if (s.tuan)
    for (const k of kenh.filter((x) => x.ket_noi && !tuanKenh.get(x.id)))
      them(
        3,
        '📉',
        `Kênh <b>${esc(k.ten || TEN_NT_TC[k.nt])}</b> 7 ngày chưa có bài mới trong khi kênh khác vẫn đăng. Tick thêm kênh này khi đăng.`,
        '',
        '',
      );
  if (s.tuan && s.tuan < 7)
    them(
      4,
      '📅',
      `Tuần này mới đăng <b>${s.tuan}</b> lượt. Kênh đăng đều 1 đến 2 video mỗi ngày được thuật toán đẩy mạnh hơn.`,
      'Xem lịch',
      'tab:lich',
    );
  if (s.chuoi >= 2)
    them(4, '🏆', `Chuỗi <b>${s.chuoi} ngày</b> đăng liên tục. Giữ phong độ hôm nay nhé!`, '', '');
  const moiNhat = s.ds.find((j) => j.noi_dung && j.loai === 'video');
  if (moiNhat)
    them(
      4,
      '👀',
      'Xem 10 video viral cùng ngành để lấy ý tưởng quay video tiếp theo.',
      'Xem viral',
      'viral:' + moiNhat.id,
    );

  return out.sort((a, b) => a.muc - b.muc).slice(0, 7);
}
function veBieu7(s) {
  const ngay = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    ngay.push({
      khoa: ngayKhoa(d),
      nhan: i === 0 ? 'Hôm nay' : ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()],
      so: 0,
      nt: {},
    });
  }
  for (const x of s.dang) {
    const n = ngay.find((y) => y.khoa === ngayKhoa(x.luc));
    if (n) {
      n.so++;
      n.nt[x.nt] = (n.nt[x.nt] || 0) + 1;
    }
  }
  const max = Math.max(1, ...ngay.map((n) => n.so));
  $('#tc-tong-tuan').textContent = `Tổng ${s.tuan} lượt`;
  return (
    '<div class="tc-bieu" role="img" aria-label="Số lượt đăng 7 ngày qua: ' +
    ngay.map((n) => n.nhan + ' ' + n.so).join(', ') +
    '">' +
    ngay
      .map((n, i) => {
        const chi = Object.entries(n.nt)
          .map(([k, v]) => `${TEN_NT_TC[k] || k} ${v}`)
          .join(' · ');
        return `<div class="tc-cot-bieu${i === 6 ? ' nay' : ''}" title="${n.nhan}: ${n.so} lượt${chi ? ' (' + chi + ')' : ''}"><em>${n.so || ''}</em><i style="height:${n.so ? Math.max(6, Math.round((n.so / max) * 100)) : 2}%"></i><span>${n.nhan}</span></div>`;
      })
      .join('') +
    '</div>'
  );
}
function veTrangChu(lamMoiLich) {
  if (!TT || $('#tab-trang-chu').hidden) return;
  if (lamMoiLich || Date.now() - lichTcLuc > 60e3) {
    lichTcLuc = Date.now();
    goi('lich')
      .then((l) => {
        LICH = Object.assign(LICH || {}, l);
        veTrangChu(false);
      })
      .catch(() => {});
  }
  const hs = hoSoDangChon();
  const s = soLieuTc(hs);
  const gio = new Date().getHours();
  const loiChao =
    gio < 11
      ? 'Chào buổi sáng'
      : gio < 14
        ? 'Chào buổi trưa'
        : gio < 18
          ? 'Chào buổi chiều'
          : 'Chào buổi tối';
  const gv = gioVangTiep();
  const ai =
    TT.ai_dang_dung === 'mau'
      ? '<span class="tc-xanh">Chế độ nội dung mẫu</span>'
      : `<span class="tc-xanh">● ${esc(tenAi(TT.ten_ai || TT.ai_dang_dung))} đang trực</span>`;
  const kn = (hs?.kenh || []).filter((k) => k.ket_noi).length;
  const canDn = (TT.kenh_can_dn || []).filter((k) => k.ho_so === hs?.id);
  const chuaNoi = (hs?.kenh || []).filter((k) => !k.ket_noi && !canDn.some((x) => x.id === k.id));
  const kenhHong = [
    ...canDn.map((k) => k.ten),
    ...chuaNoi.map((k) => k.ten || TEN_NT_TC[k.nt] || k.nt),
  ];
  const tenMd = !hs?.ten || hs.ten === 'Shop của tôi';
  const conGv = gv
    ? (gv.cach >= 60 ? Math.floor(gv.cach / 60) + ' giờ ' : '') + (gv.cach % 60) + ' phút'
    : '';
  // Hôm nay: số lượt đăng, tổng lượt xem, video tốt nhất (bấm mở đúng video)
  const homNayKhoa = new Date().toDateString();
  const dangHn = s.dang.filter((x) => new Date(x.luc).toDateString() === homNayKhoa);
  const xemHn = dangHn.reduce((a, x) => a + (Number(x.d.xem?.luot) || 0), 0);
  const totHn = dangHn
    .filter((x) => x.d.xem?.luot != null)
    .sort((a, b) => b.d.xem.luot - a.d.xem.luot)[0];
  const dongHn = dangHn.length
    ? `<div class="tc-hom-nay">📊 Hôm nay: <b>${dangHn.length}</b> lượt đăng${xemHn ? ` · <b>${xemHn.toLocaleString('vi-VN')}</b> lượt xem` : ''}${totHn ? ` · Tốt nhất: <a href="#" data-tc-viec="${esc(totHn.j.id)}">${esc(String(tenTc(totHn)).slice(0, 40))}</a> (${Number(totHn.d.xem.luot).toLocaleString('vi-VN')} xem)` : ''}</div>`
    : '';
  // Lần đầu mở app: 3 bước, xong bước nào tích xanh bước đó; xong cả 3 thì tự ẩn hẳn
  const b3 = [!tenMd, (hs?.kenh || []).some((k) => k.ket_noi), (TT.so_thiet_bi || 0) > 0];
  if (b3.every(Boolean) && !localStorage.getItem('ldhHd3')) localStorage.setItem('ldhHd3', 'xong');
  const hd3 = localStorage.getItem('ldhHd3')
    ? ''
    : `<div class="tc-hd3"><div class="tc-hd3-dau"><b>🚀 Bắt đầu trong 3 bước</b><button type="button" class="bnf-dong" data-hd3-tat title="Ẩn hướng dẫn">✕</button></div>${[
        ['Đặt tên shop', 'ten'],
        ['Nối kênh TikTok / Facebook / YouTube', 'kenh'],
        ['Quét QR bằng điện thoại', 'qr'],
      ]
        .map(
          ([chu, v], i) =>
            `<button type="button" class="tc-hd3-b${b3[i] ? ' xong' : ''}" data-hd3="${v}"><span>${b3[i] ? '✓' : i + 1}</span>${chu}</button>`,
        )
        .join('')}</div>`;
  const chao = `${theMayChuaDn(hs)}${''}${hd3}<div class="tc-chao-dau">${loiChao}</div>
    <div class="tc-shop"><button type="button" class="tc-shop-ten" data-tc-sua-ten title="Bấm để sửa tên shop · giữ chuột để mở cài đặt shop">${ICTC.shop}<span>${esc(hs?.ten || 'Shop của tôi')}</span><i class="tc-but" aria-hidden="true">✏️</i></button><button type="button" class="tc-shop-cd" data-tc-cd title="Cài đặt đăng mặc định của shop này: video mới tự dùng (mở được cả khi chưa có video)" aria-label="Cài đặt đăng mặc định">${BANH_RANG}</button><button type="button" class="tc-shop-cd tc-shop-tm" data-tc-thu-muc title="Mở thư mục của shop này: Chờ đăng / Đã đăng / Lỗi / Đã nhận">📂</button></div>
    ${tenMd ? '<button type="button" class="tc-shop-nhac" data-tc-sua-ten>✏️ Bấm để đặt tên shop</button>' : ''}
    <div class="tc-chao-dong">${ai}</div>
    <div class="tc-chao-luoi">
      <button type="button" data-tc-o="kenh" class="${kenhHong.length ? 'do' : ''}" title="Mở Cài đặt › Kênh"><span>Kênh đã kết nối</span><b>${kn}/${hs?.kenh?.length || 0}</b>${kenhHong.length ? `<small>${esc(kenhHong.slice(0, 2).join(', '))} cần đăng nhập${canDn.length ? ' lại' : ''}</small>` : ''}</button>
      <button type="button" data-tc-o="dt" title="Xem điện thoại đã nối, gỡ máy lạ"><span>Điện thoại</span><b>${TT.so_thiet_bi || 0}</b></button>
      <button type="button" data-tc-o="chuoi" class="${!s.hn && s.chuoi ? 'cam' : ''}" title="Xem video đã đăng"><span>Chuỗi đăng</span><b>${s.chuoi ? '🔥 ' + s.chuoi + ' ngày' : '—'}</b>${!s.hn ? `<small>Hôm nay chưa đăng${gv ? ', còn ' + conGv + ' tới giờ vàng' : ''}</small>` : ''}</button>
      <button type="button" data-tc-o="gio" title="Xem giờ vàng các kênh"><span>Giờ vàng tới</span><b>${gv ? gv.gio : '—'}</b>${gv ? `<small>${esc(TEN_NT_TC[gv.nt] || '')}</small>` : ''}</button>
    </div>
    ${dongHn}
    ${(() => {
      const dl = s.ds.filter((j) =>
        ['cho-xu-ly', 'dang-xu-ly', 'dang-dang'].includes(j.trang_thai),
      );
      return dl.length
        ? `<button type="button" class="tc-dang-lam" data-tc-dang-lam="${esc(dl[0].id)}" title="Bấm để xem video đang làm">⚙ Đang làm: ${dl.length} video</button>`
        : '';
    })()}
    ${gv && s.cho ? `<button type="button" class="nut nho chinh tc-hen-gv" data-tc-hen-gv>🗓 Hẹn ${s.cho} video chờ đăng vào giờ vàng</button>` : ''}
    <div class="tc-chao-chan">${esc(TT.ten_san_pham || 'LUU DINH HUNG')}</div>`;
  if (!$('#tc-ten-o')) setMarkup($('#tc-chao'), chao);
  veQrTc();
  $('#tc-qr-het').textContent =
    `Mã tự đổi sau ${Math.max(0, Math.round((TT.ma_het - Date.now()) / 60000))} phút`;

  const o = (icon, so, chu, phu, loc, lop = '') =>
    `<button class="tc-o ${lop}" data-tc-loc="${loc}"><span class="tc-o-icon">${icon}</span><b>${so}</b><span>${chu}</span><small>${phu}</small></button>`;
  const homNay = new Date().toDateString();
  const nhanHn = s.ds.filter(
    (j) => j.tao_luc && new Date(j.tao_luc).toDateString() === homNay,
  ).length;
  const soHtml =
    o(
      ICTC.nhan,
      nhanHn,
      'Đã nhận hôm nay',
      nhanHn ? 'bấm để xem chi tiết' : 'chưa có video mới',
      'nhan',
      'lam',
    ) +
    o(ICTC.xong, s.hn, 'Đã đăng hôm nay', 'lượt lên kênh', 'xong', 'xanh') +
    o(
      ICTC.tuan,
      s.tuan,
      'Đăng 7 ngày qua',
      `${(s.tuan / 7).toFixed(1)} lượt / ngày`,
      'xong',
      'tim',
    ) +
    o(ICTC.phong, s.cho, 'Chờ đăng', 'đã có nội dung AI', 'cho', 'cam') +
    o(ICTC.lich, s.hen, 'Đã hẹn giờ', 'tự đăng đúng giờ vàng', 'hen', 'lam') +
    o(
      ICTC.canh,
      s.loi,
      'Lỗi cần xem',
      s.loi ? 'bấm để xử lý' : 'mọi thứ ổn',
      'loi',
      s.loi ? 'do' : 'xam',
    );
  setMarkup($('#tc-so'), soHtml);

  // Đang đăng lên kênh (giống thẻ ở tab Video: viên bấm được, ✕ hủy, ⟳ đăng lại) + nút mở Trung tâm chỉ huy
  const dangLen = (DS || []).filter(
    (j) =>
      j.trang_thai === 'dang-dang' ||
      Object.values(j.dang || {}).some(
        (d) =>
          d?.trang_thai === 'loi' &&
          (d.da_huy || d.gian_doan) &&
          Date.now() - (d.luc || 0) < 6 * 3600e3,
      ),
  );
  const dlHtml =
    `<div class="tc-dl-dau"><b>🚀 Đang đăng lên kênh</b><span>${dangLen.length ? dangLen.length + ' video' : 'Không có video đang đăng'}</span><button type="button" class="nut nho" data-chi-huy title="Mở lại / đưa cửa sổ Trung tâm chỉ huy AI lên trước">🎛 Trung tâm chỉ huy</button></div>` +
    dangLen
      .slice(0, 5)
      .map(
        (j) =>
          `<div class="tc-dl-dong"><div class="tc-dl-ten">${esc(j.noi_dung?.tieu_de || j.ten || j.ten_goc || '')}</div><div class="dong-tt">${nhanTrangThai(j, true)}</div><div class="chips">${chipNt(j, true)}</div></div>`,
      )
      .join('');
  if (!$('#menu-nt')) setMarkup($('#tc-dang-len'), dlHtml);

  // dây chuyền AI: nhận → AI làm → chờ đăng → hẹn → đã đăng
  const buoc = [
    [
      ICTC.nhan,
      'Nhận video',
      s.ds.filter((j) => j.trang_thai === 'dang-tai').length + hangTai.length,
      'nhan',
    ],
    [ICTC.nao, 'AI phân tích, viết, làm bìa', s.xuLy, 'ai'],
    [ICTC.phong, 'Chờ đăng', s.cho, 'cho'],
    [ICTC.lich, 'Đã hẹn giờ vàng', s.hen, 'hen'],
    [ICTC.xong, 'Đã đăng', s.dang.length, 'xong'],
  ];
  const day =
    '<div class="tc-day-ten">' +
    ICTC.daycc +
    'DÂY CHUYỀN AI</div>' +
    buoc
      .map(
        ([ic, ten, n, loc], i) =>
          `${i ? '<div class="tc-mui"><i></i></div>' : ''}<button type="button" class="tc-buoc${n && i < 2 ? ' chay' : ''}" data-tc-loc="${loc}" title="Bấm để xem chi tiết"><span>${ic}</span><div><b>${n}</b><small>${ten}</small></div></button>`,
      )
      .join('');
  setMarkup($('#tc-day'), day);

  const dangTai = s.ds.filter(
    (j) => j.trang_thai === 'dang-tai' || DANG_XU_LY.includes(j.trang_thai),
  );
  const tt = $('#tc-tha-dang');
  tt.hidden = !dangTai.length && !hangTai.length;
  const ttHtml =
    (hangTai.length
      ? `<div class="tc-tien" data-tc-loc="nhan" title="Bấm để xem danh sách video">⏳ Còn ${hangTai.length} file trong hàng nhận</div>`
      : '') +
    dangTai
      .slice(0, 4)
      .map(
        (j) =>
          `<div class="tc-tien" data-tc-viec="${esc(j.id)}" title="Bấm để xem chi tiết"><span>${esc(j.ten || j.ten_goc || '')}</span><em>${esc(j.buoc || (j.trang_thai === 'dang-tai' ? 'Đang nhận file' : 'AI đang làm'))}</em><i style="width:${Math.round((j.tien_do || 0) * 100)}%"></i></div>`,
      )
      .join('');
  setMarkup(tt, ttHtml);

  // kênh
  const tuanKenh = new Map();
  const cuoi = new Map();
  for (const x of s.dang) {
    if (x.luc > Date.now() - 7 * 864e5) tuanKenh.set(x.kid, (tuanKenh.get(x.kid) || 0) + 1);
    if (!cuoi.has(x.kid)) cuoi.set(x.kid, x);
  }
  const kenhHtml =
    (hs?.kenh || [])
      .map((k) => {
        const gvk = LICH?.gio_vang?.[k.id]?.gio || [];
        const c = cuoi.get(k.id);
        return `<div class="tc-k ${k.nt}${k.ket_noi ? '' : ' chua'}">
      <div class="tc-k-dau"><span class="nt3d ${k.nt}">${NT3D[k.nt] || ''}</span><span class="tc-k-ten">${esc(k.ten || TEN_NT_TC[k.nt] || '')}</span><span class="tc-k-tt">${k.ket_noi ? '● Đã kết nối' : '○ Chưa nối'}</span></div>
      <div class="tc-k-tk">${esc(k.tai_khoan || (k.ket_noi ? '' : 'Bấm để đăng nhập tài khoản kênh'))}</div>
      <div class="tc-k-so"><div><b>${tuanKenh.get(k.id) || 0}</b><span>bài / 7 ngày</span></div><div><b>${c ? luc(c.luc) : '—'}</b><span>lần đăng cuối</span></div></div>
      ${
        gvk.length
          ? `<div class="tc-k-gv">${ICTC.gio}${gvk
              .slice(0, 3)
              .map((g) => `<em>${g.gio}</em>`)
              .join('')}</div>`
          : ''
      }
      ${k.ket_noi ? '' : '<a href="#cai-dat" data-mo-cai-dat class="nut nho chinh">Đăng nhập kênh</a>'}
    </div>`;
      })
      .join('') ||
    '<div class="goi-y-nho">Chưa có kênh. <a href="#cai-dat" data-mo-cai-dat>Thêm kênh</a></div>';

  const bieu = veBieu7(s);
  setMarkup($('#tc-bieu'), bieu);

  const vua =
    s.dang
      .slice(0, 6)
      .map(
        (x) =>
          `<div class="tc-dong">${anhTc(x)}<div><b>${esc(tenTc(x))}</b><small><span class="tc-nt ${x.nt}">${TEN_NT_TC[x.nt] || x.nt}</span> · ${luc(x.luc)}</small>${soXemTc(x.d)}</div>${x.d.link ? `<a class="nut nho" href="${esc(x.d.link)}" target="_blank" rel="noopener">Xem ↗</a>` : ''}</div>`,
      )
      .join('') ||
    '<div class="tc-trong">Chưa có video nào được đăng. Kéo video vào ô phía trên để bắt đầu.</div>';
  setMarkup($('#tc-vua'), vua);
  veTopTc(s);
  veDeXuatTc(s);
  doiVtab();
  kiemMocTc(s);
  veGoiYTc(hs);
  veKhamTc(hs);

  const sap =
    (LICH?.sap_dang || [])
      .filter((x) => !nhieuHoSo() || !x.ho_so || x.ho_so === hs?.id)
      .slice(0, 5)
      .map(
        (x) =>
          `<div class="tc-dong"><div class="tc-gio">${new Date(x.luc).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}<small>${new Date(x.luc).toDateString() === new Date().toDateString() ? 'Hôm nay' : new Date(x.luc).getDate() + '/' + (new Date(x.luc).getMonth() + 1)}</small></div><div><b>${esc(x.ten || '')}</b><small><span class="tc-nt ${x.nt}">${TEN_NT_TC[x.nt] || x.nt}</span> · ${esc(x.ten_kenh || '')}</small></div></div>`,
      )
      .join('') ||
    '<div class="tc-trong">Chưa có video hẹn giờ. Bấm "Đăng tự động" để AI xếp vào giờ vàng.</div>';
  setMarkup($('#tc-sap'), sap);

  const m = MEO[meoSo % MEO.length];
  const meo = `<b>${m[0]}</b><p>${m[1]}</p>`;
  // Mẹo lên xu hướng + AI đề xuất: lấp phần trống hàng cuối của lưới "Kênh của shop" (chẵn hàng thì xuống hàng mới, đủ rộng)
  const dsDx = deXuat(hs, s);
  const dxHien = dxMo ? dsDx : dsDx.slice(0, 3);
  const loMeo =
    `<div class="tc-k-meo" id="tc-k-meo"><div class="tc-dau"><h3>💡 Mẹo lên xu hướng</h3><button class="nut nho" type="button" data-meo-tiep>Mẹo khác ↻</button></div>` +
    (dxHien
      .map(
        (d) =>
          `<div class="tc-dx"><span class="tc-dx-icon">${d.icon}</span><div>${d.chu}</div>${d.nut ? `<button class="nut nho${d.muc < 2 ? ' chinh' : ''}" data-tc-lam="${esc(d.hanh)}">${d.nut}</button>` : ''}</div>`,
      )
      .join('') ||
      '<div class="tc-trong">🎉 Shop đang chạy rất tốt, không có việc gì cần làm thêm.</div>') +
    (dsDx.length > 3
      ? `<button type="button" class="tc-dx-them" data-dx-them>${dxMo ? 'Thu gọn ▴' : `Xem thêm ${dsDx.length - 3} mẹo ▾`}</button>`
      : '') +
    `<div class="tc-meo-dong">${meo}</div></div>`;
  const kenhDu = kenhHtml + loMeo;
  setMarkup($('#tc-kenh'), kenhDu);
  datNhipMeo();
}
let dxMo = false;
// Khối mẹo chiếm đúng số cột còn trống của hàng cuối (đủ 1 hàng thì chiếm cả hàng mới)
function datNhipMeo() {
  const luoi = $('#tc-kenh');
  const meo = $('#tc-k-meo');
  if (!luoi || !meo) return;
  const cot = getComputedStyle(luoi).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
  const n = luoi.querySelectorAll('.tc-k').length;
  const du = n % cot;
  meo.style.gridColumn = `span ${du ? cot - du : cot}`;
}
window.addEventListener('resize', datNhipMeo);
$('#tc-kenh').addEventListener('click', (e) => {
  if (e.target.closest('[data-dx-them]')) {
    dxMo = !dxMo;
    veTrangChu(false);
  }
  if (e.target.closest('[data-meo-tiep]')) {
    meoSo++;
    veTrangChu(false);
  }
});
function denLoc(loc) {
  moTab('video');
  // Nhận video / AI đang làm: lọc Tất cả rồi cuộn tới video đầu tiên đang ở bước đó
  if (loc === 'nhan' || loc === 'ai') {
    $('#loc button[data-loc="tat-ca"]')?.click();
    const hs = hoSoDangChon();
    const ds = [...THE.values()]
      .map((t) => t.job)
      .filter((j) => !nhieuHoSo() || !hs || !j.ho_so || j.ho_so === hs.id);
    const homNay = new Date().toDateString();
    const j =
      loc === 'nhan'
        ? ds.find((x) => x.trang_thai === 'dang-tai') ||
          ds
            .filter((x) => new Date(x.tao_luc).toDateString() === homNay)
            .sort((a, b) => b.tao_luc - a.tao_luc)[0]
        : ds.find((x) => DANG_XU_LY.includes(x.trang_thai));
    if (j) return moViec(j.id, false);
  } else $(`#loc button[data-loc="${loc}"]`)?.click();
  window.scrollTo({ top: 0 });
}
// Mở tab Video, cuộn tới đúng thẻ video, mở phần chi tiết (nếu đã có nội dung) và nháy viền cho dễ thấy
function moViec(id, doiTab = true) {
  if (doiTab) {
    moTab('video');
    $('#loc button[data-loc="tat-ca"]')?.click();
  }
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const t = THE.get(id);
      if (!t) return;
      if (
        t.goc.classList.contains('gon') &&
        t.job.loai === 'video' &&
        t.job.noi_dung &&
        !DANG_XU_LY.includes(t.job.trang_thai)
      )
        moThe(t);
      t.goc.scrollIntoView({ behavior: 'smooth', block: 'center' });
      t.goc.classList.remove('tc-nhay');
      void t.goc.offsetWidth;
      t.goc.classList.add('tc-nhay');
      setTimeout(() => t.goc.classList.remove('tc-nhay'), 2600);
    }),
  );
}
// Mở Cài đặt riêng của 1 shop (như nút ⚙ ở menu chọn shop)
async function moCaiDatShop(id, muc = '#ds-ho-so') {
  await chonHoSo(id);
  moTab('cai-dat');
  veHoSo(true);
  denMuc(muc);
}
function denMuc(sel) {
  if (tabDangMo !== 'cai-dat') moTab('cai-dat');
  requestAnimationFrame(() => {
    const m = $(sel)?.closest('.the, section') || $(sel);
    if (!m) return;
    m.scrollIntoView({ behavior: 'smooth', block: 'start' });
    m.classList.add('nhay');
    setTimeout(() => m.classList.remove('nhay'), 1600);
  });
}
// Sửa tên shop ngay trên thẻ trang chủ: Enter / bấm ra ngoài là lưu, Esc là thôi
function suaTenTc() {
  const hs = hoSoDangChon();
  const nut = $('#tc-chao .tc-shop-ten');
  if (!hs || !nut || $('#tc-ten-o')) return;
  const o = document.createElement('input');
  o.id = 'tc-ten-o';
  o.className = 'tc-ten-o';
  o.maxLength = 60;
  o.value = hs.ten === 'Shop của tôi' ? '' || hs.ten : hs.ten;
  o.placeholder = 'Tên shop, vd: Máy ấp trứng 5 sao';
  nut.replaceWith(o);
  $('#tc-chao .tc-shop-nhac')?.remove();
  o.focus();
  o.select();
  let xong = false;
  const ket = async (luu) => {
    if (xong) return;
    xong = true;
    const ten = o.value.trim();
    if (luu && ten && ten !== hs.ten) {
      try {
        nhanHoSo(await goi(`ho-so/${hs.id}/luu`, { ten }));
        thongBao('Đã đổi tên shop: ' + ten);
      } catch (er) {
        thongBao(er.message, true);
      }
    }
    o.remove();
    $('#tc-chao').innerHTML = '';
    veTrangChu(false);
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
// Giữ chuột / giữ tay lên tên shop: mở cài đặt shop
let giuTen = null;
let vuaGiu = false;
$('#tab-trang-chu').addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.tc-shop-ten')) return;
  vuaGiu = false;
  giuTen = setTimeout(() => {
    vuaGiu = true;
    const hs = hoSoDangChon();
    if (hs) moCaiDatShop(hs.id).catch((er) => thongBao(er.message, true));
  }, 650);
});
for (const ev of ['pointerup', 'pointerleave', 'pointercancel'])
  $('#tab-trang-chu').addEventListener(ev, () => clearTimeout(giuTen));
$('#tab-trang-chu').addEventListener('click', async (e) => {
  if (e.target.closest('[data-tc-sua-ten]')) {
    e.preventDefault();
    if (vuaGiu) {
      vuaGiu = false;
      return;
    }
    return suaTenTc();
  }
  const hs = hoSoDangChon();
  if (e.target.closest('[data-hd3-tat]')) {
    e.preventDefault();
    localStorage.setItem('ldhHd3', 'tat');
    $('#tc-chao').innerHTML = '';
    return veTrangChu(false);
  }
  const hd = e.target.closest('[data-hd3]');
  if (hd) {
    e.preventDefault();
    const v = hd.dataset.hd3;
    if (v === 'ten') return suaTenTc();
    if (v === 'kenh')
      return hs && moCaiDatShop(hs.id, '#muc-ho-so').catch((er) => thongBao(er.message, true));
    if (v === 'qr') {
      const q = $('#tc-qr');
      q?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      q?.classList.add('nhay');
      setTimeout(() => q?.classList.remove('nhay'), 1600);
      return;
    }
  }
  if (e.target.closest('[data-tc-thu-muc]')) {
    e.preventDefault();
    return goi('mo-thu-muc-luu', {}).catch((er) => thongBao(er.message, true));
  }
  if (e.target.closest('[data-tc-cd]')) {
    e.preventDefault();
    return hs && moTheDangBai(hs.id).catch((er) => thongBao(er.message, true));
  }
  const oTc = e.target.closest('[data-tc-o]');
  if (oTc) {
    e.preventDefault();
    const v = oTc.dataset.tcO;
    if (v === 'kenh')
      return hs && moCaiDatShop(hs.id, '#muc-ho-so').catch((er) => thongBao(er.message, true));
    if (v === 'dt') return denMuc('#ds-thiet-bi');
    if (v === 'chuoi') return denLoc('xong');
    if (v === 'gio') {
      moTab('lich');
      window.scrollTo({ top: 0 });
      return;
    }
  }
  // "⚙ Đang làm: N video": sang tab Video, cuộn tới thẻ đang làm và nháy sáng
  const dangLam = e.target.closest('[data-tc-dang-lam]');
  if (dangLam) {
    moTab('video');
    setTimeout(() => {
      const the = document.querySelector(
        `article.viec[data-id="${CSS.escape(dangLam.dataset.tcDangLam)}"]`,
      );
      if (the) {
        the.scrollIntoView({ behavior: 'smooth', block: 'center' });
        the.classList.add('nhay-chon');
        setTimeout(() => the.classList.remove('nhay-chon'), 2500);
      }
    }, 350);
    return;
  }
  const henGv = e.target.closest('[data-tc-hen-gv]');
  if (henGv) {
    e.preventDefault();
    henGv.disabled = true;
    try {
      const kq = await goi('lich/xep-het', {});
      thongBao(
        kq.xep
          ? `Đã hẹn ${kq.xep} video vào giờ vàng`
          : 'Không có video nào hẹn được: video cần xem lại thì mở video đó và tự bấm Hẹn giờ',
        !kq.xep,
      );
      await napViec();
      veTrangChu(true);
    } catch (er) {
      thongBao(er.message, true);
      henGv.disabled = false;
    }
    return;
  }
  const loc = e.target.closest('[data-tc-loc]');
  if (loc) {
    e.preventDefault();
    return denLoc(loc.dataset.tcLoc);
  }
  const viec = e.target.closest('[data-tc-viec]');
  if (viec) {
    e.preventDefault();
    return moViec(viec.dataset.tcViec);
  }
  const lam = e.target.closest('[data-tc-lam]');
  if (!lam) return;
  e.preventDefault();
  const h = lam.dataset.tcLam;
  if (h === 'cai-dat') {
    moTab('cai-dat');
    window.scrollTo({ top: 0 });
  } else if (h.startsWith('tab:')) {
    moTab(h.slice(4));
    window.scrollTo({ top: 0 });
  } else if (h.startsWith('loc:')) denLoc(h.slice(4));
  else if (h === 'chon-file') $('#tc-chon-file').click();
  else if (h === 'gop-y') moGopY('loi', 'AI không viết được nội dung (đang là nội dung mẫu).');
  else if (h.startsWith('viral:')) {
    const j = DS.find((x) => x.id === h.slice(6));
    if (j) moDoiThu(j);
  }
});
$('#tc-chon-file').addEventListener('change', (e) => {
  themFile([...e.target.files]);
  e.target.value = '';
  setTimeout(() => veTrangChu(false), 300);
});

// Khung QR: "Cùng Wi-Fi" (mạng trong nhà) hoặc "Từ xa · 4G" (qua đường hầm Cloudflare, điện thoại ở đâu cũng gửi được)
let cheQr = localStorage.getItem('ldhCheQr') || 'lan';
function veQrTc() {
  const xa = TT?.tu_xa || {};
  if (cheQr === 'xa' && !xa.bat) cheQr = 'lan';
  $$('#tc-qr [data-qr-che]').forEach((b) =>
    b.classList.toggle('dang-chon', b.dataset.qrChe === cheQr),
  );
  const laXa = cheQr === 'xa';
  const qr = laXa ? xa.qr : TT.qr;
  const img = $('#tc-qr-img');
  if (qr && img.getAttribute('src') !== qr) img.src = qr;
  img.style.visibility = qr ? '' : 'hidden';
  const cho = $('#tc-qr-cho');
  cho.hidden = !laXa || Boolean(xa.qr);
  if (!cho.hidden)
    cho.innerHTML = xa.loi
      ? `<b>⚠️</b>${esc(xa.loi)}`
      : `<span class="cham-quay"></span>${esc(xa.dang || 'Đang mở đường kết nối từ xa')}…`;
  $('#tc-qr-b1').innerHTML = laXa
    ? 'Điện thoại có mạng: <b>Wi-Fi hay 4G</b>, ở đâu cũng được'
    : 'Điện thoại bắt <b>cùng Wi-Fi</b> với máy tính';
  $('#tc-qr-het').textContent =
    `Mã tự đổi sau ${Math.max(0, Math.round((TT.ma_het - Date.now()) / 60000))} phút${laXa ? ' · máy tính phải đang mở LUU DINH HUNG' : ''}`;
  $('#tc-tat-xa').hidden = !xa.bat;
  $('#tc-qr-url').textContent = laXa ? (xa.url_ghep || '').replace(/#.*/, '') : TT.url_dt || '';
  $('#tc-qr-url').hidden = !$('#tc-qr-url').textContent;
}
// Khung QR trong ô kéo thả: bấm vào không mở hộp chọn file
$('#tc-qr').addEventListener('click', async (e) => {
  e.preventDefault();
  const che = e.target.closest('[data-qr-che]');
  if (che) {
    cheQr = che.dataset.qrChe;
    localStorage.setItem('ldhCheQr', cheQr);
    if (cheQr === 'xa' && !TT?.tu_xa?.bat) {
      try {
        TT.tu_xa = await goi('tu-xa/bat', { bat: true });
        thongBao('Đang mở đường gửi từ xa: vài giây là có mã QR mới');
      } catch (er) {
        thongBao(er.message, true);
      }
    }
    return veQrTc();
  }
  if (e.target.closest('#tc-tat-xa')) {
    TT.tu_xa = await goi('tu-xa/bat', { bat: false }).catch(() => TT.tu_xa);
    cheQr = 'lan';
    localStorage.setItem('ldhCheQr', 'lan');
    thongBao('Đã tắt gửi từ xa: chỉ gửi được khi cùng Wi-Fi');
    return veQrTc();
  }
  if (e.target.closest('#tc-chep-link'))
    navigator.clipboard
      .writeText((cheQr === 'xa' && TT?.tu_xa?.url_ghep) || TT?.url_ghep || TT?.url_dt || '')
      .then(() =>
        thongBao(
          'Đã chép link: dán vào Zalo (Cloud của tôi) hoặc tin nhắn, mở trên điện thoại là gửi được video',
        ),
      )
      .catch(() => thongBao('Không chép được link', true));
});

// Biểu tượng nền tảng kiểu 3D (thẻ kênh Trang chủ)
const NT3D = {
  facebook:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M13.6 21v-7.4h2.5l.4-2.9h-2.9V8.9c0-.8.3-1.4 1.4-1.4h1.6V4.9c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2H8v2.9h2.5V21z"/></svg>',
  youtube:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M9.5 7.8v8.4l7-4.2z"/></svg>',
  shopee:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round" d="M5 8h14l-1 12H6z"/><path fill="none" stroke="#fff" stroke-width="1.8" d="M9 8a3 3 0 0 1 6 0"/><path fill="#fff" d="M13.9 12.2c-.4-.4-1-.6-1.7-.6-.9 0-1.6.5-1.6 1.2 0 1.6 3.4 1 3.4 2.8 0 .8-.8 1.4-1.9 1.4-.8 0-1.5-.3-1.9-.8l.4-.4c.4.4.9.6 1.5.6.8 0 1.3-.4 1.3-.9 0-1.4-3.4-.8-3.4-2.8 0-.9.9-1.7 2.1-1.7.8 0 1.5.3 1.9.7z"/></svg>',
  tiktok:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25f4ee" transform="translate(-.8 -.6)" d="M16.6 3h-3v11.6a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9a5.7 5.7 0 1 0 4.8 5.6V9.3a6.8 6.8 0 0 0 3.9 1.2V7.5A3.9 3.9 0 0 1 16.6 3z"/><path fill="#fe2c55" transform="translate(.8 .6)" d="M16.6 3h-3v11.6a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9a5.7 5.7 0 1 0 4.8 5.6V9.3a6.8 6.8 0 0 0 3.9 1.2V7.5A3.9 3.9 0 0 1 16.6 3z"/><path fill="#fff" d="M16.6 3h-3v11.6a2.6 2.6 0 1 1-2.6-2.6c.3 0 .5 0 .8.1V9a5.7 5.7 0 1 0 4.8 5.6V9.3a6.8 6.8 0 0 0 3.9 1.2V7.5A3.9 3.9 0 0 1 16.6 3z"/></svg>',
};

const ICTC = {
  shop: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9 5 3.5h14L20.5 9"/><path d="M3.5 9a2.8 2.8 0 0 0 5.7 0 2.8 2.8 0 0 0 5.6 0 2.8 2.8 0 0 0 5.7 0"/><path d="M5 11.5V20.5h14v-9"/><path d="M10 20.5v-5h4v5"/></svg>',
  kenh: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.9 19.1a10 10 0 0 1 0-14.2M19.1 4.9a10 10 0 0 1 0 14.2M7.8 16.2a6 6 0 0 1 0-8.4M16.2 7.8a6 6 0 0 1 0 8.4"/><circle cx="12" cy="12" r="2"/></svg>',
  bieu: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-6"/></svg>',
  xong: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/></svg>',
  y: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>',
  gio: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  meo: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5"/></svg>',
  tuan: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><rect x="7" y="11" width="3" height="6"/><rect x="12" y="7" width="3" height="10"/><rect x="17" y="13" width="3" height="4"/></svg>',
  phong:
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2"/><path d="M14.5 4.5c3-1.5 5-1 5-1s.5 2-1 5L12 15l-3-3z"/><path d="M9 12l-3-.5L8 9h3M12 15l.5 3L15 16v-3"/></svg>',
  lich: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>',
  canh: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
  nhan: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/></svg>',
  nao: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 3 3h0a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z"/><path d="M15 3a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-3 3h0a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></svg>',
  cam: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 7h3l2-3h6l2 3h3v12H2z" transform="translate(2 0)"/><circle cx="12" cy="13" r="3.5"/></svg>',
  dt: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18h2"/></svg>',
  mui: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  lua: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3s5 4.5 5 9.5a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3 1-6 1-8z"/></svg>',
  dich: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>',
  tin: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 4 3 11l7 2.5L12.5 21z"/><path d="m10 13.5 4.5-4.5"/></svg>',
  xuong:
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l6 6 4-4 8 8"/><path d="M21 11v6h-6"/></svg>',
  cup: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
  mat: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  sao: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z"/></svg>',
  daycc:
    '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
};

// ---------- Bảng "Đang nhận file" (góc dưới phải): % + tốc độ + còn bao lâu ----------
const NHAN_MAU = new Map(); // id -> [[lúc, đã nhận], ...]
const NHAN_DOI = new Map(); // id -> [lúc thấy số byte đổi gần nhất, số byte]
// Tên dài cắt ở giữa, giữ đuôi (.MOV, .mp4) để vẫn nhận ra file
const catGiua = (s, n = 34) => (s.length <= n ? s : s.slice(0, n - 13) + '…' + s.slice(-12));
const DA_BAO_NHAN = new Set();
function coMB(n) {
  return n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : (n / 1048576).toFixed(1) + ' MB';
}
let nhanMo = false; // danh sách file của lượt (bấm ▾ mở)
let NHAN_KET = null; // lượt đang nhận: để lúc xong hiện "✓ Đã nhận 5/5 file" 2 giây
const thoiGian = (s) =>
  s >= 3600
    ? Math.floor(s / 3600) + ' giờ ' + Math.round((s % 3600) / 60) + ' phút'
    : s >= 60
      ? Math.floor(s / 60) + ' phút ' + (s % 60) + ' giây'
      : s + ' giây';
function veNhanFile() {
  const ds = (DS || []).filter((j) => j.trang_thai === 'dang-tai');
  let hop = $('#hop-nhan');
  if (!ds.length) {
    NHAN_MAU.clear();
    if (!hop || hop.hidden) return;
    if (
      hop.dataset.co === '1' &&
      NHAN_KET &&
      (DS || []).some((j) => NHAN_KET.ids.has(j.lo?.id || j.id) && j.trang_thai !== 'dang-tai')
    ) {
      // Vừa nhận xong cả lượt: xanh lá 2 giây rồi ẩn
      hop.dataset.co = '';
      const xong = (DS || []).filter(
        (j) => NHAN_KET.ids.has(j.lo?.id || j.id) && j.trang_thai !== 'dang-tai',
      ).length;
      // Lượt chưa đủ file (điện thoại đang chuyển sang file kế): chờ tối đa 25 giây chứ chưa báo xong
      if (NHAN_KET.tong > 1 && xong < NHAN_KET.tong && Date.now() - (NHAN_KET.luc || 0) < 25000) {
        hop.dataset.co = '1';
        $('.hn-tieu', hop) &&
          ($('.hn-tieu', hop).textContent =
            `Chờ điện thoại gửi file ${Math.min(NHAN_KET.tong, xong + 1)}/${NHAN_KET.tong}…`);
        return;
      }
      hop.classList.add('hn-xong');
      hop.innerHTML = `<div class="hn-dau"><span class="hn-tich">✓</span><span class="hn-tieu">Đã nhận ${Math.min(xong, NHAN_KET.tong)}/${NHAN_KET.tong} file</span></div>`;
      clearTimeout(hop._t);
      hop._t = setTimeout(() => {
        hop.hidden = true;
        hop.classList.remove('hn-xong');
        hop._t = 0;
      }, 2000);
    } else if (!hop._t) hop.hidden = true;
    return;
  }
  if (!hop) {
    hop = document.createElement('div');
    hop.id = 'hop-nhan';
    document.body.append(hop);
  }
  clearTimeout(hop._t);
  hop._t = 0;
  hop.classList.remove('hn-xong');
  hop.hidden = false;
  hop.dataset.co = '1';
  const bayGio = Date.now();
  // Gom theo lượt gửi (điện thoại chọn nhiều file 1 lần); file không có lượt (bản điện thoại cũ, kéo thả) là 1 lượt riêng
  const nhom = new Map();
  for (const j of ds) {
    const k = j.lo?.id || j.id;
    if (!nhom.has(k)) nhom.set(k, { lo: j.lo, dang: [] });
    nhom.get(k).dang.push(j);
  }
  let tong = 0,
    xong = 0,
    byteTong = 0,
    byteDa = 0,
    tocTong = 0;
  const dsLo = [];
  for (const [k, g] of nhom) {
    const cung = g.lo ? (DS || []).filter((j) => j.lo?.id === k) : g.dang;
    const daXong = cung.filter((j) => j.trang_thai !== 'dang-tai');
    tong += g.lo ? Math.max(g.lo.tong, cung.length) : g.dang.length;
    xong += daXong.length;
    byteTong += g.lo?.byte || g.dang.reduce((s, j) => s + (Number(j.kich_thuoc) || 0), 0);
    byteDa +=
      daXong.reduce((s, j) => s + (Number(j.kich_thuoc) || 0), 0) +
      g.dang.reduce((s, j) => s + (Number(j.da_nhan) || 0), 0);
    if (g.lo?.ds?.length)
      for (const ten of g.lo.ds) {
        const j = cung.find((x) => (x.ten_goc || x.ten) === ten);
        dsLo.push({
          ten,
          tt: !j ? 'cho' : j.trang_thai === 'dang-tai' ? 'dang' : 'xong',
        });
      }
  }
  NHAN_KET = { ids: new Set(nhom.keys()), tong, luc: Date.now() };
  const dong = ds
    .map((j) => {
      const da = Number(j.da_nhan) || 0;
      const tongF = Number(j.kich_thuoc) || 0;
      const m = NHAN_MAU.get(j.id) || [];
      m.push([bayGio, da]);
      while (m.length > 2 && bayGio - m[0][0] > 6000) m.shift();
      NHAN_MAU.set(j.id, m);
      const toc =
        m.length > 1 && bayGio > m[0][0] ? ((da - m[0][1]) / (bayGio - m[0][0])) * 1000 : 0;
      tocTong += Math.max(0, toc);
      const pt = tongF ? Math.min(100, (da / tongF) * 100) : 0;
      const con = toc > 0 ? Math.round((tongF - da) / toc) : 0;
      const cuoi = NHAN_DOI.get(j.id);
      if (!cuoi || cuoi[1] !== da) NHAN_DOI.set(j.id, [bayGio, da]);
      const dungGiay = j.lan_cuoi_nhan
        ? Math.max(0, (bayGio - j.lan_cuoi_nhan) / 1000)
        : cuoi && cuoi[1] === da
          ? (bayGio - cuoi[0]) / 1000
          : 0;
      const dung = !j.tam_dung && dungGiay > 12;
      const lyDo = !dung
        ? ''
        : dungGiay > 90
          ? `⏸ Đã ${dungGiay >= 120 ? Math.floor(dungGiay / 60) + ' phút' : Math.round(dungGiay) + ' giây'} không nhận thêm: điện thoại tắt màn hình, chuyển app hoặc mất mạng. Mở lại trang gửi trên điện thoại là gửi tiếp từ chỗ dở.`
          : 'Đang chờ điện thoại gửi tiếp (iPhone có thể đang gửi khúc lớn)…';
      if (!DA_BAO_NHAN.has(j.id)) {
        DA_BAO_NHAN.add(j.id);
        if (daNapLanDau)
          thongBao(
            `📥 Đang nhận file ${j.ten_goc || ''}${j.ten_thiet_bi ? ' từ ' + j.ten_thiet_bi : ''}`,
          );
      }
      return `<div class="hn-dong${dung || j.tam_dung ? ' hn-dung' : ''}">
      <div class="hn-ten"><b title="${esc(j.ten_goc || j.ten || '')}">${j.lo && j.lo.tong > 1 ? `<em>${j.lo.thu}/${j.lo.tong}</em> ` : ''}${esc(catGiua(j.ten_goc || j.ten || ''))}</b><span>${j.tam_dung ? '⏸ Tạm dừng' : dung ? '⏸ Chờ' : pt.toFixed(0) + '%'}</span><button class="hn-huy" data-huy-nhan="${j.id}" title="Hủy nhận file này, xóa phần đã nhận">✕ Hủy file này</button></div>
      <div class="hn-thanh${dung || j.tam_dung ? '' : ' dang-chay'}"><i style="width:${pt.toFixed(1)}%"></i></div>
      <div class="hn-phu">${coMB(da)} / ${coMB(tongF)}${toc > 0 && !j.tam_dung ? ` · <b>${coMB(toc)}/giây</b> · còn ${thoiGian(con)}` : ''}${j.ten_thiet_bi ? ' · từ ' + esc(j.ten_thiet_bi) : ''}${j.duong === 'lan' ? ' · Wi-Fi nhà (gửi thẳng)' : j.duong === 'internet' ? ' · qua Internet' : ''}</div>
      ${lyDo ? `<div class="hn-ly-do">${esc(lyDo)}</div>` : ''}
    </div>`;
    })
    .join('');
  const ptTong = byteTong ? Math.min(100, (byteDa / byteTong) * 100) : 0;
  const conTong = tocTong > 0 ? Math.round((byteTong - byteDa) / tocTong) : 0;
  const thu = Math.min(tong, xong + 1);
  const tieu = tong > 1 ? `Đang nhận file ${thu}/${tong}` : 'Đang nhận 1 file';
  const thanhTong =
    tong > 1
      ? `<div class="hn-tong"><div class="hn-tong-chu"><span>Tổng: ${coMB(byteDa)} / ${coMB(byteTong)}${conTong ? ` · còn ~${thoiGian(conTong)}` : ''}</span><b>${ptTong.toFixed(0)}%</b></div><div class="hn-thanh hn-thanh-to dang-chay"><i style="width:${ptTong.toFixed(1)}%"></i></div></div>`
      : '';
  const BIEU = { xong: '✓', dang: '⟳', cho: '⏳' };
  const danhSach =
    dsLo.length > 1
      ? `<button type="button" class="hn-mo" data-hn-mo>${nhanMo ? '▴' : '▾'} ${dsLo.filter((x) => x.tt === 'xong').length} xong · ${dsLo.filter((x) => x.tt === 'dang').length} đang nhận · ${dsLo.filter((x) => x.tt === 'cho').length} đang chờ</button>${nhanMo ? `<div class="hn-ds">${dsLo.map((x) => `<div class="hn-ds-${x.tt}"><i>${BIEU[x.tt]}</i><span>${esc(catGiua(x.ten, 40))}</span></div>`).join('')}</div>` : ''}`
      : '';
  hop.innerHTML = `<div class="hn-dau"><span class="cham-quay"></span><span class="hn-tieu">${tieu}</span>${ds.length > 1 || tong > 1 ? '<button class="hn-huy" data-huy-nhan-het>✕ Hủy tất cả</button>' : ''}</div>${thanhTong}${dong}${danhSach}`;
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-hn-mo]')) {
    nhanMo = !nhanMo;
    veNhanFile();
  }
});

document.addEventListener('click', async (e) => {
  const het = e.target.closest('[data-huy-nhan-het]');
  if (!het) return;
  const ds = (DS || []).filter((j) => j.trang_thai === 'dang-tai');
  NHAN_KET = null;
  if (
    !ds.length ||
    !(await hoiOk(`Hủy nhận cả ${ds.length} file? Phần đã nhận sẽ bị xóa, điện thoại dừng gửi.`))
  )
    return;
  het.disabled = true;
  await goi('huy-nhan-het', {}).catch(async () => {
    for (const j of ds) await goi(`viec/${j.id}/xoa`, {}).catch(() => {});
  });
  thongBao(`Đã hủy nhận ${ds.length} file, điện thoại dừng gửi các file còn lại`);
  await napViec();
});
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-huy-nhan]');
  if (!b) return;
  const job = (DS || []).find((j) => j.id === b.dataset.huyNhan);
  if (job && (DS || []).filter((j) => j.trang_thai === 'dang-tai').length === 1) NHAN_KET = null;
  if (
    !(await hoiOk(
      `Hủy nhận "${job?.ten_goc || 'file'}"? Phần đã nhận sẽ bị xóa, điện thoại dừng gửi.`,
    ))
  )
    return;
  b.disabled = true;
  try {
    await goi(`viec/${b.dataset.huyNhan}/xoa`, {});
    thongBao('Đã hủy nhận file');
    await napViec();
  } catch (err) {
    thongBao(err.message, 'loi');
    b.disabled = false;
  }
});
// Bóng mờ mép trên / dưới khi còn nội dung để cuộn (thanh cuộn đã ẩn cho giống phần mềm)
(() => {
  let hen = 0;
  const xem = () => {
    hen = 0;
    const dau = document.querySelector('.dau');
    if (dau) {
      // Không đủ chỗ 1 hàng thì đưa thanh tab xuống hàng 2 (đo ở dạng 1 hàng)
      dau.classList.remove('hai-hang');
      const phai = dau.querySelector('.dau-phai');
      if (
        innerWidth > 900 &&
        (dau.scrollWidth > dau.clientWidth + 1 ||
          (phai && phai.getBoundingClientRect().height > 48))
      )
        dau.classList.add('hai-hang');
      document.body.style.setProperty('--cao-dau', dau.getBoundingClientRect().height + 'px');
    }
    const e = document.scrollingElement || document.documentElement;
    document.body.classList.toggle('con-tren', e.scrollTop > 4);
    document.body.classList.toggle('con-duoi', e.scrollTop + e.clientHeight < e.scrollHeight - 4);
  };
  const doi = () => {
    if (!hen) hen = requestAnimationFrame(xem);
  };
  addEventListener('scroll', doi, { passive: true });
  addEventListener('resize', doi);
  // Bỏ qua thay đổi do chính đoạn này gây ra (lớp của body / .dau), tránh vòng lặp đo mãi
  new MutationObserver((ms) => {
    if (
      ms.some(
        (m) =>
          m.type === 'childList' ||
          (m.target !== document.body && !m.target.classList?.contains('dau')),
      )
    )
      doi();
  }).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['hidden', 'class'],
  });
  doi();
})();
// ---------- Bảng "Đang kết nối" trên thẻ kênh ----------
const DANG_DOC = new Map(); // mã kênh -> lúc bấm đọc danh sách trang / kênh
const BAT_DAU_DN = new Map(); // mã kênh -> lúc thấy bắt đầu đăng nhập
function hopKetNoi(k, x) {
  const ten = x?.ten || k.nt;
  let chu, buoc, i, bd, du;
  if (DANG_DOC.has(k.id)) {
    bd = DANG_DOC.get(k.id);
    du = 25000;
    chu =
      k.nt === 'facebook'
        ? 'Đang đọc trang cá nhân + các Fanpage của tài khoản'
        : 'Đang đọc các kênh YouTube của tài khoản';
    buoc = [
      'Mở trình duyệt của kênh',
      k.nt === 'facebook' ? 'Đọc danh sách Trang' : 'Đọc danh sách kênh',
      'Xong',
    ];
    i = 1;
  } else {
    if (!BAT_DAU_DN.has(k.id)) BAT_DAU_DN.set(k.id, Date.now());
    bd = BAT_DAU_DN.get(k.id);
    const w = k.dang_nhap_web;
    if (w.bat_dau) BAT_DAU_DN.set(k.id, w.bat_dau);
    bd = BAT_DAU_DN.get(k.id);
    chu = w.thong_bao || 'Đang kết nối';
    const ds = [
      [/mở cửa sổ/i, 0],
      [/chờ|đăng nhập tài khoản/i, 1],
      [/kiểm tra/i, 2],
      [/đọc/i, 3],
      [/đã đăng nhập|đã lưu/i, 4],
    ];
    i = Number.isInteger(w.buoc) ? w.buoc : (ds.filter(([r]) => r.test(chu)).pop() || [0, 0])[1];
    buoc = [
      'Mở cửa sổ',
      'Anh/chị đăng nhập',
      'Kiểm tra',
      k.nt === 'facebook' ? 'Đọc Fanpage' : k.nt === 'youtube' ? 'Đọc kênh' : 'Đọc tài khoản',
      'Xong',
    ];
  }
  const pt = du ? 0 : [12, 35, 62, 82, 100][i];
  // Ghi rõ hồ sơ đang đăng nhập (anh Huy 15/12/2026): nhiều hồ sơ thì khách biết phải đăng nhập tài khoản của shop nào
  const dsHs = TT?.ho_so || [];
  const hsKn =
    dsHs.length > 1 ? dsHs.find((h) => (h.kenh || []).some((x) => x.id === k.id))?.ten || '' : '';
  return `<div class="hop-ket-noi"><div class="hkn-dau"><span class="hkn-quay"></span><b>${i >= buoc.length - 1 && !du ? '✓ Kết nối xong' : `Đang kết nối ${esc(ten)}…`}${hsKn ? ` <span class="hkn-hs">cho hồ sơ ${esc(hsKn)}</span>` : ''}</b><em data-hkn-gio="${bd}"></em></div>
    <div class="hkn-chu">${esc(chu)}</div>
    <div class="hkn-thanh"><i ${du ? `data-hkn-bd="${bd}" data-hkn-du="${du}"` : ''} style="width:${pt}%"></i></div>
    <div class="hkn-buoc">${buoc.map((b, j) => `<span class="${j < i ? 'xong' : j === i ? 'dang' : ''}">${j < i ? '✓ ' : ''}${esc(b)}</span>`).join('')}</div>${du ? '' : phuKetNoi(k, i)}</div>`;
}
setInterval(() => {
  for (const e of document.querySelectorAll('[data-hkn-gio]'))
    e.textContent =
      Math.max(0, Math.round((Date.now() - Number(e.dataset.hknGio)) / 1000)) + ' giây';
  for (const e of document.querySelectorAll('[data-hkn-bd]')) {
    const p = (Date.now() - Number(e.dataset.hknBd)) / Number(e.dataset.hknDu);
    e.style.width = Math.round(95 * (1 - Math.exp(-2.2 * p))) + '%'; // chạy nhanh lúc đầu, chậm dần, không bao giờ tới 100% khi chưa xong
  }
  for (const [kid] of BAT_DAU_DN)
    if (
      !(TT?.ho_so || []).some((h) =>
        (h.kenh || []).some((k) => k.id === kid && k.dang_nhap_web?.dang),
      )
    )
      BAT_DAU_DN.delete(kid);
}, 1000);
// ---------- Xem trực tiếp: lúc phần mềm thao tác (đăng, đăng nhập, đọc Fanpage / kênh, ghim sản phẩm) khách NHÌN THẤY ngay trong LUU DINH HUNG ----------
(() => {
  const hop = document.createElement('div');
  hop.id = 'xem-truc-tiep';
  hop.hidden = true;
  hop.innerHTML = `<div class="xtt-dau"><span class="xtt-cham"></span><b>Đang thao tác tự động</b><span class="xtt-kenh"></span><button type="button" class="xtt-nut" data-xtt-thu title="Thu nhỏ (phần mềm vẫn chạy tiếp)">—</button></div>
    <div class="xtt-than"><div class="xtt-khung"><img alt="Màn hình trình duyệt của kênh đang được phần mềm thao tác"><div class="xtt-cho">Đang mở trang…</div></div><div class="xtt-buoc"></div></div>`;
  document.body.appendChild(hop);
  const img = hop.querySelector('img');
  let ds = [],
    chon = '',
    thuNho = sessionStorage.getItem('xtt-thu') === '1',
    dangTai = false;
  const ve = () => {
    hop.hidden = !ds.length;
    if (!ds.length) return;
    if (!ds.some((x) => x.kid === chon)) chon = ds[0].kid;
    const x = ds.find((y) => y.kid === chon);
    hop.querySelector('.xtt-dau > b').textContent = x.ai_ho_tro
      ? 'AI đang hỗ trợ'
      : 'Đang thao tác tự động';
    hop.classList.toggle('thu', thuNho);
    hop.querySelector('.xtt-kenh').innerHTML = ds
      .map(
        (y) =>
          `<button type="button" class="${y.kid === chon ? 'chon' : ''}" data-xtt-kid="${esc(y.kid)}">${esc(y.ten)}</button>`,
      )
      .join('');
    hop.querySelector('.xtt-buoc').textContent =
      `${x.ten}: ${x.buoc} · ${Math.max(0, Math.round((Date.now() - x.bat_dau) / 1000))} giây`;
  };
  const taiAnh = () => {
    if (!ds.length || thuNho || dangTai || document.hidden) return;
    dangTai = true;
    const m = new Image();
    m.onload = () => {
      img.src = m.src;
      hop.classList.add('co-anh');
      dangTai = false;
    };
    m.onerror = () => {
      dangTai = false;
    };
    m.src = `/api/pc/xem-truc-tiep/${encodeURIComponent(chon)}?t=${Date.now()}`;
  };
  hop.addEventListener('click', (e) => {
    const k = e.target.closest('[data-xtt-kid]');
    if (k) {
      chon = k.dataset.xttKid;
      hop.classList.remove('co-anh');
      ve();
      taiAnh();
      return;
    }
    if (e.target.closest('[data-xtt-thu]') || (thuNho && e.target.closest('.xtt-dau'))) {
      thuNho = !thuNho;
      sessionStorage.setItem('xtt-thu', thuNho ? '1' : '0');
      ve();
      taiAnh();
    }
  });
  const hoi = async () => {
    try {
      const j = await fetch('/api/pc/xem-truc-tiep', {
        cache: 'no-store',
      }).then((r) => r.json());
      const truoc = ds.length;
      ds = j.ds || [];
      if (!truoc && ds.length) {
        thuNho = sessionStorage.getItem('xtt-thu') === '1';
        hop.classList.remove('co-anh');
      }
      ve();
    } catch {
      /* máy chủ đang khởi động lại */
    }
  };
  setInterval(hoi, 1500);
  setInterval(taiAnh, 700);
  hoi();
})();
// ---------- Lượt xem, 🏆 Top video, 🎉 chúc mừng vượt mốc ----------
function soGon(n) {
  if (n == null) return '—';
  const g = (v, d) => v.toFixed(d).replace(/\.0$/, '').replace('.', ',');
  return n >= 1e6
    ? g(n / 1e6, n >= 1e7 ? 0 : 1) + ' Tr'
    : n >= 1e3
      ? g(n / 1e3, n >= 1e4 ? 0 : 1) + 'K'
      : String(n);
}
function tenTc(x) {
  return x.j.noi_dung?.[x.nt]?.tieu_de || x.j.noi_dung?.tieu_de || x.j.ten || '';
}
function anhTc(x) {
  return `<img src="${API}viec/${x.j.id}/${x.j.bia_mau && x.j.bia_chon >= 0 ? 'bia-mau?i=' + x.j.bia_chon + '&v=' + x.j.bia_v : 'anh-bia?v=' + x.j.tao_luc}" alt="" onerror="this.style.visibility='hidden'">`;
}
// mức tăng lượt xem trong ms gần nhất (từ các điểm phần mềm đã đọc)
function tangXem(x, ms) {
  const l = x?.lich || [];
  if (!l.length || x.luot == null) return null;
  const moc = Date.now() - ms;
  let goc = l[0];
  for (const p of l) if (p[0] <= moc) goc = p;
  return Math.max(0, x.luot - goc[1]);
}
function soXemTc(d) {
  if (!laLinkVideo(d.link) || /shopee/.test(d.link)) return ''; // Shopee chưa đọc lượt xem
  const x = d.xem;
  if (x?.luot == null) return '<span class="tc-xem cho">👁 đang lấy lượt xem…</span>';
  const t = tangXem(x, 864e5);
  return `<span class="tc-xem">👁 ${soGon(x.luot)}${x.tim != null ? ` · ❤ ${soGon(x.tim)}` : ''}${x.bl != null ? ` · 💬 ${soGon(x.bl)}` : ''}${t ? ` <em>▲ ${soGon(t)}</em>` : ''}</span>`;
}
var topNgay = Number(localStorage.getItem('ldhTopNgay')) || 7;
function veTopTc(s) {
  const co = s.dang.filter((x) => x.d.xem?.luot != null);
  let ds;
  if (topNgay === 1)
    ds = co
      .filter((x) => Date.now() - x.luc < 28 * 864e5)
      .map((x) => ({ x, so: tangXem(x.d.xem, 864e5) || 0 }))
      .filter((r) => r.so > 0)
      .sort((a, b) => b.so - a.so);
  else
    ds = co
      .filter((x) => Date.now() - x.luc < topNgay * 864e5)
      .map((x) => ({ x, so: x.d.xem.luot }))
      .sort((a, b) => b.so - a.so);
  $$('#tc-top-chon [data-top]').forEach((b) =>
    b.classList.toggle('dang-chon', Number(b.dataset.top) === topNgay),
  );
  const html =
    ds
      .slice(0, 5)
      .map(({ x, so }, i) => {
        const tang = tangXem(x.d.xem, topNgay === 1 ? 864e5 : topNgay * 864e5);
        return `<div class="tc-dong tc-top-dong"><span class="tc-hang h${i + 1}">${i + 1}</span>${anhTc(x)}<div><b>${esc(tenTc(x))}</b><small><span class="tc-nt ${x.nt}">${TEN_NT_TC[x.nt] || x.nt}</span> · ${luc(x.luc)}</small></div><div class="tc-top-so"><b>${topNgay === 1 ? '+' : ''}${soGon(so)}</b><small>${topNgay === 1 ? 'lượt xem hôm nay' : 'lượt xem'}${topNgay !== 1 && tang ? ` · ▲ ${soGon(tang)}` : ''}</small></div>${x.d.link ? `<a class="nut nho" href="${esc(x.d.link)}" target="_blank" rel="noopener">↗</a>` : ''}</div>`;
      })
      .join('') ||
    `<div class="tc-trong">${co.length ? 'Chưa có video nào trong khoảng này.' : 'Phần mềm tự đọc lượt xem video đã đăng (TikTok, YouTube, Facebook) vài phút sau khi đăng, có số là hiện ở đây.'}</div>`;
  setMarkup($('#tc-top'), html);
  const chan = localStorage.getItem('ldhTatPhao')
    ? '🎉 Đã tắt chúc mừng vượt mốc · <a href="#" id="tc-bat-phao">Bật lại</a>'
    : '';
  setMarkup($('#tc-top-chan'), chan);
}
$('#tc-top-chon')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-top]');
  if (!b) return;
  topNgay = Number(b.dataset.top);
  localStorage.setItem('ldhTopNgay', topNgay);
  veTrangChu();
});
document.addEventListener('click', (e) => {
  if (e.target.id === 'tc-bat-phao') {
    e.preventDefault();
    localStorage.removeItem('ldhTatPhao');
    veTrangChu();
  }
});

var MOC_XEM = [1000, 10000, 100000, 1000000];
var dangChuc = false;
var DA_CHUC = new Set(JSON.parse(localStorage.getItem('ldhDaChuc') || '[]')); // nhớ ngay ở máy, không chờ máy chủ trả về
function kiemMocTc(s) {
  if (dangChuc || localStorage.getItem('ldhTatPhao')) return;
  let tot = null; // chúc mốc lớn nhất trước
  for (const x of s.dang) {
    const n = x.d.xem?.luot;
    if (n == null) continue;
    const moc = [...MOC_XEM].reverse().find((m) => n >= m);
    if (
      moc &&
      moc > (x.d.moc_da_chuc || 0) &&
      !DA_CHUC.has(x.j.id + '|' + x.kid + '|' + moc) &&
      (!tot || moc > tot.moc)
    )
      tot = { x, moc };
  }
  if (tot) chucMung(tot.x, tot.moc);
}
function chucMung(x, moc) {
  dangChuc = true;
  const hop = document.createElement('div');
  hop.className = 'hop-chuc';
  hop.innerHTML = `<canvas></canvas><div class="hc-the">
    <div class="hc-huy"><svg viewBox="0 0 24 24" width="54" height="54"><path fill="#1d9bf0" d="M12 1.5l2.6 1.9 3.2-.2 1 3 2.6 1.9-1 3.1 1 3.1-2.6 1.9-1 3-3.2-.2L12 22.5l-2.6-1.9-3.2.2-1-3-2.6-1.9 1-3.1-1-3.1 2.6-1.9 1-3 3.2.2z"/><path fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M7.5 12.3l3 3 6-6.3"/></svg></div>
    <div class="hc-moc">${soGon(moc)}</div>
    <b>Video của bạn đạt ${soGon(moc)} lượt xem 🎉</b>
    <div class="hc-vid">${anhTc(x)}<div><span>${esc(tenTc(x))}</span><small><span class="tc-nt ${x.nt}">${TEN_NT_TC[x.nt] || x.nt}</span> · hiện ${soGon(x.d.xem.luot)} lượt xem</small></div></div>
    <p>Chúc mừng shop! Quay thêm video cùng kiểu này để giữ đà lên xu hướng.</p>
    <div class="hc-nut">${x.d.link ? `<a class="nut" href="${esc(x.d.link)}" target="_blank" rel="noopener">Xem video ↗</a>` : ''}<button type="button" class="nut chinh" data-hc="dong">Tuyệt vời!</button></div>
    <label class="hc-tat"><input type="checkbox" data-hc="tat"> Không chúc mừng nữa</label>
  </div>`;
  document.body.append(hop);
  phaoGiay(hop.querySelector('canvas'));
  const dong = () => {
    if (hop.querySelector('[data-hc="tat"]').checked) localStorage.setItem('ldhTatPhao', '1');
    x.d.moc_da_chuc = moc;
    DA_CHUC.add(x.j.id + '|' + x.kid + '|' + moc);
    localStorage.setItem('ldhDaChuc', JSON.stringify([...DA_CHUC].slice(-300)));
    goi(`viec/${x.j.id}/da-chuc`, { kenh: x.kid, moc }).catch(() => {});
    hop.remove();
    dangChuc = false;
    veTrangChu();
  };
  hop.addEventListener('click', (e) => {
    if (e.target.closest('[data-hc="dong"]') || e.target === hop) dong();
  });
}
function phaoGiay(cv) {
  const ctx = cv.getContext('2d');
  const W = (cv.width = innerWidth),
    H = (cv.height = innerHeight);
  const MAU = ['#ff4d5a', '#ffb020', '#22c55e', '#38bdf8', '#a855f7', '#ff2e93', '#facc15'];
  const ds = [];
  const ban = (x0) => {
    for (let i = 0; i < 90; i++)
      ds.push({
        x: x0,
        y: H,
        vx: (Math.random() - 0.5) * 14 + (x0 < W / 2 ? 5 : -5),
        vy: -Math.random() * 18 - 10,
        g: 0.35 + Math.random() * 0.15,
        s: 5 + Math.random() * 6,
        r: Math.random() * 6,
        vr: (Math.random() - 0.5) * 0.3,
        m: MAU[i % MAU.length],
      });
  };
  ban(W * 0.1);
  ban(W * 0.9);
  setTimeout(() => ban(W * 0.5), 450);
  const bd = performance.now();
  (function ve(t) {
    if (!cv.isConnected) return;
    ctx.clearRect(0, 0, W, H);
    for (const p of ds) {
      p.vy += p.g;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.m;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (t - bd < 4500) requestAnimationFrame(ve);
    else ctx.clearRect(0, 0, W, H);
  })(bd);
}

// ---------- 💡 Gợi ý kịch bản cho shop (học từ video shop đã đăng) ----------
var GY = { hs: '', du_lieu: null, dang: false, loi: '', tab: 0 };
function veGoiYTc(hs) {
  if (!hs) return;
  if (GY.hs !== hs.id) {
    GY.hs = hs.id;
    GY.du_lieu = null;
    GY.loi = '';
    goi('goi-y-kb?ho_so=' + encodeURIComponent(hs.id))
      .then((r) => {
        if (GY.hs !== hs.id) return;
        GY.du_lieu = r.goi_y;
        if (!r.goi_y) taoGoiY(false);
        else veGoiYHtml();
      })
      .catch(() => {});
  }
  veGoiYHtml();
}
function taoGoiY(moi) {
  if (GY.dang) return;
  GY.dang = true;
  GY.loi = '';
  veGoiYHtml();
  const hs = GY.hs;
  goi('goi-y-kb', { ho_so: hs, moi })
    .then((r) => {
      if (GY.hs === hs) {
        GY.du_lieu = r.goi_y;
        GY.tab = 0;
      }
    })
    .catch((e) => {
      GY.loi = e.message;
    })
    .finally(() => {
      GY.dang = false;
      veGoiYHtml();
    });
}
function veGoiYHtml() {
  const el = $('#tc-goi-y');
  if (!el) return;
  const d = GY.du_lieu?.kq;
  let html;
  if (GY.dang && !d)
    html =
      '<div class="tc-trong"><span class="cham-quay"></span> AI đang xem các video shop đã đăng để gợi ý kịch bản…</div>';
  else if (!d)
    html = `<div class="tc-trong">${GY.loi ? '⚠️ ' + esc(GY.loi) : 'Bấm "Gợi ý khác" để AI gợi ý kịch bản quay tiếp cho shop.'}</div>`;
  else {
    html =
      `<div class="gy-nguon">${GY.du_lieu.tu_video ? `Học từ ${GY.du_lieu.tu_video} video shop đã đăng` : 'Theo hồ sơ shop (chưa có video đã đăng)'}${d.nganh ? ' · ' + esc(d.nganh) : ''}${GY.dang ? ' · <span class="cham-quay"></span> đang gợi ý mới' : ''}</div>` +
      (() => {
        const so = d.kich_ban.length + (d.hook_mau.length ? 1 : 0);
        if (GY.tab >= so) GY.tab = 0;
        return `<div class="tc-vtab gy-tab">${d.kich_ban.map((k, i) => `<button type="button" data-gy-tab="${i}" class="${GY.tab === i ? 'dang-chon' : ''}" title="${esc(k.ten || '')}">${i + 1}. ${esc((k.ten || 'Kịch bản ' + (i + 1)).replace(/^kịch bản\s*\d*[:.\-]?\s*/i, '').slice(0, 26) || 'Kịch bản ' + (i + 1))}</button>`).join('')}${d.hook_mau.length ? `<button type="button" data-gy-tab="${d.kich_ban.length}" class="${GY.tab === d.kich_ban.length ? 'dang-chon' : ''}">🎣 Hook mẫu</button>` : ''}</div>`;
      })() +
      d.kich_ban
        .map(
          (
            k,
            i,
          ) => `<div class="gy-kb" ${GY.tab === i ? '' : 'hidden'}><b>${esc(k.ten || 'Kịch bản ' + (i + 1))}</b>
        <div class="gy-hook">🎣 <span>${esc(k.hook)}</span></div>
        <ol>${k.canh.map((c) => `<li>${esc(c)}</li>`).join('')}</ol>
        <div class="gy-chot">🛒 ${esc(k.chot)}</div>
        <button type="button" class="nut nho chinh" data-gy-quay="${i}">🎬 Quay theo kịch bản này</button></div>`,
        )
        .join('') +
      (d.hook_mau.length
        ? `<div ${GY.tab === d.kich_ban.length ? '' : 'hidden'}><div class="gy-hm-dau">Hook mở đầu mẫu · bấm để chép</div><div class="gy-hm">${d.hook_mau.map((h, i) => `<button type="button" data-gy-hook="${i}" title="Bấm để chép">${esc(h)}</button>`).join('')}</div></div>`
        : '');
  }
  setMarkup(el, html);
}
async function chepTc(chu, bao) {
  try {
    await navigator.clipboard.writeText(chu);
    thongBao(bao);
  } catch {
    thongBao('Không chép được, bôi đen để chép tay', true);
  }
}
$('#tc-gy-khac')?.addEventListener('click', () => taoGoiY(true));
$('#tc-goi-y')?.addEventListener('click', async (e) => {
  const d = GY.du_lieu?.kq;
  if (!d) return;
  const tb = e.target.closest('[data-gy-tab]');
  if (tb) {
    GY.tab = Number(tb.dataset.gyTab) || 0;
    return veGoiYHtml();
  }
  const h = e.target.closest('[data-gy-hook]');
  if (h) return chepTc(d.hook_mau[Number(h.dataset.gyHook)] || '', 'Đã chép câu hook');
  const q = e.target.closest('[data-gy-quay]');
  if (!q) return;
  const k = d.kich_ban[Number(q.dataset.gyQuay)];
  const chu = `${k.ten}\n\nHook 3 giây: ${k.hook}\n\nCảnh quay:\n${k.canh.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n\nChốt: ${k.chot}`;
  await chepTc(chu, 'Đã chép kịch bản');
  // lưu sang tab Kịch bản (điện thoại mở tab Kịch bản là thấy, cầm máy quay theo)
  goi('kich-ban', {
    ho_so: GY.hs,
    chu_de: `${k.ten}: ${k.hook}`,
    kieu: 'tu-do',
    thoi_luong: 30,
    ghi_chu: `Quay theo gợi ý: cảnh ${k.canh.join(' / ')}. Chốt: ${k.chot}`,
  })
    .then(() =>
      thongBao('Đã chép kịch bản + lưu vào tab Kịch bản (điện thoại cũng xem được) để quay'),
    )
    .catch((er) => thongBao(er.message, true));
});
// Tab trong khung Vừa đăng: ✓ Vừa đăng / 🏆 Video hàng đầu / 🔥 Đang được đề xuất
var vtab = localStorage.getItem('ldhVtab') || 'vua';
function doiVtab() {
  $$('#tc-vtab [data-vtab]').forEach((b) =>
    b.classList.toggle('dang-chon', b.dataset.vtab === vtab),
  );
  $$('.tc-vua-hop [data-vtab-o]').forEach((el) => {
    el.hidden = el.dataset.vtabO !== vtab;
  });
  const chan = $('#tc-top-chan');
  if (chan) chan.hidden = vtab === 'vua';
}
$('#tc-vtab')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-vtab]');
  if (!b) return;
  vtab = b.dataset.vtab;
  localStorage.setItem('ldhVtab', vtab);
  doiVtab();
});
// Đang được đề xuất: video đang được nền tảng đẩy = lượt xem còn tăng trong 24 giờ qua (tính theo tốc độ / giờ)
function veDeXuatTc(s) {
  const ds = s.dang
    .filter((x) => x.d.xem?.luot != null && Date.now() - x.luc < 28 * 864e5)
    .map((x) => {
      const tang = tangXem(x.d.xem, 864e5) || 0;
      const gio = Math.max(1, Math.min(24, (Date.now() - x.luc) / 36e5));
      return { x, tang, toc: tang / gio };
    })
    .filter((r) => r.tang > 0)
    .sort((a, b) => b.toc - a.toc);
  const html =
    ds
      .slice(0, 5)
      .map(
        ({ x, tang, toc }) =>
          `<div class="tc-dong tc-top-dong">${anhTc(x)}<div><b>${esc(tenTc(x))}</b><small><span class="tc-nt ${x.nt}">${TEN_NT_TC[x.nt] || x.nt}</span> · ${luc(x.luc)}</small><span class="tc-xem">👁 ${soGon(x.d.xem.luot)}${toc >= 50 ? ' · <em class="tc-nong">🔥 đang lên mạnh</em>' : ''}</span></div><div class="tc-top-so"><b>+${soGon(tang)}</b><small>lượt xem 24 giờ · ~${soGon(Math.round(toc))}/giờ</small></div>${x.d.link ? `<a class="nut nho" href="${esc(x.d.link)}" target="_blank" rel="noopener">↗</a>` : ''}</div>`,
      )
      .join('') ||
    '<div class="tc-trong">Chưa có video nào đang được đề xuất (lượt xem chưa tăng trong 24 giờ qua). Phần mềm tự đọc lượt xem vài lần mỗi ngày.</div>';
  setMarkup($('#tc-dx'), html);
}
// ---------- 🩺 Khám kênh: thẻ gọn trang chủ + trang chi tiết ----------
var KK = { hs: '', d: null, luc: 0, dang: false, loi: '' };
var MAU_KK = {
  xanh: '#12b76a',
  vang: '#f79009',
  do: '#f04438',
  xam: '#98a2b3',
};
function napKham(hsId, viet) {
  if (KK.dang) return;
  KK.dang = true;
  const lam = viet
    ? goi('kham-kenh', { ho_so: hsId, moi: viet === 'moi' })
    : goi('kham-kenh?ho_so=' + encodeURIComponent(hsId));
  lam
    .then((r) => {
      if (KK.hs !== hsId) return;
      KK.d = r;
      KK.luc = Date.now();
      KK.loi = '';
      if (!r.loi_khuyen && !viet) {
        KK.dang = false;
        return napKham(hsId, 'viet');
      }
    })
    .catch((e) => {
      KK.loi = e.message;
    })
    .finally(() => {
      KK.dang = false;
      veKhamHtml();
      veKhamTrang();
    });
}
function veKhamTc(hs) {
  if (!hs) return;
  if (KK.hs !== hs.id) {
    KK.hs = hs.id;
    KK.d = null;
    napKham(hs.id);
  } else if (Date.now() - KK.luc > 5 * 6e4) napKham(hs.id);
  veKhamHtml();
}
function vongDiem(k, co = 44) {
  const p = k.diem ?? 0,
    r = co / 2 - 4,
    cv = 2 * Math.PI * r;
  return `<svg class="kk-vong" width="${co}" height="${co}" viewBox="0 0 ${co} ${co}"><circle cx="${co / 2}" cy="${co / 2}" r="${r}" fill="none" stroke="#eaecf0" stroke-width="4"/><circle cx="${co / 2}" cy="${co / 2}" r="${r}" fill="none" stroke="${MAU_KK[k.mau]}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(cv * p) / 100} ${cv}" transform="rotate(-90 ${co / 2} ${co / 2})"/><text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" font-size="${co > 50 ? 18 : 13}" font-weight="800" fill="#101828">${k.diem ?? '–'}</text></svg>`;
}
function dongLk(x, gon) {
  const ten = TEN_NT_TC[x.nt] || x.nt;
  const chip =
    x.nt && x.nt !== 'chung' && !String(x.viec).toLowerCase().startsWith(String(ten).toLowerCase())
      ? `<span class="tc-nt ${x.nt}">${ten}</span> `
      : '';
  return `<li class="kk-lk ${x.muc}"><span>${chip}${esc(x.viec)}</span>${x.ly_do && !gon ? `<small>${esc(x.ly_do)}</small>` : ''}</li>`;
}
function veKhamHtml() {
  const el = $('#tc-kk');
  if (!el) return;
  const d = KK.d;
  let html;
  if (!d)
    html = `<div class="tc-trong">${KK.loi ? '⚠️ ' + esc(KK.loi) : '<span class="cham-quay"></span> Đang khám các kênh…'}</div>`;
  else if (!d.kenh.length)
    html =
      '<div class="tc-trong">Chưa nối kênh nào. Vào Cài đặt › Kênh để nối TikTok, Facebook, YouTube, Shopee.</div>';
  else {
    const lk = d.loi_khuyen?.loi_khuyen || [];
    html =
      `<div class="kk-hang">${d.kenh.map((k) => `<button type="button" class="kk-o" data-kk-kenh="${esc(k.id)}" title="${esc(k.ten)}: ${k.diem ?? '–'}/100 · ${k.video_7} video 7 ngày. Bấm xem chi tiết">${vongDiem(k, 36)}<span><b>${esc(k.ten)}</b><small>${k.xu_huong != null ? `<em class="${k.xu_huong >= 0 ? 'len' : 'xuong'}">${k.xu_huong >= 0 ? '▲' : '▼'}${Math.abs(k.xu_huong)}%</em> · ` : ''}${k.tong ? `${k.video_7} video/7n` : 'chưa có video'}</small></span></button>`).join('')}</div>` +
      `<div class="kk-lk-dau">💡 Lời khuyên hôm nay${KK.dang ? ' · <span class="cham-quay"></span>' : ''}</div>` +
      (lk.length
        ? `<ol class="kk-ds">${lk
            .slice(0, 3)
            .map((x) => dongLk(x, true))
            .join(
              '',
            )}</ol>${lk.length > 3 ? `<a href="#" class="goi-y-nho" data-kk-mo>+${lk.length - 3} lời khuyên nữa ›</a>` : ''}`
        : '<div class="tc-trong">Đang viết lời khuyên…</div>');
  }
  setMarkup(el, html);
}
// Khám kênh cũ (cửa sổ nổi) đã gộp vào tab 🩺 Khám kênh
function moKham() {
  moTab('kham-kenh');
  window.scrollTo({ top: 0 });
}
function moKhamCu() {
  let tr = $('#trang-kk');
  if (!tr) {
    tr = document.createElement('div');
    tr.id = 'trang-kk';
    tr.className = 'trang-kk';
    document.body.append(tr);
    tr.addEventListener('click', async (e) => {
      if (e.target === tr || e.target.closest('[data-kk-dong]')) {
        tr.remove();
        return;
      }
      if (e.target.closest('[data-kk-viet]')) {
        napKham(KK.hs, 'moi');
        veKhamTrang();
        return;
      }
      if (e.target.closest('[data-kk-thu]')) {
        try {
          const r = await goi('kham-kenh/gui-thu', { ho_so: KK.hs });
          thongBao('Đã gửi thử qua ' + (r.kieu === 'telegram' ? 'Telegram' : 'email'));
        } catch (er) {
          thongBao(er.message, true);
        }
        return;
      }
      if (e.target.closest('[data-kk-gy]')) {
        tr.remove();
        $('#tc-goi-y')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    tr.addEventListener('change', async (e) => {
      if (!e.target.matches('[data-kk-bao]')) return;
      try {
        await goi('kham-kenh/bao', { bat: e.target.checked });
        KK.d.bao = e.target.checked;
        thongBao(
          e.target.checked ? 'Mỗi sáng sẽ gửi Khám kênh kèm báo' : 'Đã tắt gửi Khám kênh hằng ngày',
        );
      } catch (er) {
        thongBao(er.message, true);
      }
    });
  }
  veKhamTrang();
}
function veKhamTrang() {
  const tr = $('#trang-kk');
  if (!tr) return;
  const d = KK.d;
  const lk = d?.loi_khuyen;
  const the = (
    k,
  ) => `<div class="kk-the ${k.mau}"><div class="kk-the-dau">${vongDiem(k, 64)}<div><b>${esc(k.ten)}</b><small>${k.ket_noi ? '● Đã kết nối' : '○ Chưa đăng nhập'} · ${k.mau === 'xanh' ? 'Khỏe' : k.mau === 'vang' ? 'Cần chăm thêm' : k.mau === 'do' ? 'Đang yếu' : 'Chưa đủ dữ liệu'}</small></div></div>
    <div class="kk-so"><div><b>${k.video_7}</b><small>video 7 ngày</small></div><div><b>${k.video_28}</b><small>video 28 ngày</small></div><div><b>${soGon(k.xem_tb)}</b><small>view trung bình</small></div><div><b class="${k.xu_huong == null ? '' : k.xu_huong >= 0 ? 'len' : 'xuong'}">${k.xu_huong == null ? '–' : (k.xu_huong >= 0 ? '▲' : '▼') + Math.abs(k.xu_huong) + '%'}</b><small>xu hướng view</small></div></div>
    <div class="kk-nhip"><small>Nhịp đăng 14 ngày${k.chua_dang != null ? ` · ${k.chua_dang ? k.chua_dang + ' ngày chưa đăng' : 'hôm nay đã đăng'}` : ''}</small><div>${k.nhip.map((n) => `<i class="${n.co ? 'co' : ''}" title="${n.ngay}${n.co ? ': có đăng' : ': không đăng'}"></i>`).join('')}</div></div>
    <div class="kk-dong"><span>⏰ Giờ ăn view</span><b>${k.gio_tot.length ? k.gio_tot.map((g) => `${g.gio} (${soGon(g.xem_tb)})`).join(' · ') : 'chưa đủ số liệu'}</b></div>
    <div class="kk-dong"><span>✨ Giờ vàng</span><b>${k.gio_vang.join(' · ') || '–'}</b></div>
    ${k.tot ? `<div class="kk-dong"><span>🏆 Tốt nhất</span><b>${k.tot.link ? `<a href="${esc(k.tot.link)}" target="_blank" rel="noopener">${esc(k.tot.tieu_de)}</a>` : esc(k.tot.tieu_de)} · ${soGon(k.tot.luot)} view</b></div>` : ''}
    ${k.kem ? `<div class="kk-dong"><span>🐢 Kém nhất</span><b>${k.kem.link ? `<a href="${esc(k.kem.link)}" target="_blank" rel="noopener">${esc(k.kem.tieu_de)}</a>` : esc(k.kem.tieu_de)} · ${soGon(k.kem.luot)} view</b></div>` : ''}
  </div>`;
  tr.innerHTML = `<div class="kk-trang"><div class="kk-trang-dau"><h2>🩺 Khám kênh</h2><button type="button" class="nut nho" data-kk-dong>✕ Đóng</button></div>
    ${
      !d
        ? '<div class="tc-trong"><span class="cham-quay"></span> Đang khám…</div>'
        : `
    <div class="kk-lk-hop"><div class="kk-lk-dau">💡 Lời khuyên hôm nay ${lk?.tu_ai ? '<span class="goi-y-nho">· AI viết theo số liệu kênh</span>' : ''}${KK.dang ? ' <span class="cham-quay"></span>' : ''}<button type="button" class="nut nho" data-kk-viet>Viết lại ↻</button></div>
      <ol class="kk-ds">${(lk?.loi_khuyen || []).map((x) => dongLk(x)).join('') || '<li>Đang viết…</li>'}</ol>
      <div class="kk-lk-chan"><a href="#" data-kk-gy>🎬 Xem kịch bản gợi ý theo ngành shop ›</a></div></div>
    <div class="kk-luoi">${d.kenh.map(the).join('')}</div>
    <div class="kk-bao"><label><input type="checkbox" data-kk-bao ${d.bao ? 'checked' : ''}> Mỗi sáng gửi Khám kênh + lời khuyên kèm báo (${d.kieu_bao === 'telegram' ? 'Telegram' : d.kieu_bao === 'tat' ? 'đang tắt báo: chọn Email / Telegram ở Cài đặt' : 'Email'})</label><button type="button" class="nut nho" data-kk-thu>Gửi thử</button></div>
    <p class="goi-y-nho">Điểm 0-100 tính từ nhịp đăng (35), số video (15), xu hướng view (30), đăng gần đây (20). Số liệu lấy từ video đăng qua LUU DINH HUNG và lượt xem phần mềm tự đọc ngầm.</p>`
    }
  </div>`;
}
$('#tc-kk-mo')?.addEventListener('click', moKham);
$('#tc-kk')?.addEventListener('click', (e) => {
  if (e.target.closest('[data-kk-kenh],[data-kk-mo]')) {
    e.preventDefault();
    moKham();
  }
});

// Poster sizing follows the responsive card layout, independently of analysis content.
function canBia(t) {
  const ts = t.goc.classList.contains('gon') ? t.tomTat.querySelector('.thong-so') : null;
  if (!t.ro) t.ro = new ResizeObserver(() => datBia(t));
  t.ro.disconnect();
  if (ts && !ts.classList.contains('content-insights')) t.ro.observe(ts);
  datBia(t);
}
function datBia(t) {
  const ts = t.goc.classList.contains('gon') ? t.tomTat.querySelector('.thong-so') : null;
  const h = ts ? Math.round(ts.getBoundingClientRect().height) : 0;
  if (!ts || ts.classList.contains('content-insights')) {
    t.bia.style.height = t.bia.style.width = '';
    t.goc.style.removeProperty('--rong-bia');
    return;
  }
  if (!h) return;
  const w = Math.round((h * 9) / 16) + 'px';
  if (t.bia.style.height === h + 'px' && t.bia.style.width === w) return;
  t.bia.style.height = h + 'px';
  t.bia.style.width = w;
  t.goc.style.setProperty('--rong-bia', w);
}
// Bấm "+" ở Key vàng: xổ thêm 3 key (không mở thẻ)
document.addEventListener(
  'click',
  (e) => {
    const b = e.target.closest('.ts-them-key');
    if (!b) return;
    e.stopPropagation();
    e.preventDefault();
    const an = [...b.parentElement.querySelectorAll('em.ts-an')];
    an.slice(0, 3).forEach((x) => x.classList.remove('ts-an'));
    const con = an.length - 3;
    if (con > 0) b.textContent = '+' + con;
    else b.remove();
  },
  true,
);
// ---------- 🖼️ Thư viện mẫu ảnh bìa (Cài đặt) ----------
let TVB = null;
let tvbSo = 24;
async function napThuVienBia() {
  try {
    TVB = await goi('bia-thu-vien');
  } catch {
    return;
  }
  const sel = $('#tvb-nganh');
  if (!sel) return;
  const cu = sel.value;
  sel.innerHTML =
    `<option value="*">Mọi ngành (${TVB.mau.length} mẫu)</option>` +
    Object.entries(TVB.nganh)
      .map(
        ([k, v]) =>
          `<option value="${k}">${esc(v)}${k === TVB.nganh_shop ? ' · ngành shop bạn' : ''}</option>`,
      )
      .join('') +
    '<option value="">Mẫu chung</option>';
  sel.value = cu || TVB.nganh_shop || '*';
  $('#tvb-nen-that').closest('label').hidden = !TVB.co_nen;
  $('#tvb-gioi-thieu').textContent =
    `${TVB.mau.length} mẫu · ${Object.keys(TVB.bo_cuc).length} kiểu bố cục · ${TVB.phong} kiểu chữ có dấu. Mỗi video AI chọn 3 mẫu khác nhau hợp ngành shop và nội dung video, đổi liên tục, không lặp 20 mẫu gần nhất. Bấm ★ để ưu tiên mẫu thích, 🚫 để không bao giờ dùng.`;
  tvbSo = 24;
  $('#tvb-so').textContent = `(${TVB.mau.length} mẫu)`;
  if (tvbMo) veThuVienBia(); // mặc định ĐÓNG: chưa dựng 190 ảnh mẫu khi khách chưa bấm mở
}
let tvbMo = false;
function datThuVienBia(mo) {
  tvbMo = mo;
  $('#tvb-than').hidden = !mo;
  const nut = $('#tvb-mo');
  nut.setAttribute('aria-expanded', String(mo));
  nut.firstChild.textContent = mo ? 'Thu gọn thư viện ' : 'Xem thư viện ';
  nut.lastChild.textContent = mo ? ' ▴' : ' ▾';
  if (mo && TVB) {
    tvbSo = 24;
    veThuVienBia();
  } else if (!mo) {
    $('#tvb-luoi').innerHTML = '';
  }
}
function veThuVienBia() {
  const luoi = $('#tvb-luoi');
  if (!luoi || !TVB) return;
  const ng = $('#tvb-nganh').value;
  const xem = $('#tvb-xem').value;
  const ds = TVB.mau.filter(
    (m) =>
      (ng === '*' || (ng ? m.nganh.includes(ng) : !m.nganh.length)) &&
      (xem === 'yeu' ? m.yeu : xem === 'an' ? m.an : true),
  );
  const nen = $('#tvb-nen-that').checked ? '&nen=1' : '';
  luoi.innerHTML =
    ds
      .slice(0, tvbSo)
      .map(
        (m) => `<div class="tvb-o${m.an ? ' an' : ''}" data-tvb="${m.id}">
    <div class="tvb-khung"><iframe loading="lazy" tabindex="-1" title="${esc(m.ten)}" src="${API}bia-thu-vien/xem?id=${encodeURIComponent(m.id)}${nen}"></iframe></div>
    <div class="tvb-chu"><b title="${esc(m.ten)}">${esc(TVB.bo_cuc[m.bo_cuc] || m.ten)}</b><small>${esc(m.phong)} · ${esc(m.nganh.length ? m.nganh.map((k) => TVB.nganh[k] || k).join(', ') : 'Chung')}</small></div>
    <div class="tvb-nut"><button type="button" data-tvb-yeu class="${m.yeu ? 'bat' : ''}" title="Thích: ưu tiên dùng">★</button><button type="button" data-tvb-an class="${m.an ? 'bat' : ''}" title="${m.an ? 'Dùng lại mẫu này' : 'Ẩn: không dùng mẫu này'}">🚫</button></div>
  </div>`,
      )
      .join('') || '<p class="goi-y-nho">Chưa có mẫu nào ở mục này.</p>';
  $('#tvb-them').hidden = ds.length <= tvbSo;
  coKhungTvb();
}
// Thu nhỏ trang mẫu 720×1280 vừa ô lưới
const coKhungTvb = () => {
  for (const k of document.querySelectorAll('.tvb-khung'))
    k.style.setProperty('--s', (k.clientWidth / 720).toFixed(4));
};
window.addEventListener('resize', coKhungTvb);
document.addEventListener('change', (e) => {
  if (e.target.closest('#tvb-nganh, #tvb-xem, #tvb-nen-that')) {
    tvbSo = 24;
    veThuVienBia();
  }
});
document.addEventListener('click', async (e) => {
  if (e.target.closest('#tvb-mo')) {
    datThuVienBia(!tvbMo);
    return;
  }
  if (e.target.closest('#tvb-them')) {
    tvbSo += 24;
    veThuVienBia();
    return;
  }
  const b = e.target.closest('[data-tvb-yeu], [data-tvb-an]');
  if (!b) return;
  const id = b.closest('[data-tvb]').dataset.tvb;
  const m = TVB.mau.find((x) => x.id === id);
  const yeu = b.hasAttribute('data-tvb-yeu');
  try {
    const r = await goi(
      `bia-thu-vien/${encodeURIComponent(id)}`,
      yeu ? { yeu: !m.yeu } : { an: !m.an },
    );
    m.yeu = r.yeu;
    m.an = r.an;
    const o = b.closest('[data-tvb]');
    o.classList.toggle('an', m.an);
    $('[data-tvb-yeu]', o).classList.toggle('bat', m.yeu);
    $('[data-tvb-an]', o).classList.toggle('bat', m.an);
    thongBao(
      yeu
        ? m.yeu
          ? '★ Đã thích: AI ưu tiên dùng mẫu này'
          : 'Đã bỏ thích'
        : m.an
          ? '🚫 Đã ẩn: AI không dùng mẫu này nữa'
          : 'Đã dùng lại mẫu này',
    );
  } catch (er) {
    thongBao(er.message, true);
  }
});

// 🏷 Tên máy này (): điện thoại thấy tên này khi tài khoản có 2+ máy tính. Gợi ý theo tên hồ sơ shop
function goiYTenMay() {
  const chu = (s) => {
    s = String(s || '').trim();
    return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
  }; // tên viết hoa hết: MÁY ẤP TRỨNG → Máy ấp trứng
  const ds = (TT?.ho_so || [])
    .map(
      (h) =>
        'Máy ' +
        chu(h.ten)
          .replace(/^(máy|may)\s+/i, '')
          .trim(),
    )
    .filter((x) => x.length > 4);
  return [...new Set([...ds.slice(0, 3), 'Máy shop', 'Máy nhà', 'Máy kho', 'Máy văn phòng'])].slice(
    0,
    6,
  );
}
function veGoiYTenMay(hop, o) {
  if (!hop) return;
  hop.innerHTML = goiYTenMay()
    .map(
      (x) => `<button type="button" class="nut nho" data-ten-goi-y="${esc(x)}">${esc(x)}</button>`,
    )
    .join('');
  hop.onclick = (e) => {
    const b = e.target.closest('[data-ten-goi-y]');
    if (b) {
      o.value = b.dataset.tenGoiY;
      o.focus();
    }
  };
}
async function luuTenMay(ten) {
  ten = String(ten || '')
    .trim()
    .slice(0, 40);
  if (!ten) throw new Error('Nhập tên máy, vd Máy shop');
  await goi('cai-dat', { ten_may: ten });
  localStorage.setItem('ldhDaHoiTenMay', '1');
  if (CD) CD.ten_may = ten;
  return ten;
}
document.addEventListener('click', async (e) => {
  if (!e.target.closest('#n-luu-ten-may')) return;
  try {
    thongBao(
      'Đã đặt tên máy: ' +
        (await luuTenMay($('#ten-may').value)) +
        '. Điện thoại cùng tài khoản thấy tên mới sau ít giây',
    );
  } catch (er) {
    thongBao(er.message, true);
  }
});
// Hỏi đặt tên 1 lần: sau khi đăng nhập / đăng ký, hoặc lần đầu mở bản mới mà máy còn tên Windows (DESKTOP-…)
async function hoiTenMay(epHoi = false) {
  if ($('.hop-dk-nen') || (!epHoi && localStorage.getItem('ldhDaHoiTenMay'))) return;
  let c;
  try {
    c = (await goi('cai-dat')).cai_dat;
  } catch {
    return;
  }
  if (c.ten_may_dat) return;
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div class="hop-dk-nen" id="hop-ten-may" role="dialog" aria-modal="true" aria-labelledby="tm-tieu-de"><div class="hop-dk">
    <h2 id="tm-tieu-de">🏷 Đặt tên cho máy tính này</h2>
    <p class="goi-y-nho" style="margin:0 0 10px">Điện thoại hiển thị tên này để chọn đúng máy gửi video về. Hiện máy đang tên <b>${esc(c.ten_may)}</b>.</p>
    <input class="o-nhap" id="tm-ten" maxlength="40" placeholder="vd: Máy shop, Máy nhà, Máy kho">
    <div class="ten-may-goi-y" id="tm-goi-y"></div>
    <div class="hang-nut" style="margin-top:14px;justify-content:flex-end"><button type="button" class="nut" data-tm-sau>Để sau</button><button type="button" class="nut chinh" data-tm-luu>Lưu tên</button></div>
  </div></div>`,
  );
  const h = $('#hop-ten-may');
  veGoiYTenMay($('#tm-goi-y'), $('#tm-ten'));
  $('#tm-ten').value = goiYTenMay()[0];
  $('#tm-ten').select();
  const luu = async () => {
    try {
      const ten = await luuTenMay($('#tm-ten').value);
      h.remove();
      thongBao('Đã đặt tên máy: ' + ten);
      if ($('#ten-may')) $('#ten-may').value = ten;
    } catch (er) {
      thongBao(er.message, true);
    }
  };
  h.addEventListener('click', (e) => {
    if (e.target.closest('[data-tm-sau]')) {
      localStorage.setItem('ldhDaHoiTenMay', '1');
      h.remove();
    } else if (e.target.closest('[data-tm-luu]')) luu();
  });
  $('#tm-ten').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') luu();
  });
}
setTimeout(() => hoiTenMay(false), 6000);
// 🔑 Máy này chưa đăng nhập kênh nào của hồ sơ đang dùng (). Đăng nhập kênh lưu riêng từng máy: không chép cookie / hồ sơ trình duyệt giữa các máy.
// Chỉ xét kênh hồ sơ đang dùng (tick sẵn khi có video mới). Đăng nhập xong trang tự cập nhật: kênh đổi sang ✓, đủ hết thì báo xanh vài giây rồi ẩn.
const DA_THIEU_DN = new Set();
let duDnLuc = 0;
function theMayChuaDn(hs) {
  if (!hs) return '';
  const dung = (hs.kenh || []).filter((k) => hs.tich?.[k.id]);
  if (!dung.length) return '';
  const ten = (k) => esc(k.ten || TEN_NT_TC[k.nt] || k.nt);
  const thieu = dung.filter((k) => !k.ket_noi);
  for (const k of thieu) DA_THIEU_DN.add(k.id);
  if (!thieu.length) {
    const vua = dung.filter((k) => DA_THIEU_DN.has(k.id));
    if (!vua.length) return '';
    duDnLuc = duDnLuc || Date.now();
    if (Date.now() - duDnLuc > 12000) {
      DA_THIEU_DN.clear();
      duDnLuc = 0;
      return '';
    }
    return `<div class="the-may-dn xong">✓ Máy này đã đăng nhập đủ kênh: ${dung.map(ten).join(', ')}</div>`;
  }
  duDnLuc = 0;
  return (
    `<div class="the-may-dn"><b>🔑 Máy này chưa đăng nhập: ${thieu.map(ten).join(', ')}</b>` +
    '<div class="goi-y-nho">Đăng nhập kênh lưu riêng trên từng máy tính (an toàn, không chép sang máy khác). Hồ sơ shop, cài đặt vẫn giữ nguyên. Chưa đăng nhập thì video không lên kênh đó.</div>' +
    `<div class="hang-nut">${dung.map((k) => (k.ket_noi ? `<span class="the-may-dn-ok">✓ ${ten(k)}</span>` : nutDangNhapKenh(k, 'nut chinh nho').replace('🔑 Đăng nhập', '🔑 Đăng nhập ' + ten(k)))).join('')}</div></div>`
  );
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-may-dn]');
  if (!b) return;
  const kid = b.dataset.mayDn;
  const k = (TT?.ho_so || []).flatMap((h) => h.kenh || []).find((x) => x.id === kid);
  try {
    if (k && k.co_app && k.nt !== 'shopee' && k.cach !== 'trinh-duyet') {
      window.open(`/ket-noi/${kid}`, '_blank');
      thongBao(
        'Đăng nhập ĐÚNG tài khoản của kênh này và bấm Cho phép ở tab mới mở. Xong trang tự đổi sang ✓',
      );
    } else {
      nhanHoSo(await goi(`kenh/${kid}/dang-nhap-web`, {}));
      thongBao(
        'Đã mở cửa sổ đăng nhập của kênh: đăng nhập ĐÚNG tài khoản, xong cửa sổ tự đóng và trang tự đổi sang ✓',
      );
    }
  } catch (er) {
    thongBao(er.message, true);
  }
});
// Dưới thanh bước đăng nhập kênh (): đưa cửa sổ lên trước, báo lỗi mở cửa sổ + Thử lại, quá 3 phút thì gợi ý xác minh + Hủy / Thử lại
function phuKetNoi(k, i) {
  const w = k.dang_nhap_web || {};
  const id = esc(k.id);
  const thuLai = `<button class="nut chinh nho" data-thu-lai-dn="${id}">↻ Thử lại</button>`;
  const huy = `<button class="nut nho" data-huy-dn="${id}">✕ Hủy</button>`;
  if (w.khong_cua_so)
    return `<div class="hkn-phu loi">⚠ Không mở được cửa sổ đăng nhập.<div class="hang-nut">${thuLai}${huy}</div></div>`;
  const hien =
    i <= 1
      ? `<button class="nut nho" data-hien-cs="${id}" title="Cửa sổ đăng nhập bị che hoặc thu nhỏ: đưa lên trước mặt">📍 Hiện cửa sổ đăng nhập</button>`
      : '';
  if (w.goi_y_lau && i <= 1) {
    const ten =
      k.nt === 'youtube'
        ? 'Google'
        : k.nt === 'facebook'
          ? 'Facebook'
          : k.nt === 'tiktok'
            ? 'TikTok'
            : 'Shopee';
    return `<div class="hkn-phu">💡 ${ten} bắt xác minh? Làm theo trên cửa sổ đăng nhập (nhập mã gửi về điện thoại, bấm Có trên điện thoại, chọn ảnh…) rồi chờ, app tự nhận khi xong.<div class="hang-nut">${hien}${thuLai}${huy}</div></div>`;
  }
  return hien ? `<div class="hang-nut hkn-phu-nut">${hien}${huy}</div>` : '';
}
// 🎯 Chọn lại kênh (video chưa đăng vì kênh đang bật khác kênh đã chọn): mở Cài đặt đúng hồ sơ, cuộn tới kênh đó, nháy ô "Đăng vào"
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-chon-lai-kenh]');
  if (!b) return;
  const kid = b.dataset.chonLaiKenh;
  try {
    const hs = (TT?.ho_so || []).find((h) => (h.kenh || []).some((k) => k.id === kid));
    if (hs && hs.id !== TT.ho_so_chon) await chonHoSo(hs.id);
    moTab('cai-dat');
    await new Promise((r) => setTimeout(r, 300));
    const o =
      document.querySelector(`[data-dang-vao="${CSS.escape(kid)}"]`) ||
      document.querySelector(`[data-doc-dich="${CSS.escape(kid)}"]`);
    const the = o?.closest('.ket-noi');
    if (the) {
      the.scrollIntoView({ block: 'center', behavior: 'smooth' });
      the.classList.add('nhay-chon');
      setTimeout(() => the.classList.remove('nhay-chon'), 4000);
      o.focus?.();
    }
    thongBao(
      'Chọn đúng kênh ở ô "Đăng vào" (bấm ↻ Tải lại nếu thiếu kênh), rồi bấm Đăng lại ở video',
    );
  } catch (er) {
    thongBao(er.message, true);
  }
});
