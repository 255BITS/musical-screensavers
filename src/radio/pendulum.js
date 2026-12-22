import * as T from 'three';
import { uniform } from '../world.js';
import { mix, smooth, TAU } from '../random.js';
import { studio, backdrop, scatter, sheet, batch, additive } from './stage.js';
import { omens } from './dream.js';
import { Wave, count, reach } from './pendulum-wave.js';

const floor = -2.87,
  rest = -1.72;

// Where everything hangs. x counts pendulums and may lie between two of them,
// so the thread of light through the row is exact, not a guess from the dots.
const rig = /* glsl */ `
uniform vec4 wave;     // phase, spread, how far the row is bent into a ring, swing
uniform vec4 weave;    // strands, turn between neighbours, how clear they are, unison
uniform vec4 tuning;   // shape, reversed, ranks, 0
uniform float push[${count}];
const float FLOOR=${floor},REST=${rest};
float rankOf(float x){
  float r=tuning.x<.5?x:tuning.x<1.5?abs(x-11.5)-.5:tuning.x<2.5?abs(mod(x,12.)-5.5)-.5:
    x<7.5?x:x<15.5?15.-x:x-16.;
  return tuning.y>.5?tuning.z-r:r;
}
float pitchOf(float x){return rankOf(x)/tuning.z;}
float pushAt(float x){
  float k=clamp(x,0.,22.999);int i=int(k);
  return mix(push[i],push[i+1],fract(k));
}
// Round the ring they are all as long as one another.
float armOf(float f){f=mix(f,.42,wave.z);return ${reach}*sq(4.4/mix(4.4,6.98,clamp(f,-.06,1.06)));}
float phaseOf(float x){return wave.x+rankOf(x)*wave.y;}
// The row on the ground: a line, or bent all the way round into a ring.
void rail(float x,out vec2 foot,out vec2 away){
  float d=.55*(1.+.34*wave.z),s=(x-11.5)*d,k=wave.z*tau/(24.*d);
  float a=k*s;
  away=vec2(sin(a),cos(a));
  foot=k<.0005?vec2(s,0.):vec2(sin(a)/k,(cos(a)-1.)/k+wave.z*24.*d/tau);
}
float swingOf(float x,float phase){return wave.w*(.82+.36*pushAt(x))*sin(phase);}
vec3 hang(float x,float phase,out vec3 top){
  vec2 foot,away;
  rail(x,foot,away);
  float arm=armOf(pitchOf(x)),z=swingOf(x,phase);
  top=vec3(foot.x,REST+arm,foot.y);
  foot+=away*z;
  return vec3(foot.x,top.y-sqrt(arm*arm-z*z),foot.y);
}
vec3 team(float s){return s<.5?dye[0]:s<1.5?dye[2]:s<2.5?dye[1]:vec3(1.,.9,.8);}
// Its own place on the scale. While the row falls into strands, each strand
// has one color.
vec3 hueAt(float x){
  float f=pitchOf(x);
  vec3 c=ramp(sat(f+.09*movement.z),.4);
  if(weave.x>1.5)c=mix(c,team(mod(floor(rankOf(x)+.5),weave.x)),weave.z);
  return mix(c,vec3(1.,.86,.66)*1.15,.6*weave.w);
}
`;

const room = /* glsl */ `
// The studio, as polished things see it.
vec3 studioAt(vec3 d){
  vec3 c=mix(vec3(.004,.006,.014),dye[0]*.05,sat(.5+.5*d.y));
  vec2 q=d.xz/max(.05,d.y);
  if(d.y>.05){
    float a=smoothstep(.5,.42,abs(q.y+.55))*smoothstep(2.3,2.,abs(q.x));
    float b=smoothstep(.16,.1,abs(q.y-1.35))*smoothstep(3.,2.5,abs(q.x));
    c+=vec3(1.,.95,.88)*(1.5*a+.9*b);
  }
  c+=mix(dye[1],dye[2],.5+.5*d.x)*.32*bell(5.*(d.y-.08));
  return c;
}
`;

