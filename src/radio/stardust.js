// The spiral is made from the same stars throughout. The loose outer
// streams lag behind the core, most of all on a sustained swell.
import * as T from 'three';
import { gradual } from '../gradual.js';
import { clamp, mix } from '../random.js';
import { uniform } from '../world.js';
import { glimmer } from './glimmer.js';
import { heavens } from './sky.js';
import { backdrop, lightLayers, scatter, sheet, studio, additive } from './stage.js';

export const stardust = gradual(function* (models, seed) {
  const w = studio(models, seed, 'stardust', { bloom: 0.132, exposure: 0.88 });
  const tints = [
    [0xff894e, 0xed4c68, 0x59c8ff],
    [0xfbb34c, 0x932df9, 0x89cfff],
    [0xffc77b, 0xeb4882, 0x6f87f2],
  ];
  w.palette(...tints);
  const { design: v, uniforms: u } = w;
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  u.orbit = uniform(new T.Vector4());
  backdrop(
    w,
    `${heavens}
    vec3 sky(vec3 ray,vec2 xy){return heavens(ray)*.72+vec3(.004,.003,.012);}`,
  );
  yield;
  galaxy(w);

  const now = { elapsed: 0, swell: 0, pulse: 0 },
    last = { ...now };
  w.simulations.push((dt) => {
    Object.assign(last, now);
    const active = w.musicActivity ?? 1,
      { response, drive } = w.meter,
      hit = active * clamp(response.punch[0] + 0.35 * response.punch[2]),
      want = active * clamp(0.91 * drive + 0.48 * hit + 0.26 * w.foresight.signal[1]);
    now.elapsed += dt * (still ? 0.35 : 1) * (0.25 + 0.65 * active + 0.3 * want);
    now.swell += (want - now.swell) * -Math.expm1(-dt * (want > now.swell ? 1.15 : 0.46));
    now.pulse += (hit - now.pulse) * -Math.expm1(-dt * (hit > now.pulse ? 9 : 2.7));
  });
  w.updates.push((_, f) => {
    const t = mix(last.elapsed, now.elapsed, f),
      swell = mix(last.swell, now.swell, f) * (still ? 0.35 : 1),
      pulse = mix(last.pulse, now.pulse, f),
      azimuth = 0.24 * Math.sin(0.062 * t + v[4]) + 0.11 * v[1],
      height = 8.35 + 0.76 * Math.sin(0.095 * t + v[5]) + 0.5 * w.movement.pose[5],
      radius = 13.3 + 1.6 * swell;
    u.orbit.value.set(t, swell, pulse, 0.3 * v[3]);
    // A little below the core compensates for the foreshortened far arm.
    w.view([radius * Math.sin(azimuth), height, radius * Math.cos(azimuth)], [0, 0, 1], 39, 1.52);
  });
  w.hero = () => ({ at: [0, 0, 0], radius: 1.3, normal: [0, 1, 0], turn: 0.054 * u.orbit.value.x });
  return w;
});

