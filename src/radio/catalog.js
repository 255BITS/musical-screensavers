// The order within a family gives a direction to the setlist model's
// last pair of controls. The three fields run concurrently in the atlas.
export const pieces = {
  orrery: ['sky', 'orbit', 'machined', 'drift'],
  pulsar: ['sky', 'drift', 'orbit', 'caustic'],
  rings: ['sky', 'orbit', 'strata', 'drift'],
  stardust: ['sky', 'drift', 'braid', 'caustic'],
  redshift: ['sky', 'circuit', 'drift', 'orbit'],
  eclipse: ['sky', 'corona', 'drift', 'tide'],
  vitrail: ['sky', 'facet', 'circuit', 'orbit'],
  comb: ['sky', 'cilia', 'tide', 'overtone'],
  mirage: ['sky', 'strata', 'corona', 'caustic'],

  medusa: ['living', 'tide', 'braid', 'caustic'],
  shoal: ['living', 'pinion', 'tide', 'caustic'],
  garden: ['living', 'calyx', 'pinion', 'tide'],
  murmuration: ['living', 'pinion', 'strata', 'braid'],
  dunes: ['living', 'strata', 'tide', 'caustic'],
  octopus: ['living', 'tendril', 'chromatophore', 'tide'],
  moonbell: ['living', 'cilia', 'tendril', 'caustic'],
  manta: ['living', 'pinion', 'tide', 'chromatophore'],
  cuttle: ['living', 'chromatophore', 'cilia', 'braid'],

  keys: ['kinetic', 'impact', 'machined', 'overtone'],
  pendulum: ['kinetic', 'overtone', 'impact', 'orbit'],
  turntable: ['kinetic', 'machined', 'overtone', 'circuit'],
  metropolis: ['kinetic', 'circuit', 'machined', 'tide'],
  marbles: ['kinetic', 'impact', 'orbit', 'circuit'],
  trefoil: ['kinetic', 'braid', 'orbit', 'facet'],
  harmonograph: ['kinetic', 'overtone', 'braid', 'drift'],
  bloom: ['kinetic', 'calyx', 'facet', 'machined'],
  lava: ['kinetic', 'viscous', 'tide', 'impact'],

  silks: ['light', 'braid', 'tide', 'drift'],
  prism: ['light', 'caustic', 'calyx', 'overtone'],
  ferro: ['light', 'caustic', 'impact', 'tide'],
  helix: ['light', 'braid', 'overtone', 'pinion'],
  terrain: ['light', 'overtone', 'strata', 'circuit'],
  agate: ['light', 'viscous', 'caustic', 'strata'],
  iris: ['light', 'corona', 'calyx', 'overtone'],
  mosaic: ['light', 'facet', 'caustic', 'pinion'],
  julia: ['light', 'viscous', 'drift', 'braid'],
};
export const families = [...new Set(Object.values(pieces).map(([group]) => group))];
export const names = Object.keys(pieces);
export const fields = [...new Set(Object.values(pieces).flatMap(([, ...local]) => local))];
export const responseModels = ['downbeat', 'afterglow', 'legato'];
export const radioModels = ['setlist', ...names, ...fields];
