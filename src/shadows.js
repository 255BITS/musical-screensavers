import * as T from 'three';
import { billboards, noCull, shader } from './world.js';

// Small, soft contact shadows on horizontal surfaces. All footprints
// share a single instanced draw, including shadows in the lake reflection.
export function contacts(w, shapes, parent = w.scene) {
  const loc = [],
    footprint = [];
  for (const [x, y, z, rx, rz, opacity = 0.66, angle = 0] of shapes) {
    loc.push(x, y, z);
    footprint.push(rx, rz, opacity, angle);
  }
  const mesh = billboards(shapes.length, { centerPoint: [loc, 3], dimensions: [footprint, 4] });
  const m = shader(
    {},
    /* glsl */ `
attribute vec3 centerPoint;
attribute vec4 dimensions;
varying vec3 fade;
void main(){
  vec2 p=position.xy*dimensions.xy;
  float c=cos(dimensions.w),s=sin(dimensions.w);
  vec2 q=mat2(c,-s,s,c)*p;
  vec3 point=centerPoint+vec3(q.x,0.,q.y);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
  fade=vec3(position.xy,dimensions.z);
}`,
    /* glsl */ `
varying vec3 fade;
void main(){
  float d=dot(fade.xy,fade.xy);
  float alpha=fade.z*pow(max(0.,1.-d),1.68);
  gl_FragColor=vec4(.006,.0014,.0047,alpha);
}`,
    { transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true }
  );
  parent.add(noCull(mesh, m, -1));
}
