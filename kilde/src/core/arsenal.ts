/** Våpnene spilleren kan låse opp, og teknologitreet. Bare tall og tekst, ingen logikk. */
export type Kind = 'hit' | 'shell' | 'cone';
export interface WeaponDef {
  name: string; info: string; kind: Kind; dmg: number; rate: number; range: number;
  clip?: number; reload?: number; ammo?: number; // clip = eget våpen, ammo = våpen fra tårn
  pellets?: number; spread?: number; pierce?: number; splash?: number; burn?: boolean; slow?: number; chain?: number;
  zoom?: number; speed?: number; sound: string;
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
} satisfies Record<string, WeaponDef>;
export type GunId = keyof typeof GUNS;
export const gunDef = (id: GunId): WeaponDef => GUNS[id];

export interface Tech { id: string; line: number; name: string; text: string; cost: number; level: number; needs?: string; gun?: GunId }
export const LINES = ['Automatvåpen', 'Hagler', 'Presisjon', 'Eksplosiver', 'Energi', 'Tårn', 'Base', 'Utstyr'];
/** Hver linje låses opp fra venstre mot høyre. [id, kostnad, nivå, navn, tekst] */
const G = (id: GunId, cost: number, level: number): [string, number, number] => [id, cost, level];
const RAW: ([string, number, number] | [string, number, number, string, string])[][] = [
  [G('smg', 1, 1), G('assault', 2, 4), G('lmg', 2, 8), G('minigun', 3, 13)],
  [G('shotgun', 1, 1), G('autoshotgun', 2, 6), G('dragon', 3, 11)],
  [G('revolver', 1, 1), G('hunter', 1, 3), G('crossbow', 2, 6), G('sniper', 2, 10), G('railgun', 4, 15)],
  [G('grenade', 2, 3), G('rocket', 3, 8), G('cluster', 3, 13)],
  [G('laser', 2, 5), G('frost', 2, 7), G('tesla', 3, 11), G('plasma', 4, 15)],
  [['tdmg', 1, 1, 'Bedre ammunisjon', '+20 % skade fra tårn'], ['trange', 1, 3, 'Lengre løp', '+15 % rekkevidde på tårn'], ['tcheap', 2, 6, 'Verksted', 'Oppgraderinger koster 25 % mindre'], ['tvolley', 3, 11, 'Full salve', 'Tårn på nivå 5 skyter fem skudd om gangen, ikke tre']],
  [['fort', 1, 1, 'Tykkere vegger', '+50 % liv på murer og porter'], ['core', 2, 4, 'Forsterket kjerne', '+500 liv på kjernen'], ['autorep', 2, 7, 'Selvreparasjon', 'Alt du har bygd reparerer seg sakte selv'], ['thorns', 2, 10, 'Pigger', 'Murer og porter skader dem som biter']],
  [['mag', 1, 2, 'Større magasin', '+30 % skudd i magasinet'], ['reload', 1, 4, 'Raske hender', 'Lader 30 % raskere'], ['salvage', 2, 6, 'Skraphandler', '+20 % skrap fra fiender'], ['medic', 2, 9, 'Feltmedisin', 'Livet fylles dobbelt så fort, og du er raskere tilbake']],
];
export const TECH: Tech[] = RAW.flatMap((l, line) => l.map((r, i): Tech => {
  const gun = r.length === 3 ? r[0] as GunId : undefined;
  return { id: r[0], line, cost: r[1], level: r[2], needs: l[i - 1]?.[0], gun, name: gun ? gunDef(gun).name : r[3]!, text: gun ? gunDef(gun).info : r[4]! };
}));
export const techById = new Map(TECH.map(t => [t.id, t]));
export const SLOTS = 3;
export const TITLES: [number, string][] = [[1, 'Nykommer'], [3, 'Speider'], [6, 'Jeger'], [10, 'Veteran'], [14, 'Dinodreper'], [18, 'Legende']];
export const titleFor = (level: number) => TITLES.filter(t => level >= t[0]).at(-1)![1];
