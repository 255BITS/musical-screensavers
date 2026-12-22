import * as T from 'three';
import { clamp, mix, smooth } from '../random.js';
import { uniform } from '../world.js';
import { studio, backdrop, scatter, sheet } from './stage.js';
import { loom } from './encounters.js';
import { omens } from './dream.js';
import { Winding, change, ribbons, steps, tie } from './silks-wind.js';
import { Butterfly, Dancer, FACE, Face, Horse, stream, whirl } from './silks-shapes.js';

const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const { sin, cos, max, PI } = Math;
const away = { rest: 38, first: 12, rise: 3.6, hold: 8.4, fall: 2.6 };

// Forty ribbons and nobody there. They wind round a dancer, a horse, a
// butterfly, and all that is ever seen of them is the silk. A lamp hangs where
// the heart would be and shines out between the turns.
export function silks(models, seed) {
  const w = studio(models, seed, 'silks', { bloom: 0.12, exposure: 0.98 });
  const { design, uniforms: u } = w;
  w.palette(
    [0x0fb9c4, 0x2a49e0, 0xff6a4a],
    [0xf4a02c, 0xe21f52, 0x4752e8],
    [0x0a9fd6, 0x7a3fe0, 0xff4f74],
    [0xe8347f, 0x5b22dd, 0x2fdcc4]
  );
  const { fold } = loom(design);
  const cast = { dancer: new Dancer(design), horse: new Horse(design), butterfly: new Butterfly(design) },
    face = new Face(design);
  face.prepare();
  const order = [
    ['dancer', 'horse', 'butterfly'],
    ['butterfly', 'dancer', 'horse'],
    ['horse', 'butterfly', 'dancer'],
  ][fold];
  const omen = omens(w, away);

  // What the shader reads: middles in the even rows, half widths in the odd.
  const shown = new Float32Array(steps * ribbons * 2 * 4),
    map = new T.DataTexture(shown, steps, ribbons * 2, T.RGBAFormat, T.FloatType);
  Object.assign(u, {
    winding: uniform(map),
    lantern: uniform(new T.Vector4(0, 2, 0, 0)),
    foot: uniform(new T.Vector4(0, 0, 0, 1)),
    race: uniform(new T.Vector2()),
    dyed: uniform(Array.from({ length: ribbons }, () => new T.Vector2())),
    // How far the face has turned, its height, how much of it is there, its lids.
    features: uniform(new T.Vector4()),
  });
  const now = new Winding(),
    next = new Winding(),
    between = new Winding();
  // Each ribbon has a temper of its own, from the learned fields.
  const tempers = Array.from({ length: ribbons }, (_, k) => w.sample(k % 3).map((x) => clamp(x, -1, 1)));

  let act = 0,
    from = null,
    to = null,
    age = 0,
    lit = 0,
    lastLit = 0,
    press = 0,
    ran = 0,
    lastRan = 0,
    bed = 0;
  const turnTo = (name) => {
    from = to;
    to = name;
    age = 0;
  };
  const one = (name) => (name === 'face' ? face : cast[name]);
  w.simulations.push((dt, air) => {
    const { punch } = w.meter.response;
    const hit = clamp(0.5 * punch[0] + 0.3 * punch[3] + 0.2 * punch[1]),
      peak = hit - bed,
      calm = still?.matches;
    bed += (hit - bed) * -Math.expm1(-dt * 1.3);
    face.prepare();
    age += dt;
    const rare = omen.value.y >= 0 && omen.value.y < away.rise + away.hold;
    if (rare && to !== 'face') turnTo('face');
    else if (!rare && to === 'face') turnTo(order[act++ % order.length]);
    else if (!to && age > 0.7) turnTo(order[act++ % order.length]);
    else if (to && to !== 'face' && (age > 17 || (age > 12 && peak > 0.24)))
      turnTo(order[act++ % order.length]);
    const mood = { beat: air.justBeat, hit: max(0, peak) * 1.6, energy: clamp(w.meter.drive * 1.2), calm };
    for (const name of new Set([from, to])) if (name) one(name).step(dt, mood);
    lastLit = lit;
    lit += (0.45 + 0.9 * punch[0] + 0.35 * punch[1] - lit) * -Math.expm1(-dt * 11);
    press += (punch[1] - press) * -Math.expm1(-dt * 8);
    lastRan = ran;
    ran += dt * (to === 'horse' ? 6.4 : 0) * smooth(1, 3, age) * (calm ? 0.4 : 1);
  });

  const { at: A, wide: W, round: R, part: Q } = now;
  const eye = new T.Vector3(0, 2.4, 10),
    look = new T.Vector3(0, 2, 0);
  let gaze = { lantern: [0, 2, 0], centre: [0, 2, 0], radius: 2 },
    before = -1;
  w.updates.push((t, fraction) => {
    const s = { t: still?.matches ? 0.5 * w.time : w.time, f: fraction, a: tempers, press };
    const old = age < change + 0.9 && to;
    let seen = null,
      mixed = 1;
    if (to) seen = one(to).draw(now, s);
    if (seen?.face) {
      const [yaw, high] = seen.face,
        { y: lasted } = omen.value,
        blink = Math.exp(-(((((t * 0.29) % 1) - 0.5) * 26) ** 2));
      u.features.value.set(yaw, high, smooth(2.2, 3.6, age), smooth(4, 5.2, lasted) * (1 - blink));
    } else u.features.value.z = from === 'face' ? 1 - smooth(0, 0.5, age) : 0;
    if (!to) for (let k = 0; k < ribbons; k++) stream(now, k, s);
    if (old) {
      let left = null;
      if (from) left = one(from).draw(next, s);
      else for (let k = 0; k < ribbons; k++) stream(next, k, s);
      for (let k = 0; k < ribbons; k++) {
        whirl(between, k, s);
        tie(next, between, now, k, age);
      }
      mixed = smooth(0.4, change, age);
      const blank = { lantern: [0, 2, 0], centre: [0, 2.2, 0], radius: 2.4 };
      left ??= blank;
      seen = {
        lantern: seen.lantern.map((x, i) => mix(left.lantern[i], x, mixed)),
        centre: seen.centre.map((x, i) => mix(left.centre[i], x, mixed)),
        radius: mix(left.radius, seen.radius, mixed),
      };
    }
    if (seen) gaze = seen;
    for (let k = 0; k < ribbons; k++) {
      u.dyed.value[k].set(now.pale[k], now.tone[k]);
      for (let i = 0; i < steps; i++) {
        const o = 3 * (k * steps + i),
          m = 4 * (2 * k * steps + i),
          n = m + 4 * steps;
        shown[m] = A[o];
        shown[m + 1] = A[o + 1];
        shown[m + 2] = A[o + 2];
        shown[m + 3] = R[k];
        shown[n] = W[o];
        shown[n + 1] = W[o + 1];
        shown[n + 2] = W[o + 2];
        shown[n + 3] = Q[k];
      }
    }
    map.needsUpdate = true;
    const whole = to ? (from ? 1 - 0.75 * sin(PI * clamp(age / change)) : smooth(0.8, change, age)) : 0;
    u.lantern.value.set(...gaze.lantern, whole * mix(lastLit, lit, fraction));
    u.foot.value.set(gaze.centre[0], 0, gaze.centre[2], gaze.radius);
    const run = to === 'horse' ? smooth(1.4, 3, age) : from === 'horse' ? 1 - smooth(0, 1.6, age) : 0;
    u.race.value.set(cast.horse.hand * mix(lastRan, ran, fraction), run);

    const v = w.movement.pose,
      swing = still?.matches ? 0.3 : 1;
    const wide = w.camera.aspect < 1 ? 1.12 : 1;
    const orbit =
        swing * (1 - 0.6 * u.features.value.z) * (0.3 * sin(0.19 * w.time + 3 * design[8]) + 0.12 * v[4]),
      far = (5.9 + 1.12 * gaze.radius - 0.5 * v[6]) * wide;
    const aim = [0.55 * gaze.centre[0], mix(gaze.centre[1], 2.1, 0.5), 0.4 * gaze.centre[2]];
    const seat = [
      aim[0] + far * sin(orbit),
      max(0.55, aim[1] + 0.35 + swing * (0.55 * sin(0.13 * w.time + design[9]) + 0.3 * v[5])),
      aim[2] + far * cos(orbit),
    ];
    const ease = before < 0 ? 1 : -Math.expm1(-clamp(t - before, 0, 0.2) * 1.6);
    before = t;
    eye.lerp(new T.Vector3(...seat), ease);
    look.lerp(new T.Vector3(...aim), ease);
    w.view(eye.toArray(), look.toArray(), 34, 1.2);
  });

  stage(w);
  silk(w);
  scatter(
    w,
    360,
    /* glsl */ `
    float k=fract(id*.61803+.011*swift*(1.+.5*B.x));
    p=vec3((fract(id*.7548)-.5)*15.+.7*A.x*sin(.3*swift+id),mix(-.2,6.2,k),mix(-5.,4.5,fract(id*.5698)));
    p.x-=race.y*race.x*(.2+fract(id*.317));
    p.x=mod(p.x+7.5,15.)-7.5;
    float near=exp(-.35*length(p-lantern.xyz));
    size=.01+.018*sq(fract(id*.317));
    paint=mix(vec3(1.,.78,.5),dye[2],.3*E.x+.2);
    alpha=(.1+.5*glintHit.z+.6*near*lantern.w)*sin(pi*k)*(.6+.4*sin(id+swift));
  `,
    { points: true, order: 9, code: 'uniform vec4 lantern;uniform vec2 race;' }
  );
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    dispose?.call(w);
  };
  w.hero = () => ({ at: gaze.centre.slice(), radius: gaze.radius * 0.9, turn: 0 });
  return w;
}

