import * as T from 'three';
import { fieldsGLSL } from './neural.js';
import { billboards, shader, uniform, additive, noCull } from './world.js';
import { cue, framing, greeting } from './greetings.js';
import { smooth } from './random.js';
import { verseIndex } from './score.js';
import { accents } from './shaders.js';

const layout = /* glsl */ `
${accents}
uniform vec4 titleBox,hand;
uniform vec3 signpost;
uniform float reveal,fade,clock;
uniform vec4 sound;
float arrival(vec2 p) {
  if(hand.x<-.34)p.x=abs(p.x-.5)*1.91;
  else if(hand.x>.39)p.x=1.-p.x;
  if(p.y>.687)return .039+.29*abs(p.x-.5);
  if(p.y>.479)return .141+.379*p.x;
  if(p.y>.163)return .266+.572*p.x;
  return .491+.454*p.x;
}
`;
const projection = /* glsl */ `
vec4 projectTitle(vec2 p){
  if(signpost.x==0.)return vec4(2.*p-1.,0.,1.);
  vec2 at=(p-.5)*signpost.x*vec2(1.,.625);
  return projectionMatrix*viewMatrix*vec4(at.x,at.y+signpost.y,signpost.z,1.);
}
`;
const surface = /* glsl */ `
${layout}
${projection}
varying vec2 st;
void main(){
  st=position.xy*.5+.5;
  gl_Position=projectTitle(st);
}
`;
const letters = /* glsl */ `
${layout}
uniform sampler2D ink;
uniform float shadeStrength;
varying vec2 st;
void main(){
  vec2 p=(st-titleBox.xy)/titleBox.zw+.5;
  float shade=(1.-smoothstep(.22,.84,length((p-.5)*vec2(1.,.81))))*shadeStrength*
    smoothstep(-.08,.39,reveal)*fade;
  if(signpost.x>0.)shade*=.28;
  vec4 paper=texture2D(ink,clamp(vec2(p.x,1.-p.y),0.,1.));
  float age=reveal-arrival(p);
  float alpha=paper.a*smoothstep(-.029,.096,age)*fade;
  float flash=exp(-abs(age-.046)*27.);
  float ray=exp(-abs(p.x-.17*p.y-.47-.74*sin(clock*.751))*34.);
  vec3 foil=pow(paper.rgb,vec3(1.96))*vec3(1.86,1.59,1.08);
  float wave=crest(p.x*.76+.24*p.y);
  foil*=mix(vec3(1.),vec3(.66,1.24,2.44),max(0.,hand.w)*.74);
  foil*=(1.+.19*ray)*shimmer(.14*sound.y+.61*wave+.21*strike.y);
  foil+=vec3(.93,.54,.22)*(2.68*flash+ray*.189);
  float a=alpha+shade*(1.-alpha);
  vec3 c=(foil*alpha+vec3(.002,.003,.013)*shade*(1.-alpha))/max(.0001,a);
  gl_FragColor=vec4(c,a);
}
`;
const dust = /* glsl */ `
${layout}
${projection}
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
  float glint=pow(shine,29.)*(.151+.039*sound.z)*smoothstep(.11,.25,age);
  vec2 center=target.xy;
  float twist=hand.y*drift*4.37+arm.z;
  vec2 path=vec2(-.16*hand.z+.16*arm.x,.241*arm.z+.075*facet.x);
  center+=drift*mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*path;
  center.y+=drift*.061*sin(5.1*clock+facet.z*4.+target.x*6.);
  center+=(1.-fade)*vec2(.056*facet.w,.119+.114*arm.w);
  vec2 p=titleBox.xy+(center-.5)*titleBox.zw;
  float r=(.0045+.0038*target.z+.0021*facet.y)*(1.+.42*shine)*shimmerSize(sound.z);
  disk=position.xy;
  p+=disk*r*titleBox.zw*vec2(1.,1.6);
  gl_Position=projectTitle(p);
  gold=mix(vec3(1.,.388,.048),vec3(1.,.87,.496),.5+.41*arm.y);
  gold=mix(gold,vec3(.31,.83,1.),max(.0,hand.w)*.77);
  gold*=fade*(glint*shimmer(crest(target.x))+light*(1.72+.89*facet.w+1.37*shine));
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

// A screen-space dedication or a physical sign above the lake. The latter
// goes through the real and mirrored cameras with the same particle paths.
export function inscription(w, message, placed = false, crest = w.emblem) {
  const source = greeting(message, crest);
  // The particle sampler already reads the entire canvas. Upload its
  // top-down RGBA bytes once, without a second canvas read or CPU flip.
  const ink = new T.DataTexture();
  ink.generateMipmaps = true;
  ink.magFilter = T.LinearFilter;
  ink.minFilter = T.LinearMipmapLinearFilter;
  const box = new T.Vector4();
  const u = {
    ...w.uniforms,
    ink: uniform(ink),
    // Keep the gold readable over sunlit snow and grass.
    shadeStrength: uniform(w.emblem ? 0.836 : 0.677),
    titleBox: uniform(box),
    signpost: uniform(new T.Vector3()),
    hand: uniform(new T.Vector4()),
    reveal: uniform(-1),
    fade: uniform(1),
  };
  const plane = noCull(
    new T.PlaneGeometry(2, 2),
    shader(u, surface, letters, { transparent: true, depthWrite: false, depthTest: placed }),
    41
  );
  const count = 2048;
  const g = billboards(count, { target: [new Float32Array(count * 3), 3] });
  const motes = noCull(g, shader(u, dust, light, { ...additive, depthTest: placed }), 42);
  w.camera.layers.enable(1);
  for (const mesh of [motes, plane]) {
    mesh.layers.set(placed ? 0 : 1);
    mesh.visible = false;
    w.scene.add(mesh);
  }
  return (t, q, side, position, following) => {
    const v = w.take.verse;
    u.hand.value.set(v[11], v[5], v[7], v[8]);
    const { balance, reveal, fade } = cue(q);
    const frame = framing(w.camera.aspect, side);
    const { x, y, width, height } = position || frame;
    if (placed) u.signpost.value.set(position.size, position.center, position.depth);
    else if (!position) {
      const fw = 1000 * w.camera.aspect;
      w.camera.setViewOffset(fw, 1000, frame.shiftX * fw * balance, frame.shiftY * 1000 * balance, fw, 1000);
    }
    // Rasterize when the visit starts, before the pen enters the shot.
    const data = q < 0.7 && source.update(t, g.attributes.target.array, w.seed ^ 78234, following);
    if (data) {
      ink.image = { data, width: source.canvas.width, height: source.canvas.height };
      ink.needsUpdate = true;
      g.attributes.target.needsUpdate = true;
    }
    if (placed) box.set(0.5, 0.5, 1, 1);
    else box.set(x, y + 0.007 * Math.sin(t * 0.41), width, height);
    u.reveal.value = reveal;
    u.fade.value = fade;
    plane.visible = motes.visible = !w.ending && reveal > -0.239 && fade > 0.0001;
    return { balance, reveal, fade, side, x: box.x, y: box.y, width: box.z, height: box.w };
  };
}

// Handwritten lines keep the message readable. The verse generator chooses
// which one, the pen direction, shape of the flight, timing, color and scale.
const greetings = {
  wishes: [
    ['All is', 'Bright'],
    ['Under the', 'Northern Lights'],
    ['Make a', 'Wish'],
    ['A little', 'Christmas Magic'],
    ['Let it', 'Snow'],
    ['Silent', 'Night'],
    ['Peace on', 'Earth'],
    ['Winter', 'Wonderland'],
    ['A sky full of', 'Stars'],
  ],
  railway: [
    ['Next stop', 'Christmas'],
    ['All aboard', 'Midwinter Express'],
    ['Northbound', 'At Midnight'],
    ['Special delivery', 'North Pole'],
    ['Home for', 'Christmas'],
  ],
};
const christmasDay = {
  wishes: [
    ['Merry', 'Christmas'],
    ['Comfort and', 'Joy'],
    ['Joy to', 'the World'],
    ['A Christmas', 'Wish'],
    ['Peace on', 'Earth'],
  ],
  railway: [
    ['Home for', 'Christmas'],
    ['Special delivery', 'Just for You'],
    ['All aboard', 'the Christmas Star'],
    ['Next stop', 'Christmas Morning'],
    ['A very merry', 'Christmas'],
  ],
};

export function dedication(w, scene, edition) {
  if (typeof document === 'undefined') return null;
  const lake = scene === 'wishes';
  const festive = edition?.name === 'musicbox';
  const lines = (festive ? christmasDay : greetings)[scene];
  let previous, current, hand, onset, span;
  const pen = inscription(
    w,
    () => ({ heading: current[0], script: current[1] }),
    lake,
    festive ? w.models.nets.carol.table() : null
  );
  return (t, age, duration, position) => {
    const v = w.take.verse;
    if (hand !== v) {
      hand = v;
      const choices = lines.filter((p) => p !== current && p !== previous);
      previous = current;
      current = choices[verseIndex(v, choices.length)];
      span = (lake ? 17.3 : 13.64) + 2.967 * v[6];
      onset = lake ? (0.46 + 0.194 * v[9]) * duration : duration - 6.31 + 1.384 * v[9];
    }
    const q = (age - onset) / span + 0.412;
    const state = pen(t, q, 0, position);
    return {
      ...state,
      words: current.join(' '),
      writingAt: t + (0.266 - q) * span,
      opensAt: onset - 0.354 * span,
      endsAt: onset + 0.364 * span,
      cover: smooth(0.068, 0.186, q) * (1 - smooth(0.636, 0.771, q)),
    };
  };
}
