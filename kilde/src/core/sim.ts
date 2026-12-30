/**
 * Spillreglene. Ingen grafikk, ingen lyd, ingen knapper.
 * Alt som skal skje går gjennom request() eller en spillers input, og alt som har skjedd
 * leses fra events. Dermed kan den samme koden senere kjøre hos en vert i flerspiller.
 */
import * as B from './balance.ts';
import { FAMILY, FREE, GEAR, gunDef, GUNS, MODS, MOD_CLIP, MOD_DMG, MOD_RELOAD, noMods, SLOTS, SPECIAL, SPECIAL_AT, TECH, techById, type GearId, type GunId, type ModKey, type Mods, type WeaponDef } from './arsenal.ts';
import * as X from './extras.ts';
import * as W from './world.ts';
import { endlessWave, BONUS, OPENS_AT, PART_BONES, PARTS_NEEDED, STAGES, wavesFor } from './stages.ts';
import { CELL_DIRS, cellX, cellZ, center, coreDistance, edgeDistance, Grid, idx, inBuildArea, isCore, rng, toCell } from './grid.ts';

export interface Struct {
  id: number; type: B.StructType; owner: number; x: number; z: number; hp: number; lvl: number;
  gun: boolean; cd: number; yaw: number; pitch: number; target: number; look: number; open: boolean; spec: number;
}
export interface Enemy {
  id: number; type: B.EnemyType; x: number; z: number; yaw: number; hp: number; max: number;
  cd: number; windup: number; hit: Target | null; moving: boolean; burn: number; burnBy: number; burnD: number; slow: number; cold: number; off: number; y: number; under: boolean; roost: number; elite: boolean;
  /** Svimmel, modig nær flokklederen, skjermet mellom fasene, alder og fase. */
  stun: number; stunCd: number; mark: number; brave: number; ward: number; age: number; stage: number; burnHow: string;
}
export interface Held { type: B.GunType; ammo: number; max: number; lvl: number; src: number }
export interface Input {
  mx: number; mz: number; sprint: boolean; jump: boolean; fire: boolean; yaw: number;
  ox: number; oy: number; oz: number; dx: number; dy: number; dz: number; assist: number; repair: number;
}
export interface Player {
  id: number; x: number; y: number; z: number; vy: number; hp: number; dead: number; hurt: number;
  held: Held | null; mags: Partial<Record<GunId, number>>; slots: (GunId | null)[]; slot: number; tech: Record<string, number>; tp: number; bones: number; forge: Partial<Record<GunId, Mods>>; gear: Partial<Record<GearId, number>>; reload: number; cd: number; xp: number; level: number; points: number;
  choices: B.PerkKey[]; perks: Partial<Record<B.PerkKey, number>>; input: Input; kills: number;
  roll: number; rollCd: number; rollX: number; rollZ: number; meleeCd: number; throwCd: number; throws: Record<X.ThrowId, number>; throwSel: X.ThrowId; abil: Partial<Record<X.AbilityId, number>>; pet: W.Pet | null; fed: boolean; stats: X.Stats; ach: string[];
}
export interface Shell { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; dmg: number; splash: number; owner: number; life: number; look: string }
export interface Item { id: number; gun: Held; x: number; z: number }
type Target = { k: 'core' } | { k: 'struct'; id: number } | { k: 'player'; id: number };
export type Phase = 'build' | 'wave' | 'won' | 'lost';
export type GameEvent = { t: string; [key: string]: any };
export type Save = ReturnType<Sim['save']>;
export type Base = ReturnType<Sim['base']>;

export const emptyInput = (): Input => ({ mx: 0, mz: 0, sprint: false, jump: false, fire: false, yaw: Math.PI, ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 1, assist: 0, repair: 0 });
const turn = (a: number, b: number, max: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
  return a + Math.max(-max, Math.min(max, d));
};
export const angleDiff = (a: number, b: number) => Math.abs(turn(0, b - a, 9));

export class Sim {
  grid: Grid;
  waves: B.Group[][];
  /** Hvor langt spilleren har kommet på hvert brett, og hvilke portaldeler som er funnet (brett * 10 + nummer). */
  best: number[] = STAGES.map(() => 0);
  parts: number[] = [];
  /** Basene på de andre brettene, slik de sto. */
  bases: Record<number, Base> = {};
  phase: Phase = 'build';
  wave = 0; // fullførte bølger
  scrap = B.START_SCRAP;
  diff: B.Difficulty = 'normal';
  coreHp = B.CORE_HP;
  time = 0;
  waveTime = 0;
  structs = new Map<number, Struct>();
  cells = new Map<number, number>();
  enemies = new Map<number, Enemy>();
  players = new Map<number, Player>();
  shells = new Map<number, Shell>();
  items = new Map<number, Item>();
  queue: { at: number; type: B.EnemyType; lane: number }[] = [];
  events: GameEvent[] = [];
  zones = new Map<number, W.Zone>();
  lobs = new Map<number, W.Lob>();
  bombs: { at: number; x: number; z: number; by: number; dmg: number }[] = [];
  /** Sekunder igjen av krigsropet, og kuppelen som står. */
  cry = 0;
  dome: { x: number; z: number; t: number } | null = null;
  quest: W.Quest | null = null;
  offers: W.Offer[] = [];
  /** Det som er kjøpt av handelsmannen og virker i neste bølge. */
  boons: X.OfferId[] = [];
  undos: W.Undo[] = [];
  combos: Record<string, number> = {};
  endless = false;
  coreClean = true;
  boltT = 0;
  /** Hvordan skaden som regnes ut nå, ble gjort. */
  how = '';
  lamps: Struct[] = [];
  nextId = 1;
  dirty = true;
  banners: Struct[] = [];
  rand: () => number;

  constructor(seed = 1, diff: B.Difficulty = 'normal', readonly stage = 0) { this.rand = rng(seed); this.diff = diff; this.grid = new Grid(STAGES[stage]); this.waves = wavesFor(STAGES[stage]); this.scrap = Math.round(STAGES[stage].scrap * B.DIFFICULTY[diff].scrap); }
  get info() { return STAGES[this.stage]; }
  /** Er brettet åpent? Bonusbrettet åpnes med portaldeler. */
  open(stage: number) { return stage === 0 || (stage === BONUS ? this.parts.length >= PARTS_NEEDED : this.best[stage] > 0 || this.best[stage - 1] >= Math.min(OPENS_AT, STAGES[stage - 1].waves)); }

  emit(t: string, data: object = {}) { this.events.push({ t, ...data }); }
  drain(): GameEvent[] { const e = this.events; this.events = []; return e; }

