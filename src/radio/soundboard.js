import { clamp } from '../random.js';

// Where a low note, middle note and top note enter each composition.
// Measured in hundredths of the picture, from its upper left. These
// locate the players (e.g. boiler, carriage windows, star over the bridge).
// Transmission times and local response come from Soundboard.
export const contactPoints = {
  orrery: [50, 52, 26, 53, 71, 38],
  pulsar: [45, 60, 69, 39, 31, 55],
  rings: [45, 56, 21, 33, 78, 55],
  stardust: [48, 47, 67, 36, 32, 29],
  redshift: [52, 48, 20, 74, 71, 23],
  eclipse: [60, 42, 37, 54, 56, 24],
  vitrail: [52, 52, 32, 45, 66, 27],
  comb: [49, 42, 67, 67, 26, 21],
  mirage: [49, 71, 29, 58, 51, 33],
  polar: [37, 67, 65, 32, 35, 27],
  magnetar: [31, 57, 52, 42, 73, 38],
  medusa: [35, 29, 43, 56, 62, 28],
  mycelium: [50, 62, 30, 44, 68, 36],
  garden: [52, 50, 25, 63, 53, 31],
  murmuration: [65, 52, 34, 30, 69, 29],
  dunes: [32, 40, 69, 48, 50, 25],
  octopus: [49, 41, 34, 56, 69, 40],
  moonbell: [54, 35, 65, 54, 43, 28],
  manta: [59, 61, 28, 41, 74, 45],
  cuttle: [55, 45, 30, 37, 68, 59],
  koi: [44, 58, 64, 40, 34, 31],
  nautilus: [39, 50, 65, 48, 45, 24],
  keys: [27, 59, 51, 53, 75, 41],
  pendulum: [64, 61, 31, 52, 74, 32],
  turntable: [36, 47, 63, 57, 48, 26],
  metropolis: [47, 73, 26, 48, 78, 33],
  marbles: [50, 54, 24, 39, 70, 61],
  trefoil: [47, 65, 37, 38, 63, 34],
  harmonograph: [51, 45, 32, 48, 61, 25],
  bloom: [50, 50, 61, 64, 43, 33],
  lava: [51, 51, 31, 57, 63, 34],
  tesla: [52, 55, 31, 47, 70, 40],
  cymatics: [48, 52, 72, 66, 32, 39],
  silks: [38, 55, 57, 44, 75, 39],
  prism: [48, 49, 30, 37, 64, 57],
  ferro: [52, 57, 48, 32, 62, 27],
  helix: [30, 51, 64, 64, 75, 43],
  nave: [50, 74, 27, 56, 50, 38],
  agate: [52, 63, 30, 38, 68, 27],
  iris: [48, 49, 57, 27, 25, 55],
  mosaic: [62, 48, 29, 55, 42, 28],
  julia: [35, 55, 56, 37, 69, 65],
  opal: [49, 43, 27, 63, 69, 34],
  vault: [51, 56, 33, 62, 61, 31],
  wishes: [52, 73, 28, 61, 53, 31],
  railway: [36, 55, 63, 49, 45, 28],
  hearth: [42, 64, 73, 50, 39, 36],
  illumination: [49, 68, 42, 47, 48, 19],
  musicbox: [48, 63, 26, 53, 46, 25],
  midnight: [31, 49, 74, 57, 52, 24],
  woodchuck: [42, 61, 64, 57, 33, 35],
  courtship: [49, 68, 33, 54, 50, 32],
  equinox: [59, 51, 31, 53, 58, 25],
  powers: [50, 50, 33, 38, 68, 30],
  freighter: [46, 60, 60, 42, 40, 27],
  fractal: [42, 58, 63, 42, 37, 28],
  solstice: [50, 57, 38, 38, 62, 28],
  tessera: [34, 58, 66, 46, 50, 28],
  lampyris: [38, 64, 62, 50, 48, 30],
  epicycle: [36, 52, 62, 40, 48, 28],
  zoetrope: [50, 64, 32, 44, 68, 40],
  domino: [34, 66, 60, 46, 46, 30],
  umbra: [36, 52, 68, 42, 52, 26],
  reliquary: [42, 64, 62, 48, 50, 28],
  loom: [40, 64, 62, 46, 50, 28],
};

// Three straight paths in air plus the luminance of the sounding
// material. No picture, mesh, distance map or song is shipped with G.
export function geometry(sites, x, y, light, out) {
  for (let lane = 0; lane < 3; lane++) {
    const dx = x - sites[2 * lane] / 100,
      dy = y - sites[2 * lane + 1] / 100;
    out[lane] = clamp(2.22 * Math.hypot(1.26 * dx, dy) - 0.86, -1, 1);
    out[3 + lane * 2] = clamp(1.48 * dx, -1, 1);
    out[4 + lane * 2] = clamp(1.48 * dy, -1, 1);
  }
  out[9] = 2 * x - 1;
  out[10] = 2 * y - 1;
  out[11] = Math.sin(6.283185307 * x);
  out[12] = Math.sin(6.283185307 * y);
  out[13] = 2 * light - 1;
  out[14] = 2 * Math.sqrt(light) - 1;
  out[15] = 2 * light * light - 1;
  return out;
}
