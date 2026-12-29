import { CHARS, MODES, DIFFS, ITEMS, TEAM_NAMES } from '../shared/constants.js';
import { MAPS, MAP_IDS, expand } from '../shared/maps.js';
import { THEMES } from './view/terrain.js';
import { iconURL } from './view/icons.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const icon = (id) => `<img class="px" src="${iconURL(id)}" alt="">`;
let faces = {};
export const setFaces = (f) => { faces = f; };
export const face = (id) => `<img class="px" src="${faces[id] || ''}" alt="">`;

const thumbs = {};
function thumb(id) {
  if (thumbs[id]) return thumbs[id];
  const g = expand(id), T = THEMES[MAPS[id].theme], c = document.createElement('canvas');
  c.width = 32; c.height = 22;
  const x = c.getContext('2d');
  const C = { ',': T.alt[0], g: T.grass[1], T: { meadow: '#3da544', desert: '#44b04a', snow: '#36a892', forest: '#ff5d6c', dojo: '#ff9ec4' }[id], '#': T.rock[0], B: '#e5775a', b: '#ff9a7c', C: '#c08243', p: T.base[1], P: '#ffffff', k: T.base[1], K: '#ffffff', w: T.water[0], i: '#a7e3f7', q: '#d39a52', m: '#38c6ff', '=': '#ffd23f', '|': '#ffd23f', x: '#3fb466', L: '#c8493f' };
  g.forEach((r, j) => [...r].forEach((ch, i) => { x.fillStyle = C[ch] || T.base[(i * 7 + j * 3) % 5 === 0 ? 2 : 0]; x.fillRect(i, j, 1, 1); }));
  return (thumbs[id] = c.toDataURL());
}
const seg = (name, opts, cur) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-set="${name}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${l}</button>`).join('')}</div>`;

/** 模式 / 地图 / 人数 / 难度 */
function options(c) {
  return `
  <div class="pick modes">${['dojo', 'battle', 'bomb'].map((m) => `<button type="button" class="card" data-set="mode" data-v="${m}" aria-pressed="${c.mode === m}"><b>${MODES[m].name}</b><span>${MODES[m].desc}</span></button>`).join('')}<p class="about">${MODES[c.mode].desc}</p></div>
  <div class="pick maps">${MAP_IDS.map((m) => `<button type="button" class="card" data-set="map" data-v="${m}" aria-pressed="${c.map === m}"><img class="px" src="${thumb(m)}" alt=""><b>${MAPS[m].name}</b><span>${MAPS[m].desc}</span></button>`).join('')}<p class="about">${MAPS[c.map].desc}</p></div>
  <div class="opts">
    ${c.mode === 'bomb' ? '' : `<div>${seg('teams', [[true, '组队'], [false, '混战']], c.teams)}</div>`}
    <div>${seg('size', c.teams || c.mode === 'bomb' ? [[1, '1V1'], [2, '2V2'], [3, '3V3'], [4, '4V4']] : [[1, '2 人'], [2, '4 人'], [3, '6 人'], [4, '8 人']], c.size)}</div>
    <div>电脑 ${seg('diff', Object.entries(DIFFS).map(([k, d]) => [k, d.name]), c.diff)}</div>
  </div>`;
}

export const home = (s) => `
<div class="home">
  <h1 class="logo"><i>咻</i><i>咻</i><i>大</i><i>作</i><i>战</i></h1>
  <div class="cols">
    <section class="panel">
      <div class="who"><div class="big">${face(s.char)}</div><label for="name">你的名字<input type="text" id="name" maxlength="8" value="${esc(s.name)}" placeholder="不填也可以" autocomplete="off" spellcheck="false"></label></div>
      <div class="chars">${CHARS.map((c) => `<button type="button" data-char="${c.id}" aria-label="${c.name}" title="${c.name}" aria-pressed="${s.char === c.id}">${face(c.id)}</button>`).join('')}</div>
    </section>
    <section class="acts">
      <button class="btn go" data-go="setup">开始对战</button>
      <button class="btn leaf" data-go="practice">练习场</button>
      <div class="two"><button class="btn pink slim" data-go="guide">玩法和道具</button><button class="btn slim" data-go="settings">声音和画面</button></div>
    </section>
  </div>
</div>`;

const head = (t) => `<div class="head"><button class="btn slim" data-go="home">返回</button><h2>${t}</h2></div>`;

export const setup = (s) => `<div class="panel wide sheet">${head('选个玩法')}<div class="scroll">${options(s)}</div><button class="btn go" data-go="play">开始</button></div>`;

