// The title is written by the comb jelly's own kind of thing. A row of beating
// plates runs out from the crown of the great animal and goes on as letters:
// each plate is the same brush of hairs, drawn by the same code (oarGLSL), and
// splits the light the same way. The line of the row is a pen's (the writing
// network of transport/cast/hand.js).
import * as T from 'three';
import { uniform } from '../world.js';
import { smooth } from '../random.js';
import { batch, additive } from './stage.js';
import { inscribe } from './words.js';
import { snug } from './snug-words.js';
import { FRAMES, RATE, grower, unpackBeat } from './comb-beat.js';

// Whoever swims gives the written row room: fish and the small jellies slip
// over or under it.
export const asideGLSL = /* glsl */ `
uniform vec4 cutFrame,wordsBox,wordsTake;
// body: how far the swimmer itself reaches, in the world.
vec3 aside(vec3 p,float body){
  if(wordsTake.z<=0.)return p;
  float plane=heroAt.z,near_=(plane-cameraPosition.z)/min(p.z-cameraPosition.z,-.5);
  vec2 d=cameraPosition.xy+(p.xy-cameraPosition.xy)*near_-cutFrame.xy;
  float x=d.x/cutFrame.z,y=d.y/cutFrame.w;
  float high=1.2+body/cutFrame.w,side=y<0.?-1.:1.;
  float in_=smoothstep(2.,1.,abs(x))*smoothstep(3.*high,1.5*high,abs(y));
  p.y+=side*(sqrt(y*y+high*high)-abs(y))*in_*smoothstep(0.,1.,wordsTake.z)*cutFrame.w/max(near_,.1);
  return p;
}
`;

// One plate of a comb: a brush of hairs standing across its row. It bends as it
// beats, and its thin hairs split the light. The great animal's eight rows and
// the written row are both made of these.
export const oarGLSL = /* glsl */ `
// Hairs bend. down: along the row; side: across it; out1: away from the body.
vec3 oarAt(vec3 c0,vec3 down,vec3 side,vec3 out1,float off,float swing,float broad,float deep){
  float x=st.x*2.-1.,y=1.-st.y;
  vec3 way=down*cos(swing)+out1*sin(swing);
  return c0+out1*off+side*x*broad*(1.+.2*y)+(way*y-down*.35*y*y*x*x)*deep;
}
`;
export const oarFragment = /* glsl */ `
float hair=.5+.5*cos(normal_.x*50.+3.*sin(normal_.x*9.));
float tip=.35+.9*normal_.y;
float ends=1.-smoothstep(.55,1.,abs(normal_.x));
`;

// --- the written row ---

const EM_X = 0.038, // an x height, of the height of the picture
  LEAST = 0.0292, // never smaller: 31 lines of 1080
  WIDE = 0.39, // of the picture's width, and TALL of its height, the whole title
  TALL = 0.163,
  EDGE = 0.465, // of the width, from the middle to where a line may reach
  BODY = 1.14, // the animal's half width, of its size
  STEP = 0.1, // between two plates, in x heights: each a band of its own, as in the row from the crown
  TAIL = 56, // plates from the last letter on into the little one which holds it
  LEAD = 104, // plates from the crown to the writing
  MOST = 4096;

