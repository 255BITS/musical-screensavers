import * as T from 'three';
import { random } from '../random.js';
import { additive, noCull, shader, uniform } from '../world.js';
import { backdrop, scatter } from '../radio/stage.js';
import { instances, particleInputs } from './atmosphere.js';

// Late dusk, a great low moon, and the far shore dissolving in the mist.
export function dusk(w) {
  return backdrop(
    w,
    /* glsl */ `
    uniform vec3 orb;
    uniform float glint;
    uniform int veilRow;
    float wall(float x,float s){return noise(vec2(x*s,3.1*s));}
    vec3 sky(vec3 d,vec2 at){
      float up=abs(d.y);
      vec3 o=normalize(orb);
      float x=d.x/max(.2,-d.z);
      vec3 c=mix(vec3(.19,.095,.105),vec3(.042,.044,.105),smoothstep(0.,.22,up));
      c=mix(c,vec3(.0085,.009,.046),smoothstep(.12,.48,up));
      float far=acos(clamp(dot(vec3(d.x,up,d.z),o),-1.,1.));
      const float R=.215;
      c+=vec3(.95,.33,.16)*(.17*exp(-far*3.6)+.24*exp(-max(0.,far-R)*14.));
      vec2 k=d.xy/(abs(d.z)+.3);
      vec2 q=k*62.,cell=floor(q);
      float h=hash21(cell);
      vec2 f=fract(q)-.5-.5*(vec2(fract(h*12.4),fract(h*43.2))-.5);
      c+=vec3(.9,.85,1.)*smoothstep(.95,1.,h)*exp(-dot(f,f)*210.)*(.7+.3*sin(clock+40.*h))
        *smoothstep(.12,.4,up)*smoothstep(R,.7,far)*1.4;
      // The face of the moon.
      vec3 e1=normalize(cross(vec3(0.,1.,0.),o)),e2=cross(o,e1);
      vec3 seen=vec3(d.x,up,d.z);
      vec2 m=vec2(dot(seen,e1),dot(seen,e2))/sin(R);
      float r=length(m);
      if(r<1.03){
        float ball=sqrt(max(0.,1.-r*r));
        vec2 s=m*(1.+.25*(1.-ball));
        float sea=smoothstep(.42,.66,fbm(s*1.55+vec2(3.7,1.2)))*.62+.25*smoothstep(.5,.7,fbm(s*4.+7.));
        float ray_=noise(s*21.)*.10+.06*noise(s*50.);
        vec3 face=mix(vec3(1.02,.57,.27),vec3(.60,.235,.155),sea)*(.86+ray_)*(.74+.26*ball);
        face=mix(face,vec3(.92,.25,.13),.75*smoothstep(.24,-.02,up));
        face*=1.+.10*glint;
        c=mix(c,face,smoothstep(1.006,.994,r));
      }
      // Thin bars of cloud, some of them over the moon.
      vec2 breeze=vec2(x*1.5+clock*.006,up*17.+.4*sin(x*2.));
      vec4 veil=fieldAt(neuralA,veilRow,8,breeze*vec2(4.,1.1));
      float bar=fbm(breeze+.22*veil.xy)*.8+.25*fbm(vec2(x*4.,up*40.))+.07*veil.z;
      bar=smoothstep(.50,.80,bar)*smoothstep(.02,.10,up)*smoothstep(.50,.16,up);
      c=mix(c,vec3(.10,.072,.13)+vec3(.55,.20,.11)*exp(-far*4.),.6*bar);
      // Three shores, each nearer, darker and sharper.
      float hills=.046+.050*wall(x+4.,1.9)+.012*wall(x,9.);
      float wood=.026+.024*wall(x+9.,3.1);
      float firs=wood;
      for(int i=0;i<3;i++){
        float k_=float(i),q_=x*(31.+11.*k_)+k_*.37,n_=floor(q_);
        float h_=hash21(vec2(n_,4.+k_)),e_=abs(fract(q_)-.5+.24*(h_-.5));
        firs=max(firs,wood+(.008+.030*h_*h_)*(1.-2.6*e_)-.0016*step(.5,fract(e_*13.)));
      }
      float mist=.5+.5*fbm(vec2(x*2.2-clock*.012,up*9.)+.23*veil.zw);
      vec3 haze=vec3(.14,.085,.13)+vec3(.56,.25,.14)*exp(-far*3.);
      c=mix(c,mix(vec3(.075,.030,.095),haze,.42),smoothstep(.0015,-.0015,up-hills));
      c=mix(c,mix(vec3(.022,.011,.045),haze,.06+.5*smoothstep(.04,.0,up)*mist),smoothstep(.0012,-.0012,up-firs));
      c=mix(c,haze*.92,.62*exp(-up*42.)*mist);
      return c;
    }`,
  );
}

