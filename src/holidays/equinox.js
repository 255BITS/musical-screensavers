import * as T from 'three';
import { Parts, gold, brass, lit, wood, stone, metal, RIGHT } from '../craft.js';
import { random, mix, smooth, TAU } from '../random.js';
import { atmosphere, flutter, constellation, instances, particleInputs } from './atmosphere.js';
import { stage, frame, titles, travel } from './stage.js';
import { meadow, height } from './meadow.js';
import { shader, noCull } from '../world.js';
import { scatter } from '../radio/stage.js';
import { dreamGLSL, figures } from '../radio/dream.js';
import { interlude, lane } from './midnight.js';
import { onSky } from '../radio/subject.js';

const { sin, cos } = Math;
const palettes = {
  spring: {
    ground: 0x4c8337,
    hill: 0x94bb44,
    leaf: 0x296326,
    tip: 0xc4dc4a,
    canopy: 0xe5648a,
    blossom: 0xffb0bd,
    petal: 0xffe2db,
    flowers: [0xff3658, 0xff9c18, 0xffe868, 0xffeefa, 0x9b62ff],
    high: 0x2158a2,
    middle: 0x57bce4,
    edge: 0xffdea3,
  },
  summer: {
    ground: 0x447735,
    hill: 0xaeb148,
    leaf: 0x297038,
    tip: 0xe1c451,
    canopy: 0x3e8939,
    blossom: 0x98bf35,
    petal: 0xe5dc58,
    flowers: [0xffab2a, 0xffda19, 0x6040c1, 0x9776fa, 0xebeff3],
    high: 0x143b83,
    middle: 0x389dd9,
    edge: 0xffedb7,
  },
  autumn: {
    ground: 0x934122,
    hill: 0xde8730,
    leaf: 0x86391d,
    tip: 0xf5ae31,
    canopy: 0xa51b27,
    blossom: 0xe7591c,
    petal: 0xffb326,
    flowers: [0xe44827, 0xff9b00, 0xffdb76, 0xffead1, 0xa52431],
    high: 0x3f285d,
    middle: 0xc56d75,
    edge: 0xffce6d,
  },
};
const dark = wood(0x412839),
  brick = stone(0x963c34),
  cream = stone(0xffecc3),
  blue = wood(0x114055);

