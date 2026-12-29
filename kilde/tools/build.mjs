// Bygger hele spillet til én fil, dist/DinoDefence.html, som kan åpnes direkte eller legges på nett.
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
const dev = process.argv.includes('--dev');
const r = await build({
  entryPoints: ['src/client/main.ts'], bundle: true, minify: !dev, format: 'iife', target: 'es2022', write: false,
  loader: { '.glb': 'binary', '.css': 'text' }, legalComments: 'none', ignoreAnnotations: true, define: { DEV: String(dev) }, logLevel: 'warning',
});
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = readFileSync('src/client/index.html', 'utf8').replace('/*APP*/', () => js);
mkdirSync('dist', { recursive: true });
const out = dev ? 'dist/dev.html' : 'dist/DinoDefence.html';
writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(2) + ' MB');
