import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS, MAP_IDS, expand } from '../shared/maps.js';
import { World } from '../shared/world.js';
import { findPath } from '../shared/nav.js';
import { Sim } from '../shared/sim.js';

for (const id of MAP_IDS) {
  test(`${MAPS[id].name}：尺寸对、两队对称、出生点都走得通`, () => {
    const g = expand(id);
    assert.equal(g.length, 22); assert.ok(g.every((r) => r.length === 32));
    for (const mode of ['dojo', 'bomb']) {
      const W = new World(id, mode);
      assert.ok(W.spawns[0].length >= 4); assert.equal(W.spawns[0].length, W.spawns[1].length);
      assert.ok(W.itemSpots.length >= 4);
      const [s] = W.spawns[0];
      const goals = [...W.spawns[0].slice(1), ...W.spawns[1], ...W.sites, ...W.itemSpots.filter((q) => !q.top)];
      for (const q of goals) assert.ok(findPath(W, s.x, s.z, q.x, q.z)?.length, `${mode}: (${s.x},${s.z}) 走不到 (${q.x},${q.z})`);
    }
  });
}

const combos = [['dojo', true], ['dojo', false], ['battle', true], ['battle', false], ['bomb', true]];
for (const [i, id] of MAP_IDS.entries()) {
  test(`${MAPS[id].name}：电脑自己能打完一整场`, () => {
    const [mode, teams] = combos[i];
    const s = new Sim({ map: id, mode, teams, diff: 'normal', seed: 11 + i });
    for (let k = 0; k < 6; k++) s.addPlayer({ id: `b${k}`, name: `b${k}`, char: 'fox', team: k % 2, bot: true });
    s.start();
    let n = 0;
    while (s.phase !== 'over' && n++ < 60 * 60 * 20) { s.step(); s.events = []; }
    assert.equal(s.phase, 'over', '20 分钟还没打完');
    for (const p of s.players) assert.ok(Number.isFinite(p.x + p.y + p.z), '坐标坏了');
    assert.ok(s.players.reduce((q, p) => q + p.stats.ko, 0) > 0);
  });
}
