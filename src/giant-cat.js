import * as T from 'three';
import { dozing } from './cat.js';
import { Parts, gold, CANDLE } from './craft.js';
import { garland } from './greens.js';
import { color, shader, uniform } from './world.js';
import { mix, smooth } from './random.js';

const { sin, max } = Math;
const scale = 15,
  far = -26.5;

// The valley is a toy under a tree, and the kitten has found it. He belongs to
// the same world but not to its size, so he has lamps and a haze of his own.
export function giantCat(w) {
  const lights = (n) => Array.from({ length: 10 }, () => new T.Vector4(0, 0, 0, n));
  const haze = new T.Vector2(34, 120);
  const uniforms = {
    ...w.uniforms,
    viaduct: uniform(0),
    fogRange: uniform(haze),
    localPos: uniform(lights(1)),
    localTint: uniform(lights(0)),
  };
  const material = shader(uniforms, w.material.vertexShader, w.material.fragmentShader);
  const stage = new T.Group();
  stage.name = 'Kitten';
  w.scene.add(stage);
  const own = Object.assign(Object.create(w), { scene: stage, material });
  const lamp = (i, x, y, z, tint, power, range) => {
    uniforms.localPos.value[i].set(x, y, z, 1 / range ** 2);
    const c = color(tint, power);
    uniforms.localTint.value[i].set(c.r, c.g, c.b, 0);
  };
  // The windows of the village shine up at him.
  lamp(0, -6, 7, -9, 0xffa862, 62, 46);
  lamp(1, 12, 9, -7, 0xffc58c, 40, 44);
  const cat = new T.Group();
  cat.scale.setScalar(scale);
  stage.add(cat);
  own.scene = cat;
  dozing(own, 0, 0, 0.16);
  const torso = cat.getObjectByName('Tabby').parent;

  // Boughs of the tree he lies under. They hang above every ordinary view.
  const b = new Parts(own, w.seed ^ 0x3c1);
  own.scene = stage;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++)
      garland(
        b,
        (u) => [
          s * (26 - 13.5 * u - 2.4 * k),
          20 - 4 * u * u + 1.7 * k - 0.9 * sin(3 * u),
          2.5 - 3 * k + 2 * u,
        ],
        20,
        0.95 - 0.12 * k,
        true,
      );
    const x = s * (s < 0 ? 12.2 : 14.6),
      y = s < 0 ? 12.6 : 13.6;
    b.ball(
      s < 0 ? { color: 0xc4142a, type: 1, amount: 0.75 } : { color: 0x0f8a78, type: 1, amount: 0.7 },
      x,
      y,
      3.4,
      1.75,
      1.75,
      1.75,
      null,
      40,
    );
    b.cyl(gold, x, y + 1.84, 3.4, 0.42, 0.5, null, 20);
    b.ring(gold, x, y + 2.3, 3.4, 0.27, 0.06);
    b.rod(gold, [x, y + 2.5, 3.4], [x + s * 0.5, y + 5.5, 3], 0.035, 5);
    b.glow(x - 0.6, y + 0.7, 5.1, 1.1, CANDLE, 0.7, 0, 0.5);
  }
  const boughs = b.bake();
  const target = new T.Vector3(),
    prey = new T.Vector3();
  const state = { up: 0 };
  own.dreaming = (p, t) => {
    const { up } = state;
    p.toy = null;
    p.action = 'watch';
    p.jaw = p.lick = p.spread = p.knead = p.rub = p.nod = 0;
    p.up = 0.35 + 0.75 * up;
    p.height = 0.12;
    p.turn = p.roll = 0;
    p.roll = 0.7 * sin(0.62 * t);
    const blink = max(0, 1 - Math.abs(((t + 1.3) % 4.1) - 0.13) / 0.13);
    p.eyes = smooth(0.2, 0.7, up) * (1 - blink);
    p.ear += 0.24 * sin(2.1 * t) * max(0, sin(0.7 * t));
    p.mote = 1;
    torso.updateWorldMatrix(true, false);
    prey.copy(target);
    torso.worldToLocal(prey);
    p.moteX = prey.x;
    p.moteY = prey.y;
    p.moteZ = prey.z;
    p.reach = 0;
  };
  // `up` lifts him from behind the hills, `eye` is what he looks at.
  return (up, eye, x) => {
    stage.visible = up > 0;
    state.up = up;
    target.copy(eye);
    boughs.position.y = 0.12 * sin(0.4 * x);
    cat.position.set(mix(x + 3, x, up), mix(-17.5, -1.6, up), far);
  };
}
