import type { WeaponDef } from './arsenal.ts';
/** Alle tall som styrer spillbalansen. Ingen logikk her. */
export const CELL = 2; // meter per rute
export const HALF = 30; // kartet er 60 x 60 ruter
export const BUILD_RADIUS = 13; // ruter fra kjernen
export const START_SCRAP = 260;
export const CORE_HP = 1000;

export type GunType = 'mg' | 'cannon' | 'flame' | 'ice' | 'volt';
export type WallType = 'wall' | 'spikewall' | 'stonewall' | 'fence';
export type TrapType = 'spikes' | 'tar' | 'mine';
export type SupportType = 'med' | 'scrapper' | 'banner' | 'light' | 'catapult';
export type StructType = WallType | 'gate' | TrapType | SupportType | GunType;
export type EnemyType = 'raptor' | 'raider' | 'trike' | 'trex' | 'ptero' | 'digger' | 'stego' | 'apato' | 'spitter' | 'alpha' | 'gold' | 'king';

export interface StructDef {
  name: string; info: string; cost: number; hp: number;
  dmg?: number; rate?: number; range?: number; splash?: number; limit?: number;
}
export const STRUCTS: Record<StructType, StructDef> = {
  wall: { name: 'Mur', info: 'Stopper fiender', cost: 15, hp: 320 },
  gate: { name: 'Port', info: 'Åpnes og lukkes', cost: 25, hp: 260 },
  mg: { name: 'Maskingevær', info: 'Rask, mot små fiender', cost: 80, hp: 220, dmg: 4.5, rate: 6, range: 18 },
  cannon: { name: 'Kanon', info: 'Tung, treffer flere', cost: 140, hp: 260, dmg: 42, rate: 0.65, range: 25, splash: 3.5 },
  flame: { name: 'Flammekaster', info: 'Kort hold, svir lenge', cost: 110, hp: 240, dmg: 3, rate: 10, range: 8.5 },
  spikewall: { name: 'Piggmur', info: 'Skader dem som biter', cost: 24, hp: 340, dmg: 18 },
  stonewall: { name: 'Steinmur', info: 'Tåler tre ganger så mye', cost: 42, hp: 960 },
  fence: { name: 'Strømgjerde', info: 'Gir støt og bremser', cost: 48, hp: 380, dmg: 12, rate: 1.1, range: 2.4 },
  spikes: { name: 'Piggfelle', info: 'Stikker dem som går over', cost: 20, hp: 240, dmg: 15, rate: 1.6 },
  tar: { name: 'Tjæregrop', info: 'Bremser, og kan brenne', cost: 22, hp: 300, dmg: 22 },
  mine: { name: 'Mine', info: 'Ett smell i hver bølge', cost: 35, hp: 120, dmg: 190, splash: 4.5 },
  ice: { name: 'Frosttårn', info: 'Bremser alle den treffer', cost: 120, hp: 240, dmg: 2, rate: 6, range: 11 },
  volt: { name: 'Lyntårn', info: 'Lyn som hopper videre', cost: 170, hp: 250, dmg: 34, rate: 1.1, range: 16 },
  med: { name: 'Feltstasjon', info: 'Gir liv og reparerer', cost: 110, hp: 260, dmg: 9, range: 7 },
  scrapper: { name: 'Skrapverk', info: 'Gir skrap etter hver bølge', cost: 130, hp: 300, dmg: 22, limit: 3 },
  banner: { name: 'Kampflagg', info: 'Tårnene rundt slår hardere', cost: 120, hp: 240, range: 8 },
  light: { name: 'Lyskaster', info: 'Lyser om natten, og avslører', cost: 90, hp: 220, range: 13, limit: 6 },
  catapult: { name: 'Katapult', info: 'Kaster stein på flokker langt unna', cost: 190, hp: 300, dmg: 95, rate: 0.24, range: 38, splash: 4.2, limit: 4 },
};
/** De fem første har man fra start. Resten låses opp i treet. */
export const BUILD_ORDER: StructType[] = ['wall', 'gate', 'mg', 'cannon', 'flame', 'spikewall', 'stonewall', 'fence', 'spikes', 'tar', 'mine', 'ice', 'volt', 'med', 'scrapper', 'banner', 'light', 'catapult'];
export const isGun = (t: string): t is GunType => t === 'mg' || t === 'cannon' || t === 'flame' || t === 'ice' || t === 'volt';
export const isWall = (t: string): t is WallType => t === 'wall' || t === 'spikewall' || t === 'stonewall' || t === 'fence';
export const isBarrier = (t: string) => t === 'gate' || isWall(t);
export const isTrap = (t: string): t is TrapType => t === 'spikes' || t === 'tar' || t === 'mine';
export const isSupport = (t: string): t is SupportType => t === 'med' || t === 'scrapper' || t === 'banner' || t === 'light' || t === 'catapult';
/** Kampflagg: tillegg i skade per nivå. */
export const bannerBonus = (lvl: number) => 0.1 + 0.04 * lvl;

