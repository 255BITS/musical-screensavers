import * as T from 'three';
import { gradual } from '../../gradual.js';
import { clamp } from '../../random.js';
import { uniform } from '../../world.js';
import { backdrop, studio } from '../stage.js';
import { Flight } from './fractal-flight.js';
import { readPainter, Skins } from './fractal-skin.js';
import { Walls } from './fractal-space.js';
import { Tones } from './fractal-tones.js';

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
    spin: uniform(new T.Vector2(1, 0)),
    shift: four(),
    way: four(),
    aisle: four(),
    finest: uniform(0.2),
    whole: uniform(new T.Vector2(8, 8)),
    light: four(),
    rays: uniform(new T.Matrix3()),
    stand: uniform(new T.Vector3()),
  });
  const tones = new Tones(u);
  u.tones = tones.uniform;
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
    u.spin.value.set(Math.cos(v.shape[3]), Math.sin(v.shape[3]));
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
    tones.paint(renderer, time);
    const tall = 2 / w.camera.projectionMatrix.elements[5];
    walls.paint(renderer, width, height, tall);
    u.whole.value.set(width, height);
  };
  w.offstage = [skins.stage, tones.stage, walls.stage];
  w.dispose = () => {
    skins.dispose();
    tones.dispose();
    walls.dispose();
  };
  // The far end, where every arch leads to.
  w.hero = () => ({ at: [-u.way.value.x * 90, u.way.value.y * 90, -9.5], radius: 1.1, turn: u.way.value.z });
  return w;
});

