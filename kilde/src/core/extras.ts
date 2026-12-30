/** Tall og tekst for alt som kom i versjon 0.6: kasting, evner, dyret ditt, oppdrag, handelsmann, prestasjoner og dinobok. */
import type { EnemyType, GunType } from './balance.ts';

export type ThrowId = 'frag' | 'molotov' | 'flare';
export const THROWS: Record<ThrowId, { name: string; text: string }> = {
  frag: { name: 'Håndgranat', text: 'Stort smell' }, molotov: { name: 'Molotov', text: 'Brenner på bakken, og tenner tjære' }, flare: { name: 'Nødbluss', text: 'Lyser opp natten og lokker små dyr' },
};
export const THROW_ORDER: ThrowId[] = ['frag', 'molotov', 'flare'];
export const THROW_MAX = 2;
export const FRAG = { dmg: 95, splash: 4.6 }, MOLOTOV = { dmg: 20, r: 3, time: 6 }, FLARE = { r: 10, time: 14 };
/** Kasting, slag, evner og dyret ditt følger nivået ditt, så de er nyttige hele veien. */
export const power = (level: number) => 1 + 0.13 * Math.min(40, level - 1);

export const ROLL = { time: 0.45, safe: 0.36, speed: 12.5, wait: 1.1 };
export const MELEE = { dmg: 42, range: 2.7, wide: 0.95, wait: 0.55 };

export type AbilityId = 'cry' | 'strike' | 'shield';
export const ABILITIES: Record<AbilityId, { name: string; text: string; level: number; wait: number }> = {
  cry: { name: 'Krigsrop', text: 'Tårnene skyter 40 % raskere i 8 sekunder', level: 3, wait: 45 },
  strike: { name: 'Luftangrep', text: 'Bomber der du sikter', level: 6, wait: 60 },
  shield: { name: 'Skjold', text: 'En kuppel som stopper det meste av skaden i 7 sekunder', level: 9, wait: 50 },
};
export const ABILITY_ORDER: AbilityId[] = ['cry', 'strike', 'shield'];
export const CRY = { time: 8, rate: 1.4 }, STRIKE = { dmg: 85, r: 4.2, n: 8 }, SHIELD = { time: 7, r: 5.5, keep: 0.2 };

/** Dyret klekkes når du har slått så mange bølger. */
export const PET_AT = 5, PET = { hp: 110, dmg: 15, wait: 0.75, speed: 8.2, back: 20 };

/** To veier videre for hvert tårn på nivå 5. */
export interface Spec { name: string; text: string; dmg?: number; rate?: number; range?: number; splash?: number }
export const SPECS: Record<GunType, [Spec, Spec]> = {
  mg: [{ name: 'Snikskytter', text: 'Når mye lenger og slår hardt, men skyter saktere', dmg: 2.3, rate: 0.5, range: 1.35 }, { name: 'Kulestorm', text: 'Skyter 50 % raskere', rate: 1.5 }],
  cannon: [{ name: 'Napalm', text: 'Bakken brenner der kulen treffer' }, { name: 'Knuser', text: '70 % mer skade på ett sted', dmg: 1.7, splash: 0.75 }],
  flame: [{ name: 'Blå flamme', text: '60 % mer skade', dmg: 1.6 }, { name: 'Ildspyd', text: 'Når 55 % lenger', range: 1.55 }],
  ice: [{ name: 'Dypfrys', text: 'Små fiender fryser helt fast en stund' }, { name: 'Snøstorm', text: 'Treffer hele veien rundt tårnet, og 20 % lenger', range: 1.2 }],
  volt: [{ name: 'Tordenvær', text: 'Lynet hopper til tre fiender til' }, { name: 'Overlast', text: '60 % mer skade, og små fiender mister pusten', dmg: 1.6 }],
};
export const SPEC_COST = 1.5; // ganger prisen på tårnet

export type Sky = 'dag' | 'natt' | 'uvær';
/** Hvilket vær det er i en bølge (1 er den første). Alltid likt, så man kan planlegge. */
export const skyFor = (stage: number, n: number): Sky => (n >= 3 && (n + stage) % 5 === 3 ? 'natt' : n >= 5 && (n + stage) % 7 === 5 ? 'uvær' : 'dag');
export const NIGHT_RANGE = 0.75, STORM_BURN = 0.5, STORM_VOLT = 1.3;

