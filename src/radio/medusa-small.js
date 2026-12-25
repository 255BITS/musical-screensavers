// How the hundreds of small bells swim. Two networks paint it (training/sea.md):
// one learned single strokes of blue blubber jellies on film, the outline and how
// far each stroke shoots the animal; the other learned how small box jellies go
// about, spurt after rest after turn. From them a few courses are made here. A
// bell gets on by its strokes and by nothing else: it is thrown while it shuts,
// glides while it fills, and where the recorded animal rested it hangs open and
// sinks a little. Which way round the scene they go is the scene's.
import { headSeats } from './medusa-dragon.js';

const STEPS = 32,
  POINTS = 12,
  // a stroke of the scene for this long of a recorded swim
  BEAT = 0.4,
  SECOND = 10, // painted steps in a recorded second
  EACH = Math.round(BEAT * SECOND),
  WINDOWS = 2,
  SINK = 0.3, // half widths while one stroke would last
  FAR = 1.2, // times as far as recorded, to be seen from across a room
  HOP = 1.05, // half widths from the lowest to the highest place of a stroke, held
  DEEP = 1.3; // times as far shut as painted, held

export const COURSES = 24,
  BELLS = 16,
  STROKES = (WINDOWS * STEPS) / EACH,
  FINE = 16, // columns for one stroke
  COLUMNS = STROKES * FINE;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

// One stroke of one bell, from its widest to its widest again.
class Bell {
  constructor(cycles, { seed }) {
    const curves = cycles.paint([1], seed),
      { all: rest } = cycles.record.rest;
    // out, down for each point from the apex to the margin, in half widths of
    // the open bell
    const at = (c, k) => Math.max(0, rest[c] + curves[c][k]);
    this.rows = Array.from({ length: STEPS }, (_, k) =>
      Array.from({ length: POINTS }, (_, i) => [at(i, k), at(POINTS + i, k)]).flat(),
    );
    const beyond = curves[2 * POINTS];
    this.way = Math.max(0.3, mean(curves[2 * POINTS + 1]));
    // share of the stroke's way that is gained in each step
    const gains = Array.from({ length: STEPS }, (_, k) =>
      Math.max(0.15 / STEPS, (beyond[(k + 1) % STEPS] - beyond[k]) / this.way + 1 / STEPS),
    );
    const all = gains.reduce((a, b) => a + b, 0);
    this.gains = gains.map((g) => g / all);
    // how far ahead of a steady glide it is at each step, half widths
    let ahead = 0;
    const surge = this.gains.map((g) => (ahead += g - 1 / STEPS) - g + 1 / STEPS),
      middle = mean(surge);
    this.surge = surge.map((v) => (v - middle) * this.way);
  }
  // Does it shut once, early, and only open after that?
  once() {
    const margin = this.rows.map((r) => r[2 * POINTS - 2]),
      shut = margin.indexOf(Math.min(...margin));
    let top = 0,
      back = 0;
    for (let k = shut; k < STEPS; k++) {
      top = Math.max(top, margin[k]);
      back = Math.max(back, top - margin[k]);
    }
    return shut < STEPS / 2 && back < 0.1;
  }
  // Its speed at u of the stroke, 1 on average.
  speed(u) {
    const x = (((u % 1) + 1) % 1) * STEPS,
      k = Math.floor(x);
    return STEPS * this.gains[k % STEPS];
  }
}

// A swim: how hard each stroke is (0 a rest), how far a usual one goes, the turns.
class Swim {
  constructor(cycles, { seed, across }) {
    const [low, , high] = cycles.record['cue range'],
      cue = [clamp(Math.log10(across), low[0], high[0])],
      windows = Array.from({ length: WINDOWS }, (_, i) => cycles.paint(cue, seed + 977 * i)),
      pace = windows.flatMap((w) => [...w[0]]),
      turning = windows.flatMap((w) => [...w[1]]);
    this.force = Array.from({ length: STROKES }, (_, k) =>
      clamp(mean(pace.slice(k * EACH, (k + 1) * EACH)), 0, 1.9),
    );
    this.turning = turning.map((v) => v / SECOND);
    this.way = clamp(2 * BEAT * Math.exp(mean(windows.flatMap((w) => [...w[2]]))), 1.4, 4.5);
  }
}

