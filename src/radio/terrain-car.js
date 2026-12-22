import * as T from 'three';
import { uniform } from '../world.js';
import { additive, batch, sheet } from './stage.js';
import { landGLSL } from './terrain-land.js';

// A small round car with its luggage on the roof. z runs forward.
const ball = (p, c, r) => {
  const k = Math.hypot((p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]);
  return (k - 1) * Math.min(...r);
};
const join = (a, b, k) => Math.min(a, b) - (Math.max(k - Math.abs(a - b), 0) / k) ** 2 * k * 0.25;
function body(p) {
  const s = [Math.abs(p[0]), p[1], p[2]];
  const q = [
    Math.max(s[0] - 0.26, 0),
    Math.max(Math.abs(p[1] - 0.42) - 0.08, 0),
    Math.max(Math.abs(p[2]) - 0.72, 0),
  ];
  let d = Math.hypot(...q) - 0.17;
  d = join(d, ball(p, [0, 0.46, 0.6], [0.36, 0.24, 0.46]), 0.12);
  d = join(d, ball(p, [0, 0.46, -0.62], [0.36, 0.27, 0.42]), 0.12);
  d = join(d, ball(p, [0, 0.62, -0.08], [0.42, 0.44, 0.6]), 0.07);
  for (const z of [0.6, -0.6]) d = join(d, ball(s, [0.42, 0.34, z], [0.16, 0.24, 0.32]), 0.05);
  return d;
}
const kinds = { paint: 0, rubber: 1, hub: 2, case: 3, strap: 4, chrome: 5 };

function build() {
  const position = [],
    normal = [],
    kind = [],
    index = [];
  const push = (g, k, [x, y, z], shape) => {
    const from = position.length / 3,
      { position: p, normal: n } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      const v = shape ? shape(p.getX(i), p.getY(i), p.getZ(i)) : [p.getX(i), p.getY(i), p.getZ(i)];
      position.push(v[0] + x, v[1] + y, v[2] + z);
      if (shape) {
        const e = 0.004,
          d = body(v);
        const m = [0, 1, 2].map((j) => body(v.map((q, l) => (l === j ? q + e : q))) - d);
        const l = Math.hypot(...m);
        normal.push(...m.map((q) => q / l));
      } else normal.push(n.getX(i), n.getY(i), n.getZ(i));
      kind.push(k);
    }
    for (const i of g.index.array) index.push(from + i);
    g.dispose();
  };
  push(new T.SphereGeometry(1, 56, 40), kinds.paint, [0, 0, 0], (x, y, z) => {
    const c = [0, 0.48, 0];
    let r = 1.6;
    for (let i = 0; i < 26; i++) r -= 0.85 * body([x * r, c[1] + y * r, z * r]);
    return [x * r, c[1] + y * r, z * r];
  });
  for (const x of [-1, 1])
    for (const z of [0.6, -0.6]) {
      push(new T.CylinderGeometry(0.21, 0.21, 0.15, 24).rotateZ(Math.PI / 2), kinds.rubber, [
        0.44 * x,
        0.21,
        z,
      ]);
      push(new T.SphereGeometry(0.11, 14, 8).scale(0.4, 1, 1), kinds.hub, [0.52 * x, 0.21, z]);
    }
  push(new T.BoxGeometry(0.52, 0.2, 0.62), kinds.case, [0, 1.2, -0.1]);
  push(new T.BoxGeometry(0.4, 0.15, 0.36), kinds.case, [0.03, 1.37, -0.12]);
  for (const z of [-0.28, 0.08]) push(new T.BoxGeometry(0.55, 0.23, 0.05), kinds.strap, [0, 1.2, z]);
  for (const z of [0.98, -0.96])
    push(new T.CylinderGeometry(0.045, 0.045, 0.74, 10).rotateZ(Math.PI / 2), kinds.chrome, [0, 0.3, z]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.setAttribute('kind', new T.Float32BufferAttribute(kind, 1));
  g.setIndex(index);
  return g;
}

