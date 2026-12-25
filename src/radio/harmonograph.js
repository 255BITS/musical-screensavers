import * as T from 'three';
import { studio, sheet } from './stage.js';
import { omens } from './dream.js';
import { uniform, color } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { gradual } from '../gradual.js';
import { horizon } from './foresight.js';
import { along, axles, errand, frames, names, samples, sketchbook } from './harmonograph-figures.js';
import { BeatShape, wingbeats } from './fliers.js';
import { Pens } from './harmonograph-touch.js';
import { desk, hill, inkGLSL, machine, windowGLSL } from './harmonograph-desk.js';
import { writing } from './harmonograph-words.js';

// Two pendulums push three steel nibs over a sheet of old vellum and draw the
// interval that sounds: a fifth, three swings against two, is a flower of five
// petals. Then the pen pulls the line out of the flower again and draws a plate
// with it, as from an anatomist's book: a horse of bones. The plate bites in,
// gets up from the vellum and gallops away.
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

const colors = [
  // iron gall ink, second ink, third ink, bone, the wash in it, black, what glows
  [0x17100f, 0x7a1016, 0x14463f, 0xcdb88c, 0x7d6040, 0x0c0808, 0xff7a1c],
  [0x11131a, 0x86260c, 0x1d3a63, 0xc9b790, 0x75624a, 0x080809, 0xffa026],
  [0x1a0f18, 0x65101c, 0x7a4a0c, 0xcfb588, 0x80583c, 0x0c070b, 0xff5a22],
  [0x10130f, 0x7d1a10, 0x40521a, 0xc6b888, 0x6d6240, 0x080a07, 0x9fe04a],
];
const actors = 7,
  wheels = 5,
  prints = 48,
  trails = 320; // points of the spiral that the pens wind before a rose
const cell = [320, 240];

// One of three flowers: a, b, share, drift / place, size / drawn of the three
// strands, how upright / turn, light, 0, for a great rose 1 and the share of it
// that has burnt away
const flowerGLSL = /* glsl */ `
  uniform vec4 roseA[${wheels}],roseB[${wheels}],roseC[${wheels}],roseD[${wheels}];
  uniform float aside; // drawn back from a title
  vec2 petal(int f,float k,float u){
    vec4 A=roseA[f];
    float along=(k+u)/3.,t=tau*u,on=roseD[f].x+tau*k/3.;
    float a=A.x*t+A.w*along+on,b=-A.y*t+A.w*along*1.7+on;
    // A great rose is swung up out of the middle, where the pens stand.
    float swung=roseD[f].w>.5?${(0.06).toFixed(2)}+.94*(1.-sq(1.-min(1.,u/.17))):1.;
    return swung*(1.-.8*along)/(1.+A.z)*(vec2(cos(a),sin(a))+A.z*vec2(cos(b),sin(b)));
  }
  // The nib is split and draws two lines side by side.
  vec3 flower(int f,float k,float u,float half_){
    vec2 q=petal(f,k,u)*(roseD[f].w>.5?roseB[f].w+.038*half_:roseB[f].w*(1.+.022*half_)+.012*half_);
    float s=roseC[f].w;
    return roseB[f].xyz+vec3(q.x,.004+q.y*sin(s*pi*.5),-q.y*cos(s*pi*.5)-aside);
  }
`;
// How often a pen goes round for its share of a flower: no faster than a hand
// would push it, whatever the interval.
const rounds = 6;
const wound = ([a, b], turns = rounds) => [(a * turns) / Math.max(a, b), (b * turns) / Math.max(a, b)];
const petal = (f, k, u, out, spin = 0) => {
  const [a, b, share, drift] = f.shape,
    along = (k + u) / 3,
    t = TAU * u;
  spin += (TAU * k) / 3;
  const p = a * t + drift * along + spin,
    q = -b * t + drift * along * 1.7 + spin,
    swung = f.great ? 0.06 + 0.94 * (1 - (1 - Math.min(1, u / 0.17)) ** 2) : 1,
    size = ((swung * (1 - 0.8 * along)) / (1 + share)) * f.size;
  out[0] = f.at[0] + size * (Math.cos(p) + share * Math.cos(q));
  out[1] = f.at[1] - size * (Math.sin(p) + share * Math.sin(q));
  return out;
};
// Who is on the paper: place, size / to the right, how much is drawn / up,
// which figure / phase, color, light, 0
const figureGLSL = /* glsl */ `
  ${windowGLSL}
  uniform highp sampler2D book;
  uniform vec4 whoA[${actors}],whoB[${actors}],whoC[${actors}],whoD[${actors}];
  uniform int who;
  uniform float aside;
  vec4 mark(int i,float phase,int f){
    float x=fract(phase)*${frames}.;int k=int(x);
    vec4 a=texelFetch(book,ivec2(i,f*${frames}+k),0),b=texelFetch(book,ivec2(i,f*${frames}+(k+1)%${frames}),0);
    return vec4(mix(a.xy,b.xy,fract(x)),a.zw);
  }
  // The small ones are outside the window, as far as the hills.
  vec3 stand(vec2 q){
    if(whoD[who].w>.5)return cameraPosition+30.*vec3(whoA[who].xy+whoA[who].w*(whoB[who].xy*q.x+whoC[who].xy*q.y),-1.);
    return whoA[who].xyz+(whoB[who].xyz*q.x+whoC[who].xyz*q.y)*whoA[who].w-vec3(0.,0.,aside);}
  float outside(vec3 p){
    vec3 d=p-cameraPosition;
    return whoD[who].w<.5?1.:pane(d.xy/max(.1,-d.z));
  }
`;
const falls = /* glsl */ `
  // Where the lamp throws the shadow of a point.
  vec3 thrown(vec3 p){return vec3(p.xz+vec2(.42,-.5)*max(p.y,0.),0.).xzy+vec3(0.,.003,0.);}
`;

