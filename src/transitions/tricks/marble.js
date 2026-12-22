// The old picture is the skin of a still pond. We lean down to it, and a glass
// marble with the next world in it drops in. A crown leaps up, as in the famous
// photographs of falling milk, and throws beads off its points. Where the marble
// went under the next world opens, and runs outward behind the wave. Then the
// pond answers with a jet, and the last drop on top of it is all that is left of
// the old world. It hangs for a moment, falls back, and is gone.
//
// The picture lies in x and z, in plane units, with its upper edge at -z.
import { clamp, mix, smooth, TAU } from '../../random.js';
import { haze, stage } from './studio.js';

const seconds = 7.4,
  far = 4.6; // from the camera to the pond
const size = 0.25; // of the marble
const hit = 0.295;
const points = 19, // of the crown
  spray = 24, // fine drops that fly before the crown stands
  crownLife = 1.62; // seconds that it stands
const spout = 1.12, // when the jet rises
  spoutLife = 1.75,
  leave = 1.72, // when its drop leaves it
  gone = 3.4; // and when that falls in
const pools = 6; // the great one, and those of the beads that fly farthest

const dice = (i, n) => {
  const v = Math.sin((i + 1) * (12.9 + n * 7.7)) * 4375.85;
  return v - Math.floor(v);
};
// The fingers of the crown: where they stand, how tall, when each lets its bead
// go. No two gaps and no two drops are alike.
const gaps = Array.from({ length: points }, (_, i) => 0.45 + 1.3 * dice(i, 1) ** 1.4);
const round = gaps.reduce((a, b) => a + b);
const tips = gaps.map((_, i) => ({
  a: (TAU * gaps.slice(0, i + 1).reduce((a, b) => a + b)) / round,
  tall: 0.62 + 0.6 * dice(i, 2) ** 1.8,
  off: 0.26 + 0.55 * dice(i, 3),
  size: 0.011 + 0.034 * dice(i, 4) ** 2,
  out: 0.16 + 0.24 * dice(i, 5) + (i % 4 === 1 ? 0.34 : 0),
  up: 0.35 + 0.5 * dice(i, 6),
}));
const mist = Array.from({ length: spray }, (_, i) => ({
  a: TAU * dice(i, 11),
  from: 0.03 + 0.34 * dice(i, 12),
  size: 0.004 + 0.012 * dice(i, 13) ** 2,
  out: 0.25 + 0.65 * dice(i, 14),
  up: 0.45 + 0.75 * dice(i, 15),
}));
const wide = (t) => 0.2 + 0.36 * (1 - Math.exp(-2.3 * Math.max(0, t)));
const tall = (t) => {
  const u = clamp(t / crownLife);
  return 0.4 * Math.sin(Math.PI * u ** 0.55) * (1 - 0.25 * u);
};
const flare = (t) => 0.16 + 0.34 * clamp(t / crownLife);
// The end of a finger. It shrinks back into the rim when its bead has gone.
const point = ({ a, tall: k, off }, t) => {
  const r = wide(t) * (1 + flare(t) * (0.7 + 0.5 * k));
  return [r * Math.cos(a), tall(t) * mix(k, 0.56, smooth(off, off + 0.5, t)), r * Math.sin(a)];
};
const pull = 1.55; // gravity, slowed down with the film
// Where a bead is, or null once it has fallen in. `at` is when that happens.
function bead(tip, t) {
  if (t < 0.05) return null;
  if (t < tip.off) return [...point(tip, t), tip.size * smooth(0.05, 0.3, t)];
  const [x, y, z] = point(tip, tip.off),
    s = t - tip.off;
  const high = y + tip.up * s - 0.5 * pull * s * s;
  if (high < 0) return null;
  const k = 1 + (tip.out * s) / Math.hypot(x, z);
  return [x * k, high, z * k, tip.size];
}
for (const tip of tips) {
  const y = point(tip, tip.off)[1];
  tip.at = tip.off + (tip.up + Math.sqrt(tip.up ** 2 + 2 * pull * y)) / pull;
  const [x, , z] = point(tip, tip.off),
    r = Math.hypot(x, z) + tip.out * (tip.at - tip.off);
  tip.to = [r * Math.cos(tip.a), r * Math.sin(tip.a)];
}
function fleck({ a, from, size, out, up }, t) {
  const s = t - from,
    y = 0.45 * tall(from) + up * s - 0.5 * pull * s * s;
  if (s < 0 || y < 0) return null;
  const r = wide(from) + out * s;
  return [r * Math.cos(a), y, r * Math.sin(a), size * smooth(0, 0.05, s)];
}
const farthest = [...tips].sort((a, b) => b.out - a.out).slice(0, pools - 1);

