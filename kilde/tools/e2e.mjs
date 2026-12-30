// Spiller med ekte tastetrykk, mus og en simulert controller. Hver del kjører i sin egen fane samtidig.
// Kjør «lagring» og «grafikkvalg» hver for seg: med flere faner samtidig kan nettleseren gi gammel localStorage rett etter ny lasting.
import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'); mkdirSync('/tmp/shots', { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=vulkan', '--ignore-gpu-blocklist'] });
const pages = [];
const url = 'file://' + process.cwd() + '/dist/dev.html';
async function open(pad, quality = 'lav') {
  const c = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await c.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && p.errs.push(m.text()));
  pages.push(p);
  await p.addInitScript(q => { if (!localStorage.getItem('dinodefence.settings')) localStorage.setItem('dinodefence.settings', JSON.stringify({ quality: q })); }, quality); // lav grafikk, siden testen tegner uten skjermkort
  if (pad) await p.addInitScript(() => { const z = () => ({ value: 0, pressed: false }); window.PAD = { id: 'Xbox', index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, z) }; navigator.getGamepads = () => [window.PAD]; });
  await p.goto(url); await p.waitForFunction(() => window.game && document.querySelector('#menu button'), null, { timeout: 30000 }); return p;
}
const start = async p => { await p.click('text=Nytt spill'); await p.click('#menu button:has-text("Normal")'); };
const S = (p, f, a) => p.evaluate(f, a), until = (p, f, a, ms = 8000) => p.waitForFunction(f, a, { timeout: ms }), tick = p => p.waitForTimeout(350);
// Venter i spilltid, så testen tåler treg programvaregrafikk.
const played = async (p, sec) => { const t = await S(p, () => game.sim.time); await until(p, a => game.sim.time > a, t + sec, 20000); };
const stand = (p, x, z) => S(p, ([x, z]) => { const q = game.sim.players.get(1); q.x = x; q.z = z; }, [x, z]);
const parts = {
  async 'nytt i kampen'() {
    const p = await open(); await start(p); await until(p, () => document.pointerLockElement);
    await S(p, () => { const q = game.sim.players.get(1); q.level = 10; game.sim.wave = 3; }); await stand(p, 0, -12); await p.keyboard.press('x'); await until(p, () => /Spar det/.test(document.querySelector('#toast').textContent));
    await p.keyboard.press('g'); await until(p, () => game.sim.phase === 'wave'); await S(p, () => { game.sim.queue = [{ at: 9999, type: 'raptor', lane: 0 }]; game.sim.players.get(1).hp = 9999; });
    await p.keyboard.press('c'); await until(p, () => game.sim.players.get(1).rollCd > 0); await until(p, () => game.sim.players.get(1).roll <= 0);
    await S(p, () => { const q = game.sim.players.get(1), e = game.sim.spawn('trike', 0); e.x = q.x + Math.sin(q.input.yaw) * 2; e.z = q.z + Math.cos(q.input.yaw) * 2; window.E = e; window.h0 = e.hp; }); await p.keyboard.press('q'); await until(p, () => E.hp < h0);
    const sel = await S(p, () => game.sim.players.get(1).throwSel); await p.keyboard.press('x'); await until(p, () => game.sim.players.get(1).throws.frag === 1); assert.equal(sel, 'frag');
    await p.keyboard.press('z'); await until(p, () => game.sim.players.get(1).throwSel === 'molotov'); await until(p, () => game.sim.players.get(1).throwCd <= 0); await p.keyboard.press('x'); await until(p, () => [...game.sim.zones.values()].some(z => z.kind === 'fire'));
    for (const [k, f] of [['5', 'cry'], ['6', 'strike'], ['7', 'shield']]) { await p.keyboard.press(k); await until(p, f => game.sim.players.get(1).abil[f] > 0, f); } await until(p, () => /45|44|43|42|41|40|3\d/.test(document.querySelector('#abil').textContent)); await p.screenshot({ path: '/tmp/shots/evner.png' });
    // Tomt magasin: neste trykk på skyt blir et slag.
    await S(p, () => { const q = game.sim.players.get(1); q.mags.rifle = 0; q.reload = 0; q.meleeCd = 0; }); await S(p, () => { game.sim.spawn('king', 0); }); await until(p, () => !document.querySelector('#boss').classList.contains('hide') && /Kongeøgla/.test(document.querySelector('#boss').textContent)); await until(p, () => document.querySelector('#intro').classList.contains('on')); return p;
  },
  async 'nytt i basen'() {
    const p = await open(); await start(p); await until(p, () => document.pointerLockElement); await S(p, () => { game.sim.scrap = 5000; game.setBuild('mg'); }); await tick(p);
    await p.mouse.move(500, 300); await p.mouse.move(500, 250); await tick(p); await p.mouse.down(); await tick(p); await p.mouse.up(); await until(p, () => game.sim.structs.size === 1);
    const at = () => S(p, () => { const s = [...game.sim.structs.values()][0]; return s && [s.x, s.z]; }), a = await at(); await p.keyboard.press('c'); await until(p, () => /Velg et nytt sted/.test(document.querySelector('#buildtip').textContent)); await p.mouse.move(620, 250); await tick(p); await p.mouse.down(); await tick(p); await p.mouse.up();
    await until(p, a => { const s = [...game.sim.structs.values()][0]; return s.x !== a[0] || s.z !== a[1]; }, a); await p.keyboard.press('z'); await until(p, a => { const s = [...game.sim.structs.values()][0]; return s.x === a[0] && s.z === a[1]; }, a); await p.keyboard.press('z'); await until(p, () => game.sim.structs.size === 0);
    await S(p, () => { game.setBuild(null); game.sim.request(1, 'place', { type: 'cannon', x: 4, z: -6 }); const s = [...game.sim.structs.values()][0], q = game.sim.players.get(1); s.lvl = 5; s.hp = 50; window.T = s; q.x = 9; q.z = -8; game.look(Math.PI, 0); }); await tick(p);
    await until(p, () => /Reparer alt for/.test(document.querySelector('#prompt').textContent)); await p.keyboard.press('j'); await until(p, () => T.hp === game.sim.structHp(T)); await until(p, () => /Velg spesialisering/.test(document.querySelector('#sign').textContent)); await p.keyboard.press('u'); await p.waitForSelector('#menu h2:has-text("velg spesialisering")'); await p.click('text=Knuser'); await until(p, () => T.spec === 2 && game.state === 'play'); return p;
  },
  async 'controller med LB'() {
    const p = await open(true), frames = () => S(p, () => new Promise(r => { let n = 0; const o = game.scene.onAfterRenderObservable.add(() => { if (++n === 3) { o.remove(); r(); } }); })), set = (i, v) => S(p, ([i, v]) => { PAD.buttons[i].value = v; }, [i, v]), press = async i => { await set(i, 1); await frames(); await set(i, 0); await frames(); }, combo = async i => { await set(4, 1); await frames(); await press(i); await set(4, 0); await frames(); };
    await S(p, () => { game.settings.next = false; game.begin(game.fresh('normal'), false); const q = game.sim.players.get(1); q.level = 10; q.pet = { x: 1, z: -9, yaw: 0, hp: 50, down: 0, stay: false, cd: 0, target: 0, moving: false }; game.sim.wave = 3; window.A = []; const s = game.sim, o = s.request.bind(s); s.request = (...a) => { const r = o(...a); if (!r) A.push(a[1]); return r; }; }); await press(1); await press(12); await until(p, () => game.sim.phase === 'wave'); await S(p, () => { game.sim.queue = [{ at: 9999, type: 'raptor', lane: 0 }]; });
    await combo(0); await until(p, () => A.includes('roll')); assert.equal(await S(p, () => game.sim.players.get(1).y), 0); await until(p, () => game.sim.players.get(1).roll <= 0); await combo(1); await until(p, () => A.includes('melee')); await combo(2); await until(p, () => game.sim.players.get(1).throws.frag === 1); await combo(13); await until(p, () => game.sim.players.get(1).throwSel === 'molotov');
    for (const [i, k] of [[14, 'cry'], [12, 'strike'], [15, 'shield']]) { await combo(i); await until(p, k => game.sim.players.get(1).abil[k] > 0, k); } await combo(11); await until(p, () => game.sim.players.get(1).pet.stay); assert.equal(await S(p, () => game.state), 'play');
    await S(p, () => { game.sim.queue = []; game.sim.enemies.clear(); }); await until(p, () => game.sim.phase === 'build'); await S(p, () => { game.sim.scrap = 999; game.setBuild('wall'); }); await frames(); await press(0); await until(p, () => game.sim.structs.size === 1); await press(10); await until(p, () => game.sim.structs.size === 0); return p;
  },
  async 'bod, dagbok, figur og endeløs'() {
    const p = await open(); await p.click('#menu button:has-text("Figur")'); await p.click('[data-fig=knight]'); await p.click('[data-col="blå"]'); await until(p, () => game.view.figure === 'knight' && game.view.hue === 215); await p.click('[data-close]'); await p.waitForSelector('text=Nytt spill'); assert.equal(await S(p, () => JSON.parse(localStorage['dinodefence.settings']).figure), 'knight');
    await start(p); await S(p, () => { const s = game.sim; s.wave = 2; s.startWave(); s.queue = []; }); await until(p, () => game.sim.trader); await S(p, () => { const t = game.sim.trader, q = game.sim.players.get(1); q.x = t.x + 1.5; q.z = t.z; q.bones = 500; game.sim.scrap = 5000; }); await until(p, () => /Handle med/.test(document.querySelector('#prompt').textContent));
    await p.keyboard.press('e'); await p.waitForSelector('[data-buy]'); assert.equal(await S(p, () => [...document.querySelectorAll('[data-buy] img')].filter(i => i.naturalWidth > 100).length), 6, 'seks varer med bilde'); await p.click('[data-buy="0"]'); await until(p, () => game.sim.offers[0].sold); assert.match(await p.textContent('[data-buy="0"]'), /Solgt/); await p.click('[data-close]'); await until(p, () => game.state === 'play');
    await p.keyboard.press('l'); await p.waitForSelector('.book'); await p.click('[data-tab="mål"]'); await p.waitForSelector('.goals'); await p.click('[data-tab="tall"]'); await p.waitForSelector('.nums2'); await p.keyboard.press('l'); await until(p, () => game.state === 'play');
    await S(p, () => { game.sim.wave = 4; game.sim.startWave(); game.sim.queue = []; }); await until(p, () => game.sim.players.get(1).pet, null, 15000); await p.keyboard.press('y'); await until(p, () => game.sim.players.get(1).pet.stay);
    await S(p, () => { game.sim.wave = 24; game.sim.startWave(); game.sim.queue = []; }); await p.waitForSelector('text=Fortsett her i endeløs modus', { timeout: 20000 }); await p.click('text=Fortsett her i endeløs modus'); await until(p, () => game.state === 'play' && game.sim.endless && game.sim.wave === 25 && game.sim.stage === 0); await p.keyboard.press('g'); await until(p, () => game.sim.phase === 'wave'); await until(p, () => /^Bølge 26/.test(document.querySelector('#wave').textContent)); return p;
  },
  async 'mus og tastatur'() {
    const p = await open(); await start(p); await until(p, () => document.pointerLockElement);
    assert.match(await p.textContent('#help'), /Trykk B for å bygge.*Bygg murer/s); assert.match(await p.textContent('#buildbtn'), /BBygg/);
    await p.keyboard.press('b'); await tick(p); assert.match(await p.textContent('#help'), /Taster i byggemodus.*Venstreklikk/s); await p.keyboard.press('3'); await tick(p);
    await p.mouse.move(500, 300); await p.mouse.move(500, 250); await tick(p); await p.mouse.down(); await tick(p); await p.mouse.up();
    await until(p, () => game.sim.structs.size === 1); assert.equal(await S(p, () => [...game.sim.structs.values()][0].type), 'mg');
    await p.keyboard.press('b'); await tick(p);
    await until(p, () => /Trykk G for å starte/.test(document.querySelector('.step.now').textContent));
    for (const on of [false, true]) { await p.keyboard.press('h'); await until(p, on => document.querySelector('#help').textContent.includes('Skyt') === on, on); }
    { await stand(p, 9, 9); await S(p, () => { game.sim.players.get(1).tech.smg = 1; game.sim.players.get(1).slots[1] = 'smg'; }); const away = () => S(p, () => { const c = game.view.scene.activeCamera.position, q = game.sim.players.get(1); return Math.hypot(c.x - q.x, c.y - q.y - 1.9, c.z - q.z); }), d0 = await away();
      for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, 100); await tick(p); } await played(p, 0.6); const d1 = await away(); assert.ok(d1 > d0 + 2, `lenger unna: ${d0} til ${d1}`); assert.equal(await S(p, () => game.sim.players.get(1).slot), 0, 'hjulet skal ikke bytte våpen');
      for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, -100); await tick(p); } await played(p, 0.6); assert.ok(await away() < d0 - 1.5, 'nærmere'); await until(p, () => JSON.parse(localStorage.getItem('dinodefence.settings')).dist < 3); await p.keyboard.press('2'); await until(p, () => game.sim.players.get(1).slot === 1); await p.keyboard.press('1'); for (let i = 0; i < 7; i++) { await p.mouse.wheel(0, 100); await tick(p); } }
    await stand(p, 9, 9); const z0 = 9; await p.keyboard.down('w'); await played(p, 0.7); await p.keyboard.up('w'); assert.ok(await S(p, z => Math.abs(game.sim.players.get(1).z - z) > 0.8, z0), 'skal gå');
    await S(p, () => { const s = [...game.sim.structs.values()][0], q = game.sim.players.get(1); q.x = s.x * 2 + 1; q.z = s.z * 2 + 3; }); await tick(p);
    await p.keyboard.press('e'); await until(p, () => game.sim.players.get(1).held); await tick(p); await p.screenshot({ path: '/tmp/shots/våpen.png' });
    await p.mouse.down(); await played(p, 0.6); await p.mouse.up(); assert.ok(await S(p, () => game.sim.players.get(1).held.ammo < 200), 'skal skyte');
    await p.keyboard.press('e'); await until(p, () => !game.sim.players.get(1).held);
    await p.keyboard.press('g'); await until(p, () => game.sim.phase === 'wave'); await until(p, () => game.sim.enemies.size > 0);
    await p.keyboard.press('Escape'); await S(p, () => document.exitPointerLock()); await until(p, () => game.state === 'pause'); return p;
  },
  async 'lagring, tap og nytt forsøk'() {
    const p = await open(); await start(p); await S(p, () => { game.sim.request(1, 'place', { type: 'cannon', x: 4, z: -5 }); game.sim.wave = 2; }); await tick(p);
    await p.keyboard.press('g'); await until(p, () => game.sim.phase === 'wave'); await S(p, () => { game.sim.coreHp = 1; const q = game.sim.players.get(1); q.x = 18; q.z = 18; const e = game.sim.spawn('trex', 0); e.x = 0; e.z = -5; });
    await p.waitForSelector('text=Prøv bølgen på nytt', { timeout: 20000 }); await p.screenshot({ path: '/tmp/shots/tap.png' }); await p.click('text=Prøv bølgen på nytt'); await tick(p);
    assert.deepEqual(await S(p, () => [game.sim.phase, game.sim.wave, game.sim.structs.size]), ['build', 2, 1]);
    await p.reload(); await p.waitForSelector('text=Fortsett fra bølge 3', { timeout: 30000 }); await p.click('text=Fortsett fra bølge 3'); await tick(p); assert.equal(await S(p, () => game.sim.structs.size), 1);
    // Å åpne siden og lukke den fra hovedmenyen skal ikke røre den lagrede basen.
    await p.reload(); await p.waitForSelector('text=Fortsett fra bølge 3', { timeout: 30000 }); await p.reload(); await p.waitForSelector('text=Fortsett fra bølge 3', { timeout: 30000 }); return p;
  },
  async 'nivåvalg og seier'() {
    const p = await open(); await start(p); await S(p, () => { for (let i = 0; i < 14; i++) game.sim.damage(game.sim.spawn('raptor', 0), 9999, 1); }); await tick(p);
    await p.keyboard.press('t'); await p.waitForSelector('[data-perk]'); await p.screenshot({ path: '/tmp/shots/valg.png' }); while (await p.$('[data-perk]')) await p.click('[data-perk]'); await p.keyboard.press('t'); await until(p, () => game.state === 'play');
    assert.ok(await S(p, () => Object.keys(game.sim.players.get(1).perks).length >= 1 && !game.sim.players.get(1).points));
    await S(p, () => { game.sim.wave = 24; game.sim.startWave(); game.sim.queue = []; }); await p.waitForSelector('text=Basen holdt', { timeout: 20000 }); await p.click('text=Reis til'); await until(p, () => game.state === 'play' && game.sim.stage === 1 && game.sim.wave === 0); await tick(p); await p.screenshot({ path: '/tmp/shots/brett2.png' }); return p;
  },
  async 'grafikkvalg og vanskelighetsgrad'() {
    const p = await open(false, 'auto'), warn = []; p.on('console', m => /error|invalid/i.test(m.text()) && warn.push(m.text()));
    await p.click('text=Nytt spill'); await p.screenshot({ path: '/tmp/shots/grad.png' }); await p.click('#menu button:has-text("Vanskelig")'); await until(p, () => game.state === 'play'); assert.equal(await S(p, () => game.sim.diff), 'vanskelig');
    await S(p, () => { game.sim.request(1, 'place', { type: 'mg', x: 4, z: -6 }); for (const t of ['ptero', 'digger', 'stego', 'apato']) game.sim.spawn(t, 0); }); await tick(p);
    await p.keyboard.press('Escape'); await S(p, () => document.exitPointerLock()); await until(p, () => game.state === 'pause'); await p.click('text=Innstillinger');
    await p.selectOption('#o-diff', 'lett'); assert.equal(await S(p, () => game.sim.diff), 'lett'); await p.check('#o-fps');
    for (const q of ['hoy', 'lav', 'middels', 'ultra', 'lav']) { await p.selectOption('#o-quality', q); await tick(p); assert.equal(await S(p, () => !!game.view.shadow), q !== 'lav'); }
    await p.selectOption('#o-quality', 'auto'); assert.equal(await S(p, () => game.settings.auto), 'hoy'); await p.screenshot({ path: '/tmp/shots/valg-grafikk.png' });
    await until(p, () => game.settings.auto !== 'hoy', null, 30000); await until(p, () => /bilder/.test(document.querySelector('#fps').textContent)); // treg programvaregrafikk skal gi lavere kvalitet
    assert.notEqual(await S(p, () => JSON.parse(localStorage.getItem('dinodefence.settings')).auto), 'hoy'); await p.waitForTimeout(1500); await p.reload(); await p.waitForSelector('#menu button', { timeout: 30000 }); assert.notEqual(await S(p, () => game.settings.auto), 'hoy'); assert.deepEqual(warn, []); return p;
  },
  async 'fart, automatisk bølge, kompass og skilt'() {
    const p = await open(false, 'middels'); await start(p); await S(p, () => { const s = game.sim, q = s.players.get(1); s.scrap = 900; s.request(1, 'place', { type: 'mg', x: 4, z: -7 }); q.x = 9; q.z = -11; }); await tick(p);
    await p.waitForSelector('#sign:not(.hide)'); assert.match(await p.textContent('#sign'), /Nivå 1 av 5.*Nivå 2: \+40 % skade.*UOppgrader for/s); await p.keyboard.press('u'); await until(p, () => /Nivå 2 av 5/.test(document.querySelector('#sign').textContent));
    await p.keyboard.press('e'); await until(p, () => game.sim.players.get(1).held); await until(p, () => /Tårn-maskingevær, nivå 2/.test(document.querySelector('#gun').textContent)); assert.match(await p.textContent('#stats'), /Skade.*Rekkevidde/s);
    await p.keyboard.press('1'); await until(p, () => !game.sim.players.get(1).held);
    await p.keyboard.press('v'); await p.keyboard.press('v'); await until(p, () => /3x/.test(document.querySelector('#pace b.on').textContent)); await p.keyboard.press('n'); await until(p, () => /På/.test(document.querySelector('#pace').textContent));
    await S(p, () => { game.sim.request(1, 'start'); const s = game.sim; s.queue = []; const e = s.spawn('raptor', 0); e.x = 9; e.z = -30; s.damage(e, 1, 1); }); await tick(p);
    assert.match(await S(p, () => game.view.bars.subMeshes[0].effect.defines), /INSTANCESCOLOR/); await p.screenshot({ path: '/tmp/shots/fart.png' });
    await S(p, () => { game.settings.quality = 'lav'; game.applyQuality(); });
    await S(p, () => game.sim.enemies.clear()); await until(p, () => game.sim.phase === 'build' && /Starter om/.test(document.querySelector('#next').textContent)); await until(p, () => game.sim.phase === 'wave' && game.sim.wave === 1, null, 40000);
    await p.keyboard.press('n'); await p.keyboard.press('v'); return p;
  },
  async controller() {
    const p = await open(true), frames = () => S(p, () => new Promise(r => { let n = 0; const o = game.scene.onAfterRenderObservable.add(() => { if (++n === 3) { o.remove(); r(); } }); })), press = async i => { await S(p, i => { PAD.buttons[i].value = 1; }, i); await frames(); await S(p, i => { PAD.buttons[i].value = 0; }, i); await frames(); };
    await press(0); await p.waitForSelector('text=Hvor vanskelig'); await press(0); await until(p, () => game.state === 'play'); await press(3); await press(0); await until(p, () => game.sim.structs.size === 1); await press(3);
    assert.ok((await p.textContent('#next')).includes('▲')); assert.match(await p.textContent('#help'), /YBygg murer/); assert.match(await p.textContent('#buildbtn'), /YBygg/);
    await S(p, () => { const s = [...game.sim.structs.values()][0], q = game.sim.players.get(1); q.x = s.x * 2 + 1; q.z = s.z * 2 + 3; }); await tick(p); await press(2); await until(p, () => game.sim.players.get(1).held);
    await stand(p, 9, 9); await S(p, () => { PAD.axes[0] = 1; }); const x = 9; await played(p, 0.6); await S(p, () => { PAD.axes[0] = 0; }); assert.ok(await S(p, x => game.sim.players.get(1).x > x + 0.5, x), 'høyre spak skal gå mot høyre (øst når man ser nordover)');
    await S(p, () => { PAD.buttons[7].value = 1; }); await played(p, 0.6); await S(p, () => { PAD.buttons[7].value = 0; }); assert.ok(await S(p, () => game.sim.players.get(1).held.ammo < 200)); await press(12); await until(p, () => game.sim.phase === 'wave'); await S(p, () => { game.sim.players.get(1).tp = 5; }); await press(1); await press(14); await p.waitForSelector('.tech'); await press(12); await p.waitForTimeout(100);
    for (let i = 0; i < 16 && !(await p.$('[data-tech=smg].sel')); i++) { const d = await S(p, () => { const a = document.querySelector('.sel').getBoundingClientRect(), b = document.querySelector('[data-tech=smg]').getBoundingClientRect(); return b.y > a.y + 20 ? 13 : b.y < a.y - 20 ? 12 : b.x > a.x ? 15 : 14; }); await press(d); }
    await press(0); await until(p, () => game.sim.players.get(1).tech.smg); await press(1); await until(p, () => game.state === 'play'); assert.equal(await S(p, () => game.sim.players.get(1).slot), 1, 'nytt våpen tas i bruk med en gang'); await press(13); await until(p, () => game.sim.players.get(1).slot === 0);
    await press(9); await until(p, () => game.state === 'pause'); return p;
  },
  async 'teknologi, porter og oppgradering til fots'() {
    const p = await open(); await start(p); await S(p, () => { const s = game.sim, q = s.players.get(1); s.scrap = 5000; q.tp = 9; q.level = 5; s.request(1, 'place', { type: 'gate', x: 3, z: -6 }); s.request(1, 'place', { type: 'mg', x: 7, z: -6 }); q.x = 7; q.z = -9; }); await tick(p);
    await p.waitForSelector('text=Åpne porten'); await p.keyboard.press('e'); await until(p, () => game.sim.structAt(3, -6).open); await p.waitForSelector('text=Lukk porten'); await p.keyboard.press('u'); await until(p, () => game.sim.structAt(3, -6).lvl === 2);
    await stand(p, 15, -8.5); for (let l = 2; l <= 5; l++) { await until(p, l => new RegExp(`Nivå ${l}: `).test(document.querySelector("#sign").textContent), l); await p.keyboard.press('u'); await until(p, l => game.sim.structAt(7, -6).lvl === l, l); }
    await p.keyboard.press('t'); await p.waitForSelector('.tech'); await p.click('[data-tech=smg]'); await p.click('[data-tech=assault]'); await until(p, () => Object.keys(game.sim.players.get(1).tech).length === 2); await p.click('[data-tech=railgun]'); assert.equal(await S(p, () => Object.keys(game.sim.players.get(1).tech).length), 2);
    await p.click('[data-slot="0"]'); await p.click('[data-tech=assault]'); assert.deepEqual(await S(p, () => game.sim.players.get(1).slots), ['assault', 'smg', 'rifle']); await p.click('text=Tilbake til spillet'); await until(p, () => game.state === 'play');
    await p.keyboard.press('2'); await until(p, () => game.sim.players.get(1).slot === 1); assert.match(await p.textContent('#gun'), /Maskinpistol/);
    // Våpenet skal peke dit skuddet går, også når man ser seg rundt.
    for (const yaw of [0, 1.2, -2.4]) { await S(p, y => game.look(y, -0.05), yaw); await played(p, 0.7); const d = await S(p, () => { const v = game.view, g = v.playerGun, a = v.aimAt, w = Math.atan2(a.x - g.position.x, a.z - g.position.z); return Math.abs(Math.atan2(Math.sin(g.rotation.y - w), Math.cos(g.rotation.y - w))); }); assert.ok(d < 0.08, 'våpenet peker feil: ' + d); }
    return p;
  },
  async 'smia, reisekartet og portalen'() {
    const p = await open(); await start(p); await S(p, () => { const s = game.sim, q = s.players.get(1); q.bones = 500; s.best[0] = 10; s.request(1, 'place', { type: 'wall', x: 6, z: 6 }); q.x = s.grid.forge.x; q.z = s.grid.forge.z + 2.8; });
    await p.waitForSelector('text=Bruk smia'); await p.keyboard.press('e'); await p.waitForSelector('.forge'); await p.click('[data-mod=dmg]'); await p.click('[data-gear=belt]'); await until(p, () => { const q = game.sim.players.get(1); return q.forge.rifle?.dmg === 1 && q.gear.belt === 1 && q.slots.length === 4 && q.bones < 500; }); await p.screenshot({ path: '/tmp/shots/smie.png' }); await p.keyboard.press('Escape'); await until(p, () => game.state === 'play');
    await p.keyboard.press('m'); await p.waitForSelector('.world'); await p.click('[data-stage="4"]', { force: true }); assert.equal(await S(p, () => game.sim.stage), 0); await p.click('[data-stage="1"]'); await p.click('text=Reis hit'); await until(p, () => game.state === 'play' && game.sim.stage === 1); assert.equal(await S(p, () => game.sim.structs.size), 0);
    await S(p, () => { const o = game.sim.grid.parts[0], q = game.sim.players.get(1); q.x = o.x; q.z = o.z; }); await until(p, () => game.sim.parts.length === 1);
    await S(p, () => { const s = game.sim, q = s.players.get(1); while (s.parts.length < 8) s.parts.push('x' + s.parts.length); q.x = s.grid.portal.x; q.z = s.grid.portal.z + 2.8; }); await tick(p); await p.keyboard.press('e'); await p.waitForSelector('text=Himmeløya'); await p.screenshot({ path: '/tmp/shots/portal.png' }); if (await p.$('[data-stage="10"]')) await p.click('[data-stage="10"]'); await p.click('text=Reis hit'); await until(p, () => game.state === 'play' && game.sim.stage === 10);
    await tick(p); await p.keyboard.press('m'); await p.click('[data-stage="0"]'); await p.click('text=Reis til basen'); await until(p, () => game.state === 'play' && game.sim.stage === 0 && game.sim.structs.size === 1); return p;
  },
  async 'eldre base fra 0.4'() {
    const p = await open(); await S(p, () => localStorage.setItem('dinodefence.save', JSON.stringify({ v: 2, diff: 'normal', wave: 6, scrap: 90, coreHp: 800, structs: [{ type: 'mg', x: 5, z: 5, hp: 200, lvl: 3, owner: 1, open: false }], players: [{ id: 1, xp: 5, level: 6, points: 0, choices: [], perks: {}, kills: 9, tech: ['smg', 'tdmg', 'core'], tp: 2, slots: ['rifle', 'smg', null], slot: 1 }] })));
    await p.reload(); await p.waitForSelector('text=Fortsett fra bølge 7', { timeout: 30000 }); await p.click('text=Fortsett fra bølge 7'); await p.waitForSelector('text=Teknologitreet er nytt'); assert.match(await p.textContent('#menu'), /du har 17 å bruke/); await p.click('text=Åpne treet'); await p.waitForSelector('.node'); assert.deepEqual(await S(p, () => [game.sim.players.get(1).tech, game.sim.structs.size]), [{ smg: 1 }, 1]); await p.click('[data-close]'); await until(p, () => game.state === 'play');
    await S(p, () => { const d = JSON.parse(JSON.stringify(game.sim.save())); d.v = 4; delete d.boons; d.players[0].tp = 1; game.sim.save = () => d; }); await p.reload(); await p.waitForSelector('text=Fortsett fra bølge 7', { timeout: 30000 }); await p.click('text=Fortsett fra bølge 7'); await p.waitForSelector('text=Teknologitreet har vokst'); assert.match(await p.textContent('#menu'), /Du har 7 å bruke/); await p.click('text=Rett til spillet'); await until(p, () => game.state === 'play'); return p;
  },
  async 'full siste bølge, ressursbruk'() {
    const p = await open(); await start(p);
    const r = await S(p, async () => { const g = game, s = g.sim; s.coreHp = 1e6; s.wave = 24; for (const [t, n] of [['raptor', 34], ['raider', 14], ['trike', 8], ['trex', 2]]) for (let i = 0; i < n; i++) { const e = s.spawn(t, 0); e.x = (i % 10) * 3 - 14; e.z = -18 - Math.floor(i / 10) * 4; }
      for (let i = 0; i < 25; i++) s.request(1, 'place', { type: 'wall', x: i % 13 - 6, z: -5 - Math.floor(i / 13) }); s.players.get(1).z = 8;
      await new Promise(r => setTimeout(r, 3000)); let sim = 0; const t = performance.now(); for (let i = 0; i < 120; i++) s.tick(1 / 60); sim = (performance.now() - t) / 120;
      const c = g.engine._drawCalls; const calls = await new Promise(r => { let a; g.scene.onBeforeRenderObservable.addOnce(() => { a = c.current; g.scene.onAfterRenderObservable.addOnce(() => r(c.current - a)); }); });
      return { fiender: s.enemies.size, regler_ms: +sim.toFixed(2), tegnekall: calls, minne_MB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6) }; });
    console.log(r); await p.screenshot({ path: '/tmp/shots/horde.png' }); assert.ok(r.regler_ms < 4); return p;
  },
};
let bad = 0;
await Promise.all(Object.entries(parts).filter(([n]) => !process.argv[2] || process.argv[2].split(',').some(q => n.includes(q))).map(async ([n, f]) => { try { const p = await f(); assert.deepEqual(p.errs, []); console.log('✓', n); } catch (e) { bad++; console.log('✗', n, e.stack.split('\n').filter(l => l.includes('e2e.mjs') || !l.includes(' at ')).join('\n').slice(0, 700)); for (const q of pages) if (q.errs.length) console.log(q.errs.slice(0, 3)); } }));
await b.close(); process.exit(bad ? 1 : 0);
