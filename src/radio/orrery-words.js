import * as T from 'three';
import { uniform } from '../world.js';
import { stageGLSL } from './stage.js';
import { lightGLSL } from './orrery-light.js';
import { high, rim } from './orrery-works.js';
import { inscribe, lettering, readable } from './words.js';

// The maker signs the machine. A curved brass cartouche rises out of the limb on the
// far side on two pillars, facing the lamp; a graver cuts the name into it, and it sinks away again.
const radius = rim - 0.22,
  limb = high - 0.57,
  // Above the planets that travel inside the limb, so that none of them crosses a letter.
  foot = limb + 1.2;

export function signature(w) {
  const u = w.uniforms;
  // Bearing of the middle of the plate, one em, how far out it is.
  u.sign = uniform(new T.Vector4(0, 0.6, 0, 0));
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  const words = inscribe(w, 'orrery', {
    rows: 2,
    seen() {
      const { x, z } = w.camera.position;
      // Only while the whole machine is in view. From then on the dive all but stops.
      if (Math.hypot(x, z) < (u.wordsTake.value.z > 0 ? 11 : 14)) return 0;
      const { y: em } = u.sign.value,
        a = u.wordsTake.value.z > 0 ? u.sign.value.x : Math.atan2(-z, -x),
        half = (0.5 * words.box.x * em) / radius;
      if (half > 1.1) return 0;
      // It must not have turned away to the side.
      if (Math.cos(a - Math.atan2(-z, -x)) < 0.8) return 0;
      const y = foot + 0.4 * em;
      from.set(radius * Math.cos(a - half), y, radius * Math.sin(a - half));
      to.set(radius * Math.cos(a + half), y, radius * Math.sin(a + half));
      return readable(w.camera, from, to, up.set(0, em, 0));
    },
  });
  w.updates.push(() => {
    const take = u.wordsTake.value,
      { x, z } = w.camera.position,
      behind = Math.atan2(-z, -x),
      sign = u.sign.value;
    // A little over four lines in a hundred of the picture, as the machine now stands.
    if (take.z <= 0) {
      const tall = 2 * w.camera.position.length() * Math.tan((w.camera.fov * Math.PI) / 360),
        line = words.box.x < 6 ? 0.056 : 0.044;
      sign.y = Math.min(line * tall, 10.5 / Math.max(1, words.box.x), 1.7 / words.box.y);
    }
    if (take.z <= 0) sign.x = behind;
    // The wheels turn it gently after the eye.
    else sign.x += 0.02 * Math.sin(behind - sign.x);
    const out = Math.min(1, take.x * 2.2) * (1 - Math.max(0, (take.y - 0.45) / 0.55));
    sign.z = out * out * (3 - 2 * out);
  });
  lettering(w, {
    head: stageGLSL + lightGLSL + 'uniform vec4 sign;',
    place: `vec3 place(vec2 p){
      float a=sign.x+(p.x-.5*wordsBox.x)*sign.y/${radius.toFixed(3)};
      float t=(p.y-.32)/wordsBox.y+.5;
      float y=${limb.toFixed(3)}+t*(${(foot - limb).toFixed(3)}+wordsBox.y*sign.y)-(1.-sign.z)*(${(foot - limb).toFixed(3)}+wordsBox.y*sign.y+.02);
      return vec3(${radius.toFixed(3)}*cos(a),y,${radius.toFixed(3)}*sin(a));
    }`,
    body: `vec4 body(Words k,vec2 p,vec3 at,float aa){
      if(at.y<${limb.toFixed(3)})discard;
      // Height on the plate in ems, wherever it has risen to.
      float sunk=(1.-sign.z)*(${(foot - limb).toFixed(3)}+wordsBox.y*sign.y+.02);
      p.y=(at.y+sunk-${foot.toFixed(3)})/sign.y-.5*wordsBox.y+.32;
      k=words(p);
      aa=max(length(vec2(dFdx(p.y),dFdy(p.y))),length(vec2(dFdx(p.x),dFdy(p.x)))*.7);
      // A scrolled outline: rounded shoulders, and a bead round the edge.
      vec2 half_=vec2(.5*wordsBox.x+.34,.5*wordsBox.y),q=vec2(p.x-.5*wordsBox.x,p.y-.32);
      vec2 c=abs(q)-half_+.42;
      float edge=.42-length(max(c,0.))-min(max(c.x,c.y),0.);
      edge-=.09*bell(9.*(abs(q.x)-half_.x+.62))*step(0.,q.y);
      if(edge<0.){
        // Two turned pillars, knopped where they meet the plate and the limb.
        float off=abs(abs(q.x)-half_.x*.72),under=(at.y+sunk-${limb.toFixed(3)})/(${(foot - limb).toFixed(3)});
        float wide=.05+.05*(bell(14.*(under-.08))+bell(10.*(under-.9)))+.015*bell(8.*(under-.45));
        float world=off*sign.y;
        if(world>wide||under>1.02)discard;
        float power;
        vec3 l=lampAt(at,power);
        float round_=sqrt(max(0.,1.-world*world/(wide*wide)));
        return vec4(haze(vec3(1.,.66,.25)*(.04+lampTint*power*(.12+.3*round_+.7*pow(round_,12.))),at),1.);
      }
      float a=atan(at.z,at.x);
      vec3 n=-vec3(cos(a),0.,sin(a)),v=normalize(cameraPosition-at);
      vec3 along=vec3(-sin(a),0.,cos(a));
      // Hammered, turned and worn, but polished smooth where the name goes.
      float calm=smoothstep(.34,.6,edge);
      vec3 rough=(vec3(noise(p*3.1+salt)-.5,noise(p*3.1+9.)-.5,noise(p*7.)-.5))*(1.-.8*calm);
      float bead=smoothstep(.13,.07,edge)*smoothstep(0.,.05,edge);
      vec3 m=normalize(n+rough*.12+vec3(0.,1.,0.)*bead*sign0(q.y)*.7+along*bead*sign0(q.x)*.5);
      // A broad graver: the groove is wider than the drawn stroke.
      float ink=clamp((k.d+.016)/max(aa,.0001)+.5,0.,1.),cut=penned(k,.05);
      float lip=clamp(ink-clamp((words(p+vec2(.012,.05)).d+.016)/max(aa,.0001)+.5,0.,1.),-1.,1.);
      vec3 ref=reflect(-v,m);
      float power;
      vec3 l=lampAt(at,power),l2=normalize(dawn.xyz-at);
      vec3 f0=vec3(1.,.66,.25);
      float hot=pow(sat(dot(ref,l)),18.)*1.1+pow(sat(dot(ref,l)),3.)*.25;
      vec3 c2=f0*(around(ref,l2)*.75+lampTint*(sat(dot(m,l))*.5+hot)*power+dawnTint*sat(dot(m,l2))*.12+.015);
      float brushed=.88+.24*noise(vec2(p.x*2.,p.y*60.));
      c2*=brushed*(.85+.3*noise(p*1.7+4.));
      // An even satin field, so that no highlight competes with the letters.
      c2=mix(c2,f0*(.2+.3*power+.05*brushed),.7*calm);
      // Frosted round the letters, so that the cut stands out dark.
      c2=mix(c2,c2*1.22+.02,smoothstep(.0,.03,-k.d)*smoothstep(.2,.1,-k.d)*.5);
      // Deep grooves filled with black enamel: a gleam along its skin, shade under
      // the upper wall, and the lower lip of the brass bright.
      vec3 enamel=vec3(.006,.004,.006)+lampTint*power*.5*pow(sat(dot(ref,l)),40.);
      c2=mix(c2,enamel,ink*cut);
      c2+=vec3(1.,.8,.45)*sat(-lip)*cut*(1.-ink)*(.45+.4*power);
      c2*=1.-.5*sat(lip)*cut*(1.-ink);
      // The graver's point, bright where it is cutting now.
      c2+=vec3(1.,.85,.55)*ink*bell((k.s-wordsTake.x*1.05+.02)*40.)*step(wordsTake.x,.999)*1.6;
      float rivet=length(vec2(abs(q.x)-half_.x+.17,q.y));
      c2*=1.-.6*smoothstep(.085,.06,rivet);
      c2+=f0*smoothstep(.06,.02,rivet)*(.25+sat(dot(m,l)));
      return vec4(haze(c2,at),1.);
    }`,
    lib: 'float sign0(float x){return x<0.?-1.:1.;}',
    transparent: false,
    depthWrite: true,
    order: 0,
  });
}
