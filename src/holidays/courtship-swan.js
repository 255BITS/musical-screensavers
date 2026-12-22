import * as T from 'three';
import { surface } from '../craft.js';
import { mix, random, smooth, TAU } from '../random.js';
import { color, noCull, shader, uniform } from '../world.js';
import { instances } from './atmosphere.js';
import { fieldsGLSL } from '../neural.js';
import { poses } from './courtship-poses.js';

const { sin, cos, PI } = Math;
const rings = 60,
  sides = 18;

const light = /* glsl */ `
uniform vec3 orb,dawn,down,quill;
uniform float dark;
uniform float flush;
// The moon stands behind them, so the edges are lit and the breast is not.
vec3 lightOn(vec3 n,vec3 v,float thin){
  vec3 L=normalize(orb);
  float back=.5+.5*dot(n,L);
  float rim=pow(1.-abs(dot(n,v)),2.6);
  vec3 c=mix(vec3(.13,.10,.23),vec3(.50,.45,.68),.5+.5*n.y);
  c+=vec3(.26,.20,.27)*max(0.,dot(n,normalize(vec3(-.5,.35,.8))));
  c+=dawn*(1.5*rim*smoothstep(.15,.8,back)+.42*back*back+.55*thin*max(0.,dot(-v,L)));
  // Black feathers are dull until the light slides over them.
  vec3 cool=vec3(.42,.34,.78);
  c+=dark*(cool*2.4*pow(max(0.,dot(n,normalize(v+vec3(-.5,.7,.5)))),9.)+dawn*2.6*rim*smoothstep(.1,.7,back));
  // Lanterns on the water warm what hangs over it.
  c+=vec3(.34,.115,.05)*(.55+flush)*sq(sat(.5-.5*n.y))*exp(-1.1*max(0.,vWorld.y));
  return c;
}
`;
const common = /* glsl */ `
${fieldsGLSL}
#define sat(x) clamp(x,0.,1.)
#define sq(x) ((x)*(x))
varying vec3 vWorld,vNormal2;
`;

