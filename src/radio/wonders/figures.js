import * as T from 'three';
import { stageGLSL } from '../stage.js';
import { noCull, shader, uniform } from '../../world.js';
import { steed, steedGLSL } from '../steed.js';
import { bird, birds, carve, horses, places } from './carving.js';
import { lanternGLSL, wall } from './lantern.js';

// Everything that stands on the drum: thirteen carvings of a horse, thirteen
// of a bird, one for each phase. An open lamp shows them all along their way,
// so a blur is many faint copies; as the flash gets shorter the copies draw
// together into one.
const copies = 10;
const close = 16;
const feathers = 13;

// Which part of the flame throws the shadows: a low one for the horses, so that
// their hooves stay on the ground, and a high one for the birds.
const flame = { horse: 0.55, pinions: 0.55, bird: 1.42, wings: 1.42 };

const seating = /* glsl */ `
  uniform vec4 ring,gait;
  uniform mat4 free;
  uniform float hand;
  attribute vec3 quill;
  varying vec3 at,norm,own;
  varying vec4 made;
  vec3 out_,way;
  float phase,fade;
  // The place of this figure in its ring.
  void sit(int id,float along){
    int i=id%${places},g=id/${places};
    phase=float((${places}-i)%${places})/${places}.;
    float shift=GHOSTS>1?ring.y*((float(g)+.5)/float(GHOSTS)-.5):0.;
    // Each copy is drawn out until it meets the next.
    if(GHOSTS>1)shift-=1.3*ring.y/float(GHOSTS)*(.5-.5*along);
    float a=hand*tau*(float(i)+shift)/${places}.+ring.x;
    out_=vec3(cos(a),0.,sin(a));
    way=vec3(-out_.z,0.,out_.x)*hand;
    // The place that one has left stays empty.
    float gap=abs(mod(a-ring.z+pi,tau)-pi);
    fade=GHOSTS>1?(1.-pow(1.-mix(.55,.2,ring.y),10./float(GHOSTS)))*smoothstep(.02,.12,ring.y):1.-smoothstep(.05,.3,ring.y);
    #ifdef HORSE
      if(ring.w>.5&&gap<pi/${places}.)fade=0.;
    #endif
  }
  // A wing is drawn flat, as out from the shoulder and back to the tail, and
  // then raised. The hand follows the arm a little late.
  vec3 raise(vec2 q,float side,float t){
    float a=.3+.68*cos(tau*t-1.5*q.x)-.3*q.x;
    return vec3(-q.y-.12*q.x,sin(a)*q.x,side*cos(a)*q.x);
  }
  vec2 bone(float s){
    return mix(vec2(0.),vec2(.27,-.13),min(1.,s/.5))+vec2(.22,.09)*max(0.,s-.5)*2.+vec2(0.,.03*sin(pi*min(1.,s/.5)));
  }
  void feather(float t,inout vec3 p,inout vec3 n){
    float s=mix(.04,1.,quill.x),row=quill.y,side=quill.z;
    float q=p.y+.5,x=p.x*2.;
    float open=smoothstep(.25,1.,s),lay=mix(1.72,.32,pow(open,1.15));
    vec2 lead=vec2(cos(lay),sin(lay)),off=vec2(-lead.y,lead.x);
    float len=mix(.27,.5,smoothstep(0.,.8,s))*(1.-.12*smoothstep(.88,1.,s))*(row>.5?.5:1.);
    float wide=mix(.055,.06,s)*pow(sin(pi*min(.985,.14+.84*q)),.5);
    vec2 e=bone(s)+lead*len*q+off*(x*wide-.07*len*q*q*open);
    p=raise(e,side,t);
    vec3 px=raise(e+off*.004,side,t)-p,pq=raise(e+lead*.004,side,t)-p;
    n=normalize(cross(px,pq));
    p+=n*(.01*row+.008*(1.-x*x));
    n=normalize(n-normalize(px)*x*.45);
    made=vec4(1.,q,x,s);
  }
`;
const shapes = {
  horse: 'stride(phase,p,n);own=position;made=vec4(0.,coat,0.);',
  bird: 'own=position;made=vec4(0.,coat,1.);p.y-=.045*cos(tau*(phase-.03));',
  wings: 'feather(phase,p,n);own=p;p=p*1.12+vec3(.09,.03-.045*cos(tau*(phase-.03)),0.);p.z+=.04*quill.z;',
  pinions: 'feather(phase,p,n);own=p;p=p*mix(.12,1.3,gait.z)+vec3(.13,.66,.05*quill.z);',
  pole: `own=p;made=vec4(2.,0.,0.,0.);p=vec3(p.x*.016,(p.y+.5)*.5,p.z*.016);`,
  // From the cap of the lamp up and out to the bird.
  arm: `own=p;made=vec4(2.,0.,0.,0.);float q=p.y+.5;
    p=vec3(p.x*.014,mix(-.66,-.02,sin(1.571*q))+p.z*.014,mix(-2.45,0.,q));`,
};
const porcelain = /* glsl */ `
  ${stageGLSL}
  ${lanternGLSL}
  uniform vec4 gait;
  varying vec3 at,norm,own;
  varying vec4 made;
  varying float seen;
  void main(){
    #ifdef MIRROR
      // Only where the lacquer is between it and us.
      vec3 q=mix(cameraPosition,at,(cameraPosition.y-${horses.floor})/(cameraPosition.y-at.y));
      if(length(q.xz)>2.66)discard;
    #endif
    vec3 n=normalize(norm),v=normalize(cameraPosition-at);
    bool leaf=abs(made.x-1.)<.5,body=made.x<.5;
    float fold=1.;
    if(body&&dot(n,v)<0.){
      #ifdef BLUR
        discard;
      #endif
      fold=.45;
      // Where a leg folds the skin over, take the slope of what is there.
      n=normalize(cross(dFdx(at),dFdy(at)));
      n*=dot(n,v)<0.?-1.:1.;
    }
    if(!body&&dot(n,v)<0.)n=-n;
    float nv=sat(dot(n,v)),edge=pow(1.-nv,3.),open=body?made.y*fold:1.;
    vec3 lamp=lampTint(),to=vec3(0.,1.05,0.)-at;
    #ifdef MIRROR
      to.y=2.*${horses.floor}-1.05-at.y;
    #endif
    float away=dot(to,to);
    to=normalize(to);
    vec3 key=normalize(vec3(-.5,.7,.62)),back=reflect(-v,n);
    vec3 base=vec3(.84,.82,.8);
    float hair=body?smoothstep(.25,.6,made.z):0.;
    vec3 gold=vec3(1.,.64,.24);
    #ifdef HORSE
      base=mix(base,gold*.8,hair);
      // A saddle cloth with a hem, and an eye.
      float cloth=min(1.-abs(own.x+.03)/.15,(own.y-.52)/.07);
      vec3 silk=mix(base,dye[2]*.8,smoothstep(0.,.03,cloth));
      base=mix(silk,gold*.8,smoothstep(0.,.03,cloth)*smoothstep(.24,.2,cloth));
      base=mix(base,vec3(.02),smoothstep(.02,.014,length(own.xy-vec2(.595,.79)))*step(.02,abs(own.z)));
    #endif
    if(made.w>.5&&body)base=mix(base,own.x>.28?gold*.8:dye[2]*.75,hair);
    if(leaf){
      // White at the shoulder, dyed towards the tip, with a pale shaft.
      float dyed=smoothstep(.15,.95,made.w*.55+made.y*.6);
      base=mix(vec3(.9,.88,.84),mix(dye[2],vec3(1.),.08)*.85,dyed*FREE_TINT);
      base*=1.-.35*smoothstep(.55,1.,abs(made.z))+.2*bell(made.z*9.);
      base*=.94+.1*sin(made.y*70.+abs(made.z)*8.);
    }
    if(made.x>1.5)base=gold*.7;
    float warm=dot(n,to),shine=dot(n,key);
    vec3 light=vec3(.075,.085,.12)+vec3(.95,.94,.96)*sat((shine+.25)/1.25)*mix(.5,1.,open);
    light+=lamp*3.4*sat((warm+.3)/1.3)/(.7+away)*open;
    // Thin porcelain lets the lamp through.
    vec3 c=base*light+lamp*lamp*(leaf?.42:.2)*sat(.35-warm)/(.4+.35*away)*(.4+edge);
    c+=around(back)*(.05+.55*edge)*open;
    c+=vec3(1.,.98,.94)*.55*pow(sat(dot(back,key)),70.)*open*(leaf?.3:1.);
    #ifdef LOOSE
      // The one that is free has the lamp inside.
      c+=(base*vec3(1.,.93,.82)*.19+lamp*edge*.7)*gait.y;
    #endif
    #ifdef MIRROR
      c*=.8*exp(-1.6*(${horses.floor}-at.y));
    #endif
    float cover=seen;
    #ifdef BLUR
      // An outline that moves is no outline.
      cover*=body?smoothstep(0.,.75,nv):1.-smoothstep(.4,1.,abs(made.z));
    #endif
    gl_FragColor=vec4(c,cover);
  }
`;

