import * as T from 'three';
import { batch, scatter, sheet } from './stage.js';
import { normals } from './ocean.js';
import { land } from './pond-tale.js';
import { writtenGLSL } from './pond-words.js';

const { half, lip, rise, step } = land;
const f = (x) => x.toFixed(3);

// Two ponds, one above the other, and the stream and the falls between them.
export const placeGLSL = /* glsl */ `
uniform vec4 mark,scene;
uniform vec4 drops[10],crash[2];
const float R=${f(half)},LIP=${f(lip)},RISE=${f(rise)},STEP=${f(step)};
// mark: angle, how closed, handedness, now. scene: hour, moon, level, trigrams.
float surf(float y){return y>LIP?RISE:0.;}
vec2 home(vec2 p){return vec2(p.x,p.y>LIP?p.y-STEP:p.y);}
vec2 track(vec2 p){return vec2(p.x,p.y+scene.z*STEP)+salt;}
float bank(float y){float n=y/7.1;return mix(3.2,8.1,exp(-n*n*n*n));}
// Everything has two lights, for the hour of the day.
vec3 lamp(float hour){return mix(vec3(1.32,1.13,.82),vec3(.5,.72,1.18),hour);}
vec3 airy(float hour){return mix(vec3(.24,.4,.42),vec3(.05,.1,.21),hour);}
const vec3 above=vec3(-.46,.52,.72);
// Around the sign there is day on the side of the black fish.
float hourAt(vec2 p){
  vec2 q=home(p);
  float d=dot(q,vec2(cos(mark.x),sin(mark.x)))*mark.z;
  return mix(scene.x,smoothstep(-1.7,1.7,d),.92*mark.y);
}
vec3 deepAt(float hour){return mix(vec3(.013,.2,.18)+.05*dye[0],vec3(.004,.026,.05)+.016*dye[0],hour);}
// Under water the light goes, and the color with it.
vec3 sunk(vec3 c,vec3 at,float hour){
  float d=max(0.,surf(at.y)-at.z);
  return mix(c,deepAt(hour)*1.2,1.-exp(-.42*d));
}
`;

