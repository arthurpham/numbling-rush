// =============================================================================
// INPUT, ACTIONS AND THE LOOP
// =============================================================================
const Input = { left: false, right: false, steer: null, kind: matchMedia('(pointer: coarse)').matches ? 'touch' : 'key' };
let paused = false;

function go(screen) { paused = false; $('modal').className = ''; $('bubble').className = ''; UI.chk = null; UI.hud(false); }
// A run the page never got to finish: what it had earned is paid out now.
function payBack() { const p = P(), r = p.pending; if (!r) return; delete p.pending; const c0 = p.coins; let eggs = 0, pals = []; if (r.endless) { const o = UI.commit(r); eggs = o.eggs.length; pals = o.buddies.map(id => SP[id].name); } else p.coins += r.coins; save(); if (p.coins > c0 || eggs) UI.toast(`Saved from your last run: ${p.coins - c0} coins${eggs ? ` and ${eggs} egg${eggs > 1 ? 's' : ''}` : ''}${pals.length ? `, and ${pals.join(' and ')}` : ''}!`); }
function goCamp() { go('camp'); payBack(); Camp.lobby = false; Camp.enter('camp'); UI.camp(); save(); gift(); }
function goPlayers() { go('players'); Camp.lobby = true; DB.cur = -1; Camp.enter('camp'); UI.players(); }
function startRun(w, l, o) { go('run'); Camp.leave(); if (camera.view) camera.clearViewOffset(); Run.start(w, l, o); Input.steer = null; Input.left = Input.right = false; if (LOST.on) pauseGame(); }
function gift() { const p = P(); if (p.gift === today()) return; const first = !p.gift; p.gift = today(); if (first) { save(); return; } const w = p.tom ?? 0; p.eggs.push(w); p.coins += 25; p.tom = Engine.ri(0, p.lap > 1 ? 5 : nextLevel(p)[0]); save(); $('modal').className = 'show'; $('modal').innerHTML = `<div class="panel"><h2>Welcome back, ${esc(p.name)}!</h2><p>The egg in your nest is ready, and your crew found some coins!</p><div class="loot"><span>${ic('egg')}+1</span><span>${ic('coin')}+25</span></div><div class="row"><button class="btn go" data-act="giftok">Thank you!</button></div></div>`; Snd.win(); if (p.voice) Snd.say(`Welcome back, ${p.name}! Your egg is ready!`); }
function toggleSound() { DB.sound = !DB.sound; Snd.set(DB.sound, DB.music); save(); if (UI.screen === 'pause') UI.pause(); else if (UI.screen === 'camp') UI.camp(); }
function pauseGame() { if (!Run.on || Run.state === 'end' || paused) return; paused = true; $('modal').className = ''; Snd.hush(); UI.pause(); }
const canLeave = () => location.protocol === 'file:' && history.length > 1;      // back to the launcher it was opened from; on a website Esc never throws a player out
// Stopping early: a run that already counted (a beaten boss, a long endless run) is kept, otherwise just the coins.
function keepRun() { if (!Run.on || Run.state === 'end' || !P()) return false; if (!Run.result && Run.endless && Run.qCount) Run.result = UI.commit(Run.summary()); if (Run.result) { save(); return true; } P().coins += Run.coins; Run.coins = 0; delete P().pending; save(); return false; }
function leave() { save(); if (canLeave()) history.back(); }

