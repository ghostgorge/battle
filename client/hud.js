import { MAX_HP, BOW, MODES } from '../shared/constants.js';
import { esc, icon, face } from './menus.js';
import { iconURL } from './view/icons.js';
import { view } from './fit.js';

const $ = (s) => document.querySelector(s);
const mmss = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const EFFECTS = ['speed', 'wings', 'mallet', 'lion', 'eagle', 'dragon', 'crown', 'cloak', 'chick', 'freeze'];

/** 练习场的小任务，做一件打一个勾 */
const TASKS = [
  ['move', '用 W A S D 走一走'], ['jump', '按空格跳一下'], ['swing', '左键挥刀'], ['shoot', '按住右键拉弓，松开射箭'], ['pick', '把射出去的箭捡回来'],
  ['cut', '斩断射箭稻草人射来的箭'], ['hide', '躲进高草里'], ['item', '捡一个道具试试（在下方两排）'], ['heal', '碰住受伤的队友，帮他回血'],
];
const TOUCH_TASKS = { move: '拖动左边摇杆走一走', jump: '点跳跃键', swing: '点砍刀键', shoot: '按住弓箭键拉弓，松开射箭' };

export class Hud {
  constructor() { this.c = {}; this.say0 = 0; this.reset(); }
  set(id, html) { if (this.c[id] !== html) { this.c[id] = html; $(id).innerHTML = html; return true; } return false; }
  reset() {
    this.c = {}; this.max = {}; this.hp = MAX_HP; this.done = new Set(); this.feed = []; this.slotSig = '';
    for (const i of ['#top', '#feed', '#say', '#note', '#fx', '#hearts', '#quiver', '#slots', '#tasks']) $(i).innerHTML = '';
    $('#vig').className = ''; $('#tasks').hidden = true; clearTimeout(this.sayT); clearTimeout(this.noteT);
  }
  say(big, small = '', ms = 1500, color = '#ffffff') {
    clearTimeout(this.sayT);
    $('#say').innerHTML = `<b class="tx" style="color:${color}">${esc(big)}</b>${small ? `<small class="tx">${esc(small)}</small>` : ''}`;
    this.sayT = setTimeout(() => { $('#say').innerHTML = ''; }, ms);
  }
  note(t, ms = 2600) { clearTimeout(this.noteT); $('#note').innerHTML = `<span class="tx">${esc(t)}</span>`; this.noteT = setTimeout(() => { $('#note').innerHTML = ''; }, ms); }
  kill(k, v, how, mine) {
    const ic = { sword: 'sword', mallet: 'mallet', arrow: 'arrow', pebble: 'sling', fire: 'dragon', bomb: 'bomb', fence: 'fence', ring: 'fence', cactus: 'ko' }[how] || 'ko';
    this.feed.push({ h: `<div class="${mine ? 'mine' : ''}">${k ? esc(k) : ''}${icon(ic)}${esc(v)}</div>`, t: performance.now() });
    if (this.feed.length > 5) this.feed.shift();
  }
  task(k) { if (!this.tasks || this.done.has(k)) return false; this.done.add(k); this.c['#tasks'] = null; return true; }

