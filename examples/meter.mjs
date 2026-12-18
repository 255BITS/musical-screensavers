// Standalone for the --media player kit and the offline transition lab.
// Keep the window, edges and onset detector in sync with audio/meter.py.
// This meter accepts samples from a player. It never opens an audio input.
export function musicMeter(rate = 24000) {
  if (!Number.isFinite(rate) || rate < 8000 || rate > 384000) throw RangeError('Invalid sample rate');
  const size = 2 ** Math.round(Math.log2((1024 * rate) / 24000));
  const hop = Math.round((512 * rate) / 24000);
  const fft = new Float64Array(size);
  const imag = new Float64Array(size);
  const indices = new Uint16Array(size);
  const hann = new Float64Array(size);
  const sine = new Float64Array(size);
  const cosine = new Float64Array(size);
  const edges = [32, 72, 123, 190, 316, 515, 846, 1320, 2150, 3260, 4860, 7100, 10500].map((f) =>
    Math.max(1, Math.min(size / 2, Math.round((f * size) / rate)))
  );
  for (let i = 0; i < size; i++) {
    const x = (i * 2 * Math.PI) / size;
    cosine[i] = Math.cos(x);
    sine[i] = -Math.sin(x);
    hann[i] = (0.5 - 0.5 * cosine[i]) / size;
    indices[i] = (indices[i >> 1] >> 1) | ((i & 1) * (size >> 1));
  }

  // Left and right are the real and imaginary parts of a single FFT.
  // Averaging the power in bins k and -k cancels the cross terms, so
  // even a hard-panned or opposite-phase note reaches the networks.
  const bands = new Float64Array(12);
  function spectrum(left, right, end) {
    for (let i = 0, j = end - size; i < size; i++, j++) {
      const k = indices[i];
      fft[k] = (left[j] ?? 0) * hann[i];
      imag[k] = (right[j] ?? 0) * hann[i];
    }
    for (let w = 1; w < size; w *= 2) {
      const step = size / (2 * w);
      for (let base = 0; base < size; base += w * 2) {
        for (let i = base, k = 0; i < base + w; i++, k += step) {
          const j = i + w;
          const u = fft[j] * cosine[k] - imag[j] * sine[k];
          const v = fft[j] * sine[k] + imag[j] * cosine[k];
          fft[j] = fft[i] - u;
          imag[j] = imag[i] - v;
          fft[i] += u;
          imag[i] += v;
        }
      }
    }
    for (let i = 0; i < 12; i++) {
      let power = 0;
      for (let j = edges[i]; j < edges[i + 1]; j++)
        power += fft[j] ** 2 + imag[j] ** 2 + fft[size - j] ** 2 + imag[size - j] ** 2;
      bands[i] = Math.sqrt(power / (2 * 0.375));
    }
  }

  const bound = (x) => Math.min(1, Math.max(0, x));
  const peaks = new Float64Array(12);
  const peak = new Float64Array(3);
  const slow = new Float64Array(3);
  const prev = new Float64Array(3);
  const rise = new Float64Array(3);
  const controls = new Float64Array(18);
  let wait;
  function reset() {
    peaks.fill(0.002);
    peak.fill(0.003);
    slow.fill(0);
    prev.fill(0);
    controls.fill(0);
    wait = 0;
  }
  reset();
  function read(left, right = left, end = left.length) {
    spectrum(left, right, end);
    const energies = [
      Math.hypot(...bands.subarray(0, 3)),
      Math.hypot(...bands.subarray(3, 8)),
      Math.hypot(...bands.subarray(8)),
    ];
    const power = Math.hypot(...energies);
    const gate = bound((power - 0.000075) / 0.00069);
    const ref = Math.max(0.0009, power);
    for (let i = 0; i < 12; i++) {
      peaks[i] = Math.max(0.00076, peaks[i] * 0.9948, bands[i]);
      const value = gate * bound((bands[i] / Math.max(peaks[i], ref * (i >= 8 ? 0.165 : 0.28))) ** 0.85);
      controls[6 + i] += (value > controls[6 + i] ? 0.75 : 0.191) * (value - controls[6 + i]);
    }
    for (let i = 0; i < 3; i++) {
      peak[i] = Math.max(0.0013, peak[i] * 0.9948, energies[i]);
      const value = gate * bound((energies[i] / Math.max(peak[i], ref * (i === 2 ? 0.26 : 0.47))) ** 0.77);
      controls[i] += (value > controls[i] ? 0.7 : 0.123) * (value - controls[i]);
      slow[i] += 0.049 * (value - slow[i]);
      rise[i] = Math.max(0, value - prev[i]);
      prev[i] = value;
    }
    const onset = 1.06 * rise[0] + 0.44 * rise[1] + 0.25 * rise[2];
    const transient = Math.max(0, prev[0] - slow[0] - 0.075);
    controls[3] *= 0.799;
    if (wait <= 0 && onset + 0.4 * transient > 0.165 && gate > 0.095) {
      controls[3] = bound(1.51 * onset + 0.94 * transient);
      wait = 0.145;
    }
    wait -= hop / rate;
    controls[4] = gate * bound((Math.log10(Math.max(power, 0.000001)) + 4.14) / 2.16);
    controls[5] = Math.max(controls[5] * 0.795, bound(2.37 * rise[2] + 0.53 * rise[1]));
    return controls;
  }
  return { size, hop, read, reset };
}
