// What a bird as large as a star sets on fire: the air around its wings, the dust, and
// the worlds nearby.
import * as T from 'three';
import { random } from '../random.js';
import { noCull, shader } from '../world.js';
import { additive, batch, scatter, sheet, stageGLSL } from './stage.js';
import { eggGLSL } from './magnetar-egg.js';
import { spineGLSL } from './magnetar-bird.js';
import { quills } from './magnetar-plumage.js';

// Tongues of fire that stand on a bird and stream away from it.
// foot: side, place along the wing, how far out on the quill; or for the spine: none,
// where on it, and on which side of it. form: long, wide, a number.
export function flames(w, bird) {
  const rng = random(19),
    rows = [],
    leaf = new T.PlaneGeometry(2, 1, 2, 12).translate(0, 0.5, 0),
    g = new T.InstancedBufferGeometry();
  for (const s of [-1, 1])
    for (let i = 0; i < 60; i++) {
      const u = (i + rng()) / 60;
      rows.push(s, u, 0.15 + 0.85 * rng(), 0.6 + 0.8 * rng() * (0.6 + 0.8 * u), 0.08 + 0.1 * rng(), rng());
    }
  for (let i = 0; i < 64; i++) {
    const u = i / 63;
    rows.push(0, 0.98 - 3 * u, 6.2832 * rng(), 0.22 + 0.4 * u + 0.2 * rng(), 0.045 + 0.05 * u, rng());
  }
  g.index = leaf.index;
  g.setAttribute('position', leaf.attributes.position);
  const buffer = new T.InstancedInterleavedBuffer(new Float32Array(rows), 6);
  g.setAttribute('foot', new T.InterleavedBufferAttribute(buffer, 3, 0));
  g.setAttribute('form', new T.InterleavedBufferAttribute(buffer, 3, 3));
  g.instanceCount = rows.length / 6;
  const head = /* glsl */ `
${stageGLSL}
uniform mat4 frame;
uniform vec3 draft,rig[${3 * quills}],ember[3];
uniform float fire;
uniform vec4 heat;
varying vec3 tongue;   // across, along, a number of its own
`;
  const mesh = noCull(
    g,
    shader(
      { ...w.uniforms, ...bird.own },
      /* glsl */ `
${head}
${spineGLSL}
attribute vec3 foot,form;
void main(){
  float k=position.y,s=position.x,f=foot.y*${quills - 1}.;
  int i=min(int(f),${quills - 2});
  f-=float(i);
  vec3 r=mix(rig[i],rig[i+1],f),d=normalize(mix(rig[${quills}+i],rig[${quills + 1}+i],f));
  vec3 n=normalize(mix(rig[${2 * quills}+i],rig[${2 * quills + 1}+i],f));
  float reach=mix(.62,1.34,smoothstep(.05,.78,foot.y));
  vec3 p=r+d*reach*foot.z*.92;
  p.x*=foot.x;d.x*=foot.x;n.x*=foot.x;
  if(foot.x==0.){
    float z=foot.y<-.5?-.5+(foot.y+.5)*heat.z:foot.y,girth=z<-.5?.1-.16*(z+.5):mix(.12,.045,smoothstep(.2,.7,z));
    vec3 o=vec3(sin(foot.z),cos(foot.z),0.);
    mat3 m;
    p=bent(o*girth*vec3(1.,z<-.5?.2:1.,0.)+vec3(0.,0.,z),z,m);
    d=m*normalize(o*.8-vec3(0.,0.,1.));
  }
  float t=1.7*clock+17.*form.z,long_=form.x*fire*(.75+.5*mass.x+.5*sin(1.7*t+form.z*40.)*.4);
  vec3 way=normalize(mix(d,draft,.35+.4*k));
  vec3 at=(frame*vec4(p+way*long_*k,1.)).xyz;
  vec3 dir=normalize(mat3(frame)*way),b=normalize(cross(dir,cameraPosition-at));
  float size=length(frame[0].xyz),wave=sin(6.*k-3.1*t)*.09+sin(11.*k-5.*t)*.045;
  at+=b*size*(s*form.y*pow(1.-k,.7)*smoothstep(-.12,.2,k)+wave*long_*k);
  tongue=vec3(s,k,form.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
}`,
      /* glsl */ `
${head}
void main(){
  float s=tongue.x,k=tongue.y,t=clock+9.*tongue.z;
  float n=.65*noise(vec2(s*1.6+tongue.z*50.,k*3.4-3.2*t))+.35*noise(vec2(s*3.7,k*8.-5.4*t));
  float body=smoothstep(1.,.25,abs(s)+.75*(1.-n)*k*1.3);
  float a=body*smoothstep(0.,.18,k)*pow(1.-k,.8)*fire;
  vec3 c=mix(ember[2],mix(ember[1],ember[0],smoothstep(.5,1.,body*(1.15-k))),smoothstep(.1,.7,body*(1.2-k)));
  gl_FragColor=vec4(c*1.15,a*.62*min(1.,heat.y)*mix(.5,1.,smoothstep(.6,1.,fire))*(1.-smoothstep(.3,.8,heat.x)));
}`,
      { ...additive, side: T.DoubleSide },
    ),
    6,
  );
  bird.group.add(mesh);
}

