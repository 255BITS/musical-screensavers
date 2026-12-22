import * as T from 'three';
import { studio, backdrop, scatter, lightLayers } from './stage.js';
import { orbit, spiral } from './infinity.js';
import { dreamGLSL, figures, omens } from './dream.js';
import { marble } from './encounters.js';

// Full-frame optical pieces. Each domain has its own set of animated
// vector fields, with detailed features evaluated at display resolution.
function optics(models, seed, name, palettes, glass) {
  const w = studio(models, seed, name, { bloom: 0.106, exposure: 0.864 });
  w.palette(...palettes);
  if (name === 'mosaic' || name === 'julia') {
    const position = (w.uniforms.passage = { value: 0 });
    const { salt } = w.uniforms;
    w.updates.push(() => {
      const path =
        name === 'julia'
          ? 0.233 * w.time + 0.064 * w.movement.travel + salt.value
          : 0.39 * 0.146 * w.time + 0.014 * w.movement.travel + 0.317 * salt.value + 0.5;
      position.value =
        MIDWINTER_QA && Number.isFinite(window.testPassage) ? window.testPassage : path - Math.floor(path);
    });
  }
  if (name === 'agate') {
    const { cut, stroke, slant, spacing } = marble(w.design);
    w.uniforms.slab = { value: [cut, stroke, slant, spacing] };
    tulip(w);
  }
  if (name === 'julia') {
    const { u, v, k, zoom, twist } = orbit(spiral(w.design));
    w.uniforms.cycle = { value: [u, v, zoom, twist] };
    w.uniforms.turns = { value: k };
  }
  backdrop(
    w,
    `
    // Work in linear RGB. Use saturated inks for the small structures
    // and reserve the palest highlights for approaching fronts.
    vec3 wheel(float hue){
      vec3 c=.5+.5*cos(tau*(hue+vec3(.0,.664,.332)));
      return c*c;
    }
    vec3 spectrumInk(float hue){
      float key=hue+.103*wash.x+.05*reverb.y;
      float k=.5+.5*sin(tau*key);
      return mix(wheel(key+.08*movement.z),ramp(k),.48);
    }
    float line(float x,float width){
      float d=abs(x);
      return 1.-smoothstep(width,width+max(fwidth(x),.00001),d);
    }
    float trace(float t,float width){
      float a=max(.0001,fwidth(t));
      float x=abs(fract(t+.5)-.5);
      return sat((width-x)/a+.5)*min(1.,2.*width/a);
    }
    float grain(vec2 coord) {
      return .004*(hash21(floor(coord*1135.))-.5);
    }
    vec4 first(vec2 p){return fieldAt(neuralA,field1,16,p);}
    vec4 second(vec2 p){return fieldAt(neuralB,field2,8,p);}
    vec4 third(vec2 p){return fieldAt(neuralA,field3,8,p);}
    ${glass}
  `
  );
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    w.view([0.12 * Math.sin(0.11 * t) + 0.16 * v[4], 0.16 * v[5], 3.7 + 0.3 * v[6]], [0, 0, 0], 42, 1.22);
  });
  return w;
}

