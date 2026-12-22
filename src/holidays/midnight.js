import * as T from 'three';
import { Parts, RIGHT, PI, gold, brass, lit, metal, stone, velvet, surface } from '../craft.js';
import { lake } from '../weather.js';
import { lamp } from '../lighting.js';
import { random, smooth, TAU, clamp, mix } from '../random.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { stage, frame, titles, travel } from './stage.js';
import { clockHands } from './calendar.js';
import { atmosphere, flutter, particleInputs } from './atmosphere.js';
import { scatter } from '../radio/stage.js';
import { dreamGLSL, figures, omens } from '../radio/dream.js';

const { sin, cos } = Math;
const navy = metal(0x1b355e, 0.46),
  copper = metal(0xd9844b, 0.72),
  goldLeaf = metal(0xffbe61, 0.82);
const alabaster = stone(0xecc697),
  midnightBlue = 0x0f1834,
  sides = [-1, 1];

function city(w, b, rng) {
  const positions = [],
    windows = [];
  const colors = [0x18263c, 0x303054, 0x154556, 0x633956];
  const skyline = w.models.nets.skyline;
  for (let row = 0; row < 3; row++) {
    const z = -12.5 - row * 6.9;
    for (let x = -39; x < 40; ) {
      const p = skyline.sample(rng, 0.231);
      const width = 1.684 + 0.847 * p[0] + row * 0.45;
      const depth = 2.13 + 0.815 * p[5];
      const h =
        (3.52 + 2.385 * p[1] + 1.271 * row) * (1 + 0.133 * sin(0.374 * x)) + (0.18 * row * x * x) / 66;
      const f = z + depth * 0.5;
      const paint = colors[Math.floor(clamp(0.5 + 0.455 * p[2], 0, 0.999) * colors.length)];
      b.box(paint, x, h / 2, z, width, h, depth);
      const cols = Math.max(1, Math.floor(width / 0.259)),
        floors = Math.max(2, Math.floor(h / 0.412));
      const cw = width / cols,
        ch = h / floors;
      const s = rng() * 150;
      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < floors; j++) {
          if (rng() > 0.78 + 0.224 * p[3]) continue;
          positions.push(x + ((i + 0.5) / cols - 0.5) * width, (h * (j + 0.5)) / floors, f + 0.012);
          windows.push(0.276 * cw, 0.308 * ch, p[4], s + j * 0.91);
        }
      }
      if (p[7] > 0.14) {
        for (let j = 0; j < 3; j++) {
          b.box(
            paint,
            x,
            h + 0.241 + 0.44 * j,
            z,
            width * (0.81 - 0.222 * j),
            0.528,
            depth * (0.86 - 0.22 * j)
          );
          b.box(
            lit(p[5] > 0.3 ? 0xff9b52 : 0x68cdfc, 1.16),
            x,
            h + 0.45 + 0.44 * j,
            z,
            width * (0.827 - 0.222 * j),
            0.049,
            depth * (0.87 - 0.22 * j)
          );
        }
        b.cyl(copper, x, h + 1.817, z, 0.034, 1.124, null, 6);
        b.lamp(x, h + 2.4, z, 0.041, 0xff6552, 2.79, 6.88, rng() * 53);
      } else {
        b.box(metal(0x8892a3, 0.366), x, h, z, width * 1.03, 0.093, depth * 1.04);
        b.box(paint, x + 0.27 * p[3], h + 0.16, z, width * 0.51, 0.31, depth * 0.57);
        if (p[7] < -0.53) {
          for (let sign of sides)
            b.box(lit(0xfdae55, 1.04), x + sign * width * 0.421, h / 2, f + 0.016, 0.05, h, 0.05);
        }
      }
      x += width + 0.197 + 0.14 * p[6];
    }
  }
  const windowsVS = /* glsl */ `
    ${particleInputs}
    attribute vec3 here;
    attribute vec4 style;
    uniform int skylineRow;
    varying vec3 ink;
    void main(){
      ivec2 uv=fieldCell(skylineRow,gl_InstanceID&2047);
      vec4 g=texelFetch(neuralA,uv,0),v=texelFetch(neuralB,uv,0);
      float note=bands[int(mod(style.w,12.))];
      float t=sin(.56*clock+style.w+g.w*1.41);
      float power=.33+.26*g.z+.28*v.x+.176*t;
      // A few rooms answer the beat as it climbs each block. Their bands
      // still carry the tune between crests.
      float sweep=crest(.48+.017*here.x+.022*here.y)*smoothstep(.061,.5,v.y+.47*g.y);
      vec3 blue=vec3(.193,.66,1.);
      ink=mix(vec3(1.,.466,.122),blue,smoothstep(-.49,.51,style.z+.53*v.z));
      ink*=clamp(power,.026,.831)+.58*sweep+.55*note*(.67+.41*g.y);
      ink=mix(ink,vec3(.12,.16,.31),.013*max(0.,-here.z-9.));
      gl_Position=projectionMatrix*viewMatrix*vec4(here+vec3(position.xy*style.xy,0.),1.);
    }
  `;
  const g = billboards(positions.length / 3, { here: [positions, 3], style: [windows, 4] });
  w.scene.add(
    noCull(
      g,
      shader(
        w.uniforms,
        windowsVS,
        `
    varying vec3 ink;
    void main(){gl_FragColor=vec4(ink,1.);}
  `
      )
    )
  );
}

