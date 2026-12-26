import * as T from 'three';
import { stageGLSL } from '../stage.js';
import { noCull, shader, uniform } from '../../world.js';
import { steed, steedGLSL } from '../steed.js';
import { bird, birds, carve, horses, places } from './carving.js';
import { eye, lips, noble, nostril } from './noble.js';
import { lanternGLSL } from './lantern.js';
import { imprint } from './imprint.js';
import { instanced, pairs, seating, shapes } from './posture.js';

// Everything that stands on the drum: thirteen carvings of a horse, thirteen
// of a bird, one for each phase; and up to three pairs that have left it, a
// bird that becomes the wings of a horse.
const feathers = 17;

// What is painted on the glaze of a horse, in the coordinates of its rest.
const paint = /* glsl */ `
  float strapped(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-sat(dot(p-a,d)/dot(d,d))*d);}
  float strap(vec2 p,vec2 a,vec2 b,float r){return smoothstep(r,r-.005,strapped(p,a,b));}
  float rose(vec2 p,float r){
    float a=atan(p.y,p.x);
    return smoothstep(r,r*.8,length(p)*(1.25-.25*cos(5.*a)));
  }
`;
// Ivory, dapple, chestnut, ebony and palomino, each with its own mane (and how
// much of that is gilt), and saddle cloths in four colors.
const coats = /* glsl */ `
  const vec3 hides[5]=vec3[5](vec3(.29,.245,.19),vec3(.05,.055,.085),vec3(.16,.047,.024),vec3(.018,.016,.03),vec3(.15,.083,.035));
  const vec4 manes[5]=vec4[5](vec4(1.,.64,.24,1.),vec4(.86,.84,.8,0.),vec4(.9,.62,.28,.25),vec4(1.,.64,.24,1.),vec4(.9,.86,.76,0.));
  const int order[${places}]=int[${places}](0,2,1,4,3,0,2,4,1,0,3,2,4);
  flat varying vec3 hide,cloth_;
  flat varying vec4 mane;
  flat varying float breed;
`;
const dress = /* glsl */ `
  void dress(float seat){
    int j=int(mod(floor(seat+.5)+${places * 4}.,${places}.)),k=order[j%${places}];
    hide=hides[k];mane=manes[k];breed=float(k);
    int q=j%4;
    cloth_=q==0?dye[2]*.5:q==1?vec3(.21,.017,.03):q==2?vec3(.026,.05,.135):vec3(.016,.1,.075);
    if(k==2&&q==1)cloth_=dye[2]*.72;
  }
`;
const carved_ = /* glsl */ `
  ${stageGLSL}
  ${lanternGLSL}
  ${paint}
  ${coats}
  varying vec3 at,norm,own;
  varying vec4 made;
  varying float seen,lit;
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
      fold=.85;
      // Where a leg folds the skin over, take the slope of what is there.
      n=normalize(cross(dFdx(at),dFdy(at)));
      n*=dot(n,v)<0.?-1.:1.;
    }
    if(!body&&dot(n,v)<0.)n=-n;
    float hair=body?smoothstep(.25,.6,made.z):0.;
    #ifdef HORSE
      // Locks in the mane and the tail.
      float q_=(-.39-own.x)/.4;
      float lock=own.x<-.36?sin((own.y+.14*q_*q_)*105.+own.x*9.+own.z*40.):sin(dot(own.xy,vec2(.84,-.54))*88.+own.z*20.);
      float tress=hair*step(.3,own.y);
      n=normalize(n+tress*.3*lock*vec3(0.,1.,0.));
      // The grain of the wood under the paint, and the marks of the chisel.
      float grain=noise(vec2(own.x*7.+own.z*9.,own.y*95.+6.*noise(own.xy*5.))),chips=noise(own.xy*31.+own.z*17.);
      n=normalize(n+.08*(chips-.5)*vec3(.6,1.,.3));
    #endif
    float nv=sat(dot(n,v)),edge=pow(1.-nv,3.),open=body?made.y*fold:1.;
    vec3 lamp=lampTint(),to=vec3(0.,1.05,0.)-at;
    #ifdef MIRROR
      to.y=2.*${horses.floor}-1.05-at.y;
    #endif
    float away=dot(to,to);
    to=normalize(to);
    vec3 key=normalize(vec3(-.5,.7,.62)),back=reflect(-v,n);
    vec3 base=vec3(.84,.82,.8);
    float gilt=0.,skin=1.;
    vec3 gold=vec3(1.,.64,.24);
    #ifdef HORSE
      gilt=hair*(own.y>.3?mane.w:.55);
      vec2 o=own.xy;
      float side=step(.02,abs(own.z));
      int kind=int(breed+.5);
      base=hide;
      if(kind==1)base=mix(base,vec3(.74,.75,.74),smoothstep(.42,.8,noise(o*24.+own.z*11.))*smoothstep(.36,.6,own.y)*.6);
      if(kind==2||kind==3)base=mix(base,vec3(.8,.75,.66),smoothstep(.2,.17,own.y+.02*sin(own.x*90.)));
      if(kind==0||kind==4)base*=mix(vec3(1.),vec3(.8,.62,.5),smoothstep(.3,.08,own.y)*.6);
      base*=.88+.2*grain;
      base=mix(base,mane.rgb*(.86+.14*lock),hair*step(.3,own.y)*(1.-mane.w));
      base*=1.-.36*tress*smoothstep(-.45,-1.,lock);
      // A saddle cloth with a hem and roses, the saddle, harness and an eye.
      float cloth=min(1.-abs(own.x+.03)/.15,(own.y-.52)/.07);
      base=mix(base,cloth_,smoothstep(0.,.03,cloth));
      skin-=smoothstep(0.,.03,cloth);
      base=mix(base,vec3(.95,.9,.82),rose(vec2(own.x+.03,own.y-.585),.03)*side);
      float seat_=max(abs(own.x+.03)/.095,(.64-own.y)/.02+.5);
      base=mix(base,vec3(.2,.045,.02)*(.8+.4*chips),smoothstep(1.04,.98,seat_));
      gilt=max(gilt,smoothstep(1.2,1.12,seat_)*smoothstep(.98,1.04,seat_));
      gilt=max(gilt,smoothstep(0.,.03,cloth)*smoothstep(.24,.2,cloth));
      gilt=max(gilt,strap(o,vec2(.12,.6),vec2(.32,.55),.013));
      gilt=max(gilt,strap(o,vec2(-.18,.62),vec2(-.4,.6),.011));
      gilt=max(gilt,side*max(strap(o,vec2(.5,.87),vec2(.625,.735),.009),strap(o,vec2(.61,.8),vec2(.63,.68),.01)));
      // Jewels along the breast strap and on the crupper.
      vec2 bead=o-vec2(.12,.6);
      float along=dot(bead,vec2(.9701,-.2425)),step_=.04;
      float gem=length(vec2((fract((along+abs(own.z))/step_)-.5)*step_,dot(bead,vec2(.2425,.9701))))+step(.2,abs(along-.1));
      gilt*=1.-smoothstep(.009,.007,gem);
      base=mix(base,vec3(.7,.02,.05),smoothstep(.009,.007,gem));
      base=mix(base,cloth_,rose(o-vec2(-.27,.665),.045)*side);
      // A gilt rose with a stone on the chest.
      vec2 front=vec2(own.z,own.y-.545);
      float chest=step(.22,own.x);
      gilt=max(gilt,rose(front,.052)*chest);
      base=mix(base,vec3(.7,.02,.05),smoothstep(.016,.013,length(front))*chest);
      gilt*=1.-smoothstep(.016,.013,length(front))*chest;
      skin*=1.-smoothstep(.016,.013,length(front))*chest;
      skin*=(1.-smoothstep(.009,.007,gem))*(1.-rose(o-vec2(-.27,.665),.045)*side);
      gilt=max(gilt,rose(o-vec2(-.27,.665),.015)*side);
      vec2 sight=own.xy-vec2(${eye});
      float eye=length(sight*vec2(1.,1.2));
      // The nostril and the line of the mouth.
      float muzzle=max(smoothstep(.011,.006,length((o-vec2(${nostril}))*vec2(1.,1.3))),.7*smoothstep(.0045,.002,strapped(o,vec2(${lips[0]}),vec2(${lips[1]}))));
      base=mix(base,base*vec3(.2,.14,.13),muzzle*step(.006,abs(own.z)));
      skin*=1.-.75*muzzle*step(.006,abs(own.z));
      base=mix(base,vec3(.02,.012,.01),smoothstep(.02,.014,eye)*side);
      skin*=1.-smoothstep(.024,.02,eye)*side;
      if(kind==3||lit>.5)base=mix(base,vec3(.5,.36,.2),smoothstep(.027,.023,eye)*smoothstep(.019,.022,eye)*side);
      base+=vec3(1.8,.4,.06)*smoothstep(.013,.005,length(sight))*side;
      gilt*=1.-smoothstep(.022,.018,eye)*side;
    #endif
    if(made.w>.5&&body){gilt=own.x>.28?hair:0.;if(own.x<=.28)base=mix(base,dye[2]*.75,hair);
      base=mix(base,vec3(.02),smoothstep(.017,.012,length(own.xy-vec2(.29,.11)))*step(.02,abs(own.z)));}
    if(leaf){
      // White at the shoulder, dyed towards the tip, with a pale shaft.
      float dyed=smoothstep(.15,.95,made.w*.55+made.y*.6);
      base=mix(vec3(.05,.035,.075),mix(dye[2],vec3(.1,.05,.3),.4)*.4,dyed*(1.-.75*lit));
      base*=1.-.35*smoothstep(.55,1.,abs(made.z))+.2*bell(made.z*9.);
      base*=.94+.1*sin(made.y*70.+abs(made.z)*8.);
      base*=mix(1.,.72+.4*made.y,lit);
    }
    if(made.x>1.5)gilt=1.;
    base=mix(base,gold*.78,gilt);
    // Those that fly turn to gold and ivory all through.
    base=mix(base,mix(vec3(1.,.85,.58),base,leaf?1.:max(gilt,1.-skin)),lit);
    float satin=0.;
    #ifdef HORSE
      satin=1.-gilt;
      base*=1.-.3*gilt*smoothstep(.2,-.9,lock)*hair;
    #endif
    float warm=dot(n,to),shine=dot(n,key);
    vec3 light=vec3(.07,.085,.13)+vec3(.8,.84,.95)*sat((shine+.25)/1.25)*mix(.4,1.,open)*(1.-.45*dusk);
    light+=lamp*4.2*sat((warm+.3)/1.3)/(.7+away)*open;
    // Those that carry the light give some to the others.
    for(int i=0;i<${pairs};i++){
      vec3 l=torches[i].xyz-at;float d=dot(l,l);
      light+=vec3(1.,.8,.52)*torches[i].w*2.4*sat(dot(n,l)/sqrt(d+.01)*.7+.3)/(.6+d)*(1.-lit);
    }
    // Thin porcelain lets the lamp through.
    vec3 c=base*light+lamp*lamp*(leaf?.42:.2*(1.-satin))*sat(.35-warm)/(.4+.35*away)*(.4+edge);
    c+=around(back)*mix(vec3(.06+.6*edge)*(1.-.68*satin),gold*1.5,gilt)*open;
    c+=mix(vec3(1.,.98,.94)*.55,gold*1.2,gilt)*pow(sat(dot(back,key)),mix(80.-60.*satin,22.,gilt))*open*(leaf?.3:1.-.79*satin);
    // The lamp mirrored in the glaze.
    c+=lamp*lamp*1.1*pow(sat(dot(back,to)),40.-25.*satin)*open*(leaf?.2:1.-.8*satin);
    if(lit>0.){
      // The flame is inside: it glows through where the body is thin, and
      // keeps its modelling where it is not.
      vec3 heart=base*mix(vec3(.8,.27,.06),vec3(1.,.9,.72),nv*sqrt(nv))*(.12+.22*nv*nv+.95*sq(sat(.35+.65*shine))+.1*open)*mix(.4,1.,open);
      heart+=vec3(1.,.5,.16)*(.02+.5*edge)+vec3(1.,.86,.6)*(.7*pow(sat(dot(back,key)),26.)+.25*around(back));
      c=mix(c,heart*(leaf?.92:.98),lit*.86);
    }
    #ifdef MIRROR
      c*=.8*exp(-1.6*(${horses.floor}-at.y));
    #endif
    gl_FragColor=vec4(c,seen);
  }
`;