  addPlayer(id: number): Player {
    const p: Player = { id, x: 0, y: 0, z: -8, vy: 0, hp: B.PLAYER_HP, dead: 0, hurt: 99, held: null, mags: {}, slots: ['rifle', null, null], slot: 0, tech: {}, tp: 0, bones: 0, forge: {}, gear: {}, reload: 0, cd: 0,
      xp: 0, level: 1, points: 0, choices: [], perks: {}, input: emptyInput(), kills: 0,
      roll: 0, rollCd: 0, rollX: 0, rollZ: 0, meleeCd: 0, throwCd: 0, throws: { frag: 2, molotov: 2, flare: 2 }, throwSel: 'frag', abil: {}, pet: null, fed: false, stats: X.noStats(), ach: [] };
    this.players.set(id, p);
    return p;
  }
  perk(p: Player | undefined, k: B.PerkKey) { return p?.perks[k] ?? 0; }
  /** Hvor mange trinn spilleren har tatt av en node. */
  rank(p: Player | undefined, tech: string): number { return FREE.includes(tech) ? 1 : p?.tech[tech] ?? 0; }
  has(p: Player | undefined, tech: string) { return this.rank(p, tech) > 0; }
  /** Gjelder hele basen: det høyeste trinnet noen av spillerne har. */
  team(tech: string) { let n = 0; for (const p of this.players.values()) n = Math.max(n, this.rank(p, tech)); return n; }
  gear(p: Player | undefined, g: GearId) { return p?.gear[g] ?? 0; }
  /** Kan dette bygges? De fem første trenger ingen teknologi. */
  unlocked(t: B.StructType) { return !techById.has(t) || this.team(t) > 0; }
  maxHp(p: Player) { return (this.boon('tonic') ? 60 : 0) + B.PLAYER_HP + 25 * this.perk(p, 'hp') + B.LEVEL_UP_HP * Math.min(30, p.level - 1); }
  coreMax() { return Math.round((B.CORE_HP + 170 * this.team('core')) * (1 + 0.06 * this.team('mwall'))); }
  owns(p: Player, g: GunId) { return this.has(p, g); }
  gunId(p: Player): GunId { return p.slots[p.slot] ?? 'rifle'; }
  weapon(p: Player): WeaponDef { return p.held ? B.WEAPONS[p.held.type] : this.smithed(p, this.gunId(p)); }
  mods(p: Player, g: GunId): Mods { return p.forge[g] ?? noMods(); }
  made = new Map<string, WeaponDef>();
  /** Et våpen med alt som er smidd på det. */
  smithed(p: Player, g: GunId, m = this.mods(p, g)): WeaponDef {
    const key = `${g}${m.dmg}${m.clip}${m.reload}${m.special}`; let w = this.made.get(key);
    if (!w) { const d = gunDef(g); w = { ...d, dmg: d.dmg * (1 + MOD_DMG * m.dmg), clip: Math.round(d.clip! * (1 + MOD_CLIP * m.clip)), reload: d.reload! * (1 - MOD_RELOAD * m.reload), ...(m.special ? SPECIAL[g].mod(d) : {}) }; this.made.set(key, w); }
    return w;
  }
  /** Hvorfor noe ikke kan smis. Tom streng når det kan. */
  forgeWhy(p: Player, a: { gun?: GunId; mod?: ModKey; gear?: GearId }): string {
    const n = a.gear ? this.gear(p, a.gear) : this.mods(p, a.gun!)[a.mod!], cost = (a.gear ? GEAR[a.gear] : MODS[a.mod!]).cost;
    if (n >= cost.length) return 'Ferdig smidd';
    if (a.mod === 'special' && this.mods(p, a.gun!).dmg < SPECIAL_AT) return `Krever Skade trinn ${SPECIAL_AT}`;
    return p.bones < cost[n] ? `Mangler ${Math.ceil(cost[n] - p.bones)} bein` : '';
  }
  atForge(p: Player) { return !p.dead && Math.hypot(p.x - this.grid.forge.x, p.z - this.grid.forge.z) < 4.6; }
  atPortal(p: Player) { return !p.dead && Math.hypot(p.x - this.grid.portal.x, p.z - this.grid.portal.z) < 4.6; }
  clipMax(p: Player) { return this.smithed(p, this.gunId(p)).clip!; }
  clip(p: Player) { return p.mags[this.gunId(p)] ?? this.clipMax(p); }
  /** Hvorfor en teknologi ikke kan kjøpes. Tom streng når den kan. */
  techWhy(p: Player, id: string): string {
    const t = techById.get(id);
    if (!t) return 'Ukjent teknologi';
    if (id === 'sun') return this.has(p, id) ? 'Allerede låst opp' : 'Vinn bonusbrettet for å få denne';
    if (this.rank(p, id) >= t.max) return 'Allerede låst opp';
    if (t.needs.length && !t.needs.some(n => this.has(p, n))) return `Krever ${t.needs.map(n => techById.get(n)!.name).join(' eller ')}`;
    if (p.level < t.level) return `Krever nivå ${t.level}`;
    if (p.tp < t.cost) return `Mangler ${t.cost - p.tp} poeng`;
    return '';
  }
  structHp(s: { type: B.StructType; lvl: number }) { return B.STRUCTS[s.type].hp * B.LEVEL_HP[s.lvl - 1] * (B.isBarrier(s.type) ? 1 + 0.12 * this.team('fort') + 0.06 * this.team('mwall') : B.isTrap(s.type) ? 1 : 1 + 0.12 * this.team('tarmor')); }
  range(s: Struct) { return B.STRUCTS[s.type].range! * B.LEVEL_RANGE[s.lvl - 1] * (B.isGun(s.type) ? 1 + 0.04 * this.team('trange') : 1) * (s.type === 'flame' ? 1 + 0.1 * this.team('flamelen') : 1) * (this.spec(s)?.range ?? 1) * (B.isGun(s.type) && this.skyNow() === 'natt' && !this.lit(s) ? X.NIGHT_RANGE : 1); }
  spec(s: Struct) { return s.spec && B.isGun(s.type) ? X.SPECS[s.type][s.spec - 1] : undefined; }
  /** Været i bølgen som er i gang. Mellom bølgene er det alltid dag. */
  skyNow(): X.Sky { return this.phase === 'wave' ? X.skyFor(this.stage, this.wave + 1) : 'dag'; }
  /** Står tårnet i lys fra en lyskaster eller et nødbluss? */
  lit(s: { x: number; z: number }) { for (const l of this.lamps) if (Math.hypot(l.x - s.x, l.z - s.z) * B.CELL <= this.range(l)) return true; for (const f of this.zones.values()) if (f.kind === 'flare' && Math.hypot(f.x - center(s.x), f.z - center(s.z)) < f.r) return true; return false; }
  get trader() { return this.phase === 'build' && this.offers.length ? (this.spotAt ??= W.traderSpot(this)) : null; }
  spotAt: { x: number; z: number } | null = null;
  volley(s: Struct) { return s.lvl < B.MAX_LEVEL ? 1 : this.team('tvolley') ? B.VOLLEY_TECH : B.VOLLEY; }
  upgradeCost(s: Struct) { return s.lvl >= B.MAX_LEVEL ? 0 : Math.round(B.STRUCTS[s.type].cost * B.UPGRADE_COST[s.lvl] * (1 - 0.1 * this.team('tcheap'))); }
  sellValue(s: Struct) {
    let paid = B.STRUCTS[s.type].cost;
    for (let l = 1; l < s.lvl; l++) paid += Math.round(B.STRUCTS[s.type].cost * B.UPGRADE_COST[l]);
    return Math.round(paid * (this.team('fullsell') ? 0.9 : B.SELL_SHARE) * (s.hp / this.structHp(s)));
  }
  waveAt(i: number): B.Group[] { return this.waves[i] ?? (this.endless ? endlessWave(this.waves, i) : []); }
  nextWave() { return this.waveAt(this.wave); }
  structAt(x: number, z: number) { const id = this.cells.get(idx(x, z)); return id ? this.structs.get(id) : undefined; }

  // ---------- Murer og porter ----------
  /** Stopper dette bygget fiender? Åpne porter gjør ikke det. */
  closed(x: number, z: number) { const s = this.structAt(x, z); return !!s && !B.isTrap(s.type) && !(s.type === 'gate' && s.open); }
  /** Står det noe her som en mur kan gå inntil? Feller ligger i bakken og teller ikke. */
  stands(x: number, z: number) { const s = this.structAt(x, z); return !!s && !B.isTrap(s.type); }
  run(x: number, z: number, dx: number, dz: number) { let n = 1; for (const k of [1, -1]) for (let i = 1; i < 14 && this.stands(x + dx * i * k, z + dz * i * k); i++) n++; return n; }
  /** Går porten på tvers av x (true) eller z (false)? */
  gateAlongX(x: number, z: number) {
    const h = (a: number, b: number) => (this.stands(x + a, z + b) ? 1 : 0), ew = h(1, 0) + h(-1, 0), ns = h(0, 1) + h(0, -1);
    return ew !== ns ? ew > ns : Math.abs(center(z)) >= Math.abs(center(x));
  }
  linked(x: number, z: number, k: number) {
    const [dx, dz] = CELL_DIRS[k], o = this.structAt(x + dx, z + dz);
    if (!o || B.isTrap(o.type)) return false;
    const has = (a: number, b: number) => this.stands(a, b);
    if (k >= 4) return o.type !== 'gate' && !has(x + dx, z) && !has(x, z + dz);
    if (o.type === 'gate' && this.gateAlongX(o.x, o.z) !== (dx !== 0)) return false;
    // Doble rader: bind bare sammen langs den lengste retningen, så flatene blir rette.
    const side = [1, -1].some(q => has(x + dz * q, z + dx * q) && has(x + dx + dz * q, z + dz + dx * q));
    if (!side) return true;
    const h = Math.max(this.run(x, z, 1, 0), this.run(x + dx, z + dz, 1, 0)), v = Math.max(this.run(x, z, 0, 1), this.run(x + dx, z + dz, 0, 1));
    return dx !== 0 ? h >= v : v > h;
  }
  /** Hvilke av de åtte retningene en mur strekker seg mot, som bit i samme rekkefølge som CELL_DIRS. */
  links(s: { x: number; z: number }): number {
    let m = 0, n = 0, last = 0;
    for (let k = 0; k < 8; k++) if (this.linked(s.x, s.z, k)) { m |= 1 << k; n++; last = k; }
    if (!n) return Math.abs(center(s.z)) >= Math.abs(center(s.x)) ? 0b11 : 0b1100;
    return n === 1 ? m | 1 << [1, 0, 3, 2, 7, 6, 5, 4][last] : m; // endestykker går helt ut
  }
  /** Avstand fra et punkt til selve veggen, ikke til ruten den står i. */
  wallPush(o: { x: number; z: number }, r: number, s: Struct) {
    const mx = center(s.x), mz = center(s.z), m = s.type === 'gate' ? (this.gateAlongX(s.x, s.z) ? 0b11 : 0b1100) : this.links(s);
    let hit = false;
    for (let k = 0; k < 8; k++) if (m & 1 << k) {
      const ex = CELL_DIRS[k][0], ez = CELL_DIRS[k][1], t = Math.max(0, Math.min(1, ((o.x - mx) * ex + (o.z - mz) * ez) / (ex * ex + ez * ez)));
      const dx = o.x - mx - ex * t, dz = o.z - mz - ez * t, d = Math.hypot(dx, dz), w = r + 0.2;
      if (d >= w) continue;
      hit = true; const nx = d > 1e-5 ? dx / d : -ez, nz = d > 1e-5 ? dz / d : ex; o.x += nx * (w - d); o.z += nz * (w - d);
    }
    return hit;
  }
  /** Er punktet inni noe massivt? Brukes av kameraet. */
  solidPoint(x: number, z: number): boolean {
    const s = this.structAt(toCell(x), toCell(z));
    return !!s && !B.isTrap(s.type) && (!B.isBarrier(s.type) || (!(s.type === 'gate' && s.open) && this.wallPush({ x, z }, 0.15, s)));
  }

  /** Tom streng betyr at ruten kan bygges på. */
  whyNot(type: B.StructType, x: number, z: number, moving = false): string {
    if (this.phase !== 'build' && this.phase !== 'wave') return 'Spillet er over';
    if (!moving && !this.unlocked(type)) return 'Må låses opp i teknologitreet';
    if (!inBuildArea(x, z)) return 'Utenfor byggeområdet';
    if (isCore(x, z) || this.grid.blocked(x, z) || this.cells.has(idx(x, z))) return 'Opptatt';
    const lim = B.STRUCTS[type].limit; if (lim && !moving && [...this.structs.values()].filter(s => s.type === type).length >= lim) return `Du kan bare ha ${lim}`;
    if (!B.isTrap(type)) for (const e of this.enemies.values()) if (!e.under && !B.ENEMIES[e.type].fly && edgeDistance(e.x, e.z, x, z) < B.ENEMIES[e.type].r) return 'Fiende i veien';
    if (!B.isTrap(type)) for (const p of this.players.values()) if (!p.dead && edgeDistance(p.x, p.z, x, z) < B.PLAYER_R) return 'Du står i veien';
    if (!moving && this.scrap < B.STRUCTS[type].cost) return 'For lite skrap';
    return '';
  }

