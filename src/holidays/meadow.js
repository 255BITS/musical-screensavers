import * as T from 'three';
import { shader, noCull } from '../world.js';
import { noiseGLSL } from '../shaders.js';
import { TAU, clamp } from '../random.js';
import { yearGLSL } from './equinox-year.js';
import { instances, particleInputs } from './atmosphere.js';

const { sin, cos, floor } = Math;

// The path ends at the mill door. Shared by plant roots, the grass mesh
// and the terrain so no strand or flower can float above the hill.
export const pathX = (z) => 0.74 + 1.891 * cos((z + 2.591) * 0.548) + 0.691 * sin((z + 2.591) * 0.749);
export function height(x, z) {
  return (
    -0.198 +
    0.376 * cos(0.518 * x + 0.21 * z) +
    0.286 * sin(0.36 * z - 0.244 * x) +
    1.231 * Math.exp(-((x - 2.84) ** 2 + (z + 3.158) ** 2) * 0.037) +
    0.319 * sin(0.216 * x - 0.47 * z) +
    Math.max(-z - 3, 0) * 0.099
  );
}
function* terrain(w) {
  const g = new T.PlaneGeometry(94, 64, 209, 159);
  yield;
  g.rotateX(-Math.PI / 2);
  yield;
  const pos = g.attributes.position;
  const path = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i) - 18;
    pos.setXYZ(i, x, height(x, z), z);
    path.push(x - pathX(z));
  }
  g.setAttribute('road', new T.Float32BufferAttribute(path, 1));
  yield;
  g.computeVertexNormals();
  yield;
  const m = shader(
    w.uniforms,
    /* glsl */ `
      attribute float road;
      varying vec3 world,n;
      varying float lateral;
      varying vec3 seen;
      void main(){
        lateral=road;world=position;n=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        seen=gl_Position.xyw;
      }
    `,
    /* glsl */ `
    ${noiseGLSL}
    ${particleInputs}
    uniform mat4 projectionMatrix;
    ${yearGLSL}
    uniform vec3 keyDir;
    uniform int meadowRow;
    varying vec3 world,n,seen;
    varying float lateral;
    const vec3 low[4]=vec3[4](vec3(.40,.50,.80),vec3(.085,.21,.040),vec3(.30,.24,.045),vec3(.24,.085,.030));
    const vec3 top[4]=vec3[4](vec3(.66,.74,.98),vec3(.27,.44,.075),vec3(.62,.43,.085),vec3(.50,.20,.050));
    void main(){
      vec2 p=world.xz;
      vec4 a=fieldAt(neuralA,meadowRow,16,p*.55+drift.x*.12);
      vec4 b=fieldAt(neuralB,meadowRow,16,p*2.19+a.zy);
      float mask=fbm(p*.411)+a.x*.15+b.y*.126;
      float slope=dot(normalize(n),normalize(keyDir));
      float sand=1.-smoothstep(.517,.793,abs(lateral)+.121*b.y+.063*noise(13.*p));
      sand*=smoothstep(-3.2,-2.21,world.z);
      float near=length(p-vec2(2.74,-3.17));
      float trail=sand+.81*(1.-smoothstep(1.166,1.819,near));
      Season s=seasonAt(seen.xy/seen.z);
      float k=smoothstep(.0,.07,s.age);
      float white=mix(float(s.was==0),float(s.now==0),k);
      vec3 c=mix(mix(low[s.was],low[s.now],k),mix(top[s.was],top[s.now],k),smoothstep(.056,.914,mask));
      c*=.74+.076*sin(2.8*p.y+a.x)+.41*slope+.168*mask;
      float grain=hash21(floor(p*77.));
      vec3 gravel=vec3(.626,.41,.204)*(.62+.454*grain+.215*noise(p*3.2));
      c=mix(c,gravel,sat(trail)*(1.-.72*white));
      c*=.61+.39*smoothstep(1.196,2.052,near);
      float mill=length((p-vec2(3.971,-3.891))*vec2(.57,.86));
      c*=.666+.334*smoothstep(.939,1.413,mill);
      c*=.469+.531*smoothstep(.861,3.151,length(p-vec2(-6.526,-.276)));
      c+=white*step(.9955,hash21(floor(p*46.)))*(.5+.5*sin(clock*2.+80.*hash21(floor(p*46.)+2.)))*.7;
      c*=light4(s,k);
      // The furrow of light behind the sail.
      c+=haze4(s,1.)*.55*exp(-7.*s.age);
      c=mix(c,haze4(s,k),smoothstep(17.,56.,distance(cameraPosition,world))*.7);
      gl_FragColor=vec4(c,1.);
    }
  `,
  );
  w.scene.add(new T.Mesh(g, m));
}

