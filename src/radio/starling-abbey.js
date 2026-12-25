import * as T from 'three';
import { random } from '../random.js';
import { batch, sheet } from './stage.js';
import { light } from './starling-light.js';
import { resting } from './starling-rest.js';

// A drowned abbey. What stands of it: a belfry with its crown broken off, on a
// rock that is split where the tower will come loose; the west wall of the nave;
// dead trees, and the graves on the headland.

const inkAlpha = { transparent: true, depthWrite: false };

export function abbey(w) {
  land(w);
  rocks(w);
  tower(w);
  rubble(w);
  nave(w);
  graves(w);
  trees(w);
  farShore(w);
}

// Four ranges of crags, each with mist at its foot. What is smaller than a
// pixel or two is left at its average.
function land(w) {
  sheet(
    w,
    4,
    540,
    1,
    /* glsl */ `
    float i=id,t=st.y;
    // Wide enough for the look after the tower.
    float z=-60.-22.*i-9.*i*i;
    float x=(st.x-.5)*-z*4.,k=x/-z;
    float n=k*(6.5-1.*i)+salt+i*5.3;
    float ridge=0.,amp=.56;
    for(int j=0;j<6;j++){ridge+=amp*(1.-abs(2.*noise(vec2(n,salt+float(j)*3.))-1.));n*=2.13;amp*=.5;}
    // The sun keeps a gap to go down in.
    float gap=1.-.62*bell((k-ember_.z/47.)*5.);
    float high=(3.5+8.5*i+1.2*i*i)*(.2+.92*ridge*ridge*ridge)*gap;
    p=vec3(x,high*t-.05,z+(1.-t)*(4.+6.*i));
    paint=vec3(i,k,high);
  `,
    {
      code: 'uniform vec4 ember_;',
      // After the tower and the rock, which stand before them.
      order: -5,
      fragmentCode:
        light +
        /* glsl */ `
        // Noise with its slope.
        vec3 slopes(vec2 p){
          vec2 i=floor(p),f=p-i,u=f*f*(3.-2.*f),d=6.*f*(1.-f);
          float a=hash21(i),b=hash21(i+vec2(1.,0.)),c=hash21(i+vec2(0.,1.)),e=hash21(i+1.),k=a-b-c+e;
          return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y,d*(vec2(b-a,c-a)+k*u.yx));
        }`,
      fragment: /* glsl */ `
      float i=paint.x,below=paint.z*(1.-st.y);
      // Broken rock: creases that fork and lean, no two ways alike, and planes
      // between them. Each size goes when the picture can no longer show it.
      vec2 q=vec2(at.x*.86-at.y*.5,at.x*.4+at.y*.62)*mix(.33,.13,i/3.)+i*9.;
      q+=vec2(.6,-.5)*(noise(q*.8+3.)-.5);
      float px=max(length(dFdx(q)),length(dFdy(q)));
      vec3 crag=vec3(0.);
      mat2 back=mat2(1.);
      float amp=.52;
      for(int j=0;j<4;j++){
        // What is too fine to show stays at its average.
        if(px>.55){crag.x+=amp;break;}
        vec3 v=slopes(q);
        float keep=amp*smoothstep(.55,.22,px),f=2.*v.x-1.;
        crag.x+=keep*(1.-abs(f))+(amp-keep)*.5;
        crag.yz+=keep*back*(-2.*clamp(f*9.,-1.,1.)*v.yz);
        // The next one is turned, and twice as fine.
        const mat2 on=mat2(.8,.6,-.6,.8);
        q=on*q*2.17+5.;back=back*transpose(on);px*=2.17;amp*=.5;
      }
      vec3 n=normalize(vec3(-crag.y*.86-crag.z*.4,.42+.5*crag.y-.62*crag.z,1.05));
      float up=smoothstep(.3,.75,n.y),rib=crag.x*crag.x;
      vec3 rock=mix(vec3(.014,.011,.016),vec3(.085,.064,.064),smoothstep(.25,.8,rib));
      vec3 to=normalize(vec3(sunAt.x-at.x,12.,22.));
      vec3 c=rock*mix(vec3(.2,.27,.32),dye[1]*.7+.1,day_.x);
      if(day_.y>0.)c+=rock*(dye[2]*.9+.1)*day_.x*day_.y*sat(dot(n,to));
      // Old snow lies where it is flat enough.
      if(day_.x<1.)c+=(rock+.05*up)*moonlit(n,at)*.9;
      // The last light catches the crests.
      float crest=exp(-below*1.1)*(.2+.9*rib);
      c+=mix(vec3(.02,.03,.035),dye[2]*.16,day_.x)*crest;
      float mist=.08+.14*i+.4*exp(-at.y*(.42-.07*i));
      gl_FragColor=vec4(haze(c,at,sat(mist)),1.);
    `,
    },
  );
}

