import * as T from 'three';
import { batch, scatter } from './stage.js';
import { discGLSL } from './turntable.js';
import { TAU, smooth } from '../random.js';

// The hills that stand up out of the grooves, with woods and a village on
// them. Heights are kept by angle and radius, so the land turns with the disc.
const wide = 384,
  deep = 72,
  rim = 3.84;

export function landscape(w, rng) {
  // The needle's own field shapes the hills of a visit.
  const v = w.sample(0, 0.2);
  const waves = Array.from({ length: 11 }, (_, i) => ({
    n: 1 + i + Math.floor(rng() * 2),
    phase: TAU * rng() + v[i % 8],
    tilt: 3.4 * (rng() - 0.5),
    tall: 1 / (1 + 0.42 * i),
  }));
  const rough = (a, r) => {
    let h = 0;
    for (const { n, phase, tilt, tall } of waves)
      h += tall * (1 - Math.abs(Math.sin(0.5 * n * 2 * a + phase + tilt * r)));
    return h / 3.4;
  };
  const height = (a, r) => {
    const peaks = smooth(0.95, 1.4, r) * (1 - smooth(1.7, 2.75, r));
    // Leave a continuous lead-in groove clear under the cartridge.
    const meadow = smooth(1.2, 2.3, r) * (1 - smooth(2.92, 3.2, r));
    const h = rough(a, r);
    return 0.34 * (1 - smooth(1, 1.5, r)) + peaks * (0.16 + 1.25 * h * h) + meadow * (0.09 + 0.2 * h);
  };
  const data = new Uint16Array(wide * deep);
  for (let j = 0; j < deep; j++)
    for (let i = 0; i < wide; i++)
      data[j * wide + i] = T.DataUtils.toHalfFloat(
        height((TAU * (i + 0.5)) / wide, (rim * (j + 0.5)) / deep),
      );
  const relief = new T.DataTexture(data, wide, deep, T.RedFormat, T.HalfFloatType);
  relief.wrapS = T.RepeatWrapping;
  relief.minFilter = relief.magFilter = T.LinearFilter;
  relief.needsUpdate = true;
  w.uniforms.relief.value = relief;

  // Where things stand: angle, radius, size, kind.
  const villages = Array.from({ length: 3 }, (_, i) => TAU * ((i + 0.6 * rng()) / 3) + v[3]);
  const homes = [];
  for (const [i, a] of villages.entries())
    for (let k = 0; k < 9; k++) {
      const r = 2.12 + 0.17 * (k % 3) + 0.05 * rng();
      homes.push([
        a + (0.21 * (Math.floor(k / 3) - 1) + 0.05 * rng()) * (2.4 / r),
        r,
        0.85 + 0.3 * rng(),
        k === 4 ? 1 : 0,
        0.8 * rng() + i,
      ]);
    }
  const trees = [];
  while (trees.length < 230) {
    const a = TAU * rng();
    const far = rng() < 0.72;
    const r = far ? 1.55 + 0.95 * rng() : 2.78 + 0.17 * rng();
    if (villages.some((b) => Math.abs(((a - b + 9 * Math.PI) % TAU) - Math.PI) < 0.4 && r > 1.95 && r < 2.65))
      continue;
    // Woods, not a sprinkling.
    if (Math.sin(5 * a + v[1] * 3) + Math.sin(3 * a + 7 * r) < 0.1 * rng()) continue;
    trees.push([a, r, (far ? 0.75 : 0.55) + 0.5 * rng(), rng()]);
  }
  const stand = /* glsl */ `
    float a=spot.x+platter.x;
    vec2 v=spot.y*vec2(cos(a),sin(a));
    float grown=played(a,platter.z);
    float foot=ground(v);
  `;
  const put = (mesh, list) => {
    const size = list[0].length > 4 ? 4 : list[0].length;
    mesh.geometry.setAttribute(
      'spot',
      new T.InstancedBufferAttribute(new Float32Array(list.flatMap((e) => e.slice(0, size))), size),
    );
  };
  put(
    batch(
      w,
      fir(),
      trees.length,
      /* glsl */ `
    ${stand}
    float tall=spot.z*grown*(1.+.1*sin(2.*swift+spot.w*40.));
    p*=vec3(.19,.42,.19)*tall;
    p.x+=.03*p.y*sin(1.4*swift+5.*a);
    p+=hub+vec3(v.x,foot-.03,v.y);
    if(grown<.02)p=vec3(0.,-9.,0.);
    facing=normal;
    paint=mix(dye[0]*.5+vec3(0.,.03,.02),dye[1]*.45,.5*spot.w)*(.45+.75*position.y);
  `,
      {
        code: discGLSL + 'attribute vec4 spot;varying vec3 facing;',
        fragmentCode: discGLSL + 'varying vec3 facing;',
        fragment: `
    vec3 c=vinyl(paint,normalize(facing),normalize(cameraPosition-at),at,.4);
    gl_FragColor=vec4(c,1.);`,
      },
    ),
    trees,
  );
  put(
    batch(
      w,
      house(),
      homes.length,
      /* glsl */ `
    ${stand}
    float size=.19*spot.z*grown,church=spot.w;
    vec3 q=p;
    kind=part;
    // One in each village is a church: narrow, with a spire.
    if(church>.5){q.xz*=.78;q.y=q.y*1.7+(part>.5?.9*position.y:0.);if(part>.5)q.xz*=1.-.86*sat(position.y-1.);}
    face=q;
    float turned=-a+1.57+.5*sin(spot.x*31.);
    float c=cos(turned),s=sin(turned);
    q.xz=mat2(c,-s,s,c)*q.xz;
    p=hub+vec3(v.x,foot-.02,v.y)+q*size;
    vec3 n=normal;n.xz=mat2(c,-s,s,c)*n.xz;
    facing=n;side=normal;
    if(grown<.02)p=vec3(0.,-9.,0.);
    paint=mix(vec3(.055,.071,.12),dye[1],.24*hash21(vec2(id,3.)));
    alpha=hash21(vec2(id,salt));
  `,
      {
        code:
          discGLSL +
          'attribute vec4 spot;attribute float part;varying vec3 facing,face,side;varying float kind;',
        fragmentCode: discGLSL + 'varying vec3 facing,face,side;varying float kind;',
        fragment: /* glsl */ `
    vec3 n=normalize(facing),v=normalize(cameraPosition-at);
    vec3 base=kind>.5?paint:vec3(.18,.16,.17);
    vec3 c=vinyl(base,n,v,at,.35);
    if(kind<.5){
      vec2 q=vec2(abs(side.x)>.5?face.z:face.x,face.y);
      vec2 g=abs(fract(q*vec2(1.6,1.9)+vec2(.5,.1))-.5);
      float pane=smoothstep(.27,.22,g.x)*smoothstep(.3,.25,g.y)*step(.12,q.y);
      c+=vec3(1.,.62,.24)*pane*(1.1+.9*beat(int(alpha*12.)))*step(.2,fract(alpha*7.+floor(q.x*1.6+.5)*.4));
    }
    gl_FragColor=vec4(c,1.);`,
      },
    ),
    homes,
  );
  // Their windows light the evening air.
  scatter(
    w,
    420,
    /* glsl */ `
    // Glow worms over the meadows and sparks in the grooves.
    float k=fract(id*.618),a=k*tau+platter.x+.3*A.x;
    float r=1.7+1.9*fract(id*.387);
    vec2 v=r*vec2(cos(a),sin(a));
    p=hub+vec3(v.x,ground(v)+.12+.5*abs(C.y)*fract(id*.77)+.05*sin(swift+id),v.y);
    size=.028;
    paint=mix(vec3(1.,.8,.42),dye[2],.3);
    alpha=platter.z*sq(.5+.5*sin(1.7*swift+id*2.4))*(.5+lightBand(idx))*played(a,platter.z);
  `,
    { code: discGLSL, order: 7 },
  );
  return { dispose: () => relief.dispose() };
}