export const harmonograph = gradual(function* (models, seed) {
  const w = studio(models, seed, 'harmonograph', { bloom: 0.05, exposure: 0.98 });
  const u = w.uniforms,
    { rng, design } = w;
  w.palette([0xffb02e, 0x6b3cff, 0xff3f78], [0x22e6cf, 0x3a5cff, 0xff5fae], [0xff6a2a, 0xc62be0, 0xffcf52]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const paint = colors[Math.floor((4 * (0.35 * design[9] + rng() + 2)) % 4)].map((c) => color(c));
  yield;
  const moves = {
    horse: w.gaits.stride('trot', 1),
    whale: w.gaits.beat('Sub-carangiform', 0.64),
    crane: new BeatShape(wingbeats(w), 'dove', seed),
  };
  const book = yield* drawBook(moves);
  yield;
  const four = (n) => uniform(Array.from({ length: n }, () => new T.Vector4()));
  Object.assign(u, {
    book: uniform(book.lines),
    fills: uniform(book.fills),
    inks: uniform(paint),
    roseA: four(wheels),
    roseB: four(wheels),
    roseC: four(wheels),
    roseD: four(wheels),
    whoA: four(actors),
    whoB: four(actors),
    whoC: four(actors),
    whoD: four(actors),
    prints: four(prints),
    nibs: uniform([new T.Vector3(), new T.Vector3(), new T.Vector3()]),
    thread: uniform([new T.Vector3(), new T.Vector3(), new T.Vector3()]),
    slack: uniform(0),
    sea: uniform(new T.Vector4()),
    wet: uniform(0),
    cooled: uniform(0), // how long ago the nibs left the great rose
    // The spiral: points, how far it glows, how much has burnt away, how much is there.
    coil: uniform(new T.Vector4()),
    coiled: uniform(spiral()),
    night: uniform(new T.Vector2()),
    // Firelight on the sheet: x, z, how much, how far.
    fire: uniform(new T.Vector4(0, 0, 0, 1)),
  });
  u.dusk = u.night;
  const omen = omens(w, { rest: 55, first: 34, rise: 1, hold: 16, fall: 1, ready: () => stageHand.idle });
  const stageHand = new Drawings(w, still, moves);
  stageHand.errands = book.errands;
  stageHand.pens = new Pens(models, seed, u.nibs.value);
  w.simulations.push((dt) => stageHand.step(dt, omen.value.y));

  const title = writing(w, stageHand, still);
  desk(w);
  stamps(w);
  const rosettes = flowers(w);
  coil(w);
  thread(w);
  const cards = puppets(w);
  waves(w);
  const follow = machine(w);

  const eye = new T.Vector3(),
    at = new T.Vector3();
  w.updates.push((_, k) => {
    stageHand.read(k);
    for (const p of u.nibs.value) p.z -= u.aside.value;
    for (const p of u.thread.value) p.z -= u.aside.value;
    title.pen(u.nibs.value);
    rosettes(stageHand.roses);
    follow(stageHand.ratio, stageHand.turned, stageHand.swing, stageHand.pens.lean, w.time, title.away);
    cards.forEach((meshes, i) => {
      const on = u.whoD.value[i].z > 0;
      meshes.forEach((m) => (m.visible = on));
    });
    const v = w.movement.pose,
      o = stageHand.low(k),
      x = stageHand.pan(k),
      near = stageHand.near(k);
    eye.set(x * 0.9 + 0.5 * v[4], mix(9.3, 3.5, o) + 0.25 * v[5], mix(6.3, 9.7, o));
    // While there is writing the view leans toward the near edge of the sheet
    // and stops following the pens to either side.
    const reads = title.here;
    eye.x *= 1 - 0.85 * reads;
    at.set(
      (x + 0.15 * v[6]) * (1 - 0.85 * reads),
      mix(0, 1.35, o) + 1.45 * near - 0.35 * o * reads,
      mix(-0.35, -0.2, o) + 1.3 * reads,
    );
    eye.z += 0.8 * reads;
    w.view([eye.x, eye.y, eye.z], [at.x, at.y, at.z], 42 - 13 * near, 1.45 - 0.45 * near);
    w.camera.updateMatrixWorld();
    w.focus = mix(eye.distanceTo(at) * 0.97, eye.distanceTo(title.middle), reads);
    // Sharp where one is reading.
    w.aperture = 1.6 * o * (1 - 0.8 * reads);
  });
  w.hero = () => {
    const { x, y, z, w: size } = u.roseB.value[0];
    return { at: [x, y, z], radius: size, turn: 0, normal: [0, 1, 0] };
  };
  const { dispose } = w;
  w.dispose = () => {
    stageHand.pens.dispose();
    book.lines.dispose();
    book.fills.dispose();
    u.coiled.value.dispose();
    dispose?.call(w);
  };
  return w;
});

// The lines as a table of points, and what they enclose as small pictures.
function* drawBook(moves) {
  const pad = document.createElement('canvas');
  pad.width = cell[0] * frames;
  pad.height = cell[1] * names.length;
  const c = pad.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, pad.width, pad.height);
  // Red: there is something. Green: how black. Blue: red ink, or what glows.
  const tones = {
    1: '#ffe600',
    7: '#ffdc00',
    3: '#ffc800',
    2: '#ffa080',
    4: '#ffff00',
    5: '#ff2c00',
    9: '#ff5c00',
    6: '#ff00ff',
    8: '#000000',
  };
  const pages = sketchbook((f, k, kind, points) => {
    c.save();
    c.beginPath();
    c.rect(k * cell[0], f * cell[1], cell[0], cell[1]);
    c.clip();
    c.fillStyle = tones[kind];
    c.beginPath();
    for (let i = 0; i < points.length; i += 4)
      c.lineTo((k + 0.5 + points[i] / 2.8) * cell[0], (f + 0.857 - points[i + 1] / 2.1) * cell[1]);
    c.fill();
    c.restore();
  }, moves);
  const data = yield* pages;
  // The pen draws the third picture of each figure.
  const errands = names.map((_, f) => errand(data, f * frames + 2));
  const lines = new T.DataTexture(data, samples, frames * names.length, T.RGBAFormat, T.FloatType);
  lines.needsUpdate = true;
  const fills = new T.CanvasTexture(pad);
  fills.flipY = false;
  fills.anisotropy = 4;
  return { lines, fills, errands };
}

const pull = /* glsl */ `
  // Ink lies flat on the paper, and turns to the camera once it is up.
  void ribbon(inout vec3 p,vec3 q,float across,float width){
    vec3 view=cameraPosition-p,d=q-p;
    vec3 up=normalize(mix(vec3(0.,1.,0.),normalize(view),smoothstep(.02,.3,p.y)));
    vec3 c=normalize(cross(d+vec3(1e-6,0.,0.),up)),v=normalize(view);
    // Seen flat over the sheet a line is still as wide as the screen can draw.
    p+=c*across*max(width,.00105*length(view)/max(.22,length(c-v*dot(c,v))));
  }
`;

function flowers(w) {
  const vary = 'varying vec4 lie;varying vec3 far;';
  const layers = [1, 0].map((shade) =>
    sheet(
      w,
      6 * wheels,
      560,
      1,
      /* glsl */ `
      int f=int(id+.5)/6,n=int(id+.5)%6;float k=float(n/2),half_=float(n%2)*2.-1.;
      float great=step(.5,roseD[f].w),gone=max(0.,roseD[f].w-1.);
      float to=roseC[f][n/2],v=mix(gone,to,st.x);
      p=flower(f,k,v,half_);
      vec3 q=flower(f,k,v+.0004,half_);
      float thin=max((half_<0.?.0065:.012)*min(1.,.35+.3*roseB[f].w),.0009*length(cameraPosition-p))*(1.+roseD[f].z);
      float swell=thin*(1.+(great>.5?.25:.55)*sin(v*13.*tau+k)+(great>.5?0.:.5*lightBand(int(mod(v*24.+4.*k,12.)))));
      ${
        shade
          ? // Under a rose this is its glow on the vellum, under a wheel the shadow.
            'if(great>.5){if(half_<0.||f>0)p.y=-99.;swell=.17;}else{if(p.y<.02)p.y=-99.;p=thrown(p);q=thrown(q);}'
          : ''
      }
      ribbon(p,q,2.*st.y-1.,swell${shade ? '*1.6' : ''});${shade ? '' : 'if(great>.5)p.y+=.0006*id+.002*(1.-v);'}
      if(to<=gone||roseD[f].y<=0.)p=vec3(0.,-99.,0.);
      lie=vec4(k+3.*great,(to-v)*5.+great*cooled,roseD[f].y,st.y*2.-1.);
      far=vec3(v-gone,v,to-v);
    `,
      {
        order: shade ? 2 : 3,
        code: flowerGLSL + falls + pull + 'uniform float cooled;' + vary,
        fragmentCode: inkGLSL + emberGLSL + 'uniform float wet;' + vary,
        material: { transparent: true, depthWrite: false },
        fragment: shade
          ? /* glsl */ `
      if(lie.x>2.5){
        float k=lie.x-3.;
        gl_FragColor=vec4(ember(k,lie.y,far.xy)*.55,.17*sq(1.-sq(lie.w))*lie.z*(1.+1.6*exp(-lie.y*4.))*smoothstep(0.,.05,far.x)*smoothstep(0.,.012,far.z));
      }else gl_FragColor=vec4(vec3(.03,.02,.02),.3*lie.z*(1.-sq(lie.w))*written(at));`
          : /* glsl */ `
      int k=int(lie.x+.5);
      float fresh=wet*exp(-lie.y*7.),edge=1.-abs(lie.w);
      vec3 c;
      if(k<3){
        c=inks[k]*(1.-.45*fresh)+.12*fresh*smoothstep(.6,.95,edge);
        c=lamplit(c,at);
      }else{
        // On the dark it is a wire of fire. Its own black edge keeps every line
        // apart from the one it crosses, however many they are.
        c=ember(lie.x-3.,lie.y,far.xy)*(.2+.95*smoothstep(.35,.95,edge))*smoothstep(.12,.5,edge);
      }
      gl_FragColor=vec4(c,lie.z*.96*smoothstep(0.,k<3?.45:.2,edge)*written(at)*(k<3?seen(at):smoothstep(0.,.03,far.x)));
    `,
      },
    ),
  );
  // Only as many as there are.
  return (count) => {
    for (const mesh of layers) {
      mesh.visible = count > 0;
      mesh.geometry.instanceCount = 6 * count;
    }
  };
}

