// Storage regression tests with disposable data, never personal inboxes or browser sessions.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ldh-inbox-test-'));
process.env.LDH_DATA_DIR = path.join(temp, 'app-data');
const { createInboxStore, csvContacts, validateInbox } = await import('../src/inbox.mjs');
const profiles = new Map([
  ['shop-a', { id: 'shop-a', ten: 'Shop A' }],
  ['shop-b', { id: 'shop-b', ten: 'Shop B' }],
]);
const store = createInboxStore(path.join(temp, 'inbox'), (id) => profiles.get(id));
const conversation = () => ({
  id: crypto.randomUUID(),
  name: '=HYPERLINK("bad")',
  channel: 'facebook',
  status: 'open',
  updated: new Date().toISOString(),
  phone: '0900000000',
  draft: 'Bản nháp',
  messages: [
    {
      id: crypto.randomUUID(),
      text: '<img src=x> Nội dung tiếng Việt',
      kind: 'note',
      at: new Date().toISOString(),
    },
  ],
});
try {
  const empty = store.load('shop-a');
  assert.equal(empty.revision, 0);
  assert.throws(() => store.load('../shop-a'), /Không thấy/);
  const c = conversation();
  const saved = store.save('shop-a', { ...empty, conversations: [c] }, 0);
  assert.equal(saved.revision, 1);
  assert.equal(saved.conversations[0].draft, 'Bản nháp');
  assert.equal(store.load('shop-a').conversations[0].messages[0].text, c.messages[0].text);
  assert.equal(store.load('shop-b').conversations.length, 0);
  assert.throws(
    () => store.save('shop-a', empty, 0),
    (e) => e.trang === 409,
  );
  assert.throws(() => store.save('shop-a', { ...saved, conversations: [c, c] }, 1), /trùng/);
  assert.throws(
    () =>
      store.save(
        'shop-a',
        { ...saved, conversations: [{ ...c, messages: [{ ...c.messages[0], kind: 'send' }] }] },
        1,
      ),
    /không hợp lệ/,
  );
  assert.equal(store.load('shop-a').revision, 1);
  const second = conversation();
  const merged = store.restore('shop-a', { ...saved, conversations: [c, second] }, 1, true);
  assert.equal(merged.conversations.length, 2);
  assert.equal(merged.revision, 2);
  assert.equal(fs.readdirSync(path.join(store.folder, 'backups')).length, 1);
  assert.equal(JSON.parse(fs.readFileSync(path.join(store.folder, 'shop-a.json.bak'))).revision, 1);
  const csv = csvContacts(merged);
  assert.ok(csv.includes('"\'=HYPERLINK('));
  assert.ok(csv.startsWith('\uFEFF'));
  const restored = store.restore('shop-a', empty, 2, false);
  assert.equal(restored.conversations.length, 0);
  assert.equal(restored.revision, 3);
  assert.equal(store.load('shop-b').revision, 0);
  assert.equal(
    validateInbox({ ...empty, conversations: [{ ...c, extra: 'discard' }] }).conversations[0].extra,
    undefined,
  );
  const file = path.join(store.folder, 'shop-a.json');
  fs.writeFileSync(file, '{broken');
  assert.throws(() => store.save('shop-a', empty, 3), /tệp gốc được giữ nguyên/);
  assert.equal(fs.readFileSync(file, 'utf8'), '{broken');
  console.log(
    'OK: inbox profiles, drafts, revisions, merge/restore, validation, backups and CSV escaping.',
  );
} finally {
  assert.equal(path.dirname(path.resolve(temp)), path.resolve(os.tmpdir()));
  assert.ok(path.basename(temp).startsWith('ldh-inbox-test-'));
  fs.rmSync(temp, { recursive: true, force: true });
}