function bridge(b) {
  const paint = metal(0x344675, 0.41),
    length = 15.1,
    z = -6.78;
  b.box(paint, 0, 0.961, z, 59, 0.279, 1.3);
  b.box(brass, 0, 1.142, z, 59, 0.082, 1.36);
  for (let i = -2; i <= 2; i++) {
    const x = i * length;
    b.at(x, 0, z, null, () => {
      b.box(stone(0x544769), 0, 0.493, 0, 1.12, 1.23, 2.12);
      for (const s of sides) {
        b.box(paint, 0, 2.31, 0.63 * s, 0.53, 3.07, 0.441);
        b.box(copper, 0, 3.81, 0.63 * s, 0.653, 0.203, 0.523);
        b.cyl(paint, 0, 4.04, 0.63 * s, 0.317, 0.373, null, 4, 0.446);
        b.lamp(0, 4.341, 0.63 * s, 0.104, 0xffc684, 3.8, 6, 2 + i + 0.15);
      }
      b.box(paint, 0, 3.582, 0, 0.347, 0.178, 1.375);
      if (i === 2) return;
      const arc = (q) => [q * length, 1.428 + 2.314 * (2 * q - 1) ** 2, 0.65];
      for (let j = 0; j < 40; j++) {
        const u = j / 40;
        const a = arc(u);
        b.rod(brass, a, arc(u + 1 / 40), 0.028);
        b.rod(paint, [a[0], 1.109, a[2]], a, 0.024, 5);
        b.lamp(...a, 0.039, j % 4 === 0 ? 0x92e6ff : 0xffbf6e, 2.94, 4.75, j * 0.61 + 0.12);
        if (j % 2 === 0) b.ball(lit(0xffb451, 1.727), a[0], 1.07, 0.731, 0.036);
      }
    });
  }
}

