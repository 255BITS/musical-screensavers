import * as T from 'three';
import { studio, backdrop, sheet, scatter, additive } from './stage.js';
import { omens } from './dream.js';
import { uniform, shader, noCull } from '../world.js';
import { clamp, mix } from '../random.js';
import { gallop, strides, points } from './horse.js';
import { figure, pen, rosetteGLSL, nibs, laps, slots, marks } from './rosette.js';
import { duskGLSL, pool } from './lilypool.js';

// Two pendulums push a comb of twelve pens over a black table, and the pens
// draw the interval that sounds: a fifth, three swings against two, is a
// flower of five petals. A finished drawing is set afloat on the pool like a
// lantern, and the pens begin the next interval.
// Swings of the one against the other, by how far apart the two loudest
// voices are: from a minor third to a twelfth.
export const intervals = [
  [6, 5],
  [5, 4],
  [4, 3],
  [3, 2],
  [5, 3],
  [2, 1],
  [3, 1],
];
export function interval(values) {
  let a = 0,
    b = 1;
  for (let i = 0; i < 12; i++) if (values[i] > values[a]) a = i;
  if (a === b) b = 0;
  for (let i = 0; i < 12; i++)
    if (Math.abs(i - a) > 1 && (Math.abs(b - a) < 2 || values[i] > values[b])) b = i;
  return intervals[(Math.abs(b - a) - 2) % intervals.length];
}
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

const set = /* glsl */ `
  ${rosetteGLSL}
  uniform highp sampler2D horseMap;
  uniform vec4 omen,bobs,nib;
  uniform vec3 stageRight;
  uniform float glass;
  uniform int live,last;
  uniform float canter;
  // The whole instrument is hoisted out of the way of the horse.
  #define LIFT (7.*omen.x)
  vec3 floating(int f,float k,float lap){return figC[f].xzy+drawn(f,k,lap)*figC[f].w;}
  vec3 hangs(float k){return vec3(k<.5?-3.55+bobs.x:3.55+bobs.z,.1+LIFT,-2.75+(k<.5?bobs.y:bobs.w));}
  vec3 rodWay(float k){return normalize(k<.5?vec3(-bobs.x,9.,-bobs.y):vec3(-bobs.z,9.,-bobs.w));}
  vec3 brass(vec3 p,vec3 n,vec3 v,float rough){
    vec3 r=reflect(-v,n),base=vec3(1.,.6,.22);
    vec3 l=normalize(vec3(-.5,.75,.42));
    vec3 c=base*(dusk(r,rough)*1.5+.03+.22*sat(dot(n,l)));
    c+=base*vec3(1.,.92,.75)*2.4*pow(sat(dot(n,normalize(l+v))),60.);
    // It stands beside a flower of light.
    vec3 d=vec3(0.,.4,0.)-p;
    float l2=dot(d,d);
    c+=base*mix(dye[0],dye[2],.5)*(2.2+2.*tone.w)*sat(.2+.8*dot(n,d*inversesqrt(l2)))/(1.+l2*.3);
    return c;
  }
  // Seen in the pool, everything wavers.
  void mirrored(inout vec3 p){
    if(glass<.5)return;
    float r=length(p.xz);
    p.xz+=.035*sin(p.zx*vec2(2.,1.7)+p.y*7.+swift*vec2(1.7,1.4))*smoothstep(0.,.5,p.y)*smoothstep(2.8,3.2,r);
    p.y=-p.y;
  }
`;