// Where the top of a flower is, over its root, as it stands in the wind and
// under what sits on it. The flowers and the butterflies on them both ask here.
export const plantInputs = /* glsl */ `
${particleInputs}
${yearGLSL}
uniform int meadowRow,nectarRow;
attribute vec3 here;
attribute vec4 plant;
const vec3 stem[4]=vec3[4](vec3(.34,.40,.62),vec3(.035,.17,.022),vec3(.22,.19,.030),vec3(.20,.060,.020));
const vec3 tip[4]=vec3[4](vec3(.62,.70,.95),vec3(.40,.66,.070),vec3(1.05,.68,.13),vec3(.74,.30,.055));
const float tall[4]=float[4](.12,1.,1.34,.86);
varying vec3 ink;
float gust(vec3 p,vec4 v) {
  float gust=sin(p.x*.947+p.z*.161-tempo*1.16+v.x*.591);
  // A stem carries the weight of the flower. Move it with the filtered
  // downbeat and let the light cross the tips much faster than the wind.
  float push=partAt(0.,.5+.49*sin(.26*p.z),p.x*.055);
  return .16*push+.216*gust+.13*v.y+.13*action.y+.127*windShift+.197*lift+.116*sound.x;
}
vec3 bloomAt(vec3 here,vec4 plant,vec4 field,vec4 b,float now,float weight){
  return vec3(
    gust(here,field)*.372+.119*b.y+.05*weight,
    (.448+.123*plant.x+.057*field.x)*now*(1.-.2*weight),
    .131*plant.x+.13*weight
  );
}
`;

function blades(w, anchors, settings) {
  const base = new T.BufferGeometry();
  base.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.347, 0.649, 0, 0.347, 0.649, 0, 0, 1, 0], 3),
  );
  base.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 4]);
  const g = instances(base, anchors.length / 3, { here: [anchors, 3], plant: [settings, 4] });
  const m = shader(
    w.uniforms,
    /* glsl */ `
    ${plantInputs}
    void main(){
      int id=gl_InstanceID;
      ivec2 cell=fieldCell(meadowRow,id&2047);
      vec4 a=texelFetch(neuralA,cell,0),b=texelFetch(neuralB,cell,0);
      float u=position.y;
      float h=.223+.092*plant.x+.042*a.x+.024*action.x;
      vec2 q=rot(plant.w)*vec2(position.x*(.051+.017*plant.z),0.);
      q+=u*u*vec2(gust(here,a)*.282+.081*plant.y,.082*b.z);
      // Let the grasses taper toward the foot of the hill on tall screens.
      float edge=1.-smoothstep(7.43,11.66,here.z+.51*sin(1.72*here.x)+.324*plant.y);
      Season s=seasonOf(here);
      float k=sprout(s.age,.05+.10*fract(plant.w*3.7));
      h*=mix(tall[s.was],tall[s.now],k);
      vec3 p=here+vec3(q.x,h*u,q.y)*edge;
      // The sail drags the grass along.
      p.x+=.30*u*u*exp(-5.*s.age);
      p.y-=.023;
      k=clamp(k,0.,1.);
      ink=mix(mix(stem[s.was],stem[s.now],k),mix(tip[s.was],tip[s.now],k),.439+.418*plant.z+.224*b.z);
      ink*=.347+u*(.686+.258*b.w+.173*a.y);
      float wave=crest(.5+.078*here.x+.04*here.z);
      ink*=shimmer(.458*wave*smoothstep(.39,.95,u)+.158*sound.y);
      ink*=light4(s,k);
      ink=mix(ink,haze4(s,k),smoothstep(12.,34.,distance(cameraPosition,p))*.65);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `,
    /* glsl */ `
    varying vec3 ink;
    void main(){gl_FragColor=vec4(ink,1.);}
  `,
    { side: T.DoubleSide },
  );
  w.scene.add(noCull(g, m));
}

