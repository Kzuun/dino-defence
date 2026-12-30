/** Bildene til alt som kom i versjon 0.6: dyret ditt, handelsmannen, kasting, natt og uvær, rustning, kuppel og mer. */
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import * as B from '../core/balance.ts';
import * as X from '../core/extras.ts';
import { center } from '../core/grid.ts';
import type { Lob, Zone } from '../core/world.ts';
import type { GameEvent } from '../core/sim.ts';
import { shared } from './look.ts';
import { Actor, type View } from './view.ts';

const rnd = (a: number, b: number) => a + Math.random() * (b - a), pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)], C = (h: string) => Color3.FromHexString(h);
const ACID = [C('#b8f23a'), C('#7fd02a'), C('#d8ff6a')], FIRE = [C('#ffd35a'), C('#ff9a2e'), C('#f2561d')], RED = C('#ff5a4a'), GOLD = C('#ffd76a'), CYAN = C('#8fefff'), WHITE = Color3.White(), SMOKE = C('#5a5a58'), RAIN = '#c4d8e8';
export type Figure = 'player' | 'knight' | 'mage' | 'barb';
export const FIGURES: Record<Figure, string> = { player: 'Speider', knight: 'Ridder', mage: 'Trollmann', barb: 'Villmann' };
export const COLORS: Record<string, { name: string; hue: number; css: string }> = { egen: { name: 'Egen farge', hue: -1, css: '#9aa8a2' }, rød: { name: 'Rød', hue: 0, css: '#d8433a' }, oransje: { name: 'Oransje', hue: 28, css: '#e8862e' }, grønn: { name: 'Grønn', hue: 135, css: '#3fae5a' }, blå: { name: 'Blå', hue: 215, css: '#3f7fd8' }, lilla: { name: 'Lilla', hue: 275, css: '#9a5fe0' }, rosa: { name: 'Rosa', hue: 325, css: '#e85fae' } };

