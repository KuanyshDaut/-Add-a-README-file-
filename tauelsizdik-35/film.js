// film.js · «Тәуелсіздікке 35 жыл» интросы — 15 с, 96 BPM (бит = 0.625 с, такт = 2.5 с).
// Екі формат бір кодтан: тік 1080×1920 және көлденең 1920×1080 (кадр өлшемін --size береді; LY макетті таңдайды).
// Бір постер қабат-қабат басылады; батыр барысымен бөлек қабат боп ұшып келіп, 10.0 с-та регистрге түседі.
import { makeTextures, paperSheet, ink, wipeRegion, wipeFront, squeegee, screenFrame, inkFinish, bandSteps,
  polyPath, circlePath, ringPath, rectPath, ridgeLine, clamp, lerp, hash, mulberry } from './engine/silk.js';

export const DUR = 15.0, BPM = 96, BEAT = 60 / BPM;
let W = 1080, H = 1920, M = 40, ART = [M, M, W - 2 * M, H - 2 * M], LY;
const PAL = { sky: '#00AFCA', sky1: '#BFE6EE', mtn: '#6F97A8', stone: '#D8C49A', dark: '#143746', gold: '#F5B820', paper: '#F3EAD6' };
const FD = 'Oswald', FL = 'Montserrat';

