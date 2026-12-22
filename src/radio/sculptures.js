import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { attachHistory, history } from './history.js';
import { circulation, waxDrop } from './wax.js';
import { shader } from '../world.js';
import { studio, stageGLSL, sheet, scatter, backdrop, additive } from './stage.js';
import { dreamGLSL, figures, omens } from './dream.js';
import { troupe } from './wax.js';

// Set pieces face the viewer wherever the camera has wandered to.
const facing = /* glsl */ `
  vec3 facing(vec2 q,float near){
    vec3 across=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
    vec3 upward=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    vec3 back=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
    return across*q.x+upward*q.y+back*near;
  }
`;

// An isosurface keeps the necks continuous as the wax joins and parts.
// Only the compact field runs on the CPU. The shader samples all three
// neural fields at the moving surface to make folds of iridescent color.
export function lava(models, seed) {
  const w = studio(models, seed, 'lava', { bloom: 0.117, exposure: 0.87 });
  w.palette(
    [0xff2774, 0x7331f7, 0xffad5a],
    [0x1debc2, 0x3249d8, 0xff4caa],
    [0xfc5b0d, 0xb5006f, 0x37efff],
    [0x85ff41, 0x1178be, 0xbc4cff]
  );
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 p=turn(lens.w*.32)*xy;
      float u=.52+.46*sin(p.x*2.41+swift*.29);
      vec3 color=mix(dye[1],dye[0],u);
      return color*.047*bell(1.06*length(p))+.02*dye[2]*bell((p.y+.69)*4.)
        +dye[1]*.031*bell(p.x-.64)+vec3(.003,.002,.012);
    }
  `
  );
  const vert = `
    varying vec3 localPosition,worldNormal;
    void main(){
      localPosition=position;
      worldNormal=normalize(normal);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }
  `;
  const frag =
    stageGLSL +
    `
    varying vec3 localPosition,worldNormal;
    void main(){
      vec3 n=normalize(worldNormal),p=localPosition;
      vec3 v=normalize(cameraPosition-p);
      vec2 uv=turn(.24*p.z+.16*wash.y)*p.xy;
      float t=.18*swift;
      vec4 wax=fieldAt(neuralA,field1,16,5.6*uv+t+salt);
      vec4 film=fieldAt(neuralB,field2,8,turn(t*.26)*n.xy*1.4+3.*uv-.74*t);
      vec4 heat=fieldAt(neuralA,field3,8,uv*8.1+.52*t+.26*n.xz);
      vec3 lamp=normalize(vec3(-.81,.67,.23));
      float side=dot(lamp,n);
      float viewAngle=sat(dot(v,n));
      float edge=pow(1.-viewAngle,2.91);
      float fold=1.21*n.y+.49*n.x+.38*film.y+.27*heat.z+.58*wax.x+.21*wash.x;
      float a=.48+.46*cos(3.7*fold+3.2*p.y-.73*t+.49*inflect.y);
      float swirl=.5+.5*cos(11.8*fold+8.94*uv.y+.9*sin(6.2*n.x)+2.3*t);
      float layer=bell((swirl-.73)*6.4);
      vec3 interior=ramp(a+.09*swirl-.21*heat.y);
      vec3 rim=mix(dye[2],dye[1],sat(.59+.49*wax.z+.32*n.x));
      vec3 color=interior*(.234+.331*side+.38*swirl+.19*film.z)*(.51+.43*viewAngle);
      float flame=bell(2.14*(fold+.21*sin(1.74*t+.27*heat.z)));
      color+=rim*(.047+.14*layer+.387*edge+.364*flame*(.27+lightLevel.y));
      color+=dye[0]*(.15+.37*lightLevel.x)*bell((viewAngle-.61-.17*heat.x)*6.62);
      vec3 ray=reflect(-v,n);
      float stripe=bell(6.4*(ray.y-.71))*bell(1.62*(ray.x+.23));
      float point=pow(sat(dot(ray,normalize(vec3(.36,.41,.84)))),162.);
      color+=vec3(.87,.96,1.)*(.51*stripe+1.49*point+edge*(.24+.38*lightLevel.z));
      color+=dye[2]*.293*layer*flame*lightLevel.w;
      gl_FragColor=vec4(color,1.);
    }
  `;
  const wax = new MarchingCubes(48, shader(w.uniforms, vert, frag), false, false, 32000);
  wax.frustumCulled = false;
  w.scene.add(wax);
  const course = circulation(w.design);
  const point = new Float32Array(4);
  const drops = Array.from({ length: 21 }, (_, i) => w.sample(i % 3));
  // At a peak the wax pulls itself together and dances a few bars.
  const omen = omens(w, { rest: 32, first: 15, rise: 2.2, hold: 8.5, fall: 2.6 });
  const dance = troupe(w.models.nets);
  w.simulations.push((dt) => dance.step(dt, omen.value, w.meter.response.punch));
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      { punch, reverb } = w.movement.response;
    wax.reset();
    const angle = 0.48 * Math.sin(t * 0.188) + 0.36 * v[4];
    const awake = omen.value.x > 0;
    for (let i = 0; i < drops.length; i++) {
      const a = drops[i];
      const [x, y, z] = waxDrop(course, t, a, i, v, w.movement.response, point, w.stroke);
      const size = i % 4 === 0 ? 0.35 : 0.91 + 0.24 * a[6] + 0.17 * reverb[2];
      const note = w.meter.lightBands[i % 12];
      // Neighbouring groups trade mass as a note lands.
      const trade = (i & 4 ? -1 : 1) * (punch[i % 4] - 0.42);
      const fuel = Math.max(0.17, size * (0.9 + 0.29 * note + 0.21 * trade + point[3]));
      if (awake) dance.join(wax, i, x, y, z, fuel, angle);
      else wax.addBall(x, y, z, fuel, 53);
    }
    wax.update();
    // Frame the full orbit. Fit changes with the camera, never with a note
    // or the current mesh bounds, so merging drops cannot jerk the lens.
    const r = 2.537 + 0.067 * v[6] + 0.045 * Math.cos(0.136 * t);
    w.view(
      [r * Math.sin(angle), 0.197 * v[5], r * Math.cos(angle)],
      [0.085 * v[8], 0.032 * v[7], 0],
      44.1,
      1.27
    );
  });
  scatter(
    w,
    302,
    `
    float y=fract(u+(.082+.029*sin(id+salt))*swift+.046*A.w);
    p=vec3(.29*A.x+2.46*B.x+.077*C.x,y*2.36-1.18,.71*D.z+.44*E.w-.14);
    size=.0027+.017*sq(F.w)+.006*lightBand(idx);
    paint=ramp(.43+.47*E.w);
    alpha=falloff(y)*(.43+.36*lightLevel.z);
  `,
    {
      fragment: `
    float r=length(st);
    gl_FragColor=vec4(paint,alpha*(.73*exp(-121.*(r-.67)*(r-.67))+.36*exp(-3.61*r*r)));
  `,
    }
  );
  return w;
}
// A periodic frame built from the torus normal closes exactly after two
// laps. The stripes, metal collars and orbiting lights all ride this frame.
const braid = `
  vec3 center,radial,along,crosswise;
  vec4 weave,orbit,gem;
  float gauge;
  void knot(float a){
    float t=.21*swift;
    vec2 phase=vec2(cos(2.*a),sin(2.*a));
    vec2 turn3=vec2(cos(3.*a+t),sin(3.*a+t));
    weave=fieldAt(neuralA,field1,16,vec2(cos(a),sin(a))*3.4+t+salt);
    orbit=fieldAt(neuralB,field2,8,turn3*2.15-.36*t);
    gem=fieldAt(neuralA,field3,8,phase*2.87+.61*t);
    vec3 outward=vec3(phase,0.), tangent=vec3(-phase.y,phase.x,0.);
    // The two sides of a closing loop must receive the same stroke.
    vec3 draw=chordAt(.5-.5*cos(a),a/tau);
    float sweep=.814+.118*draw.x+.14*movement.y+.123*wash.y+.043*weave.x;
    float radius=1.76+sweep*turn3.x+.147*movement.z+.086*orbit.y;
    float bank=.98+.19*draw.y+.27*movement.w+.12*reverb.z;
    center=outward*radius+vec3(0.,0.,bank*turn3.y+.074*gem.z);
    radial=vec3(phase*turn3.x,turn3.y);
    along=normalize(tangent*radius*2.+vec3(-3.*phase*sweep*turn3.y,3.*turn3.x*bank));
    crosswise=normalize(cross(along,radial));
    radial=cross(crosswise,along);
    float hit=bell(2.08*sin(3.*a-1.92*t+.37*inflect.z));
    gauge=.371+.057*draw.z*cos(3.*a)+.051*weave.y+.022*gem.w+.031*wash.z+.132*hit*punch.x;
  }
  vec3 strand(float b){
    return cos(b)*radial+sin(b)*crosswise;
  }