export function* cast(w) {
  const fine = yield* steed(0.021, noble);
  yield;
  const flier = yield* carved(bird, 0.03);
  yield;
  const plumes = quills(feathers, 2);
  const rod = new T.CylinderGeometry(1, 1, 1, 7, 10, true);
  const u = w.uniforms;
  u.joints = uniform(fine.joints);
  const add = (geometry, shape, { loose = '', mirror = false, order = 0 } = {}) => {
    const solid = instanced(geometry, loose ? pairs : places);
    const material = (options) =>
      shader(
        u,
        figureVertex(shape, loose, mirror),
        `${shape === 'horse' ? '#define HORSE\n' : ''}${mirror ? '#define MIRROR\n' : ''}${carved_}`,
        { transparent: true, side: T.DoubleSide, forceSinglePass: true, ...options },
      );
    const mesh = noCull(solid, material(), order);
    w.scene.add(mesh);
    if (!loose && !mirror) {
      // While they are half seen, only the side that faces us may show.
      const front = noCull(solid, material({ colorWrite: false }), order - 0.5);
      w.scene.add(front);
      w.updates.push(() => (front.visible = u.ring.value.y > 0.03));
    }
    if (loose) w.updates.push(() => (mesh.visible = u.gait.value.some((g) => g.z > 0)));
  };
  for (const [geometry, shape] of [
    [fine.geometry, 'horse'],
    [flier, 'bird'],
    [plumes, 'wings'],
    [rod, 'pole'],
    [rod, 'arm'],
  ])
    add(geometry, shape, { order: -5 });
  add(fine.geometry, 'horse', { mirror: true, order: -50 });
  yield;
  add(fine.geometry, 'horse', { loose: 'free', order: -4 });
  add(flier, 'bird', { loose: 'nest', order: -4 });
  add(plumes, 'pinions', { loose: 'pinion', order: -4 });
  yield;
  yield* imprint(w, { horse: fine.geometry, bird: flier, wings: plumes });
  const { dispose } = w;
  w.dispose = () => {
    dispose?.call(w);
    fine.joints.dispose();
  };
}

