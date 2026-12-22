import * as T from 'three';
import { mix, smooth } from '../../random.js';
import { uniform } from '../../world.js';
import { batch, scatter, sheet } from '../stage.js';

// The hill the flock grazes on. It climbs to one side, behind it is only sky.
export const plots = 16;
const near = -0.4,
  far = -13;

// The same slope for the sheep and for the graphics card.
export function slope(hand, salt) {
  return (x, z) => {
    const crest = mix(-2.35, -0.42, smooth(-6.5, 5.5, -hand * x)),
      v = smooth(0.4, 9.2, -z);
    const past = Math.max(0, -z - 9.4);
    return (
      mix(-1.72, crest, v) +
      0.07 * Math.sin(1.1 * x + 0.8 * z + salt) +
      0.035 * Math.sin(2.3 * x - 1.7 * z) -
      0.16 * past * past
    );
  };
}
export const slopeGLSL = /* glsl */ `
  uniform float hand;
  uniform vec4 shadows[${plots}];   // x, z, size, strength
  uniform vec4 storm;               // place and strength
  uniform vec3 sunTint,skyTint,landTint,hazeTint,toSun;
  float hillAt(float x,float z){
    float crest=mix(-2.35,-.42,smoothstep(-6.5,5.5,-hand*x)),v=smoothstep(.4,9.2,-z),past=max(0.,-z-9.4);
    return mix(-1.72,crest,v)+.07*sin(1.1*x+.8*z+salt)+.035*sin(2.3*x-1.7*z)-.16*past*past;
  }
  // Every animal has its shadow, on the ground or high above it.
  float shaded(vec2 p){
    float s=0.;
    for(int i=0;i<${plots};i++){
      vec2 d=(p-shadows[i].xy)/max(.05,shadows[i].z);
      s=max(s,shadows[i].w*exp(-1.6*dot(d,d)*dot(d,d)));
    }
    return s;
  }
`;