`;
export function trefoil(models, seed) {
  const w = studio(models, seed, 'trefoil', { bloom: 0.107, exposure: 0.92 });
  w.palette(
    [0x12fde2, 0x250479, 0xff4e77],
    [0xff334e, 0x651fcb, 0xffc457],
    [0x70ffa5, 0x0079be, 0xff3865],
    [0x6583ff, 0x57058a, 0xffbd29]
  );
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 q=turn(.017*swift)*xy;
      float r=length(q);
      float ripple=bell(9.3*sin(5.4*r-.29*swift));
      return mix(dye[1],dye[0],.43+.4*sin(q.y*2.7))*(.114+.067*ripple)*bell(1.31*r)+vec3(.004,.002,.011);
    }
  `
  );
  const extras = 'varying vec3 shell;varying vec2 coat;';
  sheet(
    w,
    1,
    304,
    56,
    `
    float a=tau*st.x,b=tau*st.y;
    knot(a);
    shell=strand(b);
    coat=vec2(weave.z,gem.y);
    p=center+gauge*shell;
    paint=ramp(.53+.29*orbit.x+.39*gem.x+.22*weave.w);
  `,
    {
      code: braid + extras,
      fragmentCode: extras,
      fragment: `
    float a=tau*st.x,b=tau*st.y;
    float stepper=st.y*7.+st.x*23.-.33*swift+.41*coat.x+.24*inflect.y;
    float edge=smoothstep(.84,.96,cos(tau*stepper));
    float lane=bell(5.7*cos(pi*stepper));
    vec3 n=normalize(shell);
    vec3 v=normalize(cameraPosition-at);
    float viewAngle=sat(dot(n,v));
    vec3 ref=reflect(-v,n);
    float f=.52+.47*cos(b+7.*a-.73*swift+.83*coat.y+.93*wash.y);
    float hit=bell(4.1*sin(3.*a-.38*swift+.17*inflect.x));
    float side=.47+.45*dot(n,normalize(vec3(-.71,.43,.43)));
    float bandLight=sin(b*4.+13.*a+.51*swift);
    vec3 enamel=mix(paint,ramp(f),.74);
    vec3 gloss=mix(dye[0],dye[2],sat(.46+.46*ref.x));
    vec3 color=enamel*(.13+.58*side+.083*bandLight+.14*hit)
      +gloss*.72*pow(1.-viewAngle,2.32);
    color*=.61+.26*cos(stepper*tau)+.16*side;
    color+=.42*paint*lane*(.42+.72*lightLevel.y);
    color+=mix(dye[2],vec3(1.,.78,.52),.38)*edge*(.13+.25*hit+.27*lightLevel.z);
    float reflection=bell(12.61*(ref.y-.71))+.48*bell(18.21*(ref.x+.86));
    color+=gloss*.44*reflection+vec3(.68,.84,.94)*bell(12.*(ref.y+.41))*bell(3.2*ref.x);
    color+=dye[0]*hit*(.36+.64*lightLevel.w)*lane;
    gl_FragColor=vec4(color,1.);
  `,
    }
  );
  // Thin oblique inlays and a second spiral of illuminated beads.
  sheet(
    w,
    90,
    40,
    3,
    `
    float a=id*tau/90.+(st.y-.5)*.007;
    knot(a);
    float b=st.x*tau;
    float liftRing=.014+.025*sin(pi*st.y)+mod(id,3.)*.004;
    p=center+strand(b)*(gauge+liftRing);
    float lightLine=.14+.93*sq(sin(tau*st.y+.14*A.x));
    paint=mix(ramp(.82+.17*E.x),vec3(.81,.54,.29),.58)
      *lightLine*(.68+.35*D.y+.34*beat(idx));
  `,
    { code: braid }
  );
  scatter(
    w,
    1800,
    `
    float a=tau*u+swift*.178;
    knot(a);
    float b=a*12.-swift*.91+pi*mod(id,2.);
    p=center+strand(b+E.y*.061)*(gauge+.128+.063*B.y+.064*punch.y);
    float flash=bell(5.4*sin(a*7.+.68*swift));
    size=(.036+.056*flash+.012*A.x)*(1.+.42*lightBand(idx));
    paint=ramp(.56+.38*D.x+.23*flash)+.21;
    alpha=(.51+.38*flash+.29*lightLevel.w)*(1.-.7*omen.x);
  `,
    { code: braid + 'uniform vec4 omen;' }
  );
  luckyCat(w);
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      a = 0.173 * t + 0.72 * v[4];
    const r = 8.26 + 0.91 * v[6] + 0.46 * Math.cos(t * 0.34);
    w.view(
      [r * 0.47 * Math.cos(a), r * 0.43 * Math.sin(a) + 0.57 * v[5], r * 0.89],
      [0.31 * v[7], 0.35 * v[8], 0],
      41,
      1.14
    );
  });
  return w;
}
// What does a cat do with a rope that never ends? The beads slide off it and
// sit down next to the knot as a cat, which bats at it in time.
function luckyCat(w) {
  figures(w, ['luckycat']);
  omens(w, { rest: 33, first: 14, rise: 2.2, hold: 8.5, fall: 2.4 });
  scatter(
    w,
    6400,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float key=fract(id*.61803);
      float lag=.42*fract(id*.7548);
      float here=smoothstep(lag,lag+.56,omen.x);
      vec2 raw=dream(0,latent(0,id,.35*clock)), q=raw;
      // The tail curls to its own slow tune, the paw keeps the beat, and the
      // head follows the paw. Everything else sits still, as cats do.
      float tail=smoothstep(-.42,-.7,q.x)*smoothstep(-.9,.1,q.y);
      q.x+=tail*.15*sin(1.7*clock-2.2*q.y);
      q.y+=tail*.05*cos(1.7*clock);
      float paw=smoothstep(.42,.52,q.x)*smoothstep(-.3,.0,q.y);
      vec2 elbow=vec2(.5,-.1);
      float wave=.3*sin(3.1*clock)-.55*punch.x;
      q=mix(q,elbow+turn(wave)*(q-elbow),paw);
      float head=smoothstep(.02,.16,q.y)*(1.-smoothstep(.4,.47,abs(q.x)));
      float blink=smoothstep(.94,.985,sin(1.1*clock+omen.z));
      bool eye=head>.9&&abs(abs(q.x)-.155)<.1&&abs(q.y-.47)<.075;
      if(eye)q.y=mix(q.y,.46,.86*blink);
      q=mix(q,vec2(0.,.1)+turn(-.1*sin(.8*clock)-.08*punch.x)*(q-vec2(0.,.1)),head);
      vec3 seat=facing(vec2(-3.5,-.9)+1.12*q,.3+.1*sin(id));
      // Home is a place on one of the two strings that wind round the rope.
      float a=tau*fract(id*.38197)+swift*.178;
      knot(a);
      vec3 rope=center+strand(a*12.-swift*.91+pi*mod(id,2.))*(gauge+.17);
      vec3 way=rope+vec3(0.,0.,.9)*sin(pi*here)+.5*sin(pi*here)*vec3(sin(3.*key*tau),cos(5.*key*tau),0.);
      p=mix(way,seat,here);
      size=(.019+.017*key*key)*(1.+1.2*glintHit.w*key);
      paint=ramp(.2+.75*fract(.5*q.y+.25*q.x+.06*swift))*1.1+.16;
      alpha=min(1.,2.*omen.x)*(.66+.34*sin(id+4.*clock));
      if(eye){
        // Half of the lamps go out, or the eyes would be headlights,
        // and a slit down the middle makes them a cat's.
        paint=mix(ramp(.9),vec3(1.,.86,.4),.65)*1.5;
        alpha*=step(key,.55)*max(smoothstep(.014,.03,abs(abs(raw.x)-.155)),blink);
      }
    }
  `,
    { points: true, order: 8, code: braid + facing + dreamGLSL }
  );
}
// The newest point of each pen is live. Read the corresponding delay
// along each tail so that a note physically travels around the drawing.
const pens =
  history +
  `
  vec2 circle(float a){return vec2(cos(a),sin(a));}
  vec3 pen(float a,float voice,float time,float swell) {
    float drift=.38*movement.y+.21*wash.y;
    float key=floor(5.38+1.61*sin(salt));
    float chord=floor(2.44+.77*cos(salt*.75));
    float lag=sat(.294*(swift-time));
    vec3 drag=chordAt(lag,.39*voice+.03)*(.32+.68*sq(1.-lag));
    float spread=.129*drag.y+.091*strain().y*voice*(1.-lag)+(.466+.22*movement.w+.26*reverb.w)*voice;
    vec2 x=circle(chord*a+.11*time+spread+.131*A.z);
    vec2 y=circle(-key*a+.33*time+drift-spread+.08*C.w);
    vec2 l=circle((key+chord)*a+.27*F.y-.39*time);
    float r=1.83+.21*movement.x+.16*wash.z+.28*voice;
    float amp=.74+.36*sin(.36*time+voice)+.19*swell+.14*punch.x*voice;
    vec2 p=x*(r-.17*drag.x)+y*amp+l*(.17+.11*B.w+.136*drag.z);
    float z=1.06*sin((chord+1.)*a+.32*time+.48*voice+.26*D.z);
    vec3 q=vec3(p,z+.38*(swell-.28));
    q.xz=turn(.91*sin(.083*time)+.36*movement.z+.17*E.w)*q.xz;
    q.yz=turn(.64*cos(.061*time)+.37*lens.w)*q.yz;
    return q;
  }
  float level(int k,float t){
    return mix(ago(k,int(t)),ago(k,int(t)+1),fract(t));
  }
`;
export function harmonograph(models, seed) {
  const w = studio(models, seed, 'harmonograph', { bloom: 0.176, exposure: 0.89 });
  attachHistory(w);
  w.palette(
    [0x5efae8, 0x316bf5, 0xff358f],
    [0xf34784, 0xff6529, 0xffeb6a],
    [0xff3caa, 0x752dfa, 0x1effd4],
    [0xff8521, 0x216ddd, 0x33e98c]
  );
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      float d=length(xy);
      return vec3(.001,.002,.009)+(.054*bell(2.13*d)+.015*bell(4.63*(d-.58)))*dye[1];
    }
  `
  );
  sheet(
    w,
    60,
    540,
    1,
    `
    int band=idx%12;
    float voice=(float(band)-5.5)/5.5,age=st.x,trail=floor(id/12.);
    decode(band);
    float track=age*(1.037+.244*reverb.w)+trail*.0087;
    float a=.64*swift-track*tau+.391*voice+.18*E.x;
    float delay=age*116.+trail;
    float swell=level(band,delay);
    float time=swift-delay*.028;
    p=pen(a,voice,time,swell);
    vec3 tangent=pen(a+.001,voice,time,swell)-p;
    vec3 side=normalize(cross(tangent,cameraPosition-p));
    float pulse=bell((swell-.9)*3.31);
    float lead=bell(age*51.);
    p+=side*(st.y-.5)*(.029+.034*swell+.051*lead+.019*punch.w);
    paint=ramp(.5+.41*voice+.18*A.x+.13*sin(a*6.+.19*time+.36*inflect.z));
    paint+=.28*lead+.094*pulse;
    alpha=(.417+.65*swell+.52*lead+.37*lightLevel.y*pulse)*pow(1.-age,.86)*exp(-.76*trail)*(1.-.97*omen.x);
  `,
    {
      code: pens + 'uniform vec4 omen;',
      material: additive,
      fragment: `
    gl_FragColor=vec4(paint,alpha*bell((st.y-.5)*3.56));
  `,
    }
  );
  scatter(
    w,
    12 * 56,
    `
    int band=idx%12;
    float voice=(float(band)-5.5)/5.5,age=floor(id/12.)/56.;
    decode(band);
    float a=.64*swift-age*(1.037+.244*reverb.w)*tau+.391*voice+.18*E.x;
    float delay=age*116.;
    float vol=level(band,delay);
    p=pen(a,voice,swift-delay*.028,vol);
    float lead=1.-step(.001,age);
    size=.046+.073*vol+lead*(.081+.079*lightLevel.z);
    paint=ramp(.5+.41*voice+.18*B.z)+.49*lead;
    alpha=(.13+1.21*lead+.32*vol)*(1.-age)*(1.-.93*omen.x);
  `,
    { code: pens + 'uniform vec4 omen;' }
  );
  gallop(w);
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    w.view(
      [1.43 * v[4], 1.58 * v[5], 8.97 + 0.78 * v[6] + 0.67 * Math.cos(0.21 * t)],
      [0.29 * v[7], 0.18 * v[8], 0],
      42,
      1.14
    );
  });
  return w;
}
// Now and then the pens agree on a picture: a horse at full gallop, exposed
// five times like the old photographs, one pen colour to each exposure.
function gallop(w) {
  figures(w, ['courser']);
  omens(w, { rest: 32, first: 14, rise: 2.1, hold: 7.5, fall: 2.3 });
  scatter(
    w,
    10240,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float echo=floor(id/2048.), key=fract(id*.61803);
      float lag=.4*fract(id*.7548)+.03*echo;
      float here=smoothstep(lag,lag+.48,omen.x);
      vec2 q=dream(0,latent(0,id,1.6*clock));
      // Stretched is how it was drawn. In between, all four legs fold in
      // under the body, the second of each pair a moment after the first.
      float stride=omen.y*8.4-.42*echo;
      float fore=smoothstep(.02,.16,q.x)*smoothstep(-.06,-.2,q.y), hind=smoothstep(-.3,-.42,q.x)*smoothstep(-.0,-.16,q.y);
      vec2 shoulder=vec2(.38,-.04), hip=vec2(-.45,.0);
      vec2 f=q-shoulder, h=q-hip;
      float second=fore>0.?smoothstep(-.75,-1.,atan(f.y,f.x)):smoothstep(-.95,-1.2,atan(h.y,-h.x));
      float fold=.5-.5*cos(stride-.75*second);
      f=turn(-1.55*fold*(.55+.8*length(f)))*f*(1.-.3*fold*length(f));
      h=turn(1.5*fold*(.55+.8*length(h)))*h*(1.-.3*fold*length(h));
      q=mix(q,shoulder+f,fore);
      q=mix(q,hip+h,hind);
      float tail=smoothstep(-.52,-.8,q.x)*smoothstep(-.02,.1,q.y);
      float mane=smoothstep(.3,.45,q.y)*smoothstep(.62,.4,q.x);
      q.y+=(.09*tail+.045*mane)*sin(11.*q.x+1.*stride);
      q=turn(.085*sin(stride+.6))*q;
      q.y+=.07*sin(stride-.9)+.04*punch.x;
      // It crosses the page, faster at the end, and is gone.
      float run=mix(-1.5,1.7,smoothstep(0.,11.,omen.y))+3.4*sq(smoothstep(9.2,11.9,omen.y));
      vec3 seat=facing(vec2(run-.36*echo*(.75+.25*sin(stride)),.12)+2.25*q,-.25*echo);
      float voice=2.*fract(id*.38197)-1.;
      vec3 page=pen(tau*key+.64*swift,voice,swift,.3);
      p=mix(page,seat,here)+.35*sin(pi*here)*vec3(sin(id),cos(1.7*id),0.);
      float glow=bell(2.6*sin(2.6*q.x-3.1*clock+q.y));
      size=(.021+.013*key+.013*glow)*(1.-.12*echo);
      paint=ramp(.06+.23*echo)*(1.1+.7*glow)+(echo<.5?.22:.02);
      alpha=min(1.,2.4*omen.x)*(echo<.5?1.:.42-.08*echo)*(.68+.32*glow);
    }
  `,
    { points: true, order: 8, code: pens + facing + dreamGLSL }
  );
}
// The golden angle spaces the blades on a continuous spiral. Each grows
// from a bud, opens, curls back and shrinks before returning to the center.
export function bloom(models, seed) {
  const w = studio(models, seed, 'bloom', { bloom: 0.128, exposure: 0.91 });
  w.palette(
    [0xd32aa4, 0x5327ca, 0xffc927],
    [0xf31e51, 0x72154f, 0xff9f34],
    [0x0fd4ce, 0x3923c5, 0xff619d],
    [0xff852f, 0xaa1674, 0xe9ff67]
  );
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      float r=length(xy);
      float a=atan(xy.y,xy.x);
      float wave=.56+.41*sin(a*13.+2.62*r-.22*swift);
      float veil=bell(2.11*(r-.67))*(.38+.55*wave);
      return vec3(.003,.001,.017)+dye[1]*.174*veil+dye[0]*.024*bell(r-.7);
    }
  `
  );
  const extras = 'varying float wave,edgeLight;varying vec2 eyespot;uniform vec4 omen;';
  sheet(
    w,
    233,
    17,
    12,
    `
    float age=fract(u+.029*swift);
    float start=smoothstep(.0,.082,age);
    float end=1.-smoothstep(.868,1.,age);
    float x=st.x,y=st.y*2.-1.;
    float q=sqrt(age);
    float a=id*2.3999632+.187*swift+.39*movement.y+.51*wash.y*q;
    float vol=beat(idx);
    float roll=7.41*age-.83*swift+.47*movement.x+.22*E.y;
    wave=bell(2.83*sin(roll));
    float hinge=1.34-1.81*age+.36*cos(roll)+.16*D.w+.28*wash.w;
    // The outer blades lead. The response unfolds along each hinge
    // and narrows to a twist at the tip instead of lifting the hub.
    // Newly shed petals are already invisible. Let the first fully
    // open row catch the note, with the tip answering the hinge.
    float lag=.59*max(0.,.88-age);
    vec3 openBud=vec3(partAt(0.,lag+.31*x,a/tau),
      partAt(1.,lag+.39*(1.-x),a/tau),partAt(2.,lag+.38*x,a/tau));
    hinge+=.30*openBud.x+.18*vol+.39*wave*punch.x+.12*A.z;
    float lengthScale=(.47+.69*q+.17*B.y)*start*end;
    float span=pow(max(.0,sin(pi*x)),.717)*(.16+.22*q+.063*C.y)*start*end;
    float curve=sin(3.7*x+.42*A.x)*.223+.15*x*B.z;
    curve+=.46*openBud.y*x*x;
    float r=2.09*q+.048*A.y+x*lengthScale*cos(hinge-curve);
    float width=(y+.42*x*movement.z+.19*punch.y*inflect.x)*span;
    float z=.51-1.17*age+x*lengthScale*sin(hinge-curve);
    z+=span*(.61*openBud.z*y+.49*y*y+.17*y*D.z+.23*abs(y)-.064*abs(sin(y*17.)));
    float fold=.16*cos(y*5.7+x*2.1)+.33*A.x;
    p=vec3(turn(a)*vec2(r,width),z);
    float tint=.43+.34*sin(5.4*age-.32*swift+.61*B.z)+.29*F.z+.12*vol;
    edgeLight=.19+.22*C.z+.23*F.w+.12*fold;
    paint=ramp(tint);
    alpha=.59+.34*E.x+.29*wave*vol;
    // How far this petal has turned into a peacock's feather. The change
    // runs from the heart of the flower to its rim.
    float feather=smoothstep(.12,.3,age)*sat(2.4*omen.x-1.4*age);
    eyespot=vec2(feather,.24+.2*q);
    paint*=1.-.42*feather*(1.-x);
  `,
    {
      code: extras,
      fragmentCode: extras,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    vec3 eye=normalize(cameraPosition-at);
    float x=st.x,y=abs(st.y*2.-1.);
    float vein=bell(y*24.);
    float rim=smoothstep(.888,.996,y);
    float tip=smoothstep(.69,1.,x);
    float silk=.47+.48*cos(36.*y-7.42*x);
    float light=sat(dot(n,normalize(vec3(.61,.52,.47))));
    float sheen=pow(sat(dot(n,normalize(eye+vec3(.64,.74,.23)))),18.);
    float thin=sq(1.-sat(dot(eye,n)));
    vec3 tint=mix(paint,dye[2],sat(tip*(.61+.36*wave)+.133*silk+.34*vein));
    float body=(.19+.72*light+.14*silk+.15*wave+.53*thin)*(.42+.7*x)*alpha;
    vec3 color=tint*body;
    color+=dye[2]*(.48*vein+.63*rim+.34*tip)*(.36+edgeLight+.42*wave*lightLevel.w);
    color+=vec3(1.,.76,.61)*(.23*sheen+.38*rim*wave*lightLevel.z);
    if(eyespot.x>0.){
      float side=st.y*2.-1.;
      vec2 e=vec2((x-.7)*4.1,side*pow(max(0.,sin(pi*x)),.717)*1.3);
      float r=length(e*vec2(1.,1.08)), heart=length(e-vec2(-.2,0.));
      float iris=1.-smoothstep(.92,.99,r);
      vec3 look=mix(dye[2]*1.25,dye[0]*.95+.08,1.-smoothstep(.74,.8,r));
      look=mix(look,mix(dye[1],vec3(.05,.45,.8),.4)*.9,1.-smoothstep(.5,.56,heart));
      look=mix(look,vec3(.012,.006,.04),1.-smoothstep(.27,.33,heart));
      look*=.55+.5*light+.5*sheen+.35*mass.x;
      color=mix(color,look,iris*eyespot.x);
    }
    gl_FragColor=vec4(color,1.);
  `,
    }
  );
  scatter(
    w,
    904,
    `
    float age=fract(u+.093*swift);
    float a=2.39996*id+.187*swift+age*.49*C.z;
    float r=2.91*pow(age,1.47)+.17*age*E.x+.082*D.y;
    p=vec3(turn(a)*vec2(r,0.),.73+.49*sin(age*pi)+.26*B.x+.41*age*F.z);
    paint=mix(dye[2],dye[0],age)+.17;
    size=(.053+.046*lightBand(idx)+.015*A.z)*(1.-.62*age);
    alpha=falloff(age)*(.213+.41*lightLevel.z+.21*B.w);
  `
  );
  peacock(w);
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      a = t * 0.116 + 0.63 * v[4];
    const r = 7.86 + 0.79 * v[6] + 0.74 * Math.sin(0.14 * t);
    const tilt = 0.57 * Math.sin(0.17 * t + 0.72 * v[5]);
    w.view(
      [r * Math.sin(tilt) * Math.cos(a), r * Math.sin(tilt) * Math.sin(a), r * Math.cos(tilt)],
      [0.27 * v[7], 0.34 * v[8], 0.14],
      44,
      1.08
    );
  });
  return w;
}
// Every petal grows an eye, and the flower turns out to be the fan of a
// peacock. The bird itself gathers out of the pollen: first its shadow, so it
// stands clear of the petals, then its light.
function peacock(w) {
  figures(w, ['strutter']);
  omens(w, { rest: 34, first: 15, rise: 2.4, hold: 8, fall: 2.6 });
  const bird = /* glsl */ `
    vec2 posture(vec2 q){
      // It struts: the neck draws an s, the head stays level, the crest shakes.
      float neck=smoothstep(-.1,.55,q.y);
      q.x+=neck*(.05*sin(1.5*clock)+.05*punch.x)+.03*sin(1.5*clock+2.4*q.y);
      q.x+=.012*smoothstep(.74,.95,q.y)*sin(23.*clock+7.*q.x);
      q.y+=.02*sin(3.*clock)*smoothstep(-.9,-.6,q.y);
      return q;
    }
  `;
  const code = facing + dreamGLSL + bird;
  scatter(
    w,
    2600,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      vec2 q=posture(dream(0,latent(0,id*3.,.1*clock)));
      p=vec3(0.,0.,.4)+facing(1.42*q-vec2(0.,.42),1.45);
      // Its own deep colour, lit from above like a satin waistcoat.
      size=.1;
      paint=mix(dye[1],vec3(.02,.2,.55),.45)*(.1+.26*smoothstep(-.8,.7,q.y)+.1*bell(3.*q.x+.9));
      alpha=.5*smoothstep(.25,.9,omen.x)*step(q.y,.76);
    }
  `,
    {
      glow: false,
      order: 6,
      code,
      points: true,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*exp(-3.4*r2)*step(r2,1.));',
    }
  );
  scatter(
    w,
    7200,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float key=fract(id*.61803), lag=.4*fract(id*.7548);
      float here=smoothstep(lag,lag+.58,omen.x);
      vec2 raw=dream(0,latent(0,id,.5*clock));
      float crest=step(.77,raw.y);
      if(crest>0.){
        // The generator gives the crest as one cloud. Comb it into five plumes.
        float plume=mod(id,5.)-2., up=min(1.,1.7*fract(id*.7548));
        raw=mix(vec2(.02,.72),vec2(.02+.125*plume,1.-.022*plume*plume),up)
          +step(1.,up)*.038*sqrt(key)*vec2(cos(id),sin(id));
      }
      vec2 q=posture(raw);
      vec3 seat=vec3(0.,0.,.4)+facing(1.42*q-vec2(0.,.42),1.5+.04*sin(id));
      // Pollen climbs its own spiral on the way in and out.
      float a=2.39996*id+.6*clock+4.*(1.-here), r=.3+2.6*key;
      vec3 dust=vec3(turn(a)*vec2(r,0.),.9+.5*sin(id));
      p=mix(dust,seat,here);
      float glow=bell(2.4*sin(3.*raw.y-2.4*clock+raw.x));
      size=(.018+.014*key*key)*(1.+.4*glow+.2*crest)*(1.+1.2*glintHit.w);
      paint=mix(mix(dye[1],vec3(.1,.75,.95),.55)*(.7+.6*glow)+.08,dye[2]*1.15,max(crest,.8*smoothstep(-.6,-.8,raw.y)+.5*step(.8,key)));
      paint+=.18*step(.93,key);
      alpha=min(1.,2.*omen.x)*(.7+.3*sin(id+5.*clock));
    }
  `,
    { points: true, order: 8, code }
  );
}