export function pendulum(models, seed) {
  const w = studio(models, seed, 'pendulum', { bloom: 0.17, exposure: 1.02 });
  w.palette(
    [0x20d9ff, 0x6a3df0, 0xff5a5f],
    [0x12e6a8, 0x1d7dff, 0xffb02e],
    [0xffc93c, 0xf0503c, 0x3fb4ff],
    [0xff4f9a, 0x7b4dff, 0x35e0d0],
  );
  const u = w.uniforms;
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const swing = new Wave(w.design, quiet);
  const { plan, span } = swing;
  const now = { push: new Float32Array(count) };
  Object.assign(u, {
    wave: uniform(new T.Vector4()),
    weave: uniform(new T.Vector4()),
    tuning: uniform(new T.Vector4(plan.shape, plan.reverse ? 1 : 0, span, 0)),
    push: uniform(now.push),
  });
  // The rail closes into a ring, and the wave in the row becomes a rose.
  const omen = omens(w, { rest: 36, first: 17, rise: 3.6, hold: 17, fall: 3.6 });
  w.simulations.push((dt) => swing.step(dt, w.meter, omen.value.x));

  backdrop(
    w,
    /* glsl */ `
    vec3 sky(vec3 ray,vec2 xy){
      float up=xy.y+.18*xy.x*xy.x;
      vec3 c=mix(vec3(.006,.007,.016),vec3(.0015,.002,.006),smoothstep(-.4,1.,up));
      vec4 veil=fieldAt(neuralA,field1,16,xy*.7+salt+.02*swift);
      float glow=bell(1.5*(up-.12-.08*veil.x));
      c+=mix(dye[1],dye[0],.5+.5*sin(xy.x*1.3+veil.y+.1*swift))*glow*(.045+.05*lightLevel.x);
      return c;
    }`,
  );
  bobs(w, true);
  ground(w);
  tracks(w);
  bobs(w, false);
  frame(w);
  threads(w);
  embers(w);

  let turn = 0;
  w.updates.push((t, k) => {
    const v = w.movement.pose,
      bent = omen.value.x;
    swing.read(k, now);
    const { group } = swing;
    const line = smooth(0, 0.35, now.unison) * smooth(3.1, 2.9, now.unison);
    u.wave.value.set(
      now.phase,
      now.spread,
      bent,
      mix(1.18 + 0.1 * v[9] + 0.1 * w.meter.drive, 1.32, bent) + 0.12 * line,
    );
    u.weave.value.set(group.q, (TAU * group.p) / group.q, now.clear, line);
    // In front of the row and above it, where the wave reads as a graph. Now
    // and then along it, where it is a snake.
    turn = 0.16 * v[4] + 0.17 * Math.sin(0.11 * w.time + v[8]);
    const along = quiet ? 0 : (0.5 - 0.5 * Math.cos(0.1 * w.time)) ** 4;
    turn += (v[10] < 0 ? -1 : 1) * 0.66 * along;
    const high = 0.5 + 0.09 * v[5] + 0.06 * Math.sin(0.17 * w.time) - 0.08 * along;
    const far = 15.3 + 0.5 * v[6] + 1.6 * along;
    const eye = [
      far * Math.cos(high) * Math.sin(turn),
      far * Math.sin(high) - 1.1,
      far * Math.cos(high) * Math.cos(turn),
    ];
    // Over the ring, and turning with it.
    const over = 0.15 + 0.05 * omen.value.y;
    const lift = bent * bent * (3 - 2 * bent);
    const top = [1.9 * Math.sin(over), 13.6, 1.9 * Math.cos(over)];
    w.view(
      eye.map((x, i) => mix(x, top[i], lift)),
      [0.5 * v[7] * (1 - lift), mix(-0.75, -1.4, lift), 0],
      35,
      1.62,
    );
  });
  w.perch = shownRow(w);
  return w;
}

// The title hangs among the threads, above the bobs.
function shownRow(w) {
  const foot = new T.Vector3(),
    head = new T.Vector3();
  return (k) => {
    if (w.uniforms.wave.value.z > 0.05) return null;
    foot.set(mix(-5.4, 5.4, k), -0.35, 0);
    head.set(foot.x, 0.72, 0);
    return [foot, head];
  };
}

