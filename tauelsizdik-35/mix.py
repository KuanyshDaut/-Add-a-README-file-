"""mix.py · салтанатты музыка + ракель фолиі + фон → out/mix.wav (15 с, 48 кГц).
  "$LIB/.venv/bin/python" mix.py
Уақыт events.json-нан алынады (node core/render/events.mjs). 96 BPM, такт = 2.5 с, D мажор.
Аспаптар: домбыраға жақын екі ішекті тербеліс (pluck: nylon_guitar, кварта/квинта), VSCO 2 CE жез (horn, trumpet, trombone, tuba),
timpani, bass_drum, crash. Фоли: ракель + тор (≈250 Гц тор түйіршігі), сия сықыры, рама соққысы мен топса сықыры, қағаз мөрі, қанат қағу."""
import json, os, sys
import numpy as np, soundfile as sf
D = os.path.dirname(os.path.abspath(__file__))
LIB = os.environ.get('LIB', '/root/lemo-opuscar')
sys.path.insert(0, os.path.join(LIB, 'core/audio')); sys.path.insert(0, LIB)
from sfx import SR, t_, env_exp, bp, lp, hp, noise, norm, brown, clack, creak, thump, whoosh, compress, limit, add
from core.audio import sampler as S, pluck as P

EV = json.load(open(os.path.join(D, 'events.json')))['ev']
DUR = 15.0; N = int(DUR * SR); tt = np.arange(N) / SR
B = 60 / 96; BAR = 4 * B
rng = np.random.default_rng(35)
S.seed(35)
mus = np.zeros((N, 2)); fol = np.zeros((N, 2)); amb = np.zeros((N, 2))
def evs(tp, **kw): return [e for e in EV if e['type'] == tp and all(e.get(k) == v for k, v in kw.items())]
LAND = evs('snap')[0]['t']

# ================= музыка =================
# домбыра: екі ішекті қағыс (төмен — жуан, жоғары — жеңіл), күй ырғағы: ұзын + екі қысқа
CH = {'D': ['D3', 'A3'], 'G': ['D3', 'G3'], 'A': ['E3', 'A3'], 'Bm': ['F#3', 'B3'], 'D4': ['A3', 'D4']}
def strum(t, ch, vel=.6, up=False, pan=-.15, g=1.0):
    x = P.strum('nylon_guitar', CH[ch], .9 if not up else .45, vel=vel, spread=.018, up=up)
    add(mus, x, t, .5 * g, pan)
prog = [('D', 0), ('G', 1), ('Bm', 2), ('A', 3)]          # такт бойынша
for ch, bar in prog:
    t0 = bar * BAR
    for k in range(4):
        tb = t0 + k * B
        if bar == 0 and k == 0: strum(tb, ch, .45)          # 0.0: рама түсумен бірге алғашқы қағыс
        elif bar == 0 and k < 2: strum(tb, ch, .5)
        else:
            strum(tb, ch, .62)
            if bar >= 1 or k >= 2: strum(tb + B * .5, ch, .4, up=True); strum(tb + B * .75, ch, .38, up=True)
            if bar == 3: strum(tb + B * .25, ch, .34, up=True)   # 4-такт: бөлшектеніп өседі
    # 4-такттың соңғы битінде тыныштық (9.4–10.0) — сол үшін 9.375-тен кейін ештеңе жоқ
mus[int((LAND - .62) * SR):int(LAND * SR)] *= 0.0

ev = []
def E(t, inst, p, d, v, pan=0, g=1.0): ev.append((t, inst, p, d, v, pan, g))
# әр бояу түскенде жұмсақ литавра соққысы (бір басу — бір соққы)
for i, e in enumerate([e for e in evs('hit') if e['t'] < 6.2 and e['name'] not in ('mtnLit',)]):
    E(e['t'], 'timpani', 'D3' if i % 2 == 0 else 'A2', .8, .35 + .04 * i, -.1)
