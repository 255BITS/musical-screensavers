import * as T from 'three';
import { uniform } from '../../world.js';
import { sheet, scatter, stageGLSL } from '../stage.js';

// What the viewer sees around the sky, lying in the grass: tall blades that lean
// in from both sides, flowers with the light coming through them, their own
// shoes, a kite, seeds that let go on a beat, and swifts very high up.
export const seeds = 24;
const flowers = 46;

const meadowGLSL = /* glsl */ `
  uniform vec4 frame,sun,kite,toes;
  uniform vec3 sunTint,skyTint,landTint;
  uniform vec4 fluff[${seeds}];
  uniform float night;
  // The curve of a stem. s runs from the root to the tip.
  vec2 stem(float root,float tall,float lean,float phase,float s){
    float wind=.5*sin(.83*swift-1.7*root+phase*.6)+.3*sin(1.9*swift-3.1*root+phase*3.)+.5*tideIn.x;
    float bend=lean+(.13+.1*mass.x)*wind+.05*sin(7.*swift+phase*9.)*pluck[int(phase*11.9)];
    return vec2(root+tall*bend*s*s,-1.05+tall*s*(1.-.32*bend*bend*s));
  }
  float side(float x){return smoothstep(.45,1.75,abs(x));}
  vec4 bloomAt(float k,out float kind){
    // Thick at the edges of the picture, few in the middle.
    float r=fract(k*.61803+salt),x=2.*fract(k*.7548+salt)-1.;
    x=sign(x)*pow(abs(x),.62)*frame.x*1.02;
    kind=mod(floor(k*1.37+salt),5.);
    float tall=.15+.12*r+(.2+.34*fract(k*.4142))*side(x);
    if(kind>3.5)tall+=.07;
    return vec4(x,tall,-.42*x/frame.x*(.4+.8*r),fract(k*.2718));
  }
`;

