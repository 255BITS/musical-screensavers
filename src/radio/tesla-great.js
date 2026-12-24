import * as T from 'three';
import { additive, batch, sheet } from './stage.js';
import { coat, contour, giantLines, toes, HAIRS, M, PAW } from './tesla-giant.js';

// The great cat: thousands of small discharges that lie like fur, with the two
// coils for its eyes. It blinks, it looks, it bats, and it eats the lightning.
const high = 0.2,
  row = 200;

// Light drawn as many short strokes. The brightest wins where two overlap, so a
// sharp corner is no brighter than a straight piece.
export const brightest = {
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: T.CustomBlending,
  blendEquation: T.MaxEquation,
  blendSrc: T.OneFactor,
  blendDst: T.OneFactor,
};
export const stroke = /* glsl */ `
  varying vec4 ends;
  varying float core_,warm_;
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
export const glowing = 'varying vec4 ends;varying float core_,warm_;uniform vec3 ember;';
export const glow = /* glsl */ `
  float d=length(vec2(ends.x-clamp(ends.x,0.,ends.z),ends.y));
  float edge=1.-smoothstep(.6,1.,d/ends.w);
  float core=1.-smoothstep(core_*.5,core_*1.2,d);
  // Above 1, warm_ is white heat on top of the warmest: a fresh ember.
  float white_=max(0.,warm_-1.),warm=min(warm_,1.);
  vec3 near=mix(dye[1],ember,warm),far=mix(mix(dye[0],dye[1],.55),ember*vec3(1.,.55,.4),warm);
  vec3 c=mix(mix(near,dye[2],.62-.25*warm),vec3(1.15),white_)*2.1*core+mix(near,dye[2],.25)*.9*exp(-d/(core_*2.4))+far*.24*exp(-d*13.);
  gl_FragColor=vec4(c*alpha*edge,1.);
`;

// A point of the face in the room. The chin drops when the mouth opens, and all
// of it unfolds from the wire.
const faceGLSL = /* glsl */ `
  uniform vec4 giant,stage_,jaw,claw;
  float drop(float x){return .25*pow(max(0.,1.-sq(x/.262)),1.5)*jaw.x;}
  vec2 loosen(vec2 f){
    f.y-=drop(f.x)*smoothstep(-.3,-.36,f.y);
    // An ear turns to the music.
    float ear=smoothstep(.52,1.,f.y);
    f.x+=ear*sign(f.x)*(.05*sin(.7*clock+step(0.,f.x)*2.)+.05*punch.z);
    return f;
  }
  vec3 room(vec2 f,float go){
    float k=stage_.x/.43;
    vec2 p=vec2(k*f.x,${high.toFixed(1)}+.92*k*f.y);
    return vec3(mix(vec2(clamp(p.x,-stage_.x,stage_.x)*.9,${high.toFixed(1)}),p,go),-1.);
  }
`;

function faceTable(span) {
  const lines = giantLines(span);
  const k = span / 0.43;
  const data = new Float32Array(
    lines.flatMap((line, j) =>
      line.flatMap(([x, y]) => [
        x / k,
        (y - high) / (0.92 * k),
        j < 2 ? 0.42 : j < 4 ? 0.95 : j < 8 ? 0.4 : j > 11 ? 0.5 : 0.7,
        j,
      ]),
    ),
  );
  return [data, M, lines.length];
}

export function* great(w, span, rng, table) {
  const [data, wide, count] = faceTable(span);
  const face = table(data, wide, count);
  yield;
  const lines = Math.ceil((HAIRS + PAW) / row);
  const hairs = new Float32Array(8 * row * lines);
  yield* coat(rng, hairs);
  const coatMap = table(hairs, 2 * row, lines);
  Object.assign(w.uniforms, { faceAt: { value: face }, coatAt: { value: coatMap } });
  yield;
  body(w);
  eyes(w);
  yield;
  fur(w, 0, HAIRS, 2);
  yield;
  strokes(w, count);
  maw(w);
  yield;
  hand(w);
  fur(w, HAIRS, PAW, 6);
  return () => {
    face.dispose();
    coatMap.dispose();
  };
}

// Dark fur, so that the workshop does not shine through its head.
function body(w) {
  const half = contour(),
    all = [...half, ...half.toReversed().map(([x, y]) => [-x, y])];
  const shape = new T.ShapeGeometry(new T.Shape(all.map(([x, y]) => new T.Vector2(x, y))));
  batch(
    w,
    shape,
    1,
    /* glsl */ `
    st=position.xy;
    alpha=.93*smoothstep(.25,.95,giant.x);
    p=giant.x<=0.?vec3(0.,0.,99.):room(loosen(position.xy),smoothstep(0.,1.,giant.x));
  `,
    {
      code: faceGLSL,
      fragmentCode: 'uniform vec3 ember;uniform vec4 jaw;',
      order: -5,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
    float soft=fbm(st*vec2(9.,7.));
    vec3 c=dye[0]*(.012+.035*soft)+dye[1]*.02*bell(2.2*(st.y+.1));
    c+=ember*.07*jaw.z*soft*bell(1.4*length(st-vec2(0.,-.3)));
    gl_FragColor=vec4(c,alpha);
  `,
    },
  );
}