// A mechanical dial reads the viewer's wall time. Set the rotations from
// absolute time so resuming from sleep never leaves the hands behind.
function clockTower(w, b) {
  const cx = -3.62,
    cy = 5.52,
    z = 1;
  const hands = [];
  b.at(cx, 0, 0, null, () => {
    b.box(stone(0x41315b), 0, 2.482, 0, 2.821, 5.276, 1.781);
    for (let i = 0; i < 4; i++) {
      b.box(navy, 0, i * 0.254 + 0.124, 0, 4.09 - i * 0.343, 0.252, 2.87 - i * 0.287);
      b.box(copper, 0, i * 0.254 + 0.22, 0, 4.11 - i * 0.343, 0.05, 2.89 - i * 0.287);
    }
    for (let i = -3; i <= 3; i++) {
      b.soft(i % 2 ? navy : alabaster, i * 0.382, 2.648, 0.915, 0.33, 3.259, 0.26);
      for (let j = 0; j < 5; j++) {
        b.box(
          lit(
            i % 2 === 0 ? 0xffb84f : 0xff833a,
            i % 2 === 0 ? 0.94 : 0.46,
            0.18 + i * 3.25 + j,
            (i + j) % 2 ? lamp.steady : lamp.house
          ),
          i * 0.382,
          1.423 + 0.446 * j,
          1.05,
          0.144,
          0.289,
          0.028
        );
      }
    }
    for (const s of sides) {
      b.soft(brass, s * 1.439, 2.775, 0, 0.242, 3.758, 2.238);
      b.box(lit(0xffce6a, 1.72), s * 1.434, 2.314, 1.141, 0.06, 2.653, 0.033);
      for (let j = 0; j < 4; j++) {
        const x = 1.634 - 0.395 * j;
        const y = 6.207 + 0.579 * j;
        b.box(navy, s * x, (y + 3.589) * 0.5, 0, 0.438, y - 3.584, 1.973);
        b.box(goldLeaf, s * x, y, 0, 0.47, 0.104, 2.059);
        b.box(lit(0xf7bd6c, 1.977), s * x, y - 0.074, 1.021, 0.344, 0.055, 0.052);
        b.cyl(copper, s * x, y + 0.561, 0, 0.105, 1.13, null, 8, 0.16);
        b.lamp(s * x, y + 1.174, 0, 0.048, 0xffc677, 2.44, 4.5, 0.241 + j);
      }
    }
    b.box(navy, 0, 6.254, 0, 0.768, 4.161, 1.4);
    b.cyl(goldLeaf, 0, 8.209, 0, 0.411, 1.81, null, 8, 0.04);
    b.lamp(0, 9.203, 0, 0.116, 0xffebbc, 3.9, 8.244, 0.52, 0.359);
    b.cyl(navy, 0, cy, z, 1.936, 0.61, [RIGHT], 80);
    for (const [r, d, paint] of [
      [1.922, 0.07, brass],
      [1.794, 0.041, gold],
      [1.701, 0.036, copper],
      [1.295, 0.019, goldLeaf],
      [0.48, 0.017, brass],
    ]) {
      b.ring(paint, 0, cy, z + 0.326, r, d, null, 80);
    }
    b.cyl(lit(0x152750, 0.261), 0, cy, z + 0.317, 1.715, 0.021, [RIGHT], 80);
    for (let i = 0; i < 60; i++)
      b.at(0, cy, z + 0.366, [0, 0, (TAU * i) / 60], () => {
        const hour = i % 5 === 0;
        b.box(
          lit(hour ? 0xffeba4 : 0xffcf67, hour ? 2.279 : 1.197),
          0,
          1.546,
          0,
          hour ? 0.067 : 0.02,
          hour ? 0.248 : 0.097,
          0.037
        );
        if (hour) {
          b.soft(goldLeaf, 0, 1.401, 0, 0.123, 0.123, 0.064, [0, 0, PI / 4]);
          b.lamp(0, 1.851, 0, 0.057, 0xffdd93, 2.693, 4.91, i + 0.182);
        }
        if (i % 2 === 0) b.rod(brass, [0.024, 0.449, -0.021], [0.302, 1.255, -0.021], 0.011, 4, 0.469);
      });
    for (let i = 0; i < 12; i++) {
      const a = (TAU * i) / 12;
      const n = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'][i];
      b.at(sin(a) * 1.085, cy + cos(a) * 1.085, z + 0.399, null, () => {
        let x = -0.5 * [...n].reduce((sum, l) => sum + (l === 'I' ? 0.075 : 0.163), 0);
        for (const letter of n) {
          const paint = lit(0xffdd8c, 1.693);
          if (letter === 'I') {
            b.box(paint, x + 0.038, 0, 0, 0.027, 0.21, 0.038);
            x += 0.075;
          } else {
            for (const s of sides)
              b.rod(
                paint,
                [x + 0.081 + s * 0.066, 0.099, 0],
                [x + 0.081 - (letter === 'X' ? s * 0.061 : 0), -0.099, 0],
                0.017
              );
            x += 0.163;
          }
        }
      });
    }
    b.cyl(copper, 0, cy, z + 0.535, 0.109, 0.396, [RIGHT], 24);
    b.ball(lit(0xffdea1, 2), 0, cy, z + 0.737, 0.073);
  });
  for (const [i, l] of [0.937, 1.384, 1.622].entries()) {
    const m = new Parts(w);
    const p = i === 2 ? lit(0xff5846, 1.83) : lit(0xffe6ad, 2.36);
    const r = [0.116, 0.074, 0.017][i];
    m.polygon(
      p,
      [
        [-0.37 * r, -0.266],
        [0.37 * r, -0.266],
        [r, l * 0.647],
        [0, l],
        [-r, l * 0.647],
      ],
      0,
      0.024,
      0.006
    );
    if (i < 2) m.ball(navy, 0, l * 0.59, 0.018, r * 0.43, 0.128, 0.02);
    else m.ring(p, 0, -0.249, 0, 0.063, 0.014, null, 14);
    const hand = m.bake();
    hand.position.set(cx, cy, z + 0.478 + i * 0.063);
    hands.push(hand);
  }
  w.updates.push(() => {
    const angles = clockHands(w.date);
    for (let i = 0; i < hands.length; i++) hands[i].rotation.z = -angles[i];
  });
}
// The first of January has an additional performer. Its marquee is
// assembled from the local year, so the same build works next year too.
function airship(w, rng) {
  const b = new Parts(w, w.seed);
  const c = w.models.nets.confetti.sample(rng, 0.179);
  const gores = 16,
    vertices = [],
    indices = [];
  for (let j = 0; j <= 28; j++) {
    const q = (j * PI) / 28,
      x = -2.603 * cos(q),
      r = sin(q) * (0.96 - 0.103 * cos(q));
    for (let k = 0; k <= 3; k++) {
      const a = (TAU / gores) * (k / 3 - 0.5);
      vertices.push(x, r * sin(a), r * cos(a));
      const i = j * 4 + k;
      if (k && j) indices.push(i - 5, i - 1, i, i - 5, i, i - 4);
    }
  }
  const panel = surface(vertices, indices);
  for (let j = 0; j < gores; j++)
    b.at(0, 0, 0, [(j * TAU) / gores], () => {
      b.part(panel, j % 2 ? lit(0xffb34f, 0.791) : velvet(c[3] > 0 ? 0xa13048 : 0x1d7083), 0, 0, 0);
      for (let k = 0; k < 18; k++) {
        const pt = (i) => {
          const q = (i * PI) / 18,
            r = sin(q) * (0.978 - 0.099 * cos(q)),
            a = PI / gores;
          return [-2.612 * cos(q), r * sin(a), r * cos(a)];
        };
        b.rod(goldLeaf, pt(k), pt(k + 1), 0.017, 6);
      }
    });
  for (let s of sides) {
    b.ring(goldLeaf, s * 1.557, 0, 0, 0.792 + s * 0.047, 0.035, [0, RIGHT], 48);
    b.at(0, 0, 0, [s === -1 ? PI : 0], () => {
      b.polygon(
        velvet(0x823849),
        [
          [-1.442, 0.37],
          [-2.325, 1.132],
          [-2.782, 1.136],
          [-2.487, 0.094],
        ],
        0,
        0.094,
        0.019
      );
      b.rod(goldLeaf, [-1.531, 0.451, 0.047], [-2.328, 1.13, 0.047], 0.044);
    });
    for (let side of sides)
      b.rod(brass, [s * 1.426, -0.547, side * 0.471], [s * 0.826, -1.316, side * 0.232], 0.025);
    b.lamp(s * 2.627, 0, 0, 0.094, 0xffcf78, 2.82, 4.75, 1.35 + s);
  }
  b.soft(navy, 0, -1.264, 0, 1.928, 0.483, 0.642, null, 0.27);
  b.soft(copper, 0, -1.482, 0, 1.646, 0.147, 0.568);
  for (let j = 0; j < 7; j++)
    b.soft(
      lit(0xffac42, 1.832, 0.18 + j, j % 2 ? lamp.steady : lamp.house),
      -0.685 + 0.23 * j,
      -1.233,
      0.329,
      0.154,
      0.202,
      0.033
    );
  b.soft(goldLeaf, 0, 0, 0.911, 2.413, 0.892, 0.164, null, 0.21);
  b.soft(midnightBlue, 0, 0, 0.974, 2.337, 0.803, 0.132, null, 0.23);
  const bars = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
  const strokes = [
    [0, 0.293],
    [0.189, 0.144],
    [0.189, -0.144],
    [0, -0.293],
    [-0.189, -0.144],
    [-0.189, 0.144],
    [0, 0],
  ];
  for (const [i, digit] of [...String(w.holiday.year)].entries()) {
    for (const code of bars[Number(digit)]) {
      const [x, y] = strokes[code.charCodeAt(0) - 97];
      b.soft(
        lit(0xffd677, 2.32),
        x + (i - 1.5) * 0.554,
        y,
        1.056,
        x ? 0.046 : 0.335,
        x ? 0.252 : 0.046,
        0.038
      );
    }
  }
  const ship = b.bake();
  for (let j = 0; j < 3; j++)
    b.at(0, 0, 0, [(j * TAU) / 3], () => {
      b.ball(goldLeaf, 0, 0.195, 0, 0.042, 0.231, 0.066, [0, 0.36, 0]);
    });
  const prop = b.bake(ship);
  prop.position.set(-1.048, -1.261, 0);
  w.updates.push(() => {
    const { tempo, pose } = w.movement;
    const a = tempo * 0.177;
    const opening = smooth(0, 5.85, tempo);
    ship.position.set(
      4.491 + 1.16 * sin(a) + 0.631 * pose[9] + (1 - opening) * 3.36,
      4.229 + 0.364 * cos(1.786 * a) + 0.303 * pose[8] - 0.441 * w.uniforms.titleZone.value,
      0.821 + 1.51 * cos(0.728 * a)
    );
    ship.rotation.set(
      -0.081 + 0.019 * cos(2.51 * a),
      -0.19 + 0.235 * sin(a * 0.83),
      0.049 * cos(1.38 * a) + 0.036 * pose[7]
    );
    prop.rotation.x = tempo * 11.425 + 0.78 * w.stroke.at(2, 0.17);
  });
}

