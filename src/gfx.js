// =============================================================================
// GFX: renderer, the bendy world, creature sculptor, scenery, particles.
// Everything is built from code: parts are merged into one vertex-coloured mesh each,
// so a crowd of 100 creatures is a handful of draw calls.
// =============================================================================
const TAU = Math.PI * 2;
const { clamp, damp, lerp: mix } = THREE.MathUtils;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
catch (e) { document.body.innerHTML = '<div style="display:grid;place-items:center;height:100vh;font:24px sans-serif;text-align:center">This game needs 3D graphics (WebGL),<br>and this browser could not start it.</div>'; throw e; }
const MAX_DPR = Math.min(devicePixelRatio || 1, 2);
renderer.setPixelRatio(MAX_DPR);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('stage').append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
scene.fog = new THREE.Fog('#ffffff', 50, 130);

// ---- the bend: the far world curls down and sideways, like running on a little planet ----
const BEND = { uBend: { value: new THREE.Vector2(0, 0.0016) } };
const BEND_GLSL = 'float bz = min(0., mvPosition.z + 8.); mvPosition.y -= uBend.y * bz * bz; mvPosition.x += uBend.x * bz * bz;';
function bendy(m) {
  m.onBeforeCompile = s => {
    s.uniforms.uBend = BEND.uBend;
    s.vertexShader = 'uniform vec2 uBend;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n${BEND_GLSL}\ngl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'bendy';
  return m;
}
const M = {
  toy: bendy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 })),           // creatures
  prop: bendy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 })),           // scenery
  gold: bendy(new THREE.MeshStandardMaterial({ color: '#ffcf2e', roughness: 0.25, metalness: 0.15, emissive: '#e08a00', emissiveIntensity: 0.4 })),
  scenery: null, sceneryDepth: null,
  glow: bendy(new THREE.MeshBasicMaterial({ vertexColors: true })),
};

// Scenery that would stand in a river simply isn't drawn there.
const RIVERS = { value: [new THREE.Vector2(9999, 9998), new THREE.Vector2(9999, 9998)] };
{ const dry = m => { const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { was?.(s, r); s.uniforms.uRiv = RIVERS; s.vertexShader = 'uniform vec2 uRiv[2];\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat rz = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).z; for (int i = 0; i < 2; i++) if (rz < uRiv[i].x && rz > uRiv[i].y) transformed *= 0.;\n#endif'); }; const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + 'dry'; return m; };
  M.scenery = dry(bendy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }))); M.sceneryDepth = dry(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })); }
const extend = (m, tag, f) => { const was = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { was?.(s, r); f(s); }; const key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + tag; return m; };
// A raging boss turns a hot new colour all over; whites and ink lines stay as they are.
const RAGE = { value: new THREE.Color('#ff6a1a') }, RAGE_COL = ['#ff6a1a', '#8a24d8', '#ff2f8a', '#ff3408', '#4a3dff', '#ff2fb0'], TIME = { value: 0 };
M.angry = extend(bendy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 })), 'rage', s => { s.uniforms.uRage = RAGE; s.uniforms.uT = TIME; s.fragmentShader = 'uniform vec3 uRage; uniform float uT;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat lu = dot(diffuseColor.rgb, vec3(.3,.59,.11)); float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); float body = smoothstep(.12, .3, (mx - mn) / max(mx, .001)) * smoothstep(.02, .06, lu);\ndiffuseColor.rgb = mix(diffuseColor.rgb, uRage * (.45 + lu * 1.3), body * .85);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uRage * body * (.12 + .1 * sin(uT * 9.));'); });
// Shiny creatures: a rainbow glint slides over a pearly coat.
M.shiny = extend(bendy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.25 })), 'shiny', s => { s.uniforms.uT = TIME; s.fragmentShader = 'uniform float uT;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float fr = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 1.7); float bd = vViewPosition.y * .55 - vViewPosition.x * .3 + uT * .35; vec3 rb = .5 + .5 * cos(6.2832 * (bd * .6 + vec3(0., .33, .67))); float gl = smoothstep(.9, 1., sin(bd * 3.1)); outgoingLight += rb * (fr * .75 + .1) + vec3(1., .97, .9) * gl * .4;\n#include <opaque_fragment>'); });

// ---- light. A little hand-made studio gives the vinyl-toy shine ----
const hemi = new THREE.HemisphereLight('#ffffff', '#88aa66', 1.1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff4d6', 2.3);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 34, bottom: -22, near: 1, far: 90 });
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight('#9fd0ff', 0.7); scene.add(rim, rim.target);
function lightAt(x, z) { sun.position.set(x + 14, 30, z + 16); sun.target.position.set(x, 0, z - 6); rim.position.set(x - 12, 10, z - 24); rim.target.position.set(x, 0, z); }
function makeEnv() {
  const env = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 16), c = [], p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = clamp(p.getY(i) / 10 * .5 + .5, 0, 1); const col = new THREE.Color('#8a7a90').lerp(new THREE.Color('#eaf4ff'), t); c.push(col.r, col.g, col.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  env.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, s] of [[4, 7, 3, 2.4], [-6, 5, 2, 1.4], [2, 6, -6, 1.6]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 5.6) })); b.position.set(x, y, z); env.add(b); }
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.04).texture; scene.environmentIntensity = 0.45; pm.dispose();
}
makeEnv();
const LOST = { on: false, t: 0 };
// A tablet may drop the picture in the background. When it comes back, the light has to be made again.
renderer.domElement.addEventListener('webglcontextlost', () => { LOST.on = true; LOST.t = 0; pauseGame(); }); renderer.domElement.addEventListener('webglcontextrestored', () => { LOST.on = false; makeEnv(); sun.shadow.map?.dispose(); sun.shadow.map = null; });

// ---- Sculptor: collect parts, merge into one geometry with vertex colours ----
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
class Sculpt {
  constructor() { this.P = []; this.N = []; this.C = []; this.I = []; this.n = 0; }
  // color: '#hex' or ['#bottom', '#top'] for a vertical blend. paint(x,y,z) may return another colour.
  add(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = 1, paint } = {}) {
    const m = new THREE.Matrix4().compose(V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), Array.isArray(s) ? V3(...s) : V3(s, s, s));
    geo.computeBoundingBox(); const lo = geo.boundingBox.min.y, h = Math.max(1e-6, geo.boundingBox.max.y - lo);
    const pos = geo.attributes.position, nor = geo.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(m), v = V3(), w = V3();
    const grad = Array.isArray(color); _c1.set(grad ? color[0] : color); if (grad) _c2.set(color[1]);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); let c = _c1; const t = (v.y - lo) / h;
      const cc = grad ? _c1.clone().lerp(_c2, t) : _c1;
      const alt = paint?.(v.x, v.y, v.z); c = alt ? new THREE.Color(alt) : cc;
      v.applyMatrix4(m); w.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      this.P.push(v.x, v.y, v.z); this.N.push(w.x, w.y, w.z); this.C.push(c.r, c.g, c.b);
    }
    if (geo.index) for (const i of geo.index.array) this.I.push(i + this.n); else for (let i = 0; i < pos.count; i++) this.I.push(i + this.n);
    this.n += pos.count; return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setIndex(this.I); g.computeBoundingSphere(); return g;
  }
}
let LOD = 1;   // crowd creatures use fewer triangles
const ball = (d = 16) => { d = Math.max(5, Math.round(d * LOD)); return new THREE.SphereGeometry(0.5, d, Math.max(4, Math.round(d * .7))); };
const cone = (d = 12) => new THREE.ConeGeometry(0.5, 1, d > 5 ? Math.max(5, Math.round(d * LOD)) : d);
const cyl = (t = .5, b = .5, d = 14) => new THREE.CylinderGeometry(t, b, 1, d);
const box = () => new THREE.BoxGeometry(1, 1, 1);
const caps = (r = .2, l = .5) => new THREE.CapsuleGeometry(r, l, LOD < 1 ? 2 : 4, LOD < 1 ? 6 : 10);
const torus = (r = .4, t = .1, a = TAU) => new THREE.TorusGeometry(r, t, LOD < 1 ? 5 : 8, LOD < 1 ? 10 : 20, a);
const lumpy = (r = 1, amt = .18, det = 1) => { const g = new THREE.IcosahedronGeometry(r, det); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + amt * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 + y * 2.1); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; };
const shade = (hex, k) => '#' + new THREE.Color(hex).lerp(new THREE.Color(k > 0 ? '#ffffff' : '#1c1040'), Math.abs(k)).getHexString();

// =============================================================================
// CREATURES. A species is a small recipe; sculpt() turns it into a model about 1.2 tall, facing +z.
// =============================================================================
const RAR = { c: { name: 'Common', col: '#4fb35a' }, r: { name: 'Rare', col: '#3d8bff' }, l: { name: 'LEGENDARY', col: '#ff9d00' }, b: { name: 'BOSS BUDDY', col: '#e0457b' } };
const S_ = (id, name, w, rar, col, o) => ({ id, name, w, rar, col, ...o });
const SPECIES = [
  // Meadow
  S_('pip', 'Pip', 0, 'c', '#ffcf33', { ears: 'bunny', tail: 'puff', say: 'Bouncy from nose to toes' }),
  S_('moss', 'Mossy', 0, 'c', '#62c654', { eye: 'sleepy', mouth: 'smile', top: 'leaf', body: 'egg', pat: 'spots', say: 'Naps in flower pots' }),
  S_('bumble', 'Bumble', 0, 'c', '#ffb31a', { mouth: 'smile', pat: 'stripes', back: 'wings', top: 'antenna', patCol: '#3b2a4f', say: 'Hums in its sleep' }),
  S_('clover', 'Clover', 0, 'r', '#ff8fc0', { eye: 'lash', mouth: 'fang', ears: 'cat', tail: 'long', pat: 'spots', body: 'egg', say: 'Always lands on its feet' }),
  S_('buck', 'Thistle', 0, 'r', '#b98cff', { mouth: 'buck', top: 'antlers', tail: 'puff', say: 'Very polite. Very pointy.' }),
  S_('sunny', 'Sunzilla', 0, 'l', '#ff7a2e', { mouth: 'fang', back: 'none', ears: 'none', tail: 'dino', body: 'giant', glow: '#ffd84a', say: 'Roars at bedtime' }),
  // Beach
  S_('snap', 'Snappy', 1, 'c', '#ff6b5e', { mouth: 'grin', arms: 'claws', top: 'stalks', body: 'wide', say: 'Free hugs. Careful.' }),
  S_('bub', 'Bubbles', 1, 'c', '#4fc3f7', { top: 'fin', tail: 'fish', say: 'Thinks air is weird' }),
  S_('shelly', 'Shelldon', 1, 'c', '#7ed957', { eye: 'sleepy', mouth: 'smile', back: 'shell', body: 'wide', say: 'Brings his house everywhere' }),
  S_('octo', 'Octavia', 1, 'r', '#c77dff', { eye: 'lash', mouth: 'smile', feet: 'tent', body: 'tall', pat: 'spots', say: 'High eights!' }),
  S_('puff', 'Puffles', 1, 'r', '#ffe066', { pat: 'spiky', body: 'round', tail: 'fish', say: 'Do not startle' }),
  S_('mega', 'Megachomp', 1, 'l', '#3f6fd8', { es: .25, top: 'none', tail: 'none', mouth: 'teeth', body: 'shark', glow: '#8be9ff', say: 'Eats homework (his own)' }),
  // Candy
  S_('gum', 'Gumdrop', 2, 'c', '#ff6fae', { mouth: 'grin', body: 'drop', pat: 'spots', say: 'Slightly sticky' }),
  S_('mint', 'Minty', 2, 'c', '#7ff0c8', { eye: 'happy', mouth: 'smile', ears: 'bear', pat: 'stripes', patCol: '#ffffff', say: 'Cool, very cool' }),
  S_('choco', 'Choco', 2, 'c', '#9a5b3a', { mouth: 'buck', ears: 'bear', body: 'chunk', pat: 'spots', patCol: '#ffd9a8', say: 'Melts when hugged' }),
  S_('cup', 'Cuppy', 2, 'r', '#ffc7e3', { eye: 'lash', mouth: 'smile', top: 'cherry', body: 'drop', back: 'wings', say: 'Every day is a birthday' }),
  S_('jelly', 'Jellybop', 2, 'r', '#8bd13f', { mouth: 'grin', eyes: 1, body: 'tall', top: 'antenna', say: 'Wobbles on purpose' }),
  S_('uni', 'Sprinklecorn', 2, 'l', '#ffffff', { eye: 'lash', mouth: 'smile', feet: 'none', body: 'neck', top: 'horn', ears: 'none', tail: 'rainbow', back: 'wings', glow: '#ff9de6', say: 'Sneezes glitter' }),
  // Volcano
  S_('ember', 'Ember', 3, 'c', '#ff7043', { mouth: 'fang', top: 'flame', say: 'Good at toast' }),
  S_('rocky', 'Pebble', 3, 'c', '#9b8f9e', { eye: 'sleepy', mouth: 'smile', pat: 'rocks', body: 'chunk', say: 'Rock solid friend' }),
  S_('ash', 'Ashley', 3, 'c', '#5b5470', { mouth: 'fang', ears: 'bat', back: 'wings', patCol: '#ff8a50', say: 'Afraid of the light' }),
  S_('rex', 'Rexo', 3, 'r', '#3fbf6e', { back: 'spikes', tail: 'dino', mouth: 'teeth', body: 'tall', say: 'Tiny arms, big dreams' }),
  S_('tri', 'Tricky', 3, 'r', '#40b8c8', { mouth: 'grin', top: 'tri', tail: 'dino', body: 'chunk', say: 'Three horns, zero worries' }),
  S_('drake', 'Blazewing', 3, 'l', '#e6313f', { es: .25, body: 'neck', back: 'none', top: 'horns2', tail: 'dino', mouth: 'fang', glow: '#ffae3d', say: 'Lights all the candles' }),
  // Ice
  S_('snow', 'Flurry', 4, 'c', '#eaf6ff', { eye: 'happy', mouth: 'smile', body: 'round', ears: 'bear', tail: 'puff', say: 'Loves hot cocoa' }),
  S_('peng', 'Waddle', 4, 'c', '#3e4a7a', { body: 'egg', beak: 1, arms: 'flip', say: 'Slides everywhere' }),
  S_('ice', 'Icicle', 4, 'c', '#8fdcff', { mouth: 'buck', top: 'crystal', say: 'Chill at parties' }),
  S_('walrus', 'Tuskar', 4, 'r', '#b07a5e', { eye: 'sleepy', mouth: 'tusks', mouth: 'tusks', body: 'wide', tail: 'fish', say: 'Champion snorer' }),
  S_('fox', 'Frostfox', 4, 'r', '#7fb2ff', { eye: 'lash', mouth: 'fang', ears: 'cat', tail: 'bushy', pat: 'spots', patCol: '#ffffff', say: 'Fast as a blizzard' }),
  S_('yeti', 'Avalanche', 4, 'l', '#bfe9ff', { feet: 'tentx', body: 'giant', top: 'horns2', ears: 'none', back: 'none', mouth: 'grin', glow: '#dff7ff', say: 'Gentle. Enormous. Fluffy.' }),
  // Space
  S_('zork', 'Zork', 5, 'c', '#8ce04a', { mouth: 'grin', eyes: 3, top: 'antenna', say: 'Comes in peace and pieces' }),
  S_('robo', 'Beep', 5, 'c', '#a9b8d0', { mouth: 'smile', body: 'cube', top: 'bulb', arms: 'robo', say: 'Beep means I like you' }),
  S_('moon', 'Mooncalf', 5, 'c', '#d8d4ea', { eye: 'sleepy', mouth: 'smile', pat: 'spots', patCol: '#a79fc6', top: 'horns2', say: 'Howls at itself' }),
  S_('star', 'Twinkle', 5, 'r', '#ffe95c', { eye: 'happy', mouth: 'grin', body: 'star', say: 'Make a wish!' }),
  S_('ufo', 'Saucer Sam', 5, 'r', '#ff72c6', { mouth: 'buck', eyes: 1, feet: 'ufo', top: 'antenna', say: 'Parks anywhere' }),
  S_('gal', 'Galaxion', 5, 'l', '#5b2fd0', { mouth: 'smile', es: .25, body: 'neck', pat: 'stars', back: 'none', top: 'horn', tail: 'rainbow', glow: '#b78bff', say: 'Contains a small universe' }),
  // Only in sunset adventures
  S_('hedge', 'Prickles', 0, 'r', '#c98a5a', { mouth: 'smile', body: 'round', pat: 'spiky', patCol: '#6b4326', ears: 'bear', say: 'Hugs very gently' }),
  S_('squid', 'Inky', 1, 'r', '#ff7fb0', { eye: 'happy', mouth: 'grin', feet: 'tent', body: 'drop', top: 'fin', pat: 'stripes', patCol: '#ffd0e0', say: 'Writes his own name' }),
  S_('bun', 'Cinnabun', 2, 'r', '#e8a860', { eye: 'lash', mouth: 'smile', ears: 'bunny', body: 'wide', pat: 'stripes', patCol: '#fff0d8', tail: 'puff', say: 'Fresh from the oven' }),
  S_('bat', 'Cinderella', 3, 'r', '#ff9a2e', { eye: 'lash', mouth: 'fang', ears: 'bat', back: 'dragon', top: 'flame', patCol: '#ffe07a', body: 'egg', say: 'Home before midnight. Never.' }),
  S_('lion', 'Frostmane', 4, 'r', '#ffb46b', { mouth: 'fang', ears: 'mane', tail: 'long', say: 'King of the snowball fight' }),
  S_('dog', 'Rover', 5, 'r', '#f2f4ff', { mouth: 'grin', body: 'cube', tail: 'rainbow', say: 'Fetches moons' }),
  // Only by moonlight
  S_('owl', 'Professor Hoot', 0, 'r', '#7a62b8', { body: 'egg', beak: 1, arms: 'flip', es: .36, say: 'Asks who, knows why' }),
  S_('angler', 'Lantern', 1, 'r', '#274f8f', { top: 'bulb', mouth: 'teeth', body: 'round', tail: 'fish', es: .36, pat: 'stripes', patCol: '#3fd0d8', say: 'Never needs a night light' }),
  S_('mallow', 'Marshmallow', 2, 'r', '#fff2fa', { eye: 'sleepy', mouth: 'smile', body: 'cube', ears: 'bear', top: 'cherry', say: 'Soft landing guaranteed' }),
  S_('geo', 'Geode', 3, 'r', '#7d5fd8', { mouth: 'grin', body: 'chunk', pat: 'rocks', back: 'crystals', top: 'crystal', say: 'Boring outside, sparkly inside' }),
  S_('mammoth', 'Woolly', 4, 'r', '#8a5a3c', { eye: 'happy', mouth: 'tusks', body: 'giant', tail: 'puff', say: 'Has been cold since forever' }),
  S_('comet', 'Zoomer', 5, 'r', '#33d6c8', { eyes: 1, mouth: 'grin', body: 'star', back: 'wings', tail: 'rainbow', say: 'Already gone. Hi! Bye!' }),
  // Boss buddies
  S_('b0', 'Grumpkin', 0, 'b', '#4fae4a', { body: 'giant', top: 'horns2', back: 'spikes', mouth: 'teeth', arms: 'fist', pat: 'spots', brow: 1, say: 'Not so grumpy after all' }),
  S_('b1', 'King Clawdius', 1, 'b', '#e8432f', { body: 'crab', arms: 'none', top: 'crown', mouth: 'teeth', brow: 1, say: 'The beach is his castle' }),
  S_('b2', 'Sour Baron', 2, 'b', '#9be02e', { body: 'tier', top: 'crown', mouth: 'teeth', arms: 'fist', pat: 'spots', patCol: '#ff6fae', brow: 1, say: 'Sweet on the inside' }),
  S_('b3', 'Magmaw', 3, 'b', '#4a3550', { body: 'giant', pat: 'lava', top: 'none', mouth: 'teeth', arms: 'fist', tail: 'dino', brow: 1, say: 'Hot-headed, warm-hearted' }),
  S_('b4', 'Blizzardon', 4, 'b', '#4f8df0', { mouth: 'tusks', body: 'giant', ears: 'none', back: 'none', top: 'horns2', mouth: 'tusks', arms: 'none', brow: 1, say: 'Just wanted a snowball fight' }),
  S_('b5', 'Null the Void', 5, 'b', '#32215e', { feet: 'none', body: 'ghost', eyes: 3, pat: 'stars', top: 'crown', mouth: 'teeth', arms: 'none', back: 'none', brow: 1, say: 'Zero hard feelings' }),
];
const SP = Object.fromEntries(SPECIES.map(s => [s.id, s]));

