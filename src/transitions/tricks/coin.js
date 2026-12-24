// Heads or tails, in a black room. The old picture turns out to be one side of a
// worn iron coin on wet stone, among small ones that nobody took back.
// It is flicked into the air, and what comes down is improbable: it lands on its
// edge and spins there, so fast that both worlds are seen at once in a globe of
// glass and iron. Then it tires, wobbles faster and faster like every coin, and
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
const seconds = 10.4;
const shutter = 10; // how many moments one long exposure holds
const land = 0.47,
  tire = 0.635,
  rest = 0.81;
const spin = TAU * seconds; // radians in the whole trick, as the eye sees it

// The way down of a tired coin. The lean ends in finite time, faster and faster,
// and it rolls on its edge without slipping. So its picture turns ever more
// slowly while the lean races round. But first it sways: the old side nearly
// has it, then the new one does. Rows of lean, way round, own turn.
const rows = 400;
const lean = (w) => {
  const v = Math.max(0, w - 0.2) / 0.8,
    sway = 0.42 * Math.sin((TAU * w) / 0.56) * smooth(0, 0.14, w) * (1 - smooth(0.26, 0.5, w));
  return (Math.PI / 2) * Math.cbrt(1 - v) * mix(1, 0.27, smooth(0, 0.65, v)) + sway;
};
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
    // About one slow turn, so that both sides are plainly seen. It ends with
    // the speed of the spin.
    const last = spin * (land - flick),
      go = -Math.PI - from - TAU * Math.round((1.4 * TAU - Math.PI - from) / TAU);
    turn = Math.PI + (2 * go + last) * u - (last + go) * u * u;
    a = (Math.PI / 2) * smooth(0, 0.62, u);
    hop = 5.6 * u * (1 - u);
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

// How high each tone of either picture stands: a fine and a broad blur of it.
// They are kept as floats, for steps of eight bits show as ragged gold.
function relief(kit, pages) {
  const { T } = kit;
  const soft = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
  const half = kit.buffer(512, 288, soft),
    whole = kit.buffer(512, 288, soft);
  const blur = (read, way) => `
    void main(){
      vec4 sum=vec4(0.),all=vec4(0.);
      for(int i=-10;i<=10;i++){
        float x=float(i)*.01;
        vec2 at=st+${way}*x*.5/aspect;
        vec4 w=exp(-vec4(1900.,330.,1900.,330.)*x*x);
        sum+=w*${read};all+=w;
      }
      gl_FragColor=sum/all;
    }`;
  const over = kit.pass(
    `${albumGLSL}
    float high(vec3 c){return luma(c)+.3*(c.r-c.b);}
    vec4 both(vec2 at){return vec2(high(wasSoft(at,1.5)),high(willSoft(at,1.5))).xxyy;}
    ${blur('both(at)', 'vec2(1.,0.)')}`,
    pages,
  );
  const down = kit.pass(
    `uniform sampler2D half_;
    ${blur('textureLod(half_,clamp(at,0.,1.),0.)', 'vec2(0.,1.)')}`,
    { half_: { value: half.texture } },
  );
  return {
    map: { value: whole.texture },
    draw() {
      over(half);
      down(whole);
    },
  };
}

