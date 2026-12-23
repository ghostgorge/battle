import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_HP, MODES } from '../shared/constants.js';
import { match, run, put, press, arena, saw } from './helpers.js';

test('藏在高草里，对手的快照里没有位置；走近或出手才暴露', () => {
  const { s, P: [a, b] } = match(); arena(s);
  s.world.grass[s.world.idx(15, 11)] = 1;
  put(s, a, 8, 11); put(s, b, 15.5, 11.5, Math.PI); run(s, 0.1);
  const see = () => s.snapshot(a.id).P.find((p) => p.id === b.id);
  b.reveal = 0;
  assert.equal(see().hid, 1); assert.equal(see().x, undefined);
  put(s, a, 14.2, 11.5); assert.ok(see().x, '走近能看见');
  put(s, a, 8, 11); press(b, { yaw: Math.PI, shoot: true }); run(s, 0.3); press(b, { yaw: Math.PI }); run(s, 0.05);
  assert.ok(see().x, '射箭后暴露');
});

test('碰住受伤的队友 1.5 秒，帮他回一颗心', () => {
  const { s, P: [a, , c] } = match({}, 4); arena(s);
  put(s, a, 8, 11); put(s, c, 9, 11); c.hp = 2; c.hurtAt = s.t - 5;
  run(s, 1.3); assert.equal(c.hp, 2);
  run(s, 0.4); assert.equal(c.hp, 4);
  assert.equal(a.stats.heal, 1);
});

test('淘汰赛：队友能把倒下的人救起来；全倒下就输掉这一局', () => {
  const { s, P: [a, b, c, d] } = match({ mode: 'battle' }, 4); arena(s);
  put(s, a, 8, 11); put(s, c, 9, 11); put(s, b, 20, 5); put(s, d, 22, 5);
  s.hurt(c, MAX_HP, b.id, 'sword');
  assert.ok(c.down && c.alive);
  put(s, c, 9, 11); run(s, 2.4);
  assert.ok(!c.down); assert.equal(c.hp, 2); assert.equal(a.stats.save, 1);
  c.inv = 0; s.hurt(c, MAX_HP, b.id, 'sword'); a.inv = 0; s.hurt(a, MAX_HP, b.id, 'sword'); run(s, 0.1);
  assert.equal(s.phase, 'roundEnd'); assert.equal(s.wins[1], 1);
});

test('道场：3 秒后复活，到时间结算，击倒多的赢', () => {
  const { s, P: [a, b] } = match({ time: 12 }); arena(s);
  put(s, a, 8, 11); put(s, b, 14, 11);
  s.hurt(b, MAX_HP, a.id, 'sword');
  assert.ok(!b.alive);
  run(s, 2.8); assert.ok(!b.alive);
  run(s, 0.4); assert.ok(b.alive); assert.equal(b.hp, MAX_HP);
  run(s, 12);
  assert.equal(s.phase, 'over'); assert.equal(s.result().winner, 0);
});

test('拆弹：装弹、拆弹、爆炸、换边', () => {
  const { s, P: [a, b] } = match({ mode: 'bomb' }); arena(s);
  const site = s.world.sites[0], rule = MODES.bomb;
  const atk = s.atk ? b : a, def = s.atk ? a : b;
  put(s, def, 16, 1.5); put(s, atk, 16, 20);
  press(atk, { use: true }); run(s, 0.3); assert.equal(s.c4.state, 'carried', '不在点上装不了');
  put(s, atk, site.x, site.z); press(atk, { use: true }); run(s, rule.plant - 0.2); assert.equal(s.c4.state, 'carried');
  run(s, 0.4); assert.equal(s.c4.state, 'planted');
  put(s, atk, 16, 20); put(s, def, site.x, site.z); press(def, { use: true }); run(s, rule.defuse + 0.1);
  assert.equal(s.c4.state, 'defused'); assert.equal(s.wins[def.side], 1);
  const was = s.atk;
  run(s, 7.5); assert.equal(s.phase, 'play'); assert.notEqual(s.atk, was, '下一局攻守互换');
  arena(s);
  const atk2 = s.players.find((p) => p.c4); put(s, atk2, site.x, site.z); press(atk2, { use: true }); run(s, rule.plant + 0.1);
  put(s, atk2, 16, 20); put(s, s.players.find((p) => p !== atk2), 16, 1.5);
  run(s, rule.fuse + 0.1); assert.equal(saw(s, 'c4boom').length, 1); assert.equal(s.wins[atk2.side], 2, '防守方换到进攻后又赢一局');
});