const ACT = {
  pickp(d) { DB.cur = +d.i; save(); Snd.good(); goCamp(); }, newp() { UI.creator(); },
  age(d, b) { UI.mk.age = +d.i; document.querySelectorAll('.age').forEach(x => x.classList.toggle('sel', x === b)); document.querySelector('[data-act=create]').disabled = false; Snd.pop(+d.i - 4); },
  starter(d, b) { UI.mk.st = d.i; document.querySelectorAll('.starter').forEach(x => x.classList.toggle('sel', x === b)); Snd.chirp(SPECIES.findIndex(s => s.id === d.i)); },
  create() { const n = $('pname').value.trim(); DB.players.push(newPlayer(n || `Player ${DB.players.length + 1}`, UI.mk.age, UI.mk.st)); DB.cur = DB.players.length - 1; UI.mk = null; P().gift = today(); save(); startRun(0, 0); },
  players: goPlayers, camp: goCamp, play() { startRun(...nextLevel(P())); }, map() { UI.map(); }, book() { UI.book(); }, shop() { UI.shop(); },
  hatch() { go('hatch'); Camp.enter('hatch'); UI.hatch(); }, level(d) { startRun(+d.i, +d.l, { lap: UI.mapLap }); }, maplap(d) { UI.map(+d.i); }, endless(d) { startRun(+d.i, 2, { endless: true }); }, daily() { const D = dailyPlan(); if (P().daily === today()) return; startRun(D.w, 3, { daily: D.twist, course: P().dailies % 7 === 6 ? 'DKGDBDX' : DAILY[D.course] }); }, hear(d, b) { const f = b.closest('.quests.fold'); if (f) { f.classList.remove('fold'); clearTimeout(UI.foldT); UI.foldT = setTimeout(() => f.classList.add('fold'), 6000); } Snd.say(d.say, true); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }, keep() { $('modal').className = ''; UI.chk = null; Run.keepGoing(); }, take() { $('modal').className = ''; UI.chk = null; Run.finish(); }, btab(d) { UI.book(d.i); }, stab(d) { UI.shop(d.i); }, leave,
  hat(d) { const p = P(), h = HATS[d.i]; if (p.hats[d.i]) { p.hat = p.hat === d.i ? null : d.i; Snd.pop(3); } else if (h.w != null) { Snd.bonk(); UI.toast(`Win 18 stars in ${WORLDS[h.w].name} to get it!`); return; } else { if (p.coins < h.cost) { Snd.bonk(); UI.toast(`You need ${h.cost - p.coins} more coins!`); return; } p.coins -= h.cost; p.hats[d.i] = 1; p.hat = d.i; Snd.win(); } save(); UI.shop('hats'); },
  again() { const r = UI.last; startRun(r.world, r.level, { endless: r.endless, lap: r.lap }); },
  pet(d) { UI.pet(d.i); }, unmodal() { $('modal').className = ''; }, giftok() { $('modal').className = ''; UI.camp(); },
  feed(d) { const p = P(), o = p.pets[d.i], c = 40 * o.l; if (p.coins < c || o.l >= 5) return; p.coins -= c; o.l++; save(); Snd.level(); UI.book(); UI.pet(d.i); },
  lead(d) { P().lead = d.i; save(); Snd.good(); $('modal').className = ''; if (UI.screen === 'book') UI.book(); else goCamp(); },
  buy(d) { const p = P(), c = CAMP[+d.i], own = p.camp[c.id], cost = own ? c.cost * 2 : c.cost; if (own > 1) return; if (p.coins < cost) { Snd.bonk(); UI.toast(`You need ${cost - p.coins} more coins!`); return; } p.coins -= cost; p.camp[c.id] = own ? 2 : 1; save(); goCamp(); Snd.win(); { const s = spot(c); FX.burst(s[0], 2.5, s[2], { n: 80, sp: 9, up: 9 }); later(() => Camp.mode === 'camp' && UI.screen === 'camp' && Camp.playOn(c, V3(s[0], 2, s[2])), .5); } },
  buyegg() { const p = P(); if (p.coins < EGG_COST) { Snd.bonk(); UI.toast(`You need ${EGG_COST - p.coins} more coins!`); return; } p.coins -= EGG_COST; const open = WORLDS.map((_, i) => i).filter(i => levelOpen(p, i, 0)); p.eggs.unshift(Engine.pick(open)); save(); ACT.hatch(); },
  sound: toggleSound, music() { DB.music = !DB.music; Snd.set(DB.sound, DB.music); save(); UI.pause(); }, resume() { if (Run.hold && !LOST.on) { Run.hold.t = Math.min(Run.hold.t, .5); if (P().voice) later(() => Run.hold && Snd.say(Run.hold.say), .2); } if (LOST.on) { UI.toast('One moment…'); return; } paused = false; UI.close(); if (UI.chk) UI.checkpoint(...UI.chk); }, quit() { paused = false; if (keepRun()) { UI.close(); UI.chk = null; UI.boss(false); Run.finish(); return; } goCamp(); },
  pause: pauseGame, say() { UI.repeat(); }, plank(d) { if (!paused && Run.ev()?.item?.pieces) { Run.place(Run.ev().item.pieces[+d.i], +d.i); const e = Run.ev(); if (e?.k === 'B' && !e.done && e.placed) UI.bridgeEq(e); } }, unplank() { Run.unplace(); const e = Run.ev(); if (e?.k === 'B' && e.item) { UI.bridgeEq(e); $('note').innerHTML = ''; $('note').className = ''; } },
  num(d) { if (!paused) UI.num(d.n); }, pickc(d) { if (!paused) UI.num(+d.i + 1); },
  parents() { UI.gate(); }, gatego() { if (+$('gatein').value === UI.gateA) UI.parents(); else { $('gatein').value = ''; Snd.bonk(); } }, ptab(d) { UI.parents(+d.i); },
  replace() { const p = DB.players[UI.pi], b = p.math.best; p.math = { ...p.math, place: Engine.fresh(p.age).place, best: b }; save(); UI.parents(UI.pi); }, backup() { UI.backup(); },
  bkcopy() { const t = $('bk'); const hand = () => { t.select(); $('bkm').textContent = document.execCommand?.('copy') ? 'Copied.' : 'Press Ctrl+C to copy.'; }; navigator.clipboard ? navigator.clipboard.writeText(t.value).then(() => $('bkm').textContent = 'Copied.', hand) : hand(); },
  bkload() { let d; try { d = readSave(decodeURIComponent(escape(atob($('bk').value.trim())))); if (!d.players.length) throw 0; } catch { $('bkm').textContent = 'That is not a Numbling Rush backup.'; return; } this.pend = d; UI.confirm(`Load ${d.players.map(p => p.name).join(' and ')}? This replaces ${DB.players.map(p => p.name).join(' and ')} on this device.`, 'bkyes', 'Load'); },
  bkyes() { if (!this.pend) return; try { localStorage.setItem(SAVE_KEY + ':prev', JSON.stringify(DB)); } catch {} DB = { ...this.pend, sound: DB.sound, music: DB.music, rev: DB.rev }; this.pend = null; save(); goPlayers(); },
  del() { UI.confirm(`Delete ${DB.players[UI.pi].name} and everything they collected?`, 'delyes', 'Delete'); }, delyes() { if (!$('modal').querySelector('[data-act=delyes]') || !$('modal').classList.contains('show')) return; try { localStorage.setItem(SAVE_KEY + ':deleted', JSON.stringify(DB)); } catch {} $('modal').className = ''; $('modal').innerHTML = ''; DB.players.splice(UI.pi, 1); DB.cur = -1; save(); goPlayers(); },
  breakok() { $('modal').className = ''; }, breakstop() { $('modal').className = ''; goPlayers(); },
};
// Number keys, planks and answer buttons act the moment any finger lands, even while another finger is still down.
const QUICK = ['num', 'pickc', 'plank', 'unplank'];
document.addEventListener('pointerdown', e => { const b = e.target.closest?.('[data-act]'); if (!b || b.disabled || e.button > 0 || !QUICK.includes(b.dataset.act)) return; Snd.unlock(); try { b.releasePointerCapture(e.pointerId); } catch {} if (b.dataset.act !== 'num' && b.dataset.act !== 'plank') Snd.tap(); ACT[b.dataset.act](b.dataset, b); });
// Fingers press ordinary buttons as they lift. (With a palm on the glass browsers send no click at all.) The click that may follow is dropped.
const presses = new Map(); let ghost = null;
document.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; const b = e.target.closest?.('[data-act]'); if (b && !QUICK.includes(b.dataset.act)) presses.set(e.pointerId, { b, x: e.clientX, y: e.clientY }); }, true);
document.addEventListener('pointercancel', e => presses.delete(e.pointerId), true);
document.addEventListener('pointerup', e => { Snd.unlock(); const p = presses.get(e.pointerId); presses.delete(e.pointerId); if (!p || p.b.disabled || !p.b.isConnected || p.b.closest('[inert]') || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 30) return; ghost = { t: performance.now(), x: e.clientX, y: e.clientY }; Snd.tap(); ACT[p.b.dataset.act]?.(p.b.dataset, p.b); p.b.blur?.(); }, true);
document.addEventListener('click', e => { if (ghost && e.detail > 0 && performance.now() - ghost.t < 600 && Math.hypot(e.clientX - ghost.x, e.clientY - ghost.y) < 40) { e.stopPropagation(); e.preventDefault(); ghost = null; } }, true);
document.addEventListener('mousedown', e => { if (QUICK.includes(e.target.closest?.('[data-act]')?.dataset.act)) e.preventDefault(); });
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled ) return; if (e.detail > 0 && QUICK.includes(b.dataset.act)) { b.blur(); return; } Snd.unlock(); if (!['num', 'plank', 'starter', 'age'].includes(b.dataset.act)) Snd.tap(); ACT[b.dataset.act]?.(b.dataset, b); if (e.detail > 0 || b.dataset.act === 'say') b.blur?.(); });
document.addEventListener('change', e => { const k = e.target.dataset?.set; if (!k) return; const p = DB.players[UI.pi]; if (k === 'voice') p.voice = e.target.checked; if (k === 'breakMin') p.breakMin = +e.target.value; if (k === 'level' && e.target.value !== '') { if (p.math.place) p.math.place = null; Engine.setLevel(p.math, +e.target.value); p.math.retry = []; UI.parents(UI.pi); } save(); });

