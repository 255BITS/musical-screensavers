import { gradual } from '../gradual.js';
import * as T from 'three';
import { studio, sheet, scatter } from './stage.js';
import { omens } from './dream.js';
import { uniform, shader, noCull, color } from '../world.js';
import { TAU, clamp, mix } from '../random.js';
import { Knot, samples } from './knot.js';
import { Runners, cats, runnersGLSL, size } from './trefoil-runners.js';
import { GreatCat, faceGLSL, greatCat, heart } from './trefoil-cat.js';
import { airGLSL, ground, terrace } from './trefoil-terrace.js';

// A knot of enamel and gold on a terrace over the sea. Cats run along it for
// ever, now on this side of it and now on the other: we follow one and the
// world turns over. Two gold slides pull the knot shut like a zip, for its two
// strands are the halves of one Moebius band. And now and then the band runs down
// to the floor and winds itself up, lap over lap, into a great hollow cat with
// the sun inside it. Then it is night on the terrace, and the cat is the lantern.
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

const hall = /* glsl */ `
  uniform highp sampler2D bandMap;
  uniform float glass;
  uniform vec4 zip,omen;
  uniform float winding;
  const float GROUND=${ground.toFixed(2)};
  ${airGLSL}
  vec4 cell(int i,int row){return texelFetch(bandMap,ivec2(i&${samples - 1},row),0);}
  vec4 along(float u,int row){
    float s=fract(u)*${samples}.;
    int i=int(s);
    return mix(cell(i,row),cell(i+1,row),s-float(i));
  }
  // The strands shade each other and themselves.
  vec2 shelter(vec3 p,vec3 n){
    float day=1.-.8*dusk;
    if(winding>=1.){
      // The great cat: dark near the floor and under the chin.
      float low=.45+.55*smoothstep(0.,1.6,p.y-GROUND);
      float chin=smoothstep(.75,.2,abs(p.y+1.05))*smoothstep(1.6,.9,length(p.xz));
      return vec2(low*(1.-.4*chin),day*(1.-.6*chin)*low);
    }
    float dim=0.,dark=0.;
    for(int i=0;i<40;i++){
      vec4 k=cell(i*${(samples / 40) | 0}+3,0);
      vec3 d=k.xyz-p;
      float l2=dot(d,d)+.02,r2=k.w*k.w*.8+.012;
      dim+=r2*max(0.,dot(d,n))/(l2*sqrt(l2))*smoothstep(.1,.5,l2);
      float t=dot(d,keyWay);
      float miss=l2-t*t;
      dark=max(dark,smoothstep(.2,.8,t)*exp(-miss/(r2*2.+.05*t)));
    }
    return vec2(exp(-1.5*dim),day*(1.-.66*dark));
  }
  vec3 gold(vec3 n,vec3 v,vec2 open,float rough){
    vec3 r=reflect(-v,n);
    vec3 base=vec3(1.,.66,.28);
    vec3 c=base*(air(r,rough)*(.35+.65*open.x)*1.05+.10*open.x);
    c+=base*vec3(1.,.9,.7)*1.6*open.y*pow(sat(dot(n,normalize(v+keyWay))),60.);
    return c+base*.22*sat(dot(n,keyWay))*open.y;
  }
  // The floor is a mirror: everything on it is drawn once more, upside down.
  // Shade it from where the real one is seen.
  vec3 eyeFor(inout vec3 p){
    vec3 e=cameraPosition;
    if(glass>.5){p.y=2.*GROUND-p.y;e.y=2.*GROUND-e.y;}
    return normalize(e-p);
  }
`;

