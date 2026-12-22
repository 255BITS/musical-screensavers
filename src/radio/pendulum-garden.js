import * as T from 'three';
import { uniform } from '../world.js';
import { backdrop, batch, scatter, sheet } from './stage.js';
import { boughGLSL } from './pendulum-tale.js';

// A garden on a spring morning, at noon, or at dusk: the light above, the
// light at the horizon, the grass, the sun.
const hours = [
  [0x3f8be0, 0xffcf8a, 0x3f8f1c, 0xffc070],
  [0x2a80ea, 0xbfe6ff, 0x4aa51a, 0xffeeb8],
  [0x4334a8, 0xff7f74, 0x1f6b48, 0xff9450],
  [0x1f8fb8, 0xffd29a, 0x2c8f3a, 0xffca80],
];

export const airGLSL = /* glsl */ `
uniform vec3 hour[4];
const vec3 SUN=vec3(-.52,.62,-.58),KEY=vec3(-.42,.78,.46);
vec3 airAt(vec3 d){
  vec3 c=mix(hour[1],hour[0],smoothstep(.0,.65,d.y));
  float sun=max(dot(d,normalize(SUN*vec3(1.,.42,1.))),0.);
  c+=hour[3]*(.55*pow(sun,6.)+1.6*pow(sun,60.));
  return mix(hour[2]*(.55+.5*sat(1.+d.y)),c,smoothstep(-.12,.1,d.y));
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
    float trees(float x,float n){return .5*noise(vec2(x*2.3,n))+.32*noise(vec2(x*5.7,n+3.))+.16*noise(vec2(x*13.,n+7.));}
    vec3 sky(vec3 ray,vec2 xy){
      vec3 d=normalize(ray);
      vec4 veil=fieldAt(neuralA,field1,16,d.xz*1.3+salt+.004*swift);
      vec3 c=airAt(vec3(d.x,max(d.y,.02),d.z));
      c=mix(c,vec3(1.,.96,.92),.3*smoothstep(.45,.8,fbm(d.xy*vec2(2.2,5.)+salt))*smoothstep(.02,.3,d.y));
      float a=atan(d.x,-d.z);
      // Rows of trees, each paler than the one before it.
      for(int i=0;i<3;i++){
        float k=float(i),h=.2-.06*k+(.2-.045*k)*(trees(a+.02*cameraPosition.x/(3.-k),salt+k*9.)-.45);
        float edge=smoothstep(.022+.006*(2.-k),-.014,d.y-h);
        vec3 leaf=mix(hour[2]*(.25+1.1*fbm(vec2(a*21.,d.y*24.)+k*5.)*fbm(vec2(a*9.,d.y*13.)+k)),hour[2]*.35+hour[0]*.35+hour[1]*.25,.55-.25*k);
        c=mix(c,leaf+hour[3]*.09*bell(12.*(d.y-h)),edge);
      }
      if(d.y<.05){
        float s=(cameraPosition.y+7.)/max(.02,-d.y);
        vec2 q=cameraPosition.xz+d.xz*s;
        float far=exp(-s*.011);
        float lie=fbm(q*.11+salt),fine=fbm(q*vec2(.5,.9)+3.);
        vec3 grass=hour[2]*(.18+1.05*lie*lie+.4*fine*lie);
        // Drifts of small flowers, too far away to count.
        float drifts=smoothstep(.52,.72,fbm(q*vec2(.13,.3)+salt+20.));
        vec3 petals=mix(mix(dye[0],dye[2],smoothstep(.4,.6,noise(q*.09+salt))),vec3(1.,.9,.8),.3);
        grass=mix(grass,petals*.75,drifts*(.25+.5*noise(q*vec2(1.6,3.))));
        grass+=hour[3]*vec3(.8,1.,.3)*.3*smoothstep(.45,.8,noise(q*.16+9.+.1*veil.x));
        // A stream with the sky in it.
        float bank=abs(q.y+17.+3.4*sin(q.x*.13+salt)+1.3*sin(q.x*.31));
        vec3 water=mix(hour[0]*.8,hour[1],.5*noise(q*vec2(.3,1.5)+vec2(.35*swift,0.)));
        grass=mix(grass,water*.95+hour[3]*.6*pow(noise(q*vec2(1.3,4.)+vec2(.7*swift,0.)),6.),smoothstep(2.7,1.9,bank));
        c=mix(c,mix(hour[1]*.25+hour[0]*.12+hour[2]*.8,grass,far),smoothstep(.03,-.03,d.y));
      }
      // The sun comes through the haze.
      float sun=max(dot(d,normalize(SUN*vec3(1.,.42,1.))),0.);
      c+=hour[3]*(.16*pow(sun,5.)+.5*pow(sun,90.))*(.9+.25*lightLevel.x);
      return c*.62;
    }`,
  );
  // Flowers in the grass, far out of focus. A note opens its own color.
  scatter(
    w,
    900,
    /* glsl */ `
    vec2 q=vec2(hash21(vec2(id,salt)),hash21(vec2(id,salt+4.)));
    float patch2=fbm(vec2(floor(id/20.)*3.1,salt)*2.);
    vec2 heart=vec2(hash21(vec2(floor(id/20.),3.)),hash21(vec2(floor(id/20.),8.)));
    p=vec3((heart.x-.5)*56.+(q.x-.5)*9.,-6.7,-46.*heart.y+7.+(q.y-.5)*5.);
    float kind=mod(floor(id/20.),4.);
    paint=kind<.5?dye[0]:kind<1.5?dye[1]:kind<2.5?dye[2]:vec3(1.,.95,.85);
    paint=mix(paint,hour[3],.45*q.x)*(.7+.5*q.y);
    float note=lightBand(int(mod(id,12.)));
    size=(.1+.2*q.y*q.y)*(1.+.35*note);
    alpha=(.3+.35*q.y+.35*note)*smoothstep(9.,-3.,p.z);
  `,
    {
      glow: false,
      order: -50,
      code: airGLSL,
      fragment: `
    float r=length(st);
    gl_FragColor=vec4(paint*(.85+.14*smoothstep(.5,.85,r)),alpha*smoothstep(1.,.62,r));
  `,
    },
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
    70,
    1,
    1,
    /* glsl */ `
    vec4 r=vec4(hash21(vec2(id,1.)),hash21(vec2(id,2.)),hash21(vec2(id,3.)),hash21(vec2(id,4.)));
    float fall=fract(r.x+.035*clock*(.7+.6*r.y));
    p=vec3((r.z-.5)*26.+3.*sin(fall*7.+r.w*9.)+2.*fall,5.5-13.*fall,-2.-9.*r.w);
    float a=clock*(1.+r.y)+r.x*40.;
    vec3 b=normalize(vec3(cos(a),sin(a*.7),sin(a))),c=normalize(cross(b,vec3(.2,.6,.7)));
    p+=(b*position.x+c*position.y*.7)*.24;
    alpha=.5+.5*sin(a);
  `,
    {
      fragmentCode: airGLSL,
      fragment: `
    vec2 q=2.*st-1.;
    if(dot(q,q)>1.)discard;
    gl_FragColor=vec4(vec3(1.,.72,.78)*hour[3]*(.5+.4*alpha),1.);
  `,
    },
  );
}
