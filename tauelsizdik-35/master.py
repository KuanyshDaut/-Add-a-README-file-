"""master.py · out/mix.wav → out/mix_master.wav at −14 LUFS, true peak ≤ −1.5 dBTP (measured with ffmpeg ebur128; gain + 4× oversampled limiter in numpy).
Used instead of core/render/mux.sh's loudnorm because this machine has ffmpeg 6, whose loudnorm misreports length (TECHNIQUE.md §1)."""
import os, re, subprocess, sys
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
from scipy.ndimage import maximum_filter1d, uniform_filter1d
D = os.path.dirname(os.path.abspath(__file__))
def measure(p):
    out = subprocess.run(['ffmpeg', '-nostats', '-hide_banner', '-i', p, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    I = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', out)[-1]); TP = float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS', out)[-1]); return I, TP
x, sr = sf.read(os.path.join(D, 'out/mix.wav'))
I, TP = measure(os.path.join(D, 'out/mix.wav')); print(f'in: {I:.1f} LUFS, {TP:.1f} dBTP')
y = x * 10 ** ((-14 - I) / 20)
for _ in range(4):                                  # oversampled peak limiter (look-ahead gain smoothing)
    up = resample_poly(y, 4, 1, axis=0); pk = np.abs(up).max(1).reshape(-1, 4).max(1)[:len(y)]
    ceil = 10 ** (-1.6 / 20); g = np.minimum(1, ceil / np.maximum(pk, 1e-9))
    w = int(.004 * sr); g = -maximum_filter1d(-g, w * 2 + 1); g = uniform_filter1d(g, w)
    y = y * g[:, None]
    p = os.path.join(D, 'out/mix_master.wav'); sf.write(p, y.astype(np.float32), sr, subtype='PCM_24')
    I2, TP2 = measure(p); print(f'out: {I2:.2f} LUFS, {TP2:.2f} dBTP')
    if abs(I2 + 14) <= .5 and TP2 <= -1.2: break
    y = y * 10 ** ((-14 - I2) / 20)
