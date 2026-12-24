import * as T from 'three';
import { additive, noCull, shader, uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { backdrop, batch, scatter, sheet, stageGLSL, studio } from './stage.js';
import { omens } from './dream.js';
import { Cocked } from './cocked.js';
import { pairs, tails } from './marble-lines.js';
import { Show, hung, large, plinth, stage } from './marble-show.js';
import { Sculpture, half, most } from './marble-wire.js';
import { writing } from './marbles-words.js';
import { Contact } from './contact.js';
import { flight as airtime, hung as leapt, landing } from './marble-presence.js';

const across = 1024,
  rows = most / across;
const strings = 7;
const f = (x) => x.toFixed(3);
// Paint of the right and of the left wall, light of either lamp, and what comes
// in through the window.
const coats = [
  [0x9a3c1e, 0x5a1640, 0xffd9a0, 0xffc2a4, 0xff6a20],
  [0x1f5c86, 0x7c1848, 0xc8ecff, 0xffc0b4, 0xff4a68],
  [0x3f6a34, 0x54248a, 0xffe6a8, 0xf0c4ff, 0xb050ff],
  [0xa8601a, 0x28348e, 0xffdc98, 0xc8d6ff, 0x3f6cff],
  [0x9c2a30, 0x125e6a, 0xffd2ac, 0xc0fff0, 0x2f9cff],
].map((set) => set.map((c) => new T.Color(c)));

// The corner of a room in the evening. Two lamps stand to the left and to the
// right of us, and each throws the shadow of the wire on one wall.
const roomGLSL = /* glsl */ `
uniform vec4 stand[${hung}],bent[${hung}]; // place and size; which wire, how bent, how far turned, how dim
uniform vec4 lamp;     // the light of either lamp, how large the shadows are on either wall
uniform vec4 mood;     // sway, a beat, the mobile, how far the light has drawn in
uniform vec3 paints[2],shines[2],pane;
uniform vec4 titleLight;
uniform vec4 jolt;     // after a landing: the give of the wire, the dip and rock of the table, the lamps
const float WALL=12.2,FOOT=${f(stage)};
// A point of a wall in the shadow of a point in the room: along the wall, up.
vec2 thrown(vec3 p,int side){
  float k=side==0?lamp.z:lamp.w;
  return vec2(side==0?p.x:p.z,p.y-FOOT)*k+vec2(0.,FOOT);
}
vec3 onWall(vec2 q,int side,float off){return side==0?vec3(q.x,q.y,-WALL+off):vec3(-WALL+off,q.y,q.x);}
float pool(vec2 q){
  q-=vec2(.8*mood.z,mix(5.7,10.6,mood.z)-1.6*mood.w);
  float r=length(q*mix(vec2(1.),vec2(.56,.58),mood.z))*(1.+.6*mood.w);
  return .1+.9*smoothstep(8.4,5.4,r)*(1.-.0055*r*r);
}
`;

const roomLook = /* glsl */ `
vec3 wall(vec2 q,int side,float stands){
  // Plaster, put on with a trowel.
  float strokes=fbm(q*vec2(.8,1.1)+(side==0?3.:41.)),fine=noise(q*vec2(17.,23.)+4.*strokes);
  float ridge=noise(vec2(q.x*2.3+3.*strokes,q.y*5.1-2.*strokes));
  vec3 paint=paints[side]*(.76+.36*strokes+.08*fine+.1*ridge);
  vec2 near_=(q-titleLight.xy)/vec2(titleLight.z+4.5,5.);
  float lifted=side==0?titleLight.w*exp(-dot(near_,near_)*dot(near_,near_)):0.;
  float bright=max(pool(q),.92*lifted),light=bright*(side==0?lamp.x:lamp.y);
  // Paper with a pattern, which the light of the lamp drowns.
  vec2 g=q*vec2(.62,.5);
  g.x+=.5*mod(floor(g.y),2.);
  vec2 leaf=fract(g)-.5;
  float round_=atan(leaf.x,leaf.y),far=length(leaf);
  float motif=smoothstep(.03,-.03,far-.27-.11*cos(4.*round_)*cos(8.*round_))-.8*smoothstep(.03,-.03,far-.12-.05*cos(4.*round_));
  paint*=1.+.34*motif*(1.-.86*smoothstep(.2,.75,bright));
  // The table stands in the light as well: the animals stand on its shadow.
  float k=side==0?lamp.z:lamp.w,wide=${f(plinth)}*k;
  float table=smoothstep(wide+.09,wide-.09,abs(q.x))*smoothstep(FOOT+.05,FOOT-.05,q.y);
  light*=1.-.88*table*stands;
  vec3 c=paint*(shines[side]*light+vec3(.075,.065,.085));
  // Light that the other wall gives back, and the dark of the corner.
  float d=q.x+WALL;
  c+=paint*shines[1-side]*.1*exp(-.16*d);
  c*=1.-.42*exp(-1.1*d);
  // A picture rail.
  c*=1.-.5*bell((q.y-22.6)*5.);
  if(q.y>22.75&&q.y<23.2)c+=vec3(.5,.27,.1)*(.06+.5*light)*bell((q.y-23.)*9.);
  // A skirting board.
  if(q.y<.82){
    float edge=smoothstep(.82,.79,q.y),bead_=bell((q.y-.72)*40.);
    vec3 wood=vec3(.2,.085,.04)*(.7+.5*noise(vec2(q.x*1.5,q.y*24.)));
    c=mix(c,wood*(.16+light*shines[side]*(.7+1.6*bead_)),edge);
  }
  return c*(1.-.35*exp(-5.*q.y));
}
vec3 room(vec3 o,vec3 d,float stands){
  float a=d.z<0.?(-WALL-o.z)/d.z:1e9,b=d.x<0.?(-WALL-o.x)/d.x:1e9,t=min(a,b);
  vec3 p=o+d*min(t,400.);
  return a<b?wall(p.xy,0,stands):wall(p.zy,1,stands);
}
`;

const wireGLSL = /* glsl */ `
uniform highp sampler2D wire;
uniform float tail[${2 * pairs.length}];
uniform vec2 leans; // of either animal toward the other
uniform vec2 coil; // how hard the spring is pressed before a moment, and how high they leap
vec4 cell(int slot,int i,int k){return texelFetch(wire,ivec2(i&${across - 1},(2*slot+k)*${rows}+(i>>10)),0);}
// Both animals dance, each to its own step. A push along x is seen on the one
// wall only, a push along z on the other.
vec3 dance(vec3 p,vec2 s,int slot){
  float h=p.y*${f(0.5 / half)}+.5,t=mood.x,g=${f(half)};
  float jump=.5+.5*mood.y;
  p.x+=g*h*(.11*sin(t)*h+.045*sin(4.6*h-1.9*t))*(.5+jump);
  p.z+=g*h*(.11*sin(1.31*t+2.)*h+.045*sin(4.1*h+1.7*t))*(.5+jump);
  vec2 far=vec2(tail[2*slot],tail[2*slot+1]);
  vec2 w=max(vec2(0.),1.-s/max(far,vec2(1e-4)));
  w*=w*step(vec2(1e-3),far);
  // Both look the way that is less: the one along x, the other along z.
  float bow=max(0.,h);
  p.xz-=g*.62*leans*bow*bow;
  p.x+=g*.3*w.x*sin(1.7*t+3.*s.x/max(far.x,.01));
  p.z+=g*.3*w.y*sin(1.45*t+1.+3.*s.y/max(far.y,.01));
  p.y+=.05*mood.y*(h*2.-1.)*g*.5;
  p.y+=${f(leapt / 1.5)}*1.5*coil.y;
  p.y=(p.y+g)*(1.+jolt.x)-g;
  p.xz*=1.-.35*jolt.x;
  return p;
}
vec3 bend(int k,int i){
  i=clamp(i,0,${most - 1});
  int slot=int(bent[k].x+.5);
  float u=float(i)/${f(most - 1)},q=bent[k].y;
  // How much of a spring it is here. It winds up from one end and unwinds from
  // the same.
  float w=q<1.?clamp(q*1.7-.7*u,0.,1.):1.-clamp((q-1.)*1.7-.7*u,0.,1.);
  w=w*w*(3.-2.*w);
  vec3 p=vec3(0.);
  if(w<1.)p=dance(cell(slot,i,0).xyz,cell(slot,i,1).xy,slot);
  if(w>0.){
    float a=tau*14.*u+bent[k].z+.5*mood.x,r=1.3+.12*sin(4.*u*tau-mood.x);
    vec3 c=vec3(r*cos(a),${f(half)}*(1.9*u-1.)+.07*mood.y*sin(20.*u-3.*mood.x),r*sin(a));
    // Pressed down it grows broad.
    c.y=mix(c.y,(c.y+${f(half)})*.36-${f(half)},coil.x);
    c.xz*=1.+.45*coil.x;
    // On the way from the one to the other it swings out.
    p=mix(p,c,w)*(1.+.1*sin(pi*w));
  }
  return p;
}
vec3 stood(int k,vec3 p){
  float a=bent[k].z,c=cos(a),s=sin(a);
  return stand[k].xyz+stand[k].w*vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
}
`;

export const marbles = gradual(function* (models, seed) {
  const w = studio(models, seed, 'marbles', { bloom: 0.1, exposure: 1 });
  w.palette(
    [0xff4a3a, 0xffb430, 0x2fc4e0],
    [0x3fa8ff, 0xf0508c, 0xffc040],
    [0x34d8a8, 0x5a7dff, 0xff8a58],
    [0xffc030, 0xff5a48, 0x9a6cff],
  );
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coat = Math.floor(coats.length * w.rng());
  yield;
  const show = new Show(w.design, w.rng, still);
  const u = w.uniforms;
  const omen = omens(w, {
    rest: 46,
    first: 19,
    rise: 3.2,
    hold: 11.4,
    fall: 3.4,
    // The mobile waits while the wall is written on.
    ready: () => ['live', 'spin', 'after'].includes(show.act) && u.wordsTake.value.z <= 0,
  });
  const data = new Float32Array(4 * across * rows * 2 * pairs.length),
    looks = [],
    noses = [];
  for (const [i, [a, b]] of pairs.entries()) {
    yield;
    const it = new Sculpture(a, b);
    data.set(it.points, 8 * most * i);
    data.set(it.marks, 8 * most * i + 4 * most);
    looks.push(...it.eyes.map((p) => new T.Vector3(...p)));
    noses.push(new T.Vector4(...it.noses.flat()));
  }
  const map = new T.DataTexture(data, across, rows * 2 * pairs.length, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  const list = (n, C = T.Vector4) => uniform(Array.from({ length: n }, () => new C()));
  Object.assign(u, {
    wire: uniform(map),
    tail: uniform(Float32Array.from(pairs.flat(), (name) => tails[name] ?? 0)),
    looks: uniform(looks),
    noses: uniform(noses),
    leans: uniform(new T.Vector2()),
    coil: uniform(new T.Vector2()),
    ball: uniform(new T.Vector4()),
    thrower: uniform(1),
    jolt: uniform(new T.Vector4()),
    perch: uniform(new T.Vector2()),
    stand: list(hung),
    bent: list(hung),
    lamp: uniform(new T.Vector4(1, 1, large, large)),
    mood: uniform(new T.Vector4()),
    paints: list(2, T.Color),
    shines: list(2, T.Color),
    pane: uniform(new T.Color()),
    knots: list(2 * strings, T.Vector3),
  });
  const { dispose } = w;
  w.dispose = () => {
    map.dispose();
    w.touch.dispose();
    dispose?.call(w);
  };
  // Before a moment both animals wind up into springs, the light draws in round
  // them and they are pressed flat. On the stroke they spring open as other
  // animals, larger than before. A passage brings back its own.
  const cue = new Cocked();
  const touch = (w.touch = new Contact(models, seed, w.uniforms));
  let coiled = 0, // how much of a spring
    dark = 0,
    next = 0; // which animals come of it
  w.simulations.push((dt, air) => {
    const { foresight: f } = w;
    show.step(dt, {
      // And while they enjoy what came of it.
      hold: cue.waits || (cue.power > 0 && cue.age < 3),
      still: f.calm ? 0 : f.pause[1],
      titled: w.inscription.live || w.inscription.due,
      beat: air.justBeat,
      punch: w.meter.response.punch,
      level: air.level,
      rare: omen.value.y,
      coiled,
      sprung: cue.power > 0 && cue.age < 0.3,
    });
  });
  w.simulations.push((dt, air, t) => touch.step(t, w.foresight.calm));
  yield;
  backdrop(
    w,
    /* glsl */ `
    ${roomGLSL}
    ${roomLook}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 o=cameraPosition,d=ray;
      float t=d.y<0.?-o.y/d.y:1e9;
      vec3 p=o+d*t,c;
      if(d.y<0.&&p.x>-WALL&&p.z>-WALL){
        // Oiled boards.
        vec2 q=vec2(p.z,p.x)*.72;
        float board=floor(q.y),lot=hash21(vec2(board,7.));
        q.x+=9.*lot;
        float butt=floor(q.x/6.),tone=hash21(vec2(board,butt));
        float grain=fbm(vec2(q.x*.9+20.*tone,q.y*9.));
        float rings_=noise(vec2(q.x*.5+tone*30.,q.y*21.+3.*grain));
        vec3 wood=mix(vec3(.33,.14,.055),vec3(.5,.25,.1),tone)*(.55+.6*grain+.28*rings_);
        float e=abs(fract(q.y)-.5),g=abs(fract(q.x/6.)-.5)*6.;
        wood*=1.-.75*max(smoothstep(.478,.496,e),smoothstep(2.985,2.998,g));
        // Lit by the walls, dark under the table.
        float walls=exp(-.13*(p.z+WALL))*lamp.x+exp(-.13*(p.x+WALL))*lamp.y;
        float r=length(p.xz);
        c=wood*vec3(1.,.8,.62)*(.13+.42*walls)*(1.-.8*smoothstep(${f(plinth + 1.1)},${f(plinth - 0.4)},r));
        vec3 m=vec3(d.x,-d.y,d.z);
        m.xz+=.02*vec2(noise(q*vec2(2.,30.))-.5,noise(q*vec2(3.,20.)+5.)-.5);
        // A round rug in the colors of the two walls.
        float turned=atan(p.z,p.x),ring_=r/6.4;
        if(r<6.6){
          float petals=cos(12.*turned),weave=.8+.4*noise(vec2(turned*r*7.,r*26.));
          vec3 pale=mix(paints[0],vec3(.75,.6,.42),.55),deep_=paints[1]*.32;
          float line_=smoothstep(.02,.008,abs(ring_-.94))+smoothstep(.018,.006,abs(ring_-.66))+smoothstep(.05,.03,abs(ring_-.8-.055*petals))+smoothstep(.02,.008,abs(ring_-.8+.09*cos(24.*turned)*.5));
          vec3 rug=mix(ring_>.66?deep_:deep_*.7+paints[0]*.05,pale,.75*min(1.,line_))*weave;
          float lie=smoothstep(6.5,6.36,r);
          c=mix(c*(1.-.45*smoothstep(6.6,6.4,r)),rug*(.1+.42*walls)*(1.-.7*smoothstep(${f(plinth + 1.1)},${f(plinth - 0.4)},r)),lie);
          grain*=1.-.9*lie;
        }
        // What is left of the day falls in through a window behind us.
        vec2 w_=turn(-.32)*(p.xz-vec2(3.6,6.));
        w_.x+=.25*w_.y;
        vec2 cell_=abs(fract(w_/vec2(1.5,1.9)+.5)-.5)*vec2(1.5,1.9);
        float open=smoothstep(2.3,2.2,abs(w_.x))*smoothstep(3.9,3.7,abs(w_.y))*smoothstep(.02,.1,min(.75-cell_.x,.95-cell_.y));
        c+=(c*5.+.012)*pane*open*(1.-.8*smoothstep(${f(plinth + 0.6)},${f(plinth - 0.2)},r));
        c+=room(vec3(p.x,0.,p.z),m,.3)*(.09+.5*pow(1.-sat(-d.y),5.))*(.6+.5*grain);
      }else c=room(o,d,1.);
      c*=1.-.2*dot(xy,xy)*.35;
      return c+(hash21(gl_FragCoord.xy)-.5)*.0018;
    }`,
  );
  table(w);
  yield;
  const wires = [wireOf(w), shadowOf(w, 0), shadowOf(w, 1)];
  const cords = [cord(w), cordShadow(w)];
  yield;
  footlights(w);
  eyes(w);
  ball(w);
  dust(w);
  const land = landing(w, touch);
  writing(w, show);
  w.updates.push((_, k) => {
    const f = w.foresight;
    const struck = cue.step(f);
    // All springs look alike, so the animals change unseen.
    if (struck && coiled > 0.9) show.become(next);
    const now = show.read(k);
    const { dt, age } = cue;
    if (cue.waits) {
      next = f.pick('marbles', pairs.length);
      if (next === show.slot()) next = (next + 1) % pairs.length;
    }
    const loose = cue.power > 0 && age < 1.5;
    const want = loose ? 0 : (1 - now.mobile) * Math.min(1, 1.4 * cue.amp) * smooth(0.02, 0.4, cue.p);
    // It opens at once; a withdrawn promise only lets the want sink, and so it.
    coiled =
      want < coiled
        ? Math.max(want, coiled - dt / (f.calm ? 1.2 : 0.75))
        : coiled + (want - coiled) * -Math.expm1(-dt * 6);
    dark += (coiled - dark) * -Math.expm1(-dt * 6);
    if (coiled < 0.001) coiled = 0;
    if (dark < 0.001) dark = 0;
    const flung = loose ? cue.calm * cue.power : 0;
    const hop = Math.min(1, age / airtime);
    const pop =
      cue.power > 0 && age < 4.5
        ? cue.calm * Math.min(1.4, cue.power) * smooth(0, 0.8, age) * smooth(4.5, 2.6, age)
        : 0;
    const high = Math.min(1.3, flung);
    u.coil.value.set(coiled * cue.calm * smooth(0.45, 0.97, cue.p), 4 * hop * (1 - hop) * high);
    const poses = show.poses(now, coiled);
    poses.forEach(({ at, size, slot, bend, turn, dim }, i) => {
      u.stand.value[i].set(at[0], at[1] + u.jolt.value.y * (1 - now.mobile), at[2], size);
      u.bent.value[i].set(slot, bend, turn, dim);
    });
    for (let i = poses.length; i < hung; i++) u.stand.value[i].set(0, -90, 0, 0);
    for (const mesh of wires) mesh.geometry.instanceCount = poses.length;
    // Every pair has its own evening.
    const [old, coat_] = [show.index - 1, show.index].map(
      (i) => coats[(coat + i + coats.length) % coats.length],
    );
    const dry = smooth(0.35, 0.65, now.paint);
    // The lamps go down for it.
    const down = 1 - 0.85 * smooth(0, 0.35, now.paint) * smooth(1, 0.65, now.paint);
    [...u.paints.value, ...u.shines.value, u.pane.value].forEach((c, i) =>
      c.copy(old[i]).lerp(coat_[i], dry),
    );
    u.leans.value.set(now.lean, now.lean2);
    u.ball.value.set(now.toss, now.high, now.shown > 0 ? 1 : 0, now.lift);
    u.perch.value.set(now.perch, now.squash);
    land(age, flung);
    u.jolt.value.x += now.jar;
    u.jolt.value.y += 1.5 * now.jar;
    u.thrower.value = show.holder ? 1 : -1;
    const lines = show.lines(poses, now.mobile);
    lines.forEach((line, i) => line.forEach((p, j) => u.knots.value[2 * i + j].set(...p)));
    for (const mesh of cords) mesh.visible = lines.length > 0;
    const drift = still ? 0 : w.movement.pose[4] + 0.6 * Math.sin(0.13 * w.time);
    const { eye, at, fov, far } = show.camera(now, 1.778 / w.camera.aspect, drift);
    w.camera.near = Math.max(0.2, far - 40);
    w.camera.far = far + 70;
    w.look(eye, at, fov);
    w.focus = far;
    w.aperture = 0;
    // Who stands at a lamp sees no shadow: the wire is in front of all of it.
    u.lamp.value.set(
      down * (1 + 0.09 * now.bob),
      down * (1 + 0.09 * now.bob),
      mix(large, 1, now.lampA) * (1 + 0.1 * pop),
      mix(large, 1, now.lampB) * (1 + 0.1 * pop),
    );
    u.mood.value.set(now.sway, now.bob, now.mobile, dark);
  });
  return w;
});

// Brass wire as thick as a finger.
function wireOf(w) {
  const sides = 9;
  const g = tube(most, sides);
  const mesh = noCull(
    g,
    shader(
      w.uniforms,
      /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      ${wireGLSL}
      varying vec3 at,nn;
      varying float along_;
      void main(){
        int k=gl_InstanceID,i=gl_VertexID/${sides};
        float a=float(gl_VertexID%${sides})*tau/${f(sides)};
        vec3 p=stood(k,bend(k,i)),way=stood(k,bend(k,i+1))-stood(k,bend(k,i-1));
        way=normalize(way+vec3(0.,1e-6,0.));
        // Round, and turned to us, so it never twists.
        vec3 b=cross(way,normalize(cameraPosition-p));
        b/=max(length(b),1e-3);
        nn=b*cos(a)+cross(b,way)*sin(a);
        float ends=min(float(i),${f(most - 1)}-float(i));
        at=p+nn*.088*pow(stand[k].w,.6)*sqrt(min(1.,ends*.1+.0));
        along_=float(i)/${f(most - 1)};
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
      }`,
      /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      varying vec3 at,nn;
      varying float along_;
      vec3 around(vec3 r){
        // What a polished thing sees here: two lamps, two walls, the boards.
        vec3 c=mix(vec3(.13,.05,.02),vec3(.3,.17,.09),smoothstep(-.35,.2,r.y));
        c+=paints[0]*.55*sat(-r.z)+paints[1]*.55*sat(-r.x);
        c=mix(c,vec3(.08,.05,.05),smoothstep(.45,.9,r.y));
        c+=vec3(1.,.93,.78)*(5.*lamp.x*smoothstep(.93,.985,r.z)+5.*lamp.y*smoothstep(.93,.985,r.x));
        c+=vec3(1.,.8,.55)*.8*bell(7.*(r.y-.62));
        return c;
      }
      void main(){
        vec3 n=normalize(nn),v=normalize(cameraPosition-at),r=reflect(-v,n);
        float nv=sat(dot(n,v));
        vec3 brass=mix(vec3(1.,.63,.24),vec3(1.,.8,.5),pow(1.-nv,3.));
        float lit=.55*sat(n.z)+.55*sat(n.x)+.2*sat(n.y);
        vec3 c=brass*(around(r)*.95+.2*lit)*(.55+.45*smoothstep(0.,.55,nv));
        // Drawn wire has fine marks along it.
        c*=.93+.14*noise(vec2(along_*2600.,9.*atan(n.y,n.x)));
        // A note runs along it as a glint.
        float glint=0.;
        for(int k=0;k<3;k++)glint+=bell((fract(along_-.07*clock+float(k)/3.)-.5)*46.)*lightBand(k*4+1);
        c+=vec3(1.,.6,.2)*glint*.5*(.3+nv);
        gl_FragColor=vec4(c,1.);
      }`,
      { side: T.FrontSide },
    ),
    3,
  );
  mesh.material.side = T.DoubleSide;
  w.scene.add(mesh);
  return mesh;
}

// A tube of n rings with so many corners each.
function tube(n, sides) {
  const index = [];
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j,
        b = i * sides + ((j + 1) % sides);
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(3 * n * sides), 3));
  g.setIndex(index);
  g.instanceCount = 1;
  return g;
}
// The darkest of all that fall on a spot counts, so that a wire bent back along
// itself throws one shadow and not two.
const shade = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendEquation: T.MinEquation,
  blendSrc: T.OneFactor,
  blendDst: T.OneFactor,
  side: T.DoubleSide,
};
const shadeGLSL = /* glsl */ `
vec4 dark(float a){return vec4(mix(vec3(1.6),vec3(.034,.02,.017),a),1.);}`;

