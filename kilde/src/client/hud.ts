/** Alt av tekst og menyer over 3D-bildet. */
import * as B from '../core/balance.ts';
import { gunDef, TECH, titleFor } from '../core/arsenal.ts';
import { cellX, cellZ, center } from '../core/grid.ts';
import { BONUS, PARTS_NEEDED } from '../core/stages.ts';
import { buildPic, icon } from './icons.ts';
import type { Open } from './panels.ts';
import { THEMES } from './themes.ts';
import * as X from '../core/extras.ts';
import { specCost } from '../core/world.ts';
import type { Player, Sim, Struct } from '../core/sim.ts';
import type { Action, Input } from './input.ts';

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
export interface MenuButton { text: string; html?: boolean; main?: boolean; run: () => void }
const PLURAL: Record<B.EnemyType, string> = { raptor: 'raptorer', raider: 'inntrengere', trike: 'triceratopser', trex: 'T-rexer', ptero: 'flygeøgler', digger: 'gravere', stego: 'stegosauruser', apato: 'langhalser', spitter: 'spyttere', alpha: 'flokkledere', gold: 'gyldne dinosaurer', king: 'kongeøgler' };

export class Hud {
  private cache = new Map<string, string>();
  private msgT = 0; private toastT = 0; private hurt = 0; private mapT = 0;
  private nums: { el: HTMLElement; t: number; x: number; y: number; z: number }[] = [];
  private mapBase: HTMLCanvasElement | null = null; private mapOf = -1;
  menuOpen = true;
  private sel = 0;
  /** Lukker menyen med samme knapp som åpnet den. */
  back: (() => void) | null = null;
  constructor(private input: Input) {}
  show(on: boolean) { $('hud').classList.toggle('hide', !on); }
  private set(id: string, html: string) { if (this.cache.get(id) !== html) { this.cache.set(id, html); $(id).innerHTML = html; } }
  private width(id: string, f: number) { const v = (Math.max(0, Math.min(1, f)) * 100).toFixed(1) + '%'; if (this.cache.get('w' + id) !== v) { this.cache.set('w' + id, v); $(id).style.width = v; } }
  key(a: Action) { return `<span class="key">${this.input.label(a)}</span>`; }

