import * as T from 'three';
import { noCull, shader, uniform } from '../world.js';
import { stageGLSL } from './stage.js';
import { steed, steedGLSL } from './steed.js';
import { horse } from './wonders/carving.js';

// The winged horse of the old star charts. Stars come together, lines join
// them, and between the lines a body of light fills out and gallops away.
// Chains of joints, as [rod, end] of the carved horse.
const chains = [
  [
    [19, 1],
    [17, 0],
    [15, 0],
    [2, 0],
    [1, 0],
    [4, 0],
    [5, 0],
    [6, 0],
    [7, 0],
    [7, 1],
  ],
  [
    [2, 0],
    [21, 0],
    [21, 1],
    [22, 1],
    [23, 1],
  ],
  [
    [2, 0],
    [25, 0],
    [25, 1],
    [26, 1],
    [27, 1],
  ],
  [
    [4, 0],
    [29, 0],
    [29, 1],
    [30, 1],
    [31, 1],
  ],
  [
    [4, 0],
    [33, 0],
    [33, 1],
    [34, 1],
    [35, 1],
  ],
];
const names = [...new Set(chains.flat().map(String))].map((s) => s.split(',').map(Number));
const node = ([a, b]) => names.findIndex(([p, q]) => p === a && q === b);
const joined = chains.flatMap((chain) => chain.slice(1).map((to, i) => [node(chain[i]), node(to)]));
// Along the bones of a wing: shoulder, elbow, wrist, tip.
const wingStars = 4;
const feathers = 26;

const beastGLSL = /* glsl */ `
uniform mat4 beast;
uniform vec4 omen;
uniform float hooves;
// It is gone before the camera turns away.
float seen(){return omen.x*(1.-smoothstep(10.9,12.3,omen.y));}
// The wing is drawn flat, as out from the shoulder and back towards the tail,
// and then raised. The hand follows the arm a little late.
vec3 raise(vec2 q,float side){
  float turnBy=tau*hooves*.5+.9-1.5*q.x;
  float a=.82+.52*sin(turnBy)-.35*q.x;
  return vec3(.13,.62,.045*side)+vec3(-q.y-.12*q.x,sin(a)*q.x,side*cos(a)*q.x);
}
vec2 bone(float s){
  vec2 arm=mix(vec2(0.),vec2(.27,-.13),min(1.,s/.5)),hand=vec2(.22,.09)*max(0.,s-.5)*2.;
  return arm+hand+vec2(0.,.03*sin(pi*min(1.,s/.5)));
}
vec3 sites(vec3 p){return (beast*vec4(p,1.)).xyz;}
`;
const glass = /* glsl */ `
${stageGLSL}
${beastGLSL}
varying vec3 at,nor,own;
varying vec4 trait;
void main(){
  vec3 n=normalize(nor),v=normalize(cameraPosition-at);
  if(dot(n,v)<0.)n=-n;
  float nv=sat(dot(n,v)),rim=pow(1.-nv,2.2);
  // It fills from the heart, and thins out again from the hooves.
  float grain=fbm(own.xy*9.+salt);
  float here=smoothstep(0.,.35,3.1*sat((omen.y-2.2)/3.4)-length(own.xy-vec2(.1,.55))*2.-.5*grain);
  here*=seen();
  vec3 cold=mix(vec3(.3,.55,1.),dye[0],.35),warm=mix(vec3(1.,.8,.5),dye[2],.4);
  vec3 c=mix(cold,warm,smoothstep(.2,1.,own.y+.4*n.y));
  // Star dust in the body, close-set and fine.
  vec2 g=own.xy*74.+vec2(0.,own.z*20.);
  g+=2.2*vec2(noise(g*.31),noise(g*.31+7.));
  vec2 cell=floor(g);
  float s=hash21(cell+salt);
  vec2 off=fract(g)-.5-.5*(vec2(fract(s*57.),fract(s*173.))-.5);
  float star=step(.74,s)*exp(-dot(off,off)*mix(120.,34.,pow(fract(s*91.),3.)))*(.5+.5*sin(2.*clock+s*90.));
  float hatch=.5+.5*sin((own.y*.8+own.x*.45)*230.);
  float key=sat(dot(n,normalize(vec3(-.3,.8,.5))));
  vec3 light=c*(.055+.2*key*key+.04*hatch*key+1.25*rim);
  light+=vec3(.9,.95,1.)*star*.9;
  if(trait.x>.5){
    // A feather: a bright shaft, fine barbs, and an edge.
    float edge=smoothstep(.72,.98,abs(trait.z)),shaft=bell(trait.z*12.);
    float barb=.5+.5*sin((trait.y*60.+abs(trait.z)*9.));
    light=c*(.12+.22*key+.07*barb+.42*edge+.5*shaft)*(1.15-.45*trait.y)+vec3(.9,.95,1.)*star*.6;
  }else if(trait.y>.4)light+=warm*.13*(1.+.8*sin(own.y*260.+30.*own.x+7.*noise(own.xy*14.)));
  light*=1.+.6*glintHit.x+.35*mass.y;
  gl_FragColor=vec4(light*here,1.);
  #ifdef SOLID
  if(here<.5)discard;
  #endif
}
`;

