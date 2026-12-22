import * as T from 'three';
import { billboards, noCull, shader, uniform } from '../../world.js';
import { additive, scatter, stageGLSL } from '../stage.js';
import { valleyGLSL } from './lampyris-swarm.js';
import { beast, joints, rigGLSL } from './lampyris-beasts.js';

// Whoever has been seen gets a place among the stars: the same animal, joint
// for joint, as in an old atlas of the sky. Stars first, then the lines from
// one to the next, then a breath of light where its body is.
// Stars as x, y, z on the animal, larger ones with a fourth number.
const charts = {
  stag: [
    `1.22 1.61 0 1;.98 1.8 0;.84 1.86 0 1;.5 1.32 0;.3 1.33 0;-.3 1.27 0;-.74 1.24 0 1;-.88 1 0;.46 .9 0 1;.1 .76 0;-.42 .88 0;
     .33 .44 .115;.37 .03 .11;.33 .44 -.115;.37 .03 -.11 1;-.46 .74 .14;-.71 .5 .12;-.62 .03 .115;-.71 .5 -.12;-.62 .03 -.115 1;
     .62 2.18 .27;.58 2.42 .37;.79 2.83 .33 1;1.08 2.14 .16;.99 2.29 .27;.88 2.58 .43;.62 2.18 -.27;.58 2.42 -.37;.79 2.83 -.33 1;.99 2.29 -.27;.88 2.58 -.43`,
    '0-1 1-2 2-3 3-4 4-5 5-6 6-7 0-8 8-9 9-10 10-6 8-11 11-12 8-13 13-14 7-15 10-15 15-16 16-17 7-18 18-19 2-20 20-21 21-22 2-23 20-24 21-25 2-26 26-27 27-28 26-29 27-30',
    2.96,
  ],
  fox: [
    `.66 .636 0 1;.5 .73 0;.415 .875 .078 1;.415 .875 -.078;.38 .68 0;.18 .54 0;-.1 .54 0;-.38 .51 0 1;-.62 .42 0;-.9 .345 0 1;-1.14 .21 0;-.7 .28 0;
     .32 .34 0;-.1 .31 0;.23 .2 .06;.25 .02 .06 1;.23 .2 -.06;.26 .02 -.06;-.29 .25 .07;-.375 .15 .062;-.33 .02 .06 1;-.375 .15 -.062;-.33 .02 -.06`,
    '0-1 1-2 1-3 2-4 4-5 5-6 6-7 7-8 8-9 9-10 10-11 11-7 0-12 12-13 13-18 12-14 14-15 12-16 16-17 7-18 18-19 19-20 18-21 21-22',
    0.9,
  ],
  hare: [
    `.275 .475 0 1;.2 .57 0;.09 .72 .055;.05 .9 .065 1;.09 .72 -.055;.05 .9 -.065;.08 .47 0;-.02 .4 0;-.18 .3 0 1;-.29 .17 0;-.2 .04 .09;.09 .03 .1 1;.18 .33 0;.15 .13 .055;.18 .02 .055 1`,
    '0-1 1-2 2-3 1-4 4-5 1-6 6-7 7-8 8-9 9-10 10-11 0-12 12-13 13-14 12-11',
    0.93,
  ],
  owl: [
    `-.01 .755 .125 1;.02 .66 0;-.01 .755 -.125 1;.18 .55 .075 1;.18 .55 -.075 1;.19 .47 0;0 .44 .2;0 .44 -.2;-.03 .15 .23;-.03 .15 -.23;-.07 -.08 .14;-.07 -.08 -.14;-.1 -.36 0 1`,
    '0-1 1-2 0-3 2-4 3-5 4-5 1-3 1-4 0-6 2-7 6-8 7-9 8-10 9-11 10-12 11-12 5-10 5-11',
    1.15,
  ],
  heron: [
    `.6 1.41 0 1;.27 1.49 0;-.04 1.4 .02;.17 1.29 0;.29 1.05 0 1;.22 .82 0;-.05 .88 0;-.3 .74 0;-.57 .6 0 1;-.1 .66 0;-.03 .4 .045;.01 0 .045 1;-.03 .4 -.045;.1 .02 -.045`,
    '0-1 1-2 1-3 3-4 4-5 4-6 6-7 7-8 8-9 9-5 9-10 10-11 9-12 12-13',
    1.52,
  ],
};
export const away = 60;