// A timber cap, winding gallery and four separate sails on a canted axle.
// Wind and bass feed the flywheel, which has to coast back down.
function mill(w, b, rng) {
  const c = w.models.nets.meadow.sample(rng, 0.237);
  const mx = 2.74,
    mz = -3.173,
    my = height(mx, mz) - 0.128;
  const yaw = -0.276 + 0.143 * c[2];
  const shale = metal(0x27435e, 0.44);
  b.at(mx, my, mz, [0, yaw, 0], () => {
    b.cyl(brick, 0, 0.647, 0, 1.321, 1.529, null, 40, 0.886);
    b.cyl(cream, 0, 2.655, 0, 1.169, 2.646, null, 40, 0.689);
    for (let j = 0; j < 6; j++)
      b.ring(j % 2 ? brick : stone(0xb95c40), 0, 0.161 + j * 0.203, 0, 1.306 - j * 0.022, 0.027, [RIGHT], 54);
    b.cyl(dark, 0, 1.396, 0, 1.595, 0.135, null, 36);
    b.ring(cream, 0, 1.48, 0, 1.571, 0.051, [RIGHT], 52);
    b.ring(dark, 0, 1.894, 0, 1.529, 0.038, [RIGHT], 52);
    b.ring(dark, 0, 1.735, 0, 1.529, 0.022, [RIGHT], 52);
    for (let j = 0; j < 26; j++)
      b.at(0, 0, 0, [0, (j * TAU) / 26, 0], () => {
        b.cyl(dark, 0, 1.669, 1.522, 0.029, 0.534, null, 6);
        if (j % 2 === 1) b.rod(dark, [0, 0.738, 1.213], [0, 1.337, 1.473], 0.043);
      });
    for (let j = 0; j < 9; j++)
      b.at(0, 0, 0, [0, (TAU * j) / 9, 0], () => {
        for (let step = 0; step < 2; step++) {
          const y = 2.36 + step * 0.968,
            z = 1.055 - 0.128 * step;
          const w = 0.37 - 0.091 * step;
          b.at(0, y, z, [-0.143, 0, 0], () => {
            b.soft(0xffcf9d, 0, 0, 0, w + 0.142, w + 0.262, 0.093);
            b.box(blue, 0, 0, 0.059, w, w + 0.16, 0.075);
            b.box(lit(0xffba5f, 0.748, 0.249 + j), 0, 0, 0.093, w * 0.747, w + 0.035, 0.018);
            for (let s of [-1, 1])
              b.box(blue, s * w * 0.65, 0, 0.067, 0.078, w + 0.145, 0.041, [0, s * 0.245, 0]);
            b.box(blue, 0, 0, 0.118, w, 0.037, 0.029);
            b.box(blue, 0, 0, 0.118, 0.032, w + 0.106, 0.029);
          });
        }
      });
    b.soft(cream, 0, 0.528, 1.219, 0.777, 1.145, 0.294);
    b.soft(blue, 0, 0.467, 1.281, 0.603, 1.017, 0.234);
    b.ball(gold, 0.153, 0.486, 1.408, 0.048);
    for (let j = 0; j < 6; j++) {
      const h = j / 6;
      b.cyl(j % 2 ? shale : blue, 0, 4.029 + j * 0.127, 0, 1.077 * (1 - h * h), 0.215, null, 24, 0.844);
    }
    b.ring(dark, 0, 3.945, 0, 1.074, 0.073, [RIGHT], 56);
    b.ball(gold, 0, 4.791, 0, 0.107);
    b.cyl(brass, 0, 5.016, 0, 0.026, 0.426);
    b.at(0, 5.169, 0, [0, 0.261], () =>
      b.polygon(
        wood(0xcb2c3c),
        [
          [0, 0],
          [0.624, -0.172],
          [0, -0.31],
        ],
        0,
        0.056,
        0.009
      )
    );
    b.cyl(dark, 0, 3.808, 1.127, 0.112, 1.761, [RIGHT], 14);
  });
  const sails = new Parts(w),
    m = w.models.nets.meadow.sample(rng, 0.22);
  for (let j = 0; j < 4; j++)
    sails.at(0, 0, 0, [0, 0, j * RIGHT], () => {
      sails.rod(dark, [0, 0, 0], [0, 2.981, 0], 0.077, 8, 0.469);
      for (const s of [-1, 1])
        sails.rod(dark, [s * 0.214, 0.726, 0.043 * s], [s * 0.302, 2.898, 0.054 * s], 0.034, 5, 0.623);
      for (let i = 0; i <= 12; i++) {
        const u = i / 12,
          y = 0.736 + u * 2.173,
          d = 0.215 + 0.085 * u;
        sails.rod(dark, [-d, y, -0.052], [d, y, 0.056], 0.027, 6);
        if (i === 12 || i === 0) continue;
        const p = i === 11 ? wood(0xc64236) : 0xffedc4;
        sails.box(p, 0.024, y + 0.088, 0.014, d * 1.712, 0.161, 0.027, [0, -0.181, 0]);
        if (i % 2 === 1) sails.rod(dark, [-d, y, -0.097], [d + 0.017, y + 0.315, 0.046], 0.014, 4);
      }
      sails.box(blue, 0, 2.971, 0, 0.633, 0.106, 0.101, [0, -0.176, 0]);
    });
  sails.cyl(blue, 0, 0, 0.069, 0.271, 0.387, [RIGHT], 18);
  sails.cyl(gold, 0, 0, 0.288, 0.206, 0.079, [RIGHT], 18);
  sails.ball(0xba2b33, 0, 0, 0.34, 0.121);
  const root = new T.Group();
  w.scene.add(root);
  root.position.set(mx + sin(yaw) * 1.845, my + 3.808, mz + cos(yaw) * 1.845);
  root.rotation.y = yaw;
  const rotor = sails.bake(root);
  let speed = 0.311 + 0.092 * m[5],
    angle = rng() * TAU;
  w.simulations.push((dt, air) => {
    const d = w.movement.pose;
    const target =
      0.332 + 0.123 * d[9] + 0.187 * air.level + 0.281 * air.accent.body + 0.122 * Math.abs(air.wind);
    speed = mix(speed, target, 1 - Math.exp(-1.327 * dt));
    angle -= dt * speed;
  });
  w.updates.push(() => {
    rotor.rotation.z = angle;
  });
}