// One solid thing made of light: first where it is, then how bright.
function pour(w, geometry, vertex, uniforms, order) {
  const solid = { depthFunc: T.LessEqualDepth, side: T.DoubleSide, forceSinglePass: true };
  const parts = [
    noCull(
      geometry,
      shader(uniforms, vertex, '#define SOLID\n' + glass, { ...solid, colorWrite: false }),
      order,
    ),
    noCull(
      geometry,
      shader(uniforms, vertex, glass, {
        ...solid,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
      order + 1,
    ),
  ];
  w.scene.add(...parts);
  return parts;
}

export function* beast(w, omen) {
  const u = w.uniforms;
  u.beast = uniform(new T.Matrix4());
  u.hooves = uniform(0);
  const { geometry, joints } = yield* steed(0.026);
  yield;
  const uniforms = { ...u, joints: uniform(joints) };
  const body = pour(
    w,
    geometry,
    /* glsl */ `
    ${stageGLSL}
    ${beastGLSL}
    ${steedGLSL}
    varying vec3 at,nor,own;
    varying vec4 trait;
    void main(){
      vec3 p=position,n=normal;
      stride(hooves,p,n);
      own=p;trait=vec4(0.,coat.y,0.,0.);
      nor=mat3(beast)*n;
      at=sites(p);
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }
  `,
    uniforms,
    7,
  );
  // Feathers: a row of long ones on each wing, and shorter ones over them.
  const blade = new T.PlaneGeometry(1, 1, 4, 14),
    plumes = new T.InstancedBufferGeometry();
  plumes.index = blade.index;
  plumes.setAttribute('position', blade.attributes.position);
  plumes.instanceCount = feathers * 2 * 3;
  const wings = pour(
    w,
    plumes,
    /* glsl */ `
    ${stageGLSL}
    ${beastGLSL}
    varying vec3 at,nor,own;
    varying vec4 trait;
    void main(){
      int i=gl_InstanceID%${feathers},row=(gl_InstanceID/${feathers})%3;
      float side=gl_InstanceID<${feathers * 3}?1.:-1.;
      float u=(float(i)+.5)/${feathers}.,s=mix(.05,1.,u);
      float t=position.y+.5,x=position.x*2.;
      // By the body they point back, at the tip they fan out as fingers do.
      float open=smoothstep(.25,1.,s),way=mix(1.72,.32,pow(open,1.15));
      vec2 lead=vec2(cos(way),sin(way)),off=vec2(-lead.y,lead.x);
      float len=mix(.25,.47,smoothstep(0.,.8,s))*(1.-.12*smoothstep(.88,1.,s));
      if(row==1)len*=.58;
      if(row==2)len*=.3;
      float wide=mix(.034,.04,s)*pow(sin(pi*min(.985,.14+.84*t)),.5);
      const float e=.004;
      vec2 q=bone(s)+lead*len*t+off*(x*wide-.07*len*t*t*open);
      vec3 p=raise(q,side),px=raise(q+off*e,side)-p,pt=raise(q+lead*e,side)-p;
      vec3 up=normalize(cross(px,pt));
      p+=up*(.007*float(row)+.006*(1.-x*x));
      own=p;trait=vec4(1.,t,x,s);
      nor=mat3(beast)*normalize(up-normalize(px)*x*.55);
      at=sites(p);
      gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
    }
  `,
    uniforms,
    7,
  );
  yield;
  // The stars of the figure, and the lines between them.
  const spots = names.length,
    total = spots + 2 * wingStars;
  u.stars = uniform(Array.from({ length: spots }, () => new T.Vector3()));
  const links = joined.concat(
    [0, 1].flatMap((k) => {
      const first = spots + wingStars * k;
      return [
        [node([4, 0]), first],
        [first, first + 1],
        [first + 1, first + 2],
        [first + 2, first + 3],
      ];
    }),
  );
  u.links = uniform(links.map(([a, b]) => new T.Vector2(a, b)));
  const code = /* glsl */ `
    ${stageGLSL}
    ${beastGLSL}
    uniform vec3 stars[${spots}];
    uniform vec2 links[${links.length}];
    vec3 starAt(int i){
      if(i<${spots})return sites(stars[i]);
      int k=i-${spots};
      float s=float(k%${wingStars})/2.;
      vec2 q=s>1.?bone(1.)+vec2(.95,.31)*.43:bone(s);
      return sites(raise(q,k<${wingStars}?1.:-1.));
    }
    // Before they are a figure they stand anywhere in the sky.
    vec3 gathered(int i){
      float k=float(i);
      vec3 far=sites(vec3(2.6*(hash21(vec2(k,salt))-.5),.55+1.2*(hash21(vec2(salt,k))-.4),0.));
      return mix(far,starAt(i),smoothstep(.3+.03*k,2.2+.03*k,omen.y));
    }
  `;
  const square = () => {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  };
  const light = { transparent: true, blending: T.AdditiveBlending, depthWrite: false };
  const lines = square();
  lines.instanceCount = links.length;
  const strings = noCull(
    lines,
    shader(
      u,
      /* glsl */ `
      ${code}
      varying vec2 st;
      varying float shown;
      void main(){
        ivec2 l=ivec2(links[gl_InstanceID]+.5);
        vec3 a=gathered(l.x),b=gathered(l.y);
        float s=position.x*.5+.5;
        st=vec2(s,position.y);
        shown=2.*smoothstep(1.4,3.2,omen.y)-.04*float(gl_InstanceID);
        vec3 p=mix(a,b,s),side=normalize(cross(b-a,cameraPosition-p));
        p+=side*position.y*.0042*distance(cameraPosition,p);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
      /* glsl */ `
      ${code}
      varying vec2 st;
      varying float shown;
      void main(){
        float on=smoothstep(0.,.1,shown-st.x)*seen()*(1.-.7*smoothstep(4.5,7.,omen.y));
        gl_FragColor=vec4(vec3(1.,.86,.6)*on*(1.1*bell(st.y*3.2)+.08*bell(st.y*1.4)),1.);
      }
    `,
      { ...light, depthTest: false, side: T.DoubleSide, forceSinglePass: true },
    ),
    9,
  );
  const dots = square();
  dots.instanceCount = total;
  const points = noCull(
    dots,
    shader(
      u,
      /* glsl */ `
      ${code}
      varying vec2 st;
      varying float big;
      void main(){
        st=position.xy;
        float k=float(gl_InstanceID);
        big=.6+.9*pow(hash21(vec2(k,3.7)),2.);
        vec4 eye=viewMatrix*vec4(gathered(gl_InstanceID),1.);
        eye.xy+=st*big*.021*-eye.z*(1.+.3*glintHit.w+.12*sin(2.7*clock+k*2.));
        gl_Position=projectionMatrix*eye;
      }
    `,
      /* glsl */ `
      ${code}
      varying vec2 st;
      varying float big;
      void main(){
        float r=length(st);
        float spike=exp(-34.*min(abs(st.x),abs(st.y)))*exp(-4.5*r);
        float l=exp(-150.*r*r)*2.4+.17*exp(-9.*r*r)+.7*spike;
        gl_FragColor=vec4(mix(vec3(1.),vec3(.7,.84,1.),.5)*l*seen()*smoothstep(1.,.7,r),1.);
      }
    `,
      { ...light, depthTest: false },
    ),
    10,
  );
  w.scene.add(strings, points);
  const all = [...body, ...wings, strings, points];
  const { dispose } = w;
  w.dispose = () => {
    dispose?.call(w);
    joints.dispose();
  };
  // matrix: where the horse is, one unit long, nose along x.
  return (place) => {
    const on = omen.value.x > 0;
    for (const part of all) part.visible = on;
    if (!on) return;
    u.beast.value.copy(place);
    u.hooves.value = 0.95 * omen.value.y;
    const rods = horse(u.hooves.value % 1);
    names.forEach(([rod, end], i) => u.stars.value[i].set(...rods[rod][end]));
  };
}