// A dark theater: a curtain far behind, a polished floor, one lamp above.
function stage(w) {
  backdrop(
    w,
    /* glsl */ `
    uniform vec4 lantern,foot;
    uniform vec2 race;
    vec3 sky(vec3 ray,vec2 xy){
      vec3 deep=vec3(.0035,.004,.012);
      float far=(-9.5-cameraPosition.z)/min(ray.z,-.05);
      vec3 q=cameraPosition+ray*far;
      vec3 c;
      float ground=cameraPosition.y/max(-ray.y,1.e-4);
      vec4 fall=fieldAt(neuralA,field2,8,vec2(q.x*.22,.12*q.y)+salt);
      float pleat=sin(q.x*2.7+1.3*fall.x+.5*sin(.31*q.x+.2*swift)+.12*q.y);
      float glow_=exp(-.028*dot(q.xy-vec2(foot.x,3.4),q.xy-vec2(foot.x,3.4)));
      vec3 cloth=mix(dye[1],dye[0],sat(.5+.45*sin(.33*q.x+salt+.4*fall.y)));
      cloth=cloth*cloth;
      vec3 curtain=deep+cloth*(.035+.26*glow_*(.7+.6*lightLevel.x))*(.25+.75*sq(.5+.5*pleat))*(1.-.35*smoothstep(3.,8.,q.y));
      curtain*=mix(1.,.55,smoothstep(1.,0.,q.y));
      c=curtain;
      if(ray.y<0.&&ground<far){
        vec3 p=cameraPosition+ray*ground;
        // Boards, worn by many shows. Where a horse runs they rush by.
        float x=p.x+race.x;
        vec2 board=vec2(x*.33+.5*step(1.,mod(p.z*1.7,2.)),p.z*1.7);
        float seam=min(abs(fract(board.y)-.5),1.)*2.;
        float line=smoothstep(.985-.5*fwidth(board.y),1.,seam);
        float grain=noise(vec2(x*.7,p.z*31.))*.5+noise(vec2(x*1.9+floor(board.y)*7.,p.z*9.))*.5;
        float pool=exp(-dot(p.xz-foot.xz,p.xz-foot.xz)*.055);
        vec3 wood=mix(vec3(.05,.032,.045),dye[1]*.12,.45)*(.55+.7*grain)*(1.-.7*line);
        float under=exp(-dot(p.xz-foot.xz,p.xz-foot.xz)*mix(1.4,.7,sat(foot.w-1.5)));
        c=deep+wood*(.12+1.75*pool)*(1.-.62*under);
        c+=vec3(1.,.62,.32)*.12*lantern.w*exp(-1.1*length(p-vec3(lantern.x,0.,lantern.z)))*(.5+grain);
        // The curtain stands on its head in the varnish.
        vec3 r=vec3(ray.x,-ray.y,ray.z);
        float back=(-9.5-p.z)/min(r.z,-.05);
        vec3 b=p+r*back;
        float gloss=.1+.55*pow(1.-sat(-ray.y),5.);
        c+=gloss*cloth*(.1+.5*exp(-.03*dot(b.xy-vec2(foot.x,3.4),b.xy-vec2(foot.x,3.4))))*(.7+.3*grain);
        c=mix(c,curtain*.5,smoothstep(.75*far,far,ground));
      }
      // The lamp in the flies, and its beam.
      vec2 axis=xy-vec2(-.55,1.25);
      float a=atan(axis.x-.36*-axis.y,-axis.y);
      c+=mix(vec3(1.,.9,.78),dye[0],.25)*.045*bell(a*4.2)*exp(-.75*length(axis))*(.8+.4*lightLevel.y+.25*noise(vec2(a*9.,.2*swift)));
      return c;
    }
  `
  );
}

