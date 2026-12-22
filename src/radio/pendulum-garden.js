import * as T from 'three';
import { uniform } from '../world.js';
import { backdrop, batch, sheet } from './stage.js';
import { boughGLSL } from './pendulum-tale.js';

// A garden on a spring morning, at noon, or at dusk: the light above, the
// light at the horizon, the grass, the sun.
const hours = [
  [0x58a8ee, 0xffeccc, 0x4a9a1e, 0xffd498],
  [0x3189e4, 0xdcf2ff, 0x4aa51a, 0xfff0c0],
  [0x6a6cd8, 0xffc2ae, 0x2f8a56, 0xffb27c],
  [0x2fa0cc, 0xffecd0, 0x3a9434, 0xffd498],
];

export const airGLSL = /* glsl */ `
uniform vec3 hour[4];
const vec3 SUN=vec3(-.52,.62,-.58),KEY=vec3(-.42,.78,.46);
vec3 airAt(vec3 d){
  vec3 c=mix(hour[1],hour[0],smoothstep(.0,.65,d.y));
  float sun=max(dot(d,normalize(SUN*vec3(1.,.42,1.))),0.);
  c+=hour[3]*(.55*pow(sun,6.)+1.6*pow(sun,60.));
  return mix(hour[2]*(.5+.4*sat(1.+d.y))+hour[1]*.12,c,smoothstep(-.12,.1,d.y));
}
// What lacquer sees: the garden and a bright window of sky over it.
vec3 mirrored(vec3 d){
  vec3 c=airAt(d)*.75;
  float leaves=noise(d.xy*7.+d.z*3.);
  c*=mix(1.,.45+.8*leaves,smoothstep(.0,.5,d.y)*.7);
  return c+vec3(1.,.97,.9)*1.8*smoothstep(.93,.975,dot(d,normalize(KEY)));
}
vec3 daylit(vec3 hue,vec3 n,vec3 v){
  float key=sat(dot(n,normalize(KEY))),rim=pow(1.-sat(dot(n,v)),3.);
  vec3 c=hue*(hour[3]*.95*key+mix(hour[2]*.5,hour[0]*.6+.12,.5+.5*n.y));
  return c+hour[3]*rim*sat(.35+dot(n,normalize(SUN)))*.6*(.3+hue);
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
    // One ridge of the meadow behind another, down to a valley full of light.
    float ridge(float x,float k){
      float h=hash21(vec2(k,salt));
      return sin(x*(.055+.02*h)/(1.+.16*k)+h*60.)+.5*sin(x*(.13+.03*h)/(1.+.16*k)+h*170.);
    }
    vec3 sky(vec3 ray,vec2 xy){
      vec3 d=normalize(ray),o=cameraPosition;
      vec3 c=mix(hour[1],hour[0],smoothstep(.0,.36,d.y));
      // One low sun, on the left over the hills.
      vec3 low=normalize(vec3(-.36,.1,-.92));
      float sun=max(dot(d,low),0.);
      c+=hour[3]*(.3*pow(sun,10.)+.5*pow(sun,90.)+2.*smoothstep(.9991,.9996,sun));
      float side=pow(max(dot(normalize(d.xz),normalize(low.xz)),0.),7.);
      // A few high clouds, drawn out by the wind.
      c=mix(c,vec3(1.,.97,.93),.28*smoothstep(.5,.85,fbm(d.xy*vec2(1.6,7.)+salt+.004*swift))*smoothstep(.05,.3,d.y));
      // The hollows are full of morning air.
      vec3 mist=mix(mix(hour[1],hour[0],.6),hour[3]*1.1,.25*side)*1.1;
      vec3 front=vec3(0.);
      float hidden=0.;
      for(int i=0;i<9;i++){
        if(hidden>.995)break;
        float k=float(i),z=-9.-7.5*k-1.9*k*k;
        float t=(z-o.z)/min(d.z,-1e-3);
        vec2 q=o.xy+d.xy*t;
        float up=-9.6+.42*k+.13*k*k+(.7+.16*k)*ridge(q.x+salt*9.,k);
        // Blades stand up along the crest of the near ones.
        float blade=k<4.?(.34-.06*k)*pow(noise(vec2(q.x*(7.-k),k*7.)),2.)*(.7+.3*sin(q.x*.7+.8*clock+k)):0.;
        // Here and there a few round trees on a crest.
        float wood=k==3.||k==5.||k==6.?smoothstep(.56,.8,noise(vec2(q.x*.07+k*5.3,salt)))*(1.2+.5*k)*(.55+.45*noise(vec2(q.x*(1.5-.12*k),k)))*(.88+.12*noise(vec2(q.x*5.,q.y*4.))):0.;
        blade+=wood;
        float under=up+blade-q.y,soft=.012*t*.1+.01;
        float a=smoothstep(-soft,soft,under)*step(d.z,-1e-3);
        if(a<=0.)continue;
        float far=1.-exp(-.21*k);
        // The light comes low over the crest, and the hollow behind it is cool.
        float lit=exp(-under*(.42-.03*k));
        float cloud=smoothstep(.3,.7,noise(vec2(q.x*.05+k*3.7,salt)+.015*swift));
        vec3 green=mix(hour[2]*vec3(.3,.46,.6),hour[2]*vec3(1.05,1.,.75)+hour[3]*vec3(.2,.17,.01)*(.6+1.5*side),lit*(.5+.5*cloud));
        float stroke=noise(vec2(q.x*(5.-.4*k),q.y*.7+k*9.));
        green*=.86+.28*stroke*(1.-far);
        green*=1.-.3*sat(wood)*smoothstep(wood*1.1+.3,0.,under);
        vec3 one=mix(green,mist*.93,far*(.5+.5*smoothstep(0.,2.5+1.6*k,under)));
        one+=hour[3]*.22*pow(max(sun,0.),6.)*far;
        front+=one*a*(1.-hidden);
        hidden+=a*(1.-hidden);
      }
      c=front+c*(1.-hidden);
      return c*.8;
    }`,
  );
  tree(w);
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
    float len=.62+.42*h;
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
    float x=paint.x,s=paint.y;
    vec3 hue=mix(vec3(.11,.27,.03),vec3(.3,.46,.06),paint.z);
    float rib=smoothstep(.09,.02,abs(x))+.5*smoothstep(.16,.03,abs(fract(s*7.-abs(x)*1.6)-.5)*.6);
    hue=mix(hue,hue*1.5+.03,.6*rib);
    vec3 c=daylit(hue,n,v)*.85;
    // Light that comes through the leaf from behind.
    c+=hue*vec3(1.2,1.25,.35)*hour[3]*sat(dot(-n,normalize(SUN))+.25)*(1.-.5*rib)*1.1;
    gl_FragColor=vec4(c,1.);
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
    vec3 c=daylit(hue,n,v)*.8+hue*hour[3]*.22;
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