// ---- extra anatomy for the creatures worth chasing: legendaries and bosses ----
// HEAD: [forward shift, hat height shift, face scale, face lift] for bodies whose face is not on the tummy
const HEAD = { sunny: [.12, .12, 1.05, .12], mega: [.42, -.05, 1.05, 0], drake: [.5, .92, .82, .86], yeti: [.12, .06, 1, .16], gal: [.45, .85, .82, .8], b2: [.0, .62, .86, .5], uni: [.34, .5, .84, .46] };
const SILHOUETTE = {
  mammoth(k, { col, dk, cy, L, W, H }) { for (let i = 0; i < 7; i++) k.add(ball(12), [dk, col], { p: [0, cy + .02 - i * .085, L * .5 + .06 + Math.sin(i * .55) * .13], s: .27 - i * .016 }); for (const s of [-1, 1]) { k.add(ball(14), [dk, col], { p: [s * (W * .5 + .1), cy + .2, -.02], r: [0, s * -.35, s * .15], s: [.46, .58, .13] }); k.add(ball(12), '#e8b89a', { p: [s * (W * .5 + .11), cy + .19, .045], r: [0, s * -.35, s * .15], s: [.3, .4, .08] }); } for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; k.add(cone(7), ['#5e3a24', '#a87650'], { p: [Math.cos(a) * .17, cy + H * .5 + .06, Math.sin(a) * .15], r: [Math.sin(a) * .7, 0, -Math.cos(a) * .7], s: [.2, .36, .2] }); } },
  owl(k, { col, dk, lt, cy, L, W, H }) { for (const s of [-1, 1]) { k.add(ball(18), '#efe6ff', { p: [s * W * .2, cy + H * .13, L * .36], s: [.5, .54, .22] }); for (let i = 0; i < 3; i++) k.add(cone(6), [dk, col], { p: [s * (W * .27 + i * .05), cy + H * .5 + .05 - i * .05, .04], r: [.1, 0, -s * (.45 + i * .3)], s: [.15, .42 - i * .07, .11] }); for (let i = 0; i < 3; i++) k.add(ball(10), i % 2 ? col : dk, { p: [s * (W * .5 + .05), cy - .02 - i * .13, -.02], r: [0, 0, s * (.35 + i * .12)], s: [.13, .4, .34] }); } for (let r = 0; r < 3; r++) for (let i = -1; i <= 1; i++) k.add(ball(8), lt, { p: [(i + (r % 2) * .5 - .25) * .2, cy - .16 - r * .11, L * .48 - r * .015], r: [.2, 0, 0], s: [.15, .09, .05] }); },
  dog(k, { cy, W, H, L }) { for (const s of [-1, 1]) k.add(ball(14), ['#4f79c8', '#8fb4ff'], { p: [s * (W * .47 + .04), cy + H * .3, .04], r: [0, 0, s * .28], s: [.2, .56, .34] }); k.add(ball(12), '#2b1f4a', { p: [0, cy + .03, L * .5 + .06], s: [.17, .13, .13] }); k.add(torus(.36, .05), '#ff4f6b', { p: [0, cy - H * .4, 0], r: [Math.PI / 2, 0, 0], s: [1.25, 1.25, 1] }); k.add(ball(10), '#ffd23d', { p: [0, cy - H * .46, L * .5 + .02], s: .16 }); },
  sunny(k, { col, dk, cy, L, D }) { k.add(ball(D), ['#fff0c0', '#ffe2a0'], { p: [0, cy - .04, L * .46], s: [.62, .42, .3] }); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; k.add(cone(7), ['#ff5a1f', '#ffd84a'], { p: [Math.sin(a) * .78, cy + .12 + Math.cos(a) * .74, -.02], r: [0, 0, -a], s: [.32, .55, .3] }); } for (const s of [-1, 1]) k.add(ball(12), [dk, col], { p: [s * .48, .26, .18], s: [.44, .5, .56] }); },
  mega(k, { col, dk, lt, cy, L, W, D }) { k.add(cone(20), [col, lt], { p: [0, cy + .06, L * .5], r: [Math.PI / 2, 0, 0], s: [W * .8, .7, .7] }); for (const s of [-1, 1]) { k.add(cone(4), [col, dk], { p: [s * .72, cy - .15, .05], r: [0, 0, -s * 1.9], s: [.5, .7, .14] }); k.add(cone(4), [dk, col], { p: [0, cy + s * .34, -L * .62], r: [s > 0 ? -.8 : Math.PI + .8, 0, 0], s: [.12, .8, .44] }); for (let i = 0; i < 3; i++) k.add(box(), dk, { p: [s * (W / 2 - .02), cy + .02, .28 - i * .13], r: [0, 0, s * .2], s: [.04, .24, .04] }); } k.add(cone(4), [col, dk], { p: [0, cy + .68, -.12], r: [-.5, 0, 0], s: [.16, .85, .7] }); },
  drake(k, o) { neck(k, o, 5, .5, .86); for (const s of [-1, 1]) wing(k, s, o, 1.55, '#ffae3d'); },
  gal(k, o) { neck(k, o, 5, .45, .8); for (const s of [-1, 1]) wing(k, s, o, 1.6, '#7dfff0'); },
  uni(k, o) { neck(k, o, 4, .34, .46); ['#ff9de6', '#b99bff', '#8fdcff', '#9ff0b8', '#ffe07a'].forEach((c, i) => k.add(ball(10), c, { p: [0, o.cy + .78 - i * .2, .02 - i * .1], s: [.3, .34, .34] })); for (const s of [-1, 1]) for (const z of [-.28, .3]) k.add(cyl(.4, .5, 10), ['#ffd1ee', '#ffffff'], { p: [s * .26, .2, z], s: [.26, .44, .26] }); },
  yeti(k, { col, cy, W }) { const c = [shade(col, -.1), '#ffffff']; for (let i = 0; i < 26; i++) { const a = i * 2.4, y = cy - .5 + (i / 26) * 1.05, r = W * .5 * Math.sqrt(Math.max(.1, 1 - ((y - cy) / .64) ** 2)); if (Math.cos(a) > .55) continue; k.add(cone(6), c, { p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [Math.cos(a) * 2.5, 0, -Math.sin(a) * 2.5], s: [.36, .46, .36] }); } for (const s of [-1, 1]) { k.add(caps(.22, .55), c, { p: [s * .86, cy - .1, .12], r: [.1, 0, s * .42] }); k.add(ball(14), ['#8fc4ee', '#e6f6ff'], { p: [s * 1.06, cy - .46, .24], s: [.56, .5, .56] }); } },
  b0(k, { col, dk, cy, W }) { for (const s of [-1, 1]) { k.add(ball(14), [dk, col], { p: [s * W * .52, cy + .36, -.05], s: [.52, .46, .52] }); k.add(cone(8), ['#ffcf5a', '#fff2b0'], { p: [s * W * .58, cy + .68, -.05], r: [0, 0, -s * .5], s: [.2, .36, .2] }); } k.add(ball(12), ['#2f8a3a', '#a4ec6a'], { p: [0, cy + .7, -.18], s: [.9, .22, .6] }); },
  b1(k, { col, dk, lt, cy, W }) { for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) k.add(caps(.07, .36), dk, { p: [s * (W * .52 + .1), .3 + i * .05, .3 - i * .32], r: [0, 0, s * 1.05] }); k.add(caps(.13, .5), dk, { p: [s * (W / 2 + .22), cy + .14, .26], r: [0, 0, -s * .95] }); k.add(ball(16), [col, lt], { p: [s * (W / 2 + .5), cy + .42, .32], s: [.66, .76, .46] }); k.add(cone(9), ['#ffb09c', '#fff0e0'], { p: [s * (W / 2 + .32), cy + .92, .34], r: [0, 0, s * .25], s: [.28, .5, .28] }); k.add(cone(9), ['#ffb09c', '#fff0e0'], { p: [s * (W / 2 + .7), cy + .9, .34], r: [0, 0, -s * .3], s: [.28, .5, .28] }); } },
  b2(k, { cy, D }) { k.add(ball(D), ['#c8f05a', '#8fd11f'], { p: [0, cy + .62, 0], s: [.98, .84, .92] }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; k.add(ball(8), i % 2 ? '#ffffff' : '#ff6fae', { p: [Math.sin(a) * .56, cy + .27, Math.cos(a) * .52], s: .22 }); } for (let i = 0; i < 9; i++) k.add(torus(.1 + i * .012, .035, 2), '#ff4f8b', { p: [Math.sin(i * .7) * .02, cy + .1, -.62], r: [0, 0, i] }); },
  b3(k, { cy, W }) { for (const [x, z, h] of [[0, -.1, .7], [-.42, -.16, .5], [.42, -.16, .5]]) { k.add(new THREE.CylinderGeometry(.16, .34, h, 9), ['#33203c', '#6a4256'], { p: [x, cy + .5 + h * .3, z] }); k.add(ball(10), '#ff8a1f', { p: [x, cy + .5 + h * .78, z], s: [.32, .14, .32] }); } for (const s of [-1, 1]) k.add(lumpy(.42, .16, 1), ['#33203c', '#7a4a5c'], { p: [s * W * .6, cy + .2, 0] }); },
  b4(k, { cy, W, col }) { for (const s of [-1, 1]) { k.add(new THREE.ConeGeometry(.5, 1, 5), ['#5fb4ff', '#ffffff'], { p: [s * W * .55, cy + .62, -.1], r: [0, 0, -s * .55], s: [.36, .95, .36] }); k.add(caps(.2, .4), [shade(col, -.15), '#ffffff'], { p: [s * .84, cy - .05, .12], r: [0, 0, s * .5] }); } for (const x of [-.24, 0, .24]) k.add(cone(8), ['#ffffff', '#d6efff'], { p: [x, cy - .42, .5], r: [Math.PI + .1, 0, 0], s: [.26, .5 - Math.abs(x) * .7, .22] }); },
  b5(k, { cy }) { k.add(new THREE.TorusGeometry(1.02, .085, 10, 48), ['#7dfff0', '#ff72c6'], { p: [0, cy - .36, 0], r: [1.35, .16, 0] }); for (let i = 0; i < 5; i++) k.add(ball(12), ['#1c1140', '#4a2f8e'], { p: [Math.sin(i * 1.1) * .1, cy - .5 - i * .1, -.05 - i * .06], s: .72 - i * .13 }); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; k.add(new THREE.OctahedronGeometry(.1), i % 2 ? '#ffe95c' : '#7dfff0', { p: [Math.cos(a) * 1.05, cy - .36 + Math.sin(a) * .2, Math.sin(a) * .98] }); } },
};
function neck(k, { col, lt, belly, cy, D }, n, fwd, up) { for (let i = 0; i <= n; i++) { const t = i / n; k.add(ball(14), col, { p: [0, cy + .1 + up * t * .92, .16 + fwd * t * t * .8], s: .62 - t * .1 }); if (i) k.add(ball(10), belly, { p: [0, cy + .06 + up * t * .9, .26 + fwd * t * t * .85], s: [.36, .4, .42] }); } k.add(ball(D), [shade(col, -.06), shade(col, .12)], { p: [0, cy + up, fwd], s: [.86, .8, .86] }); k.add(ball(D), belly, { p: [0, cy + up - .14, fwd + .2], s: [.6, .42, .56] }); }
function wing(k, s, { cy, L, col }, z, tip) { const q = [[0, 0], [.42, .62], [1.12, .86], [.98, .42], [1.12, .06], [.72, .1], [.52, -.24]], P = [], I = []; for (const d of [.035, -.035]) for (const [x, y] of q) P.push(x * s, y, d); for (let i = 1; i < q.length - 1; i++) I.push(0, i, i + 1, 0, i + 1, i, 7, 7 + i, 8 + i, 7, 8 + i, 7 + i); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const h = g.toNonIndexed(); h.computeVertexNormals(); k.add(h, [shade(col, -.25), tip], { p: [s * .24, cy + .08, -L * .3], r: [0, s * .35, 0], s: z * .72 }); k.add(caps(.05, .8 * z * .6), shade(col, -.3), { p: [s * .5, cy + .42, -L * .36], r: [0, 0, -s * .62] }); }

