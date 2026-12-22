import * as T from 'three';
import { uniform } from '../world.js';
import { batch, sheet } from './stage.js';
import { brood } from './calyx-flight.js';
import { light } from './calyx-light.js';

// The young: a round body, a big head with a dark eye, and a wide yellow beak.
// Blue like the one that feeds them, so they stand out in the straw.
const chick = /* glsl */ `
  uniform vec4 brood_[${2 * brood}];
  struct Chick{vec3 at,head;float yaw,tilt,gape,size,shut;};
  vec3 faced(float yaw,vec3 q){float c=cos(yaw),s=sin(yaw);return vec3(c*q.x-s*q.z,q.y,s*q.x+c*q.z);}
  Chick chickAt(int i){
    vec4 a=brood_[2*i],b=brood_[2*i+1];
    Chick q;
    q.at=a.xyz;q.yaw=a.w;q.tilt=b.x;q.gape=b.y;q.size=b.z;q.shut=b.w;
    // It stretches its neck when it begs.
    q.head=vec3(.045,.205+.035*b.y,0.);
    return q;
  }
  vec3 ofHead(Chick c,vec3 q){q.xy=turn(-c.tilt)*q.xy;return faced(c.yaw,q);}
  vec3 onHead(Chick c,vec3 q){q.xy=turn(-c.tilt)*q.xy;return c.at+faced(c.yaw,c.head+q)*c.size;}
  vec3 onBody(Chick c,vec3 q){return c.at+faced(c.yaw,q)*c.size;}
  vec3 ball(vec2 st){float a=tau*st.x,b=pi*(st.y-.5);return vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));}
`;
const lamp = 'vec3 lamp=mix(warm,vec3(1.),.62)*1.35*heart.x;';
const hidden = 'if(c.size<=0.)p=vec3(0.,-99.,0.);';