// Its shadow on a wall, as if drawn with a broad pen.
function shadowOf(w, side) {
  const sides = 8;
  const mesh = noCull(
    tube(most, sides),
    shader(
      w.uniforms,
      /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      ${wireGLSL}
      varying float edge,soft;
      void main(){
        int k=gl_InstanceID,i=gl_VertexID/${sides};
        float a=float(gl_VertexID%${sides})*tau/${f(sides)};
        vec3 p=stood(k,bend(k,i)),way=stood(k,bend(k,i+1))-stood(k,bend(k,i-1));
        way=normalize(way+vec3(0.,1e-6,0.));
        vec3 b=cross(way,${side ? 'vec3(1.,0.,0.)' : 'vec3(0.,0.,1.)'});
        b/=max(length(b),.05);
        vec2 q=${side ? 'way.zy' : 'way.xy'};
        float nib=mix(.075,.15,abs(dot(q/max(length(q),.05),vec2(.62,.78))));
        nib=mix(.09,nib,smoothstep(.1,.7,length(q)))*(1.-.3*smoothstep(.5,0.,abs(bent[k].y-1.)));
        float ends=sqrt(min(1.,min(float(i),${f(most - 1)}-float(i))*.1));
        soft=bent[k].w;
        p+=(b*cos(a)+cross(b,way)*sin(a))*nib*(1.+soft+.25*mood.z)*pow(stand[k].w,.75)*ends;
        edge=abs(cos(a));
        vec2 at=thrown(p,${side});
        gl_Position=projectionMatrix*viewMatrix*vec4(onWall(at,${side},.03),1.);
        if(at.x<-WALL+.05)gl_Position=vec4(0.,0.,9.,1.);
      }`,
      /* glsl */ `
      varying float edge,soft;
      uniform vec3 paints[2],shines[2];
      ${shadeGLSL}
      void main(){
        float a=smoothstep(1.,mix(.74,.1,soft),edge);
        // A faint one is the wall in a darker shade.
        vec3 faint=paints[${side}]*shines[${side}]*mix(1.25,.55,a);
        gl_FragColor=vec4(mix(dark(a).rgb,faint,soft),1.);
      }`,
      shade,
    ),
    1,
  );
  w.scene.add(mesh);
  return mesh;
}

// The rods and threads of the mobile, and their shadows.
function cord(w) {
  return batch(
    w,
    new T.CylinderGeometry(1, 1, 1, 8, 1, true),
    strings,
    /* glsl */ `
    vec3 a=knots[2*idx],b=knots[2*idx+1],y=b-a;
    float l=max(length(y),1e-3);
    y/=l;
    vec3 x=normalize(cross(y,vec3(.31,.2,.93))),z=cross(x,y);
    bool rod=idx==3||idx==4;
    nn=x*position.x+z*position.z;
    p=mix(a,b,position.y+.5)+nn*(rod?.075:.022);
  `,
    {
      order: 3,
      code: `uniform vec3 knots[${2 * strings}];varying vec3 nn;`,
      fragmentCode: 'varying vec3 nn;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn);
    float lit=sat(n.z)+sat(n.x);
    gl_FragColor=vec4(vec3(1.,.62,.26)*(.12+.5*lit+1.6*pow(sat(n.x*.7+n.z*.7),20.)),1.);
  `,
    },
  );
}
function cordShadow(w) {
  return sheet(
    w,
    2 * strings,
    1,
    1,
    /* glsl */ `
    int line_=idx/2,wall_=idx%2;
    vec2 a=thrown(knots[2*line_],wall_),b=thrown(knots[2*line_+1],wall_),way=b-a;
    way/=max(length(way),1e-3);
    bool rod=line_==3||line_==4;
    vec2 q=mix(a,b,st.y)+vec2(-way.y,way.x)*(2.*st.x-1.)*(rod?.12:.075);
    p=onWall(q,wall_,.028);
    alpha=1.;
  `,
    {
      order: 1,
      code: roomGLSL + `uniform vec3 knots[${2 * strings}];`,
      fragmentCode: shadeGLSL,
      fragment: 'gl_FragColor=dark(smoothstep(1.,.5,abs(2.*st.x-1.)));',
      material: shade,
    },
  );
}

