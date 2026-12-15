// film.js · «Тәуелсіздікке 35 жыл» интросы — 1080×1920, 15 с, 96 BPM (бит = 0.625 с, такт = 2.5 с).
// Бір постер қабат-қабат басылады; батыр барысымен бөлек қабат боп ұшып келіп, 10.0 с-та регистрге түседі.
import { makeTextures, paperSheet, ink, wipeRegion, wipeFront, squeegee, screenFrame, inkFinish, bandSteps,
  polyPath, circlePath, ringPath, rectPath, ridgeLine, clamp, lerp, hash, mulberry } from './engine/silk.js';

export const W = 1080, H = 1920, DUR = 15.0, BPM = 96, BEAT = 60 / BPM;
const M = 40;                                   // қағаз жиегі
const ART = [M, M, W - 2 * M, H - 2 * M];
const PAL = { sky: '#00AFCA', sky1: '#BFE6EE', mtn: '#6F97A8', stone: '#D8C49A', dark: '#143746', gold: '#F5B820', paper: '#F3EAD6' };
const FD = 'Oswald', FL = 'Montserrat';

// ---------- уақыт сызығы (бәрі осыдан оқиды) ----------
// pull: [t0, t1, box, angle(rad), dir]
const PULLS = {
  sky1:   [0.30, 1.25, [M, M, W - 2 * M, 1300], -0.06],
  sky2:   [1.30, 2.50, [M, M, W - 2 * M, 1300], 0.05],
  sun:    [3.125, 3.75, [M, 270, W - 2 * M, 580], -0.05],
  mtn:    [3.75, 4.375, [M, 800, W - 2 * M, 520], 0.04],
  mtnLit: [4.10, 4.6875, [M, 800, W - 2 * M, 520], 0.04],
  trees:  [4.375, 5.00, [M, 1150, W - 2 * M, 300], -0.04],
  stone:  [5.00, 5.625, [M, 690, W - 2 * M, 930], 0.03],
  shade:  [5.625, 5.9375, [M, 690, W - 2 * M, 930], 0.03],
  header: [10.00, 10.9375, [M, 110, W - 2 * M, 180], 0, 'right'],
  band:   [11.00, 11.5625, [M, 1540, W - 2 * M, 340], 0.02],
  it35:   [11.5625, 11.875, [M, 1560, 520, 300], 0, 'right'],
  itYear: [11.875, 12.1875, [560, 1560, 480, 160], 0, 'right'],
  itCity: [12.1875, 12.50, [560, 1720, 480, 140], 0, 'right'],
};
const SCREEN = { down: [0.0, 0.30], lift: [2.55, 2.95] };
const LAND = 10.0, FLY0 = 6.0;
const FLAPS = [6.25, 6.875, 7.5, 8.125, 8.75];   // қанат қағудың төменгі соққылары (≈ бит бойынша)
const WET = 0.45;                                 // жаңа бояу жылтыры сөнетін уақыт

const prog = (name, t) => { const p = PULLS[name]; return clamp((t - p[0]) / (p[1] - p[0])); };

// ---------- дыбыс оқиғалары (mix.py оқиды) ----------
export const EV = [];
EV.push({ t: 0.0, type: 'screen_drop' });
for (const [k, p] of Object.entries(PULLS)) {
  EV.push({ t: p[0], type: k.startsWith('it') ? 'stamp' : 'pull', name: k, dur: +(p[1] - p[0]).toFixed(3) });
  EV.push({ t: p[1], type: 'hit', name: k });
}
EV.push({ t: SCREEN.lift[0], type: 'screen_lift' });
FLAPS.forEach(t => EV.push({ t, type: 'flap' }));
EV.push({ t: LAND, type: 'snap' });
EV.sort((a, b) => a.t - b.t);