  /** Fast tasteoversikt, som følger situasjonen og styringen som er i bruk. */
  private help(sim: Sim, p: Player, build: boolean, on: boolean) {
    const kb = this.input.device === 'kb', row = ([k, t]: string[]) => `<div><span class="key">${k}</span>${t}</div>`;
    const guns = [...sim.structs.values()].some(s => B.isGun(s.type)), first = sim.phase === 'build' && sim.wave === 0;
    let h = '';
    if (first) {
      const step = guns ? (build ? 3 : 4) : build ? 2 : 1;
      const steps = [`Trykk ${this.key('build')} for å bygge`, kb ? `${this.key('place')} på stien foran deg` : `Trykk ${this.key('place')} for å sette ned tårnet`, `Trykk ${this.key('build')} når du er ferdig`, `Trykk ${this.key('start')} for å starte bølgen`];
      h += '<h4>Slik kommer du i gang</h4>' + steps.map((t, i) => `<div class="step ${i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''}"><i>${i + 1 < step ? '✓' : i + 1}</i><span>${t}</span></div>`).join('');
    }
    if (on) {
      const rows = build ? (kb
        ? [['1–9', 'Velg det du vil bygge'], ['Hjulet', 'Bla gjennom alt'], ['Venstreklikk', 'Sett ned'], ['Høyreklikk', 'Hold og dra for å snu'], ['U', 'Oppgrader det du peker på'], ['X', 'Selg det du peker på'], ['C', 'Flytt det du peker på'], ['Z', 'Angre'], ['B', 'Avslutt bygging']]
        : [['LB RB', 'Velg hva du bygger'], ['A', 'Sett ned'], ['▶', 'Oppgrader det du sikter på'], ['▼', 'Selg det du sikter på'], ['R3', 'Flytt det du sikter på'], ['L3', 'Angre'], ['Y', 'Avslutt bygging']])
        : (kb
          ? [['B', 'Bygg murer, porter og tårn'], ['WASD', 'Gå'], ['Shift', 'Løp'], ['Venstreklikk', 'Skyt'], ['Høyreklikk', 'Sikt'], ['Hjulet', 'Zoom inn og ut'], ['R', 'Lad om'], ['1–3', 'Bytt våpen'], ['E', 'Ta tårnvåpen, port, smie'], ['U', 'Oppgrader det du står ved'], ['F', 'Hold for å reparere'], ['J', 'Reparer alt (byggetid)'], ['Q', 'Slå i nærkamp'], ['Z', 'Bytt kastevåpen'], ['T', 'Teknologitreet'], ['M', 'Reisekart'], ['L', 'Dagbok'], ['Esc', 'Pause']]
          : [['Y', 'Bygg murer, porter og tårn'], ['RT', 'Skyt'], ['LT', 'Sikt'], ['RB', 'Lad om'], ['▼', 'Bytt våpen'], ['X', 'Ta tårnvåpen, port, smie'], ['▶', 'Oppgrader det du står ved'], ['LB', 'Hold for å reparere'], ['LB+B', 'Slå i nærkamp'], ['LB+▼', 'Bytt kastevåpen'], ['LB+Y', 'Reparer alt'], ['◀', 'Teknologitreet'], ['R3', 'Fart 1x til 3x'], ['Meny', 'Pause']]);
      h += `<h4>${build ? 'Taster i byggemodus' : 'Taster'}</h4>` + rows.map(row).join('');
    }
    h += `<div class="off">${this.key('help')}${on ? 'Skjul tastene' : 'Vis tastene'}</div>`;
    this.set('help', h);
    const show = !build && !p.dead; $('buildbtn').classList.toggle('hide', !show); if (show) this.set('buildbtn', `${this.key('build')}Bygg`);
  }
  message(title: string, text = '', time = 3) { this.set('msg', `<b>${esc(title)}</b><span>${esc(text)}</span>`); $('msg').style.opacity = '1'; this.msgT = time; }
  toast(text: string, good = false) { $('toast').classList.toggle('good', good); this.set('toast', esc(text)); $('toast').style.opacity = '1'; this.toastT = 1.6; }
  hit() { this.hurt = 1; }
  /** Beskjeder som kommer én om gangen øverst til venstre: prestasjoner og oppdrag. */
  award(title: string, text: string) { this.queue.push(`<b>${esc(title)}</b><span>${esc(text)}</span>`); }
  private queue: string[] = []; private awardT = 0; private introT = 0; private bossId = 0; private bossF = 1;
  /** Sjefen presenteres med svarte striper og navn. */
  intro(name: string, text: string) { this.set('intro', `<div><small>Sjef</small><b>${esc(name)}</b><span>${esc(text)}</span></div>`); $('intro').classList.add('on'); this.introT = 3.4; }
  clearIntro() { this.introT = 0; $('intro').classList.remove('on'); this.queue = []; this.awardT = 0; $('award').classList.remove('on'); }
  /** Tekst som svever opp fra et punkt i verden. */
  note(text: string, x: number, y: number, z: number, look: string) {
    let o = this.nums.find(q => q.t <= 0); if (!o) { if (this.nums.length > 34) return; const el = document.createElement('div'); $('nums').append(el); o = { el, t: 0, x, y, z }; this.nums.push(o); }
    Object.assign(o, { t: 1.3, x, y, z }); o.el.className = 'dmg note ' + look; o.el.textContent = text;
  }
  private extras(dt: number, sim: Sim, p: Player, build: boolean, inTower: boolean) {
    if ((this.introT -= dt) < 0) $('intro').classList.remove('on');
    if ((this.awardT -= dt) < 0) { const q = this.queue.shift(); if (q) { this.set('award', q); $('award').classList.add('on'); this.awardT = 3.6; } else $('award').classList.remove('on'); } else if (this.awardT < 0.5) $('award').classList.remove('on');
    let boss = sim.enemies.get(this.bossId); if (!boss) { boss = [...sim.enemies.values()].filter(e => B.ENEMIES[e.type].boss).sort((a, b) => b.max - a.max)[0]; this.bossId = boss?.id ?? 0; this.bossF = 1; }
    $('boss').classList.toggle('hide', !boss); if (boss) { const f = Math.max(0, boss.hp / boss.max); this.bossF += (f - this.bossF) * Math.min(1, dt * 2.2); const more = [...sim.enemies.values()].filter(e => B.ENEMIES[e.type].boss).length - 1; this.set('boss', `<div class="row"><b>${B.ENEMIES[boss.type].name}${boss.elite ? ' med krone' : ''}</b><span>${boss.ward > 0 ? 'Skjold!' : more > 0 ? `og ${more} til` : boss.type === 'king' ? `Fase ${boss.stage + 1} av 3` : ''}</span></div><div class="bar ${boss.ward > 0 ? 'ward' : ''}"><u style="width:${(this.bossF * 100).toFixed(1)}%"></u><i style="width:${(f * 100).toFixed(1)}%"></i>${boss.type === 'king' ? '<s style="left:33%"></s><s style="left:66%"></s>' : ''}</div>`); }
    const hot = (on: boolean, wait: number, max: number, a: Action, ico: string, sub: string, title: string) => `<div class="ab ${on ? '' : 'lock'} ${on && wait <= 0 ? 'ready' : ''}" title="${title}" style="--f:${max ? Math.round(wait / max * 100) : 0}%">${icon(ico)}<span>${sub}</span><u>${this.input.label(a)}</u></div>`, pic: Record<X.ThrowId, string> = { frag: 'blast', molotov: 'flame', flare: 'star' }, ai: Record<X.AbilityId, string> = { cry: 'flag', strike: 'dmg', shield: 'lock' };
    $('abil').classList.toggle('hide', build || p.dead > 0);
    this.set('abil', hot(true, p.rollCd, X.ROLL.wait, 'roll', 'speed', 'Rull', 'Rull unna') + hot(p.throws[p.throwSel] > 0, 0, 0, 'throw', pic[p.throwSel], `${X.THROWS[p.throwSel].name} ${p.throws[p.throwSel]}`, X.THROWS[p.throwSel].text) + X.ABILITY_ORDER.map((k, i) => { const d = X.ABILITIES[k], on = p.level >= d.level, w = p.abil[k] ?? 0; return hot(on, w, d.wait, (['ab1', 'ab2', 'ab3'] as const)[i], ai[k], on ? (w > 0 ? `${Math.ceil(w)} s` : d.name) : `Nivå ${d.level}`, d.text); }).join('')); void inTower;
    const q = sim.quest; this.set('quest', q && sim.phase === 'wave' ? `<h4>Oppdrag</h4><div class="${q.done ? 'ok' : q.fail ? 'no' : ''}">${q.done ? '✓ ' : q.fail ? '✕ ' : ''}${X.QUESTS[q.k].text(q.need)}${q.done || q.fail || q.need < 2 ? '' : ` <b>${Math.min(q.n, q.need)}/${q.need}</b>`}</div>` : ''); $('quest').classList.toggle('hide', !q || sim.phase !== 'wave');
    const t = p.pet; this.set('pet', t ? (t.down > 0 ? `<span>Dyret hviler</span><b>${Math.ceil(t.down)} s</b>` : `<span>Dyret ditt ${t.stay ? 'venter' : 'følger deg'}</span><b>${this.key('pet')}</b><div class="bar"><i style="width:${(t.hp / (X.PET.hp * X.power(p.level)) * 100).toFixed(0)}%"></i></div>`) : ''); $('pet').classList.toggle('hide', !t);
  }
  number(x: number, y: number, z: number, n: number, crit: boolean) {
    let o = this.nums.find(q => q.t <= 0);
    if (!o) { if (this.nums.length > 26) return; const el = document.createElement('div'); $('nums').append(el); o = { el, t: 0, x, y, z }; this.nums.push(o); }
    Object.assign(o, { t: 0.7, x: x + (Math.random() - 0.5) * 0.6, y: y + 0.3, z }); o.el.className = 'dmg' + (crit ? ' crit' : ''); o.el.textContent = String(Math.max(1, Math.round(n)));
  }

