import type { StructType } from './balance.ts';
/** Våpnene spilleren kan låse opp, og teknologitreet. Bare tall og tekst, ingen logikk. */
export type Kind = 'hit' | 'shell' | 'cone';
export interface WeaponDef {
  name: string; info: string; kind: Kind; dmg: number; rate: number; range: number;
  clip?: number; reload?: number; ammo?: number; // clip = eget våpen, ammo = våpen fra tårn
  pellets?: number; spread?: number; pierce?: number; splash?: number; burn?: boolean; slow?: number; chain?: number;
  zoom?: number; speed?: number; crit?: number; sound: string;
}
export const GUNS = {
  rifle: { name: 'Gevær', info: 'Pålitelig på alle avstander', kind: 'hit', dmg: 17, rate: 5.5, range: 60, clip: 24, reload: 1.3, sound: 'rifle' },
  smg: { name: 'Maskinpistol', info: 'Svært rask, best på kort hold', kind: 'hit', dmg: 11, rate: 13, range: 40, clip: 40, reload: 1.2, spread: 0.022, sound: 'smg' },
  assault: { name: 'Stormrifle', info: 'Rask og presis', kind: 'hit', dmg: 21, rate: 8, range: 60, clip: 32, reload: 1.4, spread: 0.006, sound: 'rifle' },
  lmg: { name: 'Lett maskingevær', info: 'Hundre skudd før du må lade', kind: 'hit', dmg: 20, rate: 10, range: 60, clip: 100, reload: 2.8, spread: 0.014, sound: 'mg' },
  minigun: { name: 'Minigun', info: 'En vegg av bly', kind: 'hit', dmg: 18, rate: 19, range: 55, clip: 220, reload: 3.6, spread: 0.022, sound: 'mg' },
  shotgun: { name: 'Hagle', info: 'Åtte hagl i hvert skudd', kind: 'hit', dmg: 13, rate: 1.4, range: 26, clip: 6, reload: 1.6, pellets: 8, spread: 0.06, sound: 'shotgun' },
  autoshotgun: { name: 'Automathagle', info: 'Hagle som ikke stopper', kind: 'hit', dmg: 11, rate: 3, range: 26, clip: 14, reload: 2, pellets: 8, spread: 0.065, sound: 'shotgun' },
  dragon: { name: 'Dragehagle', info: 'Haglene setter fyr på fiendene', kind: 'hit', dmg: 17, rate: 2.3, range: 26, clip: 10, reload: 2, pellets: 9, spread: 0.07, burn: true, sound: 'shotgun' },
  revolver: { name: 'Revolver', info: 'Seks harde skudd', kind: 'hit', dmg: 52, rate: 2.4, range: 50, clip: 6, reload: 1.1, sound: 'heavy' },
  hunter: { name: 'Jaktrifle', info: 'Lang rekkevidde og godt sikte', kind: 'hit', dmg: 105, rate: 1.3, range: 80, clip: 6, reload: 1.5, zoom: 0.5, sound: 'heavy' },
  crossbow: { name: 'Armbrøst', info: 'Bolten går gjennom tre fiender', kind: 'hit', dmg: 170, rate: 1.4, range: 70, clip: 4, reload: 1.4, pierce: 3, zoom: 0.4, sound: 'bow' },
  sniper: { name: 'Skarpskytterrifle', info: 'Ett skudd, stort hull', kind: 'hit', dmg: 270, rate: 1.1, range: 90, clip: 5, reload: 1.7, pierce: 2, zoom: 0.62, sound: 'sniper' },
  railgun: { name: 'Railgun', info: 'Går gjennom alt på linjen', kind: 'hit', dmg: 560, rate: 0.9, range: 90, clip: 4, reload: 2, pierce: 99, zoom: 0.55, sound: 'rail' },
  grenade: { name: 'Granatkaster', info: 'Treffer flere samtidig', kind: 'shell', dmg: 105, rate: 1.4, range: 50, clip: 5, reload: 1.9, splash: 4, speed: 34, sound: 'thump' },
  rocket: { name: 'Rakettkaster', info: 'Stor eksplosjon', kind: 'shell', dmg: 270, rate: 0.9, range: 70, clip: 3, reload: 2.2, splash: 5.5, speed: 46, sound: 'cannon' },
  cluster: { name: 'Klyngekaster', info: 'Tre granater om gangen', kind: 'shell', dmg: 130, rate: 1.2, range: 50, clip: 5, reload: 2.2, splash: 4.5, pellets: 3, spread: 0.09, speed: 36, sound: 'thump' },
  laser: { name: 'Laserkarabin', info: 'Helt rett, nesten uten pause', kind: 'hit', dmg: 24, rate: 9, range: 70, clip: 60, reload: 1.3, sound: 'laser' },
  frost: { name: 'Frostkaster', info: 'Bremser alt den treffer', kind: 'cone', dmg: 11, rate: 11, range: 14, clip: 90, reload: 1.6, slow: 2.5, sound: 'frost' },
  tesla: { name: 'Lynkaster', info: 'Lynet hopper til fire fiender', kind: 'hit', dmg: 62, rate: 3.2, range: 40, clip: 24, reload: 1.6, chain: 4, sound: 'zap' },
  plasma: { name: 'Plasmakanon', info: 'Raske, eksploderende kuler', kind: 'shell', dmg: 125, rate: 3.2, range: 60, clip: 18, reload: 1.9, splash: 3.5, speed: 60, sound: 'plasma' },
  sun: { name: 'Solkanon', info: 'Skatten fra Himmeløya', kind: 'hit', dmg: 88, rate: 7, range: 80, clip: 80, reload: 1.6, pierce: 4, chain: 2, sound: 'rail' },
} satisfies Record<string, WeaponDef>;
export type GunId = keyof typeof GUNS;
export const gunDef = (id: GunId): WeaponDef => GUNS[id];

