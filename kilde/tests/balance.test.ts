import test from 'node:test';
import assert from 'node:assert/strict';
import { play, SKILLS } from './bot.ts';
const seeds = [1, 2, 3];
const results = Object.fromEntries(Object.entries(SKILLS).map(([k, s]) => [k, seeds.map(n => play(s, n, k === 'ubygd' ? 0 : 6, 'lett'))]));
for (const [k, rs] of Object.entries(results)) { console.log(`# ${k}: ` + rs.map(r => `${r.won ? 'vant' : 'tapte etter ' + r.wave} (${r.lost} tap, nivå ${r.level})`).join(' | ')); if (process.env.V) console.log(rs[0].log.join('\n')); }
test('en god og en vanlig spiller vinner med få tap', () => assert.ok([...results.god, ...results.vanlig].every(r => r.won && r.lost <= 2)));
test('en slurvete spiller får en rolig start og kommer i mål til slutt', () => assert.ok(results.slurvete.every(r => r.won && (!r.first || r.first >= 15)), JSON.stringify(results.slurvete.map(r => [r.won, r.first, r.lost]))));
test('man vinner ikke uten å bygge', () => assert.ok(results.ubygd.every(r => !r.won)));
test('normal er tøffere enn lett, men en vanlig spiller klarer den', () => {
  const r = play(SKILLS.vanlig, 1, 6, 'normal'), s = play(SKILLS.slurvete, 1, 3, 'normal'); assert.ok(r.won && r.lost <= 3, `${r.won} ${r.lost}`); assert.ok(!s.won);
});
test('vanskelig er tydelig tøffere enn normal, men en god spiller klarer det', () => {
  const r = play(SKILLS.god, 1, 6, 'vanskelig'), s = play(SKILLS.slurvete, 1, 2, 'vanskelig'); assert.ok(r.won && r.lost > 0, `${r.won} ${r.lost}`); assert.ok(!s.won);
});
