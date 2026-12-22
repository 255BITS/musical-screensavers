// Heads or tails. The old picture turns out to be one side of a coin on a table.
// It is flicked into the air, and what comes down is improbable: it lands on its
// edge and spins there, so fast that both worlds are seen at once in a globe of
// glass and gold. Then it tires, wobbles faster and faster like every coin, and
// snaps flat with the other side up. That is the next world.
//
// One unit is the radius of the coin. In its own frame it lies in x and z. The
// new picture is on the side of +y and the old one on the other, and both are
// upright when the coin is turned about its vertical diameter.
import { clamp, mix, smooth, TAU } from '../../random.js';
import { album, albumGLSL, albumSize } from './parts.js';
import { haze, stage } from './studio.js';

const half = 0.07, // of its thickness
  field = 0.86, // the radius of the picture on it
  lens = 0.42; // half the height of the view at a distance of one
const seconds = 7.8;
const shutter = 10; // how many moments one long exposure holds
const land = 0.41,
  tire = 0.6,
  rest = 0.79;
const spin = 1.15 * TAU * seconds; // radians in the whole trick, as the eye sees it

// The way down of a tired coin. The lean ends in finite time, faster and faster,
// and it rolls on its edge without slipping. So its picture turns ever more
// slowly while the lean races round. Rows of lean, way round, own turn.
const rows = 400;
const lean = (w) => (Math.PI / 2) * Math.cbrt(1 - w) * mix(1, 0.27, smooth(0, 0.6, w));
export const fall = (() => {
  const list = [[Math.PI / 2, 0, 0]];
  const step = ((rest - tire) * seconds) / rows;
  for (let i = 1; i <= rows; i++) {
    const a = lean((i - 0.5) / rows),
      go = TAU * Math.min(4.2, 1.15 / Math.sin(a) ** 0.75) * step;
    const [, way, own] = list[i - 1];
    list.push([lean(i / rows), way + go, own - go * Math.cos(a)]);
  }
  // It starts so that the picture is upright when all is still.
  const [, way, own] = list[rows];
  return list.map(([a, b, c]) => [a, b - way - own, c]);
})();

// Where the coin is: lean, way round, own turn, and the height of its middle.
// `flick` is the moment when it leaves the table.
export function pose(q, flick) {
  const from = fall[0][1] - spin * (tire - land);
  let a = 0,
    way = 0,
    own = 0,
    turn = Math.PI,
    hop = 0;
  if (q >= tire) {
    const at = clamp((q - tire) / (rest - tire)) * rows,
      i = Math.min(rows - 1, Math.floor(at));
    [a, way, own] = fall[i].map((v, k) => mix(v, fall[i + 1][k], at - i));
    turn = 0;
  } else if (q >= land) {
    a = Math.PI / 2;
    way = from + spin * (q - land);
    turn = 0;
    const u = (q - land) / 0.05;
    hop = u < 1 ? 0.5 * u * (1 - u) : 0;
  } else if (q > flick) {
    const u = (q - flick) / (land - flick);
    // About three turns and a half, which end with the speed of the spin.
    const last = spin * (land - flick),
      go = -Math.PI - from - TAU * Math.round((3.4 * TAU - Math.PI - from) / TAU);
    turn = Math.PI + (2 * go + last) * u - (last + go) * u * u;
    a = (Math.PI / 2) * smooth(0, 0.62, u);
    hop = 7.4 * u * (1 - u);
  }
  // Its lowest point may touch the table and never goes through it.
  const up = Math.abs(Math.cos(a) * Math.cos(turn));
  const least = Math.sqrt(Math.max(0, 1 - up * up)) + half * up;
  return { lean: a, way, own, turn, y: Math.hypot(hop, least) };
}

// For people who want less motion it turns over once, slowly, on its edge.
function turnOver(q) {
  const turn = Math.PI * (1 + smooth(0.24, 0.72, q)),
    up = Math.abs(Math.cos(turn));
  return { lean: 0, way: 0, own: 0, turn, y: Math.sqrt(Math.max(0, 1 - up * up)) + half * up };
}

