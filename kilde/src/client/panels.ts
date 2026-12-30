/** Teknologitreet, smia og reisekartet. Tegner knapper og sier fra om hva som trykkes, resten gjør main.ts. */
import * as B from '../core/balance.ts';
import { FREE, GEAR, GROUPS, GUNS, gunDef, HOME, TREE_H, TREE_W, MODS, noMods, SPECIAL, TECH, techById, titleFor, type GearId, type GunId, type ModKey, type Tech, type WeaponDef } from '../core/arsenal.ts';
import { BONUS, OPENS_AT, PARTS, PARTS_NEEDED, STAGES } from '../core/stages.ts';
import * as X from '../core/extras.ts';
import { atTrader } from '../core/world.ts';
import { COLORS, FIGURES, type Figure } from './extras.ts';
import type { Player, Sim } from '../core/sim.ts';
import { buildPic, goodsPic, gunPic, icon } from './icons.ts';
import { THEMES } from './themes.ts';

const $ = (id: string) => document.getElementById(id)!, nb = (x: number, d = 1) => x.toLocaleString('nb', { maximumFractionDigits: d });
const UX = 104, UY = 94, OX = 70, OY = 24, MW = TREE_W * UX + OX + 24, MH = TREE_H * UY + OY + 62;
const px = (x: number) => OX + x * UX, py = (y: number) => OY + y * UY;
/** Trygge valg for den som er usikker, i rekkefølge. */
const TIPS = ['smg', 'tdmg', 'fort', 'salvage', 'assault', 'spikes', 'bones', 'trange', 'pouch', 'autodmg', 'core', 'spikewall', 'light', 'trate', 'wavepay', 'lmg', 'tar', 'tarmor', 'tcheap', 'gatekeep', 'stonewall', 'autoevne', 'mgspin', 'rollload', 'ice', 'grenade', 'laser', 'autorep', 'mine', 'fullsell', 'tradecut', 'scrapper', 'crylong', 'mender', 'med', 'tboss', 'volt', 'fence', 'trapdmg', 'rocket', 'pulse', 'catapult', 'petpack', 'thorns', 'learn', 'banner', 'strikemore', 'laststand', 'tluck', 'mgflak', 'shieldheal', 'frost', 'minigun', 'tvolley', 'mgap', 'canstun', 'flamepool', 'iceshatter', 'voltstorm', 'catfire', 'rubble', 'tesla', 'plasma', 'cluster', 'mtower', 'mown', 'mwall', 'mscrap'];
export const portrait = (t: Tech) => t.gun ? `<img src="${gunPic(t.gun)}" alt="">` : t.build ? `<img class="b" src="${buildPic(t.build)}" alt="">` : icon(t.icon);
const row = (n: string, v: number, was: number, max: number, unit = '') => `<div class="stat"><span>${n}</span><span class="b"><i style="width:${Math.min(100, v / max * 100)}%"></i></span><b class="${v > was * 1.02 ? 'up' : v < was * 0.98 ? 'dn' : ''}">${nb(v)}${unit}</b></div>`;
const hit = (w: WeaponDef) => w.dmg * (w.pellets ?? 1);
export interface Open { html: string; ready: (root: HTMLElement) => void }