// What a brush has put on the peel: brows, eyes that open, a mouth.
const featuresGLSL = /* glsl */ `
  uniform vec4 lantern,foot,features;
  varying vec3 normal_,along;
  varying vec4 cloth;
  varying float undyed;
  vec3 painted(vec3 c,vec3 p){
    vec3 q=(p-vec3(0.,features.y,-.8))/${FACE};
    q.xz=vec2(q.x*cos(features.x)-q.z*sin(features.x),q.x*sin(features.x)+q.z*cos(features.x));
    if(q.z<.35)return c;
    float x=abs(q.x),y=q.y,e=fwidth(q.y)+.004;
    vec3 ink=vec3(.03,.015,.04),skin=c;
    skin=mix(skin,mix(vec3(.95,.42,.4),dye[2],.2),.4*bell((x-.42)/.15)*bell((y+.12)/.12));
    skin=mix(skin,dye[1]*.7+.08,.62*bell((x-.32)/.17)*bell((y-.29)/.075));
    // Lips, with a bow.
    float w_=q.x/.23,over=-.405+.012*cos(9.*q.x),top_=.085*(1.-w_*w_)-.03*bell(q.x/.035),low=.095*(1.-w_*w_);
    float lips=smoothstep(e,-e,y-over-top_)*smoothstep(-e,e,y-over+low)*step(abs(w_),1.);
    vec3 red=mix(vec3(.72,.02,.06),dye[2]*dye[2],.25);
    skin=mix(skin,red*(.75+.5*smoothstep(-.07,-.04,y-over)),lips);
    skin=mix(skin,ink,.85*bell((y-over)/.009)*step(abs(w_),1.));
    // The eye between two lids.
    vec2 u=vec2((x-.31)/.165,(y-.195)/.165);
    float up=.5*(1.-u.x*u.x)*mix(-.45,1.,features.w)+.06*u.x,down=-.38*(1.-u.x*u.x)+.06*u.x;
    float ball=smoothstep(e*6.,-e*6.,u.y-up)*smoothstep(-e*6.,e*6.,u.y-down)*smoothstep(1.02,.8,abs(u.x));
    vec2 iris=vec2((q.x-sign(q.x)*.31)/.165-.16*sin(.7*swift),u.y-.03);
    float r=length(iris);
    vec3 eye=mix(vec3(.92,.9,.88),mix(dye[0],vec3(.02,.2,.3),.3)*(.5+.8*smoothstep(.1,.4,r)),smoothstep(.43,.4,r));
    eye=mix(eye,ink*.3,smoothstep(.2,.17,r)+.8*bell((r-.42)*22.));
    eye+=2.2*smoothstep(.09,.05,length(iris-vec2(-.13,.15)));
    skin=mix(skin,eye,ball*smoothstep(0.,.1,features.w));
    float lash=smoothstep(1.15,.9,abs(u.x))*bell((u.y-up)/(.075+.05*u.x));
    skin=mix(skin,ink,sat(1.2*lash));
    float brow=y-.42-.07*sin((x-.12)*5.6);
    skin=mix(skin,ink,.9*bell(brow/(.026*(1.25-1.4*abs(x-.27))))*smoothstep(.08,.12,x)*smoothstep(.55,.5,x));
    return mix(c,skin,features.z);
  }
`;

