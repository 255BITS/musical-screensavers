import * as T from 'three';
import { shader, noCull, color, uniform } from '../world.js';
import { noiseGLSL } from '../shaders.js';
import { TAU, smooth, clamp } from '../random.js';
import { instances, particleInputs } from './atmosphere.js';

const { sin, cos } = Math;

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
function terrain(w, palette) {
  const g = new T.PlaneGeometry(94, 64, 209, 159);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const path = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i) - 18;
    pos.setXYZ(i, x, height(x, z), z);
    path.push(x - pathX(z));
  }
  g.setAttribute('road', new T.Float32BufferAttribute(path, 1));
  g.computeVertexNormals();
  const m = shader(
    { ...w.uniforms, groundColor: uniform(color(palette.ground)), hillColor: uniform(color(palette.hill)) },
    /* glsl */ `
      attribute float road;
      varying vec3 world,n;
      varying float lateral;
      void main(){
        lateral=road;world=position;n=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }
    `,
    /* glsl */ `
    ${noiseGLSL}
    ${particleInputs}
    uniform vec3 hillColor,groundColor,keyDir,fogColor;
    uniform int meadowRow;
    varying vec3 world,n;
    varying float lateral;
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
      vec3 c=mix(groundColor,hillColor,smoothstep(.056,.914,mask));
      c*=.74+.076*sin(2.8*p.y+a.x)+.41*slope+.168*mask;
      float grain=hash21(floor(p*77.));
      vec3 gravel=vec3(.626,.41,.204)*(.62+.454*grain+.215*noise(p*3.2));
      c=mix(c,gravel,sat(trail));
      c*=.61+.39*smoothstep(1.196,2.052,near);
      float mill=length((p-vec2(3.971,-3.891))*vec2(.57,.86));
      c*=.666+.334*smoothstep(.939,1.413,mill);
      c*=.469+.531*smoothstep(.861,3.151,length(p-vec2(-6.526,-.276)));
      c=mix(c,fogColor,smoothstep(13.,47.,distance(cameraPosition,world))*.861);
      gl_FragColor=vec4(c,1.);
    }
  `
  );
  w.scene.add(new T.Mesh(g, m));
}

const plantInputs = /* glsl */ `
${particleInputs}
uniform int meadowRow,nectarRow;
attribute vec3 here;
attribute vec4 plant;
uniform vec3 stemTint,tipTint,petals[5];
uniform vec3 fogColor;
uniform float springWave;
varying vec3 ink;
float gust(vec3 p,vec4 v) {
  float gust=sin(p.x*.947+p.z*.161-tempo*1.16+v.x*.591);
  // A stem carries the weight of the flower. Move it with the filtered
  // downbeat and let the light cross the tips much faster than the wind.
  float push=partAt(0.,.5+.49*sin(.26*p.z),p.x*.055);
  return .16*push+.216*gust+.13*v.y+.13*action.y+.127*windShift+.197*lift+.116*sound.x;
}
`;

