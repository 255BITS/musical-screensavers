// The song title is what the gods are made of. Grains sift down from the foot of
// the figure, in the order in which a pen would write, and swarm into letters in
// the air below it: the same stone, lit by the same lamp from the same side. Each
// hovers about its place as a midge does in its swarm, moved by a network that
// learned from recorded midges (reliquary-swarm.js). Then they lose their hold and
// fall on into the dark.
import * as T from 'three';
import { inscribe, readable, wordsGLSL } from '../words.js';
import { shader, uniform } from '../../world.js';
import { Swarm } from './reliquary-swarm.js';

const EM = 0.056, // of the height of the picture
  ROOM = 0.5, // of its width, the longest line
  LOW = -0.5; // middle of the writing, above the controls
const GRAINS = 9 * 2048;

const vertex = /* glsl */ `
${wordsGLSL}
uniform vec3 nameAt,nameRight,nameUp;
uniform vec3 stoneTint,veinTint,lampTint,coolTint;
uniform float clock,sizeAt,swarmAt;
uniform highp sampler2D swarmWas,swarmIs;
varying vec4 grain;
float rnd(float a){return fract(sin(a*91.3+.7)*43758.5453);}
// The mottle of the stone.
float blotch(vec2 p){
  vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);
  float n=i.x+57.*i.y;
  return mix(mix(rnd(n*.013),rnd((n+1.)*.013),f.x),mix(rnd((n+57.)*.013),rnd((n+58.)*.013),f.x),f.y);
}
void main(){
  float i=float(gl_VertexID);
  vec4 home=wordsHome(gl_VertexID%2048);
  float a=rnd(i),b=rnd(i+.31),c=rnd(i+.77);
  // A few stay loose about the letters.
  float stray=step(.965,rnd(i+.23));
  // Down from above, and to rest.
  float come=clamp(wordsTake.x*1.75-home.z*.55-c*.2,0.,1.);
  float e=come*come*(3.-2.*come);
  float leave=clamp(wordsTake.y*1.6-home.z*.35-a*.25,0.,1.);
  // Its place in its swarm, as the network flies it; the swarm draws tight as it
  // settles and comes apart as it goes.
  int k=gl_VertexID%8192;
  ivec2 cell=ivec2(k%128,k/128);
  vec3 r=mix(texelFetch(swarmWas,cell,0).xyz,texelFetch(swarmIs,cell,0).xyz,swarmAt);
  float spread=mix(.55,.019,e)+.5*leave*leave+.13*stray;
  vec2 p=home.xy+r.xy*spread;
  float d=words(p).d;
  // Carved: the side of a stroke that faces the lamp is bright.
  vec2 rise=vec2(words(p+vec2(.022,0.)).d-words(p-vec2(.022,0.)).d,words(p+vec2(0.,.022)).d-words(p-vec2(0.,.022)).d)/.044;
  float edge=1.-smoothstep(0.,.045,d);
  float side=dot(-rise,vec2(-.65,.76))*edge;
  vec2 q=p+(1.-e)*vec2((a-.5)*.8,1.6+2.4*b);
  q+=leave*leave*vec2(b-.5,-1.2-2.*c);
  float deep=r.z*spread+(c-.5)*.04+(1.-e)*(b-.5);
  vec3 at=nameAt+nameRight*(q.x-.5*wordsBox.x)+nameUp*(q.y-.3)+normalize(cross(nameRight,nameUp))*length(nameUp)*deep;
  gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
  vec3 stone=stoneTint/max(.01,max(stoneTint.r,max(stoneTint.g,stoneTint.b)));
  vec3 lamp=lampTint/max(.01,max(lampTint.r,max(lampTint.g,lampTint.b)));
  vec3 cool=coolTint/max(.01,max(coolTint.r,max(coolTint.g,coolTint.b)));
  // The shaded side takes the color of the windows.
  vec3 col=mix(stone,vec3(1.),.4)*mix(vec3(1.),lamp,.55)*(.22+.42*b+1.*blotch(p*7.)*blotch(p*19.+31.));
  col=mix(col,col*cool*.45,clamp(-side*1.3,0.,1.));
  col+=lamp*.6*max(0.,side);
  if(rnd(i+.53)>.9)col=mix(col,veinTint*1.4+.05,.7);
  if(rnd(i+.11)>.985)col*=1.8+.8*sin(clock*(1.+2.*a)+40.*b);
  // Those still on the way are dim and thin, so that the fall stays dust.
  float there=wordsTake.z*(.25+.75*e)*(1.-leave)*step(.001,come)*max(smoothstep(-.035,0.,d),.16+.3*stray);
  grain=vec4(col,there);
  float em=length(nameUp);
  gl_PointSize=max(1.6,em*(.032+.045*b*b)*(1.-.35*stray)*sizeAt/gl_Position.w*.5)*(1.+.5*(1.-e));
  if(there<=0.)gl_Position=vec4(2.,2.,2.,1.);
}
`;
const fragment = /* glsl */ `
varying vec4 grain;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float r=dot(q,q);
  if(r>1.)discard;
  // A crumb of stone, lit from the upper left.
  gl_FragColor=vec4(grain.rgb*(.85+.3*dot(q,vec2(-.6,-.7))),grain.a*(1.-smoothstep(.55,1.,r)));
}
`;

