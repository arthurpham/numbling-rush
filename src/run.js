// =============================================================================
// RUN: one level. Steer, jump, grab coins between maths moments (doors, grow gates, bridges, a boss).
// The crew always waits as long as the player needs; quick answers just mean no stopping.
// =============================================================================
const LANE3 = [-3.3, 0, 3.3], LANE2 = [-2.5, 2.5], DOOR_COL = ['#2f8dff', '#ff9d1a', '#e8468f'];
const CREW_CAP = 90;

// ---- shared shapes ----
const SHAPE = {
  coin: (() => { const g = new THREE.CylinderGeometry(.46, .46, .13, 20); g.rotateX(Math.PI / 2); return g; })(),
  arch(n) { const k = new Sculpt(), xs = n === 3 ? [-4.95, -1.65, 1.65, 4.95] : [-4.95, 0, 4.95]; for (const x of xs) { k.add(cyl(.5, .56, 14), ['#7a56d8', '#a98bff'], { p: [x, 2, 0], s: [.62, 4, .62] }); k.add(ball(14), ['#ffb300', '#ffe680'], { p: [x, 4.55, 0], s: .72 }); k.add(cyl(.5, .5, 14), '#5c3db8', { p: [x, .15, 0], s: [1, .3, 1] }); } k.add(caps(.3, 9.6), ['#7a56d8', '#a98bff'], { p: [0, 4.0, 0], r: [0, 0, Math.PI / 2] }); return k.build(); },
  door: (() => { const g = new THREE.BoxGeometry(1, 1, 1); return g; })(),
  log: (() => { const k = new Sculpt(); k.add(cyl(.5, .5, 14), ['#8a5230', '#b87542'], { r: [0, 0, Math.PI / 2], p: [0, .5, 0], s: [.95, 4.2, .95] }); for (const s of [-1, 1]) { k.add(cyl(.5, .5, 14), '#f0c98a', { r: [0, 0, Math.PI / 2], p: [s * 2.1, .5, 0], s: [.8, .06, .8] }); k.add(cyl(.5, .5, 14), '#c98f55', { r: [0, 0, Math.PI / 2], p: [s * 2.12, .5, 0], s: [.4, .06, .4] }); } for (const x of [-1.2, .1, 1.3]) k.add(torus(.49, .06), '#ff5d5d', { p: [x, .5, 0], r: [0, Math.PI / 2, 0] }); return k.build(); })(),
  block: (() => { const k = new Sculpt(); k.add(lumpy(1, .12, 1), ['#6b5f86', '#b9aed2'], { p: [0, .9, 0], s: [1.25, 1.25, 1] }); for (const [x, y] of [[-.35, 1.25], [.35, 1.25]]) { k.add(ball(10), '#ffffff', { p: [x, y, .82], s: [.36, .4, .2] }); k.add(ball(8), '#2b1f4a', { p: [x * .85, y - .03, .93], s: [.2, .24, .12] }); k.add(caps(.05, .26), '#2b1f4a', { p: [x, y + .26, .92], r: [0, 0, Math.PI / 2 + Math.sign(x) * .4] }); } k.add(caps(.05, .3), '#2b1f4a', { p: [0, .72, .95], r: [0, 0, Math.PI / 2] }); return k.build(); })(),
  roller: (() => { const k = new Sculpt(); k.add(ball(20), ['#e0355a', '#ff7d93'], { s: 1.7 }); for (let i = 0; i < 18; i++) { const y = 1 - (i + .5) / 9, r = Math.sqrt(1 - y * y), a = i * 2.4, n = V3(Math.cos(a) * r, y, Math.sin(a) * r), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), n)); k.add(cone(7), ['#ffd0a0', '#ffffff'], { p: n.multiplyScalar(.98).toArray(), r: [e.x, e.y, e.z], s: [.36, .5, .36] }); } return k.build(); })(),
  magnet: (() => { const k = new Sculpt(); k.add(torus(.45, .17, Math.PI), '#ff3f5c', { p: [0, .1, 0] }); for (const s of [-1, 1]) { k.add(cyl(.5, .5, 10), '#ff3f5c', { p: [s * .45, -.1, 0], s: [.34, .4, .34] }); k.add(cyl(.5, .5, 10), '#eef2ff', { p: [s * .45, -.4, 0], s: [.35, .24, .35] }); } return k.build(); })(),
  rocket: (() => { const k = new Sculpt(); k.add(ball(14), ['#dfe6ff', '#ffffff'], { s: [.6, 1.4, .6] }); k.add(cone(12), '#ff4f6b', { p: [0, .6, 0], s: [.42, .5, .42] }); k.add(ball(8), '#4fc3f7', { p: [0, .15, .25], s: .26 }); for (const s of [-1, 1]) k.add(box(), '#ff4f6b', { p: [s * .32, -.45, 0], r: [0, 0, s * .3], s: [.26, .4, .08] }); k.add(cone(8), ['#ffe95c', '#ff9a2e'], { p: [0, -.85, 0], r: [Math.PI, 0, 0], s: [.3, .5, .3] }); return k.build(); })(),
  shield: (() => { const k = new Sculpt(); k.add(ball(16), ['#2f8dff', '#8fd0ff'], { s: [1.05, 1.15, .4] }); k.add(ball(12), '#ffffff', { p: [0, 0, .1], s: [.6, .7, .3] }); k.add(ball(12), '#ffc21a', { p: [0, 0, .16], s: [.36, .42, .3] }); return k.build(); })(),
  chest: (() => { const k = new Sculpt(); k.add(box(), ['#8a4a22', '#b56a34'], { p: [0, .6, 0], s: [2.2, 1.2, 1.4] }); k.add(cyl(.5, .5, 18), ['#a85d2c', '#d08a4c'], { p: [0, 1.2, 0], r: [0, 0, Math.PI / 2], s: [1.4, 2.2, 1.4] }); for (const x of [-.8, 0, .8]) k.add(box(), '#ffc21a', { p: [x, .75, 0], s: [.2, 1.6, 1.46] }); k.add(ball(10), '#ffe680', { p: [0, 1.05, .74], s: .42 }); return k.build(); })(),
  finish: (() => { const k = new Sculpt(); for (const s of [-1, 1]) { k.add(cyl(.5, .5, 14), '#ffffff', { p: [s * 5.2, 2.6, 0], s: [.7, 5.2, .7], paint: (x, y) => Math.floor((y + .5) * 8) % 2 ? '#ff4f6b' : null }); k.add(ball(14), ['#ffb300', '#ffe680'], { p: [s * 5.2, 5.5, 0], s: 1.1 }); } for (let i = 0; i < 20; i++) for (let j = 0; j < 3; j++) k.add(box(), (i + j) % 2 ? '#ffffff' : '#2b1f4a', { p: [-4.75 + i * .5, 4.2 + j * .5, 0], s: [.5, .5, .24] }); return k.build(); })(),
  arrow: (() => { const k = new Sculpt(); k.add(cone(20), '#2b1f4a', { p: [0, 0, -.06], r: [Math.PI, 0, 0], s: [1.7, 1.35, .2] }); k.add(cone(20), '#ffe23d', { p: [0, .02, .06], r: [Math.PI, 0, 0], s: [1.3, 1.02, .24] }); return k.build(); })(),
  wave: (() => { const k = new Sculpt(); for (let i = 0; i < 13; i++) { const x = -6 + i, c = ['#1fa8dc', '#8ff0ff']; k.add(ball(12), c, { p: [x, .3, 0], s: [1.5, 1.1, 1.3] }); k.add(ball(10), '#ffffff', { p: [x + .1, .82 + (i % 2) * .08, .16], s: [.95, .32, .6] }); } return k.build(); })(),
  gumball: (() => { const k = new Sculpt(); k.add(new THREE.SphereGeometry(.95, 24, 16), '#ff5fa8', { paint: (x, y, z) => (Math.atan2(y, z) / TAU * 6 + 60 + x * 1.2) % 2 < 1 ? '#ffffff' : null }); return k.build(); })(),
  snowball: (() => { const k = new Sculpt(); k.add(lumpy(.95, .05, 2), ['#bfe0ff', '#ffffff']); for (const [x, y, z] of [[.5, .5, .6], [-.6, .2, .6], [.1, -.7, .5], [.6, -.2, -.6], [-.4, .6, -.5]]) k.add(ball(8), '#9cc8ee', { p: [x, y, z], s: .34 }); return k.build(); })(),
  meteor: (() => { const k = new Sculpt(); k.add(lumpy(.85, .2, 1), ['#ff6a1f', '#5a3448']); k.add(cone(9), ['#ffd23d', '#ff5a1f'], { p: [0, 1.25, 0], s: [1.3, 1.7, 1.3] }); return k.build(); })(),
  lava: (() => { const k = new Sculpt(); k.add(box(), '#ff5a14', { p: [0, .05, 0], s: [10, .05, 3.2] }); for (let i = 0; i < 16; i++) k.add(ball(8), i % 2 ? '#ffd23d' : '#ff9a2e', { p: [-4.6 + i * .6, .07, Math.sin(i * 2.3) * 1.2], s: [.7, .06, .4] }); for (const s of [-1, 1]) for (let i = 0; i < 15; i++) k.add(lumpy(.4, .2, 0), ['#3b2438', '#7a4a5c'], { p: [-4.9 + i * .7, .1, s * 1.65], s: [1, .6, .8] }); return k.build(); })(),
  pad: (() => { const k = new Sculpt(); k.add(cyl(.45, .5, 14), '#fff3dd', { p: [0, .25, 0], s: [1, .5, 1] }); k.add(new THREE.SphereGeometry(.5, 22, 9, 0, TAU, 0, Math.PI / 2), ['#ff4f8b', '#ff8fb8'], { p: [0, .42, 0], s: [2.6, 1, 2.6] }); for (const a of [0, 1.26, 2.5, 3.8, 5]) k.add(ball(8), '#ffffff', { p: [Math.cos(a) * .72, .78, Math.sin(a) * .72], s: [.42, .16, .42] }); return k.build(); })(),
  hoop: (() => { const k = new Sculpt(); k.add(new THREE.TorusGeometry(1.7, .2, 10, 32), ['#5df2e0', '#ff72c6'], { p: [0, 1.8, 0] }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.add(ball(8), '#ffffff', { p: [Math.cos(a) * 1.7, 1.8 + Math.sin(a) * 1.7, .16], s: .22 }); } return k.build(); })(),
  ice: (() => { const k = new Sculpt(); k.add(box(), '#d9f5ff', { p: [0, .05, 0], s: [9.9, .04, 1] }); return k.build(); })(),
  lane: (() => new THREE.PlaneGeometry(3, 24, 1, 30).rotateX(-Math.PI / 2))(),
  chestB: (() => { const k = new Sculpt(); k.add(box(), ['#8a4a22', '#b56a34'], { p: [0, .6, 0], s: [2.2, 1.2, 1.4] }); for (const x of [-.8, .8]) k.add(box(), '#ffc21a', { p: [x, .6, 0], s: [.2, 1.24, 1.46] }); k.add(box(), '#ffe680', { p: [0, 1.17, 0], s: [1.9, .08, 1.1] }); for (let i = 0; i < 12; i++) k.add(ball(8), ['#ffd23d', '#ffb300'], { p: [-.8 + (i % 6) * .32, 1.22, -.3 + Math.floor(i / 6) * .5], s: [.42, .2, .42] }); return k.build(); })(),
  chestL: (() => { const k = new Sculpt(); k.add(new THREE.CylinderGeometry(.5, .5, 1, 18, 1, false, 0, Math.PI), ['#a85d2c', '#d08a4c'], { r: [0, 0, Math.PI / 2], p: [0, 0, .7], s: [1.4, 2.24, 1.4] }); for (const x of [-.8, .8]) k.add(new THREE.CylinderGeometry(.52, .52, .2, 18, 1, false, 0, Math.PI), '#ffc21a', { r: [0, 0, Math.PI / 2], p: [x, 0, .7], s: [1.42, 1, 1.42] }); k.add(box(), '#7a3f1c', { p: [0, .02, .7], s: [2.2, .05, 1.38] }); return k.build(); })(),
  lock: (() => { const k = new Sculpt(); k.add(box(), ['#ffb300', '#ffe680'], { s: [.7, .6, .25] }); k.add(torus(.24, .07, Math.PI), '#d5dbe8', { p: [0, .3, 0] }); k.add(ball(8), '#2b1f4a', { p: [0, .04, .12], s: [.16, .16, .08] }); k.add(box(), '#2b1f4a', { p: [0, -.1, .13], s: [.07, .2, .04] }); return k.build(); })(),
  plank: box(),
};
SHAPE.arch3 = SHAPE.arch(3); SHAPE.arch2 = SHAPE.arch(2);
for (const g of Object.values(SHAPE)) if (g.isBufferGeometry) g.userData.keep = true;
const HAZARD = canvasTex(128, 128, (c, W) => { c.fillStyle = '#c0082c'; c.fillRect(0, 0, W, W); c.strokeStyle = '#ffffff'; c.lineWidth = 20; c.lineJoin = 'round'; c.beginPath(); c.moveTo(14, 38); c.lineTo(64, 92); c.lineTo(114, 38); c.stroke(); c.fillStyle = '#ffffff'; c.fillRect(0, 0, 5, W); c.fillRect(W - 5, 0, 5, W); }, [1, 8]);
const RING = new THREE.CircleGeometry(1.5, 32).rotateX(-Math.PI / 2);

