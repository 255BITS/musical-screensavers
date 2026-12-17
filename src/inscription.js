import * as T from 'three';
import { fieldsGLSL } from './neural.js';
import { billboards, shader, uniform, additive, noCull } from './world.js';
import { cue, destinations, framing, greeting } from './greetings.js';
import { random } from './random.js';
import { screenVertex } from './shaders.js';

const layout = /* glsl */ `
uniform vec4 titleBox;
uniform float reveal,fade,clock;
uniform vec4 sound;
float arrival(vec2 p) {
  if(p.y>.687)return .039+.29*abs(p.x-.5);
  if(p.y>.479)return .141+.379*p.x;
  if(p.y>.163)return .266+.572*p.x;
  return .491+.454*p.x;
}
`;
const letters = /* glsl */ `
${layout}
uniform sampler2D ink;
varying vec2 st;
void main(){
  vec2 p=(st-titleBox.xy)/titleBox.zw+.5;
  float shade=(1.-smoothstep(.22,.84,length((p-.5)*vec2(1.,.81))))*.677*
    smoothstep(-.08,.39,reveal)*fade;
  vec4 paper=texture2D(ink,clamp(p,0.,1.));
  float age=reveal-arrival(p);
  float alpha=paper.a*smoothstep(-.029,.096,age)*fade;
  float flash=exp(-abs(age-.046)*27.);
  float ray=exp(-abs(p.x-.17*p.y-.47-.74*sin(clock*.751))*34.);
  vec3 foil=pow(paper.rgb,vec3(1.96))*vec3(1.86,1.59,1.08);
  foil*=1.+.26*ray+.08*sound.y;
  foil+=vec3(.93,.54,.22)*(2.68*flash+ray*.189);
  float a=alpha+shade*(1.-alpha);
  vec3 c=(foil*alpha+vec3(.002,.003,.013)*shade*(1.-alpha))/max(.0001,a);
  gl_FragColor=vec4(c,a);
}
`;
const dust = /* glsl */ `
${layout}
${fieldsGLSL}
uniform int laceRow;
attribute vec3 target;
varying vec2 disk;
varying vec3 gold;
void main(){
  ivec2 cell=fieldCell(laceRow,gl_InstanceID);
  vec4 arm=texelFetch(neuralA,cell,0);
  vec4 facet=texelFetch(neuralB,cell,0);
  float age=reveal-arrival(target.xy)+.043*arm.y+.035*(target.z-.5);
  float drift=1.-smoothstep(-.21,.031,age);
  float shine=max(0.,cos(clock*(2.14+facet.y)+target.z*137.));
  float light=smoothstep(-.238,-.098,age)*(1.-smoothstep(.019,.166,age));
  float glint=pow(shine,29.)*(.151+.297*sound.z)*smoothstep(.11,.25,age);
  vec2 center=target.xy;
  center+=drift*vec2(-.085+.161*arm.x,.241*arm.z+.075*facet.x);
  center.y+=drift*.061*sin(5.1*clock+facet.z*4.+target.x*6.);
  center+=(1.-fade)*vec2(.056*facet.w,.119+.114*arm.w);
  vec2 p=titleBox.xy+(center-.5)*titleBox.zw;
  float r=(.0045+.0038*target.z+.0021*facet.y)*(1.+.27*sound.z+.42*shine);
  disk=position.xy;
  p+=disk*r*titleBox.zw*vec2(1.,1.6);
  gl_Position=vec4(2.*p-1.,0.,1.);
  gold=mix(vec3(1.,.388,.048),vec3(1.,.87,.496),.5+.41*arm.y);
  gold*=fade*(glint+light*(1.72+.89*facet.w+1.37*shine));
}
`;
const light = /* glsl */ `
varying vec2 disk;
varying vec3 gold;
void main(){
  float d=dot(disk,disk);
  float core=exp(-d*38.)+.151*exp(-d*6.);
  float spoke=exp(-min(abs(disk.x),abs(disk.y))*39.-4.*d);
  gl_FragColor=vec4(gold*(core+.39*spoke),1.);
}
`;

// An independent screen-space layer. Both draws go through bloom and the
// film response. Keep lettering out of the planar reflection pass.
export function inscription(w, message) {
  const source = greeting(message);
  const ink = new T.CanvasTexture(source.canvas);
  const box = new T.Vector4();
  const u = {
    ...w.uniforms,
    ink: uniform(ink),
    titleBox: uniform(box),
    reveal: uniform(-1),
    fade: uniform(1),
  };
  const plane = noCull(
    new T.PlaneGeometry(2, 2),
    shader(u, screenVertex, letters, { transparent: true, depthWrite: false, depthTest: false }),
    41
  );
  const count = 2048;
  const g = billboards(count, { target: [new Float32Array(count * 3), 3] });
  const motes = noCull(g, shader(u, dust, light, { ...additive, depthTest: false }), 42);
  w.camera.layers.enable(1);
  for (const mesh of [motes, plane]) {
    mesh.layers.set(1);
    w.scene.add(mesh);
  }
  return (t, q, side) => {
    const { balance, reveal, fade } = cue(q);
    const { x, y, width, height, shiftX, shiftY } = framing(w.camera.aspect, side);
    const fw = 1000 * w.camera.aspect;
    w.camera.setViewOffset(fw, 1000, shiftX * fw * balance, shiftY * 1000 * balance, fw, 1000);
    if (source.update(t)) {
      ink.needsUpdate = true;
      destinations(source.canvas, g.attributes.target.array, random(w.seed ^ 78234));
      g.attributes.target.needsUpdate = true;
    }
    box.set(x, y + 0.007 * Math.sin(t * 0.41), width, height);
    u.reveal.value = reveal;
    u.fade.value = fade;
    plane.visible = motes.visible = reveal > -0.239 && fade > 0.0001;
    return { balance, reveal, fade, side, x, y, width, height };
  };
}