const shore = /* glsl */ `
  uniform vec4 base_,cove;
  // The rock with the belfry and the headland across from it.
  vec3 shoreOf(int one,vec2 q){
    float side=cove.z;
    float r=length(q),a=atan(q.y,q.x);
    float rough=noise(q*2.3+float(one)*7.)+.5*noise(q*5.1)+.35*noise(q*11.);
    float h=(1.-smoothstep(.12,1.,r+.12*sin(3.*a+1.)))*(.55+.7*rough);
    if(one==0)return vec3(base_.x+q.x*5.4,1.3*h-.12,base_.z+q.y*3.4);
    return vec3(side*(24.+q.x*11.),2.4*h-.15,-27.+q.y*9.);
  }
`;
const stone = /* glsl */ `
  // Courses of blocks, worn and stained. Their joints go where they would be
  // narrower than the picture can show.
  vec3 masonry(vec2 q,float seed_){
    float row=floor(q.y),off=fract(row*.5)+.23*hash21(vec2(row,seed_));
    vec2 f=vec2(q.x*.62+off,q.y),cell=floor(f),e=fract(f);
    float px=max(fwidth(q.x)*.62,fwidth(q.y));
    float joint=min(min(e.x,1.-e.x)*1.6,min(e.y,1.-e.y));
    float show=smoothstep(.55,.12,px);
    float block=mix(.5,hash21(cell+seed_),show);
    float wear=.7*noise(q*.45+seed_)+.3*noise(q*1.7+seed_),stain=noise(vec2(q.x*1.1+seed_,q.y*.13));
    vec3 c=mix(vec3(.055,.05,.058),vec3(.21,.18,.17),.25+.4*block+.5*(wear-.4));
    c*=mix(1.,smoothstep(0.,.13+px,joint)*.72+.28,show);
    return c*mix(1.,.38,smoothstep(.45,.75,stain));
  }
  // Inside of a pointed arch, above nought: half width, sill, spring.
  float lancet(vec2 q,float w_,float sill,float spring){
    float s=abs(q.x);
    float in_=q.y>spring?2.*w_-length(vec2(s+w_,(q.y-spring)*.8)):w_-s;
    return min(in_,q.y-sill);
  }
`;

function rocks(w) {
  sheet(
    w,
    2,
    72,
    22,
    'float a=tau*st.x;p=shoreOf(idx,vec2(cos(a),sin(a))*st.y*1.05);paint=vec3(float(idx));',
    {
      code: shore,
      order: -10,
      fragmentCode: light + 'uniform vec4 base_,fly_;',
      fragment: /* glsl */ `
      vec3 n=facet(at);
      float grain=fbm(at.xz*2.1+at.y*3.);
      vec3 rock=mix(vec3(.018,.017,.022),vec3(.11,.092,.088),grain*grain*1.5);
      // Wet and black where the lake has been.
      rock*=.3+.7*smoothstep(.02,.4,at.y);
      vec3 c=daylight(rock,n,at);
      // Where the tower was is a hole with the last of the heat in it.
      float hole=length((at.xz-base_.xz)*vec2(1.,1.2)),open_=smoothstep(.4,3.,fly_.y)*(1.-step(.5,paint.x));
      c=mix(c,vec3(.004,.002,.003),open_*smoothstep(1.35,1.05,hole));
      float crack=abs(noise(at.xz*3.1)-.5)*2.;
      c+=vec3(1.6,.34,.05)*open_*smoothstep(.16,.0,crack)*smoothstep(2.6,.6,hole);
      gl_FragColor=vec4(haze(c,at,.06),1.);
    `,
    },
  );
}