function galaxy(w) {
  // Stable star IDs hold an arm as local fields drift. The built-up light
  // of faint stars reveals the spiral even in complete silence.
  const code = 'uniform vec4 orbit;';
  const spiral = `
    float arms=floor(3.4+1.16*sin(salt));
    vec3 coin=vec3(hash21(vec2(id,salt)),hash21(vec2(id,42.)),hash21(vec2(salt,id)));
    float d=pow(coin.x,1.57);
    float b=beat(int(11.99*d));
    // Wind one arm tighter as its neighbour opens. A vertical
    // wriggle reaches the edge later. All three point layers agree.
    vec3 density=chordAt(d,mod(id,arms)/arms);
    float winding=3.23+.081*density.y+.5*movement.x+.038*strain().y+orbit.w;
    float theta=tau*mod(id,arms)/arms+winding*log(d+.133)+orbit.x*.054;
    float haze=coin.y<.25?1.:.18;
    float width=(haze+.152)*(1.+.32*movement.y+.13*wash.y);
    theta+=width*(1.4*C.z+.73*B.z+.62*E.x)+2.68*haze*(coin.z-.5)+.19*A.x;
    float r=6.3*d*(1.-.057*density.x)+(.086+.39*d)*A.y+.16*D.w+.062*E.w+.063*b;
    float pinch=.71*bell(5.9*d)+.17+.4*haze;
    float h=pinch*(.63*A.z+.33*C.x+.12*F.z+.45*(coin.y-.48));
    h+=.12*density.z*sin(2.*theta+coin.y*3.);
    // Stars near the edge of each arm drift furthest. A low-density
    // fringe trails the dense core but stays attached to its own arm.
    float outer=smoothstep(.21,.93,d);
    float pull=orbit.y*outer*(.53+.47*coin.z);
    theta-=pull*(1.27+.43*sin(theta+orbit.x*.14));
    r*=1.+.27*pull;
    h+=.48*pull*sin(theta*2.+orbit.x*.21);
    float ring=orbit.z*bell(5.*(d-.31));
    p=vec3(r*cos(theta),h+.13*ring,r*sin(theta));
    float nursery=bell(2.5*D.y+sin(theta*3.2+orbit.x*.17+.25*reverb.x));
    float gas=.45*E.z+.26*B.y+.61*d+.24*F.x;
    vec3 dust=mix(dye[1],dye[2],sat(.68+gas-.61*nursery+.24*wash.x));
    paint=mix(vec3(1.,.93,.72),mix(dye[0],dust,smoothstep(.06,.42,d)),smoothstep(.002,.097,d));
    paint=mix(paint,vec3(1.,.95,.84),.5*ring);
    float lane=bell((C.z+.39*B.z+.38*E.x-.34)*4.2);
    float wave=bell((d+.31-fract(orbit.x*.13)*1.62)*10.);
    float power=(1.-smoothstep(.78,1.04,d))*(.68+.39*D.x+.21*E.w)
      *(1.-.87*lane)*(.23+.68*smoothstep(.04,.4,d))*(1.+wave*(.22+.63*lightLevel.w)+.32*nursery*lightLevel.x);
    power*=1.+.6*ring+.36*pull;
  `;
  const clusters = scatter(
    w,
    91840,
    spiral +
      `
    size=.77*(.042+.042*coin.z+.015*A.w)*(.72+.34*d);
    alpha=(.12+.74*coin.y*coin.y)*power*shimmer(.79*b+.56*crest(d));
  `,
    {
      points: true,
      code,
      // Recover the bright center of a point after bilinear reconstruction.
      // Match integrated light and drop the near-transparent outer edge.
      fragment: `
        float r2=dot(st,st);
        float light=1.21*exp(-5.9*r2)+.103*exp(-1.72*r2);
        gl_FragColor=vec4(paint,alpha*light);
      `,
    },
  );
  const gas = scatter(
    w,
    2560,
    spiral +
      `
    size=.38+.27*coin.y+.12*B.z;
    alpha=power*.044*(.97+gas)*(.61+d);
  `,
    { points: true, code },
  );
  lightLayers(w, [
    ['clusterLayer', 0.5, clusters],
    ['gasLayer', 0.15625, gas],
  ]);
  // Composite the two point layers in linear light, leaving space for the loose fringe.
  sheet(w, 1, 1, 1, 'p=vec3((st.x-.5)*18.,.12,(st.y-.5)*18.);', {
    order: 5,
    material: additive,
    fragmentCode: 'uniform vec2 pixelStep;uniform sampler2D clusterLayer,gasLayer;',
    fragment: `
      vec2 uv=gl_FragCoord.xy*pixelStep;
      gl_FragColor=vec4((texture2D(clusterLayer,uv).rgb+texture2D(gasLayer,uv).rgb)*(1.-smoothstep(8.1,9.,length(at.xz))),1.);`,
  });
  scatter(
    w,
    2048,
    spiral +
      `
    size=.74*(.081+.27*pow(coin.y,5.))*(.91+.41*lightBand(int(11.99*d))+.27*B.x+.25*glintHit.z*coin.z);
    angle=.062*clock+.143*E.w;
    paint+=.41;
    alpha=power*(.65+coin.z*2.7)*shimmer(pluck[idx%12]);
  `,
    { fragment: glimmer, code, order: 6 },
  );
}
