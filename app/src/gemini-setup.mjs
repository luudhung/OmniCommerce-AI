// 🔑 Kết nối Gemini miễn phí bằng tài khoản Google khách ĐÃ đăng nhập (khóa của khách, hạn mức của khách, LDH không tốn tiền).
// Chỉ chạy khi khách bấm Đồng ý. Mở aistudio.google.com/apikey trong trình duyệt kênh YouTube (đã đăng nhập Google) hoặc
// 1 hồ sơ riêng "google"; bấm Tạo khóa, đọc khóa, thử khóa, lưu vào Cài đặt › AI.
// Gặp đăng nhập / mã xác minh / điều khoản / chọn quốc gia: DỪNG chờ khách tự làm trong cửa sổ, không tự vượt.
// Đã cân nhắc Meta AI (Facebook) và AI của TikTok: không có API mở, điều khiển khung chat dễ gãy, dễ trái điều khoản
// và có thể làm hạn chế chính tài khoản kênh của khách => không dùng để viết bài.
import fs from 'node:fs';
import path from 'node:path';
import { DU_LIEU, caiDat, luuCaiDat, ngu } from './config.mjs';
import * as HS from './profiles.mjs';
import * as CB from './browser-automation.mjs';
import * as AI from './ai.mjs';

const URL_KHOA = 'https://aistudio.google.com/apikey';
const ST = { tt: 'nghi', chu: '', buoc: [], luc: 0, email: '', ho_so: '' };
const ghi = (chu, tt = 'dang') => {
  ST.chu = chu;
  ST.tt = tt;
  ST.buoc.push({ luc: Date.now(), chu });
  if (ST.buoc.length > 30) ST.buoc.shift();
};
export const trangThai = () => ({ ...ST });

// Khách đã có khóa / cách AI riêng chưa (bỏ qua đường miễn phí không khóa và nội dung mẫu)
export function coKhoaRieng() {
  return AI.dsCheDo().some((c) => !['mien-phi', 'ollama'].includes(c));
}
// Có nên hỏi khách không: chưa có khóa, chưa trả lời, "Để sau" quá 7 ngày thì hỏi lại
export function nenHoi() {
  if (coKhoaRieng()) return false;
  const h = caiDat().ai?.gemini_hoi;
  if (!h) return true;
  return h.tra_loi === 'de-sau' && Date.now() - (h.luc || 0) > 7 * 864e5;
}
export function traLoi(tl) {
  luuCaiDat({
    ai: {
      gemini_hoi: {
        tra_loi: tl === 'dong-y' ? 'dong-y' : 'de-sau',
        luc: Date.now(),
      },
    },
  });
}

// Hồ sơ trình duyệt có sẵn đăng nhập Google: kênh YouTube đăng bằng trình duyệt (đang rảnh), không có thì hồ sơ riêng
function chonHoSo() {
  for (const k of HS.tatCaKenh()) {
    if (HS.ntCua(k.id) !== 'youtube') continue;
    if (!fs.existsSync(path.join(DU_LIEU, 'trinh-duyet', k.id, 'Default'))) continue;
    if (CB.hoatDong(k.id)) continue; // đang đăng video: không giành cửa sổ
    return { kid: k.id, ten: HS.tenTaiKhoan(k.id) || 'kênh YouTube' };
  }
  return { kid: 'google', ten: '' };
}
export function hoSoSeDung() {
  const h = chonHoSo();
  return { ten: h.ten, co_san: h.kid !== 'google' };
}