// Steering: drag a finger, move the mouse, or arrows. A tap picks a door (or jumps).
// Every finger is followed on its own, so a resting palm or a second hand can't swallow a tap.
const stage = $('stage'), downs = new Map(); let hand = null;
// While a question holds the crew in place, resting fingers start afresh: afterwards only new movement steers.
Input.settle = () => { Input.steer = null; for (const d of downs.values()) { d.ox = d.cx ?? d.x; d.sx = Run.tx / 5.4; } };
const nx = e => e.clientX / innerWidth * 2 - 1, ny = e => -(e.clientY / innerHeight) * 2 + 1;
// When the steering finger lifts, the crew stays in its lane.
const letGo = e => { if (hand === e.pointerId) hand = null; if (e.pointerType !== 'mouse' && hand === null) Input.steer = null; };
stage.addEventListener('pointerdown', e => { Snd.unlock(); if (e.button > 0) return; if (Run.on && !paused) Run.skip(); Input.kind = e.pointerType === 'mouse' ? 'mouse' : 'touch'; downs.set(e.pointerId, { x: e.clientX, y: e.clientY, ox: e.clientX, t: performance.now(), sx: Run.on ? Run.tx / 5.4 : 0, moved: false, far: 0, q: Run.on && Run.open() && Run.ready(Run.ev()) ? Run.ev() : null }); try { stage.setPointerCapture(e.pointerId); } catch {} });
stage.addEventListener('pointermove', e => {
  if (!Run.on || paused) return; const d = downs.get(e.pointerId); if (d) d.far = Math.max(d.far, Math.hypot(e.clientX - d.x, e.clientY - d.y));
  if (e.pointerType === 'mouse') { Input.kind = 'mouse'; if (!d || d.far > 8) { Input.steer = clamp(nx(e) * 1.25 * Math.max(1, innerWidth / innerHeight * .75), -1, 1); Input.left = Input.right = false; Run.laneLock = false; } return; }
  if (!d) return; if (d.far > 14) d.moved = true; // Another finger takes over the steering only after a real drag of its own, so a trembling palm does not.
  if (hand !== e.pointerId && d.moved && (hand === null || Math.hypot(e.clientX - (d.hx ?? d.x), e.clientY - (d.hy ?? d.y)) > 24)) { for (const [id, q] of downs) if (id !== e.pointerId) { q.hx = q.cx ?? q.x; q.hy = q.cy ?? q.y; } hand = e.pointerId; d.ox = e.clientX; d.sx = Run.tx / 5.4; } d.cx = e.clientX; d.cy = e.clientY;
  if (d.moved && hand === e.pointerId) { Input.steer = clamp(d.sx + (e.clientX - d.ox) / Math.min(innerWidth, 700) * 3, -1, 1); Run.laneLock = false; }
  if (!d.j && d.y - e.clientY > 55 && Math.abs(e.clientY - d.y) > Math.abs(e.clientX - d.x) * 1.4) { d.j = 1; Run.jump(); }
});
stage.addEventListener('pointerup', e => {
  const d = downs.get(e.pointerId); downs.delete(e.pointerId); letGo(e); if (!d || paused) return;
  if (Camp.on && ['camp', 'players', 'hatch'].includes(UI.screen)) { Camp.tap(nx(e), ny(e)); return; } if (!Run.on || d.j) return;
  // With a question up, slow presses and wobbly fingers still count as picking a door.
  // The press has to begin after the question came up: lifting a palm that was resting there answers nothing.
  if (Run.open() && Run.ready(Run.ev()) ? d.far < 60 && d.q === Run.ev() : !d.moved && performance.now() - d.t < 500) Run.tap(nx(e));
});
stage.addEventListener('pointercancel', e => { downs.delete(e.pointerId); letGo(e); }); stage.addEventListener('contextmenu', e => e.preventDefault());

