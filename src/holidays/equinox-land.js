import * as T from 'three';
import { wood } from '../craft.js';
import { TAU } from '../random.js';
import { backdrop, scatter } from '../radio/stage.js';
import { noCull, shader, uniform } from '../world.js';
import { instances, particleInputs } from './atmosphere.js';
import { yearGLSL } from './equinox-year.js';
import { height } from './meadow.js';

const { sin, cos } = Math;

// The timber, the mill and the tree stand in the weather of their quarter of
// the picture. In winter snow lies on whatever faces up.
export function weathered(w) {
  const { vertexShader, fragmentShader } = w.material;
  return shader(
    w.uniforms,
    vertexShader
      .replace('void main(){', 'varying vec3 seen;\nvoid main(){')
      .replace(/\}\s*$/, '  seen=gl_Position.xyw;\n}'),
    fragmentShader
      .replace(
        'void main(){',
        `uniform mat4 projectionMatrix;\n${yearGLSL}\nvarying vec3 seen;\nvoid main(){`,
      )
      .replace(
        'gl_FragColor=vec4(mix(outColor,fogColor,mist(distanceToEye)),1.);',
        /* glsl */ `
        Season s=seasonAt(seen.xy/seen.z);
        float k=smoothstep(.0,.07,s.age);
        float white=mix(float(s.was==0),float(s.now==0),k)*smoothstep(.25,.6,n.y+.25*noise(pos.xz*9.));
        outColor=mix(outColor,vec3(.80,.86,1.05)*(.35+.65*n.y),white*step(float(kind),6.));
        vec3 day=light4(s,k);
        outColor*=mix(day,vec3(1.),step(6.5,float(kind))*.8);
        gl_FragColor=vec4(mix(outColor,haze4(s,k),.5*smoothstep(18.,46.,distanceToEye)),1.);`,
      ),
  );
}

