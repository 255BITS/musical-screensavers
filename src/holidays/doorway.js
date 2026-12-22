import * as T from 'three';
import { RIGHT, CANDLE, brass, lit, snow, stone, wood } from '../craft.js';
import { garland, wreath } from '../greens.js';
import { plume } from '../plume.js';
import { buffer } from '../post.js';
import { mix } from '../random.js';
import { noiseGLSL } from '../shaders.js';
import { noCull, shader, uniform } from '../world.js';

// The room with the snow globe has a window behind the camera, and that window
// is in a house of the village under the glass. So there are two frames for
// everything: the yard, where the carousel stands, and the room, a good deal
// smaller, behind the pane. `inward` and `outward` take one to the other.
const { sin, cos, max } = Math;
export const pane = { x: -5.45, y: 1.3, z: -3.55, yaw: 0.27, width: 1.86, height: 1.36 };
export const inside = { x: 0, y: 11.5, z: 50, width: 54 };
export const shrink = pane.width / inside.width;

const turn = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), pane.yaw);
export const outward = new T.Matrix4()
  .compose(new T.Vector3(pane.x, pane.y, pane.z), turn, new T.Vector3().setScalar(shrink))
  .multiply(new T.Matrix4().makeTranslation(-inside.x, -inside.y, -inside.z));
export const inward = outward.clone().invert();
const turnBack = turn.clone().invert();
const center = new T.Vector3(pane.x, pane.y, pane.z);
export const facing = new T.Vector3(sin(pane.yaw), 0, cos(pane.yaw));

// A point of the house: across, up and out from the middle of the window.
export const atPane = (x, y, z, out = new T.Vector3()) =>
  out.set(
    pane.x + x * cos(pane.yaw) + z * sin(pane.yaw),
    pane.y + y,
    pane.z - x * sin(pane.yaw) + z * cos(pane.yaw)
  );
export const beyond = (p) => (p.x - pane.x) * facing.x + (p.z - pane.z) * facing.z;

const timber = wood(0x4a2b27),
  trim = wood(0x6f3c2e);

