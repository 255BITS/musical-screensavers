import * as T from 'three';
import { mix } from '../random.js';

// Wings as fans from their hinge. s runs from the hinge to the edge, t along
// the edge, from the front of the wing round to the body. x points away from
// the body, y to the head.
const kinds = [
  // A monarch.
  {
    fore: '.2 .5 1.4 1.75 3 2.8 4.25 3.15 4.75 2.8 4.5 2 4 1.05 3.6 .2 2.6 -.3 1.2 -.3 .2 -.2',
    hind: '.2 .3 1.6 .35 2.9 0 3.5 -.7 3.5 -1.6 3 -2.45 2.2 -3 1.35 -2.85 .7 -2 .25 -.9',
  },
  // Broad and round, all shine.
  {
    fore: '.2 .5 1.5 1.9 3 2.85 4.2 3 4.75 2.4 4.75 1.5 4.35 .6 3.7 -.1 2.6 -.45 1.2 -.4 .2 -.2',
    hind: '.2 .3 1.7 .3 3.1 0 3.75 -.75 3.75 -1.75 3.2 -2.6 2.35 -3.05 1.4 -2.8 .75 -1.95 .25 -.9',
  },
  // A swallowtail.
  {
    fore: '.2 .5 1.4 1.85 2.9 3 4.2 3.5 4.85 3.35 4.5 2.4 3.9 1.2 3.4 .15 2.4 -.3 1.2 -.3 .2 -.2',
    hind: '.2 .3 1.5 .3 2.7 0 3.25 -.6 3.2 -1.45 2.85 -2.2 2.6 -2.75 2.65 -3.7 2.45 -4.3 2.1 -4.1 2.05 -3.2 1.5 -2.75 .75 -1.95 .25 -.9',
  },
];
// Between which places on the edge the spots sit: from the tip to the back.
const edges = [
  [0.44, 0.75],
  [0.3, 0.72],
];

const table = (text) => text.split(' ').map(Number);
function edge(points, t) {
  const n = points.length / 2,
    k = Math.min(t * (n - 1), n - 1.0001),
    i = Math.floor(k),
    f = k - i;
  const at = (j, c) => points[2 * Math.min(n - 1, Math.max(0, j)) + c];
  return [0, 1].map((c) => {
    const [a, b, d, e] = [-1, 0, 1, 2].map((j) => at(i + j, c));
    return (
      0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f ** 3)
    );
  });
}