/** Familiene våpnene hører til. Brukes av treet og smia. */
export const FAMILY: Record<GunId, 'auto' | 'hagle' | 'presisjon' | 'eksplosiv' | 'energi'> = {
  rifle: 'auto', smg: 'auto', assault: 'auto', lmg: 'auto', minigun: 'auto', shotgun: 'hagle', autoshotgun: 'hagle', dragon: 'hagle',
  revolver: 'presisjon', hunter: 'presisjon', crossbow: 'presisjon', sniper: 'presisjon', railgun: 'presisjon',
  grenade: 'eksplosiv', rocket: 'eksplosiv', cluster: 'eksplosiv', laser: 'energi', frost: 'energi', tesla: 'energi', plasma: 'energi', sun: 'energi',
};
/** Én node i treet. needs: minst én av disse må være tatt. via: kolonnen streken bøyer av i. */
export interface Tech { id: string; group: string; name: string; text: string; cost: number; level: number; max: number; needs: string[]; x: number; y: number; via?: number; gun?: GunId; build?: StructType; icon: string }
/** Fargede felt i treet: navn, farge og hjørner i samme ruter som nodene. */
export const GROUPS: Record<string, { name: string; color: string; box: [number, number, number, number] }> = {
  hagle: { name: 'Hagler', color: '#d98a4a', box: [1.75, 0, 5, 1.3] }, auto: { name: 'Automatvåpen', color: '#d9b84a', box: [0.65, 1.95, 5, 3.25] },
  presisjon: { name: 'Presisjon', color: '#7fb0e8', box: [-0.45, 3.9, 5, 5.2] }, energi: { name: 'Energi', color: '#b58cf0', box: [0.65, 5.85, 5, 7.15] }, eksplosiv: { name: 'Eksplosiver', color: '#e8705a', box: [1.75, 7.8, 5, 9.1] },
  base: { name: 'Base', color: '#8fd08a', box: [5.65, 0, 8.35, 3.05] }, mur: { name: 'Murer', color: '#c2b28a', box: [8.8, 0.35, 12, 2.4] },
  tower: { name: 'Tårn', color: '#f0a63c', box: [8.15, 3.1, 12.35, 5.95] },
  eco: { name: 'Skrap og erfaring', color: '#e8d25a', box: [5.65, 5.4, 8.35, 8.55] }, felle: { name: 'Feller', color: '#e88a6a', box: [8.8, 6.45, 12, 9.1] }, stotte: { name: 'Støtte', color: '#7fe3c5', box: [5.65, 8.8, 8.35, 10.1] },
  spesial: { name: 'Støttetårn', color: '#8fc4f0', box: [12.75, 9.75, 15.05, 11.05] },
  mester: { name: 'Mesterskap', color: '#ffd76a', box: [8.8, 9.3, 12.6, 10.6] },
  mg: { name: 'Maskingevær', color: '#d9c08a', box: [12.75, 0, 15.05, 1.3] }, cannon: { name: 'Kanon', color: '#b8bcb4', box: [12.75, 1.95, 15.05, 3.25] }, flame: { name: 'Flammekaster', color: '#f08a4a', box: [12.75, 3.9, 15.05, 5.2] },
  ice: { name: 'Frosttårn', color: '#9fe0f5', box: [12.75, 5.85, 15.05, 7.15] }, volt: { name: 'Lyntårn', color: '#c9a8ff', box: [12.75, 7.8, 15.05, 9.1] },
};
const gunTech = (id: GunId, cost: number, level: number, x: number, y: number, needs: string[], via?: number): Tech => ({ id, group: FAMILY[id], name: gunDef(id).name, text: gunDef(id).info, cost, level, max: 1, needs, x, y, via, gun: id, icon: id });
const T = (id: string, group: string, icon: string, name: string, text: string, max: number, cost: number, level: number, x: number, y: number, needs: string[], via?: number): Tech => ({ id, group, icon, name, text, max, cost, level, x, y, needs, via });
const U = (id: StructType, group: string, name: string, text: string, cost: number, level: number, x: number, y: number, needs: string[], via?: number): Tech => ({ id, group, icon: id, name, text, max: 1, cost, level, x, y, needs, via, build: id });
/** Startnoden og geværet har man alltid. */
export const FREE = ['start', 'rifle'];
export const TECH: Tech[] = [
  T('start', '', 'camp', 'Leiren', 'Her begynner alt. Velg en gren og voks utover', 1, 0, 1, 7, 4.45, []),
  gunTech('rifle', 0, 1, 5.75, 4.45, ['start']),
  gunTech('shotgun', 1, 1, 4.5, 0.55, ['rifle'], 5.3), gunTech('autoshotgun', 2, 6, 3.4, 0.55, ['shotgun']), gunTech('dragon', 3, 11, 2.3, 0.55, ['autoshotgun', 'lmg']),
  gunTech('smg', 1, 1, 4.5, 2.5, ['rifle'], 5.3), gunTech('assault', 2, 4, 3.4, 2.5, ['smg']), gunTech('lmg', 2, 8, 2.3, 2.5, ['assault']), gunTech('minigun', 3, 13, 1.2, 2.5, ['lmg']),
  gunTech('revolver', 1, 1, 4.5, 4.45, ['rifle']), gunTech('hunter', 1, 3, 3.4, 4.45, ['revolver', 'assault']), gunTech('crossbow', 2, 6, 2.3, 4.45, ['hunter']), gunTech('sniper', 2, 10, 1.2, 4.45, ['crossbow']), gunTech('railgun', 4, 15, 0.1, 4.45, ['sniper']),
  gunTech('laser', 2, 5, 4.5, 6.4, ['rifle'], 5.3), gunTech('frost', 2, 7, 3.4, 6.4, ['laser']), gunTech('tesla', 3, 11, 2.3, 6.4, ['frost', 'crossbow']), gunTech('plasma', 4, 15, 1.2, 6.4, ['tesla']),
  gunTech('grenade', 2, 3, 4.5, 8.35, ['rifle'], 5.3), gunTech('rocket', 3, 8, 3.4, 8.35, ['grenade']), gunTech('cluster', 3, 13, 2.3, 8.35, ['rocket', 'tesla']),

  gunTech('sun', 0, 1, 0.1, 6.4, []),

  T('fort', 'base', 'wall', 'Tykkere vegger', '+15 % liv på murer og porter', 4, 1, 1, 7, 2.45, ['start']),
  T('autorep', 'base', 'wrench', 'Selvreparasjon', 'Alt du har bygd, reparerer seg sakte selv', 2, 2, 5, 6.2, 1.5, ['fort']),
  T('core', 'base', 'heart', 'Forsterket kjerne', '+200 liv på kjernen', 3, 1, 3, 7.8, 1.5, ['fort']),
  T('thorns', 'base', 'thorn', 'Tornete vegger', 'Murer og porter skader dem som biter', 3, 1, 7, 7, 0.6, ['autorep', 'core']),
  U('spikewall', 'mur', 'Piggmur', 'Ny mur som skader alle som angriper den', 1, 1, 9.3, 1.5, ['core', 'fort']),
  U('stonewall', 'mur', 'Steinmur', 'Ny mur med tre ganger så mye liv', 2, 4, 10.4, 1.5, ['spikewall']),
  U('fence', 'mur', 'Strømgjerde', 'Ny mur som gir støt og bremser alle i nærheten', 3, 8, 11.5, 1.5, ['stonewall']),

  T('tdmg', 'tower', 'dmg', 'Bedre ammunisjon', '+6 % skade fra alle tårn', 5, 1, 1, 8.6, 4.45, ['start']),
  T('trate', 'tower', 'speed', 'Smurte lagre', '+5 % skuddtakt på alle tårn', 3, 1, 3, 9.7, 3.75, ['tdmg']),
  T('trange', 'tower', 'range', 'Lengre løp', '+5 % rekkevidde på alle tårn', 3, 1, 2, 9.7, 5.15, ['tdmg']),
  T('tcheap', 'tower', 'tag', 'Verksted', 'Oppgraderinger koster 12 % mindre', 2, 1, 5, 10.8, 4.45, ['trate', 'trange']),
  T('tvolley', 'tower', 'star', 'Full salve', 'Tårn på nivå 5 skyter fem skudd om gangen, ikke tre', 1, 3, 10, 11.85, 4.45, ['tcheap']),
  T('mgspin', 'mg', 'speed', 'Raske belter', '+7 % skuddtakt på maskingevær', 3, 1, 3, 13.3, 0.55, ['trate'], 12.55), T('mgap', 'mg', 'pierce', 'Panserkuler', 'Maskingevær gjør full skade på pansrede dinosaurer', 1, 2, 6, 14.45, 0.55, ['mgspin']),
  T('cansplash', 'cannon', 'blast', 'Større smell', '+12 % større eksplosjoner fra kanoner', 3, 1, 3, 13.3, 2.5, ['trate'], 12.55), T('canair', 'cannon', 'wing', 'Luftgranater', 'Kanoner kan treffe flygeøgler', 1, 2, 7, 14.45, 2.5, ['cansplash']),
  T('flamelen', 'flame', 'range', 'Lengre flammer', '+12 % rekkevidde på flammekastere', 2, 1, 3, 13.3, 4.45, ['trate'], 12.55), T('flameburn', 'flame', 'flame', 'Seig brann', '+40 % skade fra brann', 3, 1, 5, 14.45, 4.45, ['flamelen']),
  U('ice', 'ice', 'Frosttårn', 'Nytt tårn som bremser alle den treffer', 2, 4, 13.3, 6.4, ['trange'], 12.55), T('icecold', 'ice', 'snow', 'Dyp kulde', 'Fiendene blir enda tregere, og lenger', 2, 1, 6, 14.45, 6.4, ['ice']),
  U('volt', 'volt', 'Lyntårn', 'Nytt tårn med lyn som hopper mellom fiender', 3, 8, 13.3, 8.35, ['trange'], 12.55), T('voltjump', 'volt', 'chain', 'Lengre hopp', 'Lynet hopper til én fiende til', 3, 1, 9, 14.45, 8.35, ['volt']),

  U('light', 'spesial', 'Lyskaster', 'Nytt bygg. Tårnene rundt ser like langt om natten, og fiender i lyset tar mer skade fra tårn', 1, 4, 13.3, 10.3, ['trange'], 12.55),
  U('catapult', 'spesial', 'Katapult', 'Nytt bygg som kaster stein på flokker langt unna', 3, 9, 14.45, 10.3, ['light']),

  T('mown', 'mester', 'dmg', 'Mesterskytter', '+3 % skade med alle våpen du holder', 15, 3, 12, 8.75, 0.15 + 9.7, ['start'], 8.6),
  T('mtower', 'mester', 'star', 'Mesterbygger', '+3 % skade fra alle tårn', 15, 3, 12, 9.85, 9.85, ['mown']),
  T('mwall', 'mester', 'heart', 'Mestermurer', '+6 % liv på murer og kjerne', 15, 3, 12, 10.95, 9.85, ['mtower']),
  T('mscrap', 'mester', 'coin', 'Mesterhandler', '+3 % skrap og bein fra fiender', 15, 3, 12, 12.05, 9.85, ['mwall']),

  T('salvage', 'eco', 'coin', 'Skraphandler', '+7 % skrap fra fiender', 3, 1, 1, 7, 5.95, ['start']),
  T('wavepay', 'eco', 'flag', 'Bølgelønn', '+15 % skrap når en bølge er slått', 3, 1, 2, 6.2, 6.85, ['salvage']),
  T('bones', 'eco', 'bone', 'Beinsanker', '+12 % bein til smia', 3, 1, 2, 7.8, 6.85, ['salvage']),
  T('fullsell', 'eco', 'recycle', 'Angrefrist', 'Du får 90 % tilbake når du selger', 1, 1, 3, 6.2, 7.85, ['wavepay']),
  T('learn', 'eco', 'book', 'Lærevillig', '+10 % erfaring', 2, 1, 4, 7.8, 7.85, ['bones']),
  U('scrapper', 'stotte', 'Skrapverk', 'Nytt bygg som gir skrap etter hver bølge', 2, 4, 6.2, 9.3, ['fullsell']),
  U('med', 'stotte', 'Feltstasjon', 'Nytt bygg som gir deg liv og reparerer det som står rundt', 2, 5, 7, 9.3, ['scrapper', 'banner']),
  U('banner', 'stotte', 'Kampflagg', 'Nytt bygg som gir tårnene rundt mer skade', 3, 7, 7.8, 9.3, ['learn']),
  U('spikes', 'felle', 'Piggfelle', 'Ny felle i bakken som stikker alle som går over', 1, 1, 9.3, 7.6, ['bones']),
  U('tar', 'felle', 'Tjæregrop', 'Ny felle som bremser, og som tar fyr hvis en brennende fiende går i den', 1, 3, 10.4, 6.95, ['spikes']),
  U('mine', 'felle', 'Mine', 'Ny felle som sprenger, og er klar igjen til neste bølge', 2, 5, 10.4, 8.3, ['spikes']),
  T('trapdmg', 'felle', 'dmg', 'Slemme feller', '+20 % skade fra feller, og de slites saktere', 3, 1, 5, 11.5, 7.6, ['tar', 'mine']),
];
export const techById = new Map(TECH.map(t => [t.id, t]));

