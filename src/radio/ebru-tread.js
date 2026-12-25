// The finished elephant in the tray takes one slow, heavy stride and stands. The
// legs of the drawing follow a walk painted by models/gait/amble (elephants
// walking, on plates and film): the recorded phase comes from how far the
// figure has gone, a planted foot stays where it is on the water, and the figure
// goes forward. It was drawn at a moment of that walk, one fore foot just down
// and the hind foot across from it about to leave the ground, so that a whole
// stride later it stands as it was drawn. The water where it stood is the sheet
// as it was before the animal.
import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { pond } from './ebru.js';
import { most, Skeleton, skinGLSL } from './ebru-puppets.js';
import { along, legOf, pillar, setPillar, stepOf } from './ebru-stride.js';
import { spare } from './ebru-troupe.js';

// far: how far it goes, one stride. speed, start, stop: how fast at most, how
// quickly it gets there, how early it slows down. heave, nod: how many times the
// recorded rise of the back and nod of the head: the figure is drawn tall for steps
// that fit the tray. roll: how far a shoulder or hip goes down when the near leg
// carries the weight, and up when the far one does. curl: how far the trunk may
// close toward the head, from how it was drawn: eased from the first angle on,
// never past the second.
export const tread = {
  far: 0.5,
  speed: 0.34,
  start: 0.5,
  stop: 0.3,
  heave: 2.2,
  nod: 2.5,
  roll: 0.022,
  curl: [0.55, 0.85],
  gravity: 0.275,
};
// The rig lists its legs fore, fore, hind, hind; a stride LH, LF, RH, RF. The
// first and the last leg of the rig are drawn as one side, the near one.
const follows = [1, 3, 2, 0];

// A weight on a spring, dragged along by what it hangs on.
class Swing {
  constructor(quick, damp) {
    Object.assign(this, { quick, damp });
    this.reset();
  }
  reset() {
    this.at = this.rate = 0;
  }
  step(dt, push) {
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.rate += (push - this.quick ** 2 * this.at - 2 * this.damp * this.quick * this.rate) * h;
      this.at += this.rate * h;
    }
  }
}

