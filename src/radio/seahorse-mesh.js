// A seahorse in three levels of detail, drawn by one shader. Its line comes
// from a texture with one pose to a row, so every animal can move on its own.
import * as T from 'three';
import { shader, noCull } from '../world.js';
import { mix, smooth, TAU } from '../random.js';
import { stageGLSL } from './stage.js';
import { bones, cols } from './seahorse.js';

// Along the head from the nape to the lips: middle, half height, half width.
const skull = [
  [-0.085, -0.004, 0.02, 0.018],
  [-0.062, 0.012, 0.058, 0.038],
  [-0.03, 0.016, 0.077, 0.05],
  [0.012, 0.01, 0.07, 0.052],
  [0.046, 0.003, 0.061, 0.044],
  [0.078, -0.004, 0.044, 0.034],
  [0.112, -0.005, 0.026, 0.021],
  [0.16, -0.001, 0.0175, 0.0155],
  [0.235, 0.004, 0.0155, 0.014],
  [0.272, 0.007, 0.0185, 0.016],
  [0.296, 0.01, 0.0265, 0.019],
  [0.306, 0.011, 0.023, 0.016],
  [0.309, 0.011, 0.0, 0.0],
];
// Small, and set in a turret of skin.
const eye = { x: 0.043, y: 0.021, z: 0.0335, r: 0.0182 };
// The fronds of skin: where on the line (-1: on the head), how far round to the
// back (or place on the head), direction, length.
const fronds = [
  [-1, -0.045, 0.078, 2.05, 0.15],
  [-1, -0.012, 0.086, 1.45, 0.105],
  [-1, 0.035, 0.062, 0.95, 0.06],
  [-1, 0.012, -0.058, -1.75, 0.085],
  [-1, 0.13, -0.022, -1.3, 0.05],
  [9, 1, 0, 0.62, 0.12],
  [25, 1, 0, 0.75, 0.165],
  [41, 1, 0, 0.55, 0.105],
  [80, 1, 0, 0.7, 0.15],
  [92, 1, 0, 0.9, 0.085],
  [20, -1, 0, 0.8, 0.085],
  [48, -1, 0, 0.6, 0.12],
  [66, -1, 0, 0.75, 0.08],
];
function head(u) {
  let i = 1;
  while (i < skull.length - 1 && skull[i][0] < u) i++;
  const a = skull[i - 1],
    b = skull[i],
    k = (u - a[0]) / (b[0] - a[0]),
    q = i > 10 ? k : smooth(0, 1, k) * 0.5 + k * 0.5;
  return [1, 2, 3].map((j) => mix(a[j], b[j], q));
}

