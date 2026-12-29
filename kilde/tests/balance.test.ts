import test from 'node:test';
import assert from 'node:assert/strict';
import { play, SKILLS } from './bot.ts';
const seeds = [1, 2, 3];
const results = Object.fromEntries(Object.entries(SKILLS).map(([k, s]) => [k, seeds.map(n => play(s, n, k === 'ubygd' ? 0 : 4))]));
for (const [k, rs] of Object.entries(results)) { console.log(`# ${k}: ` + rs.map(r => `${r.won ? 'vant' : 'tapte etter ' + r.wave} (${r.lost} tap, nivå ${r.level})`).join(' | ')); if (process.env.V) console.log(rs[0].log.join('\n')); }
test('en god spiller vinner med få tap', () => assert.ok(results.god.every(r => r.won && r.lost <= 2)));
test('en vanlig spiller kommer i mål med noen forsøk', () => assert.ok(results.vanlig.filter(r => r.won).length >= 2));
test('man vinner ikke uten å bygge', () => assert.ok(results.ubygd.every(r => !r.won)));
test('man vinner ikke uten å kjempe selv på første forsøk', () => assert.ok(results.passiv.every(r => !r.won || r.lost > 0)));
