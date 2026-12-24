import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { gradual } from '../../gradual.js';
import { clamp, mix, random, smooth } from '../../random.js';
import { noCull, uniform } from '../../world.js';
import { registry } from '../freighter-words.js';
import { backdrop, batch, scatter, stageGLSL, studio } from '../stage.js';
import { omens } from '../dream.js';
import { bells, hull, lamps } from './freighter-hull.js';
import { dreams } from './freighter-nebula.js';
import {
  calmGLSL,
  heaven,
  hullCode,
  hullGLSL,
  hullVertex,
  landGLSL,
  lightGLSL,
  march,
  marchVertex,
  settle,
} from './freighter-glsl.js';
import { stage } from './freighter-voyage.js';
import { strikes } from './freighter-strikes.js';

// A worn cargo ship on a long haul: past a giant against the sun, through the stones of
// its ring, low over a moon of dust, and into a nebula that begins to look back.
const { cos, expm1, PI, sin } = Math;
const steps = 44,
  share = 0.42; // of the width of the picture, for the gas

const skies = [
  // the giant and its dust, shade and air, the accent; the fire
  { dyes: [0xd97a44, 0x2f5f9a, 0xff4a1c], fire: [0.42, 0.66, 1] },
  { dyes: [0xc05a34, 0x3b2f7a, 0xff2f4a], fire: [0.5, 0.86, 1] },
  { dyes: [0xc9a25a, 0x1f6a64, 0xff7a1c], fire: [1, 0.52, 0.24] },
  { dyes: [0x9fa8b8, 0x35408c, 0xc02bff], fire: [0.55, 0.5, 1] },
];

