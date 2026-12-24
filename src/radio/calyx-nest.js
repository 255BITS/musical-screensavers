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

// What the petals were hiding: a dark cup in a wreath of stamens, with a fire in it.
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
  ember(w);
}

// What burns in there: a small star that never lies still.
function ember(w) {
  sheet(
    w,
    1,
    64,
    40,
    /* glsl */ `
    float a=tau*st.x,b=pi*(st.y-.5);
    vec3 e=vec3(cos(a)*cos(b),sin(b),sin(a)*cos(b));
    vec4 f=fieldAt(neuralA,field2,8,1.6*e.xz+.9*e.y+.06*swift);
    p=laid(e*(.3+.035*f.x+.03*mass.x)+vec3(0.,.02,0.));
    paint=e;
  `,
    {
      code: laid,
      fragmentCode: light,
      fragment: /* glsl */ `
      if(sunk(at))discard;
      vec3 e=normalize(paint);
      vec4 f=fieldAt(neuralB,field1,16,1.9*e.xy+1.3*e.z+.05*swift);
      vec4 g=fieldAt(neuralA,field3,8,3.*e.zy-e.x+.5*f.xy-.04*swift);
      float fire=.5+.5*sin(6.*f.x+4.*g.y+swift*.3);
      vec3 c=mix(dressB[0]*2.+vec3(.12,.01,0.),mix(dressB[1],warm,.5)*1.9,smoothstep(.15,.75,fire));
      c=mix(c,vec3(2.2,1.7,1.1),smoothstep(.72,1.,fire));
      float turned=sat(dot(e,normalize(cameraPosition-at)));
      gl_FragColor=vec4(c*heart.x*(.6+.6*turned),1.);
    `,
    },
  );
}
