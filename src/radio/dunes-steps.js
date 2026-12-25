// What the caravan does to the sand, and the lanterns it carries. The moment
// and the place of each footfall come from the gait network's camel stride; the
// thrown sand, the filling of a print and the swing of a lantern are staging.
import * as T from 'three';
import { WITHERS, STEP } from './camel-walk.js';
import { batch, sheet } from './stage.js';

// The speed of the road, as in road().
const SPEED = 0.7;
// Legs of the stride table in the order LH LF RH RF: the hip and the side.
const LEGS = [
  [-0.62, -0.17],
  [0.55, -0.16],
  [-0.62, 0.17],
  [0.55, 0.16],
];
const PHASES = 32,
  ROWS = 5;

// For each camel of the table and each leg: at what phase the foot comes down,
// and how far before the hip.
export function footPlants(steps) {
  const data = steps.texture.image.data;
  return [0, 1].flatMap((v) =>
    LEGS.map(([hip], leg) => {
      const read = (k, c) => data[4 * ((ROWS * v + leg) * PHASES + (k % PHASES)) + c];
      const at = (phase, c) => {
        const k = Math.floor(phase * PHASES),
          f = phase * PHASES - k;
        return read(k, c) * (1 - f) + read(k + 1, c) * f;
      };
      let low = Infinity;
      for (let k = 0; k < PHASES; k++) low = Math.min(low, read(k, 1));
      // The end of the longest swing.
      let best = 0,
        down = 0,
        up = 0;
      for (let i = 0; i < 256; i++) {
        if (at((i % 128) / 128, 1) > low + 0.02) up++;
        else {
          if (up > best) {
            best = up;
            down = (i % 128) / 128;
          }
          up = 0;
        }
      }
      return new T.Vector2(down, hip + at(down, 0) * WITHERS * STEP + 0.045);
    }),
  );
}

// Where a foot last came down, `back` strides ago. Needs the walk.
const plant = /* glsl */ `
uniform vec2 footPlant[8];
const float LEGZ[4]=float[4](${LEGS.map(([, z]) => z.toFixed(2)).join(',')});
vec3 planted(int leg,float back,out float since,out float stride){
  float r=hash21(vec2(id,2.));
  big=id==3.||id==8.?GIANT:.93+.16*r;
  int v=int(mod(id,2.));
  vec2 f=footPlant[v*4+leg];
  stride=(v==0?camelStride.x:camelStride.y)*${(WITHERS * STEP).toFixed(4)}*big;
  since=fract(stepPhase(big)-f.x)+back;
  float x=along()-since*stride+f.y*big;
  return vec3(x*hand(),0.,seat().z+LEGZ[leg]*big);
}
`;

