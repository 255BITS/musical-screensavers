import { gradual } from '../gradual.js';
import * as T from 'three';
import { studio, backdrop, scatter, sheet, batch, additive } from './stage.js';
import { resonators } from './encounters.js';
import { omens } from './dream.js';
import { uniform } from '../world.js';
import { mix, smooth } from '../random.js';
import { Cat, catGLSL, BONES } from './tesla-cat.js';
import { Wire, N } from './tesla-line.js';
import { giantLines, M } from './tesla-giant.js';
import { Play, LENGTH } from './tesla-play.js';

// As a boy Tesla stroked his cat in the dark, saw its back become a sheet of
// light, and asked whether nature was a giant cat, and who strokes its back.
// Here one wire of lightning hangs between two coils. It draws, it is a
// tightrope, it is a ball of wool, and it is the only lamp in the room.
const floor = -2.9,
  back = -6.6,
  lamps = 8,
  high = 0.2;

const hall = /* glsl */ `
  uniform vec4 lamp[${lamps}];
  uniform vec3 lampColor[${lamps}];
  uniform vec4 stage_; // coil at x, breath of the giant, pull of the wire, break
  vec3 lit(vec3 p,vec3 n){
    vec3 c=vec3(0.);
    for(int i=0;i<${lamps};i++){
      vec3 d=lamp[i].xyz-p;
      float q=dot(d,d);
      c+=lampColor[i]*lamp[i].w*max(0.,dot(n,d)*inversesqrt(q)*.85+.15)/(1.2+q);
    }
    return c;
  }
`;

export const tesla = gradual(function* (models, seed) {
  const w = studio(models, seed, 'tesla', { bloom: 0.17, exposure: 1.0 });
  const u = w.uniforms;
  w.palette(
    [0x5a2cff, 0x2f9dff, 0xc4f2ff],
    [0xa01cff, 0xff4f9a, 0xffe6f4],
    [0x1c3cff, 0x9a5cff, 0xece6ff],
    [0x0b6cf0, 0x12e0c4, 0xe2fff0],
  );
  const layout = resonators(w.design);
  const span = 2.95 + 0.22 * (layout.span - 3);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const omen = omens(w, { rest: 42, first: 12, rise: 1.6, hold: 10, fall: 1.6 });
  const wire = new Wire(span, high),
    cat = new Cat();
  const play = new Play({ wire, cat, omen, rng: w.rng, still, crown: high - 0.33 });

  const table = (data, width, height) => {
    const t = new T.DataTexture(data, width, height, T.RGBAFormat, T.FloatType);
    t.needsUpdate = true;
    return t;
  };
  const live = table(new Float32Array(4 * N * 2), N, 2);
  const face = giantFace(span);
  yield;
  Object.assign(u, {
    wireAt: uniform(live),
    faceAt: uniform(face.texture),
    lamp: uniform(Array.from({ length: lamps }, () => new T.Vector4())),
    lampColor: uniform(Array.from({ length: lamps }, () => new T.Color())),
    stage_: uniform(new T.Vector4(span, 0, 1, 0)),
    catAt: uniform(new T.Vector4()),
    catHead: uniform(new T.Vector4()),
    catMood: uniform(new T.Vector4()),
    catEyes: uniform(new T.Vector4()),
    bone: uniform(Array.from({ length: BONES }, () => new T.Vector4())),
    girth: uniform(Array.from({ length: BONES }, () => new T.Vector4())),
    burst: uniform(new T.Vector4(9, 0, 0, 0)),
    paws: uniform(Array.from({ length: 6 }, () => new T.Vector4())),
    spot: uniform(new T.Vector4()),
    giant: uniform(new T.Vector4()),
  });
  w.dispose = () => {
    live.dispose();
    face.texture.dispose();
  };

  room(w);
  yield;
  coils(w);
  yield;
  bulbs(w);
  yield;
  giant(w, face.count);
  yield;
  lightning(w);
  yield;
  sparks(w);
  pelt(w);
  yield;

  // The play runs at the rate of the analysis. We look between two ticks.
  const flat = () => ({ wire: new Float32Array(4 * N), row: new Float32Array(8 * BONES + 40) });
  let was = flat(),
    is = flat();
  const store = () => {
    [was, is] = [is, was];
    is.wire.set(wire.data);
    const r = is.row;
    r.set(cat.bones, 0);
    r.set(cat.girth, 4 * BONES);
    r.set(
      [
        play.x,
        play.y,
        play.seen,
        play.air,
        ...cat.head,
        ...cat.mood,
        0,
        play.gaze[0],
        play.gaze[1],
        Math.cos(cat.yaw),
        cat.near,
        play.giant,
        play.close,
        play.flash,
        wire.gap,
        wire.drawn,
        wire.ball.on,
        Math.max(0, play.shut),
        wire.ball.x,
      ],
      8 * BONES,
    );
  };
  store();
  store();
  yield;
  const row = new Float32Array(8 * BONES + 40);
  w.simulations.push((dt, air) => {
    play.step(dt, air, w.meter.response.punch);
    store();
    if (play.burst.fresh) {
      play.burst.fresh = false;
      live.image.data.set(was.wire, 4 * N);
    }
  });
  w.updates.push((_, f) => {
    const data = live.image.data;
    for (let i = 0; i < 4 * N; i++) data[i] = mix(was.wire[i], is.wire[i], f);
    live.needsUpdate = true;
    for (let i = 0; i < row.length; i++) row[i] = mix(was.row[i], is.row[i], f);
    for (let i = 0; i < BONES; i++) {
      u.bone.value[i].fromArray(row, 4 * i);
      u.girth.value[i].fromArray(row, 4 * (BONES + i));
    }
    const at = 8 * BONES;
    u.catAt.value.fromArray(row, at);
    u.catHead.value.fromArray(row, at + 4);
    u.catMood.value.fromArray(row, at + 8);
    u.catEyes.value.fromArray(row, at + 12);
    u.catEyes.value.w = is.row[at + 15];
    const [big, close, flash, gap, drawn, wound, shut] = row.subarray(at + 16, at + 23);
    const age = play.burst.age - (1 - f) / 30;
    u.burst.value.set(age, play.burst.power, 0, 0);
    u.paws.value.forEach((p, i) => p.set(...play.paws[i], 0));
    u.giant.value.set(
      smooth(0, 1, big),
      1 - Math.sin(Math.PI * Math.min(1, shut / 0.42)),
      row[at] / 1.5,
      big,
    );
    u.stage_.value.set(span, big, 1 - gap, flash);
    const eye = wire.eye;
    u.spot.value.set(
      eye?.[0] ?? 0,
      eye?.[1] ?? 0,
      eye ? smooth(0.7, 1, drawn) : 0,
      Math.max(smooth(0, 1, drawn), smooth(0, 1, wound)),
    );
    light(row[at], row[at + 1], row[at + 2], 1 - gap, flash, big, wound);
    look(row[at], row[at + 1], close, big);
  });

  const warm = new T.Color(0xffa64a);
  function light(x, y, seen, power, flash, big) {
    const { lamp, lampColor, dye, mass } = u;
    const d = live.image.data;
    for (let i = 0; i < 5; i++) {
      const k = 4 * Math.floor(((i + 0.5) / 5) * N);
      lamp.value[i].set(
        d[k],
        d[k + 1],
        0.1,
        power * (0.95 + 0.4 * mass.value[0] + 0.3 * flash) * (1 - 0.45 * big),
      );
      lampColor.value[i].copy(dye.value[1]).lerp(dye.value[2], 0.62);
    }
    lamp.value[5].set(x, y + 0.7, 0.45, seen * (1.1 + 0.35 * mass.value[1]));
    lampColor.value[5].copy(dye.value[1]).lerp(dye.value[2], 0.65);
    for (let i = 0; i < 2; i++) {
      lamp.value[6 + i].set((i ? 1 : -1) * span, high + 0.1, 0.55, 0.5 * power + 1.6 * big);
      lampColor.value[6 + i].copy(dye.value[1]).lerp(warm, big);
    }
  }
  function look(x, y, close, big) {
    const v = w.movement.pose,
      t = w.time,
      k = still ? 0.3 : 1;
    const e = smooth(0, 1, big);
    const shift = (1 - e) * (0.16 + 0.24 * close) * x;
    w.view(
      [
        shift + k * (layout.order * 0.55 * Math.sin(0.12 * t) + 0.2 * v[4]) * (1 - 0.8 * e),
        mix(0.95 + 0.2 * v[5] + 0.16 * Math.cos(0.21 * t), 1.5, e),
        mix(7.9 - 1.5 * close - 0.2 * v[6], 16.8, e),
      ],
      [shift * 1.05, mix(0.62 + 0.1 * close * (y - high), 1.45, e), 0],
      mix(43 + 1.2 * v[6], 44, e),
      1.3,
    );
  }
  return w;
});