// Marblers in Istanbul finish a sheet with a tulip: drops of ink pulled into
// petals with a needle. Here the learned tulip is a pressure, not a picture.
// Its particles are blurred into a height, and the bands of the stone bend
// round it like the lines of a map.
function tulip(w) {
  figures(w, ['tulip']);
  const omen = omens(w, { rest: 34, first: 14, rise: 3, hold: 8, fall: 2.8 });
  const drops = scatter(
    w,
    2048,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      vec2 q=dream(0,latent(0,id,.2*clock));
      // Thin parts are given few of the learned drops and would break into
      // beads, so some are laid along the stalk and the two leaves by hand.
      if(id<430.){
        float u=fract(id*.61803),v=1.-u;
        vec2 rib=id<170.?vec2(.03*sin(5.2*u),-.97*u)
          :mod(id,2.)<1.?2.*u*v*vec2(.36,-.68)+u*u*vec2(.82,-.23)+v*v*vec2(.02,-.92)
          :2.*u*v*vec2(-.26,-.56)+u*u*vec2(-.62,-.08)+v*v*vec2(-.02,-.92);
        q=rib+.03*(fract(id*.381966)-.5);
      }
      // The needle draws the stem first, then the leaves, then the flower.
      float turn_=.5+.5*q.y;
      float here=smoothstep(.62*turn_,.62*turn_+.38,omen.x);
      float flower=smoothstep(.0,.2,q.y);
      // Two creases run down the cup, or its three petals would be one.
      float crease=abs(abs(q.x)-mix(.05,.27,sat(q.y/.62)));
      float fold=1.-.86*(1.-smoothstep(.02,.065,crease))*smoothstep(.04,.16,q.y)*(1.-smoothstep(.6,.72,q.y));
      q.x*=mix(1.,mix(.25,1.+.07*sin(1.3*clock)+.09*punch.x,here),flower);
      q=turn((.07*sin(.7*clock)+.03*punch.y)*(q.y+1.))*q;
      if(omen.y>8.)q.y+=(1.-here)*.5*cos(17.*q.x);
      else q=mix(vec2(.0,-.95)+.2*(q-vec2(0.,-.95)),q,here);
      float side=mod(omen.z,2.)<.5?-1.:1.;
      p=vec3(q*1.16+vec2(.34*side,-.04),0.);
      size=.135;
      paint=vec3(1.,flower,0.);
      alpha=.075*here*fold;
    }
  `,
    {
      points: true,
      order: 0,
      code: dreamGLSL,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*exp(-4.2*r2)*step(r2,1.));',
    }
  );
  lightLayers(w, [['press', 0.2, drops]]);
  // Nothing reads the height while no tulip is there. One early pass gets the
  // shader ready, so the flower does not open with a stutter.
  const bake = w.prepass;
  let ready = false;
  w.prepass = (...view) => {
    if (omen.value.x <= 0 && ready) return;
    bake(...view);
    ready = true;
  };
}

// Swirling pigment baths. Two moving vortices fold each layer of color
// through the next. Fine gold veins follow the contour of the liquid.
export function agate(models, seed) {
  return optics(
    models,
    seed,
    'agate',
    [
      [0x12f2da, 0x191272, 0xff532b],
      [0x954bff, 0x260966, 0xffb75b],
      [0xfa134e, 0x1f0764, 0x17ffe3],
      [0x0f47e8, 0x602699, 0xffb237],
    ],
    `
    uniform vec4 slab;
    uniform vec4 omen;
    uniform sampler2D press;
    uniform vec2 pixelStep;
    // x is how high the tulip stands here, 0 to 1, and y how much of that is
    // the flower rather than the leaves.
    vec2 pressed(){
      if(omen.x<=0.)return vec2(0.);
      vec2 v=texture2D(press,gl_FragCoord.xy*pixelStep).rg;
      return vec2(1.-exp(-1.7*v.x),v.y/max(v.x,.001));
    }
    // Ink of its own inside the outline, a dark cut and a gold line round it.
    vec3 inlay(vec3 color,vec2 h,float phase){
      // Before the way out: a slope needs all four pixels of its block.
      float slope=max(fwidth(h.x),.0001);
      if(h.x<=.001)return color;
      float inside=smoothstep(.4,.52,h.x);
      float veins=.5+.5*cos(tau*(phase*.5+3.4*h.x));
      vec3 petal=mix(mix(dye[2],vec3(1.,.93,.84),.5*veins),dye[2]*.55,smoothstep(.75,.98,h.x)*veins);
      vec3 leaf=mix(dye[0],vec3(.8,1.,.9),.35*veins)*(.55+.5*veins);
      vec3 ink=mix(leaf,petal,smoothstep(.25,.6,h.y));
      color*=1.-.72*smoothstep(.1,.38,h.x)*(1.-inside);
      color=mix(color,ink*(.72+.4*lightLevel.x),.88*inside);
      float d=(h.x-.46)/slope;
      color+=vec3(1.,.72,.3)*(1.1+.8*glintHit.z)*exp(-d*d*.16)*smoothstep(.05,.3,omen.x);
      return color;
    }
    float meld(float a,float b){
      float d=max(0.,.29-abs(a-b));
      return min(a,b)-.862*d*d;
    }
    // A polished cross-section. Growth fronts meet like the boundaries
    // of adjacent stones. Fine bands hide as they pass below a pixel.
    vec3 geode(vec2 uv,vec2 xy,float t){
      vec4 veins=first(uv*1.23+salt+.32*t);
      vec4 grit=second(uv*3.52+veins.xy*.73-.22*t);
      vec2 p=uv+.163*veins.zw+.061*grit.xy;
      float spin=.51*t*slab.y;
      vec2 d=vec2(cos(spin),sin(spin));
      vec2 f=vec2(-d.y,d.x);
      float r=length((p-.31*d)*vec2(.88,1.));
      r=meld(r,.14+length(p+1.19*d-.66*f));
      r=meld(r,.22+length(p+1.09*d+.83*f));
      r=meld(r,.29+length(p-1.61*d+.93*f));
      vec4 grainy=third(2.76*p+grit.zw*.48-t*.376);
      float band=r*(4.14+slab.w)+.36*grainy.y+.26*grit.w;
      band+=.17*sin(8.*p.y+5.2*p.x+.86*t+grit.z)+.157*wash.y+.101*lean.x;
      // Compression crosses the mineral bands, tracing the run of
      // each vein. Keep the crystal grain fixed in the stone.
      vec3 bandSlip=chordAt(r*.61,atan(p.y,p.x)/tau);
      band+=.072*bandSlip.x*cos(band)+.049*bandSlip.y*grit.z+.036*bandSlip.z*sin(3.*band);
      vec2 bloomed=pressed();
      band+=1.15*bloomed.x;
      float phase=band-.57*t-.093*tideOut.w+.042*strain().x*sin(1.84*band)+.008*inflect.y;
      float sugar=trace(phase*6.7+grainy.z,.21);
      float grainLine=trace(phase*3.21-.18*grit.y,.083);
      float ridge=trace(phase+.15,.074);
      float rim=trace(phase+.248,.012);
      float crest=bell(2.51*sin(1.65*r-t*.93+grainy.x*.25));
      float pool=.5+.5*cos(phase*tau);
      float depth=.5+.5*cos(.67*band+.61*t+1.42*veins.x);
      vec3 gem=mix(ramp(.19+.58*pool),spectrumInk(.083*phase+.15*depth+.26*grit.x),.53);
      vec3 metal=mix(vec3(1.,.422,.079),vec3(1.,.88,.51),depth);
      vec3 color=mix(.052*dye[1],gem,(.13+.76*pool)*(.21+.95*depth));
      color*=.75+.26*sugar+.29*grainLine;
      color+=metal*(.024+.32*depth+.17*crest)*ridge;
      color+=(.42+.81*glintHit.z)*rim*(metal+gem*crest);
      color+=gem*(.18+.72*lightLevel.x)*crest*grainLine;
      color+=(.026+.13*mass.w)*sugar*crest;
      color=inlay(color,bloomed,phase);
      return color/(1.+.12*dot(xy,xy))+grain(xy);
    }
    // Ink raked first in one direction, then with the teeth staggered
    // on the return stroke. All deformations continue past the frame.
    vec2 rake(vec2 p,float t,float rate,float drift){
      float angle=p.x*rate+t*.21;
      float tooth=cos(angle);
      float cut=sin(angle);
      p.y+=drift*tooth/(1.+1.28*cut*cut);
      p.x+=.112*cut*cos(2.28*p.y+.713*t);
      return p;
    }
    vec3 feather(vec2 uv,vec2 xy,float t){
      vec4 v=first(vec2(.93,1.13)*uv+salt+.27*t);
      vec2 p=uv+.19*v.zw;
      p=rake(p,t,6.61*slab.w,.713*slab.y+.183*reverb.x);
      vec4 w=second(p*1.34-.28*t);
      p=rake(p.yx,-t,4.63,-.337-.077*lean.y).yx;
      // Stagger the last pass of the comb. A change in timbre
      // bends the teeth without moving the entire bath.
      p=rake(p,-t,15.13*slab.w,.27+.13*w.x+.018*inflect.z);
      vec4 ink=third(1.76*p+t*.21);
      float row=.27*p.x+1.31*p.y+.17*ink.x+.094*sin(3.23*p.x+t);
      vec3 comb=chordAt(.5+.49*sin(row),uv.x*.29);
      row+=.041*comb.x*cos(row)+.027*comb.y*w.x+.021*comb.z*sin(4.*p.x);
      float stroke=row*1.47-.39*t+.24*w.z+.144*wash.y+.044*strain().y*sin(row+.47*p.x);
      vec2 bloomed=pressed();
      stroke+=1.3*bloomed.x;
      float fold=.5+.5*cos(stroke*tau);
      float gold=trace(3.17*stroke+.62,.047);
      float fringe=trace(stroke*7.22+.073*v.x,.134);
      float vein=trace(stroke+.21,.082);
      float pulse=bell(2.43*sin(3.43*row-.67*swift+1.06*tideIn.x));
      vec3 stain=spectrumInk(.43*stroke+.24*ink.z+.28+.076*t+.022*inflect.x*cos(row));
      vec3 paint=mix(dye[1]*.031,stain,.096+.857*fold);
      paint*=.65+.36*fringe+.27*sin(5.66*stroke+.13*w.w);
      paint+=vein*dye[2]*(.27+.34*ink.z+.32*pulse*lightLevel.w);
      paint+=gold*mix(vec3(.41,.183,.061),vec3(1.,.619,.133),pulse)*(.43+.82*glintHit.x);
      paint+=dye[0]*(.21+.71*lightLevel.y)*fringe*fold*pulse;
      paint=inlay(paint,bloomed,stroke);
      return paint/(1.+.16*dot(xy,xy))+grain(xy);
    }
    vec2 vortex(vec2 p,vec2 center,float strength) {
      vec2 d=p-center;
      return center+turn(strength/(1.+1.97*dot(d,d)))*d;
    }
    vec3 sky(vec3 ray,vec2 xy){
      float t=.236*swift;
      vec2 p=turn(.146*t+.49*lens.w)*xy*(.992+.142*movement.x);
      p+=.246*lens.xy+.17*vec2(sin(.91*t),cos(.69*t));
      if(slab.x==1.)return geode(turn(slab.z)*p,xy,t);
      if(slab.x==2.)return feather(turn(slab.z)*p,xy,t);
      vec2 l=vec2(-.81+.37*sin(t),.41*cos(.68*t));
      vec2 r=vec2(.77+.31*cos(.89*t),.37*sin(.71*t));
      vec4 basin=first(.93*p+.41*t+salt);
      p=vortex(p,l,4.2+1.58*cos(.74*t)+.63*wash.y+.35*basin.y);
      p=vortex(p,r,-4.84+1.3*sin(t)+.37*reverb.x);
      vec4 raylet=second(p*1.81+basin.xy*.17-.23*t);
      // A few octaves of alternating shears approximate a flowing oil
      // film. Audio bends the narrow fringes without jerking the whole bath.
      vec2 q=p+.16*basin.zw+.139*raylet.xy;
      for(int i=1;i<6;i++){
        float size=float(i);
        q.x+=.387*sin(size*2.1*q.y+.94*t+raylet.z+.32*movement.y)/size;
        q.y+=.441*sin(size*1.93*q.x+.74*t+basin.w-.21*wash.z)/size;
      }
      vec4 seam=third(q*2.83-.39*t);
      float flow=.65*q.x+.51*q.y+.189*sin(5.*q.y+t)+.152*seam.x+.134*movement.z;
      float surge=bell(2.72*sin(3.1*flow-.87*swift));
      vec3 slip=chordAt(.5+.47*cos(1.74*flow),atan(p.y,p.x)/tau);
      flow+=.033*slip.x*cos(q.x*3.)+.026*slip.y*q.y/(1.+abs(q.y))+.021*slip.z*seam.x;
      float x=flow*2.26+.121*sin(q.x*7.-t)+.12*seam.z+.05*mass.x*surge+.037*lean.y*sin(5.3*q.x-t);
      // Pressure from the note separates neighboring fringes without
      // displacing the vortices themselves.
      x+=.039*strain().y*sin(2.4*flow+.58*swift)+.012*inflect.x;
      vec2 bloomed=pressed();
      x+=1.3*bloomed.x;
      float ink=.5+.5*sin(tau*x);
      float dark=.5+.5*cos(9.71*flow+.42*seam.y+t);
      float comb=trace(x*5.+.073*raylet.z,.114);
      float accent=trace(x*2.-.114,.026+.026*glintHit.z);
      float edge=trace(x*3.12+.26,.033);
      vec3 color=spectrumInk(.58*x+.089*t+.14*seam.x+.033*(.22+.78*surge)*(.67*punch.w+.33*punch.x));
      vec3 pool=mix(dye[1]*.06, color, (.23+.98*ink)*(.13+.81*dark));
      pool*=.31+.76*smoothstep(.03,.28,ink)+.13*comb;
      pool+=mix(dye[2],vec3(1.,.69,.18),.55)*accent*(.28+.67*dark+.83*surge*lightLevel.w);
      pool+=dye[0]*(.17+.76*lightLevel.y)*edge+vec3(.31,.49,.54)*comb*surge*.16;
      float bubbles=bell(8.6*sin(3.4*flow+.21*sin(11.*q.y)-.76*swift+inflect.z));
      pool+=bubbles*surge*dye[2]*(.08+.82*lightLevel.x);
      pool=inlay(pool,bloomed,x);
      return pool/(1.+.33*dot(xy,xy))+grain(xy);
    }
  `
  );
}

// A circular pupil with independent sphincter, radial fibers, ring muscle,
// and an outer halo of little eyespots. The eyelid never covers the room.
export function iris(models, seed) {
  const w = optics(
    models,
    seed,
    'iris',
    [
      [0xe67aff, 0x4934fe, 0x43ffd4],
      [0xf53365, 0x8737ff, 0xf9d653],
      [0x20ffb9, 0x1676f4, 0xff8645],
      [0xff993a, 0xe12984, 0x43e4ff],
    ],
    `
    uniform vec4 omen;
    ${gaze}
    vec3 sky(vec3 ray,vec2 xy){
      float t=swift*.32;
      vec2 p=xy*gazeScale();
      p-=gazeAt();
      float r=length(p),a=atan(p.y,p.x);
      float spin=t*.34+.36*movement.w;
      vec2 ring=turn(spin)*p;
      vec4 arc=first(2.8*ring+.19*t+salt),petal=second(5.2*ring-.37*t);
      vec4 cord=third(turn(-.28*t)*9.1*p+.063*t);
      float count=floor(11.1+3.8*sin(salt));
      // Lows and mids start at the pupil. A high note plucks the
      // ring of eyespots and runs along the vanes to the outer tips.
      float barb=.052+1.48*abs(r-.902);
      vec3 tendon=vec3(partAt(0.,.91*r,a/tau),partAt(1.,1.53*(r-.16),a/tau),partAt(2.,barb,a/tau));
      float pupil=.181-.033*tendon.x+.036*sin(1.67*t)+.033*wash.z+.082*mass.x;
      // Wide open while there is something to see in it.
      pupil=mix(pupil,.43+.016*mass.x,seeing());
      // Wind the fibres against the outer feathers. The gaze stays fixed.
      float angle=a+spin+.076*arc.y+.034*petal.w+.22*r+.046*strain().y*sin(4.1*r+.68*t);
      float ridges=cos(count*angle+.26*sin(3.*a+t));
      float outer=.728+.1*seeing()+.078*ridges+.029*petal.y+.053*wash.w;
      float x=(r-pupil)/max(.14,outer-pupil);
      float taper=smoothstep(.0,.119,x)*(1.-smoothstep(.64,1.,x));
      float curled=angle+.036*tendon.y*taper+.014*cord.z+.063*sin(6.37*r+1.63*t+.74*petal.x)+.057*wash.y*x;
      float strand=trace(curled*17.348+.14*cord.w,.116);
      float fiber=trace(curled*28.648+.36*sin(12.*x+t),.143);
      float ringlets=trace(6.4*x+.22*petal.x-.63*t,.156);
      float energy=bell(8.1*(x-fract(.38*swift)));
      float heat=.27+.46*strand+.31*fiber+.142*ringlets+.33*energy;
      vec3 c=spectrumInk(.131*t+.52*x+.146*ridges+.16*arc.z+.082*sin(5.*a-t)+.015*punch.x*petal.y);
      c*=heat*taper*(.76+.43*petal.w+.66*energy*lightLevel.w);
      c+=dye[2]*strand*(.12+.53*glintHit.z)*taper;
      c+=mix(dye[0],dye[2],.5+.41*arc.x)*(line(r-pupil,.008)+.62*line(r-outer,.004));
      c+=dye[1]*.173*bell((r-pupil)*25.);
      float comb=.041*strain().z*sin(2.*a+3.37*r-.38*t);
      float periphery=(a-.42*spin+.093*tendon.z-comb)*count/tau;
      float q=abs(fract(periphery+.5)-.5);
      float oval=length(vec2(q*3.4,(r-.902-.048*petal.x)*7.1));
      float spots=bell(7.*(oval-.77))+.73*bell(9.*(oval-.46));
      float fringe=trace(3.7*r+.15*ridges+.18*arc.w-.53*t,.046);
      float vane=abs(sin(pi*periphery+.38*arc.x));
      float shape=1.19+.23*cos(tau*periphery)+.15*cord.y+.106*mass.x;
      float feather=bell((r-shape)*4.38);
      float quill=trace(5.*vane+r*7.+.46*cord.z-.49*t,.129);
      float tip=bell(22.*(shape+.063*cos(31.*r-1.54*t)-r));
      vec3 glow=spectrumInk(.61*r-.131*t+.23*arc.z);
      c+=glow*spots*(.46+.48*lightLevel.y);
      c+=spectrumInk(.41*r+.18*cord.w+.26*t+.21*vane)*smoothstep(.87,1.,r)*
        (feather*(.12+.43*quill+.25*vane*vane)+tip*(.26+.45*lightLevel.w));
      c+=glow*fringe*smoothstep(.73,.91,r)*(.056+.23*cord.y*cord.y+.13*lightLevel.x);
      c+=glow*.12*bell((r-.95)*3.2);
      c+=vec3(.26,.62,.92)*.36*bell(61.*(r-pupil*.85))*bell(5.8*(a-2.32))*glint();
      return vec3(.002,.001,.011)+c/(.96+.21*r*r)+grain(xy);
    }
  `
  );
  vision(w);
  return w;
}

// Where the eye looks. The picture in the pupil has to follow it.
const gaze = `
    float gazeScale(){return .89+.108*lens.z+.09*cos(.66*swift*.32);}
    vec2 gazeAt(){float t=swift*.32;return .16*lens.xy+.071*vec2(cos(t*.89),sin(t*.59));}
    float seeing(){return smoothstep(0.,1.5,omen.y)*(1.-smoothstep(9.6,11.4,omen.y))*step(.0001,omen.x);}
    // The reflection on the eye. It flies away, and something catches it.
    float glint(){return 1.-smoothstep(1.7,2.1,omen.y)*(1.-smoothstep(10.6,11.6,omen.y))*step(.0001,omen.x);}
`;

// The pupil opens wide, and in the dark of it sits a chameleon that wears the
// colours of the iris round it. The reflection on the eye comes loose and
// flits about like a fly. The chameleon follows it with its own eye, and has it.
function vision(w) {
  figures(w, ['chameleon']);
  omens(w, { rest: 32, first: 17, rise: 1.6, hold: 8.2, fall: 2.4 });
  scatter(
    w,
    11264,
    `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float age=omen.y,hot=fract(id*.61803),rnd=fract(id*.7548777);
      // Two flies, one after the other. Seconds since this one came.
      float second=step(5.6,age),t=age-mix(1.8,5.6,second);
      vec2 fly=flight(t,second),mouth=vec2(-.8,.17);
      float tongue=smoothstep(2.34,2.42,t)*(1.-smoothstep(2.5,2.8,t)),meal=t-2.8;
      if(t>2.42)fly=mix(mouth,flight(2.42,second),tongue);
      // Colour runs through it from the mouth to the tip of the tail. The first
      // wave belongs to the first fly, also while the second is still about.
      float since=meal>0.?meal:second>0.?age-4.6:9.;
      vec2 q=vec2(0.);
      float along=0.,bright=.72;
      size=.0052*(.7+.8*hot*hot)*(1.+1.2*glintHit.z*hot);
      if(idx<7168){
        q=dream(0,latent(0,id,1.1*clock));
        along=.5+.45*q.x;
        // It rocks on its branch like a leaf.
        q.x+=.035*sin(1.9*clock)*smoothstep(-.36,.1,q.y);
      }else if(idx<9216){
        // The tail: a spring that winds up and lets go.
        float s=1.-pow(1.-fract(floor(id/2.)*.61803),.56),far=.35*pow(1.-s,.8)+.035,wide=.055*(1.-.72*s);
        float a=2.35-(11.6+1.1*sin(.9*clock)+1.3*punch.x)*s;
        vec2 way=vec2(cos(a),1.12*sin(a));
        q=vec2(.62,-.32)+(far+wide*(mod(id,2.)*2.-1.)*(rnd<.7?1.:hot))*way;
        q=mix(vec2(.46,.12)+.06*(vec2(hot,rnd)-.5),q,smoothstep(0.,.05,s));
        along=.8+.6*s;
      }else if(idx<9728){
        q=vec2(mix(-.96,.42,rnd),0.);
        q.y=-.43+.035*sin(3.1*q.x+.6)+.035*(hot-.5);
        bright=.5;
      }else if(idx<10240){
        // The turret of the eye, and in it the pupil that looks for the fly.
        float a=id*2.39996;
        vec2 look=normalize(fly-vec2(-.53,.29)+1e-4);
        q=vec2(-.53,.29)+(rnd<.6?.105*vec2(cos(a),sin(a)):.048*look+.038*sqrt(hot)*vec2(cos(a),sin(a)));
        bright=1.;
      }else if(idx<10752){
        q=mix(mouth,fly,rnd)+vec2(0.,-.05*sin(pi*rnd)*tongue)+.012*(hot-.5);
        if(rnd>.9)q=fly+.045*vec2(cos(id),sin(id))*hot;
        bright=step(.02,tongue)*1.1;
      }else{
        // A grain of light on two wings, with a little dust behind it.
        float part=mod(id,8.),a=id*2.39996;
        q=fly+.03*sqrt(hot)*vec2(cos(a),sin(a));
        if(part<3.){
          float side=part<1.5?-1.:1.,flap=.35+.65*abs(sin(17.*clock));
          vec2 wing=vec2(.045+.045*cos(a),.03*sin(a));
          q=fly+vec2(side*wing.x*flap,.02+wing.y+.045*(1.-flap));
        }else if(part<4.)q=flight(max(0.,t-.5*rnd),second);
        bright=1.3*smoothstep(0.,.3,t)*(1.-smoothstep(2.72,2.8,t))*(part>=3.&&part<4.?.6*(1.-rnd):1.);
      }
      vec2 v=q*.92+vec2(.08,-.03);
      // It condenses from the ring of light round the pupil.
      float lag=.4*rnd,here=idx<10240?smoothstep(lag,lag+.6,sat(age/2.)):1.,spot=id*2.39996;
      v=mix(1.17*vec2(cos(spot),sin(spot)),v,here);
      vec2 xy=(v*mix(.2,.43,seeing())*.85+gazeAt())/gazeScale();
      // From the plane of the picture back into the room.
      float depth=3.;
      p=(inverse(viewMatrix)*vec4(xy*depth/projectionMatrix[1][1],-depth,1.)).xyz;
      // Bands across its back in the two colours of the iris. They move on
      // with every meal.
      float band=.5+.5*sin(15.*along+3.*q.y-.5*clock+2.4*(second+step(0.,meal)));
      vec3 skin=mix(dye[0],dye[2],smoothstep(.3,.7,band));
      skin/=max(.25,max(skin.r,max(skin.g,skin.b)));
      float wave=bell(5.*(along-1.5*since));
      vec3 rainbow=.5+.5*cos(tau*(along*1.4-since+vec3(0.,.67,.33)));
      paint=mix(skin*1.25,rainbow*rainbow*2.2+.25,wave);
      paint=mix(paint,vec3(1.),.08+.4*step(.95,hot));
      if(idx>=9216)paint=mix(vec3(1.,.97,.9),dye[1],idx<9728?.7:0.);
      if(idx>=10240&&idx<10752)paint=vec3(1.,.42,.55)*1.2;
      // In the end it takes the colour of the dark. Its eye goes last.
      float fade=smoothstep(8.8,10.4,age+.9*(along-.5));
      if(idx>=9728&&idx<10240)fade=smoothstep(10.4,11.2,age);
      alpha=bright*omen.x*(.35+.65*here)*(1.-fade)*(1.+.6*wave);
    }
  `,
    {
      points: true,
      order: 9,
      code:
        dreamGLSL +
        gaze +
        `
    vec2 flight(float t,float second){
      vec2 from=mix(vec2(-.92,.98),vec2(-.35,1.12),second),to=mix(vec2(-1.2,.5),vec2(-1.16,-.12),second);
      float calm=1.-.8*smoothstep(1.5,2.3,t);
      return mix(from,to,smoothstep(0.,1.7,t))+calm*vec2(.11*sin(5.3*t),.13*sin(3.7*t+1.+2.*second));
    }
  `,
    }
  );
}

// Points for the two pieces that are one flat pane of glass. xy is the same
// coordinate the backdrop shader draws with, and a size of 1 is half its height.
const pane = /* glsl */ `
  uniform float passage;
  vec3 onPane(vec2 xy){
    return cameraPosition+transpose(mat3(viewMatrix))*vec3(xy*3./projectionMatrix[1][1],-3.);
  }
  float grainOnPane(float r){return 3.*r/projectionMatrix[1][1];}