const paint = /* glsl */ `
uniform sampler2D coats[2],tones;
uniform vec4 light;   // how far off the running light is, how strong, gather, bass
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
// Two skins that each melt from one picture into the next (fractal-skin.js). In rgb the square root of
// light, in a how light it is, which serves as height.
vec4 skin(vec2 p,float lod,float which){
  vec4 a=vec4(0.),b=a;
  if(which<1.)a=textureLod(coats[0],p,lod);
  if(which>0.)b=textureLod(coats[1],p,lod);
  return mix(a,b,which);
}
// Colours of a thin layer run round the circle as the eye comes down to it.
vec3 slide(vec3 c,float a){
  float s=sin(a),k=cos(a),g=(c.r+c.g+c.b)/3.;
  return max(vec3(0.),g+(c-g)*k+s*.57735*vec3(c.b-c.g,c.r-c.b,c.g-c.r));
}
// The pure hue of a skin, and its mean color (fractal-tones.js).
vec3 tone(int i,float which){return mix(texelFetch(tones,ivec2(i,0),0).rgb,texelFetch(tones,ivec2(i+1,0),0).rgb,which);}

// Where a point lies on the skin. The second mirror image carries the large pattern, the
// third one its grain. For the grain the way the wall faces is folded along with the place:
// so the skin is laid on from the side that the wall faces there, and is never stretched.
struct Image{vec3 at,side;float k;};
Image large,small;
float pane,rim,dust;  // how far from a pole, on the edge of the way, among balls as small as pixels
vec3 sides(vec3 n){n*=n;n*=n;n*=n;n=max(vec3(0.),n/(n.x+n.y+n.z)-.06);return n/(n.x+n.y+n.z);}
void fold(vec3 p,float t,vec3 n){
  p.xy-=way.xy*p.z*p.z;
  float open=cut(p),pix=way.w*t;
  float a=mod(atan(p.y,p.x)+way.z+shift.w*p.z+3.14159265,6.2831853)-3.14159265,h=3.14159265/shape.x;
  float hand=(a<0.?-1.:1.)*(mod(abs(a)+h,2.*h)<h?-1.:1.);
  a=abs(mod(abs(a)+h,2.*h)-h);
  vec2 away=p.xy/max(1e-4,length(p.xy)),arc=vec2(cos(a),sin(a));
  float outward=dot(n.xy,away),around=hand*dot(n.xy,vec2(-away.y,away.x));
  n=vec3(n.z,outward*arc+around*vec2(-arc.y,arc.x));
  vec3 q=slice(p);
  float k=shape.z,fine=finest/(pixel*max(t,.05)),least=9.;
  for(int i=0;i<8;i++){
    q=2.*fract(.5*q+.5)-1.;
    // Beyond the third image only the poles and the size of the balls still count.
    vec3 face=vec3(q.x<0.?-1.:1.,q.y<0.?-1.:1.,q.z<0.?-1.:1.);
    q=abs(q);
    float r=max(dot(q,q),1e-4);
    least=min(least,r);
    if(i<3){n*=face;n-=2.*q*dot(q,n)/r;}
    r=shape.y/r;
    q*=r;k*=r;
    if(i==1)large=Image(q,sides(n*vec3(1.,2.,1.)),k);
    if(i==2)small=Image(q,sides(n),k);
    if(i>1&&k>fine)break;
    q.xz=vec2(spin.x*q.x-spin.y*q.z,spin.y*q.x+spin.x*q.z);
    if(i<2)n.xz=vec2(spin.x*n.x-spin.y*n.z,spin.y*n.x+spin.x*n.z);
  }
  dust=smoothstep(.04,.2,k*pix);
  pane=smoothstep(.08,.45,least);
  rim=smoothstep(-2.4,-.8,open/max(.009,5.*pix));
}
vec4 lay(Image i,float scale,float lod,float which){
  vec4 c=vec4(0.);
  vec3 q=i.at*scale;
  if(i.side.y>0.)c+=i.side.y*skin(q.xz,lod,which);
  if(i.side.x>0.)c+=i.side.x*skin(q.zy+.37,lod,which);
  if(i.side.z>0.)c+=i.side.z*skin(q.xy+.61,lod,which);
  return c;
}
const float dense=.36,grainy=.5;
vec4 engrave(Image i,float lod,float which){
  float up=clamp((2.1-lod)/1.6,0.,7.),whole=floor(up),next=smoothstep(.33,.67,up-whole),scale=grainy*exp2(1.6*whole);
  vec4 c=vec4(0.);
  lod+=1.6*whole;
  if(next<1.)c+=(1.-next)*lay(i,scale,lod,which);
  if(next>0.)c+=next*lay(i,scale*3.0314,lod+1.6,which);
  return c;
}
vec3 paint(vec3 rd,float t){
  vec3 p=stand+rd*t;
  // A little before the wall, or half of the looks would fall on its other side.
  p-=2.*way.w*t*rd;
  vec2 e=vec2(1.,-1.)*1.3*way.w*t;
  vec3 n=e.xyy*map(p+e.xyy,t)+e.yyx*map(p+e.yyx,t)+e.yxy*map(p+e.yxy,t)+e.xxx*map(p+e.xxx,t)+1e-9*rd;
  // Where two walls meet, the looks fall on both and take from each other: a joint. It would
  // face the eye as neither wall does, and run through the hall as a pale straight line.
  float joint=smoothstep(.98,.86,length(n)/(2.03*sq(way.w*t)));
  n=normalize(n);
  p+=2.*way.w*t*rd;
  // How open it is here. For that the smallest balls do not matter: as if from further off.
  float open=.45*sat(map(p+n*.045,2.*t)/.045)+.55*sat(map(p+n*.17,6.*t)/.17);
  float nv=sat(-dot(n,rd));
  fold(p,t,n);

  // One skin after another along the way.
  float region=smoothstep(.3,.7,.5+.5*sin(3.14159*(p.z*shape.z+shift.x)*.5+.6));
  vec3 mean=tone(2,region);
  float level=dot(mean,vec3(.3,.55,.15)),pix=way.w*t/(.3+.7*nv);
  float lod=8.+log2(large.k*dense*pix);
  float close=smoothstep(2.,-2.,lod);
  // Far off it is laid on a little softer than a pixel, so that it does not glitter in flight.
  vec4 s=lay(large,dense,lod+mix(1.1,.4,close),region);
  // Magnified, a picture would be a blur. There its shapes get an edge, and between them runs
  // a groove, never wider than a few pixels however close one comes.
  float shore=s.a-level,wide=1.5*fwidth(shore)+.004,rich=smoothstep(.6,-1.6,lod)*smoothstep(.16,.03,wide);
  s.rgb*=1.+rich*(.2*shore/(abs(shore)+wide)-.35*smoothstep(wide,0.,abs(shore)));
  // The same skin again within itself, always as fine as a pixel can show. Coming closer,
  // each scale gives way to the next, so there is no end to it. Where the third image is
  // finer than a pixel, the second one serves.
  float deep=8.+log2(small.k*grainy*pix),sure=smoothstep(2.4,1.2,lod),less=smoothstep(3.9,3.1,deep);
  vec4 fine=vec4(mean,level);
  if(sure>0.){
    fine=vec4(0.);
    if(less>0.)fine+=less*engrave(small,deep,region);
    if(less<1.)fine+=(1.-less)*engrave(large,8.+log2(large.k*grainy*pix),region);
  }
  float grain=(fine.a-level)*sure;
  // A soft picture is engraved as deep as a rich one.
  grain/=.11+abs(grain);
  s=mix(s,fine,.3*close*sure);
  // Far off, form comes before grain, and at the side of the eye, where all rushes past,
  // it is softer.
  grain*=(.1+.9*close)*mix(.75,1.,smoothstep(.5,.85,rd.z));
  s.rgb*=exp2(.34*grain);
  // What the air is made of: the hue of the skins, deep and dark.
  vec3 haze=tone(0,mix(region,smoothstep(1.,9.,t),.8));
  // On its way from one hue to another it would be grey for a moment.
  haze=max(vec3(0.),haze-.5*min(haze.r,min(haze.g,haze.b)));

  // Veins stand out, and hollows sink in, as long as a pixel can show it.
  float high=s.a+.15*grain;
  vec3 px=dFdx(p),py=dFdy(p),r1=cross(py,n),r2=cross(n,px);
  float det=dot(px,r1),dx=dFdx(high),dy=dFdy(high);
  vec3 g=sign(det)*(dx*r1+dy*r2);
  // Not across an edge, where the neighbors lie on something else.
  float whole=smoothstep(8.,3.,length(fwidth(p))/pix)*smoothstep(.1,.35,nv);
  vec3 m=normalize(abs(det)*n-.025*whole*t/(1.+.5*t)*clamp(g,-abs(det)*30.,abs(det)*30.)+1e-12);
  float mv=sat(-dot(m,rd));

  // Every skin is lit until it is as light as the next: some photographs were dark.
  vec3 c=s.rgb*s.rgb;
  c*=min(9.,.3/(.02+dot(mean*mean,vec3(.3,.45,.25))));
  float grey=dot(c,vec3(.3,.5,.2));
  c=max(vec3(0.),mix(vec3(grey),c,1.85));
  c*=.26+1.45*grey/(grey+.32);
  // Black grounds are stone, not a hole: the grain of the skin is cut into them.
  // A skin that is black nearly everywhere keeps more of that color, most of all on what
  // stands before us, or a whole rose would go out as it opens.
  float black=smoothstep(.54,.44,level),front=black*smoothstep(3.2,1.4,t)*(1.-rim);
  c+=mix(haze,tone(0,region),front)*exp(-mix(14.,9.,front)*grey)*max(0.,.16+.16*grain)*(1.+1.2*black+6.*front);
  // Seen from the side the color runs on, as on a beetle that turns away.
  c/=1.+.45*dot(c,vec3(.3,.5,.2));
  // What is grey in a skin takes on the hue of the air: no plaster in here.
  float dull=1.-(max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)))/(1e-3+max(c.r,max(c.g,c.b)));
  c=mix(c,haze*dot(c,vec3(.3,.5,.2))/(.1+dot(haze,vec3(.3,.5,.2))),.6*dull)*(1.-.4*dull);
  // And every wall of a hall has a color of its own, as it faces another way.
  c=slide(c,.4+(1.-joint)*(min(1.7,2.4*sq(1.-mv))+dot(n,vec3(.8,.6,0.))));
  vec3 film=slide(haze,2.2*mv+1.2*sin(p.z*1.7));
  film=max(vec3(0.),film-.7*min(film.r,min(film.g,film.b)));

  // The light that runs through the halls, and one that stays at their far end.
  float run=light.y*exp(-sq((t-light.x)/(t>light.x?3.6:2.4)));
  vec3 lamp=normalize(vec3(way.xy*70.,9.)-p),bounce=reflect(rd,m);
  float lit=sat(.4+.6*dot(m,lamp)),spec=sat(dot(bounce,lamp));
  // Metal: the skin colors what it mirrors. A lamp at the camera, wide and soft.
  // Weaker on what is about to brush past, or every arch would be a flash.
  float near=mix(.2,1.,smoothstep(.2,1.7,t))/(.5+.3*t*t);
  vec3 o=c*(.24+1.8*lit*lit*(.6+.4*light.w+run))*mix(.6,1.,pane);
  o+=c*near*(.16+.62*mv*mv+.8*pow(mv,18.));
  o+=(.75*c+.25*film)*pow(spec,9.)*(1.3+run);
  // Black grounds of a wing still have a deep sheen.
  o+=film*(.16*pow(1.-nv,3.)+.13*(.3+.7*mv))*open;
  o*=mix(.2+.35*dust,1.,open*sqrt(open))*(1.-.08*light.z);
  // Where the way was cut through the stone it is black, with a breath of the light ahead.
  o*=1.-.68*rim;
  // So is a wall that is seen from its edge, or it would be a pale thread.
  o*=mix(.22,1.,smoothstep(.02,.3,nv)*(1.-joint));
  // What is close stands dark before the hall, as a pillar does, and frames it.
  o*=mix(.42,1.15,smoothstep(.15,1.5,t));
  // Blacks are black, and the light keeps its color.
  float glow=max(o.r,max(o.g,o.b));
  o*=1.38*glow/(glow+.19);
  float d=1.-exp(-.09*max(0.,t-1.6));
  float core=exp(-6.5*length(rd.xy/max(.1,rd.z)-way.xy*8.));
  return mix(o,haze*(.08+1.2*core*(1.+.6*run)),d);
}
`;