export function skies(w) {
  w.uniforms.letters = uniform(new T.Vector4(0, 0, 1, 1));
  w.uniforms.wording = uniform(0);
  return backdrop(
    w,
    /* glsl */ `
    uniform mat4 projectionMatrix;
    uniform vec4 letters;
    uniform int veilRow;
    uniform float wording;
    ${yearGLSL}
    const vec3 edge_[4]=vec3[4](vec3(.36,.32,.50),vec3(.60,.84,.90),vec3(1.10,.64,.24),vec3(1.05,.32,.10));
    const vec3 middle[4]=vec3[4](vec3(.075,.105,.29),vec3(.045,.27,.68),vec3(.20,.29,.47),vec3(.36,.085,.20));
    const vec3 upper[4]=vec3[4](vec3(.010,.020,.090),vec3(.010,.060,.33),vec3(.018,.050,.19),vec3(.050,.018,.12));
    const vec3 vapor[4]=vec3[4](vec3(.15,.17,.34),vec3(.98,.98,1.),vec3(1.15,.55,.32),vec3(.75,.20,.20));
    const vec3 orbTint[4]=vec3[4](vec3(.95,1.05,1.25),vec3(1.5,1.35,1.),vec3(1.7,1.05,.45),vec3(1.6,.55,.20));
    const float orbSize[4]=float[4](.036,.042,.068,.092);
    const vec3 ridge[4]=vec3[4](vec3(.30,.36,.60),vec3(.22,.46,.46),vec3(.56,.33,.22),vec3(.36,.13,.17));
    const vec3 woods[4]=vec3[4](vec3(.44,.50,.76),vec3(.10,.30,.10),vec3(.30,.22,.05),vec3(.40,.11,.035));
    vec3 look(int k,vec3 d,float up,float cloud,float far,float star,float hills,float trees,float lump,float clear_){
      // All of the day sky is a deeper blue while there is a greeting.
      float high=up+(k==0?0.:.17)*wording*smoothstep(.05,.17,up);
      vec3 c=mix(edge_[k],middle[k],smoothstep(.02,.24,high));
      c=mix(c,upper[k],smoothstep(.16,.55,high));
      if(k==0)c+=star*smoothstep(.10,.34,up);
      if(k==3)c+=.5*star*smoothstep(.26,.44,up);
      c+=orbTint[k]*(.22*exp(-far*7.)+.18*exp(-max(0.,far-orbSize[k])*26.));
      c=mix(c,orbTint[k],smoothstep(orbSize[k]+.002,orbSize[k]-.002,far));
      float body=smoothstep(k==1?.50:.56,k==1?.72:.86,cloud);
      c=mix(c,vapor[k]*(.62+.5*smoothstep(.5,.85,cloud)),body*(k==1?.85:.55)*clear_*smoothstep(.04,.12,up)*smoothstep(.42,.17,up));
      c=mix(c,mix(ridge[k],edge_[k],.42),smoothstep(.0015,-.0015,up-hills));
      c=mix(c,mix(woods[k]*(.55+.75*lump),edge_[k],.24),smoothstep(.0013,-.0013,up-trees));
      return c;
    }
    vec3 sky(vec3 d,vec2 at){
      float up=max(0.,d.y),x=d.x/max(.2,-d.z);
      vec2 q=vec2(x*2.1+.012*clock+.05*sin(clock*.04),up*8.);
      vec4 veil=fieldAt(neuralA,veilRow,8,q*vec2(3.5,1.6));
      float cloud=fbm(q+vec2(4.,1.)+.28*veil.xy)*.75+.35*fbm(q*2.7+3.+.24*veil.zw)+.07*veil.z;
      vec3 o=normalize(vec3(-.075,.150,-1.));
      float far=acos(clamp(dot(d,o),-1.,1.));
      vec2 g=vec2(x,up)*62.,cell=floor(g);
      float h=hash21(cell);
      vec2 f=fract(g)-.5-.5*(vec2(fract(h*12.4),fract(h*43.2))-.5);
      float star=1.5*smoothstep(.93,1.,h)*exp(-dot(f,f)*230.)*(.7+.3*sin(clock*1.4+40.*h));
      float hills=.075+.055*noise(vec2(x*1.7+3.,1.))+.012*noise(vec2(x*7.,2.));
      // A soft line of far woods.
      float trees=.049+.022*noise(vec2(x*2.6+8.,5.))+.011*abs(sin(x*31.+2.*sin(x*9.)))+.007*abs(sin(x*67.+3.*sin(x*13.)));
      float lump=clamp(1.-14.*(trees-up)+.25*sin(x*31.+1.),0.,1.);
      // No clouds behind the greeting.
      vec2 card=(at/vec2(hub.z,1.)*.5+.5-letters.xy)/max(vec2(.001),letters.zw*.5);
      float clear_=1.-wording*smoothstep(2.4,.7,length(card));
      Season s=seasonAt(at/vec2(hub.z,1.));
      vec3 c=look(s.now,d,up,cloud,far,star,hills,trees,lump,clear_);
      float k=smoothstep(.0,.05,s.age);
      if(k<1.)c=mix(look(s.was,d,up,cloud,far,star,hills,trees,lump,clear_),c,k);
      return c+orbTint[s.now]*(.20*exp(-7.*s.age)+.35*exp(-44.*s.age));
    }`,
  );
}