// level 0 is for one that is larger than the screen, 3 for a curl of a few pixels.
function anatomy(level) {
  const position = [],
    normal = [],
    part = [],
    index = [];
  const grid = (nx, ny, kind, point) => {
    const from = part.length;
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= ny; j++) {
        const [p, n = [0, 0, 1]] = point(i / nx, j / ny, i, j);
        position.push(...p);
        normal.push(...n);
        part.push(kind);
        if (i < nx && j < ny) {
          const a = from + i * (ny + 1) + j,
            b = a + ny + 1;
          index.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
  };
  const step = [0, 0, 2, 7][level],
    round = [56, 28, 12, 4][level];
  const at = [];
  if (step) for (let i = 0; i < cols; i += step) at.push(i);
  else {
    // From close by most cuts lie where the thorns are, on the middle of a ring.
    const cuts = level
      ? [0, 0.2, 0.36, 0.44, 0.5, 0.56, 0.64, 0.8]
      : [0, 0.12, 0.24, 0.33, 0.39, 0.43, 0.465, 0.5, 0.535, 0.57, 0.61, 0.67, 0.76, 0.88];
    let i = 0;
    for (let n = 0; n < bones.at(-1).ring; n++)
      for (const cut of cuts) {
        while (i < cols - 2 && bones[i + 1].ring <= n + cut) i++;
        const k = i + (n + cut - bones[i].ring) / (bones[i + 1].ring - bones[i].ring);
        if (k >= 0 && k < cols - 1) at.push(k);
      }
    if (at[0] > 0) at.unshift(0);
  }
  if (at.at(-1) !== cols - 1) at.push(cols - 1);
  grid(at.length - 1, round, 0, (u, v, i) => [[at[i], v * TAU, 0]]);
  const long = [60, 40, 14, 7][level];
  grid(long, [30, 20, 9, 5][level], 1, (u, v) => {
    const x = mix(-0.085, 0.309, u),
      a = v * TAU,
      [m, h, wide] = head(x),
      [m2, h2] = head(Math.min(0.309, x + 0.002)),
      slope = (m2 + h2 - m - h) / 0.002;
    const n = [-slope * 0.6, Math.cos(a) / Math.max(h, 0.004), Math.sin(a) / Math.max(wide, 0.004)],
      l = Math.hypot(n[1], n[2]);
    return [
      [x, m + h * Math.cos(a), wide * Math.sin(a)],
      [n[0], n[1] / l, n[2] / l],
    ];
  });
  if (level < 3)
    for (const side of [1, -1])
      grid(level > 1 ? 5 : 12, level > 1 ? 8 : 18, 2, (u, v) => {
        const a = u * 1.7,
          b = v * TAU;
        const n = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), side * Math.cos(a)];
        return [[eye.x + eye.r * n[0], eye.y + eye.r * n[1], side * eye.z + eye.r * n[2]], n];
      });
  // The crown, and the spines over the eye and on the cheek.
  const thorns = [
    [-0.036, 0.078, 0, -0.35, 0, 0.088, 0.0135],
    [-0.02, 0.083, 0, 0.42, 0, 0.055, 0.012],
    [-0.052, 0.07, 0, -1.05, 0, 0.062, 0.012],
    [-0.036, 0.074, 0.012, -0.1, 0.85, 0.06, 0.011],
    [-0.036, 0.074, -0.012, -0.1, -0.85, 0.06, 0.011],
    [0.04, 0.052, 0.02, 0.35, 0.6, 0.033, 0.0095],
    [0.04, 0.052, -0.02, 0.35, -0.6, 0.033, 0.0095],
    [0.0, -0.045, 0.032, -2.6, 0.9, 0.034, 0.0095],
    [-0.066, 0.045, 0.02, -1.35, 0.7, 0.036, 0.011],
    [0.098, 0.018, 0, 0.5, 0, 0.022, 0.009],
  ];
  for (const [x, y, z, a, side, high, thick] of thorns.slice(0, [10, 10, 6, 1][level])) {
    const up = [Math.sin(a), Math.cos(a), side],
      l = Math.hypot(...up);
    grid(level > 1 ? 2 : 6, level > 1 ? 4 : 8, 3, (u, v) => {
      // Knotted, and bent back at the tip.
      const r = thick * (1 - u) ** 0.75 * (1 + 0.28 * Math.cos(15 * u)),
        b = v * TAU,
        o = [Math.cos(b), 0, Math.sin(b)];
      return [[x - 0.3 * high * u * u, y, z].map((p, i) => p + (up[i] / l) * high * u + r * o[i]), o];
    });
  }
  // The fins come last, for they let the rest shine through.
  if (level < 3) {
    grid(level > 1 ? 12 : 60, level > 1 ? 2 : 8, 4, (u, v) => [[u, v, 0]]);
    for (const side of [1, -1]) grid(level > 1 ? 5 : 18, level > 1 ? 2 : 6, 5, (u, v) => [[u, v, side]]);
    for (const [i, [bone, a, b, turn, length]] of fronds.entries())
      grid([14, 9, 4][level], level > 1 ? 1 : 2, 6 + (bone < 0 ? 1 : 0), (u, v) => [
        [u, 2 * v - 1, bone < 0 ? i : bone + 0.5],
        [a, bone < 0 ? b : i, Math.round(turn * 100) * 10 + length],
      ]);
  }
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  return g;
}

// A row after the poses holds the thickness and the rings of the body.
export function measures(data, row) {
  // Two rows further on: how far along the hide a point is. The grain is finer on
  // the tail, and it has to get finer without being drawn out.
  let along = 0;
  bones.forEach((b, i) => {
    if (i) along += (b.ring - bones[i - 1].ring) * mix(1, 2.3, smooth(66, 104, i - 0.5));
    data.set([b.back, b.front, b.ring, b.plate], (row * cols + i) * 4);
    data.set([along, mix(1, 2.3, smooth(66, 104, i)), 0, 0], ((row + 2) * cols + i) * 4);
  });
}

