/** Reglene for alt som kom i versjon 0.6. Jobber på Sim, som fortsatt eier all tilstand. */
import * as B from './balance.ts';
import * as X from './extras.ts';
import { techById } from './arsenal.ts';
import { BONUS } from './stages.ts';
import { center, coreDistance, edgeDistance, toCell } from './grid.ts';
import type { Enemy, Player, Sim, Struct } from './sim.ts';

export interface Zone { id: number; kind: 'fire' | 'flare'; x: number; z: number; r: number; t: number; dmg: number; by: number }
/** Noe som går i bue: kastevåpen, syre og stein fra katapulten. */
export interface Lob { id: number; kind: X.ThrowId | 'acid' | 'stone'; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; dmg: number; splash: number; by: number; tx: number; tz: number }
export interface Pet { x: number; z: number; yaw: number; hp: number; down: number; stay: boolean; cd: number; target: number; moving: boolean }
export interface Quest { k: X.QuestId; n: number; need: number; done: boolean; fail: boolean }
export interface Offer { k: X.OfferId; cost: number; sold: boolean }
export type Undo = { kind: 'place' | 'upgrade' | 'spec'; id: number; cost: number } | { kind: 'sell'; s: Struct; cost: number } | { kind: 'move'; id: number; x: number; z: number; cost: number };
const G = 16;
const small = (e: Enemy) => !B.ENEMIES[e.type].boss && B.ENEMIES[e.type].r < 1;

export function lob(sim: Sim, kind: Lob['kind'], x: number, y: number, z: number, tx: number, tz: number, time: number, dmg: number, splash: number, by: number, ty = 0.1) {
  const o: Lob = { id: sim.nextId++, kind, x, y, z, vx: (tx - x) / time, vy: (ty - y + G * time * time / 2) / time, vz: (tz - z) / time, t: time, dmg, splash, by, tx, tz };
  sim.lobs.set(o.id, o); return o;
}
export function zone(sim: Sim, kind: Zone['kind'], x: number, z: number, r: number, t: number, dmg: number, by: number) { const o: Zone = { id: sim.nextId++, kind, x, z, r, t, dmg, by }; sim.zones.set(o.id, o); if (kind === 'fire') heat(sim, x, z, r); return o; }
/** Ild som kommer borti tjære tenner den, og brennende tjære tenner nabogropene. */
export function heat(sim: Sim, x: number, z: number, r: number) {
  for (const s of sim.structs.values()) if (s.type === 'tar' && s.look <= 0 && Math.hypot(center(s.x) - x, center(s.z) - z) < r + 0.9) light(sim, s);
}
export function light(sim: Sim, s: Struct) { s.look = 5; sim.emit('lit', { id: s.id, x: center(s.x), z: center(s.z) }); combo(sim, 'Ild i tjæren', center(s.x), center(s.z)); }
export function combo(sim: Sim, text: string, x: number, z: number) {
  if (sim.time - (sim.combos[text] ?? -9) < 1.5) return; sim.combos[text] = sim.time;
  for (const p of sim.players.values()) p.stats.combo++; quest(sim, 'combo'); sim.emit('combo', { text, x, z });
}
export function quest(sim: Sim, k: X.QuestId, n = 1) {
  const q = sim.quest; if (!q || q.k !== k || q.done || q.fail) return; q.n += n;
  if (q.n >= q.need && k !== 'alive' && k !== 'core') pay(sim);
}
export function failQuest(sim: Sim, k: X.QuestId) { const q = sim.quest; if (q && q.k === k && !q.done && !q.fail) { q.fail = true; sim.emit('questfail', {}); } }
function pay(sim: Sim) {
  const q = sim.quest!, w = X.questPay(sim.wave + 1); q.done = true; sim.scrap += w.scrap; for (const p of sim.players.values()) { p.bones += w.bones; p.stats.quests++; } sim.emit('quest', { ...w });
}
export function newQuest(sim: Sim) {
  const n = sim.wave + 1, traps = [...sim.structs.values()].some(s => B.isTrap(s.type) || s.type === 'ice'), all = (Object.keys(X.QUESTS) as X.QuestId[]).filter(k => X.QUESTS[k].from <= n && (k !== 'combo' || traps));
  const k = all[Math.floor(sim.rand() * all.length)]; sim.quest = { k, n: 0, need: X.QUESTS[k].need(n), done: false, fail: false };
}

