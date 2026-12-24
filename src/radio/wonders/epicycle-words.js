// The title has a plate of its own: a curved brass cartouche that runs round its
// groove over the head of the dial. The letters are cut into it, and molten gold
// runs along the cuts and sets as dark blue enamel. When the song is over the
// enamel drains and the plate runs back.
import * as T from 'three';
import { uniform } from '../../world.js';
import { inscribe, readable, wordsGLSL } from '../words.js';

// The plate's middle radius, half height, half angle and one em, in units of the dial.
export const cartoucheGLSL = /* glsl */ `
  uniform vec4 cartouche;
  // To the edge of the plate, negative inside it, as far as it has run out.
  float plated(vec2 p,float out_){
    if(out_<=0.)return 1.;
    float R=cartouche.x,ang=atan(p.x,p.y),end=mix(-cartouche.z,cartouche.z,out_);
    vec2 d=vec2(max(-cartouche.z-ang,ang-end)*R,abs(length(p)-R)-cartouche.y);
    vec2 c=d+.05;
    return length(max(c,0.))+min(max(c.x,c.y),0.)-.05;
  }
`;

export const dialGLSL = /* glsl */ `
  // The plate has a uniform of its own by the name of one of the helpers.
  #define inked wordsInked
  ${wordsGLSL}
  #undef inked
  ${cartoucheGLSL}
  uniform float named; // one plate of the two carries the name
  float runOut(){return smoothstep(0.,.3,wordsTake.x)*(1.-smoothstep(.55,1.,wordsTake.y))*step(.001,wordsTake.z);}
  void engrave(inout vec3 c,inout float lines,vec2 p,float aa,vec3 v,vec3 at){
    if(named<=0.||wordsTake.z<=0.||p.y<0.)return;
    float r=length(p),R=cartouche.x,hb=cartouche.y,em=cartouche.w,open=runOut();
    float d=plated(p,open);
    if(d>.1)return;
    // It stands proud of the lacquer and throws a short shadow.
    float under=plated(p+vec2(-.022,.032),open);
    c*=1.-.6*(1.-smoothstep(-.02,.05,under))*sat(d/aa+.5)*wordsTake.z;
    lines*=sat((d-.012)/aa+.5);
    float cover=sat(.5-d/aa)*wordsTake.z;
    if(cover<=0.)return;
    vec2 er=p/r;
    vec3 along=vec3(-er.y,er.x,0.);
    // A turned moulding along both edges, then a brushed field.
    float inset=-d;
    float lip=smoothstep(.028,.0,inset),bead=bell((inset-.045)*90.);
    float side=sign(r-R);
    float brushed=(noise(vec2(r*520.,atan(p.x,p.y)*9.))-.5)*smoothstep(.006,.002,aa);
    float ang=atan(p.x,p.y);
    vec2 q=vec2(.5*wordsBox.x+ang*R/em,(r-R)/em+.32);
    Words k=words(q);
    float groove=smoothstep(-.065,-.005,k.d);
    vec3 n=normalize(vec3(er*(side*lip*.9-.55*bead*sign(inset-.045)*side+.16*brushed)+along.xy*.05*sin(ang*7.),1.));
    vec3 plate_=metal(n,along,v,at,brass,.55)*.66+brass*brass*.04;
    plate_*=.92+.16*fbm(p*9.)-.2*bell((inset-.07)*120.);
    // Two blued screws hold its ends.
    for(float s=-1.;s<2.;s+=2.){
      float a_=s*(cartouche.z-.1/R);
      if(s>0.&&open<.99)break;
      vec2 o=p-R*vec2(sin(a_),cos(a_));
      float l=length(o),head=sat((.042-l)/aa+.5);
      vec3 m=normalize(vec3(o*14.,1.));
      vec3 blue=metal(m,along,v,at,vec3(.16,.28,.75),.95)+vec3(.01,.02,.06);
      blue*=1.-.8*sat((.007-abs(dot(o,vec2(.6,.8))))/aa+.5);
      plate_*=1.-.55*bell((l-.047)*140.);
      plate_=mix(plate_,blue,head);
    }
    float w=aa/em;
    float pen_=sat((wordsTake.x-.2)/.8)*1.02;
    float cut=smoothstep(0.,.02,pen_-k.s),drained=smoothstep(0.,.02,wordsTake.y*1.4-k.s);
    // The cut itself: dark along the upper wall, a bright lip below.
    Words low=words(q+vec2(.018,-.055)),high=words(q-vec2(.018,-.055));
    float edge=smoothstep(-.03,.03,low.d)-smoothstep(-.03,.03,high.d);
    plate_*=1.-.3*groove;
    plate_+=vec3(1.,.8,.45)*max(0.,-edge)*.55;
    plate_*=1.-.6*max(0.,edge);
    float fill=sat((k.d+.016)/w+.5);
    // Empty cuts before the pour, and after the enamel has drained.
    plate_=mix(plate_,brass*brass*.07,fill*.85);
    float wet=fill*cut*(1.-drained);
    vec3 m=normalize(vec3(-.35*edge+.2*(noise(p*55.)-.5),.45*edge,1.));
    vec3 glaze=mix(vec3(.002,.004,.018),dye[0]*.035+vec3(.001,.002,.008),noise(p*31.));
    glaze+=room(reflect(-v,m))*.05+vec3(.7,.8,1.)*pow(sat(dot(m,normalize(normalize(vec3(-.55,.72,.62))+v))),60.)*.3;
    // Still molten where it has just run in: gold, then dull red, then glass.
    float since=max(0.,pen_-k.s)+.4*wordsTake.w;
    float hot=exp(-11.*since),red=exp(-3.5*since);
    float churn=.75+.5*noise(p*40.+vec2(0.,clock*2.));
    glaze=mix(glaze,vec3(.75,.12,.01)*churn,sat(red*1.3-.12));
    glaze=mix(glaze,vec3(2.6,1.5,.45)*churn,sat(hot*1.4));
    plate_=mix(plate_,glaze,wet);
    plate_+=vec3(1.,.4,.06)*.45*smoothstep(-.14,-.02,k.d)*(1.-fill)*hot*cut;
    plate_*=1.+.22*wordsCrest(q.x,2.);
    c=mix(c,plate_,cover);
  }
`;

export function engraving(w, place, diving) {
  const u = w.uniforms;
  u.cartouche = uniform(new T.Vector4(1.83, 0.12, 0.6, 0.17));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    top = new T.Vector3(),
    up = new T.Vector3();
  const words = inscribe(w, 'epicycle', {
    rows: 2,
    longest: 26,
    seen() {
      // In the long pull back the dial is one bead among many.
      if (diving()) return 0;
      const { x, y, z: size, w: height } = place.value;
      const { x: round, y: high, z: half, w: em } = u.cartouche.value;
      const set = (v, a, r) => v.set(x + size * r * Math.sin(a), y + size * r * Math.cos(a), height);
      set(from, -half, round);
      set(to, half, round);
      // The head of the arc is the part that comes nearest the edge of the picture.
      set(top, 0, round + high).project(w.camera);
      return readable(w.camera, from, to, up.set(0, em * size, 0)) * (top.y < 0.99 ? 1 : 0);
    },
  });
  w.updates.push(() => {
    const two = words.box.z > 1;
    const em = Math.min(two ? 0.158 : 0.175, 3.5 / Math.max(1, words.box.x));
    const round = two ? 1.775 : 1.835;
    const high = em * (two ? 1.22 : 0.74) + 0.012;
    u.cartouche.value.set(round, high, ((0.5 * words.box.x + 1) * em) / round, em);
  });
}