// Big friendly number on a door. Fractions are stacked the way teachers write them.
function drawSign(tex, text, col, { dim = false } = {}) {
  const c = tex.image.getContext('2d'), W = tex.image.width, H = tex.image.height; c.clearRect(0, 0, W, H);
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, shade(col, .25)); g.addColorStop(1, shade(col, -.12)); c.fillStyle = dim ? '#8f88a5' : g; c.fillRect(0, 0, W, H);
  c.strokeStyle = '#ffffffcc'; c.lineWidth = 14; c.beginPath(); c.roundRect(16, 16, W - 32, H - 32, 36); c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; const s = String(text), f = s.match(/^(\d+)\/(\d+)$/);
  const put = (t, x, y, z) => { c.font = `700 ${z}px Fredoka, sans-serif`; while (c.measureText(t).width > W - 70 && z > 40) c.font = `700 ${z -= 8}px Fredoka, sans-serif`; c.lineWidth = z * .16; c.strokeStyle = '#2b1f4a'; c.strokeText(t, x, y); c.fillStyle = '#fff'; c.fillText(t, x, y); };
  if (f) { put(f[1], W / 2, H * .3, 120); put(f[2], W / 2, H * .74, 120); c.fillStyle = '#2b1f4a'; c.fillRect(W * .25, H / 2 - 10, W / 2, 20); c.fillStyle = '#fff'; c.fillRect(W * .27, H / 2 - 5, W * .46, 10); } else put(s, W / 2, H * .53, 190);
  if (dim) { c.strokeStyle = '#ff3f5ccc'; c.lineWidth = 30; c.lineCap = 'round'; c.beginPath(); c.moveTo(60, 60); c.lineTo(W - 60, H - 60); c.moveTo(W - 60, 60); c.lineTo(60, H - 60); c.stroke(); }
  tex.needsUpdate = true;
}

class Gate {
  constructor(n, d) {
    this.n = n; this.d = d; this.lanes = n === 3 ? LANE3 : LANE2; this.g = new THREE.Group(); this.g.position.z = -d;
    const a = new THREE.Mesh(n === 3 ? SHAPE.arch3 : SHAPE.arch2, M.toy); a.castShadow = true; this.g.add(a);
    this.doors = this.lanes.map((x, i) => { const c = document.createElement('canvas'); c.width = n === 3 ? 320 : 460; c.height = 330; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const col = n === 3 ? DOOR_COL[i] : ['#12b5a5', '#8a5cf6'][i]; drawSign(tex, '?', col); const m = new THREE.Mesh(SHAPE.door, bendy(new THREE.MeshStandardMaterial({ map: tex, roughness: .5, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .28 }))); m.position.set(x, 1.85, 0); m.scale.set(n === 3 ? 2.7 : 4.3, 3.3, .3); m.castShadow = true; this.g.add(m); return { m, tex, col, x, open: 0, vy: 0, shake: 0, dead: false, label: '?' }; });
    this.arrow = new THREE.Mesh(SHAPE.arrow, M.glow); this.arrow.visible = false; this.g.add(this.arrow);
    runRoot.add(this.g);
  }
  label(i, t) { const q = this.doors[i]; q.label = t; q.dead = false; drawSign(q.tex, t, q.col); }
  kill(i) { const q = this.doors[i]; q.dead = true; q.shake = .5; drawSign(q.tex, q.label, q.col, { dim: true }); }
  arrowY() { return innerHeight < 560 || innerWidth > innerHeight && $('pic').firstChild ? 3.9 : 5; }
  open(i) { this.doors[i].open = 1; }
  update(dt, sel, t) { const show = sel != null && !this.doors[sel].open; this.arrow.visible = show; if (show) { this.arrow.position.x = damp(this.arrow.position.x, this.lanes[sel], 16, dt); this.arrow.position.y = this.arrowY() + Math.sin(t * 7) * .22; this.arrow.position.z = .5; } this.doors.forEach((q, i) => { q.shake = Math.max(0, q.shake - dt); const hot = sel === i && !q.dead && !q.open, w = this.n === 3 ? 2.7 : 4.3; const s = damp(q.m.scale.y / 3.3, hot ? 1.1 + Math.sin(t * 9) * .025 : 1, 14, dt); q.m.scale.set(w * s, 3.3 * s, .3); q.m.material.emissiveIntensity = damp(q.m.material.emissiveIntensity, hot ? .6 : .25, 12, dt); if (q.open) { q.vy += 30 * dt; q.m.position.y += q.vy * dt; q.m.rotation.x -= dt * 5; if (Run.d > this.d - 1.4) { q.fade = (q.fade ?? 1) - dt * 7; q.m.material.transparent = true; q.m.material.opacity = Math.max(0, q.fade); q.m.castShadow = false; if (q.fade <= 0) q.m.visible = false; } } q.m.position.x = q.x + Math.sin(q.shake * 60) * q.shake * .5; }); }
  dispose() { runRoot.remove(this.g); for (const q of this.doors) { q.tex.dispose(); q.m.material.dispose(); } }
}

// ---- the crowd that follows the leader ----
const Crew = {
  list: [], meshes: [], n: 0,
  setup(ids) { for (const m of this.meshes) { runRoot.remove(m); m.dispose(); } this.ids = ids; this.meshes = ids.map(id => { const m = new THREE.InstancedMesh(creatureGeo(id, { happy: true }), M.toy, CREW_CAP + 20); m.frustumCulled = false; m.castShadow = true; m.count = 0; for (let i = 0; i < CREW_CAP + 20; i++) m.setColorAt(i, _tint.setHSL((i * .37) % 1, .5, .86 + (i % 5) * .035)); runRoot.add(m); return m; }); this.list = []; this.n = 0; },
  set(n, pop = true) { n = Math.max(1, Math.min(999, Math.round(n))); const was = this.n; this.n = n; const want = Math.min(CREW_CAP, n - 1); let live = this.list.filter(c => !c.out).length; while (live < want) { this.list.push({ sp: this.list.length % this.ids.length, x: Run.x + (Math.random() - .5) * 2, y: 0, z: 1, s: pop ? 0 : 1, ph: Math.random() * TAU, hop: 8 + Math.random() * 4, delay: pop ? Math.random() * .5 : 0, out: 0, atk: 0 }); live++; } if (live > want) { let k = live - want; for (let i = this.list.length - 1; i >= 0 && k; i--) if (!this.list[i].out) { const c = this.list[i]; c.out = 1; c.vx = (Math.random() - .5) * 14; c.vy = 7 + Math.random() * 5; c.vz = Math.random() * 6; k--; } } return n - was; },
  attack(k) { let i = 0; for (const c of this.list) if (!c.out && i < k) { c.atk = 1; c.at = -i * .045; i++; } },
  hist: new Float32Array(64), histY: new Float32Array(64), hd: 0,
  update(dt, t) {
    const R_ = Run; let k = 0; const live = this.list.filter(c => !c.out).length, rm = .6 * Math.sqrt(live + 2), sx = Math.min(1, 3.7 / rm), sz = Math.max(1, rm / 4.6);
    for (const m of this.meshes) m.count = 0;
    for (const c of this.list) {
      const slow = 1 - Math.exp(-dt * 9);
      if (c.delay > 0) { c.delay -= dt; if (c.delay <= 0) { FX.burst(R_.x, 1, -R_.d + 1, { n: 5, s: .22, sp: 4, up: 3, l: .4 }); if (k % 4 === 0) Snd.pop(Math.min(8, k / 4)); } k++; continue; }
      if (c.out) { c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.vy -= 26 * dt; c.s = Math.max(0, c.s - dt * .8); if (c.y < 0) { FX.burst(c.x, .3, -R_.d + c.z, { n: 6, c: '#ffffff', s: .3, sp: 3, up: 2, l: .4 }); c.s = 0; } }
      else {
        const r = .6 * Math.sqrt(k + 1.6), a = k * 2.39996, ox = Math.cos(a) * r * sx, oz = 1.2 + (Math.sin(a) + .55) * r * sz * .8 + (R_.face ? -.6 : 0); k++;
        const lag = clamp(oz / 9, 0, .9), tx = clamp(mix(R_.x, R_.lagX, lag) + ox * R_.squeeze, -4.7, 4.7);
        c.x += (tx - c.x) * slow; c.z += (oz - c.z) * slow; const dl = oz / Math.max(6, R_.v); c.y = R_.yAt(dl); c.s = Math.min(1, c.s + dt * 3.5);
      }
      let px = c.x, py = c.y + (R_.v > 1 || R_.cheer ? Math.abs(Math.sin(t * c.hop + c.ph)) * (R_.cheer ? .7 : .26) : Math.abs(Math.sin(t * 3 + c.ph)) * .05), pz = -R_.d + c.z, spin = 0;
      if (c.atk) { c.at += dt * 1.5; if (c.at >= 1) c.atk = 0; if (c.at > 0) { const q = c.at < .5 ? c.at * 2 : 2 - c.at * 2, b = R_.boss; if (b) { px = mix(px, b.g.position.x + Math.sin(c.ph) * 1.4, q); pz = mix(pz, b.g.position.z + 1.6, q); py += Math.sin(Math.min(1, q) * Math.PI * .62) * 4.6; spin = c.at * 14; } } }
      const m = this.meshes[c.sp]; _q.setFromEuler(_e.set(spin, (R_.faceT > .5 && !c.atk && !R_.cheer ? (1 - Math.min(1, (R_.faceT - .5) * 2)) * Math.PI + c.x * -.06 : Math.PI) + Math.sin(c.ph + t * 2) * .12, Math.sin(t * c.hop + c.ph) * .1)); const s = .62 * c.s * (1 + Math.sin(t * c.hop * 2 + c.ph) * .05);
      if (s > .01) m.setMatrixAt(m.count++, _m.compose(_v.set(px, py, pz), _q, _s.set(s, s, s)));
    }
    if (this.list.some(c => c.out && c.s <= 0)) this.list = this.list.filter(c => !(c.out && c.s <= 0));
    for (const m of this.meshes) m.instanceMatrix.needsUpdate = true;
  },
};
const _tint = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = V3(), _s = V3();

const runRoot = new THREE.Group(); scene.add(runRoot);
const coinMesh = new THREE.InstancedMesh(SHAPE.coin, M.gold, 260); coinMesh.frustumCulled = false; coinMesh.castShadow = true; runRoot.add(coinMesh);
const blob = new THREE.Mesh(new THREE.RingGeometry(.75, 1, 28).rotateX(-Math.PI / 2), bendy(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75, depthWrite: false }))); runRoot.add(blob);

const LEVELS = 8;
// D door, K keypad chest, G grow gate, B bridge, X boss, C endless checkpoint, S the chase (no sums, just running)
const PLANS = ['DDKDDG', 'DGDBDK', 'DKDGDDK', 'DDBDKGD', 'DKSDGKD', 'DGDKDBD', 'DBDGKDDK', 'DKGDBX'];
const COURSES = [PLANS, ['DKGDDK', 'DDBDKG', 'DGKDDBK', 'DKDGDBD', 'DGSDKSD', 'DBKDGDK', 'DGDDKBDK', 'DGKDBX'], ['GDKDDB', 'DKDBGDK', 'DGDSDKD', 'DBDGKDK', 'DKSGDSK', 'DDGKBDD', 'DKBDGDSD', 'DBGDKX']];      // two chases in level 5 from sunset on
// Endless: twelve sums between treasure stops, in a different order each time, and a short boss chase after every stop.
// The first two times he meets a skill he sees how it works even when he was right: it may have been a lucky door.
// After a mistake he has put right, the same: once a day for each sum.
const TAUGHT = new Set(), lesson = it => { const k = `${today()}|${DB.cur}|${it.key}`; if (!it.how || TAUGHT.has(k)) return false; TAUGHT.add(k); return true; };
// At most two of these in a level and never on two sums running; one that is skipped comes with a later sum. Right again, and quickly? Then once was enough.
const isNew = (it, ms = 9e3) => { const k = P().math.sk[it.skill]; if (it.why !== 'learn' || !it.how || !k || k.n > 8 || (k.sh ?? 0) >= 2) return false; if (k.sh === 1 && !k.h.includes('0') && ms < 4000) { k.sh = 2; return false; } if (Run.taught >= 2 || Run.lastHow === Run.asked - 1) return false; k.sh = (k.sh ?? 0) + 1; Run.taught++; return true; };
const BLOCKS = ['DKGDBDDKGDDB', 'DGKDDBDKDGBD', 'KDDGDBDKDDGB', 'DBDKGDDKDBGD'];
const DAILY = ['DKSGDBDK', 'DGDKSDBK', 'GDKDBDSD', 'DBKDGSDK', 'DSKDGDBK'];
// At sunset every boss has learned a trick, by moonlight a second one.
const BOSS_TRICK = [['slide', 'sweep'], ['twin', 'combo'], ['sweep', 'twin'], ['combo', 'slide'], ['twin', 'sweep'], ['sweep', 'combo']], TRICK_T = { slide: 'Careful, the red lane MOVES!', twin: 'TWO waves! Jump, then jump again!', sweep: 'Hop onto the GREEN lane!', combo: 'Get off the red lane AND jump!' };
// A lane that has gone off turns green: safe now.
const GO_MAT = old => { old.dispose(); return bendy(new THREE.MeshBasicMaterial({ color: '#3fe07a', transparent: true, opacity: .75, depthWrite: false })); };
const BOSS_ATK = [['rock'], ['wave'], ['ball'], ['fire'], ['ball', 'rock'], ['fire', 'wave']];
const BOSS_RAGE = [['rock', 'wave'], ['wave', 'ball'], ['ball', 'rock'], ['fire', 'rock'], ['ball', 'wave', 'rock'], ['fire', 'wave', 'ball']];
// Every world has its own toy. Later laps mix them all.
const TOYS = [['pad'], ['wave'], ['gumball'], ['lava', 'meteor'], ['ice', 'snowball'], ['hoop', 'float']];
const TOY_TIP = { pad: 'Bounce on the mushroom!', wave: 'Jump over the wave!', gumball: 'Dodge the gumballs!', lava: 'Jump over the lava!', meteor: 'Watch the red spots!', ice: 'Slippery ice!', snowball: 'Dodge the snowballs!', hoop: 'Zoom through the ring!', float: 'Moon jumps! Go high!', log: 'Jump over the log!' };
// Daily adventures bend one rule
const TWISTS = { giant: 'Giant leader! Smash everything!', moon: 'Moon gravity! Super high jumps!', party: 'Coin party! Triple coins!', zoom: 'Magnet madness! Coins fly to you!' };

