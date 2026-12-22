// Visual feedback only. This overlay never clicks or reads the page underneath it.
import fs from 'node:fs';

let fontSource = '';
try {
  fontSource = `data:font/ttf;base64,${fs.readFileSync(new URL('../web/fonts/FZPoppins-Regular.ttf', import.meta.url)).toString('base64')}`;
} catch {
  // System fonts keep the overlay legible if the optional font is unavailable.
}

export function mountAutomationOverlay(font = '') {
  if (window.__ldhCB?.appearance === 'workspace') return true;
  window.__ldhCB?.destroy?.();
  document.getElementById('__ldh_cb')?.remove();
  const host = document.createElement('div');
  host.id = '__ldh_cb';
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    ${font ? `@font-face{font-family:LDHOverlay;src:url("${font}") format("truetype");font-weight:400;font-display:swap;}` : ''}
    :host{all:initial;pointer-events:none;}
    *{box-sizing:border-box;}
    .status{position:fixed;left:50%;top:max(16px,env(safe-area-inset-top));transform:translateX(-50%);width:max-content;max-width:min(520px,calc(100vw - 32px));display:flex;align-items:flex-start;gap:12px;padding:13px 16px;background:#fff;color:#222820;border:1px solid #dce1d5;border-radius:12px;box-shadow:0 4px 24px #2228201a;font:400 12px/1.6 LDHOverlay,'FZ Poppins',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;}
    .indicator{width:28px;height:28px;flex:none;display:grid;place-items:center;border-radius:8px;background:#edf1e7;color:#526a45;margin-top:1px;}
    .spinner{width:14px;height:14px;border:1.5px solid #c5cfbc;border-top-color:#344f2b;border-radius:50%;animation:spin 1s linear infinite;}
    .content{min-width:0;}
    .heading{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;}
    .title{font-size:11px;line-height:1.6;font-weight:400;color:#526a45;}
    .context{font-size:10px;color:#737b6e;overflow-wrap:anywhere;}
    .step{margin-top:3px;font-size:12px;line-height:1.7;overflow-wrap:anywhere;}
    .cursor{position:fixed;left:0;top:0;transform:translate(-300px,-300px);width:25px;height:29px;color:#283f24;}
    .cursor svg{display:block;width:25px;height:29px;filter:drop-shadow(0 1px 2px #22282033);}
    .target{position:fixed;border:1.5px solid #718764;border-radius:7px;background:#71876412;}
    .click{position:fixed;width:26px;height:26px;border:1.5px solid #526a45;border-radius:50%;transform:translate(-50%,-50%);animation:click .35s ease-out forwards;}
    @keyframes spin{to{transform:rotate(360deg);}}
    @keyframes click{to{opacity:0;transform:translate(-50%,-50%) scale(1.6);}}
    @media(max-width:480px){.status{max-width:calc(100vw - 24px);padding:11px 12px;gap:10px;}.step{font-size:11px;}}
    @media(prefers-reduced-motion:reduce){.spinner,.click{animation:none;}.cursor{display:none;}}
  `;
  const panel = document.createElement('div');
  panel.id = '__ldh_dai';
  panel.className = 'status';
  panel.setAttribute('role', 'status');
  panel.setAttribute('aria-live', 'polite');
  panel.setAttribute('aria-atomic', 'true');
  panel.innerHTML =
    '<span class="indicator" aria-hidden="true"><span class="spinner"></span></span><div class="content"><div class="heading"><span class="title">Đang thao tác tự động</span><span class="context">LUU DINH HUNG</span></div><div class="step" id="__ldh_chu">Đang chuẩn bị…</div></div>';
  const cursor = document.createElement('div');
  cursor.id = '__ldh_tro';
  cursor.className = 'cursor';
  cursor.setAttribute('aria-hidden', 'true');
  cursor.innerHTML =
    '<svg viewBox="0 0 26 30" fill="none"><path d="M3 2 22 14l-9 2-4 10z" fill="currentColor" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  root.append(style, panel, cursor);
  (document.body || document.documentElement).appendChild(host);
  const timers = new Set();
  let target = null;
  const later = (action, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      action();
    }, ms);
    timers.add(id);
  };
  const title = panel.querySelector('.title');
  const context = panel.querySelector('.context');
  const step = panel.querySelector('.step');
  window.__ldhCB = {
    appearance: 'workspace',
    di(x, y) {
      cursor.style.transform = `translate(${x - 3}px,${y - 2}px)`;
    },
    khung(x, y, w, h) {
      target?.remove();
      const box = document.createElement('div');
      box.className = 'target';
      box.setAttribute('aria-hidden', 'true');
      box.style.cssText = `left:${x - w / 2 - 4}px;top:${y - h / 2 - 4}px;width:${w + 8}px;height:${h + 8}px;`;
      root.appendChild(box);
      target = box;
      later(() => {
        box.remove();
        if (target === box) target = null;
      }, 800);
    },
    bam(x, y) {
      const ring = document.createElement('div');
      ring.className = 'click';
      ring.setAttribute('aria-hidden', 'true');
      ring.style.cssText = `left:${x}px;top:${y}px;`;
      root.appendChild(ring);
      later(() => ring.remove(), 360);
    },
    go() {},
    bao(text, ai = false) {
      const parts = String(text)
        .replace(/^LUU DINH HUNG\s*·?\s*/, '')
        .split(' · ');
      title.textContent = ai ? 'AI đang hỗ trợ' : 'Đang thao tác tự động';
      context.textContent = parts.length > 1 ? parts.shift() : 'LUU DINH HUNG';
      step.textContent = parts.join(' · ') || 'Đang chuẩn bị…';
    },
    // Keep the existing caller contract; profiles no longer repaint the whole panel.
    mau() {},
    destroy() {
      for (const id of timers) clearTimeout(id);
      timers.clear();
      host.remove();
      delete window.__ldhCB;
    },
  };
  return true;
}

export const AUTOMATION_OVERLAY = `(${mountAutomationOverlay.toString()})(${JSON.stringify(fontSource)})`;
