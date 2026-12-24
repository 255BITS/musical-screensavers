import * as T from 'three';
import { Parts, RIGHT, PI, gold, velvet, lit, knit, vec } from '../craft.js';
import { color, uniform, noCull, shader, billboards } from '../world.js';
import { clamp, mix, smooth } from '../random.js';
import { BeatShape, wingbeats } from '../radio/fliers.js';
import { particleInputs } from './atmosphere.js';

const { sin } = Math;
const sides = [-1, 1],
  fur = velvet(0xb76b37),
  chest = velvet(0xf5bc76),
  cinnamon = velvet(0x874028),
  coal = 0x21121e;

// Guard hairs are rooted to each ellipsoid. Pelt controls growth direction,
// taper, length and tint. Only the tips move in the breeze.
function coat(w, parent, radii, tone, amount, shift) {
  const hairs = billboards(amount, {});
  const m = shader(
    { ...w.uniforms, radii: uniform(vec(...radii)), tint: uniform(color(tone)), population: uniform(amount) },
    /* glsl */ `
      ${particleInputs}
      uniform int peltRow;
      uniform float population;
      uniform vec3 tint,radii,keyDir,skyLight,keyLight,bounce;
      varying vec3 ink;
      varying vec2 st;
      void main(){
        int id=gl_InstanceID;
        ivec2 cell=fieldCell(peltRow,id&2047);
        vec4 g=texelFetch(neuralA,cell,0),k=texelFetch(neuralB,cell,0);
        float u=(float(id)+.5)/population;
        float a=float(id)*2.399963+.007*k.y;
        float y=u*2.-1.;
        float r=sqrt(max(0.,1.-y*y));
        vec3 n=vec3(r*cos(a),y,r*sin(a));
        vec3 root=n*radii;
        vec3 normal=normalize(n/radii);
        vec3 N=normalize(mat3(modelMatrix)*normal);
        vec3 tangent=normalize(vec3(-n.z,.001,n.x));
        float h=.5+.5*position.y;
        float len=.074+.026*g.x+.018*g.w;
        vec3 flow=vec3(.135*windShift,-.91,-.167)+tangent*(.376*g.y+.135*sin(tempo*3.+n.x*7.));
        float lifting=.15*lift+.083*sound.z;
        vec3 p=root+normal*(len*h*(.77+lifting)-.004)+flow*(h*h*len);
        p+=tangent*position.x*(1.-.941*h)*(.0098+.003*k.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        float d=max(0.,dot(N,normalize(keyDir)));
        vec3 light=mix(bounce,skyLight,.5+.5*N.y)+keyLight*(.16+.84*d);
        // Dark at the root and pale at the tip, in clumps.
        float clump=sin(n.x*17.+3.*g.x)*sin(n.y*21.+2.*k.y);
        ink=tint*light*(.42+.3*g.z+.26*k.x+.18*clump+1.05*h*h);
        ink+=keyLight*max(0.,.6*N.y-.8*N.x)*h*h*(.15+.05*k.w);
        st=position.xy;
      }
    `,
    /* glsl */ `
      varying vec3 ink;
      varying vec2 st;
      void main(){
        gl_FragColor=vec4(ink,.81-.286*st.y*st.y);
      }
    `,
    { side: T.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false },
  );
  const mesh = noCull(hairs, m, 1);
  mesh.position.set(...shift);
  parent.add(mesh);
}

