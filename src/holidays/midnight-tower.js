import * as T from 'three';
import { Parts, RIGHT, PI, gold, brass, lit, metal, stone } from '../craft.js';
import { lamp } from '../lighting.js';
import { TAU, clamp, mix, smooth } from '../random.js';
import { noiseGLSL, solidFragment, solidVertex } from '../shaders.js';
import { additive, billboards, noCull, shader, uniform } from '../world.js';
import { scatter } from '../radio/stage.js';
import { burstsGLSL } from './midnight-shells.js';

const { sin, cos } = Math;
const navy = metal(0x1b355e, 0.46),
  copper = metal(0xd9844b, 0.72),
  goldLeaf = metal(0xffbe61, 0.82);
const alabaster = stone(0xecc697),
  sides = [-1, 1];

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
        .replace(
          'gl_FragColor=vec4(mix(',
          'outColor+=base*burstLight(pos,n)*1.5+vec3(1.,.5,.13)*3.*exp(-7.*hem)*step(grown,14.);\n  gl_FragColor=vec4(mix(',
        ),
    ),
  });
  const plinth = new Parts(w);
  plinth.at(...stand, null, () => {
    for (let i = 0; i < 3; i++) {
      const wide = 4.5 - i * 0.4,
        deep = 3.2 - i * 0.34;
      plinth.box(stone(0x2e2946), 0, i * 0.2 + 0.05, 0, wide, 0.22, deep);
      plinth.box(copper, 0, i * 0.2 + 0.15, 0, wide + 0.02, 0.035, deep + 0.02);
    }
    for (const s of sides)
      for (let i = 0; i < 4; i++)
        plinth.lamp(s * (0.55 + 0.45 * i), 0.36, 1.62, 0.04, 0xffb35c, 2.6, 7, 0.3 + i);
  });
  plinth.bake();
  const rocket = new T.Group();
  w.scene.add(rocket);
  const b = new Parts(skin),
    cy = 5.52,
    z = 1,
    hands = [];
  b.box(stone(0x41315b), 0, 2.68, 0, 2.821, 4.88, 1.781);
  for (let i = -3; i <= 3; i++) {
    b.soft(i % 2 ? navy : alabaster, i * 0.382, 2.648, 0.915, 0.33, 3.259, 0.26);
    for (let j = 0; j < 5; j++) {
      b.box(
        lit(
          i % 2 === 0 ? 0xffb84f : 0xff833a,
          i % 2 === 0 ? 0.94 : 0.46,
          0.18 + i * 3.25 + j,
          (i + j) % 2 ? lamp.steady : lamp.house,
        ),
        i * 0.382,
        1.423 + 0.446 * j,
        1.05,
        0.144,
        0.289,
        0.028,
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
        0.037,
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
              0.017,
            );
          x += 0.163;
        }
      }
    });
  }
  b.cyl(copper, 0, cy, z + 0.535, 0.109, 0.396, [RIGHT], 24);
  b.ball(lit(0xffdea1, 2), 0, cy, z + 0.737, 0.073);

  // Fins, and three bells under the floor that only show once it is up.
  for (const s of sides) {
    b.polygon(
      copper,
      [
        [s * 1.36, 0.42],
        [s * 2.5, 0.42],
        [s * 2.5, 0.78],
        [s * 1.86, 2.05],
        [s * 1.5, 3.7],
        [s * 1.36, 3.7],
      ],
      0,
      0.24,
      0.03,
    );
    b.rod(gold, [s * 2.5, 0.62, 0.14], [s * 1.87, 2.05, 0.14], 0.035);
    b.rod(gold, [s * 1.87, 2.05, 0.14], [s * 1.5, 3.7, 0.14], 0.035);
  }
  for (const x of [-0.85, 0, 0.85]) {
    b.cyl(copper, x, 0.12, 0, 0.42, 0.62, null, 24, 0.55);
    b.ring(gold, x, -0.18, 0, 0.42, 0.035, [RIGHT], 28);
  }
  const shell = b.bake(rocket);
  for (const [i, l] of [0.937, 1.384, 1.622].entries()) {
    const m = new Parts(skin);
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
      0.006,
    );
    if (i < 2) m.ball(navy, 0, l * 0.59, 0.018, r * 0.43, 0.128, 0.02);
    else m.ring(p, 0, -0.249, 0, 0.063, 0.014, null, 14);
    const hand = m.bake(rocket);
    hand.position.set(0, cy, z + 0.478 + i * 0.063);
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