  update(S, { self, roster, cfg, input, touch }) {
    const m = S.me, me = S.P.find((p) => p.id === self), info = new Map(roster.map((r) => [r.id, r])), mine = info.get(self);
    // 顶部比分和时间
    let t = '';
    const left = S.ph === 'play' ? mmss(S.end) : S.ph === 'count' ? '准备' : '—', hot = S.ph === 'play' && S.end < 11 && cfg.mode !== 'practice';
    if (cfg.mode === 'practice') t = '<div class="m">练习场</div>';
    else if (cfg.mode === 'bomb') {
      const role = mine ? (mine.side === S.atk ? '进攻' : '防守') : `第 ${S.rd} 局`, pl = S.C?.s === 'planted';
      t = `<div class="b">${S.sc[0]}</div><div class="m ${hot || pl ? 'hot' : ''}">${left}<small>${pl ? '炸弹已安装' : role}</small></div><div class="r">${S.sc[1]}</div>`;
    } else if (S.sc) t = `<div class="b">${S.sc[0]}</div><div class="m ${hot ? 'hot' : ''}">${left}<small>${cfg.mode === 'battle' ? `第 ${S.rd} 局 · 先赢 ${MODES.battle.wins} 局` : '击倒数'}</small></div><div class="r">${S.sc[1]}</div>`;
    else {
      const s = [...S.P].sort((a, b) => b.sc - a.sc).slice(0, 4);
      if (me && !s.some((p) => p.id === self)) s[3] = me;
      const f = (p) => { const r = info.get(p.id); return r ? `<div class="f ${p.id === self ? 'me' : ''}" style="background:${r.color}">${face(r.char)}${p.sc}</div>` : ''; };
      t = f(s[0]) + (s[1] ? f(s[1]) : '') + `<div class="m ${hot ? 'hot' : ''}">${left}<small>${cfg.mode === 'battle' ? '赢的局数' : '击倒数'}</small></div>` + (s[2] ? f(s[2]) : '') + (s[3] ? f(s[3]) : '');
    }
    this.set('#top', t);
    const now = performance.now();
    this.feed = this.feed.filter((f) => now - f.t < 5000);
    this.set('#feed', this.feed.slice(touch ? (view.tall && view.short ? -2 : -3) : -5).map((f) => f.h).join(''));

    if (!m || !me) { this.set('#hearts', ''); this.set('#quiver', ''); this.set('#slots', ''); this.set('#fx', ''); return; }
    const hp = me.on ? me.hp : 0;
    if (this.set('#hearts', Array.from({ length: MAX_HP / 2 }, (_, i) => icon(hp >= i * 2 + 2 ? 'heart' : hp === i * 2 + 1 ? 'half' : 'empty')).join('') + (me.ar ? icon('armor') : '')) && hp < this.hp) { const h = $('#hearts'); h.classList.remove('hurt'); void h.offsetWidth; h.classList.add('hurt'); }
    this.hp = hp;
    const slots = Math.max(BOW.start, m.arrows);
    this.set('#quiver', Array.from({ length: slots }, (_, i) => `<img class="px ${i < m.arrows ? '' : 'no'}" src="${iconURL('arrow')}" alt="">`).join('') + (m.half ? icon('broken') : '') + (m.arrows === 0 && me.on && !me.dn ? '<span class="low tx">箭射完了，去捡回来</span>' : ''));
    const wep = m.rng === 'bow' ? 'bow' : 'sling';
    this.set('#slots', [0, 1].map((i) => { const s = m.slots[i]; return `<div class="${s ? '' : 'e'}"><kbd>${i ? 'Q' : 'E'}</kbd>${s ? icon(s.id) + (s.n > 1 ? `<b class="tx">${s.n}</b>` : '') : ''}</div>`; }).join('') + `<div class="wep"><kbd>F</kbd>${icon(wep)}</div>`);
    if (touch) {
      const sig = wep + m.slots.map((s) => s.id + s.n).join() + (m.site >= 0 && m.c4);
      if (sig !== this.slotSig) {
        this.slotSig = sig;
        const bg = (q, id) => { const b = $(q); b.style.backgroundImage = id ? `url(${iconURL(id)})` : 'none'; b.classList.toggle('e', !id); };
        bg('.t-slash', 'sword'); bg('.t-shoot', wep); bg('.t-jump', 'jump'); bg('.t-use', m.c4 && m.site >= 0 ? 'c4' : m.slots[0]?.id); bg('.t-use2', m.slots[1]?.id); bg('.t-wep', wep === 'bow' ? 'sling' : 'bow');
      }
    }
    // 效果倒计时
    const fx = [];
    for (const k of EFFECTS) { const v = me.fx?.[k]; if (v > 0) { if (!(this.max[k] >= v)) this.max[k] = v; fx.push(`<div style="--p:${Math.round((v / this.max[k]) * 20) * 5}%">${icon(k)}<i></i></div>`); } else this.max[k] = 0; }
    this.set('#fx', fx.join(''));
    const v = $('#vig'), cls = me.fx?.crown > 0 ? 'crown' : m.hid ? 'hid' : me.on && me.hp <= 2 && !me.dn ? 'low' : '';
    if (now > (this.hurtUntil || 0) && v.className !== cls) v.className = cls;

    if (!me.on && m.back > 0 && S.ph === 'play') this.keepNote(`${Math.ceil(m.back)} 秒后复活`);
    else if (!me.on && S.ph === 'play' && cfg.mode !== 'dojo') this.keepNote(cfg.teams ? '出局了，先给队友加油' : '出局了，看看谁能赢');
    else if (me.dn) this.keepNote('倒地了！等队友来碰你，或者往队友那边爬');
    else if (cfg.mode === 'bomb' && S.ph === 'play') {
      const key = touch ? '道具键' : 'E';
      if (m.c4) this.keepNote(m.site >= 0 ? `按住 ${key} 安装炸弹` : '炸弹在你身上，去 A 点或 B 点');
      else if (S.C?.s === 'planted' && mine.side !== S.atk) this.keepNote(Math.hypot(S.C.x - me.x, S.C.z - me.z) < 1.5 ? `按住 ${key} 拆炸弹` : '快去拆炸弹！');
      else if (S.C?.s === 'dropped' && mine.side === S.atk) this.keepNote('炸弹掉了，去捡起来');
    }
    if (cfg.mode === 'practice') {
      this.tasks = true; $('#tasks').hidden = false;
      let first = true;
      // 手机屏幕小，只留眼前这两件事
      const left = TASKS.filter(([k]) => !this.done.has(k)), list = touch ? left.slice(0, view.tall ? 1 : 2) : TASKS;
      this.set('#tasks', (touch ? `<div class="n">小任务 ${this.done.size}/${TASKS.length}</div>` : '') + list.map(([k, s]) => { const ok = this.done.has(k), n = !ok && first; if (n) first = false; return `<div class="${ok ? 'ok' : n ? 'now' : ''}">${ok ? '√' : '·'} ${(touch && TOUCH_TASKS[k]) || s}</div>`; }).join('') + (this.done.size === TASKS.length ? '<div class="now">全部学会了！去道场试试吧</div>' : ''));
    } else this.tasks = false;
  }
  keepNote(t) { if (this.kt === t && performance.now() < this.ku) return; this.kt = t; this.ku = performance.now() + 700; this.note(t, 900); }
  hurt() { this.hurtUntil = performance.now() + 180; $('#vig').className = 'hurt'; }
}