// ---------- көмекшілер ----------
function orient(pts) { let s = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return s < 0 ? pts.slice().reverse() : pts; }
function smooth(pts, p = new Path2D()) {          // жабық Catmull-Rom → Безье, сағат тілімен
  pts = orient(pts); const n = pts.length;
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n], d = pts[(i + 2) % n];
    p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  p.closePath(); return p;
}
const poly = (pts, p = new Path2D()) => { pts = orient(pts); pts.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); return p; };
const circ = (x, y, r, p = new Path2D()) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, Math.PI * 2); p.closePath(); return p; };
const ell = (x, y, rx, ry, a, p = new Path2D()) => { p.moveTo(x + rx * Math.cos(a), y + rx * Math.sin(a)); p.ellipse(x, y, rx, ry, a, 0, Math.PI * 2); p.closePath(); return p; };
function band(pts, w0, w1, p = new Path2D()) {   // қисық бойымен жалпақ жолақ (тек құйма, сызық емес)
  const L = [], R = [];
  pts.forEach((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const w = lerp(w0, w1, i / (pts.length - 1)) / 2; L.push([q[0] + nx * w, q[1] + ny * w]); R.push([q[0] - nx * w, q[1] - ny * w]); });
  return smooth([...L, ...R.reverse()], p);
}
const R2 = (seed, amp) => [(hash(seed * 3.1 + 1) - .5) * 2 * amp, (hash(seed * 7.7 + 1.3) - .5) * 2 * amp];
const rotM = (box, ang) => { const cx = box[0] + box[2] / 2, cy = box[1] + box[3] / 2; return new DOMMatrix().translate(cx, cy).rotate(ang * 180 / Math.PI).translate(-cx, -cy); };
function pullClip(name, t, seed) {
  const p = prog(name, t); if (p >= 1) return null;
  const [, , box, ang, dir = 'down'] = PULLS[name];
  const big = [box[0] - 200, box[1] - 60, box[2] + 400, box[3] + 120];
  const out = new Path2D(); out.addPath(wipeRegion(big, dir, p, seed, 34, 6), rotM(box, ang)); return out;
}
function pullBlade(name, t) {
  const p = prog(name, t); if (p <= 0 || p >= 1) return null;
  const [, , box, ang, dir = 'down'] = PULLS[name];
  const big = [box[0] - 200, box[1] - 60, box[2] + 400, box[3] + 120], m = rotM(box, ang);
  const f = wipeFront(big, dir, p, 34), T = (x, y) => { const q = m.transformPoint(new DOMPoint(x, y)); return [q.x, q.y]; };
  if (dir === 'right') { const a = T(f, box[1] - 30), b = T(f, box[1] + box[3] + 30), o = T(0, 0), d = T(1, 0); return { a, b, lead: [d[0] - o[0], d[1] - o[1]], p }; }
  const a = T(box[0] - 40, f), b = T(box[0] + box[2] + 40, f), o = T(0, 0), d = T(0, 1);
  return { a, b, lead: [d[0] - o[0], d[1] - o[1]], p };
}
const wet = (name, t) => clamp(1 - (t - PULLS[name][1]) / WET);
function wetGloss(ctx, path, k, rule = 'nonzero') {
  if (k <= 0) return; ctx.save(); ctx.globalAlpha = .13 * k; ctx.fillStyle = '#ffffff'; ctx.fill(path, rule); ctx.restore();
}