// Nothing flies through the greeting.
const clearing = /* glsl */ `
uniform vec4 letters;
float clearOf(vec4 seen){
  vec2 at=abs(seen.xy/seen.w*.5+.5-letters.xy)/max(vec2(.001),letters.zw*.5);
  return letters.z<=0.?1.:smoothstep(1.02,1.3,max(at.x,at.y));
}
`;

// Paper lanterns: some float, the others go up when the music lifts them.
export function lanterns(w, count) {
  w.uniforms.letters = uniform(new T.Vector4());
  const rng = random(w.seed ^ 0x1a47);
  const place = [];
  for (let i = 0; i < count; i++) {
    const v = w.models.nets.lantern.sample(rng, 0.24);
    const water = i % 5 < 2;
    const s = i % 2 ? 1 : -1;
    // Leave the pair its water.
    if (water) {
      const z = 1.6 - 15 * rng() ** 1.3;
      const free = z > -2.6 ? 3.9 : 1.2;
      place.push(s * (free + (6 + 0.5 * -z) * rng()) + 0.5 * v[0], z, rng(), v[1]);
    } else place.push(s * (0.8 + 15 * rng()), -8 - 13 * rng(), rng(), v[1]);
  }
  const outline = [
    [0.001, -0.42],
    [0.3, -0.42],
    [0.36, -0.36],
    [0.42, -0.1],
    [0.46, 0.2],
    [0.42, 0.44],
    [0.3, 0.55],
    [0.001, 0.58],
  ].map((p) => new T.Vector2(...p));
  const g = instances(new T.LatheGeometry(outline, 14), count, { place: [place, 4] });
  const m = shader(
    w.uniforms,
    /* glsl */ `
    ${particleInputs}
    uniform int lanternRow;
    attribute vec4 place;
    varying vec3 st,ink;
    varying float wick,fade_;
    ${clearing}
    void main(){
      ivec2 uv=fieldCell(lanternRow,gl_InstanceID);
      vec4 v=texelFetch(neuralA,uv,0),b=texelFetch(neuralB,uv,0);
      bool water=gl_InstanceID%5<2;
      float q=fract(place.z+(.013+.006*place.w)*tempo);
      float show=water?1.:smoothstep(0.,.05,q)*smoothstep(1.,.86,q);
      float size=(water?.40:.46)*(1.+.22*v.y)*show;
      float t=clock*.6+place.z*40.;
      vec3 loc=vec3(place.x,water?.34*size:11.*q,place.y);
      loc.x+=(water?.12:.7)*sin(t*.5+b.y*3.)+.3*windShift*(water?.3:1.);
      loc.y+=(water?.012:.22)*sin(t*1.7)+(water?0.:.35*lift*place.z);
      st=position;
      vec3 p=position*size;
      p.xy=rot((water?.05:.12)*sin(t+v.w*3.))*p.xy;
      ink=mix(vec3(1.,.09,.05),vec3(1.,.30,.05),smoothstep(-.6,.5,b.w));
      wick=(1.+.18*v.z+.12*sin(clock*8.+place.z*70.))*(.86+.5*shimmer(crest(.5+.04*place.x))-.36);
      fade_=water?1.:smoothstep(1.,.7,q);
      p*=clearOf(projectionMatrix*viewMatrix*vec4(loc,1.));
      gl_Position=projectionMatrix*viewMatrix*vec4(p+loc,1.);
    }`,
    /* glsl */ `
    varying vec3 st,ink;
    varying float wick,fade_;
    void main(){
      float glow=exp(-2.6*abs(st.y+.22));
      float rib=.86+.14*smoothstep(.10,.3,abs(fract(st.y*9.)-.5));
      float a=atan(st.z,st.x);
      vec3 c=mix(ink*.42,vec3(1.35,.66,.20),glow)*rib*(.93+.07*cos(a*8.));
      c=mix(c,vec3(.05,.015,.03),step(.535,st.y)+step(st.y,-.385));
      gl_FragColor=vec4(c*wick*(.55+.45*fade_)*1.25,1.);
    }`,
  );
  w.scene.add(noCull(g, m));
  w.uniforms.lamps = uniform(
    Array.from({ length: count }, (_, i) => new T.Vector4(...place.slice(4 * i, 4 * i + 4))),
  );
  // The light each one throws into the damp air.
  scatter(
    w,
    count,
    /* glsl */ `
    int n=int(id);
    vec4 o=place_(n);
    p=o.xyz;size=o.w*clearOf(projectionMatrix*viewMatrix*vec4(p,1.));
    paint=vec3(1.,.27,.06)*.15;
    `,
    {
      order: 12,
      code: /* glsl */ `
      uniform vec4 lamps[${count}];
      uniform float windShift,tempo;
${clearing}
      vec4 place_(int n){
        vec4 l=lamps[n];
        bool water=n%5<2;
        float q=fract(l.z+(.013+.006*l.w)*tempo);
        float show=water?1.:smoothstep(0.,.05,q)*smoothstep(1.,.86,q);
        return vec4(l.x+.3*windShift*(water?.3:1.),water?.2:11.*q+.35*lift*l.z,l.y,1.15*show);
      }`,
    },
  );
}