export function young(w, brood_) {
  w.uniforms.brood_ = uniform(brood_);
  // Head, body and two small wings each.
  sheet(
    w,
    4 * brood,
    36,
    24,
    /* glsl */ `
    Chick c=chickAt(idx/4);
    int part=idx%4;
    vec3 e=ball(st),n;
    if(part==0){
      p=onHead(c,e*vec3(.142,.134,.138));n=ofHead(c,e);
    }else if(part==1){
      p=onBody(c,e*vec3(.155,.17,.15));n=faced(c.yaw,e);
    }else{
      float hand=part==2?1.:-1.;
      vec3 q=e*vec3(.045,.105,.022);
      q.yz=turn(hand*(.25+c.gape*(.35+.3*sin(24.*clock+id))))*q.yz;
      p=onBody(c,q+vec3(-.02,.02,.15*hand));n=faced(c.yaw,vec3(0.,.3,hand));
    }
    paint=normalize(n+vec3(0.,1e-6,0.));
    where_=e;
    kind_=float(part);
    ${hidden}
  `,
    {
      code: 'varying vec3 where_;flat varying float kind_;' + chick,
      fragmentCode: 'varying vec3 where_;flat varying float kind_;' + light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 e=normalize(where_),n=normalize(paint),eye=normalize(cameraPosition-at);
      float hair=noise(vec2(atan(e.z,e.x)*9.,e.y*15.));
      vec3 back=vec3(.035,.27,.5),pale=vec3(.95,.86,.66);
      vec3 base=mix(back,vec3(.1,.5,.68),.7*hair);
      if(kind_<.5){
        // A pale face with a dark line through the eye.
        vec3 s=vec3(e.xy,abs(e.z));
        float cheek=smoothstep(.74,.86,dot(s,normalize(vec3(.62,-.42,.62))));
        float ring=smoothstep(.952,.968,dot(s,normalize(vec3(.62,.2,.74))));
        base=mix(base,pale,max(.92*cheek,ring));
        base=mix(base,vec3(.02,.12,.27),smoothstep(.35,.9,e.y)*.7);
      }else if(kind_<1.5)base=mix(base,pale,smoothstep(.1,.6,e.x-.25*e.y+.12*hair));
      else base=mix(vec3(.02,.13,.33),vec3(.1,.55,.8),smoothstep(.2,-.9,e.y));
      ${lamp}
      // They sit deep in the straw.
      if(kind_>.5&&kind_<1.5)base*=(.86+.2*hair)*smoothstep(-1.25,.25,e.y);
      vec3 c=lit(base,n,at,lamp,.5);
      c+=base*vec3(.5,.65,.9)*.8*pow(1.-sat(dot(n,eye)),2.5);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  batch(
    w,
    new T.SphereGeometry(1, 16, 12),
    2 * brood,
    /* glsl */ `
    Chick c=chickAt(idx/2);
    float hand=idx%2==0?1.:-1.;
    vec3 q=position;
    q.y*=1.-.9*c.shut;
    paint=ofHead(c,position);
    p=onHead(c,normalize(vec3(.62,.2,.74*hand))*.126+q*.031);
    ${hidden}
  `,
    {
      code: chick,
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 n=normalize(paint),eye=normalize(cameraPosition-at);
      vec3 right=normalize(cross(vec3(0.,1.,0.),eye)),up=cross(eye,right);
      vec2 o=vec2(dot(n,right),dot(n,up));
      vec3 c=vec3(.006,.006,.012)+vec3(1.3)*smoothstep(.34,.24,length(o-vec2(-.28,.4)));
      c+=warm*.45*smoothstep(.22,.1,length(o-vec2(.34,-.36)));
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Two halves of a beak, hinged at the corners of the mouth.
  sheet(
    w,
    2 * brood,
    16,
    20,
    /* glsl */ `
    Chick c=chickAt(idx/2);
    float jaw=idx%2==0?1.:-1.,s=st.x,v=tau*st.y,up=sin(v);
    float wide=.069*pow(max(0.,1.-pow(s,1.7)),.72);
    // up is the outer side: a ridge above, a scoop below.
    vec3 q=vec3(.14*s,jaw*(up>0.?.034*(1.-s*.8)*up*step(s,.995):.004*up),wide*cos(v));
    q.xy=turn(-jaw*(.02+.62*c.gape))*q.xy;
    p=onHead(c,q+vec3(.112,-.012,0.));
    paint=vec3(s,up,abs(cos(v)));
    ${hidden}
  `,
    {
      code: chick,
      material: { side: T.DoubleSide },
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 horn=mix(vec3(1.,.72,.12),vec3(.95,.42,.05),paint.x);
      vec3 mouth=mix(vec3(.42,.015,.03),vec3(1.,.2,.1),smoothstep(0.,.75,paint.x));
      mouth=mix(mouth,vec3(1.,.8,.2),max(smoothstep(.74,.86,paint.z),smoothstep(.84,.93,paint.x)));
      vec3 c=mix(mouth,horn,step(0.,paint.y));
      ${lamp}
      gl_FragColor=vec4(lit(c,facing(facet(at),at),at,lamp,.6),1.);
    `,
    },
  );
  // Down: short on the body, a tuft on the crown.
  const hairs = 420;
  sheet(
    w,
    hairs * brood,
    1,
    3,
    /* glsl */ `
    Chick c=chickAt(idx/${hairs});
    float k=float(idx%${hairs}),y=1.-2.*fract(k*.618034+.31),a=k*2.39996,r=sqrt(max(0.,1.-y*y));
    vec3 e=vec3(r*cos(a),y,r*sin(a));
    bool head=idx%2==0;
    float tuft=head?smoothstep(.72,.95,dot(e,normalize(vec3(-.25,1.,0.)))):0.;
    vec3 foot=head?onHead(c,e*vec3(.14,.132,.136)):onBody(c,e*vec3(.153,.168,.148));
    vec3 n=head?ofHead(c,e):faced(c.yaw,e);
    vec3 away=normalize(n+.8*(vec3(fract(k*.137),fract(k*.391),fract(k*.713))-.5)+(head?ofHead(c,vec3(-.5,0.,0.)):vec3(0.,-.5,0.)));
    // None over the face.
    float bare=head?smoothstep(.45,.0,e.x):1.;
    float t=st.y,l=(.018+.02*fract(k*.271)+.075*tuft)*c.size*bare;
    p=foot+away*l*t+vec3(.2*sin(2.*clock+k),-.4,.2*cos(1.7*clock+k))*l*t*t*.5;
    p+=normalize(cross(away,cameraPosition-p))*(st.x-.5)*(.008+.006*tuft)*(1.-t*t);
    paint=n;
    st=vec2(t,head?0.:smoothstep(.1,.6,e.x-.25*e.y));
    alpha=fract(k*.31);
    ${hidden}
  `,
    {
      code: chick,
      material: { side: T.DoubleSide },
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 base=mix(mix(vec3(.03,.26,.5),vec3(.22,.68,.85),.25+.6*st.x*alpha),vec3(.95,.86,.66),st.y);
      ${lamp}
      gl_FragColor=vec4(lit(base,normalize(paint),at,lamp,.6),1.);
    `,
    },
  );
}
