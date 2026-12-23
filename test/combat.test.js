import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_HP, BOW, ITEM_IDS } from '../shared/constants.js';
import { match, run, put, press, arena, saw } from './helpers.js';

const duel = (gap = 6, opt) => {
  const m = match(opt); arena(m.s);
  put(m.s, m.P[0], 8, 11, 0); put(m.s, m.P[1], 8 + gap, 11, Math.PI);
  return m;
};
const shoot = (s, p, hold = 0.7) => { const yaw = p.inp.yaw; press(p, { yaw, shoot: true }); run(s, hold); press(p, { yaw }); run(s, 1 / 60); };

test('射中掉一颗心，箭落在地上，要亲手捡回来', () => {
  const { s, P: [a, b] } = duel();
  shoot(s, a); run(s, 1);
  assert.equal(b.hp, MAX_HP - 2);
  assert.equal(a.arrows, BOW.start - 1);
  const arrow = s.picks.find((o) => o.k === 'arrow');
  assert.ok(arrow, '地上应该有一支箭');
  run(s, 1);
  assert.equal(a.arrows, BOW.start - 1, '不去捡就不会自己回来');
  put(s, b, 25, 18); put(s, a, arrow.x, arrow.z); run(s, 0.6);
  assert.equal(a.arrows, BOW.start);
});

test('砍刀能斩断飞来的箭，两截断箭修成一支', () => {
  const { s, P: [a, b] } = duel(7);
  b.arrows = 3;
  for (let n = 0; n < 2; n++) {
    put(s, a, 8, 11, 0); put(s, b, 15, 11, Math.PI);
    shoot(s, a);
    run(s, 0.8, () => {
      const q = s.proj.find((o) => o.k === 'arrow');
      press(b, { yaw: Math.PI, slash: !!q && b.x - q.x < 2.9 });
    });
  }
  assert.equal(b.hp, MAX_HP);
  assert.equal(saw(s, 'cut').length, 2);
  for (const o of s.picks.filter((q) => q.k === 'broken')) { put(s, b, o.x, o.z); run(s, 0.6); }
  assert.equal(b.arrows, 4);
});

test('最后一刻挥刀会把箭弹回去打中射手', () => {
  const { s, P: [a, b] } = duel(7);
  shoot(s, a);
  run(s, 1.2, () => { const q = s.proj.find((o) => o.owner === a.id); press(b, { yaw: Math.PI, slash: !!q && b.x - q.x < 1.35 }); });
  assert.equal(saw(s, 'parry').length, 1);
  assert.equal(b.hp, MAX_HP);
  assert.equal(a.hp, MAX_HP - 2);
});

test('跳起来能躲过箭', () => {
  const { s, P: [a, b] } = duel(6);
  shoot(s, a);
  run(s, 1, () => { const q = s.proj[0]; press(b, { yaw: Math.PI, jump: b.y > 0 || (!!q && b.x - q.x < 5) }); });
  assert.equal(b.hp, MAX_HP);
});

test('砖墙挡箭，箭插在墙上', () => {
  const { s, P: [a, b] } = duel(6);
  const k = s.world.idx(11, 11); s.world.block[k] = 2; s.world.height[k] = 2;
  shoot(s, a); run(s, 0.8);
  assert.equal(b.hp, MAX_HP);
  assert.ok(s.picks.some((o) => o.k === 'arrow' && o.stuck));
});

test('盔甲挡一次就碎，下一次照样受伤', () => {
  const { s, P: [a, b] } = duel(1.2);
  b.armor = 1;
  const slash = () => { put(s, a, 8, 11, 0); put(s, b, 9.2, 11, Math.PI); press(a, { yaw: 0, slash: true }); run(s, 0.1); press(a, { yaw: 0 }); run(s, 1); };
  slash(); assert.equal(b.hp, MAX_HP); assert.equal(b.armor, 0);
  slash(); assert.equal(b.hp, MAX_HP - 2);
});

test('箭用光了自动换成弹弓，只打半颗心', () => {
  const { s, P: [a, b] } = duel(4);
  a.arrows = 0;
  press(a, { yaw: 0, shoot: true }); run(s, 0.05); press(a, { yaw: 0 }); run(s, 0.8);
  assert.equal(b.hp, MAX_HP - 1);
});

test('炸弹有范围伤害，还能炸开砖墙', () => {
  const { s, P: [a, b] } = duel(5);
  const k = s.world.idx(13, 12); s.world.block[k] = 2; s.world.height[k] = 2;
  a.slots = [{ id: 'bomb', n: 1 }];
  press(a, { yaw: 0, dist: 5, use: true }); run(s, 0.05); press(a, { yaw: 0 }); run(s, 1.6);
  assert.equal(saw(s, 'boom').length, 1);
  assert.equal(b.hp, MAX_HP - 2);
  assert.equal(s.world.block[k], 0);
  assert.equal(a.slots.length, 0);
});

test('颠倒王冠：方向全反，一次射五箭，而且不会被别的变身顶掉', () => {
  const { s, P: [a, b] } = duel(12);
  put(s, b, 25, 18);
  a.fx.crown = s.t + 10;
  press(a, { mx: 1 }); run(s, 0.4);
  assert.ok(a.x < 7, `按右应该往左走，实际 x=${a.x}`);
  s.drop('dragon', a.x, 0, a.z, { rest: true }); press(a); run(s, 0.6);
  assert.ok(a.fx.crown > s.t); assert.ok(!(a.fx.dragon > s.t));
  press(a, { yaw: 0, shoot: true }); run(s, 0.6); press(a, { yaw: 0 }); run(s, 1 / 60);
  assert.equal(s.proj.length, 5);
  assert.ok(s.proj.every((o) => o.vx < 0), '瞄准也是反的');
  assert.equal(a.arrows, BOW.start - 1, '五支只花一支');
});

test('定身和变鸡：中招后动不了 / 打不了，时间到恢复', () => {
  for (const k of ['freeze', 'chick']) {
    const { s, P: [a, b] } = duel(3);
    a.slots = [{ id: k, n: 1 }];
    press(a, { yaw: 0, use: true }); run(s, 0.05); press(a, { yaw: 0 }); run(s, 0.4);
    assert.ok(b.fx[k] > s.t, k);
    const x = b.x;
    press(b, { yaw: Math.PI, mx: 1, slash: true }); run(s, 0.8);
    assert.equal(saw(s, 'swing').length, 0);
    if (k === 'freeze') assert.ok(Math.abs(b.x - x) < 0.3);
    run(s, 3.2);
    assert.ok(saw(s, 'swing').length > 0);
  }
});

test('每种道具都能捡、能用，不报错', () => {
  for (const k of ITEM_IDS) {
    const { s, P: [a] } = duel(3);
    a.hp = 2; a.arrows = 2;
    if (k === 'magnet') s.drop('arrow', 8, 0, 15, { rest: true });
    s.drop(k, a.x, 0, a.z, { rest: true });
    run(s, 0.6);
    assert.ok(saw(s, 'pick').some((e) => e.k === k), `${k} 没捡起来`);
    if (a.slots.length) { press(a, { yaw: 0, use: true }); run(s, 0.05); press(a, { yaw: 0 }); run(s, 1.5); assert.ok(saw(s, 'use').some((e) => e.k === k), `${k} 没用出来`); }
  }
});
