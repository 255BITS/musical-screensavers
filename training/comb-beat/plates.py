"""rows.npz -> plates.npz: the beat of each plate of each followed row, and
what can be measured of the wave.

  plates.py DIR   (also prints, row by row, which way and how fast its wave runs)

A plate is a bright bar standing at a fixed place of the body and wavering
about it. Its places along a row are laid out one plate spacing apart. At each,
the bar is read in every frame by the phase of a narrow wave of that spacing
(about a third of a spacing wide, so that a neighbour hardly leaks in):
  shift   where the bar is (positive: away from the crown) about its middle
          place in the window, in plate spacings
  shine   how strong it stands against its own middle value (log)
Runs of NEAR plates through LONG frames are kept (and halved to 30 readings a
second); the first of a run is the one
nearest the crown. Nothing links plates from frame to frame, so nothing can
slip from one plate to the next; a bar that goes half a spacing from its place
would wrap round, and windows where that comes close are dropped.
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

FPS = 19001 / 317
LONG, STRIDE, NEAR = 64, 3, 4  # frames in a window, frames between windows, plates in a run
RUN = 8  # plates in the longer runs the wave is measured on
FAINT = .0035  # a bar weaker than this is no plate


def spacings(up):
    """The plate spacing (half pixels) at each place of a row."""
    periods = np.arange(10, 27, .25)
    x = np.arange(up.shape[1])
    power = np.stack([ndimage.gaussian_filter1d((np.abs(ndimage.gaussian_filter1d(
        (up * np.exp(-2j * np.pi * x / p)).real, 14, axis=1) + 1j * ndimage.gaussian_filter1d(
        (up * np.exp(-2j * np.pi * x / p)).imag, 14, axis=1)) ** 2).mean(0), 30) for p in periods])
    return ndimage.gaussian_filter1d(periods[power.argmax(0)], 20), power.max(0)


class Row:
    def __init__(self, ky):
        up = ndimage.zoom(ky, (1, 2), order=3)  # half pixels
        self.up = up - ndimage.gaussian_filter1d(up, 10, axis=1)
        self.T, self.L = self.up.shape
        self.space, _ = spacings(self.up)
        places, x = [], 12.
        while x < self.L - 12:
            places.append(x)
            x += self.space[int(x)]
        self.places = np.array(places)
        x = np.arange(self.L)
        z = []
        for c in self.places:
            p = self.space[int(c)]
            u = x - c
            w = np.exp(-.5 * (u / (.36 * p)) ** 2)
            z.append(self.up @ (w * np.exp(-2j * np.pi * u / p)) / w.sum())
        self.z = np.array(z)  # plate, frame

    def windows(self, long, near, stride):
        for t0 in range(0, self.T - long + 1, stride):
            z = self.z[:, t0:t0 + long]
            unit = z / (np.abs(z) + 1e-12)
            middle = unit.mean(1, keepdims=True)
            # about the plate's own middle place in this window: never more than
            # half a spacing from it, so nothing has to be unwound
            where = -np.angle(unit * np.conj(middle)) / (2 * np.pi)
            strong = np.abs(z)
            for i in range(len(self.places) - near + 1):
                shift, a = where[i:i + near], strong[i:i + near]
                if np.median(a) < FAINT or (np.abs(shift) > .44).mean() > .08 or shift.std() < .03:
                    continue
                shine = np.log(np.clip(a / np.median(a), .2, 6))
                shine -= np.median(shine, axis=1, keepdims=True)
                yield np.stack([shift, shine], 1), self.space[int(self.places[i])], t0, self.places[i:i + near]


def halved(x):
    """60 readings a second made 30."""
    return x.reshape(*x.shape[:-1], x.shape[-1] // 2, 2).mean(-1)


def travel(row):
    """The wave of one row without any network: the two-way spectrum of the
    bars' strength (plate x time). None if too few neighbours stand out."""
    a = np.abs(row.z)
    i = np.flatnonzero(np.median(a, 1) > FAINT)
    if not len(i):
        return None
    i = max(np.split(i, np.flatnonzero(np.diff(i) > 1) + 1), key=len)
    if len(i) < 8:
        return None
    s = a[i] / np.median(a[i], 1, keepdims=True)
    s = s - ndimage.gaussian_filter1d(s, 15, axis=1)
    s = (s - s.mean()) * np.hanning(s.shape[1])[None]
    power = np.abs(np.fft.fft2(s, (128, 1024))) ** 2
    k, f = np.meshgrid(np.fft.fftfreq(128), np.fft.fftfreq(1024, 1 / FPS), indexing='ij')
    band = (f > 1.5) & (f < 15)
    peak = np.unravel_index(np.argmax(power * band), power.shape)
    # negative wave numbers at positive frequency run away from the crown
    away, toward = power[band & (k < -.02)].sum(), power[band & (k > .02)].sum()
    return dict(plates=len(i), hz=round(float(f[peak]), 1), wavelength=round(float(1 / max(abs(k[peak]), 1 / 128)), 1),
                way='away' if k[peak] < 0 else 'toward', away_over_toward=round(float(away / toward), 1))


def main(where):
    rows = np.load(where + '/rows.npz')
    keys = sorted(k for k in rows.files if not k.endswith((':c', ':A')))
    X, group, spans, drawn = [], [], [], {}
    longer, whose = [], []
    for key in keys:
        row = Row(rows[key])
        picture = np.stack([np.clip(128 + 1100 * row.up, 0, 255).astype(np.uint8)] * 3, -1)
        count = 0
        for x, space, t0, places in row.windows(LONG, NEAR, STRIDE):
            X.append(halved(x))
            group.append(key)
            spans.append(space)
            count += 1
            if t0 % LONG < STRIDE:  # some of the readings, to look at
                for k in range(LONG):
                    picture[t0 + k, int(np.clip(places[0] + x[0, 0, k] * space, 0, row.L - 1))] = (255, 60, 60)
        drawn[key] = picture
        six = [halved(r[0]) for r in row.windows(LONG, RUN, 16)]
        longer += six
        whose += [key] * len(six)
        print(key, 'runs', count, 'longer', len(six), 'spacing px', round(float(np.median(row.space)) / 2, 1),
              'wave', travel(row), flush=True)
    X = np.array(X, np.float32)  # run, plate, (shift, shine), reading
    group, longer, whose = np.array(group), np.array(longer, np.float32), np.array(whose)
    animals = np.char.partition(group, '-')[:, 0]
    for a in sorted(set(animals)):
        print(a, 'runs', int((animals == a).sum()), 'longer', int(np.char.startswith(whose, a).sum()) if len(whose) else 0)
    print('runs', X.shape, 'spread', X.std((0, 1, 3)), 'spacing px', np.median(spans) / 2)
    np.savez_compressed(where + '/plates.npz', X=X, group=group, long=longer, long_group=whose)
    for n, key in enumerate(('bell-2:0', 'peak-1:1')):
        im = Image.fromarray(drawn[key])
        im.resize((im.width * 2, im.height * 4), Image.NEAREST).save(f'{where}/tracks{n}.png')


if __name__ == '__main__':
    main(sys.argv[1])
