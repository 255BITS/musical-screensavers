import * as T from 'three';
import { uniform } from '../world.js';
import { backdrop, batch, sheet } from './stage.js';
import { boughGLSL } from './pendulum-tale.js';

// The first hour of a spring day, in four tempers: the light above, the light
// at the horizon, the grass, the sun.
const hours = [
  [0x3f7fd0, 0xffd29a, 0x4a8a22, 0xffc27a],
  [0x5a6cc4, 0xffb79c, 0x3f8436, 0xffa878],
  [0x3a8ddc, 0xffe6bd, 0x55981f, 0xffd79a],
  [0x5a56b8, 0xffb3a8, 0x35805a, 0xffab86],
];

export const airGLSL = /* glsl */ `
uniform vec3 hour[4];
const vec3 SUN=vec3(-.36,.24,-.9),KEY=vec3(-.42,.78,.46);
vec3 airAt(vec3 d){
  vec3 c=mix(hour[1],hour[0],smoothstep(.0,.65,d.y));
  float sun=max(dot(d,normalize(SUN)),0.);
  c+=hour[3]*(.55*pow(sun,6.)+2.2*pow(sun,60.));
  return mix(hour[2]*(.5+.4*sat(1.+d.y))+hour[1]*.12,c,smoothstep(-.12,.1,d.y));
}
// What lacquer sees: the garden and a bright window of sky over it.
vec3 mirrored(vec3 d){
  vec3 c=airAt(d)*.75;
  float leaves=noise(d.xy*7.+d.z*3.);
  c*=mix(1.,.45+.8*leaves,smoothstep(.0,.5,d.y)*.7);
  return c+vec3(1.,.97,.9)*1.8*smoothstep(.93,.975,dot(d,normalize(KEY)));
}
// The sky lights it from the front, the low sun runs along its edge.
vec3 daylit(vec3 hue,vec3 n,vec3 v){
  float key=sat(dot(n,normalize(KEY))),rim=pow(1.-sat(dot(n,v)),2.6);
  vec3 c=hue*(mix(hour[3],vec3(1.),.45)*.72*key+mix(hour[2]*.4,hour[0]*.5+.16,.5+.5*n.y));
  return c+hour[3]*rim*sat(.42+dot(n,normalize(SUN)))*1.15*(.16+hue);
}
// A leaf with the sun behind it. x: across, s: along, h: its age.
vec3 leafLit(float x,float s,float h,vec3 n,vec3 v){
  vec3 hue=mix(vec3(.1,.26,.03),vec3(.3,.44,.05),h);
  float rib=smoothstep(.07,.015,abs(x))+.5*smoothstep(.13,.02,abs(fract(s*7.-abs(x)*1.6)-.5)*.6);
  float cell=noise(vec2(s*46.,x*17.));
  hue*=.86+.28*cell;
  hue=mix(hue,hue*1.45+.03,.6*rib);
  vec3 c=daylit(hue,n,v)*.8;
  float through=sat(dot(-n,normalize(SUN))+.3);
  return c+hue*vec3(1.35,1.3,.3)*hour[3]*through*(1.-.55*rib)*1.7;
}
`;