export function hill(w, hand) {
  const u = w.uniforms;
  Object.assign(u, {
    hand: uniform(hand),
    shadows: uniform(Array.from({ length: plots }, () => new T.Vector4(0, 0, 1, 0))),
    storm: uniform(new T.Vector4(0, 0, -4, 0)),
    wet: uniform(0),
  });
  const code = slopeGLSL;
  // Not see-through, but it is laid over the clouds behind it.
  batch(
    w,
    new T.PlaneGeometry(1, 1, 110, 70),
    1,
    /* glsl */ `
    float z=mix(${near.toFixed(1)},${far.toFixed(1)},pow(uv.y,1.15)),x=(uv.x-.5)*mix(9.,20.,uv.y);
    p=vec3(x,hillAt(x,z),z);
  `,
    {
      order: -40,
      code,
      material: { transparent: true },
      fragmentCode: code,
      fragment: /* glsl */ `
      float e=.05;
      float hx=hillAt(at.x+e,at.z)-hillAt(at.x-e,at.z),hz=hillAt(at.x,at.z+e)-hillAt(at.x,at.z-e);
      vec3 n=normalize(vec3(-hx,2.*e,-hz));
      vec4 learned=fieldAt(neuralA,field1,16,at.xz*vec2(1.1,1.6)+salt);
      // Strands that lie in the wind, not dots.
      vec2 comb=at.xz+vec2(.05*noise(at.xz*5.)-.3*at.y,0.);
      float lawn=noise(at.xz*vec2(3.1,4.7)),fine=noise(comb*vec2(46.,5.)),dots=noise(comb*vec2(120.,11.));
      vec3 green=mix(landTint*vec3(.5,.72,.42),landTint*vec3(1.15,1.1,.42),sat(.5*lawn+.14*fine+.2*learned.x+.2));
      vec3 eye=normalize(cameraPosition-at);
      // Grass against the light glows, and more so where one looks along it.
      float graze=pow(1.-sat(dot(n,eye)),2.),back=sat(dot(-eye,toSun));
      float shade=shaded(at.xz);
      vec3 light=sunTint*(.42+.35*sat(n.y)+.9*pow(back,5.)*(.35+graze))*(1.-.78*shade)+skyTint*.42;
      vec3 c=green*light*(.8+.2*fine)*(.86+.28*dots);
      c*=1.-.3*storm.w*exp(-.12*dot(at.xz-storm.xz,at.xz-storm.xz));
      c=mix(c,hazeTint,.3*smoothstep(5.,14.,-at.z)*(.5+.5*back));
      gl_FragColor=vec4(c,1.);`,
    },
  );

  // Blades standing on it. They make the crest soft against the sky.
  sheet(
    w,
    15000,
    1,
    3,
    /* glsl */ `
    float r=fract(id*.61803),k=fract(id*.7548+.17),q=hash21(vec2(id*.37,9.1)),s=uv.y;
    float z=k<.3?mix(-8.4,-9.9,r):mix(-1.6,-9.6,pow(q,.8));
    float x=(hash21(vec2(id,3.7))-.5)*mix(3.6,17.,sat(-z/10.));
    float y=hillAt(x,z);
    // It grows in drifts, long in one place and short in the next.
    float lawn=smoothstep(.25,.75,noise(vec2(x,z)*vec2(1.7,2.6)+salt));
    float tall=(.05+.1*q*r)*(1.+.3*A.x)*mix(.55,1.35,lawn);
    float wind=.5*sin(.9*swift-1.1*x+.6*z)+.3*sin(2.1*swift-2.4*x+q*6.)+.4*tideIn.x;
    float bend=(r-.5)*.8+.28*wind;
    p=vec3(x+tall*bend*s*s+(uv.x-.5)*.0125*(1.-.85*s)*(1.+.05*-z),y-.02+tall*s,z);
    vec3 green=mix(landTint*vec3(.6,.8,.4),landTint*vec3(1.35,1.2,.4),q);
    float back=pow(sat(dot(normalize(p-cameraPosition),toSun)),4.);
    // At the root it has the color of the ground, or it would be a dark dot.
    paint=green*(.72+.42*s)*(sunTint*(.62+1.1*back*s)*(1.-.75*shaded(vec2(x,z)))+skyTint*.42);
    paint=mix(paint,hazeTint,.26*smoothstep(5.,14.,-z));
  `,
    { order: -39, code, material: { transparent: true } },
  );

  // Where it has rained flowers come up.
  const bed = scatter(
    w,
    170,
    /* glsl */ `
    float r=fract(id*.61803+.2),k=fract(id*.7548+.4),far=1.5+7.2*k;
    float x=storm.x*.35+(r-.5)*mix(5.,13.,k),z=-far;
    float up=smoothstep(0.,.35,wet*1.5-.5*fract(id*.4142)-.35*k)*(1.+.12*pluck[idx%12]);
    size=(.055+.03*fract(id*.3247))*up*mix(.8,1.35,k);
    p=vec3(x,hillAt(x,z)+.1+.05*r,z);
    paint=vec3(mod(id,3.),fract(id*.2718),shaded(vec2(x,z)));
    angle=.2*sin(swift+id);
    shape=vec2(1.,.72);
    if(up<=.01)p=vec3(0.,0.,99.);
  `,
    { glow: false, order: -38, code: `${code}uniform float wet;` },
  );
  bed.material.fragmentShader = /* glsl */ `
    varying vec2 st;
    varying vec3 paint;
    varying float alpha;
    uniform vec3 sunTint,skyTint;
    void main(){
      float r=length(st),a=atan(st.y,st.x),n=floor(paint.x+.5);
      float edge=n<.5?.8+.12*cos(4.*a):n<1.5?.62+.34*abs(cos(5.5*a+paint.y*9.)):.72+.2*cos(5.*a);
      float px=fwidth(r)*1.2,m=smoothstep(edge+px,edge-px,r);
      if(m<.01)discard;
      vec3 c=n<.5?vec3(1.1,.07,.03):n<1.5?vec3(1.,.97,.95):vec3(.28,.33,1.2);
      vec3 heart=n<.5?vec3(.03,.02,.04):n<1.5?vec3(1.1,.62,.05):vec3(.9,.8,.3);
      c=mix(c*(.6+.5*r),heart,smoothstep(.34,.26,r));
      gl_FragColor=vec4(c*(sunTint*(.85-.5*paint.z)+skyTint*.5),m);
    }`;

  // Rain, from the storm down to the hill and to our own feet.
  sheet(
    w,
    420,
    1,
    1,
    /* glsl */ `
    float r=fract(id*.61803),k=fract(id*.7548),t=clock*(1.05+.35*fract(id*.4142))+fract(id*.3247);
    float n=floor(t),fall=fract(t),jump=hash21(vec2(id,mod(n,97.)));
    float z=mix(-6.5,1.,pow(k,.8)),x=storm.x*mix(1.,.55,smoothstep(-5.,0.,z))+(jump-.5)*mix(4.4,2.4,smoothstep(-6.,1.,z));
    float foot=z>-.6?-1.02:hillAt(x,z),top=storm.y-.25,y=mix(top,foot,fall);
    float size=.16+.12*r,wide=.0034*(4.-z)*.5;
    vec3 way=normalize(vec3(-.08*hand,-1.,0.));
    p=vec3(x-(1.-fall)*-.08*hand*(top-foot),y,z)+way*(uv.y-.5)*size+vec3((uv.x-.5)*wide,0.,0.);
    paint=sunTint*.75+skyTint*.6;
    alpha=.62*storm.w*step(r,.35+storm.w)*smoothstep(0.,.12,fall);
    if(storm.w<.02)p=vec3(0.,0.,99.);
  `,
    {
      order: 11,
      code,
      material: { transparent: true, depthWrite: false },
      fragment:
        'gl_FragColor=vec4(paint,alpha*smoothstep(0.,.5,1.-abs(st.x*2.-1.))*smoothstep(0.,.6,1.-st.y)*smoothstep(0.,.1,st.y));',
    },
  );
  // Where a drop lands it throws a small crown.
  const crowns = scatter(
    w,
    120,
    /* glsl */ `
    float r=fract(id*.61803),k=fract(id*.7548),t=clock*(1.7+.5*r)+k,n=floor(t),q=fract(t),jump=hash21(vec2(id+3.,mod(n,89.)));
    float z=mix(-6.,.2,k),x=storm.x*mix(1.,.6,k)+(jump-.5)*mix(4.4,2.6,k);
    p=vec3(x,(z>-.6?-.86+.16*r:hillAt(x,z)+.05),z);
    size=(.03+.05*q)*(1.-.1*z);
    alpha=storm.w*(1.-q)*.8;
    paint=vec3(q);
    if(storm.w<.02)p=vec3(0.,0.,99.);
  `,
    { glow: false, order: 12, code },
  );
  crowns.material.fragmentShader = /* glsl */ `
    varying vec2 st;
    varying vec3 paint;
    varying float alpha;
    uniform vec3 sunTint,skyTint;
    void main(){
      float q=paint.x,m=0.;
      for(int i=0;i<5;i++){
        float a=(float(i)-2.)*.55;
        vec2 at=vec2(sin(a)*q,-.6+cos(a)*1.7*q-1.5*q*q);
        m+=smoothstep(.17,.05,length(st-at));
      }
      gl_FragColor=vec4(sunTint+skyTint*.5,alpha*min(1.,m));
    }`;
}
