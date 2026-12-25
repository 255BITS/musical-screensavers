import * as T from 'three';
import { mirror } from './mirror.js';
import { backdrop, batch, scatter, sheet } from './stage.js';
import { light } from './starling-light.js';
import { abbey, reeds } from './starling-abbey.js';
import { seraph } from './starling-seraph.js';
import { resting } from './starling-rest.js';
import { contactGLSL } from './contact.js';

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
      vec3 dark=mix(vec3(.014,.012,.022),mix(dye[0]*.5,dye[1]*.45,.35),day_.x);
      vec3 lit_=mix(vec3(.05,.065,.07),mix(dye[1],dye[2],.7*exp(-far*2.6))*(.4+.75*exp(-far*1.7)),day_.x);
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
    // Gripped, it gives: flatter one way, wider across.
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
      vec3 c=mix(vec3(1.55,.86,.34),vec3(1.3,.26,.055),smoothstep(.1,1.,r)*.75+.25*smoothstep(6.,0.,at.y));
      // As an iris it has rays and a darker rim.
      float around=atan(st.y,st.x),ray_=noise(vec2(around*13.,r*3.))*.6+noise(vec2(around*31.+4.,r*2.))*.4;
      vec3 iris=mix(vec3(1.75,.92,.24),vec3(1.05,.17,.03),smoothstep(.45,1.,r+.35*(ray_-.5)))*(.62+.75*ray_);
      iris*=1.-.55*smoothstep(.84,1.,r);
      vec2 black=st*1.03*sunAt.w-vec2(eye_.y*1.15,-sunAt.y);
      iris*=1.-.93*eye_.w*eye_.w*smoothstep(1.62,1.3,length(black));
      c=mix(c,iris,eye_.w);
      // Thin bars of cloud lie across it.
      float bar=fbm(vec2(at.x*.16+.02*clock,at.y*1.9+salt));
      c=mix(c,vec3(1.1,.42,.2),.65*smoothstep(.52,.66,bar)*smoothstep(1.3,-.4,st.y));
      gl_FragColor=vec4(c*(1.+.06*pluck[0]),smoothstep(1.,1.-1.5*fwidth(r),r)*day_.y);
    `,
    },
  );
  // The moon comes up behind the crags, old and stained. It is drawn round
  // wherever in the picture it stands.
  sheet(w, 1, 1, 1, 'st=st*2.-1.;p=moon_.xyz;', {
    code: 'uniform vec4 moon_,day_;',
    after: /* glsl */ `
      float down_=sign(viewMatrix[1][1]);
      gl_Position.xy+=vec2(projectionMatrix[0][0],projectionMatrix[1][1])*st*vec2(1.,down_)*moon_.w*1.6*step(day_.x,.749);
      // Behind the last of the ranges.
      gl_Position.z=gl_Position.w*.99995;
    `,
    order: -70,
    material: { transparent: true, depthWrite: false },
    fragmentCode: light,
    fragment: /* glsl */ `
      float r=length(st)*1.6,night=smoothstep(.75,.15,day_.x);
      float seas=fbm(st*2.3+2.),fine=fbm(st*7.+3.);
      vec3 c=mix(vec3(.6,.42,.29),vec3(.29,.17,.12),smoothstep(.36,.66,seas));
      c*=(.6+.95*fine)*(1.-.4*r*r);
      // One side of it is going out.
      c*=mix(.1,1.2,smoothstep(-1.2,.5,dot(st*1.6,vec2(.68,.28))+.12*(seas-.5)));
      float disc=smoothstep(1.,1.-1.5*fwidth(r),r),ring=pow(sat(1.6-r)/.6,2.);
      vec3 halo=vec3(.2,.1,.07)*ring;
      gl_FragColor=vec4(mix(halo,c,disc),night*max(disc,.45*ring));
    `,
  });
  abbey(w);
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
      vec3 deep=mix(vec3(.003,.007,.009),dye[0]*.08+vec3(.004,.002,.003),day_.x);
      vec3 col=mix(deep,seen,mix(.3+.62*graze,.34+.66*sqrt(graze),day_.w));
      col*=mix(.86+.3*(b-.3)*near+.5*(a-.5),.9+.12*(a-.5),day_.w);
      // Low sun on the faces of the waves.
      vec3 way=sunAt.xyz-at;
      float line=exp(-pow((at.x-mix(cameraPosition.x,sunAt.x,sat(-at.z/43.)))/(1.3+.05*far),2.));
      float glint=smoothstep(.62,.8,.5*b+.5*c+.24*(a-.5));
      col+=vec3(1.4,.42,.1)*day_.y*line*glint*(.55+.8*glintHit.x+.6*lightBand(int(k.y)&7))*smoothstep(-2.,7.,sunAt.y)*(1.-.8*day_.w);
      col+=vec3(.6,.62,.55)*.03*glint*near*(1.-day_.x);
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
  resting(w, beam(w), () => w.uniforms.ember_.value.w > 0);
  resting(w, seraph(w), () => w.uniforms.forms.value.y > 0.25);
  shine(w);
  reeds(w);
  mirror(w, [water], 0, before);
}

function beam(w) {
  return sheet(
    w,
    2,
    24,
    4,
    /* glsl */ `
    float dir=idx==0?1.:-1.,l=st.x*st.x*34.;
    vec3 way=dir*vec3(cos(lamp_.w),0.,sin(lamp_.w))-vec3(0.,.012+dip_,0.);
    vec3 mid=lamp_.xyz+way*(l+.3);
    vec3 toEye=normalize(cameraPosition-mid),side=normalize(cross(way,toEye)+vec3(0.,1e-5,0.));
    p=mid+side*(st.y-.5)*2.*(.42+.075*l);
    // Brighter as it comes round to us.
    alpha=(.4+.3*pow(sat(.5+.5*dot(way,toEye)),3.))*ember_.w;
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
      gl_FragColor=vec4(vec3(1.,.4,.11)*a*mix(.4,.08,day_.x)*(1.+.25*pluck[1]),1.);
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
    size=idx==0?2.1+1.1*night:4.3;
    paint=idx==0?vec3(1.,.38,.09)*(.1+.62*night)*ember_.w:vec3(1.,.42,.1)*core_.w*abs(ember_.y)*1.15*smoothstep(-3.,2.,core_.y);
    shape=vec2(1.);
  `,
    { code, order: 6 },
  );
  // The sun in the whale burns behind its hide: these lie under the birds.
  const fire = scatter(
    w,
    2,
    /* glsl */ `
    float whale=core_.w*(1.-abs(ember_.y))*smoothstep(-4.,1.,core_.y);
    p=core_.xyz-vec3(0.,0.,.5);
    size=idx==0?6.+.2*sin(3.*clock)+.5*pluck[0]:9.;
    paint=idx==0?vec3(1.55,.62,.13)*whale:vec3(1.,.3,.06)*.34*whale;
    shape=vec2(1.);
  `,
    { code, order: 1.5 },
  );
  const spout = scatter(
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
  const splash = scatter(
    w,
    700,
    /* glsl */ `
    bool up=idx>=350;
    vec4 s=up?rising_:splash_;
    float j=fract(id*.7548),a=tau*fract(id*.5698),late=1.6*fract(id*.3819),age=s.w-late;
    float v=6.5+5.5*j,r=2.2+(.8+2.4*fract(id*.217))*age;
    p=s.xyz+vec3(r*cos(a),v*age-5.*age*age,.6*r*sin(a));
    size=.1+.13*fract(id*.31);
    paint=mix(vec3(.8,.85,.9)*(.25+.6*day_.x),vec3(1.1,.4,.1),up?.6:.55);
    alpha=age>0.&&p.y>0.?.5*exp(-.55*age):0.;
  `,
    { code, order: 7 },
  );
  const u = w.uniforms;
  resting(w, fire, () => u.core_.value.w > 0);
  resting(w, spout, () => u.spout_.value.w > 0);
  // The last drop is back in the lake after four seconds.
  resting(w, splash, () => [u.splash_, u.rising_].some(({ value }) => value.w > 0 && value.w < 4.2));
}
