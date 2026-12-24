// A ring on the pond has a cause: a firefly comes down, touches the water,
// flares, climbs away and puts its lantern out. The path is staging.
import * as T from 'three';
import { clamp, smooth } from '../../random.js';
import { shader } from '../../world.js';
import { additive, stageGLSL } from '../stage.js';

const fall = 0.9,
  away = 1.3;
export class Dippers {
  constructor(w) {
    this.flies = Array.from({ length: 6 }, () => ({ t: 9, x: 0, z: 0, size: 0, way: 1, wet: true }));
    this.geometry = new T.BufferGeometry();
    this.at = new T.BufferAttribute(new Float32Array(18), 3);
    this.lit = new T.BufferAttribute(new Float32Array(6), 1);
    this.geometry.setAttribute('position', this.at);
    this.geometry.setAttribute('lit', this.lit);
    const mesh = new T.Points(
      this.geometry,
      shader(
        { ...w.uniforms, tall: { value: 720 } },
        /* glsl */ `
        attribute float lit;
        uniform float tall;
        varying float v;
        void main(){
          v=lit;
          vec4 e=viewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*e;
          gl_PointSize=max(3.,(.13+.1*lit)*projectionMatrix[1][1]*tall/-e.z);
        }`,
        /* glsl */ `
        ${stageGLSL}
        varying float v;
        void main(){
          float r=length(gl_PointCoord*2.-1.);
          gl_FragColor=vec4(mix(dye[0],dye[2],.35)*v*(1.6*exp(-r*r*18.)+.45*exp(-r*r*4.)),1.);
        }`,
        additive,
      ),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 12;
    mesh.layers.enable(1);
    mesh.onBeforeRender = (renderer, _, camera, geometry, material) => {
      material.uniforms.tall.value = (renderer.getRenderTarget() || renderer.domElement).height;
    };
    w.scene.add(mesh);
    this.next = 0;
    this.step(0);
  }
  dip(x, z, size, way) {
    Object.assign(this.flies[this.next++ % this.flies.length], { t: 0, x, z, size, way, wet: false });
  }
  // ring(x, z, size) at the moment one touches.
  step(dt, ring) {
    for (let i = 0; i < this.flies.length; i++) {
      const f = this.flies[i];
      f.t += dt;
      const down = clamp(f.t / fall),
        up = clamp((f.t - fall) / away);
      if (!f.wet && f.t >= fall) {
        f.wet = true;
        ring(f.x, f.z, f.size);
      }
      this.at.setXYZ(
        i,
        f.x + f.way * (0.9 * (1 - down) * (1 - down) - 1.3 * up),
        0.03 + 1.5 * (1 - down * down * (3 - 2 * down)) + 1.9 * up * up,
        f.z,
      );
      const flare = 0.55 + 0.45 * Math.exp(-sqr((f.t - fall) * 6));
      this.lit.setX(i, f.t > fall + away ? 0 : smooth(0, 0.35, f.t) * (1 - smooth(0.5, 1, up)) * flare);
    }
    this.at.needsUpdate = this.lit.needsUpdate = true;
  }
}
const sqr = (x) => x * x;