const molded = f => { const k = new Sculpt(); f(k); return k.build(); };
// Boss rollers and rolling bars dressed for their world.
const BAR = [SHAPE.log, SHAPE.wave, molded(k => { for (let i = 0; i < 12; i++) k.add(cyl(.5, .5, 14), i % 2 ? '#ffffff' : '#ff3f6f', { p: [-2.09 + i * .38, .5, 0], r: [0, 0, Math.PI / 2], s: [.95, .39, .95] }); }), molded(k => { for (let i = 0; i < 9; i++) k.add(lumpy(.55, .2, 1), ['#ff6a1f', '#5a3448'], { p: [-2 + i * .5, .5, 0], r: [i, i * 2, 0] }); }), molded(k => { for (let i = 0; i < 8; i++) k.add(new THREE.CylinderGeometry(.5, .5, 1, 6), ['#7fc4ff', '#ffffff'], { p: [-1.85 + i * .53, .5, 0], r: [i * .5, 0, Math.PI / 2], s: [.95, .52, .95] }); }), molded(k => { k.add(cyl(.5, .5, 14), ['#5df2e0', '#e8fffb'], { p: [0, .5, 0], r: [0, 0, Math.PI / 2], s: [.5, 4.2, .5] }); for (let i = 0; i < 5; i++) k.add(torus(.42, .1), i % 2 ? '#ff72c6' : '#ffe95c', { p: [-1.8 + i * .9, .5, 0], r: [0, Math.PI / 2, 0] }); for (const s of [-1, 1]) k.add(ball(12), '#8a63ff', { p: [s * 2.1, .5, 0], s: 1.1 }); })];
const ORB = molded(k => { k.add(new THREE.SphereGeometry(.85, 24, 16), '#ff9d5c', { paint: (x, y) => Math.sin(y * 11) > .2 ? '#ffd9a8' : null }); k.add(torus(1.25, .1), '#7dfff0', { r: [Math.PI / 2.5, 0, 0] }); }); 
const BEACHBALL = molded(k => k.add(new THREE.SphereGeometry(.85, 30, 18), '#ffffff', { paint: (x, y, z) => Math.abs(y) > .76 ? '#ffffff' : ['#ff4f6b', '#ffffff', '#ffd23d', '#ffffff', '#2f9fe0', '#ffffff'][Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 5.999)] }));
const SWEET = molded(k => { k.add(new THREE.SphereGeometry(.8, 26, 18), '#ff5fa8', { paint: (x, y, z) => Math.sin(Math.atan2(y, x) * 5 + z * 5) > .1 ? '#fff3f9' : null }); for (const s of [-1, 1]) k.add(cone(8), ['#ff5fa8', '#ffc4e1'], { p: [s * 1.12, 0, 0], r: [0, 0, s * Math.PI / 2], s: [.95, .75, .5] }); });
for (const g of [BEACHBALL, SWEET, ...BAR, ORB]) g.userData.keep = true;
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
// The third star asks for something different each level.
const STAR3 = [['crew'], ['streak', 3], ['bumps', 2], ['crew'], ['streak', 4], ['bumps', 1], ['streak', 5], ['bumps', 3]];
const GOAL_T = { crew: (n) => n ? `Finish with a crew of\u00a0${n}` : 'Grow a big, big crew', streak: n => `Get ${n} right in a row`, bumps: n => n === 1 ? 'Bump into 1 thing at most' : `Bump into ${n} things at most` };
const CHASE = 300, CHASE_GAP = 1.9, chaseCoins = len => Math.floor((len - 16) / CHASE_GAP * 9 / 13);      // metres of boss chase, metres between drops, coins he lets fall in all

