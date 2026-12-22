// Local inbox, integrated from Inbox Local. No message is sent to a platform here.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DU_LIEU } from './config.mjs';
import * as HS from './profiles.mjs';

const MAX_BYTES = 32 * 1024 * 1024;
export const CHANNELS = ['local', 'zalo', 'facebook', 'shopee', 'tiktok'];
const fail = (message, status = 400) => {
  throw Object.assign(new Error(message), { trang: status });
};
const text = (value, max) => {
  if (value !== undefined && value !== null && typeof value !== 'string')
    fail('Nội dung phải là chữ.');
  const s = value || '';
  if (s.length > max) fail(`Nội dung vượt ${max} ký tự.`);
  return s;
};
const guid = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const date = (s) => typeof s === 'string' && Number.isFinite(Date.parse(s));
export function validateInbox(value) {
  if (
    !value ||
    value.version !== 1 ||
    !Array.isArray(value.conversations) ||
    !Array.isArray(value.templates)
  )
    fail('Định dạng hộp thư không hợp lệ.');
  if (value.conversations.length > 10000 || value.templates.length > 500)
    fail('Quá nhiều hội thoại hoặc mẫu trả lời.');
  const seen = new Set();
  const conversations = value.conversations.map((c) => {
    if (!c || !guid(c.id) || seen.has(c.id.toLowerCase()))
      fail('Mã hội thoại không hợp lệ hoặc trùng.');
    seen.add(c.id.toLowerCase());
    const name = text(c.name, 120).trim();
    if (
      !name ||
      !CHANNELS.includes(c.channel) ||
      !['open', 'pending', 'resolved'].includes(c.status) ||
      !date(c.updated) ||
      !Array.isArray(c.messages) ||
      c.messages.length > 50000
    )
      fail('Thông tin hội thoại không hợp lệ.');
    const messageIds = new Set();
    const messages = c.messages.map((m) => {
      if (
        !m ||
        !guid(m.id) ||
        messageIds.has(m.id.toLowerCase()) ||
        !date(m.at) ||
        !['incoming', 'outgoing', 'note'].includes(m.kind)
      )
        fail('Tin nhắn không hợp lệ.');
      messageIds.add(m.id.toLowerCase());
      const body = text(m.text, 20000);
      if (!body.trim()) fail('Nội dung không được để trống.');
      return { id: m.id, text: body, kind: m.kind, at: new Date(m.at).toISOString() };
    });
    return {
      id: c.id,
      name,
      channel: c.channel,
      phone: text(c.phone, 80),
      email: text(c.email, 180),
      tags: text(c.tags, 300),
      status: c.status,
      updated: new Date(c.updated).toISOString(),
      draft: text(c.draft, 20000),
      unread: Boolean(c.unread),
      starred: Boolean(c.starred),
      messages,
    };
  });
  seen.clear();
  const templates = value.templates.map((t) => {
    if (!t || !guid(t.id) || seen.has(t.id.toLowerCase()))
      fail('Mã mẫu trả lời không hợp lệ hoặc trùng.');
    seen.add(t.id.toLowerCase());
    const title = text(t.title, 100).trim(),
      body = text(t.text, 10000).trim();
    if (!title || !body) fail('Mẫu trả lời cần tên và nội dung.');
    return { id: t.id, title, text: body };
  });
  return {
    version: 1,
    revision: Number.isSafeInteger(value.revision) && value.revision >= 0 ? value.revision : 0,
    workspace: text(value.workspace, 80).trim() || 'Hộp thư',
    conversations,
    templates,
  };
}

