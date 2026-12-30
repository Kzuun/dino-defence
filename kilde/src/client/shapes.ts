/** Formene på de 20 våpnene, tårnvåpnene i fem nivåer, tårnsoklene, murene og portene. Løp peker mot +Z. */
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { GunId } from '../core/arsenal.ts';
import type { GunType, SupportType, TrapType, WallType } from '../core/balance.ts';
import { CELL_DIRS } from '../core/grid.ts';
import type { Models } from './models.ts';

export const STEEL = '#7d8a94', DARK = '#33393f', SAND = '#b59a6a', WOOD = '#8a6242', PLANK = '#a0764c', ORANGE = '#e08a2e', BLUE = '#5fd0e8', RED = '#c4412f', STONE = '#8d8f8a', GOLD = '#e8c04a', GREEN = '#5d7a45', PURPLE = '#8f6bd6', ICE = '#bff0ff';
const X = Math.PI / 2;
type P = Mesh[];
const tube = (m: Models, r: number, len: number, c: string, x: number, y: number, z: number, sides = 6, r2 = r) => m.cyl(r2, r, len, sides, c, { at: [x, y, z + len / 2], rot: [X, 0, 0] });
/** Grep, avtrekkerbøyle, kolbe: felles for våpnene som er tegnet i koden. */
const hold = (m: Models, c: string, stock = 0.3): P => [m.bev(0.085, 0.24, 0.11, c, { at: [0, -0.14, 0], rot: [0.32, 0, 0] }), m.bev(0.095, 0.05, 0.12, DARK, { at: [0, -0.255, -0.035], rot: [0.32, 0, 0] }),
  m.box(0.02, 0.02, 0.15, DARK, { at: [0, -0.125, 0.13] }), m.box(0.02, 0.1, 0.02, DARK, { at: [0, -0.075, 0.2] }), m.box(0.025, 0.07, 0.02, STEEL, { at: [0, -0.075, 0.11], rot: [-0.3, 0, 0] }),
  ...(stock ? [m.bev(0.08, 0.1, stock * 0.62, c, { at: [0, 0.02, -0.08 - stock * 0.28] }), m.bev(0.095, 0.17, stock * 0.6, c, { at: [0, -0.035, -0.1 - stock * 0.74], rot: [-0.1, 0, 0] }), m.bev(0.1, 0.22, 0.045, DARK, { at: [0, -0.045, -0.13 - stock], rot: [-0.06, 0, 0] })] : [])];
/** Rille på toppen, skruer og kjøleribber gir de tegnede våpnene like mye å se på som de ferdige. */
const rail = (m: Models, y: number, z: number, len: number, c = DARK): P => [m.box(0.05, 0.02, len, c, { at: [0, y, z] }), ...Array.from({ length: Math.round(len / 0.07) }, (_, i) => m.box(0.06, 0.018, 0.03, c, { at: [0, y + 0.018, z - len / 2 + 0.035 + i * 0.07] }))];
const bolts = (m: Models, w: number, y: number, zs: number[], c = STEEL): P => zs.flatMap(z => [1, -1].map(s => m.cyl(0.018, 0.018, 0.02, 6, c, { at: [s * w, y, z], rot: [0, 0, X] })));
const ribs = (m: Models, w: number, h: number, y: number, z0: number, n: number, c: string, step = 0.055): P => Array.from({ length: n }, (_, i) => m.box(w, h, 0.02, c, { at: [0, y, z0 + i * step] }));
const scope = (m: Models, y: number, z: number, len: number, c = DARK): P => [tube(m, 0.045, len, c, 0, y, z, 8), tube(m, 0.06, 0.05, BLUE, 0, y, z + len, 8), m.bev(0.03, 0.07, 0.05, DARK, { at: [0, y - 0.05, z + len / 2] })];
const ring = (m: Models, r: number, z: number, c: string, t = 0.05, x = 0, y = 0) => tube(m, r, t, c, x, y, z, 8);