  /** Alle handlinger fra spillere. Returnerer feilmelding, eller tom streng når det gikk. */
  request(pid: number, action: string, a: any = {}): string {
    const p = this.players.get(pid);
    if (!p) return 'Ukjent spiller';
    if (action === 'start') {
      if (this.phase !== 'build') return 'Bølgen er i gang';
      this.startWave(); return '';
    }
    if (action === 'perk') {
      if (!p.points || !p.choices.includes(a.key)) return 'Ingen valg';
      p.perks[a.key as B.PerkKey] = this.perk(p, a.key) + 1;
      if (a.key === 'hp') p.hp += 25;
      p.points--; p.choices = []; this.rollPerks(p);
      this.emit('perk', { pid, key: a.key });
      return '';
    }
    if (action === 'tech') {
      const why = this.techWhy(p, a.id); if (why) return why;
      const t = techById.get(a.id)!, before = this.coreMax(), hp = [...this.structs.values()].map(s => this.structHp(s));
      p.tp -= t.cost; p.tech[t.id] = this.rank(p, t.id) + 1; this.coreHp += this.coreMax() - before;
      [...this.structs.values()].forEach((s, i) => { s.hp *= this.structHp(s) / hp[i]; });
      if (t.gun) { const free = p.slots.indexOf(null); if (free >= 0) p.slots[free] = t.gun; }
      this.emit('tech', { pid, id: t.id });
      return '';
    }
    if (action === 'respec') { // alle poeng tilbake, så man kan prøve noe annet
      if (this.phase !== 'build') return 'Vent til bølgen er slått';
      const hp = [...this.structs.values()].map(s => s.hp / this.structHp(s));
      p.tp += TECH.reduce((n, t) => n + (p.tech[t.id] ?? 0) * t.cost, 0); p.tech = p.tech.sun ? { sun: 1 } : {}; if (p.held) this.stow(p);
      p.slots = p.slots.map((_, i) => (i ? null : 'rifle')); p.slot = 0; p.reload = 0; this.coreHp = Math.min(this.coreHp, this.coreMax());
      [...this.structs.values()].forEach((s, i) => { s.hp = hp[i] * this.structHp(s); });
      this.emit('equip', { pid }); return '';
    }
    if (action === 'forge') {
      if (!this.atForge(p)) return 'Gå bort til smia';
      if (a.gear ? !(a.gear in GEAR) : !(a.gun in GUNS && a.mod in MODS && this.owns(p, a.gun))) return 'Ukjent';
      const why = this.forgeWhy(p, a); if (why) return why;
      if (a.gear) { const g = a.gear as GearId, n = this.gear(p, g); p.bones -= GEAR[g].cost[n]; p.gear[g] = n + 1; if (g === 'belt') p.slots.push(null); }
      else { const m = p.forge[a.gun as GunId] ??= noMods(), k = a.mod as ModKey, full = this.clip(p) >= this.clipMax(p); p.bones -= MODS[k].cost[m[k]]; m[k]++; if (full) delete p.mags[a.gun as GunId]; }
      this.emit('forged', { pid, gear: a.gear, gun: a.gun, mod: a.mod }); return '';
    }
    if (action === 'equip') { // legg et våpen i en plass
      if (!(a.gun in GUNS) || !this.owns(p, a.gun)) return 'Ikke låst opp';
      if (!(a.slot >= 0 && a.slot < p.slots.length)) return 'Ukjent plass';
      const old = p.slots.indexOf(a.gun); if (old >= 0) p.slots[old] = p.slots[a.slot];
      p.slots[a.slot] = a.gun; if (!p.slots[p.slot]) p.slot = a.slot; p.reload = 0;
      this.emit('equip', { pid });
      return '';
    }
    const more = W.act(this, p, action, a); if (more !== null) return more;
    if (p.dead > 0) return 'Du er nede';
    if (action === 'slot') {
      if (!p.slots[a.slot]) return 'Tom våpenplass';
      if (p.held) { this.stow(p); p.cd = 0.25; }
      if (a.slot !== p.slot) { p.slot = a.slot; p.reload = 0; p.cd = 0.25; this.emit('equip', { pid }); }
      return '';
    }
    const near = (x: number, z: number) => edgeDistance(p.x, p.z, x, z) <= B.REACH;
    const s = a.id ? this.structs.get(a.id) : undefined;
    switch (action) {
      case 'place': {
        if (!(a.type in B.STRUCTS)) return 'Ukjent bygg';
        const why = this.whyNot(a.type, a.x, a.z);
        if (why) return why;
        this.scrap -= B.STRUCTS[a.type as B.StructType].cost;
        const n = this.addStruct(a.type, a.x, a.z, pid);
        W.remember(this, { kind: 'place', id: n.id, cost: B.STRUCTS[n.type].cost }); this.spotAt = null;
        this.emit('placed', { id: n.id });
        return '';
      }
      case 'upgrade': {
        if (!s) return 'Ingenting her';
        if (s.lvl >= B.MAX_LEVEL) return 'Høyeste nivå';
        const cost = this.upgradeCost(s);
        if (this.scrap < cost) return 'For lite skrap';
        const share = s.hp / this.structHp(s);
        W.remember(this, { kind: 'upgrade', id: s.id, cost }); this.scrap -= cost; s.lvl++; s.hp = this.structHp(s) * share;
        for (const q of this.players.values()) if (q.held?.src === s.id) q.held.lvl = s.lvl;
        this.emit('upgraded', { id: s.id });
        return '';
      }
      case 'sell': {
        if (!s) return 'Ingenting her';
        if (B.isGun(s.type) && !s.gun) return 'Sett våpenet tilbake først';
        W.remember(this, { kind: 'sell', s: { ...s }, cost: this.sellValue(s) }); this.scrap += this.sellValue(s);
        this.removeStruct(s, false);
        return '';
      }
      case 'detach': {
        if (!s || !B.isGun(s.type)) return 'Ikke et tårn';
        if (!near(s.x, s.z)) return 'For langt unna';
        if (!s.gun) return 'Tårnet er tomt';
        if (p.held) this.stow(p);
        const max = Math.round(B.WEAPONS[s.type].ammo! * (1 + 0.3 * this.perk(p, 'ammo') + 0.25 * this.gear(p, 'gloves')));
        p.held = { type: s.type, ammo: max, max, lvl: s.lvl, src: s.id };
        s.gun = false; p.reload = 0; p.cd = 0.4;
        this.emit('detach', { pid, id: s.id });
        return '';
      }
      case 'toggle': {
        if (!s || s.type !== 'gate') return 'Ikke en port';
        if (!near(s.x, s.z)) return 'For langt unna';
        if (s.open) {
          for (const e of this.enemies.values()) if (!e.under && !B.ENEMIES[e.type].fly && edgeDistance(e.x, e.z, s.x, s.z) < B.ENEMIES[e.type].r) return 'En fiende står i porten';
          for (const q of this.players.values()) if (!q.dead && toCell(q.x) === s.x && toCell(q.z) === s.z) return 'Du står i porten';
        }
        s.open = !s.open; s.look = 0; this.dirty = true;
        this.emit('gate', { id: s.id, open: s.open });
        return '';
      }
      case 'attach': {
        if (!s || !p.held) return 'Ingenting å sette på';
        if (!near(s.x, s.z)) return 'For langt unna';
        if (s.gun || s.type !== p.held.type) return 'Passer ikke her';
        s.gun = true; s.cd = B.REARM_TIME; p.held = null; p.cd = 0.3;
        this.emit('attach', { pid, id: s.id });
        return '';
      }
      case 'drop':
        if (!p.held) return 'Ingenting å slippe';
        this.dropGun(p);
        return '';
      case 'pickup': {
        const it = this.items.get(a.id);
        if (!it) return 'Ingenting her';
        if (Math.hypot(it.x - p.x, it.z - p.z) > B.REACH) return 'For langt unna';
        if (p.held) this.dropGun(p);
        p.held = it.gun; this.items.delete(it.id);
        this.emit('pickup', { pid });
        return '';
      }
      case 'reload':
        if (p.held || p.reload > 0 || this.clip(p) >= this.clipMax(p)) return 'Trengs ikke';
        p.reload = this.weapon(p).reload!;
        this.emit('reload', { pid });
        return '';
    }
    return 'Ukjent handling';
  }

