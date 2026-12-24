// The grains of the title move as midges in a swarm do. A small conditional
// ParticleGAN learned from recorded midge flight what acceleration goes with
// being so far from where one belongs and flying so fast (training/reliquary).
// It steps on the graphics card, ten times a second of the swarm's own time.
import * as T from 'three';
import { uniform } from '../../world.js';
import { random } from '../../random.js';

const WIDE = 128,
  HIGH = 64,
  PARTICLES = 1024;
const DT = 0.1;

export function unpackSwarm(bytes) {
  const view = new DataView(bytes.slice().buffer);
  if (bytes.length < 12 || view.getUint32(0) !== 0x5357524d) throw Error('Invalid SWRM swarm');
  const count = view.getUint16(4),
    z = view.getUint16(6),
    width = view.getUint16(8);
  const sizes = [count * z, width * (6 + z), width, width * width, width, 3 * width, 3];
  if (count !== PARTICLES || z !== 8 || width !== 32 || bytes.length !== 12 + 4 * (3 + sizes.reduce((a, b) => a + b)))
    throw Error('Unknown SWRM layout');
  let at = 12;
  const read = (n) =>
    Float32Array.from({ length: n }, () => {
      const v = view.getFloat32(at, true);
      at += 4;
      if (!Number.isFinite(v)) throw Error('Invalid SWRM numbers');
      return v;
    });
  const scale = read(3);
  const [prior, w1, b1, w2, b2, w3, b3] = sizes.map(read);
  return { scale, z, width, prior, layers: [[w1, b1], [w2, b2], [w3, b3]] };
}

// One step as the card takes it, for the test: state is offset then velocity,
// all in units of the swarm's own spread.
export function fly(net, state, z) {
  let x = [...state, ...z];
  net.layers.forEach(([w, b], n) => {
    x = Array.from(b, (bias, r) => {
      const y = x.reduce((sum, v, c) => sum + v * w[r * x.length + c], bias);
      return n < 2 ? Math.max(y, 0.2 * y) : y;
    });
  });
  const [s0, s1, s2] = net.scale;
  const v = state.slice(3).map((u, i) => Math.max(-5, Math.min(5, u + x[i] * ((DT * s2) / s1))));
  const r = state.slice(0, 3).map((u, i) => Math.max(-6, Math.min(6, u + v[i] * ((DT * s1) / s0))));
  return [...r, ...v];
}

// The weights of a layer as 4 x 4 blocks: block [out][in] takes four inputs to four outputs.
function blocks(w, rows, cols) {
  const outs = Math.ceil(rows / 4),
    ins = Math.ceil(cols / 4);
  return Array.from({ length: outs * ins }, (_, n) => {
    const m = new T.Matrix4(),
      g = Math.floor(n / ins),
      j = n % ins;
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++)
        m.elements[4 * c + r] = 4 * g + r < rows && 4 * j + c < cols ? w[(4 * g + r) * cols + 4 * j + c] : 0;
    return m;
  });
}
const quads = (v) =>
  Array.from({ length: Math.ceil(v.length / 4) }, (_, i) =>
    new T.Vector4(v[4 * i] ?? 0, v[4 * i + 1] ?? 0, v[4 * i + 2] ?? 0, v[4 * i + 3] ?? 0));

const screen = 'void main(){gl_Position=vec4(position.xy,0.,1.);}';
const speeding = /* glsl */ `
uniform highp sampler2D place,speed,prior;
uniform mat4 w1[32],w2[64],w3[8];
uniform vec4 b1[8],b2[8],b3;
uniform float tick;
uniform vec2 gain;
vec4 bend(vec4 v){return max(v,.2*v);}
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);
  vec3 r=texelFetch(place,px,0).xyz,v=texelFetch(speed,px,0).xyz;
  // Which of the particles leads this grain this time.
  float grain=float(px.x+px.y*${WIDE});
  int row=int(fract(sin(grain*12.9898+tick*78.233)*43758.5453)*${PARTICLES}.);
  vec4 z0=texelFetch(prior,ivec2(row,0),0),z1=texelFetch(prior,ivec2(row,1),0);
  vec4 x[4];
  x[0]=vec4(r,v.x);x[1]=vec4(v.yz,z0.xy);x[2]=vec4(z0.zw,z1.xy);x[3]=vec4(z1.zw,0.,0.);
  vec4 h[8],k[8];
  for(int g=0;g<8;g++){vec4 y=b1[g];for(int j=0;j<4;j++)y+=w1[g*4+j]*x[j];h[g]=bend(y);}
  for(int g=0;g<8;g++){vec4 y=b2[g];for(int j=0;j<8;j++)y+=w2[g*8+j]*h[j];k[g]=bend(y);}
  vec4 a=b3;
  for(int j=0;j<8;j++)a+=w3[j]*k[j];
  gl_FragColor=vec4(clamp(v+a.xyz*gain.x,-5.,5.),0.);
}`;
const moving = /* glsl */ `
uniform highp sampler2D place,speed;
uniform vec2 gain;
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);
  gl_FragColor=vec4(clamp(texelFetch(place,px,0).xyz+texelFetch(speed,px,0).xyz*gain.y,-6.,6.),0.);
}`;