export class Tread {
  constructor(gaits, seed) {
    this.stride = gaits.stride('walk', tread.gravity, seed, 'amble', 'elephant');
    this.skeleton = new Skeleton();
    this.skeleton.take('elephant');
    const { on, length } = this.stride;
    this.size = tread.far / length;
    // The moment it was drawn: the first fore foot has just come down.
    this.start = on[follows[0]] + 0.004;
    this.first = this.stride.trunk(this.start);
    this.legs = follows.map((leg, i) => ({
      leg,
      ...legOf(this.skeleton.rig, i),
      x: this.stride.foot(leg, this.start).x,
    }));
    this.course = stepOf(gaits, seed);
    // The body on its legs, and the trunk and the tail on the body.
    this.rock = new Swing(6.5, 0.42);
    this.trunk = [new Swing(5.2, 0.3), new Swing(4.1, 0.28)];
    this.tail = [new Swing(6, 0.22), new Swing(4.6, 0.2)];
    this.reset();
  }
  reset() {
    this.way = this.speed = this.time = this.ease = 0;
    this.on = false;
    for (const s of [this.rock, ...this.trunk, ...this.tail]) s.reset();
    this.tilt = null;
  }
  begin() {
    this.reset();
    this.on = true;
  }
  // walking: on its way, or else it stays where it is and (undo) lets its legs
  // go back to how they were drawn.
  step(dt, { walking, undo }) {
    if (!this.on || !(dt > 0)) return;
    this.time += dt;
    const left = walking ? tread.far - this.way : 0,
      was = this.speed;
    // Before the first step it lets itself back onto its hind legs.
    const go = this.time > 0.2 ? tread.speed : 0,
      want = Math.min(go, Math.sqrt(2 * tread.stop * Math.max(0, left)) + (left > 0.001 ? 0.015 : 0));
    this.speed = want < was ? Math.max(want, was - 1.2 * dt) : Math.min(want, was + tread.start * dt);
    this.way += Math.max(0, Math.min(left, this.speed * dt));
    if (left <= 0) this.speed = 0;
    const gather = this.time < 0.3 ? 0.5 : 0,
      pull = Math.max(-1, Math.min(1, (this.speed - was) / dt)) + gather;
    this.rock.step(dt, -2 * pull);
    // What the trunk and the tail feel: the body that starts, stops and heaves.
    const { rise, nod } = this.body(),
      tilt = 3 * rise + nod,
      jerk = this.tilt ? clamp((tilt - this.tilt.at) / dt, -3, 3) : 0;
    this.tilt = { at: tilt };
    // The trunk is held up: it stays behind as the body sets out and swings on, away
    // from the head, as the body stops.
    this.trunk[0].step(dt, 3 * pull - 6 * jerk);
    this.trunk[1].step(dt, 14 * this.trunk[0].at - 3 * jerk);
    this.tail[0].step(dt, 5 * pull + 7 * jerk);
    this.tail[1].step(dt, 16 * this.tail[0].at);
    if (undo) this.ease = Math.min(1, this.ease + dt / 0.9);
  }
  // How much of the weight a leg of the rig has: most in the middle of its stance.
  load(i, phase) {
    const { on, duty } = this.stride,
      u = phase - on[follows[i]],
      into = (u - Math.floor(u)) / duty[follows[i]];
    return into < 1 ? Math.sin(Math.PI * into) : 0;
  }
  // How the walk carries the body, from how it was drawn: the fore and the hind
  // quarters up or down, and the nod.
  body(way = this.way) {
    const { stride, start, first } = this,
      phase = start + way / tread.far,
      now = stride.trunk(phase),
      // toward the near leg of a pair, away from the far one
      rolls = (near, far) =>
        tread.roll *
        (this.load(far, phase) - this.load(near, phase) - this.load(far, start) + this.load(near, start)),
      fore = tread.heave * this.size * (now.front - first.front) + rolls(0, 1),
      hind = tread.heave * this.size * (now.rear - first.rear) + rolls(3, 2);
    const nod = now.head ? tread.nod * (now.head[1] - first.head[1]) : 0;
    return { fore, hind, rise: (fore + hind) / 2, nod };
  }
  // The bones of the drawing now, {turn, move} of a Skeleton, gone `way` onward.
  pose(way = this.way) {
    const { stride, skeleton, start, size } = this,
      { turn, move, rig } = skeleton,
      gone = clamp(way / tread.far),
      phase = start + gone,
      back = 1 - smooth(0, 1, this.ease),
      { fore, hind, nod } = this.body(way),
      rock = back * this.rock.at,
      // A foot that is in the air at the moment of the drawing was drawn standing.
      free = smooth(0, 0.05, gone) * smooth(0, 0.05, 1 - gone);
    turn.fill(0);
    // It sinks on the quarter that takes the weight, and leans into its going.
    const dy = (back * (fore + hind)) / 2 - 0.35 * Math.abs(rock);
    turn[0] = (-back * (hind - fore)) / 2 / 0.45 - 0.5 * rock;
    turn[1] = (back * (fore - hind)) / 2 / 0.5 - 0.5 * rock;
    // The head nods as recorded and keeps level when the shoulders pitch.
    turn[2] = back * nod - 0.6 * turn[1] - 0.5 * rock;
    // It takes its trunk up as it comes on, clear of the rim; the trunk and the
    // tail swing after what they hang on.
    const up = back * smooth(0, tread.far, way);
    turn[3] = 0.52 * up + 0.4 * back * this.trunk[0].at;
    turn[12] = 0.2 * up + 0.8 * back * this.trunk[0].at;
    turn[13] = -0.02 * up + back * this.trunk[1].at;
    // It never closes on the forehead.
    const curl = turn[3] + turn[12] + turn[13],
      [from, to] = tread.curl;
    if (curl > from) {
      const less = (from + (to - from) * Math.tanh((curl - from) / (to - from))) / curl;
      for (const i of [3, 12, 13]) turn[i] *= less;
    }
    turn[14] = back * this.tail[0].at;
    turn[15] = 1.2 * back * this.tail[1].at;
    skeleton.join();
    rig.bones.forEach((_, i) => {
      move[4 * i] += way + rock;
      move[4 * i + 1] += dy;
    });
    this.feet = this.legs.map((l, i) => {
      const at = stride.foot(l.leg, phase),
        dx = back * size * (at.x - l.x),
        // The step keeps its recorded course; how high it gets is set.
        { lift, fold: folds } = this.course[l.leg % 2],
        lifted = back * free * pillar.lift[i >> 1] * along(lift, at.swing),
        foot = [l.foot[0] + dx, l.foot[1] + lifted],
        root = [l.root[0] + pillar.root * dx + 0.8 * rock, l.root[1] + dy + 0.5 * lifted],
        knee = [l.knee[0] + pillar.knee * dx + 0.45 * rock, l.knee[1] + 0.5 * dy + 0.8 * lifted],
        // In the air the lower leg folds back as the recorded one does, less far.
        fold = back * free * pillar.fold * along(folds, at.swing),
        on = ([x, y]) => [x + way, y],
        top = setPillar(move, i, l, on(root), on(knee), on(foot), fold);
      return {
        x: foot[0] + way,
        y: foot[1],
        down: at.down || free <= 0,
        fold,
        // how much longer than drawn the upper bone is
        long:
          Math.hypot(top[0] - way - root[0], top[1] - root[1]) /
          Math.hypot(l.knee[0] - l.root[0], l.knee[1] - l.root[1]),
      };
    });
    return skeleton;
  }
}