function orchard(w, b, rng, palette) {
  const tone = [0x367530, 0x689639, 0x25594a, 0x628b2b];
  const orchard = () => w.models.nets.meadow.sample(rng, 0.217);
  const blossom = () => w.models.nets.nectar.sample(rng, 0.218);
  for (let j = 0; j < 132; j++) {
    const a = orchard();
    const x = rng() * 56 - 28,
      z = -7.415 - rng() * 18;
    const y = height(x, z),
      r = 0.961 + 0.514 * a[0];
    b.cyl(dark, x, y + 0.723 * r, z, 0.131 * r, 1.683 * r, null, 7, 0.72);
    const tint = w.holiday.phase === 'autumn' ? (j % 2 ? palette.blossom : palette.canopy) : tone[j % 4];
    b.ball(tint, x, y + 1.816 * r, z, r * 0.711, r * 1.214, r * 0.718, [0, 0, 0.117 * a[1]], 9);
    for (let k = 0; k < 4; k++) {
      const t = (TAU * k) / 4 + 3.12 * a[4];
      b.ball(
        tint,
        x + 0.571 * r * cos(t),
        y + (1.426 + 0.339 * a[2 + k]) * r,
        z + 0.54 * r * sin(t),
        r * 0.501,
        r * 0.599,
        r * 0.472,
        null,
        7
      );
    }
  }
  const x = -6.697,
    z = -0.277,
    y = height(x, z);
  b.rod(dark, [x, y - 0.321, z], [x + 0.24, y + 1.451, z], 0.492, 12, 0.681);
  b.rod(dark, [x + 0.216, y + 1.238, z], [x + 0.789, y + 2.461, z - 0.192], 0.358, 12, 0.777);
  b.rod(dark, [x + 0.776, y + 2.357, z - 0.192], [x + 0.181, y + 5.838, z - 0.824], 0.297, 12, 0.331);
  for (let j = 0; j < 6; j++)
    b.rod(dark, [x, y + 0.637, z], [x + 0.973 * cos(j), y - 0.16, z + 0.946 * sin(j)], 0.234, 7, 0.137);
  for (let j = 0; j < 14; j++) {
    const a = orchard();
    const first = [x + 0.485, y + 1.872 + 0.411 * a[3], z - 0.08];
    const fork = [x + 0.819 + 2.04 * a[0], y + 4.23 + 1.395 * a[2], z + 1.461 * a[4]];
    if (fork[0] > -4.134) fork[1] += 1.328;
    b.rod(dark, first, fork, 0.146, 7, 0.47);
    for (let k = 0; k < 4; k++) {
      const c = blossom();
      const tip = [fork[0] + 1.667 * c[3], fork[1] + 0.891 + 0.77 * c[1], fork[2] + 1.143 * c[4]];
      b.rod(dark, fork, tip, 0.077, 7, 0.31);
      b.ball(palette.canopy, ...tip, 0.563, 0.374, 0.58, null, 9);
      b.rod(dark, tip, [tip[0] - 0.433 * c[0], tip[1] - 0.61, tip[2]], 0.032, 6, 0.043);
      for (let m = 0; m < 48; m++) {
        const p = blossom();
        const dx = tip[0] + 0.794 * p[5],
          dy = tip[1] + 0.553 * p[3],
          dz = tip[2] + 0.772 * p[0];
        const r = 0.171 + 0.087 * p[1];
        b.ball(
          m % 4 ? (p[4] > 0.333 ? palette.canopy : palette.blossom) : palette.petal,
          dx,
          dy,
          dz,
          r,
          r * 0.764,
          r,
          null,
          7
        );
      }
    }
  }
  for (let j = 0; j < 13; j++) {
    const x = -13.6 + j * 1.049,
      z = -3.2 - 0.412 * sin(j * 0.65);
    const p = height(x, z);
    b.soft(wood(0xac6c41), x, p + 0.312, z, 0.119, 0.774, 0.119);
    if (j === 12) continue;
    const next = -3.2 - 0.412 * sin((j + 1) * 0.65);
    for (const h of [0.244, 0.525])
      b.rod(wood(0xbd8351), [x, p + h, z], [x + 1.049, height(x + 1.049, next) + h, next], 0.053, 6);
  }
}

