import * as T from 'three';
import { Parts, RIGHT, gold, brass, metal, lit } from '../craft.js';
import { TAU } from '../random.js';
import { studio, backdrop, scatter, sheet, additive, lightLayers } from './stage.js';
import { heavens } from './sky.js';
import { figures, omens, dreamGLSL } from './dream.js';
import { clamp } from '../random.js';

const glide = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));

export function orrery(models, seed) {
  const w = studio(models, seed, 'orrery', {
    sky: 0xc2c9ee,
    fill: 0x162039,
    light: 0xffd99d,
    bloom: 0.095,
    exposure: 0.815,
  });
  w.palette([0x52d8e9, 0xff9121, 0xffdf99], [0x829bff, 0xffc789, 0xf07942]);
  backdrop(
    w,
    `${heavens}
    vec3 sky(vec3 ray,vec2 xy) {
      float rim=length(xy*vec2(.76,1.1));
      return heavens(ray)*.43+vec3(.013,.047,.075)*bell(.99*rim)
        +vec3(.024,.012,.008)*bell((xy.y+.6)*1.9);
    }`
  );
  const b = new Parts(w, seed),
    lapis = metal(0x112740, 0.53),
    copper = metal(0xc26545, 0.83);
  const dial = (p, r, y, thick) => b.ring(p, 0, y, 0, r, thick, [RIGHT], 112);
  // A turned plinth, astrolabe, and enamel hour scale under the ecliptic.
  b.lathe(
    brass,
    0,
    0,
    0,
    [
      [0, -2.8],
      [1.18, -2.8],
      [1.18, -2.48],
      [1.09, -2.45],
      [1, -2.33],
      [0.68, -2.29],
      [0.51, -2.16],
      [0.44, -1.78],
      [0.52, -1.69],
      [0.54, -1.64],
      [0, -1.64],
    ],
    64
  );
  for (let j = 0; j < 4; j++) dial(j % 2 ? lapis : gold, 1.13 - 0.25 * j, -2.47 + 0.095 * j, 0.04);
  b.cyl(lapis, 0, -1.61, 0, 1.54, 0.2, null, 80);
  for (const r of [0.2, 0.6, 0.93, 1.54, 2.97, 3.43, 3.64]) dial(gold, r, -1.49, 0.027);
  for (let i = 0; i < 144; i++) {
    const main = i % 12 === 0,
      half = i % 3 === 0;
    b.at(0, -1.49, 0, [0, (TAU * i) / 144], () => {
      b.box(
        main ? lit(0xffdda8, 1.2) : brass,
        0,
        0.004,
        3.42,
        main ? 0.05 : 0.023,
        0.032,
        main ? 0.39 : half ? 0.29 : 0.14
      );
      if (main) {
        b.rod(lapis, [0, -0.04, 1.38], [0, -0.04, 3.64], 0.056);
        b.rod(brass, [0, 0.005, 1.38], [0, 0.005, 3.12], 0.024);
        b.ball(lit(0x70f5ff, 1.39), 0, 0, 3.11, 0.082);
      }
    });
  }
  b.cyl(gold, 0, -0.91, 0, 0.118, 1.63);
  for (let j = 0; j < 8; j++)
    b.cyl(j % 2 ? lapis : copper, 0, -1.44 + j * 0.12, 0, 0.319 - 0.018 * j, 0.094, null, 36);
  b.ball(lit(0xffc56c, 2.82), 0, 0.16, 0, 0.585, 0.585, 0.585, null, 40);
  b.glow(0, 0.16, 0, 2.27, 0xffac32, 0.89, 0, 0.15);
  for (let j = 0; j < 15; j++) b.ring(gold, 0, 0.16, 0, 0.606, 0.009, [0, (Math.PI * j) / 15], 64);
  w.point(0, 0, 0.16, 0, 0xffb343, 0.77, 5.8);
  for (const s of [-1, 1]) {
    b.cyl(brass, 0, 0.16 + s * 0.65, 0, 0.118, 0.127);
    b.ball(gold, 0, 0.16 + s * 0.742, 0, 0.069);
  }
  const colors = [0xaac7dd, 0xe67545, 0x178bd9, 0xa83424, 0xfeb870, 0xf5dea5, 0x5fefe0, 0x3159b8];
  const planets = [];
  for (let j = 0; j < 8; j++) {
    const r = 1.12 + 0.414 * j + Math.max(0, j - 3) * 0.164;
    const a = w.sample(0),
      c = w.sample(1);
    dial(j % 2 ? metal(0x456178, 0.45) : metal(0x935334, 0.4), r, -0.97 + j * 0.078, 0.012);
    const radius = [0.113, 0.167, 0.196, 0.148, 0.342, 0.268, 0.205, 0.219][j];
    const h = 0.18 + 0.331 * a[3] + 0.12 * (j % 2),
      armY = -0.97 + 0.078 * j;
    const f = new Parts(w);
    f.rod(brass, [0, armY, 0], [r, armY, 0], 0.027);
    f.cyl(gold, r, armY, 0, 0.068, 0.11);
    f.rod(copper, [r, armY, 0], [r, h, 0], 0.021);
    f.cyl(gold, r, h - radius, 0, 0.084, 0.089);
    f.ball(metal(colors[j], 0.38), r, h, 0, radius, radius, radius, null, 32);
    f.at(r, h, 0, [0.23, 0.28, -0.33 + 0.1 * c[0]], () => {
      f.ring(gold, 0, 0, 0, radius + 0.002, 0.006, [RIGHT], 44);
      if (j === 5)
        for (let k = 0; k < 4; k++)
          f.ring(k % 2 ? copper : gold, 0, 0, 0, radius * (1.32 + k * 0.13), 0.016, [RIGHT], 48);
      if (j === 4 || j === 2) {
        f.rod(gold, [-radius, 0, 0], [-radius * 1.72, 0.08, 0], 0.011);
        f.ball(metal(0xe5e4e3), -radius * 1.72, 0.08, 0, 0.056);
      }
    });
    planets.push({
      g: f.bake(),
      trail: new T.Vector4(r, h, 0, 0.82 + 0.23 * c[7] + 0.18 * a[5]),
      angle: j * 2.4 + 0.47 * a[0] + 0.27 * c[3],
      speed: (0.79 + 0.18 * a[4]) / r ** 1.27,
    });
  }
  b.bake();
  for (let j = 0; j < 3; j++) {
    b.ring(j === 2 ? copper : gold, 0, 0, 0, 0.83 + 0.14 * j, 0.013, null, 64);
    b.ball(gold, 0.83 + 0.14 * j, 0, 0, 0.051);
    const arm = b.bake();
    arm.position.y = 0.16;
    w.updates.push(() => {
      arm.rotation.set(
        RIGHT +
          0.32 * Math.sin(w.time * 0.54 + j) +
          w.meter.values[4 * j] * 0.69 +
          0.19 * w.meter.response.punch[j] +
          0.41 * w.stroke.at(j, 0.15 + 0.26 * j),
        w.time * (0.75 - 0.197 * j),
        w.time * 0.46 + j * 2.09
      );
    });
  }
  // Trace the actual planetary gears. A traveling reflection crosses
  // each enamel track on a note while the planet keeps its own speed.
  w.uniforms.gears = { value: planets.map((p) => p.trail) };
  sheet(
    w,
    8,
    2,
    56,
    `
    vec4 gear=gears[idx];
    float lag=st.y;
    float angle=gear.z-lag*gear.w;
    float ribbon=(st.x-.5)*(.071+.031*B.z+.063*punch[idx%3]);
    float radius=gear.x+ribbon;
    float pluckGear=partAt(float(idx%3),lag,id*.125);
    p=vec3(radius*cos(angle),gear.y+.19*sin(pi*lag)*pluckGear,-radius*sin(angle));
    paint=mix(dye[0],dye[2],sat(.57+.42*A.w+.16*E.y));
    float light=bell(5.*sin(2.73*lag-.97*swift+F.z+.62*inflect.y));
    alpha=sq(1.-lag)*(.14+.24*lightBand(idx)+light*(.23+.52*lightLevel.y));
  `,
    { code: 'uniform vec4 gears[8];', material: additive }
  );
  scatter(
    w,
    5040,
    `
    int j=idx%8;
    float k=float(j),r=1.12+.414*k+max(0.,k-3.)*.164;
    float theta=.19*swift/r+tau*fract(id*.618)+.86*A.x+.33*D.z;
    vec3 gears=chordAt(k/7.,theta/tau);
    r+=.18*gears.y*sin(theta*2.);
    p=vec3(cos(theta)*r,-.97+.078*k+.21*gears.x+.12*gears.z*cos(7.*theta),sin(theta)*r);
    p.y+=.07*B.y+(.12+.18*E.z)*beat(j)+.057*C.x+(.12*punch.x+.086*inflect.w)*sin(theta+.82*k)+.19*wash.w*E.y;
    p.y+=.069*inflect.x*cos(3.*theta-1.76*swift+E.z);
    size=.039+.018*B.z+.013*F.x+.027*pluck[j];
    paint=mix(dye[0],dye[2],sat(.46+.55*A.w+.37*E.y));
    alpha=.079+.53*lightBand(j)+.34*crest(u)+.15*lightLevel.z;
  `
  );
  const limb = graduatedLimb(w, b, copper);
  const conjunction = alignment(w, planets);
  w.updates.push(() => {
    const v = w.movement.pose;
    planets.forEach(({ g, angle, speed, trail }, i) => {
      g.rotation.y = conjunction(
        i,
        angle +
          speed * w.time +
          0.029 * w.movement.resonance[i] +
          0.064 * w.movement.response.wash[1] * Math.cos(i)
      );
      trail.z = g.rotation.y;
    });
    const turn = w.time * 0.084 + 0.68 * v[4] + 0.077 * w.movement.response.reverb[0],
      incline = 0.414 + 0.22 * v[5] + 0.091 * Math.sin(0.27 * w.time);
    const r = 10.9 + 1.31 * v[6];
    w.view(
      [r * Math.sin(turn), r * Math.sin(incline) - 0.33, r * Math.cos(turn)],
      [0, -0.62 + 0.32 * v[7], 0],
      34,
      1.43
    );
    limb();
  });
  w.hero = () => ({ at: [0, 0.16, 0], radius: 0.61, turn: 0.75 * w.time });
  return w;
}

