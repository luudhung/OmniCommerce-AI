// Keep the inbox alive between tabs; flush pending drafts before changing shops.
const frame = document.getElementById('inbox-frame');
const notice = document.createElement('div');
notice.className = 'inbox-restart-notice';
notice.hidden = true;
notice.setAttribute('role', 'status');
notice.innerHTML =
  '<div><p class="eyebrow">HỘP THƯ</p><h2>Ứng dụng cần mở lại</h2><p>Thoát hẳn LUU DINH HUNG ở khay hệ thống cạnh đồng hồ Windows, rồi bấm lại file start. Chỉ đóng tab trình duyệt sẽ không nạp cập nhật.</p><button type="button" class="nut chinh">Thử lại</button></div>';
frame.after(notice);
let profileId = '',
  loadingId = '',
  loaded = false,
  switchQueue = Promise.resolve();
let chatBox = null,
  lastViewport = '';
function publishViewport() {
  if (!window.chrome?.webview?.postMessage) return;
  const host = frame.getBoundingClientRect(),
    box = chatBox?.rect;
  const blocked = Boolean(document.querySelector('dialog[open], #hs-menu.mo'));
  const visible = Boolean(
    loaded && !frame.hidden && frame.getClientRects().length && chatBox?.visible && box && !blocked,
  );
  const x = box ? Math.max(0, host.x + box.x) : 0,
    y = box ? Math.max(0, host.y + box.y) : 0;
  const payload = {
    type: 'ldh-chat-viewport',
    visible,
    target: chatBox?.target || '',
    viewportWidth: innerWidth,
    viewportHeight: innerHeight,
    x,
    y,
    width: box ? Math.max(0, Math.min(box.width, innerWidth - x)) : 0,
    height: box ? Math.max(0, Math.min(box.height, innerHeight - y)) : 0,
  };
  const serialized = JSON.stringify(payload);
  if (serialized !== lastViewport) {
    lastViewport = serialized;
    window.chrome.webview.postMessage(payload);
  }
}
addEventListener('message', (event) => {
  if (
    event.origin !== location.origin ||
    event.source !== frame.contentWindow ||
    event.data?.type !== 'ldh-chat-box'
  )
    return;
  chatBox = event.data;
  publishViewport();
});
addEventListener('resize', publishViewport);
addEventListener('scroll', publishViewport, true);
new MutationObserver(publishViewport).observe(document.body, {
  attributes: true,
  subtree: true,
  attributeFilter: ['hidden', 'class', 'open', 'style'],
});
frame.addEventListener('load', () => {
  if (!frame.getAttribute('src')?.startsWith('/web/inbox.html?')) return;
  loaded = true;
  loadingId = '';
});
export function flushInbox() {
  if (!profileId || !loaded) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const done = (error) => {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      error ? reject(error) : resolve();
    };
    const receive = (event) => {
      if (
        event.origin !== location.origin ||
        event.source !== frame.contentWindow ||
        event.data?.type !== 'ldh-inbox-flushed' ||
        event.data.id !== id
      )
        return;
      done(event.data.ok ? null : new Error(event.data.error || 'Chưa lưu được bản nháp hộp thư.'));
    };
    const timeout = setTimeout(
      () => done(new Error('Hộp thư chưa xác nhận lưu bản nháp. Thử lại sau.')),
      10000,
    );
    window.addEventListener('message', receive);
    frame.contentWindow.postMessage({ type: 'ldh-inbox-flush', id }, location.origin);
  });
}
export function showInbox(id) {
  if (!id || id === profileId || id === loadingId) return switchQueue;
  switchQueue = switchQueue
    .catch(() => {})
    .then(async () => {
      if (id === profileId) return;
      await flushInbox();
      loaded = false;
      chatBox = null;
      publishViewport();
      loadingId = id;
      profileId = id;
      try {
        const response = await fetch('/api/pc/runtime', { cache: 'no-store' });
        if (!response.ok || !(await response.json()).inbox) throw new Error('Restart required');
      } catch {
        loadingId = '';
        frame.hidden = true;
        notice.hidden = false;
        return;
      }
      notice.hidden = true;
      frame.hidden = false;
      frame.src = '/web/inbox.html?ho_so=' + encodeURIComponent(id);
    });
  return switchQueue;
}
export const inboxProfile = () => profileId;
notice.querySelector('button').addEventListener('click', () => {
  const id = profileId;
  profileId = '';
  showInbox(id);
});
