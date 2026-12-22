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
uniform vec3 orb,dawn,down;
uniform float flush;
// The moon stands behind them, so the edges are lit and the breast is not.
vec3 lightOn(vec3 n,vec3 v,float thin){
  vec3 L=normalize(orb);
  float back=.5+.5*dot(n,L);
  float rim=pow(1.-abs(dot(n,v)),2.6);
  vec3 c=mix(vec3(.13,.10,.23),vec3(.50,.45,.68),.5+.5*n.y);
  c+=vec3(.26,.20,.27)*max(0.,dot(n,normalize(vec3(-.5,.35,.8))));
  c+=dawn*(1.5*rim*smoothstep(.15,.8,back)+.42*back*back+.55*thin*max(0.,dot(-v,L)));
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

function bodyGeometry() {
  const n = 46,
    m = 30,
    at = [],
    tri = [];
  for (let j = 0; j <= n; j++) {
    const s = j / n;
    const x = -1.5 + 2.52 * s;
    const middle = mix(0.63, 0.27, smooth(0, 0.42, s)) + 0.06 * smooth(0.7, 1, s);
    const round = Math.sqrt(Math.max(0, 1 - Math.max(0, (s - 0.66) / 0.34) ** 2));
    const high = (0.02 + 0.49 * smooth(0, 0.56, s) ** 0.75) * round;
    const broad = (0.05 + 0.47 * smooth(0, 0.55, s) ** 0.75) * round;
    for (let k = 0; k <= m; k++) {
      const a = (k / m) * TAU;
      // A keel below, a flat back.
      const y = sin(a) * high * (sin(a) > 0 ? 0.92 : 1.1);
      at.push(x, middle + y, cos(a) * broad * (1 - 0.12 * sin(a)));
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

// Long quills over three rows of coverts, on both wings.
function wingGeometry(rng, net) {
  const root = [],
    form = [];
  for (const side of [-1, 1])
    for (const [row, count] of [
      [0, 15],
      [1, 15],
      [2, 13],
      [3, 11],
    ])
      for (let j = 0; j < count; j++) {
        const v = net.sample(rng, 0.15);
        root.push((j + 0.5) / count, row, side, rng());
        form.push(v[0], v[1], v[2], v[3]);
      }
  const g = new T.PlaneGeometry(1, 2, 7, 4);
  g.translate(0.5, 0, 0);
  return instances(g, root.length / 4, { root: [root, 4], form: [form, 4] });
}

let shapes;
export function swan(w, { side = 1, young = false } = {}) {
  const rng = random(w.seed ^ (side < 0 ? 731 : 517));
  shapes ??= { neck: neckGeometry(), body: bodyGeometry() };
  const root = new T.Group();
  w.scene.add(root);
  const spine = Array.from({ length: rings }, () => new T.Vector4());
  const own = {
    ...w.uniforms,
    spine: uniform(spine),
    down: uniform(color(young ? 0x8d7f88 : side < 0 ? 0xfff3f0 : 0xf4f1ff)),
    bill: uniform(color(young ? 0x3b3040 : 0xff6a1c)),
    fan: uniform(0),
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
      vec3 v=normalize(cameraPosition-vWorld),n=normalize(vNormal2);
      // Small feathers lie like tiles, each over the root of the one behind.
      vec2 q=vec2(-loc.x*mix(9.,15.,smoothstep(-.4,.9,loc.x)),atan(loc.z,loc.y-.26)*8.);
      q.x+=.5*mod(floor(q.y),2.);
      vec4 g=fieldAt(neuralA,plumageRow,16,q*.7+3.);
      vec2 f=fract(q)-vec2(0.,.5);
      float edge=f.x-(.95-1.5*f.y*f.y);
      float tile=smoothstep(-.35,-.02,edge)*(1.-smoothstep(.0,.1,edge));
      n=normalize(n+(1.-fluff)*.11*vec3(-tile,.3*tile,f.y)+.1*g.xyz);
      vec3 c=down*(.90+.10*g.w+.05*tile*(1.-fluff));
      c*=lightOn(n,v,.2);
      c*=.62+.38*smoothstep(.0,.34,vWorld.y);
      gl_FragColor=vec4(c,1.);
    }`,
  );
  const wing = shader(
    own,
    /* glsl */ `
    ${common}
    attribute vec4 root,form;
    uniform float fan,clock,fluff;
    uniform vec4 sound;
    varying vec3 st;
    varying float row;
    void main(){
      float u=root.x,k=root.y,s=root.z,a=position.x,b=position.y;
      row=k;
      float open=fan*(1.-.35*fluff);
      // From the wrist by the breast back along the flank.
      float rise=.15+.16*open;
      vec3 r=vec3(.52-1.02*u,.50+rise*sin(3.1416*min(1.,.18+.62*u))*(1.-.45*u),.40-.10*u);
      // Round the wrist: the first feathers are small and lie lower.
      float wrist=smoothstep(0.,.32,u);
      r.y-=.05*k+.10*(1.-wrist);
      r.x+=.035*k-.05*(1.-wrist)*(3.-k)*.6;
      r.z-=.05*(1.-wrist);
      float len=(k<.5?.78+.30*u:k<1.5?.56+.18*u:k<2.5?.40:.27)*(1.+.09*form.x)*(1.-.25*fluff);
      float wide=(k<.5?.095:k<1.5?.088:.078)*(1.+.1*form.y)*mix(.7,1.,wrist);
      len*=mix(.62,1.,wrist);
      // The quills of a courting bird stand up like sails.
      float lift=mix(-.12+.20*u,.30+.78*u,open)-.10*k*(1.-.6*open)+.10*form.z;
      lift+=.05*sin(clock*1.7+u*4.+root.w*2.)*(.4+open);
      float curl=mix(.18,.85,open)*(.7+.5*u)+.12*form.w+.10*sound.y;
      float e=lift+curl*a;
      vec2 along=vec2(-(sin(e)-sin(lift)),-cos(e)+cos(lift))/curl*len;
      vec2 across=vec2(sin(e),cos(e));
      float shape=wide*sqrt(max(0.,1.-pow(a,5.)))*mix(.55,1.,smoothstep(0.,.3,a));
      vec3 p=vec3(r.xy+along+across*b*shape,r.z);
      float out_=.13*sin(3.1416*min(1.,a*.8+.1))-.16*a*a*(1.+open)+.026*k+.012*root.w-.03*b*b;
      p.z=(p.z+out_)*s;
      vec3 n=vec3(.35*b*across.x,.35*b*across.y+.25,1.);
      n.xy+=across*.18*form.z;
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
    ${light}
    void main(){
      vec3 v=normalize(cameraPosition-vWorld),n=normalize(vNormal2);
      if(dot(n,v)<0.)n=-n;
      float barb=sin((st.x*1.6-abs(st.y)*.35)*95.);
      float shaft=exp(-abs(st.y)*22.);
      float hem=smoothstep(.72,1.,max(abs(st.y),st.x));
      vec3 c=down*(.80+.03*barb+.10*shaft+.24*hem)*(.86+.12*st.z);
      c*=lightOn(n,v,.9+.5*hem);
      // Every feather shades the one it lies on.
      c*=mix(.50,1.,smoothstep(.02,.45,st.x))*(1.-.10*step(.5,row)*(1.-hem));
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
