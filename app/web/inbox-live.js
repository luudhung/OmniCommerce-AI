// The native chat view occupies only this page's chat rectangle. The app navigation
// remains a normal, interactive part of the main window around it.
window.LdhInlineChat = (() => {
  const profile = new URLSearchParams(location.search).get('ho_so') || '';
  const names = { zalo: 'Zalo', facebook: 'Facebook', shopee: 'Shopee', tiktok: 'TikTok' };
  const escape = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  let resizeObserver;
  let root,
    choices = [],
    selected = '',
    ready = false,
    generation = 0;
  const storageKey = 'ldh-chat-choice:' + profile;
  const endpoint = '/api/pc/inbox/open-channel?ho_so=' + encodeURIComponent(profile);
  const target = (c) => `${c.kid}:chat${c.scope ? '-' + c.scope : ''}`;
  const notify = () => {
    const box = document.getElementById('inline-chat-viewport');
    const item = choices.find((c) => c.key === selected);
    const r = box?.getBoundingClientRect();
    const visible = Boolean(
      box &&
        item &&
        ready &&
        r.width > 40 &&
        r.height > 40 &&
        !document.querySelector('dialog[open]'),
    );
    parent.postMessage(
      {
        type: 'ldh-chat-box',
        visible,
        target: item ? target(item) : '',
        rect: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null,
      },
      location.origin,
    );
  };
  async function runtime() {
    for (let i = 0; i < 4; i++) {
      const response = await fetch('/api/pc/runtime', { cache: 'no-store' });
      if (!response.ok)
        throw new Error('Thoát hẳn ứng dụng rồi mở lại start để nạp giao diện chat mới.');
      const info = await response.json();
      if (info.inline_chat) return;
      if (i < 3) await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw new Error('Cần mở lại ứng dụng bằng file start để chat nằm ngay trong Hộp thư.');
  }
  async function choose(key) {
    const item = choices.find((c) => c.key === key);
    if (!item || !root?.isConnected) return;
    const turn = ++generation;
    selected = key;
    try {
      localStorage.setItem(storageKey, key);
    } catch {}
    root.querySelectorAll('[data-chat-key]').forEach((b) => {
      const active = b.dataset.chatChannel === item.channel;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    root.querySelector('#inline-chat-account').value = item.kid;
    const label = root.querySelector('#inline-chat-status');
    label.textContent = 'Đang tải ' + names[item.channel] + '…';
    ready = false;
    notify();
    try {
      await runtime();
      if (turn !== generation || !root.isConnected) return;
      ready = true;
      notify();
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-LDH': '1' },
        body: JSON.stringify({
          channel: item.channel,
          kid: item.kid,
          ...(item.scope ? { scope: item.scope } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.loi || 'Không mở được kênh chat.');
      if (turn !== generation || !root.isConnected) return;
      label.textContent =
        names[item.channel] +
        ' · Phiên được giữ khi bạn chuyển sang Video, Lịch đăng hoặc Cài đặt.';
    } catch (error) {
      if (turn !== generation || !root?.isConnected) return;
      ready = false;
      notify();
      label.textContent = error.message;
    }
  }
  function mount(container, accounts) {
    resizeObserver?.disconnect();
    root = container;
    choices = [{ channel: 'zalo', kid: 'zalo', name: 'Zalo', scope: '' }];
    for (const a of accounts) {
      choices.push({
        channel: a.channel,
        kid: a.id,
        name: a.account || a.name || names[a.channel],
        scope: '',
      });
      if (a.channel === 'facebook')
        choices.push({
          channel: a.channel,
          kid: a.id,
          name: a.account || a.name,
          scope: 'personal',
        });
      if (a.channel === 'tiktok')
        choices.push({ channel: a.channel, kid: a.id, name: a.account || a.name, scope: 'shop' });
    }
    // The server resolves the shop-specific Zalo session; no cross-shop ID is accepted from a page.
    const zaloKid = container.dataset.zaloKid;
    if (zaloKid) choices[0].kid = zaloKid;
    choices = choices.map((c) => ({ ...c, key: c.kid + (c.scope ? ':' + c.scope : '') }));
    const first =
      accounts.find((a) => a.connected) || accounts.find((a) => a.channel === 'facebook');
    let saved = '';
    try {
      saved = localStorage.getItem(storageKey) || '';
    } catch {}
    selected = choices.some((c) => c.key === saved) ? saved : first?.id || choices[0].key;
    const active = choices.find((c) => c.key === selected);
    const channels = ['zalo', 'facebook', 'shopee', 'tiktok'].filter((channel) =>
      choices.some((c) => c.channel === channel),
    );
    container.innerHTML = `<div class="inline-chat-toolbar"><div class="inline-chat-platforms" role="tablist" aria-label="Kênh chat">${channels.map((channel) => `<button class="chat-platform" role="tab" data-chat-channel="${channel}" data-chat-key="${escape(choices.find((c) => c.channel === channel && c.kid === active?.kid)?.key || choices.find((c) => c.channel === channel).key)}">${names[channel]}</button>`).join('')}</div><div class="inline-chat-controls"><select id="inline-chat-account" aria-label="Tài khoản chat">${[...new Map(choices.map((c) => [c.kid, c])).values()].map((c) => `<option value="${escape(c.kid)}">${names[c.channel]} · ${escape(c.name)}</option>`).join('')}</select><button type="button" class="btn small" id="inline-chat-retry">Kết nối lại</button><button type="button" class="btn quiet small" data-view="inbox">Ghi chú</button></div></div><div class="inline-chat-scopes"><button type="button" class="btn quiet small" data-chat-scope="">Hộp thư</button><button type="button" class="btn quiet small" data-chat-scope="personal">Messenger cá nhân</button><button type="button" class="btn quiet small" data-chat-scope="shop">TikTok Shop</button></div><p id="inline-chat-status" role="status">Đang giữ chỗ cho chat…</p><div id="inline-chat-viewport"><div class="inline-chat-placeholder"><b>Chat ngay trong không gian làm việc</b><p>Kênh đang chọn sẽ hiển thị ở đây. Thanh điều hướng của ứng dụng luôn ở bên cạnh.</p></div></div>`;
    container.addEventListener('click', (e) => {
      const platform = e.target.closest('[data-chat-key]');
      if (platform) {
        const c = choices.find((c) => c.key === platform.dataset.chatKey);
        updateScopes(c);
        choose(c.key);
      }
      const scope = e.target.closest('[data-chat-scope]');
      if (scope) {
        const c = choices.find((c) => c.key === selected);
        const next = choices.find((a) => a.kid === c.kid && a.scope === scope.dataset.chatScope);
        if (next) choose(next.key);
      }
      if (e.target.closest('#inline-chat-retry')) choose(selected);
    });
    container.querySelector('#inline-chat-account').addEventListener('change', (e) => {
      const c = choices.find((c) => c.kid === e.target.value);
      updateScopes(c);
      choose(c.key);
    });
    updateScopes(active);
    choose(selected);
    resizeObserver = new ResizeObserver(notify);
    resizeObserver.observe(container);
  }
  function updateScopes(c) {
    if (!root) return;
    root.querySelectorAll('[data-chat-scope]').forEach((b) => {
      b.hidden = Boolean(
        b.dataset.chatScope &&
          !(
            (c.channel === 'facebook' && b.dataset.chatScope === 'personal') ||
            (c.channel === 'tiktok' && b.dataset.chatScope === 'shop')
          ),
      );
    });
    // Remember the chosen account when switching between platform tabs.
    const tab = root.querySelector(`[data-chat-channel="${c.channel}"]`);
    if (tab) tab.dataset.chatKey = c.key;
  }
  setInterval(notify, 250);
  addEventListener('resize', notify);
  addEventListener('scroll', notify, true);
  addEventListener('pagehide', () => {
    ready = false;
    notify();
  });
  return {
    mount,
    remember(kid, scope = '') {
      try {
        localStorage.setItem(storageKey, kid + (scope ? ':' + scope : ''));
      } catch {}
    },
  };
})();