// Three skirts of a fir on a stem, one unit high.
function fir() {
  const parts = [];
  const cone = (y, r, h) => {
    const g = new T.ConeGeometry(r, h, 9, 1);
    g.translate(0, y + h / 2, 0);
    parts.push(g);
  };
  cone(0.12, 0.62, 0.46);
  cone(0.36, 0.48, 0.4);
  cone(0.6, 0.33, 0.42);
  return join(parts);
}
// Four walls, then a pointed roof (part 1).
function house() {
  const walls = new T.BoxGeometry(1.15, 0.95, 1.5);
  walls.translate(0, 0.47, 0);
  const roof = new T.CylinderGeometry(0.02, 0.98, 0.72, 4, 1);
  roof.rotateY(Math.PI / 4);
  roof.scale(1, 1, 1.25);
  roof.translate(0, 1.3, 0);
  const g = join([walls, roof.toNonIndexed()]);
  const n = walls.toNonIndexed().attributes.position.count;
  g.setAttribute(
    'part',
    new T.Float32BufferAttribute(
      Array.from({ length: g.attributes.position.count }, (_, i) => +(i >= n)),
      1,
    ),
  );
  return g;
}
function join(parts) {
  const g = new T.BufferGeometry();
  const flat = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  for (const [key, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ])
    g.setAttribute(
      key,
      new T.Float32BufferAttribute(
        flat.flatMap((p) => [...p.attributes[key].array]),
        size,
      ),
    );
  return g;
}