const head = `
${stageGLSL}
${valleyGLSL}
uniform float foot,since,shown;
${rigGLSL}
`;

export class Figure {
  // x, y: where in the sky, tall: how high it stands there, all as seen from
  // over the pond. Heading as on the ground.
  constructor(w, kind, x, y, tall, heading) {
    const model = beast(kind);
    const [dots, lines, high] = charts[kind];
    const n = model.neck,
      g = model.legs,
      size = (tall * away) / high;
    this.top = [x, y];
    this.size = size;
    this.own = {
      neckA: uniform(new T.Vector3(n[0], n[1], n[2])),
      neckB: uniform(new T.Vector3(n[3], n[4], n[5])),
      legsAt: uniform(new T.Vector4(g[0], g[1], g[2], g[3])),
      nod: uniform(new T.Vector4(0, 0, 0, 0)),
      gait: uniform(new T.Vector4(0, 0, 0, 0)),
      fold: uniform(new T.Vector4(0, 0, 0, 0)),
      place: uniform(new T.Vector4(x * away + eyrie[0], eyrie[2] - away, -heading, size)),
      foot: uniform(y * away + eyrie[1] - (tall * away) / 2),
      rear: uniform(0),
      since: uniform(-1),
      shown: uniform(1),
    };
    const uniforms = { ...w.uniforms, ...this.own };
    const body = new T.BufferGeometry();
    for (const [key, by] of [
      ['position', 3],
      ['normal', 3],
      ['bone', 4],
    ])
      body.setAttribute(key, new T.BufferAttribute(model[key], by));
    body.setIndex(new T.BufferAttribute(model.index, 1));
    this.body = noCull(
      body,
      shader(
        uniforms,
        /* glsl */ `
        ${head}
        attribute vec4 bone;
        varying vec3 n,v,loc;
        void main(){
          vec3 p=position;n=normal;loc=position;
          pose(p,n,bone);
          p=stand(p,foot);
          n.xz=turn(place.z)*n.xz;
          v=cameraPosition-p;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }
      `,
        /* glsl */ `
        ${head}
        varying vec3 n,v,loc;
        void main(){
          float edge=pow(1.-abs(dot(normalize(n),normalize(v))),1.6);
          // Engraved: fine lines that follow the round of the body.
          float h=loc.y*(70./${high.toFixed(2)})+loc.x*9.+3.*loc.z;
          float line=smoothstep(.75,.1,abs(fract(h)-.5)*2.)*smoothstep(.9,.2,fwidth(h));
          float come=smoothstep(1.2,3.4,since)*shown;
          vec3 ink=mix(vec3(.30,.50,1.05),dye[1],.22);
          gl_FragColor=vec4(ink*(.06+.42*edge+.07*line)*come*(.75+.45*mass.x),1.);
        }
      `,
        additive,
      ),
      -89,
    );
    const a = [],
      b = [],
      ja = [],
      jb = [],
      trait = [];
    const stars = dots.split(';').map((s) => s.trim().split(/\s+/).map(Number));
    const joint = ([x, y, z]) => {
      const j = joints(kind, x, y, z);
      if (kind === 'stag' && y > 1.84 && z) j.splice(0, 3, 1, 0, 0);
      return j;
    };
    const add = (p, q, ...rest) => {
      a.push(...p.slice(0, 3));
      b.push(...q.slice(0, 3));
      ja.push(...joint(p));
      jb.push(...joint(q));
      trait.push(...rest);
    };
    const pairs = lines.split(' ').map((s) => s.split('-').map(Number));
    pairs.forEach(([i, j], k) => add(stars[i], stars[j], k / pairs.length, 0, 0, k));
    stars.forEach((p, k) => add(p, p, k / stars.length, 1, p[3] ?? 0, k));
    this.chart = noCull(
      billboards(trait.length / 4, { a: [a, 3], b: [b, 3], ja: [ja, 4], jb: [jb, 4], trait: [trait, 4] }),
      shader(
        uniforms,
        /* glsl */ `
        ${head}
        attribute vec3 a,b;
        attribute vec4 ja,jb,trait;
        varying vec2 st;
        varying vec3 paint;
        varying float star;
        vec3 seat(vec3 p,vec4 j){vec3 n=vec3(0.,1.,0.);pose(p,n,j);return stand(p,foot);}
        void main(){
          star=trait.y;st=position.xy;
          float t=position.x*.5+.5;
          vec4 p=viewMatrix*vec4(seat(a,ja),1.),q=viewMatrix*vec4(seat(b,jb),1.);
          float run=.5+.5*sin(1.7*clock-9.*trait.x+trait.w);
          if(star>.5){
            float come=smoothstep(0.,.35,since-.9*trait.x);
            p.xy+=position.xy*(.0125+.0095*trait.z)*-p.z*(1.+.5*glintHit.x+1.6*(1.-come));
            paint=mix(vec3(.78,.90,1.25),dye[2],.3)*(1.6+1.5*trait.z)*come*(.75+.45*run);
          }else{
            float come=smoothstep(0.,.3,since-.6-1.3*trait.x);
            q=mix(p,q,come);
            vec2 way=normalize(q.xy-p.xy+vec2(1e-5));
            p=mix(p,q,t);
            p.xy+=vec2(-way.y,way.x)*position.y*.0030*-p.z;
            paint=mix(vec3(.50,.72,1.2),dye[1],.3)*come*(.55+.35*run+.5*punch.x);
          }
          paint*=shown*step(0.,since);
          gl_Position=projectionMatrix*p;
        }
      `,
        /* glsl */ `
        varying vec2 st;
        varying vec3 paint;
        varying float star;
        void main(){
          float r=dot(st,st);
          vec2 q=abs(st);
          float ray=exp(-26.*min(q.x,q.y))*exp(-4.2*max(q.x,q.y));
          float k=star>.5?1.7*exp(-r*30.)+.12*exp(-r*5.)*smoothstep(1.,.6,r)+.4*ray*smoothstep(1.,.5,r):exp(-5.*st.y*st.y)-.0067;
          gl_FragColor=vec4(paint*max(0.,k),1.);
        }
      `,
        { ...additive, side: T.DoubleSide },
      ),
      -88,
    );
    for (const m of [this.body, this.chart]) {
      m.layers.enable(1);
      m.visible = false;
      w.scene.add(m);
    }
  }
  show(since, shown = 1) {
    this.own.since.value = since;
    this.own.shown.value = shown;
    this.body.visible = this.chart.visible = since >= 0 && shown > 0;
  }
}
// The sky is laid out as one sees it from here, out over the water.
export const eyrie = [0, 10.5, -19];

