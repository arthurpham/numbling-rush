#!/bin/bash
# Tests the learning engine, then joins src/ into one page in dist/ (the website).
#   ./build.sh           build the website
#   ./build.sh --vibes   also install it in Omarchy's Game Vibes (~/Games/vibes/numbling-rush)
set -euo pipefail; cd "$(dirname "$0")"
node test/engine.test.js > /tmp/numbling-rush-engine.$$ || { grep FAIL /tmp/numbling-rush-engine.$$; exit 1; }; tail -1 /tmp/numbling-rush-engine.$$; rm -f /tmp/numbling-rush-engine.$$
VIBES="${1:-}" node - <<'JS'
const fs = require('fs'), r = f => fs.readFileSync(f, 'utf8');
const js = ['engine', 'gfx', 'visuals', 'audio', 'run', 'ui', 'main'].map(f => `// ---- ${f}.js ----\n` + r(`src/${f}.js`)).join('\n').replace("if (typeof module !== 'undefined') module.exports = Engine;\n", '');
new Function(js);
const font = [600, 700].map(w => `@font-face { font-family: Fredoka; font-weight: ${w}; src: url(data:font/woff2;base64,${fs.readFileSync(`assets/f${w}.woff2`).toString('base64')}) format('woff2'); }`).join('\n');
const html = r('src/index.src.html').replace('/*FONTS*/', () => font).replace('/*CSS*/', () => r('src/style.css')).replace('/*JS*/', () => js);
// http and https keep separate saves, so a website visitor always plays on https.
// The page may load only its own files and may contact nobody.
const icons = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; media-src 'self' data: blob:; manifest-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'">\n` + '<script>if (location.protocol === "http:" && !/^(localhost|127\\.|192\\.168\\.|10\\.)/.test(location.hostname)) location.replace("https:" + location.href.slice(5));</script>\n<link rel="icon" href="icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="icon-180.png">\n<link rel="manifest" href="manifest.webmanifest">';
fs.rmSync('dist', { recursive: true, force: true }); fs.mkdirSync('dist');
fs.writeFileSync('dist/index.html', html.replace('../three.min.js', 'three.min.js').replace('<!--ICONS-->', () => icons));
fs.cpSync('web', 'dist', { recursive: true }); fs.copyFileSync('assets/icon.svg', 'dist/icon.svg'); fs.copyFileSync('vendor/three.min.js', 'dist/three.min.js');
if (process.env.VIBES === '--vibes') { const V = process.env.HOME + '/Games/vibes'; fs.mkdirSync(V + '/numbling-rush', { recursive: true }); fs.writeFileSync(V + '/numbling-rush/index.html', html.replace('<!--ICONS-->\n', '')); fs.copyFileSync('assets/icon.svg', V + '/numbling-rush/icon.svg'); if (!fs.existsSync(V + '/three.min.js')) fs.copyFileSync('vendor/three.min.js', V + '/three.min.js'); }
console.log('built', (html.length / 1024 | 0) + ' KB');
JS
