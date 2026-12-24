// What holds things up in the avenue, and where its traffic goes.
import * as T from 'three';
import { batch } from './stage.js';
import { street, townGLSL } from './metropolis-town.js';

// Under the house on arches the traffic of the avenue leaves and joins it by two
// garage doors, one in each side wall. A car is wholly inside, `deep` beyond the
// wall, before its loop turns over.
export const door = { z: -16, deep: 3.3, wide: 3.6, high: 2 };

export const garageGLSL = /* glsl */ `
  // A lane that comes out of a door and turns into the avenue: \`s\` along the
  // way from inside the house, \`side\` the wall, \`lane\` how far from the middle.
  // Returns x, z and the heading going away from the door.
  vec4 doorway(float s,float side,float lane){
    float turn=street-lane,bend=1.570796*turn,z=${door.z.toFixed(1)};
    if(s<${door.deep.toFixed(2)})return vec4(side*(street+${door.deep.toFixed(2)}-s),z,-side,0.);
    s-=${door.deep.toFixed(2)};
    if(s<bend){
      float a=s/turn;
      return vec4(side*(street-turn*sin(a)),z-turn+turn*cos(a),-side*cos(a),-sin(a));
    }
    return vec4(side*lane,z-turn-(s-bend),0.,-1.);
  }
`;

// The two doors: a dark mouth on the wall, lit jambs and a lamp over it.
export function garages(w) {
  const { z, wide, high } = door,
    half = wide / 2;
  const mesh = batch(
    w,
    new T.BoxGeometry(),
    8,
    /* glsl */ `
    float side=float(idx/4)*2.-1.;
    int k=idx%4;
    part=float(k);
    // The mouth, its two jambs, and the lintel.
    vec3 size_=k==0?vec3(.04,${high.toFixed(2)},${wide.toFixed(2)}):k<3?vec3(.22,${(high + 0.1).toFixed(2)},.2):vec3(.5,.24,${(wide + 0.4).toFixed(2)});
    vec3 at_=vec3(side*(street-.02),${(high / 2).toFixed(2)},${z.toFixed(1)});
    if(k==1||k==2){at_.z+=(k==1?-1.:1.)*${(half + 0.1).toFixed(2)};at_.x=side*(street-.11);}
    if(k==3){at_.y=${(high + 0.12).toFixed(2)};at_.x=side*(street-.25);}
    p=p*size_+at_;
    facing=normal;
  `,
    {
      code: townGLSL + 'varying vec3 facing;flat varying float part;',
      fragmentCode: townGLSL + 'varying vec3 facing;flat varying float part;',
      fragment: /* glsl */ `
    vec3 sodium=vec3(1.,.56,.2);
    float dark=1.-.85*current(at).x;
    vec3 c;
    if(part<.5){
      // Inside, a lamp under the ceiling lights the top of the opening.
      float up=at.y/${high.toFixed(2)},deep=(at.z-(${z.toFixed(1)}))/${half.toFixed(2)};
      c=vec3(.003,.003,.006)+sodium*dark*.05*smoothstep(.55,1.,up)*(1.-deep*deep);
      c+=sodium*dark*.012*step(.82,fract(at.z*1.3))*step(up,.5);
    }else if(part<2.5){
      c=vec3(.035,.035,.05)+sodium*dark*.16*smoothstep(.3,1.,at.y/${high.toFixed(2)});
    }else{
      c=vec3(.035,.035,.05)+sodium*dark*(.05+1.3*bell((at.y-${(high + 0.02).toFixed(2)})*14.));
    }
    gl_FragColor=vec4(mix(c,haze(at.y),veil(at)),1.);
  `,
    },
  );
  mesh.name = 'garages';
  return mesh;
}

// Arms that carry the signs and lamps, and posts under the quay lamps.
export function brackets(w) {
  const signsCount = 46,
    lampsCount = 110;
  batch(
    w,
    new T.BoxGeometry(),
    signsCount * 3 + lampsCount,
    /* glsl */ `
    vec2 from,to;float z,thick=.17;
    if(idx<${signsCount * 3}){
      float sign_=floor(id/3.);
      int k=idx%3;
      float side=mod(sign_,2.)*2.-1.;
      float high=signHigh(sign_),base=signBase(sign_);
      z=signZ(sign_);
      // Thin iron, from just inside the sign's edge into the wall.
      float edge=street-.3,wall=street+1.1;
      // Two level arms into the sign, and a stay from higher up the wall.
      if(k<2){
        float y=base+(k==0?.3:high-.3);
        from=vec2(side*(edge-.12),y);to=vec2(side*wall,y);thick=.08;
      }else{
        from=vec2(side*(edge-.3),base+high-.3);to=vec2(side*wall,base+high+1.3);
        thick=.05;
      }
      paint=mix(dye[int(mod(sign_*1.7,3.))],vec3(1.),.08)*.5;
    }else{
      float n=id-${signsCount * 3}.;
      float side=mod(n,2.)*2.-1.,k=floor(n/2.);
      paint=mix(vec3(1.,.66,.3),dye[2],.2)*.3;
      if(k<18.){
        float x=side*(street+1.2+5.*k);
        from=vec2(x,0.);to=vec2(x,1.45);z=5.6;
      }else{
        from=vec2(side*(street-.35),3.5);to=vec2(side*(street+1.1),3.8);z=-8.-6.1*(k-18.);
        thick=.05;
      }
    }
    vec2 way=to-from;
    float len=length(way);
    way/=len;
    vec2 q=from+way*(position.x+.5)*len+vec2(-way.y,way.x)*position.y*thick;
    p=vec3(q,z+position.z*thick);
    // How near to what gives the light.
    st=vec2((position.x+.5)*len,len);
    facing=normal;
  `,
    {
      code: `${townGLSL}${signGLSL}varying vec3 facing;`,
      fragmentCode: townGLSL + 'varying vec3 facing;',
      fragment: /* glsl */ `
    float near=exp(-1.3*st.x);
    // Dark iron that catches the light of what it carries.
    vec3 c=vec3(.04,.042,.06)+paint*(.07+.5*near)*(1.-.8*current(at).x);
    c*=.7+.5*abs(facing.y)+.3*abs(facing.z);
    gl_FragColor=vec4(mix(c,haze(at.y),veil(at)),1.);
  `,
    },
  );
}

// Where each sign hangs, shared by the sign and the arms that hold it.
export const signGLSL = /* glsl */ `
  float signHigh(float n){readFields(int(n));return 3.2+2.8*abs(A.x)+1.4*hash21(vec2(n,salt));}
  float signZ(float n){readFields(int(n));return -18.-4.55*n-1.5*C.x;}
  float signBase(float n){return 4.7+2.6*hash21(vec2(n,3.));}
`;