const HAND: Record<GunId, (m: Models) => P> = {
  rifle: m => m.baked('rifle'),
  smg: m => m.baked('smg'),
  assault: m => { const p = m.baked('assault'), mag = p[1], b = mag.getBoundingInfo().boundingBox, c = b.centerWorld, e = b.extendSizeWorld; p[1] = m.bev(0.075, e.y * 1.9, e.z * 1.35, '#3a4148', { at: [c.x, c.y, c.z], rot: [0.16, 0, 0] }); mag.dispose(); return p; },
  lmg: m => m.baked('lmg'),
  minigun: m => [...hold(m, DARK, 0), m.bev(0.26, 0.28, 0.45, '#454d55', { at: [0, 0.02, 0.05] }), ...Array.from({ length: 6 }, (_, i) => tube(m, 0.03, 0.8, STEEL, Math.cos(i * X / 1.5) * 0.09, 0.03 + Math.sin(i * X / 1.5) * 0.09, 0.25, 5)), ring(m, 0.14, 0.45, ORANGE, 0.06, 0, 0.03), ring(m, 0.14, 0.95, DARK, 0.06, 0, 0.03), m.cyl(0.15, 0.15, 0.2, 8, GREEN, { at: [0.24, -0.05, 0.05], rot: [0, 0, X] }), m.bev(0.05, 0.05, 0.34, DARK, { at: [0, 0.24, 0.05] }), m.bev(0.05, 0.12, 0.05, DARK, { at: [0, 0.19, -0.1] }), m.bev(0.05, 0.12, 0.05, DARK, { at: [0, 0.19, 0.2] }), ...bolts(m, 0.14, 0.06, [-0.1, 0.18], ORANGE), ...Array.from({ length: 5 }, (_, i) => m.box(0.05, 0.05, 0.03, GOLD, { at: [0.17, 0.02 - i * 0.01, -0.02 + i * 0.045] })), m.bev(0.2, 0.22, 0.1, DARK, { at: [0, 0.02, -0.22] })],
  shotgun: m => m.baked('shotgun'),
  autoshotgun: m => [...m.baked('shotgun', { 0: '#3a4047', 1: '#4b535b' }), m.cyl(0.17, 0.17, 0.13, 12, RED, { at: [0, -0.15, 0.3], rot: [0, 0, X] }), m.cyl(0.06, 0.06, 0.16, 8, GOLD, { at: [0, -0.15, 0.3], rot: [0, 0, X] }), ...rail(m, 0.155, 0.2, 0.42), ring(m, 0.075, 0.84, DARK, 0.12, 0, 0.09), m.bev(0.035, 0.05, 0.36, ORANGE, { at: [0, 0.115, 0.62] })],
  dragon: m => [...m.baked('shotgun', { 0: '#6b2418', 1: '#8c2f22', 3: '#4a1f18' }), ring(m, 0.09, 0.8, GOLD, 0.05, 0, 0.09), ring(m, 0.1, 0.9, GOLD, 0.06, 0, 0.09), ...[1, -1].flatMap(s => [m.cyl(0.004, 0.035, 0.26, 5, GOLD, { at: [s * 0.08, 0.2, 0.86], rot: [-1.1, 0, -s * 0.3] }), m.cyl(0.004, 0.03, 0.14, 4, '#f4ead0', { at: [s * 0.055, 0.02, 0.98], rot: [0.5, 0, s * 0.2] }), m.ball(0.025, '#ff7b6b', { at: [s * 0.085, 0.13, 0.9] })]), ...[0.25, 0.4, 0.55].map((z, i) => m.cyl(0.003, 0.03, 0.13 - i * 0.02, 4, GOLD, { at: [0, 0.18, z], rot: [-0.7, 0, 0] }))],
  revolver: m => [m.bev(0.085, 0.27, 0.12, WOOD, { at: [0, -0.13, -0.03], rot: [0.42, 0, 0] }), m.cyl(0.02, 0.02, 0.1, 6, GOLD, { at: [0, -0.12, -0.03], rot: [0, 0, X] }), m.box(0.02, 0.02, 0.15, DARK, { at: [0, -0.09, 0.14] }), m.box(0.02, 0.08, 0.02, DARK, { at: [0, -0.05, 0.21] }), m.box(0.022, 0.06, 0.02, GOLD, { at: [0, -0.05, 0.13], rot: [-0.3, 0, 0] }), m.bev(0.075, 0.17, 0.3, STEEL, { at: [0, 0.06, 0.08] }), m.cyl(0.095, 0.095, 0.17, 10, '#454d55', { at: [0, 0.055, 0.13], rot: [X, 0, 0] }), ...Array.from({ length: 6 }, (_, i) => m.cyl(0.016, 0.016, 0.175, 5, GOLD, { at: [Math.cos(i * 1.047) * 0.062, 0.055 + Math.sin(i * 1.047) * 0.062, 0.13], rot: [X, 0, 0] })), m.bev(0.03, 0.09, 0.05, DARK, { at: [0, 0.15, -0.08], rot: [-0.7, 0, 0] }), tube(m, 0.045, 0.42, STEEL, 0, 0.1, 0.22, 8), m.bev(0.045, 0.06, 0.36, STEEL, { at: [0, 0.035, 0.4] }), ...ribs(m, 0.03, 0.03, 0.155, 0.3, 6, DARK), ring(m, 0.055, 0.6, DARK, 0.04, 0, 0.1), m.bev(0.02, 0.05, 0.04, ORANGE, { at: [0, 0.17, 0.6] })],
  hunter: m => [...m.baked('sniper', { 3: '#7a4a28', 2: '#2b2724' }).filter((q, i) => !i || (q.dispose(), false)), m.box(0.1, 0.02, 0.025, GOLD, { at: [0, 0.03, 0.5] })],
  crossbow: m => [...hold(m, WOOD, 0.32), m.bev(0.09, 0.1, 0.8, WOOD, { at: [0, 0.03, 0.25] }), m.bev(0.5, 0.05, 0.06, STEEL, { at: [0.22, 0.05, 0.6], rot: [0, 0.4, 0] }), m.bev(0.5, 0.05, 0.06, STEEL, { at: [-0.22, 0.05, 0.6], rot: [0, -0.4, 0] }), m.bev(0.5, 0.015, 0.015, ICE, { at: [0.22, 0.07, 0.36], rot: [0, -0.5, 0] }), m.bev(0.5, 0.015, 0.015, ICE, { at: [-0.22, 0.07, 0.36], rot: [0, 0.5, 0] }), tube(m, 0.018, 0.75, GOLD, 0, 0.1, 0.1, 4), m.cyl(0.002, 0.04, 0.12, 4, DARK, { at: [0, 0.1, 0.9], rot: [X, 0, 0] }), ...rail(m, 0.09, 0.02, 0.24), m.cyl(0.05, 0.05, 0.12, 8, GOLD, { at: [0, 0, 0.1], rot: [0, 0, X] }), m.bev(0.12, 0.06, 0.1, DARK, { at: [0, 0.03, 0.6] }), ...[1, -1].flatMap(s => [m.cyl(0.035, 0.035, 0.05, 8, GOLD, { at: [s * 0.44, 0.05, 0.51] }), m.cyl(0.004, 0.03, 0.12, 4, STEEL, { at: [s * 0.47, 0.05, 0.6], rot: [X, 0, 0] })])],
  sniper: m => m.baked('sniper'),
  railgun: m => [...hold(m, DARK, 0.3), m.bev(0.16, 0.2, 0.6, '#3b4350', { at: [0, 0.04, 0.1] }), m.bev(0.05, 0.12, 1, STEEL, { at: [0.07, 0.06, 0.85] }), m.bev(0.05, 0.12, 1, STEEL, { at: [-0.07, 0.06, 0.85] }), m.bev(0.05, 0.04, 0.95, BLUE, { at: [0, 0.06, 0.85] }), ...[0.5, 0.8, 1.1].map(z => m.bev(0.22, 0.2, 0.06, DARK, { at: [0, 0.06, z] })), ...scope(m, 0.24, -0.05, 0.3), m.bev(0.17, 0.05, 0.3, BLUE, { at: [0, 0.03, 0.05] }), ...bolts(m, 0.09, 0.03, [-0.1, 0.1, 0.3], GOLD), ...ribs(m, 0.18, 0.03, 0.15, 0.1, 5, BLUE), m.bev(0.06, 0.16, 0.12, DARK, { at: [0, -0.11, 0.34] }), m.bev(0.04, 0.04, 0.5, ORANGE, { at: [0, -0.06, 0.55] })],
  grenade: m => [...hold(m, WOOD, 0.3), m.bev(0.12, 0.14, 0.3, GREEN, { at: [0, 0.05, 0.06] }), m.cyl(0.16, 0.16, 0.24, 8, DARK, { at: [0, 0.04, 0.28], rot: [X, 0, 0] }), tube(m, 0.085, 0.4, GREEN, 0, 0.08, 0.38, 8), ring(m, 0.1, 0.74, ORANGE, 0.06, 0, 0.08), ...Array.from({ length: 6 }, (_, i) => m.cyl(0.04, 0.04, 0.25, 7, ORANGE, { at: [Math.cos(i * 1.047) * 0.1, 0.04 + Math.sin(i * 1.047) * 0.1, 0.28], rot: [X, 0, 0] })), ...rail(m, 0.13, 0.05, 0.2), m.bev(0.05, 0.17, 0.07, WOOD, { at: [0, -0.06, 0.55] }), m.bev(0.03, 0.08, 0.02, STEEL, { at: [0, 0.2, 0.62] })],
  rocket: m => [...hold(m, DARK, 0), tube(m, 0.13, 1.3, GREEN, 0, 0.12, -0.5, 8), ring(m, 0.17, 0.72, DARK, 0.1, 0, 0.12), ring(m, 0.17, -0.56, DARK, 0.1, 0, 0.12), m.cyl(0.01, 0.1, 0.28, 8, RED, { at: [0, 0.12, 0.93], rot: [X, 0, 0] }), m.bev(0.06, 0.12, 0.2, DARK, { at: [0.15, 0.2, 0.1] }), m.bev(0.28, 0.02, 0.08, ORANGE, { at: [0, 0.12, 0.4] }), ring(m, 0.145, -0.2, STEEL, 0.05, 0, 0.12), ring(m, 0.145, 0.15, STEEL, 0.05, 0, 0.12), m.bev(0.12, 0.08, 0.24, WOOD, { at: [0, 0, -0.18] }), m.bev(0.05, 0.16, 0.07, DARK, { at: [0, -0.06, 0.34] }), tube(m, 0.035, 0.22, BLUE, 0.15, 0.28, 0.02, 8), ...[0, 1, 2].map(i => m.box(0.275, 0.03, 0.03, GOLD, { at: [0, 0.12, 0.52 + i * 0.055] }))],
  cluster: m => [...hold(m, DARK, 0.24), m.bev(0.24, 0.22, 0.45, '#454d55', { at: [0, 0.05, 0.08] }), ...[[0, 0.15], [0.1, -0.01], [-0.1, -0.01]].flatMap(([x, y]) => [tube(m, 0.08, 0.45, GREEN, x, y, 0.28, 8), ring(m, 0.095, 0.68, ORANGE, 0.06, x, y)]), ...bolts(m, 0.125, 0.06, [-0.05, 0.2], GOLD), ...rail(m, 0.17, 0.05, 0.28), m.bev(0.06, 0.16, 0.08, DARK, { at: [0, -0.15, 0.42] }), m.bev(0.26, 0.05, 0.12, ORANGE, { at: [0, 0.05, 0.02] })],
  laser: m => [...hold(m, '#d9dee2', 0.26), m.bev(0.1, 0.16, 0.6, '#d9dee2', { at: [0, 0.05, 0.16] }), m.bev(0.11, 0.04, 0.45, RED, { at: [0, 0.06, 0.18] }), tube(m, 0.03, 0.36, DARK, 0, 0.06, 0.45, 8), tube(m, 0.045, 0.06, '#ff7b6b', 0, 0.06, 0.8, 8), m.bev(0.04, 0.05, 0.25, DARK, { at: [0, 0.16, 0.12] }), ...ribs(m, 0.115, 0.12, 0.05, 0.4, 3, DARK), ...rail(m, 0.14, 0.32, 0.18), m.bev(0.055, 0.14, 0.09, '#33393f', { at: [0, -0.1, 0.32] }), ...bolts(m, 0.055, 0, [0, 0.25], RED), ring(m, 0.05, 0.6, RED, 0.03, 0, 0.06)],
  frost: m => [...hold(m, STEEL, 0), m.bev(0.16, 0.18, 0.5, '#8fb6c6', { at: [0, 0.04, 0.1] }), m.cyl(0.11, 0.11, 0.4, 8, ICE, { at: [0, 0.22, 0.05], rot: [X, 0, 0] }), tube(m, 0.05, 0.36, STEEL, 0, 0.04, 0.34, 8), tube(m, 0.06, 0.16, ICE, 0, 0.04, 0.68, 8, 0.13), ...[0, 2.1, 4.2].map(a => m.cyl(0.005, 0.03, 0.22, 4, ICE, { at: [Math.cos(a) * 0.12, 0.04 + Math.sin(a) * 0.12, 0.62], rot: [X, 0, 0] })), ...[0, 0.12].map(z => ring(m, 0.12, z - 0.1, STEEL, 0.03, 0, 0.22)), m.cyl(0.02, 0.02, 0.2, 6, DARK, { at: [0.07, 0.13, 0.28], rot: [0.6, 0, 0] }), m.bev(0.05, 0.16, 0.07, DARK, { at: [0, -0.1, 0.42] }), ...bolts(m, 0.085, 0.04, [-0.05, 0.22], GOLD), ...ribs(m, 0.17, 0.03, -0.03, 0.05, 4, DARK)],
  tesla: m => [...hold(m, DARK, 0.22), m.bev(0.15, 0.17, 0.4, '#4b4360', { at: [0, 0.04, 0.08] }), tube(m, 0.035, 0.6, '#b87333', 0, 0.05, 0.28, 6), ...[0.36, 0.48, 0.6, 0.72].map(z => ring(m, 0.095, z, '#b87333', 0.04, 0, 0.05)), m.ball(0.1, PURPLE, { at: [0, 0.05, 0.95] }), m.bev(0.03, 0.16, 0.03, PURPLE, { at: [0.06, 0.19, 0.05] }), m.bev(0.03, 0.16, 0.03, PURPLE, { at: [-0.06, 0.19, 0.05] }), ...bolts(m, 0.08, 0.04, [-0.04, 0.18], '#b87333'), ...[1, -1].map(s => m.ball(0.035, PURPLE, { at: [s * 0.06, 0.29, 0.05] })), m.bev(0.05, 0.15, 0.08, DARK, { at: [0, -0.1, 0.4] }), ...ribs(m, 0.16, 0.12, 0.05, 0.2, 3, '#33393f'), ...[0, 2.1, 4.2].map(a => m.cyl(0.004, 0.018, 0.2, 4, '#b87333', { at: [Math.cos(a) * 0.09, 0.05 + Math.sin(a) * 0.09, 0.9], rot: [X, 0, 0] }))],
  plasma: m => [...hold(m, DARK, 0.2), m.bev(0.2, 0.22, 0.55, '#3b4350', { at: [0, 0.04, 0.12] }), m.ball(0.13, '#7dff9a', { at: [0, 0.17, 0.08] }), tube(m, 0.1, 0.45, STEEL, 0, 0.05, 0.38, 8, 0.07), ring(m, 0.13, 0.5, '#7dff9a', 0.05, 0, 0.05), ring(m, 0.12, 0.66, '#7dff9a', 0.05, 0, 0.05), m.bev(0.04, 0.24, 0.3, STEEL, { at: [0.13, 0.06, 0.2] }), m.bev(0.04, 0.24, 0.3, STEEL, { at: [-0.13, 0.06, 0.2] }), ring(m, 0.1, 0.03, DARK, 0.08, 0, 0.13), ...bolts(m, 0.155, 0.12, [0.1, 0.3], '#7dff9a'), m.bev(0.06, 0.15, 0.09, DARK, { at: [0, -0.12, 0.42] }), ...ribs(m, 0.21, 0.03, -0.05, 0, 5, STEEL), ring(m, 0.09, 0.8, DARK, 0.05, 0, 0.05)],
  sun: m => [...hold(m, '#f4ead0', 0.28), m.bev(0.13, 0.17, 0.5, '#f4ead0', { at: [0, 0.05, 0.12] }), m.bev(0.15, 0.05, 0.5, GOLD, { at: [0, 0.05, 0.12] }), tube(m, 0.05, 0.5, GOLD, 0, 0.07, 0.36, 8, 0.03), ...[0.45, 0.6, 0.75].map((z, i) => ring(m, 0.12 - i * 0.02, z, GOLD, 0.03, 0, 0.07)), m.ball(0.09, '#ff7b6b', { at: [0, 0.2, 0.1] }), ...[0, 1, 2, 3, 4, 5].map(i => m.cyl(0.003, 0.025, 0.16, 4, GOLD, { at: [Math.cos(i * 1.047) * 0.13, 0.2 + Math.sin(i * 1.047) * 0.13, 0.1], rot: [0, 0, i * 1.047 - X] })), ...ribs(m, 0.14, 0.12, 0.05, 0.3, 3, GOLD), ...bolts(m, 0.07, 0, [-0.02, 0.14], GOLD), m.bev(0.055, 0.15, 0.08, GOLD, { at: [0, -0.1, 0.36] }), m.ball(0.045, '#ff7b6b', { at: [0, 0.07, 0.9] })],
};
/** forged: 0 = som ny, 1 = gullbeslag, 2 = mesterverk med krystaller. */
export const handGun = (m: Models, id: GunId, forged = 0): P => {
  const p = HAND[id](m), z = MUZZLE[id];
  if (forged) p.push(m.bev(0.13, 0.035, 0.22, GOLD, { at: [0, 0.13, 0.08] }), ring(m, 0.075, z - 0.08, GOLD, 0.05, 0, 0.07), ring(m, 0.07, z * 0.55, GOLD, 0.04, 0, 0.07));
  if (forged > 1) for (const s of [1, -1]) p.push(m.cyl(0.004, 0.04, 0.22, 5, BLUE, { at: [s * 0.1, 0.16, -0.02], rot: [-0.5, 0, -s * 0.6] }), m.cyl(0.004, 0.03, 0.16, 5, ICE, { at: [s * 0.09, 0.12, 0.2], rot: [-0.4, 0, -s * 0.8] }));
  return p;
};
/** Avstand fra grepet til munningen, i modellens mål. */
export const MUZZLE: Record<string, number> = { rifle: 0.9, smg: 0.75, assault: 0.94, lmg: 0.96, minigun: 1.05, shotgun: 0.95, autoshotgun: 0.98, dragon: 1, revolver: 0.64, hunter: 1.22, crossbow: 0.95, sniper: 1.22, railgun: 1.36, grenade: 0.8, rocket: 1.05, cluster: 0.74, laser: 0.86, frost: 0.84, tesla: 1.05, plasma: 0.83, mg: 1.3, cannon: 1.6, flame: 1.2, ice: 1.2, volt: 1.15, sun: 0.9 };

