/**
 * 屏幕与平台：
 *  1. 算出真正能用的区域，决定排版（竖屏 / 横屏 / 半屏）和文字、按键的大小
 *  2. 在 B 站 App 里按官方 SDK 报的安全区，让开状态栏、右上角胶囊和底部栏
 * SDK 没加载到、或者在普通浏览器里，就按整个窗口排版，照常能玩。
 */
export const safe = { t: 0, r: 0, b: 0, l: 0 };
/** W、H 能用的宽高；tall 竖着拿；short 高度很紧（半屏、横着的手机）；k 触屏按键的倍数 */
export const view = { W: 0, H: 0, tall: false, short: false, k: 1 };
const subs = [];
export const onFit = (f) => { subs.push(f); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

let lastW = 0, fromSdk = false;
/** 平台没有给安全区（普通手机浏览器）时，至少让开刘海 */
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
function notch() {
  if (!probe.isConnected) document.body.append(probe);
  const c = getComputedStyle(probe);
  Object.assign(safe, { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 });
}
export function fit() {
  const iw = innerWidth, ih = innerHeight;
  // 手机弹出键盘时只有高度变小：字和按钮先保持原来的大小，等输完再重排
  if (iw === lastW && document.activeElement?.matches?.('input[type=text]')) { for (const f of subs) f(view); return; }
  lastW = iw;
  if (!fromSdk) notch();
  const W = Math.max(200, iw - safe.l - safe.r), H = Math.max(200, ih - safe.t - safe.b), tall = W < H * 0.95 || W < 560, short = tall ? H < W * 1.45 && H < 700 : H < 500;
  const rem = tall ? Math.max(11, Math.min(W * 0.0305, H * 0.0172)) : Math.max(11, Math.min(W * 0.012, H * 0.0215));
  const k = tall ? clamp(Math.min(W / 390, H / (short ? 540 : 640)), 0.8, 1.6) : clamp(Math.min(W / 844, H / 390), 0.85, 1.6);
  Object.assign(view, { W, H, tall, short, k });
  const s = document.documentElement.style;
  s.fontSize = rem.toFixed(2) + 'px';
  for (const [n, v] of [['--st', safe.t], ['--sr', safe.r], ['--sb', safe.b], ['--sl', safe.l], ['--H', H]]) s.setProperty(n, v + 'px');
  s.setProperty('--k', k.toFixed(3));
  const c = document.body.classList;
  c.toggle('tall', tall); c.toggle('flat', !tall); c.toggle('short', short); c.toggle('mid', tall && !short && H < W * 1.75);
  for (const f of subs) f(view);
}
addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 120));
addEventListener('focusout', () => setTimeout(() => { lastW = 0; fit(); }, 250));

// ───────────── B 站 Toy SDK ─────────────
function apply(state) {
  const a = state?.safeArea;
  if (!a) return;
  fromSdk = true;
  const n = (v, max) => clamp(Number(v) || 0, 0, max);
  Object.assign(safe, { t: n(a.top, innerHeight * 0.3), b: n(a.bottom, innerHeight * 0.3), l: n(a.left, innerWidth * 0.3), r: n(a.right, innerWidth * 0.3) });
  lastW = 0;
  fit();
}
async function bind() {
  const sdk = window.toy;
  if (!sdk || bind.done) return;
  bind.done = true;
  try {
    if (!(await sdk.isSupport('onContainerChange'))) return;
    sdk.onContainerChange(apply);
    apply(await sdk.getContainerState());
  } catch { /* 网页端或旧版 App 没有这项能力，按普通浏览器排版 */ }
}
export function connect() {
  if (window.toy) bind();
  else document.getElementById('toy-sdk')?.addEventListener('load', bind);
}