function eyes(w) {
  // The balls on top of the coils are the light in them.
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
      fragmentCode: 'uniform vec4 giant,stage_,jaw;uniform vec3 ember;',
      order: -1,
      material: { ...additive, depthTest: false },
      fragment: /* glsl */ `
    vec2 q=st*vec2(.27,.17);q.x*=alpha;
    // The same almond as the lids around it.
    float open=giant.y;
    float up=.138*(1.-sq((q.x-.0)/.25))+.12*q.x,down=-.115*(1.-sq((q.x+.01)/.25))+.12*q.x;
    float high_=mix(-.02,up,open);
    float in_=smoothstep(0.,.012,high_-q.y)*smoothstep(0.,.012,q.y-mix(-.02,down,open));
    float shade=smoothstep(0.,.07,high_-q.y);
    // Each eye looks for itself, so what sits between them makes it squint.
    q-=vec2(.06*clamp((giant.z-alpha*stage_.x)/3.4+.55*alpha,-1.,1.)*alpha,.035*jaw.w);
    float r=length(q),a=atan(q.y,q.x);
    vec4 iris=fieldAt(neuralA,field1,16,vec2(a*10.2+30.,r*22.-.3*clock));
    float ray=noise(vec2(a*26.+iris.x,r*9.-.6*clock));
    vec3 c=mix(vec3(1.,.40,.05),vec3(.62,1.,.22),smoothstep(.05,.14,r))*(.2+.85*ray*ray+.25*iris.y*iris.y);
    float slit=length(vec2(q.x*mix(3.4,1.35,sat(.4*punch.x+jaw.x+.8*jaw.z)),q.y))-.085;
    c*=smoothstep(.15,.125,r)*smoothstep(0.,.02,slit);
    c+=vec3(1.,.6,.18)*.9*bell((r-.13)*50.)*(.5+ray);
    c*=.35+.65*shade;
    c+=vec3(1.3)*smoothstep(.02,.012,length(st*vec2(.27,.17)-vec2(-.045,.06)))*open;
    c+=dye[1]*.03;
    gl_FragColor=vec4(c*in_*1.25,smoothstep(.35,1.,giant.x));
  `,
    },
  );
}

