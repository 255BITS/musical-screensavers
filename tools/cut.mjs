// For the demo movie only. Each scene runs at normal speed. The edit shows
// an excerpt of each one, preserving both live simulations during a dissolve.
export const galleryClips = [
  // Bring the new image into focus on the first beat of its bar.
  ['turntable', 0, 2067704634],
  ['keys', 4, 1642285546],
  ['pendulum', 8, 2191386903],
  ['marbles', 10, 2067704634],
  ['metropolis', 12, 2067704634],
  ['redshift', 16, 798934057],
  ['pulsar', 18, 2067704634],
  ['rings', 20, 2067704634],
  ['stardust', 24, 1642285546],
  ['orrery', 28, 2067704634],
  ['garden', 32, 2067704634],
  ['medusa', 36, 2191386903],
  ['mycelium', 40, 2067704634],
  ['murmuration', 42, 2717766324],
  ['dunes', 44, 2067704634],
  ['ferro', 48, 2067704634],
  ['helix', 50, 2067704634],
  ['prism', 52, 1086820326],
  ['silks', 54, 2067704634],
  ['nave', 58, 2067704634],
].map(([name, time, seed]) => {
  const fade = [4, 16, 24, 28, 32, 36, 40, 48, 54, 58].includes(time) ? 0.8 : 0.5;
  return { name, seed, in: Math.max(0, time - 0.6 * fade), fade };
});

// Electric Reef keeps the breakdown for the moon jelly and lands the
// eclipse on the first downbeat after the pickup.
export const reefClips = [
  ['stardust', 0, 2067704634],
  ['medusa', 4, 2191386903],
  ['octopus', 8, 2067704634],
  ['cuttle', 14, 2067704634],
  ['comb', 17, 2067704634],
  ['manta', 20, 2067704634],
  ['eclipse', 24, 2560541880],
  ['iris', 28, 2067704634],
  ['mosaic', 30, 763791026],
  ['vitrail', 32, 600263607],
  ['agate', 36, 2067704634],
  ['moonbell', 40, 2067704634],
  ['lava', 44, 2300998452],
  ['julia', 48, 2067704634],
  ['trefoil', 52, 2300998452],
  ['harmonograph', 54, 2067704634],
  ['bloom', 56, 2202058308],
  ['mirage', 60, 160747124],
].map(([name, time, seed]) => {
  const fade = [4, 8, 20, 40, 44, 60].includes(time) ? 0.8 : time === 24 ? 0.267 : 0.4;
  return { name, seed, in: Math.max(0, time - 0.5 * fade), fade };
});

// Serialized into the offline renderer, so keep the director self-contained.
// The viewer normally chooses the transition. For this film each of
// the eight instruments gets a solo, with the midpoint on a scored cue.
export const crossingClips = [
  ['stardust', 0, 2067704634, 0],
  ['medusa', 4, 2191386903, 2.86, 'wave'],
  ['octopus', 10, 2067704634, 3.08, 'fireflies'],
  ['comb', 16, 2067704634, 2.76, 'ribbons'],
  ['eclipse', 20, 2560541880, 2.52, 'spiral'],
  ['redshift', 24, 798934057, 2.36, 'wormhole'],
  ['vitrail', 30, 1642285546, 2.74, 'honeycomb'],
  ['mirage', 36, 2191386903, 3.06, 'folds'],
  ['bloom', 42, 2067704634, 3.04, 'ink'],
  ['iris', 48, 2067704634, 2.48, 'spiral'],
  ['agate', 52, 2191386903, 2.51, 'wave'],
  ['manta', 56, 2067704634, 2.49, 'ribbons'],
  ['moonbell', 60, 2191386903, 2.95, 'fireflies'],
].map(([name, at, seed, fade, transition]) => ({ name, seed, transition, fade, in: at - 0.5 * fade }));