// ---- hats: worn by whoever leads. g(k, y, z) sets one on a head whose top is at y ----
const HATS = {
  // six that can't be bought: one star chest in each world
  pot: { name: 'Flower pot', w: 0, g(k, y, z) { k.add(cyl(.5, .38, 14), ['#c9603a', '#e8895c'], { p: [0, y + .14, z], s: [.62, .32, .62] }); k.add(cyl(.5, .5, 14), '#e8895c', { p: [0, y + .32, z], s: [.72, .1, .72] }); k.add(caps(.03, .24), '#3f9e3c', { p: [0, y + .5, z] }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.add(ball(8), '#ff8fc0', { p: [Math.cos(a) * .15, y + .74 + Math.sin(a) * .15, z], s: [.18, .18, .09] }); } k.add(ball(8), '#ffd23d', { p: [0, y + .74, z + .03], s: .15 }); } },
  snorkel: { name: 'Snorkel', w: 1, g(k, y, z) { k.add(torus(.3, .06), '#ff8a2e', { p: [0, y, z + .16], r: [.5, 0, 0], s: [1.25, .75, 1] }); k.add(ball(12), ['#7fe3ff', '#d6fbff'], { p: [0, y, z + .17], r: [.5, 0, 0], s: [.66, .36, .12] }); k.add(caps(.06, .6), ['#ff4f6b', '#ffd23d'], { p: [.42, y + .22, z] }); k.add(ball(8), '#ffd23d', { p: [.42, y + .6, z], s: .18 }); } },
  cupcake: { name: 'Cupcake', w: 2, g(k, y, z) { k.add(cyl(.5, .36, 14), ['#ff9ac8', '#ffd0e6'], { p: [0, y + .12, z], s: [.7, .3, .7], paint: (x, q, w) => Math.floor((Math.atan2(w, x) + Math.PI) / TAU * 14) % 2 ? '#ffffff' : null }); for (const [h, r] of [[.32, .74], [.46, .54], [.58, .32]]) k.add(ball(14), ['#a86a42', '#d99a6c'], { p: [0, y + h, z], s: [r, .24, r] }); for (let i = 0; i < 9; i++) k.add(caps(.015, .05), ['#4fc3f7', '#ffe95c', '#ffffff'][i % 3], { p: [Math.cos(i * 2.4) * .26, y + .4 + (i % 3) * .06, z + Math.sin(i * 2.4) * .26], r: [i, i, 0] }); k.add(ball(10), '#ff2f4f', { p: [0, y + .74, z], s: .2 }); } },
  dino: { name: 'Dino spikes', w: 3, g(k, y, z) { for (let i = 0; i < 5; i++) { const a = .9 - i * .5; k.add(cone(5), ['#ff7a2e', '#ffe066'], { p: [0, y + .02 + Math.cos(a) * .24, z + Math.sin(a) * .5], r: [a, 0, 0], s: [.14, .44 - Math.abs(i - 2) * .06, .3] }); } k.add(torus(.4, .05), '#3fbf6e', { p: [0, y - .04, z], r: [Math.PI / 2, 0, 0] }); } },
  bobble: { name: 'Bobble hat', w: 4, g(k, y, z) { k.add(new THREE.SphereGeometry(.5, 18, 9, 0, TAU, 0, Math.PI / 2), '#3f6fd8', { p: [0, y - .04, z], s: [.82, .86, .82], paint: (x, q) => Math.floor(q * 14) % 2 ? '#ffffff' : null }); k.add(torus(.4, .08), ['#ff4f6b', '#ff8fa3'], { p: [0, y - .02, z], r: [Math.PI / 2, 0, 0] }); k.add(ball(10), '#ffffff', { p: [0, y + .48, z], s: .3 }); } },
  planet: { name: 'Tiny planet', w: 5, g(k, y, z) { k.add(caps(.02, .3), '#d5dbe8', { p: [0, y + .1, z] }); k.add(ball(16), ['#ff72c6', '#ffd23d'], { p: [0, y + .5, z], s: .46, paint: (x, q) => Math.floor((q + .5) * 7) % 2 ? '#8a63ff' : null }); k.add(torus(.36, .035), '#5df2e0', { p: [0, y + .5, z], r: [Math.PI / 2 - .35, .2, 0] }); } },
  party: { name: 'Party hat', cost: 80, g(k, y, z) { k.add(cone(18), ['#ff4f8b', '#ffd23d'], { p: [0, y + .3, z], s: [.5, .7, .5], paint: (x, q) => Math.floor((q + .5) * 6) % 2 ? '#4fc3f7' : null }); k.add(ball(10), '#ffffff', { p: [0, y + .68, z], s: .18 }); } },
  cap: { name: 'Racing cap', cost: 120, g(k, y, z) { k.add(new THREE.SphereGeometry(.5, 18, 9, 0, TAU, 0, Math.PI / 2), ['#e0355a', '#ff5d73'], { p: [0, y - .08, z], s: [.8, .62, .8] }); k.add(cyl(.5, .5, 18), '#b3203f', { p: [0, y - .06, z + .34], s: [.66, .05, .66] }); k.add(ball(8), '#ffffff', { p: [0, y + .23, z], s: .12 }); } },
  chef: { name: 'Chef hat', cost: 160, g(k, y, z) { k.add(cyl(.5, .5, 18), '#ffffff', { p: [0, y + .1, z], s: [.56, .3, .56] }); for (const [a, b] of [[-.16, 0], [.16, 0], [0, .16], [0, -.16], [0, 0]]) k.add(ball(12), ['#e8e4f5', '#ffffff'], { p: [a, y + .36, z + b], s: .42 }); } },
  flower: { name: 'Flower crown', cost: 200, g(k, y, z) { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, c = ['#ff6fa8', '#ffd23d', '#ffffff', '#b99bff'][i % 4]; for (let j = 0; j < 5; j++) { const b = j / 5 * TAU; k.add(ball(6), c, { p: [Math.sin(a) * .36 + Math.cos(b) * .06, y + .02 + Math.sin(b) * .06, z + Math.cos(a) * .36], s: .1 }); } k.add(ball(6), '#ffb31a', { p: [Math.sin(a) * .39, y + .02, z + Math.cos(a) * .39], s: .08 }); } } },
  cowboy: { name: 'Cowboy hat', cost: 260, g(k, y, z) { k.add(cyl(.5, .5, 22), ['#8a5230', '#b87542'], { p: [0, y + .02, z], s: [1.15, .07, .95] }); k.add(ball(16), ['#a8683a', '#c98a52'], { p: [0, y + .18, z], s: [.62, .56, .6] }); k.add(torus(.29, .04), '#ffd23d', { p: [0, y + .1, z], r: [Math.PI / 2, 0, 0] }); } },
  pirate: { name: 'Pirate hat', cost: 320, g(k, y, z) { k.add(ball(18), ['#1f1838', '#3a2f66'], { p: [0, y + .14, z], s: [1.1, .56, .5] }); k.add(ball(10), '#ffffff', { p: [0, y + .18, z + .23], s: [.2, .2, .1] }); for (const s of [-1, 1]) k.add(caps(.02, .2), '#ffffff', { p: [0, y + .07, z + .26], r: [0, 0, s * 1.1] }); k.add(caps(.03, .9), '#ffd23d', { p: [0, y + .02, z + .22], r: [0, 0, Math.PI / 2] }); } },
  wizard: { name: 'Wizard hat', cost: 400, g(k, y, z) { k.add(cyl(.5, .5, 22), '#3b2a9a', { p: [0, y + .02, z], s: [1.05, .06, 1.05] }); k.add(cone(18), ['#3b2a9a', '#7a56ff'], { p: [0, y + .48, z], r: [-.1, 0, .08], s: [.68, 1, .68] }); for (const [a, q] of [[0, .25], [1.6, .4], [-1.4, .3], [.5, .6]]) k.add(new THREE.OctahedronGeometry(.055), '#ffe95c', { p: [Math.sin(a) * (.34 - q * .3), y + q, z + Math.cos(a) * (.34 - q * .3)] }); } },
  viking: { name: 'Viking helmet', cost: 480, g(k, y, z) { k.add(new THREE.SphereGeometry(.5, 18, 9, 0, TAU, 0, Math.PI / 2), ['#8d97ad', '#d5dbe8'], { p: [0, y - .08, z], s: [.84, .72, .84] }); k.add(torus(.42, .05), '#ffb31a', { p: [0, y - .05, z], r: [Math.PI / 2, 0, 0] }); for (const s of [-1, 1]) { k.add(caps(.08, .14), ['#fff3d0', '#fff3d0'], { p: [s * .46, y + .12, z], r: [0, 0, -s * 1.1] }); k.add(cone(10), ['#fff3d0', '#ffffff'], { p: [s * .6, y + .36, z], r: [0, 0, -s * .1], s: [.17, .4, .17] }); } } },
  propel: { name: 'Propeller hat', cost: 560, g(k, y, z) { k.add(new THREE.SphereGeometry(.5, 20, 9, 0, TAU, 0, Math.PI / 2), '#ff4f6b', { p: [0, y - .08, z], s: [.78, .56, .78], paint: (x, q, w) => ['#ff4f6b', '#ffd23d', '#4fc3f7', '#5fd66a'][Math.floor((Math.atan2(w, x) + Math.PI) / TAU * 8) % 4] }); k.add(cyl(.5, .5, 8), '#6e7d99', { p: [0, y + .27, z], s: [.05, .2, .05] }); for (const s of [-1, 1]) k.add(ball(10), s > 0 ? '#ffd23d' : '#4fc3f7', { p: [s * .22, y + .38, z], r: [.4 * s, 0, 0], s: [.42, .05, .16] }); } },
  astro: { name: 'Space helmet', cost: 700, g(k, y, z) { k.add(torus(.5, .09), ['#d5dbe8', '#ffffff'], { p: [0, y - .1, z], r: [Math.PI / 2, 0, 0] }); k.add(new THREE.SphereGeometry(.5, 18, 9, 0, TAU, 0, Math.PI / 2), ['#ffffff', '#dfe8ff'], { p: [0, y - .1, z], s: [.95, .85, .95] }); k.add(box(), '#ff4f6b', { p: [0, y + .2, z], s: [.16, .3, .84] }); k.add(caps(.02, .3), '#6e7d99', { p: [.32, y + .4, z] }); k.add(ball(8), '#ff4f6b', { p: [.32, y + .6, z], s: .13 }); } },
  halo: { name: 'Golden halo', cost: 900, g(k, y, z) { k.add(new THREE.TorusGeometry(.4, .06, 10, 32), ['#ffb300', '#fff3a0'], { p: [0, y + .42, z], r: [Math.PI / 2 - .15, 0, 0] }); } },
  crown: { name: 'Royal crown', cost: 1500, g(k, y, z) { k.add(cyl(.5, .44, 18), ['#ffb300', '#ffe066'], { p: [0, y + .1, z], s: [.68, .24, .68] }); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; k.add(cone(6), ['#ffc93d', '#fff0a0'], { p: [Math.sin(a) * .3, y + .33, z + Math.cos(a) * .3], s: [.17, .3, .17] }); k.add(ball(8), ['#ff3f6c', '#3fb8ff', '#5fd66a'][i % 3], { p: [Math.sin(a) * .33, y + .12, z + Math.cos(a) * .33], s: .12 }); } } },
};
const shinyOf = {};   // golden-hour versions: a new coat for every species
const shinySpec = id => shinyOf[id] ??= (() => { const s = SP[id], c = new THREE.Color(s.col), h = {}; c.getHSL(h); c.setHSL((h.h + .42 + (s.w * .05)) % 1, Math.max(.65, h.s), Math.min(.72, Math.max(.5, h.l))); return { ...s, col: '#' + c.getHexString(), shiny: true }; })();
const topY = {};      // where a hat sits on each species
function sculpt(sp, { hi = false, blink = false, lvl = 1, happy = false, hat = null } = {}) {
  if (sp.brow && happy) sp = { ...sp, brow: 0, happy: 1, mouth: 'joy' };
  LOD = hi ? 1 : .62;
  const k = new Sculpt(), D = hi ? 36 : 14, col = sp.col, dk = shade(col, -.32), lt = shade(col, .38), belly = shade(col, .62);
  const dims = { blob: [1, 1, .95], egg: [.92, 1.12, .9], tall: [.8, 1.25, .8], wide: [1.24, .84, 1], chunk: [1.12, 1.08, 1.02], round: [1.08, 1.05, 1.05], drop: [1.08, 1.05, 1.02], cube: [.9, .95, .85], star: [.8, .85, .6], giant: [1.3, 1.22, 1.1], neck: [1, .82, 1.15], shark: [.98, .98, 1.5], ghost: [1.05, 1.15, 1], crab: [1.6, .78, 1.05], tier: [1.25, .8, 1.15] }[sp.body ?? 'blob'];
  const [W, H, L] = dims, cy = .14 + H / 2;
  const at = (yaw, pit, out = 0) => { const a = Math.cos(pit); return [Math.sin(yaw) * a * (W / 2 + out), cy + Math.sin(pit) * (H / 2 + out), Math.cos(yaw) * a * (L / 2 + out)]; };
  const pc = sp.patCol ?? dk;
  const paint = {
    stripes: (x, y) => Math.sin(y * 21 + 1) > .25 ? pc : null,
    stars: (x, y, z) => Math.sin(x * 23 + 2) * Math.sin(y * 19 + 1) * Math.sin(z * 21) > .42 ? '#ffe9a8' : y > .1 ? '#8a4dff' : null,
    lava: (x, y, z) => Math.abs(Math.sin(x * 9 + y * 5) + Math.cos(z * 8 - y * 6)) < .28 ? '#ff7a1f' : null,
  }[sp.pat];
  // body
  if (sp.body === 'cube') { const g = new THREE.BoxGeometry(1, 1, 1, 6, 6, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i), s = v.clone().normalize().multiplyScalar(.62); v.lerp(s, .35); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); k.add(g, [dk, lt], { p: [0, cy, 0], s: [W, H, L] }); }
  else if (sp.body === 'drop') { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * Math.PI; pts.push(new THREE.Vector2(Math.sin(a) * .5 * (1 - .35 * t * t) + 1e-4, -.5 * Math.cos(a) + (t > .8 ? (t - .8) * .7 : 0))); } k.add(new THREE.LatheGeometry(pts, D + 4), [col, lt], { p: [0, cy, 0], s: [W, H, L] }); }
  else k.add(new THREE.SphereGeometry(.5, paint ? 32 : D, paint ? 24 : Math.round(D * .75)), [shade(col, -.12), shade(col, .1)], { p: [0, cy, 0], s: [W, H, L], paint });
  if (sp.body === 'star') for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + Math.PI / 2; k.add(cone(10), [col, lt], { p: [Math.cos(a) * .5, cy + Math.sin(a) * .5, 0], r: [0, 0, a - Math.PI / 2], s: [.5, .55, .42] }); }
  // tummy
  if ((!['cube', 'star'].includes(sp.body) || sp.id === 'dog') && sp.pat !== 'lava') k.add(ball(D), sp.id === 'peng' ? '#ffffff' : belly, { p: [0, cy - H * .14, L * .17], s: [W * .72, H * .62, L * .72] });
  SILHOUETTE[sp.id]?.(k, { W, H, L, cy, col, dk, lt, belly, D, hi });
  if (sp.id === 'robo') k.add(box(), '#5df2c0', { p: [0, cy - .2, L / 2 + .01], s: [.4, .16, .06] });
  // pattern bumps
  if (sp.pat === 'spots') for (const [y, p, s] of [[2.2, .5, .2], [-2.3, .2, .24], [3.0, .1, .26], [2.6, -.35, .17], [-2.8, .75, .18], [1.6, .15, .16], [-1.55, .55, .15]]) k.add(ball(8), pc, { p: at(y, p, -.035), s: [s, s, s] });
  if (sp.pat === 'spiky') for (let i = 0; i < 26; i++) { const y = i * 2.4, p = -.6 + (i / 26) * 2; const v = at(y, p, .03), n = V3(v[0], v[1] - cy, v[2]).normalize(); if (Math.abs(Math.atan2(v[0], v[2])) < .75 && p < .7) continue; const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), n)); k.add(cone(6), '#ff9f45', { p: v, r: [e.x, e.y, e.z], s: [.1, .2, .1] }); }
  if (sp.pat === 'rocks') for (const [y, p, s] of [[2.4, .6, .3], [-2.4, .5, .34], [3.14, -.1, .36], [1.7, .8, .24], [-1.5, -.1, .24]]) k.add(lumpy(.5, .15, 0), shade(col, -.2), { p: at(y, p, -.05), r: [y, p, 0], s });
  // feet
  if (sp.feet === 'none') { } else if (sp.feet === 'tent') for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .5; k.add(ball(10), [dk, col], { p: [Math.sin(a) * .38, .12, Math.cos(a) * .36], s: [.26, .24, .3] }); }
  else if (sp.feet === 'ufo') { k.add(ball(D + 6), ['#7f8cc0', '#d9e2ff'], { p: [0, .3, 0], s: [1.6, .34, 1.6] }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; k.add(ball(6), i % 2 ? '#ffe14d' : '#5df2c0', { p: [Math.sin(a) * .76, .3, Math.cos(a) * .76], s: .13 }); } }
  else for (const s of [-1, 1]) k.add(ball(10), sp.id === 'peng' ? '#ffa52e' : dk, { p: [s * W * .25, .1, .1], s: [.3, .2, .4] });
  // arms
  if (sp.arms === 'claws') for (const s of [-1, 1]) { k.add(caps(.07, .2), dk, { p: [s * (W / 2 + .06), cy, .16], r: [0, 0, -s * 1] }); k.add(ball(12), col, { p: [s * (W / 2 + .2), cy + .2, .24], s: [.34, .4, .26] }); k.add(cone(8), lt, { p: [s * (W / 2 + .11), cy + .46, .26], s: [.16, .28, .16], r: [0, 0, s * .3] }); k.add(cone(8), lt, { p: [s * (W / 2 + .3), cy + .44, .26], s: [.16, .28, .16], r: [0, 0, -s * .35] }); }
  else if (sp.arms === 'flip') for (const s of [-1, 1]) k.add(ball(10), dk, { p: [s * W * .5, cy - .02, .02], r: [0, 0, s * .45], s: [.14, .56, .3] });
  else if (sp.arms === 'robo') for (const s of [-1, 1]) { k.add(cyl(.5, .5, 8), '#6e7d99', { p: [s * (W / 2 + .08), cy - .05, .05], r: [0, 0, s * .5], s: [.1, .4, .1] }); k.add(ball(8), '#ff5d73', { p: [s * (W / 2 + .19), cy - .24, .07], s: .2 }); }
  else if (sp.arms === 'fist') for (const s of [-1, 1]) { k.add(caps(.12, .24), dk, { p: [s * (W / 2 + .04), cy - .02, .1], r: [0, 0, s * .7] }); k.add(ball(12), col, { p: [s * (W / 2 + .2), cy - .2, .2], s: .38 }); }
  else if (sp.feet !== 'tent') for (const s of [-1, 1]) k.add(ball(8), col, { p: [s * W * .5, cy - .1, .14], r: [0, 0, s * .6], s: [.17, .34, .2] });
  // ears
  for (const s of [-1, 1]) {
    if (sp.ears === 'bunny') { k.add(caps(.11, .4), [col, lt], { p: [s * .2, cy + H * .5 + .22, -.02], r: [-.12, 0, -s * .2] }); k.add(caps(.055, .32), '#ff9fb5', { p: [s * .2, cy + H * .5 + .22, .075], r: [-.12, 0, -s * .2] }); }
    if (sp.ears === 'cat') { k.add(cone(10), [col, dk], { p: [s * W * .3, cy + H * .5 + .06, 0], r: [0, 0, -s * .38], s: [.32, .42, .2] }); k.add(cone(8), '#ff9fb5', { p: [s * W * .3, cy + H * .5 + .04, .06], r: [0, 0, -s * .38], s: [.18, .28, .14] }); }
    if (sp.ears === 'bear') { k.add(ball(12), col, { p: [s * W * .36, cy + H * .43, 0], s: [.32, .32, .2] }); k.add(ball(10), belly, { p: [s * W * .36, cy + H * .43, .06], s: [.2, .2, .14] }); }
    if (sp.ears === 'bat') k.add(cone(4), [col, pc], { p: [s * W * .36, cy + H * .5 + .12, 0], r: [0, s * .5, -s * .3], s: [.36, .6, .12] });
  }
  if (sp.ears === 'mane') for (let i = 0; i < 13; i++) { const a = -2.3 + i / 12 * 4.6; k.add(ball(8), i % 2 ? '#ffd84a' : sp.w === 4 ? '#ffffff' : '#ffab2e', { p: [Math.sin(a) * W * .54, cy + .1 + Math.cos(a) * H * .52, -.1], s: [.34, .34, .28] }); }
  // tops
  const ty = cy + H / 2 + (HEAD[sp.id]?.[1] ?? 0), hz = HEAD[sp.id]?.[0] ?? 0; topY[sp.id] = [ty, hz];
  const horn = (x, z, h, w, rz, c = ['#fff3d0', '#e8a94a']) => k.add(cone(10), c, { p: [x, ty + h * .3, z], r: [z > .2 ? .5 : 0, 0, rz], s: [w, h, w] });
  switch (sp.top) {
    case 'leaf': k.add(caps(.03, .16), '#3e8a3a', { p: [0, ty + .08, 0] }); for (const s of [-1, 1]) k.add(ball(10), ['#3fa548', '#a4ec6a'], { p: [s * .2, ty + .24, 0], r: [0, 0, s * .5], s: [.44, .1, .24] }); break;
    case 'antenna': for (const s of [-1, 1]) { k.add(caps(.025, .26), dk, { p: [s * .17, ty + .12, .04], r: [0, 0, -s * .35] }); k.add(ball(10), '#ff5d73', { p: [s * .24, ty + .3, .04], s: .16 }); } break;
    case 'stalks': for (const s of [-1, 1]) k.add(caps(.04, .16), dk, { p: [s * .2, ty + .04, .18] }); break;
    case 'antlers': for (const s of [-1, 1]) { k.add(caps(.045, .34), '#a06a3c', { p: [s * .22, ty + .16, 0], r: [0, 0, -s * .4] }); k.add(caps(.035, .16), '#a06a3c', { p: [s * .38, ty + .2, 0], r: [0, 0, -s * 1.3] }); k.add(caps(.035, .14), '#a06a3c', { p: [s * .22, ty + .34, 0], r: [0, 0, s * .3] }); } break;
    case 'fin': k.add(cone(4), [col, dk], { p: [0, ty + .08, -.1], r: [-.35, 0, 0], s: [.14, .5, .5] }); break;
    case 'cherry': k.add(ball(12), '#ff2f4f', { p: [0, ty + .3, 0], s: .28 }); k.add(caps(.015, .16), '#4c8f3a', { p: [.04, ty + .48, 0], r: [0, 0, -.4] }); break;
    case 'horn': horn(0, .16, .62, .18, 0, ['#ffe27a', '#ff9de6']); break;
    case 'horns2': for (const s of [-1, 1]) { horn(s * .28, 0, .42, .2, -s * .5); } break;
    case 'tri': horn(-.24, .12, .46, .15, .3); horn(.24, .12, .46, .15, -.3); k.add(cone(8), '#fff3d0', { p: [0, cy + .02, L / 2 + .12], r: [1.3, 0, 0], s: [.12, .24, .12] }); for (let i = 0; i < 7; i++) { const a = -1.2 + i * .4; k.add(ball(10), dk, { p: [Math.sin(a) * W * .56, cy + .12 + Math.cos(a) * H * .5, -.18], s: [.3, .3, .12] }); } break;
    case 'flame': for (const [x, h, c] of [[0, .62, '#ffd23d'], [-.15, .42, '#ff9a2e'], [.15, .42, '#ff9a2e']]) k.add(cone(8), ['#ff5722', c], { p: [x, ty + h * .28, 0], s: [.26, h, .24] }); break;
    case 'crystal': for (const [x, h, r] of [[0, .6, 0], [-.18, .42, .4], [.18, .42, -.4]]) k.add(new THREE.ConeGeometry(.5, 1, 5), ['#5fc4ff', '#ffffff'], { p: [x, ty + h * .28, 0], r: [0, 0, r], s: [.2, h, .2] }); break;
    case 'bulb': k.add(cyl(.5, .5, 8), '#6e7d99', { p: [0, ty + .06, 0], s: [.06, .2, .06] }); k.add(ball(10), '#ffe14d', { p: [0, ty + .22, 0], s: .2 }); break;
    case 'crown': k.add(cyl(.5, .42, 16), ['#ffb300', '#ffe066'], { p: [0, ty + .08, 0], s: [.6, .2, .6] }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.add(cone(6), ['#ffc93d', '#fff0a0'], { p: [Math.sin(a) * .26, ty + .27, Math.cos(a) * .26], s: [.16, .24, .16] }); k.add(ball(6), i % 2 ? '#ff3f6c' : '#3fb8ff', { p: [Math.sin(a) * .3, ty + .09, Math.cos(a) * .3], s: .1 }); } break;
  }
  // backs
  if (sp.back === 'wings') for (const s of [-1, 1]) for (const [y, z, r] of [[.12, .5, .4], [-.1, .34, 1]]) k.add(ball(12), ['#bfe6ff', '#ffffff'], { p: [s * (W * .3 + .2), cy + y + .06, -L * .5], r: [.1, s * .5, s * -r + s * 1.2], s: [.5 * (z + .5), .32, .07] });
  if (sp.back === 'dragon') for (const s of [-1, 1]) { const g = new THREE.BufferGeometry(); const q = [[0, 0], [.35, .5], [.95, .62], [.78, .28], [.88, 0], [.55, .04], [.4, -.2]]; const P = [], I = []; for (const z of [.03, -.03]) for (const [x, y] of q) P.push(x * s, y, z); for (let i = 1; i < q.length - 1; i++) { I.push(0, i, i + 1, 0, i + 1, i, 7, 7 + i, 8 + i, 7, 8 + i, 7 + i); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const h = g.toNonIndexed(); h.computeVertexNormals(); k.add(h, [shade(col, -.3), sp.glow ?? lt], { p: [s * .2, cy + .1, -L * .46], r: [0, s * .5, 0], s: 1 }); }
  if (sp.back === 'spikes') for (let i = 0; i < 5; i++) { const p = 1.35 - i * .42, v = at(Math.PI, p, .06); k.add(cone(6), ['#ffcf5a', '#fff2b0'], { p: v, r: [-(Math.PI / 2 - p), 0, 0], s: [.2, .32 - Math.abs(i - 2) * .04, .2] }); }
  if (sp.back === 'crystals') for (let i = 0; i < 5; i++) { const p = 1.2 - i * .4, v = at(Math.PI + (i % 2 ? .4 : -.4), p, .1); k.add(new THREE.ConeGeometry(.5, 1, 5), [sp.w === 5 ? '#8a4dff' : '#5fc4ff', '#ffffff'], { p: v, r: [-(Math.PI / 2 - p), 0, i % 2 ? .3 : -.3], s: [.22, .5, .22] }); }
  if (sp.back === 'shell') { k.add(ball(18), ['#7a4a2a', '#d99a5b'], { p: [0, cy + .06, -L * .26], s: [W * .98, H * 1.12, L * .85] }); for (const [y, p] of [[3.14, .2], [2.4, .5], [-2.4, .5], [2.5, -.2], [-2.5, -.2], [3.14, .95]]) k.add(ball(8), '#f3c98b', { p: [Math.sin(y) * Math.cos(p) * W * .49, cy + .06 + Math.sin(p) * H * .54, -L * .26 + Math.cos(y) * Math.cos(p) * L * .41], s: [.22, .22, .1], r: [0, y, 0] }); }
  // tails
  const bz = -L / 2;
  if (sp.tail === 'puff') k.add(ball(10), '#ffffff', { p: [0, cy - .18, bz - .06], s: .32 });
  if (sp.tail === 'long') for (let i = 0; i < 6; i++) k.add(ball(8), i % 2 ? lt : col, { p: [Math.sin(i * .5) * .12, cy - .22 + i * i * .018, bz - .04 - i * .09], s: .17 });
  if (sp.tail === 'bushy') { k.add(ball(14), col, { p: [0, cy + .05, bz - .26], r: [.9, 0, 0], s: [.36, .4, .7] }); k.add(ball(12), '#ffffff', { p: [0, cy + .28, bz - .44], s: [.27, .32, .3] }); }
  if (sp.tail === 'fish') for (const s of [-1, 1]) k.add(ball(10), [dk, lt], { p: [0, cy + s * .14, bz - .2], r: [s * .7, 0, 0], s: [.1, .4, .24] });
  if (sp.tail === 'dino') for (let i = 0; i < 6; i++) k.add(ball(10), col, { p: [0, cy - .3 + i * .012, bz + .08 - i * .11], s: .42 - i * .058 });
  if (sp.tail === 'rainbow') ['#ff5d73', '#ffb13d', '#ffe95c', '#5fd66a', '#4aa8ff', '#a06bff'].forEach((c, i) => k.add(torus(.3 + i * .035, .025, 2.4), c, { p: [0, cy - .1, bz - .08], r: [0, Math.PI / 2, 0] }));
  // face
  const face0 = k.P.length; const fz = L / 2, ey = cy + H * .13, eyeN = sp.eyes ?? 2, stalk = sp.top === 'stalks';
  const eyeAt = eyeN === 1 ? [[0, .42]] : eyeN === 3 ? [[-.25, .25], [0, .3], [.25, .25]] : [[-W * .19, (sp.es ?? .29)], [W * .19, (sp.es ?? .29)]];
  for (const [x, s] of eyeAt) {
    const y = stalk ? ty + .2 : ey + (eyeN === 3 && !x ? .12 : 0), z = stalk ? .2 : fz * Math.sqrt(Math.max(.1, 1 - (x / (W / 2)) ** 2 - ((y - cy) / (H / 2)) ** 2)) - (sp.body === 'cube' ? -.02 : .03);
    if (blink || (sp.eye === 'happy')) { k.add(torus(s * .32, .022, Math.PI), '#2b1f4a', { p: [x, y - .02, z + s * .3], r: [0, 0, Math.PI] }); continue; }
    k.add(ball(D), '#ffffff', { p: [x, y, z], s: [s, s * 1.12, s * .7] });
    k.add(ball(D), '#2b1f4a', { p: [x * .94, y + .005, z + s * .2], s: [s * .62, s * .74, s * .4] });
    k.add(ball(8), '#ffffff', { p: [x * .94 + s * .12, y + s * .17, z + s * .38], s: s * .24 });
    k.add(ball(6), '#ffffff', { p: [x * .94 - s * .1, y - s * .16, z + s * .385], s: s * .12 });
    if (sp.eye === 'sleepy') k.add(new THREE.SphereGeometry(.5, 14, 8, 0, TAU, 0, Math.PI * .5), dk, { p: [x, y - .01, z + .015], r: [.25, 0, 0], s: [s * 1.12, s * 1.25, s * 1.0] });
    if (sp.eye === 'lash') for (const q of [-.5, 0, .5]) k.add(caps(.012, .06), '#2b1f4a', { p: [x + Math.sign(x) * (.06 + q * .06), y + s * .56, z + s * .18], r: [0, 0, -Math.sign(x) * (.5 + q)] });
    if (sp.brow) k.add(caps(.035, s * .7), '#2b1f4a', { p: [x, y + s * .62, z + s * .28], r: [0, 0, Math.PI / 2 + Math.sign(x || .001) * .38] });
  }
  const my = cy - H * .1, mz = fz * Math.sqrt(1 - ((my - cy) / (H / 2)) ** 2);
  if (sp.beak) k.add(cone(8), '#ffa52e', { p: [0, my + .04, mz + .08], r: [Math.PI / 2, 0, 0], s: [.24, .26, .16] });
  else if (sp.mouth === 'teeth') { k.add(ball(14), '#5a1030', { p: [0, my - .02, mz - .02], s: [.4, .22, .14] }); for (const x of [-.11, 0, .11]) k.add(cone(5), '#ffffff', { p: [x, my + .045, mz + .045], r: [Math.PI, 0, 0], s: [.09, .1, .05] }); }
  else if (sp.mouth === 'tusks') { k.add(ball(12), lt, { p: [0, my, mz], s: [.42, .24, .2] }); for (const s of [-1, 1]) k.add(cone(8), '#fffbe8', { p: [s * .13, my - .17, mz + .08], r: [Math.PI, 0, 0], s: [.09, .3, .09] }); }
  else if (sp.mouth === 'joy') { k.add(torus(.17, .034, Math.PI), '#4a1030', { p: [0, my + .1, mz + .06], r: [0, 0, Math.PI] }); for (const s of [-1, 1]) k.add(ball(6), '#4a1030', { p: [s * .17, my + .1, mz + .05], s: .075 }); }
  else if (sp.mouth === 'grin' || sp.happy) { k.add(new THREE.SphereGeometry(.5, 16, 8, 0, TAU, Math.PI * .5, Math.PI * .5), '#6a1638', { p: [0, my + .05, mz - .03], s: [.4, .4, .16] }); k.add(ball(8), '#ff7d93', { p: [0, my - .07, mz + .01], s: [.2, .1, .1] }); k.add(box(), '#ffffff', { p: [0, my + .025, mz + .025], s: [.26, .05, .05] }); }
  else if (sp.mouth === 'buck') { k.add(torus(.1, .02, Math.PI), '#5a1838', { p: [0, my + .04, mz + .05], r: [0, 0, Math.PI] }); for (const s of [-1, 1]) k.add(box(), '#ffffff', { p: [s * .04, my - .09, mz + .06], s: [.07, .1, .04] }); }
  else if (sp.mouth === 'smile') { k.add(torus(.11, .026, Math.PI), '#5a1838', { p: [0, my + .04, mz + .05], r: [0, 0, Math.PI] }); }
  else if (sp.mouth === 'fang') { k.add(torus(.13, .026, Math.PI), '#5a1838', { p: [0, my + .05, mz + .045], r: [0, 0, Math.PI] }); k.add(cone(5), '#ffffff', { p: [.07, my - .055, mz + .06], r: [Math.PI, 0, 0], s: [.06, .1, .04] }); }
  else { k.add(ball(12), '#6a1638', { p: [0, my, mz - .01], s: [.2, .15, .1] }); k.add(ball(8), '#ff7d93', { p: [0, my - .035, mz + .015], s: [.12, .07, .08] }); }
  if (!sp.brow) for (const s of [-1, 1]) { const x = s * W * .34, y = my + .05; k.add(ball(8), sp.col === '#ff6b5e' ? '#ffb09c' : '#ff8fa3', { p: [x, y, fz * Math.sqrt(Math.max(.05, 1 - (x / (W / 2)) ** 2 - ((y - cy) / (H / 2)) ** 2)) - .03], s: [.17, .11, .1] }); }
  // a long neck or a shark snout moves the whole face
  const mv = HEAD[sp.id]; if (mv) for (let i = face0; i < k.P.length; i += 3) { k.P[i] *= mv[2] ?? 1; k.P[i + 1] = (k.P[i + 1] - cy) * (mv[2] ?? 1) + cy + (mv[3] ?? mv[1]); k.P[i + 2] += mv[0]; }
  // growing up: level 3 earns a cape, level 5 a royal cape, golden boots and a medal
  if (lvl >= 3) { const c = lvl >= 5 ? ['#ffc21a', '#7a3fe0'] : ['#ffffff', '#ff3f5c'], pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(.5 * (.86 + .62 * t + Math.sin(t * 5) * .05), .3 - t * .56)); } const cape = new THREE.LatheGeometry(pts, 14, Math.PI * .62, Math.PI * .76); k.add(cape, c[1], { p: [0, cy + .02, 0], s: [W * 1.12, H, L * 1.2], paint: (x, y) => y < -.19 ? c[0] : null }); const back = cape.clone(), ix = back.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; back.computeVertexNormals(); k.add(back, shade(c[1], -.25), { p: [0, cy + .02, 0], s: [W * 1.1, H, L * 1.17] }); for (const s of [-1, 1]) k.add(ball(8), '#ffc21a', { p: [s * W * .43, cy + H * .29, L * .2], s: .15 }); }
  if (lvl >= 5) { if (sp.feet !== 'none' && sp.feet !== 'ufo') for (const s of [-1, 1]) k.add(ball(10), ['#ffb300', '#ffe680'], { p: [s * W * .25, .11, .12], s: [.35, .24, .45] }); k.add(cyl(.5, .5, 14), '#ffc21a', { p: [0, cy - H * .24, L * .47], r: [Math.PI / 2 - .2, 0, 0], s: [.2, .05, .2] }); k.add(ball(8), '#fff3b8', { p: [0, cy - H * .24, L * .5], s: [.1, .1, .05] }); }
  if (hat && HATS[hat]) HATS[hat].g(k, ty - (sp.top || sp.ears === 'bunny' ? .02 : .05), hz);
  LOD = 1;
  return k.build();
}
const _geoCache = {};
const stage_ = l => l >= 5 ? 5 : l >= 3 ? 3 : 1;
const creatureGeo = (id, o = {}) => _geoCache[`${id}|${o.hi ? 1 : 0}${o.blink ? 1 : 0}${stage_(o.lvl ?? 1)}${o.shiny ? 's' : ''}${o.happy ? 'h' : ''}|${o.hat ?? ''}`] ??= sculpt(o.shiny ? shinySpec(id) : SP[id], o);

