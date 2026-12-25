// The second water of the mirage. Before a great moment the sky turns out to be a lake
// as well: one sheet of water, tilted down over the scene like a lid. It obeys one rule.
// It is a plane in space, everything below it is seen in it once, whole and upside down,
// and nothing ever stands through it. It comes down over the planet and leaves air enough
// between them for two worlds to be two, or, on board, to a hand's breadth above the masts.
// There, on the stroke, a swell runs out over it.
import * as T from 'three';
import { uniform } from '../world.js';
import { clamp, mix, smooth } from '../random.js';

export const sheetGLSL = /* glsl */ `
uniform vec4 lid,lidWay;       // normal, height over the eye / a way along it, whether it is there
uniform vec4 lidSwim;          // how far the eye has gone under it
uniform vec4 lidTouch,swellOut; // where it was touched, seconds since / strength, grand
uniform mat4 lidFlip;
bool overLid(vec3 at){return lidWay.w>0.&&dot(at-cameraPosition,lid.xyz)>lid.w;}
`;

// Waves that are never finer than the picture can show. Every octave has its place in the
// world. Which ones are drawn depends on how much water one pixel covers, and one fades
// into the next, so that nothing boils when the camera moves.
export const wavesGLSL = /* glsl */ `
vec3 noised(vec2 p){
  vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f);
  float a=hash21(i),b=hash21(i+vec2(1.,0.)),c=hash21(i+vec2(0.,1.)),d=hash21(i+1.);
  float k=a-b-c+d;
  return vec3(du*(vec2(b-a,c-a)+k*u.yx),a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y);
}
// Slope across and along the view, and height 0..1. foot: how long one pixel is on the water.
vec3 chop(vec2 p,float foot,vec2 bend){
  float level=max(0.,log2(foot*26.)),from=floor(level),part=level-from;
  vec3 sum=vec3(0.);
  float all=0.;
  for(int i=0;i<4;i++){
    float j=from+float(i),weight=i==0?1.-part:i==3?part:1.;
    // Far off, waves lie across the view in long lines.
    vec2 scale=vec2(2.6*exp2(-.6*j),4.9*exp2(-j));
    vec2 way=vec2(sin(2.4*j+1.),1.)*(1.1*exp2(-.5*j))*clock*vec2(.25,.7);
    vec3 n=noised(p*scale+way+17.3*j+bend*exp2(-.5*float(i)));
    sum+=weight*vec3(n.xy*vec2(.55,1.),n.z);
    all+=weight;
  }
  return vec3(sum.xy*.42,sum.z/all);
}
`;

// The light of this sheet, for a ray that meets it after t.
export const overheadGLSL = /* glsl */ `
vec3 overhead(vec3 ray,float k,float t){
  vec3 at=cameraPosition+t*ray,rel=t*ray,other=cross(lid.xyz,lidWay.xyz);
  vec2 p=vec2(dot(rel,lidWay.xyz),dot(rel,other))+lidSwim.xy;
  float foot=t*pixel/max(.004,k);
  vec3 wave=chop(p,foot,vec2(0.));
  vec2 g=wave.xy*(.027+.01*strain().x)*mix(.3,1.,1./(1.+.03*t))*(1.-.7*stillness);
  // At its far edge the waves are finer than a pixel, and it is as flat as glass.
  float seen=smoothstep(.4,5.,k/pixel);
  // Seen along its face it is calmer, or what is mirrored there comes apart into slices.
  float whole=mix(.3,1.,smoothstep(.02,.4,k));
  g*=seen*whole;wave.z=mix(.5,wave.z,seen);
  // What the touch sent out: three swells, one behind the other.
  float crest=0.;
  if(swellOut.x>0.){
    vec3 off=at-lidTouch.xyz;
    vec2 r=vec2(dot(off,lidWay.xyz),dot(off,other));
    float l=length(r),wide=swellOut.w,x=(l-swellOut.z*lidTouch.w)/wide;
    float train=sin(2.6*x)*exp(-.5*x*x)*smoothstep(0.,.5,lidTouch.w)*exp(-.42*lidTouch.w);
    crest=train*swellOut.x*smoothstep(3.,.4,foot/wide);
    g+=r/max(l,.1)*crest*(.1+.04*swellOut.y)*whole*whole;
  }
  vec3 n=normalize(lid.xyz+g.x*lidWay.xyz+g.y*other);
  vec3 m=reflect(ray,n);
  m=normalize(m-lid.xyz*max(0.,dot(m,lid.xyz)+.0015));
  gone=t;eyeAt=at;hazy=.12;spread=.02*whole;
  vec3 c=world(m,at,true);
  gone=0.;eyeAt=cameraPosition;hazy=1.;spread=0.;
  // Looking along the water it is a mirror. Looking up into it, it is deep.
  float glance=pow(1.-sat(k),5.);
  vec3 deep=dye[1]*.05+vec3(.002,.006,.018)+dye[0]*.03*wave.z;
  c=deep*(1.-.6*glance)+c*mix(.34,.9,glance);
  vec3 pale=mix(dye[2],vec3(1.,.95,.88),.5);
  c+=pale*max(0.,crest)*.16+pale*smoothstep(.62,.85,wave.z)*.035*(1.-glance*.5);
  return c;
}
`;