const towerGLSL = /* glsl */ `
  uniform vec4 base_,fly_;
  const mat2 yaw_=mat2(.8253,.5646,-.5646,.8253);
  // Where it was: on the rock, or wherever it has gone.
  vec3 stand(vec3 g){g.xy=turn(fly_.w)*g.xy;return g+vec3(base_.x,.9,base_.z)+fly_.xyz;}
`;
function tower(w) {
  sheet(
    w,
    1,
    104,
    42,
    /* glsl */ `
    float a=tau*st.x,c=cos(a),s=sin(a),v=st.y;
    vec2 way=vec2(c,s);
    float corner=smoothstep(.8,1.,abs(sin(2.*a)));
    // The crown is broken: three corners still stand, and one side has come down.
    float left_=6.75+.7*noise(way*4.3+salt)+.35*floor(3.*noise(way*9.));
    left_+=corner*(.5+1.9*hash21(sign(way)+3.1));
    left_-=1.5*smoothstep(.55,1.,dot(way,vec2(.94,.34)));
    float y,h;
    vec2 q;
    if(v<.2){
      // What it tore out of the rock.
      float k=v/.2;
      float deep=1.+1.1*noise(way*2.7+5.)+2.3*pow(noise(way*5.3+9.),2.);
      y=-deep*(1.-k);
      h=mix(.3,1.2,pow(k,.6))*(.72+.5*noise(vec2(a*0.,y*2.)+way*3.1));
      h=mix(h,1.28,smoothstep(.85,1.,k));
      q=way*h;
    }else{
      y=left_*(v-.2)/.8;
      h=1.18-.12*smoothstep(.5,.62,y)-.06*smoothstep(3.,3.12,y)-.05*smoothstep(5.1,5.2,y)+.07*bell((y-5.15)*9.);
      q=way*pow(pow(abs(c),9.)+pow(abs(s),9.),-1./9.)*h*.93;
      q+=way*corner*(.42*smoothstep(2.5,2.,y)+.28*smoothstep(4.7,4.2,y)+.1);
    }
    paint=vec3(q.x,y,q.y);
    q=yaw_*q;
    p=stand(vec3(q.x,y,q.y));
  `,
    {
      order: -8,
      code: towerGLSL,
      fragmentCode: light + stone + 'const mat2 yaw_=mat2(.8253,.5646,-.5646,.8253);uniform vec4 forms;',
      fragment: /* glsl */ `
      vec3 l=paint;
      float y=l.y;
      vec3 n=facet(at);
      bool wide_=abs(l.x)>abs(l.z);
      float u=wide_?l.z:l.x,face=(wide_?1.:2.)+(wide_?step(0.,l.x):step(0.,l.z))*2.;
      vec2 out_=yaw_*(wide_?vec2(sign(l.x),0.):vec2(0.,sign(l.z)));
      bool inner=dot(vec3(out_.x,0.,out_.y),cameraPosition-at)<0.;
      // Two tall openings to a side round the light.
      float bell_=lancet(vec2(abs(u)-.36,y),.235,5.42,6.35);
      if(y>0.&&bell_>0.)discard;
      vec3 rock=y<-.05?vec3(0.):masonry(vec2(u,y)*vec2(5.2,5.2),face);
      float root=smoothstep(.12,-.05,y);
      vec3 clod=vec3(l.x,y,l.z)*2.1;
      float lumps=root<=0.?0.:noise(clod.xy+3.*noise(clod.zy*.7))*.6+.3*(1.-abs(2.*noise(clod.zy*2.3+7.)-1.))+.15*noise((clod.xz+clod.yy)*4.7);
      if(root>0.){
        // Bedrock and clay, broken off in lumps and beds.
        n=normalize(mix(n,rough(n,at,lumps*.42),root));
        float bed=noise(vec2(y*5.+1.5*noise(clod.xz),2.));
        rock=mix(rock,mix(vec3(.05,.04,.042),vec3(.27,.21,.18),lumps*lumps*1.3)*(.55+.8*bed),root);
      }
      rock*=.55+.45*smoothstep(0.,.5,y);
      float blind=lancet(vec2(u,y),.15,2.7,3.7),door=lancet(vec2(u,y),.34,-1.,1.15);
      float px=fwidth(y);
      rock*=1.+.8*smoothstep(.1,.0,abs(bell_+.05))*step(0.,y);
      vec3 c=daylight(rock,n,at);
      float night=1.-day_.x;
      vec3 from=at-lamp_.xyz;
      float near_=exp(-.35*dot(from,from));
      if(inner)c=rock*.25+vec3(1.5,.42,.08)*ember_.w*(.35+1.1*near_)*smoothstep(-.4,1.6,y)*(.7+.5*noise(vec2(u*6.,y*4.-2.*clock)));
      else{
        float hole=smoothstep(0.,px*1.5,max(blind,door)*step(0.,y));
        c=mix(c,vec3(.006,.004,.006)+vec3(1.4,.36,.06)*ember_.w*(.15+.5*glow_)*smoothstep(2.4,3.9,y)*(.4+.9*noise(vec2(u*9.,y*5.-1.5*clock))),hole);
        // The heat comes through the joints while it strains.
        // A crack is as wide as it is, however slowly the pattern turns there.
        if(glow_>0.&&y<3.){
          vec2 k=vec2(u*1.7+face*5.,y*1.1)*mix(1.,1.35,root);
          float v=fbm(k)-.47;
          vec2 g=abs(v)<.2?vec2(fbm(k+vec2(.06,0.)),fbm(k+vec2(0.,.06)))-.47-v:vec2(.06);
          float d=abs(v)/max(length(g)/.06,.55),wide=.03+.02*root;
          float deep_=smoothstep(3.,-1.5,y)*smoothstep(.35,.65,noise(vec2(u*2.+face,y*1.6)))*mix(1.,.75+.25*sin(1.7*clock+3.*y),root);
          float hot=smoothstep(wide+px,0.,d);
          c+=glow_*deep_*(vec3(1.5,.5,.08)*hot*hot*hot+vec3(.55,.06,.01)*hot*.5+rock*vec3(1.9,.3,.05)*exp(-d*9.));
        }
        // Torn stone is hot where it broke last, at the tips.
        c+=rock*vec3(1.,.17,.03)*glow_*root*smoothstep(-1.,-3.6,y)*(.3+lumps);
      }
      gl_FragColor=vec4(haze(c,at,.04),1.);
    `,
    },
  );
}