// An actor: one creature that hops, blinks, squashes. Used for the leader, camp, bosses and hatching.
const STAR_GEO = (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + Math.PI / 2, r = i % 2 ? .5 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: .3, bevelEnabled: false }).translate(0, 0, -.15); })();
class Actor {
  constructor(id, { size = 1, lvl = 1, shiny = false, hat = null, happy = false } = {}) {
    this.id = id; this.g = new THREE.Group(); this.size = size * (1 + (lvl - 1) * .07); this.shiny = shiny; this.float = SP[id].feet === 'none' ? .25 : 0;
    const o = { hi: true, lvl, shiny, hat, happy }; this.open = creatureGeo(id, o); this.shut = creatureGeo(id, { ...o, blink: true }); this.setFace = h => { const q = { ...o, happy: h }; this.open = creatureGeo(id, q); this.shut = creatureGeo(id, { ...q, blink: true }); };
    this.mesh = new THREE.Mesh(this.open, shiny ? M.shiny : M.toy); if (shiny) { this.stars = [0, 1, 2].map(i => { const s = new THREE.Mesh(STAR_GEO, M.gold); s.scale.setScalar(.13 * this.size); this.g.add(s); return s; }); } this.mesh.castShadow = this.mesh.receiveShadow = true; this.g.add(this.mesh);
    this.t = Math.random() * 9; this.blink = 1 + Math.random() * 3; this.sq = 0; this.sqv = 0; this.hop = 0; this.hopRate = 0; this.spin = 0; this.lift = 0;
  }
  squash(v) { this.sqv += v; }
  update(dt) {
    this.t += dt; this.blink -= dt;
    this.mesh.geometry = this.blink < .12 ? this.shut : this.open; if (this.blink < 0) this.blink = 1.5 + Math.random() * 3.5;
    this.sqv += (-this.sq * 190 - this.sqv * 13) * dt; this.sq = clamp(this.sq + this.sqv * dt, -.45, .45);
    let y = 0, s = 1 + Math.sin(this.t * 2.6) * .025 + this.sq;
    if (this.hopRate > 0) { const h = this.hop; this.hop = (this.hop + dt * this.hopRate) % 1; if (this.hop < h) this.sqv -= 1.2; const a = Math.sin(this.hop * Math.PI); y = a * .34; s += a * .1 - .05; }
    this.spin = damp(this.spin, 0, 5, dt);
    if (this.float) y += this.float + Math.sin(this.t * 2) * .1; if (this.shiny && Math.random() < dt * 5) { const w = this.g.position; FX.burst(w.x + (Math.random() - .5), w.y + .4 + Math.random() * this.size, w.z + (Math.random() - .5), { n: 1, c: ['#fff6c0', '#ffffff'], s: .2, up: 1.2, sp: .3, l: .7, grav: 0 }); }
    if (this.stars) this.stars.forEach((s, i) => { const a = this.t * 1.9 + i * TAU / 3, r = .95 * this.size; s.position.set(Math.cos(a) * r, (.75 + Math.sin(this.t * 2.3 + i * 2) * .3) * this.size, Math.sin(a) * r); s.rotation.y = a * 2; });
    this.mesh.position.y = y + this.lift; this.mesh.rotation.set(0, this.spin, Math.sin(this.hop * TAU) * (this.hopRate ? .05 : 0));
    this.mesh.scale.set(this.size / Math.sqrt(s), this.size * s, this.size / Math.sqrt(s));
  }
}

