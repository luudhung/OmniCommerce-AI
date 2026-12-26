/* Công cụ giọng đọc, kịch bản và điều hướng trang chủ. */
(function () {
  'use strict';
  const docLS = (k, md) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? md : Array.isArray(md) ? (Array.isArray(v) ? v : md) : Object.assign({}, md, v); } catch { return md; } };
  const ghiLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const docChu = (k, md) => { try { const v = JSON.parse(localStorage.getItem(k)); return typeof v === 'string' ? v : md; } catch { return md; } };   // docLS chỉ cho object / mảng
  const chep = (t, bao) => navigator.clipboard.writeText(String(t || '')).then(() => toast(bao || '📋 Đã chép'), () => toast('Chưa chép được, thử lại'));
  // máy chủ của app mở từ trước bản này (chưa có đường mới → 404): bảo tắt hẳn rồi mở lại
  const loiMoi = e => {
    const m = String((e && e.message) || e || '');
    return /not found|404|unexpected token|not valid json/i.test(m) ? 'Tắt hẳn Dinh Hung Luu rồi mở lại để dùng công cụ mới (máy chủ của app đang chạy bản cũ).' : loiViec(m);
  };
  const dai = s => s >= 60 ? `${Math.floor(s / 60)} phút${Math.round(s % 60) ? ' ' + Math.round(s % 60) + ' giây' : ''}` : `${Math.max(1, Math.round(s))} giây`;
  const moc = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const nutMoi = (chu, f, cls = 'mp-btn') => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = chu; b.onclick = f; return b; };
  const baoLoi = (el, chu) => { el.innerHTML = ''; const p = document.createElement('div'); p.className = 'mp-loi'; p.textContent = chu; el.appendChild(p); return p; };   // dòng lỗi Piper tự có nút ⬇ Cài giọng nhẹ

  // thanh tiến độ: bước máy báo % thì theo %, bước đọc / AI viết (máy không báo %) thì chạy theo thời gian ước lượng
  function tienDo(el, title, uoc) {
    let pct = 2, buoc = 'Chuẩn bị', t1 = 0, t2 = 0;
    const ve = () => {
      let p = pct, con = null, dong = buoc;
      if (t1 && !t2) { const s = (Date.now() - t1) / 1000; p = Math.max(pct, 10 + 82 * Math.min(0.97, 1 - Math.exp(-2.2 * s / uoc))); con = s < uoc ? Math.max(1, Math.round(uoc - s)) : null; dong = `${buoc} · ${Math.round(s)} giây${s >= uoc ? ' · sắp xong' : ''}`; }
      showProg(el, {title, pct: p, buoc: dong, con});
    };
    ve(); const hen = setInterval(ve, 300);
    return {
      log: log => { const j = jobProg(log); if (!j) return; buoc = j.buoc || buoc; if (j.doc || j.ai) { if (!t1) t1 = Date.now(); return; } if (t1 && !t2) t2 = Date.now(); if (j.pct != null) pct = j.pct; },
      giay: () => t1 ? ((t2 || Date.now()) - t1) / 1000 : 0,
      xong: () => clearInterval(hen)
    };
  }
  // chạy 1 việc nền có nút ✕ Hủy (lượt riêng, không đụng lượt của trình dựng)
  async function chayViec(url, body, el, title, uoc) {
    const luot = {ten: 'việc này', ids: new Set(), huy: false}, td = tienDo(el, title, uoc);
    el.appendChild(nutMoi('✕ Hủy', async e => { if (luot.huy) return; luot.huy = true; e.target.disabled = true; e.target.textContent = 'Đang dừng…';
      await Promise.all([...luot.ids].map(id => api('/api/job/huy?id=' + id, {method: 'POST'}).catch(() => {}))); }, 'mp-huy'));
    try { const r = await runJob(url, td.log, body, luot); return {r, giay: td.giay()}; }
    finally { td.xong(); }
  }
  // AI của khách đã sẵn chưa: Claude chưa đăng nhập thì hiện bảng đăng nhập; ChatGPT chưa nối thì bảng Kết nối, nối xong tự làm tiếp
  async function sanSangAi(ai, lamLai) {
    if (ai === 'claude') return canClaude();
    if (ai !== 'chatgpt') return true;
    const tt = await ttGpt(); await chotGoiGpt();
    if (gptSan(tt)) return true;
    moKetNoiGpt(() => { closeModal(); lamLai(); }, 'Tiếp tục ✦', true);
    return false;
  }
  function nutSuaLoiAi(el, ai, msg, lamLai) {
    if (ai === 'chatgpt' && LOI_KEY_GPT.test(msg)) el.appendChild(nutMoi('✦ Kết nối ChatGPT', () => moKetNoiGpt(() => { closeModal(); lamLai(); }, 'Tiếp tục ✦', true)));
    else if (ai === 'claude' && /đăng nhập|login|chưa có claude|not logged/i.test(msg)) el.appendChild(nutMoi('✻ Đăng nhập Claude', () => lamSauDangNhap(lamLai)));
  }

  // ======================= điều hướng cột trái =======================
  const TRANG = {'du-an': 'pgDuAn', gd: 'pgGd', kb: 'pgKb'}, daVe = {};
  function mo(trang) {
    if (!TRANG[trang]) trang = 'du-an';
    for (const [k, id] of Object.entries(TRANG)) { const el = document.getElementById(id); if (el) el.hidden = k !== trang; }
    document.querySelectorAll('.hside [data-trang]').forEach(b => {
      const selected = b.dataset.trang === trang;
      b.classList.toggle('on', selected);
      if (selected) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (trang === 'gd' && !daVe.gd) { daVe.gd = true; veGd(); }
    if (trang === 'kb' && !daVe.kb) { daVe.kb = true; veKb(); }
    const el = document.getElementById(TRANG[trang]); if (el) el.scrollTop = 0;
  }
  document.querySelectorAll('.hside [data-trang]').forEach(b => b.addEventListener('click', () => mo(b.dataset.trang)));

  function veLienKetDungVideo() {
    const nut = {e27: 'btn-e27', claude: 'btn-ai', gpt: 'btn-gpt'};
    const cheDo = Object.keys(nut).map(id => CHE_DO.find(c => c.id === id)).filter(Boolean);
    document.querySelectorAll('.mp-nang').forEach(el => {
      el.innerHTML = `<b>Dựng thành video</b><div class="mp-dung">${cheDo.map(c => `<button type="button" class="${nut[c.id]}" data-dung-video="${c.id}" title="${esc(c.title)}">${esc(c.ten)}</button>`).join('')}</div>`;
    });
  }
  document.addEventListener('click', e => {
    const t = e.target.closest?.('[data-dung-video]');
    if (t?.closest('.home')) CHE_DO.find(c => c.id === t.dataset.dungVideo)?.mo();
  });


  /* 🧠 Trợ lý tự nhớ dần (chủ shop 19/11: "khi thao tác thì tự lưu ngành, hồ sơ, khách, gu khách dần dần vào phần trợ lý AI để sau này làm việc thì có
     thông tin sẵn"): mỗi lần viết kịch bản / tạo giọng → hoc 'ho_so' (lib/tro-ly.mjs: shop, ngành, sản phẩm, khách hàng, kênh chốt, xưng hô, gu, giọng);
     kịch bản AI viết mà khách chép / lưu / đem đọc = 'da_duyet' (bài mẫu + câu chốt cho 🧠 Trợ Lý AI Edit). Mở trang là điền sẵn từ hồ sơ. */
  const shopTL = () => String(K.shop || '').trim() || 'chung';
  const XH = {'minh-ban': {xung: 'mình', goi: 'bạn'}, 'em-anh-chi': {xung: 'em', goi: 'anh chị'}, 'shop-khach': {xung: 'shop', goi: 'khách yêu'}, 'toi-cac-ban': {xung: 'tôi', goi: 'bạn'}};
  const hocTL = (suKien, d) => { if (typeof hocTroLy === 'function') hocTroLy(shopTL(), suKien, d); };
  const hoSoTL = shop => api('/api/tro-ly/ho-so?shop=' + enc(shop || shopTL())).catch(() => null);

  // ======================= 🎙 GIỌNG ĐỌC AI =======================
  // tên ngôn ngữ không kèm emoji cờ: Windows không vẽ cờ (hiện thành 2 chữ "VN", "US")
  const NN = {vi: 'Tiếng Việt', en: 'English · tiếng Anh', zh: '中文 · tiếng Trung', th: 'ไทย · tiếng Thái', id: 'Bahasa Indonesia', ms: 'Bahasa Melayu · Malaysia', fil: 'Filipino · Philippines',
    ja: '日本語 · tiếng Nhật', ko: '한국어 · tiếng Hàn', es: 'Español · Tây Ban Nha', fr: 'Français · tiếng Pháp', de: 'Deutsch · tiếng Đức', pt: 'Português · Bồ Đào Nha', ru: 'Русский · tiếng Nga', it: 'Italiano · tiếng Ý'};
  const NN_CO_GIONG = ['vi', 'en', 'es', 'fr', 'de', 'pt', 'ru', 'it'];   // có giọng miễn phí chạy trên máy (giấy phép thương mại), xem NGOAI ở lib/giong-doc.mjs
  const MAU_NGHE = {
    vi: 'Xin chào cả nhà, đây là giọng đọc mẫu cho video của shop mình. Sản phẩm đang giảm giá, mua ngay kẻo lỡ nha!',
    en: 'Hi everyone, this is a sample voice for your shop video. Our best seller is on sale today, grab it now!',
    es: 'Hola a todos, esta es una voz de ejemplo para el video de tu tienda. ¡Hoy está en oferta, cómpralo ya!',
    fr: 'Bonjour à tous, voici une voix d’exemple pour la vidéo de votre boutique. Le produit est en promo aujourd’hui, foncez !',
    de: 'Hallo zusammen, das ist eine Beispielstimme für das Video deines Shops. Heute im Angebot, jetzt zugreifen!',
    pt: 'Olá pessoal, esta é uma voz de exemplo para o vídeo da sua loja. Hoje está em promoção, aproveite já!',
    ru: 'Всем привет! Это пример голоса для видео вашего магазина. Сегодня скидка, успейте купить!',
    it: 'Ciao a tutti, questa è una voce di esempio per il video del tuo negozio. Oggi è in offerta, approfittane subito!'
  };
  const MAU_VAN = {
    vi: 'Xin chào cả nhà! [nghỉ 0.5s] Hôm nay em giới thiệu chiếc nồi chiên không dầu 6 lít, chiên giòn mà không cần một giọt dầu.\nGiá gốc 1.290.000đ, hôm nay chỉ còn 799k, lại còn tặng kèm 100 tờ giấy lót.\nBấm vào giỏ hàng để đặt ngay nhé, số lượng có hạn!',
    en: 'Stop scrolling! [pause 0.5] This 6-liter air fryer makes crispy chicken without a single drop of oil.\nIt was 49 dollars, today it is only 29.99.\nTap the cart and grab yours before it sells out!'
  };
  const VI_DAU = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
  const G = docLS('atd-gd', {nn: 'vi', giong: {}, kieu: 'binh-thuong', td: 1, cd: 0, al: 1, nhac: '', an: 0.15, dang: 'mp3', loc: 'tat', doc_so: true, dich_ai: 'claude', dich_nn: 'en'});
  const luuG = () => ghiLS('atd-gd', G);
  let NGOAI = [], gocDich = '';

  function veGd() {
    $('#pgGd').innerHTML = `
    <div class="mp-dau"><div class="mp-dau-chu"><h2>Giọng đọc</h2>
      <p class="hint">Tạo lời thoại từ văn bản.</p></div></div>
    <div class="mp-luoi">
      <div class="mp-cot">
        <!-- lời lấy từ Kịch bản AI: nút quay lại to, rõ (chủ shop 20/11: "bên đó nhớ có nút quay lại để chỉnh lại lời thoại cũng như cấu hình") -->
        <div class="kb-tro-lai" id="gd-tro-lai" hidden><button type="button" class="mp-btn gd-ve-kb" id="gd-ve-kb">← Quay lại sửa kịch bản</button><span class="hint">Sửa lời thoại, sản phẩm, độ dài bên Kịch bản AI rồi bấm 🎙 Đọc lời thoại lại</span></div>
        <div class="mp-the gd-soan">
          <div class="gd-cc">
            <span class="gd-nhom"><button type="button" class="mp-chip" data-chen="0.5" title="Chèn chỗ nghỉ 0,5 giây vào vị trí con trỏ">⏸ Nghỉ 0,5s</button><button type="button" class="mp-chip" data-chen="1" title="Chèn chỗ nghỉ 1 giây">⏸ 1s</button><button type="button" class="mp-chip" data-chen="2" title="Chèn chỗ nghỉ 2 giây">⏸ 2s</button></span>
            <span class="gd-nhom gd-dich"><select id="gd-dich-nn" title="Dịch văn bản sang ngôn ngữ này">${Object.entries(NN).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select><button type="button" class="mp-chip" id="gd-dich">🌐 Dịch</button><button type="button" class="mp-chip" id="gd-goc" hidden title="Trả lại văn bản trước khi dịch">↶ Bản gốc</button></span>
            <span class="gd-nhom gd-phai"><button type="button" class="mp-chip" id="gd-mau">📄 Mẫu</button><button type="button" class="mp-chip" id="gd-xoa">🧹 Xóa</button></span>
          </div>
          <textarea id="gd-text" spellcheck="false" placeholder="Gõ hoặc dán văn bản cần đọc vào đây…&#10;&#10;Mẹo: chèn [nghỉ 1s] chỗ muốn ngắt hơi. Giá như 199k, 1.200.000đ, 50%, số điện thoại máy tự đọc thành chữ."></textarea>
          <div class="gd-dem"><span id="gd-dem"></span><label class="gd-chk"><input type="checkbox" id="gd-doc-so"> 🔢 Đọc số, giá, số điện thoại thành chữ</label></div>
        </div>
        <div class="mp-the"><div id="gd-ra"><div class="mp-trong">🎧 Giọng đọc tạo xong hiện ở đây: nghe thử, lưu MP3 / WAV, lưu kèm phụ đề .srt, đưa vào video.</div></div></div>
        <div class="mp-the" id="gd-ls-the" hidden><div class="mp-nhan-o">🕘 Đã tạo gần đây</div><div id="gd-ls"></div></div>
      </div>
      <div class="mp-cot">
        <div class="mp-the gd-cai">
          <div class="mp-o"><label for="gd-nn">🌐 Ngôn ngữ giọng đọc</label><div class="gd-nn-hang"><select id="gd-nn">${NN_CO_GIONG.map(k => `<option value="${k}">${NN[k]}</option>`).join('')}<optgroup label="Sắp có giọng đọc (kịch bản, tiêu đề vẫn viết được)">${Object.keys(NN).filter(k => !NN_CO_GIONG.includes(k)).map(k => `<option value="${k}" disabled>${NN[k]}</option>`).join('')}</optgroup></select>
            <button type="button" class="mp-btn-tim" id="gd-gia-lap">🎤 Giả lập giọng của bạn</button></div></div>
          <div class="mp-o"><label>Giọng đọc <span class="hint" id="gd-giong-dem"></span></label><div class="mp-chips gd-loc" id="gd-loc"></div><div class="gd-giong" id="gd-giong"></div><div class="hint" id="gd-giong-msg"></div></div>
          <div class="mp-o"><label for="gd-kieu">Kiểu đọc</label><select id="gd-kieu">${(VOICES.kieu_doc || []).map(k => `<option value="${esc(k.id)}">${esc(k.ten)}</option>`).join('')}</select></div>
          <div class="mp-o gd-truot"><label for="gd-td">Tốc độ <b id="gd-td-v"></b></label><input type="range" id="gd-td" min="0.5" max="2" step="0.05"></div>
          <div class="mp-o gd-truot"><label for="gd-cd">Cao độ giọng <b id="gd-cd-v"></b></label><input type="range" id="gd-cd" min="-6" max="6" step="1"></div>
          <div class="mp-o gd-truot"><label for="gd-al">Âm lượng giọng <b id="gd-al-v"></b></label><input type="range" id="gd-al" min="0.5" max="2" step="0.05"></div>
          <div class="mp-o"><label for="gd-nhac">🎵 Nhạc nền</label><div class="gd-hang"><select id="gd-nhac"><option value="">Không nhạc nền</option></select><button type="button" class="mp-chip" id="gd-nhac-nghe" title="Nghe thử bài nhạc">▶</button></div>
            <div class="gd-truot" id="gd-an-o"><label for="gd-an">Âm lượng nhạc <b id="gd-an-v"></b></label><input type="range" id="gd-an" min="0.03" max="0.6" step="0.01"></div></div>
          <div class="mp-o"><label>Định dạng file</label><div class="mp-chips" id="gd-dang"><button type="button" class="mp-chip" data-v="mp3">MP3 · nhẹ, đăng mạng</button><button type="button" class="mp-chip" data-v="wav">WAV · chất lượng gốc</button></div></div>
          <button type="button" class="mp-tao mp-tao-gd" id="gd-tao">🎙 Tạo giọng đọc</button>
          <div class="hint gd-msg" id="gd-msg"></div>
        </div>
        <div class="mp-the mp-nang"></div>
      </div>
    </div>`;
    const t = $('#gd-text');
    t.value = docLS('atd-gd-van', {v: ''}).v || '';
    t.oninput = () => { demGd(); clearTimeout(t._h); t._h = setTimeout(() => ghiLS('atd-gd-van', {v: t.value.slice(0, 20000)}), 400); };
    document.querySelectorAll('#pgGd [data-chen]').forEach(b => b.onclick = () => {
      const s = t.selectionStart ?? t.value.length, e = t.selectionEnd ?? s, chen = ` [nghỉ ${b.dataset.chen}s] `;
      t.value = t.value.slice(0, s) + chen + t.value.slice(e); t.focus(); t.selectionStart = t.selectionEnd = s + chen.length; t.oninput();
    });
    $('#gd-mau').onclick = () => { t.value = MAU_VAN[G.nn] || MAU_VAN.en; t.oninput(); t.focus(); };
    $('#gd-ve-kb').onclick = () => mo('kb');   // chủ shop 19/11: "có nút quay lại để sửa kịch bản"
    $('#gd-xoa').onclick = () => { if (t.value && !confirm('Xóa hết văn bản đang gõ?')) return; t.value = ''; t.oninput(); t.focus(); };
    $('#gd-doc-so').checked = G.doc_so !== false; $('#gd-doc-so').onchange = e => { G.doc_so = e.target.checked; luuG(); };
    $('#gd-dich-nn').value = G.dich_nn || 'en'; $('#gd-dich-nn').onchange = e => { G.dich_nn = e.target.value; luuG(); };
    $('#gd-dich').onclick = dichGd;
    $('#gd-goc').onclick = () => { if (!gocDich) return; t.value = gocDich; gocDich = ''; $('#gd-goc').hidden = true; t.oninput(); };
    $('#gd-nn').value = G.nn; $('#gd-nn').onchange = e => { G.nn = e.target.value; G.loc = 'tat'; veGiong(); demGd(); };
    $('#gd-loc').onclick = e => { const b = e.target.closest('[data-loc]'); if (b) { G.loc = b.dataset.loc; veGiong(); } };
    $('#gd-giong').onclick = e => {
      const tai = e.target.closest('[data-tai]'); if (tai) return taiGiong(tai.dataset.tai, tai);
      const n = e.target.closest('[data-nghe]'); if (n) return ngheThu(n, n.dataset.nghe);
      const c = e.target.closest('.gd-g'); if (!c) return;
      if (c.classList.contains('chua')) { const b = c.querySelector('[data-tai]'); if (b) taiGiong(b.dataset.tai, b); return; }
      G.giong[G.nn] = c.dataset.id; luuG();
      document.querySelectorAll('#gd-giong .gd-g').forEach(x => x.classList.toggle('on', x === c));
    };
    const kieu = $('#gd-kieu'); kieu.value = G.kieu; if (!kieu.value && kieu.options.length) kieu.value = kieu.options[0].value; kieu.onchange = () => { G.kieu = kieu.value; luuG(); };
    const truot = (id, k, ve) => { const r = $('#' + id); r.value = G[k]; const cap = () => { $('#' + id + '-v').textContent = ve(+r.value); }; cap(); r.oninput = () => { G[k] = +r.value; cap(); demGd(); luuG(); }; };
    truot('gd-td', 'td', v => v.toFixed(2).replace(/0$/, '') + 'x'); truot('gd-cd', 'cd', v => (v > 0 ? '+' : '') + v);
    truot('gd-al', 'al', v => Math.round(v * 100) + '%'); truot('gd-an', 'an', v => Math.round(v * 100) + '%');
    const dang = () => document.querySelectorAll('#gd-dang .mp-chip').forEach(b => b.classList.toggle('on', b.dataset.v === G.dang));
    $('#gd-dang').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { G.dang = b.dataset.v; dang(); luuG(); } }; dang();
    $('#gd-tao').onclick = taoGd;
    $('#gd-gia-lap').onclick = moGiaLap;
    napNhac(); veGiong(); demGd(); veLs(); veLienKetDungVideo();
    api('/api/giong-ngoai').then(r => { NGOAI = r.ds || []; veGiong(); }).catch(e => { NGOAI = []; if (G.nn !== 'vi') $('#gd-giong-msg').textContent = loiMoi(e); });
    // 🧠 chưa chọn giọng Việt lần nào trên máy này: lấy giọng shop hay dùng trong Trợ lý
    if (!G.giong.vi) hoSoTL().then(h => { if (h && h.giong && (VOICES.giong || []).some(v => v.id === h.giong) && !G.giong.vi) { G.giong.vi = h.giong; if (G.nn === 'vi') veGiong(); } });
  }
  // nhạc nền: kho nhạc của Studio (CC0 / CC BY), xếp theo tông
  async function napNhac() {
    const sel = $('#gd-nhac'); let ds = [];
    try { ds = await api('/api/kho-nhac'); } catch {}
    const ten = id => { const x = ((STYLE && STYLE.tong_cam_xuc) || []).find(t => t.id === id); return x ? `${x.icon} ${x.ten}` : 'Khác'; }, nhom = {};
    (Array.isArray(ds) ? ds : []).forEach(m => (nhom[m.tong] = nhom[m.tong] || []).push(m));
    sel.innerHTML = '<option value="">Không nhạc nền</option>' + Object.entries(nhom).map(([k, a]) => `<optgroup label="${esc(ten(k))}">${a.map(m => `<option value="${esc(m.file)}">${esc(m.ten)}${m.tac_gia ? ' · ' + esc(m.tac_gia) : ''}</option>`).join('')}</optgroup>`).join('');
    sel.value = G.nhac; if (sel.value !== G.nhac) G.nhac = '';
    const an = () => { $('#gd-an-o').hidden = !G.nhac; };
    sel.onchange = () => { G.nhac = sel.value; an(); luuG(); }; an();
    let a = null;
    $('#gd-nhac-nghe').onclick = e => {
      const b = e.target; if (a) { a.pause(); a = null; b.textContent = '▶'; return; }
      if (!G.nhac) return toast('Chọn 1 bài nhạc nền trước');
      a = new Audio('/nhac/kho/' + enc(G.nhac)); a.volume = Math.min(1, G.an * 3); b.textContent = '⏹';
      a.onended = () => { a = null; b.textContent = '▶'; }; a.play().catch(() => { a = null; b.textContent = '▶'; });
    };
  }
  function demGd() {
    const v = $('#gd-text').value, tu = v.replace(/\[[^\]]*\]/g, ' ').split(/\s+/).filter(Boolean).length;
    const nghi = [...v.matchAll(/\[\s*(?:nghỉ|ngắt|dừng|pause)\s*(\d+(?:[.,]\d+)?)?/gi)].reduce((s, m) => s + (m[1] ? parseFloat(m[1].replace(',', '.')) : 1), 0);
    const s = tu / ((G.nn === 'vi' ? 3.1 : 2.5) * (G.td || 1)) + nghi;
    // dài quá 12.000 ký tự (1 phần đọc của giong-doc.mjs GIOI_HAN): máy tự chia nhiều phần rồi ghép lại thành 1 file, đủ cả kịch bản
    $('#gd-dem').textContent = `${v.length.toLocaleString('vi-VN')} ký tự · ${tu.toLocaleString('vi-VN')} từ${tu ? ' · đọc khoảng ' + dai(s) : ''}${v.length > 12000 ? ` · văn bản dài: máy tự chia ${Math.ceil(v.length / 12000)} phần rồi ghép lại thành 1 file` : ''}`;
  }
  const dsGiongNN = () => G.nn === 'vi' ? (VOICES.giong || []) : NGOAI.filter(g => g.ngon_ngu === G.nn).map(g => Object.assign({ngoai: true}, g));
  const LOC = [['tat', 'Tất cả'], ['hay', '⭐ Hay nhất'], ['nu', 'Nữ'], ['nam', 'Nam'], ['bac', 'Miền Bắc'], ['trung', 'Miền Trung'], ['nam-bo', 'Miền Nam'], ['toi', '🎤 Của tôi'], ['nhe', 'Nhẹ (máy yếu)']];
  const LOC_F = {hay: v => v.hay, nu: v => v.gioi === 'nữ', nam: v => v.gioi === 'nam', bac: v => v.vung === 'Bắc', trung: v => v.vung === 'Trung', 'nam-bo': v => v.vung === 'Nam', toi: v => v.engine === 'rieng', nhe: v => v.engine === 'piper'};
  const tenG = v => String((v && v.ten) || '').replace(/^🎤\s*/, '').replace(/\s*\(nhẹ\)$/, '');
  function veGiong() {
    const ds = dsGiongNN(), vi = G.nn === 'vi';
    if (vi && !LOC_F[G.loc]) G.loc = 'tat';
    $('#gd-loc').innerHTML = vi ? LOC.filter(([k]) => k === 'tat' || ds.some(LOC_F[k])).map(([k, t]) => `<button type="button" class="mp-chip${G.loc === k ? ' on' : ''}" data-loc="${k}">${t}</button>`).join('') : '';
    const hien = vi && LOC_F[G.loc] ? ds.filter(LOC_F[G.loc]) : ds;
    let chon = G.giong[G.nn];
    if (!ds.some(v => v.id === chon)) chon = G.giong[G.nn] = vi ? (ds.some(v => v.id === VOICES.mac_dinh) ? VOICES.mac_dinh : (ds[0] || {}).id) : ((ds.find(v => v.co) || ds[0] || {}).id);
    $('#gd-giong').innerHTML = hien.map(v => {
      const tag = [v.gioi === 'nữ' ? 'Nữ' : v.gioi === 'nam' ? 'Nam' : v.engine === 'rieng' ? 'Giọng của bạn' : '', v.vung ? (vi ? 'miền ' + v.vung : v.vung) : '', v.phong_cach || '', v.engine === 'piper' && vi ? 'nhẹ' : '', v.ngoai ? v.giay_phep : ''].filter(Boolean).join(' · ');
      const ten = tenG(v);
      return `<div class="gd-g${v.id === chon ? ' on' : ''}${v.ngoai && !v.co ? ' chua' : ''}" data-id="${esc(v.id)}" title="Bấm để chọn giọng ${esc(ten)}">
        <span class="gd-av ${v.engine === 'rieng' ? 'toi' : v.gioi === 'nam' ? 'nam' : 'nu'}">${v.engine === 'rieng' ? '🎤' : esc(ten.charAt(0).toUpperCase())}</span>
        <span class="gd-g-chu"><b>${esc(ten)}${v.hay ? ' <i title="Tự nhiên nhất">⭐</i>' : ''}</b><small>${esc(tag)}</small></span>
        ${v.ngoai && !v.co ? `<button type="button" class="gd-tai" data-tai="${esc(v.id)}" title="Tải giọng này về máy 1 lần (${v.mb} MB), sau đó dùng không cần mạng">⬇ ${v.mb} MB</button>`
          : `<button type="button" class="gd-nghe" data-nghe="${esc(v.id)}" title="Nghe thử giọng ${esc(ten)}">▶</button>`}</div>`;
    }).join('') || `<div class="hint">${vi ? 'Không có giọng nào khớp bộ lọc.' : NGOAI.length ? 'Chưa có giọng cho ngôn ngữ này.' : 'Đang tải danh sách giọng…'}</div>`;
    $('#gd-giong-dem').textContent = ds.length ? `· ${ds.length} giọng` : '';
    $('#gd-doc-so').closest('label').hidden = !vi;   // đọc số thành chữ chỉ cho tiếng Việt (giọng nước ngoài tự đọc số)
    $('#gd-giong-msg').textContent = !vi && ds.length && !ds.some(v => v.co) ? '⬇ Giọng nước ngoài tải về máy 1 lần (60–110 MB), sau đó dùng không cần mạng.' : '';
    luuG();
  }
  async function taiGiong(id, b) {
    const g = NGOAI.find(x => x.id === id); if (!g || b.disabled) return;
    b.disabled = true; b.textContent = '⏳ 0%'; $('#gd-giong-msg').textContent = '';
    try {
      await runJob('/api/job/cai-giong-ngoai', log => { const j = jobProg(log); if (j && j.pct != null) b.textContent = `⏳ ${Math.round(j.pct)}%`; }, {id}, null);
      g.co = true; G.giong[G.nn] = id; veGiong(); toast(`✓ Đã tải giọng ${g.ten}: dùng được ngay, không cần mạng`);
    } catch (e) { baoLoi($('#gd-giong-msg'), 'Chưa tải được giọng: ' + loiMoi(e)); b.disabled = false; b.textContent = `⬇ ${g.mb} MB`; }
  }
  // ▶ nghe thử: câu mẫu đúng ngôn ngữ, đọc bằng kiểu đọc + tốc độ + cao độ đang chọn; đọc rồi thì lần sau phát ngay; bấm lại để dừng
  let ngheDang = null; const daNghe = new Map();
  async function ngheThu(b, id) {
    if (ngheDang) { const c = ngheDang; ngheDang = null; c.a.pause(); c.b.textContent = '▶'; c.b.classList.remove('dang'); if (c.b === b) return; }
    const k = [id, G.kieu, G.td, G.cd].join('|');
    try {
      let url = daNghe.get(k);
      if (!url) {
        b.disabled = true; b.textContent = '⏳';
        const r = await runJob('/api/job/giong-doc', null, {text: MAU_NGHE[G.nn] || MAU_NGHE.vi, voice: id, style: G.kieu, toc_do: G.td, cao_do: G.cd, nghe_thu: true, dang: 'mp3'}, null);
        url = '/media/' + enc(r.file) + '?v=' + Date.now(); daNghe.set(k, url);
      }
      const a = new Audio(url); ngheDang = {a, b}; b.textContent = '⏹'; b.classList.add('dang');
      a.onended = () => { if (ngheDang && ngheDang.a === a) { ngheDang = null; b.textContent = '▶'; b.classList.remove('dang'); } };
      await a.play();
    } catch (e) { b.textContent = '▶'; b.classList.remove('dang'); ngheDang = null; baoLoi($('#gd-giong-msg'), 'Chưa nghe thử được: ' + loiMoi(e)); }
    finally { b.disabled = false; }
  }
  async function taoGd() {
    const msg = $('#gd-msg'), ra = $('#gd-ra'), t = $('#gd-text'), text = t.value.trim();
    msg.textContent = '';
    if (!text) { msg.textContent = '⚠ Gõ hoặc dán văn bản cần đọc trước nhé.'; t.focus(); return; }
    const id = G.giong[G.nn], g = dsGiongNN().find(v => v.id === id);
    if (!g) { msg.textContent = '⚠ Chọn 1 giọng đọc ở trên.'; return; }
    if (g.ngoai && !g.co) { msg.textContent = `⚠ Giọng ${g.ten} chưa tải về máy: bấm ⬇ ${g.mb} MB ở thẻ giọng.`; return; }
    if (G.nn !== 'vi' && VI_DAU.test(text) && !confirm(`Văn bản đang là tiếng Việt nhưng giọng đọc là ${NN[G.nn]}.\n\nBấm Hủy rồi dùng 🌐 Dịch để dịch trước, hoặc OK để vẫn đọc.`)) return;
    const nut = $('#gd-tao'); nut.disabled = true;
    // ước thời gian đọc theo máy này (lần tạo trước đo được), VieNeu nạp bộ đọc ~10 giây
    const may = g.engine === 'piper' || g.ngoai ? 'piper' : 'vieneu', T = docLS('atd-gd-toc', {vieneu: 0.1, piper: 0.012}), dau = may === 'piper' ? 2 : 10;
    try {
      const body = {text, voice: id, style: G.kieu, toc_do: G.td, cao_do: G.cd, am_giong: G.al, doc_so: G.doc_so !== false, nhac: G.nhac, am_nhac: G.an, dang: G.dang};
      const {r, giay} = await chayViec('/api/job/giong-doc', body, ra, `🎙 Đang tạo giọng đọc · ${tenG(g)}`, Math.max(5, dau + T[may] * text.length));
      if (giay > 1) { T[may] = Math.max(0.003, Math.min(1, (giay - dau * 0.8) / text.length)); ghiLS('atd-gd-toc', T); }
      const muc = {file: r.file, ten: text.replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90), giong: tenG(g), dur: r.duration, ngay: Date.now(), nn: r.ngon_ngu || G.nn,
        srt: r.srt && r.srt.length < 40000 ? r.srt : '', cau: Array.isArray(r.cau) && r.cau.length < 400 ? r.cau : [], nhac: r.nhac || null, gp: g.ngoai ? `Giọng ${g.ten}: ${g.giay_phep}` : ''};
      const ls = docLS('atd-gd-ls', []).filter(x => x.file !== muc.file); ls.unshift(muc); ghiLS('atd-gd-ls', ls.slice(0, 12));
      veKqGd(muc); veLs();
      if (G.nn === 'vi') hocTL('ho_so', {giong: {id, ten: tenG(g)}});   // 🧠 giọng shop hay dùng (chỉ giọng Việt: Trợ Lý AI Edit đọc tiếng Việt)
    } catch (e) { if (laHuy(e)) ra.innerHTML = '<div class="mp-trong">✕ Đã hủy, chưa tạo file.</div>'; else baoLoi(ra, 'Chưa tạo được: ' + loiMoi(e)); }
    finally { nut.disabled = false; }
  }
  const tenLuu = m => (m.ten || 'giong-doc').replace(/[^\p{L}\p{N} ,.-]+/gu, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 9).join(' ') || 'giong-doc';
  async function luuGd(m, srt) {
    try { const r = await postJson('/api/cong-cu/luu', {file: m.file, ten: 'Giọng đọc - ' + tenLuu(m), srt: srt ? m.srt : ''}); toast(`💾 Đã lưu ${r.ds.join(' + ')} vào thư mục xuất`); }
    catch (e) { toast('Chưa lưu được: ' + loiMoi(e)); }
  }
  function veKqGd(m) {
    const ra = $('#gd-ra'), wav = /\.wav$/i.test(m.file);
    ra.innerHTML = `<div class="gd-kq">
      <div class="gd-kq-dau"><b>✓ Giọng đọc đã sẵn sàng</b><span class="hint">${esc(m.giong)} · ${dai(m.dur)} · ${wav ? 'WAV' : 'MP3'}${m.nhac ? ' · có nhạc nền' : ''}</span></div>
      <audio controls preload="auto" src="/media/${enc(m.file)}"></audio>
      <div class="gd-kq-nut"><button type="button" class="mp-btn mp-btn-chinh" data-a="luu">💾 Lưu ${wav ? 'WAV' : 'MP3'} về máy</button><button type="button" class="mp-btn" data-a="srt"${m.srt ? '' : ' disabled'}>📝 Lưu kèm phụ đề .srt</button>
        <button type="button" class="mp-btn" data-a="chep"${m.srt ? '' : ' disabled'}>📋 Chép phụ đề</button><button type="button" class="mp-btn" data-a="video">🎬 Dùng trong video</button></div>
      ${m.nhac && m.nhac.ghi_cong ? `<p class="hint">🎵 Khi đăng video nhớ ghi: ${esc(m.nhac.ghi_cong)}</p>` : ''}${m.gp ? `<p class="hint">${esc(m.gp)}</p>` : ''}
      <p class="hint">🏷 Giọng đọc AI: đăng lên mạng mà người nghe dễ tưởng là người thật nói thì ghi rõ "Có sử dụng giọng đọc AI" (Luật Trí tuệ nhân tạo).</p></div>`;   // 2.3.143: file mới tạo có dấu AI trong metadata (giong-doc.mjs)
    ra.querySelector('[data-a="luu"]').onclick = () => luuGd(m, false);
    ra.querySelector('[data-a="srt"]').onclick = () => luuGd(m, true);
    ra.querySelector('[data-a="chep"]').onclick = () => chep(m.srt, '📋 Đã chép phụ đề SRT');
    ra.querySelector('[data-a="video"]').onclick = () => vaoVideo(m);
    const a = ra.querySelector('audio'); a.onerror = () => { ra.querySelector('.gd-kq-dau .hint').textContent = 'File này không còn trong kho (đã bị xóa).'; };
  }
  function veLs() {
    const ls = docLS('atd-gd-ls', []), the = $('#gd-ls-the'); if (!the) return;
    the.hidden = !ls.length;
    $('#gd-ls').innerHTML = ls.map((m, i) => `<div class="gd-ls-r" data-i="${i}"><button type="button" class="gd-nghe" data-a="nghe" title="Nghe">▶</button>
      <span class="gd-ls-chu"><b>${esc(m.ten)}</b><small>${esc(m.giong)} · ${dai(m.dur || 0)} · ${new Date(m.ngay).toLocaleString('vi-VN', {hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit'})}</small></span>
      <button type="button" class="mp-chip" data-a="mo" title="Mở lại kết quả này">Mở</button><button type="button" class="mp-chip" data-a="luu" title="Lưu file về máy">💾</button><button type="button" class="mp-chip" data-a="bo" title="Bỏ khỏi danh sách (file vẫn trong kho)">✕</button></div>`).join('');
    let a = null;
    $('#gd-ls').onclick = e => {
      const b = e.target.closest('[data-a]'), r = e.target.closest('.gd-ls-r'); if (!b || !r) return;
      const m = docLS('atd-gd-ls', [])[+r.dataset.i]; if (!m) return;
      if (b.dataset.a === 'nghe') { if (a) { a.pause(); a.btn.textContent = '▶'; if (a.btn === b) { a = null; return; } } a = new Audio('/media/' + enc(m.file)); a.btn = b; b.textContent = '⏹';
        a.onended = () => { b.textContent = '▶'; a = null; }; a.onerror = () => { b.textContent = '▶'; toast('File này không còn trong kho'); }; a.play().catch(() => {}); }
      if (b.dataset.a === 'mo') { veKqGd(m); $('#gd-ra').scrollIntoView({block: 'nearest', behavior: 'smooth'}); }
      if (b.dataset.a === 'luu') luuGd(m, false);
      if (b.dataset.a === 'bo') { ghiLS('atd-gd-ls', docLS('atd-gd-ls', []).filter(x => x.file !== m.file)); veLs(); }
    };
  }
  // 🎬 Dùng trong video (cần bản quyền): dự án mới có sẵn giọng đọc + phụ đề chạy theo lời, khách chỉ cần kéo video / ảnh vào
  async function vaoVideo(m) {
    if (await newProject() === false) return;
    addToProject([m.file]);
    const cap = clone(CAPTION_STYLES[0].p), words = [];
    (m.cau || []).forEach(c => { const ws = String(c.text).split(/\s+/).filter(Boolean), tong = ws.reduce((s, w) => s + w.length + 1, 0) || 1; let t0 = c.t0;
      ws.forEach(w => { const d = (c.t1 - c.t0) * (w.length + 1) / tong; words.push({t0, t1: t0 + d, text: w}); t0 += d; }); });
    commit('voice', () => {
      M.audio.push({kind: 'voice', file: m.file, start: 0, dur: r2(m.dur), volume: 1});
      if (words.length) TuDong.captionChunks(words, 0, [M.name]).forEach(ch => M.texts.push(Object.assign({}, cap, {role: 'caption', text: ch.text, x: 50, y: 66, w: 84, start: ch.start, dur: r2(Math.max(0.3, ch.end - ch.start)), anim: 'pop', animOut: 'none', loop: 'none', sfx: ''})));
    });
    await loadMedia();
    toast('🎬 Đã đưa giọng đọc + phụ đề vào dự án mới: kéo video / ảnh vào là xong');
  }
  async function dichGd() {
    const t = $('#gd-text'), text = t.value.trim(), nn = $('#gd-dich-nn').value, msg = $('#gd-msg');
    msg.textContent = '';
    if (!text) { msg.textContent = '⚠ Chưa có văn bản để dịch.'; return; }
    // AI dịch: tự dùng AI khách đã kết nối (Claude → ChatGPT), không cho chọn tên AI nữa (chủ shop 19/11: "đừng để khách biết lộ ra là mình nhờ AI khác")
    const ai = (await aiDangCo()) || 'claude';
    if (!(await sanSangAi(ai, dichGd))) return;
    const b = $('#gd-dich'), cu = b.textContent; b.disabled = true; b.textContent = '⏳ Đang dịch…';
    try {
      const r = await runJob('/api/job/dich', null, {text, ngon_ngu: nn, ai}, null);
      gocDich = text; t.value = r.ban_dich; $('#gd-goc').hidden = false; t.oninput();
      const coGiong = NN_CO_GIONG.includes(nn);
      if (coGiong && nn !== G.nn) { G.nn = nn; $('#gd-nn').value = nn; G.loc = 'tat'; veGiong(); }
      msg.textContent = `✓ Đã dịch sang ${NN[nn]}${coGiong ? ', đã chọn giọng ' + NN[nn] + '.' : '. Ngôn ngữ này chưa có giọng đọc trên máy: bạn vẫn chép được bản dịch.'}`;
    } catch (e) { msg.textContent = 'Chưa dịch được: ' + loiMoi(e) + ' '; nutSuaLoiAi(msg, ai, String((e && e.message) || ''), dichGd); }
    finally { b.disabled = false; b.textContent = cu; }
  }
  // 🎤 Giả lập giọng: dùng lại bảng 🎤 Giọng của tôi (học từ file / video, đổi tên, xóa; phải tích xác nhận quyền dùng giọng) + thu âm ngay
  function moGiaLap() {
    const c = $('#mcard'); c.classList.remove('wide', 'ai4', 'chon2', 'e27', 'gpt');
    c.innerHTML = `<h2>🎤 Giả lập giọng của bạn</h2>
      <p class="hint">Máy học chất giọng từ 10–30 giây bạn nói (thu âm ngay, hoặc chọn file ghi âm / video có giọng bạn), rồi đọc mọi văn bản bằng chính giọng đó. Học 1 lần, chạy trên máy, giọng chỉ nằm trong máy bạn.</p>
      ${giongToiHtml('gl')}
      <div class="gl-thu"><button type="button" id="gl-rec">⏺ Thu âm ngay (10–30 giây)</button><span class="hint" id="gl-rec-msg">Đọc tự nhiên 1 đoạn bất kỳ, nơi yên tĩnh, rồi bấm Dừng.</span></div>
      <div class="row2 a-foot"><button type="button" onclick="closeModal()">Đóng</button><button type="button" class="btn-auto" id="gl-dung" disabled>✓ Đọc bằng giọng này</button></div>`;
    $('#modal').classList.add('on');
    let chon = '';
    const gan = cur => bindGiongToi('gl', cur, id => { chon = id; $('#gl-dung').disabled = !id; });
    gan(G.giong.vi);
    let rec = null;
    $('#gl-rec').onclick = async () => {
      const b = $('#gl-rec'), m = $('#gl-rec-msg');
      if (rec) { rec.stop(); return; }
      if (!$('#gl-gt-ok') || !$('#gl-gt-ok').checked) {
        const moi = $('#gl-gt-moi'); if (moi && $('#gl-gt-hoc').hidden) moi.click();   // đã có giọng: mở phần học giọng mới để thấy ô xác nhận
        m.textContent = '⚠ Tích ô "Đây là giọng của tôi…" trước đã.'; return;
      }
      let stream; try { stream = await moMic(); } catch (e) { m.textContent = loiMic(e); return; }
      const chunks = []; rec = new MediaRecorder(stream); const t0 = Date.now();
      const dongHo = setInterval(() => { m.textContent = `🔴 Đang thu ${Math.round((Date.now() - t0) / 1000)} giây… đọc tự nhiên rồi bấm Dừng`; }, 500);
      rec.ondataavailable = e => chunks.push(e.data);
      rec.onstop = async () => {
        clearInterval(dongHo); stream.getTracks().forEach(t => t.stop()); rec = null; b.textContent = '⏺ Thu âm ngay (10–30 giây)';
        if ((Date.now() - t0) < 5000) { m.textContent = '⚠ Thu ngắn quá: cần ít nhất 5–10 giây nói rõ.'; return; }
        const ten = ($('#gl-gt-tenmoi').value || '').trim() || 'Giọng của tôi', blob = new Blob(chunks, {type: 'audio/webm'});
        b.disabled = true; m.textContent = '';
        try {
          const r = await hocGiongTienDo($('#gl-gt-tien') || m, {ten, dong_y: true}, onPct => guiFile(blob, onPct, '/api/upload?name=' + enc('ghi-am-' + Date.now() + '.weba')));
          VOICES = await api('/api/giong'); gan(r.id); if ($('#gl-gt-tien')) $('#gl-gt-tien').innerHTML = '';
          m.textContent = `✓ Đã học "${tenG(r)}". Bấm ✓ Đọc bằng giọng này.`;
        } catch (e) { m.textContent = 'Chưa học được: ' + loiViec(e.message); }
        finally { b.disabled = false; }
      };
      rec.start(); b.textContent = '⏹ Dừng thu'; setTimeout(() => { if (rec) rec.stop(); }, 30000);
    };
    $('#gl-dung').onclick = async () => {
      if (!chon) return;
      try { VOICES = await api('/api/giong'); } catch {}
      G.nn = 'vi'; G.giong.vi = chon; G.loc = 'tat'; luuG(); closeModal();
      if ($('#gd-nn')) { $('#gd-nn').value = 'vi'; veGiong(); }
      toast('🎤 Đã chọn giọng của bạn: bấm 🎙 Tạo giọng đọc');
    };
  }
  // 📝 → 🎙: lời thoại của kịch bản sang trang Giọng đọc AI (đúng ngôn ngữ nếu có giọng)
  // tuKb: lời lấy từ trang Kịch bản → hiện nút ↩ Quay lại kịch bản
  function docGd(text, nn, tuKb) {
    mo('gd');
    if (tuKb) $('#gd-tro-lai').hidden = false;
    const t = $('#gd-text'); t.value = text; t.oninput();
    if (nn && NN_CO_GIONG.includes(nn) && nn !== G.nn) { G.nn = nn; $('#gd-nn').value = nn; G.loc = 'tat'; veGiong(); demGd(); }
    $('#gd-msg').textContent = nn && !NN_CO_GIONG.includes(nn) ? `${NN[nn]} chưa có giọng đọc trên máy: dùng 🌐 Dịch sang ngôn ngữ có giọng, hoặc chép lời để thu âm.` : '✓ Đã đưa lời thoại sang: chọn giọng rồi bấm 🎙 Tạo giọng đọc.';
    t.focus();
  }

  // ======================= 📝 KỊCH BẢN AI =======================
  const CO_PHIEU = (() => { try { return !!localStorage.getItem('atd-kb'); } catch { return false; } })();   // máy này đã điền phiếu lần nào chưa (chưa: lấy từ Trợ lý)
  const K = docLS('atd-kb', {nn: 'vi', nganh: '', san_pham: '', gia: '', gia_goc: '', diem: '', shop: '', kieu: 'affiliate', tong: 'nang-dong', tl: '30', phut: 2,
    cach: 'mat', muc: 'ban_hang', kenh: 'gio-hang', lien_he: '', xung: 'minh-ban'});
  const luuK = () => ghiLS('atd-kb', K);
  /* chủ shop 19/11 (thử bản đầu): bỏ nút chọn ATD / Claude / ChatGPT (máy tự dùng AI đã kết nối), bỏ "Đăng lên", bỏ ô khuyến mãi + khách hàng,
     gộp "Thêm yêu cầu cho AI" vào ô điểm nổi bật, ngành để máy tự nhận. Phiếu cũ đã lưu: dồn các ô bỏ vào ô gộp, ngành về tự nhận (1 lần) */
  if ('ai' in K || 'km' in K || 'ghi_chu' in K) {
    const them = [K.km, K.doi_tuong && 'Khách hàng: ' + K.doi_tuong, K.ghi_chu].filter(x => x && String(x).trim());
    if (them.length) K.diem = [K.diem, ...them].filter(Boolean).join('\n');
    if ('ai' in K) K.nganh = '';
    ['km', 'doi_tuong', 'ghi_chu', 'ai', 'tim', 'nen'].forEach(k => delete K[k]);
    luuK();
  }
  let KQ = null;
  const TL = [['0', '⚡ Tự động'], ['15', '15 giây'], ['30', '30 giây'], ['60', '60 giây'], ['tuy', 'Tùy chọn 1–10 phút']];
  const CACH = [['mat', '🙋 Tự nói trước camera'], ['giong-ai', '🎙 Quay sản phẩm + giọng AI'], ['tay', '✋ Quay tay, không lộ mặt']];
  const MUC = [['ban_hang', '🛒 Bán hàng'], ['viral', '🔥 Viral'], ['thuong_hieu', '⭐ Thương hiệu']];
  const KENH = [['gio-hang', '🛒 Giỏ hàng (TikTok Shop / Shopee)'], ['inbox', '💬 Inbox / nhắn tin'], ['hotline', '📞 Hotline'], ['zalo', '💬 Zalo'], ['website', '🌐 Website'], ['dat-lich', '📅 Đặt lịch / giữ chỗ'], ['follow', '➕ Follow kênh']];
  const XUNG = [['minh-ban', 'Mình – bạn'], ['em-anh-chi', 'Em – anh chị / cả nhà'], ['shop-khach', 'Shop – khách yêu'], ['toi-cac-ban', 'Tôi – các bạn (chuyên gia)']];
  const tenNganhIcon = id => { const x = ((STYLE && STYLE.nganh_hang) || []).find(n => n.id === id); return x ? `${x.icon} ${x.ten}` : id; };
  const chips = (k, ds) => `<div class="mp-chips" data-k="${k}">${ds.map(([v, t, tt]) => `<button type="button" class="mp-chip${String(K[k]) === String(v) ? ' on' : ''}" data-v="${esc(v)}"${tt ? ` title="${esc(tt)}"` : ''}>${t}</button>`).join('')}</div>`;
  function veKb() {
    const pg = $('#pgKb');
    if (!STYLE) { pg.innerHTML = '<p class="hint">Đang tải…</p>'; daVe.kb = false; setTimeout(() => { if (!pg.hidden) { daVe.kb = true; veKb(); } }, 500); return; }
    if (!(STYLE.kieu_video || []).some(x => x.id === K.kieu)) K.kieu = (STYLE.kieu_video[1] || STYLE.kieu_video[0] || {}).id;
    pg.innerHTML = `
    <div class="mp-dau"><div class="mp-dau-chu"><h2>Soạn kịch bản</h2>
      <p class="hint">Soạn lời thoại và danh sách cảnh quay.</p></div>
      <select id="kb-ls" class="kb-ls" aria-label="Lịch sử kịch bản" title="Mở lại kịch bản đã viết"></select></div>
    <div class="mp-luoi kb-luoi">
      <div class="mp-cot">
        <div class="mp-the kb-form"><h3>Thông tin video</h3>
          <div class="kb-tl" id="kb-tl" hidden></div>
          <div class="mp-o"><label for="kb-sp">Chủ đề hoặc sản phẩm <i class="mp-bat">*</i></label><div class="kb-sp-hang"><input type="text" id="kb-sp" data-k="san_pham" maxlength="200" placeholder="VD: Nồi chiên không dầu 6 lít">
            <select id="kb-sp-da" hidden title="Sản phẩm Trợ lý đã nhớ: chọn là điền lại tên, giá, điểm nổi bật"></select></div>
            <div class="kb-nganh-tu" id="kb-nganh-tu"></div><div class="kb-nganh-o" id="kb-nganh-o" hidden><select id="kb-nganh"><option value="">🤖 Máy tự nhận theo sản phẩm</option></select></div></div>
          <div class="mp-o kb-hai"><div><label for="kb-gia">Giá bán</label><input type="text" id="kb-gia" data-k="gia" maxlength="40" placeholder="VD: 799k"></div>
            <div><label for="kb-gia-goc">Giá gốc <span class="hint">nếu đang giảm</span> <i class="kb-giam" id="kb-giam"></i></label><input type="text" id="kb-gia-goc" data-k="gia_goc" maxlength="40" placeholder="VD: 1.290.000đ"></div></div>
          <div class="mp-o"><label for="kb-diem">Ghi chú <span class="hint">Không bắt buộc</span></label><textarea id="kb-diem" data-k="diem" rows="4" placeholder="Đối tượng xem, thông tin cần nhắc và yêu cầu về lời thoại"></textarea></div>
          <div class="mp-o kb-hai"><div><label for="kb-format">Kiểu video</label><select id="kb-format" data-kb-choice="kieu">${(STYLE.kieu_video || []).map(item => `<option value="${esc(item.id)}">${esc(item.ten)}</option>`).join('')}</select></div>
            <div><label for="kb-tone">Giọng điệu</label><select id="kb-tone" data-kb-choice="tong">${(STYLE.tong_cam_xuc || []).map(item => `<option value="${esc(item.id)}">${esc(item.ten)}</option>`).join('')}</select></div></div>
          <div class="mp-o"><label>Thời lượng video</label>${chips('tl', TL)}<div class="kb-tuy" id="kb-tuy"><input type="range" id="kb-phut" min="1" max="10" step="0.5"><b id="kb-phut-v"></b></div></div>
          <details class="kb-advanced"><summary>Tuỳ chọn nâng cao</summary>
          <div class="mp-o"><label>Cách quay</label>${chips('cach', CACH)}</div>
          <div class="mp-o"><label>Mục tiêu</label>${chips('muc', MUC)}</div>
          <div class="mp-o kb-hai"><div><label for="kb-kenh">Chốt đơn bằng</label><select id="kb-kenh">${KENH.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>
              <input type="text" id="kb-lh" data-k="lien_he" maxlength="80" placeholder="Số hotline / Zalo / website" style="margin-top:6px"></div>
            <div><label for="kb-xung">Xưng hô</label><select id="kb-xung">${XUNG.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></div></div>
          <div class="mp-o kb-hai"><div><label for="kb-shop">Tên shop / thương hiệu</label><input type="text" id="kb-shop" data-k="shop" maxlength="80" placeholder="Không bắt buộc"></div>
            <div><label for="kb-nn">🌐 Ngôn ngữ kịch bản</label><select id="kb-nn">${Object.entries(NN).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div></div>
          </details>
          <button type="button" class="mp-tao mp-tao-kb" id="kb-tao">Viết kịch bản</button>
          <div class="hint" id="kb-msg"></div>
        </div>
      </div>
      <div class="mp-cot"><div class="kb-tro-lai" id="kb-tro-lai" hidden><button type="button" class="mp-btn" id="kb-ve-form">← Trở lại sửa thông tin</button></div>
        <div class="mp-the kb-kq" id="kb-kq"></div>
        <div class="mp-the mp-nang"></div></div>
    </div>`;
    pg.querySelectorAll('[data-kb-choice]').forEach(select => {
      const key = select.dataset.kbChoice;
      select.value = K[key];
      select.addEventListener('change', () => { K[key] = select.value; luuK(); });
    });
    // điền lại lần trước
    document.querySelectorAll('#pgKb [data-k]').forEach(o => { if ('value' in o && o.tagName !== 'DIV') { o.value = K[o.dataset.k] || ''; o.addEventListener('input', () => { K[o.dataset.k] = o.value; luuK(); if (/gia/.test(o.id)) veGiam(); if (o.id === 'kb-sp' || o.id === 'kb-diem') veNganhTu(); }); } });
    $('#kb-nn').value = K.nn; $('#kb-nn').onchange = e => { K.nn = e.target.value; luuK(); };
    // ngành: mặc định máy tự nhận theo sản phẩm; "Đổi ngành" mới hiện ô chọn (có ＋ Tạo ngành mới…)
    const ng = $('#kb-nganh'); ganChonNganh(ng); if (K.nganh && [...ng.options].some(o => o.value === K.nganh)) ng.value = K.nganh; K.nganh = ng.value;
    ng.addEventListener('change', () => { K.nganh = ng.value; luuK(); veNganhTu(); });
    $('#kb-nganh-tu').onclick = e => {
      const a = e.target.closest('[data-nganh]'); if (!a) return; e.preventDefault();
      if (a.dataset.nganh === 'tu') K.nganh = '';
      else { const d = window.NoiDung && NoiDung.doanNganh ? NoiDung.doanNganh(K.san_pham + ' ' + K.diem) : ''; K.nganh = d || (STYLE.nganh_hang[0] || {}).id || ''; }
      ng.value = K.nganh; luuK(); veNganhTu(); if (K.nganh) ng.focus();
    };
    $('#kb-kenh').value = K.kenh; $('#kb-kenh').onchange = e => { K.kenh = e.target.value; veLh(); luuK(); };
    $('#kb-xung').value = K.xung; $('#kb-xung').onchange = e => { K.xung = e.target.value; luuK(); };
    $('#pgKb .kb-form').addEventListener('click', e => {
      const c = e.target.closest('.mp-chips[data-k] .mp-chip'); if (!c) return;
      const box = c.parentElement; K[box.dataset.k] = c.dataset.v; box.querySelectorAll('.mp-chip').forEach(x => x.classList.toggle('on', x === c)); veTuy(); luuK();
    });
    const ph = $('#kb-phut'); ph.value = K.phut; ph.oninput = () => { K.phut = +ph.value; veTuy(); luuK(); };
    $('#kb-tao').onclick = () => vietKb();
    $('#kb-ve-form').onclick = () => cheDoKb(false);
    $('#kb-ls').onchange = e => { const x = docLS('atd-kb-ls', [])[+e.target.value]; e.target.value = ''; if (x && x.r) { KQ = x.r; if (!KQ._id) KQ._id = x.t; cheDoKb(true); veKqKb(); } };
    veTrongKb();
    $('#kb-shop').addEventListener('change', () => napHoSoKb(true));   // đổi shop: nạp gu + sản phẩm Trợ lý nhớ của shop đó
    veGiam(); veTuy(); veLh(); veNganhTu(); veLsKb(); veLienKetDungVideo();
    napHoSoKb(!CO_PHIEU);
  }
  // 🤖 ngành tự nhận (chủ shop 19/11: "chỉ cần ghi sản phẩm vào, tự chọn ngành hàng cho đỡ rối"): dòng nhỏ dưới ô sản phẩm, đổi theo chữ đang gõ
  function veNganhTu() {
    const o = $('#kb-nganh-tu'); if (!o) return;
    $('#kb-nganh-o').hidden = !K.nganh;
    if (K.nganh) { o.innerHTML = `Ngành bạn chọn · <a href="#" data-nganh="tu">↺ Để máy tự nhận</a>`; return; }
    const id = window.NoiDung && NoiDung.doanNganh ? NoiDung.doanNganh(K.san_pham + ' ' + K.diem) : '';
    o.innerHTML = !String(K.san_pham || '').trim() ? ''
      : `🤖 Ngành máy tự nhận: <b>${id ? esc(tenNganhIcon(id)) : 'AI tự nhận khi viết'}</b> · <a href="#" data-nganh="doi">Đổi ngành</a>`;
  }
  /* ✻ / ✦ AI viết: tự dùng AI khách đã kết nối (chủ shop 19/11: "kịch bản phải tự kết nối chatgpt hoặc claude… giống như bên trợ lý AI edit"):
     Claude (đã đăng nhập / API key) → ChatGPT; có AI là luôn tự tìm video viral cùng sản phẩm trên mạng để học theo.
     Chưa kết nối AI → ✦ viết cùng AI trên web (chủ shop 19/11: "không cần dùng claude hoặc chatgpt vẫn lấy được kịch bản hay từ chatgpt, vì nó cho
     soạn kịch bản free"): app soạn sẵn lệnh, khách tự dán vào AI đang đăng nhập trên trình duyệt (Claude, ChatGPT, Gemini, Meta AI, Grok…) rồi dán câu trả lời
     về (app không tự điều khiển trang chat). Máy viết mẫu = nút phụ.
     Không hiện dòng báo AI nào sẽ viết (chủ shop 19/11: "bỏ đi chữ này đi, tự âm thầm làm đi") */
  async function aiDangCo() {
    try { if (dungApiKey(await api('/api/cai-dat'))) return 'claude'; } catch {}
    try { if (Date.now() - __claudeOk < 600e3 || (await hoiClaude()).loggedIn) return 'claude'; } catch {}
    if (BAT_GPT) try { if (gptSan(await ttGpt())) return 'chatgpt'; } catch {}
    return '';
  }
  function chonChip(k, v) {
    const box = document.querySelector(`#pgKb .mp-chips[data-k="${k}"]`), c = box && [...box.querySelectorAll('.mp-chip')].find(x => x.dataset.v === String(v)); if (!c) return;
    K[k] = c.dataset.v; box.querySelectorAll('.mp-chip').forEach(x => x.classList.toggle('on', x === c)); veTuy();
  }
  // 🧠 hồ sơ Trợ lý đã nhớ: dien = điền sẵn phiếu (máy chưa điền lần nào / vừa đổi shop); luôn có ô 📦 chọn lại sản phẩm đã lưu
  async function napHoSoKb(dien) {
    const h = await hoSoTL(); if (!h || h.ok === false || !$('#kb-tl')) return;
    if (dien && h.so_dieu) {
      const dat = (k, v, id) => { if (v && !String(K[k] || '').trim()) { K[k] = v; if ($(id)) $(id).value = v; } };
      dat('shop', h.ten_shop, '#kb-shop');   // ngành không điền theo hồ sơ: máy tự nhận theo từng sản phẩm
      if (h.kenh_chot && h.kenh_chot.kenh) { K.kenh = h.kenh_chot.kenh; $('#kb-kenh').value = K.kenh; dat('lien_he', h.kenh_chot.lien_he, '#kb-lh'); veLh(); }
      const xh = h.xung_ho && Object.entries(XH).find(([, v]) => v.xung === h.xung_ho.xung && v.goi === h.xung_ho.goi); if (xh) { K.xung = xh[0]; $('#kb-xung').value = K.xung; }
      const gu = h.gu || {};
      [['kieu', 'kieu_video'], ['tong', 'tong'], ['cach', 'cach_quay']].forEach(([k, o]) => { if (gu[o]) chonChip(k, gu[o]); });
      if (gu.ngon_ngu && NN[gu.ngon_ngu]) { K.nn = gu.ngon_ngu; $('#kb-nn').value = K.nn; }
      if (gu.thoi_luong != null) { const v = String(gu.thoi_luong); if (['0', '15', '30', '60'].includes(v)) chonChip('tl', v); else if (+v > 60) { K.phut = Math.min(10, Math.max(1, Math.round(+v / 30) / 2)); $('#kb-phut').value = K.phut; chonChip('tl', 'tuy'); } }
      luuK();
    }
    const s = $('#kb-sp-da'), ds = h.san_pham || [];
    s.hidden = !ds.length;
    s.innerHTML = `<option value="">📦 Sản phẩm đã lưu (${ds.length})</option>` + ds.map((p, i) => `<option value="${i}">${esc(p.ten)}${p.gia ? ' · ' + esc(p.gia) : ''}</option>`).join('');
    s.onchange = () => {
      const p = ds[+s.value]; s.value = ''; if (!p) return;
      const diem = [p.diem, p.khuyen_mai].filter(x => x && String(x).trim()).join('\n');
      [['san_pham', p.ten, '#kb-sp'], ['gia', p.gia, '#kb-gia'], ['gia_goc', p.gia_goc, '#kb-gia-goc'], ['diem', diem, '#kb-diem']].forEach(([k, v, id]) => { K[k] = v || ''; $(id).value = K[k]; });
      veGiam(); veNganhTu(); luuK(); toast('📦 Đã điền lại: ' + p.ten);
    };
    const tl = $('#kb-tl'); tl.hidden = !h.so_dieu;
    tl.innerHTML = `${typeof NAO_AI === 'string' ? NAO_AI : '🧠'} Trợ lý đã nhớ <b>${h.so_dieu}</b> điều về ${shopTL() === 'chung' ? 'shop của bạn' : '“' + esc(shopTL()) + '”'} (ngành, sản phẩm, khách hàng, gu video…) để điền sẵn lần sau. <a href="#" id="kb-tl-xem">Xem / sửa</a>`;
    $('#kb-tl-xem').onclick = e => { e.preventDefault(); moTroLy(shopTL()); };
  }
  // 🧠 mỗi lần viết kịch bản: Trợ lý nhớ hồ sơ shop + sản phẩm + khách + kênh chốt (ngay) và gu (chọn lặp lại mới thành thói quen)
  function hocHoSo(r) {
    const ten = (ds, v) => ((ds.find(x => String(x[0]) === String(v)) || [])[1] || String(v)).replace(/<[^>]+>/g, '');
    const kieu = (STYLE.kieu_video || []).find(x => x.id === K.kieu) || {}, tong = (STYLE.tong_cam_xuc || []).find(x => x.id === K.tong) || {};
    const nganh = K.nganh ? {id: K.nganh, ten: tenNganh(K.nganh)} : r && r.nganh_doan ? {id: r.nganh_doan.id, ten: r.nganh_doan.ten} : null;   // ngành máy tự nhận cũng nhớ
    hocTL('ho_so', {ten_shop: K.shop, nganh, san_pham: K.san_pham, gia: K.gia, gia_goc: K.gia_goc, diem: K.diem,
      kenh: K.kenh, ten_kenh: ten(KENH, K.kenh).replace(/^\S+\s/, ''), lien_he: ['hotline', 'zalo', 'website'].includes(K.kenh) ? K.lien_he : '', xung_ho: XH[K.xung],
      gu: {kieu_video: {v: K.kieu, ten: 'Kiểu video: ' + (kieu.ten || K.kieu)}, tong: {v: K.tong, ten: 'Tông: ' + (tong.ten || K.tong)},
        thoi_luong: {v: K.tl === 'tuy' ? String(Math.round(K.phut * 60)) : String(K.tl), ten: 'Độ dài: ' + (K.tl === 'tuy' ? String(K.phut).replace('.', ',') + ' phút' : +K.tl ? K.tl + ' giây' : 'tự động')},
        cach_quay: {v: K.cach, ten: 'Cách quay: ' + ten(CACH, K.cach).replace(/^\S+\s/, '')}, ngon_ngu: {v: K.nn, ten: 'Ngôn ngữ: ' + (NN[K.nn] || K.nn)}}});
  }
  // 🧠 kịch bản AI viết (Claude / ChatGPT, tiếng Việt) mà khách chép / lưu / đem đọc = shop duyệt: thành bài mẫu + câu chốt cho 🧠 Trợ Lý AI Edit (1 lần mỗi bản)
  function duyetKb(r) {
    if (!r || r._duyet || r.nguon === 'atd' || (r.ngon_ngu || 'vi') !== 'vi') return;
    r._duyet = true;
    hocTL('da_duyet', {nganh: K.nganh || (r.nganh_doan && r.nganh_doan.id) || '', san_pham: r._sp || '', gia: K.gia, tong: K.tong, kieu_video: K.kieu, loi_thoai: 'co', hook: ((r.hooks || [])[r._hook || 0] || {}).loi || '',
      loi_doc: r.loi_doc || '', cta: r.cta || '', caption: r.mo_ta || '', khach_doi: {}});
  }
  function veGiam() { const a = giaSoKb(K.gia), b = giaSoKb(K.gia_goc), g = $('#kb-giam'); if (g) g.textContent = a && b > a ? `-${Math.round((1 - a / b) * 100)}%` : ''; }
  function giaSoKb(v) {
    const t = String(v || '').toLowerCase().replace(/\s/g, ''); let m = t.match(/^(\d+)tr(\d)$/); if (m) return +m[1] * 1e6 + +m[2] * 1e5;
    m = t.match(/([\d.,]+)(k|nghìn|ngàn|tr|triệu|m)?/); if (!m) return 0;
    const n = m[2] ? parseFloat(m[1].replace(',', '.')) : parseInt(m[1].replace(/[.,]/g, ''), 10);
    return Math.round(n * (/^(k|nghìn|ngàn)$/.test(m[2] || '') ? 1e3 : /^(tr|triệu|m)$/.test(m[2] || '') ? 1e6 : 1)) || 0;
  }
  function veTuy() { const o = $('#kb-tuy'); if (!o) return; o.hidden = K.tl !== 'tuy'; $('#kb-phut-v').textContent = `${String(K.phut).replace('.', ',')} phút`; }
  function veLh() { const o = $('#kb-lh'); if (o) o.hidden = !['hotline', 'zalo', 'website'].includes(K.kenh); }
  function veLsKb() {
    const ls = docLS('atd-kb-ls', []), s = $('#kb-ls'); if (!s) return;
    s.hidden = !ls.length;
    s.innerHTML = `<option value="">🕘 Kịch bản đã viết (${ls.length})</option>` + ls.map((x, i) => `<option value="${i}">${new Date(x.t).toLocaleString('vi-VN', {hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit'})} · ${esc(String(x.r._sp || '').slice(0, 40))} · ${esc(NN[x.r.ngon_ngu || 'vi'] || '')}</option>`).join('');
  }
  // phiếu gửi máy chủ; ai: claude | chatgpt | atd | lenh (soạn lệnh cho AI miễn phí trên web) | dan (câu trả lời khách dán về)
  function thanKb(ai, cu) {
    const tl = K.tl === 'tuy' ? Math.round(K.phut * 60) : +K.tl || 0, tong = (STYLE.tong_cam_xuc || []).find(x => x.id === K.tong) || {};
    return {ai, ngon_ngu: K.nn, nganh: K.nganh, nganh_goc: K.nganh ? nganhGoc(K.nganh) : '', ten_nganh: K.nganh ? tenNganh(K.nganh) : '', san_pham: K.san_pham, gia: K.gia, gia_goc: K.gia_goc,
      diem_noi_bat: K.diem, shop: K.shop, kieu_video: K.kieu, tong: K.tong, ten_tong: tong.ten || '', thoi_luong: tl, cach_quay: K.cach,
      muc_tieu: K.muc, kenh: K.kenh, lien_he: K.lien_he, xung_ho: K.xung, tim_mang: ai !== 'atd', cu: cu || []};
  }
  /* 2 chế độ (chủ shop 19/11: "bấm viết kịch bản thì bảng cấu hình tắt đi, bảng kết quả ra hết khung đó… có nút trở lại"):
     phiếu + khung chờ / kết quả chiếm cả trang, nút ← Trở lại về phiếu. Đang viết mà trở lại thì khung bên phải vẫn giữ tiến độ */
  let dangViet = false;
  function cheDoKb(xem) {
    const l = $('#pgKb .kb-luoi'); if (!l) return;
    l.classList.toggle('xem', xem); $('#kb-tro-lai').hidden = !xem;
    if (!xem && !dangViet) veTrongKb();
    $('#pgKb').scrollTop = 0;
  }
  function veTrongKb() {
    const el = $('#kb-kq'); if (!el) return;
    el.onclick = null; el.oninput = null;
    el.innerHTML = `<div class="mp-trong kb-trong"><b>Bản thảo</b>
      <span>Điền thông tin video rồi chọn Viết kịch bản.</span>
      ${KQ ? `<button type="button" class="mp-btn" id="kb-xem-lai">📄 Xem lại kịch bản vừa viết · ${esc(String(KQ._sp || '').slice(0, 40))}</button>` : ''}</div>`;
    const b = $('#kb-xem-lai'); if (b) b.onclick = () => { cheDoKb(true); veKqKb(); };
  }
  // kịch bản về (AI / máy viết mẫu / dán từ web): hiện cả trang, lưu lịch sử, 🧠 nhớ hồ sơ + cập nhật ô 📦 sản phẩm đã lưu
  function xongKb(r) {
    r._sp = K.san_pham; r._kieu = ((STYLE.kieu_video || []).find(x => x.id === K.kieu) || {}).ten || ''; r._hook = 0; r._id = Date.now();
    KQ = r; cheDoKb(true); veKqKb();
    const ls = docLS('atd-kb-ls', []); ls.unshift({t: r._id, r}); ghiLS('atd-kb-ls', ls.slice(0, 8)); veLsKb();
    hocHoSo(r); setTimeout(() => napHoSoKb(false), 800);
  }
  // ✏️ sửa thẳng trên kịch bản (bấm vào chữ): ghi vào kịch bản đang xem + lịch sử; sửa lời cảnh thì lời đọc tính lại
  let henLuuKb = 0;
  const luuKb = r => { clearTimeout(henLuuKb); henLuuKb = setTimeout(() => { const ls = docLS('atd-kb-ls', []), x = ls.find(x => x.r && (x.r._id || x.t) === r._id); if (x) { x.r = r; ghiLS('atd-kb-ls', ls); } }, 500); };
  function suaKb(r, duong, v) {
    v = duong === 'mo_ta' ? String(v).replace(/ /g, ' ').trim() : String(v).replace(/\s+/g, ' ').trim();
    if (duong === 'hashtags') r.hashtags = v.split(/[\s,]+/).filter(Boolean).map(x => x[0] === '#' ? x : '#' + x);
    else { const k = duong.split('.'), cuoi = k.pop(), o = k.reduce((a, x) => a && a[x], r); if (o) o[cuoi] = v; }
    if (duong.startsWith('canh.')) r.loi_doc = r.canh.map(c => c.loi).filter(Boolean).join('\n');
    luuKb(r);
  }
  // ep: 'atd' = máy viết mẫu, 'web' = ✦ viết cùng AI trên web; trống = AI khách đã kết nối, chưa có thì AI trên web
  async function vietKb(cu, ep) {
    const msg = $('#kb-msg'); msg.textContent = '';
    if (!String(K.san_pham || '').trim()) { msg.textContent = '⚠ Điền tên sản phẩm / dịch vụ trước nhé.'; $('#kb-sp').focus(); return; }
    const nut = $('#kb-tao'), el = $('#kb-kq');
    let ai = ep;
    if (!ai) { nut.disabled = true; try { ai = await aiDangCo() || 'web'; } finally { nut.disabled = false; } }
    if (ai === 'atd' && K.nn !== 'vi') ai = 'web';   // máy viết mẫu chỉ có tiếng Việt
    cheDoKb(true);
    if (ai === 'web') return vietWeb(cu);
    const body = thanKb(ai, cu), tl = body.thoi_luong;
    nut.disabled = true; dangViet = true;
    const UOC = docLS('atd-kb-giay', {claude: 75, chatgpt: 55, atd: 2}), khoa = ai + (body.tim_mang ? '_tim' : '');   // thời gian thật lần trước (có tìm mạng tính riêng)
    try {
      const {r, giay} = await chayViec('/api/job/kich-ban', body, el, ai === 'atd' ? '🤖 Máy đang viết kịch bản mẫu' : '✦ AI ATD đang tìm video viral cùng sản phẩm rồi viết kịch bản',
        (UOC[khoa] || (UOC[ai] || 60) * (body.tim_mang ? 1.8 : 1)) * (tl > 120 ? 1.5 : 1));
      if (giay > 3 && tl <= 120) { UOC[khoa] = Math.round(giay); ghiLS('atd-kb-giay', UOC); }
      xongKb(r);
    } catch (e) {
      if (laHuy(e)) { el.innerHTML = '<div class="mp-trong">✕ Đã hủy.</div>'; return; }
      const p = baoLoi(el, 'Chưa viết được: ' + loiMoi(e) + ' '); nutSuaLoiAi(p, ai, String((e && e.message) || ''), () => vietKb(cu));
    } finally { nut.disabled = false; dangViet = false; }
  }
  /* ✦ Viết cùng AI trên web: ① chép lệnh + mở trang AI, khách tự dán + Enter ② khách chép câu trả lời, dán vào ô → máy chủ đọc JSON, chỗ thiếu bù bằng mẫu ATD.
     Lệnh soạn ở lib/kich-ban.mjs (ai 'lenh'): cùng lời nhắc với AI đã kết nối, luôn bắt tìm video viral cùng sản phẩm. Mở trang bằng nút (khách bấm), không tự mở.
     Dùng AI khách đang đăng nhập sẵn trên trình duyệt (chủ shop 19/11: "ưu tiên claude - chatgpt - gemini - meta ai, grok… chắc chắn trong các tài khoản đó
     sẽ có cái mà khách đăng nhập sẵn"). App không biết trình duyệt đang đăng nhập trang nào (trình duyệt giữ riêng) nên xếp đúng thứ tự chủ shop, AI khách bấm
     lần trước (localStorage atd-kb-web) lên đầu. [id, tên, trang, màu chấm] */
  const WEB_AI = [['claude', 'Claude', 'https://claude.ai/new', '#d97757'], ['chatgpt', 'ChatGPT', 'https://chatgpt.com/', '#10a37f'],
    ['gemini', 'Gemini', 'https://gemini.google.com/app', '#4285f4'], ['meta', 'Meta AI', 'https://www.meta.ai/', '#0866ff'], ['grok', 'Grok', 'https://grok.com/', '#e5e5e5'],
    ['copilot', 'Copilot', 'https://copilot.microsoft.com/', '#2bb3c0'], ['deepseek', 'DeepSeek', 'https://chat.deepseek.com/', '#4d6bfe']];
  const webTruoc = () => WEB_AI.find(a => a[0] === docChu('atd-kb-web', '')) || null;
  let webTen = (webTruoc() || [0, 'AI'])[1];
  // 🖥 AI có ứng dụng cài trên máy (chủ shop 19/11: "nếu có cài bản desktop rồi thì ưu tiên"): máy chủ app dò (server.mjs /api/ai-may-tinh), nhớ 5 phút.
  // Máy chủ cũ chưa có đường này thì coi như không có ứng dụng nào: chỉ còn trang web
  let mayNho = null;
  async function aiMayCo() {
    if (mayNho && Date.now() - mayNho.t < 300e3) return mayNho.co;
    let co = []; try { co = (await api('/api/ai-may-tinh')).co || []; } catch {}
    mayNho = {t: Date.now(), co}; return co;
  }
  async function vietWeb(cu) {
    const el = $('#kb-kq'), nut = $('#kb-tao');
    let lenh = '';
    nut.disabled = true; dangViet = true;
    const mayP = aiMayCo();
    try { lenh = (await chayViec('/api/job/kich-ban', thanKb('lenh', cu), el, '📝 Đang soạn yêu cầu viết kịch bản', 2)).r.lenh || ''; }
    catch (e) { if (laHuy(e)) el.innerHTML = '<div class="mp-trong">✕ Đã hủy.</div>'; else baoLoi(el, 'Chưa soạn được lệnh: ' + loiMoi(e)); return; }
    finally { nut.disabled = false; dangViet = false; }
    // ứng dụng trên máy đứng trước, rồi tới trang web, mỗi nhóm đúng thứ tự ưu tiên của chủ shop; AI khách bấm lần trước có viền màu + chữ "lần trước".
    // Không hiện lệnh đã soạn (không lộ cách ATD viết yêu cầu)
    const may = await mayP, truoc = webTruoc(), ds = [...WEB_AI.filter(a => may.includes(a[0])), ...WEB_AI.filter(a => !may.includes(a[0]))];
    el.innerHTML = `<div class="kb-web">
      <div class="kb-web-dau"><b>✦ Viết bằng AI của bạn</b><span class="hint">Dùng AI bạn đang có trên máy (ứng dụng hoặc trang web), không cần kết nối tài khoản, chỉ chép dán 2 lần. AI tự tìm video viral cùng sản phẩm để học theo.</span></div>
      <div class="kb-buoc"><i>1</i><div><p>Bấm vào AI bạn đang dùng: yêu cầu viết kịch bản được chép sẵn và AI đó mở ra. Bấm vào ô chat, dán (<b>Ctrl+V</b>) rồi <b>Enter</b>. Chưa dùng AI nào thì chọn Gemini, đăng nhập bằng Gmail là dùng được.</p>
        <div class="kb-web-nut">${ds.map(a => { const app = may.includes(a[0]); return `<button type="button" class="kb-web-ai${a === truoc ? ' on' : ''}" data-web="${a[0]}"${app ? ' data-app' : ''} style="--ai:${a[3]}" title="Chép yêu cầu + mở ${a[1]}${app ? ' (ứng dụng trên máy)' : ''}"><i></i>${app ? '🖥 ' : ''}${a[1]}${app ? '<small>ứng dụng</small>' : ''}${a === truoc ? '<small>lần trước</small>' : ''}</button>`; }).join('')}<button type="button" class="mp-chip" data-web-chep>📋 Chép lại yêu cầu</button></div></div></div>
      <div class="kb-buoc"><i>2</i><div><p>AI viết xong (khoảng 30–90 giây): bấm nút <b>Copy</b> dưới câu trả lời (hoặc ở góc khối chữ), quay lại đây dán vào ô:</p>
        <textarea id="kb-dan" rows="5" spellcheck="false" placeholder="Dán câu trả lời vào đây (Ctrl+V): kịch bản tự hiện ra"></textarea>
        <button type="button" class="mp-tao mp-tao-kb" id="kb-dan-hien">✨ Hiện kịch bản</button><div class="hint kb-dan-msg" id="kb-dan-msg"></div></div></div>
      <p class="hint kb-web-khac">Muốn AI tự viết, khỏi chép dán: <a href="#" data-noi="claude">✻ đăng nhập Claude</a>${BAT_GPT ? ' · <a href="#" data-noi="gpt">✦ kết nối ChatGPT</a>' : ''} (tài khoản của bạn)${K.nn === 'vi' ? ' · hoặc <a href="#" data-noi="atd">⚡ máy viết mẫu nhanh</a>' : ''}.</p></div>`;
    const dan = $('#kb-dan'), m = $('#kb-dan-msg'), hien = $('#kb-dan-hien');
    el.onclick = e => {
      const w = e.target.closest('[data-web]');
      if (w) {
        const a = WEB_AI.find(x => x[0] === w.dataset.web); if (!a) return;
        webTen = a[1]; ghiLS('atd-kb-web', a[0]); chep(lenh, `📋 Đã chép yêu cầu: dán (Ctrl+V) vào ${a[1]} rồi Enter`);
        if ('app' in w.dataset) postJson('/api/ai-may-tinh/mo?id=' + a[0], {}).catch(() => toast(`Chưa mở được ứng dụng ${a[1]}: mở ${a[1]} trên máy rồi dán yêu cầu vào`));
        else window.open(a[2], '_blank');   // mở trang ngay trong cú bấm (trình duyệt chặn cửa sổ mở sau await)
        return;
      }
      if (e.target.closest('[data-web-chep]')) return chep(lenh, '📋 Đã chép lại yêu cầu');
      const n = e.target.closest('[data-noi]'); if (!n) return; e.preventDefault();
      if (n.dataset.noi === 'atd') vietKb(cu, 'atd');
      else if (n.dataset.noi === 'gpt') moKetNoiGpt(() => { closeModal(); vietKb(cu); }, 'Viết kịch bản ✦', true);
      else lamSauDangNhap(() => vietKb(cu));
    };
    const docDan = async () => {
      const t = dan.value.trim(); m.textContent = '';
      if (!t) { m.textContent = `⚠ Dán câu trả lời của ${webTen} vào ô trên trước nhé.`; dan.focus(); return; }
      if (!/[{]/.test(t) || !/"canh"\s*:/.test(t)) { m.textContent = `⚠ Chưa thấy kịch bản trong chữ vừa dán: chép cả câu trả lời của ${webTen} (cả khối chữ có dấu { }) rồi dán lại. ${webTen} trả lời khác mẫu thì nhắn: "trả lời lại đúng 1 khối JSON".`; return; }
      hien.disabled = true; m.textContent = 'Đang đọc kịch bản…';
      try {
        const r = await runJob('/api/job/kich-ban', null, Object.assign(thanKb('dan', cu), {dan: t.slice(0, 60000)}), null);   // null: không gắn vào lượt của trình dựng
        r.ten_ai = webTen; xongKb(r);
      } catch (e) { if (dan.isConnected) { m.textContent = '⚠ ' + loiMoi(e); hien.disabled = false; } }
    };
    hien.onclick = docDan;
    dan.addEventListener('paste', () => setTimeout(() => { if (/"canh"\s*:/.test(dan.value)) docDan(); }, 60));   // dán đúng kịch bản là tự hiện
  }
  function vanBanKb(r) {
    const d = [`📝 KỊCH BẢN: ${r._sp || ''} · ${dai(r.tong)}${r._kieu ? ' · ' + r._kieu : ''} · ${NN[r.ngon_ngu || 'vi'] || ''}`];
    if (r.y_tuong) d.push('💡 ' + r.y_tuong);
    d.push('', '🎣 HOOK (3 giây đầu)');
    r.hooks.forEach((h, i) => d.push(`${i + 1}. [${h.kieu}] ${h.loi}${h.loi_vi ? ` (${h.loi_vi})` : ''}${h.chu ? ` | Chữ trên hình: ${h.chu}` : ''}`));
    d.push('', '🎬 KỊCH BẢN TỪNG CẢNH');
    r.canh.forEach(c => { d.push(`[${moc(c.tu)} – ${moc(c.den)}] ${c.ten}`); if (c.quay) d.push('   🎥 Quay: ' + c.quay); if (c.loi) d.push('   🗣 Lời: ' + c.loi); if (c.loi_vi) d.push(`      (${c.loi_vi})`); if (c.chu) d.push('   🔤 Chữ: ' + c.chu); if (c.am_thanh) d.push('   🔊 ' + c.am_thanh); });
    if (r.cta) d.push('', '📣 Kêu gọi: ' + r.cta);
    d.push('', '🏷 TIÊU ĐỀ'); r.tieu_de.forEach((t, i) => d.push(`${i + 1}. ${t}`));
    d.push('', '📄 MÔ TẢ', r.mo_ta || '', '', '#️⃣ HASHTAG', r.hashtags.join(' '));
    if (r.meo_quay && r.meo_quay.length) { d.push('', '🎥 MẸO QUAY'); r.meo_quay.forEach(m => d.push('- ' + m)); }
    if (r.nhac) d.push('', '🎵 Nhạc: ' + r.nhac);
    d.push('', '— Viết bằng Dinh Hung Luu · Kịch bản AI');
    return d.join('\n');
  }
  /* 📝 tab KỊCH BẢN ĐƠN GIẢN (chủ shop 19/11: "đơn giản thể hiện như mình hỏi ở khung chat gpt hay claude… có các chữ in đậm, to hơn, nhấn mạnh"):
     trang giấy trắng như 1 câu trả lời trong khung chat: tên kịch bản, thời lượng, từng CẢNH (quay gì in nghiêng, lời nói trong khung trích chữ to đậm,
     chữ chèn trên hình), kêu gọi, mẹo quay. data-sua như tab ĐẠO DIỄN: bấm chữ là sửa, 2 tab cùng 1 kịch bản */
  function veDonGian(r) {
    const gio = x => r.tong > 120 ? moc(x) : Math.round(x) + 's';
    return `<div class="kb-giay">
      ${r.y_tuong ? `<p class="kb-g-mo" data-sua="y_tuong">${esc(r.y_tuong)}</p>` : ''}
      <h3 class="kb-g-ten">KỊCH BẢN: “${esc(String(r.tieu_de[0] || r._sp || 'Video bán hàng').toUpperCase())}”</h3>
      <p class="kb-g-tt"><b>Thời lượng:</b> ${dai(r.tong)}${r._kieu ? ` · <b>Kiểu video:</b> ${esc(r._kieu)}` : ''}${r.nganh_doan ? ` · <b>Ngành:</b> ${esc(r.nganh_doan.ten)}` : ''} · <b>Cần:</b> 1 người + điện thoại</p><hr>
      ${r.canh.map((c, j) => `<div class="kb-g-canh"><h4>CẢNH ${j + 1}: ${esc(String(c.ten || '').toUpperCase())} · ${gio(c.tu)} đến ${gio(c.den)}</h4>
        ${c.quay ? `<p class="kb-g-quay" data-sua="canh.${j}.quay">${esc(c.quay)}</p>` : ''}
        ${c.loi ? `<p class="kb-g-noi">${j === 0 ? 'Bạn nói thẳng vào camera:' : j === r.canh.length - 1 ? 'Bạn nói, nhìn thẳng camera:' : 'Bạn nói:'}</p><blockquote data-sua="canh.${j}.loi">${esc(c.loi)}</blockquote>${c.loi_vi ? `<p class="kb-g-vi">${esc(c.loi_vi)}</p>` : ''}` : ''}
        ${c.chu ? `<p class="kb-g-chu">Chèn chữ to trên màn hình: <b data-sua="canh.${j}.chu">${esc(c.chu)}</b></p>` : ''}
        ${c.am_thanh ? `<p class="kb-g-am">🔊 <span data-sua="canh.${j}.am_thanh">${esc(c.am_thanh)}</span></p>` : ''}</div>`).join('')}
      ${r.cta ? `<hr><p class="kb-g-cta"><b>📣 Chốt cuối video:</b> <span data-sua="cta">${esc(r.cta)}</span></p>` : ''}
      ${r.meo_quay && r.meo_quay.length ? `<h3 class="kb-g-ten kb-g-meo">MẸO KHI QUAY ĐỂ VIDEO RA ĐƠN</h3><ul>${r.meo_quay.map((m, i) => `<li data-sua="meo_quay.${i}">${esc(m)}</li>`).join('')}</ul>` : ''}
      ${r.nhac ? `<p class="kb-g-tt"><b>🎵 Nhạc:</b> <span data-sua="nhac">${esc(r.nhac)}</span></p>` : ''}</div>`;
  }
  function veKqKb() {
    const r = KQ, el = $('#kb-kq'); if (!r || !el) return;
    // không ghi tên AI nào viết (chủ shop 19/11: "nói chung cách nào đừng để khách biết lộ ra là mình nhờ AI khác để làm kịch bản")
    const ai = r.nguon === 'atd' ? '⚡ Mẫu nhanh' : '✦ AI ATD', hk = r._hook || 0, tab = docChu('atd-kb-tab', 'dao');
    /* chia khu (chủ shop 19/11: "sắp xếp các khu lại cho dễ hiểu, khu tiêu đề riêng, các hook 1.2.3 1 khu, kịch bản quay chữ to lên"):
       đầu trang · khu 3 hook · bên trái kịch bản quay · bên phải tiêu đề / mô tả / hashtag, mẹo quay. data-sua = bấm vào là sửa (suaKb).
       Danh sách video viral AI đã học (r.tham_khao) không hiện (chủ shop: "bỏ phần này"): AI vẫn tự tìm để học */
    el.innerHTML = `<div class="kb-kq-dau"><div><b>✓ Kịch bản ${dai(r.tong)}${r._sp ? ' · ' + esc(String(r._sp).slice(0, 60)) : ''}</b><span class="hint">${esc(r._kieu || '')}${r._kieu ? ' · ' : ''}${r.nganh_doan ? esc(r.nganh_doan.icon + ' ' + r.nganh_doan.ten) + ' · ' : ''}${NN[r.ngon_ngu || 'vi']} · ${ai} · ✏️ bấm vào chữ để sửa</span></div>
      <div class="kb-kq-nut"><button type="button" class="mp-chip" data-a="chep">📋 Chép tất cả</button><button type="button" class="mp-chip" data-a="luu">💾 Lưu .txt</button><button type="button" class="mp-chip" data-a="lai" title="Viết bản mới, hook khác hẳn">🔄 Viết lại</button></div></div>
      ${r.nguon === 'atd' ? `<div class="mp-canh-bao kb-noi-ai">🤖 Bản này máy viết theo mẫu. Muốn kịch bản hay hơn, AI tự tìm video viral cùng sản phẩm để học theo: viết bằng AI bạn đang dùng (chỉ chép dán, không cần kết nối tài khoản), hoặc kết nối tài khoản AI của bạn để AI tự viết.
        <span><button type="button" class="btn-gpt" data-a="web">✦ Viết bằng AI của bạn</button><button type="button" class="mp-btn" data-a="noi-claude">✻ Đăng nhập Claude</button>${BAT_GPT ? '<button type="button" class="mp-btn" data-a="noi-gpt">✦ Kết nối ChatGPT</button>' : ''}</span></div>` : ''}
      ${r.canh_bao ? `<div class="mp-canh-bao">⚠ ${esc(r.canh_bao)}</div>` : ''}${r.y_tuong ? `<p class="kb-y">💡 <span data-sua="y_tuong">${esc(r.y_tuong)}</span></p>` : ''}
      <section class="kb-khu"><h4 class="kb-h">🎣 Hook mở đầu <span class="hint">chọn 1 trong 3 · giữ chân 3 giây đầu</span></h4>
        <div class="kb-hooks">${r.hooks.map((h, i) => `<div class="kb-hook${i === hk ? ' on' : ''}" data-hook="${i}"${i === hk ? '' : ' title="Bấm để dùng hook này"'}><div class="kb-hook-dau"><span><b class="kb-so">Hook ${i + 1}</b><span class="kb-nhan">${esc(h.kieu)}</span></span><span>
          <button type="button" class="mp-chip" data-chep-hook="${i}" title="Chép câu hook">📋</button>${i === hk ? '<span class="kb-dang-dung">✓ Đang dùng</span>' : ''}</span></div>
          <p class="kb-hook-loi">“<span data-sua="hooks.${i}.loi">${esc(h.loi)}</span>”</p>${h.loi_vi ? `<p class="kb-vi">${esc(h.loi_vi)}</p>` : ''}${h.chu ? `<p class="kb-phu">🔤 Chữ trên hình: <b data-sua="hooks.${i}.chu">${esc(h.chu)}</b></p>` : ''}${h.canh ? `<p class="kb-phu">🎥 <span data-sua="hooks.${i}.canh">${esc(h.canh)}</span></p>` : ''}</div>`).join('')}</div></section>
      <div class="kb-hai-cot">
        <section class="kb-khu kb-khu-quay"><div class="kb-tab-dau"><div class="kb-tabs">
            <button type="button" class="${tab === 'don' ? '' : 'on'}" data-tab="dao"><b>🎬 DÀNH CHO ĐẠO DIỄN</b><small>chuẩn từng khung hình, góc máy, âm thanh</small></button>
            <button type="button" class="${tab === 'don' ? 'on' : ''}" data-tab="don"><b>📝 KỊCH BẢN ĐƠN GIẢN</b><small>đọc 1 lần là cầm máy quay được ngay</small></button></div>
          <span class="hint">${r.canh.length} cảnh${tab === 'don' ? '' : ' · 🎥 quay gì · 🗣 nói gì · 🔤 chữ gì'}</span></div>
          ${tab === 'don' ? veDonGian(r) : `<div class="kb-canhs">${r.canh.map((c, j) => `<div class="kb-canh"><div class="kb-moc"><b>${moc(c.tu)}–${moc(c.den)}</b><small>${esc(c.ten)}</small></div><div class="kb-canh-than">
            ${c.quay ? `<p><span>🎥</span><span data-sua="canh.${j}.quay">${esc(c.quay)}</span></p>` : ''}${c.loi ? `<p class="kb-loi"><span>🗣</span><span data-sua="canh.${j}.loi">${esc(c.loi)}</span></p>` : ''}${c.loi_vi ? `<p class="kb-vi"><span></span><span>${esc(c.loi_vi)}</span></p>` : ''}
            ${c.chu ? `<p><span>🔤</span><span data-sua="canh.${j}.chu">${esc(c.chu)}</span></p>` : ''}${c.am_thanh ? `<p class="kb-phu"><span>🔊</span><span data-sua="canh.${j}.am_thanh">${esc(c.am_thanh)}</span></p>` : ''}</div></div>`).join('')}</div>
          ${r.cta ? `<p class="kb-cta">📣 <span data-sua="cta">${esc(r.cta)}</span></p>` : ''}`}</section>
        <div class="kb-cot-phai">
          <section class="kb-khu"><h4 class="kb-h">🏷 Tiêu đề · mô tả · hashtag <span class="hint">bấm 📋 là chép</span></h4>
            <div class="kb-dang">${r.tieu_de.map((t, i) => `<div class="kb-dong"><span class="kb-nhan">Tiêu đề ${i + 1}</span><p data-sua="tieu_de.${i}">${esc(t)}</p><button type="button" class="mp-chip" data-chep="td${i}">📋</button></div>`).join('')}
              <div class="kb-dong"><span class="kb-nhan">Mô tả</span><p class="kb-mota" data-sua="mo_ta">${esc(r.mo_ta || '')}</p><button type="button" class="mp-chip" data-chep="mt">📋</button></div>
              <div class="kb-dong"><span class="kb-nhan">Hashtag</span><p class="kb-tags" data-sua="hashtags">${r.hashtags.map(h => `<i>${esc(h)}</i>`).join(' ')}</p><button type="button" class="mp-chip" data-chep="ht">📋</button></div>
              <button type="button" class="mp-btn kb-chep-dang" data-chep="dang">📋 Chép tiêu đề 1 + mô tả + hashtag (dán đăng luôn)</button></div></section>
          ${r.meo_quay && r.meo_quay.length || r.nhac ? `<section class="kb-khu"><h4 class="kb-h">🎥 Mẹo quay</h4>${r.meo_quay && r.meo_quay.length ? `<ul class="kb-meo">${r.meo_quay.map((m, i) => `<li data-sua="meo_quay.${i}">${esc(m)}</li>`).join('')}</ul>` : ''}
            ${r.nhac ? `<p class="kb-phu kb-nhac">🎵 <span data-sua="nhac">${esc(r.nhac)}</span></p>` : ''}</section>` : ''}
        </div>
      </div>
      ${r._ai ? dongTienGpt(r._ai) : ''}
      <div class="kb-sau"><button type="button" class="mp-tao mp-tao-gd" data-a="doc">🎙 Đọc lời thoại bằng Giọng đọc AI</button>
        <button type="button" class="mp-btn" data-a="dung">🎬 Quay xong? Để AI dựng video</button></div>`;
    // hook chưa dùng: bấm cả ô là dùng (chủ shop 19/11: "nhấp vào bảng là chuyển luôn, không cần bấm chữ dùng"), nên chỉ ô đang dùng mới sửa chữ được
    el.querySelectorAll('[data-sua]').forEach(x => { if (x.closest('.kb-hook:not(.on)')) return; x.contentEditable = 'plaintext-only'; x.spellcheck = false; });
    el.oninput = e => { const s = e.target.closest && e.target.closest('[data-sua]'); if (s) suaKb(r, s.dataset.sua, s.innerText); };
    el.onclick = e => {
      const hc = e.target.closest('.kb-hook:not(.on)');
      if (hc && !e.target.closest('button')) {
        const i = +hc.dataset.hook, h = r.hooks[i], c0 = r.canh[0]; r._hook = i;
        if (c0) { c0.loi = h.loi; c0.chu = h.chu || c0.chu; if (h.canh) c0.quay = h.canh; if (h.loi_vi) c0.loi_vi = h.loi_vi; else delete c0.loi_vi; }
        r.loi_doc = r.canh.map(c => c.loi).filter(Boolean).join('\n'); luuKb(r); veKqKb(); toast(`✓ Đang dùng Hook ${i + 1}: đã thay cảnh mở đầu`); return;
      }
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tab) { ghiLS('atd-kb-tab', b.dataset.tab); return veKqKb(); }
      if (b.dataset.chepHook != null) return chep(r.hooks[+b.dataset.chepHook].loi, '📋 Đã chép hook');
      const c = b.dataset.chep;
      if (c) return chep(c === 'mt' ? r.mo_ta : c === 'ht' ? r.hashtags.join(' ') : c === 'dang' ? `${r.tieu_de[0] || ''}\n\n${r.mo_ta || ''}\n\n${r.hashtags.join(' ')}` : r.tieu_de[+c.slice(2)]);
      const a = b.dataset.a;
      if (a === 'chep' || a === 'luu' || a === 'doc') duyetKb(r);
      if (a === 'chep') chep(vanBanKb(r), '📋 Đã chép cả kịch bản');
      if (a === 'luu') postJson('/api/cong-cu/luu', {txt: vanBanKb(r), ten: 'Kịch bản - ' + String(r._sp || 'video').slice(0, 50)}).then(x => toast(`💾 Đã lưu ${x.ds[0]} vào thư mục xuất`), er => toast('Chưa lưu được: ' + loiMoi(er)));
      if (a === 'lai') vietKb(r.hooks.map(h => h.loi), r.nguon === 'atd' || r.nguon === 'web' ? r.nguon : undefined);   // viết lại cùng cách vừa dùng
      if (a === 'web') vietKb(null, 'web');
      if (a === 'noi-claude') lamSauDangNhap(() => vietKb());
      if (a === 'noi-gpt') moKetNoiGpt(() => { closeModal(); vietKb(); }, 'Viết kịch bản ✦', true);
      if (a === 'doc') docGd(r.loi_doc || r.canh.map(x => x.loi).filter(Boolean).join('\n'), r.ngon_ngu, true);
      if (a === 'dung') { const x = CHE_DO.find(m => m.id === 'claude'); if (x) x.mo(); }
    };
  }

  // ======================= giao diện (lớp mp- / gd- / kb- riêng, không đụng CSS chung) =======================
  const css = document.createElement('style'); css.id = 'mp-css';
  css.textContent = `
.hside .mp-nhom{margin-top:12px;padding-top:12px;border-top:1px solid var(--line);display:flex;flex-direction:column;gap:9px}
.hside .mp-nhom-nhan{font-size:10.5px;font-weight:800;letter-spacing:1.6px;padding:0 6px;background:linear-gradient(90deg,#fff0b8,#e8c25e 60%,#c99a35);-webkit-background-clip:text;background-clip:text;color:transparent}
.home .hside button.mp-nut{display:flex;align-items:flex-start;gap:10px;padding:11px 11px 12px;border-radius:12px;color:#fff;border:0;text-align:left;
  box-shadow:0 4px 0 var(--edge),0 8px 18px rgba(0,0,0,.45);transition:transform .08s ease,filter .15s,box-shadow .08s ease}
.home .hside button.mp-nut.mp-gd,.home .hside button.mp-nut.mp-gd:hover{--edge:#312e81;background:linear-gradient(180deg,rgba(255,255,255,.2),rgba(255,255,255,0) 55%),linear-gradient(135deg,#06b6d4,#6366f1)}
.home .hside button.mp-nut.mp-kb,.home .hside button.mp-nut.mp-kb:hover{--edge:#9a3412;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0) 55%),linear-gradient(135deg,#fbbf24,#f97316)}
.home .hside button.mp-nut:hover{filter:brightness(1.1);transform:translateY(-1px);color:#fff}
.home .hside button.mp-nut:active{transform:translateY(3px);box-shadow:0 1px 0 var(--edge),0 3px 6px rgba(0,0,0,.4)}
.home .hside button.mp-nut.on{box-shadow:0 4px 0 var(--edge),0 0 0 2px #fff,0 8px 18px rgba(0,0,0,.45);color:#fff}
.hside .mp-ic{font-size:22px;line-height:1.1;filter:drop-shadow(0 1px 1px rgba(0,0,0,.35))}
.hside .mp-chu{display:flex;flex-direction:column;gap:3px;min-width:0}
.hside .mp-chu b{font-size:14.5px;line-height:1.2;text-shadow:0 1px 2px rgba(0,0,0,.25)}
.hside .mp-chu small{font-size:11px;line-height:1.35;color:rgba(255,255,255,.92);white-space:normal}
#bq .bqc{position:relative}
#bq .bq-dong{position:absolute;top:10px;right:10px;width:32px;height:32px;padding:0;border-radius:50%;background:var(--panel2);border:1px solid var(--line);font-size:15px;color:var(--text)}
#bq .bq-dong:hover{border-color:var(--accent)}
#bq .bq-mien{margin:12px 0 0;padding:8px 10px;border-radius:9px;background:rgba(74,222,128,.1);border:1px solid rgba(74,222,128,.35);color:#bbf7d0;font-size:12.5px;line-height:1.45;text-align:left}
.kb-tl{font-size:12.5px;line-height:1.5;margin:0 0 12px;padding:8px 10px;border-radius:9px;background:rgba(61,220,132,.08);border:1px solid rgba(61,220,132,.3);color:#c7f9dc}
.kb-tl[hidden]{display:none}.kb-tl a{color:#3ddc84}
.kb-sp-hang{display:flex;gap:6px}.kb-sp-hang input{flex:1;min-width:0}.kb-sp-hang select{width:auto;max-width:46%}.kb-sp-hang select[hidden]{display:none}
.mp-trang[hidden]{display:none!important}
.mp-trang{padding:22px 28px 40px}
.mp-trang .kb-kq,.mp-trang .gd-kq,.mp-trang .gd-ls-chu,.mp-trang .kb-canh,.mp-trang .kb-hook{user-select:text}
.mp-dau{display:flex;align-items:flex-start;gap:16px;margin-bottom:16px}
.mp-dau-chu{flex:1;min-width:0}
.mp-dau h2{margin:0 0 5px;font-size:24px;display:flex;align-items:center;gap:10px}
.mp-dau .hint{margin:0;max-width:880px;font-size:13.5px;line-height:1.5}
.mp-luoi{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(400px,1fr);gap:18px;align-items:start}
.mp-luoi.kb-luoi{grid-template-columns:minmax(340px,1fr) minmax(0,1.45fr)}
@media (max-width:1150px){.mp-luoi,.mp-luoi.kb-luoi{grid-template-columns:minmax(0,1fr)}}
.mp-cot{display:flex;flex-direction:column;gap:16px;min-width:0}
.mp-the{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px}
.mp-o{margin-bottom:14px}
.mp-o label,.mp-nhan-o{display:flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:#cfcfcf;margin-bottom:6px}
.mp-o label .hint{font-weight:400}
.mp-bat{color:#f87171;font-style:normal}
.mp-chips{display:flex;flex-wrap:wrap;gap:6px}
.mp-trang button.mp-chip{background:var(--panel2);border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:12.5px;color:var(--text);white-space:nowrap}
.mp-trang button.mp-chip:hover:not(:disabled){border-color:var(--accent)}
.mp-trang button.mp-chip.on{background:rgba(31,209,219,.15);border-color:var(--accent);color:#fff;font-weight:700}
.mp-trang .mp-btn,.mp-bang .mp-btn{background:linear-gradient(180deg,#3d3d3d,#2c2c2c);border:1px solid #4d4d4d;border-radius:9px;padding:8px 13px;font-weight:600;color:var(--text)}
.mp-trang .mp-btn:hover:not(:disabled),.mp-bang .mp-btn:hover{filter:brightness(1.18)}
.mp-trang .mp-btn-chinh{background:linear-gradient(180deg,#22c55e,#16a34a);border-color:#15803d;color:#fff}
.mp-btn-vang{--edge:#a16207;border:0;border-radius:10px;padding:10px 16px;font-weight:800;color:#2b2000;background:linear-gradient(180deg,rgba(255,255,255,.4),rgba(255,255,255,0) 55%),#ffd23f;box-shadow:0 3px 0 var(--edge),0 6px 12px rgba(0,0,0,.35)}
.mp-btn-vang:hover{filter:brightness(1.07)}
.mp-btn-tim{--edge:#831843;border:0;border-radius:11px;padding:11px 16px;font-weight:800;color:#fff;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0) 55%),linear-gradient(135deg,#ec4899,#8b5cf6);box-shadow:0 4px 0 var(--edge),0 8px 16px rgba(0,0,0,.4)}
.mp-btn-tim:hover{filter:brightness(1.1)}
.mp-tao{--edge:#312e81;width:100%;border:0;border-radius:12px;padding:13px 16px;font-size:16px;font-weight:800;color:#fff;margin-top:4px;box-shadow:0 4px 0 var(--edge),0 10px 20px rgba(0,0,0,.4);transition:transform .07s,box-shadow .07s,filter .15s}
.mp-tao-gd{background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0) 55%),linear-gradient(135deg,#06b6d4,#6366f1)}
.mp-tao-kb{--edge:#9a3412;background:linear-gradient(180deg,rgba(255,255,255,.24),rgba(255,255,255,0) 55%),linear-gradient(135deg,#fbbf24,#f97316);color:#1f1300}
.mp-tao:hover:not(:disabled){filter:brightness(1.08)}
.mp-tao:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 var(--edge),0 3px 6px rgba(0,0,0,.4)}
.mp-trang .mp-huy{margin-top:8px;background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:5px 12px;font-size:12.5px}
.mp-khoa{font-style:normal;font-size:11px;font-weight:700;color:#2b2000;background:#ffd23f;border-radius:999px;padding:1px 7px;margin-left:4px}
.mp-trong{color:var(--muted);font-size:13px;line-height:1.55;padding:18px 6px;text-align:center}
.mp-loi{color:#fca5a5;font-size:13px;line-height:1.5;padding:4px 0}
.mp-loi button,.hint button.mp-btn{margin:6px 6px 0 0}
.mp-canh-bao{background:#3a2a12;border:1px solid #6b4d1f;border-radius:9px;padding:8px 11px;font-size:12.5px;margin-bottom:10px;color:#fde68a}
.mp-nang b{display:block;font-size:14.5px;margin-bottom:4px}.mp-nang .hint{font-size:12.5px;line-height:1.5;margin:0 0 10px}.mp-nang .mp-gia{display:inline;color:var(--gold)}
.mp-bang[hidden]{display:none}
body.ban-mien-phi .hstart > button > b::before{content:'🔒 ';font-size:.9em}
.gd-cc{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;margin-bottom:10px}
.gd-nhom{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.gd-nhom.gd-phai{margin-left:auto}
.gd-dich select{width:auto;max-width:150px;padding:5px 6px;font-size:12.5px}
#gd-text{min-height:270px;font-size:15px;line-height:1.65;padding:12px 14px;border-radius:10px;background:#1a1a1a}
.gd-dem{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:8px;font-size:12px;color:var(--muted)}
.gd-chk{display:flex;align-items:center;gap:7px;font-size:12.5px;color:#cfcfcf;cursor:pointer;font-weight:400!important}.gd-chk input{width:auto}.gd-chk[hidden]{display:none}
.gd-giong{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:7px;max-height:330px;overflow:auto;padding:2px 4px 2px 0;margin-top:8px}
.gd-g{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:10px;background:var(--panel2);border:1px solid var(--line);cursor:pointer;min-width:0}
.gd-g:hover{border-color:#555}.gd-g.on{border-color:var(--accent);background:rgba(31,209,219,.1);box-shadow:0 0 0 1px var(--accent) inset}
.gd-g.chua{opacity:.85}
.gd-av{flex:0 0 28px;height:28px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:13px;color:#fff}
.gd-av.nu{background:linear-gradient(135deg,#f472b6,#a855f7)}.gd-av.nam{background:linear-gradient(135deg,#38bdf8,#2563eb)}.gd-av.toi{background:linear-gradient(135deg,#fbbf24,#f97316)}
.gd-g-chu{flex:1;min-width:0;display:flex;flex-direction:column}.gd-g-chu b{font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gd-g-chu b i{font-style:normal;font-size:11px}
.gd-g-chu small{font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mp-trang button.gd-nghe{flex:0 0 27px;height:27px;border-radius:50%;padding:0;background:#333;border:1px solid #4a4a4a;font-size:11px}
.mp-trang button.gd-nghe.dang{background:var(--accent);color:#06262a;border-color:var(--accent)}
.mp-trang button.gd-tai{flex:0 0 auto;padding:4px 8px;border-radius:8px;font-size:11.5px;font-weight:700;background:#1e3a8a;border:1px solid #3b82f6;color:#fff}
.gd-truot input{margin:0}.gd-truot label b{margin-left:auto;color:var(--accent);font-weight:800}
.gd-hang{display:flex;gap:6px}.gd-hang select{flex:1}
#gd-an-o{margin-top:10px}#gd-an-o[hidden]{display:none}
.gd-msg{min-height:16px;margin-top:8px;line-height:1.5}
.gd-kq-dau{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:10px}.gd-kq-dau b{font-size:15px;color:#4ade80}
.gd-kq audio{width:100%;margin-bottom:10px}
.gd-kq-nut{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:6px}
.gd-ls-r{display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid var(--line)}.gd-ls-r:first-child{border-top:0}
.gd-ls-chu{flex:1;min-width:0;display:flex;flex-direction:column}.gd-ls-chu b{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gd-ls-chu small{font-size:11px;color:var(--muted)}
.gl-thu{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:12px 0 4px}
.kb-ls{width:auto;max-width:330px;flex:0 0 auto}
.kb-hai{display:grid;grid-template-columns:1fr 1fr;gap:12px}.kb-hai > div{min-width:0}
.kb-giam{font-style:normal;color:#4ade80;font-weight:800;margin-left:auto}
.kb-tuy{display:flex;align-items:center;gap:12px;margin-top:10px}.kb-tuy[hidden]{display:none}.kb-tuy b{flex:0 0 auto;color:var(--accent);min-width:64px}
.kb-them{margin:0 0 14px}.kb-them summary{cursor:pointer;font-size:12.5px;font-weight:700;color:#cfcfcf;margin-bottom:6px}
.kb-ai{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
.mp-trang button.kb-ai-o{display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:10px 11px;border-radius:11px;background:var(--panel2);border:1px solid var(--line);text-align:left;white-space:normal}
.mp-trang button.kb-ai-o b{font-size:14px}.mp-trang button.kb-ai-o small{font-size:11px;color:var(--muted);line-height:1.35}
.mp-trang button.kb-ai-o.on{border-color:#f59e0b;background:rgba(245,158,11,.13);box-shadow:0 0 0 1px #f59e0b inset}
.mp-trang button.kb-ai-claude.on{border-color:#d97757;background:rgba(217,119,87,.14);box-shadow:0 0 0 1px #d97757 inset}
.mp-trang button.kb-ai-chatgpt.on{border-color:#9ca3af;background:rgba(156,163,175,.14);box-shadow:0 0 0 1px #9ca3af inset}
.mp-trang button.kb-ai-o.mo{opacity:.45}
.kb-nganh-tu{margin-top:6px;font-size:12px;color:var(--muted)}.kb-nganh-tu b{color:#e5e5e5}.kb-nganh-tu a{color:var(--accent)}
.kb-nganh-o{margin-top:6px}.kb-nganh-o[hidden]{display:none}
.kb-ai-tt{margin:4px 0 10px;padding:9px 11px;border-radius:9px;background:rgba(217,119,87,.08);border:1px solid rgba(217,119,87,.3);font-size:12.5px;line-height:1.5;color:#f5d0c5}
.kb-ai-tt a{color:#fbbf24}
.kb-noi-ai{display:flex;flex-direction:column;gap:8px}.kb-noi-ai span{display:flex;gap:8px;flex-wrap:wrap}.kb-noi-ai .btn-gpt{border-radius:9px}
.kb-ai-tt.web{background:rgba(74,222,128,.08);border-color:rgba(74,222,128,.35);color:#d1fae5}.kb-ai-tt.web a{color:#4ade80}
.kb-web-dau{display:flex;flex-direction:column;gap:3px;margin-bottom:14px}.kb-web-dau b{font-size:16px;color:#4ade80}.kb-web-dau .hint{font-size:12.5px;line-height:1.5}
.kb-buoc{display:grid;grid-template-columns:28px minmax(0,1fr);gap:10px;margin-bottom:16px}
.kb-buoc > i{font-style:normal;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:13px;font-weight:800;background:#4ade80;color:#052e16}
.kb-buoc p{margin:3px 0 9px;font-size:13px;line-height:1.55}
.kb-web-nut{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.kb-web-nut .btn-gpt{border-radius:10px;padding:10px 16px!important;font-size:14px}
/* 2 tab kịch bản quay: 🎬 DÀNH CHO ĐẠO DIỄN / 📝 KỊCH BẢN ĐƠN GIẢN (chủ shop 19/11: "viết sao cho hay hay ngầu ngầu"): chữ in hoa giãn, tab đang mở ánh vàng */
.kb-tab-dau{display:flex;align-items:center;justify-content:space-between;gap:10px 14px;flex-wrap:wrap;margin-bottom:12px}
.kb-tabs{display:inline-flex;gap:4px;padding:4px;border-radius:13px;background:#0d0d0d;border:1px solid #3a2f12;box-shadow:inset 0 1px 0 rgba(255,220,130,.06)}
.kb-khu .kb-tabs button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:8px 16px!important;border-radius:10px;border:1px solid transparent;background:transparent;
  color:#a8a29e;cursor:pointer;text-align:left;transition:background .15s,color .15s}
.kb-khu .kb-tabs button b{font:800 12.5px/1.2 Montserrat,'Be Vietnam Pro',sans-serif;letter-spacing:.12em}
.kb-khu .kb-tabs button small{font-size:11px;font-weight:600;opacity:.8}
.kb-khu .kb-tabs button:hover{color:#f5e6c8;background:#1a1610}
.kb-khu .kb-tabs button.on{background:linear-gradient(180deg,#fbe49a,#e0b04a 55%,#b8862e);color:#1d1404;border-color:#f7d774;box-shadow:0 4px 14px rgba(224,176,74,.28)}
/* 📝 KỊCH BẢN ĐƠN GIẢN: giấy trắng như câu trả lời trong khung chat, chữ đậm to ở chỗ cần nhấn */
.kb-giay{background:#fff;color:#1f2328;border-radius:14px;padding:22px 26px;font-size:15px;line-height:1.65;box-shadow:0 10px 28px rgba(0,0,0,.4)}
.kb-giay hr{border:0;border-top:1px solid #e5e7eb;margin:14px 0}
.kb-giay p{margin:0 0 6px}.kb-giay b{color:#0f172a}
.kb-g-mo{font-size:15.5px}
.kb-g-ten{margin:4px 0 8px;font-size:20px;font-weight:900;line-height:1.3;color:#0f172a;letter-spacing:.01em}
.kb-g-tt{font-size:14.5px;color:#334155}
.kb-g-canh{margin:18px 0 6px}.kb-g-canh h4{margin:0 0 6px;font-size:16.5px;font-weight:900;color:#0f172a}
.kb-g-quay{font-style:italic;color:#374151}
.kb-g-noi{font-weight:800;color:#0f172a;margin-top:8px!important}
.kb-giay blockquote{margin:0 0 10px;padding:8px 16px;border-left:4px solid #e0a82e;background:#fff8e6;border-radius:0 10px 10px 0;font-size:17px;font-weight:800;line-height:1.55;color:#111827}
.kb-giay blockquote::before{content:'“'}.kb-giay blockquote::after{content:'”'}
.kb-g-chu{font-style:italic;color:#374151}.kb-g-chu b{font-style:normal;font-weight:900;color:#b91c1c;letter-spacing:.02em}
.kb-g-am{font-size:13px;color:#6b7280}.kb-g-vi{margin-top:-6px!important;font-size:13px;color:#6b7280;font-style:italic}
.kb-g-cta{font-size:16px}.kb-g-meo{margin-top:18px}
.kb-giay ul{margin:4px 0 10px;padding-left:22px}.kb-giay li{margin:5px 0}
.kb-giay [data-sua]:focus{outline:2px solid #93c5fd;outline-offset:2px;border-radius:4px}
/* nút từng AI trên web: chấm màu hãng, AI khách bấm lần trước đứng đầu có viền màu đó */
.kb-web-nut .kb-web-ai{display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border-radius:10px;border:1px solid #3a3a3a;background:linear-gradient(180deg,#262626,#1a1a1a);
  color:#f2f2f2;font-weight:800;font-size:13.5px;cursor:pointer;box-shadow:0 2px 0 #0d0d0d}
.kb-web-nut .kb-web-ai i{width:9px;height:9px;border-radius:50%;background:var(--ai);box-shadow:0 0 8px var(--ai)}
.kb-web-nut .kb-web-ai:hover{border-color:var(--ai);filter:brightness(1.12)}
.kb-web-nut .kb-web-ai.on{border-color:var(--ai);box-shadow:0 0 0 1px var(--ai),0 2px 0 #0d0d0d}
.kb-web-nut .kb-web-ai small{font-size:10.5px;font-weight:700;color:#9ca3af}
.kb-lenh{margin-top:9px}.kb-lenh summary{cursor:pointer;font-size:12px;color:var(--muted)}
.kb-lenh pre{white-space:pre-wrap;word-break:break-word;max-height:220px;overflow:auto;font-family:inherit;font-size:11.5px;line-height:1.5;background:#161616;border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:6px 0 0;user-select:text}
#kb-dan{width:100%;min-height:110px;font-size:12.5px;line-height:1.5;margin-bottom:6px}
.kb-dan-msg{min-height:16px;margin-top:6px;line-height:1.5}
.kb-web-khac{font-size:12.5px;line-height:1.6;margin:2px 0 0;padding-top:10px;border-top:1px solid var(--line)}.kb-web-khac a{color:var(--accent)}
.mp-dung{display:flex;gap:10px;flex-wrap:wrap}.mp-dung button{border-radius:10px;padding:9px 16px!important}
/* 🏛 bảng "Dinh Hung Luu làm được gì" (trang chủ, chưa có dự án): nền đen ánh vàng, tiêu đề chữ có chân vàng kim, dải con số, 9 việc AI làm được 3 cột
   (chữ trơn không viền ô, con trỏ thường: chỉ giới thiệu, không phải nút bấm).
   Bảng hiện thì ẩn dải "Đăng ký thành viên" phía trên (trùng nút), cho đỡ rối */
body.co-gioi-thieu #pgDuAn .mp-bang{display:none!important}
  background:radial-gradient(90% 70% at 50% 0%,rgba(255,210,63,.11),transparent 60%),radial-gradient(80% 70% at 100% 100%,rgba(31,58,115,.3),transparent 60%),linear-gradient(180deg,#15120b,#0b0a09);
  box-shadow:inset 0 1px 0 rgba(255,220,130,.12),0 12px 32px rgba(0,0,0,.45)}
@media (max-width:1100px){.gt-viec{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:760px){.gt-viec{grid-template-columns:minmax(0,1fr)}.gt-dau h2{font-size:26px}}
  background:radial-gradient(70% 120% at 100% 0%,rgba(255,210,63,.07),transparent 60%),linear-gradient(180deg,#120f09,#090807);box-shadow:inset 0 1px 0 rgba(255,220,130,.1)}
@media (max-width:980px){.cty{grid-template-columns:auto minmax(0,1fr)}.cty-tt{grid-column:1/-1;align-items:flex-start;text-align:left;padding-left:0;border-left:0}}
/* chủ shop 19/11: "cho ngôn ngữ ngắn lại, dời xuống đây cho mọi người dễ tìm": ô ngôn ngữ ngắn lại, nút 🎤 Giả lập giọng ngay bên cạnh */
.gd-nn-hang{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.gd-nn-hang select{flex:1 1 190px;max-width:260px;min-width:140px;width:auto}
.gd-nn-hang .mp-btn-tim{flex:none;padding:9px 14px;white-space:nowrap}
.kb-kq-dau{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.kb-kq-dau > div:first-child{display:flex;flex-direction:column;gap:2px}.kb-kq-dau b{font-size:16px;color:#4ade80}
.kb-kq-nut{display:flex;gap:6px;flex-wrap:wrap}
.kb-y{font-size:13px;line-height:1.55;background:rgba(255,255,255,.04);border-radius:9px;padding:9px 11px;margin:0 0 6px}
.kb-h{margin:16px 0 8px;font-size:14px;display:flex;align-items:baseline;gap:8px}
.mp-trang button.gd-ve-kb{border-color:#f59e0b;background:rgba(245,158,11,.14);color:#fde68a;font-weight:800}.mp-trang #gd-tro-lai{margin-bottom:12px}
.mp-luoi.kb-luoi.xem{grid-template-columns:minmax(0,1fr)}.mp-luoi.kb-luoi.xem > .mp-cot:first-child{display:none}
.kb-tro-lai{display:flex;align-items:center;gap:10px}.kb-tro-lai[hidden]{display:none}
.kb-trong .mp-btn{margin-top:12px}
.kb-khu{background:rgba(255,255,255,.025);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-top:14px}
.kb-khu > .kb-h:first-child{margin-top:0}
.kb-hai-cot{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(300px,1fr);gap:14px;align-items:start}.kb-hai-cot > *{min-width:0}
@media (max-width:1100px){.kb-hai-cot{grid-template-columns:minmax(0,1fr)}}
.kb-so{font-size:12px;font-weight:800;color:#1f1300;background:#fbbf24;border-radius:6px;padding:2px 8px;margin-right:6px}
.kb-kq [data-sua]{border-radius:4px;outline:none;cursor:text;transition:background .15s}
.kb-kq [data-sua]:hover{background:rgba(255,255,255,.07)}
.kb-kq [data-sua]:focus{background:rgba(31,209,219,.12);box-shadow:0 0 0 1px var(--accent)}
.kb-hooks{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
@media (max-width:900px){.kb-hooks{grid-template-columns:minmax(0,1fr)}}
.kb-hook{border:1px solid var(--line);border-left:4px solid #555;border-radius:10px;padding:9px 11px;background:var(--panel2)}
.kb-hook.on{border-left-color:#f59e0b;background:rgba(245,158,11,.08)}
.kb-hook:not(.on){cursor:pointer;transition:border-color .15s,background .15s}.kb-hook:not(.on):hover{border-color:rgba(245,158,11,.6);background:rgba(245,158,11,.05)}
.kb-hook-dau{display:flex;align-items:center;justify-content:space-between;gap:8px}.kb-hook-dau > span:last-child{display:flex;gap:6px;align-items:center}
.kb-hook-dau > span:first-child{display:flex;align-items:center;flex-wrap:wrap;gap:4px;min-width:0}
.kb-nhan{font-size:11px;font-weight:800;color:#fbbf24;background:rgba(251,191,36,.12);border-radius:999px;padding:2px 9px;white-space:nowrap}
.kb-dang-dung{font-size:12px;color:#4ade80;font-weight:700}
.kb-hook-loi{margin:8px 0 2px;font-size:16px;font-weight:700;line-height:1.45}
.kb-vi{margin:0 0 4px;font-size:12.5px;color:#9fd8dc;font-style:italic;line-height:1.45}
.kb-phu{margin:3px 0 0;font-size:12px;color:var(--muted);line-height:1.45}
.kb-canhs{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:11px;overflow:hidden}
.kb-canh{display:grid;grid-template-columns:110px minmax(0,1fr);border-top:1px solid var(--line)}.kb-canh:first-child{border-top:0}
.kb-moc{background:rgba(255,255,255,.035);padding:10px 11px;display:flex;flex-direction:column;gap:3px}.kb-moc b{font-size:14.5px;color:var(--accent);font-variant-numeric:tabular-nums}.kb-moc small{font-size:12.5px;color:#cfcfcf;line-height:1.35}
.kb-canh-than{padding:10px 12px;display:flex;flex-direction:column;gap:4px}
.kb-canh-than p{margin:0;display:grid;grid-template-columns:24px minmax(0,1fr);gap:4px;font-size:14.5px;line-height:1.55}
.kb-canh-than .kb-loi{font-size:16.5px;font-weight:600;color:#fff}
.kb-cta{margin:12px 0 0;font-size:15.5px;font-weight:700;color:#fde68a}
.kb-dang{display:flex;flex-direction:column;gap:8px}
.kb-dong{display:grid;grid-template-columns:76px minmax(0,1fr) auto;gap:10px;align-items:start;padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--panel2)}
.kb-dong p{margin:0;font-size:13px;line-height:1.5;white-space:pre-wrap}.kb-dong .kb-nhan{justify-self:start;margin-top:2px}
.kb-tags i{font-style:normal;color:#7dd3fc;margin-right:2px}
.mp-trang .kb-chep-dang{align-self:flex-start}
.kb-meo{margin:0;padding-left:20px;font-size:13.5px;line-height:1.6}.kb-nhac{margin-top:8px}
.kb-sau{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;margin-top:16px}
@media (max-width:700px){.kb-sau,.kb-hai{grid-template-columns:1fr}}
`;
  document.head.appendChild(css);

  /* 🧠 → bộ não AI mạch điện (NAO_AI của index.html; chủ shop 19/11: "mấy cái bộ não nhìn cho chuyên nghiệp AI hơn, có các mạch điện sáng chạy bên trong"):
     đổi emoji trong chữ hiển thị ở trang chủ, thanh trên, bảng nổi, 2 cột trình dựng (tiêu đề, nút Trợ lý, dòng nhắc…). Không đụng ô gõ / ô chọn;
     thông báo nhỏ (toast) giữ emoji. Không chỗ nào trong app so sánh / lưu lại chữ của các nút có 🧠 (đã kiểm 19/11) */
  const BO_QUA_NAO = /^(TEXTAREA|INPUT|SELECT|OPTION|SCRIPT|STYLE|TITLE)$/;
  function doiNao(goc) {
    if (typeof NAO_AI !== 'string' || !goc) return;
    const w = document.createTreeWalker(goc, NodeFilter.SHOW_TEXT), ds = [];
    while (w.nextNode()) {
      const t = w.currentNode, cha = t.parentElement;
      if (t.nodeValue.includes('🧠') && cha && !BO_QUA_NAO.test(cha.tagName) && !cha.closest('svg, [contenteditable="true"], .toast')) ds.push(t);
    }
    ds.forEach(t => { const tam = document.createElement('span'); tam.innerHTML = esc(t.nodeValue).replace(/🧠/g, NAO_AI); t.replaceWith(...tam.childNodes); });
  }
  const theoDoiNao = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'characterData') { if (m.target.nodeValue && m.target.nodeValue.includes('🧠') && m.target.parentElement) doiNao(m.target.parentElement); continue; }
      for (const n of m.addedNodes) if ((n.nodeType === 1 || n.nodeType === 3) && (n.textContent || '').includes('🧠')) doiNao(n.nodeType === 3 ? n.parentElement : n);
    }
  });
  ['#home', '#modal', 'header', '#ibody', '#panel'].forEach(s => { const el = document.querySelector(s); if (el) { doiNao(el); theoDoiNao.observe(el, {childList: true, subtree: true, characterData: true}); } });

  window.CongCu = {mo, docGd};
})();