// ---------- сахна геометриясы (постер бірлігі = пиксель) ----------
const SUN = [540, 640];
const G = {};
function buildScene() {
  // Алатау: жотасы, қар бөрiктері (басылмаған қағаз), күн жақ беткейлері
  const ridge = ridgeLine([M - 20, 1010], [W - M + 20, 990], 260, 7, 35);
  const peaks = [[150, 870], [330, 905], [520, 850], [700, 915], [900, 860], [1020, 935]];
  const rp = ridge.map(([x, y]) => { let yy = y; for (const [px, py] of peaks) { const d = Math.abs(x - px); yy = Math.min(yy, py + d * 0.95 + (hash(x * .37) - .5) * 14); } return [x, Math.min(yy, 1060)]; });
  G.mtn = polyPath([...rp, [W - M + 20, 1320], [M - 20, 1320]]);
  G.snow = new Path2D(); G.lit = new Path2D();
  for (const [px, py] of peaks) {
    const s = 70 + hash(px) * 20, j = (k) => (hash(px + k) - .5) * 18;
    poly([[px, py - 2], [px + s * .95, py + s], [px + s * .6, py + s * .78 + j(1)], [px + s * .3, py + s * 1.05 + j(2)], [px, py + s * .8 + j(3)], [px - s * .35, py + s * 1.0 + j(4)], [px - s * .7, py + s * .82 + j(5)], [px - s * .95, py + s]], G.snow);
    poly([[px - 1, py + 2], [px - s * 1.6, py + s * 1.55], [px - s * .9, py + s * 2.3], [px - s * .25, py + s * 1.6], [px - s * .05, py + s * .9]], G.lit);
  }
  // аспан қабаттары қарды да қағаз күйінде қалдырады
  G.sky1 = rectPath(M, M, W - 2 * M, 1300);
  G.sky2 = new Path2D(); G.sky2.rect(M, M, W - 2 * M, 520); G.sky2.addPath(bandSteps(M, W - 2 * M, 560, 940, 6, 0));
  // күн: диск + 32 сәуле + екі сақина
  const [sx, sy] = SUN; G.sun = new Path2D();
  circ(sx, sy, 92, G.sun);
  for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, da = Math.PI / 32 * .55; poly([[sx + Math.cos(a - da) * 110, sy + Math.sin(a - da) * 110], [sx + Math.cos(a) * 196, sy + Math.sin(a) * 196], [sx + Math.cos(a + da) * 110, sy + Math.sin(a + da) * 110]], G.sun); }
  G.sunRings = [ringPath(sx, sy, 214, 228), ringPath(sx, sy, 244, 252)];
  // шыршалар қатары
  G.trees = new Path2D(); const r = mulberry(4);
  G.trees.rect(M, 1330, W - 2 * M, 120);
  for (let x = M - 10; x < W - M + 30; x += 46 + r() * 14) {
    const h = 150 + r() * 90, base = 1360 + r() * 20, w = 30 + r() * 10, pts = [[x, base - h]];
    const tiers = 5;
    for (let k = 1; k <= tiers; k++) { const yy = base - h + h * k / tiers, ww = w * k / tiers + 6; pts.push([x + ww, yy + 4], [x + ww * .45, yy - 6]); }
    pts.push([x + 6, base + 10], [x - 6, base + 10]);
    for (let k = tiers; k >= 1; k--) { const yy = base - h + h * k / tiers, ww = w * k / tiers + 6; pts.push([x - ww * .45, yy - 6], [x - ww, yy + 4]); }
    poly(pts, G.trees);
  }
  // алаң, тұғыр, стела (тас бояу)
  G.stone = new Path2D();
  poly([[M, 1430], [W - M, 1430], [W - M, 1560], [M, 1560]], G.stone);
  poly([[392, 1410], [688, 1410], [700, 1440], [380, 1440]], G.stone);     // баспалдақ
  poly([[300, 1440], [780, 1440], [800, 1470], [280, 1470]], G.stone);
  poly([[440, 1325], [640, 1325], [650, 1410], [430, 1410]], G.stone);      // тұғыр
  poly([[480, 878], [600, 878], [606, 906], [474, 906]], G.stone);          // капитель
  poly([[508, 906], [572, 906], [592, 1325], [488, 1325]], G.stone);        // діңгек
  poly([[420, 852], [680, 852], [664, 878], [436, 878]], G.stone);
  // көлеңке беттер + алаң жолдары (тау бояуы)
  G.shade = new Path2D();
  poly([[540, 906], [572, 906], [592, 1325], [540, 1325]], G.shade);
  poly([[540, 1325], [640, 1325], [650, 1410], [540, 1410]], G.shade);
  poly([[590, 878], [606, 878], [606, 906], [590, 906]], G.shade);
  poly([[540, 870], [680, 852], [664, 878], [540, 878]], G.shade);
  poly([[540, 1440], [800, 1470], [780, 1440]], G.shade);
  poly([[380, 1440], [700, 1440], [688, 1430], [392, 1430]], G.shade);
  for (let k = -6; k <= 6; k++) { if (k === 0) continue; const x0 = 540 + k * 26, x1 = 540 + k * 150; poly([[x0 - 2.5, 1470], [x0 + 2.5, 1470], [x1 + 6, 1560], [x1 - 6, 1560]], G.shade); }
  poly([[M, 1502], [W - M, 1502], [W - M, 1508], [M, 1508]], G.shade);
  // жолақтағы ұсақ белгі: стеланың ою бөлігі (қою)
  G.stelaDark = new Path2D();
  for (let i = 0; i < 2; i++) poly([[505 - i, 930 + i * 22], [575 + i, 930 + i * 22], [575 + i, 935 + i * 22], [505 - i, 935 + i * 22]], G.stelaDark);

  // ---------- батыр мен барыс (жергілікті координат: табаны y=0, басы солға) ----------
  const L = [[-118, -132], [-95, -140], [-70, -120], [-20, -112], [40, -114], [90, -106], [110, -86], [106, -58], [100, -30], [98, 0], [74, 0], [76, -36], [40, -54],
    [-20, -56], [-48, -42], [-50, 0], [-80, 0], [-82, -42], [-94, -74], [-112, -94], [-138, -100], [-148, -112], [-136, -127]];
  G.leo = smooth(L);
  poly([[-122, -128], [-110, -154], [-98, -134]], G.leo);                        // құлақ
  band([[96, -96], [134, -88], [156, -60], [150, -26], [166, -6], [184, -14], [186, -30]], 24, 18, G.leo);   // құйрық
  poly([[66, -60], [80, -56], [90, 0], [70, 0]], G.leo);                         // арғы аяқтар
  poly([[-70, -60], [-56, -56], [-60, 0], [-74, 0]], G.leo);
  G.leoDark = new Path2D();
  { const rs = mulberry(12); for (let k = 0; k < 34; k++) { const x = -70 + rs() * 165, y = -104 + rs() * 46, r = 2.2 + rs() * 2; if (y > -60 + Math.abs(x) * .05) continue; for (let j = 0; j < 3; j++) { const a = j * 2.1 + rs(); ell(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r, r * .75, r * .5, a, G.leoDark); } } }
  [[130, -84, 3], [148, -64, 3], [150, -40, 3], [152, -18, 3]].forEach(([x, y, r]) => ell(x, y, r * 1.6, r, .8, G.leoDark));
  ell(-128, -116, 5, 3, -.2, G.leoDark);                                         // көз
  poly([[-148, -112], [-140, -112], [-142, -106]], G.leoDark);                   // мұрын
  poly([[66, -60], [80, -56], [90, 0], [70, 0]], G.leoDark);                     // арғы аяқтар көлеңкеде
  poly([[-70, -60], [-56, -56], [-60, 0], [-74, 0]], G.leoDark);
  // батыр (өз координатасында салып, кейін үлкейтіп арқаға қоямыз)
  const RM = new DOMMatrix().translate(40, -108).scale(1.35).translate(-12, 112);
  G.man = new Path2D();
  poly([[-6, -242], [36, -242], [50, -158], [-20, -158]], G.man);                // шапан
  poly([[-12, -160], [4, -160], [2, -112], [-12, -112]], G.man);                 // аяқтар
  poly([[22, -160], [38, -160], [36, -112], [22, -112]], G.man);
  circ(15, -258, 15, G.man);                                                     // бас
  band([[-2, -234], [-26, -258], [-48, -290]], 13, 10, G.man);                   // көтерілген қол
  circ(-50, -294, 8, G.man);
  band([[34, -234], [46, -206], [50, -180]], 12, 10, G.man);
  G.manDark = new Path2D();
  poly([[-12, -198], [44, -198], [45, -190], [-13, -190]], G.manDark);          // белбеу
  poly([[18, -242], [36, -242], [50, -158], [18, -158]], G.manDark);            // оң жақ көлеңке
  poly([[22, -160], [38, -160], [36, -112], [22, -112]], G.manDark);
  poly([[-14, -124], [4, -124], [6, -112], [-16, -112]], G.manDark);            // етік
  poly([[2, -262], [6, -264], [7, -258], [2, -257]], G.manDark);
  { const a = G.man, b = G.manDark; G.man = new Path2D(); G.man.addPath(a, RM); G.manDark = new Path2D(); G.manDark.addPath(b, RM); }
  G.helmet = new Path2D();
  smooth([[-6, -262], [36, -262], [30, -284], [22, -318], [16, -352], [10, -320], [2, -288]], G.helmet);
  poly([[-10, -268], [40, -268], [40, -260], [-10, -260]], G.helmet);
  { const a = G.helmet; G.helmet = new Path2D(); G.helmet.addPath(a, RM); }
  // қанаттар (жергілікті: түбі 0,0)
  G.wing = smooth([[0, 0], [-10, -60], [14, -132], [62, -190], [122, -228], [112, -190], [138, -182], [118, -150], [140, -136], [116, -108], [130, -90], [104, -68], [110, -48], [82, -30], [72, -8], [36, 4]].map(([x, y]) => [-x * 1.15, y * 1.2]));
  G.wingSlits = new Path2D();
  [[[40, -40], [96, -60]], [[40, -70], [110, -110]], [[44, -104], [114, -158]], [[48, -138], [108, -196]]].map(s => s.map(([x, y]) => [-x * 1.15, y * 1.2])).forEach(([a, b]) => band([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 4], b], 5, 2, G.wingSlits));
}

