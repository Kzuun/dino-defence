/** Viser spillets tilstand i 3D. Leser fra Sim, endrer den aldri. */
import type { Scene } from '@babylonjs/core/scene';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { AnimationGroupMask, AnimationGroupMaskMode } from '@babylonjs/core/Animations/animationGroupMask';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import '@babylonjs/core/Animations/animatable';
import * as B from '../core/balance.ts';
import { GUNS, type GunId, type WeaponDef } from '../core/arsenal.ts';
import { MUZZLE, wallHeight } from './shapes.ts';
import { cellX, cellZ, center, laneDistance, noise, rng, N } from '../core/grid.ts';
import type { Enemy, GameEvent, Item, Player, Shell, Sim, Struct } from '../core/sim.ts';
import { matrix, Models } from './models.ts';
import type { Sfx } from './sfx.ts';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const lerpAngle = (a: number, b: number, t: number) => { let d = (b - a) % 6.283185; if (d > Math.PI) d -= 6.283185; if (d < -Math.PI) d += 6.283185; return a + d * t; };
/** Siktestillingen fra KayKit peker armene skrått. Dette retter dem opp. */
let TWIST = -0.6;
const SCALE: Record<B.EnemyType, number> = { raptor: 0.34, trike: 0.34, trex: 0.36, raider: 0.85 };
const UPPER = ['spine', 'chest', 'head', 'upperarm.l', 'lowerarm.l', 'wrist.l', 'hand.l', 'handslot.l', 'upperarm.r', 'lowerarm.r', 'wrist.r', 'hand.r', 'handslot.r'];

/** Små fargede biter til røyk, ild, gnister og blod. Alt tegnes i ett kall. */
class Bits {
  private n = 0;
  private readonly max = 900;
  private p = new Float32Array(this.max * 10); // x y z vx vy vz liv maks str tyngde
  private rgb = new Float32Array(this.max * 3);
  private mats = new Float32Array(this.max * 16);
  private cols = new Float32Array(this.max * 4);
  private mesh: Mesh;
  constructor(scene: Scene, m: Models) {
    this.mesh = CreateBox('biter', { size: 1 }, scene); this.mesh.material = m.glow; this.mesh.isPickable = false; this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.thinInstanceSetBuffer('matrix', this.mats, 16, false); this.mesh.thinInstanceSetBuffer('color', this.cols, 4, false); this.mesh.thinInstanceCount = 0;
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: Color3, g = 0) {
    const i = this.n < this.max ? this.n++ : Math.floor(Math.random() * this.max);
    this.p.set([x, y, z, vx, vy, vz, life, life, size, g], i * 10); this.rgb.set([color.r, color.g, color.b], i * 3);
  }
  update(dt: number) {
    const { p, mats, cols, rgb } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * 10;
      p[o + 6] -= dt;
      if (p[o + 6] <= 0) { this.n--; p.copyWithin(o, this.n * 10, this.n * 10 + 10); rgb.copyWithin(i * 3, this.n * 3, this.n * 3 + 3); i--; continue; }
      p[o + 4] -= p[o + 9] * dt;
      p[o] += p[o + 3] * dt; p[o + 1] += p[o + 4] * dt; p[o + 2] += p[o + 5] * dt;
      if (p[o + 1] < 0.05) { p[o + 1] = 0.05; p[o + 3] *= 0.8; p[o + 5] *= 0.8; }
      const s = p[o + 8] * Math.min(1, p[o + 6] / p[o + 7] * 1.6), m = i * 16;
      mats.fill(0, m, m + 16); mats[m] = mats[m + 5] = mats[m + 10] = s; mats[m + 15] = 1; mats[m + 12] = p[o]; mats[m + 13] = p[o + 1]; mats[m + 14] = p[o + 2];
      cols[i * 4] = rgb[i * 3]; cols[i * 4 + 1] = rgb[i * 3 + 1]; cols[i * 4 + 2] = rgb[i * 3 + 2]; cols[i * 4 + 3] = 1;
    }
    this.mesh.thinInstanceCount = this.n; this.mesh.isVisible = this.n > 0;
    if (this.n) { this.mesh.thinInstanceBufferUpdated('matrix'); this.mesh.thinInstanceBufferUpdated('color'); }
  }
}
const FIRE = ['#ffd35a', '#ff9a2e', '#f2561d'].map(h => Color3.FromHexString(h)), SMOKE = ['#5a5a58', '#7a7a76'].map(h => Color3.FromHexString(h));
const BLOOD = Color3.FromHexString('#a8352c'), SPARK = Color3.FromHexString('#ffe9a0'), DUST = Color3.FromHexString('#b9a887'), CYAN = Color3.FromHexString('#8fefff'), GREEN = Color3.FromHexString('#8fe07a'), BROWN = Color3.FromHexString('#7c573a');
const FROST = ['#dff8ff', '#a9e4f7', '#ffffff'].map(h => Color3.FromHexString(h));
/** Farge på lyset fra energivåpen. */
const LOOK: Record<string, string> = { laser: '#ff6a5a', tesla: '#c9a8ff', plasma: '#7dff9a', railgun: '#8fefff', crossbow: '#e8dcc0' };
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

