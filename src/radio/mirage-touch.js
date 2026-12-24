// How the fleet, the towed moon and the water meet. Keeping clear is geometry (contact.js
// clear()), how a ship is jolted follows a recorded knock, and the rings that run over the
// lake take their time course from the same network. The wake of the moon is staging.
import * as T from 'three';
import { clamp, smooth } from '../random.js';
import { uniform } from '../world.js';
import { batch, scatter } from './stage.js';
import { Contact, contactGLSL, unseen } from './contact.js';

const trail = 24,
  every = 0.22, // s between two places of the moon's wake
  half = 0.78; // from the middle of a hull to the middle of each of its two bodies

export function harbor(w, models, seed, fleet) {
  const touch = (w.touch = new Contact(models, seed, w.uniforms));
  const u = w.uniforms;
  u.touchNow = uniform(0);
  // Nothing ploughs yet: a fourth number of 1, the default, would draw a wake from nowhere.
  u.moonTrail = uniform(Array.from({ length: trail }, () => new T.Vector4(0, 0, 0, 0)));
  u.moonLag = uniform(new T.Vector2()); // seconds since the last place, how hard it ploughs
  u.bump = uniform(new T.Vector4(0, 0, 0, -99));

  const ships = Array.from({ length: fleet }, (_, i) => ({
    here: i === 0,
    at: new T.Vector3(),
    way: new T.Vector3(),
    up: new T.Vector3(),
    mast: new T.Vector3(),
    beam: new T.Vector3(),
    scale: 1,
    off: new T.Vector3(),
    yaw: 0,
    heel: 0,
    struck: -99,
    side: 1,
    answer: null,
  }));
  // Two bodies to a hull, bow and stern, and the moon.
  const bodies = Array.from({ length: 2 * fleet + 1 }, (_, i) => ({
    at: new T.Vector3(),
    radius: 1,
    mass: i < 2 ? 30 : 1,
  }));
  const moon = bodies[2 * fleet];
  moon.mass = Infinity;
  const planet = new T.Vector3(),
    far = new T.Vector3(),
    off = new T.Vector3(),
    bow = new T.Vector3(),
    o = new Float64Array(6),
    hidden = (camera, at, radius) => {
      // Behind the planet, the whole of it.
      planet.set(u.globe.value.x, u.globe.value.y, u.globe.value.z).sub(camera.position);
      far.copy(at).sub(camera.position);
      const d = far.length(),
        g = planet.length();
      return d > g && far.angleTo(planet) + Math.asin(radius / d) < Math.asin(u.globe.value.w / g);
    };
  let last = null,
    sampled = -1,
    wet = false,
    before = -99,
    ripple = null;

  return {
    ships,
    // A ship joins the fleet where nobody can see it happen: behind the planet, or out of
    // the picture, it and its reflection both.
    joins(i, camera, plane, reach) {
      const s = ships[i];
      if (s.here) return true;
      const r = 2.3 * s.scale;
      bow.copy(s.at).addScaledVector(s.mast, 1.2 * s.scale);
      if (!unseen(camera, bow, r, hidden)) return false;
      bow.addScaledVector(plane.normal, -2 * (plane.normal.dot(bow) - plane.d));
      if (!unseen(camera, bow, r, hidden)) return false;
      s.here = reach;
      return s.here;
    },
    // Move the intended places so that no hull goes through another or through the moon.
    keepClear(t, drop, ploughs) {
      const dt = last === null ? 0 : t - last;
      last = t;
      u.touchNow.value = t;
      touch.step(t, w.foresight.calm);
      for (let i = 0; i < fleet; i++) {
        const s = ships[i];
        for (let k = 0; k < 2; k++) {
          const b = bodies[2 * i + k];
          b.radius = s.scale; // yards and all
          if (s.here)
            b.at
              .copy(s.at)
              .addScaledVector(s.way, (k ? -half : half) * s.scale)
              .addScaledVector(s.up, 0.55 * s.scale);
          else b.at.set(40 * i, -500 - 9 * k, 0);
        }
      }
      moon.at.set(drop.x, drop.y, drop.z);
      // Its bow wave holds them off a little wider than it is.
      moon.radius = 1.5 * drop.w;
      const meets = touch.clear(bodies, 0.2);
      for (let n = 0; n < meets.count; n++) {
        const p = meets.pairs[n],
          a = p.a >> 1,
          b = p.b >> 1;
        if (!p.fresh || a === b || t - before < 0.5) continue;
        before = t;
        for (const i of p.b === 2 * fleet ? [a] : [a, b]) {
          const s = ships[i];
          if (t - s.struck < 1.4) continue;
          s.struck = t;
          s.side = Math.sign(s.beam.x * (p.x - s.at.x) + s.beam.z * (p.z - s.at.z)) || 1;
          s.answer = touch.knock(
            'hull' + i,
            { vn: 0.8, vt: 0.9, tilt: 0.3, spin: 0.7, size: 1.4 * s.scale, slow: 2.6 },
            s.answer ?? undefined,
          );
        }
        // A short answer for the water, so that what runs out is a ring and not a disc.
        ripple = touch.knock('wash' + (n & 7), { vn: 0.8, vt: 0.8, size: 1 }, ripple ?? undefined);
        touch.mark([p.x, p.y - 0.55, p.z], 0.7, 0.9, ripple, 2.6);
        u.bump.value.set(p.x, p.y - 0.4, p.z, t);
      }
      const ease = dt > 0 ? -Math.expm1(-dt / 0.2) : 1;
      for (let i = 0; i < fleet; i++) {
        const s = ships[i];
        if (!s.here) continue;
        let across = 0;
        off.set(0, 0, 0);
        for (let k = 0; k < 2; k++) {
          bow
            .copy(s.at)
            .addScaledVector(s.way, (k ? -half : half) * s.scale)
            .addScaledVector(s.up, 0.55 * s.scale);
          bow.subVectors(bodies[2 * i + k].at, bow);
          off.addScaledVector(bow, 0.5);
          across += (k ? -1 : 1) * bow.dot(s.beam);
        }
        // They give way on the water, not off it.
        off.addScaledVector(s.up, -off.dot(s.up));
        const yaw = clamp(-across / (2 * half * s.scale), -0.7, 0.7),
          lean = off.dot(s.beam);
        s.off.lerp(off, ease);
        s.yaw += (yaw - s.yaw) * ease;
        s.heel += (clamp(0.24 * lean, -0.3, 0.3) - s.heel) * ease;
        s.at.add(s.off);
        s.way.applyAxisAngle(s.mast, s.yaw);
        let heel = s.heel;
        const age = t - s.struck;
        if (s.answer && age < s.answer.duration) {
          s.answer.at(age, o);
          // The hop of the recorded cube, and a third of how far it tipped.
          heel += s.side * Math.min(0.5, Math.acos(clamp(o[5], -1, 1))) * 0.45 * smooth(0, 0.2, age);
          s.at.addScaledVector(s.up, 0.5 * o[2]);
        }
        s.mast.applyAxisAngle(s.way, heel);
        s.beam.crossVectors(s.way, s.mast).normalize();
      }
      // Where the moon drags in the water it throws up a wake of its own.
      const trailed = u.moonTrail.value;
      if (ploughs > 0.3 && !wet) {
        wet = true;
        touch.mark([drop.x, 0, drop.z], 0.6, 0.8, touch.knock('dip', { vn: 1, size: 1 }), 2.6);
      } else if (ploughs <= 0) wet = false;
      if (sampled < 0 || t - sampled >= every) {
        for (let i = trail - 1; i > 0; i--) trailed[i].copy(trailed[i - 1]);
        sampled = t;
      }
      trailed[0].set(drop.x, 0.02, drop.z, ploughs);
      u.moonLag.value.set((t - sampled) / every, ploughs);
    },
  };
}

