import * as T from 'three';
import { mirror } from './mirror.js';
import { backdrop, batch, scatter, sheet } from './stage.js';
import { emberGLSL, wingGLSL } from './starling-flock.js';
import { contactGLSL } from './contact.js';

// One evening light for the sky and for all that stands under it.
const light = /* glsl */ `
  uniform float glow_;
  uniform vec4 sunAt,day_,lamp_,core_,cove,ember_; // day_: how light, how much sun, dawn, how still the lake
  float bearing(vec3 ray){return acos(clamp(dot(ray,normalize(sunAt.xyz-cameraPosition)),-1.,1.));}
  vec3 air(vec3 ray){
    float up=max(ray.y,0.),far=bearing(ray);
    vec3 day=mix(dye[2]*vec3(1.02,.74,.56),dye[1],smoothstep(0.,.2,up));
    day=mix(day,dye[0],smoothstep(.12,.52,up));
    // Morning is cooler and clearer than the evening was.
    day=mix(day,day*vec3(.86,1.02,1.16)+vec3(.0,.02,.04),day_.z);
    day+=vec3(.75,.3,.08)*day_.y*(.55*exp(-far*7.)+.3*exp(-far*2.6));
    vec3 night=mix(vec3(.075,.15,.21),vec3(.02,.035,.1),smoothstep(0.,.24,up));
    night=mix(night,vec3(.008,.012,.045),smoothstep(.2,.6,up));
    return mix(night,day,day_.x);
  }
  // Seen through a mile of it, everything takes the color of the air.
  vec3 haze(vec3 c,vec3 p,float amount){
    vec3 to=p-cameraPosition;
    vec3 ray=normalize(vec3(to.x,.02*length(to.xz),to.z));
    return mix(c,air(ray),amount);
  }
  vec3 daylight(vec3 base,vec3 n,vec3 p){
    vec3 to=normalize(sunAt.xyz-p),eye=normalize(cameraPosition-p);
    n*=dot(n,eye)<0.?-1.:1.;
    vec3 c=base*mix(vec3(.045,.06,.11),dye[1]*.3+vec3(.05,.05,.09),day_.x)*(.75+.25*n.y);
    c+=base*vec3(1.,.55,.25)*day_.x*(.7*sat(dot(n,to)*.8+.2)+.8*pow(1.-sat(dot(n,eye)),3.)*sat(dot(-eye,to)));
    vec3 lamp=lamp_.xyz-p;
    c+=base*vec3(1.,.55,.2)*(1.-day_.x)*ember_.w*sat(dot(n,normalize(lamp))+.3)*3./(2.+dot(lamp,lamp));
    // Wings of light on both sides.
    c+=base*vec3(1.,.5,.38)*.5*glow_*(1.-day_.x);
    vec3 core=core_.xyz-p;
    return c+base*vec3(1.,.45,.12)*core_.w*14./(30.+dot(core,core));
  }
  vec3 facet(vec3 p){return normalize(cross(dFdx(p),dFdy(p))+vec3(0.,1e-7,0.));}
`;