const around = (list, n) => {
  const half = n >> 1;
  return list.map((_, i) => {
    let sum = 0;
    for (let d = -half; d <= half; d++) sum += list[(i + d + list.length) % list.length];
    return sum / (2 * half + 1);
  });
};

// COLUMNS + 1 moments of a swim that closes: strokes done, how far along and how
// far to a side (half widths), where the bell points, how hard the stroke is and
// where the tentacles still point.
export function course(swim, bell) {
  let { force } = swim;
  // nobody rests through a whole swim, and nobody never rests
  if (force.every((f) => f < 0.4)) force = force.map((f) => f + 0.6);
  const strikes = force.map((f) => f >= 0.4);
  let speed = [],
    last = 0;
  for (let round = 0; round < 2; round++) {
    speed = [];
    for (let k = 0; k < STROKES; k++) {
      for (let i = 0; i < FINE; i++) {
        const u = (i + 0.5) / FINE;
        speed.push(
          strikes[k] ? force[k] * swim.way * bell.speed(u) : -SINK + (last + SINK) * Math.exp(-3 * u),
        );
      }
      last = speed.at(-1);
    }
  }
  speed = around(speed, 3);
  // The turns, without the slow part that would lead it out of the picture.
  const raw = Array.from({ length: COLUMNS }, (_, j) => {
    const x = (j / FINE) * EACH;
    return (swim.turning[Math.floor(x)] * EACH) / FINE;
  });
  let sum = 0;
  const middle = mean(raw),
    held = raw.map((v) => (sum += v - middle)),
    slow = around(held, 4 * FINE),
    points = around(
      held.map((v, j) => 0.75 * Math.tanh((v - slow[j]) / 0.75)),
      FINE / 2,
    );
  const sideways = mean(speed.map((v, j) => v * Math.sin(points[j])));
  const rows = [];
  let along = 0,
    side = 0,
    done = 0;
  for (let j = 0; j <= COLUMNS; j++) {
    const at = j % COLUMNS,
      k = Math.floor(at / FINE);
    rows.push({
      done,
      along,
      side,
      points: points[at],
      hard: clamp(0.45 + 0.6 * force[k], 0.5, 1),
      trails: points[(at - FINE / 2 + COLUMNS) % COLUMNS],
    });
    if (j === COLUMNS) break;
    along += (speed[at] * Math.cos(points[at])) / FINE;
    side += (speed[at] * Math.sin(points[at]) - sideways) / FINE;
    done += strikes[k] ? 1 / FINE : 0;
  }
  return rows;
}

// Everything the card needs, in the columns of the table of strokes (rgba rows
// of WIDE): the outlines beside the moon jelly's, the courses in rows below.
export const WIDE = COLUMNS + 1,
  BELL_ROWS = 4 * STEPS;
const beside = (bell) => 16 * (1 + (bell >> 2)),
  fair = (row) =>
    row.map((v, i) => (i < 2 || i >= row.length - 2 ? v : 0.25 * row[i - 2] + 0.5 * v + 0.25 * row[i + 2]));

export function small(gaits, data) {
  // Now and then a painted one shuts twice in a stroke: the next is taken for it.
  const bells = Array.from({ length: BELLS }, (_, i) => {
    let bell;
    for (let t = 0; t < 6 && !bell?.once(); t++)
      bell = gaits.sea(Bell, 'blubber', { seed: gaits.seed + 57 * i + 1009 * t });
    return bell;
  });
  const reach = bells.map(({ surge }) => Math.max(...surge) - Math.min(...surge)),
    usual = mean(reach);
  bells.forEach(({ rows, surge }, b) =>
    rows.forEach((row, k) => {
      const at = WIDE * ((b % 4) * STEPS + k) + beside(b),
        line = fair(row),
        hop = (HOP * surge[k]) / Math.sqrt(reach[b] * usual);
      for (let i = 0; i < POINTS; i++) data.set([line[2 * i], line[2 * i + 1], surge[k], hop], 4 * (at + i));
    }),
  );
  for (let c = 0; c < COURSES; c++) {
    // the smallest first: 2 to 14 millimeters across
    const across = 2 * 7 ** (c / (COURSES - 1)),
      swim = gaits.sea(Swim, 'bout', { seed: gaits.seed + 211 * c, across });
    course(swim, bells[c % BELLS]).forEach((r, j) => {
      const at = WIDE * (BELL_ROWS + 2 * c) + j;
      data.set([r.done, r.along, r.side, r.points], 4 * at);
      data.set([r.hard, r.trails, 0, 0], 4 * (at + WIDE));
    });
  }
}