export class Extras {
  private lobs = new Map<number, { m: InstancedMesh; ring: Mesh | null }>();
  private pet: Actor | null = null; private petAt = { x: 0, z: 0, yaw: 0, bite: 0 };
  private trader: Actor | null = null; private stall: InstancedMesh | null = null;
  private dome: Mesh; private rings: Mesh[] = []; private pools: Mesh[] = []; private beams: Mesh[] = [];
  /** 0 er dag, 1 er natt. storm er hvor mye uvær det er. */
  night = 0; storm = 0; private flashT = 0; armour: Mesh[] = []; armourKey = ''; private rain = 0;
  constructor(private v: View) {
    const scene = v.scene, dm = new StandardMaterial('kuppel', scene); dm.emissiveColor = C('#5fd0e8'); dm.disableLighting = true; dm.alpha = 0.16; dm.backFaceCulling = false; dm.disableDepthWrite = true;
    this.dome = CreateSphere('sky', { diameter: X.SHIELD.r * 2, segments: 16 }, scene); this.dome.material = dm; this.dome.isPickable = false; this.dome.setEnabled(false);
  }
  private flat(name: string, color: string, alpha: number) { const p = CreatePlane('sky', { size: 2 }, this.v.scene), m = new StandardMaterial(name, this.v.scene); m.emissiveColor = C(color); m.disableLighting = true; m.alpha = alpha; m.disableDepthWrite = true; m.backFaceCulling = false; m.zOffset = -3; p.rotation.x = Math.PI / 2; p.material = m; p.isPickable = false; p.alwaysSelectAsActiveMesh = true; return p; }
  /** Rund flate laget av trekanter, sterkest i midten. Brukes til lys på bakken. */
  private disc(color: string, edge = 0): Mesh {
    const n = 32, pos = [0, 0, 0], col = [1, 1, 1, edge ? 0 : 1], ind: number[] = [], c = C(color); col[0] = c.r; col[1] = c.g; col[2] = c.b;
    for (const r of edge ? [edge, 1] : [1]) for (let i = 0; i < n; i++) { const a = i / n * 6.2832; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); col.push(c.r, c.g, c.b, edge ? (r === 1 ? 1 : 0.2) : 0); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; ind.push(0, 1 + i, 1 + j); if (edge) ind.push(1 + i, 1 + n + i, 1 + n + j, 1 + i, 1 + n + j, 1 + j); }
    const m = new Mesh('sky', this.v.scene); m.setVerticesData('position', pos); m.setVerticesData('color', col); m.setVerticesData('normal', pos.map((_, i) => (i % 3 === 1 ? 1 : 0))); m.setIndices(ind); m.hasVertexAlpha = true; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.alphaIndex = 12;
    const q = new StandardMaterial('lys', this.v.scene); q.emissiveColor = WHITE; q.disableLighting = true; q.alphaMode = edge ? 2 : 1; q.alpha = 0.999; q.disableDepthWrite = true; q.backFaceCulling = false; q.zOffset = -3; q.fogEnabled = false; m.material = q; return m;
  }
  reset() {
    for (const o of this.lobs.values()) { o.m.dispose(); o.ring?.setEnabled(false); } this.lobs.clear(); this.dome.setEnabled(false); this.pet?.show(false); this.trader?.show(false); this.stall?.setEnabled(false); this.night = this.storm = 0; this.sky(0, true);
    for (const r of this.rings) r.setEnabled(false); this.armourKey = '';
  }
  /** Lyset på hele brettet: dag, natt eller uvær. */
  private sky(dt: number, now = false) {
    const v = this.v, sim = v.sim(), want = sim.skyNow(), k = now ? 1 : 1 - Math.exp(-dt * 0.9), was = this.night + this.storm; this.night += ((want === 'natt' ? 1 : 0) - this.night) * k; this.storm += ((want === 'uvær' ? 1 : 0) - this.storm) * k; if (this.flashT > 0) this.flashT -= dt;
    if (!now && was < 0.002 && this.night + this.storm < 0.002 && this.flashT <= 0) return;
    const th = v.theme, n = this.night, s = this.storm, f = this.flashT > 0 ? 1.6 * this.flashT / 0.25 : 0, haze = Color3.Lerp(Color3.Lerp(C(th.haze), C('#0c1626'), n * 0.92), C('#5b6a72'), s * 0.65);
    v.air.diffuse = Color3.Lerp(Color3.Lerp(C(th.ambient), C('#6f8fd0'), n * 0.8), C('#a9bac8'), s * 0.6); v.air.groundColor = Color3.Lerp(C(th.under), C('#1c2436'), n * 0.85); v.air.intensity = th.ambientPower * (1 - 0.26 * n - 0.12 * s) + f; v.sun.intensity = th.sunPower * (1 - 0.68 * n - 0.72 * s) + f * 0.5; v.sun.diffuse = Color3.Lerp(C(th.sun), C('#8fb4ff'), n);
    v.scene.clearColor = Color4.FromColor3(haze); v.scene.fogColor = haze; v.scene.fogStart = th.fog[0] * (1 - 0.35 * s); v.scene.fogEnd = th.fog[1] * (1 - 0.3 * s - 0.15 * n); shared.dim = Math.min(1, n * 0.92 + s * 0.42 - f * 0.2);
    v.heart.range = 11 + 9 * n;
  }
  update(dt: number) {
    const v = this.v, sim = v.sim(), t = shared.time; this.sky(dt);
    // Kastede ting, med ring på bakken der syren lander.
    for (const o of sim.lobs.values()) this.lob(o, dt);
    for (const [id, o] of this.lobs) if (!sim.lobs.has(id)) { o.m.dispose(); if (o.ring) o.ring.setEnabled(false); this.lobs.delete(id); }
    for (const z of sim.zones.values()) this.zone(z, dt);
    const d = sim.dome; this.dome.setEnabled(!!d); if (d) { const a = Math.min(1, (X.SHIELD.time - d.t) * 4, d.t * 2); this.dome.position.set(d.x, 0, d.z); this.dome.scaling.setAll(Math.max(0.01, a)); this.dome.rotation.y = t * 0.4; (this.dome.material as StandardMaterial).alpha = 0.07 + 0.03 * Math.sin(t * 5); for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) { const q = rnd(0, 6.28), u = rnd(0, 1.5); v.glowPuffs.add(d.x + Math.cos(q) * Math.cos(u) * X.SHIELD.r, Math.sin(u) * X.SHIELD.r, d.z + Math.sin(q) * Math.cos(u) * X.SHIELD.r, 0, 0.3, 0, 0.6, 0.18, CYAN, 0, 0, 1); } }
    if (sim.cry > 0) for (const s of sim.structs.values()) if (B.isGun(s.type) && Math.random() < dt * 5) v.glowPuffs.add(center(s.x) + rnd(-0.8, 0.8), rnd(0.3, 1.6), center(s.z) + rnd(-0.8, 0.8), 0, 2, 0, 0.5, 0.2, RED, 0, 0, 1);
    for (const b of sim.bombs) if (b.at - sim.time < 0.5) { const f = (b.at - sim.time) / 0.5; v.tracer(new Vector3(b.x + f * 6, 1 + f * 26, b.z), b.x + f * 7, 3 + f * 28, b.z, 0.14, '#ffd35a', 0.05); }
    this.lights(); this.weather(dt); this.animal(dt); this.merchant(dt); this.wounds(dt); this.outfit();
  }
  private lob(o: Lob, dt: number) {
    const v = this.v; let e = this.lobs.get(o.id);
    if (!e) {
      const m = v.models.thing(o.kind === 'stone' ? 'steinkule' : o.kind === 'acid' ? 'syre' : o.kind); m.scaling.setAll(o.kind === 'stone' ? 1.2 : o.kind === 'acid' ? 1 : 1.5); let ring: Mesh | null = null;
      if (o.kind === 'acid') { ring = this.rings.find(r => !r.isEnabled()) ?? null; if (!ring) this.rings.push(ring = this.disc('#c8ff3a', 0.86)); ring.setEnabled(true); ring.position.set(o.tx, 0.09, o.tz); ring.scaling.set(o.splash, 1, o.splash); }
      this.lobs.set(o.id, e = { m, ring });
    }
    e.m.position.set(o.x, Math.max(0.15, o.y), o.z); e.m.rotation.x += dt * 7; e.m.rotation.z += dt * 4;
    if (e.ring) (e.ring.material as StandardMaterial).alpha = 0.55 + 0.4 * Math.sin(shared.time * 16);
    if (o.kind === 'acid' && Math.random() < dt * 40) v.glowPuffs.add(o.x, o.y, o.z, 0, -0.5, 0, 0.35, 0.3, pick(ACID), 0, 0.2, 0.8); else if (o.kind === 'molotov' || o.kind === 'flare') v.glowPuffs.add(o.x, o.y, o.z, 0, 0.4, 0, 0.3, 0.35, o.kind === 'flare' ? RED : FIRE[1], 0, 0.2, 0.9); else if (o.kind !== 'acid' && Math.random() < dt * 25) v.smoke.add(o.x, o.y, o.z, 0, 0.2, 0, 0.6, 0.2, SMOKE, 0, 1.5, 0.35);
  }
  private zone(z: Zone, dt: number) {
    const v = this.v, near = Math.hypot(z.x - v.px, z.z - v.pz) < 60; if (!near) return;
    if (z.kind === 'fire') { const n = Math.min(4, z.r * z.r * 9 * dt); for (let i = 0; i < n || Math.random() < n - i; i++) { const a = rnd(0, 6.28), r = Math.sqrt(Math.random()) * z.r; v.glowPuffs.add(z.x + Math.cos(a) * r, 0.15, z.z + Math.sin(a) * r, rnd(-0.3, 0.3), rnd(1.4, 3.2), rnd(-0.3, 0.3), rnd(0.35, 0.7), rnd(0.5, 1), pick(FIRE), 0, 0.3, 0.8); if (i > 3) break; } if (Math.random() < dt * 5) v.smoke.add(z.x + rnd(-1, 1), 1.4, z.z + rnd(-1, 1), 0.3, 1.4, 0, 1.6, 0.7, SMOKE, -0.1, 1.6, 0.4); v.light(z.x, 1.4, z.z, 1.6 + Math.random() * 0.4, FIRE[1]); }
    else { for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) v.glowPuffs.add(z.x, 0.3, z.z, rnd(-1.4, 1.4), rnd(1, 4), rnd(-1.4, 1.4), rnd(0.3, 0.8), 0.2, Math.random() < 0.6 ? RED : GOLD, 4, 0, 1); v.glowPuffs.add(z.x, 0.4, z.z, 0, 0, 0, 0.06, 1.3, RED, 0, 0, 0.7); if (Math.random() < dt * 9) v.smoke.add(z.x, 0.6, z.z, 0.4, 1.8, 0.1, 2, 0.6, C('#d88a80'), -0.1, 2, 0.35); v.light(z.x, 2, z.z, 2.4 + Math.random() * 0.5, RED); }
  }
  /** Lys fra kastere, fakler og nødbluss: flekker på bakken og kjegler i lufta. */
  private lights() {
    const v = this.v, sim = v.sim(), dark = this.night, t = shared.time; let p = 0, b = 0;
    const pool = (x: number, z: number, r: number, a: number, warm = true) => { if (a < 0.02 || Math.hypot(x - v.px, z - v.pz) > 70) return; const i = p; void warm; let m = this.pools[i]; if (!m) this.pools.push(m = this.disc('#ffd9a0')); m.setEnabled(true); m.position.set(x, 0.07 + i * 0.0007, z); m.scaling.set(r, 1, r); (m.material as StandardMaterial).alpha = a; p++; };
    for (const s of sim.lamps) { const x = center(s.x), z = center(s.z), a = t * 0.5 + s.id, r = sim.range(s); let tx = x + Math.sin(a) * r * 0.6, tz = z + Math.cos(a) * r * 0.6, best = r; for (const e of sim.enemies.values()) { const d = Math.hypot(e.x - x, e.z - z); if (!e.under && d < best) { best = d; tx = e.x; tz = e.z; } }
      const w = this.aim.get(s.id) ?? { x: tx, z: tz }; w.x += (tx - w.x) * 0.08; w.z += (tz - w.z) * 0.08; this.aim.set(s.id, w); const on = Math.max(dark, 0.22); pool(w.x, w.z, 3.6, on * 0.5); pool(x, z, r, dark * 0.2);
      let m = this.beams[b]; if (!m) { m = CreateCylinder('sky', { height: 1, diameterTop: 0.35, diameterBottom: 5, tessellation: 18, cap: 0 }, v.scene); m.bakeTransformIntoVertices(m.computeWorldMatrix()); const P = m.getVerticesData('position')!, col: number[] = []; for (let i = 0; i < P.length; i += 3) col.push(1, 0.9, 0.7, P[i + 1] > 0 ? 0.55 : 0.02); m.setVerticesData('color', col); m.hasVertexAlpha = true; m.material = this.pools[0]?.material?.clone('stråle') ?? null; if (m.material) (m.material as StandardMaterial).zOffset = 0; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.alphaIndex = 14; this.beams.push(m); }
      m.setEnabled(true); const from = new Vector3(x, 2.75, z), to = new Vector3(w.x, 0.05, w.z), len = Vector3.Distance(from, to); m.position = from.add(to).scale(0.5); m.scaling.set(1, len, 1); const dir = to.subtract(from).normalize(); m.rotation.set(0, 0, 0); m.rotation.x = Math.acos(-dir.y) * -1; m.rotation.y = Math.atan2(dir.x, dir.z); (m.material as StandardMaterial).alpha = on * 0.45; b++; }
    if (dark > 0.05) for (const s of sim.structs.values()) if (s.type === 'gate') { const x = center(s.x), z = center(s.z), along = sim.gateAlongX(s.x, s.z), q = 1; pool(x, z, 5, dark * (0.34 + 0.05 * Math.sin(t * 9 + s.id))); for (const k of [q, -q]) if (Math.random() < 0.35 && Math.hypot(x - v.px, z - v.pz) < 45) v.glowPuffs.add(x + (along ? k * 0.9 : 0), 2.5, z + (along ? 0 : k * 0.9), rnd(-0.1, 0.1), rnd(0.7, 1.6), rnd(-0.1, 0.1), rnd(0.25, 0.5), rnd(0.25, 0.45), pick(FIRE), 0, 0.2, 0.9); }
    if (dark > 0.05) { pool(sim.grid.forge.x, sim.grid.forge.z, 6, dark * 0.4); for (const f of sim.zones.values()) pool(f.x, f.z, f.r, dark * 0.45); pool(v.px, v.pz, 4.5, dark * 0.16); }
    for (let i = p; i < this.pools.length; i++) this.pools[i].setEnabled(false); for (let i = b; i < this.beams.length; i++) this.beams[i].setEnabled(false);
  }
  private aim = new Map<number, { x: number; z: number }>();
  private weather(dt: number) {
    if (this.storm < 0.1) return; const v = this.v, cam = v.scene.activeCamera!.position; this.rain += 900 * dt * this.storm * (v.quality === 'lav' ? 0.35 : 1);
    for (; this.rain >= 1; this.rain--) { const a = Math.atan2(v.pz - cam.z, v.px - cam.x) + rnd(-1.1, 1.1), d = rnd(4, 20), x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d, y = rnd(0, 5); v.tracer(new Vector3(x, cam.y + 3 - y + 1.6, z), x + 0.35, cam.y + 3 - y, z, 0.02, RAIN, 0.07); if (Math.random() < 0.12) v.smoke.add(x, 0.1, z, 0, 0.6, 0, 0.2, 0.18, WHITE, 0, 1, 0.3); }
    if (this.storm > 0.8 && Math.random() < dt * 0.09) { this.flashT = 0.25; v.sfx.play('thunder', rnd(-60, 60), rnd(-60, 60)); }
  }
  private animal(dt: number) {
    const v = this.v, p = v.sim().players.get(v.me), t = p?.pet; if (!t) { this.pet?.show(false); return; }
    if (!this.pet) { this.pet = new Actor(v.models, 'pet', 0.27); for (const m of this.pet.meshes) v.cast(m); this.petAt = { x: t.x, z: t.z, yaw: t.yaw, bite: 0 }; }
    const o = this.petAt, k = 1 - Math.exp(-dt * 16); if (Math.hypot(t.x - o.x, t.z - o.z) > 6) { o.x = t.x; o.z = t.z; } o.x += (t.x - o.x) * k; o.z += (t.z - o.z) * k; o.yaw = t.yaw; o.bite -= dt;
    if (!this.pet.root.isEnabled()) this.pet.root.setEnabled(true);
    this.pet.root.position.set(o.x, 0, o.z); this.pet.root.rotation.y = o.yaw; if (t.down > 0) { this.pet.play('Death', false, 1.4); return; }
    this.pet.play(o.bite > 0 ? 'Attack' : t.moving ? 'Run' : 'Idle', true, o.bite > 0 ? 1.7 : t.moving ? 1.35 : 1); if (p!.fed && Math.random() < dt * 6) v.glowPuffs.add(o.x + rnd(-0.5, 0.5), 1.2, o.z + rnd(-0.5, 0.5), 0, 1, 0, 0.6, 0.18, GOLD, 0, 0, 1);
  }
  private merchant(dt: number) {
    const v = this.v, t = v.sim().trader; if (!t) { if (this.stall?.isEnabled()) { this.stall.setEnabled(false); this.trader?.show(false); } return; }
    if (!this.trader) { this.trader = new Actor(v.models, 'mage', 0.92); void v.models.dress(this.trader, 'mage', 28); for (const m of this.trader.meshes) v.cast(m); this.stall = v.models.stall(); v.cast(this.stall); }
    const yaw = Math.atan2(-t.x, -t.z); if (!this.stall!.isEnabled()) { this.stall!.setEnabled(true); this.trader.show(true); for (let i = 0; i < 24; i++) v.smoke.add(t.x + rnd(-1, 1), rnd(0.2, 1.6), t.z + rnd(-1, 1), rnd(-1, 1), rnd(0.2, 1.4), rnd(-1, 1), 1, 0.8, WHITE, -0.1, 1.2, 0.5); }
    this.stall!.position.set(t.x, 0, t.z); this.stall!.rotation.y = yaw; this.trader.root.position.set(t.x - Math.sin(yaw) * 0.55, 0, t.z - Math.cos(yaw) * 0.55); const near = Math.hypot(v.px - t.x, v.pz - t.z) < 8; this.trader.root.rotation.y = near ? Math.atan2(v.px - t.x, v.pz - t.z) : yaw; this.trader.play('Idle'); this.trader.arms(near ? 'Interact' : ''); if (Math.random() < dt * 6) v.glowPuffs.add(t.x + rnd(-1, 1), rnd(1, 2.4), t.z + rnd(-1, 1), 0, 0.5, 0, 0.9, 0.13, GOLD, 0, 0, 1);
  }
  /** Røyk og sprekker når kjernen er skadet. */
  private wounds(dt: number) {
    const v = this.v, sim = v.sim(), f = sim.coreHp / sim.coreMax(); v.crystal.scaling.setAll(0.75 + 0.25 * Math.min(1, f * 1.3)); if (f > 0.7) return; const bad = 1 - f / 0.7;
    if (Math.random() < dt * (3 + bad * 14)) v.smoke.add(rnd(-1.5, 1.5), rnd(2, 4), rnd(-1.5, 1.5), 0.4, 1.8, 0.1, 2.2, 0.9, SMOKE, -0.1, 1.8, 0.5); if (f < 0.4 && Math.random() < dt * 30) { const a = pick([0.785, 2.356, 3.927, 5.498]); v.glowPuffs.add(Math.cos(a) * 1.6, rnd(0.4, 3.6), Math.sin(a) * 1.6, 0, 1.8, 0, 0.5, 0.6, pick(FIRE), 0, 0.3, 0.9); } if (Math.random() < dt * bad * 3) v.lightning(new Vector3(rnd(-0.4, 0.4), 2.2, rnd(-0.4, 0.4)), rnd(-1.6, 1.6), rnd(0.6, 3.8), rnd(-1.6, 1.6), '#8fefff', 0.035, 0.12);
  }
  /** Rustning, støvler og hansker fra smia synes på figuren. */
  outfit() {
    const v = this.v, sim = v.sim(), p = sim.players.get(v.me), a = v.player; if (!p || !a) return; const n = sim.gear(p, 'armor'), b = sim.gear(p, 'boots'), g = sim.gear(p, 'gloves'), belt = sim.gear(p, 'belt'), key = [v.figure, n, b, g, belt].join(); if (key === this.armourKey) return; this.armourKey = key;
    for (const m of this.armour) { v.cast(m, false); m.dispose(); } this.armour = []; const nodes = a.root.getChildTransformNodes(false), put = (bone: string, m: Mesh | null) => { const q = nodes.find(x => x.name === bone); if (!m) return; if (!q) { m.dispose(); return; } m.parent = q; this.armour.push(m); v.cast(m); };
    if (n) { put('chest', v.models.plate('bryst', n)); for (const s of ['l', 'r']) put('upperarm.' + s, v.models.plate('skulder', n)); } if (n > 2) put('head', v.models.plate('krage', n));
    if (b) for (const s of ['l', 'r']) put('lowerleg.' + s, v.models.plate('støvel', b)); if (g) for (const s of ['l', 'r']) put('lowerarm.' + s, v.models.plate('hanske', g)); if (belt) put('hips', v.models.plate('belte', 1));
  }
  event(e: GameEvent, me: number) {
    const v = this.v, { sfx } = v;
    const ring = (x: number, z: number, r: number, cols: Color3[], up = 1.5) => { for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; v.glowPuffs.add(x + Math.cos(a) * 0.5, 0.4, z + Math.sin(a) * 0.5, Math.cos(a) * r * 1.9, up, Math.sin(a) * r * 1.9, 0.55, 0.26, pick(cols), 0, 0.3, 0.8); } };
    switch (e.t) {
      case 'roll': sfx.play('roll'); for (let i = 0; i < 8; i++) v.smoke.add(v.px, 0.2, v.pz, rnd(-1.5, 1.5), 0.6, rnd(-1.5, 1.5), 0.6, 0.5, C('#b9a887'), 0, 1.4, 0.5); break;
      case 'dodge': sfx.play('dodge'); v.note('Unna!', v.px, 2.4, v.pz, 'good'); break;
      case 'melee': v.meleeT = 0.34; sfx.play(e.n ? 'smack' : 'swing'); v.player.arms('2H_Melee_Attack_Slice', false, 2.2, true); if (e.n) v.shake = Math.max(v.shake, 0.25); break;
      case 'throw': v.throwT = 0.4; sfx.play('swing'); v.player.arms('Throw', false, 2.4, true); break;
      case 'splash': if (e.kind === 'acid') { sfx.play('acid', e.x, e.z); for (let i = 0; i < 18; i++) { const a = rnd(0, 6.28), u = rnd(0.5, 3); v.glowPuffs.add(e.x, 0.2, e.z, Math.cos(a) * u, rnd(1.5, 4.5), Math.sin(a) * u, rnd(0.3, 0.7), rnd(0.2, 0.5), pick(ACID), 9, 0, 0.9); } } else if (e.kind === 'fire') { sfx.play('flame', e.x, e.z); sfx.play('glass', e.x, e.z); ring(e.x, e.z, e.r, FIRE); } else sfx.play('flare', e.x, e.z); break;
      case 'spit': { const q = v.enemies.get(e.id); if (q) { q.attack = 0.6; sfx.play('spitter', q.x, q.z); } break; }
      case 'hurl': { const s = v.structs.get(e.id); if (s) { s.pop = 1; s.kick = 1; } const q = v.sim().structs.get(e.id); if (q) sfx.play('hurl', center(q.x), center(q.z)); break; }
      case 'mark': { const q = v.enemies.get(e.id), s = v.sim().enemies.get(e.id); if (q && s) { const h = B.ENEMIES[s.type].height + 0.5; for (let i = 0; i < 6; i++) { const a = i * 1.047; v.glowPuffs.add(q.x + Math.cos(a) * 0.45, h, q.z + Math.sin(a) * 0.45, 0, 0, 0, 0.7, 0.16, FIRE[1], 0, 0, 1); } } break; }
      case 'stagger': { const q = v.enemies.get(e.id); if (q) { q.flinch = 1.6; for (let i = 0; i < 4; i++) v.glowPuffs.add(q.x + rnd(-0.3, 0.3), 2.2, q.z + rnd(-0.3, 0.3), rnd(-0.6, 0.6), 0.3, rnd(-0.6, 0.6), 0.6, 0.18, GOLD, 0, 0, 1); } break; }
      case 'ability': sfx.play(e.k); if (e.k === 'cry') ring(v.px, v.pz, 7, [RED, GOLD], 2); else if (e.k === 'shield') ring(v.px, v.pz, X.SHIELD.r, [CYAN], 2); else ring(e.x, e.z, X.STRIKE.r, [RED], 0.5); break;
      case 'bolt': v.lightning(new Vector3(e.x + rnd(-3, 3), 34, e.z + rnd(-3, 3)), e.x, 0.1, e.z, '#e4ecff', 0.22, 0.25); this.flashT = 0.25; sfx.play('thunder', e.x, e.z); break;
      case 'bite': this.petAt.bite = 0.55; sfx.play('bite', this.petAt.x, this.petAt.z); break;
      case 'petdown': sfx.play('petdown', this.petAt.x, this.petAt.z); break; case 'petup': case 'hatched': sfx.play('pet'); ring(v.px, v.pz, 2, [GOLD, CYAN], 3); break; case 'pet': sfx.play('pet'); break;
      case 'phase': sfx.play('king', e.x * 0.5, e.z * 0.5); ring(e.x, e.z, 8, [C('#c98aff'), RED], 1); v.shake = 0.8; break;
      case 'gold': sfx.play('gold'); for (let i = 0; i < 50; i++) v.glowPuffs.add(e.x, 1, e.z, rnd(-4, 4), rnd(3, 8), rnd(-4, 4), rnd(0.7, 1.3), 0.22, GOLD, 9, 0, 1); v.note(`+${e.scrap} skrap, +${e.bones} bein`, e.x, 2.6, e.z, 'gold'); break;
      case 'fled': for (let i = 0; i < 16; i++) v.smoke.add(e.x, 0.6, e.z, rnd(-2, 2), rnd(0.4, 2), rnd(-2, 2), 0.9, 0.7, WHITE, 0, 1.5, 0.6); break;
      case 'combo': sfx.play('combo', e.x, e.z); v.note(e.text, e.x, 2.8, e.z, 'combo'); break;
      case 'spec': case 'fixed': case 'bought': case 'quest': case 'award': sfx.play(e.t === 'quest' || e.t === 'award' ? 'award' : 'upgrade'); break;
      case 'undone': case 'moved': sfx.play(e.t === 'undone' ? 'sell' : 'place'); break; case 'trader': sfx.play('trader'); break;
    }
    void me;
  }
}