const Run = {
  on: false,
  start(world, level, { endless = false, daily = null, course = null, lap: lapIn = null } = {}) {
    Snd.rage = false; delete P().pending;
    const p = P(); this.clear(); this.on = true; this.hold = null; this.told = {}; this.taught = 0; this.lastHow = -9; RUSH.n = 0; this.world = world; this.level = level; this.endless = endless; this.daily = daily; World.build(world, daily ? 0 : Math.min(2, (lapIn ?? p.lap ?? 1) - 1)); World.reset(); World.track.visible = true; World.tiles.forEach(t => t.visible = true); Engine.wake(p.math);
    const young = p.age <= 6, lap = lapIn ?? p.lap ?? 1; this.home = world; this.day = today(); this.young = young; this.lap = lap; this.base = Math.min(19, (young ? 11.5 : 13.5) + world * .3 + level * .12 + (lap - 1) * .8); this.dens = clamp((young ? .45 : .75) + world * .06 + level * .02 + (lap - 1) * .1 + (level >= 5 ? .2 : 0) - (p.clumsy ?? 0) * .1, .3, 1.3);
    Object.assign(this, { d: 0, x: 0, tx: 0, lagX: 0, y: 0, vy: 0, v: 0, t: 0, faceT: 0, face: false, cheer: false, squeeze: 1, sel: 1, combo: 0, bestCombo: 0, coins: 0, total: 0, got: 0, asked: 0, firsts: 0, inv: 0, magnet: 0, rocket: 0, shield: 0, slow: 0, camYaw: 0, camR: 0, shake: 0, state: 'run', evI: 0, boss: null, bossSt: null, bq: null, coinsL: [], marks_: [], obs: [], pows: [], gates: [], bridges: [], ys: [], ups: [], hits: 0, caught: [], beat: false, shown: false, endT: 0, result: null, rocks: [], wait: 0, turbo: 0, slip: 0, flips: 0, smash: 0, off: 0, tut: !p.runs && !endless, nextD: 0, qCount: 0, bank: 0, parCombo: 0, chaseT: 0, chaser: null, nudged: false, marks: 0, idle: 0, star3: endless || daily ? null : STAR3[level] });
    this.grav = world === 5 || daily === 'moon' ? 13 : 27; this.jv = this.grav < 20 ? 8.6 : 10.5; this.toys = lap > 1 || daily ? TOYS.flat() : level >= 5 ? [...TOYS[world], ...TOYS[world], ...TOYS[(world + 1) % 6]] : TOYS[world];
    const lead = p.pets[p.lead] ?? { l: 1 }; this.perk = perkOf(p.lead); this.giant = daily === 'giant'; this.lead = new Actor(p.lead, { happy: true, size: this.giant ? 2.3 : 1.12, lvl: lead.l, shiny: lead.sh, hat: p.hat }); this.lead.g.rotation.y = Math.PI; runRoot.add(this.lead.g);
    const own = Object.keys(p.pets).filter(i => i !== p.lead).sort(() => Math.random() - .5).slice(0, 5); Crew.setup([p.lead, ...own]); Crew.set((young ? 5 : 6) + (this.perk.id === 'crew' ? 2 + lead.l * 2 : 0), false); this.par = Crew.n;
    if (this.perk.id === 'shield') this.shield = 1; if (this.perk.id === 'smash') this.smash = 3; this.magR = this.perk.id === 'magnet' ? 2.2 + lead.l * .3 : 0; if (daily === 'zoom') this.magR = 7; this.coinX = (this.perk.id === 'coins' ? 1.1 + lead.l * .1 : 1) * (daily === 'party' ? 3 : 1);
    this.events = []; let d = this.tut ? 104 : 44; if (!endless) { for (const k of daily ? course ?? DAILY[0] : COURSES[(this.lap - 1) % 3][level]) { this.addEvent(k, d); d += k === 'B' ? 98 : k === 'S' ? CHASE + 60 : 84; } this.end = d - 34; } else { this.end = Infinity; this.nextD = d; this.extend(); }
    if (!endless && !this.events.some(e => e.k === 'X')) { const m = new THREE.Mesh(SHAPE.finish, M.toy); m.position.z = -this.end - 3; m.castShadow = true; runRoot.add(m); this.extra.push(m); }
    Snd.music(WORLDS[world].id); UI.hud(true); UI.progress(endless ? -1 : 0, 0); this.camSnap = true; Snd.whoosh();
    if (this.tut) UI.tip(IS_TOUCH ? 'Slide your finger to steer!' : 'Steer with ← → or the mouse!', 3); else if (daily) UI.tip(TWISTS[daily], 4); else if (this.star3) UI.tip(`Star goal: ${GOAL_T[this.star3[0]](this.star3[1])}`, 3.5);
  },
  extend() {
    if (!this.events.length) { this.queue = ''; this.block = 0; }
    while (this.nextD < this.d + 260) { if (!this.queue) { this.queue = (this.block ? 'S' : '') + (this.block ? Engine.pick(BLOCKS) : BLOCKS[0]) + 'C'; this.block++; } const k = this.queue[0]; this.queue = this.queue.slice(1); this.addEvent(k, this.nextD); if (k === 'S') this.events.at(-1).len = 170; this.nextD += k === 'B' ? 98 : k === 'S' ? 170 + 60 : 84; }
  },
  addEvent(k, d) {
    const last = this.events.at(-1), a = last ? last.d + (last.k === 'B' ? 20 : last.k === 'S' ? last.len + 14 : 8) : 12, b = d - (this.young ? 34 : 32); this.events.push({ k, d, done: false, len: CHASE }); this.fill(a, b);
    if (this.events.length % 2 === 0 && k !== 'S' && last?.k !== 'S') this.marks_.push((a + b) / 2 + 4);
  },

  // ---------------------------------------------------------------- the free-running stretch
  coin(d, x, y = .9) { this.coinsL.push({ d, x, y }); this.total++; },
  ob(t, d, x = 0, o = {}) { this.obs.push({ t, d, x, x0: x, ph: Math.random() * TAU, hit: false, ...o }); },
  fill(a, b) {
    if (b - a < 12) return; const n = this.events.length, coin = this.coin.bind(this), ob = this.ob.bind(this);
    if (this.tut && n <= 1) { for (let i = 0; i < 8; i++) { coin(a + 4 + i * 1.8, -2.6); coin(a + 22 + i * 1.8, 2.6); } ob('log', a + 48, 0); for (let i = -4; i <= 4; i++) coin(a + 48 + i * 1.4, 0, .9 + Math.max(0, 2.2 - i * i * .16)); return; }
    // The world's own toy on the first stretch, then about half the time.
    if (n === 4 && !this.tut && (this.level || this.endless)) return this.road(a, b);      // a choice of roads in every level from the second on
    const toy = (n === 2 && !this.tut) || Math.random() < .55 ? Engine.pick(this.toys) : null, hard = Math.random() < this.dens;
    if (toy) this.toy(toy, a, b, hard); else this.basic(a, b, hard);
    if (Math.random() < .28 && n > 2) this.pows.push({ t: ['magnet', 'rocket', 'shield'][Engine.ri(0, 2)], d: b - 1, x: [-3, 0, 3][Engine.ri(0, 2)] });
  },
  // Two roads: an easy one with a few coins, or a bumpy one full of them with a prize at the end.
  road(a, b) {
    const coin = this.coin.bind(this), ob = this.ob.bind(this), gx = this.grav < 20 ? 1.5 : 1; const s = Math.random() < .5 ? -3 : 3; for (let i = 0; i < 4; i++) coin(a + 4 + i * 6, -s); for (const k of [a + 9, a + 20]) if (k < b - 2) { ob('log', k, s); for (let i = -3; i <= 3; i++) coin(k + i * 1.35 * gx, s, .9 + Math.max(0, 2.2 - i * i * .2)); } this.pows.push({ t: ['magnet', 'rocket', 'shield'][Engine.ri(0, 2)], d: b - 1, x: s });
  },
  basic(a, b, hard) {
    const coin = this.coin.bind(this), ob = this.ob.bind(this), R = Engine.ri, pat = Math.random(), mid = (a + b) / 2, gx = this.grav < 20 ? 1.5 : 1;
    if (hard && Math.random() < .2) return this.road(a, b);
    if (pat < .28) { for (let i = 0; i < 14; i++) coin(a + 2 + i * 2, Math.sin(i * .5) * 3.4); if (hard) ob('block', mid, -3); }
    else if (pat < .52) { const x = [-2.4, 0, 2.4][R(0, 2)]; ob('log', mid, x); for (let i = -4; i <= 4; i++) coin(mid + i * 1.35 * gx, x, .9 + Math.max(0, 2.2 - i * i * .16)); if (hard) { ob('block', b - 2, -x || 3); for (let i = 0; i < 4; i++) coin(b - 6 + i * 2, x); } }
    else if (pat < .76) { const s = Math.random() < .5 ? -1 : 1; for (const [k, sd] of [[a + 5, s], [a + 17, -s]]) if (k < b) { ob('block', k, sd * 3); if (hard) ob('block', k, sd * .4); for (let i = -2; i <= 2; i++) coin(k + i * 1.6, -sd * 3); } }
    else if (hard) { ob('roller', mid, 0); for (let i = 0; i < 5; i++) { coin(a + 2 + i * 1.8, 0); coin(b - 1 - i * 1.8, 0); } }
    else for (let i = 0; i < 6; i++) { coin(a + 3 + i * 3, -3); coin(a + 3 + i * 3, 3); }
  },
  toy(t, a, b, hard) {
    const coin = this.coin.bind(this), ob = this.ob.bind(this), R = Engine.ri, mid = (a + b) / 2, L = [-3, 0, 3], x = L[R(0, 2)];
    if (t === 'pad') { ob('pad', a + 8, x); for (let i = 0; i < 9; i++) coin(a + 9 + i * 2, x, 1.6 + 4.9 * Math.sin((i + 1) / 10.5 * Math.PI)); if (hard) { ob('block', a + 14, x); ob('block', a + 18, x === 0 ? 3 : 0); } for (let i = 0; i < 3; i++) coin(a + 1 + i * 2, x); }
    else if (t === 'wave') { for (const k of hard ? [mid + 6, b + 12] : [mid + 8]) ob('wave', k, 0, { mv: 6 }); for (let i = 0; i < 12; i++) coin(a + 2 + i * 2.2, L[Math.floor(i / 4) % 3], i % 4 === 2 ? 2 : .9); }
    else if (t === 'gumball' || t === 'snowball') { const n = hard ? 4 : 3, open = R(0, 2); for (let i = 0; i < n; i++) { const o = (open + i) % 3; for (const [k, q] of L.entries()) if (k !== o && (hard || k === (o + 1) % 3)) ob(t, a + 12 + i * 11, q, { mv: 5.5 }); for (let c = 0; c < 3; c++) coin(a + 5 + i * 7 + c * 1.7, L[o]); } if (t === 'snowball') ob('ice', a + 2, 0, { len: b - a - 4 }); }
    else if (t === 'lava') { for (const k of hard ? [a + 9, b - 6] : [mid]) { ob('lava', k); for (let i = -3; i <= 3; i++) coin(k + i * 1.3, 0, .9 + Math.max(0, 2.1 - i * i * .22)); } }
    else if (t === 'meteor') { for (let i = 0; i < (hard ? 5 : 3); i++) ob('meteor', a + 5 + i * 5.5, L[R(0, 2)]); for (let i = 0; i < 12; i++) coin(a + 2 + i * 2.2, Math.sin(i * .8) * 3); }
    else if (t === 'ice') { ob('ice', a + 2, 0, { len: b - a - 4 }); for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1; ob('block', a + 7 + i * 7, s * 2.9); if (hard) ob('block', a + 7 + i * 7, s * .6); for (let c = -1; c <= 1; c++) coin(a + 7 + i * 7 + c * 1.6, -s * 3); } }
    else if (t === 'hoop') { for (let i = 0; i < 3; i++) { const q = L[R(0, 2)]; ob('hoop', a + 6 + i * 9, q); for (let c = 1; c < 4; c++) coin(a + 6 + i * 9 + c * 1.8, q); } if (hard) ob('roller', mid + 2, 0); }
    else if (t === 'float') { ob('log', a + 9, 0); ob('log', a + 9, 3); ob('log', a + 9, -3); for (let i = 0; i < 12; i++) coin(a + 3 + i * 1.6, Math.sin(i * .5) * 2, .9 + 3.2 * Math.sin(i / 11 * Math.PI)); if (hard) ob('roller', b - 2, 0); }
  },
  clear() {
    for (const g of this.gates ?? []) g.dispose(); for (const o of [...(this.obs ?? []), ...(this.pows ?? [])]) this.drop(o); for (const b of this.bridges ?? []) b.dispose(); if (this.lead) runRoot.remove(this.lead.g); if (this.boss) runRoot.remove(this.boss.g); for (const o of this.extra ?? []) { runRoot.remove(o); }
    for (const r of this.rocks ?? []) this.dropRock(r); for (const e of this.events ?? []) if (e.box) runRoot.remove(e.box); if (this.chaser) { runRoot.remove(this.chaser.g); this.chaser = null; } if (this.pal) { runRoot.remove(this.pal.c.g); this.pal = null; } this.rocks = []; this.extra = []; for (const c of Crew.meshes) c.count = 0; coinMesh.count = 0; this.events = []; this.gates = []; this.bridges = []; this.obs = []; this.pows = []; this.boss = null; this.lead = null; this.on = false; RIVERS.value[0].set(9999, 9998); RIVERS.value[1].set(9999, 9998); if (camera.view) camera.clearViewOffset();
  },
  drop(o) { if (o.m) runRoot.remove(o.m); if (o.ring) { runRoot.remove(o.ring); o.ring.material.dispose(); } o.m = o.ring = null; o.gone = true; },
  yAt(dl) { const i = Math.min(this.ys.length - 1, Math.round(dl * 60)); return this.ys[i] ?? 0; },

  // ---------------------------------------------------------------- input
  jump() {
    if (this.hold) return this.skip(); if (this.state !== 'run' && this.state !== 'boss') return; const floor = this.floor ?? 0;
    if (this.y < floor + .06) { this.vy = this.jv; this.flips = this.perk.id === 'double' ? 1 : 0; Snd.jump(); this.lead.squash(3); }
    else if (this.flips > 0 && this.vy < 6) { this.flips--; this.vy = this.jv * .9; this.lead.spin = TAU; Snd.jump(); FX.burst(this.x, this.y, -this.d, { n: 14, c: ['#ffffff', '#ffe95c'], s: .3, up: 1 }); }
  },
  open(e = this.ev()) { return this.state === 'run' && e?.item && !e.done && (e.k === 'D' || e.k === 'G'); },
  // A jump must never become an answer by accident: fresh questions ignore picks for a moment.
  ready(e) { return this.t - e.askT > .7; },
  key(a) {
    if (UI.padOpen()) return; const e = this.ev();
    if (this.open(e)) {
      const L = e.gate.lanes.length;
      if (a === 'left' || a === 'right') { let s = this.sel ?? 1; const dir = a === 'left' ? -1 : 1; do s += dir; while (e.gate.doors[s]?.dead); if (s >= 0 && s < L) this.sel = s; this.laneLock = true; e.aimed = true; Snd.tap(); return; }
      if (!this.ready(e)) { if (a === 'jump') this.jump(); return; }
      if (a === 'jump' || a === 'go') { if (e.aimed || this.idle > 1) this.choose(this.sel); else if (this.v > 2) this.jump(); else UI.tip('Pick a door with ← → first, then Space', 2.5); return; }
      if (/^\d$/.test(a) && +a >= 1 && +a <= L) this.choose(+a - 1); return;
    }
    if (a === 'jump') this.jump();
  },
  tap(nx) { const e = this.ev(); if (this.open(e)) { if (!this.ready(e)) { if (this.v > 2) this.jump(); return; } let b = 0, bd = 9; e.gate.lanes.forEach((x, i) => { const s = this.screenX(x, e.d); if (Math.abs(s - nx) < bd) { bd = Math.abs(s - nx); b = i; } }); if (e.gate.doors[b].dead) { Snd.bonk(); return; } this.choose(b); return; } this.jump(); },
  screenX(x, d) { _v.set(x, 1.8, -d).applyMatrix4(camera.matrixWorldInverse); const bz = Math.min(0, _v.z + 8); _v.x += BEND.uBend.value.x * bz * bz; _v.y -= BEND.uBend.value.y * bz * bz; return _v.applyMatrix4(camera.projectionMatrix).x; },
  ev() { return this.events[this.evI]; },

  // ---------------------------------------------------------------- doors
  ask(e) {
    const p = P(); this.sel = null; this.laneLock = false; e.t0 = performance.now(); e.askT = this.t; e.miss = 0;
    if (e.k === 'G') { e.opts = Engine.grow(p.math, Crew.n); e.item = { grow: true }; e.opts.forEach((o, i) => e.gate.label(i, o.t)); this.sel = this.x < 0 ? 0 : 1; UI.ask({ q: `You have ${Crew.n}. Which makes MORE?`, say: `You have ${Crew.n}. Which door makes more?` }, { grow: true }); }
    else { const it = e.item = Engine.next(p.math); it.ch.forEach((c, i) => e.gate.label(i, c)); let b = 1; e.gate.lanes.forEach((x, i) => { if (Math.abs(x - this.x) < Math.abs(e.gate.lanes[b] - this.x)) b = i; }); this.sel = b; UI.ask(it); this.asked++; }
    if (this.tut && this.evI === 0) later(() => UI.tip(Input.kind === 'key' ? 'Pick a door with ← →, then press SPACE' : IS_TOUCH ? 'Tap the door with the answer!' : 'Click the door with the answer!', 5), .8);
  },
  // He has lined up with a door, or is unsure what to press: say how to go through it.
  nudge(e, dt) {
    // Thinking takes time, so this waits long, comes once a run, and stops for good when he has opened five doors without it.
    if (e.lastSel !== this.sel) { if (e.lastSel != null) e.aimed2 = true; e.lastSel = this.sel; this.idle = 0; }
    this.idle = this.v < 1.2 && e.pick == null && this.ready(e) ? Snd.talking && (e.wall ?? 0) < 12 ? this.idle : this.idle + dt : 0; const aimed = e.aimed || e.aimed2; if (this.nudged || (P().seen.doors ?? 0) >= 5 || this.idle < (aimed ? 6 : 12) || UI.tipOn()) return;
    this.nudged = true; const t = { key: aimed ? 'Press SPACE to go in!' : 'Pick a door with ← →, then press SPACE', touch: 'Tap the door to go in!', mouse: 'Click the door to go in!' }[Input.kind] ?? 'Tap the door to go in!'; UI.tip(t, 4, true);
  },
  // The crew waits while he sees how a new skill works: until the voice is done, or long enough to read it. A tap goes on.
  teach(it, then) { this.lastHow = this.asked; this.hold = { t: 0, cap: Math.max(9, 4 + it.how.length * .16), say: it.how, need: P().voice && Snd.willSpeak ? 3 : clamp(2.2 + it.how.length * .05, this.young ? 5 : 3.5, 7), then }; UI.cur = { say: it.how, q: '' }; },
  skip() { if (this.hold?.t > 1) this.hold.t = 99; },
  waitHow(dt) { const h = this.hold; h.t += dt; this.inv = Math.max(this.inv, .6); if (h.t > 98 || h.t > h.cap || h.t > h.need && !Snd.talking) { this.hold = null; if (this.state === 'run') this.turbo = 1.4; UI.closeAsk(0); h.then?.(); } },
  think(q, dt) { q.wall = (q.wall ?? 0) + dt; if (!Snd.talking || q.wall > 12) q.think = (q.think ?? 0) + dt; },
  choose(i) { const e = this.ev(); if (e.pick != null || i == null || e.gate.doors[i].dead) return; e.pick = i; this.sel = i; e.real ??= this.t - e.askT; if (Input.kind === 'touch') Input.steer = null; if (!e.ms) e.ms = Math.max(300, (e.think ?? 0) * 1000); Snd.tap(); UI.untip(); },
  gain(n, combo) { return (this.young ? 3 : 4) + Math.min(6, combo) + Math.floor(n * .05); },
  // One place for "he got it": crew, coins, combo, and the perfect-run yardstick for the crew star.
  reward(first, miss, { coins = 3 } = {}) {
    this.parCombo++; this.par += this.gain(this.par, this.parCombo);
    if (first) { this.firsts++; this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo); const add = this.gain(Crew.n, this.combo); Crew.set(Crew.n + add); this.addCoins(coins + Math.min(4, this.combo)); Snd.good(this.combo); UI.pop(`+${add}`, 'crew'); if (this.combo === 3) { UI.pop('ON FIRE!', 'fire'); Snd.whoosh(); } else if (this.combo % 5 === 0) UI.pop(`${this.combo} IN A ROW!`, 'fire'); this.turbo = 1.4; }
    else { const add = miss === 1 ? 4 : 2; Crew.set(Crew.n + add); this.addCoins(3); Snd.good(0); UI.pop(`+${add}`, 'crew'); UI.pop('Good fix!', 'fire'); }
    Snd.hot = this.combo >= 3;
  },
  resolve(e) {
    if (!this.nudged) P().seen.doors = Math.min(5, (P().seen.doors ?? 0) + 1);
    const i = e.pick, x = e.gate.lanes[i];
    if (e.item.grow) {
      const o = e.opts[i], oth = e.opts[1 - i], best = o.v > oth.v, from = Crew.n; e.gate.open(i); this.par *= Math.max(o.v, oth.v) / from; Crew.set(Math.min(999, o.v)); e.done = true; const v = Math.min(999, o.v);
      if (best) { Snd.good(3); if (v >= 999) UI.pop('MAX CREW!', 'big'); UI.answerDone(`${from} ${o.t.replace(/([+×])/, '$1 ')} = ${o.v}! That beats ${oth.v}`, true); this.addCoins(4); } else { Snd.pop(3); UI.answerDone(`${o.t} makes ${o.v}. ${oth.t} makes ${oth.v}, that's more!`, false); }
      FX.burst(x, 2, -e.d, { n: 40 }); this.nextEvent(best ? 1.4 : 2.8); return;
    }
    const it = e.item, ok = it.ch[i] === it.a, first = e.miss === 0;
    if (first) { const out = track(it, ok, { ms: e.ms, typed: false, real: e.real }); if (out.up) this.ups.push(out.up); }
    if (ok) { e.gate.open(i); e.done = true; FX.burst(x, 2.2, -e.d, { n: 46, sp: 9, up: 8 }); this.shake = .15; this.reward(first, e.miss); if (e.miss ? lesson(it) : isNew(it, e.ms)) { UI.showHow(it); this.nextEvent(99); this.teach(it); } else { UI.answerDone(e.miss ? it.how : solved(it), true); this.nextEvent(e.miss ? 2.6 : 1.1); } }
    else { e.miss++; e.gate.kill(i); e.pick = null; e.askT = this.t + .3; this.v = -10; this.combo = 0; Snd.hot = 0; Snd.boing(); this.shake = .3; this.lead.squash(-6); FX.burst(x, 1.4, -e.d + 1, { n: 14, c: ['#ffffff', '#ffe08a'], s: .35 }); this.sel = e.gate.doors.findIndex(q => !q.dead); UI.miss(it, e.miss); if (e.miss < 2) this.wait = .3; }
  },
  // A brother's or sister's best in this world's endless run is a target worth chasing.
  rival() { const k = 'e' + this.home, me = P().best[k] ?? 0, o = DB.players.filter(o => o !== P() && o.best[k] > me).sort((a, b) => a.best[k] - b.best[k])[0]; return o && { name: o.name, n: o.best[k] }; },
  // Nobody left to beat: the best of the ones he has passed, for the results page.
  bested() { const k = 'e' + this.home, o = DB.players.filter(o => o !== P() && o.best[k] > 0).sort((a, b) => b.best[k] - a.best[k])[0]; return o ? { name: o.name, n: o.best[k], old: 1 } : null; },
  race() { const r = this.rival(); if (!r) return; const left = r.n - this.qCount; if (left === 4) UI.pop(`4 more to beat ${r.name}`, 'fire'); if (left === -1) { UI.pop(`You beat ${r.name}!`, 'big'); Snd.legend(); FX.burst(this.x, 2, -this.d - 3, { n: 90, sp: 10, up: 9 }); } },
  nextEvent(hold = 1) { const was = this.ev(); if (was.k !== 'C' && was.k !== 'S') { this.qCount++; if (this.endless) this.race(); if (this.qCount % 3 === 0) this.stash(); } this.evI++; this.sel = null; this.wait = 0; UI.closeAsk(hold); if (!this.endless) UI.progress(this.evI / this.events.length); else { UI.progress(-1, this.qCount); this.extend(); } },
  addCoins(n) { const fade = this.endless ? Math.max(.35, 1 - this.qCount * .012) : 1; n = Math.max(1, Math.round(n * this.coinX * fade)); this.coins += n; UI.coins(this.coins); },

  // ---------------------------------------------------------------- keypad chest: say it from memory
  chest(e) { const g = e.box = new THREE.Group(); const b = new THREE.Mesh(SHAPE.chestB, M.toy), l = new THREE.Mesh(SHAPE.chestL, M.toy), k = new THREE.Mesh(SHAPE.lock, M.toy); l.position.set(0, 1.2, -.7); k.position.set(0, 1.05, .82); b.castShadow = l.castShadow = true; g.add(b, l, k); g.scale.setScalar(2.1); g.position.z = -e.d; e.lid = l; e.lock = k; runRoot.add(g); },
  askChest(e) { const it = e.item = Engine.next(P().math, { typedOnly: true }); this.bq = { it, miss: 0, t0: performance.now(), e }; this.asked++; UI.ask(it, { boss: true }); UI.pad(it, v => this.typed(v)); if (!P().seen.chest) { P().seen.chest = 1; UI.tip(it.typed ? 'Type the answer to open the chest!' : 'Pick the answer to open the chest!', 4); } },
  // Chests and bosses share the keypad.
  typed(v) {
    UI.untip();
    const q = this.bq, ok = String(v) === String(q.it.a), first = q.miss === 0, boss = !q.e; if (boss && this.bossSt?.ph !== 'ask' || q.done) return;
    if (first) { const out = track(q.it, ok, { ms: Math.max(300, (q.think ?? 0) * 1000 - 1200), typed: q.it.typed }); if (out.up) this.ups.push(out.up); }
    if (!ok) { q.miss++; this.combo = 0; Snd.hot = 0; Snd.boing(); if (boss) { this.boss.squash(4); this.boss.spin = .5; } else this.shake = .25; UI.miss(q.it, q.miss, true); return; }
    q.done = true; UI.pad(null); this.reward(first, q.miss, { coins: boss ? 5 : 8 }); const show = q.miss ? lesson(q.it) : isNew(q.it); if (show) UI.showHow(q.it); else UI.answerDone(q.miss >= 2 ? q.it.how : solved(q.it), true);
    if (boss && show) { this.bossSt.ph = 'teach'; this.teach(q.it, () => { this.bossSt.ph = 'hit'; this.bossSt.t = 0; Crew.attack(16); Snd.whoosh(); }); }
    else if (boss) { UI.closeAsk(1); this.bossSt.ph = 'hit'; this.bossSt.t = 0; Crew.attack(16); Snd.whoosh(); }
    else { const e = q.e; e.done = true; e.openT = 0; Snd.clunk(); FX.burst(0, 2.6, -e.d, { n: 70, c: ['#ffd23d', '#ffe680', '#ffb300'], sp: 8, up: 11, s: .45, l: 1.3 }); for (let i = 0; i < 12; i++) { this.coinsL.push({ d: e.d + 3 + Math.random() * 9, x: (Math.random() - .5) * 7, y: .9, free: 1 }); } this.nextEvent(show ? 99 : 1.2); if (show) this.teach(q.it); }
  },

  // ---------------------------------------------------------------- endless checkpoint
  checkpoint(e) { e.item = {}; const k = Math.floor(this.qCount / 11), gold = 15 + 10 * k + Math.floor(Crew.n / 4); this.bank += gold; this.coins += gold; UI.coins(this.coins); Crew.attack(0); e.openT = 0; Snd.win(); FX.burst(0, 2.6, -e.d, { n: 90, up: 11, sp: 9 }); UI.checkpoint(gold, this.qCount, P().best['e' + this.home] ?? 0); this.stash(); },
  // A tablet may drop the page at any moment. What this run has earned so far is kept in the save and paid out next time.
  stash() { const p = P(); if (!this.on || !p || this.state === 'end' || this.result) return; p.pending = this.endless && this.qCount ? this.summary() : { coins: this.coins }; save(); },
  // Every treasure stop is a portal: on to the next world.
  keepGoing() { const e = this.ev(); e.done = true; const keep = Math.max(12, Math.round(Crew.n / 3)), home = Crew.n - keep; Crew.set(keep); this.nextEvent(0); UI.flash(); this.world = (this.world + 1) % 6; this.toys = [...TOYS[this.world], ...TOYS[(this.world + 5) % 6]]; for (const E of this.events) if (!E.done && E.br) { E.br.dispose(); this.bridges = this.bridges.filter(b => b !== E.br); E.br = null; } World.build(this.world, Math.min(2, this.lap - 1)); World.reset(); World.track.visible = true; World.tiles.forEach(t => t.visible = true); World.update(-this.d, this.t, 0); for (const o of this.obs) if (!o.gone && o.d > this.d - 2 && o.d < this.d + 34) this.drop(o); this.rocks.forEach(r => this.dropRock(r)); this.rocks = []; this.inv = 2.5; for (let i = 0; i < 14; i++) this.coin(this.d + 9 + i * 1.7, Math.sin(i * .55) * 2.6); this.grav = this.world === 5 ? 13 : 27; this.jv = this.grav < 20 ? 8.6 : 10.5; Snd.music(WORLDS[this.world].id); Snd.legend(); UI.pop(WORLDS[this.world].name + '!', 'big'); if (home > 5) later(() => UI.pop(`${home} guard your treasure!`, 'fire'), 1.1); },
  // The boss runs ahead, spilling coins and trouble. No sums: just legs.
  chase(e, dt) {
    const id = WORLDS[this.world].boss; if (!this.chaser) { const c = this.chaser = new Actor(id, { size: 3.1, happy: true, shiny: this.lap > 1 }); c.g.position.set(0, 0, -this.d - 60); c.g.rotation.y = Math.PI; runRoot.add(c.g); c.hopRate = 3; this.chaseT = 0; this.dropT = 0; this.grav = 27; this.jv = 10.5; e.t = 0; e.g0 = this.got; e.n0 = this.total; UI.tip('Grab the coins to catch up!', 4); UI.pop(`Catch ${SP[id].name}!`, 'big'); Snd.roar(this.world); Snd.music('boss'); e.f = 0; }
    const c = this.chaser, left = e.d + e.len - this.d; e.t += dt; this.dropT -= this.v * dt; if (e.won == null) { e.f = (e.n1 ?? 0) / chaseCoins(e.len); }
    // The more of its coins he picks up, the closer he gets. The bar shows it.
    const need = this.young ? .55 : .6, k = clamp(e.f / need, 0, 1); e.near = damp(e.near ?? 0, k, 3, dt); if (k >= 1 && !e.full) { e.full = 1; Snd.level(); UI.pop('Got enough! Hold on!', 'fire'); FX.burst(this.x, 1.6, -this.d - 2, { n: 60, sp: 9, up: 8 }); } if (e.won == null) UI.boss(k >= 1 ? 'You\'ve got the boss! Hold on!' : k > .8 ? 'Almost there! Keep grabbing!' : `Catch ${SP[id].name}!`, e.near, true);
    if (left <= 40 && e.won == null) { UI.boss(false); e.won = k >= 1; if (e.won) { UI.pop('You caught up!', 'big'); Snd.level(); } } const gap = left <= 40 && e.won ? 3.6 + Math.max(0, left) * .6 : left > 40 ? (this.young ? 36 : 32) - e.near * (this.young ? 13 : 11) + Math.sin(e.t * .9) * 2 : 29 + (40 - left) * 1.6; c.hopRate = 3.2;
    const x = Math.sin(e.t * 1.15) * 3.1 + Math.sin(e.t * 2.3) * .7; c.g.position.set(clamp(x, -3.4, 3.4), 0, damp(c.g.position.z, -this.d - gap, 5, dt)); c.g.rotation.y = Math.PI + Math.cos(e.t * 1.15) * -.4 + (Math.sin(e.t * .8) > .93 ? Math.PI : 0); c.update(dt);
    if (left > 46 && this.dropT <= 0) {
      const at = -c.g.position.z, n = e.n = (e.n ?? 0) + 1; this.dropT = CHASE_GAP; if (n % 13 < 9) { this.coin(at, c.g.position.x, .9); this.coinsL.at(-1).ch = e; }
      if (n % 13 === 11) { const L = [-3, 0, 3], k = Engine.ri(0, 2), t = { 0: 'block', 1: 'wave', 2: 'gumball', 3: 'meteor', 4: 'snowball', 5: 'hoop' }[this.world]; if (t === 'wave' || Math.random() < .3) this.ob(t === 'wave' ? 'wave' : 'log', at, t === 'wave' ? 0 : L[k]); else { this.ob(t, at, L[k]); if (!this.young && Math.random() < .5 && t !== 'hoop') this.ob(t, at + 1, L[(k + 1) % 3]); } c.squash(5); Snd.boing(); }
      if (n % 60 === 30) this.ob('pad', at, 0);
    }
    if (left < 0) { for (let i = 0; i < 26; i++) this.coin(this.d + 6 + (i / 26) * 12, Math.sin(i) * 3.4, .9); this.chaser = null; e.done = true; if (this.world === 5 || this.daily === 'moon') { this.grav = 13; this.jv = 8.6; } if (e.won) { this.pal = { c, t: 0, x: c.g.position.x, z: c.g.position.z + this.d }; c.setFace(true); c.squash(-7); c.spin = TAU; } else runRoot.remove(c.g); if (e.won) { this.caught.push(id); this.addCoins(40); P().crumbs = Math.min(2, P().crumbs + 1); Crew.set(Crew.n + 10); this.shake = .5; Snd.hit(); Snd.legend(); FX.burst(0, 1.6, -this.d - 4, { n: 150, sp: 13, up: 11, s: .5 }); UI.pop(`Tag! You got ${SP[id].name}!`, 'big'); later(() => UI.pop('+40 coins', 'fire'), .5); } else UI.pop('It got away… this time!', 'fire'); Snd.music(WORLDS[this.world].id); Snd.win(); this.nextEvent(0); }
  },

  // Caught! He tumbles, then trots along with the crew for a while and waves goodbye.
  buddy(dt) {
    const b = this.pal; if (!b) return; b.t += dt; const side = this.x > 0 ? -1 : 1; b.side ??= side; const bye = b.t > 4.5, k = bye ? 1 : .62; b.x = damp(b.x, bye ? b.side * 14 : clamp(this.x + b.side * 3.1, -4.4, 4.4), bye ? 1.6 : 5, dt); b.z = damp(b.z, bye ? 3 : -1.5, 4, dt);
    b.c.g.position.set(b.x, 0, -this.d + b.z); b.c.g.scale.setScalar(damp(b.c.g.scale.x, k * .9, 4, dt)); b.c.hopRate = 4; b.c.g.rotation.y = damp(b.c.g.rotation.y, bye ? Math.PI - b.side * .9 : b.t < 1.6 ? 0 : Math.PI, 6, dt); b.c.update(dt); if (b.t > 6.5 || this.state === 'end') { runRoot.remove(b.c.g); this.pal = null; }
  },
  // ---------------------------------------------------------------- frame
  update(dt) {
    if (!this.on) return; this.t += dt; const t = this.t, e = this.ev(), p = P(); if (!p) return;
    for (let i = this.evI; i < this.events.length; i++) { const E = this.events[i], g = E.d - this.d; if (g > 170) break; if (E.done) continue; if ((E.k === 'D' || E.k === 'G') && !E.gate && g < 150) { E.gate = new Gate(E.k === 'G' ? 2 : 3, E.d); this.gates.push(E.gate); } if (E.k === 'B' && !E.br) { E.br = new Bridge(E.d, this.world); this.bridges.push(E.br); const r = RIVERS.value; r[0].x > -this.d + 30 ? r[0].set(-E.d + 1, -E.d - 12) : r[1].set(-E.d + 1, -E.d - 12); } if ((E.k === 'K' || E.k === 'C') && !E.box && g < 130 && this.state === 'run') this.chest(E); }
    while (this.marks_.length && this.marks_[0] < this.d + 128) { const d = this.marks_.shift(), m = new THREE.Mesh(landmark(this.world), M.scenery); m.position.z = -d; m.frustumCulled = false; runRoot.add(m); this.extra.push(m); m.userData.mark = d; }
    for (const m of this.extra) if (m.userData.mark && m.userData.mark < this.d - 34) runRoot.remove(m); if (this.extra.length > 30) this.extra = this.extra.filter(m => m.parent);
    this.gates = this.gates.filter(g => g.d > this.d - 14 || (g.dispose(), false)); this.bridges = this.bridges.filter(b => b.d > this.d - 34 || (b.dispose(), false));
    for (const E of this.events) { if (E.box) { if (E.openT != null) { E.openT += dt; E.lid.rotation.x = -Math.min(1.9, E.openT * 7); E.lock.visible = E.openT < .1; if (E.done) { E.box.position.y = -Math.max(0, E.openT - .25) * 9; } if (E.openT > 1.2 && E.done) { runRoot.remove(E.box); E.box = null; } } else E.lock.rotation.z = Math.sin(t * 9) * .12; } if (E.d < this.d - 40 && (E.gate || E.br)) { E.gate = E.br = null; } }
    if (this.endless && this.evI > 40) { this.events.splice(0, 26); this.evI -= 26; }
    let gap = e ? e.d - this.d : 1e9, top = this.base * (this.turbo > 0 ? 1.35 : 1) * (this.combo >= 3 ? 1.08 : 1) * (this.rocket > 0 ? 1.7 : 1) * (this.endless && e?.k !== 'S' ? 1 + Math.min(.35, this.qCount * .006) : 1) * (e?.k === 'S' && this.chaser ? 1.22 : 1); this.turbo -= dt; this.rocket -= dt; this.magnet -= dt; this.inv -= dt; this.slip -= dt;
    const doorQ = this.open(e); if (this.hold) this.waitHow(dt);
    if (this.state === 'run') {
      if (e && (e.k === 'D' || e.k === 'G') && !e.item && gap < 38 && e.gate) this.ask(e);
      if (e?.k === 'K' && !e.item && gap < 26) this.askChest(e); if (e?.k === 'S' && !e.done && gap < 30) this.chase(e, dt);
      if (doorQ && !e.item.grow && e.pick == null || doorQ && e.item.grow) { if (this.v < 3 || gap < 14) this.think(e, dt); this.nudge(e, dt); } if (this.bq && !this.bq.done && UI.padOpen()) this.think(this.bq, dt);
      if (e?.k === 'C' && !e.item && gap < 7.4 && this.v < 1.5) this.checkpoint(e);
      if (e?.k === 'B' && !e.item && gap < 34 && e.br) { e.item = Engine.bridge(p.math); e.t0 = performance.now(); e.br.setup(e.item); e.placed = []; e.miss = 0; UI.bridge(e); this.asked++; if (!p.seen.bridge) { p.seen.bridge = 1; UI.tip('Pick planks that fill the gap EXACTLY!', 5); } }
      if (e?.k === 'X' && gap < 46 && !this.boss) this.bossIn(e);
      let want = top; const halt = (stop, k = 2.6) => { want = Math.min(top, Math.max(0, (gap - stop) * k)); if (this.v < .6) this.wait += dt; };
      if (doorQ || e?.item?.grow && !e.done) { if (e.pick != null) { want = top * 1.35; if (gap <= .7 && this.v > 0) { this.resolve(e); gap = 99; } } else { halt(10); if (e.miss && gap < 9.2) want = Math.max(-9, (gap - 9.6) * 2.6); } }
      if (e?.k === 'B' && !e.done) halt(2.6); if ((e?.k === 'K' || e?.k === 'C') && !e.done) halt(6.4);
      if (e?.k === 'X') { want = Math.min(top, Math.max(0, (gap - 13) * 2.2)); if (this.v < .5 && gap < 15) { this.state = 'boss'; this.bossSt = { ph: 'intro', t: 0 }; } }
      if (this.hold) want = 0;
      this.v = damp(this.v, want, this.v < 0 ? 7 : e?.pick != null ? 9 : 5, dt); if (this.slow > 0) { this.slow -= dt; this.v = Math.min(this.v, top * .55); }
      this.d += this.v * dt; if (!e && this.d > this.end) this.finish();
    } else if (this.state === 'boss') { this.v = damp(this.v, 0, 6, dt); this.bossUpdate(dt); }
    else if (this.state === 'end') this.endUpdate(dt);

    this.buddy(dt);
    // steering
    const lim = 4.3; let tx = this.tx;
    if (doorQ && this.sel != null && (e.pick != null || this.laneLock)) { tx = e.gate.lanes[this.sel]; this.tx = tx; Input.settle?.(); }
    else if (e && (e.k === 'B' || e.k === 'K' || e.k === 'C') && gap < 16 && !e.done) { tx = this.tx = 0; Input.settle?.(); }
    else { const k = (Input.right ? 1 : 0) - (Input.left ? 1 : 0); if (k) this.tx = clamp(this.tx + k * 12.5 * dt, -lim, lim); else if (Input.steer != null) this.tx = clamp(Input.steer * 5.4, -lim, lim); tx = this.tx; if (doorQ && e.pick == null) { let b = -1; e.gate.lanes.forEach((x, i) => { if (!e.gate.doors[i].dead && (b < 0 || Math.abs(x - tx) < Math.abs(e.gate.lanes[b] - tx))) b = i; }); this.sel = b; } }
    if (this.state === 'end') tx = this.tx = 0;
    const ox = this.x; this.x = damp(this.x, tx, this.slip > 0 ? 3 : 13, dt); this.lagX = damp(this.lagX, this.x, 5, dt); this.squeeze = damp(this.squeeze, e?.pick != null && gap < 9 ? .32 : e?.k === 'B' && gap < 12 ? .75 : 1, 6, dt);
    // jumping
    let floor = 0; for (const b of this.bridges) if (this.d > b.d - .8 && this.d < b.d + b.L + .8) floor = .62; this.floor = floor; this.vy -= this.grav * dt; this.y += this.vy * dt; if (this.y <= floor) { if (this.vy < -6) { this.lead.squash(-3); Snd.land(); FX.burst(this.x, .1, -this.d, { n: 7, c: '#ffffff', s: .22, up: 1.5, sp: 3, l: .4 }); } this.y = floor; this.vy = 0; }
    this.ys.unshift(this.y); if (this.ys.length > 90) this.ys.length = 90;

    this.pickups(dt, t); this.obstacles(dt, t);
    // looks
    const waiting = this.wait > .9 && !e?.done && this.state === 'run' || this.state === 'end' || !!this.hold; this.face = waiting; this.faceT = damp(this.faceT, waiting && (this.state === 'end' || e?.pick == null) ? 1 : 0, 5, dt); this.cheer = this.state === 'end';
    const L = this.lead; L.g.position.set(this.x, this.y, -this.d); L.hopRate = Math.abs(this.v) > 1 ? 2.6 : this.cheer || this.hold ? 2.2 : 0; L.g.rotation.y = Math.PI * (1 - (this.cheer ? 0 : this.faceT * .8)) - clamp((this.x - ox) / dt * .06, -.6, .6); L.update(dt); blob.position.set(this.x, floor + .09, -this.d); blob.visible = this.y > floor + .3; blob.scale.setScalar(1 + this.y * .12);
    if (this.combo >= 3 && this.v > 4) FX.burst(this.x, .7, -this.d + .6, { n: 2, c: ['#ffb300', '#ff5722', '#ffe95c'], s: .5, up: 1.4, sp: 1.2, l: .45, grav: -2 }); if (this.rocket > 0) FX.burst(this.x, .6, -this.d + .8, { n: 3, c: ['#8be9ff', '#ffffff'], s: .5, up: 1, sp: 2, l: .4, grav: 0 });
    Crew.update(dt, t); for (const g of this.gates) g.update(dt, doorQ && g === e.gate ? this.sel : null, t); for (const b of this.bridges) b.update(dt, t); if (this.boss) this.boss.update(dt);
    // the road bends gently left and right as it goes
    BEND.uBend.value.x = damp(BEND.uBend.value.x, !CALM && this.state === 'run' && gap > 30 ? Math.sin(this.d * .011) * .0011 : 0, .8, dt);
    BEND.uBend.value.y = damp(BEND.uBend.value.y, !CALM && this.state === 'run' && gap > 30 ? .0016 + Math.sin(this.d * .017) * .0011 : .0014, .8, dt);
    this.cam(dt); UI.crew(Crew.n, this); this.shake = Math.max(0, this.shake - dt);
  },
  goal() { return Math.max(8, Math.round(Math.min(999, this.par) * .8)); },
  star3ok() { const s = this.star3; if (!s) return true; return s[0] === 'crew' ? Crew.n >= this.goal() : s[0] === 'streak' ? this.bestCombo >= s[1] : this.hits <= s[1]; },
  cam(dt) {
    const port = innerHeight > innerWidth, bossy = this.state === 'boss', end = this.state === 'end', k = this.camSnap ? 1 : 1 - Math.exp(-dt * 6); this.camSnap = false; const big = Math.min(1, Crew.n / 90), wait = this.wait > .1 ? 1 : 0, pad = UI.padOpen() && port, pic = port && this.state !== 'end' && !!$('pic').firstChild && $('ask').classList.contains('show');
    this.camR = mix(this.camR || 11, (port ? 13.5 : 10.4) + big * 2.2 + (bossy ? 1.6 : 0) + (end ? -.4 : 0) + (this.giant ? 1.5 : 0), k); const h = (port ? 9 : 6.3) + big * 1.3 + (bossy ? .6 : 0) - (end ? 2.6 : 0), y = this.camYaw, q = this.ev(); this.still = damp(this.still ?? 0, this.open(q) && this.t - q.askT > .15 ? 1 : 0, 7, dt); const fx = this.x * (1 - this.still), cx = fx * .5;   // doors hold still on screen while he aims at one
   
    const cr = this.camR + (this.tilt ?? 0) * .8; camera.position.set(cx + Math.sin(y) * cr, h + this.y * .25, -this.d + Math.cos(y) * cr); this.la = mix(this.la ?? 6.4, end ? 0 : bossy ? 9 : port ? 7 : 6.4 + wait, k); this.ly = mix(this.ly ?? 1.7, pad ? pic ? .6 : -2.4 : (bossy ? 2.4 : 1.7) + (pic ? 1.6 : 0), k); const aim = () => { camera.lookAt(fx * .62, this.ly + (this.tilt ?? 0) + this.y * .3, -this.d - this.la * Math.cos(y)); camera.updateMatrixWorld(); }; aim();
    // whatever the size of the window and the card, the doors and the arrow over them sit below the card
    const card = this.open(q) && q.gate && this.still > .2 && $('ask').classList.contains('show') ? $('ask').getBoundingClientRect() : null;
    if (card && card.left < innerWidth * .5 && card.right > innerWidth * .5) { const top = _v.set(0, q.gate.arrowY() + .95, -q.gate.d + .5).project(camera).y, have = (.5 - top / 2) * innerHeight; this.tilt = clamp((this.tilt ?? 0) + (card.bottom + 12 - have) / innerHeight * 17 * k, 0, 5); } else this.tilt = mix(this.tilt ?? 0, 0, k); if (this.tilt > .001) aim();
    if (!CALM) { camera.position.x += (Math.random() - .5) * this.shake; camera.position.y += (Math.random() - .5) * this.shake; }
    // on the results screen the party slides left (or up) to make room for the panel
    this.off = CALM ? +(end && this.endT > 1.8) : damp(this.off, end && this.endT > 1.8 ? 1 : 0, 3, dt); if (this.off > .01) camera.setViewOffset(innerWidth, innerHeight, port ? 0 : innerWidth * .22 * this.off, port ? innerHeight * .26 * this.off : 0, innerWidth, innerHeight); else if (camera.view) camera.clearViewOffset();
    const f = port ? 62 : CALM ? 58 : 55 + clamp(this.v - this.base, 0, 9) * 1.3; camera.fov = damp(camera.fov, f, 5, dt); camera.updateProjectionMatrix(); lightAt(0, -this.d - 6); World.update(-this.d, this.t, dt);
  },
  pickups(dt, t) {
    const r = 1.05 + Math.min(1.1, Math.sqrt(Crew.n) * .1) + this.magR, rch = Math.min(r, 2), mag = this.magnet > 0 || this.rocket > 0; let n = 0;   // the boss has to be chased, whatever the leader's magnet
    for (const c of this.coinsL) { if (c.got || c.d < this.d - 7 || c.d > this.d + 95) continue;
      const dx = this.x - c.x, dd = this.d - c.d, low = this.y + .8; if (c.fly || Math.abs(dd) < 1.1 && Math.abs(dx) < (c.ch ? rch : r) && Math.abs(low - c.y) < 1.7 || (mag && !c.ch && dd > -9 && dd < 3)) { c.fly = (c.fly ?? 0) + dt * 6; c.x += dx * Math.min(1, dt * 16); c.d += (this.d + .3 - c.d) * Math.min(1, dt * 18); c.y += (this.y + 1 - c.y) * Math.min(1, dt * 14); if (c.fly > 1) { c.got = true; if (!c.free) this.got++; if (c.ch) c.ch.n1 = (c.ch.n1 ?? 0) + 1; this.addCoins(this.combo >= 3 ? 2 : 1); Snd.coin(); FX.burst(c.x, c.y, -c.d, { n: 4, c: ['#ffe680', '#ffc21a'], s: .24, sp: 3, up: 3, l: .35 }); continue; } }
      if (n < 260) { _q.setFromEuler(_e.set(0, t * 3 + c.d * .3, 0)); coinMesh.setMatrixAt(n++, _m.compose(_v.set(c.x, c.y + Math.sin(t * 3 + c.d) * .08, -c.d), _q, _s.set(1, 1, 1))); } }
    coinMesh.count = n; coinMesh.instanceMatrix.needsUpdate = true; if (this.coinsL.length > 400) this.coinsL = this.coinsL.filter(c => c.d > this.d - 8 && !c.got);
    for (const w of this.pows) { if (w.got || w.d - this.d > 100) continue; if (!w.m) { w.m = new THREE.Mesh(SHAPE[w.t], M.toy); w.m.castShadow = true; runRoot.add(w.m); } w.m.position.set(w.x, 1.2 + Math.sin(t * 3) * .2, -w.d); w.m.rotation.y = t * 2.4; if (Math.random() < dt * 8) FX.burst(w.x, 1.2, -w.d, { n: 1, c: '#fff6c0', s: .25, sp: 1.5, up: 1.5, l: .5, grav: 1, spread: 1.4 }); if (Math.abs(w.d - this.d) < 1.2 && Math.abs(w.x - this.x) < 1.7) { w.got = true; runRoot.remove(w.m); Snd.level(); FX.burst(w.x, 1.4, -w.d, { n: 26 }); if (w.t === 'magnet') { this.magnet = 9; UI.pop('COIN MAGNET!', 'fire'); } if (w.t === 'rocket') { this.rocket = 2.6; UI.pop('ROCKET!', 'fire'); Snd.whoosh(); } if (w.t === 'shield') { this.shield = 1; UI.pop('BUBBLE SHIELD!', 'fire'); } } else if (w.d < this.d - 10) { w.got = true; runRoot.remove(w.m); } }
    if (this.pows.length > 20) this.pows = this.pows.filter(w => !w.got);
  },
  ouch(lose) { if (this.inv > 0) return; this.inv = 1.4; if (this.shield) { this.shield = 0; UI.pop('Shield popped!', ''); Snd.bonk(); FX.burst(this.x, 1, -this.d, { n: 26, c: ['#8fd0ff', '#ffffff'] }); return; } this.hits++; const l = Math.min(Crew.n - 1, lose); if (l > 0) { Crew.set(Crew.n - l); UI.pop(`−${l}`, 'lose'); } Snd.bonk(); this.shake = .4; this.lead.squash(-7); this.lead.spin = TAU; FX.burst(this.x, 1, -this.d - .6, { n: 18, c: ['#ffffff', '#ffd23d'], s: .3 }); },
  obstacles(dt, t) {
    const p = P(), lose = this.young ? 1 : 1 + Math.floor(Crew.n * .05);
    for (const o of this.obs) {
      const gap = o.d - this.d; if (o.gone || gap > 105) continue; if (gap < -12 - (o.len ?? 0)) { this.drop(o); continue; }
      if (!o.m) { o.m = new THREE.Mesh(SHAPE[o.t], o.t === 'lava' ? M.glow : M.toy); o.m.castShadow = o.t !== 'ice' && o.t !== 'lava'; o.m.receiveShadow = true; runRoot.add(o.m); if (o.t === 'meteor') { o.ring = new THREE.Mesh(RING, bendy(new THREE.MeshBasicMaterial({ color: '#ff2f4f', transparent: true, opacity: .6, depthWrite: false }))); o.ring.position.set(o.x, .1, -o.d); runRoot.add(o.ring); } }
      if (gap < 30 && gap > 0 && TOY_TIP[o.t] && !this.hold && !p.seen[o.t] && !this.open() && !UI.padOpen() && !UI.tipOn() && (!this.ev() || this.ev().done || o.d < this.ev().d)) { p.seen[o.t] = 1; UI.tip(TOY_TIP[o.t], 2.6); }
      const m = o.m; let w = 1.35, h = 1.7, hit = false;
      if (o.mv && gap < 46 && this.v > 1) o.d -= o.mv * dt;
      switch (o.t) {
        case 'roller': o.x = Math.sin(t * 1.35 + o.ph) * 3.2; m.position.set(o.x, 1, -o.d); m.rotation.z = -o.x * 1.1; break;
        case 'gumball': case 'snowball': m.position.set(o.x, .95 + Math.abs(Math.sin(t * 5 + o.ph)) * (o.t === 'gumball' ? .5 : 0), -o.d); m.rotation.x = t * 5; w = 1.4; break;
        case 'wave': m.position.set(0, Math.sin(t * 4) * .06 - .05, -o.d); w = 9; h = .85; if (Math.random() < dt * 14) FX.burst((Math.random() - .5) * 9, 1, -o.d, { n: 2, c: '#ffffff', s: .3, up: 2.5, sp: 2, l: .5 }); break;
        case 'lava': m.position.set(0, .02 + Math.sin(t * 3) * .015, -o.d); if (Math.random() < dt * 5) FX.burst((Math.random() - .5) * 8, .2, -o.d, { n: 2, c: ['#ffd23d', '#ff6a1f'], s: .3, up: 4, sp: .8, l: .7, grav: 8 }); if (!o.hit && Math.abs(gap) < 1.3 && this.y < .2) { o.hit = true; this.vy = 11; if (!this.giant) this.ouch(lose); } continue;
        case 'ice': m.position.set(0, 0, -(o.d + o.len / 2)); m.scale.z = o.len; if (gap < 0 && -gap < o.len) this.slip = .15; continue;
        case 'pad': m.position.set(o.x, 0, -o.d); m.scale.y = damp(m.scale.y, 1, 8, dt); if (!o.hit && Math.abs(gap) < 1.4 && Math.abs(o.x - this.x) < 1.9 && this.y < .9) { o.hit = true; m.scale.y = .35; this.vy = this.grav < 20 ? 13 : 18; this.lead.spin = TAU; this.lead.squash(6); Snd.whoosh(); Snd.jump(); FX.burst(o.x, .8, -o.d, { n: 24, c: ['#ff8fb8', '#ffffff'] }); } continue;
        case 'hoop': m.position.set(o.x, Math.sin(t * 2 + o.ph) * .15, -o.d); m.rotation.z = t; if (o.m.rotation.z) { m.rotation.z = 0; m.scale.setScalar(1 + Math.sin(t * 6 + o.ph) * .04); } if (!o.hit && Math.abs(gap) < 1 && Math.abs(o.x - this.x) < 1.8) { o.hit = true; this.turbo = 1.3; this.addCoins(3); Snd.level(); FX.burst(o.x, 1.8, -o.d, { n: 40, c: ['#5df2e0', '#ff72c6', '#ffffff'] }); UI.pop('ZOOM!', 'fire'); } continue;
        case 'meteor': { const k = clamp((gap - 8) / 20, 0, 1); m.position.set(o.x + k * 5, .6 + k * 20, -o.d - k * 4); if (k > 0 && k < 1 && Math.random() < dt * 40) FX.burst(m.position.x, m.position.y + 1, m.position.z, { n: 1, c: ['#ffb300', '#ff5722'], s: .6, up: 1, sp: 1, l: .4, grav: 0 }); o.ring.visible = k > 0 && k < 1; if (k === 0 && !o.land) { o.land = true; Snd.clunk(); this.shake = .15; FX.burst(o.x, .4, -o.d, { n: 20, c: ['#ff8a2e', '#5a3448'], sp: 6 }); } h = 1.2; w = 1.2; break; }
        default: m.position.set(o.x, 0, -o.d); if (o.t === 'block') m.scale.y = 1 + Math.sin(t * 5 + o.ph) * .05; else { w = 2.4; h = .75; }
      }
      hit = !o.hit && Math.abs(o.d - this.d) < .9 && Math.abs(o.x - this.x) < w && this.y < h; if (!hit) continue; o.hit = true;
      if (this.rocket > 0 || this.giant || (this.smash > 0 && o.t !== 'wave')) { if (!(this.rocket > 0) && !this.giant) { this.smash--; UI.pop('SMASH!', 'fire'); } FX.burst(o.x, 1, -o.d, { n: 34 }); Snd.hit(); this.shake = .2; this.addCoins(1); if (o.t !== 'wave') this.drop(o); continue; }
      if (this.inv <= 0) { this.slow = .5; this.ouch(lose); }
    }
    if (this.obs.length > 60) this.obs = this.obs.filter(o => !o.gone);
  },

  // ---------------------------------------------------------------- bridge
  place(v, idx) {
    const e = this.ev(), it = e.item, sum = e.placed.reduce((a, b) => a + b.v, 0); if (e.done || e.placed.some(q => q.idx === idx)) return; UI.untip();
    if (sum + v > it.target) { e.miss++; Snd.boing(); e.br.reject(v, sum); UI.bridgeMsg(sum ? `Too long! There are only ${it.label(it.target - sum) ?? it.target - sum} left to fill.` : `Too long! The gap is only ${it.targetLabel}.`, e); return false; }
    e.placed.push({ v, idx }); e.br.place(v, sum); Snd.clunk(); const now = sum + v;
    if (now === it.target) { e.done = true; const ok = e.miss === 0; const out = track({ skill: it.skill, key: it.key, ch: [], a: it.target, why: 'bridge', bridge: true, scaffold: false }, ok, { ms: performance.now() - e.t0, typed: true }); if (out.up) this.ups.push(out.up); this.reward(ok, e.miss, { coins: 6 }); FX.burst(0, 2, -e.d - 5, { n: 60, sp: 9, up: 8, spread: 6 }); UI.bridgeDone(e); this.nextEvent(1.4); return true; }
    const left = it.pieces.filter((_, i) => !e.placed.some(q => q.idx === i)), need = it.target - now; const can = (a, n) => n === 0 || a.some((q, i) => q <= n && can(a.slice(i + 1), n - q));
    if (!can(left, need)) { e.miss++; UI.bridgeMsg(`${it.label(need) ?? need} more to go, but no planks fit. Take one back!`, e); }
    return true;
  },
  unplace() { const e = this.ev(); if (!e?.placed?.length || e.done) return; e.placed.pop(); e.br.pop(); Snd.tap(); },

  // ---------------------------------------------------------------- boss: dodge, answer, CHARGE. Each one fights differently, and gets wild at half health.
  bossIn(e) { this.hits0 = this.hits; const w = WORLDS[this.world], b = this.boss = new Actor(w.boss, { size: this.world === 1 ? 4 : 4.6, shiny: this.lap > 1 }); b.g.position.set(0, 9, -e.d); runRoot.add(b.g); this.hp = this.hpMax = this.young ? 5 : 6; Snd.music('boss'); Snd.roar(this.world); UI.boss(SP[w.boss].name, 1); this.shake = .5; this.rage = false; },
  bossUpdate(dt) {
    const S = this.bossSt, b = this.boss, e = this.ev(); S.t += dt; b.lift = 0;
    if (b.g.position.y > 0 && S.ph !== 'dead') { b.vy = (b.vy ?? 0) - 30 * dt; b.g.position.y = Math.max(0, b.g.position.y + b.vy * dt); if (b.g.position.y === 0) { Snd.hit(); this.shake = .7; b.squash(-6); FX.burst(0, .3, -e.d + 1, { n: 50, c: ['#ffffff', '#e8d8c0'], sp: 12, up: 4, s: .6 }); } }
    if (this.rage && S.ph !== 'dead' && Math.random() < dt * 9) FX.burst(b.g.position.x + (Math.random() < .5 ? -1.6 : 1.6), 4.2, -e.d + .4, { n: 2, c: '#ffffff', s: .5, up: 3, sp: 1, l: .7, grav: -2 }); if (S.ph !== 'dead') b.g.rotation.y = damp(b.g.rotation.y, clamp(this.x * .08, -.4, .4), 4, dt); const go = ph => { S.ph = ph; S.t = 0; S.b = 0; };
    if (S.ph === 'intro' && S.t > 1.3) go('dodge');
    if (S.ph === 'dodge') {
      const N = this.young ? 2 : 3, gapT = (this.young ? 1.7 : 1.3) * (this.rage ? .88 : 1), set = this.rage ? BOSS_RAGE[this.world] : BOSS_ATK[this.world]; if (S.waves == null) { S.waves = 0; S.next = .8; S.at = (this.told?.[BOSS_TRICK[this.world][0]] ?? 0) >= 2 ? Engine.ri(0, N - 1) : N - 1; }
      const tricky = this.lap > 1 && (S.waves === S.at || this.lap > 2 && this.rage && !S.waves);
      if (S.waves < N && S.t > S.next && tricky) { const q = BOSS_TRICK[this.world], a = q[this.lap > 2 ? (S.waves + this.hp) % 2 : 0]; S.waves++; S.next = S.t + gapT + 1.4; b.squash(7); Snd.warn(); this.trick(a, (this.young ? 1.7 : 1.35) * (this.rage ? .92 : 1)); if (((this.told ??= {})[a] = (this.told[a] ?? 0) + 1) <= 2) UI.tip(TRICK_T[a], 2.2); }
      else if (S.waves < N && S.t > S.next) { const a = set[(S.waves + (this.hpMax - this.hp)) % set.length]; S.next = S.t + gapT; S.waves++; b.squash(5); Snd.warn(); this.attack(a, (this.young ? 1.6 : 1.25) * (this.rage ? .92 : 1)); if (S.waves === 1) UI.tip(a === 'wave' ? 'JUMP over it!' : a === 'fire' ? 'Get off the red lanes!' : a === 'ball' ? 'Dodge the rolling balls!' : 'Get off the red lanes!', 1.8); }
      if (S.waves >= N && !this.rocks.length && S.t > S.next) { S.waves = null; go('ask'); this.bossAsk(); }
    }
    if (S.ph === 'hit') {
      if (S.t > .34 && !S.b) { S.b = 1; this.hp--; b.squash(-9); b.spin = .8; Snd.hit(); this.shake = .5; FX.burst(0, 3, -e.d + 2.4, { n: 60, sp: 11, up: 8, s: .45 }); UI.boss(null, this.hp / this.hpMax); UI.pop(this.combo > 2 ? 'MEGA CHARGE!' : 'CHARGE!', 'big'); }
      if (S.t > 1.3) { if (this.hp <= 0) { go('dead'); this.beat = true; if (this.hits === this.hits0) { this.addCoins(30); later(() => { UI.pop('PERFECT DODGING! +30', 'fire'); Snd.level(); }, 3); } this.result = UI.commit(this.summary()); Snd.rage = false; Snd.win(); UI.boss(null, 0); b.mesh.material = this.lap > 1 ? M.shiny : M.toy; b.setFace(true); b.size0 = b.size; } else { if (!this.rage && this.hp <= this.hpMax / 2) { this.rage = true; RAGE.value.set(RAGE_COL[this.world]); b.mesh.material = M.angry; Snd.roar(this.world, 1); Snd.rage = true; b.squash(9); this.shake = .7; b.size *= 1.12; UI.pop('IT\'S GETTING WILD!', 'fire'); FX.burst(0, 3, -e.d, { n: 50, c: ['#ff5722', '#ffb300'], sp: 9, up: 9, s: .5 }); } go('dodge'); } }
    }
    if (S.ph === 'dead') {     // it shrinks, smiles, and hops over to join the party
      const k = clamp(S.t / 1.3, 0, 1), j = clamp((S.t - 1.7) / .9, 0, 1); b.size = mix(b.size0, 2.1, k); b.g.rotation.y = k < 1 ? k * TAU * 2 : damp(b.g.rotation.y > TAU ? 0 : b.g.rotation.y, 0, 4, dt); if (k < 1 && Math.random() < dt * 30) FX.burst((Math.random() - .5) * 4, 2 + Math.random() * 2, -e.d + 1, { n: 10, c: ['#ffffff', '#ffe08a'], s: .5 });
      if (S.t > 1.4 && !S.b) { S.b = 1; UI.pop(`${SP[b.id].name} wants to be friends!`, 'big'); Snd.legend(); }
      b.g.position.set(mix(0, 3.1, j), Math.sin(j * Math.PI) * 3, mix(-e.d, -this.d - .6, j)); if (S.t > 1.4) b.hopRate = 2; if (S.t > 3.2) { UI.boss(false); this.evI++; UI.progress(1); this.beat = true; this.finish(); }
    }
    this.hazards(dt);
  },
  // Attacks: red marks show where it will land, always with somewhere safe to be.
  trick(kind, T) {
    const near = LANE3.reduce((b, q, i) => Math.abs(q - this.x) < Math.abs(LANE3[b] - this.x) ? i : b, 0), s = Math.random() < .5 ? 1 : 2, o1 = (near + s) % 3, o2 = (near + 3 - s) % 3;
    if (kind === 'slide') { this.attack('fire', T * 1.5, [near]); this.rocks.at(-1).to = LANE3[o1]; }
    if (kind === 'twin') { this.attack('wave', T); this.attack('wave', T + (2 * this.jv / this.grav + .4) / .97); }
    if (kind === 'sweep') [near, o1, o2].forEach((i, k) => { const w = k * (this.young ? .9 : this.world === 4 ? .85 : .65); this.attack('fire', T + w, [i]); const r = this.rocks.at(-1); r.sw = 1; r.dl = k ? r.T - .8 : 0; });      // each lane lights up in its turn
    if (kind === 'combo') { this.attack('fire', T * 1.1, [near]); this.attack('wave', T); }
  },
  attack(kind, T, only) {
    let near = 0; LANE3.forEach((q, i) => { if (Math.abs(q - this.x) < Math.abs(LANE3[near] - this.x)) near = i; }); const two = !this.young && Math.random() < .6, other = (near + (Math.random() < .5 ? 1 : 2)) % 3, lanes = only ?? (two ? [near, other] : [near]), red = flat => bendy(new THREE.MeshBasicMaterial({ color: flat ? '#ffffff' : '#ff1f45', map: flat ? HAZARD : null, transparent: true, opacity: .5, depthWrite: false }));
    if (this.world === 4) { this.slip = 6; if (kind !== 'wave') T *= 1.25; }
    if (kind === 'wave') { const m = new THREE.Mesh(BAR[this.world], M.toy); if (this.world !== 1) m.scale.set(2.3, 1.1, 1.1); runRoot.add(m); this.rocks.push({ kind, T: T * 1.15, t: 0, m }); return; }
    for (const i of lanes) { const x = LANE3[i], flat = kind !== 'rock', ring = new THREE.Mesh(flat ? SHAPE.lane : RING, red(flat)); ring.position.set(x, .15, flat ? -this.d - 5 : -this.d - .3); ring.renderOrder = 5; let m = null; if (kind !== 'fire') { m = new THREE.Mesh(kind === 'ball' ? this.world === 4 ? SHAPE.snowball : this.world === 5 ? ORB : this.world === 1 ? BEACHBALL : SHAPE.gumball : [propGeo('rock'), SHAPE.roller, SWEET, SHAPE.meteor, SHAPE.snowball, propGeo('spaceCrystal')][this.world], M.toy); m.castShadow = true; m.scale.setScalar(kind === 'ball' ? 1.35 : 1.1); runRoot.add(m); } runRoot.add(ring); let lane = null; if (!flat) { lane = new THREE.Mesh(SHAPE.lane, red(true)); lane.position.set(x, .13, -this.d - 5); lane.renderOrder = 4; runRoot.add(lane); } this.rocks.push({ kind, x, T, t: 0, m, ring, lane }); }
  },
  dropRock(r) { if (r.m) runRoot.remove(r.m); if (r.lane) { runRoot.remove(r.lane); r.lane.material.dispose(); } if (r.ring) { runRoot.remove(r.ring); r.ring.material.dispose(); } },
  hazards(dt) {
    const bz = this.boss.g.position.z;
    for (const r of this.rocks) {
      r.t += dt; const k = r.t / r.T; if (r.ring) { if (r.kind === 'rock') r.ring.scale.setScalar(.7 + k * .45); r.ring.material.opacity = (r.kind === 'rock' ? .25 : .45) + .4 * Math.abs(Math.sin(r.t * 10)) + (k > .8 ? .2 : 0); if (r.t < r.dl) r.ring.material.opacity = .08; if (r.sw && r.done) r.ring.material.opacity = .75; if (r.lane) r.lane.material.opacity = .4 + .3 * Math.abs(Math.sin(r.t * 10)); }
      if (r.to != null && k > .42) { if (!r.mv) { r.mv = 1; Snd.warn(); } r.x = damp(r.x, r.to, 11, dt); r.ring.position.x = r.x; }
      if (r.kind === 'rock') { r.m.position.set(r.x, .6 + (1 - k) ** 2 * 14, -this.d); if (this.world === 3) r.m.rotation.y += dt * 3; else r.m.rotation.x += dt * 4; }
      if (r.kind === 'ball') { r.m.position.set(r.x, 1.2 + Math.abs(Math.sin(r.t * 7)) * .8, mix(bz + 2, -this.d + 3, k)); r.m.rotation.x += dt * 8; }
      if (r.kind === 'wave') { r.m.position.set(0, 0, mix(bz + 1, -this.d + 2.5, k)); if (this.world !== 1) r.m.rotation.x += dt * 9; if (this.world !== 1) r.m.position.y = 0, r.m.rotation.x = 0; }
      const at = r.kind === 'wave' ? .845 : r.kind === 'ball' ? .82 : 1; if (k < at || r.done) { if (r.sw ? r.t > r.T + .8 : k >= 1.1) r.dead = true; continue; } r.done = true;
      const bad = r.kind === 'wave' ? this.y < .55 : Math.abs(this.x - r.x) < 1.5 && (r.kind === 'fire' || this.y < 1.3);
      if (r.kind === 'fire') { Snd.whoosh(); for (let i = 0; i < 9; i++) FX.burst(r.x + (Math.random() - .5) * 2, .2, -this.d + 4 - i * 2.2, { n: 9, c: this.world === 5 ? ['#7dfff0', '#b78bff', '#ffffff'] : ['#ffd23d', '#ff6a1f', '#ff3a10'], s: .6, up: 8, sp: 1.5, l: .6, grav: 10 }); if (r.sw) r.ring.material = GO_MAT(r.ring.material); else r.dead = true; } else if (r.kind === 'rock') { Snd.clunk(); this.shake = .2; FX.burst(r.x, .4, -this.d, { n: 22, c: ['#ffffff', '#c9b8e0'], sp: 7, s: .35 }); r.dead = true; }
      if (bad) this.ouch(this.young ? 1 : 2); else if (r.kind === 'wave') Snd.pop(4);
    }
    for (const r of this.rocks) if (r.dead) this.dropRock(r); this.rocks = this.rocks.filter(r => !r.dead);
  },
  bossAsk() { const it = Engine.next(P().math, { typedOnly: Math.random() < .85 }); this.bq = { it, miss: 0, t0: performance.now() }; this.asked++; this.tx = 0; UI.ask(it, { boss: true }); UI.pad(it, v => this.typed(v)); },

  // ---------------------------------------------------------------- the end: rewards are saved the moment he crosses the line
  finish() {
    if (this.state === 'end') return; this.state = 'end'; this.endT = 0; this.shown = false; this.wait = 0; if (!this.beat) Snd.win(); Snd.hot = 0; UI.closeAsk(0); UI.pad(null); this.result ??= UI.commit(this.summary()); for (const E of this.events) if (E.box) { runRoot.remove(E.box); E.box = null; } if (this.chaser) { runRoot.remove(this.chaser.g); this.chaser = null; }
    const g = new THREE.Group(), b = new THREE.Mesh(SHAPE.chestB, M.toy), l = new THREE.Mesh(SHAPE.chestL, M.toy); l.position.set(0, 1.2, -.7); b.castShadow = l.castShadow = true; g.add(b, l); this.chestM = { g, l }; this.chX = this.boss ? -2.3 : 2.9; g.scale.setScalar(1.25); g.rotation.y = Math.PI - .2; runRoot.add(g); this.extra.push(g);
  },
  endUpdate(dt) {
    this.v = damp(this.v, 0, 2.2, dt); this.d += this.v * dt; this.endT += dt; this.camYaw = CALM ? Math.PI * .95 : damp(this.camYaw, Math.PI * .95, 1.8, dt); const c = this.chestM; c.g.position.set(this.chX, Math.max(0, 1.2 - this.endT) * 7, -this.d - 2.8); if (this.boss) { this.boss.g.position.set(3.1, 0, -this.d - .8); this.boss.g.rotation.y = damp(this.boss.g.rotation.y, Math.PI, 5, dt); this.boss.hopRate = 2; }
    if (this.endT > 1.7) { c.l.rotation.x = Math.max(-1.9, c.l.rotation.x - dt * 9); if (!c.o) { c.o = 1; Snd.crack(3); Snd.good(4); } if (this.endT < 3.4 && Math.random() < dt * 40) FX.burst(this.chX, 1.8, -this.d - 2.8, { n: 3, c: ['#ffd23d', '#ffe680', '#ffb300'], s: .45, up: 10, sp: 5, l: 1.2 }); }
    if (Math.random() < dt * 7) FX.burst(this.x + (Math.random() - .5) * 9, 4 + Math.random() * 3, -this.d - 1, { n: 16, up: 4 }); if (this.endT > 2.7 && !this.shown) { this.shown = true; UI.results(this.result); }
  },
  summary() { const acc = this.asked ? this.firsts / this.asked : 1, coinP = this.total ? this.got / this.total : 1, goal = this.goal(); return { world: this.home, level: this.level, lap: this.lap, day: this.day, star3: this.star3, crew: Crew.n, coins: this.coins, acc, coinP, asked: this.asked, firsts: this.firsts, streak: this.bestCombo, ups: this.ups, hits: this.hits, boss: this.beat ? WORLDS[this.world].boss : null, s: [true, coinP >= .7, this.star3ok()], stars: 1 + (coinP >= .7 ? 1 : 0) + (this.star3ok() ? 1 : 0), goal, endless: this.endless, daily: this.daily, q: this.qCount, caught: this.caught, rival: this.endless ? this.rival() ?? this.bested() : null }; },
};
const solvedQ = it => solved(it);
const solved = it => typeof it.a === 'number' && it.q.includes('?') && / = |\?,|, \?/.test(it.q) && !/[a-z]{3}/i.test(it.q) ? it.q.replace('?', it.a) : `Yes! ${it.a}`;

