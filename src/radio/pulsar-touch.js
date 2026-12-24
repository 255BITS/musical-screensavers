// A bite that is felt. When the music snaps the jaws shut on a tail, the tip stays held in
// the mouth, a wave runs from there up the bitten body to its head, the head that bit is
// checked, and scales fly from between the teeth. The time course of the wave and of the
// check is a recorded knock (contact.js); that it runs along the body, and how far, is staging.
import * as T from 'three';
import { smooth } from '../random.js';
import { uniform } from '../world.js';
import { Contact, steps } from './contact.js';
import { bentGLSL, stations } from './pulsar-glsl.js';
import { scatter } from './stage.js';

const gape = 0.3, // s from the jaws opening to their closing on the tail
  reach = 1.5, // how near the nose must be to a tail to take it
  travel = 1.3, // s for the wave to run from the tip to the head
  held = 1.5, // s the jaws stay shut on it
  blur = 0.09; // s: the recording is read a little wide, so that no station jumps

// The answer's surface course at age (s), or 0.
function course(e, age) {
  if (!e || age <= 0 || age >= e.duration) return 0;
  const x = (age / e.duration) * (steps - 1),
    s = Math.min(Math.floor(x), steps - 2);
  return e.course[4 * s] + (x - s) * (e.course[4 * s + 4] - e.course[4 * s]);
}
// The same, eased in and read over a short stretch of time.
function eased(e, age) {
  let sum = 0;
  for (let j = -2; j <= 2; j++) sum += course(e, age + j * blur) * (3 - Math.abs(j));
  return (sum / 9) * smooth(0, 0.3, age);
}
// How firmly the jaws hold, age seconds after they closed.
const grip = (age) => smooth(-0.2, 0, age) * smooth(held, held - 0.6, age);