/** Handlinger. null betyr at handlingen ikke hører til her. */
export function act(sim: Sim, p: Player, action: string, a: any): string | null {
  if (action === 'endless') { if (sim.phase !== 'won' || sim.stage === BONUS) return 'Bare etter siste bølge'; sim.endless = true; sim.phase = 'build'; rest(sim); return ''; }
  if (action === 'undo') return undo(sim, p);
  if (action === 'fixall') {
    if (sim.phase !== 'build') return 'Bare mellom bølgene'; const need = fixCost(sim); if (!need) return 'Alt er helt'; if (sim.scrap < 1) return 'For lite skrap';
    const k = Math.min(1, sim.scrap / need); for (const s of sim.structs.values()) s.hp += (sim.structHp(s) - s.hp) * k;
    sim.scrap = Math.max(0, sim.scrap - need * k); sim.emit('fixed', { all: k >= 1, cost: Math.round(need * k) }); return '';
  }
  if (action === 'buy') {
    const o = sim.offers[a.i]; if (!o || o.sold || sim.phase !== 'build') return 'Ikke til salgs'; if (!atTrader(sim, p)) return 'Gå bort til handelsmannen';
    const d = X.OFFERS[o.k], bones = d.cur === 'bein'; if ((bones ? p.bones : sim.scrap) < o.cost) return bones ? 'For få bein' : 'For lite skrap';
    if (o.k === 'feed' && !p.pet) return 'Du har ikke noe dyr ennå'; if (o.k === 'planks' && !fixCost(sim)) return 'Alt er helt';
    if (bones) p.bones -= o.cost; else sim.scrap -= o.cost; o.sold = true; p.stats.trades++;
    if (o.k === 'scrap') sim.scrap += X.sackOf(sim.wave); else if (o.k === 'bones') p.bones += 25; else if (o.k === 'tp') p.tp++; else if (o.k === 'crate') for (const t of X.THROW_ORDER) p.throws[t] += 3;
    else if (o.k === 'core') { sim.coreHp = sim.coreMax() + 150; } else if (o.k === 'feed') p.fed = true; else if (o.k === 'planks') { for (const s of sim.structs.values()) s.hp = sim.structHp(s); sim.emit('fixed', { all: true, cost: 0 }); }
    else if (X.BOONS.includes(o.k)) { sim.boons.push(o.k); if (o.k === 'tonic') for (const q of sim.players.values()) q.hp = sim.maxHp(q); } else sim.gainXp(p, B.xpNeeded(p.level) * 0.6);
    sim.emit('bought', { pid: p.id, k: o.k }); return '';
  }
  if (action === 'pet') { if (!p.pet) return `Dyret ditt klekkes etter bølge ${X.PET_AT}`; p.pet.stay = !p.pet.stay; sim.emit('pet', { pid: p.id, stay: p.pet.stay }); return ''; }
  if (action === 'swapthrow') { p.throwSel = X.THROW_ORDER[(X.THROW_ORDER.indexOf(p.throwSel) + 1) % 3]; return ''; }
  if (p.dead > 0) return null;
  if (action === 'roll') {
    if (p.roll > 0 || p.rollCd > 0 || p.y > 0) return 'Vent litt'; const i = p.input, l = Math.hypot(i.mx, i.mz);
    p.rollX = l > 0.1 ? i.mx / l : Math.sin(i.yaw); p.rollZ = l > 0.1 ? i.mz / l : Math.cos(i.yaw); p.roll = X.ROLL.time; p.rollCd = X.ROLL.wait * (1 - 0.1 * sim.gear(p, 'boots')); if (!p.held && p.reload <= 0 && sim.has(p, 'rollload') && sim.clip(p) < sim.clipMax(p)) p.mags[sim.gunId(p)] = Math.min(sim.clipMax(p), sim.clip(p) + Math.ceil(sim.clipMax(p) / 3)); sim.emit('roll', { pid: p.id }); return '';
  }
  if (action === 'melee') return melee(sim, p);
  if (action === 'throw') {
    const k = p.throwSel; if (sim.phase !== 'wave') return 'Spar det til bølgen'; if (p.throws[k] < 1) return `Tomt for ${X.THROWS[k].name.toLowerCase()}`; if (p.throwCd > 0) return 'Vent litt';
    const x = num(a.x), z = num(a.z), d = Math.hypot(x - p.x, z - p.z), f = d > 26 ? 26 / d : 1; p.throws[k]--; p.throwCd = 0.7;
    lob(sim, k, p.x, p.y + 1.6, p.z, p.x + (x - p.x) * f, p.z + (z - p.z) * f, 0.45 + Math.min(26, d) * 0.028, X.FRAG.dmg * X.power(p.level), X.FRAG.splash, p.id); sim.emit('throw', { pid: p.id, k }); return '';
  }
  if (action === 'ability') {
    const k = a.k as X.AbilityId, d = X.ABILITIES[k]; if (!d) return 'Ukjent evne'; if (p.level < d.level) return `${d.name} låses opp på nivå ${d.level}`; if (sim.phase !== 'wave') return 'Spar den til bølgen'; if ((p.abil[k] ?? 0) > 0) return `${d.name} er klar om ${Math.ceil(p.abil[k]!)} sekunder`;
    p.abil[k] = d.wait;
    if (k === 'cry') sim.cry = X.CRY.time + 2 * sim.rank(p, 'crylong'); else if (k === 'shield') sim.dome = { x: p.x, z: p.z, t: X.SHIELD.time };
    else { const x = num(a.x), z = num(a.z); for (let i = 0; i < X.STRIKE.n + 4 * sim.rank(p, 'strikemore'); i++) { const w = i * 2.4, r = i ? 1.2 + (i % 4) * 1.5 : 0; sim.bombs.push({ at: sim.time + 1 + i * 0.16, x: x + Math.cos(w) * r, z: z + Math.sin(w) * r, by: p.id, dmg: X.STRIKE.dmg * X.power(p.level) }); } }
    sim.emit('ability', { pid: p.id, k, x: a.x ?? p.x, z: a.z ?? p.z }); return '';
  }
  const s = a.id ? sim.structs.get(a.id) : undefined;
  if (action === 'spec') {
    if (!s || !B.isGun(s.type)) return 'Ikke et tårn'; if (s.lvl < B.MAX_LEVEL) return 'Tårnet må være på nivå 5'; if (a.n !== 1 && a.n !== 2) return 'Ukjent valg'; if (s.spec === a.n) return 'Allerede valgt'; const cost = specCost(s); if (sim.scrap < cost) return 'For lite skrap';
    sim.scrap -= cost; const was = s.spec; s.spec = a.n; if (!was) remember(sim, { kind: 'spec', id: s.id, cost }); sim.emit('spec', { id: s.id, n: a.n }); return '';
  }
  if (action === 'move') {
    if (!s) return 'Ingenting her'; if (sim.phase !== 'build') return 'Bare mellom bølgene'; if (B.isGun(s.type) && !s.gun) return 'Sett våpenet tilbake først';
    const why = sim.whyNot(s.type, a.x, a.z, true); if (why) return why; remember(sim, { kind: 'move', id: s.id, x: s.x, z: s.z, cost: 0 }); sim.relocate(s, a.x, a.z); sim.emit('moved', { id: s.id }); return '';
  }
  return null;
}
const num = (v: any) => (Number.isFinite(v) ? v : 0);
export const specCost = (s: { type: B.StructType }) => Math.round(B.STRUCTS[s.type].cost * X.SPEC_COST);
export const fixCost = (sim: Sim) => { let n = 0; for (const s of sim.structs.values()) n += Math.max(0, sim.structHp(s) - s.hp); return n < 1 ? 0 : n / sim.perScrap(); };
export function remember(sim: Sim, u: Undo) { if (sim.phase !== 'build') return; sim.undos.push(u); if (sim.undos.length > 40) sim.undos.shift(); }
function undo(sim: Sim, p: Player): string {
  if (sim.phase !== 'build') return 'Bare mellom bølgene'; const u = sim.undos.at(-1); if (!u) return 'Ingenting å angre';
  const s = u.kind === 'sell' ? undefined : sim.structs.get(u.id);
  if (u.kind !== 'sell' && !s) { sim.undos.pop(); return undo(sim, p); }
  if (s && !s.gun && B.isGun(s.type) && u.kind !== 'upgrade' && u.kind !== 'spec') return 'Sett våpenet tilbake først';
  if (u.kind === 'sell') { if (sim.scrap < u.cost) return 'For lite skrap'; if (sim.structAt(u.s.x, u.s.z)) return 'Det står noe der nå'; for (const q of sim.players.values()) if (!B.isTrap(u.s.type) && edgeDistance(q.x, q.z, u.s.x, u.s.z) < B.PLAYER_R) return 'Du står i veien'; sim.scrap -= u.cost; sim.restore(u.s); }
  else if (u.kind === 'move') { if (sim.structAt(u.x, u.z)) return 'Det står noe der nå'; sim.relocate(s!, u.x, u.z); }
  else if (u.kind === 'place') { sim.scrap += u.cost; sim.removeStruct(s!, false); }
  else if (u.kind === 'spec') { sim.scrap += u.cost; s!.spec = 0; }
  else { const share = s!.hp / sim.structHp(s!); sim.scrap += u.cost; s!.lvl--; s!.hp = sim.structHp(s!) * share; for (const q of sim.players.values()) if (q.held?.src === s!.id) q.held.lvl = s!.lvl; }
  sim.undos.pop(); sim.emit('undone', { kind: u.kind }); return '';
}
export function melee(sim: Sim, p: Player): string {
  if (p.meleeCd > 0 || p.roll > 0) return 'Vent litt'; p.meleeCd = X.MELEE.wait; p.cd = Math.max(p.cd, 0.3); const yaw = Math.atan2(p.input.dx, p.input.dz); let n = 0;
  const dmg = X.MELEE.dmg * X.power(p.level) * (1 + 0.12 * sim.perk(p, 'dmg'));
  for (const e of [...sim.enemies.values()]) {
    const d = Math.hypot(e.x - p.x, e.z - p.z), r = B.ENEMIES[e.type].r; if (e.under || e.y > 2.6 || d > X.MELEE.range + r || Math.abs(diff(yaw, Math.atan2(e.x - p.x, e.z - p.z))) > X.MELEE.wide + r / Math.max(1, d)) continue;
    n++; if (small(e)) { e.x += (e.x - p.x) / (d || 1) * 0.9; e.z += (e.z - p.z) / (d || 1) * 0.9; stun(sim, e, 0.4); }
    sim.how = 'melee'; sim.damage(e, dmg, p.id, false, e.x, e.y + 1.2, e.z, true); sim.how = '';
  }
  sim.emit('melee', { pid: p.id, n }); return '';
}
const diff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export function stun(sim: Sim, e: Enemy, t: number) { if (e.stunCd > 0 || B.ENEMIES[e.type].boss) return; e.stun = t; e.stunCd = t + 1.2; e.windup = 0; e.hit = null; sim.emit('stagger', { id: e.id }); }