export function car(w) {
  Object.assign(w.uniforms, {
    carTurn: uniform(new T.Matrix3()),
    carAt: uniform(new T.Vector3()),
    rolling: uniform(0),
  });
  const code = landGLSL + 'uniform mat3 carTurn;uniform vec3 carAt;uniform float rolling;';
  batch(
    w,
    build(),
    1,
    /* glsl */ `
    vec3 q=position,m=normal;
    own=position;k=kind;
    if(kind>.5&&kind<2.5){
      vec3 c=vec3(0.,.21,sign(position.z)*.6);
      q-=c;q.yz=turn(-rolling)*q.yz;m.yz=turn(-rolling)*m.yz;
      own=q;q+=c;
    }else q.y+=.02*sin(rolling*1.7)+.03*punch.x;
    lies=carAt+carTurn*q;facing=carTurn*m;
    p=lies;p.x*=hand;
  `,
    {
      code: code + 'attribute float kind;varying vec3 own,lies,facing;varying float k;',
      fragmentCode: code + 'varying vec3 own,lies,facing;varying float k;',
      fragment: /* glsl */ `
    vec3 n=normalize(facing),v=normalize(cameraPosition*vec3(hand,1.,1.)-lies),r=reflect(-v,n);
    float px=length(fwidth(own))*.6,edge=pow(1.-sat(dot(n,v)),4.),day=1.-night;
    vec3 sky=mix(mist*.5,skyHigh*1.5,smoothstep(-.1,.6,r.y))*(.2+.8*day);
    sky=mix(sky,patches[0]*.15,smoothstep(.05,-.2,r.y));
    sky+=moonlight*1.3*smoothstep(.9,.97,dot(r,normalize(KEY)))*(.05+.95*day);
    int kind=int(k+.5);
    vec3 c,light=vec3(0.);
    if(kind==0){
      c=vec3(.78,.05,.045);
      // The waist is cream, as on the old ones.
      c=mix(c,patches[5]*1.05,smoothstep(-px,px,own.y-.6)*smoothstep(px,-px,own.y-1.06)*0.+smoothstep(px,-px,abs(own.y-.57)-.022));
      float x=abs(own.x),z=own.z+.08;
      float wind=max(abs(own.y-.8+.0)-.13+.05*sq(x*2.),x-.31);
      float glass=smoothstep(px,-px,wind)*step(.32,abs(z));
      float side_=max(abs(own.y-.8)-.12,abs(abs(z+.0)-.2)-.165+.35*max(0.,own.y-.78));
      glass=max(glass,smoothstep(px,-px,side_)*step(.27,x));
      vec3 paint_=lit(c,lies,n,.9,1.)+sky*(.12+.6*edge);
      // Somebody has the light on inside.
      vec3 pane=vec3(.02,.025,.05)+sky*(.35+.6*edge)+vec3(1.,.55,.2)*.28;
      c=mix(paint_,pane,glass);
      float lampy=length(vec2(x-.29,own.y-.45));
      if(own.z>.8){
        light=vec3(1.,.8,.48)*smoothstep(px,-px,lampy-.095)*(2.6+punch.x);
        c=mix(c,vec3(.6),smoothstep(px,-px,abs(lampy-.11)-.018));
        // It has a face, too: a small smile of a grille.
        float grin=smoothstep(px,-px,abs(own.y-.35-.5*x*x)-.014)*step(x,.2);
        c=mix(c,vec3(.7,.7,.75)*(.3+day),grin);
      }else if(own.z<-.8)light=vec3(1.,.05,.03)*smoothstep(px,-px,lampy-.075)*(1.2+2.4*punch.x);
    }else if(kind==1)c=lit(vec3(.03,.03,.04),lies,n,.7,1.);
    else if(kind==2)c=lit(vec3(.75,.72,.66),lies,n,.9,1.)+sky*.4;
    else if(kind==3){
      c=own.y>1.3?patches[0]:vec3(.36,.18,.08);
      c=lit(c*(.85+.15*step(.5,fract(own.y*20.))),lies,n,.95,1.);
    }else if(kind==4)c=lit(vec3(.8,.66,.42),lies,n,.95,1.);
    else c=sky*1.4+vec3(.08);
    gl_FragColor=vec4(hazy(c+light,lies),1.);
  `,
    },
  );
  // Two cones of light in the night air.
  const beams = sheet(
    w,
    2,
    1,
    24,
    /* glsl */ `
    float x=(2.*id-1.)*.29,far=st.y*7.;
    vec3 a=carAt+carTurn*vec3(x,.45,1.),d=carTurn*vec3(0.,-.045,1.);
    vec3 eye=cameraPosition*vec3(hand,1.,1.);
    vec3 side_=normalize(cross(d,normalize(eye-a)));
    vec3 q=a+d*far+side_*(st.x-.5)*2.*(.1+.17*far);
    alpha=exp(-.5*far)*(1.-st.y)*smoothstep(.98,.6,abs(dot(normalize(eye-a),d)));
    p=q;p.x*=hand;
  `,
    {
      order: 5,
      code,
      fragmentCode: code,
      material: additive,
      fragment:
        'float x=abs(2.*st.x-1.);gl_FragColor=vec4(vec3(1.,.76,.42)*alpha*sq(1.-x)*(.5+.9*night),1.);',
    },
  );
  return beams;
}