export function* cast(w) {
  const fine = yield* steed(0.026);
  yield;
  const rough = yield* steed(0.046);
  yield;
  const flier = yield* carved(bird, 0.03);
  yield;
  const plumes = quills(feathers, 2);
  const rod = new T.CylinderGeometry(1, 1, 1, 7, 10, true);
  const u = w.uniforms;
  u.joints = uniform(fine.joints);
  const add = (geometry, shape, { count = places, loose = false, look = '', order = 0, extra = {} }) => {
    const ghosts = count / places;
    const g = new T.InstancedBufferGeometry();
    g.index = geometry.index;
    for (const [key, value] of Object.entries(geometry.attributes)) g.setAttribute(key, value);
    g.instanceCount = count;
    const seat = shape === 'horse' || shape === 'pole' ? horses : birds;
    const shade = look === 'SHADE',
      mirror = look === 'MIRROR';
    const defines = [
      `#define GHOSTS ${Math.ceil(ghosts)}`,
      look && `#define ${look}`,
      ghosts > 1 && '#define BLUR',
      loose && '#define LOOSE',
      `#define FREE_TINT ${loose ? '.55' : '1.'}`,
      shape === 'horse' && '#define HORSE',
    ]
      .filter(Boolean)
      .join('\n');
    const vert = /* glsl */ `
      ${defines}
      ${stageGLSL}
      ${steedGLSL}
      ${seating}
      varying float seen,layer;
      void main(){
        vec3 p=position,n=normal;
        sit(gl_InstanceID,normal.x);
        ${loose ? 'phase=gait.x;fade=gait.w;' : ''}
        ${shapes[shape]}
        ${
          loose
            ? 'at=(free*vec4(p,1.)).xyz;norm=mat3(free)*n;'
            : `p*=${seat.scale};
               at=out_*(${seat.radius}+p.z)+way*p.x+vec3(0.,${seat.floor}+p.y,0.);
               norm=out_*n.z+way*n.x*(GHOSTS>1?1.-.85*ring.y:1.)+vec3(0.,n.y,0.);`
        }
        ${mirror ? `at.y=2.*${horses.floor}-at.y;norm.y=-norm.y;` : ''}
        ${shade ? `vec3 lamp=vec3(0.,${flame[shape]},0.);at=lamp+(at-lamp)*${wall - 0.05}/max(.4,length(at.xz));` : ''}
        seen=fade;
        gl_Position=fade<.004?vec4(0.,0.,9.,1.):projectionMatrix*viewMatrix*vec4(at,1.);
        layer=float(gl_InstanceID/${places});
      }`;
    const frag = shade
      ? /* glsl */ `
      ${stageGLSL}
      ${lanternGLSL}
      varying vec3 at;
      varying float seen,layer;
      void main(){
        if(at.y<0.||at.z>4.)discard;
        // All of one copy lies at one depth, so nothing in it is dark twice.
        gl_FragDepth=.9998-.000004*floor(layer+.5);
        gl_FragColor=vec4(nightTint()*.7,seen*mix(.86,.72,smoothstep(2.,6.5,at.y)));
      }`
      : defines + porcelain;
    const mesh = noCull(
      g,
      shader(u, vert, frag, {
        transparent: true,
        side: T.DoubleSide,
        forceSinglePass: true,
        depthFunc: shade ? T.LessDepth : T.LessEqualDepth,
        depthWrite: shade || ghosts <= 1,
        ...extra,
      }),
      order,
    );
    w.scene.add(mesh);
    // What cannot be seen now is not drawn at all.
    w.updates.push(() => {
      const width = u.ring.value.y;
      mesh.visible = loose ? u.gait.value.w > 0 : ghosts > 1 ? width > 0.02 : width < 0.3;
    });
  };
  const many = places * copies;
  for (const [sharp, soft, shape] of [
    [fine.geometry, rough.geometry, 'horse'],
    [flier, flier, 'bird'],
    [plumes, plumes, 'wings'],
  ]) {
    add(sharp, shape, { look: 'SHADE', order: -90 });
    add(soft, shape, { look: 'SHADE', order: -89, count: many });
    add(sharp, shape, { order: -5 });
    add(soft, shape, { order: 2, count: places * close });
    yield;
  }
  add(fine.geometry, 'horse', { look: 'MIRROR', order: -50 });
  add(rough.geometry, 'horse', { look: 'MIRROR', order: -49, count: many });
  for (const shape of ['pole', 'arm']) add(rod, shape, { order: -6 });
  yield;
  // The one that leaves, with wings of its own.
  const wide = quills(20, 2);
  for (const [geometry, shape] of [
    [fine.geometry, 'horse'],
    [wide, 'pinions'],
  ]) {
    add(geometry, shape, { count: 1, loose: true, look: 'SHADE', order: -88 });
    add(geometry, shape, { count: 1, loose: true, order: -4 });
  }
  const { dispose } = w;
  w.dispose = () => {
    dispose?.call(w);
    fine.joints.dispose();
    rough.joints.dispose();
  };
}

function* carved(rods, cell) {
  const { points, index } = yield* carve(rods, cell);
  const g = new T.BufferGeometry();
  const take = (from, n) =>
    new T.Float32BufferAttribute(
      points.flatMap((p) => p.slice(from, from + n)),
      n,
    );
  g.setAttribute('position', take(0, 3));
  g.setAttribute('normal', take(3, 3));
  g.setAttribute('coat', take(6, 2));
  g.setIndex(index);
  return g;
}

// Blades for two wings: which feather, which row, which side.
function quills(count, rows) {
  const blade = new T.PlaneGeometry(1, 1, 2, 7);
  const position = [],
    normal = [],
    quill = [],
    index = [];
  for (const side of [-1, 1])
    for (let row = 0; row < rows; row++)
      for (let i = 0; i < count; i++) {
        const first = position.length / 3;
        position.push(...blade.attributes.position.array);
        normal.push(...blade.attributes.normal.array);
        for (let k = 0; k < blade.attributes.position.count; k++) quill.push((i + 0.5) / count, row, side);
        for (const k of blade.index.array) index.push(first + k);
      }
  blade.dispose();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('quill', new T.Float32BufferAttribute(quill, 3));
  g.setIndex(index);
  return g;
}
