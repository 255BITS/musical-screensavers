import { valley, winding, loom } from './encounters.js';
import { attachHistory, history } from './history.js';
import * as T from 'three';
import { studio, backdrop, scatter, sheet, batch, additive, linePerch } from './stage.js';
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
    [0xef3b8c, 0x6810ff, 0x35f4ea]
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
    }`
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
    }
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
    { code: silk, points: true }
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
        1.55
      );
      return;
    }
    w.view(
      [1.76 * v[4], 1.36 * v[5] + 0.81 * Math.sin(0.22 * w.time), 11.1 + 0.76 * v[6]],
      [0.47 * v[4], 0.27 * v[7], 0],
      37.1,
      1.31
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
    }
  );
  Object.assign(dancer.material, overlay);
}

// A moving rose window. Work in folded polar coordinates so neighboring
// facets share a seam. Each of the nested rings uses a separate band.
export function prism(models, seed) {
  const w = studio(models, seed, 'prism', { bloom: 0.103, exposure: 0.794 });
  w.palette([0x0462df, 0x12ecbc, 0xffac25], [0x2456fb, 0xe62a84, 0xffcf35], [0x186ace, 0x831edf, 0x67e4ff]);
  const order = [6, 8, 9, 10, 12][Math.min(4, Math.floor((w.design[9] + 1) * 2.4999))];
  const rose = `
    uniform vec4 omen;
    const float petals=${order}.;
    float angular(float a,float n){return abs(mod(a*n/tau+.5,1.)-.5)*tau/n;}
    mat2 rot(){return turn(.084*swift+.36*lens.w+.193*reverb.x+.041*tideOut.z);}
    vec2 center(){return vec2(.37*lens.x+.16*sin(swift*.24),.12*lens.y);}
    float scale(){return 1.08+.129*lens.z+.087*wash.z+.032*tone.x;}
  `;
  backdrop(
    w,
    `${rose}
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=rot()*(xy-center())/scale();
      float r=max(.0001,length(p));
      float phi=atan(p.y,p.x);
      // A ratchet between neighbouring crystal wheels. Hold the
      // common centre and turn alternating wheels against each other.
      vec3 ratchet=chordAt(r*.72,phi/tau);
      float d=angular(phi,petals);
      vec2 uv=vec2(cos(d),sin(d))*r;
      vec4 lensing=fieldAt(neuralA,field1,16,uv*9.+.24*swift);
      vec4 color=fieldAt(neuralA,field2,8,uv*6.-.19*swift);
      float crystal=fbm(uv*47.+lensing.zw*.48);
      float swirl=.084*sin(.76*swift+7.*r)+.046*lensing.z+.073*wash.y*r+.028*lean.y*sin(7.*r);
      vec3 light=vec3(.002,.008,.019);
      // When one wheel covers the next, leave a warm inlay along
      // the bevel, then a narrow, dark lead line.
      // Pick the five nearby rings per pixel. Each interval spans one
      // factor of 1.817. A wheel is fully out of reach before it leaves
      // this window, so there is no last wheel even on an ultrawide.
      float screenPixel=max(.0001,fwidth(p.x)+fwidth(p.y));
      int nearRing=max(0,int(floor(log(r/.163)/log(1.817))));
      for(int layer=4;layer>=0;layer--){
        int i=nearRing+layer;
        float j=float(i);
        float n=i>=4?petals*2.:petals;
        float rock=(mod(j,2.)-.5)*(.044*ratchet.y+.021*ratchet.z*cos(phi*n)+.052*strain().y);
        float alpha=angular(phi+rock+.5*j*tau/petals+swirl+.052*j*sin(.54*swift)+.026*(j-2.)*lean.x,n);
        vec2 q=vec2(cos(alpha),sin(alpha))*r;
        float activeRing=bell((r-.42-.29*j)*3.41);
        // Bass squeezes a wheel into an oval. The next one leans on
        // another axis. A ring's own band bends three panes in and
        // three out, carrying the colour and the glint along the bevel.
        float pane=cos(3.*phi+.8*j-.31*swift);
        float rad=.163*pow(1.817,j)*(1.-.024*ratchet.x+.105*mass.x*max(0.,1.-.21*j)*cos(2.*phi+j));
        float outwards=beat(i*2);
        vec2 g=q/rad;
        float u=g.x+.046*lensing.y+.01+.031*outwards*pane;
        float v=g.y*n/tau;
        float width=abs(u-.657)*1.46+v;
        float cusp=length(vec2(u-.59,v*.94));
        float outline=mix(width,cusp*1.39,.41+.26*movement.x+.2*wash.w);
        float blur=clamp(.47*screenPixel/rad,.0025,.036);
        if(outline>.615+blur)continue;
        float wall=min(.615-outline,v*2.4);
        float line=min(abs(outline-.46),abs(u-.65)*.83);
        float edge=min(wall,line);
        float phase=.141*j+.46*smoothstep(.64,.66,u)+.24*smoothstep(.45,.47,outline)+.117*color.w
          +.02+(.042+.041*wash.x+.079*lightLevel.y*activeRing)*pane;
        vec3 hue=ramp(.5+.49*sin(phase*tau+movement.z+.21*swift),.43);
        float tex=.43+.67*crystal+.24*lensing.x;
        float facet=dot(normalize(vec2(u-.65,v+.001)),vec2(-.56,.74));
        float glint=bell((u+v*.67-.72+.09*sin(swift*.56+j))*16.);
        vec3 below=light;
        light=hue*(.196+.46*facet+(.24+.43*lightLevel.w)*glint)*tex;
        light+=hue*(.18*(1.-smoothstep(.114-blur,.114+blur,v))+.11*smoothstep(.46-blur,.46+blur,outline));
        light=mix(light,vec3(.009,.005,.016),1.-smoothstep(.005,.024,edge));
        light+=vec3(.89,.47,.119)*bell((wall-.041)*81.)*.78;
        light+=hue*(.22+.44*lightBand(i*2+1)+.58*glintHit.z*smoothstep(.41,.95,pane))*bell((line-.032)*56.);
        light=mix(below,light,smoothstep(.1,.17,r/rad)*(1.-smoothstep(.615-blur,.615+blur,outline)));
      }
      vec4 soul=fieldAt(neuralB,field3,8,uv*14.+.613*swift);
      light+=dye[2]*(.15+.074*soul.x)*bell(r*6.);
      float jewel=length(uv-vec2(.848+.076*movement.y,0.));
      light+=dye[2]*(.74+.37*soul.z)*(bell((jewel-.084)*172.)+bell(jewel*26.));
      float crown=bell(22.*(r-.34+.06*cos(petals*phi+.91*swift)));
      float enamel=bell(5.3*sin(d*petals+.7*r+.41*soul.z));
      light+=mix(dye[2],dye[0],sat(.49+.48*soul.y))*crown*(.38+.58*enamel+.41*lightLevel.w);
      light*=1.-.53*smoothstep(.82,1.73,r);
      // The window darkens for the birds. A beam of white light comes in from
      // the left and ends at its heart.
      light*=1.-.74*omen.x;
      vec2 lance=xy-center();
      float beam=smoothstep(0.,1.2,omen.y+.9*lance.x)*(1.-smoothstep(3.,4.2,omen.y))*step(.0001,omen.x);
      light+=vec3(1.,.97,.9)*beam*(1.-smoothstep(-.06,.02,lance.x))*(1.1*bell(210.*lance.y)+.16*bell(24.*lance.y));
      return light;
    }`
  );
  disperse(w, rose);
  scatter(
    w,
    7056,
    `
    float r=.21+1.39*fract(id*.1826)+.082*D.z;
    float a=id*tau/petals+.091*E.w+.083*B.x+.041*swift+.139*inflect.w;
    vec2 uv=turn(a)*vec2(r,0.);
    vec2 pt=transpose(rot())*uv*scale()+center();
    p=vec3(pt*3.62,.047*F.x+.18*C.y);
    size=.034+.022*A.z+.021*lightBand(idx);
    paint=mix(dye[2],vec3(.93,.88,1.),sat(E.w+.3));
    alpha=.42*(.48+.46*B.z+.53*lightBand(idx));
  `,
    { code: rose }
  );
  w.updates.push(() => w.view([0, 0, 10], [0, 0, 0], 39.8, 1));
  return w;
}

// White light falls apart. A beam strikes the heart of the rose and a white
// swallow gathers there from the glitter. It is seven birds in one place, one
// for each colour of the spectrum: they part, and fly round the window.
function disperse(w, rose) {
  figures(w, ['swallow']);
  omens(w, { rest: 32, first: 16, rise: 1.8, hold: 9.4, fall: 2.4 });
  const flock = scatter(
    w,
    11200,
    `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float k=mod(id,7.),n=floor(id/7.),hot=fract(n*.61803);
      // One spark in eight belongs to the trail and is where the bird was.
      float late=mod(n,8.)<1.?.12+1.3*fract(n*.7548):0.;
      float age=max(0.,omen.y-late);
      float apart=smoothstep(3.2,4.9,age),ring=smoothstep(4.7,6.4,age),gone=smoothstep(10.6,13.4,age);
      float b=tau*k/7.*smoothstep(3.1,4.3,age)+.34*max(0.,age-4.2);
      float radius=.62*apart+1.6*gone*gone;
      float heading=b+.5*pi*ring*(1.-smoothstep(10.2,11.4,age));
      vec2 q=vec2(0.);
      if(late==0.){
        q=dream(0,latent(0,1.4629*n,1.9*clock));
        // The beat of the wings: the span closes and the tips sweep back.
        float beating=.5+.5*sin(7.4*clock+1.7*k*apart);
        q=vec2(q.x*(.62+.38*beating),q.y-.26*q.x*q.x*(1.-beating));
      }else q=.11*vec2(sin(id*7.1),cos(id*3.7));
      vec2 fore=vec2(sin(heading),cos(heading)),wing=vec2(fore.y,-fore.x);
      float scale=mix(.74,.31,apart)*(1.+.1*punch.x);
      vec2 at=radius*vec2(1.18*sin(b),cos(b))+scale*(q.x*wing+q.y*fore);
      at.y+=.035*sin(1.3*clock)*(1.-apart);
      // It gathers from the dust on the wheels.
      float lag=.5*fract(n*.387),here=smoothstep(lag,lag+.5,sat((omen.y-.5)/2.));
      vec2 dust=(.35+1.1*fract(n*.1826))*vec2(cos(id*2.4),sin(id*2.4));
      p=vec3((mix(dust,at,here)+center()*(1.-gone))*3.62,.4);
      vec3 tone=.5+.5*cos(tau*(k/7.-.02+vec3(0.,.67,.33)));
      paint=mix(tone*tone*1.7,vec3(1.),.1+.35*step(.94,hot));
      size=mix(.04,.03,apart)*(.75+.7*hot);
      // Seven overlapping birds are seven times as bright as one.
      alpha=mix(.16,.8,apart)*omen.x*(late>0.?.6*sq(1.-late/1.5)*apart:1.);
    }
  `,
    {
      points: true,
      glow: false,
      order: 9,
      code: rose + dreamGLSL.replace('uniform vec4 omen;', ''),
      fragment: margin,
    }
  );
  Object.assign(flock.material, overlay);
}
export function ferro(models, seed) {
  const w = studio(models, seed, 'ferro', { bloom: 0.107, exposure: 0.869 });
  w.palette([0x1daafb, 0xae15de, 0xffc95a], [0x18ffe4, 0x1c5eff, 0xff442e], [0xff8a20, 0xef1762, 0x5587ff]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=xy-.12*lens.xy;
      float r=length(p);
      vec3 light=mix(dye[0],dye[2],smoothstep(-.7,.7,p.x));
      return vec3(.005,.006,.016)+light*(.081*bell(1.14*r)+.16*bell((r-.74)*2.21))
        +dye[1]*.033*bell((r-1.09)*8.);
    }`
  );
  const chrome = `
    uniform vec4 omen;
    vec3 polish(vec3 n,vec3 p,float glaze){
      vec3 v=normalize(cameraPosition-p),r=reflect(-v,n);
      float fresnel=pow(1.-sat(dot(n,v)),2.1);
      float s=r.y+.11*sin(.39*swift+2.6*r.x+.71*wash.y);
      vec3 tint=ramp(sat(.51+.47*r.x+.18*movement.z));
      float strip=bell((s-.42)*16.)+.57*bell((s+.47)*24.);
      float window=bell((r.x+.73)*8.)*smoothstep(.21,.29,r.y);
      float sun=pow(sat(dot(r,normalize(vec3(.39,.87,.21)))),19.);
      vec3 reflectance=mix(dye[0],dye[2],smoothstep(-.36,.36,r.x));
      // A bass note travels through the cool fringe and a high note
      // through the warm one. Keep the fast response in the interference
      // colors so a drum transient can't jerk the entire surface.
      float film=mix(punch.x,punch.z,smoothstep(-.86,.7,r.x));
      float bands=(r.y+r.z*.6+glaze)*6.4+movement.z+.68*wash.x+.83*inflect.z;
      vec3 sheen=.54+.45*cos(bands+vec3(1.18,-1.03,.75)*film+vec3(.1,2.1,4.1));
      vec3 c=vec3(.004,.006,.018)+tint*(.029+.12*sat(s));
      c+=reflectance*strip*.82+.82*sun+vec3(.42,.59,.78)*window;
      c+=fresnel*(.46*reflectance+.32*sheen);
      float flare=bell(16.31*(r.z-.68+.21*wash.w));
      return c+.34*sheen*(.21+.61*fresnel+.52*strip)+reflectance*flare*(.13+.38*lightLevel.z);
    }
    vec3 spin(vec3 v){
      v.xz=turn(.136*swift+.37*lens.x+.24*reverb.x)*v.xz;
      v.xy=turn(.15*swift+.39*lens.w)*v.xy;
      return v;
    }
  `;
  // Evaluate the same radial surface at the neighboring tangents for a
  // smooth reflection normal. Sampling by direction avoids a UV seam at
  // either pole. A crest raises a succession of magnetic peaks.
  batch(
    w,
    new T.SphereGeometry(1, 284, 162),
    1,
    `
    vec3 d=position;
    vec3 tangent=normalize(cross(d,abs(d.y)<.96?vec3(0.,1.,0.):vec3(1.,0.,0.)));
    vec3 up=cross(d,tangent);
    vec3 spot=melt(d);
    vec3 n=normalize(cross(melt(normalize(d+.003*tangent))-spot,melt(normalize(d+.003*up))-spot));
    p=spin(spot);
    paint=spin(n); alpha=spot.x*.19;
  `,
    {
      code:
        chrome +
        `
    vec3 melt(vec3 d){
      vec2 q=vec2(d.x+.71*d.z,d.y-.56*d.z);
      vec4 f=fieldAt(neuralA,field1,16,4.*q+.37*swift);
      vec4 h=fieldAt(neuralB,field2,8,2.6*d.zy-.21*swift);
      vec4 g=fieldAt(neuralA,field3,8,2.4*d.xz+.13*swift);
      float v=sat(.5+.49*d.y);
      float band=v*11.;
      int k=int(band);
      float energy=mix(beat(k),beat(min(11,k+1)),smoothstep(.0,1.,fract(band)));
      // Wrap out of sight on both poles, including the smooth normal
      // samples on either side of a moving spike.
      float wave=bell(7.64*(v+.39-1.78*fract(swift*.306)));
      float pulse=.58*energy+.19*tone.w+.32*crest(v)+.52*wave*mass.w+.13*tideIn.w;
      // Pressure travels pole to pole. Bend the spines without a
      // longitude seam, also for the neighbouring normal samples.
      vec3 pull=chordAt(v,.45*d.x+.21*d.z);
      vec3 nodes=.51*pull.y*d.yzx+d*(10.82+2.47*movement.y+.81*wash.z)+.48*f.xyz+.71*h.zyx;
      vec3 spines=.5+.5*cos(2.*nodes+sin(nodes.zxy));
      float serration=pow(max(0.,spines.x*spines.y*spines.z),2.13);
      float shape=sin(4.31*d.z+2.3*d.x+.74*swift)*cos(3.17*d.y-.57*swift);
      float lobes=(.31+.21*mass.x)*shape+.21*f.w+.29*g.w+.163*h.y;
      lobes+=.18*wave*(.51+mass.y)+.21*lean.y*d.y*d.x;
      lobes+=.137*pull.x*shape+.29*pull.z*serration+.122*pull.y*(d.x*d.y-d.z);
      // While the field shows, both poles bristle.
      pulse+=.9*omen.x*pow(abs(d.y),5.);
      float radius=1.93+lobes+.089*pulse+(.17+.55*pulse+.13*movement.x+.32*mass.x)*serration;
      return radius*d*vec3(1.26+.13*movement.w,.96,1.06);
    }
  `,
      fragmentCode: chrome,
      fragment: 'gl_FragColor=vec4(polish(normalize(paint),at,alpha),1.);',
      material: { side: T.FrontSide },
    }
  );
  batch(
    w,
    new T.SphereGeometry(1, 20, 13),
    144,
    `
    float a=id*2.4+.29*swift+.32*A.x;
    float r=2.92+.62*B.z+.41*E.w+.26*C.y+.51*cos(1.63*a+swift*.17)+.33*punch.w*D.z;
    float y=.94*sin(2.*a+.31*swift)+1.21*F.z+.58*D.x;
    // Draw a cluster of satellites toward the nearest magnetic
    // pole. Stretch along the field and narrow across it.
    float pull=partAt(1.,.14+.64*fract(.774*id),a/tau);
    r-=.44*pull;
    vec3 root=vec3(1.29*r*cos(a),y,r*sin(a));
    float size=(.034+.23*pow(fract(id*.146),5.))*(.97+.26*C.z+.21*beat(idx));
    vec3 axis=normalize(spin(root));
    float stretch=1.+.69*pull;
    float squeeze=inversesqrt(stretch);
    p=spin(root)+size*(squeeze*position+(stretch-squeeze)*axis*dot(axis,position));
    paint=normal+(squeeze/stretch-1.)*axis*dot(axis,normal);alpha=.17*B.y;
  `,
    {
      code: chrome,
      fragmentCode: chrome,
      fragment: 'gl_FragColor=vec4(polish(normalize(paint),at,alpha),1.);',
      material: { side: T.FrontSide },
    }
  );
  scatter(
    w,
    6300,
    `
    float a=id*2.4+.29*swift+.32*A.x;
    float r=3.46+.87*B.z+.41*E.w+.49*C.y;
    p=spin(vec3(1.29*r*cos(a),.94*sin(2.*a+.31*swift)+1.21*F.z+.58*D.x,r*sin(a)));
    paint=ramp(sat(.5+.52*C.z+.36*E.w));
    size=.024+.016*B.z+.013*lightBand(idx);
    alpha=.23+.23*D.y;
  `,
    { code: chrome }
  );
  magnetosphere(w);
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view([1.12 * v[4], 0.81 * v[5], 9.63 + 0.96 * v[6]], [0.48 * v[4], 0.27 * v[7], 0], 38.3, 1.18);
  });
  return w;
}