function room(w) {
  backdrop(
    w,
    hall +
      /* glsl */ `
    // Boards, two beams and a tall window. Nothing here has a light of its own.
    vec3 wall(vec3 ro,vec3 rd){
      float t=(${back.toFixed(1)}-ro.z)/min(rd.z,-1e-3);
      vec3 p=ro+rd*t;
      vec2 q=p.xy;
      float x=q.x*1.55,board=floor(x),f=fract(x);
      vec4 own=fieldAt(neuralB,field2,8,vec2(board*1.7+salt,3.));
      float grain=fbm(vec2(x*9.+own.x*3.,q.y*.8+board*7.3));
      float seam=smoothstep(0.,.045,f)*smoothstep(1.,.955,f);
      vec3 n=normalize(vec3(.35*(f-.5)+.12*own.y+.5*(1.-seam)*sign(f-.5),.1*(grain-.5),1.));
      vec3 wood=mix(vec3(.17,.105,.075),vec3(.36,.25,.19),grain)*(.75+.3*own.z)*mix(.12,1.,seam);
      // Posts and rails stand out from the boards.
      float post=smoothstep(.27,.25,abs(abs(q.x)-6.1)),rail=smoothstep(.2,.185,abs(q.y-5.));
      float beam=max(post,rail);
      if(beam>.01){
        float edge=post>.5?(abs(q.x)-6.1)/.26:(q.y-5.)/.19;
        n=normalize(vec3(post>.5?edge*sign(q.x)*.7:0.,post>.5?0.:edge*.7,1.));
        wood=mix(wood,vec3(.3,.2,.15)*(.6+.7*fbm(post>.5?q.yx*vec2(.7,7.):q*vec2(.7,7.))),beam);
      }
      vec3 c=wood*lit(p,n)*1.5;
      // The window: night outside, and glass that gives back a little of the arc.
      vec2 g=vec2(abs(q.x),q.y-1.);
      float arch=g.y<1.9?g.x-2.3:length(vec2(g.x,g.y-1.9))-2.3;
      arch=max(arch,-1.7-g.y);
      if(arch<.22){
        vec3 frame=vec3(.1,.075,.06)*lit(p+vec3(0.,0.,.2),normalize(vec3(sign(q.x)*smoothstep(0.,.2,arch)*.6,.2,1.)))*3.;
        vec2 cell=abs(fract(vec2(q.x/1.15+.5,(q.y+.7)/1.15))-.5)*1.15;
        float bar=min(.575-max(cell.x,cell.y),abs(arch));
        vec3 dir=normalize(vec3(q*.1,-1.));
        vec4 cloud=fieldAt(neuralA,field1,16,vec2(q.x*.55+.05*swift+salt,q.y*.8));
        float murk=fbm(q*.42+.2*cloud.xy+vec2(.02*clock,0.));
        vec3 sky=mix(vec3(.006,.009,.026),vec3(.03,.045,.1),murk*(.7+.3*cloud.z))+dye[0]*.018*murk;
        vec2 s=floor(q*17.);
        sky+=vec3(.5,.6,.8)*step(.988,hash21(s))*bell(9.*length(fract(q*17.)-.5))*smoothstep(.55,.3,murk);
        float pane=hash21(floor(vec2(q.x/1.15+.5,(q.y+.7)/1.15)));
        sky+=lampColor[0]*(.02+.05*pane)*stage_.z*exp(-1.4*abs(q.y-.4-.6*pane));
        c=mix(c,arch<0.?mix(frame,sky,smoothstep(.035,.055,bar)):frame,smoothstep(.22,.2,arch));
      }
      return c*(1.-.5*smoothstep(4.,8.,abs(q.x)));
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 ro=cameraPosition;
      float down=(${floor.toFixed(1)}-ro.y)/min(ray.y,-1e-4);
      float far=(${back.toFixed(1)}-ro.z)/min(ray.z,-1e-3);
      if(ray.y>-1e-3||down>far)return wall(ro,ray);
      vec3 p=ro+ray*down;
      // Old boards, waxed for a hundred years.
      float x=p.x*1.25+40.,board=floor(x),f=fract(x);
      vec4 own=fieldAt(neuralB,field2,8,vec2(board*2.3,salt));
      float grain=fbm(vec2(x*8.,p.z*.6+board*5.1));
      float seam=smoothstep(0.,.03,f)*smoothstep(1.,.97,f);
      vec3 n=normalize(vec3(.05*(grain-.5)+.03*own.x,1.,.04*(grain-.5)));
      vec3 wood=mix(vec3(.11,.066,.045),vec3(.26,.17,.115),grain)*(.8+.25*own.w)*mix(.15,1.,seam);
      vec3 c=wood*lit(p,n)*1.2;
      vec3 r=reflect(ray,n);
      float fresnel=.04+.6*pow(1.-sat(-ray.y),4.);
      c+=wall(vec3(p.x,p.y+.01,p.z),r)*fresnel*.8*seam;
      for(int i=0;i<${lamps};i++){
        // A lamp over a waxed floor is a long streak towards us.
        vec3 l=lamp[i].xyz-p;float q=dot(l,l);l*=inversesqrt(q);
        float side=l.x*r.z-l.z*r.x,rise=l.y-r.y;
        c+=lampColor[i]*lamp[i].w*(.5*exp(-300.*side*side-3.*rise*rise)+.5*exp(-30.*side*side-5.*rise*rise))*fresnel*1.3*seam/(1.+.15*q);
      }
      float foot=min(length((p.xz-vec2(stage_.x,0.))),length((p.xz+vec2(stage_.x,0.))));
      return c*(1.-.8*smoothstep(1.5,.9,foot));
    }
  `,
  );
}

