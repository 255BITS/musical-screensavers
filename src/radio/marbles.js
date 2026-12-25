import * as T from 'three';
import { additive, noCull, shader, uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { gradual } from '../gradual.js';
import { backdrop, batch, scatter, sheet, stageGLSL, studio } from './stage.js';
import { omens } from './dream.js';
import { Cocked } from './cocked.js';
import { pairs } from './marble-lines.js';
import { Show, hung, large, plinth, stage } from './marble-show.js';
import { Sculpture, half, most } from './marble-wire.js';
import { writing } from './marbles-words.js';
import { Contact } from './contact.js';
import { flight as airtime, landing } from './marble-presence.js';

const across = 1024,
  rows = most / across;
const strings = 7;
const f = (x) => x.toFixed(3);
// Plaster of the right and of the left wall, the light of either lamp, and what
// comes in through the window.
const coats = [
  [0xa08c78, 0x8a8c8c, 0xff7a2c, 0x2fae9c, 0x7fb0ff],
  [0x9c8674, 0x988c80, 0xff2c1c, 0xffb45c, 0x5f86ff],
  [0x948a7c, 0x8c8490, 0xe8b428, 0x7a3cff, 0xb050ff],
  [0x8c8c92, 0x9c8474, 0x7fb4ff, 0xff3418, 0x3f6cff],
  [0x988c74, 0x8c8890, 0xffa040, 0x2c58ff, 0xff5a30],
].map((set) => set.map((c) => new T.Color(c)));

// The corner of a room long left empty. Two arc lamps stand to the left and to the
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
// The light of an arc lamp: a hot heart, a ring where the reflector gathers it,
// and a long dim edge.
vec2 middle_(){return vec2(.8*mood.z,mix(5.7,10.6,mood.z)-.9*mood.w);}
float pool(vec2 q){
  q-=middle_();
  float r=length(q*mix(vec2(1.),vec2(.56,.58),mood.z))*(1.+.28*mood.w);
  return .03+.97*smoothstep(8.3,5.6,r)*(.5+.6*exp(-.07*r*r)+.13*bell((r-5.4)*1.7));
}
// Where the lamps stand. As a shadow shrinks onto the wire its lamp is drawn
// back, just as far as that takes: past whoever goes to stand there.
vec3 seatOf(float to){
  float k=to<.5?lamp.z:lamp.w,back=min(12.2/max(k-1.,.004)-${f(12.2 / (large - 1))},2400.);
  back=max(back,-1.4);
  vec3 seat=mix(vec3(-1.,.8,9.3+back),vec3(9.3+back,.8,-1.),to);
  seat.y+=jolt.w;
  return seat;
}
`;

// How much of a line half as broad as w is seen at d from it, however far off.
const hairGLSL = /* glsl */ `
float hair(float d,float w){float e=fwidth(d);return w/(w+e)*smoothstep(w+e,w,abs(d));}
`;
const roomLook = /* glsl */ `
${hairGLSL}vec3 wall(vec2 q,int side){
  float lot=side==0?3.:41.;
  // Plaster, put on with a trowel a long time ago.
  float strokes=fbm(q*vec2(.8,1.1)+lot),fine=noise(q*vec2(17.,23.)+4.*strokes);
  float large_=fbm(q*.23+lot*1.7),ridge=noise(vec2(q.x*2.3+3.*strokes,q.y*5.1-2.*strokes));
  vec2 near_=(q-titleLight.xy)/vec2(titleLight.z+4.5,5.);
  float lifted=side==0?titleLight.w*exp(-dot(near_,near_)*dot(near_,near_)):0.;
  float bright=max(pool(q),.92*lifted),light=bright*(side==0?lamp.x:lamp.y);
  vec3 paint=paints[side]*(.66+.42*strokes+.07*fine+.1*ridge);
  // Soot climbs in streaks and lies thick under the ceiling; damp stands below.
  float streak=fbm(vec2(q.x*1.1+lot,q.y*.13)),soot=sat(1.5*streak-.55+.055*(q.y-8.)+.8*(large_-.5));
  paint*=mix(vec3(1.),vec3(.2,.17,.15),.8*soot);
  paint*=1.-.45*smoothstep(3.4,.8,q.y+3.*(strokes-.5));
  // What is left of the paper, and its torn edge.
  float torn=large_+.22*strokes+.02*abs(q.y-9.)-.70;
  float paper=smoothstep(-.004,.004,torn);
  vec2 g=q*vec2(.62,.5);
  g.x+=.5*mod(floor(g.y),2.);
  vec2 leaf=fract(g)-.5;
  float round_=atan(leaf.x,leaf.y),far=length(leaf);
  float motif=smoothstep(.03,-.03,far-.27-.11*cos(4.*round_)*cos(8.*round_))-.8*smoothstep(.03,-.03,far-.12-.05*cos(4.*round_));
  paint*=1.-paper*(.34-.2*motif);
  paint*=1.+.5*hair(torn-.006,.004)-.55*hair(torn+.008,.008);
  // Cracks run through all of it.
  float a_=noise(q*.42+vec2(2.*strokes,lot)),b_=noise(q*.9+vec2(lot,1.6*strokes));
  float crack=hair(a_-.5,.0035)*smoothstep(.35,.6,large_)+.7*hair(b_-.47,.004)*smoothstep(.5,.62,streak);
  paint*=1.-.62*sat(crack);
  // The table stands in the light as well: what we see stands on its shadow.
  float k=side==0?lamp.z:lamp.w,wide=${f(plinth)}*k;
  float table=smoothstep(wide+.09,wide-.09,abs(q.x))*smoothstep(FOOT+.05,FOOT-.05,q.y);
  light*=1.-.88*table;
  // Where the light is strong it burns paler.
  vec3 shine=shines[side];
  shine=mix(shine,vec3(1.,.86,.66)*(shine.r+shine.g+shine.b)*.5,.13*bright*bright);
  vec3 c=paint*(shine*light*2.25+vec3(.020,.021,.030));
  // Light that the other wall gives back, and the dark of the corner.
  float d=q.x+WALL;
  c+=paint*shines[1-side]*.13*exp(-.16*d);
  c*=1.-.6*exp(-.8*d);
  // A picture rail.
  c*=1.-.5*bell((q.y-22.6)*5.);
  if(q.y>22.75&&q.y<23.2)c+=vec3(.3,.17,.07)*(.04+.4*light)*bell((q.y-23.)*9.);
  // A skirting board.
  if(q.y<.82){
    float edge=smoothstep(.82,.79,q.y),bead_=bell((q.y-.72)*40.);
    vec3 wood=vec3(.06,.035,.024)*(.6+.7*noise(vec2(q.x*1.5,q.y*24.)));
    c=mix(c,wood*(.12+light*shines[side]*(1.3+4.*bead_)),edge);
  }
  return c*(1.-.45*exp(-3.*q.y));
}
// The same in a worn floor: light and shade, no more.
vec3 gloss(vec2 q,int side){
  float light=pool(q)*(side==0?lamp.x:lamp.y),d=q.x+WALL;
  vec3 c=paints[side]*.8*(shines[side]*light*2.25+vec3(.02,.021,.03))+paints[side]*shines[1-side]*.1*exp(-.16*d);
  return c*(1.-.6*exp(-.8*d))*(1.-.7*smoothstep(1.4,.6,q.y));
}
vec3 room(vec3 o,vec3 d,bool plain){
  float a=d.z<0.?(-WALL-o.z)/d.z:1e9,b=d.x<0.?(-WALL-o.x)/d.x:1e9,t=min(a,b);
  // The camera may stand nearly a thousand off.
  vec3 p=o+d*min(t,4000.);
  int side=a<b?0:1;
  vec2 q=a<b?p.xy:p.zy;
  if(plain)return gloss(q,side);
  return wall(q,side);
}
`;

const wireGLSL = /* glsl */ `
uniform highp sampler2D wire;
uniform vec2 leans; // of either shadow
uniform vec2 coil; // how hard the cage is pressed before a moment, and how far it stretches as it springs up
uniform vec2 gaze; // where the two eyes look
vec4 cell(int slot,int i,int k){return texelFetch(wire,ivec2(i&${across - 1},(2*slot+k)*${rows}+(i>>10)),0);}
// Both drawings stir, each to its own step. A push along x is seen on the one
// wall only, a push along z on the other.
vec3 dance(vec3 p){
  float h=p.y*${f(0.5 / half)}+.5,t=mood.x,g=${f(half)};
  float jump=.3+.4*mood.y;
  p.x+=g*h*h*.075*sin(t)*jump;
  p.z+=g*h*h*.075*sin(1.31*t+2.)*jump;
  float bow=max(0.,h);
  p.xz-=g*.17*leans*bow*bow;
  p.y+=.035*mood.y*h*g;
  return p;
}
vec3 given(vec3 p){
  float g=${f(half)};
  // Its foot stays on the table, whatever happens to it.
  p.y=(p.y+g)*(1.+jolt.x+.1*coil.y)-g;
  p.xz*=1.-.35*jolt.x;
  return p;
}
// Wound up it is an eye from wherever one looks: a foot of a few turns, two lids
// in the shape of a lens, and round the ball an iris.
const float LID=1.62;
float eyeAt(){return mix(.92,.5,coil.x)+LID*mix(1.,.5,coil.x)-${f(half)};}
vec3 loop_(float u,float n,float tilt,float over){
  float a=tau*n*u,c=cos(a),s=sin(a);
  vec3 q=vec3(c,s*sin(tilt),s*cos(tilt));
  q.xz=turn(over)*q.xz;
  return q;
}
vec3 wound(float u){
  float press=coil.x,mid=eyeAt(),lids=LID*mix(1.,.5,press),t=.12*mood.x;
  vec3 iris=loop_(u/.36,15.,1.45,pi*u/.36+t)*mix(1.02,.68,press);
  iris.xz+=gaze*(1.-.4*press);
  vec3 l=loop_((u-.36)/.64,19.,1.17,tau*(u-.36)/.64-t);
  vec3 lid=vec3(l.x*2.95,l.y*abs(l.y)*lids*1.18,l.z*2.95);
  lid.xz*=1.+.14*press;
  vec3 e=mix(iris,lid,smoothstep(.35,.37,u))+vec3(0.,mid,0.);
  // The foot.
  float v=u/.05;
  float low=mid-lids;
  vec3 foot=vec3(mix(1.35,.95,sqrt(sat(v)))*cos(tau*3.*v),mix(${f(-half)},low,sat(v)),mix(1.35,.95,sqrt(sat(v)))*sin(tau*3.*v));
  return mix(foot,e,smoothstep(.95,1.08,v));
}
vec3 unturned(vec3 p,float a){return vec3(turn(a)*p.xz,p.y).xzy;}
// How far the eye is open, 1 to 0, and how much of the drawing stands, 0 to 1.
// One wire, one line: the eye shuts and sinks onto the table, where the wire then
// lies in a flat coil, and from that it is drawn off and draws both pictures at
// once, from its beginning to its end. Backwards it is the same.
const float STRAND=.05;
vec2 windOf(float q){
  if(q<1.)q=2.-q;
  return vec2(1.-smoothstep(1.12,1.29,q),sat((q-1.27)/.73)*(1.+STRAND));
}
vec3 coiled(float u){
  float a=tau*17.*u,r=mix(2.75,.5,u);
  return vec3(r*cos(a),${f(-half)}+.03+.09*(.5+.5*sin(7.3*a)),r*sin(a));
}
// xyz, and how broad the line is there on the right and on the left wall.
vec3 bend(int k,int i,out vec2 broad){
  i=clamp(i,0,${most - 1});
  int slot=int(bent[k].x+.5);
  float u=float(i)/${f(most - 1)};
  vec2 state=windOf(bent[k].y);
  float w=smoothstep(0.,STRAND,state.y-u);
  vec3 p=vec3(0.);
  broad=vec2(.62);
  if(w>0.){
    p=dance(cell(slot,i,0).xyz);
    vec2 b=cell(slot,i,1).xy;
    // Turned a quarter, the one is on the other wall.
    float over=sq(sin(bent[k].z));
    broad=mix(broad,mix(b,b.yx,over),w);
  }
  if(w<1.){
    vec3 c=coiled(u);
    if(state.x>0.){
      vec3 e=wound(u);
      e.y+=.05*mood.y*sin(20.*u-3.*mood.x);
      e.y=mix(c.y,e.y,state.x);
      c=mix(c,e,smoothstep(0.,.3,state.x));
    }
    // The table turns the drawings, not the eye: its two shadows are the same.
    p=mix(unturned(c,bent[k].z),p,w);
  }
  return given(p);
}
vec3 bend(int k,int i){vec2 b;return bend(k,i,b);}
// How broad a pen with a slanting nib writes in this direction.
float nibOf(vec2 q){
  float l=length(q);
  return mix(.07,mix(.045,.11,abs(dot(q/max(l,.05),vec2(.62,.78)))),smoothstep(.1,.7,l));
}
vec3 stood(int k,vec3 p){
  float a=bent[k].z,c=cos(a),s=sin(a);
  return stand[k].xyz+stand[k].w*vec3(p.x*c+p.z*s,p.y,p.z*c-p.x*s);
}
`;

export const marbles = gradual(function* (models, seed) {
  const w = studio(models, seed, 'marbles', { bloom: 0.1, exposure: 1 });
  // Every beat flushed the golden wire pink: the notes color it a third as much here.
  w.stain = 0.35;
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
  const data = new Float32Array(4 * across * rows * 2 * pairs.length);
  for (const [i, [a, b]] of pairs.entries()) {
    yield;
    const it = new Sculpture(a, b);
    data.set(it.points, 8 * most * i);
    data.set(it.marks, 8 * most * i + 4 * most);
  }
  const map = new T.DataTexture(data, across, rows * 2 * pairs.length, T.RGBAFormat, T.FloatType);
  map.needsUpdate = true;
  const list = (n, C = T.Vector4) => uniform(Array.from({ length: n }, () => new C()));
  Object.assign(u, {
    wire: uniform(map),
    leans: uniform(new T.Vector2()),
    coil: uniform(new T.Vector2()),
    gaze: uniform(new T.Vector2()),
    ball: uniform(new T.Vector2()),
    jolt: uniform(new T.Vector4()),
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
  // Before a moment the wire winds up round the ball: two eyes on the walls,
  // which narrow as it is pressed down. On the stroke it throws out the ball and
  // springs open as other shadows, larger than before. A passage brings back its own.
  const cue = new Cocked();
  const touch = (w.touch = new Contact(models, seed, w.uniforms));
  let coiled = 0, // how far wound up
    dark = 0,
    next = 0; // which shadows come of it
  w.simulations.push((dt, air) => {
    const { foresight: f } = w;
    show.step(dt, {
      // And while what came of it stands.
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
        vec3 wood=mix(vec3(.10,.052,.03),vec3(.17,.092,.052),tone)*(.4+.75*grain+.3*rings_);
        wood*=.45+.8*smoothstep(.25,.7,fbm(p.xz*.35+9.));
        float e=abs(fract(q.y)-.5),g=abs(fract(q.x/6.)-.5)*6.;
        wood*=1.-.75*max(smoothstep(.478,.496,e),smoothstep(2.985,2.998,g));
        // Lit by the walls, dark under the table.
        vec3 walls=paints[0]*shines[0]*exp(-.13*(p.z+WALL))*lamp.x+paints[1]*shines[1]*exp(-.13*(p.x+WALL))*lamp.y;
        float r=length(p.xz),under=smoothstep(${f(plinth + 1.1)},${f(plinth - 0.4)},r);
        c=wood*(.03+2.6*walls)*(1.-.8*under);
        vec3 m=vec3(d.x,-d.y,d.z);
        m.xz+=.02*vec2(noise(q*vec2(2.,30.))-.5,noise(q*vec2(3.,20.)+5.)-.5);
        // Two rings of brass let into the boards, with marks as on a dial, worn.
        if(r<6.6&&r>4.2){
          float turned=atan(p.z,p.x)/tau;
          float near5=abs(fract(turned*12.+.5)-.5)*tau*r/12.,near1=abs(fract(turned*72.+.5)-.5)*tau*r/72.;
          float marks=hair(r-6.35,.045)+hair(r-4.9,.02)+hair(near5,.04)*step(4.9,r)*step(r,6.35)+hair(near1,.016)*step(5.85,r)*step(r,6.35);
          float worn=smoothstep(.3,.6,noise(p.xz*1.3)+.3*noise(p.xz*7.));
          c=mix(c,vec3(.8,.48,.18)*(.03+2.2*walls)*(1.-.7*under),.8*sat(marks)*worn);
        }
        // What is left of the day falls in through a window behind us.
        vec2 w_=turn(-.32)*(p.xz-vec2(3.6,6.));
        w_.x+=.25*w_.y;
        vec2 cell_=abs(fract(w_/vec2(1.5,1.9)+.5)-.5)*vec2(1.5,1.9);
        float open=smoothstep(2.3,2.2,abs(w_.x))*smoothstep(3.9,3.7,abs(w_.y))*smoothstep(.02,.1,min(.75-cell_.x,.95-cell_.y));
        c+=(c*3.+.004)*pane*open*(1.-.8*smoothstep(${f(plinth + 0.6)},${f(plinth - 0.2)},r));
        c+=room(vec3(p.x,0.,p.z),m,true)*(.05+.5*pow(1.-sat(-d.y),5.))*(.5+.6*grain);
      }else c=room(o,d,false);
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
  ball(w);
  dust(w);
  const land = landing(w, touch);
  writing(w, show);
  w.updates.push((_, k) => {
    const f = w.foresight;
    const struck = cue.step(f);
    // Wound up they all look alike, so the shadows change unseen.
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
    const down = 1 - 0.62 * smooth(0, 0.35, now.paint) * smooth(1, 0.65, now.paint);
    [...u.paints.value, ...u.shines.value, u.pane.value].forEach((c, i) =>
      c.copy(old[i]).lerp(coat_[i], dry),
    );
    u.leans.value.set(now.lean, now.lean2);
    u.ball.value.set(now.shown > 0 ? 1 : 0, now.lift);
    // The eyes look about, now and then, and at whoever goes by.
    const look = (x) => 0.5 * Math.tanh(2.4 * Math.sin(x) + 1.3 * Math.sin(2.3 * x + 1));
    u.gaze.value.set(look(0.8 * now.sway), look(0.8 * now.sway + 0.4)).multiplyScalar(still ? 0.4 : 1);
    land(age, flung);
    u.jolt.value.x += now.jar;
    u.jolt.value.y += 1.5 * now.jar;
    const lines = show.lines(poses, now.mobile);
    lines.forEach((line, i) => line.forEach((p, j) => u.knots.value[2 * i + j].set(...p)));
    for (const mesh of cords) mesh.visible = lines.length > 0;
    const drift = still ? 0 : w.movement.pose[4] + 0.6 * Math.sin(0.13 * w.time);
    const { eye, at, fov, far } = show.camera(now, 1.778 / w.camera.aspect, drift);
    w.camera.near = Math.max(0.2, 0.45 * far - 8);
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
  const sides = 6;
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
        vec2 broad;
        vec3 p=stood(k,bend(k,i,broad)),way=stood(k,bend(k,i+1))-stood(k,bend(k,i-1));
        way=normalize(way+vec3(0.,1e-6,0.));
        // Round, and turned to us, so it never twists.
        vec3 b=cross(way,normalize(cameraPosition-p));
        b/=max(length(b),1e-3);
        vec3 out_=b*cos(a)+cross(b,way)*sin(a);
        float ends=sqrt(min(1.,min(float(i),${f(most - 1)}-float(i))*.1));
        // Where a shadow is broad the wire is beaten flatter, across the light that
        // throws it, yet so little that it is still one wire to follow.
        float thick=.05*pow(stand[k].w,.6);
        vec3 fa=cross(way,vec3(0.,0.,1.)),fb=cross(way,vec3(1.,0.,0.));
        float la=length(fa),lb=length(fb);
        fa/=max(la,.05);fb/=max(lb,.05);
        float wa=max(0.,.38*nibOf(way.xy)*broad.x*pow(stand[k].w,.75)-thick)*smoothstep(.1,.45,la),
          wb=max(0.,.38*nibOf(way.zy)*broad.y*pow(stand[k].w,.75)-thick)*smoothstep(.1,.45,lb);
        float da=dot(out_,fa),db=dot(out_,fb);
        // The wire comes back along every stroke: that way it is thinner, so that the
        // two lie in one another and do not fight for the same place.
        ends*=mix(.8,1.,smoothstep(-.15,.15,way.y));
        at=p+(out_*thick+fa*wa*da+fb*wb*db)*ends;
        nn=normalize(out_-fa*da*wa/(wa+thick)-fb*db*wb/(wb+thick)+out_*.02);
        along_=float(i)/${f(most - 1)};
        gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        // Where it has been along the same stroke twice, the later one lies on top.
        vec4 above=projectionMatrix*viewMatrix*vec4(at+normalize(cameraPosition-at)*.24*along_,1.);
        gl_Position.z=above.z/above.w*gl_Position.w;
      }`,
      /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      varying vec3 at,nn;
      varying float along_;
      vec3 around(vec3 r){
        // What a polished thing sees here: two lamps, two walls, the boards.
        vec3 c=mix(vec3(.04,.02,.012),vec3(.13,.08,.05),smoothstep(-.35,.2,r.y));
        c+=paints[0]*shines[0]*.8*sat(-r.z)+paints[1]*shines[1]*.8*sat(-r.x);
        c=mix(c,vec3(.08,.05,.05),smoothstep(.45,.9,r.y));
        c+=mix(shines[0],vec3(1.,.9,.7),.5)*5.*lamp.x*smoothstep(.93,.985,r.z)+mix(shines[1],vec3(1.,.9,.7),.5)*5.*lamp.y*smoothstep(.93,.985,r.x);
        c+=vec3(1.,.8,.55)*.35*bell(7.*(r.y-.62));
        return c;
      }
      void main(){
        vec3 n=normalize(nn),v=normalize(cameraPosition-at),r=reflect(-v,n);
        float nv=sat(dot(n,v));
        vec3 brass=mix(vec3(1.,.63,.24),vec3(1.,.8,.5),pow(1.-nv,3.));
        vec3 lit=(shines[0]*sat(n.z)*lamp.x+shines[1]*sat(n.x)*lamp.y)*.3+.03;
        vec3 c=brass*(around(r)*.95+lit)*(.55+.45*smoothstep(0.,.55,nv));
        // Drawn wire has fine marks along it.
        c*=.93+.14*noise(vec2(dot(at,vec3(5.,8.,6.)),9.*atan(n.y,n.x)));
        // Tarnish.
        c*=mix(vec3(.42,.4,.36),vec3(1.),smoothstep(.3,.62,noise(at.xy*1.7+at.z)+.25*noise(at.zy*6.+at.x)));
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

// A ribbon of n pairs of corners.
function ribbon(n) {
  const index = [];
  for (let i = 0; i < n - 1; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(6 * n), 3));
  g.setIndex(index);
  g.instanceCount = 1;
  return g;
}

// Its shadow on a wall.
function shadowOf(w, side) {
  const mesh = noCull(
    ribbon(most),
    shader(
      w.uniforms,
      /* glsl */ `
      ${stageGLSL}
      ${roomGLSL}
      ${wireGLSL}
      varying float edge,soft;
      void main(){
        int k=gl_InstanceID,i=gl_VertexID/2;
        edge=float(gl_VertexID%2)*2.-1.;
        vec2 broad;
        vec3 p=stood(k,bend(k,i,broad)),way=stood(k,bend(k,i+1))-stood(k,bend(k,i-1));
        way=normalize(way+vec3(0.,1e-6,0.));
        vec3 b=cross(way,${side ? 'vec3(1.,0.,0.)' : 'vec3(0.,0.,1.)'});
        b/=max(length(b),.05);
        float nib=nibOf(${side ? 'way.zy' : 'way.xy'})*broad.${side ? 'y' : 'x'};
        float ends=sqrt(min(1.,min(float(i),${f(most - 1)}-float(i))*.1));
        soft=bent[k].w;
        p+=b*edge*nib*(1.+.8*soft+.5*mood.z)*pow(stand[k].w,.75)*ends;
        vec2 at=thrown(p,${side});
        gl_Position=projectionMatrix*viewMatrix*vec4(onWall(at,${side},.03),1.);
        if(at.x<-WALL+.05)gl_Position=vec4(0.,0.,9.,1.);
      }`,
      /* glsl */ `
      varying float edge,soft;
      uniform vec3 paints[2],shines[2];
      ${shadeGLSL}
      void main(){
        float a=smoothstep(1.,mix(.7,.1,soft),abs(edge));
        // A faint one is the wall in a darker shade.
        vec3 faint=paints[${side}]*shines[${side}]*mix(2.4,.5,a);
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

// A turntable of black iron with a brass rim, divided like a dial.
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
      fragmentCode: roomGLSL + hairGLSL + 'varying vec3 nn,own;',
      fragment: /* glsl */ `
    vec3 n=normalize(cross(dFdx(at),dFdy(at))),v=normalize(cameraPosition-at);
    n=normalize(mix(n,normalize(nn),n.y>.9?0.:.85));
    if(dot(n,v)<0.)n=-n;
    vec3 r=reflect(-v,n);
    float a=atan(own.z,own.x)+bent[0].z,h=own.y/FOOT,rad=length(own.xz);
    bool top=n.y>.9;
    float grain=top?fbm(turn(bent[0].z)*own.xz*vec2(1.,7.)+3.):fbm(vec2(a*2.,h*9.));
    vec3 iron=mix(vec3(.030,.030,.034),vec3(.085,.04,.022),smoothstep(.45,.75,grain));
    vec3 lit=.05+.9*(sat(n.z)*lamp.x*shines[0]+sat(n.x)*lamp.y*shines[1])+.12*sat(n.y);
    vec3 c=iron*lit*1.6;
    vec3 shine=mix(shines[0],vec3(1.,.85,.6),.4)*pow(sat(r.z),30.)+mix(shines[1],vec3(1.,.85,.6),.4)*pow(sat(r.x),30.);
    c+=shine*.14*(.4+grain);
    // The rim, and a stud at every quarter that shows how far it has turned.
    float rim=smoothstep(.785,.8,h)*smoothstep(.96,.945,h)*float(!top);
    float inlay=top?smoothstep(.05,.03,abs(rad-${f(plinth * 0.86)})):0.;
    float stud=top?smoothstep(.17,.13,length(vec2(rad-${f(plinth * 0.7)},(fract(a/(.5*pi))-.5)*.5*pi*rad))):0.;
    // Sixty marks, every fifth a long one.
    float turned=a/tau*60.,mark=abs(fract(turned+.5)-.5)*tau*rad/60.;
    float tall=step(.5,1.-min(1.,abs(fract(turned/5.+.5)-.5)*5.));
    float notch=top?hair(mark,.02)*step(${f(plinth * 0.86)}-mix(.16,.34,tall),rad)*step(rad,${f(plinth * 0.86)}):0.;
    float metal=max(max(rim,inlay),max(stud,.8*notch));
    vec3 brass=vec3(.72,.40,.14)*(.03+.5*lit+.8*shine)*(.55+.6*noise(vec2(a*9.,h*3.+rad*2.)));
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
    vec3 seat=seatOf(to);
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
    vec3 c=vec3(.012,.011,.013)+light*(.06*sat(-n.z-n.x)+.2*rim)+vec3(.4,.23,.09)*smoothstep(.36,.4,own.x)*(.08+.7*pow(sat(n.y),3.));
    c=mix(c,light*2.6,lens);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  // The smoke before each of them, lit from the lens to the wall.
  sheet(
    w,
    2,
    1,
    // Not two triangles: a sheet that grows broader would be bent by them.
    24,
    /* glsl */ `
    ${place}
    vec2 m=middle_();
    float k=st.y,scale=to<.5?lamp.z:lamp.w;
    vec3 aim=mix(vec3(m.x,m.y,-WALL),vec3(-WALL,m.y,m.x),to),along=aim-seat,side=normalize(cross(along,cameraPosition-seat));
    p=seat+ahead*.45+along*k+side*(2.*st.x-1.)*mix(.46,5.6,k);
    paint=shines[idx];
    // Who stands at the lamp looks along it.
    alpha=(.19+.05*mood.y)*(to<.5?lamp.x:lamp.y)*smoothstep(1.04,1.3,scale)*(1.-.6*mood.z);
    // Nor does it blind whoever comes near.
    alpha*=mix(.4,1.,smoothstep(8.,24.,length(cameraPosition-seat)));
    // And whoever looks along one of them sees little of the other.
    alpha*=mix(.4,1.,smoothstep(1.02,1.35,to<.5?lamp.w:lamp.z));
  `,
    {
      order: 4,
      code: roomGLSL,
      material: additive,
      fragment: /* glsl */ `
    float x=2.*st.x-1.,k=st.y;
    float smoke=noise(vec2(x*2.2+.2*clock,k*7.-.35*clock))*.6+noise(vec2(x*5.-.15*clock,k*15.-.5*clock))*.4;
    float thin=mix(1.,.36,sqrt(k))*smoothstep(1.,.7,k);
    gl_FragColor=vec4(paint,alpha*(1.-x*x)*smoothstep(1.,.75,abs(x))*thin*(.55+.9*smoke));`,
    },
  );
}

// The iron ball, round and scarred, and a shadow on either wall.
const ballGLSL = /* glsl */ `
${roomGLSL}
${wireGLSL}
uniform vec2 ball; // whether it is there, how high above the middle of the wound wire
vec4 iron(){
  vec3 p=vec3(0.,eyeAt(),0.);
  p.xz+=gaze*(1.-.4*coil.x)*smoothstep(4.,0.,abs(ball.y));
  p.y+=ball.y/stand[0].w;
  return vec4(stood(0,unturned(p,bent[0].z)),.5*ball.x*step(.5,stand[0].w));
}
`;
function ball(w) {
  batch(
    w,
    new T.SphereGeometry(1, 40, 28),
    1,
    /* glsl */ `
    vec4 b=iron();
    nn=position;
    p=b.w>.001?b.xyz+position*b.w:vec3(0.,-99.,0.);
  `,
    {
      order: 3,
      code: ballGLSL + 'varying vec3 nn;',
      fragmentCode: roomGLSL + 'varying vec3 nn;',
      fragment: /* glsl */ `
    vec3 n=normalize(nn),v=normalize(cameraPosition-at);
    float pits=noise(n.xy*6.+n.z*4.)+.5*noise(n.yz*15.+3.);
    vec3 r=reflect(-v,normalize(n+.12*vec3(noise(n.xy*11.),noise(n.yz*11.+5.),noise(n.zx*11.+9.))-.06));
    vec3 c=vec3(.03,.027,.027)*(.5+.6*pits)*(.25+3.*(shines[0]*sat(n.z)*lamp.x+shines[1]*sat(n.x)*lamp.y));
    c+=(shines[0]*pow(sat(r.z),14.)*lamp.x+shines[1]*pow(sat(r.x),14.)*lamp.y)*.55*(.3+.6*pits);
    c+=(paints[0]*shines[0]*sat(-n.z)+paints[1]*shines[1]*sat(-n.x))*.7*pow(1.-sat(dot(n,v)),2.5);
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  sheet(
    w,
    2,
    1,
    1,
    /* glsl */ `
    vec4 b=iron();
    vec2 c=thrown(b.xyz,idx);
    p=b.w>.001?onWall(c+(st*2.-1.)*b.w*(idx==0?lamp.z:lamp.w)*1.06,idx,.032):vec3(0.,-99.,0.);
  `,
    {
      order: 1,
      code: ballGLSL,
      fragmentCode: shadeGLSL,
      fragment: 'gl_FragColor=dark(smoothstep(1.,.9,length(st*2.-1.)));',
      material: shade,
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
