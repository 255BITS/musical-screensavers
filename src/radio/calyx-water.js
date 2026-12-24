import * as T from 'three';
import { TAU, mix } from '../random.js';
import { uniform } from '../world.js';
import { mirror } from './mirror.js';
import { backdrop, scatter, sheet } from './stage.js';
import { each } from './calyx-tale.js';
import { pond } from './calyx-flight.js';
import { light } from './calyx-light.js';
import { glitterGLSL } from './calyx-words.js';

export const drops = 6;
const leaves = 58,
  others = 6;

const air = /* glsl */ `
  vec3 dusk(vec3 ray){
    float up=max(ray.y,0.);
    vec3 low=mix(vec3(.05,.03,.1),dye[1]*.3,.5);
    vec3 c=mix(low,mix(vec3(.016,.012,.07),dye[0]*.2,.4),smoothstep(0.,.24,up));
    return mix(c,vec3(.004,.005,.024),smoothstep(.16,.8,up));
  }
  vec3 mist(vec3 c,vec3 p){
    float far=length(p-cameraPosition);
    return mix(c,dusk(vec3(0.))*.62,.8*(1.-exp(-sq(max(0.,far-10.)*.017))));
  }
`;

// The far shore, the first stars and the moon.
export function evening(w) {
  backdrop(
    w,
    /* glsl */ `
    uniform vec3 moonAt;
    ${air}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 c=dusk(ray);
      // The seam lies behind us, as far from the moon as can be.
      float up=ray.y,az=atan(ray.z*moonAt.x-ray.x*moonAt.z,dot(ray.xz,moonAt.xz));
      vec2 q=vec2(az*34.,up*40.),cell_=floor(q);
      float h=hash21(cell_+3.);
      vec2 f=fract(q)-.5-.5*(vec2(fract(h*12.4),fract(h*43.2))-.5);
      c+=vec3(.8,.88,1.)*smoothstep(.84,1.,h)*exp(-dot(f,f)*170.)*(.8+.3*sin(clock*1.3+60.*h))*smoothstep(.1,.3,up);
      float d=length(ray-moonAt);
      float marks=fbm((ray-moonAt).xy*46.+(ray-moonAt).zy*20.);
      c+=vec3(.8,.2,.16)*(.34*exp(-d*7.)+.1*exp(-d*2.2));
      c=mix(c,vec3(1.05,.5,.3)*(.3+.95*marks),smoothstep(.062,.058,d));
      // Cloud in thin bars.
      vec4 warp=fieldAt(neuralB,field3,8,vec2(az*2.,up*7.));
      float bar=fbm(vec2(az*3.+.01*clock,up*17.)+.35*warp.xy);
      c=mix(c,c*.6+dye[1]*.11,smoothstep(.5,.75,bar)*smoothstep(.04,.14,up)*.7);
      // Woods, one row behind the other.
      for(int i=0;i<2;i++){
        float k=float(i),x=az*(9.+7.*k)+13.*k;
        float top=.07-.045*k+.05*noise(vec2(x*.45,k))+.018*noise(vec2(x*3.,k+4.))+.013*noise(vec2(x*13.,k+9.));
        c=mix(c,mix(dusk(vec3(0.)),vec3(.012,.02,.045),.55+.3*k)*(1.-.35*smoothstep(0.,top,up)),smoothstep(top+.003,top-.003,up));
      }
      return mix(dusk(vec3(0.))*.62,c,smoothstep(-.002,.016,up)*.7+.3*smoothstep(0.,.05,up));
    }`,
  );
}

