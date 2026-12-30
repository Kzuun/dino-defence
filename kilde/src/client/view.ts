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
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { AnimationGroupMask, AnimationGroupMaskMode } from '@babylonjs/core/Animations/animationGroupMask';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import '@babylonjs/core/Animations/animatable';
import * as B from '../core/balance.ts';
import { GUNS, type GunId, type WeaponDef } from '../core/arsenal.ts';
import { GROW, GUNSIZE, MUZZLE, TALL, wallHeight } from './shapes.ts';
import { THEMES } from './themes.ts';
import { PARTS_NEEDED } from '../core/stages.ts';
import { cellX, cellZ, center, laneDistance as laneGap, noise, rng, N } from '../core/grid.ts';
import type { Enemy, GameEvent, Item, Player, Shell, Sim, Struct } from '../core/sim.ts';
import { HUMANS, matrix, Models, type Person } from './models.ts';
import { Extras, type Figure } from './extras.ts';
import { ROLL } from '../core/extras.ts';
import { material, QUALITY, shared, type Quality } from './look.ts';
import { LOADS, MG_COLOR, STYLES, type Style } from './shots.ts';
import type { Sfx } from './sfx.ts';
import type { Prop } from './themes.ts';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const lerpAngle = (a: number, b: number, t: number) => { let d = (b - a) % 6.283185; if (d > Math.PI) d -= 6.283185; if (d < -Math.PI) d += 6.283185; return a + d * t; };
/** Siktestillingen fra KayKit peker armene skrått. Dette retter dem opp. */
let TWIST = -0.6;
const SCALE: Record<B.EnemyType, number> = { raptor: 0.34, trike: 0.34, trex: 0.36, raider: 0.85, ptero: 1, digger: 0.4, stego: 0.33, apato: 0.27, spitter: 0.36, alpha: 0.5, gold: 0.36, king: 0.52 };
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
    this.mesh = CreateBox('biter', { size: 1 }, scene); this.mesh.material = m.mat; this.mesh.isPickable = false; this.mesh.alwaysSelectAsActiveMesh = true;
    this.mesh.thinInstanceSetBuffer('matrix', this.mats, 16, false); this.mesh.thinInstanceSetBuffer('color', this.cols, 4, false); this.mesh.thinInstanceCount = 0;
  }
  clear() { this.n = 0; }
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
/** Myke skyer og glør som alltid vender mot kameraet. */
class Puffs {
  private n = 0; private p: Float32Array; private mats: Float32Array; private cols: Float32Array; private mesh: Mesh;
  constructor(scene: Scene, private glow: boolean, private max: number) {
    this.p = new Float32Array(max * 15); this.mats = new Float32Array(max * 16); this.cols = new Float32Array(max * 4);
    const m = this.mesh = CreatePlane('sky', { size: 1 }, scene); m.material = material(scene, glow ? 'glød' : 'røyk', 'SOFT', { pat: glow ? [0, 0.35] : [0.15, 0.85] });
    if (glow) { m.material.alphaMode = 1; m.material.fogEnabled = false; }
    m.alphaIndex = glow ? 30 : 20; m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
    m.thinInstanceSetBuffer('matrix', this.mats, 16, false); m.thinInstanceSetBuffer('color', this.cols, 4, false); m.thinInstanceCount = 0;
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: Color3, g = 0, grow = 0.6, alpha = 1) {
    const i = this.n < this.max ? this.n++ : Math.floor(Math.random() * this.max);
    this.p.set([x, y, z, vx, vy, vz, life, life, size, g, c.r, c.g, c.b, grow, alpha], i * 15); this.mats[i * 16 + 8] = Math.random();
  }
  clear() { this.n = 0; }
  update(dt: number, cam: ArrayLike<number>) {
    const { p, mats, cols } = this;
    for (let i = 0; i < this.n; i++) {
      const o = i * 15, m = i * 16; p[o + 6] -= dt;
      if (p[o + 6] <= 0) { this.n--; p.copyWithin(o, this.n * 15, this.n * 15 + 15); mats[m + 8] = mats[this.n * 16 + 8]; i--; continue; }
      const drag = Math.exp(-dt * 1.6); p[o + 3] *= drag; p[o + 5] *= drag; p[o + 4] = p[o + 4] * drag - p[o + 9] * dt;
      p[o] += p[o + 3] * dt; p[o + 1] = Math.max(0.08, p[o + 1] + p[o + 4] * dt); p[o + 2] += p[o + 5] * dt;
      const f = p[o + 6] / p[o + 7], s = p[o + 8] * (1 + (1 - f) * p[o + 13]), a = mats[m + 8] * 6.28 + (1 - f) * 0.7, c = Math.cos(a) * s, d = Math.sin(a) * s;
      for (let k = 0; k < 3; k++) { mats[m + k] = cam[k] * c + cam[4 + k] * d; mats[m + 4 + k] = cam[4 + k] * c - cam[k] * d; mats[m + 12 + k] = p[o + k]; } mats[m + 15] = 1;
      const fire = this.glow && p[o + 10] > p[o + 12] + 0.25, h = fire ? f * f : 0; // ild går fra hvitgul til rød
      cols[i * 4] = Math.min(1.4, p[o + 10] * (1 + h * 0.4)); cols[i * 4 + 1] = p[o + 11] * (fire ? 0.45 + 0.75 * f : 1); cols[i * 4 + 2] = p[o + 12] * (fire ? 0.6 + 0.6 * f : 1);
      cols[i * 4 + 3] = p[o + 14] * Math.min(1, f * 1.8) * Math.min(1, (1 - f) * 12 + 0.35);
    }
    this.mesh.thinInstanceCount = this.n; this.mesh.isVisible = this.n > 0;
    if (this.n) { this.mesh.thinInstanceBufferUpdated('matrix'); this.mesh.thinInstanceBufferUpdated('color'); }
  }
}
/** Mørke flekker på bakken: skygge under det som står der, og svimerker etter eksplosjoner. */
class Spots {
  private max = 420; private n = 0; private mats = new Float32Array(this.max * 16); private cols = new Float32Array(this.max * 4); private mesh: Mesh;
  private burns: { x: number; z: number; r: number; t: number; s: number }[] = [];
  constructor(scene: Scene) {
    const m = this.mesh = CreatePlane('flekker', { size: 1 }, scene); m.material = material(scene, 'flekker', 'SOFT', { pat: [0.1, 0.25] }); m.material.zOffset = -2; m.alphaIndex = 10; m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
    m.thinInstanceSetBuffer('matrix', this.mats, 16, false); m.thinInstanceSetBuffer('color', this.cols, 4, false);
  }
  burn(x: number, z: number, r: number) { this.burns.push({ x, z, r, t: 25, s: Math.random() }); if (this.burns.length > 50) this.burns.shift(); }
  put(x: number, z: number, w: number, a: number, s = 0, h = 0.03) {
    if (this.n >= this.max) return; const o = this.n * 16, m = this.mats; m.fill(0, o, o + 16);
    m[o] = w; m[o + 6] = w; m[o + 8] = s; m[o + 12] = x; m[o + 13] = h; m[o + 14] = z; m[o + 15] = 1; this.cols.set([0.03, 0.035, 0.02, a], this.n * 4); this.n++;
  }
  flush(dt: number) {
    for (const b of this.burns) { b.t -= dt; if (b.t > 0) this.put(b.x, b.z, b.r * 2, Math.min(0.75, b.t * 0.1), b.s, 0.045); }
    this.mesh.thinInstanceCount = this.n; this.mesh.isVisible = this.n > 0; if (this.n) { this.mesh.thinInstanceBufferUpdated('matrix'); this.mesh.thinInstanceBufferUpdated('color'); } this.n = 0;
  }
}
const FIRE = ['#ffd35a', '#ff9a2e', '#f2561d'].map(h => Color3.FromHexString(h)), SMOKE = ['#5a5a58', '#7a7a76'].map(h => Color3.FromHexString(h));
const BLOOD = Color3.FromHexString('#a8352c'), SPARK = Color3.FromHexString('#ffe9a0'), DUST = Color3.FromHexString('#b9a887'), CYAN = Color3.FromHexString('#8fefff'), GREEN = Color3.FromHexString('#8fe07a'), BROWN = Color3.FromHexString('#7c573a');
const FROST = ['#dff8ff', '#a9e4f7', '#ffffff'].map(h => Color3.FromHexString(h));
const WHITE = Color3.White(), PURPLE = Color3.FromHexString('#b48cff'), FIREFLY = Color3.FromHexString('#d8ff7a'), SAND_ = Color3.FromHexString('#e0b887'), LEAVES = ['#d9691e', '#e8a23a', '#b8431f'].map(h => Color3.FromHexString(h));
const PLASMA = Color3.FromHexString('#7dff9a');
const ACIDGREEN = Color3.FromHexString('#b8f23a'), BLUEFIRE = ['#bfe8ff', '#5fb0ff', '#3f7fff'].map(h => Color3.FromHexString(h)), IMPACT = Color3.FromHexString('#fff2c0');
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export class Actor {
  root: TransformNode; anims = new Map<string, AnimationGroup>(); current = ''; upper = ''; nodes: any[]; meshes: any[]; hand: TransformNode | undefined;
  private spine: TransformNode | undefined; private rest = new Quaternion(); private set = new Quaternion();
  constructor(m: Models, kind: B.EnemyType | Person, scale: number) {
    const inst = m.assets[kind].instantiateModelsToScene(n => n, false, { doNotInstantiate: true });
    this.root = new TransformNode(kind); this.nodes = inst.rootNodes;
    for (const n of inst.rootNodes) n.parent = this.root;
    this.root.scaling.setAll(scale);
    this.meshes = this.root.getChildMeshes();
    this.hand = this.root.getChildTransformNodes(false).find(n => n.name === 'handslot.r');
    this.spine = this.root.getChildTransformNodes(false).find(n => n.name === 'spine');
    for (const g of inst.animationGroups) {
      g.stop(); g.enableBlending = true; g.blendingSpeed = 0.12; this.anims.set(g.name, g);
      if (HUMANS.includes(kind)) {
        const upper = g.name.startsWith('2H_') || g.name === 'Interact' || g.name === 'Throw';
        if (g.name !== 'Death_A' && g.name !== 'Dodge_Forward') g.mask = new AnimationGroupMask(UPPER, upper ? AnimationGroupMaskMode.Include : AnimationGroupMaskMode.Exclude);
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
/** Flygeøglen er bygd i koden og beveger vingene selv. Har de samme knappene som Actor. */
class Flyer {
  root = new TransformNode('ptero'); meshes: any[] = []; hand = undefined; current = ''; upper = '';
  private body = new TransformNode('kropp'); private wings: TransformNode[] = []; private t = Math.random() * 9; private open = 1;
  constructor(m: Models) {
    this.body.parent = this.root; const add = (name: string, i: number) => { const x = m.get(name, () => { const p = m.ptero(); return i ? (p.body.dispose(), p.wing) : (p.wing.dispose(), p.body); }); x.alwaysSelectAsActiveMesh = true; this.meshes.push(x); return x; };
    add('øgle', 0).parent = this.body;
    for (const side of [1, -1]) { const h = new TransformNode('vinge'); h.parent = this.body; h.scaling.x = side; add('vinge', 1).parent = h; this.wings.push(h); }
  }
  play(name: string, _loop = true, _speed = 1) { this.current = name; }
  arms(_n: string, _l = true, _s = 1, _r = false) {}
  twist(_y: number, _p: number) {}
  tick(dt: number) {
    const dead = this.current === 'Death', hit = this.current === 'Attack'; this.t += dt * (hit ? 13 : 7.5); this.open += ((dead ? 0 : 1) - this.open) * Math.min(1, dt * 5);
    const f = dead ? 1.1 : Math.sin(this.t) * 0.55 + 0.12; this.wings[0].rotation.z = f; this.wings[1].rotation.z = -f;
    this.body.position.y = dead ? 0 : -Math.cos(this.t) * 0.1; this.body.rotation.x = dead ? 0.2 : hit ? 0.5 : 0.08; this.body.rotation.z += ((dead ? 2.6 : 0) - this.body.rotation.z) * Math.min(1, dt * 6);
  }
  show(on: boolean) { this.root.setEnabled(on); this.current = ''; this.body.rotation.z = 0; }
}
interface EView { a: Actor | Flyer; y: number; x: number; z: number; yaw: number; attack: number; flinch: number; tilt: number; step?: number; gun?: InstancedMesh }
interface SView { hurt: number; spent: boolean; orbs: InstancedMesh[]; arrow: InstancedMesh | null; pop: number; links: number; leaves: TransformNode[]; swing: number; base: InstancedMesh; pivot: TransformNode | null; gun: InstancedMesh | null; lvl: number; hasGun: boolean; kick: number; yaw: number; drop: number }

export class View {
  models: Models;
  bits: Bits;
  glowPuffs: Puffs; smoke: Puffs; spots: Spots; lamp: PointLight; heart: PointLight; grass: { m: Mesh; n: number }[] = []; casters = new Set<any>(); quality: Quality = 'lav';
  shadow: ShadowGenerator | null = null;
  sun: DirectionalLight;
  enemies = new Map<number, EView>();
  pool = new Map<B.EnemyType, EView[]>();
  corpses: { v: EView; type: B.EnemyType; t: number; x: number; z: number; land: number; side: number }[] = [];
  structs = new Map<number, SView>();
  shells = new Map<number, InstancedMesh>();
  items = new Map<number, InstancedMesh>();
  tracers: { m: InstancedMesh; t: number; max: number; thick: number }[] = [];
  /** Kuler som flyr. Skaden er alt regnet ut, dette er bare det man ser. */
  flying: { m: InstancedMesh; x: number; y: number; z: number; d: Vector3; left: number; s: Style; len: number; trail: number }[] = [];
  stuck: { m: InstancedMesh; t: number }[] = []; crowns = new Map<number, InstancedMesh>(); mag: InstancedMesh | null = null; magKey = ''; loadStep = 0; shotN = 0;
  bars: Mesh; barMats = new Float32Array(400 * 16); barCols = new Float32Array(400 * 4);
  player!: Actor; extras: Extras; figure: Figure = 'player'; hue = -1; meleeT = 0; throwT = 0; rollYaw = 0; night = 0;
  /** Små tekster som svever over bakken. */
  note = (_text: string, _x: number, _y: number, _z: number, _look: string) => {};
  playerGun: InstancedMesh | null = null; playerGunKey = '';
  me = 1; aimAt = new Vector3(0, 1, -30); gunTip = new Vector3();
  px = 0; py = 0; pz = -8; pyaw = Math.PI;
  crystal!: Mesh;
  ghost!: Mesh; ghostMat!: StandardMaterial; ring!: Mesh; area!: Mesh; mark!: Mesh;
  shake = 0;
  damageText = (_x: number, _y: number, _z: number, _n: number, _crit: boolean) => {};

  constructor(public scene: Scene, public sim: () => Sim, public sfx: Sfx) {
    this.models = new Models(scene);
    const sky = this.air = new HemisphericLight('himmel', new Vector3(0.15, 1, -0.1), scene); sky.intensity = 0.68; sky.groundColor = Color3.FromHexString('#9a9478'); sky.diffuse = Color3.FromHexString('#c4dcee'); sky.specular = Color3.Black();
    scene.fogMode = 3; this.sun = new DirectionalLight('sol', new Vector3(-0.55, -1, 0.42).normalize(), scene); this.sun.intensity = 0.72; this.sun.diffuse = Color3.FromHexString('#ffe6b8'); this.sun.specular = Color3.FromHexString('#fff0d0');
    this.sun.autoUpdateExtends = false; this.sun.orthoLeft = -34; this.sun.orthoRight = 34; this.sun.orthoTop = 34; this.sun.orthoBottom = -34; this.sun.shadowMinZ = 1; this.sun.shadowMaxZ = 130;
    this.lamp = new PointLight('blink', new Vector3(0, 2, 0), scene); this.lamp.intensity = 0; this.lamp.range = 14; this.lamp.specular = Color3.Black();
    this.heart = new PointLight('kjernelys', new Vector3(0, 2.4, 0), scene); this.heart.diffuse = Color3.FromHexString('#6fe6ff'); this.heart.specular = Color3.Black(); this.heart.range = 11; this.heart.intensity = 0.9;
    this.glowPuffs = new Puffs(scene, true, 900); this.smoke = new Puffs(scene, false, 420); this.spots = new Spots(scene);
    this.bits = new Bits(scene, this.models);
    this.bars = CreatePlane('liv', { size: 1 }, scene); this.bars.material = this.models.glow; this.models.glow.backFaceCulling = false; this.bars.isPickable = false; this.bars.alwaysSelectAsActiveMesh = true; this.bars.renderingGroupId = 1;
    this.bars.thinInstanceSetBuffer('matrix', this.barMats, 16, false); this.bars.thinInstanceSetBuffer('color', this.barCols, 4, false); this.barMats[15] = 1; this.bars.thinInstanceCount = 1; // aldri null: da mister materialet fargene
    this.buildUi(); this.extras = new Extras(this);
    scene.onAfterAnimationsObservable.add(() => this.pose());
  }

  /** Kan byttes mens spillet går. */
  setQuality(q: Quality) {
    const d = QUALITY[q]; this.quality = q; shared.detail = d.detail;
    this.shadow?.dispose(); this.shadow = null;
    if (d.shadow) {
      const s = this.shadow = new ShadowGenerator(d.shadow, this.sun); s.usePercentageCloserFiltering = true; s.filteringQuality = q === 'hoy' || q === 'ultra' ? ShadowGenerator.QUALITY_HIGH : ShadowGenerator.QUALITY_LOW; s.bias = 0.003; s.normalBias = 0.035; s.setDarkness(0.18);
      for (const m of this.casters) s.addShadowCaster(m, false);
    }
    this.lamp.setEnabled(d.lights); this.heart.setEnabled(d.lights);
    for (const g of this.grass) { g.m.thinInstanceCount = Math.floor(g.n * d.grass); g.m.setEnabled(d.grass > 0); }
    for (const m of this.scene.materials) m.markAsDirty(63);
  }
  cast(m: any, on = true) { if (on) { this.casters.add(m); this.shadow?.addShadowCaster(m, false); } else { this.casters.delete(m); this.shadow?.removeShadowCaster(m, false); } }
  /** Velger riktig slags partikkel etter fargen: glød, røyk eller faste biter. */
  bit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: Color3, g = 0) {
    if (FROST.includes(c)) { if (Math.random() < 0.6) this.smoke.add(x, y, z, vx, vy, vz, life * 1.3, size * 2, c, g * 0.3, 1.4, 0.32); else this.glowPuffs.add(x, y, z, vx, vy, vz, life, size * 0.7, FROST[1], g * 0.6, 0.4, 0.35); }
    else if (FIRE.includes(c) || c === SPARK || c === CYAN || c === GREEN || c === PLASMA || c === PURPLE) this.glowPuffs.add(x, y, z, vx, vy, vz, life * 1.15, size * 2.3, c, g * 0.6, 0.5, 0.8);
    else if (SMOKE.includes(c) || c === DUST) this.smoke.add(x, y, z, vx * 0.7, vy * 0.6, vz * 0.7, life * 1.7, size * 2.6, c, Math.min(0.6, g * 0.05), 1.7, c === DUST ? 0.5 : 0.6);
    else this.bits.add(x, y, z, vx, vy, vz, life, size, c, g);
  }
  light(x: number, y: number, z: number, power: number, c: Color3) { if (power < this.lamp.intensity) return; this.lamp.position.set(x, y, z); this.lamp.intensity = power; this.lamp.diffuse.copyFrom(c); }
  air!: HemisphericLight; land: { dispose(a?: boolean, b?: boolean): void }[] = []; stage = -1; extra: { forge: InstancedMesh; portal: InstancedMesh; swirl: Mesh; parts: InstancedMesh[]; found: number } | null = null;
  get theme() { return THEMES[Math.max(0, this.stage)]; }
  /** Bygger landskapet til brettet som spilles, og river det forrige. */
  world(stage = this.sim().stage) {
    if (stage === this.stage) return; this.stage = stage;
    for (const m of this.land) { this.casters.delete(m); this.shadow?.removeShadowCaster(m as any, false); m.dispose(false, false); } this.land = []; this.grass = [];
    const { scene, models } = this, grid = this.sim().grid, r = rng(3 + stage), th = this.theme, hexc = Color3.FromHexString, laneDistance = (x: number, z: number) => laneGap(grid.lanes, x, z); models.theme = th;
    scene.clearColor = Color4.FromHexString(th.haze + 'ff'); scene.fogColor = hexc(th.haze); [scene.fogStart, scene.fogEnd] = th.fog;
    this.air.diffuse = hexc(th.ambient); this.air.groundColor = hexc(th.under); this.air.intensity = th.ambientPower; this.sun.diffuse = hexc(th.sun); this.sun.intensity = th.sunPower; this.heart.diffuse = hexc(th.glow); scene.imageProcessingConfiguration.exposure = th.exposure;
    const lake = (x: number, z: number) => { let d = -9; for (const l of grid.lakes) d = Math.max(d, l.r * 2 - Math.hypot(l.x * 2 - x, l.z * 2 - z)); return d; };
    // Bakke: farge på gresset og hvor mye jord det er. Kantene tegnes i skyggeleggeren.
    const size = 84, step = 1, W = size * 2 / step + 1, pos: number[] = [], col: number[] = [], ind: number[] = [], nor: number[] = [];
    const y = (x: number, z: number) => { const e = Math.max(Math.abs(x), Math.abs(z)) - 60; const w = lake(x, z), dip = w > -0.6 ? -Math.min(1.1, (w + 0.6) * 0.5) : 0; return dip + (e <= 0 ? 0 : noise(x * 0.05, z * 0.05) * e * 0.35); };
    const g1 = hexc(th.ground[0]), g2 = hexc(th.ground[1]);
    const green = (x: number, z: number) => Color3.Lerp(g1, g2, noise(x * 0.07 + 5, z * 0.07));
    const soil = (x: number, z: number) => { const cx = x / 2, cz = z / 2, lane = laneDistance(cx, cz) + (noise(cx * 0.6, cz * 0.6) - 0.5) * 2, d = Math.hypot(cx, cz); return Math.max(0, Math.min(1, Math.max((2.5 - lane) / 1.6, (4.7 - d) / 1.6, (lake(x, z) + 1.4) / 2))); };
    for (let i = 0; i < W; i++) for (let j = 0; j < W; j++) {
      const x = -size + i * step, z = -size + j * step, c = green(x, z), n = new Vector3(y(x - 1, z) - y(x + 1, z), 2, y(x, z - 1) - y(x, z + 1)).normalize();
      pos.push(x, y(x, z), z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b, soil(x, z));
      if (i && j) { const a = i * W + j, b = a - W; ind.push(b - 1, b, a, b - 1, a, a - 1); }
    }
    const vd = new VertexData(); vd.positions = pos; vd.indices = ind; vd.normals = nor; vd.colors = col;
    const ground = new Mesh('bakke', scene); vd.applyToMesh(ground); ground.material = material(scene, 'bakke', 'GROUND', { tint: th.soil, pat: [th.snow || th.grass < 0.3 ? 0 : 1, 0] }); this.land.push(ground, ground.material); ground.material.backFaceCulling = false; ground.receiveShadows = true; ground.isPickable = false; ground.freezeWorldMatrix();
    const dome = CreateSphere('himmel', { diameter: 600, segments: 12 }, scene); dome.material = material(scene, 'himmel', 'SKY', { tint: th.haze, c1: th.sky[0], c2: th.sky[1], pat: [stage >= 7 && stage <= 9 ? 1 : 0, stage === 8 ? 0.4 : 1] }); this.land.push(dome, dome.material); dome.applyFog = false; dome.infiniteDistance = true; dome.isPickable = false; dome.alwaysSelectAsActiveMesh = true;

    if (th.water && grid.lakes.length) {
      const wm = material(scene, 'vann', 'WATER', { tint: th.haze, c1: th.water.color, c2: th.water.deep, lava: th.water.lava }); this.land.push(wm);
      for (const l of grid.lakes) { // flate med dybde i alfakanalen, så kanten får skum
        const P: number[] = [], C: number[] = [], I: number[] = [], Nn: number[] = [], R = l.r * 2 + 0.7, rings = [0, 0.5, 0.8, 0.93, 1]; rings.forEach((q, i) => { for (let k = 0; k < 28; k++) { const a = k / 28 * 6.2832; P.push(l.x * 2 + Math.cos(a) * R * q, 0, l.z * 2 + Math.sin(a) * R * q); C.push(1, 1, 1, 1 - q); Nn.push(0, 1, 0); if (i) { const o = i * 28, n = (k + 1) % 28; I.push(o - 28 + k, o + k, o + n, o - 28 + k, o + n, o - 28 + n); } } });
        const v = new VertexData(); v.positions = P; v.colors = C; v.indices = I; v.normals = Nn; const w = new Mesh('sky', scene); v.applyToMesh(w); w.position.y = -0.28; w.material = wm; w.hasVertexAlpha = false; w.isPickable = false; w.alphaIndex = 5; this.land.push(w);
      }
    }
    // Gress i ruter. Tette felt og åpne flekker, aldri på stiene.
    const tuft = models.tuft(), fields = new Map<string, { m: number[]; c: number[] }>(), gr = rng(11);
    for (let i = 0; i < 78000 * th.grass; i++) {
      const x = (gr() - 0.5) * 122, z = (gr() - 0.5) * 122, n = noise(x * 0.16 + 3, z * 0.16); if (n < 0.3 + gr() * 0.35 || soil(x, z) > 0.12) continue;
      const k = `${Math.floor(x / 25)},${Math.floor(z / 25)}`; let f = fields.get(k); if (!f) fields.set(k, f = { m: [], c: [] });
      const s = 0.75 + gr() * 0.8, c = green(x, z); f.m.push(...matrix(x, 0, z, gr() * 6.28, s, s * (0.7 + n * 0.7)).asArray()); f.c.push(c.r, c.g, c.b, 1);
    }
    for (const f of fields.values()) { const m = tuft.clone('gress'); m.makeGeometryUnique(); m.thinInstanceSetBuffer('matrix', new Float32Array(f.m), 16, true); m.thinInstanceSetBuffer('color', new Float32Array(f.c), 4, true); m.thinInstanceRefreshBoundingInfo(); m.receiveShadows = true; m.isPickable = false; this.land.push(m); this.grass.push({ m, n: f.m.length / 16 }); }
    tuft.dispose(false, false);

    // Skog og stein, delt i felt slik at det som er bak kameraet ikke tegnes.
    const names = [...th.trees, 'rock' as const, ...th.props], shapes = names.map(n => models.prop(n)), chunks = new Map<string, number[]>();
    const put = (shape: number, x: number, z: number, s: number) => { const k = `${shape},${Math.floor(x / 30)},${Math.floor(z / 30)}`; let a = chunks.get(k); if (!a) chunks.set(k, a = []); a.push(...matrix(x, y(x, z), z, r() * 6.28, s, s * (0.9 + r() * 0.3)).asArray()); };
    grid.solid.forEach((kind, i) => {
      if (!kind || kind > 2) return;
      const x = center(cellX(i)) + (r() - 0.5) * 0.7, z = center(cellZ(i)) + (r() - 0.5) * 0.7;
      if (kind === 2) put(3, x, z, 0.9 + r() * 0.35); else { const n = noise(x * 0.06 + 9, z * 0.06); put(n < 0.42 ? 0 : n < 0.62 ? 1 : 2, x, z, 0.85 + r() * 0.5); }
    });
    for (let i = 0; i < 420; i++) { const x = (r() - 0.5) * 160, z = (r() - 0.5) * 160; if (Math.max(Math.abs(x), Math.abs(z)) > 61) put(Math.floor(r() * 3), x, z, 1 + r() * 0.8); }
    const small = (n: Prop) => (n === 'log' || n === 'ribs' ? 0.12 : n === 'crystal' ? 0.25 : 1), calm = (x: number, z: number, d: number) => Math.hypot(x - grid.forge.x, z - grid.forge.z) > d && Math.hypot(x - grid.portal.x, z - grid.portal.z) > d;
    for (let i = 0; i < 620 * th.lush; i++) { const x = (r() - 0.5) * 116, z = (r() - 0.5) * 116, k = i % th.props.length, far = Math.hypot(x, z); if (r() > small(th.props[k]) || far < (small(th.props[k]) < 1 ? 28 : 12) || laneDistance(x / 2, z / 2) < 1.6 || lake(x, z) > (th.props[k] === 'reed' ? 0.6 : -0.6) || !calm(x, z, 5)) continue; put(4 + k, x, z, (0.7 + r() * 0.6) * (names[4 + k] === 'crystal' ? 0.4 : names[4 + k] === 'ribs' ? 0.8 : 1)); }
    if (th.props.includes('reed')) for (const l of grid.lakes) for (let i = 0; i < 26; i++) { const a = r() * 6.283, q = l.r * 2 + r() * 0.8; put(4 + th.props.indexOf('reed'), l.x * 2 + Math.cos(a) * q, l.z * 2 + Math.sin(a) * q, 0.8 + r() * 0.6); }
    for (const [k, list] of chunks) {
      const shape = +k.split(',')[0], m = shapes[shape].clone('skog'); m.makeGeometryUnique();
      m.thinInstanceSetBuffer('matrix', new Float32Array(list), 16, true); m.thinInstanceRefreshBoundingInfo(); m.isPickable = false; m.receiveShadows = shape > 2; this.land.push(m);
      if (shape < 4 || small(names[shape] as Prop) < 1) this.cast(m);
    }
    shapes.forEach(s => s.dispose(false, false));
    const mt = models.mountain(); this.land.push(mt); const ms: number[] = [];
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + r() * 0.2, d = 112 + r() * 22; ms.push(...matrix(Math.cos(a) * d, -1, Math.sin(a) * d, r() * 6, 1.3 + r() * 1.2).asArray()); }
    mt.thinInstanceSetBuffer('matrix', new Float32Array(ms), 16, true); mt.alwaysSelectAsActiveMesh = true;
    const far = CreateGround('fjern', { width: 500, height: 500 }, scene); far.position.y = -1.6; const fm = new StandardMaterial('fjern', scene); fm.diffuseColor = Color3.Lerp(g1, g2, 0.4); fm.specularColor = Color3.Black(); far.material = fm; far.isPickable = false; this.land.push(far, fm);
    models.theme = null;
    if (!this.crystal) { const core = models.core(); this.crystal = core.crystal; core.base.receiveShadows = true; this.cast(core.base); }
    this.landmarks();
    if (this.quality) this.setQuality(this.quality);
  }
  /** Smia, portalen og portaldelene som ligger skjult. */
  landmarks() {
    const { models, scene } = this, sim = this.sim(), g = sim.grid; if (this.extra) { const e = this.extra; for (const m of [e.forge, e.portal, e.swirl, ...e.parts]) { this.cast(m, false); m.dispose(); } }
    const forge = models.forge(), face = (p: { x: number; z: number }) => Math.atan2(-p.x, -p.z), swirl = CreatePlane('sky', { size: 3 }, scene); forge.position.set(g.forge.x, 0, g.forge.z); forge.rotation.y = Math.abs(face(g.forge)) < 1.5708 ? 0 : Math.PI; this.cast(forge);
    const portal = models.portal(Math.min(PARTS_NEEDED, sim.parts.length), PARTS_NEEDED); portal.position.set(g.portal.x, 0, g.portal.z); this.cast(portal);
    swirl.material = material(scene, 'virvel', 'SWIRL', { c1: '#8f6bd6', c2: '#7fe9ff' }); swirl.position.set(g.portal.x, 2.05, g.portal.z); swirl.alphaIndex = 15; swirl.isPickable = false; swirl.setEnabled(sim.parts.length >= PARTS_NEEDED);
    const parts = g.parts.map((o, i) => { const m = models.shard(); m.position.set(o.x, 1, o.z); m.setEnabled(!sim.parts.includes(this.stage * 10 + i) && this.stage < 10); return m; });
    this.extra = { forge, portal, swirl, parts, found: sim.parts.length };
  }
  emberT = 0; air2 = 0;
  lively(dt: number) {
    const e = this.extra, sim = this.sim(); if (!e) return; if (e.found !== sim.parts.length) { this.landmarks(); return; }
    const f = e.forge.position, side = e.forge.rotation.y ? -1 : 1, near = Math.hypot(f.x - this.px, f.z - this.pz) < 40; if (near && (this.emberT -= dt) < 0) { this.emberT = 0.09; this.glowPuffs.add(f.x - side * rnd(0.5, 1.3), 1.05, f.z - side * rnd(0, 0.3), rnd(-0.1, 0.1), rnd(0.6, 1.3), rnd(-0.1, 0.1), rnd(0.4, 0.8), rnd(0.2, 0.42), pick(FIRE), 0, 0.2, 0.8); if (Math.random() < 0.3) this.smoke.add(f.x - side * 0.88, 3.8, f.z - side * -0.62 * -1, 0.3, 0.9, 0, 2.4, 0.5, SMOKE[1], -0.1, 2, 0.35); }
    e.parts.forEach((m, i) => { if (!m.isEnabled()) return; m.rotation.y += dt * 1.6; m.position.y = 1.05 + Math.sin(shared.time * 2 + i) * 0.16; const d = Math.hypot(m.position.x - this.px, m.position.z - this.pz); if (d < 45 && Math.random() < dt * 22) this.glowPuffs.add(m.position.x + rnd(-0.4, 0.4), rnd(0.2, 1.4), m.position.z + rnd(-0.4, 0.4), 0, rnd(1.4, 3.4), 0, rnd(0.8, 1.7), rnd(0.12, 0.26), Math.random() < 0.5 ? CYAN : PURPLE, 0, 0, 0.9); });
    // Været: små ting i lufta rundt spilleren.
    const kind = this.theme.weather, q = QUALITY[this.quality].detail ? 1 : 0.35, rate = { pollen: 9, snø: 95, aske: 34, løv: 13, regn: 0, ildfluer: 16, glans: 12, sand: 26 }[kind] * q; this.air2 += rate * dt; const cam = this.scene.activeCamera!.position;
    for (; this.air2 >= 1; this.air2--) {
      const a = rnd(0, 6.283), d = rnd(2, 24), x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d;
      if (kind === 'snø') this.smoke.add(x, cam.y + rnd(2, 8), z, rnd(-0.8, 0.3), -2.4, rnd(-0.4, 0.4), 4, 0.09, WHITE, 0.9, 0, 0.95);
      else if (kind === 'aske') { if (Math.random() < 0.6) this.glowPuffs.add(x, rnd(0.2, 4), z, rnd(0.2, 1.2), rnd(0.5, 1.6), rnd(-0.4, 0.4), 3.2, 0.09, FIRE[1], -0.25, 0, 1); else this.smoke.add(x, cam.y + rnd(1, 6), z, 0.5, -0.8, 0.2, 5, 0.09, SMOKE[0], 0.3, 0, 0.8); }
      else if (kind === 'løv') this.bits.add(x, cam.y + rnd(1, 7), z, rnd(0.4, 1.8), rnd(-0.9, -0.4), rnd(-0.7, 0.7), 5, 0.12, pick(LEAVES), 0.12);
      else if (kind === 'ildfluer') this.glowPuffs.add(x, rnd(0.3, 2.6), z, rnd(-0.5, 0.5), rnd(-0.1, 0.4), rnd(-0.5, 0.5), 3, 0.13, this.stage === 8 ? pick([CYAN, PURPLE]) : FIREFLY, -0.05, 0, 1);
      else if (kind === 'sand') this.smoke.add(x, rnd(0.2, 1.5), z, rnd(3, 6), 0.1, rnd(0, 1), 2, rnd(0.8, 2), SAND_, 0, 1, 0.1);
      else this.glowPuffs.add(x, rnd(0.4, 4), z, rnd(-0.2, 0.4), rnd(-0.05, 0.2), rnd(-0.2, 0.2), 4, 0.05, SPARK, -0.02, 0, 0.7);
    }
    if (kind === 'regn') for (let i = 0; i < 260 * dt * q; i++) { const a = rnd(0, 6.283), d = rnd(1.5, 16), x = cam.x + Math.cos(a) * d, z = cam.z + Math.sin(a) * d; this.tracer(new Vector3(x, cam.y + 4, z), x + 0.15, cam.y + 2.9 - rnd(0, 4), z, 0.012, '#c4d8d4', 0.05); }
  }
  buildUi() {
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
    await this.models.load(p); this.world();
    await this.dress(this.figure, this.hue);
    for (const [t, n] of [['raptor', 10], ['raider', 5], ['trike', 2], ['trex', 1], ['ptero', 6], ['digger', 4], ['stego', 2], ['apato', 1], ['spitter', 4], ['alpha', 1], ['gold', 1], ['king', 1]] as const) this.pool.set(t, Array.from({ length: n }, () => { const v = this.makeEnemy(t); v.a.show(false); return v; }));
  }
  /** Bytter figur og farge på klærne. */
  async dress(figure: Figure, hue: number) {
    if (!this.player || figure !== this.figure) { const old = this.player; this.player = new Actor(this.models, figure, 0.85); for (const x of this.player.meshes) this.cast(x); if (old) { for (const x of old.meshes) this.cast(x, false); this.extras.armour = []; this.extras.armourKey = ''; old.root.dispose(); } }
    this.figure = figure; this.hue = hue; await this.models.dress(this.player, figure, hue);
  }
  makeEnemy(t: B.EnemyType): EView {
    const v: EView = { a: t === 'ptero' ? new Flyer(this.models) : new Actor(this.models, t, SCALE[t]), y: 0, x: 0, z: 0, yaw: 0, attack: 0, flinch: 0, tilt: 0 };
    for (const x of v.a.meshes) this.cast(x);
    if (t === 'raider' && v.a.hand) { v.gun = this.models.gun('assault'); v.gun.scaling.setAll(1.15); v.gun.setEnabled(false); this.cast(v.gun); }
    return v;
  }
  /** Viser én av hver fiende og effekt mens spillet laster, så ingenting hakker første gang det dukker opp. */
  warm(on: boolean) {
    let i = 0; for (const vs of this.pool.values()) { const v = vs[0]; v.a.show(on); v.a.root.position.set(on ? i++ * 3 - 12 : 0, on ? 0 : -50, 0); }
    if (on) { this.sfxless(); this.models.struct('mg', 5).dispose(); } else { this.glowPuffs.clear(); this.smoke.clear(); this.bits.clear(); }
  }
  sfxless() { this.explode(0, 1, 6, false); this.lamp.intensity = 0; this.update(0.001, 0, { x: 0, y: 0, z: -8 }, 1, false); }
  /** Fjern alt som hører til en tidligere runde. */
  reset() {
    this.world(); this.landmarks();
    for (const [id, v] of this.enemies) this.release(id, v);
    for (const c of this.corpses) { c.v.a.show(false); this.pool.get(c.type)!.push(c.v); } this.corpses = [];
    for (const [id] of this.structs) this.dropStruct(id);
    for (const m of this.shells.values()) m.dispose(); this.shells.clear(); for (const f of this.flying) f.m.dispose(); this.flying = []; for (const c of this.crowns.values()) c.dispose(); this.crowns.clear(); this.playerGunKey = ''; this.extras.reset();
    for (const m of this.items.values()) m.dispose(); for (const f of this.falling) f.m.dispose(); this.falling = []; this.items.clear(); this.smoke.clear(); this.glowPuffs.clear();
  }
  types = new Map<number, B.EnemyType>();
  release(id: number, v: EView) { v.a.show(false); v.gun?.setEnabled(false); this.pool.get(this.types.get(id)!)!.push(v); this.enemies.delete(id); this.types.delete(id); }
  dropStruct(id: number) { const s = this.structs.get(id); if (!s) return; this.cast(s.base, false); if (s.gun) this.cast(s.gun, false); s.base.dispose(); s.gun?.dispose(); s.pivot?.dispose(); for (const o of s.orbs) o.dispose(); s.arrow?.dispose(); for (const l of s.leaves) { for (const c of l.getChildMeshes()) this.cast(c, false); l.dispose(); } this.structs.delete(id); }

  /** Legger våpnene i hendene og peker dem dit skuddet faktisk går. Kjøres etter animasjonene. */
  pose() {
    const p = this.sim().players.get(this.me); if (!p || !this.player) return;
    const g = this.playerGun, act = this.player; act.root.computeWorldMatrix(true);
    if (g && act.hand) {
      g.setEnabled(p.dead <= 0 && p.roll <= 0 && act.root.isEnabled());
      if (p.dead <= 0) {
        const re = p.reload > 0 && !p.held ? this.reloadPose(p, g) : null; if (!re) this.mag?.setEnabled(false);
        const dx = this.aimAt.x - this.px, dz = this.aimAt.z - this.pz, far = Math.hypot(dx, dz) || 1, pitch = Math.atan2(this.aimAt.y - this.py - 1.2, far);
        if (this.meleeT <= 0 && this.throwT <= 0) act.twist(TWIST, 0);
        const h = act.hand.getAbsolutePosition(), off = lerpAngle(this.pyaw, Math.atan2(this.aimAt.x - h.x, this.aimAt.z - h.z), 1), near = far < 2 || Math.abs(off - this.pyaw) > 0.7;
        g.position.copyFrom(h); g.rotation.set(near ? 0 : -pitch, near ? this.pyaw : off, 0); if (re) { g.rotation.x += re.pitch; g.rotation.y += re.yaw; g.rotation.z = re.roll; g.position.y += re.up; g.position.x -= Math.cos(this.pyaw) * re.side - Math.sin(this.pyaw) * re.side * 0.4; g.position.z += Math.sin(this.pyaw) * re.side + Math.cos(this.pyaw) * re.side * 0.4; } g.computeWorldMatrix(true);
        const len = MUZZLE[p.held?.type ?? this.sim().gunId(p)] * g.scaling.z; Vector3.TransformCoordinatesToRef(new Vector3(0, 0.07, len / g.scaling.z), g.getWorldMatrix(), this.gunTip);
        if (this.meleeT > 0) { const f = 1 - this.meleeT / 0.34; g.rotation.y += 1.5 - 3 * Math.min(1, f * 1.6); g.rotation.x = 0.25; g.rotation.z = 1.2; }
        g.position.addInPlaceFromFloats(-Math.sin(g.rotation.y) * this.recoil, 0, -Math.cos(g.rotation.y) * this.recoil);
      }
    }
    for (const v of this.enemies.values()) if (v.gun && v.a.hand) { v.a.root.computeWorldMatrix(true); v.a.twist(TWIST, 0); v.gun.setEnabled(true); v.gun.position.copyFrom(v.a.hand.getAbsolutePosition()); v.gun.rotation.set(0, v.yaw, 0); }
  }
  recoil = 0; /** Hvor mye siktet hopper. Hovedløkken bruker og demper den. */ kick = 0;
  muzzle(p: Player): Vector3 {
    if (p.id === this.me && this.playerGun) return this.gunTip.clone();
    const yaw = p.input.yaw; return new Vector3(p.x + Math.sin(yaw), p.y + 1.15, p.z + Math.cos(yaw));
  }
  tracer(a: Vector3, x: number, y: number, z: number, thick: number, color: string, time = 0.05) {
    const b = new Vector3(x, y, z), d = Vector3.Distance(a, b); if (d < 0.3) return;
    const m = this.models.get('spor' + color, () => this.models.merge('spor', [this.models.box(1, 1, 1, color)], this.models.glow));
    m.position.copyFrom(a).addInPlace(b).scaleInPlace(0.5); m.scaling.set(thick, thick, d); m.lookAt(b); this.tracers.push({ m, t: time, max: time, thick });
  }
  bolt(name: string) { return this.models.thing(name); }
  /** Sender et synlig skudd av gårde. */
  launch(s: Style, a: Vector3, x: number, y: number, z: number, color = s.color, thick = s.thick) {
    const d = new Vector3(x - a.x, y - a.y, z - a.z), far = d.length(); if (far < 0.4) return; d.scaleInPlace(1 / far);
    if (s.kind === 'zap') { this.lightning(a, x, y, z, color, thick, s.stay!); return; }
    if (s.kind === 'beam') {
      this.tracer(a, x, y, z, thick, color, s.stay); this.tracer(a, x, y, z, thick * 0.4, '#ffffff', s.stay! * 0.8);
      if (s.spiral) { const u = Vector3.Cross(d, Vector3.Up()).normalize(), v = Vector3.Cross(d, u); for (let t = 0.6, n = 0; t < Math.min(far, 46); t += 0.32, n++) { const c = Math.cos(n * 0.75) * 0.24, q = Math.sin(n * 0.75) * 0.24; this.glowPuffs.add(a.x + d.x * t + u.x * c + v.x * q, a.y + d.y * t + u.y * c + v.y * q, a.z + d.z * t + u.z * c + v.z * q, u.x * c * 2.4, u.y * c * 2.4 + v.y * q * 2.4, u.z * c * 2.4, rnd(0.5, 0.95), 0.2, CYAN, 0, 0.3, 0.95); } }
      const c = Color3.FromHexString(color); for (let i = 0; i < 6; i++) this.glowPuffs.add(x, y, z, rnd(-3, 3), rnd(0, 3), rnd(-3, 3), rnd(0.15, 0.4), 0.35, c, 2, 0, 1); return;
    }
    const arrow = s.kind === 'arrow', m = arrow ? this.bolt('pil') : this.models.get('spor' + color, () => this.models.merge('spor', [this.models.box(1, 1, 1, color)], this.models.glow)), len = Math.min(s.len, far);
    if (arrow) m.scaling.setAll(1.1); else m.scaling.set(thick * 1.5, thick * 1.5, len); m.position.copyFrom(a); m.lookAt(new Vector3(x, y, z));
    this.flying.push({ m, x: a.x, y: a.y, z: a.z, d, left: far, s, len, trail: 0 }); if (this.flying.length > 160) this.flying.shift()!.m.dispose();
    if (s.trail === 'damp') this.tracer(a, x, y, z, 0.035, '#dfe9ee', 0.45);
  }
  lightning(a: Vector3, x: number, y: number, z: number, color: string, thick: number, time: number) {
    const n = Math.max(3, Math.min(12, Math.round(Math.hypot(x - a.x, z - a.z) / 1.6))); let q = a;
    for (let k = 1; k <= n; k++) { const f = k / n, o = k < n ? 0.42 : 0, b = new Vector3(a.x + (x - a.x) * f + rnd(-o, o), a.y + (y - a.y) * f + rnd(-o, o), a.z + (z - a.z) * f + rnd(-o, o)); this.tracer(q, b.x, b.y, b.z, thick, color, time * rnd(0.7, 1.3)); if (k < n && Math.random() < 0.4) this.tracer(b, b.x + rnd(-1.1, 1.1), b.y + rnd(-0.9, 0.9), b.z + rnd(-1.1, 1.1), thick * 0.5, '#efe4ff', time * 0.7); q = b; }
  }
  updateShots(dt: number) {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i], step = Math.min(f.left, f.s.speed * 0.8 * dt); f.left -= step; f.x += f.d.x * step; f.y += f.d.y * step; f.z += f.d.z * step;
      const back = f.s.kind === 'arrow' ? 0.5 : Math.min(f.len, 9) / 2; f.m.position.set(f.x - f.d.x * back, f.y - f.d.y * back, f.z - f.d.z * back);
      if (f.s.trail === 'ild' || f.s.trail === 'røyk') for (f.trail += step; f.trail > 0.55; f.trail -= 0.55) { const t = f.trail; if (f.s.trail === 'ild') this.glowPuffs.add(f.x - f.d.x * t, f.y - f.d.y * t, f.z - f.d.z * t, rnd(-0.4, 0.4), rnd(0.2, 1), rnd(-0.4, 0.4), rnd(0.15, 0.35), rnd(0.15, 0.34), pick(FIRE), 0, 0.3, 0.8); else this.smoke.add(f.x - f.d.x * t, f.y - f.d.y * t, f.z - f.d.z * t, 0, 0.3, 0, 0.5, 0.12, SMOKE[1], 0, 1.6, 0.35); }
      if (f.left > 0.01) continue;
      this.flying.splice(i, 1);
      if (f.y < 0.25) this.burst(f.x, 0.1, f.z, 3, 2, [DUST], 0.14, 0.35); else if (f.s.kind !== 'arrow') this.glowPuffs.add(f.x, f.y, f.z, 0, 0.4, 0, 0.12, 0.35, SPARK, 0, 0.5, 0.9);
      if (f.s.stay && f.y < 0.4) this.stuck.push({ m: f.m, t: f.s.stay }); else f.m.dispose();
    }
    for (let i = this.stuck.length - 1; i >= 0; i--) if ((this.stuck[i].t -= dt) <= 0) this.stuck.splice(i, 1)[0].m.dispose();
  }
  /** Magasinet faller, det nye kommer opp fra hofta, eller patronene legges i én og én. */
  reloadPose(p: Player, g: InstancedMesh) {
    const id = this.sim().gunId(p), w = this.sim().weapon(p), load = LOADS[id], f = 1 - p.reload / w.reload!, ease = (a: number, b: number) => { const t = Math.max(0, Math.min(1, (f - a) / (b - a))); return t * t * (3 - 2 * t); }, s = ease(0, 0.12) * (1 - ease(0.88, 1));
    const jolt = (at: number) => Math.max(0, 1 - Math.abs(f - at) * 22), n = load.kind === 'mag' ? 1 : load.n, key = id + (load.kind === 'mag' ? 'm' : 'i');
    if (this.magKey !== key) { this.mag?.dispose(); this.magKey = key; this.mag = load.kind === 'mag' ? this.models.split(id, this.forged(p), load.part, true) : this.models.thing(load.item); this.mag.parent = g; this.loadStep = 0; }
    const m = this.mag!, tip = load.kind === 'item' && load.tip;
    let into = 0.72; // når det klikker
    if (load.kind === 'mag') { const t = ease(0.36, 0.72); m.setEnabled(f > 0.34); m.position.set(-0.42 * (1 - t), -0.42 * (1 - t), 0.12 * (1 - t)); m.rotation.set(0.5 * (1 - t), 0, -0.5 * (1 - t)); m.scaling.setAll(1.15); }
    else { const span = 0.66 / n, k = Math.min(n - 1, Math.max(0, Math.floor((f - 0.16) / span))), t0 = 0.16 + k * span, t = ease(t0, t0 + span * 0.85), [a, b, c] = load.port, z = tip ? 0.45 : 0.1; into = t0 + span * 0.85; m.setEnabled(f > 0.16 && f < into + 0.02); m.scaling.setAll(load.kind === 'item' && load.item === 'rakett' ? 1 : 1.7); m.position.set(a - 0.36 * (1 - t), b - (tip ? 0.1 : 0.5) * (1 - t), c + z * (1 - t)); m.rotation.set(tip ? Math.PI * 0 : 0.6 * (1 - t), 0, 0); }
    const step = load.kind === 'mag' ? (f > 0.72 ? 2 : f > 0.12 ? 1 : 0) : Math.floor(Math.max(0, f - 0.16) / (0.66 / n) + 0.15);
    if (step > this.loadStep) {
      this.loadStep = step; if (load.kind === 'mag' && step === 1) { this.sfx.play('magout'); const q = this.gunTip, x = (q.x + g.position.x) / 2, z = (q.z + g.position.z) / 2; const old = this.models.split(id, this.forged(p), load.part, true); old.position.copyFrom(g.position); old.rotation.copyFrom(g.rotation); old.scaling.copyFrom(g.scaling); this.falling.push({ m: old, v: 0.6, t: 1.6 }); void x; void z; } else this.sfx.play('magin');
    }
    return { pitch: (tip ? 0.55 : -0.35) * s + jolt(into) * 0.1, yaw: -1.05 * s, roll: (tip ? 0 : 0.3) * s, side: 0.16 * s, up: 0.14 * s + jolt(into) * 0.03 };
  }
  falling: { m: InstancedMesh; v: number; t: number }[] = [];
  forged(p: Player) { const m = this.sim().mods(p, this.sim().gunId(p)); return m.special ? 3 : m.dmg + m.clip + m.reload >= 3 ? 2 : 1; }
  /** Glimt i hånden når man får et nytt våpen. */
  grab() { for (let i = 0; i < 12; i++) this.glowPuffs.add(this.gunTip.x, this.gunTip.y, this.gunTip.z, rnd(-1.6, 1.6), rnd(-0.6, 1.8), rnd(-1.6, 1.6), rnd(0.3, 0.55), 0.3, SPARK, 0, 0.2, 0.9); }
  flash(p: Vector3, n = 5) { for (let i = 0; i < n; i++) this.bit(p.x, p.y, p.z, rnd(-2, 2), rnd(-1, 2), rnd(-2, 2), rnd(0.04, 0.1), rnd(0.12, 0.28), pick(FIRE)); this.glowPuffs.add(p.x, p.y, p.z, 0, 0, 0, 0.07, n > 6 ? 1.5 : 0.8, FIRE[0], 0, 0.4, 1); if (n > 6) this.bit(p.x, p.y, p.z, rnd(-0.5, 0.5), 0.8, rnd(-0.5, 0.5), 0.6, 0.3, SMOKE[1]); this.light(p.x, p.y + 0.3, p.z, n > 6 ? 2.2 : 1.1, FIRE[1]); }
  stream(p: Vector3, yaw: number, pitch: number, range: number, cols = FIRE) {
    for (let i = 0; i < 4; i++) { const a = yaw + rnd(-0.16, 0.16), v = range / 0.45 * rnd(0.75, 1.05); this.bit(p.x, p.y, p.z, Math.sin(a) * v, Math.sin(pitch) * v + rnd(-0.6, 0.9), Math.cos(a) * v, rnd(0.3, 0.48), rnd(0.2, 0.5), pick(cols)); }
    if (cols === FROST) for (let i = 0; i < 3; i++) { const a = yaw + rnd(-0.2, 0.2), v = range / 0.4; this.bits.add(p.x, p.y, p.z, Math.sin(a) * v, rnd(-0.4, 1.2), Math.cos(a) * v, 0.42, rnd(0.07, 0.16), FROST[1], 3); }
  }
  explode(x: number, y: number, z: number, plasma: boolean) {
    const c = plasma ? PLASMA : FIRE[1];
    this.glowPuffs.add(x, y + 0.4, z, 0, 0, 0, 0.16, 4.5, plasma ? PLASMA : FIRE[0], 0, 0.8, 1); this.light(x, y + 1.4, z, 4, c); this.spots.burn(x, z, rnd(1.3, 1.9));
    for (let i = 0; i < 16; i++) { const a = rnd(0, 6.28), u = rnd(0.4, 1); this.glowPuffs.add(x, y + 0.3, z, Math.cos(a) * 6 * u, rnd(1, 6), Math.sin(a) * 6 * u, rnd(0.25, 0.55), rnd(0.8, 1.7), plasma ? PLASMA : pick(FIRE), 1, 1, 0.85); }
    for (let i = 0; i < 14; i++) { const a = rnd(0, 6.28), u = rnd(3, 9); this.glowPuffs.add(x, y + 0.3, z, Math.cos(a) * u, rnd(3, 9), Math.sin(a) * u, rnd(0.4, 0.9), 0.17, plasma ? PLASMA : SPARK, 11, 0, 1); }
    for (let i = 0; i < 9; i++) { const a = rnd(0, 6.28), u = rnd(0.5, 2.4); this.smoke.add(x, y + 0.5, z, Math.cos(a) * u, rnd(0.8, 2.6), Math.sin(a) * u, rnd(1.1, 2), rnd(1.1, 1.9), SMOKE[0], -0.3, 1.3, 0.6); }
    for (let i = 0; i < 9; i++) this.bits.add(x, y + 0.2, z, rnd(-5, 5), rnd(3, 8), rnd(-5, 5), rnd(0.5, 1), rnd(0.08, 0.2), BROWN, 14);
  }
  burst(x: number, y: number, z: number, n: number, v: number, cols: Color3[], size: number, life: number, g = 12) {
    for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), u = rnd(0.2, 1); this.bit(x, y, z, Math.cos(a) * v * u, rnd(0.2, 1) * v, Math.sin(a) * v * u, rnd(life * 0.5, life), rnd(size * 0.5, size), pick(cols), g); }
  }

  /** Gjør hendelser fra spillreglene om til lyd og effekter. */
  event(e: GameEvent, me: number) {
    const sim = this.sim(), { sfx } = this;
    switch (e.t) {
      case 'shot': {
        const p = sim.players.get(e.pid)!, m = this.muzzle(p), w: WeaponDef = B.isGun(e.gun) ? B.WEAPONS[e.gun as B.GunType] : GUNS[e.gun as GunId];
        sfx.play(w.sound, m.x, m.z); const st = STYLES[e.gun as GunId];
        const heavy = w.dmg * (w.pellets ?? 1) > 90;
        if (w.kind === 'cone') this.stream(m, Math.atan2(e.ends[0][0] - m.x, e.ends[0][2] - m.z), 0, w.range, w.slow ? FROST : FIRE);
        else {
          if (st.flash) { const c = Color3.FromHexString(st.flash); this.glowPuffs.add(m.x, m.y, m.z, 0, 0, 0, 0.1, heavy ? 1.3 : 0.7, c, 0, 0.5, 1); for (let i = 0; i < 4; i++) this.glowPuffs.add(m.x, m.y, m.z, rnd(-1.6, 1.6), rnd(-1, 1.6), rnd(-1.6, 1.6), rnd(0.08, 0.18), 0.22, c, 0, 0, 1); this.light(m.x, m.y + 0.3, m.z, heavy ? 2.4 : 1.2, c); } else this.flash(m, heavy ? 10 : 4);
          this.shotN++; if (w.kind === 'hit') for (const [x, y, z] of e.ends) { if (st.every && this.shotN % st.every) this.launch(st, m, x, y, z, '#ffe0a0', 0.03); else this.launch(st, m, x, y, z); }
          if (st.shell) { const c = Color3.FromHexString(st.shell), r = this.pyaw; this.bits.add(m.x - Math.sin(r) * 0.7, m.y + 0.05, m.z - Math.cos(r) * 0.7, -Math.cos(r) * rnd(1.4, 2.4), rnd(1.6, 2.8), Math.sin(r) * rnd(1.4, 2.4), 0.8, 0.065, c, 11); }
        }
        this.recoil = Math.min(0.3, heavy ? 0.28 : 0.1); this.kick = Math.min(0.03, this.kick + (heavy ? 0.022 : w.rate > 9 ? 0.0025 : 0.007));
        this.player.arms('2H_Ranged_Shooting', true, 1.6);
        if (e.pid === me) this.shake = Math.max(this.shake, heavy ? 0.3 : w.rate > 9 ? 0.08 : 0.06);
        break;
      }
      case 'zap': { for (let i = 1; i < e.path.length; i += e.fence ? 2 : 1) { const [a, b] = [e.path[i - 1], e.path[i]]; this.lightning(new Vector3(a[0], a[1], a[2]), b[0], b[1], b[2], e.fence ? '#8fefff' : '#c9a8ff', 0.06, 0.15); } if (e.fence) sfx.play('fence', e.path[0][0], e.path[0][2]); break; }
      case 'spike': { const v = this.structs.get(e.id); if (v) v.pop = 1; sfx.play('spike', e.x, e.z); this.burst(e.x, 0.4, e.z, 3, 2, [BLOOD], 0.12, 0.4); break; }
      case 'lit': sfx.play('flame', e.x, e.z); this.light(e.x, 1, e.z, 2.5, FIRE[1]); break;
      case 'part': sfx.play('part'); this.light(e.x, 1.4, e.z, 4, PURPLE); for (let i = 0; i < 60; i++) { const a = i * 0.7; this.glowPuffs.add(e.x + Math.cos(a) * 0.6, 0.2 + i * 0.02, e.z + Math.sin(a) * 0.6, Math.cos(a) * 1.4, rnd(2, 5), Math.sin(a) * 1.4, rnd(0.7, 1.5), 0.32, i % 2 ? PURPLE : CYAN, 0.6, 0.2, 1); } break;
      case 'forged': { sfx.play('forge'); const f = sim.grid.forge; for (let i = 0; i < 40; i++) this.glowPuffs.add(f.x, 1.2, f.z, rnd(-4, 4), rnd(2, 6), rnd(-4, 4), rnd(0.4, 0.9), 0.16, pick([SPARK, FIRE[0]]), 11, 0, 1); break; }
      case 'tshot': {
        const s = sim.structs.get(e.id), v = this.structs.get(e.id); if (!s || !v) break;
        const len = (1.2 + s.lvl * 0.03) * GUNSIZE[s.lvl - 1], high = 1.75 * TALL[s.lvl - 1], side = Math.cos(s.yaw), fwd = Math.sin(s.yaw), m = new Vector3(center(s.x) + fwd * len, high, center(s.z) + side * len); v.kick = 1;
        sfx.play(e.gun, m.x, m.z);
        if (e.gun === 'flame' || e.gun === 'ice') { const n = sim.volley(s); for (let i = 0; i < n; i++) this.stream(m, s.yaw + (i - (n - 1) / 2) * 0.35, -0.1, sim.range(s), e.gun === 'ice' ? FROST : s.spec === 1 ? BLUEFIRE : FIRE); }
        else e.ends.forEach(([x, y, z]: number[], i: number) => { const o = i ? (i % 2 ? 0.2 : -0.2) : 0, a = new Vector3(m.x + side * o, m.y, m.z - fwd * o); if (e.gun === 'volt') { this.lightning(a, x, y, z, '#c9a8ff', 0.05 + s.lvl * 0.012, 0.16); this.light(a.x, a.y, a.z, 1.4, PURPLE); } else this.flash(a, e.gun === 'cannon' ? 8 : 2); if (e.gun === 'mg') this.launch(STYLES.mg, a, x, y, z, MG_COLOR[s.lvl - 1], 0.035 + s.lvl * 0.013); });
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
        if (e.amount > 0) { const q = this.enemies.get(e.id); if (q && (e.by === me || e.amount > 60)) { q.flinch = Math.min(1, q.flinch + (e.crit ? 0.6 : 0.3)); this.glowPuffs.add(e.x, e.y, e.z, 0, 0, 0, 0.09, e.crit ? 1.1 : 0.6, e.crit ? FIRE[0] : IMPACT, 0, 0.8, 1); const n = e.crit ? 6 : e.armor ? 5 : 2; for (let i = 0; i < n; i++) this.glowPuffs.add(e.x, e.y, e.z, rnd(-4, 4), rnd(0, 4.5), rnd(-4, 4), rnd(0.12, 0.3), 0.12, SPARK, 9, 0, 1); if (!e.armor) this.smoke.add(e.x, e.y, e.z, rnd(-0.6, 0.6), 0.6, rnd(-0.6, 0.6), 0.4, 0.4, DUST, 0, 1.6, 0.35); }
          if (Math.random() < 0.6) this.burst(e.x, e.y, e.z, e.crit ? 4 : 2, 2.4, [e.crit || e.armor ? SPARK : BLOOD], 0.13, 0.4); if (e.by === me && e.armor) sfx.play('clank'); if (e.by === me) { this.damageText(e.x, e.y, e.z, e.amount, e.crit); sfx.play(e.crit ? 'crit' : 'hit'); } }
        break;
      case 'killed': {
        const v = this.enemies.get(e.id); sfx.play(e.type === 'raider' ? 'ouch' : e.type, e.x, e.z); this.burst(e.x, e.y + 0.8, e.z, 8, 3, [DUST, BLOOD], 0.2, 0.6);
        if (e.elite) { sfx.play('bone', e.x, e.z); this.burst(e.x, e.y + 1.2, e.z, 26, 6, [SPARK, FIRE[0]], 0.2, 1, 9); }
        if (v) { const type = this.types.get(e.id)!; this.enemies.delete(e.id); this.types.delete(e.id); v.gun?.setEnabled(false); v.a.arms(''); v.a.play(type === 'raider' ? 'Death_A' : 'Death', false, 1.2); this.corpses.push({ v, type, t: B.ENEMIES[type].boss ? 5 : 2.8, x: 0, z: 0, land: B.ENEMIES[type].boss ? 0.9 : 0.45, side: Math.random() < 0.5 ? 1 : -1 }); const c = this.corpses.at(-1)!, dx = v.x - this.px, dz = v.z - this.pz, d = Math.hypot(dx, dz) || 1, push = B.ENEMIES[type].r > 1 ? 0.8 : 3.4; if (e.by === me) { c.x = dx / d * push; c.z = dz / d * push; } }
        break;
      }
      case 'dug': sfx.play('dug', e.x, e.z); sfx.play('digger', e.x, e.z); this.burst(e.x, 0.2, e.z, 16, 4.5, [DUST, BROWN, BROWN], 0.35, 0.9); break;
      case 'stomp': sfx.play('boom', e.x, e.z); this.burst(e.x, 0.2, e.z, 20, 6, [DUST], 0.5, 0.8); this.shake = Math.max(this.shake, 0.5 / (1 + Math.hypot(e.x - this.px, e.z - this.pz) / 9)); break;
      case 'attack': { const v = this.enemies.get(e.id); if (v) v.attack = e.type === 'raider' ? 0 : 0.75; if (e.type !== 'raider' && v) sfx.play(e.type, v.x, v.z); break; }
      case 'spawn': if (B.ENEMIES[e.type as B.EnemyType].boss) { const n = sim.enemies.get(e.id)!; sfx.play(e.type, n.x * 0.4, n.z * 0.4); this.shake = 0.5; } break;
      case 'boom': sfx.play('boom', e.x, e.z); this.explode(e.x, e.y, e.z, e.look === 'plasma'); if (e.look === 'bomb' || e.look === 'napalm') for (let i = 0; i < 3; i++) { const a = i * 2.1; this.explode(e.x + Math.cos(a) * 1.8, e.y, e.z + Math.sin(a) * 1.8, false); } if (e.look === 'pulse') for (let i = 0; i < 9; i++) this.explode(e.x + Math.cos(i * 0.7) * 5, 0.4, e.z + Math.sin(i * 0.7) * 5, true); if (e.look === 'mine') this.spots.burn(e.x, e.z, 2.4); this.shake = Math.max(this.shake, 0.4 / (1 + Math.hypot(e.x - this.px, e.z - this.pz) / 8)); break;
      case 'structhit': { const s = sim.structs.get(e.id); if (s) { sfx.play('structhit', center(s.x), center(s.z)); this.burst(center(s.x), 1, center(s.z), 5, 3, [BROWN, DUST], 0.18, 0.5); } break; }
      case 'destroyed': sfx.play('destroyed', e.x, e.z); this.burst(e.x, 0.8, e.z, 26, 5, [BROWN, DUST, ...SMOKE], 0.45, 0.9); break;
      case 'corehit': sfx.play('corehit', 0, 0); this.burst(0, 2.5, 0, 6, 4, [CYAN], 0.2, 0.5); break;
      case 'repair': if (Math.random() < 0.25) { const s = sim.structs.get(e.id); if (s) { sfx.play('repair'); this.burst(center(s.x), 1.2, center(s.z), 2, 2.5, [GREEN, SPARK], 0.12, 0.4); } } break;
      case 'placed': { const s = sim.structs.get(e.id)!; sfx.play('place'); this.burst(center(s.x), 0.2, center(s.z), 10, 3, [DUST], 0.25, 0.5); break; }
      case 'upgraded': { const s = sim.structs.get(e.id)!; sfx.play('upgrade'); const x = center(s.x), z = center(s.z), c = [SPARK, SPARK, FIRE[1], FIRE[2], CYAN][s.lvl - 1]; this.burst(x, 1, z, 14, 4, [c, SPARK], 0.16, 0.7, 4); this.updateStruct(s, 0); this.structs.get(s.id)!.pop = 1; for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283; this.glowPuffs.add(x + Math.cos(a) * 1.2, 0.2, z + Math.sin(a) * 1.2, 0, 3 + s.lvl * 0.5, 0, 0.8, 0.4, c, 0, 0.3, 0.9); } this.light(x, 2, z, 3, c); break; }
      case 'phit': if (e.pid === me) { sfx.play('ouch'); this.shake = Math.max(this.shake, 0.25); } break;
      case 'sold': case 'detach': case 'attach': case 'reload': case 'empty': case 'wave': case 'cleared': case 'lost': case 'level': sfx.play(e.t === 'sold' ? 'sell' : e.t); if (e.t === 'detach') this.grab(); if (e.t === 'reload') { this.magKey = ''; const a: any = this.player.anims.get('2H_Ranged_Reload'), len = a ? (a.to - a.from) / a.targetedAnimations[0].animation.framePerSecond : 1; this.player.arms('2H_Ranged_Reload', false, len / sim.weapon(sim.players.get(e.pid)!).reload!, true); } break;
      case 'pickup': sfx.play('detach'); this.grab(); break;
      case 'won': sfx.play('cleared'); break;
    }
    this.extras.event(e, me);
  }

  update(dt: number, alpha: number, prev: { x: number; y: number; z: number }, me: number, aiming: boolean) {
    const sim = this.sim(), k = 1 - Math.exp(-dt * 16), p = sim.players.get(me)!;
    this.crystal.rotation.y += dt * (sim.phase === 'wave' ? 1.6 : 0.6); this.crystal.position.y = 2.2 + Math.sin(performance.now() / 700) * 0.12;
    this.updatePlayer(p, dt, alpha, prev, aiming); this.lively(dt); this.extras.update(dt); this.meleeT -= dt; this.throwT -= dt;
    // Fiender
    for (const e of sim.enemies.values()) this.updateEnemy(e, dt, k);
    for (const [id, v] of this.enemies) if (!sim.enemies.has(id)) this.release(id, v);
    for (const [id, c] of this.crowns) if (!sim.enemies.has(id)) { c.dispose(); this.crowns.delete(id); }
    for (let i = this.corpses.length - 1; i >= 0; i--) { const c = this.corpses[i]; c.t -= dt; { const q = c.v.a.root.position, d = B.ENEMIES[c.type], f = Math.exp(-dt * 5); q.x += c.x * dt; q.z += c.z * dt; c.x *= f; c.z *= f; if (c.land > 0 && (c.land -= dt) <= 0) { const n = d.r > 1 ? 16 : 6; this.burst(q.x, 0.15, q.z, n, d.r > 1 ? 4 : 2, [DUST], d.r > 1 ? 0.5 : 0.25, 0.7); if (d.r > 0.9) { this.sfx.play('thud', q.x, q.z); this.shake = Math.max(this.shake, (d.boss ? 0.6 : 0.2) / (1 + Math.hypot(q.x - this.px, q.z - this.pz) / 9)); } } if (!HUMANS.includes(c.type) && !d.fly) c.v.a.root.rotation.z += (c.side * 0.22 - c.v.a.root.rotation.z) * Math.min(1, dt * 5); } if (c.v.a instanceof Flyer) { c.v.a.tick(dt); const r = c.v.a.root.position; r.y = Math.max(c.t < 0.8 ? -2 : 0.25, r.y - dt * (c.t < 0.8 ? 1.6 : 7)); } else if (c.t < 0.8) c.v.a.root.position.y -= dt * (B.ENEMIES[c.type].boss ? 3 : 1.6); if (c.t <= 0) { c.v.a.show(false); this.pool.get(c.type)!.push(c.v); this.corpses.splice(i, 1); } }
    for (const s of sim.structs.values()) this.updateStruct(s, dt);
    for (const id of this.structs.keys()) if (!sim.structs.has(id)) this.dropStruct(id);
    this.sync(sim.shells, this.shells, (s: Shell, m) => { const kind = s.look === 'cluster' ? 'granat' : s.look === 'grenade' ? 'granat' : s.look;
      if (!m) { m = this.models.thing(kind); m.scaling.setAll(s.look === 'grenade' ? 1.9 : s.look === 'cluster' ? 1.4 : 1); if (s.owner === me) { const o = this.muzzle(p); (m as any).off = [o.x - s.x, o.y - s.y, o.z - s.z]; } m.lookAt(new Vector3(m.position.x + s.vx, m.position.y + s.vy, m.position.z + s.vz)); }
      const o = (m as any).off; if (o) for (let i = 0; i < 3; i++) o[i] *= Math.exp(-dt * 9); const x = s.x + (o?.[0] ?? 0), y = s.y + (o?.[1] ?? 0), z = s.z + (o?.[2] ?? 0); m.position.set(x, y, z);
      if (kind === 'rakett' || s.look === 'rocket') { m.lookAt(new Vector3(x + s.vx, y + s.vy, z + s.vz)); for (let i = 0; i < 4; i++) { const t = rnd(0.3, 1.2) / 46; this.glowPuffs.add(x - s.vx * t, y - s.vy * t, z - s.vz * t, rnd(-0.6, 0.6), rnd(-0.3, 0.6), rnd(-0.6, 0.6), rnd(0.12, 0.3), rnd(0.3, 0.6), pick(FIRE), 0, 0.3, 0.9); } this.smoke.add(x - s.vx * 0.02, y - s.vy * 0.02, z - s.vz * 0.02, 0, 0.4, 0, 1.1, 0.4, SMOKE[1], 0, 2, 0.5); this.light(x, y, z, 1.6, FIRE[1]); }
      else if (s.look === 'plasma') { m.rotation.x += dt * 14; m.rotation.y += dt * 9; m.scaling.setAll(1 + Math.sin(shared.time * 40) * 0.18); for (let i = 0; i < 2; i++) this.glowPuffs.add(x + rnd(-0.1, 0.1), y + rnd(-0.1, 0.1), z + rnd(-0.1, 0.1), rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(-0.6, 0.6), 0.28, 0.36, PLASMA, 0, 0.2, 0.8); this.light(x, y, z, 1.5, PLASMA); }
      else if (kind === 'granat') { m.rotation.x += dt * 13; m.rotation.z += dt * 5; if (Math.random() < 0.8) this.smoke.add(x, y, z, 0, 0.3, 0, 0.5, 0.18, SMOKE[1], 0, 1.4, 0.5); if (s.look === 'cluster') this.glowPuffs.add(x, y, z, 0, 0, 0, 0.12, 0.22, FIRE[1], 0, 0, 1); }
      else { this.smoke.add(x, y, z, 0, 0.3, 0, 0.6, 0.3, SMOKE[0], 0, 1.4, 0.5); }
      return m; });
    this.sync(sim.items, this.items, (it: Item, m) => { if (!m) { m = this.models.gun(it.gun.type, it.gun.lvl); m.position.set(it.x, 0.5, it.z); m.rotation.set(0, 0, 0.3); } m.rotation.y += dt * 1.5; if (Math.random() < dt * 8) this.bit(it.x + rnd(-0.4, 0.4), 0.2, it.z + rnd(-0.4, 0.4), 0, 1.4, 0, 0.8, 0.09, SPARK); return m; });
    for (let i = this.tracers.length - 1; i >= 0; i--) { const t = this.tracers[i]; t.t -= dt; if (t.t <= 0) { t.m.dispose(); this.tracers.splice(i, 1); } else { const f = Math.min(1, t.t / t.max * 1.4) * t.thick; t.m.scaling.x = t.m.scaling.y = f; } }
    this.updateShots(dt);
    for (let i = this.falling.length - 1; i >= 0; i--) { const f = this.falling[i]; f.t -= dt; f.v -= 14 * dt; f.m.position.y = Math.max(0.12, f.m.position.y + f.v * dt); if (f.m.position.y > 0.13) f.m.rotation.x += dt * 5; if (f.t <= 0) { f.m.dispose(); this.falling.splice(i, 1); } }
    const cam = this.scene.activeCamera!.getWorldMatrix().m; shared.time = (shared.time + dt) % 3600; this.lamp.intensity *= Math.exp(-dt * 13); if (this.lamp.intensity < 0.02) this.lamp.intensity = 0;
    this.heart.intensity = 0.8 + Math.sin(shared.time * 2) * 0.15 + this.extras.night * 0.9;
    for (const v of this.enemies) { const e = sim.enemies.get(v[0]); if (!e || e.under) continue; const d = B.ENEMIES[e.type]; if (!this.shadow || d.fly) this.spots.put(v[1].x, v[1].z, d.r * (d.fly ? 2.6 : 3.4), d.fly ? 0.4 : 0.5); }
    if (!this.shadow) this.spots.put(this.px, this.pz, 1.7, 0.5);
    for (const t of sim.structs.values()) if (!B.isTrap(t.type)) this.spots.put(center(t.x), center(t.z), 3.3, 0.55);
    this.spots.flush(dt); this.glowPuffs.update(dt, cam); this.smoke.update(dt, cam); this.bits.update(dt); this.updateBars();
    this.sun.position.set(this.px + 33, 60, this.pz - 25);
    this.shake = Math.max(0, this.shake - dt * 1.4);
  }
  sync<T, M extends InstancedMesh>(from: Map<number, T>, to: Map<number, M>, f: (t: T, m?: M) => M) {
    for (const [id, t] of from) to.set(id, f(t, to.get(id)));
    for (const [id, m] of to) if (!from.has(id)) { m.dispose(); to.delete(id); }
  }
  updatePlayer(p: Player, dt: number, a: number, prev: { x: number; y: number; z: number }, aiming: boolean) {
    const jump = Math.hypot(p.x - prev.x, p.z - prev.z) > 3;
    this.px = jump ? p.x : prev.x + (p.x - prev.x) * a; this.py = prev.y + (p.y - prev.y) * a; this.pz = jump ? p.z : prev.z + (p.z - prev.z) * a;
    const act = this.player, i = p.input; act.root.position.set(this.px, this.py, this.pz);
    this.pyaw = lerpAngle(this.pyaw, i.yaw, 1 - Math.exp(-dt * 18)); act.root.rotation.y = this.pyaw;
    this.me = p.id; this.recoil *= Math.exp(-dt * 18);
    { const hit = this.sim().ray(i.ox, i.oy, i.oz, i.dx, i.dy, i.dz, 60); this.aimAt.set(i.ox + i.dx * hit.d, i.oy + i.dy * hit.d, i.oz + i.dz * hit.d); }
    act.root.rotation.x = 0;
    if (p.roll > 0 && p.dead <= 0) { const f = 1 - p.roll / ROLL.time, a = f * 6.2832, h = 0.75, yaw = Math.atan2(p.rollX, p.rollZ); act.arms(''); act.play('Dodge_Forward', false, 1.4); act.root.rotation.set(a, yaw, 0); act.root.position.set(this.px - Math.sin(a) * h * Math.sin(yaw), this.py + h - Math.cos(a) * h, this.pz - Math.sin(a) * h * Math.cos(yaw)); if (Math.random() < dt * 40) this.smoke.add(this.px, 0.15, this.pz, rnd(-0.5, 0.5), 0.5, rnd(-0.5, 0.5), 0.6, 0.5, DUST, 0, 1.4, 0.5); return; }
    if (p.dead > 0) { act.arms(''); act.play('Death_A', false); return; }
    const own = this.sim().gunId(p), fl = this.forged(p), load = LOADS[own], out = !p.held && p.reload > 0 && load.kind === 'mag' && p.reload / this.sim().weapon(p).reload! < 0.88 && p.reload / this.sim().weapon(p).reload! > 0.27, key = p.held ? p.held.type + p.held.lvl : own + fl + (out ? 'x' : '');
    if (key !== this.playerGunKey) {
      if (this.playerGun) { this.cast(this.playerGun, false); if (this.mag) this.mag.parent = null; this.playerGun.dispose(); }
      this.playerGunKey = key; this.playerGun = out && load.kind === 'mag' ? this.models.split(own, fl, load.part, false) : this.models.gun(p.held?.type ?? own, p.held?.lvl ?? fl); if (this.mag) { this.mag.parent = this.playerGun; if (p.reload <= 0) this.mag.setEnabled(false); } this.playerGun.scaling.setAll(p.held ? 0.85 : 1.12); this.cast(this.playerGun);
    }
    const sp = Math.hypot(i.mx, i.mz), v = this.sim().speed(p) / 5.6;
    if (p.y > 0.05) act.play('Jump_Idle');
    else if (sp < 0.1) act.play('Idle');
    else {
      const f = (i.mx * Math.sin(i.yaw) + i.mz * Math.cos(i.yaw)) / sp, r = (-i.mx * Math.cos(i.yaw) + i.mz * Math.sin(i.yaw)) / sp;
      act.play(f < -0.5 ? 'Walking_Backwards' : Math.abs(r) > 0.75 ? (r > 0 ? 'Running_Strafe_Right' : 'Running_Strafe_Left') : 'Running_A', true, v * (f < -0.5 ? 1.6 : 1.05));
      if (p.y === 0 && i.sprint && Math.random() < dt * 14) this.bit(this.px, 0.1, this.pz, rnd(-0.6, 0.6), 0.8, rnd(-0.6, 0.6), 0.35, 0.16, DUST);
    }
    if (this.meleeT > 0 || this.throwT > 0 || p.reload > 0) return;
    if (i.repair) act.arms('Interact'); else if (!i.fire || aiming || act.upper !== '2H_Ranged_Shooting') act.arms(i.fire ? act.upper || '2H_Ranged_Aiming' : '2H_Ranged_Aiming');
  }
  updateEnemy(e: Enemy, dt: number, k: number) {
    let v = this.enemies.get(e.id);
    if (!v) { v = this.pool.get(e.type)!.pop() ?? this.makeEnemy(e.type); v.a.show(true); v.y = e.under ? -3 : e.y; v.x = e.x; v.z = e.z; v.yaw = e.yaw; v.attack = 0; v.flinch = v.tilt = 0; v.a.root.rotation.set(0, 0, 0); v.a.root.scaling.setAll(SCALE[e.type] * (B.ENEMIES[e.type].boss ? 1 : 0.9 + (e.id * 0.618 % 1) * 0.24) * (e.elite ? 1.22 : 1)); this.enemies.set(e.id, v); this.types.set(e.id, e.type); }
    v.x += (e.x - v.x) * k; v.z += (e.z - v.z) * k; v.yaw = lerpAngle(v.yaw, e.yaw, k); v.attack -= dt;
    v.y += ((e.under ? -3 : e.y) - v.y) * (1 - Math.exp(-dt * (e.under ? 16 : 9))); v.a.root.position.set(v.x, v.y, v.z);
    if (e.under && Math.random() < dt * 40) { const a = rnd(0, 6.28); this.bits.add(v.x + Math.cos(a) * 0.6, 0.1, v.z + Math.sin(a) * 0.6, rnd(-0.8, 0.8), rnd(1, 2.6), rnd(-0.8, 0.8), 0.5, rnd(0.15, 0.32), BROWN, 9); if (Math.random() < 0.4) this.bit(v.x, 0.2, v.z, 0, 0.8, 0, 0.6, 0.4, DUST); }
    if (v.a instanceof Flyer) v.a.tick(dt); v.a.root.rotation.y = v.yaw;
    { const D = B.ENEMIES[e.type], big = D.r > 1 ? 0.35 : 1; v.flinch = Math.max(0, v.flinch - dt * 3.2); v.tilt += ((e.stun > 0 ? 0.32 * big : 0) - v.tilt) * Math.min(1, dt * 9); v.a.root.rotation.x = -(Math.sin(Math.min(1, v.flinch) * 1.57) * 0.26 * big) - v.tilt * 0.5; v.a.root.rotation.z = v.tilt * Math.sin(shared.time * 11);
      if (e.type === 'gold' && Math.random() < dt * 40) this.glowPuffs.add(v.x + rnd(-0.6, 0.6), rnd(0.2, 1.8), v.z + rnd(-0.6, 0.6), 0, 0.8, 0, 0.8, 0.16, FIRE[0], 0, 0, 1);
      if ((e.brave > 0 || e.type === 'alpha') && Math.random() < dt * (e.type === 'alpha' ? 26 : 8)) { const a = rnd(0, 6.28), r = D.r * 1.2; this.glowPuffs.add(v.x + Math.cos(a) * r, v.y + 0.15, v.z + Math.sin(a) * r, 0, 1.6, 0, 0.6, 0.2, FIRE[2], 0, 0, 1); }
      if (e.ward > 0) for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) { const a = rnd(0, 6.28), h = rnd(0.2, D.height); this.glowPuffs.add(v.x + Math.cos(a) * D.r * 1.6, v.y + h, v.z + Math.sin(a) * D.r * 1.6, 0, 0.4, 0, 0.4, 0.35, PURPLE, 0, 0, 1); }
      if (e.type === 'spitter' && Math.random() < dt * 4) this.glowPuffs.add(v.x + Math.sin(v.yaw) * 1.1, 1.5, v.z + Math.cos(v.yaw) * 1.1, 0, -1.2, 0, 0.6, 0.12, ACIDGREEN, 2, 0, 1);
      if (e.moving && !e.under && !D.fly && D.r > 0.9) { const beat = D.boss ? 0.62 : 0.5, n = Math.floor((shared.time + e.id * 0.37) / beat); if (n !== v.step) { v.step = n; const d = Math.hypot(v.x - this.px, v.z - this.pz); if (d < 40) this.sfx.play(D.boss ? 'bigstep' : 'step', v.x, v.z); this.burst(v.x, 0.1, v.z, D.boss ? 5 : 2, 1.6, [DUST], D.boss ? 0.4 : 0.22, 0.6); if (D.boss && d < 22) this.shake = Math.max(this.shake, 0.16 * (1 - d / 22)); } } }
    if (e.elite) { let c = this.crowns.get(e.id); if (!c) this.crowns.set(e.id, c = this.models.thing('krone')); const d = B.ENEMIES[e.type], part = d.parts.at(-1)!; c.setEnabled(!e.under); c.scaling.setAll(d.boss ? 1.6 : d.r > 1 ? 1.3 : 0.8); c.position.set(v.x + Math.sin(v.yaw) * part.f * 1.2, v.y + d.height * 1.28 + 0.15 + Math.sin(shared.time * 3) * 0.06, v.z + Math.cos(v.yaw) * part.f * 1.2); c.rotation.y = shared.time * 1.5; if (!e.under && Math.random() < dt * 12) this.glowPuffs.add(v.x + rnd(-d.r, d.r), v.y + rnd(0.2, d.height), v.z + rnd(-d.r, d.r), 0, 0.7, 0, 0.7, 0.13, SPARK, 0, 0, 1); }
    if (e.type === 'raider') { v.a.arms(e.moving ? '2H_Ranged_Aiming' : '2H_Ranged_Shooting'); v.a.play(e.moving ? 'Running_A' : 'Idle', true, 0.75); }
    else if (v.attack > 0) v.a.play('Attack', true, B.ENEMIES[e.type].boss ? 1 : 1.3);
    else v.a.play(e.moving ? (['raptor', 'digger', 'spitter', 'alpha', 'gold'].includes(e.type) ? 'Run' : 'Walk') : 'Idle', true, e.type === 'gold' ? 1.9 : e.type === 'raptor' ? 1.3 : e.type === 'trike' || e.type === 'stego' ? 1.5 : 1.2);
    if (e.slow > 0 && Math.random() < dt * 14) this.bit(v.x + rnd(-0.6, 0.6), v.y + rnd(0.3, B.ENEMIES[e.type].height * 0.7), v.z + rnd(-0.6, 0.6), 0, -0.4, 0, 0.5, 0.14, pick(FROST));
    if (e.burn > 0 && Math.random() < dt * 25) { const h = B.ENEMIES[e.type].height, r = B.ENEMIES[e.type].r; this.bit(v.x + rnd(-r, r), v.y + rnd(0.3, h * 0.8), v.z + rnd(-r, r), 0, 2, 0, 0.4, 0.3, pick(FIRE)); }
  }
  updateStruct(s: Struct, dt: number) {
    const sim = this.sim(), x = center(s.x), z = center(s.z), links = B.isWall(s.type) ? sim.links(s) : s.type === 'gate' ? (sim.gateAlongX(s.x, s.z) ? 1 : 0) : 0;
    let v = this.structs.get(s.id); const hf = s.hp / sim.structHp(s), hurt = B.isTrap(s.type) ? 0 : hf < 0.33 ? 2 : hf < 0.66 ? 1 : 0;
    if (v && (v.hurt !== hurt || v.lvl !== s.lvl || v.hasGun !== s.gun || v.links !== links || v.spent !== s.open && s.type === 'mine')) { this.dropStruct(s.id); v = undefined; }
    if (!v) {
      const base = this.models.struct(s.type, s.lvl, links, s.type === 'mine' && s.open, hurt); base.position.set(x, 0, z); this.cast(base);
      v = { hurt, spent: s.open, base, orbs: [], arrow: null, pop: 0, links, leaves: [], swing: s.open ? 1 : 0, pivot: null, gun: null, lvl: s.lvl, hasGun: s.gun, kick: 0, yaw: s.yaw, drop: 1 };
      if (s.gun) { v.pivot = new TransformNode('tårn'); v.pivot.position.set(x, 1.7 * TALL[s.lvl - 1], z); v.gun = this.models.gun(s.type as B.GunType, s.lvl); v.gun.scaling.setAll(GUNSIZE[s.lvl - 1]); v.gun.parent = v.pivot; this.cast(v.gun); }
      if (B.isGun(s.type) && s.lvl === 5) for (let i = 0; i < 3; i++) v.orbs.push(this.models.get('krystallkule', () => this.models.merge('krystallkule', [this.models.cyl(0.12, 0.005, 0.2, 5, '#5fd0e8', { at: [0, -0.1, 0] }), this.models.cyl(0.005, 0.12, 0.26, 5, '#bff0ff', { at: [0, 0.13, 0] })])));
      if (s.type === 'catapult') { v.pivot = new TransformNode('arm'); v.pivot.parent = base; v.pivot.position.set(0, 1.45, 0.16); v.gun = this.models.catapultArm(s.lvl); v.gun.parent = v.pivot; this.cast(v.gun); }
      if (s.type === 'gate') {
        if (!links) base.rotation.y = Math.PI / 2;
        for (const side of [1, -1]) { const hinge = new TransformNode('hengsel'), leaf = this.models.leaf(s.lvl); hinge.parent = base; hinge.position.x = side * 0.76; leaf.parent = hinge; if (side > 0) leaf.rotation.y = Math.PI; this.cast(leaf); v.leaves.push(hinge); }
      }
      this.structs.set(s.id, v);
    }
    if (B.isGun(s.type)) {
      v.pop = Math.max(0, v.pop - dt * 2.2); const l = s.lvl - 1, k = 1 + Math.sin(v.pop * Math.PI) * 0.18, t = shared.time;
      v.base.scaling.set(GROW[l] * k, TALL[l] * k, GROW[l] * k);
      v.orbs.forEach((o, i) => { const a = t * 1.3 + i * 2.094; o.position.set(x + Math.cos(a) * 1.25, 2.05 + Math.sin(t * 2 + i * 2) * 0.22, z + Math.sin(a) * 1.25); o.rotation.y = t * 3; o.scaling.setAll(1.25); });
      if (s.lvl === 4 && Math.random() < dt * 14) this.glowPuffs.add(x + (Math.random() < 0.5 ? 1 : -1) * 0.78 * GROW[l], 1.62 * TALL[l], z + 0.35 * GROW[l], 0, 1.1, 0, 0.45, 0.42, pick(FIRE), 0, 0.2, 0.8);
      // Gul pil over tårn du har råd til å oppgradere.
      const can = sim.phase === 'build' && s.lvl < B.MAX_LEVEL && sim.scrap >= sim.upgradeCost(s) && Math.hypot(x - this.px, z - this.pz) < 18 && Math.hypot(x - this.px, z - this.pz) > 4.5;
      if (can && !v.arrow) v.arrow = this.models.get('opp-pil', () => this.models.merge('opp-pil', [this.models.cyl(0.005, 0.2, 0.22, 4, '#f0a63c', { at: [0, 0.2, 0] }), this.models.box(0.11, 0.2, 0.11, '#f0a63c')], this.models.glow));
      if (v.arrow) { v.arrow.setEnabled(can); v.arrow.position.set(x, 3.05 * TALL[l] + Math.sin(t * 3) * 0.12, z); v.arrow.rotation.y = t * 2; }
    }
    const t = shared.time, near = Math.hypot(x - this.px, z - this.pz) < 45;
    if (s.type === 'spikes') { v.pop = Math.max(0, v.pop - dt * 2.6); v.base.scaling.y = 0.45 + 0.75 * Math.sqrt(v.pop); }
    else if (B.isSupport(s.type)) { v.pop = Math.max(0, v.pop - dt * 2.2); const k = (0.94 + s.lvl * 0.06) * (1 + Math.sin(v.pop * Math.PI) * 0.18); v.base.scaling.setAll(k); if (near) {
      if (s.type === 'scrapper' && Math.random() < dt * 5) this.smoke.add(x + 0.5, 2.3 * k, z - 0.5, 0.2, 1, 0, 1.8, 0.4, SMOKE[0], -0.1, 1.6, 0.4);
      if (s.type === 'med' && Math.random() < dt * 9) { const a = rnd(0, 6.28), r = rnd(0.6, B.STRUCTS.med.range! * 0.8); this.glowPuffs.add(x + Math.cos(a) * r, 0.15, z + Math.sin(a) * r, 0, 1.1, 0, 1, 0.16, GREEN, 0, 0, 0.9); }
      if (s.type === 'banner' && Math.random() < dt * 6) this.glowPuffs.add(x + rnd(-0.9, 0.9), 0.3, z + rnd(-0.9, 0.9), 0, 1.7, 0, 1, 0.14, SPARK, 0, 0, 0.9); } if (s.type === 'banner') v.base.rotation.y = Math.sin(t * 1.3 + s.id) * 0.16; }
    else if (s.type === 'tar' && near) { if (s.look > 0) { for (let i = 0; i < 2; i++) if (Math.random() < dt * 45) this.glowPuffs.add(x + rnd(-0.9, 0.9), 0.2, z + rnd(-0.9, 0.9), rnd(-0.2, 0.2), rnd(1.4, 3), rnd(-0.2, 0.2), rnd(0.35, 0.7), rnd(0.4, 0.9), pick(FIRE), 0, 0.3, 0.8); } else if (Math.random() < dt * 0.8) this.smoke.add(x + rnd(-0.5, 0.5), 0.15, z + rnd(-0.5, 0.5), 0, 0.3, 0, 0.8, 0.2, SMOKE[0], 0, 1, 0.5); }
    else if (s.type === 'fence' && near && Math.random() < dt * 1.6) this.lightning(new Vector3(x + rnd(-0.9, 0.9), rnd(0.4, 1.7), z), x + rnd(-0.9, 0.9), rnd(0.4, 1.7), z, '#8fefff', 0.025, 0.09);
    else if (s.type === 'mine' && !s.open && near && t % 1.4 < dt) this.glowPuffs.add(x, 0.34, z, 0, 0, 0, 0.45, 0.5, FIRE[2], 0, 0, 1);
    if (v.leaves.length) { v.swing += ((s.open ? 1 : 0) - v.swing) * (1 - Math.exp(-dt * 9)); v.leaves[0].rotation.y = -v.swing * 1.65; v.leaves[1].rotation.y = v.swing * 1.65; }
    if (s.type === 'catapult') { v.kick = Math.max(0, v.kick - dt * 0.9); v.yaw = lerpAngle(v.yaw, s.yaw, 1 - Math.exp(-dt * 6)); v.base.rotation.y = v.yaw; const f = 1 - v.kick; v.pivot!.rotation.x = v.kick <= 0 ? 0 : f < 0.12 ? f / 0.12 * 1.9 : 1.9 * (1 - (f - 0.12) / 0.88); }
    else if (v.pivot && v.gun) { v.kick = Math.max(0, v.kick - dt * 9); v.yaw = lerpAngle(v.yaw, s.yaw, 1 - Math.exp(-dt * 20)); v.pivot.rotation.set(-s.pitch, v.yaw, 0); v.gun.position.z = -v.kick * (s.type === 'cannon' ? 0.3 : 0.08); }
    if (s.type === 'ice' && near && Math.random() < dt * 5) this.smoke.add(x + rnd(-0.6, 0.6), 1.7, z + rnd(-0.6, 0.6), 0, -0.5, 0, 1.2, 0.4, WHITE, 0, 1, 0.25); if (s.type === 'volt' && near && Math.random() < dt * 2) this.lightning(new Vector3(x + rnd(-0.4, 0.4), 2.4 * TALL[s.lvl - 1], z + rnd(-0.4, 0.4)), x + rnd(-0.7, 0.7), 1.7, z + rnd(-0.7, 0.7), '#c9a8ff', 0.025, 0.09);
    if (s.lvl === 5 && B.isGun(s.type) && Math.random() < dt * 3) this.bit(x + rnd(-0.8, 0.8), rnd(0.4, 1.4), z + rnd(-0.8, 0.8), 0, 0.9, 0, 0.8, 0.07, CYAN);
    if (s.hp < sim.structHp(s) * 0.35 && Math.random() < dt * 7) this.bit(x + rnd(-0.5, 0.5), 1.5, z + rnd(-0.5, 0.5), 0.3, 1.6, 0, 1.1, 0.35, pick(SMOKE));
  }
  updateBars() {
    const sim = this.sim(), cam = this.scene.activeCamera!; let n = 0;
    const inv = cam.getWorldMatrix().m, rx = inv[0], ry = inv[1], rz = inv[2], ux = inv[4], uy = inv[5], uz = inv[6], fx = inv[8], fy = inv[9], fz = inv[10];
    const quad = (x: number, y: number, z: number, w: number, h: number, dx: number, c: number[]) => {
      if (n >= 400) return; const o = n * 16, m = this.barMats;
      m[o] = rx * w; m[o + 1] = ry * w; m[o + 2] = rz * w; m[o + 3] = 0; m[o + 4] = ux * h; m[o + 5] = uy * h; m[o + 6] = uz * h; m[o + 7] = 0; m[o + 8] = fx; m[o + 9] = fy; m[o + 10] = fz; m[o + 11] = 0;
      m[o + 12] = x + rx * dx; m[o + 13] = y + ry * dx; m[o + 14] = z + rz * dx; m[o + 15] = 1; this.barCols.set(c, n * 4); n++;
    };
    const bar = (x: number, y: number, z: number, w: number, f: number, c: number[]) => { quad(x, y, z, w + 0.08, 0.2, 0, [0.08, 0.1, 0.1, 1]); quad(x + fx * 0.03, y + fy * 0.03, z + fz * 0.03, w * f, 0.12, -w * (1 - f) / 2 * 1, c); };
    for (const e of sim.enemies.values()) if (e.hp < e.max && !e.under) { const v = this.enemies.get(e.id); if (v) bar(v.x, v.y + B.ENEMIES[e.type].height + 0.7, v.z, B.ENEMIES[e.type].boss ? 3 : B.ENEMIES[e.type].r > 1 ? 1.8 : 1.1, Math.max(0, e.hp / e.max), e.elite || e.type === 'gold' ? [1, 0.78, 0.2, 1] : [0.93, 0.36, 0.25, 1]); }
    for (const s of sim.structs.values()) { const f = s.hp / sim.structHp(s); if (f < 0.995) bar(center(s.x), B.isGun(s.type) ? 2.75 * TALL[s.lvl - 1] : B.isTrap(s.type) ? 0.9 : 2.9, center(s.z), 1.4, f, f < 0.35 ? [0.95, 0.65, 0.2, 1] : [0.5, 0.85, 0.5, 1]); }
    if (!n) { this.barMats.fill(0, 0, 15); this.barMats[15] = 1; n = 1; }
    this.bars.thinInstanceCount = n;
    { this.bars.thinInstanceBufferUpdated('matrix'); this.bars.thinInstanceBufferUpdated('color'); }
  }
  enemyScreenPos(): { type: B.EnemyType; x: number; z: number }[] { return [...this.enemies].map(([id, v]) => ({ type: this.types.get(id)!, x: v.x, z: v.z })); }
}
export { Matrix, N, wallHeight };
export const setTwist = (v: number) => { TWIST = v; };