// A turned body: across the field, up the inside of the rim, over it and down
// the milled edge. The far parts come first, for it is drawn without depth.
function mint(T) {
  const line = [
    [0, half - 0.022, 0, 1],
    [field, half - 0.022, 0, 1],
    [field, half - 0.022, -0.8, 0.6],
    [field + 0.018, half - 0.004, -0.8, 0.6],
    [field + 0.03, half, 0, 1],
    [0.972, half, 0, 1],
    [0.992, half - 0.008, 0.7, 0.7],
    [1, half - 0.024, 1, 0],
    [1, 0, 1, 0],
  ];
  const around = 128,
    position = [],
    normal = [],
    index = [];
  for (const side of [1, -1])
    line.forEach(([r, y, nr, ny], j) => {
      for (let i = 0; i <= around; i++) {
        const a = (TAU * i) / around,
          c = Math.cos(a),
          s = Math.sin(a);
        position.push(r * c, side * y, r * s);
        normal.push(nr * c, side * ny, nr * s);
        if (j && i < around) {
          const k = position.length / 3 - 1,
            o = k - around - 1;
          if (side > 0) index.push(o, o + 1, k, o + 1, k + 1, k);
          else index.push(o, k, o + 1, o + 1, k, k + 1);
        }
      }
    });
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  geometry.setIndex(index);
  return geometry;
}

// Small change on the table: x, z and how many lie there.
const piles = [
  [-2.75, -1.25, 5],
  [-3.7, 0.35, 2],
  [2.95, -1.75, 3],
  [3.35, 0.75, 1],
];
const change = piles.flatMap(([x, z, n], i) =>
  Array.from({ length: n }, (_, j) => [
    x + 0.07 * Math.sin(5 * i + 2.4 * j),
    j,
    z + 0.07 * Math.cos(3 * i + 1.7 * j),
    i + 1.3 * j,
  ]),
);
const small = 0.62; // their size

