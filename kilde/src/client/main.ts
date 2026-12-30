import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import '@babylonjs/core/Culling/ray';
import * as B from '../core/balance.ts';
import { center, edgeDistance, isCore, toCell } from '../core/grid.ts';
import type { GunId, Tech } from '../core/arsenal.ts';
import { BONUS, PARTS_NEEDED, STAGES } from '../core/stages.ts';
import { diaryPanel, forgePanel, looksPanel, mapPanel, shopPanel, treePanel } from './panels.ts';
import { COLORS, type Figure } from './extras.ts';
import * as X from '../core/extras.ts';
import { atTrader, fixCost, specCost } from '../core/world.ts';
import { beastPic, buildPic, gunPic, useModels } from './icons.ts';
import { emptyInput, Sim, type Save, type Struct } from '../core/sim.ts';
import { Hud, type MenuButton } from './hud.ts';
import { Input, type Action } from './input.ts';
import { Sfx } from './sfx.ts';
import { QUALITY, type Quality } from './look.ts';
import { setPost } from './post.ts';
import { setTwist, View } from './view.ts';

const ME = 1, STEP = 1 / 60, SAVE_KEY = 'dinodefence.save', SET_KEY = 'dinodefence.settings';
const store = {
  get<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* privat modus */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* privat modus */ } },
};
const settings = Object.assign({ mouse: 1, pad: 1, volume: 0.6, music: 0.5, figure: 'player' as Figure, color: 'egen', invert: false, help: true, fps: false, dist: 6.4, rate: 1, next: false, quality: 'auto' as 'auto' | Quality, auto: (matchMedia('(pointer: coarse)').matches ? 'middels' : 'hoy') as Quality, diff: 'normal' as B.Difficulty }, store.get<object>(SET_KEY) ?? {});

const canvas = document.getElementById('c') as HTMLCanvasElement;
const engine = new Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' });
const scene = new Scene(engine); scene.useRightHandedSystem = true; scene.skipPointerMovePicking = true; scene.autoClear = true;
const camera = new FreeCamera('kamera', new Vector3(0, 14, 24), scene); camera.minZ = 0.15; camera.maxZ = 320; camera.fov = 0.95;

let sim = fresh();
let state: 'menu' | 'play' | 'pause' = 'menu';
let checkpoint: Save | null = null;
const input = new Input(canvas, () => state === 'play');
const hud = new Hud(input), sfx = new Sfx(), view = new View(scene, () => sim, sfx);
const quality = (): Quality => (settings.quality === 'auto' ? settings.auto : settings.quality);
function applyQuality() { const q = quality(); engine.setHardwareScalingLevel(1 / Math.min(devicePixelRatio || 1, QUALITY[q].dpr)); setPost(scene, camera, q); view.setQuality(q); slowT = 0; warm = 3; }
let slowT = 0, warm = 3, fpsT = 0, fpsN = 0, fpsMin = 0;
/** Teller bilder i sekundet. På «Automatisk» senkes kvaliteten når spillet går tregt over tid. */
function pace(ms: number) {
  fpsT += ms; fpsN++; fpsMin = Math.max(fpsMin, ms); if (fpsT < 1000) return;
  const fps = fpsN * 1000 / fpsT; $fps.textContent = settings.fps ? `${Math.round(fps)} bilder/s · ${QUALITY[quality()].name}` : ''; fpsT = fpsN = fpsMin = 0;
  if (document.hidden || (warm -= 1) > 0) return;
  slowT = fps < 42 ? slowT + 1 : Math.max(0, slowT - 0.5);
  if (settings.quality === 'auto' && slowT >= 4 && settings.auto !== 'lav') { settings.auto = settings.auto === 'hoy' || settings.auto === 'ultra' ? 'middels' : 'lav'; store.set(SET_KEY, settings); applyQuality(); if (state === 'play') hud.toast(`Grafikken er senket til ${QUALITY[settings.auto].name.toLowerCase()} for jevnere bilde`); }
}
const $fps = document.getElementById('fps')!;
sfx.setVolume(settings.volume); sfx.setMusic(settings.music); view.figure = settings.figure; view.hue = COLORS[settings.color]?.hue ?? -1; view.note = (t, x, y, z, k) => hud.note(t, x, y, z, k);
view.damageText = (x, y, z, n, c) => hud.number(x, y, z, n, c);

let yaw = Math.PI, pitch = -0.08, buildYaw = Math.PI, zoom = 0, lift = 0;
let build: B.StructType | null = null, lastBuild: B.StructType = 'mg';
const cursor = { x: innerWidth / 2, y: innerHeight / 2 };
let cell: { x: number; z: number } | null = null;
/** Sekunder til neste bølge starter av seg selv. Under null når den ikke teller. */
let countdown = -1;
/** Bygget som er plukket opp for å flyttes. 0 når man ikke flytter noe. */
let moving = 0;
let prev = { x: 0, y: 0, z: -8 }, acc = 0, dirtySave = false, saveT = 0;

function fresh(diff = settings.diff) { const s = new Sim((Math.random() * 1e9) | 0, diff); s.addPlayer(ME); return s; }
const me = () => sim.players.get(ME)!;
const save = () => { if (sim.phase === 'build') { store.set(SAVE_KEY, sim.save()); dirtySave = false; } };

let begun = false; useModels(view.models);
function use(s: Sim) {
  begun = true;
  sim = s; view.reset(); build = null; moving = 0; hud.clearIntro(); countdown = -1; acc = 0; checkpoint = null;
  const p = me(); prev = { x: p.x, y: p.y, z: p.z }; yaw = buildYaw = Math.PI; pitch = -0.08;
}
function play() { hud.close(); hud.show(true); state = 'play'; canvas.focus(); sfx.start(); sfx.suspend(false); if (input.device === 'kb') input.lock(); input.end(); }
function begin(s: Sim, intro: boolean) {
  use(s); play();
  hud.message(intro ? 'Bygg forsvaret ditt' : sim.wave ? `Bølge ${sim.wave + 1} venter` : sim.info.name, intro ? `Trykk ${input.label('build')} for å bygge murer og tårn` : sim.wave ? 'Basen din står slik du forlot den' : sim.info.text, 5);
}

