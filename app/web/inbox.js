'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const channels = {
  local: { name: 'Trên máy', mark: 'L', detail: 'Hội thoại lưu trên máy' },
  zalo: { name: 'Zalo', mark: 'Z', detail: 'Trò chuyện Zalo Web' },
  facebook: { name: 'Facebook', mark: 'f', detail: 'Hộp thư Meta Business Suite' },
  shopee: { name: 'Shopee', mark: 'S', detail: 'Kênh Người Bán Shopee' },
  tiktok: { name: 'TikTok', mark: '♪', detail: 'Tin nhắn TikTok và TikTok Shop' },
};
const statusNames = { open: 'Đang mở', pending: 'Đang chờ', resolved: 'Đã xử lý' };
const profileId = new URLSearchParams(location.search).get('ho_so') || '';
const endpoint = (action = '') =>
  '/api/pc/inbox' + (action ? '/' + action : '') + '?ho_so=' + encodeURIComponent(profileId);
let platformAccounts = [],
  zaloKid = '',
  profileName = '';
let data,
  folder = '',
  screen = 'channels',
  selected = null,
  filter = 'all',
  channelFilter = 'all',
  query = '',
  contactsQuery = '',
  mode = 'note',
  toastTimer,
  saveQueue = Promise.resolve(),
  draftTimer;