// A launch is a single coordinated score event. Keep a short history
// analytically for each trail instead of retaining one mesh per rocket.
// All launchers share one draw. The same path is reflected in the water.
function fountains(w, rng) {
  const count = 6;
  const shells = Array.from({ length: count }, () => new T.Vector4());
  const codes = Array.from({ length: count }, () => new T.Vector4());
  const mat = shader(
    { ...w.uniforms, shell: uniform(shells), tuning: uniform(codes) },
    /* glsl */ `
    ${particleInputs}
    uniform vec4 shell[6],tuning[6];
    uniform float titleZone;
    uniform int cascadeRow;
    varying vec2 st;
    varying vec3 hue;
    void main(){
      int id=gl_InstanceID;
      int i=id/1536;
      int trail=id%12;
      int j=(id/12)%128;
      ivec2 uv=fieldCell(cascadeRow,i*128+j);
      vec4 v=texelFetch(neuralA,uv,0),b=texelFetch(neuralB,uv,0);
      vec4 launch=shell[i], c=tuning[i];
      float tail=float(trail)/12.;
      float t=clock-launch.w-.24*tail;
      float r=t-.93-.068*b.w;
      if(t<0. || r>2.94 || (r<0. && j>4)){
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
      vec3 point=launch.xyz;
      float fade=1.;
      if(r<0.){
        float q=clamp(t/.938,0.,1.);
        point.y=mix(1.39,point.y,q*(1.394-.394*q));
        point.x+=1.51*c.x*(1.-q)+.057*v.x;
      }else{
        vec3 direction=vec3(v.xy,v.z*.638);
        if(c.y>.248)direction.xy=rot(.411*c.x+.335*r)*vec2(v.x*.719,abs(v.y)+.136);
        if(c.y<-.336)direction.xy=normalize(v.xy+vec2(.0001))*(.746+.094*b.x);
        float drag=1.751+.351*b.x;
        float dist=(1.-exp(-drag*r))*(3.7+1.14*c.z+.79*v.w);
        // Curl successive fans within the existing shell. A beat
        // cannot launch a new burst or switch the clock hands.
        vec3 fan=chordAt(.31*tail+.37*r,float(j)*.39+v.x*.17);
        direction.xy=rot(.137*fan.y+.076*fan.z*b.x)*direction.xy;
        point+=dist*(1.+.12*fan.x)*direction;
        point.y+=r*(1.629+.631*b.y)-r*r*(1.613+.382*v.w);
        point.x+=r*r*.296*c.x+.161*windShift*r;
        float fadeOut=1.86+.617*b.z+.231*celebrate;
        fade=smoothstep(.016,.238,r)*(1.-smoothstep(fadeOut*.554,fadeOut,r));
      }
      st=position.xy;
      vec4 eye=modelViewMatrix*vec4(point,1.);
      float radius=mix(.112,.039,tail)*(.858+.367*b.y)*shimmerSize(lift);
      eye.xy+=st*radius;
      gl_Position=projectionMatrix*eye;
      vec3 tint=mix(vec3(1.,.133,.201),vec3(.075,.794,1.),smoothstep(-.54,.526,c.w));
      hue=mix(vec3(1.,.598,.164),tint,smoothstep(-.4,.698,b.y+c.z));
      hue=mix(hue,vec3(1.,.973,.739),.46*(1.-tail));
      float space=smoothstep(.244,.413,gl_Position.x/gl_Position.w);
      fade*=1.-titleZone*.976*space;
      hue*=fade*(1.-tail)*(1.818+.341*cos(clock*14.+float(j)*11.))*shimmer(.54*sound.z+.47*(1.-tail)*mix(lift,strike.y,smoothstep(-.36,.48,c.y)));
    }
  `,
    /* glsl */ `
    varying vec2 st;
    varying vec3 hue;
    void main(){
      float d=dot(st,st);
      gl_FragColor=vec4(hue*(exp(-9.*d)+.143*exp(-3.141*d)),1.);
    }
  `,
    additive
  );
  const salvo = noCull(billboards(1536 * count, {}), mat, 9);
  w.scene.add(salvo);
  let index = 0,
    next = 0;
  const pair = (time) => {
    const c = w.models.nets.cascade.sample(rng, 0.22);
    const p = w.movement.pose;
    const distance = 9.796 + 3.339 * p[9] + 2.125 * c[2];
    for (const side of sides) {
      const i = index++ % count;
      codes[i].set(side * c[0], c[2] + 0.191 * p[8], c[3] + 0.246 * p[9], c[5] + 0.43 * p[10]);
      shells[i].set(
        side * distance + 1.523 * c[4],
        8.509 + 1.416 * p[8] + 1.53 * c[5] + 0.311 * side,
        -8.675 + c[1],
        time + (side === 1 ? 0.19 : 0)
      );
    }
    next = time + (w.special ? 2.53 : 3.749) - 0.855 * p[11] - 0.755 * w.air.level + 0.483 * c[7];
  };
  for (const v of shells) v.w = -8;
  pair(-1.516);
  w.simulations.push((dt, air, t) => {
    const can = t - shells[index % count].w > 3.62;
    if (can && (t >= next || (t > next - 0.76 && air.accent.fresh))) pair(t);
  });
}