// Utsnittet huskes mellom hver gang treet åpnes.
let zoom = 0, sx = -1, sy = -1;
export interface TreeOn { perk: (k: B.PerkKey) => void; tech: (t: Tech) => void; slot: (i: number) => void; reset: () => void; close: () => void }
export function treePanel(sim: Sim, p: Player, slot: number, on: TreeOn, focus?: string): Open {
  const own = (t: Tech) => FREE.includes(t.id) || sim.rank(p, t.id) > 0, full = (t: Tech) => FREE.includes(t.id) || sim.rank(p, t.id) >= t.max, can = (t: Tech) => !full(t) && !sim.techWhy(p, t.id);
  const best = TIPS.map(id => techById.get(id)!).find(can), color = (t: Tech) => GROUPS[t.group]?.color ?? '#7fe3f5', open = (t: Tech) => own(t) || !t.needs.length || t.needs.some(n => sim.has(p, n));
  const lines = TECH.flatMap(t => t.needs.map(id => { const f = techById.get(id)!, a = own(f), done = a && own(t), x1 = px(f.x), y1 = py(f.y), x2 = px(t.x), y2 = py(t.y), v = t.via !== undefined && f.id === t.needs[0] ? px(t.via) : 0; return { z: done ? 2 : a ? 1 : 0, s: `<path d="M${x1} ${y1}${v ? `${t.lane !== undefined ? `V${py(t.lane)}` : ''}H${v}V${y2}` : ''}L${x2} ${y2}" stroke="${done ? color(t) : a ? '#f0a63c' : '#4d625b'}" ${done ? 'stroke-width="5"' : a ? 'stroke-width="3" stroke-dasharray="7 6"' : 'stroke-width="3"'}/>` }; })).sort((a, b) => a.z - b.z).map(l => l.s).join('');
  const boxes = Object.values(GROUPS).map(g => { const [a, b, c, d] = g.box; return `<div class="grp" style="left:${px(a)}px;top:${py(b)}px;width:${(c - a) * UX}px;height:${(d - b) * UY}px;--c:${g.color}"><span>${g.name}</span></div>`; }).join('');
  const nodes = TECH.map(t => {
    const n = sim.rank(p, t.id), at = t.gun ? p.slots.indexOf(t.gun) : -1, state = full(t) ? 'own' : can(t) ? 'can' : n ? 'part' : open(t) && t.id !== 'sun' ? 'near' : 'lock';
    const dots = t.max === 1 ? '' : t.max > 5 ? `<u>${n}/${t.max}</u>` : `<u>${Array.from({ length: t.max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</u>`;
    return `<button class="node ${state} ${t.gun ? 'gun' : t.build ? 'bld' : t.id === 'start' ? 'camp' : 'up'}" data-tech="${t.id}" style="left:${px(t.x)}px;top:${py(t.y)}px;--c:${color(t)}">${best?.id === t.id ? '<em>Anbefalt</em>' : ''}<span class="pic">${portrait(t)}${at >= 0 ? `<s>${at + 1}</s>` : ''}</span>${dots}<b>${t.name}</b></button>`;
  }).join('');
  const got = (Object.keys(B.PERKS) as B.PerkKey[]).filter(k => p.perks[k]).map(k => `${B.PERKS[k].name}${p.perks[k]! > 1 ? ' ×' + p.perks[k] : ''}`).join(', ');
  const perks = p.points && p.choices.length ? `<div class="pickone"><h3>Nytt nivå! Velg en gratis ferdighet${p.points > 1 ? ` (${p.points})` : ''}</h3>${p.choices.map(k => `<button data-perk="${k}"><b>${B.PERKS[k].name}</b> ${B.PERKS[k].text}</button>`).join('')}</div>` : '';
  const spent = TECH.reduce((n, t) => n + (p.tech[t.id] ?? 0) * t.cost, 0);
  const html = `<div class="tech tree"><aside><h2>${titleFor(p.level)}, nivå ${p.level}</h2><div class="bar xp"><i style="width:${p.xp / B.xpNeeded(p.level) * 100}%"></i></div><small>${Math.floor(p.xp)} av ${B.xpNeeded(p.level)} erfaring${got ? '<br>' + got : ''}</small>
    <div class="tp"><b>${p.tp}</b> poeng å bruke</div>${perks}<div id="techinfo"></div>
    <div class="slotrow"><small>Våpnene du bærer</small>${p.slots.map((g, i) => `<button data-slot="${i}" class="${i === slot ? 'on' : ''}"><small>${i + 1}</small>${g ? `<img src="${gunPic(g)}" alt="">${gunDef(g).name}` : 'Tom plass'}</button>`).join('')}</div>
    <div class="btns"><button data-close class="main">Tilbake til spillet</button>${spent ? `<button data-reset>Nullstill treet (${spent} poeng tilbake)</button>` : ''}</div></aside>
    <div class="view"><div class="size"><div class="map" style="width:${MW}px;height:${MH}px">${boxes}<svg width="${MW}" height="${MH}" fill="none">${lines}</svg>${nodes}</div></div></div><div class="legend"><span class="c">Gul ring: kan tas nå</span><span>Runde: våpen og bygg</span><span>Firkanta: forsterkninger, prikkene er trinn</span><span>Rullehjul: zoom. Dra: flytt</span></div></div>`;
  const ready = (root: HTMLElement) => {
    const now = sim.smithed(p, sim.gunId(p)), view = root.querySelector<HTMLElement>('.view')!, size = root.querySelector<HTMLElement>('.size')!, map = root.querySelector<HTMLElement>('.map')!;
    const info = (t: Tech | null) => {
      if (!t) { $('techinfo').innerHTML = best ? `<h4>Usikker på hva du skal velge?</h4><p>Prøv <b>${best.name}</b>, merket med grønt. ${best.text}.</p><p>Pek på en node for å se hva den gjør. Du kan bare gå videre fra noder du alt har.</p>` : '<h4>Ingen nye noder akkurat nå</h4><p>Slå flere bølger eller gå opp i nivå for å få poeng.</p>'; return; }
      const n = sim.rank(p, t.id), done = full(t), why = done ? '' : sim.techWhy(p, t.id), d = t.gun ? sim.smithed(p, t.gun) : null, b = t.build ? B.STRUCTS[t.build] : null;
      $('techinfo').innerHTML = `<div class="big" style="--c:${color(t)}">${portrait(t)}</div><h4>${t.name}</h4><p>${t.text}${t.max > 1 ? `. Trinn ${n} av ${t.max}` : ''}.</p>${d ? row('Skade per skudd', hit(d), hit(now), 300) + row('Skudd i sekundet', d.rate, now.rate, 19) + row('Rekkevidde', d.range, now.range, 90, ' m') + row('Magasin', d.clip!, now.clip!, 100) + `<small>Grønt er bedre og rødt er svakere enn ${now.name.toLowerCase()}, som du bruker nå.</small>` : ''}${b ? `<p>Koster ${b.cost} skrap å bygge.${b.dmg && B.isGun(t.build!) ? ` ${nb(b.dmg * b.rate!)} skade i sekundet, ${b.range} m rekkevidde.` : ''}</p>` : ''}
        <div class="do ${why ? 'no' : ''}">${t.id === 'start' ? 'Alle grenene starter her' : done ? (t.gun ? `Klikk for å legge det i plass ${slot + 1}` : 'Du har denne. Den virker hele tiden.') : why || `Klikk for å ta den: ${t.cost} poeng`}</div>`;
    };
    const fit = Math.min(view.clientWidth / MW, view.clientHeight / MH), set = (z: number, cx = view.clientWidth / 2, cy = view.clientHeight / 2) => { const old = zoom || z, mx = (view.scrollLeft + cx) / old, my = (view.scrollTop + cy) / old; zoom = Math.max(fit, Math.min(1.6, z)); size.style.width = Math.max(view.clientWidth, MW * zoom) + 'px'; size.style.height = Math.max(view.clientHeight, MH * zoom) + 'px'; map.style.transform = `translate(${Math.max(0, (view.clientWidth - MW * zoom) / 2)}px,${Math.max(0, (view.clientHeight - MH * zoom) / 2)}px) scale(${zoom})`; view.scrollLeft = mx * zoom - cx; view.scrollTop = my * zoom - cy; };
    if (!zoom) { set(Math.max(fit, 0.72)); view.scrollLeft = px(HOME[0]) * zoom - view.clientWidth / 2; view.scrollTop = py(HOME[1]) * zoom - view.clientHeight / 2; } else { set(zoom); view.scrollLeft = sx; view.scrollTop = sy; }
    view.onscroll = () => { sx = view.scrollLeft; sy = view.scrollTop; };
    view.addEventListener('wheel', e => { e.preventDefault(); const r = view.getBoundingClientRect(); set(zoom * (e.deltaY < 0 ? 1.12 : 0.893), e.clientX - r.x, e.clientY - r.y); }, { passive: false });
    let drag = false, moved = 0; view.onpointerdown = () => { drag = true; moved = 0; }; view.onpointermove = e => { if (!drag || !e.buttons) { drag = false; return; } moved += Math.abs(e.movementX) + Math.abs(e.movementY); view.scrollLeft -= e.movementX; view.scrollTop -= e.movementY; }; view.onpointerup = () => { drag = false; setTimeout(() => { moved = 0; }); };
    info(null);
    root.querySelectorAll<HTMLButtonElement>('button').forEach(b => {
      const d = b.dataset, t = techById.get(d.tech ?? '');
      if (t) { b.onpointerenter = b.onfocus = () => info(t); b.onclick = () => { if (moved < 8) on.tech(t); }; if (focus === t.id) info(t); }
      if (d.perk) b.onclick = () => on.perk(d.perk as B.PerkKey); if (d.slot) b.onclick = () => on.slot(+d.slot!); if ('reset' in d) b.onclick = on.reset; if ('close' in d) b.onclick = on.close;
    });
  };
  return { html, ready };
}