// ---------- уақыт сызығы (бәрі осыдан оқиды) ----------
// pull: [t0, t1, box, angle(rad), dir]
const PULLS = {                                  // [t0, t1, box (макеттен), angle, dir]
  sky1:   [0.30, 1.25, null, -0.06],
  sky2:   [1.30, 2.50, null, 0.05],
  sun:    [3.125, 3.75, null, -0.05],
  mtn:    [3.75, 4.375, null, 0.04],
  mtnLit: [4.10, 4.6875, null, 0.04],
  trees:  [4.375, 5.00, null, -0.04],
  stone:  [5.00, 5.625, null, 0.03],
  shade:  [5.625, 5.9375, null, 0.03],
  header: [10.00, 10.9375, null, 0, 'right'],
  band:   [11.00, 11.5625, null, 0.02],
  it35:   [11.5625, 11.875, null, 0, 'right'],
  itYear: [11.875, 12.1875, null, 0, 'right'],
  itCity: [12.1875, 12.50, null, 0, 'right'],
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

// ---------- макеттер ----------
// Монумент (стела, күн, батыр) тік макеттің координатасында салынады да, MT матрицасымен орнына қойылады:
// mon = { x, ycap, k }: стела осі, капитель биіктігі, масштаб (тік макетте 540, 860, 1).
const TALL = {
  W: 1080, H: 1920, M: 40, mon: { x: 540, ycap: 860, k: 1 }, sunK: 1,
  sky1H: 1300, sky2Solid: 520, bands: [560, 940],
  ridge: [[20, 1010], [1060, 990], 260], ridgeMax: 1060, mtnBottom: 1320, snowS: [70, 20],
  peaks: [[150, 870], [330, 905], [520, 850], [700, 915], [900, 860], [1020, 935]],
  trees: { rectY: 1330, rectH: 120, h: [150, 90], base: [1360, 20], w: [30, 10], step: [46, 14] },
  plaza: { y0: 1430, y1: 1560, lineY: [1502, 6], lines: 6, spread: 150 },
  band: [1560, 1880],
  boxes: { sky1: [40, 40, 1000, 1300], sky2: [40, 40, 1000, 1300], sun: [40, 270, 1000, 580], mtn: [40, 800, 1000, 520], mtnLit: [40, 800, 1000, 520],
    trees: [40, 1150, 1000, 300], stone: [40, 690, 1000, 930], shade: [40, 690, 1000, 930], header: [40, 110, 1000, 180], band: [40, 1540, 1000, 340],
    it35: [40, 1560, 520, 300], itYear: [560, 1560, 480, 160], itCity: [560, 1720, 480, 140] },
  KEYS: [[6.0, 1290, 30, 1.7], [7.0, 1080, 320, 1.5], [8.0, 800, 540, 1.36], [9.0, 610, 750, 1.28], [9.6, 562, 838, 1.25], [10.0, 560, 842, 1.25]],
  land: [548, 860, 1.25],
};
const WIDE = {
  W: 1920, H: 1080, M: 36, mon: { x: 1300, ycap: 430, k: 0.62 }, sunK: 1.15,
  sky1H: 780, sky2Solid: 270, bands: [322, 560],
  ridge: [[16, 600], [1904, 590], 160], ridgeMax: 640, mtnBottom: 800, snowS: [48, 14],
  peaks: [[150, 470], [380, 438], [610, 482], [840, 428], [1070, 468], [1290, 446], [1530, 418], [1760, 462], [1900, 490]],
  trees: { rectY: 700, rectH: 80, h: [95, 60], base: [716, 12], w: [20, 7], step: [31, 10] },
  plaza: { y0: 770, y1: 872, lineY: [834, 4], lines: 12, spread: 112 },
  band: [872, 1044],
  boxes: { sky1: [36, 36, 1848, 780], sky2: [36, 36, 1848, 780], sun: [36, 100, 1848, 400], mtn: [36, 400, 1848, 400], mtnLit: [36, 400, 1848, 400],
    trees: [36, 600, 1848, 190], stone: [36, 400, 1848, 480], shade: [36, 400, 1848, 480], header: [36, 80, 1120, 200], band: [36, 860, 1848, 196],
    it35: [36, 880, 616, 160], itYear: [652, 880, 616, 160], itCity: [1268, 880, 616, 160] },
  KEYS: [[6.0, 1990, 220, 1.05], [7.0, 1720, 330, .97], [8.0, 1500, 392, .9], [9.0, 1370, 404, .87], [9.6, 1318, 424, .85], [10.0, 1316, 428, .85]],
  land: [1305, 430, .85],
};
let MT = new DOMMatrix();
const TM = (path, m = MT) => { const q = new Path2D(); q.addPath(path, m); return q; };

// ---------- сахна геометриясы (постер бірлігі = пиксель) ----------
const SUN = [540, 640];
const G = {};
function buildScene() {
  // Алатау: жотасы, қар бөрiктері (басылмаған қағаз), күн жақ беткейлері
  const ridge = ridgeLine(LY.ridge[0], LY.ridge[1], LY.ridge[2], 7, 35);
  const peaks = LY.peaks;
  const rp = ridge.map(([x, y]) => { let yy = y; for (const [px, py] of peaks) { const d = Math.abs(x - px); yy = Math.min(yy, py + d * 0.95 + (hash(x * .37) - .5) * 14); } return [x, Math.min(yy, LY.ridgeMax)]; });
  G.mtn = polyPath([...rp, [W - M + 20, LY.mtnBottom], [M - 20, LY.mtnBottom]]);
  G.snow = new Path2D(); G.lit = new Path2D();
  for (const [px, py] of peaks) {
    const s = LY.snowS[0] + hash(px) * LY.snowS[1], j = (k) => (hash(px + k) - .5) * 18;
    poly([[px, py - 2], [px + s * .95, py + s], [px + s * .6, py + s * .78 + j(1)], [px + s * .3, py + s * 1.05 + j(2)], [px, py + s * .8 + j(3)], [px - s * .35, py + s * 1.0 + j(4)], [px - s * .7, py + s * .82 + j(5)], [px - s * .95, py + s]], G.snow);
    poly([[px - 1, py + 2], [px - s * 1.6, py + s * 1.55], [px - s * .9, py + s * 2.3], [px - s * .25, py + s * 1.6], [px - s * .05, py + s * .9]], G.lit);
  }
  // аспан қабаттары қарды да қағаз күйінде қалдырады
  G.sky1 = rectPath(M, M, W - 2 * M, LY.sky1H);
  G.sky2 = new Path2D(); G.sky2.rect(M, M, W - 2 * M, LY.sky2Solid); G.sky2.addPath(bandSteps(M, W - 2 * M, LY.bands[0], LY.bands[1], 6, 0));
  // күн: диск + 32 сәуле + екі сақина
  const [sx, sy] = SUN; G.sun = new Path2D();
  circ(sx, sy, 92, G.sun);
  for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, da = Math.PI / 32 * .55; poly([[sx + Math.cos(a - da) * 110, sy + Math.sin(a - da) * 110], [sx + Math.cos(a) * 196, sy + Math.sin(a) * 196], [sx + Math.cos(a + da) * 110, sy + Math.sin(a + da) * 110]], G.sun); }
  G.sunRings = [ringPath(sx, sy, 214, 228), ringPath(sx, sy, 244, 252)];
  { const SM = MT.multiply(new DOMMatrix().translate(sx, sy).scale(LY.sunK).translate(-sx, -sy)); G.sun = TM(G.sun, SM); G.sunRings = G.sunRings.map(r => TM(r, SM)); }
  // шыршалар қатары
  G.trees = new Path2D(); const r = mulberry(4), TR = LY.trees;
  G.trees.rect(M, TR.rectY, W - 2 * M, TR.rectH);
  for (let x = M - 10; x < W - M + 30; x += TR.step[0] + r() * TR.step[1]) {
    const h = TR.h[0] + r() * TR.h[1], base = TR.base[0] + r() * TR.base[1], w = TR.w[0] + r() * TR.w[1], pts = [[x, base - h]];
    const tiers = 5;
    for (let k = 1; k <= tiers; k++) { const yy = base - h + h * k / tiers, ww = w * k / tiers + 6; pts.push([x + ww, yy + 4], [x + ww * .45, yy - 6]); }
    pts.push([x + 6, base + 10], [x - 6, base + 10]);
    for (let k = tiers; k >= 1; k--) { const yy = base - h + h * k / tiers, ww = w * k / tiers + 6; pts.push([x - ww * .45, yy - 6], [x - ww, yy + 4]); }
    poly(pts, G.trees);
  }
  // алаң, тұғыр, стела (тас бояу)
  G.stone = new Path2D();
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
  // жолақтағы ұсақ белгі: стеланың ою бөлігі (қою)
  G.stelaDark = new Path2D();
  for (let i = 0; i < 2; i++) poly([[505 - i, 930 + i * 22], [575 + i, 930 + i * 22], [575 + i, 935 + i * 22], [505 - i, 935 + i * 22]], G.stelaDark);
  // монумент орнына қойылады; алаң мен оның жолдары кадр бойынша салынады
  G.stone = TM(G.stone); G.shade = TM(G.shade); G.stelaDark = TM(G.stelaDark);
  const PZ = LY.plaza, mx = LY.mon.x, k0 = LY.mon.k, sb = LY.mon.ycap + (1470 - 860) * k0;
  const plaza = new Path2D(); poly([[M, PZ.y0], [W - M, PZ.y0], [W - M, PZ.y1], [M, PZ.y1]], plaza); plaza.addPath(G.stone); G.stone = plaza;
  for (let i = -PZ.lines; i <= PZ.lines; i++) { if (i === 0) continue; const x0 = mx + i * 26 * k0, x1 = mx + i * PZ.spread; poly([[x0 - 2.5 * k0, sb], [x0 + 2.5 * k0, sb], [x1 + 6, PZ.y1], [x1 - 6, PZ.y1]], G.shade); }
  poly([[M, PZ.lineY[0]], [W - M, PZ.lineY[0]], [W - M, PZ.lineY[0] + PZ.lineY[1]], [M, PZ.lineY[0] + PZ.lineY[1]]], G.shade);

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
let KEYS = TALL.KEYS;
const smoothstep = x => x * x * (3 - 2 * x);
function heroState(t) {
  if (t < FLY0) return null;
  if (t >= LAND) return { x: LY.land[0], y: LY.land[1], s: LY.land[2], wing: 0, loose: 0, tilt: 0 };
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
  return { x: cr(1), y: cr(2), s: cr(3), wing, loose, tilt, hover: t > 9.3 ? Math.sin((t - 9.3) * 9) * 3 * LY.mon.k * fade : 0 };
}

// ---------- камера ----------
function camera(t) { return LY === WIDE ? cameraWide(t) : cameraTall(t); }
function cameraWide(t) {
  // тікпен бірдей грамматика: ракельмен бірге трак → рама көтерілгенде шегіну → ұшқанда монументке push → регистрде кері
  const s1 = smoothstep(clamp((t - .15) / .7)), back = smoothstep(clamp((t - 2.55) / .45));
  const lim = (z, c, half, size) => clamp(c, half / z, size - half / z);
  if (t < 3.0) { const z = lerp(lerp(1.0, 1.1, s1), 1.0, back); const cy = lerp(lerp(lerp(540, 491, s1), 589, clamp((t - .85) / 1.75)), 540, back); return { z, cx: 960, cy: lim(z, cy, 540, H), roll: lerp(-0.008, 0, back) }; }
  if (t < FLY0) return { z: 1, cx: 960, cy: 540, roll: 0 };
  const u = t < LAND ? smoothstep(clamp((t - FLY0) / 3.6)) : 1 - smoothstep(clamp((t - LAND) / .45));
  const z = lerp(1, 1.08, u); return { z, cx: lim(z, lerp(960, LY.mon.x, u), 960, W), cy: lim(z, lerp(540, 380, u), 540, H), roll: 0 };
}
function cameraTall(t) {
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
  if (LY === WIDE) {
    const hs = fitFont(ctx, HEADER, 700, FD, 190, s => s * .06, 1000);
    ctx.font = `700 ${hs}px ${FD}`; ctx.letterSpacing = hs * .06 + 'px';
    TX.header = { size: hs, x: 96, y: 252, w: ctx.measureText(HEADER).width };
    const by = 1012; TX.by = by; const cw = (W - 2 * M) / 3;
    TX.rule1 = M + cw - 3; TX.rule2 = M + 2 * cw - 3;
    ctx.font = `700 150px ${FD}`; ctx.letterSpacing = '0px'; const w35 = ctx.measureText('35').width;
    ctx.font = `700 74px ${FD}`; ctx.letterSpacing = '3px'; const wj = ctx.measureText('ЖЫЛ!').width;
    TX.x35l = M + cw / 2 - (w35 + 16 + wj) / 2; TX.x35 = TX.x35l + w35 + 16;
    ctx.font = `600 80px ${FD}`; ctx.letterSpacing = '2px'; TX.yearX = M + cw * 1.5 - ctx.measureText('1991–2026').width / 2;
    TX.citySize = 54; ctx.font = `600 54px ${FL}`; ctx.letterSpacing = 54 * .3 + 'px'; TX.cityX = M + cw * 2.5 - (ctx.measureText('АЛМАТЫ').width - 54 * .3) / 2;
    return;
  }
  const hs = fitFont(ctx, HEADER, 700, FD, 180, s => s * .06, W - 2 * M - 70);
  ctx.font = `700 ${hs}px ${FD}`; ctx.letterSpacing = hs * .06 + 'px';
  const hw = ctx.measureText(HEADER).width;
  TX.header = { size: hs, x: (W - hw) / 2 + hs * .03, y: 270, w: hw };
  ctx.font = `700 250px ${FD}`; ctx.letterSpacing = '0px'; TX.x35 = 76 + ctx.measureText('35').width + 16;
  ctx.font = `700 112px ${FD}`; ctx.letterSpacing = '4px'; TX.colX = TX.x35 + ctx.measureText('ЖЫЛ!').width + 56;
  TX.citySize = fitFont(ctx, 'АЛМАТЫ', 600, FL, 54, s => s * .3, W - 76 - TX.colX);
  TX.yearSize = fitFont(ctx, '1991–2026', 600, FD, 110, () => 2, W - 82 - TX.colX);
}

// ---------- кадр ----------
let ctx, TEX;
export function setup(canvas) {
  LY = canvas.width > canvas.height ? WIDE : TALL;
  W = LY.W; H = LY.H; M = LY.M; ART = [M, M, W - 2 * M, H - 2 * M]; KEYS = LY.KEYS;
  canvas.width = W; canvas.height = H;
  for (const k in PULLS) PULLS[k][2] = LY.boxes[k];
  MT = new DOMMatrix().translate(LY.mon.x, LY.mon.ycap).scale(LY.mon.k).translate(-540, -860);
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
  if (t >= LAND) {
    const all = new Path2D(); [body, gold, farW].forEach(p => all.addPath(p, base));
    const k = clamp(1 - (t - LAND) / WET); if (k > 0) wetGloss(ctx, all, k);
    ctx.save(); ctx.clip(all); inkFinish(ctx, TEX, 0, 0, W, H, .6); ctx.restore();   // бояу дақтары тек батырдың үстінде
  }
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
  const bandP = new Path2D(); bandP.rect(M, LY.band[0], W - 2 * M, LY.band[1] - LY.band[0]);
  layer('band', { path: bandP }, PAL.dark, t, 82, { trap: 1 });
  const item = (name, color, fn, seed) => { if (prog(name, t) <= 0) return; ink(ctx, { paint: fn }, { color, reg: R2(seed, 1.2), clip: pullClip(name, t, seed) }); };
  if (LY === WIDE) {
    const y = TX.by;
    item('it35', PAL.gold, (c) => { c.font = `700 150px ${FD}`; c.letterSpacing = '0px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('35', TX.x35l, y + 8); }, 83);
    item('it35', PAL.sky1, (c) => { c.font = `700 74px ${FD}`; c.letterSpacing = '3px'; c.textAlign = 'left'; c.fillText('ЖЫЛ!', TX.x35, y); }, 84);
    if (prog('it35', t) > 0) ink(ctx, { path: rectPath(TX.rule1, 906, 6, 112) }, { color: PAL.sky1, reg: R2(89, 1), clip: pullClip('it35', t, 89) });
    item('itYear', PAL.sky1, (c) => { c.font = `600 80px ${FD}`; c.letterSpacing = '2px'; c.textAlign = 'left'; c.fillText('1991–2026', TX.yearX, y); }, 85);
    if (prog('itYear', t) > 0) ink(ctx, { path: rectPath(TX.rule2, 906, 6, 112) }, { color: PAL.sky1, reg: R2(90, 1), clip: pullClip('itYear', t, 90) });
    item('itCity', PAL.paper, (c) => { c.font = `600 54px ${FL}`; c.letterSpacing = 54 * .3 + 'px'; c.textAlign = 'left'; c.fillText('АЛМАТЫ', TX.cityX, y - 6); }, 86);
    return;
  }
  item('it35', PAL.gold, (c) => { c.font = `700 250px ${FD}`; c.letterSpacing = '0px'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('35', 76, 1842); }, 83);
  item('it35', PAL.sky1, (c) => { c.font = `700 112px ${FD}`; c.letterSpacing = '4px'; c.textAlign = 'left'; c.fillText('ЖЫЛ!', TX.x35, 1842); }, 84);
  if (prog('it35', t) > 0) ink(ctx, { path: rectPath(TX.colX - 30, 1600, 6, 244) }, { color: PAL.sky1, reg: R2(89, 1), clip: pullClip('it35', t, 89) });
  item('itYear', PAL.sky1, (c) => { c.font = `600 ${TX.yearSize}px ${FD}`; c.letterSpacing = '2px'; c.textAlign = 'left'; c.fillText('1991–2026', TX.colX, 1700); }, 85);
  item('itCity', PAL.paper, (c) => { c.font = `600 ${TX.citySize}px ${FL}`; c.letterSpacing = TX.citySize * .3 + 'px'; c.textAlign = 'left'; c.fillText('АЛМАТЫ', TX.colX, 1836); }, 86);
}

export function render(t) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#2B2622'; ctx.fillRect(0, 0, W, H);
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
  if (LY === WIDE) {
    if (t >= PULLS.header[1]) out.push({ id: 'header', text: HEADER, x0: 90, y0: 90, x1: 96 + TX.header.w, y1: 270 });
    if (t >= PULLS.it35[1]) out.push({ id: '35', text: '35 ЖЫЛ!', x0: TX.x35l - 6, y0: 890, x1: TX.rule1, y1: 1030 });
    if (t >= PULLS.itYear[1]) out.push({ id: 'year', text: '1991–2026', x0: TX.yearX, y0: 925, x1: TX.rule2, y1: 1020 });
    if (t >= PULLS.itCity[1]) out.push({ id: 'city', text: 'АЛМАТЫ', x0: TX.cityX, y0: 955, x1: W - 90, y1: 1015 });
    return out;
  }
  if (t >= PULLS.header[1]) out.push({ id: 'header', text: HEADER, x0: M, y0: 110, x1: W - M, y1: 290 });
  if (t >= PULLS.it35[1]) out.push({ id: '35', text: '35 ЖЫЛ!', x0: 60, y0: 1600, x1: 560, y1: 1850 });
  if (t >= PULLS.itYear[1]) out.push({ id: 'year', text: '1991–2026', x0: 560, y0: 1590, x1: 1000, y1: 1740 });
  if (t >= PULLS.itCity[1]) out.push({ id: 'city', text: 'АЛМАТЫ', x0: 560, y0: 1780, x1: 1000, y1: 1850 });
  return out;
}