export function sandSteps(w, { count, sky, sand, ground, walk, plants }) {
  w.uniforms.footPlant = { value: plants };
  const still = walk.replace('attribute float bone,cloth;', 'const float bone=0.,cloth=0.;');
  // Three prints behind every foot; the oldest has all but filled.
  sheet(
    w,
    count * 4 * 3,
    3,
    3,
    /* glsl */ `
    int n=idx;
    id=float(n/12);
    float since,stride;
    vec3 c=planted(n%4,float((n/4)%3),since,stride);
    age=since;
    vec2 e=(st-.5)*2.;
    own=e*1.45;
    p=c+vec3(e.x*.17*hand(),0.,e.y*.13)*big*(1.-.12*smoothstep(.8,2.2,since));
    p.y=elevation(p.xz)+.014;
    nn=slope(p.xz,.2);
    lee=sunward().x*hand();
  `,
    {
      order: 0.5,
      code: sky + sand + 'varying vec3 nn;varying vec2 own;varying float age,lee;' + still + plant,
      fragmentCode: sky + ground + 'varying vec3 nn;varying vec2 own;varying float age,lee;',
      material: {
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      },
      fragment: /* glsl */ `
    // Two broad toes, and a rim of pushed sand.
    vec2 q=own;
    float notch=smoothstep(.2,.05,abs(q.y))*smoothstep(.35,.7,q.x);
    float r=length(q*vec2(.95,1.))+.45*notch+.08*noise(q*4.+at.x*3.);
    float hole=1.-smoothstep(.82,.98,r),rim=smoothstep(.9,1.02,r)*(1.-smoothstep(1.08,1.34,r));
    float fresh=1.-smoothstep(.7,2.1,age);
    float a=max(hole*.7,rim*.75)*fresh;
    if(a<.004)discard;
    vec3 c=sandColor(at,normalize(nn),1.-cover(at));
    // The wall toward the light is in shade, the far one catches it.
    float wall=clamp(q.x*lee*1.4-q.y*.6,-1.,1.);
    c=hole>rim?c*(.82+.42*wall):c*(1.3-.2*wall);
    gl_FragColor=vec4(misted(c,at),a);
  `,
    },
  );
  // A few clods from under each foot as it comes down.
  batch(
    w,
    new T.IcosahedronGeometry(1, 0),
    count * 4 * 5,
    /* glsl */ `
    int n=idx;
    id=float(n/20);
    float since,stride;
    vec3 c=planted(n%4,0.,since,stride);
    float k=float((n/4)%5),seed=float(n)+floor((along()-since*stride)*3.);
    float r1=hash21(vec2(seed,1.)),r2=hash21(vec2(seed,2.)),r3=hash21(vec2(seed,3.));
    float t=since*stride/${SPEED.toFixed(2)};
    float up=.45+.75*r2,air=2.*up/5.;
    float flown=min(t,air);
    vec2 go=vec2(hand()*(.1+.45*r1),(r3-.5)*.9+.12*(k-2.))*big;
    float size=(.016+.028*r2*r2)*big*(1.-smoothstep(.9+r1*.6,2.2,t));
    vec3 q=position*vec3(1.,.7,1.1);
    q.xy=turn(r3*6.3+flown*9.*(r1-.5))*q.xy;
    q.yz=turn(r1*6.3+flown*7.*(r2-.5))*q.yz;
    p=c+vec3(go.x*flown+hand()*(.04+.06*r1)*big,0.,go.y*flown+(r2-.5)*.14);
    p.y=elevation(p.xz)+max(0.,up*flown-2.5*flown*flown)+size*.45+.01;
    p+=q*size;
  `,
    {
      order: 0.6,
      code: sky + sand + still + plant,
      fragmentCode: sky + ground,
      material: { side: T.DoubleSide },
      fragment: /* glsl */ `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    if(dot(n,cameraPosition-at)<0.)n=-n;
    // Sand as lit as the ground it came from, shaded only by its own faces.
    vec3 c=sandColor(at,vec3(0.,1.,0.),1.-cover(at))*(.72+.28*sat(dot(n,sunward())+.2));
    gl_FragColor=vec4(misted(c,at),1.);
  `,
    },
  );
  // And a low puff that the wind takes back along the line, torn as it goes.
  sheet(
    w,
    count * 4,
    1,
    1,
    /* glsl */ `
    int n=idx;
    id=float(n/4);
    float since,stride;
    vec3 c=planted(n%4,0.,since,stride);
    float t=since*stride/${SPEED.toFixed(2)},run=1.-exp(-3.*t);
    float wide=(.1+.34*run)*big;
    p=c+vec3(-hand()*.6*run*big,.05*run,.16*run);
    p.y=elevation(p.xz)+.02;
    p+=vec3((st.x-.5)*wide*2.,(st.y-.25)*wide*.75,0.);
    own=(st-.5)*2.;
    age=t;
    lee=hash21(vec2(id,float(n%4)+floor((along()-since*stride)*3.)));
    if(t>1.4)p=vec3(0.,-60.,0.);
  `,
    {
      order: 0.7,
      code: sky + sand + 'varying vec2 own;varying float age,lee;' + still + plant,
      fragmentCode: sky + ground + 'varying vec2 own;varying float age,lee;',
      material: { transparent: true, depthWrite: false, side: T.DoubleSide },
      fragment: /* glsl */ `
    float torn=noise(own*vec2(2.5,3.5)+lee*31.+vec2(age*1.5,-age*2.));
    torn=.65*torn+.35*noise(own*7.+lee*11.);
    float a=smoothstep(1.,.2,length(own))*smoothstep(.22+.4*age,.5+.4*age,torn)*smoothstep(0.,.06,age);
    if(a<.01)discard;
    vec3 c=sandColor(at,vec3(0.,1.,0.),1.-cover(at))*1.5;
    gl_FragColor=vec4(misted(c,at),.75*a);
  `,
    },
  );
}

// A lantern: the cord, one long as measured, then iron cap, glass and foot.
function lantern() {
  const position = [],
    part = [];
  const add = (geometry, kind, y) => {
    const g = geometry.toNonIndexed();
    g.translate(0, y, 0);
    for (let i = 0; i < g.attributes.position.count; i++) {
      position.push(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
      part.push(kind);
    }
    g.dispose();
    geometry.dispose();
  };
  add(new T.CylinderGeometry(0.013, 0.013, 1, 5, 1, true), 0, -0.5);
  add(new T.ConeGeometry(0.085, 0.07, 8), 1, -0.035);
  add(new T.CylinderGeometry(0.06, 0.048, 0.105, 8, 1, true), 2, -0.122);
  add(new T.CylinderGeometry(0.066, 0.042, 0.035, 8), 1, -0.19);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 1));
  return g;
}

const CORD = 0.24;

