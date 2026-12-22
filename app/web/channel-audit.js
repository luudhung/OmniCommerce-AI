// 🩺 Tab Khám kênh: nút Khám ngay + màn quét từng bước, điểm sức khỏe, soát vi phạm tô đỏ, từ khóa, biểu đồ, nguy cơ, đề xuất.
// Số liệu đều do máy chủ đọc thật; chưa có thì ghi "đang thu thập". Bản miễn phí: máy chủ chỉ gửi điểm + 3 lỗi đầu.
import { $, esc, thongBao, chep } from '/web/shared.js';

const TEN_NHOM = {
  tuan_thu: 'Tuân thủ',
  noi_dung: 'Nội dung',
  deu_dan: 'Đều đặn',
  tuong_tac: 'Tương tác',
  seo: 'SEO / từ khóa',
};
const GT_NHOM = {
  tuan_thu: 'Không có từ cấm, không bị gỡ / hạn chế',
  noi_dung: 'Tiêu đề rõ, có mô tả, đủ hashtag, không trùng',
  deu_dan: 'Đăng đều mỗi ngày, không bỏ ngày, không quá dày',
  tuong_tac: 'View tăng hay giảm, tỉ lệ thả tim',
  seo: 'Tiêu đề có từ khóa chính, hashtag hợp lý',
};
const MAU = { xanh: '#12b76a', vang: '#f79009', do: '#f04438', xam: '#98a2b3' };
const mauDiem = (d) => (d == null ? 'xam' : d >= 70 ? 'xanh' : d >= 40 ? 'vang' : 'do');
const soGon = (n) =>
  n == null
    ? '–'
    : n >= 1e6
      ? (n / 1e6).toFixed(1).replace('.0', '') + 'M'
      : n >= 1e3
        ? (n / 1e3).toFixed(1).replace('.0', '') + 'K'
        : String(n);
const THU = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function vong(diem, co, day = 10, chu = true) {
  const r = co / 2 - day / 2 - 2,
    cv = 2 * Math.PI * r,
    m = MAU[mauDiem(diem)];
  return `<svg class="k2-vong" width="${co}" height="${co}" viewBox="0 0 ${co} ${co}"><circle cx="${co / 2}" cy="${co / 2}" r="${r}" fill="none" stroke="#eef0f4" stroke-width="${day}"/><circle class="k2-cung" cx="${co / 2}" cy="${co / 2}" r="${r}" fill="none" stroke="${m}" stroke-width="${day}" stroke-linecap="round" stroke-dasharray="${cv}" stroke-dashoffset="${cv * (1 - (diem ?? 0) / 100)}" style="--cv:${cv}" transform="rotate(-90 ${co / 2} ${co / 2})"/>${chu ? `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="${co * 0.3}" font-weight="800" fill="#101828">${diem ?? '–'}</text>` : ''}</svg>`;
}
const muiTen = (d) =>
  d == null || d === 0
    ? ''
    : `<span class="k2-doi ${d > 0 ? 'len' : 'xuong'}">${d > 0 ? '↑' : '↓'}${Math.abs(d)}</span>`;

// Tô đỏ / vàng chỗ vi phạm trong 1 đoạn chữ (các chỗ i..j do máy chủ trả)
function toChu(chu, ds) {
  const s = String(chu || '');
  if (!ds?.length) return esc(s);
  let ra = '',
    i = 0;
  for (const h of ds) {
    if (h.i < i) continue;
    ra +=
      esc(s.slice(i, h.i)) +
      `<mark class="vp ${h.muc}" title="${esc(h.ten_nhom + ': ' + h.ly_do)}${h.thay ? ' · Nên thay: ' + esc(h.thay) : ' · Nên bỏ'}">${esc(s.slice(h.i, h.j))}</mark>`;
    i = h.j;
  }
  return ra + esc(s.slice(i));
}