// =============================================================================
// WORLDS: colours, scenery and music for each of the six lands.
// =============================================================================
const WORLDS = [
  { id: 'meadow', name: 'Sunny Meadow', boss: 'b0', sky: ['#3f9dff', '#c9efff'], fog: '#c4ecff', ground: ['#7bd14f', '#6cc244', '#93df62'], track: ['#cdbbe9', '#bfa9e0'], edge: '#ffffff', edge2: '#ff6b5e', river: ['#39b7ff', '#bdf0ff'], hills: ['#5cb84e', '#7fd06a'], ui: ['#69d152', '#2f9a4d'], sun: '#fff2cc', hemi: '#8fce6a' },
  { id: 'beach', name: 'Splashy Shore', boss: 'b1', sky: ['#13a7e8', '#d6fbff'], fog: '#cdf6fa', ground: ['#ffe3a1', '#fbd68a', '#fff0c4'], track: ['#d79a5f', '#c98a50'], edge: '#ffffff', edge2: '#1fb5c9', river: ['#12b5cf', '#c4fff8'], hills: ['#29b8c9', '#6fdcdc'], ui: ['#2fc6e0', '#1580b8'], sun: '#fff6dc', hemi: '#ffe0a0' },
  { id: 'candy', name: 'Candy Canyon', boss: 'b2', sky: ['#ff8fcf', '#fff0f8'], fog: '#ffe3f1', ground: ['#ffc4e1', '#ffb3d8', '#ffd9ec'], track: ['#fff3e0', '#ffe3c2'], edge: '#ff4f7b', edge2: '#ffffff', river: ['#8a4b2d', '#d99a6c'], hills: ['#c08bff', '#e0b8ff'], ui: ['#ff7fc0', '#c23d92'], sun: '#fff0f0', hemi: '#ffb8dc' },
  { id: 'volcano', name: 'Dino Volcano', boss: 'b3', sky: ['#4a2358', '#ff9a56'], fog: '#e88a5c', ground: ['#6d4a5a', '#5f3f50', '#7d5866'], track: ['#a9828a', '#97717c'], edge: '#ffb13d', edge2: '#5a2f42', river: ['#ff4a14', '#ffd23d'], hills: ['#4c2c48', '#7a4152'], ui: ['#ff7a3d', '#b3283a'], sun: '#ffd2a0', hemi: '#a0506a' },
  { id: 'ice', name: 'Frosty Peaks', boss: 'b4', sky: ['#2458e0', '#ffd9ee'], fog: '#d3e2ff', ground: ['#eaf3ff', '#cfe2fb', '#ffffff'], track: ['#a8d8f7', '#95caf0'], edge: '#ffffff', edge2: '#4a7de0', river: ['#2c6fd1', '#a9e2ff'], hills: ['#6f97e8', '#a9b8f5'], ui: ['#6fb4ff', '#3a63c9'], sun: '#ffffff', hemi: '#bcd8ff' },
  { id: 'space', name: 'Starlight Galaxy', boss: 'b5', sky: ['#0d0730', '#5a2f9e'], fog: '#472a86', ground: ['#4b3a8c', '#433380', '#5a479e'], track: ['#7f6be0', '#6f5bd0'], edge: '#5df2e0', edge2: '#ff72c6', river: ['#0c0626', '#6d3fd6'], hills: ['#362569', '#5a3fa0'], ui: ['#8a63ff', '#4b2bb0'], sun: '#e8e0ff', hemi: '#6a55c0' },
];
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t; }