// ---------- Smia ----------
/** Fire ting kan smis på hvert våpen. */
export type ModKey = 'dmg' | 'clip' | 'reload' | 'special';
export const MODS: Record<ModKey, { name: string; cost: number[] }> = {
  dmg: { name: 'Skade', cost: [8, 16, 28, 44, 66] }, clip: { name: 'Magasin', cost: [6, 14, 26] }, reload: { name: 'Lading', cost: [6, 14, 26] }, special: { name: 'Mesterverk', cost: [80] },
};
export const MOD_DMG = 0.1, MOD_CLIP = 0.2, MOD_RELOAD = 0.12;
/** Skade må være på dette trinnet før mesterverket kan smis. */
export const SPECIAL_AT = 3;
export type Mods = Record<ModKey, number>;
export const noMods = (): Mods => ({ dmg: 0, clip: 0, reload: 0, special: 0 });
/** Mesterverket: hva det gir, og hvordan våpenet endres. */
export const SPECIAL: Record<GunId, { text: string; mod: (w: WeaponDef) => Partial<WeaponDef> }> = (() => {
  const pierce = (n: number) => ({ text: `Går gjennom ${n} fiender`, mod: () => ({ pierce: n }) }), pel = { text: 'Tre hagl til i hvert skudd', mod: (w: WeaponDef) => ({ pellets: w.pellets! + 3 }) };
  const crit = { text: '50 % mer skade på svake punkter', mod: () => ({ crit: 1.5 }) }, big = { text: '35 % større eksplosjoner', mod: (w: WeaponDef) => ({ splash: w.splash! * 1.35 }) };
  return { rifle: pierce(2), smg: pierce(2), assault: pierce(2), lmg: pierce(2), minigun: pierce(2), shotgun: pel, autoshotgun: pel, dragon: pel, revolver: crit, hunter: crit, crossbow: crit, sniper: crit, railgun: crit,
    grenade: big, rocket: big, cluster: { text: 'To granater til i hvert skudd', mod: w => ({ pellets: w.pellets! + 2 }) }, laser: pierce(3), frost: { text: 'Når 35 % lenger', mod: w => ({ range: w.range * 1.35 }) }, tesla: { text: 'Lynet hopper til tre fiender til', mod: w => ({ chain: w.chain! + 3 }) }, plasma: big, sun: pierce(8) };
})();
export type GearId = 'armor' | 'boots' | 'gloves' | 'kit' | 'belt';
export const GEAR: Record<GearId, { name: string; text: string; cost: number[]; now: (n: number) => string }> = {
  armor: { name: 'Rustning', text: 'Du tar mindre skade', cost: [10, 20, 34, 52, 76], now: n => `−${n * 8} % skade` },
  boots: { name: 'Støvler', text: 'Du går og løper raskere', cost: [12, 26, 44], now: n => `+${n * 6} % fart` },
  gloves: { name: 'Hansker', text: 'Tårnvåpen i hånden slår hardere og har mer ammunisjon', cost: [12, 26, 44], now: n => `+${n * 15} % skade, +${n * 25} % skudd` },
  kit: { name: 'Førstehjelp', text: 'Livet fylles raskere, og du er fortere på beina igjen', cost: [10, 22, 40], now: n => `+${n * 50} % raskere` },
  belt: { name: 'Våpenbelte', text: 'Plass til et fjerde våpen, på tast 4', cost: [70], now: n => (n ? '4 plasser' : '3 plasser') },
};
export const SLOTS = 3;
export const TITLES: [number, string][] = [[1, 'Nykommer'], [3, 'Speider'], [6, 'Jeger'], [10, 'Veteran'], [14, 'Dinodreper'], [18, 'Legende']];
export const titleFor = (level: number) => TITLES.filter(t => level >= t[0]).at(-1)![1];