export function atTrader(sim: Sim, p: Player) { const t = sim.trader; return !!t && !p.dead && Math.hypot(t.x - p.x, t.z - p.z) < 4; }
/** Et ledig sted ved smia der handelsmannen kan stå. */
export function traderSpot(sim: Sim) {
  const f = sim.grid.forge; for (const r of [3.6, 5, 6.5, 8]) for (let k = 0; k < 12; k++) { const a = Math.atan2(-f.x, -f.z) + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.52, x = f.x + Math.sin(a) * r, z = f.z + Math.cos(a) * r; if (coreDistance(x, z) > 1.5 && Math.hypot(x - sim.grid.portal.x, z - sim.grid.portal.z) > 3 && !sim.grid.blocked(toCell(x), toCell(z)) && !sim.structAt(toCell(x), toCell(z))) return { x, z }; }
  return { x: f.x, z: f.z + 3.6 };
}
/** Det som skjer når en bølge er over: dyret klekkes, handelsmannen kommer, kastevåpnene fylles. */
export function rest(sim: Sim) {
  sim.zones.clear(); sim.lobs.clear(); sim.bombs = []; sim.dome = null; sim.cry = 0; sim.undos = []; sim.boons = [];
  for (const p of sim.players.values()) {
    p.hp = Math.min(p.hp, sim.maxHp(p)); for (const t of X.THROW_ORDER) p.throws[t] = Math.max(X.THROW_MAX + sim.rank(p, 'pouch'), p.throws[t]); p.fed = false; p.roll = 0;
    if (p.pet) { p.pet.down = 0; p.pet.hp = petHp(p, sim); }
  }
  hatch(sim, true);
  sim.offers = []; if (sim.wave > 0 && sim.wave % X.TRADER_EVERY === 0) {
    const pool = (Object.keys(X.OFFERS) as X.OfferId[]).filter(k => k !== 'feed' || [...sim.players.values()].some(p => p.pet)); const cut = 1 - 0.1 * sim.team('tradecut'); while (sim.offers.length < X.OFFER_COUNT) { const k = pool.splice(Math.floor(sim.rand() * pool.length), 1)[0]; sim.offers.push({ k, cost: Math.round(X.OFFERS[k].cost(sim.wave) * cut), sold: false }); }
    sim.emit('trader', {});
  }
}
export function hatch(sim: Sim, tell = false) { if (Math.max(...sim.best) >= X.PET_AT) for (const p of sim.players.values()) if (!p.pet) { p.pet = { x: p.x + 1.5, z: p.z + 1, yaw: 0, hp: petHp(p, sim), down: 0, stay: false, cd: 0, target: 0, moving: false }; if (tell) sim.emit('hatched', { pid: p.id }); } }
export const petHp = (p: Player, sim: Sim) => X.PET.hp * X.power(p.level) * (1 + 0.25 * sim.rank(p, 'petpack'));
/** Slår bølgen til: oppdrag, og kanskje en gyllen dinosaur. */
export function waveBegins(sim: Sim) {
  sim.undos = []; sim.offers = []; sim.combos = {}; newQuest(sim); sim.coreClean = true; sim.boltT = 3;
  if (sim.boon('bait') || (sim.wave >= 2 && sim.rand() < 0.2)) sim.queue.push({ at: 6 + sim.rand() * 10, type: 'gold', lane: Math.floor(sim.rand() * sim.grid.lanes.length) });
}
export function waveEnds(sim: Sim) {
  const q = sim.quest; if (q && !q.done && !q.fail && (q.k === 'alive' || q.k === 'core')) pay(sim); sim.quest = null;
  for (const p of sim.players.values()) { if (sim.coreClean) p.stats.clean++; if (sim.skyNow() === 'natt') p.stats.night++; if (sim.endless) p.stats.endless = Math.max(p.stats.endless, sim.wave + 1); }
}
export function onKill(sim: Sim, e: Enemy, by: number) {
  const p = sim.players.get(by), d = B.ENEMIES[e.type];
  for (const q of sim.players.values()) { q.stats.kills[e.type] = (q.stats.kills[e.type] ?? 0) + 1; if (d.boss) q.stats.boss++; }
  if (p) { if (sim.how === 'melee') { p.stats.melee++; quest(sim, 'melee'); } else if (sim.how === 'throw') { p.stats.thrown++; quest(sim, 'throw'); } else if (sim.how === 'heavy') { p.stats.heavy++; quest(sim, 'heavy'); } if (sim.how !== 'pet') quest(sim, 'own'); }
  if (e.type === 'gold') { const s = 60 + 9 * sim.wave; sim.scrap += s; for (const q of sim.players.values()) { q.bones += 12; q.stats.gold++; } sim.emit('gold', { scrap: s, bones: 12, x: e.x, z: e.z }); }
  if (e.type === 'alpha') for (const o of sim.enemies.values()) if (small(o) && o.brave > 0) { o.brave = 0; o.stunCd = 0; stun(sim, o, 1.4); }
}
export function awards(sim: Sim) {
  for (const p of sim.players.values()) for (const a of X.ACHIEVEMENTS) if (!p.ach.includes(a.id) && a.now(p.stats, { level: p.level, best: sim.best, parts: sim.parts.length }) >= a.need) { p.ach.push(a.id); p.bones += X.ACH_BONES; sim.emit('award', { pid: p.id, id: a.id }); }
}