const drafts = new Map();
let modalHandler;
const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const clone = (d) => JSON.parse(JSON.stringify(d));
async function request(action = '', body) {
  const response = await fetch(endpoint(action), {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-LDH': '1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      response.status === 404 && !action
        ? 'Thoát hẳn ứng dụng rồi mở lại để dùng Hộp thư vừa được tích hợp.'
        : result.loi || 'Không thực hiện được thao tác.',
    );
  return result;
}
async function download(action, filename) {
  const response = await fetch(endpoint(action));
  if (!response.ok) throw new Error('Không xuất được dữ liệu.');
  const blob = await response.blob();
  const href = URL.createObjectURL(blob),
    link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
  return true;
}
async function importInbox() {
  const file = await new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => resolve(input.files[0] || null);
    input.oncancel = () => resolve(null);
    input.click();
  });
  if (!file) return null;
  if (file.size > 32 * 1024 * 1024) throw new Error('Tệp vượt 32 MB.');
  const imported = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
  if (
    imported.version !== 1 ||
    !Array.isArray(imported.conversations) ||
    !Array.isArray(imported.templates)
  )
    throw new Error('Tệp không phải bản sao lưu hộp thư.');
  return new Promise((resolve) => {
    const dialog = $('#modal');
    let completed = false;
    dialog.addEventListener(
      'close',
      () => {
        if (!completed) resolve(null);
      },
      { once: true },
    );
    modal(
      'Nhập dữ liệu hộp thư',
      `<p>${imported.conversations.length} hội thoại và ${imported.templates.length} mẫu trả lời từ <b>${esc(file.name)}</b>.</p><div class="field"><label for="importMode">Cách nhập</label><select name="importMode" id="importMode"><option value="merge">Gộp vào hồ sơ này, giữ dữ liệu đang có</option><option value="replace">Thay dữ liệu hồ sơ này, lưu bản dự phòng trước</option></select><small>File nguồn được giữ nguyên. Tin nhắn không được gửi lên nền tảng.</small></div>`,
      async (form) => {
        const result = await request('restore', {
          data: imported,
          revision: data.revision,
          merge: form.get('importMode') === 'merge',
        });
        completed = true;
        resolve(result);
      },
      'Nhập dữ liệu',
    );
  });
}
async function openChannel(channel, scope = '') {
  const state = await request();
  platformAccounts = state.channels || [];
  if (channel === 'zalo') {
    if (window.LdhInlineChat) {
      window.LdhInlineChat.remember(state.zaloKid || 'zalo');
      screen = 'channels';
      render();
      return;
    }
    return request('open-channel', { channel });
  }
  const accounts = platformAccounts.filter((c) => c.channel === channel);
  if (!accounts.length)
    throw new Error(
      'Shop này chưa có kênh ' + channels[channel].name + '. Thêm kênh ở Cài đặt của ứng dụng.',
    );
  const open = async (kid) => {
    if (window.LdhInlineChat) {
      window.LdhInlineChat.remember(kid, scope);
      screen = 'channels';
      render();
      return;
    }
    await request('open-channel', { channel, kid, ...(scope ? { scope } : {}) });
    toast('Đã mở chat ngay trong ứng dụng, cùng phiên đăng video.');
  };
  if (accounts.length === 1) return open(accounts[0].id);
  modal(
    'Chọn tài khoản ' + channels[channel].name,
    `<div class="field"><label for="accountPick">Kênh của ${esc(profileName)}</label><select name="kid" id="accountPick">${accounts.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}${c.account ? ' · ' + esc(c.account) : ''}</option>`).join('')}</select></div>`,
    async (form) => open(String(form.get('kid'))),
    'Mở chat',
  );
  return true;
}
async function rpc(cmd, args = {}) {
  switch (cmd) {
    case 'load': {
      const result = await request();
      platformAccounts = result.channels || [];
      zaloKid = result.zaloKid || '';
      profileName = result.profile;
      return result;
    }
    case 'save':
      return request('save', args);
    case 'export':
      return download(
        'export',
        'LUU-DINH-HUNG-inbox-' + new Date().toISOString().slice(0, 10) + '.json',
      );
    case 'csv':
      return download('csv', 'Lien-he.csv');
    case 'import':
      return importInbox();
    case 'openFolder':
      return request('open-folder', {});
    case 'openChannel':
      return openChannel(args.channel, args.scope || '');
    case 'copy':
      await navigator.clipboard.writeText(args.text);
      return true;
    default:
      throw new Error('Thao tác không được hỗ trợ.');
  }
}
function toast(text, error = false) {
  clearTimeout(toastTimer);
  const el = $('#toast');
  el.textContent = text;
  el.className = 'visible' + (error ? ' error' : '');
  toastTimer = setTimeout(() => (el.className = ''), 4400);
}
function saved(text = 'Đã lưu trên máy', error = false) {
  $('#saveState').textContent = text;
  $('#saveState').className = error ? 'save-error' : '';
}
function mutate(fn, redraw = true) {
  const operation = saveQueue.then(async () => {
    const next = clone(data);
    fn(next);
    saved('Đang lưu…');
    data = await rpc('save', { data: next, revision: data.revision });
    saved();
    if (redraw) render();
    return data;
  });
  saveQueue = operation.catch((e) => {
    saved('Chưa lưu được dữ liệu', true);
    toast(e.message, true);
  });
  return operation;
}
function current() {
  return data.conversations.find((c) => c.id === selected);
}
function initials(name) {
  const a = name.trim().split(/\s+/);
  return (a.length > 1 ? a[0][0] + a[a.length - 1][0] : a[0].slice(0, 2)).toUpperCase();
}
function avatar(c, large = false) {
  const n = [...c.name].reduce((a, b) => a + b.charCodeAt(0), 0) % 4;
  return `<span class="avatar a${n}">${esc(initials(c.name))}${large ? '' : mark(c.channel)}</span>`;
}
function mark(channel) {
  const c = channels[channel] || channels.local;
  return `<span class="channel-mark ${esc(channel)}">${c.mark}</span>`;
}
function stamp(s, full = false) {
  const d = new Date(s);
  return full
    ? d.toLocaleString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        day: '2-digit',
        month: '2-digit',
      })
    : d.toDateString() === new Date().toDateString()
      ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}
function tags(s) {
  return (s || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}
function matches(c, q) {
  const haystack = [c.name, c.phone, c.email, c.tags, ...c.messages.map((m) => m.text)]
    .join(' ')
    .toLocaleLowerCase('vi');
  return haystack.includes(q.toLocaleLowerCase('vi'));
}
function visibleConversations() {
  return data.conversations
    .filter(
      (c) =>
        (filter === 'all' ||
          (filter === 'unread' && c.unread) ||
          (filter === 'starred' && c.starred) ||
          c.status === filter) &&
        (channelFilter === 'all' || c.channel === channelFilter) &&
        matches(c, query),
    )
    .sort((a, b) => b.updated.localeCompare(a.updated));
}
function heading(title, sub, right = '') {
  return `<div class="page-heading"><div><span class="eyebrow">KHÔNG GIAN CỦA BẠN</span><h1>${title}</h1><p class="subtext">${sub}</p></div>${right}</div>`;
}
function stats() {
  return `<div class="heading-stats"><div class="stat"><strong>${data.conversations
    .filter((c) => c.status === 'open')
    .length.toString()
    .padStart(
      2,
      '0',
    )}</strong><span>Hội thoại<br>đang mở</span></div><div class="stat"><strong>${data.conversations
    .filter((c) => c.unread)
    .length.toString()
    .padStart(
      2,
      '0',
    )}</strong><span>Hội thoại<br>chưa đọc</span></div><div class="stat"><strong>${data.conversations
    .filter((c) => c.status === 'resolved')
    .length.toString()
    .padStart(2, '0')}</strong><span>Hội thoại<br>đã xử lý</span></div></div>`;
}
function render() {
  if (!data) return;
  document.body.classList.toggle('live-chat-active', screen === 'channels');
  $('#workspaceName').textContent = profileName || data.workspace;
  $('#totalBadge').textContent = data.conversations.filter((c) => c.unread).length;
  $('#footerCount').textContent =
    `${data.conversations.length} hội thoại · ${data.conversations.reduce((n, c) => n + c.messages.length, 0)} nội dung đã lưu`;
  $$('.nav').forEach((b) => b.classList.toggle('active', b.dataset.view === screen));
  $('#pageTitle').textContent = {
    inbox: 'Ghi chú đã lưu',
    contacts: 'Liên hệ',
    channels: 'Chat trực tiếp',
    templates: 'Mẫu trả lời',
    settings: 'Cài đặt & dữ liệu',
  }[screen];
  $('#newTop').textContent = screen === 'templates' ? '＋ Mẫu trả lời' : '＋ Hội thoại mới';
  $('#newTop').hidden = screen === 'channels';
  $('#content').innerHTML = {
    inbox: inboxView,
    contacts: contactsView,
    channels: channelsView,
    templates: templatesView,
    settings: settingsView,
  }[screen]();
  if (screen === 'channels' && window.LdhInlineChat) {
    const container = document.getElementById('inline-chat');
    container.dataset.zaloKid = zaloKid;
    window.LdhInlineChat.mount(container, platformAccounts);
  }
  if (screen === 'inbox') {
    renderList();
    renderThread();
  }
  document.body.classList.toggle('thread-open', screen === 'inbox' && Boolean(selected));
}
function $$(s, r = document) {
  return [...r.querySelectorAll(s)];
}
function inboxView() {
  return (
    heading('Hộp thư', 'Một nơi để sắp xếp hội thoại và chăm sóc khách hàng.', stats()) +
    `<div class="inbox-layout"><div class="conversation-list"><div class="list-top"><div class="search"><span>⌕</span><input id="searchConversations" placeholder="Tìm tên, số điện thoại, nội dung…" aria-label="Tìm hội thoại" value="${esc(query)}"></div><div class="list-filters">${[
      ['all', 'Tất cả'],
      ['unread', 'Chưa đọc'],
      ['starred', '★'],
    ]
      .map(
        ([v, n]) =>
          `<button class="filter ${filter === v ? 'active' : ''}" data-filter="${v}">${n}</button>`,
      )
      .join(
        '',
      )}<select id="channelFilter" class="list-channel" aria-label="Lọc theo kênh"><option value="all">Mọi kênh</option>${Object.entries(
      channels,
    )
      .map(
        ([k, c]) =>
          `<option value="${k}" ${channelFilter === k ? 'selected' : ''}>${c.name}</option>`,
      )
      .join('')}</select></div><div class="list-filters status-filters">${[
      ['open', 'Đang mở'],
      ['pending', 'Đang chờ'],
      ['resolved', 'Đã xử lý'],
    ]
      .map(
        ([v, n]) =>
          `<button class="filter ${filter === v ? 'active' : ''}" data-filter="${v}">${n}</button>`,
      )
      .join(
        '',
      )}</div></div><div class="list-label"><span>HỘI THOẠI <span id="listCount"></span></span><span>MỚI NHẤT ↓</span></div><div class="list-items" id="listItems"></div></div><div id="thread" class="thread"></div><aside id="profile" class="profile"></aside></div>`
  );
}
function renderList() {
  const list = visibleConversations();
  $('#listCount').textContent = `(${list.length})`;
  $('#listItems').innerHTML =
    list
      .map((c) => {
        const last = c.messages[c.messages.length - 1];
        return `<button class="conversation ${selected === c.id ? 'selected' : ''}" data-select="${c.id}">${avatar(c)}<div class="conversation-info"><div class="conversation-top"><span class="conversation-name">${esc(c.name)}</span><span class="conversation-time">${stamp(c.updated)}</span></div><div class="preview">${last ? (last.kind === 'note' ? 'Ghi chú: ' : '') + esc(last.text) : 'Chưa có nội dung · Thêm ghi chép đầu tiên'}</div><div class="conversation-bottom"><span class="badge ${c.status}">${statusNames[c.status]}</span>${c.unread ? '<span class="unread-dot"></span>' : c.starred ? '<span style="color:inherit">★</span>' : ''}</div></div></button>`;
      })
      .join('') ||
    `<div class="empty-list"><strong>${data.conversations.length ? 'Không có kết quả' : 'Hộp thư đang trống'}</strong>${data.conversations.length ? 'Thử từ khóa hoặc bộ lọc khác.' : 'Tạo hội thoại đầu tiên để bắt đầu.'}</div>`;
}
function renderThread() {
  const c = current();
  if (!c) {
    $('#thread').innerHTML =
      `<div class="empty"><div class="empty-icon">▤</div><span class="eyebrow">LUU DINH HUNG · HỘP THƯ</span><h2 style="margin-top:12px">Hộp thư, ngay trên máy của bạn.</h2><p>Tạo hội thoại, lưu thông tin khách hàng và ghi chép công việc. Mở các kênh để trao đổi trực tiếp với khách hàng.</p><div class="actions"><button class="btn primary" data-action="new">＋ Tạo hội thoại</button><button class="btn" data-view="channels">Mở các kênh ↗</button></div><p style="font-size:10px;margin-top:22px">Mới bắt đầu? <button class="btn quiet small" data-action="sample">Khám phá với dữ liệu mẫu</button></p></div>`;
    $('#profile').innerHTML =
      `<div class="profile-title">GÓC LÀM VIỆC</div><div class="profile-section"><h4>ĐƠN GIẢN & RIÊNG TƯ</h4><p class="subtext">Giao diện và dữ liệu đều nằm trên máy. Không cần tài khoản Hộp thư.</p></div><div class="profile-section"><h4>BẮT ĐẦU TRONG 3 BƯỚC</h4><p class="subtext">01 · Mở kênh làm việc<br><br>02 · Tạo thông tin liên hệ<br><br>03 · Lưu ghi chú và lịch sử</p></div><div class="profile-section"><h4>LUÔN CHỦ ĐỘNG</h4><p class="subtext">Sao lưu bất cứ lúc nào. Mở lại ứng dụng, dữ liệu của bạn vẫn ở đây.</p></div>`;
    return;
  }
  const draft = drafts.has(c.id) ? drafts.get(c.id) : c.draft || '';
  $('#thread').innerHTML =
    `<div class="thread-head"><button class="btn quiet mobile-back" data-action="backToList" aria-label="Về danh sách hội thoại">←</button>${avatar(c, true)}<div class="thread-title"><b>${esc(c.name)}</b><small>${channels[c.channel].name} <span>·</span> Lưu trữ cục bộ</small></div><div class="thread-actions"><button class="icon-button ${c.starred ? 'starred' : ''}" data-action="star" title="Đánh dấu ưu tiên" aria-label="Đánh dấu ưu tiên">${c.starred ? '★' : '☆'}</button><select id="statusSelect" aria-label="Trạng thái hội thoại">${Object.entries(
      statusNames,
    )
      .map(([k, v]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${v}</option>`)
      .join(
        '',
      )}</select>${c.channel !== 'local' ? `<button class="btn small" data-open="${c.channel}">Mở kênh ↗</button>` : ''}</div></div><div class="thread-notice"><span>ⓘ</span> Lịch sử tại đây được nhập thủ công. Trao đổi thật trong cửa sổ của kênh.</div><div class="messages" id="messages">${c.messages.length ? c.messages.map((m) => `<div class="message ${m.kind}"><div class="bubble">${esc(m.text)}</div><div class="message-meta">${m.kind === 'note' ? 'Ghi chú nội bộ' : m.kind === 'incoming' ? 'Khách hàng · Nhập thủ công' : 'Bản ghi trả lời · Chưa gửi qua kênh'} &nbsp;·&nbsp; ${stamp(m.at, true)}</div></div>`).join('') : '<div class="empty"><div class="empty-icon">☰</div><h2>Bắt đầu lịch sử hội thoại</h2><p>Ghi lại thông tin khách hàng, nội dung trao đổi hoặc việc cần làm.</p></div>'}</div><div class="composer"><div class="composer-tabs">${[
      ['note', 'Ghi chú nội bộ'],
      ['incoming', 'Tin khách gửi'],
      ['outgoing', 'Bản ghi trả lời'],
    ]
      .map(
        ([k, n]) => `<button data-mode="${k}" class="${mode === k ? 'active' : ''}">${n}</button>`,
      )
      .join(
        '',
      )}</div><textarea id="composerText" maxlength="20000" placeholder="${mode === 'note' ? 'Thêm ghi chú cho hội thoại…' : mode === 'incoming' ? 'Nhập nội dung khách đã gửi trên kênh…' : 'Soạn và lưu bản ghi trả lời…'}" aria-label="Nội dung hội thoại">${esc(draft)}</textarea><div class="composer-bottom"><div class="composer-tools"><select id="templatePicker" aria-label="Chọn mẫu trả lời"><option value="">▧ Mẫu trả lời</option>${data.templates.map((t) => `<option value="${t.id}">${esc(t.title)}</option>`).join('')}</select><button class="btn quiet small" data-action="copyDraft" title="Sao chép để dán vào kênh">Sao chép</button></div><button class="btn primary" id="saveMessage">Lưu ${mode === 'note' ? 'ghi chú' : 'nội dung'} &nbsp;↵</button></div><div class="composer-hint">Ctrl + Enter để lưu · Nội dung được lưu trên máy, không tự gửi tới khách hàng.</div></div>`;
  const box = $('#messages');
  box.scrollTop = box.scrollHeight;
  $('#profile').innerHTML =
    `<div class="profile-title">THÔNG TIN LIÊN HỆ <button class="btn quiet small" data-action="edit">Sửa</button></div><div class="profile-person">${avatar(c, true)}<b>${esc(c.name)}</b><small>${channels[c.channel].name} · ${statusNames[c.status]}</small></div><div class="profile-section"><h4>THÔNG TIN CƠ BẢN</h4><div class="detail-row"><small>Điện thoại</small><div>${esc(c.phone) || 'Chưa có thông tin'}</div></div><div class="detail-row"><small>Email</small><div>${esc(c.email) || 'Chưa có thông tin'}</div></div><div class="detail-row"><small>Cập nhật gần nhất</small><div>${stamp(c.updated, true)}</div></div></div><div class="profile-section"><h4>NHÃN HỘI THOẠI</h4><div class="tags">${
      tags(c.tags)
        .map((t) => `<span class="tag">${esc(t)}</span>`)
        .join('') || '<span class="subtext">Chưa có nhãn</span>'
    }</div></div><div class="profile-section"><h4>THAO TÁC</h4><button class="btn small" data-action="unread">Đánh dấu chưa đọc</button><br><button class="btn quiet small" style="margin-top:13px" data-action="deleteConversation">Xóa hội thoại</button></div>`;
}
function channelsView() {
  return '<div id="inline-chat" class="inline-chat"></div>';
}
function contactsView() {
  const list = data.conversations
    .filter((c) => matches(c, contactsQuery))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  return (
    heading(
      'Liên hệ',
      `${data.conversations.length} hồ sơ gắn với hội thoại trong không gian của bạn.`,
      `<button class="btn" data-action="csv">↓ Xuất danh bạ CSV</button>`,
    ) +
    `<div class="scroll-page"><div class="table-card"><div class="table-toolbar"><div class="search"><span>⌕</span><input id="contactsSearch" placeholder="Tìm tên, điện thoại, email…" aria-label="Tìm liên hệ" value="${esc(contactsQuery)}"></div><button class="btn small" data-action="new">＋ Thêm liên hệ</button></div><table><thead><tr><th>KHÁCH HÀNG</th><th>KÊNH</th><th>ĐIỆN THOẠI</th><th>NHÃN</th><th>TRẠNG THÁI</th><th></th></tr></thead><tbody>${
      list
        .map(
          (c) =>
            `<tr><td><div class="person">${avatar(c, true)}${esc(c.name)}</div></td><td>${channels[c.channel].name}</td><td>${esc(c.phone) || '—'}</td><td>${
              tags(c.tags)
                .slice(0, 2)
                .map((t) => `<span class="tag">${esc(t)}</span>`)
                .join(' ') || '—'
            }</td><td><span class="badge ${c.status}">${statusNames[c.status]}</span></td><td><button class="btn quiet small" data-contact="${c.id}">Xem →</button></td></tr>`,
        )
        .join('') ||
      '<tr><td colspan="6" style="padding:60px;text-align:center">Chưa có liên hệ phù hợp. Thêm một liên hệ để bắt đầu.</td></tr>'
    }</tbody></table></div></div>`
  );
}
function templatesView() {
  return (
    heading(
      'Mẫu trả lời',
      'Lưu những nội dung thường dùng, chọn nhanh trong từng hội thoại.',
      `<button class="btn primary" data-action="newTemplate">＋ Thêm mẫu</button>`,
    ) +
    `<div class="scroll-page">${data.templates.length ? data.templates.map((t) => `<article class="template-card"><h3>${esc(t.title)}<span><button class="btn quiet small" data-edit-template="${t.id}">Chỉnh sửa</button><button class="btn quiet small" data-delete-template="${t.id}">Xóa</button></span></h3><p>${esc(t.text)}</p></article>`).join('') : '<div class="empty"><div class="empty-icon">▧</div><h2>Soạn nhanh hơn, từ lần tiếp theo.</h2><p>Tạo mẫu chào khách, tư vấn sản phẩm hoặc thông báo giao hàng để sử dụng lại.</p><button class="btn primary" data-action="newTemplate">＋ Tạo mẫu đầu tiên</button></div>'}</div>`
  );
}
function settingsView() {
  return (
    heading('Cài đặt & dữ liệu', 'Bạn giữ toàn quyền với không gian và dữ liệu của mình.') +
    `<div class="scroll-page"><div class="settings-grid"><article class="card"><h3>Hồ sơ shop đang làm việc</h3><p><b>${esc(profileName)}</b></p><p>Đổi shop bằng nút chọn hồ sơ trên đầu ứng dụng. Mỗi shop có hộp thư và mẫu trả lời riêng.</p></article><article class="card"><h3>Dữ liệu trên máy</h3><p>Hội thoại và mẫu trả lời nằm trong tệp cục bộ, có bản dự phòng sau mỗi lần lưu.</p><code class="path">${esc(folder)}</code><button class="btn" data-action="folder">Mở thư mục dữ liệu ↗</button></article><article class="card"><h3>Sao lưu & nhập dữ liệu</h3><p>Xuất một tệp JSON để chuyển máy hoặc giữ bản sao. Nhập file inbox.json từ Inbox Local hoặc bản sao lưu. Có thể gộp dữ liệu; bản hiện tại luôn được lưu dự phòng trước khi nhập.</p><div style="display:flex;gap:8px"><button class="btn primary" data-action="backup">↓ Sao lưu dữ liệu</button><button class="btn" data-action="restore">↑ Nhập JSON</button></div></article><article class="card"><h3>Khám phá & bắt đầu</h3><p>Thêm 4 hội thoại minh họa được gắn nhãn “Dữ liệu mẫu” để thử thao tác. Dữ liệu thật hiện có được giữ nguyên.</p><button class="btn" data-action="sample">＋ Thêm dữ liệu mẫu</button><button class="btn quiet" data-action="removeSamples">Xóa dữ liệu mẫu</button></article><article class="card" style="grid-column:1/-1"><h3>Về Hộp thư tích hợp</h3><p>Giao diện, tìm kiếm, quản lý liên hệ, ghi chú và mẫu trả lời hoạt động ngoại tuyến. Mở kênh trực tuyến cần Internet và tài khoản của chính nền tảng. Chat trực tiếp hoạt động ngay trong cửa sổ ứng dụng Windows. Các kênh dùng chung phiên đăng nhập với đăng video. Mục ghi chú lưu riêng trên máy; nội dung ghi chú không tự gửi cho khách.</p><p style="margin-top:12px">Nguồn tham khảo luồng sử dụng: Chatwoot và Ferdium trên GitHub. Tính năng được tích hợp từ Inbox Local vào cùng ứng dụng.</p></article></div></div>`
  );
}
function modal(title, html, handler, label = 'Lưu') {
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = html;
  $('#modalSubmit').textContent = label;
  modalHandler = handler;
  $('#modal').showModal();
  requestAnimationFrame(() => $('#modalBody input, #modalBody textarea')?.focus());
}
function field(label, name, value = '', type = 'text', max = 180, required = false) {
  return `<div class="field"><label for="field-${name}">${label}</label><input id="field-${name}" name="${name}" type="${type}" maxlength="${max}" value="${esc(value)}" ${required ? 'required' : ''}></div>`;
}
function conversationModal(c = null) {
  const existing = c?.id;
  modal(
    existing ? 'Chỉnh sửa liên hệ' : 'Hội thoại mới',
    field('Tên khách hàng / liên hệ', 'name', c?.name, 'text', 120, true) +
      `<div class="field"><label for="field-channel">Kênh</label><select name="channel" id="field-channel">${Object.entries(
        channels,
      )
        .map(
          ([k, v]) =>
            `<option value="${k}" ${k === (c?.channel || 'local') ? 'selected' : ''}>${v.name}</option>`,
        )
        .join(
          '',
        )}</select><small>Đây là hồ sơ local. Việc tạo hồ sơ không tự kết nối tài khoản nền tảng.</small></div><div class="field-row">${field('Điện thoại', 'phone', c?.phone, 'text', 80)}${field('Email', 'email', c?.email, 'email', 180)}</div>${field('Nhãn (cách nhau bằng dấu phẩy)', 'tags', c?.tags, 'text', 300)}`,
    async (form) => {
      const name = String(form.get('name')).trim();
      if (!name) throw new Error('Vui lòng nhập tên liên hệ.');
      const id = existing || uuid();
      await mutate((d) => {
        let target = d.conversations.find((x) => x.id === id);
        if (!target) {
          target = {
            id,
            name,
            channel: 'local',
            status: 'open',
            unread: false,
            starred: false,
            messages: [],
            draft: '',
            updated: now(),
          };
          d.conversations.push(target);
        }
        Object.assign(target, {
          name,
          channel: String(form.get('channel')),
          phone: String(form.get('phone') || '').trim(),
          email: String(form.get('email') || '').trim(),
          tags: String(form.get('tags') || '').trim(),
          updated: now(),
        });
      }, false);
      selected = id;
      screen = 'inbox';
      filter = 'all';
      channelFilter = 'all';
      query = '';
      render();
      toast(existing ? 'Đã cập nhật liên hệ' : 'Đã tạo hội thoại trên máy');
    },
    existing ? 'Lưu thay đổi' : 'Tạo hội thoại',
  );
}
function templateModal(t = null) {
  modal(
    t ? 'Chỉnh sửa mẫu' : 'Mẫu trả lời mới',
    field('Tên mẫu', 'title', t?.title, 'text', 100, true) +
      `<div class="field"><label for="templateText">Nội dung</label><textarea id="templateText" name="text" maxlength="10000" required>${esc(t?.text || '')}</textarea></div>`,
    async (form) => {
      const title = String(form.get('title')).trim(),
        text = String(form.get('text')).trim();
      if (!title || !text) throw new Error('Nhập tên và nội dung mẫu.');
      await mutate((d) => {
        if (t)
          Object.assign(
            d.templates.find((x) => x.id === t.id),
            { title, text },
          );
        else d.templates.push({ id: uuid(), title, text });
      });
      toast('Đã lưu mẫu trả lời');
    },
  );
}
function confirmModal(title, text, action) {
  modal(
    title,
    `<p style="color:#8492a8;font-size:12px;line-height:1.9;margin-bottom:19px">${esc(text)}</p>`,
    action,
    'Xác nhận',
  );
}
async function choose(id) {
  await flushDraft();
  selected = id;
  render();
  const c = current();
  if (c?.unread)
    await mutate((d) => (d.conversations.find((x) => x.id === id).unread = false), false).then(
      () => {
        if (screen === 'inbox') renderList();
        $('#totalBadge').textContent = data.conversations.filter((x) => x.unread).length;
      },
    );
}
function persistDraft(id, text) {
  return mutate((d) => {
    const c = d.conversations.find((x) => x.id === id);
    if (c) c.draft = text;
  }, false);
}
async function saveMessage() {
  const c = current();
  if (!c) return;
  const text = ($('#composerText').value || '').trim();
  if (!text) {
    toast('Nhập nội dung trước khi lưu.');
    return;
  }
  const id = c.id,
    kind = mode,
    button = $('#saveMessage'),
    input = $('#composerText');
  button.disabled = true;
  input.disabled = true;
  try {
    clearTimeout(draftTimer);
    await mutate((d) => {
      const target = d.conversations.find((x) => x.id === id);
      target.messages.push({ id: uuid(), text, kind, at: now() });
      target.updated = now();
      target.draft = '';
    }, false);
    drafts.delete(id);
    if (selected === id && screen === 'inbox') {
      renderThread();
      renderList();
    }
    $('#footerCount').textContent =
      `${data.conversations.length} hội thoại · ${data.conversations.reduce((n, x) => n + x.messages.length, 0)} nội dung đã lưu`;
    toast(kind === 'note' ? 'Đã lưu ghi chú trên máy' : 'Đã lưu bản ghi trên máy');
  } finally {
    if (button.isConnected) button.disabled = false;
    if (input.isConnected) input.disabled = false;
  }
}
async function addSamples() {
  if (data.conversations.some((c) => tags(c.tags).includes('Dữ liệu mẫu'))) {
    toast('Dữ liệu mẫu đã có trong hộp thư.');
    return;
  }
  const examples = [
    [
      'zalo',
      'Nguyễn Minh Anh',
      'Khách hỏi về thời gian giao hàng.',
      'Xin chào shop, đơn hàng đặt hôm nay thì bao giờ nhận được?',
      'Đã tư vấn giao hàng dự kiến 2–3 ngày.',
    ],
    [
      'facebook',
      'Trần Hoàng Nam',
      'Khách cần tư vấn sản phẩm.',
      'Shop còn sản phẩm màu đen không ạ?',
      'Kiểm tra tồn kho trước khi trả lời khách.',
    ],
    [
      'shopee',
      'Lê Thùy Linh',
      'Theo dõi đơn hàng trên Shopee.',
      'Mình muốn kiểm tra tình trạng đơn hàng.',
      'Đã ghi nhận yêu cầu kiểm tra đơn.',
    ],
    [
      'tiktok',
      'Phạm Đức Huy',
      'Khách hỏi chính sách đổi trả.',
      'Sản phẩm có hỗ trợ đổi kích cỡ không?',
      'Cần gửi hướng dẫn đổi hàng cho khách.',
    ],
  ];
  const first = uuid();
  await mutate((d) => {
    examples.forEach(([channel, name, summary, incoming, note], i) =>
      d.conversations.push({
        id: i === 0 ? first : uuid(),
        name,
        channel,
        phone: '',
        email: '',
        tags: 'Dữ liệu mẫu, ' + (i === 0 ? 'Cần phản hồi' : 'Tư vấn'),
        status: i === 2 ? 'resolved' : i === 1 ? 'pending' : 'open',
        unread: i === 0,
        starred: i === 0,
        updated: new Date(Date.now() - i * 3600000).toISOString(),
        draft: '',
        messages: [
          {
            id: uuid(),
            kind: 'incoming',
            text: incoming,
            at: new Date(Date.now() - 7200000).toISOString(),
          },
          {
            id: uuid(),
            kind: 'note',
            text: note + ' (Minh họa)',
            at: new Date(Date.now() - 3600000).toISOString(),
          },
        ],
      }),
    );
    if (!d.templates.length)
      d.templates.push(
        {
          id: uuid(),
          title: 'Chào khách hàng',
          text: 'Chào bạn, cảm ơn bạn đã liên hệ. Mình có thể hỗ trợ bạn thông tin gì ạ?',
        },
        {
          id: uuid(),
          title: 'Kiểm tra đơn hàng',
          text: 'Bạn cho mình xin mã đơn hàng để kiểm tra và hỗ trợ nhé.',
        },
      );
  }, false);
  selected = first;
  screen = 'inbox';
  filter = 'all';
  query = '';
  channelFilter = 'all';
  render();
  toast('Đã thêm 4 hội thoại minh họa');
}
async function backup() {
  await flushDraft();
  await saveQueue;
  if (await rpc('export')) toast('Đã xuất bản sao lưu');
}
async function flushDraft() {
  clearTimeout(draftTimer);
  const c = current();
  if (c && drafts.has(c.id) && drafts.get(c.id) !== c.draft)
    await persistDraft(c.id, drafts.get(c.id));
}
async function act(action) {
  const c = current();
  switch (action) {
    case 'backToList':
      await flushDraft();
      selected = null;
      render();
      break;
    case 'new':
      conversationModal();
      break;
    case 'edit':
      if (c) conversationModal(c);
      break;
    case 'backup':
      await backup();
      break;
    case 'restore': {
      await flushDraft();
      await saveQueue;
      const imported = await rpc('import');
      if (imported) {
        data = imported;
        selected = null;
        drafts.clear();
        render();
        toast('Đã nhập dữ liệu hộp thư');
      }
      break;
    }
    case 'csv':
      await saveQueue;
      if (await rpc('csv')) toast('Đã xuất danh bạ CSV');
      break;
    case 'folder':
      await rpc('openFolder');
      break;
    case 'newTemplate':
      templateModal();
      break;
    case 'sample':
      await addSamples();
      break;
    case 'removeSamples':
      confirmModal(
        'Xóa dữ liệu mẫu?',
        'Chỉ các hội thoại có nhãn “Dữ liệu mẫu” sẽ bị xóa.',
        async () => {
          await mutate((d) => {
            d.conversations = d.conversations.filter((x) => !tags(x.tags).includes('Dữ liệu mẫu'));
          });
          if (!current()) {
            selected = null;
            render();
          }
          toast('Đã xóa hội thoại mẫu');
        },
      );
      break;
    case 'star':
      if (c)
        await mutate((d) => {
          const x = d.conversations.find((x) => x.id === c.id);
          x.starred = !x.starred;
        });
      break;
    case 'unread':
      if (c) {
        await mutate((d) => (d.conversations.find((x) => x.id === c.id).unread = true));
        toast('Đã đánh dấu chưa đọc');
      }
      break;
    case 'copyDraft': {
      const text = $('#composerText')?.value.trim();
      if (text) {
        await rpc('copy', { text });
        toast('Đã sao chép. Bạn có thể dán vào kênh để gửi.');
      } else toast('Chưa có nội dung để sao chép.');
      break;
    }
    case 'deleteConversation':
      if (c)
        confirmModal(
          'Xóa hội thoại?',
          `Xóa hồ sơ và toàn bộ lịch sử của ${c.name} khỏi hộp thư local?`,
          async () => {
            await mutate((d) => {
              d.conversations = d.conversations.filter((x) => x.id !== c.id);
            }, false);
            drafts.delete(c.id);
            selected = null;
            render();
            toast('Đã xóa hội thoại');
          },
        );
      break;
  }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  try {
    if (b.dataset.view) {
      await flushDraft();
      screen = b.dataset.view;
      render();
    } else if (b.dataset.select) await choose(b.dataset.select);
    else if (b.dataset.contact) {
      await flushDraft();
      screen = 'inbox';
      filter = 'all';
      channelFilter = 'all';
      query = '';
      await choose(b.dataset.contact);
    } else if (b.dataset.filter) {
      filter = b.dataset.filter;
      render();
    } else if (b.dataset.mode) {
      mode = b.dataset.mode;
      renderThread();
      $('#composerText')?.focus();
    } else if (b.dataset.open) {
      b.disabled = true;
      await rpc('openChannel', { channel: b.dataset.open, scope: b.dataset.scope || '' });
      b.disabled = false;
    } else if (b.dataset.action) await act(b.dataset.action);
    else if (b.dataset.editTemplate)
      templateModal(data.templates.find((t) => t.id === b.dataset.editTemplate));
    else if (b.dataset.deleteTemplate)
      confirmModal(
        'Xóa mẫu trả lời?',
        'Mẫu này sẽ được xóa khỏi thư viện trả lời nhanh.',
        async () => {
          await mutate((d) => {
            d.templates = d.templates.filter((t) => t.id !== b.dataset.deleteTemplate);
          });
          toast('Đã xóa mẫu');
        },
      );
    else if (b.id === 'saveMessage') await saveMessage();
    else if (b.id === 'newTop') screen === 'templates' ? templateModal() : conversationModal();
    else if (b.id === 'backupTop') await backup();
    else if (b.id === 'closeModal' || b.id === 'cancelModal') $('#modal').close();
  } catch (err) {
    b.disabled = false;
    toast(err.message, true);
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'searchConversations') {
    query = e.target.value;
    renderList();
  }
  if (e.target.id === 'contactsSearch') {
    contactsQuery = e.target.value;
    const pos = e.target.selectionStart;
    $('#content').innerHTML = contactsView();
    $('#contactsSearch').focus();
    $('#contactsSearch').setSelectionRange(pos, pos);
  }
  if (e.target.id === 'composerText' && current()) {
    const id = selected,
      text = e.target.value;
    drafts.set(id, text);
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => persistDraft(id, text).catch(() => {}), 500);
  }
});
document.addEventListener('change', async (e) => {
  try {
    if (e.target.id === 'channelFilter') {
      channelFilter = e.target.value;
      renderList();
    }
    if (e.target.id === 'statusSelect') {
      const id = selected,
        status = e.target.value;
      await mutate((d) => {
        const c = d.conversations.find((x) => x.id === id);
        c.status = status;
        c.updated = now();
      });
    }
    if (e.target.id === 'templatePicker' && e.target.value) {
      const t = data.templates.find((t) => t.id === e.target.value);
      const box = $('#composerText');
      box.value = t.text;
      box.dispatchEvent(new Event('input', { bubbles: true }));
      box.focus();
    }
  } catch (err) {
    toast(err.message, true);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === 'Enter' && e.target.id === 'composerText') {
    e.preventDefault();
    if (!$('#saveMessage').disabled) saveMessage().catch((err) => toast(err.message, true));
  }
});
$('#modalForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const b = $('#modalSubmit');
  b.disabled = true;
  try {
    await modalHandler(new FormData(e.target));
    $('#modal').close();
  } catch (err) {
    toast(err.message, true);
  } finally {
    b.disabled = false;
  }
});
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'workspaceForm') return;
  e.preventDefault();
  const name = $('#workspaceInput').value.trim();
  if (!name) {
    toast('Nhập tên không gian.');
    return;
  }
  try {
    await mutate((d) => (d.workspace = name));
    toast('Đã đổi tên không gian');
  } catch {}
});
async function init() {
  try {
    const result = await rpc('load');
    data = result.data;
    folder = result.folder;
    selected =
      data.conversations.slice().sort((a, b) => b.updated.localeCompare(a.updated))[0]?.id || null;
    $('#quickChannels').innerHTML = Object.entries(channels)
      .filter(([k]) => k !== 'local')
      .map(
        ([k, c]) =>
          `<button class="quick-channel" data-open="${k}">${mark(k)}${c.name}<span class="arrow">↗</span></button>`,
      )
      .join('');
    saved();
    render();
  } catch (err) {
    $('#content').innerHTML =
      `<div class="empty"><h2>Không đọc được dữ liệu</h2><p>${esc(err.message)}</p></div>`;
    saved('Không đọc được dữ liệu', true);
  }
}
init();

window.addEventListener('message', async (event) => {
  if (
    event.origin !== location.origin ||
    event.source !== parent ||
    event.data?.type !== 'ldh-inbox-flush'
  )
    return;
  try {
    await flushDraft();
    await saveQueue;
    parent.postMessage(
      {
        type: 'ldh-inbox-flushed',
        id: event.data.id,
        ok: !$('#saveState').classList.contains('save-error'),
      },
      location.origin,
    );
  } catch (e) {
    parent.postMessage(
      { type: 'ldh-inbox-flushed', id: event.data.id, ok: false, error: e.message },
      location.origin,
    );
  }
});
window.addEventListener('pagehide', () => {
  if (!data) return;
  const c = current();
  if (!c || !drafts.has(c.id) || drafts.get(c.id) === c.draft) return;
  const next = clone(data);
  next.conversations.find((x) => x.id === c.id).draft = drafts.get(c.id);
  fetch(endpoint('save'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-LDH': '1' },
    body: JSON.stringify({ data: next, revision: data.revision }),
    keepalive: true,
  }).catch(() => {});
});