export function garden(w) {
  const { design } = w;
  const pick = hours[Math.floor(4 * ((((0.35 * (design[9] + 2) + design[3]) % 1) + 1) % 1))];
  w.uniforms.hour = uniform(pick.map((x) => new T.Color(x)));
  backdrop(
    w,
    /* glsl */ `
    ${airGLSL}
    // How high a range stands at x: three folds of a mountain, or a wood of firs.
    float peak(float x,float k){
      float a=noise(vec2(x*.9,k*7.+salt)),b=noise(vec2(x*2.7,k*5.+3.)),c=noise(vec2(x*8.3,k));
      return a*.62+(1.-abs(2.*b-1.))*.28+c*.1;
    }
    float firs(float x,float k){
      float n=floor(x),f=fract(x)-.5,h=hash21(vec2(n,k)),g=.7+.6*h;
      float side=abs(f+.24*(h-.5))*2.2;
      // Boughs in steps, wider toward the ground.
      float t=1.-side;
      return max(0.,t+.09*sin(side*34.+6.*h))*g;
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 d=normalize(ray),o=cameraPosition,low=normalize(SUN);
      float sun=max(dot(d,low),0.),wide=pow(sun,7.),near=pow(sun,70.);
      float up=d.y/max(.2,length(d.xz));
      vec3 c=mix(hour[1]*.95,mix(hour[1],hour[0],.7)*.9,smoothstep(.0,.2,up));
      c=mix(c,hour[0]*.72,smoothstep(.12,.75,up));
      c+=hour[3]*(.42*wide+.8*near);
      // Long clouds, dark in the middle and bright where the sun gets round them.
      vec2 q0=vec2(d.x/max(.3,-d.z)*1.5,up*6.5)+vec2(.006*swift+salt,salt*.7);
      float body=fbm(q0+.6*fbm(q0*1.7)),toward=fbm(q0+vec2(-.12,-.16)+.6*fbm(q0*1.7));
      float cloud=smoothstep(.42,.72,body)*smoothstep(.02,.1,up);
      vec3 lit=mix(mix(hour[0],hour[1],.55)*.8,hour[3]*1.35+.12,sat(.42+3.4*(body-toward)+.35*wide));
      c=mix(c,lit,.82*cloud);
      c+=hour[3]*5.*smoothstep(.99935,.9997,sun)*(1.-.75*cloud);
      // Rays that the clouds let through.
      vec2 fan=vec2(d.x/-min(d.z,-.2)+.4,up-.265);
      float ray2=noise(vec2(atan(fan.y,fan.x)*7.,.05*swift+salt));
      c+=hour[3]*.34*smoothstep(.45,.9,ray2)*exp(-2.4*length(fan));
      // A sea of mist, and what stands out of it, the farthest first.
      vec3 mist=mix(mix(hour[1],hour[0],.72)*.62,hour[3]*1.2+.08,sat(.85*wide+.16*sun*sun));
      vec3 dark=mix(hour[0]*vec3(.16,.2,.26),hour[2]*.1,.3);
      if(d.z>-1e-3)return c;
      float level=-15.;
      if(d.y<0.){
        float t=(level-o.y)/min(d.y,-1e-4);
        vec2 f=o.xz+d.xz*t;
        float wave=fbm(f*vec2(.016,.035)+vec2(.03*swift,0.));
        vec3 sea=mist*(.72+.5*wave)+hour[3]*.6*near*smoothstep(.4,.7,wave);
        c=mix(c,sea,smoothstep(0.,.012,-d.y));
      }
      for(int i=0;i<6;i++){
        float k=float(i),far=i==0?520.:i==1?330.:i==2?210.:i==3?125.:i==4?82.:54.;
        float t=(-far-o.z)/d.z;
        vec2 q=o.xy+d.xy*t;
        float x=q.x/far+3.1*k+salt;
        float top;
        if(i<3)top=level+far*(.05+.23*peak(x*2.1,k)*(1.-.12*k));
        else{
          float hill=.65*noise(vec2(x*1.7,k+salt))+.35*noise(vec2(x*4.9,k+salt+4.));
          top=level-2.+far*.2*smoothstep(.16,.9,hill);
          float size=far*.034*(.65+.7*noise(vec2(x*23.,k)));
          top+=size*max(firs(q.x/far*46.,k),max(.8*firs(q.x/far*71.+.4,k+9.),.55*firs(q.x/far*113.+.7,k+5.)));
        }
        float a=smoothstep(-.0011*t,.0011*t,top-q.y);
        if(a<=0.)continue;
        float air=exp(-far*.0026);
        vec3 one=mix(mix(mist,hour[0]*.55,.45)*(.7+.35*wide),dark,air*(i<3?.8:.95));
        // Folds of the slopes, and light along the crest.
        if(i<3)one*=.86+.3*noise(vec2(x*14.+q.y*.05,q.y*9./far*3.));
        one+=hour[3]*(.12+.55*wide)*exp(-(top-q.y)*26./far);
        // Its foot stands in the mist.
        float veil2=smoothstep(level+far*(i<3?.12:.085),level-1.,q.y+far*.035*(fbm(vec2(q.x*7./far+.02*swift,k*3.))-.5)*2.);
        one=mix(one,mist*1.02,sat(veil2));
        c=mix(c,one,a);
      }
      return max(vec3(0.),mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.32))*.86;
    }`,
  );
  meadow(w);
  tree(w);
}

