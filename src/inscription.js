import * as T from 'three';
import { fieldsGLSL } from './neural.js';
import { billboards, shader, uniform, additive, noCull } from './world.js';
import { cue, framing, greeting, playerInset } from './greetings.js';
import { holidayInk } from './holiday-ink.js';
import { winterVerse } from './verses.js';
import { accents } from './shaders.js';

const layout = /* glsl */ `
${accents}
uniform vec4 titleBox,hand;
uniform vec3 signpost;
uniform float reveal,fade,clock;
uniform vec4 sound, strokes[54];
void writing(vec2 p,out vec4 shape,out vec4 color){
  float u=clamp(p.x,0.,1.)*8.;
  int i=min(7,int(u));
  int band=p.y>.687?2:p.y>.479?1:0;
  int j=2*(band*9+i);
  shape=mix(strokes[j],strokes[j+2],u-float(i));
  color=mix(strokes[j+1],strokes[j+3],u-float(i));
}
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
uniform float shadeStrength,halo;
varying vec2 st;
void main(){
  vec2 p=(st-titleBox.xy)/titleBox.zw+.5;
  float shade=(1.-smoothstep(.22,.84,length((p-.5)*vec2(1.,.81))))*shadeStrength*
    smoothstep(-.08,.39,reveal)*fade;
  if(signpost.x>0.)shade*=.28;
  // In open sky the letters bring a soft shadow of their own shape.
  if(halo>0.){
    vec2 at=clamp(vec2(p.x,1.-p.y),0.,1.);
    float near=texture2D(ink,at,3.).a,wide=texture2D(ink,at,5.).a;
    shade=halo*min(1.,1.1*near+1.3*wide)*smoothstep(-.029,.2,reveal-arrival(p))*fade*fade;
  }
  // The same local field steers the first sparks, the moving gold
  // along the strokes, and the grains that lift off on the last note.
  vec4 gesture,metal;
  writing(p,gesture,metal);
  float wet=metal.x+.6*gesture.w;
  float release=smoothstep(.0,.95,1.-fade);
  vec2 edge=vec2(.0033*metal.y,.0056*gesture.y);
  p-=edge;
  vec4 paper=texture2D(ink,clamp(vec2(p.x,1.-p.y),0.,1.));
  float age=reveal-arrival(p)+.029*metal.w;
  float alpha=paper.a*smoothstep(-.029,.096,age)*fade*(1.-release*.37);
  float flash=exp(-abs(age-.046)*27.);
  float ray=exp(-abs(p.x-.17*p.y-.47-.74*sin(clock*.751))*34.);
  vec3 foil=pow(paper.rgb,vec3(1.96))*vec3(1.86,1.59,1.08);
  float wave=crest(p.x*.76+.24*p.y);
  float ice=smoothstep(-.17,.97,-metal.z*.74+hand.w*.51);
  foil*=mix(vec3(1.01,.916,.91),vec3(.48,1.23,2.79),ice*.82);
  float rim=smoothstep(.12,.97,.51+.63*metal.y+.44*gesture.x);
  foil*=1.+.16*wet+.24*rim*max(0.,gesture.w);
  foil+=vec3(.49,.31,.147)*smoothstep(.38,1.,wet)*smoothstep(-.21,.32,age);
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
  vec4 gesture,metal;
  writing(target.xy,gesture,metal);
  float age=reveal-arrival(target.xy)+.043*arm.y+.035*(target.z-.5)+.029*metal.w;
  float drift=1.-smoothstep(-.21,.031,age);
  float shine=max(0.,cos(clock*(2.14+facet.y)+target.z*137.));
  float light=smoothstep(-.238,-.098,age)*(1.-smoothstep(.019,.166,age));
  float glint=pow(shine,29.)*(.151+.039*sound.z)*smoothstep(.11,.25,age);
  vec2 edge=vec2(.0033*metal.y,.0056*gesture.y);
  vec2 center=target.xy+edge;
  float twist=hand.y*drift*4.37+arm.z;
  vec2 path=vec2(-.16*hand.z+.16*arm.x,.241*arm.z+.075*facet.x);
  center+=drift*mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*path;
  float loop=sin(clock*1.67+target.z*11.72+3.33*gesture.z);
  center+=drift*(vec2(.156,.222)*gesture.xy+.052*loop*vec2(gesture.z,arm.x));
  float free=smoothstep(.0,.96,1.-fade);
  center+=free*vec2(.105*facet.w-.176*gesture.x+.053*loop,
    .19*metal.y+.129*arm.w+.163*gesture.y);
  light+=free*smoothstep(.17,.36,age)*(.87+.39*gesture.w);
  vec2 p=titleBox.xy+(center-.5)*titleBox.zw;
  float r=(.0045+.0038*target.z+.0021*facet.y)*(1.+.42*shine)*shimmerSize(sound.z);
  disk=position.xy;
  p+=disk*r*titleBox.zw*vec2(1.,1.6);
  gl_Position=projectTitle(p);
  gold=mix(vec3(1.,.388,.048),vec3(1.,.87,.496),.5+.41*arm.y);
  gold=mix(gold,vec3(.26,.79,1.),smoothstep(-.17,.97,-.74*metal.z+hand.w*.51)*.93);
  gold*=fade*(1.+.39*gesture.w)*(glint*shimmer(crest(target.x))+light*(1.56+.83*facet.w+1.28*shine));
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
export function inscription(w, message, placed = false, crest = w.emblem, scene = w.holiday?.name) {
  const script = holidayInk(scene, w.seed);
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
    shadeStrength: uniform(w.shade ?? (w.emblem ? 0.836 : 0.677)),
    halo: uniform(w.titleHalo ?? 0),
    titleBox: uniform(box),
    signpost: uniform(new T.Vector3()),
    hand: uniform(new T.Vector4()),
    strokes: uniform(script.bands),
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
    const inset = playerInset(w.viewer);
    const frame = framing(w.camera.aspect, side, inset);
    const { x, y, width, height } = position || frame;
    if (!placed) w.captionArea = position || frame;
    if (placed) u.signpost.value.set(position.size, position.center, position.depth);
    else if (!position) {
      const fw = 1000 * w.camera.aspect;
      // Cap the lift when the tree is already tall in a square viewport.
      // The star should stay in the sky while the card is being written.
      const lift = inset ? Math.min(frame.shiftY, 0.154) : frame.shiftY;
      w.camera.setViewOffset(fw, 1000, frame.shiftX * fw * balance, lift * 1000 * balance, fw, 1000);
    }
    // Rasterize when the visit starts, before the pen enters the shot.
    const shown = !w.ending && reveal > -0.239 && fade > 0.0001;
    const data = q < 0.7 && source.update(t, g.attributes.target.array, w.seed ^ 78234, following, !shown);
    if (data) {
      ink.image = { data, width: source.canvas.width, height: source.canvas.height };
      ink.needsUpdate = true;
      g.attributes.target.needsUpdate = true;
    }
    if (placed) box.set(0.5, 0.5, 1, 1);
    else box.set(x, y + 0.007 * Math.sin(t * 0.41), width, height);
    if (w.shade !== undefined) u.shadeStrength.value = w.shade;
    u.reveal.value = reveal;
    u.fade.value = fade;
    plane.visible = motes.visible = shown;
    if (motes.visible) script.read(t, v, w.air);
    return { balance, reveal, fade, side, x: box.x, y: box.y, width: box.z, height: box.w };
  };
}

// Handwritten lines keep the message readable. The verse generator chooses
// which one, the pen direction, shape of the flight, timing, color and scale.
export function dedication(w, scene, edition) {
  if (typeof document === 'undefined') return null;
  const verse = winterVerse(scene, edition);
  const pen = inscription(
    w,
    verse.message,
    scene === 'wishes',
    edition?.name === 'musicbox' ? w.models.nets.carol.table() : null,
    scene
  );
  return (t, age, duration, position) => {
    const { q, ...state } = verse.read(t, age, duration, w.take.verse);
    return { ...pen(t, q, 0, position), ...state };
  };
}