export type QuestId = 'weak' | 'alive' | 'core' | 'throw' | 'melee' | 'heavy' | 'own' | 'combo';
export const QUESTS: Record<QuestId, { text: (n: number) => string; need: (wave: number) => number; from: number }> = {
  weak: { text: n => `Treff svake punkter ${n} ganger`, need: w => 8 + w, from: 1 },
  own: { text: n => `Fell ${n} fiender selv`, need: w => 4 + Math.floor(w * 0.7), from: 1 },
  alive: { text: () => 'Klar hele bølgen uten å gå ned', need: () => 1, from: 2 },
  core: { text: () => 'Ikke la noen skade kjernen', need: () => 1, from: 2 },
  throw: { text: n => `Fell ${n} fiender med noe du kaster`, need: () => 2, from: 2 },
  melee: { text: n => `Fell ${n} fiender med nærkamp`, need: () => 2, from: 3 },
  heavy: { text: n => `Fell ${n} fiender med et tårnvåpen i hendene`, need: w => 3 + Math.floor(w / 4), from: 3 },
  combo: { text: n => `Få feller og tårn til å virke sammen ${n} ganger`, need: () => 3, from: 8 },
};
export const questPay = (wave: number) => ({ scrap: 40 + 7 * wave, bones: 4 + Math.floor(wave / 3) });

/** Handelsmannen kommer etter hver tredje bølge. */
export type OfferId = 'scrap' | 'bones' | 'tp' | 'crate' | 'core' | 'feed' | 'xp' | 'ammo' | 'oil' | 'tonic' | 'horn' | 'bait' | 'planks';
export const OFFERS: Record<OfferId, { name: string; text: string; cur: 'skrap' | 'bein'; cost: (wave: number) => number }> = {
  scrap: { name: 'Sekk med skrap', text: 'Mye skrap for bein', cur: 'bein', cost: w => 12 + w },
  bones: { name: 'Kasse med bein', text: '25 bein til smia', cur: 'skrap', cost: w => 90 + 12 * w },
  tp: { name: 'Gammel tegning', text: 'Ett teknologipoeng', cur: 'skrap', cost: w => 160 + 22 * w },
  crate: { name: 'Granatkasse', text: 'Tre ekstra av alt du kan kaste', cur: 'skrap', cost: w => 50 + 5 * w },
  core: { name: 'Krystallpleie', text: 'Kjernen får fullt liv, og 150 ekstra i neste bølge', cur: 'skrap', cost: w => 60 + 7 * w },
  feed: { name: 'Godbiter', text: 'Dyret ditt slår dobbelt så hardt i neste bølge', cur: 'bein', cost: w => 6 + Math.floor(w / 2) },
  xp: { name: 'Krigshistorier', text: 'Erfaring til figuren din', cur: 'skrap', cost: w => 80 + 10 * w },
  ammo: { name: 'Ammunisjonskasse', text: 'Tårn og feller gjør 20 % mer skade i neste bølge', cur: 'skrap', cost: w => 80 + 9 * w },
  oil: { name: 'Våpenolje', text: 'Du gjør 25 % mer skade i neste bølge', cur: 'skrap', cost: w => 50 + 6 * w },
  tonic: { name: 'Styrkedrikk', text: 'Du har 60 mer liv i neste bølge', cur: 'bein', cost: w => 6 + Math.floor(w / 2) },
  horn: { name: 'Stridshorn', text: 'Evnene dine lader dobbelt så fort i neste bølge', cur: 'skrap', cost: w => 40 + 5 * w },
  bait: { name: 'Gyllent lokkemiddel', text: 'En gyllen dinosaur kommer i neste bølge', cur: 'bein', cost: w => 8 + Math.floor(w / 2) },
  planks: { name: 'Planker og spiker', text: 'Alt du har bygd, blir helt med en gang', cur: 'skrap', cost: w => 40 + 6 * w },
};
/** Disse virker i neste bølge, for hele basen. */
export const BOONS: OfferId[] = ['ammo', 'oil', 'tonic', 'horn', 'bait'];
export const OFFER_COUNT = 6;
export const TRADER_EVERY = 3;
export const sackOf = (wave: number) => 200 + 26 * wave;

