// Åpner spillet i en ekte nettleser, og tar bilder av viktige situasjoner.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const out = process.argv[2] ?? '/tmp/shots'; (await import('node:fs')).mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=vulkan', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = []; p.on('pageerror', e => errs.push('SIDEFEIL ' + e.message)); p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('ReadPixels')) errs.push(m.text().slice(0, 300)); });
await p.goto('file://' + process.cwd() + '/dist/dev.html'); const t0 = Date.now();
await p.waitForFunction(() => window.game && document.querySelector('#menu button'), null, { timeout: 40000 }); console.log('lastet på', Date.now() - t0, 'ms');
const snap = async n => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${n}.png` }); console.log(n); };
await snap('1-meny');
await p.evaluate(() => { const g = game; g.begin(g.fresh(), true); g.sim.scrap = 3000; for (const [t, x, z] of [['mg', 2, -8], ['cannon', -2, -7], ['flame', 0, -9], ['mg', 5, -6], ['wall', 1, -10], ['wall', 2, -10], ['wall', 3, -10], ['gate', 0, -10], ['wall', -1, -10], ['wall', -2, -10]]) g.sim.request(1, 'place', { type: t, x, z }); const p = g.sim.players.get(1); p.x = 2; p.z = -9; });
await snap('2-spill');
await p.evaluate(() => { const g = game, s = g.sim, id = [...s.structs.values()][0].id, p = s.players.get(1); p.x = 5; p.z = -13; s.request(1, 'detach', { id }); g.look(Math.PI, -0.05); const w = [['raptor', 1, -28], ['raptor', 5, -30], ['raider', -4, -31], ['trike', 8, -34], ['trex', -1, -40]]; for (const [t, x, z] of w) { const e = s.spawn(t, 0); e.x = x; e.z = z; } });
await snap('3-kamp');
await p.evaluate(() => game.setBuild('cannon')); await p.waitForTimeout(700); await snap('4-bygg');
await p.evaluate(() => { game.setBuild(null); const s = game.sim; for (let i = 0; i < 12; i++) s.damage(s.spawn('raptor', 0), 9999, 1); }); await snap('5-etter');
console.log('fps (programvaregrafikk):', await p.evaluate(() => game.engine.getFps().toFixed(1)), 'tegnekall', await p.evaluate(() => new Promise(r => { const c = game.engine._drawCalls; let a; game.scene.onBeforeRenderObservable.addOnce(() => { a = c.current; game.scene.onAfterRenderObservable.addOnce(() => r(c.current - a)); }); })));
console.log(errs.length ? errs.slice(0, 12).join('\n') : 'ingen feil'); await b.close();