const seeded = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---- scenery models. Each returns a geometry standing on y=0 ----
const PROPS = {
  tree() { const k = new Sculpt(); k.add(cyl(.32, .5, 8), ['#7a4a2b', '#a66a3c'], { p: [0, .9, 0], s: [.7, 1.8, .7] }); for (const [x, y, z, s] of [[0, 2.9, 0, 1.35], [-.75, 2.3, .3, .95], [.8, 2.4, -.2, 1], [.1, 3.8, .1, .9]]) k.add(lumpy(1, .1, 2), ['#3f9e3c', '#a6e85c'], { p: [x, y, z], s }); for (const [x, y, z] of [[-.9, 2.8, .8], [.9, 2.9, .75], [.1, 3.5, .95], [.3, 2.3, 1.1]]) k.add(ball(8), '#ff5a4f', { p: [x, y, z], s: .32 }); return k.build(); },
  pine() { const k = new Sculpt(); k.add(cyl(.5, .5, 8), '#7a4a2b', { p: [0, .4, 0], s: [.5, .8, .5] }); for (let i = 0; i < 3; i++) k.add(cone(10), ['#2f8a4c', '#7bd36a'], { p: [0, 1.5 + i * .95, 0], s: [2.5 - i * .6, 1.7, 2.5 - i * .6] }); return k.build(); },
  bush() { const k = new Sculpt(); for (const [x, y, s] of [[0, .45, .75], [-.65, .3, .5], [.65, .32, .55]]) k.add(lumpy(1, .1, 2), ['#48a93f', '#b2ee6a'], { p: [x, y, 0], s }); for (const [x, y] of [[-.3, .9], [.35, .85], [0, .5]]) k.add(ball(6), '#ff8fc0', { p: [x, y, .6], s: .2 }); return k.build(); },
  flower() { const k = new Sculpt(); for (const [x, z, c, h] of [[0, 0, '#ff6fa8', .7], [.45, .2, '#ffd23d', .5], [-.4, .25, '#ffffff', .55]]) { k.add(cyl(.5, .5, 5), '#4aa53e', { p: [x, h / 2, z], s: [.07, h, .07] }); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.add(ball(6), c, { p: [x + Math.cos(a) * .15, h, z + Math.sin(a) * .15], s: [.2, .1, .2] }); } k.add(ball(6), '#ffb31a', { p: [x, h + .04, z], s: .15 }); } return k.build(); },
  rock(c1 = '#8d8ba3', c2 = '#d3d2e0') { const k = new Sculpt(); k.add(lumpy(1, .22, 1), [c1, c2], { p: [0, .4, 0], s: [1.1, .8, .9] }); k.add(lumpy(1, .2, 1), [c1, c2], { p: [.9, .2, .4], s: .45 }); return k.build(); },
  mush() { const k = new Sculpt(); k.add(cyl(.4, .5, 10), '#fff3dd', { p: [0, .6, 0], s: [.7, 1.2, .7] }); k.add(new THREE.SphereGeometry(.5, 18, 8, 0, TAU, 0, Math.PI / 2), ['#ff5a5a', '#ff3f52'], { p: [0, 1.05, 0], s: [2.1, 1.7, 2.1] }); for (const [a, b] of [[0, .9], [1.3, .5], [2.6, .6], [3.9, .5], [5.2, .6]]) k.add(ball(8), '#ffffff', { p: [Math.cos(a) * Math.cos(b) * 1.02, 1.05 + Math.sin(b) * .82, Math.sin(a) * Math.cos(b) * 1.02], s: .32 }); return k.build(); },
  windmill() { const k = new Sculpt(); k.add(cyl(.34, .5, 12), ['#ffe9c4', '#fff8ea'], { p: [0, 2, 0], s: [2.4, 4, 2.4] }); k.add(cone(12), '#e8574a', { p: [0, 4.6, 0], s: [2.1, 1.3, 2.1] }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4; k.add(box(), i % 2 ? '#ffffff' : '#ffcf5a', { p: [Math.cos(a) * 1.2, 3.8 + Math.sin(a) * 1.2, 1.1], r: [0, 0, a], s: [2.2, .5, .08] }); } k.add(box(), '#8a5232', { p: [0, .7, 1.12], s: [.7, 1.4, .1] }); return k.build(); },
  palm() { const k = new Sculpt(); for (let i = 0; i < 7; i++) k.add(cyl(.42, .5, 8), i % 2 ? '#b57f4a' : '#c99257', { p: [Math.sin(i * .16) * .9, .3 + i * .56, 0], r: [0, 0, -.12 - i * .03], s: [.62 - i * .03, .62, .62 - i * .03] }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; for (let j = 0; j < 4; j++) k.add(ball(6), ['#2f9e54', '#8be35c'], { p: [.8 + Math.cos(a) * (.4 + j * .5), 4.15 + .25 - j * j * .14, Math.sin(a) * (.4 + j * .5)], r: [0, -a, -.25 - j * .3], s: [.8, .12, .5 - j * .08] }); } for (const x of [.55, 1, .8]) k.add(ball(8), '#8a5a30', { p: [x, 3.85, .3 * (x - .7)], s: .42 }); return k.build(); },
  umbrella() { const k = new Sculpt(); k.add(cyl(.5, .5, 6), '#ffffff', { p: [0, 1.3, 0], r: [0, 0, .12], s: [.12, 2.6, .12] }); k.add(new THREE.ConeGeometry(1.7, .9, 16, 1), '#ff5d73', { p: [-.3, 2.7, 0], r: [0, 0, .12], paint: (x, y, z) => Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 8 + .01) % 2 ? '#ffffff' : null }); k.add(box(), '#4fc3f7', { p: [1, .08, .6], r: [0, .3, 0], s: [1.1, .1, 2.1] }); return k.build(); },
  castle() { const k = new Sculpt(); const c = ['#e0b060', '#ffe3a0']; k.add(box(), c, { p: [0, .5, 0], s: [2, 1, 1.4] }); for (const [x, z] of [[-1, .7], [1, .7], [-1, -.7], [1, -.7]]) { k.add(cyl(.5, .55, 10), c, { p: [x, .8, z], s: [.7, 1.6, .7] }); k.add(cone(10), '#ff8a5c', { p: [x, 1.95, z], s: [.8, .7, .8] }); } k.add(box(), '#8a5a30', { p: [0, .35, .72], s: [.5, .7, .06] }); return k.build(); },
  star5() { const k = new Sculpt(); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; k.add(ball(8), ['#ff7a4d', '#ffb27a'], { p: [Math.cos(a) * .4, .12, Math.sin(a) * .4], r: [0, -a, 0], s: [.8, .24, .34] }); } return k.build(); },
  lolly() { const k = new Sculpt(); k.add(cyl(.5, .5, 8), '#ffffff', { p: [0, 1.3, 0], s: [.2, 2.6, .2] }); k.add(new THREE.CylinderGeometry(1.15, 1.15, .42, 36, 3), '#ff4f8b', { p: [0, 3.3, 0], r: [Math.PI / 2, 0, 0], paint: (x, y, z) => (Math.atan2(z, x) / TAU * 6 + 60 + Math.hypot(x, z) * 1.6) % 2 < 1 ? '#ffffff' : null }); k.add(torus(1.15, .2), '#ff7fb4', { p: [0, 3.3, 0] }); return k.build(); },
  cane() { const k = new Sculpt(), curve = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0, 1.4, 0), V3(0, 2.6, 0), V3(.35, 3.3, 0), V3(1, 3.35, 0), V3(1.3, 2.7, 0)]); const g = new THREE.TubeGeometry(curve, 40, .24, 10); let i = 0; k.add(g, '#ffffff', { paint: () => Math.floor(i++ / 11 / 4) % 2 ? '#ff3f5c' : null }); return k.build(); },
  gumdrop() { const k = new Sculpt(); for (const [x, z, s, c] of [[0, 0, 1.3, '#9be02e'], [1.1, .3, .8, '#ffb13d'], [-.95, .4, .9, '#6fc3ff']]) k.add(new THREE.SphereGeometry(.5, 16, 10, 0, TAU, 0, Math.PI * .56), [c, shade(c, .5)], { p: [x, .1 * s, z], s: [s * 1.1, s * 1.7, s * 1.1] }); return k.build(); },
  donut() { const k = new Sculpt(); k.add(torus(1, .45), '#e0a25a', { p: [0, 1.35, 0] }); k.add(torus(1, .46), '#ff8fc6', { p: [0, 1.35, .1], s: [.98, .98, .9] }); const cs = ['#ffffff', '#ffe95c', '#5df2c0', '#6fa8ff']; for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .85 + (i % 3) * .15; k.add(caps(.045, .12), cs[i % 4], { p: [Math.cos(a) * r, 1.35 + Math.sin(a) * r, .5], r: [0, 0, a * 3] }); } return k.build(); },
  cupcake() { const k = new Sculpt(); k.add(cyl(.62, .42, 16), ['#c96a3c', '#f2a15c'], { p: [0, .7, 0], s: [2.2, 1.4, 2.2] }); for (const [y, s] of [[1.6, 2.5], [2.2, 1.9], [2.75, 1.2]]) k.add(ball(16), ['#ffb8de', '#fff0f8'], { p: [0, y, 0], s: [s, s * .5, s] }); k.add(ball(10), '#ff2f4f', { p: [0, 3.2, 0], s: .5 }); return k.build(); },
  volcano() { const k = new Sculpt(); k.add(new THREE.CylinderGeometry(.7, 3, 4.4, 16, 6), ['#3d2438', '#7a4152'], { p: [0, 2.2, 0], paint: (x, y, z) => y > .4 + Math.sin(Math.atan2(z, x) * 5) * 1.3 ? '#ff6a1f' : null }); k.add(ball(10), '#ffd23d', { p: [0, 4.35, 0], s: [1.35, .5, 1.35] }); return k.build(); },
  fern() { const k = new Sculpt(); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; for (let j = 0; j < 4; j++) k.add(ball(6), ['#1f7a5a', '#5ad68a'], { p: [Math.cos(a) * (.2 + j * .3), .5 + j * .32 - j * j * .05, Math.sin(a) * (.2 + j * .3)], r: [0, -a, .7 - j * .4], s: [.6, .1, .34] }); } return k.build(); },
  bone() { const k = new Sculpt(); for (let i = 0; i < 4; i++) k.add(torus(1 - i * .1, .12, Math.PI), ['#e8dcc4', '#fffaf0'], { p: [0, 0, i * .7 - 1] }); k.add(ball(12), '#fffaf0', { p: [0, .6, 1.6], s: [1, .9, 1.2] }); for (const s of [-1, 1]) k.add(ball(8), '#3b2440', { p: [s * .24, .75, 2.08], s: .26 }); return k.build(); },
  lavaRock() { return PROPS.rock('#3b2438', '#8a5866'); },
  crystal(a = '#ff8a3d', b = '#ffe9a0') { const k = new Sculpt(); for (const [x, z, h, r] of [[0, 0, 2.6, 0], [.6, .2, 1.7, -.35], [-.55, .25, 1.9, .3], [.1, .6, 1.2, .1]]) k.add(new THREE.CylinderGeometry(.02, .5, 1, 6), [a, b], { p: [x, h * .42, z], r: [0, 0, r], s: [.75, h, .75] }); return k.build(); },
  snowpine() { const k = new Sculpt(); k.add(cyl(.5, .5, 8), '#6a4a3b', { p: [0, .4, 0], s: [.5, .8, .5] }); for (let i = 0; i < 3; i++) { k.add(cone(12), ['#2c7f78', '#5fc0a8'], { p: [0, 1.5 + i * .95, 0], s: [2.5 - i * .6, 1.7, 2.5 - i * .6] }); k.add(cone(12), '#ffffff', { p: [0, 1.86 + i * .95, 0], s: [1.6 - i * .4, 1.05, 1.6 - i * .4] }); } return k.build(); },
  snowman() { const k = new Sculpt(); for (const [y, s] of [[.65, 1.5], [1.65, 1.1], [2.4, .8]]) k.add(ball(16), ['#d6e9ff', '#ffffff'], { p: [0, y, 0], s }); k.add(cone(8), '#ff8a2e', { p: [0, 2.4, .55], r: [Math.PI / 2, 0, 0], s: [.16, .5, .16] }); for (const s of [-1, 1]) k.add(ball(6), '#2b1f4a', { p: [s * .15, 2.53, .36], s: .1 }); k.add(torus(.36, .1), '#ff4f6b', { p: [0, 2.08, 0], r: [Math.PI / 2, 0, 0] }); k.add(cyl(.5, .5, 12), '#2f3a6b', { p: [0, 2.95, 0], s: [.6, .5, .6] }); k.add(cyl(.5, .5, 12), '#2f3a6b', { p: [0, 2.72, 0], s: [.95, .08, .95] }); return k.build(); },
  igloo() { const k = new Sculpt(); k.add(new THREE.SphereGeometry(1.6, 18, 9, 0, TAU, 0, Math.PI / 2), '#eaf6ff', { paint: (x, y, z) => (Math.floor(y * 3.2) + Math.floor((Math.atan2(z, x) + 4) * 2.2)) % 2 ? '#cfe6fb' : null }); k.add(cyl(.5, .5, 14), '#dbeeff', { p: [0, .2, 1.6], r: [Math.PI / 2, 0, 0], s: [1.4, 1, 1.4] }); k.add(cyl(.5, .5, 14), '#3a5fae', { p: [0, .2, 2.12], r: [Math.PI / 2, 0, 0], s: [1, .02, 1] }); return k.build(); },
  icespike() { return PROPS.crystal('#4aa8f0', '#ffffff'); },
  planet() { const k = new Sculpt(); k.add(new THREE.SphereGeometry(1.3, 24, 16), '#ff9d5c', { p: [0, 4, 0], paint: (x, y) => Math.sin(y * 7) > .2 ? '#ffc98a' : null }); k.add(torus(2.05, .16), '#ffe9a8', { p: [0, 4, 0], r: [1.25, .3, 0], s: [1, 1, .4] }); return k.build(); },
  rocket() { const k = new Sculpt(); k.add(ball(18), ['#dfe6ff', '#ffffff'], { p: [0, 2.2, 0], s: [1.5, 3.8, 1.5] }); k.add(cone(16), '#ff4f6b', { p: [0, 3.86, 0], s: [.95, 1.1, .95] }); k.add(ball(12), '#4fc3f7', { p: [0, 2.6, .6], s: [.6, .6, .4] }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .5; k.add(box(), '#ff4f6b', { p: [Math.cos(a) * .75, .8, Math.sin(a) * .75], r: [0, -a, .3], s: [.8, 1, .14] }); } return k.build(); },
  crater() { const k = new Sculpt(); k.add(torus(1.2, .35), ['#5b48a5', '#8b77d6'], { p: [0, .08, 0], r: [Math.PI / 2, 0, 0] }); return k.build(); },
  spaceCrystal() { return PROPS.crystal('#8a4dff', '#7dfff0'); },
  sat() { const k = new Sculpt(); k.add(box(), ['#ffb13d', '#ffe08a'], { p: [0, 3.4, 0], s: [.9, .9, .9] }); for (const s of [-1, 1]) k.add(box(), '#3d7bff', { p: [s * 1.5, 3.4, 0], s: [1.7, .8, .06] }); k.add(new THREE.SphereGeometry(.5, 12, 6, 0, TAU, 0, 1.2), '#ffffff', { p: [0, 4.1, 0], r: [Math.PI, 0, 0] }); return k.build(); },
  mushSpace() { const k = new Sculpt(); k.add(cyl(.3, .5, 8), '#cbbcff', { p: [0, .9, 0], s: [.6, 1.8, .6] }); k.add(new THREE.SphereGeometry(.5, 16, 8, 0, TAU, 0, Math.PI / 2), ['#ff4fc3', '#ffb0ea'], { p: [0, 1.6, 0], s: [2.4, 1.5, 2.4] }); for (const a of [0, 1.5, 3, 4.5]) k.add(ball(6), '#7dfff0', { p: [Math.cos(a) * .85, 1.95, Math.sin(a) * .85], s: .28 }); return k.build(); },
};
const SCENERY = {   // [prop, how many, scale lo, scale hi, nearest x]
  meadow: [['tree', 16, .9, 1.6, 9], ['pine', 12, .9, 1.7, 12], ['bush', 20, .8, 1.4, 7], ['flower', 46, .9, 1.5, 6.2], ['rock', 10, .5, 1.1, 7], ['mush', 8, .6, 1.3, 7.5], ['windmill', 2, 1.3, 1.6, 20]],
  beach: [['palm', 22, .9, 1.5, 7.5], ['umbrella', 10, .9, 1.1, 8], ['castle', 7, .8, 1.3, 8.5], ['star5', 18, .8, 1.4, 6.3], ['rock', 12, .5, 1.2, 8]],
  candy: [['lolly', 18, .8, 1.5, 7.5], ['cane', 20, .8, 1.4, 6.8], ['gumdrop', 18, .7, 1.4, 7.5], ['donut', 7, 1, 1.9, 11], ['cupcake', 8, .9, 1.8, 11]],
  volcano: [['volcano', 7, 1.4, 2.8, 19], ['fern', 28, .9, 1.7, 6.6], ['bone', 8, .8, 1.3, 9.5], ['lavaRock', 20, .6, 1.5, 7], ['crystal', 14, .6, 1.2, 8]],
  ice: [['snowpine', 26, .9, 1.7, 8], ['snowman', 9, .8, 1.2, 7.5], ['igloo', 6, .9, 1.4, 11], ['icespike', 20, .5, 1.4, 7]],
  space: [['planet', 7, 1, 2, 14], ['rocket', 5, .9, 1.4, 11], ['crater', 18, .6, 1.6, 8], ['spaceCrystal', 22, .5, 1.3, 7], ['mushSpace', 14, .7, 1.5, 7.5], ['sat', 5, .8, 1.3, 12]],
};
const _propGeo = {}; const propGeo = n => _propGeo[n] ??= PROPS[n]();