export const MAX_LEVEL = 5;
export const UPGRADE_COST = [0, 0.7, 1.1, 1.6, 2.3]; // andel av grunnprisen
export const LEVEL_DMG = [1, 1.4, 1.9, 2.5, 3];
export const LEVEL_HP = [1, 1.5, 2.1, 2.9, 4];
export const LEVEL_RANGE = [1, 1.04, 1.08, 1.12, 1.18];
/** Nivå 5: flere skudd om gangen. De ekstra skuddene gjør litt mindre skade. */
export const VOLLEY = 3, VOLLEY_TECH = 5, VOLLEY_DMG = 0.6;
export const SELL_SHARE = 0.6;
export const REPAIR_RATE = 70; // liv per sekund
export const REPAIR_HP_PER_SCRAP = 14;
export const REARM_TIME = 2; // sekunder før et tårn skyter etter at våpenet er satt tilbake

/** Tårnvåpen når spilleren holder dem selv. */
export const WEAPONS: Record<GunType, WeaponDef> = {
  mg: { name: 'Tårn-maskingevær', info: '', kind: 'hit', dmg: 14, rate: 12, range: 60, ammo: 200, sound: 'mg' },
  cannon: { name: 'Tårnkanon', info: '', kind: 'shell', dmg: 120, rate: 1.3, range: 50, ammo: 14, splash: 4, sound: 'cannon' },
  flame: { name: 'Tårn-flammekaster', info: '', kind: 'cone', dmg: 9, rate: 15, range: 11, ammo: 180, burn: true, sound: 'flame' },
  ice: { name: 'Tårn-frostkaster', info: '', kind: 'cone', dmg: 7, rate: 12, range: 14, ammo: 180, slow: 2.5, sound: 'frost' },
  volt: { name: 'Tårn-lynkaster', info: '', kind: 'hit', dmg: 70, rate: 3, range: 40, ammo: 60, chain: 4, sound: 'zap' },
};

/** Bein til smia fra hver fiende. */
export const BONES: Record<EnemyType, number> = { raptor: 1, raider: 1, trike: 4, trex: 25, ptero: 1, digger: 2, stego: 5, apato: 30, spitter: 2, alpha: 5, gold: 0, king: 60 };
/** Bein fra alle bølgene før denne. Gis til baser som ble lagret før smia fantes. */
export const bonesBefore = (wave: number) => WAVES.slice(0, wave).flat().reduce((n, g) => n + g.n * BONES[g.type], 0);

