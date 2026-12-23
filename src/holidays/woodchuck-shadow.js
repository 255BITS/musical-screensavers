import * as T from 'three';
import { surface } from '../craft.js';
import { mix, random, smooth } from '../random.js';
import { fieldsGLSL } from '../neural.js';
import { noiseGLSL } from '../shaders.js';
import { noCull, shader, uniform } from '../world.js';
import { beds } from './woodchuck-spring.js';

const { sin, cos, exp, abs } = Math;
// How many dance in the line.
export const dancers = 6;
// The low sun, as near as a lamp, so that a small animal throws a big shadow.
export const lamp = [-4.05, 0.95, 2.9];
// Where the greeting falls on the snow: its middle, its width and its height.
export const sign = [3.75, 2.75, 5.6, 3.5];

// The shadow is drawn where the light would draw it: every point of the snow
// looks back to the sun through the plane of the animal. What it meets there
// is this puppet, which has the measures of the animal and a mind of its own.
const puppet = /* glsl */ `
uniform vec4 shape,limbs,hat,mood,plant,line[${dancers}];
mat2 rot2(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
float oval(vec2 p,vec2 r){float k=length(p/r),m=length(p/(r*r));return k*(k-1.)/max(m,.0001);}
float stick(vec2 p,vec2 a,vec2 b,float r){
  vec2 v=p-a,d=b-a;
  return length(v-d*clamp(dot(v,d)/dot(d,d),0.,1.))-r;
}
float melt(float a,float b,float k){
  float h=max(k-abs(a-b),0.)/k;
  return min(a,b)-h*h*k*.25;
}
float arm(vec2 q,float s,float a,float claws){
  vec2 root=vec2(s*.46,.98);
  float b=a*.94+.12;
  vec2 elbow=root+.36*vec2(s*sin(a),-cos(a)),hand=elbow+.36*vec2(s*sin(b),-cos(b));
  float d=min(stick(q,root,elbow,.15),stick(q,elbow,hand,.12));
  for(int i=-1;i<=1;i++){
    float f=b+float(i)*(.42+.12*claws);
    vec2 v=vec2(s*sin(f),-cos(f));
    d=melt(d,stick(q,hand+.05*v,hand+(.15+.34*claws)*v,.055-.03*claws),.05);
  }
  return d;
}
// body: lean, rise, roll of the head, turn of the head
float figure(vec2 q,vec4 body,vec2 arms,vec4 topper,vec3 face,float legs,float kick){
  q.y-=body.y;
  q.x-=body.x*.34*q.y*q.y*.5;
  float d=oval(q-vec2(0.,.56),vec2(.66,.85));
  if(legs>.01){
    float a=max(0.,kick)*1.5,b=max(0.,-kick)*1.5;
    vec2 u=vec2(.26,-.02),v=vec2(-.26,-.02);
    d=min(d,stick(q,u,u+legs*.85*vec2(sin(a),-cos(a)),.12));
    d=min(d,stick(q,v,v+legs*.85*vec2(-sin(b),-cos(b)),.12));
    d=min(d,stick(q,u+legs*.85*vec2(sin(a),-cos(a)),u+legs*.85*vec2(sin(a),-cos(a))+vec2(.16,.03),.09));
    d=min(d,stick(q,v+legs*.85*vec2(-sin(b),-cos(b)),v+legs*.85*vec2(-sin(b),-cos(b))+vec2(-.16,.03),.09));
  }
  d=melt(d,min(arm(q,1.,arms.y,face.y),arm(q,-1.,arms.x,face.y)),.06);
  vec2 h=rot2(-body.z)*(q-vec2(0.,1.608));
  float head=oval(h,vec2(.75,.60));
  head=melt(head,oval(h-vec2(body.w*.60,-.15),vec2(.28,.22)),.12);
  head=min(head,length((abs(vec2(h.x-body.w*.06,h.y))-vec2(.50,.40)))-.17+step(h.y,0.)*9.);
  for(int i=0;i<3;i++){
    float k=float(i)-1.;
    head=min(head,stick(vec2(abs(h.x),h.y),vec2(.6,-.12-.05*k),vec2(1.02,-.07-.13*k),.010));
  }
  // It only has a face when it is up to something.
  if(face.x>.1){
    vec2 e=vec2(abs(h.x)-.27,h.y-.10);
    e=rot2(-.42)*e;
    float hole=oval(e,vec2(.15,.10*face.x));
    hole=max(hole,e.y-.045);
    float grin=max(abs(h.x)-.46,abs(h.y+.24-.42*h.x*h.x+.03*abs(fract(h.x*7.)-.5)*4.)-.10*face.x);
    head=max(head,-min(hole,grin));
  }
  d=melt(d,head,.05);
  vec2 c=rot2(-topper.z)*(h-vec2(.012,.485)-topper.xy);
  float brim=max(abs(c.x)-.59,abs(c.y-.083)-.04);
  float crown=max(abs(c.x)-.385-.09*(c.y-.09),abs(c.y-.35)-.27);
  return min(d,min(brim,crown));
}
// A daisy that comes out of the hat: how high, how open, how it sways, how many
// petals have gone.
float daisy(vec2 q){
  vec2 root=vec2(1.42,1.46);
  float up=plant.x,tall=1.36*up;
  float s=clamp((q.y-root.y)/max(tall,.01),0.,1.);
  float bend=.16*sin(2.6*s)*up+plant.z*s*s;
  float d=max(abs(q.x-root.x-bend)-.035-.02*(1.-s),max(root.y-.25-q.y,q.y-root.y-tall));
  for(int i=0;i<2;i++){
    float k=float(i),out_=sat(up*3.-1.1-k*.6);
    if(out_<=.01)continue;
    float at_=.30+.24*k,way=k<.5?1.:-1.;
    vec2 v=q-root-vec2(.16*sin(2.6*at_)*up+plant.z*at_*at_,at_*1.36);
    v=rot2(way*(-.65+.12*sin(clock*1.3+k)))*vec2(v.x*way*way,v.y);
    v.x*=way;
    d=min(d,oval(v-vec2(.33*out_,0.),vec2(.34*out_,.12*out_)+.001));
  }
  vec2 top=root+vec2(.16*sin(2.6)*up+plant.z,tall),v=q-top;
  float r=length(v),a=atan(v.y,v.x);
  float bud=length(v*vec2(1.25,.9))-.13*smoothstep(.1,.5,up);
  d=min(d,bud);
  if(plant.y>.01){
    float turn_=a+.12*sin(clock);
    float cell=floor(turn_/6.2832*11.+.5),off=turn_-cell*6.2832/11.;
    float kept=step(plant.w,fract((cell+11.)*.618)*.98+.01);
    vec2 p=r*vec2(cos(off),sin(off));
    float leaf=oval(p-vec2(.16+.24*plant.y,0.),vec2(.27,.088)*plant.y+.001);
    // Light between the petals and the eye keeps the flower readable.
    d=min(d,mix(9.,leaf,kept));
    d=max(d,-(abs(r-.165)-.012));
  }
  return d;
}
float puppetAt(vec2 q);
float shadowAt(vec2 q){
  float d=puppetAt(q);
  if(plant.x>.01)d=min(d,daisy(q));
  return d;
}
float puppetAt(vec2 q){
  // Fur, and nothing else, softens the edge.
  q+=.004*(vec2(noise(q*31.),noise(q*31.+7.))-.5);
  float many=mood.w;
  if(many<.01){
    vec2 p=(q-vec2(shape.x,0.))/(1.+shape.y);
    return figure(p,vec4(shape.z,shape.w,mood.xy),limbs.xy,hat,vec3(limbs.zw,0.),0.,0.)*(1.+shape.y);
  }
  // Every dancer has a place of its own, so only the nearest ones count.
  float d=9.,scale=mix(1.,.57,min(1.,many*.7)),pitch=.91,start=shape.x-.34*min(1.,many);
  float home=floor((q.x-start)/pitch+.5);
  for(int i=-1;i<=1;i++){
    int j=int(home)+i;
    if(j<0||j>=${dancers}||float(j)>many+1.)continue;
    vec4 own=line[j];
    float here=clamp(many+1.-float(j),0.,1.);
    vec2 p=(q-vec2(start+float(j)*pitch,.9*min(1.,many)+.08*abs(own.x)))/scale;
    float way=(j&1)==0?1.:-1.;
    float f=figure(p,vec4(.35*own.x,(1.-here)*-2.6,.22*own.x,.5*way*own.x),vec2(1.55+own.w),
      vec4(hat.xy+vec2(0.,own.y),hat.z+own.z,0.),vec3(0.),1.,own.x*1.1);
    d=min(d,f*scale);
  }
  return d;
}
`;