// Small change on the stone: x, z and how many lie there.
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
  // The room by its directions, always out of focus. It is black. Three slits in
  // a far wall let in the moon, and the iron and the wet stone see the same.
  vec3 room(vec3 d,float w){
    float el=d.y/length(d.xz+1e-4),az=atan(d.x*hand,-d.z);
    vec3 c=vec3(.004,.005,.01)+soft(vec2(.5+.3*sin(az),.6))*.05*ramp(-.3,.4,el);
    vec3 moon=vec3(.20,.29,.62);
    for(int i=0;i<3;i++){
      // Lancets: straight sides and a pointed head.
      vec2 p=vec2(az+.62-.17*float(i),el-.02);
      float top=(i==1?.34:.27),x=abs(p.x);
      float slit=max(x-.032*sqrt(clamp((top-p.y)/.1,0.,1.)),-p.y);
      c+=moon*(.75*(1.-smoothstep(-.012-w,.012+w,slit))*(.55+.45*ramp(0.,.4,p.y))+.07*exp(-9.*max(slit,0.)));
    }
    // Smoke, low over the stone, and the glow of something red behind us.
    c+=moon*.05*noise(vec2(az*3.+age*.1,el*9.-age*.16))*exp(-7.*abs(el-.05));
    c+=vec3(.42,.035,.02)*.6*smoothstep(.72,.97,dot(d,normalize(vec3(.75*hand,.3,.62))));
    // The one cold light overhead.
    float l=dot(d,key);
    c+=vec3(.72,.82,1.)*(1.25*smoothstep(.91,.965,l)+.16*max(l,0.)*max(l,0.));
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
      pages = album(kit),
      heights = relief(kit, pages.uniforms);
    const turns = Array.from({ length: shutter }, () => new T.Matrix3()),
      seats = Array.from({ length: shutter }, () => new T.Vector4());
    const own = {
      ...pages.uniforms,
      haze: air.map,
      relief: heights.map,
      gilt: { value: 1 }, // 0 when the picture is about to fill the frame
      gleam: { value: 0 }, // 1 while the coin flies, and the polish shows its other side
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
      // Black stone, cracked, worn and wet in its hollows. w is how wet.
      vec4 slab(vec2 s,float r,float px){
        float broad=fbm(s*.9+3.),fine=noise(s*21.)*ramp(.05,.01,px);
        vec2 bent=s+.5*vec2(noise(s*1.7),noise(s*1.7+9.));
        float vein=abs(noise(bent*.85+4.)-.5),hair=abs(noise(bent*2.3+17.)-.5);
        float crack=max(1.-smoothstep(.004,.014+px,vein),.6*(1.-smoothstep(.004,.02+px,hair))*step(.5,broad));
        vec3 c=mix(vec3(.021,.022,.028),vec3(.075,.074,.082),ramp(.25,.8,broad))*(.7+.5*fine);
        c=mix(c,vec3(.07,.032,.022),.6*ramp(.62,.8,fbm(s*2.1+40.)));
        return vec4(c*(1.-.85*crack),ramp(.62,.34,broad)*(1.-crack));
      }
      void main(){
        vec2 p=plane(st);
        vec3 d=normalize(view*vec3(p*${lens},-1.));
        vec3 c;
        float t=-eye.y/min(d.y,-1e-4);
        vec3 P=eye+d*t;
        float r=length(P.xz),px=t/(height*max(-d.y,.05))*1.2;
        const float edge=7.;
        float on=d.y<-1e-4?1.-smoothstep(-px,px,r-edge):0.;
        vec3 away=room(d,.012);
        c=away;
        if(on>0.){
          vec4 stone=slab(P.xz,r,px);
          vec3 wood=stone.rgb;
          // Somebody has cut two circles into it, with strokes between their lines.
          float ang=atan(P.z,P.x)/tau;
          for(int i=0;i<2;i++){
            float R=i==0?1.62:4.6,n=i==0?36.:96.,wear=ramp(.2,.45,noise(P.xz*2.3+7.));
            float groove=1.-smoothstep(.012,.02+px,abs(abs(r-R)-.12));
            float along_=(fract(ang*n)-.5)*tau*R/n,long_=hash21(vec2(floor(ang*n),float(i)))*.13-.04;
            groove=max(groove,(1.-smoothstep(.009,.016+px,abs(along_)))*step(abs(r-R),.03+long_));
            wood*=1.-.9*groove*wear;
            // The far lip of a cut catches the light.
            float lip_=1.-smoothstep(.006,.012+px,abs(abs(r-R)-.145));
            wood+=vec3(.05,.06,.085)*lip_*wear;
          }
          float lit=.16+1.15*exp(-.085*dot(P.xz-vec2(-.4*hand,-.3),P.xz-vec2(-.4*hand,-.3)));
          vec3 mood=soft(vec2(.5+.1*P.x,.5));
          vec3 lampc=vec3(.74,.84,1.),sum=lampc*lit*1.5;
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
          sum+=vec3(.03,.035,.06)+mood*.7;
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
          // The light sends a pale gleam from the coin that runs round the stone.
          vec3 g=reflect(-key,N);
          if(g.y<0.)c+=(wood+.03)*vec3(.8,.95,1.3)*disc(P,-g,C,N)*1.5*(1.-fuse);
          // As a globe it gathers a ring of light instead.
          float ring=length(P.xz-C.xz);
          c+=(wood+.03)*vec3(.7,.85,1.25)*fuse*(.55*exp(-pow((ring-1.12)*5.,2.))+.3*exp(-pow((ring-.42)*6.,2.)))*(.75+.6*pulse.w);
          // The knock of the coin runs outward through the wet.
          for(int i=0;i<2;i++){
            float s=i==0?jolt.x:jolt.y;
            c+=(wood+.03)*vec3(.6,.75,1.1)*gauss((ring-1.-3.6*s)*5.)*exp(-3.4*s)*.9;
          }
          float F=(.03+.75*pow(1.-max(-d.y,0.),5.))*mix(.35,1.6,stone.a);
          vec3 m=reflect(d,vec3(0.,1.,0.));
          c+=room(normalize(m+vec3(0.,.03*(noise(P.xz*3.)-.5)*(1.-stone.a),0.)),.035)*F*(1.-.75*ao);
          // The light does not reach the edge.
          c*=1.-ramp(3.4,edge,r);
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
      uniform float scale,open,click,fuse,gleam;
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
      uniform sampler2D relief;
      uniform float gilt;
      vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
      vec2 tone(vec2 uv,float side){vec4 h=textureLod(relief,uv,0.);return side>0.?h.zw:h.xy;}
      // What lies round the coin, with the table below.
      vec3 all_round(vec3 d,float w){
        vec3 low=vec3(.03,.034,.05)*(.55+.5*exp(-2.*abs(d.y)))+soft(vec2(.5+.4*d.x,.4))*.3;
        return mix(low,room(vec3(d.x,max(d.y,.0),d.z),w),ramp(-.08,.03,d.y));
      }
      vec3 metal(vec3 n,vec3 v){
        vec3 r=reflect(-v,n);
        float f=pow(1.-clamp(dot(n,v),0.,1.),5.),day=max(dot(n,key),0.);
        // Old iron, black in its pits, with rust in the hollows and bright where
        // thumbs have worn it. The small change has lain there longer.
        vec2 w=vec2(atan(mine.z,mine.x)*3.,length(mine.xz)*7.+mine.y*9.);
        float pit=noise(w*vec2(3.1,2.3)+5.)*.6+noise(w*7.3)*.4,rust=ramp(.5-.12*plain,.72-.12*plain,fbm(w*.8+salt+3.*plain));
        vec3 g=mix(vec3(.30,.31,.34),vec3(.8,.85,.95),f)*(.45+.8*ramp(.25,.65,pit));
        g=mix(g,vec3(.30,.105,.04),.75*rust*(1.-f));
        return g*(all_round(r,.07+.1*rust)*1.7*(1.-.6*rust)+.05+.75*day*day+luma(soft(.5+.4*r.xy))*.35);
      }
      // The small change is scratched with a star of six rays.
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
          if(inside)n=normalize(fz-(fx*(hx-h)+fy*(hy-h))*.5);
          c=metal(n,v)*(inside?.7+.12*h:1.);
        }else if(inside){
          vec2 pic=(side>0.?crop.zw:crop.xy)+f/scale;
          vec2 uv=frame(pic);
          float lod=log2(max(${albumSize}.*max(length(dFdx(uv)),length(dFdy(uv))),1e-4));
          vec2 to=fold(uv);
          // Bright things stand up from the ground, softly, and a wire of iron
          // runs where one tone meets another, as thick as that edge is strong.
          vec3 ink=side>0.?willAt(to,lod):wasAt(to,lod);
          vec2 o=.01*.5/aspect;
          vec2 x1=tone(to+vec2(o.x,0.),side),x0=tone(to-vec2(o.x,0.),side),y1=tone(to+vec2(0.,o.y),side),y0=tone(to-vec2(0.,o.y),side);
          vec2 g=vec2(x1.x-x0.x,y1.x-y0.x)/.02,wide=vec2(x1.y-x0.y,y1.y-y0.y)/.02,across=g-wide;
          vec2 mid=(x1+x0+y1+y0)*.25;
          float bank=(mid.x-mid.y)/max(length(across),.3);
          float thick=.007*ramp(1.4,4.,length(wide)+.16*length(g)),soften=px/scale;
          float wire=gilt*(1.-smoothstep(thick-soften,thick+soften,abs(bank)))*ramp(.0,.004,thick);
          n=normalize(fz-(fx*g.x+fy*g.y)*.11);
          float day=max(dot(n,key),0.);
          vec3 glaze=mix(ink,pow(ink,vec3(.8))*1.06,.6)*(.74+.42*day);
          vec3 rr=reflect(-v,normalize(mix(fz,n,.35)));
          float fr=.035+.6*pow(1.-max(dot(fz,v),0.),5.);
          glaze+=(1.-min(glaze,1.))*all_round(rr,.05)*fr*1.6;
          c=mix(ink,glaze,gilt);
          if(wire>.004){
            vec2 up=across/max(length(across),.001)*clamp(bank/thick,-1.,1.);
            c=mix(c,metal(normalize(fz+(fx*up.x+fy*up.y)*.8),v),wire);
          }
          // When it has fallen flat, one clean sweep of light crosses it.
          float sweep=gauss((f.x*.8-f.y*.6+1.3-2.4*click)*4.)*gilt;
          c+=(1.-min(c,1.))*vec3(.7,.82,1.)*sweep*(.1+.75*wire);
          // It lies a little deeper than the rim.
          c*=1.-.55*gilt*exp(-(${field}-r)*26.);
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
        // Falling flat, it rings, and the rim glows as struck iron does.
        c+=(1.-min(c,1.))*vec3(1.,.22,.05)*exp(-abs(r-.93)*24.)*exp(-click*4.)*.8;
        c/=1.+.22*luma(c)*(inside?gilt:1.);
        // The long exposure is bright where the coin stays longest.
        c*=1.+fuse*(1.-plain)*(inside?.22:1.);
        float k=share;
        if(upside>.5){
          vec3 d=normalize(at*vec3(1.,-1.,1.)-eye);
          k*=(.07+.8*pow(1.-max(-d.y,0.),4.))*exp(-.55*max(at.y,0.))*(1.-gleam)+.42*gleam;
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
      if (flick === null && ((beat && q > 0.235) || q > 0.262)) flick = clamp(q, 0.235, 0.265);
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
      let zoom = near * Math.exp(late ? log(1.6) * (1 - glide(0.79, 0.985)) : log(1.75) * glide(-0.02, 0.3));
      zoom *= 1 + (late ? 0 : 0.16 * glide(0.25, 0.39));
      zoom *= late ? 1 + 0.03 * (1 - glide(0.635, 0.78)) : 1;
      let high = Math.PI / 2 - 0.62 * glide(0.03, 0.26) - 0.52 * glide(0.24, 0.41) - 0.24 * glide(0.41, 0.52);
      if (late) high = 0.19 + 0.5 * glide(0.62, 0.75) + (Math.PI / 2 - 0.69) * glide(0.76, 0.96);
      let side = hand * (0.34 * glide(0.04, 0.33) - 0.62 * glide(0.4, 0.76) + 0.28 * glide(0.74, 0.91));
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
              mix(0.66 * now.y, 0.86, glide(0.4, 0.51)),
              glide(0.225, 0.31) * (1 - glide(0.66, 0.8)),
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
      own.gilt.value = smooth(0.3, 0.85, log(zoom));
      own.gleam.value = calm ? 0 : glide(land - 0.21, land - 0.16) * (1 - glide(land - 0.05, land));
      own.open.value = calm ? 1 : smooth(0.004, 0.036, q) * (1 - smooth(0.97, 1, q));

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
      heights.draw();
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