// ready(): the figure stands, and there is room kept below it. sizeAt: height of
// the picture times the lens, for the size of a grain.
export function inscription(w, { tints, sizeAt, ready, swarm: bytes }) {
  const swarm = new Swarm(bytes, Math.floor((w.design[0] + 2) * 1e8));
  const u = w.uniforms;
  Object.assign(u, {
    nameAt: uniform(new T.Vector3()),
    nameRight: uniform(new T.Vector3(1, 0, 0)),
    nameUp: uniform(new T.Vector3(0, 1, 0)),
  });
  const from = new T.Vector3(),
    to = new T.Vector3(),
    up = new T.Vector3(),
    ray = new T.Vector3(),
    ahead = new T.Vector3();
  const words = inscribe(w, 'reliquary', {
    rows: 2,
    seen() {
      if (!ready()) return 0;
      const half = u.nameRight.value;
      from.copy(u.nameAt.value).addScaledVector(half, -0.5 * words.box.x);
      to.copy(u.nameAt.value).addScaledVector(half, 0.5 * words.box.x);
      return readable(w.camera, from, to, up.copy(u.nameUp.value));
    },
  });
  // Hung in the plane of the figure, square to us, and there it stays.
  const goal = new T.Vector3();
  const hang = (k) => {
    const { camera } = w;
    camera.getWorldDirection(ahead);
    const far = -camera.position.dot(ahead);
    ray.set(0, LOW, 0.5).unproject(camera).sub(camera.position);
    goal.copy(camera.position).addScaledVector(ray, far / ray.dot(ahead));
    u.nameAt.value.lerp(goal, k);
    const high = 2 * far * Math.tan((camera.fov * Math.PI) / 360),
      em = Math.min(EM * high, (ROOM * high * camera.aspect) / Math.max(1, words.box.x));
    u.nameRight.value.lerp(goal.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(em), k);
    u.nameUp.value.lerp(goal.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(em), k);
  };
  // The camera may still be drawing back as they fall: they drift after it.
  let before = 0;
  w.updates.push((t) => {
    const dt = Math.max(0, Math.min(0.1, t - before));
    before = t;
    hang(u.wordsTake.value.z > 0 ? -Math.expm1(-1.4 * dt) : 1);
    points.visible = u.wordsTake.value.z > 0 || t < 0.5;
  });
  const geometry = new T.BufferGeometry();
  geometry.setDrawRange(0, GRAINS);
  const points = new T.Points(
    geometry,
    shader({ ...u, ...tints, ...swarm.uniforms, sizeAt }, vertex, fragment, {
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  );
  points.frustumCulled = false;
  points.renderOrder = 6;
  w.scene.add(points);
  // The swarm flies only while there is a title, or one about to be.
  let last = 0;
  words.fly = (renderer) => {
    const dt = Math.max(0, Math.min(0.1, w.time - last));
    last = w.time;
    if (u.wordsTake.value.z > 0 || words.due) swarm.render(renderer, dt);
  };
  words.dispose = () => swarm.dispose();
  return words;
}
