/** Alle former som bygges i koden, pluss innlasting av de ferdige figurene. */
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateIcoSphere } from '@babylonjs/core/Meshes/Builders/icoSphereBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Scene } from '@babylonjs/core/scene';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/loaders/glTF/2.0';
import type { StructType, WeaponType, EnemyType } from '../core/balance.ts';
import trex from '../../assets/models/TRex.glb';
import trike from '../../assets/models/Triceratops.glb';
import raptor from '../../assets/models/Velociraptor.glb';
import rogue from '../../assets/models/Rogue.glb';
import barbarian from '../../assets/models/Barbarian.glb';

const hex = (h: string) => { const c = Color3.FromHexString(h); return new Color4(c.r, c.g, c.b, 1); };
const STEEL = '#6f7b84', DARK = '#33393f', SAND = '#b59a6a', WOOD = '#8a6242', ORANGE = '#e08a2e', BLUE = '#5fd0e8', RED = '#c4412f', STONE = '#8d8f8a';
/** Fargejustering, så dyrene skiller seg fra hverandre og fra bakken. */
const LIGHTEN: Record<EnemyType, number[]> = { raptor: [1.45, 1.15, 0.9], trike: [1.15, 1.15, 1.35], trex: [1.5, 1.45, 1.1], raider: [1, 1, 1] };
type V3 = [number, number, number];
interface PartOpt { at?: V3; rot?: V3 }

export class Models {
  mat: StandardMaterial;
  glow: StandardMaterial;
  assets = {} as Record<EnemyType | 'player', AssetContainer>;
  private templates = new Map<string, Mesh>();

