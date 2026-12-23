import { TAU, wrap } from '../random.js';

// The night garden, laid in stone like everything else in it. Rows of stones run
// round the moon and round every star, down the hills and round the beds below.
const { sin, cos, PI, round, max, floor } = Math;
export const lights = 15,
  flowers = 22;
export const reach = 74; // the garden repeats after this much flight

// Where moon and stars stand: azimuth, height, size. The first is the moon.
export function heavens(rng, moonAt) {
  const out = [[moonAt, 0.165, 0.125]];
  for (let k = 0; k < 900 && out.length < lights; k++) {
    const one = [(rng() - 0.5) * TAU, 0.06 + 0.62 * rng(), 0.016 + 0.018 * rng() ** 2],
      room = 0.3 - k * 0.0002;
    const near = out.some(([x, y, r], i) => {
      const dx = wrap(one[0] - x + PI, TAU) - PI;
      return Math.hypot(dx, one[1] - y) < room + (i ? 0 : r);
    });
    if (!near) out.push(one);
  }
  while (out.length < lights) out.push([9, 9, 0.01]);
  return out;
}

// Before a big moment the picture is turned over stone by stone, from its edge
// in. s: a place on the screen, one unit to half its height.
export const turnedGLSL = /* glsl */ `
uniform vec4 turned; // how far it is turned, and the radius of the wave back
float darkAt(vec2 s,float jitter){
  if(turned.x<=0.)return 0.;
  float r=length(s)+jitter,edge=mix(2.3,.2,turned.x);
  return smoothstep(edge-.14,edge+.14,r)*smoothstep(turned.y-.16,turned.y+.16,r);
}
`;

