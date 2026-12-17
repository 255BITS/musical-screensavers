// The material ID travels with both the emitting surface and its halo.
// Only house and carriage lights take the full musical cue. Everything
// else defaults to steady light, including other instances of the same bulb.
export const lamp = Object.freeze({ steady: 7, house: 8, coach: 9 });

// A single budget per featured particle, even when a bass hit, a treble
// attack and a moving crest coincide. Motion has its own full-strength inputs.
export const shimmer = Object.freeze({ energy: 0.3, radius: 0.065 });
export const bloom = Object.freeze({ wishes: 0.17, railway: 0.18, illumination: 0.15, hearth: 0.145 });

export const lightingGLSL = /* glsl */ `
float shimmer(float cue){return 1.+${shimmer.energy}*clamp(cue,0.,1.);}
float shimmerSize(float cue){return 1.+${shimmer.radius}*clamp(cue,0.,1.);}
`;
