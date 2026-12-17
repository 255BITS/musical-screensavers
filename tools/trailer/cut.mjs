// Six pieces of the same live renderer, cut on waltz bars. The camera
// operates in model space. No screen captures or pre-rendered backgrounds.
export function trailerCut() {
  const sat = (x) => Math.min(1, Math.max(0, x));
  const ease = (x) => sat(x) ** 2 * (3 - 2 * sat(x));
  const mix = (a, b, x) => a + (b - a) * x;
  function crane(w, t) {
    const a = t * 0.29 + 0.68;
    const r = 4.86 + 0.29 * t;
    w.look([r * Math.sin(a), 2.8 + 0.4 * t, r * Math.cos(a)], [0, 3.27 + 0.41 * t, 0], 35.2);
    w.focus = 3.16;
    w.aperture = 4.67;
  }
  function wishes(w, t) {
    const g = ease(t / 9.84);
    w.look(
      [-0.96 + 0.182 * t, 1.86 + 0.52 * g, 14.86 + 2.33 * g],
      [0, 3.844 - 0.235 * g, -1.65],
      39.47 + 0.942 * g
    );
  }
  function railway(w, t) {
    const train = w.scene.getObjectByName('Midwinter Express');
    const sign = Math.cos(train.rotation.y),
      x = train.position.x;
    if (t < 3.2) {
      const p = t / 3.2;
      // Track the crank pins from the side as the train gathers speed.
      w.look(
        [x + sign * (-1.03 + 3.23 * p), 3.98 + 0.324 * p, 3.454 + 0.675 * p],
        [x + sign * (-0.706 + 0.941 * p), 3.949 + 0.341 * p, 0],
        34.02
      );
      w.focus = 2.91 + 0.913 * p;
      w.aperture = 5.2;
    } else if (t < 9.6) {
      const p = (t - 3.2) / 6.4;
      w.look(
        [sign * (4.899 - 0.94 * p), 5.107 - 0.91 * p, 15.25 + 1.13 * p],
        [sign * (-1.315 + 2.687 * p), 4.191 + 0.117 * p, 0],
        39.91
      );
      w.focus = 15.91;
    } else {
      const p = (t - 9.6) / 3.2;
      w.look(
        [x + sign * (6.29 + 0.363 * p), 5.718 - 1.158 * p, 2.075 + 0.927 * p],
        [x + sign * (1.044 - 0.495 * p), 4.424 + 0.125 * p, 0],
        37.77
      );
      w.focus = 5.041;
      w.aperture = 2.078;
    }
  }
  function hearth(w, t) {
    if (t < 4.8) {
      const p = t / 4.8;
      w.look(
        [-1.397 + 0.797 * p, 1.277 + 0.224 * p, 4.821 + 1.059 * p],
        [-0.091 - 0.099 * p, 0.738 + 0.158 * p, 1.982],
        32.75
      );
      w.focus = 2.715 + 0.931 * p;
      w.aperture = 6.17;
    } else {
      const p = (t - 4.8) / 8;
      w.look(
        [0.59 - 1.092 * p, 2.014 + 0.32 * p, 9.488 - 0.764 * p],
        [-0.228 + 0.19 * p, 2.09, 0.126],
        39.76
      );
      w.focus = 8.59 - 0.661 * p;
    }
  }
  function finale(w, t) {
    // Pull out from a living garland. The off-axis lens gives the final
    // title clear space while the whole tree and reflection stay in view.
    const a = Math.atan2(w.camera.position.x, w.camera.position.z);
    const reveal = ease(t / 4.963);
    const finish = ease((t - 5.733) / 2.714);
    const r = mix(7.195, 13.705, reveal) + 0.027 * t;
    const y = mix(3.142, 4.519, reveal) + 0.371 * Math.sin(t * 0.389);
    w.look([r * Math.sin(a), y, r * Math.cos(a)], [0, 4.137, 0], 42.38 + 0.83 * finish);
    w.camera.setViewOffset(1920, 1080, 451 * finish, 0, 1920, 1080);
  }
  function shot(name, at, camera, { seed, start = 0, length = 30 } = {}) {
    let simulation;
    return {
      name,
      at,
      start,
      seed,
      elapsed: 0,
      length,
      get world() {
        return simulation;
      },
      set world(w) {
        simulation = w;
        w.updates.push((t) => camera(w, t));
      },
    };
  }
  const entries = [
    shot('illumination', 0, crane),
    shot('wishes', 3.2, wishes),
    shot('railway', 12.8, railway, { seed: 11, start: -3.14 }),
    shot('railway', 19.2, (w, t) => railway(w, t + 6.4), { seed: 36, start: -4.17 }),
    shot('hearth', 25.6, hearth, { seed: 713, start: -3.92, length: 15 }),
    shot('illumination', 38.4, finale),
  ];
  return {
    entries,
    titles: false,
    current: entries[0],
    time: 0,
    visits: 1,
    blend: 0,
    outgoing: null,
    advance(t) {
      const next = entries.findLast((e) => t + 1e-6 >= e.at);
      const change = this.current !== next;
      this.time = t;
      this.current = next;
      next.elapsed = Math.max(0, Math.round((t - next.at) * 1e6) / 1e6);
      if (change) this.visits++;
      return change;
    },
  };
}
