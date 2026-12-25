import * as T from 'three';
import { additive, batch, sheet } from './stage.js';
import { arm, coat, contour, fingers, giantLines, EYE, HAIRS, LEAN, M, PAW } from './tesla-giant.js';

// The great beast: thousands of small discharges that lie like fur, with the two
// coils for its eyes. It blinks, it looks, it strikes, and it eats the lightning.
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

// The light of the great one sinks round the small one, so that it stands out.
const hushGLSL = /* glsl */ `
  uniform vec4 catAt;
  float hushed(vec2 p){
    vec2 d=(p-catAt.xy-vec2(0.,.72))/vec2(1.55,1.15);
    // Up on its head there is no need.
    return 1.-.9*smoothstep(.3,1.,catAt.z)*smoothstep(3.3,1.8,catAt.y)*smoothstep(1.35,.55,length(d));
  }
`;

// A point of the face in the room. The chin drops when the mouth opens, and all
// of it unfolds from the wire.
const faceGLSL = /* glsl */ `
  uniform vec4 giant,stage_,jaw,claw;
  float drop(float x){return .17*pow(max(0.,1.-sq(x/.52)),1.2)*jaw.x;}
  vec2 loosen(vec2 f){
    f.y-=drop(f.x)*smoothstep(-.5,-.66,f.y);
    // An ear turns to the music.
    float ear=smoothstep(.52,1.,f.y)*smoothstep(.3,.55,abs(f.x));
    f.x+=ear*sign(f.x)*(.05*sin(.7*clock+step(0.,f.x)*2.)+.05*punch.z);
    return f;
  }
  // It has depth: when it looks aside the snout swings with the look and the ears
  // go the other way, while the eyes stay in the coils.
  vec2 turning(vec2 f){
    float snout=1.-smoothstep(.36,.62,length(f+vec2(0.,.5)));
    float behind=.6*smoothstep(.62,1.,abs(f.x))+.9*smoothstep(.25,.95,f.y);
    return (snout-behind)*vec2(.05*clamp(giant.z/3.,-1.,1.),.03*jaw.w);
  }
  vec3 room(vec2 f,float go){
    float k=stage_.x/.43;
    f+=turning(f);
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
        j < 2 ? 0.1 : j < 4 ? 0.3 : j < 8 ? 0.12 : j > 11 ? 0.24 : 0.24,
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
  const parts = [bulk(w), body(w), eyes(w)];
  yield;
  parts.push(fur(w, 0, HAIRS, 2));
  yield;
  parts.push(strokes(w, count), maw(w));
  yield;
  parts.push(hand(w), fur(w, HAIRS, PAW, 6));
  // While it is away its thousands of hairs cost nothing. The first pictures
  // hold them all, folded away, so that nothing has to be made ready later.
  const all = parts.map((mesh) => mesh.geometry.instanceCount);
  let first = 3;
  w.updates.push(() => {
    const here = w.uniforms.giant.value.x > 0 || w.uniforms.claw.value.w > 0 || first-- > 0;
    parts.forEach((mesh, i) => (mesh.geometry.instanceCount = here ? all[i] : 0));
  });
  return () => {
    face.dispose();
    coatMap.dispose();
  };
}

// Neck and shoulders behind the coils: a blackness with fur, down to the ground.
function bulk(w) {
  return sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    st=vec2(position.x*3.4,mix(-1.25,.42,uv.y));
    p=giant.x<=0.?vec3(0.,0.,99.):room(st,1.);p.z=-1.3;
  `,
    {
      code: faceGLSL,
      fragmentCode: 'uniform vec4 giant;',
      order: -6,
      // It stands before the coils: nothing of them shows but the light in its eyes.
      material: { transparent: true, depthWrite: false, depthTest: false },
      fragment: /* glsl */ `
    float x=abs(st.x),down=sat((.3-st.y)*.8);
    float edge=.62+.62*pow(down,.7)+.13*(noise(vec2(st.y*13.+5.*x,sign(st.x)*3.))-.5)+.05*(noise(vec2(st.y*47.+19.*x,2.))-.5);
    float a=smoothstep(.03,-.2,x-edge)*smoothstep(.4,.05,st.y);
    float strand=noise(vec2(x*34.-st.y*7.,st.y*4.-.1*clock));
    vec3 c=dye[0]*(.01+.05*sq(strand)*smoothstep(-1.2,-.2,st.y));
    gl_FragColor=vec4(c,a*smoothstep(.2,.95,giant.x));
  `,
    },
  );
}