/** Treffkule: f = fremover, y = høyde, r = radius, m = skadefaktor */
export interface Part { f: number; y: number; r: number; m: number }
export interface EnemyDef {
  name: string; hp: number; speed: number; dmg: number; cd: number; reach: number; r: number;
  aggro: number; scrap: number; xp: number; ranged?: boolean; boss?: boolean; fly?: number; dig?: boolean; armor?: boolean; stomp?: number; spit?: boolean; hint?: string; height: number; parts: Part[];
}
export const ENEMIES: Record<EnemyType, EnemyDef> = {
  raptor: { name: 'Raptor', hp: 48, speed: 5.4, dmg: 8, cd: 1, reach: 1.3, r: 0.7, aggro: 9, scrap: 3, xp: 6, height: 2,
    parts: [{ f: 0, y: 1, r: 0.6, m: 1 }, { f: 1.1, y: 1.5, r: 0.4, m: 2 }] },
  raider: { name: 'Inntrenger', hp: 75, speed: 3.3, dmg: 7, cd: 0.9, reach: 13, r: 0.5, aggro: 13, scrap: 5, xp: 9, ranged: true, height: 2,
    parts: [{ f: 0, y: 0.8, r: 0.5, m: 1 }, { f: 0, y: 1.6, r: 0.4, m: 2 }] },
  trike: { name: 'Triceratops', hp: 460, speed: 2.4, dmg: 55, cd: 1.6, reach: 2.2, r: 1.4, aggro: 0, scrap: 15, xp: 28, height: 3.2,
    parts: [{ f: -0.6, y: 1.6, r: 1.2, m: 1.25 }, { f: 1.6, y: 1.6, r: 1, m: 0.5 }] },
  trex: { name: 'T-rex', hp: 1900, speed: 3, dmg: 95, cd: 1.7, reach: 3, r: 1.8, aggro: 11, scrap: 90, xp: 150, boss: true, height: 5.4,
    parts: [{ f: 0, y: 2.6, r: 1.5, m: 1 }, { f: 2.9, y: 4.2, r: 1, m: 1.75 }] },
  ptero: { name: 'Flygeøgle', hp: 62, speed: 6.4, dmg: 12, cd: 1.5, reach: 1.6, r: 0.8, aggro: 0, scrap: 5, xp: 10, height: 1.2, fly: 4.2, hint: 'Flyr over murene. Kanoner treffer den ikke.',
    parts: [{ f: 0, y: 0, r: 0.75, m: 1 }, { f: 0.9, y: 0.2, r: 0.4, m: 2 }] },
  digger: { name: 'Graver', hp: 130, speed: 3.6, dmg: 20, cd: 1.1, reach: 1.5, r: 0.8, aggro: 7, scrap: 7, xp: 13, height: 2.4, dig: true, hint: 'Graver seg under murene og kommer opp ved kjernen.',
    parts: [{ f: -0.3, y: 1.1, r: 0.75, m: 1 }, { f: 1.4, y: 1.9, r: 0.45, m: 2 }] },
  stego: { name: 'Stegosaurus', hp: 560, speed: 2.1, dmg: 45, cd: 1.7, reach: 2.2, r: 1.4, aggro: 0, scrap: 20, xp: 36, height: 3.4, armor: true, hint: 'Pansret. Små kuler gjør halv skade, tunge våpen og ild virker.',
    parts: [{ f: -0.5, y: 1.5, r: 1.3, m: 1 }, { f: 2, y: 1, r: 0.5, m: 2 }] },
  apato: { name: 'Langhals', hp: 2300, speed: 1.7, dmg: 95, cd: 2.6, reach: 3.4, r: 2, aggro: 0, scrap: 130, xp: 200, boss: true, height: 4.4, stomp: 3.5, hint: 'Kjempe som tramper på alt rundt seg.',
    parts: [{ f: 0, y: 2, r: 1.8, m: 1 }, { f: 3.6, y: 2.8, r: 0.9, m: 1 }, { f: 6, y: 3.4, r: 0.7, m: 1.75 }] },
  spitter: { name: 'Spytter', hp: 88, speed: 4.2, dmg: 17, cd: 3, reach: 15, r: 0.75, aggro: 17, scrap: 7, xp: 14, height: 2.2, ranged: true, spit: true, hint: 'Spytter syre i en bue. Rull unna ringen på bakken.',
    parts: [{ f: 0, y: 1.1, r: 0.65, m: 1 }, { f: 1.2, y: 1.7, r: 0.42, m: 2 }] },
  alpha: { name: 'Flokkleder', hp: 300, speed: 4.9, dmg: 22, cd: 1.1, reach: 1.7, r: 0.98, aggro: 9, scrap: 18, xp: 30, height: 3, hint: 'Gjør flokken raskere og seigere. Ta den først.',
    parts: [{ f: 0, y: 1.5, r: 0.9, m: 1 }, { f: 1.65, y: 2.25, r: 0.58, m: 2 }] },
  gold: { name: 'Gyllen raptor', hp: 170, speed: 7.2, dmg: 0, cd: 9, reach: 0, r: 0.8, aggro: 0, scrap: 0, xp: 40, height: 2.2, hint: 'Sjelden! Fell den før den stikker av.',
    parts: [{ f: 0, y: 1.1, r: 0.7, m: 1 }, { f: 1.2, y: 1.65, r: 0.45, m: 2 }] },
  king: { name: 'Kongeøgla', hp: 4300, speed: 2.7, dmg: 120, cd: 1.7, reach: 3.8, r: 2.3, aggro: 12, scrap: 260, xp: 420, boss: true, height: 7, stomp: 4, hint: 'Tre faser. Kaller på flokken og spytter syre.',
    parts: [{ f: 0, y: 3.4, r: 2, m: 1 }, { f: 3.8, y: 5.5, r: 1.35, m: 1.75 }] },
};