export const nightGLSL = /* glsl */ `
${turnedGLSL}
uniform vec4 heavens[${lights}];
uniform vec4 garden; // how far we flew, how high we are, light of the moon, age of the beat
float dice(vec3 p){return hash21(p.xy+p.z*17.31);}
// One stone in its joint. at: place in the stone 0..1, size and pixel in the same unit.
float laid(vec2 at,vec2 size,float px){
  vec2 e=min(at,1.-at)*size;
  float j=.07*size.y;
  return mix(.72,smoothstep(j-.6*px,j+.8*px,min(e.x,e.y)),smoothstep(.3,.12,px/size.y));
}
vec3 cutStone(vec3 paint,vec2 at,vec2 size,vec3 key,float px){
  float a=dice(key),b=dice(key+3.1),body=laid(at,size,px);
  // Each lies a little askew, so each shines a little differently.
  paint*=.86+.28*a;
  paint+=paint*.9*pow(b,14.)*(.5+lightBand(int(a*11.99)));
  float slope=(at.x-.5)*(a-.5)+(at.y-.5)*(b-.3);
  // Dark mortar of the same color: the joints whisper, and the eye rests here.
  return mix(paint*.34+vec3(.001,.001,.003),paint*(1.+.5*slope),body);
}
vec3 heavenAt(vec2 s,float px){
  float best=9.,size=.036;
  int one=0;
  vec2 way=vec2(1.,0.);
  for(int i=0;i<${lights};i++){
    vec2 v=s-heavens[i].xy;
    v.x-=tau*floor(v.x/tau+.5);
    float d=length(v)-1.6*heavens[i].z;
    if(d<best){best=d;one=i;way=v;}
  }
  float r=length(way),big=heavens[one].z;
  size=one==0?.0312:.036;
  float row=floor(r/size),mid=(row+.5)*size,many=max(1.,floor(tau*mid/size+.5));
  float turned=atan(way.y,way.x)/tau+.5+.5*fract(row*.618);
  float col=turned*many;
  vec3 key=vec3(mod(floor(col),many),row,float(one)*7.+3.);
  float out_=(mid-big)/size,a=dice(key+9.);
  // Blue in blue, in bands that wind outward.
  float band=.5+.35*sin(row*1.3+1.2*sin(turned*tau*2.+float(one)*2.3)+salt);
  vec3 c=mix(vec3(.004,.012,.05),vec3(.008,.034,.12),band);
  c=mix(c,vec3(.012,.07,.15),step(.86,a)*band);
  float ring=out_;
  vec3 gold=vec3(1.,.55,.12);
  float glow=(one==0?1.:.5+1.3*heavens[one].w);
  c+=gold*(one==0?.3:.2)*glow*exp(-max(0.,ring)*(one==0?.55:1.))*(.55+.45*band);
  if(ring<0.){
    c=one==0?mix(vec3(.95,.86,.62),vec3(.86,.62,.3),smoothstep(-.2,.9,.8*fbm(way*13.+4.)+.35*a))*(.72+.16*garden.z)
            :mix(vec3(1.,.9,.6),gold,smoothstep(-2.,0.,ring))*glow*1.2;
    if(one==0)c*=.62+.38*smoothstep(-1.,.7,(way.x*.55+way.y*.8)/big);
  }else if(ring<1.&&one==0)c=gold*.75;
  c*=mix(1.,.62,smoothstep(.1,.7,s.y));
  return cutStone(c,vec2(fract(col),fract(r/size)),vec2(tau*mid/many,size),key,px);
}
// Beds of the garden far below: every one is a rosette.
vec3 bedAt(vec2 p,float px,float far){
  vec2 cell=floor(p),way=vec2(0.);
  float best=9.;
  vec2 one=vec2(0.);
  for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
    vec2 q=cell+vec2(float(i),float(j));
    vec2 v=p-q-.5-.36*vec2(hash21(q+3.7)-.5,hash21(q+8.3)-.5)*2.;
    float d=dot(v,v);
    if(d<best){best=d;way=v;one=q;}
  }
  float r=sqrt(best),size=.09,kind=hash21(one+salt),a=atan(way.y,way.x);
  float row=floor(r/size),mid=(row+.5)*size,many=max(1.,floor(tau*mid/size+.5)),col=(a/tau+.5)*many;
  float petals=5.+floor(4.*kind),leafy=.27+.11*cos(a*petals);
  vec3 bloom=kind<.3?vec3(.32,.05,.12):kind<.55?vec3(.36,.17,.03):kind<.8?vec3(.12,.07,.32):vec3(.2,.22,.28);
  vec3 green=mix(vec3(.004,.024,.024),vec3(.007,.04,.03),.5+.5*sin(row*1.9));
  float in_=smoothstep(.02,-.02,mid-leafy*(.6+.6*hash21(one+1.3)));
  vec3 c=mix(green,bloom*(.2+.36*mid/.4),in_);
  if(row<1.5)c=mix(c,vec3(.15,.085,.02),in_);
  c*=.8+.8*lightBand(int(kind*11.99))*in_;
  c=cutStone(c,vec2(fract(col),fract(r/size)),vec2(tau*mid/many,size),vec3(mod(floor(col),many),row,kind*91.),px);
  return mix(c,vec3(.008,.026,.034),far);
}
float ridge(int i,float a){
  float f=float(i);
  return .085-.05*f+(.05-.008*f)*sin(a*(2.+f)+salt+f*2.1)+.018*sin(a*(5.+2.*f)+3.*f+salt*2.)-.07*garden.y*(1.+.35*f);
}
vec3 night_(vec3 ray,vec2 xy){
  ray=normalize(ray);
  vec2 s=vec2(atan(ray.x,-ray.y),asin(clamp(ray.z,-1.,1.)));
  float px=length(vec2(dFdx(s.y),dFdy(s.y)))+1e-5;
  px=max(px,1e-4);
  vec3 c;
  // Three hills, the nearest first.
  for(int i=2;i>=0;i--){
    float f=float(i),line=ridge(i,s.x),low=line-s.y;
    if(low>0.&&low<.16){
      float size=.028+.007*f,row=floor(low/size),col=s.x/size*.9+.5*row;
      c=mix(vec3(.005,.026,.042),vec3(.01,.056,.04),f*.5)*(.85+.2*sin(row*1.3+f));
      c+=vec3(.13,.16,.08)*exp(-row*2.)*(.35+.65*exp(-3.*sq(s.x-heavens[0].x)))*(1.-.2*f);
      float lamp_=step(.985,dice(vec3(floor(col),row,f)))*step(1.5,row);
      c=mix(c,vec3(.9,.5,.12)*(.35+lightBand(i*4+1)),lamp_);
      c=cutStone(c,vec2(fract(col),fract(low/size)),vec2(size/.9,size),vec3(floor(col),row,f+40.),px);
      vec2 g=vec2(0.);
      if(i<2||low<.16)return c;
    }
  }
  if(s.y>ridge(0,s.x))return heavenAt(s,px);
  float deep=max(.03,-ray.z),high=13.+9.*garden.y;
  vec2 p=ray.xy/deep*high;
  p.y+=garden.x;
  return bedAt(p*.105,px*high/deep/deep*.105,smoothstep(.34,.12,deep));
}
vec3 sky(vec3 ray,vec2 xy){return night_(ray,xy)*(1.-.75*darkAt(xy,0.));}
`;