const headFragment = /* glsl */ `
  float r=length(st),a=atan(st.y,st.x),kind=paint.x,ph=floor(paint.y*4096.+.5)/4096.;
  float px=fwidth(r)*1.1+.001;
  // Light comes through the petals when the sun is behind them.
  vec3 through=sunTint*(.62+.4*st.y)+skyTint*.5;
  vec3 c=vec3(0.);
  float m=0.;
  if(kind<.5){
    // Poppy: four overlapping bowls of crumpled silk.
    for(int i=0;i<4;i++){
      float b=float(i)*1.571+ph*6.+.3;
      vec2 v=st-.32*vec2(cos(b),sin(b));
      float d=length(v)-(.56+.03*sin(9.*atan(v.y,v.x)+ph*20.));
      float t=smoothstep(px,-px,d);
      float fold=.72+.28*noise(vec2(atan(v.y,v.x)*7.,length(v)*2.+ph*9.));
      vec3 silk=vec3(1.05,.075,.02)*fold*(.62+.55*smoothstep(-.5,0.,d));
      c=mix(c,silk,t);
      m=max(m,t);
    }
    float core=smoothstep(.25,.2,r);
    c=mix(c,vec3(.03,.02,.04),core);
    c=mix(c,vec3(.25,.3,.1),smoothstep(.12,.09,r));
  }else if(kind<1.5){
    // Daisy.
    float n=17.,s=fract(a*n/tau+ph)-.5;
    float len=.9+.09*sin(floor(a*n/tau+ph)*5.);
    float d=max(abs(s)*r-.3*sqrt(max(0.,1.-r/len))-.1*r,r-len);
    m=smoothstep(px,-px,d);
    c=vec3(.95,.94,.98)*(.62+.42*smoothstep(.2,.9,r))*(.86+.2*cos(s*6.));
    float eye=smoothstep(.31+px,.31-px,r);
    c=mix(c,vec3(1.05,.62,.04)*(.7+.5*noise(st*18.))*(1.1-1.1*r),eye);
    m=max(m,eye);
  }else if(kind<2.5){
    // Cornflower.
    float n=11.,s=fract(a*n/tau+ph)-.5;
    float len=.68+.3*pow(abs(cos(s*9.4)),.7);
    float d=max(abs(s)-.42*smoothstep(.08,.62,r),r-len);
    m=smoothstep(.05,-.02,d);
    c=mix(vec3(.12,.05,.6),vec3(.14,.28,1.15),smoothstep(.15,.8,r))*(.75+.4*cos(s*5.));
    c=mix(c,vec3(.3,.03,.42),smoothstep(.34,.1,r));
  }else if(kind<3.5){
    // Buttercup.
    float s=fract(a*5./tau+ph)-.5;
    float d=r-(.62+.26*cos(s*tau));
    m=smoothstep(px,-px,d);
    c=vec3(1.15,.78,.02)*(.65+.5*smoothstep(0.,.8,r))*(.85+.2*cos(s*6.));
    c=mix(c,vec3(.7,.5,.02),smoothstep(.24,.16,r)*(.5+.5*noise(st*22.)));
  }else{
    // Dandelion clock: three shells of small parasols on their spokes.
    m=.1*smoothstep(1.,.75,r)+.16*bell((r-.86)*8.);
    for(int k=0;k<3;k++){
      float n=11.+float(k)*7.,shell=.42+.23*float(k);
      float t=a*n/tau+ph*7.+.37*float(k),s=(fract(t)-.5)*tau/n;
      shell+=.13*(hash21(vec2(floor(t),n+ph))-.5);
      vec2 v=vec2(sin(s)*r,cos(s)*r-shell);
      m=max(m,.5*smoothstep(px*1.6,0.,abs(v.x))*step(v.y,0.)*step(.12,r));
      float u=atan(v.x,v.y),l=length(v),long_=.2-.02*float(k);
      float hair=abs(fract(u*2.3+.5)-.5)*l/2.3;
      m=max(m,smoothstep(px*1.7,0.,hair)*smoothstep(long_,long_*.6,l)*step(abs(u),1.5)*.95);
    }
    c=vec3(.96,.95,.92);
    float core=smoothstep(.17,.13,r);
    c=mix(c,vec3(.4,.32,.18),core);
    m=max(m,core);
  }
  if(m<.004)discard;
  gl_FragColor=vec4(c*through*paint.z,min(m,1.)*alpha);
`;

// Pictures on small cards, each a fragment that knows the light of the scene.
function cards(w, n, order, body, fragment) {
  const mesh = scatter(w, n, body, { glow: false, order, code: meadowGLSL });
  mesh.material.fragmentShader = /* glsl */ `
    ${stageGLSL}
    ${meadowGLSL}
    varying vec2 st;
    varying vec3 paint;
    varying float alpha;
    void main(){${fragment}}
  `;
  return mesh;
}