// ---------- батырдың ұшу жолы ----------
const HS = 1.25;
const KEYS = [[6.0, 1290, 30, 1.7], [7.0, 1080, 320, 1.5], [8.0, 800, 540, 1.36], [9.0, 610, 750, 1.28], [9.6, 562, 838, HS], [10.0, 560, 842, HS]];
const smoothstep = x => x * x * (3 - 2 * x);
function heroState(t) {
  if (t < FLY0) return null;
  if (t >= LAND) return { x: 548, y: 860, s: HS, wing: 0, loose: 0, tilt: 0 };
  let k = 0; while (k < KEYS.length - 2 && t > KEYS[k + 1][0]) k++;
  const A = KEYS[k], B = KEYS[k + 1], u = smoothstep(clamp((t - A[0]) / (B[0] - A[0])));
  // Катмулл-Ром позиция үшін
  const P = (i) => KEYS[clamp(i, 0, KEYS.length - 1)];
  const cr = (j) => { const p0 = P(k - 1)[j], p1 = A[j], p2 = B[j], p3 = P(k + 2)[j]; return .5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u); };
  // қанат: әр қағуда түсіп, баяу көтеріледі; 9.0-ден кейін тоқтай бастайды
  let wing = 0;
  for (const f of FLAPS) { const d = t - f; if (d > -.18 && d < .5) { wing = d < 0 ? -0.55 * smoothstep((d + .18) / .18) : -0.55 + 1.15 * Math.sin(Math.min(1, d / .22) * Math.PI / 2) * (d < .22 ? 1 : 1 - smoothstep((d - .22) / .28)); } }
  const fade = 1 - smoothstep(clamp((t - 9.2) / .6));
  wing *= fade;
  const loose = 1;                                                   // қону сәтіне дейін бос қабат
  const tilt = (cr(1) - (KEYS[k][1])) * 0 + lerp(-0.18, 0, smoothstep(clamp((t - FLY0) / 3.4)));
  return { x: cr(1), y: cr(2), s: cr(3), wing, loose, tilt, hover: t > 9.3 ? Math.sin((t - 9.3) * 9) * 3 * fade : 0 };
}

