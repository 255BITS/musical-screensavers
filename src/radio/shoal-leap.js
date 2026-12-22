import { scatter, sheet } from './stage.js';
import { bodiesGLSL as whaleGLSL } from './pelagic-bodies.js';
import { bodiesGLSL } from './shoal-bodies.js';
import { SEA, litGLSL, seaGLSL } from './shoal-water.js';

// In the air the back of the whale is bent like a bow.
export const leapGLSL = /* glsl */ `
uniform vec4 leap_; // how bent; time in the air; water that runs off it; light on it
vec3 arched(vec3 q){
  float k=leap_.x,a=k*q.z;
  if(k<.01)return q;
  return vec3(q.x,q.y*cos(a)-(1.-cos(a))/k,(1./k+q.y)*sin(a));
}
// A direction at the place z along the body.
vec3 archedWay(float z,vec3 v){v.zy=turn(-leap_.x*z)*v.zy;return v;}
`;

// What the small fish of the whale lie on, so that nothing shows through.
export function hulk(w) {
  const code = `${whaleGLSL}${bodiesGLSL}${leapGLSL}varying vec3 nrm,hide;`;
  const fragmentCode = `uniform vec4 acts,turnOf,leap_;varying vec3 nrm,hide;${seaGLSL}${litGLSL}`;
  const fragment = /* glsl */ `
    float late=turnOf.x-1.5*smoothstep(-1.15,1.05,hide.z);
    if(noise(hide.xz*vec2(23.,15.)+hide.y*9.)>min(smoothstep(1.05,1.5,acts.w)*1.4,turnOf.x<0.?1.4:1.2-3.*late))discard;
    vec3 n=normalize(nrm);
    if(dot(n,cameraPosition-at)<0.)n=-n;
    float back=smoothstep(-.03,.05,hide.y);
    vec3 skin=mix(vec3(.3,.42,.52),dye[0]*.55,back);
    // Pleats along the throat.
    skin*=1.-.55*(1.-back)*smoothstep(0.,.5,hide.z)*pow(.5+.5*sin(130.*hide.x),3.);
    vec3 c=lit(skin,n,at,.1);
    c+=leap_.w*skin*(.15+1.1*pow(1.-abs(dot(n,normalize(cameraPosition-at))),2.5));
    gl_FragColor=vec4(c,1.);
  `;
  const shape = (point) => /* glsl */ `
    if(acts.w<1.05){p=vec3(0.,0.,1e5);nrm=vec3(0.,1.,0.);hide=vec3(0.);}
    else{
      vec4 h=vec4(0.,0.,how[4].y,1.);
      vec3 parts[3];
      for(int i=0;i<3;i++){
        vec2 q=vec2(st.x+(i==1?.01:0.),clamp(st.y,.004,.985)+(i==2?.01:0.));
        vec3 own;
        parts[i]=${point};
        if(i==0)hide=own;
        parts[i]=arched(parts[i]);
      }
      nrm=turned(4,cross(parts[1]-parts[0],parts[2]-parts[0]).zyx*1e4+vec3(0.,1e-5,0.));
      p=toWorld(4,parts[0].zyx);
    }
  `;
  sheet(w, 1, 60, 90, shape('whaleBody(q,h,own)*vec3(.975,.975,1.)'), { code, fragmentCode, fragment });
  sheet(w, 3, 20, 36, shape('whaleLimb(idx,q,h,own)'), { code, fragmentCode, fragment });
}

// Water: a tall crown where it came out, and sheets of drops that run off its
// belly, its fins and its tail.
export function spray(w) {
  scatter(
    w,
    4200,
    /* glsl */ `
    float a=hash21(vec2(id,3.)),b=hash21(vec2(id,8.)),c=hash21(vec2(id,5.)),d=hash21(vec2(id,21.)),s;
    alpha=0.;
    if(leap_.z>0.){
      if(idx<1500){
        // The crown.
        float t=leap_.y-.3-.9*c*c,up=3.+6.4*b;
        float out_=(a-.5)*(1.5+2.6*max(t,0.)*(1.25-.7*b));
        p=vec3(-currentSide*(3.9-1.5*b*max(0.,t))+out_,${SEA.toFixed(1)}+up*t-2.5*t*t,-3.+1.6*(d-.5)*(1.+t));
        s=t;
        alpha=step(0.,t)*smoothstep(${SEA.toFixed(1)},${(SEA + 0.3).toFixed(1)},p.y);
        shape=vec2(1.,1.+.25*abs(up-5.*t));
      }else{
        float n=leap_.y*(.6+.3*c)+a;
        s=fract(n);
        // A new place on the skin each time.
        float e=hash21(vec2(id,floor(n)+40.)),f=hash21(vec2(id,floor(n)+90.));
        vec4 h=vec4(0.,0.,how[4].y,1.);
        vec3 own,q;
        if(d<.5)q=whaleBody(vec2(.52+.46*e,.04+.94*f),h,own);
        else q=whaleLimb(int(d*3.)%3,vec2(e,.15+.85*f),h,own);
        p=toWorld(4,arched(q).zyx);
        vec3 ahead=wayOf(4);
        p+=-ahead*s*(.5+1.5*b)-vec3(0.,3.6*s*s+.2*s,0.)+.55*s*(vec3(b,c,e)-.5);
        alpha=smoothstep(0.,.06,s)*smoothstep(1.,.55,s)*smoothstep(.1,.5,leap_.y)*step(turnOf.x,.3)*step(${SEA.toFixed(1)},p.y);
        shape=vec2(1.,1.+2.4*s);
      }
      size=(.013+.05*pow(hash21(vec2(id,11.)),5.));
      // Brightest before the moon.
      vec3 ray=p-cameraPosition;
      vec2 off=ray.xy/max(.2,-ray.z)-orb.xy;
      float lamp=exp(-9.*dot(off,off));
      paint=mix(vec3(1.1,.95,.85),vec3(.5,.68,.95),night)*(.45+1.5*lamp);
      alpha*=leap_.z*.9;
    }
  `,
    {
      code: `${whaleGLSL}${bodiesGLSL}${leapGLSL}uniform vec4 turnOf;uniform vec3 orb;uniform float night;`,
      glow: false,
      order: 7,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint*(.8+.4*st.y),alpha*smoothstep(1.,.35,r2));',
    },
  );
  // The mist that hangs in it.
  scatter(
    w,
    46,
    /* glsl */ `
    float a=hash21(vec2(id,3.)),b=hash21(vec2(id,8.)),t=leap_.y-.3-.5*a;
    alpha=0.;
    if(leap_.z>0.&&t>0.){
      p=vec3(-currentSide*(4.1-2.6*b)+(a-.5)*(2.+1.4*t),${SEA.toFixed(1)}+4.4*b*(1.-exp(-1.6*t))-.35*t*b,-3.4+a);
      size=.9+1.3*b+.5*t;
      paint=mix(vec3(1.,.8,.7),vec3(.3,.45,.7),night);
      alpha=.075*leap_.z*smoothstep(0.,.5,t)*exp(-.35*t)*smoothstep(${(SEA - 0.4).toFixed(1)},${(SEA + 0.9).toFixed(1)},p.y);
    }
  `,
    {
      code: `uniform vec4 leap_;uniform float currentSide,night;`,
      glow: false,
      order: 6,
      fragment: 'float r2=dot(st,st);gl_FragColor=vec4(paint,alpha*smoothstep(1.,0.,r2));',
    },
  );
}