/** Farger per nivå: tre, stål, oransje, rødt og gull, blå energi. */
const TRIM = [SAND, STEEL, ORANGE, RED, BLUE];
const FLAG = [SAND, '#e9ddbb', '#e07a1e', '#b8231a', '#2f7fd0'];
/** Tårnene vokser for hvert nivå. */
export const GROW = [1, 1.04, 1.09, 1.14, 1.2], TALL = [1, 1.08, 1.17, 1.27, 1.4], GUNSIZE = [1, 1.12, 1.24, 1.36, 1.5];
export function towerGun(m: Models, type: GunType, lvl: number): P {
  const trim = TRIM[lvl - 1], p: P = [], body = lvl >= 4 ? '#2a2f3a' : DARK, metal = lvl === 5 ? '#aab7c2' : STEEL;
  if (type === 'mg') {
    const cluster = (x: number, y: number, n: number, len: number) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.push(tube(m, 0.035, len, metal, x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1, 0.35, 5)); } p.push(ring(m, 0.16, 0.35 + len - 0.12, trim, 0.09, x, y), ring(m, 0.15, 0.55, body, 0.07, x, y)); };
    p.push(m.bev(lvl >= 3 ? 0.62 : 0.34, 0.34, 0.8, body), m.bev(lvl >= 3 ? 0.5 : 0.36, 0.08, 0.5, trim, { at: [0, 0.2, 0] }));
    if (lvl < 3) { cluster(0, 0, 4 + lvl, 0.9 + lvl * 0.1); p.push(m.bev(0.3, 0.3, 0.3, SAND, { at: [0.3, -0.05, 0] })); }
    else { cluster(0.19, 0, 6, 1.05); cluster(-0.19, 0, 6, 1.05); if (lvl === 5) cluster(0, 0.32, 6, 1.2); p.push(m.cyl(0.22, 0.22, 0.24, 8, GREEN, { at: [0.45, -0.05, -0.05], rot: [0, 0, X] }), m.cyl(0.22, 0.22, 0.24, 8, GREEN, { at: [-0.45, -0.05, -0.05], rot: [0, 0, X] })); }
    if (lvl >= 2) p.push(m.bev(0.04, 0.5, 0.4, trim, { at: [lvl >= 3 ? 0.62 : 0.5, 0.05, 0.25], rot: [0, -0.35, 0] }), m.bev(0.04, 0.5, 0.4, trim, { at: [lvl >= 3 ? -0.62 : -0.24, 0.05, 0.25], rot: [0, 0.35, 0] }));
  } else if (type === 'cannon') {
    const barrel = (x: number, y: number, r: number, len: number) => p.push(tube(m, r * 1.25, len, metal, x, y, 0.15, 8, r), ring(m, r * 1.45, 0.05 + len, trim, 0.2, x, y), ring(m, r * 1.45, 0.45, body, 0.12, x, y));
    p.push(m.bev(lvl >= 4 ? 0.8 : 0.46, 0.46, 0.7, body, { at: [0, 0, -0.1] }), m.bev(lvl >= 4 ? 0.84 : 0.5, 0.1, 0.4, trim, { at: [0, 0.26, -0.1] }));
    if (lvl < 4) barrel(0, 0, 0.15 + lvl * 0.025, 1.2 + lvl * 0.12); else { barrel(0.22, 0, 0.17, 1.45); barrel(-0.22, 0, 0.17, 1.45); if (lvl === 5) barrel(0, 0.36, 0.17, 1.6); }
    if (lvl >= 2) p.push(m.bev(0.12, 0.36, 0.55, metal, { at: [lvl >= 4 ? 0.46 : 0.3, 0, -0.15] }), m.bev(0.12, 0.36, 0.55, metal, { at: [lvl >= 4 ? -0.46 : -0.3, 0, -0.15] }));
    if (lvl >= 3) p.push(m.bev(0.3, 0.3, 0.3, body, { at: [0, 0, -0.55] }), m.bev(0.34, 0.06, 0.34, trim, { at: [0, 0.16, -0.55] }));
  } else if (type === 'ice') {
    const nozzle = (x: number, y: number) => p.push(tube(m, 0.08, 0.6, metal, x, y, 0.3, 8, 0.07), tube(m, 0.08, 0.32, ICE, x, y, 0.85, 8, 0.18), ...[0, 2.09, 4.19].map(a => m.cyl(0.004, 0.04, 0.34, 4, ICE, { at: [x + Math.cos(a) * 0.17, y + Math.sin(a) * 0.17, 0.85], rot: [X, 0, 0] })));
    p.push(m.bev(0.4, 0.34, 0.7, '#4c6472'), m.cyl(0.2 + lvl * 0.02, 0.2 + lvl * 0.02, 0.6, 8, ICE, { at: [0, 0.32, -0.12], rot: [X, 0, 0] }), m.cyl(0.24 + lvl * 0.02, 0.24 + lvl * 0.02, 0.1, 8, trim, { at: [0, 0.32, -0.12], rot: [X, 0, 0] }));
    if (lvl < 3) nozzle(0, 0); else { nozzle(0.17, 0); nozzle(-0.17, 0); if (lvl === 5) nozzle(0, 0.5); }
  } else if (type === 'volt') {
    const coil = (x: number, y: number, len: number) => { p.push(tube(m, 0.05, len, '#b87333', x, y, 0.2, 6)); for (let i = 0; i < 4 + lvl; i++) p.push(ring(m, 0.15 - i * 0.008, 0.28 + i * (len - 0.2) / (4 + lvl), '#b87333', 0.045, x, y)); p.push(m.ball(0.13, PURPLE, { at: [x, y, 0.28 + len] })); };
    p.push(m.bev(0.46, 0.4, 0.55, '#4b4360', { at: [0, 0, -0.05] }), m.bev(0.5, 0.08, 0.4, trim, { at: [0, 0.22, -0.05] }));
    if (lvl < 3) coil(0, 0.02, 0.7); else { coil(0.2, 0, 0.75); coil(-0.2, 0, 0.75); if (lvl === 5) coil(0, 0.36, 0.85); }
    for (const s of [1, -1]) p.push(m.cyl(0.03, 0.05, 0.4 + lvl * 0.05, 5, '#b87333', { at: [s * 0.18, 0.42, -0.2], rot: [-0.2, 0, -s * 0.3] }), m.ball(0.07, PURPLE, { at: [s * (0.25 + lvl * 0.01), 0.66 + lvl * 0.03, -0.25] }));
  } else {
    const nozzle = (x: number, y: number) => p.push(tube(m, 0.08, 0.8, metal, x, y, 0.3, 6, 0.06), tube(m, 0.09, 0.2, trim, x, y, 1, 8, 0.16));
    const r = 0.16 + lvl * 0.02, tank = lvl >= 4 ? '#8c2f22' : RED;
    p.push(m.bev(0.26, 0.28, 0.7, body), ...[1, -1].flatMap(s => [m.cyl(r, r, 0.7, 8, tank, { at: [s * 0.3, -0.02, -0.1], rot: [X, 0, 0] }), m.cyl(r * 1.06, r * 1.06, 0.08, 8, trim, { at: [s * 0.3, -0.02, 0.05], rot: [X, 0, 0] })]));
    if (lvl < 3) nozzle(0, 0); else { nozzle(0.13, 0); nozzle(-0.13, 0); if (lvl === 5) nozzle(0, 0.24); }
    if (lvl >= 4) p.push(m.cyl(r, r, 0.6, 8, tank, { at: [0, 0.3, -0.25], rot: [X, 0, 0] }), m.cyl(0.02, 0.07, 0.3, 4, trim, { at: [0, 0.55, -0.25] }));
  }
  if (lvl === 5) p.push(m.cyl(0.02, 0.09, 0.45, 4, BLUE, { at: [0.3, 0.42, -0.35], rot: [-0.5, 0, -0.35] }), m.cyl(0.02, 0.09, 0.45, 4, BLUE, { at: [-0.3, 0.42, -0.35], rot: [-0.5, 0, 0.35] }));
  return p;
}
export function towerBase(m: Models, type: GunType, lvl: number): P {
  const tint = type === 'mg' ? SAND : type === 'cannon' ? STONE : type === 'ice' ? '#8fb6c6' : type === 'volt' ? '#6a5f86' : '#a4553a', trim = TRIM[lvl - 1], foot = lvl >= 4 ? '#4b525c' : tint;
  const p: P = [m.cyl(0.8, 0.95, 0.5, 8, foot, { at: [0, 0.25, 0] }), m.cyl(0.45 + lvl * 0.02, 0.6 + lvl * 0.02, 0.7, 8, DARK, { at: [0, 0.8, 0] }), m.cyl(0.55 + lvl * 0.02, 0.55 + lvl * 0.02, 0.12, 8, trim, { at: [0, 1.2, 0] }),
    m.bev(0.1, 0.55, 0.3, STEEL, { at: [0.32, 1.45, 0] }), m.bev(0.1, 0.55, 0.3, STEEL, { at: [-0.32, 1.45, 0] })];
  const around = (n: number, off: number, f: (x: number, z: number, a: number) => P) => { for (let i = 0; i < n; i++) { const a = off + i / n * Math.PI * 2; p.push(...f(Math.sin(a), Math.cos(a), a)); } };
  if (lvl === 1) p.push(m.bev(0.2, 0.12, 0.05, ORANGE, { at: [0, 0.3, 0.88], rot: [0.28, 0, 0] }));
  if (lvl >= 2) p.push(m.cyl(0.9, 0.9, 0.12, 8, lvl === 2 ? STEEL : trim, { at: [0, 0.48, 0] }));
  if (lvl >= 3) around(4, X / 2, (x, z, a) => [m.bev(0.2, 0.95, 0.34, lvl >= 4 ? '#2a2f3a' : STEEL, { at: [x * 0.74, 0.62, z * 0.74], rot: [-0.35, a, 0] }), m.bev(0.22, 0.1, 0.36, trim, { at: [x * 0.6, 1.08, z * 0.6], rot: [-0.35, a, 0] })]);
  if (lvl >= 4) around(4, 0, (x, z, a) => [m.bev(0.7, 0.5, 0.08, lvl === 5 ? '#5a6674' : '#7a2f26', { at: [x * 0.93, 0.35, z * 0.93], rot: [-0.25, a, 0] }), m.cyl(0.01, 0.07, 0.34, 4, lvl === 5 ? BLUE : GOLD, { at: [x * 1, 0.62, z * 1], rot: [0.9 * z, 0, -0.9 * x] })]);
  if (lvl === 5) { around(4, X / 2, (x, z) => [m.cyl(0.01, 0.1, 0.5, 5, BLUE, { at: [x * 0.86, 1.3, z * 0.86] }), m.cyl(0.1, 0.01, 0.16, 5, BLUE, { at: [x * 0.86, 0.97, z * 0.86] })]); p.push(m.cyl(0.66, 0.66, 0.05, 12, GOLD, { at: [0, 1.28, 0] })); }
  // Flagg fra nivå 2, pigger fra nivå 3 og ildfat på nivå 4. Fargen følger nivået.
  if (lvl >= 2) p.push(m.cyl(0.025, 0.035, 1.9 + lvl * 0.12, 5, STEEL, { at: [-0.62, 1.3 + lvl * 0.06, -0.55] }), m.bev(0.03, 0.34, 0.56, FLAG[lvl - 1], { at: [-0.62, 2.05 + lvl * 0.12, -0.27] }), m.bev(0.035, 0.1, 0.56, lvl >= 4 ? GOLD : DARK, { at: [-0.62, 2.05 + lvl * 0.12, -0.27] }));
  if (lvl >= 3) around(8, X / 4, (x, z) => [m.cyl(0.005, 0.08, 0.5 + lvl * 0.06, 4, lvl === 3 ? STEEL : trim, { at: [x * 1.02, 0.3, z * 1.02], rot: [1.1 * z, 0, -1.1 * x] })]);
  if (lvl === 4) for (const s of [1, -1]) p.push(m.cyl(0.05, 0.06, 0.9, 5, DARK, { at: [s * 0.78, 0.95, 0.35] }), m.cyl(0.19, 0.08, 0.2, 7, GOLD, { at: [s * 0.78, 1.45, 0.35] }));
  return p;
}

