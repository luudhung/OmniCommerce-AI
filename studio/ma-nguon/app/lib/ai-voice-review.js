/* Script chat and approval are scoped to the current project and modal. */
function uocLuongTienDoVoice(elapsed, expected) {
  const ratio = Math.max(0, elapsed) / Math.max(1, expected);
  return Math.min(95, Math.floor(ratio <= 1 ? ratio * 90 : 90 + 5 * (1 - Math.exp(1 - ratio))));
}

function bindAiVoiceReview() {
  const card = $('#mcard'), project = M, ai = E27 ? 'local' : GPT ? 'chatgpt' : 'claude';
  const grid = card.querySelector('.ai-cot'), footer = card.querySelector('.a-foot');
  const draft = project.aiVoiceDraft || {script: (project.aiPlanNoiDung || {}).loi_doc || '', history: []};
  let audio = draft.audio || null, approved = !!draft.approved, busy = false;
  const panel = document.createElement('section'); panel.className = 'voice-review';
  panel.innerHTML = `<div class="voice-steps"><button type="button" id="vr-step1">① Kịch bản & giọng đọc</button><button type="button" id="vr-step2">② Yêu cầu & dựng video</button></div>
    <p id="vr-summary" class="hint" hidden></p><div id="vr-body"><p class="hint">Soạn lời đọc → tạo giọng → nghe toàn bộ → duyệt để dựng video theo đúng bản đã nghe.</p>
    <div class="voice-layout"><div><div id="vr-choices"></div><label for="vr-script">Kịch bản lời đọc (dán hoặc sửa trực tiếp)</label>
    <textarea id="vr-script" rows="10" placeholder="Dán toàn bộ lời đọc tại đây…"></textarea>
    <div class="row2"><button type="button" id="vr-create">Tạo giọng đọc toàn bộ</button><button type="button" id="vr-approve">Duyệt giọng đọc → Tiếp tục</button></div>
    <div id="vr-progress" class="progress" style="margin-top:10px" hidden role="progressbar" aria-label="Tiến độ tạo giọng đọc ước lượng" aria-valuemin="0" aria-valuemax="100"></div>
    <audio id="vr-audio" controls preload="metadata" style="width:100%;margin-top:12px" hidden></audio><p id="vr-status" class="hint" role="status"></p></div>
    <div><h4>Chat soạn kịch bản với ${ai === 'chatgpt' ? 'ChatGPT / Codex' : ai === 'local' ? 'Trợ lý AI' : 'Claude'}</h4>
    <div id="vr-chat" class="voice-chat" role="log" aria-live="polite"></div>
    <textarea id="vr-message" rows="3" placeholder="Dán link sản phẩm và yêu cầu viết kịch bản, hoặc nhắn sửa bản hiện tại…"></textarea>
    <button type="button" id="vr-send">Gửi yêu cầu</button><p class="hint">Enter để gửi · Shift+Enter xuống dòng. Nếu trang sản phẩm chặn truy cập, hãy dán thông tin sản phẩm vào đây.</p></div></div></div>`;
  grid.before(panel);
  const $v = s => panel.querySelector(s), text = $v('#vr-script'), player = $v('#vr-audio'), status = $v('#vr-status');
  text.value = draft.script || '';
  const choices = $v('#vr-choices');
  choices.append(card.querySelector('[name=ai-gi]').closest('.field'), $('#ai-gtbox'), $('#ai-vbox'));
  const mode = () => (choices.querySelector('[name=ai-gi]:checked') || {}).value;
  if (draft.mode && choices.querySelector(`[value="${draft.mode}"]`)) choices.querySelector(`[value="${draft.mode}"]`).checked = true;
  // Custom editing starts with an explicit voice choice; automatic editing uses its existing path.
  if (mode() === 'auto') { choices.querySelector('[value=co]').checked = true; choices.querySelector('[value=co]').dispatchEvent(new Event('change')); }
  else choices.querySelector('[name=ai-gi]:checked').dispatchEvent(new Event('change'));
  if (!$('#ai-voice').value) $('#ai-voice').value = VOICES.mac_dinh;
  if (!$('#ai-style').value) $('#ai-style').value = (VOICES.kieu_doc[0] || {}).id || '';
  const remembered = draft.settings || draft.audio;
  if (remembered) {
    const voiceSelect = mode() === 'toi' ? $('#ai-gt-chon') : $('#ai-voice');
    if (voiceSelect && [...voiceSelect.options].some(x => x.value === remembered.voice)) voiceSelect.value = remembered.voice;
    if ([...$('#ai-style').options].some(x => x.value === remembered.style)) $('#ai-style').value = remembered.style;
  }
  const settings = () => ({text: text.value.trim(), voice: mode() === 'toi' ? ($('#ai-gt-chon') || {}).value : $('#ai-voice').value || VOICES.mac_dinh, style: $('#ai-style').value || (VOICES.kieu_doc[0] || {}).id || ''});
  const key = () => JSON.stringify(settings());
  const usesVoice = () => ['co', 'toi', 'auto'].includes(mode());
  const valid = () => audio && audio.key === key() && audio.file && audio.duration > 0;
  const store = () => { project.aiVoiceDraft = {script: text.value, history: draft.history || [], audio, approved, mode: mode(), settings: settings()}; if (M === project) save(); };
  function state(message) {
    if (!valid()) approved = false;
    $v('#vr-create').disabled = busy || !usesVoice();
    $v('#vr-send').disabled = busy;
    $v('#vr-approve').disabled = busy || (usesVoice() && !valid());
    $v('#vr-approve').textContent = usesVoice() ? 'Duyệt giọng đọc → Tiếp tục' : 'Tiếp tục dựng video';
    status.textContent = message || (approved ? '✓ Đã duyệt. Video sẽ dùng đúng file giọng đọc này.' : valid() ? 'Nghe toàn bộ bản đọc, rồi bấm Duyệt khi bạn đã ưng.' : 'Tạo giọng đọc và duyệt trước khi chuyển sang dựng.');
    store();
  }
  function step(edit) {
    $v('#vr-body').hidden = edit; grid.hidden = !edit;
    $v('#vr-summary').hidden = !edit;
    $v('#vr-summary').textContent = usesVoice() && valid() ? '✓ Đã duyệt ' + fmt(audio.duration) + ' giọng đọc. Video dựng theo đúng bản này, phụ đề theo lời đã đọc. Muốn sửa lời, đổi giọng hoặc cắt lời đọc: quay lại bước ① rồi duyệt lại.' : 'Dựng theo lựa chọn lời thoại của bạn. Có thể quay lại bước ① để thêm giọng đọc.';
    grid.style.display = edit ? '' : 'none';
    footer.querySelectorAll('#ai-go,#ai-go2').forEach(b => b.hidden = !edit);
    $v('#vr-step1').classList.toggle('on', !edit); $v('#vr-step2').classList.toggle('on', edit);
  }
  function invalidate() { approved = false; player.pause(); if (!busy) $v('#vr-progress').hidden = true; state('Đã thay đổi lời hoặc giọng đọc. Hãy tạo và duyệt lại bản mới.'); }
  text.addEventListener('input', invalidate);
  choices.addEventListener('change', invalidate);
  const oldScript = $('#ai-kb-loi');
  if (oldScript) { oldScript.closest('.field').hidden = true; oldScript.value = text.value; }
  function showAudio() { player.src = '/media/' + enc(audio.file); player.hidden = false; }
  player.addEventListener('error', () => { audio = null; approved = false; $v('#vr-progress').hidden = true; state('Không mở được file giọng đọc đã lưu. Hãy tạo lại bản đọc.'); });
  if (valid()) showAudio();
  $v('#vr-create').onclick = async () => {
    const request = settings(), requestKey = key();
    if (!request.text) { text.focus(); return state('Dán kịch bản hoặc chat với AI để viết lời đọc trước.'); }
    if (!request.voice) return state('Chọn hoặc học giọng của bạn trước.');
    busy = true; approved = false; player.pause(); player.hidden = true; state('Đang tạo giọng đọc cho toàn bộ kịch bản…');
    const progress = $v('#vr-progress'), started = Date.now(), size = Math.max(1, request.text.length);
    const light = (VOICES.giong.find(v => v.id === request.voice) || {}).engine === 'piper';
    const warmup = light ? 2 : 8, fallbackRate = light ? 0.012 : 0.065;
    const historyKey = 'atd-voice-time-v1:' + request.voice + ':' + request.style;
    let rate = fallbackRate;
    try { const saved = JSON.parse(localStorage.getItem(historyKey)); if (saved && Number.isFinite(saved.rate) && saved.rate > 0) rate = Math.min(3, Math.max(0.001, saved.rate)); } catch {}
    const expected = Math.max(5, warmup + size * rate);
    progress.hidden = false;
    const paint = (pct, title, buoc, con) => {
      progress.setAttribute('aria-valuenow', String(pct));
      showProg(progress, {title, pct, buoc, con});
    };
    const tick = () => {
      const elapsed = (Date.now() - started) / 1000;
      paint(uocLuongTienDoVoice(elapsed, expected), 'Đang tạo voice · ước lượng',
        'Đã chạy ' + Math.floor(elapsed) + ' giây' + (elapsed >= expected ? ' · lâu hơn ước tính, vẫn đang xử lý…' : ''),
        elapsed < expected ? Math.max(1, Math.ceil(expected - elapsed)) : null);
    };
    tick();
    const timer = setInterval(() => { if (!panel.isConnected) clearInterval(timer); else tick(); }, 500);
    try {
      const r = await makeVoice(request.text, request.voice, request.style);
      clearInterval(timer);
      if (!panel.isConnected || M !== project) return;
      if (requestKey !== key()) { progress.hidden = true; return state('Kịch bản hoặc giọng đã đổi trong lúc tạo. Hãy tạo lại.'); }
      audio = Object.assign({}, r, {key: requestKey, text: request.text}); showAudio();
      paint(100, '✓ Voice đã sẵn sàng', 'Đã tạo ' + fmt(r.duration) + ' âm thanh trong ' + Math.ceil((Date.now() - started) / 1000) + ' giây', null);
      const measuredRate = Math.min(3, Math.max(0.001, ((Date.now() - started) / 1000 - warmup) / size));
      try { localStorage.setItem(historyKey, JSON.stringify({rate: rate * 0.4 + measuredRate * 0.6})); } catch {}
      state('Đã tạo ' + fmt(r.duration) + ' giọng đọc. Nghe rồi duyệt để tiếp tục.');
    } catch (e) { clearInterval(timer); if (panel.isConnected) { paint(uocLuongTienDoVoice((Date.now() - started) / 1000, expected), 'Tạo voice chưa hoàn tất', e.message, null); if (valid()) showAudio(); state('Chưa tạo được giọng đọc: ' + e.message); } }
    finally { clearInterval(timer); busy = false; if (panel.isConnected) { $v('#vr-create').disabled = !usesVoice(); $v('#vr-send').disabled = false; $v('#vr-approve').disabled = usesVoice() && !valid(); } }
  };
  function line(role, value) {
    const message = document.createElement('div'); message.className = 'voice-message ' + role;
    const head = document.createElement('div'); head.className = 'voice-message-head';
    const label = document.createElement('b'); label.textContent = role === 'user' ? 'Bạn' : 'AI';
    const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = 'Sao chép';
    copy.setAttribute('aria-label', 'Sao chép nội dung tin nhắn ' + label.textContent);
    const p = document.createElement('p'); p.textContent = String(value || '');
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(p.textContent); copy.textContent = '✓ Đã sao chép'; }
      catch {
        const range = document.createRange(); range.selectNodeContents(p);
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
        copy.textContent = 'Nhấn Ctrl+C để chép';
      }
      setTimeout(() => { copy.textContent = 'Sao chép'; }, 2500);
    };
    head.append(label, copy); message.append(head, p);
    $v('#vr-chat').append(message); message.scrollIntoView({block: 'nearest'});
  }
  (draft.history || []).forEach(x => line(x.role, x.text));
  $v('#vr-send').onclick = async () => {
    const input = $v('#vr-message'), message = input.value.trim(); if (!message || busy) return;
    const before = text.value;
    busy = true; state('AI đang viết kịch bản…'); line('user', message); input.value = '';
    try {
      const r = await runJob('/api/job/voice-script', () => {}, {ai, message, history: draft.history || [], script: before,
        context: {san_pham: $('#ai-sp').value, shop: $('#ai-shop').value, gia: $('#ai-gia').value, muc_tieu: (document.querySelector('[name=ai-mt]:checked') || {}).value}});
      if (!panel.isConnected || M !== project) return;
      const answer = [r.reply, ...(r.warnings || [])].filter(Boolean).join('\n');
      draft.history = [...(draft.history || []), {role: 'user', text: message}, {role: 'assistant', text: answer + (r.script ? '\n\n' + r.script : '')}].slice(-16);
      line('assistant', answer + (r.script ? '\n\n' + r.script : ''));
      if (r.script && text.value === before) { text.value = r.script; invalidate(); }
      else state(r.script ? 'Kịch bản của bạn vừa thay đổi. Có thể sao chép bản AI từ cuộc chat nếu muốn dùng.' : 'AI đã trả lời.');
    } catch (e) { if (panel.isConnected) { input.value = message; line('assistant', 'Chưa gửi được: ' + e.message); state(e.message); } }
    finally { busy = false; if (panel.isConnected) { $v('#vr-send').disabled = false; $v('#vr-create').disabled = !usesVoice(); $v('#vr-approve').disabled = usesVoice() && !valid(); } }
  };
  $v('#vr-message').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $v('#vr-send').click(); } };
  $v('#vr-approve').onclick = () => { if (busy || (usesVoice() && !valid())) return; approved = usesVoice(); player.pause(); if (oldScript) oldScript.value = text.value; if (approved) { const auto = document.querySelector('[name=ai-dl][value="0"]'); if (auto) auto.checked = true; } state(); step(true); $('#ai-yc').focus(); };
  $v('#vr-step1').onclick = () => step(false);
  $v('#vr-step2').onclick = () => { if (usesVoice() && (!approved || !valid())) { step(false); return state('Hãy tạo, nghe và duyệt giọng đọc trước.'); } step(true); };
  state(); step(false);
  return {
    ready() { if (busy || (usesVoice() && (!approved || !valid()))) { step(false); state('Hãy tạo, nghe và duyệt giọng đọc trước khi edit.'); return false; } player.pause(); return true; },
    getVoice() { return usesVoice() && approved && valid() ? Object.assign({}, audio) : null; }
  };
}