// ---------- камера ----------
function camera(t) {
  // 0–3: сәл жақын трак ракельмен бірге, 2.62–3.0 рама көтерілгенде шегіну; 6–9.6 стелаға push; 10.0 соққыда кері.
  if (t < 3.0) { const z = lerp(lerp(1.0, 1.1, smoothstep(clamp((t - .15) / .7))), 1.0, smoothstep(clamp((t - 2.55) / .45))); const cy = lerp(lerp(lerp(960, 873, smoothstep(clamp((t - .15) / .7))), 1047, clamp((t - .85) / 1.75)), 960, smoothstep(clamp((t - 2.55) / .45))); return { z, cx: 540, cy, roll: lerp(-0.012, 0, smoothstep(clamp((t - 2.55) / .45))) }; }
  if (t < FLY0) return { z: 1, cx: 540, cy: 960, roll: 0 };
  if (t < LAND) { const u = smoothstep(clamp((t - FLY0) / 3.6)); return { z: lerp(1, 1.07, u), cx: 540, cy: lerp(960, 960, u), roll: 0 }; }
  const u = 1 - smoothstep(clamp((t - LAND) / .4)); return { z: lerp(1, 1.07, u), cx: 540, cy: lerp(960, 900, u), roll: 0 };
}

// ---------- мәтін ----------
const HEADER = 'ТӘУЕЛСІЗДІККЕ';
function fitFont(ctx, text, weight, family, size, spacing, maxW) {
  for (let s = size; s > 20; s -= 2) { ctx.font = `${weight} ${s}px ${family}`; ctx.letterSpacing = spacing(s) + 'px'; if (ctx.measureText(text).width <= maxW) return s; }
  return 20;
}
let TX = {};
function layoutText(ctx) {
  const hs = fitFont(ctx, HEADER, 700, FD, 180, s => s * .06, W - 2 * M - 70);
  ctx.font = `700 ${hs}px ${FD}`; ctx.letterSpacing = hs * .06 + 'px';
  const hw = ctx.measureText(HEADER).width;
  TX.header = { size: hs, x: (W - hw) / 2 + hs * .03, y: 270, w: hw };
}

