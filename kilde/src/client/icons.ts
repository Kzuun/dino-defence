/** Ikoner tegnet i koden, og små bilder av våpen og bygg laget av de samme modellene som i spillet. */
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { GunId } from '../core/arsenal.ts';
import { isGun, isTrap, type EnemyType, type StructType } from '../core/balance.ts';
import { GUNSIZE, TALL } from './shapes.ts';
import type { Models } from './models.ts';
import type { OfferId } from '../core/extras.ts';
import { goods, type Item } from './goods.ts';

const P = (d: string) => `<path d="${d}"/>`, F = (d: string) => `<path d="${d}" fill="currentColor" stroke="none"/>`, C = (x: number, y: number, r: number, fill = false) => `<circle cx="${x}" cy="${y}" r="${r}"${fill ? ' fill="currentColor" stroke="none"' : ''}/>`;
const ICONS: Record<string, string> = {
  camp: P('M2 20 12 4l10 16z') + F('M12 11l4.5 9h-9z') + P('M12 4 14 1.5'), wrench: F('M20.5 6.2a5 5 0 0 1-6.7 5.9L7 19a2.2 2.2 0 0 1-3.1-3.1L10.8 9.100a5 5 0 0 1 6-6.600l-3 3 1.7 2.7 2.6.4z'), heart: F('M12 21S3 14.8 3 8.700A4.7 4.7 0 0 1 12 6.800a4.7 4.7 0 0 1 9 1.900C21 14.8 12 21 12 21z'),
  thorn: F('M1 21 4.5 8 8 17l4-14 4 14 3.5-9L23 21z'), wall: P('M3 5h18v14H3zM3 9.700h18M3 14.300h18M9 5v4.700M15 5v4.700M6 9.700v4.600M12 9.700v4.600M18 9.700v4.600M9 14.300V19M15 14.300V19'), dmg: C(12, 12, 6.5) + C(12, 12, 1.8, true) + P('M12 1.500v6M12 16.500v6M1.5 12h6M16.5 12h6'),
  speed: P('M4 19l7-7-7-7M12 19l7-7-7-7'), range: P('M2 12h20M7 6.5 1.5 12 7 17.500M17 6.5 22.5 12 17 17.5'), tag: F('M12.5 2.500l9 6-2.5 4-3.5-2.200L8 21.5 4 19l7.5-11.2-1.7-1.300z'), star: F('M12 1.500l3.2 7 7.6.8-5.7 5.1 1.6 7.500L12 18.100l-6.7 3.8 1.6-7.500L1.2 9.300l7.6-.8z'),
  pierce: P('M2 12h18M15 6.500l6 5.5-6 5.500M8 3v5.500M8 15.500V21'), blast: F('M12 1l2.6 6L20 3.5 18 9.500l5.5 2.5-5.5 2.5 2 6-5.4-3.500L12 23l-2.6-6L4 20.500l2-6L.5 12 6 9.500l-2-6L9.4 7z'), wing: F('M1.5 19C2.5 9.5 10 4 22.5 4c-1 3-3 4.6-6 5.4 1.5.2 2 .8 1.5 2-1 1.9-3 2.6-5 2.7 1 .5 1.2 1.2.5 2-2.5 2.6-7 2.9-12 2.900z'),
  flame: F('M12.5 1c.5 5 6.5 7 6.5 13.500a7 7 0 0 1-14 0C5 11 7.5 9.5 7.5 6c2.2 1 3 2.7 3 4.500C12.5 8 13.3 5 12.5 1z'), snow: P('M12 1.500v21M3 6.700l18 10.600M21 6.7 3 17.300M8.8 3.5 12 6l3.2-2.500M8.8 20.5 12 18l3.2 2.5'), chain: F('M14 1 4 13.500h6.500L8 23l12-13.500h-7z'),
  coin: C(12, 12, 9.5) + C(12, 12, 5.5) + F('M11 9h2v6h-2z'), flag: P('M5 22V3') + F('M5 3h15l-4 5 4 5H5z'), bone: P('M8 16l8-8') + C(5.8, 15.6, 2.9, true) + C(8.4, 18.2, 2.9, true) + C(15.6, 5.8, 2.9, true) + C(18.2, 8.4, 2.9, true) + F('M7 14.500l7.5-7.5 2.5 2.500L9.5 17z'),
  recycle: P('M4 11a8 8 0 0 1 14.5-3.700M20 13a8 8 0 0 1-14.5 3.700M19 2v6h-6M5 22v-6h6'), book: P('M12 6C9 3.8 5.5 3.8 2 5v14.500c3.5-1.2 7-1.2 10 1 3-2.2 6.5-2.2 10-1V5c-3.5-1.2-7-1.2-10 1zM12 6v14.5'), lock: F('M5 11h14v10H5z') + P('M8 11V7.500a4 4 0 0 1 8 0V11'),
};
export const icon = (id: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[id] ?? ICONS.star}</svg>`;
export const hasIcon = (id: string) => id in ICONS;

let models: Models | null = null; const cache = new Map<string, string>();
export const useModels = (m: Models) => { models = m; };
/** Tegner trekantene fra modellen bakerst først på et lite lerret. */
function draw(list: { m: InstancedMesh | ReturnType<Models['beast']>[0]; at?: [number, number, number]; k?: number; r?: number }[], yaw: number, tilt: number, W: number, H: number): string {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), tri: { z: number; p: number[]; c: string }[] = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const { m, at = [0, 0, 0], k = 1, r = 0 } of list) {
    const src = m.sourceMesh, p = src.getVerticesData('position')!, c = src.getVerticesData('color')!, I = src.getIndices()!;
    const v = (i: number) => { const a = p[i * 3] * k, b = p[i * 3 + 2] * k, x = a * Math.cos(r) + b * Math.sin(r) + at[0], y = p[i * 3 + 1] * k + at[1], z = b * Math.cos(r) - a * Math.sin(r) + at[2], u = x * cy - z * sy, w = x * sy + z * cy; return [u, y * ct - w * st, y * st + w * ct]; };
    for (let i = 0; i < I.length; i += 3) {
      const a = v(I[i]), b = v(I[i + 1]), d = v(I[i + 2]), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l); if (n[2] < 0) n = n.map(q => -q);
      const s = 0.55 + 0.75 * Math.max(0, n[0] * -0.35 + n[1] * 0.75 + n[2] * 0.5), j = I[i] * 4, q = (o: number) => Math.min(255, Math.round(c[j + o] * s * 255));
      tri.push({ z: a[2] + b[2] + d[2], p: [a[0], a[1], b[0], b[1], d[0], d[1]], c: `rgb(${q(0)},${q(1)},${q(2)})` });
      for (const o of [a, b, d]) { x0 = Math.min(x0, o[0]); x1 = Math.max(x1, o[0]); y0 = Math.min(y0, o[1]); y1 = Math.max(y1, o[1]); }
    }
    m.dispose();
  }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, k = Math.min((W - 8) / (x1 - x0), (H - 8) / (y1 - y0)); g.translate(W / 2, H / 2); g.scale(k, -k); g.translate(-(x0 + x1) / 2, -(y0 + y1) / 2); g.lineWidth = 0.7 / k; g.lineJoin = 'round';
  for (const t of tri.sort((a, b) => a.z - b.z)) { g.fillStyle = g.strokeStyle = t.c; g.beginPath(); g.moveTo(t.p[0], t.p[1]); g.lineTo(t.p[2], t.p[3]); g.lineTo(t.p[4], t.p[5]); g.closePath(); g.fill(); g.stroke(); }
  return cv.toDataURL();
}
export function gunPic(id: GunId, forged = 1): string { const k = `${id}${forged}`; let u = cache.get(k); if (!u) cache.set(k, u = draw([{ m: models!.gun(id, forged) }], -Math.PI / 2 + 0.28, 0.24, 240, 120)); return u; }
export function beastPic(t: string): string { let u = cache.get('dyr' + t); if (!u) cache.set('dyr' + t, u = draw(models!.beast(t as EnemyType).map(m => ({ m })), 0.75, 0.18, 260, 160)); return u; }
/** Finere tegning med dybde per punkt, så små deler ikke skinner gjennom hverandre. Tegnes tre ganger så stort og krympes. */
function render(list: Item[], yaw: number, tilt: number, W: number, H: number): string {
  const S = 3, w = W * S, h = H * S, cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), T: { p: number[][]; c: number[] }[] = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const { m, at = [0, 0, 0], k = 1, r = 0 } of list) {
    const p = m.sourceMesh.getVerticesData('position')!, c = m.sourceMesh.getVerticesData('color')!, I = m.sourceMesh.getIndices()!, cr = Math.cos(r), sr = Math.sin(r);
    const v = (i: number) => { const a = p[i * 3] * k, b = p[i * 3 + 2] * k, x = a * cr + b * sr + at[0], y = p[i * 3 + 1] * k + at[1], z = b * cr - a * sr + at[2], u = x * cy - z * sy, q = x * sy + z * cy, o = [u, y * ct - q * st, y * st + q * ct]; x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, o[1]); y1 = Math.max(y1, o[1]); return o; };
    for (let i = 0; i < I.length; i += 3) {
      const a = v(I[i]), b = v(I[i + 1]), d = v(I[i + 2]), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1, s = n[2] < 0 ? -1 / l : 1 / l; n = n.map(q => q * s);
      const lit = 0.5 + 0.72 * Math.max(0, n[0] * -0.45 + n[1] * 0.7 + n[2] * 0.5) + 0.22 * Math.max(0, n[0] * -0.3 + n[1] * 0.55 + n[2] * 0.78) ** 14, j = I[i] * 4; T.push({ p: [a, b, d], c: [0, 1, 2].map(o => Math.min(255, c[j + o] * lit * 255)) });
    }
    m.dispose();
  }
  const k = Math.min((w - 12 * S) / (x1 - x0), (h - 12 * S) / (y1 - y0)), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, deep = new Float32Array(w * h).fill(-1e9), big = document.createElement('canvas'); big.width = w; big.height = h; const g = big.getContext('2d')!, img = g.createImageData(w, h), D = img.data;
  for (const { p, c } of T) {
    const [a, b, d] = p.map(q => [w / 2 + (q[0] - mx) * k, h / 2 - (q[1] - my) * k, q[2]]), area = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); if (Math.abs(area) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))); y <= Math.min(h - 1, Math.max(a[1], b[1], d[1])); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))); x <= Math.min(w - 1, Math.max(a[0], b[0], d[0])); x++) {
      const u = ((x - a[0]) * (d[1] - a[1]) - (y - a[1]) * (d[0] - a[0])) / area, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area; if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue;
      const z = a[2] + u * (b[2] - a[2]) + v * (d[2] - a[2]), i = y * w + x; if (z <= deep[i]) continue; deep[i] = z; D[i * 4] = c[0]; D[i * 4 + 1] = c[1]; D[i * 4 + 2] = c[2]; D[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0); const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const o = cv.getContext('2d')!; o.imageSmoothingQuality = 'high'; o.drawImage(big, 0, 0, W, H); return cv.toDataURL();
}
/** Bilde av en vare hos handelsmannen. */
export function goodsPic(k: OfferId): string { let u = cache.get('vare' + k); if (!u) cache.set('vare' + k, u = render(goods(models!, k), -0.45, k === 'tp' ? 0.85 : 0.42, 440, 320)); return u; }
export function buildPic(t: StructType, lvl = 1): string {
  const k = t + lvl; let u = cache.get(k);
  if (!u) { const list: { m: InstancedMesh; at?: [number, number, number]; k?: number }[] = [{ m: models!.struct(t, lvl) }]; if (isGun(t)) list.push({ m: models!.gun(t, lvl), at: [0, 1.7 * TALL[lvl - 1], 0], k: GUNSIZE[lvl - 1] }); if (t === 'gate') for (const s of [1, -1]) list.push({ m: models!.leaf(lvl), at: [s < 0 ? -0.76 : 0, 0, 0] }); cache.set(k, u = draw(list, isGun(t) ? 2.5 : -0.5, isTrap(t) ? 0.75 : 0.35, 140, 120)); }
  return u;
}