export async function thuKhoa(khoa) {
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(khoa)}`,
    { signal: AbortSignal.timeout(20000) },
  );
  return r.ok;
}

// Đọc trạng thái trang AI Studio (chỉ đọc, không bấm)
const DO = `(() => {
  const t = document.body ? document.body.innerText : '';
  const vals = [...document.querySelectorAll('input,textarea')].map((x) => x.value).join(' ');
  const khoa = [...new Set((t + ' ' + vals).match(/AIza[0-9A-Za-z_\\-]{35}/g) || [])];
  const thay = [...document.querySelectorAll('button,a,[role=button],[role=menuitem],mat-option')].filter((b) => b.offsetParent !== null && !b.disabled);
  const sach = (b) => { const c = b.cloneNode(true); c.querySelectorAll('[aria-hidden=true],mat-icon,[class*=icon],[class*=symbol]').forEach((x) => x.remove()); return c.textContent.replace(/\\s+/g, ' ').trim().toLowerCase(); };
  const chu = (b) => [sach(b), ...(b.innerText || '').split(/\\n/), b.getAttribute('aria-label') || ''].map((s) => s.trim().toLowerCase()).filter(Boolean);
  const co = (re) => thay.some((b) => chu(b).some((s) => re.test(s)));
  return {
    host: location.host,
    khoa,
    tao: co(/^(\\+\\s*)?(create api key|tạo khóa api|tạo khoá api|get api key|nhận khóa api)$/),
    du_an: co(/(create api key in new project|in new project|trong dự án mới|create project|tạo dự án)/),
    xac_nhan: co(/^(create key|tạo khóa|tạo khoá)$/),
    chep: co(/(copy (api )?key|sao chép khóa|sao chép khoá|^copy$|^sao chép$)/),
    dieu_khoan: /terms of service|điều khoản dịch vụ|i consent|tôi đồng ý|chọn quốc gia|select your country|country of residence/i.test(t) && !!document.querySelector('[role=dialog], mat-dialog-container, mat-checkbox, input[type=checkbox]'),
    email: (t.match(/[\\w.+-]+@[\\w-]+\\.[\\w.]+/) || [])[0] || '',
  };
})()`;
const TIM = (re) =>
  `const re = ${re}; const sach = (b) => { const c = b.cloneNode(true); c.querySelectorAll('[aria-hidden=true],mat-icon,[class*=icon],[class*=symbol]').forEach((x) => x.remove()); return c.textContent.replace(/\\s+/g, ' ').trim().toLowerCase(); }; return [...document.querySelectorAll('button,a,[role=button],[role=menuitem],mat-option')].filter((b) => b.offsetParent !== null && !b.disabled).find((b) => [sach(b), ...(b.innerText || '').split(/\\n/), b.getAttribute('aria-label') || ''].some((s) => re.test(s.trim().toLowerCase())));`;

let dangChay = null;
export function batDau() {
  if (dangChay) return trangThai();
  ST.buoc = [];
  ST.luc = Date.now();
  ST.email = '';
  traLoi('dong-y');
  dangChay = chay()
    .catch((e) => ghi(`Chưa kết nối được: ${e.message}`, 'loi'))
    .finally(() => {
      dangChay = null;
    });
  return trangThai();
}

async function chay() {
  const hs = chonHoSo();
  ST.ho_so = hs.ten;
  ghi(
    hs.kid === 'google'
      ? 'Mở trang Google AI Studio (cửa sổ riêng của LUU DINH HUNG)…'
      : `Mở Google AI Studio bằng trình duyệt ${hs.ten} (đã đăng nhập Google)…`,
  );
  const tr = await CB.moTrang(hs.kid, URL_KHOA);
  await tr.cdp
    .gui(
      'Browser.grantPermissions',
      {
        origin: 'https://aistudio.google.com',
        permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
      },
      5000,
    )
    .catch(() => {});
  const het = Date.now() + 8 * 60e3;
  let bamTao = 0,
    bamChep = 0,
    daBaoDn = false;
  while (Date.now() < het) {
    if (tr.cdp.ws.readyState !== 1) throw new Error('cửa sổ đã bị đóng');
    const s = await tr.js(DO).catch(() => null);
    if (!s) {
      await ngu(1500);
      continue;
    }
    if (s.email) ST.email = s.email;
    if (/accounts\.google\.com/.test(s.host)) {
      if (!daBaoDn)
        ghi(
          'Đăng nhập Google trong cửa sổ vừa mở (LUU DINH HUNG không xem mật khẩu). Xong là app tự làm tiếp.',
          'cho-khach',
        );
      daBaoDn = true;
      await ngu(2500);
      continue;
    }
    for (const k of s.khoa) {
      ghi('Thấy khóa, đang thử khóa với Google…');
      if (await thuKhoa(k).catch(() => false)) {
        const ai = caiDat().ai || {};
        luuCaiDat({
          ai: {
            khoa: { ...(ai.khoa || {}), gemini: k },
            gemini_tu_tao: { luc: Date.now(), email: ST.email },
          },
        });
        AI.xoaNghi();
        ghi(
          `✓ Đã kết nối Gemini miễn phí${ST.email ? ' của ' + ST.email : ''}. AI xem được hình và nghe được lời nói trong video.`,
          'xong',
        );
        if (hs.kid === 'google')
          setTimeout(() => CB.dongTrinhDuyet('google').catch(() => {}), 3000);
        return;
      }
    }
    if (s.dieu_khoan) {
      ghi(
        'Google hỏi điều khoản / quốc gia: bạn tự đọc và bấm đồng ý trong cửa sổ, app chờ.',
        'cho-khach',
      );
      await ngu(3000);
      continue;
    }
    if (s.xac_nhan) {
      ghi('Bấm Tạo khóa…');
      await tr.bam(TIM('/^(create key|tạo khóa|tạo khoá)$/'), 'nút Tạo khóa').catch(() => {});
      await ngu(2500);
      continue;
    }
    if (s.du_an) {
      ghi('Chọn tạo khóa trong dự án mới…');
      await tr
        .bam(
          TIM(
            '/(create api key in new project|in new project|trong dự án mới|create project|tạo dự án)/',
          ),
          'nút dự án mới',
        )
        .catch(() => {});
      await ngu(3000);
      continue;
    }
    // khóa vừa tạo bị che (chỉ hiện ...abcd): bấm Sao chép rồi đọc lại từ bộ nhớ tạm của chính cửa sổ đó
    if (s.chep && bamChep < 3 && bamTao) {
      bamChep++;
      await tr
        .bam(
          TIM('/(copy (api )?key|sao chép khóa|sao chép khoá|^copy$|^sao chép$)/'),
          'nút Sao chép khóa',
        )
        .catch(() => {});
      const c = await tr.js('navigator.clipboard.readText().catch(() => "")').catch(() => '');
      const k = String(c || '').match(/AIza[0-9A-Za-z_-]{35}/)?.[0];
      if (k) {
        await tr
          .js(
            `document.body.setAttribute('data-ldh-khoa', ${JSON.stringify(k)}); (() => { const d = document.createElement('input'); d.type = 'hidden'; d.value = ${JSON.stringify(k)}; document.body.append(d); })()`,
          )
          .catch(() => {});
      }
      continue;
    }
    if (s.tao && Date.now() - bamTao > 25000) {
      ghi('Bấm Tạo khóa API (bạn đã đồng ý)…');
      bamTao = Date.now();
      await tr
        .bam(
          TIM('/^(\\+\\s*)?(create api key|tạo khóa api|tạo khoá api|get api key|nhận khóa api)$/'),
          'nút Tạo khóa API',
        )
        .catch(() => {});
      await ngu(3000);
      continue;
    }
    if (ST.tt !== 'cho-khach') ghi('Đang chờ trang Google AI Studio…');
    await ngu(2000);
  }
  throw new Error(
    'quá 8 phút chưa lấy được khóa. Bạn có thể tự bấm "Create API key" trong cửa sổ, app vẫn tự đọc; hoặc dán khóa vào ô Gemini',
  );
}

// Nguồn AI đang dùng (hiện ở Cài đặt › AI)
export function nguon() {
  const c = AI.cheDoDung();
  const tuTao = caiDat().ai?.gemini_tu_tao;
  if (c === 'gemini' && tuTao)
    return {
      loai: 'gemini-cua-ban',
      chu: `✓ Gemini của bạn${tuTao.email ? ' (' + tuTao.email + ')' : ''}: xem hình + nghe lời nói`,
      che_do: c,
    };
  if (!['mien-phi', 'mau', 'ollama'].includes(c))
    return {
      loai: 'khoa-cua-ban',
      chu: `✓ ${AI.TEN_AI[c] || c} của bạn`,
      che_do: c,
    };
  if (c === 'ollama') return { loai: 'may', chu: '✓ Ollama chạy trên máy này', che_do: c };
  if (c === 'mien-phi')
    return {
      loai: 'mien-phi',
      chu: '🆓 AI miễn phí không khóa: chỉ đọc chữ, không xem được video. Nên kết nối Gemini miễn phí',
      che_do: c,
    };
  return {
    loai: 'theo-kenh',
    chu: '📚 Viết theo tiêu đề cũ của kênh (chưa có AI): nên kết nối Gemini miễn phí',
    che_do: c,
  };
}
