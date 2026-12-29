/** Alle former som bygges i koden, pluss innlasting av de ferdige figurene. */
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Scene } from '@babylonjs/core/scene';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/loaders/glTF/2.0';
import { isGun, isSupport, isTrap, isWall, type EnemyType, type GunType, type StructType } from '../core/balance.ts';
import type { GunId } from '../core/arsenal.ts';
import { DARK, forge, gateFrame, gateLeaf, handGun, ORANGE, portal, shard, specialWall, STEEL, STONE, support, towerBase, towerGun, trap, wall } from './shapes.ts';
import { KIND, material } from './look.ts';
import { rng } from '../core/grid.ts';
import type { Prop, Theme } from './themes.ts';
import trex from '../../assets/models/TRex.glb';
import trike from '../../assets/models/Triceratops.glb';
import raptor from '../../assets/models/Velociraptor.glb';
import stego from '../../assets/models/Stegosaurus.glb';
import apato from '../../assets/models/Apatosaurus.glb';
import para from '../../assets/models/Parasaurolophus.glb';
import rogue from '../../assets/models/Rogue.glb';
import barbarian from '../../assets/models/Barbarian.glb';

const X90 = Math.PI / 2;
const hex = (h: string) => { const c = Color3.FromHexString(h); return new Color4(c.r, c.g, c.b, 1); };
/** Fargejustering, så dyrene skiller seg fra hverandre og fra bakken. */
const LIGHTEN: Record<EnemyType, number[]> = { raptor: [1.45, 1.15, 0.9], trike: [1.15, 1.15, 1.35], trex: [1.5, 1.45, 1.1], raider: [1, 1, 1], ptero: [1, 1, 1], digger: [1.5, 1.05, 0.7], stego: [1.35, 1.2, 0.95], apato: [1.35, 1.5, 1.6] };
/** Mønster på huden: 0 striper, 1 flekker, 2 skjolder. Deretter styrke og farge. */
const SKIN: Partial<Record<EnemyType, [number, number, string]>> = { raptor: [0, 0.8, '#5c3a2a'], trike: [2, 0.7, '#6a6f9c'], trex: [1, 0.75, '#5b5a34'], digger: [0, 0.75, '#54301c'], stego: [1, 0.7, '#9a4a2a'], apato: [2, 0.75, '#4f7a8c'] };
/** Hvilket materiale en farge betyr. */
const WOODS = ['#8a6242', '#a0764c', '#6d4527', '#8b6b48', '#6f5339', '#7c573a', '#936b43', '#87603b', '#6f4c2f'], STONES = ['#8d8f8a', '#7b7d78', '#6d7f78', '#5f7168', '#dfe6e2', '#9a9c96', '#8b8d87', '#6f726d', '#b3b5ae'], ENERGY = ['#5fd0e8', '#bff0ff', '#8f6bd6', '#7dff9a', '#ff7b6b'];
function kindOf(h: string) {
  if (WOODS.includes(h)) return KIND.wood; if (STONES.includes(h)) return KIND.stone; if (ENERGY.includes(h)) return KIND.energy;
  const c = Color3.FromHexString(h); return Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 0.16 ? KIND.metal : KIND.plain;
}
type V3 = [number, number, number];
interface PartOpt { at?: V3; rot?: V3 }

export class Models {
  mat: StandardMaterial;
  tree: StandardMaterial;
  glow: StandardMaterial;
  assets = {} as Record<EnemyType | 'player', AssetContainer>;
  private templates = new Map<string, Mesh>();
  /** Fargene på brettet som bygges nå. */
  theme: Theme | null = null;
  private tone(c: Color4, kind: number, up = 0): Color4 {
    const t = this.theme; if (!t) return c;
    const mix = (h: string, f: number) => { const o = hex(h), l = (c.r + c.g + c.b) / 1.08; return new Color4(c.r + (o.r * l - c.r) * f, c.g + (o.g * l - c.g) * f, c.b + (o.b * l - c.b) * f, 1); };
    if (kind === KIND.leaf) { if (t.leaf) c = mix(t.leaf[0], t.leaf[1]); if (t.snow) { const f = t.snow * Math.max(0.25, Math.min(1, up)); c = new Color4(c.r + (0.95 - c.r) * f, c.g + (0.98 - c.g) * f, c.b + (1 - c.b) * f, 1); } }
    if (kind === KIND.stone) { const o = hex(t.rock), l = (c.r + c.g + c.b) / 1.66; c = new Color4(o.r * l, o.g * l, o.b * l, 1); if (t.snow && up > 0.55) c = new Color4(0.93, 0.96, 1, 1); }
    return c;
  }