function silk(w) {
  const reading = /* glsl */ `
    uniform highp sampler2D winding;
    uniform vec4 lantern;
    uniform vec2 race;
    vec4 middle(int k,int i){return texelFetch(winding,ivec2(clamp(i,0,${steps - 1}),2*k),0);}
    vec4 broad(int k,int i){return texelFetch(winding,ivec2(clamp(i,0,${steps - 1}),2*k+1),0);}
    uniform vec2 dyed[${ribbons}];
    varying vec3 normal_,along;
    varying vec4 cloth;
    varying float undyed;
  `;
  sheet(
    w,
    ribbons * 2,
    steps - 1,
    6,
    /* glsl */ `
    int k=idx%${ribbons};
    float mirrored=step(${ribbons}.,id);
    int i=int(uv.x*${steps - 1}.+.5);
    float side=2.*uv.y-1.;
    vec4 m=middle(k,i);
    vec4 half_=broad(k,i);
    vec3 hem=half_.xyz;
    vec3 way=middle(k,i+1).xyz-middle(k,i-1).xyz;
    // A pluck runs along the ribbon.
    float wave=sin(uv.x*38.-7.*swift+float(k));
    vec3 n=cross(way,hem);
    n*=inversesqrt(max(dot(n,n),1.e-12));
    p=m.xyz+hem*side+n*(.012*(1.-side*side)+.03*(1.-m.w)*wave*pluck[k%12]);
    // Satin is a little round across, and never quite flat along.
    normal_=normalize(n+mix(.42,.16,m.w)*side*hem*inversesqrt(max(dot(hem,hem),1.e-9)));
    along=normalize(way+vec3(1.e-6,0.,0.));
    if(mirrored>.5){p.y=-p.y;normal_.y=-normal_.y;along.y=-along.y;}
    decode(k);
    paint=ramp(sat(dyed[k].y+.13*sin(1.7*uv.x*3.+.12*swift+float(k))+.1*A.z+.08*movement.z));
    paint=mix(paint*paint*.35+paint*.65,mix(vec3(.84,.76,.72),paint,.1),dyed[k].x);
    undyed=dyed[k].x;
    cloth=vec4(float(k),m.w,mirrored,length(hem));
    alpha=half_.w;
  `,
    {
      code: reading,
      fragmentCode: featuresGLSL,
      material: { transparent: true, depthWrite: true },
      fragment: /* glsl */ `
      if(cloth.z>.5&&at.y>0.)discard;
      if(cloth.z<.5&&at.y<0.)discard;
      vec3 v=normalize(cameraPosition-at);
      vec3 n=normalize(normal_),t=normalize(along);
      float out_=dot(n,v);
      // Wound on, the outside of a ribbon is known. Hanging, it has two faces.
      vec3 heart=lantern.xyz;
      if(cloth.z>.5)heart.y=-heart.y;
      vec3 toHeart=heart-at;
      float inside=out_<0.?1.:0.;
      vec3 f=out_<0.?-n:n;
      vec3 key=normalize(vec3(-.52,.78,.55)),rimDir=normalize(vec3(.7,.35,-.75)),fill=normalize(vec3(.75,.1,.6));
      if(cloth.z>.5){key.y=-key.y;rimDir.y=-rimDir.y;}
      // Shot silk: warp of one dye, weft of another, so it turns with the light.
      vec3 other=ramp(fract(.37+.31*cloth.x*.618+.2*st.x));
      float facing=abs(out_);
      other=mix(other,vec3(.62,.56,.78),undyed);
      vec3 dyeing=mix(other,paint,smoothstep(.1,.85,facing));
      dyeing=mix(dyeing,dyeing*dyeing*1.15,.55);
      float threads=st.y*46.,fine=fwidth(threads);
      float weave=.5+.5*cos(threads*tau);
      weave=mix(weave,.5,sat(fine*1.6));
      vec4 moire=fieldAt(neuralB,field3,8,vec2(9.*st.x,1.3*st.y)+cloth.x);
      float light=sat(.5*dot(f,key)+.5);
      vec3 h=normalize(key+v),h2=normalize(fill+v);
      float a=dot(t,h),b=dot(t,h2),c0=dot(cross(n,t),h);
      // Threads run along the ribbon, so the shine lies across it.
      float shine=pow(sqrt(max(0.,1.-a*a)),90.)*pow(sat(dot(f,h)),6.);
      float soft_=pow(sqrt(max(0.,1.-c0*c0)),22.)*pow(sat(dot(f,h)),3.);
      float shine2=pow(sqrt(max(0.,1.-b*b)),60.)*pow(sat(dot(f,h2)),5.);
      float rim=pow(1.-facing,3.)*(.35+.65*sat(dot(f,rimDir)+.4));
      // Undyed silk is a pearl: its shine has a color for every angle.
      vec3 pearl=mix(vec3(1.),.62+.38*cos(tau*(1.1*facing+.22*st.x+vec3(0.,.33,.62))),.5*undyed);
      dyeing*=pearl;
      float drop=length(at-heart);
      if(features.z>0.&&undyed>.8&&cloth.z<.5&&inside<.5)dyeing=painted(dyeing/pearl*mix(vec3(1.),pearl,.35),at);
      vec3 color_=dyeing*(.04+mix(.74,.92,cloth.y)*light*light*(.5+.5*light))*(.82+.25*weave+.12*moire.x);
      vec3 white=mix(vec3(1.,.95,.88),dyeing,.35);
      color_+=white*(.75*shine+.2*soft_)*(.8+.3*moire.y);
      color_+=mix(dye[0],vec3(1.),.35)*.4*shine2;
      color_+=mix(dye[2],vec3(1.),.3)*rim*.55;
      // Inside it is lit by the lamp that hangs there.
      float warm=lantern.w*exp(-.55*drop);
      vec3 flame=vec3(1.,.52,.2);
      vec3 within=dyeing*.05+(.35+dyeing)*flame*warm*(2.5+.6*weave);
      color_=mix(color_,within,inside*cloth.y);
      color_+=(1.-inside)*cloth.y*flame*dyeing*warm*.22;
      // A gold thread in each hem, and one bright note on it.
      float hem=min(st.y,1.-st.y),edge=max(fwidth(st.y),1.e-4);
      float gold=smoothstep(.075+edge,.075,hem)*smoothstep(.028-edge,.028,hem);
      float note=bell(24.*(fract(st.x*2.-.35*swift+cloth.x*.37)-.5))*lightBand(int(cloth.x));
      color_=mix(color_,vec3(1.,.72,.34)*(.2+.75*light+1.3*shine+2.2*note),gold*.85);
      // What only streams past stays in the dusk behind the figure.
      float dusk=(1.-alpha)*sat(lantern.w*2.);
      color_=mix(color_,color_*color_*.35+dyeing*.035,dusk);
      float there=smoothstep(0.,1.4*edge,hem);
      if(cloth.z>.5)there*=(.12+.3*alpha)*exp(.9*at.y);
      gl_FragColor=vec4(max(color_,vec3(0.)),there);
    `,
    }
  );
}
