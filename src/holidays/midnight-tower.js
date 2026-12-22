import * as T from 'three';
import { Parts, RIGHT, PI, gold, lit, metal, stone } from '../craft.js';
import { lamp } from '../lighting.js';
import { TAU, clamp, mix, smooth } from '../random.js';
import { noiseGLSL, solidFragment, solidVertex } from '../shaders.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { scatter } from '../radio/stage.js';
import { burstsGLSL } from './midnight-shells.js';

const { sin, cos } = Math;
const limestone = stone(0xb7ab9f),
  carved = stone(0xd3c4b0),
  shade = stone(0x5c5a70),
  slate = stone(0x5d7fa6),
  copper = metal(0xd9844b, 0.72),
  goldLeaf = metal(0xffbe61, 0.82),
  ink = metal(0x10131f, 0.3);
const sides = [-1, 1];
export const dial = { y: 5.42, radius: 1.06 };

// Where it stands, and where it becomes the first shell of the year.
export const stand = [-6.35, 0, 0];
export const apex = [-0.7, 11.3, -10.4];
const climb = 2.9,
  wait = 0.75;
export const breaks = wait + climb;

// The way up, as seconds since midnight. The sparks know the same formula.
function way(z, out) {
  const s = clamp((z - wait) / climb),
    u = s ** 2.3,
    over = smooth(0.42, 1.06, s) / 0.975;
  out[0] = mix(stand[0], apex[0], over);
  out[1] = u * (apex[1] - 4.2);
  out[2] = mix(stand[2], apex[2], u);
  return out;
}
const wayGLSL = /* glsl */ `
uniform float since;
vec3 wayUp(float z){
  float s=clamp((z-${wait})/${climb.toFixed(2)},0.,1.),u=pow(s,2.3),over=smoothstep(.42,1.06,s)/.975;
  return vec3(mix(${stand[0].toFixed(3)},${apex[0].toFixed(3)},over),u*${(apex[1] - 4.2).toFixed(3)},${apex[2].toFixed(3)}*u);
}
`;