export function animal(w, cue, scale) {
  const body = new T.Group(),
    head = new T.Group();
  const root = new T.Group();
  root.scale.setScalar(scale);
  w.scene.add(root);
  root.add(body);
  body.add(head);
  const b = new Parts(w, w.seed ^ 771),
    eyes = [],
    ears = [],
    brows = [],
    paws = [];
  b.ball(fur, 0, 0.551, -0.068, 0.659, 0.857, 0.523, null, 36);
  b.ball(chest, 0, 0.584, 0.238, 0.493, 0.701, 0.323, null, 26);
  b.ball(cinnamon, 0, 0.177, -0.641, 0.316, 0.396, 0.567, [0.547], 23);
  b.bake(body);
  coat(w, body, [0.493, 0.701, 0.323], 0xe0a25e, 6600, [0, 0.584, 0.238]);
  coat(w, body, [0.659, 0.857, 0.523], 0xa85429, 10368, [0, 0.551, -0.068]);
  b.ball(fur, 0, 0, 0, 0.724, 0.596, 0.55, null, 38);
  b.ball(fur, 0, -0.174, 0.036, 0.753, 0.411, 0.532, null, 30);
  coat(w, head, [0.724, 0.596, 0.55], 0xb16331, 15104, [0, 0, 0]);
  for (const s of sides) {
    b.ball(chest, 0.338 * s, -0.194, 0.318, 0.332, 0.249, 0.213, [0, s * 0.279, 0.18 * s], 22);
    b.ball(velvet(0xf7c881), 0.151 * s, -0.139, 0.527, 0.244, 0.171, 0.143, [0, 0.18 * s, -0.19 * s], 20);
    b.curve(
      0x683028,
      [
        [0.021 * s, -0.202, 0.631],
        [0.113 * s, -0.266, 0.627],
        [0.218 * s, -0.254, 0.611],
        [0.285 * s, -0.21, 0.596],
      ],
      0.009,
      false,
      11,
      6,
    );
    for (let i = 0; i < 3; i++) {
      const y = -0.092 - 0.067 * i;
      b.ball(0x875635, 0.279 * s, y, 0.641, 0.013);
      const tip = [s * (0.771 + 0.095 * sin(4 * i)), y + 0.139 - 0.128 * i, 0.627];
      b.rod(0x543a37, [s * 0.283, y, 0.639], tip, 0.007, 5, 0.15);
    }
    b.soft(0xffedc1, s * 0.059, -0.35, 0.615, 0.109, 0.143, 0.085, [0.048, 0.159 * s, 0.052 * s], 0.23);
  }
  b.bake(head);
  const mug = new Parts(w);
  mug.ball(coal, 0, 0, 0, 0.163, 0.085, 0.104, [0.09], 24);
  mug.ball(0x984d43, 0, 0.044, 0.054, 0.112, 0.041, 0.056);
  for (const s of sides) mug.ball(coal, 0.084 * s, -0.018, 0.082, 0.031, 0.021, 0.016);
  mug.ball(lit(0xffdec1, 1.1), -0.037, 0.057, 0.096, 0.028, 0.009, 0.009);
  const nose = mug.bake(head);
  mug.ball(coal, 0, -0.04, 0, 0.188, 0.113, 0.062);
  mug.ball(0xe97965, 0, -0.092, 0.052, 0.086, 0.051, 0.027);
  mug.ball(chest, 0, -0.142, -0.032, 0.231, 0.081, 0.078);
  const lower = mug.bake(head);
  for (const s of sides) {
    b.ball(cinnamon, 0, 0.032, 0, 0.163, 0.171, 0.109, null, 23);
    b.ball(velvet(0xef9870), 0, 0.03, 0.086, 0.098, 0.112, 0.051);
    const ear = b.bake(head);
    ear.position.set(0.476 * s, 0.369, -0.042);
    ears.push(ear);
    b.ball(velvet(0x5a2a1c), 0, 0, 0, 0.1, 0.026, 0.036, [0, 0.336 * s, 0], 14);
    const brow = b.bake(head);
    brows.push(brow);
    b.ball(0x411e1b, 0, 0, 0, 0.107, 0.132, 0.061, null, 23);
    b.ball(0x100e1b, 0, -0.004, 0.019, 0.092, 0.116, 0.056, null, 21);
    b.ball(0x864227, 0, -0.07, 0.028, 0.075, 0.052, 0.038);
    b.ball(0x0f0d16, 0, 0.008, 0.049, 0.064, 0.092, 0.036);
    b.ball(lit(0xfff2d8, 1.86), -0.032, 0.044, 0.081, 0.028);
    b.ball(lit(0xffebbf, 1.061), 0.031, -0.047, 0.077, 0.012);
    const eye = b.bake(head);
    eyes.push(eye);
    b.ball(fur, 0, -0.207, 0, 0.143, 0.309, 0.144, [0.116], 20);
    b.ball(cinnamon, 0, -0.444, 0.025, 0.143, 0.181, 0.146, null, 21);
    for (let i = -1; i <= 1; i++) {
      b.ball(velvet(0x965236), 0.078 * i, -0.556, 0.086, 0.052, 0.096, 0.054, [0.34, -0.013, 0.091 * i]);
      b.ball(0x68372c, 0.078 * i, -0.616, 0.06, 0.028, 0.065, 0.029, [0.358]);
    }
    const paw = b.bake(body);
    paws.push(paw);
    paw.position.set(0.473 * s, 0.944, 0.165);
  }
  // A winter scarf on both dates, a formal forecasting outfit on the day.
  const yarn = knit(0x0e6883),
    trim = knit(0xffbc36);
  for (let j = 0; j < 3; j++)
    b.ring(
      j === 1 ? trim : yarn,
      0,
      1.03 + 0.073 * j,
      0,
      0.486,
      j === 1 ? 0.081 : 0.096,
      [RIGHT, 0, -0.141],
      54,
    );
  b.soft(yarn, -0.289, 0.799, 0.507, 0.268, 0.623, 0.146, [0.128, 0.168, -0.243], 0.29);
  for (let i = 0; i < 2; i++)
    b.soft(trim, -0.35 + 0.018 * i, 0.562 + 0.071 * i, 0.54, 0.276, 0.042, 0.132, [0.118, 0.141, -0.217]);
  for (let j = 0; j < 6; j++) b.cyl(yarn, -0.495 + j * 0.047, 0.432, 0.521, 0.017, 0.123, [0, 0, -0.246], 6);
  b.bake(body);
  // The hat does not belong to the head. Something else may take it.
  b.at(0, 0, 0, [0.051, 0.23, -0.144], () => {
    b.cyl(velvet(0x221a35), 0, 0.083, 0, 0.592, 0.067, null, 44);
    b.cyl(velvet(0x22243b), 0, 0.348, 0, 0.381, 0.527, null, 44, 1.13);
    b.cyl(velvet(0x0b6886), 0, 0.209, 0, 0.402, 0.14, null, 44, 1.04);
    b.ring(gold, 0, 0.282, 0, 0.413, 0.015, [RIGHT], 48);
    b.soft(gold, 0, 0.217, 0.421, 0.156, 0.116, 0.023);
    b.box(0x165069, 0, 0.217, 0.437, 0.111, 0.069, 0.01);
  });
  const hat = b.bake(root);
  const crown = new T.Matrix4(),
    seat = new T.Matrix4().makeTranslation(0.012, 0.485, 0),
    size = vec();
  // p is the pose of the animal, and lost says how far its hat has gone.
  return {
    root,
    // The tip of its nose, in the world.
    tip: (v) => nose.localToWorld(v.set(0.01, 0.1, 0.1)),
    pose(t, p, lost) {
      body.position.y = p.up + 0.02 * sin(2.9 * t);
      body.rotation.set(0, 0.45 * p.turn + p.about, -0.5 * p.lean);
      body.scale.set(1 - 0.5 * p.stretch, 1 + p.stretch, 1 - 0.5 * p.stretch);
      head.position.set(-0.041 * p.roll, 1.608 + 0.023 * sin(t * 2.46), 0.014);
      head.rotation.set(
        p.pitch + 0.064 * w.stroke.at(0, 0.14),
        0.85 * p.turn,
        p.roll - 0.046 * cue.listen + 0.5 * p.lean,
        'YXZ',
      );
      nose.position.set(0, -0.038 + 0.012 * sin(t * 11.9), 0.679);
      lower.position.set(0, -0.189 - p.jaw, 0.534);
      for (const [i, s] of sides.entries()) {
        const flick = i ? cue.right : cue.left;
        ears[i].position.set(0.476 * s, 0.369 + 0.045 * flick, -0.042);
        ears[i].rotation.set(0.02, s * (0.419 - 0.21 * flick), s * (-0.642 + 0.32 * flick));
        eyes[i].position.set(s * 0.287 + 0.03 * p.look, 0.082, 0.494);
        eyes[i].scale.set(1 + 0.16 * p.wide, p.lids * (1 + 0.2 * p.wide), 1);
        eyes[i].rotation.set(-0.3 * p.lookUp, s * (0.269 - 0.55 * p.cross) + 0.3 * p.look, 0);
        brows[i].position.set(s * (0.278 - 0.02 * p.worry), 0.276 + 0.085 * p.brow, 0.446 - 0.045 * p.brow);
        brows[i].rotation.z = -s * (0.125 + 0.1 * p.brow + 0.42 * p.worry);
        const arm = i ? p.right : p.left;
        paws[i].rotation.set(-0.724 * (1 - 0.6 * smooth(0.2, 1.2, arm)), -s * 0.121, s * (0.09 + arm), 'ZXY');
      }
      root.updateMatrixWorld(true);
      crown.copy(root.matrixWorld).invert().multiply(head.matrixWorld).multiply(seat);
      crown.decompose(hat.position, hat.quaternion, size);
      hat.rotateZ(cue.tip * 0.6 + lost.spin);
      hat.position.x += lost.x;
      hat.position.y = Math.max(hat.position.y + lost.y, lost.floor);
      hat.position.z += lost.z;
    },
  };
}