// The strokes cut into plates: where each stands, which way its row runs, when
// the row gets there.
function cut(pen, at, way) {
  const { data } = pen;
  let low = Infinity,
    high = -Infinity,
    left = Infinity,
    right = -Infinity;
  const strokes = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] || !strokes.length) strokes.push([]);
    const x = data[i] / 256;
    const y = data[i + 1] / 256;
    strokes.at(-1).push([x, y, data[i + 2]]);
    low = Math.min(low, y);
    high = Math.max(high, y);
    left = Math.min(left, x);
    right = Math.max(right, x);
  }
  const mid = (left + right) / 2,
    total = Math.max(1, data[data.length - 2]),
    // The small letters of the rows sit about the middle.
    foot = 0.5 - 2 * (pen.rows - 1);
  let n = 0,
    first = 0,
    last = 0,
    west = Infinity,
    east = -Infinity,
    end = 0,
    furthest = -Infinity;
  for (const s of strokes) {
    const lengths = [0];
    for (let i = 1; i < s.length; i++)
      lengths.push(lengths[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]));
    const long = lengths.at(-1),
      count = Math.max(2, Math.round(long / STEP) + 1);
    let j = 0;
    for (let k = 0; k < count && n < MOST - LEAD - TAIL; k++) {
      const d = (long * k) / (count - 1);
      while (j < s.length - 2 && lengths[j + 1] < d) j++;
      const a = s[j],
        b = s[j + 1] ?? a,
        f = Math.min(1, Math.max(0, (d - lengths[j]) / Math.max(1e-6, lengths[j + 1] - lengths[j] || 1)));
      // The way of the row, over a little more than one segment.
      const p = s[Math.max(0, j - 1)],
        q = s[Math.min(s.length - 1, j + 2)];
      let dx = q[0] - p[0],
        dy = q[1] - p[1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l;
      dy /= l;
      if (!dx && !dy) dx = 1;
      at.set([a[0] + (b[0] - a[0]) * f - mid, a[1] + (b[1] - a[1]) * f - foot, (a[2] + (b[2] - a[2]) * f) / total, k], 4 * n);
      way.set([dx, dy, count, 0], 4 * n);
      // The two ends a row from outside can run into: high up, and far left or right.
      const x_ = at[4 * n],
        y_ = at[4 * n + 1];
      if (x_ - 0.6 * y_ < west) ((west = x_ - 0.6 * y_), (first = n));
      if (x_ + 0.6 * y_ > east) ((east = x_ + 0.6 * y_), (last = n));
      // Where the line of the name ends: low in its last row, and far along.
      const reach = x_ - 3 * y_;
      if (reach > furthest) ((furthest = reach), (end = n));
      n++;
    }
  }
  return { n, wide: right - left, high: high - low, first, last, end, low: low - foot };
}

const head = /* glsl */ `
uniform highp sampler2D plates,ways,beats;
uniform float beatClock;
uniform vec3 penAt,penRight,penUp;
uniform vec4 penEnd,penLead,penTail;
`;
const vertex = /* glsl */ `
  int i=idx;
  vec4 own=A;
  vec3 c0,down,out1=vec3(0.,0.,1.);
  float s,along,lead=0.,show,root=0.;
  if(i<${LEAD}){
    // The row leaves the crown and reaches for the writing.
    creature(0);
    float k=(float(i)+.5)/${LEAD}.;
    vec3 from=carry(vec3(0.,1.,0.)),up_=turned(vec3(0.,1.,0.));
    vec3 to=penAt+penRight*penEnd.x+penUp*penEnd.y;
    vec3 b=from+up_*.7*heroAt.w,c=to+penRight*penLead.x*1.2+penUp*penEnd.w;
    if(penLead.x<0.){float t=k;k=1.-t;} // from the animal, or on into it
    root=(1.-k)*(1.-k);
    float h=1.-k;
    c0=h*h*h*from+3.*h*h*k*b+3.*h*k*k*c+k*k*k*to;
    down=normalize(3.*h*h*(b-from)+6.*h*k*(c-b)+3.*k*k*(to-c))*penLead.x;
    along=float(i)*.14;
    s=penLead.x<0.?k*.2:1.;
    lead=1.;
    show=smoothstep(0.,.25,wordsTake.x*1.25-k*.25)*(1.-smoothstep(0.,.3,wordsTake.y*1.3-k*.3));
  }else if(i<${LEAD + TAIL}){
    // And from the last letter the row goes on, into the crown of a little one.
    creature(1);
    float k=(float(i-${LEAD})+.5)/${TAIL}.;
    vec3 from=penAt+penRight*penTail.x+penUp*penTail.y;
    vec3 to=carry(vec3(0.,1.,0.)),up_=turned(vec3(0.,1.,0.));
    vec3 b=from+penRight*penTail.z*1.6+penUp*penTail.w*1.6,c=to+up_*1.6*size;
    float h=1.-k;
    c0=h*h*h*from+3.*h*h*k*b+3.*h*k*k*c+k*k*k*to;
    down=normalize(3.*h*h*(b-from)+6.*h*k*(c-b)+3.*k*k*(to-c));
    along=float(i)*.14;
    s=1.;
    lead=1.;
    root=k*k*k;
    show=smoothstep(0.,.25,wordsTake.x*1.5-.45-k*.25)*(1.-smoothstep(0.,.3,wordsTake.y*1.3-k*.3));
  }else{
    int j=i-${LEAD + TAIL};
    vec4 p_=texelFetch(plates,ivec2(j%64,j/64),0),w_=texelFetch(ways,ivec2(j%64,j/64),0);
    creature(0);
    c0=penAt+penRight*p_.x+penUp*p_.y;
    down=normalize(penRight*w_.x+penUp*w_.y);
    s=p_.z;
    along=p_.w*${STEP};
    show=smoothstep(0.,.025,wordsTake.x*1.03-s)*(1.-smoothstep(0.,.05,wordsTake.y*1.06-s));
  }
  vec3 side=normalize(cross(out1,down));
  float note=smoothstep(.2,.85,heard(int(mod(s*9.,12.)),.6*s));
  // This plate's own round of the recorded beat.
  float f=mod(beatClock*${RATE}.,${FRAMES}.);
  int f0=int(f);
  // The beat always runs from the crown down.
  int row=i<${LEAD}&&penLead.x<0.?${LEAD-1}-i:i;
  vec2 beat=mix(texelFetch(beats,ivec2(f0,row),0).xy,texelFetch(beats,ivec2((f0+1)%${FRAMES},row),0).xy,fract(f));
  float wave=smoothstep(-.5,.5,beat.y+.6*beat.x);
  float swing=.55+5.*beat.x;
  float em=length(penUp);
  c0+=down*em*.05*clamp(beat.x*3.,-.7,.7);
  swing=mix(.55+2.2*beat.x,swing,lead);
  // A row is as broad as the animal's own at its root in one.
  float broad=mix(em*.125,mix(em*.135,.06,root),lead);
  p=oarAt(c0,down,side,out1,.01,swing,broad,broad*mix(1.05,1.7,lead));
  p=mix(c0,p,show);
  vec3 v0=normalize(cameraPosition-p),sun=normalize(vec3(-cos(ray.x),-sin(ray.x),.55));
  // In the letters the colors run slowly, as down one row, whichever way it turns.
  paint=spectral(fract(.045*along-.21*swift+mix(.08,.35,lead)*dot(down,v0+sun)+mix(.2,.5,lead)*beat.x+.1*wash.x));
  paint=mix(paint,vec3(1.,.97,.93),mix(.5,.3,lead)+.25*note*wave);
  // One brightness from the first letter to the last.
  alpha=(mix(.95+.25*wave,.42+1.15*wave,lead)+.3*note*note)*show*wordsTake.z;
  normal_=vec3(st.x*2.-1.,1.-st.y,note);
  see(p);
  if(show<=0.||wordsTake.z<=0.)p=vec3(0.,-99.,0.);
`;

