// Mi actividad de GitHub como comida para los koi del portafolio.
// Motor de los koi: ascii-animals, MIT (ver LICENSE-ascii-animals.txt).
// Uso: node make.mjs [usuario] [salida.webp]     (GITHUB_TOKEN es opcional)
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

const USER = process.argv[2] ?? process.env.GITHUB_REPOSITORY_OWNER ?? 'FelipeBeltranING';
const OUT = process.argv[3] ?? 'dist/koi-activity.webp';
const W = 1000, H = 198, DPR = 1.5, FPS = 15, SUB = 4, EAT = 20, END = 28, BASE = 118;
const PITCH = 18, TILE = 14, X0 = 24, Y0 = 46;
const GREENS = [null, '#24523a', '#3b8a5c', '#5dbb80', '#7ee0a1'], GLYPH = ['', '.', ':', '+', '#'];

// ── contribuciones ──
async function fromApi() {
    const query = 'query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{weeks{contributionDays{date weekday contributionLevel}}}}}}';
    const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'koi-activity' }, body: JSON.stringify({ query, variables: { u: USER } }) });
    const j = await r.json(), weeks = j.data?.user?.contributionsCollection.contributionCalendar.weeks;
    if (!weeks) throw new Error('GitHub no devolvió contribuciones: ' + JSON.stringify(j.errors ?? j.message));
    const L = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
    return weeks.flatMap((w, i) => w.contributionDays.map(d => ({ date: d.date, week: i, row: d.weekday, level: L.indexOf(d.contributionLevel) })));
}
async function days() {
  if (process.env.GITHUB_TOKEN) try { return await fromApi(); } catch (e) { console.warn('API:', e.message, '→ uso el calendario público'); }
  const html = await (await fetch(`https://github.com/users/${USER}/contributions`)).text();
  const out = [...html.matchAll(/<td[^>]*data-date="([^"]+)"[^>]*>/g)].map(([td, date]) => ({ date, week: +td.match(/data-ix="(\d+)"/)[1], row: new Date(date + 'T00:00Z').getUTCDay(), level: +td.match(/data-level="(\d)"/)[1] }));
  if (!out.length) throw new Error('No encontré el calendario de ' + USER);
  return out;
}
const all = (await days()).sort((a, b) => a.date < b.date ? -1 : 1);
const cells = all.map(d => ({ ...d, x: X0 + d.week * PITCH + PITCH / 2, y: Y0 + d.row * PITCH + PITCH / 2, eaten: Infinity }));
const active = cells.filter(c => c.level > 0);