// A cardinal hops about in front and never looks behind.
export function cardinal(w, rng, cue, perches) {
  const b = new Parts(w);
  const red = velvet(0xe82928),
    wine = velvet(0x9e1331);
  b.ball(red, 0, 0.162, 0, 0.203, 0.167, 0.132, [0, 0, -0.261], 16);
  b.ball(red, -0.129, 0.323, 0, 0.138, 0.132, 0.129, null, 16);
  b.ball(coal, -0.223, 0.308, 0, 0.063, 0.096, 0.111);
  b.rod(red, [-0.126, 0.389, 0], [-0.026, 0.528, 0], 0.094, 13, 0.019);
  b.rod(0xff9721, [-0.248, 0.343, 0], [-0.377, 0.322, 0], 0.047, 10, 0.01);
  for (const s of sides) {
    b.ball(coal, -0.177, 0.349, 0.109 * s, 0.029);
    b.ball(0xffedce, -0.189, 0.361, 0.132 * s, 0.009);
    b.rod(wine, [0.147, 0.144, 0.021 * s], [0.414, 0.031, 0.058 * s], 0.048, 8, 0.411);
    b.rod(coal, [0.016, 0.117, 0.056 * s], [-0.014, 0.018, 0.063 * s], 0.013);
    b.rod(coal, [-0.014, 0.019, 0.063 * s], [-0.082, 0.013, 0.094 * s], 0.011);
  }
  const bird = b.bake();
  b.rod(0xff7415, [0, 0, 0], [-0.12, 0.014, 0], 0.036, 10, 0.009);
  const bill = b.bake(bird);
  bill.position.set(-0.248, 0.294, 0);
  const wings = [];
  for (const s of sides) {
    for (let i = 0; i < 4; i++)
      b.ball(i % 2 ? wine : red, 0.056 + i * 0.024, -0.035 * i, 0, 0.163, 0.061, 0.038, [
        0,
        0.086 * s,
        -0.136 * i,
      ]);
    const wing = b.bake(bird);
    wing.position.set(-0.042, 0.221, s * 0.118);
    wings.push(wing);
  }
  const shape = new BeatShape(wingbeats(w), 'songbird', 7);
  let index = 0,
    from = perches[0],
    to = perches[1];
  w.updates.push(() => {
    const m = w.movement;
    if (index !== m.index) {
      index = m.index;
      const c = w.models.nets.catkin.sample(rng, 0.16);
      from = to;
      const [x, y, z] = perches[index % perches.length];
      to = [x + 0.12 * c[2], y, z + 0.12 * c[4]];
    }
    const u = smooth(0.081, 0.171, m.phase),
      flight = sin(u * PI);
    const hop = 0.132 * Math.max(0, sin(m.tempo * 4.13) - 0.691) + 0.088 * w.movement.lift;
    // Straight from perch to perch: a bulge to the side would carry it tail
    // first for half of every hop.
    bird.position.set(
      mix(from[0], to[0], u),
      mix(from[1], to[1], u) + flight * (0.913 + 0.414 * m.pose[9]) + hop,
      mix(from[2], to[2], u),
    );
    // It turns to where it is going and crouches, flies bill first, gives at the
    // knees as it lands and only then looks our way again.
    const turn = smooth(0, 0.075, m.phase) * (1 - smooth(0.24, 0.52, m.phase)),
      give = sin(PI * clamp(m.phase / 0.09)) + 1.3 * sin(PI * clamp((m.phase - 0.165) / 0.09));
    bird.position.y -= 0.05 * give;
    bird.scale.set(1 + 0.09 * give, 1 - 0.14 * give, 1 + 0.09 * give);
    const perched = 1 - flight;
    bill.rotation.z = 0.57 * cue.call * perched;
    const idle = 0.36 + 0.24 * sin(m.tempo * 2.27),
      // the bill is at -x
      ahead = Math.atan2(to[2] - from[2], from[0] - to[0]) - idle;
    bird.rotation.set(
      0,
      idle + turn * Math.atan2(sin(ahead), Math.cos(ahead)),
      -0.15 + 0.18 * sin(m.tempo * 4.61) - 0.2 * cue.call * perched,
    );
    for (const [i, s] of sides.entries()) {
      // recorded small-bird beats, about five a second, carry it across
      const beat = shape.stroke(Math.max(3, Math.round(0.45 * m.duration)) * u);
      wings[i].rotation.x = -s * (flight * (1.414 + 1.367 * beat) + 0.57 * cue.fan * perched);
    }
  });
  return bird.position;
}
