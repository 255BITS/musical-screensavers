// A freighter of the air, as long as a district, that crosses the moon while we
// are between the roofs and the harbor. It lies on the sky, so that the end of a
// ride and the next sight of the town show one and the same ship under way.
import { uniform } from '../world.js';
import * as T from 'three';

// The seconds of a ride and of the harbor that follows, counted as one passage.
const middle = 17.3,
  pace = 0.125;

export function freighter(w) {
  const ship = (w.uniforms.ship = uniform(new T.Vector4(9, 0, 1, 0)));
  const { moonAt } = w.uniforms;
  // since: seconds after the start of the ride, or null when none is under way.
  return (since) => {
    const way = Math.sign(moonAt.value.x);
    const x = since === null ? 9 : pace * (since - middle);
    ship.value.set(moonAt.value.x + way * x, moonAt.value.y - 0.052 + 0.006 * x, way, Math.abs(x) < 1.2 ? 1 : 0);
  };
}

export const freighterGLSL = /* glsl */ `
  uniform vec4 ship; // place on the sky, heading, 1 while it is there
  float slab(vec2 p,vec2 a,vec2 b,float lean,float soft){
    // From corner a to corner b; the ends lean with the height.
    p.x-=lean*(p.y-a.y);
    vec2 d=min(p-a,b-p);
    return smoothstep(-soft,soft,min(d.x,d.y));
  }
  // A mast or spire that ends in a point.
  float spire(vec2 p,float x,float y,float wide,float high,float soft){
    float k=(p.y-y)/high;
    return smoothstep(-soft,soft,wide*(1.-k)-abs(p.x-x))*step(0.,k)*step(k,1.);
  }
  // Nose at +.3, tail at -.3.
  float hull(vec2 p,float soft){
    float t=sat((p.x+.3)/.6);
    // A long back that sinks to both ends, a deep belly, a ram for a bow.
    float top=.016-.02*pow(abs(2.*t-.9),3.),low=-.026+.034*pow(t,5.)+.029*pow(1.-t,4.);
    float c=smoothstep(-soft,soft,min(top-p.y,p.y-low))*smoothstep(-soft,soft,.3-abs(p.x));
    c=max(c,slab(p,vec2(-.245,.0),vec2(-.135,.034),-.35,soft));
    c=max(c,slab(p,vec2(-.215,.02),vec2(-.165,.049),-.2,soft));
    c=max(c,slab(p,vec2(-.09,.0),vec2(.03,.022),.5,soft));
    c=max(c,slab(p,vec2(.07,.0),vec2(.16,.0205),.4,soft));
    c=max(c,spire(p,-.19,.045,.0075,.05,soft));
    c=max(c,spire(p,-.225,.03,.005,.036,soft));
    c=max(c,spire(p,-.148,.03,.005,.03,soft));
    c=max(c,spire(p,.012,.018,.0035,.028,soft));
    // Engines and hanging bays below, on their struts.
    c=max(c,slab(p,vec2(-.275,-.046),vec2(-.18,-.024),.3,soft));
    c=max(c,slab(p,vec2(-.245,-.03),vec2(-.21,-.01),0.,soft));
    c=max(c,slab(p,vec2(-.06,-.037),vec2(.09,-.02),-.8,soft));
    c=max(c,slab(p,vec2(.012,-.062),vec2(.0145,-.03),0.,soft));
    return max(c,slab(p,vec2(-.028,-.055),vec2(-.0255,-.03),0.,soft));
  }
  vec3 freighter(vec3 c,vec2 q,vec3 air){
    vec2 p=(q-ship.xy)*vec2(ship.z,1.);
    if(ship.w<.5||abs(p.x)>.42||abs(p.y)>.3)return c;
    float soft=.75*fwidth(q.y)+.0001;
    float body=hull(p,soft);
    if(body>0.){
      // Black iron. The moon draws its upper edges, the town reddens its belly.
      float rim=body-min(body,hull(p+vec2(.0015,.0022),soft+.0008));
      vec2 plate=p*vec2(70.,190.);
      float rust=fbm(p*vec2(38.,90.)+3.),seam=bell((fract(plate.x+.5*mod(floor(plate.y),2.))-.5)*14.)*smoothstep(.012,.004,soft*8.);
      vec3 iron=vec3(.009,.009,.014)*(.6+.9*rust)*(1.-.35*seam);
      iron+=mix(dye[2],dye[1],.35)*.055*smoothstep(.012,-.045,p.y)*(.5+rust);
      iron+=vec3(.95,.8,.6)*.34*rim;
      // Few lamps are lit, and most of them in the tower and along one deck.
      vec2 g=p*vec2(330.,250.),cell=floor(g),u=abs(fract(g)-.5);
      float deckAt=step(abs(p.y+.004),.0045)*step(-.23,p.x)*step(p.x,.21)+step(.02,p.y)*step(p.y,.046)*step(-.225,p.x)*step(p.x,-.165);
      float pane=smoothstep(.36,.24,u.x)*smoothstep(.4,.26,u.y);
      float h=hash21(cell+salt);
      iron+=mix(vec3(1.,.6,.26),dye[0],step(.9,h)*.7)*deckAt*pane*step(.62,h)*(.5+.6*fract(h*13.))*(1.-.7*gloom());
      c=mix(c,mix(iron,air,.13),body);
    }
    // Hot throats of the engines, and what they leave in the air.
    vec2 e=p-vec2(-.283,-.036);
    c+=mix(vec3(1.,.36,.1),dye[2],.4)*(.7*exp(-dot(e*vec2(150.,260.),e*vec2(150.,260.)))+.13*exp(-26.*max(0.,-e.x))*step(e.x,0.)*bell(e.y*(95.-280.*min(.2,-e.x))));
    // Lamps for the other pilots, breathing slowly.
    float breath=.45+.55*sq(.5+.5*sin(1.4*swift));
    vec2 m=p-vec2(-.19,.095),k=p-vec2(.263,-.002);
    c+=vec3(1.,.05,.03)*breath*(exp(-dot(m,m)*9e4)*1.6+.16*exp(-dot(m,m)*4e3)+exp(-dot(k,k)*9e4)*1.4+.12*exp(-dot(k,k)*4e3));
    // Two lights that search the town below.
    for(int i=0;i<2;i++){
      vec2 b=p-(i==0?vec2(.013,-.063):vec2(-.027,-.056));
      float a=b.x/max(.001,-b.y)-(i==0?.3:-.35)*sin(.5*swift+2.*float(i));
      c+=vec3(.75,.85,1.)*.09*bell(a*13.)*step(b.y,0.)*exp(9.*b.y)*(.6+.4*noise(q*vec2(30.,14.)-swift*.1));
    }
    return c;
  }
`;