// One tree tells the time of year: bare, in blossom, in leaf, on fire.
export function* tree(w, b, rng, x, z) {
  const y = height(x, z),
    bark = wood(0x3a2430),
    tips = [];
  const grow = (from, dir, long, thick, level) => {
    const v = w.models.nets.meadow.sample(rng, 0.24);
    const to = from.map((p, i) => p + dir[i] * long);
    b.rod(bark, from, to, thick, level > 2 ? 6 : 10, 0.66);
    if (level > 2) tips.push(to);
    if (level === 5) return;
    const n = level === 0 ? 4 : level < 3 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const a = (TAU * (i + 0.3 * v[i])) / n + level * 1.3,
        lean = 0.62 + 0.16 * v[4 + (i % 3)];
      const next = [dir[0] + lean * cos(a), dir[1] * 0.8 + 0.1 - 0.05 * level, dir[2] + lean * sin(a)];
      const size = Math.hypot(...next);
      grow(
        to,
        next.map((p) => p / size),
        long * (0.76 + 0.09 * v[7]),
        thick * 0.62,
        level + 1,
      );
    }
  };
  grow([x, y - 0.1, z], [0.1, 0.99, 0], 1.12, 0.21, 0);
  yield;
  const middle = tips.reduce((a, p) => a.map((v, i) => v + p[i] / tips.length), [0, 0, 0]);
  const count = 6800,
    root = [],
    form = [];
  for (let i = 0; i < count; i++) {
    if (i % 512 === 511) yield;
    const p = tips[i % tips.length],
      v = w.models.nets.nectar.sample(rng, 0.2);
    root.push(p[0] + 0.3 * v[0], p[1] + 0.24 * v[1], p[2] + 0.3 * v[2], rng());
    form.push(v[3], v[4], v[5], rng());
  }
  const g = instances(new T.PlaneGeometry(2, 2), count, { root: [root, 4], form: [form, 4] });
  const m = shader(
    { ...w.uniforms, middle: uniform(new T.Vector3(...middle)) },
    /* glsl */ `
    ${particleInputs}
    ${yearGLSL}
    attribute vec4 root,form;
    uniform vec3 middle;
    varying vec2 st;
    varying vec3 ink;
    varying float leaf;
    const float full[4]=float[4](0.,1.,1.18,1.);
    vec3 dye(int k,float a,float b){
      if(k==1)return mix(vec3(.93,.20,.36),vec3(1.,.70,.76),a*a+.25*b);
      if(k==2)return mix(vec3(.05,.20,.025),vec3(.36,.52,.06),a);
      return mix(vec3(.62,.045,.018),vec3(1.05,.42,.03),a);
    }
    void main(){
      Season s=seasonOf(root.xyz);
      st=position.xy;
      // What was there is blown off, then the new comes out.
      float off=smoothstep(0.,.5,s.age-.05*root.w),on=sprout(s.age,.16+.22*form.w);
      bool leaving=off<.999&&s.was!=0&&gl_InstanceID%2==0||s.now==0;
      int k=leaving?s.was:s.now;
      float size=(leaving?full[s.was]*(1.-off):full[s.now]*on)*(.105+.030*form.x);
      vec3 p=root.xyz;
      if(leaving)p+=off*vec3(1.6+1.6*form.w,-.5-1.4*root.w+.5*sin(6.*off+9.*root.w),.8*form.z);
      float sway=partAt(1.,.5+.4*sin(root.x),root.w);
      p.xy+=vec2(.05+.05*sway,.03*sway)*sin(1.7*clock+root.x*1.6+root.y)+vec2(.07*windShift,0.);
      p.x+=.35*exp(-5.*s.age);
      vec3 n=normalize(p-middle);
      vec4 eye=viewMatrix*vec4(p,1.);
      eye.xy+=rot(root.w*tau+.4*sin(1.3*clock+root.w*30.))*(position.xy*vec2(1.,k==1?1.:.62))*size;
      gl_Position=projectionMatrix*eye;
      leaf=k==1?0.:1.;
      float day=.5+.5*dot(n,normalize(vec3(-.35,.8,.55)));
      ink=dye(k==0?3:k,root.w,form.w)*(.30+1.05*day*day)*light4(s,1.);
    }`,
    /* glsl */ `
    varying vec2 st;
    varying vec3 ink;
    varying float leaf;
    void main(){
      float r=length(st),a=atan(st.y,st.x);
      float petal=.68+.30*abs(cos(2.5*a));
      if(leaf<.5&&r>petal)discard;
      if(leaf>.5&&abs(st.y)>.72*(1.-st.x*st.x))discard;
      vec3 c=ink*(leaf<.5?.74+.34*r:.82+.25*smoothstep(.0,.1,abs(st.y)));
      if(leaf<.5&&r<.2)c=ink*vec3(1.1,.75,.35);
      gl_FragColor=vec4(c,1.);
    }`,
    { side: T.DoubleSide },
  );
  w.scene.add(noCull(g, m));
}

