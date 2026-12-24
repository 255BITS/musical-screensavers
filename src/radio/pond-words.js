import * as T from 'three';
import { uniform } from '../world.js';
import { random } from '../random.js';
import { inscribe, readable, wordsGLSL } from './words.js';
import { growthNet, grow } from './growth.js';
import { land } from './pond-tale.js';
import { penRuns } from './glint.js';

// The title is in the net of light in the pond. The pen's strokes are threads of
// that net, as wide and about as bright as the others, and the net round them is
// tied to them: threads leave the letters and run on from knot to knot. Every
// thread is grown by a small ParticleGAN which learned how the threads of real
// caustics wander and branch (training/growth/koi.md). It gives paths only; the
// pond colors them, the swell moves them, and there its own net is taken away.
export const writtenGLSL = /* glsl */ `
  ${wordsGLSL}
  uniform sampler2D threads;
  uniform vec4 page; // middle on the bed, world units per x height
  uniform vec4 patch_; // half the width and height of the drawn net, and of the words, in x heights
  // x: the light of the threads here, y: how much of the pond's own net they
  // replace, z: how hushed the water is, so that the word stands out of it.
  vec3 gathered(vec2 p){
    vec2 at_=(p-page.xy)/page.z;
    float t=swift;
    // The same water lies over these threads as over the rest.
    vec2 moved=at_+.13*(vec2(noise(at_*.7+vec2(.5,-.4)*t),noise(at_*.7+vec2(-.3,.45)*t+7.))-.5)
      +.07*(vec2(noise(at_*1.7+vec2(-.7,.5)*t),noise(at_*1.7+vec2(.4,.6)*t+3.))-.5)
      +.05*(vec2(noise(at_*4.3+vec2(.9,.3)*t),noise(at_*4.3+vec2(-.5,.8)*t+11.))-.5)-.3*rings(p);
    vec2 uv=moved/(2.*patch_.xy)+.5;
    vec4 m=texture2D(threads,uv);
    float run=sat(uv.x);
    float on=smoothstep(0.,.45,wordsTake.x*1.45-run)*(1.-smoothstep(0.,.45,wordsTake.y*1.45-run));
    float there=sat(wordsTake.z*1.5)*on;
    // Still water round the words, with a soft and uneven edge.
    float away=length(at_/(patch_.zw+vec2(3.,2.4)))+.22*(noise(at_*.5+3.)-.5);
    float calm=1.-smoothstep(.55,1.65,away);
    // It gives way to the pond's net over a wide ragged rim.
    float rim=length(max(vec2(0.),abs(at_)-patch_.xy+5.)/4.5)+.35*(noise(at_*.45+3.)-.5);
    // The letters shine alike; the net round them gathers unevenly.
    float net=m.g*(.7+.6*noise(at_*1.9+vec2(.3,-.2)*t))*(1.-.92*calm);
    return vec3(max(m.r*(.93+.14*noise(at_*1.3+vec2(.3,-.2)*t)),net),(1.-smoothstep(.15,.95,rim))*there,calm*there);
  }
`;

const TEXELS = 22; // of the drawn net for one x height
// Around the writing: the margin of the drawn net, and the size of its cells.
const margin = 6,
  cell = 3.1,
  // Between the two rows, in x heights.
  apart = 2.3;
// A small letter in lines of a picture of 1080, before the thread's own width
// makes it some five more: what is wanted and the least a sofa reads. The words
// are never wider or taller than these, tails and all.
const wanted = 30,
  least = 28,
  widest = 720,
  highest = 170,
  // From the top of a tall letter to the foot of a tail, in one row, in x heights.
  ink = 3.45;

