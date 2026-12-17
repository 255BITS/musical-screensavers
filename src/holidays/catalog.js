// Each production owns a 12-output musical director, three parallel
// 8-output fields and a 2-D particle model. This list also drives packaging.
export const catalog = {
  musicbox: { fields: ['carousel', 'gilt', 'streamer'], motif: 'carol' },
  midnight: { fields: ['skyline', 'cascade', 'confetti'], motif: 'dial' },
  woodchuck: { fields: ['pelt', 'burrow', 'catkin'], motif: 'sunrise' },
  courtship: { fields: ['plumage', 'petal', 'lantern'], motif: 'heart' },
  equinox: { fields: ['meadow', 'nectar', 'monarch'], motif: 'butterfly' },
};

export const seasonalModels = Object.entries(catalog).flatMap(([name, { fields, motif }]) => [
  name,
  ...fields,
  motif,
]);