// Round trees between the hill and the horizon.
export function copses(w, rng) {
  const at = [];
  for (let i = 0; i < 150; i++) {
    const x = 44 * rng() - 22,
      z = -8 - 15 * rng();
    const big = 0.6 + 0.6 * rng();
    for (let k = 0; k < 3; k++)
      at.push(
        new T.Vector4(x + 0.6 * big * (k - 1), height(x, z) + big * (k === 1 ? 1.05 : 0.7), z + 0.1 * k, big),
      );
  }
  at.sort((a, b) => a.z - b.z);
  const g = instances(new T.PlaneGeometry(2, 2), at.length, { place: [at.flatMap((v) => v.toArray()), 4] });
  const m = shader(
    w.uniforms,
    /* glsl */ `
    ${particleInputs}
    ${yearGLSL}
    attribute vec4 place;
    varying vec2 st;
    varying vec3 ink,air_;
    varying float white;
    const vec3 crown[4]=vec3[4](vec3(.36,.40,.62),vec3(.16,.38,.075),vec3(.30,.30,.045),vec3(.62,.17,.030));
    void main(){
      Season s=seasonOf(place.xyz);
      float k=sprout(s.age,.05),c=clamp(k,0.,1.),dice=fract(place.x*7.3);
      st=position.xy;
      ink=mix(crown[s.was],crown[s.now],c)*(.75+.5*dice)*light4(s,c);
      if(dice>.72)ink=mix(ink,mix(s.was==1?vec3(.9,.35,.5):ink,s.now==1?vec3(.9,.35,.5):ink,c),.8);
      air_=haze4(s,c);
      white=mix(float(s.was==0),float(s.now==0),c);
      vec4 eye=viewMatrix*vec4(place.xyz,1.);
      eye.xy+=position.xy*place.w*vec2(.72,.95)*(1.-.15*white)*(1.+.25*exp(-6.*s.age)*sin(9.*s.age));
      gl_Position=projectionMatrix*eye;
    }`,
    /* glsl */ `
    float bump(vec2 p){return sin(p.x*9.+2.*sin(p.y*5.))*sin(p.y*11.+p.x*3.);}
    varying vec2 st;
    varying vec3 ink,air_;
    varying float white;
    void main(){
      float r=length(st)+.05*bump(st);
      if(r>.94)discard;
      vec3 n=vec3(st,sqrt(max(0.,1.-r*r)));
      float d=.45+.75*max(0.,dot(n,normalize(vec3(-.45,.75,.5))));
      vec3 c=ink*(d+.10*bump(st*1.7));
      c=mix(c,vec3(.72,.80,1.02),white*smoothstep(.1,.5,st.y+.12*bump(st)));
      gl_FragColor=vec4(mix(c,air_,.15),1.);
    }`,
  );
  w.scene.add(noCull(g, m));
}