const horseGLSL = /* glsl */ `
  vec2 horse(float u,float phase){
    float x=fract(u)*${points}.,y=fract(phase)*${strides}.;
    int i=int(x),j=int(y);
    vec2 f=vec2(x-float(i),y-float(j));
    ivec2 m=ivec2(${points - 1},${strides - 1});
    vec2 a=mix(texelFetch(horseMap,ivec2(i,j)&m,0).xy,texelFetch(horseMap,ivec2(i+1,j)&m,0).xy,f.x);
    vec2 b=mix(texelFetch(horseMap,ivec2(i,j+1)&m,0).xy,texelFetch(horseMap,ivec2(i+1,j+1)&m,0).xy,f.x);
    return mix(a,b,f.y);
  }
  // The same line laid out again: every turn is a contour of a galloping
  // horse, seven of them side by side for its body, and each nib draws it a
  // moment later than the one before.
  vec3 line(float k,float lap,out float loose){
    vec3 p=drawn(live,k,lap);
    float lag=.35*(k+lap/LAPS)/NIBS,q=smoothstep(lag,lag+.55,omen.x);
    loose=q;
    if(q>0.){
      float late=k/(NIBS-1.),side=lap/LAPS*2.-1.;
      vec2 g=horse(lap,omen.y*canter-.34*late);
      // Round in the middle: the outer contours lie inside the others.
      g=mix(g,vec2(g.x*.97+.01,.04+.8*(g.y-.04)),side*side*.8);
      g*=2.55;
      g.x+=-2.5*late*(1.+.12*sin(omen.y*8.2))+.85+mix(-1.3,.5,smoothstep(1.,12.,omen.y));
      vec3 away=cross(stageRight,vec3(0.,1.,0.));
      vec3 seat=stageRight*g.x+vec3(0.,g.y+2.36+.1*late,0.)+away*(1.3*late+.3*side*(1.-late*.5));
      p=mix(p,seat,q)+vec3(0.,1.1*sin(pi*q),0.);
    }
    return p;
  }
`;