// Glass weights with a light inside. The same again under the floor.
function bobs(w, mirrored) {
  const flip = mirrored ? `p.y=2.*FLOOR-p.y;nn.y=-nn.y;` : '';
  batch(
    w,
    new T.SphereGeometry(0.262, mirrored ? 20 : 40, mirrored ? 12 : 26),
    count,
    /* glsl */ `
    vec3 top;
    float phase=phaseOf(id);
    vec3 bob=hang(id,phase,top);
    nn=normal;
    // They hang from their thread, and tip with it.
    up=normalize(top-bob);
    float note=beat(int(mod(rankOf(id),12.)));
    p=bob+position*(1.+.1*note+.12*weave.w);
    ${flip}
    paint=hueAt(id);
    alpha=.3+.9*note+.5*bell(3.*sin(phase))*mass.y+1.*weave.w;
  `,
    {
      code: rig + 'varying vec3 nn,up;',
      fragmentCode: room + 'varying vec3 nn,up;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at);
    float nv=sat(dot(n,v));
    vec3 r=reflect(-v,n);
    vec3 key=normalize(vec3(-.2,.93,.34));
    // Light enters at the top and gathers at the far side of the glass.
    vec3 bent=refract(-v,n,.7);
    float gather=pow(sat(.5-.5*dot(bent,key)),2.);
    vec3 deep=paint*paint;
    vec3 c=deep*(.07+.1*sat(dot(n,key)))+mix(deep,paint,.5)*1.15*gather;
    // The note is a small lamp in the middle.
    c+=paint*alpha*(.14*nv*nv+.8*pow(nv,14.))+vec3(1.,.93,.85)*alpha*.4*pow(nv,60.);
    c+=studioAt(r)*(.2+.8*pow(1.-nv,4.))*1.25;
    float band=smoothstep(.055,.035,abs(dot(n,normalize(up))));
    c=mix(c,studioAt(r)*vec3(1.,.8,.5)*.6+vec3(.34,.22,.1)*(.3+sat(dot(n,key))),band*.85);
    ${mirrored ? 'c*=.62;' : ''}
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}

function ground(w) {
  sheet(w, 1, 1, 1, `p=vec3(position.x*90.,FLOOR,position.y*90.);`, {
    order: 1,
    material: { transparent: true, depthWrite: false },
    code: rig,
    fragmentCode: rig,
    fragment: /* glsl */ `
    float far=length(at.xz);
    vec3 v=normalize(cameraPosition-at);
    // Black glass, laid in long boards.
    vec2 q=at.xz*vec2(1.,.55);
    float board=noise(vec2(q.x*.7,floor(q.y*2.)*7.3));
    float clear=.16+.5*pow(1.-sat(v.y),3.);
    vec3 c=vec3(.003,.004,.009)+dye[1]*.012*board*bell(.09*far);
    c+=mix(dye[0],dye[2],.5+.5*sin(.2*at.x))*(.012+.03*lightLevel.x)*bell(.13*far);
    gl_FragColor=vec4(c,1.-clear);
  `,
  });
  // The colored light that falls through each bob, with the ring of a lens.
  sheet(
    w,
    count,
    1,
    1,
    /* glsl */ `
    vec3 top,bob=hang(id,phaseOf(id),top);
    float high=(bob.y-FLOOR);
    p=vec3(bob.x,FLOOR+.012,bob.z)+vec3(position.x,0.,position.y)*(1.25+.5*high);
    paint=hueAt(id);
    alpha=(.2+.5*beat(int(mod(rankOf(id),12.)))+.5*weave.w)/(.75+.35*high);
  `,
    {
      order: 2,
      code: rig,
      material: additive,
      fragment: /* glsl */ `
    float r=length(2.*st-1.);
    float ring=bell((r-.42)*13.)*.35;
    gl_FragColor=vec4(paint,alpha*(bell(3.6*r)*.8+ring+bell(11.*r)*.7)*smoothstep(1.,.7,r));
  `,
    },
  );
}

// A thread of light through the bobs that belong together, and what it has
// just drawn on the floor.
function tracks(w) {
  const along = /* glsl */ `
    // Between two bobs of a strand the others are skipped by whole turns.
    float strandPhase(float x,float s){
      return phaseOf(x)-weave.y*(rankOf(x)-s);
    }
    // A ring of one long scale has a seam: its two ends are different notes.
    float across(float x){if(wave.z>.5&&mod(tuning.x+.5,3.)>1.)return 1.;return smoothstep(-.5,.1,x)*(1.-smoothstep(22.9,23.5,x));}
  `;
  const lags = 15;
  sheet(
    w,
    4 * lags,
    230,
    1,
    /* glsl */ `
    float s=mod(id,4.),lag=floor(id/4.);
    float open=s<weave.x?weave.z:0.;
    if(open<=0.){p=vec3(0.,-99.,0.);alpha=0.;}
    else{
      float x=-.5+24.*st.x,h=.06;
      float back=lag*.2+.05*sin(.4*lag);
      vec3 top;
      vec3 a=hang(x-h,strandPhase(x-h,s)-back,top),b=hang(x+h,strandPhase(x+h,s)-back,top);
      vec2 side=normalize(vec2(a.z-b.z,b.x-a.x)+1e-6);
      float wide=lag<.5?.07:.03+.0035*lag;
      p=vec3(.5*(a.x+b.x),FLOOR+.016+.0004*lag,.5*(a.z+b.z));
      // The rose spreads out over the floor like a ring on water.
      float grow=1.+wave.z*(.075*lag+.0035*lag*lag);
      p.xz=p.xz*grow+side*position.y*2.*wide*grow;
      vec3 own=weave.x>1.5?team(s):ramp(sat(pitchOf(x)),.4);
      paint=mix(own,ramp(fract(.5+.06*lag),.4),.045*lag);
      alpha=open*across(x)*(lag<.5?1.:.62*pow(1.-lag/${lags}.,1.4))*(.55+.7*lightLevel.x+.8*weave.w);
    }
  `,
    {
      order: 3,
      code: rig + along,
      material: additive,
      fragment: `
    float d=abs(2.*st.y-1.);
    gl_FragColor=vec4(paint,alpha*(bell(2.1*d)*.75+bell(5.*d)*.6));
  `,
    },
  );
  sheet(
    w,
    4,
    300,
    1,
    /* glsl */ `
    float s=id,open=s<weave.x?weave.z:0.;
    if(open<=0.){p=vec3(0.,-99.,0.);alpha=0.;}
    else{
      float x=-.5+24.*st.x,h=.05;
      vec3 top;
      vec3 a=hang(x-h,strandPhase(x-h,s),top),b=hang(x+h,strandPhase(x+h,s),top);
      p=.5*(a+b);
      vec3 side=normalize(cross(b-a,cameraPosition-p)+1e-6);
      p+=side*position.y*(.085+.05*weave.w);
      paint=weave.x>1.5?team(s):ramp(sat(pitchOf(x)),.4);
      paint=mix(paint,vec3(1.,.9,.72),.3+.4*weave.w);
      alpha=open*across(x)*(.42+.5*pushAt(x)+1.1*weave.w);
    }
  `,
    {
      order: 6,
      code: rig + along,
      material: additive,
      fragment: `
    float d=abs(2.*st.y-1.);
    gl_FragColor=vec4(paint,alpha*(.35*bell(2.*d)+bell(7.*d)));
  `,
    },
  );
}

// Two brass rails, curved like the neck of a harp because every thread has
// the length of its note.
function frame(w) {
  const lit = /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at),r=reflect(-v,n);
    float nv=sat(dot(n,v));
    float strip=bell((r.y-.86)*5.)+.5*bell((r.y-.35)*9.);
    vec3 c=paint*(.05+.1*sat(.4+.6*n.y)+.62*strip+mix(dye[0],dye[2],.5+.5*r.x)*(.14+.5*pow(1.-nv,3.)));
    gl_FragColor=vec4(c,1.);
  `;
  const code = rig + 'varying vec3 nn;',
    fragmentCode = room + 'varying vec3 nn;';
  sheet(
    w,
    2,
    260,
    12,
    /* glsl */ `
    float x=-.45+23.9*st.x,h=.08,side=(id*2.-1.)*.36,a=tau*st.y;
    if(wave.z>.98)x=-.5+24.*st.x;
    vec2 f0,f1,n0,n1;
    rail(x-h,f0,n0);rail(x+h,f1,n1);
    vec3 lo=vec3(f0.x,REST+armOf(pitchOf(clamp(x-h,-.4,23.4))),f0.y)+vec3(n0.x,0.,n0.y)*side;
    vec3 hi=vec3(f1.x,REST+armOf(pitchOf(clamp(x+h,-.4,23.4))),f1.y)+vec3(n1.x,0.,n1.y)*side;
    vec3 t=normalize(hi-lo),b=vec3(n0.x,0.,n0.y),c=normalize(cross(t,b));
    nn=b*cos(a)+c*sin(a);
    p=.5*(lo+hi)+nn*.062;
    paint=vec3(1.,.66,.31);
  `,
    { code, fragmentCode, fragment: lit },
  );
  batch(
    w,
    new T.SphereGeometry(0.105, 18, 12),
    count * 2,
    /* glsl */ `
    float k=floor(id/2.);
    vec2 foot,away;
    rail(k,foot,away);
    nn=normal;
    p+=vec3(foot.x,REST+armOf(pitchOf(k)),foot.y)+vec3(away.x,0.,away.y)*(mod(id,2.)*2.-1.)*.36;
    paint=mix(vec3(.75,.8,.92),hueAt(k),.35);
  `,
    { code, fragmentCode, fragment: lit },
  );
}

function threads(w) {
  // Two to a bob, so that it can only swing one way. Then the wires that
  // carry the rails, up into the dark.
  sheet(
    w,
    count * 2 + 12,
    1,
    1,
    /* glsl */ `
    vec3 a,b;
    float wide=.0085;
    if(id<${count * 2}.){
      float k=floor(id/2.);
      vec3 top;
      a=hang(k,phaseOf(k),top);
      vec2 foot,away;
      rail(k,foot,away);
      b=top+vec3(away.x,0.,away.y)*(mod(id,2.)*2.-1.)*.36;
      paint=mix(vec3(.52,.55,.62),hueAt(k),.35)*(.34+.7*pushAt(k));
    }else{
      float j=id-${count * 2}.,k=floor(j/2.)*4.6;
      vec2 foot,away;
      rail(k,foot,away);
      b=vec3(foot.x,REST+armOf(pitchOf(k)),foot.y)+vec3(away.x,0.,away.y)*(mod(j,2.)*2.-1.)*.36;
      a=b+vec3(0.,9.*(1.-wave.z),0.);
      paint=vec3(.2,.17,.13)*(1.-wave.z);
    }
    p=mix(a,b,st.y);
    vec3 side=normalize(cross(b-a,cameraPosition-p));
    // Never thinner than a pixel can show.
    p+=side*position.x*2.*max(wide,.0007*distance(cameraPosition,p));
  `,
    { code: rig, fragment: 'gl_FragColor=vec4(paint*(1.-.6*sq(2.*st.x-1.)),1.);' },
  );
}

// Sparks that a bob leaves behind on its arc.
function embers(w) {
  scatter(
    w,
    2600,
    /* glsl */ `
    float k=mod(id,${count}.),age=fract(id*.279+.31*clock);
    vec3 top;
    vec3 a=hang(k,phaseOf(k)-1.7*age,top);
    vec3 loose=vec3(A.x+.6*D.x,A.y+.5*F.y,C.x+.6*D.z);
    p=a+loose*(.05+.42*age)+vec3(0.,-.5*age*age,0.);
    p.y=max(p.y,FLOOR+.03);
    paint=mix(hueAt(k),vec3(1.,.9,.7),.25);
    size=.017+.016*pow(fract(id*.618),4.);
    alpha=(1.-age)*smoothstep(0.,.08,age)*(.2+1.3*pushAt(k)*pushAt(k)+.8*weave.w);
  `,
    { points: true, code: rig, order: 7 },
  );
}