// The field that raises the spikes becomes visible. The network has learned
// the field lines of a magnet in half a plane. Turned about the axis they
// enclose the metal, and iron dust streams along them from pole to pole.
function magnetosphere(w) {
  figures(w, ['dipole']);
  omens(w, { rest: 30, first: 16, rise: 2.4, hold: 7, fall: 2.6 });
  scatter(
    w,
    16384,
    `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      // Eight meridians share the learned rows evenly, so a line has no gaps.
      float side=mod(id,8.),hot=fract(id*.61803);
      vec2 q=dream(0,latent(0,floor(id/8.),3.2*clock));
      float out_=sat(.5*(q.x+.95));
      // They turn with the metal and flap on a kick.
      float around=tau*side/8.+.3*swift;
      float lag=.4*out_,here=smoothstep(lag,lag+.6,omen.x);
      float reach=mix(1.6,4.8,here)*(1.+.05*punch.x*sin(3.*q.y+4.*clock));
      vec3 v=vec3(out_*cos(around),q.y*.54,out_*sin(around))*reach;
      v.xz+=(.05+.1*punch.y)*sin(vec2(2.,2.6)*v.y+2.*clock+side)*out_;
      // Loose filings lie beside the line.
      v+=.13*pow(hot,6.)*vec3(sin(id),cos(1.7*id),sin(2.3*id));
      p=spinField(v);
      // One pole is warm and one is cold. Light runs from the one to the other.
      float run=.5+.5*sin(5.*q.y-5.*clock+side);
      vec3 pole=mix(dye[0],dye[2],smoothstep(-.5,.5,q.y));
      paint=mix(pole/max(.3,max(pole.r,max(pole.g,pole.b))),vec3(1.),.12+.4*run*run+.4*step(.95,hot))*1.3;
      size=(.034+.026*hot*hot)*(1.+.5*run*run)*(1.+1.6*glintHit.x*hot);
      alpha=.8*here*(.55+.45*smoothstep(1.,.3,out_))*(.7+.3*run);
    }
  `,
    {
      points: true,
      order: 9,
      code:
        dreamGLSL +
        `
    vec3 spinField(vec3 v){
      v.xz=turn(.136*swift+.37*lens.x+.24*reverb.x)*v.xz;
      v.xy=turn(.15*swift+.39*lens.w)*v.xy;
      return v;
    }
  `,
    }
  );
}