export const freighter = gradual(function* (models, seed) {
  const w = studio(models, seed, 'freighter', { bloom: 0.12, exposure: 1.32 });
  const { rng } = w;
  const u = w.uniforms;
  const look = skies[Math.floor(4 * (0.31 + rng())) % 4];
  w.palette(look.dyes);
  w.camera.near = 0.35;
  w.camera.far = 900;
  // Every other visit may see the fleet. The rest see one ghost, unless they stay for a second round.
  const omen = omens(w, {
    rest: 50,
    first: (0.618034 * seed) % 1 < 0.5 ? 20 : 50,
    rise: 5,
    hold: 14,
    fall: 6,
    ready: () => now.gas > 0.5 && now.t < 34,
  });
  const now = stage(0);
  yield;

  // Where things are. The plane of the ring passes through the origin at height zero.
  const tilt = (rng() < 0.5 ? -1 : 1) * (0.1 + 0.12 * rng()),
    side = 0.14 + 0.16 * (rng() - 0.5);
  const axis = new T.Vector3(sin(tilt), cos(tilt), 0.17 + 0.05 * rng()).normalize();
  const globe = new T.Vector3(sin(side), 0, -cos(side));
  globe.y = -(globe.x * axis.x + globe.z * axis.z) / axis.y;
  const radius = 292 + 22 * rng();
  globe.normalize().multiplyScalar(640);
  const toSun = side - 0.57 - 0.05 * rng();
  const sun = new T.Vector3(sin(toSun), 0.105 + 0.02 * rng(), -cos(toSun)).normalize();

  const shape = yield* hull(seed & 1023);
  yield;
  const net = dreams(w);
  yield* net.ready();
  yield;
  // The ship from the side, once: how much of it is in a place, and how the light falls on it.
  // Its small copies are the same ship out of focus.
  const likeness = new T.WebGLRenderTarget(1024, 512, {
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
    stencilBuffer: false,
  });
  const shades = new T.WebGLRenderTarget(1024, 1024, {
    type: T.FloatType,
    format: T.RedFormat,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    stencilBuffer: false,
  });
  const fogs = [0, 1].map(
    () =>
      new T.WebGLRenderTarget(8, 8, {
        count: 3,
        type: T.HalfFloatType,
        depthBuffer: false,
        stencilBuffer: false,
      }),
  );
  const [raw, fog] = fogs;
  const quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
  Object.assign(u, {
    globe: uniform(new T.Vector4(globe.x, globe.y, globe.z, radius)),
    globeStorm: uniform(new T.Vector2(-0.35 - 0.3 * rng(), -0.24 + 0.1 * rng())),
    axis: uniform(axis),
    sun: uniform(sun),
    sunLight: uniform(new T.Vector3(1, 0.86, 0.7)),
    giantWay: uniform(globe.clone().normalize()),
    giantLight: uniform(new T.Vector3()),
    floorLight: uniform(new T.Vector3()),
    burn: uniform(new T.Vector4(0.3, 0.3, 0, 0)),
    fire: uniform(new T.Vector3(...look.fire)),
    ship: uniform(new T.Matrix4()),
    course: uniform(new T.Vector4(0, 0, 400, 30)),
    trip: uniform(new T.Vector4(rng(), 0, 40 * rng(), 0)),
    behind: uniform(fog.textures[1]),
    before: uniform(fog.textures[0]),
    yonder: uniform(fog.textures[2]),
    frame: uniform(new T.Vector2(8, 8)),
    shades: uniform(shades.texture),
    shadeHome: uniform(new T.Matrix4()),
    lampOn: uniform(new Float32Array(lamps.length)),
    ghost: uniform(likeness.texture),
    ghostHome: uniform(new T.Matrix4()),
    unravel: uniform(0),
    thought: uniform(new T.Vector4(0, 0, 0, -99)),
    thoughtLook: uniform(new T.Vector4(0, 9, 5, 45)),
    thoughtLit: uniform(0),
    whirl: uniform(0),
    fleet: uniform(0),
    early: uniform(1),
  });

  backdrop(w, 'uniform vec2 globeStorm;' + heaven);
  const body = batch(w, shape, 1, hullVertex, {
    code: hullCode,
    fragmentCode: 'uniform float thoughtLit;' + hullGLSL,
    fragment: 'gl_FragColor=vec4(hullAt(),1.);',
    material: { side: T.FrontSide },
    order: 1,
  });
  yield* stones(w);
  // Where a place of the ship will stand on the screen at a voyage second still to come.
  const later = {},
    spare = w.camera.clone(),
    mark = new T.Vector3(),
    lean = new T.Euler(),
    held = new T.Matrix4();
  const seenAt = (voyage, place, out) => {
    const then = stage(voyage, later),
      a = (then.turn * PI) / 180,
      e = (then.high * PI) / 180,
      half = then.far * Math.tan((then.lens * PI) / 360);
    held.makeRotationFromEuler(lean.set((then.roll * PI) / 180, 0, (then.nose * PI) / 180));
    spare.position.set(cos(e) * cos(a), sin(e), cos(e) * sin(a)).multiplyScalar(then.far);
    mark.set(then.along, 0, 0).applyMatrix4(held);
    spare.position.add(mark);
    spare.position.y = Math.max(spare.position.y, 2.8 - then.moon);
    // To the right of the picture, and up it.
    const rx = sin(a),
      rz = -cos(a);
    out.set(cos(a) * sin(e), -cos(e), sin(a) * sin(e));
    mark.addScaledVector(out, then.up * half);
    mark.x -= rx * then.left * half * 1.78;
    mark.z -= rz * then.left * half * 1.78;
    spare.fov = then.lens;
    spare.aspect = w.camera.aspect;
    spare.updateProjectionMatrix();
    spare.lookAt(mark);
    spare.updateMatrixWorld();
    return out.copy(place).applyMatrix4(held).project(spare);
  };
  const blows = yield* strikes(w, models, seed, shape, yield* rock(random(seed ^ 0x570e), 5), seenAt);
  ground(w);
  flames(w);
  sparks(w);
  veil(w);
  yield;

  // Pictures of its own: the shadow of the ship, and the gas.
  const under = new T.Scene(),
    lampside = new T.OrthographicCamera(-6.6, 6.6, 6.6, -6.6, 1, 21);
  under.background = new T.Color(1, 1, 1); // nothing in the way
  lampside.position.copy(sun).multiplyScalar(11);
  lampside.up.set(0, 1, 0);
  lampside.lookAt(0, 0, 0);
  lampside.updateMatrixWorld();
  lampside.updateProjectionMatrix();
  u.shadeHome.value.multiplyMatrices(lampside.projectionMatrix, lampside.matrixWorldInverse);
  under.add(
    noCull(
      body.geometry,
      new T.ShaderMaterial({
        uniforms: { ship: u.ship, rig: (u.rig = uniform(0)) },
        vertexShader:
          'uniform mat4 ship;uniform float rig;attribute vec3 trait;void main(){vec3 q=position;if(trait.x>9.5)q.x+=rig;gl_Position=projectionMatrix*viewMatrix*ship*vec4(q,1.);}',
        fragmentShader: 'void main(){gl_FragColor=vec4(gl_FragCoord.z);}',
        side: T.DoubleSide,
      }),
    ),
  );
  const aside = new T.Scene(),
    abeam = new T.OrthographicCamera(-8, 8, 4, -4, 1, 21);
  abeam.position.set(-0.5, 0.2, 11);
  abeam.updateMatrixWorld();
  aside.background = new T.Color(0, 0, 0);
  aside.add(
    noCull(
      body.geometry,
      new T.ShaderMaterial({
        vertexShader:
          'attribute vec3 trait;varying vec3 n;varying float glow;void main(){n=normal;glow=trait.x>4.5&&trait.x<6.5?1.:0.;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec3 n;varying float glow;void main(){gl_FragColor=vec4(1.,.08+.92*max(0.,dot(normalize(n),vec3(.36,.8,.48))),glow,1.);}',
        side: T.DoubleSide,
      }),
    ),
  );
  let taken = false;
  const air = new T.Scene();
  air.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: u,
        vertexShader: marchVertex,
        fragmentShader: march(stageGLSL, steps),
        glslVersion: T.GLSL3,
        depthTest: false,
        depthWrite: false,
      }),
    ),
  );
  const still = new T.Scene();
  still.add(
    noCull(
      new T.PlaneGeometry(2, 2),
      new T.ShaderMaterial({
        uniforms: {
          before: uniform(raw.textures[0]),
          behind: uniform(raw.textures[1]),
          yonder: uniform(raw.textures[2]),
        },
        vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: settle,
        glslVersion: T.GLSL3,
        depthTest: false,
        depthWrite: false,
      }),
    ),
  );
  w.offstage = [under, aside, air, still, net.scene];
  w.prepass = (renderer, width, height) => {
    const saved = renderer.getRenderTarget(),
      { autoClear } = renderer;
    const wide = Math.ceil(width * share),
      tall = Math.ceil(height * share);
    if (fog.width !== wide || fog.height !== tall) for (const f of fogs) f.setSize(wide, tall);
    u.frame.value.set(width, height);
    try {
      renderer.autoClear = true;
      net.bake(renderer);
      renderer.setRenderTarget(shades);
      renderer.render(under, lampside);
      if (!taken) {
        renderer.setRenderTarget(likeness);
        renderer.render(aside, abeam);
        taken = true;
      }
      renderer.setRenderTarget(raw);
      renderer.render(air, w.camera);
      renderer.setRenderTarget(fog);
      renderer.render(still, w.camera);
    } finally {
      renderer.autoClear = autoClear;
      renderer.setRenderTarget(saved);
    }
  };
  w.dispose = () => {
    net.dispose();
    blows.dispose();
    shades.dispose();
    for (const f of fogs) f.dispose();
    likeness.dispose();
  };

  // The clock of the voyage, and what the music does to the ship.
  let time = 0,
    last = 0,
    push = 0,
    drawn = 0,
    struck = 0,
    since = 5,
    pace;
  const wave = { age: 9, power: 0, at: new T.Vector3(), late: 0 };
  const think = (power) => {
    wave.age = 0;
    wave.power = power;
    const a = 2 * PI * rng();
    wave.at.set(34 * cos(a), 22 * (rng() - 0.4), 34 * sin(a));
  };
  const lit = new Float32Array(lamps.length);
  w.simulations.push((dt) => {
    last = time;
    const f = w.foresight,
      drive = Math.min(1, w.meter.drive ?? 0);
    time += dt * (quiet ? 0.6 : 0.9 + 0.22 * drive) * (pace?.() ?? 1);
    stage(time, now);
    // While the song holds its breath the engines idle down. Then they open up, slowly
    // enough that the light swells instead of flashing.
    const want = now.thrust * (1 - 0.75 * f.signal[0]) + 0.9 * f.signal[1] + 0.35 * f.signal[3];
    push += (want - push) * -expm1(-dt * (want > push ? 3.6 : 1.1));
    drawn += (push - drawn) * -expm1(-dt * 5);
    since += dt;
    wave.age += dt;
    if (f.struck !== struck) {
      struck = f.struck;
      think(1.1 + 0.7 * Math.min(1.5, f.blow));
      since = 0;
    } else if (since > 8.5) {
      think(0.55 + 0.4 * drive);
      since = 0;
    }
    lit.forEach((v, i) => {
      const [, , blink] = lamps[i];
      const beat = blink
        ? smooth(0.55, 0.85, sin(2 * PI * (time / (blink === 1 ? 2.4 : 3.1) + 0.37 * i)) * 0.5 + 0.5)
        : 1;
      const goal = beat * (0.75 + 0.6 * w.meter.lightBands[(3 * i) % 12]);
      lit[i] = v + (goal - v) * -expm1(-dt * 6);
    });
    u.trip.value.x += (dt * (1.1 + 2.2 * drawn)) / 38;
    u.trip.value.y += dt * (3.2 + 2 * drawn);
    u.trip.value.z += dt * (5.2 + 5 * drawn) * smooth(260, 60, now.moon);
    const lively = 0.09 + 0.05 * drive + 0.12 * Math.exp(-0.5 * wave.age) * wave.power + 0.1 * omen.value.x;
    net.step(dt, now.gas > 0.05 ? lively : 0.02);
  });

  const at = {},
    eye = new T.Vector3(),
    right = new T.Vector3(),
    up = new T.Vector3(),
    aim = new T.Vector3(),
    tint = new T.Color(),
    turn = new T.Quaternion(),
    angles = new T.Euler(),
    one = new T.Vector3(1, 1, 1),
    spot = new T.Vector3();
  const ghostAt = new T.Matrix4(),
    course = new T.Matrix4();
  w.simulations.push((dt, air, t) => blows.step(t + dt, time, w.foresight.calm));
  pace = registry(w, () => time);

  w.updates.push((t, fraction) => {
    const v = w.movement.pose;
    stage(last + (time - last) * fraction, at);
    const { gas } = at;
    // The ship rides a little on nothing.
    angles.set(
      (at.roll * PI) / 180 + 0.02 * sin(0.31 * t),
      0.03 * sin(0.17 * t),
      (at.nose * PI) / 180 + 0.012 * sin(0.43 * t),
    );
    // The camera holds its course: a blow moves the ship in the picture, not the picture.
    course.makeRotationFromEuler(angles);
    blows.shake(t, spot, angles);
    u.ship.value.compose(spot, turn.setFromEuler(angles), one);
    u.course.value.set(gas, at.stones, at.moon, at.ring);
    u.trip.value.w = Math.max(at.ghost, 0) * smooth(0.5, 0.9, gas);
    u.unravel.value = at.unravel;
    const hurt = blows.falter(t),
      fired = drawn * (1 - 0.7 * hurt);
    u.burn.value.set(fired, fired * fired * 0.6 + fired * 0.5, 0.5 * fired, t);
    lit.forEach((x, i) => (u.lampOn.value[i] = x * (1 - hurt * (0.55 + 0.4 * sin(19 * t + 2.3 * i)))));
    u.early.value = Math.max(smooth(14, 7, at.t), 0.65 * smooth(58, 67, at.t), smooth(80, 88, at.t));
    u.whirl.value = 3.4 * omen.value.x;
    u.fleet.value = omen.value.x;
    const day = (1 - 0.93 * smooth(0.15, 0.85, gas)) * (1 - 0.25 * smooth(40, 8, at.moon));
    u.sunLight.value.set(
      day,
      day * mix(0.86, 0.66, smooth(60, 8, at.moon)),
      day * mix(0.7, 0.4, smooth(60, 8, at.moon)),
    );
    tint.copy(u.dye.value[0]).lerp(u.dye.value[1], 0.45);
    u.giantLight.value.set(tint.r, tint.g, tint.b).multiplyScalar(0.8 * (1 - 0.8 * gas));

    // The ring from above is a floor of light, and so is the ground.
    const floor = (0.5 * smooth(-6, 8, at.ring) + 0.6 * smooth(40, 6, at.moon)) * day;
    tint.copy(u.dye.value[0]).lerp(u.dye.value[2], 0.15);
    u.floorLight.value.set(tint.r, tint.g, tint.b).multiplyScalar(floor);

    const reach = 46 * wave.age - 8;
    u.thought.value.set(wave.at.x, wave.at.y, wave.at.z, reach);
    u.thoughtLook.value.x =
      2.4 * wave.power * smooth(0, 0.4, wave.age) * Math.exp(-0.9 * Math.max(0, wave.age - 0.4));
    u.thoughtLit.value =
      1.1 * wave.power * smooth(0.3, 1, wave.age) * Math.exp(-1.6 * Math.max(0, wave.age - 1));

    // The other ship, made of gas: larger, far behind, bound the other way. It turns with
    // us, though never quite as fast.
    const g = ((0.72 * at.turn - 20) * PI) / 180;
    spot.set(-50 * cos(g), 14, -50 * sin(g));
    angles.set(0.08, Math.atan2(cos(g), sin(g)) + 0.24 + 0.05 * sin(0.1 * t), 0.06);
    ghostAt.compose(spot, turn.setFromEuler(angles), one.setScalar(5));
    one.setScalar(1);
    u.ghostHome.value.copy(ghostAt).invert();

    const a = (at.turn * PI) / 180 + 0.02 * v[4],
      e = (at.high * PI) / 180 + 0.02 * v[5],
      far = at.far * (1 + 0.05 * v[6]);
    eye.set(cos(e) * cos(a), sin(e), cos(e) * sin(a)).multiplyScalar(far);
    aim.set(at.along, 0, 0).applyMatrix4(course);
    right.set(-sin(a), 0, cos(a)).negate();
    up.crossVectors(right, spot.copy(eye).normalize()).negate();
    eye.add(aim);
    // Never under the ground.
    eye.y = Math.max(eye.y, 2.8 - at.moon);
    const half = far * Math.tan((at.lens * PI) / 360);
    aim.addScaledVector(right, -at.left * half * 1.78).addScaledVector(up, -at.up * half);
    w.camera.up.set(0.05 * sin(0.07 * t), 1, 0).normalize();
    w.view(eye.toArray(), aim.toArray(), at.lens, 1.4);
    blows.show(t);
  });

  w.hero = () => ({ at: [0, 0, 0], radius: 3.2 });
  return w;
});