// Free everything a branch of the scene made for itself (shared creature/prop shapes are kept).
const KEEP = new WeakSet(Object.values(M));
function trash(root) { root.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !Object.values(_propGeo).includes(o.geometry) && !o.geometry.userData.keep) o.geometry.dispose(); for (const m of [].concat(o.material ?? [])) if (!KEEP.has(m)) { m.map?.dispose(); m.dispose(); } }); }
// Sky dome with sun, clouds or stars; hills on the horizon; ground, track and scenery tiles that leapfrog.
const TILE = 150;
const MOODS = [null, { sky: ['#5a3f9e', '#ffb37a'], fog: '#ffb48e', land: '#ff8a5c', k: .2, sun: '#ffb070', hemi: '#d08a8a' }, { sky: ['#0c1440', '#3f63b8'], fog: '#3d5aa8', land: '#24307a', k: .42, sun: '#bcd0ff', hemi: '#4a5aa8' }];
function dress(w, mood) { const m = MOODS[mood]; if (!m) return w; const mx = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString(), land = c => mx(c, m.land, m.k); return { ...w, sky: w.id === 'space' ? w.sky.map((c, i) => mx(c, m.sky[1 - i], .35)) : m.sky, fog: w.id === 'space' ? mx(w.fog, m.fog, .35) : m.fog, ground: w.ground.map(land), hills: w.hills.map(c => mx(c, m.land, m.k * 1.5)), sun: m.sun, hemi: mx(w.hemi, m.hemi, .5) }; }
// One landmark per world, big enough to run through.
const _mark = {};
const landmark = w => _mark[w] ??= (() => { const k = new Sculpt(), R = 12.5, arc = (n, f, a0 = 0, a1 = Math.PI) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; f(Math.cos(a) * R, Math.sin(a) * R + .5, a, i); } };
  if (w === 0) { arc(22, (x, y, a, i) => { k.add(lumpy(1.1, .15, 1), ['#3f9e3c', '#8fe05a'], { p: [x, y, 0], s: [1, 1, 1.1] }); if (i % 2) for (let j = 0; j < 5; j++) { const b = j / 5 * TAU; k.add(ball(8), ['#ff6fa8', '#ffffff', '#b99bff', '#ff8a5c'][i % 4], { p: [x * .97 + Math.cos(b) * .55, y * .97 + Math.sin(b) * .55, 1.15], s: [.75, .75, .3] }); } if (i % 2) k.add(ball(8), '#ffd23d', { p: [x * .97, y * .97, 1.3], s: .6 }); }); for (const s of [-1, 1]) { k.add(cyl(.9, 1.2, 12), ['#ffe9cf', '#ffffff'], { p: [s * 15.5, 3.2, 1], s: [1.3, 6.4, 1.3] }); k.add(new THREE.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI / 2), ['#d8322f', '#ff6b5e'], { p: [s * 15.5, 6, 1], s: [5, 3.4, 5] }); for (const [a, h] of [[.4, 1.5], [1.5, 2.3], [2.6, 1.6], [4.4, 2]]) k.add(ball(8), '#ffffff', { p: [s * 15.5 + Math.cos(a) * 3.6, 6 + h, 1 + Math.sin(a) * 3.6], s: [1.2, .8, 1.2] }); } }
  if (w === 1) { arc(16, (x, y, a, i) => k.add(lumpy(2, .22, 1), ['#c98a50', '#f0c98a'], { p: [x, y, Math.sin(i * 3) * .4], s: [1, 1, 1.3], r: [i, i * 2, 0] })); for (const [x, y, c] of [[-10.5, 5.5, '#ff6f91'], [10.4, 6.5, '#ff8a2e'], [-5.5, 10.6, '#b06bff'], [4.5, 11.2, '#ff6f91']]) for (let j = 0; j < 5; j++) k.add(caps(.24, 1), c, { p: [x + Math.sin(j * 1.25) * .6, y + Math.cos(j * 1.25) * .6, 2.3], r: [0, 0, -j * 1.25], s: [1, 1, .7] }); for (let j = 0; j < 5; j++) k.add(ball(10), ['#bdf4ff', '#ffffff'], { p: [12 + (j % 2) * .8, 1 + j * 1.9, 1.9], s: [1.3, 2.4, .5] }); for (const s of [-1, 1]) for (let j = 0; j < 4; j++) k.add(ball(10), '#ffffff', { p: [s * (12 + j), .3, 2.4 + (j % 2)], s: [2, 1, 1.6] }); }
  if (w === 2) { arc(30, (x, y, a, i) => k.add(cyl(.5, .5, 12), i % 2 ? '#ffffff' : '#ff3f6f', { p: [x, y, 0], r: [0, 0, a], s: [1.9, 1.5, 1.9] })); for (const [x, y, c] of [[-8.6, 9.6, '#5fd66a'], [8.6, 9.6, '#4fc3f7'], [0, 13.6, '#b06bff'], [-12.4, 3, '#ffb31a'], [12.4, 3, '#ff6fae']]) k.add(new THREE.SphereGeometry(.5, 16, 10, 0, TAU, 0, Math.PI * .6), [shade(c, -.1), shade(c, .35)], { p: [x, y - .4, .9], s: [3, 3.4, 3] }); for (const s of [-1, 1]) { k.add(ball(16), ['#ff8fc0', '#ffd0e6'], { p: [s * 3.6, 12.6, 1], r: [0, 0, s * .5], s: [4, 2.2, .9] }); } }
  if (w === 3) { for (let r = 0; r < 6; r++) { const q = R * (1 - Math.abs(r - 2) * .035), z = 9 - r * 4.4; for (const s of [-1, 1]) for (let i = 0; i <= 12; i++) { const a = i / 12 * 1.42; k.add(ball(10), ['#d9cbb0', '#fff8e8'], { p: [s * Math.cos(a) * q, Math.sin(a) * q + .3, z], r: [0, 0, s * a], s: [1.1 - i * .035, 1.9, 1.1 - i * .03] }); } k.add(ball(12), ['#d9cbb0', '#fff8e8'], { p: [0, q + .6, z], s: [2.2, 1.7, 3] }); k.add(cone(6), '#fff8e8', { p: [0, q + 2, z], s: [.8, 1.8, 1.2] }); } k.add(ball(18), ['#d9cbb0', '#fff8e8'], { p: [15.5, 4.2, 10], r: [0, -.5, 0], s: [6, 5.4, 7.5] }); k.add(ball(16), ['#d9cbb0', '#fff8e8'], { p: [14.6, 2.6, 14], r: [0, -.5, 0], s: [4.4, 3, 6] }); for (const s of [-1, 1]) k.add(ball(12), '#3b2438', { p: [15.1 + s * 1.5, 5, 13 + s * .8], s: 1.6 }); for (let i = 0; i < 6; i++) k.add(cone(5), '#ffffff', { p: [12.6 + i * .7, 1.5, 16.4 + i * .1], r: [Math.PI, 0, 0], s: [.5, 1.1, .5] }); }
  if (w === 4) { arc(18, (x, y, a, i) => { k.add(new THREE.ConeGeometry(.5, 1, 6), ['#5fa8f5', '#e9f8ff'], { p: [x * 1.05, y * 1.05, 0], r: [0, 0, a - Math.PI / 2], s: [2.6, 3.6 + (i % 3) * 1.3, 2.6] }); k.add(lumpy(1.3, .15, 1), ['#8cc8ff', '#ffffff'], { p: [x, y, 0] }); if (i > 2 && i < 16) k.add(cone(6), ['#ffffff', '#9fd8ff'], { p: [x * .9, y * .9 - .5, .3], r: [Math.PI, 0, 0], s: [.7, 1.6 + (i % 2) * 1.2, .7] }); }); }
  if (w === 5) { k.add(new THREE.TorusGeometry(R, .8, 10, 60), ['#5df2e0', '#ff72c6'], { p: [0, 3, 0] }); k.add(new THREE.TorusGeometry(R + 2, .35, 8, 60), '#ffffff', { p: [0, 3, -.4] }); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; k.add(ball(10), i % 2 ? '#ffe95c' : '#8a63ff', { p: [Math.cos(a) * (R + 1), 3 + Math.sin(a) * (R + 1), .5], s: 1.5 }); } for (const s of [-1, 1]) k.add(cone(10), ['#8a63ff', '#5df2e0'], { p: [s * 17, 4, 0], s: [3, 10, 3] }); }
  const g = k.build(); g.userData.keep = true; return g; })();
