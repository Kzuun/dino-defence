import { BUILD_RADIUS, CELL, HALF } from './balance.ts';
import { PARTS, STAGES, type P2, type Stage } from './stages.ts';

export type { P2 };
export const N = HALF * 2;
const FAR = 1 << 29;
/** Øst, vest, sør, nord, og så de fire på skrå. */
export const CELL_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export const inside = (x: number, z: number) => x >= -HALF && z >= -HALF && x < HALF && z < HALF;
export const idx = (x: number, z: number) => (x + HALF) * N + z + HALF;
export const cellX = (i: number) => Math.floor(i / N) - HALF;
export const cellZ = (i: number) => (i % N) - HALF;
export const toCell = (v: number) => Math.floor(v / CELL);
export const center = (c: number) => (c + 0.5) * CELL;
export const isCore = (x: number, z: number) => x >= -1 && x <= 0 && z >= -1 && z <= 0;
export const inBuildArea = (x: number, z: number) => Math.hypot(x + 0.5, z + 0.5) <= BUILD_RADIUS;

/** Avstand fra punkt til kanten av en rute. */
export function edgeDistance(px: number, pz: number, x: number, z: number): number {
  const dx = Math.max(Math.abs(px - center(x)) - CELL / 2, 0);
  const dz = Math.max(Math.abs(pz - center(z)) - CELL / 2, 0);
  return Math.hypot(dx, dz);
}
export const coreDistance = (px: number, pz: number) =>
  Math.hypot(Math.max(Math.abs(px) - CELL, 0), Math.max(Math.abs(pz) - CELL, 0));

export function laneDistance(lanes: P2[][], x: number, z: number): number {
  let best = Infinity;
  for (const lane of lanes) for (let i = 0; i + 1 < lane.length; i++) {
    const a = lane[i], b = lane[i + 1], dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
  }
  return best;
}

