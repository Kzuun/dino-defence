/** Brettene: veier, terreng, hvilke fiender som kommer, og hvor harde de er. Utseendet ligger i klienten. */
import { WAVES, type EnemyType, type Group } from './balance.ts';

export interface P2 { x: number; z: number }
type Side = 'nord' | 'øst' | 'sør' | 'vest' | 'nordøst' | 'nordvest' | 'sørøst' | 'sørvest';
export interface Stage {
  id: number; name: string; text: string; seed: number; lanes: { name: Side; path: P2[] }[];
  /** Hvor mye skog og stein (0 til 1), hvor stor del som er stein, og antall innsjøer. */
  wood: number; rock: number; lakes: number;
  hp: number; scrap: number; tp: number; waves: number;
  mix: Partial<Record<EnemyType, number>>; boss: EnemyType[]; elite: number;
}
const lane = (name: Side, ...p: [number, number][]) => ({ name, path: [...p, [0, 0] as [number, number]].map(([x, z]) => ({ x, z })) });
const N1 = lane('nord', [0, -29], [-3, -20], [2, -12]), E1 = lane('øst', [29, 5], [20, 2], [12, 4]), W1 = lane('vest', [-29, 7], [-21, 10], [-12, 5]);
const S = (id: number, name: string, text: string, o: Omit<Stage, 'id' | 'name' | 'text' | 'seed' | 'waves' | 'tp'> & Partial<Stage>): Stage => ({ id, name, text, seed: 77 + id * 131, waves: 25, tp: id ? 1 : 3, ...o });
export const STAGES: Stage[] = [
  S(0, 'Skogsdalen', 'En rolig dal med tre stier inn', { lanes: [N1, E1, W1], wood: 0.48, rock: 0.2, lakes: 0, hp: 1, scrap: 260, mix: {}, boss: [], elite: 0 }),
  S(1, 'Stranden', 'Flygeøgler kommer inn fra havet', { lanes: [lane('nordøst', [22, -29], [16, -19], [8, -12]), lane('sør', [4, 29], [-2, 20], [3, 11]), lane('vest', [-29, -4], [-19, -8], [-11, -2])], wood: 0.34, rock: 0.25, lakes: 5, hp: 1.35, scrap: 320, mix: { raptor: 5, ptero: 5, raider: 2, trike: 1, spitter: 2 }, boss: ['trex', 'trex', 'apato', 'king'], elite: 0.02 }),
  S(2, 'Høstskogen', 'Store raptorflokker skjuler seg i skogen', { lanes: [lane('nordvest', [-24, -29], [-16, -20], [-6, -13]), lane('nordøst', [26, -29], [18, -17], [11, -7]), lane('sør', [-3, 29], [4, 20], [-3, 12])], wood: 0.58, rock: 0.1, lakes: 1, hp: 1.62, scrap: 380, mix: { raptor: 9, raider: 2, digger: 1, trike: 1, alpha: 2, spitter: 1 }, boss: ['trex', 'apato', 'trex', 'king'], elite: 0.03 }),
  S(3, 'Sumpen', 'Gravere kommer opp av gjørma', { lanes: [lane('øst', [29, -9], [20, -13], [11, -6]), lane('sørvest', [-29, 24], [-18, 18], [-9, 11]), lane('nord', [-6, -29], [2, -20], [-3, -12])], wood: 0.42, rock: 0.08, lakes: 8, hp: 1.9, scrap: 440, mix: { digger: 6, raptor: 4, ptero: 2, raider: 1, trike: 1, spitter: 4 }, boss: ['apato', 'trex', 'apato', 'king'], elite: 0.04 }),
  S(4, 'Ørkenen', 'Pansrede kjemper vandrer gjennom sanden', { lanes: [lane('vest', [-29, 0], [-20, 6], [-12, -1]), lane('øst', [29, 2], [19, -5], [12, 3]), lane('sørøst', [23, 29], [15, 20], [6, 12])], wood: 0.3, rock: 0.6, lakes: 1, hp: 2.2, scrap: 500, mix: { stego: 4, trike: 4, raptor: 4, raider: 3, spitter: 1 }, boss: ['trex', 'apato', 'trex', 'king'], elite: 0.05 }),
  S(5, 'Snøfjellet', 'Fire veier over isen', { lanes: [lane('nord', [3, -29], [-3, -19], [3, -12]), lane('øst', [29, 9], [19, 11], [11, 5]), lane('sør', [-7, 29], [-11, 19], [-3, 11]), lane('vest', [-29, -9], [-20, -5], [-12, -8])], wood: 0.42, rock: 0.35, lakes: 4, hp: 2.5, scrap: 560, mix: { raptor: 4, trike: 3, ptero: 3, stego: 2, raider: 2, alpha: 2 }, boss: ['trex', 'trex', 'apato', 'king'], elite: 0.06 }),
  S(6, 'Jungelen', 'Inntrengere har slått leir under trærne', { lanes: [lane('nordøst', [29, -21], [18, -17], [9, -10]), lane('sørøst', [29, 20], [19, 14], [12, 8]), lane('vest', [-29, 3], [-21, -4], [-12, 3])], wood: 0.68, rock: 0.08, lakes: 4, hp: 2.85, scrap: 620, mix: { raider: 6, raptor: 4, digger: 3, ptero: 3, stego: 1, spitter: 3, alpha: 1 }, boss: ['apato', 'king', 'trex', 'king'], elite: 0.07 }),
  S(7, 'Vulkanen', 'Lava, aske og rasende dinosaurer', { lanes: [lane('nord', [-9, -29], [-13, -18], [-4, -12]), lane('sørøst', [26, 29], [19, 16], [9, 10]), lane('sørvest', [-26, 29], [-17, 17], [-10, 7])], wood: 0.36, rock: 0.75, lakes: 8, hp: 3.2, scrap: 680, mix: { trike: 4, raptor: 5, digger: 3, stego: 3, ptero: 2, alpha: 2 }, boss: ['trex', 'king', 'trex', 'king'], elite: 0.08 }),
  S(8, 'Krystalldalen', 'Mørkt, lysende og fullt av vinger', { lanes: [lane('nordvest', [-29, -20], [-18, -18], [-10, -8]), lane('øst', [29, -3], [21, 4], [12, -2]), lane('sør', [8, 29], [2, 20], [6, 11]), lane('vest', [-29, 14], [-20, 8], [-12, 9])], wood: 0.4, rock: 0.5, lakes: 3, hp: 3.65, scrap: 740, mix: { ptero: 6, raptor: 4, digger: 3, raider: 3, stego: 2, spitter: 3 }, boss: ['apato', 'king', 'apato', 'king'], elite: 0.1 }),
  S(9, 'Øglenes rike', 'Hit kommer alt som har tenner', { lanes: [lane('nord', [0, -29], [5, -19], [-2, -12]), lane('øst', [29, 0], [19, 6], [12, 0]), lane('sør', [0, 29], [-5, 19], [2, 12]), lane('vest', [-29, 0], [-19, -6], [-12, 0])], wood: 0.38, rock: 0.55, lakes: 3, hp: 3.95, scrap: 800, mix: { raptor: 5, trike: 3, stego: 3, raider: 3, ptero: 3, digger: 3, spitter: 3, alpha: 2 }, boss: ['trex', 'king', 'king', 'king'], elite: 0.14 }),
  S(10, 'Himmeløya', 'Bonusbrett: ti bølger med gullkledde dinosaurer', { lanes: [lane('nord', [0, -29], [-6, -20], [0, -12]), lane('sør', [0, 29], [6, 20], [0, 12])], wood: 0.3, rock: 0.3, lakes: 4, hp: 2.6, scrap: 900, mix: { raptor: 6, ptero: 4, trike: 3, alpha: 1 }, boss: ['trex', 'apato', 'trex', 'king'], elite: 0.45, waves: 10, tp: 2 }),
];
export const BONUS = 10;
/** Så mange bølger må slås før neste brett åpner. */
export const OPENS_AT = 10;
/** Portaldeler på hvert brett, og hvor mange som trengs for å åpne portalen. */
export const PARTS = 2, PARTS_NEEDED = 8, PART_BONES = 25;