// Stones that come away with it and hang beneath it, turning.
function rubble(w) {
  const stones = batch(
    w,
    new T.IcosahedronGeometry(1, 1),
    46,
    /* glsl */ `
    float h=fract(id*.754877+.1),j=fract(id*.56984),k=fract(id*.3819),up=sat(fly_.y/7.);
    float a=tau*j+.12*clock*(k-.5);
    vec3 o=vec3(cos(a)*(.3+1.5*h),-1.4-4.2*k*k*up-.5*h,sin(a)*(.3+1.5*h));
    o.y+=.16*sin(.7*clock+id)*up;
    // Broken, not cut: every corner is off by its own amount.
    vec3 raw=p;
    p*=.62+.75*noise(raw.xy*1.7+raw.z*2.3+id*3.1);
    p*=(.07+.3*pow(fract(id*.217),3.))*vec3(1.,.7+.6*h,.8);
    p.xy=turn(id+.3*clock*(j-.5)*up)*p.xy;
    p.yz=turn(id*2.+.24*clock*(h-.5)*up)*p.yz;
    // The lowest ones hang back.
    p+=vec3(base_.x,.9,base_.z)+fly_.xyz*(1.-.12*k)+o*mix(.5,1.,up);
    paint=raw*2.4+id*1.7;
    alpha=.6+.8*h;
  `,
    {
      order: -8,
      code: towerGLSL,
      fragmentCode: light,
      fragment: /* glsl */ `
      float grain=.6*noise(paint.xy+paint.z)+.4*noise(paint.yz*2.7+paint.x);
      vec3 n=rough(facet(at),at,grain*.09),rock=mix(vec3(.05,.04,.042),vec3(.26,.2,.175),grain*grain*1.4)*alpha;
      vec3 c=daylight(rock,n,at);
      // One in some has a face that is still hot.
      c+=vec3(.6,.08,.015)*glow_*smoothstep(.62,.85,noise(paint.zx*.8+5.))*(.25+grain)*.6;
      gl_FragColor=vec4(haze(c,at,.04),1.);
    `,
    },
  );
  // Until it rises they are deep in the rock.
  resting(w, stones, () => w.uniforms.fly_.value.y > 0);
}