export interface Group { type: EnemyType; n: number; lane: number; at: number; gap: number }
const g = (type: EnemyType, n: number, lane: number, at: number, gap: number): Group => ({ type, n, lane, at, gap });
/** Retninger: 0 = nord, 1 = øst, 2 = vest */
/** Gullkledde dyr: større, seigere og med mer bein. */
export const ELITE_HP = 2.6;
/** Første brett: 25 bølger. Sjefer kommer i bølge 10, 15, 20 og 25. */
export const WAVES: Group[][] = [
  [g('raptor', 4, 0, 0, 2.6), g('raider', 1, 0, 7, 1), g('ptero', 1, 0, 11, 1)],
  [g('raptor', 5, 0, 0, 2.2), g('digger', 2, 0, 5, 4), g('raider', 1, 0, 9, 1)],
  [g('raptor', 6, 0, 0, 2), g('raider', 2, 0, 4, 3), g('ptero', 2, 1, 9, 2.5)],
  [g('trike', 1, 1, 0, 1), g('raptor', 7, 1, 3, 1.9), g('raider', 2, 0, 9, 3)],
  [g('ptero', 5, 0, 0, 2.2), g('raptor', 6, 0, 3, 1.8), g('digger', 3, 1, 8, 3)],
  [g('stego', 1, 1, 0, 1), g('raptor', 9, 1, 3, 1.7), g('raider', 3, 0, 8, 2.6)],
  [g('trike', 2, 0, 0, 9), g('raptor', 9, 0, 4, 1.7), g('raider', 4, 1, 8, 2.5), g('ptero', 2, 1, 12, 2.5)],
  [g('raptor', 11, 2, 0, 1.6), g('digger', 4, 0, 5, 3.5), g('ptero', 4, 2, 10, 2.2), g('spitter', 2, 2, 8, 4)],
  [g('trike', 3, 1, 0, 8), g('raptor', 10, 1, 4, 1.5), g('ptero', 5, 0, 8, 2.4)],
  [g('raptor', 12, 0, 0, 1.5), g('trex', 1, 0, 12, 1)],
  [g('raptor', 13, 2, 0, 1.4), g('alpha', 1, 2, 5, 1), g('stego', 2, 1, 4, 9), g('raider', 5, 1, 8, 2.4)],
  [g('trike', 3, 1, 0, 8), g('raptor', 14, 0, 5, 1.4), g('digger', 5, 2, 8, 3)],
  [g('raider', 6, 2, 0, 2.4), g('spitter', 4, 2, 4, 3.5), g('raptor', 14, 0, 5, 1.3), g('ptero', 8, 1, 8, 1.8)],
  [g('stego', 4, 0, 0, 7), g('raptor', 17, 1, 4, 1.2), g('raider', 5, 2, 8, 2.2)],
  [g('raptor', 20, 0, 0, 1.2), g('trex', 1, 1, 10, 1), g('raider', 8, 1, 6, 2)],
  [g('raptor', 20, 2, 0, 1.1), g('alpha', 2, 2, 5, 9), g('trike', 4, 0, 6, 6), g('digger', 7, 1, 10, 2.5)],
  [g('raider', 8, 2, 0, 2.2), g('spitter', 5, 2, 3, 3.5), g('stego', 4, 1, 4, 6), g('ptero', 12, 0, 8, 1.6)],
  [g('trike', 6, 0, 0, 5), g('raptor', 22, 1, 4, 1.1), g('digger', 8, 2, 8, 2.4)],
  [g('raptor', 32, 2, 0, 0.9), g('alpha', 2, 2, 6, 12), g('raider', 7, 1, 4, 2.2), g('spitter', 4, 1, 8, 4), g('stego', 4, 0, 6, 5.5)],
  [g('raptor', 24, 0, 0, 1), g('apato', 1, 0, 8, 1), g('ptero', 10, 2, 10, 1.8), g('raider', 9, 1, 6, 1.9)],
  [g('trike', 8, 1, 0, 4.5), g('raptor', 26, 0, 4, 1), g('digger', 10, 2, 8, 2)],
  [g('raider', 13, 2, 0, 1.8), g('spitter', 7, 2, 4, 3), g('raptor', 22, 1, 5, 1.1), g('alpha', 1, 1, 9, 1), g('stego', 6, 0, 8, 5)],
  [g('raptor', 33, 0, 0, 0.9), g('alpha', 2, 0, 5, 12), g('trike', 6, 2, 5, 5), g('ptero', 20, 1, 8, 1.2)],
  [g('stego', 6, 0, 0, 5), g('raptor', 34, 2, 4, 0.9), g('raider', 8, 1, 6, 2), g('spitter', 5, 1, 9, 3), g('digger', 8, 0, 14, 2), g('trex', 1, 1, 24, 1)],
  [g('trike', 5, 1, 0, 7), g('trex', 1, 0, 6, 1), g('raptor', 22, 0, 8, 1.8), g('raider', 8, 2, 8, 2.8), g('ptero', 5, 1, 14, 3), g('trex', 1, 2, 30, 1), g('apato', 1, 0, 60, 1)],
];
/** Rolig start, brattere mot slutten når tårn og våpen er blitt sterke. */
export const waveHp = (wave: number, late = 0.0115) => 1 + 0.03 * wave + late * wave * wave;