export function bites(w, models, seed, pair) {
  const touch = (w.touch = new Contact(models, seed));
  // Where and when each of the two last closed its teeth, which way the scales fly off
  // and what color they are.
  const mouths = [new T.Vector4(0, 0, 0, -9), new T.Vector4(0, 0, 0, -9)],
    flung = [new T.Vector3(1, 0, 0), new T.Vector3(1, 0, 0)],
    hues = [new T.Color(), new T.Color()];
  w.uniforms.mouths = uniform(mouths);
  w.uniforms.flung = uniform(flung);
  w.uniforms.hues = uniform(hues);
  const hurt = pair.map(() => ({
    tail: -9,
    head: -9,
    chomp: -9,
    by: 0,
    due: false,
    byTail: null,
    byHead: null,
    // The bite before, whose wave is still under way when the next one comes.
    was: { tail: -9, head: -9, byTail: null, byHead: null },
  }));
  const tails = pair.map(() => new T.Vector3()),
    noses = pair.map(() => new T.Vector3()),
    // Between the teeth, which way the head looks, and its crown.
    jaws = pair.map(() => new T.Vector3()),
    ahead = pair.map(() => new T.Vector3()),
    crown = pair.map(() => new T.Vector3()),
    short = new T.Vector3();
  let count = 0,
    wanted = false;
  // Few scales, no two alike, torn off mostly to one side; they tumble and fall behind.
  scatter(
    w,
    56,
    /* glsl */ `
    int m=idx<28?0:1;
    vec4 mouth=mouths[m];
    float own=hash21(vec2(id,11.)),t=mouthNow-mouth.w-.1*own;
    vec3 loose=vec3(hash21(vec2(id,13.)),hash21(vec2(id,17.)),hash21(vec2(id,23.)))-.5;
    if(t<=0.||t>1.4){p=vec3(0.,0.,99.);size=0.;alpha=0.;}
    else{
      float seen,speed=.5+3.2*own*own;
      vec3 way=normalize(flung[m]+1.1*loose);
      p=bent(mouth.xyz+way*(.15+speed*(1.-exp(-2.6*t))*.75)+loose*.2-vec3(0.,.5*t*t,0.),0.,seen);
      float turning=t*(5.+14.*hash21(vec2(id,29.)))*(own-.45);
      angle=tau*own+turning*.4;
      float big=hash21(vec2(id,19.));
      size=(.05+.2*big*big*big)*(1.-.5*t/1.4);
      // Edge on, then flat again, as it turns over.
      shape=vec2(1.,.16+.6*abs(sin(turning+6.*own)));
      paint=hues[m]*(.55+1.1*abs(sin(turning+6.*own+.6)))*seen;
      alpha=(1.-smoothstep(.75,1.4,t))*smoothstep(0.,.08,t);
    }
  `,
    {
      code: bentGLSL + 'uniform vec4 mouths[2];uniform vec3 flung[2],hues[2];uniform float mouthNow;',
      order: 9,
      // A scale: round behind, pointed in front, with a bright keel.
      fragment: `
      float out_=length(vec2(st.x,st.y*(1.+.7*st.x)+.12*sin(7.*st.x)));
      gl_FragColor=vec4(paint*(.7+.6*smoothstep(.3,0.,abs(st.y))),alpha*smoothstep(1.,.8,out_));
    `,
    },
  );
  const now = (w.uniforms.mouthNow = uniform(0));
  return {
    // A stroke of the music: whoever has a tail at its mouth takes it.
    snap() {
      wanted = true;
    },
    // What the bite does to the jaws of i at time t, on top of jaw: wide, then shut.
    gape(i, t, jaw) {
      const age = t - hurt[i].chomp - gape;
      if (age < -gape) return 0;
      const wide = age < 0 ? 0.55 * Math.sin((Math.PI * (age + gape)) / gape) : 0;
      // And they open again to let it go: the tail does not leave through shut teeth.
      const loose = age > held - 0.8 && age < held + 0.3 ? Math.sin((Math.PI * (age - held + 0.8)) / 1.1) : 0;
      return wide + 0.42 * loose * loose - Math.max(0, jaw - 0.06) * grip(age);
    },
    // Shake the spine of dragon i, and note where its tail tip lies.
    shake(i, spine, t) {
      const h = hurt[i],
        last = stations - 1;
      tails[i].fromArray(spine, 4 * last);
      const was = h.was;
      if (t - h.tail > travel + 3 && t - h.head > 3 && t - was.tail > travel + 3 && t - was.head > 3) return;
      for (let k = 0; k < stations; k++) {
        const f = k / last,
          // Nothing moves at the tip, which is in the teeth.
          push =
            -2 *
              (eased(h.byTail, t - h.tail - (1 - f) * travel) +
                eased(was.byTail, t - was.tail - (1 - f) * travel)) *
              Math.exp(-(1 - f) * 0.9) *
              smooth(1, 0.72, f) +
            0.95 * (eased(h.byHead, t - h.head) + eased(was.byHead, t - was.head)) * Math.exp(-f * 6);
        for (let j = 0; j < 3; j++) spine[4 * k + j] += spine[4 * (stations + k) + j] * push;
      }
    },
    // Where the head of i is, once its spine lies where it will be drawn.
    head(i, nose, spine, facing, up, size) {
      noses[i].fromArray(nose);
      ahead[i].copy(facing);
      crown[i].copy(up).addScaledVector(ahead[i], -ahead[i].dot(up)).normalize();
      jaws[i]
        .fromArray(spine, 0)
        .addScaledVector(ahead[i], 2.5 * size)
        .addScaledVector(crown[i], -0.55 * size);
    },
    // After all are posed: what is held goes with the mouth, and does anybody bite now?
    step(t) {
      now.value = t;
      for (let i = 0; i < pair.length; i++) pair[i].own.tuck.value = 0;
      for (let i = 0; i < pair.length; i++) {
        const h = hurt[i],
          hold = grip(t - h.chomp - gape);
        if (hold <= 0) continue;
        const bitten = pair[h.by],
          { spine } = bitten,
          tip = 4 * (stations - 1);
        // The end of the tail is between the teeth and stays there, its fan folded.
        short.copy(jaws[i]).sub(tails[h.by].fromArray(spine, tip));
        for (let k = Math.floor(0.6 * stations); k < stations; k++) {
          const share = smooth(0.6, 0.99, k / (stations - 1)) * hold;
          spine[4 * k] += short.x * share;
          spine[4 * k + 1] += short.y * share;
          spine[4 * k + 2] += short.z * share;
        }
        bitten.own.tuck.value = hold;
        bitten.texture.needsUpdate = true;
      }
      // The scales fly as the teeth close, from where they close.
      for (let i = 0; i < pair.length; i++) {
        const h = hurt[i];
        if (!h.due || t < h.chomp + gape) continue;
        h.due = false;
        mouths[i].set(jaws[i].x, jaws[i].y, jaws[i].z, t);
        flung[i].copy(crown[i]).addScaledVector(ahead[i], 0.7);
        hues[i].copy(pair[h.by].own.inks.value[2]);
      }
      if (!wanted) return;
      wanted = false;
      for (let i = 0; i < pair.length; i++) {
        const other = pair[1].way ? 1 - i : i,
          h = hurt[i],
          bitten = hurt[other];
        if (!pair[i].way || !pair[i].group.visible || t - h.chomp < 2.2) continue;
        if (noses[i].distanceTo(tails[other]) > reach) continue;
        h.chomp = t;
        h.by = other;
        const cue = { vn: 1, vt: 1, tilt: 0.25, spin: 0.8, size: 1, slow: 2.6 };
        const tailed = bitten.was.byTail,
          headed = h.was.byHead;
        Object.assign(bitten.was, { tail: bitten.tail, byTail: bitten.byTail });
        Object.assign(h.was, { head: h.head, byHead: h.byHead });
        bitten.byTail = touch.knock('tail' + (count % 12), cue, tailed ?? undefined);
        h.byHead = touch.knock('head' + (count++ % 12), cue, headed ?? undefined);
        bitten.tail = h.head = t + gape;
        h.due = true;
      }
    },
  };
}