export function tick(sim: Sim, dt: number) {
  if (Math.floor(sim.time) !== Math.floor(sim.time - dt)) awards(sim);
  if (sim.cry > 0) sim.cry -= dt; if (sim.dome && (sim.dome.t -= dt) <= 0) sim.dome = null;
  for (const p of sim.players.values()) { if (p.throwCd > 0) p.throwCd -= dt; if (p.meleeCd > 0) p.meleeCd -= dt; if (p.rollCd > 0) p.rollCd -= dt; for (const k of X.ABILITY_ORDER) if (p.abil[k]) p.abil[k] = Math.max(0, p.abil[k]! - dt * (sim.boon('horn') ? 2 : 1)); if (p.pet) tickPet(sim, p, p.pet, dt); }
  if (sim.dome && sim.team('shieldheal')) { const d = sim.dome; for (const p of sim.players.values()) if (!p.dead && Math.hypot(p.x - d.x, p.z - d.z) < X.SHIELD.r) p.hp = Math.min(sim.maxHp(p), p.hp + 14 * dt); for (const s of sim.structs.values()) if (Math.hypot(center(s.x) - d.x, center(s.z) - d.z) < X.SHIELD.r) s.hp = Math.min(sim.structHp(s), s.hp + sim.structHp(s) * 0.04 * dt); }
  for (const o of [...sim.lobs.values()]) {
    o.t -= dt; o.vy -= G * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.t > 0) continue; sim.lobs.delete(o.id); land(sim, o);
  }
  for (const b of [...sim.bombs]) if (sim.time >= b.at) { sim.bombs.splice(sim.bombs.indexOf(b), 1); sim.how = 'ability'; sim.blast(b.x, 0.3, b.z, b.dmg, X.STRIKE.r, b.by, 'bomb'); sim.how = ''; }
  for (const o of [...sim.zones.values()]) {
    o.t -= dt; if (o.t <= 0) { sim.zones.delete(o.id); continue; }
    if (o.kind === 'fire') for (const e of [...sim.enemies.values()]) if (!e.under && e.y < 1.5 && Math.hypot(e.x - o.x, e.z - o.z) < o.r + B.ENEMIES[e.type].r * 0.5) { sim.ignite(e, o.by, o.dmg); if (o.by) e.burnHow = 'throw'; }
  }
  if (sim.phase === 'wave' && sim.skyNow() === 'uvær' && (sim.boltT -= dt) <= 0) {
    sim.boltT = 3.5 + sim.rand() * 3; const l = [...sim.enemies.values()].filter(e => !e.under), e = l[Math.floor(sim.rand() * l.length)]; let x = (sim.rand() - 0.5) * 70, z = (sim.rand() - 0.5) * 70; if (e && sim.rand() < 0.75) { x = e.x; z = e.z; }
    sim.emit('bolt', { x, z }); sim.blast(x, 0.3, z, 70 * B.waveHp(sim.wave), 3.2, 0, 'bolt');
  }
}
function land(sim: Sim, o: Lob) {
  if (o.kind === 'molotov') { zone(sim, 'fire', o.tx, o.tz, X.MOLOTOV.r, X.MOLOTOV.time, X.MOLOTOV.dmg * o.dmg / X.FRAG.dmg, o.by); sim.emit('splash', { kind: 'fire', x: o.tx, z: o.tz, r: X.MOLOTOV.r }); }
  else if (o.kind === 'flare') { zone(sim, 'flare', o.tx, o.tz, X.FLARE.r, X.FLARE.time, 0, o.by); sim.emit('splash', { kind: 'flare', x: o.tx, z: o.tz, r: 1 }); }
  else if (o.kind === 'acid') {
    sim.emit('splash', { kind: 'acid', x: o.tx, z: o.tz, r: o.splash });
    for (const p of sim.players.values()) if (!p.dead && p.y < 1.2 && Math.hypot(p.x - o.tx, p.z - o.tz) < o.splash + 0.3) sim.hurtPlayer(p, o.dmg, { x: o.x, z: o.z });
    for (const s of [...sim.structs.values()]) if (!B.isTrap(s.type) && Math.hypot(center(s.x) - o.tx, center(s.z) - o.tz) < o.splash + 0.7) sim.hurtStruct(s, o.dmg * 0.8);
    if (coreDistance(o.tx, o.tz) < 0.5) sim.hurtCore(o.dmg);
  } else { sim.how = o.by ? 'throw' : ''; sim.blast(o.tx, 0.3, o.tz, o.dmg, o.splash, o.by, o.kind); sim.how = ''; if (o.kind === 'stone' && sim.team('catfire')) zone(sim, 'fire', o.tx, o.tz, 2.3, 4, 4 + o.dmg * 0.07, 0); }
}
function tickPet(sim: Sim, p: Player, t: Pet, dt: number) {
  if (t.down > 0) { t.down -= dt; if (t.down <= 0) { t.hp = petHp(p, sim); t.x = p.x + 1; t.z = p.z + 1; sim.emit('petup', { pid: p.id }); } return; }
  t.cd -= dt; t.hp = Math.min(petHp(p, sim), t.hp + petHp(p, sim) * 0.02 * dt); let e = sim.enemies.get(t.target);
  const home = t.stay ? t : p; if (!e || e.under || e.y > 2 || Math.hypot(e.x - p.x, e.z - p.z) > 15) { let best = t.stay ? 8 : 11; e = undefined; for (const o of sim.enemies.values()) { const d = Math.hypot(o.x - home.x, o.z - home.z); if (!o.under && o.y < 2 && d < best) { best = d; e = o; } } t.target = e?.id ?? 0; }
  const gx = e ? e.x : p.x - Math.sin(p.input.yaw) * 1.8 + Math.cos(p.input.yaw) * 1.4, gz = e ? e.z : p.z - Math.cos(p.input.yaw) * 1.8 - Math.sin(p.input.yaw) * 1.4, dx = gx - t.x, dz = gz - t.z, d = Math.hypot(dx, dz), stop = e ? B.ENEMIES[e.type].r + 0.9 : 0.5;
  if (!e && !t.stay && d > 26) { t.x = p.x + 1; t.z = p.z + 1; return; }
  t.moving = d > stop && (!!e || !t.stay); if (e || t.moving) t.yaw += diff(t.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 9);
  if (t.moving) { const v = Math.min(X.PET.speed * (e ? 1.1 : d > 6 ? 1.15 : 0.8), (d - stop) * 6) * dt; t.x += dx / d * v; t.z += dz / d * v; sim.pushOut(t, 0.45, (x, z) => sim.walkable(x, z)); for (const s of sim.around(t)) if (B.isBarrier(s.type) && !s.open) sim.wallPush(t, 0.4, s); }
  else if (e && t.cd <= 0) { t.cd = X.PET.wait; sim.emit('bite', { pid: p.id }); sim.how = 'pet'; sim.damage(e, X.PET.dmg * X.power(p.level) * (1 + 0.25 * sim.rank(p, 'petpack')) * (p.fed ? 2 : 1), p.id, false, e.x, e.y + 1, e.z, true); sim.how = ''; }
}
export function hurtPet(sim: Sim, x: number, z: number, r: number, dmg: number) { for (const p of sim.players.values()) { const t = p.pet; if (!t || t.down > 0 || Math.hypot(t.x - x, t.z - z) > r) continue; t.hp -= dmg; if (t.hp <= 0) { t.down = X.PET.back; sim.emit('petdown', { pid: p.id }); } } }