// The line that burns: white where the nib has just been, then gold, red or
// blue as it cools, and dying where it began.
const emberGLSL = /* glsl */ `
  vec3 ember(float k,float behind,vec2 far){
    vec3 own=k<.5?vec3(1.05,.56,.17):k<1.5?vec3(.98,.24,.10):vec3(.26,.58,.80);
    float heat=exp(-behind*4.);
    // Music runs along it, from the nib back.
    float x=far.y*18.+4.*k,n=floor(x);
    float live=.78+.75*mix(lightBand(int(mod(n,12.))),lightBand(int(mod(n+1.,12.))),smoothstep(0.,1.,x-n));
    return mix(own*live,vec3(1.75,1.12,.52),heat*.8)*smoothstep(0.,.05,far.x);
  }
`;
const spiral = () => {
  const points = new T.DataTexture(new Float32Array(trails * 3 * 4), trails, 3, T.RGBAFormat, T.FloatType);
  points.needsUpdate = true;
  return points;
};
// The three pens wind a spiral into the middle before they draw a great rose.
// It is where they have been. On the moment it takes fire and burns away.
function coil(w) {
  sheet(
    w,
    6,
    trails - 1,
    1,
    /* glsl */ `
    int pen=int(id+.5)%3,last=int(coil.x+.5)-1,i=min(int(st.x*${trails - 1}.+.5),last),j=min(i+1,last);
    bool halo=id<2.5;
    vec3 a=texelFetch(coiled,ivec2(i,pen),0).xyz,b=texelFetch(coiled,ivec2(j,pen),0).xyz,o=texelFetch(coiled,ivec2(max(i-1,0),pen),0).xyz;
    p=vec3(a.x,.004+.0006*id,a.y);
    vec2 d=j>i?b.xy-a.xy:a.xy-o.xy;
    ribbon(p,p+vec3(d.x,0.,d.y),2.*st.y-1.,halo?.16:.016*(1.+.4*lightBand(int(mod(a.z*3.,12.)))));
    float all=max(.001,texelFetch(coiled,ivec2(max(last,0),pen),0).z);
    lie=vec4(float(pen),all-a.z,halo?1.:0.,st.y*2.-1.);
    // It burns from its outer end to the middle.
    far=vec2(a.z/all-coil.z*1.1,a.z/all);
    if(last<1||coil.w<=0.||(halo&&coil.y<=0.))p=vec3(0.,-99.,0.);
  `,
    {
      order: 3,
      code: 'uniform vec4 coil;uniform highp sampler2D coiled;' + pull + 'varying vec4 lie;varying vec2 far;',
      fragmentCode: inkGLSL + emberGLSL + 'uniform vec4 coil;varying vec4 lie;varying vec2 far;',
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
    float edge=1.-abs(lie.w),there=coil.w*smoothstep(0.,.06,far.x+(coil.z>0.?0.:.1));
    float fire=smoothstep(0.,.35,coil.y-.65*(1.-far.y));
    vec3 hot=ember(lie.x,lie.y*.35,vec2(1.,far.y));
    if(lie.z>.5)gl_FragColor=vec4(hot*.62,.24*sq(1.-sq(lie.w))*there*fire);
    else{
      vec3 ink=lamplit(inks[int(lie.x+.5)]*(.55+.45*smoothstep(0.,.5,lie.y)),at);
      gl_FragColor=vec4(mix(ink,hot*smoothstep(.05,.7,edge),fire),there*.95*smoothstep(0.,.45,edge));
    }
  `,
    },
  );
}

// The line on its way from the flower to the pen.
function thread(w) {
  sheet(
    w,
    2,
    60,
    1,
    /* glsl */ `
    float t=st.x,k=1.-t;
    #define HANG(t) ((1.-(t))*(1.-(t))*thread[0]+2.*(1.-(t))*(t)*thread[1]+(t)*(t)*thread[2])
    p=HANG(t);vec3 q=HANG(t+.01);
    if(id<.5){p=thrown(p);q=thrown(q);}
    ribbon(p,q,2.*st.y-1.,id<.5?.035:.011);
    if(slack<=0.)p=vec3(0.,-99.,0.);
    alpha=slack*(id<.5?.28:.95);
  `,
    {
      order: 9,
      code: falls + pull + 'uniform vec3 thread[3];uniform float slack;',
      fragmentCode: inkGLSL,
      material: { transparent: true, depthWrite: false },
      fragment:
        'gl_FragColor=vec4(alpha<.5?vec3(.08,.05,.09):lamplit(inks[0],at),alpha*(1.-sq(2.*st.y-1.)));',
    },
  );
}

// Every figure is a card: its shadow, its colors and its line.
function puppets(w) {
  const cards = [];
  const vary = 'varying vec4 lie;varying vec2 on;';
  const fill = /* glsl */ `
    uniform sampler2D fills;
    vec4 filled(vec2 q,float phase,int f,float soft){
      vec2 g=vec2(.5+q.x/2.8,.857-q.y/2.1);
      if(g.x<.004||g.x>.996||g.y<.004||g.y>.996)return vec4(0.);
      float x=fract(phase)*${frames}.,k=floor(x);
      vec2 s=vec2(${frames}.,${names.length}.);
      vec4 a=textureLod(fills,(vec2(k,float(f))+g)/s,soft),b=textureLod(fills,(vec2(mod(k+1.,${frames}.),float(f))+g)/s,soft);
      return mix(a,b,fract(x));
    }`;
  for (let i = 0; i < actors; i++) {
    const own = (mesh) => {
      mesh.material.uniforms = { ...mesh.material.uniforms, who: uniform(i) };
      return mesh;
    };
    const ink =
      inkGLSL +
      figureGLSL +
      fill +
      vary +
      /* glsl */ `
      // One set of a burin's cuts, as wide as it is dark. Too fine for the
      // screen they are their own average.
      float cuts(vec2 q,float d){
        float y=q.y+.012*sin(q.x*7.+q.y*3.)+.006*noise(q*5.),x=y*46.,w=1.6*fwidth(x);
        float l=abs(fract(x)-.5)*2.;
        return mix(smoothstep(w,-w,l-d*(.92+.16*noise(vec2(q.x*30.,floor(x))))),d,smoothstep(.55,1.15,w));
      }
      float hatched(vec2 q,float d){
        float one=cuts(vec2(q.x*.83+q.y*.56,q.y*.83-q.x*.56),sat(d*1.05));
        float two=cuts(vec2(q.x*.45-q.y*.89,q.y*.45+q.x*.89),sat((d-.38)*1.25));
        return 1.-(1.-one)*(1.-two);
      }`;
    cards.push([
      own(
        sheet(
          w,
          1,
          12,
          12,
          /* glsl */ `
          on=(st-.5)*vec2(2.8,2.1)+vec2(0.,.75);
          vec3 q=stand(on);
          p=thrown(q);
          lie=vec4(q.y,0.,0.,0.);
        `,
          {
            order: 2,
            code: figureGLSL + falls + vary,
            fragmentCode: ink,
            material: { transparent: true, depthWrite: false },
            fragment: /* glsl */ `
          vec4 D=whoD[who];
          if(D.w>.5)discard;
          float up=lie.x;
          vec4 m=filled(on,D.x,int(whoC[who].w+.5),clamp(up*1.1,0.,3.));
          gl_FragColor=vec4(.02,.012,.012,smoothstep(.15,.85,m.r)*D.z*.62*exp(-.22*up)*smoothstep(.0,.12,up)*smoothstep(0.,.3,whoC[who].y));
        `,
          },
        ),
      ),
      own(
        sheet(
          w,
          1,
          1,
          1,
          /* glsl */ `
          on=(st-.5)*vec2(2.8,2.1)+vec2(0.,.75);
          p=stand(on);
        `,
          {
            order: 10 + 2 * i,
            code: figureGLSL + vary,
            fragmentCode: ink,
            material: { transparent: true, depthWrite: false },
            fragment: /* glsl */ `
          vec4 D=whoD[who];
          int f=int(whoC[who].w+.5);
          vec4 m=filled(on,D.x,f,0.);
          // Far out the ground is the hill, and not the height of the desk.
          float in_=smoothstep(.40,.60,m.r)*max(D.w,smoothstep(-.01,.01,at.y));
          in_*=outside(at);
          if(in_<=0.)discard;
          // The plate bites in from where the pen began, unevenly.
          vec4 run=fieldAt(neuralB,field2,8,on*2.6+4.);
          float reach=length((on-vec2(.2,.6))*vec2(.8,1.))+.22*run.x+.16*(fbm(on*6.)-.5);
          float wash=smoothstep(D.y*2.1,D.y*2.1-.12,reach);
          float up=smoothstep(0.,.35,whoC[who].y);
          float black=sat(m.g/max(m.r,.01)),dye=sat(m.b/max(m.r,.01));
          // Its form, from what lies a little toward the lamp and away from it.
          vec4 near=filled(on+vec2(-.035,.045),D.x,f,2.);
          float lit=1.-smoothstep(.35,1.,near.r),deep=sat(near.g/max(near.r,.05));
          float bone=1.-smoothstep(.2,.6,black);
          // The window behind edges what stands before it.
          float moon=1.-smoothstep(.25,.95,filled(on+vec2(.03,.035)*sign(whoB[who].x+1e-4)*vec2(1.,sign(whoB[who].x+1e-4)),D.x,f,2.).r);
          float tone=mix(black*(.99-.58*lit)-.10*run.z*black,.20+.62*deep*deep+.16*run.y-.20*lit+.22*(1.-smoothstep(.0,1.,on.y)),bone);
          float bite=hatched(on,sat(tone));
          vec3 ground=mix(inks[4]*(.45+.4*lit),mix(inks[3],vec3(dot(inks[3],vec3(.3,.5,.2))),.35)*(.70+.40*fbm(on*9.)),bone);
          float dyed=smoothstep(.25,.5,dye),glows=smoothstep(.6,.95,dye);
          ground=mix(ground,mix(inks[1]*.22,inks[1]*.85,lit),dyed);
          bite=mix(bite,hatched(on.yx*1.3,sat(.62-.35*lit+.2*run.x)),dyed);
          vec3 c=mix(ground,inks[5],bite);
          c=mix(vec3(.50,.39,.24),c,wash);
          // Far out in the snow only slate and bone are left of it, and the moon on
          // its edge: black would be lost before the black town.
          c=D.w>.5?mix(vec3(.040,.052,.086)*(f==4?1.-.75*dyed:1.)+vec3(.10,.13,.19)*moon,vec3(.30,.36,.48),smoothstep(.08,.4,dot(c,vec3(.4,.4,.2)))*(1.-dyed)):lamplit(c*(1.+.12*up),at);
          c+=vec3(.05,.085,.17)*moon*up*(1.-whoD[who].w)*(.4+bone);
          // Embers need no lamp.
          c+=inks[6]*glows*wash*(.75+.5*lightLevel.x)*(.25+.75*up);
          gl_FragColor=vec4(c,in_*max(wash*.97,up)*D.z*written(at)*mix(seen(at),1.,up));
        `,
          },
        ),
      ),
      own(
        sheet(
          w,
          1,
          samples - 1,
          1,
          /* glsl */ `
          int i=int(st.x*${samples - 1}.+.5),f=int(whoC[who].w+.5);
          float shown=whoB[who].w*${samples - 1}.;
          vec4 a=mark(i,whoD[who].x,f),b=mark(min(i+1,${samples - 1}),whoD[who].x,f),z=mark(max(i-1,0),whoD[who].x,f);
          vec2 d=b.z>0.?b.xy-a.xy:a.xy-z.xy;
          // Up to where the pen is, between two points.
          float over=float(i)-shown;
          if(a.w<.5&&over>0.&&over<1.)a.xy=mix(a.xy,z.xy,over);
          p=stand(a.xy);
          float heavy=a.z>0.?a.z:b.z,far=length(cameraPosition-p);
          etch=a.w;
          // The wheels of the coach out on the hill: 4 a rim, 5 a spoke, in moonlight.
          if(whoD[who].w>.5&&f==4){
            vec3 w1=vec3(${axles[0].map((x) => x.toFixed(2))}),w2=vec3(${axles[1].map((x) => x.toFixed(2))});
            float r1=length(a.xy-w1.xy)/w1.z,r2=length(a.xy-w2.xy)/w2.z;
            if(a.w<.5&&min(min(abs(r1-1.06),abs(r1-.93)),min(abs(r2-1.06),abs(r2-.93)))<.05){etch=4.;heavy=2.;}
            else if(a.w>.5&&a.w<1.5&&min(r1,r2)<1.){etch=5.;heavy*=1.2;}
          }
          if(whoD[who].w>.5)far=${(6.5).toFixed(1)};
          float width=(a.w<.5?.0085:.0058)*whoA[who].w*(whoD[who].w>.5?30.:1.)*heavy*(.9+.2*noise(vec2(float(i)*.11,whoC[who].w))+.35*lightBand(int(mod(float(i)*.05,12.))));
          // Thinner than the screen can show, it is paler instead.
          float least=.00062*(whoD[who].w>.5?30.:far);
          thin_=min(1.,width/least);width=max(width,least);
          vec3 q=stand(a.xy+d);
          p.y+=.006;
          vec3 toward=normalize(cameraPosition-p);
          p+=toward*.01;
          ribbon(p,q+toward*.01,2.*st.y-1.,width);
          on=vec2(a.z>0.?1.:0.,2.*st.y-1.);
          vec2 g=(a.xy-vec2(.2,.6))*vec2(.8,1.);
          lie=vec4(shown-float(i),stand(a.xy).y,a.w>.5?1.:step(over,1.),smoothstep(0.,.25,whoD[who].y*2.3-.1-length(g)));
        `,
          {
            order: 11 + 2 * i,
            code: figureGLSL + pull + vary + 'flat varying float etch;varying float thin_;',
            fragmentCode: ink + 'uniform float wet;flat varying float etch;varying float thin_;',
            material: { transparent: true, depthWrite: false },
            fragment: /* glsl */ `
          if(on.x<.98||lie.z<.98||(lie.y<-.001&&whoD[who].w<.5))discard;
          int kind=int(etch+.5);
          float fresh=kind>0?0.:wet*exp(-max(lie.x,0.)*.05)*step(whoC[who].y,.1),edge=1.-abs(on.y);
          float up=smoothstep(.1,.9,whoC[who].y);
          // Risen, the contour takes the lamp like a cut edge.
          vec3 c=kind==0?mix(inks[0],inks[3]*vec3(.34,.27,.20),up*smoothstep(.35,.8,noise(vec2(lie.x*.035,3.))))*mix(1.,.5,fresh)+.18*fresh*smoothstep(.55,.9,edge):kind==1?inks[0]:kind==2?inks[3]*.86:inks[1]*.8;
          gl_FragColor=vec4(whoD[who].w>.5?(kind==2?vec3(.28,.34,.46):kind==4?vec3(.24,.30,.41):kind==5?vec3(.15,.19,.27):vec3(.010,.014,.026)):lamplit(c,at),smoothstep(0.,.5,edge)*thin_*(kind>0?lie.w:1.)*whoD[who].z*.96*outside(at)*written(at)*mix(seen(at),1.,up));
        `,
          },
        ),
      ),
    ]);
  }
  return cards;
}

// What they leave on the paper: hoofprints, rings on the water and drops.
function stamps(w) {
  sheet(
    w,
    prints,
    1,
    1,
    /* glsl */ `
    vec4 s=prints[idx];
    // x, z, age, and what it is: a whole number, and the way it points.
    float kind=floor(s.w),way=fract(s.w)*tau;
    st=st*2.-1.;
    // A blot spreads from the point where the ink left the nib.
    float size=kind<.5?.15:kind<1.5?.2+1.25*(1.-exp(-1.3*s.z)):(.07+.12*fract(id*.618))*sqrt(1.-exp(-5.*s.z));
    p=vec3(s.x,.002,s.y-aside)+vec3(turn(way)*st,0.).xzy*size;
    lie=vec3(kind,s.z,id);
    if(s.z<0.)p=vec3(0.,-99.,0.);
  `,
    {
      order: 1,
      code: 'uniform float aside;uniform vec4 prints[' + prints + '];varying vec3 lie;',
      fragmentCode: inkGLSL + 'varying vec3 lie;',
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
    float r=length(st),px=fwidth(r),a=0.;
    if(lie.x<.5)a=smoothstep(px,-px,abs(length(st*vec2(1.,.86))-.62)-.2)*(1.-smoothstep(-.3,-.5,st.y)*step(abs(st.x),.5))*exp(-.13*lie.y)*.75;
    else if(lie.x<1.5){float n=.06*(noise(vec2(atan(st.y,st.x)*3.,lie.z))-.5);a=(smoothstep(.035+px,.0,abs(r-.9+n))+.6*smoothstep(.03+px,0.,abs(r-.62+n)))*exp(-1.1*lie.y);}
    else a=smoothstep(px,-px,r-.7+.12*sin(2.*atan(st.y,st.x)+lie.z)+.08*sin(3.*atan(st.y,st.x)+lie.z*3.))*exp(-.2*lie.y)*.9;
    gl_FragColor=vec4(lamplit(inks[0],at),a*written(at));
  `,
    },
  );
}

