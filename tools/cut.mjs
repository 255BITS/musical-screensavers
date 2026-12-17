// For the demo movie only. Each scene runs at normal speed. The edit shows
// an excerpt of each one, preserving both live simulations during a dissolve.
export function excerpt() {
  const clips = [
    { name: 'wishes', in: 0 },
    // Two fresh crossings from different moments of the normal orbit.
    // Keep the edit on the downbeat as the trains exchange directions.
    { name: 'railway', in: 12.8, seed: 11, start: -3.14 },
    { name: 'railway', in: 19.2, seed: 36, start: -4.17, fade: 0 },
    { name: 'hearth', in: 25.6, seed: 713, start: -1.69, length: 15 },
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
