(() => {
  'use strict';

  const storageKey = 'studio-ui-language';
  const english = new Map(Object.entries(window.StudioEnglish || {}));
  const originalNodes = new WeakMap();
  const originalAttributes = new WeakMap();
  const attrs = ['aria-label', 'aria-description', 'placeholder', 'title', 'alt', 'label'];
  const unmanaged = 'script, style, iframe, svg, pre, code, [contenteditable], [data-sua], .kb-vi, [data-studio-language], [data-project-text], .mcard .nm, .hcard .hnm';
  const decorations = /^[\p{Extended_Pictographic}\uFE0F\u200D\u20e3#️⃣✦]+[ \t]*/u;
  const viChars = /[à-ỹÀ-ỸđĐ]/;
  const takenFromSource = text => text.replace(/\s+/g, ' ').trim();
  let locale = 'en';
  try { if (localStorage.getItem(storageKey) === 'vi') locale = 'vi'; } catch {}

  const dynamic = [
    [/^Lấy file đã có trong kho \((\d+)\)$/, n => 'Media library (' + n + ')'],
    [/^Cảnh (\d+)$/, n => 'Clip ' + n],
    [/^Gốc dài (.+)$/, duration => 'Source duration ' + duration],
    [/^Từ (\d+) đến (\d+)$/, (start, end) => 'From ' + start + ' to ' + end],
    [/^Đã xuất (\d+) video$/, n => 'Exported ' + n + ' videos'],
    [/^Đã lưu (.+)$/, filename => 'Saved ' + filename],
    [/^(\d+) dự án$/, n => n + (n === '1' ? ' project' : ' projects')],
    [/^(\d+) ngày trước$/, n => n + (n === '1' ? ' day ago' : ' days ago')],
    [/^(\d+) giờ trước$/, n => n + (n === '1' ? ' hour ago' : ' hours ago')],
    [/^(\d+) phút trước$/, n => n + (n === '1' ? ' minute ago' : ' minutes ago')],
    [/^(\d+) giây$/, n => n + ' seconds'],
    [/^Thời lượng (.+) · Dung lượng ≈ (.+)$/, (dur, size) => 'Duration ' + dur + ' · Estimated size ' + size],
    [/^(.+?) · đề xuất$/, value => value + ' · recommended'],
    [/^Khung (\S+) ngang$/, value => 'Landscape ' + value],
    [/^Lỗi: (.+)$/, reason => 'Error: ' + englishText(reason)],
    [/^Đang nạp (.+)$/, value => 'Importing ' + englishText(value)],
    [/^Chưa có giọng đọc \(Piper\)(.*?)$/, tail => 'Piper voice data is missing' + tail],
  ];

  function englishText(text) {
    if (english.has(text)) return english.get(text);
    if (!viChars.test(text)) return text;
    for (const [pattern, format] of dynamic) {
      const match = text.match(pattern);
      if (match) return format(...match.slice(1));
    }
    const marker = text.match(/^(✓|✕|⚠️?|⬇️?|📁)[ \t]*/u);
    if (marker) {
      const content = text.slice(marker[0].length);
      const translation = englishText(content);
      if (translation !== content) return marker[0] + translation;
    }
    const withoutIcon = text.replace(decorations, '');
    if (withoutIcon !== text && withoutIcon) {
      const translation = englishText(withoutIcon);
      if (translation !== withoutIcon) return text.slice(0, text.length - withoutIcon.length) + translation;
    }
    return text;
  }

  function display(value, element) {
    const key = takenFromSource(value);
    if (!key) return value;
    const clean = element?.closest('.mp-trang, #mcard') &&
      (element.matches('h1, h2, h3, h4, label, button, legend') || element.closest('button'));
    const translated = locale === 'en' ? englishText(key) : key;
    const shown = clean ? translated.replace(decorations, '') : translated;
    if (key === shown) return value;
    const leading = value.match(/^\s*/)[0];
    const trailing = value.match(/\s*$/)[0];
    return leading + shown + trailing;
  }

  function updateText(node) {
    const element = node.parentElement;
    if (!element || element.tagName === 'TEXTAREA' || element.closest(unmanaged)) return;
    const before = node.nodeValue;
    const prev = originalNodes.get(node);
    const original = before === prev?.rendered ? prev.source : before;
    const rendered = display(original, element);
    if (before === rendered && original === before && !prev) return;
    if (element.tagName === 'OPTION' && !element.hasAttribute('value') && before !== rendered) element.value = original.trim();
    originalNodes.set(node, { source: original, rendered });
    if (rendered !== before) node.nodeValue = rendered;
  }

  function updateAttributes(node) {
    if (node.closest(unmanaged)) return;
    let saved = originalAttributes.get(node);
    for (const name of attrs) {
      const before = node.getAttribute(name);
      if (before == null) continue;
      const existing = saved?.get(name);
      const source = before === existing?.rendered ? existing.source : before;
      const rendered = display(source, node);
      if (before === rendered && source === before && !existing) continue;
      if (!saved) {
        saved = new Map();
        originalAttributes.set(node, saved);
      }
      saved.set(name, { source, rendered });
      if (rendered !== before) node.setAttribute(name, rendered);
    }
  }

  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) return updateText(node);
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest(unmanaged)) return;
    updateAttributes(node);
    for (const child of node.childNodes) visit(child);
  }

  function applyLocale() {
    document.documentElement.lang = locale;
    window.chrome?.webview?.postMessage('studio-language:' + locale);
    visit(document.documentElement);
    document.querySelectorAll('[data-studio-language]').forEach(select => { select.value = locale; });
  }

  function chooseLanguage(next) {
    if (next !== 'en' && next !== 'vi') return;
    locale = next;
    try { localStorage.setItem(storageKey, next); } catch {}
    applyLocale();
  }

  document.addEventListener('change', event => {
    if (event.target.matches('[data-studio-language]')) chooseLanguage(event.target.value);
  });
  window.addEventListener('storage', event => {
    if (event.key === storageKey) {
      locale = event.newValue === 'vi' ? 'vi' : 'en';
      applyLocale();
    }
  });
  window.StudioLanguage = {
    get language() { return locale; },
    sourceText(element) {
      return [...element.childNodes].map(node => node.nodeType === Node.TEXT_NODE
        ? originalNodes.get(node)?.source ?? node.nodeValue : this.sourceText(node)).join('');
    },
    label(text) { return locale === 'en' ? englishText(text) : text; }
  };

  for (const name of ['alert', 'confirm', 'prompt']) {
    const openDialog = window[name].bind(window);
    window[name] = (message, ...args) => openDialog(
      locale === 'en' && typeof message === 'string' ? englishText(message) : message,
      ...args
    );
  }

  applyLocale();
  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') updateAttributes(record.target);
      else if (record.type === 'characterData') updateText(record.target);
      else for (const node of record.addedNodes) visit(node);
    }
    document.querySelectorAll('[data-studio-language]').forEach(select => {
      if (select.value !== locale) select.value = locale;
    });
  }).observe(document.documentElement, { childList: true, characterData: true, attributes: true, attributeFilter: attrs, subtree: true });
})();
