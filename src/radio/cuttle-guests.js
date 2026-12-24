import * as T from 'three';
import { uniform } from '../world.js';
import { TAU, clamp, mix, smooth } from '../random.js';
import { sheet } from './stage.js';
import { globe, normals } from './ocean.js';
import { cast, ground } from './cuttle-skin.js';
import { beats, beatGLSL, stride } from './cuttle-gait.js';

const { sin, cos, exp, hypot, PI } = Math;
const shoal = 22;

// Those who do not know who lies there: a crab that walks up a bump in the
// floor, and a shoal of little surgeonfish that grazes on it.
const sun = /* glsl */ `
float shine(vec3 n,vec3 v,float power){return pow(sat(dot(n,normalize(v+normalize(vec3(-.42,.82,.38))))),power);}
  vec3 sunlit(vec3 c,vec3 n){
    float d=sat(.25+.8*dot(n,normalize(vec3(-.42,.82,.38))));
    return c*(vec3(.16,.27,.33)+vec3(1.3,1.1,.85)*d*d);
  }
`;
const crabGLSL = /* glsl */ `
  // Where it is and which way it looks; how it walks, how high it hops, how far
  // its claws are up.
  uniform vec4 crab,gait,sweep;
  varying vec3 norm;
  uniform vec4 tilt;
  // Low as a set of legs takes its weight, twice in each stride.
  float ride(){return -.06*cos(2.*tau*(gait.x-.25))*gait.w*smoothstep(0.,.3,tilt.z)-.24*tilt.w;}
  vec3 onCrab(vec3 q){
    q*=.42*min(1.,gait.w);
    q.yz=turn(tilt.x)*q.yz;
    q.xy=turn(tilt.y)*q.xy;
    q.xz=turn(crab.w)*q.xz;
    return crab.xyz+q;
  }
  vec3 leanOn(vec3 n){n.yz=turn(tilt.x)*n.yz;n.xy=turn(tilt.y)*n.xy;n.xz=turn(crab.w)*n.xz;return normalize(n);}
`;
// The same backs, roughly and roundly, for each fish of the shoal to stay above.
const backsGLSL = `
  uniform vec4 places[${cast}],moods[${cast}];
  float backs(vec2 q){
    float top=${ground.toFixed(2)};
    for(int i=0;i<${cast};i++){
      vec4 a=places[i];
      if(a.y<-9.||a.w<=0.)continue;
      float yaw=moods[i].w;
      vec2 d=q-a.xz;
      d=vec2(cos(yaw)*d.x-sin(yaw)*d.y,sin(yaw)*d.x+cos(yaw)*d.y)/a.w;
      float r=min(length((d-vec2(-.75,0.))/vec2(2.2,1.2)),length((d-vec2(1.6,0.))/vec2(1.7,1.)));
      top=max(top,mix(${ground.toFixed(2)},a.y+.62*a.w,smoothstep(1.4,.7,r)));
    }
    return top;
  }
`;
export function guests(w) {
  const u = w.uniforms;
  u.crab = uniform(new T.Vector4(0, -50, 0, 0));
  u.gait = uniform(new T.Vector4());
  u.tilt = uniform(new T.Vector4());
  u.sweep = uniform(new T.Vector4(1, 0, 0, 0));
  u.school = uniform(new T.Vector4(0, 1, -5, 0));
  u.course = uniform(new T.Vector4(1, 0, 0, 0));
  const look = { code: globe + crabGLSL, fragmentCode: normals + sun + 'varying vec3 norm;' };
  // The shell, two claws of two fingers each, and the eyes on their stalks.
  sheet(
    w,
    9,
    26,
    18,
    `
    vec3 q=orb(st),n=q;
    float s=mod(id,2.)*2.-1.,up=gait.z;
    paint=vec3(.96,.2,.07);
    if(idx==8){
      n=normalize(q*vec3(1.,1.7,1.4));
      // Broad in front, with small teeth along the edge.
      float edge=1.-abs(q.y);
      q*=vec3(1.05,.48,.76)*(1.+.045*edge*sin(17.*atan(q.z,q.x)));
      q.x*=1.+.16*q.z;
      q.y+=.42;
    }else if(idx<4){
      // Fingers of the claws: they open when it is startled.
      float low=step(1.5,id);
      vec3 at0=vec3(s*(1.2+.12*up),.45+.95*up,.95-.35*up);
      q*=vec3(.23,.2+.07*low,.5)*(1.+.2*low);
      n=normalize(n*vec3(1.,1.,.4));
      q.z+=.36;
      float open=(low>.5?.12:-.12)-(low>.5?-1.:1.)*(.3+.35*up+.12*sin(5.*swift));
      q.yz=turn(open+1.1*up)*q.yz;n.yz=turn(open+1.1*up)*n.yz;
      q.xz=turn(s*.55)*q.xz;n.xz=turn(s*.55)*n.xz;
      q+=at0;
      paint=mix(paint,vec3(1.,.86,.66),smoothstep(.1,.7,n.z));
    }else if(idx<6){
      q*=vec3(.055,.27,.055);
      q+=vec3(s*.34,.98,.5);
      paint=vec3(1.,.42,.16);
    }else{
      q=q*.2+vec3(s*.35,1.27,.53);
      paint=vec3(2.,2.,2.);
    }
    norm=leanOn(n);
    p=onCrab(q+vec3(0.,ride(),0.));
    alpha=n.z;st=n.xy;
  `,
    {
      ...look,
      fragment: `
      vec3 n=normalize(norm),v=normalize(cameraPosition-at);
      vec3 c=paint;
      if(c.x>1.5)c=mix(vec3(1.,.98,.92),vec3(.01),smoothstep(.5,.42,length(st-vec2(0.,.1)))*step(0.,alpha));
      else{
        c*=.8+.3*smoothstep(.35,.7,noise(st*9.));
        c=mix(c,vec3(1.,.8,.5),.75*smoothstep(-.1,-.7,st.y)+.5*smoothstep(.62,.72,noise(st*5.+3.)));
      }
      c=sunlit(c,n)+vec3(1.,.95,.85)*(paint.x>1.5?.8:.35)*shine(n,v,40.);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Eight walking legs and the arms of the claws.
  sheet(
    w,
    10,
    18,
    8,
    `
    float s=mod(id,2.)*2.-1.,j=floor(id*.5),x=st.x,a=tau*st.y;
    float air0=sat(3.*gait.y);
    vec3 foot,knee,hip;
    if(j<4.){
      float z=.45-.33*j;
      // Two sets of four, in turn. A planted foot goes back under the body by
      // just what the body goes on; a lifted one is carried forward again.
      float u0=fract(gait.x+.5*mod(j+(s>0.?0.:1.),2.)),over=sat(2.*u0-1.);
      float slide=(u0<.5?.25-u0:smoothstep(0.,1.,over)*.5-.25)*${(stride/.42).toFixed(3)};
      float lift=sin(pi*over)*gait.w*smoothstep(0.,.3,tilt.z)+.001;
      hip=vec3(s*.7,.42+ride(),z*.9);
      vec3 way=slide*vec3(sweep.x,0.,sweep.y);
      knee=vec3(s*(1.32+.05*j),.92+.22*lift+.5*air0+.5*ride(),z*1.5)+.45*way;
      foot=vec3(s*(1.85-.1*abs(j-1.5)),.02+.4*lift+.55*air0*sin(18.*swift+j*2.+s),z*2.1)+way;
    }else{
      hip=vec3(s*.72,.45+ride(),.5);
      knee=vec3(s*1.3,.5+.4*gait.z+ride(),.6);
      foot=vec3(s*(1.2+.12*gait.z),.45+.95*gait.z+ride(),1.-.35*gait.z);
    }
    vec3 q=mix(mix(hip,knee,x),mix(knee,foot,x),x);
    vec3 d=normalize(mix(knee-hip,foot-knee,x)),e=normalize(cross(d,vec3(0.,0.,1.))),f=cross(d,e);
    float r=(j<4.?.1:.13)*(1.-(j<4.?.72:.1)*x);
    vec3 n=cos(a)*e+sin(a)*f;
    q+=r*n;
    norm=leanOn(n);
    p=onCrab(q);
    paint=mix(vec3(.96,.22,.08),vec3(1.,.72,.4),smoothstep(.55,1.,x)*(j<4.?1.:0.));
  `,
    {
      ...look,
      fragment: `
      vec3 n=normalize(norm);
      gl_FragColor=vec4(sunlit(paint*(.85+.2*sin(st.x*30.)),n)+.25*shine(n,normalize(cameraPosition-at),30.),1.);
    `,
    },
  );
  // Its shadow, and that of nobody else: the great ones cast their own.
  sheet(
    w,
    1,
    1,
    1,
    `
    float r=1.05*(1.+.8*gait.y);
    p=vec3(crab.x,crab.y-gait.y+.015,crab.z)+vec3(position.x,0.,position.y)*2.*r+vec3(.3,0.,-.25)*gait.y;
    alpha=.5*min(1.,gait.w)/(1.+2.*gait.y);
  `,
    {
      code: crabGLSL,
      order: 1,
      material: { transparent: true, depthWrite: false },
      fragment: `
      float r=length(st-.5)*2.;
      gl_FragColor=vec4(0.,.015,.03,alpha*smoothstep(1.,.1,r));
    `,
    },
  );
  // Deep blue with a yellow tail and a black palette on the side.
  const fish = beats(w, 'Carangiform', 2.5);
  u.beats = fish.map;
  u.swum = uniform(new T.Vector4(fish.length, 0, 0, 0));
  sheet(
    w,
    shoal,
    24,
    10,
    `
    float h=fract(id*.61803),g=fract(id*.7549),s=st.x*2.-1.,a=tau*st.y;
    float size=.2+.07*h;
    // A disc of a body, a narrow stalk and a tail like a sickle.
    float body=pow(max(0.,1.-pow(abs((s-.2)/.8),2.2)),.62);
    float tail=smoothstep(-.52,-1.,s);
    float high=max(.5*body,.055+.62*tail)*step(-.999,s),thick=max(.17*body,.02);
    vec3 q=vec3(s-.16*tail*(1.-abs(sin(a)))+.22*tail,high*sin(a),thick*cos(a));
        // Each has its place in the shoal, and goes its own way when it bolts.
    float b=tau*h,far=.35+.65*g;
    vec3 seat=vec3(cos(b)*far*1.9,.75*(fract(id*.3247)-.5),sin(b)*far*1.1);
    seat+=.12*vec3(sin(.9*swift+id),sin(1.3*swift+2.*id),cos(.8*swift+id));
    float away=scatter1();
    // The beat of a filmed fish, one length of tail for so much water covered.
    float covered=(swum.y+2.7*away)/(2.*size*swum.x);
    q.z+=2.*midline(idx%4,(1.-s)*.5,covered+.9*swift+7.*h);
    vec3 out1=normalize(vec3(cos(b),.35+.3*g,.7*sin(b)));
    vec3 way=normalize(course.xyz+vec3(.18*sin(swift+id),.12*sin(.7*swift+2.*id),.001));
    // Grazing, each turns as it likes, its nose down.
    way=normalize(mix(way,vec3(g>.5?1.:-1.,-.3-.25*h,.6*sin(3.*id+.6*swift)),.9*smoothstep(.4,.9,school.w)));
    way=normalize(mix(way,out1,smoothstep(.0,.25,away)*step(course.w,1.1)));
    vec3 right=normalize(cross(way,vec3(0.,1.,0.))),rise=cross(right,way);
    norm=normalize(vec3(-.1*s,high>0.?sin(a)/.62*.3:0.,cos(a)));
    norm=norm.x*way+norm.y*rise+norm.z*right;
    // Over whoever lies there, never through: each keeps its own height above the back.
    vec3 c=school.xyz+seat*mix(1.,.55,school.w)+out1*2.7*away;
    float back=max(backs(c.xz),max(backs(c.xz+way.xz*size),backs(c.xz-way.xz*size)));
    float floor0=back+.5*size+.1+.3*fract(id*.5698);
    c.y=.5*(c.y+floor0+sqrt(sq(c.y-floor0)+.03));
    p=c+size*(q.x*way+q.y*rise+q.z*right);
    paint=vec3(s,sin(a)*high,id);
  `,
    {
      code: `uniform vec4 school,course,swum;varying vec3 norm;
        ${beatGLSL}
        ${backsGLSL}
        float scatter1(){return (1.-exp(-6.*course.w))*exp(-.75*course.w);}`,
      fragmentCode: normals + sun + 'varying vec3 norm;',
      fragment: `
      vec3 n=normalize(norm),v=normalize(cameraPosition-at);
      float s=paint.x,y=paint.y;
      vec3 c=mix(vec3(.02,.1,.72),vec3(.04,.32,1.),smoothstep(-.4,.4,y));
      float mark=smoothstep(.03,-.03,abs(y-.2+.5*sq(s-.1))-.07)*smoothstep(.62,.5,s);
      c=mix(c,vec3(.01,.01,.04),mark*.92);
      c=mix(c,vec3(1.,.72,.05),smoothstep(-.4,-.48,s));
      c=mix(c,vec3(1.,.72,.05),smoothstep(-.36,-.44,y)*.7);
      float eye=length(vec2(s-.74,y-.12));
      c=mix(c,vec3(.95),smoothstep(.1,.085,eye));
      c=mix(c,vec3(.01),smoothstep(.065,.05,eye));
      c=sunlit(c,n)+c*.18+vec3(.7,.9,1.)*.3*shine(n,v,24.);
      gl_FragColor=vec4(mix(c,vec3(.03,.33,.4),1.-exp(-.03*max(0.,distance(at,cameraPosition)-9.))),1.);
    `,
    },
  );
}

// The back of an animal: how high it stands at a place on the ground.
const girth = (x) => 1.62 * Math.max(x, 0) ** 0.52 * Math.max(1 - x, 0) ** 0.27;
function backAt([ax, ay, az, size], yaw, pitch, x, z) {
  const dx = (x - ax) / size,
    dz = (z - az) / size;
  const qx = cos(yaw) * dx - sin(yaw) * dz,
    qz = sin(yaw) * dx + cos(yaw) * dz;
  const dome = (r, h) => (Math.abs(r) < 1 ? h * Math.sqrt(1 - r * r) : -9);
  const r = girth((qx + 2.62) / 3.3);
  const over = Math.max(
    r > 0 ? dome(qz / (1.08 * r), 0.55 * r) : -9,
    dome(hypot((qx - 1.02) / 0.74, qz / 0.8), 0.47),
    // The brows.
    dome(hypot((qx - 1.12) / 0.4, (Math.abs(qz) - 0.56) / 0.27), 0.3) + 0.2,
  );
  return Math.max(ground, ay + size * (over - pitch * qx + 0.16 * qz));
}

// The walk of the crab as seen from a place on the back of the one it takes for
// a rock: seconds, along, across. After the fright it runs, or it stays where it
// is and is carried off.
// On the rare day it sets out earlier, from below the picture, so that it is
// seen to walk in and nobody finds it already there.
const approach = [-3.8, -4.6, 8.8];
const walk = [
  [0.8, -4.6, 2.4],
  [2.7, -2.1, 1.45],
  [3.1, -1.8, 1.3],
  [4.6, -0.95, 0.25],
  [5.1, -0.5, 0],
  [6, -0.2, 0.05],
];
// On the rare day the first two still lie where the crab would cut across, so
// it goes round behind them.
const round = walk.map((step, i) => (i === 1 ? [2.7, -2.95, 0.7] : i === 2 ? [3.1, -2.55, 0.55] : step));
export const fright = 6.1;
function trod(t, rides) {
  const path = rides ? round : walk;
  if (rides && t < walk[0][0]) {
    const k = clamp((t - approach[0]) / (walk[0][0] - approach[0]));
    return [mix(approach[1], walk[0][1], k), mix(approach[2], walk[0][2], k)];
  }
  let q = path[0].slice(1);
  for (let i = 1; i < path.length; i++) {
    const [a, ...from] = path[i - 1],
      [b, ...to] = path[i];
    if (t >= a) {
      const k = clamp((t - a) / (b - a));
      q = from.map((v, j) => mix(v, to[j], k));
    }
  }
  return q;
}
const land = [1.6, 1],
  exit = [6.4, 1.1];
export function crabAt(c, { place, yaw, pitch, x: x0, z: z0, side, rides = false, aside = 0 }, out) {
  const high = (x, z) => backAt(place, yaw, pitch, x, z);
  const at = (t) => {
    let q = walk[0].slice(1);
    let hop = 0;
    // Averaged over a moment, so that it speeds up and slows down.
    if (t < fright) q = [-0.25, 0, 0.25].map((d) => trod(t + d, rides)).reduce((a, b) => [a[0] + b[0] / 3, a[1] + b[1] / 3], [0, 0]);
    else if (rides) q = walk.at(-1).slice(1);
    else {
      const k = clamp((t - fright) / 0.75),
        run = clamp((t - fright - 1.25) / 1.3) ** 1.4;
      q = [
        mix(mix(walk.at(-1)[1], land[0], k), exit[0], run),
        mix(mix(walk.at(-1)[2], land[1], k), exit[1], run),
      ];
      hop = 4 * 0.95 * k * (1 - k);
    }
    // Always on the near side, whichever way the animal lies. It keeps to the
    // head when there is writing on the back.
    const x = x0 + side * (q[0] * 0.95 + aside * smooth(2.7, 4.6, t)),
      z = z0 + q[1] * 0.95;
    return [x, high(x, z), z, hop];
  };
  const e = 0.06;
  const [x, y, z, hop] = at(c),
    a = at(c - e),
    b = at(c + e);
  const vx = b[0] - a[0],
    vz = b[2] - a[2],
    speed = hypot(vx, vz) / (2 * e);
  let turn = speed > 0.05 ? Math.atan2(vz, vx) : 0;
  if (cos(turn) < 0) turn -= Math.sign(turn) * PI;
  const wide = 0.32;
  const up = (dx, dz) => high(x + wide * dx, z + wide * dz);
  const s = sin(turn),
    k = cos(turn);
  const steep = Math.atan2(up(k, s) - up(-k, -s), 2 * wide),
    nose = Math.atan2(up(-s, k) - up(s, -k), 2 * wide);
  // Once it has run, it stays where it got to; the scene takes it away unseen.
  const there = rides ? +(c > approach[0] && c < fright + 12) : +(c > walk[0][0]);
  // It goes crabwise, most of its face toward us.
  out.crab.set(x, there ? y + hop : -50, z, 0.2 * turn);
  // It sinks as it lands, and gathers itself before it runs.
  const squat = rides ? 0 : sin(PI * clamp((c - fright - 0.7) / 0.55));
  // The first of these, the way walked, is filled in by scuttle().
  out.gait.set(
    0,
    hop,
    smooth(fright - 0.05, fright + 0.15, c) * (rides ? 1 : 1 - smooth(fright + 1.3, fright + 1.8, c)),
    there,
  );
  out.tilt.set(clamp(-nose, -0.7, 0.7) * +(hop === 0), clamp(steep, -0.7, 0.7) * +(hop === 0), speed, squat);
}

// The shoal circles behind the scene. Now and then it comes down to graze.
export class Shoal {
  constructor(seat, gaits) {
    this.trail = gaits.travel({ size: 0.45, plane: 'xyz', turn: 2.6, limit: 25 });
    this.clock = null;
    this.covered = 0;
    this.at = [2, 1.2, -4.5];
    this.was = [2, 1.2, -4.5];
    this.pace = [1, 0, 0];
    this.bolt = 9;
    this.near = 0;
    this.phase = seat * TAU;
  }
  step(dt, t, goal) {
    this.was = this.at.slice();
    this.bolt += dt;
    const a = 0.2 * t + this.phase;
    const home = [4.6 * sin(a), 0.75 + 0.35 * sin(1.7 * a), -4.4 + 1.5 * cos(a)];
    this.near += ((goal ? 1 : 0) - this.near) * (1 - exp(-1.6 * dt));
    (goal ?? home).forEach((v, i) => {
      const step0 = clamp((v - this.at[i]) * (1 - exp(-1.3 * dt)), -2.6 * dt, 2.6 * dt);
      this.at[i] += step0;
      this.pace[i] += (step0 / dt - this.pace[i]) * (1 - exp(-3 * dt));
    });
  }
  // Each fish points where the shoal is really going, the camera's own travel
  // included, and beats its tail by the water covered.
  swim(u, clock) {
    const { x, y, z } = u.school.value,
      trail = this.trail;
    trail.move([x, y, z], clock - this.clock);
    this.clock = clock;
    this.covered += trail.distance;
    u.swum.value.y = this.covered;
    if (trail.free) return;
    const level = cos(trail.pitch);
    const course = u.course.value;
    course.set(level * cos(trail.heading), sin(trail.pitch), -level * sin(trail.heading), course.w);
  }
  read(fraction, eye, out) {
    const p = this.at.map((v, i) => mix(this.was[i], v, fraction));
    out.school.set(eye + p[0], p[1], p[2], this.near);
    const [x, y, z] = this.pace;
    out.course.set(x + Math.sign(x || 1) * 0.12, 0.5 * y, 0.8 * z, this.bolt + (fraction - 1) / 30);
  }
}