// Wings fold in three dimensions around the body. Each insect has its
// own flower, lift and wingbeat. A high note can start a new flight.
function butterflies(w, rng, perches) {
  const place = [],
    flap = [];
  const count = w.special ? 57 : 32;
  for (let j = 0; j < count; j++) {
    const p = w.models.nets.monarch.sample(rng, 0.173);
    const root = perches[Math.floor(rng() * perches.length)];
    place.push(...root, rng() * TAU);
    flap.push(p[0], p[1], p[4], p[7]);
  }
  const base = new T.PlaneGeometry(2, 2, 16, 4);
  const g = instances(base, count, { home: [place, 4], flight: [flap, 4] });
  const m = shader(
    w.uniforms,
    /* glsl */ `
    ${particleInputs}
    uniform int monarchRow;
    attribute vec4 home,flight;
    varying vec2 uvWing;
    varying vec3 dye;
    void main(){
      ivec2 cell=fieldCell(monarchRow,gl_InstanceID);
      vec4 a=texelFetch(neuralA,cell,0),b=texelFetch(neuralB,cell,0);
      float u=tempo*(.51+.169*flight.y)+home.w;
      float ascent=.5+.5*sin(u+.26*a.z);
      float f=smoothstep(.14,.684,ascent+.086*sound.z+.084*lift);
      vec3 p=home.xyz;
      vec3 wingbeat=chordAt(f,.057*home.x+.036*home.z);
      p.y+=.28*wingbeat.x*f;
      p.x+=f*(.31*wingbeat.y+sin(1.277*u+flight.w)*1.117+.731*b.x);
      p.z+=f*(cos(1.687*u+home.w)*.793+.668*b.w);
      p.y+=.192+f*(1.49+.971*sin(u)+.794*a.z+.263*action.y+.213*lift);
      float size=(.106+.036*flight.x+.017*a.x)*(.71+.32*f);
      float wing=tempo*(23.283+3.977*flight.y)+home.w*4.+.514*a.y;
      float bend=.677+.49*wingbeat.z+(.297+.447*f)*sin(wing);
      vec3 local=vec3(position.xy,0.)*size;
      local.x=position.x*size*cos(bend);
      local.z=abs(position.x)*size*sin(bend);
      local.yz=rot(-.31+.571*b.y)*local.yz;
      local.xy=rot(.397*sin(u*2.)+.638*flight.w)*local.xy;
      local.xz=rot(.41*cos(u)+.361*b.z)*local.xz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p+local,1.);
      uvWing=position.xy;
      dye=flight.z<-.271?vec3(.064,.399,.977):flight.z>.42?vec3(.965,.616,.062):vec3(1.,.212,.013);
      dye*=shimmer(crest(.5+.125*p.x));
    }
  `,
    /* glsl */ `
    varying vec2 uvWing;
    varying vec3 dye;
    void main(){
      vec2 p=vec2(abs(uvWing.x),uvWing.y);
      float a=length(vec2((p.x-.524)*1.926,(p.y-p.x*.531-.102)*2.271));
      float b=length((p-vec2(.373,-.326))*vec2(2.656,2.483));
      float r=min(a,b);
      if(r>1. || abs(p.y)>.923)discard;
      float k=atan(p.y,p.x);
      float veins=smoothstep(.03,.168,abs(sin(10.58*k)));
      vec3 c=mix(vec3(.013,.006,.014),dye*(.873+.33*p.y),veins*(1.-smoothstep(.678,.815,r))*smoothstep(.048,.083,p.x));
      float dots=1.-smoothstep(.018,.088,abs(r-.841)+.058*abs(cos(32.*k)));
      gl_FragColor=vec4(c+dots*vec3(.976,.884,.621),1.);
    }
  `,
    { side: T.DoubleSide }
  );
  w.scene.add(noCull(g, m));
}
// A flower that wants to fly. Pollen draws up into one great crocus, its
// petals open flat, and the generator of the flower turns into the generator
// of a butterfly. It beats its wings, climbs, and is blown away as petals.
function metamorphosis(w) {
  figures(w, ['crocus', 'butterfly']);
  const x = -0.95,
    z = 2.3;
  interlude(w, { first: 12, rest: 16, rise: 2.2, hold: 6.2, fall: 2 });
  scatter(
    w,
    6600,
    /* glsl */ `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,999.);}
    else{
      const vec3 root=vec3(${x},${(height(x, z) + 0.02).toFixed(3)},${z});
      // The last ones draw the dark lines, on top of the colour.
      float line=step(4299.5,id),t=omen.y;
      float go=max(t>8.4?1.-omen.x:0.,smoothstep(0.,.35,hush));
      vec3 dice=fract((id+1.)*vec3(.61803,.75488,.56984));
      float turnover=smoothstep(3.7,5.5,t-.4*dice.x);
      vec2 q=dreamWalk(0,1,id,.4*clock,turnover);
      // The figure is an outline. Shrunk towards the middle of its own wing
      // it becomes a wing.
      vec2 wing=q.y>-.04?vec2(sign(q.x)*.33,.27):vec2(sign(q.x)*.27,-.3);
      q=mix(q,mix(wing,q,mix(sqrt(dice.y),1.,line)),turnover*step(.09,abs(q.x)));
      float fly=smoothstep(5.1,6.2,t),up=max(0.,t-5.3);
      // It holds its wings open for a moment, then beats them.
      float beat=mix(.12,.5+.62*sin(8.4*up),fly);
      vec2 flat_=q*mix(1.42,1.16,turnover);
      vec3 v=vec3(flat_.x*mix(1.,cos(beat),turnover),flat_.y,abs(flat_.x)*sin(beat)*turnover);
      v.x+=(1.-turnover)*.06*sin(1.3*clock)*(q.y+1.);
      v.yz=turn(-.42*fly)*v.yz;
      v.xy=turn(.24*fly*sin(1.4*up))*v.xy;
      vec3 rest=root+vec3(0.,1.42,0.)+v;
      rest+=fly*vec3(.8*sin(1.1*up),.8*up+.11*sin(8.4*up-1.2),-.25*up);
      float lag=.42*(.5+.5*q.y)+.12*dice.y;
      float here=smoothstep(lag,lag+.46,t/2.3);
      vec2 round_=sqrt(dice.x)*vec2(cos(tau*dice.y),sin(tau*dice.y));
      vec3 far=root+vec3(3.4*round_.x,.15+.6*dice.z,1.3*round_.y);
      p=mix(far,rest,here)+sin(pi*here)*vec3(.35*sin(4.*here+id),.3*dice.z,0.);
      // The wind of the mill takes it apart.
      p+=go*vec3(1.4*dice.x+.4*sin(6.*go+id),.6*(dice.y-.4)-.7*go*dice.z,1.2*(dice.z-.5));
      float cup=smoothstep(-.13,-.06,q.y);
      vec3 petal=mix(vec3(.23,.05,.62),vec3(.68,.36,1.),smoothstep(-.1,.95,q.y+.35*(dice.x-.5)));
      float heart=bell(9.*q.x)*smoothstep(.05,.2,q.y)*smoothstep(.74,.6,q.y)*step(.45,dice.z);
      petal=mix(petal,vec3(1.,.42,.02),heart);
      vec3 flower=mix(mix(vec3(.03,.16,.05),vec3(.16,.48,.13),dice.y),petal,cup);
      vec3 scale=mix(vec3(1.,.66,.07),vec3(1.,.2,.012),smoothstep(.1,.85,abs(q.x)+.3*(dice.z-.5)));
      // The dark lines come last, once the wings are whole.
      scale=mix(scale,vec3(.03,.012,.03),max(line,step(abs(q.x),.09))*step(.12,dice.x)*smoothstep(.72,1.,turnover));
      paint=mix(flower,scale,smoothstep(.3,.9,turnover))*(.94+.3*strike.x+.12*sin(3.*clock+id));
      size=(.025+.017*dice.z)*(1.-.25*line)*(1.+.35*go);
      alpha=smoothstep(0.,.2,omen.x)*mix(.35+.4*step(.6,dice.z),1.,here)*(1.-smoothstep(.55,1.,go));
    }
  `,
    {
      points: true,
      glow: false,
      order: 13,
      code: `uniform float hush;\n${dreamGLSL}`,
      fragment: 'gl_FragColor=vec4(paint*(1.06-.22*st.y),alpha*(1.-smoothstep(.62,1.,length(st))));',
    }
  );
}