// Dark fur, so that the workshop does not shine through its head.
function body(w) {
  const half = contour(),
    all = [...half, ...half.toReversed().map(([x, y]) => [-x, y])];
  const shape = new T.ShapeGeometry(new T.Shape(all.map(([x, y]) => new T.Vector2(x, y))));
  return batch(
    w,
    shape,
    1,
    /* glsl */ `
    st=position.xy;
    alpha=.99*smoothstep(.25,.95,giant.x);
    p=giant.x<=0.?vec3(0.,0.,99.):room(loosen(position.xy),smoothstep(0.,1.,giant.x));
  `,
    {
      code: faceGLSL,
      fragmentCode: 'uniform vec3 ember;uniform vec4 jaw;',
      order: -5,
      material: { transparent: true, depthWrite: false, depthTest: false },
      fragment: /* glsl */ `
    float soft=fbm(st*vec2(9.,7.));
    vec3 c=dye[0]*(.004+.012*soft);
    c+=ember*.07*jaw.z*soft*bell(1.4*length(st-vec2(0.,-.3)));
    gl_FragColor=vec4(c,alpha);
  `,
    },
  );
}

function eyes(w) {
  // The balls on top of the coils are the light in them.
  return sheet(
    w,
    2,
    1,
    1,
    /* glsl */ `
    float side=float(idx)*2.-1.;
    float k=stage_.x/.43;
    st=position.xy*2.;
    p=giant.x<=0.?vec3(0.,0.,99.):vec3(side*k*${EYE.toFixed(3)},${high.toFixed(1)}+k*.004,-.9)+vec3(st*vec2(.27,.17)*k,0.);
    alpha=side;
  `,
    {
      code: 'uniform vec4 giant,stage_;',
      fragmentCode: 'uniform vec4 giant,stage_,jaw;uniform vec3 ember;',
      order: -1,
      material: { ...additive, depthTest: false },
      fragment: /* glsl */ `
    vec2 q=st*vec2(.27,.17);q.x*=alpha;
    // The same slit as the lids around it.
    float open=giant.y,lean=${LEAN.toFixed(2)}*q.x;
    float up=.075*(1.-sq(q.x/.25))+lean,down=-.07*(1.-sq(q.x/.25))+lean;
    float high_=mix(lean,up,open);
    float in_=smoothstep(0.,.01,high_-q.y)*smoothstep(0.,.01,q.y-mix(lean,down,open));
    float shade=smoothstep(-.01,.07,high_-q.y);
    // Each eye looks for itself, so what sits between them makes it squint.
    q-=vec2(.06*clamp((giant.z-alpha*stage_.x)/3.4+.55*alpha,-1.,1.)*alpha,.02*jaw.w);
    float r=length(q),a=atan(q.y,q.x);
    vec4 iris=fieldAt(neuralA,field1,16,vec2(a*10.2+30.,r*22.-.3*clock));
    float ray=noise(vec2(a*26.+iris.x,r*9.-.6*clock));
    // A furnace seen through a slit.
    vec3 c=mix(vec3(1.3,.95,.45),ember*vec3(1.1,.62,.4),smoothstep(.02,.11,r))*(.25+.9*ray*ray+.25*iris.y*iris.y);
    float slit=length(vec2(q.x*mix(8.,3.,sat(.4*punch.x+jaw.x+.8*jaw.z)),q.y))-.09;
    c*=smoothstep(.17,.1,r)*smoothstep(0.,.022,slit);
    c+=ember*vec3(.5,.16,.08)*smoothstep(.26,.1,r)*.5*smoothstep(0.,.03,slit);
    c*=.3+.7*shade;
    gl_FragColor=vec4(c*in_*1.25,smoothstep(.35,1.,giant.x));
  `,
    },
  );
}