  update(dt: number, sim: Sim, p: Player, ui: { build: B.StructType | null; tip: string; bad: boolean; prompts: [Action, string][]; onEnemy: boolean; cursor: { x: number; y: number } | null; yaw: number; help: boolean; sign: Struct | null; rate: number; next: boolean; countdown: number }, project: (x: number, y: number, z: number) => { x: number; y: number } | null) {
    if ((this.msgT -= dt) < 0) $('msg').style.opacity = '0';
    this.extras(dt, sim, p, !!ui.build, !!p.held); if ((this.toastT -= dt) < 0) $('toast').style.opacity = '0';
    this.hurt = Math.max(0, this.hurt - dt * 2); $('hurt').style.opacity = String(Math.max(this.hurt, p.hp < 35 && !p.dead ? 0.35 : 0));
    this.set('scrap', `<span>${Math.floor(sim.scrap)}</span><small>skrap</small><em>${icon('bone')}${Math.floor(p.bones)}</em>`);
    const total = sim.waves.length, sky = sim.endless || sim.wave < total ? X.skyFor(sim.stage, sim.wave + 1) : 'dag', firstWave = (t: B.EnemyType) => (sim.stage ? -1 : sim.waves.findIndex(w => w.some(g => g.type === t))), way = (l: number) => sim.grid.names[l], left = sim.queue.length + sim.enemies.size;
    this.set('wave', sim.phase === 'wave' ? `Bølge ${sim.wave + 1}${sim.endless ? '' : ` av ${total}`}${sky === 'natt' ? ' · natt' : sky === 'uvær' ? ' · uvær' : ''}` : `Byggetid`);
    this.set('corehp', `Kjerne ${Math.ceil(sim.coreHp)}`); this.width('core', sim.coreHp / sim.coreMax());
    this.set('status', sim.phase === 'wave' ? `${left} ${left === 1 ? 'fiende' : 'fiender'} igjen` : `${sim.info.name} · ${sim.endless ? `endeløs, ${sim.wave} bølger klart` : `${sim.wave} av ${total} bølger klart`}`);
    const next = sim.phase === 'build' ? `<h4>Neste: bølge ${sim.wave + 1}</h4>` + (sky === 'natt' ? '<div class="sky"><b>Natt.</b> Tårnene ser kortere. Lyskastere, fakler og nødbluss hjelper.</div>' : sky === 'uvær' ? '<div class="sky"><b>Uvær.</b> Ild brenner kortere, lyntårn slår hardere, og lynet slår ned.</div>' : '') + sim.nextWave().map(g => `<div>${g.n} ${g.n === 1 ? B.ENEMIES[g.type].name : PLURAL[g.type]} fra ${way(g.lane)}</div>`).join('') + [...new Set(sim.nextWave().map(g => g.type))].filter(t => B.ENEMIES[t].hint && firstWave(t) === sim.wave).map(t => `<div class="new"><b>Ny: ${B.ENEMIES[t].name}</b> ${B.ENEMIES[t].hint}</div>`).join('') + `<div class="go">${ui.countdown >= 0 ? `<b>Starter om ${Math.ceil(ui.countdown)}</b>${ui.build ? ' (venter mens du bygger)' : ''}<br>${this.key('start')}Start nå` : `${this.key('start')}Start bølgen`}</div>` : '';
    this.set('next', next); $('next').classList.toggle('hide', !next);
    this.set('pace', `<span>${this.key('speed')}Fart ${[1, 2, 3].map(n => `<b class="${n === ui.rate ? 'on' : ''}">${n}x</b>`).join('')}</span><span>${this.input.device === 'kb' ? this.key('auto') : ''}Auto neste bølge <b class="${ui.next ? 'on' : ''}">${ui.next ? 'På' : 'Av'}</b></span>`);
    this.sign(sim, ui.build ? null : ui.sign, project); this.compass(sim, p, ui.yaw);
    const max = sim.maxHp(p);
    this.set('hpn', `${Math.ceil(p.hp)} / ${max}`); this.width('hp', p.hp / max); this.width('xp', p.xp / B.xpNeeded(p.level));
    const canBuy = p.tp > 0 && TECH.some(t => !sim.techWhy(p, t.id));
    this.set('lvl', p.points ? `${this.key('perk')}Velg ferdighet (${p.points})` : canBuy ? `${this.key('perk')}Teknologipoeng å bruke (${p.tp})` : `Nivå ${p.level} · ${titleFor(p.level)}`);
    const h = p.held, w = sim.weapon(p), clip = sim.clip(p), many = p.slots.filter(Boolean).length > 1;
    this.stats(sim, p); this.set('gunmain', h ? `<b>${h.ammo}</b><span>${w.name}, nivå ${h.lvl}</span><div class="slots">${p.slots.map((g, i) => g ? `<em>${i + 1} ${gunDef(g).name}</em>` : '').join('')}</div>` : `<b>${p.reload > 0 ? '…' : clip}</b><span>${p.reload > 0 ? 'Lader' : w.name}</span>${many ? `<div class="slots">${p.slots.map((g, i) => g ? `<em class="${i === p.slot ? 'on' : ''}">${i + 1} ${gunDef(g).name}</em>` : '').join('')}</div>` : ''}`);
    $('gun').classList.toggle('low', h ? h.ammo < h.max * 0.15 : clip <= sim.clipMax(p) * 0.2 && p.reload <= 0);
    const re = !h && p.reload > 0 ? 1 - p.reload / w.reload! : 0; $('reload').classList.toggle('hide', !re || !!ui.build); if (re) $('reload').style.setProperty('--f', (re * 100).toFixed(1) + '%');
    this.set('prompt', ui.prompts.map(([a, t]) => `<div>${this.key(a)}${esc(t)}</div>`).join(''));
    $('cross').classList.toggle('hide', !!ui.build || p.dead > 0); $('cross').classList.toggle('on', ui.onEnemy);
    const cur = $('cursor'); cur.classList.toggle('hide', !ui.cursor); if (ui.cursor) cur.style.transform = `translate(${ui.cursor.x}px,${ui.cursor.y}px)`;
    $('build').classList.toggle('hide', !ui.build); $('buildtip').classList.toggle('hide', !ui.build || !ui.tip); $('buildinfo').classList.toggle('hide', !ui.build); $('gun').classList.toggle('hide', !!ui.build);
    if (ui.build) {
      const have = B.BUILD_ORDER.filter(t => sim.unlocked(t)); this.set('build', have.map((t, i) => `<div class="slot ${t === ui.build ? 'on' : ''} ${sim.scrap < B.STRUCTS[t].cost ? 'poor' : ''}" data-build="${t}">${this.input.device === 'kb' && i < 9 ? `<u>${i + 1}</u>` : ''}<img src="${buildPic(t)}" alt=""><b>${B.STRUCTS[t].name}</b><span class="c">${B.STRUCTS[t].cost}</span></div>`).join('') + (have.length < B.BUILD_ORDER.length ? `<div class="slot more">${B.BUILD_ORDER.length - have.length} til i teknologitreet</div>` : ''));
      this.set('buildinfo', `<b>${B.STRUCTS[ui.build].name}</b> ${B.STRUCTS[ui.build].info}`);
      this.set('buildtip', ui.tip); $('buildtip').classList.toggle('bad', ui.bad);
    }
    this.help(sim, p, !!ui.build, ui.help);
    $('dead').classList.toggle('hide', p.dead <= 0); if (p.dead > 0) $('dead').lastElementChild!.textContent = `Tilbake om ${Math.ceil(p.dead)}`;
    for (const o of this.nums) { if (o.t <= 0) continue; o.t -= dt; const s = o.t > 0 ? project(o.x, o.y + ((o.el.classList.contains('note') ? 1.3 : 0.7) - o.t) * 1.6, o.z) : null; o.el.style.display = s ? '' : 'none'; if (s) { o.el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%)`; o.el.style.opacity = String(Math.min(1, o.t * 3)); } }
    if ((this.mapT -= dt) < 0) { this.mapT = 0.08; this.map(sim, p, ui.yaw); }
  }
  /** Hvilket bygg i linjen pekeren står over. */
  slotAt(x: number, y: number): B.StructType | null { for (const el of $('build').querySelectorAll<HTMLElement>('[data-build]')) { const r = el.getBoundingClientRect(); if (x >= r.x && x <= r.right && y >= r.y && y <= r.bottom) return el.dataset.build as B.StructType; } return null; }
  /** Tallene for våpenet i hånden, med bonusene regnet inn. */
  private stats(sim: Sim, p: Player) {
    const w = sim.weapon(p), n = (w.pellets ?? 1), v = sim.heldVolley(p), dmg = sim.gunDamage(p), per = dmg * n * (1 + (v - 1) * B.VOLLEY_DMG), nb = (x: number) => x.toLocaleString('nb', { maximumFractionDigits: x < 20 ? 1 : 0 });
    const row = (t: string, x: string, f: number) => `<div><span>${t}</span><i><u style="width:${Math.round(Math.min(1, f) * 100)}%"></u></i><b>${x}</b></div>`;
    const extra = [v > 1 && `${v} skudd om gangen`, n > 1 && `${n} kuler per skudd`, w.pierce && (w.pierce > 9 ? 'Går gjennom alt' : `Går gjennom ${w.pierce}`), w.splash && `Eksploderer, ${nb(w.splash)} m`, w.burn && 'Setter fyr', w.slow && 'Bremser', w.chain && `Hopper til ${w.chain}`].filter(Boolean).join(' · ');
    this.set('stats', row('Skade', nb(per), Math.sqrt(per / 560)) + row('Skudd/s', nb(w.rate), w.rate / 19) + row('Skade/s', nb(per * w.rate), Math.sqrt(per * w.rate / 1200)) + row('Rekkevidde', `${w.range} m`, w.range / 90) + (extra ? `<small>${extra}</small>` : ''));
  }
  /** Skilt over tårnet man står ved: nivå, hva neste nivå gir og prisen. */
  private sign(sim: Sim, s: Struct | null, project: (x: number, y: number, z: number) => { x: number; y: number } | null) {
    const at = s && project(center(s.x), B.isGun(s.type) ? 3.3 + s.lvl * 0.2 : 3, center(s.z)); $('sign').classList.toggle('hide', !at); if (!s || !at) return;
    const gun = B.isGun(s.type), max = s.lvl >= B.MAX_LEVEL, l = s.lvl, pc = (a: number[]) => Math.round((a[l] / a[l - 1] - 1) * 100), cost = sim.upgradeCost(s), ok = sim.scrap >= cost;
    this.set('sign', `<b>${B.STRUCTS[s.type].name}</b><span class="pips">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= l ? 'on' : ''}"></i>`).join('')}</span><small>Nivå ${l} av ${B.MAX_LEVEL}</small>`
      + (max ? `<div class="gain">${gun ? `Høyeste nivå: ${sim.volley(s)} skudd om gangen${s.spec ? `<br><b>${X.SPECS[s.type as B.GunType][s.spec - 1].name}</b>: ${X.SPECS[s.type as B.GunType][s.spec - 1].text.toLowerCase()}` : ''}</div><div class="buy ${sim.scrap < specCost(s) ? 'poor' : ''}">${this.key('upgrade')}${s.spec ? 'Bytt' : 'Velg'} spesialisering (${specCost(s)})` : 'Høyeste nivå'}</div>` : `<div class="gain">Nivå ${l + 1}: ${gun ? `+${pc(B.LEVEL_DMG)} % skade, ` : ''}+${pc(B.LEVEL_HP)} % liv${gun && l === 4 ? `<br><b>Skyter flere skudd om gangen</b>` : ''}</div><div class="buy ${ok ? '' : 'poor'}">${this.key('upgrade')}Oppgrader for ${cost}${ok ? '' : ` (mangler ${Math.ceil(cost - sim.scrap)})`}</div>`));
    $('sign').style.transform = `translate(${Math.max(140, Math.min(innerWidth - 270, at.x))}px,${Math.max(250, Math.min(innerHeight * 0.52, at.y))}px) translate(-50%,-100%)`;
  }
  /** Kompass: himmelretninger, kjernen, fiendene og hvor neste bølge kommer fra. Midten er dit du ser. */
  private compass(sim: Sim, p: Player, yaw: number) {
    const L = sim.grid.lanes, cv = $('compass') as HTMLCanvasElement, c = cv.getContext('2d')!, W = cv.width, H = cv.height, view = Math.PI * 0.6, head = Math.atan2(Math.sin(yaw), -Math.cos(yaw));
    const rel = (b: number) => { let d = (b - head) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; return d; }, X = (d: number) => W / 2 + d / view * (W / 2);
    c.clearRect(0, 0, W, H); c.fillStyle = 'rgba(16,27,25,.78)'; c.beginPath(); c.roundRect(0, 0, W, 50, 14); c.fill(); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 24; i++) {
      const d = rel(i / 24 * 6.28319), x = X(d); if (Math.abs(d) > view * 0.97) continue;
      if (i % 3) { c.fillStyle = 'rgba(214,236,226,.4)'; c.fillRect(x - 1, 32, 2, 10); } else { const main = i % 6 === 0; c.fillStyle = main ? '#fff' : '#a9bdb3'; c.font = `${main ? 700 : 500} ${main ? 28 : 19}px "Segoe UI",system-ui,sans-serif`; c.fillText(['N', 'NØ', 'Ø', 'SØ', 'S', 'SV', 'V', 'NV'][i / 3], x, 26); }
    }
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(W / 2 - 8, 0); c.lineTo(W / 2 + 8, 0); c.lineTo(W / 2, 10); c.fill();
    const taken: number[][] = []; const edge = W / 2 - 26, mark = (d: number, col: string, text: string, size: number, diamond = false) => {
      const off = Math.abs(d) > view * 0.93, x = off ? W / 2 + Math.sign(d) * edge : X(d); c.fillStyle = col; c.beginPath();
      if (off) { const s = Math.sign(d); c.moveTo(x + s * 14, 66); c.lineTo(x - s * 6, 54); c.lineTo(x - s * 6, 78); } else if (diamond) { c.moveTo(x, 53); c.lineTo(x + 10, 65); c.lineTo(x, 77); c.lineTo(x - 10, 65); } else { c.moveTo(x, 53); c.lineTo(x + size, 53 + size * 1.5); c.lineTo(x - size, 53 + size * 1.5); }
      c.fill(); c.font = '700 26px "Segoe UI",system-ui,sans-serif'; c.lineWidth = 5; c.strokeStyle = 'rgba(10,18,17,.85)'; const w2 = c.measureText(text).width / 2 + 5, tx = Math.max(w2, Math.min(W - w2, x)); if (taken.some(t => Math.abs(t[0] - tx) < t[1] + w2)) return; taken.push([tx, w2]); c.strokeText(text, tx, 95); c.fillText(text, tx, 95);
    };
    if (sim.phase === 'build') for (const l of new Set(sim.nextWave().map(g => g.lane))) mark(rel(Math.atan2(L[l][0].x * 2 - p.x, -(L[l][0].z * 2 - p.z))), '#f0a63c', sim.grid.names[l].replace(/^./, x => x.toUpperCase()), 11 + Math.sin(performance.now() / 250) * 2);
    const to = (o: { x: number; z: number }) => ({ d: rel(Math.atan2(o.x - p.x, -(o.z - p.z))), m: Math.hypot(o.x - p.x, o.z - p.z) }), f = to(sim.grid.forge), g0 = to(sim.grid.portal);
    if (sim.trader) { const t = to(sim.trader); if (t.m > 5) mark(t.d, '#ffd76a', `Handelsmann ${Math.round(t.m)} m`, 9, true); } if (sim.phase === 'build' && f.m > 7) mark(f.d, '#ffb26b', `Smie ${Math.round(f.m)} m`, 9, true);
    if (sim.phase === 'build' && sim.parts.length >= PARTS_NEEDED && g0.m > 7) mark(g0.d, '#c9a8ff', `Portal ${Math.round(g0.m)} m`, 9, true);
    if (sim.stage !== BONUS) sim.grid.parts.forEach((o, i) => { const q = to(o); if (q.m < 26 && !sim.parts.includes(sim.stage * 10 + i)) mark(q.d, '#c9a8ff', `Portaldel ${Math.round(q.m)} m`, 10, true); });
    const core = Math.hypot(p.x, p.z); if (core > 9 && sim.phase === 'build') mark(rel(Math.atan2(-p.x, p.z)), '#7fe3f5', `Kjerne ${Math.round(core)} m`, 10, true);
    // Fiender som står i samme retning slås sammen, med antall og avstand til den nærmeste.
    const list = [...sim.enemies.values()].map(e => ({ d: rel(Math.atan2(e.x - p.x, -(e.z - p.z))), m: Math.hypot(e.x - p.x, e.z - p.z), boss: !!B.ENEMIES[e.type].boss })).map(e => ({ ...e, d: Math.abs(e.d) > view * 0.93 ? Math.sign(e.d) * 3 : e.d })).sort((a, b) => a.d - b.d), groups: { d: number; m: number; n: number; boss: boolean }[] = [];
    for (const e of list) { const g = groups.at(-1); if (g && e.d - g.d < 0.34) { g.n++; g.m = Math.min(g.m, e.m); g.boss ||= e.boss; } else groups.push({ ...e, n: 1 }); }
    for (const g of groups) mark(g.d, g.boss ? '#ff4bd0' : '#ff6b4a', `${g.n > 1 ? g.n + ' · ' : ''}${Math.round(g.m)} m`, g.boss ? 14 : 11);
  }
  /** Kartet dreier med kameraet, slik at opp alltid er fremover. */
  private map(sim: Sim, p: Player, yaw: number) {
    const cv = $('map') as HTMLCanvasElement, c = cv.getContext('2d')!, S = 336, k = S / (B.HALF * 4 + 8);
    if (!this.mapBase || this.mapOf !== sim.stage) { this.mapOf = sim.stage; const th = THEMES[sim.stage];
      const b = this.mapBase = document.createElement('canvas'); b.width = b.height = S; const q = b.getContext('2d')!; q.translate(S / 2, S / 2);
      q.fillStyle = th.ground[0]; q.fillRect(-S / 2, -S / 2, S, S); q.strokeStyle = th.soil; q.lineWidth = 9 * k; q.lineCap = 'round';
      for (const l of sim.grid.lanes) { q.beginPath(); l.forEach((v, i) => (i ? q.lineTo(-v.x * 2 * k, -v.z * 2 * k) : q.moveTo(-v.x * 2 * k, -v.z * 2 * k))); q.stroke(); }
      sim.grid.solid.forEach((v, i) => { if (v === 3) return; q.fillStyle = v === 4 ? th.water?.color ?? '#5fb4c4' : v === 2 ? th.rock : th.hills[1]; if (v) q.fillRect((-cellX(i) * 2 - 2) * k, (-cellZ(i) * 2 - 2) * k, 2 * k + 0.6, 2 * k + 0.6); });
    }
    // Lerretet tegner (x, z) speilet, slik at øst ligger til høyre når nord er opp.
    c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, 7); c.clip(); c.translate(S / 2, S / 2); c.rotate(yaw); c.drawImage(this.mapBase, -S / 2, -S / 2);
    const dot = (x: number, z: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(-x * k, -z * k, r, 0, 7); c.fill(); };
    c.fillStyle = '#7fe3f5'; c.fillRect(-2.4 * k, -2.4 * k, 4.8 * k, 4.8 * k);
    for (const s of sim.structs.values()) { c.fillStyle = !B.isGun(s.type) ? '#d9c7a0' : s.gun ? '#f0a63c' : '#8b8f90'; c.fillRect((-s.x * 2 - 2) * k, (-s.z * 2 - 2) * k, 2 * k, 2 * k); }
    dot(sim.grid.forge.x, sim.grid.forge.z, 6, '#ffb26b'); dot(sim.grid.portal.x, sim.grid.portal.z, 6, sim.parts.length >= PARTS_NEEDED ? '#c9a8ff' : '#6f726d');
    if (sim.trader) dot(sim.trader.x, sim.trader.z, 6, '#ffd76a'); if (p.pet && p.pet.down <= 0) dot(p.pet.x, p.pet.z, 4, '#7fe3f5');
    if (sim.phase === 'build') { const t = 5 + Math.sin(performance.now() / 250) * 2; for (const l of new Set(sim.nextWave().map(g => g.lane))) dot(sim.grid.lanes[l][0].x * 1.75, sim.grid.lanes[l][0].z * 1.75, t + 3, '#ee6a4d'); }
    for (const e of sim.enemies.values()) dot(e.x, e.z, B.ENEMIES[e.type].boss ? 9 : B.ENEMIES[e.type].r > 1 ? 7 : 4.5, e.type === 'gold' ? '#ffe14a' : e.under ? '#c99a5a' : B.ENEMIES[e.type].fly ? '#ffb03d' : '#ff5b3d');
    c.translate(-p.x * k, -p.z * k); c.rotate(-yaw); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -9); c.lineTo(7, 7); c.lineTo(-7, 7); c.fill(); c.restore();
  }

  // ---------- Menyer ----------
  menu(html: string, buttons: MenuButton[], perks = false) {
    this.menuOpen = true; this.back = null; $('menu').classList.remove('hide');  $('hud').style.opacity = '0';
    $('menu').innerHTML = `<div class="card">${html}<div class="${perks ? 'perks' : 'btns'}"></div></div>`;
    const box = $('menu').querySelector(perks ? '.perks' : '.btns')!;
    for (const b of buttons) { const el = document.createElement('button'); if (b.main) el.className = 'main'; if (b.html) el.innerHTML = b.text; else el.textContent = b.text; el.onclick = () => b.run(); box.append(el); }
    this.sel = Math.max(0, buttons.findIndex(b => b.main)); this.mark();
  }
  close() { this.menuOpen = false; $('hud').style.opacity = '1'; $('menu').classList.add('hide'); $('menu').innerHTML = ''; }
  private mark() { if (this.input.device !== 'pad') return; [...$('menu').querySelectorAll('button')].forEach((b, i) => { b.classList.toggle('sel', i === this.sel); if (i === this.sel) { b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); b.dispatchEvent(new Event('pointerenter')); } }); }

  /** Åpner treet, smia eller reisekartet. */
  panel(o: Open, close: () => void, focus?: string) {
    this.menuOpen = true; $('menu').classList.remove('hide'); $('hud').style.opacity = '0'; $('menu').innerHTML = o.html; o.ready($('menu')); this.back = close;
    const all = [...$('menu').querySelectorAll('button')], at = (f: (d: DOMStringMap) => boolean) => all.findIndex(b => f(b.dataset)), hit = focus ? at(d => Object.values(d).includes(focus)) : -1;
    this.sel = Math.max(0, hit >= 0 ? hit : at(d => 'perk' in d) >= 0 ? at(d => 'perk' in d) : at(d => d.tech === 'start' || d.stage !== undefined || d.mod === 'dmg')); this.mark();
  }
  /** Styrekryss og A i menyer. */
  navigate(i: Input) {
    const n = $('menu').querySelectorAll('button'); if (!n.length) return;
    if (this.back && ((i.hit('perk') || i.hit('map') || i.hit('interact') || i.hit('diary')) && i.device === 'kb' || i.hit('pause') || i.hit('cancel') && i.device === 'pad')) { this.back(); return; }
    if (i.device !== 'pad') return;
    const dx = (i.hit('right') ? 1 : 0) - (i.hit('left') ? 1 : 0), dy = (i.hit('down') ? 1 : 0) - (i.hit('up') ? 1 : 0);
    if (dx || dy) { // nærmeste knapp i den retningen man trykker
      const a = n[this.sel]?.getBoundingClientRect(); let best = -1, bs = 1e9;
      if (a) n.forEach((b, k) => { const r = b.getBoundingClientRect(), x = r.x + r.width / 2 - a.x - a.width / 2, y = r.y + r.height / 2 - a.y - a.height / 2, f = x * dx + y * dy, o = Math.abs(dx ? y : x); if (k !== this.sel && f > 4 && f + o * 2.5 < bs) { bs = f + o * 2.5; best = k; } });
      if (best >= 0) this.sel = best; this.mark();
    }
    if (i.hit('ok')) n[this.sel]?.click();
  }
  loading(f: number) { $('load').textContent = `Laster … ${Math.round(f * 100)} %`; }
}