/** Lite, forutsigbart tilfeldighetstall (samme kart på alle enheter). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function noise(x: number, z: number): number {
  const h = (a: number, b: number) => rng(a * 374761 + b * 668265 + 9)();
  const x0 = Math.floor(x), z0 = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t);
  const u = s(x - x0), v = s(z - z0);
  return (h(x0, z0) * (1 - u) + h(x0 + 1, z0) * u) * (1 - v) + (h(x0, z0 + 1) * (1 - u) + h(x0 + 1, z0 + 1) * u) * v;
}

export class Grid {
  /** 0 = fritt, 1 = tre, 2 = stein, 3 = smia og portalen, 4 = vann */
  readonly solid = new Uint8Array(N * N);
  /** Neste rute mot kjernen, eller -1. */
  readonly next = new Int32Array(N * N).fill(-1);
  private dist = new Int32Array(N * N);
  private extra = new Int32Array(N * N);
  readonly lanes: P2[][]; readonly names: string[];
  /** Innsjøer i ruter: midtpunkt og radius. */
  readonly lakes: { x: number; z: number; r: number }[] = [];
  /** Smia og portalen, i meter. Begge er to ruter brede. */
  forge: P2; portal: P2;
  /** Hvor portaldelene ligger, i meter. */
  readonly parts: P2[] = [];

  constructor(readonly stage: Stage = STAGES[0]) {
    const r = rng(stage.seed), id = stage.id, away = (x: number, z: number) => laneDistance(this.lanes, x, z);
    this.lanes = stage.lanes.map(l => l.path); this.names = stage.lanes.map(l => l.name);
    const q = rng(stage.seed + 5);
    for (let t = 0; t < 400 && this.lakes.length < stage.lakes; t++) {
      const x = (q() - 0.5) * 52, z = (q() - 0.5) * 52, rad = 2.2 + q() * 3.6;
      if (Math.hypot(x, z) < 11 + rad || away(x, z) < rad + 2.6 || this.lakes.some(l => Math.hypot(l.x - x, l.z - z) < l.r + rad + 2)) continue;
      this.lakes.push({ x, z, r: rad });
    }
    for (let x = -HALF; x < HALF; x++) for (let z = -HALF; z < HALF; z++) {
      const cx = x + 0.5, cz = z + 0.5, lane = away(cx, cz);
      const roll = r(), kind = r() < stage.rock ? 2 : 1;
      if (this.lakes.some(l => Math.hypot(l.x - cx, l.z - cz) < l.r)) { this.solid[idx(x, z)] = 4; continue; }
      if (Math.hypot(cx, cz) < BUILD_RADIUS + 1.5 || lane < 3.2) continue;
      const edge = Math.max(Math.abs(cx), Math.abs(cz)) > 27.5;
      if (edge || noise(x * 0.22 + id * 13, z * 0.22) > 1 - stage.wood || (lane > 6 && roll < 0.05 + stage.wood * 0.42)) this.solid[idx(x, z)] = kind;
    }
    // Smia og portalen får de roligste plassene, lengst unna stiene.
    const calm = (near: number, far: number, not?: P2): [number, number] => {
      let best = -1, at: [number, number] = [-1, near];
      for (let x = -far; x < far; x++) for (let z = -far; z < far; z++) {
        const cx = x + 1, cz = z + 0.5, d = Math.hypot(cx, cz); if (d < near || d > far || (not && Math.hypot(cx * CELL - not.x, cz * CELL - not.z) < 9)) continue;
        const v = Math.min(5, away(cx, cz)) - d * 0.1; if (v > best) { best = v; at = [x, z]; }
      }
      for (const k of [0, 1]) this.solid[idx(at[0] + k, at[1])] = 3;
      return at;
    };
    const f = calm(4.4, 7); this.forge = { x: (f[0] + 1) * CELL, z: center(f[1]) };
    const o = calm(6, 10, this.forge); this.portal = { x: (o[0] + 1) * CELL, z: center(o[1]) };
    this.rebuild([]);
    // Portaldelene ligger i lommer i skogen, men alltid et sted man kan gå.
    const spots: P2[] = [];
    for (let x = -27; x < 27; x++) for (let z = -27; z < 27; z++) { const d = Math.hypot(x, z); if (d > 17 && d < 30 && !this.solid[idx(x, z)] && this.next[idx(x, z)] >= 0 && away(x + 0.5, z + 0.5) > 3.4) spots.push({ x: center(x), z: center(z) }); }
    for (let t = 0; t < 300 && this.parts.length < PARTS && spots.length; t++) { const s = spots[Math.floor(q() * spots.length)]; if (this.parts.every(p => Math.hypot(p.x - s.x, p.z - s.z) > 40 - t * 0.12)) this.parts.push(s); }
  }

  blocked(x: number, z: number) { return !inside(x, z) || this.solid[idx(x, z)] !== 0; }

  /**
   * Dijkstra med bøtter ut fra kjernen. Bygninger kan passeres, men koster ekstra:
   * fiender går rundt når omveien er kort, og bryter seg gjennom når den er lang.
   */
  rebuild(occupied: Iterable<number>) {
    const { dist, extra, next } = this;
    dist.fill(FAR); extra.fill(0); next.fill(-1);
    for (const c of occupied) extra[c] = 90;
    const buckets: number[][] = [[]];
    for (const x of [-1, 0]) for (const z of [-1, 0]) { dist[idx(x, z)] = 0; buckets[0].push(idx(x, z)); }
    for (let b = 0; b < buckets.length; b++) {
      const list = buckets[b];
      if (!list) continue;
      for (const ci of list) {
        if (dist[ci] !== b) continue;
        const cx = cellX(ci), cz = cellZ(ci);
        for (let k = 0; k < 8; k++) {
          const ox = cx + CELL_DIRS[k][0], oz = cz + CELL_DIRS[k][1];
          if (this.blocked(ox, oz)) continue;
          if (k >= 4 && (this.blocked(ox, cz) || this.blocked(cx, oz) || extra[idx(ox, cz)] || extra[idx(cx, oz)])) continue;
          const nd = b + (k < 4 ? 10 : 14) + extra[ci], oi = idx(ox, oz);
          if (nd < dist[oi]) { dist[oi] = nd; next[oi] = ci; (buckets[nd] ??= []).push(oi); }
        }
      }
    }
  }
}