export function gianKham(goc, { goi, hoSo, moTab, denMuc }) {
  const ST = {
    kq: null,
    kenh: '',
    quet: null,
    hen: 0,
    dangQuet: false,
    loc: 'tat-ca',
    daSua: new Set(),
    bao: false,
    kieuBao: '',
  };
  goc.innerHTML = '<div id="k2"></div>';
  const k2 = $('#k2', goc);

  async function nap() {
    try {
      const r = await goi('kham-kenh/sau?ho_so=' + encodeURIComponent(hoSo() || ''));
      ST.bao = r.bao;
      ST.kieuBao = r.kieu_bao;
      if (r.quet && !r.quet.xong) {
        ST.dangQuet = true;
        ST.quet = r.quet;
        veQuet();
        hoiQuet();
        return;
      }
      ST.kq = r.kq;
      ve();
    } catch (e) {
      k2.innerHTML = `<div class="the k2-trong">⚠️ ${esc(e.message)}</div>`;
    }
  }

  async function khamNgay() {
    if (ST.dangQuet) return;
    ST.dangQuet = true;
    ST.quet = { buoc: [], nhat_ky: [], pt: 0 };
    veQuet();
    try {
      await goi('kham-kenh/quet', { ho_so: hoSo() });
    } catch (e) {
      ST.dangQuet = false;
      thongBao(e.message, true);
      return ve();
    }
    hoiQuet();
  }
  function hoiQuet() {
    clearTimeout(ST.hen);
    ST.hen = setTimeout(async () => {
      try {
        const r = await goi('kham-kenh/sau?ho_so=' + encodeURIComponent(hoSo() || ''));
        ST.quet = r.quet;
        veQuet();
        if (r.quet?.xong) {
          ST.dangQuet = false;
          if (r.quet.loi) {
            thongBao(r.quet.loi, true);
          }
          ST.kq = r.kq;
          setTimeout(ve, 700);
          return;
        }
      } catch {
        /* thử lại */
      }
      hoiQuet();
    }, 450);
  }

  // ---------- Màn quét: tiến trình theo từng bước thật + nhật ký chạy chữ ----------
  function veQuet() {
    const q = ST.quet || { buoc: [], nhat_ky: [], pt: 0 };
    let man = $('.k2-quet', k2);
    if (!man) {
      k2.innerHTML = `<section class="the k2-quet"><div class="k2-q-trai"><div class="k2-radar"><i></i><b class="k2-q-pt">0%</b><small>đang khám</small></div></div>
        <div class="k2-q-phai"><h3>🩺 Đang khám kênh…</h3><div class="k2-q-thanh"><i></i></div><ol class="k2-q-buoc"></ol><div class="k2-q-log"></div></div></section>`;
      man = $('.k2-quet', k2);
    }
    const pt = q.xong ? 100 : Math.max(q.pt || 0, Math.min(95, ((q.buoc.length - 0.5) / 7) * 100));
    $('.k2-q-pt', man).textContent = Math.round(pt) + '%';
    $('.k2-q-thanh i', man).style.width = pt + '%';
    $('.k2-q-buoc', man).innerHTML = q.buoc
      .map(
        (b) =>
          `<li class="${b.tt}"><span>${b.tt === 'dang' ? '<span class="cham-quay"></span>' : b.tt === 'canh' ? '⚠' : '✓'}</span><b>${esc(b.ten)}</b>${b.chi_tiet ? `<small>${esc(b.chi_tiet)}</small>` : ''}</li>`,
      )
      .join('');
    const log = $('.k2-q-log', man);
    const da = log.childElementCount;
    for (const d of q.nhat_ky.slice(da)) {
      const p = document.createElement('div');
      p.className = 'k2-log ' + (d.muc || '');
      p.textContent = '› ' + d.chu;
      log.append(p);
    }
    log.scrollTop = log.scrollHeight;
  }

  // ---------- Kết quả ----------

  function ve() {
    const kq = ST.kq;
    const dau = `<section class="the k2-dau"><div><h2>🩺 Khám kênh</h2><p class="goi-y-nho">Soát vi phạm, chấm điểm sức khỏe, từ khóa, nguy cơ và việc nên làm hôm nay cho từng kênh.${kq ? ` Khám gần nhất: ${new Date(kq.luc).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}` : ''}</p></div>
      <div class="k2-dau-nut">${kq ? '<button type="button" class="nut nho" data-k2="in">📄 Xuất báo cáo</button>' : ''}<button type="button" class="nut chinh k2-kham" data-k2="kham">🔍 ${kq ? 'Khám lại' : 'Khám ngay'}</button></div></section>`;
    if (!kq) {
      k2.innerHTML =
        dau +
        `<section class="the k2-trong"><div class="k2-trong-ic">🩺</div><b>Chưa khám lần nào</b><p>Bấm <b>Khám ngay</b>: phần mềm đọc video các kênh, soát ${'từ cấm'} trong tiêu đề, mô tả, hashtag, so giờ đăng với giờ vàng, dò trùng nội dung, rồi chấm điểm từng kênh.</p><button type="button" class="nut chinh k2-kham" data-k2="kham">🔍 Khám ngay</button></section>`;
      return;
    }
    if (!kq.kenh.some((k) => k.id === ST.kenh))
      ST.kenh = (kq.kenh.find((k) => k.diem != null) || kq.kenh[0])?.id || '';
    const k = kq.kenh.find((x) => x.id === ST.kenh);

    const tongDoi = kq.doi?.tong;
    // 1. Điểm
    const diem = `<section class="the k2-diem"><div class="k2-tong">${vong(kq.tong, 150, 14)}<div><b>Điểm sức khỏe chung ${muiTen(tongDoi)}</b><small>${kq.tong == null ? 'Chưa đủ dữ liệu: cần ít nhất 1 video đã đăng' : kq.mau === 'xanh' ? 'Kênh khỏe, giữ nhịp' : kq.mau === 'vang' ? 'Cần chăm thêm' : 'Đang yếu, làm ngay các việc bên dưới'}</small>${kq.so_vp ? `<span class="k2-chip do">${kq.so_vp} chỗ cần sửa</span>` : '<span class="k2-chip xanh">Không thấy từ vi phạm</span>'}</div></div>
      <div class="k2-kenh-ds">${kq.kenh.map((x) => `<button type="button" class="k2-kenh${x.id === ST.kenh ? ' chon' : ''}" data-k2-kenh="${esc(x.id)}">${vong(x.diem, 58, 7)}<span><b>${esc(x.ten)} ${muiTen(kq.doi?.kenh?.[x.id])}</b><small>${x.diem == null ? 'chưa đủ dữ liệu' : x.ket_noi ? x.so_video + ' video' : 'chưa đăng nhập'}</small></span></button>`).join('')}</div></section>`;
    if (!k) {
      k2.innerHTML = dau + diem;
      return;
    }
    const nhom = `<div class="k2-nhom">${Object.entries(TEN_NHOM)
      .map(([id, ten]) => {
        const d = k.nhom[id];
        return `<div class="k2-nhom-dong" title="${esc(GT_NHOM[id])}"><span>${ten}</span><div class="k2-thanh"><i class="${mauDiem(d)}" style="width:${d ?? 0}%"></i></div><b>${d == null ? '<small>đang thu thập</small>' : d}</b></div>`;
      })
      .join('')}</div>`;
    // 2. Đề xuất hôm nay
    const dx = `<section class="the k2-muc"><h3>✅ Việc nên làm hôm nay</h3>${kq.de_xuat.length ? `<ol class="k2-dx">${kq.de_xuat.map((x, i) => `<li class="${x.muc}"><span>${esc(x.viec)}</span><button type="button" class="nut nho${x.muc === 'cao' ? ' chinh' : ''}" data-k2-dx="${i}">${esc(x.nut)}</button></li>`).join('')}</ol>` : '<p class="goi-y-nho">Không có việc gấp. Giữ nhịp đăng đều mỗi ngày.</p>'}
      ${kq.loi_khuyen?.length ? `<div class="k2-lk"><b>💡 Lời khuyên AI theo số liệu kênh</b><ul>${kq.loi_khuyen.map((x) => `<li>${esc(x.viec)}${x.ly_do ? `<small>${esc(x.ly_do)}</small>` : ''}</li>`).join('')}</ul></div>` : ''}
      ${''}</section>`;
    // 3. Nguy cơ
    const ngc = `<section class="the k2-muc"><h3>🚦 Nguy cơ · ${esc(k.ten)}</h3><div class="k2-ng">${k.nguy_co.map((x) => `<div class="k2-ng-o ${x.muc}"><b>${x.muc === 'do' ? '🔴' : x.muc === 'vang' ? '🟡' : '🟢'} ${esc(x.ten)}</b>${`<small>${esc(x.chi_tiet)}</small>`}</div>`).join('')}</div></section>`;
    // 4. Soát vi phạm
    const dsVp = k.vi_pham.filter((x) => ST.loc === 'tat-ca' || x.trang_thai === ST.loc);
    const theVp = (x) => {
      const da = ST.daSua.has(x.id + k.nt);
      const dong = (nhan, chu, ds) =>
        chu || ds?.length
          ? `<div class="k2-vp-dong"><span>${nhan}</span><p>${toChu(chu, ds)}</p></div>`
          : '';
      return `<div class="k2-vp${da ? ' da-sua' : ''}"><div class="k2-vp-dau"><span class="k2-chip ${x.trang_thai === 'cho' ? 'xanh-duong' : 'xam'}">${x.trang_thai === 'cho' ? 'Chờ đăng' : 'Đã đăng'}</span>${x.kq.so_do ? `<span class="k2-chip do">${x.kq.so_do} đỏ</span>` : ''}${x.kq.so_vang ? `<span class="k2-chip vang">${x.kq.so_vang} vàng</span>` : ''}${x.luot != null ? `<small>👁 ${soGon(x.luot)}</small>` : ''}${x.link ? `<a href="${esc(x.link)}" target="_blank" rel="noopener">Mở video ↗</a>` : ''}
        ${da ? '<b class="k2-da">✓ Đã sửa</b>' : `<button type="button" class="nut nho chinh" data-k2-sua="${esc(x.id)}">🛠 Sửa giúp tôi</button>`}</div>
        ${dong('Tiêu đề', x.tieu_de, x.kq.tieu_de)}${dong('Hook', x.hook, x.kq.hook)}${dong('Mô tả', x.mo_ta, x.kq.mo_ta)}${dong('Hashtag', (x.hashtag || []).join(' '), x.kq.hashtag)}
        ${(x.kq.ht || []).map((h) => `<div class="k2-vp-ht ${h.muc}" title="${esc(h.ly_do)}">#️⃣ ${esc(h.chu)}</div>`).join('')}</div>`;
    };
    const vp = `<section class="the k2-muc" id="k2-vp"><div class="k2-muc-dau"><h3>🚫 Soát vi phạm · ${esc(k.ten)}</h3><div class="loc-nho">${[
      ['tat-ca', 'Tất cả'],
      ['cho', 'Chờ đăng'],
      ['da-dang', 'Đã đăng'],
    ]
      .map(
        ([v, t]) =>
          `<button type="button" class="${ST.loc === v ? 'chon' : ''}" data-k2-loc="${v}">${t}</button>`,
      )
      .join('')}</div></div>
      <p class="goi-y-nho">Đã soát ${kq.tu_dien} từ cấm / nhạy cảm của ${esc(k.ten)} (tuyệt đối hóa, chữa bệnh, giá, kéo ra ngoài sàn, fake / auth, so sánh, người lớn, cờ bạc, vũ khí). <mark class="vp do">Đỏ</mark> = dễ bị gỡ, <mark class="vp vang">vàng</mark> = nên sửa. Rê chuột lên từ để xem lý do và từ nên thay.</p>
      ${dsVp.length ? dsVp.map(theVp).join('') : `<div class="k2-trong-nho">✓ Không thấy từ vi phạm${ST.loc !== 'tat-ca' ? ' ở mục này' : ''}</div>`}
      ${''}</section>`;
    // 5. Từ khóa
    let tk = `<section class="the k2-muc"><h3>🔑 Từ khóa · ${esc(k.ten)}</h3>`;
    if (!k.tu_khoa) tk += '<p class="goi-y-nho">Chưa có dữ liệu cho mục này.</p>';
    else if (!k.tu_khoa.top.length)
      tk +=
        '<p class="goi-y-nho">Đang thu thập: cần thêm vài video đã đăng để tìm từ khóa chính.</p>';
    else {
      const max = Math.max(...k.tu_khoa.top.map((x) => x.so));
      tk += `<div class="k2-may">${k.tu_khoa.top.map((x) => `<span style="font-size:${12 + Math.round((x.so / max) * 14)}px;opacity:${0.55 + (x.so / max) * 0.45}">${esc(x.tu)}</span>`).join(' ')}</div>
        <table class="k2-bang"><thead><tr><th>Từ khóa</th><th>Số lần</th><th>Video view tốt nhất</th></tr></thead><tbody>${k.tu_khoa.top
          .slice(0, 10)
          .map(
            (x) =>
              `<tr><td><b>${esc(x.tu)}</b></td><td>${x.so}</td><td>${x.tot ? `${x.tot.link ? `<a href="${esc(x.tot.link)}" target="_blank" rel="noopener">${esc(x.tot.tieu_de.slice(0, 60))}</a>` : esc(x.tot.tieu_de.slice(0, 60))} · 👁 ${soGon(x.tot.luot)}` : '<small>chưa có lượt xem</small>'}</td></tr>`,
          )
          .join('')}</tbody></table>`;
    }
    if (k.tu_khoa) {
      const h = k.tu_khoa.hashtag;
      tk += `<div class="k2-ht"><div><b>Hashtag đang dùng</b><p>${
        h.dung
          .slice(0, 14)
          .map((x) => `<span class="k2-tag">${esc(x.tu)} <small>${x.so}</small></span>`)
          .join(' ') || '<small>chưa có</small>'
      }</p></div>
        ${h.qua_nhieu.length ? `<div><b>⚠ Dùng ở hầu hết video</b><p>${h.qua_nhieu.map((x) => `<span class="k2-tag vang">${esc(x)}</span>`).join(' ')}</p><small>Lặp mãi 1 bộ hashtag: nền tảng khó đẩy video sang người xem mới. Đổi bớt theo nội dung từng video.</small></div>` : ''}
        ${h.qua_it.length ? `<div><b>Chỉ dùng 1 lần</b><p>${h.qua_it.map((x) => `<span class="k2-tag xam">${esc(x)}</span>`).join(' ')}</p></div>` : ''}
        ${kq.tu_khoa_nen_them?.length ? `<div><b>✨ Nên thêm (AI gợi ý theo ngành)</b><p>${kq.tu_khoa_nen_them.map((x) => `<button type="button" class="k2-tag xanh" data-k2-chep="${esc(x)}" title="Bấm để chép">${esc(x)}</button>`).join(' ')}</p></div>` : ''}</div>`;
    }
    tk += '</section>';
    // 6. Biểu đồ
    let bd = `<section class="the k2-muc"><h3>📊 Phân tích · ${esc(k.ten)}</h3>`;
    if (!k.bieu_do) bd += '<p class="goi-y-nho">Chưa có dữ liệu cho mục này.</p>';
    else bd += veBieuDo(k.bieu_do);
    bd += '</section>';
    // 7. Lịch sử điểm
    const ls = kq.lich_diem || [];
    const lich = `<section class="the k2-muc"><h3>📈 Điểm theo ngày</h3>${ls.length >= 2 ? veDuong(ls) : '<p class="goi-y-nho">Đang thu thập: phần mềm tự khám mỗi sáng, từ ngày thứ 2 sẽ có đường điểm.</p>'}
      <div class="kk-bao"><label><input type="checkbox" data-k2-bao ${ST.bao ? 'checked' : ''}> Mỗi sáng tự khám + gửi điểm, vi phạm mới, lời khuyên qua ${ST.kieuBao === 'telegram' ? 'Telegram' : ST.kieuBao === 'tat' ? '(đang tắt báo: chọn Email / Telegram ở Cài đặt)' : 'Email'}</label><button type="button" class="nut nho" data-k2="thu">Gửi thử</button></div></section>`;
    k2.innerHTML =
      dau +
      `<div class="k2-in-dau"><h1>Báo cáo sức khỏe kênh · ${esc(kq.ten_shop || '')}</h1><p>${new Date(kq.luc).toLocaleString('vi-VN')} · LUU DINH HUNG</p></div>` +
      diem.replace(
        '</section>',
        nhom.replace('class="k2-nhom"', `class="k2-nhom" data-ten="${esc(k.ten)}"`) + '</section>',
      ) +
      dx +
      ngc +
      vp +
      tk +
      bd +
      lich;
  }

  function veBieuDo(b) {
    const W = 640,
      H = 150;
    const coXem = b.ngay30.some((x) => x.xem != null);
    const maxB = Math.max(1, ...b.ngay30.map((x) => x.bai));
    const maxX = Math.max(1, ...b.ngay30.map((x) => x.xem || 0));
    const cot = W / 30;
    const cotSvg = b.ngay30
      .map((x, i) => {
        const hB = (x.bai / maxB) * (H - 30);
        const hX = coXem && x.xem != null ? (x.xem / maxX) * (H - 30) : 0;
        return `<g><title>${x.ngay.split('-').reverse().slice(0, 2).join('/')}: ${x.bai} video${x.xem != null ? ' · ' + x.xem.toLocaleString('vi-VN') + ' view' : ''}</title>${hX ? `<rect x="${i * cot + 2}" y="${H - 20 - hX}" width="${cot - 4}" height="${hX}" rx="3" fill="#c7d7fe"/>` : ''}<rect x="${i * cot + cot / 2 - 3}" y="${H - 20 - hB}" width="6" height="${hB}" rx="3" fill="#f04438"/>${i % 5 === 0 ? `<text x="${i * cot + cot / 2}" y="${H - 4}" font-size="10" text-anchor="middle" fill="#98a2b3">${x.ngay.slice(8, 10)}/${x.ngay.slice(5, 7)}</text>` : ''}</g>`;
      })
      .join('');
    const ngay = `<div class="k2-bd"><b>Video và view theo ngày (30 ngày)</b><small><i class="cham do"></i> số video đăng <i class="cham xanh-duong"></i> tổng view của video đăng ngày đó${coXem ? '' : ' · view: đang thu thập'}</small><svg viewBox="0 0 ${W} ${H}" class="k2-svg">${cotSvg}</svg></div>`;
    const maxN = Math.max(1, ...b.nhiet.flat().map((o) => o[0]));
    const nhiet = `<div class="k2-bd"><b>Bản đồ giờ đăng (60 ngày)</b><small>Ô đậm = đăng nhiều. Rê chuột xem view trung bình.</small><div class="k2-nhiet"><span></span>${Array.from({ length: 24 }, (_, h) => `<span class="k2-gio">${h % 3 === 0 ? h : ''}</span>`).join('')}${b.nhiet.map((hang, d) => `<span class="k2-thu">${THU[d]}</span>${hang.map((o, h) => `<i style="background:${o[0] ? `rgba(240,68,56,${0.18 + (o[0] / maxN) * 0.82})` : '#f2f4f7'}" title="${THU[d]} ${h}:00 · ${o[0]} video${o[1] != null ? ' · view TB ' + o[1].toLocaleString('vi-VN') : ''}"></i>`).join('')}`).join('')}</div></div>`;
    const dongV = (v) =>
      `<li><span>${v.link ? `<a href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.tieu_de.slice(0, 70))}</a>` : esc(v.tieu_de.slice(0, 70))}</span><b>👁 ${soGon(v.luot)}</b></li>`;
    const top = `<div class="k2-bd k2-hai"><div><b>🏆 Top 5 video</b>${b.top5.length ? `<ol class="k2-top">${b.top5.map(dongV).join('')}</ol>` : '<small>Đang thu thập lượt xem</small>'}</div><div><b>🐢 5 video kém nhất</b>${b.kem5.length ? `<ol class="k2-top">${b.kem5.map(dongV).join('')}</ol>` : '<small>Cần trên 5 video có lượt xem</small>'}</div></div>`;
    let dd = '<small>Đang thu thập: cần video đăng qua LUU DINH HUNG đã có lượt xem</small>';
    if (b.do_dai.length >= 2) {
      const mx = Math.max(...b.do_dai.map((x) => x.giay)),
        my = Math.max(1, ...b.do_dai.map((x) => x.luot));
      dd = `<svg viewBox="0 0 320 150" class="k2-svg"><line x1="30" y1="130" x2="315" y2="130" stroke="#eaecf0"/><line x1="30" y1="5" x2="30" y2="130" stroke="#eaecf0"/>${b.do_dai.map((x) => `<circle cx="${30 + (x.giay / mx) * 280}" cy="${130 - (x.luot / my) * 120}" r="5" fill="#6172f3" opacity=".75"><title>${esc(x.tieu_de)} · ${x.giay}s · ${x.luot.toLocaleString('vi-VN')} view</title></circle>`).join('')}<text x="315" y="145" font-size="10" text-anchor="end" fill="#98a2b3">${mx}s</text><text x="30" y="145" font-size="10" fill="#98a2b3">0s</text><text x="2" y="12" font-size="10" fill="#98a2b3">${soGon(my)}</text></svg>`;
    }
    const ghim = b.ghim.tong ? Math.round((b.ghim.co / b.ghim.tong) * 100) : null;
    const so = `<div class="k2-bd k2-hai"><div><b>⏱ Độ dài video và view</b>${dd}</div><div class="k2-so"><div><b>${b.tan_suat.d7}</b><small>video 7 ngày</small></div><div><b>${b.tan_suat.d28}</b><small>video 28 ngày</small></div><div><b>${b.tan_suat.tb_ngay}</b><small>video / ngày</small></div><div><b>${ghim == null ? '–' : ghim + '%'}</b><small>bài có ghim sản phẩm${ghim == null ? ' (đang thu thập)' : ''}</small></div></div></div>`;
    return `<div class="k2-hai k2-hai-bd">${ngay}${nhiet}</div>` + top + so;
  }

  function veDuong(ls) {
    const W = 640,
      H = 120,
      n = ls.length;
    const x = (i) => 20 + (i / Math.max(1, n - 1)) * (W - 40);
    const y = (d) => H - 18 - ((d ?? 0) / 100) * (H - 30);
    const diem = ls.map((p, i) => [x(i), y(p.tong), p]);
    return `<svg viewBox="0 0 ${W} ${H}" class="k2-svg">${[25, 50, 75].map((g) => `<line x1="20" x2="${W - 20}" y1="${y(g)}" y2="${y(g)}" stroke="#f2f4f7"/>`).join('')}<polyline fill="none" stroke="#f04438" stroke-width="2.5" points="${diem.map((d) => d[0] + ',' + d[1]).join(' ')}"/>${diem.map(([cx, cy, p]) => `<circle cx="${cx}" cy="${cy}" r="4" fill="#fff" stroke="#f04438" stroke-width="2"><title>${p.ngay.split('-').reverse().join('/')}: ${p.tong ?? '–'}/100 · ${p.vp} chỗ cần sửa</title></circle>`).join('')}<text x="20" y="${H - 3}" font-size="10" fill="#98a2b3">${ls[0].ngay.slice(8, 10)}/${ls[0].ngay.slice(5, 7)}</text><text x="${W - 20}" y="${H - 3}" font-size="10" text-anchor="end" fill="#98a2b3">${ls[n - 1].ngay.slice(8, 10)}/${ls[n - 1].ngay.slice(5, 7)}</text></svg>`;
  }

  // ---------- Sửa giúp tôi ----------
  async function suaGiup(id, nut) {
    const k = ST.kq.kenh.find((x) => x.id === ST.kenh);
    const x = k?.vi_pham.find((v) => v.id === id);
    if (!x) return;
    nut.disabled = true;
    nut.textContent = '🛠 Đang sửa…';
    try {
      const r = await goi('kham-kenh/sua', {
        id: x.id,
        nt: k.nt,
        kid: k.id,
        ap_dung: x.trang_thai === 'cho' && x.nguon === 'app',
        noi_dung:
          x.nguon === 'app'
            ? undefined
            : {
                tieu_de: x.tieu_de,
                hook: x.hook,
                mo_ta: x.mo_ta,
                hashtag: x.hashtag,
              },
      });
      ST.daSua.add(x.id + k.nt);
      if (r.da_ap_dung) {
        thongBao(
          `🛠 ${r.tu_ai ? 'AI đã viết lại' : 'Đã thay từ an toàn'} và lưu vào video chờ đăng`,
        );
        ve();
        return;
      }
      moChuMoi(r, k.ten);
      ve();
    } catch (e) {
      thongBao(e.message, true);
      nut.disabled = false;
      nut.textContent = '🛠 Sửa giúp tôi';
    }
  }
  function moChuMoi(r, tenK) {
    const m = r.moi;
    const chu = [m.tieu_de, m.hook, m.mo_ta, (m.hashtag || []).join(' ')]
      .filter(Boolean)
      .join('\n\n');
    const hop = document.createElement('div');
    hop.className = 'k2-hop';
    hop.innerHTML = `<div class="k2-hop-the"><h3>🛠 Chữ mới đã sạch vi phạm</h3><p class="goi-y-nho">Video đã đăng: chép chữ mới rồi vào ${esc(tenK)} sửa mô tả video.${r.tu_ai ? ' AI viết lại theo đúng ý cũ.' : ''}${r.con.so_do + r.con.so_vang ? ` Còn ${r.con.so_do + r.con.so_vang} chỗ nên xem lại.` : ''}</p><textarea rows="9">${esc(chu)}</textarea><div class="hang-nut"><button type="button" class="nut chinh" data-k2-hop="chep">📋 Chép chữ mới</button><button type="button" class="nut" data-k2-hop="dong">Đóng</button></div></div>`;
    document.body.append(hop);
    hop.addEventListener('click', async (e) => {
      const v = e.target.closest('[data-k2-hop]')?.dataset.k2Hop;
      if (e.target === hop || v === 'dong') hop.remove();
      if (v === 'chep') {
        thongBao(
          (await chep($('textarea', hop).value))
            ? 'Đã chép chữ mới'
            : 'Máy không cho chép, hãy bôi đen rồi chép tay',
        );
      }
    });
  }

  function lamDx(x) {
    const hd = x.hd || {};
    if (hd.loai === 'xem-vp') {
      ST.loc = 'cho';
      const k = ST.kq.kenh.find((kk) => kk.so_vp.cho) || ST.kq.kenh.find((kk) => kk.vi_pham.length);
      if (k) ST.kenh = k.id;
      ve();
      $('#k2-vp')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (hd.loai === 'dang-nhap') return denMuc('#muc-ho-so');
    if (hd.loai === 'dang') {
      moTab('video');
      return;
    }
    if (hd.loai === 'lich') {
      moTab('lich');
      return;
    }
    if (hd.loai === 'chep') chep(hd.chu).then((ok) => thongBao(ok ? `Đã chép ${hd.chu}` : hd.chu));
  }

  k2.addEventListener('click', async (e) => {
    const v = e.target.closest('[data-k2]')?.dataset.k2;
    if (v === 'kham') return khamNgay();
    if (v === 'in') {
      document.body.classList.add('in-k2');
      setTimeout(() => {
        window.print();
        document.body.classList.remove('in-k2');
      }, 50);
      return;
    }
    if (v === 'thu') {
      try {
        const r = await goi('kham-kenh/gui-thu', { ho_so: hoSo() });
        thongBao('Đã gửi thử qua ' + (r.kieu === 'telegram' ? 'Telegram' : 'email'));
      } catch (er) {
        thongBao(er.message, true);
      }
      return;
    }
    const kn = e.target.closest('[data-k2-kenh]');
    if (kn) {
      ST.kenh = kn.dataset.k2Kenh;
      return ve();
    }
    const lc = e.target.closest('[data-k2-loc]');
    if (lc) {
      ST.loc = lc.dataset.k2Loc;
      return ve();
    }
    const s = e.target.closest('[data-k2-sua]');
    if (s) return suaGiup(s.dataset.k2Sua, s);
    const d = e.target.closest('[data-k2-dx]');
    if (d) return lamDx(ST.kq.de_xuat[Number(d.dataset.k2Dx)]);
    const c = e.target.closest('[data-k2-chep]');
    if (c) {
      thongBao((await chep(c.dataset.k2Chep)) ? `Đã chép ${c.dataset.k2Chep}` : c.dataset.k2Chep);
    }
  });
  k2.addEventListener('change', async (e) => {
    if (!e.target.matches('[data-k2-bao]')) return;
    try {
      await goi('kham-kenh/bao', { bat: e.target.checked });
      ST.bao = e.target.checked;
      thongBao(
        e.target.checked ? 'Mỗi sáng sẽ tự khám và gửi kết quả' : 'Đã tắt gửi Khám kênh hằng ngày',
      );
    } catch (er) {
      thongBao(er.message, true);
    }
  });

  return { nap, khamNgay };
}