// The clock tower of the harbour. It always had fins; nobody asked why.
export function tower(w) {
  const { uniforms: u } = w;
  const grown = uniform(20),
    since = uniform(-99);
  u.since = since;
  // It is built again from the ground up, with a glowing edge.
  const skin = Object.assign(Object.create(w), {
    material: shader(
      { ...u, grown },
      solidVertex,
      solidFragment
        .replace(
          'void main(){',
          `uniform float grown;\n${burstsGLSL}\nvoid main(){\n  float hem=grown-pos.y+.35*(noise(pos.xz*7.+pos.y*3.)-.5);\n  if(hem<0.)discard;`,
        )
        // It stands in the light of its own town: lamps at its feet, night above.
        .replace(
          'vec3 outColor=base*diffuse;',
          `diffuse=diffuse*.34+(vec3(.95,.52,.27)*exp(-.5*max(0.,pos.y-.4))+vec3(.17,.13,.12))*(.3+.7*max(0.,n.z));
  vec3 outColor=base*diffuse;`,
        )
        .replace(
          'gl_FragColor=vec4(mix(',
          'outColor+=base*burstLight(pos,n)*.9+vec3(1.,.5,.13)*3.*exp(-7.*hem)*step(grown,14.);\n  gl_FragColor=vec4(mix(',
        ),
    ),
  });
  const plinth = new Parts(w);
  plinth.at(...stand, null, () => {
    for (let i = 0; i < 3; i++) {
      const wide = 3.7 - i * 0.36,
        deep = 3 - i * 0.34;
      plinth.box(stone(0x2c2c44), 0, i * 0.2 + 0.05, 0, wide, 0.22, deep);
      plinth.box(goldLeaf, 0, i * 0.2 + 0.15, 0, wide + 0.02, 0.035, deep + 0.02);
    }
    for (const s of sides)
      for (let i = 0; i < 4; i++)
        plinth.lamp(s * (0.55 + 0.45 * i), 0.36, 1.62, 0.04, 0xffb35c, 2.6, 7, 0.3 + i);
  });
  plinth.bake();
  const rocket = new T.Group();
  w.scene.add(rocket);
  const b = new Parts(skin),
    cy = dial.y,
    hands = [];
  b.box(shade, 0, 2.4, 0, 1.62, 4.1, 1.5);
  // Three tall lancets on every floor, between slim piers.
  for (let i = 0; i < 4; i++) b.soft(limestone, -0.75 + 0.5 * i, 2.35, 0.76, 0.16, 3.9, 0.24, null, 0.06);
  for (const [f, y] of [1.02, 2.2, 3.38].entries()) {
    for (let i = -1; i <= 1; i++) {
      const paint = lit(
        (f + i) % 2 ? 0xffb765 : 0xffc987,
        0.95 + 0.25 * b.random(),
        0.18 + 3.25 * i + f,
        f % 2 ? lamp.steady : lamp.house,
      );
      b.box(paint, 0.5 * i, y, 0.76, 0.2, 0.74, 0.02);
      b.cyl(paint, 0.5 * i, y + 0.37, 0.76, 0.1, 0.02, [RIGHT], 16);
      b.box(shade, 0.5 * i, y, 0.775, 0.026, 0.95, 0.03);
      b.ring(carved, 0.5 * i, y + 0.37, 0.78, 0.135, 0.03, null, 20);
    }
    b.soft(carved, 0, y + 0.66, 0, 1.84, 0.09, 1.76, null, 0.04);
  }
  for (const s of sides) {
    // Corner piers run up into pinnacles.
    b.soft(limestone, s * 0.9, 2.42, 0.7, 0.22, 4.2, 0.3, null, 0.05);
    b.soft(limestone, s * 1.24, cy, 0.86, 0.28, 2.5, 0.4, null, 0.05);
    b.cyl(slate, s * 1.24, cy + 1.7, 0.86, 0.2, 0.92, [0, PI / 4], 4, 0.03);
    b.ball(goldLeaf, s * 1.24, cy + 2.2, 0.86, 0.055);
    b.lamp(s * 1.24, cy + 1.2, 1.08, 0.035, 0xffc677, 2.2, 5, 0.24 + s);
  }
  // The stage of the clock stands out on a cornice.
  b.soft(carved, 0, 4.3, 0, 2.56, 0.16, 2.3, null, 0.05);
  b.box(limestone, 0, cy, 0, 2.36, 2.3, 2.1);
  b.soft(carved, 0, 6.6, 0, 2.72, 0.16, 2.5, null, 0.05);
  b.box(goldLeaf, 0, 6.7, 0, 2.6, 0.045, 2.4);
  // The belfry, with light behind its arches.
  b.box(shade, 0, 7.12, -0.1, 1.5, 0.86, 1.4);
  for (let i = 0; i < 4; i++) b.soft(limestone, -0.78 + 0.52 * i, 7.12, 0.72, 0.15, 0.88, 0.2, null, 0.05);
  for (let i = -1; i <= 1; i++) {
    b.box(lit(0xffb35c, 1.25), 0.52 * i, 7.02, 0.62, 0.36, 0.56, 0.02);
    b.cyl(lit(0xffb35c, 1.25), 0.52 * i, 7.3, 0.62, 0.18, 0.02, [RIGHT], 16);
  }
  b.soft(carved, 0, 7.6, 0, 1.84, 0.13, 1.84, null, 0.05);
  // A steep roof with gilded ribs, and the star of the town on top.
  b.cyl(slate, 0, 8.45, 0, 1.18, 1.62, [0, PI / 4], 4, 0.06);
  for (const x of sides) {
    b.rod(goldLeaf, [0.835 * x, 7.66, 0.835], [0.055 * x, 9.26, 0.055], 0.024, 6);
    for (let k = 0; k < 4; k++) {
      const u = (k + 0.7) / 4.4;
      b.lamp(0.835 * x * (1 - u), 7.66 + 1.6 * u, 0.85 * (1 - u) + 0.03, 0.022, 0xffd390, 2.4, 5, k + x);
    }
  }
  b.box(limestone, 0, 7.98, 0.72, 0.34, 0.5, 0.3);
  b.box(lit(0xffc987, 1.1), 0, 7.96, 0.88, 0.17, 0.3, 0.02);
  b.cyl(goldLeaf, 0, 9.42, 0, 0.035, 0.5, null, 8, 0.3);
  b.lamp(0, 9.68, 0, 0.075, 0xffebbc, 3.6, 8.2, 0.52, 0.36);

  // The dial is milk glass with the light behind it.
  const z = 1.08;
  b.cyl(goldLeaf, 0, cy, z, dial.radius + 0.12, 0.1, [RIGHT], 72);
  b.cyl(lit(0xffe3b4, 0.92), 0, cy, z + 0.05, dial.radius, 0.03, [RIGHT], 72);
  for (const [r, d] of [
    [dial.radius + 0.06, 0.045],
    [dial.radius * 0.97, 0.012],
    [dial.radius * 0.72, 0.009],
  ])
    b.ring(goldLeaf, 0, cy, z + 0.07, r, d, null, 72);
  for (let i = 0; i < 60; i++)
    b.at(0, cy, z + 0.08, [0, 0, (TAU * i) / 60], () => {
      const hour = i % 5 === 0;
      b.box(ink, 0, dial.radius * (hour ? 0.85 : 0.93), 0, hour ? 0.062 : 0.014, hour ? 0.2 : 0.05, 0.012);
    });
  for (const x of sides)
    for (const y of sides) b.ball(goldLeaf, 1.0 * x, cy + 1.0 * y, z - 0.02, 0.09, 0.09, 0.03);
  b.ball(goldLeaf, 0, cy, z + 0.19, 0.075);

  // Buttresses, and three bells under the floor that only show once it is up.
  for (const s of sides) {
    b.polygon(
      limestone,
      [
        [s * 0.95, 0.42],
        [s * 1.42, 0.42],
        [s * 1.42, 1.1],
        [s * 1.16, 2.3],
        [s * 0.95, 3.1],
      ],
      0.3,
      0.24,
      0.03,
    );
    b.rod(goldLeaf, [s * 1.42, 1.1, 0.44], [s * 1.16, 2.3, 0.44], 0.022);
    b.cyl(slate, s * 1.34, 1.5, 0.3, 0.12, 0.6, [0, PI / 4], 4, 0.05);
  }
  for (const x of [-0.56, 0, 0.56]) {
    b.cyl(copper, x, 0.12, 0, 0.36, 0.62, null, 24, 0.55);
    b.ring(gold, x, -0.18, 0, 0.36, 0.03, [RIGHT], 28);
  }
  const shell = b.bake(rocket);
  for (const [i, l] of [0.56, 0.88, 0.95].entries()) {
    const m = new Parts(skin);
    const r = [0.07, 0.046, 0.012][i];
    m.polygon(
      i === 2 ? lit(0xff3a2c, 1.4) : ink,
      [
        [-0.5 * r, -0.17],
        [0.5 * r, -0.17],
        [r, l * 0.7],
        [0, l],
        [-r, l * 0.7],
      ],
      0,
      0.016,
      0.004,
    );
    const hand = m.bake(rocket);
    hand.position.set(0, cy, z + 0.105 + i * 0.028);
    hands.push(hand);
  }
  const flame = flameOf(w, rocket);
  smoke(w);
  sparks(w);
  const at = [0, 0, 0],
    ahead = [0, 0, 0];
  return {
    group: rocket,
    // z is the time since midnight, `built` how much of the new one stands.
    pose(t, z, built, turns, strain) {
      since.value = z;
      const gone = z >= breaks && built <= 0;
      rocket.visible = !gone;
      grown.value = z < breaks || built >= 1 ? 20 : -0.3 + 10.6 * built;
      for (const part of shell.children) if (part.material !== skin.material) part.visible = grown.value > 14;
      const flying = z > 0 && z < breaks ? z : 0;
      way(flying, at);
      way(flying + 0.05, ahead);
      const shake = strain * 0.012 + (flying ? 0.03 * Math.exp(-0.8 * z) : 0);
      rocket.position.set(at[0] + shake * sin(71 * t), at[1], at[2]);
      rocket.rotation.z = flying > wait ? -0.5 * Math.atan2(ahead[0] - at[0], ahead[1] - at[1] + 0.03) : 0;
      flame.value = flying ? Math.min(1, z * 3) : 0;
      for (let i = 0; i < 3; i++) hands[i].rotation.z = -turns[i];
      return at;
    },
  };
}