// ---------- Menyer ----------
const CONTROLS = `<table><tr><th>Handling</th><th>Mus og tastatur</th><th>Controller</th></tr>
<tr><td>Gå, løp, hopp</td><td>WASD, Shift, Mellomrom</td><td>Venstre spak, trykk den inn, A</td></tr>
<tr><td>Sikt og skyt</td><td>Høyre og venstre museknapp</td><td>LT og RT</td></tr>
<tr><td><b>Zoom kameraet inn og ut</b></td><td>Musehjulet</td><td>I innstillingene</td></tr>
<tr><td><b>Bygge: gå inn og ut</b></td><td>B</td><td>Y</td></tr>
<tr><td>Velg hva du bygger</td><td>1 til 9, musehjulet, eller klikk i linjen</td><td>LB og RB</td></tr>
<tr><td>Sett ned (hold for mur)</td><td>Venstreklikk</td><td>A</td></tr>
<tr><td>Snu kameraet i byggemodus</td><td>Hold høyre museknapp</td><td>Høyre spak</td></tr>
<tr><td>Ta tårnvåpen, åpne port, bruke smia og portalen</td><td>E</td><td>X</td></tr>
<tr><td>Bytt våpen</td><td>1 til 4</td><td>Styrekryss ned</td></tr>
<tr><td>Oppgrader det du står ved</td><td>U</td><td>Styrekryss høyre</td></tr>
<tr><td>Reparer</td><td>Hold F</td><td>Hold LB</td></tr>
<tr><td>Selg (byggemodus)</td><td>X</td><td>Styrekryss ned</td></tr>
<tr><td>Flytt bygg, angre (byggemodus)</td><td>C, Z</td><td>Trykk inn høyre og venstre spak</td></tr>
<tr><td>Reparer alt mellom bølgene</td><td>J</td><td>LB + Y</td></tr>
<tr><td><b>Rull unna, slå i nærkamp</b></td><td>C, Q</td><td>LB + A, LB + B</td></tr>
<tr><td>Kast, bytt kastevåpen</td><td>X, Z</td><td>LB + X, LB + styrekryss ned</td></tr>
<tr><td>Krigsrop, luftangrep, skjold</td><td>5, 6, 7</td><td>LB + styrekryss venstre, opp, høyre</td></tr>
<tr><td>Dyret: følg eller vent</td><td>Y</td><td>LB + trykk inn høyre spak</td></tr>
<tr><td>Dagbok med dinobok og prestasjoner</td><td>L</td><td>I pausemenyen</td></tr>
<tr><td>Slipp tårnvåpen, lad om</td><td>Q, R</td><td>B, RB</td></tr>
<tr><td>Fart 1x, 2x og 3x under bølgen</td><td>V</td><td>Trykk inn høyre spak</td></tr>
<tr><td>Start neste bølge automatisk</td><td>N</td><td>I innstillingene</td></tr>
<tr><td>Start bølgen, åpne teknologitreet</td><td>G, T</td><td>Styrekryss opp, venstre</td></tr>
<tr><td>Reisekart mellom brettene</td><td>M</td><td>I pausemenyen</td></tr>
<tr><td>Vis eller skjul tastene, pause</td><td>H, Esc</td><td>View, Meny</td></tr></table>`;
function mainMenu() {
  state = 'menu'; hud.show(false); input.unlock();
  const data = store.get<Save>(SAVE_KEY), coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  const b: MenuButton[] = [];
  if (data) b.push({ text: `Fortsett fra bølge ${data.wave + 1}<small>${STAGES[data.stage ?? 0].name}</small>`, html: true, main: true, run: () => { try { resume(data); } catch { store.del(SAVE_KEY); mainMenu(); } } });
  b.push({ text: 'Nytt spill', main: !data, run: () => newGame(!!data) }, { text: 'Figur', run: () => looks(mainMenu) }, { text: 'Styring', run: () => info(mainMenu) }, { text: 'Innstillinger', run: () => options(mainMenu) }, { text: 'Hent lagret fil', run: importSave });
  // Bare på nettsiden: samme spill som zip, til bruk uten nett.
  if (location.protocol.startsWith('http')) b.push({ text: 'Last ned til PC', run: () => { const a = document.createElement('a'); a.href = 'DinoDefence.zip'; a.download = 'DinoDefence.zip'; a.click(); } });
  hud.menu(`<h1>Dino Defence</h1><p>Bygg tårn rundt kjernen og hold ut 25 bølger på hvert av de ti brettene. Lås opp våpen i teknologitreet, smi dem bedre i smia, eller ta våpenet av et tårn og bruk det selv.${coarse ? '<br><br>Denne versjonen er laget for PC. Med controller kan du også prøve den her. Berøringsstyring kommer.' : ''}</p>`, b);
}
/** Henter en lagret base. Gamle lagringer får poengene sine tilbake, siden treet er nytt. */
function resume(data: any) {
  const s = Sim.load(data); begin(s, false); save(); if (data.v >= 5) return;
  state = 'pause'; input.unlock(); const p = me(), go: MenuButton[] = [{ text: 'Åpne treet', main: true, run: () => tree() }, { text: 'Rett til spillet', run: play }];
  if (data.v >= 3) { hud.menu(`<h2>Teknologitreet har vokst</h2><p>Det er 31 nye noder, og alt du hadde er der fortsatt. Bølgene gir nå flere poeng, og du har fått poengene for dem du alt har slått. Du har ${p.tp} å bruke.</p><p>Musehjulet zoomer nå kameraet. Våpen bytter du med tallene.</p>`, go); return; }
  hud.menu(`<h2>Teknologitreet er nytt</h2><p>Våpnene dine har du fortsatt. Resten av poengene har du fått tilbake, så du har ${p.tp} å bruke. Du har også fått ${Math.floor(p.bones)} bein til den nye smia, for bølgene du alt har slått.</p>`, go);
}
function newGame(replaces: boolean) {
  const start = (d: B.Difficulty) => () => { settings.diff = d; store.set(SET_KEY, settings); begin(fresh(d), true); };
  hud.menu(`<h2>Hvor vanskelig skal det være?</h2><p>${replaces ? 'Basen du har lagret blir overskrevet. ' : ''}Du kan endre dette underveis i innstillingene.</p>`, [...(Object.keys(B.DIFFICULTY) as B.Difficulty[]).map(d => ({ text: `<b>${B.DIFFICULTY[d].name}</b><small>${B.DIFFICULTY[d].text}</small>`, html: true, main: d === settings.diff, run: start(d) })), { text: 'Tilbake', run: mainMenu }]);
}
const info = (back: () => void) => hud.menu(`<h2>Styring</h2>${CONTROLS}`, [{ text: 'Tilbake', main: true, run: back }]);
function options(back: () => void, inGame = false) {
  const select = (id: string, t: string, v: string, o: string[][]) => `<label>${t}<select id="${id}">${o.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  const range = (id: string, t: string, v: number, min: number, max: number) => `<label>${t}<input type="range" id="${id}" min="${min}" max="${max}" step="0.05" value="${v}"></label>`;
  hud.menu(`<h2>Innstillinger</h2>${range('o-volume', 'Lydstyrke', settings.volume, 0, 1)}${range('o-music', 'Musikk', settings.music, 0, 1)}${range('o-mouse', 'Musefølsomhet', settings.mouse, 0.2, 3)}${range('o-pad', 'Spakfølsomhet', settings.pad, 0.3, 2)}${range('o-dist', 'Avstand til figuren', settings.dist, DIST[0], DIST[1])}
    <label>Snu opp og ned<input type="checkbox" id="o-invert" ${settings.invert ? 'checked' : ''}></label>${select('o-quality', 'Grafikk', settings.quality, [['auto', `Automatisk (nå ${QUALITY[settings.auto].name.toLowerCase()})`], ...Object.entries(QUALITY).map(([k, q]) => [k, q.name])])}<label>Start neste bølge automatisk<input type="checkbox" id="o-next" ${settings.next ? 'checked' : ''}></label><label>Vis bilder i sekundet<input type="checkbox" id="o-fps" ${settings.fps ? 'checked' : ''}></label>${inGame ? select('o-diff', 'Vanskelighetsgrad', sim.diff, Object.entries(B.DIFFICULTY).map(([k, d]) => [k, d.name])) : ''}<br>`, [{ text: 'Tilbake', main: true, run: back }]);
  for (const k of ['volume', 'music', 'mouse', 'pad', 'dist', 'invert', 'fps', 'next'] as const) { const el = document.getElementById('o-' + k) as HTMLInputElement; el.oninput = () => { (settings as any)[k] = el.type === 'checkbox' ? el.checked : +el.value; store.set(SET_KEY, settings); sfx.setVolume(settings.volume); sfx.setMusic(settings.music); }; }
  const gq = document.getElementById('o-quality') as HTMLSelectElement; gq.onchange = () => { settings.quality = gq.value as any; if (gq.value === 'auto') settings.auto = 'hoy'; store.set(SET_KEY, settings); applyQuality(); };
  const gd = document.getElementById('o-diff') as HTMLSelectElement | null; if (gd) gd.onchange = () => { sim.diff = settings.diff = gd.value as B.Difficulty; store.set(SET_KEY, settings); save(); };
}
function pause() {
  if (state !== 'play') return;
  state = 'pause'; input.unlock(); sfx.suspend(true);
  hud.menu(`<h2>Pause</h2><p>${sim.phase === 'build' ? 'Basen er lagret.' : 'Går du til hovedmenyen nå, starter denne bølgen på nytt neste gang.'}</p>`, [{ text: 'Fortsett', main: true, run: play }, { text: 'Styring', run: () => info(again) }, { text: 'Reisekart', run: () => atlas(again) }, { text: 'Dagbok', run: () => diary(again) }, { text: 'Figur', run: () => looks(again) }, { text: 'Innstillinger', run: () => options(again, true) }, { text: 'Lagre til fil', run: exportSave }, { text: 'Hovedmeny', run: mainMenu }]);
  save();
}
const again = () => { state = 'play'; pause(); };
let treeSlot = 0, forgeGun: GunId = 'rifle';
/** Figurens nivå, teknologitreet og våpenplassene. */
function tree(focus?: string) {
  const p = me(); state = 'pause'; input.unlock(); treeSlot = Math.min(treeSlot, p.slots.length - 1);
  hud.panel(treePanel(sim, p, treeSlot, {
    close: play,
    perk: k => { sim.request(ME, 'perk', { key: k }); sfx.play('upgrade'); dirtySave = true; tree(); },
    slot: i => { treeSlot = i; sfx.play('ui'); tree(String(i)); },
    reset: () => { const back = () => tree(); hud.menu('<h2>Nullstille treet?</h2><p>Du får alle poengene tilbake og kan velge på nytt. Våpen du har smidd på, beholder det som er smidd. Bygg som står, blir stående.</p>', [{ text: 'Nullstill', main: true, run: () => { const why = sim.request(ME, 'respec'); if (why) { hud.toast(why); sfx.play('no'); } else sfx.play('sell'); treeSlot = 0; save(); back(); } }, { text: 'Avbryt', run: back }]); hud.back = back; },
    tech: (t: Tech) => {
      if (t.id === 'start') return;
      if (t.gun && sim.owns(p, t.gun)) sim.request(ME, 'equip', { gun: t.gun, slot: treeSlot });
      else { const why = sim.request(ME, 'tech', { id: t.id }); if (why) { sfx.play('no'); return; } if (t.gun && !p.slots.includes(t.gun)) sim.request(ME, 'equip', { gun: t.gun, slot: treeSlot }); if (t.gun) treeSlot = p.slots.indexOf(t.gun); }
      if (t.gun && !p.held && p.slots[treeSlot] === t.gun) sim.request(ME, 'slot', { slot: treeSlot });
      dirtySave = true; events(); tree(t.id);
    },
  }, focus), play, focus);
}
/** Smia: oppgrader våpnene du bærer og utstyret ditt. */
function smithy(focus?: string) {
  const p = me(); state = 'pause'; input.unlock(); if (!p.slots.includes(forgeGun) || !focus) forgeGun = sim.gunId(p);
  const buy = (a: object, f: string) => { const why = sim.request(ME, 'forge', a); if (why) { sfx.play('no'); return; } dirtySave = true; events(); smithy(f); };
  hud.panel(forgePanel(sim, p, forgeGun, { close: play, gun: g => { forgeGun = g; sfx.play('ui'); smithy(g); }, mod: (gun, mod) => buy({ gun, mod }, mod), gear: gear => buy({ gear }, gear) }), play, focus);
}
/** Handelsmannens bod. */
function shop() {
  state = 'pause'; input.unlock();
  hud.panel(shopPanel(sim, me(), { close: play, buy: i => { const why = sim.request(ME, 'buy', { i }); if (why) { sfx.play('no'); return; } dirtySave = true; events(); save(); shop(); } }), play);
}
let page = 'dyr';
function diary(back: () => void) { state = 'pause'; input.unlock(); hud.panel(diaryPanel(sim, me(), page, beastPic, { close: back, tab: t => { page = t; sfx.play('ui'); diary(back); } }), back, page); }
/** Valg av figur og farge. Kameraet står foran figuren så lenge. */
let posing = 0;
function looks(back: () => void, focus?: string) {
  const from = posing || (state === 'menu' ? 1 : 2), done = () => { posing = 0; state = from === 1 ? 'menu' : 'pause'; back(); }, set = () => { store.set(SET_KEY, settings); void view.dress(settings.figure, COLORS[settings.color]?.hue ?? -1); sfx.play('ui'); };
  posing = from; state = 'pause'; hud.panel(looksPanel(settings.figure, settings.color, { close: done, figure: f => { settings.figure = f; set(); looks(back, f); }, color: c => { settings.color = c; set(); looks(back, c); } }), done, focus ?? settings.figure);
}
/** To veier videre for et tårn på nivå 5. */
function specialize(s: Struct) {
  state = 'pause'; input.unlock(); const cost = specCost(s), d = X.SPECS[s.type as B.GunType], poor = sim.scrap < cost;
  hud.menu(`<h2>${B.STRUCTS[s.type].name}: velg spesialisering</h2><p>Koster ${cost} skrap${poor ? `, og du har ${Math.floor(sim.scrap)}` : ''}. Du kan bytte senere for samme pris.</p>`, [...d.map((o, i) => ({ text: `<b>${o.name}${s.spec === i + 1 ? ' (valgt)' : ''}</b><small>${o.text}</small>`, html: true, main: !poor && s.spec !== i + 1 && !i, run: () => { play(); if (act('spec', { id: s.id, n: i + 1 })) { hud.toast(`${B.STRUCTS[s.type].name} er nå ${o.name.toLowerCase()}`, true); save(); } } })), { text: 'Tilbake', run: play }]); hud.back = play;
}
/** Kartet over alle brettene. */
function atlas(back: () => void, text = 'Neste brett åpner når du har slått bølge 10.') {
  state = 'pause'; input.unlock();
  hud.panel(mapPanel(sim, { text, close: back, go: i => {
    const s = STAGES[i], here = () => atlas(back, text), cancel = { text: 'Tilbake', run: here };
    if (!sim.open(i)) { sfx.play('no'); return; }
    if (sim.phase === 'wave') { hud.menu('<h2>Bølgen er i gang</h2><p>Du kan reise når den er slått.</p>', [{ ...cancel, main: true }]); return; }
    const old = sim.bases[i], base = i === sim.stage ? (sim.phase === 'build' ? sim.wave : 0) : old ? old.wave || +(old.structs.length > 0) : 0, go = (fresh: boolean) => () => { const n = sim.travel(i, fresh); sfx.start(); sfx.play('portal'); begin(n, false); save(); };
    if (i === sim.stage && sim.phase === 'build') { hud.menu(`<h2>${s.name}</h2><p>Du er her nå, på bølge ${sim.wave + 1}.</p>`, [{ text: 'Spill videre', main: true, run: play }, ...(base ? [{ text: 'Riv basen og start brettet på nytt', run: go(true) }] : []), cancel]); return; }
    hud.menu(`<h2>${s.name}</h2><p>${s.text}. ${s.waves} bølger, ${s.lanes.length} veier inn.${base ? ` Basen din står på bølge ${(old?.wave ?? base) + 1}.` : ''}</p>`, [{ text: base ? 'Reis til basen' : 'Reis hit', main: true, run: go(false) }, ...(base ? [{ text: 'Start på nytt', run: go(true) }] : []), cancel]);
  } }), back, String(sim.stage));
}
function lost() {
  state = 'pause'; input.unlock(); const back = checkpoint;
  hud.menu(`<h2>Kjernen falt i bølge ${sim.wave + 1}</h2><p>Du får basen tilbake slik den var før bølgen, og ${B.retryBonus(sim.wave)} ekstra skrap til å gjøre noe annerledes.</p>`, [{ text: 'Prøv bølgen på nytt', main: true, run: () => { if (!back) return mainMenu(); const s = Sim.load(back); s.scrap += B.retryBonus(s.wave); begin(s, false); save(); } }, { text: 'Hovedmeny', run: mainMenu }]);
}
function won() {
  state = 'pause'; input.unlock(); const p = me(), old = sim, at = sim.stage, next = at < BONUS - 1 ? at + 1 : at === BONUS ? 0 : sim.open(BONUS) ? BONUS : at, moved = sim.travel(next);
  store.set(SAVE_KEY, moved.save()); // seieren er lagret selv om siden lukkes nå
  const text = at === BONUS ? 'Himmeløya er din, og Solkanonen ligger i sekken.' : at === BONUS - 1 ? (sim.open(BONUS) ? 'Alle ti brettene er slått. Portalen til Himmeløya står åpen.' : `Alle ti brettene er slått. Finn ${PARTS_NEEDED - sim.parts.length} portaldeler til for å åpne bonusbrettet.`) : `Neste brett er ${STAGES[next].name}: ${STAGES[next].text.toLowerCase()}.`;
  const on = () => { old.request(ME, 'endless'); sim = old; play(); save(); hud.message('Endeløs modus', 'Bølgene blir større og større. Hvor langt kommer du?', 5); };
  hud.menu(`<h1>Basen holdt</h1><p>Alle ${sim.waves.length} bølgene på ${sim.info.name} er slått. Du er nivå ${p.level} og har felt ${p.kills} fiender selv. ${text}</p>`, [...(next !== at && at !== BONUS ? [{ text: `Reis til ${STAGES[next].name}`, main: true, run: () => { sfx.play('portal'); begin(moved, false); save(); } }] : []), ...(at !== BONUS ? [{ text: 'Fortsett her i endeløs modus', run: on }] : []), { text: 'Reisekart', main: next === at || at === BONUS, run: () => atlas(won) }, { text: 'Hovedmeny', run: mainMenu }]);
}
function exportSave() {
  const data = sim.phase === 'build' ? sim.save() : checkpoint; if (!data) return;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })); a.download = `dino-defence-bolge-${data.wave + 1}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function importSave() {
  const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
  f.onchange = async () => { try { resume(JSON.parse(await f.files![0].text())); } catch { hud.menu('<h2>Filen kunne ikke leses</h2><p>Velg en fil du har lagret fra Dino Defence.</p>', [{ text: 'Tilbake', main: true, run: mainMenu }]); } };
  f.click();
}
document.addEventListener('pointerlockchange', () => { if (input.locked && state !== 'play') { input.unlock(); return; } if (!input.locked && state === 'play' && input.device === 'kb') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('pagehide', () => { if (begun) save(); }); // ikke fra hovedmenyen, der ligger det bare en tom base
addEventListener('resize', () => engine.resize());

// ---------- Spill ----------
function act(action: string, args?: object, quiet = false): boolean {
  const why = sim.request(ME, action, args);
  if (why && !quiet) { hud.toast(why); sfx.play('no'); }
  if (!why) dirtySave = true;
  return !why;
}
function setBuild(t: B.StructType | null) {
  if (t && !build) { buildYaw = yaw; cursor.x = innerWidth / 2; cursor.y = innerHeight * 0.42; }
  if (!t && build) yaw = buildYaw; if (t !== build) moving = 0;
  build = t; if (t) lastBuild = t;
}
/** Bygget spilleren står ved og ser mot. */
function nearest(ok: (s: Struct) => boolean): Struct | null {
  const p = me(); let best: Struct | null = null, bs = 1e9;
  for (const s of sim.structs.values()) {
    const d = edgeDistance(p.x, p.z, s.x, s.z); if (d > B.REACH || !ok(s)) continue;
    const dx = center(s.x) - p.x, dz = center(s.z) - p.z, l = Math.hypot(dx, dz) || 1, score = d - 2.5 * (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / l;
    if (score < bs) { bs = score; best = s; }
  }
  return best;
}
const groundAt = (sx: number, sy: number) => {
  const ray = scene.createPickingRay(sx, sy, Matrix.Identity(), camera); if (ray.direction.y > -0.02) return null;
  const t = -ray.origin.y / ray.direction.y; return { x: ray.origin.x + ray.direction.x * t, z: ray.origin.z + ray.direction.z * t };
};
const project = (x: number, y: number, z: number) => {
  const v = Vector3.Project(new Vector3(x, y, z), Matrix.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(innerWidth, innerHeight));
  return v.z > 0 && v.z < 1 ? { x: v.x, y: v.y } : null;
};

function swapGun(to: number, dir: number) {
  const p = me(); if (p.dead > 0) return;
  const n = p.slots.length; if (to < 0) { to = p.slot; do to = (to + dir + n) % n; while (!p.slots[to]); if (to === p.slot && !p.held) return; }
  if (to < n) act('slot', { slot: to });
}
function control(dt: number) {
  const p = me(), i = p.input, prompts: [Action, string][] = [];
  const pad = input.device === 'pad', sens = pad ? dt * 3.1 * settings.pad : 0.0022 * settings.mouse, inv = settings.invert ? -1 : 1;
  if (input.hit('pause')) { pause(); return null; }
  if (input.hit('help')) { settings.help = !settings.help; store.set(SET_KEY, settings); }
  if (input.hit('perk')) { tree(); return null; }
  if (input.hit('map')) { atlas(play); return null; }
  if (input.hit('diary')) { diary(play); return null; }
  if (input.hit('fixall') && !p.dead) act('fixall');
  if (input.hit('pet')) act('pet');
  if (input.hit('build') || (build && input.hit('cancel'))) setBuild(build ? null : lastBuild);
  if (input.hit('speed')) { settings.rate = settings.rate % 3 + 1; store.set(SET_KEY, settings); sfx.play('ui'); }
  if (input.hit('auto')) { settings.next = !settings.next; store.set(SET_KEY, settings); sfx.play('ui'); if (!settings.next) countdown = -1; else if (sim.wave > 0 && sim.phase === 'build') countdown = 10; }
  if (sim.phase === 'build' && countdown >= 0 && !build) countdown -= dt; // står stille mens man bygger
  if (sim.phase === 'build' && (input.hit('start') || (countdown < 0 && countdown > -1))) { countdown = -1; save(); checkpoint = sim.save(); act('start'); }
  if (p.dead > 0) setBuild(null);
  if (!build) for (const [n, k] of X.ABILITY_ORDER.entries()) if (input.digit === 5 + n || input.hit((['ab1', 'ab2', 'ab3'] as const)[n])) { act('ability', { k, x: view.aimAt.x, z: view.aimAt.z }); input.digit = 0; }
  if (!build && !p.dead) {
    if (input.hit('roll')) act('roll', {}, true); if (input.hit('melee') && !p.held) act('melee', {}, true); if (input.hit('swapthrow')) { act('swapthrow'); sfx.play('ui'); }
    if (input.hit('throw')) act('throw', { x: view.aimAt.x, z: view.aimAt.z });
    if (input.hit('fire') && !p.held && sim.clip(p) < 1 && !p.reload) act('melee', {}, true);
  }
  if (build && input.hit('undo')) { moving = 0; if (act('undo')) hud.toast('Angret', true); }
  if (!build && (input.digit || input.hit('swap'))) swapGun(input.digit ? input.digit - 1 : -1, 1);
  // Hjulet flytter kameraet nærmere eller lenger unna. Valget huskes.
  if (!build && input.wheel) { settings.dist = Math.max(DIST[0], Math.min(DIST[1], settings.dist * (input.wheel > 0 ? 1.12 : 0.893))); clearTimeout(distT); distT = window.setTimeout(() => store.set(SET_KEY, settings), 400); }
  const aiming = !build && input.down('aim');
  let sign: Struct | null = null, onEnemy = false, tip = '', bad = false;

  if (build) {
    // Musen flytter en peker. Høyre museknapp, skjermkanten eller høyre spak dreier kameraet.
    if (pad) { buildYaw -= input.look.x * sens; cursor.x = innerWidth / 2; cursor.y = innerHeight * 0.42; }
    else if (input.down('aim')) buildYaw -= input.look.x * sens;
    else {
      cursor.x += input.look.x * settings.mouse; cursor.y += input.look.y * settings.mouse;
      if (cursor.x < 0 || cursor.x > innerWidth) buildYaw -= Math.sign(cursor.x) * Math.min(60, Math.abs(cursor.x < 0 ? cursor.x : cursor.x - innerWidth)) * 0.0022;
      cursor.x = Math.max(0, Math.min(innerWidth, cursor.x)); cursor.y = Math.max(0, Math.min(innerHeight, cursor.y));
    }
    const n = (pad ? (input.hit('next') ? 1 : 0) - (input.hit('prev') ? 1 : 0) : input.wheel), o = B.BUILD_ORDER.filter(t => sim.unlocked(t)), over = pad ? null : hud.slotAt(cursor.x, cursor.y);
    if (over && input.hit('place')) { setBuild(over); sfx.play('ui'); }
    if (n || input.digit) moving = 0;
    if (n) { setBuild(o[(o.indexOf(build) + Math.sign(n) + o.length) % o.length]); sfx.play('ui'); }
    if (input.digit && o[input.digit - 1]) { setBuild(o[input.digit - 1]); sfx.play('ui'); }
    const g = groundAt(cursor.x, cursor.y); cell = g && !over ? { x: toCell(g.x), z: toCell(g.z) } : null;
    if (cell) {
      const s = sim.structAt(cell.x, cell.z), lifted = moving ? sim.structs.get(moving) : undefined; if (moving && !lifted) moving = 0;
      if (lifted) {
        const why = s === lifted ? 'Velg et nytt sted' : sim.whyNot(lifted.type, cell.x, cell.z, true), name = B.STRUCTS[lifted.type].name.toLowerCase(); bad = !!why && s !== lifted;
        tip = `${why || `${hud.key('place')}Flytt ${name} hit`} &nbsp; ${hud.key('move')}Avbryt`;
        if (input.hit('move')) { moving = 0; sfx.play('ui'); } else if (input.hit('place') && act('move', { id: moving, x: cell.x, z: cell.z })) moving = 0;
      } else if (s) {
        const d = B.STRUCTS[s.type], up = sim.upgradeCost(s);
        tip = `${d.name}, nivå ${s.lvl}, ${Math.ceil(s.hp)} liv &nbsp; ` + (s.lvl < B.MAX_LEVEL ? `${hud.key('upgrade')}Oppgrader for ${up} &nbsp; ` : '') + `${hud.key('sell')}Selg for ${sim.sellValue(s)}` + (sim.phase === 'build' ? ` &nbsp; ${hud.key('move')}Flytt` : '');
        if (input.hit('move') && sim.phase === 'build') { moving = s.id; sfx.play('detach'); }
        if (input.hit('upgrade')) act('upgrade', { id: s.id });
        else if (input.hit('sell') || (pad && input.hit('down'))) act('sell', { id: s.id });
      } else {
        const why = sim.whyNot(build, cell.x, cell.z); bad = !!why;
        tip = why || `${hud.key('place')}Bygg ${B.STRUCTS[build].name.toLowerCase()} for ${B.STRUCTS[build].cost}`;
        // Hold inne for å trekke en rekke med murer.
        if (input.hit('place') || (B.isWall(build) && !why && input.down('place'))) act('place', { type: build, x: cell.x, z: cell.z });
      }
    }
  } else {
    cell = null;
    // Kameraet går tregere når siktet er over en fiende med controller.
    const o = camera.position, d = dirOf(yaw, pitch), aim = sim.ray(o.x, o.y, o.z, d.x, d.y, d.z, 70, pad ? 0.35 : 0);
    onEnemy = !!aim.e;
    const slow = (pad && aim.e ? 0.45 : 1) * (aiming ? 0.6 : 1);
    yaw -= input.look.x * sens * slow; pitch = Math.max(-1.1, Math.min(0.75, pitch - input.look.y * sens * slow * inv * (pad ? 0.75 : 1)));
    if (input.hit('reload')) act('reload', {}, true);
    if (input.hit('drop') && p.held) { act('drop'); return { prompts, onEnemy, tip, bad, aiming, sign }; }
    if (p.held && !p.held.ammo) prompts.push(['drop', 'Tomt! Slipp det, eller sett det tilbake på tårnet']); else if (p.held) prompts.push(['drop', pad ? 'Slipp våpenet' : 'Slipp våpenet, eller trykk 1 til 3 for ditt eget']);
    if (!p.dead) {
      const item = [...sim.items.values()].find(t => Math.hypot(t.x - p.x, t.z - p.z) < B.REACH);
      const t = nearest(s => s.type === 'gate' || s.gun || (B.isGun(s.type) && p.held?.type === s.type)), go = (text: string, action: string, id: number) => { prompts.unshift(['interact', text]); if (input.hit('interact')) act(action, { id }); };
      const name = t ? B.STRUCTS[t.type].name.toLowerCase() : '';
      const trade = atTrader(sim, p); if (trade && !item) { prompts.unshift(['interact', 'Handle med handelsmannen']); if (input.hit('interact')) { shop(); return null; } }
      const F = sim.grid.forge, O = sim.grid.portal, td = t ? edgeDistance(p.x, p.z, t.x, t.z) : 9, place = (o: { x: number; z: number }) => Math.max(0, Math.hypot(p.x - o.x, p.z - o.z) - 1.6);
      if (trade && !item) { /* boden går først */ }
      else if (sim.atForge(p) && place(F) < td) { prompts.unshift(['interact', 'Bruk smia']); if (input.hit('interact')) { smithy(); return null; } }
      else if (sim.atPortal(p) && place(O) < td) { const full = sim.parts.length >= PARTS_NEEDED; prompts.unshift(['interact', full ? 'Gå inn i portalen' : `Portalen mangler deler (${sim.parts.length} av ${PARTS_NEEDED}). Se reisekartet`]); if (input.hit('interact')) { atlas(play, full ? 'Portalen er åpen, og Himmeløya venter.' : 'Portalen åpner når du har funnet åtte deler. De ligger gjemt på brettene og lyser opp mot himmelen.'); return null; } }
      else if (item) go(`${p.held ? 'Bytt til' : 'Plukk opp'} ${B.WEAPONS[item.gun.type].name.toLowerCase()}`, 'pickup', item.id);
      else if (t?.type === 'gate') go(t.open ? 'Lukk porten' : 'Åpne porten', 'toggle', t.id);
      else if (t?.gun) go(`${p.held ? 'Bytt til' : 'Ta'} ${name}`, 'detach', t.id);
      else if (t) go('Sett våpenet tilbake', 'attach', t.id);
      // Tårn og porter går foran murer, så man ikke bruker skrap på feil ting.
      const u = nearest(o => !B.isWall(o.type) && o.lvl < B.MAX_LEVEL) ?? nearest(o => o.lvl < B.MAX_LEVEL);
      sign = u ?? nearest(o => B.isGun(o.type) || B.isSupport(o.type));
      if (u && u.lvl < B.MAX_LEVEL) {
        if (input.hit('upgrade')) act('upgrade', { id: u.id });
      } else if (sign && B.isGun(sign.type) && input.hit('upgrade')) { specialize(sign); return null; }
    }
  }
  const fix = !build && !p.dead ? nearest(s => s.hp < sim.structHp(s) - 0.5) : null;
  if (fix) prompts.push(['repair', `Hold for å reparere ${B.STRUCTS[fix.type].name.toLowerCase()}`]);

  { const c = !build && sim.phase === 'build' && !p.dead ? Math.ceil(fixCost(sim)) : 0; if (c > 3) prompts.push(['fixall', `Reparer alt for ${c} skrap`]); }

  // Input til spillreglene
  const view_ = build ? buildYaw : yaw, m = input.move, s = Math.sin(view_), c = Math.cos(view_), wx = s * m.y - c * m.x, wz = c * m.y + s * m.x;
  i.mx = wx; i.mz = wz; i.sprint = input.down('sprint') && m.y > -0.2; i.jump = !build && input.down('jump');
  i.fire = !build && input.down('fire'); i.repair = fix && input.down('repair') ? fix.id : 0; i.assist = pad ? 0.3 : 0.06;
  if (build) { if (Math.hypot(m.x, m.y) > 0.1) i.yaw = Math.atan2(wx, wz); } else if (i.sprint && !i.fire && !aiming && Math.hypot(m.x, m.y) > 0.1 && !p.reload) i.yaw = Math.atan2(wx, wz); else i.yaw = yaw;
  return { prompts, onEnemy, tip, bad, aiming, sign };
}
const dirOf = (y: number, p: number) => new Vector3(Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p));
const solidAt = (x: number, z: number, y: number) => { const cx = toCell(x), cz = toCell(z); return (isCore(cx, cz) && y < 4) || (y < 2 && sim.solidPoint(x, z)) || (sim.grid.blocked(cx, cz) && y < 3.5); };

const DIST = [2.6, 16]; let far = settings.dist, distT = 0;
function moveCamera(dt: number, aiming: boolean) {
  const k = 1 - Math.exp(-dt * 9); lift += ((build ? 1 : 0) - lift) * k; zoom += ((aiming ? 1 : 0) - zoom) * (1 - Math.exp(-dt * 14));
  view.kick *= Math.exp(-dt * 10); const d = dirOf(yaw, pitch + view.kick), side = 1.25, px = view.px - Math.cos(yaw) * side, pz = view.pz + Math.sin(yaw) * side, py = view.py + 1.95;
  far += (settings.dist - far) * (1 - Math.exp(-dt * 12)); let dist = far - zoom * (far - Math.min(far, 2.8));
  for (let t = 0.4; t < dist; t += 0.2) if (solidAt(px - d.x * t, pz - d.z * t, py - d.y * t)) { dist = Math.max(0.5, t - 0.3); break; }
  const near = new Vector3(px - d.x * dist, Math.max(0.35, py - d.y * dist), pz - d.z * dist);
  const bd = dirOf(buildYaw, -0.98), high = new Vector3(view.px - bd.x * 19, 1 - bd.y * 19, view.pz - bd.z * 19);
  const e = lift * lift * (3 - 2 * lift), pos = Vector3.Lerp(near, high, e), dir = Vector3.Lerp(d, bd, e).normalize();
  const sh = view.shake * view.shake * 0.5; pos.x += (Math.random() - 0.5) * sh; pos.y += (Math.random() - 0.5) * sh;
  camera.position.copyFrom(pos); camera.setTarget(pos.add(dir)); camera.fov = 0.95 - zoom * (sim.weapon(me()).zoom ?? 0.25); camera.getViewMatrix(true);
}
function aimInput(aiming: boolean) { // siktestrålen starter ved spilleren, slik at det bak ryggen aldri treffes
  const p = me(), d = dirOf(yaw, pitch), o = camera.position, skip = Math.max(0, (view.px - o.x) * d.x + (view.py + 1.4 - o.y) * d.y + (view.pz - o.z) * d.z);
  Object.assign(p.input, { ox: o.x + d.x * skip, oy: o.y + d.y * skip, oz: o.z + d.z * skip, dx: d.x, dy: d.y, dz: d.z }); void aiming;
}
function marks() {
  const on = !!(build && cell), g = view.ghost, s = cell && sim.structAt(cell.x, cell.z);
  view.area.setEnabled(!!build); g.setEnabled(on && !s); view.mark.setEnabled(on); view.ring.setEnabled(false);
  if (!on) return;
  const x = center(cell!.x), z = center(cell!.z), why = s ? '' : sim.whyNot(build!, cell!.x, cell!.z);
  if (moving) { const m = sim.structs.get(moving); if (m) { const free = s ? s !== m : false, no = s ? free : !!sim.whyNot(m.type, cell!.x, cell!.z, true); g.setEnabled(!s); g.position.set(x, 0.86, z); g.scaling.y = 1; view.mark.position.set(x, 0, z); view.ghostMat.emissiveColor = Color3.FromHexString(no ? '#e0573d' : '#7fe3f5'); return; } }
  g.position.set(x, 0.86, z); view.mark.position.set(x, 0, z); view.ghostMat.emissiveColor = Color3.FromHexString(why ? '#e0573d' : '#7fe08a');
  const type = s ? s.type : build!; g.scaling.y = B.isTrap(type) ? 0.2 : 1; if (B.isTrap(type)) g.position.y = 0.2; if (B.STRUCTS[type].range && type !== 'fence') { const r = B.isGun(type) ? sim.range(s ?? { type, lvl: 1 } as Struct) : B.STRUCTS[type].range!; view.ring.setEnabled(true); view.ring.position.set(x, 0.12, z); view.ring.scaling.set(r, 1, r); }
}
function events() {
  for (const e of sim.drain()) {
    view.event(e, ME);
    if (e.t === 'wave') { const l = [...new Set(sim.waveAt(e.n - 1).map(g => sim.grid.names[g.lane]))]; hud.message(`Bølge ${e.n}`, `${sim.skyNow() === 'natt' ? 'Natten faller på. ' : sim.skyNow() === 'uvær' ? 'Uværet er over oss. ' : ''}De kommer fra ${l.length > 1 ? l.slice(0, -1).join(', ') + ' og ' + l.at(-1) : l[0]}`); }
    if (e.t === 'spawn' && B.ENEMIES[e.type as B.EnemyType].boss) { hud.intro(B.ENEMIES[e.type as B.EnemyType].name, X.BOOK[e.type as B.EnemyType].replace(/^Sjef\. /, '')); sfx.play('intro'); }
    if (e.t === 'phase') hud.message(e.n === 2 ? 'Kongeøgla kaller på flokken' : 'Kongeøgla er rasende', 'Skjoldet varer i fire sekunder', 3);
    if (e.t === 'quest') hud.award('Oppdrag fullført', `+${e.scrap} skrap og ${e.bones} bein`); if (e.t === 'questfail') hud.toast('Oppdraget røk');
    if (e.t === 'award' && e.pid === ME) { const a = X.ACHIEVEMENTS.find(q => q.id === e.id)!; hud.award(`Prestasjon: ${a.name}`, `${a.text}. +${X.ACH_BONES} bein`); }
    if (e.t === 'hatched') setTimeout(() => hud.message('Egget har klekket!', `Du har fått en tam dinosaur. ${input.label('pet')} ber den følge eller vente`, 6), 4200);
    if (e.t === 'trader') setTimeout(() => { if (sim.trader) hud.toast('Handelsmannen står ved smia', true); }, 1500); if (e.t === 'bought') hud.toast(`Kjøpt: ${X.OFFERS[e.k as X.OfferId].name.toLowerCase()}`, true);
    if (e.t === 'fixed') hud.toast(e.all ? `Alt er reparert for ${e.cost} skrap` : `Reparerte så langt skrapet rakk (${e.cost})`, true); if (e.t === 'pet') hud.toast(e.stay ? 'Dyret venter her' : 'Dyret følger deg', true); if (e.t === 'petdown') hud.toast('Dyret ditt er nede og hviler'); if (e.t === 'fled') hud.toast('Den gyldne dinosauren stakk av');
    if (e.t === 'cleared' && settings.next) countdown = 10;
    if ((e.t === 'detach' || e.t === 'pickup') && e.pid === ME) hud.toast(`Du holder nå: ${sim.weapon(me()).name}`, true);
    if (e.t === 'upgraded') { const s = sim.structs.get(e.id); if (s) hud.toast(`${B.STRUCTS[s.type].name} er nå nivå ${s.lvl}${s.lvl === 5 && B.isGun(s.type) ? ' og skyter flere skudd om gangen' : ''}`, true); }
    if (e.t === 'cleared') { hud.message('Bølgen er slått', `+${e.bonus} skrap${e.tp ? ` og ${e.tp} teknologipoeng` : ''}${e.opened >= 0 ? `. ${STAGES[e.opened].name} er åpnet, trykk M for reisekartet` : ''}`, e.opened >= 0 ? 7 : 4); save(); }
    if (e.t === 'part') { hud.message(e.n >= PARTS_NEEDED ? 'Portalen er hel' : `Portaldel ${e.n} av ${PARTS_NEEDED}`, e.n >= PARTS_NEEDED ? 'Gå til portalen for å komme til Himmeløya' : 'Du fikk også 25 bein', 5); save(); dirtySave = true; }
    if (e.t === 'level' && e.pid === ME) hud.toast(`Nivå ${e.level}! Trykk ${input.label('perk')} for ferdighet og teknologi`, true);
    if (e.t === 'phit' && e.pid === ME) hud.hit();
    if (e.t === 'pdead' && e.pid === ME) input.end();
    if (e.t === 'destroyed') hud.toast(`${B.STRUCTS[e.type as B.StructType].name} ble ødelagt`);
    if (e.t === 'respawn' && e.pid === ME) prev = { x: me().x, y: 0, z: me().z };
    if (e.t === 'lost') setTimeout(lost, 900);
    if (e.t === 'won') setTimeout(won, 1800);
  }
}
let turnT = 0;
function frame(dt: number) {
  input.building = !!build; input.inMenu = state !== 'play';
  input.poll();
  let ui: ReturnType<typeof control> = null;
  if (state === 'play') {
    ui = control(dt);
    if (state === 'play') {
      const k = sim.phase === 'wave' ? settings.rate : 1; // farten gjelder bare under bølgen
      scene.animationTimeScale = k; aimInput(!!ui?.aiming); acc = Math.min(acc + dt * k, 0.1 * k);
      while (acc >= STEP) { const p = me(); prev = { x: p.x, y: p.y, z: p.z }; sim.tick(STEP); acc -= STEP; }
      events();
    }
  } else hud.navigate(input);
  const live = state === 'play';
  { const near = [...sim.enemies.values()], boss = near.some(e => B.ENEMIES[e.type].boss); sfx.mood = { on: state !== 'menu', heat: sim.phase !== 'wave' ? 0.05 : Math.min(1, 0.32 + near.length * 0.035 + (sim.coreHp < sim.coreMax() * 0.5 ? 0.2 : 0)), boss, night: view.extras.night, storm: view.extras.storm, stage: sim.stage }; }
  view.update(live ? dt * (sim.phase === 'wave' ? settings.rate : 1) : 0, acc / STEP, prev, ME, !!ui?.aiming);
  if (posing) { const a = view.pyaw + Math.sin(performance.now() / 2600) * 0.5, x = view.px + Math.sin(a) * 4.2, z = view.pz + Math.cos(a) * 4.2; camera.position.set(x, 1.9, z); camera.setTarget(new Vector3(view.px - Math.cos(a) * -1.1, 1.15, view.pz + Math.sin(a) * -1.1)); camera.fov = 0.8; }
  else if (state === 'menu') { turnT += dt * 0.05; camera.position.set(Math.sin(turnT) * 27, 13, Math.cos(turnT) * 27); camera.setTarget(new Vector3(0, 2, 0)); camera.fov = 0.95; }
  else if (live) moveCamera(dt, !!ui?.aiming);
  marks();
  sfx.listener = { x: view.px, z: view.pz, yaw: build ? buildYaw : yaw };
  hud.update(live ? dt : 0, sim, me(), { build, tip: ui?.tip ?? '', bad: !!ui?.bad, prompts: ui?.prompts ?? [], onEnemy: !!ui?.onEnemy, cursor: build && input.device === 'kb' ? cursor : null, yaw: build ? buildYaw : yaw, help: settings.help, sign: ui?.sign ?? null, rate: settings.rate, next: settings.next, countdown }, project);
  if (live && dirtySave && (saveT += dt) > 2) { saveT = 0; save(); }
  input.end();
}
view.load(f => hud.loading(f)).then(async () => {
  applyQuality(); camera.position.set(0, 9, 26); camera.setTarget(new Vector3(0, 2, 0)); view.warm(true);
  for (const t = performance.now(); performance.now() - t < 6000;) { scene.render(); if (scene.isReady()) break; await new Promise(r => setTimeout(r, 30)); }
  view.warm(false); mainMenu();
  engine.runRenderLoop(() => { pace(engine.getDeltaTime()); frame(Math.min(engine.getDeltaTime() / 1000, 0.1)); scene.render(); });
}).catch(e => { console.error(e); document.getElementById('load')!.textContent = 'Spillet kunne ikke lastes. Prøv å oppdatere siden, eller bruk en nyere nettleser.'; });

if (DEV) Object.assign(window, { game: { get sim() { return sim; }, view, input, engine, scene, camera, begin, fresh, emptyInput, settings, applyQuality, look: (y: number, p: number) => { yaw = buildYaw = y; pitch = p; }, setBuild, setTwist, tree, smithy, atlas, shop, diary, looks, specialize, hud, sfx, beastPic, act, gunPic, buildPic, get state() { return state; } } });