# күн (алтын) — мүйіз сырнайдың алғашқы шақыруы
sun = evs('pull', name='sun')[0]['t']
E(sun, 'horn', 'A3', 1.2, .5, .2); E(sun + 2 * B, 'horn', 'D4', 1.6, .55, .2)
# 3-такт: жез фон (Bm → A)
E(2 * BAR, 'trombone', 'B2', BAR, .4, -.3); E(2 * BAR, 'tuba', 'B1', BAR, .4, 0); E(2 * BAR, 'horn', 'F#3', BAR, .4, .3)
E(3 * BAR, 'trombone', 'A2', 1.9, .45, -.3); E(3 * BAR, 'tuba', 'A1', 1.9, .45, 0); E(3 * BAR, 'horn', 'E3', 1.9, .45, .3); E(3 * BAR, 'horn', 'C#4', 1.9, .42, .35)
# литавра тремолосы 8.75 → 9.35, сосын тыныштық
k = 0
for tq in np.arange(8.75, 9.36, B / 6):
    E(tq, 'timpani', 'A2', .25, .25 + .5 * (tq - 8.75) / .6, 0); k += 1
# 10.0 — регистр: толық D мажор
E(LAND, 'timpani', 'D3', 1.5, 1.0, 0); E(LAND, 'bass_drum', None, None, .9, 0); E(LAND, 'crash', None, None, .55, .1)
for p, inst, pan in [('D2', 'tuba', 0), ('D3', 'trombone', -.3), ('F#3', 'trombone', -.25), ('A3', 'horn', .3), ('D4', 'horn', .25), ('F#4', 'trumpet', -.1)]:
    E(LAND, inst, p, 1.8, .8, pan)
# кернейлер фанфарасы (5-такт)
fan = [(0, 'D5', 1.4), (1.5, 'A4', .45), (2, 'B4', .45), (2.5, 'A4', .45), (3, 'F#4', .45), (3.5, 'A4', .45)]
for bt, p, d in fan: E(LAND + bt * B, 'trumpet', p, d * B * 1.6, .72, -.05)
E(LAND + 2 * B, 'horn', 'G3', 2 * B, .55, .3); E(LAND + 2 * B, 'trombone', 'B2', 2 * B, .5, -.3); E(LAND + 2 * B, 'tuba', 'G1', 2 * B, .5, 0)
# инфо-жолақтың әр жазуы — литавра соққысы
for e in evs('hit'):
    if e['name'] in ('band', 'it35', 'itYear'): E(e['t'], 'timpani', 'A2' if e['name'] != 'it35' else 'D3', .6, .6, 0)
# 12.5 — соңғы аккорд, созылып сөнеді
END = 5 * BAR
E(END, 'timpani', 'D3', 2.5, .85, 0); E(END, 'bass_drum', None, None, .6, 0)
for p, inst, pan in [('D2', 'tuba', 0), ('A2', 'trombone', -.3), ('D3', 'trombone', -.25), ('F#3', 'horn', .3), ('A3', 'horn', .25), ('D4', 'trumpet', -.15), ('A4', 'trumpet', .1), ('D5', 'trumpet', 0)]:
    E(END, inst, p, 1.9, .7, pan)
brass = S.render(ev, dur=DUR, master=False)
mus += brass[:N] * .9
# домбыра соңғы аккордта бір рет
strum(END, 'D', .7, g=1.1); strum(LAND, 'D4', .75, g=1.0)
mus = S.room(mus.astype(np.float32), size=.55, mix=.2)
fade = np.clip((DUR - .15 - tt) / 1.6, 0, 1) ** 1.5                     # 15.0-де толық сөнеді
mus *= fade[:, None]

# ================= фоли =================
def scrape(d, bright=1.0, heavy=0.0, attack=.02):
    n = noise(d); x_t = t_(d)
    grain = .65 + .35 * np.abs(np.sin(2 * np.pi * (230 + 50 * bright) * x_t + rng.random() * 6)) ** 2
    x = bp(n, 700 * bright, min(9000, 5200 * bright), 2) * grain + lp(noise(d), 380) * (.5 + heavy) * .6
    e = np.minimum(1, x_t / max(attack, 1e-3)) * np.minimum(1, (d - x_t) / .06) * (1 - .25 * x_t / d)
    return norm(x * e)