// Its far edge lies in haze, over and under it, thick in one place and thin in another.
export const hazeGLSL = /* glsl */ `
vec3 haze(vec3 c,vec3 ray){
  float k=dot(ray,lid.xyz),across=dot(ray,lidWay.xyz);
  float bank=noise(vec2(across*3.+.03*clock,2.))*.6+.4*noise(vec2(across*9.-.05*clock,k*20.+7.));
  float deep=exp(-abs(k+.012*(bank-.5))*mix(75.,30.,bank));
  vec3 mist=mix(min(c,vec3(.4)),mix(dye[1],mix(dye[2],dye[0],.35),.5)*.24+.012,.45);
  return mix(c,mist,deep*(.2+.7*bank));
}
`;

const flip = (m, n, d) =>
  m.set(
    1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 2 * d * n.x,
    -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 2 * d * n.y,
    -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, 2 * d * n.z,
    0, 0, 0, 1,
  ); // prettier-ignore

export function overhead(w, plan, port, show) {
  const u = w.uniforms;
  Object.assign(u, {
    lid: uniform(new T.Vector4(0, 1, 0, 9)),
    lidWay: uniform(new T.Vector4(1, 0, 0, 0)),
    lidSwim: uniform(new T.Vector4()),
    lidTouch: uniform(new T.Vector4()),
    swellOut: uniform(new T.Vector4()),
    lidFlip: uniform(new T.Matrix4()),
    stillness: uniform(0),
  });
  const forward = new T.Vector3(),
    above = new T.Vector3(),
    normal = new T.Vector3(),
    way = new T.Vector3(),
    other = new T.Vector3(),
    to = new T.Vector3(),
    last = new T.Vector3(),
    touch = new T.Vector3();
  const gap = 0.42; // from the trucks to the water
  let blocked = 0,
    known = false,
    struck = 0,
    ashore = true;
  // Lay it over the picture as the camera now sees it. `board`: 1 behind the ship.
  const hang = (calm, board) => {
    const { camera } = w;
    u.lidWay.value.w = 0;
    u.swellOut.value.x = 0;
    if (show.open <= 0) {
      known = false;
      return false;
    }
    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);
    above.setFromMatrixColumn(camera.matrixWorld, 1);
    const top = Math.atan(Math.tan((camera.fov * Math.PI) / 360) / camera.zoom) + 0.03;
    // Always air between it and the planet, least on the stroke.
    const after = show.power * mix(1 - smooth(2.2, 5.8, show.age), 1 - smooth(0.9, 3.4, show.age), smooth(0.4, 0.8, board)),
      air = 0.27 + 0.13 * (calm ? 1 : 1 - smooth(0, 1, show.press));
    to.copy(plan.center).sub(camera.position);
    const y = to.dot(above),
      z = to.dot(forward),
      side = to.dot(way.crossVectors(forward, above)),
      far = to.length();
    const clears = Math.atan2(y, z) + Math.asin(clamp((plan.radius * (1 + air) - 1.7) / Math.hypot(y, z), -1, 1));
    // Behind the ship it lies so that her trucks and those of her image almost meet.
    to.copy(port.ships[0].at)
      .addScaledVector(port.ships[0].mast, 3 * port.ships[0].scale)
      .sub(camera.position);
    // Is the planet behind her? Then it would stand through a water that low.
    const apart = Math.abs(Math.atan2(side, z) - Math.atan2(to.dot(way), to.dot(forward))),
      limb = apart - Math.asin(clamp(plan.radius / far, 0, 1));
    blocked = smooth(0.48, 0.1, limb);
    const eyeRoom = 1,
      reach = Math.hypot(to.dot(above), to.dot(forward)),
      over = Math.atan2(to.dot(above), to.dot(forward)) - Math.asin(clamp((eyeRoom - gap) / reach, -1, 1)),
      low = mix(clears, mix(over, Math.max(over, clears), blocked), smooth(0.45, 0.95, board));
    const lift = mix(top, Math.min(low, top), Math.max(show.down, after) * (calm ? 0.6 : 1));
    if (lift >= top - 0.002) {
      known = false;
      return false;
    }
    normal.copy(above).multiplyScalar(Math.cos(lift)).addScaledVector(forward, -Math.sin(lift)).normalize();
    // Never lower than the trucks of the masts: no ship runs into her image. Those behind us do not count.
    let high = mix(1.7, eyeRoom, board);
    for (const s of port.ships) {
      if (!s.here) continue;
      to.copy(s.at).addScaledVector(s.mast, 3.02 * s.scale).sub(camera.position);
      high = Math.max(high, to.dot(normal) + gap - 6 * smooth(1, -3, to.dot(forward)));
    }
    // Nor than the top of the moon, when she has it in tow on the ring.
    const moon = u.moonAt.value;
    to.copy(moon).sub(camera.position);
    const crown = to.dot(normal) + moon.w + 0.3 - 6 * smooth(1, -3, to.dot(forward));
    high = mix(high, Math.max(high, crown), smooth(2.6, 1, moon.w) * board);
    u.lid.value.set(normal.x, normal.y, normal.z, high);
    way.copy(plan.across).addScaledVector(normal, -plan.across.dot(normal)).normalize();
    other.crossVectors(normal, way);
    u.lidWay.value.set(way.x, way.y, way.z, 1);
    // It stays where it is while we sail under it.
    if (known) {
      to.copy(camera.position).sub(last);
      u.lidSwim.value.x += to.dot(way);
      u.lidSwim.value.y += to.dot(other);
    }
    known = true;
    last.copy(camera.position);
    flip(u.lidFlip.value, normal, normal.dot(camera.position) + high);
    if (!calm && show.power > 0 && show.age < 7) {
      if (struck !== show.struck) {
        struck = show.struck;
        ashore = board < 0.45;
      }
      // Where it comes nearest: over the crown of the planet, or right over our masthead.
      if (ashore) touch.copy(plan.center).addScaledVector(normal, plan.radius * (1 + air));
      else touch.copy(port.ships[0].at).addScaledVector(port.ships[0].mast, 3 * port.ships[0].scale);
      u.lidTouch.value.set(touch.x, touch.y, touch.z, show.age);
      const wide = ashore ? 5.5 : 1.3;
      u.swellOut.value.set(show.power, show.grand, ashore ? 17 : 4.2, wide * (1 + 0.25 * show.grand));
    }
    return true;
  };
  hang.blocked = () => blocked;
  return hang;
}