const placeGLSL = `
  uniform sampler2D haze;
  uniform vec3 eye;
  uniform mat3 view;
  uniform vec3 key;          // toward the lamp
  uniform float upside;
  vec3 soft(vec2 uv){return textureLod(haze,clamp(uv,0.,1.),0.).rgb;}
  float box(vec2 p,vec2 b,float w){vec2 d=abs(p)-b;return 1.-smoothstep(-w,w,length(max(d,0.))+min(max(d.x,d.y),0.));}
  // The room by its directions, always a little out of focus: a tall window with
  // the blue hour behind it, and a fire. Gold and polish see the same room.
  vec3 room(vec3 d,float w){
    float el=d.y/length(d.xz+1e-4),az=atan(d.x*hand,-d.z);
    vec3 c=mix(vec3(.05,.021,.016),vec3(.085,.04,.03),ramp(-.02,.02,el))*(1.-.5*ramp(.1,.7,el));
    c*=1.-.4*box(vec2(az,el+.015),vec2(3.,.006),.008);
    c+=soft(vec2(.5+.3*sin(az),.6))*.22*ramp(-.3,.4,el);
    vec2 p=vec2(az+.46,el-.17);
    float arch=box(p,vec2(.21,.2),.012+w);
    // Dusk over hills, with a few lit houses, and snow that drifts past.
    vec3 glow=mix(vec3(.66,.37,.36),vec3(.09,.19,.48),ramp(-.12,.12,p.y)),dusk=glow;
    for(int i=0;i<2;i++){
      float k=float(i),hill=-.075-.035*k+.022*sin(az*(9.+7.*k)+1.+2.*k)+.01*sin(az*31.+k);
      dusk=mix(dusk,mix(vec3(.2,.17,.3),vec3(.05,.06,.13),k),ramp(hill+.012,hill-.008,p.y));
    }
    vec2 h=vec2(az*34.,floor((el-.03)*70.)),cell=floor(h);
    dusk+=vec3(1.3,.75,.25)*step(.8,hash21(cell+3.))*exp(-30.*pow(fract(h.x)-.5,2.))*ramp(.028,.0,abs(p.y+.128));
    vec2 fl=vec2(az*26.+.5*sin(age*.6+el*9.),el*26.+age*1.1),fc=floor(fl);
    vec2 fo=fract(fl)-.3-.4*vec2(hash21(fc),hash21(fc+7.));
    dusk+=vec3(.5,.52,.62)*step(.66,hash21(fc+11.))*(1.-smoothstep(.03,.05+.13*hash21(fc+5.),length(fo)));
    vec2 bar=abs(fract(vec2(p.x/.14+.5,p.y/.1333+.5))-.5)*vec2(.14,.1333);
    dusk*=mix(1.,.1,1.-smoothstep(0.,.008+w*.5,min(bar.x,bar.y)-.003));
    c=mix(c,vec3(.12,.065,.045),box(p,vec2(.232,.222),.008+w));
    c=mix(c,dusk*1.45,arch);
    c+=glow*.22*exp(-9.*dot(p,p));
    // The hearth: an arch of stone, logs, and tongues of flame.
    vec2 f=vec2(az-.5,el+.005);
    float lick=.85+.15*sin(age*5.3)*sin(age*3.1)+.25*pulse.x;
    float stone=box(f-vec2(0.,.02),vec2(.2,.15),.008+w);
    c=mix(c,vec3(.13,.085,.065)*(1.+1.6*exp(-60.*dot(f,f))),stone);
    c=mix(c,vec3(.16,.08,.045),box(f-vec2(0.,.178),vec2(.235,.013),.006+w));
    float top=.075+.055*sqrt(max(0.,1.-f.x*f.x/.0156));
    float hole=(1.-smoothstep(-.006-w,.006+w,abs(f.x)-.122))*(1.-smoothstep(-.006-w,.006+w,f.y-top));
    float tongue=0.,bed=f.y+.045;
    for(int i=0;i<6;i++){
      float k=float(i),x=f.x+.085-.034*k+.010*sin(age*(3.+k)+f.y*38.+k*2.);
      float tall=(.10+.045*sin(k*2.3+1.)+.024*sin(age*(4.1+k*.7)+k))*lick,u=bed/tall;
      tongue+=exp(-pow(x/(.026*max(1.1-u,.04)),2.))*smoothstep(-.35,.1,u)*(1.-smoothstep(.35,1.1,u));
    }
    vec3 fire=vec3(.13,.03,.012)*(1.+3.*exp(-pow(bed*24.,2.)));
    float log_=box(f+vec2(.0,.062+.006*sin(f.x*60.)),vec2(.085,.010),.006+w);
    fire=mix(fire,vec3(.05,.02,.012)+vec3(1.1,.28,.04)*ramp(.45,.9,noise(vec2(f.x*70.,age*.5))),log_);
    fire+=vec3(1.5,.5,.08)*min(tongue,1.2)+vec3(.9,.75,.35)*max(tongue-.6,0.);
    c=mix(c,fire*lick*1.2,hole);
    c+=vec3(.75,.27,.07)*lick*.3*exp(-9.*dot(f,f));
    // The lamp overhead, and a paler one behind us.
    float l=dot(d,key);
    c+=vec3(1.,.86,.64)*(1.7*smoothstep(.90,.955,l)+.22*max(l,0.)*max(l,0.));
    c+=vec3(.5,.55,.7)*.7*smoothstep(.75,.95,dot(d,normalize(vec3(.75*hand,.42,.62))));
    return c;
  }`;

