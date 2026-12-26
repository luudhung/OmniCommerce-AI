/* Giấy phép các thành phần đi kèm. */
(function () {
  const G = f => '/giay-phep/' + f, DU = G('GIAY-PHEP-BEN-THU-BA.txt');
  const GPL3 = G('GPL-3.0.txt'), APACHE = G('Apache-2.0.txt'), MIT = G('MIT.txt'), CCBY = G('CC-BY-4.0.txt'), CC0 = G('CC0-1.0.txt');   // toàn văn nằm sẵn trong app, xem không cần mạng
  // [tên, dùng để, giấy phép, link toàn văn giấy phép, link nguồn / mã nguồn]
  const DS = [
    ['FFmpeg 9.0.2', 'Dựng, đổi định dạng, nén video và âm thanh', 'GPL-3.0', GPL3, 'https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz'],
    ['Piper (piper.exe 2023.11.14-2)', 'Đọc giọng nhẹ trên Windows', 'MIT', MIT, 'https://github.com/rhasspy/piper'],
    ['piper-tts', 'Đọc giọng nhẹ trên Mac', 'GPL-3.0', GPL3, 'https://github.com/OHF-Voice/piper1-gpl'],
    ['espeak-ng (trong gói Piper)', 'Tách âm cho giọng Piper', 'GPL-3.0', GPL3, 'https://github.com/rhasspy/espeak-ng'],
    ['ONNX Runtime (trong gói Piper)', 'Chạy mô hình giọng Piper', 'MIT', MIT, 'https://github.com/microsoft/onnxruntime'],
    ['Giọng Piper vais1000', 'Giọng Nữ trong trẻo (nhẹ) · dữ liệu VAIS-1000', 'CC BY 4.0', CCBY, 'https://ieee-dataport.org/documents/vais-1000-vietnamese-speech-synthesis-corpus'],
    ['VieNeu-TTS v3 Turbo', '25 giọng đọc hay + học giọng của tôi', 'Apache-2.0', APACHE, 'https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo'],
    ['MOSS-Audio-Tokenizer-Nano', 'Bộ mã hoá âm thanh của VieNeu-TTS', 'Apache-2.0', APACHE, 'https://huggingface.co/OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX'],
    ['whisper.cpp + Whisper large-v3-turbo', 'Nghe tiếng Việt, làm phụ đề', 'MIT', MIT, 'https://github.com/ggml-org/whisper.cpp'],
    ['llama.cpp', 'Chạy AI trên máy (🧠 Trợ Lý AI Edit)', 'MIT', MIT, 'https://github.com/ggml-org/llama.cpp'],
    ['Qwen3-VL-4B-Instruct', 'AI xem hình chạy trên máy', 'Apache-2.0', APACHE, 'https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct'],
    ['HyperFrames 0.9.37', 'Dựng và xuất video', 'Apache-2.0', APACHE, 'https://github.com/heygen-com/hyperframes'],
    ['Codex CLI (OpenAI)', 'AI ChatGPT edit · cài khi bạn nối ChatGPT', 'Apache-2.0', APACHE, 'https://github.com/openai/codex'],
    ['Claude Code (Anthropic)', 'AI Claude edit · bạn đăng nhập tài khoản Claude', 'Điều khoản Anthropic', 'https://www.anthropic.com/legal', ''],
    ['46 font Google Fonts', 'Chữ trong video', 'SIL OFL 1.1', '/fonts/OFL.txt', 'https://fonts.google.com'],
    ['Tiếng động "k-…" (Kenney)', 'Hiệu ứng âm thanh', 'CC0 1.0', CC0, 'https://kenney.nl'],
    ['Kho nhạc nền (Kevin MacLeod)', '60 bài, tự ghi công vào caption', 'CC BY 4.0', CCBY, 'https://incompetech.com'],
    ['Node.js, Python, Git, yt-dlp, OpenCV…', 'Công cụ bộ cài tải về', 'Nhiều giấy phép', DU, ''],
    ['Gói npm / Python đi kèm', 'Danh sách từng gói + giấy phép', 'Xem danh sách', G('THANH-PHAN-NPM-PYTHON.txt'), '']
  ];
  const CSS = `.gp-dau{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.gp-dau h2{margin:0}
.gp-cty{margin:6px 0 8px;line-height:1.55}.gp-cty b{letter-spacing:.3px}
.gp-pl{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 4px}.gp-pl a{padding:4px 10px;border:1px solid var(--line);border-radius:999px;color:var(--accent);text-decoration:none;font-size:12.5px;white-space:nowrap}
.gp-pl a:hover{border-color:var(--accent)}.gp-h{margin:12px 0 0;font-size:13px}
.gp-ds{margin:8px 0;border:1px solid var(--line);border-radius:10px;overflow:auto;max-height:40vh}
.gp-r{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1.35fr) auto auto;gap:4px 12px;align-items:center;padding:7px 11px;border-top:1px solid var(--line);font-size:12.5px}
.gp-r:first-child{border-top:0}.gp-r b{font-weight:700}.gp-r span{color:var(--muted,#9aa3b2)}
.gp-r a{color:var(--accent);white-space:nowrap;text-decoration:none}.gp-r a:hover{text-decoration:underline}.gp-r .gp-gp{font-weight:700}
.gp-chan{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.gp-chan button{flex:1 1 auto}
.gp-van{display:none;margin:10px 0 0;max-height:40vh;overflow:auto;white-space:pre-wrap;font:12px/1.5 Consolas,monospace;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel2)}
.gp-van.on{display:block}
@media (max-width:700px){.gp-r{grid-template-columns:1fr auto}.gp-r span{grid-column:1 / -1}}`;
  function css() { if (document.getElementById('gp-css')) return; const s = document.createElement('style'); s.id = 'gp-css'; s.textContent = CSS; document.head.appendChild(s); }
  const link = (u, chu, lop) => u ? `<a href="${esc(u)}" target="_blank" rel="noopener"${lop ? ` class="${lop}"` : ''}>${esc(chu)}</a>` : '';
  function mo(quayLai) {
    css();
    const card = document.getElementById('mcard'); if (!card) return;
    card.innerHTML = `<div class="gp-dau"><h2>📜 Pháp lý & giấy phép</h2><span class="hint" id="gp-ban">Dinh Hung Luu</span></div>
      <h4 class="gp-h">Giấy phép bên thứ ba</h4>
      <p class="hint">Dinh Hung Luu dùng các phần mềm, mô hình AI, giọng đọc, font và âm thanh dưới đây theo đúng giấy phép của tác giả. Các chương trình mã nguồn mở chạy như công cụ riêng, Ứng dụng không sửa mã nguồn của chúng. Bấm tên giấy phép để đọc toàn văn.</p>
      <div class="gp-ds">${DS.map(([ten, dung, gp, uGp, uNguon]) => `<div class="gp-r"><b>${esc(ten)}</b><span>${esc(dung)}</span>${link(uGp, gp, 'gp-gp')}${uNguon ? link(uNguon, uNguon.includes('.tar.') ? 'Mã nguồn' : 'Nguồn') : '<i></i>'}</div>`).join('')}</div>
      <p class="hint">Tiếng động khác trong app\\sfx và 3 bản nhạc trong app\\nhac: tạo bằng máy. Video / âm thanh có giọng đọc AI, AI edit hoặc chữ AI viết được gắn dấu nhận biết AI. Claude, Anthropic, ChatGPT, OpenAI, Qwen, Google Fonts là nhãn hiệu của chủ sở hữu tương ứng.</p>
      <pre class="gp-van" id="gp-van"></pre>
      <div class="gp-chan"><button id="gp-du">📄 Xem toàn văn giấy phép</button>${quayLai ? '<button id="gp-ve">← Quay lại</button>' : ''}<button onclick="closeModal()">Đóng</button></div>`;
    document.getElementById('modal').classList.add('on');
    const all = document.getElementById('gp-du');
    const van = document.getElementById('gp-van');
    all.onclick = async () => {
      if (van.classList.toggle('on') && !van.textContent) {
        try {
          const res = await fetch(DU);
          if (!res.ok) throw new Error(String(res.status));
          van.textContent = await res.text();
        } catch {
          van.textContent = 'Không thể đọc giấy phép.';
        }
      }
    };
    if (quayLai) document.getElementById('gp-ve').onclick = quayLai;
    fetch('/api/thong-tin').then(r => r.json()).then(info => {
      const label = document.getElementById('gp-ban');
      if (label && info.phien_ban) label.textContent = 'Dinh Hung Luu ' + info.phien_ban;
    }).catch(() => {});

  }
  window.GiayPhep = {mo, DS};
})();