const WALL = [{ a: PLANK, b: '#936b43', rail: '#6f4c2f', cap: '#6f4c2f' }, { a: '#936b43', b: '#87603b', rail: STEEL, cap: STEEL }, { a: '#9a9c96', b: '#8b8d87', rail: '#6f726d', cap: '#b3b5ae' }, { a: '#5f6b76', b: '#55606b', rail: ORANGE, cap: '#39424b' }, { a: '#46505c', b: '#3d4651', rail: BLUE, cap: GOLD }];
export const wallHeight = (lvl: number) => 1.75 + lvl * 0.13;
/** Går gjennom retningene en mur går i, og kaller panel for hvert rette stykke. Svarer om muren trenger stolpe. */
function stretch(links: number, panel: (x: number, z: number, len: number, yaw: number) => void) {
  const on = (k: number) => (links >> k & 1) === 1; let straight = false;
  for (const [a, b] of [[0, 1], [2, 3], [4, 7], [5, 6]]) {
    const [dx, dz] = CELL_DIRS[a], len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
    if (on(a) && on(b)) { panel(0, 0, len * 2, yaw); straight = true; } else for (const k of [a, b]) if (on(k)) panel(CELL_DIRS[k][0] / 2, CELL_DIRS[k][1] / 2, len, yaw);
  }
  return !(straight && [0, 1, 2, 3, 4, 5, 6, 7].filter(on).length === 2);
}
/** De tre murene som låses opp: pigger, stein og strøm. */
export function specialWall(m: Models, links: number, lvl: number, type: Exclude<WallType, 'wall'>): P {
  const h = wallHeight(lvl) + (type === 'stonewall' ? 0.2 : 0), trim = TRIM[lvl - 1], p: P = [];
  const post = stretch(links, (x, z, len, yaw) => {
    const at = (along: number, y: number, side = 0): [number, number, number] => [x + Math.cos(yaw) * along + Math.sin(yaw) * side, y, z - Math.sin(yaw) * along + Math.cos(yaw) * side], rot: [number, number, number] = [0, yaw, 0], n = Math.round(len);
    if (type === 'stonewall') {
      const w = 0.5, c = ['#9a9c96', '#8b8d87', '#7b7d78'], k = Math.round(len / w);
      for (let r = 0; r < 4; r++) for (let i = 0; i < k; i++) p.push(m.box(len / k - 0.025, h / 4 - 0.025, 0.52 - r * 0.03, c[(i * 2 + r) % 3], { at: at(-len / 2 + len / k * (i + 0.5), h / 4 * (r + 0.5)), rot }));
      p.push(m.box(len, 0.12, 0.62, '#b3b5ae', { at: at(0, h + 0.04), rot }), m.box(len, 0.08, 0.58, trim, { at: at(0, h * 0.5), rot }));
      for (let i = 0; i < n * 1.5; i++) p.push(m.box(0.36, 0.34, 0.54, '#9a9c96', { at: at(-len / 2 + 0.33 + i * 0.667, h + 0.26), rot }));
    } else if (type === 'spikewall') {
      for (let i = 0; i < n * 3; i++) { const a = -len / 2 + (i + 0.5) / 3; p.push(m.cyl(0.14, 0.15, h, 6, i % 2 ? '#87603b' : '#936b43', { at: at(a, h / 2), rot }), m.cyl(0.005, 0.14, 0.42, 6, '#a0764c', { at: at(a, h + 0.2), rot })); }
      for (const y of [0.5, 1.3]) p.push(m.box(len, 0.12, 0.36, '#6f4c2f', { at: at(0, y), rot }));
      for (let i = 0; i < n * 2; i++) for (const s of [1, -1]) { const y = i % 2 ? 1.25 : 0.6; p.push(m.cyl(0.075, 0.004, 0.6 + lvl * 0.05, 5, lvl > 2 ? trim : STEEL, { at: at(-len / 2 + 0.25 + i * 0.5, y + 0.06, s * 0.42), rot: [s * X * -0.86, yaw, 0] })); }
    } else {
      for (let i = 0; i <= n; i++) if (i < n || len > 1.9) p.push(m.cyl(0.06, 0.08, h, 6, DARK, { at: at(-len / 2 + i * len / n, h / 2), rot }), m.ball(0.11, i % 2 ? BLUE : PURPLE, { at: at(-len / 2 + i * len / n, h + 0.08) }));
      for (let k = 0; k < 3 + Math.floor(lvl / 2); k++) p.push(m.box(len, 0.035, 0.035, k % 2 ? ICE : BLUE, { at: at(0, 0.35 + k * (h - 0.5) / (2 + Math.floor(lvl / 2))), rot }));
      p.push(m.box(len, 0.14, 0.3, '#454d55', { at: at(0, 0.07), rot }), m.box(len, 0.05, 0.32, trim, { at: at(0, 0.16), rot }));
    }
  });
  if (post) p.push(type === 'fence' ? m.cyl(0.13, 0.17, h + 0.1, 8, '#454d55', { at: [0, h / 2, 0] }) : m.box(0.58, h + 0.24, 0.58, type === 'stonewall' ? '#8b8d87' : '#6f4c2f', { at: [0, h / 2 + 0.12, 0] }), type === 'fence' ? m.ball(0.17, BLUE, { at: [0, h + 0.16, 0] }) : m.box(0.68, 0.1, 0.68, trim, { at: [0, h + 0.28, 0] }));
  return p;
}
/** Feller ligger nesten flatt i bakken. */
export function trap(m: Models, type: TrapType, lvl: number, spent = false): P {
  const trim = TRIM[lvl - 1], p: P = [];
  if (type === 'spikes') {
    p.push(m.box(1.9, 0.08, 1.9, '#454d55', { at: [0, 0.04, 0] })); for (const s of [1, -1]) p.push(m.box(1.94, 0.1, 0.1, trim, { at: [0, 0.06, s * 0.92] }), m.box(0.1, 0.1, 1.94, trim, { at: [s * 0.92, 0.06, 0] }));
    for (let i = 0; i < 16; i++) p.push(m.cyl(0.003, 0.09, 0.42 + lvl * 0.05, 5, i % 3 ? STEEL : '#aab7c2', { at: [(i % 4 - 1.5) * 0.44, 0.27, (Math.floor(i / 4) - 1.5) * 0.44] }));
  } else if (type === 'tar') {
    p.push(m.cyl(0.96, 1, 0.07, 14, '#17130f', { at: [0, 0.03, 0] }), ...[[0.4, 0.3], [-0.45, 0.1], [0.05, -0.5], [-0.1, 0.55]].map(([x, z], i) => m.ball(0.12 + i * 0.03, '#2a221b', { at: [x, 0.06, z] }, [1, 0.5, 1]))); for (let i = 0; i < 9; i++) { const a = i * 0.698; p.push(m.box(0.3, 0.14, 0.22, i % 2 ? '#8d8f8a' : '#7b7d78', { at: [Math.cos(a) * 0.98, 0.07, Math.sin(a) * 0.98], rot: [0, -a, 0] })); }
    if (lvl > 1) for (let i = 0; i < lvl; i++) p.push(m.cyl(0.01, 0.06, 0.4, 5, trim, { at: [Math.cos(i * 6.283 / lvl) * 0.98, 0.3, Math.sin(i * 6.283 / lvl) * 0.98] }));
  } else if (!spent) p.push(...m.baked('mine', { 0: '#5f7a3c', 3: '#6b8544', 2: '#a8853f' }), m.cyl(0.66, 0.68, 0.05, 14, trim, { at: [0, 0.05, 0] }), m.ball(0.09, '#ff7b6b', { at: [0, 0.34, 0] }));
  else p.push(m.cyl(0.42, 0.55, 0.14, 10, spent ? '#2b2e31' : '#5d7a45', { at: [0, 0.07, 0] }), m.cyl(0.5, 0.5, 0.05, 10, trim, { at: [0, 0.1, 0] }), m.cyl(0.13, 0.15, 0.1, 8, DARK, { at: [0, 0.18, 0] }), m.ball(0.09, spent ? '#454d55' : '#ff7b6b', { at: [0, 0.25, 0] }), ...[0, 1, 2, 3].map(i => m.box(0.5, 0.05, 0.12, '#454d55', { at: [Math.cos(i * X) * 0.62, 0.04, Math.sin(i * X) * 0.62], rot: [0, -i * X, 0] })));
  return p;
}
export function support(m: Models, type: SupportType, lvl: number): P {
  const trim = TRIM[lvl - 1], p: P = [m.box(1.7, 0.16, 1.7, '#6f726d', { at: [0, 0.08, 0] }), m.box(1.74, 0.06, 1.74, trim, { at: [0, 0.17, 0] })];
  if (type === 'med') p.push(m.box(1.25, 0.85, 1, '#e9ece8', { at: [0, 0.62, 0] }), m.box(1.35, 0.12, 1.1, RED, { at: [0, 1.1, 0] }), ...[1, -1].flatMap(s => [m.box(0.5, 0.15, 0.03, RED, { at: [0, 0.65, s * 0.515] }), m.box(0.15, 0.5, 0.03, RED, { at: [0, 0.65, s * 0.515] })]), m.cyl(0.05, 0.06, 0.9, 6, STEEL, { at: [0, 1.6, 0] }), m.ball(0.2 + lvl * 0.02, '#7dff9a', { at: [0, 2.15, 0] }), m.cyl(0.32, 0.32, 0.05, 10, trim, { at: [0, 1.95, 0] }));
  else if (type === 'scrapper') p.push(m.box(1.1, 0.9, 1.1, '#5b5f58', { at: [0, 0.6, 0] }), m.cyl(0.85, 0.45, 0.6, 8, '#7a5a3c', { at: [0, 1.35, 0] }), m.cyl(0.88, 0.88, 0.08, 8, trim, { at: [0, 1.66, 0] }), m.box(0.4, 0.3, 0.3, STEEL, { at: [0.2, 1.65, 0.1], rot: [0.4, 0.5, 0.2] }), m.box(0.3, 0.2, 0.5, ORANGE, { at: [-0.25, 1.68, -0.1], rot: [0.2, 1, 0.3] }), m.cyl(0.13, 0.15, 1.5, 8, DARK, { at: [0.55, 1.2, -0.55] }), m.cyl(0.3, 0.3, 0.12, 10, GOLD, { at: [0, 0.65, 0.6], rot: [X, 0, 0] }), ...[0, 1, 2, 3, 4, 5].map(i => m.box(0.12, 0.12, 0.12, GOLD, { at: [Math.cos(i * 1.047) * 0.33, 0.65 + Math.sin(i * 1.047) * 0.33, 0.6], rot: [0, 0, i * 1.047] })));
  else if (type === 'light') p.push(m.cyl(0.28, 0.5, 0.4, 8, STONE, { at: [0, 0.36, 0] }), ...[0, 1, 2].map(i => m.cyl(0.05, 0.07, 2.1, 6, STEEL, { at: [Math.cos(i * 2.094) * 0.28, 1.35, Math.sin(i * 2.094) * 0.28], rot: [-Math.sin(i * 2.094) * 0.16, 0, Math.cos(i * 2.094) * 0.16] })), m.cyl(0.34, 0.34, 0.1, 10, trim, { at: [0, 2.36, 0] }), ...[0, 1, 2, 3].slice(0, lvl > 2 ? 4 : 2).flatMap(i => { const a = i * Math.PI / (lvl > 2 ? 2 : 1), x = Math.sin(a), z = Math.cos(a); return [m.cyl(0.36, 0.26, 0.4, 10, DARK, { at: [x * 0.24, 2.75, z * 0.24], rot: [X, 0, -a].map((v, k) => (k === 1 ? a : k === 2 ? 0 : v)) as [number, number, number] }), m.cyl(0.3, 0.3, 0.03, 10, '#bff0ff', { at: [x * 0.46, 2.75, z * 0.46], rot: [X, a, 0] })]; }), m.cyl(0.08, 0.12, 0.3, 6, trim, { at: [0, 3.05, 0] }));
  else if (type === 'catapult') p.push(...[1, -1].flatMap(s => [m.bev(0.16, 0.2, 1.7, WOOD, { at: [s * 0.5, 0.34, 0] }), m.bev(0.14, 1.3, 0.16, WOOD, { at: [s * 0.5, 0.95, 0.1], rot: [0.12, 0, 0] }), m.bev(0.12, 1, 0.12, WOOD, { at: [s * 0.5, 0.78, 0.45], rot: [-0.6, 0, 0] }), m.cyl(0.3, 0.3, 0.12, 12, '#6d4527', { at: [s * 0.66, 0.34, 0.6], rot: [0, 0, X] }), m.cyl(0.3, 0.3, 0.12, 12, '#6d4527', { at: [s * 0.66, 0.34, -0.6], rot: [0, 0, X] }), m.cyl(0.1, 0.1, 0.16, 8, trim, { at: [s * 0.66, 0.34, 0.6], rot: [0, 0, X] }), m.cyl(0.1, 0.1, 0.16, 8, trim, { at: [s * 0.66, 0.34, -0.6], rot: [0, 0, X] })]), m.cyl(0.08, 0.08, 1.15, 8, STEEL, { at: [0, 1.45, 0.16], rot: [0, 0, X] }), m.bev(0.55, 0.5, 0.4, lvl > 3 ? GOLD : STEEL, { at: [0, 0.85, 0.72] }), ...(lvl > 1 ? [m.box(1.2, 0.1, 0.1, trim, { at: [0, 1.62, 0.16] })] : []), ...(lvl > 2 ? [1, -1].map(s => m.cyl(0.005, 0.08, 0.4, 5, trim, { at: [s * 0.5, 1.82, 0.16] })) : []));
  else p.push(m.cyl(0.45, 0.7, 0.5, 8, STONE, { at: [0, 0.4, 0] }), m.cyl(0.06, 0.08, 3.4, 7, WOOD, { at: [0, 2.1, 0] }), m.ball(0.14, GOLD, { at: [0, 3.85, 0] }), m.box(0.05, 1.3, 1.2, FLAG[lvl - 1], { at: [0, 3, 0.66] }), m.box(0.06, 0.18, 1.2, GOLD, { at: [0, 3.55, 0.66] }), m.box(0.07, 0.5, 0.5, GOLD, { at: [0, 2.95, 0.66], rot: [0.785, 0, 0] }), m.cyl(0.14, 0.14, 0.5, 8, '#8a6242', { at: [0.55, 0.45, 0.3] }), m.cyl(0.15, 0.15, 0.05, 8, SAND, { at: [0.55, 0.72, 0.3] }));
  return p;
}
/** Smia: esse med glør, ambolt, kar og tak. Fire meter bred. */
export function forge(m: Models): P {
  const p: P = [m.box(3.9, 0.14, 1.95, '#7b7d78', { at: [0, 0.07, 0] })];
  for (const [x, z] of [[-1.8, -0.8], [1.8, -0.8], [-1.8, 0.8], [1.8, 0.8]]) p.push(m.box(0.17, 2.5, 0.17, '#6f4c2f', { at: [x, 1.25, z] }));
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) p.push(m.box(0.48, 0.07, 1.45, i % 2 ? '#a4553a' : '#8c4630', { at: [-1.96 + i * 0.49, 2.72, s * 0.56], rot: [s * 0.5, 0, 0] })); p.push(m.box(4.4, 0.13, 0.2, '#6f4c2f', { at: [0, 3.05, 0] }));
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) p.push(m.box(0.46, 0.27, 1.2, ['#8d8f8a', '#7b7d78', '#9a9c96'][(r + i) % 3], { at: [-1.35 + i * 0.47, 0.28 + r * 0.28, -0.2] }));
  p.push(m.box(1.1, 0.1, 0.9, '#ff7b6b', { at: [-0.88, 0.99, -0.15] }), m.cyl(0.24, 0.42, 2.3, 6, '#7b7d78', { at: [-0.88, 2.4, -0.62] }), m.cyl(0.3, 0.24, 0.2, 6, '#5f7168', { at: [-0.88, 3.6, -0.62] }));
  p.push(m.cyl(0.24, 0.28, 0.5, 9, '#6d4527', { at: [0.55, 0.39, 0.25] }), m.box(0.62, 0.2, 0.26, DARK, { at: [0.55, 0.78, 0.25] }), m.cyl(0.02, 0.11, 0.3, 6, DARK, { at: [0.98, 0.8, 0.25], rot: [0, 0, -X] }), m.box(0.05, 0.05, 0.5, WOOD, { at: [0.5, 0.93, 0.3], rot: [0, 0.7, 0] }), m.box(0.2, 0.12, 0.12, STEEL, { at: [0.66, 0.95, 0.48], rot: [0, 0.7, 0] }));
  p.push(m.cyl(0.33, 0.28, 0.5, 10, '#8a6242', { at: [1.45, 0.39, 0.4] }), m.cyl(0.28, 0.28, 0.04, 10, '#5fd0e8', { at: [1.45, 0.62, 0.4] }), m.box(1.1, 0.08, 0.4, WOOD, { at: [1.1, 1.2, -0.7] }), ...[0.75, 1.05, 1.35].map((x, i) => m.box(0.06, 0.6, 0.06, i % 2 ? GOLD : STEEL, { at: [x, 1.5, -0.68], rot: [0, 0, 0.15] })));
  return p;
}
/** Portalbuen. Delene som er funnet, lyser i ringen. */
export function portal(m: Models, found: number, need: number): P {
  const p: P = [m.box(3.7, 0.22, 1.7, '#6f726d', { at: [0, 0.11, 0] }), m.box(3.1, 0.2, 1.3, '#8b8d87', { at: [0, 0.3, 0] })], n = need, R = 1.5;
  for (let i = 0; i < n; i++) { const a = -0.62 + i / (n - 1) * 4.38, x = Math.cos(a) * R, y = 2.05 + Math.sin(a) * R, on = i < found; p.push(m.box(0.62, 0.95, 0.5, i % 2 ? '#7b7d78' : '#8d8f8a', { at: [x, y, 0], rot: [0, 0, a] }), m.cyl(0.02, 0.17, 0.3, 6, on ? '#8f6bd6' : '#2b2e31', { at: [x, y, 0.36], rot: [X, 0, 0] }), m.cyl(0.17, 0.02, 0.3, 6, on ? '#8f6bd6' : '#2b2e31', { at: [x, y, -0.36], rot: [X, 0, 0] })); }
  for (const s of [1, -1]) p.push(m.cyl(0.02, 0.2, 0.9, 5, on2(found, need), { at: [s * 1.7, 0.75, 0.5], rot: [0, 0, -s * 0.2] }));
  return p;
}
const on2 = (f: number, n: number) => (f >= n ? BLUE : '#5f7168');
export const shard = (m: Models): P => [m.cyl(0.004, 0.24, 0.55, 6, '#8f6bd6', { at: [0, 0.28, 0] }), m.cyl(0.24, 0.004, 0.42, 6, '#bff0ff', { at: [0, -0.2, 0] })];
/** Et flatt, sammenhengende panel for hver retning muren går i. Stolpe bare i hjørner og kryss. */
export function wall(m: Models, links: number, lvl: number): P {
  const c = WALL[lvl - 1], h = wallHeight(lvl), t = 0.3, p: P = [];
  const panel = (x: number, z: number, len: number, yaw: number) => {
    const at = (along: number, y: number, side = 0): [number, number, number] => [x + Math.cos(yaw) * along + Math.sin(yaw) * side, y, z - Math.sin(yaw) * along + Math.cos(yaw) * side], rot: [number, number, number] = [0, yaw, 0];
    const n = Math.max(2, Math.round(len / (lvl >= 3 ? 0.5 : 0.25))), w = len / n;
    if (lvl < 3) for (let i = 0; i < n; i++) p.push(m.box(w - 0.012, h, t, i % 2 ? c.a : c.b, { at: at(-len / 2 + w * (i + 0.5), h / 2), rot }));
    else for (let r = 0; r < 4; r++) for (let i = 0; i < n; i++) p.push(m.box(w - 0.02, h / 4 - 0.02, t, (i + r) % 2 ? c.a : c.b, { at: at(-len / 2 + w * (i + 0.5), h / 4 * (r + 0.5)), rot }));
    for (const y of lvl === 1 ? [0.45, 1.4] : [0.4, 1.5]) p.push(m.box(len, 0.13, t + 0.08, c.rail, { at: at(0, y), rot }));
    p.push(m.box(len, 0.1, t + 0.12, c.cap, { at: at(0, h + 0.05), rot }));
    if (lvl >= 4) for (let i = 0; i < Math.round(len * 2); i++) p.push(m.cyl(0.01, 0.07, 0.3, 4, c.rail, { at: at(-len / 2 + 0.25 + i * 0.5, h + 0.24), rot }));
  };
  const on = (k: number) => (links >> k & 1) === 1; let straight = false;
  for (const [a, b] of [[0, 1], [2, 3], [4, 7], [5, 6]]) {
    const [dx, dz] = CELL_DIRS[a], len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx);
    if (on(a) && on(b)) { panel(0, 0, len * 2, yaw); straight = true; }
    else for (const k of [a, b]) if (on(k)) panel(CELL_DIRS[k][0] / 2, CELL_DIRS[k][1] / 2, len, yaw);
  }
  const n = [0, 1, 2, 3, 4, 5, 6, 7].filter(on).length;
  if (!(straight && n === 2)) p.push(m.box(0.46, h + 0.16, 0.46, c.rail, { at: [0, h / 2 + 0.08, 0] }), m.box(0.54, 0.1, 0.54, c.cap, { at: [0, h + 0.2, 0] }));
  return p;
}
/** Portkarmen. Går langs x; roteres når porten står andre veien. */
export function gateFrame(m: Models, lvl: number): P {
  const c = WALL[lvl - 1], h = wallHeight(lvl) + 0.5, post = lvl >= 3 ? c.b : '#6f4c2f', p: P = [];
  for (const s of [1, -1]) p.push(m.box(0.24, h, 0.46, post, { at: [s * 0.88, h / 2, 0] }), m.box(0.3, 0.12, 0.52, c.cap, { at: [s * 0.86, 0.3, 0] }), ...(lvl >= 4 ? [m.cyl(0.01, 0.1, 0.4, 4, c.rail, { at: [s * 0.88, h + 0.4, 0] })] : []));
  p.push(m.box(2, 0.24, 0.5, lvl >= 3 ? c.a : '#80592f', { at: [0, h + 0.1, 0] }), m.box(2, 0.07, 0.58, c.cap, { at: [0, h + 0.25, 0] }));
  return p;
}
/** Ett dørblad med hengsel i origo. Strekker seg mot +x. */
export function gateLeaf(m: Models, lvl: number): P {
  const c = WALL[lvl - 1], h = wallHeight(lvl) + 0.35, w = 0.75, iron = lvl === 1 ? '#5b4028' : lvl < 4 ? STEEL : c.rail, p: P = [];
  for (let i = 0; i < 3; i++) p.push(m.box(w / 3 - 0.012, h, 0.13, i % 2 ? '#a0764c' : '#936b43', { at: [w / 3 * (i + 0.5), h / 2 + 0.04, 0] }));
  for (const y of [0.4, h - 0.35]) p.push(m.box(w, 0.14, 0.2, iron, { at: [w / 2, y, 0] }));
  p.push(m.box(Math.hypot(w, h - 0.75) - 0.1, 0.12, 0.18, iron, { at: [w / 2, h / 2 + 0.02, 0], rot: [0, 0, Math.atan2(h - 0.75, w)] }), m.box(0.06, 0.2, 0.28, lvl === 5 ? BLUE : DARK, { at: [w - 0.1, 1.05, 0] }));
  return p;
}

/** Armen på katapulten, med navet i origo. */
export const catapultArm = (m: Models, lvl: number): P => [m.bev(0.14, 0.14, 2.1, WOOD, { at: [0, -0.3, -0.6], rot: [-0.42, 0, 0] }), m.cyl(0.34, 0.2, 0.2, 9, STEEL, { at: [0, -0.62, -1.45] }), m.ball(0.26, STONE, { at: [0, -0.45, -1.45] }), m.bev(0.4, 0.34, 0.34, lvl > 3 ? GOLD : STEEL, { at: [0, 0.06, 0.42] })];
