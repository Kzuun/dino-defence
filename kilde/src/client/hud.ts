/** Alt av tekst og menyer over 3D-bildet. */
import * as B from '../core/balance.ts';
import { GUNS, gunDef, LINES, SLOTS, TECH, techById, titleFor, type GunId, type Tech } from '../core/arsenal.ts';
import { cellX, cellZ, LANES } from '../core/grid.ts';
import type { Player, Sim } from '../core/sim.ts';
import type { Action, Input } from './input.ts';

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
export interface MenuButton { text: string; html?: boolean; main?: boolean; run: () => void }
const PLURAL: Record<B.EnemyType, string> = { raptor: 'raptorer', raider: 'inntrengere', trike: 'triceratopser', trex: 'T-rexer', ptero: 'flygeøgler', digger: 'gravere', stego: 'stegosauruser', apato: 'langhalser' };
const firstWave = (t: B.EnemyType) => B.WAVES.findIndex(w => w.some(g => g.type === t));

export class Hud {
  private cache = new Map<string, string>();
  private msgT = 0; private toastT = 0; private hurt = 0; private mapT = 0;
  private nums: { el: HTMLElement; t: number; x: number; y: number; z: number }[] = [];
  private mapBase: HTMLCanvasElement | null = null;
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
        ? [['1–5', 'Velg hva du bygger'], ['Venstreklikk', 'Sett ned'], ['Høyreklikk', 'Hold og dra for å snu'], ['U', 'Oppgrader det du peker på'], ['X', 'Selg det du peker på'], ['B', 'Avslutt bygging']]
        : [['LB RB', 'Velg hva du bygger'], ['A', 'Sett ned'], ['▶', 'Oppgrader det du sikter på'], ['▼', 'Selg det du sikter på'], ['Y', 'Avslutt bygging']])
        : (kb
          ? [['B', 'Bygg murer, porter og tårn'], ['WASD', 'Gå'], ['Shift', 'Løp'], ['Venstreklikk', 'Skyt'], ['Høyreklikk', 'Sikt'], ['R', 'Lad om'], ['1–3', 'Bytt våpen'], ['E', 'Ta tårnvåpen, åpne port'], ['U', 'Oppgrader det du står ved'], ['F', 'Hold for å reparere'], ['T', 'Teknologi og våpen'], ['Esc', 'Pause']]
          : [['Y', 'Bygg murer, porter og tårn'], ['RT', 'Skyt'], ['LT', 'Sikt'], ['RB', 'Lad om'], ['▼', 'Bytt våpen'], ['X', 'Ta tårnvåpen, åpne port'], ['▶', 'Oppgrader det du står ved'], ['LB', 'Hold for å reparere'], ['◀', 'Teknologi og våpen'], ['Meny', 'Pause']]);
      h += `<h4>${build ? 'Taster i byggemodus' : 'Taster'}</h4>` + rows.map(row).join('');
    }
    h += `<div class="off">${this.key('help')}${on ? 'Skjul tastene' : 'Vis tastene'}</div>`;
    this.set('help', h);
    const show = !build && !p.dead; $('buildbtn').classList.toggle('hide', !show); if (show) this.set('buildbtn', `${this.key('build')}Bygg`);
  }
  message(title: string, text = '', time = 3) { this.set('msg', `<b>${esc(title)}</b><span>${esc(text)}</span>`); $('msg').style.opacity = '1'; this.msgT = time; }
  toast(text: string) { this.set('toast', esc(text)); $('toast').style.opacity = '1'; this.toastT = 1.6; }
  hit() { this.hurt = 1; }
  number(x: number, y: number, z: number, n: number, crit: boolean) {
    let o = this.nums.find(q => q.t <= 0);
    if (!o) { if (this.nums.length > 26) return; const el = document.createElement('div'); $('nums').append(el); o = { el, t: 0, x, y, z }; this.nums.push(o); }
    Object.assign(o, { t: 0.7, x: x + (Math.random() - 0.5) * 0.6, y: y + 0.3, z }); o.el.className = 'dmg' + (crit ? ' crit' : ''); o.el.textContent = String(Math.max(1, Math.round(n)));
  }

  update(dt: number, sim: Sim, p: Player, ui: { build: B.StructType | null; tip: string; bad: boolean; prompts: [Action, string][]; onEnemy: boolean; cursor: { x: number; y: number } | null; yaw: number; help: boolean }, project: (x: number, y: number, z: number) => { x: number; y: number } | null) {
    if ((this.msgT -= dt) < 0) $('msg').style.opacity = '0';
    if ((this.toastT -= dt) < 0) $('toast').style.opacity = '0';
    this.hurt = Math.max(0, this.hurt - dt * 2); $('hurt').style.opacity = String(Math.max(this.hurt, p.hp < 35 && !p.dead ? 0.35 : 0));
    this.set('scrap', `<span>${Math.floor(sim.scrap)}</span><small>skrap</small>`);
    const total = B.WAVES.length, left = sim.queue.length + sim.enemies.size;
    this.set('wave', sim.phase === 'wave' ? `Bølge ${sim.wave + 1} av ${total}` : `Byggetid`);
    this.set('corehp', `Kjerne ${Math.ceil(sim.coreHp)}`); this.width('core', sim.coreHp / sim.coreMax());
    this.set('status', sim.phase === 'wave' ? `${left} ${left === 1 ? 'fiende' : 'fiender'} igjen` : `${sim.wave} av ${total} bølger klart`);
    const next = sim.phase === 'build' ? `<h4>Neste: bølge ${sim.wave + 1}</h4>` + sim.nextWave().map(g => `<div>${g.n} ${g.n === 1 ? B.ENEMIES[g.type].name : PLURAL[g.type]} fra ${B.LANE_NAMES[g.lane]}</div>`).join('') + [...new Set(sim.nextWave().map(g => g.type))].filter(t => B.ENEMIES[t].hint && firstWave(t) === sim.wave).map(t => `<div class="new"><b>Ny: ${B.ENEMIES[t].name}</b> ${B.ENEMIES[t].hint}</div>`).join('') + `<div class="go">${this.key('start')}Start bølgen</div>` : '';
    this.set('next', next); $('next').classList.toggle('hide', !next);
    const max = sim.maxHp(p);
    this.set('hpn', `${Math.ceil(p.hp)} / ${max}`); this.width('hp', p.hp / max); this.width('xp', p.xp / B.xpNeeded(p.level));
    const canBuy = p.tp > 0 && TECH.some(t => !sim.techWhy(p, t.id));
    this.set('lvl', p.points ? `${this.key('perk')}Velg ferdighet (${p.points})` : canBuy ? `${this.key('perk')}Bruk teknologipoeng (${p.tp})` : `Nivå ${p.level} · ${titleFor(p.level)}`);
    const h = p.held, w = sim.weapon(p), clip = sim.clip(p), many = p.slots.filter(Boolean).length > 1;
    this.set('gun', h ? `<b>${h.ammo}</b><span>${w.name}</span>` : `<b>${p.reload > 0 ? '…' : clip}</b><span>${p.reload > 0 ? 'Lader' : w.name}</span>${many ? `<div class="slots">${p.slots.map((g, i) => g ? `<em class="${i === p.slot ? 'on' : ''}">${i + 1} ${gunDef(g).name}</em>` : '').join('')}</div>` : ''}`);
    $('gun').classList.toggle('low', h ? h.ammo < h.max * 0.15 : clip <= sim.clipMax(p) * 0.2 && p.reload <= 0);
    this.set('prompt', ui.prompts.map(([a, t]) => `<div>${this.key(a)}${esc(t)}</div>`).join(''));
    $('cross').classList.toggle('hide', !!ui.build || p.dead > 0); $('cross').classList.toggle('on', ui.onEnemy);
    const cur = $('cursor'); cur.classList.toggle('hide', !ui.cursor); if (ui.cursor) cur.style.transform = `translate(${ui.cursor.x}px,${ui.cursor.y}px)`;
    $('build').classList.toggle('hide', !ui.build); $('buildtip').classList.toggle('hide', !ui.build); $('gun').classList.toggle('hide', !!ui.build);
    if (ui.build) {
      this.set('build', B.BUILD_ORDER.map((t, i) => `<div class="slot ${t === ui.build ? 'on' : ''} ${sim.scrap < B.STRUCTS[t].cost ? 'poor' : ''}"><b>${this.input.device === 'kb' ? i + 1 + ' ' : ''}${B.STRUCTS[t].name}</b><span class="c">${B.STRUCTS[t].cost}</span><small>${B.STRUCTS[t].info}</small></div>`).join(''));
      this.set('buildtip', ui.tip); $('buildtip').classList.toggle('bad', ui.bad);
    }
    this.help(sim, p, !!ui.build, ui.help);
    $('dead').classList.toggle('hide', p.dead <= 0); if (p.dead > 0) $('dead').lastElementChild!.textContent = `Tilbake om ${Math.ceil(p.dead)}`;
    for (const o of this.nums) { if (o.t <= 0) continue; o.t -= dt; const s = o.t > 0 ? project(o.x, o.y + (0.7 - o.t) * 1.6, o.z) : null; o.el.style.display = s ? '' : 'none'; if (s) { o.el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%)`; o.el.style.opacity = String(Math.min(1, o.t * 3)); } }
    if ((this.mapT -= dt) < 0) { this.mapT = 0.08; this.map(sim, p, ui.yaw); }
  }
  /** Kartet dreier med kameraet, slik at opp alltid er fremover. */
  private map(sim: Sim, p: Player, yaw: number) {
    const cv = $('map') as HTMLCanvasElement, c = cv.getContext('2d')!, S = 336, k = S / (B.HALF * 4 + 8);
    if (!this.mapBase) {
      const b = this.mapBase = document.createElement('canvas'); b.width = b.height = S; const q = b.getContext('2d')!; q.translate(S / 2, S / 2);
      q.fillStyle = '#5d7d49'; q.fillRect(-S / 2, -S / 2, S, S); q.strokeStyle = '#a98f66'; q.lineWidth = 9 * k; q.lineCap = 'round';
      for (const l of LANES) { q.beginPath(); l.forEach((v, i) => (i ? q.lineTo(-v.x * 2 * k, -v.z * 2 * k) : q.moveTo(-v.x * 2 * k, -v.z * 2 * k))); q.stroke(); }
      q.fillStyle = '#2f5738'; sim.grid.solid.forEach((v, i) => { if (v) q.fillRect((-cellX(i) * 2 - 2) * k, (-cellZ(i) * 2 - 2) * k, 2 * k + 0.6, 2 * k + 0.6); });
    }
    // Lerretet tegner (x, z) speilet, slik at øst ligger til høyre når nord er opp.
    c.clearRect(0, 0, S, S); c.save(); c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, 7); c.clip(); c.translate(S / 2, S / 2); c.rotate(yaw); c.drawImage(this.mapBase, -S / 2, -S / 2);
    const dot = (x: number, z: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(-x * k, -z * k, r, 0, 7); c.fill(); };
    c.fillStyle = '#7fe3f5'; c.fillRect(-2.4 * k, -2.4 * k, 4.8 * k, 4.8 * k);
    for (const s of sim.structs.values()) { c.fillStyle = !B.isGun(s.type) ? '#d9c7a0' : s.gun ? '#f0a63c' : '#8b8f90'; c.fillRect((-s.x * 2 - 2) * k, (-s.z * 2 - 2) * k, 2 * k, 2 * k); }
    if (sim.phase === 'build') { const t = 5 + Math.sin(performance.now() / 250) * 2; for (const l of new Set(sim.nextWave().map(g => g.lane))) dot(LANES[l][0].x * 1.75, LANES[l][0].z * 1.75, t + 3, '#ee6a4d'); }
    for (const e of sim.enemies.values()) dot(e.x, e.z, B.ENEMIES[e.type].boss ? 9 : B.ENEMIES[e.type].r > 1 ? 7 : 4.5, e.under ? '#c99a5a' : B.ENEMIES[e.type].fly ? '#ffb03d' : '#ff5b3d');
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
  private mark() { if (this.input.device !== 'pad') return; [...$('menu').querySelectorAll('button')].forEach((b, i) => { b.classList.toggle('sel', i === this.sel); if (i === this.sel) { b.scrollIntoView({ block: 'nearest' }); b.dispatchEvent(new Event('pointerenter')); } }); }

  /** Teknologitre, våpenplasser og ferdigheter på samme skjerm. */
  tree(sim: Sim, p: Player, slot: number, on: { perk: (k: B.PerkKey) => void; tech: (t: Tech) => void; slot: (i: number) => void; close: () => void }, focus?: string) {
    const stats = (g: GunId) => { const d = gunDef(g), n = d.dmg * (d.pellets ?? 1); return `${Math.round(n)} skade per skudd, ${d.rate.toLocaleString('nb')} skudd i sekundet, ${d.clip} i magasinet`; };
    const node = (t: Tech) => {
      const own = p.tech.includes(t.id), why = own ? '' : sim.techWhy(p, t.id), at = t.gun ? p.slots.indexOf(t.gun) : -1;
      return `<button class="node ${own ? 'own' : why ? 'lock' : 'can'} ${t.needs || !t.line ? '' : 'first'}" data-tech="${t.id}"><b>${t.name}</b><span>${own ? (t.gun ? (at >= 0 ? `Plass ${at + 1}` : 'Velg') : 'Aktiv') : p.level < t.level ? `Nivå ${t.level}` : `${t.cost} poeng`}</span></button>`;
    };
    const rifle = `<button data-gun="rifle" class="node own first"><b>${GUNS.rifle.name}</b><span>${p.slots.includes('rifle') ? `Plass ${p.slots.indexOf('rifle') + 1}` : 'Velg'}</span></button>`;
    const perks = p.points && p.choices.length ? `<h3>Nytt nivå: velg en ferdighet${p.points > 1 ? ` (${p.points} igjen)` : ''}</h3><div class="perks">${p.choices.map(k => `<button data-perk="${k}"><b>${B.PERKS[k].name}</b>${B.PERKS[k].text}</button>`).join('')}</div>` : '';
    const got = (Object.keys(B.PERKS) as B.PerkKey[]).filter(k => p.perks[k]).map(k => `${B.PERKS[k].name}${p.perks[k]! > 1 ? ' ×' + p.perks[k] : ''}`).join(', ');
    this.menuOpen = true; $('menu').classList.remove('hide'); $('hud').style.opacity = '0';
    const old = $('menu').querySelector('.tech')?.scrollTop ?? 0;
    $('menu').innerHTML = `<div class="card tech"><div class="head"><div><h2>${titleFor(p.level)}, nivå ${p.level}</h2><div class="bar xp"><i style="width:${p.xp / B.xpNeeded(p.level) * 100}%"></i></div><small>${Math.floor(p.xp)} av ${B.xpNeeded(p.level)} erfaring · ${sim.maxHp(p)} liv${got ? ' · ' + got : ''}</small></div><div class="tp"><b>${p.tp}</b> teknologipoeng</div><button data-close class="main">Tilbake til spillet</button></div>
      ${perks}<h3>Våpenplasser <small>Velg en plass, og klikk på et våpen du har låst opp</small></h3><div class="slotrow">${p.slots.map((g, i) => `<button data-slot="${i}" class="${i === slot ? 'on' : ''}"><small>${i + 1}</small>${g ? gunDef(g).name : 'Tom'}</button>`).join('')}</div>
      <h3>Teknologitre <small>Du får ett poeng per nivå og ${B.WAVE_TP} for hver bølge du slår</small></h3>${LINES.map((l, i) => `<div class="line"><i>${l}</i>${i ? '' : rifle}${TECH.filter(t => t.line === i).map(node).join('')}</div>`).join('')}<p id="techinfo">&nbsp;</p></div>`;
    const card = $('menu').querySelector('.tech')!; card.scrollTop = old;
    const info = (h: string) => { $('techinfo').innerHTML = h; };
    card.querySelectorAll<HTMLButtonElement>('button').forEach((b, i) => {
      const d = b.dataset, t = techById.get(d.tech ?? '');
      if (t) { b.onpointerenter = b.onfocus = () => { const own = p.tech.includes(t.id), why = own ? '' : sim.techWhy(p, t.id); info(`<b>${t.name}</b> ${t.text}. ${t.gun ? stats(t.gun) + '. ' : ''}<em>${own ? (t.gun ? `Klikk for å legge det i plass ${slot + 1}` : 'Låst opp') : why || `Klikk for å låse opp for ${t.cost} poeng`}</em>`); }; b.onclick = () => on.tech(t); }
      if (d.gun) { b.onpointerenter = b.onfocus = () => info(`<b>${GUNS.rifle.name}</b> ${GUNS.rifle.info}. ${stats('rifle')}.`); b.onclick = () => on.tech({ id: 'rifle', gun: 'rifle' } as Tech); }
      if (d.perk) b.onclick = () => on.perk(d.perk as B.PerkKey);
      if (d.slot) b.onclick = () => on.slot(+d.slot!);
      if ('close' in d) b.onclick = on.close;
      if (focus && (d.tech === focus || d.slot === focus)) this.sel = i;
    });
    if (!focus) this.sel = Math.max(0, [...card.querySelectorAll('button')].findIndex(b => 'perk' in b.dataset));
    this.back = on.close; this.mark(); void SLOTS;
  }
  /** Styrekryss og A i menyer. */
  navigate(i: Input) {
    const n = $('menu').querySelectorAll('button'); if (!n.length) return;
    if (this.back && (i.hit('perk') && i.device === 'kb' || i.hit('pause') || i.hit('cancel') && i.device === 'pad')) { this.back(); return; }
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