function fur(w, from, count, order) {
  return sheet(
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
      alpha=smoothstep(0.,.2,giant.x)*g.x*(.62+.6*strand+1.5*crest+.8*spark+.35*gold)*hushed(p.xy);
      if(giant.x<=0.)p=vec3(0.,0.,99.);
    #else
      float c=cos(claw.z),q=sin(claw.z);
      vec2 f=h.xy+h.w*s*run+side*(uv.y-.5)*.03*(1.-.75*s);
      f.x*=claw.x<0.?-1.:1.;
      p=vec3(claw.xy+1.25*vec2(c*f.x-q*f.y,q*f.x+c*f.y),.8);
      warm_=max(g.y*.7,jaw.z);
      alpha=claw.w*g.x*(.55+.6*strand+.8*spark);
      if(claw.w<=0.)p=vec3(0.,0.,99.);
    #endif
  `,
    {
      code: faceGLSL + hushGLSL + 'uniform highp sampler2D coatAt;varying float warm_;',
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
  return sheet(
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
      float shut0=${LEAN.toFixed(2)}*(abs(f0.x)-${EYE.toFixed(3)}),shut1=${LEAN.toFixed(2)}*(abs(f1.x)-${EYE.toFixed(3)});
      f0.y=mix(shut0,f0.y,mix(.06,1.,giant.y));f1.y=mix(shut1,f1.y,mix(.06,1.,giant.y));
    }
    vec3 a=room(f0,go),b=room(f1,go);
    float amp=(.05+.1*punch.x)*(1.+4.*(1.-go));
    vec2 n0=a.xy,n1=b.xy;
    a.xy+=amp*vec2(noise(vec2(n0.x*3.1+f,n0.y*3.1+5.*clock))-.5,noise(vec2(n0.x*3.3-6.*clock,n0.y*3.+f))-.5)*2.;
    b.xy+=amp*vec2(noise(vec2(n1.x*3.1+f,n1.y*3.1+5.*clock))-.5,noise(vec2(n1.x*3.3-6.*clock,n1.y*3.+f))-.5)*2.;
    // The wire draws it; then the lines sink into the fur.
    float line_=mix(.5,u0.z,smoothstep(.4,.95,e));
    core_=.03*line_;
    alpha=smoothstep(0.,.15,e)*min(1.,2.*line_)*(.8+.45*lightBand(j%12)+.4*bell(6.*(s-fract(.5*clock+f*.37))));
    // The lines of the snarl are fainter than the rest.
    if(j>11)alpha*=.75-.45*s;
    // Its crown is all hair.
    if(j<2)alpha*=1.-.9*smoothstep(.5,.62,u0.y)*smoothstep(.5,.35,abs(u0.x));
    alpha*=hushed(a.xy);
    // The nose and the lips are warm, and so is all of it once it has eaten.
    warm_=max(j>7&&j<12?.75:0.,smoothstep(0.,.3,1.2*jaw.y-length(u0.xy-vec2(0.,-.4)))*jaw.z);
    lay(a,b,.42*max(.2,line_),uv,p);
    if(e<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: faceGLSL + hushGLSL + stroke + 'uniform highp sampler2D faceAt;',
      fragmentCode: glowing,
      order: 3,
      material: brightest,
      fragment: glow,
    },
  );
}

function maw(w) {
  return sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    st=vec2(position.x*.9,-.36-.62*(1.-uv.y));
    p=room(st-turning(st)+turning(vec2(0.,-.5)),1.);
    p.z=-.95;
    if(giant.x<.5)p=vec3(0.,0.,99.);
  `,
    {
      code: faceGLSL,
      fragmentCode: faceGLSL + 'uniform vec3 ember;',
      order: -2,
      material: { transparent: true, depthWrite: false, depthTest: false },
      fragment: /* glsl */ `
    vec2 q=st;
    float x=abs(q.x);
    // The upper lip as it is drawn. It never closes over the teeth.
    float lip=-.47+.045*smoothstep(.05,0.,x)+.02*bell((x-.14)*14.)-.17*sq(max(0.,(x-.13)/.23));
    float gape=(.15+.17*jaw.x)*pow(max(0.,1.-sq(x/.36)),.5);
    float low=lip-gape;
    float in_=smoothstep(0.,.008,lip-q.y)*smoothstep(0.,.008,q.y-low);
    if(in_<=0.)discard;
    float deep=-.5-.12*jaw.x;
    vec2 t=(q-vec2(0.,deep))*vec2(.8,1.25);
    float r=length(t),a=atan(t.y,t.x);
    float swirl=noise(vec2(a*2.5+9.*r-5.*clock,r*22.+3.*clock));
    vec3 c=vec3(.012,.003,.006);
    c+=ember*vec3(1.,.45,.25)*(.1+.8*jaw.x+.3*jaw.z)*(.8*bell(10.*r)+.35*swirl*swirl*bell(6.*r));
    c+=dye[2]*1.2*jaw.x*bell(19.*r);
    // Fangs, and rows of lesser teeth between them. Dark at the gum.
    float up=9.,down=9.;
    for(int i=0;i<6;i++){
      float f=float(i),place=.022+.052*f;
      float tall=i==2?.15:i==0?.035:.05+.02*hash21(vec2(f,3.)),wide=i==2?.026:.018;
      float y=lip-q.y,s=x-place-(i==2?.05*y:0.);
      up=min(up,max(abs(s)-wide*(1.-y/tall),y-tall));
      y=q.y-low;tall=i==1?.1:.03+.02*hash21(vec2(f,8.));wide=i==1?.02:.016;
      down=min(down,max(abs(x-place-.02)-wide*(1.-y/tall),y-tall));
    }
    vec3 bone_=mix(vec3(.75,.66,.5),dye[2],.25)*(.25+.75*smoothstep(0.,.09,min(lip-q.y,.06+q.y-low)));
    c=mix(c,bone_*(.45+.4*jaw.x)+ember*.12*bell(5.*r),smoothstep(.003,-.004,min(up,down)));
    c+=ember*.14*(smoothstep(.012,0.,lip-q.y)+smoothstep(.012,0.,q.y-low));
    gl_FragColor=vec4(c,in_*smoothstep(.6,1.,giant.x));
  `,
    },
  );
}