`;

// The hexagons around the middle of the disk. Each is a rotation-free walk
// z -> (az+b)/(conj(b)z+conj(a)), found by stepping from tile to tile.
function hexagons(reach) {
  const found = [[1, 0, 0, 0]],
    seen = new Set(['0,0']);
  for (const [a, b, c, d] of found)
    for (let k = 0; k < 6; k++) {
      const x = Math.cos((k * Math.PI) / 3),
        y = Math.sin((k * Math.PI) / 3),
        r = Math.SQRT2;
      const m = [a * r + c * x + d * y, b * r + d * x - c * y, a * x - b * y + c * r, a * y + b * x + d * r];
      const n = m[0] ** 2 + m[1] ** 2;
      const at = [(m[2] * m[0] - m[3] * m[1]) / n, (m[2] * m[1] + m[3] * m[0]) / n];
      const key = at.map((v) => Math.round(v * 500)).join();
      if (Math.hypot(...at) > reach || seen.has(key)) continue;
      seen.add(key);
      found.push(m);
    }
  return found;
}

// At a peak the flowers of the mosaic let go of their petals, and every petal
// is a swift. They fly the straight lines of this curved world from one flower
// to the next, pass each other on the right, and fold back into petals.
function swifts(w) {
  const tiles = hexagons(0.95),
    birds = 6 * tiles.length,
    stones = 600;
  // Every bird is laid from the same few points of one learned figure.
  const flock = new Float32Array(2 * stones);
  for (let i = 0; i < stones; i++) w.models.nets.swift.between(i * 5, i * 5, 0, flock, 2 * i);
  const texture = new T.DataTexture(flock, stones, 1, T.RGFormat, T.FloatType);
  texture.needsUpdate = true;
  w.uniforms.flock = { value: texture };
  w.uniforms.hexagon = { value: tiles.map((m) => new T.Vector4(...m)) };
  w.dispose = () => texture.dispose();
  omens(w, { rest: 34, first: 12, rise: 1.4, hold: 8.2, fall: 1.8 });
  scatter(
    w,
    birds * stones,
    /* glsl */ `
    size=0.;alpha=0.;p=vec3(0.,0.,99.);
    // Asleep it must cost nothing.
    if(omen.x>0.){
      int stone=int(mod(id,${stones}.)),bird=int(id)/${stones};
      float heading=float(bird%6)*pi/3.,t=omen.y;
      float air=smoothstep(.5,2.,t)*(1.-smoothstep(9.,10.6,t));
      // They glide between the flowers and hurry through the hearts, where six
      // of them meet.
      float way=fract(.1975+3.*smoothstep(1.,10.4,t));
      way+=.05*sin(tau*way)+.045*sin(2.*tau*way);
      // There they keep to the right and draw in their wings, so that the six
      // turn around the heart as a wheel.
      float open_=smoothstep(.02,.27,min(way,1.-way));
      float lane=-mix(.142,.05,open_)*air;
      // Its middle, and one step ahead of it, tell where it flies.
      vec2 mid=onGlass(walk(vec2(0.,lane),way),heading,hexagon[bird/6]);
      float far=1./sqrt(1.+dot(mid,mid)*.84);
      // The small ones near the edge are made of fewer stones.
      if(abs(mid.x)<2.05 && abs(mid.y)<1.2 && float(stone)<${stones}.*far*far*1.1){
        vec2 q=texelFetch(flock,ivec2(stone,0),0).xy;
        float a=tau*fract(float(stone)*.61803),r=sqrt(fract(float(stone)*.75488));
        vec2 petal=r*vec2(.152*cos(a),.082*sin(a));
        // A longer wing and a shorter fork than in the drawing.
        float tail=smoothstep(-.1,-.35,q.y);
        q*=vec2(mix(1.2,.66,tail),1.-.33*tail);
        // All wings beat together and the stroke travels out over the flock.
        float beat=sin(8.5*t-3.2*length(mid))*air;
        q.x*=.86+.24*beat;
        q.y-=.16*beat*abs(q.x);
        vec2 body=mix(petal,.158*mix(.62,1.,open_)*vec2(q.y,-q.x)+vec2(0.,lane),air);
        vec2 xy=onGlass(walk(body,way),heading,hexagon[bird/6]);
        vec2 ahead=onGlass(walk(vec2(.05,lane),way),heading,hexagon[bird/6])-mid;
        float tilt=atan(ahead.y,ahead.x);
        p=onPane(xy);
        size=grainOnPane(.0098*mix(.76,1.,max(open_,1.-air))*far*far*(.75+.45*fract(float(stone)*.569)));
        vec3 day=mix(dye[2],vec3(1.,.95,.86),.35),night=mix(dye[0],vec3(1.),.25);
        paint=mix(day,night,smoothstep(-.35,.35,cos(tilt+.3*sin(.2*t)+.4*salt)));
        // Dark tips and a pale breast give the bird its shape.
        paint*=mix(1.,1.18-.62*smoothstep(.35,.95,abs(q.x))-.3*smoothstep(-.3,-.9,q.y),air);
        paint*=.62+.5*fract(float(stone)*.7548)+.5*max(0.,beat)+.6*glintHit.w;
        alpha=omen.x*smoothstep(0.,.6,t)*smoothstep(1.2,1.08,abs(mid.y));
      }
    }
  `,
    {
      points: true,
      glow: false,
      order: 8,
      // Small square stones with a lit edge.
      fragment: /* glsl */ `
      float d=max(abs(st.x),abs(st.y));
      gl_FragColor=vec4(paint*(1.12-.34*smoothstep(.3,.9,d)-.14*st.y),alpha*(1.-smoothstep(.86,1.,d)));
    `,
      code: /* glsl */ `
      ${pane}
      uniform vec4 omen,hexagon[${tiles.length}];
      uniform highp sampler2D flock;
      vec2 times(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
      vec2 over(vec2 a,vec2 b){return times(a,vec2(b.x,-b.y))/dot(b,b);}
      // Along the x axis from one hexagon (0) to the next (1).
      vec2 walk(vec2 z,float u){
        float d=tanh(.881373587*u);
        return over(z+vec2(d,0.),vec2(1.+d*z.x,d*z.y));
      }
      // Out through its tile, then backwards through every step of sky().
      vec2 onGlass(vec2 z,float heading,vec4 m){
        z=turn(heading)*z;
        z=over(times(m.xy,z)+m.zw,times(vec2(m.z,-m.w),z)+vec2(m.x,-m.y));
        float t=swift*.146;
        vec4 glass=fieldAt(neuralA,field1,16,.9*vec2(sin(.73*t),cos(.53*t))+salt);
        float stepX=tanh(.881373587*(passage-.5));
        float stepY=.145*sin(.71*t+.131*glass.x)+.063*movement.y;
        z=over(z-vec2(stepX,0.),vec2(1.-stepX*z.x,-stepX*z.y));
        z=over(z-vec2(0.,stepY),vec2(1.-stepY*z.y,stepY*z.x));
        z/=sqrt(max(.0001,1.-dot(z,z)));
        z/=.914+.087*lens.z+.101*sin(.71*t)+.027*wash.z;
        return turn(-.21*t-.136*lens.w)*z-.083*lens.xy;
      }
    `,
    }
  );
  return w;
}

// A {6,4} tiling. Project the whole viewport strictly inside the Poincare
// disk. A hyperbolic translation by one tile is a symmetry of the pattern.
// Travel through the mosaic with no rim, inversion or halo at the horizon.
export function mosaic(models, seed) {
  const w = optics(
    models,
    seed,
    'mosaic',
    [
      [0x1febc1, 0x123da8, 0xfbb838],
      [0xf3359b, 0x4e20bb, 0xffad49],
      [0x3ddaff, 0x1238af, 0x8cff7f],
      [0xff6850, 0x741b9f, 0x4cffe8],
    ],
    `
    uniform float passage;
    uniform vec4 omen;
    vec2 tile(vec2 p){
      const vec2 center=vec2(1.41421356,0.);
      for(int i=0;i<12;i++){
        p=abs(p);
        if(p.y>.57735027*p.x)p=abs(mat2(.5,-.8660254,.8660254,.5)*p);
        vec2 d=p-center;
        float dd=dot(d,d);
        if(dd>=.999999)break;
        p=center+d/max(dd,.00001);
      }
      return p;
    }
    vec3 sky(vec3 ray,vec2 xy){
      float t=swift*.146;
      vec4 glass=first(.9*vec2(sin(.73*t),cos(.53*t))+salt);
      vec2 p=turn(.21*t+.136*lens.w)*(xy+.083*lens.xy);
      p*=.914+.087*lens.z+.101*sin(.71*t)+.027*wash.z;
      p*=inversesqrt(1.+dot(p,p));
      // The perpendicular bisector is the circle with center sqrt(2)
      // and radius 1. The adjacent center is 1/sqrt(2) units away.
      float stepX=tanh(.881373587*(passage-.5));
      float stepY=.145*sin(.71*t+.131*glass.x)+.063*movement.y;
      vec2 v=vec2(1.+p.y*stepY,-stepY*p.x);
      p=mat2(v.x,-v.y,v.y,v.x)*(p+vec2(0.,stepY))/dot(v,v);
      v=vec2(1.+p.x*stepX,stepX*p.y);
      vec2 q=mat2(v.x,-v.y,v.y,v.x)*(p+vec2(stepX,0.))/dot(v,v);
      vec2 h=tile(q);
      float r=length(h), angle=atan(h.y,h.x);
      vec4 caustic=second(5.*h+.28*t+salt);
      vec4 wing=third(8.*h-.47*t);
      // The tile mirrors and disk boundary stay put. Fold an inlay
      // inside each tile, so repeated motifs respond in succession.
      vec3 inlay=chordAt(length(p),atan(p.y,p.x)/tau);
      // The enamel flexes on its vine. Reverse the deflection across
      // the disk and leave the mirrored edges of the glass untouched.
      float hinge=.033*strain().x*sin(4.6*p.x+3.7*p.y+.47*t);
      float scallop=cos(6.*angle+.49*inlay.y+8.*hinge);
      float ridge=length(h-vec2(1.41421356,0.))-1.;
      float petal=length((h-vec2(.236+.046*glass.w+.016*inlay.x+hinge,0.))*vec2(.73,1.36));
      float gem=length(h-vec2(.421,.211))-.021*inlay.z;
      // Carry the highlight across the field. Locking every tile to
      // its mirrored radius makes the whole disk change value at once.
      float coast=r+.21*length(p)+.083*sin(5.*p.y+1.9*p.x);
      float flare=bell(9.*sin(pi*(coast+.11-2.6*t*.88)/.88)/pi);
      float enamel=bell(7.1*(.69-petal*3.+.16*glass.w))*(1.-.79*smoothstep(.26,.46,gem));
      float raylet=abs(h.x*.5-h.y*.866);
      float cut=trace(10.3*petal+.13*sin(12.41*angle+t)+.21*caustic.y,.103);
      float vine=line(petal-.11-.02*wing.y-.014*wash.y,.006);
      float center=line(r-.126-.041*scallop-.019*mass.x,.006);
      float stars=line(gem-.086,.006)+line(gem-.061,.002);
      float lattice=line(ridge,.009)+.37*line(ridge-.026,.003);
      vec3 ink=spectrumInk(.48*scallop+.02*reverb.x+.19*wing.x+.94*r-.26*t);
      vec3 turquoise=mix(dye[0],dye[1],sat(.36+.37*caustic.z+.5*scallop));
      float light=bell(18.*(petal-.07))+.51*bell(21.*(r-.28));
      vec3 color=turquoise*(.044+.092*cut+.49*light)*(.41+.48*flare);
      color+=ink*(.36*cut+1.21*center+.61*vine+stars)*(.69+.55*lightLevel.w);
      color+=wheel(.44+.32*wing.z+.064*length(p)-.31*t+.127*wash.x)*enamel*(.32+.58*lightLevel.y);
      color+=dye[2]*(.37*lattice+.68*vine+.43*stars+.32*center+.13*line(raylet,.003));
      color*=.61+.34*bell(1.68*length(p));
      color+=dye[0]*(.29+.75*glintHit.z)*line(h.y-.02,.003)*bell(7.*(r-.278));
      color+=mix(ink,dye[2],.73)*bell(12.*r)*(1.+1.18*lightLevel.x);
      color+=dye[2]*flare*.153*smoothstep(.54,.93,cut)*(.23+lightBand(6));
      vec3 midnight=vec3(.003,.003,.024)+dye[1]*.021;
      // The pattern steps back while its birds are in the air.
      color*=1.-.62*omen.x;
      return midnight+color+grain(xy);
    }
  `
  );
  return swifts(w);
}

// The eye of the dive is a spiral, and so is the tail of a seahorse. At a peak
// sparks from the filaments gather into a long procession of them, each one a
// size smaller, winding out of the eye at exactly the speed of the dive.
function procession(w) {
  figures(w, ['seahorse']);
  const march = (w.uniforms.march = { value: 0 });
  w.updates.push(() => {
    march.value = 0.233 * w.time + 0.064 * w.movement.travel;
  });
  omens(w, { rest: 32, first: 12, rise: 2.2, hold: 7.4, fall: 2.6 });
  scatter(
    w,
    16000,
    /* glsl */ `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      const float smaller=.315,quarter=.94;
      // The nearest ones are the largest and get the most sparks.
      float place=13.*pow(u,1.7),copy=floor(place),t=omen.y;
      vec3 dice=fract((id+1.)*vec3(.61803,.75488,.56984));
      // As the first one swims past the viewer, all move up one place.
      float passed=cycle.z*march/smaller;
      float near=exp(1.05-smaller*(copy+1.-fract(passed)));
      float angle=cycle.w*march+quarter*(copy+floor(passed));
      vec2 q=dream(0,latent(0,id,2.6*clock));
      // The tail curls and uncurls, the back sways.
      float low=smoothstep(.1,-.9,q.y);
      q.x+=(.05*sin(1.9*clock+2.4*q.y+copy)+.04*punch.x)*low;
      q.y+=.03*sin(2.3*clock+copy*1.7);
      float lag=.1*copy/13.+.42*dice.y;
      float here=smoothstep(lag,lag+.48,t/2.6)*smoothstep(0.,.75,omen.x+.4*dice.z*step(4.,t));
      // They stay upright and turn round where the spiral turns back.
      float way=sin(angle)*sign(cycle.w+.001),side=clamp(2.6*way,-1.,1.);
      q.x*=mix(sign(side),side,.5);
      vec2 v=vec2(near,0.)+turn(-angle)*(turn(.3*cos(angle)+.1*sin(clock+copy))*q*near*.45);
      // Loose sparks run round the eye before they find their place.
      vec2 loose=near*(1.+.5*(dice.x-.5))*vec2(cos(5.*(1.-here)),sin(5.*(1.-here)))+.28*near*(dice.yz-.5);
      v=mix(loose,v,here);
      p=onPane(turn(angle)*v+eye());
      float pulse=pow(max(0.,.5+.5*cos(tau*(q.y*.55-.42*t+.16*copy))),5.);
      float hot=step(.86,dice.z);
      // One dye to an animal, or it falls apart where the two meet.
      vec3 body=mix(dye[2],dye[0],clamp(.5+.9*sin(2.4*(copy+floor(passed)))+.22*q.y,0.,1.));
      body/=max(.2,max(body.r,max(body.g,body.b)));
      body=mix(body,vec3(1.,.95,.86),.12+.45*pulse);
      paint=body*body*(.95+.4*pulse+1.4*hot*(.3+glintHit.w))*mix(.55,1.,smoothstep(.2,.9,near));
      size=grainOnPane((.0052+.0062*near)*(.7+.6*dice.x+.4*pulse+.5*hot));
      alpha=omen.x*mix(.4,1.,here)*smoothstep(2.85,2.2,near)*smoothstep(.035,.13,near);
    }
  `,
    {
      points: true,
      order: 8,
      code: /* glsl */ `
      ${pane}
      ${dreamGLSL}
      uniform float march;
      uniform vec4 cycle;
      // Where the dive is headed, as in sky().
      vec2 eye(){
        float t=.127*swift;
        float drift=fieldAt(neuralA,field1,16,vec2(t*.49+.19,1.83+salt)).x;
        return -.173*lens.xy-.11*vec2(sin(t+.43*drift),cos(.83*t));
      }
    `,
    }
  );
  return w;
}

// A continuous dive into a Julia set. Keep following the same branches
// when the orbit advances, including the colors of the orbit traps.
export function julia(models, seed) {
  const w = optics(
    models,
    seed,
    'julia',
    [
      [0xff6c33, 0x470698, 0x18ffbf],
      [0x0bd5ff, 0x6912c7, 0xffc34b],
      [0x0affe1, 0x1c0e8e, 0xff3b85],
      [0xfc398d, 0x5f00ba, 0xffc97c],
    ],
    `
    uniform float passage;
    uniform vec4 cycle,omen;
    uniform int turns;
    vec2 mulC(vec2 a,vec2 b){return mat2(a.x,a.y,-a.y,a.x)*b;}
    // Spread a hue change over the orbit without changing its geometry.
    vec3 pigment(float hue){
      vec3 ink=spectrumInk(hue);
      return ink*(.68/(.345+dot(ink,vec3(.2126,.7152,.0722))));
    }
    // Same transported tangent as dive() in infinity.js. Each successive
    // chart has the same precision, even after thousands of magnifications.
    vec2 dive(vec2 p,float phase){
      vec2 d=p, speed=-mulC(cycle.zw,p), v=speed;
      for(int j=0;j<turns;j++){
        v=mulC(cycle.xy+2.*d,v);
        d=mulC(cycle.xy+d,d);
      }
      return mix(d,p,smoothstep(0.,1.,phase))+
        phase*(1.-phase)*mix(v,-speed,phase);
    }
    vec3 sky(vec3 ray,vec2 xy){
      float t=.127*swift;
      vec4 liquid=first(vec2(t*.49+.19,1.83+salt));
      vec4 spin=second(vec2(.31*t+salt,.62));
      vec4 knot=third(vec2(.21*t-.56,salt));
      float phase=passage;
      vec2 a=.5*cycle.xy;
      vec2 p=turn(.213*t+.24*movement.x+.11*spin.x+salt)*
        (xy+.173*lens.xy+.11*vec2(sin(t+.43*liquid.x),cos(.83*t)));
      p*=.038*exp(-.123*lens.z-.061*wash.z);
      vec2 z=dive(p,phase);
      float scale=max(.0000001,length(dFdx(z)));
      // Play the three orbit traps independently. Leave the Julia
      // orbit, derivative and unbounded zoom chart continuous.
      float distanceToEye=length(xy),seat=atan(xy.y,xy.x)/tau;
      vec3 shift=vec3(partAt(0.,.7*distanceToEye,seat),
        partAt(1.,abs(distanceToEye-.36),seat),partAt(2.,.7*distanceToEye,seat));
      shift+=.48*strain()*vec3(sin(xy.x*4.+t),cos(4.*xy.y-.3*t),sin(3.*length(xy)-t));
      float n=-float(turns)*phase, m=0., deriv=1., trap=2., axis=2., petals=2.;
      // Count depth relative to the current chart. Fade each trap into
      // the orbit at the same depth, including the first and last samples.
      for(int j=0;j<59;j++){
        vec2 q=a+z;
        m=dot(q,q);
        if(m>64.)break;
        float window=.43*(1.-smoothstep(.0,5.,n)+smoothstep(40.,52.,n));
        trap=min(trap,abs(m-.41-.041*knot.x+.024*shift.x)+window);
        axis=min(axis,abs(q.y+.072*spin.x-.025*shift.y)+window);
        petals=min(petals,abs(length(q-vec2(.21,-.34))-.43+.025*shift.z)+window);
        deriv=min(1.e22,deriv*max(.00001,4.*m));
        z=mulC(cycle.xy+z,z);
        n++;
      }
      float fine=n+1.-log2(max(1.,.5*log(max(m,1.))));
      float inside=smoothstep(36.,51.,fine);
      float depth=min(fine,51.);
      float dist=.5*sqrt(max(.0,m)/max(1.e-13,deriv))*log(max(m,1.));
      float edge=exp(-.46*dist/scale)*(1.-inside);
      float filament=exp(-trap/(.016+.007*lightLevel.z));
      float curl=exp(-axis/.016);
      float bead=exp(-22.*petals);
      float bands=log2(max(1.,depth));
      // Trace the fire along the contours in two spirals. Neighbouring
      // points of equal escape depth do not all peak together.
      float curlPhase=smoothstep(.0,.019,length(p))*sin(2.*atan(p.y,p.x)+.74*bands-.61*t);
      float fire=bell(3.1*sin(.447*depth-.83*swift+.21*inflect.x+1.26*curlPhase));
      float index=.48*bands+.84*petals+.14*liquid.y+.16*spin.w+
        .71*trap+.13*wash.y-.39*t;
      vec3 ink=pigment(index);
      float water=.5+.5*cos(1.97*depth-3.6*t+.46*knot.z-.67*curlPhase);
      float waves=.112+.245*water+.216*fire+.19*lightLevel.x*fire;
      vec3 base=mix(ink*waves,dye[1]*(.06+.19*curl)+.09*ink,inside);
      base+=mix(dye[1],dye[2],filament)*(.17*curl+.45*filament)*(.39+.75*edge+.64*lightLevel.y);
      base+=pigment(index+.227)*bead*(.21+.28*lightLevel.x+.18*fire);
      base+=dye[0]*edge*(.28+.36*fire*lightLevel.w);
      base+=dye[2]*edge*bead*(.23+.69*glintHit.z);
      // It darkens like deep water while the procession passes.
      base*=1.-.66*omen.x*smoothstep(-.4,.6,1.7-distanceToEye);
      return base+.012*dye[1]+grain(xy);
    }
  `
  );
  return procession(w);
}