export function helix(models, seed) {
  const w = studio(models, seed, 'helix', { bloom: 0.157 });
  attachHistory(w);
  w.palette([0xff605d, 0x9425b2, 0x34deff], [0x31a8ff, 0x0b8777, 0xe6fa75], [0xf56c25, 0xab164d, 0xff88e2]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=xy*vec2(.71,1.)+vec2(.011*swift,0.);
      // A twisting band leaves a pressure wake in the gas. Displace
      // the sampling coordinates continuously, with no new random draws.
      float eddy=.61*inflect.x+.39*inflect.y;
      vec2 wake=.14*vec2(sin(2.2*xy.y+swift*.31),cos(1.83*xy.x-swift*.21));
      float d=fbm(p*3.6+salt+wake*(punch.x+.72*punch.w)+.117*eddy);
      vec3 haze=mix(dye[0],dye[2],sat(.47+.47*xy.x));
      // The two strand colors meet in a travelling node of the nebula.
      float pressure=.42*punch.x+.33*punch.y+.25*punch.w;
      float phase=6.*length(xy+.17*(d-.5))-.84*swift+.47*tideIn.x+.32*inflect.z;
      float wave=sin(phase+1.39*pressure);
      float bridge=bell(1.6*(p.y+.227*wave));
      vec3 knot=mix(haze,dye[1],.28+.249*wave);
      knot=mix(knot,dye[2],(.12+.075*wave)*punch.y);
      // Thin, out-of-phase filaments transfer the attack from one color
      // to its partner. Only these edges get the unsmoothed impulse.
      float chord=xy.x*2.7+swift*.77+d*1.41;
      vec2 distanceToWake=xy.y+.17*(d-.5)+.61*vec2(cos(chord),-cos(chord));
      vec2 threads=exp(-abs(sin(5.1*distanceToWake))*4.1);
      vec3 edge=threads.x*dye[0]*(.003+.023*glintHit.x)+threads.y*dye[2]*(.003+.019*glintHit.w);
      return vec3(.002,.003,.013)+knot*(.012+.032*d)*bridge
        +dye[1]*d*d*(.063+.027*wave)+edge*bell(.67*xy.x);
    }`
  );
  const { knot, turns, tilt, depth } = winding(w.design);
  w.uniforms.coil = { value: new T.Vector4(knot, turns, tilt, depth) };
  const dna =
    history +
    `
    uniform vec4 coil,omen;
    // The coil opens in the middle, as it does when a cell copies it.
    float bubble(float v){return coil.x==0.?omen.x*bell(.37*v):0.;}
    float strand(float u,float z){
      return coil.x==0.?falloff(u):mix(.28,.95,smoothstep(-1.96,1.14,z))*(coil.x==2.?1.-.35*omen.x:1.);
    }
    vec3 helix(float v,float side,float phase,float swell){
      // Both rails and every rung sample a common twist.
      float s=.5+v*.05;
      vec3 plait=chordAt(coil.x>0.?.5-.5*cos(tau*s):s,s);
      phase+=.29*plait.y+.107*plait.z*cos(tau*s*4.)+.176*strain().y*sin(tau*s*2.-.51*swift);
      // Opposite sides wind and unwind, meeting at the same twist
      // after a circuit of a closed coil.
      phase+=.127*inflect.y*cos(tau*s*3.+.39*swift);
      swell+=.427*plait.x;
      if(coil.x>0.){
        // Sample on a circle so that the turbulence, winding and lighting
        // return to the same point. The two halves of the eight pass at
        // different depths. The bridge rotates about the local tangent.
        float u=(v+10.)*pi*.1;
        vec2 ring=vec2(cos(u),sin(u));
        vec4 braid=fieldAt(neuralA,field1,16,ring*1.68+.21*swift);
        vec4 trace=fieldAt(neuralB,field2,8,ring*1.24-.16*swift);
        vec3 axis,deriv;
        if(coil.x==1.){
          float a=u+.16*swift;
          float y=2.43+.22*movement.y+.11*lean.y;
          float z=1.63+.47*wash.z+coil.w;
          axis=vec3(4.18*cos(a),y*sin(a),z*sin(a)+.44*cos(3.*a));
          deriv=vec3(-4.18*sin(a),y*cos(a),z*cos(a)-1.32*sin(3.*a));
        }else{
          // The two loops open to make room for what grows in them.
          float tall=1.92+.5*omen.x;
          axis=vec3(4.36*sin(u),tall*sin(2.*u),1.29*cos(u));
          deriv=vec3(4.36*cos(u),2.*tall*cos(2.*u),-1.29*sin(u));
        }
        vec3 across=normalize(vec3(-deriv.y,deriv.x,0.));
        vec3 along=normalize(cross(deriv,across));
        float pulse=bell(2.45*sin(u*2.-.74*swift-.38*tideOut.x));
        float angle=u*coil.y+.69*swift+.49*braid.w+.31*trace.y+phase+.49*wash.y+.34*tideIn.z+.153*punch.x*pulse;
        float r=.68+.076*braid.z+.061*trace.w+.19*swell+.128*movement.x+.221*pulse*mass.y;
        r*=1.-(coil.x==2.?.5:.2)*omen.x;
        vec3 p=axis+r*side*(cos(angle)*across+sin(angle)*along);
        p.xy=turn(coil.z+.061*sin(.19*swift)+.134*reverb.x)*p.xy;
        p.yz=turn(.146*lens.w+.07*sin(.32*swift)+.138*lean.x)*p.yz;
        return p;
      }
      vec4 twist=fieldAt(neuralA,field1,16,vec2(v*.59-.42*swift,swift*.27));
      vec4 wave=fieldAt(neuralB,field2,8,vec2(v*.76-.22*swift,3.5));
      float angle=v*(1.32+.24*movement.y+.135*wash.y)+.84*swift+.46*twist.w+.37*wave.y+phase;
      float front=bell(2.61*sin(.83*abs(v)-1.97*swift+.29*inflect.z));
      angle+=.28*lean.x+.39*front*mass.y+.148*punch.x*front;
      float radius=1.32+.27*twist.y+.17*wave.x+.23*movement.x+.31*swell+.34*front*(.36+mass.x);
      vec2 rail=mix(radius*vec2(cos(angle),sin(angle)),vec2(2.35,0.),bubble(v));
      vec3 p=vec3(v,rail*side);
      p.y+=(.76*sin(.57*v-.38*swift)+.26*twist.z)*(1.-.8*bubble(v));
      p.z+=1.36*cos(v*.42+.29*swift)+.27*wave.w;
      p.xy=turn(.36*lens.w+.146*sin(swift*.16)+.27*reverb.x)*p.xy;
      return p;
    }
    // Send an echo down each side of the coil. One follows the bass,
    // the other follows the treble. Both hear the middle voice at the
    // seam. A new pitch cannot retune every echo already on the rails.
    float swelling(float x){
      float energy;
      return movingHistory(5.5+4.67*sin(.1*pi*x),abs(x)*11.,energy);
    }
    float rung(int band,float x){
      float age=abs(x)*11.+1.-historyBlend;
      return mix(ago(band,int(age)),ago(band,int(age)+1),fract(age));
    }
  `;
  ancestry(w, dna);
  const strands = sheet(
    w,
    18,
    300,
    1,
    `
    float x=20.*st.x-10.;
    float side=mod(id,2.)*2.-1.;
    float theta=(id-9.)*.023+.041*F.y+.027*punch.y*B.x;
    p=helix(x,side*(1.+.067*B.y+.021*st.y),theta,swelling(x));
    paint=mix(dye[0],dye[2],step(.0,side));
    paint=mix(paint,dye[1],.32*punch.y*bell(1.82*sin(x-.82*swift)));
    alpha=strand(st.x,p.z)*(.25+.14*E.w+.19*lightBand(idx)+.11*lightLevel.y);
  `,
    { code: dna, material: additive }
  );
  if (typeof MIDWINTER_QA !== 'undefined' && MIDWINTER_QA)
    w.subject = { mesh: strands, instances: 18, kind: knot };
  sheet(
    w,
    96,
    1,
    32,
    `
    float x=20.*u-10.;
    float a=rung(idx%12,x);
    float side=st.y*2.-1.;
    float swell=swelling(x);
    p=helix(x,side,0.,swell);
    vec2 tangent=(helix(x,1.,0.,swell)-helix(x,-1.,0.,swell)).xy;
    // A plucked rung bows, then tips back through its resting line.
    // Pin both ends. Only its centre can swing past the returning wave.
    float d=coil.x>0.?.5-.5*cos(tau*u):u;
    float pick=partAt(2.,d,u)-.73*partAt(2.,.46+.54*d,u);
    float bend=(1.-side*side)*pick*(.22+.055*B.x);
    float thickness=(st.x-.5)*(.032+.068*a+.043*lightLevel.w);
    p.xy+=normalize(vec2(-tangent.y,tangent.x)+vec2(.0001,0.))*(thickness+bend);
    paint=mix(dye[0],dye[2],st.y);
    float r=abs(side);
    float width=sat(.81-a*.78+.13*B.w+.037*D.y);
    float spark=bell(10.*(side-.84*sin(swift*3.41+x+.44*B.y)));
    paint+=spark*.61*mix(dye[1],vec3(1.),punch.z);
    alpha=((.21+.56*a)*smoothstep(width-.14,width,r)+spark*(.43+.79*lightLevel.w))*strand(u,p.z);
    // Unzipped: the rungs let go in the middle.
    alpha*=1.-smoothstep(.1,.5,bubble(x));
  `,
    { code: dna, material: additive }
  );
  batch(
    w,
    new T.SphereGeometry(1, 14, 10),
    192,
    `
    float x=20.*((floor(id*.5)+.5)/96.)-10.;
    float side=mod(id,2.)*2.-1.;
    float pulse=rung((idx/2)%12,x);
    p=helix(x,side,0.,swelling(x))+position*(.061+.021*A.x+.022*E.y+.045*pulse);
    float light=.49+.34*normal.z+.29*normal.y;
    if(coil.x>0.)light*=.63+.41*smoothstep(-1.36,.93,p.z);
    paint=mix(dye[0],dye[2],step(0.,side))*light+
      vec3(.93,.96,1.)*pow(sat(dot(normal,normalize(vec3(-.21,.37,.66)))),7.);
  `,
    { code: dna }
  );
  scatter(
    w,
    40960,
    `
    float v=fract(id*.037783+.044*swift);
    float x=20.*v-10.;
    float side=mod(id,2.)*2.-1.;
    float band=swelling(x);
    float sigma=(.128+(.41+.29*punch.z)*pow(fract(id*.1931),4.))*(coil.x==0.?1.:.61);
    p=helix(x,side*(1.+sigma*C.z),A.x*sigma,band);
    p+=sigma*(E.xyz+.39*D.xyz);
    size=.041+.019*F.x+.021*band+.015*glintHit.z*sq(C.x);
    paint=mix(dye[0],dye[2],sat(.52+.48*side+.27*D.z));
    alpha=strand(v,p.z)*(.36+.18*B.y+.21*band);
  `,
    { code: dna, points: true }
  );
  w.updates.push(() => {
    const v = w.movement.pose;
    if (knot)
      w.view(
        [1.16 * v[4], 0.73 * v[5], 11.38 + 0.38 * v[6]],
        [0.31 * v[7], 0, 0],
        knot === 1 ? 47.3 : 41.6,
        1.53
      );
    else w.view([2.8 * v[4], 1.68 * v[5], 10.29 + 0.92 * v[6]], [0.64 * v[7], 0, 0], 39.3, 1.28);
  });
  return w;
}

// What the code is for. At a peak of the music dust leaves the rails and runs
// through the ages: a shell, a fish, a dinosaur, a bird, and somebody who walks.
// Each hands its sparks to the next, and on the way they fly a turn of the helix.
function ancestry(w, dna) {
  figures(w, ['whorl', 'carp', 'longneck', 'songbird', 'strider']);
  omens(w, { rest: 36, first: 16, rise: 1.8, hold: 11.6, fall: 2.6 });
  const kin = scatter(
    w,
    8192,
    `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      bool eight=coil.x==2.;
      // In a figure of eight the second loop is one age ahead.
      float loop=eight?mod(id,2.):0.;
      float age=clamp((omen.y-1.5)/2.5+loop,0.,3.999);
      int form=int(age);
      // One form lets go of its sparks, one after another, and the next takes
      // them. Between two forms a spark flies a turn of a helix.
      float wait=.22*fract(id*.7548777),change=smoothstep(.56+wait,.78+wait,fract(age));
      vec2 q=dreamMix(form,form+1,latent(change<.5?form:form+1,id,1.5*clock),step(.5,change));
      // They all swim, tread, fly or walk to the right.
      float upright=smoothstep(3.6,3.9,age);
      q.y+=(1.-upright)*(float(form)+step(.5,change)==1.?.045:.018)*sin(4.4*q.x-4.6*clock)*(1.1-.7*q.x);
      // A step: legs and arms close and open again.
      float stride=mix(1.,.45+.55*abs(cos(2.9*clock)),upright),limb=q.y<0.?0.:sign(q.x)*min(abs(q.x),.13);
      q.x=limb+(q.x-limb)*mix(1.,stride,q.y<0.?smoothstep(0.,-.25,q.y):1.);
      q.y+=.05*upright*(1.-stride);
      float loose=sin(pi*change);
      q=turn(1.1*loose*(mod(id,2.)*2.-1.))*q*(1.+.3*loose*sin(id*3.1));
      // Their outline is a helix as well: two strands wind round each other.
      float side=mod(floor(id*.5),2.)*2.-1.,r=length(q);
      float twist=23.*atan(q.y,q.x)+15.*r-2.6*clock,near=side*cos(twist);
      q+=q/max(.1,r)*side*.034*sin(twist)*(1.+1.4*loose);
      float scale=eight?1.16:coil.x==1.?1.7:1.85;
      vec2 centre=eight?vec2(loop*2.-1.,0.)*2.7:vec2(0.);
      centre+=vec2(.12*sin(.7*clock),.08*sin(1.1*clock));
      vec3 figure=vec3(turn(eight?coil.z:0.)*centre+q*scale,.35+.2*sin(id));
      float spot=fract(id*.61803),lag=.5*fract(id*.7548);
      float here=smoothstep(lag,lag+.5,omen.x);
      p=figure;
      if(here<1.){
        float x=20.*spot-10.;
        p=mix(helix(x,side,0.,swelling(x))+.16*E.xyz,figure,here);
      }
      p.z+=.9*sin(pi*here)*sin(id);
      // Two strands, two colours. New life is white for a moment.
      float hot=fract(id*.38197);
      paint=mix(dye[0],dye[2],step(0.,side))*(1.25+.4*near);
      paint=mix(paint,vec3(1.),.08+.3*loose+.45*step(.95,hot));
      size=(.034+.02*hot*hot)*(1.+.25*near)*(1.+1.5*glintHit.z*hot);
      alpha=.8*omen.x*(.6+.4*here)*(.75+.25*near)*(1.-.35*loose);
    }
  `,
    { points: true, glow: false, order: 9, code: dna + dreamGLSL.replace('uniform vec4 omen;', ''), fragment: margin }
  );
  Object.assign(kin.material, overlay);
}

export function terrain(models, seed) {
  const w = studio(models, seed, 'terrain', { bloom: 0.152 });
  attachHistory(w);
  w.palette(
    [0xab6bff, 0x2934c3, 0x1fdfd8],
    [0x1fe9ff, 0x4d24b9, 0xff2d77],
    [0x589df8, 0x6714a3, 0xfc4293],
    [0x2effd5, 0x1455da, 0xff7349]
  );
  const land = valley(w.design);
  w.uniforms.horizon = {
    value: new T.Vector4(land.longitude, land.altitude, land.radius, land.moon ? land.side : 0),
  };
  w.uniforms.inhabited = { value: land.city };
  const orbits = `
    uniform vec4 horizon;
    vec2 toSun(vec2 uv) {
      return uv-horizon.xy-vec2(.062*movement.x+.029*reverb.x,.117+.029*movement.y+.019*wash.z);
    }
    float solarRadius(){return .138+horizon.z+.008*movement.z+.014*mass.x;}
    vec2 satellite() {
      return vec2(horizon.w*(1.09+.47*cos(.141*swift+.32*wash.w)),.17+.34*sin(.21*swift));
    }
  `;
  backdrop(
    w,
    `
    ${orbits}
    uniform bool inhabited;
    vec3 skyline(vec2 uv,vec3 sky,float pixel) {
      // The Circuit network lays out the buildings. Give the roofline
      // the long musical envelope and the windows the quicker attacks.
      for(int i=0;i<2;i++){
        float layer=float(i);
        float freq=69.-18.*layer;
        float block=freq*(uv.x+cameraPosition.x*(.008+.006*layer))+salt;
        float n=floor(block);
        float u=fract(block)-.5;
        vec4 tower=texelFetch(neuralA,fieldCell(field3,int(n+199.*layer)&1023),0);
        vec4 panes=texelFetch(neuralB,fieldCell(field3,int(n+199.*layer)&1023),0);
        float base=-.093-.021*layer;
        float size=.067+.031*tower.x+.019*tower.y+.067*pow(sat(.5+.51*tower.z),4.);
        float district=.77+.29*cos(.161*n+.34*tower.w)+.19*panes.w;
        float roof=base+size*district*(.96+.083*mass.x+.051*tideOut.y);
        roof=min(roof,.099);
        float width=.406+.071*tower.w;
        float crown=smoothstep(.38,.85,tower.x)*.034;
        roof+=crown*(1.-smoothstep(.081,.16,abs(u)));
        float edge=min((width-abs(u))/freq,roof-uv.y);
        float facade=smoothstep(-pixel,pixel,edge);
        float row=(uv.y-base)*213.;
        float window=bell(3.8*(fract(3.*u)-.5))*bell(4.1*(fract(row)-.5));
        float lit=hash21(vec2(n+floor(3.*u)*.71,floor(row)));
        float signal=beat(int(mod(n,12.)));
        vec3 color=mix(vec3(.015,.009,.058),.081*dye[1],layer);
        color+=mix(dye[0],dye[2],.5+.46*panes.w)*(.15+.48*signal+.24*glintHit.z)*
          window*smoothstep(.41,.76,lit+.21*panes.x+.09*mass.y);
        color+=.17*dye[2]*bell(812.*(roof-uv.y))*(.39+.63*signal+.29*panes.z);
        color=mix(color,.29*sky+.067*dye[1],.42-.3*layer);
        sky=mix(sky,color,facade*smoothstep(-.138,-.076,uv.y));
      }
      return sky;
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/max(.12,-ray.z);
      float pixel=max(.00027,fwidth(uv.y)*.66);
      vec2 sun=toSun(uv);
      float d=length(sun);
      float scale=solarRadius();
      vec3 color=vec3(.002,.002,.012)+dye[1]*.24*bell(3.9*uv.y);
      color+=dye[2]*(.46*bell(8.71*uv.y)+.44*bell(3.11*d));
      float y=sun.y/scale;
      float phase=(-y+.23)*7.7;
      float thickness=.184-.132*y+.059*mass.y;
      float band=min(.22,7.7*pixel/scale);
      float stripe=1.-smoothstep(thickness-band,thickness+band,abs(fract(phase)-.5));
      float disk=1.-stripe*sat(.61-.86*y)*(1.-smoothstep(.11,.26,y));
      vec3 light=mix(dye[2]*1.6,vec3(1.68,1.18,.32),smoothstep(-.51,1.,y));
      color+=light*disk*(1.-smoothstep(scale-pixel,scale+pixel,d));
      float a=atan(sun.y,sun.x);
      float arc=bell(241.*(d-scale-.018-.012*wash.w));
      float ridge=bell(61.*(d-scale-.046));
      float raylet=bell(7.2*sin(a*23.+.21*swift));
      color+=ramp(.49+.41*cos(4.*a+.32*swift))*(.53*arc+.67*ridge*raylet*(.28+punch.z));
      if(horizon.w!=0.){
        vec2 pos=satellite();
        vec2 q=sun/scale-pos;
        float limb=length(q)-.538;
        float edge=dot(normalize(q+1.e-6),-normalize(pos));
        vec3 dark=vec3(.004,.004,.027)+.051*dye[1]+.062*(1.-q.y)*dye[2];
        dark+=mix(dye[0],light,.34)*bell(19.*limb)*(.094+.81*sat(edge));
        color=mix(dark,color,smoothstep(-pixel/scale,pixel/scale,limb));
      }
      if(inhabited&&uv.y<.164)color=skyline(uv,color,pixel);
      return color;
    }`
  );
  scatter(
    w,
    4102,
    `
    vec2 q=vec2(fract(id*.712)-.5,fract(id*.3749));
    p=vec3(q*vec2(73.,16.),-28.)+.54*D.xyz+.74*F.xyz+.77*A.xyz;
    size=.097+.047*B.x+.073*lightBand(idx);
    paint=mix(dye[0],vec3(1.),.57);
    vec3 sight=normalize(p-cameraPosition);
    vec2 sky=toSun(sight.xy/max(.12,-sight.z))/solarRadius();
    float distance=length(sky)-1.;
    if(horizon.w!=0.)distance=min(distance,length(sky-satellite())-.538);
    alpha=smoothstep(.24,.67,q.y)*(.39+.34*C.z)*smoothstep(.01,.067,distance);
  `,
    { code: orbits }
  );
  // The nearest ridge is now, with lows on the left. Older rows flow
  // to the horizon. Re-use a row after it has disappeared into the haze.
  const ridge =
    history +
    `
    vec3 mountain(float x,float age,out float energy){
      float column=11.*x;
      float swell=movingHistory(column,age*127.,energy);
      // A nearby line sweeps much farther across the screen per metre.
      // Share its height over five ticks, but preserve the latest sample
      // in energy so the illuminated vertex still catches the note.
      float foreground=1.-smoothstep(.02,.32,age);
      if(foreground>0.){
        float past;
        float shoulder=movingHistory(column,age*127.+2.,past);
        swell=mix(swell,shoulder,.37*foreground)*(1.-.136*foreground);
      }
      vec2 uv=vec2(column,age*14.-clock*2.82);
      vec4 peak=fieldAt(neuralA,field1,16,uv*.81);
      vec4 flow=fieldAt(neuralB,field2,8,uv*.43);
      vec4 road=fieldAt(neuralB,field3,8,uv*.64);
      float level=.46+.27*tone.w+.21*flow.x+.19*peak.y+.16*road.z;
      float wall=pow(abs(x-.5)*2.,2.7);
      float summit=(1.62+.73*wash.y)*wall+.44*peak.z+.52*flow.z+.46*sin(uv.x+uv.y);
      // Start in the valley, then part the two ridges. Limit vertical
      // displacement near the lens where a metre spans many pixels.
      vec3 buckle=chordAt(.72*age+.51*abs(x-.5),x);
      float arc=smoothstep(.0,.46,age);
      float h=level+summit+(1.28+.45*arc+.55*movement.x+.34*peak.x+.41*wash.w)*swell;
      float front=bell(14.3*(age+.23-1.46*fract(.227*swift)));
      h+=front*(.44+.42*mass.w)*(1.-.23*foreground)+.25*swell*mass.x;
      h+=(.37*buckle.x+(.153*buckle.z+.091*strain().x)*sin(uv.x*4.))*(.16+.84*arc);
      float width=17.1+29.3*age+(1.-foreground)*1.84*buckle.y;
      x+=.043*inflect.x*front+.087*wash.y*sin(3.86*age+.29*clock);
      return vec3((x-.5)*width,-2.67+h-.83*age,5.41-age*27.);
    }
  `;
  sheet(
    w,
    1,
    198,
    127,
    `
    float energy;
    p=mountain(st.x,st.y,energy);
    paint=mix(dye[0],dye[2],sat(.82*energy+.31*st.y+.11*p.y+.08));
    alpha=energy;
  `,
    {
      code: ridge,
      fragment: `
    vec2 grid=st*vec2(44.,127.);
    vec2 q=abs(fract(grid+.5)-.5)/max(vec2(.001),fwidth(grid));
    float row=bell(q.y*1.68)*.88;
    float col=bell(q.x*1.91);
    float glint=bell(q.x*1.44)*bell(q.y*1.57);
    float near=1.-smoothstep(.03,.94,st.y);
    vec3 fill=mix(vec3(.006,.006,.028),dye[1]*.113,.71+.21*alpha);
    vec3 c=fill+paint*((.87+.45*punch.y)*row+.23*col+(.82+.44*punch.z+.34*glintHit.z)*glint)*(.71+.33*alpha);
    gl_FragColor=vec4(mix(dye[2]*.376+dye[1]*.13,c,near),1.);
  `,
    }
  );
  scatter(
    w,
    2836,
    `
    float age=fract(id*.070624+.234*clock);
    float x=fract(id*.8412+.007*E.x);
    float energy;
    p=mountain(x,age,energy);
    p.y+=.09+(.26+.66*energy)*abs(D.y)*(.78+.32*B.w);
    size=.048+.024*F.x+.025*energy;
    paint=mix(dye[0],dye[2],sat(.27+.46*energy+.27*A.w));
    alpha=falloff(age)*(.36+.47*energy);
  `,
    { code: ridge }
  );
  cruise(w, ridge);
  // The title is a range of hills on the horizon, in front of the sun.
  w.perch = linePerch([-18, -2.2, -20], [18, -2.2, -20], [0, 5.4, 0]);
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view(
      [1.53 * v[4] + 0.71 * Math.sin(0.23 * w.time), 2.23 + 0.74 * v[5], 9.71 + 0.74 * v[6]],
      [0.81 * v[4], 0.93 + 0.14 * v[7], -6.82],
      47,
      1.34
    );
  });
  return w;
}

// Night drive. Palms grow out of the ridge on both sides of the sun, and a
// low sports car crosses the land in front of it. The road is the music: both
// axles stand on the height of the ridge below them.
function cruise(w, ridge) {
  figures(w, ['coupe', 'palmtree']);
  omens(w, { rest: 34, first: 18, rise: 2, hold: 8, fall: 2.4 });
  const drive = scatter(
    w,
    14000,
    `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float age=omen.y,hot=fract(id*.61803),rnd=fract(id*.7548777);
      if(idx<4500){
        // Three black palms. They stand clear of the sun and bend in the wind
        // that the car draws behind it.
        float k=mod(id,3.),n=floor(id/3.),deep=k==1.?-13.:-10.5;
        float x=horizon.x*(9.7-deep)+(k==0.?-4.9:k==1.?-9.6:5.3);
        vec2 q=dream(1,latent(1,n*1.3653,.5*clock));
        float up=.5+.5*q.y,grown=smoothstep(.35*k,.35*k+1.7,age)*(1.-smoothstep(10.4,12.2,age+.25*k));
        float draught=bell(.22*(x-road(age)+2.6));
        q.x=q.x*(k==2.?-1.:1.)+up*up*(.05*sin(1.1*clock+k)+.24*draught+.03*punch.x);
        q.y+=.05*up*sin(2.3*clock+5.*q.x)*step(.3,q.y);
        float tall=k==0.?4.3:k==1.?3.4:3.7;
        p=vec3(x+q.x*tall*grown,ground(x-.2*tall,deep)-.5+(q.y+.96)*tall*grown,deep);
        // Night in the leaves, and the light of the sun along some of them.
        float lit=step(.86,hot)*step(.2,q.y);
        paint=mix(vec3(.01,.004,.03),mix(dye[2],vec3(1.,.8,.5),.35),lit);
        size=mix(q.y>.2?.1:.15,.055,lit);
        alpha=mix(2.3,1.1,lit)*smoothstep(.1,.35,grown);
      }else{
        float x=road(age),near=-3.2,big=2.65;
        float back=ground(x-.57*big,near),front=ground(x+.56*big,near);
        // On a kick the nose comes up.
        vec2 axle=vec2(1.13*big,front-back);
        vec2 ahead=normalize(axle),above=vec2(-ahead.y,ahead.x);
        float lift=.05*punch.x+.012*sin(9.*clock);
        vec2 q;
        vec3 metal=mix(dye[0]/max(.3,max(dye[0].r,max(dye[0].g,dye[0].b))),vec3(1.),.45)*1.2;
        size=.034+.022*hot*hot;
        alpha=.85;
        if(idx<6200){
          // The body is dark, or the ridges would shine through it.
          q=dream(0,latent(0,id*1.2047,.3*clock))*vec2(.95,.86);
          q.y=mix(q.y,-.06,rnd);
          paint=vec3(.004,.002,.012);size=.2;alpha=1.7;
          if(length(q-vec2(q.x<0.?-.57:.56,-.2))<.17)alpha=0.;
        }else if(idx<10400){
          q=dream(0,latent(0,id*.4876,.8*clock));
          paint=mix(metal,vec3(1.,.88,.66)*1.25,max(step(.95,hot),smoothstep(-.02,.22,q.y)));
        }else if(idx<11600){
          // Window, door, fins and wing.
          int k=int(mod(id,12.));
          vec4 a=k<2?vec4(-.33,.13,-.18,.27):k<4?vec4(-.18,.27,0.,.27):k<6?vec4(0.,.27,.32,.1):k<7?vec4(-.33,.13,.32,.1):
            k<8?vec4(-.06,.27,-.06,-.19):k<9?vec4(-.34,.02,-.11,.02):k<10?vec4(-.35,-.08,-.11,-.08):
            vec4(-1.,.27,-.7,.29);
          if(k==11&&rnd<.4)a=vec4(-.88,.27,-.84,.13);
          q=mix(a.xy,a.zw,fract(floor(id/12.)*.61803+rnd));
          paint=k<7?vec3(1.,.88,.66)*.95:metal*.9;size=.034;alpha=.75;
        }else if(idx<12900){
          // The wheels roll exactly as far as the car drives.
          float five=floor(mod(id,30.)/6.),spin=-x/(.155*big),t=sqrt(rnd);
          vec2 hub=vec2(mod(id,2.)<1.?-.57:.56,-.2);
          float turned=mod(id,3.)<1.?spin+tau*(five+.13*(hot-.5))/5.:tau*hot;
          float far=mod(id,3.)<1.?.115*t:mod(id,3.)<2.?.155:.118;
          q=hub+far*vec2(cos(turned),sin(turned));
          lift=0.;
          paint=mod(id,3.)<2.&&mod(id,3.)>=1.?metal:vec3(1.,.95,.9);
          size=.032;alpha=.8;
        }else if(idx<13500){
          // Headlights reach ahead of it.
          float t=fract(hot+.6*clock);
          q=vec2(.98+1.5*t,-.09-.1*t+.34*t*(rnd-.5));
          paint=vec3(1.,.93,.72);size=.05+.05*t;alpha=.62*sq(1.-t);
        }else{
          // Its tail lights stay behind in the air.
          float t=hot*hot,line=mod(id,3.);
          q=vec2(-1.-2.3*t,.09-.045*line+.02*t*sin(9.*t+5.*clock+line));
          paint=mix(vec3(1.,.05,.12),dye[2],.45*t)*1.8;size=.045;alpha=.9*(1.-t);
        }
        vec2 v=big*(ahead*(q.x+.005)+above*(q.y+.355))+vec2(0.,lift*big);
        p=vec3(x+v.x,.5*(front+back)+.06+v.y,near+.004*mod(id,20.));
        alpha*=min(1.,2.*omen.x);
      }
    }
  `,
    {
      points: true,
      glow: false,
      order: 9,
      code:
        ridge +
        'uniform vec4 horizon;' +
        dreamGLSL +
        `
    // It comes in fast, takes its time in front of the sun, and is gone.
    float road(float age){float u=age/6.2-1.;return 14.5*u*(.42+.58*u*u);}
    float ground(float x,float z){
      float age=(5.41-z)/27.,wide=17.1+29.3*age,e;
      return .5*(mountain(clamp((x-.5)/wide+.5,0.,1.),age,e).y+mountain(clamp((x+.5)/wide+.5,0.,1.),age,e).y);
    }
  `,
      fragment: margin,
    }
  );
  Object.assign(drive.material, overlay);
}