// The ring from within: stones and bergs of dirty ice, all on their way aft. Three large
// shapes with their pits and edges, and a coarse one for the gravel.
function* stones(w) {
  const { rng } = w;
  for (const [fine, count, first] of [
    [15, 22, 0],
    [15, 22, 1000],
    [15, 22, 2000],
    [3, 420, 3000],
  ]) {
    const large = first < 3000;
    batch(
      w,
      yield* rock(rng, fine),
      count,
      /* glsl */ `
      float own=id+${first}.;
      float k=hash21(vec2(own,3.1)),k2=hash21(vec2(own,7.7)),k3=hash21(vec2(own,1.3));
      float big=${large ? '.5+2.9*k3*k3*k3' : '.05+.3*pow(k3,3.)'};
      vec3 span=vec3(190.,9.+6.*k,120.);
      vec3 c=vec3(k,k2-.5,fract(k*77.7+k3))*span;
      c.x=mod(c.x-trip.y*(.86+.28*k2),span.x)-span.x*.5;
      c.z-=span.z*.62;
      // The whole stream lies far off, on the side where the ring is, until the ship
      // comes near it, and draws off again as she leaves: no stone swells or shrinks.
      c.y=c.y*(.3+big)-course.w-130.*pow(1.-course.y,9.)*(course.w<0.?-1.:1.);
      // The ring is a plane of its own and lies askew.
      c.y-=(c.x*axis.x+c.z*axis.z)/axis.y;
      // The big ones are turned aside, gently and from far off; see freighter-strikes
      // for the small ones that are not.
      float near=length(c.yz),want=(2.7+1.6*big)*smoothstep(30.,5.,abs(c.x));
      float wide_=sqrt(sqrt(near*near*near*near+want*want*want*want));
      c.yz*=wide_/max(.1,near);
      // One that would run into the lens goes by it. Only those next to it give way:
      // the rest of the field takes no notice of where we look from.
      vec3 off=c-cameraPosition;
      float clear_=length(off),room=1.+1.8*big;
      c=cameraPosition+off*sqrt(sqrt(clear_*clear_*clear_*clear_+room*room*room*room))/max(.1,clear_);
      vec3 q=position;
      float a=(.05+.16*(1.-min(1.,big)))*(k-.5)*4.*swift+tau*k2;
      mat2 r1=turn(a),r2=turn(a*.7+k3*6.);
      q.xy=r1*q.xy;q.yz=r2*q.yz;
      nn=normal;nn.xy=r1*nn.xy;nn.yz=r2*nn.yz;
      // They come out of the far distance as they get larger.
      float grown=big*smoothstep(span.x*.5,span.x*.36,abs(c.x));
      p=c+q*grown;
      skin=position*(1.+big*.4)+k*50.;
      paint=vec3(k,k2,big);
      if(course.y<=0.)p=vec3(0.,0.,9e3);
    `,
      {
        order: 2,
        code: 'uniform vec3 axis;varying vec3 skin,nn;' + lightGLSL,
        fragmentCode: 'varying vec3 skin,nn;' + lightGLSL,
        material: { side: T.FrontSide },
        fragment: /* glsl */ `
        vec3 n=normalize(nn),v=normalize(cameraPosition-at);
        float px=length(fwidth(skin));
        vec3 g=(vec3(noise(skin.yz*5.),noise(skin.zx*5.),noise(skin.xy*5.))-.5)*.5+(vec3(noise(skin.yz*13.),noise(skin.zx*13.),noise(skin.xy*13.))-.5)*.5;
        g+=(vec3(noise(skin.yz*37.),noise(skin.zx*37.),noise(skin.xy*37.))-.5)*.7*(1.-smoothstep(.008,.03,px));
        n=normalize(n+.75*g*(1.-smoothstep(.04,.16,px)));
        float pale=step(.7,paint.x);
        vec3 c=mix(vec3(.15,.135,.125),vec3(.25,.26,.28),pale)*(.75+.55*(g.x+g.y)+.35*noise(skin.xy*2.3));
        float front=dot(n,sun),edge=pow(1.-sat(dot(n,v)),4.);
        vec3 sum=c*sunLight*2.*smoothstep(0.,.7,front);
        // Ice lets the light in at the edges when the sun is behind it.
        // Only here and there, or a rock against the light looks like a bubble.
        sum+=mix(dye[0],vec3(1.,.8,.6),.5)*sunLight*edge*edge*pow(sat(dot(-v,sun)),6.)*(.02+.55*pale)*smoothstep(.45,.75,noise(skin.xy*3.7+skin.z));
        sum+=c*(giantLight*(.5+.5*dot(n,giantWay))+floorLight*.6*sq(.5-.5*n.y));
        float r2=dot(at,at);
        vec3 home=-at/sqrt(r2),aft=vec3(-7.,0.,0.)-at;
        sum+=c*vec3(1.,.72,.45)*sat(dot(n,home))*2.6/(3.+.32*r2);
        sum+=c*fire*burn.y*sat(dot(n,normalize(aft)))*7./(1.+.1*dot(aft,aft));
        gl_FragColor=vec4(sum,1.);`,
      },
    );
    yield;
  }
}