const World = {
  root: new THREE.Group(), cur: -1, tiles: [],
  // mood: 0 day, 1 sunset (second adventure), 2 moonlight (third and on)
  build(i, mood = 0) {
    if (this.cur === i + '/' + mood) return; this.cur = i + '/' + mood; const w = dress(WORLDS[i], mood), R = seeded(100 + i);
    trash(this.root); this.root.clear(); this.tiles = []; scene.add(this.root);
    scene.fog.color.set(w.fog); hemi.groundColor.set(w.hemi); hemi.color.set(i === 5 ? '#cfc4ff' : '#ffffff'); hemi.intensity = i === 5 ? 1.5 : i === 3 ? 1.25 : 1.1; sun.color.set(w.sun); sun.intensity = i === 5 ? 1.7 : mood === 2 ? 2 : 2.3; if (mood === 2 && i !== 5) hemi.intensity *= 1.15;
    // sky
    const X2 = i === 5 ? 2 : 1, sky = canvasTex(1024 * X2, 512 * X2, (c, W, H) => {
      const g = c.createLinearGradient(0, 0, 0, H * .56); g.addColorStop(0, w.sky[0]); g.addColorStop(.82, w.sky[1]); g.addColorStop(1, w.fog); c.fillStyle = g; c.fillRect(0, 0, W, H);
      if (i === 5 || i === 3 || mood === 2) for (let k = 0; k < (i === 5 ? 1100 : mood === 2 ? 420 : 90); k++) { c.fillStyle = `rgba(255,255,${200 + R() * 55 | 0},${.3 + R() * .7})`; c.beginPath(); c.arc(R() * W, R() * H * .45, .4 + R() * 1.3, 0, TAU); c.fill(); }
      if (i === 5) { for (let k = 0; k < 46; k++) { const x = R() * W, y = H * (.12 + R() * .36), r = 5 + R() * 9; c.fillStyle = ['#ffffff', '#ffe9a8', '#bfe8ff', '#ffc4f0'][k % 4]; c.beginPath(); for (let j = 0; j < 8; j++) { const a = j / 8 * TAU, q = j % 2 ? r * .16 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); }
        for (let k = 0; k < 90; k++) { const t = k / 90, x = t * W, y = H * (.3 + Math.sin(t * TAU) * .09) + (R() - .5) * 60, r = 60 + R() * 90, q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, ['#c9a8ff22', '#ff9ade1f', '#8ff0ff1a'][k % 3]); q.addColorStop(1, '#0000'); c.fillStyle = q; c.fillRect(x - r, y - r, 2 * r, 2 * r); } }
      if (i === 5) for (let k = 0; k < 26; k++) { const x = R() * W, y = 80 + R() * 340, r = 60 + R() * 140, q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, ['#ff72c644', '#5df2e033', '#8a63ff55'][k % 3]); q.addColorStop(1, '#0000'); c.fillStyle = q; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
      if (i === 4) for (let k = 0; k < 60; k++) { const x = k / 60 * W, y = 90 + Math.sin(k * .35) * 26, q = c.createLinearGradient(0, y, 0, y + 90); q.addColorStop(0, '#7dffcf00'); q.addColorStop(.4, '#7dffcf44'); q.addColorStop(1, '#b08bff00'); c.fillStyle = q; c.fillRect(x, y, W / 60 + 1, 90); }
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })); dome.renderOrder = -10; dome.position.y = -12; this.dome = dome; this.root.add(dome);
    const far = this.far = new THREE.Group(); this.root.add(far);
    // sun/moon
    const orb = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshBasicMaterial({ transparent: true, fog: false, depthWrite: false, toneMapped: false, map: canvasTex(256, 256, c => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); const m = i === 5 ? ['#fff6d8', '#ffd9f6'] : i === 3 ? ['#fff0c0', '#ff8a3d'] : ['#fffdf0', '#ffe98a']; g.addColorStop(0, m[0]); g.addColorStop(.26, m[0]); g.addColorStop(.3, m[1] + '99'); g.addColorStop(1, m[1] + '00'); c.fillStyle = g; c.fillRect(0, 0, 256, 256); }) }));
    orb.position.set(-70, 74, -250); orb.renderOrder = -9; far.add(orb);
    // hills
    const hm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    for (const [z, h, c, n] of [[-168, 17, shade(w.hills[1], .3), 13], [-140, 10, w.hills[0], 15]]) {
      const k = new Sculpt(); for (let j = 0; j < n; j++) { const x = (j / (n - 1) - .5) * 460 + R() * 14, s = h * (.7 + R() * .8); if (i === 3 || i === 4) k.add(new THREE.ConeGeometry(s * 1.7, s * 2, 7), [c, i === 4 ? '#ffffff' : shade(c, .3)], { p: [x, s * .45, 0], r: [0, R() * 3, 0], s: [1, 1, .3] }); else k.add(ball(20), [c, shade(c, .22)], { p: [x, 0, 0], s: [s * 4, s * 2.2, 8] }); }
      const m = new THREE.Mesh(k.build(), hm); m.position.set(0, -13, z); m.renderOrder = -8; far.add(m);
    }
    // clouds
    if (i !== 5) { const cg = new Sculpt(); for (const [x, y, s] of [[0, 0, 7], [-5, -1, 5], [5.4, -.8, 5.4], [2, 1.8, 5], [-9, -1.6, 3.4]]) cg.add(ball(14), i === 3 ? ['#6a3a58', '#d9785c'] : mood === 1 ? ['#e07a8a', '#ffd9b0'] : mood === 2 ? ['#33479a', '#7f9be0'] : i === 2 ? ['#ffc9e6', '#ffffff'] : ['#d5ecff', '#ffffff'], { p: [x, y, 0], s: [s * 1.3, s, s * .7] });
      const cm = new THREE.InstancedMesh(cg.build(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), 15); const m4 = new THREE.Matrix4(); for (let j = 0; j < 15; j++) { const s = .7 + R() * 1.1; m4.compose(V3((R() - .5) * 340, 32 + R() * 52, -130 - R() * 70), new THREE.Quaternion(), V3(s, s, s)); cm.setMatrixAt(j, m4); } cm.renderOrder = -7; cm.frustumCulled = false; this.clouds = cm; far.add(cm); } else this.clouds = null;
    // ground
    const gt = canvasTex(512, 512, (c, W) => { c.fillStyle = w.ground[0]; c.fillRect(0, 0, W, W); for (let k = 0; k < 70; k++) { c.fillStyle = (k % 2 ? w.ground[1] : w.ground[2]) + '88'; const x = R() * W, y = R() * W, r = 14 + R() * 46; for (const dx of [-W, 0, W]) for (const dy of [-W, 0, W]) { c.beginPath(); c.ellipse(x + dx, y + dy, r, r * .6, 0, 0, TAU); c.fill(); } } for (let k = 0; k < 260; k++) { const x = R() * W, y = R() * W; c.strokeStyle = shade(w.ground[1], i === 0 ? -.12 : .3) + 'aa'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); if (i === 0) { c.moveTo(x, y); c.lineTo(x - 4, y - 11); c.moveTo(x + 3, y); c.lineTo(x + 7, y - 12); } else { c.moveTo(x, y); c.lineTo(x + 1, y); } c.stroke(); } }, [12, 20]);
    const G = new THREE.PlaneGeometry(200, 330, 24, 110).rotateX(-Math.PI / 2);
    this.ground = new THREE.Mesh(G, bendy(new THREE.MeshStandardMaterial({ map: gt, roughness: 1 }))); this.ground.receiveShadow = true; this.root.add(this.ground);
    const tt = canvasTex(512, 512, (c, W) => { c.fillStyle = w.track[0]; c.fillRect(0, 0, W, W); if (i === 5) { ['#ff5d8f', '#ffa53d', '#ffe95c', '#5fe08a', '#4aa8ff', '#a06bff'].forEach((q, k) => { c.fillStyle = q; c.fillRect(k * W / 6, 0, W / 6 + 1, W); }); c.fillStyle = '#ffffff30'; for (let k = 0; k < 8; k += 2) c.fillRect(0, k * W / 8, W, W / 8); return; } for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { c.fillStyle = (a + b) % 2 ? w.track[1] : w.track[0]; const o = b % 2 * W / 12; for (const dx of [0, -W]) { c.beginPath(); c.roundRect(a * W / 6 + o + 4 + dx, b * W / 6 + 4, W / 6 - 8, W / 6 - 8, 16); c.fill(); } } for (let k = 0; k < 90; k++) { c.fillStyle = shade(w.track[1], R() < .5 ? -.12 : .25) + '99'; c.beginPath(); c.arc(R() * W, R() * W, 1.5 + R() * 4, 0, TAU); c.fill(); } }, [1, 33]);
    this.track = new THREE.Mesh(new THREE.PlaneGeometry(10, 330, 4, 110).rotateX(-Math.PI / 2), bendy(new THREE.MeshStandardMaterial({ map: tt, roughness: .85 }))); this.track.position.y = .03; this.track.receiveShadow = true; this.root.add(this.track);
    // kerbs + scenery tiles
    const curb = new Sculpt(); for (let z = 0; z < TILE; z += 2.5) for (const s of [-1, 1]) curb.add(new THREE.CapsuleGeometry(.24, 1.9, 3, 8), (z / 2.5) % 2 ? w.edge : w.edge2, { p: [s * 5.15, .13, -z - 1.25], r: [Math.PI / 2, 0, 0] }); const curbG = curb.build();
    const m4 = new THREE.Matrix4(), plan = SCENERY[w.id].map(([n, count, lo, hi, near]) => { const a = []; for (let k = 0; k < count; k++) { const side = k % 2 ? 1 : -1, x = side * (near + Math.pow(R(), 1.6) * (n === 'flower' || n === 'star5' ? 10 : 26)), s = lo + R() * (hi - lo); a.push(m4.clone().compose(V3(x, 0, -(k + R()) / count * TILE), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ['windmill', 'umbrella', 'lolly', 'donut', 'snowman', 'igloo', 'castle', 'planet'].includes(n) ? -side * .35 + (R() - .5) * .4 : R() * TAU, 0)), V3(s, s, s))); } return [n, a]; });
    for (let t = 0; t < 3; t++) { const g = new THREE.Group(); const cm = new THREE.Mesh(curbG, M.prop); cm.castShadow = false; cm.receiveShadow = true; g.add(cm); for (const [n, a] of plan) { const im = new THREE.InstancedMesh(propGeo(n), M.scenery, a.length); im.customDepthMaterial = M.sceneryDepth; a.forEach((m, k) => im.setMatrixAt(k, m)); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); g.add(im); } g.userData.k = t - 1; g.position.z = -(t - 1) * TILE; this.tiles.push(g); this.root.add(g); }
  },
  update(z, t, dt) {
    TIME.value = t;
    this.dome.position.z = z; this.far.position.z = z; if (this.clouds) this.clouds.position.x = Math.sin(t * .02) * 30;
    const TS = 10, GS = 16.5;
    this.track.position.z = Math.round(z / TS) * TS - 120; this.ground.position.z = Math.round(z / GS) * GS - 115;
    for (const g of this.tiles) while (g.position.z - TILE > z + 20) { g.position.z -= TILE * 3; }
  },
  reset() { this.tiles.forEach((g, t) => g.position.z = -(t - 1) * TILE); },
};

// =============================================================================
// PARTICLES: one pool, one draw call. Confetti, sparkles, puffs.
// =============================================================================
const FX = (() => {
  const N = 900, P = new Float32Array(N * 3), C = new Float32Array(N * 3), S = new Float32Array(N), v = Array.from({ length: N }, () => ({ l: 0 })); let head = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('size', new THREE.BufferAttribute(S, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uBend: BEND.uBend, uH: { value: 800 } },
    vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform vec2 uBend; uniform float uH; void main(){ vC = color; vec4 mvPosition = modelViewMatrix * vec4(position,1.); ${BEND_GLSL} gl_Position = projectionMatrix * mvPosition; gl_PointSize = size * uH / max(1., -mvPosition.z); }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 p = gl_PointCoord - .5; float d = length(p); if (d > .5) discard; gl_FragColor = vec4(vC + smoothstep(.3, .0, length(p + vec2(.12,.12))) * .35, smoothstep(.5, .42, d)); }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; scene.add(pts); const col = new THREE.Color();
  const CONF = ['#ff4f6b', '#ffd23d', '#4fd66a', '#3fa8ff', '#b06bff', '#ffffff'];
  return {
    CONF, mat: m,
    burst(x, y, z, { n = 24, c = CONF, sp = 7, up = 5, s = .3, l = .9, grav = 14, spread = .3 } = {}) {
      for (let i = 0; i < n; i++) { const k = head = (head + 1) % N, a = Math.random() * TAU, q = Math.random(); Object.assign(v[k], { l: l * (.6 + Math.random() * .7), L: l, x: Math.cos(a) * sp * q, y: up * (.4 + Math.random()), z: Math.sin(a) * sp * q, s: s * (.6 + Math.random() * .8), g: grav }); P[k * 3] = x + (Math.random() - .5) * spread; P[k * 3 + 1] = y + (Math.random() - .5) * spread; P[k * 3 + 2] = z + (Math.random() - .5) * spread; col.set(Array.isArray(c) ? c[Math.random() * c.length | 0] : c).convertLinearToSRGB(); C[k * 3] = col.r; C[k * 3 + 1] = col.g; C[k * 3 + 2] = col.b; }
      g.attributes.color.needsUpdate = true;
    },
    update(dt) { for (let k = 0; k < N; k++) { const q = v[k]; if (q.l <= 0) { S[k] = 0; continue; } q.l -= dt; q.y -= q.g * dt; P[k * 3] += q.x * dt; P[k * 3 + 1] = Math.max(.05, P[k * 3 + 1] + q.y * dt); P[k * 3 + 2] += q.z * dt; S[k] = q.s * Math.min(1, q.l / q.L * 2.2); } g.attributes.position.needsUpdate = g.attributes.size.needsUpdate = true; },
  };
})();

// ---- portraits for the book and buttons, rendered once each and cached ----
// Drawn in a corner of the game's own canvas, which is painted over before anyone sees it. Resizing the canvas instead would be slow.
function snap(S, s2, cam) {
  const pr = renderer.getPixelRatio(), k = S / pr, sh = renderer.shadowMap.enabled, view = renderer.getViewport(new THREE.Vector4()); renderer.setViewport(0, 0, k, k); renderer.setScissor(0, 0, k, k); renderer.setScissorTest(true); renderer.setClearColor(0, 0); renderer.shadowMap.enabled = false; renderer.render(s2, cam);
  const c = document.createElement('canvas'); c.width = c.height = S; c.getContext('2d').drawImage(renderer.domElement, 0, renderer.domElement.height - S, S, S, 0, 0, S, S); renderer.shadowMap.enabled = sh; renderer.setScissorTest(false); renderer.setViewport(view); if (!Pics.frame) renderer.render(scene, camera);   // outside a frame, put the game's own picture back at once
  return c.toDataURL();
}
// Big screens full of pictures open at once with blanks. The pictures follow a few per frame, the ones in view first.
const Pics = {
  BLANK: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ccircle cx='50' cy='54' r='30' fill='%23b9a8e8' opacity='.35'/%3E%3C/svg%3E#", on: false, frame: false, rest: 0, q: new Map(),
  hold(key, draw) { this.q.set(key, draw); return this.BLANK + encodeURIComponent(key).replace(/'/g, '%27'); },
  lazily(f) { const was = this.on; this.on = true; try { return f(); } finally { this.on = was; } },
  // One that took long is followed by two frames of rest, and those out of sight come slowly.
  fill(ms) {
    if (!this.q.size || renderer.getContext().isContextLost() || this.rest-- > 0) return; this.rest = 0; const t = performance.now(), n = this.BLANK.length, W = [...document.querySelectorAll('img[src^="data:image/svg+xml"]')].filter(i => i.src.startsWith(this.BLANK)), seen = W.filter(i => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }), L = [...new Set([...seen, ...W].map(i => decodeURIComponent(i.src.slice(n))))]; if (!L.length) { this.q.clear(); return; }
    for (const key of L) { const f = this.q.get(key); this.q.delete(key); if (f) { const u = f(); for (const i of W) if (decodeURIComponent(i.src.slice(n)) === key) i.src = u; } const d = performance.now() - t; if (!seen.length) this.rest = 8; else if (d > 30) this.rest = 2; if (d > ms || !seen.length) return; }
  },
};
const _faces = {};
function portrait(id, { dark = false, lvl = 1, shiny = false, hat = null, happy = !dark && !!P()?.pets[id] } = {}) {      // a boss who is a friend smiles
  const key = id + dark + happy + stage_(lvl) + shiny + (hat ?? ''); if (_faces[key]) return _faces[key]; if (Pics.on) return Pics.hold('f:' + key, () => portrait(id, { dark, lvl, shiny, hat, happy }));
  const s2 = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, .1, 30);
  s2.environment = scene.environment; s2.environmentIntensity = .5; s2.add(new THREE.HemisphereLight('#fff', '#c9b8e0', 1.4)); const l = new THREE.DirectionalLight('#fff6e0', 2.2); l.position.set(2, 4, 4); s2.add(l);
  const m = new THREE.Mesh(creatureGeo(id, { hi: true, lvl, shiny, hat, happy }), dark ? new THREE.MeshBasicMaterial({ color: '#4d3f7a' }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42 })); m.rotation.y = -.38; s2.add(m);
  m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox, mid = (bb.max.y + bb.min.y) / 2, r = Math.max((bb.max.y - bb.min.y) / 2, (bb.max.x - bb.min.x) / 2 * .95) * 1.1 + .1; cam.position.set(0, mid + .4, Math.max(3.4, r / Math.tan(.227) + .3)); cam.lookAt(0, mid, 0);
  const u = snap(220, s2, cam); m.material.dispose(); if (renderer.getContext().isContextLost()) return u; return _faces[key] = u;
}
