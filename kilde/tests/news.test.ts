/** Reglene som kom i versjon 0.6. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/core/balance.ts';
import * as X from '../src/core/extras.ts';
import { center } from '../src/core/grid.ts';
import { Sim, type Enemy } from '../src/core/sim.ts';
import { hurtPet, newQuest, traderSpot } from '../src/core/world.ts';
const make = (stage = 0): Sim => { const s = new Sim(1, 'normal', stage); s.addPlayer(1); s.scrap = 50000; s.tick(1 / 60); s.drain(); return s; };
const run = (s: Sim, sec: number) => { for (let i = 0; i < sec * 60; i++) s.tick(1 / 60); };
const P = (s: Sim) => s.players.get(1)!;
const fight = (s: Sim) => { s.request(1, 'start'); s.queue = [{ at: 1e9, type: 'raptor', lane: 0 }]; s.drain(); };
const put = (s: Sim, type: B.EnemyType, x: number, z: number): Enemy => { const e = s.spawn(type, 0); e.x = x; e.z = z; e.under = false; return e; };
const open = (s: Sim, ...t: string[]) => { for (const k of t) P(s).tech[k] = 1; };

test('rulle flytter deg, gjør deg usårlig et øyeblikk og har ventetid', () => {
  const s = make(), p = P(s); p.input.mx = 1; const x = p.x; assert.equal(s.request(1, 'roll'), ''); const hp = p.hp; s.hurtPlayer(p, 50, { x: 0, z: 0 }); assert.equal(p.hp, hp); assert.equal(p.stats.dodge, 1);
  assert.notEqual(s.request(1, 'roll'), ''); run(s, 0.46); assert.ok(p.x - x > 4.5, String(p.x - x)); s.hurtPlayer(p, 10, { x: 0, z: 0 }); assert.ok(p.hp < hp); run(s, 1); assert.equal(s.request(1, 'roll'), '');
});
test('nærkamp treffer foran deg, og skjer av seg selv når magasinet er tomt', () => {
  const s = make(), p = P(s); fight(s); p.x = 0; p.z = -16; const a = put(s, 'trike', 0, -19), b = put(s, 'trike', 0, -12.5); p.input.dx = 0; p.input.dz = -1; assert.equal(s.request(1, 'melee'), ''); assert.ok(a.hp < a.max && b.hp === b.max);
  p.mags.rifle = 0; run(s, 0.7); const h = a.hp; a.x = 0; a.z = -18.6; Object.assign(p.input, { fire: true, dx: 0, dz: -1 }); run(s, 0.1); assert.ok(a.hp < h); assert.ok(p.reload > 0);
});
test('granat skader, molotov brenner og tenner tjære, nødbluss lokker', () => {
  const s = make(), p = P(s); open(s, 'tar'); p.x = 0; p.z = -12; s.request(1, 'place', { type: 'tar', x: 0, z: -11 }); assert.notEqual(s.request(1, 'throw', { x: 0, z: -20 }), ''); fight(s);
  const e = put(s, 'trike', 1, -26); s.request(1, 'throw', { x: e.x, z: e.z }); run(s, 1.2); assert.ok(e.hp < e.max); assert.equal(p.throws.frag, 1);
  s.request(1, 'swapthrow'); assert.equal(s.request(1, 'throw', { x: 1, z: -21 }), ''); run(s, 1.2); assert.ok([...s.zones.values()].some(z => z.kind === 'fire')); assert.ok([...s.structs.values()][0].look > 0); assert.ok(p.stats.combo >= 1);
  s.enemies.clear(); s.request(1, 'swapthrow'); s.request(1, 'throw', { x: 0, z: -30 }); run(s, 1.4); const r = put(s, 'raptor', 6, -31); run(s, 3); assert.ok(Math.hypot(r.x, r.z + 30) < 3.2, `${r.x} ${r.z}`); run(s, 14); assert.equal([...s.zones.values()].filter(z => z.kind === 'flare').length, 0);
});
test('evnene krever nivå og har ventetid', () => {
  const s = make(), p = P(s); fight(s); assert.match(s.request(1, 'ability', { k: 'cry' }), /nivå 3/); p.level = 9;
  assert.equal(s.request(1, 'ability', { k: 'cry' }), ''); assert.ok(s.cry > 0); assert.match(s.request(1, 'ability', { k: 'cry' }), /sekunder/);
  const hp = p.hp; s.request(1, 'ability', { k: 'shield' }); s.hurtPlayer(p, 50, { x: 0, z: 0 }); assert.ok(Math.abs(hp - p.hp - 10) < 1e-6);
  const e = put(s, 'trex', 0, -34); s.request(1, 'ability', { k: 'strike', x: 0, z: -33 }); run(s, 3); assert.ok(e.hp < e.max - 300); s.enemies.clear(); run(s, 46); assert.equal(p.abil.cry, 0);
});
test('dyret klekkes etter bølge 5, slåss, faller og kommer tilbake', () => {
  const s = make(), p = P(s) as any; assert.ok(!p.pet); s.wave = 4; s.best[0] = 4; s.startWave(); s.queue = []; run(s, 0.1); assert.ok(p.pet); assert.ok(s.events.some(e => e.t === 'hatched'));
  fight(s); p.x = 0; p.z = -14; p.pet!.x = 0; p.pet!.z = -15; const e = put(s, 'trike', 0, -18); run(s, 3); assert.ok(e.hp < e.max); p.pet!.hp = 0.1; hurtPet(s, p.pet!.x, p.pet!.z, 2, 5); assert.ok(p.pet!.down > 0); s.enemies.clear(); s.queue = [{ at: 1e9, type: 'raptor', lane: 0 }]; run(s, 20.5); assert.equal(p.pet!.down <= 0, true);
  assert.ok(Sim.load(JSON.parse(JSON.stringify(((s.phase = 'build'), s).save()))).players.get(1)!.pet);
});
test('angre, flytte og reparere alt virker bare mellom bølgene', () => {
  const s = make(), p = P(s), n = s.scrap; s.request(1, 'place', { type: 'mg', x: 6, z: 6 }); const id = [...s.structs.keys()][0]; s.request(1, 'upgrade', { id }); s.request(1, 'move', { id, x: 8, z: 8 }); assert.equal(s.structAt(8, 8)!.id, id); assert.equal(s.structAt(6, 6), undefined);
  s.request(1, 'sell', { id }); assert.equal(s.structs.size, 0); for (let i = 0; i < 4; i++) assert.equal(s.request(1, 'undo'), ''); assert.equal(s.structs.size, 0); assert.equal(s.scrap, n); assert.match(s.request(1, 'undo'), /angre/);
  s.request(1, 'place', { type: 'wall', x: 6, z: 6 }); const w = s.structAt(6, 6)!; w.hp = 20; assert.equal(s.request(1, 'fixall'), ''); assert.equal(w.hp, s.structHp(w)); assert.ok(s.scrap < n - 15); w.hp = 20; s.scrap = 5; s.request(1, 'fixall'); assert.ok(w.hp > 20 && w.hp < 200 && s.scrap === 0);
  fight(s); assert.notEqual(s.request(1, 'undo'), ''); assert.notEqual(s.request(1, 'fixall'), ''); assert.notEqual(s.request(1, 'move', { id: w.id, x: 9, z: 9 }), ''); void p;
});
test('spesialisering krever nivå 5, koster skrap, endrer tårnet og lagres', () => {
  const s = make(); s.request(1, 'place', { type: 'mg', x: 6, z: 6 }); const t = s.structAt(6, 6)!; assert.match(s.request(1, 'spec', { id: t.id, n: 1 }), /nivå 5/); t.lvl = 5; const r = s.range(t), d = s.towerDamage(t);
  assert.equal(s.request(1, 'spec', { id: t.id, n: 1 }), ''); assert.ok(s.range(t) > r * 1.3 && s.towerDamage(t) > d * 2); assert.equal(Sim.load(JSON.parse(JSON.stringify(s.save()))).structAt(6, 6)!.spec, 1);
  for (const [k, x] of [['cannon', 8], ['flame', 10], ['ice', -8], ['volt', -10]] as const) for (const n of [1, 2]) { const q = s.structAt(x, 6) ?? s.addStruct(k, x, 6, 1); q.lvl = 5; assert.equal(s.request(1, 'spec', { id: q.id, n }), ''); }
  fight(s); for (let i = 0; i < 8; i++) put(s, 'raptor', 14 + i, 20); put(s, 'trike', -16, 20); run(s, 6); assert.equal(s.enemies.size < 9, true);
});
test('natt forkorter tårnene, og lyskasteren opphever det', () => {
  const s = make(); open(s, 'light'); s.request(1, 'place', { type: 'mg', x: 6, z: 6 }); const t = s.structAt(6, 6)!, r = s.range(t); s.wave = 2; fight(s); assert.equal(s.skyNow(), 'natt'); assert.ok(Math.abs(s.range(t) / r - X.NIGHT_RANGE) < 1e-9);
  s.request(1, 'place', { type: 'light', x: 8, z: 6 }); s.tick(1 / 60); assert.equal(s.range(t), r);
});
test('uvær gir lyn og svakere ild', () => { const s = make(); s.wave = 4; fight(s); assert.equal(s.skyNow(), 'uvær'); const e = put(s, 'trex', 40, 40); e.ward = 99; run(s, 15); assert.ok(s.events.some(q => q.t === 'bolt')); });
test('katapulten treffer flokker langt unna', () => { const s = make(); open(s, 'catapult'); assert.equal(s.request(1, 'place', { type: 'catapult', x: 6, z: 0 }), ''); fight(s); for (let i = 0; i < 5; i++) put(s, 'stego', 40 + i * 0.5, 0); const l = [...s.enemies.values()]; run(s, 6); assert.ok(l.some(e => e.hp < e.max)); });
test('spytteren kan unngås ved å flytte seg', () => {
  const s = make(), p = P(s); fight(s); p.x = 0; p.z = -14; put(s, 'spitter', 0, -26); run(s, 6); assert.ok(p.hp < s.maxHp(p) || s.events.some(e => e.t === 'phit')); s.enemies.clear(); s.lobs.clear(); p.hp = s.maxHp(p); s.drain(); const e = put(s, 'spitter', 0, -26); let left = 0, way = -1;
  for (let i = 0; i < 700; i++) { for (const q of s.drain()) { if (q.t === 'spit') { left = 45; way = -way; } assert.notEqual(q.t, 'phit'); } p.input.mx = left-- > 0 ? way : 0; s.tick(1 / 60); } void e;
});
test('flokklederen gjør flokken modig, og motløs når den faller', () => { const s = make(); fight(s); const a = put(s, 'alpha', 30, 30), r = put(s, 'raptor', 32, 30); run(s, 0.6); assert.ok(r.brave > 0); const v = s.pace(r); assert.ok(v > 1.2); s.damage(a, 1e6, 0); assert.ok(r.stun > 0 && r.brave === 0); });
test('gyllen raptor gir belønning, men stikker av', () => { const s = make(); fight(s); const g = put(s, 'gold', 20, 20), n = s.scrap; s.damage(g, 1e6, 1); assert.ok(s.scrap > n + 50 && P(s).stats.gold === 1); const h = put(s, 'gold', 20, 20); run(s, 35); assert.ok(!s.enemies.has(h.id)); });
test('Kongeøgla går gjennom tre faser', () => { const s = make(); fight(s); const k = put(s, 'king', 0, -40); k.hp = k.max * 0.6; run(s, 0.1); assert.equal(k.stage, 1); assert.ok(s.enemies.size > 3 && k.ward > 0); k.hp = k.max * 0.3; run(s, 0.1); assert.equal(k.stage, 2); s.drain(); run(s, 9); assert.ok(s.events.some(e => e.t === 'spit'), JSON.stringify([k, s.phase])); });
test('handelsmannen kommer hver tredje bølge og selger én gang', () => {
  const s = make(), p = P(s); s.wave = 2; s.startWave(); s.queue = []; run(s, 0.1); assert.equal(s.offers.length, X.OFFER_COUNT); assert.equal(X.OFFER_COUNT, 6); assert.equal(new Set(s.offers.map(o => o.k)).size, 6); const t = traderSpot(s); assert.match(s.request(1, 'buy', { i: 0 }), /handelsmannen/); p.x = t.x; p.z = t.z + 1; p.bones = 500; s.offers[0] = { k: 'tp', cost: 100, sold: false }; const tp = p.tp;
  assert.equal(s.request(1, 'buy', { i: 0 }), ''); assert.equal(p.tp, tp + 1); assert.notEqual(s.request(1, 'buy', { i: 0 }), ''); assert.equal(Sim.load(JSON.parse(JSON.stringify(s.save()))).offers.length, 6); s.request(1, 'start'); assert.equal(s.trader, null);
});
test('oppdrag gir belønning, og prestasjoner gir bein', () => {
  const s = make(), p = P(s); fight(s); s.quest = { k: 'own', n: 0, need: 2, done: false, fail: false }; for (let i = 0; i < 2; i++) s.damage(put(s, 'raptor', 30, 30), 1e6, 1); assert.ok(s.quest.done && p.stats.quests === 1); s.quest = { k: 'alive', n: 0, need: 1, done: false, fail: false }; s.hurtPlayer(p, 1e6, { x: 0, z: 0 }); assert.ok(s.quest.fail);
  p.stats.kills.raptor = 100; const b = p.bones; run(s, 1.1); assert.ok(p.ach.includes('k100') && p.bones >= b + X.ACH_BONES); for (let i = 0; i < 40; i++) { newQuest(s); assert.ok(s.quest); }
});
test('dinoboken gir mer skade etter femti fall', () => { const s = make(); fight(s); const a = put(s, 'trike', 30, 30), b = put(s, 'trike', 40, 30); s.damage(a, 100, 1); P(s).stats.kills.trike = 50; s.damage(b, 100, 1); assert.ok(b.max - b.hp > a.max - a.hp); });
test('endeløs modus fortsetter etter siste bølge og kan lagres', () => {
  const s = make(); s.wave = 24; assert.notEqual(s.request(1, 'endless'), ''); s.startWave(); s.queue = []; run(s, 0.1); assert.equal(s.phase, 'won'); assert.equal(s.request(1, 'endless'), ''); assert.ok(s.nextWave().length > 2); s.startWave(); s.queue = []; run(s, 0.1); assert.equal(s.phase, 'build'); assert.equal(s.wave, 26); assert.equal(P(s).stats.endless, 26);
  const t = Sim.load(JSON.parse(JSON.stringify(s.save()))); assert.ok(t.endless && t.nextWave().length > 2); for (let i = 25; i < 60; i++) assert.ok(t.waveAt(i).every(g => g.n > 0 && g.gap > 0));
});
test('en base lagret i versjon 0.5 kan åpnes', () => {
  const p = { id: 1, xp: 5, level: 9, points: 0, choices: [], perks: {}, kills: 9, tech: { smg: 1 }, tp: 2, bones: 30, forge: {}, gear: {}, slots: ['rifle', 'smg', null], slot: 0 }, b = { wave: 6, scrap: 90, coreHp: 800, structs: [{ type: 'mg', x: 6, z: 6, hp: 200, lvl: 5, owner: 1, open: false }] };
  const s = Sim.load({ v: 3, diff: 'lett', stage: 0, best: [12, 3], parts: [1], bases: { 1: structuredClone(b) }, ...b, players: [p] } as any); assert.equal(P(s).stats.boss, 0); assert.ok(P(s).pet); const t = s.travel(1); assert.equal(t.wave, 6); assert.equal([...t.structs.values()][0].spec, 0); assert.deepEqual(Sim.load(JSON.parse(JSON.stringify(t.save()))).save(), t.save());
});
void center;

// ---------- Versjon 0.7 ----------
test('hver vare hos handelsmannen gjør det den sier', () => {
  const shop = (k: X.OfferId, before?: (s: Sim) => void) => { const s = make(), p = P(s); s.wave = 3; s.best[0] = 6; s.offers = [{ k, cost: 10, sold: false }]; const t = traderSpot(s); p.x = t.x; p.z = t.z + 1; p.bones = 500; s.scrap = 5000; before?.(s); return { s, p, r: s.request(1, 'buy', { i: 0 }) }; };
  for (const k of X.BOONS) { const { s, p, r } = shop(k); assert.equal(r, '', k); assert.ok(s.boon(k)); assert.ok(Sim.load(JSON.parse(JSON.stringify(s.save()))).boon(k), 'huskes ' + k); if (k === 'tonic') assert.equal(p.hp, s.maxHp(p)); s.request(1, 'start'); if (k === 'bait') assert.ok(s.queue.some(q => q.type === 'gold')); s.queue = []; s.enemies.clear(); run(s, 0.1); assert.equal(s.boons.length, 0, 'over etter bølgen'); assert.ok(p.hp <= s.maxHp(p)); }
  const w = shop('planks', s => { s.request(1, 'place', { type: 'wall', x: 5, z: 5 }); s.structAt(5, 5)!.hp = 10; }); assert.equal(w.r, ''); assert.equal(w.s.structAt(5, 5)!.hp, w.s.structHp(w.s.structAt(5, 5)!)); assert.equal(shop('planks').r, 'Alt er helt');
  const a = shop('ammo').s, d = put(a, 'trike', 30, 30); a.damage(d, 100, 0); const hurt = a.drain().filter(e => e.t === 'hurt').at(-1)!; assert.ok(Math.abs(hurt.amount - 120) < 1 || Math.abs(hurt.amount - 60) < 1);
  const o = shop('oil'), dmg = o.s.gunDamage(o.p); o.s.boons = []; assert.ok(Math.abs(dmg / o.s.gunDamage(o.p) - 1.25) < 1e-9);
});
test('de nye egenskapene i treet virker', () => {
  const s = make(), p = P(s), on = (id: string, n = 1) => { p.tech[id] = n; }; s.scrap = 1e5; p.level = 12;
  // Kjernepuls, med ventetid
  fight(s); on('pulse'); const e = put(s, 'raptor', 4, 0); e.hp = e.max = 1e5; s.hurtCore(10); assert.ok(e.hp < 1e5); const left = e.hp; s.hurtCore(10); assert.equal(e.hp, left); s.enemies.clear();
  // Gjenbruk og portvakt
  on('rubble'); s.request(1, 'place', { type: 'gate', x: 6, z: 6 }); const g = s.structAt(6, 6)!, c = center(6); on('gatekeep'); p.x = c; p.z = c + 2; run(s, 0.1); assert.ok(g.open, 'åpner'); assert.equal(s.save().structs[0].open, false); p.z = c + 9; run(s, 0.1); assert.ok(!g.open, 'lukker'); put(s, 'raptor', c, c - 4); p.z = c + 2; run(s, 0.05); assert.ok(!g.open, 'fiende nær'); s.enemies.clear();
  p.z = c + 9; run(s, 0.1); const n = s.scrap; s.hurtStruct(g, 1e6); assert.equal(s.scrap, n + Math.round(B.STRUCTS.gate.cost / 2));
  // Rull og lad, lommer, billig mørtel, merket bytte
  on('rollload'); p.mags.rifle = 1; s.request(1, 'roll'); assert.equal(s.clip(p), 1 + Math.ceil(s.clipMax(p) / 3)); const per = s.perScrap(); on('mender', 2); assert.ok(s.perScrap() > per * 1.6);
  const m = put(s, 'trex', 30, 30); m.mark = 5; m.hp = 1e5; s.damage(m, 100, 0); assert.ok(Math.abs(1e5 - m.hp - 120) < 1); on('tboss', 2); m.mark = 0; m.hp = 1e5; s.damage(m, 100, 0); assert.ok(Math.abs(1e5 - m.hp - 116) < 1); m.slow = 1; on('iceshatter', 2); m.hp = 1e5; s.damage(m, 100, 1); assert.ok(Math.abs(1e5 - m.hp - 112) < 1); s.enemies.clear();
  // Selvlading
  on('laser'); on('energievne'); s.request(1, 'equip', { gun: 'laser', slot: 0 }); p.slot = 0; p.mags.laser = 1; run(s, 2); assert.ok(s.clip(p) > 1 && Number.isInteger(s.clip(p)));
  // Skjoldet gir liv, lommene fylles og byggene tåler mer
  on('shieldheal'); p.hp = 20; p.hurt = 0; s.dome = { x: p.x, z: p.z, t: 5 }; run(s, 1); assert.ok(p.hp > 30); on('pouch', 2); s.queue = []; s.enemies.clear(); p.throws.frag = 0; run(s, 0.1); assert.equal(p.throws.frag, X.THROW_MAX + 2);
  s.request(1, 'place', { type: 'mg', x: -6, z: 6 }); const t = s.structAt(-6, 6)!, hp = s.structHp(t); s.request(1, 'tech', { id: 'x' }); on('tarmor', 3); assert.ok(Math.abs(s.structHp(t) / hp - 1.36) < 1e-9);
});
test('lagring fra 0.6 får poengene de nye bølgene gir', () => {
  const s = make(), p = P(s); s.wave = 12; s.best[0] = 12; s.best[1] = 4; p.tp = 3; p.tech = { smg: 1, tdmg: 2 }; const d = JSON.parse(JSON.stringify(s.save())); d.v = 4; delete d.boons; const t = Sim.load(d); assert.equal(P(t).tp, 3 + 12 + 4); assert.deepEqual(P(t).tech, { smg: 1, tdmg: 2 }); assert.equal(t.save().v, 5); assert.equal(P(Sim.load(JSON.parse(JSON.stringify(t.save())))).tp, 19);
});