export const trefoil = gradual(function* (models, seed) {
  const w = studio(models, seed, 'trefoil', { bloom: 0.07, exposure: 0.96 });
  const u = w.uniforms;
  w.palette(
    [0x08b8a4, 0x1d1c7a, 0xf0435c],
    [0x1f6fe0, 0x3a1070, 0xff6a3a],
    [0x2fb56a, 0x07407c, 0xf0436a],
    [0x7a3ce0, 0x1a1060, 0xffa02a],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const knot = new Knot();
  const map = new T.DataTexture(knot.data, samples, 3, T.RGBAFormat, T.FloatType);
  yield;
  const runners = new Runners(w);
  yield;
  const great = new GreatCat(samples);
  yield;
  w.dispose = () => {
    map.dispose();
    runners.map.dispose();
  };
  const evening = evenings[Math.floor((3 * (0.35 * w.design[9] + w.rng() + 2)) % 3)].map((c) => color(c));
  omens(w, { rest: 40, first: 11, rise: 5.5, hold: 18, fall: 5, ready: () => line.ready() });
  const trait = w.sample(0),
    cut = w.sample(2);
  Object.assign(u, {
    bandMap: uniform(map),
    glass: uniform(0),
    zip: uniform(new T.Vector4()),
    pace: uniform(0),
    sun: uniform(new T.Vector4(0.3, 0.12, -0.95, 0.052)),
    sunHue: uniform(evening[3]),
    airs: uniform(evening.slice(0, 3).map((c) => c.clone())),
    dusk: uniform(0),
    winding: uniform(0),
    lamp: uniform(new T.Vector4(...heart, 0)),
    tailEnd: uniform(great.tail),
    orb: uniform(new T.Vector4(0, -99, 0, 0.5)),
    headWay: uniform(great.headWay),
    headAt: uniform(great.headAt),
    gaze: uniform(new T.Vector3()),
    engraving: uniform(
      new T.Vector4(
        2 + Math.floor(1.99 * clamp(0.5 + 0.5 * cut[0])),
        0.5 + 0.35 * cut[1],
        0.5 + 0.5 * cut[2],
        cut[3],
      ),
    ),
  });
  const line = conductor(w, { knot, map, runners, great }, trait, still, evening);
  yield;

  // Everything that has a reflection is drawn by the same programs twice.
  const twice = (mesh) => {
    const { vertexShader, fragmentShader, side } = mesh.material;
    const other = shader({ ...u, glass: uniform(1) }, vertexShader, fragmentShader, {
      side,
      forceSinglePass: true,
    });
    w.scene.add(noCull(mesh.geometry, other, mesh.renderOrder - 20));
  };
  const vary = 'varying vec3 face,axisX,axisY,axisZ;varying vec4 lie;varying vec2 open;';
  terrace(w, hall, vary, twice);
  yield;
  const drop = 'if(glass>.5)p.y=2.*GROUND-p.y;';

  // The two faces. Coloured glass over metal that a rose engine has cut.
  twice(
    sheet(
      w,
      2,
      samples,
      10,
      /* glsl */ `
      int i=int(st.x*${samples}.+.5);
      float side=1.-2.*id,x=2.*st.y-1.;
      vec4 c=cell(i,0),e=cell(i,1),n=cell(i,2);
      float thick=.05*smoothstep(.02,.2,c.w);
      p=c.xyz+e.xyz*x*c.w+n.xyz*side*thick*(1.-.55*x*x);
      face=normalize(n.xyz*side+e.xyz*x*thick*1.1/max(c.w,.05));
      lie=vec4(st.x,x,c.w,side);
      open=shelter(p,face);
      ${drop}
    `,
      {
        code: hall + vary,
        fragmentCode: hall + vary + faceGLSL + 'uniform vec4 engraving;',
        fragment: /* glsl */ `
      vec3 pos=at;
      vec3 v=eyeFor(pos);
      vec3 n=normalize(face);
      int k=int(lie.x*${samples}.);
      vec3 across=normalize(along(lie.x,1).xyz);
      vec3 onward=normalize(cross(n,across))*lie.w;
      float s=lie.x*24.,x=lie.y*lie.w;
      // Rose engine: fine waves, each a little later than the last.
      float lobes=12.*engraving.x;
      float wave=engraving.y*.5*sin(s*lobes*tau/24.*3.+(lie.w>0.?0.:pi*x));
      float ray=(x*(5.+4.*engraving.z)+wave)*tau*1.6;
      float fine=fwidth(ray);
      // Wound up, the same band is four times as long.
      float rayed=(x*(4.+3.*engraving.z)+.3*sin(s*8.*tau+.6*sin(s*3.*tau)))*tau;
      ray=mix(ray,rayed,step(.5,winding));
      fine=mix(fine,fwidth(rayed),step(.5,winding));
      float cutIn=cos(ray)*smoothstep(2.4,.6,fine);
      float second=cos((s*18.+1.6*sin(x*5.))*tau)*smoothstep(1.6,.4,fwidth(s*18.*tau));
      vec3 metal=normalize(n+across*cutIn*.36+onward*second*.17);
      // Colour: the front keeps the first pigment, the back the third.
      vec4 cloud=fieldAt(neuralA,field1,16,vec2(s*.9,x*1.3)+salt+.1*swift);
      vec4 vein=fieldAt(neuralA,field3,8,vec2(s*1.7-.06*swift,x*.8));
      vec3 deep=lie.w>0.?mix(dye[0],dye[1],.24+.2*cloud.x):mix(dye[2],dye[1],.12+.2*cloud.x);
      deep=mix(deep,lie.w>0.?dye[2]:dye[0],.1*sat(vein.x));
      float nv=sat(dot(n,v));
      vec3 through=pow(deep+.02,vec3(.75+.55/(.35+nv)));
      vec3 c=through*(air(reflect(-v,metal),.09)*1.15+(.16+.85*sat(dot(metal,keyWay))*open.y))*mix(.2,1.,open.x);
      c+=through*pow(sat(dot(metal,normalize(v+keyWay))),26.)*2.2*open.y;
      // The notes run along under the enamel, one ring of light to a beat.
      float lane=fract(lie.x*6.-.11*swift);
      int note=int(mod(floor(lie.x*96.),12.));
      float run=exp(-7.*lane)*smoothstep(0.,.02,lane);
      c+=deep*(run*(.5+2.4*punch.x)+.9*sq(beat(note))*(.5+.5*cutIn))*(.35+.65*open.x);
      // Inlay: a gold line inside each edge, and a stud for every note that
      // brightens when the note is heard.
      float px=fwidth(x)*1.2;
      float rule=smoothstep(.012+px,.006,abs(abs(x)-.84));
      float unit=lie.x*96.,h=(fract(unit)-.5)*.247;
      vec2 q=vec2(h,(abs(x)-.62)*lie.z);
      float stud=smoothstep(.034+px*lie.z,.026,abs(q.x)+abs(q.y));
      stud*=1.-smoothstep(.3,.7,winding);
      float inlay=max(rule,stud)*smoothstep(.1,.3,lie.z);
      c=mix(c,gold(n,v,open,.05),inlay);
      c+=mix(dye[2],vec3(1.,.8,.5),.6)*stud*(3.*sq(beat(note))+.6*pluck[note]);
      // The lantern shines into the band and a little through it.
      float inside=step(0.,lie.w),lit=lamp.w*smoothstep(.55,1.,winding);
      if(lit>0.){
        float wet=0.,wire=0.;
        if(inside<.5)face_(pos,c,wet,wire);
        vec3 to=lamp.xyz-pos;to.y*=.55;
        float near=1./(1.+.30*dot(to,to));
        // Thin glass, thinnest along the middle.
        float thin=(.55+.45*cutIn)*(1.-.45*x*x);
        c+=mix(deep*sunHue*(.5+.9*thin),(deep*.2+sunHue*vec3(1.,.62,.28))*(.7+.5*thin)*1.5,inside)*lit*near*(1.5+.9*punch.x)*(1.-wet);
        c+=c*wet*.5*lit;
        c=mix(c,gold(n,v,open,.05)+sunHue*.25*lit,wire);
      }
      // Clear coat.
      float coat=.045+.75*pow(1.-nv,5.);
      c+=air(reflect(-v,n),.004)*coat*(.35+.65*open.x);
      c+=vec3(1.,.95,.88)*open.y*pow(sat(dot(n,normalize(v+keyWay))),420.)*1.6;
      gl_FragColor=vec4(c,1.);
    `,
      },
    ),
  );
  // The edges, and the ring that is left when the band draws in.
  twice(
    sheet(
      w,
      2,
      samples,
      12,
      /* glsl */ `
      int i=int(st.x*${samples}.+.5);
      vec4 c=cell(i,0),e=cell(i,1),n=cell(i,2);
      float a=st.y*tau,side=1.-2.*id;
      vec3 out3=e.xyz*side*cos(a)+n.xyz*sin(a);
      // The seam opens under a slide that is wider than the edge.
      float slide=smoothstep(.001,.12,n.w)*smoothstep(.75,.3,n.w)*(1.-omen.x)*zip.x;
      p=c.xyz+e.xyz*side*c.w+out3*(e.w*(1.+1.3*slide));
      face=out3;
      lie=vec4(st.x,side,slide,0.);
      open=shelter(p,out3);
      ${drop}
    `,
      {
        code: hall + vary,
        fragmentCode: hall + vary,
        fragment: /* glsl */ `
      vec3 pos=at;
      vec3 v=eyeFor(pos),n=normalize(face);
      vec3 c=gold(n,v,open,.06+.12*fwidth(n.x+n.y));
      float run=exp(-60.*abs(fract(lie.x*3.-.07*swift)-.5));
      c+=vec3(1.,.72,.36)*(run*(.5+2.5*punch.w)*(1.-winding)+lie.z*(.2+.6*punch.x));
      c+=lampOn(pos,n)*vec3(1.,.72,.36)*1.6;
      gl_FragColor=vec4(c,1.);
    `,
      },
    ),
  );
  // The runners.
  twice(
    sheet(w, runnersGLSL.count, 12, 13, runnersGLSL.vertex + drop, {
      code: hall + vary + runnersGLSL.code,
      fragmentCode: hall + vary + runnersGLSL.code,
      fragment: runnersGLSL.fragment,
    }),
  );
  sheet(w, 6 * cats, 8, 1, runnersGLSL.whiskers, {
    order: 8,
    code: hall + vary + runnersGLSL.code,
    material: { transparent: true, depthWrite: false },
    fragment: 'gl_FragColor=vec4(vec3(1.,.96,.9),alpha*(1.-.6*st.x));',
  });
  yield;
  greatCat(w, hall, vary, twice);
  yield;
  // Gold dust flies off the slides, and some of it hangs in the light.
  scatter(
    w,
    420,
    /* glsl */ `
    float free=step(260.,id);
    float life=fract(id*.61803+(.02+.03*fract(id*.37))*swift);
    p=vec3(9.*A.x+.8*sin(swift*.2+id),mix(GROUND+.2,4.4,life)+.3*B.x,4.*A.y-1.);
    size=.012+.012*sq(C.x);
    alpha=.35*falloff(life)*(.5+.8*lightBand(idx));
    paint=sunHue;
    if(free<.5){
      float hand=mod(id,2.)*2.-1.,age=fract(id*.7548+1.4*clock);
      float where=zip.z+hand*(zip.y-.05*age)*.25+.5*mod(floor(id*.5),2.);
      vec4 c=along(where,0);
      p=c.xyz+1.1*age*(E.xyz*.6+vec3(0.,.2-1.2*age,0.));
      size=.02*(1.-age)+.006;
      alpha=zip.x*(1.-age)*1.4*step(.02,zip.y)*step(zip.y,.98);
      paint=vec3(1.,.7,.35)*1.6;
    }
  `,
    { code: hall },
  );

  const aim = camera(w, line);
  w.updates.push(aim);
  w.hero = () => ({ at: [0, 0, 0], radius: 2.75, turn: line.turn() });
  return w;
});

// zenith, middle, horizon, sun
const evenings = [
  [0x2c5fa8, 0xe8a88a, 0xffc677, 0xffb45a],
  [0x4b4fa0, 0xef93a0, 0xffbe8a, 0xffa668],
  [0x1f7a96, 0xf2b09a, 0xffc890, 0xffb468],
];
// Far off, or beside the cat that we follow, upright when it is.
function camera(w, line) {
  const eye = new T.Vector3(),
    at = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    to = new T.Vector3(),
    u = w.uniforms;
  const hang = new T.Vector3(),
    inside = new T.Vector3(...heart);
  return () => {
    const t = w.time,
      v = w.movement.pose,
      omen = u.omen.value;
    const calm = smooth(omen.x);
    // The great cat: all of it, then its face, then round to the side.
    const close = line.close(),
      circle = smooth((omen.y - 9) / 14) * calm;
    const a = mix(0.34 * Math.sin(0.11 * t + v[4]) + 0.1 * v[5], -0.2 + 0.62 * circle, calm);
    const far = mix(9.2 + 0.35 * v[6] - 0.75 * line.near(), 9.1 - 3.1 * close, calm);
    eye.set(
      far * Math.sin(a),
      mix(-0.75 + 0.3 * v[7] + 0.25 * Math.sin(0.13 * t), -1.6 + 1.5 * close, calm),
      far * Math.cos(a),
    );
    w.camera.up.set(0, 1, 0);
    w.view([eye.x, eye.y, eye.z], [mix(0.12 * v[8], 0.3 - 0.2 * close, calm), mix(0.02, -0.85 + 1.25 * close, calm), 0], 42, 1.2);
    const near = line.chase();
    if (near > 0) {
      // Look at something all the way there.
      const from = w.camera.position.clone(),
        d = w.focus;
      to.set(0.12 * v[8], 0.12, 0);
      line.follow(eye, at, up);
      up.lerp(w.camera.up, 1 - near).normalize();
      w.camera.up.copy(up);
      const arc = Math.sin(Math.PI * near);
      from.lerp(eye, near).addScaledVector(from.clone().normalize(), 1.4 * arc);
      to.lerp(at, Math.min(1, 1.3 * near));
      // Not through the cat.
      up.copy(from).sub(at);
      if (up.length() < 2.08) from.copy(at).addScaledVector(up, 2.08 / up.length());
      w.camera.position.copy(from);
      w.camera.lookAt(to);
      w.camera.fov = mix(w.camera.fov, w.camera.fov + 7, near);
      w.camera.updateProjectionMatrix();
      w.camera.updateMatrixWorld();
      w.focus = mix(d, from.distanceTo(at), near);
      w.aperture = 0.9 * near;
    }
    // The sun comes over the sea and into the coils.
    const low = [0.36, 0.155, -0.92],
      come = line.lamp();
    hang.set(...low).normalize();
    const { orb } = u;
    if (omen.x > 0) {
      const away = 26;
      to.copy(w.camera.position).addScaledVector(hang, away);
      const k = 1 - (1 - come) ** 2.2;
      to.lerp(inside, k);
      to.y += 1.6 * Math.sin(Math.PI * k) * (1 - k);
      orb.value.set(to.x, to.y, to.z, mix(away * 0.05, 0.62, k));
      hang.copy(to).sub(w.camera.position).normalize();
    } else orb.value.set(0, -99, 0, 0.5);
    u.sun.value.set(hang.x, Math.max(hang.y, mix(0.155, 0.02, come)), hang.z, omen.x > 0 ? 0 : 0.05);
  };
}

// What the great cat does when, in seconds since the first lap was laid.
const laid = 6.2,
  leaves = 23.6;
const span = (omen, a, b, c, d) => (omen.x > 0 ? smooth((omen.y - a) / (b - a)) * smooth((d - omen.y) / (d - c)) : 0);
const wound = (omen) =>
  omen.x > 0 ? clamp((omen.y - 0.4) / (laid - 0.4)) * smooth((28.3 - omen.y) / (28.3 - leaves)) : 0;
const arrive = (omen) => span(omen, 0, 3.6, leaves + 0.6, 28.4);
const night = (omen) => span(omen, 2.6, 7, leaves + 0.4, 28);
const dark = [0x0b1238, 0x3b3672, 0xb0626a].map((c) => color(c));

// Decides what the line does, thirty times a second, from the music.
function conductor(w, { knot, map, runners, great }, trait, still, evening) {
  const u = w.uniforms;
  const { rng } = w;
  const plan = [3, rng() < 0.5 ? 5 : 1, 3, 3, rng() < 0.5 ? 1 : 5];
  let act = 0,
    age = 0,
    bed = 0,
    half = 3,
    chapter = 0;
  // open, wire, spin about the ring, breath, how far round the cats are, act age,
  // sway, how near, beside a cat, how far they have walked
  const now = new Float64Array(10),
    last = new Float64Array(10);
  now[0] = last[0] = 1;
  const pace = still ? 0.5 : 1;
  let from = TAU * rng();
  // knot, closing, band, to wire, from wire, opening
  const lengths = [18.5, 4.2, 5.2, 1.7, 1.9, 4.6];
  w.simulations.push((dt) => {
    last.set(now);
    const { punch } = w.meter.response;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1];
    const omen = u.omen.value;
    const peak = hit - bed > 0.13;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    // The great cat needs the knot open. Everything else waits for it.
    if (omen.x > 0) {
      if (act === 1) act = 5;
      if (act !== 0 && act !== 5) act = 5;
    }
    const resting = act === 0 || act === 2;
    if (omen.x <= 0 || act === 5) age += dt * (resting ? 1 : pace);
    const long = lengths[act];
    if (age > long * (act === 2 ? 1.35 : 1) || (act === 2 && peak && age > 0.75 * long)) {
      age = 0;
      if (act === 0) act = 1;
      else if (act === 1) act = 2;
      else if (act === 2) {
        chapter++;
        act = plan[chapter % plan.length] === half ? 5 : 3;
      } else if (act === 3) {
        half = plan[chapter % plan.length];
        act = 4;
      } else if (act === 4) act = 5;
      else {
        act = 0;
        from = TAU * rng();
      }
    }
    const f = clamp(age / lengths[act]);
    now[0] = act === 0 ? 1 : act === 1 ? 1 - f : act === 5 ? Math.max(f, now[0]) : 0;
    now[1] = act === 3 ? smooth(f) : act === 4 ? 1 - smooth(f) : 0;
    now[2] += dt * (0.1 + 0.32 * punch[0] + (act === 3 || act === 4 ? 1.7 * now[1] : 0)) * pace;
    now[3] += (0.55 * punch[0] - now[3]) * -Math.expm1(-dt * 9);
    const walk = dt * (0.9 + 0.35 * w.meter.drive + 0.3 * punch[0]) * pace;
    now[4] += walk / mix(25, 1.5 * great.length, wound(omen));
    now[9] += walk;
    now[5] = act === 1 || act === 5 ? Math.sin(Math.PI * f) ** 0.4 : 0;
    now[6] += dt * (0.13 + 0.12 * w.meter.drive) * pace * (1 - 0.7 * now[8]);
    now[7] += (smooth(act === 0 || act === 5 ? 0 : 1) - now[7]) * -Math.expm1(-dt * 0.8);
    // Beside a cat for a while, one that is on its way up.
    const [begin, end] = chapter ? [5, 16] : [2.6, 10];
    if (!still && act === 0 && omen.x <= 0 && age > begin && age < end) {
      if (now[8] < 0.01 && !chased) followed = lowest();
      chased = true;
      rush = Math.min(1, rush + dt / 2.4);
    } else {
      chased = false;
      rush = Math.max(0, rush - dt / 2.4);
    }
    now[8] = smooth(rush);
    seen = tilt;
    if (rush < 0.05) tilt = seen = clear();
    else tilt += clamp(clear() - tilt, -1.2 * dt, 1.2 * dt);
  });
  let chased = false,
    rush = 0,
    followed = 0,
    paced = 0,
    tilt = 0.35,
    seen = 0.35;
  const row = (r, place, out) => {
    const x = (((place % 1) + 1) % 1) * samples,
      i = Math.floor(x),
      f = x - i,
      a = 4 * (r * samples + (i % samples)),
      b = 4 * (r * samples + ((i + 1) % samples));
    return out.set(...[0, 1, 2].map((j) => mix(knot.data[a + j], knot.data[b + j], f)));
  };
  const spot = new T.Vector3(),
    ahead = new T.Vector3(),
    beside = new T.Vector3(),
    above = new T.Vector3();
  // From how high above its side the cat can be seen past the other strand.
  const clear = () => {
    const place = followed / cats + paced + 0.03;
    stand(place);
    const at = spot.clone().addScaledVector(above, 0.6 * size);
    let best = 0.35,
      most = -9;
    for (let i = 0; i < 15; i++) {
      const a = 0.15 + 0.14 * i,
        way = beside
          .clone()
          .multiplyScalar(Math.cos(a))
          .addScaledVector(above, Math.sin(a))
          .addScaledVector(ahead, 0.35);
      const l = way.length();
      way.divideScalar(l);
      let room = 0.8;
      for (let j = 0; j < samples; j += 6) {
        const off = Math.abs(((((j / samples - place) % 1) + 1.5) % 1) - 0.5);
        if (off < 0.1) continue;
        const x = knot.data[4 * j] - at.x,
          y = knot.data[4 * j + 1] - at.y,
          z = knot.data[4 * j + 2] - at.z;
        const along = clamp(x * way.x + y * way.y + z * way.z, 0, 2.3);
        room = Math.min(room, Math.hypot(x - along * way.x, y - along * way.y, z - along * way.z) - 0.52);
      }
      // Rather from the side, and rather not under the floor.
      const score =
        room -
        0.03 * Math.abs(a - tilt) -
        0.09 * Math.abs(a - 0.4) -
        Math.max(0, ground + 0.6 - at.y - 2 * way.y);
      if (score > most) [most, best] = [score, a];
    }
    return best;
  };
  const stand = (place) => {
    row(0, place, spot);
    row(0, place + 0.004, ahead)
      .sub(spot)
      .normalize();
    row(2, place, above).negate().normalize();
    beside.crossVectors(ahead, above);
  };
  // Whoever runs up from the floor and has the longest way over the top.
  const lowest = () => {
    let best = 0,
      most = -9;
    for (let i = 0; i < cats; i++) {
      const y = row(0, i / cats + paced, spot).y,
        later = row(0, i / cats + paced + 0.1, spot).y;
      if (later - Math.abs(y + 0.6) > most) {
        most = later - Math.abs(y + 0.6);
        best = i;
      }
    }
    return best;
  };
  const start = TAU * rng();
  let turned = 0;
  w.updates.push((t, fraction) => {
    const k = (i) => mix(last[i], now[i], fraction);
    const omen = u.omen.value;
    const m = w.movement;
    const swing = k(6);
    turned = swing;
    // The knot tumbles slowly: it leans, and the lean goes round.
    const lean = 0.5 + 0.2 * trait[4] + 0.16 * Math.sin(0.7 * swing),
      way = 1.1 * swing + start;
    const [ca, sa, cb, sb, cc, sc] = [
      Math.cos(way),
      Math.sin(way),
      Math.cos(lean),
      Math.sin(lean),
      Math.cos(-0.6 * way),
      Math.sin(-0.6 * way),
    ];
    const turn = (x, y, z) => {
      const p = ca * x + sa * y,
        q = -sa * x + ca * y;
      const r = cb * q - sb * z,
        s = sb * q + cb * z;
      return [cc * p - sc * r, sc * p + cc * r, s];
    };
    const f = wound(omen);
    u.winding.value = f;
    u.dusk.value = night(omen);
    u.lamp.value.w = u.dusk.value;
    if (omen.x > 0) {
      great.step(omen.y, w.meter.response.punch[0], omen.y - laid);
      u.gaze.value.set(...great.gaze, great.lids);
    }
    evening.slice(0, 3).forEach((c, i) => u.airs.value[i].copy(c).lerp(dark[i], u.dusk.value));
    knot.build({
      half,
      open: k(0),
      wire: k(1),
      from,
      spin: k(2),
      swell: 0.1 * k(3) + 0.05 * m.pose[9],
      breath: [0.07 * m.pose[8], 0.06 * m.response.wash[1], 0.05 * m.pose[10]],
      roll: 0.95 + 0.3 * trait[6],
      figure: great,
      wound: f,
      turn,
    });
    map.needsUpdate = true;
    paced = k(4);
    u.pace.value = paced;
    // They show us their faces.
    runners.pose(k(9) * mix(1, 1.6, f), t, 1, w.meter.response.punch[0]);
    const seam = k(0);
    u.zip.value.set(k(5), seam, (from / TAU) * 0.5, k(1));
  });
  let share = 0;
  w.updates.push((_, fraction) => (share = fraction));
  return {
    near: () => mix(last[7], now[7], share),
    chase: () => mix(last[8], now[8], share),
    turn: () => 0.21 * turned,
    lamp: () => arrive(u.omen.value),
    // Up to its face for a while, once the eyes are open.
    close: () => (still ? 0 : 1) * smooth((u.omen.value.y - laid - 1.6) / 3.4) * smooth((laid + 11.5 - u.omen.value.y) / 3.4),
    ready: () => act === 0 && age > 4 && rush === 0 && (still || age > 10.5),
    follow(eye, at, up) {
      const place = followed / cats + paced;
      stand(place);
      const a = mix(seen, tilt, share);
      at.copy(spot)
        .addScaledVector(above, 0.6 * size)
        .addScaledVector(ahead, 0.2 * size);
      eye
        .copy(at)
        .addScaledVector(beside, 1.95 * Math.cos(a))
        .addScaledVector(above, 1.95 * Math.sin(a))
        .addScaledVector(ahead, 0.72);
      eye.y = Math.max(eye.y, ground + 0.5);
      up.copy(above);
    },
  };
}