/** Egen oppførsel for de nye fiendene. true betyr at de vanlige reglene skal hoppes over. */
export function tickSpecial(sim: Sim, e: Enemy, dt: number): boolean {
  if (e.brave > 0) e.brave -= dt; if (e.stunCd > 0) e.stunCd -= dt; if (e.mark > 0) e.mark -= dt; if (e.ward > 0) e.ward -= dt;
  if (e.stun > 0) { e.stun -= dt; e.moving = false; return true; }
  if (e.type === 'gold') {
    e.age += dt; if (e.age > 34) { sim.enemies.delete(e.id); sim.emit('fled', { id: e.id, x: e.x, z: e.z }); return true; }
    const r = Math.hypot(e.x, e.z), a = Math.atan2(e.x, e.z) + 0.35, R = 21, gx = r > R + 5 ? 0 : Math.sin(a) * R, gz = r > R + 5 ? 0 : Math.cos(a) * R; e.yaw += diff(e.yaw, Math.atan2(gx - e.x, gz - e.z)) * Math.min(1, dt * 4); e.moving = true;
    const v = B.ENEMIES.gold.speed * sim.pace(e) * dt; if (e.slow > 0 && (e.slow -= dt) <= 0) e.cold = 0; e.x += Math.sin(e.yaw) * v; e.z += Math.cos(e.yaw) * v; sim.pushOut(e, 0.6, (x, z) => !sim.grid.blocked(x, z) && !sim.closed(x, z)); return true;
  }
  if (e.type === 'alpha' && Math.floor(sim.time * 3) !== Math.floor((sim.time - dt) * 3)) for (const o of sim.enemies.values()) if (o !== e && o.type !== 'gold' && !B.ENEMIES[o.type].boss && Math.hypot(o.x - e.x, o.z - e.z) < 9) o.brave = 0.6;
  if (e.type === 'king') {
    const share = e.hp / e.max, stage = share < 0.33 ? 2 : share < 0.66 ? 1 : 0; e.age += dt;
    if (stage > e.stage) {
      e.stage = stage; e.ward = 4; e.windup = 1.4; e.hit = null; sim.emit('phase', { id: e.id, n: stage + 1, x: e.x, z: e.z });
      for (let i = 0; i < 4 + stage * 2; i++) { const o = sim.spawn(i % 5 === 4 ? 'alpha' : 'raptor', 0), a = i / 5 * 6.28; o.x = e.x + Math.sin(a) * 4; o.z = e.z + Math.cos(a) * 4; sim.pushOut(o, 0.6, (x, z) => !sim.grid.blocked(x, z) && !sim.closed(x, z)); }
    }
    if (e.stage >= 1 && e.age > (e.stage > 1 ? 4.5 : 7)) {
      e.age = 0; const at: { x: number; z: number }[] = []; for (const p of sim.players.values()) if (!p.dead && Math.hypot(p.x - e.x, p.z - e.z) < 28) at.push(p);
      at.push(...[...sim.structs.values()].filter(s => B.isGun(s.type)).map(s => ({ x: center(s.x), z: center(s.z) })).filter(s => Math.hypot(s.x - e.x, s.z - e.z) < 26).sort(() => sim.rand() - 0.5).slice(0, 3)); if (!at.length && coreDistance(e.x, e.z) < 26) at.push({ x: 0, z: 0 }); for (const o of at) spit(sim, e, o.x, o.z, 0.7);
    }
  }
  // Nødbluss lokker de små, men ikke når de har fått øye på deg.
  if (small(e) && !B.ENEMIES[e.type].fly && !e.under && e.windup <= 0) for (const f of sim.zones.values()) if (f.kind === 'flare') {
    const d = Math.hypot(f.x - e.x, f.z - e.z); if (d > f.r || !sim.clear(e.x, e.z, f.x, f.z) || [...sim.players.values()].some(p => !p.dead && Math.hypot(p.x - e.x, p.z - e.z) < 4)) continue;
    e.yaw += diff(e.yaw, Math.atan2(f.x - e.x, f.z - e.z)) * Math.min(1, dt * 5); e.moving = d > 1.6; if (e.moving) { const v = B.ENEMIES[e.type].speed * sim.pace(e) * dt; e.x += Math.sin(e.yaw) * v; e.z += Math.cos(e.yaw) * v; } if (e.slow > 0) e.slow -= dt; return true;
  }
  return false;
}
export function spit(sim: Sim, e: Enemy, x: number, z: number, k = 1) { const d = Math.hypot(x - e.x, z - e.z); lob(sim, 'acid', e.x + Math.sin(e.yaw), B.ENEMIES[e.type].height * 0.8, e.z + Math.cos(e.yaw), x, z, 0.75 + d * 0.022, B.ENEMIES.spitter.dmg * k * (e.type === 'king' ? 1.6 : 1) * B.DIFFICULTY[sim.diff].dmg, 1.7, 0); sim.emit('spit', { id: e.id, x, z, fly: 0.75 + d * 0.022 }); }
/** Katapulten sikter på den tetteste flokken den når. */
export function tickCatapult(sim: Sim, s: Struct) {
  if (s.cd > 0) return; const x = center(s.x), z = center(s.z), d = B.STRUCTS.catapult, R = sim.range(s); let best = 0, at: Enemy | null = null;
  for (const e of sim.enemies.values()) { const q = Math.hypot(e.x - x, e.z - z); if (e.under || e.y > 1.5 || q > R || q < 7) continue; let n = 1 + (B.ENEMIES[e.type].boss ? 3 : 0); for (const o of sim.enemies.values()) if (o !== e && Math.hypot(o.x - e.x, o.z - e.z) < d.splash!) n++; if (n > best) { best = n; at = e; } }
  if (!at) { s.cd = 0.4; return; }
  const q = Math.hypot(at.x - x, at.z - z), t = 0.9 + q * 0.03, lead = at.moving ? B.ENEMIES[at.type].speed * sim.pace(at) * t * 0.8 : 0, tx = at.x + Math.sin(at.yaw) * lead, tz = at.z + Math.cos(at.yaw) * lead;
  s.cd = 1 / d.rate! / (sim.cry > 0 ? X.CRY.rate : 1); s.yaw = Math.atan2(tx - x, tz - z); lob(sim, 'stone', x, 3, z, tx, tz, t, sim.towerDamage(s), d.splash! * (1 + 0.05 * s.lvl), 0); sim.emit('hurl', { id: s.id });
}
/** Portvakten: porter åpner seg for spilleren og lukker seg igjen. look = 1 betyr at vakten åpnet den. */
export function gates(sim: Sim) {
  for (const s of sim.structs.values()) if (s.type === 'gate') {
    const x = center(s.x), z = center(s.z), near = (r: number) => [...sim.players.values()].some(p => !p.dead && Math.hypot(p.x - x, p.z - z) < r), foe = (r: number) => [...sim.enemies.values()].some(e => !e.under && e.y < 2 && Math.hypot(e.x - x, e.z - z) < r + B.ENEMIES[e.type].r);
    if (!s.open) { if (near(2.6) && !foe(5)) { s.open = true; s.look = 1; } else continue; } else { if (s.look !== 1 || near(3.2) || foe(1.4)) continue; s.open = false; s.look = 0; }
    sim.dirty = true; sim.emit('gate', { id: s.id, open: s.open });
  }
}
void techById;