function blades(w, anchors, settings) {
  const base = new T.BufferGeometry();
  base.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.347, 0.649, 0, 0.347, 0.649, 0, 0, 1, 0], 3)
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
      vec3 p=here+vec3(q.x,h*u,q.y)*edge;
      p.y-=.023;
      ink=mix(stemTint,tipTint,.439+.418*plant.z+.224*b.z);
      ink*=.347+u*(.686+.258*b.w+.173*a.y);
      float wave=crest(.5+.078*here.x+.04*here.z);
      ink*=shimmer(.458*wave*smoothstep(.39,.95,u)+.158*sound.y);
      ink=mix(ink,fogColor,smoothstep(11.,31.,distance(cameraPosition,p))*.719);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `,
    /* glsl */ `
    varying vec3 ink;
    void main(){gl_FragColor=vec4(ink,1.);}
  `,
    { side: T.DoubleSide }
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
  const g = instances(base, anchors.length / 3, { here: [anchors, 3], plant: [settings, 4] });
  const mat = shader(
    w.uniforms,
    /* glsl */ `
    ${plantInputs}
    attribute float part;
    void main(){
      int id=gl_InstanceID;
      ivec2 cell=fieldCell(nectarRow,id&2047);
      vec4 a=texelFetch(neuralA,cell,0),b=texelFetch(neuralB,cell,0);
      vec4 field=texelFetch(neuralA,fieldCell(meadowRow,id&2047),0);
      float sun=.5+.5*sin(.83*tempo+here.x*.679+here.z*.519+b.w);
      float now=smoothstep(-1.6,.9,springWave-here.x-.491*here.z-.364*a.w);
      float open=.76+.11*sun+.12*a.w+.11*action.x;
      float heat=crest(.5+.061*here.x+.052*here.z);
      open*=.27+.73*now;
      open=clamp(open+.157*lift+.13*sound.y,.06,1.16);
      float h=(.448+.123*plant.x+.057*field.x)*(.56+.44*now);
      float size=(.436+.119*plant.y+.068*a.y)*(.361+.639*now);
      float u=(part<.5 || part>2.5)?position.y:1.;
      vec2 offset=vec2(gust(here,field)*.372+.119*b.y,.131*plant.z)*u*u;
      vec3 p=here+vec3(offset.x,h*u-.014,offset.y);
      if(part<.5 || part>2.5){
        p.xz+=rot(plant.w)*position.xz;
        ink=mix(stemTint,tipTint,.281+.343*u)*(.68+.21*a.y);
      }else{
        vec3 bud=position;
        float u=length(bud.xz);
        if(part<1.5){
          bud.xz*=open;
          bud.y+=u*(1.-open);
          int i=int(clamp(floor(2.5+2.41*plant.z+.478*plant.x),0.,4.));
          ink=petals[i]*(.671+u*1.327+.169*b.z);
          ink=mix(ink,vec3(.893,.287,.077),.32*(1.-smoothstep(.013,.161,u)));
          ink*=shimmer((.49*heat+.064*strike.y)*smoothstep(.035,.182,u));
        }else{
          ink=mix(vec3(1.,.553,.061),vec3(.442,.122,.004),smoothstep(.041,.187,u));
        }
        bud.xz=rot(plant.w+.191*a.z)*bud.xz;
        bud.yz=rot(.67+.213*b.x+.16*windShift)*bud.yz;
        p+=size*bud;
      }
      p=mix(here-vec3(0.,.025,0.),p,1.-smoothstep(6.418,10.941,here.z+.429*plant.z+.671*sin(here.x)));
      ink=mix(ink,fogColor,smoothstep(10.,29.,distance(p,cameraPosition))*.637);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }
  `,
    /* glsl */ `
    varying vec3 ink;
    void main(){gl_FragColor=vec4(ink,1.);}
  `,
    { side: T.DoubleSide }
  );
  w.scene.add(noCull(g, mat));
}

export function meadow(w, rng, palette) {
  terrain(w, palette);
  w.uniforms.stemTint = uniform(color(palette.leaf));
  w.uniforms.tipTint = uniform(color(palette.tip));
  w.uniforms.petals = uniform(palette.flowers.map((p) => color(p, 1.27)));
  w.uniforms.springWave = uniform(w.special ? -9 : 28);
  const perches = [];
  for (const bloom of [false, true]) {
    const anchors = [],
      settings = [];
    const net = w.models.nets[bloom ? 'nectar' : 'meadow'];
    const count = bloom ? 2048 : 36714;
    // A limited set of local parents gives the hillside contiguous drifts
    // of one color, with younger stems and flowers mixed in at the edges.
    const patches = Array.from({ length: 184 }, () => {
      const a = net.sample(rng, 0.283);
      return [18 * rng() - 9, 8.93 - 16.81 * rng(), a[0], a[1]];
    });
    for (let i = 0; i < count; i++) {
      const p = patches[i % patches.length];
      const group = bloom && i < count * 0.729;
      const x = group ? p[0] + 1.142 * (rng() - 0.5) : 21 * rng() - 10.5;
      const z = group ? p[1] + 1.236 * (rng() - 0.5) : 11.958 - 21.852 * rng();
      if (z > -2.84 && Math.abs(x - pathX(z)) < 0.604 + rng() * 0.11) continue;
      if ((x - 2.72) ** 2 + (z + 3.17) ** 2 < 1.731) continue;
      const a = net.sample(rng, 0.184);
      anchors.push(x, height(x, z), z);
      settings.push(a[4], a[1], clamp(group ? 0.895 * p[2] + 0.256 * a[0] : a[0], -1, 1), rng() * TAU);
      if (bloom && Math.abs(x) < 4.04 && z > -0.64 && z < 3.77) perches.push([x, height(x, z) + 0.426, z]);
    }
    if (bloom) flowers(w, anchors, settings);
    else blades(w, anchors, settings);
  }
  w.updates.push(() => {
    if (!w.special) return;
    const { index, phase, tempo, pose } = w.movement;
    const u = index === 0 ? smooth(0, 6.718, tempo) : 1;
    w.uniforms.springWave.value = mixWave(u, phase, index, pose);
  });
  return perches;
}
function mixWave(u, phase, index, pose) {
  const wind = index % 3 === 1 ? Math.sin(Math.PI * clamp(phase / 0.89)) ** 2 : 0;
  return -9 + 27 * u - wind * (23 + pose[9] * 3.11);
}