// Reeds hold the corners of the picture and lean with the wind.
export function reeds(w) {
  const rng = random(w.seed ^ 0x3eed);
  const root = [],
    form = [];
  const clump = (x, z, n, spread, tall) => {
    for (let i = 0; i < n; i++) {
      const v = w.models.nets.petal.sample(rng, 0.3);
      root.push(
        x + spread * (rng() + rng() - 1),
        z + 0.5 * spread * (rng() - 0.5),
        tall * (0.6 + 0.5 * rng()),
        rng(),
      );
      form.push(v[0], v[1], v[2], i % 9 === 0 ? 1 : 0);
    }
  };
  clump(-4.7, 2.7, 74, 1.1, 1.75);
  clump(5.6, 2.3, 60, 1, 1.15);
  clump(-6.8, -1.5, 60, 1.3, 1.9);
  clump(7.4, -2.2, 60, 1.6, 1.7);
  clump(-10.5, -6, 60, 2.4, 1.9);
  clump(11.5, -7, 60, 2.6, 2);
  const g = instances(new T.PlaneGeometry(2, 1, 2, 12).translate(0, 0.5, 0), root.length / 4, {
    root: [root, 4],
    form: [form, 4],
  });
  const m = shader(
    w.uniforms,
    /* glsl */ `
    ${particleInputs}
    attribute vec4 root,form;
    varying vec3 st;
    varying float high,cat;
    void main(){
      float y=position.y,x=position.x;
      cat=form.w;
      st=vec3(x,y,root.w);
      float bend=.22*form.x+.10*windShift+.05*sin(clock*(1.1+.5*root.w)+root.x*1.3+form.y*3.)+.05*strike.x*form.z;
      // Some blades break and hang.
      float broken=smoothstep(.62,.95,y)*step(.72,root.w)*(1.-cat);
      vec3 p=vec3(root.x+bend*y*y*root.z+.20*form.y*y*root.z+.35*broken*sign(form.x),
        (y-.45*broken*(y-.6))*root.z,root.y);
      float wide=mix(.026*(1.-pow(y,1.6)),y>.74&&y<.97?.042:.010,cat);
      vec3 to=normalize(cross(vec3(0.,1.,0.),cameraPosition-p));
      p+=to*x*wide;
      high=p.y;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    /* glsl */ `
    varying vec3 st;
    varying float high,cat;
    uniform vec3 dawn;
    void main(){
      float edge=smoothstep(.35,1.,abs(st.x));
      vec3 c=mix(vec3(.022,.012,.045),vec3(.075,.045,.11),st.y*st.z);
      if(cat>.5&&st.y>.74&&st.y<.97)c=vec3(.085,.032,.030);
      c+=dawn*edge*edge*.16*smoothstep(0.,1.2,high);
      gl_FragColor=vec4(c,1.);
    }`,
    { side: T.DoubleSide },
  );
  w.scene.add(noCull(g, m));
}

export function mist(w) {
  scatter(
    w,
    26,
    /* glsl */ `
    vec4 v=0.*sound+vec4(fract(id*.618),fract(id*.755),fract(id*.57),fract(id*.33));
    float x=fract(v.x+.004*clock*(.5+v.y))*2.-1.;
    p=vec3(x*(9.+7.*v.y),.10+.22*v.z,-3.5-9.*v.y);
    shape=vec2(3.6+2.*v.w,.42+.25*v.z);
    size=1.;
    paint=mix(vec3(.22,.08,.15),vec3(.62,.26,.16),exp(-.09*p.x*p.x));
    alpha=.19*smoothstep(0.,.2,1.-abs(x));
    `,
    {
      glow: false,
      order: 9,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*exp(-r2*3.2)*smoothstep(1.,.6,r2));',
    },
  );
}

// Water runs off whoever has just come up: (where, how much, how far up).
export function drip(w) {
  const emerge = (w.uniforms.emerge = uniform(new T.Vector4()));
  scatter(
    w,
    150,
    /* glsl */ `
    float r=fract(id*.754877),s=fract(id*.56984),fall=fract(id*.3819+1.15*clock);
    float top=(.15+1.7*r*r)*emerge.z;
    p=vec3(emerge.x+(s-.5)*mix(2.1,.55,r),top-1.5*fall*fall,.45*(fract(id*.217)-.3));
    size=.022+.02*fract(id*.31);
    shape=vec2(.6,1.+1.6*fall);
    paint=vec3(1.,.72,.62)*1.5;
    alpha=p.y>0.?emerge.y*smoothstep(0.,.1,fall):0.;
    `,
    { order: 10, code: 'uniform vec4 emerge;' },
  );
  return emerge;
}

// Rings spread from every bird, in the colour of the moon.
export function wakes(w, count) {
  const birds = Array.from({ length: count }, () => new T.Vector4());
  const mesh = noCull(
    new T.PlaneGeometry(17, 9).rotateX(-Math.PI / 2).translate(0, 0.012, 0.4),
    shader(
      { ...w.uniforms, birds: uniform(birds) },
      /* glsl */ `
      varying vec3 pos;
      void main(){pos=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      /* glsl */ `
      ${particleInputs}
      uniform int swellRow;
      uniform vec4 birds[${count}];
      uniform vec3 dawn;
      varying vec3 pos;
      void main(){
        float ink=0.;
        vec2 bend=.10*fieldAt(neuralA,swellRow,16,pos.xz*vec2(1.7,3.)+.2*clock).xy;
        for(int i=0;i<${count};i++){
          if(birds[i].z<=0.)continue;
          vec2 q=(pos.xz-birds[i].xy)/birds[i].z+bend;
          float d=length(q*vec2(.62,1.));
          float wave=sin(15.*d-3.1*clock);
          ink+=smoothstep(.45,1.,wave)*smoothstep(.55,.85,d)*exp(-1.25*d)*(.6+birds[i].w);
        }
        vec2 far=abs(pos.xz-vec2(0.,.4))/vec2(8.5,4.5);
        ink*=smoothstep(1.,.7,max(far.x,far.y));
        gl_FragColor=vec4(dawn*ink*.34,1.);
      }`,
      additive,
    ),
    3,
  );
  mesh.layers.set(1);
  w.scene.add(mesh);
  return birds;
}