// The west wall, three leaves deep, with the sky in its window.
function nave(w) {
  sheet(
    w,
    6,
    1,
    1,
    /* glsl */ `
    bool back=idx<3;
    float leaf=mod(id,3.),in_=-sign(base_.x);
    st=vec2(st.x*6.4-3.2,st.y*5.4);
    vec2 q=st*(back?.72:1.);
    p=vec3(base_.x+in_*(back?4.6:3.6)+in_*q.x,q.y-.15,base_.z+(back?-2.6:.35)+.17*leaf+.12*q.x);
    paint=vec3(leaf/2.,back?1.:0.,in_);
  `,
    {
      order: -7,
      code: 'uniform vec4 base_;',
      material: inkAlpha,
      fragmentCode: light + stone,
      fragment: /* glsl */ `
      vec2 q=st;
      float far_=paint.y;
      // The gable, whole on the one side and fallen on the other.
      float bite=.35*floor(4.*noise(vec2(q.x*2.1+far_*7.,3.)))/3.+.12*noise(vec2(q.x*9.,1.));
      float top=q.x<.35+far_*.4?4.75-1.12*abs(q.x)-.25*bite:4.4-1.25*q.x-1.5*bite;
      if(q.x<-1.75)top=2.55-.9*bite-.75*max(0.,-q.x-2.);
      top=max(top,.45-.3*bite);
      float d=min(top-q.y,3.05-abs(q.x));
      float window_=lancet(q-vec2(-.1,0.),.82,1.35,2.55);
      // Tracery that has not fallen out yet.
      float bars=.055-abs(abs(q.x+.1)-.27);
      bars=max(bars,.06-abs(length(q-vec2(-.1,3.05))-.36));
      bars=min(bars,.22+.8*noise(q*2.7+3.)-.45+.1*(3.4-q.y));
      d=min(d,max(-window_,bars));
      d=min(d,-lancet(q-vec2(-2.35,0.),.36,-1.,1.05));
      d=min(d,-lancet(q-vec2(1.75,0.),.4,-1.,.95));
      float px=1.2*fwidth(q.y);
      float a=smoothstep(-px*.5,px*.5,d);
      vec3 rock=vec3(.045,.04,.042);
      if(a<.01||at.y<-.02)discard;
      if(paint.x>.9)rock=masonry(q*4.6,3.+far_);
      vec3 c=daylight(rock,normalize(vec3(.12*paint.z,.12,1.)),at);
      // Where the edge is worn the light gets round it.
      c+=vec3(1.,.26,.05)*day_.x*day_.y*.1*smoothstep(.05,0.,d)*paint.x*noise(q*5.);
      gl_FragColor=vec4(haze(c,at,.07+.05*far_),a);
    `,
    },
  );
}

