// Baut Parallelleben als EINE eigenständige HTML-Datei (kein Server, keine externen Anfragen).
// Aufruf: node scripts/build-sim-single.mjs [ausgabe.html]
import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] ?? resolve(root, 'dist/sim-single/parallelleben.html'));
const MAX_BYTES = 2 * 1024 * 1024;

const DESCRIPTION = 'Parallelleben ist eine Lebenssimulation auf Deutsch. Aus freien Beschreibungen entstehen fiktive Menschen mit Persönlichkeit, Beziehungen und Zielen, die Woche für Woche selbst entscheiden. Man kann zuschauen, Entscheidungen nachvollziehen, jederzeit eingreifen und Welten im Browser speichern.';

// Die Schrift wird unten selbst eingebettet (nur latin und latin-ext).
const fonts = {
  name: 'fonts',
  setup(b) {
    b.onResolve({ filter: /^@fontsource/ }, (a) => ({ path: a.path, namespace: 'no-font' }));
    b.onLoad({ filter: /.*/, namespace: 'no-font' }, (a) => ({ contents: '', loader: a.path.endsWith('.css') ? 'css' : 'js' }));
  },
};

const result = await build({
  absWorkingDir: root,
  entryPoints: ['sim/main.tsx'],
  bundle: true,
  write: false,
  outdir: 'dist/sim-single/tmp',
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  charset: 'utf8',
  minify: true,
  legalComments: 'none',
  define: {
    'process.env.NODE_ENV': '"production"',
    'import.meta.env.DEV': 'false',
    'import.meta.env.PROD': 'true',
    'import.meta.env.MODE': '"production"',
    'import.meta.env.BASE_URL': '"./"',
  },
  loader: { '.woff2': 'dataurl', '.woff': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl' },
  plugins: [fonts],
  logLevel: 'warning',
});

const text = (ext) => result.outputFiles.filter((f) => f.path.endsWith(ext)).map((f) => f.text).join('\n');
// Nichts im Inline-Code darf das Skript- oder Style-Element beenden oder den HTML-Parser umschalten.
const js = text('.js').replace(/<(?=\/script|script|!--)/gi, '\\x3C');

const require = createRequire(import.meta.url);
const figtreeDir = dirname(require.resolve('@fontsource-variable/figtree/index.css'));
const faces = readFileSync(resolve(figtreeDir, 'index.css'), 'utf8')
  .match(/@font-face\s*{[^}]*}/g)
  .filter((face) => /figtree-latin(-ext)?-wght-normal/.test(face))
  .map((face) => face.replace(/url\(\.\/(files\/[^)]+)\)/, (_, file) => `url(data:font/woff2;base64,${readFileSync(resolve(figtreeDir, file)).toString('base64')})`))
  .join('\n');
const css = `${faces}\n${text('.css')}`.replace(/<\/style/gi, '<\\/style');
const external = /(?:url\(\s*["']?|@import\s+["'])(?:https?:)?\/\//i.exec(css);
if (external) throw new Error(`Das CSS lädt von außen: ${css.slice(external.index, external.index + 80)}`);

const page = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>Parallelleben</title>
<meta name="claude:search" content="${DESCRIPTION}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
${css}
</style>
</head>
<body>
<div id="root"></div>
<noscript>Parallelleben braucht JavaScript.</noscript>
<script>
${js}
</script>
</body>
</html>
`;
const bytes = Buffer.byteLength(page);
if (bytes > MAX_BYTES) throw new Error(`Die Datei wäre ${(bytes / 1024).toFixed(0)} KB groß, erlaubt sind 2048 KB.`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, page);
console.log(`Einzeldatei: ${out} (${(bytes / 1024).toFixed(0)} KB)`);