// flat: what lies on the water and need not be mirrored.
export function water(w, flat) {
  const u = w.uniforms;
  u.drops_ = uniform(Array.from({ length: drops }, () => new T.Vector4(0, 0, -1, 0)));
  const face = sheet(w, 1, 1, 1, `p=vec3((st.x-.5)*260.,${pond},(st.y-.5)*260.);`, {
    order: -30,
    fragmentCode: `${light}${air}
      uniform sampler2D mirrorImage;
      uniform vec2 frame;
      uniform vec4 drops_[${drops}],bud_;
      uniform float rings_;${glitterGLSL}`,
    fragment: /* glsl */ `
      vec3 to=at-cameraPosition;
      float far=length(to);
      vec3 ray=to/far;
      vec2 k=at.xz;
      vec4 flow=fieldAt(neuralB,field3,8,k*.23+.03*swift);
      float calm_=1./(1.+.06*far);
      float a=noise(k*1.3+.7*flow.xy+vec2(.16*clock,.1*clock)),b=noise(k*3.7-.5*flow.zw+vec2(-.2*clock,.27*clock)+3.);
      vec2 slope=.5*vec2(a-.5,noise(k*1.4+8.+.6*flow.yz-.14*clock)-.5)+.22*calm_*vec2(b-.5,noise(k*4.1+31.+.3*clock)-.5);
      slope*=.8+.5*mass.x;
      float still_=stilled(k);
      slope*=1.-.6*still_;
      // Round waves from where a drop fell.
      float crest_=0.;
      for(int i=0;i<${drops};i++){
        vec4 d=drops_[i];
        if(d.z<0.)continue;
        vec2 v=k-d.xy;
        float r=length(v),front=d.z*1.25;
        float wave=sin((r-front)*13.)*exp(-sq((r-front+.42)*2.1))*d.w*exp(-.75*d.z)/(1.+.4*r);
        slope+=v/(r+.01)*wave*.9*(1.-.75*still_);
        crest_+=wave*(1.-.75*still_);
      }
      vec2 off=slope*vec2(.05,.1)*(.3+.7*smoothstep(3.,20.,far));
      vec2 uv=gl_FragCoord.xy*frame;
      vec3 seen=.62*texture2D(mirrorImage,uv+off).rgb+.38*texture2D(mirrorImage,uv+1.7*off+vec2(0.,-.006)).rgb;
      float graze=pow(1.-sat(-ray.y),4.);
      vec3 deep=mix(vec3(.004,.022,.032),vec3(.01,.05,.06),flow.x*.5+.5)*(.7+.6*a);
      // The light falls through the gaps and lies on the water.
      float d=length(k);
      vec3 lamp=lampAt(vec3(k.x,water,k.y));
      float beam=spill(k+slope*1.6)*(1.-.45*heart.y);
      // Thin bright lines where the waves gather it.
      float net=1.-abs(2.*noise(k*2.3+1.4*slope+vec2(.2*clock,-.13*clock))-1.);
      net=pow(net,7.)*(.35+.65*b);
      vec3 pool=lamp*vec3(.02,.034,.034)*smoothstep(.7,2.,d);
      pool*=1.-.4*still_;
      pool+=(1.-.7*still_)*beam*heart.x*mix(vec3(.62,.2,.012)*(.35+.65*beam),vec3(1.5,.74,.17),.12*a+.8*net);
      // Gold does not mix with blue: where it is bright the water gives way.
      vec3 c=pool+(deep+seen*(.34+.62*graze)*mix(vec3(.8,.95,1.),vec3(1.),graze))*mix(vec3(1.),vec3(.9,.6,.3),beam);
      // Each wave has a lit side.
      vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
      c+=vec3(.7,.8,1.)*.5*pow(sat(dot(reflect(ray,n),moonAt)),160.);
      c+=lamp*.25*pow(sat(dot(reflect(ray,normalize(vec3(-slope.x*2.,1.,-slope.y*2.))),normalize(flame-at))),24.);
      c+=(lamp*.2+vec3(.05,.07,.1))*max(0.,crest_)*1.6;
      // The flower flies open and its light runs out over the water.
      if(bud_.w>0.){
        float ring_=0.;
        for(int i=0;i<3;i++)if(float(i)<rings_)ring_+=exp(-sq((d-bud_.z+1.7*float(i))*2.6));
        c+=warm*ring_*bud_.w*(.3+.5*net);
      }
      c*=1.-.25*still_;
      if(wordsTake.z>0.)c=glitter(c,at.xz,slope,crest_);
      gl_FragColor=vec4(mist(max(c,0.),at),1.);
    `,
  });
  mirror(w, [face, ...flat], pond);
}

// Where the leaves lie: big and small, in groups with open water between them.
function lay(w) {
  const { rng } = w;
  const list = [];
  const groups = Array.from({ length: 7 }, (_, i) => (TAU * (i + 0.8 * rng())) / 7);
  for (let tries = 0; list.length < leaves && tries < 4000; tries++) {
    const v = w.sample(1);
    const small = rng();
    const r = mix(0.34, 1.35, small * small) * (1 + 0.12 * v[2]);
    const far = 3.3 + 11 * rng() ** 1.25;
    const a = groups[Math.floor(7 * rng())] + (0.32 * v[0] + 0.4 * (rng() - 0.5)) * (1 + 1.4 / far);
    const x = far * Math.cos(a),
      z = far * Math.sin(a);
    if (list.some((o) => Math.hypot(o.x - x, o.y - z) < (o.z + r) * (tries < 2500 ? 0.96 : 0.86))) continue;
    list.push(new T.Vector4(x, z, r, TAU * rng()));
  }
  while (list.length < leaves) list.push(new T.Vector4(0, 60, 0.1, 0));
  return list;
}

