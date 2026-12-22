import * as T from 'three';
import { batch, sheet } from './stage.js';
import { light } from './calyx-light.js';

// It is small and low as long as the petals close over it.
const laid = /* glsl */ `
  uniform vec4 look_;
  ${light}
  vec3 laid(vec3 q){return q*mix(.3,1.,heart.y)-vec3(0.,.2,0.);}
`;

// What the petals were hiding: a nest of down and spider silk, no larger than
// a walnut, in a wreath of stamens. It is what shines.
export function nest(w) {
  sheet(
    w,
    1,
    128,
    44,
    /* glsl */ `
    float a=tau*st.x,t=st.y;
    // Up the outside, over the rim and down into the bowl.
    float r=t<.5?mix(.34,.6,smoothstep(0.,.42,t)):mix(.6,.0,smoothstep(.5,1.,t));
    float h=t<.5?mix(-.62,.17,smoothstep(0.,.5,t)):.17-.4*sqrt(max(0.,1.-sq(1.-smoothstep(.52,1.,t))));
    float rough=noise(vec2(a*9.,t*17.))+.6*noise(vec2(a*23.+t*30.,t*31.));
    r+=.04*(rough-.7)*smoothstep(1.,.8,t);
    h+=.025*sin(a*5.+rough*3.)*bell((t-.5)*6.);
    p=laid(vec3(r*cos(a),h,r*sin(a)));
    paint=vec3(a,t,rough);
  `,
    {
      code: laid,
      material: { side: T.DoubleSide },
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      float a=paint.x,t=paint.y;
      // Threads wound round and round, moss and lichen between them.
      float thread=.5+.5*sin(170.*t+14.*noise(vec2(a*7.,t*9.))+3.*a);
      float cross_=.5+.5*sin(64.*a+30.*t+9.*noise(vec2(a*11.,t*7.)));
      vec3 straw=mix(vec3(.2,.11,.05),vec3(.74,.52,.27),.6*thread+.4*cross_*thread);
      float moss=smoothstep(.55,.72,fbm(vec2(a*4.,t*9.)));
      straw=mix(straw,mix(vec3(.2,.3,.16),vec3(.6,.72,.55),thread),moss*step(t,.55));
      float hair=noise(vec2(a*34.,t*20.+3.*noise(vec2(a*9.,t*8.))));
      vec3 down=mix(vec3(.62,.5,.38),vec3(1.,.93,.8),hair);
      float soft=smoothstep(.54,.66,t+.05*(hair-.5));
      vec3 c=lit(mix(straw,down,soft),facing(facet(at),at),at,warm*heart.x*.8,.3);
      c+=soft*down*warm*.34*heart.x*smoothstep(.5,.8,t);
      c*=mix(1.,.6,smoothstep(.78,1.,t));
      gl_FragColor=vec4(c,1.);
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

// Two eggs with a light in them: the chick can be seen to stir before the
// shell cracks along a zigzag.
function eggs(w) {
  sheet(
    w,
    4,
    64,
    40,
    /* glsl */ `
    float hand=idx<2?1.:-1.,h=heart.z-.08*(hand<0.?1.:0.);
    bool top=idx%2==0;
    float a=tau*st.x,b=pi*(st.y-.5),seat=look_.x;
    vec3 e=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
    vec3 q=e*vec3(.168*(1.-.1*e.y),.225,.168*(1.-.1*e.y));
    vec3 side=vec3(-sin(seat),0.,cos(seat)),us=vec3(cos(seat),0.,sin(seat));
    float lean=.75*hand*(1.-smoothstep(.02,.24,h))+.08*sin(23.*clock+hand)*bell(7.*(h-.27));
    float open=sat((h-.4)/.24);
    if(top){
      // The lid tips back like the lid of a tea pot.
      q-=vec3(0.,.03,-.13);
      q.yz=turn(-1.9*open*open)*q.yz;
      q+=vec3(0.,.03-.3*open*open,-.13);
    }
    q.xy=turn(lean)*q.xy;
    float gone=smoothstep(.55,.82,h);
    vec3 whole=side*(hand*.195+q.x)+us*q.z+vec3(0.,q.y-.04-.3*gone,0.);
    p=laid(whole);
    vec3 k=e;k.xy=turn(lean)*k.xy;
    face_=side*k.x+vec3(0.,k.y,0.)+us*k.z;
    if(gone>.99)p=vec3(0.,-99.,0.);
    paint=e;
    alpha=top?1.:-1.;
    st=vec2(hand,h);
  `,
    {
      code: 'varying vec3 face_;' + laid,
      material: { side: T.DoubleSide },
      fragmentCode: 'varying vec3 face_;' + light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      float h=st.y,a=atan(paint.z,paint.x),teeth=abs(fract(a*1.4324)-.5)*.34+.12+.05*sin(3.*a);
      float seam=paint.y-teeth;
      if(seam*alpha<0.)discard;
      vec3 n=facing(normalize(face_),at),eye=normalize(cameraPosition-at);
      vec3 right=normalize(cross(vec3(0.,1.,0.),eye)),up=cross(eye,right);
      vec2 o=1.12*vec2(dot(face_,right),dot(face_,up));
      float speck=smoothstep(.7,.78,noise(paint.xy*11.+paint.z*9.));
      vec3 shell=mix(vec3(.96,.92,.86),vec3(.6,.62,.62),.35*speck);
      vec3 c=lit(shell,n,at,warm*1.15*heart.x,.6);
      // Held against the light: veins, a round head, a folded wing, a beak.
      float stir=smoothstep(.03,.3,h);
      o=turn(.35*st.x+.25*sin(1.7*clock+st.x)*(.4+stir))*o;
      float body=length((o-vec2(-.06,-.24))*vec2(1.02,.84))-.42,head=length(o-vec2(.06,.3))-.3;
      float join=sat(.5+.5*(head-body)/.22);
      body=mix(head,body,join)-.22*join*(1.-join);
      // The beak is tucked in on the breast.
      vec2 e=turn(.62)*(o-vec2(.26,.26));
      body=min(body,max(abs(e.y)-.1*(1.-e.x/.42),max(-e.x,e.x-.42)));
      float dark=smoothstep(.07,-.06,body)*smoothstep(.035,.06,length(o-vec2(.15,.34)));
      dark*=1.-.3*bell((length(o-vec2(-.42,-.02))-.42)*14.)*step(o.y,.0);
      float veins=smoothstep(.1,.02,abs(sin(5.*atan(o.y+.1,o.x)+4.*fbm(o*4.+st.x*7.))))*smoothstep(.2,.5,body+.35);
      vec3 inside=mix(mix(vec3(1.6,.72,.26),vec3(1.15,.32,.08),dot(o,o)),vec3(.16,.02,.02),.93*dark);
      inside*=1.-.4*veins;
      float glow_=smoothstep(.0,.25,heart.y)*(1.-smoothstep(.39,.46,h))*sat(dot(normalize(face_),eye)*1.6);
      c=mix(c,inside*(.45+.5*heart.x),.94*glow_);
      // The crack runs round before it opens.
      float run=smoothstep(.2,.4,h)*3.3;
      c+=warm*2.*smoothstep(.035,.006,abs(seam))*step(abs(a),run)*step(.2,h)*step(h,.5);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
}
