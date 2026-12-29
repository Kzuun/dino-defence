/** Alle tall som styrer spillbalansen. Ingen logikk her. */
export const CELL = 2; // meter per rute
export const HALF = 30; // kartet er 60 x 60 ruter
export const BUILD_RADIUS = 13; // ruter fra kjernen
export const START_SCRAP = 260;
export const CORE_HP = 1000;

export type GunType = 'mg' | 'cannon' | 'flame';
export type StructType = 'wall' | 'gate' | GunType;
export type WeaponType = 'rifle' | GunType;
export type EnemyType = 'raptor' | 'raider' | 'trike' | 'trex';

export interface StructDef {
  name: string; info: string; cost: number; hp: number;
  dmg?: number; rate?: number; range?: number; splash?: number;
}
export const STRUCTS: Record<StructType, StructDef> = {
  wall: { name: 'Mur', info: 'Stopper fiender', cost: 15, hp: 320 },
  gate: { name: 'Port', info: 'Du går gjennom, ikke de', cost: 25, hp: 260 },
  mg: { name: 'Maskingevær', info: 'Rask, mot små fiender', cost: 80, hp: 220, dmg: 4.5, rate: 6, range: 18 },
  cannon: { name: 'Kanon', info: 'Tung, treffer flere', cost: 140, hp: 260, dmg: 42, rate: 0.65, range: 25, splash: 3.5 },
  flame: { name: 'Flammekaster', info: 'Kort hold, svir lenge', cost: 110, hp: 240, dmg: 3, rate: 10, range: 8.5 },
};
export const BUILD_ORDER: StructType[] = ['wall', 'gate', 'mg', 'cannon', 'flame'];
export const isGun = (t: string): t is GunType => t === 'mg' || t === 'cannon' || t === 'flame';

export const MAX_LEVEL = 3;
export const UPGRADE_COST = [0, 0.75, 1.25]; // andel av grunnprisen
export const LEVEL_DMG = [1, 1.45, 2];
export const LEVEL_HP = [1, 1.5, 2.1];
export const SELL_SHARE = 0.6;
export const REPAIR_RATE = 70; // liv per sekund
export const REPAIR_HP_PER_SCRAP = 14;
export const REARM_TIME = 2; // sekunder før et tårn skyter etter at våpenet er satt tilbake

export interface WeaponDef {
  name: string; dmg: number; rate: number; range: number;
  clip?: number; reload?: number; ammo?: number; splash?: number;
}
/** Våpen når spilleren holder dem selv. */
export const WEAPONS: Record<WeaponType, WeaponDef> = {
  rifle: { name: 'Gevær', dmg: 16, rate: 5.5, range: 60, clip: 24, reload: 1.3 },
  mg: { name: 'Tårn-maskingevær', dmg: 13, rate: 12, range: 60, ammo: 180 },
  cannon: { name: 'Tårnkanon', dmg: 120, rate: 1.2, range: 50, ammo: 10, splash: 4 },
  flame: { name: 'Tårn-flammekaster', dmg: 8, rate: 15, range: 10, ammo: 150 },
};

/** Treffkule: f = fremover, y = høyde, r = radius, m = skadefaktor */
export interface Part { f: number; y: number; r: number; m: number }
export interface EnemyDef {
  name: string; hp: number; speed: number; dmg: number; cd: number; reach: number; r: number;
  aggro: number; scrap: number; xp: number; ranged?: boolean; boss?: boolean; height: number; parts: Part[];
}
export const ENEMIES: Record<EnemyType, EnemyDef> = {
  raptor: { name: 'Raptor', hp: 48, speed: 5.6, dmg: 9, cd: 1, reach: 1.3, r: 0.7, aggro: 9, scrap: 3, xp: 6, height: 2,
    parts: [{ f: 0, y: 1, r: 0.6, m: 1 }, { f: 1.1, y: 1.5, r: 0.4, m: 2 }] },
  raider: { name: 'Inntrenger', hp: 75, speed: 3.3, dmg: 7, cd: 0.9, reach: 13, r: 0.5, aggro: 13, scrap: 5, xp: 9, ranged: true, height: 2,
    parts: [{ f: 0, y: 0.8, r: 0.5, m: 1 }, { f: 0, y: 1.6, r: 0.4, m: 2 }] },
  trike: { name: 'Triceratops', hp: 460, speed: 2.4, dmg: 55, cd: 1.6, reach: 2.2, r: 1.4, aggro: 0, scrap: 15, xp: 28, height: 3.2,
    parts: [{ f: -0.6, y: 1.6, r: 1.2, m: 1.25 }, { f: 1.6, y: 1.6, r: 1, m: 0.5 }] },
  trex: { name: 'T-rex', hp: 1900, speed: 3, dmg: 95, cd: 1.7, reach: 3, r: 1.8, aggro: 11, scrap: 90, xp: 150, boss: true, height: 5.4,
    parts: [{ f: 0, y: 2.6, r: 1.5, m: 1 }, { f: 2.9, y: 4.2, r: 1, m: 1.75 }] },
};