// Where we stand: long grass and the clocks of dandelions, against the sun.
function meadow(w) {
  const lie = /* glsl */ `
    float lieOf(vec2 q){return -7.1+.55*sin(q.x*.21+1.)+.35*sin(q.x*.47+q.y*.3)-.0045*q.y*q.y*step(q.y,0.)-.02*max(0.,-q.y);}
    varying vec3 nn;
  `;
  const code = airGLSL + 'varying vec3 nn;';
  sheet(
    w,
    1,
    60,
    40,
    /* glsl */ `
    vec2 q=vec2((st.x-.5)*90.,mix(9.,-34.,st.y));
    p=vec3(q.x,lieOf(q),q.y);
  `,
    {
      code: lie,
      fragmentCode: code,
      fragment: /* glsl */ `
    float blade=noise(vec2(at.x*7.,at.z*1.1))*.6+.4*noise(vec2(at.x*19.,at.z*2.3));
    vec3 v=normalize(at-cameraPosition);
    float sun=pow(max(dot(v,normalize(SUN)),0.),5.);
    vec3 c=hour[2]*(.1+.32*blade*blade)+hour[2]*hour[3]*vec3(1.2,1.,.4)*blade*(.25+1.1*sun);
    gl_FragColor=vec4(mix(c,mix(hour[1],hour[3],.4),.5*smoothstep(-14.,-34.,at.z)),1.);
  `,
    },
  );
  sheet(
    w,
    5200,
    1,
    4,
    /* glsl */ `
    vec4 h=vec4(hash21(vec2(id,1.)),hash21(vec2(id,2.)),hash21(vec2(id,3.)),hash21(vec2(id,4.)));
    float z=mix(3.5,-26.,h.y*h.y*.6+h.y*.4),x=(h.x-.5)*(24.+1.5*(14.-z));
    float s=st.y,tall=(.7+1.15*h.z*h.z)*(1.+.25*sin(x*.4+z));
    float wind=.5+.5*sin(.9*clock-.35*x+.2*z);
    vec2 bend=vec2(.35*(h.w-.4)+.3*wind+.12*mass.x,.2*(h.z-.5))*s*s*tall;
    p=vec3(x+bend.x,lieOf(vec2(x,z))-.1+tall*s*(1.-.1*wind*s),z+bend.y);
    p.x+=position.x*.11*(1.-.92*s)*(1.+.02*(14.-z));
    paint=vec3(s,h.w,h.x);
  `,
    {
      code: lie,
      fragmentCode: code,
      fragment: /* glsl */ `
    vec3 v=normalize(at-cameraPosition);
    float sun=pow(max(dot(v,normalize(SUN)),0.),5.),s=paint.x;
    vec3 hue=hour[2]*mix(vec3(1.05,.9,.7),vec3(1.9,1.1,.55),paint.y);
    vec3 c=hue*(.1+.4*s)+hue*hour[3]*s*(.5+2.3*sun)*(1.-.35*smoothstep(.12,.0,abs(st.x-.5)));
    gl_FragColor=vec4(mix(c,mix(hour[1],hour[3],.4),.42*smoothstep(-10.,-28.,at.z)),1.);
  `,
    },
  );
  const clocks = 46;
  const stalk = /* glsl */ `
    ${lie}
    vec3 headOf(float k,out float size){
      vec4 h=vec4(hash21(vec2(k,11.)),hash21(vec2(k,12.)),hash21(vec2(k,13.)),hash21(vec2(k,14.)));
      float z=1.5-15.*h.y,x=(h.x-.5)*(20.+1.3*(14.-z));
      size=.3+.2*h.z;
      return vec3(x+.25*sin(.8*clock+x)+.2*mass.x,lieOf(vec2(x,z))+1.7+1.7*h.w,z);
    }
  `;
  sheet(
    w,
    clocks,
    1,
    6,
    /* glsl */ `
    float size;vec3 top=headOf(id,size);
    float s=st.y;
    vec3 foot=vec3(top.x-.4,lieOf(top.xz),top.z);
    p=mix(foot,top,s)+vec3(.35*s*(1.-s)+position.x*.045,0.,0.);
    paint=vec3(s);
  `,
    {
      code: stalk,
      fragmentCode: code,
      fragment: `gl_FragColor=vec4(hour[2]*(.25+.5*paint.x)+hour[3]*.25*paint.x*smoothstep(.5,.0,abs(st.x-.2)),1.);`,
    },
  );
  // Each is a ball of parachutes; light comes through and a note lights one up.
  sheet(
    w,
    clocks,
    1,
    1,
    /* glsl */ `
    float size;vec3 top=headOf(id,size);
    vec3 f=normalize(cameraPosition-top),r=normalize(cross(vec3(0.,1.,0.),f)),v2=cross(f,r);
    p=top+(r*position.x+v2*position.y)*2.*size;
    paint=vec3(hash21(vec2(id,21.)),lightBand(int(mod(id,12.))),0.);
  `,
    {
      order: 2,
      code: stalk,
      material: { transparent: true, depthWrite: false },
      fragmentCode: code,
      fragment: /* glsl */ `
    vec2 q=2.*st-1.;
    float r=length(q),a=atan(q.y,q.x)+paint.x*9.;
    // No two parachutes end at the same height.
    float end=.8+.2*noise(vec2(a*11.,paint.x*50.));
    if(r>end)discard;
    float rays=pow(.5+.5*cos(a*19.+2.*sin(r*4.)),8.)+.7*pow(.5+.5*cos(a*31.+1.),10.);
    float fluff=.4+.9*noise(vec2(a*14.,r*9.));
    float shell2=smoothstep(.25,.8,r)*smoothstep(end,end-.22,r);
    float alpha2=.16*smoothstep(end,end-.3,r)+.5*fluff*shell2+.35*rays*smoothstep(end,.5,r);
    vec3 v=normalize(at-cameraPosition);
    float sun=pow(max(dot(v,normalize(SUN)),0.),5.);
    vec3 c=mix(hour[0],vec3(1.),.5)*.42+hour[3]*(.35+1.5*sun)+hour[3]*paint.y*.6;
    c=mix(c,vec3(.12,.07,.03),smoothstep(.13,.07,r));
    gl_FragColor=vec4(c,sat(alpha2+.9*smoothstep(.13,.07,r)));
  `,
    },
  );
}