// One flower in stones: layers of petals, a heart, a stem with two leaves. Each stone:
// layer, along the petal, across it, angle, length, width, tone, key.
export function bloom() {
  const out = [];
  const layers = [
    [9, 1, 0.2],
    [9, 0.74, 0.55],
    [6, 0.46, 0.95],
  ];
  const g = 0.13;
  for (const [layer, [petals, long, off]] of layers.entries())
    for (let i = 0; i < petals; i++) {
      const rows = round((long - 0.12) / g);
      for (let j = 0; j < rows; j++) {
        const u = (j + 0.5) / rows,
          wide = 2 * long * (0.33 - 0.02 * layer) * sin(PI * (0.12 + 0.8 * u) ** 1.25) ** 0.75,
          many = max(1, round(wide / g));
        for (let k = 0; k < many; k++) {
          const v = ((k + 0.5) / many - 0.5) * wide,
            rim = j === rows - 1 || (many > 2 && (k === 0 || k === many - 1));
          out.push(
            layer,
            0.12 + u * (long - 0.12),
            v,
            ((i + off) / petals) * TAU,
            (long - 0.12) / rows,
            wide / many,
            rim ? 2 : j < 2 ? 0 : 1,
            (out.length * 0.0317) % 1,
          );
        }
      }
    }
  for (let row = 0; row < 3; row++) {
    const many = max(1, round((TAU * row * 0.08) / 0.08));
    for (let k = 0; k < many; k++)
      out.push(3, row * 0.08, 0, (k / many) * TAU, 0.085, 0.085, 3, (out.length * 0.0317) % 1);
  }
  // The stem hangs from the head: how far down, which side.
  for (let j = 0; j < 58; j++)
    for (let k = 0; k < 3; k++)
      out.push(4, j / 58, (k - 1) * 0.085, 0, 0.17, 0.09, 4, (out.length * 0.0317) % 1);
  for (const side of [-1, 1])
    for (let j = 0; j < 9; j++) {
      const wide = 0.62 * sin((PI * (j + 0.7)) / 9.6),
        many = max(1, round(wide / 0.13));
      for (let k = 0; k < many; k++)
        out.push(
          5,
          0.13 * (j + 0.5),
          ((k + 0.5) / many - 0.5) * wide,
          side,
          0.135,
          wide / many,
          floor(many / 2) === k ? 5 : 4,
          (out.length * 0.0317) % 1,
        );
    }
  return Float32Array.from(out);
}

