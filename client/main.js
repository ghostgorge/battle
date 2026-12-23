import * as THREE from '../vendor/three.module.min.js';
import { ITEMS, CHARS, TEAM_NAMES, MODES } from '../shared/constants.js';
import { MAPS, MAP_IDS } from '../shared/maps.js';
import { PixelRenderer } from './view/pixel.js';
import { Stage } from './view/stage.js';
import { Overlay } from './overlay.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { LocalSession, NetSession, Net, pick } from './session.js';
import { portraits } from './view/portraits.js';
import * as menus from './menus.js';
import * as audio from './audio.js';

const $ = (s) => document.querySelector(s);
const ui = $('#ui'), hudEl = $('#hud'), touchEl = $('#touch');

// ───────────── 设置（存在本机） ─────────────
const KEY = 'xiuxiu-battle';
const save = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
const cfg = { name: '', char: pick(CHARS).id, mode: 'dojo', map: 'meadow', teams: true, size: 2, diff: 'easy', fill: true, sfx: 0.8, music: 0.4, quality: 1, server: '', ...save };
if (!MODES[cfg.mode] || cfg.mode === 'practice') cfg.mode = 'dojo';
if (!MAPS[cfg.map]) cfg.map = 'meadow';
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* 隐私模式下存不了也没关系 */ } };
audio.setVol('sfx', cfg.sfx); audio.setVol('music', cfg.music);

let px;
try { px = new PixelRenderer($('#gl')); } catch (e) {
  ui.innerHTML = '<div class="panel"><h2>这台设备打不开 3D 画面</h2><p>请换一个新一点的浏览器，或者打开浏览器的硬件加速。</p></div>';
  throw e;
}
px.quality = +cfg.quality; px.resize();
const stage = new Stage(px), overlay = new Overlay($('#over'), px), input = new Input($('#gl')), hud = new Hud();
input.bindTouch(touchEl);
menus.setFaces(portraits(px.r));

let session = null, playing = false, screen = 'home', net = null, room = null, netMsg = '', rosterSeen = -1, S = null, cam = { x: 16, z: 11 }, overShown = false, spectate = null;
const isTouch = () => input.device === 'touch' || (matchMedia('(pointer: coarse)').matches && input.device !== 'pad');
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2400); };
const myName = () => cfg.name.trim().slice(0, 8) || CHARS.find((c) => c.id === cfg.char).name;

// ───────────── 对局的开始与结束 ─────────────
function begin(s, live) {
  session?.leave?.();
  session = s; playing = live; overShown = false; rosterSeen = -1; S = null; spectate = null;
  stage.setMap(s.cfg.map, s.cfg.mode);
  if (s.tiles.length) stage.applyTiles(s.tiles);
  hud.reset(); overlay.pops = [];
  input.clear(); input.wep = 0; input.on = live;
  hudEl.hidden = !live;
  document.body.style.cursor = live ? 'none' : '';
  audio.music(live ? MAPS[s.cfg.map].theme : 'menu'); audio.tempo(1);
  if (live) show(null);
}
/** 菜单背后一直有电脑在对打，当作活的封面 */
const attract = () => begin(new LocalSession({ map: pick(MAP_IDS), mode: 'dojo', teams: true, size: 3, diff: 'normal', watch: true, time: 600 }), false);
const play = (over = {}) => begin(new LocalSession({ ...cfg, ...over, me: { name: myName(), char: cfg.char } }), true);
function quit() {
  if (net) { net.close(); net = null; room = null; }
  playing = false; session = null;
  attract(); show('home');
}