document.addEventListener('keydown', e => { if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('button')) e.preventDefault(); }, true);   // holding a key down presses a button once
addEventListener('keydown', e => {
  if (document.querySelector('.stuck')) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName); Snd.unlock(); if (e.ctrlKey || e.metaKey || e.altKey) return;
  Input.kind = 'key'; if ((e.code === 'Enter' || e.code === 'Space') && Run.on && e.target.matches?.('#hud button:focus-visible') && !e.target.closest('#pad, #planks')) return;   // Tab to a button, then press it
  if (typing) { if (e.key === 'Enter') { if (UI.screen === 'gate') ACT.gatego(); if (UI.screen === 'creator') e.target.blur(); } if (e.key === 'Escape') e.target.blur(); return; }
  const c = e.code, playing = Run.on && !paused && Run.state !== 'end' && !$('modal').classList.contains('show') || Run.on && !paused && UI.chk && (e.code === 'Escape' || e.code === 'KeyP'); if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(c) && (playing || Camp.on && UI.screen === 'camp')) e.preventDefault();
  if (c === 'KeyM') return toggleSound(); if (c === 'KeyR' && playing) return UI.repeat();
  if (c === 'Escape' || c === 'KeyP') {
    if (playing) return pauseGame(); if (paused) return ACT.resume(); if (Run.on && Run.state === 'end' && !Run.shown) { Run.endT = 2.75; return; }
    if ($('modal').className) { if (document.querySelector('#modal [data-act=giftok]')) ACT.giftok(); $('modal').className = ''; return; } if (c === 'KeyP') return;
    if (UI.screen === 'players') leave(); else if (UI.screen === 'camp') { if (canLeave()) UI.confirm('Stop playing? Everything is saved.', 'leave', 'Stop'); } else if (UI.screen === 'creator' || !P()) goPlayers(); else goCamp(); return;
  }
  if (c === 'KeyQ' && paused) { if (canLeave()) { keepRun(); leave(); } return; }
  if (e.repeat && !['Backspace'].includes(c)) return;
  if (playing) {
    if (c === 'Enter' || c === 'NumpadEnter') e.preventDefault(); if (/^(Arrow|Digit|Numpad|KeyA|KeyD)/.test(c)) document.activeElement?.closest?.('#hud')?.contains(document.activeElement) && document.activeElement.blur();   // back to playing
    if (/^(Digit|Numpad)\d$/.test(c)) { const n = c.at(-1); if (UI.padOpen()) UI.num(n); else { const ev = Run.ev(); if (ev?.k === 'B' && ev.item && !ev.done && ev.item.pieces[+n - 1] && !ev.placed.some(q => q.idx === +n - 1)) ACT.plank({ i: +n - 1 }); else Run.key(n); } return; }
    if (UI.padOpen()) { if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') UI.num('ok'); if (c === 'Backspace') UI.num('del'); return; }
    if (c === 'Backspace') return ACT.unplank();
    if (c === 'ArrowLeft' || c === 'KeyA') { Input.left = true; Input.steer = null; Run.key('left'); } if (c === 'ArrowRight' || c === 'KeyD') { Input.right = true; Input.steer = null; Run.key('right'); }
    if (['Space', 'ArrowUp', 'KeyW'].includes(c)) Run.key('jump'); if (c === 'Enter') { if (Run.hold) Run.skip(); else Run.key('go'); } return;
  }
  if (c === 'Space' || c === 'Enter') {
    if (e.target.closest?.('button')) return; e.preventDefault(); if (performance.now() - (UI.at ?? 0) < 900) return;   // a jump mashed at the finish line shouldn't skip the results
    const modal = $('modal').classList.contains('show'); if (!modal && UI.screen === 'hatch' && Camp.eggM) return Camp.tap(0, 0);
    const b = modal ? document.querySelector('#modal .btn.go') : document.querySelector('#screen .btn.go:not([disabled]):not(.small)') ?? (UI.screen === 'players' ? document.querySelector('#screen .card') : null); b?.click();
  }
});
// A box that opens takes the keyboard with it and gives it back when it closes.
{ let from = null; new MutationObserver(() => { const m = $('modal'); { const h = m.querySelector('h2'); if (h) { h.id = 'mh'; } } const on = m.classList.contains('show'), a = document.activeElement; if (on && Input.kind === 'key' && !m.contains(a)) { from = UI.focusKey(a?.closest?.('#screen [data-act]')) ?? from ?? 'none'; if (from !== 'none') (m.querySelector('.danger') ? m.querySelector('[data-act=unmodal]') : m.querySelector('.btn.go') ?? m.querySelector('[data-act]'))?.focus({ preventScroll: true }); } else if (!on && from) { const f = from; from = null; if (f !== 'none' && (a === document.body || m.contains(a))) later0(() => document.querySelector('#screen ' + f)?.focus({ preventScroll: true })); /* a moment later: the screen behind is still switched off */ } }).observe($('modal'), { attributes: true, attributeFilter: ['class'], childList: true }); $('modal').setAttribute('aria-labelledby', 'mh'); }
addEventListener('keyup', e => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') Input.left = false; if (e.code === 'ArrowRight' || e.code === 'KeyD') Input.right = false; });
addEventListener('blur', () => { Input.left = Input.right = false; if (!FIXED_SEED) pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { pauseGame(); Run.stash(); save(); } });

function resize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); FX.mat.uniforms.uH.value = innerHeight * renderer.getPixelRatio() * .9; }
addEventListener('resize', resize); resize();