// Crosses and slabs, none of them upright any more.
function graves(w) {
  sheet(
    w,
    26,
    1,
    1,
    /* glsl */ `
    float h=fract(id*.754877+.1),j=fract(id*.56984),k=fract(id*.3819);
    bool here=idx<5;
    vec3 foot=here?shoreOf(0,vec2(-.3+.8*j-.9*step(.5,h),.35+.3*k)):shoreOf(1,vec2(-.82+1.1*j,.02+.62*k));
    float high=here?.75+.35*h:1.1+.9*h;
    st=vec2(st.x*2.-1.,st.y);
    vec2 q=turn(.5*(k-.5))*vec2(st.x*.42,st.y-.08)*high;
    p=foot+vec3(q,0.);
    paint=vec3(h,j,here?1.:0.);
  `,
    {
      order: -7,
      code: shore,
      material: inkAlpha,
      fragmentCode: light,
      fragment: /* glsl */ `
      vec2 q=vec2(st.x*.42,st.y);
      float d;
      if(paint.x>.42){
        d=max(min(.055+.02*(1.-q.y)-abs(q.x),.98-q.y),min(.055-abs(q.y-.68),.25+.1*paint.y-abs(q.x)));
        // Some keep the ring of an old cross.
        if(paint.y>.5)d=max(d,.035-abs(length(q-vec2(0.,.68))-.17));
      }else d=min(q.y>.5?.27-length(q-vec2(0.,.5)):.27-abs(q.x),.9-q.y-.3*q.x);
      float px=1.2*fwidth(q.y),a=smoothstep(-px*.5,px*.5,d);
      if(a<.01)discard;
      vec3 c=daylight(vec3(.075,.065,.07)*(.6+.6*noise(q*9.+paint.x*50.)),vec3(0.,.2,.98),at);
      c+=vec3(1.,.26,.05)*.09*day_.x*day_.y*smoothstep(.03,0.,d)*step(0.,q.x*sign(sunAt.x-at.x));
      gl_FragColor=vec4(haze(c,at,.05),a);
    `,
    },
  );
}

