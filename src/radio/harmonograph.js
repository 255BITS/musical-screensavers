import * as T from 'three';
import { studio, sheet } from './stage.js';
import { omens } from './dream.js';
import { uniform, color } from '../world.js';
import { clamp, mix, smooth, TAU } from '../random.js';
import { gradual } from '../gradual.js';
import { horizon } from './foresight.js';
import { axles, frames, names, samples, sketchbook } from './harmonograph-figures.js';
import { Pens } from './harmonograph-touch.js';
import { desk, hill, inkGLSL, machine, windowGLSL } from './harmonograph-desk.js';
import { writing } from './harmonograph-words.js';

// Two pendulums push the pens over a sheet of paper and draw the interval that
// sounds: a fifth, three swings against two, is a flower of five petals. Then the
// pen pulls the line out of the flower again and draws a horse with it. The
// horse gets its color, gets up from the paper and gallops away.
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
  // ink, second ink, third ink, coat, coat in the shade, dark, bright
  [0x1b2a6b, 0xc8374a, 0x1f8a8c, 0xe99a7c, 0xa4527c, 0x33265f, 0xd8303c],
  [0x0f3f52, 0xd2552f, 0x7a3f98, 0x7cc4c0, 0x2f7f9c, 0x123c5c, 0xe0483a],
  [0x4a1a4e, 0x1d6fa8, 0xd84a6a, 0xf0b49a, 0xc4617a, 0x4c1f50, 0x1f86a8],
  [0x1c3b34, 0xb83a56, 0x2f62b0, 0xa8cf9e, 0x3f8f7c, 0x1c4640, 0xd2434a],
];
const actors = 7,
  wheels = 3,
  prints = 48;
const cell = [192, 144];

// One of three flowers: a, b, share, drift / place, size / drawn of the three
// strands, how upright / turn, light, 0, 0
const flowerGLSL = /* glsl */ `
  uniform vec4 roseA[${wheels}],roseB[${wheels}],roseC[${wheels}],roseD[${wheels}];
  uniform float aside; // drawn back from a title
  vec2 petal(int f,float k,float u){
    vec4 A=roseA[f];
    float along=(k+u)/3.,t=tau*5.*u;
    float a=A.x*t+A.w*along+roseD[f].x,b=-A.y*t+A.w*along*1.7+roseD[f].x;
    return (1.-.8*along)/(1.+A.z)*(vec2(cos(a),sin(a))+A.z*vec2(cos(b),sin(b)));
  }
  vec3 flower(int f,float k,float u){
    vec2 q=petal(f,k,u)*roseB[f].w;
    float s=roseC[f].w;
    return roseB[f].xyz+vec3(q.x,.004+q.y*sin(s*pi*.5),-q.y*cos(s*pi*.5)-aside);
  }
`;
const petal = (f, k, u, out, spin = 0) => {
  const [a, b, share, drift] = f.shape,
    along = (k + u) / 3,
    t = TAU * 5 * u;
  const p = a * t + drift * along + spin,
    q = -b * t + drift * along * 1.7 + spin,
    size = ((1 - 0.8 * along) / (1 + share)) * f.size;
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
    return vec4(mix(a.xy,b.xy,fract(x)),a.z,a.w);
  }
  // The small ones are outside the window, as far as the hills.
  vec3 stand(vec2 q){
    if(whoD[who].w>.5)return cameraPosition+30.*vec3(whoA[who].xy+whoA[who].w*vec2(whoB[who].x*q.x,q.y),-1.);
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
  const w = studio(models, seed, 'harmonograph', { bloom: 0.04, exposure: 0.98 });
  const u = w.uniforms,
    { rng, design } = w;
  w.palette([0xffb02e, 0x6b3cff, 0xff3f78], [0x22e6cf, 0x3a5cff, 0xff5fae], [0xff6a2a, 0xc62be0, 0xffcf52]);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const paint = colors[Math.floor((4 * (0.35 * design[9] + rng() + 2)) % 4)].map((c) => color(c));
  yield;
  const moves = { horse: w.gaits.stride('trot', 1), whale: w.gaits.beat('Sub-carangiform', 0.64) };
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
    soak: uniform(0),
    night: uniform(new T.Vector2()),
  });
  const omen = omens(w, { rest: 55, first: 34, rise: 1, hold: 16, fall: 1, ready: () => stageHand.idle });
  const stageHand = new Drawings(w, still, moves);
  stageHand.pens = new Pens(models, seed, u.nibs.value);
  w.simulations.push((dt) => stageHand.step(dt, omen.value.y));

  const title = writing(w, stageHand, still);
  desk(w);
  stamps(w);
  flowers(w);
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
  // Red: there is something. Green: what kind of color. Blue: how pale.
  const tones = {
    1: '#ff0000',
    7: '#ff0000',
    3: '#ff5000',
    2: '#ffff00',
    4: '#ffff00',
    5: '#ff00ff',
    6: '#ffffff',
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
  const lines = new T.DataTexture(yield* pages, samples, frames * names.length, T.RGBAFormat, T.FloatType);
  lines.needsUpdate = true;
  const fills = new T.CanvasTexture(pad);
  fills.flipY = false;
  fills.anisotropy = 4;
  return { lines, fills };
}

