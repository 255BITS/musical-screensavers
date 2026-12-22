import { batch, scatter, sheet } from './stage.js';
import * as T from 'three';
import { water } from './calyx-birds.js';

const shade = /* glsl */ `
  vec3 dayLight(vec3 base,vec3 n,vec3 p){
    vec3 sun=normalize(vec3(-.43,.92,.36)),eye=normalize(cameraPosition-p);
    n*=dot(n,eye)<0.?-1.:1.;
    return base*(.28+.86*sat(dot(n,sun)*.7+.3))+vec3(1.,.92,.8)*.16*pow(sat(dot(n,normalize(sun+eye))),30.);
  }
  vec3 faceNormal(vec3 p){return normalize(cross(dFdx(p),dFdy(p))+vec3(0.,1e-7,0.));}
`;

// It is small and low as long as the petals close over it.
const laid = /* glsl */ `
  uniform vec4 garden_;
  vec3 laid(vec3 q){return q*mix(.3,1.,garden_.z)-vec3(0.,.2,0.);}
`;

// What the petals were hiding: a nest of down and spider silk, no larger than
// a walnut, in a wreath of stamens.
export function nest(w) {
  sheet(
    w,
    1,
    120,
    40,
    /* glsl */ `
    float a=tau*st.x,t=st.y;
    // Up the outside, over the rim and down into the bowl.
    float ang=mix(-.35,3.05,t);
    float r=t<.5?mix(.34,.62,smoothstep(0.,.42,t)):mix(.62,.0,smoothstep(.5,1.,t));
    float h=t<.5?mix(-.62,.2,smoothstep(0.,.5,t)):.2-.4*sqrt(max(0.,1.-sq(1.-smoothstep(.52,1.,t))));
    float rough=noise(vec2(a*9.,t*17.))+.6*noise(vec2(a*23.+t*30.,t*31.));
    r+=.045*(rough-.7)*smoothstep(1.,.8,t);
    h+=.03*sin(a*5.+rough*3.)*bell((t-.5)*6.);
    p=laid(vec3(r*cos(a),h,r*sin(a)));
    paint=vec3(a,t,rough);
  `,
    {
      code: laid,
      material: { side: T.DoubleSide },
      fragmentCode: shade,
      fragment: /* glsl */ `
      float a=paint.x,t=paint.y;
      // Threads wound round and round, moss and lichen between them.
      float thread=.5+.5*sin(150.*t+14.*noise(vec2(a*7.,t*9.))+3.*a);
      float cross_=.5+.5*sin(64.*a+30.*t+9.*noise(vec2(a*11.,t*7.)));
      vec3 straw=mix(vec3(.3,.17,.07),vec3(.8,.6,.33),.6*thread+.4*cross_*thread);
      float moss=smoothstep(.55,.72,fbm(vec2(a*4.,t*9.)));
      straw=mix(straw,mix(vec3(.2,.33,.1),vec3(.6,.75,.45),thread),moss*step(t,.55));
      vec3 down=vec3(.95,.88,.76)*(.72+.28*noise(vec2(a*30.,t*40.)));
      vec3 c=mix(straw,down,smoothstep(.56,.68,t));
      c=dayLight(c,faceNormal(at),at);
      c*=mix(1.,.62,smoothstep(.62,1.,t));
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Two eggs. When they hatch the shells give way to two open beaks.
  sheet(
    w,
    2,
    40,
    28,
    /* glsl */ `
    float hand=idx==0?1.:-1.;
    float a=tau*st.x,b=pi*(st.y-.5),out_=smoothstep(.0,.6,omen.x);
    vec3 e=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
    vec3 q=e*vec3(.168,.172,.225*(1.-.12*e.z*hand));
    q.xz=turn(.35*hand+.2)*q.xz;
    float shiver=.012*sin(31.*clock+hand)*bell(6.*(omen.x-.3));
    p=laid(q*(1.-.98*out_)+vec3(hand*.18+shiver,-.1*out_,.03*hand));
    paint=e;
  `,
    {
      code: 'uniform vec4 omen;' + laid,
      fragmentCode: shade,
      fragment: /* glsl */ `
      float speck=smoothstep(.72,.8,noise(paint.xy*13.+paint.z*9.));
      vec3 c=mix(vec3(.96,.94,.9),vec3(.6,.7,.72),.35*speck);
      c=dayLight(c,normalize(paint),at)*.9;
      c*=.6+.4*smoothstep(-.8,.3,paint.y);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  const chick = /* glsl */ `
    ${laid}
    uniform vec4 omen;
    // They stretch and shake when they are hungry, which is always.
    vec3 chickAt(vec3 q,float hand){
      float out_=smoothstep(.35,1.,omen.x);
      float eager=.5+.5*sin(2.1*clock+hand*1.3);
      q.y*=.94+.16*eager;
      q.xy=turn(.12*sin(5.3*clock+hand)*eager-.18*hand)*q.xy;
      return laid(q*mix(.05,1.,out_)+vec3(.21*hand,mix(-.34,-.06,out_),.04*hand));
    }
  `;
  sheet(
    w,
    2,
    44,
    40,
    /* glsl */ `
    float hand=idx==0?1.:-1.,a=tau*st.x,t=st.y;
    // A pear of fluff with a head on top.
    float r=.235*sqrt(sat(t*5.))*(1.-.42*bell((t-.6)*6.))*sqrt(max(0.,1.-pow(t,7.)));
    r*=1.+.1*noise(vec2(a*14.,t*30.));
    p=chickAt(vec3(r*cos(a),-.12+.56*t,r*sin(a)),hand);
    paint=vec3(a,t,hand);
  `,
    {
      code: chick,
      fragmentCode: shade,
      fragment: /* glsl */ `
      float a=paint.x,t=paint.y;
      float fluff=noise(vec2(a*20.,t*44.));
      vec3 c=mix(vec3(.3,.17,.05),vec3(1.,.72,.3),fluff);
      c=dayLight(c,faceNormal(at),at);
      // Eyes on both sides.
      vec2 o=vec2(abs(abs(a-pi)-pi*.5)-.55,(t-.79)*5.2);
      c=mix(c,vec3(.005),smoothstep(.25,.2,length(o)));
      c+=smoothstep(.09,.05,length(o-vec2(.06,.08)));
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Beaks wide open to the sky, orange inside.
  sheet(
    w,
    2,
    40,
    12,
    /* glsl */ `
    float hand=idx==0?1.:-1.,a=tau*st.x,t=st.y;
    float gape=.7+.3*sin(2.1*clock+hand*1.3)+.2*punch.x;
    float corner=abs(cos(a));
    float r=mix(.02,.155,t)*(1.-.28*corner*(1.2-gape));
    p=chickAt(vec3(r*cos(a)*mix(1.,.62,t),.37+.17*t*(.55+.45*pow(abs(sin(a)),1.5)),r*sin(a)*(.7+.4*gape)),hand);
    paint=vec3(t,a,hand);
  `,
    {
      code: chick,
      material: { side: T.DoubleSide },
      fragment: /* glsl */ `
      vec3 c=mix(vec3(.45,.03,.03),vec3(1.,.42,.07),smoothstep(.1,.75,paint.x));
      c=mix(c,vec3(1.,.82,.25),smoothstep(.86,.93,paint.x));
      gl_FragColor=vec4(c*(.75+.25*smoothstep(0.,.6,paint.x)),1.);
    `,
    },
  );
  const stamen = /* glsl */ `
    float a=id*2.39996+.2*B.x+.05*swift,row=fract(id*.618);
    float lean=.74+.42*row+.1*partAt(2.,.14,a/tau)+.16*garden_.y;
    float h=.3+.26*row+.1*beat(idx)+.08*C.w;
    vec3 spot=laid(vec3(cos(a)*lean,h-.26*garden_.y*row,sin(a)*lean));
  `;
  batch(
    w,
    new T.CylinderGeometry(0.011, 0.016, 1, 5, 8),
    150,
    stamen +
      /* glsl */ `
    float t=position.y+.5;
    vec3 root=laid(vec3(cos(a)*.5,-.6,sin(a)*.5));
    p=mix(root,spot,t)+vec3(position.x,0.,position.z);
    p.y+=.16*sin(pi*t);
    paint=mix(vec3(.5,.12,.03),vec3(1.,.68,.16),t);
  `,
    { code: laid },
  );
  batch(
    w,
    new T.SphereGeometry(0.055, 10, 8),
    150,
    stamen +
      /* glsl */ `
    p=spot+position*vec3(.8,1.7,.8);
    paint=mix(vec3(1.,.55,.06),vec3(1.,.86,.36),sat(position.y*12.+.5))*(.8+.5*lightBand(idx));
  `,
    { code: laid },
  );
}

// Leaves on the pond, with a notch, ribs and a rim that turns up.
export function pads(w) {
  sheet(
    w,
    64,
    64,
    10,
    /* glsl */ `
    float a=.2+st.x*5.88,t=st.y;
    float r=.78+.3*E.z+.16*A.x+.2*fract(id*.37);
    vec2 root=turn(2.39996*id+.1)*vec2(2.55+9.*pow((id+.5)/64.,.62)+.3*F.x,0.);
    float round_=r*t*(1.+.025*sin(9.*a+id));
    vec2 pos=root+turn(id*3.+A.w)*vec2(cos(a),sin(a))*round_;
    p=vec3(pos.x,${water}+.012+.0007*id+.012*sin(1.1*swift+id+2.*a)*t+.07*pow(t,9.),pos.y);
    paint=vec3(a,fract(id*.618),D.y);
  `,
    {
      material: { side: T.DoubleSide },
      fragment: /* glsl */ `
      float t=st.y,rib=abs(fract(paint.x*2.8)-.5)*2.;
      float vein=smoothstep(.93,1.,rib)*(1.-.6*t);
      float branch=smoothstep(.85,1.,sin(26.*t-9.*abs(rib-1.)))*.25;
      vec3 c=mix(vec3(.018,.12,.052),vec3(.1,.3,.075),paint.y*.6+.3*t);
      c=mix(c,vec3(.3,.09,.1),smoothstep(.75,1.,paint.y)*t*.7);
      c*=.72+.35*noise(vec2(paint.x*5.,t*7.));
      c+=vec3(.12,.2,.07)*(vein+.5*branch);
      c=mix(c,vec3(.36,.42,.16),smoothstep(.93,.99,t)*.6);
      // The flower throws a shadow and a little of its color.
      float d=length(at.xz);
      c*=.42+.58*smoothstep(1.4,4.2,d);
      c+=dye[1]*.05*bell((d-2.6)*.6);
      gl_FragColor=vec4(c,1.);
    `,
    },
  );
  // Drops of dew that roll with the leaf.
  scatter(
    w,
    90,
    /* glsl */ `
    float a=id*2.39996,r=2.7+3.6*fract(id*.618);
    p=vec3(r*cos(a),${water}+.09,r*sin(a));
    size=.02+.03*fract(id*.37);
    paint=vec3(.75,.95,1.);
    alpha=.6+.4*lightBand(idx);
  `,
    {
      fragment: /* glsl */ `
      float r=length(st);
      if(r>.9)discard;
      gl_FragColor=vec4(paint*(.12+.3*smoothstep(.4,.85,r)*step(st.y,0.)+smoothstep(.3,.1,length(st-vec2(-.3,.35)))),alpha*.7);
    `,
    },
  );
}
