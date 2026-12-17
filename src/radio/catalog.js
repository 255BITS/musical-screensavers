// The order within a family gives a direction to the setlist model's
// last pair of controls. The three fields run concurrently in the atlas.
export const pieces = {
  orrery: ['sky', 'orbit', 'machined', 'drift'],
  pulsar: ['sky', 'drift', 'orbit', 'caustic'],
  rings: ['sky', 'orbit', 'strata', 'drift'],
  stardust: ['sky', 'drift', 'braid', 'caustic'],
  redshift: ['sky', 'circuit', 'drift', 'orbit'],

  medusa: ['living', 'tide', 'braid', 'caustic'],
  shoal: ['living', 'pinion', 'tide', 'caustic'],
  garden: ['living', 'calyx', 'pinion', 'tide'],
  murmuration: ['living', 'pinion', 'strata', 'braid'],
  dunes: ['living', 'strata', 'tide', 'caustic'],

  keys: ['kinetic', 'impact', 'machined', 'overtone'],
  pendulum: ['kinetic', 'overtone', 'impact', 'orbit'],
  turntable: ['kinetic', 'machined', 'overtone', 'circuit'],
  metropolis: ['kinetic', 'circuit', 'machined', 'tide'],
  marbles: ['kinetic', 'impact', 'orbit', 'circuit'],

  silks: ['light', 'braid', 'tide', 'drift'],
  prism: ['light', 'caustic', 'calyx', 'overtone'],
  ferro: ['light', 'caustic', 'impact', 'tide'],
  helix: ['light', 'braid', 'overtone', 'pinion'],
  terrain: ['light', 'overtone', 'strata', 'circuit'],
};
export const families = [...new Set(Object.values(pieces).map(([group]) => group))];
export const names = Object.keys(pieces);
export const fields = [...new Set(Object.values(pieces).flatMap(([, ...local]) => local))];
export const radioModels = ['setlist', ...names, ...fields];