// Water for the ship and the whale: a few lines, drawn where it is needed.
function waves(w) {
  sheet(
    w,
    7,
    160,
    1,
    /* glsl */ `
    float row=id-3.,x=(st.x-.5)*2.;
    #define SWELL(x) (.09*sin(3.1*(x)*3.+2.6*clock+row*1.9)+.05*sin(5.3*(x)*3.-1.7*clock+row))
    float wide=3.3*(1.-.07*abs(row));
    p=vec3(sea.x+x*wide+.3*sin(row*2.3),.17+SWELL(x),sea.y+row*.33-aside);
    vec3 q=p+vec3(wide*.01,SWELL(x+.01)-SWELL(x),0.);
    float gaps=smoothstep(-.35,-.1,sin(x*9.+row*2.7+.5*clock));
    // Each line is a stroke, run out from one end, a little after its neighbor,
    // and taken back the same way.
    float reach=sea.w*1.6-.6*fract(row*.37+.5);
    alpha=gaps*smoothstep(1.,.6,abs(x));
    lie=(x+1.)*.5-reach;
    ribbon(p,q,2.*st.y-1.,.022);
    if(sea.w<=0.)p=vec3(0.,-99.,0.);
  `,
    {
      order: 24,
      code: pull + 'uniform vec4 sea;uniform float aside;varying float lie;',
      fragmentCode: inkGLSL + 'varying float lie;',
      material: { transparent: true, depthWrite: false },
      fragment:
        'if(lie>0.)discard;gl_FragColor=vec4(lamplit(mix(inks[0],inks[2],.45),at),alpha*(1.-sq(2.*st.y-1.)));',
    },
  );
}

