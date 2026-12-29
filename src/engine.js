// =============================================================================
// ENGINE: what to ask next. Pure logic, no DOM, so `node test/engine.test.js` can run it.
//
// * SKILLS is a ladder of ~50 skills (kindergarten to grade 5), each with prerequisites.
// * Each skill keeps p = "how likely he really knows this" (Bayesian knowledge tracing).
//   Right answers push p up (typed answers count more than doors, which can be guessed).
// * p high + enough practice  -> mastered, next skills unlock, old one returns on a widening schedule.
// * keeps missing             -> steps BACK to the weakest prerequisite and tries again later.
// * missed questions come back a few questions later.
// =============================================================================
const Engine = (() => {
  let rnd = Math.random;
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = a => a[Math.floor(rnd() * a.length)];
  const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = ri(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const lerp = (a, b, t) => Math.round(a + (b - a) * t);

  // Three doors: the answer plus two believable mistakes. The answer is lowest, middle or highest equally often,
  // so "always pick the middle one" never pays.
  // `must` is the classic mistake for this very sum. It is behind a door most of the time.
  function doors(a, wrongs, lo = 0, must = null) {
    const all = [...new Set(wrongs)].filter(w => w !== a && w >= lo && Number.isInteger(w)), step = a >= 100 && a % 100 === 0 ? 100 : a >= 20 && a % 10 === 0 ? 10 : 1;
    const room = Math.max(0, Math.floor((a - lo) / step)), m = Number.isInteger(must) && must !== a && must >= lo && rnd() < .75 ? must : null, below = m === null ? Math.min(room, all.length > 0 ? ri(0, 2) : 1) : m < a ? ri(1, room > 1 ? 2 : 1) : Math.min(room, ri(0, 1)), out = [];
    const take = (n, dir) => { const got = m !== null && n && (m - a) * dir > 0 ? [m] : []; got.push(...shuffle(all.filter(w => w !== m && (w - a) * dir > 0)).slice(0, n - got.length)); for (let k = 1; got.length < n; k++) { const w = a + dir * k * step; if (!got.includes(w)) got.push(w); } out.push(...got); };
    take(below, -1); take(2 - below, 1); return shuffle([a, ...out]);
  }
  // The same for answers that are not whole numbers. val turns a door into its size.
  function rank3(a, wrongs, val, must) {
    const seen = [val(a)], W = [...new Set(wrongs)].filter(w => w !== a && !seen.some(x => Math.abs(x - val(w)) < 1e-9) && seen.push(val(w))), m = must && must !== a && rnd() < .75 ? must : null, lo = shuffle(W.filter(w => w !== m && val(w) < val(a))), hi = shuffle(W.filter(w => w !== m && val(w) > val(a))), out = m ? [m] : [], k = m ? null : ri(0, 2);
    if (k !== null) out.push(...lo.slice(0, k), ...hi.slice(0, 2 - k)); else out.push(...(rnd() < .5 ? [lo, hi] : [hi, lo]).flat().slice(0, 1));
    for (const w of [...lo, ...hi]) if (out.length < 2 && !out.includes(w)) out.push(w); return shuffle([a, ...out]);
  }
  const num = (key, q, say, a, wrongs, extra = {}) => ({ key, q, say, a, ch: doors(a, wrongs, extra.lo ?? 0, extra.must), typed: true, ...extra });

  // ---- how-to lines: the strategy a teacher would show, not just the answer ----
  const nOf = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function addHow(a, b) {
    const s = a + b, hi = Math.max(a, b), lo = Math.min(a, b);
    if (a === b && a > 5 && a < 10) return `5 + 5 = 10, and ${a - 5} + ${a - 5} = ${2 * a - 10}. Together: ${s}`;
    if (a === 10 && b === 10) return `1 ten and 1 ten is 2 tens: ${s}`;
    if (s <= 10) return lo === 0 ? `Adding 0 changes nothing: ${hi}` : `Start at ${hi} and count up ${lo}: ${Array.from({ length: lo }, (_, i) => hi + i + 1).join(', ')}`;
    if (hi < 10) { const need = 10 - hi; return `${hi} + ${need} = 10, then ${lo - need} more = ${s}`; }
    if (lo < 10) { const o = hi % 10; return o && o + lo > 10 ? `${hi} + ${10 - o} = ${hi + 10 - o}, then ${lo - 10 + o} more = ${s}` : `${o} + ${lo} = ${o + lo}, so ${hi} + ${lo} = ${s}`; }
    if (s >= 200 || hi >= 100) { const h = Math.floor(a / 100) * 100 + Math.floor(b / 100) * 100, t = Math.floor(a / 10) % 10 * 10 + Math.floor(b / 10) % 10 * 10, o = a % 10 + b % 10; return `Hundreds ${h}, tens ${t}, ones ${o}. Together: ${s}`; }
    const t = Math.floor(a / 10) * 10 + Math.floor(b / 10) * 10, o = a % 10 + b % 10;
    return o ? `Tens: ${t}. Ones: ${o}. Together ${t} + ${o} = ${s}` : `${nOf(a / 10, 'ten')} and ${nOf(b / 10, 'ten')} is ${nOf(s / 10, 'ten')}: ${s}`;
  }
  // Take away in friendly hops: whole tens first, then down to the ten, then the rest.
  function subHops(a, b) {
    const out = []; let at = a, r = b;
    for (const u of [100, 10]) { let k = Math.floor(r / u) * u; const o = u === 10 ? Math.floor(at % 100 / 10) * 10 : 0; if (o && o < k) { out.push(-o); at -= o; r -= o; k -= o; } if (k) { out.push(-k); at -= k; r -= k; } }
    if (r) { const o = at % 10; if (o && o < r) { out.push(-o); r -= o; } out.push(-r); }
    return out;
  }
  // Numbers close together: counting up from the small one is easier than taking the big one away.
  function upHops(a, b) {
    if (a <= 20 || b <= 20 || a - b > (a > 100 ? 100 : 30) || b % 10 === 0 || b === 9 || a - b > 12 && a % 10 >= b % 10 && a % 100 >= b % 100) return null;      // nothing to trade? Then tens and ones are simpler
    const h = []; let at = b; const go = n => { if (n > 0 && at + n <= a) { h.push(n); at += n; } };
    go(10 - b % 10); if (a > 100 && at % 100) go(100 - at % 100); go(Math.floor((a - at) / 10) * 10); go(a - at); return h.length > 1 && h.length < 4 ? h : null;
  }
  function subHow(a, b) {
    const d = a - b, up = upHops(a, b);
    if (up) { let at = b; return `They are close, so count up: ${up.map((x, i) => `${i ? 'then' : b} + ${x} = ${at += x}`).join(', ')}. In all ${up.join(' + ')} = ${d}`; }
    if (d === 0) return `Take them all away and 0 are left`;
    if (a <= 10) return b <= 4 ? `Start at ${a} and count back ${b}: ${Array.from({ length: b }, (_, i) => a - i - 1).join(', ')}` : d <= 4 ? `Start at ${b} and count up to ${a}: ${Array.from({ length: d }, (_, i) => b + i + 1).join(', ')}. That is ${d}` : `10 is 5 and 5. Take one 5 away and ${d} are left`;
    if (b === 9 && a > 20) return `Take away 10 to get ${a - 10}, then give 1 back: ${d}`;
    const u = [100, 10].find(u => a % u === 0 && b % u === 0 && a < u * 20); if (u && a / u <= 10) { const w = u === 10 ? 'ten' : 'hundred'; return `${nOf(a / u, w)} − ${nOf(b / u, w)} = ${nOf(d / u, w)}: ${d}`; }
    for (const u of [10, 100]) if (a > u && a % u === 0 && b < u) return `${u} − ${b} = ${u - b}, so ${a} − ${b} = ${d}`;
    if (a < 100 && b >= 10 && b % 10 === 0) return `${Math.floor(a / 10)} tens − ${nOf(b / 10, 'ten')} = ${nOf(Math.floor(d / 10), 'ten')}. Keep the ${a % 10}: ${d}`;
    for (const u of [10, 100]) if (a > u && a % u >= b) return `${a % u} − ${b} = ${a % u - b}, so ${a} − ${b} = ${d}`;
    if (a <= 20 && a % 10 >= b) return `${a % 10} − ${b} = ${a % 10 - b}, so ${a} − ${b} = ${d}`;
    let at = a; const h = subHops(a, b);
    if (h.length === 1) for (const [u, w] of [[100, 'hundred'], [10, 'ten']]) if (b % u === 0) return `${nOf(Math.floor(a / u), w)} − ${nOf(b / u, w)} = ${nOf(Math.floor(d / u), w)}. Keep the ${a % u}: ${d}`;
    return h.map((x, i) => `${i ? 'then' : a} − ${-x} = ${at += x}`).join(', ');
  }
  function mulHow(a, b) {
    const p = a * b, big = Math.max(a, b), s = Math.min(a, b);
    if (s === 1) return `One group of ${big} is ${big}`;
    if (a === 10 || b === 10) return `${a === 10 ? b : a} tens is ${p}`;
    if (a === 9 || b === 9) { const o = a === 9 ? b : a; return `10 × ${o} = ${10 * o}, take away one ${o}: ${p}`; }
    if (a === 5 || b === 5) return `Count by fives: ${Array.from({ length: a === 5 ? b : a }, (_, i) => 5 * (i + 1)).join(', ')}`;
    if (s === 2) return big > 5 ? `${big} + ${big}: 5 + 5 = 10 and ${big - 5} + ${big - 5} = ${2 * big - 10}. Together ${p}` : `Count by twos: ${Array.from({ length: big }, (_, i) => 2 * (i + 1)).join(', ')}`;
    if (s === 4) return `2 × ${big} = ${2 * big}. Double it: ${p}`;
    if (s === 3) return `2 × ${big} = ${2 * big}, plus one more ${big}: ${p}`;
    if (s === 6) return `5 × ${big} = ${5 * big}, plus one more ${big}: ${p}`;
    if (s === 7) return `5 × ${big} = ${5 * big}, plus 2 × ${big} = ${2 * big}: ${p}`;
    return `4 × ${big} = ${4 * big}. Double it: ${p}`;
  }
  // The array is split the same way the words split it.
  const mulPic = (a, b) => { const nine = (a === 9 || b === 9) && a !== 10 && b !== 10, five = !nine && (a === 5 || b === 5), r = nine ? 9 : five ? (a === 5 ? b : a) : Math.min(a, b), c = a * b / r; return { t: 'array', r, c, cut: nine || five || c === 10 ? 0 : { 3: 2, 4: 2, 6: 5, 7: 5, 8: 4 }[r] ?? 0, ghost: nine }; };

  // ---- item makers shared by several skills ----
  function add(a, b, extra = {}) {
    const s = a + b;
    const small = s <= 20;
    return num(`${Math.min(a, b)}+${Math.max(a, b)}`, `${a} + ${b} = ?`, `${a} plus ${b}`, s,
      small ? [s - 1, s + 1, s + 2, s - 2 > Math.max(a, b) ? s - 2 : s + 2, a === b ? s + 2 : Math.abs(a - b)] : [s - 10, s + 10, s - 1, s + 1, s + 9],
      { must: a % 10 + b % 10 > 9 && s > 20 ? s - 10 : null, hint: small ? { t: 'frames', a, b } : a % 10 === 0 && b % 10 === 0 || b < 10 ? { t: 'line', from: a, jumps: overTen(a, b) } : { t: 'blocks', n: [a, b], op: '+', trade: a % 10 + b % 10 > 9, trade10: a > 99 && a % 100 + b % 100 > 99 }, how: addHow(a, b), ...(a && b ? { lo: 1 } : {}), ...extra });
  }
  // 53 + 8 is two friendly hops: to 60, then 1 more
  const overTen = (a, b) => b < 10 && a % 10 && a % 10 + b > 10 ? [10 - a % 10, b - 10 + a % 10] : jumps(b);
  function jumps(b, sign = 1) {
    const out = [];
    let r = b; while (r >= 100 && out.length < 6) { out.push(100 * sign); r -= 100; }
    while (r >= 10 && out.length < 9) { out.push(10 * sign); r -= 10; }
    if (r) out.push(r * sign);
    return out;
  }
  function sub(a, b, extra = {}) {
    const d = a - b, small = a <= 20;
    const flipped = a >= 20 && a % 10 < b % 10 ? Math.floor(a / 10) * 10 - Math.floor(b / 10) * 10 + (b % 10 - a % 10) : d + 2;
    return num(`${a}-${b}`, `${a} − ${b} = ?`, `${a} take away ${b}`, d,
      small ? [d - 1, d + 1, d + 2, a + b <= 20 ? a + b : d + 1] : [d + 10, d - 10, flipped, d + 1, d - 1],
      { must: a >= 20 && a % 10 < b % 10 ? flipped : null, hint: small ? { t: 'take', a, b } : upHops(a, b) ? { t: 'line', from: b, jumps: upHops(a, b), full: 1 } : { t: 'line', from: a, jumps: b === 9 ? [-10, 1] : subHops(a, b) }, how: subHow(a, b), ...extra });
  }
  function mul(a, b, extra = {}) {
    const p = a * b;
    return num(`${Math.min(a, b)}x${Math.max(a, b)}`, `${a} × ${b} = ?`, `${a} times ${b}`, p,
      [p + a, p - a, p + b, p - b, a + b > 5 ? a + b : p + 1], { must: rnd() < .7 ? a + b : null, hint: mulPic(a, b), how: mulHow(a, b), ...extra });
  }
  function div(d, q, extra = {}) {
    const n = d * q;
    return num(`${n}/${d}`, `${n} ÷ ${d} = ?`, `${n} divided by ${d}`, q, [q - 1, q + 1, q + 2, d], { lo: 1, hint: { t: 'array', r: q, c: d, split: true, tot: 1, ...(q > 5 && q < 10 ? { cut: 5 } : {}) }, how: q === 10 ? `10 groups of ${d} is ${n}, so 10` : q <= 5 ? `Count by ${d}s: ${Array.from({ length: q }, (_, i) => d * (i + 1)).join(', ')}. That is ${q} jumps` : `5 × ${d} = ${5 * d}, then ${q - 5} more ${q === 6 ? `${d}` : `${d}s`} gets to ${n}. 5 + ${q - 5} = ${q}`, ...extra });
  }
  const frac = (n, d) => `${n}/${d}`;
  const FN = { 2: 'halves', 3: 'thirds', 4: 'fourths', 5: 'fifths', 6: 'sixths', 8: 'eighths', 10: 'tenths' }, F1 = { 2: 'half', 3: 'third', 4: 'fourth', 5: 'fifth', 6: 'sixth', 8: 'eighth', 10: 'tenth' }, fnOf = (n, D) => `${n} ${n === 1 ? F1[D] : FN[D]}`;
  const THINGS = ['apples', 'shells', 'cookies', 'gems', 'berries', 'stars', 'acorns', 'fish'];
  const NAMES = ['Pip', 'Mossy', 'Zuzu', 'Biscuit', 'Tango', 'Fern'];

  // ---- THE LADDER, easiest first. need = right-ish answers before mastery is possible ----
  const SKILLS = [
    { id: 'count', name: 'Counting', g: 0, pre: [], gen(d) { const n = ri(3, lerp(6, 10, d)); return num(`c${n}`, 'How many?', 'How many are there?', n, [n - 1, n + 1, n + 2], { lo: 1, vis: { t: 'things', n, k: ri(0, 3) }, hint: { t: 'frames', a: n, b: 0 }, how: `Count each one just once: ${n}` }); } },
    { id: 'next', name: 'What comes next', g: 0, pre: [], gen(d) { const n = ri(2, lerp(8, 19, d)), up = rnd() < .65; const a = up ? n + 1 : n - 1; return num(`n${n}${up}`, up ? `What comes after ${n}?` : `What comes before ${n}?`, up ? `What number comes after ${n}?` : `What number comes before ${n}?`, a, [n, up ? n - 1 : n + 1, up ? n + 2 : Math.max(0, n - 2)], { hint: { t: 'line', from: n, jumps: [up ? 1 : -1] }, how: up ? `One more than ${n} is ${a}` : `One less than ${n} is ${a}` }); } },
    { id: 'big20', name: 'Bigger numbers', g: 0, pre: ['count'], gen(d) { const m = lerp(9, 20, d); const s = new Set(); while (s.size < 3) s.add(ri(1, m)); const c = [...s], a = Math.max(...c); return { key: `b${c.slice().sort().join()}`, q: 'Which is the MOST?', say: 'Which number is the most?', a, ch: c, typed: false, hint: { t: 'towers', n: c }, how: `${a} is the most` }; } },
    { id: 'add5', name: 'Adding to 5', g: 0, pre: ['next'], gen() { const s = ri(2, 5), a = ri(1, s - 1); return add(a, s - a); } },
    { id: 'sub5', name: 'Taking away from 5', g: 0, pre: ['add5'], gen() { const a = ri(2, 5); return sub(a, ri(1, a)); } },
    { id: 'shape', name: 'Shapes and sides', g: 0, pre: [], side: true, gen(d) { const n = ri(3, lerp(5, 8, d)), N = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon' }; if (d > .3 && rnd() < .4) { const [k, a] = pick([[3, 'triangle'], [4, 'square'], [5, 'pentagon'], [6, 'hexagon']]); return { key: `sN${k}`, q: 'What shape is this?', say: 'What shape is this?', a, ch: shuffle([a, ...shuffle(['triangle', 'square', 'pentagon', 'hexagon'].filter(x => x !== a)).slice(0, 2)]), typed: false, vis: { t: 'shape', n: k }, hint: { t: 'shape', n: k, count: true }, how: `${k} sides makes a ${a}` }; } return num(`sh${n}`, 'How many sides?', 'How many sides does it have?', n, [n - 1, n + 1, n + 2], { lo: 2, vis: { t: 'shape', n }, hint: { t: 'shape', n, count: true }, how: `Count each side once: ${n}. It is a ${N[n]}` }); } },
    { id: 'add10', name: 'Adding to 10', g: 1, pre: ['add5'], need: 8, gen(d) { const s = ri(6, lerp(8, 10, d)), a = ri(1, s - 1); return add(a, s - a); } },
    { id: 'bond10', name: 'Partners of 10', g: 1, pre: ['add10'], need: 8, gen(d) { const a = ri(1, 9), m = 10 - a, f = rnd() < .5; return num(`10~${a}`, f ? `${a} + ? = 10` : `? + ${a} = 10`, f ? `${a} plus what makes 10?` : `What plus ${a} makes 10?`, m, [m - 1, m + 1, a, m + 2], { hint: { t: 'frames', a, b: m, ghost: true }, how: m <= 5 ? `Start at ${a}, count up to 10: ${Array.from({ length: m }, (_, i) => a + i + 1).join(', ')}. That is ${m}` : `Count the empty spaces: ${5 - a} to fill the row, then 5 more. That is ${m}` }); } },
    { id: 'sub10', name: 'Taking away from 10', g: 1, pre: ['sub5', 'add10'], need: 8, gen(d) { const a = ri(6, 10); return sub(a, ri(1, a - 1)); } },
    { id: 'teen', name: 'Ten and some more', g: 1, pre: ['add10'], gen() { const b = ri(1, 9), f = rnd() < .6; return f ? add(10, b, { key: `t${b}`, how: `1 ten and ${nOf(b, 'one')} is ${10 + b}` }) : num(`T${b}`, `${10 + b} = 10 + ?`, `${10 + b} is 10 plus what?`, b, [b + 1, b - 1, 10 + b], { hint: { t: 'frames', a: 10, b, ghost: true }, how: `${10 + b} is 1 ten and ${nOf(b, 'one')}` }); } },
    { id: 'story10', name: 'Little stories', g: 1, pre: ['add10', 'sub5'], side: true, gen(d) { const w = pick(THINGS), n = pick(NAMES), a = ri(3, lerp(5, 7, d)), b = ri(1, Math.min(a - 1, 10 - a)); return rnd() < .5 ? num(`v+${a},${b}`, `${n} has ${a} ${w}. ${n} finds ${b} more. How many now?`, 0, a + b, [a + b - 1, a + b + 1, a - b || a], { hint: { t: 'frames', a, b }, how: `Put them together: ${a} + ${b} = ${a + b}` }) : num(`v-${a},${b}`, `${n} has ${a} ${w}. ${n} gives ${b} away. How many are left?`, 0, a - b, [a - b + 1, a - b - 1, a + b], { hint: { t: 'take', a, b }, how: `Some are gone, so fewer are left: ${a} − ${b} = ${a - b}` }); } },
    { id: 'makes', name: 'Same as', g: 1, pre: ['add10'], side: true, gen(d) { const s = ri(5, lerp(7, 10, d)), a = ri(1, s - 1), f = (x, y) => `${x}+${y}`, bad = shuffle([1, -1, 2, -2]), t = [f(a, s - a)]; for (const e of bad) { const x = ri(1, s - 1), y = s + e - x; if (y > 0 && t.length < 3 && !t.includes(f(x, y))) t.push(f(x, y)); } while (t.length < 3) t.push(f(s, t.length)); return { key: `=${s},${a}`, q: `Which one makes ${s}?`, say: `Which door makes ${s}?`, a: t[0], ch: shuffle(t), typed: false, hint: { t: 'frames', a, b: s - a }, how: `${a} and ${s - a} make ${s}` }; } },
    { id: 'ruler', name: 'Measuring', g: 1, pre: ['next'], side: true, minG: 1, gen(d) { const at = d < .5 ? 0 : ri(0, 3), n = ri(3, 9 - at); return num(`u${at},${n}`, 'How long is the worm?', 'How long is the worm?', n, [n + at !== n ? n + at : n + 1, n - 1, n + 1], { must: at ? n + at : null, lo: 1, vis: { t: 'ruler', at, n }, hint: { t: 'ruler', at, n, hops: true }, how: at ? `Start at ${at}, end at ${at + n}. Count the spaces: ${n}` : `It starts at 0 and ends at ${n}` }); } },
    { id: 'dbl', name: 'Doubles', g: 1, pre: ['add10'], gen(d) { const a = ri(d < .4 ? 2 : 3, lerp(6, 10, d)); return add(a, a); } },
    { id: 'add20', name: 'Adding to 20', g: 1, pre: ['bond10', 'teen', 'dbl'], need: 10, gen(d) { let a, b; do { a = ri(2, 9); b = ri(2, 9); } while (a + b <= 10 || (d < .5 && a + b > 15)); return add(a, b); } },
    { id: 'sub20', name: 'Taking away from 20', g: 1, pre: ['add20', 'sub10'], need: 10, gen(d) { let a, b; do { a = ri(11, lerp(15, 18, d)); b = ri(2, 9); } while (a - b > 10); return sub(a, b); } },
    { id: 'miss20', name: 'Mystery numbers', g: 1, pre: ['add20'], gen(d) { const a = ri(3, 9), m = ri(3, 9), s = a + m; return num(`m${a},${s}`, `${a} + ? = ${s}`, `${a} plus what makes ${s}?`, m, [m - 1, m + 1, s, m + 2], { must: rnd() < .8 ? s : null, hint: { t: 'bar', whole: s, parts: [a, '?'], sizes: [a, m] }, how: s > 10 ? `${a} + ${10 - a} = 10, then ${s - 10} more makes ${s}. ${10 - a} + ${s - 10} = ${m}` : `Start at ${a} and count up to ${s}: that is ${m} more, so ${a} + ${m} = ${s}` }); } },
    { id: 'three', name: 'Adding three numbers', g: 1, pre: ['add20'], gen(d) { const a = ri(2, 9), b = 10 - a, c = ri(1, lerp(5, 9, d)), L = shuffle([a, b, c]), s = 10 + c; return num(`3:${L}`, `${L.join(' + ')} = ?`, L.join(' plus '), s, [s - 1, s + 1, s - c, s + 2], { hint: { t: 'bar', whole: '?', parts: [a, b, c], sizes: [a, b, c] }, how: `Look for a ten: ${a} + ${b} = 10, then + ${c} = ${s}` }); } },
    { id: 'place2', name: 'Tens and ones', g: 1, pre: ['teen'], gen(d) { const t = ri(2, lerp(5, 9, d)), o = ri(1, 9), n = t * 10 + o; if (rnd() < .6) return num(`p${n}`, `${t} tens and ${nOf(o, 'one')} = ?`, `${t} tens and ${nOf(o, 'one')}`, n, [o * 10 + t, t + o, n + 10, n - 10], { must: o * 10 + t, vis: rnd() < .5 ? { t: 'blocks', n: [n] } : null, hint: { t: 'blocks', n: [n] }, how: `${t} tens is ${t * 10}, and ${nOf(o, 'one')} makes ${n}` }); return num(`P${n}`, `${n} = ${t * 10} + ?`, `${n} is ${t * 10} plus what?`, o, [t, o + 1, o * 10], { hint: { t: 'blocks', n: [n] }, how: `${n} is ${t} tens and ${nOf(o, 'one')}` }); } },
    { id: 'cmp100', name: 'Comparing to 100', g: 1, pre: ['place2', 'big20'], gen() { const t = ri(2, 9), o = ri(1, 9), s = new Set([t * 10 + o, o * 10 + t]); while (s.size < 3) s.add(ri(11, 99)); const c = shuffle([...s]), big = rnd() < .5, a = big ? Math.max(...c) : Math.min(...c); return { key: `B${big}${c.slice().sort().join()}`, q: big ? 'Which is the BIGGEST?' : 'Which is the SMALLEST?', say: big ? 'Which is the biggest?' : 'Which is the smallest?', a, ch: c, typed: false, hint: { t: 'towers', n: c }, how: `Look at the tens first. ${a}!` }; } },
    { id: 'skip', name: 'Skip counting', g: 1, pre: ['place2'], gen(d) { const by = pick(d < .4 ? [10, 5, 2] : [2, 5, 10, 5, 2, 3]), s = by * ri(0, 5), i = [0, 1, 2].map(k => s + by * k), a = s + by * 3; return num(`s${by},${s}`, `${i.join(', ')}, ?`, `${i.join(', ')}, what comes next?`, a, [a + 1, a - 1, a + by, i[2] + 1], { hint: { t: 'line', from: s, jumps: [by, by, by] }, how: `Counting by ${by}s: ${i[2]} + ${by} = ${a}` }); } },
    { id: 'tens', name: 'Adding tens', g: 1, pre: ['place2', 'add10'], gen(d) { const o = d < .4 ? 0 : ri(0, 9), a = ri(1, 6) * 10 + o, b = ri(1, Math.max(1, 9 - Math.floor(a / 10))) * 10; return rnd() < .65 ? add(a, b) : sub(a + b, b); } },
    { id: 'add2_1', name: 'Big plus little', g: 2, pre: ['tens', 'add20'], gen(d) { let a, b; do { a = ri(21, 89); b = ri(2, 9); } while (d < .4 ? a % 10 + b > 9 : a % 10 + b < 10); return add(a, b, {}); } },
    { id: 'coins', name: 'Counting money', g: 2, pre: ['skip'], gen(d) { const set = d < .4 ? [10, 5, 1] : [25, 10, 5, 1], c = Array.from({ length: ri(3, lerp(4, 6, d)) }, () => pick(set)).sort((x, y) => y - x); if (d >= .4 && c.filter(x => x === 25).length > 2) c.fill(10, 2); c.sort((x, y) => y - x); const a = c.reduce((x, y) => x + y, 0); let t = 0; return num(`$${c.join()}`, 'How many cents?', 'How many cents?', a, [a + 5, a - 5, a + 10, a - 1, c.length], { lo: 1, vis: { t: 'coins', c }, hint: { t: 'coins', c, sum: true }, how: `Biggest first: ${c.map(x => t += x).join(', ')}` }); } },
    { id: 'clock', name: 'Telling time', g: 1, pre: ['next'], side: true, minG: 1, gen(d) { const h = ri(1, 12), m = pick(d < .4 ? [0] : [0, 30, 30]), f = (H, M) => `${(H + 11) % 12 + 1}:${String(M).padStart(2, '0')}`; const a = f(h, m), wr = [f(h + 1, m), f(h + 11, m), m ? f(6, h * 5 % 60) : f(12, h * 5 % 60), f(h, m ? 0 : 30)].filter(x => x !== a); const w = [...new Set(wr)]; return { key: `k${a}`, q: 'What time is it?', say: 'What time is it?', a, ch: shuffle([a, ...shuffle(w).slice(0, 2)]), typed: false, vis: { t: 'clock', h, m }, hint: { t: 'clock', h, m, label: true }, how: m ? `The short hand is halfway past ${h}. The long hand on 6 means half past: ${a}` : `The short hand points to ${h}: ${a}` }; } },
    { id: 'add2', name: 'Two-digit adding', g: 2, pre: ['add2_1'], gen() { const at = ri(1, 6), bt = ri(1, 8 - at), ao = ri(1, 7), bo = ri(1, 9 - ao); return add(at * 10 + ao, bt * 10 + bo); } },
    { id: 'sub2_1', name: 'Big minus little', g: 2, pre: ['tens', 'sub20'], gen(d) { let a, b; do { a = ri(21, 89); b = ri(2, 9); } while (d < .4 ? a % 10 < b : a % 10 >= b); return sub(a, b); } },
    { id: 'add2r', name: 'Adding with trading', g: 2, pre: ['add2'], need: 8, gen() { let a, b; do { a = ri(15, 69); b = ri(15, 99 - a); } while (a % 10 + b % 10 < 10 || b < 11); return add(a, b); } },
    { id: 'sub2', name: 'Two-digit take away', g: 2, pre: ['sub2_1'], gen() { const a = ri(4, 9) * 10 + ri(4, 9), b = ri(1, Math.floor(a / 10) - 1) * 10 + ri(1, a % 10); return sub(a, b); } },
    { id: 'story1', name: 'Story problems', g: 2, pre: ['add20', 'sub20'], gen(d) { const w = pick(THINGS), n = pick(NAMES), hi = d < .4 ? 9 : 30, a = ri(5, hi), b = ri(3, Math.min(9, a - 1)), k = ri(0, d < .3 ? 2 : 4);
      // the same words, but the start or the change is the unknown: he has to picture the story, "more" does not mean add
      if (k === 3) return num(`w<${a},${b}`, `${n} had some ${w}, then found ${b} more. Now there are ${a + b}. How many at first?`, 0, a, [a + b + b, a + 1, a - 1], { must: a + b + b, hint: { t: 'bar', whole: a + b, parts: ['?', b], sizes: [a, b] }, how: `${a + b} now, and ${b} of them are new: ${a + b} − ${b} = ${a}` });
      if (k === 4) return num(`w>${a},${b}`, `${n} had ${a} ${w}, then found some more. Now there are ${a + b}. How many were found?`, 0, b, [a + b + a, b + 1, b - 1], { must: a + b + a, hint: { t: 'bar', whole: a + b, parts: [a, '?'], sizes: [a, b] }, how: `From ${a} up to ${a + b}: ${a + b} − ${a} = ${b}` });
      if (k === 0) return num(`w+${a},${b}`, `${n} has ${a} ${w} and finds ${b} more. How many now?`, 0, a + b, [a - b, a + b + 1, a + b - 1], { hint: { t: 'bar', whole: '?', parts: [a, b], sizes: [a, b] }, how: `Put the two parts together: ${a} + ${b} = ${a + b}` });
      if (k === 1) return num(`w-${a},${b}`, `${n} has ${a} ${w} and eats ${b}. How many are left?`.replace('eats', /gems|shells|stars|acorns/.test(w) ? 'loses' : 'eats'), 0, a - b, [a + b, a - b + 1, a - b - 1], { hint: { t: 'bar', whole: a, parts: [b, '?'], sizes: [b, Math.max(1, a - b)] }, how: `Some went, so the pile got smaller: ${a} − ${b} = ${a - b}` });
      const c = a + b; return num(`w?${a},${b}`, `${n} has ${c} ${w}. Zork has ${a}. How many more does ${n} have?`, 0, b, [c + a, b + 1, b - 1], { hint: { t: 'bar', whole: c, parts: [a, '?'], sizes: [a, b] }, how: `How many more: ${c} − ${a} = ${b}` }); } },
    { id: 'sub2r', name: 'Take away with trading', g: 2, pre: ['sub2', 'add2r'], need: 8, gen() { let a, b; do { a = ri(31, 95); b = ri(12, a - 5); } while (a % 10 >= b % 10); return sub(a, b); } },
    { id: 'groups', name: 'Equal groups', g: 2, pre: ['skip', 'dbl'], gen(d) { const g = ri(2, lerp(4, 5, d)), n = ri(2, lerp(4, 6, d)); return num(`g${g},${n}`, `${g} groups of ${n} = ?`, `${g} groups of ${n}`, g * n, [g + n, g * n + n, g * n - n, g * n + 1], { vis: { t: 'groups', g, n }, hint: { t: 'groups', g, n, count: true }, how: `Add ${n} again and again: ${Array.from({ length: g }, (_, i) => n * (i + 1)).join(', ')}` }); } },
    { id: 'x2510', name: 'Times 2, 5 and 10', g: 3, pre: ['groups'], need: 10, gen(d) { const a = pick([2, 5, 10]), b = ri(2, lerp(6, 10, d)); return rnd() < .5 ? mul(a, b) : mul(b, a); } },
    { id: 'place3', name: 'Hundreds', g: 2, pre: ['cmp100', 'add2'], gen() { const h = ri(1, 9), t = ri(0, 9), o = ri(1, 9), n = h * 100 + t * 10 + o; const k = ri(0, 2); if (k === 0) return num(`h${n}`, `${h * 100} + ${t * 10} + ${o} = ?`, `${h * 100} plus ${t * 10} plus ${o}`, n, [h * 100 + o * 10 + t, h * 1000 + t * 10 + o, n + 100, h * 10 + t + o], { hint: { t: 'blocks', n: [n] }, how: `${nOf(h, 'hundred')}, ${nOf(t, 'ten')}, ${nOf(o, 'one')}: ${n}` }); if (k === 1) return num(`h10${n}`, `${n} + 100 = ?`, `${n} plus 100`, n + 100, [n + 10, n + 1, n + 1000], { hint: { t: 'line', from: n, jumps: [100] }, how: `One more hundred: ${n + 100}` }); return num(`hd${n}`, `How many hundreds in ${n}?`, 0, h, [t, o, h + 1], { hint: { t: 'blocks', n: [n] }, how: `${n} has ${nOf(h, 'hundred')}, ${nOf(t, 'ten')} and ${nOf(o, 'one')}` }); } },
    { id: 'cmp3', name: 'Comparing to 1000', g: 2, pre: ['place3'], side: true, gen() { const h = ri(1, 8), t = ri(1, 8), o = ri(1, 8), c = shuffle([h * 100 + t * 10 + o, h * 100 + o * 10 + t === h * 100 + t * 10 + o ? h * 100 + t * 10 + o + 1 : h * 100 + o * 10 + t, (h - (h > 1 ? 1 : -1)) * 100 + 90 + o]), a = Math.max(...c); return { key: `C3${c}`, q: 'Which is the BIGGEST?', say: 'Which number is the biggest?', a, ch: c, typed: false, hint: { t: 'towers', n: c }, how: `Hundreds first, then tens, then ones: ${a}` }; } },
    { id: 'x34', name: 'Times 3 and 4', g: 3, pre: ['x2510'], need: 10, gen(d) { const a = pick([3, 4]), b = ri(2, lerp(6, 10, d)); return rnd() < .5 ? mul(a, b) : mul(b, a); } },
    { id: 'frac', name: 'Naming fractions', g: 3, pre: ['groups'], gen(d) { const D = pick(d < .4 ? [2, 3, 4] : [3, 4, 5, 6, 8]), n = ri(1, D - 1), a = frac(n, D); const w = [frac(D - n, D), frac(n, D - n || 1), frac(n, D + 1), frac(n + 1, D + 1)].filter(x => x !== a && !/\/1$/.test(x)); return { key: `f${a}`, q: 'How much is colored?', say: 'What fraction is colored in?', a, ch: shuffle([a, ...[...new Set(w)].slice(0, 2)]), typed: false, vis: { t: 'frac', f: [[n, D]], pie: rnd() < .5 }, hint: { t: 'frac', f: [[n, D]], label: true }, how: `${D} equal parts, ${n} colored: ${a}` }; } },
    { id: 'add3', name: 'Three-digit adding', g: 3, pre: ['place3', 'add2r'], gen(d) { const m = d < .4; let a, b; do { a = ri(110, 700); b = ri(m ? 20 : 105, m ? 90 : 290); } while (m && (a % 10 + b % 10 > 9)); return add(a, b); } },
    { id: 'sub3', name: 'Three-digit take away', g: 3, pre: ['add3', 'sub2r'], gen(d) { const a = ri(220, 950), b = d < .4 ? ri(2, 9) * 10 : ri(105, a - 60); return sub(a, b); } },
    { id: 'x69', name: 'Tough times tables', g: 3, pre: ['x34'], need: 14, gen(d) { const a = ri(6, 9), b = ri(d < .4 ? 3 : 6, 9); return rnd() < .5 ? mul(a, b) : mul(b, a); } },
    { id: 'div1', name: 'Sharing equally', g: 3, pre: ['x34'], need: 10, gen(d) { return div(pick([2, 5, 10, 3, 4]), ri(2, lerp(6, 10, d))); } },
    { id: 'miss_x', name: 'Mystery times', g: 3, pre: ['div1'], gen(d) { const a = ri(2, lerp(5, 9, d)), m = ri(2, 9); return num(`mx${a},${m}`, `${a} × ? = ${a * m}`, `${a} times what makes ${a * m}?`, m, [m + 1, m - 1, m + 2, a * m - a], { lo: 1, hint: { t: 'array', r: m, c: a, split: true, tot: 1 }, how: `Count by ${a}s: ${Array.from({ length: m }, (_, i) => a * (i + 1)).join(', ')}. That is ${m} jumps, so ${a} × ${m} = ${a * m}` }); } },
    { id: 'clock5', name: 'Time to 5 minutes', g: 2, pre: ['clock', 'skip'], side: true, gen() { const h = ri(1, 12), i = pick([1, 2, 3, 4, 5, 7, 8, 9, 10, 11]), m = i * 5, f = (H, M) => `${(H + 11) % 12 + 1}:${String(M).padStart(2, '0')}`, a = f(h, m), w = [...new Set([f(h + 1, m), f(h, i), f(i, h * 5 % 60), f(h, (m + 5) % 60)])].filter(x => x !== a); return { key: `K${a}`, q: 'What time is it?', say: 'What time is it?', a, ch: shuffle([a, ...shuffle(w).slice(0, 2)]), typed: false, vis: { t: 'clock', h, m }, hint: { t: 'clock', h, m, label: true }, how: `Long hand on ${i}: count by fives to ${m}. ${m >= 40 ? `Short hand is nearly at ${h % 12 + 1}, but not there yet, so it is still ${h}` : `Short hand is past ${h}`}: ${a}` }; } },
    { id: 'div2', name: 'Tough dividing', g: 3, pre: ['x69', 'miss_x'], need: 12, gen() { return div(ri(6, 9), ri(2, 9)); } },
    { id: 'fline', name: 'Fractions on a line', g: 3, pre: ['frac'], side: true, gen(d) { const D = pick(d < .4 ? [2, 3, 4] : [3, 4, 5, 6, 8]), n = ri(1, D - 1), a = frac(n, D), v = x => { const [p, q] = x.split('/'); return p / q; }, w = [frac(n, D + 1), frac(n + 1, D + 2), frac(n, D - 1), frac(D - n, D), n > 1 ? frac(n - 1, D) : frac(1, D + 2), n < D - 1 ? frac(n + 1, D) : frac(n + 1, D + 1), frac(n + 2, D + 2)].filter(x => v(x) < 1); return { key: `fl${a}`, q: 'Where is the frog?', say: 'What fraction is the frog on?', a, ch: rank3(a, w, v), typed: false, vis: { t: 'fline', n, d: D }, hint: { t: 'fline', n, d: D, count: true }, how: `${D} equal jumps to get to 1. The frog did ${n}: ${a}` }; } },
    { id: 'fcmp', name: 'Comparing fractions', g: 3, pre: ['frac'], gen(d) { let c; if (rnd() < .5) { const ds = shuffle([2, 3, 4, 6, 8]).slice(0, 3), n = 1; c = ds.map(D => [n, D]); } else { const D = pick([6, 8, 10]), ns = shuffle(Array.from({ length: D - 1 }, (_, i) => i + 1)).slice(0, 3); c = ns.map(n => [n, D]); } const s = c.slice().sort((x, y) => y[0] / y[1] - x[0] / x[1])[0]; return { key: `F${c.join(';')}`, q: 'Which is the BIGGEST piece?', say: 'Which fraction is the biggest?', a: frac(...s), ch: c.map(x => frac(...x)), typed: false, hint: { t: 'frac', f: c, label: true }, how: c[0][0] === 1 && c[1][0] === 1 ? `Fewer slices means bigger slices: ${frac(...s)}` : `Same size slices, so more slices wins: ${frac(...s)}` }; } },
    { id: 'story2', name: 'Times stories', g: 3, pre: ['div1', 'story1'], gen(d) { const w = pick(THINGS), g = ri(3, lerp(5, 9, d)), n = ri(3, lerp(5, 9, d)); if (rnd() < .5) return num(`W${g},${n}`, `${g} bags with ${n} ${w} each. How many ${w}?`, 0, g * n, [g + n, g * n - n, g * n + n], { hint: { t: 'array', r: g, c: n }, how: `${g} groups of ${n}: ${g} × ${n} = ${g * n}` }); return num(`V${g},${n}`, `${g * n} ${w} shared by ${g} friends. How many each?`, 0, n, [n + 1, n - 1, g * n - g], { lo: 1, hint: { t: 'array', r: g, c: n, split: true }, how: `Make equal groups: ${g * n} ÷ ${g} = ${n}` }); } },
    { id: 'round', name: 'Rounding', g: 3, pre: ['place3'], gen(d) { const h = d > .5 && rnd() < .5, u = h ? 100 : 10; let n; do n = h ? ri(110, 980) : ri(11, 199); while (n % u === 0); const a = Math.round(n / u) * u, o = a > n ? a - u : a + u; return num(`r${u},${n}`, `Round ${n} to the nearest ${u}`, 0, a, [o, a + u, h ? Math.round(n / 10) * 10 : a - 10], { must: o, hint: { t: 'near', n, lo: Math.floor(n / u) * u, hi: Math.floor(n / u) * u + u }, how: `${n} is closer to ${a} than to ${o}`.replace(/.*/, x => n % u === u / 2 ? `Exactly halfway rounds up: ${a}` : x) }); } },
    { id: 'x10s', name: 'Times big tens', g: 3, pre: ['x34', 'place3'], gen(d) { const a = ri(2, 9), b = ri(2, 9) * 10, t = d > .6 && rnd() < .5; const A = t ? a * 10 : a, p = A * b; return num(`z${A},${b}`, `${A} × ${b} = ?`, `${A} times ${b}`, p, [p / 10, p * 10, p + b, p - b], { hint: { t: 'line', from: 0, jumps: Array(Math.min(a, 9)).fill(b * (t ? 10 : 1)) }, how: `${a} × ${b / 10} = ${a * b / 10}, and ${t ? 100 : 10} times that is ${p}` }); } },
    { id: 'area', name: 'Area and edges', g: 3, pre: ['x34'], gen(d) { const w = ri(2, lerp(5, 9, d)), h = ri(2, lerp(4, 7, d)); if (rnd() < .6) return num(`A${w},${h}`, `How many squares fill it?`, 'What is the area?', w * h, [2 * (w + h), w + h, w * h + w], { must: 2 * (w + h), vis: { t: 'rect', w, h }, hint: { t: 'array', r: h, c: w, sq: true }, how: `${h} rows of ${w}: ${h} × ${w} = ${w * h}` }); return num(`E${w},${h}`, `How far around the edge?`, 'What is the distance all the way around?', 2 * (w + h), [w * h, w + h, 2 * (w + h) + 2], { must: w * h, vis: { t: 'rect', w, h }, hint: { t: 'rect', w, h, edge: true }, how: `${w} + ${h} + ${w} + ${h} = ${2 * (w + h)}` }); } },
    { id: 'fof', name: 'Fraction of a number', g: 4, pre: ['frac', 'div1'], gen(d) { const D = pick([2, 3, 4, 5]), k = ri(2, 8), n = d < .5 ? 1 : ri(1, D - 1), N = D * k, a = n * k; return num(`o${n},${D},${N}`, `${n}/${D} of ${N} = ?`, `${n} ${n > 1 ? FN[D] : FN[D].replace('halves', 'half').replace(/s$/, '')} of ${N}`, a, [k, N - a, a + 1, a + k, N / 2], { hint: { t: 'array', r: D, c: k, split: true, on: n }, how: `Share ${N} into ${D} equal groups: ${k} in each` + (n > 1 ? `. Take ${n} groups: ${a}` : '') }); } },
    { id: 'x2d1', name: 'Two-digit times', g: 4, pre: ['x69', 'x10s'], need: 8, gen(d) { let a; do a = ri(12, lerp(30, 80, d)); while (a % 10 === 0); const b = ri(2, lerp(5, 9, d)), t = a - a % 10, p = a * b; return num(`y${a},${b}`, `${a} × ${b} = ?`, `${a} times ${b}`, p, [p + 10, p - 10, t * b + a % 10, p + b], { hint: { t: 'areaModel', a: [t, a % 10], b }, how: `${t} × ${b} = ${t * b}, ${a % 10} × ${b} = ${a % 10 * b}. Together: ${p}` }); } },
    { id: 'feq', name: 'Twin fractions', g: 4, pre: ['fcmp', 'x34'], gen() { const [n, D] = pick([[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5]]), k = ri(2, D < 4 ? 4 : 3), a = n * k; return num(`e${n},${D},${k}`, `${n}/${D} = ?/${D * k}`, `${n} over ${D} equals what over ${D * k}?`, a, [a + 1, a - 1, n, n + D * k - D], { lo: 1, hint: { t: 'frac', f: [[n, D], [a, D * k]], label: false }, how: `Cut each piece in ${k}: ${n} × ${k} = ${a}` }); } },
    { id: 'order', name: 'What goes first', g: 4, pre: ['x34', 'add2'], gen(d) { const a = ri(2, 9), b = ri(2, 5), c = ri(2, 6), p = d > .4 && rnd() < .5; return p ? num(`O(${a},${b},${c}`, `(${a} + ${b}) × ${c} = ?`, `${a} plus ${b}, in parentheses, times ${c}`, (a + b) * c, [a + b * c, (a + b) * c + c, a * b * c], { must: a + b * c, hint: { t: 'array', r: c, c: a + b, vcut: a }, how: `Parentheses first: ${a + b} × ${c} = ${(a + b) * c}` }) : num(`O${a},${b},${c}`, `${a} + ${b} × ${c} = ?`, `${a} plus ${b} times ${c}`, a + b * c, [(a + b) * c, a + b + c, a + b * c + b], { must: (a + b) * c, hint: { t: 'plusGroups', a, g: b, n: c }, how: `Times goes first: ${b} × ${c} = ${b * c}. Then + ${a} = ${a + b * c}` }); } },
    { id: 'fadd', name: 'Adding fractions', g: 4, pre: ['feq'], gen() { const D = pick([4, 5, 6, 8, 10]), a = ri(1, D - 2), b = ri(1, D - 1 - a), s = a + b; if (rnd() < .6) return num(`j${a},${b},${D}`, `${a}/${D} + ${b}/${D} = ?/${D}`, `${fnOf(a, D)} plus ${fnOf(b, D)}. How many ${FN[D]}?`, s, [s + 1, s - 1, s + D, Math.abs(a - b)], { lo: 1, hint: { t: 'frac', f: [[a, D], [b, D]], label: true }, how: `The slices are the same size, so count them: ${a} + ${b} = ${s} ${FN[D]}` }); return { key: `j${a},${b},${D}`, q: `${a}/${D} + ${b}/${D} = ?`, say: `${fnOf(a, D)} plus ${fnOf(b, D)}`, a: frac(s, D), ch: shuffle([frac(s, D), ...shuffle([frac(s, 2 * D), frac(s + 1, D), frac(s - 1, D)]).slice(0, 2)]), typed: false, hint: { t: 'frac', f: [[a, D], [b, D]], label: true }, how: `The slices are the same size, so count them: ${s} ${FN[D]}` }; } },
    { id: 'rem', name: 'Leftovers', g: 4, pre: ['div2'], gen() { const D = ri(3, 9), q = ri(2, 9), r = ri(1, D - 1), n = D * q + r; return num(`R${n},${D}`, `${n} ÷ ${D}: how many LEFT OVER?`, `${n} divided by ${D}. How many are left over?`, r, [q, r + 1, r - 1, D - r], { hint: { t: 'left', d: D, q, r }, how: `${D} × ${q} = ${D * q}, and ${n} − ${D * q} = ${r} left over` }); } },
    { id: 'dec', name: 'Decimals', g: 4, pre: ['fadd', 'place3'], gen() { const a = ri(2, 9), b = ri(2, 9), f = x => (x / 10).toFixed(1); if (rnd() < .5) { const s = a + b; return { key: `D${a},${b}`, q: `${f(a)} + ${f(b)} = ?`, say: `${f(a)} plus ${f(b)}`, a: f(s), ch: rank3(f(s), [f(s - 1), f(s + 1), f(s + 10), f(s - 2)], x => +x, s >= 10 ? `0.${s}` : null), typed: false, hint: { t: 'tenths', n: [a, b] }, how: `${a} tenths + ${b} tenths = ${s} tenths = ${f(s)}` }; } const long = rnd() < .55, c = long ? [`0.${a}${b}`, `0.${a}`, rnd() < .5 ? `0.0${b}` : `0.${a - 1}9`] : [`0.${a}`, `0.0${b}`, `0.${Math.max(1, a - 1)}${b}`]; const [m, m2] = c.slice().sort((x, y) => y - x), hd = x => +(x[3] ?? 0); return { key: `DD${c}`, q: 'Which is the BIGGEST?', say: 'Which decimal is the biggest?', a: m, ch: shuffle(c), typed: false, hint: { t: 'tenths', n: c.map(Number).map(x => x * 10), cmp: c }, how: m[2] === m2[2] ? `${m} and ${m2} both have ${nOf(+m[2], 'tenth')}. ${m} has ${nOf(hd(m), 'hundredth')}, ${m2} has ${hd(m2) || 'none'}. So ${m}` : `${m} has ${nOf(+m[2], 'tenth')}. ${m2} has ${+m2[2] ? 'only ' + nOf(+m2[2], 'tenth') : 'no tenths'}. So ${m}` }; } },
    { id: 'x2d2', name: 'Monster multiplying', g: 5, pre: ['x2d1'], gen(d) { let a, b; do { a = ri(11, lerp(20, 45, d)); b = ri(11, lerp(15, 35, d)); } while (!(a % 10 && b % 10)); const p = a * b; return num(`Y${a},${b}`, `${a} × ${b} = ?`, `${a} times ${b}`, p, [p + 10, p - 10, p + a, (a - a % 10) * (b - b % 10) + (a % 10) * (b % 10)], { hint: { t: 'areaModel', a: [a - a % 10, a % 10], b: [b - b % 10, b % 10] }, how: `${a} × ${b - b % 10} = ${a * (b - b % 10)}, ${a} × ${b % 10} = ${a * (b % 10)}. Together: ${p}` }); } },
    { id: 'ldiv', name: 'Long dividing', g: 4, pre: ['div2', 'x2d1'], need: 8, gen(d) { const D = ri(2, lerp(5, 9, d)), t = ri(1, lerp(2, 5, d)) * 10, o = ri(1, 9), q = t + o, n = D * q; return num(`L${n},${D}`, `${n} ÷ ${D} = ?`, `${n} divided by ${D}`, q, [q + 10, q - 10, q + 1, q - 1, t], { lo: 1, hint: { t: 'areaModel', a: ['? tens', '? ones'], b: D, cells: [D * t, D * o] }, how: `${D} × ${t} = ${D * t}. ${n} − ${D * t} = ${D * o}, and ${D} × ${o} = ${D * o}. ${t} + ${o} = ${q}` }); } },
    { id: 'vol', name: 'Filling boxes', g: 5, pre: ['area', 'x2d1'], side: true, gen(d) { const l = ri(2, lerp(4, 6, d)), w = ri(2, 4), h = ri(2, lerp(3, 6, d)), a = l * w; return num(`bx${l},${w},${h}`, `A box is ${l} long, ${w} wide and ${h} high. How many cubes fill it?`, 0, a * h, [l + w + h, a + h, a * h + a, a * h - a], { must: a, vis: { t: 'box', l, w, h }, hint: { t: 'box', l, w, h, each: a }, how: `One layer is ${l} × ${w} = ${a} cubes. ${h} layers: ${h} × ${a} = ${a * h}` }); } },
    { id: 'fmix', name: 'Adding unlike fractions', g: 5, pre: ['fadd'], need: 8, gen() { const [b, D] = pick([[2, 4], [2, 6], [2, 8], [2, 10], [3, 6], [4, 8], [5, 10]]), k = D / b, n = ri(1, Math.min(b - 1, 3)), m = ri(1, Math.max(1, D - n * k - 1)), s = n * k + m; return num(`fm${n},${b},${m},${D}`, `${n}/${b} + ${m}/${D} = ?/${D}`, `${fnOf(n, b)} plus ${fnOf(m, D)}. How many ${FN[D]}?`, s, [n + m, s + 1, s - 1], { lo: 1, must: n + m, hint: { t: 'frac', f: [[n, b], [m, D]], cut: D, label: true }, how: `Make the slices match: ${n}/${b} = ${n * k}/${D}. Then ${n * k} + ${m} = ${s}` }); } },
    { id: 'dec2', name: 'Bigger decimals', g: 5, pre: ['dec', 'add2r'], gen(d) { const f = x => (x / 10).toFixed(1); let a, b; do { a = ri(12, lerp(40, 79, d)); b = ri(6, lerp(20, 60, d)); } while (!(a % 10 && b % 10) || d > .4 && a % 10 + b % 10 < 10); const minus = rnd() < .4, x = minus ? a + b : a, s = minus ? a : a + b, o = x % 10, q = b % 10, W = Math.floor(x / 10), B = Math.floor(b / 10), carry = minus ? o < q : o + q > 9;
      // The classic slip: whole numbers and tenths each worked out on their own (3.7 + 2.5 = 5.12).
      const must = carry ? minus ? `${W - B}.${q - o}` : `${W + B}.${o + q}` : null, sg = minus ? -1 : 1, first = minus ? o : 10 - o, hops = (carry && o ? [B * 10, first, q - first] : [B * 10, q]).filter(Boolean).map(v => v * sg); let at = x;
      return { key: `d2${minus}${a},${b}`, q: `${f(x)} ${minus ? '−' : '+'} ${f(b)} = ?`, say: `${f(x)} ${minus ? 'minus' : 'plus'} ${f(b)}`, a: f(s), ch: rank3(f(s), [f(s + 10), f(s - 10), f(s + 1), f(s - 1), f(s + 9)], Number, must), typed: false, hint: { t: 'line', from: x, jumps: hops, dec: true }, how: hops.map((v, k) => `${k ? 'then' : f(x)} ${v < 0 ? '−' : '+'} ${f(Math.abs(v))} = ${f(at += v)}`).join(', ') }; } },
    { id: 'puzzle', name: 'Undo puzzles', g: 5, pre: ['order', 'div2'], gen(d) { const a = ri(3, 9), m = ri(3, lerp(6, 12, d)), c = ri(2, lerp(9, 30, d)), minus = rnd() < .5 && a * m > c, s = minus ? a * m - c : a * m + c; return num(`un${a},${m},${minus ? -c : c}`, `${a} × ? ${minus ? '−' : '+'} ${c} = ${s}`, `${a} times what, ${minus ? 'minus' : 'plus'} ${c}, makes ${s}?`, m, [m - 1, m + 1, m + 2, s - a * m + m], { lo: 1, must: minus ? null : Math.round(s / a) === m ? m + 1 : Math.round(s / a), hint: minus ? { t: 'bar', whole: a * m, parts: [s, c], sizes: [s, c] } : { t: 'bar', whole: s, parts: [`${a} × ?`, c], sizes: [a * m, c] }, how: `Undo it from the end: ${s} ${minus ? '+' : '−'} ${c} = ${a * m}. Then ${a * m} ÷ ${a} = ${m}` }); } },
    { id: 'story3', name: 'Two-step stories', g: 4, pre: ['story2', 'order'], gen() { const w = pick(THINGS), n = pick(NAMES), g = ri(3, 8), k = ri(3, 8), e = ri(3, 12); if (rnd() < .5) return num(`X${g},${k},${e}`, `${n} has ${g} bags of ${k} ${w}, plus ${e} extra. How many in all?`, 0, g * k + e, [g * k, g + k + e, g * k - e, g * k + e + k], { hint: { t: 'bags', g, k, e }, how: `${g} × ${k} = ${g * k}, then + ${e} = ${g * k + e}` }); const E = Math.min(e, g * k - 1); return num(`Z${g},${k},${E}`, `${n} has ${g} bags of ${k} ${w} and gives away ${E}. How many left?`, 0, g * k - E, [g * k + E, g * k, g * k - E - k], { hint: { t: 'bags', g, k, e: -E }, how: `${g} × ${k} = ${g * k}, then − ${E} = ${g * k - E}` }); } },
  ];
  // The ladder is kept in difficulty order for placement: by grade, keeping the order above inside a grade.
  const ORDER = SKILLS.map((s, i) => ({ s, i })).sort((a, b) => a.s.g - b.s.g || a.i - b.i).map(x => x.s);
  const BY = Object.fromEntries(SKILLS.map(s => [s.id, s]));
  const IDX = Object.fromEntries(ORDER.map((s, i) => [s.id, i]));
  const START = Object.fromEntries(Object.entries({ 4: 'count', 5: 'big20', 6: 'add10', 7: 'sub20', 8: 'add2', 9: 'x2510', 10: 'x69', 11: 'fof' }).map(([k, v]) => [k, IDX[v]]));

  // Which skills can be typed on the keypad, and which are made of facts worth knowing one by one.
  const TYPABLE = {}, FACTS = {}, HOME = {};
  { let sd = 11; const keep = rnd; rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (const s of SKILLS) { let t = 0; const pool = new Set(), fact = ['add10', 'bond10', 'sub10', 'dbl', 'add20', 'sub20', 'x2510', 'x34', 'x69', 'div1', 'div2'].includes(s.id); for (let i = 0; i < (fact ? 900 : 12); i++) { const it = s.gen(i % 11 / 10); if (it.typed) t++; if (fact) pool.add(it.key); } TYPABLE[s.id] = t > 6; if (fact) { FACTS[s.id] = [...pool]; for (const k of pool) if (!HOME[k] || HOME[k] === 'dbl') HOME[k] = s.id; } }
    rnd = keep; }
  // 0..1: how many of a skill's facts he has got right (and none currently shaky)
  function coverage(S, id) { const pool = FACTS[id]; if (!pool) return 1; let ok = 0, bad = 0; for (const k of pool) { const f = S.facts[k]; if (f?.[0] >= 1) ok++; else if (f?.[0] < 0) bad++; } return bad ? Math.min(.5, ok / pool.length) : ok / pool.length; }
  let dayFn = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };
  const GAPS = [1, 3, 7, 16, 35, 70];      // days between reviews of something he knows

  const PLACE_LEN = 10, PLACE_MAX = 16;
  function fresh(age = 7) {
    const mu = START[Math.max(4, Math.min(11, age))];
    const post = ORDER.map((_, i) => Math.exp(-((i - mu) ** 2) / (2 * 6.5 ** 2)));
    post.push(post.at(-1) * .8);
    return { v: 1, q: 0, sk: {}, facts: {}, retry: [], acc: .8, missRun: 0, runOk: 0, best: 0, day: dayFn(), warm: [], rec: [], age, place: { n: 0, post, asked: [] } };
  }
  const sk = (S, id) => S.sk[id] ??= { p: .25, n: 0, ok: 0, h: '', m: 0, due: 0, iv: 12, cool: 0, ty: 0, day: dayFn(), gi: 0 };
  const isM = (S, id) => !!S.sk[id]?.m;
  const masteredCount = S => ORDER.filter(s => isM(S, s.id)).length;

  // ---- placement: a belief over "how far up the ladder", sharpened by every answer ----
  const PK = (L, i, g) => { const k = 1 / (1 + Math.exp(-(L - i - .5) / 1.3)); return g + (.95 - g) * k; };
  function placeUpdate(S, id, ok, g) {
    const i = IDX[id], P = S.place;
    let t = 0; P.post = P.post.map((w, L) => { const c = PK(L, i, g); const v = w * (ok ? c : 1 - c); t += v; return v; }).map(v => v / t);
    P.n++; P.asked.push(id); if (!ok) P.miss = (P.miss ?? 0) + 1;
    if (P.n >= PLACE_MAX || P.n >= PLACE_LEN && (P.miss ?? 0) > 1) finishPlacement(S);      // nearly all right? then look higher before settling
  }
  const quantile = (post, q) => { let c = 0, t = post.reduce((a, b) => a + b, 0); for (let i = 0; i < post.length; i++) if ((c += post[i] / t) >= q) return i; return post.length - 1; };
  function finishPlacement(S, at = quantile(S.place.post, .4)) {
    setLevel(S, at);
    S.place = null;
  }
  // Everything below the line is "probably known": it gets checked soon, and one slip re-opens it.
  // how: 'up' when he earned a jump (nothing above is touched), 'down' when he started too high (what he has shown himself stays).
  function setLevel(S, at, how) {
    ORDER.forEach((s, i) => {
      const k = sk(S, s.id), shown = k.m && k.prov !== 1; if (i >= at && (how === 'up' || how === 'down' && shown)) return; if (i >= at && shown) k.was = 1;
      if (i < at && shown) return;      // already shown or learned here: leave it
      if (i < at) { k.m = 1; k.p = Math.max(k.p, .9); k.due = S.q + 4 + (at - i) * 3; k.iv = 12; k.prov = k.was || k.md != null && k.md === dayFn() ? 2 : 1; k.was = 0; k.pv = 0; k.pk = ''; k.pt = 0; k.h = ''; k.day = dayFn(); }
      else { k.m = 0; k.p = i < at + 2 ? .4 : .25; k.n = 0; k.h = ''; k.cool = 0; k.ty = 0; }
    });
    S.check = how === 'down' ? (S.check ?? []).filter(c => isM(S, c.id)) : []; S.fresh = S.q + 40; S.fr = ''; S.easy = 0; S.best = Math.max(S.best, masteredCount(S));
  }

  // ---- choosing ----
  function frontier(S) {
    const all = ORDER.filter(s => !isM(S, s.id) && s.pre.every(p => isM(S, p)) && !(s.minG && masteredCount(S) < 8));
    const ready = all.filter(s => sk(S, s.id).cool <= S.q);
    return ready.length ? ready : all;
  }
  // One sum never nags: at most four showings in thirty questions, and after three misses in a day it rests while an easier one steps in.
  const tired = (S, key) => (S.facts[key]?.[7] ?? 0) > S.q || (S.rk ?? []).filter(k => k === key).length >= 4;
  // The stepping stone towards a times fact is the five-times fact beside it.
  const stone = (S, it) => { const m = it.key.match(/^(\d+)x(\d+)$/); if (m && +m[1] > 5) { const x = byKey(`5x${m[2]}`); if (x) return { ...x, scaffold: true }; } const e = make(S, it.skill, 0, it.key); return e.key === it.key ? null : { ...e, scaffold: !!e.hint && !e.vis }; };
  // Missed facts first, then ones he has never seen, then slow ones, then the rest.
  const weak = (S, it) => { const f = S.facts[it.key]; return f ? (f[0] < 0 ? -40 : f[0] * 10 - (f[2] ? 6 : 0)) - Math.min(30, S.q - f[1]) * .3 + (S.q - f[1] < 5 ? 100 : 0) + (tired(S, it.key) ? 300 : 0) : S.sk[HOME[it.key]]?.m && hard(it.key) ? -30 : -20; };
  // "Right but slow" facts come back after about 3, 8 and 18 questions. After one quick answer they wait for another day, and need one more.
  const AGAIN = [3, 8, 18], slowMs = S => (S.age ?? 7) <= 6 ? 8500 : S.age <= 8 ? 6000 : 5000;
  const nagging = S => { const out = []; for (const k in S.facts) { const f = S.facts[k], id = HOME[k]; if (id && (f[2] > 1 || f[2] === 1 && dayFn() > (f[4] ?? 0) || f[0] < 0) && S.sk[id] && (S.sk[id].m && !S.sk[id].prov || S.sk[id].n > 0) && S.q - f[1] >= AGAIN[Math.min(2, f[3] ?? 0)] && !tired(S, k)) out.push(k); } return out; };
  // Every fact in a mastered skill has its own calendar (facts he has met come first; one turn in four goes to a hard one he has not): 1, 3, 7, 16, 35, then 70 days between checks. Most overdue first; ones never seen count as due.
  function dueFacts(S) {
    let met = 0; const now = dayFn(), out = [], at = lvl(S), skip = {}; for (const id in FACTS) skip[id] = far(S, id, at); const some = rnd() < .1, drip = rnd() < .25; for (const k in HOME) { const h = S.sk[HOME[k]]; if (!h?.m) continue; const f = S.facts[k]; if (!f) { if (skip[HOME[k]] && !some && !(drip && hard(k))) continue; out.push([(drip && hard(k) ? 1e3 : 1) + rnd() * .4, k]); continue; } if (S.q - f[1] < 12 || tired(S, k)) continue; const late = (now - (f[4] ?? 0)) / GAPS[f[5] ?? 0]; if (late >= 1) { out.push([late, k]); met++; } }
    out.met = met; return out.sort((a, b) => b[0] - a[0]);
  }
  // A fact skill placement took for granted, twelve or more steps below what he is learning, is sampled instead of combed through:
  // ten different facts right and none wrong will do. One miss and every fact counts again.
  const lvl = S => { const f = frontier(S)[0]; return f ? IDX[f.id] : ORDER.length; };
  const far = (S, id, at = lvl(S)) => !!FACTS[id] && S.sk[id]?.prov !== 2 && (S.sk[id]?.prov === 1 || S.sk[id]?.smp) && at - IDX[id] >= 12 && !FACTS[id].some(k => S.facts[k]?.[0] < 0);
  // The sample is drawn from the hard facts (crossing ten, big times facts): that is where gaps hide. After it is passed, the hard ones he has not met keep trickling in.
  const hard = k => { const m = /^(\d+)([-+x/])(\d+)$/.exec(k); if (!m) return false; const a = +m[1], b = +m[3]; return m[2] === '+' ? a + b > 10 : m[2] === '-' ? a > 10 && b > a - 10 && b > 3 : m[2] === 'x' ? Math.max(a, b) > 5 && Math.min(a, b) > 2 : a / b > 5; };
  const enough = (S, id) => { if (coverage(S, id) >= .75) return true; if (!far(S, id)) return false; const ok = FACTS[id].filter(k => S.facts[k]?.[0] >= 1), H = FACTS[id].filter(hard); return ok.length >= Math.min(10, FACTS[id].length) && ok.filter(hard).length >= Math.min(8, H.length); };
  // The small sums the grown-ups' grids show, whether or not a skill drills them.
  const small = k => { const m = /^(\d+)([-+x/])(\d+)$/.exec(k); return !!m && +m[3] <= 10 && +m[1] <= { '+': 10, '-': 20, x: 10, '/': 100 }[m[2]]; };
  function byKey(key) { const id = HOME[key]; for (let i = 0; i < 500; i++) { const it = BY[id].gen(rnd()); if (it.key === key) { it.skill = id; return it; } } return null; }
  function make(S, id, d, not) {
    let bestIt = null, bw = 1e9;
    for (let i = 0; i < (FACTS[id] ? 14 : 6); i++) { const it = BY[id].gen(FACTS[id] ? (i % 3 ? Math.max(d, rnd()) : rnd()) : d); if (it.key === not && i < 5) continue; const w = weak(S, it) + rnd(); if (w < bw) { bw = w; bestIt = it; } }
    if (bestIt.say === 0) bestIt.say = bestIt.q;
    bestIt.skill = id;
    return bestIt;
  }
  // Call when a play session starts. After days away, knowledge has faded: check it, newest first.
  function wake(S) {
    const now = dayFn(), away = now - (S.day ?? now); S.day = now; if (away < 4 || S.place) return 0;
    const old = ORDER.filter(s => isM(S, s.id) && now - (S.sk[s.id].day ?? now) >= 3).reverse();
    for (const s of old) { const k = S.sk[s.id]; k.p = Math.max(.6, k.p - .03 * Math.min(10, away)); k.h = ''; }
    if (away >= 14) for (const s of old.slice(0, 12)) { const k = S.sk[s.id]; if (!k.prov) Object.assign(k, { prov: 2, md: now - 1, pv: 0, pk: '', pt: 0, due: S.q }); }      // after weeks away the newest skills have to be shown again
    S.warm = old.slice(0, 12).map(s => s.id); return away;
  }
  const needsTyped = (S, id) => TYPABLE[id] && (S.sk[id]?.ty ?? 0) < 2;
  const crowded = (S, id) => S.rec.filter(x => x === id).length >= 5;          // at most ~40% of the last 12
  const become = (S, T) => { for (const k of Object.keys(S)) delete S[k]; Object.assign(S, T); };
  // A question always comes. If a damaged save trips the picker, repair it and ask again; at worst, find his level afresh.
  function next(S, o) {
    try { return pickNext(S, o); } catch {}
    try { become(S, mend(S, S.age)); return pickNext(S, o); } catch {}
    become(S, { ...fresh(S.age), best: +S.best || 0 }); return pickNext(S, o);
  }
  function pickNext(S, { typedOnly = false } = {}) {
    S.rec ??= []; S.warm ??= []; S.rk ??= [];
    const done = it => { S.rec.push(it.skill); if (S.rec.length > 12) S.rec.shift(); S.rk.push(it.key); if (S.rk.length > 30) S.rk.shift(); return it; };
    if (S.place) {
      // Aim a little below the best guess so the first minutes feel good, lower still after misses.
      const mid = quantile(S.place.post, .5), n = S.place.n, ease = S.missRun >= 2 ? n < 8 ? 12 : 7 : S.missRun && n < 5 ? 7 : n >= PLACE_LEN ? 0 : n < 3 ? 4 : 3;
      let i = Math.max(0, Math.min(ORDER.length - 1, mid - ease + ri(0, 1)));
      for (let k = 0; k < 8 && (S.place.asked.slice(-3).includes(ORDER[i].id) || ((typedOnly || n < 3) && !TYPABLE[ORDER[i].id])); k++) i = Math.max(0, Math.min(ORDER.length - 1, i + (k % 2 ? k + 1 : -k - 1)));
      return done({ ...make(S, ORDER[i].id, .4), why: 'place' });
    }
    const okType = it => !typedOnly || it.typed;
    // He got stuck: look at the skill underneath, twice, before anything else.
    S.check = (S.check ?? []).filter(c => isM(S, c.id)); const c = S.check.find(c => c.due <= S.q && (!typedOnly || TYPABLE[c.id]));
    if (c) { const it = make(S, c.id, .6, c.key); if (okType(it)) return done({ ...it, why: 'check' }); }
    const r = S.retry.findIndex(r => r.due <= S.q && okType(r.it) && BY[r.it.skill]);
    if (r >= 0) { const [x] = S.retry.splice(r, 1); return done({ ...x.it, ch: shuffle(x.it.ch), why: 'retry' }); }
    const M = ORDER.filter(s => isM(S, s.id)), now = dayFn();
    if (S.warm.length && rnd() < .75) { const w = S.warm.findIndex(id => BY[id] && isM(S, id) && (!typedOnly || TYPABLE[id])); if (w >= 0) { const [id] = S.warm.splice(w, 1); const it = make(S, id, .6); if (okType(it)) return done({ ...it, why: 'review' }); } }
    if (rnd() < .2 && S.missRun < 2) { const n = nagging(S); if (n.length) { const it = byKey(n.length > 1 && rnd() < .7 ? n.sort((a, b) => S.facts[a][0] - S.facts[b][0] || S.facts[a][1] - S.facts[b][1])[0] : pick(n)); if (it) return done({ ...it, why: 'fluent' }); } }
    { const q = dueFacts(S); if (q.length && S.missRun < 2 && rnd() < Math.min(.4, (q.length > 40 ? .16 : .13) + q.met * .013)) { const it = byKey(q[ri(0, Math.min(5, q.length - 1))][1]); if (it && okType(it)) return done({ ...it, why: 'facts' }); } }
    if (typedOnly && rnd() < .5) { const w = ORDER.filter(s => { const k = S.sk[s.id]; return k?.m && k.prov && !k.pt && k.pv >= 1 && TYPABLE[s.id]; }); if (w.length) { const it = make(S, pick(w).id, .6); if (okType(it)) return done({ ...it, why: 'review' }); } }
    // Things without a number to type can only be proved at doors, so once learned they get asked a little more often.
    if (!typedOnly && rnd() < .12) { const w = M.filter(s => { const k = S.sk[s.id]; return k.prov === 2 && !TYPABLE[s.id] && now > (k.md ?? 0) && k.due <= S.q; }); if (w.length) return done({ ...make(S, pick(w).id, .7), why: 'review' }); }
    let F = frontier(S); { const held = S.check.map(c => c.up), G = F.filter(s => !held.includes(s.id)); if (G.length || M.length) F = G; }
    if (typedOnly) { const w = F.filter(s => needsTyped(S, s.id) && sk(S, s.id).p > .6); if (w.length && rnd() < .8) F = [w[0]]; }
    else { const w = F.filter(s => { const k = sk(S, s.id); return !(k.p >= .95 && k.n >= 6 && needsTyped(S, s.id) && coverage(S, s.id) >= .95); }); if (w.length) F = w; }   // only a typed answer is missing: leave it for the keypad
    const roomy = F.filter(s => !crowded(S, s.id)), late = s => { const k = sk(S, s.id); return Math.max(k.due <= S.q ? 1 : 0, (now - (k.day ?? now)) / GAPS[k.gi ?? 0]); };
    const due = M.filter(s => late(s) >= 1 && !crowded(S, s.id)).sort((a, b) => late(b) - late(a) || sk(S, a.id).due - sk(S, b.id).due);
    let id, why, d;
    const reviewP = !roomy.length ? 1 : S.acc < (S.q < (S.fresh ?? 0) ? .8 : .7) ? .45 : S.acc > .92 ? .12 : .25;
    for (let tries = 0; tries < 14; tries++) {
      if (S.missRun >= 2 && M.length && tries < 6) { id = pick(M.slice(-10)).id; why = 'confidence'; d = .2; }
      else if (M.length && (!F.length || (due.length || !roomy.length) && rnd() < reviewP)) { id = (due.length ? pick(due.slice(0, 4)) : pick(M.slice(-14))).id; why = 'review'; d = .7; }
      else { const f = (roomy.length ? roomy : F).slice(0, S.q < (S.fresh ?? 0) ? 2 : 4); id = (rnd() < .5 ? f[0] : pick(f)).id; why = 'learn'; const k = sk(S, id); d = Math.max(0, Math.min(1, (k.p - .3) * 1.5 + (S.acc - .8))); }
      const it = make(S, id, d);
      if (okType(it) || tries === 13) {
        const k = sk(S, id);
        // New or shaky skill: show the picture with the question, then fade it away.
        const scaffold = why === 'learn' && (k.n < 2 || k.p < .3) && it.hint && !it.vis;
        return done({ ...it, why, scaffold });
      }
    }
  }

  // ---- learning from an answer. ok = right on the FIRST try ----
  function answer(S, it, ok, o) { try { return mark(S, it, ok, o); } catch { become(S, mend(S, S.age)); return mark(S, it, ok, o); } }
  function mark(S, it, ok, { ms = 4000, typed = false } = {}) {
    S.q++;
    S.acc = S.acc * .9 + (ok ? .1 : 0);
    S.missRun = ok ? 0 : S.missRun + 1;
    S.runOk = ok ? S.runOk + 1 : 0;
    // Facts are tracked one by one. Slow but right stays in rotation; he never sees a clock.
    if (it.bridge) { if (S.sk[it.skill] && !S.place && !isM(S, it.skill)) { const k = S.sk[it.skill]; k.p = Math.max(.05, Math.min(.9, k.p + (ok ? .04 : -.02))); } return {}; }   // a bridge can be built by trying things out: practice, not proof
    const slow = ms > slowMs(S), f = S.facts[it.key] ??= [0, 0, 0]; if (f[2] === true) f[2] = 1; f[0] = ok ? Math.min(slow ? 2 : 5, f[0] + 1) : typed ? -2 : -1; f[1] = S.q; f[4] ??= 0; f[5] ??= 0; const today = dayFn(), last = f[10] ?? f[4], later = today > last; f[10] = today;      // f[4] may be set back to bring a fact up sooner, f[10] is the day he really last had it
    if (later) f[6] = 0; if (!ok) { f[6] = (f[6] ?? 0) + 1; if (f[6] >= 3) f[7] = S.q + 25; } f[3] = ok && !slow ? 0 : Math.min(2, (f[2] > 0 ? f[3] ?? 0 : -1) + 1); if (ok) { f[2] = slow ? 2 : f[2] === 1 && !later ? 1 : Math.max(0, (f[2] ?? 0) - 1); if (today - last >= GAPS[f[5]] && !slow) f[5] = Math.min(GAPS.length - 1, f[5] + 1); } else f[5] = 0; if (!ok) { f[7] ??= 0; f[8] = 2; f[9] = today; } else if (f[8] > 0) f[8] = today > f[9] ? 0 : it.why === 'retry' ? f[8] : f[8] - 1; f[4] = today;
    // One-off questions are forgotten after a while. Number facts (HOME) never are: they carry his review dates and the grown-ups' grids.
    const odd = Object.keys(S.facts).filter(k => !HOME[k] && !small(k)); if (odd.length > 450) for (const k of odd.sort((a, b) => S.facts[a][1] - S.facts[b][1]).slice(0, 200)) delete S.facts[k];
    if (!ok && S.retry.length < 6) {
      // Missed twice more? The same sum again would only nag. An easier one like it comes instead, with its picture showing.
      let r = { ...it, scaffold: false }; if (f[6] >= 3 || tired(S, it.key)) { S.retry = S.retry.filter(x => x.it.key !== it.key); r = f[6] <= 3 ? stone(S, it) : null; }
      if (r) S.retry.push({ due: S.q + ri(2, 4), it: r });
    }
    // One fact forgotten in something he had learned: its neighbours are looked at soon too.
    if (!ok && it.why !== 'retry' && FACTS[it.skill] && isM(S, it.skill)) { const ns = it.key.match(/\d+/g); for (const k of FACTS[it.skill]) { const g = S.facts[k]; if (k !== it.key && g && k.match(/\d+/g).some(n => ns.includes(n))) g[4] = Math.min(g[4] ?? 0, today - GAPS[g[5] ?? 0] * 2); } }
    // A plain record for the grown-ups: the last 12 first tries of each skill. Stepping back never wipes it, retries never sweeten it.
    if (it.why !== 'retry') { const L = (S.log ??= {})[it.skill] ??= ['', 0]; L[0] = (L[0] + (ok ? 1 : 0)).slice(-12); L[1] = S.q; }
    const g = typed ? .06 : .34;
    if (S.place) { placeUpdate(S, it.skill, ok, g); return S.place ? {} : { placed: true }; }
    // Started far too high (a grown-up's pick, or lucky guesses)? Come down several steps at once instead of one by one.
    if (S.q < (S.fresh ?? 0)) { S.fr = ((typeof S.fr === 'string' ? S.fr : '') + (ok ? 1 : 0)).slice(-15); const bad = S.fr.slice(-9).replace(/1/g, '').length; if ((S.fr.length === 15 && S.fr.replace(/0/g, '').length <= 6 || S.fr.length >= 9 && bad >= 7) && lvl(S) > 0) { setLevel(S, Math.max(0, lvl(S) - 6), 'down'); S.retry = []; return { down: it.skill }; }
      // Everything new is easy? Then he belongs higher: three steps up, and what was skipped is checked along the way. A fact family is only passed once he has shown a third of it without a miss,
      // and nothing he has been getting wrong is passed at all. Two or three questions on each skipped skill come next, and one miss there opens it again.
      if (it.why === 'learn') { S.easy = ok ? (+S.easy || 0) + 1 : 0; const from = lvl(S), wall = ORDER.findIndex((s, i) => !isM(S, s.id) && (sk(S, s.id).h.includes('0') || sk(S, s.id).nj || sk(S, s.id).cool > S.q || FACTS[s.id] && !(coverage(S, s.id) >= .3 && !FACTS[s.id].some(k => S.facts[k]?.[0] < 0)))), to = Math.min(from + 3, ORDER.length - 1, wall < 0 ? 999 : wall); if (S.easy >= 8 && to > from && !(S.check ?? []).some(c => c.j)) { const passed = ORDER.slice(0, to).filter(s => !isM(S, s.id)); setLevel(S, to, 'up'); S.check = passed.map(s => ({ id: s.id, up: s.id, left: 2, due: S.q, key: '', j: 1 })); return {}; } } }
    const k = sk(S, it.skill), was = k.m, skill = BY[it.skill];
    k.n++; if (ok) k.ok++; if (ok && typed) k.ty = (k.ty ?? 0) + 1;
    k.h = (k.h + (ok ? 1 : 0)).slice(-12);
    if (!(ok && it.why === 'retry')) {                    // getting the same question right a minute later proves little
      const G = it.scaffold ? Math.max(g, .5) : g;        // so does getting it right with the picture showing
      const post = ok ? k.p * .92 / (k.p * .92 + (1 - k.p) * G) : k.p * .1 / (k.p * .1 + (1 - k.p) * (1 - g));
      k.p = Math.min(.995, post + (1 - post) * (ok ? .1 : .04));
    }
    const ck = S.check?.find(c => c.id === it.skill); if (ck && it.why !== 'retry') { if (!ok && !ck.x && !ck.j) { ck.x = 1; ck.left++; } ck.left--; ck.due = S.q + 2; ck.key = it.key; if (ck.left <= 0) S.check = S.check.filter(c => c !== ck); }
    const out = {};
    if (was) {
      const now = dayFn(), gone = now - (k.day ?? now);
      if (ok) { k.due = S.q + k.iv; k.iv = Math.min(500, k.iv * 2.2);
        // "Assumed" becomes "mastered" on real evidence: different questions in a row, one of them typed if it can be, and more of them for facts and door-only skills.
        // Something just learned (prov 2) has to be shown again on a later day. For facts, three quarters of them must have been right, and none shaky.
        if (k.prov && !(k.prov === 2 && now <= (k.md ?? 0))) { if (k.pk !== it.key && it.why !== 'retry') { k.pv = (k.pv ?? 0) + (typed ? 2 : 1); if (typed) k.pt = 1; } k.pk = it.key; if (k.pv >= (FACTS[it.skill] || !TYPABLE[it.skill] ? 5 : k.prov === 2 ? 4 : 3) && (k.pt || !TYPABLE[it.skill]) && (!FACTS[it.skill] || enough(S, it.skill))) { if (FACTS[it.skill] && coverage(S, it.skill) < .75) k.smp = 1; k.prov = 0; k.pv = 0; } else k.due = S.q + 6; }
        if (gone >= GAPS[k.gi ?? 0]) k.gi = Math.min(GAPS.length - 1, (k.gi ?? 0) + 1); k.day = now; }
      else { k.due = S.q + 3; k.iv = 12; k.gi = 0; k.pv = 0; k.pk = ''; k.pt = 0; if (!k.prov && !FACTS[it.skill]) { k.prov = 2; k.md = now; } }
      // Something he knew has slipped? Two other facts from the same family come within a few questions, so a forgotten family is noticed at once.
      if (!ok && FACTS[it.skill] && it.why !== 'retry' && !(S.check ?? []).some(c => c.id === it.skill || c.j) && (S.check ?? []).length < 5) { (S.check ??= []).push({ id: it.skill, up: it.skill, left: 2, due: S.q + 2, key: it.key }); }
      // One slip is a slip. Two misses in the last three checks means it needs teaching again.
      if ([...k.h.slice(-3)].filter(c => c === '0').length >= 2 || !ok && ck?.j) { if (ck?.j) { k.nj = 1; S.check = S.check.filter(c => c !== ck); } k.m = 0; k.n = 0; k.h = ''; k.ty = 0; k.p = .4; out.down = it.skill; }
    } else {
      const full = skill.need ?? (TYPABLE[it.skill] ? 6 : 9), fast = S.runOk >= 8 && !k.h.includes('0'), need = Math.ceil(full * (fast ? .5 : 1)), recent = k.h.slice(-need), right = [...recent].filter(c => c === '1').length;
      if (k.p >= .95 && k.n >= Math.min(need, 12) && right / recent.length >= .8 && (!TYPABLE[it.skill] || k.ty >= (fast ? 1 : 2)) && coverage(S, it.skill) >= (fast ? .9 : .96)) {
        k.m = 1; k.h = ''; k.day = k.md = dayFn(); k.prov = 2; k.pv = 0; k.pk = ''; k.pt = 0; k.gi = 0; k.due = S.q + 10; k.iv = 24; out.up = it.skill;
        const m = masteredCount(S); if (m > S.best) { S.best = m; out.newBest = true; }
      } else {
        const last = k.h.slice(-5); if ([...k.h.slice(-3)].filter(c => c === '0').length >= 2) k.was = 0;      // no longer something he has shown
        if (last.length >= 4 && [...last].filter(c => c === '0').length >= 3) {      // stuck: step back
          k.cool = S.q + 12; k.h = ''; k.p = .25;
          const pre = skill.pre.map(p => [p, sk(S, p)]).sort((a, b) => a[1].p - b[1].p)[0];
          if (pre && pre[1].m) { Object.assign(pre[1], { due: S.q, iv: 12 }); (S.check ??= []).push({ id: pre[0], up: it.skill, left: 2, due: S.q + 1, key: '' }); S.check = S.check.slice(-5); out.check = pre[0]; }   // check the skill underneath right away: miss both looks there and it is taught again
        }
      }
    }
    return out;
  }

  // While still finding his level, go by the current best guess.
  const known = S => { if (!S.place) return id => isM(S, id); const at = quantile(S.place.post, .4); return id => IDX[id] < at; };

  // ---- bridge: planks that must add up to exactly the gap. Difficulty follows mastered skills ----
  function bridge(S) {
    const m = known(S);
    let kind = 'to5', id = 'add5';
    if (m('add5')) [kind, id] = ['to10', 'bond10'];
    if (m('bond10')) [kind, id] = ['to20', 'add20'];
    if (m('add20') && m('tens')) [kind, id] = ['to100', 'tens'];
    if (m('add2r')) [kind, id] = ['two', 'add2r'];
    if (m('fcmp') && rnd() < .4) [kind, id] = ['frac', 'feq'];
    let target, sol, label = String;
    if (kind === 'to5') { target = ri(5, 6); const a = ri(1, target - 1); sol = [a, target - a]; }
    if (kind === 'to10') { target = rnd() < .6 ? 10 : ri(7, 9); const a = ri(1, target - 1); sol = [a, target - a]; }
    if (kind === 'to20') { target = ri(12, 20); const a = ri(4, 9), b = ri(2, Math.min(9, target - a - 1)); sol = target - a <= 10 ? [a, target - a] : [a, b, target - a - b]; }
    if (kind === 'to100') { target = rnd() < .5 ? 100 : ri(6, 9) * 10; const a = ri(1, target / 10 - 2) * 10, b = ri(1, (target - a) / 10 - 1) * 10; sol = [a, b, target - a - b]; }
    if (kind === 'two') { target = ri(61, 99); const a = ri(12, target - 30), b = ri(8, target - a - 8); sol = [a, b, target - a - b]; }
    if (kind === 'frac') { target = 8; sol = pick([[4, 2, 2], [4, 3, 1], [6, 2], [2, 2, 4], [4, 2, 1, 1]]); label = n => ({ 1: '1/8', 2: '1/4', 3: '3/8', 4: '1/2', 5: '5/8', 6: '3/4', 8: '1' })[n]; }
    const pieces = [...sol];
    const step = kind === 'to100' ? 10 : 1;
    let guard = 0;
    while (pieces.length < (kind === 'to5' ? 4 : 5) && guard++ < 50) { const x = Math.max(step, pick(sol) + pick([-2, -1, 1, 2]) * step); if (x < target && !pieces.includes(x) && (kind !== 'frac' || x <= 6)) pieces.push(x); }
    return { skill: id, target, pieces: shuffle(pieces), sol, label, targetLabel: label(target), key: `br${target}:${sol}`, kind };
  }
  // ---- grow gates: which door makes the crew biggest? Always uses the real crew size ----
  function grow(S, crew) {
    const m = known(S);
    const opt = [];
    const plus = n => ({ t: `+${n}`, v: crew + n }), times = n => ({ t: `×${n}`, v: crew * n });
    if (m('x34') && crew < 60) opt.push(times(3), plus(Math.max(2, crew * 2 + pick([-6, -3, 4, 7]))));
    else if (m('dbl') && crew < 120) opt.push(times(2), plus(Math.max(2, crew + pick([-5, -3, -2, 3, 4, 6]))));
    else { const a = ri(2, m('add10') ? 12 : 6); let b; do b = ri(1, m('add10') ? 15 : 8); while (b === a); opt.push(plus(a), plus(b)); }
    if (opt[0].v === opt[1].v) opt[1] = plus(opt[1].v - crew + 1);
    return shuffle(opt);
  }

  function report(S) {
    return ORDER.map(s => { const k = S.sk[s.id], h = k?.h ?? ''; return { id: s.id, name: s.name, g: s.g, state: !k || (!k.n && !k.m) ? 'new' : k.m ? (k.prov === 2 ? 'soon' : k.prov ? 'placed' : 'known') : 'learning', slow: !!FACTS[s.id] && !!k?.m && FACTS[s.id].filter(f => S.facts[f]?.[2] > 0).length > FACTS[s.id].filter(f => S.facts[f]).length * .4, facts: (k?.prov === 1 || k?.m && k.smp && coverage(S, s.id) < 1) && FACTS[s.id] ? [FACTS[s.id].filter(f => S.facts[f]).length, FACTS[s.id].length] : null, p: k?.p ?? 0, n: k?.n ?? 0, ok: k?.ok ?? 0, rn: h.length, rok: [...h].filter(c => c === '1').length, ln: S.log?.[s.id]?.[0].length ?? 0, lok: [...S.log?.[s.id]?.[0] ?? ''].filter(c => c === '1').length }; });

  }
  // What to practise together: skills he keeps missing, worst first, and what the game is doing about each.
  function tricky(S, n = 4) {
    return report(S).filter(r => r.ln >= 4 && r.lok / r.ln < .7 && r.state !== 'known' && !(S.log[r.id][0].length > 5 && S.log[r.id][0].slice(-5).replace(/0/g, '').length >= 4)).sort((a, b) => a.lok / a.ln - b.lok / b.ln || b.ln - a.ln).slice(0, n).map(r => { const pre = BY[r.id].pre.find(p => !isM(S, p)); return { ...r, back: r.state === 'learning' && pre ? BY[pre].name : '' }; });
  }
  // For the grown-ups page: each fact is new, shaky, slow or solid.
  function factGrid(S, op) {
    const A = op === 'x' || op === '/' ? [2, 3, 4, 5, 6, 7, 8, 9] : [1, 2, 3, 4, 5, 6, 7, 8, 9], key = { '+': (a, b) => `${Math.min(a, b)}+${Math.max(a, b)}`, x: (a, b) => `${Math.min(a, b)}x${Math.max(a, b)}`, '-': (a, b) => `${a + b}-${a}`, '/': (a, b) => `${a * b}/${a}` }[op];
    return A.map(a => A.map(b => { const f = S.facts[key(a, b)]; return { a, b, v: op === '+' ? a + b : op === 'x' ? a * b : op === '-' ? a + b : a * b, s: !f ? 'new' : f[0] < 0 || f[8] > 0 ? 'shaky' : f[2] ? 'slow' : f[0] >= 2 ? 'solid' : 'ok' }; }));
  }
  // The handful worth asking about in the car.
  const NICE = { '+': '+', '-': '−', x: '×', '/': '÷' };
  function nags(S, n = 5) { return Object.entries(S.facts).filter(([k, f]) => HOME[k] && (f[0] < 0 || f[8] > 0 || f[2] > 0) && /^\d+[-+x/]\d+$/.test(k)).sort((a, b) => (b[1][8] > 0) - (a[1][8] > 0) || a[1][0] - b[1][0] || b[1][1] - a[1][1]).slice(0, n).map(([k]) => k.replace(/[-+x/]/, c => ` ${NICE[c]} `)); }
  // Bring a save from an older version up to date: unknown skills go, missing fields get defaults.
  function mend(S, age) {
    const base = fresh(age); if (!S || typeof S !== 'object') return base; const out = { ...base, ...S, age };
    out.log = Object.fromEntries(Object.entries(out.log && typeof out.log === 'object' ? out.log : {}).filter(([id, L]) => BY[id] && Array.isArray(L) && typeof L[0] === 'string' && /^[01]{1,12}$/.test(L[0]) && isFinite(L[1])));
    for (const k of ['sk', 'facts']) if (!out[k] || typeof out[k] !== 'object') out[k] = {};
    for (const id of Object.keys(out.sk)) if (!BY[id] || typeof out.sk[id]?.p !== 'number') delete out.sk[id]; else { const d = { p: .25, n: 0, ok: 0, h: '', m: 0, due: 0, iv: 12, cool: 0, ty: 0, day: dayFn(), gi: 0 }, k = out.sk[id] = { ...d, ...out.sk[id] }; for (const q in d) if (typeof k[q] !== typeof d[q] || typeof k[q] === 'number' && !isFinite(k[q])) k[q] = d[q]; k.p = Math.max(0, Math.min(1, k.p)); k.gi = Math.max(0, Math.min(GAPS.length - 1, Math.floor(k.gi))); if (!/^[01]*$/.test(k.h)) k.h = ''; }
    for (const f of Object.values(out.facts)) if (Array.isArray(f)) for (let i = 0; i < f.length; i++) f[i] ??= 0;      // older saves wrote gaps as null
    for (const k of Object.keys(out.facts)) if (!Array.isArray(out.facts[k]) || !out.facts[k].every(v => typeof v === 'number' && isFinite(v) || typeof v === 'boolean') || out.facts[k].length < 2) delete out.facts[k];
    out.retry = (Array.isArray(out.retry) ? out.retry : []).filter(r => r?.it && BY[r.it.skill] && typeof r.due === 'number' && Array.isArray(r.it.ch) && r.it.ch.length === 3 && r.it.ch.includes(r.it.a) && typeof r.it.q === 'string' && typeof r.it.how === 'string'); out.warm = (Array.isArray(out.warm) ? out.warm : []).filter(id => BY[id]); out.rec = Array.isArray(out.rec) ? out.rec.filter(x => BY[x]) : []; out.rk = Array.isArray(out.rk) ? out.rk.filter(x => typeof x === 'string').slice(-30) : [];
    for (const f of Object.values(out.facts)) { f[2] = +f[2] || 0; f[5] = Math.max(0, Math.min(GAPS.length - 1, Math.floor(f[5] ?? 0))); } out.check = (Array.isArray(out.check) ? out.check : []).filter(c => c && BY[c.id] && BY[c.up] && typeof c.left === 'number' && typeof c.due === 'number').slice(0, 5);
    for (const k of ['q', 'acc', 'missRun', 'runOk', 'best']) if (typeof out[k] !== 'number' || !isFinite(out[k])) out[k] = base[k];
    if (typeof out.day !== 'number' || !isFinite(out.day)) out.day = dayFn(); if (out.place && !(Array.isArray(out.place.post) && out.place.post.length === ORDER.length + 1 && out.place.post.every(v => typeof v === 'number' && isFinite(v) && v >= 0) && out.place.post.some(v => v > 0) && Array.isArray(out.place.asked) && typeof out.place.n === 'number' && out.place.n < PLACE_MAX)) out.place = Object.keys(out.sk).length ? null : base.place;
    return out;
  }
  return { SKILLS, ORDER, BY, IDX, TYPABLE, FACTS, fresh, next, answer, bridge, grow, report, tricky, factGrid, nags, coverage, frontier, setLevel, wake, mend, masteredCount, finishPlacement, PLACE_LEN, setRandom: f => rnd = f, setDay: f => dayFn = f, ri, pick, shuffle, mulHow, addHow };
})();
if (typeof module !== 'undefined') module.exports = Engine;