// Where the stag of light goes when it leaves the water: from A over C to B.
export const flight = 4;
export const flown = (t) => {
  const x = Math.min(1, Math.max(0, t / flight));
  return x * (0.35 + x * (2.15 - 1.5 * x));
};
export const bow = (path, q) =>
  path[0].map((a, i) => (1 - q) ** 2 * a + 2 * q * (1 - q) * path[1][i] + q * q * path[2][i]);
// Sparks from its hooves and its coat hang in the air and come down again.
export function wake(w) {
  w.uniforms.path = uniform([0, 1, 2].map(() => new T.Vector3(0, -99, 0)));
  w.uniforms.leapt = uniform(-1);
  return scatter(
    w,
    900,
    /* glsl */ `
    float r=hash21(vec2(id,4.4)),s=hash21(vec2(id,8.8)),q=u*(.35+u*(2.15-1.5*u));
    float age=leapt-${flight.toFixed(1)}*u;
    p=(1.-q)*(1.-q)*path[0]+2.*q*(1.-q)*path[1]+q*q*path[2];
    float big=1.+4.*q;
    vec3 loose=vec3(r-.5,s-.3,fract(r*17.)-.5);
    p+=loose*big*(1.+.9*age)+vec3(.15*sin(2.*clock+id),1.2-.32*age*age,0.)*big*smoothstep(0.,1.5,age);
    float life=age/(2.2+2.4*s);
    paint=mix(mix(dye[0],dye[1],s),dye[2],exp(-2.*age));
    size=(.05+.05*r)*big;
    alpha=step(0.,age)*sq(max(0.,1.-life))*(.5+.5*sin(9.*clock+40.*r))*1.6;
    if(leapt<0.||life>1.)p=vec3(0.,-99.,0.);
  `,
    {
      order: 13,
      code: 'uniform vec3 path[3];uniform float leapt;',
      fragment:
        'float r2=dot(st,st);gl_FragColor=vec4(paint,(1.5*exp(-r2*26.)+.12*exp(-r2*5.)*smoothstep(1.,.6,r2))*alpha);',
    },
  );
}
