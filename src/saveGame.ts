// 本機存檔小工具：進度存在這台裝置的瀏覽器（localStorage）。
// 換瀏覽器、換裝置或清除網站資料時存檔會消失。

export function readSave<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeSave(key: string, data: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // 私密瀏覽或空間不足時無法存檔，略過即可，不影響遊玩
  }
}

export function clearSave(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** 每隔 intervalMs 自動存檔，另外在關閉分頁或切到背景時再存一次。回傳停止函式。 */
export function startAutoSave(save: () => void, intervalMs = 5000): () => void {
  const safe = () => {
    try { save(); } catch { /* 存檔失敗不影響遊戲 */ }
  };
  const id = window.setInterval(safe, intervalMs);
  const onVisibility = () => { if (document.visibilityState === 'hidden') safe(); };
  window.addEventListener('pagehide', safe);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    window.clearInterval(id);
    window.removeEventListener('pagehide', safe);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

/** 畫面下方短暫顯示一行提示，例如「已讀取上次的進度」。 */
export function showSaveToast(message: string, ms = 2600): void {
  if (typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.textContent = message;
  el.setAttribute('role', 'status');
  el.style.cssText = [
    'position:fixed', 'left:50%', 'bottom:24px', 'transform:translateX(-50%)', 'z-index:2147483000',
    'padding:8px 16px', 'border-radius:999px', 'background:rgba(15,23,42,.92)', 'color:#fff',
    'font:600 13px/1.4 system-ui,-apple-system,"Noto Sans TC",sans-serif', 'box-shadow:0 4px 16px rgba(0,0,0,.35)',
    'pointer-events:none', 'opacity:0', 'transition:opacity .25s',
  ].join(';');
  const mount = () => {
    document.body.appendChild(el);
    requestAnimationFrame(() => { el.style.opacity = '1'; });
    window.setTimeout(() => { el.style.opacity = '0'; }, ms);
    window.setTimeout(() => el.remove(), ms + 400);
  };
  if (document.body) mount(); else window.addEventListener('DOMContentLoaded', mount);
}