// Call before the light is built. code and fragmentCode: what the animal's own
// parts are drawn with. The function returned places the words, once the animal
// and the camera have moved.
export function writing(w, { code, fragmentCode, beat, hand }) {
  const net = unpackBeat(beat);
  const u = w.uniforms;
  u.cutFrame = uniform(new T.Vector4(0, 2, 1, 0.2));
  Object.assign(u, {
    penAt: uniform(new T.Vector3()),
    penRight: uniform(new T.Vector3(1, 0, 0)),
    penUp: uniform(new T.Vector3(0, 1, 0)),
    penEnd: uniform(new T.Vector4()),
    penLead: uniform(new T.Vector4(1, 0, 0, 0)),
    penTail: uniform(new T.Vector4()),
    // The little one which swims to the end of the name: where, and its size.
    tieAt: uniform(new T.Vector4(0, -9, 0, 0.4)),
  });
  const table = () => {
    const t = new T.DataTexture(new Float32Array(4 * MOST), 64, MOST / 64, T.RGBAFormat, T.FloatType);
    t.needsUpdate = true;
    return t;
  };
  u.plates = uniform(table());
  u.ways = uniform(table());
  const tape = new T.DataTexture(new Float32Array(4 * FRAMES * MOST), FRAMES, MOST, T.RGBAFormat, T.FloatType);
  tape.needsUpdate = true;
  u.beats = uniform(tape);
  u.beatClock = uniform(0);
  let grow = null,
    grown = 0;
  let clear = 0,
    pen = null,
    made = null;
  const words = inscribe(w, 'comb', { rows: 2, longest: 14, strokes: true, seen: () => clear });
  let mesh = null;
  const at = new T.Vector3(),
    right = new T.Vector3(),
    up = new T.Vector3(),
    q = new T.Vector3();
  const build = () => {
    mesh = batch(w, new T.PlaneGeometry(1, 1, 6, 3), MOST, vertex, {
      code: code + head + oarGLSL + 'varying vec3 normal_;',
      material: additive,
      order: 7,
      fragmentCode: fragmentCode + 'varying vec3 normal_;',
      fragment: /* glsl */ `
      ${oarFragment}
      float close=smoothstep(.3,1.,distance(at,cameraPosition));
      gl_FragColor=vec4(paint*tip*(.55+.7*hair)*ends*close*wet(),alpha*.75);
    `,
    });
    return mesh;
  };
  const dispose = w.dispose;
  w.dispose = function () {
    dispose?.call(this);
    u.plates.value.dispose();
    u.ways.value.dispose();
    tape.dispose();
  };
  const place = () => {
    const camera = w.camera,
      hero = u.heroAt.value;
    if (words.pen !== pen) {
      pen = words.pen;
      made = null;
      if (pen) {
        made = cut(snug(pen), u.plates.value.image.data, u.ways.value.image.data);
        u.plates.value.needsUpdate = u.ways.value.needsUpdate = true;
        mesh.geometry.instanceCount = LEAD + TAIL + made.n;
        made.side = 0;
        grow = grower(net, tape.image.data, (made.n * 2654435761) >>> 0);
        grown = 0;
      }
    }
    // The row is grown a stretch at a time, ahead of its being written.
    if (made && grown < LEAD + TAIL + made.n) {
      for (const end = Math.min(LEAD + TAIL + made.n, grown + 160); grown < end; grown++) grow(grown);
      tape.needsUpdate = true;
    }
    u.beatClock.value = w.time;
    // Too wide or too tall even with all the water to itself.
    if (made && Math.min((WIDE * w.camera.aspect) / made.wide, TALL / made.high) < LEAST) words.refuse();
    mesh.visible = w.time < 0.5 || (!!made && u.wordsTake.value.z > 0);
    clear = 0;
    if (!made) return;
    camera.updateMatrixWorld();
    const far = camera.position.z - hero.z,
      high = 2 * far * Math.tan((camera.fov * Math.PI) / 360),
      wide = high * camera.aspect;
    // Where the middle of the picture is in the animal's own depth: the view sways.
    q.set(0, 0, 0.5).unproject(camera).sub(camera.position);
    const cx = camera.position.x - (q.x * far) / q.z,
      cy = camera.position.y - (q.y * far) / q.z;
    // The title's water is measured first, on the side away from the animal, and
    // the animal is asked to keep out of it (comb.js). Then it is held.
    const held = u.wordsTake.value.z > 0 && made.lay;
    if (!held) {
      made.side = -hand;
      const body = BODY * hero.w,
        // All the width there is beside an animal drawn back to the other edge.
        room = Math.min(WIDE * wide, 2 * EDGE * wide - 2 * body - 0.2),
        big = EM_X * high * (made.wide < 9 ? 1.25 : 1),
        x = Math.min(big, room / Math.max(1, made.wide), (TALL * high) / made.high),
        half = 0.5 * made.wide * x;
      // A title which cannot be had at this size is the strip's, at once.
      made.lay = { x, off: made.side * (EDGE * wide - half - 0.02 * wide), fits: x >= LEAST * high };
    }
    const { x, off, fits } = made.lay,
      half = 0.5 * made.wide * x;
    at.set(cx + off, cy + 0.2 * high, hero.z);
    u.penAt.value.copy(at);
    u.penRight.value.set(x, 0, 0);
    u.penUp.value.set(0, x, 0);
    // The end of the line that looks towards the animal.
    const plates = u.plates.value.image.data,
      e = made.side < 0 ? made.last : made.first;
    // It comes down onto the writing from above, or its bend would read as a letter.
    u.penEnd.value.set(plates[4 * e], plates[4 * e + 1], 0, 2.6);
    u.penLead.value.x = made.side < 0 ? -1 : 1;
    u.cutFrame.value.set(at.x, at.y, half, 0.8 * made.high * x * 0.5 + x);
    // The tail leaves the end of the name to the right and down, and the little
    // one comes to hang under it.
    const ex = plates[4 * made.end],
      ey = plates[4 * made.end + 1];
    u.penTail.value.set(ex, ey, 1.3, -0.5);
    u.tieAt.value.set(at.x + ex * x + 0.5 * x, at.y + made.low * x - 0.17 * high, hero.z, 0.36);
    let inside = 1;
    for (const k of [-1, 1]) {
      q.set(at.x + k * half, at.y, at.z).project(camera);
      inside *= smooth(0, 0.02, 1 - Math.abs(q.x)) * smooth(0, 0.04, q.y + 0.6) * smooth(0, 0.04, 0.92 - q.y);
    }
    const rising = u.omen.value.y >= 0 && u.omen.value.y < 9 && u.wordsTake.value.z <= 0;
    // How far the animal must be from the middle, and whether it is there.
    const need = 2 * half - EDGE * wide + BODY * hero.w + 0.15;
    words.push = need;
    const apart = smooth(-0.35, -0.1, hand * (hero.x - cx) - need);
    if (!fits) inside = 0;
    clear = (rising ? 0 : 1) * inside * apart * smooth(0, 0.08, u.surf.value.x - (at.y - cy) / (0.5 * high));
  };
  place.build = build;
  return place;
}