// A hand of the same stuff: long bones with current along them, and talons.
function hand(w) {
  const f2 = (x) => x.toFixed(3);
  const bones = (list) =>
    list
      .map(
        ([ax, ay, bx, by, r0, r1], i) =>
          `reach_(q,vec4(${[ax, ay, bx, by].map(f2)}),vec2(${f2(r0)},${f2(r1)}),${f2(i * 1.7)},d,axis,seam);`,
      )
      .join('\n');
  // Each finger ends in a hook that grows out of its last bone and bends over.
  const talons = [1, 3, 5, 7, 8]
    .map((i) => {
      const [ax, ay, bx, by] = fingers[i],
        l = Math.hypot(bx - ax, by - ay),
        size = i === 8 ? 0.6 : 1;
      return `talon(q,vec2(${f2(bx)},${f2(by)}),vec2(${f2((bx - ax) / l)},${f2((by - ay) / l)}),${f2(size)},nails,tip);`;
    })
    .join('\n');
  return sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    st=vec2(position.x*4.4,mix(-6.,2.75,uv.y));
    float c=cos(claw.z),s=sin(claw.z);
    p=vec3(claw.xy+1.25*vec2(c*st.x-s*st.y,s*st.x+c*st.y),.78);
    st.x*=claw.x<0.?-1.:1.;
    if(claw.w<=0.)p=vec3(0.,0.,99.);
  `,
    {
      code: 'uniform vec4 claw;',
      fragmentCode: /* glsl */ `
  uniform vec4 claw,jaw;uniform vec3 ember;
  // One more bone in one hide. axis: how near the crooked current along a bone is.
  void reach_(vec2 p,vec4 b,vec2 r,float who,inout float d,inout float axis,inout float seam){
    vec2 a=p-b.xy,t=b.zw-b.xy;
    float l=length(t),h=clamp(dot(a,t)/(l*l),0.,1.),wide=mix(r.x,r.y,h);
    float e=length(a-t*h)-wide;
    float side=(t.x*a.y-t.y*a.x)/l+wide*.55*(noise(vec2(h*l*4.5+who,who-.9*clock))-.5);
    axis=min(axis,abs(side)+max(0.,e+.3*wide)*3.);
    float m=max(.09-abs(d-e),0.)/.09;
    seam=max(seam,m*step(max(d,e),0.));
    d=min(d,e)-m*m*.022;
  }
  void talon(vec2 p,vec2 from,vec2 way,float size,inout float nails,inout float tip){
    vec2 a=(p-from)/size;
    float y=dot(a,way)+.09,x=way.x*a.y-way.y*a.x;
    x+=.3*y*y;
    float e=max(abs(x)-.082*sqrt(max(0.,1.-y/.72)),abs(y-.36)-.36)*size;
    if(e<nails){nails=e;tip=y/.72;}
  }
`,
      order: 5,
      material: { transparent: true, depthWrite: false, depthTest: false },
      fragment: /* glsl */ `
    vec2 q=st;
    float d=9.,axis=9.,seam=0.,nails=9.,tip=0.;
    ${bones(arm)}
    if(q.y>-.6){
      seam=0.;
      ${bones(fingers)}
      ${talons}
    }
    // Torn hair at the edge, in locks that lie along the arm.
    float rag=.11*sq(noise(vec2(q.x*9.+q.y*2.,q.y*5.-.3*clock)))+.04*noise(q*vec2(31.,17.));
    rag*=smoothstep(1.6,.2,q.y)*.8+.2;
    float edge=d-rag;
    float a=smoothstep(.015,-.015,edge);
    vec3 cool=mix(dye[0],dye[1],.55),tone=mix(cool,ember,jaw.z);
    // A dark round thing: dim at its edges, black in the middle, a rim that comes and goes.
    float lick=smoothstep(.4,.8,noise(q*vec2(2.3,1.7)-vec2(0.,.7*clock)));
    vec3 c=dye[0]*.008+tone*.09*exp(edge*7.);
    c+=mix(tone,dye[2],.35)*exp(-abs(edge)*48.)*(.12+.75*lick);
    // Current in the bones, and finer threads that fork away from it.
    float power=.45+.4*punch.y;
    c+=mix(tone,dye[2],.65)*power*(exp(-axis*85.)+.22*exp(-axis*17.));
    vec2 way=vec2(q.x*3.2+1.4*noise(q*2.3),q.y*1.5-.5*clock);
    float thread=pow(1.-abs(2.*noise(way)-1.),22.)+.5*pow(1.-abs(2.*noise(way*2.7+5.)-1.),16.);
    c+=tone*thread*.38*smoothstep(-.04,-.2,edge);
    // Between the fingers it is black.
    c*=1.-.75*seam*smoothstep(.45,.75,q.y);
    float nail=smoothstep(.01,-.01,nails);
    float keel=smoothstep(-.07,-.005,nails);
    vec3 horn=mix(vec3(.035,.02,.03),mix(ember,vec3(1.,.86,.66),.55)*.75,.12+.6*sq(keel)*smoothstep(-.05,.5,tip)+.2*smoothstep(.75,1.,tip));
    horn+=ember*.35*exp(-tip*9.);
    c=mix(c,horn,nail);
    a=max(a,nail)*claw.w;
    vec3 halo=tone*.13*exp(-max(d,0.)*7.)*claw.w*(1.-a)*smoothstep(2.2,1.7,abs(q.x))*smoothstep(2.7,2.2,q.y);
    float veil=.25*length(halo);
    gl_FragColor=vec4((c*a+halo)/max(a+veil,1e-3),a+veil);
  `,
    },
  );
}