// ---------- кадр ----------
let ctx, TEX;
export function setup(canvas) {
  ctx = canvas.getContext('2d');
  TEX = makeTextures(PAL.paper, 19);
  buildScene(); layoutText(ctx);
}

function inverse(p) { const q = new Path2D(); q.rect(-1e4, -1e4, 2e4, 2e4); q.addPath(p); return q; }
function layer(name, part, color, t, seed, extra = {}) {
  const p = prog(name, t); if (p <= 0) return;
  if (extra.cut) { ctx.save(); ctx.clip(inverse(extra.cut), 'evenodd'); layer(name, part, color, t, seed, { ...extra, cut: null }); ctx.restore(); return; }
  ink(ctx, part, { color, reg: R2(seed, 2.2), clip: pullClip(name, t, seed), sheen: 1, trap: extra.trap ?? 1, lw: 1.8 });
  const k = wet(name, t); if (k > 0) { ctx.save(); const c = pullClip(name, t, seed); if (c) ctx.clip(c); const [dx, dy] = R2(seed, 2.2); ctx.translate(dx, dy); wetGloss(ctx, part.knock ? (() => { const q = new Path2D(); q.addPath(part.path); q.addPath(part.knock); return q; })() : part.path, k, part.knock ? 'evenodd' : 'nonzero'); ctx.restore(); }
}