// A drift as high as a house stands behind the burrow like a screen.
export function* drift(w, foot, size) {
  const rng = random(w.seed ^ 0x5de1);
  const bumps = Array.from({ length: 64 }, () => rng() - 0.5);
  const wave = (x) => {
    const i = Math.floor(x),
      f = x - i,
      u = f * f * (3 - 2 * f);
    return mix(bumps[i & 63], bumps[(i + 1) & 63], u);
  };
  const crest = (x) =>
    0.75 +
    (3.8 +
      0.75 * exp(-(((x - 1.4) / 2.6) ** 2)) +
      0.25 * exp(-(((x - 5.2) / 1.3) ** 2)) -
      0.04 * abs(x - 1.4)) *
      (1 - smooth(6.5, 9.8, x)) +
    0.36 * wave(x * 0.42 + 20) +
    0.03 * wave(x * 1.7 + 40);
  const cols = 170,
    rows = 84,
    at = [],
    share = [],
    tri = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = i / cols - 0.5,
        x = 38 * u * (0.45 + 1.1 * abs(u));
      const h = crest(x),
        near = 0.1 * wave(x * 0.55 + j * 0.23) + 0.05 * wave(x * 1.1 - j * 0.31 + 9);
      let y, z;
      if (j < 30) {
        z = mix(15, -1.25, 1 - (1 - j / 30) ** 1.6);
        y = near * smooth(-1.2, 1, z);
      } else if (j < 66) {
        const a = (1.42 * (j - 30)) / 36;
        y = (h * (1 - cos(a))) / (1 - cos(1.42));
        z = -1.25 - 1.75 * sin(a);
      } else {
        const a = (j - 66) / (rows - 66);
        y = h + 0.1 * sin(Math.min(1, a * 3) * Math.PI) - (h + 0.6) * smooth(0.12, 1, a);
        z = -2.98 - 4.5 * a;
      }
      at.push(x, y, z);
      share.push(j < 30 ? 0 : y / h);
    }
  yield;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const k = j * (cols + 1) + i;
      tri.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1);
    }
  const g = surface(new Float32Array(at), tri);
  yield;
  g.computeVertexNormals();
  g.setAttribute('share', new T.Float32BufferAttribute(share, 1));
  const blank = new T.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  const pose = {
    shape: uniform(new T.Vector4()),
    limbs: uniform(new T.Vector4()),
    hat: uniform(new T.Vector4()),
    mood: uniform(new T.Vector4()),
    plant: uniform(new T.Vector4()),
    line: uniform(Array.from({ length: dancers }, () => new T.Vector4())),
    beds: uniform(Array.from({ length: beds }, () => new T.Vector4(0, 0, 1, 0))),
    guest: uniform(new T.Vector3(0, 0, -9)),
    // Until the first words are printed there is a clear sheet.
    ink: uniform(blank),
    sign: uniform(new T.Vector4(...sign)),
    word: uniform(new T.Vector2(-1, 0)),
  };
  const m = shader(
    { ...w.uniforms, ...pose, foot: uniform(new T.Vector3(foot[0], foot[1], size)) },
    /* glsl */ `
    attribute float share;
    varying vec3 pos,n;
    varying float high;
    void main(){pos=position;n=normal;high=share;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    /* glsl */ `
    ${noiseGLSL}
    ${fieldsGLSL}
    uniform int burrowRow;
    uniform vec3 foot,fogColor,guest;
    uniform vec4 strike,beds[${beds}],sign;
    uniform vec2 word;
    uniform sampler2D ink;
    uniform float clock;
    varying vec3 pos,n;
    varying float high;
    ${puppet}
    // The wind has laid the open ground in long low waves.
    float wave(vec2 s){return .11*noise(vec2(s.x*.55,s.y*1.5))+.032*noise(vec2(s.x*1.3-s.y,s.y*3.6+.4*s.x));}
    // Bare trees behind us lay their shadows over the snow.
    float twigs(vec2 p){
      p.x+=.02*sin(clock*.7+p.y);
      float d=stick(p,vec2(-4.95,-1.),vec2(-4.55,6.),.13);
      d=min(d,stick(p,vec2(-6.2,-1.),vec2(-6.5,6.),.12));
      d=min(d,stick(p,vec2(-4.8,1.7),vec2(-3.75,2.9),.04));
      d=min(d,stick(p,vec2(-4.15,2.45),vec2(-3.95,3.2),.022));
      d=min(d,stick(p,vec2(-4.75,2.6),vec2(-5.8,3.7),.04));
      return min(d,stick(p,vec2(-4.65,3.2),vec2(-3.4,4.3),.035));
    }
    // The greeting is a shadow too. It comes into focus from left to right, as
    // if the letters were carried up to the snow, and is carried off again.
    float lettering(vec2 p){
      p=(p-sign.xy)/sign.zw+.5;
      if(word.y<=0.||min(p.x,p.y)<=0.||max(p.x,p.y)>=1.)return 0.;
      float due=p.y>.687?.04+.29*abs(p.x-.5):p.y>.479?.14+.38*p.x:p.y>.163?.26+.57*p.x:.49+.45*p.x;
      float near=smoothstep(-.06,.2,word.x-due)*word.y;
      if(near<=0.)return 0.;
      float a=texture2D(ink,vec2(p.x,1.-p.y),5.*(1.-near)).a;
      return smoothstep(.04,.04+.5*mix(1.6,1.,near),a)*smoothstep(0.,.5,near);
    }
    // Ice crystals: one in a few cells turns a facet to the sun.
    float glitter(vec2 s){
      vec2 cell=floor(s),v=fract(s)-.5;
      float h=hash21(cell);
      if(h<.93)return 0.;
      v-=.6*(vec2(fract(h*317.),fract(h*911.))-.5);
      float turn=sin(clock*(.8+1.7*fract(h*53.))+400.*h);
      return exp(-dot(v,v)*60.)*smoothstep(.35,1.,turn);
    }
    void main(){
      vec3 N=normalize(n);
      float ground=smoothstep(-1.5,.4,pos.z),away=distance(pos,cameraPosition);
      vec2 s=vec2(pos.x,pos.z);
      vec4 a=fieldAt(neuralA,burrowRow,16,vec2(pos.x,pos.y-pos.z)*.5);
      if(ground>0.){
        float here=wave(s);
        vec2 slope=vec2(wave(s+vec2(.05,0.))-here,wave(s+vec2(0.,.05))-here)*20.;
        N=normalize(N-vec3(slope.x,0.,slope.y)*ground*2.2*(1.-smoothstep(9.,22.,away)));
      }
      const vec3 lamp=vec3(${lamp.map((x) => x.toFixed(3)).join(',')});
      vec3 l=normalize(mix(normalize(lamp-pos+vec3(0.,1.6,1.)),vec3(-.70,.60,.38),ground));
      float direct=max(0.,dot(N,l));
      vec3 cold=mix(vec3(.055,.07,.27),vec3(.13,.16,.44),sat(.5+.5*N.y));
      vec3 warm=mix(vec3(1.62,1.02,.44),vec3(1.12,.60,.60),smoothstep(-4.5,7.5,pos.x+.35*pos.y+.4*a.z));
      float shade=0.,rim=0.;
      float k=max(0.,-pos.z)/(lamp.z+max(0.,-pos.z));
      vec2 q=(pos.xy+k*(lamp.xy-pos.xy)-foot.xy)/foot.z;
      float grain=max(fwidth(q.x),fwidth(q.y));
      if(pos.z<-.01){
        if(abs(q.x)<6.&&q.y<7.){
          float d=shadowAt(q);
          float soft=max(1.1*grain,.006+.016*k);
          shade=1.-smoothstep(-soft,soft,d);
          rim=exp(-max(0.,d)*22.);
        }
        shade=max(shade,.94*lettering(pos.xy));
      }
      float tree=pos.z<-.8?.38*smoothstep(.12,-.10,twigs(pos.xy)):0.;
      if(pos.z>-.8){
        float along=pos.x*.94+pos.z*.62;
        float bars=min(abs(along+3.6+.05*pos.x),abs(along-7.2));
        tree=.34*smoothstep(.42,.08,bars+.06*a.x)*smoothstep(.2,1.8,pos.z);
        vec2 at=(pos.xz-guest.xy-vec2(.17,-.05))*mat2(.95,-.3,.3,.95);
        tree=max(tree,.62*smoothstep(.36,.05,length(at/vec2(1.25,.52)))*(1.-smoothstep(0.,1.1,guest.z)));
      }
      direct*=1.-tree*(1.-shade);
      vec3 sunny=cold*.72+warm*direct*(.74+.03*a.w);
      // Snow lets light through: it blushes along a shadow and where it is thin.
      sunny*=mix(vec3(1.),vec3(1.05,.93,.97),rim*(1.-shade));
      float thin=pow(sat(high),7.)*(1.-ground);
      sunny+=vec3(.34,.17,.17)*thin*(.75+.25*strike.x);
      vec3 dark=mix(vec3(.045,.085,.36),vec3(.085,.105,.42),sat(.13*pos.y+.04*pos.x))+.10*rim*vec3(.4,.3,.6)*(1.-shade);
      vec3 c=mix(sunny,dark,shade*.95);
      // Where the flowers stand the snow has gone.
      if(ground>.3)for(int i=0;i<${beds};i++){
        vec4 b=beds[i];
        vec2 v=(pos.xz-b.xy)*vec2(.72,1.);
        float r=length(v)/b.z;
        if(b.w<.02||r>1.6)continue;
        float edge=r+.34*(noise(pos.xz*3.1+7.*float(i))-.5)+.12*(noise(pos.xz*11.)-.5);
        float open=smoothstep(b.w+.04,b.w-.10,edge);
        vec3 moss=mix(vec3(.055,.10,.05),vec3(.20,.27,.07),noise(pos.xz*vec2(19.,9.)))*(.55+1.1*direct);
        c=mix(c*mix(vec3(1.),vec3(.80,.86,1.),smoothstep(b.w+.22,b.w,edge)),moss,open);
      }
      float hole=length((pos.xz-foot.xy*vec2(1.,0.))*vec2(1.,1.18))/foot.z+.05*a.x;
      if(pos.z>-1.3&&hole<.98)discard;
      c*=mix(.55,1.,smoothstep(.95,1.7,hole+step(pos.z,-1.3)*9.));
      // It sparkles on the ground and along the top, never on the screen.
      float calm_=max(ground,smoothstep(.80,.93,high));
      vec2 at=ground>.5?pos.xz*vec2(13.,17.):pos.xy*vec2(13.,15.);
      float spark=(glitter(at)+.7*glitter(at*1.7+5.))*(1.-smoothstep(5.,17.,away));
      c+=spark*calm_*(1.-shade)*(1.-tree)*vec3(1.5,1.15,.85)*(.8+1.1*strike.y);
      float far=smoothstep(12.,30.,away);
      gl_FragColor=vec4(mix(c,fogColor,far*.8),1.);
    }`,
    { side: T.DoubleSide },
  );
  w.scene.add(noCull(g, m));
  return { crest, pose, blank, set: (key, ...v) => pose[key].value.set(...v) };
}