// A graduated arc of brass behind the outermost orbit, turned by its own
// gear so that it always lies opposite the audience. The title stands on it.
function graduatedLimb(w, b, copper) {
  const r = 5.06,
    y = -0.2,
    span = 2.36;
  const on = (k, radius, height) => {
    const a = span * (k - 0.5);
    return [radius * Math.sin(a), height, -radius * Math.cos(a)];
  };
  const arc = (radius, height, thick, paint) =>
    b.curve(
      paint,
      Array.from({ length: 25 }, (_, i) => on(i / 24, radius, height)),
      thick,
      false,
      96
    );
  arc(r, y, 0.03, gold);
  arc(r - 0.24, y - 0.03, 0.017, copper);
  for (let i = 0; i <= 72; i++) {
    const main = i % 6 === 0;
    b.rod(main ? gold : brass, on(i / 72, r, y), on(i / 72, r - (main ? 0.24 : 0.12), y - 0.02), main ? 0.014 : 0.008, 6);
  }
  // Struts down to the ring of the last planet, and a finial at each end.
  for (let i = 0; i <= 6; i++) b.rod(copper, on(i / 6, r, y), on(i / 6, 4.674, -0.424), 0.013, 6);
  for (const k of [0, 1]) b.ball(gold, ...on(k, r, y), 0.075);
  const arm = b.bake();
  const foot = new T.Vector3(),
    head = new T.Vector3();
  w.perch = (k) => {
    foot.set(...on(0.015 + 0.97 * k, r, y)).applyMatrix4(arm.matrixWorld);
    // Near the top of the frame the letters stay inside it.
    const room = 0.93 - head.copy(foot).project(w.camera).y;
    const unitUp = head.copy(foot).setY(foot.y + 1).project(w.camera).y + room - 0.93;
    head.copy(foot);
    head.y += Math.min(1.18, (1.32 * room) / Math.max(0.02, unitUp));
    return [foot, head];
  };
  return () => {
    const { x, z } = w.camera.position;
    arm.rotation.y = Math.atan2(x, z);
    arm.updateMatrixWorld();
  };
}