// One two-bar phrase for each world in Afterimages. Every transition
// family gets a single solo. The learned clock handles its local timing.
export const afterimagesClips = [
  ['polar', 709, '', 0],
  ['nautilus', 526, 'lotus', 2.86],
  ['magnetar', 709, 'droplets', 2.94],
  ['vault', 2067704634, 'weave', 2.68],
  ['koi', 709, 'comet', 2.67],
  ['cymatics', 526, 'ink', 2.46],
  ['tesla', 709, 'honeycomb', 2.57],
  ['metropolis', 2067704634, 'wave', 2.25],
  ['opal', 526, 'folds', 2.53],
  ['medusa', 2191386903, 'fireflies', 2.84],
  ['octopus', 2067704634, 'ribbons', 2.92],
  ['pulsar', 6709, 'wormhole', 2.64],
  ['julia', 2067704634, 'spiral', 2.98],
].map(([name, seed, transition, fade], i) => ({
  name,
  seed,
  transition: transition || undefined,
  fade,
  in: i === 0 ? 0 : 1 + i * 4 - fade / 2,
}));

// One score, six four-bar phrases. Each ends in a different material.
// Use one music clock through every cut, including the cold opening.
export const overtones = [
  [0, 'Overtones'],
  [10, 'Moonbow'],
  [20, 'Bell Glass'],
  [30, 'Afterburn'],
  [40, 'Night Bloom'],
  [50, 'Rain Rings'],
];

export const overtoneClips = [
  ['medusa', 2191386903, '', 0],
  ['octopus', 2067704634, 'ink', 2.9],
  ['magnetar', 121, 'wormhole', 2.87],
  ['eclipse', 2560541880, 'comet', 2.72],
  ['prism', 526, 'honeycomb', 2.7],
  ['vitrail', 713, 'folds', 2.99],
  ['dunes', 44, 'fireflies', 2.56],
  ['lava', 2319, 'wave', 2.76],
  ['julia', 2067704634, 'spiral', 2.96],
  ['garden', 32, 'weave', 3.11],
  ['koi', 709, 'lotus', 2.79],
  ['polar', 22700, 'droplets', 2.93],
].map(([name, seed, transition, fade], i) => ({
  name,
  seed,
  transition: transition || undefined,
  fade,
  start: 0,
  length: 31,
  in: i === 0 ? 0 : 1 + i * 5 - fade / 2,
}));

// Antiphon uses the same recording so we can hear what changed.
// Give the opening pair ten seconds each. Bring the switches between
// strings, vinyl and the highway in on the next two-bar downbeats.
export const antiphonClips = [
  ['medusa', 0, 2191386903, '', 0],
  ['octopus', 10, 2067704634, 'ink', 2.73],
  ['keys', 20, 1642285546, 'ribbons', 2.7],
  ['turntable', 25, 2067704634, 'spiral', 2.62],
  ['metropolis', 30, 2067704634, 'comet', 2.83],
  ['prism', 40, 526, 'honeycomb', 2.76],
  ['bloom', 45, 713, 'weave', 2.54],
  ['koi', 50, 709, 'lotus', 2.84],
].map(([name, at, seed, transition, fade]) => ({
  name,
  seed,
  transition: transition || undefined,
  fade,
  in: at === 0 ? 0 : 1 + at - fade / 2,
}));

// Gravity is one recording. Six four-bar phrases send the title from
// one medium into another. The film and the local jukebox share names.
export const gravity = [
  [0, 'Gravity'],
  [9.6, 'Sea Silk'],
  [19.2, 'Cathedral'],
  [28.8, 'Night Train'],
  [38.4, 'Heartbeat'],
  [48, 'Moonfall'],
];

export const gravityClips = [
  ['eclipse', 2560541880, '', 0],
  ['pulsar', 6709, 'wormhole', 2.9],
  ['medusa', 2191386903, 'droplets', 2.71],
  ['octopus', 2067704634, 'ink', 2.83],
  ['vitrail', 713, 'folds', 2.84],
  ['julia', 2067704634, 'spiral', 2.93],
  ['railway', 28, 'ribbons', 2.72, -3.14, 26],
  ['hearth', 17, 'fireflies', 2.8, -4.18, 18],
  ['cymatics', 526, 'comet', 2.53],
  ['prism', 526, 'honeycomb', 2.83],
  ['koi', 709, 'lotus', 2.87],
  ['mirage', 160747124, 'wave', 3.12],
].map(([name, seed, transition, fade, start = 0, length = 31], i) => ({
  name,
  seed,
  transition: transition || undefined,
  fade,
  start,
  length,
  in: i === 0 ? 0 : 1 + i * 4.8 - fade / 2,
}));