function drawHero(t) {
  const h = heroState(t); if (!h) return;
  const wingT = (dx, dy, a, sc) => new DOMMatrix().translate(dx, dy).rotate((a) * 180 / Math.PI).scale(sc, sc);
  const farW = new Path2D(); farW.addPath(G.wing, wingT(-20, -114, -h.wing * .9 - .14, .9));
  const nearW = new Path2D(); nearW.addPath(G.wing, wingT(-48, -104, -h.wing, 1));
  const slits = new Path2D(); slits.addPath(G.wingSlits, wingT(-48, -104, -h.wing, 1));
  const sep = h.loose;                                    // бос қабаттар: бояулар бір-бірінен ажыраған
  const base = new DOMMatrix().translate(h.x, h.y + (h.hover || 0)).rotate(h.tilt * 180 / Math.PI).scale(h.s, h.s);
  const T = (path) => { const q = new Path2D(); q.addPath(path, base); return q; };
  // қалыңдық көлеңкесі (бос кезде ғана)
  if (sep > 0) {
    const sh = new Path2D(); [G.leo, G.man, farW, nearW, G.helmet].forEach(p => sh.addPath(p, base));
    ctx.save(); ctx.translate(16 * h.s, 22 * h.s); ctx.globalAlpha = .28; ctx.fillStyle = PAL.dark; ctx.fill(sh); ctx.restore();
    ctx.save(); ctx.translate(5, 6); ctx.globalAlpha = .9; ctx.fillStyle = PAL.paper; ctx.fill(sh); ctx.restore();   // қағаз саңылауы
  }
  const o = (k) => sep > 0 ? [k * 6 * sep, -k * 4 * sep] : [0, 0];
  const R = (sd) => sep > 0 ? [0, 0] : R2(sd, 1.2);
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const pr = (path, color, k, sd, knock) => ink(ctx, knock ? { path: T(path), knock: T(knock) } : { path: T(path) }, { color, reg: add(o(k), R(sd)), sheen: 1, trap: 1, lw: 1.6 });
  pr(farW, PAL.gold, -1, 71);
  pr(G.leo, PAL.stone, 0, 72);
  pr(G.leoDark, PAL.dark, .5, 73);
  pr(nearW, PAL.gold, 1, 74, slits);
  pr(G.man, PAL.stone, .3, 75);
  pr(G.manDark, PAL.dark, .7, 76);
  pr(G.helmet, PAL.gold, 1.2, 77);
  const body = new Path2D(); body.addPath(G.leo); body.addPath(G.man);
  const gold = new Path2D(); gold.addPath(nearW); gold.addPath(G.helmet);
  // регистрге түскен сәттегі жаңа бояу жылтыры
  if (t >= LAND) { const k = clamp(1 - (t - LAND) / WET); if (k > 0) { const all = new Path2D(); [body, gold, farW].forEach(p => all.addPath(p, base)); wetGloss(ctx, all, k); } }
}