const KEYS = [['W A S D', '移动'], ['空格', '跳跃'], ['左键', '砍刀'], ['右键', '按住拉弓，松开射箭'], ['E', '用道具一'], ['Q', '用道具二'], ['F', '弓箭 / 弹弓'], ['J', '砍（只用键盘时）'], ['K', '射（只用键盘时）']];
const TAPS = [['stick', '拖左边的摇杆', '往哪拖就往哪走。手指按在左半边哪里，摇杆就出现在哪里。'], ['sword', '砍刀键', '点一下挥刀，会自动朝向身边的敌人。'], ['bow', '弓箭键', '按住拉弓，松开射箭。按住以后拖动，可以自己瞄准方向。'], ['jump', '跳跃键', '点一下跳起来，有飞翼时按住能滑翔。'], ['bomb', '道具键', '捡到的道具会出现在圆圈里，点一下就用。按住拖动可以选方向。'], ['sling', '换武器键', '在弓箭和弹弓之间切换。']];
export const guide = (touch) => `<div class="panel wide sheet">${head('玩法和道具')}<div class="scroll">
  ${touch ? `<div class="guide">${TAPS.map(([i, a, b]) => `<div>${i === 'stick' ? '<i class="mini-stick"></i>' : icon(i)}<p><b>${a}</b><span>${b}</span></p></div>`).join('')}</div>` : `<div class="keys">${KEYS.map(([k, t]) => `<span>${k.split(' ').map((q) => `<kbd>${q}</kbd>`).join('')}${t}</span>`).join('')}</div>`}
  <div class="guide">
    ${[['heart', '三颗心', '刀和箭打掉一颗，弹弓打掉半颗。碰住队友 1.5 秒能帮他回一颗。'], ['sword', '斩断飞箭', '箭飞过来时挥刀就能斩断。最后一刻才挥，会把箭弹回去！'], ['arrow', '捡箭', '射出去的箭会插在地上、墙上，要走过去捡回来。断箭捡两截能修好一支。'], ['eye', '躲草丛', '在草里别人看不见你，出手就会暴露。草能被砍掉，过一会儿再长出来。从草里偷袭多打半颗心。'], ['jump', '跳', '能跳过飞箭、电网，也能跳上一格高的砖块。踩蓝蘑菇会弹得很高。'], ['sling', '弹弓', '没箭时自动换成弹弓，石子用不完，但是射得近。']].map(([i, a, b]) => `<div>${icon(i)}<p><b>${a}</b><span>${b}</span></p></div>`).join('')}
    ${Object.entries(ITEMS).map(([k, i]) => `<div>${icon(k)}<p><b>${i.name}</b><span>${i.desc}</span></p></div>`).join('')}
  </div></div></div>`;

export const settings = (s, pause) => `<div class="panel wide small"><div class="head"><h2>${pause ? '暂停' : '声音和画面'}</h2></div>
  <div class="sets"><label for="v-sfx">音效<input type="range" id="v-sfx" min="0" max="1" step=".05" value="${s.sfx}"></label><label for="v-mus">音乐<input type="range" id="v-mus" min="0" max="1" step=".05" value="${s.music}"></label>
  <div class="opts"><div>画面 ${seg('quality', [[1, '精细'], [0, '流畅']], s.quality)}</div></div></div>
  ${pause ? '<div class="two"><button class="btn go" data-go="resume">继续</button><button class="btn red" data-go="quit">退出对局</button></div>' : '<button class="btn go" data-go="home">好了</button>'}</div>`;

/** 颁几个有趣的小奖，输了也有得看 */
function awards(rows) {
  const best = (k, min = 1) => { const s = [...rows].sort((a, b) => b[k] - a[k])[0]; return s && s[k] >= min ? s : null; };
  const out = [];
  for (const [k, n, u, min] of [['cut', '斩箭高手', '支', 3], ['parry', '弹反大师', '次', 2], ['ambush', '草丛伏兵', '次', 1], ['save', '救援天使', '次', 1], ['heal', '贴贴医生', '次', 2], ['crown', '颠倒之王', '次', 1], ['items', '道具大胃王', '个', 5], ['arrowsPicked', '捡箭小能手', '支', 8]]) { const p = best(k, min); if (p) out.push(`<span>${n}：${esc(p.name)} ${p[k]} ${u}</span>`); }
  return out.slice(0, 5).join('');
}
export function result(R, self) {
  const me = R.rows.find((r) => r.id === self), win = R.winner === null ? null : me && me.team === R.winner;
  const w = R.winner === null ? '平局！' : win ? '你赢了！' : R.teams ? `${TEAM_NAMES[R.winner]}获胜` : `${esc(R.rows.find((r) => r.team === R.winner)?.name || '')}获胜`;
  const rows = [...R.rows].sort((a, b) => (R.teams ? a.side - b.side : 0) || b.score - a.score || b.ko - a.ko);
  return `<div class="panel wide sheet end"><div class="top"><p class="verdict">${w}</p>${R.teams ? `<p class="score">${TEAM_NAMES[0]} ${R.score[0]} : ${R.score[1]} ${TEAM_NAMES[1]}</p>` : ''}
</div>
  <div class="scroll"><div class="awards">${awards(R.rows)}</div>
  <table><thead><tr><th>玩家</th><th>击倒</th><th>倒下</th><th>斩箭</th><th>救援</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.id === self ? 'me' : ''}"><td><i style="background:${r.color}"></i>${face(r.char)}${esc(r.name)}</td><td>${r.ko}</td><td>${r.out}</td><td>${r.cut}</td><td>${r.save + r.heal}</td></tr>`).join('')}</tbody></table></div>
  <div class="two"><button class="btn go" data-go="play">再来一局</button><button class="btn" data-go="setup">换个玩法</button></div></div>`;
}