// A stone: a ball that was hit by many others.
function* rock(rng, fine) {
  const g = mergeVertices(
    new T.IcosahedronGeometry(1, fine).deleteAttribute('normal').deleteAttribute('uv'),
    1e-4,
  );
  const knocks = Array.from({ length: fine > 5 ? 34 : 9 }, (_, i) => {
    const way = new T.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    // First great slabs are split off, then come the pits.
    return i < 9 ? { way, flat: 0.62 + 0.26 * rng() } : { way, wide: 0.1 + 0.34 * rng() ** 2 };
  });
  const { position } = g.attributes,
    p = new T.Vector3(),
    n = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    n.fromBufferAttribute(position, i).normalize();
    let r = 1;
    for (const { way, flat, wide } of knocks) {
      const c = n.dot(way);
      if (flat) {
        if (c > 0.05) r = softest(r, flat / c, 0.07);
      } else {
        const d = Math.acos(clamp(c, -1, 1)) / wide;
        if (d < 1.6) r += wide * (d < 1 ? -0.34 * (1 - d * d) : 0.1 * (1 - (d - 1) / 0.6) ** 2 * (d - 1) * 4);
      }
    }
    r *=
      1 +
      0.05 * sin(5 * n.x + 3 * n.y) * cos(4 * n.z - 2 * n.y) +
      0.025 * sin(13 * n.y + 7 * n.z) * sin(11 * n.x);
    p.copy(n).multiplyScalar(r).multiply(squash);
    position.setXYZ(i, p.x, p.y, p.z);
    if (i % 400 === 399) yield;
  }
  g.computeVertexNormals();
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(position.count * 2), 2));
  return g;
}
const squash = new T.Vector3(1.05, 0.72, 0.86);
function softest(a, b, k) {
  const h = clamp(0.5 + (0.5 * (b - a)) / k);
  return b * (1 - h) + a * h - k * h * (1 - h);
}