function tree(w) {
  sheet(
    w,
    1,
    220,
    22,
    /* glsl */ `
    float x=mix(-19.,21.,st.x),a=tau*st.y;
    vec3 t=normalize(bough(x+.05)-bough(x-.05)),b=normalize(cross(t,vec3(0.,1.,0.))),c=cross(b,t);
    vec3 r=b*cos(a)+c*sin(a);
    float crack=fbm(vec2(x*.9,a*1.7+.35*x)*2.2);
    float knot=.16*bell((x+7.6)*1.6)*sat(.4+sin(a))+.1*bell((x-9.3)*2.)*sat(cos(a));
    p=bough(x)+r*(girth(x)+knot+.075*(crack-.5)*(.4+.6*sat(.6-sin(a))));
    nn=r;alpha=crack;
    paint=vec3(x,a,sin(a));
  `,
    {
      code: boughGLSL + 'varying vec3 nn;',
      fragmentCode: airGLSL + 'varying vec3 nn;uniform vec4 ball[24];',
      fragment: /* glsl */ `
    vec3 v=normalize(cameraPosition-at);
    vec2 q=vec2(paint.x*1.3,atan(sin(paint.y),cos(paint.y))*1.2);
    float grain=fbm(vec2(q.x*1.1+.6*sin(q.y*2.),q.y*5.)*2.),fine=noise(vec2(q.x*9.,q.y*34.));
    float g1=fbm(vec2((q.x+.03)*1.1+.6*sin(q.y*2.),q.y*5.)*2.),g2=fbm(vec2(q.x*1.1+.6*sin((q.y+.03)*2.),(q.y+.03)*5.)*2.);
    vec3 n=normalize(normalize(nn)+vec3(-1.3*(g1-grain)*8.,.9*(grain-g2)*8.,.4*(grain-g2)*5.)*.5);
    vec3 hue=mix(vec3(.075,.04,.022),vec3(.36,.22,.13),smoothstep(.25,.7,grain))*(.75+.5*fine);
    // Moss where the rain stays.
    float moss=smoothstep(.42,.7,.5*paint.z+.9*fbm(q*vec2(1.6,2.)+5.)-.12);
    hue=mix(hue,mix(vec3(.09,.2,.025),vec3(.4,.55,.09),noise(q*vec2(26.,30.))),moss);
    vec3 c=daylit(hue,n,v);
    // Under the bough it is dark, but for the light from the grass.
    c*=mix(.5,1.,smoothstep(-.9,.3,paint.z));
    // Whatever sits on it has its shadow.
    float close=9.;
    for(int i=0;i<24;i++)close=min(close,length((at-ball[i].xyz)*vec3(.8,.8,1.))/max(ball[i].w,.01));
    c*=mix(.25,1.,smoothstep(.75,1.9,close));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  const twigs = 34;
  const twig = /* glsl */ `
    ${boughGLSL}
    // They leave the middle of the picture to the row and to what walks there.
    vec3 twig(float k,float u,out vec3 way){
      float h=hash21(vec2(k,salt)),g=hash21(vec2(k,salt+5.)),e=hash21(vec2(k,salt+9.));
      float x=(k/${twigs}.-.5)*36.+h;
      float out2=smoothstep(3.,9.,abs(x));
      vec3 d=normalize(vec3((g-.5)*1.7,mix(.75,.35+.5*h,out2),mix(-1.1,-.75+1.5*step(.55,e),out2)));
      float len=(1.2+1.5*g)*mix(.8,1.25,out2);
      vec3 base=bough(x)+d*girth(x)*.8;
      float sway=.05*sin(1.1*clock+k*2.)*u*u;
      way=normalize(d*len+vec3(sway,-1.4*u*(.4+h),0.));
      return base+d*len*u+vec3(sway,-.7*u*u*(.4+h),.3*sin(u*4.+k)*u*.5);
    }
  `;
  sheet(
    w,
    twigs,
    12,
    6,
    /* glsl */ `
    vec3 way,mid=twig(id,st.x,way);
    float a=tau*st.y;
    vec3 b=normalize(cross(way,vec3(0.,.3,1.))),c=cross(b,way);
    nn=b*cos(a)+c*sin(a);
    p=mid+nn*mix(.055,.014,st.x);
  `,
    {
      code: twig + 'varying vec3 nn;',
      fragmentCode: airGLSL + 'varying vec3 nn;',
      fragment: `gl_FragColor=vec4(daylit(vec3(.2,.115,.07),normalize(nn),normalize(cameraPosition-at)),1.);`,
    },
  );
  const leaves = 9;
  sheet(
    w,
    twigs * leaves,
    4,
    8,
    /* glsl */ `
    float k=floor(id/${leaves}.),j=mod(id,${leaves}.);
    vec3 way,base=twig(k,.18+.82*(j+.5)/${leaves}.,way);
    float turn2=j*2.4+k,h=hash21(vec2(id,2.));
    vec3 side=normalize(cross(way,vec3(sin(turn2),.35,cos(turn2))));
    vec3 d=normalize(way*.55+side+vec3(0.,.25*sin(1.7*clock+id)*(.3+punch.y),0.));
    vec3 b=normalize(cross(d,vec3(.2*sin(id),1.,.35)));
    vec3 up=cross(b,d);
    float s=st.y,x=2.*st.x-1.;
    float wide=.3*pow(sin(pi*pow(s,.72)),.85);
    float len=.74+.5*h;
    p=base+d*s*len+b*x*wide*len+up*(-.24*s*s+.13*abs(x)*wide*3.)*len;
    nn=normalize(up-b*x*.35+d*.3*s);
    paint=vec3(x,s,h);
  `,
    {
      code: twig + 'varying vec3 nn;',
      fragmentCode: airGLSL + 'varying vec3 nn;',
      fragment: /* glsl */ `
    vec3 v=normalize(cameraPosition-at),n=normalize(nn);
    if(dot(n,v)<0.)n=-n;
    gl_FragColor=vec4(leafLit(paint.x,paint.y,paint.z,n,v),1.);
  `,
    },
  );
  // Blossom.
  batch(
    w,
    new T.PlaneGeometry(1, 1, 6, 6),
    twigs * 5 * 5,
    /* glsl */ `
    float petal=mod(id,5.),f=floor(id/5.),k=mod(f,${twigs}.),j=floor(f/${twigs}.);
    float h=hash21(vec2(f,salt+1.));
    vec3 way,base=twig(k,.3+.7*fract(j*.37+h*.4),way);
    vec3 face=normalize(vec3(h-.5,.45+.3*sin(f),.75));
    vec3 b=normalize(cross(face,vec3(0.,1.,.1))),c=cross(b,face);
    float s=st.y,x=2.*st.x-1.,a=tau*(petal+.1*h)/5.;
    float open=.8+.2*lightBand(int(mod(f,12.)));
    float wide=.62*pow(sin(pi*pow(max(s,.001),.62)*.93),.8)*(1.-.12*smoothstep(.85,1.,s)*(1.-abs(x)));
    vec3 d=b*cos(a)+c*sin(a),e=-b*sin(a)+c*cos(a);
    float size2=.27+.12*h;
    float keep=step(hash21(vec2(f,6.)),.66);
    p=base+face*.13+(d*s+e*x*wide*.72+face*(.5*s*s+.18*x*x*s)*(1.4-open))*size2*keep;
    nn=normalize(face-d*.5*s+e*x*.3);
    paint=vec3(s,x,h);
  `,
    {
      code: twig + 'varying vec3 nn;',
      fragmentCode: airGLSL + 'varying vec3 nn;',
      fragment: /* glsl */ `
    vec3 v=normalize(cameraPosition-at),n=normalize(nn);
    if(dot(n,v)<0.)n=-n;
    vec3 hue=mix(vec3(.95,.34,.45),vec3(1.,.84,.86),smoothstep(.05,.75,paint.x+.15*paint.z));
    hue*=1.-.13*smoothstep(.6,1.,sin(paint.y*14.))*(1.-paint.x);
    vec3 c=daylit(hue,n,v)*.75+hue*hour[3]*(.18+.75*sat(dot(-n,normalize(SUN))+.2));
    c=mix(c,vec3(.95,.6,.1),smoothstep(.17,.1,paint.x));
    gl_FragColor=vec4(c,1.);
  `,
    },
  );
  // Petals on the wind.
  sheet(
    w,
    26,
    1,
    1,
    /* glsl */ `
    vec4 r=vec4(hash21(vec2(id,1.)),hash21(vec2(id,2.)),hash21(vec2(id,3.)),hash21(vec2(id,4.)));
    float fall=fract(r.x+.035*clock*(.7+.6*r.y));
    p=vec3((r.z-.5)*26.+3.*sin(fall*7.+r.w*9.)+2.*fall,5.5-13.*fall,-2.-9.*r.w);
    float a=clock*(1.+r.y)+r.x*40.;
    vec3 b=normalize(vec3(cos(a),sin(a*.7),sin(a))),c=normalize(cross(b,vec3(.2,.6,.7)));
    p+=(b*position.x+c*position.y*.7)*.19;
    alpha=.5+.5*sin(a);
  `,
    {
      fragmentCode: airGLSL,
      fragment: `
    vec2 q=2.*st-1.;
    if(dot(q,q)>1.)discard;
    gl_FragColor=vec4(vec3(1.,.84,.88)*(.62+.35*alpha),1.);
  `,
    },
  );
}
