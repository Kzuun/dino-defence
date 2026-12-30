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
/** Én node i treet. needs: minst én av disse må være tatt. via: kolonnen streken bøyer av i. lane: raden den følger dit. */
export interface Tech { id: string; group: string; name: string; text: string; cost: number; level: number; max: number; needs: string[]; x: number; y: number; via?: number; lane?: number; gun?: GunId; build?: StructType; icon: string }
/** Fargede felt i treet: navn, farge og hjørner i samme ruter som nodene. */
export const GROUPS: Record<string, { name: string; color: string; box: [number, number, number, number] }> = {
  hagle: { name: 'Hagler', color: '#d98a4a', box: [1.75, 0, 5, 2.4] }, auto: { name: 'Automatvåpen', color: '#d9b84a', box: [0.65, 2.7, 5, 5.1] },
  presisjon: { name: 'Presisjon', color: '#7fb0e8', box: [-0.45, 5.4, 5, 7.8] }, energi: { name: 'Energi', color: '#b58cf0', box: [0.65, 8.1, 5, 10.5] }, eksplosiv: { name: 'Eksplosiver', color: '#e8705a', box: [1.75, 10.8, 5, 13.2] },
  base: { name: 'Base', color: '#8fd08a', box: [5.65, 0.6, 8.35, 4.75] }, mur: { name: 'Murer', color: '#c2b28a', box: [8.8, 1.6, 12.1, 4] },
  tower: { name: 'Tårn', color: '#f0a63c', box: [8.15, 4.5, 12.4, 7.7] },
  eco: { name: 'Skrap og erfaring', color: '#e8d25a', box: [5.65, 7, 8.35, 10.15] }, felle: { name: 'Feller', color: '#e88a6a', box: [8.8, 8, 12.1, 10.55] }, stotte: { name: 'Støtte', color: '#7fe3c5', box: [5.65, 10.5, 8.35, 11.8] },
  helt: { name: 'Helten', color: '#f59ac0', box: [8.8, 10.8, 12.1, 13.2] },
  mester: { name: 'Mesterskap', color: '#ffd76a', box: [8.72, 0, 12.5, 1.3] },
  mg: { name: 'Maskingevær', color: '#d9c08a', box: [12.75, 0, 16.2, 1.3] }, cannon: { name: 'Kanon', color: '#b8bcb4', box: [12.75, 2.38, 16.2, 3.68] }, flame: { name: 'Flammekaster', color: '#f08a4a', box: [12.75, 4.76, 16.2, 6.06] },
  ice: { name: 'Frosttårn', color: '#9fe0f5', box: [12.75, 7.14, 16.2, 8.44] }, volt: { name: 'Lyntårn', color: '#c9a8ff', box: [12.75, 9.52, 16.2, 10.82] }, spesial: { name: 'Støttetårn', color: '#8fc4f0', box: [12.75, 11.9, 16.2, 13.2] },
};
/** Hvor stort treet er, i ruter. */
export const TREE_W = 16.25, TREE_H = 13.35, HOME: [number, number] = [7, 6.05];
const gunTech = (id: GunId, cost: number, level: number, x: number, y: number, needs: string[], via?: number): Tech => ({ id, group: FAMILY[id], name: gunDef(id).name, text: gunDef(id).info, cost, level, max: 1, needs, x, y, via, gun: id, icon: id });
const T = (id: string, group: string, icon: string, name: string, text: string, max: number, cost: number, level: number, x: number, y: number, needs: string[], via?: number, lane?: number): Tech => ({ id, group, icon, name, text, max, cost, level, x, y, needs, via, lane });
const U = (id: StructType, group: string, name: string, text: string, cost: number, level: number, x: number, y: number, needs: string[], via?: number, lane?: number): Tech => ({ id, group, icon: id, name, text, max: 1, cost, level, x, y, needs, via, lane, build: id });
/** Startnoden og geværet har man alltid. */
export const FREE = ['start', 'rifle'];
export const TECH: Tech[] = [
  T('start', '', 'camp', 'Leiren', 'Her begynner alt. Velg en gren og voks utover', 1, 0, 1, 7, 6.05, []),
  gunTech('rifle', 0, 1, 5.75, 5.95, ['start']),
  gunTech('shotgun', 1, 1, 4.5, 0.55, ['rifle'], 5.3), gunTech('autoshotgun', 2, 6, 3.4, 0.55, ['shotgun']), gunTech('dragon', 3, 11, 2.3, 0.55, ['autoshotgun', 'lmg']),
  gunTech('smg', 1, 1, 4.5, 3.25, ['rifle'], 5.3), gunTech('assault', 2, 4, 3.4, 3.25, ['smg']), gunTech('lmg', 2, 8, 2.3, 3.25, ['assault']), gunTech('minigun', 3, 13, 1.2, 3.25, ['lmg']),
  gunTech('revolver', 1, 1, 4.5, 5.95, ['rifle']), gunTech('hunter', 1, 3, 3.4, 5.95, ['revolver', 'assault']), gunTech('crossbow', 2, 6, 2.3, 5.95, ['hunter']), gunTech('sniper', 2, 10, 1.2, 5.95, ['crossbow']), gunTech('railgun', 4, 15, 0.1, 5.95, ['sniper']),
  gunTech('laser', 2, 5, 4.5, 8.65, ['rifle'], 5.3), gunTech('frost', 2, 7, 3.4, 8.65, ['laser']), gunTech('tesla', 3, 11, 2.3, 8.65, ['frost', 'crossbow']), gunTech('plasma', 4, 15, 1.2, 8.65, ['tesla']),
  gunTech('grenade', 2, 3, 4.5, 11.35, ['rifle'], 5.3), gunTech('rocket', 3, 8, 3.4, 11.35, ['grenade']), gunTech('cluster', 3, 13, 2.3, 11.35, ['rocket', 'tesla']),

  gunTech('sun', 0, 1, 0.1, 8.65, []),

  // Forsterkninger under våpnene: litt mer skade, og én ny egenskap.
  ...([['hagle', 'shotgun', 'autoshotgun', 'Grovere hagl', 'hagler', 'Sjokkhagl', 'Hagler får små fiender på kort hold til å vakle', 'star', 1.65],
    ['auto', 'smg', 'lmg', 'Tettere løp', 'automatvåpen', 'Gratis kuler', 'Hvert femte skudd med automatvåpen bruker ikke av magasinet', 'recycle', 4.35],
    ['presisjon', 'revolver', 'hunter', 'Slipte kuler', 'presisjonsvåpen', 'Merket bytte', 'Treff på svake punkter merker fienden. Tårnene gjør 20 % mer skade på den i 5 sekunder', 'dmg', 7.05],
    ['energi', 'laser', 'frost', 'Sterkere celler', 'energivåpen', 'Selvlading', 'Energivåpen lader seg selv når du ikke skyter', 'speed', 9.75],
    ['eksplosiv', 'grenade', 'rocket', 'Mer krutt', 'eksplosiver', 'Brannladning', 'Eksplosjonene dine tenner fiendene', 'flame', 12.45]] as const).flatMap(([g, a, b, n1, what, n2, text, ic, y]) => [
    T(g + 'dmg', g, 'dmg', n1, `+5 % skade med ${what}`, 3, 1, 2, 4.5, y, [a]), T(g + 'evne', g, ic, n2, text, 1, 2, g === 'auto' ? 8 : 7, g === 'auto' ? 2.3 : 3.4, y, [b, g + 'dmg'])]),

  T('fort', 'base', 'wall', 'Tykkere vegger', '+12 % liv på murer og porter', 4, 1, 1, 7, 4.05, ['start']),
  T('autorep', 'base', 'wrench', 'Selvreparasjon', 'Alt du har bygd, reparerer seg sakte selv', 2, 2, 5, 6.2, 3.1, ['fort']),
  T('core', 'base', 'heart', 'Forsterket kjerne', '+170 liv på kjernen', 3, 1, 3, 7.8, 3.1, ['fort']),
  T('mender', 'base', 'coin', 'Billig mørtel', 'Reparasjoner bruker 20 % mindre skrap', 2, 1, 4, 6.2, 2.1, ['autorep']),
  T('thorns', 'base', 'thorn', 'Tornete vegger', 'Murer og porter skader dem som biter', 3, 1, 7, 7, 1.2, ['autorep', 'core']),
  T('pulse', 'base', 'blast', 'Kjernepuls', 'Når kjernen blir skadet, slår den tilbake mot alle rundt seg. Klar igjen etter 8 sekunder', 1, 3, 8, 7.8, 2.1, ['core']),
  U('spikewall', 'mur', 'Piggmur', 'Ny mur som skader alle som angriper den', 1, 1, 9.3, 2.2, ['core', 'fort']),
  U('stonewall', 'mur', 'Steinmur', 'Ny mur med tre ganger så mye liv', 2, 4, 10.4, 2.2, ['spikewall']),
  U('fence', 'mur', 'Strømgjerde', 'Ny mur som gir støt og bremser alle i nærheten', 3, 8, 11.5, 2.2, ['stonewall']),
  T('rubble', 'mur', 'recycle', 'Gjenbruk', 'Du får igjen halve prisen for murer og porter som blir ødelagt', 1, 1, 3, 9.3, 3.25, ['spikewall']),
  T('gatekeep', 'mur', 'lock', 'Portvakt', 'Porter åpner seg for deg og lukker seg etter deg, så lenge ingen fiender er nær', 1, 1, 4, 10.4, 3.25, ['stonewall', 'rubble']),

  T('tdmg', 'tower', 'dmg', 'Bedre ammunisjon', '+5 % skade fra alle tårn', 5, 1, 1, 8.6, 6.05, ['start']),
  T('trate', 'tower', 'speed', 'Smurte lagre', '+4 % skuddtakt på alle tårn', 3, 1, 3, 9.7, 5.1, ['tdmg']),
  T('trange', 'tower', 'range', 'Lengre løp', '+4 % rekkevidde på alle tårn', 3, 1, 2, 9.7, 7, ['tdmg']),
  T('tcheap', 'tower', 'tag', 'Verksted', 'Oppgraderinger koster 10 % mindre', 2, 1, 5, 10.8, 6.05, ['trate', 'trange']),
  T('tvolley', 'tower', 'star', 'Full salve', 'Tårn på nivå 5 skyter fem skudd om gangen, ikke tre', 1, 3, 10, 11.85, 6.05, ['tcheap']),
  T('tarmor', 'tower', 'wall', 'Panserplater', '+12 % liv på tårn og støttebygg', 3, 1, 3, 10.8, 5.1, ['trate']),
  T('tluck', 'tower', 'blast', 'Lykketreff', 'Tårn har 5 % sjanse for dobbel skade', 2, 1, 7, 11.85, 5.1, ['tarmor']),
  T('tboss', 'tower', 'pierce', 'Storviltkuler', 'Tårn og feller gjør 8 % mer skade på sjefer og dyr med krone', 2, 1, 5, 10.8, 7, ['trange']),
  T('laststand', 'tower', 'heart', 'Siste skanse', 'Tårnene skyter 25 % raskere når kjernen har under halvt liv', 1, 2, 9, 11.85, 7, ['tboss']),
  T('mgspin', 'mg', 'speed', 'Raske belter', '+6 % skuddtakt på maskingevær', 3, 1, 3, 13.3, 0.55, ['trate'], 12.55, 4.25), T('mgap', 'mg', 'pierce', 'Panserkuler', 'Maskingevær gjør full skade på pansrede dinosaurer', 1, 2, 6, 14.45, 0.55, ['mgspin']), T('mgflak', 'mg', 'wing', 'Luftvern', 'Maskingevær gjør 40 % mer skade på alt som flyr', 1, 2, 8, 15.6, 0.55, ['mgap']),
  T('cansplash', 'cannon', 'blast', 'Større smell', '+10 % større eksplosjoner fra kanoner', 3, 1, 3, 13.3, 2.93, ['trate'], 12.55, 4.25), T('canair', 'cannon', 'wing', 'Luftgranater', 'Kanoner kan treffe flygeøgler', 1, 2, 7, 14.45, 2.93, ['cansplash']), T('canstun', 'cannon', 'star', 'Trykkbølge', 'Kanonkuler får små fiender til å vakle', 1, 3, 10, 15.6, 2.93, ['canair']),
  T('flamelen', 'flame', 'range', 'Lengre flammer', '+10 % rekkevidde på flammekastere', 2, 1, 3, 13.3, 5.31, ['trate'], 12.55, 4.25), T('flameburn', 'flame', 'flame', 'Seig brann', '+30 % skade fra brann', 3, 1, 5, 14.45, 5.31, ['flamelen']), T('flamepool', 'flame', 'blast', 'Brennende bakke', 'Flammekastere setter av og til fyr på bakken, og kan tenne tjære', 1, 3, 9, 15.6, 5.31, ['flameburn']),
  U('ice', 'ice', 'Frosttårn', 'Nytt tårn som bremser alle den treffer', 2, 4, 13.3, 7.69, ['trange'], 12.55, 7.85), T('icecold', 'ice', 'snow', 'Dyp kulde', 'Fiendene blir enda tregere, og lenger', 2, 1, 6, 14.45, 7.69, ['ice']), T('iceshatter', 'ice', 'pierce', 'Sprø av kulde', 'Fiender som er bremset, tar 6 % mer skade fra alt', 2, 2, 9, 15.6, 7.69, ['icecold']),
  U('volt', 'volt', 'Lyntårn', 'Nytt tårn med lyn som hopper mellom fiender', 3, 8, 13.3, 10.07, ['trange'], 12.55, 7.85), T('voltjump', 'volt', 'chain', 'Lengre hopp', 'Lynet hopper til én fiende til', 3, 1, 9, 14.45, 10.07, ['volt']), T('voltstorm', 'volt', 'blast', 'Statisk ladning', 'Omtrent hvert sjuende lyn fra tårnet eksploderer', 1, 3, 11, 15.6, 10.07, ['voltjump']),
  U('light', 'spesial', 'Lyskaster', 'Nytt bygg. Tårnene rundt ser like langt om natten, og fiender i lyset tar mer skade fra tårn', 1, 4, 13.3, 12.45, ['trange'], 12.55, 7.85),
  U('catapult', 'spesial', 'Katapult', 'Nytt bygg som kaster stein på flokker langt unna', 3, 9, 14.45, 12.45, ['light']), T('catfire', 'spesial', 'flame', 'Glødende stein', 'Steinene fra katapulten setter fyr på bakken', 1, 2, 11, 15.6, 12.45, ['catapult']),

  T('mown', 'mester', 'dmg', 'Mesterskytter', '+3 % skade med alle våpen du holder', 15, 3, 12, 9.25, 0.6, ['start'], 8.57),
  T('mtower', 'mester', 'star', 'Mesterbygger', '+3 % skade fra alle tårn', 15, 3, 12, 10.25, 0.6, ['mown']),
  T('mwall', 'mester', 'heart', 'Mestermurer', '+6 % liv på murer og kjerne', 15, 3, 12, 11.25, 0.6, ['mtower']),
  T('mscrap', 'mester', 'coin', 'Mesterhandler', '+3 % skrap og bein fra fiender', 15, 3, 12, 12.25, 0.6, ['mwall']),

  T('salvage', 'eco', 'coin', 'Skraphandler', '+6 % skrap fra fiender', 3, 1, 1, 7, 7.55, ['start']),
  T('wavepay', 'eco', 'flag', 'Bølgelønn', '+12 % skrap når en bølge er slått', 3, 1, 2, 6.2, 8.45, ['salvage']),
  T('bones', 'eco', 'bone', 'Beinsanker', '+10 % bein til smia', 3, 1, 2, 7.8, 8.45, ['salvage']),
  T('fullsell', 'eco', 'recycle', 'Angrefrist', 'Du får 90 % tilbake når du selger', 1, 1, 3, 6.2, 9.45, ['wavepay']),
  T('tradecut', 'eco', 'tag', 'Pruting', 'Alt koster 10 % mindre hos handelsmannen', 2, 1, 4, 7, 9.45, ['wavepay', 'bones']),
  T('learn', 'eco', 'book', 'Lærevillig', '+10 % erfaring', 2, 1, 4, 7.8, 9.45, ['bones']),
  U('scrapper', 'stotte', 'Skrapverk', 'Nytt bygg som gir skrap etter hver bølge', 2, 4, 6.2, 11.05, ['fullsell']),
  U('med', 'stotte', 'Feltstasjon', 'Nytt bygg som gir deg liv og reparerer det som står rundt', 2, 5, 7, 11.05, ['scrapper', 'banner']),
  U('banner', 'stotte', 'Kampflagg', 'Nytt bygg som gir tårnene rundt mer skade', 3, 7, 7.8, 11.05, ['learn']),
  U('spikes', 'felle', 'Piggfelle', 'Ny felle i bakken som stikker alle som går over', 1, 1, 9.3, 9.1, ['bones']),
  U('tar', 'felle', 'Tjæregrop', 'Ny felle som bremser, og som tar fyr hvis en brennende fiende går i den', 1, 3, 10.4, 8.6, ['spikes']),
  U('mine', 'felle', 'Mine', 'Ny felle som sprenger, og er klar igjen til neste bølge', 2, 5, 10.4, 9.75, ['spikes']),
  T('trapdmg', 'felle', 'dmg', 'Slemme feller', '+16 % skade fra feller, og de slites saktere', 3, 1, 5, 11.5, 9.1, ['tar', 'mine']),

  T('pouch', 'helt', 'tag', 'Større lommer', 'Ett kastevåpen til av hvert slag', 2, 1, 2, 9.3, 11.35, ['start'], 8.57),
  T('crylong', 'helt', 'flag', 'Kraftig røst', 'Krigsropet varer 2 sekunder lenger', 2, 1, 4, 10.4, 11.35, ['pouch']),
  T('strikemore', 'helt', 'blast', 'Full bombelast', 'Luftangrepet slipper fire bomber til', 1, 2, 7, 11.5, 11.35, ['crylong']),
  T('rollload', 'helt', 'recycle', 'Rull og lad', 'En rulle fyller en tredel av magasinet', 1, 2, 3, 9.3, 12.45, ['pouch']),
  T('petpack', 'helt', 'bone', 'Godt trent', 'Dyret ditt får 25 % mer liv og biter 25 % hardere', 2, 1, 5, 10.4, 12.45, ['rollload']),
  T('shieldheal', 'helt', 'heart', 'Lunt skjold', 'Skjoldet gir liv til deg og reparerer alt som står i det', 1, 2, 10, 11.5, 12.45, ['petpack', 'strikemore']),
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
