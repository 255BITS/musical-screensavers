import * as T from 'three';
import { Parts, brass, lit, RIGHT } from '../craft.js';
import { TAU } from '../random.js';
import { studio, backdrop, scatter, sheet, additive } from './stage.js';

function water(w, deep) {
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/max(.17,-ray.z);
      float depth=max(.14,uv.y+.57);
      float ceiling=smoothstep(.15,.5,uv.y);
      vec2 q=vec2((uv.x-.49)/depth,1./depth);
      vec4 ripple=fieldAt(neuralA,field3,8,q*vec2(5.,3.)+.14*clock);
      float lens=noise(vec2(q.x*14.+clock*.25,clock*.58));
      float shafts=.16+.96*lens*lens+.51*noise(vec2(91.*q.x,clock*.49));
      float occlusion=exp(-2.63*length(uv-vec2(.41,.65)));
      float caustic=fbm((q+vec2(.034*clock,0.))*vec2(5.,14.)+.3*ripple.xy);
      vec3 color=vec3(.002,.005,.023)+vec3(.004,.061,.138)*depth*depth;
      vec3 light=vec3(.13,.65,.74)*shafts*occlusion*depth*
        (1.+ceiling*(3.8*caustic*caustic-.36)+.29*ripple.z);
      return (color+light)*${deep ? '.51' : '1.21'};
    }`
  );
  scatter(
    w,
    7460,
    `
    float k=fract(id*.0742+swift*.023+.051*C.y);
    p=vec3(21.*(fract(id*.85192)-.5),k*13.-6.5,-17.+21.*fract(id*.17361));
    p+=.89*A.xyz+.46*D.xyz+.58*E.xyz;
    size=(.025+.06*pow(fract(id*.734),6.))*(1.+.48*F.z);
    paint=mix(vec3(.26,.72,.98),dye[2],.4);
    alpha=falloff(k)*(.16+.18*D.z+.24*beat(idx))*smoothstep(-16.,0.,p.z);
  `
  );
}

export function medusa(models, seed) {
  const w = studio(models, seed, 'medusa', { bloom: 0.143 });
  w.palette([0x2862f8, 0xb54dea, 0xffac5b], [0x544bfb, 0xf043a8, 0xffcd70], [0x324df7, 0x32f7f8, 0xffae97]);
  water(w, true);
  // The rim, gastric lobes and oral arms share a pulse and a moving
  // attachment frame. Each filament keeps its own lag and tip curl.
  const pose = `
    vec3 center;
    mat2 tilt;
    float scale,flex,radius,phase,vital;
    vec3 hue;
    void animal(int n){
      decode(n*57+12);
      float i=float(n);
      phase=2.16*swift+i*2.5+2.1*A.z;
      vital=beat(n);
      flex=.5+.5*sin(phase+.31*sin(.74*phase));
      radius=1.12+.087*C.z-.253*flex-.109*vital;
      center=vec3(.53*sin(.41*swift+i*3.)+.38*A.x+.23*movement.x,
        .91+.37*sin(.57*swift+i)+.21*A.y+.166*cos(phase)+.14*lift,
        .39*sin(.26*swift)+.56*A.z);
      scale=1.218+.071*D.y;
      if(n>0){
        float age=fract(.618*i+.019*swift);
        center+=vec3((n%2==1?1.:-1.)*(3.82+4.1*fract(.117*i)+.88*B.w),
          -7.8+14.*age,-2.5-.91*i+1.13*E.y);
        scale=(.56+.34*fract(i*.715)+.21*B.z)*falloff(age)+.0001;
      }
      tilt=turn(.32*sin(.41*swift+1.37*i)+.24*movement.y+.13*E.w);
      hue=mix(dye[0],dye[1],sat(.65+.4*C.w+.26*E.x+.13*movement.z));
    }
    vec3 ocean(vec3 pt){
      pt.xy=tilt*pt.xy;
      pt.yz=turn(.094+.16*D.x)*pt.yz;
      return center+scale*pt;
    }
    float frill(float a){
      return .064*sin(12.*a+phase)+.024*cos(29.*a+swift*3.);
    }
  `;
  sheet(
    w,
    14,
    128,
    28,
    `
    animal(idx);
    float a=st.x*tau, v=st.y*1.72;
    float r=sin(v)*radius*(1.+.031*cos(12.*a)*st.y);
    float y=.13+cos(v)*(.76+.21*flex+.129*vital)+pow(st.y,7.)*frill(a);
    p=ocean(vec3(r*cos(a),y,r*sin(a)));
    paint=mix(hue,dye[2],.094+.61*st.y*st.y);
    alpha=.79+.2*vital;
  `,
    {
      code: pose,
      material: additive,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    float edge=sq(1.-sat(abs(dot(normalize(cameraPosition-at),n))));
    float ribs=pow(.5+.5*cos(12.*tau*st.x+st.y*.37),17.);
    vec2 alveoli=vec2(st.x*72.,st.y*19.);
    alveoli.x+=floor(alveoli.y)*.5;
    float spot=bell(6.*length(fract(alveoli)-.5))*smoothstep(.51,.93,st.y);
    float rim=bell((st.y-.976)*66.)+.25*bell((st.y-.892)*112.);
    float cells=fbm(at.xy*9.+at.z*3.);
    float shine=.063+.33*edge+.16*ribs+.087*cells+1.23*rim+.69*spot;
    gl_FragColor=vec4(paint+vec3(.18,.1,.09)*rim,shine*alpha);
  `,
    }
  );
  // Four translucent horseshoe-shaped gonads just below the umbrella.
  sheet(
    w,
    14 * 4,
    38,
    6,
    `
    int lobe=idx%4;
    animal(idx/4);
    float a=st.x*5.4-2.7, r=.146+.052*st.y;
    vec2 top=turn(float(lobe)*.5*pi+swift*.128)*vec2(.28+r*cos(a),r*sin(a))*radius;
    p=ocean(vec3(top.x,.42+.13*flex-.15*cos(a),top.y));
    paint=mix(hue,dye[2],.74);
    alpha=.47*falloff(st.x);
  `,
    { code: pose, material: additive }
  );
  sheet(
    w,
    14 * 32,
    2,
    55,
    `
    int j=idx%32;
    float strand=float(j);
    vec4 driftA=A,driftB=B,coil=C,driftF=F;
    animal(idx/32);
    bool veil=j<8;
    float a=tau*(veil?strand/8.:(strand-8.)/24.);
    float age=st.y, lag=phase-age*(4.8+1.5*coil.w);
    float r=veil?.37:radius*.976;
    float y=veil?.21:frill(a);
    float d=(veil?2.24:2.65)+.54*driftF.x+.29*driftB.y;
    float side=st.x*2.-1.;
    float folds=sin(31.*age+.79*lag+a*3.);
    float wisp=veil?(.066+.084*age)*(1.18+.47*folds): .013;
    r*=1.-.31*age+.11*sin(lag)*age;
    float sway=age*(.19+.18*movement.y+.09*beat(j));
    vec2 tail=vec2(r*cos(a),r*sin(a))+
      sway*vec2(cos(lag+.7*a),sin(lag+driftA.z))+
      age*vec2(.27*driftA.x+.31*coil.z+.126*folds,.24*driftB.w+.31*coil.y);
    tail.x+=side*wisp*(1.-.69*age);
    tail.y+=veil?.13*folds:0.;
    p=ocean(vec3(tail.x,y-age*d,tail.y));
    float hot=bell((age-fract(.54*swift+.081*strand))/.081);
    paint=mix(hue,dye[2],(veil?.29:.76)+.17*hot);
    alpha=(veil?.176:.474)*(.74+.29*driftF.y)*shimmer(hot+beat(j))*(1.-smoothstep(.51,1.,age));
  `,
    {
      code: pose,
      material: additive,
      fragment: `
    gl_FragColor=vec4(paint,alpha*(.75+bell((st.x-.11)*8.)+.44*bell((st.x-.91)*8.)));
  `,
    }
  );
  w.updates.push(() => {
    const t = w.time,
      v = w.movement.pose;
    w.view(
      [1.59 * Math.sin(t * 0.173) + 1.12 * v[4], 0.81 * v[5] - 0.38, 8.44 + 0.5 * v[6]],
      [0.66 * v[7], 0.061 + 0.14 * v[5] + 0.26 * Math.sin(0.57 * t) + 0.085 * Math.cos(t * 2.16), 0],
      41.3,
      1.09
    );
  });
  return w;
}
export function shoal(models, seed) {
  const w = studio(models, seed, 'shoal', { bloom: 0.089 });
  w.palette([0x1f6a91, 0x68fff7, 0xffa639], [0x3d47a2, 0x91e1ff, 0xff643b], [0x205770, 0x98fccd, 0xffcc59]);
  water(w, false);
  // Sea grass bends in the same current as the fish. A few fronds
  // in front of the lens give the camera translation some parallax.
  sheet(
    w,
    758,
    3,
    18,
    `
    vec3 col=hash21(vec2(id,salt))>.88?dye[2]:dye[1];
    float y=st.y;
    float width=(.076+.054*B.z)*(.12+.86*sin(pi*pow(y,.71)));
    float x=27.*(fract(id*.3471)-.5)+.74*E.x;
    float z=-13.+16.7*fract(id*.18931);
    float shore=smoothstep(2.39,6.4,abs(x));
    float h=(.49+.63*shore)*(1.71+.89*C.x+.74*F.y+.47*A.z);
    p=vec3(x,-(9.6-z)*.41-.46+y*h,z);
    p.x+=y*(.33*sin(y*4.6+swift*.74+z)+.31*C.y+.63*E.z+.21*B.x);
    p.xz+=turn(y*3.+B.w)*vec2(width*(2.*st.x-1.),0.);
    paint=col*(.004+.134*y*y)*(.66+.57*D.z)*(.8+.46*st.x);
    paint=mix(vec3(.001,.024,.059),paint,smoothstep(-16.,-1.,z));
  `
  );
  const school = `
    vec3 trackFish(float a,float layer,float shell){
      float ring=3.45+1.4*C.y+.57*B.x+.69*shell+.42*movement.y;
      vec3 q=vec3(ring*cos(a),0.,ring*sin(a));
      q.y=(.97+.71*movement.x)*sin(2.*a+swift*.36)+
        .51*sin(3.*a+.52*swift)+1.36*layer;
      q.x+=1.33*sin(swift*.28+layer*.34);
      q.yz=turn(.24*movement.y+.14*layer)*q.yz;
      q.xy=turn(.19+.22*movement.z)*q.xy;
      return q;
    }
    vec3 swim(vec3 local){
      float t=fract(id*.618034)*tau+swift*.347+.37*A.z+.21*E.w;
      float layer=.53*D.x+.41*B.w+.46*A.x;
      float shell=sin(lens.w+2.47*layer)+.67*E.z;
      vec3 path=trackFish(t,layer,shell);
      vec3 dir=normalize(trackFish(t+.015,layer,shell)-path);
      vec3 side=normalize(cross(dir,vec3(0.,1.,0.)));
      vec3 up=cross(side,dir);
      float scale=.247+.082*A.x+.056*D.w+.054*F.x;
      float strength=beat(idx);
      float flap=sin(swift*10.+id*.7-local.x*5.+C.x);
      float flex=.147+.105*strength+.057*B.y;
      local.z+=flap*flex*sq(local.x+.35);
      vec3 fish=dir*local.x+up*local.y+side*local.z;
      float waver=.21*strength+.046*sin(t*3.+.5*swift);
      float bright=hash21(vec2(id,62.6));
      vec3 pigment=mix(dye[0],dye[1],sat(.37+.53*B.z+.47*D.z+.27*E.y));
      if(bright>.883)pigment=dye[2];
      paint=pigment*(.91+.31*F.w);
      alpha=smoothstep(-8.,4.7,path.z);
      return path+(waver+.24)*E.xyz+fish*max(scale,.135);
    }
  `;
  sheet(
    w,
    1536,
    10,
    7,
    `
    float tail=st.x;
    float height=.036+.151*pow(max(0.,sin(pi*tail)),.79)*(1.26-.84*tail);
    float a=st.y*tau;
    vec3 body=vec3(-.76*tail,height*sin(a),.51*height*cos(a));
    p=swim(body);
  `,
    {
      code: school,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    vec3 key=normalize(vec3(.36,1.,.36));
    float flash=pow(sat(dot(n,normalize(normalize(cameraPosition-at)+key))),21.);
    float stripe=bell(9.*sin(st.y*tau));
    float scales=sin(51.*st.x+3.*cos(13.*st.y));
    vec3 lit=paint*(.29+.92*sat(dot(n,key))+.26*stripe+.12*scales);
    float eye=length(vec2(st.x-.138,(abs(st.y-.5)-.45)*2.5));
    lit+=vec3(.56,1.,1.)*flash*.77;
    lit*=1.-.91*(1.-smoothstep(.047,.065,eye));
    gl_FragColor=vec4(mix(vec3(.007,.071,.113),lit,.19+.81*alpha),1.);
  `,
    }
  );
  sheet(
    w,
    1536,
    1,
    4,
    `
    float h=st.y*2.-1.;
    vec3 fin=vec3(-.722-st.x*(.144+.179*abs(h)),h*(.034+.147*st.x),0.);
    p=swim(fin);
    paint*=.67;
  `,
    { code: school }
  );
  w.updates.push(() => {
    const v = w.movement.pose,
      t = 0.45 * Math.sin(0.166 * w.time) + 0.46 * v[4];
    w.view(
      [9.56 * Math.sin(t), 0.54 + 0.7 * v[5], 9.56 * Math.cos(t)],
      [0.54 * Math.sin(w.time * 0.28) + 0.32 * v[7], 0.11 * v[5], 0],
      38.7 + 4.71 * v[6],
      1.44
    );
  });
  return w;
}
export function garden(models, seed) {
  const w = studio(models, seed, 'garden', { bloom: 0.112 });
  w.palette([0x561157, 0xe63278, 0xffd6ab], [0xc3212a, 0xff7150, 0xffe475], [0x2d266b, 0x9462f7, 0xffe4df]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      float f=max(.009,-ray.y);
      vec2 pt=cameraPosition.xz+ray.xz*(cameraPosition.y+1.06)/f;
      vec4 flow=fieldAt(neuralB,field3,8,pt*.74+.18*swift);
      float wave=fbm(pt*vec2(.78,1.13)+flow.zw*.56+clock*.14);
      float r=length(pt)+.27*wave;
      float surface=pow(.5+.5*cos(r*32.-swift*1.9+wave*3.),7.);
      vec3 water=vec3(.004,.052,.057)*(.75+.47*flow.x)+vec3(.012,.071,.081)*wave*wave;
      return water+surface*vec3(.026,.083,.091)*bell((r-3.)*.48)
        +ramp(.76)*.17*bell(.37*r)*wave;
    }`
  );
  sheet(
    w,
    74,
    40,
    5,
    `
    float a=.46+st.x*5.81;
    float r=.68+.42*E.z+.21*A.x;
    vec2 root=turn(2.4*id)*vec2(3.4+8.*fract(id*.173)+.38*F.x,0.);
    vec2 pos=root+turn(A.w*3.)*vec2(cos(a),.86*sin(a))*r*st.y;
    p=vec3(pos.x,-.97+.14*C.z+.035*sin(swift+id)+.076*st.y*st.y,pos.y);
    paint=mix(vec3(.003,.035,.031),vec3(.042,.179,.058),sat(.52+.41*A.z+.41*D.y));
  `,
    {
      fragment: `
    float vein=bell(10.*sin(pi*24.*st.x));
    gl_FragColor=vec4(paint*(.5+.37*st.y+.36*vein+.38*bell((st.y-.96)*44.)),1.);
  `,
    }
  );
  // Five whorls open in succession. Keep the overlap and radial crease
  // of each petal when an onset lifts its tip.
  const flower = `
    vec3 bloomAt(int flower,vec3 v){
      if(flower==0)return v;
      float j=float(flower);
      vec2 pos=turn(j*2.395)*vec2(5.21+1.98*cos(1.84*j),0.);
      return vec3(pos.x,-.68,pos.y)+v*(.21+.064*cos(j));
    }
  `;
  sheet(
    w,
    7 * 60,
    12,
    22,
    `
    int flower=idx/60;
    float j=float((idx/12)%5), k=float(idx%12);
    float a=k*tau/12.+2.397*j+.18*A.x+.09*C.z+swift*.109;
    float layer=j/4.;
    float side=2.*st.x-1., y=st.y;
    float breath=.5+.5*cos(swift*.61-.67*j+B.w*.96);
    float fold=.073+.86*layer+.39*breath+.29*beat(idx)+.149*movement.x;
    float lengthP=(2.88-1.46*layer)*(.95+.107*A.w+.061*E.z);
    float widthP=(.651-.31*layer)*(.98+.17*A.z+.136*D.y);
    float width=widthP*pow(max(0.,sin(pi*y)),.71);
    float lip=pow(y,3.)*(.36+.154*C.y+.11*beat(idx+4));
    float r=.307-.16*layer+y*lengthP*cos(fold)+.16*sin(pi*y);
    float h=-.73+.136*j+y*lengthP*sin(fold)+lip+.39*width*side*side;
    h+=.087*B.x*y+.11*F.x*width*side;
    vec2 tip=turn(a)*vec2(r,side*width);
    p=bloomAt(flower,vec3(tip.x,h,tip.y));
    paint=ramp(.26+.41*layer+.17*B.z+.126*E.x+.093*movement.z+.044*C.x);
    alpha=.68+.29*beat(idx);
  `,
    {
      code: flower,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    float sun=abs(dot(n,normalize(vec3(-.43,.92,.36))));
    float v=abs(st.x*2.-1.);
    float filaments=sin(151.*v+3.*sin(7.*st.y+v));
    float rim=max(smoothstep(.91,1.,v),smoothstep(.93,1.,st.y));
    vec3 base=mix(paint,dye[2],.81*st.y*st.y+.13*v);
    base*=.29+.62*st.y+.42*sun+.045*filaments;
    float gleam=pow(sat(dot(n,normalize(normalize(cameraPosition-at)+vec3(-.6,1.,.4)))),23.);
    gl_FragColor=vec4(base*alpha+vec3(.36,.21,.12)*rim+dye[2]*(.36*gleam+.24*bell(v*42.)),1.);
  `,
    }
  );
  const stamen = `
    float a=id*2.4+.31*B.x+swift*.109;
    float r=.31+.14*A.z+.12*E.w;
    float h=.52+.21*beat(idx)+.15*C.w+.13*A.w;
    vec3 spot=vec3(cos(a)*r,h,sin(a)*r);
  `;
  sheet(
    w,
    128,
    1,
    4,
    stamen +
      `
    p=spot*st.y+vec3(.02*st.x,-.29*(1.-st.y),0.);
    paint=vec3(.79,.34,.028);
  `
  );
  scatter(
    w,
    128,
    stamen +
      `
    p=spot;size=.092+.024*D.z;paint=vec3(1.,.62,.08)*shimmer(beat(idx));
  `,
    {
      fragment: `
    float r=dot(st,st);
    gl_FragColor=vec4(paint,alpha*(1.-smoothstep(.09,.23,r)));
  `,
    }
  );
  scatter(
    w,
    1916,
    `
    float y=fract(.371*id+swift*.102+.107*B.z);
    float a=id*2.39+swift*.41+.37*C.x+.16*F.y;
    float r=.3+3.7*pow(fract(id*.717),2.)+.48*E.x+.32*B.y+.59*y;
    p=vec3(r*cos(a),-.69+3.39*y+.51*A.z,r*sin(a));
    size=.046+.027*D.z+.037*beat(idx);
    paint=mix(vec3(1.,.71,.13),dye[2],.81*y);
    alpha=falloff(y)*(.267+.24*D.x+.18*beat(idx))*(1.-.47*y);
  `
  );
  // Hinged pairs of wings pivot about the thorax.
  for (let i = 0; i < 3; i++) {
    const b = new Parts(w),
      motion = w.sample(1);
    b.ball(0x12344a, 0, 0, 0, 0.071, 0.057, 0.167);
    for (let j = 0; j < 7; j++)
      b.ball(j % 2 ? 0x28bcc9 : 0x176181, 0, 0, 0.14 + 0.065 * j, 0.036 - j * 0.002, 0.033, 0.044);
    for (const side of [-1, 1]) b.ball(lit(0x43fce6, 0.78), side * 0.039, 0.013, -0.15, 0.047);
    const bug = b.bake();
    for (const side of [-1, 1]) {
      for (let row = 0; row < 2; row++)
        b.ball(row ? 0xa6ecd1 : 0x5f9cb2, 0.286 * side, 0, row * 0.149 - 0.063, 0.292, 0.006, 0.066, [
          0,
          side * (0.13 - 0.42 * row),
          0,
        ]);
      const wings = b.bake(bug);
      w.updates.push(() => (wings.rotation.z = side * (0.34 + 0.63 * Math.sin(29.7 * w.time + i))));
    }
    w.updates.push(() => {
      const a = w.time * (0.493 + 0.25 * motion[0]) + 2.095 * i;
      const r = 2.71 + 0.58 * Math.sin(w.time * 0.71 + i) + 0.43 * motion[2];
      bug.position.set(
        Math.cos(a) * r,
        1.15 + 0.41 * Math.sin(2.1 * a) + 0.32 * w.meter.values[i + 6],
        Math.sin(a) * r
      );
      bug.rotation.set(0.13, Math.PI - a, 0.16);
    });
  }
  w.updates.push(() => {
    const v = w.movement.pose,
      a = w.time * 0.109 + 0.54 * v[4],
      h = 0.839 + 0.37 * v[5];
    const r = 8.79 + 0.56 * v[6];
    w.view(
      [r * Math.cos(h) * Math.cos(a), r * Math.sin(h), r * Math.cos(h) * Math.sin(a)],
      [0.29 * v[7], 0.14, 0],
      41.8,
      1.16
    );
  });
  return w;
}
// A flock over a tidal inlet. Refraction distorts the reflected ridges
// much more than the sun's vertical streak on the water.
export function murmuration(models, seed) {
  const w = studio(models, seed, 'murmuration', { bloom: 0.075 });
  w.palette([0x423372, 0xe66958, 0xffc060], [0x254576, 0xa6538f, 0xffbc78], [0x20284b, 0xff7257, 0xffdda2]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/abs(ray.z);
      vec2 sun=vec2(.21*sin(salt)+.09*lens.x,-.028+.027*movement.x);
      vec2 p=uv;
      float shore=-.186+.009*sin(4.*uv.x);
      float depth=shore-p.y;
      float facet=0.;
      if(depth>0.){
        vec2 sea=vec2(uv.x,1.)/max(.084,depth+.08);
        vec4 a=fieldAt(neuralA,field2,8,sea*vec2(2.,4.)+.14*swift);
        facet=noise(sea*vec2(2.1,15.)+.46*a.xz+clock*.57);
        p.y=2.*shore-p.y+.026*(facet-.39)+.011*a.z;
        p.x+=.032*a.x+.061*facet-.023;
      }
      float h=sat((p.y+.127)*1.73);
      vec3 color=mix(dye[2],dye[1],smoothstep(.05,.46,h));
      color=mix(color,dye[0],smoothstep(.23,1.,h));
      float d=length(p-sun);
      vec2 q=(p+vec2(.007*clock,0.))*vec2(6.5,34.)+salt;
      vec4 clouds=fieldAt(neuralA,field3,8,q*.45);
      float cloud=fbm(q+clouds.xz*.46+fbm(q*.54));
      color+=vec3(.51,.23,.074)*bell(d*4.3);
      color=mix(color,dye[0]*.6,smoothstep(.56,.84,cloud)*.71*smoothstep(-.08,.193,p.y));
      float disk=1.-smoothstep(.061,.062,d);
      color+=disk*vec3(2.3,2.,.97);
      // Successive silhouettes pick up less sunlight near the viewer.
      // Above the highest possible summit all five layers are hidden.
      if(p.y < .1) for(int j=0;j<5;j++){
        float i=float(j);
        float k=p.x+salt+i*5.+.024*lens.x*i;
        float valley=.064*bell((p.x-sun.x)*4.);
        float hill=.138*fbm(vec2(k*(8.-i*.62),salt))+.047*noise(vec2(k*21.,i));
        float y=-.116-.038*i+hill-valley+.028*sin(k*13.);
        vec3 tint=mix(dye[0]*.41,dye[1],.67-.147*i)*pow(.67,i);
        tint+=dye[2]*.162*bell((p.x-sun.x)*4.)/(1.+i);
        color=mix(color,tint,1.-smoothstep(y-.0015,y,p.y));
      }
      if(depth>0.){
        float shine=bell((p.x-sun.x)*10.);
        float ripple=bell((p.x-sun.x)*21.);
        color=mix(color*.43,dye[0]*.23,sat(depth*2.1));
        color+=dye[2]*shine*(.11+facet*facet*(ripple+.17)*1.18);
        color*=.63+.52*facet;
      }
      return color;
    }`
  );
  sheet(
    w,
    6272,
    4,
    1,
    `
    float s=2.*st.x-1., bend=abs(s);
    float group=fract(id*.618033);
    float turn1=swift*.32;
    float q=(group-.5)*6.7+.59*A.y;
    float swirl=turn1+.58*q+.78*movement.y;
    float arc=.53*turn1+.61*q;
    float width=.51+.42*cos(arc*2.6+turn1)+.24*beat(idx);
    vec2 eddy=turn(swirl*1.91)*vec2(A.x+.74*E.y,B.z+.67*C.z);
    float x=1.77*q+.94*sin(1.6*swirl)+.67*B.x+width*eddy.x;
    float y=.69+1.07*sin(swirl)+.62*cos(1.73*arc)+.39*cos(3.5*arc+movement.x);
    y+=width*eddy.y+.31*D.y+.18*B.z+.44*movement.w;
    float z=-2.16+1.93*cos(swirl)+1.48*C.x+1.1*E.z+A.z;
    vec3 focal=vec3(x,y,z);
    float flap=sin(12.*swift+id*6.7+.42*B.w+3.*beat(idx));
    float wings=.62+.46*A.x+.23*F.y;
    float tip=.77*flap*bend+.52*sin(bend*pi);
    vec3 bird=vec3(s,tip+.22*st.y*(1.-.79*bend),st.y*.44*(1.-bend));
    bird.yz=turn(.58*D.x)*bird.yz;
    bird.xy=turn(.43*cos(swirl)+.61*B.z)*bird.xy;
    bird.xz=turn(.17*E.z+.54*cos(swirl))*bird.xz;
    p=focal+bird*(.053+.039*wings);
    paint=mix(vec3(.006,.004,.018),dye[0]*.13,sat(.19-.091*z));
  `
  );
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view(
      [1.7 * Math.sin(w.time * 0.16) + 0.67 * v[4], 0.06 + 0.43 * v[5], 10.84 + 0.77 * v[6]],
      [0.61 * v[4], 0.29 + 0.176 * v[5], 0],
      35.2,
      1.47
    );
  });
  return w;
}
export function dunes(models, seed) {
  const w = studio(models, seed, 'dunes', {
    bloom: 0.064,
    sky: 0xfdb678,
    fill: 0x692a23,
    fog: 0xffb95e,
    fade: [9, 26],
    light: 0xffbd65,
    dir: [-0.8, 0.41, -0.46],
  });
  w.palette([0x24234b, 0xe95c24, 0xffde83], [0x144459, 0xde2e29, 0xffb142], [0x582252, 0x0b8993, 0xffbd44]);
  backdrop(
    w,
    `
    vec3 sky(vec3 ray,vec2 xy){
      vec2 uv=ray.xy/max(-ray.z,.21);
      float h=sat(uv.y*1.69+.031);
      vec3 sky=mix(vec3(1.43,.716,.29),vec3(.058,.39,.56),smoothstep(.0,.458,h));
      sky=mix(sky,vec3(.006,.061,.239),smoothstep(.36,1.,h));
      vec2 q=vec2(uv.x,1.)/max(.11,h+.13)+salt+.012*swift;
      float bank=fbm(q*vec2(2.46,5.1)+noise(q));
      float cloud=smoothstep(.51,.75,bank)*min(.87,2.4*h);
      float sun=length(uv-vec2(-.39,.146));
      return mix(sky,vec3(1.42,.76,.47),cloud)+vec3(1.1,.69,.33)*(.41*bell(sun*3.81)
        +1.94*(1.-smoothstep(.045,.046,sun)));
    }`
  );
  const sand = `
    float elevation(vec2 x){
      vec2 q=x*vec2(.31,.47);
      vec4 wind=fieldAt(neuralA,field1,16,q*.42+vec2(swift*.059,0.));
      float peak=q.y+sin(q.x+.44*sin(q.y*.68))+.72*sin(q.x*.49+q.y*.39)+.29*wind.y;
      float slip=1.-sqrt(max(.0,1.-.9999*cos(peak)));
      return 1.69*slip+.49*sin(q.y+.77*q.x)+.48*wind.z+.67*sin(.58*q.x-q.y*.43);
    }
  `;
  sheet(
    w,
    1,
    320,
    264,
    `
    vec2 xz=vec2((st.x-.5)*(25.+89.*st.y),8.-st.y*st.y*76.);
    p=vec3(xz.x,elevation(xz),xz.y);
  `,
    {
      code: sand,
      fragment: `
    vec3 n=normalize(cross(dFdx(at),dFdy(at)));
    if(n.y<0.)n=-n;
    vec3 sun=normalize(vec3(-.95,.32,-.51));
    float d=dot(n,sun);
    vec4 grains=fieldAt(neuralB,field2,8,at.xz*.62+vec2(clock*.17,0.));
    float undulation=sin(at.x*14.+at.z*8.+grains.z*3.+noise(at.xz)*5.);
    float dust=hash21(floor(at.xz*136.));
    vec3 base=mix(vec3(.158,.042,.056),vec3(.75,.22,.044),smoothstep(-.08,.15,d));
    base+=vec3(.94,.39,.13)*sat(d);
    float sunward=.83+.117*undulation+.13*dust;
    float fog=smoothstep(6.,56.,length(cameraPosition-at));
    gl_FragColor=vec4(mix(base*sunward,vec3(1.43,.716,.29),fog),1.);
  `,
    }
  );
  scatter(
    w,
    9644,
    `
    vec2 pos=vec2(-14.+28.*fract(id*.7283+swift*.059),7.-25.*fract(id*.01371));
    float h=.24+.87*C.y+.42*A.z+.48*E.y+.42*beat(idx);
    p=vec3(pos.x,elevation(pos)+h,pos.y);
    size=.03+.017*F.x;
    paint=vec3(1.,.52,.16);
    alpha=.51*bell(1.13*h)*shimmer(beat(idx));
  `,
    { code: sand }
  );
  const fleet = [];
  for (let j = 0; j < 8; j++) {
    const group = new T.Group();
    w.scene.add(group);
    const v = w.sample(0),
      motion = w.sample(1),
      fire = w.sample(2);
    const b = new Parts(w);
    b.cyl(0x4c2325, 0, -1.79, 0, 0.143, 0.197, null, 10, 1.18);
    for (let i = 0; i < 4; i++) b.ring(brass, 0, -1.88 + i * 0.063, 0, 0.145 + i * 0.008, 0.009, [RIGHT], 12);
    b.cyl(0x302139, 0, -1.215, 0, 0.186, 0.12);
    for (let i = 0; i < 6; i++) {
      const s = Math.cos((TAU * i) / 6),
        c = Math.sin((TAU * i) / 6);
      b.rod(0x40152a, [s * 0.17, -1.72, c * 0.17], [s * 0.2, -1.21, c * 0.2], 0.008);
    }
    const frame = b.bake(group);
    const firelight = new Parts(w);
    firelight.ball(lit(0xff8c21, 1.78), 0, 0, 0, 0.066, 0.109, 0.066);
    const flame = firelight.bake(frame);
    flame.position.y = -1.34;
    fleet.push(group.matrix);
    if (j === 0) {
      w.uniforms.gondola = { value: fleet };
      sheet(
        w,
        8,
        96,
        28,
        `
      int craft=idx;
      decode(craft*41);
      float y=st.y,a=st.x*tau;
      float r=pow(max(.0,sin(pi*y)),.544)*(.68+.49*y);
      r+=.192*(1.-y)*(1.-y);
      r*=.986-.018*cos(a*16.);
      p=vec3(r*sin(a),y*2.34-1.19,r*cos(a));
      paint=mix(dye[2],dye[1],smoothstep(-.43,.56,C.y+.67*A.z));
      alpha=beat(craft)+.17*F.y;
      p=(gondola[craft]*vec4(p,1.)).xyz;
    `,
        {
          code: 'uniform mat4 gondola[8];',
          fragment: `
      vec3 n=normalize(cross(dFdx(at),dFdy(at)));
      float sun=sat(dot(n,normalize(vec3(-.91,.38,-.28))));
      float stripe=st.x*16.;
      float wave=st.y+.047*cos(8.*tau*st.x);
      vec3 fabric=mix(dye[0],paint,step(.5,fract(stripe*.5)));
      if(abs(wave-.57)<.139)fabric=mix(dye[1],dye[2],step(.5,fract(stripe*.5)));
      if(abs(abs(wave-.57)-.16)<.012)fabric=dye[2];
      float seam=.73+.24*smoothstep(.0,.12,min(fract(stripe),1.-fract(stripe)));
      float d=1./gl_FragCoord.w;
      vec3 c=fabric*seam*(.23+1.34*sun+.163*n.y);
      c+=vec3(1.,.29,.027)*bell((st.y-.17)*5.)*(.21+.57*alpha);
      gl_FragColor=vec4(mix(c,vec3(1.,.66,.34),smoothstep(9.,57.,d)*.76),1.);
    `,
        }
      );
    }
    const z = j === 0 ? -1.6 : -5.53 - j * 3.83;
    const x =
      j === 0
        ? 1.57 + 0.71 * v[0]
        : ([-1, -0.24, -0.51, 0.49, -0.08, 0.285, -0.39, 0.074][j] + 0.04 * motion[2]) * (9 - z);
    const base = j === 0 ? 4.34 : 3.23 + (9 - z) * (0.147 + 0.09 * v[2]);
    group.scale.setScalar(j === 0 ? 1.09 : 0.87 + 0.37 * fire[6]);
    w.updates.push(() => {
      const t = w.time,
        air = w.meter.values[j];
      group.position.set(
        x + 1.36 * Math.sin(0.126 * t + motion[2] * 3),
        base + 0.346 * Math.sin(0.373 * t + 0.61 * j) + 0.22 * w.meter.drive,
        z + 0.91 * Math.sin(0.16 * t + v[3])
      );
      group.rotation.set(
        0.028 * Math.sin(0.95 * t + j),
        0.097 * t + v[6],
        0.083 * Math.sin(0.51 * t + j * 0.38)
      );
      flame.scale.y = 0.19 + air + 0.16 * Math.sin(11.1 * t + j);
    });
  }
  w.updates.push(() => {
    const v = w.movement.pose;
    w.view(
      [1.33 * Math.sin(0.134 * w.time) + v[4], 3.38 + 0.51 * v[5], 10.31 + 1.07 * v[6]],
      [0.86 * v[4], 3.28 + 0.21 * v[7], -2],
      39.4,
      1.39
    );
  });
  return w;
}
