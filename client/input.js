import { angDiff } from '../shared/constants.js';
import { view } from './fit.js';

const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', KeyJ: 'slash', KeyK: 'shoot', KeyE: 'use', KeyL: 'use', KeyQ: 'use2', KeyO: 'use2' };

/** 键鼠、纯键盘、触屏、手柄，统一变成同一种输入 */
export class Input {
  constructor(canvas) {
    this.k = {}; this.m = { x: innerWidth / 2, y: innerHeight / 3, l: false, r: false, t: -9 };
    this.wep = 0; this.device = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse'; this.face = 0; this.on = false;
    this.touch = { mx: 0, mz: 0, slash: false, shoot: false, jump: false, use: false, use2: false, aim: null };
    this.handlers = {};
    /** 每个键至少生效几个模拟步：点得再快、手机再卡，这一下也不会漏掉 */
    this.tap = {}; this.aimLeft = 0;
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input,textarea,select')) return;
      if (this.on && (KEYS[e.code] || e.code === 'Tab')) e.preventDefault();
      if (e.repeat) return;
      const a = KEYS[e.code];
      if (a) { this.k[a] = true; if (a === 'slash' || a === 'shoot') this.device = 'keys'; else if (this.device === 'touch' || this.device === 'pad') this.device = 'mouse'; }
      if (e.code === 'KeyF' || e.code === 'KeyR') this.toggle();
      if (e.code === 'Digit1') this.wep = 0;
      if (e.code === 'Digit2') this.wep = 1;
      this.handlers.key?.(e);
    });
    addEventListener('keyup', (e) => { const a = KEYS[e.code]; if (a) this.k[a] = false; this.handlers.keyup?.(e); });
    addEventListener('blur', () => this.clear());
    // 带触摸屏的电脑：手指一碰就换成触屏按键
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.device = 'touch'; }, { capture: true });
    addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; this.m.x = e.clientX; this.m.y = e.clientY; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1 && this.device !== 'touch') this.device = 'mouse'; });
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.device = 'mouse'; this.m.x = e.clientX; this.m.y = e.clientY;
      if (e.button === 0) this.m.l = true;
      if (e.button === 2) this.m.r = true;
      e.preventDefault();
    });
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') return; if (e.button === 0) this.m.l = false; if (e.button === 2) this.m.r = false; });
    addEventListener('contextmenu', (e) => { if (this.on || e.target === canvas) e.preventDefault(); });
    canvas.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > 4 && performance.now() - (this.wt || 0) > 180) { this.wt = performance.now(); this.toggle(); } }, { passive: true });
  }
  toggle() { this.wep = this.wep ? 0 : 1; }
  clear() { this.k = {}; this.tap = {}; this.aimLeft = 0; this.m.l = this.m.r = false; Object.assign(this.touch, { mx: 0, mz: 0, slash: false, shoot: false, jump: false, use: false, use2: false, aim: null }); }

  /** 附近看得见的敌人里，最符合当前朝向的一个（键盘、触屏、手柄的辅助瞄准） */
  assist(ctx, dir, cone, range) {
    let best = null, bs = 1e9;
    for (const q of ctx.foes) {
      const dx = q.x - ctx.x, dz = q.z - ctx.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx), off = Math.abs(angDiff(a, dir));
      if (d > range || off > cone) continue;
      const s = d + off * 3;
      if (s < bs) { bs = s; best = { a, d }; }
    }
    return best;
  }
  /** ctx: 自己的位置、看得见的敌人、屏幕→世界换算 */
  sample(ctx) {
    const k = this.k, t = this.touch;
    let mx = (k.right ? 1 : 0) - (k.left ? 1 : 0), mz = (k.down ? 1 : 0) - (k.up ? 1 : 0);
    let slash = this.m.l || k.slash, shoot = this.m.r || k.shoot, jump = k.jump, use = k.use, use2 = k.use2, yaw = null, dist = 6;

    const pad = navigator.getGamepads?.().find?.((p) => p && p.connected);
    if (pad) {
      const dz = (v) => (Math.abs(v) > 0.22 ? v : 0), b = (i) => !!pad.buttons[i]?.pressed;
      const ax = dz(pad.axes[0]), az = dz(pad.axes[1]), rx = dz(pad.axes[2] || 0), rz = dz(pad.axes[3] || 0);
      if (ax || az || rx || rz || pad.buttons.some((q) => q.pressed)) this.device = 'pad';
      if (ax || az) { mx = ax; mz = az; }
      if (this.device === 'pad') {
        slash ||= b(2) || b(5); shoot ||= b(7); jump ||= b(0); use ||= b(1); use2 ||= b(3);
        if (b(4) && !this.lb) this.toggle();
        this.lb = b(4);
        if (rx || rz) yaw = Math.atan2(rz, rx);
      }
    }
    if (this.device === 'touch') {
      if (t.mx || t.mz) { mx = t.mx; mz = t.mz; }
      const on = (a) => t[a] || (this.tap[a] > 0 && this.tap[a]-- > 0);
      const [s, h, j, u, v] = ['slash', 'shoot', 'jump', 'use', 'use2'].map(on);
      slash ||= s; shoot ||= h; jump ||= j; use ||= u; use2 ||= v;
      // 松手后瞄准方向再留几步，让箭朝着刚才的方向飞出去
      if (h || u || v) this.aimLeft = 4; else if (this.aimLeft > 0 && --this.aimLeft === 0) t.aim = null;
      if (t.aim !== null) yaw = t.aim;
    }
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    if (l > 0.2) this.face = Math.atan2(mz, mx);
    if (this.device === 'mouse') {
      const w = ctx.unproject(this.m.x, this.m.y, ctx.y + 0.6);
      yaw = Math.atan2(w.z - ctx.z, w.x - ctx.x);
      dist = Math.hypot(w.x - ctx.x, w.z - ctx.z);
    } else if (yaw === null) {
      // 没有明确瞄准：优先帮忙对准面前的敌人；戴着王冠时不帮忙，那是熟练度的考验
      const h = ctx.crown ? null : this.assist(ctx, this.face, slash ? 1.9 : 0.85, slash ? 3.4 : 12) || this.assist(ctx, this.face, 3.2, 5);
      yaw = h ? h.a : this.face; dist = h ? h.d : 6;
    } else if (!ctx.crown) {
      const h = this.assist(ctx, yaw, 0.22, 13);
      if (h) { yaw = h.a; dist = h.d; }
    }
    this.yaw = yaw;
    return { mx, mz, yaw, dist, jump: !!jump, slash: !!slash, shoot: !!shoot, use: !!use, use2: !!use2, wep: this.wep };
  }

  /** 触屏按键：左边摇杆，右边按钮。拉弓键可以拖动瞄准。 */
  bindTouch(root) {
    const t = this.touch, stick = root.querySelector('#stick'), knob = stick.firstElementChild, zone = root.querySelector('#stick-zone');
    let id = null, ox = 0, oy = 0;
    const move = (e) => {
      let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy), R = 52 * view.k;
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      const f = d < 9 ? 0 : 1;
      t.mx = (dx / R) * f; t.mz = (dy / R) * f;
    };
    zone.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; this.device = 'touch'; id = e.pointerId; zone.setPointerCapture(id); ox = e.clientX; oy = e.clientY; stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; stick.classList.add('on'); move(e); e.preventDefault(); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
    const end = (e) => { if (e.pointerId !== id) return; id = null; t.mx = t.mz = 0; stick.classList.remove('on'); knob.style.transform = stick.style.left = stick.style.top = ''; };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    for (const b of root.querySelectorAll('[data-act]')) {
      const a = b.dataset.act; let bx = 0, by = 0, pid = null;
      b.addEventListener('pointerdown', (e) => {
        this.device = e.pointerType === 'mouse' ? this.device : 'touch';
        if (e.pointerType === 'mouse') return;
        pid = e.pointerId; b.setPointerCapture(pid); bx = e.clientX; by = e.clientY; b.classList.add('on');
        if (a === 'wep') this.toggle(); else { t[a] = true; this.tap[a] = 5; }
        e.preventDefault();
      });
      b.addEventListener('pointermove', (e) => { if (e.pointerId !== pid || !['shoot', 'use', 'use2'].includes(a)) return; const dx = e.clientX - bx, dy = e.clientY - by; if (Math.hypot(dx, dy) > 16) t.aim = Math.atan2(dy, dx); });
      const up = (e) => { if (e.pointerId !== pid) return; pid = null; b.classList.remove('on');  if (a !== 'wep') t[a] = false; };
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    }
  }
}
