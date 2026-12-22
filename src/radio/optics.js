import { studio, backdrop, scatter } from './stage.js';
import { orbit, spiral } from './infinity.js';
import { dreamGLSL, figures, omens } from './dream.js';
import { onGlass } from './subject.js';

// Full-frame optical pieces. Each domain has its own set of animated
// vector fields, with detailed features evaluated at display resolution.
function optics(models, seed, name, palettes, glass) {
  const w = studio(models, seed, name, { bloom: 0.106, exposure: 0.864 });
  w.palette(...palettes);
  if (name === 'julia') {
    const position = (w.uniforms.passage = { value: 0 });
    const { salt } = w.uniforms;
    w.updates.push(() => {
      const path = 0.233 * w.time + 0.064 * w.movement.travel + salt.value;
      position.value =
        MIDWINTER_QA && Number.isFinite(window.testPassage) ? window.testPassage : path - Math.floor(path);
    });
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
  // The pupil.
  w.hero = () => {
    const { lens, wash, mass, movement } = w.uniforms,
      { x, y, z } = lens.value,
      t = 0.32 * w.time;
    const scale = 0.89 + 0.108 * z + 0.09 * Math.cos(0.66 * t);
    const pupil = 0.181 + 0.036 * Math.sin(1.67 * t) + 0.033 * wash.value[2] + 0.082 * mass.value[0];
    return onGlass(
      w,
      (0.16 * x + 0.071 * Math.cos(0.89 * t)) / scale,
      (0.16 * y + 0.071 * Math.sin(0.59 * t)) / scale,
      pupil / scale,
      -0.34 * t - 0.36 * movement.value.w
    );
  };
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