// A turntable of walnut with a brass rim, studs and all.
function table(w) {
  const outline = [
    [0, 1],
    [0.965, 1],
    [0.985, 0.985],
    [1, 0.95],
    [1, 0.8],
    [0.975, 0.77],
    [0.95, 0.75],
    [0.93, 0.7],
    [0.9, 0.4],
    [0.92, 0.2],
    [0.98, 0.12],
    [1, 0.08],
    [1, 0],
  ].map(([r, y]) => new T.Vector2(r * plinth, y * stage));
  const points = [];
  outline.forEach((p, i) => {
    // Corners stay corners.
    if (i) points.push(p.clone().lerp(outline[i - 1], 0.02));
    points.push(p);
  });
  const g = new T.LatheGeometry(points, 96);
  batch(
    w,
    g,
    1,
    /* glsl */ `
    nn=normal;own=position;
    p.y+=(jolt.y+jolt.z*p.x)*position.y/FOOT;
  `,
    {
      order: 0,
      code: roomGLSL + 'varying vec3 nn,own;',
      fragmentCode: roomGLSL + 'varying vec3 nn,own;',
      fragment: /* glsl */ `
    vec3 n=normalize(cross(dFdx(at),dFdy(at))),v=normalize(cameraPosition-at);
    n=normalize(mix(n,normalize(nn),n.y>.9?0.:.85));
    if(dot(n,v)<0.)n=-n;
    vec3 r=reflect(-v,n);
    float a=atan(own.z,own.x)+bent[0].z,h=own.y/FOOT,rad=length(own.xz);
    bool top=n.y>.9;
    float grain=top?fbm(turn(bent[0].z)*own.xz*vec2(1.,7.)+3.):fbm(vec2(a*2.,h*9.));
    vec3 wood=vec3(.3,.125,.055)*(.55+.9*grain);
    float lit=.1+.62*(sat(n.z)*lamp.x+sat(n.x)*lamp.y)+.16*sat(n.y);
    vec3 c=wood*vec3(1.,.85,.66)*lit;
    vec3 shine=vec3(1.,.85,.6)*(pow(sat(r.z),30.)+pow(sat(r.x),30.));
    c+=shine*.22;
    // The rim, and a stud at every quarter that shows how far it has turned.
    float rim=smoothstep(.785,.8,h)*smoothstep(.96,.945,h)*float(!top);
    float inlay=top?smoothstep(.05,.03,abs(rad-${f(plinth * 0.86)})):0.;
    float stud=top?smoothstep(.17,.13,length(vec2(rad-${f(plinth * 0.7)},(fract(a/(.5*pi))-.5)*.5*pi*rad))):0.;
    float metal=max(max(rim,inlay),stud);
    vec3 brass=vec3(.86,.48,.16)*(.1+.42*lit+.8*shine+.06*noise(vec2(a*90.,h*3.)));
    c=mix(c,brass,metal);
    // Under the wire it is darker.
    if(top)c*=.62+.38*smoothstep(0.,2.6,rad);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
}

// The two lamps, on the floor to either side of us, each before its own wall.
function footlights(w) {
  const outline = [
    [0, -0.9],
    [0.42, -0.86],
    [0.6, -0.6],
    [0.62, 0.35],
    [0.7, 0.4],
    [0.7, 0.55],
    [0.62, 0.6],
    [0.56, 0.42],
    [0, 0.36],
  ].map(([r, y]) => new T.Vector2(r, y));
  const place = /* glsl */ `
    float to=idx==0?0.:1.;
    vec3 seat=mix(vec3(-1.,.8,9.3),vec3(9.3,.8,-1.),to);
    // Out of the way of whoever goes to stand there, it slides off along the
    // boards. A landing makes it hop.
    float aside=sat((${large}-(to<.5?lamp.z:lamp.w))/${f(large - 1)});
    seat-=mix(vec3(10.6,0.,0.),vec3(0.,0.,10.6),to)*aside*aside*(3.-2.*aside);
    seat.y+=jolt.w;
    // From along the axis of the can to across the room and a little up.
    vec3 ahead=normalize(mix(vec3(.06,.34,-1.),vec3(-1.,.34,.06),to)),x=normalize(cross(ahead,vec3(0.,1.,0.))),up=cross(x,ahead);
  `;
  batch(
    w,
    new T.LatheGeometry(outline, 40),
    2,
    /* glsl */ `
    ${place}
    p=seat+(x*position.x+ahead*position.y+up*position.z)*.8;
    nn=x*normal.x+ahead*normal.y+up*normal.z;
    own=vec3(position.y,length(position.xz),to);
  `,
    {
      code: roomGLSL + 'varying vec3 nn,own;',
      fragmentCode: roomGLSL + 'varying vec3 nn,own;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at);
    if(dot(n,v)<0.)n=-n;
    vec3 light=mix(shines[0],shines[1],own.z);
    float lens=smoothstep(.57,.55,own.y)*step(.2,own.x),rim=pow(1.-sat(dot(n,v)),3.);
    vec3 c=vec3(.025,.022,.028)+light*(.1*sat(-n.z-n.x)+.3*rim)+vec3(.5,.3,.12)*smoothstep(.36,.4,own.x)*(.15+.8*pow(sat(n.y),3.));
    c=mix(c,light*2.6,lens);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  // The air before each of them.
  sheet(
    w,
    2,
    1,
    1,
    /* glsl */ `
    ${place}
    float k=st.y;
    vec3 along=ahead,side=normalize(cross(along,cameraPosition-seat));
    p=seat+along*(.4+7.*k)+side*(2.*st.x-1.)*(.5+2.3*k);
    paint=mix(shines[0],shines[1],to);
    alpha=.1+.03*mood.y;
  `,
    {
      order: 4,
      code: roomGLSL,
      material: additive,
      fragment:
        'float x=2.*st.x-1.;gl_FragColor=vec4(paint,alpha*sq(1.-x*x)*sq(1.-st.y)*smoothstep(0.,.03,st.y));',
    },
  );
}

const eyeGLSL = /* glsl */ `
${roomGLSL}
${wireGLSL}
uniform vec3 looks[${2 * pairs.length}];
// Two for each sculpture. xyz, radius.
vec4 eye(int n){
  int k=n/2,slot=int(bent[k].x+.5);
  float q=bent[k].y,there=q<1.?smoothstep(.12,0.,q):smoothstep(1.85,2.,q);
  return vec4(stood(k,dance(looks[2*slot+n%2],vec2(.5),slot)),.17*there*stand[k].w);
}
`;

// Eyes of black glass, and on the walls a dark dot for each.
function eyes(w) {
  batch(
    w,
    new T.SphereGeometry(1, 28, 18),
    2 * hung,
    /* glsl */ `
    vec4 b=eye(idx);
    nn=normal;
    p=b.w>.001?b.xyz+position*b.w:vec3(0.,-99.,0.);
  `,
    {
      order: 3,
      code: eyeGLSL + 'varying vec3 nn;',
      fragmentCode: 'varying vec3 nn;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at),r=reflect(-v,n);
    vec3 spark=vec3(1.,.95,.85)*(2.4*smoothstep(.93,.97,dot(r,normalize(vec3(.4,.72,.56))))+.35*smoothstep(.7,.95,r.x));
    gl_FragColor=vec4(vec3(.03,.02,.025)+vec3(.5,.33,.22)*pow(1.-sat(dot(n,v)),2.5)+spark,1.);
  `,
    },
  );
  sheet(
    w,
    4 * hung,
    1,
    1,
    /* glsl */ `
    int n=idx/2,wall_=idx%2,k_=n/2;
    vec4 b=eye(n);
    vec2 c=thrown(b.xyz,wall_);
    // Of the two eyes only one belongs to the animal on this wall.
    int whose=(int(floor(bent[k_].z/(.5*pi)+.5))+wall_)%2;
    p=onWall(c+(st*2.-1.)*b.w*(wall_==0?lamp.z:lamp.w)*1.35,wall_,.04);
    if(b.w<=.001||c.x<-WALL+.4||n%2!=whose)p=vec3(0.,-99.,0.);
    alpha=1.-smoothstep(0.,.5,bent[k_].w);
  `,
    {
      order: 2,
      code: eyeGLSL,
      fragment:
        'float a=alpha*smoothstep(1.,.85,length(st*2.-1.));gl_FragColor=vec4(vec3(.034,.02,.017)*a,a);',
      material: over,
    },
  );
}
const over = {
  transparent: true,
  depthWrite: false,
  blending: T.CustomBlending,
  blendSrc: T.OneFactor,
  blendDst: T.OneMinusSrcAlphaFactor,
};

