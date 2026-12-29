// Spiller med ekte tastetrykk, mus og en simulert controller. Hver del kjører i sin egen fane samtidig.
import { createRequire } from 'node:module'; import assert from 'node:assert/strict'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'); mkdirSync('/tmp/shots', { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=vulkan', '--ignore-gpu-blocklist'] });
const pages = [];
const url = 'file://' + process.cwd() + '/dist/dev.html';
async function open(pad) {
  const c = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await c.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => m.type() === 'error' && p.errs.push(m.text()));
  pages.push(p);
  if (pad) await p.addInitScript(() => { const z = () => ({ value: 0, pressed: false }); window.PAD = { id: 'Xbox', index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, z) }; navigator.getGamepads = () => [window.PAD]; });
  await p.goto(url); await p.waitForFunction(() => window.game && document.querySelector('#menu button'), null, { timeout: 15000 }); return p;
}
const S = (p, f, a) => p.evaluate(f, a), until = (p, f, a, ms = 8000) => p.waitForFunction(f, a, { timeout: ms }), tick = p => p.waitForTimeout(350);
// Venter i spilltid, så testen tåler treg programvaregrafikk.
const played = async (p, sec) => { const t = await S(p, () => game.sim.time); await until(p, a => game.sim.time > a, t + sec, 20000); };
const stand = (p, x, z) => S(p, ([x, z]) => { const q = game.sim.players.get(1); q.x = x; q.z = z; }, [x, z]);
const parts = {
  async 'mus og tastatur'() {
    const p = await open(); await p.click('text=Nytt spill'); await until(p, () => document.pointerLockElement);
    assert.match(await p.textContent('#help'), /Trykk B for å bygge.*Bygg murer/s); assert.match(await p.textContent('#buildbtn'), /BBygg/);
    await p.keyboard.press('b'); await tick(p); assert.match(await p.textContent('#help'), /Taster i byggemodus.*Venstreklikk/s); await p.keyboard.press('3'); await tick(p);
    await p.mouse.move(500, 300); await p.mouse.move(500, 250); await tick(p); await p.mouse.down(); await tick(p); await p.mouse.up();
    await until(p, () => game.sim.structs.size === 1); assert.equal(await S(p, () => [...game.sim.structs.values()][0].type), 'mg');
    await p.keyboard.press('b'); await tick(p);
    await until(p, () => /Trykk G for å starte/.test(document.querySelector('.step.now').textContent));
    for (const on of [false, true]) { await p.keyboard.press('h'); await until(p, on => document.querySelector('#help').textContent.includes('Skyt') === on, on); }
    await stand(p, 9, 9); const z0 = 9; await p.keyboard.down('w'); await played(p, 0.7); await p.keyboard.up('w'); assert.ok(await S(p, z => Math.abs(game.sim.players.get(1).z - z) > 0.8, z0), 'skal gå');
    await S(p, () => { const s = [...game.sim.structs.values()][0], q = game.sim.players.get(1); q.x = s.x * 2 + 1; q.z = s.z * 2 + 3; }); await tick(p);
    await p.keyboard.press('e'); await until(p, () => game.sim.players.get(1).held); await tick(p); await p.screenshot({ path: '/tmp/shots/våpen.png' });
    await p.mouse.down(); await played(p, 0.6); await p.mouse.up(); assert.ok(await S(p, () => game.sim.players.get(1).held.ammo < 180), 'skal skyte');
    await p.keyboard.press('e'); await until(p, () => !game.sim.players.get(1).held);
    await p.keyboard.press('g'); await until(p, () => game.sim.phase === 'wave'); await until(p, () => game.sim.enemies.size > 0);
    await p.keyboard.press('Escape'); await S(p, () => document.exitPointerLock()); await until(p, () => game.state === 'pause'); return p;
  },
  async 'lagring, tap og nytt forsøk'() {
    const p = await open(); await p.click('text=Nytt spill'); await S(p, () => { game.sim.request(1, 'place', { type: 'cannon', x: 4, z: -5 }); game.sim.wave = 2; }); await tick(p);
    await p.keyboard.press('g'); await until(p, () => game.sim.phase === 'wave'); await S(p, () => { game.sim.coreHp = 1; const q = game.sim.players.get(1); q.x = 18; q.z = 18; const e = game.sim.spawn('trex', 0); e.x = 0; e.z = -5; });
    await p.waitForSelector('text=Prøv bølgen på nytt', { timeout: 20000 }); await p.screenshot({ path: '/tmp/shots/tap.png' }); await p.click('text=Prøv bølgen på nytt'); await tick(p);
    assert.deepEqual(await S(p, () => [game.sim.phase, game.sim.wave, game.sim.structs.size]), ['build', 2, 1]);
    await p.reload(); await p.waitForSelector('text=Fortsett fra bølge 3', { timeout: 15000 }); await p.click('text=Fortsett fra bølge 3'); await tick(p); assert.equal(await S(p, () => game.sim.structs.size), 1); return p;
  },
  async 'nivåvalg og seier'() {
    const p = await open(); await p.click('text=Nytt spill'); await S(p, () => { for (let i = 0; i < 14; i++) game.sim.damage(game.sim.spawn('raptor', 0), 9999, 1); }); await tick(p);
    await p.keyboard.press('t'); await p.waitForSelector('.perks button'); await p.screenshot({ path: '/tmp/shots/valg.png' }); await p.click('.perks button'); await until(p, () => game.state === 'play');
    assert.equal(await S(p, () => Object.keys(game.sim.players.get(1).perks).length), 1);
    await S(p, () => { game.sim.wave = 9; game.sim.startWave(); game.sim.queue = []; }); await p.waitForSelector('text=Basen holdt', { timeout: 20000 }); return p;
  },
  async controller() {
    const p = await open(true), press = async i => { await S(p, i => { PAD.buttons[i].value = 1; }, i); await p.waitForTimeout(450); await S(p, i => { PAD.buttons[i].value = 0; }, i); await p.waitForTimeout(300); };
    await press(0); await until(p, () => game.state === 'play'); await press(3); await press(0); await until(p, () => game.sim.structs.size === 1); await press(3);
    assert.ok((await p.textContent('#next')).includes('▲')); assert.match(await p.textContent('#help'), /YBygg murer/); assert.match(await p.textContent('#buildbtn'), /YBygg/);
    await S(p, () => { const s = [...game.sim.structs.values()][0], q = game.sim.players.get(1); q.x = s.x * 2 + 1; q.z = s.z * 2 + 3; }); await tick(p); await press(2); await until(p, () => game.sim.players.get(1).held);
    await stand(p, 9, 9); await S(p, () => { PAD.axes[0] = 1; }); const x = 9; await played(p, 0.6); await S(p, () => { PAD.axes[0] = 0; }); assert.ok(await S(p, x => game.sim.players.get(1).x > x + 0.5, x), 'høyre spak skal gå mot høyre (øst når man ser nordover)');
    await S(p, () => { PAD.buttons[7].value = 1; }); await played(p, 0.6); await S(p, () => { PAD.buttons[7].value = 0; }); assert.ok(await S(p, () => game.sim.players.get(1).held.ammo < 180)); await press(12); await until(p, () => game.sim.phase === 'wave'); await press(9); await until(p, () => game.state === 'pause'); return p;
  },
  async 'full bølge 10, ressursbruk'() {
    const p = await open(); await p.click('text=Nytt spill');
    const r = await S(p, async () => { const g = game, s = g.sim; s.coreHp = 1e6; s.wave = 9; for (const [t, n] of [['raptor', 34], ['raider', 14], ['trike', 8], ['trex', 2]]) for (let i = 0; i < n; i++) { const e = s.spawn(t, 0); e.x = (i % 10) * 3 - 14; e.z = -18 - Math.floor(i / 10) * 4; }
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
