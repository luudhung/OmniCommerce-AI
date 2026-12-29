// Translate interface text only. Form values, saved content and third-party chat stay untouched.
(() => {
  const KEY = 'ldh-language';
  const normalize = (text) => String(text).replace(/\s+/g, ' ').trim();
  const supported = (value) => ['en', 'vi'].includes(value);
  const stored = () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  };
  const requested = new URLSearchParams(location.search).get('lang');
  let language = supported(requested) ? requested : supported(stored()) ? stored() : 'vi';
  let dictionary = {};
  const originals = new WeakMap();
  const attributes = new WeakMap();
  const protectedContent =
    'script,style,noscript,textarea,code,pre,[contenteditable],[data-no-i18n],.ten,.mo-ta-gon,.tag-gon,.ts-key em,#hs-mo-ten,#workspaceName,.message-body,.conversation-preview,.conversation-name,.bubble,.preview,.thread-title>b,.profile-person>b,.person,.template-card>p,.tag';
  const decorative = /^[\s\p{Extended_Pictographic}\uFE0F\u200D✦✨★☆＋+↑↓↻▶⏸✓✔✕❌⚙▾📥]+/u;
  let plainDictionary = {};
  const patterns = [
    [/^(\d+) giây$/, '$1 seconds'],
    [/^(\d+) phút$/, '$1 minutes'],
    [/^(\d+) giờ$/, '$1 hours'],
    [/^(\d+) ngày$/, '$1 days'],
    [
      /^(\d+) video chờ đăng: tick chọn rồi bấm Đăng hoặc Xóa$/,
      '$1 ready to publish. Select videos to publish or delete.',
    ],
    [/^(\d+) video$/, '$1 videos'],
    [/^(\d+) video vừa chọn$/, '$1 videos selected'],
    [/^(\d+)\/(\d+) kênh đã nối$/, '$1/$2 channels connected'],
    [/^Gửi để AI dựng cho (.+)$/, 'Send for AI editing · $1'],
    [/^Lưu, chờ duyệt cho (.+)$/, 'Save for approval · $1'],
    [/^Đăng ngay cho (.+)$/, 'Publish now · $1'],
    [/^Đăng giờ vàng cho (.+)$/, 'Schedule for the best time · $1'],
    [/^Đã kết nối: (.+) · Wi-Fi nhà \(gửi thẳng\)$/, 'Connected: $1 · Same Wi-Fi (direct)'],
    [/^Đã kết nối: (.+)$/, 'Connected: $1'],
    [/^Đang kết nối(.+)$/, 'Connecting$1'],
    [/^Mã tự đổi sau (\d+) phút$/, 'Code refreshes in $1 minutes'],
    [/^(\d+) kênh trong shop$/, '$1 channels in this shop'],
    [/^(\d+) kênh$/, '$1 channels'],
    [/^Hôm nay chưa đăng, còn (.+) tới giờ vàng$/, 'No posts today. Next suggested time in $1'],
    [/^(.+) \(đoán sơ bộ\)$/, '$1 (initial estimate)'],
    [/^(\d+) giây · (.+)$/, '$1 seconds · $2'],
    [/^(.+) hôm nay$/, '$1 today'],
    [/^(.+) ngày mai$/, '$1 tomorrow'],
    [/^(.+) hôm qua$/, '$1 yesterday'],
    [/^Chưa kết nối (.+)$/, '$1 is not connected'],
    [/^Đang mở (.+)…$/, 'Opening $1…'],
    [/^Đang tải (.+)…$/, 'Loading $1…'],
    [/^(.+) · Lưu tại (.+)$/, '$1 · Stored in $2'],
    [/^Đăng lại video này lên (.+)\?$/, 'Republish this video to $1?'],
    [/^Hôm nay · (.+)$/, 'Today · $1'],
    [/^Ngày mai · (.+)$/, 'Tomorrow · $1'],
    [/^(.+) · ngành shop bạn$/, '$1 · your industry'],
    [/^([\d.]+) lượt \/ ngày$/, '$1 posts / day'],
    [/^Tổng (\d+) lượt$/, '$1 posts total'],
    [/^Xem thêm (\d+) mẹo ▾$/, 'Show $1 more tips ▾'],
    [/^(.+) cần đăng nhập lại$/, '$1 needs to sign in again'],
    [/^(.+) cần đăng nhập$/, '$1 needs to sign in'],
    [/^Xếp lịch tất cả video chờ đăng \((\d+)\)$/, 'Schedule all ready videos ($1)'],
    [
      /^(\d+) video chờ đăng không tự xếp lịch được .+$/,
      '$1 videos need manual review before scheduling. Open each video, review its content and choose Schedule.',
    ],
    [/^Tự nhập giờ cho (.+)$/, 'Custom times for $1'],
    [/^Kết nối (.+)$/, 'Connect $1'],
    [/^Đã kết nối với máy tính (.+)$/, 'Connected to $1'],
    [/^(.* · )?(\d+) giây( · .+)$/, '$1$2 seconds$3'],
    [/^(\d+)\/(\d+) kênh đã nối · (\d+) video$/, '$1/$2 channels connected · $3 videos'],
    [
      /^Máy này có (\d+) GB RAM\..+$/,
      'This PC has $1 GB RAM. Disable parallel publishing on slower PCs.',
    ],
    [
      /^(\d+) mẫu · (\d+) kiểu bố cục · (\d+) kiểu chữ có dấu\..+$/,
      '$1 templates · $2 layouts · $3 typefaces. Three cover options are selected for each video. Favorite or hide templates in the library.',
    ],
    [/^\((\d+) mẫu\)$/, '($1 templates)'],
    [/^Cài đặt đầy đủ \(.+\) · hồ sơ (.+)$/, 'Advanced publishing settings · $1'],
    [/^Cài đặt đầy đủ (.+)$/, 'Advanced $1 settings'],
    [/^Máy (.+)$/, 'Computer $1'],
    [/^(.+) · kết nối (.+) · dùng gần nhất (.+)$/, '$1 · connected $2 · last active $3'],
    [
      /^(.+) · Phiên được giữ khi bạn chuyển sang Video, Lịch đăng hoặc Cài đặt\.$/,
      '$1 · Your session stays open when you switch to Videos, Publishing schedule or Settings.',
    ],
    [/^Xong lúc · còn ~(\d+) phút$/, 'Estimated completion · about $1 minutes remaining'],
  ];
  function translate(text) {
    if (language !== 'en' || !text) return text;
    const key = normalize(text);
    let result = Object.hasOwn(dictionary, key) ? dictionary[key] : undefined;
    const plainKey = key.replace(decorative, '');
    if (result === undefined && Object.hasOwn(plainDictionary, plainKey))
      result = plainDictionary[plainKey];
    if (result === undefined) {
      for (const [pattern, replacement] of patterns) {
        if (pattern.test(key)) {
          result = key.replace(pattern, replacement);
          break;
        }
        if (plainKey !== key && pattern.test(plainKey)) {
          result = plainKey.replace(pattern, replacement);
          break;
        }
      }
    }
    if (result === undefined) return text;
    return text.replace(/\S[\s\S]*\S|\S/u, () => result);
  }
  function textNode(node) {
    if (!node.parentElement || node.parentElement.closest(protectedContent)) return;
    const previous = originals.get(node);
    const source = previous && node.data === previous.rendered ? previous.source : node.data;
    const rendered = translate(source);
    originals.set(node, { source, rendered });
    if (node.data !== rendered) node.data = rendered;
  }
  function element(el) {
    if (
      el.closest(protectedContent) &&
      !(el.tagName === 'TEXTAREA' && !el.closest('[data-no-i18n]'))
    )
      return;
    // An option without value derives its value from its label. Freeze it before translating.
    if (el.tagName === 'OPTION' && !el.hasAttribute('value')) el.setAttribute('value', el.value);
    const saved = attributes.get(el) || {};
    for (const name of ['title', 'placeholder', 'aria-label', 'alt']) {
      const current = el.getAttribute(name);
      if (!current) continue;
      const prior = saved[name];
      const source = prior && current === prior.rendered ? prior.source : current;
      const rendered = translate(source);
      saved[name] = { source, rendered };
      if (current !== rendered) el.setAttribute(name, rendered);
    }
    attributes.set(el, saved);
  }
  function walk(root) {
    if (root.nodeType === Node.TEXT_NODE) return textNode(root);
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    element(root);
    if (root.matches(protectedContent)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === Node.TEXT_NODE) textNode(node);
      else element(node);
    }
  }
  const pending = new Set();
  let frame;
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      pending.add(record.target);
      for (const node of record.addedNodes || []) pending.add(node);
    }
    if (!frame) frame = requestAnimationFrame(flush);
  });
  const observe = () =>
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['title', 'placeholder', 'aria-label', 'alt'],
    });
  function flush() {
    frame = null;
    observer.disconnect();
    for (const node of pending) if (node.isConnected) walk(node);
    pending.clear();
    observe();
  }
  function render() {
    if (!document.body) return;
    observer.disconnect();
    document.documentElement.lang = language;
    if (document.querySelector('title')) walk(document.querySelector('title'));
    walk(document.body);
    document.querySelectorAll('[data-language-select]').forEach((el) => {
      el.value = language;
    });
    observe();
    // Only the trusted workspace host handles this; third-party chat pages have no bridge.
    try {
      window.chrome?.webview?.postMessage({ type: 'ldh-language', language });
    } catch {
      /* browser-only mode */
    }
  }
  function setLanguage(next, persist = true) {
    if (!supported(next)) return;
    language = next;
    if (persist) {
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* private browsing */
      }
    }
    render();
    window.dispatchEvent(new CustomEvent('ldh-language-change', { detail: { language } }));
  }
  window.LDH_I18N = {
    t: translate,
    setLanguage,
    get language() {
      return language;
    },
  };
  window.addEventListener('storage', (event) => {
    if (event.key === KEY && supported(event.newValue)) setLanguage(event.newValue, false);
  });
  window.addEventListener('pagehide', () => {
    observer.disconnect();
    if (frame) cancelAnimationFrame(frame);
    frame = null;
    pending.clear();
  });
  window.addEventListener('pageshow', render);
  async function init() {
    try {
      const response = await fetch('/web/locales/en.json');
      if (!response.ok) throw new Error('Language file unavailable');
      dictionary = await response.json();
      plainDictionary = Object.fromEntries(
        Object.entries(dictionary).map(([key, value]) => [key.replace(decorative, ''), value]),
      );
    } catch (error) {
      console.warn('English language resources could not be loaded.', error);
    }
    if (window === window.top) {
      const label = document.createElement('label');
      label.className = 'language-picker';
      label.dataset.noI18n = '';
      label.innerHTML =
        '<span class="language-label">Language / Ngôn ngữ</span><select data-language-select aria-label="Language / Ngôn ngữ"><option value="vi">Tiếng Việt</option><option value="en">English</option></select>';
      label
        .querySelector('select')
        .addEventListener('change', (event) => setLanguage(event.target.value));
      (document.querySelector('.dau-phai,.dau-dt,.top-actions') || document.body).append(label);
    }
    if (supported(requested)) {
      try {
        localStorage.setItem(KEY, language);
      } catch {
        /* optional */
      }
    }
    render();
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