// A dead tree out of tapered limbs: centre lines, their way, side and half
// width. It is one unit tall.
function deadTree(rng, depth) {
  const at = [],
    way = [],
    uv = [],
    index = [];
  const grow = (p, d, length, thick, level) => {
    const steps = (depth > 2 ? [8, 4, 3, 2] : [6, 3, 1])[level],
      first = at.length / 3,
      limbs = [];
    let q = p.clone();
    const go = d.clone();
    for (let k = 0; k <= steps; k++) {
      const t = k / steps,
        half =
          thick * (1 - 0.66 * t) * (level === 0 ? 1 + 1.1 * (1 - t) ** 8 : 1) * (level === depth ? 1 - 0.8 * t : 1);
      for (const s of [-1, 1]) {
        at.push(q.x, q.y, q.z);
        way.push(go.x, go.y, go.z);
        uv.push(s, half);
      }
      if (k < steps) index.push(...[0, 1, 2, 1, 3, 2].map((i) => first + 2 * k + i));
      if (level < depth && k > (level ? 0 : 2))
        // A limb leaves on a side of its own and then reaches up, or droops.
        for (let j = 0; j < (level && depth > 2 ? 1 : 2); j++) {
          const a = rng() * Math.PI * 2,
            out = 0.6 + 0.7 * rng();
          const e = go
            .clone()
            .multiplyScalar(Math.cos(out))
            .add(new T.Vector3(Math.cos(a), -0.1 + 0.4 * rng(), 0.7 * Math.sin(a)).multiplyScalar(Math.sin(out)))
            .normalize();
          const long = length * (0.66 - 0.28 * t) * (0.5 + 0.7 * rng());
          if (rng() < 0.88) limbs.push([q.clone(), e, long, half * 0.66, level + 1]);
        }
      go.x += (rng() - 0.5) * (level ? 0.6 : 0.36);
      go.y += (rng() - 0.42) * 0.34;
      go.z += (rng() - 0.5) * 0.3;
      go.normalize();
      q = q.clone().addScaledVector(go, length / steps);
    }
    for (const limb of limbs) grow(...limb);
  };
  grow(new T.Vector3(), new T.Vector3(0.06, 1, 0), 0.78, 0.03, 0);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(way, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

function trees(w) {
  const rng = random(0x51a7);
  const limb = /* glsl */ `
    float yaw=tau*fract(id*.754877),c_=cos(yaw),s_=sin(yaw);
    vec3 q=vec3(c_*position.x+s_*position.z,position.y,c_*position.z-s_*position.x);
    vec3 d_=vec3(c_*normal.x+s_*normal.z,normal.y,c_*normal.z-s_*normal.x);
    q.x+=(.012*sin(.8*clock+id)+.01*lean.x)*q.y*q.y;
    q*=high;
    vec3 mid=foot+q,to=cameraPosition-mid;
    // No limb is thinner than a pixel: it pales instead.
    float half_=uv.y*high,least=.75*length(to)*2.*frame.y/projectionMatrix[1][1];
    alpha=min(1.,half_/least);
    half_=max(half_,least)+least*.7;
    p=mid+normalize(cross(d_,to)+vec3(1e-5,0.,0.))*uv.x*half_;
    st=vec2(uv.x,half_/least);
    paint=vec3(uv.x,q.y/high,0.);
  `;
  const code = shore + 'uniform vec2 frame;';
  const fragment = (mist) => /* glsl */ `
    float a=alpha*smoothstep(1.,1.-1.4/max(1.4,st.y),abs(st.x));
    vec3 c=mix(vec3(.007,.007,.01),vec3(.022,.014,.016),day_.x);
    c+=vec3(.9,.24,.05)*.16*day_.x*day_.y*smoothstep(.35,1.,abs(st.x));
    c+=vec3(.05,.075,.08)*(1.-day_.x)*smoothstep(.2,1.,st.x)*.6;
    gl_FragColor=vec4(haze(c,at,${mist}),a);
  `;
  for (let k = 0; k < 2; k++)
    batch(
      w,
      deadTree(rng, 3),
      7,
      /* glsl */ `
      float j=fract(id*.56984+${k ? '.31' : '.07'}),h=fract(id*.3819+${k ? '.6' : '.2'});
      vec3 foot=shoreOf(1,vec2(-.66+1.45*j,-.5+.8*h));
      float high=(4.2+4.6*h)*(1.-.35*step(j,.18));
      ${limb}`,
      { code, order: -6, material: inkAlpha, fragmentCode: light, fragment: fragment('.03') },
    );
  batch(
    w,
    deadTree(rng, 2),
    104,
    /* glsl */ `
    float j=fract(id*.56984),h=fract(id*.3819);
    float k=(id+.5)/104.+.006*j;
    vec3 foot=vec3((k-.5)*124.,-.1,-56.+3.*h);
    float high=(1.7+2.8*j)*(.35+.95*noise(vec2(k*26.,salt)));
    ${limb}`,
    { code, order: -60, material: inkAlpha, fragmentCode: light, fragment: fragment('.22') },
  );
}

// What is left of a town on the far shore. When the sun has gone, somebody is
// still there with a light.
function farShore(w) {
  sheet(
    w,
    26,
    1,
    1,
    /* glsl */ `
    float h=fract(id*.754877),j=fract(id*.56984);
    float x=-cove.z*(3.+27.*pow(h,1.2))+1.5*j;
    float size=1.+.8*j;
    float tall=idx%6==0?3.1:1.5;
    p=vec3(x+(st.x-.5)*size*1.7,-.05+st.y*size*tall,-51.5+1.5*h);
    paint=vec3(h,idx%6==0?1.:0.,j);
  `,
    {
      code: 'uniform vec4 cove;',
      order: -50,
      material: inkAlpha,
      fragmentCode: light + stone,
      fragment: /* glsl */ `
      float x=st.x*2.-1.,t=st.y;
      float ragged=noise(vec2(x*3.1+paint.x*40.,2.))*.5+noise(vec2(x*9.+paint.x*70.,5.))*.2;
      float d=paint.y>.5?min(.34-abs(x)-.24*t,.98-t-.5*ragged*step(0.,x)):min(.92-abs(x),1.05-ragged*1.3-.35*abs(x)-t);
      vec2 g=paint.y>.5?vec2(x,t*2.2):vec2(fract(x*1.5+.5)-.5,t);
      float hole=lancet(g,paint.y>.5?.09:.17,paint.y>.5?.9:.12,paint.y>.5?1.15:.34);
      float px=1.2*max(fwidth(t),fwidth(x)*.6),a=smoothstep(-px*.5,px*.5,d);
      float in_=smoothstep(-px*.5,px*.5,hole);
      float lit=step(.68,fract(paint.x*7.+floor(x*1.5+.5)*.37));
      float on=lit*smoothstep(.1,.45,(1.-day_.x)*1.4-.8*paint.z);
      a*=1.-in_*(1.-on);
      if(a<.01)discard;
      vec3 c=daylight(vec3(.05,.042,.048),vec3(0.,.3,1.),at);
      c=haze(c,at,.2);
      c=mix(c,vec3(1.3,.5,.12)*(.8+.2*sin(5.*clock+paint.x*60.)*sin(3.1*clock+paint.z*20.)),in_*on);
      gl_FragColor=vec4(c,a);
    `,
    },
  );
}

// Close to us, at the edge of the picture: last year's reeds, bent and broken.
export function reeds(w) {
  sheet(
    w,
    150,
    2,
    14,
    /* glsl */ `
    float h=fract(id*.754877),j=fract(id*.56984),t=st.y,k=fract(id*.3819),b=fract(id*.217);
    float side=idx<106?-cove.z:cove.z;
    float x=side*(3.5+3.8*pow(h,.8)+(idx<106?0.:1.6)),z=-3.6-2.8*j;
    float high=(.7+1.4*k)*smoothstep(2.6,5.5,abs(x));
    float bend=(.12+.4*b)*(side*-.5+.3*sin(.9*clock+x+j*3.)+.25*lean.x);
    vec2 q=vec2(bend*t*t*high,high*t);
    // Two in three have snapped, and hang from the break.
    float at_=.42+.45*fract(id*.61),over=max(0.,t-at_)*high;
    if(idx%3!=0){
      float a=(1.7+1.1*b)*(k>.5?1.:-1.);
      q=vec2(bend*at_*at_*high,high*at_)*(t>at_?1.:0.)+q*(t>at_?0.:1.)+over*vec2(sin(a),cos(a))+vec2(0.,.05*sin(1.3*clock+id)*over);
    }
    p=vec3(x+q.x,-.1+q.y,z);
    float w_=(.011+.017*k)*(1.-.8*t*t)+.002;
    p.x+=(st.x-.5)*2.*w_;
    paint=mix(vec3(.008,.008,.011),vec3(.03,.022,.02),t);
  `,
    {
      code: 'uniform vec4 cove;',
      order: 8,
      fragmentCode: light,
      fragment: /* glsl */ `
      vec3 c=paint*mix(.45,1.2,day_.x);
      c+=vec3(.9,.25,.06)*.03*day_.x*st.y;
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