function figureVertex(shape, loose, mirror) {
  const seat = shape === 'horse' || shape === 'pole' ? horses : birds;
  const gone = shape === 'horse' ? 'y' : 'z';
  return /* glsl */ `
    ${stageGLSL}
    ${steedGLSL}
    ${seating}
    ${coats}
    ${dress}
    uniform float hues[${pairs}];
    varying vec3 at,norm,own;
    varying vec4 made;
    varying float seen,lit;
    void main(){
      vec3 p=position,n=normal;
      int i=gl_InstanceID;
      ${
        loose
          ? `float phase=gait[i].x;
             dress(hues[i]);
             ${shapes[shape]}
             at=(${loose}[i]*vec4(p,1.)).xyz;norm=mat3(${loose}[i])*n;
             seen=gait[i].z;
             // The light starts at the wings and runs through the horse.
             lit=${shape === 'horse' ? 'smoothstep(0.,.3,gait[i].y*1.25-length(own-vec3(.1,.66,0.)))' : 'smoothstep(0.,.3,gait[i].y)'};`
          : `float phase=phaseOf(i);
             dress(float(i)+ring.z);
             ${shapes[shape]}
             float a=hand*tau*float(i)/${places}.+ring.x;
             vec3 out_=vec3(cos(a),0.,sin(a)),way=vec3(-out_.z,0.,out_.x)*hand;
             p*=${seat.scale};
             at=out_*(${seat.radius}+p.z)+way*p.x+vec3(0.,${seat.floor}+p.y,0.);
             norm=out_*n.z+way*n.x+vec3(0.,n.y,0.);
             // However fast it turns, something of them is always there.
             seen=1.-.5*smoothstep(.05,.3,ring.y);
             lit=0.;
             // The place of one that has left stays empty.
             for(int k=0;k<${pairs};k++)
               if(abs(mod(a-seats[k].x+pi,tau)-pi)<pi/${places}.)seen*=1.-${shape === 'pole' || shape === 'arm' ? '0.' : `seats[k].${gone}`};`
      }
      ${mirror ? `at.y=2.*${horses.floor}-at.y;norm.y=-norm.y;` : ''}
      gl_Position=seen<.004?vec4(0.,0.,9.,1.):projectionMatrix*viewMatrix*vec4(at,1.);
    }`;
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