// The ball the two shadows play with. It lies on a nose, flies to the corner,
// and comes out of the corner on the other wall. Behind it, where it was.
function ball(w) {
  const trail = 9;
  sheet(
    w,
    trail,
    1,
    1,
    /* glsl */ `
    float late=float(${trail - 1}-idx),slot_=bent[0].x;
    int slot=int(slot_+.5),quarter=int(floor(bent[0].z/(.5*pi)+.5))%2;
    vec4 n=noses[slot];
    // A nose is a point of a drawing: anywhere along the light will do.
    vec3 a=stood(0,dance(vec3(n.x,n.y,0.),vec2(.5),slot)),b=stood(0,dance(vec3(0.,n.w,-n.z),vec2(.5),slot));
    int first=quarter;
    vec2 q0=thrown(a,first),q1=thrown(b,1-first);
    // Along both walls, with the corner in the middle.
    float s0=(q0.x+WALL)*(first==0?1.:-1.),s1=(q1.x+WALL)*(first==0?-1.:1.);
    float flying=smoothstep(0.,.12,ball.y),t=ball.x,h=ball.y;
    // Where it was a moment ago, by the same path.
    float back=.028*late*thrower;
    t=clamp(t-back,0.,1.);h=4.*t*(1.-t);
    float s=mix(s0,s1,t),y=mix(q0.y,q1.y,t)+3.3*h+.62;
    float away=mix(sign(s0),sign(s1),step(.5,t));
    // On the nose, not in the face.
    s-=.3*away*(1.-h);
    // While the wire is a spring the ball lies on top of it, and goes down with it.
    float sprung=smoothstep(0.,.7,perch.x);
    s=mix(s,sign(thrower>0.?s1:s0)*WALL,sprung);
    float top=stand[0].y+stand[0].w*${f(half)}*mix(.9,-.32,coil.x);
    y=mix(y,thrown(vec3(0.,top,0.),s>0.?0:1).y+.62,sprung);
    int side=s>0.?0:1;
    float r=.74*ball.z*(late>0.?flying*(1.-.085*late):1.+.1*mood.y);
    vec2 c=vec2(abs(s)-WALL,y+ball.w);
    // Pressed flat where it strikes, and broad.
    float flat_=late>0.?0.:perch.y;
    p=onWall(c+(st*2.-1.)*r*1.25*vec2(1.+flat_,1.-flat_)-vec2(0.,r*flat_),side,.05+.002*id);
    if(r<.01)p=vec3(0.,-99.,0.);
    paint=vec3(s,late,side);
    alpha=late>0.?.3*(1.-late/${trail}.):1.;
  `,
    {
      order: 2,
      code: roomGLSL + wireGLSL + `uniform vec4 noses[${pairs.length}],ball;uniform float thrower;uniform vec2 perch;`,
      material: over,
      fragment: /* glsl */ `
    vec2 q=(st*2.-1.)*1.25;
    float r=length(q);
    vec3 warm=mix(dye[2],vec3(1.,.95,.75),.35);
    if(paint.y>.5){
      float a=alpha*smoothstep(1.,.3,r);
      gl_FragColor=vec4(warm*a*1.2,a*.35);
    }else{
      // Light that went through a glass marble: a dark rim, a ribbon of color
      // that rolls, a bright heart.
      vec2 e=turn(-1.6*paint.x)*q;
      float ribbon=bell((e.x+.35*sin(3.2*e.y))*3.2),inside=smoothstep(1.,.9,r);
      vec3 c=mix(warm*1.05,dye[0]*1.1,ribbon*.9)*(.72+.5*(1.-r*r));
      c+=vec3(1.,.96,.85)*.9*bell(length(q-vec2(-.3,.34))*4.2);
      c*=1.-.8*smoothstep(.76,.95,r);
      float halo=.3*exp(-2.6*max(0.,r-.9)*4.)*smoothstep(1.25,1.,r);
      gl_FragColor=vec4(c*inside+warm*halo*(1.-inside),inside);
    }
  `,
    },
  );
}

// Dust that only shows where the lamps shine. Its places and its drift are
// those of the three fields.
function dust(w) {
  scatter(
    w,
    420,
    /* glsl */ `
    vec3 q=vec3(A.x+.5*C.y,A.y+.4*E.x,A.z+.5*C.w);
    q+=.25*sin(vec3(.21,.17,.24)*clock+vec3(id,id*1.7,id*2.3));
    p=vec3(6.*q.x,5.3+3.4*q.y,6.*q.z);
    size=.014+.026*hash21(vec2(id,3.));
    paint=mix(shines[0],shines[1],step(.5,hash21(vec2(id,5.))));
    alpha=(.12+.6*sq(sin(id+.6*clock)))*.5*(.7+.6*lightBand(idx));
  `,
    { points: true, order: 5, code: roomGLSL },
  );
}
