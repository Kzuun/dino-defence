// Kjører tester/*.ts parallelt i egne prosesser.
import { build } from 'esbuild';
import { readdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
const only = process.argv[2];
const files = readdirSync('tests').filter(f => f.endsWith('.test.ts') && (!only || f.includes(only)));
await build({ entryPoints: files.map(f => 'tests/' + f), bundle: true, platform: 'node', format: 'esm', outdir: 'dist/tests', logLevel: 'warning' });
const codes = await Promise.all(files.map(f => new Promise(ok => spawn('node', ['--test-reporter=spec', 'dist/tests/' + f.replace('.ts', '.js')], { stdio: 'inherit' }).on('close', ok))));
process.exit(codes.some(c => c) ? 1 : 0);