function drawText(t) {
  // тақырып аспанға қою бояумен
  const hp = prog('header', t);
  if (hp > 0) {
    const H0 = TX.header;
    ink(ctx, { paint: (c) => { c.font = `700 ${H0.size}px ${FD}`; c.letterSpacing = H0.size * .06 + 'px'; c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText(HEADER, H0.x, H0.y); } },
      { color: PAL.dark, reg: R2(81, 1.6), clip: pullClip('header', t, 81) });
  }
  // төменгі қою инфо-жолақ
  const bandP = new Path2D(); bandP.rect(M, 1560, W - 2 * M, H - M - 1560);
  layer('band', { path: bandP }, PAL.dark, t, 82, { trap: 1 });
  const item = (name, color, fn, seed) => { if (prog(name, t) <= 0) return; ink(ctx, { paint: fn }, { color, reg: R2(seed, 1.2), clip: pullClip(name, t, seed) }); };
  item('it35', PAL.gold, (c) => { c.font = `700 250px ${FD}`; c.letterSpacing = '0px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('35', 76, 1842); }, 83);
  item('it35', PAL.sky1, (c) => { c.font = `700 112px ${FD}`; c.letterSpacing = '4px'; c.textAlign = 'left'; c.fillText('ЖЫЛ!', TX.x35, 1842); }, 84);
  if (prog('it35', t) > 0) ink(ctx, { path: rectPath(TX.colX - 30, 1600, 6, 244) }, { color: PAL.sky1, reg: R2(89, 1), clip: pullClip('it35', t, 89) });
  item('itYear', PAL.sky1, (c) => { c.font = `600 ${TX.yearSize}px ${FD}`; c.letterSpacing = '2px'; c.textAlign = 'left'; c.fillText('1991–2026', TX.colX, 1700); }, 85);
  item('itCity', PAL.paper, (c) => { c.font = `600 ${TX.citySize}px ${FL}`; c.letterSpacing = TX.citySize * .3 + 'px'; c.textAlign = 'left'; c.fillText('АЛМАТЫ', TX.colX, 1836); }, 86);
}

export function render(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#2B2622'; ctx.fillRect(0, 0, W, H);
  if (TX.x35 == null) {
    ctx.font = `700 250px ${FD}`; ctx.letterSpacing = '0px'; TX.x35 = 76 + ctx.measureText('35').width + 16;
    ctx.font = `700 112px ${FD}`; ctx.letterSpacing = '4px'; TX.colX = TX.x35 + ctx.measureText('ЖЫЛ!').width + 56;
    TX.citySize = fitFont(ctx, 'АЛМАТЫ', 600, FL, 54, s => s * .3, W - 76 - TX.colX);
    TX.yearSize = fitFont(ctx, '1991–2026', 600, FD, 110, () => 2, W - 82 - TX.colX);
  }
  const cam = camera(t);
  ctx.translate(W / 2, H / 2); ctx.rotate(cam.roll); ctx.scale(cam.z, cam.z); ctx.translate(-cam.cx, -cam.cy);
  // үстел + қағаз
  paperSheet(ctx, TEX, 0, 0, W, H, .6);
  ctx.save();
  ctx.beginPath(); ctx.rect(...ART); ctx.clip();
  layer('sky1', { path: G.sky1 }, PAL.sky1, t, 1, { cut: G.snow });
  layer('sky2', { path: G.sky2 }, PAL.sky, t, 2, { cut: G.snow });
  layer('sun', { path: G.sun }, PAL.gold, t, 3, { trap: 1 });
  for (const ring of G.sunRings) layer('sun', { path: ring }, PAL.gold, t, 3);
  layer('mtn', { path: G.mtn }, PAL.mtn, t, 4, { cut: G.snow });
  layer('mtnLit', { path: G.lit }, PAL.sky1, t, 5, { cut: G.snow });
  layer('trees', { path: G.trees }, PAL.dark, t, 6);
  layer('stone', { path: G.stone }, PAL.stone, t, 7);
  layer('shade', { path: G.shade }, PAL.mtn, t, 8);
  layer('shade', { path: G.stelaDark }, PAL.dark, t, 9);
  drawText(t);
  inkFinish(ctx, TEX, 0, 0, W, H, .6);
  ctx.restore();
  // бос қабат — батыр (парақтың үстінде, кейін регистрге түседі)
  ctx.save(); if (t >= LAND) { ctx.beginPath(); ctx.rect(...ART); ctx.clip(); }
  drawHero(t);
  if (t >= LAND) inkFinish(ctx, TEX, 380, 330, 340, 430, .6);
  ctx.restore();
  // трафарет рамасы
  if (t < SCREEN.lift[1]) {
    const down = smoothstep(clamp((t - SCREEN.down[0]) / (SCREEN.down[1] - SCREEN.down[0])));
    const lift = t < SCREEN.lift[0] ? .45 * (1 - down) : smoothstep(clamp((t - SCREEN.lift[0]) / (SCREEN.lift[1] - SCREEN.lift[0])));
    if (lift < 1) screenFrame(ctx, [4, 4, W - 8, H - 8], { lift, frame: 30, mesh: 'rgba(236,214,128,.14)' });
  }
  // ракель
  for (const name of Object.keys(PULLS)) {
    const b = pullBlade(name, t); if (!b) continue;
    const color = { sky1: PAL.sky1, sky2: PAL.sky, sun: PAL.gold, mtn: PAL.mtn, mtnLit: PAL.sky1, trees: PAL.dark, stone: PAL.stone, shade: PAL.mtn, header: PAL.dark, band: PAL.dark, it35: PAL.gold, itYear: PAL.sky1, itCity: PAL.paper }[name];
    const small = name.startsWith('it');
    squeegee(ctx, b.a, b.b, b.lead, { color, roll: b.p * 30, handle: small ? .5 : .7, scale: small ? .7 : 1, seed: name.length, bead: small ? 14 : 24 });
  }
}

// ---------- экрандағы мәтін (readcheck) ----------
export function texts(t) {
  const out = [];
  if (t >= PULLS.header[1]) out.push({ id: 'header', text: HEADER, x0: M, y0: 110, x1: W - M, y1: 290 });
  if (t >= PULLS.it35[1]) out.push({ id: '35', text: '35 ЖЫЛ!', x0: 60, y0: 1600, x1: 560, y1: 1850 });
  if (t >= PULLS.itYear[1]) out.push({ id: 'year', text: '1991–2026', x0: 560, y0: 1590, x1: 1000, y1: 1740 });
  if (t >= PULLS.itCity[1]) out.push({ id: 'city', text: 'АЛМАТЫ', x0: 560, y0: 1780, x1: 1000, y1: 1850 });
  return out;
}