// For the lake: the rings that a meeting sends out, as light on the water.
export const ringsGLSL = /* glsl */ `
${contactGLSL}
uniform float touchNow;
vec3 rings(vec3 c,vec3 at,vec3 pale,float fine){
  vec3 h=touched(at,touchNow);
  // Only the travelling ring: a steady glow would lie on the water like a plate.
  // Broken by the ripples that it runs over, so that it is water and not a plate.
  float torn=smoothstep(.35,.75,noise(vec2(at.x*3.,at.z*9.)+clock*.8));
  float crest=(abs(h.y)*.9+h.z*.02)*torn;
  return c+pale*min(.3,crest)*(.4+.6*fine);
}
`;

// The wake of the moon, and the spray where two things strike.
export function moonWake(w, spheres) {
  const code = /* glsl */ `
    ${spheres}
    uniform vec4 moonTrail[${trail}];
    uniform vec2 moonLag;`;
  batch(
    w,
    new T.PlaneGeometry(1, 1, 12, (trail - 1) * 3),
    1,
    /* glsl */ `
    float k=(1.-st.y)*${trail - 1}.001;
    int i=int(min(k,${trail - 2}.));
    vec4 a=moonTrail[i],b=moonTrail[i+1],c=mix(a,b,k-float(i));
    vec2 way=a.xz-b.xz;
    way=dot(way,way)>1.e-6?normalize(way):vec2(0.,1.);
    float age=(k+moonLag.x)*${every};
    // It opens from where the water meets the moon.
    float wide=.62+.62*age;
    p=c.xyz+vec3(-way.y,0.,way.x)*wide*(st.x*2.-1.);
    paint=vec3(age,c.w,wide);
  `,
    {
      order: 2,
      code,
      fragmentCode: spheres,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      if(paint.y<=.01||behind(at))discard;
      float x=abs(st.x*2.-1.),age=paint.x;
      // Foam in torn pieces, drawn out across the view like all that lies on this water.
      float lumps=noise(vec2(at.x*5.,at.z*13.)+vec2(0.,clock*1.3)),grain=noise(at.xz*31.-clock*2.);
      float torn=smoothstep(.34+.09*age,.7+.07*age,.7*lumps+.45*grain);
      float arm=bell((x-.7+.16*(lumps-.5))*5.5),churn=bell(x*2.4)*exp(-2.2*age);
      float a=paint.y*2.*(arm+churn)*torn*exp(-.65*age)*smoothstep(1.,.85,x)*smoothstep(3.6,2.,age);
      vec3 c=mix(vec3(1.,.97,.92),mix(dye[0],dye[2],.4),.3);
      gl_FragColor=vec4(c*1.2,sat(a));`,
    },
  );
  // The water heaped and breaking round it, highest where it shoulders in.
  batch(
    w,
    new T.PlaneGeometry(2, 2),
    1,
    /* glsl */ `
    vec2 ahead_=moonTrail[0].xz-moonTrail[2].xz;
    ahead_=dot(ahead_,ahead_)>1.e-6?normalize(ahead_):vec2(0.,1.);
    float deep=moonAt.y/moonAt.w,round_=moonAt.w*sqrt(max(0.,1.-deep*deep));
    p=vec3(moonAt.x+position.x*2.*moonAt.w,.015,moonAt.z-position.y*2.*moonAt.w);
    paint=vec3(round_,ahead_);
  `,
    {
      order: 4,
      code,
      fragmentCode: code,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      if(moonTrail[0].w<=.01||behind(at))discard;
      vec2 off=at.xz-moonAt.xz;
      float far=length(off),front=dot(off/max(.01,far),paint.yz),out_=far-paint.x;
      float lumps=noise(vec2(atan(off.y,off.x)*9.,out_*14.-clock*3.)),grain=noise(at.xz*23.+clock);
      float wide=.09+.2*sat(front);
      float a=bell((out_-.5*wide)/wide)*smoothstep(.38,.8,.6*lumps+.5*grain+.22*front)*smoothstep(-.05,.02,out_);
      vec3 c=mix(vec3(1.,.97,.92),mix(dye[0],dye[2],.4),.25);
      gl_FragColor=vec4(c*1.25,sat(a*moonTrail[0].w*1.4));`,
    },
  );
  scatter(
    w,
    420,
    /* glsl */ `
    float own=hash21(vec2(id,3.)),hot=fract(id*.618),a=tau*fract(id*.7548),t=touchNow-bump.w-.16*own;
    float lift=1.2+2.6*hot*hot;
    vec3 v=vec3(cos(a),0.,sin(a))*(.3+1.5*fract(id*.569));
    if(idx<210){
      // Already thrown apart as it is born: all from one point would be a flash.
      p=bump.xyz+vec3(cos(a),0.,sin(a))*(.15+.45*fract(id*.431))+v*t+vec3(0.,.3*hot+lift*t-3.6*t*t,0.);
      v.y=lift-7.2*t;
      alpha=t>0.&&p.y>0.?.7*smoothstep(0.,.3,t)*(1.-smoothstep(.5,1.1,t)):0.;
    }else{
      // And off the waterline of the moon while it ploughs.
      float life=fract(clock*(.9+.6*hot)+own),high=.1+.4*hot*hot;
      vec3 out_=vec3(cos(a),0.,sin(a));
      p=vec3(moonTrail[0].x,.02,moonTrail[0].z)+out_*(.5+.6*life)+vec3(0.,high*4.*life*(1.-life),0.);
      v=out_*.8+vec3(0.,high*4.*(1.-2.*life),0.);
      alpha=moonTrail[0].w*smoothstep(0.,.12,life)*(1.-life);
    }
    // Each drop drawn out along the way that it flies.
    vec2 flown=(viewMatrix*vec4(v,0.)).xy;
    angle=atan(flown.y,flown.x+1.e-5);
    size=.02+.09*own*own*own;
    shape=vec2(1.+.9*length(flown),.45);
    paint=mix(vec3(1.,.96,.9),mix(dye[0],dye[2],hot),.4)*1.2;
    alpha*=.75;
    if(alpha<=0.||behind(p)){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
  `,
    { order: 4, code: code + 'uniform vec4 bump;uniform float touchNow;' },
  );
}