// ── motor original del portafolio, con un "document" mínimo ──
let seed = 20261216; Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647;   // siempre el mismo nado
const relList = { supports: () => true };
globalThis.document = { documentElement: { lang: 'en', dataset: {} }, createElement: t => t === 'canvas' ? createCanvas(1, 1) : { relList }, querySelector: () => null, querySelectorAll: () => [] };
const { Render, Sim, KOI, KINDS, hash, drawKoi, foodOf } = await import('./species.js');
for (const w of [600, 700]) if (!GlobalFonts.register(readFileSync(new URL(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`, import.meta.url)), 'JetBrains Mono')) throw new Error('No cargó la fuente');

const tuning = { ...KOI.defaults, direction: 24, foodRange: 260, grip: 3.2, separation: 500 };
const pond = { ...KOI, drawAll: (s, pen) => { for (const c of s.creatures) drawKoi(c, pen, s); } };   // la comida la dibujo yo
const sim = new Sim(pond, tuning, 0); sim.resize(W, H); sim.base = BASE; sim.populate = () => {}; sim.passed = () => false;
const idFor = (kind, n = 0) => { for (let i = 1; ; i++) if (KINDS[Math.floor(hash(i, 7, 3) * KINDS.length)] === kind && n-- === 0) return i; };
const school = [
  { kind: 'kohaku', roll: 1, x: -70, y: 150, at: .2 }, { kind: 'ogon', roll: .86, x: 300, y: 270, at: .8 },
  { kind: 'sanke', roll: .95, x: 640, y: 275, at: .3 }, { kind: 'chagoi', roll: .8, x: -70, y: 60, at: 2.2 },
  { kind: 'showa', roll: .97, x: 900, y: 280, at: 1.2 }, { kind: 'kohaku', n: 1, roll: .84, x: 470, y: 275, at: 2.6 },
  { kind: 'ogon', n: 1, roll: .9, x: 780, y: 275, at: 3.6 },
];
const food = foodOf(sim);
for (const c of active) food.push({ x: c.x, y: c.y, vx: 0, vy: 0, born: 1e9, cell: c });   // born enorme: no caduca

const canvas = createCanvas(1, 1), r = new Render(canvas, tuning);
r.setFontFamily('"JetBrains Mono"'); r.setAnimal(pond, tuning); r.setTheme('dark'); r.resize(W, H, DPR);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const labels = []; all.forEach(d => { const m = +d.date.slice(5, 7) - 1; if (d.date.endsWith('-01') && X0 + d.week * PITCH < W - 40) labels.push([MONTHS[m], X0 + d.week * PITCH + 2]); });
const trail = r.drawTrail.bind(r);
r.drawTrail = t => {
  const g = r.ctx; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '600 12px "JetBrains Mono"'; g.fillStyle = '#77756f';
  for (const [m, x] of labels) g.fillText(m, x, 28);
  g.textAlign = 'center'; g.font = '700 10px "JetBrains Mono"';
  for (const c of cells) {
    const back = END - 5 + c.week / 53 * 3;                       // el año vuelve a brotar de izquierda a derecha
    const k = t < c.eaten ? 1 : Math.max(1 - (t - c.eaten) / .2, Math.min(1, Math.max(0, (t - back) / .5)));
    const x = c.x - TILE / 2, y = c.y - TILE / 2;
    g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(x, y, TILE, TILE);
    if (!c.level || k <= 0) continue;
    const s = TILE * k; g.fillStyle = GREENS[c.level]; g.fillRect(c.x - s / 2, c.y - s / 2, s, s);
    if (k > .8) { g.fillStyle = 'rgba(7,8,11,.6)'; g.fillText(GLYPH[c.level], c.x, c.y + .5); }
  }
  trail(t);
};

const N = END * FPS, shots = [];
let left = 0;
const step = dt => {
  for (const f of school) if (!f.in && sim.time >= f.at) {
    f.in = true; const c = { id: idFor(f.kind, f.n), roll: f.roll, x: f.x, y: f.y, vx: 0, vy: 0, bias: 0, startledUntil: 0, heading: f.y > H ? -1.2 : 0 };
    c.depth = sim.depthOf(f.roll); c.span = BASE * c.depth; const k = pond.create(c, sim); pond.enter(k, sim); sim.insert(k);
  }
  if (sim.time > EAT) food.length = 0;
  const before = new Set(food); sim.step(dt);
  // la boca es más ancha que un punto: también cuenta lo que roza la cabeza
  for (const c of sim.creatures) for (let i = food.length - 1; i >= 0; i--) if (Math.hypot(food[i].x - c.x, food[i].y - c.y) < 13) food.splice(i, 1);
  for (const f of before) if (!food.includes(f) && sim.time <= EAT) { f.cell.eaten = sim.time; sim.events.push({ x: f.x, y: f.y, radius: 1, amount: .35 }); }
  const gone = c => sim.time > EAT && (c.x > W + c.span * 1.3 || c.x < -c.span * 1.3 || c.y < -c.span * 1.3 || c.y > H + c.span * 1.3);
  sim.creatures = sim.creatures.filter(c => !gone(c)); left = sim.creatures.length;
};
for (let i = 0; i < N; i++) {
  r.render(sim, 1 / FPS);
  const g = r.ctx; g.setTransform(1, 0, 0, 1, 0, 0);
  shots.push(Buffer.from(g.getImageData(0, 0, canvas.width, canvas.height).data.buffer));
  for (let k = 0; k < SUB; k++) step(1 / FPS / SUB);
}
const eaten = active.filter(c => c.eaten < Infinity).length;
console.log({ dias: cells.length, activos: active.length, comidos: eaten, pecesAlFinal: left, cuadros: N });
mkdirSync(dirname(OUT), { recursive: true });
const w = canvas.width, h = canvas.height;
// esquinas redondeadas, como los otros paneles
const mask = createCanvas(w, h), mg = mask.getContext('2d'); mg.beginPath(); mg.roundRect(0, 0, w, h, 20 * DPR); mg.fill();
const alpha = mg.getImageData(0, 0, w, h).data;
for (const s of shots) for (let y = 0; y < h; y++) { if (y > 33 && y < h - 33) continue; for (const x0 of [0, w - 33]) for (let x = x0; x < x0 + 33; x++) { const p = (y * w + x) * 4 + 3; s[p] = alpha[p]; } }
if (process.env.HOJA) { const pick = [0, 2, 5, 9, 13, 17, 20, 22.5, 25, 26, 27, 27.9].map(t => shots[Math.min(N - 1, Math.round(t * FPS))]); await sharp(Buffer.concat(pick), { raw: { width: w, height: h * pick.length, channels: 4 } }).resize(1000).png().toFile(process.env.HOJA); }
await sharp(Buffer.concat(shots), { raw: { width: w, height: h * N, channels: 4, pageHeight: h }, limitInputPixels: false }).webp({ quality: 62, effort: 4, loop: 0, delay: Array(N).fill(Math.round(1000 / FPS)) }).toFile(OUT);
console.log(OUT);