// How long it takes: the flower, the figure, the color, and what comes next.
// Before the flower the pens are carried to it.
const carried = 1.35,
  flowered = 4.9,
  drawn = 9.6,
  risen = 10.8;
// So that no hoof goes through the paper.
const rises = { horse: 0.02, crane: 0.26 };
const leaves = { horse: 13.5, whale: 14.1, crane: 14.1, ship: 14.4 };
const paces = { horse: 0.21, whale: 0.13, crane: 0.17, ship: 0.13, coach: 0.19 };
// Outside the window they come in from behind its frame: the half of the pane on
// either side, and how far a figure reaches before its middle.
const jambs = { 1: 0.41, '-1': 0.33 };
const reaches = { horse: 0.07, whale: 0.1, crane: 0.08, ship: 0.1, coach: 0.2 };
// How a pair of feet or axles so far apart stands on the hill.
const footing = (p, half, way) => {
  const a = hill(p.x - half),
    b = hill(p.x + half);
  return { ...p, y: (a + b) / 2, tilt: Math.atan(((b - a) / (2 * half)) * way) };
};
const speeds = { horse: 5.2, whale: 2.5, crane: 2.3, ship: 2.1 };
const heart = [0, 0.15]; // Where the pens gather, the middle of the sheet
// Seconds after the moment: the great rose is drawn, begins to burn away where
// it began, is gone; and the pens are back at the page.
const swept = 3.4,
  burns = 3.6,
  burnt = 5.2,
  back = 4.1;