// The greetings come and go on one side of a seasonal picture. A set piece
// plays between two of them: the first accent after one has left calls it, and
// hush tells it when the next one needs the place. These sets have no spectrum
// meter, so the score's own accents stand in for the punch of the music.
export function interlude(w, pace, { busy = () => false, beside = false } = {}) {
  const hush = (w.uniforms.hush = { value: 0 });
  let gone = -Infinity;
  w.updates.push((t) => {
    if (w.caption > 0.02) gone = t;
    hush.value = beside ? 0 : (w.caption ?? 0);
  });
  const meter = {
    response: {
      get punch() {
        const wait = w.uniforms.clock.value - gone;
        const open = beside || wait === Infinity || (wait > 0.1 && wait < 5);
        const v = open && !busy() ? w.air.accent.body : 0;
        return [v, v, 0, v];
      },
    },
  };
  return omens(Object.assign(Object.create(w), { meter }), pace);
}

// Each of these sets keeps one side of the picture for its greeting. The name
// of a song stands in what is left: beside the greeting, or above it. `at` is
// the line under the letters and `tall` their height, as shares of the picture
// from its top.
export function lane(w, { at, tall, side = -1, above = false }) {
  const foot = new T.Vector3(),
    head = new T.Vector3();
  const on = (v, x, y) => v.set(2 * x - 1, 1 - 2 * y, 0.5).unproject(w.camera);
  return (k) => {
    const card = w.captionArea;
    // An upright screen has its greeting under the picture and a free sky.
    if (!card || w.camera.aspect < 1.21) return null;
    const edge = 0.034;
    const inner = above ? 0.55 : side < 0 ? card.x - card.width / 2 : 1 - card.x - card.width / 2;
    const x = side < 0 ? mix(edge, inner, k) : mix(1 - inner, 1 - edge, k);
    return [on(foot, x, at), on(head, x, at - tall)];
  };
}