export function lanterns(w, { count, sky, sand, ground, walk }) {
  // It hangs from the underside of the neck and swings a little behind the step.
  const hang =
    walk.replace('attribute float bone,cloth;', 'float bone=1.,cloth=0.;') +
    /* glsl */ `
    vec3 hung(out vec2 way){
      rear=0.;
      vec3 n=vec3(0.,0.,1.);
      vec3 home=seat();
      vec3 a=pose(vec3(1.05,1.24,0.),n);
      float swing=.2*sin(2.*tau*stepPhase(big)-1.9)+.05*sin(1.3*clock+id*2.3);
      way=vec2(hand()*sin(swing),-cos(swing));
      return home+a;
    }
  `;
  const geometry = lantern();
  batch(
    w,
    geometry,
    count,
    /* glsl */ `
    vec2 way;
    vec3 a=hung(way);
    vec3 q=position;
    if(part<.5){
      float down=-q.y*${CORD.toFixed(2)};
      p=a+vec3(way*down+vec2(q.x,0.),q.z)*vec3(big,big,big);
    }else{
      q.xy=mat2(-way.y,way.x,-way.x,-way.y)*q.xy;
      p=a+(vec3(way*${CORD.toFixed(2)},0.)+q)*big;
    }
    kind=part;own=position;
    paint=vec3(1.7,.55,.11)*(.6+.9*beat(int(id)));
  `,
    {
      code: sky + sand + 'attribute float part;varying float kind;varying vec3 own;' + hang,
      fragmentCode: sky + 'varying float kind;varying vec3 own;',
      material: { side: T.DoubleSide },
      fragment: /* glsl */ `
    vec3 c=vec3(.05,.028,.018);
    // Iron, warmed by its own flame; horn panes between four ribs.
    if(kind>1.5)c=paint*(.75+.5*smoothstep(-.19,-.08,own.y))*(1.-.75*step(.86,abs(sin(2.*atan(own.z,own.x)))));
    else if(kind>.5)c=vec3(.045,.02,.012)+vec3(.55,.2,.05)*step(own.y,-.06)*step(-.085,own.y);
    else c=vec3(.16,.085,.045);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  const { dispose } = w;
  w.dispose = () => {
    geometry.dispose();
    dispose?.call(w);
  };
  // The light it throws: on the sand itself, over every ripple and into every
  // print, with the legs of its camel dark in it.
  sheet(
    w,
    count,
    12,
    12,
    /* glsl */ `
    vec2 way;
    vec3 a=hung(way)+vec3(way*${(CORD + 0.125).toFixed(3)},0.)*big;
    reach=mix(2.35,3.,scene.x)*big;
    own=(st-.5)*2.;
    // Closer rows in the middle.
    own*=.45+.55*abs(own);
    p=vec3(a.x+own.x*reach,0.,a.z+own.y*reach);
    p.y=elevation(p.xz);
    nn=slopeAt(p.xz,p.y,.25);
    p.y+=.03;
    lamp=a;
    paint=vec3(1.7,.5,.1)*(.6+.9*beat(int(id)));
    // Where each foot stands, beside the lamp.
    vec4 fl=stepRow(1,stepPhase(big)),fr=stepRow(3,stepPhase(big));
    vec3 home=seat();
    feet=vec4(home.x+hand()*(.55+fl.x*${(WITHERS * STEP).toFixed(4)})*big,home.z-.16*big,home.x+hand()*(.55+fr.x*${(WITHERS * STEP).toFixed(4)})*big,home.z+.16*big);
    lifts=vec2(fl.y,fr.y);
    thick=big;
  `,
    {
      order: 1.5,
      code:
        sky + sand + 'varying vec3 nn,lamp;varying vec2 own,lifts;varying vec4 feet;varying float reach,thick;' + hang,
      fragmentCode:
        sky +
        ground +
        /* glsl */ `varying vec3 nn,lamp;varying vec2 own,lifts;varying vec4 feet;varying float reach,thick;
      // The shade of an upright leg in a light close by.
      float legShade(vec2 x,vec2 foot,float lift){
        vec2 ray=foot-lamp.xz,q=x-foot;
        float l=max(length(ray),.05);
        ray/=l;
        float along=dot(q,ray),off=abs(dot(q,vec2(-ray.y,ray.x)));
        float wide=.065*thick*(1.+max(0.,along)/l);
        float soft=.015+.12*max(0.,along)+.5*lift;
        return smoothstep(wide+soft,wide-soft,off)*smoothstep(-.03,.06,along-.6*lift)*exp(-.7*max(0.,along));
      }`,
      material: {
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -6,
      },
      fragment: /* glsl */ `
    vec3 way=lamp-at;
    float d2=dot(way,way),edge=smoothstep(1.,.45,length(own));
    if(edge<=0.)discard;
    float px=max(length(fwidth(at.xz)),.002);
    float relief=ripple(at.xz,px)-ripple(at.xz+normalize(way.xz+1e-4)*.09,px);
    float turned=sat(dot(normalize(nn),way/sqrt(d2))+.07*relief);
    float shade=max(legShade(at.xz,feet.xy,lifts.x),legShade(at.xz,feet.zw,lifts.y));
    vec3 c=vec3(.52,.4,.3)*paint*turned/(.35+d2)*(1.-.75*shade)*edge;
    gl_FragColor=vec4(c*(.62+.35*scene.x),1.);
  `,
    },
  );
  // And its glow.
  const glow = /* glsl */ `
    vec2 way;
    vec3 a=hung(way);
    p=a+vec3(way*${(CORD + 0.125).toFixed(3)},0.)*big;
    size=.3;
    paint=vec3(1.7,.5,.1)*(.6+.9*beat(int(id)));
    alpha=.42;
  `;
  return { glow, code: sky + sand + hang };
}