export class Wings {
  constructor(kind) {
    this.kind = kind;
    this.lines = [kinds[kind].fore, kinds[kind].hind].map(table);
  }
  // A place on the flat wing.
  at(wing, s, t) {
    const [x, y] = edge(this.lines[wing], t);
    return [0.12 + s * x, (wing ? -0.05 : 0.3) + s * y];
  }
  // Where ball i of the row sits: up the edge of one side, over the head and
  // down the other, so that the colors of the row run round the wings.
  spot(i) {
    const side = i < 12 ? -1 : 1,
      k = i < 12 ? i : 23 - i,
      wing = k < 5 ? 1 : 0;
    const f = wing ? (4 - k) / 4 : (11 - k) / 6;
    const s = wing ? 0.86 : 0.88,
      t = mix(...edges[wing], f),
      [x, y] = this.at(wing, s, t);
    return { side, x, y, s, t, wing, size: (wing ? 0.2 : 0.215) * (1 - 0.12 * Math.abs(f - 0.5)) };
  }
  geometry(across, along) {
    const position = [],
      look = [],
      index = [];
    for (let wing = 0; wing < 2; wing++) {
      const from = position.length / 3;
      for (let j = 0; j <= along; j++)
        for (let i = 0; i <= across; i++) {
          const s = i / across,
            t = j / along;
          position.push(...this.at(wing, s, t), wing ? -0.03 : 0.03);
          look.push(s, t, wing);
        }
      for (let j = 0; j < along; j++)
        for (let i = 0; i < across; i++) {
          const a = from + j * (across + 1) + i,
            b = a + across + 1;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    g.setAttribute('look', new T.Float32BufferAttribute(look, 3));
    g.setIndex(index);
    return g;
  }
}

// How far a wing is raised at a distance x from the body: the tip follows late.
export const lift = (x, wing, phase, open) =>
  mix(1.38, 0.24, open) + open * 0.62 * Math.sin(phase - 0.17 * x - 0.35 * wing);

// The same place when it is folded into a leaf: a fan from the stalk, with a
// point where the front of the wing was. The hind wing is a smaller leaf.
const blade = [
  [1.02, 4.3, 0.5],
  [0.5, 3.2, 0.46],
];
export function leaf(wing, s, t) {
  const [axis, long, wide] = blade[wing];
  const a = 2 * t - 1,
    r = s * long * (1 - Math.abs(a)) ** 0.56;
  return [0.12 + r * Math.sin(axis + a * wide), 0.7 - r * Math.cos(axis + a * wide)];
}

export const wingGLSL = /* glsl */ `
vec2 leafAt(vec3 look,out vec2 blade){
  vec3 b=look.z<.5?vec3(${blade[0].map((x) => x.toFixed(2)).join()}):vec3(${blade[1].map((x) => x.toFixed(2)).join()});
  float a=2.*look.y-1.,r=look.x*pow(1.-abs(a),.56);
  blade=vec2(r*sin(a*b.z)/.27,r*cos(a*b.z));
  return vec2(.12+r*b.y*sin(b.x+a*b.z),.7-r*b.y*cos(b.x+a*b.z));
}
float raised(float x,float wing,float phase,float open){
  return mix(1.38,.24,open)+open*.62*sin(phase-.17*x-.35*wing);
}
// Which ball of the row a place on the edge belongs to, 0..1.
float rowOf(vec3 look,float side){
  float k=look.z<.5?11.-6.*clamp((look.y-${edges[0][0]})/${edges[0][1] - edges[0][0]},-.3,1.):
    4.-4.*clamp((look.y-${edges[1][0]})/${edges[1][1] - edges[1][0]},0.,1.1);
  return clamp((side<0.?k:23.-k)/23.,0.,1.);
}
vec3 wingPaint(vec3 look,float side,vec2 flat2,float kind,float shine,float gather){
  float s=look.x,t=look.y;
  bool fore=look.z<.5;
  // The colors of the edge flow in to the body.
  vec3 c=hueOf(mix(side<0.?.42:.58,rowOf(look,side),smoothstep(.05,.8,s)));
  float n=fore?9.:8.,wave=abs(fract(t*n)-.5);
  float rim=.8-.045*cos(tau*t*n)*step(.2,t);
  vec3 bright=c*1.25+vec3(.12,.1,.05);
  if(kind<.5){
    // Panes between dark leads.
    c=mix(bright,c*.75,smoothstep(.2,.8,s));
  }else if(kind<1.5){
    c=mix(c*.55,bright*1.15,smoothstep(.12,.55,s));
    c+=c*shine*1.5;
  }else{
    c=mix(bright,c,smoothstep(.3,.7,s));
    c=mix(c,vec3(1.,.93,.72),.75*bell((s-.6-.02*sin(t*40.))*15.));
  }
  // A great eye.
  vec2 e=flat2-(fore?vec2(3.15,1.95):vec2(2.3,-1.35));
  float eye=length(e*vec2(1.,1.12));
  if(kind>.5||!fore){
    float big=kind<.5?.36:kind<1.5?.4:.52;
    vec3 iris=mix(vec3(.02,.03,.08),hueOf(fract(rowOf(look,side)+.5))*1.3,smoothstep(.5,.62,eye/big));
    iris=mix(iris,vec3(1.,.9,.6),smoothstep(.74,.82,eye/big));
    iris=mix(iris,vec3(.015,.012,.02),smoothstep(.93,1.,eye/big));
    iris+=vec3(.9,.95,1.)*smoothstep(.09,.05,length(e-vec2(-.1,.1)));
    c=mix(c,iris,smoothstep(big*1.12,big*1.06,eye));
  }
  vec3 dark=vec3(.016,.012,.02);
  float lead=(kind<.5?.055:.022)*(.6+.8*s);
  float width=wave*s*(fore?6.6:5.)/n;
  float vein=smoothstep(lead,lead*.45,(.5*s*(fore?6.6:5.)/n)-width)*smoothstep(.3,.42,s);
  vein=max(vein,smoothstep(.035,.0,min(t,1.-t))*step(kind,.5));
  c=mix(c,dark,vein*.94);
  // The dark hem that holds the row, with a line of small pearls outside it.
  float hem=smoothstep(rim-.03,rim+.02,s);
  if(t<.2)hem=smoothstep(.93,.97,s);
  c=mix(c,dark+c*.05,hem);
  vec2 bead=vec2((fract(t*n*2.)-.5)*(fore?.5:.42),(s-.965)*4.);
  c+=vec3(1.,.95,.85)*.8*smoothstep(.075,.04,length(bead))*step(.3,t)*step(t,.86);
  // Hair at the root, dust of scales everywhere.
  c=mix(c,hueOf(side<0.?.42:.58)*.12+dark,smoothstep(.17,.03,s));
  c*=.86+.28*noise(flat2*vec2(38.,38.));
  return c*(1.+gather);
}
`;