const pondGLSL = `
  uniform sampler2D haze;
  uniform vec3 eye,key;
  uniform mat3 view;
  uniform float lens,open,still;
  uniform vec4 pools[${pools}];        // place, radius, seconds
  uniform vec4 waves[6];         // place, seconds, strength
  uniform vec4 ball,last;        // place and radius of the marble and the last drop
  uniform vec4 crown;            // radius, height, lean, how much it shows
  uniform vec2 heart;            // where the marble goes in
  uniform float stir;            // how much the old picture stirs like water before that
  vec3 soft(vec2 uv){return textureLod(haze,clamp(uv,0.,1.),0.).rgb;}
  vec2 fold(vec2 uv){return 1.-abs(1.-mod(uv,2.));}
  float box(vec2 p,vec2 b,float w){vec2 d=abs(p)-b;return 1.-smoothstep(-w,w,max(d.x,d.y));}
  // What the water and the glass see above: a high window and a pale sky in the
  // colors of both worlds.
  vec3 sky(vec3 d){
    vec2 a=d.xz/(1.+max(d.y,0.));
    vec3 c=soft(.5+.42*a*vec2(1.,-1.))*(.5+.7*d.y)+vec3(.10,.125,.165);
    vec2 w=(a-key.xz/(1.+key.y))*rot(.35);
    float pane=box(w,vec2(.17,.22),.02)*smoothstep(.008,.02,abs(w.x))*smoothstep(.008,.02,abs(w.y-.02));
    return c+vec3(1.,.95,.86)*2.2*pane*step(0.,d.y)+vec3(.5,.6,.8)*.5*box(a-vec2(.62*hand,.1),vec2(.05,.4),.05);
  }
  // The pond at a place: which world is there, and how its skin leans.
  vec2 skin(vec2 p){
    vec2 s=vec2(0.);
    for(int i=0;i<6;i++){
      vec4 o=waves[i];
      if(o.w<=0.)continue;
      vec2 d=p-o.xy;float l=length(d),f=l-.62*o.z-.03;
      s+=d/max(l,.02)*o.w*exp(-1.3*o.z)*exp(-f*f*(60./(1.+4.*o.z)))*cos(f*36.);
    }
    // The wave that carries the new world outward, and the dent under a drop.
    vec2 d=p-pools[0].xy;float l=length(d),f=l-pools[0].z;
    s+=d/max(l,.02)*smoothstep(.05,.4,pools[0].w)*(.11*exp(-f*f*130.)*sin(f*20.+.6)+.03*exp(-f*f*22.)*sin(f*44.));
    return s*still;
  }
  // Long before anything falls, a breath of wind goes over the old picture.
  vec2 breeze(vec2 p){
    p+=.05*sin(p.yx*3.+age*.7);
    vec2 s=vec2(.83,.56)*cos(dot(p,vec2(7.4,5.))-age*2.6)+vec2(-.42,.9)*.8*cos(dot(p,vec2(-5.1,10.9))-age*3.1);
    s+=vec2(.97,-.26)*.55*cos(dot(p,vec2(18.3,-4.9))-age*4.2)+vec2(.2,.98)*.45*cos(dot(p,vec2(5.2,25.))+age*4.9);
    return s*stir*.021;
  }
  float shore(vec2 p){
    float s=9.;
    for(int i=0;i<${pools};i++){
      vec4 o=pools[i];
      if(o.z<=0.)continue;
      vec2 d=p-o.xy;float a=atan(d.y,d.x);
      float wob=exp(-1.3*o.w)*(.05*sin(a*3.+o.w*7.+float(i))+.03*sin(a*7.-o.w*5.));
      float f=length(d)-o.z*(1.+wob),h=clamp(.5+.5*(s-f)/.09,0.,1.);
      s=mix(s,f,h)-.09*h*(1.-h);
    }
    return s;
  }
  // The old picture bends with its waves. The new one hardly does: there they
  // are light on the water, and its subject keeps its shape.
  vec3 pond(vec2 p,vec2 lean,float s){
    vec2 a=fold(frame(p-lean*.62)),b=fold(frame(p-lean*.10));
    float px=2.5/height,k=1.-smoothstep(-px,px,s);
    return k<=0.?was(a):k>=1.?will(b):mix(was(a),will(b),k);
  }
  // Straight on through to the pond, or up to the sky.
  vec3 beyond(vec3 at,vec3 d){
    if(d.y>-.03)return sky(d);
    vec2 p=at.xz-d.xz*at.y/d.y;
    p.y=-p.y;
    return pond(p,vec2(0.),shore(p));
  }
  float edge_(vec3 v,vec3 n){return .03+.97*pow(1.-clamp(dot(v,n),0.,1.),5.);}
`;