// One recording with three chapter titles. The film and the standalone
// playlist update the same track, so playback and its favorite survive.
export const movements = [
  [0, 'Cœur de mer'],
  [20, 'Éclipse'],
  [40, 'Lumière d’hiver'],
];

// The demo and the real-time paired playback test use this same order.
export const playlist = [
  ['overtones', overtones[0][1], overtones],
  ['gravity', gravity[0][1], gravity],
  ['lightwriting', movements[0][1], movements],
  ['afterimages', 'Afterimages'],
  ['electric-reef', 'Electric Reef'],
  ['crossings', 'Crossings'],
  ['night-drive', 'Night Drive'],
];

// Start each transition half a flight before its musical landing. Keep
// the first inscription above the wave and leave the last one to the tree.
export const lightwritingClips = [
  ['medusa', 0, 2191386903, 0],
  ['mirage', 4.375, 160747124, 2.83, 'wave'],
  ['koi', 10, 709, 2.98, 'droplets'],
  ['octopus', 15, 2067704634, 3.04, 'ink'],
  ['eclipse', 20, 2560541880, 2.76, 'wormhole'],
  ['julia', 25, 2067704634, 3.1, 'spiral'],
  ['vault', 30, 2067704634, 2.81, 'weave'],
  ['magnetar', 33.125, 709, 2.4, 'comet'],
  ['opal', 36.25, 526, 2.58, 'honeycomb'],
  ['polar', 40, 709, 3.17, 'lotus'],
  ['railway', 45, 28, 2.72, 'ribbons', -3.14, 26],
  ['hearth', 49.375, 17, 2.85, 'folds', -4.18, 18],
  ['illumination', 54.375, 713, 3.08, 'fireflies', -4.7, 20],
].map(([name, at, seed, fade, transition, start = 0, length = 31]) => ({
  name,
  seed,
  fade,
  transition,
  start,
  length,
  in: at === 0 ? 0 : 1 + at - fade / 2,
}));

export function excerpt(gallery, fadeAt = Infinity) {
  const clips = gallery || [
    // Arrive with the sleigh and stay for the writing on the lake.
    { name: 'wishes', in: 0, seed: 1, start: -2.85 },
    // Two fresh crossings from different moments of the normal orbit.
    // Keep the edit on the downbeat as the trains exchange directions.
    { name: 'railway', in: 12.8, seed: 28, start: -3.14 },
    { name: 'railway', in: 19.2, seed: 19, start: -13.4, length: 26, fade: 0 },
    { name: 'hearth', in: 25.6, seed: 17, start: -4.18, length: 15 },
    { name: 'hearth', in: 32, seed: 2, start: -4.55, length: 15, fade: 0.62 },
    { name: 'illumination', in: 38.4, seed: 713, length: 28 },
  ];
  const entries = clips.map((c) => ({ start: 0, length: 31, fade: 1.31, elapsed: 0, ...c }));
  return {
    entries,
    time: 0,
    visits: 1,
    blend: 0,
    current: entries[0],
    outgoing: null,
    advance(t) {
      this.time = t;
      const index = entries.findLastIndex((c) => c.in <= t);
      const changed = this.current !== entries[index];
      this.current = entries[index];
      this.current.elapsed = t - this.current.in;
      this.visits = index + 1;
      const q = this.current.fade ? Math.min(1, this.current.elapsed / this.current.fade) : 1;
      this.outgoing = q < 1 && index > 0 ? entries[index - 1] : null;
      if (this.outgoing) this.outgoing.elapsed = t - this.outgoing.in;
      this.blend = this.outgoing ? 1 - q * q * (3 - 2 * q) : 0;
      // The 64-second films request a final fade. Longer tests and
      // manual skips can arrive at a world that hasn't loaded yet.
      if (t >= fadeAt && this.current.world) {
        const w = this.current.world;
        w.fullExposure ??= w.exposure;
        w.exposure = w.fullExposure * Math.max(0, fadeAt + 1 - t) ** 2.4;
      }
      return changed;
    },
  };
}

export function playScore({ levels }) {
  window.testMusic = (t) => {
    const i = Math.min(levels.length - 1, Math.max(0, Math.floor((t * 24000) / 512)));
    const [bass, mid, high, beat, level, edge, ...detail] = levels[i];
    return { bass, mid, high, beat, level, edge, detail };
  };
}