class Actor {
  root: TransformNode; anims = new Map<string, AnimationGroup>(); current = ''; upper = ''; nodes: any[]; meshes: any[]; hand: TransformNode | undefined;
  private spine: TransformNode | undefined; private rest = new Quaternion(); private set = new Quaternion();
  constructor(m: Models, kind: B.EnemyType | 'player', scale: number, shadow: ShadowGenerator | null) {
    const inst = m.assets[kind].instantiateModelsToScene(n => n, false, { doNotInstantiate: true });
    this.root = new TransformNode(kind); this.nodes = inst.rootNodes;
    for (const n of inst.rootNodes) n.parent = this.root;
    this.root.scaling.setAll(scale);
    this.meshes = this.root.getChildMeshes();
    for (const x of this.meshes) shadow?.addShadowCaster(x, false);
    this.hand = this.root.getChildTransformNodes(false).find(n => n.name === 'handslot.r');
    this.spine = this.root.getChildTransformNodes(false).find(n => n.name === 'spine');
    for (const g of inst.animationGroups) {
      g.stop(); g.enableBlending = true; g.blendingSpeed = 0.12; this.anims.set(g.name, g);
      if (kind === 'player' || kind === 'raider') {
        const upper = g.name.startsWith('2H_') || g.name === 'Interact';
        if (g.name !== 'Death_A') g.mask = new AnimationGroupMask(UPPER, upper ? AnimationGroupMaskMode.Include : AnimationGroupMaskMode.Exclude);
      }
    }
  }
  /** Vrir overkroppen etter at animasjonen er lagt på, slik at armene peker rett frem. */
  twist(yaw: number, pitch: number) {
    const q = this.spine?.rotationQuaternion; if (!q) return;
    if (!q.equals(this.set)) this.rest.copyFrom(q); // animasjonen har satt en ny stilling
    this.rest.multiplyToRef(Quaternion.RotationYawPitchRoll(yaw, pitch, 0), this.set); q.copyFrom(this.set);
    this.spine!.computeWorldMatrix(true); for (const n of this.spine!.getChildTransformNodes(false)) n.computeWorldMatrix(true);
  }
  play(name: string, loop = true, speed = 1) {
    if (this.current !== name) { this.anims.get(this.current)?.stop(); this.current = name; this.anims.get(name)?.start(loop, speed); }
    const g = this.anims.get(name); if (g) g.speedRatio = speed;
  }
  arms(name: string, loop = true, speed = 1, restart = false) {
    if (this.upper === name && !restart) return;
    if (this.upper) this.anims.get(this.upper)?.stop();
    this.upper = name; if (name) this.anims.get(name)?.start(loop, speed);
  }
  show(on: boolean) { this.root.setEnabled(on); if (!on) { for (const g of this.anims.values()) g.stop(); this.current = this.upper = ''; } }
}
interface EView { a: Actor; x: number; z: number; yaw: number; attack: number; gun?: InstancedMesh }
interface SView { links: number; leaves: TransformNode[]; swing: number; base: InstancedMesh; pivot: TransformNode | null; gun: InstancedMesh | null; lvl: number; hasGun: boolean; kick: number; yaw: number; drop: number }

export class View {
  models: Models;
  bits: Bits;
  shadow: ShadowGenerator | null = null;
  sun: DirectionalLight;
  private enemies = new Map<number, EView>();
  private pool = new Map<B.EnemyType, EView[]>();
  private corpses: { v: EView; type: B.EnemyType; t: number }[] = [];
  private structs = new Map<number, SView>();
  private shells = new Map<number, InstancedMesh>();
  private items = new Map<number, InstancedMesh>();
  private tracers: { m: InstancedMesh; t: number }[] = [];
  private bars: Mesh; private barMats = new Float32Array(400 * 16); private barCols = new Float32Array(400 * 4);
  player!: Actor;
  private playerGun: InstancedMesh | null = null; private playerGunKey = '';
  private me = 1; private aimAt = new Vector3(0, 1, -30); private gunTip = new Vector3();
  px = 0; py = 0; pz = -8; pyaw = Math.PI;
  crystal!: Mesh;
  ghost!: Mesh; ghostMat!: StandardMaterial; ring!: Mesh; area!: Mesh; mark!: Mesh;
  shake = 0;
  damageText = (_x: number, _y: number, _z: number, _n: number, _crit: boolean) => {};

  constructor(private scene: Scene, private sim: () => Sim, private sfx: Sfx, private low: boolean) {
    this.models = new Models(scene);
    scene.clearColor = Color4.FromHexString('#a9cfd6ff'); scene.fogMode = 3; scene.fogColor = Color3.FromHexString('#a9cfd6'); scene.fogStart = 55; scene.fogEnd = 150;
    const sky = new HemisphericLight('himmel', new Vector3(0.2, 1, 0.1), scene); sky.intensity = 0.85; sky.groundColor = Color3.FromHexString('#7d8a70'); sky.diffuse = Color3.FromHexString('#dcecf2');
    this.sun = new DirectionalLight('sol', new Vector3(-0.55, -1, 0.42).normalize(), scene); this.sun.intensity = 0.95; this.sun.diffuse = Color3.FromHexString('#fff0d0');
    this.sun.autoUpdateExtends = false; this.sun.orthoLeft = -34; this.sun.orthoRight = 34; this.sun.orthoTop = 34; this.sun.orthoBottom = -34; this.sun.shadowMinZ = 1; this.sun.shadowMaxZ = 130;
    if (!low) {
      const s = this.shadow = new ShadowGenerator(2048, this.sun); s.usePercentageCloserFiltering = true; s.filteringQuality = ShadowGenerator.QUALITY_MEDIUM; s.bias = 0.004; s.normalBias = 0.03; s.setDarkness(0.25);
    }
    this.bits = new Bits(scene, this.models);
    this.bars = CreatePlane('liv', { size: 1 }, scene); this.bars.material = this.models.glow; this.models.glow.backFaceCulling = false; this.bars.isPickable = false; this.bars.alwaysSelectAsActiveMesh = true; this.bars.renderingGroupId = 1;
    this.bars.thinInstanceSetBuffer('matrix', this.barMats, 16, false); this.bars.thinInstanceSetBuffer('color', this.barCols, 4, false); this.bars.thinInstanceCount = 0;
    this.world();
    this.buildUi();
    scene.onAfterAnimationsObservable.add(() => this.pose());
  }

