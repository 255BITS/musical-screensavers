import * as T from 'three';
import { gradual } from '../../gradual.js';
import { clamp } from '../../random.js';
import { uniform } from '../../world.js';
import { backdrop, studio } from '../stage.js';
import { Flight } from './fractal-flight.js';
import { readPainter, Skins } from './fractal-skin.js';
import { Walls } from './fractal-space.js';

// The nave of wings. An endless flight through a cathedral that is folded out of mirrors
// and balls (fractal-space.js). Its panes are the skins of beetles, wasps, moths and
// shells, painted live by a ParticleGAN that wanders from one to the next.
let painter;

export const fractal = gradual(function* (models, seed) {
  const w = studio(models, seed, 'fractal', { bloom: 0.16, exposure: 1 });
  const u = w.uniforms;
  const four = () => uniform(new T.Vector4());
  const bytes = models.skins.fractal;
  yield;
  painter ??= yield* readPainter.steps(bytes);
  yield;
  const skins = new Skins(painter, seed);
  yield;
  Object.assign(u, skins.uniforms, {
    shape: four(),
    shift: four(),
    way: four(),
    aisle: four(),
    finest: uniform(0.2),
    whole: uniform(new T.Vector2(8, 8)),
    light: four(),
    rays: uniform(new T.Matrix3()),
    stand: uniform(new T.Vector3()),
  });
  const walls = new Walls(w, paint);
  yield;
  backdrop(
    w,
    /* glsl */ `
    uniform sampler2D walls;
    uniform vec2 whole,size;
    // A step in an edge is smoothed along that edge.
    vec3 look(vec2 at){return textureLod(walls,at,0.).rgb;}
    float glow(vec2 at){vec3 c=look(at);return sqrt(dot(c,vec3(.3,.55,.15)));}
    vec3 sky(vec3,vec2){
      vec2 at=gl_FragCoord.xy/whole,px=1./size;
      vec3 c=look(at);
      float m=sqrt(dot(c,vec3(.3,.55,.15))),a=glow(at-px),b=glow(at+vec2(px.x,-px.y)),d=glow(at+vec2(-px.x,px.y)),e=glow(at+px);
      float lo=min(m,min(min(a,b),min(d,e))),hi=max(m,max(max(a,b),max(d,e)));
      if(hi-lo<max(.03,.12*hi))return c;
      vec2 way=vec2(d+e-a-b,a+d-b-e);
      way=clamp(way/(min(abs(way.x),abs(way.y))+.03*(a+b+d+e)+1e-3),-6.,6.)*px;
      vec3 near=.5*(look(at-way/6.)+look(at+way/6.)),wide=.5*near+.25*(look(at-.5*way)+look(at+.5*way));
      float g=sqrt(dot(wide,vec3(.3,.55,.15)));
      return g<lo||g>hi?near:wide;
    }`,
  );
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const flight = new Flight(w.rng, w.design, still);
  w.simulations.push((dt) => {
    const { resonance } = w.meter;
    flight.step(dt, {
      low: clamp((resonance[0] + resonance[1] + resonance[2]) / 3),
      mid: clamp((resonance[3] + resonance[4] + resonance[5] + resonance[6]) / 4),
      foresight: w.foresight,
    });
  });
  let time = 0;
  const x = new T.Vector3(),
    y = new T.Vector3(),
    z = new T.Vector3();
  w.updates.push((t, fraction) => {
    time = t;
    const v = flight.view(fraction);
    u.shape.value.fromArray(v.shape);
    u.shift.value.fromArray(v.shift);
    u.aisle.value.fromArray(v.aisle);
    u.finest.value = v.fine;
    u.light.value.fromArray(v.light);
    u.stand.value.fromArray(v.stand);
    // The nave runs along +z here, and the camera looks down -z: x changes its sign.
    const { yaw, pitch, tilt } = v,
      ahead = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const eye = [-v.stand[0], v.stand[1], 0];
    w.camera.up.set(Math.sin(tilt), Math.cos(tilt), 0);
    w.view(
      eye,
      eye.map((a, i) => a + 6 * ahead[i]),
      74,
      1.5,
    );
    const { elements: e } = w.camera.matrixWorld,
      half = 1 / w.camera.projectionMatrix.elements[5];
    x.set(-e[0], e[1], -e[2]).multiplyScalar(half);
    y.set(-e[4], e[5], -e[6]).multiplyScalar(half);
    z.set(e[8], -e[9], e[10]);
    u.rays.value.set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z);
    u.aspect.value = w.camera.aspect;
    u.way.value.set(...v.way, 0);
  });
  w.prepass = (renderer, width, height) => {
    skins.paint(renderer, time);
    const tall = 2 / w.camera.projectionMatrix.elements[5];
    walls.paint(renderer, width, height, tall);
    u.whole.value.set(width, height);
  };
  w.offstage = [skins.stage, walls.stage];
  w.dispose = () => {
    skins.dispose();
    walls.dispose();
  };
  // The far end, where every arch leads to.
  w.hero = () => ({ at: [-u.way.value.x * 90, u.way.value.y * 90, -9.5], radius: 1.1, turn: u.way.value.z });
  return w;
});