export interface Group { type: EnemyType; n: number; lane: number; at: number; gap: number }
const g = (type: EnemyType, n: number, lane: number, at: number, gap: number): Group => ({ type, n, lane, at, gap });
/** Retninger: 0 = nord, 1 = øst, 2 = vest */
export const LANE_NAMES = ['nord', 'øst', 'vest'];
export const WAVES: Group[][] = [
  [g('raptor', 8, 0, 0, 2)],
  [g('raptor', 12, 0, 0, 1.6), g('raider', 5, 0, 10, 2.5)],
  [g('raptor', 14, 1, 0, 1.4), g('raider', 8, 0, 6, 2.2)],
  [g('trike', 3, 0, 0, 9), g('raptor', 18, 1, 4, 1.2), g('raider', 5, 1, 14, 2)],
  [g('raptor', 16, 0, 0, 1.3), g('trex', 1, 0, 12, 1), g('raider', 9, 1, 6, 2), g('trike', 2, 1, 16, 8)],
  [g('raptor', 24, 2, 0, 1), g('trike', 5, 1, 3, 6), g('raider', 10, 0, 8, 2)],
  [g('raider', 22, 2, 0, 1.3), g('raptor', 28, 0, 5, 0.9), g('trike', 3, 0, 14, 7)],
  [g('trike', 9, 0, 0, 4), g('raptor', 28, 1, 4, 0.9), g('raider', 14, 2, 8, 1.7)],
  [g('raptor', 45, 2, 0, 0.7), g('raider', 18, 1, 4, 1.4), g('trike', 8, 0, 6, 4.5), g('trex', 1, 1, 24, 1)],
  [g('trike', 9, 1, 0, 4), g('trex', 2, 0, 6, 16), g('raptor', 45, 0, 8, 0.8), g('raider', 20, 2, 8, 1.5), g('trex', 1, 2, 26, 1)],
];
export const WAVE_HP_GROWTH = 0.1;

export const PLAYER_HP = 100;
export const WALK = 5.6;
export const SPRINT = 8.6;
export const HEAVY = 3.7; // med tårnvåpen
export const JUMP = 6.5;
export const GRAVITY = 18;
export const PLAYER_R = 0.45;
export const RESPAWN = 6;
export const REACH = 3.4;

export type PerkKey = 'dmg' | 'hp' | 'tdmg' | 'trange' | 'scrap' | 'carry' | 'ammo' | 'repair';
export const PERKS: Record<PerkKey, { name: string; text: string }> = {
  dmg: { name: 'Skarpskytter', text: '+20 % skade med egne våpen' },
  hp: { name: 'Hardhudet', text: '+30 liv' },
  tdmg: { name: 'Bedre mekanikk', text: '+12 % skade fra tårn' },
  trange: { name: 'Lengre løp', text: '+10 % rekkevidde på tårn' },
  scrap: { name: 'Skraphandler', text: '+15 % skrap fra fiender' },
  carry: { name: 'Sterk rygg', text: '20 % raskere med tårnvåpen' },
  ammo: { name: 'Ekstra magasiner', text: '+30 % ammunisjon i tårnvåpen' },
  repair: { name: 'Mekaniker', text: 'Reparerer 40 % raskere' },
};
export const PERK_MAX = 4;
export const xpNeeded = (level: number) => 70 + 60 * (level - 1);
export const waveBonus = (n: number) => 50 + 10 * n;