export const marble = {
  name: 'marble',
  proxy: 'comet',
  seconds,
  // It wants a calm, light pond to fall into.
  suits: (a, b, heroes) => 0.52 - 0.12 * a[2] + 0.14 * a[3] + (heroes?.[1]?.[2] > 0.16 ? 0.08 : 0),
  make(kit) {
    const { T, renderer } = kit;
    const air = haze(kit),
      deep = stage(kit);
    const list = (n) => Array.from({ length: n }, () => new T.Vector4());
    const own = {
      haze: air.map,
      eye: { value: new T.Vector3() },
      key: { value: new T.Vector3() },
      view: { value: new T.Matrix3() },
      lens: { value: 1 },
      open: { value: 0 },
      still: { value: 0 },
      pools: { value: list(pools) },
      waves: { value: list(6) },
      ball: { value: new T.Vector4() },
      last: { value: new T.Vector4() },
      stir: { value: 0 },
      crown: { value: new T.Vector4() },
      heart: { value: new T.Vector2() },
      jet: { value: new T.Vector4() }, // height, width, how round its head is, seconds
      balls: { value: list(points + spray + 2) },
      ends: { value: list(points) }, // of the fingers, and how thick
      tips: { value: tips.map((t) => new T.Vector2(t.a, t.tall)) },
    };
    const water = kit.pass(
      `${pondGLSL}
      // The shade of a glass ball, and the light that it gathers in the middle of it.
      vec3 gather(vec3 c,vec2 p,vec4 o){
        if(o.w<=0.)return c;
        vec2 at=vec2(o.x,-o.z)-vec2(key.x,-key.z)/key.y*o.y,d=(p-at)/o.w;
        float h=max(o.y,0.)/o.w,w=.12+.16*h,r=length(d);
        vec2 run=normalize(vec2(key.x,-key.z));
        d+=run*.12;
        float shade=(1.-smoothstep(1.-w,1.+w,r))*.62/(1.+.09*h*h);
        c*=1.-shade;
        // Rays meet in a cusp behind a ball: two bright arcs and a hot spot.
        float a=atan(d.y,d.x)-atan(-run.y,-run.x),l=length(d);
        float cusp=exp(-pow((l-.42-.26*cos(a))*(9./(1.+.35*h)),2.))*(.6+.4*cos(a));
        vec3 split=vec3(exp(-l*l*7.),exp(-l*l*8.5),exp(-l*l*10.));
        vec3 tint=mix(vec3(1.,.95,.85),will(vec2(.5))+.4,.35);
        return c+(.25+c)*tint*(split*1.5+cusp*.9)/(1.+.10*h*h)*smoothstep(7.,2.,h);
      }
      void main(){
        vec2 q2=plane(st);
        vec3 d=normalize(view*vec3(q2*lens,-1.));
        vec3 P=eye-d*eye.y/d.y;
        vec2 p=vec2(P.x,-P.z);
        float s=shore(p);
        vec2 wind=breeze(p)*smoothstep(0.,.2,s),lean=skin(p)+wind;
        vec3 c=pond(p,lean,s);
        vec3 n=normalize(vec3(-lean.x*1.6,1.,lean.y*1.6));
        // A window in the ripples would hide the picture. They only glint.
        vec3 calm_=normalize(vec3(-(lean.x-.7*wind.x)*1.6,1.,(lean.y-.7*wind.y)*1.6));
        // Rings focus the light on the floor of the pond.
        float lit=(dot(n,key)-key.y)*mix(.5,1.,smoothstep(-.03,.03,s));
        c*=1.+clamp(lit*1.9,-.5,.9);
        vec3 r=reflect(d,calm_),level=reflect(d,vec3(0.,1.,0.));
        float F=edge_(-d,n);
        c+=max(sky(r)-sky(level)*.75,0.)*(F*1.6+.02)*still*(1.-c*.4);
        c+=vec3(1.,.96,.88)*pow(max(dot(r,key),0.),140.)*still*.8;
        // The lip between the worlds stands up a little and shines.
        float lip=exp(-abs(s)*70.)*still*step(.001,pools[0].z);
        c+=(1.-min(c,1.))*lip*.35;
        c*=1.-.3*still*exp(-max(s,0.)*16.)*step(0.,s)*step(.001,pools[0].z);
        // The foot of the crown and of the jet.
        float l=length(p-heart);
        c*=1.-.45*crown.w*exp(-pow((l-crown.x-.03)*11.,2.));
        c=gather(gather(c,p,ball),p,last);
        c+=(hash21(gl_FragCoord.xy)-.5)/255.*still;
        gl_FragColor=vec4(land(mix(q<.5?was(st):will(st),c,open)),1.);
      }`,
      own,
    );
    const to = `varying vec3 at,out_;varying vec4 body;varying vec2 leaf;
      ${pondGLSL}
      void show(){
        vec3 p=(at-eye)*view;
        gl_Position=vec4(p.xy/aspect/lens,(-p.z*20.1-4.)/19.9,-p.z);
      }`;
    const seen = `varying vec3 at,out_;varying vec4 body;varying vec2 leaf;
      ${pondGLSL}`;
    const glare = `
      vec3 shine(vec3 v,vec3 n){return vec3(1.,.97,.9)*pow(max(dot(reflect(-v,n),key),0.),260.)*2.5;}`;
    // Balls of glass and water: the marble, the beads and the last drop. Light
    // is bent on its way in and on its way out.
    const round_ = new T.InstancedBufferGeometry();
    const shape = new T.SphereGeometry(1, 60, 40);
    for (const key of ['position', 'normal']) round_.setAttribute(key, shape.getAttribute(key));
    round_.setIndex(shape.getIndex());
    round_.instanceCount = points + spray + 2;
    const balls = kit.mesh(
      round_,
      `uniform vec4 balls[${points + spray + 2}];${to}
      void main(){
        body=balls[gl_InstanceID];leaf=vec2(gl_InstanceID==0?1.:gl_InstanceID==1?2.:0.,0.);
        at=body.xyz+position*body.w;out_=position;
        show();
      }`,
      `${seen}${glare}
      vec3 through(vec3 n,vec3 d,float eta){
        vec3 a=refract(d,n,1./eta),o=body.xyz+body.w*n;
        float k=-2.*dot(a,n);
        vec3 e=o+a*k*body.w,m=normalize(e-body.xyz);
        vec3 b=refract(a,-m,eta);
        return beyond(e,dot(b,b)<.01?reflect(a,-m):b);
      }
      void main(){
        if(body.w<=0.||at.y<0.)discard;
        vec3 d=normalize(at-eye),v=-d,n=normalize(out_);
        float kind=floor(leaf.x+.5);
        vec2 s=vec2(dot(n,view[0]),dot(n,view[1]));
        float r=length(s);
        vec3 c;
        if(kind<.5)c=through(n,d,1.33);
        else{
          // It holds a whole world, which bends away toward the edge. Round that
          // is clear glass, and the pond behind stands on its head in it.
          vec3 clear=vec3(through(n,d,1.47).r,through(n,d,1.50).g,through(n,d,1.54).b);
          float w=r*r;
          vec2 k=s*(.60+.42*w*w)*aspect;
          vec2 split=s*.022*w;
          vec3 in_=kind>1.5?vec3(was(fold(frame(k+split))).r,was(fold(frame(k))).g,was(fold(frame(k-split))).b)
            :vec3(will(fold(frame(k+split))).r,will(fold(frame(k))).g,will(fold(frame(k-split))).b);
          in_*=1.08-.35*smoothstep(.55,.9,r);
          // The side away from the lamp glows with the light that came through.
          in_+=in_*.7*pow(max(dot(n,-key),0.),1.5)+.05*pow(max(dot(n,-key),0.),2.);
          c=mix(in_,clear,smoothstep(.80,.90,r));
        }
        vec3 m=reflect(d,n);
        c=mix(c,sky(m),edge_(v,n)*.85);
        c+=(1.-min(c,1.))*sky(m)*.05+shine(v,n);
        c*=1.-.35*smoothstep(.93,1.,r)*(1.-max(dot(n,key),0.));
        c/=1.+.12*luma(c);
        gl_FragColor=vec4(land(c),1.);
      }`,
      own,
      { depth: true },
    );
    // The crown and the jet are thin water. The far side is drawn first.
    const ringOf = (around, up) => {
      const g = new T.BufferGeometry(),
        position = [],
        index = [];
      for (let j = 0; j <= up; j++) for (let i = 0; i <= around; i++) position.push(i / around, j / up, 0);
      const cells = Array.from({ length: around }, (_, i) => i).sort(
        (a, b) => Math.sin((TAU * (a + 0.5)) / around) - Math.sin((TAU * (b + 0.5)) / around),
      );
      for (const i of cells)
        for (let j = 0; j < up; j++) {
          const k = j * (around + 1) + i;
          index.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
        }
      g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
      g.setIndex(index);
      return g;
    };
    // Water is seen by its edges and by what shines in it. A thin sheet lets the
    // pond through as it is, and only thick water bends it.
    const film = `${seen}${glare}
      void main(){
        if(at.y<-.004)discard;
        vec3 d=normalize(at-eye),v=-d,n=normalize(out_);
        if(dot(n,v)<0.)n=-n;
        float thick=leaf.x,f=edge_(v,n),along=1.-max(dot(n,v),0.);
        vec3 b=refract(d,n,1./1.33);
        vec3 c=beyond(at,normalize(mix(d,b,.25+.65*thick)));
        vec2 p=vec2(at.x,-at.z);
        c=mix(c,will(fold(frame(p-vec2(n.x,-n.z)*.34))),.55*leaf.y);
        c=c*(1.-.10*thick)+vec3(.022,.030,.036)*(1.+2.*thick);
        vec3 m=reflect(d,n),side=normalize(vec3(.75*hand,.35,.5));
        vec3 gleam=sky(m)*(.05+.95*f)+shine(v,n)*(.5+.5*thick);
        // Two lamps in long boxes draw clean lines of light down the folds.
        gleam+=vec3(.9,.96,1.)*(.55*smoothstep(.90,.97,dot(m,side))+.4*smoothstep(.955,.985,dot(m,normalize(vec3(-.6*hand,.25,.75)))));
        gleam+=vec3(.75,.88,1.)*(.16+.5*thick)*along*along*along;
        gleam*=1.-min(c,1.)*.55;
        float body_=clamp(.10+.85*thick+.5*along*along,0.,1.),all=clamp(body_+luma(gleam),0.,1.);
        gl_FragColor=vec4(land((c*body_+gleam)/max(all,.01)),all*body.x);
      }`;
    const clearly = { depth: true, transparent: true };
    // The rim is uneven: it is drawn up a little under every finger, and a round
    // bead of water runs along it, thicker there.
    const crownGLSL = `
      uniform vec2 tips[${points}];
      uniform vec4 ends[${points}];
      vec2 pulled(float a){
        float up=0.,rib=0.;
        for(int i=0;i<${points};i++){
          float d=abs(mod(a-tips[i].x+pi,tau)-pi);
          up=max(up,tips[i].y*exp(-d*d*70.));rib+=exp(-d*d*420.);
        }
        return vec2(up,min(rib,1.));
      }
      vec3 around(float a,float r,float y){return vec3(r*cos(a)+heart.x,y,r*sin(a)-heart.y);}
      float reach(float a,float up){return .34+.07*sin(a*2.+salt)+.045*sin(a*5.-salt*1.7)+.03*sin(a*9.+age*.8)+.24*up;}
      float radius(float a,float v,float rib){
        return crown.x*(1.+crown.z*v*v*(.8+.2*sin(a*2.-salt))+(.03*sin(a*3.+salt+age*.5)+.016*sin(a*8.-age)+.014*rib)*v)+.05*(1.-v)*(1.-v)*(1.-v);
      }`;
    const part = (up, from, to_, options) =>
      kit.mesh(
        ringOf(480, up),
        `${to}${crownGLSL}
        const float neck=.7;
        vec3 stand(float a,float v){
          vec2 k=pulled(a);
          float high=crown.y*reach(a,k.x),roll=(.0065+.006*k.y+.003*sin(a*13.+salt))*smoothstep(0.,.12,crown.y);
          if(v<=neck){float u=v/neck;return around(a,radius(a,u,k.y),(high-roll)*u-.006);}
          float t=(v-neck)/(1.-neck)*tau-.5*pi;
          return around(a,radius(a,1.,k.y)+roll*cos(t),high-.006+roll*sin(t));
        }
        void main(){
          float a=position.x*tau,v=mix(${from.toFixed(2)},${to_.toFixed(2)},position.y),u=v/neck,risen=smoothstep(.1,.32,crown.y);
          at=stand(a,v);
          float e=${to_ > 0.7 ? '.004' : '-.004'};
          vec3 x=stand(a+.006,v)-at,y=(stand(a,v+e)-at)*sign(e);
          out_=normalize(cross(y,x)+1e-7);
          // Thick at the rim and at the foot, and hardly there in between.
          leaf=vec2(${to_ > 0.7 ? '1.' : '.75*smoothstep(.16,0.,u)*risen+.22*smoothstep(.75,1.,u)'},0.);
          body=vec4(crown.w*smoothstep(0.,mix(.6,.07,risen),u));
          show();
        }`,
        film,
        own,
        options,
      );
    const wall = part(28, 0, 0.7, { ...clearly, depthWrite: false }),
      rim = part(14, 0.7, 1, clearly);
    const rod = new T.InstancedBufferGeometry(),
      tube = ringOf(20, 26);
    rod.setAttribute('position', tube.getAttribute('position'));
    rod.setIndex(tube.getIndex());
    rod.instanceCount = points;
    const fingers = kit.mesh(
      rod,
      `${to}${crownGLSL}
      void main(){
        vec2 tip=tips[gl_InstanceID];vec4 end=ends[gl_InstanceID];
        float a=tip.x,v=position.y,turn_=position.x*tau;
        vec2 k=pulled(a);
        vec3 root=around(a,radius(a,1.,k.y),crown.y*reach(a,k.x)-.012);
        vec3 up=normalize(vec3(cos(a)*crown.z*1.1,1.,sin(a)*crown.z*1.1));
        float far_=length(end.xyz-root);
        vec3 mid=root+up*far_*.55;
        vec3 axis=mix(mix(root,mid,v),mix(mid,end.xyz,v),v),way=normalize(mix(mid-root,end.xyz-mid,v)+1e-5);
        vec3 x=normalize(cross(way,vec3(sin(a),0.,-cos(a)))),z=cross(way,x);
        // It flows out of the rim, narrows, and ends in a round head.
        float r=.0085+.013*exp(-v*far_*26.)-.003*v,slope=-.013*26.*far_*exp(-v*far_*26.)-.003;
        float head=smoothstep(.72,1.,v);
        r=mix(r,max(end.w,.006),head*.55);
        float cap=sqrt(max(0.,1.-pow(max(0.,(v-.93)/.07),2.)));
        r*=cap*smoothstep(.0,.12,crown.y);
        vec3 side=x*cos(turn_)+z*sin(turn_);
        at=axis+side*r;
        out_=normalize(side*max(cap,.05)-way*slope/max(far_,.02)*.6+way*(1.-cap));
        leaf=vec2(1.,0.);body=vec4(crown.w);
        show();
      }`,
      film,
      own,
      clearly,
    );
    const column = kit.mesh(
      ringOf(64, 60),
      `uniform vec4 jet;${to}
      vec3 stand(float a,float v){
        float y=jet.x*v;
        // A wide foot, a slender neck that is about to break into drops, a round head.
        float r=jet.y*(.32+1.9*exp(-v*7.)+.10*sin(v*17.-jet.w*6.)*v);
        r*=sqrt(max(0.,1.-pow(v,9.)));
        return vec3(r*cos(a)+heart.x,y-.004,r*sin(a)-heart.y);
      }
      void main(){
        float a=position.x*tau,v=position.y;
        at=stand(a,v);
        vec3 x=stand(a+.02,min(v,.995))-stand(a,min(v,.995)),y=stand(a,min(v,.98)+.01)-stand(a,min(v,.98));
        out_=normalize(cross(y,x)+1e-7);
        leaf=vec2(1.,.8);body=vec4(smoothstep(0.,.10,v));
        show();
      }`,
      film,
      own,
      clearly,
    );
    let goal = [0, 0];
    return ({ next, pass, target, first }) => {
      const { heroes, q, hand } = pass;
      const { x: ax, y: ay } = kit.u.aspect.value;
      const room = Math.min(1, ax);
      if (first) {
        // It goes in below the new subject, or near the middle.
        const x = heroes?.[1]?.[2] > 0.16 ? heroes[1][0] : -0.2 * hand;
        goal = [clamp(x, -0.42 * (ax - 0.7 * room), 0.42 * (ax - 0.7 * room)), 0.02];
      }
      const t = (q - hit) * seconds; // in the time of the film, whatever its length
      const glide = (a, b) => {
        const k = clamp((q - a) / (b - a));
        return k * k * k * (k * (6 * k - 15) + 10);
      };
      const down = glide(0.01, 0.24) * (1 - glide(0.7, 0.94));
      const high = Math.PI / 2 - 0.7 * down,
        near = 1 - 0.4 * down;
      const [ch, sh] = [Math.cos(high), Math.sin(high)];
      const aim = [goal[0] * 0.8 * down, 0.1 * down, (0.045 - goal[1]) * down];
      own.eye.value.set(aim[0], aim[1] + far * sh, aim[2] + far * ch);
      own.view.value.set(1, 0, 0, 0, ch, sh, 0, -sh, ch);
      own.lens.value = near / far;
      own.key.value.set(-0.5 * hand, 0.78, -0.36).normalize();
      own.still.value = smooth(0.0, 0.1, q) * (1 - smooth(0.9, 0.99, q));
      own.open.value = smooth(0, 0.03, q) * (1 - smooth(0.95, 0.995, q));
      own.stir.value = smooth(0.015, 0.16, q) * (1 - smooth(0.4, 0.6, q));
      own.heart.value.set(...goal);

      // The marble comes down out of a corner on one curve, and goes under.
      const ball = own.ball.value;
      const before = -t;
      if (before > 0 && before < 1.6)
        ball.set(
          goal[0] - 0.62 * hand * before,
          size * 0.6 + 1.25 * before + 1.1 * before * before,
          -goal[1] + 0.12 * before,
          size,
        );
      else if (t >= 0 && t < 0.3) ball.set(goal[0], size * 0.6 - 1.75 * t, -goal[1], size);
      else ball.set(0, 0, 0, 0);

      own.crown.value.set(
        wide(t),
        t > 0 ? tall(t) : 0,
        flare(t),
        t > 0 ? smooth(0, 0.08, t) * (1 - smooth(crownLife * 0.86, crownLife, t)) : 0,
      );
      // The jet rises, and lets go of its drop at the top.
      const u = clamp((t - spout) / spoutLife);
      const lift = 0.52 * Math.sin(Math.PI * u ** 0.8);
      own.jet.value.set(lift, 0.135 * smooth(0, 0.15, u) * (1 - 0.35 * smooth(0.5, 1, u)), 0, t);
      const drop = own.last.value;
      const bulb = 0.135;
      if (t > spout + 0.12 && t < leave)
        drop.set(goal[0], lift - 0.02, -goal[1], bulb * smooth(spout + 0.12, leave - 0.1, t));
      else if (t >= leave && t < gone) {
        const s = (t - leave) / (gone - leave);
        const from = 0.52 * Math.sin(Math.PI * ((leave - spout) / spoutLife) ** 0.8) - 0.02;
        const top = 0.17; // how much higher it flies
        const y = from + 4 * top * s * (1 - s) - (from + bulb) * s * s;
        const swell = 0.05 * Math.sin(s * 26) * Math.exp(-3 * s);
        drop.set(goal[0], y, -goal[1], bulb * (1 + swell));
      } else drop.set(0, 0, 0, 0);

      const {
        balls: { value: all },
        pools: { value: pool },
        waves: { value: wave },
      } = own;
      all[0].copy(ball);
      all[1].copy(drop);
      tips.forEach((tip, i) => {
        const at = bead(tip, t);
        if (at) all[i + 2].set(goal[0] + at[0], at[1], at[2] - goal[1], at[3]);
        else all[i + 2].set(0, 0, 0, 0);
        const [x, y, z] = point(tip, t);
        own.ends.value[i].set(goal[0] + x, y, z - goal[1], t < tip.off ? 0 : 0.7 * tip.size);
      });
      mist.forEach((one, i) => {
        const at = fleck(one, t);
        if (at) all[i + points + 2].set(goal[0] + at[0], at[1], at[2] - goal[1], at[3]);
        else all[i + points + 2].set(0, 0, 0, 0);
      });
      // The new world waits inside the crown, and then runs out behind the wave.
      const flood = 2.75 * Math.max(ax / 1.78, 1) * clamp((t - 0.95) / 2.35) ** 1.75;
      pool[0].set(...goal, t > 0 ? (wide(t) + 0.02) * smooth(0, 0.16, t) + flood : 0, Math.max(0, t));
      farthest.forEach((tip, i) => {
        const s = t - tip.at;
        pool[i + 1].set(
          goal[0] + tip.to[0],
          goal[1] - tip.to[1],
          s > 0 ? tip.size * 1.2 + 0.11 * (1 - Math.exp(-2.6 * s)) + 0.12 * s * s : 0,
          Math.max(0, s),
        );
        wave[i].set(goal[0] + tip.to[0], goal[1] - tip.to[1], Math.max(0, s), s > 0 ? 0.05 : 0);
      });
      const late = t - gone;
      wave[5].set(...goal, late > 0 ? late : Math.max(0, t), late > 0 ? 0.13 : t > 0 ? 0.1 : 0);

      const solid = deep.open(next);
      air.draw();
      renderer.autoClear = true;
      water(solid);
      renderer.autoClear = false;
      if (lift > 0.004 && t > spout && u < 1) column(solid);
      balls(solid);
      if (own.crown.value.w > 0) {
        rim(solid);
        fingers(solid);
        wall(solid);
      }
      deep.show(target);
    };
  },
};
