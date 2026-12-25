// The owl on its branch wears feathers, not a painted skin: small vanes that
// grow out of the carved body, lie downwards one over the other and stand off
// it a little, so that its outline is ragged and its breast is streaked.
const golden = 0.6180339887;

// Where feathers grow on the carved animal: evenly, never two in one place.
export function plumage({ position, normal, bone, tint, index }, most = 620) {
  const out = { seat: [], way: [], face: [], joint: [], dye_: [], trait: [] };
  const n = Math.max(...index) + 1,
    cell = 0.05,
    taken = new Map();
  const key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let k = 0, i = 0; k < n && out.trait.length < 4 * most; k++) {
    // Through all of them, in long strides.
    i = Math.floor(((k * golden) % 1) * n);
    const [x, y, z] = [0, 1, 2].map((a) => position[3 * i + a]),
      m = [0, 1, 2].map((a) => normal[3 * i + a]);
    const head = bone[4 * i];
    const face = head > 0.7 && x > 0.05 && Math.hypot(y - 0.55, Math.abs(z) - 0.07) < 0.1;
    if (face || y > 0.74 || (y < 0 && x > 0.03)) continue;
    const gap = head > 0.6 ? 0.026 : 0.034;
    let free = true;
    for (let a = -1; a <= 1 && free; a++)
      for (let b = -1; b <= 1 && free; b++)
        for (let c = -1; c <= 1 && free; c++)
          for (const o of taken.get(key(x + a * cell, y + b * cell, z + c * cell)) ?? [])
            if (Math.hypot(o[0] - x, o[1] - y, o[2] - z) < gap) free = false;
    if (!free) continue;
    const at = key(x, y, z);
    taken.set(at, [...(taken.get(at) ?? []), [x, y, z]]);
    const h = (k * 0.754877) % 1,
      // On the head they stream away from the face, below they hang.
      want = head > 0.6 ? [-0.5, -0.55 + 1.2 * (y - 0.55), 1.6 * z] : [-0.12, -1, 0.35 * z + 0.25 * (h - 0.5)],
      up = want.reduce((s, v, a) => s + v * m[a], 0),
      flat = want.map((v, a) => v - up * m[a]),
      l = Math.hypot(...flat) || 1;
    const wing = head < 0.4 && Math.abs(z) > 0.12;
    out.seat.push(x, y, z);
    out.way.push(...flat.map((v) => v / l));
    out.face.push(...m);
    out.joint.push(...bone.slice(4 * i, 4 * i + 4));
    out.dye_.push(...tint.slice(4 * i, 4 * i + 3), h);
    out.trait.push(
      (head > 0.6 ? 0.055 : wing ? 0.15 : 0.1) * (0.75 + 0.5 * h),
      head > 0.6 ? 0.017 : wing ? 0.03 : 0.026,
      wing || y < 0 ? 1 : 0,
      h,
    );
  }
  return out;
}

export const vaneVertex = /* glsl */ `
attribute vec3 seat,way,face;
attribute vec4 joint,dye_,trait;
varying vec3 at,n,loc;
varying vec4 coat;
varying vec4 vane; // across, along, dark or pale, luck
void main(){
  float u=position.y,s=position.x,lift=trait.w>.82?.42:.2;
  vec3 side=cross(face,way);
  vec3 p=seat-way*trait.x*.25+way*trait.x*u+side*s*trait.y+face*(.006+trait.x*(lift*u*u-.12*s*s));
  vec3 m=normalize(face-way*lift*u+side*s*.55);
  loc=p;
  pose(p,m,joint);
  p=stand(p,foot);
  m.xz=turn(place.z)*m.xz;
  at=p;n=m;coat=vec4(dye_.rgb,.6);
  vane=vec4(s,u,trait.z,trait.w);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;
// Cuts the vane out of its ribbon, and says how dark it is there: a black
// shaft that spreads towards the tip on the breast, broken bars on the wings.
export const vaneGLSL = /* glsl */ `
varying vec4 vane;
float ink_;
void cutVane(){
  float s=abs(vane.x),u=vane.y,px=fwidth(vane.x)+1e-4,near_=smoothstep(.8,.25,px);
  float w=pow(sin(3.1416*pow(sat(u*.93+.05),.8)),.6);
  w*=1.-.35*near_*step(.7,noise(vec2(u*9.-s*3.+vane.w*50.,vane.w*31.)));
  if(s>w)discard;
  float streak=smoothstep(.5,.1,s/(.25+.8*u))*smoothstep(.1,.5,u);
  float bars=smoothstep(.35,.65,noise(vec2(u*5.5+vane.w*40.,s*1.6+vane.w*9.)));
  ink_=mix(1.-.8*streak,.3+.8*bars,vane.z*.75+.12)*(.55+.9*vane.w);
  ink_*=.35+.8*smoothstep(0.,.55,u);
  ink_*=mix(1.,.8+.3*cos(40.*(u-.7*s)),smoothstep(.12,.04,px));
}
`;