// What the water needs while the elephant walks: the sheet as it was before the
// animal was dropped on it (baked a strip a frame while the animal is drawn),
// and the animal itself, its ink bent on its bones into a layer of its own.
export class TrayWalk {
  // ink: the water's way to the sheet, {glsl: its trace(), uniforms}.
  constructor(gaits, seed, marbler, strips, ink) {
    this.walk = new Tread(gaits, seed);
    this.marbler = marbler;
    this.strips = strips;
    const target = () => new T.WebGLRenderTarget(16, 9, { depthBuffer: false, stencilBuffer: false });
    this.bare = target();
    this.layer = target();
    // Where the animal crosses itself, the near legs are on top.
    this.layer.depthBuffer = true;
    this.strip = 0;
    this.version = -1;
    this.black = new T.Color(0, 0, 0);
    this.kept = new T.Color();
    const { rest, move } = this.walk.skeleton,
      reach = new T.Vector2(pond.x * spare, pond.y * spare);
    this.moves = new Float32Array(move.length);
    this.hand = uniform(1);
    this.uniforms = {
      walked: uniform(0),
      bare: uniform(this.bare.texture),
      figure: uniform(this.layer.texture),
    };
    const material = new T.ShaderMaterial({
      uniforms: {
        ...ink.uniforms,
        bones: uniform(rest),
        moves: uniform(this.moves),
        hand: this.hand,
        reach: uniform(reach),
      },
      vertexShader: /* glsl */ `
        uniform float hand;
        uniform vec2 reach;
        varying vec2 from;
        mat2 turn(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
        ${skinGLSL}
        // -1 for the near legs (first and last of the rig), 1 for the far.
        float side(vec2 p){
          float sum=0.,all=0.;
          for(int i=0;i<${most};i++){
            vec4 b=bones[i];
            if(moves[i].w<=0.)continue;
            vec2 d=b.zw-b.xy,r=p-b.xy;
            float far=max(0.,length(r-d*clamp(dot(r,d)/dot(d,d),0.,1.))-moves[i].w),w=1./(.0015+far*far);
            w*=w;
            if(i>=4&&i<12)sum+=(i<6||i>9?-w:w);
            all+=w;
          }
          return sum/all;
        }
        void main(){
          from=position.xy*reach;
          vec2 p=vec2(hand*from.x,from.y),q=skin(p);
          gl_Position=vec4(vec2(hand*q.x,q.y)/reach,.5*side(p),1.);
        }
      `,
      fragmentShader: /* glsl */ `
        ${ink.glsl}
        varying vec2 from;
        void main(){
          vec4 c=trace(from);
          if(c.a<.02)discard;
          gl_FragColor=vec4(sqrt(c.rgb)*c.a,c.a);
        }
      `,
      blending: T.NoBlending,
      side: T.DoubleSide,
    });
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2, 192, 108), material);
    this.mesh.frustumCulled = false;
    this.camera = new T.Camera();
  }
  // calm: nothing walks. Call once a step.
  step(dt, calm) {
    const { marbler: m, walk } = this,
      { stage } = m;
    const whole = m.name === 'elephant' && !m.grand && !calm;
    if (whole && stage === 'alive' && !walk.on && this.strip === this.strips) walk.begin();
    // Under the paper the tray is made new; rings that are left take its place.
    if (walk.on && (m.lifted || calm || stage === 'shift' || stage === 'draw' || stage === 'pour')) walk.reset();
    // Its legs go back to how they were drawn when little is left of them.
    const last = stage === 'unmix' && m.ops.length - m.ops.indexOf(m.wells[0]) - m.wells.length < 12;
    walk.step(dt, { walking: !last, undo: last });
    m.gone = walk.on ? m.hand * walk.way : 0;
  }
  // Before a picture: bake what is due, and paint the walking animal.
  prepare(renderer, sheet) {
    const { marbler: m, bare, layer, walk } = this,
      { width, height } = sheet.copies[0];
    if (bare.width !== width || this.version !== m.version) {
      if (bare.width !== width) {
        bare.setSize(width, height);
        layer.setSize(width, height);
      }
      this.version = m.version;
      this.strip = 0;
    }
    const first = m.wells.length ? m.ops.indexOf(m.wells[0]) : -1;
    const due = m.name === 'elephant' && !m.grand && first >= 0 && (m.stage === 'draw' || m.stage === 'alive');
    if (due && this.strip < this.strips) sheet.bake(renderer, first, this.strip++, bare);
    this.uniforms.walked.value = walk.on ? 1 : 0;
    if (!walk.on) return;
    this.hand.value = m.hand;
    this.moves.set(walk.pose().move);
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.kept);
    renderer.setClearColor(this.black, 0);
    renderer.setRenderTarget(layer);
    renderer.clear(true, true, false);
    renderer.render(this.mesh, this.camera);
    renderer.setClearColor(this.kept, alpha);
  }
  dispose() {
    this.bare.dispose();
    this.layer.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