export function pads(w) {
  const u = w.uniforms;
  u.leaf_ = uniform(lay(w));
  const leaf = sheet(
    w,
    leaves,
    80,
    12,
    /* glsl */ `
    vec4 l=leaf_[idx];
    float h1=fract(id*.618),h2=fract(id*.7548777),t=st.y;
    // A slit that is not quite straight.
    float a=.13+.1*h1+st.x*(tau-.26-.2*h1);
    float lip=pow(t,10.);
    float round_=l.z*t*(1.+.02*sin(5.*a+id)+.012*sin(17.*a+2.*id)-.1*bell(5.*min(a,tau-a))*t);
    vec2 v=turn(l.w+.05*sin(.3*clock+id))*vec2(cos(a),sin(a))*round_;
    float rim=h2>.6?.13:.045;
    float swell=.012*sin(1.3*clock+id+2.*l.x)+.02*sin(2.*a+id)*t;
    p=vec3(l.x+v.x,water+.018+.0009*id+swell+rim*lip*(.55+.45*sin(3.*a+id*2.)),l.y+v.y);
    paint=vec3(a,h1,h2);
  `,
    {
      code: `uniform vec4 leaf_[${leaves}];const float water=${pond};`,
      material: { side: T.DoubleSide },
      fragmentCode: light + air,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      float t=st.y,a=paint.x;
      // Ribs that fork on their way out.
      float ribs=10.+floor(paint.z*4.5);
      float one=abs(fract(a*ribs/tau)-.5),two=abs(fract(a*ribs*2./tau+.5)-.5);
      float vein=smoothstep(.5-.03/max(.12,t),.5,one)*(1.-.55*t);
      vein=max(vein,smoothstep(.47,.5,two)*smoothstep(.42,.55,t)*.75);
      float net=noise(vec2(a*21.,t*17.));
      vec3 c=mix(vec3(.01,.03,.035),vec3(.03,.09,.06),paint.y);
      c=mix(c,vec3(.2,.02,.07),smoothstep(.72,1.,paint.y)*(.35+.65*t));
      c*=.62+.6*fbm(vec2(a*2.,t*3.)+paint.z*9.)+.25*net;
      c=mix(c,vec3(.12,.2,.16),.5*vein);
      c=mix(c,mix(vec3(.3,.08,.1),vec3(.14,.26,.2),paint.y),smoothstep(.94,.985,t)*.75);
      // Bitten here and there.
      vec2 bite=vec2(cos(a),sin(a))*t*4.+paint.yz*20.;
      if(noise(bite*1.6)>.93&&t>.4)discard;
      vec3 n=facet(at);
      n=facing(normalize(n+.12*vein*vec3(cos(a*3.),0.,sin(a*3.))),at);
      vec3 eye=normalize(cameraPosition-at),lamp=lampAt(at);
      vec3 shown=lit(c,n,at,lamp*2.3,.35);
      // Its wax takes the light of the flower and of the moon.
      vec3 h=normalize(normalize(flame-at)+eye);
      shown+=lamp*.3*pow(sat(dot(n,h)),22.)*(.5+.7*net);
      shown+=vec3(.5,.62,.9)*.2*pow(sat(dot(n,normalize(moonAt+eye))),26.)*(.5+net);
      // It stands in the shade of the petals between the beams.
      float d=length(at.xz);
      shown*=mix(.5,1.,max(smoothstep(2.4,5.,d),leak(at.xz)));
      gl_FragColor=vec4(mist(shown,at),1.);
    `,
    },
  );
  // Dew on the leaves.
  const dew = scatter(
    w,
    110,
    /* glsl */ `
    vec4 l=leaf_[idx%34];
    float a=id*2.39996,r=l.z*(.2+.6*fract(id*.618));
    p=vec3(l.x+r*cos(a),water+.07,l.y+r*sin(a));
    size=(.018+.03*sq(fract(id*.37)))*(1.+.3*lightBand(idx));
    paint=lampAt(p);
  `,
    {
      code: `${light}uniform vec4 leaf_[${leaves}];`,
      order: 1,
      fragment: /* glsl */ `
      float r=length(st);
      if(r>.9)discard;
      gl_FragColor=vec4(paint*(.25+.9*smoothstep(.35,.85,r)*step(st.y,0.))+vec3(.8,.9,1.)*smoothstep(.3,.1,length(st-vec2(-.3,.35))),.75);
    `,
    },
  );
  whites(w);
  return [leaf, dew];
}

// Smaller lilies, white, some of them still buds.
function whites(w) {
  const { rng } = w;
  const u = w.uniforms;
  const leaf = u.leaf_.value;
  const near = leaf.filter((l) => Math.hypot(l.x, l.y) > 4.6 && Math.hypot(l.x, l.y) < 11 && l.z > 0.4);
  u.white_ = uniform(
    Array.from({ length: others }, (_, i) => {
      const l = near[Math.floor(((i + 0.7 * rng()) * near.length) / others)] ?? leaf[i];
      const a = l.w;
      return new T.Vector4(
        l.x + 0.75 * l.z * Math.cos(a),
        l.y - 0.75 * l.z * Math.sin(a),
        0.32 + 0.22 * rng(),
        i % 3 === 1 ? 0.1 : 0.55 + 0.45 * rng(),
      );
    }),
  );
  const petals = 26;
  sheet(
    w,
    petals * others,
    16,
    8,
    /* glsl */ `
    vec4 l=white_[idx/${petals}];
    float n=float(idx%${petals}),ring=floor(n/9.)/2.,a=n*tau/9.+ring*.7+l.w*9.;
    vec3 q=white(l,ring,a,st.x,st.y),e=white(l,ring,a,min(1.,st.x+.03),st.y)-white(l,ring,a,max(0.,st.x-.03),st.y);
    vec3 g=white(l,ring,a,clamp(st.x,.03,.97),1.)-white(l,ring,a,clamp(st.x,.03,.97),0.);
    p=q;
    paint=normalize(cross(g,e)+vec3(0.,1e-7,0.));
    alpha=ring;
  `,
    {
      code: `uniform vec4 white_[${others}],bud_;
      vec3 white(vec4 l,float ring,float a,float s,float h){
        float open=mix(l.w*(1.-bud_.x),1.3,min(1.,bud_.y)),bend=mix(-.55,.7-.7*ring,open),from=mix(1.5,.2+1.*ring,open);
        float w_=.46*(1.-.25*ring)*pow(max(0.,sin(pi*pow(s,1.1))),.8),x=(h-.5)*2.*w_;
        // A petal that is just passing straight must not be divided by nothing:
        // it shot a bar across the picture for a frame.
        float k=abs(bend)<.004?.004:bend;
        vec2 c=1.9*(1.-.3*ring)*vec2(sin(from+k*s)-sin(from),cos(from)-cos(from+k*s))/k;
        float t=from+bend*s;
        c+=vec2(-sin(t),cos(t))*x*x*.8;
        vec3 q=vec3(cos(a),0.,sin(a))*(c.x+.06)+vec3(0.,c.y,0.)+vec3(-sin(a),0.,cos(a))*x;
        return vec3(l.x,${pond}+.05,l.y)+q*l.z;
      }`,
      material: { side: T.DoubleSide },
      fragmentCode: light + air,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 base=mix(vec3(.62,.72,.6),vec3(.96,.94,.92),smoothstep(0.,.45,st.x))*(.94+.06*cos(40.*st.y));
      vec3 c=lit(base,facing(normalize(paint),at),at,lampAt(at)*2.6,.6);
      c+=vec3(1.,.7,.2)*.25*smoothstep(.3,0.,st.x)*alpha;
      gl_FragColor=vec4(mist(c,at),1.);
    `,
    },
  );
}

