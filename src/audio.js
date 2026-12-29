// =============================================================================
// AUDIO: synthesized effects, a little band that plays each world's tune, and a reading voice.
// =============================================================================
const Snd = (() => {
  let ac, master, mus, fx, on = true, musicOn = true, noiseBuf;
  function unlock() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createDynamicsCompressor(); master.connect(ac.destination); fx = ac.createGain(); fx.gain.value = on ? .8 : 0; fx.connect(master); mus = ac.createGain(); mus.gain.value = on && musicOn ? .34 : 0; mus.connect(master); noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if (ac.state !== 'running') ac.resume(); } catch {} }
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  function tone(f, { t = 0, d = .15, type = 'triangle', to = f, v = .3, out = fx, a = .005, cut } = {}) {
    if (!ac || ac.state !== 'running') return; const T = ac.currentTime + t, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, T); if (to !== f) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), T + d);
    g.gain.setValueAtTime(.0001, T); g.gain.linearRampToValueAtTime(v, T + a); g.gain.exponentialRampToValueAtTime(.0001, T + d); let n = o; if (cut) { const q = ac.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; o.connect(q); n = q; } n.connect(g).connect(out); o.start(T); o.stop(T + d + .03);
  }
  function hiss({ t = 0, d = .15, v = .2, f = 2000, type = 'lowpass', out = fx } = {}) { if (!ac || ac.state !== 'running') return; const T = ac.currentTime + t, s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(v, T); g.gain.exponentialRampToValueAtTime(.0001, T + d); s.connect(q).connect(g).connect(out); s.start(T, Math.random() * .5); s.stop(T + d + .02); }
  let coinN = 0, coinT = 0;
  const S = {
    coin() { const n = performance.now(); coinN = n - coinT < 400 ? Math.min(coinN + 1, 14) : 0; coinT = n; const p = [0, 2, 4, 7, 9][coinN % 5] + 12 * Math.floor(coinN / 5); tone(hz(79 + p), { d: .09, type: 'square', v: .07 }); tone(hz(86 + p), { t: .045, d: .16, type: 'square', v: .07 }); },
    jump() { tone(300, { to: 720, d: .16, type: 'sine', v: .3 }); }, land() { hiss({ d: .07, v: .12, f: 500 }); },
    tap() { tone(520, { d: .07, type: 'triangle', v: .22, to: 700 }); },
    good(k = 0) { [0, 4, 7, 12].forEach((n, i) => tone(hz(72 + n + Math.min(k, 7)), { t: i * .055, d: .22, type: 'triangle', v: .3 })); tone(hz(96 + Math.min(k, 7)), { t: .22, d: .3, type: 'sine', v: .14 }); },
    pop(i = 0) { tone(420 + i * 55, { to: 900 + i * 60, d: .08, type: 'sine', v: .2 }); },
    boing() { tone(240, { to: 90, d: .3, type: 'sawtooth', v: .16, cut: 900 }); tone(150, { t: .04, to: 300, d: .24, type: 'sine', v: .3 }); },
    bonk() { tone(190, { to: 60, d: .2, type: 'square', v: .16, cut: 700 }); hiss({ d: .12, v: .3, f: 900 }); },
    whoosh() { hiss({ d: .4, v: .22, f: 1400, type: 'bandpass' }); tone(200, { to: 900, d: .35, type: 'sine', v: .1 }); },
    clunk() { hiss({ d: .1, v: .4, f: 700 }); tone(170, { to: 110, d: .12, type: 'triangle', v: .4 }); },
    hit() { hiss({ d: .25, v: .5, f: 800 }); tone(120, { to: 45, d: .3, type: 'square', v: .3, cut: 500 }); },
    roar(w = 0, mad) { const k = [1, 1.25, 1.12, .84, .75, .94][w] ?? 1; if (mad) { tone(180 * k, { to: 420 * k, d: .35, type: 'sawtooth', v: .2, cut: 900 }); tone(420 * k, { t: .3, to: 90 * k, d: .7, type: 'sawtooth', v: .26, cut: 800 }); } tone(110 * k, { to: 55 * k, d: .9, type: 'sawtooth', v: .28, cut: 500 }); tone(73 * k, { to: 45, d: .9, type: 'square', v: .2, cut: 380 }); hiss({ d: .8, v: .16, f: 500 }); },
    crack(i) { hiss({ d: .07, v: .5, f: 2600, type: 'highpass' }); tone(500 + i * 130, { d: .1, type: 'triangle', v: .3 }); },
    win() { [[0, 72], [.12, 76], [.24, 79], [.36, 84], [.36, 76], [.62, 81], [.62, 77], [.8, 84], [.8, 88], [.8, 79]].forEach(([t, n]) => tone(hz(n), { t, d: t > .7 ? .9 : .24, type: 'triangle', v: .24 })); },
    star(n = 0) { [0, 7, 12].forEach((k, i) => tone(hz(76 + n * 3 + k), { t: i * .05, d: .35, type: 'triangle', v: .28 })); hiss({ d: .15, v: .12, f: 5000, type: 'highpass' }); },
    legend() { for (let i = 0; i < 16; i++) tone(hz(60 + [0, 4, 7, 11, 14][i % 5] + 12 * Math.floor(i / 5)), { t: i * .06, d: .5, type: 'sine', v: .16 }); },
    chirp(k = 0) { const b = 700 + (k * 97 % 500); tone(b, { to: b * 1.6, d: .09, type: 'sine', v: .2 }); tone(b * 1.3, { t: .1, to: b * 1.9, d: .1, type: 'sine', v: .2 }); },
    level() { [0, 5, 9, 12, 17].forEach((n, i) => tone(hz(67 + n), { t: i * .08, d: .4, type: 'square', v: .09 })); },
    warn() { tone(880, { d: .08, type: 'square', v: .05 }); },
  };
  // ---- the band: chords + a motif that repeats and answers itself ----
  const TUNES = {
    camp: { bpm: 92, root: 60, prog: [0, 9, 5, 7], minor: [0, 1, 0, 0], mel: [7, -1, 9, 7, 4, -1, 2, 4, 5, -1, 4, 2, 0, -1, -1, -1], sw: 1, soft: 1 },
    meadow: { bpm: 132, root: 60, prog: [0, 7, 9, 5], minor: [0, 0, 1, 0], mel: [0, 4, 7, 4, 9, 7, -1, 4, 5, 4, 2, 4, 7, -1, 7, -1] },
    beach: { bpm: 120, root: 62, prog: [0, 5, 7, 5], minor: [0, 0, 0, 0], mel: [7, -1, 4, 7, -1, 9, 7, -1, 12, -1, 9, 7, -1, 4, 2, -1], sw: 1 },
    candy: { bpm: 144, root: 65, prog: [0, 9, 2, 7], minor: [0, 1, 1, 0], mel: [12, 7, 4, 7, 12, 7, 4, 7, 14, 9, 5, 9, 11, 7, 4, 2] },
    volcano: { bpm: 126, root: 57, prog: [0, 8, 3, 10], minor: [1, 0, 0, 0], mel: [0, -1, 0, 3, 5, -1, 3, 0, 7, -1, 7, 5, 3, 5, 3, -1], drum: 1 },
    ice: { bpm: 112, root: 64, prog: [0, 4, 5, 7], minor: [0, 1, 0, 0], mel: [16, 12, 7, -1, 14, 11, 7, -1, 12, 9, 5, -1, 14, 11, 7, -1], bell: 1 },
    space: { bpm: 136, root: 58, prog: [0, 3, 10, 5], minor: [1, 0, 0, 0], mel: [0, 7, 12, 7, 3, 7, 12, 15, 0, 7, 10, 7, 5, 7, 12, 10], synth: 1 },
    boss: { bpm: 152, root: 52, prog: [0, 0, 8, 7], minor: [1, 1, 0, 0], mel: [0, 0, 12, 0, 0, 10, 0, 7, 0, 0, 12, 0, 8, 7, 3, 2], drum: 1, synth: 1 },
  };
  let tune = null, step = 0, nextT = 0, hot = 0, rage = false;
  function sched() {
    if (!ac || !tune || ac.state !== 'running' || !on || !musicOn) return; const T = TUNES[tune], q = 60 / (T.bpm * (rage ? 1.12 : 1)) / 2; if (nextT < ac.currentTime - .3) nextT = ac.currentTime + .05;
    while (nextT < ac.currentTime + .25) {
      const s = step % 64, bar = Math.floor(s / 8) % 4, k = s % 8, c = T.root + T.prog[bar], third = T.minor[bar] ? 3 : 4, sw = T.sw && k % 2 ? q * .22 : 0, t = nextT - ac.currentTime + sw, o = { t, out: mus };
      if (k === 0 || k === 3 || k === 6 || (hot && k % 2 === 0)) tone(hz(c - 24 + (k === 6 ? 7 : 0)), { ...o, d: q * 1.7, type: 'triangle', v: .5 });
      if (k === 2 || k === 6 || (T.soft && k === 0)) for (const n of [0, third, 7]) tone(hz(c + n), { ...o, d: q * (T.soft ? 3 : .9), type: T.synth ? 'sawtooth' : 'triangle', v: .1, cut: 1800 });
      let m = T.mel[s % 16]; const phrase = Math.floor(s / 16); if (phrase === 3 && k > 3) m = [4, 2, 0, -1][k - 4]; if (m >= 0 && !(phrase === 2 && k % 2)) { let n = m; if (T.minor[0] === 0 && [1, 3, 6, 8, 10].includes(n % 12)) n--; tone(hz(T.root + 12 + n), { ...o, d: q * (T.bell ? 2.4 : 1.15), type: T.bell ? 'sine' : T.synth ? 'sawtooth' : 'square', v: T.bell ? .24 : .085, cut: T.bell ? undefined : 2600 }); }
      if (!T.soft) { if (k % 4 === 0) { tone(130, { ...o, to: 45, d: .13, type: 'sine', v: .55 }); } if (k % 4 === 2) hiss({ ...o, d: .11, v: .2, f: 1800, type: 'highpass' }); hiss({ ...o, d: .03, v: k % 2 ? .05 : .09, f: 7000, type: 'highpass' }); if (T.drum && (k === 3 || k === 7)) tone(95, { ...o, to: 60, d: .14, type: 'sine', v: .4 }); }
      step++; nextT += q;
    }
  }
  setInterval(sched, 60);
  // ---- reading voice ----
  let voice = null; const synth = window.speechSynthesis;
  function pickVoice() { const v = synth?.getVoices() ?? []; const en = v.filter(x => /^en/i.test(x.lang)); voice = en.find(x => /samantha|google us|aria|jenny|ava|zira/i.test(x.name)) ?? en.find(x => /en[-_]US/i.test(x.lang)) ?? en[0] ?? null; }
  if (synth) { pickVoice(); synth.addEventListener?.('voiceschanged', pickVoice); }
  let calm = 0;
  // Tips and questions wait for each other; anything else interrupts.
  function say(text, force, queue) { if (!synth || (!on && !force)) return; try { const now = performance.now(); if (!(queue && now < calm)) synth.cancel(); if (queue) calm = now + 4000; const u = new SpeechSynthesisUtterance(String(text).replace(/−/g, ' minus ').replace(/×/g, ' times ').replace(/÷/g, ' divided by ').replace(/ = \?/g, '').replace(/ = /g, ' equals ').replace(/\?(?= )/g, ' what ').replace(/(\d)\/(\d)/g, '$1 over $2')); if (voice) u.voice = voice; u.rate = .95; u.pitch = 1.1; if (mus && ac) { const g = mus.gain; g.setTargetAtTime(on && musicOn ? .14 : 0, ac.currentTime, .1); u.onend = u.onerror = () => g.setTargetAtTime(on && musicOn ? .34 : 0, ac.currentTime, .3); } synth.speak(u); } catch {} }
  document.addEventListener('visibilitychange', () => { if (!ac) return; document.hidden ? ac.suspend() : ac.resume(); });
  return { ...S, unlock, say, hush() { synth?.cancel(); }, music(t) { if (tune !== t) { tune = t; step = 0; } }, set hot(v) { hot = v; }, set rage(v) { rage = v; }, set(sound, music) { on = sound; musicOn = music; if (ac) { fx.gain.value = on ? .8 : 0; mus.gain.value = on && musicOn ? .34 : 0; } if (!on) synth?.cancel(); }, get talking() { return !!synth?.speaking; }, get willSpeak() { return on && this.canSpeak; }, get canSpeak() { return !!(synth && (synth.getVoices().length || voice)); } };
})();