// ───────────── 菜单 ─────────────
function show(name) {
  screen = name;
  const keep = ui.querySelector('.scroll')?.scrollTop, top = ui.scrollTop;
  ui.innerHTML = !name ? '' : name === 'home' ? menus.home(cfg) : name === 'setup' ? menus.setup(cfg) : name === 'online' ? menus.online(cfg, netMsg) : name === 'lobby' ? menus.lobby(room) : name === 'guide' ? menus.guide()
    : name === 'settings' ? menus.settings(cfg) : name === 'pause' ? menus.settings(cfg, session.kind === 'net' ? 'net' : 'local') : name === 'result' ? menus.result(show.result, session.selfId, session.kind === 'net') : '';
  if (keep) { const s = ui.querySelector('.scroll'); if (s) s.scrollTop = keep; }
  ui.scrollTop = top;
  document.body.style.cursor = playing && !name ? 'none' : '';
  input.on = playing && !name;
  if (name) input.clear();
}
ui.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  audio.unlock(); audio.play('click');
  const d = b.dataset;
  if (d.char) { cfg.char = d.char; persist(); ui.querySelector('.who .big').innerHTML = menus.face(d.char); ui.querySelectorAll('[data-char]').forEach((q) => q.setAttribute('aria-pressed', q.dataset.char === d.char)); }
  else if (d.set) {
    const v = d.v === 'true' ? true : d.v === 'false' ? false : /^\d+$/.test(d.v) ? +d.v : d.v;
    if (screen === 'lobby') { net?.send({ t: 'cfg', cfg: { [d.set]: v } }); return; }
    cfg[d.set] = v; persist();
    if (d.set === 'quality') { px.quality = v; px.resize(); }
    show(screen);
  } else if (d.go) go(d.go);
  else if (d.net) online(d.net);
  else if (d.side) net?.send({ t: 'side', side: +d.side });
});
ui.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'name') cfg.name = t.value; else if (t.id === 'server') cfg.server = t.value.trim();
  else if (t.id === 'v-sfx') { cfg.sfx = +t.value; audio.setVol('sfx', cfg.sfx); audio.play('arrow'); } else if (t.id === 'v-mus') { cfg.music = +t.value; audio.setVol('music', cfg.music); }
  persist();
});
ui.addEventListener('submit', (e) => { e.preventDefault(); const c = $('#code').value.trim(); if (c.length !== 4) return toast('房间号是 4 位'); online('join', c); });
function go(n) {
  if (n === 'play') play();
  else if (n === 'practice') play({ mode: 'practice', map: 'meadow' });
  else if (n === 'resume') { session.paused = false; show(null); }
  else if (n === 'quit') quit();
  else if (n === 'home' && playing) quit();
  else if (n === 'setup' && playing) { quit(); show('setup'); }
  else { netMsg = ''; show(n); }
}
function pause() {
  if (!playing || screen) return;
  if (session.kind === 'local') session.paused = true;
  show('pause');
}
$('#btn-pause').addEventListener('click', pause);
input.handlers.key = (e) => {
  audio.unlock();
  if (e.code === 'Escape' || e.code === 'KeyP') { if (screen === 'pause') go('resume'); else if (!screen) pause(); else if (['setup', 'online', 'guide', 'settings'].includes(screen)) show('home'); }
};
addEventListener('pointerdown', () => audio.unlock(), { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// ───────────── 联网 ─────────────
function serverURL() {
  let s = cfg.server || location.host;
  if (/^wss?:\/\//.test(s)) return s;
  // https 网页（比如 GitHub Pages）只允许加密连接，本机地址除外
  const local = /^(https?:\/\/)?(localhost|127\.0\.0\.1)(:|\/|$)/.test(s);
  const secure = /^https:/.test(s) || (location.protocol === 'https:' && !local);
  s = s.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return `${secure ? 'wss' : 'ws'}://${s}/ws`;
}
function online(what, code) {
  if (what === 'leave') { net?.close(); net = null; room = null; netMsg = ''; if (playing) quit(); else show('online'); return; }
  if (what === 'start') { net?.send({ t: 'start' }); return; }
  const act = () => { net.send({ t: 'look', name: myName(), char: cfg.char }); net.send(what === 'join' ? { t: 'join', code } : what === 'create' ? { t: 'create', cfg: { mode: cfg.mode, map: cfg.map, teams: cfg.teams, size: cfg.size, diff: cfg.diff, fill: true } } : { t: 'quick' }); };
  if (net?.ws.readyState === 1) return act();
  net?.close();
  const st = (t) => { netMsg = t; const e = $('#net-state'); if (e) e.textContent = t; };
  st('正在连接…');
  const fail = '连不上联网服务器。需要有人在电脑上运行 npm start，然后大家打开它显示的地址。';
  try {
    net = new Net(serverURL(), (t, m) => {
      if (t === 'open') { net.was = true; act(); }
      else if (t === 'close') {
        net = null; room = null;
        if (m.had) { toast('和服务器断开了'); if (playing) quit(); netMsg = '和服务器断开了'; show('online'); } else st(fail);
      } else if (t === 'err') { st(m.m); toast(m.m); } else if (t === 'room') { room = m; if (!playing) show('lobby'); }
      else if (t === 'begin') begin(new NetSession(net, m), true);
      else if (t === 'roster') session?.onRoster?.(m.roster);
      else if (t === 's') { if (session?.kind === 'net') session.onSnap(m.s, m.ev); }
      else if (t === 'end') { playing = false; session = null; attract(); show('lobby'); }
    });
  } catch { net = null; st(fail); }
}

// ───────────── 事件 → 声音和文字 ─────────────
const MULTI = ['', '', '双杀！', '三杀！', '四杀！', '超神！'];
const roster = () => session.roster();
const who = (id) => roster().find((r) => r.id === id);
function react(e) {
  const me = session.selfId, live = playing, local = session.kind === 'local';
  stage.handle(e, me);
  if (!live) return;
  const f = stage.focus, near = (x, z) => (x === undefined ? 1 : Math.max(0, 1 - Math.hypot(x - f.x, z - f.z) / 19)), at = (id) => { const p = S?.P.find((q) => q.id === id); return p && p.x !== undefined ? near(p.x, p.z) : 0.3; };
  const mine = e.p === me, P = audio.play, pop = overlay.pop.bind(overlay);
  switch (e.e) {
    case 'swing': P(e.m ? 'mallet' : e.c === 2 ? 'spin' : 'swing', mine ? 1 : at(e.p) * 0.6); if (mine) hud.task('swing'); break;
    case 'shoot': P(e.k === 'arrow' ? 'shoot' : e.k, mine ? 1 : at(e.p) * 0.6, e.c); if (mine && e.k === 'arrow') hud.task('shoot'); break;
    case 'hit':
      if (e.v === me) { P('hurt'); hud.hurt(); if (local) session.hitstop(0.06); } else P('hit', e.by === me ? 1 : near(e.x, e.z) * 0.6);
      if (e.by === me && e.v !== me) { pop(e.d === 1 ? '-½' : e.d === 3 ? '-1½' : '-1', e.x, e.y, e.z, '#ff8f9f', 1); if (local) session.hitstop(e.how === 'sword' || e.how === 'mallet' ? 0.085 : 0.05); }
      break;
    case 'block': P('block', near(e.x, e.z)); pop('挡住了', e.x, e.y, e.z, '#dbe7f7'); break;
    case 'clash': P('clash', near(e.x, e.z)); pop('叮！', e.x, e.y - 0.6, e.z, '#ffffff'); if (local && (e.a === me || e.b === me)) session.hitstop(0.07); break;
    case 'cut': P('cut', mine ? 1 : near(e.x, e.z) * 0.6); if (mine) { pop('斩！', e.x, e.y - 0.5, e.z, '#8fe9ff'); hud.task('cut'); if (local) session.hitstop(0.04); } break;
    case 'parry': P('parry', mine ? 1 : near(e.x, e.z) * 0.7); if (mine) { pop('完美弹反！', e.x, e.y - 0.4, e.z, '#ffd23f'); hud.task('cut'); if (local) session.hitstop(0.12); } break;
    case 'stick': P('stick', near(e.x, e.z) * 0.6); break;
    case 'pick': {
      const v = mine ? 1 : 0;
      if (!mine) break;
      if (e.k === 'arrow') { P('arrow', v); hud.task('pick'); } else if (e.k === 'broken') { P('stick', v); hud.note('捡到半截断箭，再捡一截就能修好'); } else {
        hud.task('item');
        const it = ITEMS[e.k];
        P(e.k === 'crown' ? 'crown' : e.k === 'mallet' ? 'slow' : ['lion', 'eagle', 'dragon', 'wings', 'cloak'].includes(e.k) ? 'power' : e.k === 'heart' ? 'heal' : 'item');
        if (e.k === 'crown') hud.say('颠倒王冠！', '最强力量，但是上下左右全反了', 2200, '#ffd23f');
        else hud.note(`${it.name}：${it.desc}${it.kind === 'held' && !isTouch() ? '（按 E 使用）' : ''}`, 3400);
      }
      break;
    }
    case 'mend': if (mine) { P('mend'); hud.note('断箭修好了，多一支箭'); } break;
    case 'spawnItem': if (e.k === 'crown') { P('beep'); hud.note('颠倒王冠出现了！'); } break;
    case 'boom': case 'c4boom': P('boom', near(e.x, e.z)); break;
    case 'burst': P('boom', near(e.x, e.z) * 0.45); break;
    case 'crate': case 'brick': P('crate', near(e.x, e.z)); break;
    case 'grass': P('grass', near(e.x, e.z)); break;
    case 'rustle': if (!mine) P('rustle', near(e.x, e.z)); break;
    case 'zap': P('zap', near(e.x, e.z)); pop('滋！', e.x, e.y - 0.3, e.z, '#ffe14d'); break;
    case 'slip': P('slip', near(e.x, e.z)); pop('哎哟', e.x, 0, e.z, '#ffe35c'); break;
    case 'frozen': P('frozen', near(e.x, e.z)); pop('定住！', e.x, e.y, e.z, '#8fe9ff'); if (e.v === me) hud.note('被定住了，队友碰你一下能提前解开'); break;
    case 'chicked': P('chick', near(e.x, e.z)); pop('咯咯哒！', e.x, e.y, e.z, '#ffe14d'); break;
    case 'swap': P('swap', near(e.x, e.z)); break;
    case 'use': if (['freeze', 'chick'].includes(e.k)) P('magic', near(e.x, e.z)); else if (e.k !== 'swap') P('pebble', near(e.x, e.z)); break;
    case 'fail': if (mine) { P('fail'); hud.note(e.m, 1300); } break;
    case 'jump': P('jump', mine ? 1 : near(e.x, e.z) * 0.3); if (mine) hud.task('jump'); break;
    case 'land': P('land', mine ? 1 : near(e.x, e.z) * 0.3); break;
    case 'bounce': P('bounce', near(e.x, e.z)); break;
    case 'ambush': if (e.p === me) hud.say('偷袭！', '', 800, '#7dffa0'); break;
    case 'heal': P('heal', e.v === me || e.by === me ? 1 : 0.4); { const p = S?.P.find((q) => q.id === e.v); if (p?.x !== undefined) pop('+1', p.x, p.y, p.z, '#7dffa0'); } if (e.by === me) hud.task('heal'); break;
    case 'revive': P('heal'); if (e.v === me) hud.say('回来了！', `${who(e.by)?.name || '队友'}救了你`, 1300, '#7dffa0'); else if (e.by === me) hud.say('救援成功', '', 1100, '#7dffa0'); break;
    case 'thaw': P('heal', 0.6); break;
    case 'down': if (e.v === me) P('out'); else { P('pop', at(e.v)); const v = who(e.v), m = who(me); if (v && m && v.team === m.team) hud.note(`${v.name}倒地了，快去碰住他 2 秒！`); } break;
    case 'out': if (e.v === me) P('out'); else P('pop', near(e.x, e.z)); break;
    case 'ko': {
      const v = who(e.v), k = who(e.k);
      if (!v) break;
      hud.kill(k?.name, v.name, e.how, e.k === me);
      if (e.k === me) {
        P('ko');
        if (local) session.hitstop(0.13);
        if (e.multi > 1) hud.say(MULTI[Math.min(5, e.multi)], '', 1300, '#ffd23f');
        else if (e.first) hud.say('首杀！', '', 1200, '#ffd23f');
        else if (e.streak && e.streak % 3 === 0) hud.say(e.streak >= 6 ? '无人能挡！' : '势如破竹！', `连续击倒 ${e.streak} 个`, 1300, '#ffd23f');
        else hud.say('击倒！', '', 800);
      } else if (e.v === me && k) hud.note(`被 ${k.name} 击倒了`);
      break;
    }
    case 'round': {
      const m = who(me), c = session.cfg;
      if (c.mode === 'practice') break;
      if (c.mode === 'bomb') hud.say(m?.side === e.atk ? '进攻！' : '防守！', m?.side === e.atk ? '把炸弹装到 A 点或 B 点' : '守住 A 点和 B 点，别让他们装炸弹', 2700, m?.side === e.atk ? '#ffb02e' : '#8fd0ff');
      else hud.say(c.mode === 'battle' ? `第 ${e.n} 局` : MODES[c.mode].name, MODES[c.mode].desc.split('。')[0], 2600);
      count.n = 3;
      break;
    }
    case 'go': P('go'); if (session.cfg.mode !== 'practice') hud.say('开始！', '', 700, '#ffd23f'); else hud.note('左上角是小任务，慢慢来'); break;
    case 'planted': P('alarm'); hud.say('炸弹已安装', `${'AB'[e.s]} 点`, 1700, '#ff8f7a'); audio.tempo(1.25); break;
    case 'defused': P('win'); break;
    case 'c4drop': break;
    case 'roundEnd': {
      const m = who(me), c = session.cfg, won = m && e.w === m.team, why = { boom: '炸弹爆炸了', defused: '炸弹拆掉了', time: '时间到', ko: '' }[e.why] || '';
      if (local) { session.scale = 0.35; setTimeout(() => { if (session) session.scale = 1; }, 1100); }
      audio.tempo(1);
      const name = e.w === null ? '平局' : c.teams ? `${TEAM_NAMES[e.w]}赢下这局` : won ? '你赢下这局' : `${roster().find((r) => r.team === e.w)?.name || ''}赢下这局`;
      hud.say(name, why, 2600, won ? '#ffd23f' : '#ffffff'); P(won ? 'win' : e.w === null ? 'go' : 'lose');
      break;
    }
    case 'over': {
      const r = e.result, m = r.rows.find((q) => q.id === me);
      audio.tempo(1); audio.music('menu');
      P(r.winner !== null && m?.team === r.winner ? 'win' : 'lose');
      hud.say('时间到！', '', 1200);
      show.result = r;
      const s = session;
      setTimeout(() => { if (session === s && playing) { overShown = true; show('result'); } }, 1300);
      break;
    }
  }
}
const count = { n: 0 };

// ───────────── 主循环 ─────────────
function context() {
  const me = S?.P.find((p) => p.id === session.selfId);
  const x = me?.x ?? stage.focus.x, z = me?.z ?? stage.focus.z, y = me?.y ?? 0, t = roster().find((r) => r.id === session.selfId)?.team;
  const teams = new Map(roster().map((r) => [r.id, r.team]));
  return { x, y, z, crown: me?.fx?.crown > 0, foes: (S?.P || []).filter((p) => p.on && !p.hid && !p.dn && teams.get(p.id) !== t), unproject: (a, b, c) => px.unproject(a, b, c) };
}
const idle = { mx: 0, mz: 0, yaw: 0, dist: 6, jump: false, slash: false, shoot: false, use: false, use2: false, wep: 0 };
let lastT = performance.now(), slow = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  if (!session) return;
  const free = playing && !screen;
  const ctx = context();
  const f = session.frame(dt, () => (free ? input.sample(ctx) : { ...idle, yaw: input.yaw || 0, wep: input.wep }));
  S = f.S;
  if (session.rosterVer !== rosterSeen) { rosterSeen = session.rosterVer; stage.setRoster(roster()); }
  const me = S.P.find((p) => p.id === session.selfId), teams = new Map(roster().map((r) => [r.id, r.team])), mt = teams.get(session.selfId);
  for (const p of S.P) p.mate = mt !== undefined && teams.get(p.id) === mt;
  for (const e of f.events) react(e);

  // 镜头：跟自己；倒下后看队友；菜单时慢慢巡游
  let look;
  if (playing && me?.on) { const d = input.device === 'mouse' ? 1.9 : 0.9; look = { x: me.x + Math.cos(me.a) * d * (me.fx.crown ? 0 : 1), z: me.z + Math.sin(me.a) * d * (me.fx.crown ? 0 : 1), y: me.y, speed: 8 }; cam.x = me.x; cam.z = me.z; }
  else if (playing) {
    let q = S.P.find((p) => p.id === spectate && p.on && !p.hid);
    if (!q && !S.me?.back) { q = S.P.find((p) => p.on && p.mate && p.x !== undefined) || S.P.find((p) => p.on && p.x !== undefined); spectate = q?.id; }
    look = q ? { x: q.x, z: q.z, y: q.y, speed: 3 } : { ...cam, speed: 5 };
  } else { const t = now / 1000, W = stage.world; look = { x: W.w / 2 + Math.sin(t * 0.13) * 6, z: W.h / 2 + 1 + Math.cos(t * 0.17) * 3, speed: 1.2 }; }

  if (S.ph === 'count' && playing && session.cfg.mode !== 'practice') { const n = Math.ceil(S.end); if (n > 0 && n < count.n + 0.5 && n <= 3) { count.n = n - 1; audio.play('count'); } }
  if (playing && S.ph === 'play' && S.end < 10.5 && S.end > 0 && session.cfg.mode !== 'practice') { const n = Math.ceil(S.end); if (n !== count.b) { count.b = n; audio.play('beep', 0.7); audio.tempo(1.25); } }
  if (S.ph === 'over') stage.confetti();
  if (me?.on && playing) {
    if (Math.hypot(me.vx, me.vz) > 3) hud.task('move');
    if (S.me?.hid) hud.task('hide');
  }
  stage.frame(S, dt, { self: session.selfId, look, simDt: f.simDt });
  overlay.draw(S, dt, { self: session.selfId, roster: playing ? roster() : [], input, world: stage.world, aim: free, sites: playing ? stage.world.sites : null, time: now / 1000 });
  if (playing) {
    const tch = isTouch();
    if (touchEl.hidden === tch) { touchEl.hidden = !tch; document.body.classList.toggle('touch', tch); }
    hud.update(S, { self: session.selfId, roster: roster(), cfg: session.cfg, input, touch: tch });
  }
  // 连续掉帧就自动换到流畅画质
  slow = dt > 0.034 ? slow + 1 : Math.max(0, slow - 2);
  if (slow > 150 && px.quality && playing && !document.hidden) { px.quality = cfg.quality = 0; stage.sun.shadow.mapSize.set(1024, 1024); stage.sun.shadow.map?.dispose(); stage.sun.shadow.map = null; px.resize(); slow = -1e9; }
}
addEventListener('resize', () => { px.resize(); overlay.resize(); });
document.fonts?.load('12px "Fusion Pixel"', '咻').then(() => overlay.cache.clear()).catch(() => {});

attract();
show('home');
requestAnimationFrame(tick);
// 自动化测试用的只读窗口
window.__game = { get S() { return S; }, get session() { return session; }, stage, px, input, cfg, play, begin, THREE };
