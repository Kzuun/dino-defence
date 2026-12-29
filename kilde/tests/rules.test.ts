import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/core/balance.ts';
import { center, coreDistance, idx, isCore, LANES, toCell } from '../src/core/grid.ts';
import { Sim } from '../src/core/sim.ts';

const make = () => { const s = new Sim(1); s.addPlayer(1); s.scrap = 5000; s.tick(1 / 60); s.drain(); return s; };
const run = (s: Sim, sec: number) => { for (let i = 0; i < sec * 60; i++) s.tick(1 / 60); };
const stand = (s: Sim, x: number, z: number) => { const p = s.players.get(1)!; p.x = center(x) + 1.7; p.z = center(z); return p; };

test('alle tre retninger har vei til kjernen', () => {
  const s = make();
  for (const l of LANES) {
    let c = idx(Math.round(l[0].x) - (l[0].x > 0 ? 1 : 0), Math.round(l[0].z)), n = 0;
    while (s.grid.next[c] >= 0 && n++ < 200) c = s.grid.next[c];
    assert.ok(n > 15 && n < 100, 'steg: ' + n);
  }
});
test('bygging koster skrap og avviser ugyldige plasser', () => {
  const s = make();
  assert.equal(s.request(1, 'place', { type: 'mg', x: 5, z: 5 }), '');
  assert.equal(s.scrap, 5000 - B.STRUCTS.mg.cost);
  assert.equal(s.request(1, 'place', { type: 'wall', x: 5, z: 5 }), 'Opptatt');
  assert.equal(s.request(1, 'place', { type: 'wall', x: 0, z: 0 }), 'Opptatt');
  assert.equal(s.request(1, 'place', { type: 'wall', x: 20, z: 0 }), 'Utenfor byggeområdet');
  s.scrap = 3;
  assert.equal(s.request(1, 'place', { type: 'wall', x: 6, z: 5 }), 'For lite skrap');
});
test('våpen tas av, tårnet blir stille, og våpenet fylles når det settes tilbake', () => {
  const s = make();
  s.request(1, 'place', { type: 'mg', x: 5, z: 5 });
  const id = [...s.structs.keys()][0], p = stand(s, 5, 5);
  assert.equal(s.request(1, 'detach', { id }), '');
  assert.equal(p.held!.ammo, 180);
  assert.equal(s.request(1, 'detach', { id }), 'Tårnet er tomt');
  assert.equal(s.request(1, 'sell', { id }), 'Sett våpenet tilbake først');
  const e = s.spawn('raptor', 0); e.x = center(5) + 6; e.z = center(5); p.x = -20;
  s.drain(); run(s, 0.5);
  assert.ok(!s.drain().some(v => v.t === 'tshot'), 'tomt tårn skal ikke skyte');
  p.held!.ammo = 5; s.enemies.clear(); stand(s, 5, 5);
  assert.equal(s.request(1, 'attach', { id }), '');
  assert.equal(s.request(1, 'detach', { id }), '');
  assert.equal(p.held!.ammo, 180);
});
test('tårnvåpen passer bare på samme type, og kan slippes og plukkes opp', () => {
  const s = make();
  s.request(1, 'place', { type: 'mg', x: 5, z: 5 }); s.request(1, 'place', { type: 'cannon', x: 5, z: 6 });
  const [a, b] = [...s.structs.keys()], p = stand(s, 5, 5);
  s.request(1, 'detach', { id: a });
  assert.equal(s.request(1, 'attach', { id: b }), 'Passer ikke her');
  assert.equal(s.request(1, 'drop'), ''); assert.equal(p.held, null);
  assert.equal(s.request(1, 'pickup', { id: [...s.items.keys()][0] }), ''); assert.equal(p.held!.type, 'mg');
});
test('våpen på bakken går tilbake til tårnet når bølgen er over', () => {
  const s = make();
  s.request(1, 'place', { type: 'mg', x: 5, z: 5 });
  const id = [...s.structs.keys()][0]; stand(s, 5, 5);
  s.request(1, 'detach', { id }); s.request(1, 'drop'); s.request(1, 'start'); s.queue = []; run(s, 0.1);
  assert.equal(s.phase, 'build'); assert.ok(s.structs.get(id)!.gun); assert.equal(s.items.size, 0);
});
test('fiender går rundt en kort mur, men bryter seg gjennom en ring', () => {
  const s = make();
  for (let x = -3; x <= 3; x++) s.request(1, 'place', { type: 'wall', x, z: -8 });
  s.players.get(1)!.x = 40; s.players.get(1)!.z = 40;
  s.spawn('raptor', 0); run(s, 16);
  assert.ok([...s.structs.values()].every(w => w.hp === B.STRUCTS.wall.hp), 'muren skal være urørt');
  assert.ok(s.coreHp < B.CORE_HP, 'raptoren skal ha nådd kjernen');
  const t = make();
  for (let x = -5; x <= 4; x++) for (let z = -5; z <= 4; z++) if (x === -5 || x === 4 || z === -5 || z === 4) t.request(1, 'place', { type: 'wall', x, z });
  t.players.get(1)!.x = 40; t.players.get(1)!.z = 40;
  t.spawn('trike', 0); run(t, 60);
  assert.ok(t.structs.size < 36, 'muren skal være brutt');
  assert.ok(t.coreHp < B.CORE_HP);
});
test('spilleren går gjennom porten, men ikke gjennom muren', () => {
  for (const [type, passes] of [['gate', true], ['wall', false]] as const) {
    const s = make(), p = s.players.get(1)!;
    for (let x = -13; x <= 12; x++) s.request(1, 'place', { type: x === 3 ? type : 'wall', x, z: 5 });
    p.x = center(3); p.z = center(3); p.input.mz = 1; run(s, 2);
    assert.equal(p.z > center(5), passes, type);
  }
});
test('skudd treffer, og hodet på en raptor gir dobbel skade', () => {
  const s = make(), p = s.players.get(1)!, e = s.spawn('raptor', 0);
  Object.assign(e, { x: 0, z: 15, yaw: Math.PI }); 
  const shoot = (y: number, z: number) => { const l = Math.hypot(y - 1.6, z - 5); return s.ray(0, 1.6, 5, 0, (y - 1.6) / l, (z - 5) / l, 60); };
  assert.equal(shoot(1.5, 13.9).m, 2); assert.equal(shoot(0.8, 15).e, e);
  Object.assign(p.input, { fire: true, ox: 0, oy: 1.6, oz: 5, dx: 0, dy: 0, dz: 1 });
  s.tick(1 / 60); assert.ok(e.hp < e.max);
});
test('spilleren faller, mister våpenet og kommer tilbake', () => {
  const s = make(), p = s.players.get(1)!;
  s.request(1, 'place', { type: 'mg', x: 5, z: 5 }); stand(s, 5, 5); s.request(1, 'detach', { id: [...s.structs.keys()][0] });
  p.hp = 1; const e = s.spawn('raptor', 0); e.x = p.x + 1.5; e.z = p.z;
  run(s, 2); assert.ok(p.dead > 0); assert.equal(p.held, null); assert.equal(s.items.size, 1);
  s.enemies.clear(); run(s, 7); assert.equal(p.dead, 0); assert.equal(p.hp, 100);
});
test('nivå gir tre valg, og valget virker', () => {
  const s = make(), p = s.players.get(1)!;
  for (let i = 0; i < 12; i++) s.damage(s.spawn('raptor', 0), 999, 1);
  assert.equal(p.level, 2); assert.equal(p.choices.length, 3);
  const key = p.choices[0]; assert.equal(s.request(1, 'perk', { key }), ''); assert.equal(p.perks[key], 1);
  assert.equal(s.request(1, 'perk', { key }), 'Ingen valg');
});
test('reparasjon koster skrap og stopper på fullt', () => {
  const s = make(), p = stand(s, 5, 5);
  s.request(1, 'place', { type: 'wall', x: 5, z: 5 });
  const w = [...s.structs.values()][0], before = s.scrap; w.hp = 100; p.input.repair = w.id; run(s, 6);
  assert.equal(Math.round(w.hp), B.STRUCTS.wall.hp); assert.ok(before - s.scrap > 14 && before - s.scrap < 17);
});
test('oppgradering og salg', () => {
  const s = make(); s.request(1, 'place', { type: 'mg', x: 5, z: 5 });
  const m = [...s.structs.values()][0];
  assert.equal(s.request(1, 'upgrade', { id: m.id }), ''); assert.equal(m.lvl, 2); assert.equal(m.hp, 330);
  const v = s.sellValue(m), c = s.scrap; assert.equal(v, 84); s.request(1, 'sell', { id: m.id }); assert.equal(s.scrap, c + v); assert.equal(s.structs.size, 0);
});
test('lagring og lasting gir samme base, og avviser ukjent format', () => {
  const s = make(); s.request(1, 'place', { type: 'cannon', x: 5, z: 5 }); s.request(1, 'upgrade', { id: [...s.structs.keys()][0] }); s.wave = 4;
  const data = JSON.parse(JSON.stringify(s.save())), t = Sim.load(data);
  assert.deepEqual(t.save(), data); assert.throws(() => Sim.load({ v: 9 } as any));
});
test('kjernen i null gir tap', () => {
  const s = make(); s.request(1, 'start'); s.coreHp = 0; s.tick(1 / 60); assert.equal(s.phase, 'lost');
  assert.notEqual(s.request(1, 'place', { type: 'wall', x: 5, z: 5 }), '');
});
test('ingen fiender blir sittende fast på vei mot en åpen base', () => {
  const s = make(); s.players.get(1)!.x = 40; s.players.get(1)!.z = 40; s.coreHp = 1e9;
  for (const l of [0, 1, 2]) for (const t of ['raptor', 'raider', 'trike', 'trex'] as const) for (let i = 0; i < 4; i++) s.spawn(t, l);
  run(s, 50);
  for (const e of s.enemies.values()) assert.ok(coreDistance(e.x, e.z) < 13.5, `${e.type} står på ${toCell(e.x)},${toCell(e.z)}`);
  assert.ok(isCore(0, 0));
});