class Bridge {
  constructor(d, world) {
    this.d = d; this.L = 11; this.parts = []; const w = WORLDS[world]; this.g = new THREE.Group(); this.g.position.z = -d; runRoot.add(this.g);
    this.tex = canvasTex(256, 256, (c, W) => { const g = c.createLinearGradient(0, 0, 0, W); g.addColorStop(0, w.river[0]); g.addColorStop(.5, shade(w.river[0], .16)); g.addColorStop(1, w.river[0]); c.fillStyle = g; c.fillRect(0, 0, W, W); c.strokeStyle = w.river[1]; c.lineWidth = 7; c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = (i * 97) % 230, y = i * 28 + 12; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 14, y - 11, x + 28, y); c.quadraticCurveTo(x + 42, y + 11, x + 56, y); c.stroke(); } }, [22, 1.4]);
    const river = new THREE.Mesh(new THREE.PlaneGeometry(200, this.L, 40, 6).rotateX(-Math.PI / 2), bendy(new THREE.MeshStandardMaterial({ map: this.tex, roughness: .8, envMapIntensity: 0, emissive: w.river[0], emissiveIntensity: world === 3 ? .8 : .15 }))); river.position.set(0, .4, -this.L / 2); river.receiveShadow = true; this.g.add(river); this.river = river;
    const k = new Sculpt(), R = seeded(d | 0); for (const z of [0, -this.L]) for (let i = 0; i < 60; i++) { const x = -60 + i * 2.05 + R(); if (Math.abs(x) < 4.9) continue; k.add(lumpy(1, .15, 1), [shade(w.ground[1], -.25), shade(w.ground[0], .12)], { p: [x, .22, z], s: [1.3, .55, .8] }); } for (const z of [0, -this.L]) k.add(box(), ['#8a5a34', '#c08a52'], { p: [0, .3, z], s: [9.8, .62, .7] }); const bank = new THREE.Mesh(k.build(), M.prop); bank.receiveShadow = true; this.g.add(bank);
  }
  setup(it) { this.it = it; const k = new Sculpt(), n = it.kind === 'to100' ? it.target / 10 : it.target <= 20 ? it.target : 0; for (let i = 1; i < n; i++) k.add(box(), '#ffffff', { p: [0, .43, -i / n * this.L], s: [8, .04, .07] }); if (n) { this.ticks = new THREE.Mesh(k.build(), M.glow); this.g.add(this.ticks); } }
  mk(v) { const len = v / this.it.target * this.L, i = this.parts.length, col = ['#ff8a3d', '#3f9bff', '#4fc05a', '#b06bff', '#ffb700'][i % 5]; const c = document.createElement('canvas'); c.width = 256; c.height = 128; const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 104px Fredoka'; x.lineWidth = 18; x.lineJoin = 'round'; x.strokeStyle = '#2b1f4a'; x.strokeText(this.it.label(v), 128, 68); x.fillStyle = '#fff'; x.fillText(this.it.label(v), 128, 68);
    const m = new THREE.Mesh(SHAPE.plank, bendy(new THREE.MeshStandardMaterial({ color: col, roughness: .6 }))); m.scale.set(7.6, .3, len - .1); m.castShadow = m.receiveShadow = true; const s = clamp(len * .8, 1, 1.8), lab = new THREE.Mesh(new THREE.PlaneGeometry(s * 2, s).translate(0, s * .36, 0), bendy(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))); return { m, lab, len, tex }; }
  place(v, sum) { const q = this.mk(v); q.z = -(sum / this.it.target * this.L + q.len / 2); q.y = 6; q.vy = 0; q.m.position.set(0, q.y, q.z); this.g.add(q.m, q.lab); this.parts.push(q); }
  toss(q) { this.g.remove(q.m, q.lab); q.tex.dispose(); q.m.material.dispose(); q.lab.material.dispose(); q.lab.geometry.dispose(); }
  pop() { const q = this.parts.pop(); if (q) this.toss(q); }
  reject(v, sum) { const q = this.mk(v); q.z = -(sum / this.it.target * this.L + q.len / 2); q.y = 4; q.vy = 0; q.bad = 1; this.g.add(q.m, q.lab); (this.bad ??= []).push(q); }
  update(dt, t) { this.tex.offset.set(t * .06, Math.sin(t) * .03); for (const q of this.parts) { if (q.y > .47) { q.vy -= 40 * dt; q.y = Math.max(.47, q.y + q.vy * dt); if (q.y === .47) { FX.burst(0, .5, -this.d + q.z, { n: 16, c: '#ffffff', spread: 5, up: 3, s: .3 }); Run.shake = .15; } } q.m.position.set(0, q.y, q.z); q.lab.position.set(this.parts.indexOf(q) % 2 ? 1.3 : -1.3, q.y + .2, q.z + q.len * .2); q.lab.rotation.x = Run.ev()?.br === this && !Run.ev().done ? -.6 : -Math.PI / 2; }   // numbers lean up towards him until the crew runs over them
    for (const q of this.bad ?? []) { q.vy -= 30 * dt; q.y += q.vy * dt; if (q.y < .9 && !q.b) { q.b = 1; q.vy = 9; } q.m.position.set(q.b ? (q.sx = (q.sx ?? 0) + dt * 9) : 0, q.y, q.z); q.m.rotation.z = q.b ? -(q.sx ?? 0) * .25 : 0; q.lab.position.copy(q.m.position).y += .2; if (q.y < -3) { this.toss(q); q.dead = 1; } } if (this.bad) this.bad = this.bad.filter(q => !q.dead); }
  dispose() { runRoot.remove(this.g); trash(this.g); for (const q of [...this.parts, ...(this.bad ?? [])]) q.tex.dispose(); }
}