// Damp air makes the light visible on its way out through a gap.
export function beams(w) {
  const layers = 5;
  sheet(
    w,
    each * layers,
    12,
    20,
    /* glsl */ `
    int gap=idx%${each};
    float level=float(idx/${each})/${layers - 1}.,r=mix(.75,7.5,st.y);
    float a=(float(gap)+(st.x-.5)*(.62+.25*st.y))*tau/${each}.;
    p=vec3(cos(a)*r,mix(-.72,.12,level)*(1.-.25*st.y)-.06*st.y,sin(a)*r);
    paint=vec3(st.x-.5,st.y,level);
    alpha=gaps[gap]*(1.-.6*heart.y);
    if(alpha<.01)p=vec3(0.,-99.,0.);
  `,
    {
      code: light,
      order: 4,
      material: { transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide },
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      float edge=exp(-sq(paint.x*4.4))*smoothstep(.5,.36,abs(paint.x));
      float smoke=.35+.95*fbm(at.xz*1.5+vec2(.13*clock,-.1*clock)+paint.z*2.);
      float far=smoothstep(0.,.1,paint.y)*pow(1.-paint.y,1.9);
      vec3 to=normalize(cameraPosition-at);
      gl_FragColor=vec4(warm*heart.x,edge*smoke*far*alpha*${(0.55 / layers).toFixed(3)}*(.35+.65*smoothstep(0.,.25,abs(to.y))));
    `,
    },
  );
}