// The dust moon, a disc of ground round the point below the ship, finer near the camera.
function ground(w) {
  const around = 220,
    rings = 230;
  const at = [],
    index = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i < around; i++) at.push(i / around, 0, j / rings);
  for (let j = 0; j < rings; j++)
    for (let i = 0; i < around; i++) {
      const a = j * around + i,
        b = j * around + ((i + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2));
  g.setIndex(index);
  batch(
    w,
    g,
    1,
    /* glsl */ `
    float a=position.x*tau,r=.01+461.*pow(position.z,2.7);
    vec2 q=cameraPosition.xz+r*vec2(cos(a),sin(a));
    float high=land(q+vec2(trip.z,0.),0.);
    // Long shadows: look towards the sun for anything that stands in the way.
    vec2 way=normalize(sun.xz);
    float slope=sun.y/length(sun.xz),lit=1.;
    for(int i=1;i<9;i++){
      float d=1.3*pow(1.55,float(i));
      lit=min(lit,1.-smoothstep(-.15,.3+.05*d,land(q+way*d+vec2(trip.z,0.),0.)-high-d*slope));
    }
    // From high up the shadows of small things are finer than the mesh.
    lit=mix(lit,.8,smoothstep(16.,70.,course.z));
    p=vec3(q.x,high-course.z-dot(q,q)/(2.*ROUND),q.y);
    paint=vec3(lit,high,r);
    if(course.z>380.)p=vec3(0.,0.,9e3);
  `,
    {
      order: 0,
      code: lightGLSL + landGLSL,
      fragmentCode: lightGLSL + landGLSL,
      fragment: /* glsl */ `
      vec2 q=at.xz+vec2(trip.z,0.);
      float far=length(at-cameraPosition);
      float e=.03+.0035*far,fine=1.-smoothstep(30.,110.,far);
      float h=land(q,fine),hx=land(q+vec2(e,0.),fine),hz=land(q+vec2(0.,e),fine);
      vec3 n=normalize(vec3(-(hx-h)/e+at.x/ROUND,1.,-(hz-h)/e+at.z/ROUND));
      float grit=noise(q*3.1)*.6+noise(q*11.)*.4*fine;
      n=normalize(n+.12*fine*vec3(noise(q*17.)-.5,0.,noise(q*17.+9.)-.5));
      vec3 v=normalize(cameraPosition-at);
      vec3 dust=mix(dye[0],vec3(.5,.45,.42),.78)*(.24+.3*grit*grit);
      vec3 low=sunLight*vec3(1.25,.8,.52);
      vec3 c=dust*low*3.4*sat(dot(n,sun)*1.25+.02)*paint.x;
      c+=dust*mix(giantLight,vec3(dot(giantLight,vec3(.33)))*vec3(.45,.75,1.1),.6)*sq(.5+.5*dot(n,giantWay))*2.;
      // The nebula lights what the sun does not reach.
      c+=dust*mix(dye[1],vec3(.3,.45,.8),.5)*.16*sq(.5+.5*n.y);
      // The fire of the engines on the ground, and the work lights.
      vec3 aft=vec3(-8.5,0.,0.)-at,here=-at;
      c+=dust*fire*burn.y*sat(dot(n,normalize(aft)))*46./(4.+.42*dot(aft,aft));
      c+=dust*vec3(1.,.72,.45)*sat(dot(n,normalize(here)))*2.4/(3.+.6*dot(here,here));
      // Dust in the air towards the horizon, brightest under the sun.
      float haze=1.-exp(-far*.004*smoothstep(130.,8.,course.z));
      vec3 dusk=mix(dye[0],vec3(1.,.55,.3),.5)*sunLight*(.05+.85*pow(sat(dot(-v,sun)),7.));
      c=mix(c,dusk+giantLight*.05,haze);
      gl_FragColor=vec4(c,1.);`,
    },
  );
}

