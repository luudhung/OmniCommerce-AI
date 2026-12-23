// DOM-level tests only: no browser, personal data or external services.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { setMarkup } from '../web/ui-render.js';
const source = fs.readFileSync(new URL('../web/i18n.js', import.meta.url), 'utf8');
const dictionary = JSON.parse(
  fs.readFileSync(new URL('../web/locales/en.json', import.meta.url), 'utf8'),
);
// Every static UI label must have an English entry, including phone and control views.
for (const page of ['desktop', 'mobile', 'inbox', 'control']) {
  const fixture = new JSDOM(
    fs.readFileSync(new URL(`../web/${page}.html`, import.meta.url), 'utf8'),
  );
  const document = fixture.window.document;
  const labels = [];
  const walker = document.createTreeWalker(document, fixture.window.NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (!node.parentElement?.closest('script,style,textarea,code,pre,[data-no-i18n]'))
      labels.push(node.data);
  }
  for (const el of document.querySelectorAll('[placeholder],[title],[aria-label],[alt]'))
    for (const name of ['placeholder', 'title', 'aria-label', 'alt'])
      labels.push(el.getAttribute(name) || '');
  for (const label of labels) {
    const key = label.replace(/\s+/g, ' ').trim();
    if (/[À-ỹđĐ]/.test(key))
      assert.ok(Object.hasOwn(dictionary, key), `${page}: missing English label: ${key}`);
  }
  fixture.window.close();
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 50));
const dom = new JSDOM(
  `<!doctype html><title>Hộp thư · LUU DINH HUNG</title><body>
  <header class="dau-phai"></header><button id="action" title="Chọn tất cả">Lưu</button>
  <input id="name" placeholder="Tên hồ sơ" value="Lưu"><textarea placeholder="Ghi chú cho AI">Lưu</textarea>
  <select id="mode"><option>Chờ đăng</option><option value="hen">Đã hẹn</option></select>
  <div class="ten">Lưu</div><div contenteditable="true">Lưu</div>
  <div id="private-note" data-no-i18n>Lưu</div><div id="status">0 video chờ đăng: tick chọn rồi bấm Đăng hoặc Xóa</div>
</body>`,
  { url: 'http://localhost:7799/?lang=en', runScripts: 'outside-only', pretendToBeVisual: true },
);
try {
  const w = dom.window,
    d = w.document;
  const hostMessages = [];
  w.chrome = { webview: { postMessage: (message) => hostMessages.push(message) } };
  w.fetch = async () => ({ ok: true, json: async () => dictionary });
  let clicks = 0;
  d.querySelector('#action').addEventListener('click', () => {
    clicks++;
  });
  w.eval(source);
  await pause();
  assert.equal(d.documentElement.lang, 'en');
  assert.equal(hostMessages.at(-1).type, 'ldh-language');
  assert.equal(hostMessages.at(-1).language, 'en');
  assert.equal(d.title, 'Inbox · LUU DINH HUNG');
  assert.equal(d.querySelector('#action').textContent, 'Save');
  assert.equal(d.querySelector('#action').title, 'Select all');
  assert.equal(d.querySelector('#name').placeholder, 'Profile name');
  assert.equal(d.querySelector('#name').value, 'Lưu');
  assert.equal(d.querySelector('textarea').value, 'Lưu');
  assert.equal(d.querySelector('textarea').placeholder, 'Notes for AI');
  for (const selector of ['.ten', '[contenteditable]', '#private-note'])
    assert.equal(d.querySelector(selector).textContent, 'Lưu');
  assert.equal(d.querySelector('#mode').value, 'Chờ đăng');
  assert.equal(d.querySelector('#mode option').textContent, 'Ready to publish');
  assert.match(d.querySelector('#status').textContent, /^0 ready to publish/);
  d.querySelector('#action').click();
  assert.equal(clicks, 1, 'translation must preserve event listeners');
  const dynamic = d.createElement('button');
  dynamic.textContent = 'Thử lại';
  d.body.append(dynamic);
  await pause();
  assert.equal(dynamic.textContent, 'Try again');
  dynamic.textContent = 'Đang lưu…';
  await pause();
  assert.equal(dynamic.textContent, 'Saving…', 'new server-rendered text must be translated');
  w.LDH_I18N.setLanguage('vi');
  assert.equal(d.querySelector('#action').textContent, 'Lưu');
  assert.equal(dynamic.textContent, 'Đang lưu…');
  assert.equal(d.querySelector('#name').placeholder, 'Tên hồ sơ');
  assert.equal(d.querySelector('textarea').placeholder, 'Ghi chú cho AI');
  assert.equal(w.localStorage.getItem('ldh-language'), 'vi');
  w.dispatchEvent(new w.StorageEvent('storage', { key: 'ldh-language', newValue: 'en' }));
  assert.equal(
    d.querySelector('#action').textContent,
    'Save',
    'other app views follow the saved language',
  );
  assert.equal(d.querySelectorAll('[data-language-select]').length, 1);
  const refreshed = d.createElement('section');
  d.body.append(refreshed);
  setMarkup(refreshed, '<button>Lưu</button>');
  await pause();
  const originalButton = refreshed.firstChild;
  originalButton.focus();
  assert.equal(originalButton.textContent, 'Save');
  assert.equal(setMarkup(refreshed, '<button>Lưu</button>'), false);
  assert.equal(refreshed.firstChild, originalButton, 'periodic refresh keeps translated controls');
  assert.equal(d.activeElement, originalButton, 'periodic refresh preserves keyboard focus');
  assert.equal(setMarkup(refreshed, '<button>Thử lại</button>'), true);
  await pause();
  assert.equal(refreshed.firstChild.textContent, 'Try again');
  w.LDH_I18N.setLanguage('invalid');
  assert.equal(d.documentElement.lang, 'en');
  assert.equal(w.LDH_I18N.t('0/4 kênh đã nối · 2 video'), '0/4 channels connected · 2 videos');
  console.log(
    `OK: ${Object.keys(dictionary).length} translations; language switching, dynamic content, storage sync and user-data preservation.`,
  );
} finally {
  dom.window.dispatchEvent(new dom.window.Event('pagehide'));
  dom.window.close();
}