const paint = /* glsl */ `
uniform sampler2D skins[4];
uniform float melt[2];
uniform vec4 light;   // how far off the running light is, how strong, gather, bass
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
// Two skins that each melt from one picture into the next. In rgb the square root of
// light, in a how light it is, which serves as height.
vec4 skin(vec2 p,float lod,float which){
  vec4 a=vec4(0.),b=a;
  if(which<1.)a=mix(textureLod(skins[0],p,lod),textureLod(skins[1],p,lod),melt[0]);
  if(which>0.)b=mix(textureLod(skins[2],p,lod),textureLod(skins[3],p,lod),melt[1]);
  return mix(a,b,which);
}
// Colours of a thin layer run round the circle as the eye comes down to it.
vec3 slide(vec3 c,float a){
  float s=sin(a),k=cos(a),g=(c.r+c.g+c.b)/3.;
  return max(vec3(0.),g+(c-g)*k+s*.57735*vec3(c.b-c.g,c.r-c.b,c.g-c.r));
}
// The pure hue of a skin.
vec3 hue(float which){
  vec3 c=skin(vec2(.5),6.5,which).rgb;
  c*=c;
  c=max(vec3(.004),c-.92*min(c.r,min(c.g,c.b)));
  return c/max(.006,max(c.r,max(c.g,c.b)));
}
vec3 paint(vec3 rd,float t){
  vec3 p=stand+rd*t;
  // From far to near, so that the traps are those of the place itself in the end.
  vec2 e=vec2(1.,-1.)*1.3*way.w*t;
  vec3 n=normalize(e.xyy*map(p+e.xyy,t)+e.yyx*map(p+e.yyx,t)+e.yxy*map(p+e.yxy,t)+e.xxx*map(p+e.xxx,t)+1e-9*rd);
  float open=.45*sat(map(p+n*.045,t)/.045)+.55*sat(map(p+n*.17,t)/.17);
  map(p,t);
  float nv=sat(-dot(n,rd));

  // One skin after another along the way.
  float region=smoothstep(.3,.7,.5+.5*sin(3.14159*(p.z*shape.z+shift.x)*.5+.6));
  const float dense=.36;
  vec2 on=skinAt.xy*dense;
  float grid=way.w*t*skinAt.z*dense/(.3+.7*nv);
  // Where the folds are finer than a pixel only the mean of the skin is left.
  float wild=min(length(dFdx(on)),length(dFdy(on)));
  float lod=log2(256.*max(grid,.6*wild));
  vec4 s=skin(on,lod,region);
  // Close by, the same skin again within itself, finer: there is always more to see.
  float grain=skin(on*5.+.31,lod+2.3,region).a-skin(vec2(.5),7.,region).a;
  s.rgb*=mix(1.,clamp(1.+1.3*grain,.45,1.6),smoothstep(.5,-2.5,lod));
  // What the air is made of: the hue of the skins, deep and dark.
  vec3 haze=hue(mix(region,smoothstep(1.,9.,t),.8));

  // Veins stand out, and hollows sink in, as long as a pixel can show it.
  float high=skin(on,max(lod,0.)+1.2,region).a;
  vec3 px=dFdx(p),py=dFdy(p),r1=cross(py,n),r2=cross(n,px);
  float det=dot(px,r1),dx=dFdx(high),dy=dFdy(high);
  vec3 g=sign(det)*(dx*r1+dy*r2);
  // Not across an edge, where the neighbors lie on something else.
  float whole=smoothstep(5.,2.,length(fwidth(on))/grid)*smoothstep(.1,.35,nv)*smoothstep(3.,.5,lod);
  vec3 m=normalize(abs(det)*n-.05*whole*t/(1.+.5*t)*clamp(g,-abs(det)*16.,abs(det)*16.)+1e-12);
  float mv=sat(-dot(m,rd));

  // Every skin is lit until it is as light as the next: some photographs were dark.
  vec3 c=s.rgb*s.rgb,mean=skin(vec2(.5),7.,region).rgb;
  c*=min(9.,.3/(.02+dot(mean*mean,vec3(.3,.45,.25))));
  float grey=dot(c,vec3(.3,.5,.2));
  c=max(vec3(0.),mix(vec3(grey),c,1.75));
  c*=.36+1.35*grey/(grey+.24);
  // Seen from the side the color runs on, as on a beetle that turns away.
  c/=1.+.45*dot(c,vec3(.3,.5,.2));
  c=slide(c,2.4*sq(1.-mv)-.2);
  vec3 film=slide(haze,2.2*mv+1.2*sin(p.z*1.7));
  film=max(vec3(0.),film-.7*min(film.r,min(film.g,film.b)));

  // The light that runs through the halls, and one that stays at their far end.
  float run=light.y*exp(-sq((t-light.x)/(t>light.x?3.6:2.4)));
  vec3 lamp=normalize(vec3(way.xy*70.,9.)-p),bounce=reflect(rd,m);
  float lit=sat(.4+.6*dot(m,lamp)),spec=sat(dot(bounce,lamp));
  float pane=smoothstep(.08,.45,trap.w);
  // Metal: the skin colors what it mirrors. A lamp at the camera, wide and soft.
  // Weaker on what is about to brush past, or every arch would be a flash.
  float near=mix(.2,1.,smoothstep(.2,1.7,t))/(.5+.3*t*t);
  vec3 o=c*(.24+1.8*lit*lit*(.6+.4*light.w+run))*mix(.6,1.,pane);
  o+=c*near*(.22+.9*mv*mv+1.1*pow(mv,18.));
  o+=(.75*c+.25*film)*pow(spec,9.)*(1.3+run);
  // Black grounds of a wing still have a deep sheen.
  o+=film*(.16*pow(1.-nv,3.)+.085*(.4+.6*mv))*open;
  o*=mix(.2,1.,open*sqrt(open))*(1.-.08*light.z);
  float d=1.-exp(-.09*max(0.,t-1.6));
  float core=exp(-6.5*length(rd.xy/max(.1,rd.z)-way.xy*8.));
  return mix(o,haze*(.08+1.2*core*(1.+.6*run)),d);
}
`;
