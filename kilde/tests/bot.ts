/** En enkel datastyrt spiller som brukes til å måle vanskelighetsgraden. */
import * as B from '../src/core/balance.ts';
import { center } from '../src/core/grid.ts';
import { FAMILY, GEAR, GUNS, gunDef, TECH, techById, type GearId, type GunId, type ModKey } from '../src/core/arsenal.ts';
import { Sim } from '../src/core/sim.ts';

export interface Skill { aim: number; shoots: boolean; heavy: boolean; builds: boolean; waste?: number }
export const SKILLS: Record<string, Skill> = {
  god: { aim: 0.75, shoots: true, heavy: true, builds: true },
  vanlig: { aim: 0.45, shoots: true, heavy: false, builds: true },
  nybegynner: { aim: 0.25, shoots: true, heavy: false, builds: true },
  slurvete: { aim: 0.3, shoots: true, heavy: false, builds: true, waste: 0.45 },
  passiv: { aim: 0, shoots: false, heavy: false, builds: true },
  ubygd: { aim: 0.45, shoots: true, heavy: false, builds: false },
};
const spot = (sim: Sim, lane: number, r: number, side: number) => {
  const p = sim.grid.lanes[lane][2], d = Math.hypot(p.x, p.z), ux = p.x / d, uz = p.z / d;
  return { x: Math.round(ux * r - uz * side), z: Math.round(uz * r + ux * side) };
};
function build(sim: Sim) {
  const lanes = [...new Set([...sim.nextWave().map(g => g.lane), ...(sim.waves[sim.wave + 1] ?? []).map(g => g.lane)])];
  const plan: [B.StructType, number, number, number][] = [];
  for (const l of lanes) plan.push(['mg', l, 7, 1], ['mg', l, 7, -2]);
  for (const l of lanes) plan.push(['cannon', l, 5, 0]);
  for (const l of lanes) for (const s of [-1, 0, 1]) plan.push(['wall', l, 9, s]);
  for (const l of lanes) plan.push(['flame', l, 8, 2], ['mg', l, 5, 3], ['cannon', l, 5, -3]);
  for (const [t, l, r, s] of plan) {
    const c = spot(sim, l, r, s);
    if (sim.structAt(c.x, c.z)) continue;
    if (sim.request(1, 'place', { type: t, ...c }) === 'For lite skrap') return;
  }
  for (const s of [...sim.structs.values()].sort((a, b) => a.lvl - b.lvl)) if (B.isGun(s.type) && s.lvl < B.MAX_LEVEL) if (sim.request(1, 'upgrade', { id: s.id })) return;
}
/** Tar treet i en fornuftig rekkefølge, smir det beste våpenet og utstyret, og bruker det dyreste våpenet. */
const ORDER = ['tdmg', 'fort', 'smg', 'autodmg', 'trate', 'assault', 'trange', 'salvage', 'tcheap', 'autoevne', 'lmg', 'mgspin', 'tarmor', 'core', 'bones', 'mgap', 'cansplash', 'tboss', 'tvolley', 'tluck', 'minigun', 'autorep', 'mender', 'pulse', 'laststand', 'canstun', 'mgflak', 'thorns', 'flamelen', 'wavepay', 'flameburn', 'flamepool', 'rubble', 'learn', 'mown', 'mtower', 'mwall', 'mscrap'];
function learn(sim: Sim) {
  const p = sim.players.get(1)!;
  for (const id of ORDER) while (!sim.techWhy(p, id)) sim.request(1, 'tech', { id });
  const best = TECH.filter(t => t.gun && FAMILY[t.gun] === 'auto' && sim.has(p, t.id)).sort((a, b) => b.level - a.level)[0];
  if (best.gun !== 'rifle') { sim.request(1, 'equip', { gun: best.gun, slot: 1 }); sim.request(1, 'slot', { slot: 1 }); }
  p.x = sim.grid.forge.x; p.z = sim.grid.forge.z + 2; let go = true;
  while (go) { go = false; for (const a of [{ gun: best.gun, mod: 'dmg' }, { gear: 'armor' }, { gun: best.gun, mod: 'special' }, { gun: best.gun, mod: 'clip' }, { gear: 'boots' }]) if (!sim.request(1, 'forge', a)) go = true; }
}
void GEAR; void GUNS; void gunDef; void techById;
export function play(skill: Skill, seed: number, retries = 0, diff: B.Difficulty = 'normal', from?: Sim) {
  let sim = from ?? new Sim(seed, diff); if (!from) sim.addPlayer(1);
  const log: string[] = []; let lost = 0, first = 0, r = seed * 7919 % 1000 / 1000, target = 0;
  const rnd = () => (r = (r * 9301 + 0.49297) % 1);
  while (true) {
    const p = sim.players.get(1)!;
    while (p.points && p.choices.length) sim.request(1, 'perk', { key: p.choices[Math.floor(rnd() * p.choices.length)] });
    learn(sim);
    for (const s of sim.structs.values()) { const need = (sim.structHp(s) - s.hp) / B.REPAIR_HP_PER_SCRAP; if (sim.scrap > need) { sim.scrap -= need; s.hp = sim.structHp(s); } }
    // En slurvete spiller får bare brukt en del av skrapet fornuftig.
    if (skill.waste) sim.scrap *= 1 - skill.waste;
    if (skill.builds) build(sim);
    const before = sim.save();
    const lane = sim.nextWave()[0].lane, stand = spot(sim, lane, 6, 2);
    p.x = center(stand.x); p.z = center(stand.z);
    if (skill.heavy) { const c = [...sim.structs.values()].find(s => s.type === 'mg' && Math.hypot(center(s.x) - p.x, center(s.z) - p.z) < 14); if (c) { p.x = center(c.x) + 1.8; p.z = center(c.z); sim.request(1, 'detach', { id: c.id }); } }
    sim.request(1, 'start');
    const n = sim.wave + 1;
    while (sim.phase === 'wave' && sim.waveTime < 400) {
      const i = p.input; i.fire = false; i.mx = i.mz = 0;
      if (skill.shoots && !p.dead) {
        if (p.held && !p.held.ammo) { const s = sim.structs.get(p.held.src); if (!s || sim.request(1, 'attach', { id: s.id })) sim.request(1, 'drop'); }
        let best = 40; target = 0;
        for (const e of sim.enemies.values()) { const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < best) { best = d; target = e.id; } }
        const e = sim.enemies.get(target);
        if (e) {
          if (Math.floor(sim.time * 10) !== Math.floor((sim.time - 1 / 60) * 10)) aim = rnd() < skill.aim ? 0 : 0.12;
          const part = B.ENEMIES[e.type].parts[0], tx = e.x + Math.sin(e.yaw) * part.f, tz = e.z + Math.cos(e.yaw) * part.f;
          const dx = tx - p.x, dy = part.y + e.y - 2, dz = tz - p.z, a = Math.atan2(dx, dz) + aim, h = Math.hypot(dx, dz), l = Math.hypot(h, dy);
          Object.assign(i, { ox: p.x, oy: 2, oz: p.z, dx: Math.sin(a) * h / l, dy: dy / l, dz: Math.cos(a) * h / l, fire: true });
          if (best < 5) { i.mx = -dx / h; i.mz = -dz / h; }
        }
      }
      sim.tick(1 / 60); sim.drain();
    }
    log.push(`b${n}:${sim.phase === 'lost' ? 'TAP' : Math.round(sim.waveTime) + 's'} kjerne ${Math.round(sim.coreHp)} skrap ${Math.round(sim.scrap)} bygg ${sim.structs.size} nivå ${p.level} poeng ${p.tp} tårn ${[...sim.structs.values()].filter(s => B.isGun(s.type)).map(s => s.lvl).join('')}`);
    if (sim.phase === 'won') return { won: true, wave: sim.waves.length, sim, lost, first, log, level: p.level };
    if (sim.phase !== 'build') {
      first ||= n;
      if (lost++ >= retries) return { won: false, sim, wave: n - 1, lost, first, log, level: p.level };
      sim = Sim.load(before); sim.scrap += B.retryBonus(sim.wave);
    }
  }
}
let aim = 0;
