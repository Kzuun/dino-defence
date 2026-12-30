import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/core/balance.ts';
import { center, coreDistance, idx, isCore, toCell } from '../src/core/grid.ts';
import { GUNS, TECH, type GunId } from '../src/core/arsenal.ts';
import { Sim } from '../src/core/sim.ts';
import { BONUS, PARTS, STAGES } from '../src/core/stages.ts';

const make = () => { const s = new Sim(1); s.addPlayer(1); s.scrap = 5000; s.tick(1 / 60); s.drain(); return s; };
const run = (s: Sim, sec: number) => { for (let i = 0; i < sec * 60; i++) s.tick(1 / 60); };
const stand = (s: Sim, x: number, z: number) => { const p = s.players.get(1)!; p.x = center(x) + 1.7; p.z = center(z); return p; };

for (const st of STAGES) test(`${st.name}: alle retninger har vei til kjernen, smia og portaldelene kan nås`, () => {
  const s = new Sim(1, 'normal', st.id); s.addPlayer(1); s.tick(1 / 60);
  const reach = (x: number, z: number) => [-1, 0, 1].some(a => [-1, 0, 1].some(b => s.grid.next[idx(toCell(x) + a, toCell(z) + b)] >= 0));
  assert.ok(reach(s.grid.forge.x, s.grid.forge.z + 2) && reach(s.grid.portal.x, s.grid.portal.z + 2)); assert.equal(s.grid.parts.length, PARTS); assert.ok(s.grid.parts.every(q => reach(q.x, q.z))); assert.equal(s.waves.length, st.id === BONUS ? 10 : 25);
  assert.ok(s.waves.flat().every(g => g.n > 0 && g.lane < st.lanes.length));
  for (const l of s.grid.lanes) {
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
  assert.equal(p.held!.ammo, 200);
  assert.equal(s.request(1, 'detach', { id }), 'Tårnet er tomt');
  assert.equal(s.request(1, 'sell', { id }), 'Sett våpenet tilbake først');
  const e = s.spawn('raptor', 0); e.x = center(5) + 6; e.z = center(5); p.x = -20;
  s.drain(); run(s, 0.5);
  assert.ok(!s.drain().some(v => v.t === 'tshot'), 'tomt tårn skal ikke skyte');
  p.held!.ammo = 5; s.enemies.clear(); stand(s, 5, 5);
  assert.equal(s.request(1, 'attach', { id }), '');
  assert.equal(s.request(1, 'detach', { id }), '');
  assert.equal(p.held!.ammo, 200);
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
test('spilleren går gjennom en åpen port, men ikke gjennom muren', () => {
  for (const [type, open, passes] of [['gate', true, true], ['gate', false, false], ['wall', false, false]] as const) {
    const s = make(), p = s.players.get(1)!;
    for (let x = -13; x <= 12; x++) s.request(1, 'place', { type: x === 3 ? type : 'wall', x, z: 5 });
    s.structAt(3, 5)!.open = open; p.x = center(3); p.z = center(3); p.input.mz = 1; run(s, 2);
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
  s.enemies.clear(); run(s, 7); assert.equal(p.dead, 0); assert.equal(p.hp, s.maxHp(p));
});
test('nivå gir tre valg, og valget virker', () => {
  const s = make(), p = s.players.get(1)!;
  for (let i = 0; i < 8; i++) s.damage(s.spawn('raptor', 0), 999, 1);
  assert.equal(p.level, 2); assert.equal(p.tp, 1); assert.equal(p.choices.length, 3);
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
  const v = s.sellValue(m), c = s.scrap; assert.equal(v, 82); s.request(1, 'sell', { id: m.id }); assert.equal(s.scrap, c + v); assert.equal(s.structs.size, 0);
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

const P = (s: Sim) => s.players.get(1)!;
test('teknologitreet: krav, kostnad, våpenplass og bytte', () => {
  const s = make(), p = P(s);
  assert.equal(s.request(1, 'tech', { id: 'smg' }), 'Mangler 1 poeng'); p.tp = 99;
  assert.equal(s.request(1, 'tech', { id: 'assault' }), 'Krever Maskinpistol'); assert.equal(s.request(1, 'equip', { gun: 'smg', slot: 1 }), 'Ikke låst opp');
  assert.equal(s.request(1, 'tech', { id: 'smg' }), ''); assert.equal(p.tp, 98); assert.equal(s.request(1, 'tech', { id: 'smg' }), 'Allerede låst opp');
  assert.equal(s.request(1, 'tech', { id: 'assault' }), 'Krever nivå 4'); assert.deepEqual(p.slots, ['rifle', 'smg', null]);
  assert.equal(s.request(1, 'slot', { slot: 1 }), ''); assert.equal(s.gunId(p), 'smg'); assert.equal(s.clip(p), 40); assert.equal(s.request(1, 'slot', { slot: 2 }), 'Tom våpenplass');
  s.request(1, 'equip', { gun: 'smg', slot: 0 }); assert.deepEqual(p.slots, ['smg', 'rifle', null]);
});
const buyAll = (s: Sim) => { const todo = TECH.filter(t => !['start', 'rifle', 'sun'].includes(t.id)); for (let k = 0; k < 40; k++) for (const t of todo) if (s.rank(P(s), t.id) < t.max && !s.techWhy(P(s), t.id)) assert.equal(s.request(1, 'tech', { id: t.id }), ''); for (const t of todo) assert.equal(s.rank(P(s), t.id), t.max, t.id); };
test('hele treet kan låses opp, og alle 21 våpen skyter og gjør skade', () => {
  const s = make(), p = P(s); p.level = 30; p.tp = 999; buyAll(s);
  assert.equal(Object.keys(GUNS).length, 21); assert.equal(s.coreMax(), Math.round(1510 * 1.9)); p.tech.sun = 1; for (const k of ["auto", "energi"]) delete p.tech[k + "evne"]; // gratis kuler og selvlading prøves for seg
  for (const id of Object.keys(GUNS) as GunId[]) {
    s.enemies.clear(); s.shells.clear(); s.request(1, 'equip', { gun: id, slot: 0 }); s.request(1, 'slot', { slot: 0 }); p.x = 0; p.z = 6; p.hp = 1e9;
    const e = s.spawn('trex', 0); Object.assign(e, { x: 0, z: 16, yaw: Math.PI, hp: 1e6, max: 1e6, cd: 99 }); const o = s.spawn('trex', 0); Object.assign(o, { x: 3.5, z: 17, yaw: Math.PI, hp: 1e6, max: 1e6, cd: 99 });
    Object.assign(p.input, { fire: true, ox: 0, oy: 1.6, oz: 5, dx: 0, dy: 0.09, dz: 1 }); s.drain(); run(s, 0.9); p.input.fire = false; run(s, 0.5);
    assert.ok(e.hp < 1e6, id + ' gjør ingen skade'); assert.ok(s.drain().some(v => v.t === 'shot' && v.gun === id));
    if (id === 'tesla') assert.ok(o.hp < 1e6, 'lynet skal hoppe'); if (id === 'frost') assert.ok(e.slow > 0);
    assert.ok(s.clip(p) < s.clipMax(p) || p.reload > 0); s.request(1, 'reload'); run(s, 4); assert.equal(s.clip(p), s.clipMax(p), id);
  }
});
test('å ta våpen fra et nytt tårn bytter, og det gamle går hjem', () => {
  const s = make(), p = P(s); s.request(1, 'place', { type: 'mg', x: 5, z: 5 }); s.request(1, 'place', { type: 'cannon', x: 5, z: 6 });
  const [a, b] = [...s.structs.values()]; stand(s, 5, 5); s.request(1, 'detach', { id: a.id }); assert.equal(s.request(1, 'detach', { id: b.id }), '');
  assert.equal(p.held!.type, 'cannon'); assert.ok(a.gun); assert.ok(!b.gun); assert.equal(s.items.size, 0);
});
test('tårn går til nivå 5 og skyter da på flere samtidig', () => {
  const s = make(); s.request(1, 'place', { type: 'mg', x: 5, z: 5 }); const t = [...s.structs.values()][0];
  for (let i = 2; i <= 5; i++) { assert.equal(s.volley(t), 1); assert.equal(s.request(1, 'upgrade', { id: t.id }), ''); assert.equal(t.lvl, i); }
  assert.equal(s.request(1, 'upgrade', { id: t.id }), 'Høyeste nivå'); assert.equal(s.volley(t), 3);
  const es = [0, 1, 2].map(i => { const e = s.spawn('trike', 0); Object.assign(e, { x: center(5) + 8 + i * 3, z: center(5), hp: 1e5, max: 1e5 }); return e; }); P(s).x = -30;
  run(s, 1.5); assert.ok(es.every(e => e.hp < 1e5)); P(s).tech.tvolley = 1; assert.equal(s.volley(t), 5);
});
test('porten slipper fiender inn når den er åpen, og kan ikke lukkes når noen står i den', () => {
  const s = make(), p = P(s); s.request(1, 'place', { type: 'gate', x: 5, z: 5 }); const g = [...s.structs.values()][0]; stand(s, 5, 5); p.x += 1.5;
  assert.equal(s.request(1, 'toggle', { id: g.id }), ''); assert.ok(g.open); p.x = center(5);
  assert.equal(s.request(1, 'toggle', { id: g.id }), 'Du står i porten'); p.x += 3; const e = s.spawn('raptor', 0); e.x = center(5); e.z = center(5);
  assert.equal(s.request(1, 'toggle', { id: g.id }), 'En fiende står i porten'); s.enemies.clear(); assert.equal(s.request(1, 'toggle', { id: g.id }), ''); assert.ok(!g.open);
  p.x = p.z = 50; for (let x = -5; x <= 4; x++) for (let z = -5; z <= 4; z++) if (x === -5 || x === 4 || z === -5 || z === 4) s.request(1, 'place', { type: x === 0 && z === -5 ? 'gate' : 'wall', x, z });
  s.structAt(0, -5)!.open = true; p.dead = 99; s.tick(1 / 60); s.spawn('raptor', 0); run(s, 16); assert.ok(s.coreHp < 1000); assert.ok([...s.structs.values()].every(w => w.hp === s.structHp(w)));
});
test('murer blir rette flater, også i doble rader', () => {
  const s = make(); const put = (x: number, z: number) => s.request(1, 'place', { type: 'wall', x, z });
  for (let x = 2; x <= 7; x++) { put(x, 5); put(x, 6); }
  for (let x = 2; x <= 7; x++) for (const z of [5, 6]) assert.equal(s.links({ x, z }), 0b11, `${x},${z}`);
  for (let z = -8; z <= -4; z++) put(-9, z); put(-8, -4); assert.equal(s.links({ x: -9, z: -6 }), 0b1100); assert.equal(s.links({ x: -9, z: -4 }), 0b1001);
});
test('lagring fra versjon 0.1 kan åpnes', () => {
  const t = Sim.load({ v: 1, wave: 3, scrap: 90, coreHp: 800, structs: [{ type: 'gate', x: 5, z: 5, hp: 200, lvl: 1, owner: 1 }], players: [{ id: 1, xp: 5, level: 4, points: 0, choices: [], perks: { dmg: 1, tdmg: 2 }, kills: 9 }] } as any), p = P(t);
  assert.deepEqual(p.perks, { dmg: 1 }); assert.equal(p.points, 2); assert.equal(p.choices.length, 3); assert.equal(p.tp, 15); assert.deepEqual(Sim.load(JSON.parse(JSON.stringify(t.save()))).save(), t.save());
});
test('flygeøgler flyr over murer, og kanoner treffer dem ikke', () => {
  const s = make(); for (let x = -8; x <= 7; x++) for (let z = -8; z <= 7; z++) if (x === -8 || x === 7 || z === -8 || z === 7) s.request(1, 'place', { type: 'wall', x, z });
  P(s).x = P(s).z = 50; const e = s.spawn('ptero', 0); e.roost = -1; run(s, 16); assert.ok(s.coreHp < 1000); assert.ok([...s.structs.values()].every(w => w.hp === s.structHp(w)));
  const t = make(); t.request(1, 'place', { type: 'cannon', x: 5, z: 5 }); const f = t.spawn('ptero', 0); f.x = f.z = 18; P(t).x = -40; f.roost = -1; f.hp = f.max = 1e5; run(t, 3); assert.equal(f.hp, 1e5);
  t.request(1, 'place', { type: 'mg', x: 5, z: 7 }); run(t, 3); assert.ok(f.hp < 1e5);
});
test('gravere går under murene, kan ikke skades der, og kommer opp ved kjernen', () => {
  const s = make(); for (let x = -8; x <= 7; x++) for (let z = -8; z <= 7; z++) if (x === -8 || x === 7 || z === -8 || z === 7) s.request(1, 'place', { type: 'wall', x, z });
  s.request(1, 'place', { type: 'mg', x: 6, z: 0 }); P(s).x = P(s).z = 50; const e = s.spawn('digger', 0); e.hp = e.max = 1e4; let up = 0;
  for (let i = 0; i < 60 * 30 && !up; i++) { s.tick(1 / 60); if (e.under) assert.equal(e.hp, 1e4); else up = Math.hypot(e.x, e.z); }
  assert.ok(up > 0 && up < 18, String(up)); run(s, 10); assert.ok(e.hp < 1e4); assert.ok(s.coreHp < 1000);
});
test('panser halverer små kuler, men ikke tunge skudd og ild', () => {
  const s = make(), e = s.spawn('stego', 0), hp = e.hp; s.damage(e, 10, 1); assert.equal(e.hp, hp - 5); s.damage(e, 50, 1); assert.equal(e.hp, hp - 55); s.damage(e, 10, 1, false, 0, 0, 0, true); assert.equal(e.hp, hp - 65);
});
test('langhalsen skader flere bygg i ett tramp', () => {
  const s = make(); for (const x of [4, 5, 6]) s.request(1, 'place', { type: 'wall', x, z: -8 }); P(s).x = 50; const e = s.spawn('apato', 0), ws = [...s.structs.values()]; e.x = center(5); e.z = center(-8) - 4;
  (s as any).strike(e, { k: 'struct', id: ws[1].id }); assert.ok(ws.every(w => w.hp < s.structHp(w) || !s.structs.has(w.id)));
});
test('vanskelighetsgraden endrer fiender og skrap, og blir med i lagringen', () => {
  const a = new Sim(1, 'lett'), b = new Sim(1, 'vanskelig'); assert.ok(a.scrap > b.scrap); assert.ok(a.spawn('raptor', 0).hp < b.spawn('raptor', 0).hp);
  b.enemies.clear(); assert.equal(Sim.load(JSON.parse(JSON.stringify(b.save()))).diff, 'vanskelig');
});
test('tast 1 til 3 legger tårnvåpenet hjem og gir ditt eget, og et løftet våpen følger tårnets nivå', () => {
  const s = make(), p = P(s); s.request(1, 'place', { type: 'mg', x: 5, z: 5 }); const t = [...s.structs.values()][0]; stand(s, 5, 5);
  s.request(1, 'detach', { id: t.id }); assert.equal(s.request(1, 'upgrade', { id: t.id }), ''); assert.equal(p.held!.lvl, 2);
  assert.equal(s.request(1, 'slot', { slot: 2 }), 'Tom våpenplass'); assert.ok(p.held); assert.equal(s.request(1, 'slot', { slot: 0 }), ''); assert.equal(p.held, null); assert.ok(t.gun); assert.equal(s.gunId(p), 'rifle');
});
test('man kan løpe med alle våpen, litt saktere med tårnvåpen', () => {
  const s = make(), p = P(s); s.request(1, 'place', { type: 'mg', x: 5, z: 5 }); const t = [...s.structs.values()][0]; stand(s, 5, 5); const walk = s.speed(p); p.input.sprint = true; const run = s.speed(p);
  p.slots[1] = 'smg'; s.request(1, 'slot', { slot: 1 }); assert.equal(s.speed(p), run); s.request(1, 'detach', { id: t.id }); assert.ok(s.speed(p) > walk && s.speed(p) < run); p.input.sprint = false; assert.ok(s.speed(p) < walk);
});
test('hver av de første bølgene har minst tre slags fiender', () => { for (const w of B.WAVES.slice(0, 9)) assert.ok(new Set(w.map(g => g.type)).size >= 3); });

test('nodene i treet henger sammen og har plass til navnene', () => {
  const ids = new Set(TECH.map(t => t.id)); for (const t of TECH) for (const n of t.needs) assert.ok(ids.has(n), n);
  for (const a of TECH) for (const b of TECH) if (a !== b) assert.ok(Math.abs(a.x - b.x) >= 0.75 || Math.abs(a.y - b.y) >= 0.85, `${a.id} og ${b.id}`);
});
test('nye bygg må låses opp, og feller, gjerder og støtte virker', () => {
  const s = make(), p = P(s); assert.equal(s.request(1, 'place', { type: 'spikes', x: 5, z: 5 }), 'Må låses opp i teknologitreet'); p.level = 30; p.tp = 999; buyAll(s); p.x = p.z = 50; s.scrap = 1e5;
  const foe = (x: number, z: number) => { const e = s.spawn('trike', 0); Object.assign(e, { x: center(x), z: center(z), hp: 1e5, max: 1e5 }); return e; };
  for (const [t, x] of [['spikes', 4], ['mine', 7], ['tar', 10], ['fence', -5]] as const) { assert.equal(s.request(1, 'place', { type: t, x, z: 5 }), '', t); const e = foe(x, t === 'fence' ? 6 : 5); s.drain(); run(s, 0.55); const ev = s.drain().map(v => v.t);
    if (t === 'tar') { assert.ok(e.slow > 0); e.x = center(x); e.z = center(5); e.burn = 1; run(s, 0.1); assert.ok(s.drain().some(v => v.t === 'lit')); } else { assert.ok(e.hp < 1e5, t); assert.ok(ev.includes(t === 'mine' ? 'boom' : t === 'fence' ? 'zap' : 'spike')); } s.enemies.clear(); }
  assert.ok(s.structAt(7, 5)!.open, 'minen er brukt'); s.request(1, 'place', { type: 'scrapper', x: -8, z: 5 }); s.scrap = 0; s.request(1, 'start'); s.queue = []; run(s, 0.1); assert.ok(s.scrap > 22 + B.waveBonus(1) * 0.8); assert.ok(!s.structAt(7, 5)!.open, 'minen er klar igjen');
  s.scrap = 1e5; for (const [x, z] of [[-9, 5], [-10, 5]]) assert.equal(s.request(1, 'place', { type: 'scrapper', x, z }), ''); assert.equal(s.request(1, 'place', { type: 'scrapper', x: -11, z: 5 }), 'Du kan bare ha 3');
  s.request(1, 'place', { type: 'mg', x: 4, z: -8 }); const g = s.structAt(4, -8)!, was = s.towerDamage(g); s.request(1, 'place', { type: 'banner', x: 6, z: -8 }); s.request(1, 'place', { type: 'med', x: 5, z: -10 }); s.tick(1 / 60); assert.ok(s.towerDamage(g) > was); g.hp = 50; run(s, 2); assert.ok(g.hp > 52);
});
test('smia: krever nærhet og bein, og gjør våpen og utstyr bedre', () => {
  const s = make(), p = P(s), f = (a: object) => s.request(1, 'forge', a); assert.equal(f({ gun: 'rifle', mod: 'dmg' }), 'Gå bort til smia'); p.x = s.grid.forge.x; p.z = s.grid.forge.z + 2.5; assert.match(f({ gun: 'rifle', mod: 'dmg' }), /Mangler/); p.bones = 9999;
  const dmg = s.gunDamage(p), clip = s.clipMax(p); assert.match(f({ gun: 'rifle', mod: 'special' }), /Krever Skade/); for (let i = 0; i < 5; i++) assert.equal(f({ gun: 'rifle', mod: 'dmg' }), ''); assert.equal(f({ gun: 'rifle', mod: 'dmg' }), 'Ferdig smidd'); assert.equal(f({ gun: 'rifle', mod: 'clip' }), ''); assert.equal(f({ gun: 'rifle', mod: 'special' }), '');
  assert.ok(s.gunDamage(p) > dmg * 1.4 && s.clipMax(p) > clip && s.clip(p) === s.clipMax(p) && s.weapon(p).pierce === 2); assert.notEqual(f({ gun: 'smg', mod: 'dmg' }), ''); assert.equal(f({ gear: 'belt' }), ''); assert.equal(p.slots.length, 4); const v = s.speed(p); f({ gear: 'boots' }); assert.ok(s.speed(p) > v);
  const t = Sim.load(JSON.parse(JSON.stringify(s.save()))); assert.deepEqual(t.save(), s.save()); assert.equal(P(t).forge.rifle!.dmg, 5);
});
test('nullstilling gir alle poeng tilbake', () => {
  const s = make(), p = P(s); p.level = 30; p.tp = 500; s.request(1, 'place', { type: 'wall', x: 5, z: 5 }); buyAll(s); assert.ok(p.tp < 500); assert.equal(s.request(1, 'respec'), ''); assert.equal(p.tp, 500); assert.deepEqual(p.tech, {}); assert.deepEqual(p.slots, ['rifle', null, null]); assert.ok(Math.abs(s.structAt(5, 5)!.hp - B.STRUCTS.wall.hp) < 1e-6); assert.ok(s.coreHp <= s.coreMax());
});
test('brettene åpner etter bølge 10, basene blir stående, og portalen krever åtte deler', () => {
  let s = make(); P(s).level = 9; P(s).tech.smg = 1; P(s).bones = 40; s.request(1, 'place', { type: 'wall', x: 5, z: 5 }); assert.ok(s.open(0) && !s.open(1)); s.wave = 9; s.best[0] = 9; s.request(1, 'start'); s.queue = []; s.drain(); run(s, 0.1); assert.equal(s.drain().find(e => e.t === 'cleared')!.opened, 1); assert.ok(s.open(1));
  const t = s.travel(1); assert.equal(t.stage, 1); assert.equal(t.wave, 0); assert.equal(t.structs.size, 0); assert.ok(P(t).tech.smg && P(t).level === 9 && P(t).bones === 40); const back = Sim.load(JSON.parse(JSON.stringify(t.save()))).travel(0); assert.equal(back.wave, 10); assert.equal(back.structs.size, 1); assert.equal(back.travel(0, true).structs.size, 0);
  s = back; assert.ok(!s.open(BONUS)); for (let i = 0; i < 4; i++) { const q = new Sim(1, 'normal', i); q.addPlayer(1); q.parts = [...s.parts]; for (const o of q.grid.parts) { P(q).x = o.x; P(q).z = o.z; q.tick(1 / 60); } assert.equal(q.parts.length, i * 2 + 2); s = q; } assert.ok(s.open(BONUS));
  const b = s.travel(BONUS); b.wave = 9; b.request(1, 'start'); b.queue = []; run(b, 0.1); assert.equal(b.phase, 'won'); assert.ok(b.owns(P(b), 'sun'));
});
test('lagring fra versjon 0.4: våpnene beholdes, resten av poengene kommer tilbake', () => {
  const g = new Sim(1).grid.forge, t = Sim.load({ v: 2, diff: 'lett', wave: 12, scrap: 90, coreHp: 800, structs: [{ type: 'mg', x: 5, z: 5, hp: 200, lvl: 3, owner: 1, open: false }, { type: 'wall', x: toCell(g.x), z: toCell(g.z), hp: 200, lvl: 1, owner: 1, open: false }], players: [{ id: 1, xp: 5, level: 9, points: 0, choices: [], perks: {}, kills: 9, tech: ['smg', 'tdmg', 'fort', 'core'], tp: 3, slots: ['rifle', 'smg', null], slot: 1 }] }), p = P(t);
  assert.deepEqual(p.tech, { smg: 1 }); assert.equal(p.tp, 3 + 12 + 4 + 12); assert.deepEqual(p.slots, ['rifle', 'smg', null]); assert.ok(p.bones > 50); assert.equal(t.structs.size, 1); assert.equal(t.scrap, 105); assert.equal(t.best[0], 12); assert.ok(t.open(1));
});