export const PLAYER_HP = 100;
export const WALK = 5.6;
export const SPRINT = 8.6;
export const HEAVY = 4.2; // med tårnvåpen
export const HEAVY_SPRINT = 7;
export const JUMP = 6.5;
export const GRAVITY = 18;
export const PLAYER_R = 0.45;
export const RESPAWN = 6;
export const REACH = 3.4;

/** Hvert nivå gjør figuren litt sterkere av seg selv, og gir ett teknologipoeng og én ferdighet. */
export const LEVEL_UP_HP = 4;
export const LEVEL_UP_DMG = 0.02;
export type PerkKey = 'dmg' | 'hp' | 'speed' | 'crit' | 'carry' | 'ammo' | 'repair' | 'regen';
export const PERKS: Record<PerkKey, { name: string; text: string }> = {
  dmg: { name: 'Skarpskytter', text: '+12 % skade med våpen du holder' },
  hp: { name: 'Hardhudet', text: '+25 liv' },
  speed: { name: 'Lett på foten', text: '+7 % fart' },
  crit: { name: 'Hodejeger', text: '+25 % skade på svake punkter' },
  carry: { name: 'Sterk rygg', text: '20 % raskere med tårnvåpen' },
  ammo: { name: 'Ekstra belter', text: '+30 % ammunisjon i tårnvåpen' },
  repair: { name: 'Mekaniker', text: 'Reparerer 40 % raskere' },
  regen: { name: 'Seiglivet', text: 'Livet fylles 40 % raskere' },
};
export const PERK_MAX = 4;
export type Difficulty = 'lett' | 'normal' | 'vanskelig';
export const DIFFICULTY: Record<Difficulty, { name: string; text: string; hp: number; dmg: number; scrap: number; late: number }> = {
  lett: { name: 'Lett', text: 'Rolig start, tøft mot slutten', hp: 1.05, dmg: 1, scrap: 1, late: 0.016 },
  normal: { name: 'Normal', text: 'Seigere fiender, du må selv være med og skyte', hp: 1.65, dmg: 1.4, scrap: 0.88, late: 0.0195 },
  vanskelig: { name: 'Vanskelig', text: 'Svært seige fiender som slår hardt, og mindre skrap', hp: 2.1, dmg: 1.7, scrap: 0.78, late: 0.022 },
};
export const xpNeeded = (level: number) => 45 + 28 * (level - 1) + 9 * Math.max(0, level - 20) ** 2;
/** Skrap du får med deg når du prøver en tapt bølge på nytt. */
export const retryBonus = (wave: number) => 60 + 15 * wave;
export const waveBonus = (n: number) => 70 + 10 * n;
