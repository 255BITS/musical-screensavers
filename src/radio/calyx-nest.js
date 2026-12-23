import * as T from 'three';
import { batch, sheet } from './stage.js';
import { light } from './calyx-light.js';

// It is small and low as long as the petals close over it.
const laid = /* glsl */ `
  uniform vec4 look_,bud_;
  ${light}
  // Small too while a bud shuts over it.
  vec3 laid(vec3 q){return q*mix(.3,1.,heart.y*(1.-bud_.x))-vec3(0.,.2,0.);}
`;

// Its section: up the outside, over the rim and down into the bowl.
const bowl = /* glsl */ `
  vec2 wall(float t){
    return t<.5?vec2(mix(.34,.6,smoothstep(0.,.42,t)),mix(-.62,.17,smoothstep(0.,.5,t)))
      :vec2(mix(.6,.0,smoothstep(.5,1.,t)),.17-.4*sqrt(max(0.,1.-sq(1.-smoothstep(.52,1.,t)))));
  }
  vec2 wallOut(float t){
    vec2 d=wall(min(1.,t+.02))-wall(max(0.,t-.02));
    return normalize(vec2(d.y,-d.x)+vec2(0.,1e-5));
  }
`;

// What the petals were hiding: a nest woven of straw, no larger than a walnut,
// in a wreath of stamens. It is what shines.
export function nest(w) {
  sheet(
    w,
    1,
    96,
    40,
    /* glsl */ `
    vec2 q=wall(st.y)-.012*wallOut(st.y);
    float a=tau*st.x;
    p=laid(vec3(q.x*cos(a),q.y,q.x*sin(a)));
    paint=vec3(a,st.y,0.);
  `,
    {
      code: laid + bowl,
      material: { side: T.DoubleSide },
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      float a=paint.x,t=paint.y,thread=noise(vec2(a*6.,t*90.+4.*noise(vec2(a*5.,t*9.))));
      vec3 c=lit(mix(vec3(.05,.022,.01),vec3(.3,.16,.06),thread),facing(facet(at),at),at,warm*heart.x*.7,.2);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Stalks laid round and round, each over one and under the next.
  const stalks = 300;
  sheet(
    w,
    stalks,
    26,
    5,
    /* glsl */ `
    float h1=fract(id*.618034),h2=fract(id*.754878),h3=fract(id*.569840),s=st.x-.5;
    // Most of them where they are seen: on the rim and in the bowl.
    float lie=mix(.05,.93,fract(id*.324718));
    float t=clamp(lie+s*.16*(h1-.5)*(mod(id,2.)*2.-1.)+.012*sin(9.*st.x+id),.02,.97);
    float a=id*2.39996+s*(.8+1.3*h2)/(.6+.7*wall(t).x);
    vec2 q=wall(t),n=wallOut(t);
    vec3 r=vec3(cos(a),0.,sin(a)),side=vec3(-r.z,0.,r.x),up=r*n.x+vec3(0.,n.y,0.);
    vec3 cross_=normalize(cross(up,side));
    float ends=pow(abs(2.*s),7.),rim=bell((t-.5)*9.);
    float over=.012+.013*sin(a*8.+pi*mod(id,2.)+t*40.)+(.03+.05*h3)*ends*step(.55,h1)+.02*rim*h2;
    float v=tau*st.y,thick=mix(.0065,.0125,h3)*(1.-.65*ends);
    vec3 m=up*cos(v)+cross_*sin(v);
    p=laid(r*q.x+vec3(0.,q.y,0.)+up*over+m*thick);
    paint=m;
    alpha=h2;
    st=vec2(st.x*(8.+6.*h1),sat(.5+30.*(over-.012)));
  `,
    {
      code: laid + bowl,
      material: { side: T.DoubleSide },
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 straw=mix(vec3(.62,.4,.16),vec3(.32,.17,.07),smoothstep(.3,.55,alpha));
      straw=mix(straw,vec3(.86,.68,.36),smoothstep(.72,.78,alpha));
      straw=mix(straw,vec3(.3,.36,.16),smoothstep(.93,.95,alpha));
      straw*=(.75+.4*noise(vec2(st.x*3.,alpha*90.)))*mix(.35,1.1,st.y);
      gl_FragColor=vec4(lit(straw,normalize(paint),at,mix(warm,vec3(1.),.2)*heart.x*.95,.15),1.);
    `,
    },
  );
  const stamen = /* glsl */ `
    float a=id*2.39996+.2*B.x,row=fract(id*.618);
    float lean=.72+.5*row+.55*look_.y*(1.-row)+.12*A.z+.06*sin(.8*swift+id);
    float h=.24-.5*look_.y+.3*row*(1.-.35*heart.y)+.09*beat(idx)+.09*C.w;
    vec3 spot=laid(vec3(cos(a)*lean,h,sin(a)*lean));
  `;
  batch(
    w,
    new T.CylinderGeometry(0.008, 0.013, 1, 5, 8),
    130,
    stamen +
      /* glsl */ `
    float t=position.y+.5;
    p=mix(laid(vec3(cos(a)*.5,-.6,sin(a)*.5)),spot,t)+vec3(position.x,0.,position.z);
    p.y+=.16*sin(pi*t);
    paint=mix(vec3(.5,.14,.04),vec3(1.,.7,.22),t);
  `,
    {
      code: laid,
      fragmentCode: light,
      fragment: 'if(sunk(at))discard;gl_FragColor=vec4(paint*(.25+.75*heart.x),1.);',
    },
  );
  batch(
    w,
    new T.SphereGeometry(0.03, 10, 8),
    130,
    stamen +
      /* glsl */ `
    float tilt=id*1.7;
    vec3 q=position*vec3(.8,2.,.8);
    q.xy=turn(.7*sin(tilt))*q.xy;q.yz=turn(.7*cos(tilt))*q.yz;
    p=spot+q;
    paint=mix(vec3(.85,.36,.05),vec3(1.,.8,.35),sat(position.y*16.+.5))*(.7+.35*heart.x+.4*lightBand(idx));
  `,
    { code: laid, fragmentCode: light, fragment: 'if(sunk(at))discard;gl_FragColor=vec4(paint,1.);' },
  );
  eggs(w);
}

// Three speckled eggs that lean on each other. They rock, a crack runs round,
// and light comes out of it before the lid tips off.
function eggs(w) {
  sheet(
    w,
    6,
    48,
    32,
    /* glsl */ `
    int n=idx/2;
    float k=float(n),h=heart.z-.04*k,lid=idx%2==0?1.:-1.;
    float a=tau*st.x,b=pi*(st.y-.5);
    vec3 e=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b)),axes=vec3(.128*(1.-.17*e.y),.172,.128*(1.-.17*e.y));
    vec3 q=e*axes,m=normalize(e/axes);
    float open=sat((h-.4)/.22);
    if(lid>0.){
      q-=vec3(0.,.02,-.1);
      q.yz=turn(-1.7*open*open)*q.yz;m.yz=turn(-1.7*open*open)*m.yz;
      q+=vec3(0.,.02,-.1);
    }
    // Each leans another way.
    float lean=n==0?-.85:(n==1?.5:1.1),way=look_.x+(n==0?.9:(n==1?1.3:-.35));
    lean+=.09*sin(21.*clock+k)*bell(8.*(h-.26))+.03*sin(1.9*clock+2.*k)*smoothstep(.02,.1,h);
    q.xy=turn(lean)*q.xy;m.xy=turn(lean)*m.xy;
    float c=cos(way),s=sin(way);
    q=vec3(c*q.x-s*q.z,q.y,s*q.x+c*q.z);
    face_=vec3(c*m.x-s*m.z,m.y,s*m.x+c*m.z);
    float gone=smoothstep(.5,.75,h);
    vec2 seat=n==0?vec2(-.155,.055):(n==1?vec2(.0,-.12):vec2(.15,.085));
    vec2 us=vec2(cos(look_.x),sin(look_.x));
    seat=seat.x*vec2(-us.y,us.x)+seat.y*us;
    p=laid(q*(1.-.5*gone)+vec3(seat.x,-.075-.34*gone+(n==1?.02:0.),seat.y));
    if(gone>.99)p=vec3(0.,-99.,0.);
    paint=e;
    alpha=lid;
    st=vec2(k,h);
  `,
    {
      code: 'varying vec3 face_;' + laid,
      material: { side: T.DoubleSide },
      fragmentCode: `varying vec3 face_;${light}
      float grain(vec3 q){
        float z=floor(q.z),f=q.z-z;
        return mix(noise(q.xy+z*17.3),noise(q.xy+z*17.3+17.3),f*f*(3.-2.*f));
      }`,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      float h=st.y,k=floor(st.x+.5),a=atan(paint.z,paint.x),teeth=abs(fract(a*1.4324)-.5)*.3+.1+.05*sin(3.*a);
      float seam=paint.y-teeth;
      if(h>.2&&seam*alpha<0.)discard;
      if(h<=.2&&paint.y*alpha<0.)discard;
      vec3 n=facing(normalize(face_),at),eye=normalize(cameraPosition-at);
      bool inner=dot(normalize(face_),eye)<0.;
      // Freckles, thicker toward the blunt end.
      vec3 e=normalize(paint);
      float blunt=smoothstep(.7,-.9,e.y);
      float big=smoothstep(.76-.1*blunt,.79-.1*blunt,grain(e*5.5+7.*k));
      float small=smoothstep(.77-.05*blunt,.8-.05*blunt,grain(e*13.+4.*k));
      float faint=smoothstep(.62,.72,grain(e*8.+30.+k));
      vec3 shell=mix(vec3(.36,.83,.8),vec3(.6,.95,.86),grain(e*2.+k));
      shell=mix(shell,vec3(.42,.58,.6),.5*faint);
      shell=mix(shell,vec3(.2,.085,.05),.92*max(big,small));
      if(inner)shell=vec3(1.,.93,.8);
      vec3 lamp=mix(warm,vec3(1.),.68)*heart.x;
      vec3 c=lit(shell,n,at,lamp*1.15,.45);
      // The others shade it where they touch, and it is polished.
      c*=mix(.42,1.,smoothstep(-.75,.35,n.y));
      c+=lamp*.5*pow(sat(dot(n,normalize(eye+vec3(0.,1.1,0.)))),40.);
      float run=smoothstep(.2,.38,h)*3.3;
      c+=warm*2.4*smoothstep(.05,.008,abs(seam))*step(abs(a),run)*step(.2,h)*step(h,.52);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