class Drawings {
  constructor(w, still, moves) {
    Object.assign(this, { w, still });
    // Scene units (figures are about a unit high at the withers) a stride or a
    // beat carries a figure of size 1: legs and tails step by distance.
    this.stride = moves.horse.length;
    this.beat = 2.3 * moves.whale.length;
    this.pace = still ? 0.7 : 1;
    this.count = 0;
    this.found = [0, 0, 0, 0];
    this.side = w.rng() < 0.5 ? 1 : -1;
    // The horse comes first, then the others in an order of their own.
    const others = ['whale', 'crane', 'ship'];
    for (let i = 2; i > 0; i--) {
      const j = Math.floor(w.rng() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    this.order = ['horse', others[0], others[1], 'horse', others[2]];
    this.heard = new Float32Array(12);
    this.stamps = Array.from({ length: prints }, () => [0, 0, -1, 0]);
    this.next = 0;
    this.items = [];
    // Whoever has left the paper lives outside the window from then on.
    this.away = [];
    this.show = 0;
    this.accents = 0;
    // How low, how far to the side, how near to the window.
    this.camera = [this.still ? 0.6 : 0, 0, 0];
    this.before = [...this.camera];
    this.speed = [0, 0, 0];
    this.ratio = [3, 2];
    this.turned = 0;
    this.swing = 1;
    // How far everything is wound into the middle, how long the great rose
    // has stood, and the rose itself, with up to three rings.
    this.charge = this.hole = this.strain = 0;
    this.since = Infinity;
    this.strands = [0, 0, 0];
    this.struck = null;
    // Its one line; when a passage returns each pen carries more nibs.
    this.rings = [0, 1, 2].map((i) => ({
      shape: [...wound([3, 2]), 0.6, 1.9],
      at: heart,
      size: [3.6, 3.43, 3.26][i],
      great: true,
    }));
    this.spun = 0;
    this.layers = 1;
    this.begin(1.9);
    // Where the pens really are: they are carried from one task to the next.
    this.goals = [0, 1, 2].map(() => new T.Vector3());
    this.haste = [0, 0, 0];
    this.owing = [0, 1, 2].map(() => new T.Vector3());
    this.read_ = null;
    this.veiled = 0;
    this.ring = 0;
    this.trail = { count: 0, there: 0, down: false };
    this.roses = 0;
    this.calm = 0;
    w.letterBox = new T.Vector4();
  }
  // Seconds until whatever is up and about has left the sheet.
  about() {
    let most = 0;
    for (const { name, age } of this.items)
      if (age > drawn && name !== 'coach') most = Math.max(most, (leaves[name] - 0.4 - age) / this.pace);
    return Math.max(0, most);
  }
  get idle() {
    return this.items.length > 0 && this.items.at(-1).age > 11 && this.items.at(-1).name !== 'coach';
  }
  begin(age = 0, name = this.order[this.count % this.order.length]) {
    const { w } = this;
    const ratio = this.count ? interval(this.heard) : intervals[Math.floor(w.rng() * intervals.length)];
    const weave = w.sample(1);
    const s = this.side;
    this.side = -s;
    this.count++;
    const flower = (x, z, size, [a, b] = ratio) => ({
      shape: [
        ...wound([a, b]),
        clamp(0.62 + 0.13 * weave[1] + 0.12 * (w.rng() - 0.5), 0.42, 0.85),
        (w.rng() < 0.5 ? -1 : 1) * (1.4 + w.rng()),
      ],
      at: [x, z],
      size,
    });
    const item = { name, age, s, x: 2.85 * s, z: 1.55, scale: 1.95, seen: age, prints: 0, under: false };
    if (name === 'coach') {
      Object.assign(item, { x: 1.9 * s, z: 1.7, scale: 1.75 });
      // A wheel always follows the same track, and so has spokes.
      item.flowers = axles.map(([x, y, r], i) => {
        const wheel = flower(item.x - s * x * 1.75, 1.7 - y * 1.75, r * 1.75, i ? [2, 5] : [3, 5]);
        wheel.shape[0] = i ? 2 : 3;
        wheel.shape[1] = 5;
        wheel.shape[2] = 0.75;
        wheel.shape[3] = 0.12;
        return wheel;
      });
    } else item.flowers = [flower(-3.05 * s, 0.15, 2.35)];
    // The pens are carried over to it before the time of its flower goes on.
    item.waits = age < carried && this.count > 1;
    this.items.push(item);
  }
  // How much of the paper belongs to the moment, 0 to 1.
  get veil() {
    return this.veiled;
  }
  // Before a big moment the pens leave their page, meet in the middle of the
  // sheet and wind a spiral of the three inks there, ever tighter, while the lamp
  // goes down. On the moment it takes fire, and out of its middle they swing a
  // great rose: the same interval for the same passage, with more nibs each time
  // it returns.
  brace(dt) {
    const f = this.w.foresight,
      coach = this.items.at(-1).name === 'coach';
    this.struck ??= f.struck;
    this.since += dt;
    if (f.struck !== this.struck) {
      this.struck = f.struck;
      if (this.charge > 0.2 && !coach) {
        const [a, b] = intervals[f.pick('harmonograph', intervals.length)];
        this.layers = Math.min(3, 1 + f.times + +(f.landedGrand || f.times > 0));
        for (const { shape } of this.rings) {
          [shape[0], shape[1]] = wound([a, b]);
          shape[3] = this.ring % 2 > 1 ? 1.9 : -1.5;
        }
        this.spun = this.ring;
        this.since = 0;
        this.hole = this.pool;
        this.charge = this.strain = 0;
      }
      // Too weak for a rose: the pens go back to their page.
    }
    const soon = !coach && f.until < horizon ? smooth(horizon, 0.7, f.until) * Math.min(1, f.force) : 0;
    this.charge += clamp(soon - this.charge, -0.8 * dt, 0.55 * dt);
    // The pens never rest: they are drawn on, ever faster, up to the hit.
    const push = soon > 0 ? clamp((2 - f.until) / 1.95) ** 1.6 * Math.min(1, f.force) : 0;
    const veil = this.since < burnt ? smooth(burnt, back, this.since) : this.charge;
    this.veiled += clamp(veil - this.veiled, -2 * dt, 2.5 * dt);
    this.ring += dt * (1.4 + 4.6 * this.charge + 2 * this.strain);
    this.strain +=
      (push * (f.calm ? 0.3 : 1) - this.strain) * Math.min(1, dt * (push > this.strain ? 14 : 6));
    // The colors that the notes conduct into the picture would turn a burning
    // line from red to pink in a frame or two: they stay round it, not in it.
    const calm = this.since < burnt + 0.7 ? smooth(burnt + 0.7, burnt, this.since) : smooth(0.3, 0.8, this.charge);
    this.calm += clamp(calm - this.calm, -2 * dt, 2 * dt);
    this.w.letterBox.set(0.5, 0.52, 0.8 * this.calm, this.calm);
    // The spiral: it sinks into the vellum if nothing comes of it.
    const { trail } = this;
    if (this.since < 2.2) trail.there = 1;
    else if (this.charge < 0.3) trail.there = Math.max(0, trail.there - 0.7 * dt);
    if (trail.there <= 0 || (this.since > 2.2 && this.since < 3)) trail.count = 0;
  }
  // How far the lamplight still reaches from the spiral.
  get pool() {
    return mix(8, 1.5, this.charge) * (1 - 0.45 * this.strain);
  }
  // Whether the pens belong to the moment, 0 to 1.
  get called() {
    return this.since < burnt ? 1 - smooth(swept, back, this.since) : smooth(0.2, 0.5, this.charge);
  }
  // How much of the great rose is drawn. The first swing is the widest.
  get sweeping() {
    const t = clamp(this.since / swept);
    return t < 1 ? 0.92 * t + 0.08 * Math.sin(0.5 * Math.PI * t) : 1;
  }
  moment(bloom) {
    const { since, rings } = this;
    if (since >= burnt) return;
    const gone = smooth(burns, burnt, since);
    for (let i = 0; i < this.layers; i++)
      bloom(rings[i], this.strands.fill(this.sweeping), 1, 0, this.spun, 0, 0.15 - 0.2 * i, 1 + 0.999 * gone);
  }
  // Where the nibs have been since they were put down for the spiral.
  wind(tips) {
    const { trail, charge } = this,
      { coil, coiled } = this.w.uniforms;
    if (charge > 0.5 && this.since > burnt) {
      const data = coiled.value.image.data,
        n = trail.count;
      let way = 0;
      if (n) for (let j = 0; j < 3; j++) {
        const o = 4 * (j * trails + n - 1);
        way = Math.max(way, Math.hypot(tips[j].x - data[o], tips[j].z - data[o + 1]));
      }
      if (n < trails && (!n || way > 0.045)) {
        for (let j = 0; j < 3; j++) {
          const o = 4 * (j * trails + n);
          data[o] = tips[j].x;
          data[o + 1] = tips[j].z;
          data[o + 2] = n ? data[o - 2] + Math.hypot(tips[j].x - data[o - 4], tips[j].z - data[o - 3]) : 0;
        }
        trail.count++;
        coiled.value.needsUpdate = true;
      }
      trail.there = 1;
    }
    // It smoulders from the middle out before it burns.
    const lit = this.since < 2.2 ? mix(1, 2, smooth(0, 0.35, this.since)) : 0.9 * this.strain;
    coil.value.set(trail.count, lit, this.since < 2.2 ? smooth(0.25, 2.1, this.since) : 0, trail.there);
  }
  // No pen is ever put down somewhere else: when its task changes it is carried
  // there, lifted, and what is still owing of the way gets less and less.
  carry(tips) {
    const { goals, owing } = this,
      item = this.items.at(-1),
      // Across the table to a new page they go no faster than an arm swings.
      far = item.age < carried,
      now = this.w.time,
      dt = this.read_ === null ? 0 : clamp(now - this.read_, 0, 0.1);
    for (let j = 0; j < 3; j++) {
      const goal = goals[j],
        gap = owing[j],
        tip = tips[j];
      if (this.read_ !== null && dt > 0) {
        const step = tip.distanceTo(goal);
        // More than a pen does in this time (the rounds of a flower are 25 a second).
        if (step > 0.12 + (this.since < swept ? 60 : 36) * dt) gap.add(goal).sub(tip);
      }
      goal.copy(tip);
      const left = gap.length(),
        next = Math.max(0, left - dt * (this.haste[j] = far ? Math.min(6.5, 3 * left + 0.6, this.haste[j] + 16 * dt) : Math.min(15, 4.8 * left + 0.6, this.haste[j] + 60 * dt)));
      if (!next) this.haste[j] = 0;
      gap.multiplyScalar(left > 0 ? next / left : 0);
      tip.add(gap);
      tip.y = Math.max(0, tip.y) + 0.55 * smooth(0, 1.2, next);
    }
    this.read_ = now;
    if (Math.max(...owing.map((gap) => gap.length())) < 0.5) item.waits = false;
  }
  // The pens leave the page for the moment, and come back to it.
  gather(tips) {
    const k = this.called,
      c = this.charge,
      spot = [0, 0];
    if (k <= 0) return;
    const lifted = 0.5 * Math.sin(Math.PI * k);
    for (let j = 0; j < 3; j++) {
      let x, z;
      if (this.since < burnt) {
        petal(this.rings[0], j, this.sweeping, spot, this.spun);
        [x, z] = spot;
      } else {
        // No closer than a held bundle: the barrels may touch, not merge.
        const a = this.ring + (TAU * j) / 3,
          r = 0.17 + 2.5 * (1 - smooth(0.2, 0.96, c));
        x = heart[0] + r * Math.cos(a);
        z = heart[1] + 0.86 * r * Math.sin(a);
      }
      tips[j].set(mix(tips[j].x, x, k), mix(tips[j].y, 0, k) + lifted, mix(tips[j].z, z, k));
    }
  }
  stamp(x, z, kind, way = 0) {
    this.stamps[this.next++ % prints] = [x, z, 0, kind + ((way / TAU + 2) % 1) * 0.999];
  }
  step(dt, omen) {
    const { w, items } = this,
      { values, response } = w.meter;
    dt *= this.pace;
    this.brace(dt);
    // In a silence the pens stop, and while they are away at the rose the page
    // waits as it is: a horse half drawn is taken up again where they left it.
    const drawing = (1 - 0.92 * w.foresight.pause[1]) * smooth(0.5, 0, this.called);
    for (let i = 0; i < 12; i++) this.heard[i] += (values[i] - this.heard[i]) * -Math.expm1(-dt * 0.9);
    const peak = response.accents !== this.accents;
    this.accents = response.accents;
    for (const item of items) {
      item.seen = item.age;
      // The music sets the pace of the pen.
      // Nothing gets up while the lamp is down. What is up goes on, into the dark.
      const holds = this.wait || this.charge > 0.02 || this.since < burnt - 0.3;
      if (holds && item.age >= drawn - 0.1 && item.age < drawn) continue;
      if (item.waits && item.age >= 0.9) continue;
      item.age += dt * (item.age < drawn ? drawing * (1.2 + 0.35 * response.mass[3]) : 1);
    }
    for (const s of this.stamps) if (s[2] >= 0) s[2] += dt;
    const last = items.at(-1);
    const long = last.name === 'coach' ? 19.8 : 11.4;
    if (this.called > 0.3) {
      // The pens are not free.
    } else if (omen >= 0 && omen < 1 && last.name !== 'coach') this.begin(0, 'coach');
    else if (last.age > long || (peak && last.name !== 'coach' && last.age > long - 0.3)) this.begin(0.9);
    while (items.length > 3 || (items[0].age > 21.5 && items.length > 1)) items.shift();
    // On the beat the nib, where it rests on the paper, lets a blot go.
    if (w.air.justBeat && last.age < drawn && response.mass[0] > 0.5 && this.tip && this.tip.y < 0.12) {
      const a = TAU * w.rng();
      this.stamp(this.tip.x, this.tip.z, 2, a);
    }
    for (const item of items) this.trace(item);
    // Low for the show, high above the paper while the pen is at work.
    const show = items.some(({ age, name }) => age > drawn + 0.1 && age < (name === 'coach' ? 20.8 : 15.2));
    // Whoever is outside stays on the way until the window is out of sight.
    const watched = show || (!this.still && Math.max(this.before[0], this.camera[0]) > 0.05);
    this.show = watched ? this.show + dt : 0;
    for (const item of items)
      if (!item.gone && item.age > (item.name === 'coach' ? 16.6 : leaves[item.name])) {
        item.gone = true;
        this.away.unshift({ name: item.name, s: item.s, x: -jambs[item.s] - reaches[item.name] });
        this.away.length = Math.min(this.away.length, 3);
      }
    for (const [i, one] of this.away.entries()) {
      // Each time we look up, the others come by again.
      if (!watched) Object.assign(one, { x: -0.3 + 0.27 * i });
      else one.x += dt * paces[one.name];
    }
    for (let i = 0; i < 3; i++) this.before[i] = this.camera[i];
    const lead = items.find(({ age, name }) =>
      name === 'coach' ? age > 11.9 && age < 16.3 : age > drawn && age < 13.6,
    );
    let side = 0;
    if (show && lead) {
      const x =
        lead.name === 'coach'
          ? lead.x - lead.s * (2 + this.rolled(lead.age))
          : this.pose(lead, lead.age, 0).x;
      side = clamp(0.62 * x - 0.5 * lead.s, -2.9, 2.9);
    }
    // The coach is worth a look after it.
    const near = items.some(({ age, name }) => name === 'coach' && age > 16.6 && age < 20.5);
    // With reduced motion the camera stays where it can see both.
    // Everything that winds up is seen from above.
    const above = this.charge > 0.12 || this.since < burnt - 0.6;
    const goal = this.still ? [0.6, 0, 0] : above ? [0, 0, 0] : [show ? 1 : 0, side, near ? 1 : 0],
      pull = [3.4, 7, 3],
      drag = [3.7, 5.2, 3.4];
    for (let i = 0; i < 3; i++) {
      this.speed[i] += dt * (pull[i] * (goal[i] - this.camera[i]) - drag[i] * this.speed[i]);
      this.camera[i] += dt * this.speed[i];
    }
  }
  low(k) {
    return clamp(mix(this.before[0], this.camera[0], k), 0, 1.05);
  }
  pan(k) {
    return mix(this.before[1], this.camera[1], k);
  }
  near(k) {
    return mix(this.before[2], this.camera[2], k);
  }
  // Hoofprints behind the horse, rings where the whale breaks the surface.
  trace(item) {
    const q = item.age - risen;
    if (q < 0) return;
    const { name, s } = item;
    if (name === 'horse' || name === 'coach') {
      const pose = this.pose(item, item.age, 0);
      const n = Math.floor(pose.phase * 4);
      if (n !== item.prints && pose.y < 0.1 && Math.abs(pose.x) < 6.8) {
        item.prints = n;
        const reach = [0.35, -0.5, 0.6, -0.3][((n % 4) + 4) % 4];
        const x = pose.x - s * reach * pose.scale - (name === 'coach' ? 3.9 * s : 0);
        if (Math.abs(x) < 6.7) this.stamp(x, pose.z + (n % 2 ? 0.07 : -0.07), 0, (s * Math.PI) / 2);
      }
    } else if (name === 'whale') {
      const under = this.pose(item, item.age, 0).y < -0.5;
      if (under !== item.under) {
        item.under = under;
        const { x } = this.pose(item, item.age, 0);
        for (let i = 0; i < 9; i++) {
          const a = TAU * this.w.rng(),
            r = 0.5 + 1.3 * this.w.rng();
          this.stamp(x + r * Math.cos(a), 1.6 + 0.6 * r * Math.sin(a), 2, a);
        }
        this.stamp(x, 1.6, 1);
        this.stamp(x + 0.4 * s, 1.75, 1);
      }
    }
  }
  // Where a figure is, copy by copy.
  pose(item, age, copy) {
    const { name, s, scale } = item;
    const q = Math.max(0, age - risen),
      up = smooth(drawn + 0.15, risen + 0.1, age);
    const out = { x: item.x, y: 0.01, z: item.z, up, scale, phase: 0.125, tilt: 0, light: 1 };
    out.y += up * (rises[name] ?? 0) * scale;
    const start = q * q * (q < 0.6 ? 0.8 : 0) + (q >= 0.6 ? 0.96 * (q - 0.3) : 0);
    if (name === 'horse') {
      const way = speeds.horse * start;
      out.x -= s * way;
      out.z += 0.5 * smooth(0, 7, way);
      out.phase += way / (this.stride * scale);
      // Over the edge of the paper in one leap.
      const far = -s * out.x;
      // It sinks to gather itself, leaps, and gives at the knees where it lands.
      const give = (at) => Math.max(0, 1 - ((far - at) / 0.55) ** 2);
      out.y += 1.1 * Math.max(0, 1 - ((far - 6.1) / 1.9) ** 2) - 0.1 * (give(3.8) + give(8.3));
      out.tilt = 0.3 * clamp((6.1 - far) / 1.9, -1, 1) * smooth(4.2, 4.6, far);
      out.light = far > 11 ? 0 : 1;
    } else if (name === 'whale') {
      const way = speeds.whale * start;
      out.x -= s * way;
      const t = q / 1.75;
      out.y += up * (1.65 * Math.sin(Math.PI * t + 0.35) - 0.56) * smooth(0, 0.5, q);
      out.tilt = 0.6 * Math.cos(Math.PI * t + 0.35) * smooth(0, 0.6, q);
      out.phase += way / (this.beat * scale);
      out.light = q > 5.6 ? 0 : 1;
    } else if (name === 'crane') {
      const lag = 0.95 * copy,
        t = Math.max(0, start - lag);
      out.x -= s * (speeds.crane * t - (copy % 2 ? 0.5 : -0.2) * smooth(0, 1.5, t) * copy);
      out.y += 0.55 * t + 0.16 * t * t;
      out.z += (copy % 2 ? -1.1 : 0.7) * smooth(0, 1.6, t) * Math.min(1, copy);
      out.scale *= 1 - 0.1 * copy;
      out.phase += 1.5 * Math.max(0, age - drawn - 0.4) + 0.13 * copy;
      out.tilt = 0.24 * smooth(0, 0.8, t);
      out.light = copy && t <= 0 ? 0 : q > 6 ? 0 : 1;
    } else if (name === 'ship') {
      out.x -= s * speeds.ship * start;
      out.phase += 0.42 * Math.max(0, age - drawn);
      out.y += 0.07 * up * Math.sin(2.4 * age);
      out.light = Math.abs(out.x) > 10 ? 0 : 1;
    }
    return out;
  }
  read(k) {
    const { w, items } = this,
      u = w.uniforms;
    let actor = 0,
      rose = 0;
    const veil = this.veil,
      paged = 1 - smooth(0, 0.35, this.called);
    const put = (figure, p, shown, wash, s) => {
      if (actor >= actors || p.light <= 0 || shown <= 0) return;
      const a = 0.5 * Math.PI * p.up,
        c = Math.cos(p.tilt),
        d = Math.sin(p.tilt);
      const up = [0, Math.sin(a), -Math.cos(a)];
      // It looks the way it goes, and the card can lean in its own plane.
      const r = [-s * c, d * up[1], d * up[2]],
        v = [s * d, c * up[1], c * up[2]];
      u.whoA.value[actor].set(p.x, p.y, p.z, p.scale);
      const f = names.indexOf(figure);
      u.whoB.value[actor].set(...r, this.follow(f, shown, this.found)[3] / (samples - 1));
      u.whoC.value[actor].set(...v, f);
      // What moves fast is drawn picture by picture, as in a film.
      const phase =
        figure === 'horse' || figure === 'crane' ? Math.round(p.phase * frames) / frames : p.phase;
      u.whoD.value[actor].set(phase, wash, p.light, p.far ? 1 : 0);
      actor++;
    };
    const bloom = (f, strands, light, stand = 0, spin = 0, y = 0, bold = 0, gilt = 0) => {
      if (rose >= wheels || light <= 0) return;
      u.roseA.value[rose].set(...f.shape);
      u.roseB.value[rose].set(f.at[0], y, f.at[1], f.size);
      u.roseC.value[rose].set(...strands, stand);
      u.roseD.value[rose].set(spin, light, bold, gilt);
      rose++;
    };
    this.moment(bloom);
    const tips = u.nibs.value,
      thread = u.thread.value,
      spot = [0, 0, 0, 0];
    let sea = 0,
      seaX = 0,
      wet = 0,
      strung = false;
    u.slack.value = 0;
    if (this.low(k) > 0.05)
      this.away.forEach(({ name, s, x }, i) => {
        const t = this.show;
        const p = {
          up: 1,
          z: 0,
          tilt: 0,
          light: 1,
          far: true,
          scale: 0.056 - 0.006 * i,
          phase: 1.7 * t + 0.3 * i,
        };
        p.x = s * x;
        if (name === 'whale')
          Object.assign(p, { y: -0.03 + 0.012 * Math.sin(t + i), phase: 0.5 * t, scale: 0.075 });
        else if (name === 'crane') Object.assign(p, { y: -0.05 + 0.1 * (x + 0.4), phase: 1.4 * t });
        else if (name === 'ship')
          Object.assign(p, { y: -0.075 + 0.006 * Math.sin(1.4 * t), phase: 0.4 * t, scale: 0.068 });
        else {
          // Legs and wheels go by the way they have made.
          p.phase = x / (this.stride * p.scale) + 0.3 * i;
          if (name === 'coach') {
            put('horse', footing({ ...p, x: p.x + s * 0.13 }, 0.45 * p.scale, s), 1, 1, -s);
            p.phase = x / (TAU * axles[0][2] * p.scale);
          }
          Object.assign(p, footing(p, 0.5 * p.scale, s));
        }
        put(name, p, 1, 1, -s);
      });
    // The newest first: it always has its flower and its pen.
    for (let n = items.length - 1; n >= 0; n--) {
      const item = items[n],
        age = mix(item.seen, item.age, k),
        { s, name } = item,
        newest = n === items.length - 1;
      const f = this.progress(age);
      const colorIn = smooth(drawn - 0.5, risen + 0.3, age);
      if (name === 'coach') {
        this.ride(item, age, f, colorIn, put, bloom, newest);
        continue;
      }
      const line = clamp((age - flowered - 0.75) / (drawn - flowered - 0.85));
      const pen = line * line * (3 - 2 * line) * 0.3 + 0.7 * line;
      const left = age < flowered ? [f, f, f] : [0, 1, 2].map((j) => clamp(3 * (1 - pen) - j));
      bloom(item.flowers[0], left, pen < 1 ? 1 : 0);
      const many = name === 'crane' ? 3 : 1;
      for (let c = many - 1; c >= 0; c--) {
        const p = this.pose(item, age, c);
        put(name, p, c ? 1 : pen, colorIn, s);
        if (!c && (name === 'ship' || name === 'whale') && age > drawn && sea === 0) {
          sea = smooth(drawn, risen, age) * smooth(name === 'ship' ? 17.6 : 16.5, 15.5, age);
          seaX = p.x;
        }
      }
      if (!newest) continue;
      this.ratio = item.flowers[0].shape;
      this.turned = age * 0.3;
      this.swing = 1 - 0.75 * smooth(drawn, drawn + 1.5, age);
      if (age < flowered + 0.05)
        for (let j = 0; j < 3; j++) {
          petal(item.flowers[0], j, Math.min(1, f), spot);
          tips[j].set(spot[0], 0.7 * smooth(carried, carried - 0.35, age), spot[1]);
        }
      else {
        // One pen of the three goes on alone.
        const go = smooth(flowered, flowered + 0.75, age);
        this.point(item, name, pen, spot);
        const lift = 0.45 * spot[2];
        const rest = smooth(drawn, drawn + 1.5, age);
        const x = mix(spot[0], -4.6 * s, rest),
          z = mix(spot[1], -3, rest);
        for (let j = 0; j < 3; j++) {
          petal(item.flowers[0], j, 1, spot);
          // The other two wait above it.
          const wait = j ? go * (1 - rest) : 0;
          tips[j].set(
            mix(spot[0], x + 0.16 * (j - 1) * rest + (j === 1 ? 0.34 : -0.34) * wait, go),
            0.8 * Math.sin(Math.PI * go) + 0.7 * rest + 0.5 * wait + lift * (1 - wait),
            mix(spot[1], z, go) - 0.3 * wait,
          );
        }
        if (pen > 0 && pen < 1) {
          const j = Math.min(2, Math.floor(3 * (1 - pen)));
          petal(item.flowers[0], j, left[j], spot);
          thread[0].set(spot[0], 0.02, spot[1]);
          thread[2].copy(tips[0]);
          thread[1].addVectors(thread[0], thread[2]).multiplyScalar(0.5);
          thread[1].y = 0.75 + 0.12 * Math.sin(3 * age);
          strung = true;
          u.slack.value = smooth(0, 0.02, pen) * smooth(1, 0.98, pen);
        }
      }
      wet = 1;
      this.tip = tips[0];
    }
    this.gather(tips);
    this.carry(tips);
    this.pens.keep(tips, this.w.time, wet > 0 && veil <= 0, this.w.foresight.calm, this.called);
    this.wind(tips);
    // The thread hangs from the pen itself, wherever that has got to, and is
    // drawn up into its nib.
    if (strung) {
      thread[1].x += 0.5 * (tips[0].x - thread[2].x);
      thread[1].z += 0.5 * (tips[0].z - thread[2].z);
      thread[2].copy(tips[0]);
    }
    // Called away they drop the line.
    if (strung) u.slack.value *= paged;
    for (; actor < actors; actor++) u.whoD.value[actor].z = 0;
    this.roses = rose;
    for (; rose < wheels; rose++) u.roseD.value[rose].y = 0;
    u.sea.value.set(seaX, 1.6, 0, sea);
    u.wet.value = wet;
    // Night closes over the sheet, down to a last pool of lamplight round the
    // knot. On the moment that goes out too, and day returns after the rose.
    const dusk = smooth(0, 0.3, this.charge),
      after = this.since < burnt + 0.7 ? smooth(burnt + 0.7, burns + 0.9, this.since) : 0;
    const shut = mix(this.hole, -1.2, smooth(0, 0.5, this.since));
    // What light there is comes from the burning line.
    u.fire.value.set(
      ...heart,
      after > 0 ? Math.sqrt(this.sweeping) * (1 - smooth(burns, burnt, this.since)) : 0.12 * this.strain,
      mix(1.2, 3.4, after > 0 ? smooth(0, 1.6, this.since) : 0),
    );
    u.cooled.value = clamp(this.since - swept, 0, 9);
    u.night.value.set(mix(this.pool, shut, after * (1 - dusk)), Math.max(dusk, after));
    this.stamps.forEach((stamp, i) => u.prints.value[i].set(...stamp));
  }
  // How much of its flower the pens have drawn.
  progress(age) {
    const t = clamp((age - carried) / (flowered - carried));
    return smooth(0, 1, t) * 0.35 + 0.65 * t;
  }
  follow(f, shown, out) {
    return along(this.errands[f], this.w.uniforms.book.value.image.data, f * frames + 2, shown, out);
  }
  // The point of a drawing on the paper that the pen has reached, and its height.
  point(item, name, shown, out) {
    const [x, y, up] = this.follow(names.indexOf(name), shown, this.found);
    out[0] = item.x - item.s * x * item.scale;
    out[1] = item.z - y * item.scale;
    out[2] = up;
    return out;
  }
  rolled(age) {
    const go = Math.max(0, age - 12.9);
    return go < 1 ? 1.5 * go * go : 3 * (go - 0.5);
  }
  // Two flowers become the wheels of a coach, and a horse is put to it.
  ride(item, age, f, colorIn, put, bloom, newest) {
    const { s, scale } = item,
      u = this.w.uniforms;
    const first = clamp((age - flowered - 0.5) / 3.9),
      second = clamp((age - 9.4) / 2.5);
    const up = smooth(11.9, 12.9, age),
      way = this.rolled(age);
    const x = item.x - s * way,
      wash = smooth(10.6, 12.6, age);
    const y = 0.01 + 0.03 * up * Math.abs(Math.sin(4 * way));
    const light = Math.abs(x) > 13 ? 0 : 1;
    const coach = { x, y, z: item.z, up, scale, phase: 0.125 + way / (TAU * axles[0][2] * scale), tilt: 0, light };
    const horse = {
      ...coach,
      y: y + 0.02 * 1.6 * up,
      x: x - s * 4.05,
      scale: 1.6,
      phase: 0.125 + way / (this.stride * 1.6),
      tilt: 0,
    };
    // The far side of the harness lies behind the horse.
    const a = 0.5 * Math.PI * up;
    axles.forEach(([ax, ay, r], i) => {
      const w = item.flowers[i];
      w.at[0] = x - s * ax * scale;
      w.at[1] = item.z - ay * scale * Math.cos(a) + 0.02;
      bloom(
        w,
        this.strands.fill(clamp(2 * f - i)),
        light,
        up,
        (s * way) / (r * scale),
        0.012 + ay * scale * Math.sin(a),
      );
    });
    put('coach', coach, first, wash, s);
    put('horse', horse, second, wash, s);
    if (!newest) return;
    this.turned = age * 0.3;
    const tips = u.nibs.value,
      spot = [0, 0, 0, 0];
    for (let j = 0; j < 3; j++) {
      // One wheel after the other, all three pens at each.
      spot[2] = 0;
      if (age < flowered) petal(item.flowers[f < 0.5 ? 0 : 1], j, clamp(2 * f - (f < 0.5 ? 0 : 1)), spot);
      else if (first < 1) this.point(item, 'coach', first, spot);
      else this.point({ ...item, x: item.x - s * 4.05, scale: 1.6 }, 'horse', second, spot);
      const rest = smooth(11.9, 13.4, age);
      const wait = j && age >= flowered ? 1 - rest : 0;
      tips[j].set(
        mix(spot[0], -4.6 * s + 0.16 * (j - 1), rest) + (j === 1 ? 0.34 : -0.34) * wait,
        0.45 * spot[2] * (1 - wait) + 0.5 * wait + 0.7 * rest,
        mix(spot[1], -3, rest) - 0.3 * wait,
      );
    }
    this.tip = tips[0];
    // The reins.
    if (up > 0.6 && light) {
      u.slack.value = smooth(0.6, 1, up);
      u.thread.value[0].set(x - s * 1.17 * scale, y + 0.98 * scale, item.z + 0.03);
      const p = TAU * horse.phase;
      u.thread.value[2].set(horse.x - s * 0.93 * 1.6, y + (1.08 + 0.05 * Math.sin(p)) * 1.6, item.z + 0.03);
      u.thread.value[1].addVectors(u.thread.value[0], u.thread.value[2]).multiplyScalar(0.5);
      u.thread.value[1].y -= 0.3 + 0.1 * Math.sin(p);
    }
  }
}