function fur(w, from, count, order) {
  sheet(
    w,
    count,
    4,
    1,
    /* glsl */ `
    int i=idx+${from};
    ivec2 cell=ivec2((i%${row})*2,i/${row});
    vec4 h=texelFetch(coatAt,cell,0),g=texelFetch(coatAt,cell+ivec2(1,0),0);
    float s=uv.x,luck=g.z;
    float wind=.16*sin(1.5*clock+3.*h.x+5.*luck)+.5*punch.x*(luck-.5);
    float way=h.z+wind+s*(1.1*(fract(luck*7.3)-.5)+.3*sin(2.3*clock+6.*luck));
    vec2 run=vec2(cos(way),sin(way)),side=vec2(-run.y,run.x);
    float spark=step(.985,fract(luck*3.7+.21*floor(7.*clock+luck*9.)));
    float strand=lightBand(int(luck*11.99));
    st=vec2(s,uv.y*2.-1.);
    #if ${from} == 0
      float go=smoothstep(0.,1.,1.7*giant.x-.7*min(1.,abs(h.y)+.35*luck));
      vec3 root=room(loosen(h.xy),go);
      float k=stage_.x/.43;
      p=root;
      p.xy+=k*h.w*go*(1.+.25*punch.x)*s*run+side*(uv.y-.5)*.036*(1.-.75*s);
      float front=1.2*jaw.y-g.w;
      float gold=smoothstep(0.,.3,front)*jaw.z,crest=bell(5.*front)*jaw.z;
      warm_=max(g.y*.75,gold);
      alpha=smoothstep(0.,.2,giant.x)*g.x*(.5+.55*strand+1.5*crest+.8*spark+.35*gold);
      if(giant.x<=0.)p=vec3(0.,0.,99.);
    #else
      float c=cos(claw.z),q=sin(claw.z);
      vec2 f=h.xy+h.w*s*run+side*(uv.y-.5)*.03*(1.-.75*s);
      p=vec3(claw.xy+1.25*vec2(c*f.x-q*f.y,q*f.x+c*f.y),.8);
      warm_=max(g.y*.7,jaw.z);
      alpha=claw.w*g.x*(.55+.6*strand+.8*spark);
      if(claw.w<=0.)p=vec3(0.,0.,99.);
    #endif
  `,
    {
      code: faceGLSL + 'uniform highp sampler2D coatAt;varying float warm_;',
      fragmentCode: 'varying float warm_;uniform vec3 ember;',
      order,
      material: brightest,
      fragment: /* glsl */ `
    float a=alpha*(1.-st.y*st.y)*(.35+.75*st.x)*smoothstep(1.,.8,st.x);
    vec3 cool=mix(mix(dye[0],dye[1],.55),dye[2],.1+.35*st.x),hot=mix(ember,vec3(1.,.9,.72),.15+.3*st.x);
    gl_FragColor=vec4(mix(cool,hot,warm_)*a*1.25,1.);
  `,
    },
  );
}

function strokes(w, count) {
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
    vec2 f0=loosen(u0.xy),f1=loosen(u1.xy);
    if(j>=2&&j<4){
      f0.y=mix(-.02,f0.y,mix(.06,1.,giant.y));f1.y=mix(-.02,f1.y,mix(.06,1.,giant.y));
    }
    vec3 a=room(f0,go),b=room(f1,go);
    bool hair=j>11&&j<18;
    if(hair){a.y+=.5*s*s*sin(1.7*clock+f);b.y+=.5*sq(s+1./${M}.)*sin(1.7*clock+f);}
    float amp=(.05+.1*punch.x)*(1.+4.*(1.-go));
    vec2 n0=a.xy,n1=b.xy;
    a.xy+=amp*vec2(noise(vec2(n0.x*3.1+f,n0.y*3.1+5.*clock))-.5,noise(vec2(n0.x*3.3-6.*clock,n0.y*3.+f))-.5)*2.;
    b.xy+=amp*vec2(noise(vec2(n1.x*3.1+f,n1.y*3.1+5.*clock))-.5,noise(vec2(n1.x*3.3-6.*clock,n1.y*3.+f))-.5)*2.;
    core_=.034*u0.z;
    alpha=smoothstep(0.,.15,e)*u0.z*(.8+.45*lightBand(j%12)+.4*bell(6.*(s-fract(.5*clock+f*.37))));
    if(hair)alpha*=1.-.8*s;
    // The nose and the lips are warm, and so is all of it once it has eaten.
    warm_=max(j>7&&j<12?.75:0.,smoothstep(0.,.3,1.2*jaw.y-length(u0.xy-vec2(0.,-.2)))*jaw.z);
    lay(a,b,.42*u0.z,uv,p);
    if(e<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: faceGLSL + stroke + 'uniform highp sampler2D faceAt;',
      fragmentCode: glowing,
      order: 3,
      material: brightest,
      fragment: glow,
    },
  );
}