  constructor(private scene: Scene) {
    this.mat = new StandardMaterial('farger', scene); this.mat.specularColor = Color3.Black();
    this.glow = new StandardMaterial('glød', scene); this.glow.disableLighting = true; this.glow.emissiveColor = Color3.White();
  }
  private finish(m: Mesh, color: string, o: PartOpt) {
    const n = m.getTotalVertices(), c = hex(color), arr = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b, 1], i * 4);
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
    if (!t) { t = make(); t.isVisible = false; this.templates.set(name, t); }
    const i = t.createInstance(name); i.isPickable = false; i.alwaysSelectAsActiveMesh = false;
    return i;
  }

  /** Våpen. Løpet peker mot +Z, grepet er i origo. */
  gun(type: WeaponType, lvl = 1) {
    return this.get(`gun-${type}-${lvl}`, () => {
      const trim = [STEEL, ORANGE, BLUE][lvl - 1];
      if (type === 'rifle') return this.merge('g', [this.box(0.1, 0.16, 0.6, DARK, { at: [0, 0.05, 0.1] }), this.box(0.05, 0.05, 0.5, STEEL, { at: [0, 0.08, 0.6] }), this.box(0.08, 0.2, 0.1, DARK, { at: [0, -0.1, 0.12] }), this.box(0.08, 0.14, 0.25, WOOD, { at: [0, 0, -0.28] }), this.box(0.04, 0.06, 0.2, trim, { at: [0, 0.17, 0.1] })]);
      if (type === 'mg') {
        const p = [this.box(0.34, 0.34, 0.8, DARK, { at: [0, 0, 0] }), this.box(0.36, 0.08, 0.5, trim, { at: [0, 0.2, 0] }), this.box(0.3, 0.3, 0.3, SAND, { at: [0.3, -0.05, 0] })];
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; p.push(this.cyl(0.035, 0.035, 1, 5, STEEL, { at: [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.85], rot: [Math.PI / 2, 0, 0] })); }
        p.push(this.cyl(0.16, 0.16, 0.08, 8, trim, { at: [0, 0, 1.2], rot: [Math.PI / 2, 0, 0] }));
        return this.merge('g', p);
      }
      if (type === 'cannon') return this.merge('g', [this.box(0.46, 0.46, 0.7, DARK, { at: [0, 0, -0.1] }), this.cyl(0.17, 0.22, 1.3, 8, STEEL, { at: [0, 0, 0.8], rot: [Math.PI / 2, 0, 0] }), this.cyl(0.24, 0.24, 0.22, 8, trim, { at: [0, 0, 1.4], rot: [Math.PI / 2, 0, 0] }), this.box(0.5, 0.1, 0.4, trim, { at: [0, 0.26, -0.1] })]);
      return this.merge('g', [this.box(0.26, 0.28, 0.7, DARK, { at: [0, 0, 0] }), this.cyl(0.18, 0.18, 0.7, 8, RED, { at: [0.26, -0.02, -0.1], rot: [Math.PI / 2, 0, 0] }), this.cyl(0.18, 0.18, 0.7, 8, RED, { at: [-0.26, -0.02, -0.1], rot: [Math.PI / 2, 0, 0] }), this.cyl(0.06, 0.08, 0.8, 6, STEEL, { at: [0, 0, 0.7], rot: [Math.PI / 2, 0, 0] }), this.cyl(0.15, 0.09, 0.2, 8, trim, { at: [0, 0, 1.1], rot: [Math.PI / 2, 0, 0] })]);
    });
  }
  /** Bygg uten våpen. Tårnets våpen festes i høyde 1.7. */
  struct(type: StructType, lvl = 1) {
    return this.get(`bygg-${type}-${lvl}`, () => {
      const trim = [WOOD, STEEL, BLUE][lvl - 1], h = 1.6 + lvl * 0.15;
      if (type === 'wall') {
        const p: Mesh[] = [];
        for (let i = 0; i < 4; i++) p.push(this.cyl(0.02, 0.24, 0.35, 6, lvl === 1 ? WOOD : STEEL, { at: [-0.75 + i * 0.5, h + 0.15, 0] }), this.cyl(0.25, 0.27, h, 6, lvl === 1 ? (i % 2 ? '#7c573a' : WOOD) : STONE, { at: [-0.75 + i * 0.5, h / 2, 0] }), this.cyl(0.25, 0.27, h, 6, lvl === 1 ? '#74502f' : '#7d807c', { at: [0, h / 2, -0.75 + i * 0.5] }));
        p.push(this.box(2, 0.16, 0.62, trim, { at: [0, 0.6, 0] }), this.box(0.62, 0.16, 2, trim, { at: [0, 1.2, 0] }));
        return this.merge('w', p);
      }
      if (type === 'gate') return this.merge('p', [this.box(0.3, 2.4, 0.3, STEEL, { at: [-0.85, 1.2, -0.85] }), this.box(0.3, 2.4, 0.3, STEEL, { at: [0.85, 1.2, -0.85] }), this.box(0.3, 2.4, 0.3, STEEL, { at: [-0.85, 1.2, 0.85] }), this.box(0.3, 2.4, 0.3, STEEL, { at: [0.85, 1.2, 0.85] }),
        this.box(2, 0.2, 2, ORANGE, { at: [0, 2.45, 0] }), this.box(1.6, 0.06, 1.6, trim, { at: [0, 0.04, 0] }), this.box(1.4, 0.05, 0.12, BLUE, { at: [0, 2.3, 0.95] }), this.box(1.4, 0.05, 0.12, BLUE, { at: [0, 2.3, -0.95] })]);
      const top = type === 'mg' ? SAND : type === 'cannon' ? STONE : '#a4553a';
      return this.merge('t', [this.cyl(0.8, 0.95, 0.5, 8, top, { at: [0, 0.25, 0] }), this.cyl(0.45, 0.6, 0.7, 8, DARK, { at: [0, 0.8, 0] }), this.cyl(0.55, 0.55, 0.12, 8, trim, { at: [0, 1.2, 0] }),
        this.box(0.1, 0.55, 0.3, STEEL, { at: [0.32, 1.45, 0] }), this.box(0.1, 0.55, 0.3, STEEL, { at: [-0.32, 1.45, 0] }), ...Array.from({ length: lvl }, (_, i) => this.box(0.2, 0.12, 0.05, i ? BLUE : ORANGE, { at: [-0.25 + i * 0.25, 0.3, 0.88], rot: [0.28, 0, 0] }))]);
    });
  }
  core() {
    const p = [this.cyl(2.1, 2.6, 0.5, 8, STONE, { at: [0, 0.25, 0] }), this.cyl(1.6, 1.8, 0.4, 8, DARK, { at: [0, 0.7, 0] })];
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; p.push(this.box(0.35, 3.4, 0.35, STEEL, { at: [Math.cos(a) * 1.5, 2, Math.sin(a) * 1.5] }), this.box(0.45, 0.2, 0.45, ORANGE, { at: [Math.cos(a) * 1.5, 3.7, Math.sin(a) * 1.5] })); }
    p.push(this.cyl(1.9, 1.9, 0.25, 8, DARK, { at: [0, 3.95, 0] }), this.cyl(0.1, 0.5, 1.6, 6, STEEL, { at: [0, 4.8, 0] }));
    const base = this.merge('kjerne', p);
    const crystal = this.merge('krystall', [this.cyl(0.75, 0.02, 0.9, 6, '#7fe9ff', { at: [0, -0.45, 0] }), this.cyl(0.02, 0.75, 1.3, 6, '#b5f4ff', { at: [0, 0.65, 0] })], this.glow);
    crystal.position.y = 2.2;
    return { base, crystal };
  }
  trees(): Mesh[] {
    const palm = [this.cyl(0.14, 0.26, 3.6, 6, '#8b6b48', { at: [0.1, 1.8, 0], rot: [0, 0, -0.06] })];
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; palm.push(this.ball(1, i % 2 ? '#4f9a4a' : '#418544', { at: [0.2 + Math.cos(a) * 1.05, 3.5, Math.sin(a) * 1.05], rot: [0, -a, -0.45] }, [1.25, 0.09, 0.36])); }
    const broad = [this.cyl(0.2, 0.34, 2.2, 6, '#6f5339', { at: [0, 1.1, 0] }), this.ball(1.35, '#3f7f42', { at: [0, 2.9, 0] }, [1, 0.8, 1]), this.ball(0.95, '#56994d', { at: [0.7, 3.5, 0.3] }, [1, 0.8, 1]), this.ball(0.9, '#357039', { at: [-0.7, 2.5, -0.4] }, [1, 0.8, 1])];
    const fir = [this.cyl(0.16, 0.24, 1.2, 5, '#6f5339', { at: [0, 0.6, 0] }), this.cyl(0.1, 1.35, 1.7, 7, '#2f6b48', { at: [0, 1.8, 0] }), this.cyl(0.08, 1.05, 1.5, 7, '#3a7c52', { at: [0, 2.8, 0] }), this.cyl(0.02, 0.7, 1.4, 7, '#469060', { at: [0, 3.8, 0] })];
    return [this.merge('palme', palm), this.merge('tre', broad), this.merge('gran', fir)];
  }
  rock() { return this.merge('stein', [this.ball(1, STONE, { at: [0, 0.45, 0], rot: [0.3, 0.5, 0] }, [1.05, 0.85, 0.9]), this.ball(0.55, '#7b7d78', { at: [0.7, 0.2, 0.5] })]); }
  fern() { return this.merge('bregne', Array.from({ length: 5 }, (_, i) => { const a = i / 5 * Math.PI * 2; return this.ball(0.45, i % 2 ? '#5fa84f' : '#6fb85a', { at: [Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3], rot: [0, -a, 0.6] }, [1, 0.12, 0.3]); })); }
  mountain() { return this.merge('fjell', [this.cyl(0.5, 9, 14, 7, '#6d7f78', { at: [0, 7, 0] }), this.cyl(0.3, 3.2, 4.6, 7, '#dfe6e2', { at: [0, 12.2, 0], rot: [0, 0.3, 0] }), this.cyl(0.6, 6, 8, 6, '#5f7168', { at: [6, 4, 3] })]); }

  async load(progress: (p: number) => void) {
    const files: [EnemyType | 'player', Uint8Array][] = [['raptor', raptor], ['trike', trike], ['trex', trex], ['raider', barbarian], ['player', rogue]];
    let n = 0;
    await Promise.all(files.map(async ([key, data]) => {
      const c = await LoadAssetContainerAsync(new File([data as BlobPart], key + '.glb'), this.scene, { pluginExtension: '.glb' });
      for (const m of c.meshes) {
        if (!m.getTotalVertices()) continue;
        m.isPickable = false; m.alwaysSelectAsActiveMesh = true;
        const colors = m.getVerticesData(VertexBuffer.ColorKind);
        if (colors) { // lineære farger over til skjermfarger
          for (let i = 0; i < colors.length; i++) if (i % 4 < 3) colors[i] = Math.min(1, Math.pow(colors[i], 1 / 2.2) * LIGHTEN[key as EnemyType][i % 4]);
          m.setVerticesData(VertexBuffer.ColorKind, colors); m.hasVertexAlpha = false; m.material = this.mat;
        } else {
          const s = new StandardMaterial(key, this.scene); s.specularColor = Color3.Black(); s.diffuseTexture = (m.material as any).albedoTexture;
          if (key === 'raider') s.diffuseColor = new Color3(1, 0.62, 0.55);
          m.material = s;
        }
      }
      this.assets[key] = c; progress(++n / files.length);
    }));
  }
}
export const matrix = (x: number, y: number, z: number, yaw: number, s: number, sy = s) => Matrix.Compose(new Vector3(s, sy, s), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(x, y, z));