// Canvas shoes, toes up, tapping along.
function shoes(w) {
  cards(
    w,
    2,
    10,
    /* glsl */ `
    float way=id<.5?-1.:1.;
    float tap=id<.5?toes.x:toes.y;
    size=.21;
    // A foot that taps turns about its heel, so it looks shorter.
    shape=vec2(1.,1.-.2*tap);
    angle=-way*(.17+.05*sin(.6*swift+id)-.3*toes.z);
    p=vec3(toes.w+way*(.118-.02*toes.z),-1.+.21*shape.y*.72,0.);
    paint=vec3(way,tap,0.);
    alpha=1.;
  `,
    /* glsl */ `
    vec2 p=st;
    p.x*=paint.x;               // the big toe is on the inside
    float px=fwidth(st.y)*1.2;
    float wide=.5+.05*sin(3.*p.y+.6)-.05*smoothstep(-.2,-1.,p.y);
    float up=max(0.,p.y-.28);
    float d=length(vec2((p.x+.05*p.y)/wide,up/.62))-1.;
    float m=smoothstep(px*2.,-px*2.,d);
    if(m<=0.)discard;
    vec3 light=sunTint*(.5+.5*smoothstep(-.6,.6,st.x*sign(sun.x)+.8*st.y))+skyTint*.6;
    vec3 cloth=mix(dye[1],vec3(.75,.05,.04),.6)*(.8+.25*noise(st*vec2(60.,60.)));
    vec3 rubber=vec3(.95,.92,.84);
    vec3 c=cloth*(.55+.5*smoothstep(0.,-.55,d));
    // Seams.
    c*=1.-.4*bell((abs(p.x)-.3+.1*p.y)*30.)*step(p.y,.2);
    // Tongue and laces.
    float tongue=smoothstep(.02,-.02,abs(p.x)-.17+.05*p.y)*step(p.y,.2);
    c=mix(c,cloth*.6,tongue);
    float rung=(p.y+.22*p.x)*5.4+.4,line=abs(fract(rung)-.5)/5.4;
    float lace=smoothstep(.036+px,.036-px,line)*smoothstep(.25+px,.25-px,abs(p.x))*step(rung,1.);
    c*=1.-.35*smoothstep(.075,.03,line)*step(abs(p.x),.27)*step(rung,1.);
    c=mix(c,rubber*(1.02-9.*line),lace);
    // Toe cap and the band around the sole.
    float cap=smoothstep(-px,px,p.y-.3-.16*(1.-sq(p.x/.5)));
    float dome=1.-.55*sq(length(vec2(p.x-.1,p.y-.62)*vec2(1.6,2.)));
    c=mix(c,rubber*(.62+.45*dome),cap);
    c*=1.-.35*bell((p.y-.3-.16*(1.-sq(p.x/.5)))*26.);
    float band=smoothstep(-.17-px,-.17+px,d);
    c=mix(c,rubber*.86,band);
    c=mix(c,cloth*.8,bell((d+.085)*42.)*.9);
    c*=1.-.5*smoothstep(-.35,-1.,p.y);
    gl_FragColor=vec4(c*light,m);
  `,
  );
}