// At a peak of the music the gears race until all eight planets stand in one
// line. Light runs out along it, and the stars behind the machine close up
// into one of the old constellations: the winged horse, the next time the swan.
function alignment(w, planets) {
  figures(w, ['pegasus', 'cygnus']);
  const rise = 3,
    stay = 7,
    fall = 3;
  const omen = omens(w, { rest: 32, first: 13, rise, hold: stay, fall });
  const line = new Float64Array(planets.length),
    serial = new Float64Array(planets.length);
  sheet(
    w,
    1,
    96,
    1,
    /* glsl */ `
    if(omen.x<=0.)p=vec3(0.,0.,99.);
    else{
      // One wire of light through the middle of every planet.
      float at=st.x*8.-1.;
      int j=int(clamp(floor(at),0.,6.));
      vec4 a=gears[j],b=gears[j+1];
      float k=at-float(j);
      vec3 from=vec3(a.x*cos(a.z),a.y,-a.x*sin(a.z)),to=vec3(b.x*cos(b.z),b.y,-b.x*sin(b.z));
      if(at<0.){from=vec3(0.,.16,0.);to=vec3(gears[0].x*cos(gears[0].z),gears[0].y,-gears[0].x*sin(gears[0].z));k=at+1.;}
      p=mix(from,to,k);
      vec3 side=normalize(cross(to-from,cameraPosition-p));
      p+=side*(st.y-.5)*.3;
      float front=smoothstep(2.6,4.6,omen.y)*1.25;
      paint=mix(dye[2],vec3(1.,.95,.84),.5);
      alpha=omen.x*smoothstep(0.,.08,front-st.x)*(.55+.9*bell(9.*(st.x-front+.1))+.35*glintHit.x)*(1.-.4*st.x);
    }
  `,
    {
      code: 'uniform vec4 gears[8];uniform vec4 omen;',
      material: additive,
      order: 6,
      fragment: `
      float h=(st.y-.5)*2.;
      gl_FragColor=vec4(paint,alpha*(1.1*bell(11.*h)+.22*bell(2.7*h)));
    `,
    }
  );
  const sky = /* glsl */ `
    // A window of sky far behind the machine, left or right of the sun.
    vec3 firmament(vec2 q,float depth){
      vec3 x=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
      vec3 y=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
      vec3 z=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
      return cameraPosition-z*depth+x*q.x+y*q.y;
    }
    vec2 figureAt(int net,vec2 q){
      if(net==0){
        // The wing beats slowly from the shoulder.
        float w=smoothstep(.02,.5,q.y-.1)*(1.-smoothstep(.08,.24,q.x));
        q=mix(q,vec2(.14,.1)+turn(.2*sin(1.3*clock))*(q-vec2(.14,.1)),w);
        return q;
      }
      q.y*=1.-.2*(.5+.5*sin(1.4*clock))*smoothstep(.1,.5,abs(q.y));
      return turn(.32)*q;
    }
  `;
  const gather = /* glsl */ `
      int net=int(mod(omen.z+1.,2.));
      float side=mod(omen.z,2.)<.5?1.:-1.;
      float lag=.4*fract(id*.7548);
      float here=smoothstep(1.7+3.*lag,3.6+3.*lag,omen.y)*smoothstep(0.,.55,omen.x);
      vec2 home=vec2(side*7.,3.3);
      vec2 loose=(vec2(fract(id*.6180339),fract(id*.7548776))-.5)*vec2(30.,17.);
  `;
  const wide = { points: true, order: -50, code: dreamGLSL + sky };
  scatter(
    w,
    4200,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,1e3);}
    else{
      ${gather}
      vec2 q=figureAt(net,dream(net,latent(net,id,.35*clock)));
      p=firmament(mix(loose,home+q*3.5,here),24.);
      float hot=fract(id*.61803);
      size=.034*(.6+hot*hot)*(1.+1.4*glintHit.z);
      paint=mix(dye[0],mix(dye[2],vec3(1.),.6),hot);
      alpha=omen.x*here*(.46+.5*hot);
    }
  `,
    wide
  );
  // The named stars: few, bright, and they never leave their place.
  scatter(
    w,
    64,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,1e3);}
    else{
      ${gather}
      here=smoothstep(.4+2.*lag,2.7+2.*lag,omen.y)*smoothstep(0.,.55,omen.x);
      vec2 q=figureAt(net,dream(net,dreamRow(net,idx*32+7)));
      p=firmament(mix(loose,home+q*3.5,here),24.);
      float big=fract(id*.61803);
      size=(.13+.36*big*big*big)*(.85+.15*sin(3.*clock+id*2.4)+.8*glintHit.w);
      paint=mix(vec3(1.),mix(dye[0],dye[2],fract(id*.31)),.45);
      alpha=omen.x*(.5+.5*here);
    }
  `,
    { order: -49, code: dreamGLSL + sky, fragment: glimmer }
  );
  const total = rise + stay + fall;
  return (i, natural) => {
    const { x: presence, y: age, z: count } = omen.value;
    if (presence <= 0) return natural;
    if (serial[i] !== count) {
      // Take the shorter way round to the line, and stay on that side.
      const { x, z } = w.camera.position;
      const goal = Math.atan2(-z, x) + (count % 2 ? 0.62 : -0.62);
      line[i] = goal + TAU * Math.round((natural - goal) / TAU);
      serial[i] = count;
    }
    const q = glide(age / (1.9 + 0.16 * i)) * glide((total - age) / (fall - 0.1 * i));
    return natural + (line[i] - natural) * q;
  };
}
const pole = /* glsl */ `
  vec3 pole(){
    float tilt=.5*movement.y+.26*sin(swift*.12);
    return vec3(-sin(tilt),cos(tilt),0.);
  }
`;
// Two crossings of the accretion plane. Advancing the angular coordinate
// bends the far side above the shadow and reveals a smaller underside.
// This is an analytic lens effect, not a numerical relativistic integrator.
export function pulsar(models, seed) {
  const w = studio(models, seed, 'pulsar', { bloom: 0.138, exposure: 0.854 });
  w.palette([0xc11d12, 0xff9328, 0x8ad3ff], [0x7d22e0, 0xfc6254, 0x3bedff], [0xcb2e27, 0xffb454, 0x79a6ff]);
  serpent(w);
  const plane = 'uniform vec4 omen;' + pole;
  backdrop(
    w,
    `${heavens}
    ${plane}
    vec4 disc(float r, vec3 p, float shift){
      if(r>9.6 || r<1.84)return vec4(0.);
      float u=log(r), omega=2.72*swift/pow(r,.91);
      vec2 vel=turn(u*(4.3+.27*wash.y)-omega)*vec2(dot(p,vec3(pole().y,-pole().x,0.)),p.z);
      vec4 fil=fieldAt(neuralA,field1,16,vel*6.+u*vec2(11.,4.));
      vec4 tide=fieldAt(neuralB,field2,8,vec2(u*16.,swift*.8)+vel*1.45);
      float cloud=fbm(vel*5.+u*21.+.5*fil.xy+vec2(salt,3.*sin(u)));
      float distanceBand=sat((u-.68)/1.58);
      int ring=int(distanceBand*11.999);
      // Shear the gas inward around the shadow. Both direct and
      // lensed images meet the same wave at their point on the disc.
      vec3 shear=chordAt(1.-distanceBand,atan(vel.y,vel.x)/tau);
      float line=64.*u+.87*shear.x+.62*shear.y*tide.x+.59*shear.z*sin(11.*u)+.96*tide.x+2.*cloud+.36*fil.w+1.26*beat(ring)+.69*inflect.z+.54*punch.x*bell(3.41*sin(3.19*u-.63*swift));
      float bands=noise(vec2(.64*line+.73*tide.y,vel.x+salt))+
        .43*noise(vec2(1.7*line,vel.y*3.))+.24*noise(vec2(4.1*line,.4*fil.z));
      float Doppler=sat(.47+.65*shift+.074*movement.z+.13*wash.x);
      float heat=1.-smoothstep(1.97,9.3,r);
      float opacity=smoothstep(1.86,2.26,r)*(1.-smoothstep(5.14,9.45,r+.74*cloud+.32*tide.z));
      float intensity=(.22+1.21*cloud)*pow(bands+.035,2.7);
      vec3 gas=mix(dye[0]*.58,dye[1],heat*heat);
      gas=mix(gas,dye[2],pow(Doppler,4.)*.96);
      gas=mix(gas,vec3(1.,.92,.76),.54*heat*smoothstep(.44,1.94,intensity));
      // The serpent is made of this gas: while it lives the disc runs low.
      gas*=1.-.9*omen.x;
      return vec4(gas*(.09+intensity)*(.093+heat*heat*1.87)*(.54+1.41*Doppler)
        *shimmer(.66*pluck[ring]+.5*crest(distanceBand)),opacity);
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 z=normalize(cameraPosition), y=pole();
      float b=max(.002,length(cross(cameraPosition,ray)));
      vec3 transverse=ray-z*dot(ray,z);
      vec3 e=transverse/max(1.e-7,length(transverse));
      float phi=atan(max(.018,dot(z,y)),-dot(e,y));
      float delta=asin(min(.999,b/length(cameraPosition)));
      float shadow=1.37+.032*movement.x+.041*punch.y;
      float chord=smoothstep(shadow-.018,shadow+.026,b);
      float angle=1.12/max(.31,b-.56)+.33*exp(-3.6*abs(b-shadow));
      vec3 light=heavens(normalize(ray*cos(angle)-e*sin(angle)));
      float edge=b-shadow;
      float doppler=dot(cross(z,e),y);
      // The indirect image has already rounded the hole. The shadow
      // cuts off that image and the background sky, not the foreground.
      vec3 radial=z*cos(phi)+e*sin(phi);
      float indirect=-sin(phi+delta)+.71*(1.+cos(phi))/b;
      vec4 underside=disc(b/max(.013,indirect),-radial,doppler);
      light=mix(light,underside.rgb,.62*underside.a)*chord;
      vec4 flux=fieldAt(neuralA,field3,8,vec2(dot(y,e),doppler)*4.+.73*swift);
      vec3 shine=mix(dye[1],dye[2],smoothstep(.16,.98,doppler));
      float photon=exp(-abs(edge)*51.)*2.1+bell(edge*7.)*.21;
      float aura=exp(-abs(edge)*1.82)*.093+bell(dot(y,e)*b*1.72)*.098;
      light+=shine*((photon*(1.+.27*flux.z)+aura*(1.+.41*flux.y))*
        (.66+.38*doppler)*smoothstep(-.46,-.035,edge));
      // A ray that will be captured can still meet luminous gas on its
      // way in. Composite the direct intersection in front of the rim.
      float direct=sin(phi+delta)+.71*(1.-cos(phi))/b;
      vec4 band=disc(b/max(.013,direct),radial,doppler);
      float nearSide=smoothstep(0.,.16,cos(phi));
      return mix(light,band.rgb,band.a*mix(chord,1.,nearSide));
    }`
  );
  scatter(
    w,
    11220,
    `
    float r=2.35+6.23*fract(id*.08151)+.35*A.w;
    float a=tau*fract(id*.618)+2.7*swift/r+.43*C.y+B.x;
    vec3 jet=chordAt((9.-r)*.14,a/tau);
    a+=.059*jet.y;
    r-=.19*jet.x;
    vec3 normalD=pole();
    p=vec3(r*cos(a)*normalD.y,-r*cos(a)*normalD.x,r*sin(a))+
      normalD*(.21*jet.z*A.y+.154*A.z+.143*D.x+.097*E.y+sat(r*.4-1.)*.14*beat(idx));
    angle=atan(normalD.y,normalD.x)-.5*pi;
    float impact=length(cross(cameraPosition,normalize(p-cameraPosition)));
    shape=vec2(1.4+.67*F.w,.53);
    size=.036+.013*F.x+.027*lightBand(idx);
    paint=mix(dye[1],dye[2],smoothstep(-.15,.68,cos(a)));
    float front=smoothstep(.14,.62,dot(normalize(cameraPosition),p)/r);
    float shadow=1.37+.032*movement.x+.041*punch.y;
    float visible=mix(smoothstep(shadow+.05,shadow+.34,impact),.74,front);
    alpha=visible*(.22+.28*B.w+.21*pluck[idx%12])
      *(1.-smoothstep(6.,9.,r));
  `,
    { code: plane }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = w.time;
    const tilt = 0.5 * v[9] + 0.26 * Math.sin(t * 0.12);
    const h = 4.7 + 1.86 * v[5] + 1.34 * Math.cos(t * 0.226);
    w.view(
      [-Math.sin(tilt) * h + 0.82 * v[4], Math.cos(tilt) * h, 24],
      [0.72 * v[4], 0.26 * v[7], 0],
      18.7 + 2.41 * v[6],
      1.53
    );
  });
  w.hero = () => ({ at: [0, 0, 0], radius: 1.37 + 0.032 * w.uniforms.movement.value.x });
  return w;
}
// The oldest picture of a thing that lives on itself. Gas winds up out of the
// disc, closes round the shadow as a serpent with its tail in its mouth, and
// circles until the hole has swallowed it.
function serpent(w) {
  figures(w, ['ouroboros']);
  omens(w, { rest: 34, first: 12, rise: 2.8, hold: 7, fall: 2.6 });
  scatter(
    w,
    9000,
    /* glsl */ `
    // Asleep it must cost nothing: no generator runs.
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float lag=fract(id*.7548),hot=fract(id*.61803);
      float here=smoothstep(.45*lag,.45*lag+.55,smoothstep(0.,3.4,omen.y));
      float gone=smoothstep(9.6,12.4,omen.y+.8*lag);
      // Light runs along the body faster than the body goes round.
      vec2 q=dream(0,latent(0,id,1.6*clock));
      q.x=-q.x;
      float a=atan(q.y,q.x),r=length(q)*3.2;
      // Scales: two families of oblique lines across the back.
      float scale=smoothstep(-.35,.5,sin(38.*a+7.*r)*sin(38.*a-7.*r));
      r+=.05*sin(5.*a+3.*clock)+.12*punch.x*sin(2.*a-4.*clock);
      float turnBy=1.75-.3*omen.y-2.6*gone*gone;
      a+=turnBy;
      r=mix(r,.9,gone*gone);
      vec3 x=normalize(cross(vec3(0.,1.,0.),cameraPosition)),y=normalize(cross(cameraPosition,x));
      vec3 body=(x*cos(a)+y*sin(a))*r;
      // Where the same grain was in the disc.
      float R=3.+5.6*fract(id*.5698403);
      float b=tau*fract(id*.618034)+2.7*swift/R-3.*here;
      vec3 n=pole();
      vec3 disc=vec3(R*cos(b)*n.y,-R*cos(b)*n.x,R*sin(b));
      p=mix(disc,body,here);
      // One side of it comes towards us and is bluer, like the gas it is made of.
      float side=sat(.5+.21*r*cos(a));
      paint=mix(mix(dye[1],dye[2],smoothstep(.25,.75,side)),vec3(1.,.95,.86),.5*hot*hot);
      paint*=mix(1.,.35+1.1*scale,here);
      // A few large soft grains fill the body with light, the rest draw it.
      bool soft=mod(id,5.)<.5;
      size=soft?.12:(.018+.02*hot*hot)*(1.+1.1*glintHit.w)*mix(1.3,1.,here);
      float face=bell(1.5*length(q-vec2(.66,.36)));
      alpha=(soft?.1:.4+.6*hot+.15*face)*(.75+.4*side)*omen.x*mix(.35,1.,here)*smoothstep(1.1,1.3,r);
      paint=mix(paint,vec3(1.,.96,.88),.3*face*hot);
      // The eye.
      if(idx<18){
        vec2 e=vec2(.663,.457)*3.2;
        float c=atan(e.y,e.x)+turnBy;
        p=(x*cos(c)+y*sin(c))*mix(length(e),.9,gone*gone);
        size=.05+.05*fract(id*.37);paint=vec3(1.,.97,.9);alpha=.8*here*(1.-gone);
      }
    }
  `,
    { points: true, order: 8, code: pole + dreamGLSL }
  );
}
// The spin of the whole galaxy, seen as what it looks like: a skirt. A dancer of
// stars stands up out of the core and whirls, and the arms are her hem.
function dancer(w) {
  figures(w, ['dervish']);
  scatter(
    w,
    9000,
    /* glsl */ `
    if(omen.x<=0.){size=0.;alpha=0.;p=vec3(0.,0.,99.);}
    else{
      float lag=fract(id*.7548),hot=fract(id*.61803);
      float here=smoothstep(.5*lag,.5*lag+.5,smoothstep(.2,3.4,omen.y))*smoothstep(.5*lag,.5*lag+.5,smoothstep(0.,1.,omen.x));
      // She turns twice, and lingers when she faces us or shows her back.
      float spin=-1.25*omen.y-.35*mass.x;
      spin-=.46*sin(2.*spin);
      vec3 X=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
      vec3 V=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
      vec3 Z=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
      // Seen from high above she has to lean back and stand taller to be seen.
      float above=cameraPosition.y/length(cameraPosition);
      vec3 up=normalize(vec3(0.,1.,0.)+(.55+2.*smoothstep(.5,.95,above))*V);
      const float tall=.92;
      float grown=1.75+.5*smoothstep(.2,.6,above);
      vec3 body;
      float glow=1.;
      if(mod(id,20.)<11.){
        vec2 q=dream(0,latent(0,id,.45*clock));
        // Head and trunk are round, or she would vanish when seen from the side.
        // Hat, face, neck and trunk each have their own width.
        float wide=q.y>.44?.115-.12*(q.y-.44):q.y>.21?.115:q.y>.14?.05:.15+.1*smoothstep(-.4,.1,q.y);
        float mid=q.y>.44?-.07:q.y>.21?-.015:.02;
        float turnBy=spin,depth=sin(id*2.4)*sqrt(max(0.,wide*wide-(q.x-mid)*(q.x-mid)));
        // Arms float a little behind the shoulders.
        turnBy+=.35*abs(q.x)*abs(q.x);
        float x=q.x*cos(turnBy)-depth*sin(turnBy),z=q.x*sin(turnBy)+depth*cos(turnBy);
        body=vec3(0.,1.,0.)*tall+(X*x+Z*z+up*(q.y+.45+.03*sin(4.*q.x+3.*clock)*abs(q.x)))*grown;
        paint=mix(vec3(1.,.93,.78),mix(dye[2],vec3(1.),.4),hot*abs(q.x));
        size=.034*(.6+.7*hot*hot);
        glow=.72+.4*hot;
      }else{
        // The skirt: 22 folds from the waist to a hem that flies over the core.
        bool hem=fract(id*.7320508)<.3;
        float t=hem?1.:pow(fract(id*.7548777),.62);
        float fold=floor(fract(id*.5698403)*22.);
        float a=(hem?tau*fract(id*.4142136):tau*(fold+.42*(fract(id*.6180340)-.5))/22.)+spin-1.1*t*t;
        float r=.24+1.95*pow(t,1.25)*(.95+.05*sin(3.*a))+.05*t*sin(22.*(a-spin));
        float y=tall*(1.-.74*pow(t,1.15))+.2*t*sin(3.*a-2.6*clock)*(1.+.8*punch.x);
        body=vec3(r*cos(a),y,r*sin(a));
        paint=mix(vec3(1.,.93,.78),mix(dye[2],vec3(1.),.35),t);
        size=(.028+.026*hot*hot)*(hem?1.25:1.);
        glow=.9*(.45+.55*hot);
      }
      // Before and after, the same stars go round in the disc.
      float R=.6+5.*fract(id*.4142136),b=tau*fract(id*.618034)-.4*swift/sqrt(R)-2.4*(1.-here);
      vec3 disc=vec3(R*cos(b),.12*sin(id),R*sin(b));
      p=mix(disc,body,here)+up*.7*sin(pi*here);
      alpha=glow*omen.x*mix(.25,1.,here)*(.8+.2*sin(id+4.*clock));
      size*=1.+.8*glintHit.z*hot;
    }
  `,
    { points: true, order: 9, code: dreamGLSL }
  );
}