export interface ForgeOn { gun: (g: GunId) => void; mod: (g: GunId, m: ModKey) => void; gear: (g: GearId) => void; close: () => void }
export function forgePanel(sim: Sim, p: Player, gun: GunId, on: ForgeOn): Open {
  const m = sim.mods(p, gun), w = sim.smithed(p, gun), shown = m.special ? 3 : m.dmg + m.clip + m.reload >= 3 ? 2 : 1, dps = (d: WeaponDef) => hit(d) * d.rate, clean = sim.smithed(p, gun, noMods());
  const pips = (n: number, max: number) => `<span class="pips">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  const price = (why: string, cost: number | undefined) => cost === undefined ? '<div class="do done">Ferdig smidd</div>' : `<div class="do ${why ? 'no' : ''}">${why && !why.startsWith('Mangler') ? why : `${cost} bein`}</div>`;
  const what = (k: ModKey) => { if (k === 'special') return SPECIAL[gun].text; const a = MODS[k].cost.length, n = m[k], next = n < a ? sim.smithed(p, gun, { ...m, [k]: n + 1 }) : null, v = (d: WeaponDef) => k === 'dmg' ? nb(hit(d)) + ' per skudd' : k === 'clip' ? `${d.clip} skudd` : `${nb(d.reload!, 2)} s å lade`; return next ? `${v(w)} → <b>${v(next)}</b>` : v(w); };
  const mods = (Object.keys(MODS) as ModKey[]).map(k => { const why = sim.forgeWhy(p, { gun, mod: k }); return `<button data-mod="${k}" class="${m[k] >= MODS[k].cost.length ? 'own' : why ? 'lock' : 'can'}"><b>${MODS[k].name}</b>${pips(m[k], MODS[k].cost.length)}<span>${what(k)}</span>${price(why, MODS[k].cost[m[k]])}</button>`; }).join('');
  const gear = (Object.keys(GEAR) as GearId[]).map(g => { const n = sim.gear(p, g), d = GEAR[g], why = sim.forgeWhy(p, { gear: g }); return `<button data-gear="${g}" class="${n >= d.cost.length ? 'own' : why ? 'lock' : 'can'}"><b>${d.name}</b>${pips(n, d.cost.length)}<span>${d.text}</span><span>${n ? d.now(n) : 'Ikke smidd ennå'}${n < d.cost.length ? ` → <b>${d.now(n + 1)}</b>` : ''}</span>${price(why, d.cost[n])}</button>`; }).join('');
  const html = `<div class="tech forge"><div class="head"><h2>Smia</h2><p>Her oppgraderer du det du bærer. Bein får du av dinosaurene, og flest av de store og de med krone.</p><div class="tp"><i class="ico">${icon('bone')}</i><b>${Math.floor(p.bones)}</b> bein</div><button data-close class="main">Tilbake til spillet</button></div>
    <div class="split"><section><div class="tabs">${p.slots.filter(Boolean).map(g => `<button data-gun="${g}" class="${g === gun ? 'on' : ''}"><img src="${gunPic(g!)}" alt="">${gunDef(g!).name}</button>`).join('')}</div>
    <div class="anvil"><img src="${gunPic(gun, shown)}" alt=""><div><h3>${GUNS[gun].name}</h3><small>${GUNS[gun].info}</small>${row('Skade i sekundet', dps(w), dps(clean), 900)}${row('Magasin', w.clip!, clean.clip!, 120)}${row('Sekunder å lade', w.reload!, 1e-9, 4)}</div></div><div class="mods">${mods}</div></section>
    <section><h3>Utstyret ditt</h3><div class="gears">${gear}</div></section></div></div>`;
  return { html, ready: root => root.querySelectorAll<HTMLButtonElement>('button').forEach(b => { const d = b.dataset; b.onclick = d.gun ? () => on.gun(d.gun as GunId) : d.mod ? () => on.mod(gun, d.mod as ModKey) : d.gear ? () => on.gear(d.gear as GearId) : on.close; }) };
}

export function mapPanel(sim: Sim, on: { go: (stage: number) => void; close: () => void; text: string }): Open {
  const at: [number, number][] = [[10, 78], [21, 54], [12, 31], [30, 17], [43, 42], [38, 77], [55, 88], [64, 60], [59, 22], [76, 32], [86, 72]], next = STAGES.findIndex((s, i) => i < BONUS && sim.open(i) && sim.best[i] < s.waves);
  const line = at.slice(0, 10).map(([x, y], i) => { if (!i) return ''; const [a, b] = at[i - 1]; return `<path d="M${a} ${b}Q${(a + x) / 2 + (y - b) * 0.15} ${(b + y) / 2 - (x - a) * 0.15} ${x} ${y}" class="${sim.open(i) ? 'on' : ''}"/>`; }).join('') + `<path d="M${at[9][0]} ${at[9][1]}L${at[10][0]} ${at[10][1]}" class="${sim.open(BONUS) ? 'on' : 'dash'}"/>`;
  const card = STAGES.map((s, i) => {
    const t = THEMES[i], ok = sim.open(i), n = sim.best[i], here = i === sim.stage, base = here ? sim.wave : sim.bases[i]?.wave, found = sim.parts.filter(q => Math.floor(q / 10) === i).length;
    const status = i === BONUS && !ok ? `${sim.parts.length} av ${PARTS_NEEDED} portaldeler` : !ok ? `Slå bølge ${OPENS_AT} på ${STAGES[i - 1].name}` : n >= s.waves ? 'Vunnet' : base ? `Bølge ${base + 1} av ${s.waves}` : `${s.waves} bølger`;
    return `<button data-stage="${i}" class="${ok ? '' : 'lock'} ${here ? 'here' : ''} ${i === next ? 'next' : ''}" style="left:${at[i][0]}%;top:${at[i][1]}%"><span class="land" style="background:linear-gradient(${t.sky[1]},${t.sky[0]} 38%,${t.haze} 52%,${t.hills[1]} 53%,${t.ground[0]} 68%,${t.ground[1]})">${ok ? '' : icon('lock')}${i < BONUS ? `<u title="Portaldeler">${Array.from({ length: PARTS }, (_, k) => `<i class="${k < found ? 'on' : ''}"></i>`).join('')}</u>` : ''}</span><b>${i === BONUS ? '' : i + 1 + '. '}${s.name}</b><span class="bar"><i style="width:${n / s.waves * 100}%"></i></span><small>${here ? 'Du er her · ' : ''}${status}</small></button>`;
  }).join('');
  const html = `<div class="tech world"><div class="head"><h2>Reisekart</h2><p>${on.text} Du tar med våpen, nivå, teknologi og utstyr. Basene står igjen der du bygde dem.</p><div class="tp"><b>${sim.parts.length}</b> av ${PARTS_NEEDED} portaldeler</div><button data-close class="main">Tilbake</button></div><div class="field"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${line}</svg>${card}</div></div>`;
  return { html, ready: root => root.querySelectorAll<HTMLButtonElement>('button').forEach(b => { b.onclick = b.dataset.stage ? () => on.go(+b.dataset.stage!) : on.close; }) };
}

/** Handelsmannen: seks varer til neste bølge starter. */
export function shopPanel(sim: Sim, p: Player, on: { buy: (i: number) => void; close: () => void }): Open {
  const html = `<div class="tech forge shop"><div class="head"><h2>Handelsmannen</h2><p>Innom etter hver tredje bølge. Reiser videre når neste bølge starter.</p><div class="tp"><i class="ico">${icon('coin')}</i><b>${Math.floor(sim.scrap)}</b> skrap</div><div class="tp"><i class="ico">${icon('bone')}</i><b>${Math.floor(p.bones)}</b> bein</div><button data-close class="main">Tilbake til spillet</button></div>
    <div class="wares">${sim.offers.map((o, i) => { const d = X.OFFERS[o.k], bones = d.cur === 'bein', poor = (bones ? p.bones : sim.scrap) < o.cost, no = o.sold || poor || !atTrader(sim, p); return `<button data-buy="${i}" class="${no ? 'lock' : 'can'}"><span class="pic"><img src="${goodsPic(o.k)}" alt=""></span><b>${d.name}</b><span>${o.k === 'scrap' ? `${X.sackOf(sim.wave)} skrap` : d.text}</span><div class="do ${no ? 'no' : ''}">${o.sold ? 'Solgt' : `<i class="ico">${icon(bones ? 'bone' : 'coin')}</i>${o.cost} ${d.cur}`}</div></button>`; }).join('')}</div></div>`;
  return { html, ready: root => root.querySelectorAll<HTMLButtonElement>('button').forEach(b => { b.onclick = b.dataset.buy ? () => on.buy(+b.dataset.buy!) : on.close; }) };
}

const SEE: B.EnemyType[] = ['raptor', 'raider', 'spitter', 'alpha', 'ptero', 'digger', 'trike', 'stego', 'gold', 'trex', 'apato', 'king'];
/** Dagboken: dinobok, prestasjoner og rekorder. */
export function diaryPanel(sim: Sim, p: Player, tab: string, pic: (t: B.EnemyType) => string, on: { tab: (t: string) => void; close: () => void }): Open {
  const st = p.stats, o = { level: p.level, best: sim.best, parts: sim.parts.length }, tabs = [['dyr', 'Dinoboken'], ['mål', `Prestasjoner (${p.ach.length} av ${X.ACHIEVEMENTS.length})`], ['tall', 'Rekorder']];
  const book = () => `<div class="book">${SEE.map(t => { const n = st.kills[t] ?? 0, d = B.ENEMIES[t]; return `<div class="page ${n ? '' : 'lock'}"><img src="${pic(t)}" alt=""><b>${n ? d.name : 'Ukjent'}</b>${n ? `<small>${X.BOOK[t]}</small>${n >= X.BOOK_NUMBERS ? `<em>${d.hp} liv · ${d.dmg} skade · fart ${nb(d.speed)}</em>` : `<em>Tallene kommer etter ${X.BOOK_NUMBERS} felte</em>`}<span class="bar"><i style="width:${Math.min(100, n / X.BOOK_BONUS * 100)}%"></i></span><em class="${n >= X.BOOK_BONUS ? 'ok' : ''}">${n >= X.BOOK_BONUS ? `${n} felt. Du gjør 5 % mer skade mot arten` : `${n} av ${X.BOOK_BONUS} felt for 5 % mer skade`}</em>` : '<small>Fell en for å få vite mer.</small>'}</div>`; }).join('')}</div>`;
  const goals = () => `<div class="goals">${X.ACHIEVEMENTS.map(a => { const n = Math.min(a.need, a.now(st, o)), ok = p.ach.includes(a.id); return `<div class="${ok ? 'ok' : ''}"><b>${ok ? '✓ ' : ''}${a.name}</b><small>${a.text}</small><span class="bar"><i style="width:${n / a.need * 100}%"></i></span><em>${Math.floor(n)} av ${a.need}</em></div>`; }).join('')}</div>`;
  const kills = Object.values(st.kills).reduce((a, b) => a + b, 0), rows: [string, string][] = [['Fiender felt på banen', nb(kills)], ['Felt av deg selv', nb(p.kills)], ['Treff på svake punkter', nb(st.weak)], ['Felt med kastevåpen', nb(st.thrown)], ['Felt i nærkamp', nb(st.melee)], ['Felt med tårnvåpen i hendene', nb(st.heavy)], ['Angrep du har rullet unna', nb(st.dodge)], ['Samvirker mellom feller', nb(st.combo)], ['Sjefer felt', nb(st.boss)], ['Gyldne dinosaurer', nb(st.gold)], ['Oppdrag fullført', nb(st.quests)], ['Bølger uten skade på kjernen', nb(st.clean)], ['Lengst i endeløs modus', st.endless ? `Bølge ${st.endless}` : 'Ikke prøvd']];
  const nums = () => `<div class="nums2"><table>${rows.map(([a, b]) => `<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</table><table>${STAGES.map((s, i) => `<tr><td>${s.name}</td><td><b>${sim.best[i] ? `${sim.best[i]} av ${s.waves} bølger` : 'Ikke spilt'}</b></td></tr>`).join('')}</table></div>`;
  const html = `<div class="tech forge diary"><div class="head"><h2>Dagboken</h2><div class="tabs">${tabs.map(([k, n]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')}</div><button data-close class="main">Tilbake</button></div><div class="pages">${tab === 'dyr' ? book() : tab === 'mål' ? `<p>Hver prestasjon gir ${X.ACH_BONES} bein til smia.</p>` + goals() : nums()}</div></div>`;
  return { html, ready: root => root.querySelectorAll<HTMLButtonElement>('button').forEach(b => { b.onclick = b.dataset.tab ? () => on.tab(b.dataset.tab!) : on.close; }) };
}

/** Velg figur og farge på klærne. Figuren selv står ved siden av og snur seg. */
export function looksPanel(figure: Figure, color: string, on: { figure: (f: Figure) => void; color: (c: string) => void; close: () => void }): Open {
  const html = `<div class="looks"><h2>Figuren din</h2><small>Bare utseendet endres. Rustningen fra smia synes på alle.</small><div class="figs">${(Object.keys(FIGURES) as Figure[]).map(f => `<button data-fig="${f}" class="${f === figure ? 'on' : ''}">${FIGURES[f]}</button>`).join('')}</div><h3>Farge på klærne</h3><div class="cols">${Object.entries(COLORS).map(([k, c]) => `<button data-col="${k}" class="${k === color ? 'on' : ''}"><i style="background:${c.css}"></i>${c.name}</button>`).join('')}</div><button data-close class="main">Ferdig</button></div>`;
  return { html, ready: root => root.querySelectorAll<HTMLButtonElement>('button').forEach(b => { const d = b.dataset; b.onclick = d.fig ? () => on.figure(d.fig as Figure) : d.col ? () => on.color(d.col!) : on.close; }) };
}