export function equinox(models, seed, showTitle, edition) {
  const w = stage(models, seed, edition, {
    sky: 0xa4bded,
    fill: 0x786996,
    light: 0xffd38c,
    dir: [-0.74, 0.686, 0.46],
    fog: 0xb3c4d1,
    fade: [13.61, 28.87],
  });
  const palette = palettes[edition.phase] || palettes.spring;
  w.uniforms.villageRow = w.uniforms.nectarRow;
  const rng = random(seed ^ 0x810be);
  const rainbow = atmosphere(w, {
    top: palette.high,
    mid: palette.middle,
    edge: palette.edge,
    disc: 0xffe8ba,
    sun: [-0.115, 0.239, -1],
    radius: 0.043,
    intensity: 1.597,
    clouds: 0.86,
  });
  const perches = meadow(w, rng, palette);
  const b = new Parts(w, seed);
  orchard(w, b, rng, palette);
  mill(w, b, rng);
  b.bake();
  butterflies(w, rng, perches);
  metamorphosis(w);
  flutter(w, 'nectar', {
    kind: 'petal',
    count: edition.phase === 'summer' ? 236 : 581,
    extent: [22, 11, 18, 2.33],
    center: [0, 4, -2],
    palette: [palette.petal, palette.blossom, 0xffe9b6],
    size: edition.phase === 'autumn' ? 0.081 : 0.054,
    rate: 0.814,
  });
  flutter(w, 'meadow', {
    kind: 'down',
    count: 837,
    extent: [23, 6, 10, 1.53],
    center: [0, 2, 2],
    palette: [0xfce9af, 0xffe088, 0xffedd2],
    rate: 0.444,
    size: 0.027,
    light: 1.43,
  });
  const spring = w.special ? constellation(w, 'monarch', { a: 0xff990e, b: 0xffe196, radius: 0.042 }) : null;
  const write = titles(
    w,
    w.special
      ? [
          ['In full', 'Bloom'],
          ['Here comes', 'the Sun'],
          ['Welcome', 'Spring'],
          ['Wings on', 'the Wind'],
          ['Out of', 'the Blue'],
        ]
      : [
          ['Soon in', 'Bloom'],
          ['A little', 'Sunshine'],
          ['Hello', 'Spring'],
          ['Ready to', 'Grow'],
          ['A change', 'in the Air'],
        ],
    { side: -1, y: 0.613, width: 0.448 }
  );
  w.exposure = 0.817;
  w.bloom = 0.083;
  w.perch = lane(w, { at: 0.17, tall: 0.146, side: 1 });
  w.updates.push((t) => {
    const { tempo, pose: d, phase } = w.movement;
    const balance = write(t);
    const view = travel(w, t);
    const yaw = d[4] * 0.152 + 0.083 * sin(t * 0.18) + 0.268 * view.side;
    const dist = 14.041 + 0.466 * d[6] - 3.672 * view.close;
    const y = Math.max(1.639, 3.049 + 1.22 * d[5] + 0.291 * sin(0.158 * t) + 2.738 * view.rise);
    frame(
      w,
      [dist * sin(yaw), y, dist * cos(yaw) - 1.24],
      [0.466 + 0.431 * d[7] + 1.348 * view.close, 3.331 + 0.125 * d[8] - 0.318 * view.close, -1.24],
      43.876 + 0.642 * d[7],
      -0.049 * balance,
      1.51
    );
    w.focus = dist - 2.526;
    w.aperture = 1.819;
    if (spring) {
      const k =
        smooth(2.1, 7.14, tempo) *
        (1 - smooth(7.14, 15.31, tempo) * (0.538 - 0.273 * sin(tempo * 0.261) - 0.178 * d[8]));
      rainbow.value = 0.386 * k;
      const flight = smooth(0.487, 0.679, phase) * (1 - smooth(0.758, 0.891, phase));
      const active = flight * (1 - 0.98 * balance) * (1 - w.uniforms.omen.value.x);
      spring.position.set(
        -2.538 + 1.291 * sin(tempo * 0.73),
        2.822 + 0.507 * cos(0.662 * tempo),
        0.716 + 0.929 * sin(tempo * 0.573)
      );
      spring.scale.setScalar(0.857 + 0.126 * d[8]);
      spring.rotation.set(-0.185 + 0.157 * d[5], 0.416 * d[4], 0.457 * sin(tempo * 1.716));
      spring.material.uniforms.visibility.value = active;
      spring.visible = active > 0.03;
    }
  });
  w.hero = () => onSky(w, -0.115, 0.239, 0.046);
  return w;
}