export function meadow(w) {
  const u = w.uniforms;
  u.fluff = uniform(Array.from({ length: seeds }, () => new T.Vector4(0, 0, -1, 0)));
  u.kite = uniform(new T.Vector4(0, 0, 0, 0.1));
  u.toes = uniform(new T.Vector4(0, 0, 0, 0));
  const thin = `
    float e=1.-abs(st.x*2.-1.);
    gl_FragColor=vec4(paint*(.85+.3*st.x),alpha*smoothstep(0.,max(.02,fwidth(st.x)*2.6),e));
  `;
  const flat = { transparent: true, depthTest: false, depthWrite: false };

  // Swifts. They scream past in a loose party, wheel and come back.
  cards(
    w,
    9,
    3,
    /* glsl */ `
    float k=fract(id*.618),t=.21*swift+.12*travel+.06*id;
    vec2 q=vec2(1.5*sin(t+.4*k),.42+.32*sin(1.7*t+k*2.)+.1*sin(3.1*t+id));
    vec2 v=vec2(1.5*cos(t+.4*k),.544*cos(1.7*t+k*2.)+.31*cos(3.1*t+id));
    p=vec3(q+.14*A.xy,0.);
    size=.021+.014*k;
    angle=-atan(v.y,v.x);
    paint=mix(vec3(.035,.045,.09),skyTint*.25,.3);
    // A burst of beats, then a glide.
    alpha=.92-.5*night;
    shape=vec2(1.,.55+.45*sin(21.*swift+id*2.)*smoothstep(-.1,.5,sin(1.3*swift+id*1.7)));
  `,
    /* glsl */ `
      float y=abs(st.y);
      float mid=.2-.62*y*y-.25*y;
      float wing=abs(st.x-mid)-.15*(1.-y)*(1.+.3*y);
      float body=length(st*vec2(1.,4.6)-vec2(-.02,0.))-.5;
      float tail=max(abs(y-.12*(-st.x-.4))-.05*(1.+st.x),max(st.x+.3,-st.x-.86));
      float d=min(min(max(wing,y-1.),body),tail);
      gl_FragColor=vec4(paint,alpha*smoothstep(.05,-.05,d));
    `,
  );
  // String and tail of the kite.
  sheet(
    w,
    2,
    1,
    64,
    /* glsl */ `
    float s=uv.y;
    float c=cos(kite.z),n=sin(kite.z);
    mat2 around=mat2(c,n,-n,c);
    vec2 from=kite.xy+around*vec2(0.,-.02)*kite.w*10.,q,dir;
    if(id<.5){
      vec2 to=vec2(.36*sign(-sun.x),-1.1);
      vec2 mid=mix(from,to,.5)+vec2(.12*sign(from.x-to.x),-.16);
      q=mix(mix(from,mid,s),mix(mid,to,s),s);
      q+=.006*sin(40.*s-9.*swift)*(1.-s)*punch.x;
      dir=normalize(mix(mid-from,to-mid,s));
      paint=mix(vec3(.9),sunTint,.5);
      alpha=.5*(1.-.5*s);
      p=vec3(q+vec2(-dir.y,dir.x)*(uv.x-.5)*.0048,0.);
    }else{
      vec2 root=kite.xy+around*vec2(0.,-1.4)*kite.w;
      float wave=.05*s*sin(9.*s-4.1*swift)+.025*s*sin(17.*s-6.7*swift+1.);
      vec2 along=normalize(vec2(.55*sign(sun.x),-1.));
      q=root+along*s*.5+vec2(-along.y,along.x)*wave*(1.+tone.x);
      float bow=abs(fract(s*7.)-.5);
      p=vec3(q+vec2(-along.y,along.x)*(uv.x-.5)*(.009+.034*smoothstep(.17,.02,bow)*smoothstep(-.02,.05,bow+.012)),0.);
      paint=(mod(floor(s*7.),2.)<.5?dye[1]:dye[2])*(sunTint*.8+skyTint*.6);
      alpha=1.;
    }
  `,
    { code: meadowGLSL, order: 4, material: flat, fragment: thin },
  );
  cards(
    w,
    1,
    5,
    'p=vec3(kite.xy,0.);size=kite.w*1.5;angle=-kite.z;',
    /* glsl */ `
      vec2 p=st*1.5;
      p.y-=.12;
      float top=p.y>0.?1.:1.55;
      float d=abs(p.x)/.82+abs(p.y)/top*(p.y>0.?1.08:1.)-1.;
      float px=fwidth(d);
      float m=smoothstep(px,-px,d);
      if(m<=0.)discard;
      bool right=p.x>0.,high=p.y>0.;
      vec3 c=right==high?dye[1]:dye[2];
      // Silk with the sun behind it, bellied between the two spars.
      float belly=.8+.35*sin(p.x*4.+p.y*2.+2.*sin(3.*swift))*.4+.2*p.y;
      c*=sunTint*belly+skyTint*.5;
      c*=1.-.45*smoothstep(.05,.0,min(abs(p.x),abs(p.y)))-.3*smoothstep(-.09,-.02,d);
      gl_FragColor=vec4(c,m);
    `,
  );
  // Far seeds and near ones, let go by the clocks in the grass.
  cards(
    w,
    seeds,
    6,
    /* glsl */ `
    vec4 f=fluff[idx];
    float t=f.z;
    float k=f.w;
    p=vec3(f.xy+vec2(-sign(sun.x)*(.05+.05*k)*t+.05*sin(1.1*t+k*20.),(.1+.05*k)*t*(1.-.03*t))
      +.05*A.xy*min(1.,t*.3),0.);
    size=.018+.022*k*k+.005*t*k;
    angle=.35*sin(1.3*t+k*30.)+.4;
    paint=sunTint*.8+skyTint*.7;
    alpha=t<0.?0.:smoothstep(0.,.3,t)*smoothstep(11.,8.,t);
  `,
    /* glsl */ `
      vec2 q=st-vec2(0.,.35);
      float r=length(q),a=atan(q.y,q.x);
      float px=fwidth(st.x);
      float ray=smoothstep(px*1.6,0.,abs(sin(a*7.))*r/7.)*smoothstep(.62,.5,r)*step(-.25,q.y);
      float pole=smoothstep(px*1.3,0.,abs(st.x))*step(-.75,st.y)*step(st.y,.35);
      float grain=smoothstep(.1,.02,length((st-vec2(0.,-.8))*vec2(2.2,1.)));
      float m=max(max(ray*.9,pole*.7),grain)+.1*smoothstep(.6,.2,r);
      gl_FragColor=vec4(mix(paint,vec3(.12,.08,.05),grain),alpha*min(1.,m));
    `,
  );
  shoes(w);
  // Blades, far ones first. Then the stems of the flowers.
  for (const [layer, count] of [
    [0, 620],
    [1, 420],
  ]) {
    sheet(
      w,
      count,
      1,
      9,
      /* glsl */ `
      float s=uv.y,r=fract(id*.61803+.31*${layer}.),k=fract(id*.7548+.17);
      float x=(2.*u-1.)*1.06;
      x=mix(x,sign(x)*pow(abs(x),.8),.6)*frame.x;
      float tall=(${layer ? '.08+.13*r+.62*side(x)*(.35+.65*k)' : '.13+.14*r+.42*side(x)*(.3+.7*k)'})*(1.+.16*A.x);
      float lean=-.55*x/frame.x*(.3+k)+.32*(r-.5)+.12*B.y;
      vec2 q=stem(x,tall,lean,k,s),n=stem(x,tall,lean,k,s+.02)-q;
      n=normalize(vec2(-n.y,n.x)+1e-5);
      float wide=${layer ? '.0125' : '.0075'}*(.6+.7*r)*(1.-s*s*.96)*(.75+.5*s*(1.-s)*4.);
      p=vec3(q+n*(uv.x-.5)*2.*wide,0.);
      float toward=.5+.5*x*sign(sun.x)/frame.x;
      vec3 green=mix(landTint*vec3(.62,.8,.5),landTint*vec3(1.25,1.15,.45),r);
      // Dark at the root, lit through at the tip.
      paint=green*(${layer ? '.14' : '.3'}+${layer ? '1.' : '.85'}*s*s)*(sunTint*(.55+.75*toward*s)+skyTint*.55);
      paint*=1.+.3*lightBand(idx)*s;
      alpha=1.;
    `,
      {
        code: meadowGLSL,
        order: 7 + 3 * layer,
        material: flat,
        fragment: /* glsl */ `
        float e=1.-abs(st.x*2.-1.),f=fwidth(st.x)*2.;
        vec3 c=paint*(.82+.3*st.x)*(1.-.25*smoothstep(.16,.0,abs(st.x-.5)));
        gl_FragColor=vec4(c,smoothstep(0.,max(f*1.2,.01),e));
      `,
      },
    );
    if (layer) continue;
    sheet(
      w,
      flowers,
      1,
      10,
      /* glsl */ `
      float kind,s=uv.y;
      vec4 f=bloomAt(id,kind);
      vec2 q=stem(f.x,f.y,f.z,f.w,s),n=stem(f.x,f.y,f.z,f.w,s+.02)-q;
      n=normalize(vec2(-n.y,n.x)+1e-5);
      p=vec3(q+n*(uv.x-.5)*.0092,0.);
      paint=landTint*vec3(.8,.9,.5)*(.25+.7*s)*(sunTint*.8+skyTint*.5);
    `,
      { code: meadowGLSL, order: 8, material: flat, fragment: thin },
    );
    cards(
      w,
      flowers,
      9,
      /* glsl */ `
      float kind;
      vec4 f=bloomAt(id,kind);
      vec2 q=stem(f.x,f.y,f.z,f.w,1.);
      p=vec3(q,0.);
      float near=.7+.6*fract(id*.4142);
      size=(kind<.5?.062:kind<1.5?.05:kind<2.5?.046:kind<3.5?.036:.054)*near*(1.+.1*lightBand(idx)+.08*pluck[idx%12]);
      shape=vec2(1.,kind>3.5?1.:.62+.3*f.w);
      angle=-.9*f.z+.1*sin(swift+id);
      paint=vec3(kind,f.w,1.);
    `,
      headFragment,
    );
  }
}