const vertex = (rows) => /* glsl */ `
${stageGLSL}
uniform highp sampler2D poses;
attribute float part;
attribute vec4 place,look,more;
varying vec3 at,vN,vT;
varying vec4 skin;   // along, round, part, generation
varying vec4 life;   // glow, seed, haze, thickness
varying vec2 pelt;   // where on the hide
varying vec4 kin;    // mirrored, rings to the thickness, trunk or tail, how far up its side in rings
vec4 bone(int i,float row){return texelFetch(poses,ivec2(i,int(row+.5)),0);}
// The outline between n ridges. A ridge is as far out as the round body was.
float sides(float a,float n){
  float w=tau/n;
  return cos(.5*w)/cos(mod(a,w)-.5*w);
}
void main(){
  float flip=look.y;
  vec3 p=vec3(0.),n=vec3(0.,0.,1.),t=vec3(1.,0.,0.);
  skin=vec4(0.,0.,part,look.w);
  kin=vec4(flip,1.,0.,0.);
  pelt=vec2(0.);
  vec4 top=bone(0,look.x);
  float thin=top.w;
  float tallness=place.z*240.;   // about its height in pixels
  if(part<.5||(part>3.5&&part<6.5)){
    float k=part<.5?position.x:part<4.5?mix(45.,75.,position.x):part<5.5?13.:position.z;
    // A smooth curve through the joints, for those seen from close by.
    int i=min(int(k),${cols - 2});
    float f=k-float(i);
    vec4 b=bone(i,look.x),e=bone(i+1,look.x),m=mix(bone(i,${rows}.),bone(i+1,${rows}.),f);
    if(f>0.){
      float l=distance(b.xy,e.xy),g=1.-f;
      vec2 mid=b.xy*g*g*(1.+2.*f)+e.xy*f*f*(3.-2.*f)+l*f*g*(g*vec2(cos(b.z),sin(b.z))-f*vec2(cos(e.z),sin(e.z)));
      b=vec4(mid,mix(b.zw,e.zw,f));
    }
    vec2 dir=vec2(cos(b.z),sin(b.z)),nor=vec2(-dir.y,dir.x);
    t=vec3(dir,0.);
    if(part<.5){
      float a=position.y,ca=cos(a),sa=sin(a);
      float swell=1.+more.y*bell((k-44.)/17.)*(ca<0.?.75:.12);
      float side=.5*(m.x+m.y),wide=.86*side;
      float r=ca>0.?m.x:m.y*swell;
      // Seven ridges of bone on the trunk, four on the tail, and a ring where
      // two plates meet. Where a ring crosses a ridge stands a thorn.
      float tail=smoothstep(66.,104.,k);
      float form=mix(mix(1.,sides(a,7.),.8),mix(1.,sides(a,4.),.62),tail);
      float d=fract(m.z)-.5;
      float ring=exp(-d*d*70.);
      float ridge=mix(pow(.5+.5*cos(7.*a),6.),pow(.5+.5*cos(4.*a),9.),tail);
      float which=mod(floor(m.z)+1.,3.),great=which<.5?1.:0.;
      float back=pow(max(0.,ca),10.),front=pow(max(0.,-ca),10.);
      float lump=form*(1.-.05*(1.-ring)*mix(1.,.6,tail))+ring*ridge*(.1+.14*great*(1.-.5*tail)+(.13+.2*great)*back+.05*front);
      float tip=k>250.?(255.-k)/5.:1.;
      p=vec3(b.xy+nor*ca*r*lump*b.w*tip,sa*wide*mix(1.,swell,.7)*lump*b.w*tip);
      n=normalize(vec3(nor*ca/max(r,1e-4),sa/max(wide,1e-4)));
      skin.x=m.z;skin.y=a;
      life.w=r;
      // Along the skin, not across the picture: else it is drawn out where it turns away.
      kin=vec4(flip,r/m.w,tail,(.5*pi-min(a,tau-a))*side/m.w);
      vec4 grown=mix(texelFetch(poses,ivec2(i,${rows + 2}),0),texelFetch(poses,ivec2(i+1,${rows + 2}),0),f);
      pelt=vec2(grown.x,kin.w*grown.y);
    }else if(part<4.5){
      float u=position.x,v=position.y;
      float high=.15*pow(max(0.,sin(pi*mix(.06,.9,u))),.6)*thin*smoothstep(.45,.95,thin);
      float wave=sin(15.*u-13.*clock-1.5*v+more.z*6.);
      // All its rays spread from the middle of the back.
      float lead=bone(60,look.x).z-.5*(u-.5)+.35+.03*wave;
      vec2 away=vec2(-sin(lead),cos(lead));
      p=vec3(b.xy+nor*m.x*b.w*.8+away*high*v,.022*wave*v);
      n=normalize(vec3(-dir*.55*cos(15.*u-13.*clock),1.));
      skin.x=u;skin.y=v;life.w=1.;
    }else if(part<5.5){
      float u=position.x,v=position.y,s=position.z;
      float beatOf=sin(17.*clock+more.z*9.);
      float a=mix(-1.15,1.05,u)+.2*beatOf;
      vec2 q=.066*v*(.75+.25*sin(pi*u))*thin*(dir*cos(a)+nor*sin(a));
      p=vec3(b.xy-nor*.02+q,s*(.043*b.w+.05*v*(.6+.3*beatOf*(u-.3))));
      n=normalize(vec3(-.4*dir,s));
      skin.x=u;skin.y=v;life.w=1.;
    }else{
      // A frond grows out of a thorn and trails behind.
      float u=position.x,side=normal.x;
      float turn_=floor(normal.z/10.)/100.,long_=fract(normal.z/10.)*10.;
      float grown=long_*b.w*smoothstep(.42,.9,thin)*smoothstep(130.,460.,tallness)*smoothstep(5200.,3000.,tallness);
      float drift=.3*sin(1.3*clock+normal.y*1.9+more.z*17.)+.13*sin(2.3*clock-2.*u+normal.y);
      float a=turn_*(.8+.5*u)+drift*(.25+u);
      vec2 q=side*nor*cos(a)+dir*sin(a),o=side*nor*-sin(a)+dir*cos(a);
      p=vec3(b.xy+nor*side*(side>0.?m.x:m.y)*b.w*.93+grown*u*q+o*position.y*.27*grown,.012*sin(5.*u+1.7*clock+normal.y)*u);
      n=normalize(vec3(o*.5*position.y+q*.3*sin(5.*u-1.7*clock),1.));
      t=vec3(q,0.);
      skin.x=u;skin.y=position.y;life.w=fract(normal.y*.37+more.z);
    }
  }else{
    vec4 nod=bone(int(look.x+.5),${rows + 1}.);
    float s=nod.x,a=top.z+pi+nod.y;
    vec2 u=vec2(cos(a),sin(a)),v=vec2(u.y,-u.x);
    vec3 q=position,m=normal;
    vec2 g=position.xy;
    if(part>6.5){
      float along=position.x,turn_=floor(normal.z/10.)/100.,long_=fract(normal.z/10.)*10.;
      float grown=long_*smoothstep(130.,460.,tallness)*smoothstep(5200.,3000.,tallness)*smoothstep(.42,.9,thin);
      float drift=.26*sin(1.2*clock+position.z*2.3+more.z*17.)+.12*sin(2.1*clock-2.*along+position.z);
      float b=turn_*(.85+.3*along)+drift*(.2+along);
      vec2 out_=vec2(cos(b),sin(b));
      q=vec3(normal.xy+grown*along*out_+vec2(-out_.y,out_.x)*position.y*.27*grown,.01*sin(5.*along+position.z));
      m=normalize(vec3(vec2(-out_.y,out_.x)*.5*position.y+out_*.3*sin(5.*along-1.7*clock),1.));
      skin.x=along;skin.y=position.y;life.w=fract(position.z*.37+more.z);
    }
    p=vec3(top.xy+s*(u*(q.x+.02)+v*q.y),s*q.z);
    n=normalize(vec3(u*m.x+v*m.y,m.z));
    t=vec3(u,0.);
    if(part<6.5){
      skin.xy=position.xy;
      life.w=position.z;
    }
    kin.x=-flip;
  }
  float c=cos(place.w),s=sin(place.w);
  mat2 turnIt=mat2(c,s,-s,c);
  p.x*=flip;n.x*=flip;t.x*=flip;
  p=vec3(turnIt*p.xy,p.z)*place.z+vec3(place.xy,look.z);
  vN=vec3(turnIt*n.xy,n.z);
  vT=vec3(turnIt*t.xy,t.z);
  life.xyz=vec3(more.x,more.z,more.w);
  at=p;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;

const fragment = /* glsl */ `
${stageGLSL}
uniform vec3 coat[6];
uniform vec3 sea[3];
uniform vec4 focus;
varying vec3 at,vN,vT;
varying vec4 skin,life,kin;
varying vec2 pelt;
// Noise and its slope.
vec3 grain(vec2 p){
  vec2 i=floor(p),f=p-i,u=f*f*(3.-2.*f),d=6.*f*(1.-f);
  float a=hash21(i),b=hash21(i+vec2(1.,0.)),c=hash21(i+vec2(0.,1.)),e=hash21(i+1.);
  float k=a-b-c+e;
  return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y,d*(vec2(b-a,c-a)+k*u.yx));
}
// Hide stretched over bone, on the plane of the picture: warts, pits and pores,
// each only where the screen can hold it. xy: slope, z: height, w: a slow stain.
vec4 hide(vec2 g,float foot){
  vec3 a=grain(g*vec2(2.1,3.1)+7.);
  vec4 r=vec4(a.yz*vec2(2.1,3.1)*.09,a.x,a.x);
  float k=smoothstep(.5,.16,foot*6.5);
  if(k>0.){
    vec3 b=grain(g*mat2(5.2,3.1,-3.1,5.2)+3.*a.x);
    // Warts stand up, and what is between them lies flat.
    float h=smoothstep(.35,.95,b.x);
    r.xy+=k*.2*h*(b.yz*mat2(5.2,-3.1,3.1,5.2))*.55;
    r.z+=k*(.8*h-.25);
  }
  k=smoothstep(.45,.14,foot*19.);
  if(k>0.){
    vec3 b=grain(g*mat2(17.,-8.,8.,17.));
    r.xy+=k*.042*(b.yz*mat2(17.,8.,-8.,17.));
    r.z+=k*.55*(b.x-.5);
  }
  k=smoothstep(.45,.14,foot*52.);
  if(k>0.){
    vec3 b=grain(g*vec2(49.,57.));
    r.xy+=k*.01*b.yz*vec2(49.,57.);
    r.z+=k*.35*(b.x-.5);
  }
  // On the giants that carry the others.
  k=smoothstep(.45,.14,foot*170.);
  if(k>0.){
    vec3 b=grain(g*mat2(150.,60.,-60.,150.));
    r.xy+=k*.0034*(b.yz*mat2(150.,-60.,60.,150.));
    r.z+=k*.4*(b.x-.5);
  }
  return r;
}
// Small horny plates of all sizes that lie against each other with a dark seam
// between them, as on a leguan. xy: slope, z: height, w: which one.
vec4 scutes(vec2 p,float foot){
  float k=smoothstep(.42,.12,foot);
  if(k<=0.)return vec4(0.,0.,0.,.5);
  vec2 i=floor(p),best=vec2(0.),next=vec2(0.);
  float a=9.,b=9.,id=.5;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 c=i+vec2(float(x),float(y));
    float h=hash21(c);
    vec2 d=c+vec2(.14)+.72*vec2(h,fract(h*57.31))-p;
    float l=dot(d,d)-.08*fract(h*23.7);
    if(l<a){b=a;next=best;a=l;best=d;id=fract(h*91.7);}
    else if(l<b){b=l;next=d;}
  }
  // The way to the seam between the nearest two.
  float seam=.5*(b-a)/max(.05,length(next-best));
  float rise=smoothstep(0.,.17,seam);
  vec2 away=normalize(next-best+1e-4);
  return vec4(k*(-away*.62*(1.-smoothstep(.04,.2,seam))+best*.3),k*(.75*(rise-.72)+.3*(id-.5)),mix(.5,id,k));
}
vec3 lit(vec3 n,vec3 v,vec3 base,float open,float wet,float thin){
  // One cold light from far above, and the glow of the water.
  const vec3 key=normalize(vec3(-.52,.74,.43)),back=normalize(vec3(.72,.34,-.55));
  float kd=dot(n,key);
  float web=noise(at.xy*4.7+vec2(.31*clock,.2*clock))-noise(at.yx*5.1-vec2(.27*clock,-.13*clock)+7.);
  float caustic=.84+.6*bell(web*6.)*sat(1.-life.z)*sat(n.y*.6+.5);
  vec3 light=vec3(1.95,1.84,1.72)*pow(sat(kd*.9+.1),1.35)*caustic;
  light+=mix(sea[1]*.55,sea[2]*.95,sq(.5+.5*n.y))*.6;
  vec3 c=base*light*open;
  // Light that has gone through the flesh comes out warmer.
  c+=base*sqrt(base+.002)*(.1+.5*thin)*sat(.6-kd);
  float edge=pow(1.-sat(dot(n,v)),4.)*(1.-.85*min(1.,life.z));
  c+=sea[2]*.5*edge*sat(n.y*.7+.35)*open;
  c+=vec3(1.,.86,.66)*pow(sat(dot(n,back)+.25),3.)*edge*.3;
  vec3 h=normalize(key+v);
  float nh=sat(dot(n,h));
  c+=vec3(.86,.95,1.)*wet*open*(.17*pow(nh,46.)+.03*pow(nh,11.));
  return c;
}
void main(){
  vec3 v=normalize(cameraPosition-at),n=normalize(vN),t=normalize(vT);
  float kind=skin.z,odd=mod(floor(skin.w+.5),2.);
  vec3 dark=odd<.5?coat[0]:coat[3],pale=odd<.5?coat[1]:coat[4],gilt=odd<.5?coat[2]:coat[5];
  float seat=atan(at.y-focus.y,at.x-focus.x)/tau;
  vec3 note=chordAt(min(1.,.34*length(at.xy-focus.xy)),seat);
  float song=sat(dot(max(note,0.),vec3(.7,.6,.6)));
  vec3 up=kin.x*vec3(-t.y,t.x,0.);
  float alpha=1.;
  vec3 c;
  if(kind<.5){
    float q=skin.x,a=skin.y,foot=max(length(vec2(dFdx(q),dFdy(q))),1e-4);
    float seen=1./(1.+sq(foot*3.6)),ca=cos(a);
    // The flat of a plate faces one way, and turns over at the ridge.
    float w=tau/7.,x=(mod(a,w)-.5*w)/(.5*w);
    float x4=(mod(a,.25*tau)-.125*tau)/(.125*tau);
    float over=mix(-x*w*.5*.8*(1.-smoothstep(.62,1.,abs(x))),-x4*.125*tau*.75*(1.-smoothstep(.72,1.,abs(x4))),kin.z);
    over*=mix(.35,1.,seen);
    vec3 round=normalize(vec3(0.,0.,1.)*ca-up*n.z);
    n=normalize(n*cos(over)+round*sin(over));
    float ridge=mix(smoothstep(.6,1.,abs(x)),smoothstep(.74,1.,abs(x4)),kin.z)*smoothstep(-.05,.5,vN.z);
    float d=fract(q)-.5;
    float ring=exp(-d*d*120.),slope=-240.*d*ring;
    // Finer on the tail, where a ring is long and the body is thin.
    float fine=mix(1.,2.3,kin.z);
    vec4 s=hide(pelt+31.*life.y,foot*fine);
    vec4 g=scutes(pelt*3.7+11.*life.y,foot*fine*3.7);
    s.xy+=g.xy;s.z+=g.z;
    // On the giants each of them is made of smaller ones.
    if(foot*fine<.027){vec4 f=scutes(pelt*17.3+5.*life.y,foot*fine*17.3);s.xy+=.55*f.xy;s.z+=.8*f.z;}
    // Ribs run along a plate from ring to ring.
    float rib=kin.w*mix(9.,34.,kin.z),ribbed=smoothstep(.5,.15,foot*mix(9.,34.,kin.z)/tau*1.5)*(1.-ring)*(.5+s.w)*smoothstep(.0011,.0035,foot);
    s.y+=.16*cos(rib+2.*s.w)*ribbed;
    float furrow=.5+.5*sin(rib+2.*s.w);
    // Between two rings the skin is drawn tight and shows the bone.
    float sag=d*exp(-d*d*9.);
    n=normalize(n-seen*(t*(slope*mix(.05,.085,kin.z)*(.7+.6*ridge)+sag*mix(.55,.9,kin.z)+s.x)+up*s.y*sat(n.z+.35)));
    // The learned braid gives it its markings: stains and bands.
    vec4 mark=fieldAt(neuralB,field3,8,vec2(.42*q+17.*life.y,1.1*ca+3.));
    float belly=smoothstep(.45,-.9,ca+.3*mark.x);
    float stain=smoothstep(.2,.72,s.w+.32*mark.y);
    vec3 base=mix(dark,pale,.1+.5*belly+.32*stain*(1.-.6*belly));
    base=mix(base,dark*vec3(.2,.17,.2),.72*smoothstep(.1,.75,mark.x-.35*belly+.5*(.5-s.w)));
    // Here and there a plate is worn pale, or has gone dark.
    base=mix(base,mix(pale,gilt,.35)*.8,.55*smoothstep(.8,.95,g.w)*smoothstep(.1,.5,g.z+.3));
    base*=1.-.45*smoothstep(.2,.04,g.w);
    base*=mix(1.,(.62+.5*s.z)*(1.-.3*ribbed*(1.-furrow)),.8*seen);
    // Old dirt lies in the seam on either side of a ring.
    base*=1.-.72*seen*bell((abs(d)-.155)*17.)*(1.-.5*ridge);
    // Worn to the bone on the ridges.
    base=mix(base,mix(pale,gilt,.3)*.72,.62*seen*(ring*ring*(.45+.55*ridge)+.25*ridge));
    float open=mix(.68,.3+.7*sat(1.3*ring+.45*ridge+smoothstep(.0,.42,abs(abs(d)-.36)*1.9)),seen);
    open*=.72+.28*sat(s.z);
    c=lit(n,v,base,open,.35+.65*sat(s.z)*(.4+.6*ring),sat(1.1-9.*life.w));
    // Every ring is one note of the scale. Its light sits in the pores at the
    // crossings of ring and ridge.
    float own=lightBand(int(floor(q)));
    float from=mix(abs(x),abs(x4),kin.z);
    vec2 pore=vec2(d,(1.-from)*mix(w*.5,.125*tau,kin.z)*kin.y);
    float cell=exp(-dot(pore,pore)*mix(420.,900.,kin.z)),halo=exp(-dot(pore,pore)*70.);
    float lamp=(.16+1.5*own*own+1.2*song)*(.45+.55*life.x);
    c+=mix(sea[2],gilt,.2)*lamp*mix(.03,cell+.03*halo,seen)*(1.-.7*min(1.,life.z))*smoothstep(.15,.6,n.z);
  }else if(kind<1.5){
    float u=skin.x,y=skin.y,foot=max(length(vec2(dFdx(u),dFdy(u)))/.052,1e-4);
    float snout=smoothstep(.085,.13,u);
    vec4 s=hide(vec2(u,y)*25.+31.*life.y,foot*1.3);
    vec4 h=scutes(vec2(u,y)*74.+11.*life.y,foot*3.85);
    s.xy+=h.xy*.8;s.z+=h.z;
    // The gill cover is a shell with fine rays.
    vec2 g=vec2(u+.018,y+.022);
    float r=length(g*vec2(1.,1.12)),way=atan(g.y,g.x);
    float rays=(.5+.5*sin(30.*way))*smoothstep(.006,.02,r)*smoothstep(.5,.2,foot*3.);
    float cover=smoothstep(.043,.037,r);
    float rim=bell((r-.041)*190.);
    float knots=bell(fract(u*31.)*5.-2.5)*snout*smoothstep(.6,.25,foot*1.7);
    // The turret of the eye.
    vec2 e=vec2(u,y)-vec2(${eye.x},${eye.y});
    float er=length(e),lid=bell((er-.0212)*210.),pit=smoothstep(.034,.02,er);
    vec2 dent=.7*(er>1e-4?e/er:vec2(0.))*(er-.0212)*210.*lid*.5+.5*(r>1e-4?g/r:vec2(0.))*rim*(r-.041)*190.*.5;
    n=normalize(n+t*(dent.x-s.x*.8)+up*(dent.y-s.y*.8+.14*cover*cos(30.*way)*smoothstep(.5,.2,foot*3.)));
    float belly=smoothstep(.02,-.06,y);
    vec4 mark=fieldAt(neuralB,field3,8,vec2(u*9.+17.*life.y,y*14.+3.));
    vec3 base=mix(dark,pale,.12+.34*belly+.3*smoothstep(.3,.75,s.w+.3*mark.y));
    base=mix(base,dark*vec3(.2,.17,.2),.7*smoothstep(.1,.8,mark.x+.4*(.5-s.w)));
    base=mix(base,mix(pale,gilt,.35)*.8,.5*smoothstep(.78,.95,h.w));
    base*=.62+.5*s.z;
    base=mix(base,mix(pale,gilt,.5)*.9,.35*knots+.4*rim+.16*rays*cover);
    float open=(1.-.55*pit*(1.-lid))*(1.-.4*cover*(1.-rays)*(1.-rim))*(.7+.3*s.z)*(1.-.45*bell((r-.049)*150.));
    c=lit(n,v,base,open,.3+.6*sat(s.z),.25);
    c+=mix(sea[2],gilt,.45)*song*.35*(knots+rays*cover*.4);
  }else if(kind<2.5){
    // Black and wet, with a thread of old gold about the pupil.
    vec2 g=(skin.xy-vec2(${eye.x},${eye.y}))/${eye.r};
    float r=length(g*vec2(1.,1.18)),a=atan(g.y,g.x);
    float iris=smoothstep(.36,.46,r)*smoothstep(.86,.6,r);
    float thread=.35+.65*pow(.5+.5*sin(23.*a+4.*sin(7.*a)),2.);
    vec3 base=vec3(.003,.004,.007)+mix(dark,gilt,.3)*.12*iris*thread+gilt*.05*bell((r-.4)*26.);
    c=base*(.35+.9*sat(dot(n,normalize(vec3(-.4,.75,.5)))));
    c=mix(c,dark*.07,smoothstep(.84,.97,r));
    float wet=1.-smoothstep(.86,.97,r);
    c+=wet*vec3(.75,.9,1.)*1.5*smoothstep(.968,.99,dot(n,normalize(vec3(-.36,.55,.75))));
    c+=wet*sea[2]*.35*pow(1.-sat(dot(n,v)),2.)*sat(n.y+.3);
  }else if(kind<3.5){
    float s=.5*noise(at.xy*vec2(57.,72.));
    c=lit(n,v,mix(dark*.6,mix(pale,gilt,.4),smoothstep(.07,.17,skin.y)+s*.4),.85,.4,.7);
  }else if(kind<5.5){
    float u=skin.x,e=skin.y;
    if(dot(n,v)<0.)n=-n;
    float many=kind<4.5?19.:10.,foot=fwidth(u)*many,sharp=smoothstep(.6,.2,foot);
    float ray=mix(.35,pow(.5+.5*cos(tau*u*many),5.),sharp);
    // The skin between the rays is torn a little at the edge.
    float edge=.9+.1*ray-.07*noise(vec2(u*37.,3.+life.y*9.));
    float soft=max(fwidth(e),.012);
    float spots=smoothstep(.45,.75,noise(vec2(u*many*.5,e*5.+life.y*30.)));
    vec3 base=mix(mix(dark,pale,.35),mix(pale,gilt,.3),ray)*mix(1.,.35,spots*.8);
    c=lit(n,v,base,.8,.25,1.)*.8+mix(sea[2],gilt,.4)*(.05+.4*song)*ray;
    alpha=(.42+.46*ray*(1.-.45*e)+.2*spots+.25*smoothstep(.5,.0,e))*smoothstep(edge+soft,edge-soft,e);
  }else{
    // A frond: a stalk that opens into ragged lobes, as thin as wet paper.
    float u=skin.x,y=skin.y,ay=abs(y);
    if(dot(n,v)<0.)n=-n;
    float lobe=.5+.5*sin(u*(25.+8.*life.w)-ay*4.+1.1*sign(y));
    float leaf=.05+smoothstep(.16,.6,u)*(.12+.7*lobe*lobe)*sqrt(max(0.,1.-u*u))*(.55+.45*noise(vec2(u*9.,sign(y)*3.+life.w*40.)));
    leaf*=smoothstep(1.,.94,u);
    float soft=max(fwidth(ay),.02);
    alpha=smoothstep(leaf+soft,leaf-soft,ay);
    float stalk=bell(ay*11./(1.1-.6*u)),vein=bell(sin(u*31.-ay*7.)*2.6)*smoothstep(.1,.3,u);
    float rim=smoothstep(leaf-.16,leaf,ay);
    vec3 base=mix(mix(dark,pale,.3+.4*u),gilt,.45*stalk+.3*vein*(1.-stalk));
    base*=1.-.55*smoothstep(.5,.75,noise(vec2(u*9.,y*3.+life.w*70.)));
    c=lit(n,v,base,.85,.3,1.)+base*rim*.08;
    c+=mix(sea[2],gilt,.45)*(.1+.6*song)*(1.-ay)*smoothstep(.8,.97,u);
    alpha*=.42+.5*max(stalk,.6*vein)+.12*rim;
  }
  // Those that come out of the murk, and go back into it.
  alpha*=sat(2.-life.z);
  if(alpha<.015)discard;
  // Far down it is the color of the water.
  c=mix(c,c*.13+mix(sea[0],sea[1],.55)*.5,min(1.,life.z));
  gl_FragColor=vec4(max(c,vec3(0.)),alpha);
}
`;

export function herd(w, rows, texture, own, sizes) {
  const uniforms = Object.assign(w.uniforms, { poses: { value: texture }, ...own });
  const material = shader(uniforms, vertex(rows), fragment, {
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  return sizes.map((most, level) => {
    const g = anatomy(level);
    const attributes = ['place', 'look', 'more'].map((name) => {
      const a = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    w.scene.add(noCull(g, material, 6 - level));
    const [place, look, more] = attributes;
    let n = 0;
    return {
      most,
      clear: () => (n = 0),
      add(x, y, size, turn, row, flip, z, generation, glow, belly, seed, haze) {
        if (n >= most) return;
        place.array.set([x, y, size, turn], n * 4);
        look.array.set([row, flip, z, generation], n * 4);
        more.array.set([glow, belly, seed, haze], n * 4);
        n++;
      },
      send() {
        g.instanceCount = n;
        for (const a of attributes) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, n * 4);
          a.needsUpdate = n > 0;
        }
      },
    };
  });
}
