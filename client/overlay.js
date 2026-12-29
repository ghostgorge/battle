import { BOW, CROWN, MAX_HP } from '../shared/constants.js';
import { iconCanvas } from './view/icons.js';
import { safe } from './fit.js';

/** 画在 3D 画面上层的文字和提示：名字、血量、飘字、准星、屏幕边缘的指引 */
export class Overlay {
  constructor(canvas, px) {
    this.c = canvas; this.x = canvas.getContext('2d'); this.px = px;
    this.pops = []; this.cache = new Map();
    this.resize();
  }
  resize() {
    this.d = Math.min(devicePixelRatio || 1, 2);
    this.c.width = innerWidth * this.d; this.c.height = innerHeight * this.d;
    this.u = Math.max(1, Math.round(this.d), Math.round((Math.min(innerHeight, innerWidth) / 480) * this.d)); // 像素字的整数倍数，小屏也不小于 12px
    this.cache.clear();
  }
  text(s, color, k = 1) {
    const key = s + color + k;
    let t = this.cache.get(key);
    if (t) return t;
    if (this.cache.size > 300) this.cache.clear();
    const f = 12 * this.u * k, font = `${f}px "Fusion Pixel","PingFang SC","Microsoft YaHei",sans-serif`;
    this.x.font = font;
    const w = Math.ceil(this.x.measureText(s).width), p = this.u * 2 * k;
    t = document.createElement('canvas'); t.width = w + p * 2; t.height = f * 1.3 + p * 2;
    const x = t.getContext('2d');
    x.font = font; x.textBaseline = 'top'; x.fillStyle = '#33284d';
    const o = this.u * k;
    for (const [a, b] of [[-o, 0], [o, 0], [0, -o], [0, o], [-o, -o], [o, -o], [-o, o], [o, o], [0, o * 2]]) x.fillText(s, p + a, p + b);
    x.fillStyle = color; x.fillText(s, p, p);
    this.cache.set(key, t);
    return t;
  }
  pop(s, x, y, z, color = '#ffffff', k = 1) { this.pops.push({ s, x: x + (Math.random() - 0.5) * 0.4, y: y + 1.3, z, color, k, t: 0 }); if (this.pops.length > 24) this.pops.shift(); }
  /** 名牌：队伍色底、白字，在任何地面上都看得清 */
  tag(s, color) {
    const key = 'tag' + s + color;
    let t = this.cache.get(key);
    if (t) return t;
    const u = this.u, f = 12 * u, font = `${f}px "Fusion Pixel","PingFang SC","Microsoft YaHei",sans-serif`;
    this.x.font = font;
    const w = Math.ceil(this.x.measureText(s).width);
    t = document.createElement('canvas'); t.width = w + 8 * u; t.height = 17 * u;
    const x = t.getContext('2d');
    x.fillStyle = '#33284d'; x.fillRect(0, 0, t.width, t.height);
    x.fillStyle = color; x.fillRect(u, u, t.width - 2 * u, t.height - 2 * u);
    x.font = font; x.textBaseline = 'middle'; x.fillStyle = 'rgba(51,40,77,.75)'; x.fillText(s, 4 * u, 9 * u + u); x.fillStyle = '#ffffff'; x.fillText(s, 4 * u, 9 * u);
    this.cache.set(key, t);
    return t;
  }
  /** 头顶的小爱心，v = 这颗心里剩几个半颗 */
  heart(x0, y0, s, v) {
    const x = this.x, rows = [[1, 5], [0, 7], [0, 7], [1, 5], [2, 3], [3, 1]];
    x.fillStyle = '#33284d';
    rows.forEach(([a, n], j) => x.fillRect(x0 + (a - 1) * s, y0 + j * s, (n + 2) * s, s)); x.fillRect(x0 + s, y0 - s, 2 * s, s); x.fillRect(x0 + 4 * s, y0 - s, 2 * s, s); x.fillRect(x0 + 3 * s, y0 + 6 * s, s, s);
    rows.forEach(([a, n], j) => { for (let i = a; i < a + n; i++) { if (j === 0 && i === 3) continue; x.fillStyle = v >= 2 || (v === 1 && i < 4) ? '#ff4d6a' : '#8d86a3'; x.fillRect(x0 + i * s, y0 + j * s, s, s); } });
    if (v > 0) { x.fillStyle = '#ffffff'; x.fillRect(x0 + s, y0 + s, s, s); }
  }
  icon(id, x, y, s) { this.x.drawImage(iconCanvas(id), Math.round(x - s / 2), Math.round(y - s / 2), s, s); }

  draw(S, dt, { self, roster, input, world, aim, sites, time }) {
    const { x, d, u, px } = this, W = this.c.width, H = this.c.height, P = (a, b, c) => { const o = px.project(a, b, c); o.x *= d; o.y *= d; return o; };
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, W, H);
    x.imageSmoothingEnabled = false;
    const me = S.P.find((p) => p.id === self), info = new Map(roster.map((r) => [r.id, r])), mine = info.get(self);