export function harmonograph(models, seed) {
  const w = studio(models, seed, 'harmonograph', { bloom: 0.12, exposure: 1 });
  const u = w.uniforms;
  w.palette(
    [0xffb02e, 0x6b3cff, 0xff3f78],
    [0x22e6cf, 0x3a5cff, 0xff5fae],
    [0xff6a2a, 0xc62be0, 0xffcf52],
    [0x3df0a0, 0x1f86ff, 0xffdc6a],
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const poses = new Float32Array(points * strides * 4);
  for (let j = 0; j < strides; j++) {
    const line = gallop(j / strides);
    for (let i = 0; i < points; i++) poses.set(line.subarray(3 * i, 3 * i + 2), 4 * (j * points + i));
  }
  const horses = new T.DataTexture(poses, points, strides, T.RGBAFormat, T.FloatType);
  horses.needsUpdate = true;
  const voices = new Float32Array(marks * slots * 3 * 4);
  const map = new T.DataTexture(voices, marks, slots * 3, T.RGBAFormat, T.FloatType);
  w.dispose = () => {
    map.dispose();
    horses.dispose();
  };
  omens(w, { rest: 38, first: 15, rise: still ? 6 : 3.4, hold: 9, fall: 2.6 });
  const four = () => uniform(Array.from({ length: slots }, () => new T.Vector4()));
  Object.assign(u, {
    voiceMap: uniform(map),
    horseMap: uniform(horses),
    glass: uniform(0),
    canter: uniform(still ? 0.65 : 1.3),
    live: uniform(0),
    last: uniform(0),
    bobs: uniform(new T.Vector4()),
    nib: uniform(new T.Vector4()),
    waves: uniform(new T.Vector4(9, 0, 0, 0)),
    stageRight: uniform(new T.Vector3(1, 0, 0)),
    figA: four(),
    figB: four(),
    figC: four(),
    figD: four(),
  });
  const desk = drawings(w, voices, map, still);

  const twice = (mesh, extra) => {
    const { vertexShader, fragmentShader } = mesh.material;
    const other = shader({ ...u, glass: uniform(1) }, vertexShader, fragmentShader, {
      side: T.DoubleSide,
      forceSinglePass: true,
      ...extra,
    });
    w.scene.add(noCull(mesh.geometry, other, -20 + Math.min(9, mesh.renderOrder)));
  };
  backdrop(w, duskGLSL + 'vec3 sky(vec3 ray,vec2 xy){return dusk(ray,0.);}');
  pool(w, set);
  instrument(w);

  // The lines. Never thinner than the screen can show, and never much wider.
  const vary = 'varying vec4 lie;varying vec3 hue;varying float loose_;';
  const ribbon = /* glsl */ `
    vec3 eye=cameraPosition;
    if(glass>.5)eye.y=-eye.y;
    vec3 side=normalize(cross(q-p,eye-p)+vec3(1e-7,0.,0.));
    float wide=max(width,.0013*length(eye-p));
    alpha=width/wide;
    p+=side*(st.y-.5)*3.2*wide;
    mirrored(p);
  `;
  const stroke = /* glsl */ `
    float y=2.*st.y-1.;
    float shape=exp(-y*y*6.)-.0025;
  `;
  const lines = sheet(
    w,
    nibs * 2,
    1540,
    1,
    /* glsl */ `
    // The one on the table, as far as it is drawn, or all of it for the
    // horse. The second twelve are the drawing that has just left.
    float n=mod(id,NIBS);
    bool gone=id>=NIBS;
    int f=gone?last:live,k=int(n);
    float shown=gone?LAPS:max(figD[f].y,LAPS*smoothstep(0.,.25,omen.x)),lap=st.x*shown,l2;
    vec3 q;
    if(gone){p=floating(f,n,lap);q=floating(f,n,lap+.003);loose_=0.;}
    else{p=line(n,lap,loose_);q=line(n,lap+.003,l2);}
    float level=voiceOf(f,k,lap),r=length(p-(gone?figC[f].xzy:vec3(0.)))/R/figC[f].w;
    float width=(.006+.009*level)*(1.+.5*loose_*(1.-n/11.));
    ${ribbon}
    lie=vec4(lap,gone?9.:shown-lap,level,r);
    hue=hueOf(f,(n+lap/LAPS)/NIBS,r);
    // Where they crowd there is less of each.
    alpha*=mix(.16+.84*smoothstep(.05,.75,r),(n<.5?1.5:.3*exp(-.16*n))*(n<.5?mix(1.,.45,sq(lap/LAPS*2.-1.)):1.),loose_);
    if(gone)alpha*=figD[f].z*mix(1.,mod(n,2.)<.5?1.3:0.,smoothstep(.55,.42,figC[f].w));
    paint=vec3(pluck[k],lightBand(k),n);
  `,
    {
      order: 6,
      code: duskGLSL + set + horseGLSL + vary,
      material: additive,
      fragmentCode: 'uniform vec4 omen,waves;uniform float glass;' + vary,
      fragment: /* glsl */ `
    ${stroke}
    float wet=exp(-lie.y*5.)*(1.-loose_);
    // Every beat runs outwards through the petals.
    float wave=waves.y*bell(5.*(lie.w-waves.x))*(1.-loose_)*step(lie.y,8.);
    float run=bell(12.*(fract(lie.x-.9*clock+.13*paint.z)-.5))*loose_;
    vec3 c=mix(hue,vec3(1.,.96,.9),.1+.55*wet+.25*wave);
    c*=.16+.5*sq(lie.z)+.4*paint.x+.25*paint.y+1.9*wet+.8*wave+1.5*run;
    gl_FragColor=vec4(c*shape*alpha*(glass>.5?.8:1.),1.);
  `,
    },
  );
  twice(lines, additive);
  // The drawings that are finished: every other line of them.
  const afloat = sheet(
    w,
    (nibs / 2) * slots,
    840,
    1,
    /* glsl */ `
    int f=int(id/${nibs / 2}.);
    float k=2.*mod(id,${nibs / 2}.),lap=st.x*LAPS;
    vec4 C=figC[f];
    vec3 low=vec3(C.x,C.z,C.y);
    p=floating(f,k,lap);
    vec3 q=floating(f,k,lap+.005);
    float level=voiceOf(f,int(k),lap);
    float width=(.009+.012*level)*sqrt(C.w);
    hue=hueOf(f,(k+lap/LAPS)/NIBS,length(p-low)/R/C.w);
    ${ribbon}
    alpha*=figD[f].z*1.3*(.16+.5*sq(level)+.4*pluck[int(k)]+.25*lightBand(int(k)))*(.16+.84*smoothstep(.05,.75,length(p-low)/R/C.w));
    if(f==live||f==last||figD[f].z<=0.)p=vec3(0.,-999.,0.);
  `,
    {
      order: 5,
      code: duskGLSL + set + vary,
      material: additive,
      fragmentCode: vary + 'uniform float glass;',
      fragment: /* glsl */ `
    ${stroke}
    gl_FragColor=vec4(mix(hue,vec3(1.,.95,.88),.1)*shape*alpha*(glass>.5?.7:1.),1.);
  `,
    },
  );
  twice(afloat, additive);
  // The nibs, and fireflies over the pool.
  scatter(
    w,
    nibs + 260,
    /* glsl */ `
    if(id<NIBS){
      float loose;
      p=line(id,figD[live].y,loose);
      float level=lightBand(idx)+pluck[idx];
      size=.075+.05*level;
      paint=mix(hueOf(live,id/NIBS,.5),vec3(1.,.95,.85),.6)*1.6;
      alpha=(.55+.8*level)*(1.-loose);
    }else{
      float a=id*2.4+.03*swift,r=3.4+7.*fract(id*.7548);
      p=vec3(r*cos(a),.25+1.9*fract(id*.5698)+.2*sin(.7*swift+id),r*sin(a))+.3*A.xyz;
      size=.02+.02*sq(C.x);
      paint=mix(hueOf(live,fract(id*.17),0.),vec3(1.,.85,.5),.5);
      alpha=sq(.5+.5*sin(id*3.+swift*(.6+fract(id*.37))))*(.25+.8*lightBand(idx));
    }
  `,
    { order: 7, code: duskGLSL + set + horseGLSL },
  );

  w.updates.push((t, fraction) => {
    desk.read(fraction);
    const v = w.movement.pose;
    const o = smooth(u.omen.value.x * 1.3);
    const time = still ? 0 : w.time;
    // From high above it is the pure figure, from lower down a flower.
    const a = (0.42 * Math.sin(0.083 * time + v[4]) + 0.1 * v[5]) * (1 - 0.6 * o);
    const high = mix(
      clamp(1.02 + 0.24 * Math.sin(0.119 * time + 2 * v[6]) + 0.08 * v[7], 0.8, 1.32),
      0.13,
      o,
    );
    const far = mix(8.7 - 0.5 * Math.sin(0.071 * time + v[8]), 9.6, o);
    const at = [0, mix(0.3, 2.15, o), mix(-0.12, 0, o)];
    w.view(
      [far * Math.cos(high) * Math.sin(a), at[1] + far * Math.sin(high), far * Math.cos(high) * Math.cos(a)],
      at,
      42,
      1.3,
    );
    u.stageRight.value.set(Math.cos(a + 0.24), 0, -Math.sin(a + 0.24));
  });
  w.hero = () => ({ at: [0, 0.3, 0], radius: 2.6, turn: -u.figD.value[u.live.value].x, normal: [0, 1, 0] });
  return w;
}

// Brass: two turned bobs on long rods, and the arms that push the pens.
function instrument(w) {
  const vary = 'varying vec3 face;varying vec4 lie;';
  const code = duskGLSL + set + vary;
  sheet(
    w,
    2,
    48,
    70,
    /* glsl */ `
      // From the point at the bottom to the collar on the rod.
      #define TURNED(t) (t<.07?t/.07*.05:t<.62?.05+.5*pow(sin(pi*.5*(t-.07)/.55),1.4):t<.8?mix(.55,.13,smoothstep(.62,.8,t)):t<.86?.13+.06*sin(pi*(t-.8)/.06):t<.93?.075:mix(.075,.0,smoothstep(.93,1.,t)))
      float a=st.x*tau,t=st.y,t2=t+.004,r=TURNED(t),r2=TURNED(t2);
      vec3 rim=vec3(cos(a),0.,sin(a));
      p=hangs(id)+rim*r*1.05+rodWay(id)*t*1.35;
      face=normalize(rim*.0054-vec3(0.,1.,0.)*(r2-r));
      lie=vec4(r,t,0.,0.);
    `,
    {
      code,
      fragmentCode: code,
      fragment: /* glsl */ `
      vec3 pos=at,v=normalize(cameraPosition-at),n=normalize(face);
      // Lathe marks, and a band of enamel round the widest part.
      float mark=(noise(vec2(lie.y*420.,2.))-.5)*sat(1.2-90.*fwidth(lie.y));
      n=normalize(n+vec3(0.,.13*mark,0.));
      vec3 c=brass(pos,n,v,.05);
      float ring=smoothstep(.022,.018,abs(lie.y-.575));
      vec3 coat=dye[2]*(.16+.5*sat(n.y)+1.2*punch.x)+dusk(reflect(-v,n),.01)*.4;
      gl_FragColor=vec4(mix(c,coat,ring),1.);
    `,
    },
  );
  sheet(
    w,
    5,
    8,
    40,
    /* glsl */ `
      // 0 and 1 the rods, 2 and 3 the arms, 4 the pen.
      float k=mod(id,2.);
      vec3 head=nib.xyz+vec3(0.,.34+LIFT,0.),a,b;
      float r=.03;
      if(id<1.5){a=hangs(k)+rodWay(k)*1.3;b=a+rodWay(k)*12.;r=.026;}
      else if(id<3.5){a=hangs(k)+rodWay(k)*1.18;b=head;}
      else{a=head+vec3(0.,.12,0.);b=nib.xyz+vec3(0.,LIFT,0.);r=.05;}
      float t=st.y,g=st.x*tau;
      vec3 d=normalize(b-a),x=normalize(cross(d,abs(d.y)<.8?vec3(0.,1.,0.):vec3(1.,0.,0.))),y=cross(x,d);
      if(id>3.5)r*=t<.55?1.:mix(1.,.08,(t-.55)/.45);
      vec3 m=mix(a,b,t);
      if(id<3.5)r=max(r*(id>1.5?1.-.4*t:1.),.0012*length(cameraPosition-m));
      if(id>1.5&&id<3.5)m.y+=.3*sin(pi*t);
      face=cos(g)*x+sin(g)*y;
      p=m+face*r;
      lie=vec4(t,id,0.,0.);
    `,
    {
      code,
      fragmentCode: code,
      fragment: /* glsl */ `
      vec3 pos=at,v=normalize(cameraPosition-at),n=normalize(face);
      vec3 c=brass(pos,n,v,.05);
      c+=mix(dye[2],vec3(1.),.6)*step(3.5,lie.y)*smoothstep(.8,1.,lie.x)*3.;
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}

// Draws, sets afloat, and begins again.
function drawings(w, voices, map, still) {
  const u = w.uniforms;
  const weave = w.sample(1);
  const heard = new Float32Array(12);
  // Where they float: by turns to the right and to the left of the table.
  const berths = [0.5, 2.72, -0.3, 3.42, 0.12, 3.02];
  let count = 0,
    live = 0,
    bed = 0,
    wave = 9,
    strength = 0,
    ends = 0,
    was = 0;
  const begin = (slot, ratio) => ({
    ...figure(ratio, w.design, weave, count++, w.rng),
    slot,
    lap: 0,
    before: 0,
    age: -1,
    turn: w.rng() * 6.28,
    berth: berths[count % berths.length],
    out: w.rng(),
  });
  const write = (f, from, to, value) => {
    const last = Math.min(marks - 1, Math.ceil((to / laps) * (marks - 1)));
    for (let i = Math.floor((from / laps) * (marks - 1)); i <= last; i++)
      for (let k = 0; k < 12; k++)
        voices[4 * ((f.slot * 3 + (k >> 2)) * marks + i) + (k & 3)] = value(k, i / marks);
  };
  // It has been at work for a while when we come in.
  const all = [];
  const warm = (k, x) => 0.5 + 0.3 * Math.sin(x * 23 + k * 1.7) * Math.sin(x * 9 + k);
  for (let i = 0; i < slots; i++) {
    const f = begin(i, intervals[Math.floor(w.rng() * intervals.length)]);
    if (i < slots - 1) {
      f.lap = f.before = laps;
      f.age = 14 + 20 * (slots - 2 - i);
      write(f, 0, laps, warm);
    } else {
      f.lap = f.before = 1.4;
      write(f, 0, 1.4, warm);
      live = i;
    }
    all.push(f);
  }
  const spot = [0, 0],
    first = [0, 0];
  w.simulations.push((dt) => {
    const { punch } = w.meter.response,
      { values } = w.meter;
    const hit = 0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1];
    const peak = hit - bed > 0.13;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    for (let i = 0; i < 12; i++) heard[i] += (values[i] - heard[i]) * -Math.expm1(-dt * 0.9);
    if (peak && wave > 0.55) {
      wave = 0;
      strength = clamp(0.35 + 1.6 * hit) * (still ? 0.35 : 1);
    }
    wave += dt * (still ? 0.7 : 1.25);
    strength *= Math.exp(-dt * 1.1);
    const rare = u.omen.value.x;
    let f = all[live];
    // After the horse the paper is clean.
    if (was > 0 && rare === 0) ends = 1;
    was = rare;
    f.before = f.lap;
    if (rare === 0) {
      const pace = (0.27 + 0.13 * w.meter.drive + 0.12 * punch[0]) * Math.sqrt(5 / (f.a + f.b));
      f.lap = Math.min(laps, f.lap + dt * pace * (still ? 0.6 : 1));
      write(f, f.before, f.lap, (k) => values[k]);
      if (ends || f.lap >= laps || (peak && f.lap > 4.6)) {
        write(f, f.lap, laps, (k) => 0.5 * values[k] + 0.25);
        f.lap = f.before = laps;
        f.age = ends = 0;
        live = (live + 1) % slots;
        all[live] = begin(live, interval(heard));
      }
    }
    for (const x of all) if (x.age >= 0) x.age += dt;
  });
  return {
    read(fraction) {
      map.needsUpdate = true;
      u.live.value = live;
      u.last.value = (live + slots - 1) % slots;
      u.waves.value.set(wave + (fraction * 1.25) / 30, strength, 0, live);
      const now = all[live];
      for (const f of all) {
        const i = f.slot,
          age = f.age < 0 ? -1 : f.age + fraction / 30;
        const go = age < 0 ? 0 : smooth(age / (still ? 7 : 4.2));
        const rank = ((live - i + slots) % slots) + (age < 0 ? 0 : now.lap / laps);
        const far = (5.35 + 0.35 * f.out + 0.02 * Math.max(0, age)) * go,
          bearing = f.berth + 0.05 * Math.sin(0.1 * w.time + 9 * f.out);
        u.figA.value[i].set(f.a, f.b, f.phase, f.circle);
        u.figB.value[i].set(f.share, f.fade, f.drift, f.hue);
        u.figC.value[i].set(
          far * Math.cos(bearing),
          far * Math.sin(bearing),
          2.1 * Math.sin(Math.PI * go) + 0.03 * go * Math.sin(w.time + 6 * f.out),
          mix(1, 0.42, go),
        );
        u.figD.value[i].set(
          f.turn + 0.025 * w.time * (still ? 0.4 : 1),
          mix(f.before, f.lap, fraction),
          age < 0 ? 1 : 1 - smooth((rank - 3.9) / 0.9),
          (f.circle ? 0.42 : 0.2) +
            0.08 * w.design[6] +
            0.1 * w.movement.response.mass[0] +
            (f.circle ? 0.8 : 0.4) * go,
        );
      }
      const lap = mix(now.before, now.lap, fraction),
        at = u.figD.value[live];
      pen(now, 0, lap, spot);
      const c = Math.cos(at.x),
        s = Math.sin(at.x);
      const r = Math.hypot(...spot);
      // As in the shader, whose matrix is written by columns.
      const place = (q, out) => ((out[0] = c * q[0] + -s * q[1]), (out[1] = s * q[0] + c * q[1]), out);
      place(spot, first);
      u.nib.value.set(2.62 * first[0], 2.62 * (0.05 + at.w * r ** 2.4), 2.62 * first[1], 0);
      const a = (f, k, phase = 0) => f * 2 * Math.PI * (lap % 1) + phase + k;
      const one = a(now.a, 0),
        two = a(now.b, 0, now.phase);
      const [x1, y1] = place([Math.cos(one), now.circle * Math.sin(one)], [0, 0]);
      const [x2, y2] = place([now.circle * Math.cos(two), -Math.sin(two)], [0, 0]);
      u.bobs.value.set(0.42 * x1, 0.42 * y1, 0.42 * x2, 0.42 * y2);
    },
  };
}
