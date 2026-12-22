import { loom } from './encounters.js';
import * as T from 'three';
import { studio, backdrop, scatter, sheet, additive } from './stage.js';
import { dreamGLSL, figures, omens } from './dream.js';

// Sparks in front of a bright picture. Each one brings a dark margin, so a
// figure stays clear of whatever is behind it.
const margin = `
    float r2=dot(st,st);
    gl_FragColor=vec4(paint*exp(-r2*9.)*alpha,.34*alpha*exp(-r2*3.)*(1.-smoothstep(.7,1.,r2)));
`;

const overlay = {
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
};

export function silks(models, seed) {
  const w = studio(models, seed, 'silks', { bloom: 0.109, exposure: 0.77 });
  w.palette(
    [0x06fac7, 0x2362fd, 0xff784e],
    [0xfcab33, 0xfb2356, 0x4a5dfb],
    [0x00ccec, 0x5847ed, 0xff4975],
    [0xef3b8c, 0x6810ff, 0x35f4ea],
  );
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      // Loose folds weft two bands of color on the dark cloth behind
      // them. Keep their light budget fixed and let the kick move the seam.
      float pressure=.46*punch.x+.32*punch.y+.22*punch.w;
      float fold=xy.y-.37*sin(xy.x*2.77+.71*swift+.46*tideOut.z)-.16*pressure;
      float weave=.5+.5*sin(5.1*fold+.8*swift+.61*pressure);
      vec3 dyeing=ramp(sat(.47+.32*xy.x+.17*(weave-.5)+.17*pressure*weave));
      float light=.022+(.012+.019*weave)*bell(fold*2.23);
      return vec3(.0017,.0021,.0091)+light*dyeing*bell(.76*length(xy));
    }`,
  );
  // Per-knot steering with a continuous transverse vector. Fine threads
  // and passing sparks use the same cloth coordinates as the wide folds.
  figures(w, ['dancer', 'butterfly']);
  omens(w, { rest: 34, first: 17, rise: 2.2, hold: 9.4, fall: 2.6 });
  const { fold, wind, width, lift } = loom(w.design);
  w.uniforms.loom = { value: new T.Vector4(fold, wind, width, lift) };
  const silk = `
    uniform vec4 loom,omen;
    vec3 shuttle(float k,float x,float side){
      float t=.47*swift;
      float v=.5+.125*x;
      float u=tau*v;
      float hand=mod(k,2.)*2.-1.;
      float lane=floor(k*.5);
      vec2 ring=vec2(cos(u),sin(u));
      vec4 braid=fieldAt(neuralA,field1,16,ring*1.92+vec2(.17*t,.53*lane));
      vec4 silk=fieldAt(neuralB,field2,8,ring*1.24+vec2(.37*lane,.22*t));
      float light=lightBand(int(k));
      // The wings are paired. In the vortex there are twelve separate
      // sheets, so a single hand-off goes to one neighbour at a time.
      bool pair=loom.x<1.5;
      vec3 weft=chordAt(pair?.5-.5*ring.x:v,pair?lane/6.:k/12.);
      float turnAngle=.57*weft.z+.36*silk.y+1.69*sin(u*3.+.61*t+lane)+.57*wash.w+.27*reverb.y;
      // A tug travelling along the bias rolls the selvedge. Reserve
      // changes of cloth area for the phrase, including on the wings.
      float tug=beat(int(k))-light;
      turnAngle+=.28*tug*sin(2.*u+lane-.87*t)+.14*weft.y*ring.y;
      // A passing shear wrinkles the edge even between plucks.
      // Keep the seam and the silk particles on the same side.
      turnAngle+=.29*inflect.z*sin(3.*u-lane+.53*t);
      float fold=(.404+.104*D.w+.21*light+.16*lightLevel.x+.091*lightLevel[int(k)%3])*side;
      vec2 hem=turn(turnAngle)*vec2(fold,(side*side-.5)*.137);
      if(pair){
        // Mirrored strokes of the inner and outer wings. Each silk
        // loops back to the body and catches a different band.
        float level=mod(lane,3.);
        bool upper=lane<3.;
        float tip=.5-.5*ring.x,arc=sin(.5*u);
        float spread=.71+.143*level+.063*braid.w+.051*tideIn.z;
        float fan=(upper?5.34:3.51)*tip;
        float point=tip-sin(u*2.)*.083*arc;
        float w=(upper?1.74:-1.976)*point+ring.y*(upper?1.62:1.28)*arc;
        w+=arc*(.136*silk.x+.172*sin(6.*u+t+lane)+hem.y+.137*movement.y);
        float beatAngle=.32+(.19*weft.x+.11*weft.y*ring.y)*arc+.286*sin(t*1.48+loom.z)+.163*lean.x+.126*tip+.121*tideOut.w+.049*punch.x*arc;
        // Upper and lower tips counter-rotate about the thorax.
        beatAngle+=(upper?.108:-.126)*inflect.z*tip+.072*strain().y*ring.y;
        float r=spread*(fan+arc*(.36*braid.z+.69*hem.x))+.045+.057*level;
        float z=r*sin(beatAngle)+arc*(.41*silk.z+.91*hem.x+.298*sin(u*3.+t));
        vec3 p=vec3(hand*r*cos(beatAngle),spread*w,z-1.29);
        p.xy=turn(.62*loom.w+.091*sin(.47*t)+.097*lean.y)*p.xy;
        return p;
      }
      // Twelve spirals converge toward the far side of a throat. Near
      // and far turns move at different angular speeds as the fabric twists.
      float q=(k/12.)*tau;
      float twist=.119*weft.y*sin(u+q)+.24*sin(t*1.13+q)+.172*braid.w+.25*reverb.y+.057*punch.x*sin(q+2.*u);
      twist+=.057*inflect.z*cos(2.*u+q-.44*t);
      float a=q+loom.y*(u*(1.04+.39*loom.z)+t*.52+twist+.18*wash.z);
      // Push at the throat and pull back along the outer turn.
      float radius=.47+5.28*v*v-.34*weft.x*ring.y+v*(.53*silk.w+.52*cos(3.*a+t)+.48*movement.z);
      float z=-4.6+7.4*v+.86*sin(2.*a+1.43*t+q)+.39*silk.z;
      vec2 xy=turn(a)*vec2(radius+hem.x*(.4+v),hem.y);
      xy.x*=1.28;
      xy+=vec2(.61*tideIn.x,.91*lean.y)+.329*vec2(cos(1.43*t),sin(.917*t));
      return vec3(xy,z+hem.y*(1.31+v)+.25*hand*weft.z*ring.y);
    }
    vec3 fiber(float k,float x,float side){
      if(loom.x>0.)return shuttle(k,x,side);
      float t=swift*.51;
      float phase=k*2.39996;
      vec3 hemLift=chordAt(.5+.125*x,k/12.);
      float fx=.177*hemLift.y+x*1.76+.63*sin(x*.89-t);
      vec4 g=fieldAt(neuralA,field1,16,vec2(1.12*x-.36*t,k*.17+t*.43));
      vec4 curl=fieldAt(neuralB,field2,8,vec2(2.41*x+.16*t,phase+.217*t));
      float crestLine=bell(2.61*sin(1.3*x-2.4*t+.42*phase));
      float radius=1.41+.68*sin(1.34*x+t+phase)+.44*movement.x+.26*wash.w;
      radius+=.45*crestLine*mass.x+.23*hemLift.x;
      float a=fx-.73*t+phase+.38*g.z+.38*wash.y+.23*inflect.x;
      a+=.062*inflect.z*cos(1.43*x+phase+.69*t);
      float height=radius*sin(a)+.43*cos(3.4*x+.84*t)+.34*g.w;
      float wave=1.37*cos(a)+.43*curl.y+.51*sin(t*.47+phase);
      float angle=.65*hemLift.z+2.6*x+1.43*cos(t*.79+phase)+.52*curl.z+movement.w+.56*reverb.x+.39*lean.y;
      float level=lightBand(int(k));
      angle+=.27*(beat(int(k))-level)*sin(1.7*x+phase)+.23*punch.y*crestLine;
      float width=(.59+.143*B.y+.28*level+.28*lightLevel.y*crestLine)*(.83+.43*sin(a*.62+t));
      vec2 q=turn(angle)*vec2(side*width,(side*side-.5)*.46*width);
      height+=q.x+.37*E.z+.17*sin(3.*a+F.w+side*3.);
      height+=.32*sin(t+phase)*(movement.y+.53*reverb.z);
      wave+=q.y;
      return vec3(x*2.48+.96*cos(a+.49*t)+.43*wash.z*sin(phase),height,wave);
    }
  `;
  const wings = sheet(
    w,
    12,
    192,
    24,
    `
    float x=8.*st.x-4.,side=2.*st.y-1.;
    float a=sin(id*2.399+.917*x+.531*swift);
    p=fiber(id,x,side);
    paint=ramp(sat(.52+.46*a+.21*D.z+.11*E.x+.168*movement.z));
    float path=bell(2.61*sin(x*1.3-1.224*swift+.42*id*2.39996));
    alpha=(.36+.13*A.x+.11*B.z)*(.87+.43*lightBand(idx)+.43*lightLevel.w*path);
    // The cloth dims for the dancer.
    alpha*=1.-.8*omen.x;
    if(loom.x==1.)alpha*=.86+.14*sin(st.x*pi);
    if(loom.x==2.)alpha*=smoothstep(.0,.23,st.x)*(1.-smoothstep(.84,1.,st.x));
  `,
    {
      material: additive,
      code: silk,
      fragment: `
    // A dot product just above 1 on a fold must never raise a negative
    // base to a fractional power. One NaN spreads through all glow mips.
    vec3 normal=cross(dFdx(at),dFdy(at));
    vec3 n=normal*inversesqrt(max(dot(normal,normal),1.e-24));
    float edge=pow(1.-sat(abs(dot(n,normalize(cameraPosition-at)))),1.83);
    float twill=st.y*67.+.14*sin(19.*st.x+st.y);
    float streak=pow(.5+.5*cos(twill*tau),5.)/(1.+2.6*fwidth(twill));
    float gleam=pow(.5+.5*cos(st.y*tau*8.),7.);
    float rim=bell((st.y-.019)*112.)+.76*bell((st.y-.976)*139.);
    float light=.148+.38*edge+.93*streak+.346*gleam+1.16*rim;
    light+=.64*rim*glintHit.z+.19*gleam*bell(3.1*sin(17.*st.x-1.64*swift));
    gl_FragColor=vec4(paint+.083*edge,alpha*light);
  `,
    },
  );
  if (typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA)
    w.subject = { mesh: wings, instances: 12, kind: fold };
  scatter(
    w,
    21504,
    `
    int k=idx%12;
    float v=fract(id*.08167+swift*.073+.027*C.x);
    float side=1.21*B.y+.186*E.x;
    vec3 jitter=.16*A.xyz+.12*F.xyz;
    readFields(k);
    p=fiber(float(k),v*8.-4.,side)+jitter;
    size=.033+.019*D.x+.016*lightBand(k)+.012*lightLevel.z;
    paint=ramp(sat(.49+.47*sin(id*2.399+v*7.336+.531*swift)+.21*D.z+.11*E.x+.168*movement.z));
    alpha=falloff(v)*(.264+.162*B.z+.38*lightBand(k));
    if(loom.x==1.){
      bool feeler=idx%23==0;
      if(feeler||idx%17==0){
        // Keep individual particle IDs for both antennae and the segmented
        // body, even though each skein shares its frame with one sheet.
        float s=mod(float(k),2.)*2.-1.;
        float f=fract(id*.140113+.039*A.z);
        if(feeler){
          float x=.05+f*(.73+.091*movement.x)+.146*sin(4.13*f+.61*swift)*f;
          p=vec3(s*x,.57+1.61*f+.19*sin(3.8*f),-.97+.217*f)+.196*jitter;
          size=(.043+.012*D.y)*(1.+1.19*smoothstep(.941,1.,f));
          alpha=.39;
        }else{
          float radius=.047+.094*bell(7.4*(f-.69))+.091*bell(12.*(f-.906))+.028*sin(52.*f);
          float a=tau*fract(id*.0931)+.67*swift;
          p=vec3(radius*cos(a),1.89*f-1.15,-.938+radius*sin(a))+.17*jitter;
          size*=1.31;
          alpha=.31+.18*lightBand(k);
        }
        paint=ramp(sat(.66+.39*E.y+.33*sin(.9*swift+f*3.17)));
        p.xy=turn(.62*loom.w+.091*sin(.235*swift)+.097*lean.y)*p.xy;
      }
    }
    alpha*=1.-.72*omen.x;
  `,
    { code: silk, points: true },
  );
  serpentine(w, silk);
  w.updates.push(() => {
    const v = w.movement.pose;
    if (fold === 1) {
      // The leading tips slope toward the camera. Leave room for the
      // nearest wing at the top of a flap, even on a narrow display.
      w.view(
        [0.91 * v[4], 0.77 * v[5] + 0.43 * Math.sin(0.22 * w.time), 12.07 + 0.4 * v[6]],
        [0.19 * v[4], 0.13 * v[7], 0],
        46.8,
        1.55,
      );
      return;
    }
    w.view(
      [1.76 * v[4], 1.36 * v[5] + 0.81 * Math.sin(0.22 * w.time), 11.1 + 0.76 * v[6]],
      [0.47 * v[4], 0.27 * v[7], 0],
      37.1,
      1.31,
    );
  });
  return w;
}

// The serpentine dance. At a peak of the music the sparks leave the cloth and
// gather as a dancer who swings two lengths of silk. She winds herself into
// them, and what opens out of the cocoon is a moth.
function serpentine(w, silk) {
  const dancer = scatter(
    w,
    9216,
    `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float age=omen.y;
      float wrap=smoothstep(6.4,7.5,age)*(1.-smoothstep(8.1,9.5,age));
      float moth=smoothstep(7.3,8.,age);
      vec2 q=dreamWalk(0,1,id,1.6*clock,moth);
      // The wings are drawn four times, one inside the other, like threads.
      q*=1.-.14*mod(floor(id/2048.),4.)*smoothstep(7.9,9.,age);
      float hot=fract(id*.61803),lane=mod(id,8.),veil=lane<4.?1.:0.;
      if(veil>0.&&moth<1.){
        // Half of the sparks are silk: two lengths of four threads each. They
        // leave her hands, one over her head and one round her feet, and a
        // wave runs out along them.
        float hand=mod(lane,2.),t=fract(floor(id/8.)*.61803),thread=(lane+4.*mod(floor(id/8.),2.))/7.;
        float swing=sin(1.15*age+2.*hand),a=hand<.5?.96+(2.5+.45*swing)*t:-3.35+(3.35+.45*swing)*t;
        float far=mix(hand<.5?.73:.47,.93,smoothstep(0.,.4,t))-(thread-.5)*.27*sqrt(max(0.,sin(pi*min(1.,t+.02))));
        far+=t*(.05+.07*punch.x)*sin(11.*t-4.6*clock+3.*hand);
        q=mix(far*vec2(cos(a),sin(a)),q,moth);
      }
      q+=(1.-moth)*.014*(vec2(hot,fract(id*.7548))-.5);
      float r=length(q),a=atan(q.y,q.x);
      // She sways from side to side, never so far that one sees her edge on.
      float phi=.66*sin(1.15*age-.75*veil);
      vec3 turning=vec3(q.x*cos(phi),q.y,q.x*sin(phi));
      float beating=.15+.9*sq(.5+.5*sin(5.2*clock));
      vec3 flying=vec3(q.x*cos(beating),q.y,abs(q.x)*sin(beating));
      // Then the silk closes round her: twelve threads wind up a cocoon.
      float wound=tau*floor(12.*hot)/12.+5.5*q.y+3.6*age;
      float belly=.38*sqrt(max(0.,1.-1.24*q.y*q.y))*(1.+.12*punch.x);
      vec3 cocoon=vec3(belly*cos(wound),.86*q.y,belly*sin(wound));
      vec3 figure=mix(mix(turning,flying,moth),cocoon,wrap)*3.;
      float gone=smoothstep(11.4,14.,age);
      figure.y+=.12*sin(1.7*clock)*moth+3.1*gone*gone;
      figure.xy=turn(.1*sin(.8*clock)+.24*gone)*figure.xy;
      figure.z+=.6+3.*gone*gone;
      // The sparks come out of the cloth itself.
      float lag=.42*fract(id*.7548),here=smoothstep(lag,lag+.58,sat(age/2.6));
      if(here<1.){
        vec3 loose=fiber(mod(id,12.),fract(id*.08167+.073*swift)*8.-4.,1.2*fract(id*.387)-.6);
        figure=mix(loose,figure,here);
      }
      p=figure;
      vec3 tint=ramp(sat(.5+.48*sin(1.5*a+1.1*r-.8*clock)),0.);
      paint=mix(mix(vec3(1.,.93,.86),tint*1.9,max(mix(veil,1.,moth),wrap)),vec3(1.),.12+.6*step(.93,hot));
      paint*=1.-.45*wrap*(.5-.5*sin(wound));
      size=(.03+.018*hot*hot)*(1.+1.4*glintHit.w*hot);
      alpha=.72*omen.x*(.5+.5*here)*(.85+.15*sin(id+6.*clock));
    }
  `,
    {
      points: true,
      glow: false,
      order: 9,
      code: silk + dreamGLSL.replace('uniform vec4 omen;', ''),
      fragment: margin,
    },
  );
  Object.assign(dancer.material, overlay);
}