const pull = /* glsl */ `
  // Ink lies flat on the paper, and turns to the camera once it is up.
  void ribbon(inout vec3 p,vec3 q,float across,float width){
    vec3 view=cameraPosition-p,d=q-p;
    vec3 up=normalize(mix(vec3(0.,1.,0.),normalize(view),smoothstep(.02,.3,p.y)));
    p+=normalize(cross(d+vec3(1e-6,0.,0.),up))*across*width;
  }
`;

function flowers(w) {
  const vary = 'varying vec4 lie;';
  for (const shade of [1, 0])
    sheet(
      w,
      3 * wheels,
      1000,
      1,
      /* glsl */ `
      int f=int(id)/3;float k=mod(id,3.);
      float to=roseC[f][int(k)],v=st.x*to;
      p=flower(f,k,v);
      vec3 q=flower(f,k,v+.0004);
      float thin=max(.017*min(1.,.35+.3*roseB[f].w),.0009*length(cameraPosition-p))*(1.+roseD[f].z);
      float swell=thin*(1.+.55*sin(v*31.*tau+k)+.5*lightBand(int(mod(v*24.+4.*k,12.))));
      ${shade ? 'if(p.y<.02)p.y=-9.;p=thrown(p);q=thrown(q);' : ''}
      ribbon(p,q,2.*st.y-1.,swell${shade ? '*1.6' : ''});
      if(to<=0.||roseD[f].y<=0.)p=vec3(0.,-99.,0.);
      lie=vec4(k+3.*roseD[f].w,(to-v)*5.,roseD[f].y,st.y*2.-1.);
    `,
      {
        order: shade ? 2 : 3,
        code: flowerGLSL + falls + pull + vary,
        fragmentCode: inkGLSL + 'uniform float wet;' + vary,
        material: { transparent: true, depthWrite: false },
        fragment: shade
          ? 'gl_FragColor=vec4(vec3(.08,.05,.09),.3*lie.z*(1.-sq(lie.w))*written(at));'
          : /* glsl */ `
      int k=int(lie.x+.5);
      vec3 c=k<3?inks[k]:k==3?vec3(1.,.66,.16):k==4?vec3(1.,.8,.36):vec3(1.,.46,.24);
      float fresh=wet*exp(-lie.y*7.),edge=1.-abs(lie.w);
      c=mix(c,c*.55,fresh);
      c+=.4*fresh*smoothstep(.55,.9,edge);
      gl_FragColor=vec4(lamplit(c,at),lie.z*.93*smoothstep(0.,.45,edge)*written(at));
    `,
      },
    );
  // The line on its way from the flower to the pen.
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
    ribbon(p,q,2.*st.y-1.,id<.5?.045:.02);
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
    const ink = inkGLSL + figureGLSL + fill + vary;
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
          gl_FragColor=vec4(.07,.04,.09,smoothstep(.15,.85,m.r)*D.z*.5*exp(-.22*up)*smoothstep(.0,.12,up)*smoothstep(0.,.3,whoC[who].y));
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
          float in_=smoothstep(.36,.64,m.r)*smoothstep(-.01,.01,at.y);
          in_*=outside(at);
          if(in_<=0.)discard;
          // The color runs into the wet lines, and dries darker at its edge.
          vec4 run=fieldAt(neuralB,field2,8,on*2.6+4.);
          float reach=length((on-vec2(.2,.6))*vec2(.8,1.))+.22*run.x+.16*(fbm(on*6.)-.5);
          float wash=smoothstep(D.y*2.1,D.y*2.1-.12,reach);
          float tide=bell((reach-D.y*2.1+.1)*14.)*step(D.y,.98);
          float rim=1.-smoothstep(.55,1.,filled(on,D.x,f,2.6).r);
          vec3 hue=inks[3],shade=inks[4],deep=inks[5];
          if(f==1){hue=mix(inks[2],vec3(.75),.38);shade=inks[2];}
          if(f==2||f==3){hue=vec3(.93,.9,.84);shade=mix(hue,inks[2],.4);}
          if(f==3)deep=inks[1]*.8;
          if(f==4){hue=mix(inks[1],vec3(.9,.8,.6),.35);shade=inks[1];}
          vec3 coat=mix(shade,hue,sat(.75+.7*(on.y-.75)+.3*run.z+.12*sin(on.x*3.)));
          vec3 dark=mix(deep,shade,.15+.3*run.y);
          vec3 c=mix(coat,dark,smoothstep(.2,.9,m.g/max(m.r,.01)));
          c=mix(c,vec3(.93,.88,.8),smoothstep(.4,.7,m.b)*(1.-smoothstep(.4,.7,m.g)));
          c=mix(c,inks[6],smoothstep(.4,.7,m.b)*smoothstep(.4,.7,m.g));
          c*=1.-.28*rim-.2*tide;
          c*=.9+.2*fbm(on*22.);
          float up=smoothstep(0.,.35,whoC[who].y);
          // Upright it is cut from the paper, a little brighter in the lamp.
          vec3 sheet_=vec3(.86,.8,.7);
          c=mix(sheet_,c,wash*.94);
          c*=1.+.12*up;
          gl_FragColor=vec4(D.w>.5?moonlit(c):lamplit(c,at),in_*max(wash*.9,up)*D.z*written(at));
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
          vec2 d=b.z>.5?b.xy-a.xy:a.xy-z.xy;
          // Up to where the pen is, between two points.
          float over=float(i)-shown;
          if(over>0.&&over<1.)a.xy=mix(a.xy,z.xy,over);
          p=stand(a.xy);
          float width=whoD[who].w>.5?.024:max(.0135*whoA[who].w,.0012*length(cameraPosition-p));
          width*=.8+.4*noise(vec2(float(i)*.11,whoC[who].w))+.45*lightBand(int(mod(float(i)*.05,12.)));
          vec3 q=stand(a.xy+d);
          p.y+=.006;
          vec3 toward=normalize(cameraPosition-p);
          p+=toward*.01;
          ribbon(p,q+toward*.01,2.*st.y-1.,width);
          on=vec2(a.z,2.*st.y-1.);
          lie=vec4(shown-float(i),stand(a.xy).y,step(over,1.),0.);
        `,
          {
            order: 11 + 2 * i,
            code: figureGLSL + pull + vary,
            fragmentCode: ink + 'uniform float wet;',
            material: { transparent: true, depthWrite: false },
            fragment: /* glsl */ `
          if(on.x<.98||lie.z<.98||lie.y<-.001)discard;
          float fresh=wet*exp(-max(lie.x,0.)*.05)*step(whoC[who].y,.1),edge=1.-abs(on.y);
          vec3 c=inks[0]*mix(1.,.5,fresh)+.55*fresh*smoothstep(.55,.9,edge);
          gl_FragColor=vec4(whoD[who].w>.5?moonlit(c):lamplit(c,at),smoothstep(0.,.4,edge)*whoD[who].z*.96*outside(at)*written(at));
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
    if(kind>1.5)size*=1.-soak;
    p=vec3(s.x,.002,s.y-aside)+vec3(turn(way)*st,0.).xzy*size;
    lie=vec3(kind,s.z,id);
    if(s.z<0.)p=vec3(0.,-99.,0.);
  `,
    {
      order: 1,
      code: 'uniform float aside;uniform vec4 prints[' + prints + '];uniform float soak;varying vec3 lie;',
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
const flowered = 3.2,
  drawn = 7.5,
  risen = 8.7;
// So that no hoof goes through the paper.
const rises = { horse: 0.02, crane: 0.26 };
const leaves = { horse: 11.4, whale: 12, crane: 12, ship: 12.3 };
const paces = { horse: 0.21, whale: 0.13, crane: 0.17, ship: 0.13, coach: 0.19 };
const speeds = { horse: 5.2, whale: 2.5, crane: 2.3, ship: 2.1 };
const heart = [0, 0.15]; // Where the pens gather, the middle of the sheet

class Drawings {
  constructor(w, still, moves) {
    Object.assign(this, { w, still });
    // Scene units (figures are about a unit high at the withers) a stride or a
    // beat carries a figure of size 1: legs and tails step by distance.
    this.stride = moves.horse.length;
    this.beat = 2.3 * moves.whale.length;
    this.pace = still ? 0.7 : 1;
    this.count = 0;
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
    this.spot = [0, 0];
    this.struck = null;
    this.rings = [0, 1, 2].map((i) => ({ shape: [3, 2, 0.6, 1.9], at: heart, size: [3.5, 2.1, 3.75][i] }));
    this.layers = 1;
    this.begin(1.5);
  }
  // Seconds until whatever is up and about has left the sheet.
  about() {
    let most = 0;
    for (const { name, age } of this.items)
      if (age > drawn && name !== 'coach') most = Math.max(most, (leaves[name] - 0.4 - age) / this.pace);
    return Math.max(0, most);
  }
  get idle() {
    return this.items.length > 0 && this.items.at(-1).age > 10.3 && this.items.at(-1).name !== 'coach';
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
        a,
        b,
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
        wheel.shape[2] = 0.75;
        wheel.shape[3] = 0.12;
        return wheel;
      });
    } else item.flowers = [flower(-3.05 * s, 0.15, 2.35)];
    this.items.push(item);
  }
  // How much of the paper belongs to the moment, 0 to 1.
  get veil() {
    // The rose is wound in by 5; what it covered comes back after that.
    return this.since < 6.4 ? smooth(6.4, 5, this.since) : this.charge;
  }
  // Before a big moment every line winds into the middle and the pens circle
  // ever tighter, down to a knot of ink. On the moment one sweep draws a great
  // rose out of it: the same interval for the same passage, a ring more each
  // time it returns.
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
        // Each ring turns the other way, on the neighboring interval.
        this.rings.forEach((ring, i) => {
          ring.shape[0] = i === 1 ? b : a;
          ring.shape[1] = i === 1 ? a : b;
          ring.shape[3] = [1.9, -1.4, 0.5][i];
          ring.shape[2] = [0.62, 0.5, 0.72][i];
        });
        this.since = 0;
        this.hole = this.pool;
        this.charge = this.strain = 0;
      }
      // Too weak for a rose: the knot comes undone and the light returns.
    }
    const soon = !coach && f.until < horizon ? smooth(horizon, 0.7, f.until) * Math.min(1, f.force) : 0;
    this.charge += clamp(soon - this.charge, -0.8 * dt, 0.55 * dt);
    // The knot never rests: it is drawn harder, ever faster, up to the hit.
    const push = soon > 0 ? clamp((2 - f.until) / 1.95) ** 1.6 * Math.min(1, f.force) : 0;
    this.strain +=
      (push * (f.calm ? 0.3 : 1) - this.strain) * Math.min(1, dt * (push > this.strain ? 14 : 6));
  }
  // How far the lamplight still reaches from the knot.
  get pool() {
    return mix(8, 0.9, this.charge) * (1 - 0.55 * this.strain);
  }
  // Draws the knot, or the rose that sweeps out of it.
  moment(bloom) {
    const { since, rings } = this;
    if (since < 5.4) {
      // It does not fade: while the card is still dark it winds back into the
      // knot it swept out of, and the pens, closing round it, take it up.
      const wound = smooth(3.6, 5, since),
        taken = 1 - smooth(0.8, 1, wound);
      for (let i = 0; i < this.layers; i++) {
        const sweep = smooth(0, 1, (since - 0.09 * i) / 0.55),
          open = 1 - (1 - clamp((since - 0.05 * i) / 0.6)) ** 3;
        const ring = rings[i],
          full = ring.size;
        ring.size = mix(mix(0.3, full, open), 0.07, wound);
        const turn = (i === 1 ? -1 : 1) * (0.22 * since + 3 * (1 - open) + 6 * wound * wound);
        bloom(ring, this.strands.fill(sweep * taken), taken > 0 ? 1 : 0, 0, turn, 0, 1.1, 1);
        ring.size = full;
      }
    } else if (this.charge > 0) {
      const c = this.charge,
        ring = rings[0],
        full = ring.size;
      const q = this.strain,
        quiver = this.w.foresight.calm ? 0 : 0.05 * q * q * Math.sin(47 * this.w.time);
      ring.size = (0.16 + 0.34 * c) * (1 - 0.42 * q + quiver);
      bloom(ring, this.strands.fill(c), smooth(0, 0.5, c), 0, 9 * (c * c + q * q), 0, 0.8 + 0.9 * q);
      ring.size = full;
    }
  }
  // The pens circle in on the knot, then run at the heads of the new lines.
  gather(tips) {
    const v = this.veil,
      c = this.charge,
      spot = this.spot;
    if (v <= 0) return;
    const swept = this.since < 6.4;
    for (let j = 0; j < 3; j++) {
      let x, z, y;
      if (swept) {
        // Out along the sweep, aside while it stands, then round it from three
        // sides, closing in as it winds up.
        const sweep = smooth(0, 1, this.since / 0.55);
        petal(this.rings[0], j, Math.min(0.999, sweep), spot);
        const rest = smooth(0.6, 1.4, this.since),
          back = smooth(2.8, 3.8, this.since),
          a = (TAU * j) / 3 + 2.6 * this.since,
          r = mix(3.4, 0.24, smooth(3.6, 5, this.since));
        x = mix(mix(spot[0], (j - 1) * 0.9 + 5.2, rest), heart[0] + r * Math.cos(a), back);
        z = mix(mix(spot[1], -3, rest), heart[1] + 0.75 * r * Math.sin(a), back);
        y = mix(1.1 * rest, 0.1, back);
      } else {
        const a = this.w.time * (2.4 + 2 * c) + 7 * c * c + 9 * this.strain ** 2 + (TAU * j) / 3,
          // No closer than a held bundle: the barrels may touch, not merge.
          r = 3.2 * (1 - c) ** 1.3 + 0.17;
        x = heart[0] + r * Math.cos(a);
        z = heart[1] + 0.75 * r * Math.sin(a);
        y = 0.12 + 0.3 * (1 - c);
      }
      const k = swept ? v : smooth(0, 0.6, c);
      tips[j].set(mix(tips[j].x, x, k), mix(tips[j].y, y, k), mix(tips[j].z, z, k));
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
    // In a silence the pens stop, and while the rose stands the page waits:
    // what was being drawn comes back after it, the horse as far as it was.
    const drawing = (1 - 0.92 * w.foresight.pause[1]) * (this.since < 4.2 ? 0 : 1) * (1 - this.charge);
    for (let i = 0; i < 12; i++) this.heard[i] += (values[i] - this.heard[i]) * -Math.expm1(-dt * 0.9);
    const peak = response.accents !== this.accents;
    this.accents = response.accents;
    for (const item of items) {
      item.seen = item.age;
      // The music sets the pace of the pen.
      if (this.wait && item.age >= drawn - 0.1 && item.age < drawn) continue;
      item.age += dt * drawing * (item.age < drawn ? 0.9 + 0.35 * response.mass[3] : 1);
    }
    for (const s of this.stamps) if (s[2] >= 0) s[2] += dt;
    const last = items.at(-1);
    const long = last.name === 'coach' ? 17.5 : 10.9;
    if (omen >= 0 && omen < 1 && last.name !== 'coach') this.begin(0, 'coach');
    else if (last.age > long || (peak && last.name !== 'coach' && last.age > long - 0.8)) this.begin();
    while (items.length > 3 || (items[0].age > 19 && items.length > 1)) items.shift();
    // On the beat the nib, where it rests on the paper, lets a blot go.
    if (w.air.justBeat && last.age < drawn && response.mass[0] > 0.5 && this.tip && this.tip.y < 0.12) {
      const a = TAU * w.rng();
      this.stamp(this.tip.x, this.tip.z, 2, a);
    }
    for (const item of items) this.trace(item);
    // Low for the show, high above the paper while the pen is at work.
    const show = items.some(({ age, name }) => age > drawn + 0.1 && age < (name === 'coach' ? 18.5 : 13.7));
    this.show = show ? this.show + dt : 0;
    for (const item of items)
      if (!item.gone && item.age > (item.name === 'coach' ? 14.8 : leaves[item.name])) {
        item.gone = true;
        this.away.unshift({ name: item.name, s: item.s, x: -0.42, shown: true });
        this.away.length = Math.min(this.away.length, 3);
      }
    for (const [i, one] of this.away.entries()) {
      // Each time we look up, the others come by again.
      if (!show) Object.assign(one, { x: -0.3 + 0.27 * i });
      else one.x += dt * paces[one.name];
    }
    for (let i = 0; i < 3; i++) this.before[i] = this.camera[i];
    const lead = items.find(({ age, name }) =>
      name === 'coach' ? age > 9.6 && age < 14 : age > drawn && age < 11.5,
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
    const near = items.some(({ age, name }) => name === 'coach' && age > 14.3 && age < 18.2);
    // With reduced motion the camera stays where it can see both.
    // Everything that winds up is seen from above.
    const above = this.charge > 0.05 || this.since < 4.5;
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
    // What is not part of the moment is taken back while it gathers, the way it
    // was made: the card lies down, the color runs out, the pen's line unwinds.
    const veil = this.veil,
      fold = smooth(0, 0.35, veil),
      drain = smooth(0.2, 0.6, veil),
      unwound = 1 - smooth(0.4, 0.7, veil);
    const put = (figure, p, shown, wash, s) => {
      if (!p.far) {
        shown *= unwound;
        wash *= 1 - drain;
        p.up *= 1 - fold;
        p.tilt *= 1 - fold;
        p.y = mix(p.y, 0.012, fold);
      }
      if (actor >= actors || p.light <= 0 || shown <= 0) return;
      const a = 0.5 * Math.PI * p.up,
        c = Math.cos(p.tilt),
        d = Math.sin(p.tilt);
      const up = [0, Math.sin(a), -Math.cos(a)];
      // It looks the way it goes, and the card can lean in its own plane.
      const r = [-s * c, d * up[1], d * up[2]],
        v = [s * d, c * up[1], c * up[2]];
      u.whoA.value[actor].set(p.x, p.y, p.z, p.scale);
      u.whoB.value[actor].set(...r, shown);
      u.whoC.value[actor].set(...v, names.indexOf(figure));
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
    const own = rose;
    const tips = u.nibs.value,
      thread = u.thread.value,
      spot = [0, 0];
    let sea = 0,
      seaX = 0,
      wet = 0;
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
        else p.y = hill(p.x) + 0.004;
        if (name === 'coach') {
          put('horse', { ...p, x: p.x + s * 0.13 }, 1, 1, -s);
          p.phase = 0.5 * t;
        }
        put(name, p, 1, 1, -s);
      });
    // The newest first: it always has its flower and its pen.
    for (let n = items.length - 1; n >= 0; n--) {
      const item = items[n],
        age = mix(item.seen, item.age, k),
        { s, name } = item,
        newest = n === items.length - 1;
      const f = smooth(0, 1, age / flowered) * 0.35 + 0.65 * clamp(age / flowered);
      const colorIn = smooth(drawn - 0.5, risen + 0.3, age);
      if (name === 'coach') {
        this.ride(item, age, f, colorIn, put, bloom, newest);
        continue;
      }
      const line = clamp((age - flowered - 0.35) / (drawn - flowered - 0.45));
      const pen = line * line * (3 - 2 * line) * 0.3 + 0.7 * line;
      const left = age < flowered ? [f, f, f] : [0, 1, 2].map((j) => clamp(3 * (1 - pen) - j));
      bloom(item.flowers[0], left, pen < 1 ? 1 : 0);
      const many = name === 'crane' ? 3 : 1;
      for (let c = many - 1; c >= 0; c--) {
        const p = this.pose(item, age, c);
        put(name, p, c ? 1 : pen, colorIn, s);
        if (!c && (name === 'ship' || name === 'whale') && age > drawn && sea === 0) {
          sea = smooth(drawn, risen, age) * smooth(name === 'ship' ? 15.5 : 14.4, 13.4, age);
          seaX = p.x;
        }
      }
      if (!newest) continue;
      this.ratio = item.flowers[0].shape;
      this.turned = age * 0.42;
      this.swing = 1 - 0.75 * smooth(drawn, drawn + 1.5, age);
      if (age < flowered + 0.05)
        for (let j = 0; j < 3; j++) {
          petal(item.flowers[0], j, Math.min(1, f), spot);
          tips[j].set(spot[0], 0, spot[1]);
        }
      else {
        // One pen of the three goes on alone.
        const go = smooth(flowered, flowered + 0.4, age);
        this.point(item, name, Math.max(pen, 0.002), spot);
        const rest = smooth(drawn, drawn + 0.9, age);
        const x = mix(spot[0], -5.4 * s, rest),
          z = mix(spot[1], -2.9, rest);
        for (let j = 0; j < 3; j++) {
          petal(item.flowers[0], j, 1, spot);
          // The other two wait above it.
          const wait = j ? go * (1 - rest) : 0;
          tips[j].set(
            mix(spot[0], x + 0.16 * (j - 1) * rest + (j === 1 ? 0.34 : -0.34) * wait, go),
            0.8 * Math.sin(Math.PI * go) + 0.7 * rest + 0.5 * wait,
            mix(spot[1], z, go) - 0.3 * wait,
          );
        }
        if (pen > 0 && pen < 1) {
          const j = Math.min(2, Math.floor(3 * (1 - pen)));
          petal(item.flowers[0], j, left[j], spot);
          thread[0].set(spot[0], 0.02, spot[1]);
          thread[2].copy(tips[0]);
          thread[1].addVectors(thread[0], thread[2]).multiplyScalar(0.5);
          thread[1].y = 0.75 + 0.12 * Math.sin(9 * age);
          u.slack.value = smooth(0, 0.02, pen) * smooth(1, 0.98, pen);
        }
      }
      wet = 1;
      this.tip = tips[0];
    }
    // Their flowers wind into the middle of the sheet.
    for (let i = own; i < rose && veil > 0; i++) {
      const at = u.roseB.value[i];
      at.x = mix(at.x, heart[0], veil);
      at.z = mix(at.z, heart[1], veil);
      at.w *= 1 - 0.95 * veil;
      u.roseD.value[i].x += 8 * veil * veil;
      // Wound right in, the thread is all taken up.
      const strands = u.roseC.value[i],
        taken = 1 - smooth(0.55, 1, veil);
      strands.set(strands.x * taken, strands.y * taken, strands.z * taken, strands.w);
    }
    this.gather(tips);
    this.pens.keep(tips, this.w.time, wet > 0 && veil <= 0, this.w.foresight.calm, veil);
    // Drops soak into the paper as the drawings are taken back.
    u.soak.value = drain;
    // The thread to the pen is drawn up into its nib.
    thread[0].lerp(thread[2], smooth(0, 0.8, veil));
    thread[1].lerp(thread[2], smooth(0, 0.8, veil));
    if (veil > 0.8) u.slack.value = 0;
    sea *= unwound;
    for (; actor < actors; actor++) u.whoD.value[actor].z = 0;
    for (; rose < wheels; rose++) u.roseD.value[rose].y = 0;
    u.sea.value.set(seaX, 1.6, 0, sea);
    u.wet.value = wet;
    // Night closes over the sheet, down to a last pool of lamplight round the
    // knot. On the moment that goes out too, and day returns after the rose.
    const dusk = smooth(0, 0.3, this.charge),
      after = this.since < 5.6 ? smooth(5.6, 3.8, this.since) : 0;
    const shut = mix(this.hole, -1.2, smooth(0, 0.25, this.since));
    u.night.value.set(mix(this.pool, shut, after * (1 - dusk)), Math.max(dusk, after));
    this.stamps.forEach((stamp, i) => u.prints.value[i].set(...stamp));
  }
  // The point of a drawing on the paper that the pen has reached.
  point(item, name, shown, out) {
    const { data } = this.w.uniforms.book.value.image;
    const row = names.indexOf(name) * frames + 2;
    const x = shown * (samples - 1),
      i = Math.min(samples - 2, Math.floor(x));
    const get = (j) => {
      const a = 4 * (Math.floor(row) * samples + i),
        b = a + 4 * samples,
        t = x - i,
        g = row % 1;
      return mix(mix(data[a + j], data[a + 4 + j], t), mix(data[b + j], data[b + 4 + j], t), g);
    };
    out[0] = item.x - item.s * get(0) * item.scale;
    out[1] = item.z - get(1) * item.scale;
    return out;
  }
  rolled(age) {
    const go = Math.max(0, age - 10.6);
    return go < 1 ? 1.5 * go * go : 3 * (go - 0.5);
  }
  // Two flowers become the wheels of a coach, and a horse is put to it.
  ride(item, age, f, colorIn, put, bloom, newest) {
    const { s, scale } = item,
      u = this.w.uniforms;
    const first = clamp((age - 3.4) / 3.4),
      second = clamp((age - 7) / 2.4);
    const up = smooth(9.5, 10.5, age),
      way = this.rolled(age);
    const x = item.x - s * way,
      wash = smooth(8.8, 10.4, age);
    const y = 0.01 + 0.03 * up * Math.abs(Math.sin(4 * way));
    const light = Math.abs(x) > 13 ? 0 : 1;
    const coach = { x, y, z: item.z, up, scale, phase: 0.6 * way, tilt: 0, light };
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
        age < flowered ? [f, f, f] : [1, 1, 1],
        light,
        up,
        (s * way) / (r * scale),
        0.012 + ay * scale * Math.sin(a),
      );
    });
    put('coach', coach, first, wash, s);
    put('horse', horse, second, wash, s);
    if (!newest) return;
    this.turned = age * 0.42;
    const tips = u.nibs.value,
      spot = [0, 0];
    for (let j = 0; j < 3; j++) {
      if (age < flowered) petal(item.flowers[j === 1 ? 1 : 0], j === 2 ? 1 : 0, f, spot);
      else if (first < 1) this.point(item, 'coach', Math.max(first, 0.002), spot);
      else this.point({ ...item, x: item.x - s * 4.05, scale: 1.6 }, 'horse', Math.max(second, 0.002), spot);
      const rest = smooth(9.5, 10.6, age);
      const lift =
        age < flowered
          ? 0
          : Math.max(
              Math.sin(Math.PI * clamp((age - 3.1) / 0.5)),
              Math.sin(Math.PI * clamp((age - 6.7) / 0.5)),
              0,
            );
      tips[j].set(mix(spot[0], -5.4 * s + 0.16 * j, rest), 0.7 * lift + 0.7 * rest, mix(spot[1], -2.9, rest));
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