// To follow strokeGLSL and the uniforms act, beast and bigs of medusa-swarm.js. luck, 0 to 1, is the size of the animal: the small ones
// beat quicker.
export const smallGLSL = /* glsl */ `
int smallCourse(float n,float luck){return min(${COURSES - 1},int(${COURSES}.*sat(luck+.16*fract(n*.3819)-.08)));}
vec4 smallRow(int row,float x){
  int k=min(int(x),${COLUMNS - 1});
  return mix(texelFetch(jellies,ivec2(k,row),0),texelFetch(jellies,ivec2(k+1,row),0),x-float(k));
}
// How often it has been round its course, and where in it, in columns.
vec2 smallTime(float n,float luck){
  // The first eighteen are the lamps of a picture, large and heavy.
  float beat=n<17.5?3.1:mix(1.6,2.7,luck);
  float x=swift/(${STROKES}.*beat*(.85+.3*fract(n*.2137)))+fract(n*.7371);
  return vec2(floor(x),${COLUMNS}.*fract(x));
}
// Strokes done, half widths along and to a side, where it points.
vec4 smallNow(float n,float luck,vec2 when){
  int row=${BELL_ROWS}+2*smallCourse(n,luck);
  return smallRow(row,when.y)+when.x*vec4(texelFetch(jellies,ivec2(${COLUMNS},row),0).xy,0.,0.);
}
struct Way{vec3 at;vec3 up;vec3 trail;};
// They spread round a large bell instead of crossing it before our eyes: what
// would stand before it or behind it is evenly laid round it.
vec3 smallAside(vec3 at){
  for(int i=0;i<bigs.length();i++){
    vec4 b=bigs[i];
    if(b.w<=.01)continue;
    vec3 d=at-b.xyz,view=normalize(b.xyz-cameraPosition);
    d.y-=clamp(d.y,-1.5*b.w,.2*b.w);
    float deep=dot(d,view);
    d-=view*deep;
    float r=length(d),near=1.35*b.w+.3,far=3.2*b.w+.6;
    if(r<far)at+=(d+vec3(1e-4,0.,0.))/(r+1e-4)*(sqrt(near*near+r*r*(1.-near*near/(far*far)))-r)*(1.-smoothstep(1.5,5.,abs(deep)));
  }
  return at;
}
// Where a small one is now, and where its bell points. It climbs on a slant round
// the scene as far as its strokes have carried it, and nothing else moves it.
Way smallWay(float n,float luck,float size){
  // Nobody asks where one would swim while it is a part of a picture.
  if(act.x>.5&&act.y>.5&&(n<580.||(act.x!=2.&&act.y!=2.)))return Way(vec3(0.),vec3(0.,1.,0.),vec3(0.));
  vec2 when=smallTime(n,luck);
  vec4 now=smallNow(n,luck,when);
  float trails=smallRow(${BELL_ROWS + 1}+2*smallCourse(n,luck),when.y).y;
  float go=${FAR}*size*now.y;
  float slant=mix(.6,1.3,fract(n*.3247)),r=3.2+9.*sqrt(fract(n*.75488));
  float per=cos(slant)/(.82*r),t=n*${(2.39996323).toFixed(8)}+per*go;
  float z=-5.5+r*.62*sin(t),tall=(9.4-z)*.375+1.3;
  // Round and up; the way up is taller the further off it is, so that none
  // turns up or goes within the picture.
  float k=fract(n*.61803+sin(slant)*go/13.8);
  Way w;
  w.at=vec3(r*cos(t),(2.*k-1.)*tall,z);
  vec3 way=vec3(-r*sin(t)*per,0.,.62*r*cos(t)*per);
  way.y=sin(slant)*tall/6.9-(2.*k-1.)*.375*way.z;
  way=normalize(way);
  vec3 side=normalize(cross(vec3(0.,0.,1.),way))*(fract(n*.4451)<.5?-1.:1.);
  w.at=smallAside(w.at+side*${FAR}*size*now.z);
  w.up=way*cos(now.w)+side*sin(now.w);
  // What hangs under it still points where the bell came from.
  w.trail=w.up-(way*cos(trails)+side*sin(trails));
  return w;
}
const float smallLuck=.8191725; // as seated() draws it
const float smallGolden=2.39996323;
// How far it has come into the flower, as flower() has it.
float smallNear(float n){return smoothstep(0.,1.,sat(3.*beast.x-.86*fract(n*.5698)));}
// In a picture they all keep the beat of the great bell, 3.3 s, but not at once:
// the stroke runs through the picture as a wave, along every string and arm, and
// each is a little behind the one before it. x: how far behind, in strokes. y: is
// it held there, or does it swim free?
vec2 smallPlace(int which,float n){
  if(which==1){
    if(n<330.)return vec2(1.3*n/330.,1.);
    float m=n-330.;
    if(m<220.)return vec2(1.3+.125*floor(m/20.)+.1*mod(m,20.),1.);
    m-=220.;
    return vec2(1.3+.12*floor(m/5.)+.2*mod(m,5.),1.);
  }
  if(which==2&&n<580.){
    if(n<12.)return vec2(n*5./12.,1.);
    if(n<18.)return vec2(.2+n/3.,1.);
    if(n<126.)return vec2((n-18.)/9.,1.);
    if(n<174.)return vec2((n-126.)/8.,1.);
    float m=n-174.;
    if(n<330.)return vec2(.12*mod(m,13.)+.25*floor(m/13.),1.);
    m=n-330.;
    if(n<384.)return vec2(.25*floor(m/3.)+.14*mod(m,3.),1.);
    if(n<504.)return vec2((n-384.)/24.,1.);
    return vec2((n-504.)/50.,1.);
  }
  if(which==3){
    if(n<${headSeats}.)return vec2(n*.05,1.);
    float m=n-${headSeats}.;
    return n<500.?vec2(.1*floor(m/8.)+.125*mod(m,8.),1.):vec2(n*.61803,1.);
  }
  // The flower: two arms of the wave wind through it, outwards.
  return vec2(2.4*sqrt((n+.5)/640.)+2.*fract(n*smallGolden/${(2 * Math.PI).toFixed(7)}),smallNear(n));
}
// Its strokes swimming free, its strokes as part of a picture, and how much it
// is a part of one.
vec3 smallBeat(int i){
  float n=float(i),luck=fract(n*smallLuck);
  float k=smoothstep(0.,1.,act.z),free=smallNow(n,luck,smallTime(n,luck)).x;
  vec2 a=smallPlace(int(act.x),n),b=smallPlace(int(act.y),n);
  float held=mix(a.y,b.y,k);
  // From one picture to the next it hurries or waits, by half a stroke at most.
  float behind=a.x+b.y*k/max(held,1e-4)*(fract(b.x-a.x+.5)-.5);
  // A quick throw and a long sinking: the first part of the stroke goes half as
  // fast again as the clock, the last half as fast.
  float turn=beast.y/tau-behind-.1*fract(n*.7371);
  return vec3(free,turn+.08*sin(tau*turn),held);
}
// Two moments of the stroke that a bell is between, in its table, and how far.
ivec3 smallStep(int kind,float turn,out float part){
  int who=kind%${BELLS},row=(who%4)*${STEPS};
  float x=fract(turn)*${STEPS}.;
  int k=int(x)%${STEPS};
  part=fract(x);
  return ivec3(16*(1+who/4),row+k,row+(k+1)%${STEPS});
}
// How far ahead of a steady glide the stroke has it, half widths of the bell. By
// its own beat, not the common one: they must not all rush at the same moment.
float smallSurge(int i){
  float n=float(i),luck=fract(n*smallLuck),part;
  ivec3 t=smallStep(smallCourse(n,luck),smallNow(n,luck,smallTime(n,luck)).x,part);
  return mix(texelFetch(jellies,t.xy,0).z,texelFetch(jellies,t.xz,0).z,part);
}
// On the way from one picture into another it goes by strokes too: k, 0 to 1,
// runs ahead through each throw and waits through the refill, never back.
float smallGoes(int i,float k){return sat(k+.34*sin(pi*sat(k))*(1.-.5*sat(k))*smallSurge(i));}
// What they make turns, and it is they who turn it: each leans the way that it
// goes round, and one sees the side of its bell. In the flower they swim along
// the wheel, in the strings of the other two pictures they pull aslant.
float smallPull(int which,float n){return which==1?.38:which==2&&n>17.5&&n<329.5?.35:0.;}
vec3 smallLean(int i,vec3 at,vec3 up){
  float n=float(i),k=smoothstep(0.,1.,act.z);
  int from=int(act.x),to=int(act.y);
  float wheel=smallNear(n)*mix(float(from==0),float(to==0),k);
  up=normalize(up+mix(smallPull(from,n),smallPull(to,n),k)*vec3(-at.z,0.,at.x)/(length(at.xz)+.01));
  if(wheel<=0.)return up;
  vec3 out_=at-vec3(0.,.55,-3.6),ahead=normalize(cameraPosition-vec3(0.,.55,-3.6));
  out_=normalize(out_-ahead*dot(out_,ahead)+1e-4);
  return normalize(mix(up,.5*ahead+cross(ahead,out_)+.15*out_,wheel));
}
// Its outline at the column c of its table, how wide and how low, and how high
// it is thrown, z free and w held.
vec4 smallAt(int kind,float turn,float c){
  float part;
  ivec3 t=smallStep(kind,turn,part);
  int low=min(int(c),${POINTS - 2});
  t.x+=low;
  ivec3 u=ivec3(t.x+1,t.yz);
  return mix(
    mix(texelFetch(jellies,t.xy,0),texelFetch(jellies,t.xz,0),part),
    mix(texelFetch(jellies,u.xy,0),texelFetch(jellies,u.xz,0),part),c-float(low));
}
// How high it is thrown there: a lamp only nods over its arm, and the smallest,
// in the chains of the chandelier, go twice as high, for the wave to be seen.
float smallThrow(int which,float n){return which!=2?1.:n<17.5?.4:n<384.?2.:1.3;}
// The outline as medusa-swarm.js wants it: at s (0 top, 1 margin) how much wider
// than its round cap (tall as it is drawn there), and how much lower. As a part
// of a picture it does not get on. There every stroke throws it up from its place
// and it sinks back while it fills, and what hangs under it comes after.
vec2 smallBell(int i,float s){
  float n=float(i),luck=fract(n*smallLuck),tall=mix(.66,1.,fract(n*.5698)),c=sat(s)*${POINTS - 1}.;
  int kind=smallCourse(n,luck);
  vec3 beat=smallBeat(i);
  vec2 open=smallAt(kind,0.,c).xy;
  vec3 o=vec3(0.);
  if(beat.z<1.){
    float hard=smallRow(${BELL_ROWS + 1}+2*kind,smallTime(n,luck).y).x;
    o.xy=mix(open,smallAt(kind,beat.x,c).xy,hard)*(1.-beat.z);
  }
  if(beat.z>0.){
    vec4 now=smallAt(kind,beat.y,c);
    float high=mix(smallThrow(int(act.x),n),smallThrow(int(act.y),n),smoothstep(0.,1.,act.z));
    o+=beat.z*vec3(mix(open,now.xy,${DEEP}),high*now.w);
  }
  float v=max(s,.02)*1.75;
  return vec2(o.x/(.85*sin(v))*smoothstep(-.02,.06,s),
    (cos(1.75*s)+.1)*tall*1.12-.8+mix(.85,1.15,fract(n*.6713))*o.y-o.z);
}
// The turns of its beat, for what hangs on the margin; whole turns mean nothing.
float smallTurns(int i){
  vec3 beat=smallBeat(i);
  float d=tau*(beat.x-beat.y);
  return beat.z>=1.?beat.y:beat.z<=0.?beat.x:beat.y+atan((1.-beat.z)*sin(d),beat.z+(1.-beat.z)*cos(d))/tau;
}
`;