// Everything on a coil is turned on a lathe: [part, points of the outline].
// 0 oak, 1 thick copper, 2 the fine winding, 3 polished metal, 4 porcelain.
function lathe() {
  const ring = (x, y, r, n = 26) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    });
  const parts = [
    [
      0,
      [
        [1.04, 0],
        [1.06, 0.03],
        [1.06, 0.15],
        [1.0, 0.2],
        [0.9, 0.21],
        [0.9, 0.25],
        [0.87, 0.31],
        [0.78, 0.33],
        [0.3, 0.33],
      ],
    ],
    ...[0, 1, 2, 3, 4, 5].map((i) => [1, ring(0.8 - 0.035 * i, 0.46 + 0.125 * i, 0.05, 14)]),
    [
      4,
      [
        [0.5, 0.33],
        [0.52, 0.4],
        [0.46, 0.44],
        [0.44, 0.5],
      ],
    ],
    [
      2,
      [
        [0.41, 0.5],
        [0.41, 2.32],
      ],
    ],
    [
      4,
      [
        [0.41, 2.32],
        [0.47, 2.35],
        [0.47, 2.41],
        [0.36, 2.44],
        [0.3, 2.5],
        [0.3, 2.62],
      ],
    ],
    [3, ring(0.42, 2.77, 0.2, 40)],
    [
      3,
      [
        [0.42, 2.96],
        [0.2, 2.95],
        [0.06, 2.93],
        [0.045, 2.98],
        [0.04, 3.02],
      ],
    ],
    [
      3,
      Array.from({ length: 17 }, (_, i) => [
        0.1 * Math.sin((Math.PI * i) / 16) + 1e-4,
        3.1 - 0.1 * Math.cos((Math.PI * i) / 16),
      ]),
    ],
  ];
  const position = [],
    normal = [],
    uv = [],
    index = [],
    round = 72;
  for (const [part, line] of parts) {
    const from = position.length / 3;
    line.forEach(([r, y], j) => {
      const a = line[Math.max(0, j - 1)],
        b = line[Math.min(line.length - 1, j + 1)];
      let nx = b[1] - a[1],
        ny = a[0] - b[0];
      const l = Math.hypot(nx, ny) || 1;
      nx /= l;
      ny /= l;
      for (let i = 0; i <= round; i++) {
        const q = (i / round) * Math.PI * 2;
        position.push(r * Math.cos(q), y, r * Math.sin(q));
        normal.push(nx * Math.cos(q), ny, nx * Math.sin(q));
        uv.push(i / round, part);
        if (i === round || j === line.length - 1) continue;
        const k = from + j * (round + 1) + i;
        index.push(k, k + round + 1, k + 1, k + round + 1, k + round + 2, k + 1);
      }
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

function coils(w) {
  batch(
    w,
    lathe(),
    2,
    /* glsl */ `
    float side=float(idx)*2.-1.;
    p=position+vec3(side*stage_.x,${floor.toFixed(1)},0.);
    facing=normal;
    st=vec2(uv.x,uv.y);
  `,
    {
      code: hall + 'varying vec3 facing;',
      fragmentCode: hall + 'varying vec3 facing;',
      fragment: /* glsl */ `
    int part=int(st.y+.5);
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    float y=at.y-(${floor.toFixed(1)});
    vec3 base=vec3(.3,.16,.09)*(.5+.8*fbm(vec2(st.x*9.,y*24.)));
    float shine=30.,metal=.25,fine=0.;
    if(part==1){base=vec3(.95,.42,.19);shine=70.;metal=1.;}
    if(part==2){
      // Copper wire, turn upon turn. Far away the grooves melt together.
      float turns=y*58.-st.x;
      float seen=1.-smoothstep(.25,.9,fwidth(y*58.));
      fine=cos(tau*turns);
      n=normalize(n+vec3(0.,.75*sin(tau*turns)*seen,0.));
      base=vec3(.8,.3,.13)*(1.-.45*seen*sat(-fine))*(.85+.2*noise(vec2(floor(turns)*3.1,st.x*30.)));
      shine=46.;metal=.9;
    }
    if(part==3){base=vec3(.86,.82,.8);shine=190.;metal=1.;}
    if(part==4){base=vec3(.72,.68,.62);shine=90.;metal=.12;}
    vec3 c=base*lit(at,n)*(1.-.6*metal);
    vec3 r=reflect(-v,n);
    for(int i=0;i<${lamps};i++){
      vec3 l=lamp[i].xyz-at;float q=dot(l,l);l*=inversesqrt(q);
      float hit=sat(dot(l,r));
      vec3 tone=lampColor[i]*mix(vec3(1.),base,metal);
      c+=tone*lamp[i].w*(1.6*pow(hit,shine)+.5*metal*pow(hit,5.))/(.55+.5*q);
    }
    // The dark room in polished metal, and the window as a cold line.
    c+=base*metal*(vec3(.012,.012,.02)+dye[0]*.05*smoothstep(-.2,.8,r.y));
    c+=dye[1]*.05*pow(1.-sat(dot(n,v)),3.);
    // Charge climbs the winding on every bass note.
    if(part==2)c+=dye[1]*(.5+.5*fine)*(.55*beat(at.x<0.?0:1)*bell(5.*(y-.5-1.9*fract(.42*swift+.5*st.x)))+.03)*stage_.z;
    c*=mix(.35,1.,smoothstep(0.,.5,y));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}

// Bulbs without a plug. Tesla lit them across a room; here each one answers its
// own note, as long as there is lightning to feed it.
function bulbs(w) {
  sheet(
    w,
    12,
    1,
    1,
    /* glsl */ `
    float k=float(idx);
    float side=mod(k,2.)*2.-1.,n=floor(k*.5);
    vec3 at_=vec3(side*(1.15+n*1.02+.3*A.x),3.05+.75*B.y-.22*n,-2.2-1.5*fract(k*.618)-.4*n);
    float sway=.05*sin(.8*clock+k)+.05*punch.x*sin(2.*k);
    float s=.34;
    // One quad holds the cord as well.
    p=at_+vec3(position.x*s*2.+sway*(1.-uv.y),0.,0.);
    p.y+=mix(-s,6.,uv.y);
    st=vec2(position.x*2.,mix(-1.,6./s,uv.y));
    alpha=(.03+1.15*sq(beat(idx)))*stage_.z;
    paint=at_;
  `,
    {
      code: hall,
      fragmentCode: hall,
      order: 1,
      material: {
        transparent: true,
        depthWrite: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      },
      fragment: /* glsl */ `
    vec2 q=st;
    float glass=length(q)-.62;
    float neck=max(abs(q.x)-mix(.24,.42,sat((.75-q.y)*2.5)),abs(q.y-.6)-.2);
    glass=min(glass,neck);
    float cap=max(abs(q.x)-.2,abs(q.y-.98)-.2);
    float cord=max(abs(q.x)-.028,1.1-q.y);
    vec3 warm=mix(vec3(1.,.5,.14),dye[2],.12);
    vec3 c=vec3(0.);float a=0.;
    vec3 near=lit(paint,vec3(0.,-.5,.86));
    if(glass<.02){
      float rim=smoothstep(-.16,0.,glass);
      c+=near*(.12+.9*rim*rim)+near*2.4*bell(9.*length(q-vec2(-.24,.2)));
      float z=abs(q.y-.12-.1*cos(q.x*23.))+.4*smoothstep(.2,.24,abs(q.x));
      c+=warm*alpha*(3.2*bell(26.*z)+.6*bell(3.2*length(q-vec2(0.,.1))));
      c+=vec3(.5,.3,.2)*.12*bell(40.*(abs(q.x)-.13+.1*q.y))*step(.1,q.y);
      a=.12+.2*rim;
      float s=smoothstep(.02,-.01,glass);c*=s;a*=s;
    }
    float m=smoothstep(.02,0.,cap);
    c=mix(c,vec3(.7,.5,.25)*near*(.4+.6*sq(sat(1.-abs(q.x+.06)*7.)))*(.7+.3*sin(q.y*60.)),m);a=max(a,m);
    m=smoothstep(.012,0.,cord);
    c=mix(c,vec3(.05)*near,m);a=max(a,m*.9);
    c+=warm*alpha*.16*exp(-3.1*length(q))*smoothstep(1.,.7,abs(q.x))*smoothstep(-1.,-.7,q.y);
    gl_FragColor=vec4(c,a);
  `,
    },
  );
}

// Light drawn as many short strokes. The brightest wins where two overlap, so a
// sharp corner is no brighter than a straight piece.
const brightest = {
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: T.CustomBlending,
  blendEquation: T.MaxEquation,
  blendSrc: T.OneFactor,
  blendDst: T.OneFactor,
};
const stroke = /* glsl */ `
  varying vec4 ends;
  void lay(vec3 a,vec3 b,float wide,vec2 q,out vec3 p){
    vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
    vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    vec3 d=b-a;
    vec2 f=vec2(dot(d,right),dot(d,up));
    float l=length(f);
    f=l>1e-5?f/l:vec2(1.,0.);
    vec2 e=vec2(mix(-wide,l+wide,q.x),mix(-wide,wide,q.y));
    p=mix(a,b,q.x)+right*(f.x*(e.x-l*q.x)-f.y*e.y)+up*(f.y*(e.x-l*q.x)+f.x*e.y);
    ends=vec4(e,l,wide);
  }
`;
const glow = /* glsl */ `
  float d=length(vec2(ends.x-clamp(ends.x,0.,ends.z),ends.y));
  float edge=1.-smoothstep(.6,1.,d/ends.w);
  float core=1.-smoothstep(core_*.5,core_*1.2,d);
  vec3 c=mix(dye[1],dye[2],.62)*2.1*core+mix(dye[1],dye[2],.25)*.9*exp(-d/(core_*2.4))+mix(dye[0],dye[1],.55)*.24*exp(-d*13.);
  gl_FragColor=vec4(c*alpha*edge,1.);
`;

function lightning(w) {
  const parts = N - 1;
  const stray = parts >> 1,
    forks = 14,
    links = 9;
  sheet(
    w,
    parts + 3 * stray + forks * links,
    1,
    1,
    /* glsl */ `
    bool one=idx<${parts};
    vec3 a,b;float wide=.3,power;
    core_=.017;
    if(one){
      vec4 u0=texelFetch(wireAt,ivec2(idx,0),0),u1=texelFetch(wireAt,ivec2(idx+1,0),0);
      a=u0.xyz;b=u1.xyz;
      power=u0.w*(1.+.3*punch.y+.4*stage_.w);
      // Notes run along the wire as brighter places.
      vec3 run=chordAt(float(idx)/${parts}.,.2);
      power*=.9+.55*run.z+.3*run.x;
      core_*=(1.+.5*run.x)*(1.-.4*spot.w);
    }else if(idx<${parts + 3 * stray}){
      // Thinner wires that leave the thick one and come back to it.
      int k=(idx-${parts})/${stray},j=(idx-${parts})%${stray};
      vec4 u0=texelFetch(wireAt,ivec2(2*j,0),0),u1=texelFetch(wireAt,ivec2(min(2*j+2,${N - 1}),0),0);
      float f=float(k),s0=float(2*j)/${N}.,s1=float(2*j+2)/${N}.;
      vec4 soul=fieldAt(neuralA,field1,16,vec2(f*5.+.7*clock,2.));
      float tall=(.16+.12*soul.x+.2*punch.x)*(1.-.75*max(spot.w,giant.x));
      float e0=sin(pi*fract(s0*(2.+f)+.13*soul.y)),e1=sin(pi*fract(s1*(2.+f)+.13*soul.y));
      if(abs(e1-e0)>.5)e1=e0;
      vec2 o0=vec2(noise(vec2(s0*31.+f*9.,6.*clock+f))-.5,noise(vec2(s0*37.-f*7.,5.*clock))-.5);
      vec2 o1=vec2(noise(vec2(s1*31.+f*9.,6.*clock+f))-.5,noise(vec2(s1*37.-f*7.,5.*clock))-.5);
      a=u0.xyz+vec3(.4*o0.x,2.*o0.y,o0.x)*tall*e0;
      b=u1.xyz+vec3(.4*o1.x,2.*o1.y,o1.x)*tall*e1;
      core_=.006;wide=.09;
      power=u0.w*(.34+.5*lightBand(3+3*k));
    }else{
      // Forks that find nothing to strike and go out.
      int n=idx-${parts + 3 * stray},k=n/${links},j=n%${links};
      float f=float(k),beatNo=floor(clock*(5.+2.*hash21(vec2(f,3.)))+f*.37);
      vec2 h=vec2(hash21(vec2(f,beatNo)),hash21(vec2(beatNo,f+9.)));
      vec4 root=texelFetch(wireAt,ivec2(int(h.x*${N - 1}.),0),0);
      float way=(h.y<.62?1.:-1.)*(.6+1.6*hash21(vec2(beatNo*1.7,f)))+pi*.5*0.;
      float len=(.18+.9*beat(k%12)*hash21(vec2(f*3.,beatNo)))*(1.-.6*max(spot.w,giant.x));
      vec3 s=root.xyz;a=s;b=s;
      float angle=way;
      for(int i=0;i<=j;i++){
        angle+=1.5*(hash21(vec2(beatNo+float(i)*3.1,f*7.))-.5);
        a=b;
        b+=vec3(cos(angle),sin(angle),.4*(h.y-.5))*len/${links}.;
      }
      float t=float(j)/${links}.;
      core_=.0085*(1.-.6*t);wide=.1;
      power=root.w*(1.-t)*(.3+.9*beat(k%12))*step(.25,hash21(vec2(beatNo,f*5.)));
    }
    alpha=power;
    lay(a,b,wide,uv,p);
  `,
    {
      code: stroke + 'uniform highp sampler2D wireAt;uniform vec4 spot,giant,stage_;varying float core_;',
      fragmentCode: 'varying vec4 ends;varying float core_;',
      order: 4,
      material: brightest,
      fragment: glow,
    },
  );
  // The eye of whatever the wire has drawn.
  scatter(
    w,
    1,
    'p=vec3(spot.xy,.12);size=.13*(1.+.3*punch.y);alpha=2.2*spot.z*step(.05,spot.z);paint=mix(vec3(1.,.72,.3),dye[2],.25);',
    { code: 'uniform vec4 spot;', order: 5 },
  );
}

function sparks(w) {
  scatter(
    w,
    1500,
    /* glsl */ `
    float h=hash21(vec2(id,3.)),g=hash21(vec2(7.,id)),k=hash21(vec2(id,id*.37));
    vec2 dir=vec2(cos(tau*h),sin(tau*h));
    float age,life;
    paint=mix(mix(dye[1],dye[2],k),vec3(1.,.8,.5),.35*step(.7,g));
    if(idx<900){
      // A picture bursts where it stood.
      vec4 at=texelFetch(wireAt,ivec2(int(k*${N - 1}.),1),0);
      age=burst.x;life=.5+1.3*g;
      float s=.4+2.6*g*g;
      p=at.xyz+vec3(dir*s*(1.-exp(-2.6*age))/2.6,.7*(h-.5)*age);
      p.y-=1.5*age*age;
      alpha=burst.y*step(.35,abs(at.x)<stage_.x*.93?1.:0.);
      size=.012+.014*k;
    }else if(idx<1260){
      // Paws strike sparks out of the wire.
      vec4 at=paws[idx%6];
      age=at.z;life=.22+.5*g;
      p=vec3(at.xy,.15)+vec3((h-.5)*1.7,.35+1.2*g,.5*(k-.5))*age;
      p.y-=2.6*age*age;
      alpha=1.2;size=.008+.009*k;
    }else{
      // Now and then a drop falls from the wire.
      float turn_=.35*clock+g*7.;
      float n=floor(turn_);
      vec4 at=texelFetch(wireAt,ivec2(int(hash21(vec2(id,n))*${N - 1}.),0),0);
      age=fract(turn_)/.35;life=1.3;
      p=at.xyz;p.x+=.2*(h-.5)*age;p.y-=1.7*age*age;
      float bounce=p.y-(${(floor + 0.03).toFixed(2)});
      if(bounce<0.)p.y=${(floor + 0.03).toFixed(2)}-.35*bounce;
      alpha=.8*at.w;size=.007+.008*k;
    }
    alpha*=1.7*max(0.,1.-age/life)*step(0.,age);
    if(alpha<=0.){p=vec3(0.,0.,99.);size=0.;}
  `,
    { points: true, order: 6, code: 'uniform highp sampler2D wireAt;uniform vec4 burst,paws[6],stage_;' },
  );
}

const TALL = 3.0,
  WIDE = 3.1;
function pelt(w) {
  sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    vec2 q=(uv-.5)*vec2(${WIDE},${TALL})+vec2(0.,.72);
    st=q;
    p=vec3(catAt.xy+q*${LENGTH},.14);
    if(catAt.z<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: 'uniform vec4 catAt;',
      fragmentCode: catGLSL + 'uniform vec4 catAt;' + coat,
      order: 7,
      material: {
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: T.CustomBlending,
        blendSrc: T.OneFactor,
        blendDst: T.OneMinusSrcAlphaFactor,
      },
      fragment: /* glsl */ `
    vec2 q=st;
    vec4 c=vec4(0.);
    float d,all=9.;vec3 lie;
    int near=catEyes.w>0.?3:7,far=catEyes.w>0.?7:3;
    coat(q,far,far+4,30.,d,lie);all=min(all,d);
    c=fur(d,lie,1.,.5,smoothstep(.05,.4,lie.z));
    coat(q,far+8,far+12,30.,d,lie);all=min(all,d);
    c=over(c,fur(d,lie,2.,.5,smoothstep(.05,.4,lie.z)));
    coat(q,19,${BONES},34.,d,lie);all=min(all,d);
    c=over(c,fur(d,lie,3.,.95,1.));
    coat(q,0,3,16.,d,lie);all=min(all,d);
    float body=d;
    c=over(c,fur(d,lie,4.,1.,1.));
    coat(q,near,near+4,24.,d,lie);all=min(all,d);
    c=over(c,fur(d,lie,5.,1.,1.)*melt(lie.z,body));
    coat(q,near+8,near+12,24.,d,lie);all=min(all,d);
    c=over(c,fur(d,lie,6.,1.,1.)*melt(lie.z,body));
    float s;
    c=over(c,cathead(q,s));all=min(all,s);
    // What stands on end glows into the room.
    c.rgb+=mix(dye[0],dye[1],.6)*(.3*exp(-max(all,0.)*9.)+.5*exp(-max(all,0.)*40.))*(1.-c.a)*(.8+.5*mass.x)
      *smoothstep(0.,.35,1.5-abs(q.x))*smoothstep(0.,.3,1.48-abs(q.y-.72));
    float show=catAt.z;
    float eaten=noise(q*9.)+.35*noise(q*31.);
    c*=smoothstep(eaten-.12,eaten+.05,show*1.6);
    c.rgb*=1.+2.2*(1.-show);
    gl_FragColor=c;
  `,
    },
  );
}

const coat = /* glsl */ `
  vec4 over(vec4 a,vec4 b){return b+a*(1.-b.a);}
  // Fur that lies along the bone, made of light: bright where it is seen edge on,
  // dark and deep where it is thick, with current running through it.
  vec4 fur(float d,vec3 lie,float who,float bright,float rimmed){
    if(d>.1)return vec4(0.);
    float side=lie.y>0.?3.:11.;
    float tuft=noise(vec2(lie.x*46.-d*60.+who*7.,side+who))*.65+noise(vec2(lie.x*110.-d*90.,side))*.35;
    float edge=d-(.014+.022*punch.x+.02*catMood.x)*tuft*tuft*1.8;
    float a=smoothstep(.007,-.007,edge);
    float deep=sat(-d/.15);
    vec4 plasma=fieldAt(neuralA,field1,16,vec2(lie.x*5.-.7*clock+who,lie.y*7.));
    float strand=.6*noise(vec2(lie.x*7.-.5*clock,lie.y*80.+2.4*plasma.x+who*9.))+.4*noise(vec2(lie.x*15.,lie.y*170.+4.*plasma.y));
    float vein=pow(1.-abs(2.*noise(vec2(lie.x*4.-1.9*clock+who,lie.y*12.+1.4*plasma.z))-1.),12.);
    float rim=exp(-abs(edge)*60.)+.24*exp(-abs(edge)*17.);
    vec3 c=dye[0]*.035+mix(dye[0],dye[1],strand)*(.03+1.05*pow(strand,4.))*(1.-.5*deep);
    c+=mix(dye[1],dye[2],.5)*vein*(.35+.6*punch.y)*(.4+deep);
    c+=mix(dye[1],dye[2],.62)*rim*rimmed*.95;
    return vec4(c*bright*a,a);
  }
  float melt(float down,float body){return max(smoothstep(.12,.42,down),smoothstep(-.06,.0,body));}
  vec4 cathead(vec2 p,out float d){
    float a=catHead.z,co=cos(a),si=sin(a);
    vec2 q=p-catHead.xy;
    q=vec2(co*q.x+si*q.y,-si*q.x+co*q.y);
    d=skull(q);
    vec2 g=catEyes.xy;
    vec3 whisker=vec3(0.);
    // Whiskers are the finest wires of all.
    vec2 m=vec2(abs(q.x-.05*g.x),q.y+.07);
    for(int i=0;i<3;i++){
      float f=float(i)-1.;
      float line_=m.y-f*.026-(m.x-.08)*(f*.3+.1)+.35*sq(m.x-.08)+.006*sin(m.x*60.+9.*clock+f);
      whisker+=mix(dye[1],dye[2],.6)*exp(-abs(line_)*300.)*smoothstep(.08,.12,m.x)*smoothstep(.44,.2,m.x);
    }
    if(d>.1)return vec4(whisker*.8,0.);
    float ang=atan(q.x,q.y+.05),r=length(q);
    vec4 c=fur(d,vec3(r*1.4,ang*.24,1.),8.,1.,1.);
    float in_=smoothstep(.01,-.02,d);
    // Dark inside of the ears.
    vec2 e=vec2(abs(q.x),q.y);
    float cup=corner(e,vec2(.095,.15),mix(vec2(.19,.285),vec2(.28,.165),catMood.x),vec2(.19,.07));
    c.rgb=mix(c.rgb,dye[0]*.08,smoothstep(.01,-.025,cup)*.8);
    // Eyes: gold, slit, wide open in the dark.
    vec2 eye=vec2(abs(q.x-.045*g.x)-.088,q.y-.012-.03*g.y);
    float sx=sign(q.x-.045*g.x);
    float open=catMood.y;
    vec2 lid=vec2(eye.x,eye.y-.22*eye.x);
    float almond=length(vec2(lid.x,lid.y/max(.05,open)))-.062+.9*sq(lid.x)*4.;
    float ball=smoothstep(.006,-.006,almond);
    vec2 pu=eye-vec2(.024*g.x*sx,.016*g.y);
    pu.x=eye.x*sx*1.-.024*g.x;
    float slit=length(vec2(pu.x/mix(.24,.92,catMood.z),pu.y))-.045;
    vec3 gold=mix(vec3(1.,.62,.12),vec3(.75,1.,.3),sat(.5+7.*eye.y))*(1.1+.5*punch.y);
    gold*=.75+.5*noise(vec2(atan(pu.y,pu.x)*9.,3.));
    vec3 look_=mix(vec3(0.),gold,smoothstep(-.008,.008,slit));
    look_+=vec3(1.4)*smoothstep(.014,.006,length(eye-vec2(-.018*sx,.022)));
    c.rgb=mix(c.rgb,vec3(.0),smoothstep(.02,.0,almond)*in_*.85);
    c.rgb=mix(c.rgb,look_*1.25,ball);
    // Nose and mouth.
    vec2 n=q-vec2(.06*g.x,-.062);
    float nose=corner(n,vec2(-.022,.012),vec2(.022,.012),vec2(0.,-.014))-.006;
    c.rgb=mix(c.rgb,mix(vec3(1.,.45,.5),dye[2],.2),smoothstep(.006,-.004,nose));
    vec2 l=vec2(abs(n.x)-.028,n.y+.034);
    float mouth=abs(length(l)-.028)+step(0.,l.y)*.1;
    c.rgb+=mix(dye[1],dye[2],.6)*.9*smoothstep(.008,.002,mouth);
    c.rgb+=whisker*.7*in_;
    c.rgb+=(1.-c.a)*whisker*.8;
    return c;
  }
`;

// Its lines for the shader: x, y, how strong, and which.
function giantFace(span) {
  const lines = giantLines(span);
  const data = new Float32Array(
    lines.flatMap((line, j) =>
      line.flatMap(([x, y]) => [x, y, j < 2 ? 1 : j < 4 ? 0.9 : j > 11 && j < 18 ? 0.5 : 0.62, j]),
    ),
  );
  const texture = new T.DataTexture(data, M, lines.length, T.RGBAFormat, T.FloatType);
  texture.needsUpdate = true;
  return { texture, count: lines.length };
}

function giant(w, count) {
  // Its eyes. The balls on top of the coils are the light in them.
  sheet(
    w,
    2,
    1,
    1,
    /* glsl */ `
    float side=float(idx)*2.-1.;
    float k=stage_.x/.43;
    st=position.xy*2.;
    p=giant.x<=0.?vec3(0.,0.,99.):vec3(side*stage_.x+k*.012*side,${high.toFixed(1)}+k*.004,-.9)+vec3(st*vec2(.27,.17)*k,0.);
    alpha=side;
  `,
    {
      code: 'uniform vec4 giant,stage_;',
      fragmentCode: 'uniform vec4 giant,stage_;',
      order: -1,
      material: { ...additive, depthTest: false },
      fragment: /* glsl */ `
    vec2 q=st*vec2(.27,.17);q.x*=alpha;
    // The same almond as the lids around it.
    float open=giant.y;
    float up=.138*(1.-sq((q.x-.0)/.25))+.12*q.x,down=-.115*(1.-sq((q.x+.01)/.25))+.12*q.x;
    float in_=smoothstep(0.,.012,mix(-.02,up,open)-q.y)*smoothstep(0.,.012,q.y-mix(-.02,down,open));
    q.x-=.045*giant.z*alpha;
    float r=length(q),a=atan(q.y,q.x);
    vec4 iris=fieldAt(neuralA,field1,16,vec2(a*10.2+30.,r*22.-.3*clock));
    float ray=noise(vec2(a*26.+iris.x,r*9.-.6*clock));
    vec3 c=mix(vec3(1.,.42,.06),vec3(.75,1.,.25),smoothstep(.05,.14,r))*(.1+.75*ray*ray+.25*iris.y*iris.y);
    c*=smoothstep(.15,.125,r)*smoothstep(.0,.03,length(vec2(q.x*(2.4+.8*punch.x),q.y))-.085);
    c+=vec3(1.,.55,.15)*.9*bell((r-.13)*50.)*(.5+ray);
    c+=dye[1]*.03;
    gl_FragColor=vec4(c*in_*1.1,smoothstep(.35,1.,giant.x));
  `,
    },
  );
  sheet(
    w,
    count * (M - 1),
    1,
    1,
    /* glsl */ `
    int j=idx/${M - 1},i=idx%${M - 1};
    vec4 u0=texelFetch(faceAt,ivec2(i,j),0),u1=texelFetch(faceAt,ivec2(i+1,j),0);
    float f=float(j),e=giant.x;
    // It grows out of the wire: first the parts next to it.
    float s=float(i)/${M}.;
    float go=smoothstep(0.,1.,1.6*e-.6*fract(f*.31+s*.4));
    vec3 a=vec3(u0.x,mix(${high.toFixed(1)},u0.y,go),-1.),b=vec3(u1.x,mix(${high.toFixed(1)},u1.y,go),-1.);
    a.x=mix(clamp(a.x,-stage_.x,stage_.x)*.9,a.x,go);b.x=mix(clamp(b.x,-stage_.x,stage_.x)*.9,b.x,go);
    if(j>=2&&j<4){
      // Lids.
      float mid=${high.toFixed(1)}-.14;
      a.y=mix(mid,a.y,mix(.06,1.,giant.y));b.y=mix(mid,b.y,mix(.06,1.,giant.y));
    }
    bool hair=j>11&&j<18;
    if(hair){a.y+=.4*s*s*sin(1.7*clock+f);b.y+=.4*sq(s+1./${M}.)*sin(1.7*clock+f);}
    float amp=(.1+.12*punch.x)*(1.+2.*(1.-go));
    a.xy+=amp*vec2(noise(vec2(u0.x*3.1+f,u0.y*3.1+5.*clock))-.5,noise(vec2(u0.x*3.3-6.*clock,u0.y*3.+f))-.5)*2.;
    b.xy+=amp*vec2(noise(vec2(u1.x*3.1+f,u1.y*3.1+5.*clock))-.5,noise(vec2(u1.x*3.3-6.*clock,u1.y*3.+f))-.5)*2.;
    core_=.034*u0.z;
    alpha=smoothstep(0.,.15,e)*u0.z*(.75+.5*lightBand(j%12)+.4*bell(6.*(s-fract(.5*clock+f*.37))));
    if(hair)alpha*=1.-.8*s;
    lay(a,b,.42*u0.z,uv,p);
    if(e<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: stroke + 'uniform highp sampler2D faceAt;uniform vec4 giant,stage_;varying float core_;',
      fragmentCode: 'varying vec4 ends;varying float core_;',
      order: 2,
      material: brightest,
      fragment: glow,
    },
  );
}