export function lake(w, cove, before) {
  backdrop(
    w,
    /* glsl */ `
    ${light}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 c=air(ray);
      float up=max(ray.y,0.),far=bearing(ray),night=1.-day_.x;
      vec2 q=vec2(ray.x/max(.2,-ray.z),up)*74.,cell=floor(q);
      float h=hash21(cell+salt);
      vec2 f=fract(q)-.5-.5*(vec2(fract(h*12.4),fract(h*43.2))-.5);
      float star=smoothstep(.86,1.,h)*exp(-dot(f,f)*mix(260.,90.,smoothstep(.98,1.,h)));
      c+=vec3(.85,.9,1.)*star*(.75+.35*sin(clock*1.7+60.*h))*night*smoothstep(.03,.2,up)*1.3;
      // Streets of cloud that run to the horizon, lit from below.
      vec2 k=vec2(ray.x,-ray.z)/(up+.085);
      k=k*vec2(1.05,.8)+vec2(.012*clock+salt,-.01*clock);
      vec4 warp=fieldAt(neuralA,field3,8,k*.4);
      float body=fbm(k+.45*warp.xz+vec2(.1*lean.y,.1*mass.x));
      float thick=smoothstep(.47,.78,body)*smoothstep(.03,.12,up);
      float under=fbm(k*2.1+warp.yx*.4+vec2(.35,.1));
      vec3 dark=mix(vec3(.018,.026,.06),mix(dye[0]*.62,dye[1]*.75,.35),day_.x);
      vec3 lit_=mix(vec3(.05,.08,.13),dye[2]*1.05+vec3(.25,.08,0.)*exp(-far*3.),day_.x);
      vec3 cloud=mix(lit_,dark,sat(1.5*thick-.75*under+.25*smoothstep(.1,.6,up)));
      c=mix(c,cloud,thick*.86);
      return c;
    }`,
  );
  // The sun is a thing among things here: a whale can get at it.
  sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    vec3 to=normalize(cameraPosition-sunAt.xyz),side=normalize(cross(vec3(0.,1.,0.),to)),up=cross(to,side);
    st=st*2.-1.;
    // Patted, it gives: flatter toward the paw, wider across.
    vec2 n_=squash_.xy,m_=vec2(-n_.y,n_.x);
    vec2 v_=st-squash_.z*dot(st,n_)*n_+.6*squash_.z*dot(st,m_)*m_;
    p=sunAt.xyz+(side*v_.x+up*v_.y)*sunAt.w*1.03*(day_.y>.01?1.:0.);
  `,
    {
      code: 'uniform vec4 sunAt,day_;uniform vec3 squash_;',
      order: -40,
      material: { transparent: true, depthWrite: false },
      fragmentCode: light + 'uniform vec4 eye_;',
      fragment: /* glsl */ `
      if(at.y<0.)discard;
      float r=length(st)*1.03;
      vec3 c=mix(vec3(1.5,1.12,.6),vec3(1.35,.6,.2),smoothstep(.2,1.,r)*.7+.3*smoothstep(6.,0.,at.y));
      // As an iris it has rays and a darker rim.
      float around=atan(st.y,st.x),ray_=noise(vec2(around*13.,r*3.))*.6+noise(vec2(around*31.+4.,r*2.))*.4;
      vec3 iris=mix(vec3(1.7,1.,.32),vec3(1.05,.3,.05),smoothstep(.45,1.,r+.35*(ray_-.5)))*(.62+.75*ray_);
      iris*=1.-.55*smoothstep(.84,1.,r);
      vec2 black=st*1.03*sunAt.w-vec2(eye_.y*1.15,-sunAt.y);
      iris*=1.-.93*smoothstep(1.62,1.3,length(black));
      c=mix(c,iris,eye_.w);
      // Thin bars of cloud lie across it.
      float bar=fbm(vec2(at.x*.16+.02*clock,at.y*1.9+salt));
      c=mix(c,vec3(1.1,.42,.2),.65*smoothstep(.52,.66,bar)*smoothstep(1.3,-.4,st.y));
      gl_FragColor=vec4(c*(1.+.06*pluck[0]),smoothstep(1.,1.-1.5*fwidth(r),r)*day_.y);
    `,
    },
  );
  // The moon stands where the lighthouse will pass before it.
  sheet(
    w,
    1,
    1,
    1,
    /* glsl */ `
    vec3 to=normalize(cameraPosition-moon_.xyz),side=normalize(cross(vec3(0.,1.,0.),to)),up=cross(to,side);
    st=st*2.-1.;
    p=moon_.xyz+(side*st.x+up*st.y)*moon_.w*1.6;
  `,
    {
      code: 'uniform vec4 moon_;',
      order: -40,
      material: { transparent: true, depthWrite: false },
      fragmentCode: light,
      fragment: /* glsl */ `
      float r=length(st)*1.6,night=smoothstep(.55,.05,day_.x);
      float seas=fbm(st*3.1+2.),fine=fbm(st*11.);
      vec3 c=vec3(.95,.93,.82)*(.55+.5*smoothstep(.62,.35,seas)+.22*(fine-.5))*(1.-.25*r*r);
      float disc=smoothstep(1.,1.-1.5*fwidth(r),r);
      vec3 halo=vec3(.16,.22,.32)*pow(sat(1.6-r)/.6,2.)*(1.-disc);
      gl_FragColor=vec4(mix(halo,c,disc),night*max(disc,.5*pow(sat(1.6-r)/.6,2.)));
    `,
    },
  );
  land(w);
  lighthouse(w);
  trees(w);
  lights(w);
  const water = sheet(w, 1, 1, 1, 'p=vec3((st.x-.5)*620.,0.,8.-430.*(1.-st.y));', {
    order: 1,
    fragmentCode: `${light}
      uniform sampler2D mirrorImage;
      uniform vec2 frame;
      uniform vec4 splash_,rising_;
      uniform float dip_,lakeNow;
      uniform vec4 wake_[2];
      ${contactGLSL}
      // Rings that run out from where something went in or came up.
      float rings(vec2 p,vec4 s){
        if(s.w<=0.)return 0.;
        float d=length((p-s.xz)*vec2(1.,1.25)),front=s.w*5.2;
        return sin(d*2.2-s.w*7.)*exp(-.06*d)*smoothstep(front,front-6.,d)*exp(-.28*s.w);
      }`,
    fragment: /* glsl */ `
      vec3 to=at-cameraPosition;
      float far=length(to);
      vec3 ray=to/far;
      vec2 k=at.xz;
      vec4 warp=fieldAt(neuralA,field2,8,k*.11+.05*swift);
      float a=noise(k*vec2(.55,1.5)+vec2(.3*clock,.5*clock)+.6*warp.xz);
      float b=noise(k*vec2(1.7,4.6)+vec2(-.7*clock,.8*clock)+3.);
      float c=noise(k*vec2(4.6,11.)+vec2(clock,1.1*clock)+7.);
      float near=1./(1.+.035*far);
      vec2 slope=vec2(a-.5+.6*(b-.5),(a-.5)*.7+(b-.5)+.7*(c-.5)*near)*(1.+.8*mass.x+.5*punch.x)*(1.-.88*day_.w);
      float ring=rings(k,splash_)+rings(k,rising_);
      slope+=.55*ring*vec2(.5,1.);
      // The swell from the whale and from under the sun tips the reflections.
      vec3 hit=touched(at,lakeNow);
      float lump=hit.x+hit.y,foam=0.;
      vec3 dx=dFdx(at),dy=dFdy(at);
      float area=dx.x*dy.z-dx.z*dy.x;
      if(abs(area)>1e-7){
        vec2 tip_=vec2(dFdx(lump)*dy.z-dFdy(lump)*dx.z,dFdy(lump)*dx.x-dFdx(lump)*dy.x)/area;
        slope+=clamp(tip_*1.6,-2.,2.);
      }
      // Where its bulk goes through, the lake boils round it: a broken ring of
      // froth at its waterline, with the lake heaving inside and out.
      for(int i=0;i<2;i++){
        vec4 s=wake_[i];
        if(s.w<=0.)continue;
        vec2 e=(k-s.xy)*vec2(.72,.8);
        float d=length(e)/s.z,churn=noise(k*vec2(1.6,2.2)+vec2(3.*clock,-2.*clock))+.5*noise(k*5.+7.*clock);
        float lace=noise(k*vec2(.9,1.5)+vec2(-.6*clock,.9*clock)+float(i)*7.);
        float edge=d+.7*(lace-.5)+.3*(churn-.75);
        foam=max(foam,.75*s.w*bell((edge-1.15)*2.2)*smoothstep(.45,1.05,churn*(.5+lace)));
        slope+=s.w*(churn-.75)*2.5*exp(-d*d*.5);
      }
      vec2 uv=gl_FragCoord.xy*frame;
      vec2 off=slope*vec2(.012,.05)*(.35+.65*smoothstep(4.,40.,far));
      off.y-=.006*smoothstep(60.,10.,far);
      // Waves pull a light on the far side into a long streak.
      vec3 seen=.5*texture2D(mirrorImage,uv+off).rgb
        +.3*texture2D(mirrorImage,uv+off*vec2(1.6,2.1)).rgb+.2*texture2D(mirrorImage,uv+off*vec2(-1.2,-2.4)-vec2(0.,.012*(1.-day_.w))).rgb;
      float graze=pow(1.-sat(-ray.y),5.);
      vec3 deep=mix(vec3(.006,.016,.032),dye[0]*.13+vec3(0.,.012,.02),day_.x);
      vec3 col=mix(deep,seen,mix(.36+.6*graze,.93,day_.w));
      col*=mix(.86+.3*(b-.3)*near+.5*(a-.5),.9+.12*(a-.5),day_.w);
      // Low sun on the faces of the waves.
      vec3 way=sunAt.xyz-at;
      float line=exp(-pow((at.x-mix(cameraPosition.x,sunAt.x,sat(-at.z/43.)))/(1.3+.05*far),2.));
      float glint=smoothstep(.62,.8,.5*b+.5*c+.24*(a-.5));
      col+=vec3(1.4,.75,.28)*day_.y*line*glint*(.55+.8*glintHit.x+.6*lightBand(int(k.y)&7))*smoothstep(-2.,7.,sunAt.y)*(1.-.8*day_.w);
      col+=vec3(.5,.75,.9)*.035*glint*near*(1.-day_.x);
      // What the whale took down with it shines up through the water.
      float d=length((k-core_.xz)*vec2(1.,1.3));
      float sunk=smoothstep(1.5,-6.,core_.y);
      col+=vec3(1.,.42,.09)*core_.w*sunk*(1.1*exp(-.03*d*d)+.35*exp(-.18*d))*(.7+.8*a);
      float up=smoothstep(3.,-4.,sunAt.y)*day_.y,e=length((k-sunAt.xz)*vec2(1.,.8));
      col+=vec3(1.,.5,.14)*up*exp(-.018*e*e)*(.6+.8*a);
      // From the air the lamp looks down on the lake.
      if(dip_>.03)for(int i=0;i<2;i++){
        float s=float(i)*2.-1.,l=lamp_.y/(.012+dip_);
        vec2 e=(k-lamp_.xz-s*l*vec2(cos(lamp_.w),sin(lamp_.w)))*vec2(1.,.6);
        col+=vec3(1.,.62,.24)*exp(-.05*dot(e,e))*(.45+.7*a+glint)*smoothstep(.03,.2,dip_)*ember_.w;
      }
      col+=ring*ring*.12*mix(vec3(.4,.6,.7),vec3(1.,.6,.3),max(core_.w,day_.y));
      col*=1.+clamp(lump*.45,-.3,.5);
      col=mix(col,mix(vec3(.45,.55,.75),vec3(1.5,1.08,.75),day_.x),min(.92,foam));
      col=haze(col,at,smoothstep(26.,80.,far)*.45);
      gl_FragColor=vec4(max(col,0.),1.);
    `,
  });
  water.renderOrder = -30;
  beam(w);
  membranes(w);
  shine(w);
  reeds(w, cove);
  mirror(w, [water], 0, before);
}

// Four ranges, each with mist at its foot.
function land(w) {
  sheet(
    w,
    4,
    220,
    14,
    /* glsl */ `
    float i=id,t=st.y;
    float z=-60.-22.*i-9.*i*i;
    float x=(st.x-.5)*-z*2.5,k=x/-z;
    float n=k*(7.5-1.1*i)+salt+i*5.3;
    float ridge=0.,amp=.55;
    for(int j=0;j<4;j++){ridge+=amp*(1.-abs(2.*noise(vec2(n,salt+float(j)*3.))-1.));n*=2.07;amp*=.46;}
    // The sun keeps a gap to go down in.
    float gap=1.-.62*bell((k-ember_.z/47.)*5.);
    float high=(4.+9.5*i+1.2*i*i)*(.25+.95*ridge*ridge)*gap;
    p=vec3(x,high*t-.05,z+(1.-t)*(4.+6.*i));
    p.z+=2.6*(noise(vec2(n*.35,t*4.))-.5)*t*(1.-t)*4.;
    paint=vec3(i,k,high);
  `,
    {
      code: 'uniform vec4 ember_;',
      order: -20,
      fragmentCode: light,
      fragment: /* glsl */ `
      float i=paint.x,t=st.y;
      vec2 k=vec2(paint.y*34./(1.+.35*i)+i*7.,t*2.6);
      // Gullies fall from the ridge. Light catches one side of each.
      vec2 bent=k+vec2(1.1*noise(k*vec2(.6,1.3)+salt),0.);
      float a=noise(bent*vec2(1.4,.8)),b=noise(bent*vec2(1.4,.8)+vec2(.22,.05));
      float c=noise(bent*vec2(4.6,2.4)),d=noise(bent*vec2(4.6,2.4)+vec2(.25,.06));
      float lean_=(b-a)*2.6+(d-c)*1.2;
      float side=sign(sunAt.x-at.x);
      float sunny=sat(.42+lean_*side*1.7);
      vec3 rock=mix(vec3(.06,.05,.11),vec3(.2,.13,.17),c);
      float snow=smoothstep(.62,.8,t+.24*(a-.5)+.1*c)*step(1.5,i);
      rock=mix(rock,vec3(.62,.6,.72),snow);
      // Woods up to the tree line of the near one.
      rock=mix(rock,vec3(.018,.026,.035)+.03*c,(1.-smoothstep(.3,.75,t+.3*(a-.5)))*step(i,1.5));
      vec3 dusk=rock*mix(vec3(.12,.17,.3),dye[1]*.55+.08,day_.x);
      dusk+=rock*vec3(1.4,.68,.3)*sunny*day_.x*.95;
      float mist=.13+.2*i+.34*(1.-smoothstep(0.,.55,t))*(.7+.5*noise(vec2(k.x*.3+.05*clock,t*3.)));
      gl_FragColor=vec4(haze(dusk,at,sat(mist)),1.);
    `,
    },
  );
}

const rock = /* glsl */ `
  uniform vec4 base_,cove;
  // The islet with the lighthouse and the headland across from it.
  vec3 shoreOf(int one,vec2 q){
    float side=cove.z;
    float r=length(q),a=atan(q.y,q.x);
    float rough=noise(q*2.3+float(one)*7.)+.5*noise(q*5.1);
    float h=(1.-smoothstep(.2,1.,r+.12*sin(3.*a+1.)))*(.7+.55*rough);
    if(one==0)return vec3(base_.x+q.x*5.4,1.35*h-.12,base_.z+q.y*3.4);
    return vec3(side*(24.+q.x*11.),2.6*h-.15,-27.+q.y*9.);
  }
`;
function lighthouse(w) {
  sheet(
    w,
    2,
    64,
    24,
    /* glsl */ `
    float a=tau*st.x;
    p=shoreOf(idx,vec2(cos(a),sin(a))*st.y*1.05);
  `,
    {
      code: rock,
      order: -10,
      fragmentCode: light,
      fragment: /* glsl */ `
      vec3 n=facet(at);
      float grain=fbm(at.xz*3.+at.y*4.);
      vec3 base=mix(vec3(.05,.045,.06),vec3(.24,.2,.2),grain);
      base=mix(base,vec3(.07,.1,.045),smoothstep(.6,.9,n.y)*smoothstep(.35,.8,at.y)*.8);
      base*=.35+.65*smoothstep(-.02,.22,at.y);
      gl_FragColor=vec4(haze(daylight(base,n,at),at,.1),1.);
    `,
    },
  );
  const profile = [
    [0, -3.1],
    [0.12, -2.95],
    [0.34, -2.4],
    [0.62, -1.7],
    [0.86, -0.9],
    [1, -0.2],
    [1.02, 0],
    [0.98, 0.25],
    [0.8, 2.2],
    [0.68, 4.2],
    [0.62, 5.6],
    [0.95, 5.72],
    [0.98, 5.9],
    [0.5, 5.91],
    [0.5, 6.85],
    [0.68, 6.88],
    [0.6, 7.08],
    [0.34, 7.42],
    [0.07, 7.6],
    [0.05, 8.1],
    [0, 8.12],
  ].map(([x, y]) => new T.Vector2(x, y));
  batch(
    w,
    new T.LatheGeometry(profile, 36),
    1,
    'st=vec2(uv.x,p.y);p.xy=turn(fly_.w)*p.xy;p+=vec3(base_.x,.9,base_.z)+fly_.xyz;',
    {
      order: -8,
      code: 'uniform vec4 base_,fly_;',
      fragmentCode: light,
      fragment: /* glsl */ `
    float y=st.y;
    vec3 n=facet(at);
    float band=step(1.45,y)*step(y,2.85)+step(4.25,y)*step(y,5.62);
    vec3 base=mix(vec3(.82,.78,.72),vec3(.52,.05,.05),band);
    base*=.86+.14*noise(vec2(st.x*60.,y*9.));
    // What was in the rock is the hind part of a butterfly.
    if(y<0.){
      float ring=fract(-y*1.45);
      base=mix(vec3(.82,.78,.72),vec3(.52,.05,.05),step(.5,ring))*(.55+.45*smoothstep(0.,.1,min(ring,abs(ring-.5))));
    }
    if(y>5.62)base=vec3(.07,.07,.09);
    if(y>6.86)base=vec3(.42,.05,.05);
    vec3 c=daylight(base,n,at);
    float glass=step(5.92,y)*step(y,6.85);
    float bars=smoothstep(.42,.46,abs(fract(st.x*10.)-.5));
    c=mix(c,mix(vec3(.16,.13,.16),vec3(1.7,1.05,.45)*(1.+.12*pluck[1]),max(ember_.w,.25*day_.x)),glass*(1.-bars));
    // Small windows up the stairs.
    float turn_=fract(st.x*3.+floor(y/1.4)*.37);
    float pane=step(abs(turn_-.5),.045)*step(abs(fract(y/1.4)-.5),.13)*step(.9,y)*step(y,5.2);
    c=mix(c,vec3(1.1,.6,.2),pane*(1.-.6*day_.x));
    gl_FragColor=vec4(haze(c,at,.06),1.);
  `,
    },
  );
  // The keeper's cottage.
  batch(
    w,
    new T.BoxGeometry(1, 1, 1),
    2,
    /* glsl */ `
    vec3 size=idx==0?vec3(2.3,1.15,1.5):vec3(2.6,.85,1.8);
    if(idx==1&&p.y>0.)p.z*=.02;
    alpha=idx==0&&abs(position.z)>.49?1.:0.;
    p=vec3(base_.x+sign(base_.x)*-2.35,idx==0?1.25:2.22,base_.z+.25)+p*size;
    paint=idx==0?vec3(.72,.67,.6):vec3(.2,.09,.08);
  `,
    {
      order: -8,
      code: 'uniform vec4 base_;',
      fragmentCode: light,
      fragment: /* glsl */ `
      vec3 c=daylight(paint*(.85+.15*noise(at.xy*vec2(7.,19.))),facet(at),at);
      vec2 g=vec2(fract(st.x*3.)-.5,st.y-.52);
      float pane=alpha*step(abs(g.x),.17)*step(abs(g.y),.2)*step(.025,abs(g.x))*step(.025,abs(g.y));
      c=mix(c,vec3(1.3,.72,.24),pane*(1.-.55*day_.x));
      gl_FragColor=vec4(haze(c,at,.06),1.);
    `,
    },
  );
}

// Firs: a dark hem on the far shore, a few tall ones on the headland.
function trees(w) {
  sheet(
    w,
    430,
    1,
    1,
    /* glsl */ `
    float h=fract(id*.754877+.1),j=fract(id*.56984);
    bool near=idx<34;
    vec3 foot;
    float high;
    if(near){
      vec2 q=vec2(-.72+1.5*j,-.5+.9*fract(id*.3819));
      foot=shoreOf(1,q);
      high=2.6+3.6*h*(1.-.5*abs(q.x));
    }else{
      float k=(id-34.)/396.;
      foot=vec3((k-.5)*150.+j,-.1,-56.+3.*fract(id*.3819));
      high=(1.2+1.9*h)*(.55+.6*noise(vec2(k*24.,salt)));
    }
    float sway=.02*sin(1.1*clock+id)*st.y*st.y*high;
    p=foot+vec3((st.x-.5)*high*.46+sway,st.y*high,0.);
    paint=vec3(h,near?1.:0.,j);
  `,
    {
      code: rock,
      order: -6,
      fragmentCode: light,
      fragment: /* glsl */ `
      float t=st.y,x=abs(st.x-.5)*2.;
      float tier=fract(t*(7.+4.*paint.x)),width=(1.-t)*(.55+.5*(1.-tier))+.02;
      width-=.16*noise(vec2(st.x*26.,t*38.))*(1.-t);
      if(t<.07)width=.07;
      if(x>width)discard;
      vec3 c=mix(vec3(.012,.02,.03),vec3(.035,.05,.05),tier)*mix(.7,1.4,day_.x);
      // Light comes through at the edges.
      c+=vec3(.5,.2,.06)*day_.x*smoothstep(width-.2,width,x)*.35;
      gl_FragColor=vec4(haze(c,at,mix(.2,.03,paint.y)),1.);
    `,
    },
  );
}

// A village on the far shore. When the sun has gone, somebody lights the lamps.
function lights(w) {
  sheet(
    w,
    30,
    1,
    1,
    /* glsl */ `
    float h=fract(id*.754877),j=fract(id*.56984);
    float x=-cove.z*(3.+26.*pow(h,1.3))+1.5*j;
    float size=1.+.5*j;
    p=vec3(x+(st.x-.5)*size*1.5,-.05+st.y*size*(idx==0?3.2:1.25),-51.5+1.5*h);
    paint=vec3(h,idx==0?1.:0.,j);
  `,
    {
      code: 'uniform vec4 cove;',
      order: -5,
      fragmentCode: light,
      fragment: /* glsl */ `
      float x=abs(st.x-.5)*2.,t=st.y,roof=paint.y>.5?.55:.55;
      // One of them has a spire.
      float width=t<roof?.86:paint.y>.5?.42*(1.-t)/.45:(1.-t)/.45;
      if(x>width)discard;
      vec3 c=daylight(t<roof?vec3(.3,.25,.23):vec3(.13,.06,.07),vec3(0.,.3,1.),at);
      vec2 g=fract(st*vec2(3.,paint.y>.5?6.:3.3))-.5;
      float pane=step(abs(g.x),.22)*step(abs(g.y),.24)*step(t,roof-.05)*step(.1,t);
      float on=smoothstep(.1,.45,(1.-day_.x)*1.4-.8*fract(paint.x*7.+floor(st.x*3.)*.37));
      c=mix(c,vec3(1.5,.82,.27),pane*on);
      gl_FragColor=vec4(haze(c,at,.16),1.);
    `,
    },
  );
}

function beam(w) {
  sheet(
    w,
    2,
    24,
    4,
    /* glsl */ `
    float dir=idx==0?1.:-1.,l=st.x*st.x*46.;
    vec3 way=dir*vec3(cos(lamp_.w),0.,sin(lamp_.w))-vec3(0.,.012+dip_,0.);
    vec3 mid=lamp_.xyz+way*(l+.3);
    vec3 toEye=normalize(cameraPosition-mid),side=normalize(cross(way,toEye)+vec3(0.,1e-5,0.));
    p=mid+side*(st.y-.5)*2.*(.42+.075*l);
    // Brightest when it is about to point at us.
    alpha=(.35+.65*pow(sat(.5+.5*dot(way,toEye)),3.))*ember_.w;
  `,
    {
      code: 'uniform vec4 lamp_,ember_;uniform float dip_;',
      order: 4,
      material: { transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending },
      fragmentCode: light,
      fragment: /* glsl */ `
      if(at.y<.02)discard;
      float across=1.-abs(st.y*2.-1.),l=st.x;
      float dust=.72+.5*noise(at.xy*.5+vec2(.4*clock,0.));
      float a=across*across*(3.-2.*across)*pow(1.-l,1.5)*alpha*dust;
      gl_FragColor=vec4(vec3(1.,.66,.3)*a*mix(.95,.16,day_.x)*(1.+.25*pluck[1]),1.);
    `,
    },
  );
}

// The light that the birds hold between them: four panes with dark veins.
function membranes(w) {
  sheet(
    w,
    4,
    56,
    26,
    /* glsl */ `
    bool hind=idx>1;
    float r=max(st.y*min(1.,1.6*smoothstep(.25,1.,forms.y)),.001);
    p=spreadOut(wingAt(hind,st.x,r),mod(id,2.)*2.-1.);
    paint=vec3(st.x,r,hind?1.:0.);
    alpha=smoothstep(.3,.8,forms.y);
  `,
    {
      code: wingGLSL + 'uniform vec4 forms;',
      order: 1,
      material: { transparent: true, depthWrite: false },
      fragment: /* glsl */ `
      float a=paint.x,r=paint.y,hind=paint.z,n=hind>.5?6.:7.;
      float cell=floor(a*n),x=fract(a*n);
      float wide_=min(x,1.-x)*r*(hind>.5?1.1:1.),arc=abs(r-.47-.05*sin(a*n*tau));
      float vein=min(wide_*1.05,arc*.9);
      float soft=1.5*fwidth(vein);
      float inner=smoothstep(.012,.024+soft,vein);
      vec3 gold=mix(vec3(2.1,1.45,.55),vec3(1.7,.6,.14),smoothstep(.05,.62,r));
      gold=mix(gold,vec3(1.15,.17,.3),smoothstep(.55,.95,r+.1*hind));
      // Light runs out along the cells with the music, and finer veins cross it.
      gold*=.62+.75*lightBand(int(cell+.5)+int(hind+.5)*5)+.16*sin(16.*r-3.*clock+cell);
      gold*=.86+.14*smoothstep(.0,.25,abs(fract(r*11.+.6*x)-.5));
      vec3 night_=vec3(.05,.012,.045);
      vec3 c=mix(night_,gold,inner);
      // The dark hem with its two rows of pearls.
      float hem=smoothstep(.8,.835,r+.03*abs(2.*x-1.));
      c=mix(c,night_,hem);
      vec2 e=vec2((x-.5)*.85*r,(r-.905)*n*.62);
      c=mix(c,vec3(1.8,1.5,1.05),smoothstep(.17,.13,length(e))*hem*(1.-hind*step(cell,1.5)));
      if(hind>.5){
        // An eye on each hind wing.
        float o=length(vec2((a-.34)*1.7*r,r-.64));
        c=mix(c,vec3(.04,.01,.05),smoothstep(.1,.09,o));
        c=mix(c,vec3(.25,.75,1.7),smoothstep(.075,.06,o));
        c=mix(c,vec3(1.8,1.3,.6),smoothstep(.034,.024,o));
      }
      gl_FragColor=vec4(c,alpha*mix(.96,.8,inner*(1.-hem)));
    `,
    },
  );
}

// Loose light: the lamp, the sun in the whale, what it blows out and the splash.
function shine(w) {
  const code = 'uniform vec4 lamp_,day_,core_,spout_,splash_,rising_,ember_;';
  scatter(
    w,
    2,
    /* glsl */ `
    float night=1.-day_.x;
    p=idx==0?lamp_.xyz:core_.xyz;
    size=idx==0?2.1+1.1*night:(9.5+.7*sin(3.*clock)+2.*pluck[0])*mix(1.,.45,abs(ember_.y));
    paint=idx==0?vec3(1.,.6,.25)*(.1+.5*night)*ember_.w:vec3(1.,.42,.1)*core_.w*1.15*smoothstep(-3.,2.,core_.y);
    shape=vec2(1.);
  `,
    { code, order: 6 },
  );
  scatter(
    w,
    520,
    /* glsl */ `
    // Sparks of sun from the blowhole.
    float life=fract(id*.618+.55*clock),j=fract(id*.7548),a=tau*fract(id*.5698);
    float v=5.+3.5*j;
    p=spout_.xyz+vec3(cos(a)*(.25+1.5*life)*(.4+j),v*life*1.35-7.5*life*life,sin(a)*life);
    size=.13+.11*fract(id*.31)+.1*(1.-life);
    paint=mix(vec3(1.6,.95,.4),vec3(1.1,.3,.06),life);
    alpha=spout_.w*falloff(life);
  `,
    { code, order: 7 },
  );
  scatter(
    w,
    700,
    /* glsl */ `
    bool up=idx>=350;
    vec4 s=up?rising_:splash_;
    float j=fract(id*.7548),a=tau*fract(id*.5698),late=1.6*fract(id*.3819),age=s.w-late;
    float v=6.5+5.5*j,r=2.2+(.8+2.4*fract(id*.217))*age;
    p=s.xyz+vec3(r*cos(a),v*age-5.*age*age,.6*r*sin(a));
    size=.1+.13*fract(id*.31);
    paint=mix(vec3(.8,.85,.9)*(.25+.6*day_.x),vec3(1.5,.75,.25),up?.8:.55);
    alpha=age>0.&&p.y>0.?.75*exp(-.4*age):0.;
  `,
    { code, order: 7 },
  );
}

// Close to us, at the edge of the picture, out of the wind.
function reeds(w) {
  sheet(
    w,
    130,
    2,
    12,
    /* glsl */ `
    float h=fract(id*.754877),j=fract(id*.56984),t=st.y;
    float side=idx<92?-cove.z:cove.z;
    float x=side*(3.5+3.8*pow(h,.8)+(idx<92?0.:1.6)),z=-3.6-2.8*j;
    float high=.9+1.35*fract(id*.3819)*smoothstep(3.,5.5,abs(x));
    float bend=(.18+.3*fract(id*.21))*(side*-.5+.35*sin(.9*clock+x+j*3.)+.25*lean.x);
    p=vec3(x+bend*t*t*high,-.1+high*t,z);
    bool cat_=idx%7==0;
    float w_=cat_?mix(.014,.05,step(.74,t)*step(t,.93)):.032*(1.-t*t)+.003;
    p.x+=(st.x-.5)*2.*w_;
    paint=mix(vec3(.02,.025,.03),vec3(.07,.075,.05),t);
    if(cat_&&t>.72)paint=vec3(.09,.04,.03);
  `,
    {
      code: 'uniform vec4 cove;',
      order: 8,
      fragmentCode: light,
      fragment: /* glsl */ `
      vec3 c=paint*mix(.45,1.5,day_.x);
      c+=vec3(.9,.38,.12)*.16*day_.x*smoothstep(.55,1.,abs(st.x*2.-1.))*st.y;
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
