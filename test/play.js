// Drives the real game in headless Chromium on the GPU. Usage: node test/play.js <script.js> [outDir]
// The script is `module.exports = async ({ page, shot, wait, sim, bot, fresh, ev }) => {...}`.
//   shot(name)          screenshot to outDir/name.png        wait(ms)     real time passes
//   sim(sec)            fast-forward the game deterministically (fixed 1/60 steps), then draw one frame
//   fresh({age,name})   wipe saves, make a player, land in the first level
//   bot(sec, p)         fast-forward while a robot kid plays, answering right with chance p (default .85)
//   ev(fn, arg)         page.evaluate. All game globals (Run, Camp, UI, DB, P(), Engine, Crew...) are visible.
const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright-core'), path = require('path'), fs = require('fs');
(async () => {
  const out = path.resolve(process.argv[3] ?? 'shots'); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', headless: true, args: ['--use-angle=gl-egl', '--headless=new', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const V = (process.env.VIEW ?? '1280x800').split('x').map(Number), touch = !!process.env.TOUCH;
  const ctx = await b.newContext({ viewport: { width: V[0], height: V[1] }, hasTouch: touch, isMobile: touch }), page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => { errs.push(e.message); console.log('PAGE ERROR', e.message, (e.stack ?? '').split('\n').slice(1, 4).join(' | ')); }); page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  await page.goto('file://' + (process.env.GAME ?? path.resolve(__dirname, '../dist/index.html'))); await page.waitForFunction(() => !document.getElementById('boot'));
  const robot = () => page.evaluate(() => {
    window.__sim = (sec, p) => { renderer.setAnimationLoop(null); const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { if (p != null) window.__bot(p); step(1 / 60); } renderer.render(scene, camera); last = performance.now(); renderer.setAnimationLoop(frame); };
    let think = 0; const jumpy = { log: 4, wave: 5, lava: 4.5 };
    window.__bot = p => { if (!Run.on || paused) return; const e = Run.ev();
      if (UI.chk) { if (++think > 60) { think = 0; window.__stopAt && Run.qCount >= window.__stopAt ? ACT.take() : ACT.keep(); } return; }
      if (Run.open() && e.pick == null && Run.ready(e)) { if (++think > 50) { think = 0; const n = e.gate.doors.length, live = [...Array(n).keys()].filter(i => !e.gate.doors[i].dead); const good = e.item.grow ? (e.opts[0].v > e.opts[1].v ? 0 : 1) : e.item.ch.indexOf(e.item.a); Run.choose(Math.random() < p || e.miss ? good : live[Math.random() * live.length | 0]); } }
      else if (e?.k === 'B' && e.item && !e.done && Run.wait > .1) { if (++think > 40) { think = 0; const left = e.item.sol.slice(); for (const q of e.placed) left.splice(left.indexOf(q.v), 1); const i = e.item.pieces.findIndex((v, i) => v === left[0] && !e.placed.some(q => q.idx === i)); ACT.plank({ i }); } }
      else if (UI.padOpen()) { if (++think > 60) { think = 0; Run.typed(Math.random() < p || Run.bq.miss ? Run.bq.it.a : 'x'); } }
      else if (Run.state === 'boss') { const bad = Run.rocks.filter(r => r.x != null && !r.done).map(r => r.x); if (bad.length) Run.tx = LANE3.filter(x => !bad.includes(x)).sort((a, b) => Math.abs(a - Run.x) - Math.abs(b - Run.x))[0] ?? 0; const w = Run.rocks.find(r => r.kind === 'wave' && !r.done); if (w && w.t / w.T > .62) Run.jump(); }
      else { const near = Run.obs.filter(o => !o.hit && !o.gone && o.d > Run.d && o.d - Run.d < 10), c = Run.coinsL.find(c => !c.got && c.d > Run.d + 2 && c.d < Run.d + 14); if (c) Run.tx = c.x; for (const o of near) { if (jumpy[o.t]) { if (o.d - Run.d < jumpy[o.t]) Run.jump(); } else if (['block', 'roller', 'gumball', 'snowball', 'meteor'].includes(o.t) && Math.abs(o.x - Run.tx) < 1.9) { const free = LANE3.filter(x => near.every(q => jumpy[q.t] || Math.abs(q.x - x) > 1.9)); Run.tx = free.sort((a, b) => Math.abs(a - Run.x) - Math.abs(b - Run.x))[0] ?? Run.tx; } } } };
  }); await robot(); page.on('load', () => robot().catch(() => {}));
  const api = { page, ctx, wait: ms => page.waitForTimeout(ms), ev: (f, a) => page.evaluate(f, a), errs,
    shot: async n => { await page.waitForTimeout(120); await page.screenshot({ path: `${out}/${n}.png` }); console.log('shot', `${out}/${n}.png`); },
    sim: s => page.evaluate(s => window.__sim(s), s), bot: (s, p = .85) => page.evaluate(([s, p]) => window.__sim(s, p), [s, p]),
    fresh: ({ age = 8, name = 'Test', starter = 'pip' } = {}) => page.evaluate(([n, a, s]) => { localStorage.clear(); DB = BLANK(); DB.players = [newPlayer(n, a, s)]; DB.cur = 0; P().gift = today(); P().voice = false; startRun(0, 0); }, [name, age, starter]) };
  try { await require(path.resolve(process.argv[2]))(api); } catch (e) { console.log('SCRIPT ERROR', e.message); }
  console.log(errs.length ? `${errs.length} page errors` : 'no page errors'); await b.close();
})();
