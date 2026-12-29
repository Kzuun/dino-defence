/** Hvordan skuddene ser ut for hvert våpen, og hvordan de lades. Bare utseende, ingen regler. */
import type { GunId } from '../core/arsenal.ts';
import type { GunType } from '../core/balance.ts';

export interface Style {
  /** streak: lysende kule. bolt: pil. beam: stråle som står litt. bolt av lyn: zap. */
  kind: 'streak' | 'arrow' | 'beam' | 'zap' | 'none';
  color: string; len: number; thick: number; speed: number;
  trail?: 'røyk' | 'damp' | 'ild'; every?: number; shell?: string; spiral?: boolean; stay?: number; flash?: string;
}
const st = (kind: Style['kind'], color: string, len: number, thick: number, speed: number, o: Partial<Style> = {}): Style => ({ kind, color, len, thick, speed, ...o });
const BRASS = '#e8c04a';
export const STYLES: Record<GunId | GunType, Style> = {
  rifle: st('streak', '#ffe07a', 1.7, 0.05, 150, { shell: BRASS }), smg: st('streak', '#fff6cc', 0.7, 0.035, 130, { shell: BRASS }), assault: st('streak', '#ff9a3a', 1.5, 0.045, 170, { shell: BRASS }),
  lmg: st('streak', '#ff5038', 2.3, 0.055, 150, { every: 2, shell: BRASS }), minigun: st('streak', '#ffc83a', 1.1, 0.045, 190, { shell: BRASS }),
  shotgun: st('streak', '#ffe9b0', 0.32, 0.06, 95, { shell: '#c4412f' }), autoshotgun: st('streak', '#ffb48a', 0.32, 0.055, 105, { shell: '#c4412f' }), dragon: st('streak', '#ff7a1e', 0.55, 0.1, 58, { trail: 'ild', shell: '#e08a2e' }),
  revolver: st('streak', '#ffffff', 0.55, 0.1, 120, { trail: 'røyk' }), hunter: st('streak', '#ffe0a8', 2.6, 0.06, 230, { trail: 'damp', shell: BRASS }), crossbow: st('arrow', '#e8dcc0', 1, 1, 78, { stay: 2.5 }),
  sniper: st('streak', '#e4f8ff', 5, 0.08, 380, { trail: 'damp', shell: BRASS }), railgun: st('beam', '#7fe9ff', 0, 0.16, 0, { spiral: true, stay: 0.5, flash: '#8fefff' }),
  grenade: st('none', '#8fd08a', 0, 0, 0), rocket: st('none', '#ff9a2e', 0, 0, 0), cluster: st('none', '#ff9a2e', 0, 0, 0), plasma: st('none', '#7dff9a', 0, 0, 0, { flash: '#7dff9a' }), frost: st('none', '#dff8ff', 0, 0, 0, { flash: '#dff8ff' }),
  laser: st('streak', '#ff4a3a', 5, 0.06, 240, { flash: '#ff6a5a' }), tesla: st('zap', '#c9a8ff', 0, 0.07, 0, { stay: 0.14, flash: '#c9a8ff' }), sun: st('beam', '#ffd76a', 0, 0.13, 0, { stay: 0.16, flash: '#ffd76a' }),
  mg: st('streak', '#fff0a8', 1.4, 0.05, 160, { shell: BRASS }), cannon: st('none', '#ff9a2e', 0, 0, 0), flame: st('none', '#ff9a2e', 0, 0, 0), ice: st('none', '#dff8ff', 0, 0, 0, { flash: '#dff8ff' }), volt: st('zap', '#c9a8ff', 0, 0.08, 0, { stay: 0.16, flash: '#c9a8ff' }),
};
/** Fargen på sporene fra maskingeværtårn følger nivået. */
export const MG_COLOR = ['#fff0a8', '#ffe07a', '#ffb35a', '#ff7a5a', '#8fefff'];

/** mag: magasinet faller ut og et nytt settes inn. part: hvilken del av modellen det er. Ellers legges én og én del inn ved port. */
export type Load = { kind: 'mag'; part: number } | { kind: 'item'; item: 'hagl' | 'patron' | 'granat' | 'celle' | 'pil' | 'rakett'; n: number; port: [number, number, number]; tip?: boolean };
const it = (item: 'hagl' | 'patron' | 'granat' | 'celle' | 'pil' | 'rakett', n: number, port: [number, number, number], tip = false): Load => ({ kind: 'item', item, n, port, tip });
export const LOADS: Record<GunId, Load> = {
  rifle: { kind: 'mag', part: 5 }, smg: { kind: 'mag', part: 5 }, assault: { kind: 'mag', part: 6 }, lmg: { kind: 'mag', part: 5 }, minigun: { kind: 'mag', part: 10 }, autoshotgun: { kind: 'mag', part: 5 }, sniper: { kind: 'mag', part: 9 },
  shotgun: it('hagl', 4, [0, -0.03, 0.12]), dragon: it('hagl', 2, [0, 0.08, 0.3], true), revolver: it('patron', 3, [0.05, 0.05, 0.1], true), hunter: it('patron', 3, [0, 0.14, 0.08]),
  crossbow: it('pil', 1, [0, 0.1, 0.4]), grenade: it('granat', 3, [0, 0.04, 0.3]), cluster: it('granat', 3, [0, 0.05, 0.35], true), rocket: it('rakett', 1, [0, 0.12, 0.75], true),
  laser: it('celle', 1, [0, -0.06, 0.2]), railgun: it('celle', 2, [0, 0.16, 0.05]), frost: it('celle', 1, [0, 0.22, 0.05]), tesla: it('celle', 1, [0, -0.06, 0.1]), plasma: it('celle', 1, [0, 0.17, 0.08]), sun: it('celle', 1, [0, 0.2, 0.1]),
};