export function lodge(w, b) {
  const W = pane.width,
    H = pane.height,
    wide = 3.3,
    eaves = 2.62,
    ridge = 4.15,
    deep = 2.5;
  b.at(pane.x, 0, pane.z, [0, pane.yaw, 0], () => {
    const back = -0.09 - deep / 2;
    b.box(stone(0x6d5f63), 0, 0.2, back, wide + 0.18, 0.62, deep + 0.18);
    b.box(0xb98a5c, 0, eaves / 2 + 0.1, back, wide, eaves - 0.1, deep);
    b.polygon(
      0xb98a5c,
      [
        [-wide / 2, eaves],
        [0, ridge],
        [wide / 2, eaves],
      ],
      back,
      deep
    );
    // The frame of the house, dark beams on pale plaster.
    for (const s of [-1, 1]) {
      b.box(timber, s * (wide / 2 - 0.08), 1.42, -0.06, 0.17, 2.5, 0.14);
      b.box(timber, s * (W / 2 + 0.2), 2.32, -0.06, 0.1, 0.62, 0.1);
      b.box(timber, s * 0.52, 3.06, -0.06, 0.1, 0.86, 0.1);
      const slant = -s * Math.atan2(ridge - eaves, wide / 2);
      const long = Math.hypot(ridge - eaves, wide / 2) + 0.5;
      b.at(s * (wide / 4 + 0.13), (eaves + ridge) / 2 - 0.02, back + 0.1, [0, 0, slant], () => {
        b.box(timber, 0, 0.06, 0, long, 0.17, deep + 0.62);
        b.box(0x5b2b2c, 0, 0.17, 0, long + 0.06, 0.08, deep + 0.7);
        b.soft(snow, 0, 0.31, 0, long + 0.05, 0.26, deep + 0.72, null, 0.4);
      });
    }
    b.box(timber, 0, eaves, -0.05, wide + 0.12, 0.14, 0.16);
    b.box(timber, 0, 0.5, -0.05, wide + 0.12, 0.1, 0.16);
    b.box(timber, 0, 3.48, -0.05, 1.42, 0.1, 0.12);
    // The big window. Bars in thirds leave the middle free to look through.
    const mid = pane.y;
    for (const s of [-1, 1]) {
      b.box(trim, s * (W / 2 + 0.06), mid, 0.03, 0.12, H + 0.22, 0.14);
      b.box(trim, s * (W / 6), mid, 0.028, 0.035, H, 0.05);
      b.box(wood(0x2f4a42), s * (W / 2 + 0.33), mid, 0.0, 0.36, H + 0.1, 0.06);
      for (let k = 0; k < 7; k++)
        b.box(wood(0x3a5a50), s * (W / 2 + 0.33), mid + (k - 3) * 0.18, 0.035, 0.29, 0.1, 0.03);
    }
    b.box(trim, 0, mid + H / 2 + 0.06, 0.03, W + 0.24, 0.12, 0.14);
    b.box(trim, 0, mid + H / 4, 0.028, W, 0.035, 0.05);
    b.box(trim, 0, mid - H / 2 - 0.06, 0.1, W + 0.34, 0.12, 0.3);
    b.soft(snow, 0, mid - H / 2 + 0.03, 0.15, W + 0.3, 0.11, 0.2, null, 0.4);
    b.soft(snow, 0, mid + H / 2 + 0.15, 0.05, W + 0.26, 0.09, 0.16, null, 0.4);
    // A round light under the ridge, a string of lamps along the eaves.
    b.cyl(timber, 0, 3.06, -0.03, 0.3, 0.12, [RIGHT, 0, 0], 24);
    const attic = lit(0xffb457, 1.35);
    b.cyl(attic, 0, 3.06, 0.02, 0.23, 0.06, [RIGHT, 0, 0], 24);
    b.box(timber, 0, 3.06, 0.06, 0.48, 0.03, 0.03);
    b.box(timber, 0, 3.06, 0.06, 0.03, 0.48, 0.03);
    b.glow(0, 3.06, 0.14, 0.6, attic, 0.4);
    for (const s of [-1, 1])
      for (let k = 0; k < 11; k++) {
        const u = (k + 0.5) / 11;
        const x = s * u * (wide / 2 + 0.16),
          y = ridge + 0.02 - u * (ridge - eaves + 0.15);
        b.lamp(x, y - 0.1, 0.32, 0.026, CANDLE, 3, 6, k * 0.7 + s);
      }
    garland(b, (u) => [(W + 0.5) * (u - 0.5), mid + H / 2 + 0.2 - 0.1 * sin(Math.PI * u), 0.16], 30, 0.055);
    wreath(b, 0, 2.6, 0.12, 0.24);
    b.box(stone(0x8c4a38), 0.95, 3.75, back - 0.3, 0.46, 1.6, 0.46);
    b.box(timber, 0.95, 4.5, back - 0.3, 0.56, 0.14, 0.56);
    b.soft(snow, 0.95, 4.63, back - 0.3, 0.56, 0.14, 0.56, null, 0.4);
    // A lamp beside the window.
    b.box(brass, W / 2 + 0.33, 2.25, 0.12, 0.05, 0.05, 0.22);
    b.lamp(W / 2 + 0.33, 2.12, 0.24, 0.06, CANDLE, 3, 6, 2.2);
  });
  const smoke = atPane(0.95, 0, -1.65);
  plume(w, w.scene, smoke.x, 4.7, smoke.z, {
    size: 0.9,
    wind: 1.2,
    count: 60,
    period: 5.4,
    heat: 0,
    tint: 0x8586ad,
  });
}