  private world() {
    const { scene, models } = this, grid = this.sim().grid, r = rng(3);
    // Bakke: fargede trekanter, flat der man spiller og kupert utenfor.
    const size = 84, step = 2, pos: number[] = [], col: number[] = [], ind: number[] = [], nor: number[] = [];
    const y = (x: number, z: number) => { const e = Math.max(Math.abs(x), Math.abs(z)) - 60; return e <= 0 ? 0 : noise(x * 0.05, z * 0.05) * e * 0.35; };
    const grass = [Color3.FromHexString('#7fa65a'), Color3.FromHexString('#6f9950'), Color3.FromHexString('#8bb065')], dirt = Color3.FromHexString('#b89a6c'), base = Color3.FromHexString('#a39a82');
    for (let x = -size; x < size; x += step) for (let z = -size; z < size; z += step) for (const t of [[[0, 0], [0, 1], [1, 1]], [[0, 0], [1, 1], [1, 0]]]) {
      const v = t.map(([a, b]) => new Vector3(x + a * step, y(x + a * step, z + b * step), z + b * step));
      const c = v[0].add(v[1]).add(v[2]).scale(1 / 3), cx = c.x / 2, cz = c.z / 2, lane = laneDistance(cx, cz) + (noise(cx * 0.6, cz * 0.6) - 0.5) * 2.4, d = Math.hypot(cx, cz) + (noise(cx * 0.7, cz * 0.7) - 0.5) * 2;
      let k = Color3.Lerp(grass[Math.floor(r() * 3)], grass[1], 0.5).scale(0.88 + noise(cx * 0.2, cz * 0.2) * 0.24);
      if (lane < 2.2) k = Color3.Lerp(k, dirt, 0.8); if (d < 4.5) k = Color3.Lerp(k, base, 0.75);
      const n = Vector3.Cross(v[1].subtract(v[0]), v[2].subtract(v[0])).normalize(); if (n.y < 0) n.scaleInPlace(-1);
      for (const p of v) { ind.push(pos.length / 3); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); col.push(k.r, k.g, k.b, 1); }
    }
    const vd = new VertexData(); vd.positions = pos; vd.indices = ind; vd.normals = nor; vd.colors = col;
    const ground = new Mesh('bakke', scene); vd.applyToMesh(ground); ground.material = models.mat.clone('bakke'); ground.material!.backFaceCulling = false; ground.receiveShadows = true; ground.isPickable = false; ground.freezeWorldMatrix();

