import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
process.env.LDH_DESKTOP_TOKEN = 'isolated-test-token-'.repeat(4);
const bridge = await import('../src/desktop-browser.mjs');
assert.equal(bridge.authorized(''), false);
assert.equal(bridge.authorized('incorrect'), false);
assert.equal(bridge.authorized(process.env.LDH_DESKTOP_TOKEN), true);
assert.equal(bridge.validChannelId('facebook-ab12cd34'), true);
assert.equal(bridge.validChannelId('../facebook'), false);
await assert.rejects(bridge.open('facebook', 'http://example.com'), /HTTPS/);
await assert.rejects(bridge.open('unknown', 'https://example.com'), /hợp lệ/);
const opening = bridge.open('facebook', 'https://example.com', { purpose: 'chat' });
const open = await bridge.nextCommand({ inline: true });
assert.equal(bridge.inlineSupported(), true);
assert.equal(open.target, 'facebook:chat');
bridge.complete({ id: open.id, ok: true });
const chat = await opening;
const evaluating = chat.gui('Runtime.evaluate', { expression: '1+1' });
const evaluate = await bridge.nextCommand();
assert.equal(bridge.inlineSupported(), false);
assert.equal(evaluate.target, open.target);
bridge.complete({ id: evaluate.id, ok: true, result: { result: { value: 2 } } });
assert.equal((await evaluating).result.value, 2);
chat.dong();
await assert.rejects(chat.gui('Runtime.evaluate'), /đóng/);
const closing = bridge.closeAutomation('facebook');
const close = await bridge.nextCommand();
assert.equal(close.op, 'close-automation');
bridge.complete({ id: close.id, ok: false, error: 'fixture failure' });
await assert.rejects(closing, /fixture failure/);
const timedOut = bridge.command('fixture-timeout', {}, 20);
const rejected = assert.rejects(timedOut, /trả lời/);
await delay(40);
await rejected;
assert.equal(bridge.complete({ id: 'missing', ok: true }), false);
// Read enabled state at import: a source server without the desktop host fails closed.
delete process.env.LDH_DESKTOP_TOKEN;
const source = await import('../src/desktop-browser.mjs?source');
await assert.rejects(source.open('facebook', 'https://example.com'), /Windows/);
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ldh-desktop-session-test-'));
process.env.LDH_DATA_DIR = temp;
try {
  const profiles = await import('../src/profiles.mjs');
  const config = await import('../src/config.mjs');
  config.ghiBiMatKenh('facebook', { cach: 'trinh-duyet', ten: 'Fixture', ma_tk: 'test-only' });
  assert.equal(profiles.daKetNoi('facebook'), false, 'Legacy Chrome session needs native sign-in');
  config.ghiBiMatKenh('facebook', { engine: 'webview2' });
  assert.equal(
    profiles.daKetNoi('facebook'),
    true,
    'Embedded session is ready for chat and posting',
  );
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
console.log(
  'Desktop transport OK: authentication, scope, CDP response, close, timeout, source guard.',
);