let last = performance.now(), homes = [], good = 0, ups = 0, trial = null, where = '', again = 0, FULL = renderer.getPixelRatio(), slowT = 0, frames = 0, tried = null, settled = false, oops = 0, oopsAt = 0;
function step(dt) {
  if (Run.on && !paused) Run.update(dt); else if (Camp.on) Camp.update(dt);
  if (!paused) { FX.update(dt); tickTimers(dt); }
}
// Whatever goes wrong in one frame, the game carries on. If it keeps going wrong, go home with everything saved.
function stuck() { if (document.querySelector('.stuck')) return; renderer.setAnimationLoop(null); try { save(); } catch {} document.body.insertAdjacentHTML('beforeend', '<div class="stuck" role="alertdialog" aria-label="Oops"><h1>Oops!</h1><p>The game got stuck. Your things are safe.</p><button class="btn go" onclick="location.reload()">Start again</button></div>'); for (const i of ['screen', 'hud', 'modal']) $(i).inert = true; document.querySelector('.stuck button').focus(); }
function safely(f) {
  try { f(); } catch (err) { console.error(err); const now = performance.now(); oops = now - oopsAt < 4000 ? oops + 1 : 1; oopsAt = now; if (oops < 4) return; oops = 0; homes = homes.filter(t => now - t < 15000); homes.push(now); if (homes.length > 2) return stuck(); try { keepRun(); Run.on = false; save(); P() ? goCamp() : goPlayers(); UI.toast('Oops! Back to camp. Your things are safe.'); } catch (e2) { console.error(e2); location.reload(); } }
}
// Slower computers get a lower resolution rather than a jerky game, but only where that actually helps.
// Each place (a run, or camp and menus) is measured by itself: a fast camp must never be averaged with a slow run.
function tune(raw) {
  const w = Run.on ? 'run' : 'camp'; if (w !== where || paused) { slowT = frames = 0; if (w === where) return; where = w; if (tried) { renderer.setPixelRatio(tried.pr); resize(); tried = null; } if (w === 'run' && settled && again < 3) { settled = false; again++; } return; }
  if (raw > .25 || document.hidden || Pics.q.size || Camp.on && Camp.todo?.length) { slowT = frames = 0; return; } slowT += raw; frames++; if (slowT < 2.5) return; const f = frames / slowT, pr = renderer.getPixelRatio(); slowT = frames = 0;
  // A screen that jumps from 60 to 30 shows nothing for one small step, so try a second before giving up.
  if (tried) { if (f < tried.f * 1.12) { const low = Math.max(.7, tried.pr * .64); if (!tried.two && low < pr - .02) { tried.two = 1; renderer.setPixelRatio(low); resize(); return; } renderer.setPixelRatio(tried.pr); resize(); settled = true; if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } } tried = null; return; }
  // Twenty fast seconds of play: try one step sharper. If that is too much, go back and leave it there.
  if (trial) { if (!Run.on || paused) return; if (f < 50) { renderer.setPixelRatio(trial.pr); resize(); ups = 9; settled = true; trial = null; return; } if (++trial.n >= 4) trial = null; return; }
  if (Run.on && !paused) { if (f < 56) good = 0; else if (pr < FULL - .01 && ups < 2 && ++good >= 8) { good = 0; ups++; trial = { pr, n: 0 }; renderer.setPixelRatio(Math.min(FULL, pr / .8)); resize(); return; } }
  if (settled) return; if (f < 42) { if (pr > .8) { tried = { f, pr }; renderer.setPixelRatio(Math.max(.75, pr * .8)); resize(); } else if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } }
}
function frame(now) {
  if (LOST.on && (LOST.t += Math.min(.25, (now - last) / 1000)) > 3) { try { if (Run.on) Run.stash(); } catch {} return stuck(); }      // the graphics never came back
  const raw = (now - last) / 1000, dt = Math.min(.05, Math.max(0, raw)); last = now; Pics.frame = true; safely(() => step(dt)); safely(() => Pics.fill(8)); tune(raw); safely(() => renderer.render(scene, camera)); Pics.frame = false;      // a new size empties the canvas, so it is chosen before drawing
  const p = P(); if (p && Run.on && !paused) {   // each player has his own clock, and ten minutes away counts as a break
    const w = Date.now(); if (w - p.play.at > 6e5) p.play.ms = 0; p.play.at = w; p.play.ms += dt * 1000;
    if (p.breakMin && p.play.ms > p.breakMin * 6e4 && Run.state === 'end' && Run.shown && !$('modal').className) { p.play.ms = 0; save(); $('modal').className = 'show'; $('modal').innerHTML = `<div class="panel"><img class="nap" src="${UI.face(p)}" alt=""><h2>${SP[p.lead].name} is sleepy!</h2><p>You've played a good long while. Time to stretch, drink some water and rest your eyes?</p><div class="row"><button class="btn go" data-act="breakstop">Take a break</button><button class="btn alt" data-act="breakok">A bit more</button></div></div>`; }
  }
}
// Get the graphics card ready for everything a run draws while the loading screen is still up, so the first run starts without a hitch.
function prewarm() {
  const root = new THREE.Group(), geo = creatureGeo('pip', {}), I = (m, col) => { const q = new THREE.InstancedMesh(geo, m, 1); q.setMatrixAt(0, new THREE.Matrix4()); if (col) q.setColorAt(0, new THREE.Color('#fff')); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; return q; };
  const a = I(M.toy, true), b = I(M.scenery), c = new THREE.Mesh(geo, M.scenery), gate = new Gate(3, 5); b.customDepthMaterial = M.sceneryDepth; c.castShadow = c.receiveShadow = true; c.frustumCulled = false; gate.g.traverse(o => { o.frustumCulled = false; }); gate.arrow.visible = true; const br = new Bridge(9, 0); br.setup({ target: 10, kind: 'to10', label: v => v }); br.place(5, 0); br.g.traverse(o => { o.frustumCulled = false; }); br.g.scale.setScalar(.01); const lane = new THREE.Mesh(SHAPE.lane, bendy(new THREE.MeshBasicMaterial({ map: HAZARD, transparent: true, opacity: .5, depthWrite: false }))); lane.frustumCulled = false; root.add(lane); World.root.traverse(o => { for (const m of [].concat(o.material ?? [])) KEEP.add(m); }); gate.g.scale.setScalar(.01); root.add(a, b, c); root.scale.setScalar(.01); scene.add(root); renderer.render(scene, camera); scene.remove(root); runRoot.remove(gate.g, br.g); /* its material stays, or the program would go with it */ a.dispose(); b.dispose();
}
Snd.set(DB.sound, DB.music); Camp.init();
{ const o = new MutationObserver(() => { const up = $('modal').classList.contains('show'); $('screen').inert = up; $('hud').inert = up || paused; }); o.observe($('modal'), { attributes: true, attributeFilter: ['class'] }); o.observe($('screen'), { childList: true, attributes: true, attributeFilter: ['class'] }); }
Promise.race([document.fonts.load('700 40px Fredoka').catch(() => {}), new Promise(r => setTimeout(r, 1500))]).then(() => { try { prewarm(); } catch (e) { console.error(e); } DB.cur = -1; goPlayers(); $('boot').remove(); renderer.setAnimationLoop(frame); });
window.claude?.hot?.snapshot?.(() => ({}));