const glimmer = `
  vec2 uv=st*.74;
  float radius2=dot(uv,uv);
  float core=exp(-radius2*75.);
  float spikes=exp(-29.*min(abs(uv.x),abs(uv.y)))*exp(-4.*sqrt(radius2));
  float halo=.052*exp(-radius2*4.)+.29*exp(-radius2*21.);
  gl_FragColor=vec4(paint,(core+halo+.45*spikes)*alpha);
`;

export function stardust(models, seed) {
  const w = studio(models, seed, 'stardust', { bloom: 0.132, exposure: 0.83 });
  w.palette([0xff894e, 0xed4c68, 0x59c8ff], [0xfbb34c, 0x932df9, 0x89cfff], [0xffc77b, 0xeb4882, 0x6f87f2]);
  backdrop(
    w,
    `${heavens}
    uniform vec2 pixelStep;
    uniform sampler2D clusterLayer,gasLayer;
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=gl_FragCoord.xy*pixelStep;
      return heavens(ray)*.56+vec3(.013,.008,.03)*bell(xy.y)
        +texture2D(clusterLayer,uv).rgb+texture2D(gasLayer,uv).rgb;
    }`
  );
  // Known before the stars are made: they dim while the dancer is out.
  omens(w, { rest: 34, first: 12, rise: 2.6, hold: 8, fall: 2.8 });
  const code = 'uniform vec4 omen;';
  // Stable star IDs hold an arm as local fields drift. The built-up light
  // of faint stars reveals the spiral even in complete silence.
  const spiral = `
    float arms=floor(3.4+1.16*sin(salt));
    vec3 coin=vec3(hash21(vec2(id,salt)),hash21(vec2(id,42.)),hash21(vec2(salt,id)));
    float d=pow(coin.x,1.57);
    float b=beat(int(11.99*d));
    // Wind one arm tighter as its neighbour opens. A vertical
    // wriggle reaches the edge later. All three point layers agree.
    vec3 density=chordAt(d,mod(id,arms)/arms);
    float winding=3.23+.081*density.y+.77*movement.x+.038*strain().y;
    float theta=tau*mod(id,arms)/arms+winding*log(d+.133)+swift*.054;
    float haze=coin.y<.25?1.:.18;
    float width=(haze+.152)*(1.+.32*movement.y+.13*wash.y);
    theta+=width*(1.4*C.z+.73*B.z+.62*E.x)+2.68*haze*(coin.z-.5)+.19*A.x;
    float r=6.78*d*(1.-.057*density.x)+(.086+.39*d)*A.y+.16*D.w+.062*E.w+.063*b;
    float pinch=.71*bell(5.9*d)+.17+.7*haze;
    float h=pinch*(.83*A.z+.43*C.x+.16*F.z+.6*(coin.y-.48));
    h+=.173*density.z*sin(2.*theta+coin.y*3.);
    // A density wave travels out through the plane. At the hub its
    // radius goes to zero, so the galaxy stays anchored.
    r+=.113*d*strain().x*cos(9.4*d-.53*swift);
    h+=.52*movement.w*d*sin(theta*2.+swift*.31)+.127*b*B.z;
    p=vec3(r*cos(theta),h,r*sin(theta));
    float nursery=bell(2.5*D.y+sin(theta*3.2+swift*.17+.25*reverb.x));
    float gas=.45*E.z+.26*B.y+.61*d+.24*F.x;
    vec3 dust=mix(dye[1],dye[2],sat(.68+gas-.61*nursery+.24*wash.x));
    paint=mix(vec3(1.,.93,.72),mix(dye[0],dust,smoothstep(.06,.42,d)),smoothstep(.002,.097,d));
    float lane=bell((C.z+.39*B.z+.38*E.x-.34)*4.2);
    float wave=bell((d+.31-fract(swift*.13)*1.62)*10.);
    float power=(1.-smoothstep(.72,1.,d))*(.68+.39*D.x+.21*E.w)
      *(1.-.87*lane)*(.23+.68*smoothstep(.04,.4,d))*(1.+wave*(.22+.63*lightLevel.w)+.32*nursery*lightLevel.x);
    power*=1.-.6*omen.x;
  `;
  const clusters = scatter(
    w,
    91840,
    spiral +
      `
    size=.77*(.042+.042*coin.z+.015*A.w)*(.72+.34*d);
    alpha=(.12+.74*coin.y*coin.y)*power*shimmer(.79*b+.56*crest(d));
  `,
    {
      points: true,
      code,
      // Recover the bright center of a point after bilinear reconstruction.
      // Match integrated light and drop the near-transparent outer edge.
      fragment: `
        float r2=dot(st,st);
        float light=1.21*exp(-5.9*r2)+.103*exp(-1.72*r2);
        gl_FragColor=vec4(paint,alpha*light);
      `,
    }
  );
  const gas = scatter(
    w,
    2560,
    spiral +
      `
    size=.38+.27*coin.y+.12*B.z;
    alpha=power*.044*(.97+gas)*(.61+d);
  `,
    { points: true, code }
  );
  lightLayers(w, [
    ['clusterLayer', 0.5, clusters],
    ['gasLayer', 0.15625, gas],
  ]);
  scatter(
    w,
    2048,
    spiral +
      `
    size=.74*(.081+.27*pow(coin.y,5.))*(.91+.41*lightBand(int(11.99*d))+.27*B.x+.25*glintHit.z*coin.z);
    angle=.062*clock+.143*E.w;
    paint+=.41;
    alpha=power*(.65+coin.z*2.7)*shimmer(pluck[idx%12]);
  `,
    { fragment: glimmer, code }
  );
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose,
      a = t * 0.092 + v[4] * 0.45;
    const h = 0.652 + 0.414 * v[5] + 0.131 * Math.sin(t * 0.16);
    const r = 11.22 + 1.94 * v[6] + 0.87 * Math.sin(0.17 * t);
    w.view(
      [r * Math.sin(a) * Math.cos(h), r * Math.sin(h), r * Math.cos(a) * Math.cos(h)],
      [0.78 * v[7], 0.17 * v[8], 0.39 * v[10]],
      42,
      1.37
    );
  });
  dancer(w);
  w.hero = () => ({ at: [0, 0, 0], radius: 1.3, normal: [0, 1, 0], turn: 0.054 * w.time });
  return w;
}