// Where the flowers stand round the leaf: x, y, height of the head, size. Behind the
// ladybird they stand tall, and none stands in the way of the camera.
export function plant(rng, sample) {
  return Array.from({ length: flowers }, (_, i) => {
    const side = i % 2 ? 1 : -1,
      far = (i + 0.7 * rng()) / flowers,
      [a = 0, b = 0, c = 0] = sample(i);
    return {
      at: [
        side * (9.5 + 17 * far ** 0.8 + 1.4 * a),
        -7 - 0.55 * reach * ((far * 1.618 * 3) % 1) + 2 * b,
        -4.2 + 6.4 * rng() + 0.7 * c + 5 * far,
        1.9 + 1.5 * rng(),
      ],
      hue: floor(4 * rng()),
      lean: rng(),
    };
  });
}
export const flowerGLSL = /* glsl */ `
attribute vec4 petal,cutting;
attribute float who;
uniform vec4 beds[${flowers}],tempers[${flowers}],garden;
void main(){
  int i=int(who+.5),layer=int(petal.x+.5),tone=int(cutting.z+.5);
  vec4 bed=beds[i],mood=tempers[i]; // mood: hue, lean, how far open, its light
  float key=fract(cutting.w+who*.37),half_=${(reach / 2).toFixed(1)};
  vec3 root=bed.xyz;
  float y=root.y-garden.x;
  root.y=mod(y+half_+18.,2.*half_)-half_-18.;
  float near=smoothstep(half_-18.,half_-26.,root.y);
  root.z-=15.*garden.y;
  float sway=.12*sin(.7*swift+mood.y*20.)+.06*sin(1.3*swift+mood.y*50.);
  vec3 axis=normalize(vec3(-.5*sign(root.x)+sway,.62+.3*mood.y,.72));
  vec3 X=normalize(cross(vec3(0.,1.,.02),axis)),Y=cross(axis,X);
  vec3 p,along,n;
  int hue=int(mood.x+.5);
  float size=bed.w;
  if(layer<4){
    float a=petal.w+.1*sway,open=mood.z;
    vec2 d=vec2(cos(a),sin(a)),t=vec2(-d.y,d.x);
    float up=layer==3?.0:mix(1.25,.18+.3*petal.x,open)*(1.-.35*petal.y);
    float fold=layer==3?0.:.5*petal.z*petal.z/(petal.y+.2);
    vec3 out_=vec3(d*cos(up),sin(up));
    p=vec3(t*petal.z,0.)+out_*petal.y+vec3(0.,0.,fold+.05*petal.x);
    n=normalize(vec3(-d*sin(up),cos(up))-vec3(t*petal.z*.9,0.));
    along=out_;
    p=root+size*(X*p.x+Y*p.y+axis*p.z);
    n=X*n.x+Y*n.y+axis*n.z;
    along=X*along.x+Y*along.y+axis*along.z;
    // Three stones to a flower: base, blade and rim.
    int dye_=hue==0?(tone==0?11:tone==1?5:1):hue==1?(tone==0?4:tone==1?3:2):hue==2?(tone==0?6:tone==1?11:7):(tone==0?5:tone==1?1:10);
    if(layer==3)dye_=2;
    dyeIt(float(dye_),1.,key);
  }else{
    float down=layer==4?petal.y:.3+.16*step(0.,petal.w);
    vec3 foot=vec3(root.xy+vec2(1.6*sin(mood.y*9.),-2.),-26.-15.*garden.y);
    vec3 a=mix(root,foot,down);
    a.xy+=vec2(-axis.x,-axis.y)*1.6*sin(3.1416*min(1.,down*2.2))*size*.35;
    vec3 side=vec3(1.,0.,0.),down_=normalize(foot-root);
    if(layer==4){
      p=a+side*petal.z*size;p.y-=abs(petal.z)*.6*size;
      along=down_;n=normalize(vec3(petal.z*6.,1.,.3));
    }else{
      vec3 way=normalize(vec3(petal.w,.35,.55-.5*petal.y));
      p=a+size*(way*petal.y*1.1+vec3(0.,.3,-.8)*petal.z);
      along=way;n=normalize(vec3(-.3*petal.w,.7,.7));
    }
    n=normalize(n-along*dot(n,along));
    dyeIt(float(tone==5?9:8),tone==5?.8:.45,key);
    paint*=1.-.8*smoothstep(.0,.8,down);
  }
  // The night lies between us and them.
  float away=length(p-cameraPosition);
  paint*=(hue==3?.45:.7)*(.34+.6*mood.w)*mix(1.,.3,smoothstep(16.,60.,away));
  gleam=vec2(-.5,.25*mood.w);
  stoneAt(p,along,normalize(n-along*dot(n,along)),cutting.xy*size*near,key);
}
`;
