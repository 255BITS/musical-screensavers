import { studio, backdrop } from './stage.js';
import { orbit, spiral } from './infinity.js';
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
      return pool/(1.+.33*dot(xy,xy))+grain(xy);
    }
  `
  );
}

// A circular pupil with independent sphincter, radial fibers, ring muscle,
// and an outer halo of little eyespots. The eyelid never covers the room.
export function iris(models, seed) {
  return optics(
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
    vec3 sky(vec3 ray,vec2 xy){
      float t=swift*.32;
      vec2 p=xy*(.89+.108*lens.z+.09*cos(.66*t));
      p-=.16*lens.xy+.071*vec2(cos(t*.89),sin(t*.59));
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
      // Wind the fibres against the outer feathers. The gaze stays fixed.
      float angle=a+spin+.076*arc.y+.034*petal.w+.22*r+.046*strain().y*sin(4.1*r+.68*t);
      float ridges=cos(count*angle+.26*sin(3.*a+t));
      float outer=.728+.078*ridges+.029*petal.y+.053*wash.w;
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
      c+=vec3(.26,.62,.92)*.36*bell(61.*(r-pupil*.85))*bell(5.8*(a-2.32));
      return vec3(.002,.001,.011)+c/(.96+.21*r*r)+grain(xy);
    }
  `
  );
}
// A {6,4} tiling. Project the whole viewport strictly inside the Poincare
// disk. A hyperbolic translation by one tile is a symmetry of the pattern.
// Travel through the mosaic with no rim, inversion or halo at the horizon.
export function mosaic(models, seed) {
  return optics(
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
      return midnight+color+grain(xy);
    }
  `
  );
}

// A continuous dive into a Julia set. Keep following the same branches
// when the orbit advances, including the colors of the orbit traps.
export function julia(models, seed) {
  return optics(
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
    uniform vec4 cycle;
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
      return base+.012*dye[1]+grain(xy);
    }
  `
  );
}