// Two glasses are raised over the city. Sparks climb out of the river into
// them, they swing together on a beat, and the bubbles go on up as stars.
// The wine is one learned figure, and its particles keep rising through it.
function toast(w) {
  figures(w, ['flute']);
  interlude(w, { first: 12, rest: 16, rise: 1.6, hold: 6.4, fall: 2.2 });
  scatter(
    w,
    6200,
    /* glsl */ `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,999.);}
    else{
      const float hit=3.2,S=1.58;
      vec3 spot=vec3(3.25,6.8,1.);
      float t=omen.y,after=max(0.,t-hit),rang=step(hit,t);
      // When the greeting comes back they pour themselves out for it.
      float leave=max(t>8.?1.-omen.x:0.,smoothstep(0.,.3,hush));
      float side=mod(id,2.)<.5?-1.:1.;
      vec3 dice=fract(floor(id*.5+1.)*vec3(.61803,.75488,.56984));
      // They swing in ever faster, ring, and stay leaning on each other.
      float near=smoothstep(1.3,hit,t);near*=near;
      float ringing=rang*exp(-3.*after);
      float lean=mix(-.1,.27,near)-.04*rang*(1.-exp(-4.*after))+.05*ringing*sin(21.*after)+.03*sin(1.1*clock+side);
      float gap=mix(1.95,.93,near)+.06*rang*(1.-exp(-3.*after));
      float A=side*lean;
      vec2 foot=vec2(side*gap,.07*sin(1.4*clock+1.7*side));
      if(id<4600.){
        vec2 q=dream(0,latent(0,floor(id*.5),1.3*clock));
        float w_=.33*sqrt(sat((q.y+.2)/.8));
        float wine=step(-.16,q.y)*step(q.y,.66)*smoothstep(.0,.03,w_-.045-abs(q.x));
        // The surface stays level while the glass leans.
        q.y+=wine*q.x*(.07*ringing*sin(17.*after)-tan(A))*smoothstep(-.1,.6,q.y);
        // Poured from the foot up.
        float lag=.36*(q.y*.5+.5)+.14*dice.x;
        float here=smoothstep(lag,lag+.5,t/1.75);
        vec3 rest=vec3(spot.xy+foot+S*(turn(A)*q),spot.z);
        vec3 river=vec3(spot.x+side*1.1+5.*(dice.y-.5),.3+.9*dice.x*dice.z,spot.z-.6);
        p=mix(river,rest,here)+sin(pi*here)*vec3(.55*sin(id),1.2*dice.z,.3*cos(id));
        // Let go, it comes down like the end of a shell.
        p+=leave*vec3(side*.5*dice.x+.3*(dice.z-.5),.35*dice.y-leave*(1.1+1.7*dice.z),0.);
        float spark=.5+.5*sin(5.*clock+id);
        paint=mix(vec3(1.35,1.15,.86),vec3(1.5,.62,.1),wine)*(.8+.5*spark+1.6*ringing);
        paint=mix(paint,vec3(1.5,.3,.05),.8*max(1.-here,leave));
        size=(.03+.012*dice.z+.01*wine*spark)*(1.+.5*ringing);
        alpha=(1.-leave*leave)*smoothstep(0.,.3,omen.x)*smoothstep(0.,.3,here);
      }else if(id<5400.){
        // Bubbles run up in the glass, leave it, and drift off as stars.
        float age=fract(dice.x*7.+t*(.2+.07*dice.y));
        float inside=min(1.,age/.34);
        vec2 q=vec2(.5*(dice.z-.5)*sqrt(inside+.1),mix(-.1,.6,inside));
        vec2 v=spot.xy+foot+S*(turn(A)*q);
        float up=max(0.,age-.34);
        v+=vec2(.3*sin(7.*up+id)*up*3.,4.6*up);
        p=vec3(v,spot.z);
        float open=mix(smoothstep(1.6,2.6,t),1.,0.)*(1.-leave)*mix(1.,.35+.65*rang,step(.0001,up));
        paint=mix(vec3(1.5,.95,.4),mix(vec3(1.4,.42,.55),vec3(1.4,1.3,1.1),dice.y),smoothstep(0.,.3,up));
        size=.026+.03*dice.y*dice.y;
        alpha=open*(1.-smoothstep(.62,1.,age))*smoothstep(0.,.05,age);
      }else{
        // Where the rims touch a shell of light breaks.
        float a=tau*dice.x*7.,speed=1.1+3.2*sqrt(dice.y);
        vec2 v=vec2(cos(a),.35+sin(a))*speed*(1.-exp(-2.2*after))/2.2*1.5;
        float drag=dice.z*.12;
        p=vec3(spot.xy+vec2(0.,S*.78)+v*(1.-drag)-vec2(0.,.62*after*after),spot.z+.1);
        paint=mix(vec3(1.7,1.55,1.3),mix(vec3(1.6,.7,.15),vec3(1.5,.3,.5),step(.6,dice.z)),smoothstep(0.,.8,after));
        size=.034*(1.-.4*drag)*(1.+.6*sin(23.*clock+id));
        alpha=rang*exp(-1.25*after)*step(after,3.);
      }
    }
  `,
    { points: true, order: 14, code: `uniform float hush;\n${dreamGLSL}` }
  );
}