// One surface from the breast to the nail of the bill.
function neckGeometry() {
  const at = [],
    tri = [];
  for (let j = 0; j < rings; j++) for (let k = 0; k <= sides; k++) at.push(j, (k / sides) * TAU, 0);
  const n = sides + 1;
  for (let j = 0; j < rings - 1; j++)
    for (let k = 0; k < sides; k++) {
      const i = j * n + k;
      tri.push(i, i + 1, i + n, i + 1, i + n + 1, i + n);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setIndex(tri);
  return g;
}

// A full round body. The wings and the tail give it its outline.
function bodyGeometry() {
  const n = 46,
    m = 34,
    at = [],
    tri = [];
  for (let j = 0; j <= n; j++) {
    const s = 1 - Math.cos((j / n) * PI);
    const x = mix(-1.24, 1.03, s / 2);
    const front = Math.max(0, x - 0.28) / 0.75,
      back = Math.max(0, 0.28 - x) / 1.52;
    const round = Math.sqrt(Math.max(0, 1 - front * front - back ** 2.3));
    const middle = 0.24 + 0.3 * smooth(-0.1, -1.24, x) + 0.05 * front;
    for (let k = 0; k <= m; k++) {
      const a = (k / m) * TAU,
        up = sin(a);
      at.push(x, middle + up * round * (up > 0 ? 0.46 : 0.5), cos(a) * round * 0.5 * (1 - 0.1 * up));
    }
  }
  for (let j = 0; j < n; j++)
    for (let k = 0; k < m; k++) {
      const i = j * (m + 1) + k;
      tri.push(i, i + m + 1, i + 1, i + 1, i + m + 1, i + m + 2);
    }
  const g = surface(new Float32Array(at), tri);
  g.computeVertexNormals();
  return g;
}

// Flight feathers under three rows of coverts on both wings, and a short tail.
function wingGeometry(rng, net) {
  const root = [],
    form = [];
  const add = (u, row, side) => {
    const v = net.sample(rng, 0.15);
    root.push(u, row, side, rng());
    form.push(v[0], v[1], v[2], v[3]);
  };
  for (let j = 0; j < 11; j++) add(j / 10, 4, j % 2 ? 1 : -1);
  for (const side of [-1, 1])
    for (const [row, count] of [
      [0, 21],
      [1, 21],
      [2, 20],
      [3, 18],
    ])
      for (let j = 0; j < count; j++) add((j + 0.5) / count, row, side);
  const g = new T.PlaneGeometry(1, 2, 9, 4);
  g.translate(0.5, 0, 0);
  // Most of the rows go to the tip, which is round.
  const along = g.attributes.position;
  for (let i = 0; i < along.count; i++) along.setX(i, 1 - (1 - along.getX(i)) ** 2.2);
  return instances(g, root.length / 4, { root: [root, 4], form: [form, 4] });
}

let shapes;
const coats = {
  // Down, long quills, bill.
  white: [0xfff3f0, 0xfff3f0, 0xff6a1c],
  black: [0x2b2536, 0xe9ddee, 0xe0202c],
  gray: [0xb5a5aa, 0xb5a5aa, 0x3b3040],
};
export function swan(w, { coat = 'white', young = false } = {}) {
  const rng = random(w.seed ^ (coat === 'white' ? 731 : 517));
  const [down, quill, bill] = coats[coat].map((hex) => color(hex));
  shapes ??= { neck: neckGeometry(), body: bodyGeometry() };
  const root = new T.Group();
  w.scene.add(root);
  const spine = Array.from({ length: rings }, () => new T.Vector4());
  const own = {
    ...w.uniforms,
    spine: uniform(spine),
    down: uniform(down),
    quill: uniform(quill),
    bill: uniform(bill),
    dark: uniform(+(coat === 'black')),
    fan: uniform(0),
    raise: uniform(0),
    fluff: uniform(young ? 1 : 0),
  };
  const neck = shader(
    own,
    /* glsl */ `
    ${common}
    uniform vec4 spine[${rings}];
    varying vec2 at;
    void main(){
      int j=int(position.x);
      vec4 c=spine[j],a=spine[max(j-1,0)],b=spine[min(j+1,${rings - 1})];
      vec3 t=normalize(b.xyz-a.xyz);
      vec3 e=normalize(cross(t,vec3(0.,0.,1.)));
      vec3 n=cross(e,t);
      float s=position.x/${rings - 1}.;
      float cheek=smoothstep(.77,.81,s),beak=smoothstep(.872,.90,s);
      // e points to the underside on the way up and to the crown at the head.
      vec3 round_=cos(position.y)*e*mix(1.,.94,cheek)+sin(position.y)*n*mix(1.,mix(.86,1.12,beak),cheek);
      float r=c.w;
      vec3 p=c.xyz+round_*r;
      vec4 world=modelMatrix*vec4(p,1.);
      vWorld=world.xyz;
      vNormal2=mat3(modelMatrix)*normalize(round_-t*(b.w-a.w)/max(.004,length(b.xyz-a.xyz)));
      at=vec2(s,position.y);
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    /* glsl */ `
    ${common}
    uniform int plumageRow;
    uniform vec3 bill;
    uniform float fluff;
    varying vec2 at;
    ${light}
    void main(){
      // Whoever rises from the lake is hidden up to the water line.
      if(vWorld.y<-.05)discard;
      vec3 v=normalize(cameraPosition-vWorld),n=normalize(vNormal2);
      vec4 g=fieldAt(neuralA,plumageRow,16,vec2(at.x*90.,at.y*4.));
      n=normalize(n+.10*(1.-smoothstep(.78,.86,at.x))*vec3(g.x,g.y,g.z));
      float up=-cos(at.y),side=abs(sin(at.y));
      float mask=smoothstep(.862,.872,at.x+.022*up*(1.-side)+.012*side*(1.-fluff));
      float orange=smoothstep(.888,.894,at.x+.008*up);
      float nail=smoothstep(.985,.99,at.x);
      vec3 c=down*(.93+.10*g.w)*lightOn(n,v,.35);
      vec3 black=vec3(.018,.014,.03)+.35*pow(max(0.,dot(n,normalize(v+vec3(-.3,.8,.4)))),40.);
      c=mix(c,black,mask);
      vec3 horn=bill*(.30+.75*lightOn(n,v,.2))+.35*pow(max(0.,dot(n,normalize(v+vec3(-.3,.8,.4)))),24.);
      horn*=1.-.75*exp(-sq((abs(sin(at.y))-.93)*9.)*4.)*step(.905,at.x);
      c=mix(c,horn,orange*(1.-nail));
      // The eye sits at the end of the black.
      vec2 eye=vec2((at.x-.852)*95.,(abs(sin(at.y))>.0?(asin(clamp(-cos(at.y),-1.,1.))-.32)*3.4:9.));
      float d=length(eye);
      c=mix(c,vec3(.012,.008,.02),1.-smoothstep(.8,1.,d));
      c+=vec3(1.1,1.,.9)*(1.-smoothstep(.16,.3,length(eye-vec2(-.2,.35))));
      gl_FragColor=vec4(c,1.);
    }`,
  );
  const body = shader(
    own,
    /* glsl */ `
    ${common}
    varying vec3 loc;
    void main(){
      loc=position;
      vec4 world=modelMatrix*vec4(position,1.);
      vWorld=world.xyz;
      vNormal2=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    /* glsl */ `
    ${common}
    uniform int plumageRow;
    uniform float fluff;
    varying vec3 loc;
    ${light}
    void main(){
      // Whoever rises from the lake is hidden up to the water line.
      if(vWorld.y<-.05)discard;
      vec3 v=normalize(cameraPosition-vWorld),n=normalize(vNormal2);
      // Soft contour feathers, none quite like the next. Only their hems show.
      vec2 at=vec2(-loc.x*8.,atan(loc.z,loc.y-.26)*5.);
      vec4 g=fieldAt(neuralA,plumageRow,16,at*.45+3.);
      at+=.32*g.xy;
      at.x+=.5*mod(floor(at.y),2.);
      vec2 f=fract(at)-vec2(0.,.5);
      float edge=f.x-(.92-1.3*f.y*f.y);
      float hem=smoothstep(-.42,-.03,edge)*smoothstep(.10,.0,edge);
      float barb=sin((f.x-abs(f.y)*.8)*58.+6.*g.z);
      vec4 g2=fieldAt(neuralA,plumageRow,16,at*vec2(3.5,7.)+1.7*g.xy);
      n=normalize(n+fluff*.30*g2.xyz+(1.-fluff)*.06*vec3(-hem,.3*hem,f.y)+(.08+.10*fluff)*g.xyz);
      vec3 c=down*(.92+.05*g.w+(1.-fluff)*((.09+.5*dark)*hem+.012*barb)+fluff*(.07*g.z+.17*g2.w));
      c*=lightOn(n,v,.25+.35*fluff);
      c*=.62+.38*smoothstep(.0,.34,vWorld.y);
      gl_FragColor=vec4(c,1.);
    }`,
  );
  const wing = shader(
    own,
    /* glsl */ `
    ${common}
    attribute vec4 root,form;
    uniform float fan,raise,clock,fluff;
    uniform vec4 sound;
    varying vec3 st;
    varying float row;
    void main(){
      float u=root.x,k=root.y,s=root.z,a=position.x,b=position.y;
      row=k;
      float tail=step(3.5,k),open=fan*(1.-.35*fluff);
      // Folded, the feathers rise from the flank and bend back into one round
      // sail. The low ones lie on the water line, the high ones arch.
      vec2 rest=vec2(.60-.36*u+.02*k,.20+.44*u+.05*open*u);
      float wrist=smoothstep(0.,.3,u);
      float lie=.02+1.35*u*mix(.42,1.,open);
      float len=(k<.5?1.22+.10*u:k<1.5?.88+.04*u:k<2.5?.58:.32)*mix(.62,1.,wrist);
      // Raised, the arm goes up to the wrist and the long quills spread from it.
      float arm=min(1.,u/.62),hand=max(0.,(u-.62)/.38);
      vec2 up=mix(vec2(.34,.44),vec2(.02,1.02),smoothstep(0.,.55,arm));
      up=mix(up,vec2(.36,1.52),smoothstep(.4,1.,arm))+hand*vec2(.10,.12);
      float fly=mix(-.12,.62,arm)+.98*hand-.10*max(0.,-s);
      float reach=(k<.5?.90+.12*arm+.44*sin(1.9*hand):k<1.5?.60+.16*hand:k<2.5?.40+.08*hand:.24);
      float beat=.5+.5*sin(clock*2.6+1.4*s*.2);
      float q=raise*(1.-tail);
      q=smoothstep(0.,1.,clamp(q*1.35-.35*(1.-u),0.,1.));
      fly+=.24*(beat-.5)*(.4+u)*raise;
      up.y+=.10*(beat-.5)*arm*raise;
      vec2 r=mix(rest,up,q);
      len=mix(len,reach,q)*(1.+.018*form.x)*(1.-.25*fluff);
      float lift=mix(lie,fly,q)+.018*form.z+.03*sin(clock*1.7+u*4.+root.w*2.)*(.4+open);
      float curl=mix(-.10-1.02*lie,.30+.25*hand,q)+.02*form.w+.06*sound.y;
      float wide=mix(k<.5?.19:k<1.5?.165:k<2.5?.14:.115,k<.5?.125:k<1.5?.115:k<2.5?.105:.095,q)
        *(1.+.04*form.y)*mix(.7,1.,wrist);
      float z=mix(.52-.20*u,.20-.05*u,q);
      // The tail is a small fan behind the wings.
      if(tail>.5){
        float w=2.*u-1.;
        r=vec2(-1.02+.05*abs(w),.60);lift=.38-.10*abs(w)+.05*open;len=.42-.09*abs(w);curl=-.35;wide=.085;z=.17*abs(w);
      }
      curl=curl<0.?min(curl,-.02):max(curl,.02);
      float e=lift+curl*a;
      vec2 along=vec2(-(sin(e)-sin(lift)),-cos(e)+cos(lift))/curl*len;
      vec2 across=vec2(sin(e),cos(e));
      float shape=wide*sqrt(max(0.,1.-pow(a,mix(2.1,3.8,q))))*mix(.6,1.,smoothstep(0.,.3,a));
      vec3 p=vec3(r+along+across*b*shape,z);
      // Folded wings close over the back. Feathers are laid like slates.
      float in_=mix(.05*sin(3.1416*a)-.20*a*a,-.05*a,q);
      p.z=(p.z+(1.-tail)*(in_+.026*k-.045*u+.012*b*(1.-q))-.03*b*b)*s;
      vec3 n=vec3(.35*b*across.x,.35*b*across.y+.25*(1.-q),1.);
      n.xy+=across*.07*form.z;
      n.z*=s;
      st=vec3(a,b,root.w);
      vec4 world=modelMatrix*vec4(p,1.);
      vWorld=world.xyz;
      vNormal2=mat3(modelMatrix)*normalize(n);
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    /* glsl */ `
    ${common}
    varying vec3 st;
    varying float row;
    uniform float raise;
    ${light}
    void main(){
      // Whoever rises from the lake is hidden up to the water line.
      if(vWorld.y<-.05)discard;
      vec3 v=normalize(cameraPosition-vWorld),n=normalize(vNormal2);
      if(dot(n,v)<0.)n=-n;
      float barb=sin((st.x*1.6-abs(st.y)*.35)*95.);
      float shaft=exp(-abs(st.y)*22.);
      float hem=smoothstep(.70,1.,max(abs(st.y),st.x));
      // Quills are dark where they grow, or they peep out before the wing.
      float pale=step(row,.5)*smoothstep(.2,.5,st.x);
      vec3 own=mix(down,quill,pale*smoothstep(.1,.6,raise));
      vec3 c=own*(.84+.03*barb+.08*shaft+(.12+.4*dark)*hem)*(.92+.08*st.z);
      c*=lightOn(n,v,.5);
      // Every feather shades the one it lies on.
      c*=mix(row>2.5?.92:.62,1.,smoothstep(.02,.5,st.x))*(1.-.06*step(.5,row)*(1.-hem));
      // The moon shines through a raised wing, where only one vane is in its way.
      float moon=pow(max(0.,dot(-v,normalize(orb))),5.);
      float web=mix(.35,1.,smoothstep(-.5,.1,st.y))*(1.-.75*shaft)*mix(.35,1.,smoothstep(.05,.6,st.x))/(1.+.55*min(row,3.));
      vec3 through=mix(down*3.,quill,mix(step(row,.5),pale,dark))*dawn*vec3(1.45,.66,.36)*web*(.80+.07*barb+.35*hem);
      c=mix(c,c*.26+through*mix(1.,.8,dark),.95*raise*moon*step(row,3.5));
      gl_FragColor=vec4(c,1.);
    }`,
    { side: T.DoubleSide },
  );
  root.add(noCull(shapes.body, body), noCull(shapes.neck, neck));
  root.add(noCull(wingGeometry(rng, w.models.nets.plumage), wing));

  const path = new T.CatmullRomCurve3(
    poses.rest.map(() => new T.Vector3()),
    false,
    'centripetal',
  );
  const point = new T.Vector3();
  // A cygnet has the same neck, short and thick.
  const short = young ? 0.62 : 1,
    stout = young ? 1.35 : 1;
  return {
    root,
    fan: own.fan,
    raise: own.raise,
    // heart and bow go from 0 to 1, glance turns the head aside.
    trace(heart, bow, glance = 0, reach = 0) {
      path.points.forEach((p, i) => {
        const s = i / 9;
        let x = poses.rest[i][0] + 0.09 * reach * s * s,
          y = poses.rest[i][1] - 0.12 * reach * s * s;
        x = mix(x, poses.heart[i][0], heart);
        y = mix(y, poses.heart[i][1], heart);
        x = mix(x, poses.bow[i][0], bow);
        y = mix(y, poses.bow[i][1], bow);
        const still = (1 - heart) * (1 - bow);
        p.set(x, 0.2 + (y - 0.2) * mix(short, 1, Math.max(heart, bow)), glance * still * 0.34 * s ** 3);
      });
      path.updateArcLengths();
      for (let j = 0; j < rings; j++) {
        const s = j / (rings - 1);
        path.getPointAt(s, point);
        const neck = 0.088 + 0.2 * (1 - smooth(0, 0.34, s));
        const head = 0.135 * Math.exp(-(((s - 0.842) / 0.042) ** 2) * 0.9);
        const knob = 0.02 * Math.exp(-(((s - 0.884) / 0.012) ** 2));
        const beak =
          mix(0.082, 0.038, smooth(0.885, 0.985, s)) * Math.sqrt(Math.max(0, 1 - smooth(0.975, 1, s)));
        const r = mix(
          Math.max(neck * stout, head * (young ? 1.25 : 1)),
          beak + knob,
          smooth(0.865, 0.895, s),
        );
        spine[j].set(point.x, point.y, point.z, r);
      }
    },
  };
}
