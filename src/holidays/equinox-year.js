import * as T from 'three';
import { TAU } from '../random.js';
import { uniform } from '../world.js';

// The line of a sail runs on to the edge of the picture, and what it passes
// over is in the next season. `turning` is the angle where the sweep began,
// how far it has come, the season it found, and how many more sails follow.
export const yearGLSL = /* glsl */ `
uniform vec4 turning;
uniform vec3 hub;
struct Season{int was;int now;float age;};
Season seasonAt(vec2 ndc){
  vec2 v=(ndc-hub.xy)*vec2(hub.z,1.);
  float age=turning.y-mod(turning.x-atan(v.y,v.x),6.2831853);
  float n=clamp(floor(age/1.5707963),-1.,turning.w);
  return Season(int(mod(turning.z+max(n,0.)+.5,4.)),int(mod(turning.z+1.+n+.5,4.)),n<0.?99.:age-n*1.5707963);
}
Season seasonOf(vec3 p){
  vec4 at=projectionMatrix*viewMatrix*vec4(p,1.);
  return seasonAt(at.xy/max(.01,at.w));
}
// Living things take a moment, and overshoot.
float sprout(float age,float delay){
  float x=clamp((age-delay)*2.6,0.,1.);
  return 1.-(1.-x)*(1.-x)*cos(4.7*x);
}
const vec3 sunlit[4]=vec3[4](vec3(.52,.66,1.05),vec3(1.06,1.02,.94),vec3(1.30,.90,.58),vec3(1.16,.66,.50));
const vec3 haze[4]=vec3[4](vec3(.27,.30,.47),vec3(.34,.60,.68),vec3(.80,.45,.18),vec3(.55,.18,.15));
vec3 light4(Season s,float k){return mix(sunlit[s.was],sunlit[s.now],k);}
vec3 haze4(Season s,float k){return mix(haze[s.was],haze[s.now],k);}
`;

const winter = 0,
  spring = 1;
export const seasons = 4;

// Who turns the year, and when.
export function year(w, rng, { special, forced }) {
  const turning = (w.uniforms.turning = uniform(new T.Vector4(0, -1, winter, 0)));
  const hub = (w.uniforms.hub = uniform(new T.Vector3(0, 0, 1)));
  // Spring has the longest time; it is its day.
  const rest = special ? [7.5, 15, 11, 11] : [12, 15, 11, 11];
  let since = special ? 2.4 : 0,
    rounds = 0,
    sweeping = false,
    last = null;
  const v = turning.value;
  const state = {
    get sweeping() {
      return sweeping;
    },
    get season() {
      return v.z;
    },
    get wheel() {
      return sweeping && v.w > 0;
    },
    // Seconds that there will still be flowers.
    get warm() {
      const wheel = forced ? rounds === 0 : rounds % 2 === 1;
      if (v.z === winter) return sweeping ? rest[spring] : 0;
      if (v.z === spring) return sweeping ? (v.w ? 0 : rest[2]) : rest[spring] - since + (wheel ? 0 : rest[2]);
      return v.z === 2 && !sweeping ? rest[2] - since : 0;
    },
    step(dt, air) {
      if (sweeping) return;
      // The mill coasts between seasons. A fresh beat can start the
      // next sweep early. Keep the multi-sail flourish for actual music.
      since += dt * (forced ? 1 : 0.62 + 0.38 * Math.min(1, air.level * 3));
      const long = forced && v.z === spring && rounds === 0 ? 3 : rest[v.z];
      if (since < long || (!air.accent.fresh && since < long + 1.2)) return;
      sweeping = true;
      v.y = 0;
      v.x = last ?? 0;
      // Now and then all four sails work, and the year goes round like a wheel.
      v.w = v.z === spring && (forced ? rounds === 0 : air.accent.fresh && rounds % 2 === 1) ? 7 : 0;
      if (v.z === spring) rounds++;
    },
    // The angle of the first sail as the camera sees it.
    follow(x, y, angle, aspect) {
      hub.value.set(x, y, aspect);
      if (last !== null && sweeping) {
        let d = last - angle;
        d -= TAU * Math.round(d / TAU);
        v.y += Math.max(0, d);
        if (v.y > TAU + (v.w * TAU) / 4 + 1.2) {
          v.z = (v.z + 1 + v.w) % seasons;
          v.y = -1;
          v.w = 0;
          since = 0;
          sweeping = false;
        }
      }
      last = angle;
    },
  };
  return state;
}