// Each flower is one little hinged mesh. Grow the stem and unfurl a
// ring of petals together, keeping their bases attached even in a gust.
function flowerGeometry() {
  const vertices = [],
    faces = [],
    stages = [];
  function add(x, y, z, type) {
    vertices.push(x, y, z);
    stages.push(type);
    return stages.length - 1;
  }
  for (const face of [0, 1]) {
    for (let j = 0; j <= 3; j++) {
      const a = add(face ? 0 : -0.014, j / 3, face ? -0.014 : 0, 0);
      add(face ? 0 : 0.014, j / 3, face ? 0.014 : 0, 0);
      if (j) faces.push(a - 2, a - 1, a, a, a - 1, a + 1);
    }
  }
  for (let i = 0; i < 8; i++) {
    const angle = (TAU * i) / 8;
    const petal = (x, y, z) => add(x * cos(angle) - z * sin(angle), y, z * cos(angle) + x * sin(angle), 1);
    const root = petal(0, 0.014, 0.021);
    const a = petal(-0.082, 0.036, 0.158),
      b = petal(0.082, 0.036, 0.158);
    const c = petal(-0.046, 0.117, 0.263),
      d = petal(0.046, 0.117, 0.263);
    const center = petal(0, 0.035, 0.17);
    faces.push(root, a, center, root, center, b, a, c, center, center, c, d, center, d, b);
  }
  const top = add(0, 0.11, 0, 2);
  for (let i = 0; i <= 9; i++) {
    const p = add(0.105 * cos((TAU * i) / 9), 0.041, 0.105 * sin((TAU * i) / 9), 2);
    if (i) faces.push(top, p, p - 1);
  }
  for (const s of [-1, 1]) {
    const a = add(0, 0.269, 0, 3);
    add(0.07 * s, 0.393, 0.047, 3);
    add(0.07 * s, 0.393, -0.047, 3);
    add(0.155 * s, 0.613, 0, 3);
    faces.push(a, a + 1, a + 2, a + 1, a + 2, a + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('part', new T.Float32BufferAttribute(stages, 1));
  g.setIndex(faces);
  return g;
}

function flowers(w, anchors, settings) {
  const base = flowerGeometry();
  const g = instances(base, anchors.length / 3, {
    here: [anchors, 3],
    plant: [settings, 4],
    weight: [new Float32Array(anchors.length / 3), 1],
  });
  const mat = shader(
    w.uniforms,
    /* glsl */ `
    ${plantInputs}
    attribute float part,weight;
    const float blooms[4]=float[4](0.,1.,.92,0.);
    const vec3 tulips[5]=vec3[5](vec3(1.,.045,.09),vec3(1.,.36,.02),vec3(1.,.80,.10),vec3(1.,.90,.86),vec3(.50,.10,.86));
    const vec3 poppies[5]=vec3[5](vec3(1.,.10,.02),vec3(1.,.62,.03),vec3(1.,.78,.08),vec3(.14,.17,.80),vec3(1.,.46,.04));
    void main(){
      int id=gl_InstanceID;
      ivec2 cell=fieldCell(nectarRow,id&2047);
      vec4 a=texelFetch(neuralA,cell,0),b=texelFetch(neuralB,cell,0);
      vec4 field=texelFetch(neuralA,fieldCell(meadowRow,id&2047),0);
      float sun=.5+.5*sin(.83*tempo+here.x*.679+here.z*.519+b.w);
      Season s=seasonOf(here);
      float k=sprout(s.age,.10+.22*fract(plant.w*5.3));
      float now=max(0.,mix(blooms[s.was],blooms[s.now],k));
      float hue=clamp(k*1.4,0.,1.);
      float open=.76+.11*sun+.12*a.w+.11*action.x;
      float heat=crest(.5+.061*here.x+.052*here.z);
      open*=.27+.73*now;
      open=clamp(open+.157*lift+.13*sound.y,.06,1.16);
      vec3 top=bloomAt(here,plant,field,b,now,weight);
      float size=(.436+.119*plant.y+.068*a.y)*(.2+.8*now);
      float u=(part<.5 || part>2.5)?position.y:1.;
      vec2 offset=top.xz*u*u;
      vec3 p=here+vec3(offset.x,top.y*u-.014,offset.y);
      if(part<.5 || part>2.5){
        p.xz+=rot(plant.w)*position.xz;
        ink=mix(vec3(.030,.16,.026),vec3(.22,.46,.07),.281+.343*u)*(.68+.21*a.y);
      }else{
        vec3 bud=position;
        float u=length(bud.xz);
        if(part<1.5){
          bud.xz*=open;
          bud.y+=u*(1.-open);
          int i=int(plant.z+.5);
          vec3 from=s.was==2?poppies[i]:tulips[i],to=s.now==2?poppies[i]:tulips[i];
          ink=mix(s.was==1||s.was==2?from:to,s.now==1||s.now==2?to:from,hue)*(.671+u*1.327+.169*b.z);
          ink=mix(ink,vec3(.893,.287,.077),.32*(1.-smoothstep(.013,.161,u)));
          ink=mix(ink,vec3(dot(ink,vec3(.21,.72,.07))),.17);
          ink*=shimmer((.49*heat+.064*strike.y)*smoothstep(.035,.182,u));
        }else{
          ink=mix(vec3(1.,.553,.061),vec3(.442,.122,.004),smoothstep(.041,.187,u));
        }
        bud.xz=rot(plant.w+.191*a.z)*bud.xz;
        bud.yz=rot(.67+.213*b.x+.16*windShift+.3*weight)*bud.yz;
        p+=size*bud;
      }
      p=mix(here-vec3(0.,.025,0.),p,1.-smoothstep(6.418,10.941,here.z+.429*plant.x+.671*sin(here.x)));
      ink*=light4(s,hue);
      ink=mix(ink,haze4(s,hue),smoothstep(12.,34.,distance(p,cameraPosition))*.5);
      if(now<.02)p=vec3(0.,-9.,0.);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `,
    /* glsl */ `
    varying vec3 ink;
    void main(){gl_FragColor=vec4(ink,1.);}
  `,
    { side: T.DoubleSide },
  );
  w.scene.add(noCull(g, mat));
  return g.attributes.weight;
}

// The meadow and, on both sides of the path, a field of flowers in broad bands
// that run up to the mill. Returns the flowers that something may sit on, what
// weighs on each, and which kind grows on a patch of the ground, if any.
export function* meadow(w, rng) {
  yield* terrain(w);
  const perches = [],
    beds = new Map(),
    patch = (x, z) => 1000 * floor(3 * x) + floor(3 * z);
  let load;
  for (const bloom of [false, true]) {
    const anchors = [],
      settings = [];
    const net = w.models.nets[bloom ? 'nectar' : 'meadow'];
    const count = bloom ? 2200 : 34000;
    const shift = Math.floor(5 * rng());
    for (let i = 0; i < count; i++) {
      if (i % 512 === 511) yield;
      const a = net.sample(rng, 0.184);
      const z = bloom ? 8.6 - 11.2 * Math.sqrt(rng()) : 11.958 - 21.852 * rng();
      const span = bloom ? 9.5 : 10.5;
      let x = span * (2 * rng() - 1);
      // Bands converge on the door.
      const lane = (x - pathX(z)) / (0.55 + 0.075 * (z + 3.2));
      const band = Math.floor(lane);
      if (bloom) x += 0.18 * a[2];
      const road = 0.7 + rng() * 0.11;
      if (z > -2.84 && Math.abs(x - pathX(z)) < road) continue;
      if ((x - 2.72) ** 2 + (z + 3.17) ** 2 < 2.4) continue;
      if (bloom && lane - band > 0.93) continue;
      anchors.push(x, height(x, z), z);
      // Break up the stripes at their edges and leave some grass exposed.
      const stray = rng() < 0.22 ? (rng() < 0.5 ? 1 : -1) : 0;
      settings.push(
        a[4],
        a[1],
        bloom ? (((band + shift + stray) % 5) + 5) % 5 : clamp(a[0], -1, 1),
        rng() * TAU,
      );
      if (!bloom) continue;
      beds.set(patch(x, z), settings.at(-2));
      if (Math.abs(x) < 6.5 && z > -2.4 && z < 5.6)
        perches.push({ here: [x, height(x, z), z], plant: settings.slice(-4), id: anchors.length / 3 - 1 });
    }
    yield;
    if (bloom) load = flowers(w, anchors, settings);
    else blades(w, anchors, settings);
    yield;
  }
  return { perches, load, kind: (x, z) => beds.get(patch(x, z)) };
}
