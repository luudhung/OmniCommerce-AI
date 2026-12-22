// Ảnh bìa từ THƯ VIỆN MẪU (src/cover-templates.json): 20 bố cục × màu × phông OFL có dấu tiếng Việt × hiệu ứng.
// Dựng bằng HTML/CSS rồi chụp bằng Chrome / Edge chạy ngầm (máy đã có cho chuột bay).
// htmlMau() dùng chung cho ảnh bìa thật và trang "Thư viện mẫu" (xem trước trong khung iframe).
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { timTrinhDuyet } from './browser-automation.mjs';
import { GOC } from './config.mjs';
import { thuVien } from './cover-library.mjs';

const esc = (s) =>
  String(s || '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c],
  );
const THU_MUC_PHONG = path.join(GOC, 'web', 'cover-fonts');

// Chọn từ để nhấn màu: con số / % / từ mạnh; không có thì lấy 1-2 từ cuối
const TU_MANH =
  /^(bí|mật|sốc|thật|sự|không|nhất|miễn|phí|rẻ|siêu|cực|ngay|mới|hot|sale|giảm|tự|động|chỉ|đừng|sai|lỗi|nở|x\d+)$/i;
function nhanTu(cau) {
  const tu = String(cau || '')
    .replace(/[#\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  let nhan = tu.map((w) => /\d|%/.test(w));
  if (!nhan.some(Boolean)) nhan = tu.map((w) => TU_MANH.test(w.replace(/[?!.,…]/g, '')));
  if (!nhan.some(Boolean) && tu.length) {
    nhan = tu.map(() => false);
    nhan[tu.length - 1] = true;
    if (tu.length >= 4) nhan[tu.length - 2] = true;
  }
  return tu.map((w, i) => (nhan[i] ? `<em>${esc(w)}</em>` : esc(w))).join(' ');
}
// Giá trong câu (199k, 1.290.000đ, 2tr5, 30%) cho tem giá; số cho "Top"
const giaTrong = (s) =>
  (String(s || '').match(/(\d[\d.,]*\s?(k|K|đ|₫|nghìn|ngàn|tr|triệu)\d*|\d{1,3}\s?%)/) || [])[0] ||
  '';
const soTrong = (s) => (String(s || '').match(/\d{1,3}/) || [])[0] || '';

// ---------- Hiệu ứng chữ dùng chung ----------
const HIEU = {
  vien: {
    day: '-webkit-text-stroke:.085em var(--d);paint-order:stroke fill;',
    mong: '-webkit-text-stroke:.035em var(--d);paint-order:stroke fill;',
    khong: '',
  },
  bong: {
    cung: 'text-shadow:0 .06em 0 var(--d),.03em .1em 0 var(--d),0 .16em .3em rgba(0,0,0,.55);',
    mem: 'text-shadow:0 .06em .25em rgba(0,0,0,.6),0 0 .6em rgba(0,0,0,.25);',
    'phat-sang': 'text-shadow:0 0 .08em var(--a),0 0 .3em var(--a),0 .05em .2em rgba(0,0,0,.6);',
  },
  nen: {
    toi: '.toi{background:linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,.08) 40%,rgba(0,0,0,.1) 60%,rgba(0,0,0,.6))}',
    mo: '.nen{filter:blur(2.5px) saturate(1.3) brightness(.9);transform:scale(1.04)}.toi{background:rgba(0,0,0,.18)}',
    nguyen: '',
    sang: '.toi{background:linear-gradient(180deg,rgba(255,255,255,.18),transparent 50%,rgba(0,0,0,.35))}',
  },
};

// ---------- 20 bố cục: (m, t) => { css, html }; t = { to, nho, nhan, st, gia, so, doc } ----------
const nho = (t, cls = 'nho') => (t.nho ? `<div class="${cls}">${esc(t.nho)}</div>` : '');
const BO_CUC = {
  'dai-tren': (m, t) => ({
    css: `.dai{position:absolute;left:0;right:0;top:6%;background:var(--a);padding:calc(var(--w)*.035) 5%;box-shadow:0 .4em 1em rgba(0,0,0,.35);display:flex;flex-direction:column;align-items:center;gap:calc(var(--w)*.02);transform:rotate(${m.nghieng / 2}deg)}
.dai .to{color:var(--c)}.dai .to em{color:var(--e);font-style:normal}
.nhan{background:var(--d);color:var(--a);font-size:calc(var(--w)*.04);padding:.2em .7em;border-radius:.3em}
.nho{position:absolute;left:6%;right:6%;bottom:8%;text-align:center;font-size:calc(var(--w)*.05);color:#fff;${HIEU.bong.mem}}`,
    html: `<div class="dai"><div class="nhan">${esc(t.nhan)}</div><div class="to" data-o data-h=".26">${t.to}</div></div>${nho(t)}`,
  }),
  'duoi-toi': (m, t) => ({
    css: `.toi{background:linear-gradient(0deg,rgba(0,0,0,.85),rgba(0,0,0,.35) 45%,transparent 70%) !important}
.vung{bottom:6%}.to{color:#fff}.to em{color:var(--a);font-style:normal}
.nhan{background:var(--a);color:var(--c);font-size:calc(var(--w)*.042);padding:.22em .8em;border-radius:99px;margin-bottom:.4em}
.nho{font-size:calc(var(--w)*.048);color:rgba(255,255,255,.92);margin-top:.5em}`,
    html: `<div class="vung"><div class="nhan">${esc(t.nhan)}</div><div class="to" data-o data-h=".3">${t.to}</div>${nho(t)}</div>`,
  }),
  cheo: (m, t) => ({
    css: `.bang{position:absolute;left:-12%;right:-12%;top:38%;background:var(--a);transform:rotate(-8deg);padding:calc(var(--w)*.03) 16%;box-shadow:0 .5em 1.2em rgba(0,0,0,.45);text-align:center}
.bang .to{color:var(--c)}.bang .to em{color:var(--e);font-style:normal}
.bang2{position:absolute;left:-10%;right:-10%;top:calc(38% + var(--w)*.36);background:var(--b);transform:rotate(-8deg);padding:.35em 16%;text-align:center;font-size:calc(var(--w)*.05);color:var(--d)}
.st{position:absolute;right:6%;top:10%;font-size:calc(var(--w)*.16);transform:rotate(12deg)}`,
    html: `<div class="bang"><div class="to" data-o data-h=".24">${t.to}</div></div>${t.nho ? `<div class="bang2 nho">${esc(t.nho)}</div>` : ''}<div class="st">${t.st}</div>`,
  }),
  khung: (m, t) => ({
    css: `body::after{content:"";position:absolute;inset:calc(var(--w)*.03);border:calc(var(--w)*.022) solid var(--a);border-radius:calc(var(--w)*.035);box-shadow:inset 0 0 0 calc(var(--w)*.008) var(--d)}
.hop{position:absolute;left:8%;right:8%;bottom:8%;background:var(--a);border-radius:calc(var(--w)*.03);padding:calc(var(--w)*.035);text-align:center;box-shadow:0 .5em 1.2em rgba(0,0,0,.4)}
.hop .to{color:var(--c)}.hop .to em{color:var(--e);font-style:normal}
.nhan{position:absolute;left:8%;top:6%;background:var(--d);color:var(--a);font-size:calc(var(--w)*.045);padding:.25em .7em;border-radius:.3em;z-index:2}
.hop .nho{font-size:calc(var(--w)*.045);color:var(--c);opacity:.9;margin-top:.35em}`,
    html: `<div class="nhan">${esc(t.nhan)}</div><div class="hop"><div class="to" data-o data-h=".26">${t.to}</div>${nho(t)}</div>`,
  }),
  'chia-doi': (m, t) => ({
    css: `.nen{${t.doc ? 'top:40%' : 'left:45%'} !important}
.pan{position:absolute;${t.doc ? 'left:0;right:0;top:0;height:40%' : 'left:0;top:0;bottom:0;width:45%'};background:var(--a);display:flex;flex-direction:column;justify-content:center;align-items:center;padding:5%;gap:calc(var(--w)*.02);text-align:center}
.pan .to{color:var(--c)}.pan .to em{color:var(--e);font-style:normal}
.nhan{font-size:calc(var(--w)*.04);color:var(--a);background:var(--c);padding:.2em .7em;border-radius:.3em}
.nho{font-size:calc(var(--w)*.045);color:var(--c);opacity:.9}
.st{position:absolute;${t.doc ? 'right:5%;top:calc(40% - var(--w)*.08)' : 'left:calc(45% - var(--w)*.06);top:6%'};font-size:calc(var(--w)*.14)}`,
    html: `<div class="pan"><div class="nhan">${esc(t.nhan)}</div><div class="to" data-o data-h="${t.doc ? '.24' : '.55'}">${t.to}</div>${nho(t)}</div><div class="st">${t.st}</div>`,
  }),
  'nhan-dan': (m, t) => ({
    css: `.vung{top:9%}.to{color:var(--c)}
.to span.d{display:inline-block;padding:.05em .25em .1em;margin:.06em 0;box-shadow:.07em .07em 0 var(--d)}
.to span.d:nth-child(4n+1){background:var(--a);transform:rotate(-3deg)}.to span.d:nth-child(4n+3){background:var(--b);color:var(--d);transform:rotate(2.5deg)}
.to em{font-style:normal;text-decoration:underline;text-decoration-thickness:.08em}
.nho{position:absolute;left:8%;right:8%;bottom:9%;text-align:center;font-size:calc(var(--w)*.05);color:#fff;background:rgba(0,0,0,.55);padding:.35em .6em;border-radius:.4em}
.st{position:absolute;right:7%;bottom:20%;font-size:calc(var(--w)*.15);transform:rotate(-10deg)}`,
    html: `<div class="vung"><div class="to" data-o data-dai data-h=".4">${t.to}</div></div>${nho(t)}<div class="st">${t.st}</div>`,
  }),
  'mui-ten': (m, t) => ({
    css: `.vung{top:6%}.to{color:#fff}.to em{color:var(--a);font-style:normal}
.nhan{background:var(--a);color:var(--c);font-size:calc(var(--w)*.042);padding:.2em .7em;border-radius:.3em;margin-bottom:.35em}
.ten{position:absolute;left:52%;top:37%;width:calc(var(--w)*.36);height:calc(var(--w)*.4);transform:rotate(8deg)}
.nho{position:absolute;left:6%;right:6%;bottom:7%;text-align:center;font-size:calc(var(--w)*.05);color:var(--c);background:var(--a);padding:.3em .6em;border-radius:.4em}`,
    html: `<div class="vung"><div class="nhan">${esc(t.nhan)}</div><div class="to" data-o data-h=".28">${t.to}</div></div><svg class="ten" viewBox="0 0 100 110"><path d="M85 5 C 90 50, 60 80, 22 88" fill="none" stroke="var(--d)" stroke-width="14" stroke-linecap="round"/><path d="M85 5 C 90 50, 60 80, 22 88" fill="none" stroke="var(--a)" stroke-width="9" stroke-linecap="round"/><path d="M36 72 L16 90 L42 102" fill="none" stroke="var(--d)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/><path d="M36 72 L16 90 L42 102" fill="none" stroke="var(--a)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>${nho(t)}`,
  }),
  'vong-tron': (m, t) => ({
    css: `.vong{position:absolute;left:18%;top:28%;width:64%;height:calc(var(--w)*.5)}
.vung{bottom:7%}.to{color:#fff}.to em{color:var(--a);font-style:normal}
.nhan{position:absolute;right:8%;top:7%;background:var(--a);color:var(--c);font-size:calc(var(--w)*.045);padding:.25em .7em;border-radius:.3em;transform:rotate(4deg)}
.nho{font-size:calc(var(--w)*.048);color:var(--a);margin-top:.4em;${HIEU.vien.mong}}`,
    html: `<svg class="vong" viewBox="0 0 200 120" preserveAspectRatio="none"><path d="M30 60 C 30 10, 175 5, 185 55 C 195 110, 40 120, 18 70 C 8 45, 60 15, 120 14" fill="none" stroke="var(--a)" stroke-width="7" stroke-linecap="round"/></svg><div class="nhan">${esc(t.nhan)}</div><div class="vung"><div class="to" data-o data-h=".3">${t.to}</div>${nho(t)}</div>`,
  }),
  'truoc-sau': (m, t) => ({
    css: `.nua{position:absolute;top:0;bottom:0;width:50%;overflow:hidden}.nua i{position:absolute;inset:0;width:200%;background:center/cover no-repeat}
.trai{left:0}.trai i{filter:grayscale(1) brightness(.7)}.phai{right:0}.phai i{right:0;left:auto;filter:saturate(1.5) brightness(1.08)}
.gach{position:absolute;left:calc(50% - var(--w)*.008);top:0;bottom:0;width:calc(var(--w)*.016);background:#fff;box-shadow:0 0 .5em rgba(0,0,0,.5)}
.chip{position:absolute;top:7%;font-size:calc(var(--w)*.055);padding:.2em .6em;border-radius:.3em}.c1{left:6%;background:#555;color:#fff}.c2{right:6%;background:var(--a);color:var(--c)}
.vung{bottom:7%}.to{color:#fff}.to em{color:var(--a);font-style:normal}.nho{font-size:calc(var(--w)*.046);color:#fff;margin-top:.4em}`,
    html: `<div class="nua trai"><i style="background-image:var(--anh)"></i></div><div class="nua phai"><i style="background-image:var(--anh)"></i></div><div class="gach"></div><div class="chip c1">TRƯỚC</div><div class="chip c2">SAU</div><div class="vung"><div class="to" data-o data-h=".28">${t.to}</div>${nho(t)}</div>`,
    anNen: true,
  }),
  'top-so': (m, t) => ({
    css: `.so{position:absolute;left:4%;top:3%;font-size:calc(var(--w)*${t.so ? '.55' : '.3'});line-height:1;color:var(--a);${HIEU.vien.day}${HIEU.bong.cung};font-family:var(--pa)}
.so small{display:block;font-size:.28em;color:#fff;letter-spacing:.05em}
.vung{bottom:7%}.to{color:#fff}.to em{color:var(--a);font-style:normal}.nho{font-size:calc(var(--w)*.046);color:var(--c);background:var(--a);padding:.25em .6em;border-radius:.3em;margin-top:.45em}`,
    html: `<div class="so">${t.so ? `<small>TOP</small>${esc(t.so)}` : 'TOP'}</div><div class="vung"><div class="to" data-o data-h=".3">${t.to}</div>${nho(t)}</div>`,
  }),
  'gia-sale': (m, t) => ({
    css: `.tem{position:absolute;right:5%;top:${t.doc ? '34%' : '20%'};width:calc(var(--w)*${t.doc ? '.46' : '.28'});aspect-ratio:1;background:var(--a);clip-path:polygon(50% 0,61% 12%,77% 6%,80% 22%,96% 25%,90% 40%,100% 52%,88% 62%,94% 78%,78% 80%,74% 96%,59% 89%,50% 100%,41% 89%,26% 96%,22% 80%,6% 78%,12% 62%,0 52%,10% 40%,4% 25%,20% 22%,23% 6%,39% 12%);display:flex;flex-direction:column;align-items:center;justify-content:center;transform:rotate(-12deg);color:var(--c);text-align:center;filter:drop-shadow(0 .3em .5em rgba(0,0,0,.4))}
.tem b{font-size:calc(var(--w)*${t.doc ? '.04' : '.025'})}.tem span{font-size:calc(var(--w)*${t.doc ? '.085' : '.05'});font-family:var(--pa);line-height:1}
.vung{top:6%}.to{color:#fff}.to em{color:var(--a);font-style:normal}.nho{font-size:calc(var(--w)*.048);color:#fff;margin-top:.4em;background:rgba(0,0,0,.5);padding:.25em .6em;border-radius:.3em}`,
    html: `<div class="vung"><div class="to" data-o data-h=".26">${t.to}</div>${nho(t)}</div><div class="tem"><b>${t.gia ? 'CHỈ' : esc(t.nhan)}</b><span>${esc(t.gia || 'SALE')}</span></div>`,
  }),
  'bong-bong': (m, t) => ({
    css: `.bong{position:absolute;left:7%;right:7%;top:8%;background:var(--b);border:calc(var(--w)*.012) solid var(--d);border-radius:calc(var(--w)*.06);padding:calc(var(--w)*.045);text-align:center;box-shadow:.25em .3em 0 var(--d)}
.bong::after{content:"";position:absolute;left:18%;bottom:calc(var(--w)*-.075);width:calc(var(--w)*.1);height:calc(var(--w)*.1);background:var(--b);border-right:calc(var(--w)*.012) solid var(--d);border-bottom:calc(var(--w)*.012) solid var(--d);transform:skewY(35deg) rotate(30deg)}
.bong .to{color:var(--d)}.bong .to em{color:var(--a);font-style:normal}
.nho{position:absolute;left:8%;right:8%;bottom:8%;text-align:center;font-size:calc(var(--w)*.05);color:#fff;${HIEU.bong.mem}}
.st{position:absolute;left:8%;top:calc(8% + var(--w)*.42);font-size:calc(var(--w)*.13)}`,
    html: `<div class="bong"><div class="to" data-o data-h=".24">${t.to}</div></div><div class="st">${t.st}</div>${nho(t)}`,
  }),
  'kinh-mo': (m, t) => ({
    css: `.the{position:absolute;left:8%;right:8%;top:50%;transform:translateY(-50%);background:rgba(255,255,255,.16);backdrop-filter:blur(16px) saturate(1.4);-webkit-backdrop-filter:blur(16px);border:calc(var(--w)*.004) solid rgba(255,255,255,.55);border-radius:calc(var(--w)*.05);padding:calc(var(--w)*.05);text-align:center;box-shadow:0 1em 2em rgba(0,0,0,.35)}
.the .to{color:#fff}.the .to em{color:var(--a);font-style:normal}
.nhan{display:inline-block;background:var(--a);color:var(--c);font-size:calc(var(--w)*.038);padding:.2em .7em;border-radius:99px;margin-bottom:.5em}
.nho{font-size:calc(var(--w)*.045);color:rgba(255,255,255,.95);margin-top:.5em}`,
    html: `<div class="the"><div class="nhan">${esc(t.nhan)}</div><div class="to" data-o data-h=".3">${t.to}</div>${nho(t)}</div>`,
  }),
  'tap-chi': (m, t) => ({
    css: `.toi{background:linear-gradient(180deg,rgba(0,0,0,.45),transparent 30%,transparent 55%,rgba(0,0,0,.75)) !important}
.dau{position:absolute;left:6%;right:6%;top:4%;text-align:center;color:var(--a);font-family:var(--pa);font-size:calc(var(--w)*.1);letter-spacing:.12em;border-bottom:calc(var(--w)*.004) solid var(--a);padding-bottom:.1em}
.vung{left:7%;right:7%;bottom:7%;align-items:flex-start;text-align:left}.to{color:#fff;text-transform:none !important;letter-spacing:0}.to em{color:var(--a)}
.nho{font-size:calc(var(--w)*.042);color:#fff;border-left:calc(var(--w)*.01) solid var(--a);padding-left:.5em;margin-top:.5em}`,
    html: `<div class="dau">${esc(t.nhan)}</div><div class="vung"><div class="to" data-o data-h=".3">${t.to}</div>${nho(t)}</div>`,
  }),
  'bang-dinh': (m, t) => ({
    css: `.giay{position:absolute;left:9%;right:9%;top:12%;background:#fffdf3;padding:calc(var(--w)*.06) calc(var(--w)*.05);transform:rotate(-3deg);box-shadow:0 .6em 1.2em rgba(0,0,0,.4);text-align:center;background-image:repeating-linear-gradient(180deg,transparent 0 calc(var(--w)*.075),rgba(0,0,0,.06) calc(var(--w)*.075) calc(var(--w)*.078))}
.giay::before,.giay::after{content:"";position:absolute;top:calc(var(--w)*-.03);width:calc(var(--w)*.2);height:calc(var(--w)*.06);background:var(--a);opacity:.85}.giay::before{left:6%;transform:rotate(-8deg)}.giay::after{right:6%;transform:rotate(7deg)}
.giay .to{color:#222}.giay .to em{color:var(--a);font-style:normal;text-decoration:underline wavy var(--a) .06em}
.nho{font-size:calc(var(--w)*.048);color:#333;margin-top:.5em}
.st{position:absolute;right:8%;bottom:10%;font-size:calc(var(--w)*.16);transform:rotate(10deg)}`,
    html: `<div class="giay"><div class="to" data-o data-h=".3">${t.to}</div>${nho(t)}</div><div class="st">${t.st}</div>`,
  }),
  neon: (m, t) => ({
    css: `.toi{background:rgba(5,5,20,.62) !important}
body::after{content:"";position:absolute;inset:calc(var(--w)*.05);border:calc(var(--w)*.008) solid var(--a);border-radius:calc(var(--w)*.05);box-shadow:0 0 .6em var(--a),inset 0 0 .6em var(--a)}
.vung{top:50%;transform:translateY(-50%)}.to{color:#fff;text-shadow:0 0 .06em #fff,0 0 .2em var(--a),0 0 .45em var(--a),0 0 .9em var(--a) !important;-webkit-text-stroke:0 !important}
.to em{color:var(--b);font-style:normal}
.nho{font-size:calc(var(--w)*.05);color:var(--a);margin-top:.6em;text-shadow:0 0 .3em var(--a)}`,
    html: `<div class="vung"><div class="to" data-o data-h=".34">${t.to}</div>${nho(t)}</div>`,
  }),
  'cau-hoi': (m, t) => ({
    css: `.toi{background:linear-gradient(0deg,rgba(0,0,0,.78),rgba(0,0,0,.3) 45%,transparent 65%) !important}
.hoi{position:absolute;right:-3%;top:4%;font-size:calc(var(--w)*.75);line-height:1;color:var(--a);opacity:.9;-webkit-text-stroke:.02em var(--d);transform:rotate(12deg);text-shadow:0 0 .1em var(--a);font-family:var(--pa)}
.vung{bottom:7%}.to{color:var(--c)}
.to span.d{display:inline-block;background:var(--a);padding:.04em .22em .1em;margin:.035em 0;box-shadow:.07em .07em 0 var(--d)}
.to em{font-style:normal;color:var(--e)}.nho{font-size:calc(var(--w)*.05);color:var(--a);margin-top:.4em;${HIEU.vien.mong}}`,
    html: `<div class="hoi">?</div><div class="vung"><div class="to" data-o data-dai data-h=".36">${t.to}</div>${nho(t)}</div>`,
  }),
  'chong-lop': (m, t) => ({
    css: `.vung{top:50%;transform:translateY(-50%)}.lop{position:relative}
.lop .to{color:var(--a)}.lop .bong1,.lop .bong2{position:absolute;inset:0;color:transparent !important;-webkit-text-stroke:.03em var(--b) !important;text-shadow:none !important}
.lop .bong1{transform:translate(-.07em,-.07em);opacity:.8}.lop .bong2{transform:translate(-.14em,-.14em);opacity:.45}
.to em{font-style:normal;color:var(--b)}
.nho{font-size:calc(var(--w)*.05);color:#fff;background:var(--d);padding:.25em .7em;margin-top:.6em}`,
    html: `<div class="vung"><div class="lop"><div class="to bong2" aria-hidden="true">${t.to}</div><div class="to bong1" aria-hidden="true">${t.to}</div><div class="to" data-o data-h=".34" data-lop>${t.to}</div></div>${nho(t)}</div>`,
  }),
  'vien-tron': (m, t) => ({
    css: `.tron{position:absolute;left:6%;top:6%;width:calc(var(--w)*.3);aspect-ratio:1;border-radius:50%;background:var(--a);color:var(--c);display:flex;align-items:center;justify-content:center;text-align:center;font-size:calc(var(--w)*.05);line-height:1.05;padding:.5em;box-shadow:0 0 0 calc(var(--w)*.012) var(--b),0 .4em .8em rgba(0,0,0,.4);transform:rotate(-10deg)}
.vung{bottom:7%}.to{color:#fff}.to em{color:var(--a);font-style:normal}.nho{font-size:calc(var(--w)*.046);color:#fff;margin-top:.4em;opacity:.95}
.st{position:absolute;right:7%;top:8%;font-size:calc(var(--w)*.13)}`,
    html: `<div class="tron">${esc(t.nhan)}</div><div class="st">${t.st}</div><div class="vung"><div class="to" data-o data-h=".3">${t.to}</div>${nho(t)}</div>`,
  }),
  'bien-bao': (m, t) => ({
    css: `.soc{position:absolute;left:0;right:0;height:calc(var(--w)*.06);background:repeating-linear-gradient(-45deg,var(--a) 0 calc(var(--w)*.04),var(--d) calc(var(--w)*.04) calc(var(--w)*.08))}.s1{top:0}.s2{bottom:0}
.vung{top:50%;transform:translateY(-50%)}
.bao{width:calc(var(--w)*.2);aspect-ratio:1.1;background:var(--a);clip-path:polygon(50% 0,100% 100%,0 100%);display:flex;align-items:flex-end;justify-content:center;color:var(--c);font-size:calc(var(--w)*.12);line-height:1;padding-bottom:.08em;margin-bottom:.3em;font-family:var(--pa)}
.to{color:var(--c);background:var(--a);padding:.1em .3em;box-shadow:0 0 0 calc(var(--w)*.012) var(--d);-webkit-text-stroke:0 !important;text-shadow:none !important}.to em{font-style:normal;text-decoration:underline}
.nho{font-size:calc(var(--w)*.05);color:#fff;margin-top:.6em;background:rgba(0,0,0,.65);padding:.25em .6em}`,
    html: `<div class="soc s1"></div><div class="soc s2"></div><div class="vung"><div class="bao">!</div><div class="to" data-o data-h=".3">${t.to}</div>${nho(t)}</div>`,
  }),
};
export const CAC_BO_CUC = Object.keys(BO_CUC);

// Co chữ cho vừa: to nhất có thể mà không tràn ngang / quá chiều cao cho phép (data-h = phần chiều cao)
const JS_VUA = `
(()=>{const W=innerWidth,H=innerHeight;
const vua=()=>{for(const el of document.querySelectorAll('[data-o]')){
 if(el.hasAttribute('data-dai')&&!el.dataset.xong){el.dataset.xong=1;
   const tu=el.innerHTML.split(' ');const dong=[];let cur=[];const lim=W<H?Math.max(7,Math.min(13,Math.ceil(el.textContent.length/2.4))):Math.max(12,Math.min(22,Math.ceil(el.textContent.length/1.8)));
   for(const w of tu){const t=(cur.join(' ')+' '+w).replace(/<[^>]+>/g,'').trim();if(t.length>lim&&cur.length){dong.push(cur.join(' '));cur=[w]}else cur.push(w)}
   if(cur.length)dong.push(cur.join(' '));el.innerHTML=dong.map(d=>'<span class="d">'+d+'</span>').join('<br>');}
 const maxH=H*(Number(el.dataset.h)||(W<H?0.34:0.5));let f=W*(W<H?0.2:0.12);el.style.fontSize=f+'px';
 for(let i=0;i<70&&(el.scrollWidth>el.clientWidth+2||el.offsetHeight>maxH);i++){f*=0.95;el.style.fontSize=f+'px'}
 if(el.hasAttribute('data-lop'))for(const b of el.parentNode.querySelectorAll('.bong1,.bong2'))b.style.fontSize=f+'px';
}document.body.dataset.xong=1};
(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(vua);setTimeout(vua,1500)})();`;

// Màu nhấn từ khóa trên dải màu chính: chọn màu (viền / phụ / trắng / đen) tương phản nhất với màu chính, khác màu chữ
const sangDo = (h) => {
  const n = parseInt(String(h).slice(1, 7), 16) || 0;
  return [n >> 16, (n >> 8) & 255, n & 255]
    .map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    })
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
};
const tuongPhan = (a, b) => {
  const x = sangDo(a),
    y = sangDo(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
function mauNhan(m) {
  const ds = [m.mau.d, m.mau.b, '#ffe100', '#ffffff', '#111111'].filter(
    (x) => tuongPhan(x, m.mau.c) > 1.6,
  );
  return ds.find((x) => tuongPhan(x, m.mau.a) >= 3) || m.mau.c;
} // ---------- Bộ mẫu CHUẨN (): 1 phông Be Vietnam Pro Black, trắng + vàng #FFD400 + 1 màu nhấn, viền đen dày,
// chữ chính 1/3 dưới tối đa 2 dòng, 1 từ khóa vàng to hơn, 1 nhãn góc ngắn, lớp tối mờ từ đáy, chừa vùng UI TikTok/Reels.
const VANG = '#FFD400';
const NHAN_THEO_LOAI = {
  hook: ['SỰ THẬT', 'MỚI', 'BẤT NGỜ'],
  meo: ['MẸO', 'MẸO HAY', 'BÍ QUYẾT'],
  review: ['REVIEW', 'DÙNG THỬ', 'SỰ THẬT'],
  top: ['TOP', 'NÊN BIẾT', 'MẸO'],
  gia: ['GIÁ TỐT', 'ƯU ĐÃI', 'RẺ GHÊ'],
  'truoc-sau': ['TRƯỚC / SAU', 'KẾT QUẢ', 'SỰ THẬT'],
};
const loaiNhanh = (s) => {
  const b = String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');
  if (
    /\d[\d.,]*\s?(k|d|nghin|ngan|tr|trieu)\b|\bgia\b|\bsale\b|giam|khuyen mai|\bre\b|\boff\b/.test(
      b,
    )
  )
    return 'gia';
  if (/truoc.*sau/.test(b)) return 'truoc-sau';
  if (/\btop\s?\d|\b\d+\s(cach|meo|ly do|buoc|dieu|mon|loai|kieu)/.test(b)) return 'top';
  if (/review|danh gia|trai nghiem|dung thu|test|co dang|that khong/.test(b)) return 'review';
  if (/meo|cach|bi quyet|huong dan|kinh nghiem/.test(b)) return 'meo';
  return 'hook';
};
// Tách chữ thành tối đa 2 dòng, mỗi dòng <= 12 ký tự (dài quá thì nới cho vừa 2 dòng); đánh dấu đúng 1 từ khóa
function dongChuan(cau) {
  const tu = String(cau || '')
    .replace(/[#\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  if (!tu.length) return [];
  const sach = (w) => w.replace(/[?!.,…:;"]/g, '');
  let k = tu.findIndex((w) => /\d/.test(w));
  if (k < 0) k = tu.findIndex((w) => TU_MANH.test(sach(w)));
  if (k < 0) k = tu.length - 1;
  const tong = tu.join(' ').length;
  const lim = Math.max(12, Math.ceil(tong / 2));
  const dong = [[]];
  tu.forEach((w, i) => {
    const cur = dong[dong.length - 1];
    const dai = cur
      .map((x) => x.w)
      .concat(w)
      .join(' ').length;
    if (cur.length && dai > lim && dong.length < 2) dong.push([]);
    dong[dong.length - 1].push({ w, nhan: i === k });
  });
  return dong;
}
// Mỗi bố cục: css (theo màu nhấn m.mau.a), vi = chỗ đặt nhãn: 'ngoai' (góc ảnh) | 'tren' (ngay trên chữ) | 'duoi' (dưới chữ),
// trai = chữ căn trái, them = khối trang trí thêm. Tất cả cùng 1 phông, trắng + vàng + 1 màu nhấn, viền đen dày, chữ 1/3 dưới.
const W_ = (k) => `calc(var(--w)*${k})`;
const BO_CUC_CHUAN = {
  // 1. Tem tròn vàng góc trên trái (kiểu anh Huy khen)
  'chuan-tron': {
    vi: 'ngoai',
    css: (m) =>
      `.tem{position:absolute;left:6%;top:11%;width:${W_(0.27)};aspect-ratio:1;border-radius:50%;background:${VANG};color:#111;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1;font-size:${W_(0.062)};padding:.35em;border:${W_(0.012)} solid #111;box-shadow:0 0 0 ${W_(0.01)} ${m.mau.a},0 .3em .6em rgba(0,0,0,.45);transform:rotate(-10deg)}`,
  },
  // 2. Nhãn chữ nhật màu nhấn góc trên phải
  'chuan-nhan': {
    vi: 'ngoai',
    css: (m) =>
      `.tem{position:absolute;right:6%;top:11%;background:${m.mau.a};color:#fff;font-size:${W_(0.07)};line-height:1;padding:.28em .5em .32em;border-radius:.18em;border:${W_(0.01)} solid #111;box-shadow:.12em .12em 0 #111;transform:rotate(3deg);-webkit-text-stroke:.03em #111;paint-order:stroke fill}`,
  },
  // 3. Thanh nhãn màu nhấn ngay trên chữ chính, căn giữa
  'chuan-thanh': {
    vi: 'tren',
    css: (m) =>
      `.vung .tem{display:inline-block;background:${m.mau.a};color:#fff;font-size:${W_(0.066)};line-height:1;padding:.22em .55em .28em;margin-bottom:.32em;border-radius:.15em;box-shadow:0 .1em .3em rgba(0,0,0,.5)}`,
  },
  // 4. Ngôi sao nổ vàng góc trên phải
  'chuan-sao': {
    vi: 'ngoai',
    css: () => `.tem{position:absolute;right:5%;top:10%;width:${W_(0.3)};aspect-ratio:1;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1;font-size:${W_(0.058)};color:#111;padding:.9em;transform:rotate(9deg);filter:drop-shadow(0 0 ${W_(0.006)} #111) drop-shadow(0 0 ${W_(0.006)} #111) drop-shadow(0 .25em .4em rgba(0,0,0,.5))}
.tem::before{content:"";position:absolute;inset:0;background:${VANG};z-index:-1;clip-path:polygon(50% 0,61% 17%,79% 9%,79% 28%,98% 32%,87% 48%,100% 64%,81% 70%,83% 90%,64% 85%,50% 100%,37% 85%,17% 90%,20% 70%,0 64%,13% 48%,2% 32%,21% 28%,21% 9%,39% 17%)}`,
  },
  // 5. Chữ căn trái, vạch màu nhấn dọc bên trái, nhãn vàng phía trên
  'chuan-trai': {
    vi: 'tren',
    trai: true,
    css: (m) => `.vung{padding-left:${W_(0.05)};border-left:${W_(0.022)} solid ${m.mau.a}}
.vung .tem{display:inline-block;background:${VANG};color:#111;font-size:${W_(0.06)};line-height:1;padding:.22em .45em .26em;margin-bottom:.3em;border:${W_(0.008)} solid #111}`,
  },
  // 6. Từ khóa nằm trong hộp vàng chữ đen, nhãn viên thuốc trắng góc trái
  'chuan-hop': {
    vi: 'ngoai',
    css: (
      m,
    ) => `.to em{color:#111;-webkit-text-stroke:0;text-shadow:none;background:${VANG};padding:0 .12em;border-radius:.08em;display:inline-block;transform:rotate(-2deg);box-shadow:.07em .07em 0 #111;font-size:1.08em;margin:.04em 0}
.tem{position:absolute;left:6%;top:11%;background:#fff;color:${m.mau.a};font-size:${W_(0.064)};line-height:1;padding:.3em .62em .34em;border-radius:99px;border:${W_(0.009)} solid #111;box-shadow:0 .2em .4em rgba(0,0,0,.45)}`,
  },
  // 7. Dải chéo màu nhấn ở góc trên phải
  'chuan-goc': {
    vi: 'ngoai',
    css: (m) =>
      `.tem{position:absolute;right:${W_(-0.17)};top:${W_(0.2)};width:${W_(0.7)};text-align:center;background:${m.mau.a};color:#fff;font-size:${W_(0.06)};line-height:1;padding:.3em 0 .34em;transform:rotate(38deg);border-top:${W_(0.008)} solid ${VANG};border-bottom:${W_(0.008)} solid ${VANG};box-shadow:0 .2em .45em rgba(0,0,0,.5);-webkit-text-stroke:.03em #111;paint-order:stroke fill}`,
  },
  // 8. Chữ nằm trên thẻ tối bo góc viền vàng, nhãn vàng vắt ngang mép trên thẻ
  'chuan-the': {
    vi: 'tren',
    css: (
      m,
    ) => `.vung{background:rgba(10,10,14,.62);border:${W_(0.009)} solid ${VANG};border-radius:${W_(0.045)};padding:${W_(0.07)} ${W_(0.045)} ${W_(0.05)};left:5%;right:5%}
.vung .tem{position:absolute;top:0;left:50%;transform:translate(-50%,-55%);background:${m.mau.a};color:#fff;font-size:${W_(0.058)};line-height:1;padding:.26em .6em .3em;border-radius:99px;border:${W_(0.008)} solid #111;white-space:nowrap}`,
  },
  // 9. Từ khóa vàng có nét gạch dưới màu nhấn, nhãn tròn màu nhấn góc phải
  'chuan-gach': {
    vi: 'ngoai',
    css: (
      m,
    ) => `.to em{background:linear-gradient(${m.mau.a},${m.mau.a}) no-repeat 50% 92%/100% .16em;padding:0 .04em}
.tem{position:absolute;right:6%;top:11%;width:${W_(0.25)};aspect-ratio:1;border-radius:50%;background:${m.mau.a};color:#fff;display:flex;align-items:center;justify-content:center;text-align:center;line-height:1;font-size:${W_(0.056)};padding:.35em;border:${W_(0.011)} solid #fff;box-shadow:0 0 0 ${W_(0.008)} #111,0 .3em .6em rgba(0,0,0,.45);transform:rotate(8deg);-webkit-text-stroke:.03em #111;paint-order:stroke fill}`,
  },
  // 10. Bong bóng lời nói trắng góc trên trái
  'chuan-bong': {
    vi: 'ngoai',
    css: (
      m,
    ) => `.tem{position:absolute;left:6%;top:11%;background:#fff;color:#111;font-size:${W_(0.066)};line-height:1;padding:.4em .7em .45em;border-radius:.6em;border:${W_(0.01)} solid #111;box-shadow:.1em .12em 0 ${m.mau.a};transform:rotate(-4deg)}
.tem::after{content:"";position:absolute;left:22%;bottom:-.42em;width:.6em;height:.6em;background:#fff;border-right:${W_(0.01)} solid #111;border-bottom:${W_(0.01)} solid #111;transform:rotate(45deg) skew(8deg,8deg)}`,
  },
  // 11. Khung viền vàng quanh ảnh, nhãn màu nhấn ở giữa phía trên
  'chuan-vien': {
    vi: 'ngoai',
    them: '<div class="khung"></div>',
    css: (
      m,
    ) => `.khung{position:absolute;inset:${W_(0.035)};border:${W_(0.018)} solid ${VANG};border-radius:${W_(0.05)};box-shadow:0 0 0 ${W_(0.006)} #111,inset 0 0 0 ${W_(0.006)} #111}
.tem{position:absolute;left:50%;top:10%;transform:translateX(-50%);background:${m.mau.a};color:#fff;font-size:${W_(0.064)};line-height:1;padding:.28em .7em .32em;border-radius:.2em;border:${W_(0.009)} solid #111;white-space:nowrap;box-shadow:0 .2em .4em rgba(0,0,0,.5)}`,
  },
  // 12. Chữ nổi khối (bóng đen kéo xuống), nhãn đen chữ vàng góc trái
  'chuan-dam': {
    vi: 'ngoai',
    css: (
      m,
    ) => `.to{text-shadow:0 .035em 0 #000,0 .07em 0 #000,0 .105em 0 #000,0 .14em 0 #000,0 .2em .22em rgba(0,0,0,.65)}
.tem{position:absolute;left:6%;top:11%;background:#111;color:${VANG};font-size:${W_(0.066)};line-height:1;padding:.28em .55em .32em;border-radius:.12em;border:${W_(0.008)} solid ${VANG};box-shadow:.12em .12em 0 ${m.mau.a}}`,
  },
  // 13. Tem vuông kiểu con dấu, nền đen chữ vàng viền kép, góc trên phải
  'chuan-vuong': {
    vi: 'ngoai',
    css: () =>
      `.tem{position:absolute;right:6%;top:11%;width:${W_(0.26)};aspect-ratio:1;display:flex;align-items:center;justify-content:center;text-align:center;background:#111;color:${VANG};font-size:${W_(0.056)};line-height:1.05;padding:.3em;border:${W_(0.01)} solid ${VANG};outline:${W_(0.006)} solid ${VANG};outline-offset:${W_(0.012)};transform:rotate(-8deg);box-shadow:0 .3em .6em rgba(0,0,0,.5)}`,
  },
  // 14. Nhãn viên thuốc màu nhấn nằm dưới chữ chính
  'chuan-duoi': {
    vi: 'duoi',
    css: (m) =>
      `.vung .tem{display:inline-block;background:${m.mau.a};color:#fff;font-size:${W_(0.06)};line-height:1;padding:.26em .7em .3em;margin-top:.45em;border-radius:99px;border:${W_(0.008)} solid #fff;box-shadow:0 0 0 ${W_(0.006)} #111}`,
  },
  // 15. Nhãn chữ vàng kẹp giữa 2 vạch kẻ, ngay trên chữ chính
  'chuan-ke': {
    vi: 'tren',
    css: (
      m,
    ) => `.vung .tem{display:flex;align-items:center;gap:.4em;color:${VANG};font-size:${W_(0.064)};line-height:1;margin-bottom:.3em;-webkit-text-stroke:.07em #000;paint-order:stroke fill;text-shadow:0 .06em .2em rgba(0,0,0,.6)}
.vung .tem::before,.vung .tem::after{content:"";width:${W_(0.11)};height:${W_(0.014)};background:${m.mau.a};border:${W_(0.005)} solid #111;border-radius:2px}`,
  },
};
export const DS_BO_CUC_CHUAN = Object.keys(BO_CUC_CHUAN);
function htmlChuan(m, c, { w, h, anh, phong }) {
  const doc = h >= w;
  const tho = String(c.to || '').trim();
  const dong = dongChuan(tho);
  const loai = loaiNhanh(tho);
  const dsNhan = NHAN_THEO_LOAI[loai] || NHAN_THEO_LOAI.hook;
  const nhan = dsNhan[(Number(m.thu_nhan) || 0) % dsNhan.length];
  const chu = dong
    .map(
      (d) =>
        `<span class="dong">${d.map((x) => (x.nhan ? `<em>${esc(x.w)}</em>` : esc(x.w))).join(' ')}</span>`,
    )
    .join('');
  const bc = BO_CUC_CHUAN[m.bo_cuc] || BO_CUC_CHUAN['chuan-tron'];
  const css = `@font-face{font-family:"A";src:url("${phong}BeVietnamPro-Black.ttf");font-weight:900}
:root{--w:${doc ? w : Math.round(h * 0.75)}px;--rw:${w}px;--rh:${h}px}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:var(--rw);height:var(--rh);overflow:hidden;background:#111}
body{font-family:"A","Segoe UI Black",Arial,sans-serif;font-weight:900;position:relative}
.nen,.mo{position:absolute;inset:0;background:url('${anh}') center/cover no-repeat}
.nen{filter:contrast(1.15) saturate(1.2) brightness(1.02)}
.mo{filter:blur(${Math.round(w / 110)}px) contrast(1.1) brightness(.85);transform:scale(1.05);-webkit-mask-image:linear-gradient(0deg,#000 0,#000 34%,transparent 52%);mask-image:linear-gradient(0deg,#000 0,#000 34%,transparent 52%)}
.toi{position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.86) 0,rgba(0,0,0,.6) 22%,rgba(0,0,0,.18) 38%,transparent 46%)}
.vung{position:absolute;left:6%;right:6%;bottom:${doc ? '19%' : '9%'};display:flex;flex-direction:column;align-items:center;text-align:center}
.to{width:100%;color:#fff;text-transform:uppercase;line-height:1.02;letter-spacing:-.01em;-webkit-text-stroke:.085em #000;paint-order:stroke fill;text-shadow:0 .05em 0 #000,0 .12em .25em rgba(0,0,0,.6)}
.to .dong{display:block;white-space:nowrap}
.to em{font-style:normal;color:${VANG};font-size:1.16em}
.tem{text-transform:uppercase;letter-spacing:.02em}
${bc.trai ? '.vung{align-items:flex-start;text-align:left}' : ''}
${bc.css(m)}`;
  const tem = `<div class="tem">${esc(nhan)}</div>`;
  const js = `(()=>{const vua=()=>{const el=document.querySelector('.to');if(!el)return;const W=el.clientWidth,maxH=innerHeight*${doc ? 0.24 : 0.36};let f=innerWidth*${doc ? 0.16 : 0.1};el.style.fontSize=f+'px';for(let i=0;i<80&&([...el.children].some(d=>d.scrollWidth>W+1)||el.offsetHeight>maxH);i++){f*=0.96;el.style.fontSize=f+'px'}document.body.dataset.xong=1};(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(vua);setTimeout(vua,1500)})();`;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>${css}</style></head><body><div class="nen"></div><div class="mo"></div><div class="toi"></div>${bc.them || ''}${bc.vi === 'ngoai' ? tem : ''}<div class="vung">${bc.vi === 'tren' ? tem : ''}<div class="to">${chu}</div>${bc.vi === 'duoi' ? tem : ''}</div><script>${js}</script></body></html>`;
}

// Trang HTML của 1 mẫu. anh: URL ảnh nền (file:// hoặc /api/…); phong: thư mục phông dạng URL (file:// hoặc /web/cover-fonts/)
export function htmlMau(m, c, { w, h, anh, phong }) {
  if (String(m.bo_cuc || '').startsWith('chuan-')) return htmlChuan(m, c, { w, h, anh, phong });
  const tv = thuVien();
  const fa = tv.phong[m.phong] || tv.phong.bevn;
  const fp = tv.phong[m.phong_phu] || tv.phong.nunito;
  const doc = h >= w;
  const tho = String(c.to || '').trim();
  const t = {
    to: nhanTu(tho),
    nho: String(c.nho || '').trim(),
    nhan: m.nhan || '',
    st: m.sticker || '',
    doc,
    gia: giaTrong(tho) || giaTrong(c.nho),
    so: soTrong(tho),
  };
  const bc = (BO_CUC[m.bo_cuc] || BO_CUC['duoi-toi'])(m, t);
  const hoa = m.hoa === false ? 'none' : 'uppercase';
  const css = `@font-face{font-family:"A";src:url("${phong}${fa.file}");font-weight:100 900}@font-face{font-family:"P";src:url("${phong}${fp.file}");font-weight:100 900}
:root{--e:${mauNhan(m)};--w:${doc ? w : Math.round(h * 0.75)}px;--rw:${w}px;--rh:${h}px;--a:${m.mau.a};--b:${m.mau.b};--c:${m.mau.c};--d:${m.mau.d};--pa:"A";--anh:url('${anh}')}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:var(--rw);height:var(--rh);overflow:hidden;background:#222}
body{font-family:"A","Segoe UI Black",Arial,sans-serif;font-weight:900;position:relative}
.nen{position:absolute;inset:0;background:var(--anh) center/cover no-repeat;filter:saturate(1.35) contrast(1.1) brightness(1.03)}
.toi{position:absolute;inset:0}
.vung{position:absolute;left:6%;right:6%;display:flex;flex-direction:column;align-items:center;text-align:center}
.vung .to,.lop .to{width:100%}
.to{line-height:1.04;letter-spacing:-.005em;text-transform:${hoa};word-break:break-word;font-weight:900;transform:rotate(${Number(m.nghieng) || 0}deg);${HIEU.vien[m.vien] || ''}${HIEU.bong[m.bong] || ''}}
.nho,.nhan,.chip,.tron,.tem b,.bang2{font-family:"P","Segoe UI",Arial,sans-serif;font-weight:800;line-height:1.2}
.nhan,.chip{letter-spacing:.03em}
.st{line-height:1;filter:drop-shadow(0 .05em .1em rgba(0,0,0,.5))}
${HIEU.nen[m.nen] || ''}
${bc.css}`;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>${css}</style></head><body>${bc.anNen ? '' : '<div class="nen"></div><div class="toi"></div>'}${bc.html}<script>${JS_VUA}</script></body></html>`;
}

// Kích thước ảnh theo tỉ lệ: 9:16 (TikTok / Reels / Shorts), 16:9 (YouTube thường), 1:1
export function coAnh(tiLe) {
  return tiLe === '16:9' ? [1280, 720] : tiLe === '1:1' ? [1080, 1080] : [720, 1280];
}

function chup(exe, html, png, w, h) {
  return new Promise((ok, loi) => {
    execFile(
      exe,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--no-first-run',
        '--no-default-browser-check',
        '--allow-file-access-from-files',
        `--user-data-dir=${path.join(path.dirname(png), 'chrome-bia')}`,
        `--window-size=${w},${h}`,
        '--virtual-time-budget=5000',
        `--screenshot=${png}`,
        pathToFileURL(html).href,
      ],
      { windowsHide: true, timeout: 60000 },
      (e) => (fs.existsSync(png) ? ok(png) : loi(e || new Error('Không chụp được ảnh bìa'))),
    );
  });
}

// khung: ảnh nền (đã xếp đẹp nhất trước); ds: [{to, nho}]; mau: [mẫu từ thư viện] (cùng thứ tự với ds); tiLe: '9:16' | '16:9' | '1:1' (bỏ trống = theo video)
// Trả về các file PNG (bên gọi đổi sang JPG)
export async function lamBiaDep(khung, ds, thuMuc, info, mau = [], tiLe = '') {
  const exe = timTrinhDuyet();
  if (!exe || !khung.length || !ds.length || !mau.length) return [];
  const doc = (info?.cao || 1) >= (info?.rong || 0);
  const [w, h] = coAnh(tiLe || (doc ? '9:16' : '16:9'));
  const phong = pathToFileURL(THU_MUC_PHONG).href + '/';
  const ra = [];
  for (let i = 0; i < mau.length; i++) {
    const c = ds[i] || ds[0];
    const html = path.join(thuMuc, `bia-dep-${i + 1}.html`);
    const png = path.join(thuMuc, `bia-dep-${i + 1}.png`);
    fs.rmSync(png, { force: true });
    fs.writeFileSync(
      html,
      htmlMau(mau[i], c, {
        w,
        h,
        anh: pathToFileURL(khung[i % khung.length]).href,
        phong,
      }),
    );
    try {
      ra.push(await chup(exe, html, png, w, h));
    } catch {
      /* mẫu này lỗi thì bỏ */
    } finally {
      fs.rmSync(html, { force: true });
    }
  }
  fs.rmSync(path.join(thuMuc, 'chrome-bia'), { recursive: true, force: true });
  return ra;
}

// Chụp 1 trang HTML bất kỳ (bảng xem trước nhiều mẫu)
export async function chupTrang(htmlFile, png, w, h) {
  const exe = timTrinhDuyet();
  if (!exe) throw new Error('Máy chưa có Chrome / Edge');
  try {
    return await chup(exe, htmlFile, png, w, h);
  } finally {
    fs.rmSync(path.join(path.dirname(png), 'chrome-bia'), {
      recursive: true,
      force: true,
    });
  }
}

// ---------- Xem trước trong thư viện ----------
const CHU_MAU = {
  'my-pham': ['Da căng bóng sau 7 ngày?', 'Serum này có gì mà hot'],
  'thoi-trang': ['Phối 1 áo 5 kiểu', 'Mặc đi làm vẫn đẹp'],
  'do-an': ['Bánh tráng trộn 15k', 'Ăn 1 lần là ghiền'],
  'gia-dung': ['Lau nhà không cúi lưng?', 'Nhà nào cũng cần cái này'],
  'nong-nghiep': ['Ấp trứng nở 95%?', 'Máy tự đảo trứng cả đêm'],
  'dien-tu': ['Tai nghe 299k có đáng?', 'Test pin 10 tiếng'],
  'me-be': ['Bé ngủ ngon cả đêm', 'Mẹo nhỏ mẹ bỉm nào cũng cần'],
  tpcn: ['3 thói quen sống khỏe', 'Làm mỗi sáng 5 phút'],
  'noi-that': ['Phòng 12m² rộng gấp đôi', 'Trước và sau cải tạo'],
  xe: ['Xe chạy êm hơn hẳn?', 'Bảo dưỡng 10 phút tại nhà'],
  spa: ['Da sáng sau 1 liệu trình', 'Trải nghiệm thật tại spa'],
  cafe: ['Món mới mua 1 tặng 1', 'Trà đào cam sả size L'],
  'trang-suc': ['Nhẫn bạc khắc tên', 'Quà tặng người thương'],
  'thu-cung': ['Boss mê món này', 'Sen nào cũng phải thử'],
  'giao-duc': ['Nhớ 50 từ mỗi ngày', 'Mẹo học không quên'],
  bds: ['Căn hộ 2PN giá 1,9 tỷ', 'Sổ sẵn, vào ở ngay'],
  'du-lich': ['Đà Lạt 3 ngày 2 triệu', 'Lịch trình chi tiết'],
  '': ['Ít ai biết điều này', 'Xem hết video nhé'],
};
export function chuMau(m) {
  const [to, nho] = CHU_MAU[m.nganh?.[0] || ''] || CHU_MAU[''];
  const g =
    m.bo_cuc === 'gia-sale'
      ? 'Giá chỉ 199k hôm nay'
      : m.bo_cuc === 'top-so'
        ? 'Top 5 món phải thử'
        : m.bo_cuc === 'truoc-sau'
          ? 'Trước và sau 7 ngày'
          : to;
  return { to: g, nho };
}
// Nền vẽ (SVG) khi shop chưa có video: chuyển màu theo mẫu + vòng sáng + sticker to
export function nenVe(m) {
  const st = m.sticker || '✨';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1600" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m.mau.b}"/><stop offset=".55" stop-color="#8a94a6"/><stop offset="1" stop-color="#2b3140"/></linearGradient><radialGradient id="r"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><rect width="900" height="1600" fill="url(#g)"/><circle cx="450" cy="820" r="430" fill="url(#r)"/><text x="450" y="980" font-size="420" text-anchor="middle">${st}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg).replace(/'/g, '%27');
}