// Dust that only fire makes visible, and sparks that rise through it.
export function dust(w, star) {
  return scatter(
    w,
    4200,
    /* glsl */ `
    vec3 q=vec3(hash21(vec2(id,1.)),hash21(vec2(id,2.)),hash21(vec2(id,3.)));
    bool spark=mod(id,3.)<1.;
    vec3 m=primary()+vec3(0.,1.,0.);
    p=vec3((q.x-.5)*26.,(q.y-.5)*15.,mix(-9.,7.,q.z));
    if(spark){
      float t=fract(q.y+clock*(.09+.1*q.x));
      p.y=mix(-6.,8.5,t);
      p.xz+=vec2(sin(3.*t*pi+id),cos(2.3*t*pi+id))*(.4+.8*t);
      alpha=falloff(t);
    }else p+=.5*vec3(sin(.2*clock+id),cos(.17*clock+id*2.),0.);
    p+=m;
    float d=length(p-m-vec3(clamp(p.x-m.x,-5.,5.),1.,0.));
    paint=spark?mix(ember[1],ember[0],q.x):mix(dye[1],dye[2],.35+.5*q.x);
    alpha*=burst.y*(spark?.9:.65)*(1.+.8*punch.x)*4./(3.+d*d)*(.6+.4*sin(id+5.*clock*q.x))*smoothstep(1.,3.,distance(p,cameraPosition));
    size=spark?.016+.03*q.x*q.x:.012+.03*q.z;
  `,
    { points: true, code: star + eggGLSL + 'uniform vec4 burst;', order: 7 },
  );
}

// Three worlds that have seen it all before. By day they are dim; her fire lights them up.
export function worlds(w, star) {
  const place = /* glsl */ `
  uniform vec3 ember[3];
  uniform vec4 burst,torch;
  vec4 worldAt(int i){
    float s=stellar.x;
    return i==0?vec4(s*9.5,-4.5,-8.3,1.44):i==1?vec4(-s*11.3,5.45,-11.,1.02):vec4(s*11.7,6.3,-14.,.72);
  }
  vec3 dayOn(vec3 p){
    vec3 l=mix(mix(dye[1],dye[2],.4),vec3(1.),.6)*.8;
    vec3 q=torch.xyz-p;
    l+=ember[1]*torch.w*5./(2.+dot(q,q));
    return l+mix(mix(dye[1],dye[2],.6),ember[0],.6)*burst.y*(1.5+.9*punch.x+.4*mass.x);
  }`;
  batch(
    w,
    new T.SphereGeometry(1, 56, 36),
    3,
    /* glsl */ `
    vec4 o=worldAt(idx);
    norm_=p;own=id;
    p=o.xyz+vec3(.2*sin(.05*swift+id),.15*cos(.06*swift+id),0.)+p*o.w;
  `,
    {
      material: { side: T.FrontSide },
      code: star + place + 'varying vec3 norm_;varying float own;',
      fragmentCode: star + place + 'varying vec3 norm_;varying float own;',
      fragment: /* glsl */ `
      vec3 n=normalize(norm_),v=normalize(cameraPosition-at),l=normalize(primary()-at),q=n;
      q.xy=turn(.35+own)*q.xy;q.xz=turn(.05*swift)*q.xz;
      int kind=int(own+.5);
      vec3 base;
      if(kind==0){
        float y=q.y*6.+.6*fbm(q.xy*vec2(2.,7.)+q.z*2.+salt);
        base=mix(vec3(.5,.24,.2),vec3(.93,.72,.5),.5+.5*sin(y*2.3));
        base=mix(base,vec3(.3,.12,.2),smoothstep(.45,.95,sin(y*3.7+1.))*.8);
        base=mix(base,vec3(.3,.42,.6),smoothstep(.35,.8,abs(q.y))*.75);
        // Curls where two bands rub against each other, and one old storm.
        base*=.78+.5*fbm(vec2(atan(q.z,q.x)*5.+2.*y,q.y*15.+1.4*sin(3.*y)));
        vec2 eye_=vec2(q.x-.15,(q.y+.3)*2.1);
        base=mix(base,vec3(.85,.3,.16)*(.7+.5*sin(26.*length(eye_)+3.*atan(eye_.y,eye_.x))),smoothstep(.26,.18,length(eye_))*step(0.,q.z));
      }else{
        float h=fbm(q.xy*3.3+q.z*2.1+own*5.);
        base=kind==1?mix(vec3(.07,.16,.3),mix(vec3(.32,.36,.2),vec3(.8,.84,.9),smoothstep(.6,.75,h)),smoothstep(.46,.52,h)):mix(vec3(.3,.26,.27),vec3(.62,.56,.52),h);
      }
      float day=sat(dot(n,l)*1.15+.05);
      vec3 c=base*(vec3(.008,.01,.02)+dayOn(at)*day);
      c+=dayOn(at)*pow(1.-sat(dot(n,v)),3.)*day*.5;
      gl_FragColor=vec4(c,1.);`,
    },
  );
  sheet(
    w,
    1,
    96,
    1,
    /* glsl */ `
    vec4 o=worldAt(0);
    float a=tau*st.x,r=o.w*mix(1.35,2.25,st.y);
    p=vec3(r*cos(a),0.,r*sin(a));
    p.yz=turn(-.42)*p.yz;p.xy=turn(.3*stellar.x)*p.xy;
    p+=o.xyz+vec3(.2*sin(.05*swift),.15*cos(.06*swift),0.);
  `,
    {
      code: star + place,
      fragmentCode: star + place,
      order: 1,
      material: { side: T.DoubleSide, transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      vec4 o=worldAt(0);
      float y=st.y,line=.45+.55*noise(vec2(y*46.,1.))*(.6+.6*noise(vec2(y*13.,4.)));
      vec3 l=normalize(primary()-at),q=at-o.xyz;
      float along_=dot(q,l),off=length(q-l*along_);
      float shade_=along_<0.?smoothstep(o.w*.9,o.w*1.04,off):1.;
      float a=line*smoothstep(0.,.06,y)*smoothstep(1.,.93,y)*(1.-.8*smoothstep(.03,.01,abs(y-.62)));
      gl_FragColor=vec4(vec3(.75,.63,.5)*dayOn(at)*(.05+.8*shade_),a*.8);`,
    },
  );
}