export const flameGLSL = /* glsl */ `
${noiseGLSL}
uniform float clock;
// Three jets that run together into one. at.y grows down from the bells.
vec3 flame(vec2 at,float long_,float power){
  float v=at.y/(long_*power+.01);
  float wind=noise(vec2(at.x*2.2,at.y*1.1-clock*17.))-.5+.5*(noise(vec2(at.x*5.,at.y*2.4-clock*29.))-.5);
  float x=at.x+wind*(.15+.75*v);
  float apart=.85*smoothstep(.34,.0,v),wide=mix(.24,.62,smoothstep(0.,.5,v))*(1.-.45*v);
  float jet=exp(-sq(x/wide))+exp(-sq((x-apart)/wide))+exp(-sq((x+apart)/wide));
  float tail=smoothstep(1.,.25,v+.25*wind)*smoothstep(-.01,.02,v);
  float knots=.75+.5*pow(.5+.5*cos(at.y*5.2-.4*wind),3.)*exp(-2.5*v);
  float heat=jet*tail*knots*power;
  vec3 c=mix(vec3(1.,.17,.02),vec3(1.,.55,.12),sat(heat*1.1));
  c=mix(c,vec3(1.,.93,.75),smoothstep(.8,2.,heat));
  return c*heat*1.9;
}
`;