  constructor(private scene: Scene) {
    this.mat = material(scene, 'farger', 'BUILD'); this.tree = material(scene, 'trær', 'TREE');
    this.glow = new StandardMaterial('glød', scene); this.glow.disableLighting = true; this.glow.emissiveColor = Color3.White();
  }
  private finish(m: Mesh, color: string, o: PartOpt) {
    const n = m.getTotalVertices(), c = hex(this.theme?.trunk && (color === '#6f5339' || color === '#8b6b48') ? this.theme.trunk : color), k = kindOf(color), arr = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b, k], i * 4);
    m.setVerticesData(VertexBuffer.ColorKind, arr);
    m.position.fromArray(o.at ?? [0, 0, 0]); m.rotation.fromArray(o.rot ?? [0, 0, 0]);
    return m;
  }
  box(w: number, h: number, d: number, color: string, o: PartOpt = {}) { return this.finish(CreateBox('b', { width: w, height: h, depth: d }, this.scene), color, o); }
  cyl(top: number, bottom: number, h: number, sides: number, color: string, o: PartOpt = {}) { return this.finish(CreateCylinder('c', { diameterTop: top * 2, diameterBottom: bottom * 2, height: h, tessellation: sides }, this.scene), color, o); }
  ball(r: number, color: string, o: PartOpt = {}, scale: V3 = [1, 1, 1]) { const m = CreateIcoSphere('s', { radius: r, subdivisions: 1, flat: true }, this.scene); m.scaling.fromArray(scale); return this.finish(m, color, o); }
  merge(name: string, parts: Mesh[], mat = this.mat): Mesh {
    const m = Mesh.MergeMeshes(parts, true, true)!; m.name = name; m.convertToFlatShadedMesh(); m.material = mat; m.isPickable = false;
    return m;
  }
  /** Kopi av en delt form. Alle kopier tegnes i samme kall. */
  get(name: string, make: () => Mesh) {
    let t = this.templates.get(name);
    if (!t) { t = make(); t.setEnabled(true); t.isVisible = false; t.receiveShadows = t.material === this.mat; this.templates.set(name, t); }
    const i = t.createInstance(name); i.isPickable = false; i.alwaysSelectAsActiveMesh = false;
    return i;
  }

  /** Våpen. Løpet peker mot +Z, grepet er i origo. */
  gunParts(type: GunId | GunType, lvl = 1) { return isGun(type) ? towerGun(this, type, lvl) : handGun(this, type, lvl - 1); }
  /** Våpenet uten magasin, eller bare magasinet. Brukes når man lader. */
  split(type: GunId, lvl: number, part: number, only: boolean) { return this.get(`gun-${type}-${lvl}-${only ? 'mag' : 'tom'}`, () => { const all = this.gunParts(type, lvl), take = all.filter((m, i) => (i === part) === only || (m.dispose(), false)); return this.merge('g', take); }); }
  /** Ting som legges i våpenet eller skytes ut av det. */
  thing(name: string) {
    const X = Math.PI / 2, z = { rot: [X, 0, 0] as V3 };
    return this.get('ting-' + name, () => this.merge('ting', name === 'hagl' ? [this.cyl(0.035, 0.035, 0.11, 8, '#c4412f', z), this.cyl(0.038, 0.038, 0.035, 8, '#e8c04a', { ...z, at: [0, 0, -0.06] })]
      : name === 'patron' ? [this.cyl(0.026, 0.026, 0.1, 7, '#e8c04a', z), this.cyl(0.004, 0.024, 0.05, 7, '#b87333', { ...z, at: [0, 0, 0.075] })]
      : name === 'granat' ? [this.cyl(0.06, 0.06, 0.12, 8, '#5d7a45', z), this.ball(0.06, '#e08a2e', { at: [0, 0, 0.06] }), this.cyl(0.063, 0.063, 0.03, 8, '#e8c04a', { ...z, at: [0, 0, -0.05] })]
      : name === 'celle' ? [this.box(0.1, 0.1, 0.2, '#33393f'), this.box(0.11, 0.05, 0.14, '#5fd0e8'), this.box(0.12, 0.12, 0.03, '#e8c04a', { at: [0, 0, 0.1] })]
      : name === 'pil' ? [this.cyl(0.016, 0.016, 0.8, 5, '#8a6242', z), this.cyl(0.002, 0.045, 0.16, 5, '#aab7c2', { ...z, at: [0, 0, 0.45] }), this.box(0.12, 0.008, 0.14, '#c4412f', { at: [0, 0, -0.34] }), this.box(0.008, 0.12, 0.14, '#c4412f', { at: [0, 0, -0.34] })]
      : name === 'krone' ? [this.cyl(0.3, 0.27, 0.16, 10, '#e8c04a'), ...[0, 1, 2, 3, 4].map(i => this.cyl(0.004, 0.09, 0.24, 4, '#e8c04a', { at: [Math.cos(i * 1.257) * 0.25, 0.17, Math.sin(i * 1.257) * 0.25] })), ...[0, 1, 2].map(i => this.ball(0.05, '#c4412f', { at: [Math.cos(i * 2.09) * 0.28, 0.02, Math.sin(i * 2.09) * 0.28] }))]
      : name === 'plasma' ? [this.ball(0.24, '#7dff9a'), this.cyl(0.34, 0.34, 0.03, 12, '#e4ffe9'), this.cyl(0.34, 0.34, 0.03, 12, '#e4ffe9', z)]
      : name === 'cannon' ? [this.ball(0.2, '#2b2e31')]
      : [this.cyl(0.1, 0.1, 0.6, 8, '#5d7a45', z), this.cyl(0.005, 0.1, 0.24, 8, '#c4412f', { ...z, at: [0, 0, 0.42] }), ...[0, 1].map(i => this.box(i ? 0.02 : 0.4, i ? 0.4 : 0.02, 0.18, '#33393f', { at: [0, 0, -0.24] }))], name === 'plasma' ? this.glow : this.mat));
  }
  gun(type: GunId | GunType, lvl = 1) { return this.get(`gun-${type}-${lvl}`, () => this.merge('g', this.gunParts(type, lvl))); }
  structParts(type: StructType, lvl = 1, links = 0b11, spent = false): Mesh[] {
    return type === 'wall' ? wall(this, links, lvl) : isWall(type) ? specialWall(this, links, lvl, type) : type === 'gate' ? gateFrame(this, lvl) : isTrap(type) ? trap(this, type, lvl, spent) : isSupport(type) ? support(this, type, lvl) : towerBase(this, type, lvl);
  }
  /** Bygg uten våpen. Tårnets våpen festes i høyde 1.7. links = retningene en mur går i. */
  struct(type: StructType, lvl = 1, links = 0b11, spent = false) { return this.get(`bygg-${type}-${lvl}-${isWall(type) ? links : 0}${spent ? 'x' : ''}`, () => this.merge('b', this.structParts(type, lvl, links, spent))); }
  forge() { return this.get('smie', () => this.merge('smie', forge(this))); }
  portal(found: number, need: number) { return this.get(`portal-${found}`, () => this.merge('portal', portal(this, found, need))); }
  shard() { return this.get('portaldel', () => this.merge('portaldel', shard(this))); }
  leaf(lvl: number) { return this.get(`dør-${lvl}`, () => this.merge('d', gateLeaf(this, lvl))); }
  core() {
    const p = [this.cyl(2.1, 2.6, 0.5, 8, STONE, { at: [0, 0.25, 0] }), this.cyl(1.6, 1.8, 0.4, 8, DARK, { at: [0, 0.7, 0] })];
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; p.push(this.box(0.35, 3.4, 0.35, STEEL, { at: [Math.cos(a) * 1.5, 2, Math.sin(a) * 1.5] }), this.box(0.45, 0.2, 0.45, ORANGE, { at: [Math.cos(a) * 1.5, 3.7, Math.sin(a) * 1.5] })); }
    p.push(this.cyl(1.9, 1.9, 0.25, 8, DARK, { at: [0, 3.95, 0] }), this.cyl(0.1, 0.5, 1.6, 6, STEEL, { at: [0, 4.8, 0] }));
    const base = this.merge('kjerne', p);
    const crystal = this.merge('krystall', [this.cyl(0.75, 0.02, 0.9, 6, '#7fe9ff', { at: [0, -0.45, 0] }), this.cyl(0.02, 0.75, 1.3, 6, '#b5f4ff', { at: [0, 0.65, 0] })], this.glow);
    crystal.position.y = 2.2;
    return { base, crystal };
  }
  /** Bulkete form med mørkere underside, til trekroner, stein og busker. */
  private blob(r: number, color: string, at: V3, scale: V3, seed: number, kind: number, rough = 0.22, sub = 2) {
    const m = CreateIcoSphere('s', { radius: r, subdivisions: sub, flat: false }, this.scene), p = m.getVerticesData(VertexBuffer.PositionKind)!, n = p.length / 3, base = hex(color), col = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = p[i * 3] / r, y = p[i * 3 + 1] / r, z = p[i * 3 + 2] / r, h = Math.sin(x * 4.1 + seed) * Math.sin(y * 3.7 + seed * 1.7) * Math.sin(z * 4.3 + seed * 0.6) + 0.5 * Math.sin((x + y - z) * 6 + seed * 2.3), k = 1 + h * rough, l = 0.68 + 0.42 * Math.min(1, Math.max(0, y * 0.5 + 0.55)), c = this.tone(base, kind, y);
      p[i * 3] *= k * scale[0]; p[i * 3 + 1] *= k * scale[1]; p[i * 3 + 2] *= k * scale[2]; col.set([c.r * l, c.g * l, c.b * l, kind], i * 4);
    }
    m.setVerticesData(VertexBuffer.PositionKind, p); m.setVerticesData(VertexBuffer.ColorKind, col); m.position.fromArray(at); return m;
  }
  /** Fri flate av trekanter, synlig fra begge sider. */
  sheet(tris: V3[][], cols: string[], kind = KIND.plain) {
    const pos: number[] = [], ind: number[] = [], nor: number[] = [], col: number[] = [];
    tris.forEach((t, k) => { const c = this.tone(hex(cols[k % cols.length]), kind, k % 2 ? 1 : 0.55); for (const o of [[0, 1, 2], [0, 2, 1]]) { const a = Vector3.FromArray(t[o[0]]), n = Vector3.Cross(Vector3.FromArray(t[o[1]]).subtract(a), Vector3.FromArray(t[o[2]]).subtract(a)).normalize(); for (const i of o) { ind.push(pos.length / 3); pos.push(...t[i]); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b, kind); } } });
    const m = new Mesh('flate', this.scene), v = new VertexData(); v.positions = pos; v.indices = ind; v.normals = nor; v.colors = col; v.uvs = new Array(pos.length / 3 * 2).fill(0); v.applyToMesh(m); return m;
  }
  /** Alt som kan stå på et brett. */
  prop(name: Prop): Mesh {
    const S = KIND.stone, up = <T,>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));
    switch (name) {
      case 'palm': case 'broad': case 'fir': { const t = this.trees(), k = ['palm', 'broad', 'fir'].indexOf(name); t.forEach((m, i) => { if (i !== k) m.dispose(); }); return t[k]; }
      case 'rock': return this.rock(); case 'fern': return this.fern(); case 'bush': return this.bush(); case 'log': return this.log();
      case 'cactus': { const c = '#5f8f4a', d = '#4f7d40', arm = (s: number, y: number, h: number) => [this.cyl(0.17, 0.17, 0.7, 8, d, { at: [s * 0.45, y, 0], rot: [0, 0, X90] }), this.cyl(0.15, 0.18, h, 8, c, { at: [s * 0.78, y + h / 2 - 0.08, 0] }), this.ball(0.16, c, { at: [s * 0.78, y + h - 0.08, 0] })]; return this.merge('kaktus', [this.cyl(0.27, 0.32, 3, 9, c, { at: [0, 1.5, 0] }), this.ball(0.28, c, { at: [0, 3, 0] }), ...arm(1, 1.3, 1.1), ...arm(-1, 1.8, 0.8), this.ball(0.13, '#e88aa0', { at: [0, 3.3, 0] })], this.tree); }
      case 'dead': { const t = '#6f5339', b = (x: number, y: number, z: number, l: number, rx: number, rz: number, r = 0.09) => this.cyl(r * 0.35, r, l, 5, t, { at: [x, y, z], rot: [rx, 0, rz] }); return this.merge('dødt tre', [this.cyl(0.16, 0.34, 2.6, 7, t, { at: [0, 1.3, 0], rot: [0.05, 0, 0.06] }), b(0.5, 2.7, 0, 1.6, 0, -0.8, 0.13), b(-0.55, 2.4, 0.1, 1.5, 0.2, 0.95, 0.12), b(-0.1, 3.2, -0.2, 1.7, -0.25, 0.12, 0.13), b(0.95, 3.4, 0.2, 0.9, 0.5, -0.2), b(-1.1, 3, 0.4, 0.9, 0.6, 0.3), b(0.2, 2, 0.5, 1.2, 1, 0), b(0.3, 0.15, 0.3, 0.8, 1.2, -0.8, 0.12), b(-0.35, 0.15, -0.1, 0.8, -0.3, 1.3, 0.12)], this.tree); }
      case 'crystal': { const c = ['#8f6bd6', '#5fd0e8', '#bff0ff']; return this.merge('krystaller', [this.blob(0.8, STONE, [0, 0.1, 0], [1.2, 0.5, 1.2], 7, S, 0.2, 1), ...up(7, i => { const a = i * 2.4, h = i ? 1 + (i * 37 % 10) * 0.13 : 3.1, r = i ? 0.55 : 0; return this.cyl(0.01, 0.17 + h * 0.07, h, 6, c[i % 3], { at: [Math.cos(a) * r, h / 2, Math.sin(a) * r], rot: [Math.sin(a) * 0.35 * +!!i, 0, -Math.cos(a) * 0.35 * +!!i] }); })]); }
      case 'shroom': return this.merge('sopp', [[0, 0, 0.62], [0.42, 0.2, 0.36], [-0.3, 0.35, 0.28], [0.1, -0.42, 0.42]].flatMap(([x, z, k], i) => [this.cyl(0.09 * k * 1.6, 0.13 * k * 1.6, k, 7, '#e8dcc4', { at: [x, k / 2, z] }), this.cyl(0.05 * k, 0.62 * k, 0.42 * k, 9, i % 2 ? '#e0703a' : '#c8402f', { at: [x, k * 1.1, z] }), this.ball(0.07 * k, '#fff4e0', { at: [x + 0.25 * k, k * 1.18, z] }), this.ball(0.06 * k, '#fff4e0', { at: [x - 0.18 * k, k * 1.2, z + 0.15 * k] })]));
      case 'ribs': { const c = '#e8dcc4', p: Mesh[] = [this.cyl(0.13, 0.16, 3.2, 7, c, { at: [0, 0.16, 0], rot: [X90, 0, 0] })]; for (let i = 0; i < 6; i++) { const k = 1 - Math.abs(i - 2.2) * 0.13; for (const s of [1, -1]) p.push(this.cyl(0.07, 0.1, 1.1 * k, 5, c, { at: [s * 0.55 * k, 0.55 * k, i * 0.5 - 1.3], rot: [0, 0, -s * 0.75] }), this.cyl(0.02, 0.07, 0.9 * k, 5, c, { at: [s * 0.72 * k, 1.32 * k, i * 0.5 - 1.3], rot: [0, 0, s * 0.6] })); } p.push(this.ball(0.42, c, { at: [0, 0.38, 1.95] }, [0.8, 0.8, 1.3]), this.ball(0.1, DARK, { at: [0.22, 0.5, 2.15] }), this.ball(0.1, DARK, { at: [-0.22, 0.5, 2.15] })); return this.merge('bein', p); }
      case 'spire': return this.merge('steinsøyle', [this.blob(0.95, STONE, [0, 0.9, 0], [1, 1.5, 1], 3, S, 0.18), this.blob(0.7, STONE, [0.12, 2.3, 0.05], [1, 1.4, 1], 8, S, 0.2), this.blob(0.5, STONE, [0.05, 3.5, 0], [1.1, 1, 1.1], 12, S, 0.2), this.blob(0.45, STONE, [0.95, 0.25, 0.4], [1, 0.8, 1], 5, S, 0.2, 1)], this.tree);
      case 'flower': return this.merge('blomster', up(7, i => { const a = i * 2.4, r = 0.12 + i * 0.06, h = 0.26 + (i % 3) * 0.08, x = Math.cos(a) * r, z = Math.sin(a) * r; return [this.cyl(0.012, 0.016, h, 3, '#5f9f4e', { at: [x, h / 2, z] }), this.cyl(0.09, 0.03, 0.06, 6, ['#f2d25e', '#e88aa0', '#f4f0ff', '#8f9cf0'][i % 4], { at: [x, h, z] }), this.ball(0.032, '#f0a63c', { at: [x, h + 0.04, z] })]; }).flat(), this.tree);
      case 'reed': return this.merge('siv', up(9, i => { const a = i * 2.4, r = i * 0.045, h = 0.9 + (i % 4) * 0.22, x = Math.cos(a) * r, z = Math.sin(a) * r, t: V3 = [Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1]; return [this.cyl(0.008, 0.02, h, 3, '#7a8f4a', { at: [x, h / 2, z], rot: t }), ...(i % 3 ? [] : [this.cyl(0.04, 0.04, 0.24, 6, '#6d4527', { at: [x, h * 0.94, z], rot: t })])]; }).flat(), this.tree);
      case 'pebble': return this.merge('småstein', [this.blob(0.28, STONE, [0, 0.08, 0], [1.1, 0.7, 1], 4, S, 0.2, 1), this.blob(0.17, STONE, [0.38, 0.05, 0.12], [1, 0.7, 1], 6, S, 0.2, 1), this.blob(0.13, STONE, [-0.2, 0.04, 0.32], [1, 0.7, 1], 9, S, 0.2, 1)], this.tree);
    }
  }
  trees(): Mesh[] {
    const leaf = KIND.leaf, palm: Mesh[] = [], trunk = '#8b6b48';
    for (let i = 0; i < 5; i++) palm.push(this.cyl(0.15 - i * 0.008, 0.21 - i * 0.012, 0.8, 7, trunk, { at: [0.03 * i * i * 0.45, 0.38 + i * 0.74, 0], rot: [0, i, -0.03 * i] }));
    const top: V3 = [0.24, 3.75, 0], fr: V3[][] = [];
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * 6.283 + (i % 2) * 0.15, up = i % 2 ? 0.55 : 0.2, len = i % 2 ? 1.7 : 2.1, dx = Math.cos(a), dz = Math.sin(a), at = (t: number, w: number, d = 0): V3 => [top[0] + dx * len * t - dz * w, top[1] + up * t * 2 - 1.75 * t * t - d, top[2] + dz * len * t + dx * w];
      const ws = [0.05, 0.3, 0.33, 0.22, 0]; for (let k = 0; k < 4; k++) { const t0 = k / 4, t1 = (k + 1) / 4; for (const s of [1, -1]) fr.push([at(t0, 0), at(t1, 0), at(t0, ws[k] * s, 0.12)], [at(t1, 0), at(t1, ws[k + 1] * s, 0.12), at(t0, ws[k] * s, 0.12)]); }
    }
    palm.push(this.sheet(fr, ['#4f9a4a', '#4f9a4a', '#5fae52', '#5fae52'], leaf), this.ball(0.13, '#7c573a', { at: [0.38, 3.6, 0.1] }), this.ball(0.13, '#7c573a', { at: [0.15, 3.58, -0.14] }));
    const broad = [this.cyl(0.17, 0.36, 2.4, 8, '#6f5339', { at: [0, 1.2, 0] }), this.cyl(0.07, 0.12, 1.2, 5, '#6f5339', { at: [0.42, 2.2, 0.1], rot: [0, 0, -0.8] }), this.cyl(0.07, 0.12, 1.1, 5, '#6f5339', { at: [-0.4, 2, -0.15], rot: [0.2, 0, 0.8] }),
      this.blob(1.3, '#4a8a44', [0, 3.3, 0], [1.05, 0.82, 1.05], 1, leaf), this.blob(0.95, '#5f9f4e', [0.85, 3.2, 0.4], [1, 0.8, 1], 2, leaf), this.blob(0.92, '#417c3f', [-0.85, 2.95, -0.35], [1, 0.8, 1], 3, leaf), this.blob(0.8, '#6cab56', [-0.1, 4.1, 0.25], [1, 0.75, 1], 4, leaf), this.blob(0.72, '#457f41', [0.15, 2.85, -0.95], [1, 0.8, 1], 5, leaf)];
    const fir: Mesh[] = [this.cyl(0.12, 0.24, 1.5, 7, '#6f5339', { at: [0, 0.75, 0] })], ft: V3[][] = [], fc: string[] = [];
    for (let l = 0; l < 5; l++) { // lag på lag med spisse greiner
      const y = 1.05 + l * 0.72, r = 1.45 - l * 0.26, n = 9;
      for (let i = 0; i < n; i++) { const a = i / n * 6.283 + l * 0.37, b = a + 6.283 / n, m = (a + b) / 2, r2 = r * (0.62 + (i % 3) * 0.03); ft.push([[0, y + 1.15, 0], [Math.cos(a) * r2, y + 0.14, Math.sin(a) * r2], [Math.cos(m) * r, y - 0.12, Math.sin(m) * r]], [[0, y + 1.15, 0], [Math.cos(m) * r, y - 0.12, Math.sin(m) * r], [Math.cos(b) * r2, y + 0.14, Math.sin(b) * r2]]); fc.push(l % 2 ? '#3a7c52' : '#33704a', l % 2 ? '#438a5b' : '#3a7c52'); }
    }
    fir.push(this.sheet(ft, fc, leaf));
    return [this.merge('palme', palm, this.tree), this.merge('tre', broad, this.tree), this.merge('gran', fir, this.tree)];
  }
  rock() { const s = KIND.stone; return this.merge('stein', [this.blob(1, STONE, [0, 0.42, 0], [1.08, 0.85, 0.92], 7, s, 0.2), this.blob(0.55, '#7b7d78', [0.8, 0.18, 0.5], [1, 0.8, 1], 9, s, 0.2, 1), this.blob(0.36, '#9a9c94', [-0.75, 0.12, 0.55], [1, 0.8, 1], 12, s, 0.2, 1), this.blob(0.62, '#62804e', [-0.1, 0.88, 0], [1.05, 0.4, 0.9], 5, KIND.leaf, 0.15, 1)], this.tree); }
  fern() {
    const t: V3[][] = [];
    for (let i = 0; i < 14; i++) { const a = i * 2.4, dx = Math.cos(a), dz = Math.sin(a), l = 0.45 + (i % 4) * 0.12, p = (u: number, w: number): V3 => [dx * l * u - dz * w, 0.02 + (1.5 - l * 0.5) * u * 0.8 - 0.8 * u * u, dz * l * u + dx * w]; t.push([p(0, 0), p(0.5, 0.07), p(0.5, -0.07)], [p(0.5, 0.07), p(1, 0), p(0.5, -0.07)]); }
    return this.merge('bregne', [this.sheet(t, ['#4f9443', '#6fb85a'], KIND.leaf)], this.tree);
  }
  bush() { const l = KIND.leaf; return this.merge('busk', [[0, 0.32, 0, 0.5], [0.42, 0.26, 0.15, 0.4], [-0.4, 0.24, 0.1, 0.38], [0.1, 0.25, -0.4, 0.4], [0.05, 0.6, 0.02, 0.33]].map(([x, y, z, r], i) => this.blob(r, i % 2 ? '#64a350' : '#548f49', [x, y, z], [1.1, 0.85, 1.05], i * 3 + 1, l, 0.12)).concat([[0.1, 0.94, 0.05], [-0.42, 0.6, 0.2], [0.5, 0.62, 0.3], [-0.1, 0.62, -0.5], [0.25, 0.75, 0.35]].map((p, i) => this.ball(0.06, i % 2 ? '#f2d25e' : '#e88aa0', { at: p as V3 }))), this.tree); }
  log() { return this.merge('stokk', [this.cyl(0.24, 0.28, 2.4, 9, '#6f5339', { at: [0, 0.24, 0], rot: [0, 0, Math.PI / 2] }), this.cyl(0.06, 0.09, 0.5, 5, '#6f5339', { at: [0.4, 0.5, 0.1], rot: [0.4, 0, 0.4] }), this.blob(0.3, '#62804e', [-0.3, 0.42, 0], [1.7, 0.4, 0.8], 4, KIND.leaf, 0.2, 1)], this.tree); }
  /** Gresstue med fem strå. */
  tuft() {
    const t: V3[][] = [];
    for (let i = 0; i < 5; i++) { const a = i * 2.4, r = 0.05 + i * 0.035, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 0.028, h = 0.26 + (i % 3) * 0.08, lx = Math.cos(a) * 0.14, lz = Math.sin(a) * 0.14; t.push([[x - Math.sin(a) * w, 0, z + Math.cos(a) * w], [x + Math.sin(a) * w, 0, z - Math.cos(a) * w], [x + lx, h, z + lz]]); }
    const pos: number[] = [], nor: number[] = [], col: number[] = [], ind: number[] = [];
    for (const k of t) for (const p of k) { ind.push(ind.length); pos.push(...p); nor.push(0, 1, 0); col.push(1, 1, 1, 1); }
    const m = new Mesh('gress', this.scene), v = new VertexData(); v.positions = pos; v.normals = nor; v.colors = col; v.indices = ind; v.applyToMesh(m); m.material = material(this.scene, 'gress', 'GRASS'); m.isPickable = false; return m;
  }
  mountain() {
    const peak = (r: number, h: number, x: number, z: number, seed: number) => {
      const m = CreateCylinder('f', { diameterTop: 0.6, diameterBottom: r * 2, height: h, tessellation: 16, subdivisions: 7 }, this.scene), p = m.getVerticesData(VertexBuffer.PositionKind)!, n = p.length / 3, col = new Float32Array(n * 4), H = this.theme?.hills ?? ['#74857f', '#5b7a5c', '#e8eeec'], rock = hex(H[0]), low = hex(H[1]), snow = hex(H[2]);
      for (let i = 0; i < n; i++) {
        const y = p[i * 3 + 1] / h + 0.5, a = Math.atan2(p[i * 3 + 2], p[i * 3]), k = 1 + (Math.sin(a * 5 + seed) * 0.2 + Math.sin(a * 3 + y * 7 + seed * 2) * 0.16) * (1 - y * 0.4);
        p[i * 3] *= k; p[i * 3 + 2] *= k; p[i * 3 + 1] += Math.sin(a * 4 + seed + y * 9) * h * 0.035 * (y > 0.05 ? 1 : 0);
        const line = 0.66 + Math.sin(a * 5 + seed) * 0.08, c = y > line ? snow : y < 0.26 ? low : rock; col.set([c.r, c.g, c.b, KIND.stone], i * 4);
      }
      m.setVerticesData(VertexBuffer.PositionKind, p); m.setVerticesData(VertexBuffer.ColorKind, col); m.position.set(x, h / 2, z); return m;
    };
    return this.merge('fjell', [peak(9, 14, 0, 0, 1), peak(6.5, 9, 6.5, 3, 4), peak(5, 6.5, -6, 2, 2)], this.tree);
  }
  /** Kropp og vinge til flygeøglen. Nesen peker mot +Z. */
  ptero() {
    const B1 = '#8d5a4a', B2 = '#c98a5c', K = '#e7c08a', r = rng(5); void r;
    const body = this.merge('øgle', [this.ball(0.36, B1, {}, [0.8, 0.75, 1.7]), this.ball(0.2, B2, { at: [0, 0.16, 0.72] }, [0.75, 0.85, 1.5]), this.ball(0.21, B1, { at: [0, 0.3, 1.08] }, [0.8, 0.85, 1.2]), this.cyl(0.005, 0.11, 0.85, 5, K, { at: [0, 0.25, 1.62], rot: [X90, 0, 0] }), this.cyl(0.005, 0.09, 0.7, 4, '#c4412f', { at: [0, 0.5, 0.78], rot: [-1.15, 0, 0] }), this.cyl(0.01, 0.1, 0.8, 5, B1, { at: [0, 0, -0.85], rot: [-X90, 0, 0] }), this.box(0.07, 0.06, 0.06, '#1b1b1b', { at: [0.13, 0.38, 1.2] }), this.box(0.07, 0.06, 0.06, '#1b1b1b', { at: [-0.13, 0.38, 1.2] }), this.cyl(0.03, 0.05, 0.4, 4, K, { at: [0.14, -0.25, -0.45], rot: [0.9, 0, 0] }), this.cyl(0.03, 0.05, 0.4, 4, K, { at: [-0.14, -0.25, -0.45], rot: [0.9, 0, 0] })]);
    const wing = this.merge('vinge', [this.sheet([[[0.12, 0.05, 0.45], [1.25, 0.12, 0.62], [1.05, 0.02, -0.35]], [[0.12, 0.05, 0.45], [1.05, 0.02, -0.35], [0.12, 0, -0.6]], [[1.25, 0.12, 0.62], [2.5, 0.05, -0.25], [1.05, 0.02, -0.35]]], [B2, '#b97750', '#d79a68']), this.cyl(0.03, 0.05, 1.18, 5, B1, { at: [0.68, 0.09, 0.54], rot: [0, -0.15, -X90] }), this.cyl(0.01, 0.035, 1.55, 5, B1, { at: [1.87, 0.09, 0.19], rot: [0, 0.6, -X90] })]);
    body.setEnabled(false); wing.setEnabled(false); return { body, wing };
  }

  async load(progress: (p: number) => void) {
    const files: [EnemyType | 'player', Uint8Array][] = [['raptor', raptor], ['trike', trike], ['trex', trex], ['stego', stego], ['apato', apato], ['digger', para], ['raider', barbarian], ['player', rogue]];
    let n = 0;
    await Promise.all(files.map(async ([key, data]) => {
      const c = await LoadAssetContainerAsync(new File([data as BlobPart], key + '.glb'), this.scene, { pluginExtension: '.glb' });
      let skin: StandardMaterial | undefined;
      for (const m of c.meshes) {
        if (!m.getTotalVertices()) continue;
        m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
        const colors = m.getVerticesData(VertexBuffer.ColorKind);
        if (colors) { // lineære farger over til skjermfarger
          for (let i = 0; i < colors.length; i++) if (i % 4 < 3) colors[i] = Math.min(1, Math.pow(colors[i], 1 / 2.2) * LIGHTEN[key as EnemyType][i % 4]);
          m.setVerticesData(VertexBuffer.ColorKind, colors); m.hasVertexAlpha = false; const [k, w, t] = SKIN[key as EnemyType]!; m.material = skin ??= material(this.scene, key, 'BEAST', { pat: [k, w], tint: t });
        } else {
          const s = material(this.scene, key, 'HUMAN'); s.diffuseTexture = (m.material as any).albedoTexture;
          if (key === 'raider') s.diffuseColor = new Color3(1, 0.62, 0.55);
          m.material = s;
        }
      }
      this.assets[key] = c; progress(++n / files.length);
    }));
  }
}
export const matrix = (x: number, y: number, z: number, yaw: number, s: number, sy = s) => Matrix.Compose(new Vector3(s, sy, s), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(x, y, z));