// The threads of the net round the writing, as guides in x heights: from the
// middle of the block, x right and y up.
export function lattice(lines, wide, tall, rng) {
  const ink = lines.flat();
  const near = (x, y) => ink.reduce((m, [px, py]) => Math.min(m, (px - x) ** 2 + (py - y) ** 2), 1e9);
  const clearly = (a, b, room, from = 0) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (t < from) continue;
      if (near(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) < room * room) return false;
    }
    return true;
  };
  const W = wide / 2 + margin,
    H = tall / 2 + margin;
  const knots_ = [];
  for (let j = 0, y = -H; y <= H; j++, y += cell * 0.87)
    for (let x = -W + (j % 2) * cell * 0.5; x <= W; x += cell) {
      const p = [x + (rng() - 0.5) * cell * 0.7, y + (rng() - 0.5) * cell * 0.6];
      if (near(...p) > 2.6 ** 2) knots_.push(p);
    }
  const guides = [];
  // A thread bows a little, as the light between two swells does.
  const tie = (a, b) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      k = (rng() - 0.5) * 0.5;
    guides.push({ points: [a, [(a[0] + b[0]) / 2 - k * dy, (a[1] + b[1]) / 2 + k * dx], b], width: 1 });
  };
  // Knots are neighbors when no third lies between them.
  for (let i = 0; i < knots_.length; i++)
    for (let j = i + 1; j < knots_.length; j++) {
      const a = knots_[i],
        b = knots_[j],
        d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d > 1.8 * cell) continue;
      const mx = (a[0] + b[0]) / 2,
        my = (a[1] + b[1]) / 2;
      if (knots_.some((c) => c !== a && c !== b && Math.hypot(c[0] - mx, c[1] - my) < d / 2)) continue;
      if (clearly(a, b, 2.2)) tie(a, b);
    }
  // One thread of the net comes in to the first letter and one goes on from the
  // last, so that the word is a stretch of it. Nothing else touches the letters.
  const lead = (tip, way) => {
    const to = knots_
      .filter(([x, y]) => way * (x - tip[0]) > 2.5 && Math.abs(y - tip[1]) < 2.5)
      .sort((a, b) => Math.hypot(a[0] - tip[0], a[1] - tip[1]) - Math.hypot(b[0] - tip[0], b[1] - tip[1]))[0];
    return to ?? [tip[0] + way * 4.5, tip[1] + (rng() - 0.5) * 2];
  };
  const first = lines.reduce((a, run) => (run[0][0] < a[0] && run[0][1] >= a[1] - 1 ? run[0] : a), lines[0][0]),
    last = lines.reduce((a, run) => {
      const p = run.at(-1);
      return p[1] < a[1] - 1 || (p[1] < a[1] + 1 && p[0] > a[0]) ? p : a;
    }, lines[0].at(-1));
  const leads = [
    [first, lead(first, -1)],
    [last, lead(last, 1)],
  ].map(([a, b]) => ({ points: [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + (rng() - 0.5)], b], width: 0.8 }));
  return { guides, leads };
}

// Strands into a picture of light: each a soft line, the brightest wins.
function paint(data, W, H, strands, light, sigma, rng, channel = 0, even = 0) {
  const reach = Math.ceil(2.2 * sigma);
  for (const { points, width } of strands) {
    // One thread is brighter than the next, and along itself, as caustics are.
    // The letters are even from the first to the last.
    const own = light * (even ? 1 : 0.82 + 0.36 * rng()),
      phase = 7 * rng();
    for (let i = 0; i + 1 < width.length; i++) {
      const ax = points[2 * i] * TEXELS + W / 2,
        ay = points[2 * i + 1] * TEXELS + H / 2,
        bx = points[2 * i + 2] * TEXELS + W / 2,
        by = points[2 * i + 3] * TEXELS + H / 2,
        dx = bx - ax,
        dy = by - ay,
        long = dx * dx + dy * dy || 1;
      const v = 255 * own * (even ? 1 : 1 + 0.15 * Math.sin(phase + i * 0.6)),
        wide = sigma * Math.max(0.75, Math.min(1.35, width[i]));
      for (
        let y = Math.max(0, Math.floor(Math.min(ay, by) - reach));
        y <= Math.min(H - 1, Math.max(ay, by) + reach);
        y++
      )
        for (
          let x = Math.max(0, Math.floor(Math.min(ax, bx) - reach));
          x <= Math.min(W - 1, Math.max(ax, bx) + reach);
          x++
        ) {
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / long)),
            d = Math.hypot(x - ax - t * dx, y - ay - t * dy) / wide,
            k = 4 * (y * W + x) + channel,
            c = Math.min(255, v * Math.exp(-d * d * d));
          if (c > data[k]) data[k] = c;
        }
    }
  }
}