export function midnight(models, seed, showTitle, edition) {
  const day = edition.phase === 'day';
  const w = stage(models, seed, edition, {
    sky: day ? 0x8067a1 : 0x617ab9,
    fill: 0x392453,
    light: 0xf7c990,
    dir: [-0.41, 0.687, 0.64],
    fog: day ? 0x542c5d : 0x1d2852,
    fade: [18, 27],
    fields: { swell: 16 },
  });
  w.uniforms.villageRow = w.uniforms.skylineRow;
  w.uniforms.titleZone = uniform(0);
  const rng = random(seed ^ 14078);
  atmosphere(w, {
    top: day ? 0x260f4a : 0x050929,
    mid: day ? 0x5a296f : 0x122358,
    edge: day ? 0xff804b : 0x875a9c,
    disc: day ? 0xffcc65 : 0xb7e4ff,
    intensity: 1.48,
    sun: [-0.023, 0.153, -1],
    radius: day ? 0.054 : 0.034,
    stars: 1,
    clouds: 0.26,
  });
  const b = new Parts(w, seed);
  city(w, b, rng);
  bridge(b);
  clockTower(w, b);
  b.bake();
  if (day) airship(w, rng);
  fountains(w, rng);
  toast(w);
  flutter(w, 'confetti', {
    count: day ? 510 : 342,
    kind: 'foil',
    center: [0, 6.6, -1.7],
    extent: [29, 13, 18, 1.7],
    rate: 0.73,
    size: 0.083,
    light: 1.8,
    palette: day ? [0xffc148, 0xff576d, 0xfff7cf] : [0xffca65, 0xacb9ff, 0x5df9ef],
  });
  w.point(0, -3.612, 5.831, 3.118, 0xffaf44, 1.25, 5.2);
  w.point(1, -3.91, 1.141, 2.163, 0xff6432, 1.19, 4.3);
  lake(w, { level: 0.034, z: 2, depth: 34, waves: 1.152, tint: day ? 0x210f30 : 0x09162f });
  w.clarity.value = 0.142;
  w.mirrorScale = 0.353;
  w.bloom = 0.159;
  const write = titles(
    w,
    day
      ? [
          ['To new', 'Beginnings'],
          ['Here we', 'Go!'],
          ['The year', 'is ours'],
          ['Hello', String(edition.year)],
          ['A fresh', 'Start'],
        ]
      : [
          ['Almost', 'Midnight'],
          ['See you in', String(edition.year)],
          ['Make a', 'Wish'],
          ['One last', 'Dance'],
          ['Counting', 'the Stars'],
        ],
    { y: day ? 0.758 : 0.577, width: day ? 0.378 : 0.452 }
  );
  w.perch = lane(w, { at: 0.175, tall: 0.128 });
  w.updates.push((t) => {
    const a = w.movement.pose;
    const balance = write(t);
    w.uniforms.titleZone.value = balance;
    const view = travel(w, t);
    const yaw = 0.095 * a[4] + 0.046 * sin(t * 0.133) + 0.199 * view.side;
    const dist = 18.634 + 1.567 * a[6] - 6.219 * view.close;
    const lift = 5.19 + 1.13 * a[5] + 0.272 * sin(0.272 * t) + 2.72 * view.rise;
    const aim = day ? 4.174 * clamp(2.71 * a[9], -1, 1) : -3.473;
    const dx = (day ? 0.297 : -0.533) * (1 - view.close) + view.close * aim;
    frame(
      w,
      [dx + dist * sin(yaw), lift, dist * cos(yaw)],
      [dx + 0.443 * a[7], 4.48 + 0.175 * a[8] + 0.32 * view.close, 0],
      36.74 + 0.715 * a[7],
      0.036 * balance,
      1.619
    );
    w.focus = dist - 1.12;
    w.aperture = 1.33;
  });
  w.hero = () => ({ at: [-3.62, 5.52, 1.33], radius: 1.94, normal: [0, 0, 1] });
  return w;
}