  /** Bytter du våpen, går det gamle hjem til tårnet sitt. Finnes ikke tårnet, legges det på bakken. */
  stow(p: Player) {
    const s = this.structs.get(p.held!.src);
    if (!s || s.gun) return this.dropGun(p);
    s.gun = true; s.cd = B.REARM_TIME; p.held = null; this.emit('attach', { pid: p.id, id: s.id });
  }
  dropGun(p: Player) {
    if (!p.held) return;
    const it: Item = { id: this.nextId++, gun: p.held, x: p.x, z: p.z };
    p.held = null;
    this.items.set(it.id, it);
    this.emit('drop', { pid: p.id, id: it.id });
  }
  addStruct(type: B.StructType, x: number, z: number, owner: number): Struct {
    const s: Struct = { id: this.nextId++, type, owner, x, z, hp: this.structHp({ type, lvl: 1 }), lvl: 1, gun: B.isGun(type), cd: 0.5,
      yaw: Math.atan2(center(x), center(z)), pitch: 0, target: 0, look: 0, open: false, spec: 0 };
    this.structs.set(s.id, s); this.cells.set(idx(x, z), s.id); this.dirty = true;
    return s;
  }
  relocate(s: Struct, x: number, z: number) { this.cells.delete(idx(s.x, s.z)); s.x = x; s.z = z; this.cells.set(idx(x, z), s.id); this.dirty = true; this.spotAt = null; }
  restore(s: Struct) { this.structs.set(s.id, s); this.cells.set(idx(s.x, s.z), s.id); this.dirty = true; }
  hurtStruct(s: Struct, dmg: number) { s.hp -= dmg * this.shelter(center(s.x), center(s.z)); this.emit('structhit', { id: s.id }); if (s.hp <= 0) this.removeStruct(s, true); }
  hurtCore(dmg: number) { dmg *= this.shelter(0, 0); this.coreHp = Math.max(0, this.coreHp - dmg); this.coreClean = false; W.failQuest(this, 'core'); this.emit('corehit', { dmg });
    if (this.team('pulse') && this.time >= this.pulseAt && this.coreHp > 0) { this.pulseAt = this.time + 8; this.blast(0, 0.4, 0, 55 * B.waveHp(this.wave), 9, 0, 'pulse'); }
  }
  pulseAt = 0;
  /** Hvor mye av skaden som slipper gjennom kuppelen. */
  shelter(x: number, z: number) { return this.dome && Math.hypot(this.dome.x - x, this.dome.z - z) < X.SHIELD.r ? X.SHIELD.keep : 1; }
  around(o: { x: number; z: number }) { const cx = toCell(o.x), cz = toCell(o.z), l: Struct[] = []; for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) { const s = this.structAt(x, z); if (s) l.push(s); } return l; }
  removeStruct(s: Struct, destroyed: boolean) {
    if (destroyed && B.isBarrier(s.type) && this.team('rubble')) { let paid = B.STRUCTS[s.type].cost; for (let l = 1; l < s.lvl; l++) paid += B.STRUCTS[s.type].cost * B.UPGRADE_COST[l]; this.scrap += Math.round(paid / 2); }
    this.structs.delete(s.id); this.cells.delete(idx(s.x, s.z)); this.dirty = true;
    this.emit(destroyed ? 'destroyed' : 'sold', { id: s.id, type: s.type, x: center(s.x), z: center(s.z) });
  }

  startWave() {
    this.phase = 'wave'; this.waveTime = 0; this.queue = [];
    for (const g of this.nextWave()) for (let i = 0; i < g.n; i++) this.queue.push({ at: g.at + i * g.gap, type: g.type, lane: g.lane });
    W.waveBegins(this); this.queue.sort((a, b) => a.at - b.at);
    this.emit('wave', { n: this.wave + 1 });
  }
  spawn(type: B.EnemyType, lane: number): Enemy {
    const l = this.grid.lanes[lane][0], d = B.ENEMIES[type], elite = this.phase === 'wave' && this.wave > 3 && this.rand() < this.info.elite * (d.boss ? 3 : 1), j = () => (this.rand() - 0.5) * 5;
    const max = d.hp * B.waveHp(this.stage === BONUS ? this.wave * 2.5 : this.wave, B.DIFFICULTY[this.diff].late) * this.info.hp * (elite ? B.ELITE_HP : 1) * B.DIFFICULTY[this.diff].hp;
    const e: Enemy = { id: this.nextId++, type, x: l.x * B.CELL + j(), z: l.z * B.CELL + j(), yaw: Math.atan2(-l.x, -l.z), hp: max, max,
      cd: 0.5, windup: 0, hit: null, moving: true, burn: 0, burnBy: 0, burnD: 0, slow: 0, cold: 0, off: (this.rand() - 0.5) * 1.1, y: d.fly ?? 0, under: !!d.dig, roost: 0, elite: elite && type !== 'gold', stun: 0, stunCd: 0, mark: 0, brave: 0, ward: 0, age: 0, stage: 0, burnHow: '' };
    this.enemies.set(e.id, e);
    this.emit('spawn', { id: e.id, type });
    return e;
  }

  tick(dt: number) {
    this.time += dt;
    if (this.dirty) { this.grid.rebuild([...this.structs.values()]
      .filter(s => !B.isTrap(s.type) && !(s.type === 'gate' && s.open)).map(s => idx(s.x, s.z))); this.banners = [...this.structs.values()].filter(s => s.type === 'banner'); this.lamps = [...this.structs.values()].filter(s => s.type === 'light'); this.dirty = false; }
    for (const p of this.players.values()) this.tickPlayer(p, dt);
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (this.phase === 'wave') {
      this.waveTime += dt;
      while (this.queue.length && this.queue[0].at <= this.waveTime) { const q = this.queue.shift()!; this.spawn(q.type, q.lane); }
    }
    W.tick(this, dt); if (this.team('gatekeep')) W.gates(this);
    this.separate();
    for (const e of this.enemies.values()) this.tickEnemy(e, dt);
    for (const s of this.structs.values()) if (s.gun) this.tickTurret(s, dt); else if (!B.isGun(s.type)) this.tickBuilt(s, dt);
    for (const s of this.shells.values()) this.tickShell(s, dt);
    if (this.team('autorep')) for (const s of this.structs.values()) { const m = this.structHp(s); if (s.hp < m) s.hp = Math.min(m, s.hp + m * 0.006 * this.team('autorep') * dt); }
    if (this.coreHp <= 0) { this.phase = 'lost'; this.emit('lost'); return; }
    if (this.phase === 'wave' && !this.queue.length && !this.enemies.size) this.endWave();
  }

  endWave() {
    W.waveEnds(this); this.wave++;
    // Poeng får man bare første gang en bølge slås, så det lønner seg å gå videre.
    const first = this.wave > this.best[this.stage], tp = !first ? 0 : this.wave > this.waves.length ? 1 : this.info.tp, was = STAGES.map((_, i) => this.open(i)); this.best[this.stage] = Math.max(this.best[this.stage], this.wave);
    const bonus = Math.round(B.waveBonus(this.wave) * B.DIFFICULTY[this.diff].scrap * (1 + 0.12 * this.team('wavepay')));
    let made = 0;
    for (const s of this.structs.values()) { if (s.type === 'scrapper') made += Math.round(B.STRUCTS.scrapper.dmg! * s.lvl); if (s.type === 'mine') s.open = false; if (B.isTrap(s.type)) s.look = 0; }
    this.scrap += bonus + made;
    this.coreHp = Math.min(this.coreMax(), this.coreHp + 200);
    for (const p of this.players.values()) p.tp += tp;
    // Våpen som ligger igjen settes tilbake på tårnet sitt.
    for (const it of [...this.items.values()]) {
      const s = this.structs.get(it.gun.src);
      if (s && !s.gun) { s.gun = true; this.emit('attach', { pid: 0, id: s.id }); }
      this.items.delete(it.id);
    }
    this.shells.clear();
    for (const p of this.players.values()) { if (p.dead > 0) this.respawn(p); p.hp = this.maxHp(p); p.mags = {}; p.reload = 0; }
    if (this.stage === BONUS && this.wave >= this.waves.length) for (const p of this.players.values()) if (!this.has(p, 'sun')) { p.tech.sun = 1; const free = p.slots.indexOf(null); if (free >= 0) p.slots[free] = 'sun'; }
    this.phase = this.wave >= this.waves.length && !this.endless ? 'won' : 'build'; this.spotAt = null; W.rest(this);
    this.emit(this.phase === 'won' ? 'won' : 'cleared', { n: this.wave, bonus: bonus + made, tp, opened: STAGES.findIndex((_, i) => !was[i] && this.open(i)) });
  }

  /** Portaldeler plukkes opp ved å gå bort til dem. */
  findParts(p: Player) {
    this.grid.parts.forEach((o, i) => { const id = this.stage * 10 + i; if (this.stage === BONUS || this.parts.includes(id) || Math.hypot(o.x - p.x, o.z - p.z) > 1.8) return; this.parts.push(id); for (const q of this.players.values()) q.bones += PART_BONES; this.emit('part', { pid: p.id, x: o.x, z: o.z, n: this.parts.length }); });
  }
  // ---------- Spiller ----------
  speed(p: Player) {
    const k = (1 + 0.07 * this.perk(p, 'speed')) * (1 + 0.06 * this.gear(p, 'boots'));
    if (p.held) return (p.input.sprint && !p.input.fire ? B.HEAVY_SPRINT : B.HEAVY) * k * (1 + 0.2 * this.perk(p, 'carry'));
    return k * (p.input.sprint && !p.input.fire && p.reload <= 0 ? B.SPRINT : B.WALK);
  }
  respawn(p: Player) {
    p.dead = 0; p.hp = this.maxHp(p); p.y = 0; p.vy = 0; p.hurt = 99; p.reload = 0; p.mags = {};
    let best = 1e9;
    for (let x = -6; x <= 5; x++) for (let z = -6; z <= 5; z++) {
      if (isCore(x, z) || this.grid.blocked(x, z) || this.cells.has(idx(x, z))) continue;
      const d = Math.hypot(center(x) - 1, center(z) + 8);
      if (d < best) { best = d; p.x = center(x); p.z = center(z); }
    }
    this.emit('respawn', { pid: p.id });
  }
  walkable(x: number, z: number) {
    if (isCore(x, z) || this.grid.blocked(x, z)) return false;
    const s = this.structAt(x, z);
    return !s || B.isBarrier(s.type) || B.isTrap(s.type); // murer og porter har sin egen, tynne form
  }
  pushOut(o: { x: number; z: number }, r: number, free: (x: number, z: number) => boolean) {
    const cx = toCell(o.x), cz = toCell(o.z);
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) {
      if (free(x, z)) continue;
      const mx = center(x), mz = center(z), h = B.CELL / 2;
      const nx = Math.max(mx - h, Math.min(o.x, mx + h)), nz = Math.max(mz - h, Math.min(o.z, mz + h));
      const dx = o.x - nx, dz = o.z - nz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-5) { o.x = nx + dx / d * r; o.z = nz + dz / d * r; }
      else if (Math.abs(o.x - mx) > Math.abs(o.z - mz)) o.x = mx + Math.sign(o.x - mx || 1) * (h + r);
      else o.z = mz + Math.sign(o.z - mz || 1) * (h + r);
    }
  }
  tickPlayer(p: Player, dt: number) {
    if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) this.respawn(p); return; }
    const i = p.input;
    const len = Math.hypot(i.mx, i.mz), sp = this.speed(p) / Math.max(1, len);
    if (p.roll > 0) { p.x += p.rollX * X.ROLL.speed * dt; p.z += p.rollZ * X.ROLL.speed * dt; p.roll -= dt; }
    else { p.x += i.mx * sp * dt; p.z += i.mz * sp * dt; }
    this.pushOut(p, B.PLAYER_R, (x, z) => this.walkable(x, z));
    const px = toCell(p.x), pz = toCell(p.z);
    for (let x = px - 1; x <= px + 1; x++) for (let z = pz - 1; z <= pz + 1; z++) { const s = this.structAt(x, z); if (s && B.isBarrier(s.type) && !s.open) this.wallPush(p, B.PLAYER_R, s); }
    if (i.jump && p.y <= 0 && p.roll <= 0) { p.vy = p.held ? B.JUMP * 0.7 : B.JUMP; this.emit('jump', { pid: p.id }); }
    p.vy -= B.GRAVITY * dt; p.y += p.vy * dt;
    if (p.y <= 0) { p.y = 0; p.vy = 0; }
    this.findParts(p); p.hurt += dt;
    if (p.hurt > 5) p.hp = Math.min(this.maxHp(p), p.hp + 14 * (1 + 0.4 * this.perk(p, 'regen')) * (1 + 0.5 * this.gear(p, 'kit')) * dt);
    p.cd -= dt;
    if (!i.fire && p.reload <= 0 && Math.floor(this.time * 3) !== Math.floor((this.time - dt) * 3) && this.knack(p, 'energi') && this.clip(p) < this.clipMax(p)) p.mags[this.gunId(p)] = Math.min(this.clipMax(p), this.clip(p) + Math.ceil(this.clipMax(p) * 0.05));
    if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) p.mags[this.gunId(p)] = this.clipMax(p); }
    if (p.roll > 0) return;
    // Er magasinet tomt og noe er helt inntil deg, slår du i stedet.
    if (i.fire && p.meleeCd <= 0 && (p.held ? !p.held.ammo : p.reload > 0 || this.clip(p) <= 0) && [...this.enemies.values()].some(e => !e.under && e.y < 2 && Math.hypot(e.x - p.x, e.z - p.z) < 2.2 + B.ENEMIES[e.type].r)) { W.melee(this, p); if (!p.held && p.reload <= 0) this.request(p.id, 'reload'); return; }
    if (i.repair) this.repair(p, i.repair, dt);
    else if (i.fire && p.cd <= 0) this.fire(p);
  }
  repair(p: Player, id: number, dt: number) {
    const s = this.structs.get(id);
    if (!s || edgeDistance(p.x, p.z, s.x, s.z) > B.REACH) return;
    const want = Math.min(this.structHp(s) - s.hp, B.REPAIR_RATE * (1 + 0.4 * this.perk(p, 'repair')) * dt, this.scrap * this.perScrap());
    if (want <= 0) return;
    s.hp += want; this.scrap = Math.max(0, this.scrap - want / this.perScrap());
    this.emit('repair', { pid: p.id, id });
  }
  /** Skade per kule med alt spilleren har av bonuser. */
  gunDamage(p: Player) { return this.weapon(p).dmg * (p.held ? B.LEVEL_DMG[p.held.lvl - 1] * (1 + 0.15 * this.gear(p, 'gloves')) : 1) * (1 + 0.12 * this.perk(p, 'dmg')) * (1 + B.LEVEL_UP_DMG * Math.min(30, p.level - 1)) * (1 + 0.03 * this.rank(p, 'mown')) * (p.held ? 1 : 1 + 0.05 * this.rank(p, FAMILY[this.gunId(p)] + 'dmg')) * (this.boon('oil') ? 1.25 : 1); }
  /** Har spilleren egenskapen til våpenet i hånden? */
  knack(p: Player, family: string) { return !p.held && FAMILY[this.gunId(p)] === family && this.has(p, family + 'evne'); }
  boon(k: X.OfferId) { return this.boons.includes(k); }
  /** Hvor mye liv ett skrap reparerer. */
  perScrap() { return B.REPAIR_HP_PER_SCRAP / (1 - 0.2 * this.team('mender')); }
  heldVolley(p: Player) { return p.held && p.held.lvl >= B.MAX_LEVEL ? (this.team('tvolley') ? B.VOLLEY_TECH : B.VOLLEY) : 1; }
  fire(p: Player) {
    const w = this.weapon(p), type: string = p.held?.type ?? this.gunId(p), i = p.input;
    if (!p.held) {
      if (p.reload > 0) return;
      const left = this.clip(p);
      if (left <= 0) { this.request(p.id, 'reload'); return; }
      if (!this.knack(p, 'auto') || this.rand() >= 0.2) p.mags[this.gunId(p)] = left - 1;
    } else {
      if (p.held.ammo <= 0) { p.cd = 0.4; this.emit('empty', { pid: p.id }); return; }
      p.held.ammo--;
    }
    p.cd = 1 / w.rate / (this.cry > 0 ? 1.2 : 1); this.how = p.held ? 'heavy' : 'gun';
    const top = this.heldVolley(p);
    const base = this.gunDamage(p), weak = (1 + 0.25 * this.perk(p, 'crit')) * (w.crit ?? 1);
    const ends: number[][] = []; let any = false;
    const n = (w.pellets ?? 1) * top, spread = Math.max(w.spread ?? 0, top > 1 ? 0.045 : 0), len = Math.hypot(i.dx, i.dz) || 1;
    for (let k = 0; k < n; k++) {
      // Første skudd av flere går alltid rett dit du sikter.
      const a = n > 1 && !k ? 0 : (this.rand() + this.rand() - 1) * spread, b = n > 1 && !k ? 0 : (this.rand() + this.rand() - 1) * spread * 0.7;
      const side = w.pellets || top > 1 ? a : (this.rand() - 0.5) * spread;
      let dx = i.dx + i.dz / len * side, dy = i.dy + b, dz = i.dz - i.dx / len * side; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      const dmg = base * (top > 1 && k ? B.VOLLEY_DMG : 1), hits: Enemy[] = []; let left = w.pierce ?? 1, end = w.range + 6;
      while (left-- > 0) {
        const hit = this.ray(i.ox, i.oy, i.oz, dx, dy, dz, w.range + 6, i.assist, hits); end = hit.d;
        if (w.kind !== 'hit' || !hit.e) { any ||= !!hit.e; break; }
        any = true; hits.push(hit.e);
        const m = hit.m > 1.2 ? hit.m * weak : hit.m;
        if (w.burn) this.ignite(hit.e, p.id); if (hit.m > 1.2 && this.knack(p, 'presisjon')) { hit.e.mark = 5; this.emit('mark', { id: hit.e.id }); }
        if (w.chain) this.chain(hit.e, dmg * 0.7, w.chain, p.id);
        this.damage(hit.e, dmg * m, p.id, hit.m > 1.2, i.ox + dx * hit.d, i.oy + dy * hit.d, i.oz + dz * hit.d);
        if (hit.d < 11 && this.knack(p, 'hagle') && this.enemies.has(hit.e.id) && B.ENEMIES[hit.e.type].r < 1) W.stun(this, hit.e, 0.45);
      }
      const tx = i.ox + dx * end, ty = i.oy + dy * end, tz = i.oz + dz * end; ends.push([tx, ty, tz]);
      if (w.kind === 'cone') { if (!k) this.cone(p.x, p.z, Math.atan2(tx - p.x, tz - p.z), w.range, dmg * (top > 1 ? 1.8 : 1), p.id, !!w.burn, w.slow ?? 0); }
      else if (w.kind === 'shell') this.shell(p.x, p.y + 1.3, p.z, tx, ty, tz, dmg, w.splash!, p.id, w.speed ?? 42, type);
    }
    this.how = ''; this.emit('shot', { pid: p.id, gun: type, ends, hit: any });
  }
  /** Lyn som hopper videre til de nærmeste. */
  chain(from: Enemy, dmg: number, n: number, by: number) {
    const seen = new Set([from.id]); let at = from; const path = [[from.x, 1.2, from.z]];
    while (n-- > 0) {
      let next: Enemy | undefined, best = 7;
      for (const e of this.enemies.values()) { const d = Math.hypot(e.x - at.x, e.z - at.z) - B.ENEMIES[e.type].r; if (!seen.has(e.id) && !e.under && d < best) { best = d; next = e; } }
      if (!next) break;
      seen.add(next.id); at = next; path.push([at.x, 1.2, at.z]); const cold = at.slow > 0; if (cold) W.combo(this, 'Lyn i frosten', at.x, at.z); this.damage(at, dmg * (cold ? 1.5 : 1), by, false, at.x, 1.2, at.z);
    }
    if (path.length > 1) this.emit('zap', { path });
  }
  /** Stråle mot fiender og bakken. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, assist = 0, skip: Enemy[] = []): { d: number; e: Enemy | null; m: number } {
    let d = dy < -1e-4 ? Math.min(max, -oy / dy) : max, best: Enemy | null = null, m = 1;
    for (const e of this.enemies.values()) {
      if (e.under || (skip.length && skip.includes(e))) continue;
      const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
      for (const part of B.ENEMIES[e.type].parts) {
        const lx = e.x + s * part.f - ox, ly = part.y + e.y - oy, lz = e.z + c * part.f - oz;
        const b = lx * dx + ly * dy + lz * dz, r = part.r + assist, q = lx * lx + ly * ly + lz * lz - b * b;
        if (b < 0 || q > r * r) continue;
        const t = b - Math.sqrt(r * r - q);
        if (t > 0 && t < d) { d = t; best = e; m = part.m; }
      }
    }
    return { d, e: best, m };
  }

  // ---------- Skade ----------
  /** Tårn og feller har nummer 0 som eier. */
  damage(e: Enemy, amount: number, by: number, crit = false, x = e.x, y = e.y + 1.2, z = e.z, heat = false) {
    if (!this.enemies.has(e.id)) return;
    if (B.ENEMIES[e.type].armor && amount < 30 && !heat) amount *= 0.5;
    const pl = by ? this.players.get(by) : undefined;
    if (e.brave > 0) amount *= 0.8; if (e.ward > 0) amount *= 0.25; if (e.slow > 0) amount *= 1 + 0.06 * this.team('iceshatter');
    if (!by) { if (e.mark > 0) amount *= 1.2; if (e.elite || B.ENEMIES[e.type].boss) amount *= 1 + 0.08 * this.team('tboss'); if (this.boon('ammo')) amount *= 1.2; }
    if (!by) for (const l of this.lamps) if (Math.hypot(center(l.x) - e.x, center(l.z) - e.z) < this.range(l)) { amount *= 1.06 + 0.04 * l.lvl; break; }
    if (pl) { if ((pl.stats.kills[e.type] ?? 0) >= X.BOOK_BONUS) amount *= X.BOOK_DMG; if (crit) { pl.stats.weak++; W.quest(this, 'weak'); } }
    e.hp -= amount; if (amount > e.max * 0.3 && e.hp > 0 && B.ENEMIES[e.type].r < 1) W.stun(this, e, 0.35);
    this.emit('hurt', { id: e.id, amount, crit, x, y, z, by, armor: !!B.ENEMIES[e.type].armor && !heat });
    if (e.hp > 0) return;
    this.enemies.delete(e.id);
    const d = B.ENEMIES[e.type], p = this.players.get(by);
    this.scrap += d.scrap * (e.elite ? 2.5 : 1) * (1 + 0.06 * this.team('salvage') + 0.03 * this.team('mscrap')) * B.DIFFICULTY[this.diff].scrap;
    if (p) p.kills++; W.onKill(this, e, by);
    for (const q of this.players.values()) { this.gainXp(q, d.xp * (1 + 0.1 * this.rank(q, 'learn'))); q.bones += B.BONES[e.type] * (e.elite ? 4 : 1) * (this.stage === BONUS ? 2 : this.stage ? 0.6 : 1) * (1 + 0.1 * this.rank(q, 'bones') + 0.03 * this.rank(q, 'mscrap')); }
    this.emit('killed', { id: e.id, type: e.type, elite: e.elite, x: e.x, y: e.y, z: e.z, yaw: e.yaw, by });
  }
  gainXp(p: Player, xp: number) {
    p.xp += xp;
    while (p.xp >= B.xpNeeded(p.level)) {
      p.xp -= B.xpNeeded(p.level); p.level++; p.points++; p.tp++; p.hp = Math.min(this.maxHp(p), p.hp + 30);
      this.emit('level', { pid: p.id, level: p.level });
    }
    this.rollPerks(p);
  }
  rollPerks(p: Player) {
    if (!p.points || p.choices.length) return;
    const pool = (Object.keys(B.PERKS) as B.PerkKey[]).filter(k => this.perk(p, k) < B.PERK_MAX);
    while (p.choices.length < 3 && pool.length) p.choices.push(pool.splice(Math.floor(this.rand() * pool.length), 1)[0]);
    if (!p.choices.length) p.points = 0;
  }
  ignite(e: Enemy, by: number, d = 7) { e.burn = 2.5; e.burnBy = by; e.burnHow = by ? this.how : ''; e.burnD = Math.max(e.burnD, d * (by ? 1 : 1 + 0.3 * this.team('flameburn'))); }
  chill(e: Enemy, time: number, cold = 0) { e.slow = Math.max(e.slow, time * (1 + 0.3 * cold)); e.cold = Math.max(e.cold, cold); }
  pace(e: Enemy) { return (e.slow > 0 ? 0.45 - 0.07 * e.cold : 1) * (e.brave > 0 ? 1.25 : 1) * (e.stage > 1 ? 1.45 : 1); }
  cone(x: number, z: number, yaw: number, range: number, dmg: number, by: number, burn: boolean, slow = 0, wide = 0.3, freeze = false) {
    if (burn) W.heat(this, x + Math.sin(yaw) * range * 0.6, z + Math.cos(yaw) * range * 0.6, range * 0.3);
    for (const e of [...this.enemies.values()]) {
      const d = Math.hypot(e.x - x, e.z - z), r = B.ENEMIES[e.type].r;
      if (e.under || d > range + r || (d > r + 0.8 && angleDiff(yaw, Math.atan2(e.x - x, e.z - z)) > wide + r / d)) continue;
      if (burn) this.ignite(e, by);
      if (slow) this.chill(e, slow, by ? 0 : this.team('icecold')); if (freeze && this.rand() < 0.12) W.stun(this, e, 1.3);
      this.damage(e, dmg, by, false, e.x, e.y + 1.2, e.z, true);
    }
  }
  shell(x: number, y: number, z: number, tx: number, ty: number, tz: number, dmg: number, splash: number, owner: number, v = 42, look = 'cannon') {
    const d = Math.hypot(tx - x, ty - y, tz - z) || 1;
    const s: Shell = { id: this.nextId++, x, y, z, vx: (tx - x) / d * v, vy: (ty - y) / d * v, vz: (tz - z) / d * v, dmg, splash, owner, life: Math.max(0.03, d / v), look };
    this.shells.set(s.id, s);
  }
  tickShell(s: Shell, dt: number) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.life -= dt;
    let boom = s.life <= 0 || s.y <= 0;
    if (!boom) for (const e of this.enemies.values()) if (!e.under && s.y > e.y - 1 && s.y < e.y + B.ENEMIES[e.type].height && Math.hypot(e.x - s.x, e.z - s.z) < B.ENEMIES[e.type].r) { boom = true; break; }
    if (!boom) return;
    this.shells.delete(s.id);
    this.blast(s.x, Math.max(0.2, s.y), s.z, s.dmg, s.splash, s.owner, s.look);
  }

  // ---------- Tårn ----------
  /** Skade per skudd, med treet og flagg i nærheten. */
  towerDamage(s: Struct) {
    let flag = 0; for (const b of this.banners) if (Math.hypot(b.x - s.x, b.z - s.z) * B.CELL <= B.STRUCTS.banner.range!) flag = Math.max(flag, B.bannerBonus(b.lvl));
    return B.STRUCTS[s.type].dmg! * B.LEVEL_DMG[s.lvl - 1] * (1 + 0.05 * this.team('tdmg')) * (1 + 0.03 * this.team('mtower')) * (1 + flag) * (this.spec(s)?.dmg ?? 1) * (s.type === 'volt' && this.skyNow() === 'uvær' ? X.STORM_VOLT : 1);
  }
  /** Feller, strømgjerder og støttebygg. */
  tickBuilt(s: Struct, dt: number) {
    const d = B.STRUCTS[s.type], x = center(s.x), z = center(s.z), pow = B.LEVEL_DMG[s.lvl - 1] * (B.isTrap(s.type) ? 1 + 0.16 * this.team('trapdmg') : 1);
    s.cd -= dt;
    if (s.type === 'med') {
      for (const p of this.players.values()) if (!p.dead && Math.hypot(p.x - x, p.z - z) < d.range!) p.hp = Math.min(this.maxHp(p), p.hp + d.dmg! * pow * dt);
      if (s.cd > 0) return; s.cd = 0.5;
      for (const o of this.structs.values()) if (Math.hypot(o.x - s.x, o.z - s.z) * B.CELL < d.range!) o.hp = Math.min(this.structHp(o), o.hp + 1.5 * pow);
      return;
    }
    if (s.type === 'catapult') { W.tickCatapult(this, s); return; }
    if (s.type !== 'fence' && !B.isTrap(s.type)) return;
    const wear = (n: number) => { s.hp -= n / (1 + 0.25 * this.team('trapdmg')); if (s.hp <= 0) this.removeStruct(s, true); };
    if (s.type === 'fence') {
      if (s.cd > 0) return;
      const hit = [...this.enemies.values()].filter(e => !e.under && e.y < 1 && Math.hypot(e.x - x, e.z - z) < d.range! + B.ENEMIES[e.type].r).slice(0, 3); if (!hit.length) return;
      s.cd = 1 / d.rate!; this.emit('zap', { path: hit.flatMap(e => [[x, 1.2, z], [e.x, 1.1, e.z]]), fence: true });
      for (const e of hit) { this.chill(e, 0.7); this.damage(e, d.dmg! * pow, 0, false, e.x, 1.2, e.z, true); }
      return;
    }
    if (s.type === 'mine' && s.open) return;
    if (s.look > 0) { s.look -= dt; if (s.type === 'tar' && s.look < 4.2 && s.look + dt >= 4.2) for (const o of this.structs.values()) if (o !== s && Math.abs(o.x - s.x) <= 1 && Math.abs(o.z - s.z) <= 1) { if (o.type === 'tar' && o.look <= 0) W.light(this, o); else if (o.type === 'mine' && !o.open && [...this.enemies.values()].some(e => !e.under && Math.hypot(e.x - center(o.x), e.z - center(o.z)) < 4)) { o.open = true; W.combo(this, 'Minen tok fyr', center(o.x), center(o.z)); this.blast(center(o.x), 0.4, center(o.z), B.STRUCTS.mine.dmg! * B.LEVEL_DMG[o.lvl - 1] * 1.5, B.STRUCTS.mine.splash! * 1.3, 0, 'mine'); } } } // tjæren brenner så lenge look er over null
    const on = [...this.enemies.values()].filter(e => !e.under && e.y < 1 && edgeDistance(e.x, e.z, s.x, s.z) < 0.3); if (!on.length) return;
    if (s.type === 'tar') {
      for (const e of on) { this.chill(e, 0.35, 1); if (e.burn > 0 && s.look <= 0) W.light(this, s); if (s.look > 0) this.ignite(e, 0, d.dmg! * pow); }
      wear(3 * on.length * dt);
    } else if (s.type === 'spikes') {
      if (s.cd > 0) return; s.cd = 1 / d.rate!; this.emit('spike', { id: s.id, x, z });
      for (const e of on) { const slow = e.slow > 0; if (slow) W.combo(this, 'Fast på piggene', x, z); this.damage(e, d.dmg! * pow * (slow ? 1.6 : 1), 0, false, e.x, 0.6, e.z, true); }
      wear(5 * on.length);
    } else { s.open = true; this.blast(x, 0.4, z, d.dmg! * pow, d.splash!, 0, 'mine'); }
  }
  blast(x: number, y: number, z: number, dmg: number, r: number, by: number, look: string) {
    this.emit('boom', { x, y, z, r, look }); if (look === 'napalm') W.zone(this, 'fire', x, z, 2.6, 3.5, 6 + dmg * 0.1, by); if (look !== 'stone' && look !== 'bolt') W.heat(this, x, z, r * 0.6);
    const fire = !!by && FAMILY[look as GunId] === 'eksplosiv' && this.has(this.players.get(by), 'eksplosivevne'), push = !by && (look === 'pulse' || ((look === 'cannon' || look === 'napalm') && this.team('canstun') > 0));
    for (const e of [...this.enemies.values()]) { const d = Math.hypot(e.x - x, e.z - z) - B.ENEMIES[e.type].r; if (d < r && !e.under && Math.abs(e.y - Math.min(y, e.y + 1)) < r) {
      if (fire) this.ignite(e, by, 4 + dmg * 0.05); if (push && B.ENEMIES[e.type].r < 1) W.stun(this, e, 0.5);
      this.damage(e, dmg * (1 - 0.6 * Math.max(0, d) / r), by);
    } }
  }
  tickTurret(s: Struct, dt: number) {
    s.cd -= dt; s.look -= dt;
    const def = B.STRUCTS[s.type], range = this.range(s), sx = center(s.x), sz = center(s.z);
    const can = (o: Enemy) => !o.under && !(s.type === 'cannon' && B.ENEMIES[o.type].fly && !this.team('canair'));
    let e = this.enemies.get(s.target);
    if (s.look <= 0 || !e || !can(e) || Math.hypot(e.x - sx, e.z - sz) > range) {
      s.look = 0.25; e = undefined;
      let best = range;
      for (const o of this.enemies.values()) {
        if (!can(o)) continue;
        const d = Math.hypot(o.x - sx, o.z - sz) - B.ENEMIES[o.type].r;
        if (d < best) { best = d; e = o; }
      }
      s.target = e?.id ?? 0;
    }
    if (!e) return;
    const y = e.y + B.ENEMIES[e.type].height * 0.5;
    let tx = e.x, tz = e.z;
    if (s.type === 'cannon' && e.moving) {
      const t = Math.hypot(tx - sx, tz - sz) / 42;
      tx += Math.sin(e.yaw) * B.ENEMIES[e.type].speed * t; tz += Math.cos(e.yaw) * B.ENEMIES[e.type].speed * t;
    }
    const want = Math.atan2(tx - sx, tz - sz);
    s.yaw = turn(s.yaw, want, (s.type === 'cannon' ? 2.5 : 5) * dt);
    s.pitch = Math.atan2(y - 1.7, Math.max(1, Math.hypot(tx - sx, tz - sz)));
    if (s.cd > 0 || angleDiff(s.yaw, want) > 0.15) return;
    s.cd = 1 / (def.rate! * (1 + 0.04 * this.team('trate')) * (this.coreHp < this.coreMax() / 2 && this.team('laststand') ? 1.25 : 1) * (s.type === 'mg' ? 1 + 0.06 * this.team('mgspin') : 1) * (this.spec(s)?.rate ?? 1) * (this.cry > 0 ? X.CRY.rate : 1));
    const dmg = this.towerDamage(s) * (this.rand() < 0.05 * this.team('tluck') ? 2 : 1), n = this.volley(s);
    if (s.type === 'ice') { this.emit('tshot', { id: s.id, gun: s.type, ends: [[tx, y, tz]] }); this.cone(sx, sz, s.yaw, range, dmg * (n > 1 ? 1.5 : 1), 0, false, 1.4 + s.lvl * 0.2, s.spec === 2 ? 4 : n > 3 ? 1.2 : n > 1 ? 0.8 : 0.4, s.spec === 1); return; }
    if (s.type === 'flame') { this.emit('tshot', { id: s.id, gun: s.type, ends: [[tx, y, tz]] }); this.cone(sx, sz, s.yaw, range, dmg * (n > 1 ? 1.5 : 1), 0, true, 0, n > 3 ? 1.2 : n > 1 ? 0.8 : 0.3); if (this.team('flamepool') && this.rand() < 0.08 && ![...this.zones.values()].some(o => o.kind === 'fire' && Math.hypot(o.x - tx, o.z - tz) < 2.5)) W.zone(this, 'fire', tx, tz, 1.7, 3.5, 5 * B.LEVEL_DMG[s.lvl - 1], 0); return; }
    // På nivå 5 fordeles de ekstra skuddene på flere fiender. Er det bare én, får den alle.
    const more = n > 1 ? [...this.enemies.values()].filter(o => o !== e && can(o) && Math.hypot(o.x - sx, o.z - sz) < range).sort((a, b) => Math.hypot(a.x - sx, a.z - sz) - Math.hypot(b.x - sx, b.z - sz)) : [];
    const ends: number[][] = [];
    for (let k = 0; k < n; k++) {
      const o = k ? more[(k - 1) % (more.length || 1)] ?? e : e, oy = o.y + B.ENEMIES[o.type].height * 0.5, x = k ? o.x : tx, z = k ? o.z : tz, q = dmg * (k ? B.VOLLEY_DMG : 1);
      ends.push([x, oy, z]);
      if (s.type === 'mg') this.damage(o, q * (B.ENEMIES[o.type].fly && this.team('mgflak') ? 1.4 : 1), 0, false, o.x, oy, o.z, this.team('mgap') > 0);
      else if (s.type === 'volt') { this.chain(o, q * 0.7, (k ? 1 : 2) + this.team('voltjump') + (s.spec === 1 ? 3 : 0), 0); const cold = o.slow > 0; if (cold) W.combo(this, 'Lyn i frosten', o.x, o.z); if (s.spec === 2) W.stun(this, o, 0.7); if (this.team('voltstorm') && this.rand() < 0.15) this.blast(o.x, 0.4, o.z, q * 1.4, 3, 0, 'bolt'); this.damage(o, q * (cold ? 1.5 : 1), 0, false, o.x, oy, o.z); }
      else this.shell(sx + Math.sin(s.yaw), 1.7, sz + Math.cos(s.yaw), x, o.y > 1 ? oy : oy * 0.5, z, q, def.splash! * (1 + 0.1 * this.team('cansplash')) * (this.spec(s)?.splash ?? 1), 0, 42, s.type === 'cannon' && s.spec === 1 ? 'napalm' : 'cannon');
    }
    this.emit('tshot', { id: s.id, gun: s.type, ends });
  }

  // ---------- Fiender ----------
  separate() {
    const list = [...this.enemies.values()].filter(e => !e.under);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], ra = B.ENEMIES[a.type].r, rb = B.ENEMIES[b.type].r, r = (ra + rb) * 0.85; if ((a.y > 1) !== (b.y > 1)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz;
      if (q >= r * r) continue;
      const d = Math.sqrt(q) || 0.01, push = (r - d) * 0.25, wa = rb / (ra + rb), nx = dx / d || 1, nz = dz / d;
      a.x -= nx * push * wa; a.z -= nz * push * wa; b.x += nx * push * (1 - wa); b.z += nz * push * (1 - wa);
    }
  }
  pos(t: Target): { x: number; z: number; d: (e: Enemy) => number } | null {
    if (t.k === 'core') return { x: 0, z: 0, d: e => coreDistance(e.x, e.z) };
    if (t.k === 'struct') { const s = this.structs.get(t.id); return s ? { x: center(s.x), z: center(s.z), d: e => edgeDistance(e.x, e.z, s.x, s.z) } : null; }
    const p = this.players.get(t.id);
    return p && p.dead <= 0 ? { x: p.x, z: p.z, d: e => Math.hypot(p.x - e.x, p.z - e.z) - B.PLAYER_R } : null;
  }
  /** Er veien rett frem fri for bygg og hindringer? */
  clear(x0: number, z0: number, x1: number, z1: number) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.7);
    for (let i = 1; i < n; i++) {
      const x = toCell(x0 + (x1 - x0) * i / n), z = toCell(z0 + (z1 - z0) * i / n);
      if (this.grid.blocked(x, z) || this.closed(x, z) || isCore(x, z)) return false;
    }
    return true;
  }
  choose(e: Enemy): Target | null {
    const d = B.ENEMIES[e.type];
    let best: Target | null = null, bd = d.aggro;
    for (const p of this.players.values()) {
      if (p.dead > 0) continue;
      const q = Math.hypot(p.x - e.x, p.z - e.z);
      if (q < bd && (d.ranged || this.clear(e.x, e.z, p.x, p.z))) { bd = q; best = { k: 'player', id: p.id }; }
    }
    if (d.ranged) {
      for (const s of this.structs.values()) if (B.isGun(s.type) || B.isSupport(s.type)) {
        const q = edgeDistance(e.x, e.z, s.x, s.z) + 1;
        if (q < bd) { bd = q; best = { k: 'struct', id: s.id }; }
      }
      if (coreDistance(e.x, e.z) < d.reach - 1) best ??= { k: 'core' };
    }
    return best;
  }
  tickEnemy(e: Enemy, dt: number) {
    const d = B.ENEMIES[e.type];
    if (e.burn > 0) { e.burn -= dt; e.hp -= e.burnD * dt * (this.skyNow() === 'uvær' ? X.STORM_BURN : 1); if (e.burn <= 0) e.burnD = 0; if (e.hp <= 0) { this.how = e.burnHow; this.damage(e, 0, e.burnBy); this.how = ''; return; } }
    if (W.tickSpecial(this, e, dt)) return;
    e.cd -= dt;
    if (e.windup > 0) {
      e.windup -= dt; e.moving = false;
      if (e.windup <= 0 && e.hit) this.strike(e, e.hit);
      return;
    }
    if (d.fly) { this.tickFlyer(e, d, dt); return; }
    if (e.under) { this.tickDigger(e, d, dt); return; }
    const cx = toCell(e.x), cz = toCell(e.z);
    let goal = this.choose(e), gx = 0, gz = 0;
    if (goal) { const p = this.pos(goal)!; gx = p.x; gz = p.z; }
    else {
      const nx = this.grid.blocked(cx, cz) ? -1 : this.grid.next[idx(cx, cz)];
      if (nx >= 0) {
        const x = cellX(nx), z = cellZ(nx), s = this.closed(x, z) ? this.structAt(x, z) : undefined;
        if (isCore(x, z)) goal = { k: 'core' };
        else if (s) goal = { k: 'struct', id: s.id };
        gx = center(x); gz = center(z);
        if (!goal) { // litt spredning sidelengs, så de ikke går på rekke
          const a = Math.atan2(gx - e.x, gz - e.z);
          gx += Math.cos(a) * e.off; gz -= Math.sin(a) * e.off;
        }
      } else { goal = isCore(cx, cz) ? { k: 'core' } : null; }
    }
    e.yaw = turn(e.yaw, Math.atan2(gx - e.x, gz - e.z), (d.boss ? 2.2 : 5) * dt);
    if (goal) {
      const p = this.pos(goal)!, reach = d.ranged ? d.reach : d.reach + d.r * 0.6;
      if (p.d(e) <= reach) {
        e.moving = false;
        if (e.cd <= 0 && angleDiff(e.yaw, Math.atan2(gx - e.x, gz - e.z)) < 0.6) {
          e.cd = d.cd; e.windup = d.ranged ? 0.12 : 0.35; e.hit = goal;
          this.emit('attack', { id: e.id, type: e.type });
        }
        return;
      }
    }
    e.moving = true;
    const v = d.speed * this.pace(e) * dt; if (e.slow > 0 && (e.slow -= dt) <= 0) e.cold = 0;
    e.x += Math.sin(e.yaw) * v; e.z += Math.cos(e.yaw) * v;
    this.pushOut(e, 0.6, (x, z) => !this.grid.blocked(x, z) && !this.closed(x, z) && !isCore(x, z));
  }
  /** Flyr rett mot et tårn eller kjernen, uten å bry seg om murer. */
  tickFlyer(e: Enemy, d: B.EnemyDef, dt: number) {
    let s = this.structs.get(e.roost);
    if (e.roost >= 0 && !s) { // velg et nytt mål: et tårn i nærheten, eller kjernen
      const guns = [...this.structs.values()].filter(o => B.isGun(o.type)).sort((a, b) => edgeDistance(e.x, e.z, a.x, a.z) - edgeDistance(e.x, e.z, b.x, b.z)).slice(0, 3);
      s = this.rand() < 0.6 ? guns[Math.floor(this.rand() * guns.length)] : undefined; e.roost = s?.id ?? -1;
    }
    const t: Target = s ? { k: 'struct', id: s.id } : { k: 'core' }, p = this.pos(t)!, far = p.d(e), near = far < 7;
    e.yaw = turn(e.yaw, Math.atan2(p.x - e.x, p.z - e.z), 4 * dt);
    e.y += ((near ? 2.6 : d.fly!) - e.y) * Math.min(1, dt * 2.5);
    if (far <= d.reach) {
      e.moving = false;
      if (e.cd <= 0) { e.cd = d.cd; e.windup = 0.3; e.hit = t; this.emit('attack', { id: e.id, type: e.type }); }
      return;
    }
    e.moving = true; const v = d.speed * this.pace(e) * dt; if (e.slow > 0 && (e.slow -= dt) <= 0) e.cold = 0;
    e.x += Math.sin(e.yaw) * v; e.z += Math.cos(e.yaw) * v;
  }
  /** Går under alt som er bygd, og kommer opp et fritt sted ved kjernen. */
  tickDigger(e: Enemy, d: B.EnemyDef, dt: number) {
    e.yaw = turn(e.yaw, Math.atan2(-e.x, -e.z), 4 * dt); e.moving = true;
    e.x += Math.sin(e.yaw) * d.speed * dt; e.z += Math.cos(e.yaw) * d.speed * dt;
    const x = toCell(e.x), z = toCell(e.z), c = coreDistance(e.x, e.z);
    if (c > 7 || ((this.cells.has(idx(x, z)) || this.grid.blocked(x, z)) && c > 1.2)) return;
    e.under = false; e.windup = 0.7; e.hit = null; e.moving = false; this.emit('dug', { id: e.id, x: e.x, z: e.z });
  }
  strike(e: Enemy, t: Target) {
    const d = { ...B.ENEMIES[e.type] }, p = this.pos(t); d.dmg *= B.DIFFICULTY[this.diff].dmg;
    if (d.stomp && p) { // kjempen skader alt som står i nærheten
      this.emit('stomp', { x: p.x, z: p.z, r: d.stomp });
      for (const o of [...this.structs.values()]) if (!(t.k === 'struct' && t.id === o.id) && !B.isTrap(o.type) && Math.hypot(center(o.x) - p.x, center(o.z) - p.z) < d.stomp) this.hurtStruct(o, d.dmg * 0.3);
      for (const q of this.players.values()) if (!q.dead && !(t.k === 'player' && t.id === q.id) && Math.hypot(q.x - p.x, q.z - p.z) < d.stomp) this.hurtPlayer(q, d.dmg * 0.3, e);
    }
    e.hit = null;
    if (!p) return;
    if (d.spit) { W.spit(this, e, p.x, p.z); return; }
    if (!d.ranged) W.hurtPet(this, p.x, p.z, 2.2 + d.r, d.dmg * 0.5);
    if (d.ranged) this.emit('eshot', { id: e.id, x: p.x, z: p.z, y: 1.2 });
    else if (p.d(e) > d.reach + d.r * 0.6 + 1) return; // målet rakk å komme seg unna
    if (t.k === 'core') this.hurtCore(d.dmg);
    else if (t.k === 'struct') {
      const s = this.structs.get(t.id)!;
      s.hp -= d.dmg * this.shelter(p.x, p.z); this.emit('structhit', { id: s.id });
      if (!d.ranged && B.isBarrier(s.type)) { const bite = 5 * this.team('thorns') * s.lvl + (s.type === 'spikewall' ? B.STRUCTS.spikewall.dmg! * B.LEVEL_DMG[s.lvl - 1] : 0); if (bite) this.damage(e, bite, 0, false, e.x, 1.2, e.z, true); }
      if (s.hp <= 0) this.removeStruct(s, true);
    } else {
      const q = this.players.get(t.id)!;
      if (d.ranged && this.rand() < 0.35) return; // bom
      this.hurtPlayer(q, d.dmg * (d.boss ? 0.6 : 1), e);
    }
  }
  hurtPlayer(q: Player, dmg: number, e: { x: number; z: number }) {
    {
      if (q.roll > X.ROLL.time - X.ROLL.safe) { q.stats.dodge++; this.emit('dodge', { pid: q.id }); return; }
      dmg *= this.shelter(q.x, q.z);
      q.hp -= dmg * (1 - 0.08 * this.gear(q, 'armor')); q.hurt = 0;
      this.emit('phit', { pid: q.id, x: e.x, z: e.z });
      if (q.hp <= 0) { q.hp = 0; this.dropGun(q); q.dead = B.RESPAWN * (1 - 0.18 * this.gear(q, 'kit')); q.input.repair = 0; q.roll = 0; W.failQuest(this, 'alive'); this.emit('pdead', { pid: q.id }); }
    }
  }

  // ---------- Lagring ----------
  /** Basen på dette brettet. */
  base() {
    return {
      wave: this.wave, scrap: Math.floor(this.scrap), coreHp: this.coreHp, endless: this.endless, offers: structuredClone(this.offers), boons: [...this.boons],
      // Våpen som bæres eller ligger på bakken lagres på tårnet sitt.
      structs: [...this.structs.values()].map(s => ({ type: s.type, x: s.x, z: s.z, hp: s.hp, lvl: s.lvl, owner: s.owner, open: s.open && !(s.type === 'gate' && s.look === 1), spec: s.spec })),
    };
  }
  save() {
    return {
      v: 5, diff: this.diff, stage: this.stage, best: [...this.best], parts: [...this.parts], bases: this.bases, ...this.base(),
      players: [...this.players.values()].map(p => ({ id: p.id, xp: p.xp, level: p.level, points: p.points, choices: p.choices, perks: p.perks, kills: p.kills, tech: { ...p.tech }, tp: p.tp, bones: Math.floor(p.bones), forge: structuredClone(p.forge), gear: { ...p.gear }, slots: p.slots, slot: p.slot, stats: structuredClone(p.stats), ach: [...p.ach], crate: { ...p.throws }, fed: p.fed })),
    };
  }
  /** Samme figur, et annet brett. Basen man forlater blir stående. fresh = begynn brettet på nytt. */
  travel(stage: number, fresh = false): Sim {
    const { wave, scrap, coreHp, structs, endless, offers, boons, ...rest } = structuredClone(this.save()), bases = rest.bases;
    if (this.phase === 'won') delete bases[this.stage]; else bases[this.stage] = { wave, scrap, coreHp, structs, endless, offers, boons };
    const b = fresh ? undefined : bases[stage]; delete bases[stage];
    const s = Sim.load({ ...rest, stage, bases, ...(b ?? { wave: 0, scrap: Math.round(STAGES[stage].scrap * B.DIFFICULTY[this.diff].scrap), coreHp: 1e9, endless: false, offers: [], boons: [], structs: [] }) });
    return s;
  }
  /** Lagringer fra versjon 0.1 hadde ikke teknologitre. Ferdigheter som ble flytta dit, gis tilbake som valg. */
  private static upgrade(d: any): Save {
    const players = d.players.map((p: any) => {
      const perks: any = {}; let back = 0;
      for (const [k, n] of Object.entries(p.perks as Record<string, number>)) if (k in B.PERKS) perks[k] = n; else back += n;
      return { ...p, perks, xp: 0, points: p.points + back, choices: [], tech: [], tp: d.wave * 2 + p.level - 1, slots: ['rifle', null, null], slot: 0 };
    }) as any;
    return { ...d, v: 2, structs: d.structs.map((s: any) => ({ ...s, open: false })), players };
  }
  /** Før versjon 3 var treet en liste. Våpnene beholdes. Alt annet er nytt, så de poengene gis tilbake. */
  private static retree(d: any): Save {
    const cost: Record<string, number> = { tdmg: 1, trange: 1, tcheap: 2, tvolley: 3, fort: 1, core: 2, autorep: 2, thorns: 2, mag: 1, reload: 1, salvage: 2, medic: 2 };
    const players = d.players.map((p: any) => ({ ...p, tech: Object.fromEntries(p.tech.filter((t: string) => t in GUNS).map((t: string) => [t, 1])), tp: p.tp + d.wave + p.tech.reduce((n: number, t: string) => n + (cost[t] ?? 0), 0), bones: B.bonesBefore(d.wave), forge: {}, gear: {} }));
    return { ...d, v: 3, stage: 0, best: STAGES.map((_, i) => (i ? 0 : d.wave)), parts: [], bases: {}, players };
  }
  /** Versjon 0.6 la til spesialisering, dagbok og kastevåpen. */
  private static modern(d: any): Save {
    const base = (b: any) => ({ ...b, endless: false, offers: [], structs: b.structs.map((s: any) => ({ ...s, spec: 0 })) });
    return { ...base(d), v: 4 as any, bases: Object.fromEntries(Object.entries(d.bases).map(([k, b]) => [k, base(b)])), players: d.players.map((p: any) => ({ ...p, stats: X.noStats(), ach: [], crate: { frag: 2, molotov: 2, flare: 2 }, fed: false })) };
  }
  /** Versjon 0.7 har flere noder og flere poeng. De som alt har slått bølger, får poengene de ville ha fått. */
  private static wider(d: any): Save {
    const more = d.best.reduce((n: number, w: number, i: number) => n + (i === BONUS ? 0 : Math.min(STAGES[i].waves, w)), 0), base = (b: any) => ({ ...b, boons: [] });
    return { ...base(d), v: 5, bases: Object.fromEntries(Object.entries(d.bases).map(([k, b]) => [k, base(b)])), players: d.players.map((p: any) => ({ ...p, tp: p.tp + more })) };
  }
  static load(raw: any): Sim {
    if (![1, 2, 3, 4, 5].includes(raw?.v)) throw new Error('Ukjent lagringsformat');
    let old = raw.v === 1 ? Sim.upgrade(raw) : raw; if (old.v === 2) old = Sim.retree(old); if (old.v === 3) old = Sim.modern(old); const data: Save = old.v === 4 ? Sim.wider(old) : old, sim = new Sim(data.wave + 1, data.diff ?? 'normal', data.stage);
    sim.best = STAGES.map((_, i) => data.best[i] ?? 0); sim.parts = [...data.parts]; sim.bases = data.bases;
    for (const { crate, ...d } of data.players) { Object.assign(sim.addPlayer(d.id), { ...d, stats: { ...X.noStats(), ...structuredClone(d.stats) }, ach: [...d.ach], throws: { ...crate }, perks: { ...d.perks }, choices: [...d.choices], tech: { ...d.tech }, forge: structuredClone(d.forge), gear: { ...d.gear }, slots: [...d.slots] }); }
    sim.endless = data.endless; sim.offers = structuredClone(data.offers); sim.boons = [...data.boons]; sim.wave = data.wave; sim.scrap = data.scrap; sim.coreHp = Math.min(data.coreHp, sim.coreMax());
    for (const d of data.structs) {
      if (sim.grid.solid[idx(d.x, d.z)]) { let paid = B.STRUCTS[d.type].cost; for (let l = 1; l < d.lvl; l++) paid += Math.round(B.STRUCTS[d.type].cost * B.UPGRADE_COST[l]); sim.scrap += paid; continue; } // her står smia eller portalen nå
      const s = sim.addStruct(d.type, d.x, d.z, d.owner); s.lvl = d.lvl; s.hp = Math.min(d.hp, sim.structHp(s)); s.open = d.open; s.spec = d.spec;
    }
    for (const p of sim.players.values()) { p.hp = sim.maxHp(p); sim.rollPerks(p); }
    W.hatch(sim);
    return sim;
  }
}