const vertex = /* glsl */ `
uniform mat4 stamp;
varying vec4 seen;
varying vec2 st;
void main(){
  vec4 p=modelMatrix*vec4(position,1.);
  seen=stamp*p;
  st=position.xy;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;
const fragment = /* glsl */ `
${noiseGLSL}
uniform sampler2D view;
uniform vec2 span,half2;
uniform vec4 rings[8]; // where a reindeer came through, and when
uniform float clock,frost;
varying vec4 seen;
varying vec2 st;
void main(){
  vec2 bend=vec2(0.);
  float lit=0.;
  for(int i=0;i<8;i++){
    float age=clock-rings[i].z;
    vec2 d=st-rings[i].xy;
    float r=length(d),wave=exp(-pow((r-1.1*age)*11.,2.))*smoothstep(0.,.05,age)*exp(-2.2*age);
    bend+=d/max(r,.02)*wave*.02;
    lit+=wave;
  }
  vec2 q=clamp(seen.xy/seen.w*.5+.5+bend,.002,.998);
  vec3 c=texture2D(view,q*span).rgb+vec3(1.,.82,.5)*lit*.5;
  // Frost has grown in from the corners.
  vec2 edge=half2-abs(st);
  float corner=1.-smoothstep(0.,.46,edge.x+edge.y);
  float ice=corner*(.2+1.5*fbm(st*vec2(9.,8.)+fbm(st*21.)*1.4));
  c=mix(c,vec3(.62,.72,.9)+c*.25,clamp(ice*frost,0.,.72));
  gl_FragColor=vec4(c,1.);
}`;

// What is behind the pane: the whole room again, seen by a second camera from
// the same place. While the window is large the picture is taken anew for every
// frame. Later the last one stays in the frame like a photograph.
export class Window {
  constructor(w) {
    this.w = w;
    this.lens = new T.PerspectiveCamera(36, 1, 1, 600);
    this.target = buffer(16, 16, true, true);
    this.stamp = new T.Matrix4();
    this.span = new T.Vector2(1, 1);
    this.rings = Array.from({ length: 8 }, () => new T.Vector4(0, 0, -99, 0));
    this.frost = uniform(1);
    const shape = new T.PlaneGeometry(pane.width, pane.height);
    const half = new T.Vector2(pane.width / 2, pane.height / 2);
    this.mesh = noCull(
      shape,
      shader(
        {
          view: uniform(this.target.texture),
          stamp: uniform(this.stamp),
          span: uniform(this.span),
          half2: uniform(half),
          rings: uniform(this.rings),
          clock: w.uniforms.clock,
          frost: this.frost,
        },
        vertex,
        fragment
      )
    );
    // The house in the globe in the room has a window too, too small to matter.
    this.plain = noCull(
      shape,
      shader(
        {},
        'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        'void main(){gl_FragColor=vec4(.95,.42,.13,1.);}'
      )
    );
    for (const mesh of [this.mesh, this.plain]) {
      mesh.position.copy(center);
      mesh.rotation.y = pane.yaw;
      w.scene.add(mesh);
    }
    this.plain.visible = false;
    this.live = false;
    this.taken = false;
  }
  // `eye` is a camera in the yard. Close by the picture needs all of the
  // screen, and further off only as many points as the window covers there.
  take(renderer, width, height, eye, inner) {
    const { lens, target, stamp, span } = this;
    const limit = Math.min(1, 2560 / Math.max(width, height));
    const w = Math.round(width * limit),
      h = Math.round(height * limit);
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    const far = max(0.001, eye.position.distanceTo(center));
    lens.position.copy(eye.position);
    let vw = w,
      vh = h;
    const near = beyond(eye.position) < 2.6;
    if (near) {
      lens.quaternion.copy(eye.quaternion);
      lens.fov = eye.fov;
      lens.aspect = eye.aspect;
      lens.view = eye.view ? { ...eye.view } : null;
    } else {
      lens.lookAt(center);
      const tall = (2.12 * Math.atan(Math.hypot(pane.width, pane.height) / 2 / far) * 180) / Math.PI;
      lens.fov = tall;
      lens.aspect = 1;
      lens.view = null;
      const share = Math.tan((tall * Math.PI) / 360) / Math.tan((eye.fov * Math.PI) / 360);
      vw = vh = Math.max(16, Math.min(h, Math.ceil(h * share * 1.15)));
    }
    // From the yard to the room.
    lens.position.applyMatrix4(inward);
    lens.quaternion.premultiply(turnBack);
    // Nobody who stands well outside belongs in the picture.
    lens.near = max(0.1, (near ? 0.35 * beyond(eye.position) : far - 1.3) / shrink);
    lens.far = far / shrink + 330;
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    stamp.copy(lens.matrixWorld).invert().premultiply(lens.projectionMatrix).multiply(inward);
    span.set(vw / w, vh / h);
    target.viewport.set(0, 0, vw, vh);
    const saved = renderer.getRenderTarget();
    const back = inner(far / shrink + inside.z);
    const { visible } = this.mesh;
    this.mesh.visible = false;
    this.plain.visible = true;
    try {
      renderer.setRenderTarget(target);
      renderer.render(this.w.scene, lens);
    } finally {
      renderer.setRenderTarget(saved);
      this.mesh.visible = visible;
      this.plain.visible = false;
      back();
    }
    this.size = width * 10000 + height;
    this.taken = true;
  }
  dispose() {
    this.target.depthTexture.dispose();
    this.target.dispose();
  }
}

// The way out: from in front of the globe back through the pane, past the
// carousel on its left and round to where the village was first seen.
const ways = Array.from({ length: 4 }, () => new T.Vector3());
export function backwards(u, from, to, out) {
  const [a, b, c, d] = ways;
  a.copy(from).applyMatrix4(outward);
  b.copy(a).addScaledVector(facing, 5.4);
  c.set(-4.1, 2.1, 8.6);
  d.copy(to);
  const v = 1 - u;
  return out
    .copy(a)
    .multiplyScalar(v * v * v)
    .addScaledVector(b, 3 * v * v * u)
    .addScaledVector(c, 3 * v * u * u)
    .addScaledVector(d, u * u * u);
}
const p = new T.Vector3(),
  q = new T.Vector3();
// Look from one thing to the other by turning the head, never through the floor.
export function glance(eye, from, to, u, out) {
  p.copy(from).sub(eye).normalize();
  q.copy(to).sub(eye);
  const far = mix(1, q.length(), u);
  q.normalize();
  return out.copy(p).lerp(q, u).normalize().multiplyScalar(far).add(eye);
}