// The fire. A thin cone of light with the shocks standing in it.
function flames(w) {
  const g = new T.CylinderGeometry(1, 1, 1, 20, 16, true);
  g.rotateZ(PI / 2);
  batch(
    w,
    g,
    bells.length * 2,
    /* glsl */ `
    int n=idx%${bells.length};
    ${bells.map(([[x, y, z], r, long], i) => `if(n==${i})bell_=vec4(${[x, y, z, r].map((k) => k.toFixed(3)).join(',')}),reach=${long.toFixed(2)};`).join('')}
    float core=float(idx/${bells.length});
    float s=.5-position.x;
    float push=burn.x*reach;
    float long_=(1.2+9.*push)*mix(1.,.5,core);
    float wide=bell_.w*mix(.86,.42,core)*(1.+.5*s*push-.8*s*s);
    vec3 q=vec3(bell_.x+.25-s*long_,bell_.y+position.y*wide,bell_.z+position.z*wide);
    q.yz+=.05*s*s*vec2(sin(17.*s-9.*clock),cos(13.*s-11.*clock));
    p=(ship*vec4(q,1.)).xyz;
    nn=mat3(ship)*normal;
    st=vec2(s,core);
    alpha=smoothstep(.02,.3,push);
    paint=vec3(push,bell_.w,0.);
  `,
    {
      order: 6,
      code: 'varying vec3 nn;vec4 bell_;float reach;' + lightGLSL,
      fragmentCode: 'varying vec3 nn;' + lightGLSL,
      material: {
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
      },
      fragment: /* glsl */ `
      float body=pow(abs(dot(normalize(nn),normalize(cameraPosition-at))),1.6);
      float s=st.x,shocks=.6+.5*pow(.5+.5*cos(s*(19.-8.*paint.x)-.6),3.)*(1.-s);
      float fade=pow(1.-s,2.6)*smoothstep(0.,.03,s);
      float tremble=.9+.2*noise(vec2(s*7.+13.*clock,3.));
      vec3 c=mix(fire,vec3(1.,.97,.93),.7*st.y*(1.-s))*body*body*fade*shocks*tremble;
      gl_FragColor=vec4(c*mix(.5,1.7,st.y),alpha);`,
    },
  );
}

