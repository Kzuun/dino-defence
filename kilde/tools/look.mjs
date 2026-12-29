// Nærbilder av figurer og våpen.
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const b = await chromium.launch({ args: ['--use-angle=vulkan', '--ignore-gpu-blocklist'] });
await Promise.all(['rifle', 'mg', 'cannon', 'flame'].map(async w => {
  const p = await b.newPage({ viewport: { width: 640, height: 400 } }); await p.goto('file://' + process.cwd() + '/dist/dev.html'); await p.waitForFunction(() => window.game && document.querySelector('#menu button'), null, { timeout: 30000 });
  await p.evaluate(w => { const g = game, s = g.sim; g.begin(s, true); document.getElementById('hud').remove; document.getElementById('hud').style.display = 'none'; const q = s.players.get(1); q.x = 0; q.z = -14; if (w !== 'rifle') q.held = { type: w, ammo: 99, max: 99, lvl: 2, src: 0 };
    const pos = { rifle: ['raider', 3, -15], mg: ['trex', 6, -18], cannon: ['trike', 5, -17], flame: ['raptor', 3, -15] }[w]; s.scrap = 999; const e = s.spawn(pos[0], 0); e.x = pos[1]; e.z = pos[2]; s.tick = () => {}; 
    g.scene.onBeforeRenderObservable.add(() => { g.camera.position.set(7, 2.6, -8.5); const t = g.camera.position.clone(); t.set(2, 1.4, -15); g.camera.setTarget(t); }); }, w);
  await p.waitForTimeout(1500); await p.screenshot({ path: `/tmp/shots/l-${w}.png` });
}));
await b.close();