// What falls, floats or flies depends on where in the picture it is.
export function weather(w) {
  scatter(
    w,
    900,
    /* glsl */ `
    vec3 dice=vec3(hash21(vec2(id,1.)),hash21(vec2(id,2.)),hash21(vec2(id,3.)));
    float d4=hash21(vec2(id,4.));
    float drop=fract(dice.y-(.045+.03*d4)*clock);
    p=vec3((dice.x-.5)*24.,-.4+9.6*drop,-4.+11.*dice.z);
    // Each little gust turns the snowflakes in winter, the falling
    // petals in spring and the last of the leaves in autumn.
    vec4 gust=texelFetch(neuralA,fieldCell(monarchRow,(idx*19)&2047),0);
    p.x+=(.5+.18*gust.x)*sin(.7*clock+tau*d4+.34*gust.y)+.6*windShift+1.2*(1.-drop);
    Season s=seasonOf(p);
    int k=s.now;
    float show=smoothstep(.0,.35,s.age);
    angle=clock*(1.+d4)+id+.43*gust.z;
    if(k==0){size=.030+.026*d4+.006*gust.w;paint=vec3(.92,.96,1.1);alpha=.9;}
    else if(k==1){size=.050+.02*d4;shape=vec2(1.,.45+.5*abs(sin(2.*clock+id)));paint=mix(vec3(1.,.30,.48),vec3(1.,.72,.80),dice.x);alpha=step(.55,d4);}
    else if(k==2){
      p.y=-.2+3.6*fract(-dice.y+.03*clock*(1.+d4))*dice.x+.3;
      size=.075;paint=vec3(1.6,1.05,.25)*(.35+.65*pow(.5+.5*sin(2.*clock+40.*d4),3.));alpha=step(.45,d4)*.9;
    }
    else{size=.085+.03*d4;shape=vec2(1.,.25+.5*abs(sin(1.7*clock+id)));paint=mix(vec3(.85,.10,.02),vec3(1.1,.52,.04),dice.x);alpha=step(.35,d4);}
    alpha*=show*smoothstep(0.,.08,drop)*smoothstep(1.,.9,drop);
    if(alpha<.01)size=0.;
    // Sparks are soft and the rest is cut out. The fragment tells them by this.
    if(k==2)alpha+=2.;
    `,
    {
      glow: false,
      order: 12,
      code: `uniform float windShift;\nuniform int monarchRow;\n${yearGLSL}`,
      fragment: /* glsl */ `
      float r=length(st);
      gl_FragColor=vec4(paint,alpha>1.5?(alpha-2.)*exp(-5.*r*r):alpha*smoothstep(1.,.75,r));`,
    },
  );
}

// The wind that a sail lays over the land, full of the season it brings.
export function furrow(w, at) {
  w.uniforms.axle = uniform(at);
  scatter(
    w,
    2600,
    /* glsl */ `
    float which=mod(id,4.),a_=hash21(vec2(id,1.)),b_=hash21(vec2(id,2.)),c_=hash21(vec2(id,3.));
    float begun=turning.y-which*1.5707963;
    float live=which<=turning.w?smoothstep(0.,.25,begun)*smoothstep(6.6,6.2,begun):0.;
    if(live<=0.){size=0.;alpha=0.;p=vec3(0.,0.,999.);}
    else{
      float r=fract(b_+.10*clock*(.6+.8*c_))*13.;
      float late=a_*a_*(.55+.2*sin(r*2.+clock));
      float th=turning.x-begun+late+.02*sin(5.*r-4.*clock+id);
      p=axle+vec3(r*cos(th),r*sin(th),.7+1.4*(c_-.5));
      int k=int(mod(turning.z+1.+which+.5,4.));
      vec3 one=k==0?vec3(.85,.95,1.25):k==1?vec3(1.,.42,.60):k==2?vec3(1.3,.85,.18):vec3(1.15,.32,.04);
      vec3 two=k==0?vec3(1.2):k==1?vec3(.62,.95,.22):k==2?vec3(1.3,.55,.08):vec3(1.2,.62,.06);
      paint=mix(one,two,step(.55,c_))*(1.+.5*strike.x);
      angle=3.*clock*(c_-.5)+id;
      shape=vec2(1.,k==0?1.:.55);
      size=(.030+.050*c_*c_)*(1.+.35*exp(-9.*late));
      alpha=live*exp(-3.6*late)*smoothstep(.3,1.2,r)*smoothstep(13.,10.,r);
    }`,
    {
      glow: false,
      order: 14,
      code: `uniform vec3 axle;\n${yearGLSL}`,
      fragment: 'float r=length(st);gl_FragColor=vec4(paint*(1.1-.3*st.y),alpha*smoothstep(1.,.7,r));',
    },
  );
}
