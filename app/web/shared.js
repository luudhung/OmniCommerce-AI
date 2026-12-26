// Dùng chung cho giao diện máy tính và điện thoại.
export const NT = [
  { id: 'tiktok', ten: 'TikTok', chu: '♪' },
  { id: 'facebook', ten: 'Facebook', chu: 'f' },
  { id: 'youtube', ten: 'YouTube', chu: '▶' },
  { id: 'shopee', ten: 'Shopee', chu: 'S' },
];
// Nền tảng ghim được sản phẩm vào video (tối đa bao nhiêu cái), khớp src/publish-options.mjs › GHIM_TOI_DA
const GHIM_TOI_DA = { tiktok: 6, shopee: 6 };
// YouTube, Facebook: gắn link mua vào mô tả (khớp src/publisher.mjs › linkSanPham)
const LINK_SP = { youtube: true, facebook: true };
export const $ = (s, goc = document) => goc.querySelector(s);
export const $$ = (s, goc = document) => [...goc.querySelectorAll(s)];
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const ngu = (ms) => new Promise((r) => setTimeout(r, ms));

export function co(n) {
  n = Number(n) || 0;
  if (n >= 1073741824) return (n / 1073741824).toFixed(2) + ' GB';
  if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
  if (n >= 1024) return Math.round(n / 1024) + ' KB';
  return n + ' B';
}
export function giay(s) {
  s = Math.round(Number(s) || 0);
  const m = Math.floor(s / 60);
  return m ? `${m}:${String(s % 60).padStart(2, '0')}` : `${s} giây`;
}
export function luc(ms) {
  const d = new Date(ms);
  const gio = d.toLocaleTimeString(window.LDH_I18N?.language === 'en' ? 'en-GB' : 'vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return d.toDateString() === new Date().toDateString()
    ? gio
    : `${gio} ${d.getDate()}/${d.getMonth() + 1}`;
}

let henTb;
export function thongBao(chu, laLoi = false) {
  let el = $('.thong-bao-noi');
  if (!el) {
    el = document.createElement('div');
    el.className = 'thong-bao-noi';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = chu;
  // Lỗi đỏ: thêm nút báo lỗi này cho LDH (chỉ trang máy tính có hộp Báo lỗi)
  if (laLoi && window.__coGopY) {
    const b = document.createElement('button');
    b.className = 'tb-bao-loi';
    b.dataset.baoLoi = chu;
    b.textContent = 'Báo lỗi này';
    el.append(b);
  }
  el.classList.toggle('loi', laLoi);
  el.classList.add('hien');
  clearTimeout(henTb);
  henTb = setTimeout(() => el.classList.remove('hien'), laLoi ? 6000 : 3000);
}

const tenNt = (id) => NT.find((x) => x.id === id)?.ten || id;
const chuNt = (id) => NT.find((x) => x.id === id)?.chu || '';
const btNt = (id, co = 18) =>
  `<span class="bt ${id}" style="width:${co}px;height:${co}px;border-radius:50%;display:inline-grid;place-items:center;color:#fff;font-size:${Math.round(co * 0.55)}px;font-weight:800">${chuNt(id)}</span>`;
// Mỗi hồ sơ có bộ kênh riêng. Mã kênh = "<nền tảng>" hoặc "<nền tảng>-<mã>"; máy chủ gửi kèm danh sách kênh của từng video:
// job.kenh = [{ id, nt, ten, tai_khoan, ket_noi, ngoai }] (ngoai: kênh không còn trong hồ sơ, chỉ để xem bài đã đăng)
export const ntCua = (kid) => String(kid || '').split('-')[0];
export const kenhCua = (job) =>
  job?.kenh || NT.map((x) => ({ id: x.id, nt: x.id, ten: x.ten, ket_noi: true }));
const tenKenh = (job, kid) => kenhCua(job).find((k) => k.id === kid)?.ten || tenNt(ntCua(kid));
export const bieuKenh = (k, co = 18) => `${btNt(k.nt, co)}${esc(k.ten)}`;
const hhmm = (d) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const dauNgay = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
const lechNgay = (ms) => Math.round((dauNgay(new Date(ms)) - dauNgay(new Date())) / 86400000);
const THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

// Giờ hẹn viết gọn: "19:00 hôm nay", "07:00 ngày mai", "20:00 T5 10/12"
export function gioHen(ms) {
  const d = new Date(ms);
  const lech = lechNgay(ms);
  if (lech === 0) return `${hhmm(d)} hôm nay`;
  if (lech === 1) return `${hhmm(d)} ngày mai`;
  if (lech === -1) return `${hhmm(d)} hôm qua`;
  return `${hhmm(d)} ${THU[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}
function ngayHen(ms) {
  const d = new Date(ms);
  const lech = lechNgay(ms);
  const ngay = `${THU[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
  return lech === 0 ? `Hôm nay · ${ngay}` : lech === 1 ? `Ngày mai · ${ngay}` : ngay;
}
// Giá trị cho ô <input type="datetime-local"> theo giờ máy
function oDatetime(ms) {
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// Video đã tải lên và hẹn giờ ngay trên nền tảng nhưng chưa tới giờ lên bài
const choLenBai = (d) => d?.trang_thai === 'xong' && d.hen_tren_nt && d.hen_luc > Date.now();

// ---------- Khung "AI đang suy nghĩ": bộ não mạch điện chạy xung + thanh tải sáng ----------
(function themCssNao() {
  if (typeof document === 'undefined' || document.getElementById('css-nao-ai')) return;
  const s = document.createElement('style');
  s.id = 'css-nao-ai';
  s.textContent = `
.nao-ai{display:flex;align-items:center;gap:12px;padding:10px 14px;margin:6px 0 4px;border-radius:14px;max-width:460px;
  background:linear-gradient(135deg,#1b1530,#2a1a3f 55%,#3a1d2c);color:#fff;box-shadow:0 6px 22px rgba(59,130,246,.18)}
.nao-ai svg{flex:0 0 46px;width:46px;height:46px;filter:drop-shadow(0 0 6px rgba(96,165,250,.7))}
.nao-ai .vien{fill:none;stroke:#60a5fa;stroke-width:1.6;opacity:.55}
.nao-ai .mach{fill:none;stroke:#ffd27a;stroke-width:1.5;stroke-linecap:round;stroke-dasharray:4 30;animation:nao-xung 1.6s linear infinite}
.nao-ai .mach.b{animation-delay:-.5s;stroke:#38bdf8}.nao-ai .mach.c{animation-delay:-1s;stroke:#93c5fd}
.nao-ai .nut-m{fill:#ffd27a;animation:nao-nhay 1.2s ease-in-out infinite}
.nao-ai .nut-m.b{animation-delay:-.4s}.nao-ai .nut-m.c{animation-delay:-.8s}
.nao-ai .than{flex:1;min-width:0}
.nao-ai .chu{font-size:13px;font-weight:600;display:flex;justify-content:space-between;gap:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nao-ai .chu small{opacity:.8;font-weight:500}
.nao-ai .ray{position:relative;height:7px;margin-top:7px;border-radius:9px;background:rgba(255,255,255,.12);overflow:hidden}
.nao-ai .ray i{position:absolute;left:0;top:0;bottom:0;border-radius:9px;background:linear-gradient(90deg,#3b82f6,#60a5fa,#ffd27a);
  box-shadow:0 0 10px #60a5fa;transition:width .8s}
.nao-ai .ray i::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,transparent,rgba(255,255,255,.75),transparent);
  transform:translateX(-100%);animation:nao-sang 1.3s ease-in-out infinite}
.nao-ai .ray.vo-han i{width:38%!important;animation:nao-chay 1.5s ease-in-out infinite}
@keyframes nao-xung{to{stroke-dashoffset:-34}}
@keyframes nao-nhay{0%,100%{opacity:.25;r:1.6}50%{opacity:1;r:2.6}}
@keyframes nao-sang{to{transform:translateX(100%)}}
@keyframes nao-chay{0%{left:-38%}100%{left:100%}}
@media (prefers-reduced-motion:reduce){.nao-ai *{animation:none!important}}`;
  document.head.appendChild(s);
})();
// pt: số % (0–100); bỏ trống = chưa biết bao lâu, thanh sáng chạy qua lại
export function naoAi(chu, pt = null) {
  const co = Number.isFinite(pt);
  return `<div class="nao-ai" role="status" aria-live="polite"><svg viewBox="0 0 48 48" aria-hidden="true">
<path class="vien" d="M24 7c-4-3-10-2-12 3-4 0-7 4-6 8-3 3-3 8 0 11-1 5 3 9 8 9 2 4 7 5 10 2 3 3 8 2 10-2 5 0 9-4 8-9 3-3 3-8 0-11 1-4-2-8-6-8-2-5-8-6-12-3z"/>
<path class="vien" d="M24 7v34"/>
<path class="mach" d="M24 12h-6l-4 5h-5M24 20h-9l-3 4M24 30h-7l-3 4h-4"/>
<path class="mach b" d="M24 15h7l4-4h3M24 25h10l3 3h3M24 34h6l3 4"/>
<path class="mach c" d="M18 12v-3M15 20v5l-4 3M31 15v6l4 3M30 34v-5"/>
<circle class="nut-m" cx="9" cy="17" r="2"/><circle class="nut-m b" cx="38" cy="11" r="2"/><circle class="nut-m c" cx="40" cy="28" r="2"/>
<circle class="nut-m b" cx="10" cy="34" r="2"/><circle class="nut-m" cx="33" cy="38" r="2"/><circle class="nut-m c" cx="12" cy="24" r="2"/>
</svg><div class="than"><div class="chu"><span>🧠 ${esc(chu)}</span>${co ? `<small>${Math.round(pt)}%</small>` : ''}</div>
<div class="ray${co ? '' : ' vo-han'}"><i style="width:${co ? Math.max(3, pt) : 38}%"></i></div></div></div>`;
}

// Nút nhỏ tròn cạnh viên nền tảng (✕ hủy đăng, ⟳ đăng lại)
const NUT_TRON =
  'border:0;width:26px;height:26px;border-radius:50%;padding:0;margin-left:4px;cursor:pointer;display:inline-grid;place-items:center;vertical-align:middle';
const SVG_LAI =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1a73e8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 1-15.3 6.4"/><path d="M3 12A9 9 0 0 1 18.3 5.6"/><polyline points="18.5 1.5 18.5 5.8 14.2 5.8"/><polyline points="5.5 22.5 5.5 18.2 9.8 18.2"/></svg>';
const SVG_LAI_MAU = SVG_LAI.replace('stroke="#1a73e8"', 'stroke="currentColor"');
const nutHuy = (job, k) =>
  `<button type="button" class="khoi-nut" data-huy-nt="${esc(job.id)}" data-kenh="${esc(k.id)}" data-ten="${esc(k.ten)}" title="Hủy đăng ${esc(k.ten)}" aria-label="Hủy đăng" style="font:800 13px/1 Arial">✕</button>`;
// 🔑 Kênh chưa đăng nhập trên máy này: nút mở đúng cửa sổ đăng nhập của kênh (máy tính)
export const nutDangNhapKenh = (k, lop = 'khoi-nut') =>
  `<button type="button" class="${lop}" data-may-dn="${esc(k.id)}" title="Mở cửa sổ đăng nhập ${esc(k.ten)} trên máy này">🔑 Đăng nhập</button>`;
// Sai kênh / chưa chọn kênh: mở Cài đặt › kênh đó để chọn lại nơi đăng
export const nutChonLaiKenh = (k, lop = 'khoi-nut') =>
  `<button type="button" class="${lop}" data-chon-lai-kenh="${esc(k.id)}" title="Mở Cài đặt, chọn lại kênh / Trang để đăng">🎯 Chọn lại kênh</button>`;
const nutDangLaiNt = (job, k) =>
  `<button type="button" class="khoi-nut" data-dang-nt="${esc(job.id)}" data-kenh="${esc(k.id)}" data-ten="${esc(k.ten)}" title="Đăng lại lên ${esc(k.ten)}" aria-label="Đăng lại">${SVG_LAI_MAU}</button>`;
// Link đúng 1 video (không phải trang kênh / Studio / trang thước phim chung)
export const laLinkVideo = (u) =>
  /tiktok\.com\/@[^/]+\/(video|photo)\/\d+|facebook\.com\/(reel\/\d+|[^?]*\/videos\/\d+|watch\/?\?v=\d+)|youtu\.be\/[\w-]{11}|youtube\.com\/(watch\?v=|shorts\/)[\w-]{11}/i.test(
    String(u || ''),
  );
const menuNt = (job, k, tt) =>
  `data-menu-nt="${esc(job.id)}" data-kenh="${esc(k.id)}" data-ten="${esc(k.ten)}" data-tt="${esc(tt)}" data-cach="${esc(k.cach || '')}"${job.dang?.[k.id]?.anh_loi ? ' data-anh="1"' : ''} style="cursor:pointer"`;

export function nhanTrangThai(job, laPc = false) {
  const quay = '<span class="cham-quay"></span>';
  switch (job.trang_thai) {
    case 'dang-tai':
      return job.tam_dung
        ? '<span class="huy-hieu vang">⏸ Đã tạm dừng</span>'
        : `<span class="huy-hieu lam">${quay} Đang nhận file</span>`;
    case 'cho-xu-ly':
      return job.buoc === 'Chờ AI'
        ? naoAi('AI chuẩn bị đọc video')
        : `<span class="huy-hieu xam">${esc(job.buoc || 'Chờ xử lý')}</span>`;
    case 'dang-xu-ly':
      return naoAi(job.buoc || 'AI đang làm việc', job.tien_do || 0);
    case 'cho-duyet':
      if (job.ai_loi) return '<span class="huy-hieu do">AI chưa viết được</span>';
      {
        const dd = Object.values(job.dang || {});
        if (dd.length && dd.every((x) => x?.trang_thai === 'xong')) {
          const ts = Math.max(...dd.map((x) => Number(x.luc) || 0));
          const p2 = (n) => String(n).padStart(2, '0');
          const t = ts ? new Date(ts) : null;
          return `<span class="huy-hieu xanh-xong" title="Đã đăng xong tất cả kênh đã chọn">✓ Đã đăng${t ? ` · ${p2(t.getHours())}:${p2(t.getMinutes())} ${p2(t.getDate())}/${p2(t.getMonth() + 1)}` : ''}</span>`;
        }
      }
      return job.canh_bao
        ? '<span class="huy-hieu vang">Cần xem lại</span>'
        : '<span class="huy-hieu cam">Chờ đăng</span>';
    case 'da-hen': {
      // giờ + ngày đăng sớm nhất của video (chữ xám mờ cạnh nhãn)
      const ts = Object.values(job.dang || {})
        .map((d) => Number(d?.hen_luc) || 0)
        .filter((x) => x > 0)
        .sort((a, b) => a - b)[0];
      const p2 = (n) => String(n).padStart(2, '0');
      const t = ts ? new Date(ts) : null;
      return `<span class="huy-hieu tim">📅 Đã hẹn giờ</span>${t ? ` <span class="gio-hen-mo">${p2(t.getHours())}:${p2(t.getMinutes())} · ${p2(t.getDate())}/${p2(t.getMonth() + 1)}/${t.getFullYear()}</span>` : ''}`;
    }
    case 'dang-dang': {
      // Kênh đăng bằng trình duyệt đang chạy: bấm vào là cửa sổ Chrome đang đăng nhảy lên trước mặt
      const k = kenhCua(job).find(
        (x) => x.cach === 'trinh-duyet' && job.dang?.[x.id]?.trang_thai === 'dang',
      );
      if (laPc) {
        const kd =
          k || kenhCua(job).find((x) => ['dang', 'cho'].includes(job.dang?.[x.id]?.trang_thai));
        const vien = kd
          ? `<span class="huy-hieu lam" ${menuNt(job, kd, job.dang[kd.id].trang_thai)} title="Bấm để chọn: mở cửa sổ đăng, Trung tâm chỉ huy, đã đăng tay, hủy">${quay} Đang đăng${k ? ' 👁' : ''} ▾</span>`
          : `<span class="huy-hieu lam">${quay} Đang đăng</span>`;
        return (
          vien +
          ` <button type="button" class="nut nho" data-huy-tat-ca="${esc(job.id)}" title="Dừng mọi kênh còn đang đăng của video này" style="padding:2px 9px;color:#d93025">✕ Hủy tất cả</button>`
        );
      }
      return k
        ? `<span class="huy-hieu lam" data-xem-cb="${esc(k.id)}" title="Bấm để xem cửa sổ đang đăng" style="cursor:pointer">${quay} Đang đăng 👁</span>`
        : `<span class="huy-hieu lam">${quay} Đang đăng</span>`;
    }
    case 'xong':
      return Object.values(job.dang || {}).some(choLenBai)
        ? '<span class="huy-hieu tim">📅 Đã hẹn trên nền tảng</span>'
        : '<span class="huy-hieu xanh">✓ Đã đăng xong</span>';
    case 'loi':
      return '<span class="huy-hieu do">Lỗi</span>';
    case 'da-luu':
      return job.chi_chuyen
        ? '<span class="huy-hieu xanh">📥 Đã nhận về máy (chỉ chuyển)</span>'
        : '<span class="huy-hieu xanh">✓ Đã lưu vào máy</span>';
    default:
      return `<span class="huy-hieu xam">${esc(job.trang_thai)}</span>`;
  }
}

export function chipNt(job, laPc = false) {
  if (job.loai !== 'video') return '';
  return kenhCua(job)
    .map((k) => {
      const nt = { id: k.nt, chu: chuNt(k.nt), ten: esc(k.ten) };
      const d = job.dang?.[k.id];
      if (
        !(job.nen_tang?.[k.id] && !k.ngoai) &&
        (!d || !['xong', 'dang', 'cho', 'hen'].includes(d.trang_thai))
      )
        return ''; // bỏ tích: không hiện chip (trừ khi đã đăng / đang đăng / đã hẹn)
      const tt = d?.trang_thai || 'chua';
      let lop = tt;
      let chu =
        {
          xong: 'Đã đăng',
          loi: 'Lỗi',
          dang: 'Đang đăng',
          cho: 'Chờ lượt',
          chua: 'Chưa đăng',
        }[tt] || tt;
      let tieuDe = d?.loi || d?.ghi_chu || '';
      if (tt === 'hen') {
        chu = `Hẹn ${gioHen(d.hen_luc)}`;
        tieuDe = d.doi_tu
          ? `Lỡ giờ hẹn ${gioHen(d.doi_tu)}, đã dời sang giờ này`
          : d.kieu === 'chon'
            ? 'Giờ bạn tự chọn'
            : 'Giờ phần mềm tự xếp';
      } else if (choLenBai(d)) {
        lop = 'hen';
        chu = `Đã hẹn ${gioHen(d.hen_luc)}`;
        tieuDe = tieuDe || 'Đã tải lên, nền tảng tự cho lên bài đúng giờ (tắt máy vẫn lên)';
      } else if ((tt === 'cho' || tt === 'dang') && d.day_nt) {
        chu = `${tt === 'dang' ? 'Đang tải lên' : 'Chờ tải lên'}, hẹn ${gioHen(d.hen_luc)}`;
      } else if (tt === 'loi' && d.lech_kenh) {
        chu = 'Chưa đăng: sai kênh';
        lop = 'chua-dn';
      } else if (tt === 'loi' && d.chua_dn) {
        chu = 'Máy này chưa đăng nhập';
        lop = 'chua-dn';
      } else if (tt === 'loi') {
        chu = d.dung_lau
          ? 'Lỗi: đứng quá lâu'
          : d.da_huy
            ? 'Đã hủy'
            : d.gian_doan
              ? 'Bị gián đoạn'
              : 'Lỗi';
        if (d.da_huy && !d.dung_lau) lop = 'huy';
      }
      if (laPc && (tt === 'dang' || tt === 'cho' || tt === 'loi')) {
        // Máy tính: bấm viên mở menu (cửa sổ đăng, Trung tâm chỉ huy, đã đăng tay, hủy); bên cạnh ✕ hủy (đang đăng) hoặc ⟳ đăng lại (lỗi / đã hủy)
        // Chờ lượt: dòng nhỏ nói đang chờ video nào
        const giaiThich =
          tt === 'cho' && d.cho_sau && d.cho_sau_id !== job.id
            ? `<small style="display:block;font-size:11px;font-weight:500;opacity:.8;margin-top:1px">đang chờ "${esc(d.cho_sau)}" đăng ${nt.ten} xong${d.thu_tu > 1 ? ` · thứ ${d.thu_tu} trong hàng` : ''}</small>`
            : '';
        const nd = `<span class="bt ${nt.id}">${nt.chu}</span>${nt.ten}: ${esc(chu)}${tt === 'dang' ? ' <span class="cham-quay"></span>' : ''} ▾${giaiThich}`;
        // 1 khối liền: [viên mở menu | ✕ hủy hoặc ⟳ đăng lại] cùng màu viên
        return `<span class="chip-nt khoi ${lop}"${giaiThich ? ' data-cho-sau="1"' : ''}><span class="khoi-than" ${menuNt(job, k, tt)} title="${esc(tieuDe || 'Bấm để chọn việc')}">${nd}</span>${tt === 'loi' ? (d.lech_kenh ? nutChonLaiKenh(k) : d.chua_dn ? nutDangNhapKenh(k) : nutDangLaiNt(job, k)) : nutHuy(job, k)}</span>`;
      }
      const noiDung = `<span class="bt ${nt.id}">${nt.chu}</span>${nt.ten}: ${esc(chu)}${tt === 'dang' ? ' <span class="cham-quay"></span>' : ''}`;
      if (tt === 'xong') {
        // 1 khối liền: [viên mở ĐÚNG video vừa đăng | ⟳ đăng lại] cùng màu xanh, co cửa sổ không rơi nút xuống dòng
        // Đã đăng: KHÔNG có nút ⟳ ngoài viên (tránh bấm nhầm đăng trùng). Máy tính: ▾ mở menu (tìm lại link, đăng lại có hỏi)
        const lai = laPc
          ? `<button type="button" class="khoi-nut" ${menuNt(job, k, 'xong')} data-link="${esc(laLinkVideo(d.link) || (k.nt === 'shopee' && d.link) ? d.link : '')}" title="Thêm: tìm lại link, đăng lại" aria-label="Thêm">▾</button>`
          : '';
        const than =
          laLinkVideo(d.link) || (k.nt === 'shopee' && d.link)
            ? `<a class="khoi-than" href="${esc(d.link)}" target="_blank" rel="noopener" ${k.cach === 'trinh-duyet' ? `data-mo-cb="${esc(k.id)}"` : ''} title="${esc(tieuDe) || 'Mở video vừa đăng'}">${noiDung} <span class="tich-xanh" aria-hidden="true">✓</span></a>`
            : `<button type="button" class="khoi-than" ${laPc && k.cach === 'trinh-duyet' ? `data-tim-link="${esc(job.id)}" data-kenh="${esc(k.id)}" data-ten="${esc(k.ten)}" title="Bấm để mở trang video của kênh (phần mềm đang tự lấy link, có là tự gắn)"` : `title="${esc(tieuDe) || 'Đã đăng'}"`}>${noiDung}</button>`;
        return `<span class="chip-nt khoi ${lop}">${than}${lai}</span>`;
      }
      // Điện thoại: lượt lỗi có nút ⟳ Đăng lại ngay cạnh
      if (!laPc && tt === 'loi' && (d.chua_dn || d.lech_kenh))
        return `<span class="chip-nt ${lop}" title="Đăng nhập kênh này trên máy tính đó, hoặc gửi sang máy khác đã đăng nhập">${noiDung}</span>`;
      if (!laPc && tt === 'loi')
        return `<span class="chip-nt ${lop}" title="${esc(d.loi || tieuDe || '')}">${noiDung}<button type="button" class="nut-dl-dt" data-dt-dang-lai="${esc(job.id)}" data-kenh="${esc(k.id)}" data-ten="${esc(k.ten)}">⟳ Đăng lại</button></span>`;
      if (tt === 'dang' && k.cach === 'trinh-duyet')
        return `<span class="chip-nt ${lop}" data-xem-cb="${esc(k.id)}" title="Bấm để xem cửa sổ đang đăng" style="cursor:pointer">${noiDung}</span>`;
      return `<span class="chip-nt ${lop}" title="${esc(tieuDe)}">${noiDung}</span>`;
    })
    .join(' ');
}

export function loiNt(job, laPc = false) {
  return kenhCua(job)
    .map((k) => {
      const nt = { ten: esc(k.ten) };
      const d = job.dang?.[k.id];
      if (d?.trang_thai === 'loi' && d.lech_kenh)
        return `<div class="hop-canh-bao hop-chua-dn">⚠️ <b>${nt.ten}:</b> ${esc(d.loi)}${laPc ? ' ' + nutChonLaiKenh(k, 'nut chinh nho') : ' Chọn lại kênh trên máy tính rồi đăng lại.'}</div>`;
      if (d?.trang_thai === 'xong' && d.sai_kenh)
        return `<div class="hop-loi">🚨 <b>${nt.ten}:</b> ${esc(d.sai_kenh)}</div>`;
      if (d?.trang_thai === 'loi' && d.chua_dn)
        return `<div class="hop-canh-bao hop-chua-dn">🔑 <b>${nt.ten}:</b> ${esc(d.loi)}${laPc ? ' ' + nutDangNhapKenh(k, 'nut chinh nho') : ' Đăng nhập kênh này trên máy tính đó, hoặc chọn máy khác đã đăng nhập.'}</div>`;
      if (d?.trang_thai === 'loi')
        return `<div class="hop-loi"><b>${nt.ten}:</b> ${esc(d.loi)}</div>`;
      if (d?.trang_thai === 'xong' && d.ghi_chu && !/chuột bay/i.test(d.ghi_chu))
        return `<div class="hop-canh-bao"><b>${nt.ten}:</b> ${esc(d.ghi_chu)}</div>`;
      if (d?.trang_thai === 'hen' && d.doi_tu)
        return `<div class="hop-canh-bao"><b>${nt.ten}:</b> lỡ giờ hẹn ${gioHen(d.doi_tu)} vì phần mềm không chạy lúc đó, đã dời sang ${gioHen(d.hen_luc)}</div>`;
      return '';
    })
    .join('');
}

// Câu mở đầu để hiện tóm tắt trên thẻ video
export const cauMoDau = (job) => {
  const n = job.noi_dung?.tiktok || job.noi_dung?.facebook || job.noi_dung?.youtube || {};
  return n.hook || n.tieu_de || '';
};

// Chữ đăng thật (ghép giống phía máy chủ, src/publisher.mjs) để xem trước
//   YouTube: tiêu đề vào ô tiêu đề; mô tả = hook + mô tả + hashtag
//   TikTok, Facebook: 1 ô chữ = hook, tiêu đề, mô tả, hashtag
export function chuXemTruoc(n, ntId, job) {
  const gon = (s) => String(s || '').trim();
  const tag = (n.hashtag || []).join(' ');
  const hook = gon(n.hook);
  if (ntId === 'youtube') {
    const tt = job.thong_tin || {};
    const ngan = tt.giay > 0 && tt.giay <= 180 && tt.cao >= tt.rong;
    let td = (gon(n.tieu_de) || hook || String(job.ten || 'video').replace(/\.[^.]+$/, ''))
      .replace(/[<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (ngan && !/#shorts/i.test(td) && [...td].length <= 91) td += ' #Shorts';
    td = [...td].slice(0, 100).join('');
    const tagMoTa = (tag + (ngan && !/#shorts/i.test(tag) ? ' #Shorts' : '')).trim();
    const moTa = [gon(n.tieu_de) ? hook : '', gon(n.mo_ta), tagMoTa]
      .filter(Boolean)
      .join('\n\n')
      .replace(/[<>]/g, '');
    return `TIÊU ĐỀ: ${td}\n\n${moTa}`;
  }
  if (ntId === 'shopee') {
    // Giống src/publisher.mjs › chuShopee: tối đa 150 ký tự tính cả hashtag
    const g = (s) =>
      String(s || '')
        .replace(/\s+/g, ' ')
        .trim();
    const dai = (s) => [...s].length;
    let chu = '';
    for (const s of [g(n.hook), g(n.mo_ta), g(n.tieu_de)]) {
      if (!s || chu.toLowerCase().includes(s.toLowerCase())) continue;
      const moi = chu ? `${chu} ${s}` : s;
      if (dai(moi) <= 138) chu = moi;
      else if (!chu)
        chu =
          [...s]
            .slice(0, 138)
            .join('')
            .replace(/\s+\S*$/, '') + '…';
    }
    for (const h of n.hashtag || []) {
      const moi = `${chu} ${h}`.trim();
      if (dai(moi) <= 150) chu = moi;
    }
    return [...chu].slice(0, 150).join('');
  }
  const dong = [];
  for (const s of [hook, gon(n.tieu_de), gon(n.mo_ta)])
    if (s && !dong.some((x) => x.toLowerCase() === s.toLowerCase())) dong.push(s);
  return dong.join('\n') + (tag ? `\n\n${tag}` : '');
}

// ---------- Bộ soạn nội dung 3 nền tảng: tiêu đề, hook, mô tả, hashtag + đăng ngay / hẹn giờ ----------
export function boSoan(job, goi, urlBia = null, { xemVideo, xemBia } = {}) {
  const el = document.createElement('div');
  el.className = 'soan';
  let nd = structuredClone(job.noi_dung || {});
  let nenTang = { ...job.nen_tang };
  let luuMd = false; // chủ shop đổi tích nền tảng: lưu làm mặc định của shop
  let tuyChon = structuredClone(job.tuy_chon || {});
  let biaChon = job.bia_chon || 0;
  let soBiaCu = job.bia_v;
  let dangXem = ntCua(kenhCua(job).find((k) => nenTang[k.id] && !k.ngoai)?.id || 'tiktok');
  let ban = false;
  let jobHienTai = job;
  let hoSoCu = job.ho_so;
  let moHen = false;
  let luotHen = 0;
  const nutChep = (o, ten) =>
    `<button type="button" class="nut nho" data-chep="${o}" title="Chép ${ten}">📋</button>`;

  el.innerHTML = `
    <div class="video-duyet" hidden>
      <label class="nhan">Video xem trước</label>
      <video controls playsinline preload="metadata" aria-label="Phát bản video đang duyệt"></video>
      <p class="hop-loi loi-video-duyet" hidden>Chưa mở được video. Kiểm tra kết nối với máy tính và thử mở lại bản duyệt.</p>
    </div>
    <div class="tab-nt"></div>
    <label class="nhan">Tiêu đề <span class="goi-y-nho">(video nói về gì, có từ khóa)</span> <span class="dem-ky-tu dem-td"></span></label>
    <div class="o-kem"><input class="o-nhap td" maxlength="300">${nutChep('td', 'tiêu đề')}</div>
    <label class="nhan">Hook <span class="goi-y-nho">(câu mở đầu làm người xem dừng lướt)</span> <span class="dem-ky-tu dem-hk"></span></label>
    <div class="o-kem"><input class="o-nhap hk" maxlength="300">${nutChep('hk', 'hook')}</div>
    <div class="goi-y-td"></div>
    <label class="nhan">Mô tả</label>
    <div class="o-kem"><textarea class="o-nhap mt" rows="4" maxlength="5000"></textarea>${nutChep('mt', 'mô tả')}</div>
    <label class="nhan">Hashtag <span class="goi-y-nho">(cách nhau bằng dấu cách)</span></label>
    <div class="o-kem"><input class="o-nhap ht" maxlength="600">${nutChep('ht', 'hashtag')}</div>
    <div class="nhan nhan-kem"><span>Xem trước bài đăng</span><button type="button" class="nut nho n-chep-het">📋 Chép cả bài</button></div>
    <div class="xem-truoc"></div>
    <label class="nhan">Đăng lên <span class="goi-y-nho nhan-ho-so"></span></label>
    <div class="bia-mau"></div>
    <div class="chon-nt"></div>
    <div class="tuy-chon-nt"></div>
    <div class="hang-nut" style="margin-top:12px">
      <button type="button" class="nut chinh n-tu-dong" title="Phần mềm tự quyết từng kênh: đang giờ vàng thì đăng ngay, chưa tới thì hẹn đúng giờ vàng kế tiếp, nối tiếp / chèn vào lịch cho hợp lý">🤖 Đăng tự động</button>
      <button type="button" class="nut n-dang">🚀 Đăng ngay</button>
      <button type="button" class="nut n-hen">📅 Hẹn giờ</button>
      <button type="button" class="nut n-luu">Lưu nội dung</button>
      <button type="button" class="nut nhe n-ai">✨ AI viết lại</button>
    </div>
    <fieldset class="duyet-dt" hidden>
      <legend>Duyệt bài đăng</legend>
      <label><input type="checkbox" name="video"> Đã xem video</label>
      <label><input type="checkbox" name="bia"> Đồng ý ảnh bìa đã chọn</label>
      <label><input type="checkbox" name="caption"> Đồng ý tiêu đề, caption và hashtag của các kênh đã chọn</label>
      <button type="button" class="nut chinh n-duyet-dang">Duyệt và đăng</button>
    </fieldset>
    <div class="hen-gio" hidden></div>
    <div class="ai-lai" hidden style="margin-top:10px">
      <input class="o-nhap yc" placeholder="Muốn AI viết khác thế nào? vd: vui hơn, nhấn mạnh freeship, ngắn gọn hơn">
      <div class="hang-nut" style="margin-top:8px"><button type="button" class="nut chinh nho n-ai-gui">Viết lại</button><button type="button" class="nut nho n-ai-huy">Thôi</button></div>
    </div>`;

  const duyet = $('.duyet-dt', el);
  const player = $('.video-duyet video', el);
  const duyetVideo = $('input[name="video"]', duyet);
  const duyetBia = $('input[name="bia"]', duyet);
  const duyetCaption = $('input[name="caption"]', duyet);
  function hienDuyet() {
    const canDuyet = jobHienTai.dt_cho_duyet;
    const coBan = Boolean(jobHienTai.ban_duyet && xemVideo);
    duyet.hidden = !canDuyet || !coBan;
    for (const selector of ['.n-dang', '.n-tu-dong', '.n-hen']) $(selector, el).hidden = canDuyet;
    if (canDuyet) {
      moHen = false;
      $('.hen-gio', el).hidden = true;
    }
    const src =
      xemVideo && (coBan || (jobHienTai.studio?.xong && !canDuyet)) ? xemVideo(jobHienTai) : '';
    $('.video-duyet', el).hidden = !src;
    if (src && player.getAttribute('src') !== src) {
      duyetVideo.disabled = true;
      duyetVideo.checked = false;
      $('.loi-video-duyet', el).hidden = true;
      player.src = src;
    }
  }
  player.addEventListener('loadedmetadata', () => {
    duyetVideo.disabled = false;
  });
  player.addEventListener('error', () => {
    duyetVideo.checked = false;
    duyetVideo.disabled = true;
    $('.loi-video-duyet', el).hidden = false;
  });
  el.addEventListener('input', (e) => {
    if (!e.target.closest('.duyet-dt')) duyetCaption.checked = false;
  });

  const td = $('.td', el);
  const hk = $('.hk', el);
  const mt = $('.mt', el);
  const ht = $('.ht', el);
  const O = {
    td: [td, 'tiêu đề'],
    hk: [hk, 'hook'],
    mt: [mt, 'mô tả'],
    ht: [ht, 'hashtag'],
  };
  const kenhDang = () => kenhCua(jobHienTai).filter((k) => !k.ngoai);
  const ntChon = () =>
    kenhDang()
      .filter((k) => nenTang[k.id] && (k.ket_noi || jobHienTai.dang?.[k.id]?.trang_thai === 'xong'))
      .map((k) => k.id); // kênh chưa kết nối không bao giờ tính là đã chọn
  const tenK = (kid) => tenKenh(jobHienTai, kid);
  // Gửi lên máy chủ: kênh chưa kết nối luôn là false (không lưu làm mặc định, không báo thiếu kênh)
  const nenTangGui = () =>
    Object.fromEntries(
      Object.entries(nenTang).map(([kid, v]) => {
        const k = kenhCua(jobHienTai).find((x) => x.id === kid);
        return [
          kid,
          Boolean(v) &&
            (!k || k.ngoai || k.ket_noi || jobHienTai.dang?.[kid]?.trang_thai === 'xong'),
        ];
      }),
    );

  function veTab() {
    // Mỗi nền tảng: ô tích riêng (đăng / không đăng video này) + nút tên (mở phần sửa tiêu đề, nội dung riêng như cũ)
    $('.tab-nt', el).innerHTML = NT.map((x) => {
      const ks = kenhDang().filter((k) => k.nt === x.id);
      const duoc = ks.filter((k) => k.ket_noi && jobHienTai.dang?.[k.id]?.trang_thai !== 'xong');
      const tich = ks.some(
        (k) => nenTang[k.id] && (k.ket_noi || jobHienTai.dang?.[k.id]?.trang_thai === 'xong'),
      ); // kênh chưa kết nối: ô khóa thì luôn hiện chưa tích (trước đây tích sẵn + khóa = không bỏ tích được)
      const o = ks.length
        ? `<label class="tab-tich" title="${duoc.length ? (tich ? 'Bỏ tích: không đăng video này lên ' : 'Tích: đăng video này lên ') + x.ten : 'Kênh ' + x.ten + ' chưa kết nối / đã đăng'}"><input type="checkbox" data-tab-tich="${x.id}" ${tich ? 'checked' : ''} ${duoc.length ? '' : 'disabled'}></label>`
        : '';
      return `<span class="tab-o ${ks.length && !tich ? 'bo-tich' : ''}">${o}<button type="button" data-nt="${x.id}" class="${x.id === dangXem ? 'dang-chon' : ''}">${btNt(x.id, 16)}${x.ten}</button></span>`;
    }).join('');
  }
  function veO() {
    const n = nd[dangXem] || {};
    td.value = n.tieu_de || '';
    hk.value = n.hook || '';
    mt.value = n.mo_ta || '';
    ht.value = (n.hashtag || []).join(' ');
    veDem();
    veXemTruoc();
  }
  function veDem() {
    const dem = (o, gh) => {
      const n = [...o.value].length;
      return `<span style="color:${n > gh ? 'var(--do)' : 'inherit'}">${n}/${gh}</span>`;
    };
    $('.dem-td', el).innerHTML = dem(
      td,
      dangXem === 'youtube' ? 100 : dangXem === 'shopee' ? 50 : 70,
    );
    $('.dem-hk', el).innerHTML = dem(hk, dangXem === 'shopee' ? 60 : 80);
  }
  function veXemTruoc() {
    const chu = chuXemTruoc(nd[dangXem] || {}, dangXem, jobHienTai);
    $('.xem-truoc', el).textContent = chu;
    if (dangXem === 'shopee')
      $('.xem-truoc', el).insertAdjacentHTML(
        'beforeend',
        `<div class="goi-y-nho" style="margin-top:6px">${[...chu].length}/150 ký tự · Shopee Video chỉ nhận 150 ký tự (tính cả hashtag): phần mềm tự rút gọn, hashtag nào không vừa thì bỏ.</div>`,
      );
  }
  function veGoiY() {
    const ds = jobHienTai.goi_y_tieu_de || [];
    $('.goi-y-td', el).innerHTML = ds.length
      ? ds
          .map(
            (s, i) =>
              `<button type="button" data-i="${i}" title="Bấm để dùng câu này làm hook">💡 ${esc(s)}</button>`,
          )
          .join('')
      : '';
  }
  function veChonNt() {
    const ds = kenhDang();
    $('.chon-nt', el).innerHTML = ds.length
      ? ds
          .map((x) => {
            const d = jobHienTai.dang?.[x.id];
            const daXong = d?.trang_thai === 'xong';
            const them = daXong ? ' ✓' : '';
            if (!x.ket_noi && !daXong) {
              // Chưa kết nối: ô mờ, không tick được; nút "Kết nối ngay" bấm vào là mở đăng nhập
              return `<span style="display:inline-flex;flex-direction:column;align-items:center;gap:1px;vertical-align:top"><label title="Phải đăng nhập để đăng video" data-chua-noi="${esc(x.id)}" data-ten="${esc(x.ten)}"><input type="checkbox" data-chua-noi-o="1"><span>${btNt(x.nt)}${esc(x.ten)}</span></label><button type="button" data-ket-noi-ngay="${esc(x.id)}" data-co-app="${x.co_app ? 1 : ''}" style="border:0;background:none;padding:0 4px;font-family:inherit;font-size:11px;font-weight:600;line-height:1.4;color:#3b82f6;cursor:pointer;text-decoration:underline">Kết nối ngay</button></span>`;
            }
            return `<label title="${esc(x.tai_khoan || '')}"><input type="checkbox" data-nt="${esc(x.id)}" ${nenTang[x.id] ? 'checked' : ''} ${daXong ? 'disabled' : ''}><span>${btNt(x.nt)}${esc(x.ten)}${them}</span></label>`;
          })
          .join('')
      : '<span class="goi-y-nho">Hồ sơ này chưa có kênh nào: thêm kênh ở máy tính, tab Cài đặt › Hồ sơ và kênh.</span>';
    const nhanHs = $('.nhan-ho-so', el);
    if (nhanHs) nhanHs.textContent = jobHienTai.ten_ho_so ? `· hồ sơ ${jobHienTai.ten_ho_so}` : '';
    veTuyChon();
  }
  // Tùy chọn đăng của từng kênh đang tick (đồng bộ với các tùy chọn của nền tảng; lưu làm mặc định cho lần sau)
  const QUYEN = {
    tiktok: [
      ['moi-nguoi', 'Mọi người xem'],
      ['ban-be', 'Bạn bè'],
      ['chi-minh-toi', 'Chỉ mình tôi'],
    ],
    youtube: [
      ['public', 'Công khai'],
      ['unlisted', 'Không công khai'],
      ['private', 'Riêng tư'],
    ],
  };
  const CONG = {
    tiktok: [
      ['binh_luan', 'Bình luận'],
      ['duet', 'Duet'],
      ['stitch', 'Stitch'],
      ['tai_ve', 'Cho tải video về'],
      ['quang_cao', 'Nội dung quảng cáo'],
      ['thuong_hieu', 'Thương hiệu của bạn'],
      ['doi_tac', 'Đối tác thương hiệu'],
      ['ai', 'Nội dung do AI tạo'],
    ],
    youtube: [
      ['tre_em', 'Dành cho trẻ em'],
      ['binh_luan', 'Bình luận'],
      ['ai', 'Nội dung có thay đổi / AI'],
    ],
    shopee: [
      ['duet', 'Duet'],
      ['stitch', 'Stitch'],
      ['ai', 'Nội dung do AI tạo'],
    ],
  };
  // Ảnh bìa có chữ: 3 mẫu AI làm từ khung hình rõ nhất + câu hook, mẫu tốt nhất chọn sẵn
  function veBia() {
    const hop = $('.bia-mau', el);
    if (!hop) return;
    const so = jobHienTai.bia_mau || 0;
    if (!so || !urlBia) {
      hop.innerHTML =
        xemBia && jobHienTai.co_anh_bia
          ? '<span class="nhan">Ảnh bìa</span><img class="bia-duyet-goc" src="' +
            esc(xemBia(jobHienTai)) +
            '" alt="Ảnh bìa của bài đăng">'
          : '';
      return;
    }
    const o = (i, noi) =>
      `<button type="button" data-bia="${i}" title="${i === 0 ? 'Mẫu AI chấm tốt nhất' : i < 0 ? 'Không dùng ảnh bìa' : 'Mẫu ' + (i + 1)}" style="position:relative;padding:0;border:3px solid ${biaChon === i ? '#3b82f6' : 'transparent'};border-radius:10px;background:#eee;cursor:pointer;overflow:hidden;width:86px;flex:none">${noi}${biaChon === i ? '<span style="position:absolute;top:3px;right:3px;background:#3b82f6;color:#fff;border-radius:99px;font-size:11px;padding:0 6px">✓</span>' : ''}${i === 0 ? '<span style="position:absolute;left:3px;bottom:3px;background:rgba(0,0,0,.65);color:#fff;border-radius:6px;font-size:10px;padding:0 5px">Đề xuất</span>' : ''}</button>`;
    hop.innerHTML = `<div style="font-size:12px;font-weight:600;margin:8px 0 4px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">🖼️ Ảnh bìa (AI làm 3 mẫu, đã chọn sẵn mẫu tốt nhất)<button type="button" class="nut nho" data-bia-khac style="margin-left:auto">🎲 Làm 3 mẫu khác</button></div><div style="display:flex;gap:8px;align-items:stretch;flex-wrap:wrap">${[...Array(so).keys()].map((i) => o(i, `<img src="${urlBia(jobHienTai, i)}" alt="" style="display:block;width:100%;aspect-ratio:9/16;object-fit:cover">`)).join('')}${jobHienTai.dt_cho_duyet ? '' : o(-1, '<span style="display:flex;align-items:center;justify-content:center;aspect-ratio:9/16;font-size:11px;color:#666;padding:4px;text-align:center">Không dùng<br>(nền tảng tự chọn)</span>')}</div>`;
  }
  function veTuyChon() {
    const hop = $('.tuy-chon-nt', el);
    if (!hop) return;
    const ds = kenhDang().filter(
      (x) =>
        x.ket_noi &&
        nenTang[x.id] &&
        (QUYEN[x.nt] || CONG[x.nt] || GHIM_TOI_DA[x.nt] || LINK_SP[x.nt]) &&
        jobHienTai.dang?.[x.id]?.trang_thai !== 'xong',
    );
    if (!ds.length) {
      hop.innerHTML = '';
      return;
    }
    if (
      hop.contains(document.activeElement) &&
      document.activeElement.matches('select, input[type="text"], input[type="search"]')
    )
      return; // đang chọn / gõ dở thì không vẽ lại
    const dauMd = `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:12px;margin:8px 0 2px;color:#475467">⚙ Theo mặc định của hồ sơ <b>${esc(jobHienTai.ten_ho_so || '')}</b> · sửa ở đây chỉ cho video này<a href="#" data-sua-md="${esc(ds[0].id)}" style="margin-left:auto;font-weight:700">Sửa mặc định ▸</a></div>`;
    hop.innerHTML =
      dauMd +
      ds
        .map((x) => {
          const tc = tcCua(x.id);
          const q = QUYEN[x.nt]
            ? `<select data-tc="${esc(x.id)}" data-k="quyen" style="padding:3px 6px;border-radius:8px;border:1px solid #ddd;font:inherit;font-size:12px">${QUYEN[x.nt].map(([v, c]) => `<option value="${v}" ${tc.quyen === v ? 'selected' : ''}>${c}</option>`).join('')}</select>`
            : '';
          const c = (CONG[x.nt] || [])
            .map(
              ([k, chu]) =>
                `<label style="display:inline-flex;align-items:center;gap:3px;font-size:12px;margin-left:8px;cursor:pointer"><input type="checkbox" data-tc="${esc(x.id)}" data-k="${k}" ${tc[k] ? 'checked' : ''}>${chu}</label>`,
            )
            .join('');
          // Danh sách phát (YouTube, TikTok): nối thật vào bước đăng từ ; gợi ý từ danh sách đọc thật trên kênh
          const dsTen = x.nt === 'youtube' || x.nt === 'tiktok' ? 'Danh sách phát' : '';
          const dsO = dsTen
            ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px"><span style="font-weight:600">📑 ${dsTen}:</span><input type="text" class="o-nhap" list="dl-phat-${esc(x.id)}" data-tc="${esc(x.id)}" data-k="danh_sach" value="${esc(tc.danh_sach || '')}" maxlength="150" placeholder="Tên danh sách phát (để trống = không thêm)" style="flex:1;min-width:200px;font-size:12px"><datalist id="dl-phat-${esc(x.id)}">${(x.ds_phat || []).map((t) => `<option value="${esc(t)}">`).join('')}</datalist></div>`
            : '';
          return `<div style="margin:6px 0;padding:6px 10px;border-radius:10px;background:#f6f7fb;font-size:12px"><div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px"><b style="margin-right:6px">${btNt(x.nt)}${esc(x.ten)}</b>${q}${c}<button type="button" class="nut nho" data-luu-md-kenh="${esc(x.id)}" title="Ghi các tùy chọn này vào bảng ⚙️ Cấu hình đăng của kênh (Cài đặt › Hồ sơ và kênh): video sau tự dùng" style="margin-left:auto">💾 Lưu làm mặc định</button></div>${dsO}${veCongTacSp(x)}</div>`;
        })
        .join('') +
      '<div class="goi-y-nho" style="font-size:11px">Bấm 💾 Lưu làm mặc định để video sau của kênh đó tự dùng như vậy.</div>';
  }
  const tcCua = (kid) => ({
    ...(jobHienTai.tuy_chon?.[kid] || {}),
    ...(tuyChon[kid] || {}),
  });
  // ----- 🛒 Công tắc "Gắn sản phẩm / link" (cả 4 nền tảng): gạt lên mới hiện phần ghim sản phẩm (TikTok, Shopee) hoặc ô link mua (YouTube, Facebook) -----
  const coGhimTc = (tc) =>
    tc.ghim_bat === undefined
      ? Boolean(tc.tu_dong_sp || tc.san_pham?.length)
      : Boolean(tc.ghim_bat);
  function veCongTacSp(x) {
    if (!GHIM_TOI_DA[x.nt] && !LINK_SP[x.nt]) return '';
    const tc = tcCua(x.id);
    const bat = coGhimTc(tc);
    const congTac = `<label class="cong-tac-sp" title="Video bán hàng: gạt lên để gắn sản phẩm / link mua. Nhớ làm mặc định cho các video sau của kênh này"><input type="checkbox" data-tc="${esc(x.id)}" data-k="ghim_bat" ${bat ? 'checked' : ''}><span class="cong-tac-ray"></span>🛒 ${GHIM_TOI_DA[x.nt] ? 'Gắn sản phẩm' : 'Gắn link sản phẩm'}</label>`;
    if (!bat) return `<div style="margin-top:6px">${congTac}</div>`;
    if (GHIM_TOI_DA[x.nt]) return `<div style="margin-top:6px">${congTac}</div>${veGhim(x)}`;
    return `<div style="margin-top:6px">${congTac}</div><div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px">
      <input type="text" class="o-nhap" data-tc="${esc(x.id)}" data-k="link_sp" value="${esc(tc.link_sp || '')}" placeholder="Dán link sản phẩm (web shop, Shopee, TikTok Shop, Lazada…)" style="flex:1;min-width:240px;font-size:12px">
      <span class="goi-y-nho" style="font-size:11px;flex-basis:100%">Link đặt ở dòng đầu mô tả: "🛒 Mua tại: …". Nhớ cho các video sau của kênh này.</span></div>`;
  }
  // ----- Ghim sản phẩm (TikTok: giỏ hàng qua chuột bay; Shopee: sản phẩm của shop) -----
  let moGhim = '';
  // Gõ tay mã / tên (không đọc được danh sách sản phẩm): TikTok, và Shopee khi đăng bằng chuột bay
  const laGoTay = (x) => x.nt === 'tiktok' || (x.nt === 'shopee' && x.cach === 'trinh-duyet');
  let kqGhim = { kid: '', ds: [], loi: '', dang: false, nguon: '' };
  function veGhim(x) {
    const toiDa = GHIM_TOI_DA[x.nt];
    if (!toiDa) return '';
    const tc = tcCua(x.id);
    const sp = tc.san_pham || [];
    const goTay = laGoTay(x);
    // 🤖 Tự động: AI nhìn hình + nghe lời thoại đoán sản phẩm; lúc đăng tự chọn trong giỏ hàng, không có thì tìm trên sàn rồi thêm
    const spAi = jobHienTai.san_pham_video;
    const tuDong =
      `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px"><label style="display:inline-flex;align-items:center;gap:4px;font-weight:600;cursor:pointer" title="Chưa ghim tay sản phẩm nào thì lúc đăng phần mềm tự chọn sản phẩm khớp với video: tìm trong giỏ hàng / cửa hàng trước, không có thì tìm trên sàn rồi thêm"><input type="checkbox" data-tc="${esc(x.id)}" data-k="tu_dong_sp" ${tc.tu_dong_sp ? 'checked' : ''}>🤖 Tự động ghim sản phẩm</label>` +
      `<span class="goi-y-nho" style="font-size:11px">${spAi?.co ? `AI thấy trong video: <b>${esc(spAi.ten)}</b>${sp.length ? ' (đang ghim tay nên không tự chọn)' : ''}` : spAi ? 'AI không thấy sản phẩm cụ thể trong video' : 'AI chưa nhận diện sản phẩm: bấm ⚡ AI phân tích video'}</span></div>`;
    const the = sp
      .map(
        (s) =>
          `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 4px 2px 8px;border-radius:99px;background:#fff;border:1px solid #dbeafe">🛒 ${esc(s.ten || s.id)}${s.ten && s.id !== s.ten ? ` <small style="color:#888">#${esc(s.id)}</small>` : ''}<button type="button" data-bo-ghim="${esc(x.id)}" data-sp="${esc(s.id)}" title="Bỏ ghim" style="border:0;background:none;cursor:pointer;color:#c00;font-size:13px;padding:0 3px">✕</button></span>`,
      )
      .join(' ');
    let html =
      tuDong +
      `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px">${the}${sp.length < toiDa ? `<button type="button" class="nut nho" data-mo-ghim="${esc(x.id)}">🛒 ${sp.length ? 'Ghim thêm' : 'Ghim sản phẩm'}</button>` : ''}<span class="goi-y-nho" style="font-size:11px">${sp.length}/${toiDa}</span></div>`;
    if (moGhim === x.id) {
      const k = kqGhim.kid === x.id ? kqGhim : { ds: [], loi: '', dang: false };
      const goiY =
        x.nt === 'tiktok'
          ? x.cach === 'trinh-duyet'
            ? 'Chọn sản phẩm trong danh sách của kênh (tự cập nhật mỗi lần đăng / chạy thử), bấm 🤖 để tìm sản phẩm hợp video, hoặc gõ MÃ / tên đúng như trong Showcase / TikTok Shop. Tài khoản phải mở TikTok Shop hoặc Showcase.'
            : '⚠ Kênh này đang đăng qua cổng chính thức của TikTok, cổng này KHÔNG cho ghim sản phẩm: bấm "Đăng nhập (chuột bay)" ở Cài đặt › Hồ sơ cho kênh này.'
          : goTay
            ? 'Gõ MÃ sản phẩm (hoặc tên) đúng như trong shop, chuột bay tự tìm và gắn lúc đăng Shopee Video.'
            : 'Chọn sản phẩm của shop (tối đa 6). Gõ tên để tìm, hoặc dán mã sản phẩm.';
      const dong = k.ds
        .map(
          (s) =>
            `<div style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid #eee">${s.anh ? `<img src="${esc(s.anh)}" alt="" style="width:32px;height:32px;border-radius:6px;object-fit:cover">` : ''}<span style="flex:1;min-width:0">${s.diem ? `<b style="color:#7c3aed">${s.diem}% hợp</b> ` : ''}${esc(s.ten || s.id)} <small style="color:#888">#${esc(s.id)}${s.gia ? ' · ' + Number(s.gia).toLocaleString('vi-VN') + 'đ' : ''}${s.ton != null ? ' · kho ' + s.ton : ''}${s.trang_thai && !/đang hoạt động|active/i.test(s.trang_thai) ? ' · ⚠ ' + esc(s.trang_thai) : ''}</small></span><button type="button" class="nut nho" data-ghim="${esc(x.id)}" data-sp='${esc(JSON.stringify(s))}' ${sp.some((y) => y.id === s.id) ? 'disabled' : ''}>${sp.some((y) => y.id === s.id) ? '✓ Đã ghim' : '+ Ghim'}</button></div>`,
        )
        .join('');
      html += `<div style="margin-top:6px;padding:8px;border-radius:10px;background:#fff;border:1px solid #eee">
        <div class="goi-y-nho" style="font-size:11px;margin-bottom:6px">${goiY}</div>
        <div class="o-kem"><input type="search" class="o-nhap" data-tim-ghim="${esc(x.id)}" ${goTay ? `list="dl-ghim-${esc(x.id)}"` : ''} placeholder="${goTay ? 'Mã sản phẩm hoặc tên (bấm mũi tên xổ danh sách đã ghim)' : 'Tên sản phẩm hoặc mã sản phẩm'}" style="font-size:12px"><button type="button" class="nut nho" data-nut-tim-ghim="${esc(x.id)}">${goTay ? '+ Ghim' : 'Tìm'}</button>${goTay || x.nt === 'shopee' ? `<button type="button" class="nut nho" data-goi-y-ghim="${esc(x.id)}" title="So sản phẩm AI thấy trong video với danh sách sản phẩm của kênh">🤖 Tìm sản phẩm hợp video</button>` : ''}<button type="button" class="nut nho" data-dong-ghim="1">Đóng</button></div>
        ${goTay ? `<datalist id="dl-ghim-${esc(x.id)}">${k.ds.map((s) => `<option value="${esc(s.id)}">${esc(s.ten || s.id)}</option>`).join('')}</datalist>` : ''}
        <div class="o-kem" style="margin-top:6px"><input type="text" class="o-nhap" data-link-ghim="${esc(x.id)}" placeholder="🔗 Hoặc dán link sản phẩm (TikTok Shop, Shopee…)" style="font-size:12px"><button type="button" class="nut nho" data-nut-link-ghim="${esc(x.id)}">+ Ghim từ link</button></div>
        ${k.dang ? '<div class="goi-y-nho"><span class="cham-quay"></span> Đang lấy sản phẩm…</div>' : ''}${!k.dang && k.thong_bao ? `<div class="goi-y-nho" style="margin-top:6px">${esc(k.thong_bao)}</div>` : ''}${!k.dang && goTay && kqGhim.kid === x.id && !k.ds.length && !k.thong_bao && !k.loi ? `<div class="goi-y-nho" style="margin-top:6px">${!k.so_kho ? 'Kênh chưa có danh sách sản phẩm: đăng hoặc chạy thử 1 lần có ghim sản phẩm, phần mềm tự lưu.' : k.goi_y ? 'Không có sản phẩm nào trong danh sách của kênh hợp với video.' : 'Không thấy sản phẩm khớp.'}</div>` : ''}${k.loi ? `<div class="hop-loi" style="margin-top:6px">${esc(k.loi)}</div>` : ''}
        ${dong ? `<div style="margin-top:6px;max-height:220px;overflow:auto">${goTay || k.goi_y ? `<div class="goi-y-nho" style="font-size:11px">${k.goi_y ? '🤖 Sản phẩm hợp video' + (k.sp_video ? ' (AI thấy: ' + esc(k.sp_video) + ')' : '') + ':' : k.so_kho ? 'Sản phẩm của kênh (' + k.so_kho + ' sản phẩm, cập nhật ' + new Date(k.cap_nhat).toLocaleString('vi-VN') + '):' : 'Sản phẩm kênh này từng ghim:'}</div>` : ''}${dong}</div>` : !k.dang && !k.loi && kqGhim.kid === x.id && x.nt === 'shopee' && !goTay ? '<div class="goi-y-nho">Không thấy sản phẩm nào.</div>' : ''}
      </div>`;
    }
    return html;
  }
  async function timGhim(kid, tuKhoa = '', goiY = false) {
    kqGhim = { kid, ds: [], loi: '', dang: true };
    veTuyChonEp();
    try {
      const j = await goi(
        `kenh/${kid}/san-pham`,
        goiY ? { goi_y: true, viec: jobHienTai.id } : { tu_khoa: tuKhoa },
      );
      kqGhim = {
        kid,
        ds: j.ds || [],
        loi: '',
        dang: false,
        nguon: j.nguon,
        goi_y: goiY,
        so_kho: j.so_kho || 0,
        cap_nhat: j.cap_nhat || '',
        sp_video: j.sp_video || '',
        thong_bao: j.thong_bao || '',
      };
    } catch (e) {
      kqGhim = { kid, ds: [], loi: e.message, dang: false };
    }
    veTuyChonEp();
  }
  function veTuyChonEp() {
    const a = document.activeElement;
    if (a && $('.tuy-chon-nt', el)?.contains(a)) a.blur();
    veTuyChon();
  }
  function datGhim(kid, ds) {
    tuyChon[kid] = { ...tcCua(kid), san_pham: ds };
    ban = true;
    veTuyChonEp();
  }
  $('.tuy-chon-nt', el).addEventListener('click', (e) => {
    const t = e.target;
    const gy = t.closest('[data-goi-y-ghim]');
    if (gy) {
      timGhim(gy.dataset.goiYGhim, '', true);
      return;
    }
    const mo = t.closest('[data-mo-ghim]');
    if (mo) {
      moGhim = mo.dataset.moGhim;
      veTuyChonEp();
      const nt = ntCua(moGhim);
      if (nt === 'shopee' || nt === 'tiktok') timGhim(moGhim);
      setTimeout(() => $(`[data-tim-ghim="${moGhim}"]`, el)?.focus(), 50);
      return;
    }
    if (t.closest('[data-dong-ghim]')) {
      moGhim = '';
      veTuyChonEp();
      return;
    }
    const bo = t.closest('[data-bo-ghim]');
    if (bo) {
      const kid = bo.dataset.boGhim;
      datGhim(
        kid,
        (tcCua(kid).san_pham || []).filter((s) => s.id !== bo.dataset.sp),
      );
      return;
    }
    const g = t.closest('[data-ghim]');
    if (g) {
      const kid = g.dataset.ghim;
      const s = JSON.parse(g.dataset.sp);
      const cu = tcCua(kid).san_pham || [];
      if (cu.length >= GHIM_TOI_DA[ntCua(kid)])
        return thongBao(`Tối đa ${GHIM_TOI_DA[ntCua(kid)]} sản phẩm`, true);
      datGhim(kid, [...cu.filter((y) => y.id !== s.id), s]);
      thongBao('Đã ghim: ' + (s.ten || s.id) + ' (bấm Lưu nội dung hoặc Đăng để giữ)');
      return;
    }
    const lk = t.closest('[data-nut-link-ghim]');
    if (lk) {
      const kid = lk.dataset.nutLinkGhim;
      const v = String($(`[data-link-ghim="${kid}"]`, el)?.value || '').trim();
      if (!v) return thongBao('Dán link sản phẩm vào ô', true);
      const cuTruoc = tcCua(kid).san_pham || [];
      if (cuTruoc.length >= GHIM_TOI_DA[ntCua(kid)])
        return thongBao(`Tối đa ${GHIM_TOI_DA[ntCua(kid)]} sản phẩm`, true);
      // Máy chủ LUU DINH HUNG tự mở link rút gọn / affiliate / đoạn chữ chia sẻ rồi tách mã; lỗi mạng thì thử tách tại chỗ
      lk.disabled = true;
      const nhan = lk.textContent;
      lk.textContent = '⏳ Đang đọc link…';
      (async () => {
        let ma = '';
        let loiLk = '';
        try {
          const j = await goi('tach-link-sp', { chu: v, nt: ntCua(kid) });
          if (j.ok) ma = j.id;
          else loiLk = j.loi || '';
        } catch (e) {
          ma = maTuLink(v);
          if (!ma) loiLk = 'Không đọc được link (' + (e.message || 'lỗi mạng') + ').';
        }
        lk.disabled = false;
        lk.textContent = nhan;
        if (!ma)
          return thongBao(
            (loiLk || 'Không tách được mã sản phẩm từ link này.') +
              ' Có thể gõ mã / tên sản phẩm ở ô trên.',
            true,
          );
        const cu = tcCua(kid).san_pham || [];
        if (cu.length >= GHIM_TOI_DA[ntCua(kid)])
          return thongBao(`Tối đa ${GHIM_TOI_DA[ntCua(kid)]} sản phẩm`, true);
        datGhim(kid, [...cu.filter((y) => y.id !== ma), { id: ma, ten: '' }]);
        const o = $(`[data-link-ghim="${kid}"]`, el);
        if (o) o.value = '';
        thongBao('Đã ghim theo link, mã sản phẩm: ' + ma);
      })();
      return;
    }
    const tim = t.closest('[data-nut-tim-ghim]');
    if (tim) {
      const kid = tim.dataset.nutTimGhim;
      const o = $(`[data-tim-ghim="${kid}"]`, el);
      const v = String(o?.value || '').trim();
      if (laGoTay(kenhDang().find((k) => k.id === kid) || { nt: ntCua(kid) })) {
        // Chuột bay: không đọc được giỏ hàng, ghim theo mã / tên gõ vào (lúc đăng chuột bay tìm trong khung Thêm sản phẩm)
        if (!v) return thongBao('Gõ mã sản phẩm (hoặc tên) cần ghim', true);
        const cu = tcCua(kid).san_pham || [];
        if (cu.length >= GHIM_TOI_DA[ntCua(kid)]) return thongBao('Tối đa 6 sản phẩm', true);
        datGhim(kid, [
          ...cu.filter((y) => y.id !== v),
          { id: v.slice(0, 300), ten: /^\d+$/.test(v) ? '' : v.slice(0, 200) },
        ]);
        thongBao('Đã ghim: ' + v);
      } else timGhim(kid, v);
    }
  });
  // Lấy mã sản phẩm từ link đầy đủ (Shopee: -i.<shop>.<mã> hoặc /product/<shop>/<mã>; TikTok Shop: /product/<mã>, product_id=<mã>)
  function maTuLink(s) {
    let m;
    if ((m = s.match(/-i\.\d+\.(\d+)/))) return m[1];
    if ((m = s.match(/\/product\/\d+\/(\d+)/))) return m[1];
    if ((m = s.match(/shopee\.[a-z.]+\/[^\s/?#]+\/\d{4,12}\/(\d{6,14})(?:[/?#\s]|$)/))) return m[1];
    if ((m = s.match(/[?&](?:product_id|item_id|itemid)=(\d+)/i))) return m[1];
    if ((m = s.match(/\/(?:view\/)?product\/(?:[^/?#]*?-)?(\d{8,})/))) return m[1];
    if ((m = s.match(/(\d{12,})/))) return m[1];
    return '';
  }
  $('.tuy-chon-nt', el).addEventListener('keydown', (e) => {
    const ol = e.target.closest('[data-link-ghim]');
    if (ol && e.key === 'Enter') {
      e.preventDefault();
      $(`[data-nut-link-ghim="${ol.dataset.linkGhim}"]`, el)?.click();
      return;
    }
    const o = e.target.closest('[data-tim-ghim]');
    if (o && e.key === 'Enter') {
      e.preventDefault();
      $(`[data-nut-tim-ghim="${o.dataset.timGhim}"]`, el)?.click();
    }
  });
  function docO() {
    nd[dangXem] = {
      tieu_de: td.value.trim(),
      hook: hk.value.trim(),
      mo_ta: mt.value.trim(),
      hashtag: ht.value
        .split(/[\s,]+/)
        .filter(Boolean)
        .map((h) => (h.startsWith('#') ? h : '#' + h)),
    };
  }
  function suaRoi() {
    ban = true;
    docO();
    veDem();
    veXemTruoc();
  }
  for (const [o] of Object.values(O)) o.addEventListener('input', suaRoi);
  $('.tab-nt', el).addEventListener('click', (e) => {
    const b = e.target.closest('button[data-nt]');
    if (!b) return;
    docO();
    dangXem = b.dataset.nt;
    veTab();
    veO();
  });
  $('.goi-y-td', el).addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    hk.value = (jobHienTai.goi_y_tieu_de || [])[Number(b.dataset.i)] || '';
    suaRoi();
    thongBao('Đã đổi hook cho ' + tenNt(dangXem));
  });
  $('.chon-nt', el).addEventListener('click', async (e) => {
    const cn = e.target.closest('[data-chua-noi]');
    if (cn) {
      // Kênh chưa đăng nhập: không tick, báo phải đăng nhập rồi mở luôn chỗ đăng nhập
      e.preventDefault();
      thongBao(`Phải đăng nhập ${cn.dataset.ten} để đăng video: đang mở chỗ đăng nhập`);
    }
    const b = cn
      ? cn.parentElement.querySelector('[data-ket-noi-ngay]')
      : e.target.closest('[data-ket-noi-ngay]');
    if (!b || b.disabled) return;
    e.preventDefault();
    const kid = b.dataset.ketNoiNgay;
    if (location.pathname.startsWith('/dt')) {
      thongBao(
        'Kết nối kênh trên máy tính: mở LUU DINH HUNG ở máy tính, bấm "Kết nối ngay" ở video này (hoặc Cài đặt › Hồ sơ)',
      );
      return;
    }
    if (b.dataset.coApp) {
      window.open(`/ket-noi/${kid}`, '_blank');
      return;
    }
    b.disabled = true;
    b.textContent = 'Đang mở…';
    try {
      await goi(`kenh/${kid}/dang-nhap-web`, {});
      thongBao(
        'Đã mở cửa sổ đăng nhập: đăng nhập đúng tài khoản của kênh, xong cửa sổ tự đóng, kênh tick được để đăng',
      );
    } catch (er) {
      thongBao(er.message, true);
    } finally {
      setTimeout(() => {
        b.disabled = false;
        b.textContent = 'Kết nối ngay';
      }, 4000);
    }
  });
  $('.bia-mau', el).addEventListener('click', async (e) => {
    if (e.target.closest('button')) duyetBia.checked = false;
    const k = e.target.closest('[data-bia-khac]');
    if (k) {
      k.disabled = true;
      k.textContent = '⏳ Đang làm 3 mẫu mới…';
      try {
        const r = await goi(`viec/${job.id}/bia-khac`, {});
        if (r.viec) {
          jobHienTai = { ...jobHienTai, ...r.viec };
          biaChon = r.viec.bia_chon || 0;
          soBiaCu = r.viec.bia_v;
        }
        veBia();
        thongBao('🎲 Đã làm 3 mẫu ảnh bìa mới');
      } catch (er) {
        thongBao(er.message, true);
        k.disabled = false;
        k.textContent = '🎲 Làm 3 mẫu khác';
      }
      return;
    }
    const b = e.target.closest('button[data-bia]');
    if (!b) return;
    biaChon = Number(b.dataset.bia);
    veBia();
    try {
      const result = await goi(`viec/${job.id}/luu`, { bia_chon: biaChon });
      if (result.viec?.ban_duyet)
        jobHienTai = {
          ...jobHienTai,
          bia_chon: result.viec.bia_chon,
          ban_duyet: result.viec.ban_duyet,
        };
    } catch (er) {
      thongBao(er.message, true);
    }
  });
  // 💾 Lưu làm mặc định: ghi tùy chọn của kênh trên thẻ này vào bảng ⚙️ Cấu hình đăng của kênh (không gồm sản phẩm ghim)
  $('.tuy-chon-nt', el).addEventListener('click', async (e) => {
    const sua = e.target.closest('[data-sua-md]');
    if (sua) {
      // "Sửa mặc định ▸": mở thẻ 🚀 Đăng bài › Cài đặt đầy đủ của kênh (máy tính) / bảng cấu hình (điện thoại)
      e.preventDefault();
      window.dispatchEvent(
        new CustomEvent('ldh-sua-md', {
          detail: { ho_so: jobHienTai.ho_so, kid: sua.dataset.suaMd },
        }),
      );
      return;
    }
    const b = e.target.closest('[data-luu-md-kenh]');
    if (!b) return;
    const a = document.activeElement;
    if (a && $('.tuy-chon-nt', el).contains(a) && a.matches('input[type="text"]'))
      a.dispatchEvent(new Event('change', { bubbles: true }));
    const kid = b.dataset.luuMdKenh;
    const { san_pham: _sp, ...tc } = tcCua(kid);
    b.disabled = true;
    try {
      await goi(`kenh/${kid}/cau-hinh`, { tc });
      thongBao(`Đã lưu làm mặc định cho ${tenK(kid)}: video sau tự dùng`);
    } catch (er) {
      thongBao(er.message, true);
    } finally {
      b.disabled = false;
    }
  });
  $('.tuy-chon-nt', el).addEventListener('change', (e) => {
    const o = e.target.closest('[data-tc]');
    if (!o) return;
    const kid = o.dataset.tc;
    let gt = o.type === 'checkbox' ? o.checked : o.value;
    if (o.dataset.k === 'link_sp') {
      gt = String(gt).trim();
      if (gt && !/^https:\/\/\S+$/.test(gt)) {
        thongBao('Link sản phẩm phải bắt đầu bằng https://', true);
        return;
      }
    }

    tuyChon[kid] = {
      ...(jobHienTai.tuy_chon?.[kid] || {}),
      ...(tuyChon[kid] || {}),
      [o.dataset.k]: gt,
    };
    ban = true;
    if (o.dataset.k === 'ghim_bat') veTuyChon(); // gạt công tắc: hiện / ẩn phần sản phẩm, link
  });
  $('.chon-nt', el).addEventListener('change', (e) => {
    const c = e.target.closest('input[data-nt]');
    if (!c) return;
    nenTang[c.dataset.nt] = c.checked;
    ban = true;
    luuMd = true;
    veTab();
    veTuyChon();
    if (moHen) veHen();
  });
  // Ô tích trên hàng nền tảng (phía trên Tiêu đề): tích / bỏ cả các kênh của nền tảng đó, lưu làm mặc định của shop
  $('.tab-nt', el).addEventListener('change', (e) => {
    const c = e.target.closest('input[data-tab-tich]');
    if (!c) return;
    for (const k of kenhDang().filter(
      (x) =>
        x.nt === c.dataset.tabTich && x.ket_noi && jobHienTai.dang?.[x.id]?.trang_thai !== 'xong',
    ))
      nenTang[k.id] = c.checked;
    ban = true;
    luuMd = true;
    veTab();
    veChonNt();
    if (moHen) veHen();
    thongBao(
      `${c.checked ? 'Sẽ đăng' : 'Không đăng'} lên ${tenNt(c.dataset.tabTich)}${jobHienTai.ten_ho_so ? ` · lưu làm mặc định cho shop ${jobHienTai.ten_ho_so}` : ''} khi bấm Lưu / Đăng`,
    );
  });
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-chep]');
    if (b) {
      const [o, ten] = O[b.dataset.chep];
      if (!o.value.trim()) return thongBao(`Chưa có ${ten} để chép`, true);
      thongBao(
        (await chep(o.value.trim()))
          ? `Đã chép ${ten}`
          : 'Máy không cho chép tự động, hãy bôi đen rồi chép tay',
      );
    } else if (e.target.closest('.n-chep-het')) {
      docO();
      thongBao(
        (await chep(chuXemTruoc(nd[dangXem] || {}, dangXem, jobHienTai).replace(/^TIÊU ĐỀ: /, '')))
          ? `Đã chép cả bài ${tenNt(dangXem)}`
          : 'Máy không cho chép tự động, hãy bôi đen rồi chép tay',
      );
    }
  });
  const bat = (nut, viec) =>
    nut.addEventListener('click', async () => {
      nut.disabled = true;
      try {
        await viec();
      } catch (e) {
        thongBao(e.message, true);
      } finally {
        nut.disabled = false;
      }
    });
  bat($('.n-luu', el), async () => {
    docO();
    await goi(`viec/${job.id}/luu`, {
      noi_dung: nd,
      nen_tang: nenTangGui(),
      luu_md_shop: luuMd,
      tuy_chon: tuyChon,
    });
    ban = false;
    thongBao('Đã lưu nội dung');
  });
  bat($('.n-duyet-dang', el), async () => {
    if (!duyetVideo.checked || !duyetBia.checked || !duyetCaption.checked)
      throw new Error('Xác nhận đủ video, ảnh bìa và caption');
    docO();
    const chon = ntChon();
    if (!chon.length) throw new Error('Chọn ít nhất 1 kênh để đăng');
    const result = await goi('viec/' + job.id + '/duyet-va-dang', {
      ban_duyet: jobHienTai.ban_duyet,
      duyet: { video: true, bia: true, caption: true },
      noi_dung: nd,
      nen_tang: nenTangGui(),
      tuy_chon: tuyChon,
      chon,
    });
    ban = false;
    jobHienTai = result.viec;
    hienDuyet();
    thongBao('Đã duyệt. Đang đăng lên ' + result.dang.map(tenK).join(', '));
  });
  bat($('.n-dang', el), async () => {
    docO();
    const chon = ntChon();
    if (!chon.length) throw new Error('Chọn ít nhất 1 kênh để đăng');
    const kq = await dangCoKiem(goi, `viec/${job.id}/dang`, {
      noi_dung: nd,
      nen_tang: nenTangGui(),
      luu_md_shop: luuMd,
      tuy_chon: tuyChon,
      chon,
    });
    ban = false;
    moHen = false;
    veHen();
    thongBao('Đang đăng lên ' + kq.dang.map(tenK).join(', '));
  });
  bat($('.n-tu-dong', el), async () => {
    docO();
    const chon = ntChon();
    if (!chon.length) throw new Error('Chọn ít nhất 1 kênh để đăng');
    const kq = await goi(`viec/${job.id}/tu-dong`, {
      noi_dung: nd,
      nen_tang: nenTangGui(),
      luu_md_shop: luuMd,
      tuy_chon: tuyChon,
      chon,
    });
    ban = false;
    moHen = false;
    veHen();
    const cau = [];
    if (kq.ngay?.length) cau.push('Đăng ngay: ' + kq.ngay.map(tenK).join(', '));
    for (const [k, t] of Object.entries(kq.hen || {})) cau.push(`${tenK(k)}: hẹn ${gioHen(t)}`);
    thongBao('🤖 ' + cau.join(' · '));
  });
  $('.n-hen', el).addEventListener('click', () => {
    moHen = !moHen;
    veHen();
  });
  $('.n-ai', el).addEventListener('click', () => {
    $('.ai-lai', el).hidden = false;
    $('.yc', el).focus();
  });
  $('.n-ai-huy', el).addEventListener('click', () => {
    $('.ai-lai', el).hidden = true;
  });
  bat($('.n-ai-gui', el), async () => {
    await goi(`viec/${job.id}/ai-lai`, { yeu_cau: $('.yc', el).value.trim() });
    $('.ai-lai', el).hidden = true;
    $('.yc', el).value = '';
    ban = false;
    thongBao('AI đang viết lại, chờ chút nhé');
  });

  // ----- Hẹn giờ: tự động theo giờ vàng (xem trước giờ từng nền tảng) hoặc tự chọn ngày giờ -----
  async function veHen() {
    const khung = $('.hen-gio', el);
    khung.hidden = !moHen;
    const luot = ++luotHen;
    if (!moHen) return;
    const dau =
      '<div class="hen-tieu-de"><span>📅 Hẹn giờ đăng</span><button type="button" class="nut nho" data-hen="dong">Đóng</button></div>';
    const chon = ntChon();
    if (!chon.length) {
      khung.innerHTML =
        dau + '<div class="hop-canh-bao">Chọn ít nhất 1 kênh ở mục "Đăng lên" phía trên.</div>';
      return;
    }
    const giuGio = $('.o-gio', khung)?.value || '';
    if (!khung.childElementCount)
      khung.innerHTML =
        dau + '<div class="goi-y-nho"><span class="cham-quay"></span> Đang tính giờ đăng...</div>';
    let g;
    try {
      g = await goi(`viec/${job.id}/goi-y-hen`, { chon });
    } catch (e) {
      if (luot === luotHen) khung.innerHTML = dau + `<div class="hop-loi">${esc(e.message)}</div>`;
      return;
    }
    if (luot !== luotHen || !moHen) return;
    let html = dau;
    const dangHen = Object.entries(g.dang_hen || {});
    if (dangHen.length)
      html += `<div class="hop-tot">Đang hẹn: ${dangHen.map(([nt, t]) => `${esc(tenK(nt))} ${gioHen(t)}`).join(' · ')} <button type="button" class="nut nho nguy" data-hen="huy" style="margin-left:6px">Hủy hẹn</button></div>`;
    if (g.chua_ket_noi.length)
      html += `<div class="hop-canh-bao">Chưa kết nối ${g.chua_ket_noi.map((k) => esc(tenK(k))).join(', ')} nên sẽ bỏ qua khi hẹn. Kết nối ở máy tính: tab Cài đặt › Hồ sơ và kênh.</div>`;
    const ntCo = Object.keys(g.tu_dong);
    if (!ntCo.length) {
      khung.innerHTML =
        html +
        (g.chua_ket_noi.length
          ? ''
          : '<div class="goi-y-nho">Các kênh đã chọn đều đã đăng hoặc đang đăng.</div>');
      return;
    }
    const tenNguon = (gv) =>
      gv.nguon === 'kenh'
        ? `giờ vàng rút từ ${gv.so_video} video của kênh`
        : gv.nguon === 'tu-chon'
          ? 'giờ bạn tự nhập'
          : 'khung giờ phổ biến (kênh chưa đủ video để tự rút)';
    const cachDeu = g.kieu === 'cach-deu';
    const dongTuDong = ntCo
      .map((nt) => {
        const t = g.tu_dong[nt];
        const tren = g.tren_nt[nt] && t - Date.now() >= 20 * 60000;
        return `<div class="dong">${btNt(ntCua(nt))}<span>${esc(tenK(nt))}: <b>${gioHen(t)}</b></span><span class="goi-y-nho" style="margin:0">${cachDeu ? '' : esc(tenNguon(g.gio_vang[nt])) + ' · '}${tren ? 'tải lên trước, tắt máy vẫn lên bài' : 'máy tính phải đang mở phần mềm lúc đó'}</span></div>`;
      })
      .join('');
    html += `<div class="hen-khoi"><b>${cachDeu ? `Tự động: mỗi bài cách nhau ${g.cach_phut} phút` : 'Tự động theo giờ vàng'}</b><div class="hen-ds">${dongTuDong}</div><div><button type="button" class="nut chinh" data-hen="auto">✓ Hẹn tự động</button></div></div>`;
    const nhanh = g.khung
      .map((t) => `<button type="button" data-luc="${t}">${gioHen(t)}</button>`)
      .join('');
    html += `<div class="hen-khoi"><b>Hoặc tự chọn giờ</b><span class="goi-y-nho" style="margin-top:-4px">Các kênh đã chọn cùng lên bài vào giờ này.</span><div class="khung-gio">${nhanh}</div>
      <div class="o-kem"><input type="datetime-local" class="o-nhap o-gio" min="${oDatetime(Date.now() + 120000)}" value="${giuGio || oDatetime(g.khung[0] || Date.now() + 3600000)}"><button type="button" class="nut" data-hen="chon">Hẹn giờ này</button></div></div>`;
    khung.innerHTML = html;
  }
  $('.hen-gio', el).addEventListener('click', async (e) => {
    const nhanh = e.target.closest('button[data-luc]');
    if (nhanh) {
      $('.o-gio', el).value = oDatetime(Number(nhanh.dataset.luc));
      $$('.khung-gio button', el).forEach((b) => b.classList.toggle('dang-chon', b === nhanh));
      return;
    }
    const nut = e.target.closest('button[data-hen]');
    if (!nut) return;
    const v = nut.dataset.hen;
    if (v === 'dong') {
      moHen = false;
      return veHen();
    }
    nut.disabled = true;
    try {
      if (v === 'huy') {
        const kq = await goi(`viec/${job.id}/huy-hen`, {});
        thongBao('Đã hủy hẹn ' + kq.huy.map(tenK).join(', '));
      } else {
        docO();
        const than = {
          noi_dung: nd,
          nen_tang: nenTangGui(),
          luu_md_shop: luuMd,
          tuy_chon: tuyChon,
          chon: ntChon(),
        };
        if (v === 'chon') {
          const luc0 = new Date($('.o-gio', el).value).getTime();
          if (!Number.isFinite(luc0)) throw new Error('Chọn ngày giờ muốn đăng');
          than.luc = luc0;
        }
        const kq = await dangCoKiem(goi, `viec/${job.id}/hen`, than);
        ban = false;
        moHen = false;
        thongBao(
          'Đã hẹn: ' +
            Object.entries(kq.hen)
              .map(([nt, t]) => `${tenK(nt)} ${gioHen(t)}`)
              .join(', '),
        );
      }
      veHen();
    } catch (er) {
      thongBao(er.message, true);
      nut.disabled = false;
    }
  });

  veTab();
  veO();
  veGoiY();
  veChonNt();
  veBia();
  hienDuyet();

  return {
    el,
    capNhat(jobMoi) {
      if (jobMoi.ban_duyet !== jobHienTai.ban_duyet)
        for (const input of [duyetVideo, duyetBia, duyetCaption]) input.checked = false;
      const doiNd = JSON.stringify(jobMoi.noi_dung) !== JSON.stringify(jobHienTai.noi_dung);
      const doiDang = JSON.stringify(jobMoi.dang) !== JSON.stringify(jobHienTai.dang);
      jobHienTai = jobMoi;
      hienDuyet();
      const dangXuLy = ['cho-xu-ly', 'dang-xu-ly', 'dang-tai'].includes(jobMoi.trang_thai);
      $$('button', el).forEach((b) => {
        if (!b.closest('.tab-nt') && !b.closest('.goi-y-td')) b.disabled = dangXuLy;
      });
      if (doiNd && !ban) {
        nd = structuredClone(jobMoi.noi_dung || {});
        veO();
      }
      if (!ban || jobMoi.ho_so !== hoSoCu) nenTang = { ...jobMoi.nen_tang };
      hoSoCu = jobMoi.ho_so;
      veGoiY();
      if (!ban) tuyChon = structuredClone(jobMoi.tuy_chon || {});
      if (jobMoi.bia_v !== soBiaCu || jobMoi.bia_chon !== biaChon) {
        biaChon = jobMoi.bia_chon || 0;
        soBiaCu = jobMoi.bia_v;
        veBia();
      }
      veChonNt();
      if (moHen && doiDang) veHen();
    },
  };
}

// ---------- Lịch sắp đăng (dùng chung máy tính + điện thoại) ----------
// ds: [{ id, nt, luc, kieu, tren_nt, dang_day, cho_day, ten, link }]
// hoSo: ghi kèm tên hồ sơ ở mỗi dòng (khi có từ 2 hồ sơ trở lên)
// Ảnh thu nhỏ thống nhất (): 9:16, bo góc, viền tím-xanh, nhãn thời lượng. urlAnh(x) trả link ảnh (bìa đã chọn hoặc khung hình)
export function anhNho(url, giayVideo, rong = 44) {
  return `<span class="anh-nho" style="width:${rong}px">${url ? `<img src="${esc(url)}" alt="" loading="lazy" onerror="this.remove()">` : ''}${giayVideo ? `<i class="tl">${giay(giayVideo)}</i>` : ''}</span>`;
}
export function veSapDang(ds, { huy = true, hoSo = false, urlAnh = null } = {}) {
  let html = '';
  let ngayTruoc = '';
  for (const x of ds) {
    const ngay = ngayHen(x.luc);
    if (ngay !== ngayTruoc) {
      html += `<div class="lich-ngay">${ngay}</div>`;
      ngayTruoc = ngay;
    }
    const ghi = x.tren_nt
      ? 'đã tải lên, tắt máy vẫn lên bài'
      : x.dang_day
        ? 'đang tải lên để hẹn ngay trên nền tảng'
        : x.cho_day
          ? 'hẹn xa: phần mềm sẽ tải lên trước khi tới ngày'
          : `${x.kieu === 'chon' ? 'giờ tự chọn' : 'giờ tự xếp'}, máy tính phải đang mở phần mềm lúc đó`;
    let nut = '';
    if (x.tren_nt)
      nut = x.link
        ? `<a class="nut nho" href="${esc(x.link)}" target="_blank" rel="noopener">Mở ↗</a>`
        : '';
    else if (huy && !x.dang_day)
      nut = `<button type="button" class="nut nho nguy" data-huy-hen="${esc(x.id)}" data-nt="${esc(x.kenh || x.nt)}">Hủy</button>`;
    const noi =
      esc(x.ten_kenh || tenNt(x.nt)) + (hoSo && x.ten_ho_so ? ` · ${esc(x.ten_ho_so)}` : '');
    html += `<div class="lich-dong"><span class="gio">${hhmm(new Date(x.luc))}</span>${urlAnh ? anhNho(urlAnh(x), x.giay, 38) : ''}<span class="bt ${x.nt}">${chuNt(x.nt)}</span><div class="ten"><b>${esc(x.ten)}</b><span>${noi} · ${ghi}</span></div>${nut}</div>`;
  }
  return html;
}

// ---------- Giờ vàng của 1 kênh: danh sách giờ + mỗi giờ trong ngày 1 cột điểm ----------
// nt: nền tảng của kênh; ten: tên kênh hiện ở đầu (không ghi = tên nền tảng)
export function veGioVang(nt, gv, { bieu = true, ten = '' } = {}) {
  const tenNt = () => esc(ten) || NT.find((x) => x.id === nt)?.ten || nt;
  const nguon =
    gv.nguon === 'tu-chon'
      ? 'Giờ bạn tự nhập'
      : gv.nguon === 'kenh'
        ? `Rút từ ${gv.so_video} video gần đây của kênh`
        : !gv.ket_noi
          ? 'Chưa kết nối: đang dùng khung giờ phổ biến ở Việt Nam'
          : gv.can_quyen
            ? 'Chưa có quyền xem video của kênh: đang dùng khung giờ phổ biến'
            : `Kênh mới có ${gv.so_video} video đủ số liệu (cần 6): đang dùng khung giờ phổ biến`;
  const gio = gv.gio
    .map((g) => `<span>${g.gio}${g.so ? ` <small>· ${g.so} video</small>` : ''}</span>`)
    .join('');
  let html = `<div class="gv-dau"><span class="bt ${nt}">${chuNt(nt)}</span><b>${tenNt(nt)}</b><span class="goi-y-nho" style="margin:0">${esc(nguon)}${gv.xem_luc ? ` · xem kênh lúc ${luc(gv.xem_luc)}` : ''}</span></div><div class="gv-gio">${gio}</div>`;
  if (gv.loi_kenh && !gv.can_quyen)
    html += `<div class="hop-canh-bao" style="margin-bottom:8px">Chưa xem được kênh: ${esc(gv.loi_kenh)}</div>`;
  if (bieu && gv.nguon !== 'tu-chon') {
    const vang = new Set(gv.gio.map((g) => Math.floor(g.phut / 60)));
    html +=
      `<div class="gv-bieu" role="img" aria-label="Điểm từng giờ đăng trong ngày của ${tenNt(nt)}. Giờ vàng: ${gv.gio.map((g) => g.gio).join(', ')}">` +
      gv.bang
        .map(
          (d, h) =>
            `<div class="gv-cot${vang.has(h) ? ' vang' : ''}" data-chu="${String(h).padStart(2, '0')}:00 · ${Math.round(d * 100)} điểm${vang.has(h) ? ' · giờ vàng' : ''}"><i style="height:${Math.round(d * 100)}%"></i></div>`,
        )
        .join('') +
      '</div><div class="gv-truc"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div>';
  }
  return html;
}

// ---------- Kịch bản: AI viết kịch bản quay, hoặc chỉ viết bài đăng (tiêu đề, hook, mô tả, hashtag) ----------
const TEN_NT_KB = {
  'ca-ba': 'Cả 3 nền tảng',
  tiktok: 'TikTok',
  facebook: 'Facebook Reels',
  youtube: 'YouTube Shorts',
};

// Bài đăng dán thẳng vào ô chữ của nền tảng: hook, tiêu đề, mô tả, rồi hashtag
export function chuBaiDang(k, iHook = 0) {
  const dong = [];
  for (const s of [k.hook?.[iHook], k.tieu_de, k.caption]) if (s && !dong.includes(s)) dong.push(s);
  const tag = (k.hashtag || []).join(' ');
  return dong.join('\n') + (tag ? `\n\n${tag}` : '');
}
export function chuKichBan(kb) {
  const k = kb.kq || {};
  const d = [`KỊCH BẢN: ${k.ten || kb.dau_vao.chu_de}`];
  if (k.y_tuong) d.push(`Ý tưởng: ${k.y_tuong}`);
  d.push(
    '',
    'BÀI ĐĂNG',
    `Tiêu đề: ${k.tieu_de || ''}`,
    'Hook (chọn 1):',
    ...(k.hook || []).map((h, i) => `  ${i + 1}. ${h}`),
    'Mô tả:',
    k.caption || '',
    `Hashtag: ${(k.hashtag || []).join(' ')}`,
  );
  if (k.canh?.length) {
    d.push('', 'CẢNH QUAY');
    k.canh.forEach((c, i) => {
      d.push(`${i + 1}. [${c.thoi_gian || '?'}] Quay: ${c.hinh}`);
      if (c.loi) d.push(`   Lời: "${c.loi}"`);
      if (c.chu) d.push(`   Chữ trên hình: ${c.chu}`);
    });
  }
  if (k.loi_ket) d.push('', `LỜI KẾT: ${k.loi_ket}`);
  if (k.meo_quay?.length) d.push('', 'MẸO QUAY', ...k.meo_quay.map((m) => `- ${m}`));
  return d.join('\n');
}

// themThan(): phần gửi kèm khi tạo kịch bản (vd hồ sơ đang chọn trên điện thoại)
export function gianKichBan(goc, goi, themThan = () => ({})) {
  let DM = null;
  let DS = [];
  let loai = 'kich-ban';
  let henNap = null;
  const THE = new Map();
  const o = (s) => $(s, goc);

  goc.innerHTML = `
    <div class="the kb-form">
      <div class="doan kb-loai">
        <button type="button" data-loai="kich-ban">🎬 Kịch bản quay video</button>
        <button type="button" data-loai="bai-dang">📝 Chỉ viết bài đăng: tiêu đề, hook, mô tả, hashtag</button>
      </div>
      <label class="nhan">Chủ đề, sản phẩm hoặc nội dung video</label>
      <textarea class="o-nhap kb-chu-de" rows="3" maxlength="3000"></textarea>
      <div class="kb-luoi">
        <div class="kb-o-kieu"><label class="nhan">Kiểu video</label><select class="o-nhap kb-kieu"></select></div>
        <div class="kb-o-tl"><label class="nhan">Thời lượng</label><select class="o-nhap kb-tl"></select></div>
        <div><label class="nhan">Đăng ở</label><select class="o-nhap kb-nt">${Object.entries(
          TEN_NT_KB,
        )
          .map(([k, v]) => `<option value="${k}">${v}</option>`)
          .join('')}</select></div>
        <div><label class="nhan">Mục tiêu</label><select class="o-nhap kb-mt"></select></div>
      </div>
      <details class="kb-them"><summary>Thêm chi tiết (không bắt buộc)</summary>
        <label class="nhan">Giọng văn</label><input class="o-nhap kb-giong" maxlength="300" placeholder="để trống = theo giọng văn trong Cài đặt">
        <label class="nhan">Ghi chú thêm (giá, ưu đãi, điều muốn nhấn mạnh)</label><textarea class="o-nhap kb-ghi-chu" rows="2" maxlength="2000" placeholder="AI chỉ dùng đúng giá và ưu đãi ghi ở đây, không tự bịa"></textarea>
        <label class="nhan">Video tham khảo (dán lời thoại hoặc mô tả video mẫu)</label><textarea class="o-nhap kb-tham-khao" rows="2" maxlength="4000"></textarea>
      </details>
      <div class="hang-nut" style="margin-top:12px"><button type="button" class="nut chinh kb-viet">✨ Viết kịch bản</button><span class="goi-y-nho kb-ai" style="margin:0"></span></div>
    </div>
    <div class="kb-ds"></div>
    <div class="goi-y-nho giua-chu kb-trong" hidden style="margin-top:16px">Chưa có kịch bản nào. Ghi chủ đề ở trên rồi bấm nút viết.</div>`;

  function veLoai() {
    $$('.kb-loai button', goc).forEach((b) =>
      b.classList.toggle('dang-chon', b.dataset.loai === loai),
    );
    const chiBai = loai === 'bai-dang';
    o('.kb-o-kieu').hidden = chiBai;
    o('.kb-o-tl').hidden = chiBai;
    o('.kb-viet').textContent = chiBai ? '✨ Viết bài đăng' : '✨ Viết kịch bản';
    o('.kb-chu-de').placeholder = chiBai
      ? 'Video của bạn nói về gì? vd: Quay cảnh đóng 50 đơn son kem lì trong 1 buổi sáng, giá 159k, freeship'
      : 'vd: Son kem lì màu đỏ gạch, giá 159k, lên môi không khô, tặng kèm cọ';
  }
  function veDanhMuc() {
    o('.kb-kieu').innerHTML = DM.kieu
      .filter((k) => k.id !== 'bai-dang')
      .map((k) => `<option value="${k.id}">${esc(k.ten)}</option>`)
      .join('');
    o('.kb-tl').innerHTML = DM.thoi_luong
      .map(
        (s) =>
          `<option value="${s}" ${s === 30 ? 'selected' : ''}>${s < 60 ? `${s} giây` : s === 60 ? '1 phút' : s === 90 ? '1 phút rưỡi' : `${s / 60} phút`}</option>`,
      )
      .join('');
    o('.kb-mt').innerHTML = Object.entries(DM.muc_tieu)
      .map(([k, v]) => `<option value="${k}">${esc(v)}</option>`)
      .join('');
  }

  function theHtml(kb) {
    const d = kb.dau_vao;
    const k = kb.kq;
    const laBai = d.kieu === 'bai-dang';
    const dangViet = ['cho', 'dang-viet'].includes(kb.trang_thai);
    const tenKieu = DM?.kieu.find((x) => x.id === d.kieu)?.ten || d.kieu;
    const meta = [
      laBai ? 'Bài đăng' : tenKieu,
      laBai ? '' : `${d.thoi_luong} giây`,
      TEN_NT_KB[d.nen_tang] || '',
      kb.ten_ai ? 'AI' : '',
      luc(kb.tao_luc),
      kb.nguon === 'dien-thoai' && kb.ten_thiet_bi ? 'từ ' + kb.ten_thiet_bi : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const nutChep = (truong, ten, i) =>
      `<button type="button" class="nut nho" data-chep-kb="${truong}"${i === undefined ? '' : ` data-i="${i}"`} title="Chép ${ten}">📋</button>`;
    let html = `<div class="kb-ten">${esc(k?.ten || d.chu_de.slice(0, 90))}</div><div class="kb-meta">${esc(meta)}</div>`;
    if (dangViet) html += naoAi(`AI đang suy nghĩ, viết${k ? ' lại' : ''} kịch bản (10–60 giây)`);
    if (kb.trang_thai === 'loi')
      html += `<div class="hop-loi" style="margin-bottom:10px">${esc(kb.loi || 'AI chưa viết được')}</div>`;
    if (k) {
      const hook = (k.hook || [])
        .map((h, i) => `<li><span>${esc(h)}</span>${nutChep('hook', 'hook này', i)}</li>`)
        .join('');
      html += `<div class="kb-bai"${dangViet ? ' style="opacity:.5"' : ''}>
        <div class="kb-dong"><span class="kb-nhan">Tiêu đề</span><div class="kb-chu">${esc(k.tieu_de)}</div>${nutChep('tieu_de', 'tiêu đề')}</div>
        <div class="kb-dong"><span class="kb-nhan">Hook</span><div class="kb-chu"><ol class="kb-hook">${hook}</ol></div><span></span></div>
        <div class="kb-dong"><span class="kb-nhan">Mô tả</span><div class="kb-chu">${esc(k.caption)}</div>${nutChep('caption', 'mô tả')}</div>
        <div class="kb-dong"><span class="kb-nhan">Hashtag</span><div class="kb-chu">${esc((k.hashtag || []).join(' '))}</div>${nutChep('hashtag', 'hashtag')}</div>
      </div>`;
      if (k.canh?.length) {
        const canh = k.canh
          .map(
            (c) =>
              `<div class="kb-canh-1"><span class="kb-giay">${esc(c.thoi_gian || '')}</span><div><div><b>Quay:</b> ${esc(c.hinh)}</div>${c.loi ? `<div><b>Lời:</b> “${esc(c.loi)}”</div>` : ''}${c.chu ? `<div><b>Chữ trên hình:</b> ${esc(c.chu)}</div>` : ''}</div></div>`,
          )
          .join('');
        html += `<details class="kb-canh" open><summary>🎬 Cảnh quay (${k.canh.length} cảnh)</summary>
          ${k.y_tuong ? `<div class="kb-y">Ý tưởng: ${esc(k.y_tuong)}</div>` : ''}${canh}
          ${k.loi_ket ? `<div class="kb-canh-1"><span class="kb-giay">Kết</span><div>${esc(k.loi_ket)}</div></div>` : ''}
          ${k.meo_quay?.length ? `<div style="margin-top:8px"><b>Mẹo quay:</b><ul class="kb-meo">${k.meo_quay.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div>` : ''}
        </details>`;
      }
    }
    const nut = [];
    if (k)
      nut.push(
        '<button type="button" class="nut nho chinh" data-kb="chep-bai">📋 Chép bài đăng</button>',
      );
    if (k?.canh?.length)
      nut.push(
        '<button type="button" class="nut nho" data-kb="chep">📋 Chép cả kịch bản</button>',
        '<button type="button" class="nut nho" data-kb="tai">⬇ Tải file .txt</button>',
      );
    if (!dangViet)
      nut.push(
        '<button type="button" class="nut nho nhe" data-kb="lai">↻ Viết lại</button>',
        '<button type="button" class="nut nho nguy" data-kb="xoa">Xóa</button>',
      );
    html += `<div class="hang-nut">${nut.join('')}</div>
      <div class="kb-lai" hidden><input class="o-nhap" maxlength="1000" placeholder="Muốn viết khác thế nào? vd: hài hơn, ngắn hơn, nhấn mạnh giá (để trống = viết bản khác hẳn)">
      <div class="hang-nut" style="margin-top:8px"><button type="button" class="nut chinh nho" data-kb="lai-gui">Viết lại</button><button type="button" class="nut nho" data-kb="lai-huy">Thôi</button></div></div>`;
    return html;
  }

  function ve() {
    const khung = o('.kb-ds');
    for (const [id, t] of THE) {
      if (!DS.some((x) => x.id === id)) {
        t.el.remove();
        THE.delete(id);
      }
    }
    DS.forEach((kb, i) => {
      let t = THE.get(kb.id);
      if (!t) {
        const el = document.createElement('article');
        el.className = 'the kb-the';
        el.dataset.id = kb.id;
        t = { el, sig: '' };
        THE.set(kb.id, t);
      }
      const sig = JSON.stringify([kb.trang_thai, kb.loi, kb.kq, kb.ten_ai]);
      if (sig !== t.sig) {
        t.sig = sig;
        t.el.innerHTML = theHtml(kb);
      }
      if (khung.children[i] !== t.el) khung.insertBefore(t.el, khung.children[i] || null);
    });
    o('.kb-trong').hidden = DS.length > 0;
  }

  async function nap() {
    clearTimeout(henNap);
    try {
      const j = await goi('kich-ban');
      DS = j.kich_ban;
      if (!DM) {
        DM = j.danh_muc;
        veDanhMuc();
      }
      o('.kb-ai').innerHTML =
        j.ai === 'mau'
          ? '<span style="color:var(--do)">AI đang bận: bấm Báo lỗi / Góp ý để LDH hỗ trợ</span>'
          : 'AI đang dùng: <b>AI</b>';
      ve();
    } catch {
      /* thử lại lần mở sau */
    }
    // Còn kịch bản đang viết thì tự xem lại mỗi 2 giây (chỉ khi tab này đang mở)
    if (
      DS.some((x) => ['cho', 'dang-viet'].includes(x.trang_thai)) &&
      goc.isConnected &&
      !goc.closest('[hidden]')
    )
      henNap = setTimeout(nap, 2000);
  }

  goc.addEventListener('click', async (e) => {
    const bLoai = e.target.closest('.kb-loai button');
    if (bLoai) {
      loai = bLoai.dataset.loai;
      return veLoai();
    }
    try {
      if (e.target.closest('.kb-viet')) {
        const nut = o('.kb-viet');
        nut.disabled = true;
        try {
          await goi('kich-ban', {
            ...themThan(),
            chu_de: o('.kb-chu-de').value,
            kieu: loai === 'bai-dang' ? 'bai-dang' : o('.kb-kieu').value,
            thoi_luong: Number(o('.kb-tl').value),
            nen_tang: o('.kb-nt').value,
            muc_tieu: o('.kb-mt').value,
            giong_van: o('.kb-giong').value,
            ghi_chu: o('.kb-ghi-chu').value,
            tham_khao: o('.kb-tham-khao').value,
          });
          thongBao(loai === 'bai-dang' ? 'AI đang viết bài đăng' : 'AI đang viết kịch bản');
          o('.kb-chu-de').value = '';
          await nap();
        } finally {
          nut.disabled = false;
        }
        return;
      }
      const the = e.target.closest('.kb-the');
      const kb = the && DS.find((x) => x.id === the.dataset.id);
      if (!kb) return;
      const k = kb.kq || {};
      const bChep = e.target.closest('button[data-chep-kb]');
      if (bChep) {
        const truong = bChep.dataset.chepKb;
        const chu =
          truong === 'hook'
            ? k.hook?.[Number(bChep.dataset.i)]
            : truong === 'hashtag'
              ? (k.hashtag || []).join(' ')
              : k[truong];
        if (!chu) return thongBao('Chưa có gì để chép', true);
        return thongBao(
          (await chep(chu)) ? 'Đã chép' : 'Máy không cho chép tự động, hãy bôi đen rồi chép tay',
        );
      }
      const nut = e.target.closest('button[data-kb]');
      if (!nut) return;
      const v = nut.dataset.kb;
      if (v === 'chep-bai')
        thongBao(
          (await chep(chuBaiDang(k)))
            ? 'Đã chép bài đăng: dán vào ô chữ khi đăng'
            : 'Máy không cho chép tự động, hãy bôi đen rồi chép tay',
        );
      else if (v === 'chep')
        thongBao(
          (await chep(chuKichBan(kb)))
            ? 'Đã chép cả kịch bản'
            : 'Máy không cho chép tự động, hãy bôi đen rồi chép tay',
        );
      else if (v === 'tai') {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(
          new Blob(['﻿' + chuKichBan(kb).replace(/\n/g, '\r\n')], {
            type: 'text/plain;charset=utf-8',
          }),
        );
        a.download = `Kich ban - ${
          (k.ten || kb.dau_vao.chu_de)
            .replace(/[\\/:*?"<>|\n\r]+/g, ' ')
            .trim()
            .slice(0, 60) || kb.id
        }.txt`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } else if (v === 'lai') {
        $('.kb-lai', the).hidden = false;
        $('.kb-lai input', the).focus();
      } else if (v === 'lai-huy') $('.kb-lai', the).hidden = true;
      else if (v === 'lai-gui') {
        nut.disabled = true;
        await goi(`kich-ban/${kb.id}/viet-lai`, {
          yeu_cau: $('.kb-lai input', the).value.trim(),
        });
        thongBao('AI đang viết lại');
        await nap();
      } else if (v === 'xoa') {
        if (!(await hoiOk('Xóa kịch bản này?'))) return;
        await goi(`kich-ban/${kb.id}/xoa`, {});
        await nap();
      }
    } catch (er) {
      thongBao(er.message, true);
      $$('button[data-kb="lai-gui"]', goc).forEach((b) => {
        b.disabled = false;
      });
    }
  });

  veLoai();
  return { nap };
}

// Chép chữ: trang điện thoại chạy http trong mạng nhà nên không có navigator.clipboard, phải dùng cách cũ
// 🩺 Cổng kiểm từ cấm: hỏi máy chủ trước (kiem_vp), còn từ ĐỎ thì hỏi chủ shop có đăng tiếp không
export async function dangCoKiem(goi, duong, than) {
  try {
    return await goi(duong, { ...than, kiem_vp: true });
  } catch (e) {
    if (e.ma !== 'VI_PHAM') throw e;
    const ds = (e.vi_pham || []).map((x) => '• ' + x).join('\n');
    if (
      !(await hoiOk(
        `🩺 Video còn từ dễ bị nền tảng gỡ / hạn chế:\n\n${ds}\n\nBấm OK để vẫn đăng.\nBấm Hủy rồi chọn 🛠 Sửa giúp tôi trên thẻ video để AI sửa trước.`,
      ))
    )
      throw new Error('Đã dừng đăng: bấm 🛠 Sửa giúp tôi trên thẻ video để sửa từ vi phạm');
    return goi(duong, than);
  }
}
export async function chep(chu) {
  try {
    await navigator.clipboard.writeText(chu);
    return true;
  } catch {
    /* thử cách cũ */
  }
  const o = document.createElement('textarea');
  o.value = chu;
  o.setAttribute('readonly', '');
  o.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px';
  document.body.append(o);
  o.select();
  o.setSelectionRange(0, chu.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    /* không chép được */
  }
  o.remove();
  return ok;
}

// ---------- Gửi file lên máy tính ----------
// Chia khúc (tự co giãn theo tốc độ mạng), thanh tiến độ chạy liền mạch.
// Mất Wi-Fi, khóa màn hình hay chuyển sang app khác: mở lại trang là gửi tiếp đúng chỗ đang dở.
const MB = 1024 * 1024;
let danhThuc = () => {};
function nguGoiDuoc(ms) {
  return new Promise((r) => {
    const h = setTimeout(r, ms);
    danhThuc = () => {
      clearTimeout(h);
      r();
    };
  });
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) danhThuc();
  });
  window.addEventListener('online', () => danhThuc());
  window.addEventListener('pageshow', () => danhThuc());
}

// Dấu vân tay của file (256 KB đầu + 64 KB cuối): iPhone hay đổi tên file tạm mỗi lần chọn,
// nhờ dấu này máy tính vẫn nhận ra đúng file đang gửi dở để gửi tiếp
async function dauVanTay(file) {
  try {
    const dau = new Uint8Array(await file.slice(0, 262144).arrayBuffer());
    const cuoi =
      file.size > 327680
        ? new Uint8Array(await file.slice(file.size - 65536).arrayBuffer())
        : new Uint8Array(0);
    let a = 0x811c9dc5;
    let b = 5381;
    for (const m of [dau, cuoi]) {
      for (let i = 0; i < m.length; i++) {
        a = Math.imul(a ^ m[i], 16777619);
        b = (Math.imul(b, 33) + m[i]) | 0;
      }
    }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  } catch {
    return '';
  }
}

// iPhone có thể thu hồi file tạm của video đã chọn (chuyển app, khóa máy lâu, thiếu bộ nhớ): lúc đó mọi lần gửi
// đều lỗi ngay và trông như "mất kết nối" mãi. Thử đọc 1 byte để biết, mất thì dừng và bảo chọn lại.
async function docDuocFile(file, tu = 0) {
  try {
    const o = Math.min(tu, Math.max(0, file.size - 1));
    // iPhone có thể treo luôn khi đọc file đã bị thu hồi: quá 6 giây không đọc được thì coi như mất
    return await Promise.race([
      file
        .slice(o, o + 1)
        .arrayBuffer()
        .then(() => true),
      ngu(6000).then(() => false),
    ]);
  } catch {
    return false;
  }
}
const loiFileMat = (ten = '') =>
  Object.assign(
    new Error(
      `Điện thoại không đọc được video này nữa${ten ? ' (' + ten + ')' : ''}: iPhone đã thu hồi file tạm (thường do chuyển app, khóa máy lâu hoặc video còn đang tải từ iCloud). Bấm "Chọn video" và chọn lại đúng video này: máy tính giữ phần đã nhận và gửi tiếp phần còn lại.`,
    ),
    { dung: true },
  );

// Đọc hẳn khúc vào bộ nhớ rồi mới gửi (không đưa thẳng file của bảng chọn ảnh cho XHR): Safari iPhone đọc file
// trong lúc gửi mà lỗi thì chỉ báo "mất kết nối" chung chung, máy tính không nhận được byte nào. Đọc trước thì biết
// đúng lỗi (NotReadableError...) và báo cho người dùng chọn lại video.
async function docKhuc(file, a, b) {
  let buf;
  try {
    buf = await Promise.race([
      file.slice(a, b).arrayBuffer(),
      ngu(30000).then(() => {
        throw Object.assign(new Error('đọc video quá 30 giây'), {
          name: 'Timeout',
        });
      }),
    ]);
  } catch (e) {
    throw Object.assign(loiFileMat(`${e.name || 'Lỗi'}: ${e.message}`), {
      fileMat: true,
    });
  }
  if (buf.byteLength !== b - a)
    throw Object.assign(loiFileMat(`đọc được ${buf.byteLength}/${b - a} byte`), { fileMat: true });
  return new Blob([buf]);
}

function guiKhuc(url, hdr, khuc, khiTienDo, dk = {}) {
  return new Promise((ok, hong) => {
    const x = new XMLHttpRequest();
    dk.huy = () => x.abort();
    x.open('PUT', url);
    for (const [k, v] of Object.entries(hdr)) x.setRequestHeader(k, v);
    x.setRequestHeader('Content-Type', 'application/octet-stream');
    let hen;
    // 30 giây đường truyền không nhúc nhích thì coi như đứt, bỏ khúc này để gửi lại
    const canh = () => {
      clearTimeout(hen);
      hen = setTimeout(() => x.abort(), 30000);
    };
    // iPhone (Safari) báo đã gửi 100% ngay khi mới nạp khúc vào bộ đệm, rồi im lặng trong lúc gửi thật:
    // lúc đó chờ theo độ lớn khúc (tính mạng chậm 100 KB/giây), không cắt sau 30 giây rồi gửi lại mãi
    const choHet = Math.max(45000, (khuc.size / 40960) * 1000); // tính mạng rất chậm 40 KB/giây mỗi luồng
    x.upload.onprogress = (e) => {
      if (e.lengthComputable && e.loaded >= e.total) {
        clearTimeout(hen);
        hen = setTimeout(() => x.abort(), choHet);
      } else canh();
      khiTienDo(e.loaded);
    };
    x.onload = () => {
      clearTimeout(hen);
      let j = {};
      try {
        j = JSON.parse(x.responseText);
      } catch {
        /* không phải JSON */
      }
      ok({ status: x.status, j });
    };
    x.onerror = () => {
      clearTimeout(hen);
      hong(new Error('mất kết nối'));
    };
    x.onabort = () => {
      clearTimeout(hen);
      hong(new Error('đường truyền đứng quá lâu'));
    };
    canh();
    x.send(khuc);
  });
}

// Gửi nhiều phần cùng lúc (mặc định 4 luồng): qua Internet / Cloudflare 1 luồng thường bị giới hạn tốc độ,
// nhiều luồng song song mới dùng hết đường truyền. Máy tính nhận từng phần rồi ghép lại đúng thứ tự.
// Khúc gửi lỗi mạng: hỏi máy tính file này còn nhận không. Máy tính bấm Hủy thì khúc đang gửi bị cắt ngang,
// Safari chỉ báo "mất kết nối" chứ không thấy câu trả lời "đã hủy": hỏi lại để dừng ngay, không thử lại mãi.
async function hoiTinhTrang(api, hdr, id) {
  try {
    const r = await fetch(`${api}tai-len/${id}/tien-do`, {
      headers: hdr,
      cache: 'no-store',
    });
    if (!r.ok) return '';
    const j = await r.json();
    return j.huy ? 'huy' : j.xong ? 'xong' : '';
  } catch {
    return '';
  }
}
const loiHuy = () =>
  Object.assign(new Error('Máy tính đã hủy nhận file này'), {
    dung: true,
    huy: true,
  });

async function taiSongSong(file, { api, hdr, tienDo, batDau, id, tu, soLuong }) {
  // iPhone / iPad: khúc nhỏ hơn để thanh % sát thực tế và rớt mạng thì gửi lại ít
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Wi-Fi nhà (http, gửi thẳng vào máy tính): khúc to, ít vòng chờ xác nhận. Qua Internet (https, đường hầm): khúc nhỏ.
  // iPhone: 3 luồng × 8 MB trên Wi-Fi nhà (nhanh mà Safari không cắt), 4 MB khi qua Internet.
  const lan = location.protocol === 'http:';
  if (ios && lan) soLuong = Math.min(soLuong, 3);
  const tran = ios ? (lan ? 8 : 4) * MB : (lan ? 32 : 16) * MB;
  const khuc = Math.max(2 * MB, Math.min(tran, Math.ceil(file.size / (soLuong * 3) / MB) * MB));
  const mau = [];
  const tocDo = (da) => {
    const luc0 = performance.now();
    mau.push([luc0, da]);
    while (mau.length > 2 && luc0 - mau[0][0] > 5000) mau.shift();
    return luc0 > mau[0][0] ? ((da - mau[0][1]) / (luc0 - mau[0][0])) * 1000 : 0;
  };
  let loiLien = 0;
  for (;;) {
    // tu = phần liền mạch máy tính đã có; chia phần còn lại thành các khúc
    const hang = [];
    for (let a = tu; a < file.size; a += khuc) hang.push([a, Math.min(file.size, a + khuc)]);
    const dangBay = new Map();
    let daXong = tu;
    let xong = false;
    let dungLai = null;
    let ghi = '';
    const bao = () => {
      let n = daXong;
      for (const v of dangBay.values()) n += v;
      // tốc độ tính theo phần máy tính đã xác nhận nhận đủ (iPhone báo % gửi ảo khi mới nạp bộ đệm)
      tienDo(Math.min(n, file.size), file.size, tocDo(daXong), id, ghi);
    };
    // Canh theo số byte máy tính THẬT SỰ nhận (kể cả khúc đang ghi dở): 25 giây không thêm byte nào trong khi điện thoại
    // đang gửi = khúc đang treo, cắt hết để gửi lại / chuyển sang gửi lần lượt, không ngồi chờ mãi
    const dkBay = new Map();
    let nhanTruoc = -1;
    let lucDoi = Date.now();
    let treo = false;
    const canhTreo = setInterval(async () => {
      if (!dangBay.size || document.hidden) {
        lucDoi = Date.now();
        return;
      }
      try {
        const r = await fetch(`${api}tai-len/${id}/tien-do`, {
          headers: hdr,
          cache: 'no-store',
        });
        if (!r.ok) return; // máy tính bản cũ chưa có đường này
        const j = await r.json();
        if (j.huy) {
          dungLai = loiHuy();
          for (const d of dkBay.values()) d.huy?.();
          return;
        }
        if (j.nhan !== nhanTruoc) {
          nhanTruoc = j.nhan;
          lucDoi = Date.now();
          return;
        }
      } catch {
        return;
      }
      if (Date.now() - lucDoi > 25000) {
        treo = true;
        lucDoi = Date.now();
        for (const d of dkBay.values()) d.huy?.();
      }
    }, 5000);
    const luong = async () => {
      while (!xong && !dungLai && hang.length) {
        const [a, b] = hang.shift();
        dangBay.set(a, 0);
        const dk = {};
        try {
          const du = await docKhuc(file, a, b);
          dkBay.set(a, dk);
          const { status, j } = await guiKhuc(
            `${api}tai-len/${id}/phan?tu=${a}`,
            hdr,
            du,
            (n) => {
              dangBay.set(a, n);
              bao();
            },
            dk,
          ).finally(() => dkBay.delete(a));
          dangBay.delete(a);
          if (status === 401 || status === 403) {
            dungLai = Object.assign(new Error(j.loi || 'Máy tính từ chối'), {
              dung: true,
            });
            break;
          }
          if (status === 409 && j.huy) {
            dungLai = Object.assign(new Error('Đã hủy gửi file này'), {
              dung: true,
              huy: true,
            });
            break;
          }
          if (status === 409 && j.xong) {
            xong = true;
            break;
          }
          if (status === 423) {
            hang.unshift([a, b]);
            ghi = '⏸ Đang tạm dừng, bấm Gửi tiếp để gửi nốt';
            bao();
            await ngu(1500);
            continue;
          }
          if (status < 200 || status >= 300)
            throw new Error(`máy tính trả lỗi HTTP ${status}${j.loi ? ': ' + j.loi : ''}`);
          ghi = '';
          loiLien = 0;
          daXong += b - a;
          if (j.xong) xong = true;
          bao();
        } catch (e) {
          dangBay.delete(a);
          hang.unshift([a, b]);
          if (e.fileMat) {
            dungLai = e;
            break;
          }
          const tt = await hoiTinhTrang(api, hdr, id);
          if (tt === 'huy') {
            dungLai = loiHuy();
            break;
          }
          if (tt === 'xong') {
            xong = true;
            break;
          }
          if (treo) e.message = 'máy tính không nhận được byte nào trong 25 giây (khúc bị treo)';
          if (++loiLien > 60) {
            dungLai = new Error(
              'Mất kết nối với máy tính quá lâu (' +
                e.message +
                '). Chọn lại đúng file này để gửi tiếp.',
            );
            break;
          }
          mau.length = 0;
          ghi = document.hidden
            ? '⏸ Tạm dừng do màn hình tắt · Mở lại để gửi tiếp'
            : `Lỗi khúc ${Math.round(a / MB)} MB: ${e.message}. Đang thử lại (lần ${loiLien})...`;
          bao();
          // Gửi song song lỗi liền 4 lần (màn hình đang mở): chuyển sang gửi lần lượt từng khúc, khúc tự co theo mạng
          if ((loiLien >= 3 || treo) && !document.hidden) {
            dungLai = Object.assign(new Error(e.message), { tuanTu: true });
            break;
          }
          await nguGoiDuoc(Math.min(12000, 700 * loiLien));
        }
      }
    };
    try {
      await Promise.all(Array.from({ length: soLuong }, luong));
    } finally {
      clearInterval(canhTreo);
    }
    if (dungLai) throw dungLai;
    if (xong) break;
    // hết phần để gửi mà máy tính chưa báo xong (gửi lại sau khi rớt mạng...): hỏi lại chỗ đã nhận rồi gửi nốt
    try {
      const j = await batDau();
      id = j.id;
      tu = j.da_nhan;
      if (j.xong || tu >= file.size) break;
    } catch (e) {
      if (e.dung) throw e;
      await nguGoiDuoc(2000);
    }
  }
  tienDo(file.size, file.size, 0, id, '');
  return id;
}

export function studioSelection(files, mode) {
  const videos = files.filter(
    (file) =>
      /^video\//i.test(file.type) ||
      /\.(mp4|mov|m4v|3gp|mkv|webm|avi|mts|m2ts|wmv|flv|hevc)$/i.test(file.name),
  );
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  const batch = id();
  if (mode === 'dang' || !videos.length) return new Map();
  if (mode !== 'rieng' && videos.length > 500)
    throw new Error('Mỗi lượt dựng chung tối đa 500 clip');
  return new Map(
    videos.map((file, index) => [
      file,
      mode === 'rieng'
        ? { id: id(), thu: 1, tong: 1 }
        : { id: batch, thu: index + 1, tong: videos.length },
    ]),
  );
}

export async function taiLenFile(file, { api, hdr = {}, them = {}, tienDo = () => {} }) {
  const dau = await dauVanTay(file);
  const batDau = async () => {
    const r = await fetch(api + 'tai-len/bat-dau', {
      method: 'POST',
      headers: { ...hdr, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ten: file.name,
        kich_thuoc: file.size,
        loai: file.type,
        sua_luc: file.lastModified,
        dau,
        ...them,
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok)
      throw Object.assign(new Error(j.loi || 'Lỗi ' + r.status), {
        dung: r.status === 401 || r.status === 403 || r.status === 413 || Boolean(j.huy),
        huy: Boolean(j.huy),
        huyLo: Boolean(j.huy_lo),
      });
    return j;
  };
  let { id, da_nhan: tu, xong, song_song: soLuong } = await batDau();
  let lyDoTuanTu = '';
  if (soLuong > 1 && !xong && file.size - tu > 4 * MB) {
    try {
      return await taiSongSong(file, {
        api,
        hdr,
        tienDo,
        batDau,
        id,
        tu,
        soLuong,
      });
    } catch (e) {
      if (!e.tuanTu) throw e;
      lyDoTuanTu = e.message;
      ({ id, da_nhan: tu, xong } = await batDau());
    }
  }
  // Chuyển từ gửi song song sang vì lỗi liền: bắt đầu khúc nhỏ 2 MB, mạng ổn thì tự to dần
  let khuc = lyDoTuanTu ? 2 * MB : 8 * MB;
  let loiLien = 0;
  let trungLien = 0;
  const nhan = lyDoTuanTu ? 'Gửi lần lượt từng khúc cho chắc' : '';
  const mau = []; // [lúc, số byte đã gửi] trong 5 giây gần nhất, để tính tốc độ
  const tocDo = (da) => {
    const luc0 = performance.now();
    mau.push([luc0, da]);
    while (mau.length > 2 && luc0 - mau[0][0] > 5000) mau.shift();
    return luc0 > mau[0][0] ? ((da - mau[0][1]) / (luc0 - mau[0][0])) * 1000 : 0;
  };
  tienDo(tu, file.size, 0, id, '');
  while (!xong && tu < file.size) {
    try {
      const t0 = performance.now();
      const phan = await docKhuc(file, tu, Math.min(file.size, tu + khuc));
      const tuNay = tu;
      // canh treo như gửi song song: 25 giây máy tính không thêm byte nào thì cắt khúc này gửi lại
      const dk = {};
      let nhanTruoc = -1;
      let lucDoi = Date.now();
      const canhTreo = setInterval(async () => {
        if (document.hidden) {
          lucDoi = Date.now();
          return;
        }
        try {
          const r = await fetch(`${api}tai-len/${id}/tien-do`, {
            headers: hdr,
            cache: 'no-store',
          });
          if (!r.ok) return;
          const jj = await r.json();
          if (jj.nhan !== nhanTruoc) {
            nhanTruoc = jj.nhan;
            lucDoi = Date.now();
            return;
          }
        } catch {
          return;
        }
        if (Date.now() - lucDoi > 25000) {
          dk.treo = true;
          dk.huy?.();
        }
      }, 5000);
      const { status, j } = await guiKhuc(
        `${api}tai-len/${id}?tu=${tu}`,
        hdr,
        phan,
        (n) => tienDo(tuNay + n, file.size, tocDo(tuNay), id, nhan),
        dk,
      )
        .catch((e) => {
          throw dk.treo
            ? new Error('máy tính không nhận được byte nào trong 25 giây (khúc bị treo)')
            : e;
        })
        .finally(() => clearInterval(canhTreo));
      if (status === 401 || status === 403)
        throw Object.assign(new Error(j.loi || 'Máy tính từ chối'), {
          dung: true,
        });
      if (status === 409 && j.huy)
        throw Object.assign(new Error('Đã hủy gửi file này'), {
          dung: true,
          huy: true,
        });
      if (status === 423) {
        // Bấm Tạm dừng (ở máy tính hoặc điện thoại): đứng chờ, bấm Gửi tiếp là chạy lại từ chỗ dở
        tu = j.da_nhan ?? tu;
        mau.length = 0;
        loiLien = 0;
        tienDo(tu, file.size, 0, id, '⏸ Đang tạm dừng, bấm Gửi tiếp để gửi nốt');
        await ngu(1500);
        continue;
      }
      if (status === 409) {
        if (++trungLien > 80) throw new Error(j.loi || 'máy tính đang bận với file này');
        tu = j.da_nhan ?? tu;
        xong = Boolean(j.xong);
        mau.length = 0;
        await ngu(400);
        continue;
      }
      if (status < 200 || status >= 300)
        throw new Error(`máy tính trả lỗi HTTP ${status}${j.loi ? ': ' + j.loi : ''}`);
      // Mỗi khúc gửi khoảng 6 giây: mạng yếu thì khúc nhỏ (đứt giữa chừng ít mất công), mạng khỏe thì khúc to
      const giayKhuc = Math.max(0.05, (performance.now() - t0) / 1000);
      khuc = Math.round(Math.min(48 * MB, Math.max(MB, (phan.size / giayKhuc) * 8)));
      tu = j.da_nhan;
      xong = j.xong;
      loiLien = 0;
      trungLien = 0;
      tienDo(tu, file.size, tocDo(tu), id, nhan);
    } catch (e) {
      if (e.dung) throw e;
      const tt = await hoiTinhTrang(api, hdr, id);
      if (tt === 'huy') throw loiHuy();
      if (tt === 'xong') break;
      loiLien++;
      if (loiLien > 60)
        throw new Error(
          'Mất kết nối với máy tính quá lâu (' +
            e.message +
            '). Chọn lại đúng file này để gửi tiếp.',
        );
      mau.length = 0;
      khuc = Math.max(MB, Math.round(khuc / 2)); // lỗi thì thu nhỏ khúc
      tienDo(
        tu,
        file.size,
        0,
        id,
        document.hidden
          ? '⏸ Tạm dừng do màn hình tắt · Mở lại để gửi tiếp'
          : `Lỗi ở ${Math.round(tu / MB)} MB: ${e.message}. Đang thử lại (lần ${loiLien})...`,
      );
      await nguGoiDuoc(Math.min(12000, 700 * loiLien));
      try {
        const j = await batDau();
        id = j.id;
        tu = j.da_nhan;
        xong = j.xong;
      } catch (e2) {
        if (e2.dung) throw e2;
      }
    }
  }
  tienDo(file.size, file.size, 0, id, '');
  return id;
}

// Hộp hỏi riêng của LUU DINH HUNG (thay prompt / confirm / alert của trình duyệt: ở giữa màn hình, không hiện "localhost cho biết")
export function hopHoi(
  chu,
  { nhap = false, macDinh = '', chiOk = false, nutOk = 'Đồng ý', nutHuy = 'Hủy', goiY = '' } = {},
) {
  return new Promise((xong) => {
    const nen = document.createElement('div');
    nen.className = 'hop-hoi-nen';
    const dong = String(chu || '').split('\n');
    const dau = dong.shift();
    nen.innerHTML = `<div class="hop-hoi" role="dialog" aria-modal="true"><div class="hh-dau">${esc(dau)}</div>${dong.join('\n').trim() ? `<div class="hh-chu">${esc(dong.join('\n').trim()).replace(/\n/g, '<br>')}</div>` : ''}${nhap ? `<input class="hh-o" type="text" placeholder="${esc(goiY)}">` : ''}<div class="hh-nut">${chiOk ? '' : `<button type="button" class="nut" data-hh="huy">${esc(nutHuy)}</button>`}<button type="button" class="nut chinh" data-hh="ok">${esc(chiOk ? 'Đã hiểu' : nutOk)}</button></div></div>`;
    document.body.append(nen);
    const o = nen.querySelector('.hh-o');
    if (o) {
      o.value = macDinh || '';
      setTimeout(() => {
        o.focus();
        o.select();
      }, 30);
    } else setTimeout(() => nen.querySelector('[data-hh="ok"]').focus(), 30);
    const ket = (ok) => {
      nen.remove();
      document.removeEventListener('keydown', phim, true);
      xong(nhap ? (ok ? o.value : null) : chiOk ? undefined : ok);
    };
    const phim = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        ket(false);
      } else if (e.key === 'Enter' && (o ? document.activeElement === o : true)) {
        e.preventDefault();
        ket(true);
      }
    };
    document.addEventListener('keydown', phim, true);
    nen.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hh]');
      if (b) ket(b.dataset.hh === 'ok');
      else if (e.target === nen && !nhap) ket(false);
    });
  });
}
export const hoiOk = (chu) => hopHoi(chu);
export const hoiNhap = (chu, macDinh = '') => hopHoi(chu, { nhap: true, macDinh });
export const baoOk = (chu) => hopHoi(chu, { chiOk: true });

// ---------- Bảng tiến trình (máy tính): AI đang làm / đang đăng, cùng dữ liệu với điện thoại ----------
const BUOC_AI = [
  'Nhận file',
  'Xem khung hình',
  'Nghe lời nói',
  'Đọc kênh cũ',
  'Viết tiêu đề / mô tả / hashtag',
  'Làm ảnh bìa',
  'Sẵn sàng đăng',
];
function chiSoBuocAi(job) {
  const b = job.buoc || '';
  if (job.trang_thai === 'cho-xu-ly') return 1;
  if (/Làm ảnh bìa 3 mẫu/i.test(b)) return 5;
  if (/viết|AI đang xem/i.test(b)) return 4;
  if (/Nghe lời nói|Tách tiếng/i.test(b)) return 2;
  return 1; // Đọc video, Tạo ảnh bìa, Cắt khung hình
}
const conLai = (giay) =>
  giay < 60
    ? `còn ~${Math.max(5, Math.round(giay / 5) * 5)} giây`
    : `còn ~${Math.round(giay / 60)} phút`;
export function bangTienTrinh(job) {
  if (['cho-xu-ly', 'dang-xu-ly'].includes(job.trang_thai)) {
    const i = chiSoBuocAi(job);
    const pt = job.trang_thai === 'dang-xu-ly' ? Math.max(2, Number(job.tien_do) || 0) : null;
    const qua = job.xl_luc ? (Date.now() - job.xl_luc) / 1000 : 0;
    const uoc = pt && pt >= 8 && qua > 5 ? conLai((qua * (100 - pt)) / pt) : '';
    const chu =
      job.trang_thai === 'cho-xu-ly'
        ? job.buoc === 'Chờ AI'
          ? 'AI chuẩn bị đọc video'
          : job.buoc || 'Chờ tới lượt AI'
        : job.buoc || 'AI đang làm việc';
    const chuoi = BUOC_AI.map(
      (t, k) =>
        `<li class="${k < i ? 'xong' : k === i ? 'dang' : ''}"><b>${k < i ? '✓' : k + 1}</b><span>${esc(t)}</span></li>`,
    ).join('');
    return `<div class="bang-tt">${naoAi(chu + (uoc ? ' · ' + uoc : ''), pt)}<ol class="btt-chuoi">${chuoi}</ol></div>`;
  }
  if (job.trang_thai === 'dang-dang') {
    const dt = job.dang_tien || {};
    const hang = kenhCua(job)
      .filter((k) => ['dang', 'cho'].includes(job.dang?.[k.id]?.trang_thai))
      .map((k) => {
        const d = dt[k.id] || {
          chu: job.dang[k.id].trang_thai === 'cho' ? 'Chờ tới lượt' : 'Đang đăng',
          pt: null,
        };
        const co = Number.isFinite(d.pt) && !d.cho;
        return `<div class="btt-kenh"><div class="btt-dau"><span>${d.cho ? 'Chờ đăng' : 'Đang đăng'} ${bieuKenh(k, 16)}</span>${co ? `<small>${d.pt}%</small>` : ''}</div><div class="ray${co ? '' : ' vo-han'}"><i style="width:${co ? Math.max(4, d.pt) : 38}%"></i></div><div class="btt-buoc">${esc(d.chu)}</div></div>`;
      })
      .join('');
    return hang
      ? `<div class="bang-tt dang">${naoAi(
          'Đang đăng lên ' +
            kenhCua(job)
              .filter((k) => ['dang', 'cho'].includes(job.dang?.[k.id]?.trang_thai))
              .map((k) => k.ten)
              .join(', '),
        )}${hang}</div>`
      : '';
  }
  return '';
}

// Kênh khách vừa hủy đăng: 1 dòng xám nhỏ "Đã hủy YouTube lúc 20:36" (không phải lỗi, kênh đã về Chưa đăng)
export function ghiChuHuy(job) {
  const p2 = (n) => String(n).padStart(2, '0');
  const ds = Object.entries(job.huy_luc || {})
    .filter(([kid, ts]) => ts && !job.dang?.[kid] && Date.now() - ts < 3 * 864e5)
    .map(([kid, ts]) => {
      const k = kenhCua(job).find((x) => x.id === kid);
      const t = new Date(ts);
      const nh = job.yt_nhap_bo?.[kid];
      return `${esc(k?.ten || kid)} lúc ${p2(t.getHours())}:${p2(t.getMinutes())}${nh ? ` (bản nháp còn trong Studio: <a href="https://studio.youtube.com/video/${esc(nh)}/edit" target="_blank" rel="noopener">xóa tay</a>)` : ''}`;
    });
  return ds.length ? `<div class="ghi-huy">Đã hủy đăng ${ds.join(', ')}</div>` : '';
}

// ---------- Đổi hồ sơ shop của 1 video (bấm nhãn 🏪 ▾ trên thẻ, máy tính + điện thoại) ----------
// Kênh đăng đổi theo hồ sơ mới, tiêu đề / mô tả giữ nguyên; hỏi có cho AI viết lại theo shop mới không
export function nhanHoSo(job, coNhieu) {
  if (!coNhieu) return '';
  if ((job.loai && job.loai !== 'video') || job.chi_chuyen)
    return ` <span class="huy-hieu xam">🏪 ${esc(job.ten_ho_so || '')}</span>`;
  const khoa =
    ['dang-tai', 'dang-xu-ly', 'dang-dang'].includes(job.trang_thai) ||
    Object.values(job.dang || {}).some((d) => ['hen', 'cho', 'dang'].includes(d?.trang_thai));
  return khoa
    ? ` <span class="huy-hieu xam nhan-hs khoa" title="Đang làm / đang đăng / đã hẹn: chưa đổi hồ sơ được">🏪 ${esc(job.ten_ho_so || '')}</span>`
    : ` <button type="button" class="huy-hieu xam nhan-hs" data-doi-hs="${esc(job.id)}" title="Bấm để chuyển video sang hồ sơ shop khác">🏪 ${esc(job.ten_ho_so || '')} <span class="mui-hs">▾</span></button>`;
}
export function chonHoSo(ds, hienTai) {
  return new Promise((xong) => {
    const nen = document.createElement('div');
    nen.className = 'hop-hoi-nen';
    nen.innerHTML = `<div class="hop-hoi" role="dialog" aria-modal="true"><div class="hh-dau">🏪 Chuyển video sang hồ sơ nào?</div><div class="hh-chu">Kênh đăng đổi theo hồ sơ mới. Tiêu đề, mô tả giữ nguyên. File trên máy chuyển sang thư mục của hồ sơ mới.</div><div class="hh-ds-hs">${ds.map((h) => `<button type="button" class="hh-hs${h.id === hienTai ? ' dang' : ''}" data-hs="${esc(h.id)}" ${h.id === hienTai ? 'disabled' : ''}>🏪 <b>${esc(h.ten)}</b>${h.id === hienTai ? ' <small>(đang ở đây)</small>' : ''}</button>`).join('')}</div><div class="hh-nut"><button type="button" class="nut" data-hh="huy">Đóng</button></div></div>`;
    document.body.append(nen);
    const ket = (v) => {
      nen.remove();
      document.removeEventListener('keydown', phim, true);
      xong(v);
    };
    const phim = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        ket(null);
      }
    };
    document.addEventListener('keydown', phim, true);
    nen.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hs]');
      if (b) return ket(b.dataset.hs);
      if (e.target.closest('[data-hh]') || e.target === nen) ket(null);
    });
  });
}
export async function doiHoSoViec(job, ds, goi) {
  const dich = await chonHoSo(ds, job.ho_so);
  if (!dich) return false;
  const hs = ds.find((h) => h.id === dich);
  await goi(`viec/${job.id}/chuyen-ho-so`, { ho_so: dich });
  thongBao(`Đã chuyển sang hồ sơ "${hs?.ten || ''}"`);
  if (job.noi_dung && Object.keys(job.noi_dung).length) {
    const viet = await hopHoi(
      `✨ Viết lại cho hợp shop mới?\nAI viết lại tiêu đề, mô tả, hashtag theo shop "${hs?.ten || ''}". Chọn "Giữ nguyên" thì không tốn lượt.`,
      { nutOk: '✨ Viết lại', nutHuy: 'Giữ nguyên' },
    );
    if (viet) {
      await goi(`viec/${job.id}/ai-lai`, {});
      thongBao('✨ AI đang viết lại theo shop mới');
    }
  }
  return true;
}
