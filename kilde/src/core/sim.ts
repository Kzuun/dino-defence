/**
 * Spillreglene. Ingen grafikk, ingen lyd, ingen knapper.
 * Alt som skal skje går gjennom request() eller en spillers input, og alt som har skjedd
 * leses fra events. Dermed kan den samme koden senere kjøre hos en vert i flerspiller.
 */
import * as B from './balance.ts';
import { cellX, cellZ, center, coreDistance, edgeDistance, Grid, idx, inBuildArea, isCore, LANES, rng, toCell } from './grid.ts';

export interface Struct {
  id: number; type: B.StructType; owner: number; x: number; z: number; hp: number; lvl: number;
  gun: boolean; cd: number; yaw: number; pitch: number; target: number; look: number;
}
export interface Enemy {
  id: number; type: B.EnemyType; x: number; z: number; yaw: number; hp: number; max: number;
  cd: number; windup: number; hit: Target | null; moving: boolean; burn: number; burnBy: number; off: number;
}
export interface Held { type: B.GunType; ammo: number; max: number; lvl: number; src: number }
export interface Input {
  mx: number; mz: number; sprint: boolean; jump: boolean; fire: boolean; yaw: number;
  ox: number; oy: number; oz: number; dx: number; dy: number; dz: number; assist: number; repair: number;
}
export interface Player {
  id: number; x: number; y: number; z: number; vy: number; hp: number; dead: number; hurt: number;
  held: Held | null; clip: number; reload: number; cd: number; xp: number; level: number; points: number;
  choices: B.PerkKey[]; perks: Partial<Record<B.PerkKey, number>>; input: Input; kills: number;
}
export interface Shell { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; dmg: number; splash: number; owner: number; life: number }
export interface Item { id: number; gun: Held; x: number; z: number }
type Target = { k: 'core' } | { k: 'struct'; id: number } | { k: 'player'; id: number };
export type Phase = 'build' | 'wave' | 'won' | 'lost';
export type GameEvent = { t: string; [key: string]: any };
export type Save = ReturnType<Sim['save']>;

export const emptyInput = (): Input => ({ mx: 0, mz: 0, sprint: false, jump: false, fire: false, yaw: Math.PI, ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 1, assist: 0, repair: 0 });
const turn = (a: number, b: number, max: number) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
  return a + Math.max(-max, Math.min(max, d));
};
export const angleDiff = (a: number, b: number) => Math.abs(turn(0, b - a, 9));

export class Sim {
  grid = new Grid();
  phase: Phase = 'build';
  wave = 0; // fullførte bølger
  scrap = B.START_SCRAP;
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
  private nextId = 1;
  private dirty = true;
  private rand: () => number;

  constructor(seed = 1) { this.rand = rng(seed); }

  private emit(t: string, data: object = {}) { this.events.push({ t, ...data }); }
  drain(): GameEvent[] { const e = this.events; this.events = []; return e; }

  addPlayer(id: number): Player {
    const p: Player = { id, x: 0, y: 0, z: -8, vy: 0, hp: B.PLAYER_HP, dead: 0, hurt: 99, held: null, clip: B.WEAPONS.rifle.clip!, reload: 0, cd: 0,
      xp: 0, level: 1, points: 0, choices: [], perks: {}, input: emptyInput(), kills: 0 };
    this.players.set(id, p);
    return p;
  }
  perk(p: Player | undefined, k: B.PerkKey) { return p?.perks[k] ?? 0; }
  maxHp(p: Player) { return B.PLAYER_HP + 30 * this.perk(p, 'hp'); }
  private owner(s: { owner: number }) { return this.players.get(s.owner); }
  structHp(s: { type: B.StructType; lvl: number }) { return B.STRUCTS[s.type].hp * B.LEVEL_HP[s.lvl - 1]; }
  range(s: Struct) { return B.STRUCTS[s.type].range! * (1 + 0.1 * this.perk(this.owner(s), 'trange')); }
  upgradeCost(s: Struct) { return s.lvl >= B.MAX_LEVEL ? 0 : Math.round(B.STRUCTS[s.type].cost * B.UPGRADE_COST[s.lvl]); }
  sellValue(s: Struct) {
    let paid = B.STRUCTS[s.type].cost;
    for (let l = 1; l < s.lvl; l++) paid += Math.round(B.STRUCTS[s.type].cost * B.UPGRADE_COST[l]);
    return Math.round(paid * B.SELL_SHARE * (s.hp / this.structHp(s)));
  }
  nextWave() { return B.WAVES[this.wave] ?? []; }
  structAt(x: number, z: number) { const id = this.cells.get(idx(x, z)); return id ? this.structs.get(id) : undefined; }

