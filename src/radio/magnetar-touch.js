// What the star's field does when something meets it, and how it lets go.
// Where the phoenix flies through the corona the loops bow and part round it (geometry), then
// ring on with the time course of a recorded knock (contact.js). The lines and the loops are
// never dimmed away: they are drawn in along their own length and grow back.
import * as T from 'three';
import { mix, smooth } from '../random.js';
import { uniform } from '../world.js';

// Seconds to draw in and to grow out again: the lines to the egg, then the coronal loops.
const lineIn = 0.65,
  lineOut = 2.2,
  loopIn = 1.2,
  loopOut = 2.6;

// state(): which of the two have nothing to hold on to just now.
export function grip(w, state) {
  // x: how far the lines reach, y: 1 while they are being drawn in, z: seconds since they
  // took hold, w: how high the loops stand.
  const value = (w.uniforms.grip = uniform(new T.Vector4(1, 0, 99, 1)));
  const is = [1, 0, 99, 1],
    was = [1, 0, 99, 1];
  w.simulations.push((dt) => {
    const { lines, loops } = state();
    for (let i = 0; i < 4; i++) was[i] = is[i];
    is[0] = Math.min(1, Math.max(0, is[0] + (lines ? -dt / lineIn : dt / lineOut)));
    is[1] = lines ? 1 : 0;
    is[2] = is[0] < 1 ? 0 : Math.min(99, is[2] + dt);
    is[3] = Math.min(1, Math.max(0, is[3] + (loops ? -dt / loopIn : dt / loopOut)));
  });
  w.updates.push((_, f) =>
    value.value.set(mix(was[0], is[0], f), is[1], mix(was[2], is[2], f), mix(was[3], is[3], f)),
  );
}

// The strands ring where the bird has been. place(out): where it is, returns its size or 0.
export function wingbeats(w, place) {
  const now = (w.uniforms.touchNow = uniform(0)),
    at = new T.Vector3(),
    every = 0.45;
  let next = 0,
    count = 0,
    answer = null;
  w.simulations.push((dt, air, t) => {
    w.touch.step(t, w.foresight.calm);
    if (t < next) return;
    const size = place(at);
    if (!size) return;
    next = t + every;
    answer = w.touch.knock(
      'wing' + (count++ % 16),
      { vn: 0.8, vt: 0.8, tilt: 0.2, spin: 0.5, size: 0.8 * size, slow: 2 },
      answer ?? undefined,
    );
    w.touch.mark(at, 0.35 * smooth(0.3, 0.7, size), 1.8 * size, answer, 2.4 * size);
  });
  w.updates.push((t) => (now.value = t));
}

// Where the bird pushes the loops aside: from torch, where it is, to wash_, where it just
// was, so that a dark way stays open behind it. brush.z is how hard, brush.w how wide.
export const brushGLSL = /* glsl */ `
uniform vec4 torch,brush;
uniform vec3 wash_;
// The offset in the picture's plane from that way to q, and in z how wide it is there.
vec3 offBird(vec3 q){
  vec2 s=wash_.xy-torch.xy,d=q.xy-torch.xy;
  float h=clamp(dot(d,s)/max(1.e-4,dot(s,s)),0.,1.);
  return vec3(d-s*h,brush.w*(1.-.55*h));
}
float brushed(vec3 q){
  if(brush.z<=0.)return 0.;
  vec3 d=offBird(q);
  return exp(-dot(d.xy,d.xy)/(d.z*d.z))*brush.z;
}
// Set by parted(): 1 where a strand met the bird head on and has to jump round it.
float through_=0.;
vec3 parted(vec3 q,float free_){
  through_=0.;
  if(brush.z<=0.)return q;
  vec3 d=offBird(q);
  float far=length(d.xy),wide=1.2*d.z;
  // Every strand goes round, in one smooth bow: none crowd at the edge of the way, and
  // those that would meet the bird head on are lifted over it, away from the star.
  float to=sqrt(far*far+wide*wide*exp(-.5*sq(far/wide)));
  vec2 over=d.xy+normalize(torch.xy-primary().xy)*.6*d.z*exp(-sq(far/d.z));
  through_=exp(-sq(length(over)/(.5*d.z)))*brush.z;
  q.xy+=(over/max(1.e-4,length(over))*to-d.xy)*brush.z*sat(free_*5.);
  return q;
}
`;

// The moonlets, for their own shader and for the lines which have to go round them.
export const moonGLSL = /* glsl */ `
vec3 moonAt(float n,float a_,float b_){
  float a=.12*swift+n*2.41+salt;
  return vec3(stellar.x*(2.53+.73*n+.61*cos(a)+.3*a_),.07-.9*n+.36*sin(a)+.16*movement.y+.45*stellar.w,.26+.15*b_);
}
`;