export interface Stats { kills: Partial<Record<EnemyType, number>>; weak: number; thrown: number; melee: number; heavy: number; dodge: number; combo: number; gold: number; boss: number; quests: number; clean: number; endless: number; trades: number; night: number }
export const noStats = (): Stats => ({ kills: {}, weak: 0, thrown: 0, melee: 0, heavy: 0, dodge: 0, combo: 0, gold: 0, boss: 0, quests: 0, clean: 0, endless: 0, trades: 0, night: 0 });
const total = (s: Stats) => Object.values(s.kills).reduce((a, b) => a + b, 0);
/** now gir hvor langt man er kommet, need er målet. Hver prestasjon gir bein. */
export const ACHIEVEMENTS: { id: string; name: string; text: string; need: number; now: (s: Stats, o: { level: number; best: number[]; parts: number }) => number }[] = [
  { id: 'k100', name: 'Første hundre', text: 'Fell 100 fiender', need: 100, now: total }, { id: 'k1000', name: 'Skrekken i dalen', text: 'Fell 1000 fiender', need: 1000, now: total }, { id: 'k5000', name: 'Utryddelsen', text: 'Fell 5000 fiender', need: 5000, now: total },
  { id: 'weak', name: 'Rett i blinken', text: '300 treff på svake punkter', need: 300, now: s => s.weak }, { id: 'boss', name: 'Storviltjeger', text: 'Fell 10 sjefer', need: 10, now: s => s.boss }, { id: 'king', name: 'Kongen er død', text: 'Fell Kongeøgla', need: 1, now: s => s.kills.king ?? 0 },
  { id: 'gold', name: 'Gullfeber', text: 'Fell 5 gyldne dinosaurer', need: 5, now: s => s.gold }, { id: 'throw', name: 'God arm', text: 'Fell 50 fiender med noe du kaster', need: 50, now: s => s.thrown }, { id: 'melee', name: 'Uten kuler', text: 'Fell 40 fiender i nærkamp', need: 40, now: s => s.melee },
  { id: 'heavy', name: 'Tung bagasje', text: 'Fell 150 fiender med tårnvåpen i hendene', need: 150, now: s => s.heavy }, { id: 'dodge', name: 'Glatt som en ål', text: 'Rull unna 20 angrep', need: 20, now: s => s.dodge }, { id: 'combo', name: 'Felleingeniør', text: '100 samvirker mellom feller, ild, frost og lyn', need: 100, now: s => s.combo },
  { id: 'clean', name: 'Ingen kom frem', text: 'Klar 20 bølger uten skade på kjernen', need: 20, now: s => s.clean }, { id: 'night', name: 'Nattevakt', text: 'Klar 10 nattbølger', need: 10, now: s => s.night }, { id: 'quest', name: 'Pliktoppfyllende', text: 'Fullfør 15 oppdrag', need: 15, now: s => s.quests },
  { id: 'trade', name: 'Stamkunde', text: 'Handle 10 ganger med handelsmannen', need: 10, now: s => s.trades }, { id: 'lvl20', name: 'Erfaren', text: 'Nå nivå 20', need: 20, now: (_, o) => o.level }, { id: 'stage', name: 'Dalen er trygg', text: 'Klar alle 25 bølger på et brett', need: 25, now: (_, o) => Math.max(...o.best.slice(0, 10)) },
  { id: 'all', name: 'Verdensmester', text: 'Klar alle bølgene på 5 brett', need: 5, now: (_, o) => o.best.slice(0, 10).filter(n => n >= 25).length }, { id: 'portal', name: 'Portalvokter', text: 'Finn 8 portaldeler', need: 8, now: (_, o) => o.parts }, { id: 'endless', name: 'Uten ende', text: 'Klar bølge 35 i endeløs modus', need: 35, now: s => s.endless },
];
export const ACH_BONES = 12;

/** Dinoboken: teksten kommer etter første fall, tallene etter ti, og femti gir mer skade mot arten. */
export const BOOK: Record<EnemyType, string> = {
  raptor: 'Jakter i flokk og løper rett mot nærmeste vei inn. Hodet er det svake punktet.', raider: 'Mennesker som vil ha krystallen din. Skyter på deg og tårnene fra avstand.', trike: 'Tykt hode som stopper kuler. Skyt den i siden eller bakfra.',
  trex: 'Sjef. Går for deg hvis du kommer nær, og biter hardt. Sikt på hodet.', ptero: 'Flyr over murene og lander på tårnene. Kanoner treffer den ikke uten luftgranater.', digger: 'Graver seg under alt du har bygd. Ha et tårn inne ved kjernen.',
  stego: 'Pansret rygg. Små kuler gjør halv skade, men ild, frost, feller og tunge våpen biter.', apato: 'Sjef. Tramper på alt som står rundt den. Hold den unna murene.', spitter: 'Holder avstand og spytter syre i en bue. Se etter den grønne ringen og rull unna.',
  alpha: 'Fører flokken. Dyr i nærheten løper fortere og tåler mer. Faller den, mister flokken motet.', gold: 'Sjelden og redd. Stikker av etter en halv minutt, men gir mye skrap og bein.', king: 'Den største av dem alle. Kaller på flokken, spytter syre og blir rasende når den er såret.',
};
export const BOOK_NUMBERS = 10, BOOK_BONUS = 50, BOOK_DMG = 1.05;