    if (me && me.on && !me.dn && aim) this.aim(S, me, input, world, P, aim);

    const edge = (wx, wy, wz, icon, color, label) => {
      // 指引箭头贴着能用区域的边，不画到状态栏、按键下面
      const p = P(wx, wy, wz), m = Math.min(34 * u, W * 0.09), T = Math.max(safe.t, px.pad.e) * d, L = safe.l * d, w = W - L - safe.r * d, h = H - T - Math.max(safe.b, px.pad.b) * d;
      if (p.x > L + m * 0.4 && p.x < L + w - m * 0.4 && p.y > safe.t * d + m * 0.4 && p.y < H - safe.b * d - m * 0.4) return false;
      const cx = L + w / 2, cy = T + h / 2, a = Math.atan2(p.y - cy, p.x - cx), k = Math.min((w / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (h / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
      const ex = cx + Math.cos(a) * k, ey = cy + Math.sin(a) * k, s = 11 * u;
      x.save(); x.translate(ex, ey); x.rotate(a);
      x.fillStyle = '#33284d'; x.beginPath(); x.moveTo(s * 1.75, 0); x.lineTo(s * 0.7, -s * 0.9); x.lineTo(s * 0.7, s * 0.9); x.fill();
      x.restore();
      x.fillStyle = '#33284d'; x.fillRect(ex - s, ey - s, s * 2, s * 2); x.fillStyle = color; x.fillRect(ex - s + 2 * u, ey - s + 2 * u, s * 2 - 4 * u, s * 2 - 4 * u);
      if (icon) this.icon(icon, ex, ey, 12 * u); else if (label) { const t = this.text(label, '#ffffff'); x.drawImage(t, Math.round(ex - t.width / 2), Math.round(ey - t.height / 2)); }
      return true;
    };
    if (sites) sites.forEach((s, i) => edge(s.x, 0, s.z, null, i ? '#2f9bff' : '#ff7a2e', 'AB'[i]));
    if (S.C && !S.C.hide && (S.C.s === 'dropped' || S.C.s === 'planted')) edge(S.C.x, S.C.y, S.C.z, 'c4', '#ffd23f');
    for (const o of S.I || []) if (o.k === 'crown') edge(o.x, o.y, o.z, 'crown', '#fff3b0');

    for (const p of S.P) {
      const r = info.get(p.id);
      if (!r || !p.on || p.hid) continue;
      const ally = mine && r.team === mine.team;
      if (ally && p.id !== self && edge(p.x, p.y, p.z, p.dn ? 'heart' : null, p.dn ? '#ffffff' : r.color, p.dn ? '' : r.name[0])) continue;
      const q = P(p.x, p.y + (p.dn ? 0.9 : 1.62), p.z);
      let y = q.y;
      if (p.id !== self) {
        const t = this.tag(r.name, r.color), hs = Math.max(1, Math.round(1.5 * u));
        y -= t.height + hs * 8;
        x.globalAlpha = p.st ? 0.65 : 1;
        x.drawImage(t, Math.round(q.x - t.width / 2), Math.round(y));
        if (!p.dn) for (let i = 0; i < MAX_HP / 2; i++) this.heart(Math.round(q.x + (i - 1) * 8 * hs - 3.5 * hs), Math.round(y + t.height + hs), hs, p.hp - i * 2);
        x.globalAlpha = 1;
      }
      if (p.id === self && !p.dn && !(p.pr > 0.02)) {
        // 自己头顶的小箭头，混战时一眼找到自己
        const b = Math.round(Math.sin(time * 5) * 1.5) * u, ax = Math.round(q.x), ay = Math.round(q.y - 9 * u + b), s = Math.max(1, Math.round(1.4 * u));
        x.fillStyle = '#33284d'; for (let i = 0; i < 5; i++) x.fillRect(ax - (5 - i) * s, ay + (i - 1) * s, (10 - i * 2) * s, 2 * s);
        x.fillStyle = r.color; for (let i = 0; i < 4; i++) x.fillRect(ax - (4 - i) * s, ay + i * s, (8 - i * 2) * s, s);
      }
      if (p.dn) { const t = this.text(ally ? `救我！${Math.ceil(p.dn)}` : `倒地 ${Math.ceil(p.dn)}`, ally ? '#7dffa0' : '#ffffff'); x.drawImage(t, Math.round(q.x - t.width / 2), Math.round(q.y - 4 * u)); }
      if (p.pr > 0.02) {
        const w = 34 * u, h = 6 * u, bx = Math.round(q.x - w / 2), by = Math.round(q.y - (p.id === self ? 8 : 34) * u);
        x.fillStyle = '#33284d'; x.fillRect(bx - u, by - u, w + 2 * u, h + 2 * u); x.fillStyle = '#ffffff'; x.fillRect(bx, by, w, h); x.fillStyle = '#4fcf6a'; x.fillRect(bx, by, w * Math.min(1, p.pr), h);
      }
    }
    // 箭快用完时，提醒掉落的箭在哪
    if (me && me.on && S.me && S.me.arrows <= 1) {
      let n = 0;
      for (const o of S.I || []) {
        if (o.k !== 'arrow' || Math.hypot(o.x - me.x, o.z - me.z) > 9 || n++ > 7) continue;
        const q = P(o.x, o.y + 0.5, o.z), b = Math.sin(time * 6 + o.id) * 2 * u;
        x.fillStyle = '#33284d'; x.fillRect(q.x - 5 * u, q.y - 12 * u + b, 10 * u, 4 * u); x.fillRect(q.x - 3 * u, q.y - 8 * u + b, 6 * u, 3 * u); x.fillRect(q.x - u, q.y - 5 * u + b, 2 * u, 3 * u);
        x.fillStyle = '#ffd23f'; x.fillRect(q.x - 4 * u, q.y - 11 * u + b, 8 * u, 2 * u); x.fillRect(q.x - 2 * u, q.y - 9 * u + b, 4 * u, 2 * u);
      }
    }
    for (const o of this.pops) {
      o.t += dt;
      const q = P(o.x, o.y + (1 - (1 - Math.min(1, o.t * 1.6)) ** 2) * 0.9, o.z), t = this.text(o.s, o.color, o.k), s = o.t < 0.12 ? 0.6 + (o.t / 0.12) * 0.6 : o.t < 0.2 ? 1.2 - ((o.t - 0.12) / 0.08) * 0.2 : 1;
      x.globalAlpha = Math.max(0, Math.min(1, (0.95 - o.t) * 4));
      x.drawImage(t, Math.round(q.x - (t.width * s) / 2), Math.round(q.y - (t.height * s) / 2), Math.round(t.width * s), Math.round(t.height * s));
    }
    x.globalAlpha = 1;
    this.pops = this.pops.filter((o) => o.t < 0.95);
  }

  aim(S, me, input, world, P, on) {
    const { x, u, d } = this, m = S.me;
    if (!m) return;
    const fx = me.fx, ca = Math.cos(me.a), sa = Math.sin(me.a);
    const dot = (wx, wy, wz, s, c) => { const q = P(wx, wy, wz); x.fillStyle = '#33284d'; x.fillRect(Math.round(q.x - s / 2 - u), Math.round(q.y - s / 2 - u), s + 2 * u, s + 2 * u); x.fillStyle = c; x.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s); };
    if (me.ch > 0) {
      let sp = BOW.minSpeed + (BOW.maxSpeed - BOW.minSpeed) * me.ch;
      if (fx.eagle > 0) sp *= 1.3;
      if (fx.crown > 0) sp *= CROWN.bowSpeed;
      let ax = me.x + ca * 0.45, ay = me.y + BOW.spawnY, az = me.z + sa * 0.45, vy = 0.15;
      for (let i = 0; i < 80; i++) {
        ax += ca * sp * 0.022; az += sa * sp * 0.022; vy -= BOW.gravity * 0.022; ay += vy * 0.022;
        const hit = ay < 0.05 || world.solid(ax, ay, az);
        if (hit) { dot(ax, Math.max(0, ay), az, 5 * u, me.ch >= 1 ? '#ffd23f' : '#ffffff'); break; }
        if (i % 3 === 1) dot(ax, ay, az, Math.round(3 * u), me.ch >= 1 ? '#ffd23f' : '#ffffff');
      }
    } else if (input.device !== 'mouse') for (let i = 1; i < 5; i++) dot(me.x + ca * (0.6 + i * 0.45), me.y + 0.1, me.z + sa * (0.6 + i * 0.45), 2 * u, '#ffffff');
    if (input.device === 'mouse' && on) {
      const cx = Math.round(input.m.x * d), cy = Math.round(input.m.y * d), g = Math.round((9 - me.ch * 4) * u), l = 5 * u;
      const bar = (a, b, w, h) => { x.fillStyle = '#33284d'; x.fillRect(cx + a - u, cy + b - u, w + 2 * u, h + 2 * u); x.fillStyle = me.ch >= 1 ? '#ffd23f' : '#ffffff'; x.fillRect(cx + a, cy + b, w, h); };
      bar(-g - l, -u, l, 2 * u); bar(g, -u, l, 2 * u); bar(-u, -g - l, 2 * u, l); bar(-u, g, 2 * u, l); bar(-u, -u, 2 * u, 2 * u);
    }
  }
}