// Ice dust in the ring, motes in the gas: what tells how fast it all goes.
function sparks(w) {
  scatter(
    w,
    2600,
    /* glsl */ `
    float k=hash21(vec2(id,5.3)),k2=hash21(vec2(id,2.9)),k3=fract(k*913.7);
    vec3 span=vec3(80.,26.,60.);
    p=vec3(mod(k*span.x-trip.y*(.8+.5*k2)*1.2,span.x)-.5*span.x,(k2-.5)*span.y,(k3-.5)*span.z);
    float ring=course.y*exp(-abs(p.y)*.2);
    p.y-=course.w*step(.001,course.y);
    float glint=pow(.5+.5*sin(k*400.+swift*(1.+2.*k3)),6.);
    vec3 d=normalize(p-cameraPosition);
    float ahead=pow(sat(dot(d,sun)),4.);
    size=.012+.03*k3*k3;
    float far=length(p-cameraPosition);
    alpha=(ring*(.25+1.6*ahead)*(.4+glint)+course.x*.28*(.3+.7*glint))*smoothstep(2.,8.,far)*smoothstep(75.,40.,far);
    alpha*=smoothstep(.5,.4,abs(p.x)/span.x);
    alpha*=smoothstep(1.6,3.2,length(p.yz)+step(6.,abs(p.x))*9.);
    paint=mix(vec3(1.,.9,.78),mix(dye[0],dye[1],k),.35)*(sunLight+course.x*.6);
    if(alpha<.004)size=0.;
  `,
    { points: true, order: 5, code: lightGLSL },
  );
}

// The gas between the camera and the ship, laid over everything.
function veil(w) {
  const g = new T.PlaneGeometry(2, 2);
  const mesh = noCull(
    g,
    new T.ShaderMaterial({
      uniforms: w.uniforms,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: /* glsl */ `
        uniform sampler2D before;
        uniform vec2 frame;
        ${calmGLSL}
        void main(){gl_FragColor=calm(before);}`,
      transparent: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.SrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
      depthTest: false,
      depthWrite: false,
    }),
    8,
  );
  w.scene.add(mesh);
}