def squelch(f=140):
    d = .16; x_t = t_(d)
    return norm(np.sin(2 * np.pi * f * x_t * (1 - .9 * x_t)) * env_exp(d, .05) + lp(noise(d), 900) * env_exp(d, .03) * .5)
def stamp():
    d = .14; x_t = t_(d)
    return norm(lp(noise(d), 1200) * env_exp(d, .012) + np.sin(2 * np.pi * 160 * x_t) * env_exp(d, .03) * .7 + bp(noise(d), 2500, 6000) * env_exp(d, .006) * .4)
def flap():
    d = .42; x_t = t_(d)
    return norm(lp(noise(d), 700) * np.sin(np.pi * np.clip(x_t / d, 0, 1)) ** 2.5 + lp(noise(d), 200) * env_exp(d, .08) * .6)
for e in EV:
    t, tp = e['t'], e['type']
    if tp == 'screen_drop': add(fol, clack(.8, 1), .28, .42, 0); add(fol, creak(.8), .02, .14, .2)
    elif tp == 'screen_lift': add(fol, creak(1), t, .16, .2); add(fol, clack(.65, 1), t + .36, .28, 0); add(fol, whoosh(.35, 1), t + .05, .1, 0)
    elif tp == 'pull':
        d = e['dur']; nm = e['name']
        small = nm in ('mtnLit', 'shade', 'header')
        add(fol, scrape(d, 1.0 + .08 * (len(nm) % 5), .2), t, .26 if small else .36, (sum(map(ord, nm)) % 7 - 3) * .08)
        add(fol, squelch(140 + 12 * (len(nm) % 5)), t, .16, 0)
    elif tp == 'stamp':
        add(fol, scrape(e['dur'], 1.25, .1, attack=.004), t, .2, .3); add(fol, stamp(), t + e['dur'], .5, .3)
    elif tp == 'flap': add(fol, flap(), t - .1, .32, .2)
    elif tp == 'snap': add(fol, clack(.55, 1), t, .55, 0); add(fol, thump(1, 80), t, .5, 0)

# ================= фон =================
def seg_env(a, b, fi, fo): return np.clip(np.minimum((tt - a) / max(fi, 1e-3), (b - tt) / max(fo, 1e-3)), 0, 1)
room = lp(brown(DUR), 240) * .5 + bp(noise(DUR), 150, 900) * .07                   # шеберхана тоны
amb[:, 0] += room * .04; amb[:, 1] += room * .038
wind = (lp(noise(DUR), 800) * .6 + bp(noise(DUR), 1500, 5000) * .08) * (.55 + .45 * np.sin(2 * np.pi * .17 * tt + .7) ** 2)
wenv = seg_env(5.4, 11.2, .8, 1.0) * (1 + .6 * seg_env(LAND - .62, LAND + .05, .05, .05))   # J-cut: таулы жел, тыныштықта жалғыз
amb[:, 0] += wind * wenv * .05; amb[:, 1] += np.roll(wind, 900) * wenv * .05

# ================= араластыру =================
env_f = np.abs(fol).max(1); from scipy.ndimage import maximum_filter1d, uniform_filter1d
duck = 1 - .25 * np.clip(uniform_filter1d(maximum_filter1d(env_f, int(.05 * SR)), int(.08 * SR)) / (env_f.max() + 1e-9) * 2.5, 0, 1)
mix = mus * duck[:, None] * 1.0 + fol * .75 + amb
mix = limit(mix.astype(np.float32), .9)
os.makedirs(os.path.join(D, 'out'), exist_ok=True)
sf.write(os.path.join(D, 'out/mix.wav'), mix, SR)
open(os.path.join(D, 'out/instruments.txt'), 'w').write('\n'.join(['horn', 'trumpet', 'trombone', 'tuba', 'timpani', 'bass_drum', 'crash']))
print('mix →', os.path.join(D, 'out/mix.wav'), mix.shape, 'peak', float(np.abs(mix).max()))