export const coin = {
  name: 'coin',
  proxy: 'honeycomb',
  seconds,
  calm: true,
  // Two round subjects, or two colors far apart, are told apart on a spinning coin.
  suits: (a, b, heroes) =>
    0.55 +
    0.1 * Math.abs(a[4] - b[4]) +
    0.1 * Math.abs(a[3] - b[3]) +
    0.05 * (heroes?.[0]?.[2] > 0.25) +
    0.07 * (heroes?.[1]?.[2] > 0.25),
  make(kit) {
    const { T, renderer } = kit;
    const air = haze(kit),
      deep = stage(kit),
      pages = album(kit);
    const turns = Array.from({ length: shutter }, () => new T.Matrix3()),
      seats = Array.from({ length: shutter }, () => new T.Vector4());
    const own = {
      ...pages.uniforms,
      haze: air.map,
      eye: { value: new T.Vector3() },
      view: { value: new T.Matrix3() },
      key: { value: new T.Vector3() },
      upside: { value: 0 },
      turns: { value: turns },
      seats: { value: seats }, // the middle, and how much of the exposure
      crop: { value: new T.Vector4() }, // the middle of either picture on its side
      scale: { value: 1 }, // half the height of a picture on the coin
      open: { value: 0 }, // 0 while the picture still is the frame
      fuse: { value: 0 }, // 1 while it is a globe
      click: { value: 9 }, // seconds since it fell flat
      jolt: { value: new T.Vector2(9, 9) }, // seconds since it struck, and fell flat
    };
    const back = kit.pass(
      `${placeGLSL}
      uniform vec4 seats[${shutter}];
      uniform mat3 turns[${shutter}];
      uniform float fuse,open;
      uniform vec2 jolt;
      // How much of the coin lies that way from a point on the table.
      float disc(vec3 P,vec3 d,vec3 C,vec3 N){
        float k=dot(d,N);
        if(abs(k)<.004)return 0.;
        float t=dot(C-P,N)/k;
        if(t<=0.)return 0.;
        float w=.025+.13*t;
        return (1.-smoothstep(1.-w,1.+w,length(P+d*t-C)))/(1.+.12*t*t);
      }
      vec3 veneer(vec2 s,float r,float px){
        // Twenty wedges of walnut, each the mirror image of the next.
        float a=atan(s.y,s.x)/tau*20.,k=floor(a),f=fract(a);
        float m=mod(k,2.)<.5?f:1.-f;
        vec2 g=vec2(r*.9+k,(m-.5)*r*.314);
        float vein=fbm(vec2(g.x*1.1+3.,g.y*13.+2.*noise(g*vec2(1.3,2.)))),fine=noise(vec2(g.x*5.,g.y*95.));
        vec3 c=mix(vec3(.095,.045,.026),vec3(.37,.2,.105),ramp(.2,.85,vein))*(.82+.3*fine);
        c*=.86+.28*ramp(-.3,.3,sin(k*2.4)*.3+.12*cos(k*pi));
        float seam=abs(f-.5);
        c*=1.-.5*ramp(.5-(.006+px)/max(r,.1)*2.,.5,seam);
        return c;
      }
      void main(){
        vec2 p=plane(st);
        vec3 d=normalize(view*vec3(p*${lens},-1.));
        vec3 c;
        float t=-eye.y/min(d.y,-1e-4);
        vec3 P=eye+d*t;
        float r=length(P.xz),px=t/(height*max(-d.y,.05))*1.2;
        const float edge=5.6;
        float on=d.y<-1e-4?1.-smoothstep(-px,px,r-edge):0.;
        vec3 away=room(d,.012);
        c=away;
        if(on>0.){
          vec3 wood=veneer(P.xz,r,px);
          // A band of ebony with diamonds of pearl between two lines of brass.
          float ang=atan(P.z,P.x)/tau;
          for(int i=0;i<2;i++){
            float R=i==0?1.62:4.9;
            float band=1.-smoothstep(.1-px,.1+px,abs(r-R));
            if(band>0.){
              wood=mix(wood,vec3(.028,.02,.02),band);
              float n=i==0?40.:112.;
              vec2 q2=vec2((fract(ang*n)-.5)*tau*R/n,r-R);
              float dia=abs(q2.x)/.075+abs(q2.y)/.052;
              float ps=px/.05;
              wood=mix(wood,mix(vec3(.6,.62,.58),vec3(.7,.5,.6),noise(P.xz*9.)),(1.-smoothstep(1.-ps,1.+ps,dia))*.85);
            }
            float brass=1.-smoothstep(.014,.014+px,abs(abs(r-R)-.112));
            wood=mix(wood,vec3(.78,.52,.2),brass*min(1.,.02/px));
          }
          float lit=.16+1.15*exp(-.085*dot(P.xz-vec2(-.4*hand,-.3),P.xz-vec2(-.4*hand,-.3)));
          vec3 mood=soft(vec2(.5+.1*P.x,.5));
          vec3 lampc=vec3(1.,.83,.62),sum=lampc*lit;
          vec3 C=seats[${shutter - 1}].xyz,N=turns[${shutter - 1}]*vec3(0.,1.,0.);
          float sh=disc(P+vec3(0.,.001,0.),key,C,N);
          vec3 to=C-P;
          float ball=length(cross(key,to));
          sh=mix(sh,.62*(1.-smoothstep(.25,1.2,ball)),fuse);
          // Where it touches, no light gets in.
          float low=C.y-sqrt(max(0.,1.-N.y*N.y))-.07*abs(N.y);
          vec2 foot=C.xz-(abs(N.y)<.9999?normalize(N.xz)*N.y*inversesqrt(max(1e-5,1.-N.y*N.y))*sqrt(max(0.,1.-N.y*N.y)):vec2(0.))*(1.-fuse);
          float touch=mix(length((P.xz-foot)*vec2(1.,1.)),abs(length(P.xz-C.xz)-1.)*step(1.,length(P.xz-C.xz)),smoothstep(.93,1.,abs(N.y)));
          float ao=.8*exp(-touch*mix(9.,7.,abs(N.y)))*exp(-3.5*max(low,0.));
          sum*=1.-.9*sh;
          sum+=vec3(.12,.075,.06)+mood*.5;
          for(int i=0;i<4;i++){
            vec3 o=i==0?vec3(${piles[0]}.):i==1?vec3(${piles[1]}.):i==2?vec3(${piles[2]}.):vec3(${piles[3]}.);
            vec2 at=o.xy*vec2(hand,1.);
            float h=o.z*.11,l=length(P.xz-at)/.62;
            // The shadow of a pile runs away from the lamp.
            vec2 run=-key.xz/key.y*h,e=P.xz-at;
            float u=clamp(dot(e,run)/dot(run,run),0.,1.);
            float s=length(e-run*u);
            sum*=1.-.85*(1.-smoothstep(.56-.1*u,.66+.16*u,s));
            sum*=1.-.5*exp(-max(l-1.,0.)*7.);
          }
          c=wood*sum*(1.-ao);
          // The lamp sends a gleam of gold from the coin that runs round the table.
          vec3 g=reflect(-key,N);
          if(g.y<0.)c+=(wood+.05)*vec3(1.5,.98,.42)*disc(P,-g,C,N)*1.5*(1.-fuse);
          // As a globe it gathers a ring of light instead.
          float ring=length(P.xz-C.xz);
          c+=(wood+.03)*vec3(1.5,1.,.45)*fuse*(.55*exp(-pow((ring-1.12)*5.,2.))+.3*exp(-pow((ring-.42)*6.,2.)))*(.75+.6*pulse.w);
          // The knock of the coin runs outward through the polish.
          for(int i=0;i<2;i++){
            float s=i==0?jolt.x:jolt.y;
            c+=(wood+.04)*vec3(1.2,.85,.5)*gauss((ring-1.-3.6*s)*5.)*exp(-3.4*s)*.9;
          }
          float F=.045+.75*pow(1.-max(-d.y,0.),5.);
          vec3 m=reflect(d,vec3(0.,1.,0.));
          c+=room(normalize(m+vec3(0.,.012*(noise(P.xz*3.)-.5),0.)),.035)*F*(1.-.75*ao);
          // The brass lip.
          float lip=1.-smoothstep(.03,.03+px,abs(r-edge+.03));
          c=mix(c,vec3(.6,.4,.16)*(.35+.6*lit),lip*.8);
          c=mix(away,c,on);
        }
        c/=1.+.35*luma(c);
        c*=1.-.13*dot(st*2.-1.,st*2.-1.);
        c+=(hash21(gl_FragCoord.xy)-.5)/200.;
        gl_FragColor=vec4(mix(q<.5?was(st):will(st),c,ramp(0.,.3,open)),1.);
      }`,
      own,
    );
    const seen = `varying vec3 at,out_,mine,flat_;
      varying vec3 X,Y,Z;
      varying float share,plain;
      uniform vec4 crop;
      uniform float scale,open,click,fuse;
      ${placeGLSL}`;
    const put = `${seen}
      void place(mat3 turn,vec3 seat,vec3 v,vec3 n){
        mine=v;flat_=n;
        X=turn*vec3(1.,0.,0.);Y=turn*vec3(0.,1.,0.);Z=turn*vec3(0.,0.,1.);
        at=turn*v+seat;out_=turn*n;
        vec3 p=at;
        if(upside>.5)p.y=-p.y;
        p=(p-eye)*view;
        gl_Position=vec4(p.xy/aspect/${lens},(-p.z*60.1-12.)/59.9,-p.z);
      }`;
    const look = `${seen}
      ${albumGLSL}
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      // What lies round the coin, with the table below.
      vec3 all_round(vec3 d,float w){
        vec3 low=vec3(.2,.095,.045)*(.55+.5*exp(-2.*abs(d.y)))+soft(vec2(.5+.4*d.x,.4))*.3;
        return mix(low,room(vec3(d.x,max(d.y,.0),d.z),w),ramp(-.08,.03,d.y));
      }
      vec3 metal(vec3 n,vec3 v){
        vec3 r=reflect(-v,n);
        float f=pow(1.-clamp(dot(n,v),0.,1.),5.),day=max(dot(n,key),0.);
        vec3 g=mix(vec3(1.,.70,.31),vec3(1.,.9,.7),f);
        return g*(all_round(r,.07)*1.5+.05+.42*day*day+luma(soft(.5+.4*r.xy))*.3);
      }
      // The small change has a flake of six rays on it.
      float flake(vec2 p){
        float r=length(p),a=abs(mod(atan(p.y,p.x),tau/6.)-tau/12.);
        float x=r*cos(tau/12.-a),y=r*sin(tau/12.-a);
        float arm=1.-smoothstep(.02,.055,y);
        for(int i=0;i<2;i++){float b=.3+.2*float(i);arm=max(arm,(1.-smoothstep(.015,.045,abs((x-b)-y*.75)))*step(b,x+.02)*step(y,.2-.08*float(i)));}
        return arm*step(r,.74);
      }
      void main(){
        if((gl_FrontFacing?1.:0.)==upside)discard;
        float r=length(mine.xz),side=mine.y<0.?-1.:1.;
        vec3 v=normalize(vec3(eye.x,upside>.5?-eye.y:eye.y,eye.z)-at),n=normalize(out_);
        bool inside=r<${field}&&abs(flat_.y)>.95;
        vec3 fx=X*side,fy=-Z,fz=Y*side;
        vec2 f=vec2(mine.x*side,-mine.z);
        float px=fwidth(r);
        vec3 c;
        if(plain>.5){
          float e=.02,h=flake(f),hx=flake(f+vec2(e,0.)),hy=flake(f+vec2(0.,e));
          if(inside)n=normalize(fz-(fx*(hx-h)+fy*(hy-h))*.8);
          c=metal(n,v)*(inside?.62+.3*h:1.);
        }else if(inside){
          vec2 pic=(side>0.?crop.zw:crop.xy)+f/scale;
          vec2 uv=frame(pic);
          float lod=log2(max(${albumSize}.*max(length(dFdx(uv)),length(dFdy(uv))),1e-4));
          vec2 to=fold(uv);
          // Bright things stand up from the ground, softly.
          float l2=max(lod,0.)+2.6,e=exp2(l2)/${albumSize}.*.8;
          vec3 ink;float h,hx,hy;
          if(side>0.){
            ink=willAt(to,lod);h=luma(willSoft(to,l2));hx=luma(willSoft(to+vec2(e,0.),l2));hy=luma(willSoft(to+vec2(0.,e*aspect.x/aspect.y),l2));
          }else{
            ink=wasAt(to,lod);h=luma(wasSoft(to,l2));hx=luma(wasSoft(to+vec2(e,0.),l2));hy=luma(wasSoft(to+vec2(0.,e*aspect.x/aspect.y),l2));
          }
          vec2 g=vec2(hx-h,hy-h);
          float steep=length(g);
          n=normalize(fz-(fx*g.x+fy*g.y)*1.5);
          float day=max(dot(n,key),0.);
          // Enamel, with gold where one color meets another.
          vec3 glaze=mix(ink,pow(ink,vec3(.8))*1.06,.6)*(.74+.42*day);
          vec3 rr=reflect(-v,normalize(mix(fz,n,.35)));
          float fr=.035+.6*pow(1.-max(dot(fz,v),0.),5.);
          glaze+=(1.-min(glaze,1.))*all_round(rr,.05)*fr*1.6;
          float wire=ramp(.05,.15,steep)*.6*ramp(-1.2,.8,lod);
          c=glaze;
          if(wire>.004)c=mix(c,metal(n,v)*(.45+.8*luma(ink)),wire);
          // It lies a little deeper than the rim.
          c*=1.-.55*exp(-(${field}-r)*26.);
        }else{
          float a=atan(mine.z,mine.x);
          if(abs(flat_.y)<.4&&r>.98){
            float w=fwidth(a)*150./tau;
            n=normalize(n+(Z*mine.x-X*mine.z)*.75*sin(a*150.)*ramp(1.1,.3,w));
          }else if(abs(flat_.y)>.8){
            // A string of beads round the rim.
            float k=88./tau,b=(fract(a*k)-.5)/k*r;
            vec2 o=vec2(b,r-.932)/.0275;
            float l=length(o),show=ramp(.022,.007,px);
            if(l<1.){vec3 ra=(X*mine.x+Z*mine.z)/r,ta=(Z*mine.x-X*mine.z)/r;n=normalize(mix(n,normalize(fz*sqrt(1.-l*l)+ra*o.y+ta*o.x),show));}
          }
          c=metal(n,v);
          if(abs(flat_.y)>.8)c*=.72+.28*ramp(.028,.036,abs(r-.932));
        }
        // Falling flat, it rings, and the rim lights up.
        c+=(1.-min(c,1.))*vec3(1.,.8,.45)*exp(-abs(r-.93)*24.)*exp(-click*4.)*.8;
        c/=1.+.22*luma(c);
        // The long exposure is bright where the coin stays longest.
        c*=1.+fuse*(1.-plain)*(inside?.22:1.);
        float k=share;
        if(upside>.5){
          vec3 d=normalize(at*vec3(1.,-1.,1.)-eye);
          k*=(.07+.8*pow(1.-max(-d.y,0.),4.))*exp(-.55*max(at.y,0.));
        }
        vec2 here=gl_FragCoord.xy/(height*aspect);
        c=mix(q<.5?was(here):will(here),c,open);
        gl_FragColor=vec4(upside>.5?c:land(c),k);
      }`;
    const glass = { depth: true, depthWrite: false, transparent: true };
    const one = mint(T);
    one.instanceCount = shutter;
    const body = kit.mesh(
      one,
      `uniform mat3 turns[${shutter}];uniform vec4 seats[${shutter}];${put}
      void main(){
        int i=gl_InstanceID;
        share=seats[i].w;plain=0.;
        place(turns[i],seats[i].xyz,position,normal);
      }`,
      look,
      own,
      glass,
    );
    const many = mint(T);
    many.setAttribute('put', new T.InstancedBufferAttribute(new Float32Array(change.flat()), 4));
    many.instanceCount = change.length;
    const coins = kit.mesh(
      many,
      `attribute vec4 put;uniform vec2 jolt;${put}
      void main(){
        float s=${small.toFixed(2)},c=cos(put.w),i=sin(put.w);
        // They jump when the coin strikes the table, the top ones highest.
        vec2 u=clamp(jolt/(.16+.035*put.y),0.,1.);
        float hop=dot(4.*u*(1.-u),vec2(.10,.05))*(.4+.5*put.y);
        share=1.;plain=1.;
        mat3 turn=mat3(c,0.,-i,0.,1.,0.,i,0.,c);
        place(turn,vec3(put.x*hand,(put.y*2.+1.)*${half}*s+hop,put.z),position*s,normal);
        mine=position;
      }`,
      look,
      own,
      { depth: true, transparent: true },
    );
    const finish = kit.pass(
      `uniform sampler2D map;
      void main(){
        vec3 c=textureLod(map,st,0.).rgb;
        gl_FragColor=vec4(land(mix(mix(was(st),c,ramp(0.,.16,q)),will(st),ramp(.86,.99,q))),1.);
      }`,
      { map: { value: null } },
    );
    const m = new T.Matrix4(),
      step = new T.Matrix4();
    let flick, before, middle;
    return ({ prev, next, pass, target, first }) => {
      const { q, age, duration, calm, hand, sound } = pass;
      const { x: ax, y: ay } = kit.u.aspect.value;
      if (first) {
        flick = null;
        before = 1;
        middle = [0, 1].flatMap((i) => {
          const [x, y] = pass.heroes?.[i] ?? [0, 0];
          return [clamp(x, 1 - ax, ax - 1), clamp(y, 1 - ay, ay - 1)];
        });
      }
      // The thumb waits for a beat, but not for long.
      const beat = sound[3] > 0.3 && sound[3] > before + 0.02;
      before = sound[3];
      if (flick === null && ((beat && q > 0.165) || q > 0.225)) flick = clamp(q, 0.165, 0.23);
      const now = calm ? turnOver(q) : pose(q, flick ?? 1);
      const glide = (a, b) => {
        const t = clamp((q - a) / (b - a));
        return t * t * t * (t * (6 * t - 15) + 10);
      };
      const fuse = calm ? 0 : glide(land - 0.045, land + 0.05) * (1 - glide(tire - 0.05, tire + 0.035));
      own.fuse.value = fuse;

      // The camera hangs over the picture, comes down to the table to watch the
      // coin spin, and rises again to fall into the side that came up.
      const late = Number(q > 0.5);
      const [cx, cy] = middle.slice(2 * late);
      const near = field / (Math.hypot(ax + Math.abs(cx), ay + Math.abs(cy)) + 0.08);
      const log = (v) => Math.log(v / near);
      let zoom = near * Math.exp(late ? log(1.6) * (1 - glide(0.785, 0.955)) : log(1.75) * glide(-0.03, 0.2));
      zoom *= 1 + (late ? 0 : 0.16 * glide(0.2, 0.34));
      zoom *= late ? 1 + 0.03 * (1 - glide(0.6, 0.76)) : 1;
      let high = Math.PI / 2 - 0.62 * glide(0.036, 0.2) - 0.52 * glide(0.2, 0.36) - 0.24 * glide(0.36, 0.47);
      if (late) high = 0.19 + 0.5 * glide(0.585, 0.72) + (Math.PI / 2 - 0.69) * glide(0.74, 0.93);
      let side = hand * (0.34 * glide(0.04, 0.3) - 0.62 * glide(0.36, 0.74) + 0.28 * glide(0.72, 0.9));
      if (calm) {
        zoom = 1.7;
        high = 0.85;
        side = 0;
      }
      own.scale.value = Math.min(zoom, field + 0.01);
      const whole = 1 - smooth(field, 1.35, zoom);
      const drift = calm ? 0 : Math.sin(Math.PI * clamp((q - (flick ?? 1)) / (land - (flick ?? 1))));
      const aim = [
        -cx * own.scale.value * whole,
        calm
          ? 0.4
          : mix(
              half * 2,
              mix(0.55 * now.y, 0.86, glide(0.34, 0.45)),
              glide(0.18, 0.3) * (1 - glide(0.63, 0.78)),
            ),
        cy * own.scale.value * whole,
      ];
      const far = zoom / lens;
      const [ch, sh, cs, ss] = [Math.cos(high), Math.sin(high), Math.cos(side), Math.sin(side)];
      const out = [ch * ss, sh, ch * cs];
      own.eye.value.set(aim[0] + far * out[0], aim[1] + far * out[1], aim[2] + far * out[2]);
      own.view.value.set(cs, -sh * ss, out[0], 0, ch, out[1], -ss, -sh * cs, out[2]);
      own.key.value.set(-0.46 * hand, 0.83, 0.3).normalize();
      own.crop.value.set(...middle);
      own.open.value = calm ? 1 : smooth(0.004, 0.036, q) * (1 - smooth(0.945, 0.99, q));

      // The long exposure: this moment last, and those before it, further back.
      for (let i = 0; i < shutter; i++) {
        const k = shutter - 1 - i;
        const back_ = (k * TAU * smooth(0, 0.8, fuse)) / shutter;
        m.makeRotationY(now.way - (q < land ? 0 : back_));
        m.multiply(step.makeRotationX(now.lean));
        m.multiply(step.makeRotationZ(now.turn + (q < land ? back_ : 0)));
        m.multiply(step.makeRotationY(now.own));
        turns[i].setFromMatrix4(m);
        const e = m.elements,
          face = Math.abs(e[4] * out[0] + e[5] * out[1] + e[6] * out[2]);
        const share = 0.1 + 0.5 * face ** 4;
        seats[i].set(0, now.y, 0.75 * drift, k ? fuse * share : mix(1, share, fuse));
      }
      own.jolt.value.set(
        calm || q < land ? 9 : (q - land) * duration,
        q < (calm ? 0.72 : rest) ? 9 : (q - (calm ? 0.72 : rest)) * duration,
      );
      own.click.value = own.jolt.value.y;

      const solid = deep.open(next);
      air.draw();
      pages.update(prev, next);
      renderer.autoClear = true;
      own.upside.value = 0;
      back(solid);
      renderer.autoClear = false;
      own.upside.value = 1;
      coins(solid);
      if (now.y > 0.12) body(solid);
      renderer.clearDepth();
      own.upside.value = 0;
      coins(solid);
      body(solid);
      if (calm) {
        finish.uniforms.map.value = solid.texture;
        finish(target);
      } else deep.show(target);
    };
  },
};