export function createInboxStore(directory, profileLookup) {
  const folder = path.resolve(directory);
  const profile = (id) => {
    const p = profileLookup(id);
    if (!p || !/^[a-zA-Z0-9_-]{1,80}$/.test(p.id)) fail('Không thấy hồ sơ shop.', 404);
    return p;
  };
  const filename = (id) => path.join(folder, profile(id).id + '.json');
  const load = (id) => {
    const file = filename(id);
    if (!fs.existsSync(file))
      return {
        version: 1,
        revision: 0,
        workspace: profile(id).ten,
        conversations: [],
        templates: [],
      };
    try {
      if (fs.statSync(file).size > MAX_BYTES) fail('Tệp hộp thư quá lớn.');
      return validateInbox(JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')));
    } catch (e) {
      fail('Không đọc được hộp thư; tệp gốc được giữ nguyên. ' + e.message, 500);
    }
  };
  const save = (id, raw, expected) => {
    const current = load(id);
    if (!Number.isSafeInteger(expected) || expected !== current.revision)
      fail('Hộp thư đã thay đổi ở cửa sổ khác. Tải lại trước khi lưu.', 409);
    const next = validateInbox(raw);
    next.revision = current.revision + 1;
    const serialized = JSON.stringify(next, null, 2);
    if (Buffer.byteLength(serialized) > MAX_BYTES) fail('Dữ liệu hộp thư vượt 32 MB.', 413);
    fs.mkdirSync(folder, { recursive: true });
    const file = filename(id),
      temp = file + '.' + crypto.randomUUID() + '.tmp';
    try {
      fs.writeFileSync(temp, serialized, { flag: 'wx' });
      if (fs.existsSync(file)) fs.copyFileSync(file, file + '.bak');
      fs.renameSync(temp, file);
    } finally {
      if (fs.existsSync(temp)) fs.unlinkSync(temp);
    }
    return next;
  };
  const restore = (id, raw, expected, merge = false) => {
    const current = load(id),
      imported = validateInbox(raw);
    if (expected !== current.revision) fail('Dữ liệu đã thay đổi. Tải lại hộp thư.', 409);
    const archive = path.join(folder, 'backups');
    fs.mkdirSync(archive, { recursive: true });
    fs.writeFileSync(
      path.join(
        archive,
        profile(id).id + '-' + Date.now() + '-' + crypto.randomBytes(3).toString('hex') + '.json',
      ),
      JSON.stringify(current),
    );
    if (merge) {
      const ids = new Set(current.conversations.map((c) => c.id.toLowerCase()));
      const tids = new Set(current.templates.map((t) => t.id.toLowerCase()));
      imported.conversations = [
        ...current.conversations,
        ...imported.conversations.filter((c) => !ids.has(c.id.toLowerCase())),
      ];
      imported.templates = [
        ...current.templates,
        ...imported.templates.filter((t) => !tids.has(t.id.toLowerCase())),
      ];
      imported.workspace = current.workspace;
    }
    return save(id, imported, expected);
  };
  return { load, save, restore, folder };
}

export const store = createInboxStore(path.join(DU_LIEU, 'inbox'), HS.lay);
export function inboxChannels(id) {
  const hs = HS.lay(id);
  if (!hs) fail('Không thấy hồ sơ shop.', 404);
  return [...HS.bangKenh().values()]
    .filter((k) => k.ho_so === id && ['facebook', 'shopee', 'tiktok'].includes(k.nt))
    .map((k) => ({
      id: k.id,
      channel: k.nt,
      name: k.day_du || k.nhan,
      account: k.ten || '',
      connected: Boolean(k.ket_noi),
      browserSession: k.cach === 'trinh-duyet',
    }));
}
export function zaloSessionId(profileId) {
  if (!HS.lay(profileId)) fail('Không thấy hồ sơ shop.', 404);
  return 'zalo-' + crypto.createHash('sha256').update(profileId).digest('hex').slice(0, 8);
}
export function csvContacts(data) {
  const cell = (s) =>
    '"' + (/^[=+\-@\t\r]/.test(s || '') ? "'" : '') + String(s || '').replace(/"/g, '""') + '"';
  return (
    '\uFEFF' +
    [
      ['Tên', 'Kênh', 'Điện thoại', 'Email', 'Nhãn', 'Trạng thái'],
      ...data.conversations.map((c) => [c.name, c.channel, c.phone, c.email, c.tags, c.status]),
    ]
      .map((row) => row.map(cell).join(','))
      .join('\r\n')
  );
}