function flameOf(w, rocket) {
  const power = uniform(0);
  const mesh = noCull(
    new T.PlaneGeometry(4.4, 8.4),
    shader(
      { ...w.uniforms, power },
      /* glsl */ `
      varying vec2 at;
      void main(){at=vec2(position.x,4.2-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      /* glsl */ `
      ${flameGLSL}
      uniform float power;
      varying vec2 at;
      void main(){gl_FragColor=vec4(flame(at,8.4,power),1.);      }`,
      { ...additive, side: T.DoubleSide },
    ),
    18,
  );
  mesh.position.set(0, -4.35, 0.1);
  rocket.add(mesh);
  w.updates.push(() => (mesh.visible = power.value > 0.01));
  return power;
}

// It rolls out over the water, and hangs along the way it went.
function smoke(w) {
  const n = 96;
  const mesh = noCull(
    billboards(n, {}),
    shader(
      w.uniforms,
      /* glsl */ `
      ${wayGLSL}
      uniform float clock,windShift;
      varying vec2 st;
      varying vec3 at;
      varying vec4 look;
      float h1(float x){return fract(sin(x*91.17)*4391.37);}
      void main(){
        float id=float(gl_InstanceID),a=h1(id+1.),b=h1(id+2.7),c=h1(id+5.1);
        bool low=gl_InstanceID<60;
        float born=low?1.5*a*a:.8+2.75*(id-60.)/36.;
        float age=since-born;
        if(age<0.||age>10.){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 p;
        float size;
        if(low){
          float q=6.2832*b,go=1.-exp(-age*(.75+.5*c));
          p=vec3(${stand[0].toFixed(2)},.25,.3)+vec3(cos(q)*(2.+4.2*c),.1+.5*c+.10*age,sin(q)*(1.+1.2*c))*go;
          size=(.45+.85*c)*(.55+1.25*go);
        }else{
          p=wayUp(born)+vec3((a-.5)*.7,-.3,(b-.5)*.5);
          p+=vec3(.16*(a-.5)+.07*windShift,-.05,0.)*age;
          size=(.38+.4*c)*(.6+.5*sqrt(age));
        }
        vec4 eye=viewMatrix*vec4(p,1.);
        st=position.xy;
        eye.xy+=st*size;
        at=p;
        look=vec4(age,id,low?1.:.75,size);
        gl_Position=projectionMatrix*eye;
      }`,
      /* glsl */ `
      ${noiseGLSL}
      ${burstsGLSL}
      ${wayGLSL}
      uniform float clock;
      varying vec2 st;
      varying vec3 at;
      varying vec4 look;
      void main(){
        float r=length(st);
        if(r>1.)discard;
        vec2 q=st*1.5+look.y*3.7;
        float f=fbm(q+.10*clock)+.5*fbm(q*2.7-.13*clock);
        float a=smoothstep(.0,.6,(1.-r)*1.3+1.7*f-1.30)*smoothstep(1.,.45,r);
        a*=smoothstep(0.,.35,look.x)*(1.-smoothstep(2.6,7.6,look.x))*look.z*.6;
        vec3 n=normalize(vec3(st+.9*(vec2(f)-.72),.75));
        vec3 torch=wayUp(since)-vec3(0.,.8,0.)-at;
        float burning=step(0.,since)*step(since,${breaks.toFixed(2)});
        float fire=burning*(.3+max(0.,dot(n,normalize(torch))))/(1.+.13*dot(torch,torch));
        vec3 c=vec3(.040,.034,.075)*(.2+1.4*f)*(1.+.5*n.y);
        c+=vec3(1.,.42,.11)*fire*2.4;
        c+=burstLight(at,n)*.20;
        gl_FragColor=vec4(c,a);
      }`,
      { transparent: true, depthWrite: false },
    ),
    17,
  );
  w.scene.add(mesh);
  w.updates.push(() => {
    const z = w.uniforms.since.value;
    mesh.visible = z > 0 && z < 13.5;
  });
}

// Gold sparks pour from the bells and hang in the air as a trail.
function sparks(w) {
  scatter(
    w,
    2600,
    /* glsl */ `
    float a=fract(id*.61803),b=fract(id*.75488),c=fract(id*.56984);
    float born=.15+${(breaks - 0.15).toFixed(2)}*u,age=since-born,life=1.1+2.2*c;
    if(age<0.||age>life){size=0.;alpha=0.;p=vec3(0.,0.,999.);}
    else{
      vec3 way=wayUp(born);
      float q=tau*a;
      vec3 v=vec3(cos(q)*(.5+1.1*b),-2.6-2.4*c,sin(q)*.6);
      if(born<${(wait + 0.5).toFixed(2)})v=vec3(cos(q)*(1.5+4.*b),.4+2.2*c,sin(q)*1.5);
      float e=1.-exp(-2.2*age);
      p=way+vec3((a-.5)*1.5,.1,.2)+v*e/2.2-vec3(0.,.42*age*age,0.);
      p.y=max(p.y,.06);
      float k=age/life;
      paint=mix(vec3(1.,.86,.55),vec3(1.,.32,.05),sqrt(k))*(1.2+1.2*step(.5,fract(b*9.+clock*7.*a)));
      size=.040*(1.-.5*k);
      alpha=1.-k*k;
    }`,
    { points: true, order: 19, code: wayGLSL },
  );
}