    // Skog og stein, delt i felt slik at det som er bak kameraet ikke tegnes.
    const shapes = [...models.trees(), models.rock(), models.fern()], chunks = new Map<string, number[]>();
    const put = (shape: number, x: number, z: number, s: number) => { const k = `${shape},${Math.floor(x / 30)},${Math.floor(z / 30)}`; let a = chunks.get(k); if (!a) chunks.set(k, a = []); a.push(...matrix(x, y(x, z), z, r() * 6.28, s, s * (0.9 + r() * 0.3)).asArray()); };
    grid.solid.forEach((kind, i) => {
      if (!kind) return;
      const x = center(cellX(i)) + (r() - 0.5) * 0.7, z = center(cellZ(i)) + (r() - 0.5) * 0.7;
      if (kind === 2) put(3, x, z, 0.9 + r() * 0.35); else { const n = noise(x * 0.06 + 9, z * 0.06); put(n < 0.42 ? 0 : n < 0.62 ? 1 : 2, x, z, 0.85 + r() * 0.5); }
    });
    for (let i = 0; i < 420; i++) { const x = (r() - 0.5) * 160, z = (r() - 0.5) * 160; if (Math.max(Math.abs(x), Math.abs(z)) > 61) put(Math.floor(r() * 3), x, z, 1 + r() * 0.8); }
    for (let i = 0; i < 420; i++) { const x = (r() - 0.5) * 116, z = (r() - 0.5) * 116; if (Math.hypot(x, z) > 12 && laneDistance(x / 2, z / 2) > 1.6) put(4, x, z, 0.7 + r() * 0.7); }
    for (const [k, list] of chunks) {
      const shape = +k.split(',')[0], m = shapes[shape].clone('skog'); m.makeGeometryUnique();
      m.thinInstanceSetBuffer('matrix', new Float32Array(list), 16, true); m.thinInstanceRefreshBoundingInfo(); m.isPickable = false; m.receiveShadows = false;
      if (shape < 4) this.shadow?.addShadowCaster(m);
    }
    shapes.forEach(s => s.setEnabled(false));
    const mt = models.mountain(), ms: number[] = [];
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + r() * 0.2, d = 112 + r() * 22; ms.push(...matrix(Math.cos(a) * d, -1, Math.sin(a) * d, r() * 6, 1.3 + r() * 1.2).asArray()); }
    mt.thinInstanceSetBuffer('matrix', new Float32Array(ms), 16, true); mt.alwaysSelectAsActiveMesh = true;
    const far = CreateGround('fjern', { width: 500, height: 500 }, scene); far.position.y = -0.6; const fm = new StandardMaterial('fjern', scene); fm.diffuseColor = Color3.FromHexString('#6f9950'); fm.specularColor = Color3.Black(); far.material = fm; far.isPickable = false;
    const core = models.core(); this.crystal = core.crystal; core.base.receiveShadows = true; this.shadow?.addShadowCaster(core.base);
  }
  private buildUi() {
    const { scene, models } = this;
    this.ghostMat = new StandardMaterial('omriss', scene); this.ghostMat.alpha = 0.55; this.ghostMat.disableLighting = true;
    this.ghost = CreateBox('omriss', { width: 1.95, height: 1.7, depth: 1.95 }, scene); this.ghost.material = this.ghostMat; this.ghost.isPickable = false;
    this.ring = CreateTorus('rekkevidde', { diameter: 2, thickness: 0.012, tessellation: 64 }, scene); this.ring.material = models.glow; this.ring.isPickable = false;
    this.mark = this.models.merge('ramme', [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([x, z]) => models.box(z ? 2.2 : 0.1, 0.1, x ? 2.2 : 0.1, '#ffe08a', { at: [x * 1.05, 0.1, z * 1.05] })), models.glow);
    const lines: Mesh[] = []; const R = B.BUILD_RADIUS;
    for (let i = 0; i < 72; i++) { const a = i / 72 * 6.2832; lines.push(models.box(0.12, 0.05, 1.3, '#dff6ff', { at: [Math.cos(a) * R * 2, 0.06, Math.sin(a) * R * 2], rot: [0, -a, 0] })); }
    this.area = models.merge('byggeområde', lines, models.glow);
    for (const m of [this.ghost, this.ring, this.mark, this.area]) m.setEnabled(false);
  }
  async load(p: (n: number) => void) {
    await this.models.load(p);
    this.player = new Actor(this.models, 'player', 0.85, this.shadow);
    for (const [t, n] of [['raptor', 10], ['raider', 5], ['trike', 2], ['trex', 1]] as const) this.pool.set(t, Array.from({ length: n }, () => { const v = this.makeEnemy(t); v.a.show(false); return v; }));
  }
  private makeEnemy(t: B.EnemyType): EView {
    const v: EView = { a: new Actor(this.models, t, SCALE[t], this.shadow), x: 0, z: 0, yaw: 0, attack: 0 };
    if (t === 'raider' && v.a.hand) { v.gun = this.models.gun('assault'); v.gun.scaling.setAll(1.15); v.gun.setEnabled(false); this.shadow?.addShadowCaster(v.gun); }
    return v;
  }
  /** Fjern alt som hører til en tidligere runde. */
  reset() {
    for (const [id, v] of this.enemies) this.release(id, v);
    for (const c of this.corpses) { c.v.a.show(false); this.pool.get(c.type)!.push(c.v); } this.corpses = [];
    for (const [id] of this.structs) this.dropStruct(id);
    for (const m of this.shells.values()) m.dispose(); this.shells.clear();
    for (const m of this.items.values()) m.dispose(); this.items.clear();
  }
  private types = new Map<number, B.EnemyType>();
  private release(id: number, v: EView) { v.a.show(false); v.gun?.setEnabled(false); this.pool.get(this.types.get(id)!)!.push(v); this.enemies.delete(id); this.types.delete(id); }
  private dropStruct(id: number) { const s = this.structs.get(id); if (!s) return; this.shadow?.removeShadowCaster(s.base); if (s.gun) this.shadow?.removeShadowCaster(s.gun); s.base.dispose(); s.gun?.dispose(); s.pivot?.dispose(); for (const l of s.leaves) { for (const c of l.getChildMeshes()) this.shadow?.removeShadowCaster(c); l.dispose(); } this.structs.delete(id); }

  /** Legger våpnene i hendene og peker dem dit skuddet faktisk går. Kjøres etter animasjonene. */
  private pose() {
    const p = this.sim().players.get(this.me); if (!p || !this.player) return;
    const g = this.playerGun, act = this.player; act.root.computeWorldMatrix(true);
    if (g && act.hand) {
      g.setEnabled(p.dead <= 0 && act.root.isEnabled());
      if (p.dead <= 0) {
        const dx = this.aimAt.x - this.px, dz = this.aimAt.z - this.pz, far = Math.hypot(dx, dz) || 1, pitch = Math.atan2(this.aimAt.y - this.py - 1.2, far);
        act.twist(TWIST, 0);
        const h = act.hand.getAbsolutePosition(), off = lerpAngle(this.pyaw, Math.atan2(this.aimAt.x - h.x, this.aimAt.z - h.z), 1), near = far < 2 || Math.abs(off - this.pyaw) > 0.7;
        g.position.copyFrom(h); g.rotation.set(near ? 0 : -pitch, near ? this.pyaw : off, 0); g.computeWorldMatrix(true);
        const len = MUZZLE[p.held?.type ?? this.sim().gunId(p)] * g.scaling.z; Vector3.TransformCoordinatesToRef(new Vector3(0, 0.07, len / g.scaling.z), g.getWorldMatrix(), this.gunTip);
        g.position.addInPlaceFromFloats(-Math.sin(g.rotation.y) * this.recoil, 0, -Math.cos(g.rotation.y) * this.recoil);
      }
    }
    for (const v of this.enemies.values()) if (v.gun && v.a.hand) { v.a.root.computeWorldMatrix(true); v.a.twist(TWIST, 0); v.gun.setEnabled(true); v.gun.position.copyFrom(v.a.hand.getAbsolutePosition()); v.gun.rotation.set(0, v.yaw, 0); }
  }
  private recoil = 0;
  muzzle(p: Player): Vector3 {
    if (p.id === this.me && this.playerGun) return this.gunTip.clone();
    const yaw = p.input.yaw; return new Vector3(p.x + Math.sin(yaw), p.y + 1.15, p.z + Math.cos(yaw));
  }
  private tracer(a: Vector3, x: number, y: number, z: number, thick: number, color: string, time = 0.05) {
    const b = new Vector3(x, y, z), d = Vector3.Distance(a, b); if (d < 0.3) return;
    const m = this.models.get('spor' + color, () => this.models.merge('spor', [this.models.box(1, 1, 1, color)], this.models.glow));
    m.position.copyFrom(a).addInPlace(b).scaleInPlace(0.5); m.scaling.set(thick, thick, d); m.lookAt(b); this.tracers.push({ m, t: time });
  }
  private flash(p: Vector3, n = 5) { for (let i = 0; i < n; i++) this.bits.add(p.x, p.y, p.z, rnd(-2, 2), rnd(-1, 2), rnd(-2, 2), rnd(0.04, 0.1), rnd(0.12, 0.28), pick(FIRE)); }
  private stream(p: Vector3, yaw: number, pitch: number, range: number, cols = FIRE) {
    for (let i = 0; i < 4; i++) { const a = yaw + rnd(-0.16, 0.16), v = range / 0.45 * rnd(0.75, 1.05); this.bits.add(p.x, p.y, p.z, Math.sin(a) * v, Math.sin(pitch) * v + rnd(-0.6, 0.9), Math.cos(a) * v, rnd(0.3, 0.48), rnd(0.2, 0.5), pick(cols)); }
  }
  private burst(x: number, y: number, z: number, n: number, v: number, cols: Color3[], size: number, life: number, g = 12) {
    for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), u = rnd(0.2, 1); this.bits.add(x, y, z, Math.cos(a) * v * u, rnd(0.2, 1) * v, Math.sin(a) * v * u, rnd(life * 0.5, life), rnd(size * 0.5, size), pick(cols), g); }
  }

  /** Gjør hendelser fra spillreglene om til lyd og effekter. */
  event(e: GameEvent, me: number) {
    const sim = this.sim(), { bits, sfx } = this;
    switch (e.t) {
      case 'shot': {
        const p = sim.players.get(e.pid)!, m = this.muzzle(p), w: WeaponDef = B.isGun(e.gun) ? B.WEAPONS[e.gun as B.GunType] : GUNS[e.gun as GunId];
        sfx.play(w.sound, m.x, m.z);
        const heavy = w.dmg * (w.pellets ?? 1) > 90, col = LOOK[e.gun];
        if (w.kind === 'cone') this.stream(m, Math.atan2(e.ends[0][0] - m.x, e.ends[0][2] - m.z), 0, w.range, e.gun === 'frost' ? FROST : FIRE);
        else {
          if (col) this.burst(m.x, m.y, m.z, 4, 1.5, [Color3.FromHexString(col)], 0.16, 0.12, 0); else this.flash(m, heavy ? 10 : 4);
          if (w.kind === 'hit') for (const [x, y, z] of e.ends) { this.tracer(m, x, y, z, e.gun === 'railgun' ? 0.12 : heavy && !w.pellets ? 0.07 : 0.04, col ?? (w.burn ? '#ff9a4a' : '#fff0a8'), e.gun === 'railgun' ? 0.22 : 0.06); if (y < 0.2) this.burst(x, 0.1, z, 2, 2, [DUST], 0.12, 0.3); }
        }
        this.recoil = Math.min(0.22, heavy ? 0.2 : 0.07);
        this.player.arms('2H_Ranged_Shooting', true, 1.6);
        if (e.pid === me) this.shake = Math.max(this.shake, heavy ? 0.3 : w.rate > 9 ? 0.08 : 0.06);
        break;
      }
      case 'zap': for (let i = 1; i < e.path.length; i++) { const [a, b] = [e.path[i - 1], e.path[i]]; let q = new Vector3(a[0], a[1], a[2]); for (let k = 1; k <= 3; k++) { const f = k / 3, o = k < 3 ? 0.35 : 0, n = new Vector3(a[0] + (b[0] - a[0]) * f + rnd(-o, o), a[1] + rnd(-o, o), a[2] + (b[2] - a[2]) * f + rnd(-o, o)); this.tracer(q, n.x, n.y, n.z, 0.07, '#c9a8ff', 0.12); q = n; } } break;
      case 'tshot': {
        const s = sim.structs.get(e.id), v = this.structs.get(e.id); if (!s || !v) break;
        const len = 1.2 + s.lvl * 0.06, side = Math.cos(s.yaw), fwd = Math.sin(s.yaw), m = new Vector3(center(s.x) + fwd * len, 1.75, center(s.z) + side * len); v.kick = 1;
        sfx.play(e.gun, m.x, m.z);
        if (e.gun === 'flame') { const n = sim.volley(s); for (let i = 0; i < n; i++) this.stream(m, s.yaw + (i - (n - 1) / 2) * 0.35, -0.1, sim.range(s)); }
        else e.ends.forEach(([x, y, z]: number[], i: number) => { const o = i ? (i % 2 ? 0.2 : -0.2) : 0, a = new Vector3(m.x + side * o, m.y, m.z - fwd * o); this.flash(a, e.gun === 'cannon' ? 8 : 2); if (e.gun === 'mg') this.tracer(a, x, y, z, 0.04, s.lvl === 5 ? '#9fe9ff' : '#fff0a8'); });
        break;
      }
      case 'gate': { const s = sim.structs.get(e.id); if (s) sfx.play(e.open ? 'open' : 'close', center(s.x), center(s.z)); break; }
      case 'tech': sfx.play('upgrade'); break;
      case 'equip': sfx.play('attach'); break;
      case 'eshot': {
        const v = this.enemies.get(e.id); if (!v) break;
        const m = new Vector3(v.x + Math.sin(v.yaw) * 0.9, 1.2, v.z + Math.cos(v.yaw) * 0.9); sfx.play('rifle', m.x, m.z); this.flash(m, 3); this.tracer(m, e.x + rnd(-0.3, 0.3), e.y, e.z + rnd(-0.3, 0.3), 0.04, '#ff8a70'); break;
      }
      case 'hurt':
        if (e.amount > 0) { if (Math.random() < 0.6) this.burst(e.x, e.y, e.z, e.crit ? 4 : 2, 2.4, [e.crit ? SPARK : BLOOD], 0.13, 0.4); if (e.by === me) { this.damageText(e.x, e.y, e.z, e.amount, e.crit); sfx.play(e.crit ? 'crit' : 'hit'); } }
        break;
      case 'killed': {
        const v = this.enemies.get(e.id); sfx.play(e.type === 'raider' ? 'ouch' : e.type, e.x, e.z); this.burst(e.x, 0.8, e.z, 8, 3, [DUST, BLOOD], 0.2, 0.6);
        if (v) { const type = this.types.get(e.id)!; this.enemies.delete(e.id); this.types.delete(e.id); v.gun?.setEnabled(false); v.a.arms(''); v.a.play(type === 'raider' ? 'Death_A' : 'Death', false, 1.2); this.corpses.push({ v, type, t: type === 'trex' ? 5 : 2.6 }); }
        break;
      }
      case 'attack': { const v = this.enemies.get(e.id); if (v) v.attack = e.type === 'raider' ? 0 : 0.75; if (e.type !== 'raider' && v) sfx.play(e.type, v.x, v.z); break; }
      case 'spawn': if (e.type === 'trex') { const n = sim.enemies.get(e.id)!; sfx.play('trex', n.x * 0.4, n.z * 0.4); this.shake = 0.5; } break;
      case 'boom': sfx.play('boom', e.x, e.z); this.burst(e.x, e.y, e.z, 22, 7, e.look === 'plasma' ? [Color3.FromHexString('#7dff9a'), Color3.White()] : FIRE, 0.7, 0.45, 2); this.burst(e.x, e.y, e.z, 14, 4, SMOKE, 0.8, 1, -1); this.shake = Math.max(this.shake, 0.4 / (1 + Math.hypot(e.x - this.px, e.z - this.pz) / 8)); break;
      case 'structhit': { const s = sim.structs.get(e.id); if (s) { sfx.play('structhit', center(s.x), center(s.z)); this.burst(center(s.x), 1, center(s.z), 5, 3, [BROWN, DUST], 0.18, 0.5); } break; }
      case 'destroyed': sfx.play('destroyed', e.x, e.z); this.burst(e.x, 0.8, e.z, 26, 5, [BROWN, DUST, ...SMOKE], 0.45, 0.9); break;
      case 'corehit': sfx.play('corehit', 0, 0); this.burst(0, 2.5, 0, 6, 4, [CYAN], 0.2, 0.5); break;
      case 'repair': if (Math.random() < 0.25) { const s = sim.structs.get(e.id); if (s) { sfx.play('repair'); this.burst(center(s.x), 1.2, center(s.z), 2, 2.5, [GREEN, SPARK], 0.12, 0.4); } } break;
      case 'placed': { const s = sim.structs.get(e.id)!; sfx.play('place'); this.burst(center(s.x), 0.2, center(s.z), 10, 3, [DUST], 0.25, 0.5); break; }
      case 'upgraded': { const s = sim.structs.get(e.id)!; sfx.play('upgrade'); this.burst(center(s.x), 1, center(s.z), 14, 4, [CYAN, SPARK], 0.16, 0.7, 4); break; }
      case 'phit': if (e.pid === me) { sfx.play('ouch'); this.shake = Math.max(this.shake, 0.25); } break;
      case 'sold': case 'detach': case 'attach': case 'reload': case 'empty': case 'wave': case 'cleared': case 'lost': case 'level': sfx.play(e.t === 'sold' ? 'sell' : e.t); if (e.t === 'reload') this.player.arms('2H_Ranged_Reload', false, 1, true); break;
      case 'pickup': sfx.play('detach'); break;
      case 'won': sfx.play('cleared'); break;
    }
  }

  update(dt: number, alpha: number, prev: { x: number; y: number; z: number }, me: number, aiming: boolean) {
    const sim = this.sim(), k = 1 - Math.exp(-dt * 16), p = sim.players.get(me)!;
    this.crystal.rotation.y += dt * (sim.phase === 'wave' ? 1.6 : 0.6); this.crystal.position.y = 2.2 + Math.sin(performance.now() / 700) * 0.12;
    this.updatePlayer(p, dt, alpha, prev, aiming);
    // Fiender
    for (const e of sim.enemies.values()) this.updateEnemy(e, dt, k);
    for (const [id, v] of this.enemies) if (!sim.enemies.has(id)) this.release(id, v);
    for (let i = this.corpses.length - 1; i >= 0; i--) { const c = this.corpses[i]; c.t -= dt; if (c.t < 0.8) c.v.a.root.position.y -= dt * (c.type === 'trex' ? 3 : 1.6); if (c.t <= 0) { c.v.a.show(false); this.pool.get(c.type)!.push(c.v); this.corpses.splice(i, 1); } }
    for (const s of sim.structs.values()) this.updateStruct(s, dt);
    for (const id of this.structs.keys()) if (!sim.structs.has(id)) this.dropStruct(id);
    this.sync(sim.shells, this.shells, (s: Shell, m) => { if (m) { m.position.set(s.x, s.y, s.z); if (Math.random() < 0.7) this.bits.add(s.x, s.y, s.z, 0, 0.5, 0, 0.3, 0.25, s.look === 'plasma' ? Color3.FromHexString('#7dff9a') : s.look === 'rocket' ? pick(FIRE) : pick(SMOKE)); return m; } const c = s.look === 'plasma' ? '#7dff9a' : s.look === 'rocket' ? '#c4412f' : s.look === 'cannon' ? '#2b2e31' : '#5d7a45'; const n = this.models.get('kule' + c, () => this.models.merge('kule', [this.models.ball(s.look === 'plasma' ? 0.26 : 0.2, c)], s.look === 'plasma' ? this.models.glow : this.models.mat)); n.position.set(s.x, s.y, s.z); return n; });
    this.sync(sim.items, this.items, (it: Item, m) => { if (!m) { m = this.models.gun(it.gun.type, it.gun.lvl); m.position.set(it.x, 0.5, it.z); m.rotation.set(0, 0, 0.3); } m.rotation.y += dt * 1.5; if (Math.random() < dt * 8) this.bits.add(it.x + rnd(-0.4, 0.4), 0.2, it.z + rnd(-0.4, 0.4), 0, 1.4, 0, 0.8, 0.09, SPARK); return m; });
    for (let i = this.tracers.length - 1; i >= 0; i--) { const t = this.tracers[i]; t.t -= dt; if (t.t <= 0) { t.m.dispose(); this.tracers.splice(i, 1); } }
    this.bits.update(dt); this.updateBars();
    this.sun.position.set(this.px + 33, 60, this.pz - 25);
    this.shake = Math.max(0, this.shake - dt * 1.4);
  }
  private sync<T, M extends InstancedMesh>(from: Map<number, T>, to: Map<number, M>, f: (t: T, m?: M) => M) {
    for (const [id, t] of from) to.set(id, f(t, to.get(id)));
    for (const [id, m] of to) if (!from.has(id)) { m.dispose(); to.delete(id); }
  }
  private updatePlayer(p: Player, dt: number, a: number, prev: { x: number; y: number; z: number }, aiming: boolean) {
    const jump = Math.hypot(p.x - prev.x, p.z - prev.z) > 3;
    this.px = jump ? p.x : prev.x + (p.x - prev.x) * a; this.py = prev.y + (p.y - prev.y) * a; this.pz = jump ? p.z : prev.z + (p.z - prev.z) * a;
    const act = this.player, i = p.input; act.root.position.set(this.px, this.py, this.pz);
    this.pyaw = lerpAngle(this.pyaw, i.yaw, 1 - Math.exp(-dt * 18)); act.root.rotation.y = this.pyaw;
    this.me = p.id; this.recoil *= Math.exp(-dt * 18);
    { const hit = this.sim().ray(i.ox, i.oy, i.oz, i.dx, i.dy, i.dz, 60); this.aimAt.set(i.ox + i.dx * hit.d, i.oy + i.dy * hit.d, i.oz + i.dz * hit.d); }
    if (p.dead > 0) { act.arms(''); act.play('Death_A', false); return; }
    const own = this.sim().gunId(p), key = p.held ? p.held.type + p.held.lvl : own;
    if (key !== this.playerGunKey) {
      if (this.playerGun) { this.shadow?.removeShadowCaster(this.playerGun); this.playerGun.dispose(); }
      this.playerGunKey = key; this.playerGun = this.models.gun(p.held?.type ?? own, p.held?.lvl); this.playerGun.scaling.setAll(p.held ? 0.72 : 1); this.shadow?.addShadowCaster(this.playerGun);
    }
    const sp = Math.hypot(i.mx, i.mz), v = this.sim().speed(p) / 5.6;
    if (p.y > 0.05) act.play('Jump_Idle');
    else if (sp < 0.1) act.play('Idle');
    else {
      const f = (i.mx * Math.sin(i.yaw) + i.mz * Math.cos(i.yaw)) / sp, r = (-i.mx * Math.cos(i.yaw) + i.mz * Math.sin(i.yaw)) / sp;
      act.play(f < -0.5 ? 'Walking_Backwards' : Math.abs(r) > 0.75 ? (r > 0 ? 'Running_Strafe_Right' : 'Running_Strafe_Left') : 'Running_A', true, v * (f < -0.5 ? 1.6 : 1.05));
      if (p.y === 0 && i.sprint && Math.random() < dt * 14) this.bits.add(this.px, 0.1, this.pz, rnd(-0.6, 0.6), 0.8, rnd(-0.6, 0.6), 0.35, 0.16, DUST);
    }
    if (p.reload > 0) return;
    if (i.repair) act.arms('Interact'); else if (!i.fire || aiming || act.upper !== '2H_Ranged_Shooting') act.arms(i.fire ? act.upper || '2H_Ranged_Aiming' : '2H_Ranged_Aiming');
  }
  private updateEnemy(e: Enemy, dt: number, k: number) {
    let v = this.enemies.get(e.id);
    if (!v) { v = this.pool.get(e.type)!.pop() ?? this.makeEnemy(e.type); v.a.show(true); v.x = e.x; v.z = e.z; v.yaw = e.yaw; v.attack = 0; this.enemies.set(e.id, v); this.types.set(e.id, e.type); }
    v.x += (e.x - v.x) * k; v.z += (e.z - v.z) * k; v.yaw = lerpAngle(v.yaw, e.yaw, k); v.attack -= dt;
    v.a.root.position.set(v.x, 0, v.z); v.a.root.rotation.y = v.yaw;
    if (e.type === 'raider') { v.a.arms(e.moving ? '2H_Ranged_Aiming' : '2H_Ranged_Shooting'); v.a.play(e.moving ? 'Running_A' : 'Idle', true, 0.75); }
    else if (v.attack > 0) v.a.play('Attack', true, e.type === 'trex' ? 1 : 1.3);
    else v.a.play(e.moving ? (e.type === 'raptor' ? 'Run' : 'Walk') : 'Idle', true, e.type === 'raptor' ? 1.3 : e.type === 'trike' ? 1.5 : 1.2);
    if (e.slow > 0 && Math.random() < dt * 14) this.bits.add(v.x + rnd(-0.6, 0.6), rnd(0.3, B.ENEMIES[e.type].height * 0.7), v.z + rnd(-0.6, 0.6), 0, -0.4, 0, 0.5, 0.14, pick(FROST));
    if (e.burn > 0 && Math.random() < dt * 25) { const h = B.ENEMIES[e.type].height, r = B.ENEMIES[e.type].r; this.bits.add(v.x + rnd(-r, r), rnd(0.3, h * 0.8), v.z + rnd(-r, r), 0, 2, 0, 0.4, 0.3, pick(FIRE)); }
  }
  private updateStruct(s: Struct, dt: number) {
    const sim = this.sim(), x = center(s.x), z = center(s.z), links = s.type === 'wall' ? sim.links(s) : s.type === 'gate' ? (sim.gateAlongX(s.x, s.z) ? 1 : 0) : 0;
    let v = this.structs.get(s.id);
    if (v && (v.lvl !== s.lvl || v.hasGun !== s.gun || v.links !== links)) { this.dropStruct(s.id); v = undefined; }
    if (!v) {
      const base = this.models.struct(s.type, s.lvl, links); base.position.set(x, 0, z); this.shadow?.addShadowCaster(base);
      v = { base, links, leaves: [], swing: s.open ? 1 : 0, pivot: null, gun: null, lvl: s.lvl, hasGun: s.gun, kick: 0, yaw: s.yaw, drop: 1 };
      if (s.gun) { v.pivot = new TransformNode('tårn'); v.pivot.position.set(x, 1.7, z); v.gun = this.models.gun(s.type as B.GunType, s.lvl); v.gun.scaling.setAll(1 + (s.lvl - 1) * 0.05); v.gun.parent = v.pivot; this.shadow?.addShadowCaster(v.gun); }
      if (s.type === 'gate') {
        if (!links) base.rotation.y = Math.PI / 2;
        for (const side of [1, -1]) { const hinge = new TransformNode('hengsel'), leaf = this.models.leaf(s.lvl); hinge.parent = base; hinge.position.x = side * 0.76; leaf.parent = hinge; if (side > 0) leaf.rotation.y = Math.PI; this.shadow?.addShadowCaster(leaf); v.leaves.push(hinge); }
      }
      this.structs.set(s.id, v);
    }
    if (v.leaves.length) { v.swing += ((s.open ? 1 : 0) - v.swing) * (1 - Math.exp(-dt * 9)); v.leaves[0].rotation.y = -v.swing * 1.65; v.leaves[1].rotation.y = v.swing * 1.65; }
    if (v.pivot && v.gun) { v.kick = Math.max(0, v.kick - dt * 9); v.yaw = lerpAngle(v.yaw, s.yaw, 1 - Math.exp(-dt * 20)); v.pivot.rotation.set(-s.pitch, v.yaw, 0); v.gun.position.z = -v.kick * (s.type === 'cannon' ? 0.3 : 0.08); }
    if (s.lvl === 5 && B.isGun(s.type) && Math.random() < dt * 3) this.bits.add(x + rnd(-0.8, 0.8), rnd(0.4, 1.4), z + rnd(-0.8, 0.8), 0, 0.9, 0, 0.8, 0.07, CYAN);
    if (s.hp < sim.structHp(s) * 0.35 && Math.random() < dt * 7) this.bits.add(x + rnd(-0.5, 0.5), 1.5, z + rnd(-0.5, 0.5), 0.3, 1.6, 0, 1.1, 0.35, pick(SMOKE));
  }
  private updateBars() {
    const sim = this.sim(), cam = this.scene.activeCamera!; let n = 0;
    const inv = cam.getWorldMatrix().m, rx = inv[0], ry = inv[1], rz = inv[2], ux = inv[4], uy = inv[5], uz = inv[6], fx = inv[8], fy = inv[9], fz = inv[10];
    const quad = (x: number, y: number, z: number, w: number, h: number, dx: number, c: number[]) => {
      if (n >= 400) return; const o = n * 16, m = this.barMats;
      m[o] = rx * w; m[o + 1] = ry * w; m[o + 2] = rz * w; m[o + 3] = 0; m[o + 4] = ux * h; m[o + 5] = uy * h; m[o + 6] = uz * h; m[o + 7] = 0; m[o + 8] = fx; m[o + 9] = fy; m[o + 10] = fz; m[o + 11] = 0;
      m[o + 12] = x + rx * dx; m[o + 13] = y + ry * dx; m[o + 14] = z + rz * dx; m[o + 15] = 1; this.barCols.set(c, n * 4); n++;
    };
    const bar = (x: number, y: number, z: number, w: number, f: number, c: number[]) => { quad(x, y, z, w + 0.08, 0.2, 0, [0.08, 0.1, 0.1, 1]); quad(x + fx * 0.03, y + fy * 0.03, z + fz * 0.03, w * f, 0.12, -w * (1 - f) / 2 * 1, c); };
    for (const e of sim.enemies.values()) if (e.hp < e.max) { const v = this.enemies.get(e.id); if (v) bar(v.x, B.ENEMIES[e.type].height + 0.7, v.z, e.type === 'trex' ? 3 : e.type === 'trike' ? 1.8 : 1.1, Math.max(0, e.hp / e.max), [0.93, 0.36, 0.25, 1]); }
    for (const s of sim.structs.values()) { const f = s.hp / sim.structHp(s); if (f < 0.995) bar(center(s.x), 2.9, center(s.z), 1.4, f, f < 0.35 ? [0.95, 0.65, 0.2, 1] : [0.5, 0.85, 0.5, 1]); }
    this.bars.thinInstanceCount = n; this.bars.isVisible = n > 0;
    if (n) { this.bars.thinInstanceBufferUpdated('matrix'); this.bars.thinInstanceBufferUpdated('color'); }
  }
  enemyScreenPos(): { type: B.EnemyType; x: number; z: number }[] { return [...this.enemies].map(([id, v]) => ({ type: this.types.get(id)!, x: v.x, z: v.z })); }
}
export { Matrix, N, wallHeight };
export const setTwist = (v: number) => { TWIST = v; };