  /** Tom streng betyr at ruten kan bygges på. */
  whyNot(type: B.StructType, x: number, z: number): string {
    if (this.phase !== 'build' && this.phase !== 'wave') return 'Spillet er over';
    if (!inBuildArea(x, z)) return 'Utenfor byggeområdet';
    if (isCore(x, z) || this.grid.blocked(x, z) || this.cells.has(idx(x, z))) return 'Opptatt';
    for (const e of this.enemies.values()) if (edgeDistance(e.x, e.z, x, z) < B.ENEMIES[e.type].r) return 'Fiende i veien';
    if (type !== 'gate') for (const p of this.players.values()) if (!p.dead && edgeDistance(p.x, p.z, x, z) < B.PLAYER_R) return 'Du står i veien';
    if (this.scrap < B.STRUCTS[type].cost) return 'For lite skrap';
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
      if (a.key === 'hp') p.hp += 30;
      p.points--; p.choices = []; this.rollPerks(p);
      this.emit('perk', { pid, key: a.key });
      return '';
    }
    if (p.dead > 0) return 'Du er nede';
    const near = (x: number, z: number) => edgeDistance(p.x, p.z, x, z) <= B.REACH;
    const s = a.id ? this.structs.get(a.id) : undefined;
    switch (action) {
      case 'place': {
        if (!(a.type in B.STRUCTS)) return 'Ukjent bygg';
        const why = this.whyNot(a.type, a.x, a.z);
        if (why) return why;
        this.scrap -= B.STRUCTS[a.type as B.StructType].cost;
        const n = this.addStruct(a.type, a.x, a.z, pid);
        this.emit('placed', { id: n.id });
        return '';
      }
      case 'upgrade': {
        if (!s) return 'Ingenting her';
        if (s.lvl >= B.MAX_LEVEL) return 'Høyeste nivå';
        const cost = this.upgradeCost(s);
        if (this.scrap < cost) return 'For lite skrap';
        const share = s.hp / this.structHp(s);
        this.scrap -= cost; s.lvl++; s.hp = this.structHp(s) * share;
        this.emit('upgraded', { id: s.id });
        return '';
      }
      case 'sell': {
        if (!s) return 'Ingenting her';
        if (B.isGun(s.type) && !s.gun) return 'Sett våpenet tilbake først';
        this.scrap += this.sellValue(s);
        this.removeStruct(s, false);
        return '';
      }
      case 'detach': {
        if (!s || !B.isGun(s.type)) return 'Ikke et tårn';
        if (!near(s.x, s.z)) return 'For langt unna';
        if (!s.gun) return 'Tårnet er tomt';
        if (p.held) return 'Du bærer allerede et tårnvåpen';
        const max = Math.round(B.WEAPONS[s.type].ammo! * (1 + 0.3 * this.perk(p, 'ammo')));
        p.held = { type: s.type, ammo: max, max, lvl: s.lvl, src: s.id };
        s.gun = false; p.reload = 0; p.cd = 0.4;
        this.emit('detach', { pid, id: s.id });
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
        if (p.held) return 'Du bærer allerede et tårnvåpen';
        if (Math.hypot(it.x - p.x, it.z - p.z) > B.REACH) return 'For langt unna';
        p.held = it.gun; this.items.delete(it.id);
        this.emit('pickup', { pid });
        return '';
      }
      case 'reload':
        if (p.held || p.reload > 0 || p.clip >= B.WEAPONS.rifle.clip!) return 'Trengs ikke';
        p.reload = B.WEAPONS.rifle.reload!;
        this.emit('reload', { pid });
        return '';
    }
    return 'Ukjent handling';
  }

  private dropGun(p: Player) {
    if (!p.held) return;
    const it: Item = { id: this.nextId++, gun: p.held, x: p.x, z: p.z };
    p.held = null;
    this.items.set(it.id, it);
    this.emit('drop', { pid: p.id, id: it.id });
  }
  private addStruct(type: B.StructType, x: number, z: number, owner: number): Struct {
    const s: Struct = { id: this.nextId++, type, owner, x, z, hp: B.STRUCTS[type].hp, lvl: 1, gun: B.isGun(type), cd: 0.5,
      yaw: Math.atan2(center(x), center(z)), pitch: 0, target: 0, look: 0 };
    this.structs.set(s.id, s); this.cells.set(idx(x, z), s.id); this.dirty = true;
    return s;
  }
  private removeStruct(s: Struct, destroyed: boolean) {
    this.structs.delete(s.id); this.cells.delete(idx(s.x, s.z)); this.dirty = true;
    this.emit(destroyed ? 'destroyed' : 'sold', { id: s.id, type: s.type, x: center(s.x), z: center(s.z) });
  }

  startWave() {
    this.phase = 'wave'; this.waveTime = 0; this.queue = [];
    for (const g of this.nextWave()) for (let i = 0; i < g.n; i++) this.queue.push({ at: g.at + i * g.gap, type: g.type, lane: g.lane });
    this.queue.sort((a, b) => a.at - b.at);
    this.emit('wave', { n: this.wave + 1 });
  }
  spawn(type: B.EnemyType, lane: number): Enemy {
    const l = LANES[lane][0], d = B.ENEMIES[type], j = () => (this.rand() - 0.5) * 5;
    const max = d.hp * (1 + B.WAVE_HP_GROWTH * this.wave);
    const e: Enemy = { id: this.nextId++, type, x: l.x * B.CELL + j(), z: l.z * B.CELL + j(), yaw: Math.atan2(-l.x, -l.z), hp: max, max,
      cd: 0.5, windup: 0, hit: null, moving: true, burn: 0, burnBy: 0, off: (this.rand() - 0.5) * 1.1 };
    this.enemies.set(e.id, e);
    this.emit('spawn', { id: e.id, type });
    return e;
  }

  tick(dt: number) {
    this.time += dt;
    if (this.dirty) { this.grid.rebuild(this.cells.keys()); this.dirty = false; }
    for (const p of this.players.values()) this.tickPlayer(p, dt);
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (this.phase === 'wave') {
      this.waveTime += dt;
      while (this.queue.length && this.queue[0].at <= this.waveTime) { const q = this.queue.shift()!; this.spawn(q.type, q.lane); }
    }
    this.separate();
    for (const e of this.enemies.values()) this.tickEnemy(e, dt);
    for (const s of this.structs.values()) if (s.gun) this.tickTurret(s, dt);
    for (const s of this.shells.values()) this.tickShell(s, dt);
    if (this.coreHp <= 0) { this.phase = 'lost'; this.emit('lost'); return; }
    if (this.phase === 'wave' && !this.queue.length && !this.enemies.size) this.endWave();
  }

  private endWave() {
    this.wave++;
    const bonus = B.waveBonus(this.wave);
    this.scrap += bonus;
    this.coreHp = Math.min(B.CORE_HP, this.coreHp + 150);
    // Våpen som ligger igjen settes tilbake på tårnet sitt.
    for (const it of [...this.items.values()]) {
      const s = this.structs.get(it.gun.src);
      if (s && !s.gun) { s.gun = true; this.emit('attach', { pid: 0, id: s.id }); }
      this.items.delete(it.id);
    }
    this.shells.clear();
    for (const p of this.players.values()) { if (p.dead > 0) this.respawn(p); p.hp = this.maxHp(p); }
    this.phase = this.wave >= B.WAVES.length ? 'won' : 'build';
    this.emit(this.phase === 'won' ? 'won' : 'cleared', { n: this.wave, bonus });
  }

  // ---------- Spiller ----------
  speed(p: Player) {
    if (p.held) return B.HEAVY * (1 + 0.2 * this.perk(p, 'carry'));
    return p.input.sprint && !p.input.fire && p.reload <= 0 ? B.SPRINT : B.WALK;
  }
  private respawn(p: Player) {
    p.dead = 0; p.hp = this.maxHp(p); p.y = 0; p.vy = 0; p.hurt = 99; p.reload = 0; p.clip = B.WEAPONS.rifle.clip!;
    let best = 1e9;
    for (let x = -6; x <= 5; x++) for (let z = -6; z <= 5; z++) {
      if (isCore(x, z) || this.cells.has(idx(x, z))) continue;
      const d = Math.hypot(center(x) - 1, center(z) + 8);
      if (d < best) { best = d; p.x = center(x); p.z = center(z); }
    }
    this.emit('respawn', { pid: p.id });
  }
  private walkable(x: number, z: number) {
    if (isCore(x, z) || this.grid.blocked(x, z)) return false;
    const s = this.structAt(x, z);
    return !s || s.type === 'gate';
  }
  private pushOut(o: { x: number; z: number }, r: number, free: (x: number, z: number) => boolean) {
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
  private tickPlayer(p: Player, dt: number) {
    if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) this.respawn(p); return; }
    const i = p.input;
    const len = Math.hypot(i.mx, i.mz), sp = this.speed(p) / Math.max(1, len);
    p.x += i.mx * sp * dt; p.z += i.mz * sp * dt;
    this.pushOut(p, B.PLAYER_R, (x, z) => this.walkable(x, z));
    if (i.jump && p.y <= 0) { p.vy = p.held ? B.JUMP * 0.7 : B.JUMP; this.emit('jump', { pid: p.id }); }
    p.vy -= B.GRAVITY * dt; p.y += p.vy * dt;
    if (p.y <= 0) { p.y = 0; p.vy = 0; }
    p.hurt += dt;
    if (p.hurt > 5) p.hp = Math.min(this.maxHp(p), p.hp + 14 * dt);
    p.cd -= dt;
    if (p.reload > 0) { p.reload -= dt; if (p.reload <= 0) p.clip = B.WEAPONS.rifle.clip!; }
    if (i.repair) this.repair(p, i.repair, dt);
    else if (i.fire && p.cd <= 0) this.fire(p);
  }
  private repair(p: Player, id: number, dt: number) {
    const s = this.structs.get(id);
    if (!s || edgeDistance(p.x, p.z, s.x, s.z) > B.REACH) return;
    const want = Math.min(this.structHp(s) - s.hp, B.REPAIR_RATE * (1 + 0.4 * this.perk(p, 'repair')) * dt, this.scrap * B.REPAIR_HP_PER_SCRAP);
    if (want <= 0) return;
    s.hp += want; this.scrap = Math.max(0, this.scrap - want / B.REPAIR_HP_PER_SCRAP);
    this.emit('repair', { pid: p.id, id });
  }
  private fire(p: Player) {
    const type: B.WeaponType = p.held?.type ?? 'rifle', w = B.WEAPONS[type], i = p.input;
    if (!p.held) {
      if (p.reload > 0) return;
      if (p.clip <= 0) { this.request(p.id, 'reload'); return; }
      p.clip--;
    } else {
      if (p.held.ammo <= 0) { p.cd = 0.4; this.emit('empty', { pid: p.id }); return; }
      p.held.ammo--;
    }
    p.cd = 1 / w.rate;
    const dmg = w.dmg * (p.held ? B.LEVEL_DMG[p.held.lvl - 1] : 1) * (1 + 0.2 * this.perk(p, 'dmg'));
    const hit = this.ray(i.ox, i.oy, i.oz, i.dx, i.dy, i.dz, w.range + 6, i.assist);
    const tx = i.ox + i.dx * hit.d, ty = i.oy + i.dy * hit.d, tz = i.oz + i.dz * hit.d;
    this.emit('shot', { pid: p.id, gun: type, x: tx, y: ty, z: tz, hit: !!hit.e });
    if (type === 'flame') this.flame(p.x, p.z, Math.atan2(tx - p.x, tz - p.z), w.range, dmg, p.id);
    else if (type === 'cannon') this.shell(p.x, p.y + 1.4, p.z, tx, ty, tz, dmg, w.splash!, p.id);
    else if (hit.e) this.damage(hit.e, dmg * hit.m, p.id, hit.m > 1.2, tx, ty, tz);
  }
  /** Stråle mot fiender og bakken. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, assist = 0): { d: number; e: Enemy | null; m: number } {
    let d = dy < -1e-4 ? Math.min(max, -oy / dy) : max, best: Enemy | null = null, m = 1;
    for (const e of this.enemies.values()) {
      const s = Math.sin(e.yaw), c = Math.cos(e.yaw);
      for (const part of B.ENEMIES[e.type].parts) {
        const lx = e.x + s * part.f - ox, ly = part.y - oy, lz = e.z + c * part.f - oz;
        const b = lx * dx + ly * dy + lz * dz, r = part.r + assist, q = lx * lx + ly * ly + lz * lz - b * b;
        if (b < 0 || q > r * r) continue;
        const t = b - Math.sqrt(r * r - q);
        if (t > 0 && t < d) { d = t; best = e; m = part.m; }
      }
    }
    return { d, e: best, m };
  }

  // ---------- Skade ----------
  damage(e: Enemy, amount: number, by: number, crit = false, x = e.x, y = 1.2, z = e.z) {
    if (!this.enemies.has(e.id)) return;
    e.hp -= amount;
    this.emit('hurt', { id: e.id, amount, crit, x, y, z, by });
    if (e.hp > 0) return;
    this.enemies.delete(e.id);
    const d = B.ENEMIES[e.type], p = this.players.get(by);
    this.scrap += d.scrap * (1 + 0.15 * this.perk(p, 'scrap'));
    if (p) p.kills++;
    for (const q of this.players.values()) this.gainXp(q, d.xp);
    this.emit('killed', { id: e.id, type: e.type, x: e.x, z: e.z, yaw: e.yaw, by });
  }
  private gainXp(p: Player, xp: number) {
    p.xp += xp;
    while (p.xp >= B.xpNeeded(p.level)) {
      p.xp -= B.xpNeeded(p.level); p.level++; p.points++;
      this.emit('level', { pid: p.id, level: p.level });
    }
    this.rollPerks(p);
  }
  private rollPerks(p: Player) {
    if (!p.points || p.choices.length) return;
    const pool = (Object.keys(B.PERKS) as B.PerkKey[]).filter(k => this.perk(p, k) < B.PERK_MAX);
    while (p.choices.length < 3 && pool.length) p.choices.push(pool.splice(Math.floor(this.rand() * pool.length), 1)[0]);
    if (!p.choices.length) p.points = 0;
  }
  private flame(x: number, z: number, yaw: number, range: number, dmg: number, by: number) {
    for (const e of [...this.enemies.values()]) {
      const d = Math.hypot(e.x - x, e.z - z), r = B.ENEMIES[e.type].r;
      if (d > range + r || (d > r + 0.8 && angleDiff(yaw, Math.atan2(e.x - x, e.z - z)) > 0.3 + r / d)) continue;
      e.burn = 2.5; e.burnBy = by;
      this.damage(e, dmg, by);
    }
  }
  private shell(x: number, y: number, z: number, tx: number, ty: number, tz: number, dmg: number, splash: number, owner: number) {
    const d = Math.hypot(tx - x, ty - y, tz - z) || 1, v = 42;
    const s: Shell = { id: this.nextId++, x, y, z, vx: (tx - x) / d * v, vy: (ty - y) / d * v, vz: (tz - z) / d * v, dmg, splash, owner, life: Math.max(0.03, d / v) };
    this.shells.set(s.id, s);
  }
  private tickShell(s: Shell, dt: number) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.life -= dt;
    let boom = s.life <= 0 || s.y <= 0;
    if (!boom) for (const e of this.enemies.values()) if (s.y < B.ENEMIES[e.type].height && Math.hypot(e.x - s.x, e.z - s.z) < B.ENEMIES[e.type].r) { boom = true; break; }
    if (!boom) return;
    this.shells.delete(s.id);
    this.emit('boom', { x: s.x, y: Math.max(0.2, s.y), z: s.z, r: s.splash });
    for (const e of [...this.enemies.values()]) {
      const d = Math.hypot(e.x - s.x, e.z - s.z) - B.ENEMIES[e.type].r;
      if (d < s.splash) this.damage(e, s.dmg * (1 - 0.6 * Math.max(0, d) / s.splash), s.owner);
    }
  }

  // ---------- Tårn ----------
  private tickTurret(s: Struct, dt: number) {
    s.cd -= dt; s.look -= dt;
    const def = B.STRUCTS[s.type], range = this.range(s), sx = center(s.x), sz = center(s.z);
    let e = this.enemies.get(s.target);
    if (s.look <= 0 || !e || Math.hypot(e.x - sx, e.z - sz) > range) {
      s.look = 0.25; e = undefined;
      let best = range;
      for (const o of this.enemies.values()) {
        const d = Math.hypot(o.x - sx, o.z - sz) - B.ENEMIES[o.type].r;
        if (d < best) { best = d; e = o; }
      }
      s.target = e?.id ?? 0;
    }
    if (!e) return;
    const y = B.ENEMIES[e.type].height * 0.5;
    let tx = e.x, tz = e.z;
    if (s.type === 'cannon' && e.moving) {
      const t = Math.hypot(tx - sx, tz - sz) / 42;
      tx += Math.sin(e.yaw) * B.ENEMIES[e.type].speed * t; tz += Math.cos(e.yaw) * B.ENEMIES[e.type].speed * t;
    }
    const want = Math.atan2(tx - sx, tz - sz);
    s.yaw = turn(s.yaw, want, (s.type === 'cannon' ? 2.5 : 5) * dt);
    s.pitch = Math.atan2(y - 1.7, Math.max(1, Math.hypot(tx - sx, tz - sz)));
    if (s.cd > 0 || angleDiff(s.yaw, want) > 0.15) return;
    s.cd = 1 / def.rate!;
    const dmg = def.dmg! * B.LEVEL_DMG[s.lvl - 1] * (1 + 0.12 * this.perk(this.owner(s), 'tdmg'));
    this.emit('tshot', { id: s.id, gun: s.type, x: tx, y, z: tz });
    if (s.type === 'mg') this.damage(e, dmg, 0, false, e.x, y, e.z);
    else if (s.type === 'flame') this.flame(sx, sz, s.yaw, range, dmg, 0);
    else this.shell(sx + Math.sin(s.yaw), 1.7, sz + Math.cos(s.yaw), tx, y * 0.5, tz, dmg, def.splash!, 0);
  }

  // ---------- Fiender ----------
  private separate() {
    const list = [...this.enemies.values()];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], ra = B.ENEMIES[a.type].r, rb = B.ENEMIES[b.type].r, r = (ra + rb) * 0.85;
      const dx = b.x - a.x, dz = b.z - a.z, q = dx * dx + dz * dz;
      if (q >= r * r) continue;
      const d = Math.sqrt(q) || 0.01, push = (r - d) * 0.25, wa = rb / (ra + rb), nx = dx / d || 1, nz = dz / d;
      a.x -= nx * push * wa; a.z -= nz * push * wa; b.x += nx * push * (1 - wa); b.z += nz * push * (1 - wa);
    }
  }
  private pos(t: Target): { x: number; z: number; d: (e: Enemy) => number } | null {
    if (t.k === 'core') return { x: 0, z: 0, d: e => coreDistance(e.x, e.z) };
    if (t.k === 'struct') { const s = this.structs.get(t.id); return s ? { x: center(s.x), z: center(s.z), d: e => edgeDistance(e.x, e.z, s.x, s.z) } : null; }
    const p = this.players.get(t.id);
    return p && p.dead <= 0 ? { x: p.x, z: p.z, d: e => Math.hypot(p.x - e.x, p.z - e.z) - B.PLAYER_R } : null;
  }
  /** Er veien rett frem fri for bygg og hindringer? */
  private clear(x0: number, z0: number, x1: number, z1: number) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.7);
    for (let i = 1; i < n; i++) {
      const x = toCell(x0 + (x1 - x0) * i / n), z = toCell(z0 + (z1 - z0) * i / n);
      if (this.grid.blocked(x, z) || this.cells.has(idx(x, z)) || isCore(x, z)) return false;
    }
    return true;
  }
  private choose(e: Enemy): Target | null {
    const d = B.ENEMIES[e.type];
    let best: Target | null = null, bd = d.aggro;
    for (const p of this.players.values()) {
      if (p.dead > 0) continue;
      const q = Math.hypot(p.x - e.x, p.z - e.z);
      if (q < bd && (d.ranged || this.clear(e.x, e.z, p.x, p.z))) { bd = q; best = { k: 'player', id: p.id }; }
    }
    if (d.ranged) {
      for (const s of this.structs.values()) if (B.isGun(s.type)) {
        const q = edgeDistance(e.x, e.z, s.x, s.z) + 1;
        if (q < bd) { bd = q; best = { k: 'struct', id: s.id }; }
      }
      if (coreDistance(e.x, e.z) < d.reach - 1) best ??= { k: 'core' };
    }
    return best;
  }
  private tickEnemy(e: Enemy, dt: number) {
    const d = B.ENEMIES[e.type];
    if (e.burn > 0) { e.burn -= dt; e.hp -= 7 * dt; if (e.hp <= 0) { this.damage(e, 0, e.burnBy); return; } }
    e.cd -= dt;
    if (e.windup > 0) {
      e.windup -= dt; e.moving = false;
      if (e.windup <= 0 && e.hit) this.strike(e, e.hit);
      return;
    }
    const cx = toCell(e.x), cz = toCell(e.z);
    let goal = this.choose(e), gx = 0, gz = 0;
    if (goal) { const p = this.pos(goal)!; gx = p.x; gz = p.z; }
    else {
      const nx = this.grid.blocked(cx, cz) ? -1 : this.grid.next[idx(cx, cz)];
      if (nx >= 0) {
        const x = cellX(nx), z = cellZ(nx), s = this.structAt(x, z);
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
    const v = d.speed * dt;
    e.x += Math.sin(e.yaw) * v; e.z += Math.cos(e.yaw) * v;
    this.pushOut(e, 0.6, (x, z) => !this.grid.blocked(x, z) && !this.cells.has(idx(x, z)) && !isCore(x, z));
  }
  private strike(e: Enemy, t: Target) {
    const d = B.ENEMIES[e.type], p = this.pos(t);
    e.hit = null;
    if (!p) return;
    if (d.ranged) this.emit('eshot', { id: e.id, x: p.x, z: p.z, y: 1.2 });
    else if (p.d(e) > d.reach + d.r * 0.6 + 1) return; // målet rakk å komme seg unna
    if (t.k === 'core') { this.coreHp = Math.max(0, this.coreHp - d.dmg); this.emit('corehit', { dmg: d.dmg }); }
    else if (t.k === 'struct') {
      const s = this.structs.get(t.id)!;
      s.hp -= d.dmg; this.emit('structhit', { id: s.id });
      if (s.hp <= 0) this.removeStruct(s, true);
    } else {
      const q = this.players.get(t.id)!;
      if (d.ranged && this.rand() < 0.35) return; // bom
      q.hp -= d.dmg * (d.boss ? 0.6 : 1); q.hurt = 0;
      this.emit('phit', { pid: q.id, x: e.x, z: e.z });
      if (q.hp <= 0) { q.hp = 0; this.dropGun(q); q.dead = B.RESPAWN; q.input.repair = 0; this.emit('pdead', { pid: q.id }); }
    }
  }

  // ---------- Lagring ----------
  save() {
    return {
      v: 1, wave: this.wave, scrap: Math.floor(this.scrap), coreHp: this.coreHp,
      // Våpen som bæres eller ligger på bakken lagres på tårnet sitt.
      structs: [...this.structs.values()].map(s => ({ type: s.type, x: s.x, z: s.z, hp: s.hp, lvl: s.lvl, owner: s.owner })),
      players: [...this.players.values()].map(p => ({ id: p.id, xp: p.xp, level: p.level, points: p.points, choices: p.choices, perks: p.perks, kills: p.kills })),
    };
  }
  static load(data: Save): Sim {
    if (data?.v !== 1) throw new Error('Ukjent lagringsformat');
    const sim = new Sim(data.wave + 1);
    sim.wave = data.wave; sim.scrap = data.scrap; sim.coreHp = data.coreHp;
    for (const d of data.structs) { const s = sim.addStruct(d.type, d.x, d.z, d.owner); s.lvl = d.lvl; s.hp = d.hp; }
    for (const d of data.players) Object.assign(sim.addPlayer(d.id), { ...d, perks: { ...d.perks }, choices: [...d.choices] });
    for (const p of sim.players.values()) p.hp = sim.maxHp(p);
    return sim;
  }
}