const strip = () => {
  const rows = [[-16, 0]];
  for (let y = -12; y < lip; y += 4) rows.push([y, 0]);
  rows.push(
    [lip, 0],
    [lip + 0.12, 1.6],
    [lip + 0.3, rise - 0.7],
    [lip + 0.62, rise - 0.16],
    [lip + 1.2, rise],
  );
  for (let y = lip + 4; y < lip + 30; y += 4) rows.push([y, rise]);
  const at = [],
    uv = [],
    index = [];
  rows.forEach(([y, z], i) => {
    at.push(-17, y, z, 17, y, z);
    uv.push(0, i, 1, i);
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i + 1, 2 * i - 2, 2 * i + 1, 2 * i);
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
};

const waves = /* glsl */ `
${placeGLSL}
uniform float glass; // how still the water lies, before a great moment
uniform vec2 moon; // how far its reflection has drifted into place, and from which way
uniform vec2 thin; // which splashes are only spray
// How fast the water goes here: still in the ponds, quick in the stream.
float haste(float y){return smoothstep(3.6,8.6,abs(y));}
float shoreAt(vec2 h,vec2 q){return bank(h.y)-abs(h.x)+1.5*(noise(q*.62)-.5)+.5*(noise(q*2.1+9.)-.5);}
// Rings run out from everything that touches the surface.
vec2 rings(vec2 p){
  vec2 sum=vec2(0.);
  for(int i=0;i<10;i++){
    float age=mark.w-drops[i].z;
    if(age<0.||age>4.)continue;
    vec2 d=p-drops[i].xy;
    float r=length(d),x=r-1.25*age-.1;
    if(abs(x)>.9)continue;
    sum+=d/max(r,.05)*drops[i].w*sin(11.*x)*exp(-7.*x*x)*exp(-.95*age)*smoothstep(0.,.25,r);
  }
  return sum;
}
`;

export function water(w) {
  const geometry = strip();
  // The bed, the depth and the banks. The fish are drawn over it.
  batch(w, geometry, 1, '', {
    order: -50,
    fragmentCode: waves + writtenGLSL,
    material: { depthWrite: false },
    fragment: /* glsl */ `
    vec2 p=at.xy,h=home(p),q=track(p);
    float hour=hourAt(p);
    bool wall=at.z>.02&&at.z<RISE-.02;
    vec3 sun=lamp(hour),c;
    if(wall){
      // Water falls in strands which tear and join.
      float t=clock*2.1,v=at.z;
      float bend=q.x+.12*noise(vec2(q.x*2.,v*.8+t));
      float strand=noise(vec2(bend*5.5,v*.55+t*1.6));
      float fine=noise(vec2(bend*23.,v*1.1+t*2.7));
      float white=smoothstep(.28,.9,strand*.7+.42*fine+.12*mass.x);
      c=mix(deepAt(hour)*1.9+.05*sun,sun*vec3(.72,.84,.86),white);
      c*=.62+.5*smoothstep(0.,RISE,v);
      float side=bank(13.)-abs(p.x)+.5*(noise(vec2(q.x*2.,v*2.))-.5);
      // Beside it a wet cliff in broken courses, with moss on the ledges.
      vec2 r=vec2(q.x*1.9,v*1.1+1.1*noise(vec2(q.x*.9,3.)));
      float crag=fbm(r),lit=fbm(r+vec2(-.07,.12))-crag,ledge=fract(r.y+.8*crag);
      vec3 rock=mix(vec3(.05,.058,.062),vec3(.17,.17,.16),crag)*(.45+.6*ledge)*(1.+5.*lit);
      rock=mix(rock,mix(vec3(.03,.065,.012),vec3(.11,.17,.03),noise(q*21.+v*17.)),smoothstep(.55,.85,ledge+.5*(noise(r*4.)-.5)));
      rock*=sun*.8+airy(hour);
      c=mix(rock,c,smoothstep(-.1,.12,side));
    }else{
      float s=shoreAt(h,q);
      if(s>-.05){
        float fast=haste(h.y);
        vec4 drift=fieldAt(neuralA,field3,8,q*.42+.06*swift);
        float t=.14*swift;
        // Caustics lie still in the pond and are drawn out by the stream.
        float net=0.;
        if(fast<1.){
          vec2 a=q*.95+.22*drift.xy;
          float g1=fbm(a+vec2(t,-.6*t)),g2=fbm(a.yx*1.17-vec2(.7*t,t)+.2*drift.zw);
          net=(bell((19.+5.*punch.z)*(g1-.49))*.62+bell(24.*(g2-.49+.03*inflect.x))*.5)*(1.-fast);
        }
        if(fast>0.){
          float go=1.9*clock;
          float g=fbm(vec2(q.x*1.9+.3*drift.x,q.y*.42+go*.6));
          net+=bell(13.*(g-.49))*.55*fast;
        }
        // Round a title the net is the one with the writing in it.
        float hush=0.,word=0.;
        if(wordsTake.z>0.){
          vec3 g=gathered(p);
          net=mix(net,1.75*g.x,g.y);
          hush=g.z;
          word=g.y;
        }
        float deepness=smoothstep(.1,2.4,s);
        vec3 bed=mix(vec3(.3,.27,.17),vec3(.12,.2,.15),noise(q*1.7));
        vec2 cell=q*3.1;
        float stone=noise(cell)*.6+noise(cell*2.3+4.)*.4;
        bed*=.45+1.1*smoothstep(.25,.75,stone)*(.6+.8*noise(cell*5.));
        float mottled=.72+.56*fbm(q*.45+.11*drift.xy);
        c=mix(bed*(.4*sun+.4*airy(hour)),deepAt(hour)*mottled,.45+.5*deepness);
        // Round a title the water lies deep and still, by day as by night, and
        // the word has one light from its first letter to its last.
        c=mix(c,vec3(.004,.036,.05)*mottled,.72*hush);
        vec3 shine=mix(sun*mix(vec3(.1,.46,.38),vec3(.08,.2,.26),hour)*(.45+.55*deepness),vec3(.15,.52,.45),word);
        c+=shine*net*(.3+.3*mass.z+.3*lightLevel.y);
        c*=mix(1.,.62,smoothstep(5.,9.,length(h*vec2(.8,1.1)))*(1.-fast));
        // Contact with the bank.
        c*=.55+.45*smoothstep(0.,.5,s);
        c+=sun*.2*bell((s-.06-.05*sin(1.3*clock+6.*noise(q*1.3)))*26.);
        // The sign shines into the water around it.
        float r=length(h);
        c+=mark.y*(1.-hour*.7)*vec3(.5,.62,.42)*.3*exp(-2.2*max(0.,r-R))*step(p.y,LIP);
      }
      if(s<.06){
        // Moss, worn to gravel at the water.
        float bump=fbm(q*2.1),near=smoothstep(0.,-.7,s);
        float slope=fbm(q*2.1+vec2(-.09,.1))-bump;
        float tuft=noise(q*19.),tuft2=noise(q*19.+vec2(-.5,.6));
        vec3 moss=mix(vec3(.035,.075,.014),vec3(.14,.2,.035),smoothstep(.3,.75,bump)+.4*(tuft-.5));
        moss*=.8+1.1*(tuft2-tuft);
        vec2 g=q*5.2,cell=floor(g);
        float best=9.,tone=0.;
        for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
          vec2 o=cell+vec2(i,j);
          vec2 d=o+.2+.6*vec2(hash21(o),hash21(o+37.))-g;
          float k=dot(d,d);
          if(k<best){best=k;tone=hash21(o+71.);}
        }
        vec3 gravel=mix(vec3(.12,.12,.11),vec3(.3,.27,.22),tone)*(1.25-1.7*best);
        vec3 ground=mix(gravel*(.35+.65*smoothstep(-.02,-.2,s)),moss,near*smoothstep(-.35,.2,bump-.55+near*.5));
        ground*=sun*(1.05+4.4*slope)+airy(hour)*.8;
        ground*=.42+.58*smoothstep(-3.4,-.2,s)*1.;
        c=mix(ground,c,smoothstep(-.03,.05,s));
      }
    }
    gl_FragColor=vec4(max(c,vec3(0.)),1.);
  `,
  });
  // The skin of the water, over the fish: light, rings, foam and the moon.
  batch(w, geometry, 1, '', {
    order: 3,
    fragmentCode: waves + writtenGLSL,
    material: { transparent: true, depthWrite: false, premultipliedAlpha: true },
    fragment: /* glsl */ `
    vec2 p=at.xy,h=home(p),q=track(p);
    if(at.z>.02&&at.z<RISE-.02)discard;
    float s=shoreAt(h,q);
    if(s<0.)discard;
    float hour=hourAt(p),fast=haste(h.y);
    vec3 sun=lamp(hour),c=vec3(0.);
    float cover=0.;
    vec2 ring=rings(p)*(1.-glass);
    vec4 sway=fieldAt(neuralB,field3,8,q*.8+vec2(.1,.13)*swift);
    float inside=step(p.y,LIP)*mark.y*smoothstep(R+.05,R-.05,length(h));
    // Each ring has a bright face and a dark one.
    float face=dot(ring,normalize(vec2(-.6,.8)));
    c+=sun*vec3(.62,.86,.84)*sq(max(0.,face))*1.15*(1.-.5*inside);
    cover+=.32*sat(-face)*(1.-.5*inside);
    vec2 lean=(.05*sway.xy+.09*ring)*(1.-.9*glass);
    float ripple=fbm(q*vec2(1.5,2.6)+vec2(.17,-.21)*swift+lean*3.);
    float skin=bell(26.*(ripple-.53));
    // Round a title they are the threads with the writing in them.
    vec3 lamp_=sun;
    if(wordsTake.z>0.){
      vec3 g=gathered(p);
      skin=mix(skin,2.1*g.x,g.y);
      lamp_=mix(sun,vec3(.9,.95,1.),g.y);
    }
    c+=lamp_*vec3(.4,.66,.62)*skin*(.16+.2*mass.z)*(1.-.85*inside)*(1.-.6*fast)*(1.-.85*glass);
    if(scene.y>0.||moon.x>0.){
      // The moon lies on the water. The dragon takes it for a pearl.
      vec2 m=h+.7*lean+.05*(vec2(noise(h*4.+clock),noise(h*4.+9.-clock))-.5);
      float r=length(m),hit=0.;
      for(int i=0;i<2;i++){float a=mark.w-crash[i].w;hit=max(hit,step(0.,a)*exp(-.9*a)*step(length(home(crash[i].xy)),2.));}
      m+=hit*.5*vec2(sin(7.*m.y+5.*clock),cos(6.*m.x-4.*clock));
      r=mix(r,length(m),step(.01,hit));
      // It rides down the current from out of the picture, round and whole, its rim
      // trembling in the running water until it comes to rest, and goes on the same way.
      float go=1.-moon.x;
      vec2 piece=m;
      piece.y-=12.*moon.y*go*go;
      piece+=go*vec2(.06*sin(5.3*m.y+3.*clock)+.03*sin(11.*m.y-5.*clock),.04*sin(5.1*m.x+2.3*clock));
      piece.y/=1.+.08*go;
      float disc=smoothstep(1.05+.03*go,.97-.03*go,length(piece))*step(.001,moon.x);
      disc*=1.-.2*go*smoothstep(.5,.8,noise(vec2(m.x*1.6,m.y*5.5+2.*clock)));
      r=mix(length(piece),r,smoothstep(.85,1.,moon.x));
      float seas=fbm(piece*1.5+3.);
      vec3 pearl=mix(vec3(.42,.54,.74),vec3(1.12,1.08,.98),smoothstep(.33,.56,seas))*(1.-.35*r*r);
      disc*=mix(.75,1.,moon.x);
      c=mix(c,pearl*(.62+.25*lightLevel.x),disc);
      cover=max(cover,disc);
      c+=vec3(.32,.5,.8)*sq(moon.x)*(.34*exp(-1.1*max(0.,r-1.))+.2*bell((r-1.02)*7.))*(1.-disc);
      // Its light breaks up on the ripples further out.
      float shard=bell(9.*(ripple-.5))*exp(-.24*r*r);
      c+=vec3(.6,.78,1.)*shard*.3*moon.x*(1.-disc);
      // Stars, held by the still water.
      vec2 cell=floor(q*2.4),d=fract(q*2.4+lean*.7)-.5-.7*(vec2(hash21(cell),hash21(cell+19.))-.5);
      float star=step(.72,hash21(cell+5.))*bell(length(d)*22.)*(.4+.6*sin(1.7*clock+40.*hash21(cell+3.)));
      c+=vec3(.8,.9,1.)*max(0.,star)*1.5*scene.y*(1.-disc)*(1.-fast);
    }
    // Foam: long threads in the stream, a boil under the falls.
    if(fast>0.||p.y>LIP-4.&&p.y<LIP){
      float go=2.6*clock;
      float thread=fbm(vec2(q.x*3.2+.5*sway.x,q.y*.55+go*.55));
      float froth=.62*smoothstep(.55,.72,thread)*fast;
      float foot=p.y<LIP?smoothstep(LIP-3.1,LIP-.1,p.y):0.;
      float boil=fbm(q*2.3+vec2(.35*sin(clock),1.5*clock));
      froth=max(froth,smoothstep(.95-.95*foot,1.2-.8*foot,boil+.25*mass.x*foot));
      // A bright thin edge where it goes over.
      float over=p.y>LIP?smoothstep(LIP+2.4,LIP+.8,p.y):0.;
      froth=max(froth,over*smoothstep(.3,.7,noise(vec2(q.x*6.,q.y*.8+go))));
      vec3 white=sun*vec3(.72,.82,.82)*(.65+.5*boil);
      c=mix(c,white,froth);
      cover=max(cover,.9*froth);
    }
    // Where something fell in, the water stands up white.
    for(int i=0;i<2;i++){
      float a=mark.w-crash[i].w;
      if(a<0.||a>3.5)continue;
      float r=length(p-crash[i].xy),edge=.25+1.6*(1.-exp(-1.5*a));
      float ragged=fbm(q*3.4+vec2(a,-a))-.5;
      float k=bell((r-edge+ragged)*2.4)+.8*smoothstep(edge+.1,.0,r+ragged)*exp(-1.1*a);
      k=sat(k*1.4)*exp(-.95*a)*smoothstep(.2,.55,ragged+.5+.5*exp(-a));
      // A thin crown with holes in it.
      if(thin[i]>0.)k=mix(k,.8*bell((r-edge+ragged)*6.)*exp(-1.3*a)*smoothstep(-.1,.25,noise(q*9.)-.4),thin[i]);
      c=mix(c,sun*vec3(.8,.92,.95),k);
      cover=max(cover,k);
    }
    c*=smoothstep(0.,.3,s);
    gl_FragColor=vec4(max(c,vec3(0.)),sat(cover));
  `,
  });
}

// Boulders along both banks, on the sills of the falls and in the stream.
export function stones(w) {
  batch(
    w,
    new T.SphereGeometry(1, 40, 24),
    128,
    /* glsl */ `
    float upper=floor(id/64.),k=mod(id,64.);
    readFields(int(k));
    float side=mod(k,2.)*2.-1.,g=fract(k*.6180339+.31*A.x),y,x,size_;
    if(k<30.){
      y=-10.4+23.*(floor(k*.5)+.5+.5*B.y)/15.;
      x=side*(bank(y)+.25+.5*C.x);
      size_=.34+.62*g*g+.12*A.z;
    }else if(k<36.){
      // Shoulders of the falls.
      y=LIP-.1-.75*floor((k-30.)*.5)+.3*A.y;
      x=side*(bank(13.)+.25+.33*floor((k-30.)*.5)+.2*C.x);
      size_=1.15+.3*B.x;
    }else if(k<42.){
      y=6.4+1.05*(k-36.);
      x=side*(1.7+.8*g);
      size_=.24+.2*g;
    }else{
      // Along the top of the cliff and its foot.
      float n=floor((k-42.)*.5),row=mod(n,2.);
      x=side*(bank(13.)+1.+.62*n+.2*C.x);
      y=LIP+mix(-.35,.5,row)+.15*A.y;
      size_=.62+.4*g;
    }
    vec3 q=normalize(position),e=normalize(cross(q,vec3(.31,.2,.93)));
    float a=k*2.4+salt;
    vec3 form=size_*vec3(1.12+.2*A.w,.86,.62);
    vec3 q1=normalize(q+.06*e),q2=normalize(q+.06*cross(q,e));
    q*=lump(q,a)*form;q1*=lump(q1,a)*form;q2*=lump(q2,a)*form;
    nor=normalize(cross(q1-q,q2-q));
    q.xy=turn(a)*q.xy;nor.xy=turn(a)*nor.xy;
    y+=upper*STEP;
    p=q+vec3(x,y,surf(y)+.02*size_);
    paint=vec3(a,size_,q.z/size_);
  `,
    {
      order: 4,
      code:
        'varying vec3 nor;' +
        placeGLSL +
        'float lump(vec3 q,float a){return .75+.42*noise(q.xy*1.7+a)+.34*noise(q.yz*2.2+1.7*a)+.1*noise(q.xz*6.+a);}',
      fragmentCode: 'varying vec3 nor;' + placeGLSL,
      fragment: /* glsl */ `
      vec3 n=normalize(nor);
      vec2 q=home(at.xy)*2.1+paint.x;
      float grain=fbm(q*3.+at.z*2.),fine=noise(q*17.);
      float hour=hourAt(at.xy),up=at.z-surf(at.y);
      n=normalize(n+.55*vec3(grain-.5,fbm(q*3.+7.)-.5,0.));
      vec3 c=mix(vec3(.13,.145,.15),vec3(.34,.33,.3),grain)*(.8+.4*fine);
      float moss=smoothstep(.42,.62,noise(q*1.3)*.6+.5*n.z-.12+.3*(fine-.5))*smoothstep(.08,.3,up);
      c=mix(c,mix(vec3(.05,.1,.018),vec3(.17,.25,.045),fine),moss);
      // A dark wet band, and a thin bright line at the water.
      c*=mix(.32,1.,smoothstep(.02,.16,up+.04*(grain-.5)));
      vec3 sun=lamp(hour);
      float key=sat(dot(n,normalize(above)));
      c*=sun*(key*1.5+.06)+airy(hour)*(.5+.5*n.z);
      vec3 v=normalize(cameraPosition-at);
      c+=sun*pow(sat(dot(n,normalize(v+normalize(above)))),30.)*.3*(1.-moss);
      c+=sun*.35*bell((up-.02)*32.)*(.4+.6*fine);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}

const pad = /* glsl */ `
${placeGLSL}
vec3 mooring(float i,float upper){
  float k=mod(i,4.);
  vec2 pivot=vec2(k<2.?-1.:1.,k==0.||k==3.?1.:-1.)*vec2(5.35,2.75);
  float f=ceil(i*.249);
  if(i==0.||i==2.)pivot*=vec2(.93,.92);
  else {
    if(k==1.||k==3.)pivot*=vec2(1.16,1.1);
    pivot+=turn(f*2.49+2.9*k+.12*salt)*vec2(.78+.15*f,0.);
  }
  pivot+=.16*A.xy+.062*vec2(sin(.56*swift+i),cos(.37*swift+i));
  // They make room for the sign.
  pivot*=1.+.1*mark.y*(1.-upper);
  return vec3(pivot+vec2(0.,upper*STEP),upper*RISE+.03+.02*f);
}
`;
export function lilies(w) {
  for (const dark of [true, false])
    sheet(
      w,
      42,
      58,
      dark ? 1 : 12,
      /* glsl */ `
      float upper=floor(id/21.),n=mod(id,21.);
      readFields(int(n));
      float theta=tau*(.02+.94*st.x);
      float r=st.y*(.68+.2*B.w+.13*A.z+.13*sin(n*11.27));
      r*=1.+.045*sin(6.*theta+B.x)+.024*cos(13.*theta);
      float a=theta+n*1.68+.23*D.y+.08*sin(.85*swift+n);
      p=mooring(n,upper)+vec3(vec2(cos(a),sin(a))*r,.051*r*r+.031*r*cos(6.*theta));
      ${dark ? 'p+=vec3(.16,-.2,-.04);' : ''}
      paint=vec3(A.w,B.y,D.w);
    `,
      {
        code: pad,
        order: dark ? 3.5 : 5,
        fragmentCode: placeGLSL,
        material: dark ? { transparent: true, depthWrite: false } : {},
        fragment: dark
          ? 'gl_FragColor=vec4(0.,.008,.012,.5*smoothstep(1.,.8,st.y));'
          : /* glsl */ `
      float a=tau*(.02+.94*st.x),r=st.y,hour=hourAt(at.xy);
      float streak=abs(sin(a*7.+.53*sin(3.*r)));
      float vein=bell(12.*streak*r);
      float hairs=bell(12.*sin(a*24.+2.3*r));
      float speckle=noise(home(at.xy)*76.);
      vec3 c=mix(vec3(.02,.1,.035),mix(vec3(.13,.32,.06),dye[1]*.5,.3),sat(.16+.3*paint.x+.09*speckle+.24*vein+.07*hairs+.25*r));
      c*=.5+.6*sq(r)+.36*noise(home(at.xy)*2.3+salt)+.17*mass.z;
      c=mix(c,vec3(.3,.12,.03),.5*smoothstep(.86,1.,r)*smoothstep(.4,.8,noise(vec2(a*2.,paint.x*9.))));
      c+=vec3(.14,.17,.05)*bell(35.*(r-.985));
      gl_FragColor=vec4(c*(lamp(hour)*1.15+airy(hour)),1.);
    `,
      },
    );
  sheet(
    w,
    4 * 28,
    12,
    9,
    /* glsl */ `
    float upper=floor(id/56.),n=mod(id,56.);
    readFields(int(n));
    float flower=2.*floor(n/28.);
    float petal=mod(n,28.),layer=floor(petal/10.);
    float theta=petal*2.4+salt;
    float grant=beat(int(n));
    float length=.66-.13*layer+.048*E.x;
    float halfWidth=.134+.021*F.w;
    readFields(int(flower));
    float t=st.x,s=st.y*2.-1.;
    float spread=sin(pi*pow(t,.87));
    float fold=partAt(2.,.26*t+.19*layer,theta/tau);
    float r=length*(.039+t)*(.89+.16*grant+.12*punch.y-.32*t*fold);
    vec2 q=turn(theta)*vec2(r,halfWidth*spread*s);
    float cup=(.21+.38*fold)*sq(t)+.081*sq(s)*spread+.13*layer+.028*grant;
    p=mooring(flower,upper)+vec3(q,.099+cup);
    paint=vec3(layer,grant,F.w);
  `,
    {
      code: pad,
      order: 5,
      fragmentCode: normals + placeGLSL,
      fragment: /* glsl */ `
    float hour=hourAt(at.xy);
    float fold=.62+.52*sat(dot(viewNormal(at),normalize(above)));
    float v=abs(st.y-.5)*2.;
    vec3 petal=mix(vec3(.95,.34,.42),vec3(1.,.86,.8),smoothstep(.1,1.1,st.x+.19*v));
    petal=mix(petal,dye[2],.2);
    petal*=fold*(.61+.23*paint.y+.081*cos(45.*st.y+st.x)+.069*paint.x);
    gl_FragColor=vec4(petal*(lamp(hour)*.85+airy(hour)),1.);
  `,
    },
  );
}

// Petals ride the surface. The stream takes them, the falls throw them down.
export function petals(w) {
  sheet(
    w,
    110,
    4,
    4,
    /* glsl */ `
    float upper=mod(id,2.),pair=floor(id/2.);
    readFields(int(pair));
    float lane=fract(pair*.61803),t=fract(pair*.7548+.0131*travel+.012*clock*(1.+.4*B.z));
    float y=11.6-22.*t;
    float x=(lane*2.-1.)*(bank(y)-.7)+.35*A.x+.3*sin(.4*swift+pair);
    vec2 q=(st-.5)*vec2(.2,.13);
    q.y*=1.-.5*st.x;
    float a=pair*2.4+.5*sin(.3*clock+pair)+2.*C.x;
    p=vec3(x,y+upper*STEP,upper*RISE+.035+.5*dot(q,q)*8.);
    p.xy+=turn(a)*q;
    // The sign keeps its water clear.
    vec2 h=home(p.xy);
    float r=length(h),k=mark.y*(1.-upper)*step(r,4.)*(1.-smoothstep(3.,4.,r));
    p.xy+=h/max(r,.1)*k*2.4;
    alpha=smoothstep(0.,.05,t)*smoothstep(1.,.95,t)*(1.-.9*k);
    paint=vec3(C.y,lightBand(int(pair)),fract(pair*.37));
  `,
    {
      code: placeGLSL,
      order: 5,
      material: { transparent: true, depthWrite: false },
      fragmentCode: placeGLSL,
      fragment: /* glsl */ `
      vec2 q=st*2.-1.;
      float edge=length(q*vec2(1.,1.))-.95+.22*smoothstep(.5,1.,q.x)*(1.-abs(q.y)*3.);
      float hour=hourAt(at.xy);
      vec3 c=mix(vec3(1.,.55,.62),vec3(1.,.88,.86),sat(st.x+.3*paint.x));
      c*=(.75+.25*q.y)*(lamp(hour)*.8+airy(hour));
      gl_FragColor=vec4(c,alpha*smoothstep(.06,-.06,edge));
    `,
    },
  );
}

// Spray at the foot of the falls, and from whatever jumps or dives.
export function spray(w) {
  scatter(
    w,
    46,
    /* glsl */ `
    float t=fract(id*.618+.16*clock*(.8+.3*A.x));
    p=vec3(6.*(fract(id*.7548)-.5),LIP-.5-1.4*t-.8*fract(id*.37),.1+2.2*t);
    size=.7+1.2*t;
    paint=lamp(scene.x)*vec3(.7,.82,.85);
    alpha=.17*sin(pi*t)*(.7+.6*mass.x);
  `,
    {
      glow: false,
      order: 9,
      code: placeGLSL,
      fragment: 'float k=max(0.,1.-dot(st,st));gl_FragColor=vec4(paint,alpha*k*k);',
    },
  );
  scatter(
    w,
    900,
    /* glsl */ `
    int k=idx%2;
    float age=mark.w-crash[k].w;
    if(age<0.||age>2.2){size=0.;alpha=0.;p=vec3(0.,0.,-99.);}
    else{
      float r=fract(id*.61803),a=id*2.39996,h=fract(id*.7548);
      vec3 v=vec3((.5+1.9*r)*cos(a),(.5+1.9*r)*sin(a),2.6+4.6*h*(1.-.5*r));
      p=crash[k].xyz+vec3(.2*cos(a),.2*sin(a),0.)+v*age-vec3(0.,0.,4.4*age*age);
      float up=p.z-crash[k].z;
      size=(.017+.034*fract(id*.37)*(1.-r))*(1.+.4*F.x);
      paint=lamp(scene.x)*vec3(.9,1.,1.)*(.7+.6*h);
      alpha=.9*step(0.,up)*smoothstep(2.2,1.2,age);
    }
  `,
    {
      points: true,
      glow: false,
      order: 12,
      code: placeGLSL,
      fragment:
        'float r=dot(st,st);gl_FragColor=vec4(paint*(.55+.8*max(0.,1.-2.5*length(st-vec2(-.25,-.3)))),alpha*(1.-smoothstep(.5,1.,r)));',
    },
  );
}