function maw(w) {
  sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    st=vec2(position.x*.66,-.27-.4*(1.-uv.y));
    p=room(st,1.);
    p.z=-.95;
    if(jaw.x<=.01||giant.x<.5)p=vec3(0.,0.,99.);
  `,
    {
      code: faceGLSL,
      fragmentCode: faceGLSL + 'uniform vec3 ember;',
      order: 4,
      material: { transparent: true, depthWrite: false, depthTest: false },
      fragment: /* glsl */ `
    vec2 q=st;
    float x=abs(q.x);
    // Upper lip as it is drawn, lower lip as far as the chin has dropped.
    float lip=x<.08?mix(-.325,-.38,smoothstep(0.,.08,x)):mix(-.38,-.29,smoothstep(.09,.25,x));
    float low=lip-drop(q.x);
    float in_=smoothstep(0.,.008,lip-q.y)*smoothstep(0.,.008,q.y-low);
    if(in_<=0.)discard;
    float deep=-.36-.13*jaw.x;
    vec2 t=(q-vec2(0.,deep))*vec2(1.,1.25);
    float r=length(t),a=atan(t.y,t.x);
    float swirl=noise(vec2(a*2.5+9.*r-5.*clock,r*22.+3.*clock));
    vec3 c=vec3(.05,.008,.03);
    c+=ember*(1.7*bell(8.*r)+.5*swirl*bell(5.*r))*(.5+.5*jaw.x);
    c+=dye[2]*1.5*bell(19.*r);
    float tongue=length(vec2(q.x/.13,(q.y-low)/.085))-1.;
    vec3 pink=vec3(.8,.22,.26)*(.5+.5*smoothstep(0.,-.7,tongue))*(1.-.45*bell(q.x*90.));
    c=mix(c,pink,smoothstep(.05,-.05,tongue));
    // Four small teeth.
    float up=max(abs(x-.125)-.024*(1.-(lip-q.y)/.075),lip-q.y-.075);
    float down=max(abs(x-.1)-.018*(1.-(q.y-low)/.05),q.y-low-.05);
    c=mix(c,mix(vec3(.9,.95,1.),dye[2],.3),smoothstep(.004,-.004,min(up,down))*jaw.x);
    c+=ember*.8*(smoothstep(.02,0.,lip-q.y)+smoothstep(.02,0.,q.y-low));
    gl_FragColor=vec4(c,in_*smoothstep(.02,.12,jaw.x));
  `,
    },
  );
}

function hand(w) {
  sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    st=vec2(position.x*2.9,mix(-6.,1.95,uv.y));
    float c=cos(claw.z),s=sin(claw.z);
    p=vec3(claw.xy+1.25*vec2(c*st.x-s*st.y,s*st.x+c*st.y),.78);
    if(claw.w<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: 'uniform vec4 claw;',
      fragmentCode: 'uniform vec4 claw,jaw;uniform vec3 ember;',
      order: 5,
      material: { transparent: true, depthWrite: false, depthTest: false },
      fragment: /* glsl */ `
    vec2 q=st;
    float d=max(abs(q.x)-.56-.05*max(0.,-q.y),q.y-.5);
    d=min(d,.85*(length(vec2(q.x/.95,(q.y-.62)/.82))-1.));
    float gaps=9.,nails=9.;
    ${toes
      .map(
        ([x, y, r]) => `{
      vec2 v=q-vec2(${x.toFixed(2)},${y.toFixed(2)});
      float e=length(v)-${r.toFixed(2)};
      d=min(d,e);
      gaps=min(gaps,abs(e)+step(v.y,-.05)*9.);
      vec2 n=v-vec2(0.,${r.toFixed(2)});
      nails=min(nails,max(abs(n.x)-.05*(1.-n.y/.2),abs(n.y-.08)-.12));
    }`,
      )
      .join('\n')}
    float rag=.05*noise(q*vec2(14.,9.)+vec2(0.,2.*clock));
    float a=smoothstep(.03,-.03,d-rag);
    vec3 tone=mix(mix(mix(dye[0],dye[1],.6),dye[2],.12),ember,jaw.z);
    vec3 c=dye[0]*.05+tone*(.3*exp(-abs(d)*9.)+.8*exp(-abs(d-rag)*48.));
    c=mix(c,c*.25,smoothstep(.05,.0,gaps)*smoothstep(-.05,-.12,d));
    c+=tone*.5*bell(gaps*40.)*step(d,-.1);
    float nail=smoothstep(.012,-.012,nails)*step(-.06,d);
    c=mix(c,mix(ember,vec3(1.),.55)*1.3,nail);
    a=max(a,nail);
    a*=claw.w;
    vec3 halo=tone*.22*exp(-max(d,0.)*5.)*claw.w*(1.-a)*smoothstep(1.45,1.1,abs(q.x))*smoothstep(1.95,1.6,q.y);
    gl_FragColor=vec4((c*a+halo)/max(a+.25*length(halo),1e-3),a+.25*length(halo));
  `,
    },
  );
}