/** Hvor mye motstand hver fiende er verdt når bølgene settes sammen. */
const WEIGHT: Record<EnemyType, number> = { raptor: 1, raider: 1.5, ptero: 1.4, digger: 2.4, trike: 7, stego: 8.5, trex: 30, apato: 34, spitter: 2.2, alpha: 5, gold: 0, king: 62 };
const GAP: Record<EnemyType, number> = { raptor: 1, raider: 1.7, ptero: 1.6, digger: 2.3, trike: 5, stego: 5.5, trex: 1, apato: 1, spitter: 2.6, alpha: 7, gold: 1, king: 1 };
const cache = new Map<number, Group[][]>();
/** Første brett er satt sammen for hånd. De andre har like mye motstand per bølge, men andre dyr og retninger. */
export function wavesFor(stage: Stage): Group[][] {
  if (!stage.id) return WAVES;
  const have = cache.get(stage.id); if (have) return have;
  let s = stage.seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, L = stage.lanes.length;
  const out = Array.from({ length: stage.waves }, (_, i) => {
    const w = stage.waves < 25 ? Math.floor((i + 1) * 25 / stage.waves) - 1 : i, boss = [9, 14, 19, 24].indexOf(w), first = (i + Math.floor(rnd() * L)) % L, groups: Group[] = [];
    let left = WAVES[w].reduce((n, g) => n + g.n * WEIGHT[g.type], 0) * 1.05;
    if (boss >= 0) { const king = stage.boss[boss] === 'king', n = boss === 3 && !king ? 2 : 1; for (let k = 0; k < n; k++) { groups.push({ type: stage.boss[(boss + k) % 4], n: 1, lane: (first + k) % L, at: 10 + k * 26, gap: 1 }); left -= WEIGHT[stage.boss[(boss + k) % 4]] * (boss === 3 ? 1 : 0.8); } }
    // Tunge dyr kommer ikke før bølgen har råd til dem.
    const kinds = Object.entries(stage.mix).map(([type, n]) => ({ type: type as EnemyType, p: n! })).filter(k => WEIGHT[k.type] * 2 < left || WEIGHT[k.type] < 3), n = Math.min(kinds.length, w < 3 ? 3 : w < 12 ? 3 + (i % 2) : 4);
    const chosen: typeof kinds = []; while (chosen.length < n) { let r = rnd() * kinds.reduce((a, k) => a + k.p, 0), j = 0; while (j < kinds.length - 1 && (r -= kinds[j].p) > 0) j++; chosen.push(...kinds.splice(j, 1)); }
    const sum = chosen.reduce((a, k) => a + k.p, 0); left = Math.max(5, left);
    chosen.forEach((k, j) => { const num = Math.max(1, Math.round(left * k.p / sum / WEIGHT[k.type])), span = Math.min(GAP[k.type] * (w < 4 ? 1.8 : 1.25), 44 / num); groups.push({ type: k.type, n: num, lane: (first + j) % L, at: j * 3.5, gap: Math.round(span * 100) / 100 }); });
    return groups;
  });
  cache.set(stage.id, out); return out;
}
/** Bølgene etter den siste: de fem tøffeste går på omgang, med flere og flere fiender. */
export function endlessWave(waves: Group[][], i: number): Group[] {
  const over = i - waves.length, base = waves[waves.length - 5 + over % 5], k = 1 + 0.05 * (over + 1), boss = (t: EnemyType) => t === 'trex' || t === 'apato' || t === 'king', out = base.map(g => (boss(g.type) ? g : { ...g, n: Math.round(g.n * k), gap: g.gap / k }));
  return over % 5 === 4 ? [...out, { type: 'king' as EnemyType, n: 1, lane: over % 2, at: 18, gap: 1 }] : out;
}
