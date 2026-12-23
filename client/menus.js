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
const seg = (name, opts, cur, off = false) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-set="${name}" data-v="${v}" aria-pressed="${String(v) === String(cur)}" ${off ? 'disabled' : ''}>${l}</button>`).join('')}</div>`;

/** 模式 / 地图 / 人数 / 难度，单机设置和联网房间共用 */
export function options(c, { off = false, net = false } = {}) {
  const total = c.size * 2, dis = off ? 'disabled' : '';
  return `
  <div class="pick modes">${['dojo', 'battle', 'bomb'].map((m) => `<button type="button" class="card" data-set="mode" data-v="${m}" aria-pressed="${c.mode === m}" ${dis}><b>${MODES[m].name}</b><span>${MODES[m].desc}</span></button>`).join('')}</div>
  <div class="pick maps">${MAP_IDS.map((m) => `<button type="button" class="card" data-set="map" data-v="${m}" aria-pressed="${c.map === m}" ${dis}><img class="px" src="${thumb(m)}" alt=""><b>${MAPS[m].name}</b><span>${MAPS[m].desc}</span></button>`).join('')}</div>
  <div class="opts">
    ${c.mode === 'bomb' ? '' : `<div>${seg('teams', [[true, '组队'], [false, '混战']], c.teams, off)}</div>`}
    <div>${seg('size', c.teams || c.mode === 'bomb' ? [[1, '1V1'], [2, '2V2'], [3, '3V3'], [4, '4V4']] : [[1, '2 人'], [2, '4 人'], [3, '6 人'], [4, '8 人']], c.size, off)}</div>
    <div>电脑 ${seg('diff', Object.entries(DIFFS).map(([k, d]) => [k, d.name]), c.diff, off)}</div>
    ${net ? `<div>空位 ${seg('fill', [[true, '电脑补上'], [false, '不补']], c.fill, off)}</div>` : ''}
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
      <button class="btn go" data-go="setup">打电脑</button>
      <button class="btn net" data-go="online">和朋友联网</button>
      <button class="btn leaf" data-go="practice">练习场</button>
      <div class="two"><button class="btn pink slim" data-go="guide">玩法和道具</button><button class="btn slim" data-go="settings">声音和画面</button></div>
    </section>
  </div>
</div>`;

const head = (t, extra = '') => `<div class="head"><h2>${t}</h2>${extra}<button class="btn slim" data-go="home">返回</button></div>`;

export const setup = (s) => `<div class="panel wide">${head('打电脑')}${options(s)}<button class="btn go stick" data-go="play">开始</button></div>`;

export const online = (s, st) => `
<div class="panel" style="width:min(100%,48rem);display:grid;gap:1.3rem">${head('和朋友联网')}
  <div class="two"><button class="btn go" data-net="quick">快速加入<small>自动找房间，马上开打</small></button><button class="btn net" data-net="create">开新房间<small>把房间号告诉朋友</small></button></div>
  <form id="join" class="row"><label for="code">房间号</label><input type="text" id="code" maxlength="4" placeholder="4 位" autocomplete="off" autocapitalize="characters" style="width:12rem;text-transform:uppercase"><button class="btn leaf">进入房间</button></form>
  <p class="hint" id="net-state">${esc(st || '')}</p>
  <details ${s.server ? 'open' : ''}><summary class="hint">服务器地址（一般不用改）</summary><input type="text" id="server" value="${esc(s.server || '')}" placeholder="留空 = 当前网站" autocomplete="off" spellcheck="false" style="margin-top:.6rem"></details>
</div>`;

export function lobby(r) {
  const host = r.host === r.you, me = r.players.find((p) => p.id === r.you);
  const side = (n) => `<div class="side ${n ? 'r' : ''}"><h3>${r.cfg.teams || r.cfg.mode === 'bomb' ? TEAM_NAMES[n] : n ? '玩家' : '玩家'}${me?.side !== n ? `<button class="btn slim" data-side="${n}">换到这边</button>` : ''}</h3>${r.players.filter((p) => p.side === n).map((p) => `<div>${face(p.char)}<span>${esc(p.name)}${p.id === r.host && !r.auto ? '（房主）' : ''}${p.id === r.you ? '（你）' : ''}</span></div>`).join('')}</div>`;
  return `<div class="panel wide tight"><div class="head"><h2>${r.auto ? '快速匹配' : '房间'}</h2>${r.auto ? '' : `<span class="code">${esc(r.code)}</span>`}<button class="btn slim" data-net="leave">离开</button></div>
  <div class="sides">${side(0)}${side(1)}</div>
  ${r.auto ? `<p>${r.playing ? '这一局快结束了，马上轮到你。' : `${Math.max(0, r.startIn)} 秒后开始：${MAPS[r.cfg.map].name} · ${MODES[r.cfg.mode].name}。空位由电脑补上。`}</p>` : `${options(r.cfg, { off: !host, net: true })}${r.playing ? '<p>对局进行中。</p>' : host ? '<button class="btn go stick" data-net="start">开始</button>' : '<p>等房主点开始。</p>'}`}</div>`;
}

export const guide = () => `<div class="panel wide">${head('玩法和道具')}<div class="scroll" style="display:grid;gap:1.2rem">
  <div class="keys"><span><kbd>W A S D</kbd>移动</span><span><kbd>空格</kbd>跳跃</span><span><kbd>左键</kbd>砍刀</span><span><kbd>右键</kbd>按住拉弓，松开射箭</span><span><kbd>E</kbd><kbd>Q</kbd>用道具</span><span><kbd>F</kbd>弓箭 / 弹弓</span><span><kbd>J</kbd>砍 <kbd>K</kbd>射（只用键盘时）</span></div>
  <div class="guide">
    ${[['heart', '三颗心', '刀和箭打掉一颗，弹弓打掉半颗。碰住队友 1.5 秒能帮他回一颗。'], ['sword', '斩断飞箭', '箭飞过来时挥刀就能斩断。最后一刻才挥，会把箭弹回去！'], ['arrow', '捡箭', '射出去的箭会插在地上、墙上，要走过去捡回来。断箭捡两截能修好一支。'], ['eye', '躲草丛', '在草里别人看不见你，出手就会暴露。草能被砍掉，过一会儿再长出来。从草里偷袭多打半颗心。'], ['jump', '跳', '能跳过飞箭、电网，也能跳上一格高的砖块。踩蓝蘑菇会弹得很高。'], ['sling', '弹弓', '没箭时自动换成弹弓，石子用不完，但是射得近。']].map(([i, a, b]) => `<div>${icon(i)}<p><b>${a}</b><span>${b}</span></p></div>`).join('')}
    ${Object.entries(ITEMS).map(([k, i]) => `<div>${icon(k)}<p><b>${i.name}</b><span>${i.desc}</span></p></div>`).join('')}
  </div></div></div>`;

export const settings = (s, pause) => `<div class="panel" style="width:min(100%,38rem);display:grid;gap:1.4rem"><div class="head"><h2>${pause ? (pause === 'net' ? '菜单' : '暂停') : '声音和画面'}</h2></div>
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
export function result(R, self, net) {
  const me = R.rows.find((r) => r.id === self), win = R.winner === null ? null : me && me.team === R.winner;
  const w = R.winner === null ? '平局！' : win ? '你赢了！' : R.teams ? `${TEAM_NAMES[R.winner]}获胜` : `${esc(R.rows.find((r) => r.team === R.winner)?.name || '')}获胜`;
  const rows = [...R.rows].sort((a, b) => (R.teams ? a.side - b.side : 0) || b.score - a.score || b.ko - a.ko);
  return `<div class="panel wide" style="width:min(100%,60rem)"><p class="verdict">${w}</p>${R.teams ? `<p style="text-align:center;font-size:2rem">${TEAM_NAMES[0]} ${R.score[0]} : ${R.score[1]} ${TEAM_NAMES[1]}</p>` : ''}
  <div class="awards">${awards(R.rows)}</div>
  <table><thead><tr><th>玩家</th><th>击倒</th><th>倒下</th><th>斩箭</th><th>救援</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.id === self ? 'me' : ''}"><td><i style="background:${r.color}"></i>${face(r.char)}${esc(r.name)}</td><td>${r.ko}</td><td>${r.out}</td><td>${r.cut}</td><td>${r.save + r.heal}</td></tr>`).join('')}</tbody></table>
  ${net ? '<p class="hint" style="text-align:center">几秒后回到房间</p>' : '<div class="two"><button class="btn go" data-go="play">再来一局</button><button class="btn" data-go="setup">换个玩法</button></div>'}</div>`;
}