export function bed(w, tale, models) {
  const u = w.uniforms;
  const net = growthNet(models.nets['growth-koi']);
  const texture = (data, W, H) => {
    const t = new T.DataTexture(data, W, H, T.RGBAFormat);
    t.magFilter = T.LinearFilter;
    t.minFilter = T.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  Object.assign(u, {
    threads: uniform(texture(new Uint8Array(4), 1, 1)),
    page: uniform(new T.Vector4(0, 0, 1, 0)),
    patch_: uniform(new T.Vector4(1, 1, 0, 0)),
  });
  const block = (words) => ({ wide: words.pen.width, tall: words.pen.rows > 1 ? 2.6 + apart : 2.6 });
  // The net is grown once for a title, a little in each frame.
  let serial = -1,
    work = null;
  const begin = (words) => {
    const { wide, tall } = block(words),
      rng = random((Math.floor((w.design[0] + 2) * 1e8) + 997 * words.serial) >>> 0);
    const lines = penRuns(words.pen, 8, -wide / 2, 1.8 - tall / 2, apart).map((run) =>
      // penRuns counts down from the top.
      run.filter((_, i) => !(i % 2) || i === run.length - 1).map(([x, y]) => [x / 8, -y / 8]),
    );
    const W = Math.ceil((wide + 2 * margin) * TEXELS),
      H = Math.ceil((tall + 2 * margin) * TEXELS),
      data = new Uint8Array(4 * W * H);
    return (function* () {
      const pen = lines.map((points) => ({ points, width: 1, wander: 0.2, forks: 0 }));
      const written = yield* grow(net, pen, { step: 0.22, rng });
      paint(data, W, H, written, 0.96, 0.13 * TEXELS, rng, 0, 1);
      yield;
      const { guides, leads } = lattice(lines, wide, tall, rng);
      const drawn = (list, wander, taper) => list.map((g) => ({ ...g, wander, forks: 0, taper }));
      paint(data, W, H, yield* grow(net, drawn(leads, 0.9, [1, 0.5]), { step: 0.25, rng }), 0.5, 0.11 * TEXELS, rng);
      yield;
      const tied = yield* grow(net, drawn(guides, 1.7, [1, 1]), { step: 0.3, rng });
      for (let i = 0; i < tied.length; i += 12) {
        paint(data, W, H, tied.slice(i, i + 12), 0.45, 0.11 * TEXELS, rng, 1);
        yield;
      }
      u.threads.value.dispose();
      u.threads.value = texture(data, W, H);
      u.patch_.value.set(W / TEXELS / 2, H / TEXELS / 2, wide / 2, tall / 2 - 0.5);
    })();
  };
  const { dispose, prepass } = w;
  w.dispose = function () {
    dispose?.call(this);
    u.threads.value.dispose();
  };
  w.prepass = (renderer, ...size) => {
    prepass?.(renderer, ...size);
    const state = w.inscription;
    const wanted_ = state.pen && lines_(block(state));
    if (wanted_ && serial !== state.serial && (u.wordsTake.value.z > 0 || state.due)) {
      serial = state.serial;
      work = begin(state);
    }
    const until = performance.now() + 6;
    while (work && performance.now() < until) if (work.next().done) work = null;
  };
  let then = 0;
  const ray = new T.Vector3(),
    from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3();
  let held = null,
    spot = null,
    level = 0;
  const bone = new T.Vector3(),
    edge = new T.Vector3();
  // How much of the writing lies under a fish or the dragon now, as the eye has it.
  const covered = (place, long, em, tall) => {
    const data = u.spines?.value.image.data;
    if (!data) return 0;
    // Places all over the writing, both rows.
    const points = [];
    for (const j of tall > 3 ? [-1.3, 1.3] : [0])
      for (let i = 0; i < 13; i++) {
        from.set(place.x + (i / 12 - 0.5) * long * em, place.y + j * em, place.z).project(w.camera);
        points.push([from.x * w.camera.aspect, from.y]);
      }
    const spots = new Set();
    const hide = (x, y, r) => points.forEach(([px, py], i) => Math.hypot(px - x, py - y) < r && spots.add(i));
    for (let o = 0; o < data.length; o += 24) {
      bone.set(data[o], data[o + 1], data[o + 2]).project(w.camera);
      edge.set(data[o] + data[o + 3] + 0.25, data[o + 1], data[o + 2]).project(w.camera);
      hide(bone.x * w.camera.aspect, bone.y, Math.abs(edge.x - bone.x) * w.camera.aspect);
    }
    return spots.size / points.length;
  };
  // Where on the bed a point of the screen looks.
  const down = (x, y) => {
    const eye = w.camera.position;
    ray.set(x, y, 0.5).unproject(w.camera).sub(eye);
    let z = 0,
      s = (z - eye.z) / ray.z;
    if (eye.y + s * ray.y > land.lip) {
      z = land.rise;
      s = (z - eye.z) / ray.z;
    }
    return new T.Vector3(eye.x + s * ray.x, eye.y + s * ray.y, z);
  };
  // How large a small letter is in lines of 1080, or 0 when the name cannot be
  // both small and read here.
  const lines_ = ({ wide, tall }) => {
    const px = Math.min(tall > 3 ? wanted : wide < 6 ? 46 : 36, widest / wide, highest / (tall - 2.6 + ink));
    return px < least ? 0 : px;
  };
  // One x height in the world.
  const sizeAt = (place, px) =>
    (px / 1080) * 2 * place.distanceTo(w.camera.position) * Math.tan((w.camera.fov * Math.PI) / 360);
  // shy: how much a fish across the line counts. Fish passing over writing that
  // is there already are only the pond.
  // shy under one: the words are written there already, and the eye drifts a little.
  const measure = (place, words, shy = 2.5) => {
    const held_ = shy < 1;
    const size = words.pen && lines_(block(words));
    if (!size) return { seen: 0, em: 1, dark: 0 };
    const { wide, tall } = block(words);
    const long = Math.max(1, wide);
    const em = sizeAt(place, size);
    up.set(0, em, 0);
    let seen = 1;
    // The foot of each row.
    for (const y of [tall / 2 - 1.8, tall > 3 ? tall / 2 - 1.8 - apart : tall / 2 - 1.8]) {
      from.set(place.x - 0.5 * long * em, place.y + y * em, place.z);
      to.copy(from).x += long * em;
      seen = Math.min(seen, readable(w.camera, from, to, up));
    }
    // Three in a hundred clear of the sides, and clear of the controls below.
    for (const i of [-0.5, 0.5])
      for (const j of [-0.5, 0.5]) {
        from.set(place.x + i * long * em, place.y + j * tall * em, place.z).project(w.camera);
        if (Math.abs(from.x) > (held_ ? 0.96 : 0.93) || from.y < (held_ ? -0.62 : -0.58)) seen = 0;
      }
    // The tall letters of the upper row stay well inside the picture.
    from.set(place.x, place.y + (tall / 2 + 0.2) * em, place.z).project(w.camera);
    if (from.y > (held_ ? 0.99 : 0.94)) seen = 0;
    const home = place.y > land.lip ? place.y - land.step : place.y;
    // The sign the two of them make lies over the bed.
    const ring = w.hero?.();
    if (ring?.radius === land.half) {
      const dx = Math.max(0, Math.abs(place.x - ring.at[0]) - 0.5 * long * em);
      // The tails of the lower row too: the two would swim over them.
      const dy = Math.max(0, Math.abs(place.y - ring.at[1]) - (tall / 2 + (held_ ? -1.2 : 0.3)) * em);
      if (Math.hypot(dx, dy) < land.half + 0.05) seen = 0;
    }
    // The falls are no place to write.
    if (place.y > land.lip - 1.5 && place.y < land.lip + 2.5) seen = 0;
    // The lilies lie over the four corners.
    for (const x of [-5.5, 5.5])
      for (const y of [-2.9, 2.9]) {
        const dx = Math.max(0, Math.abs(place.x - x) - 0.5 * long * em);
        const dy = Math.max(0, Math.abs(home - y) - em);
        if (Math.hypot(dx, dy) < 1.3) seen *= 0.3;
      }
    // The little fish are about to stand in their signs round the ring, or do.
    if (tale.act === 'meet' || tale.act === 'wheel') {
      const dx = Math.max(0, Math.abs(place.x) - 0.5 * long * em);
      const dy = Math.max(0, Math.abs(place.y) - (tall / 2 - 1.2) * em);
      if (Math.hypot(dx, dy) < land.half + 0.1) seen = 0;
    }
    // Going up the stream, or over the falls, the eye leaves its place behind.
    if (tale.act === 'stream' || tale.act === 'dive') seen = 0;
    // Nor the water the dragon is winding over, round the moon.
    if (tale.act === 'fly')
      for (const k of [-0.5, -0.25, 0, 0.25, 0.5]) {
        const r = Math.hypot((place.x + k * long * em) / 1.42, place.y - land.step);
        if (r > 1.6 && r < 4.6) seen = 0;
      }
    // Not on the moss of the banks.
    const h = home, n = h / 7.1;
    if (Math.abs(place.x) + 0.5 * long * em > 3.2 + 4.9 * Math.exp(-n * n * n * n) - 0.6) seen *= 0.3;
    // Light shows best in dark water: the night side of the pond, as placeGLSL has it.
    const mark = u.mark.value,
      side = (place.x * Math.cos(mark.x) + home * Math.sin(mark.x)) * mark.z,
      t = Math.max(0, Math.min(1, (side + 1.7) / 3.4)),
      hour = u.scene.value.x,
      dark = hour + (t * t * (3 - 2 * t) - hour) * 0.92 * mark.y;
    return { seen: seen * Math.max(0, 1 - shy * covered(place, long, em, tall)), em, dark };
  };
  // Open water beside the ring the fish keep, else above or below it.
  const spots = [
    [-0.68, 0.04],
    [0.68, 0.04],
    [-0.68, -0.14],
    [0.68, 0.2],
    [0, 0.7],
    [-0.45, -0.45],
    [0.45, -0.45],
    [-0.55, 0.52],
    [0.55, 0.52],
    [0, -0.5],
    [-0.66, 0.4],
    [0.66, 0.4],
    [-0.66, -0.36],
    [0.66, -0.36],
    [0, 0.76],
  ];
  const best = (words) => {
    let top = null,
      from_ = null,
      most = -1,
      found = 0;
    for (const s of spots) {
      const place = down(...s);
      const { seen, dark } = measure(place, words);
      // Above and below, the little fish stand in their signs: beside is better.
      const value = seen * (1 + 0.6 * dark);
      if (value > most + 0.03) [top, from_, most, found] = [place, s, value, seen];
    }
    return { place: top, spot: from_, seen: found };
  };
  const words = inscribe(w, 'koi', {
    rows: 2,
    longest: 14,
    strokes: true,
    seen(state) {
      if (held && u.wordsTake.value.z > 0) return measure(held, state, 0.8).seen;
      // While the two come together they swim across any long line.
      return tale.act === 'meet' && state.pen?.width > 12 ? 0 : best(state).seen;
    },
  });
  // The school gives the writing its water: those which would swim over it go on
  // past it, away from the sign. Each glides there, and back when it is gone.
  const aside = [];
  const part = (school, place, em, words, dt) => {
    const ramp = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const { wide, tall } = place ? block(words) : { wide: 0, tall: 0 },
      wHalf = (wide / 2) * em,
      hHalf = (tall / 2) * em,
      way = place && place.y - (place.y > land.lip ? land.step : 0) < 0 ? -1 : 1;
    for (let i = 0; i < school.length; i += 2) {
      const f = school[i];
      let to = 0;
      if (place) {
        const beside = 1 - ramp(wHalf + 0.4, wHalf + 1.4, Math.abs(f.x - place.x)),
          d = way * (f.y - place.y);
        // All that would be near the writing go clear past it, not part of the way.
        if (d > -hHalf - 0.9) to = way * beside * Math.max(0, hHalf + 0.5 - d);
      }
      aside[i] = (aside[i] ?? 0) + (to - (aside[i] ?? 0)) * -Math.expm1(-dt * 2.4);
      f.y += aside[i];
    }
  };
  // Called once the eye is in its place for this frame.
  return (school) => {
    const dt = Math.max(0, Math.min(0.1, w.time - then));
    then = w.time;
    if (words.pen && !lines_(block(words))) words.refuse();
    // The upper pond has become the lower one, and the writing goes down with it.
    if (held && tale.level !== level) {
      held.y -= land.step * (tale.level - level);
      held.z -= land.rise * (tale.level - level);
    }
    level = tale.level;
    // While there is a title to read, the two stay in their ring.
    if ((words.live || words.due) && tale.act === 'wheel' && tale.age < 30)
      tale.long = Math.max(tale.long, tale.age + 2);
    if (u.wordsTake.value.z <= 0) {
      held = null;
      part(school, null, 0, null, dt);
      return;
    }
    if (!held) ({ place: held, spot } = best(words));
    // The eye drifts in toward the sign; the light keeps its place in the view.
    else if (tale.act === 'meet' || tale.act === 'wheel') held.lerp(down(...spot), 0.02);
    const { em } = measure(held, words);
    u.page.value.set(held.x, held.y, em, 0);
    part(school, held, em, words, dt);
  };
}
