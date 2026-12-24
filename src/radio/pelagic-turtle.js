import { assemble, cut, egg, join, rod, sculpt } from './sculpt.js';

// The head and the flippers of the green turtle, modeled as solids. They share
// the space of turtleBody in pelagic-bodies.js: x to a side, y up, z ahead.
const { abs, max, min, hypot } = Math;

export const EYE = [0.957, 0.062]; // z, y
export const head = (x, y, z) => {
  x = abs(x);
  // Neck, skull, cheeks, and a snout that ends in a beak.
  let d = rod(x * 0.86, y, z, [0, -0.045, 0.42], [0, 0.0, 0.84], 0.135, 0.098);
  d = join(d, egg(x, y, z, 0, 0.04, 0.9, 0.128, 0.118, 0.17), 0.05);
  d = join(d, egg(x, y, z, 0.085, -0.02, 0.88, 0.055, 0.066, 0.1), 0.05);
  d = join(d, egg(x, y, z, 0, 0.012, 1.02, 0.082, 0.078, 0.105), 0.06);
  d = join(d, rod(x, y, z, [0, 0.03, 1.08], [0, -0.05, 1.118], 0.04, 0.012), 0.05);
  d = join(d, egg(x, y, z, 0, -0.058, 0.985, 0.078, 0.036, 0.115), 0.022);
  // The mouth is a line with a slight smile.
  const line = -0.034 - 0.02 * max(0, 1 - ((z - 0.99) / 0.09) ** 2) + 0.03 * max(0, 0.94 - z) * 4;
  if (z > 0.89) d = cut(d, max(abs(y - line) - 0.0035, 0.05 - hypot(x * 0.6, max(0, z - 1.0))), 0.012);
  // A heavy brow, and the ball of the eye under it.
  d = cut(d, egg(x, y, z, 0.14, EYE[1], EYE[0], 0.03, 0.036, 0.05), 0.03);
  d = join(d, egg(x, y, z, 0.092, EYE[1], EYE[0], 0.034, 0.038, 0.043), 0.01);
  d = join(d, rod(x, y, z, [0.07, 0.108, 1.02], [0.118, 0.112, 0.93], 0.016, 0.022), 0.03);
  d = join(d, rod(x, y, z, [0.118, 0.112, 0.93], [0.128, 0.06, 0.86], 0.022, 0.016), 0.03);
  return d;
};
// A flipper is a flat blade with the arm inside its front edge.
const blade = (x, y, z, line, flat) => {
  let d = 9;
  for (let i = 1; i < line.length; i++) {
    const [ax, az, r] = line[i - 1],
      [bx, bz, s] = line[i];
    const e = rod(x, y * flat, z, [ax, 0, az], [bx, 0, bz], r, s);
    d = i > 1 ? join(d, e, 0.05) : e;
  }
  return d / (0.45 * flat);
};
const fore = (x, y, z) => {
  const d = blade(
    x,
    y + 0.02,
    z,
    [
      [0.3, 0.4, 0.13],
      [0.58, 0.44, 0.115],
      [0.84, 0.31, 0.1],
      [1.05, 0.05, 0.075],
      [1.17, -0.2, 0.035],
    ],
    5.2,
  );
  let arm = rod(x, y + 0.02, z, [0.3, 0, 0.42], [0.62, 0, 0.49], 0.062, 0.042);
  arm = join(arm, rod(x, y + 0.02, z, [0.62, 0, 0.49], [0.9, 0, 0.34], 0.042, 0.02), 0.04);
  arm = join(arm, rod(x, y + 0.02, z, [0.9, 0, 0.34], [1.16, 0, -0.1], 0.02, 0.01), 0.04);
  return join(d, arm, 0.05);
};
const hind = (x, y, z) => {
  const d = blade(
    x,
    y + 0.03,
    z,
    [
      [0.2, -0.45, 0.09],
      [0.36, -0.66, 0.085],
      [0.44, -0.86, 0.1],
      [0.45, -0.97, 0.07],
    ],
    4.6,
  );
  const arm = rod(x, y + 0.03, z, [0.2, 0, -0.45], [0.42, 0, -0.76], 0.05, 0.022);
  return join(d, arm, 0.05);
};

export function* turtleParts() {
  const none = () => [0, 0, 0, 0];
  const parts = [
    yield* sculpt(head, [-0.2, -0.22, 0.4], [0.2, 0.2, 1.17], 0.0135),
    yield* sculpt(fore, [0.14, -0.12, -0.28], [1.24, 0.08, 0.62], 0.0145),
    yield* sculpt(hind, [0.08, -0.12, -1.08], [0.58, 0.06, -0.32], 0.016),
  ];
  const whole = [];
  for (const part of parts) {
    whole.push(assemble([part], none));
    yield;
  }
  return whole;
}

export const turtleGLSL = /* glsl */ `
// limb: 0 head, 1 and 2 the wings, 3 and 4 the paddles behind.
vec3 turtleBend(int n,vec3 q,vec4 how){
  if(n==0){
    float k=sat((q.z-.45)/.6);
    q.y+=.05*how.w*sin(how.z-.8)*k*k;
    q.x+=.05*how.w*sin(.31*how.z)*k*k;
    return q;
  }
  if(n<3){
    // It flies: the whole wing beats, the tip comes late and the blade twists.
    float u=max(0.,q.x-.4);
    float a=how.w*sin(how.z-1.7*u),b=how.w*cos(how.z-1.7*u);
    float lift=(a*.56+.02)*u+.3*a*u*u;
    q.y+=lift+(q.z-.42+.75*u*u)*.5*b*smoothstep(0.,.5,u);
    q.x-=.32*lift*lift/(u+.12);
    q.z-=.2*b*u;
    return q;
  }
  float u=max(0.,-.5-q.z);
  float a=sin(.5*how.z+float(n)*1.6);
  q.y+=.35*how.w*a*u;
  q.x+=.18*how.w*cos(.5*how.z+float(n))*u;
  return q;
}
`;