export class Swarm {
  constructor(bytes, seed) {
    const net = unpackSwarm(bytes);
    const next = random(seed);
    const normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
    const data = (values, w, h) => {
      const t = new T.DataTexture(values, w, h, T.RGBAFormat, T.FloatType);
      t.needsUpdate = true;
      return t;
    };
    this.first = [0, 1].map(() => data(Float32Array.from({ length: 4 * WIDE * HIGH }, normal), WIDE, HIGH));
    const rows = new Float32Array(8 * PARTICLES);
    for (let i = 0; i < PARTICLES; i++)
      for (let k = 0; k < 8; k++) rows[4 * (PARTICLES * (k >> 2) + i) + (k & 3)] = net.prior[8 * i + k];
    this.prior = data(rows, PARTICLES, 2);
    const target = () =>
      new T.WebGLRenderTarget(WIDE, HIGH, {
        type: T.HalfFloatType,
        minFilter: T.NearestFilter,
        magFilter: T.NearestFilter,
        depthBuffer: false,
      });
    this.places = [target(), target()];
    this.speeds = [target(), target()];
    const [s0, s1, s2] = net.scale;
    const gain = uniform(new T.Vector2((DT * s2) / s1, (DT * s1) / s0));
    const material = (fragmentShader, uniforms) =>
      new T.ShaderMaterial({
        vertexShader: screen,
        fragmentShader,
        uniforms: { ...uniforms, gain },
        depthTest: false,
        depthWrite: false,
        blending: T.NoBlending,
      });
    const [[w1, b1], [w2, b2], [w3, b3]] = net.layers;
    this.speeding = material(speeding, {
      place: uniform(null),
      speed: uniform(null),
      prior: uniform(this.prior),
      w1: uniform(blocks(w1, 32, 14)),
      w2: uniform(blocks(w2, 32, 32)),
      w3: uniform(blocks(w3, 3, 32)),
      b1: uniform(quads(b1)),
      b2: uniform(quads(b2)),
      b3: uniform(quads(b3)[0]),
      tick: uniform(0),
    });
    this.moving = material(moving, { place: uniform(null), speed: uniform(null) });
    this.mesh = new T.Mesh(new T.PlaneGeometry(2, 2), this.speeding);
    this.mesh.frustumCulled = false;
    this.camera = new T.Camera();
    // What the grains read: where they were, where they are, and how far between.
    this.uniforms = {
      swarmWas: uniform(this.first[0]),
      swarmIs: uniform(this.first[0]),
      swarmAt: uniform(0),
    };
    this.now = 0;
    this.ticks = 0;
    this.owed = 0;
  }
  render(renderer, dt) {
    this.owed = Math.min(this.owed + dt, 2 * DT);
    const saved = renderer.getRenderTarget();
    while (this.owed >= DT) {
      this.owed -= DT;
      const from = this.now,
        to = 1 - from;
      const place = this.ticks ? this.places[from].texture : this.first[0],
        speed = this.ticks ? this.speeds[from].texture : this.first[1];
      const draw = (material, target) => {
        this.mesh.material = material;
        renderer.setRenderTarget(target);
        renderer.render(this.mesh, this.camera);
      };
      this.speeding.uniforms.place.value = place;
      this.speeding.uniforms.speed.value = speed;
      this.speeding.uniforms.tick.value = (this.ticks % 997) / 7;
      draw(this.speeding, this.speeds[to]);
      this.moving.uniforms.place.value = place;
      this.moving.uniforms.speed.value = this.speeds[to].texture;
      draw(this.moving, this.places[to]);
      this.uniforms.swarmWas.value = place;
      this.uniforms.swarmIs.value = this.places[to].texture;
      this.now = to;
      this.ticks++;
    }
    this.uniforms.swarmAt.value = this.owed / DT;
    renderer.setRenderTarget(saved);
  }
  dispose() {
    for (const x of [...this.first, ...this.places, ...this.speeds, this.prior, this.speeding, this.moving, this.mesh.geometry])
      x.dispose();
  }
}
